'use strict';
// Synthetic surfaces only. Build a sampled body of revolution with a flat
// lower jaw, deliberately missing projection samples and a split UV seam.
// The fixture contains no external image, author metadata or saved model.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
function read(name,dir='characters'){
 return fs.readFileSync(path.join(__dirname,'../src',dir,name+'.js'),'utf8')
}
const J=Function(read('jaw-fit')+';return JawFit')();
const W=Function(read('npc-costumes','core')+';return NPCCostumes')();
const Hull=Function(read('visual-hull')+';return MultiHull')();
const Atlas=Function(read('hull-atlas')+';return HullAtlas')();
const {sin,cos,PI,abs,max,min,hypot,round}=Math;
function fixture({height=1.68,width=1,palette=[139,106,96],gap=true,flat=true,atlas=false,collar=false,shift=0,beard=false}={}){
 const n=96,ratio=height/1.68;
 const shape=Array.from({length:46},(_,i)=>[i*.01,.074+i*.0006,.086+.01*sin(i*.12)]);
 shape.push([.53,.196,.124],[.69,.212,.112],
  [.775,.179,.105],[.8,.102,.089],[.812,.068,.067],[.827,.052,.052]);
 for(let j=0;j<=11;j++)shape.push([.83+j*.003,.051,.049]);
 for(let j=1;j<=8;j++)shape.push([.863+(flat?.00175:.030)*j/8,.051+.038*j/8,.049+.039*j/8]);
 for(let j=1;j<=16;j++)shape.push([.863+(flat?.00175:.030)+j*.003,.089+j*.0008,.088+j*.0011]);
 shape.push([.962,.096,.092],[.978,.078,.074],[.991,.049,.045],[1,.011,.011]);
 const positions=[],normals=[],indices=[],colors=[],uv=[],maps=[],source=[];
 const tags=[],jawRow=shape.findIndex(r=>r[0]>.863);
 for(let j=0;j<shape.length;j++){
  const [rel,w,d]=shape[j];
  const lower=shape[max(0,j-1)],upper=shape[min(j+1,shape.length-1)];
  const slope=(upper[2]-lower[2])/((upper[0]-lower[0])*1.68);
  for(let i=0;i<n;i++){
   const a=i*PI*2/n,k=positions.length/3,x=w*sin(a),z=d*cos(a);
   positions.push(x*ratio*width+shift,rel*height,z*ratio);
   const l=hypot(1,slope);normals.push(sin(a)/l,-slope/l,cos(a)/l);
   const dark=gap&&j>=jawRow+2&&j<=jawRow+4&&(i===0||i===1||i===n-1);
   const hair=abs(x)>.047&&rel>.838,clothes=rel<.839||collar&&rel<.862;
   const facialHair=beard&&rel>.861&&rel<.867&&z>.0;
   colors.push(...(dark?[1,1,1]:hair?[13,14,16]:clothes?[8,8,10]:facialHair?[20,13,12]:palette));
   tags.push({dark,hair,clothes});
   if(j===0)continue;
   const a0=k-n,b0=(j-1)*n+(i+1)%n,c0=k,d0=j*n+(i+1)%n;
   indices.push(a0,b0,c0,c0,b0,d0);
   if(atlas){
    const g=(j-1)*(n+1)+i,h=g+n+1;
    maps.push(g,g+1,h,h,g+1,h+1)
   }
  }
  if(atlas)for(let i=0;i<=n;i++){
   uv.push((20+10*i+.5)/1024,(14+9*j+.5)/1024);source.push(j*n+i%n)
  }
 }
 const m={positions:new Float32Array(positions),normals:new Float32Array(normals),
  indices:new Uint32Array(indices),colors:new Uint8Array(colors)};
 if(atlas){
  const pixels=new Uint8Array(1024*1024*4);
  for(let j=0;j<shape.length;j++)for(let i=0;i<=n;i++){
   const idx=3*(j*n+i%n);
   for(let r=-4;r<5;r++)for(let col=-5;col<5;col++){
    const b=4*((14+9*j+r)*1024+20+10*i+col);
    for(let ch=0;ch<3;ch++)pixels[b+ch]=colors[idx+ch];
    pixels[b+3]=255
   }
  }
  m.atlas={width:1024,height:1024,pixels,uv:Float32Array.from(uv),source:Uint32Array.from(source),indices:Uint32Array.from(maps)}
 }
 return {model:W.check(m),tags}
}
function checkShape(original,fixed,tags,result){
 const p=original.positions,n=original.normals,q=fixed.positions,m=fixed.normals,t=original.indices;
 assert.strictEqual(original.indices,fixed.indices);assert.equal(p.length,q.length);
 assert.notStrictEqual(p,q);assert.notStrictEqual(n,m);assert.notStrictEqual(original.colors,fixed.colors);
 let touched=0;
 for(let i=0;i<p.length;i+=3){
  assert(abs(hypot(m[i],m[i+1],m[i+2])-1)<1e-5);
  const h=p[i+1]/original.stats.height;
  const moved=p[i]!==q[i]||p[i+1]!==q[i+1]||p[i+2]!==q[i+2];
  if(moved){assert(h>.81&&h<.93);touched++}
  if(tags[i/3].dark)assert(fixed.colors[i]>original.colors[i]);
  if(tags[i/3].hair||tags[i/3].clothes){
   assert(!moved,'motion escaped onto hair or clothing');
   for(let j=0;j<3;j++)assert.equal(original.normals[i+j],fixed.normals[i+j])
  }
  if(tags[i/3].hair||tags[i/3].clothes||h<.84||h>.88)for(let j=0;j<3;j++)assert.equal(original.colors[i+j],fixed.colors[i+j])
 }
 assert(touched>0);assert.equal(result.stats.flipped,0);
 assert(result.stats.maxMove<=original.stats.height*.00451);
 function cross(p,j){
  const a=3*t[j],b=3*t[j+1],c=3*t[j+2];
  const u=p[b]-p[a],v=p[b+1]-p[a+1],w=p[b+2]-p[a+2];
  const x=p[c]-p[a],y=p[c+1]-p[a+1],z=p[c+2]-p[a+2];
  return [v*z-w*y,w*x-u*z,u*y-v*x]
 }
 for(let j=0;j<t.length;j+=3){
  const a=cross(p,j),b=cross(q,j),d=a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
  const x=hypot(...a),y=hypot(...b);
  assert(d>.67*x*y&&y>.25*x&&y<2.51*x,'triangle flip or excessive stretch')
 }
 if(original.atlas){
  const a=original.atlas,b=fixed.atlas;
  for(const k of ['uv','indices','source'])assert.strictEqual(a[k],b[k]);
  assert.notStrictEqual(a.pixels,b.pixels);let count=0;
  for(let i=0;i<a.pixels.length;i+=4){
   if(a.pixels[i]!==b.pixels[i]||a.pixels[i+1]!==b.pixels[i+1]||a.pixels[i+2]!==b.pixels[i+2])count++;
   assert.equal(a.pixels[i+3],b.pixels[i+3],'coverage changed')
  }
  assert.equal(count,result.stats.texels);assert(count>0&&count<.001*a.width*a.width);
  assert(Atlas.glb(fixed).byteLength>10000)
 }
 assert(Hull.glb(fixed).byteLength>1000);
 const after=W.decode(W.encode(fixed,'试验角色')).model;
 assert.deepEqual(after.positions,fixed.positions);assert.deepEqual(after.colors,fixed.colors)
}
function inspect(){
 for(const opts of [{},{atlas:true},{height:1.42,width:.81,shift:.035},{height:2.02,width:1.18},
  {palette:[59,36,27],height:1.81},{palette:[38,24,19]}]){
  const {model,tags}=fixture(opts),before=structuredClone(model),result=J.apply(model);
  assert(result.changed,JSON.stringify([opts,result.reason,result.stats]));
  assert.deepEqual(model,before);checkShape(model,result.model,tags,result);
  assert(!J.apply(result.model).changed,'second application should not progressively deform a correct chin');
  console.log('PASS',opts,'faces',result.stats.affectedFaces,'texels',result.stats.texels)
 }
 for(const opts of [{gap:false},{gap:false,palette:[39,25,21]},{palette:[9,9,11]},{palette:[22,22,23]},
  {collar:true},{beard:true},{flat:false},{width:1.75},{width:.45}]){
  const {model}=fixture(opts),copy=structuredClone(model),result=J.apply(model);
  assert(!result.changed,JSON.stringify([opts,result.stats]));assert.equal(result.model,model);assert(result.reason);assert.deepEqual(model,copy)
 }
 const {model}=fixture({atlas:true});
 const unsafe={...model,atlas:{...model.atlas,uv:model.atlas.uv.slice().fill(.5)}};
 assert(!J.apply(unsafe).changed);
 // Reuse the jaw's UV coordinates on a completely separate torso face.
 // Even valid glTF/HYLK UV overlap should veto editing the shared area.
 const shared={...model,atlas:{...model.atlas,uv:model.atlas.uv.slice()}};
 let face=-1;
 for(let i=0;i<model.indices.length;i+=3){
  if([0,1,2].every(k=>model.colors[model.indices[i+k]*3]<3)){face=i;break}
 }
 assert(face>=0);
 for(let k=0;k<3;k++){
  const from=shared.atlas.indices[face+k]*2,to=shared.atlas.indices[k]*2;
  shared.atlas.uv[to]=shared.atlas.uv[from];shared.atlas.uv[to+1]=shared.atlas.uv[from+1]
 }
 const overlap=J.apply(shared);assert(!overlap.changed&&overlap.reason.includes('贴图'));
 const malformed={...model,indices:model.indices.slice()};malformed.indices[2]=0xffffffff;
 assert.throws(()=>J.apply(malformed));assert.throws(()=>J.apply(null));
 console.log('PASS dark hair, dark cloth, beard, unmodified dark skin, safe refusal, UV, HYLK and GLB.')
}
if(require.main===module)inspect();else module.exports={fixture,checkShape}

