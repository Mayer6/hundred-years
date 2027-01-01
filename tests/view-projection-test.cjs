'use strict';
// Five virtual cameras, one misregistered texture. All input is synthetic.
// The CPU z-buffer is independent from the projection editor's row fitter.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {MultiHull,makeView,raster}=require('./hull-test.cjs');
const script=[path.resolve(__dirname,'../src/graphics/view-projection.js'),path.join(__dirname,'view-projection.js')].find(p=>fs.existsSync(p));
const vp=Function(fs.readFileSync(script,'utf8')+';return ViewProjection')();
const size=384,angles=[0,90,180,-90,33];
const plates=angles.map(a=>makeView(a,{w:size,h:size}));
function interval(bytes,y){
 let left=size,right=-1;
 for(let x=0;x<size;x++)if(bytes[4*(y*size+x)+3]>=128){left=Math.min(left,x);right=Math.max(right,x)}
 return right<left?null:[left,right]
}
function contourError(projected,source,lo,hi){
 let error=0,rows=0;
 for(let j=Math.round(size*lo);j<Math.round(size*hi);j++){
  const a=interval(projected,j),b=interval(source,j);
  if(!a||!b)continue;
  error+=.5*(Math.abs(a[0]-b[0])+Math.abs(a[1]-b[1]));rows++
 }
 assert(rows>size*(hi-lo)*.88,'an anatomical band was clipped');
 return error/rows
}
function overlap(projected,source){
 let intersection=0,union=0;
 for(let k=3;k<source.length;k+=4){
  const a=projected[k]>=128,b=source[k]>=128;
  if(a||b)union++;if(a&&b)intersection++
 }
 return intersection/union
}
function displaced(resolution,delta){
 const frames=plates.slice();
 frames[4]=makeView(33,{shiftX:delta,w:size,h:size});
 const source=frames[4].pixels.slice();
 const mesh=MultiHull.build(frames,{align:false,projection:true,resolution});
 const before=mesh.reference.positions.slice(),spec=vp.setup(mesh,frames);
 assert(mesh.stats.human);assert(spec.adapt);
 assert.deepEqual(spec.fits.slice(0,4),[null,null,null,null]);
 assert(spec.fits[4].median>.007&&spec.fits[4].median<.04);
 const image=vp.preparePixels(frames[4].pixels,spec.fits[4]),projected=raster(mesh,33,size);
 assert.deepEqual(source,frames[4].pixels,'the original plate changed');
 assert.deepEqual(before,mesh.reference.positions,'the projection moved the mesh');
 assert.equal(image.length,source.length);
 const from=overlap(projected,source),to=overlap(projected,image);
 assert(to>.91&&to>from+.10,'registered silhouette did not match the mesh');
 const errors=[];
 for(const [a,b] of [[0,.144],[.39,.56],[.7,.938]]){
  const old=contourError(projected,source,a,b),now=contourError(projected,image,a,b);
  assert(now<old*.40&&now<1.75,'uncovered duplicate head, hand or leg');
  errors.push(old.toFixed(2)+'→'+now.toFixed(2))
 }
 const exact=vp.affinities(spec,33);assert(exact[9]>.99&&exact[1]<.01);
 const bridge=vp.affinities(spec,16.5);
 assert(bridge[9]<.21&&bridge[1]<.21,'two portraits mixed at equal strength');
 for(let i=0;i<image.length;i+=4){
  const a=image[i+3];
  if(image[i]>a||image[i+1]>a||image[i+2]>a)assert.fail('unmasked background reached the GPU')
 }
 // The fallback path to calibration metadata must survive a worker that
 // passes only the four attributes and the reference object.
 assert.deepEqual(vp.setup({...mesh,stats:undefined},frames).fits,spec.fits);
 console.log(resolution,delta,'silhouette IoU',from.toFixed(3)+'→'+to.toFixed(3),'mean pixel error, head/hands/legs',errors.join(' / '))
}
for(const [resolution,shift] of [[96,.02],[208,-.02],[320,-.02],[320,.02]])displaced(resolution,shift);
const baseline=MultiHull.build(plates,{projection:true,resolution:144,align:false});
const clean=vp.setup(baseline,plates);
assert.equal(clean.adapt,false);
assert(clean.fits.every(v=>v===null));
assert(vp.affinities(clean,0)[1]>.97&&vp.affinities(clean,90)[3]>.99);
const strict=MultiHull.build(plates,{projection:true,resolution:96,strict:true});
assert(!vp.setup(strict,plates).adapt);
const sparse=plates.slice(0,2),mesh=MultiHull.build(sparse,{projection:true,resolution:96,align:false});
assert(!vp.setup(mesh,sparse).adapt);
const opaque=Uint8Array.from([13,72,211,255,157,15,36,255]);
assert.equal(vp.preparePixels(opaque).buffer,opaque.buffer);
console.log('PASS registration, stable camera transitions, unmodified calibrated views and premultiplied transparency.')

