'use strict';
// CPU-only mesh coverage checks for both head shapes and headphone states.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=[path.join(__dirname,'../src'),path.join(__dirname,'../dev81/src')].find(p=>fs.existsSync(path.join(p,'core/math.js')));
const read=name=>fs.readFileSync(path.join(root,name+'.js'),'utf8');
const local=path.join(__dirname,'cropped-hair.js'),hair=fs.existsSync(local)?fs.readFileSync(local,'utf8'):read('characters/cropped-hair');
const common=['core/math','graphics/geometry','graphics/packed-geometry','core/traveler-profile'].map(read);
const heads=['natural-head','traveler-head'].map(f=>{
 const src=read('characters/'+f);
 if(src.includes('buildCroppedHair('))return src;
 if(!fs.existsSync(local))throw Error('The cropped hairstyle is missing from '+f);
 const a=src.indexOf(' // Black layered shag.'),b=src.indexOf(' // Layered oval pads');
 assert(a>0&&b>a);return src.slice(0,a)+" const ink='#111218';buildCroppedHair(g,detail,appearance);\n"+src.slice(b)
});
const {P,F,T}=Function([...common,hair,...heads].join('\n')+';return {P:PackedGeometry,F:buildCroppedHair,T:TravelerProfile}')();
function channels(q,audio){
 const g=new P(1234,617),uv=[4,5,6,7,8,9];
 g.bone=5;g.material=6;g.uvFace=uv;
 F(g,q,{audio});assert.equal(g.bone,5);assert.equal(g.material,6);assert.strictEqual(g.uvFace,uv);
 const d=g.data,types=g.types,tex=g.uvs;
 assert.equal(d.length/9,types.length);assert.equal(tex.length,2*types.length);
 assert.equal(g.bones,null);assert(tex.every(x=>x>=0&&x<=1));
 let count=0,tip=Infinity,ymin=Infinity,ymax=-Infinity,xmax=0,ear=0;
 const v=(a,b)=>[d[a]-d[b],d[a+1]-d[b+1],d[a+2]-d[b+2]];
 for(let i=0;i<d.length;i+=27){
  const tag=types[i/9];assert(tag===5||tag===11);if(tag===11)count++;
  const [X,Y,Z]=v(i+9,i),[U,V,W]=v(i+18,i);
  const A=Y*W-Z*V,B=Z*U-X*W,C=X*V-Y*U,M=Math.hypot(A,B,C);
  assert(M>1e-14,'degenerate hair face');
  for(let j=i;j<i+27;j+=9){
   const x=Math.abs(d[j]),y=d[j+1],z=d[j+2],nx=d[j+3],ny=d[j+4],nz=d[j+5];
   assert(Number.isFinite(x+y+z));assert(Math.abs(1-Math.hypot(nx,ny,nz))<1e-5);
   assert((nx*A+ny*B+nz*C)>0,'flipped normal');
   ymax=Math.max(ymax,y);ymin=Math.min(ymin,y);xmax=Math.max(xmax,x);
   if(z>.044&&x<.055)tip=Math.min(tip,y);
   if(y<1.634&&z>.009&&x>.062){assert(x<.0775,'flared temple '+x);ear++}
  }
 }
 assert(ear>30,'missing sideburn');
 assert(count>100&&count<d.length/27*.65);
 assert(tip>1.626&&tip<1.656);
 assert(ymin>1.54&&ymin<1.577&&ymax>1.733&&ymax<1.76&&xmax<.0925);
 assert(g.vertices/3<(q===1?165000:38000));
 console.log('PASS: short cut',q,audio?'headphones':'ears',g.vertices/3,'triangles. Unit normals, coherent UV, nape, fringe and sides.')
}
// Orthographic z-buffer from above. Test cap coverage without relying
// on alpha-card fragments or a renderer to hide a bald top.
function crown(style,q,audio){
 const g=new P(900000,617),p={...T.reference(617),style,hair:3,audio,frame:1,wear:1};
 T.drawPiece(g,2,q,p);
 const d=g.data,s=g.types,dim=288,scale=1000,depth=new Float32Array(dim*dim);
 const mat=new Uint8Array(depth.length);
 for(let k=0;k<d.length;k+=27){
  const id=s[k/9];if(id===11||id!==1&&id!==5)continue;
  const x0=scale*d[k]+144,y0=scale*d[k+2]+144,x1=scale*d[k+9]+144,y1=scale*d[k+11]+144,
   x2=scale*d[k+18]+144,y2=scale*d[k+20]+144;
  const lx=Math.ceil(Math.min(x0,x1,x2)),rx=Math.floor(Math.max(x0,x1,x2));
  const ty=Math.ceil(Math.min(y0,y1,y2)),by=Math.floor(Math.max(y0,y1,y2));
  const dx=x1-x0,dy=y1-y0,ex=x2-x0,ey=y2-y0,den=dx*ey-dy*ex;
  if(Math.abs(den)<1e-12)continue;
  for(let y=ty;y<=by;y++)for(let x=lx;x<=rx;x++){
   const t=((x-x0)*ey-(y-y0)*ex)/den,u=((y-y0)*dx-(x-x0)*dy)/den;
   if(t<0||u<0||t+u>1)continue;
   const a=y*dim+x,z=d[k+1]*(1-t-u)+d[k+10]*t+d[k+19]*u;
   if(z>depth[a]){depth[a]=z;mat[a]=id}
  }
 }
 let sampled=0,open=0,bald=0;
 for(let y=0;y<dim;y++)for(let x=0;x<dim;x++){
  if(((x-144)/56)**2+((y-126)/76)**2>1)continue;
  sampled++;const m=mat[y*dim+x];if(m===1)bald++;if(m!==5)open++
 }
 assert.equal(bald,0,'exposed skin at the crown');assert.equal(open,0,'uncovered crown');
 console.log('PASS: crown',style?'anime':'natural',q,audio?'headphones':'ears',sampled,'samples, no exposed scalp or gaps.')
}
for(const q of [.5,1])for(const audio of [0,1]){
 channels(q,audio);
 for(const style of [0,1])crown(style,q,audio)
}
