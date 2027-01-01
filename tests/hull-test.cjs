'use strict';
// Node 18+, offline. The fixture is generated from overlapping ellipsoids.
// Projection, connectedness, winding and file-format readers are independent
// of the carving implementation, which is executed as a plain script.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const local=name=>[path.resolve(__dirname,'../src/characters/'+name),path.resolve(__dirname,name)].find(x=>fs.existsSync(x));
const file=local('visual-hull.js');
const MultiHull=Function(fs.readFileSync(file,'utf8')+';return MultiHull')();
const {abs,min,max,floor,ceil,PI,sin,cos,hypot,sqrt,round}=Math;
const size=384;
const outfit=[
 // centre and radii: lateral, vertical, frontal
 [0,.925,.012,.055,.072,.067,[203,144,106]],
 [0,.948,-.009,.058,.052,.069,[40,30,35]],
 [0,.846,0,.031,.048,.033,[203,144,106]],
 [0,.768,0,.115,.072,.054,[185,44,32]],
 [0,.711,.012,.102,.106,.069,[194,45,34]],
 [0,.646,.012,.080,.105,.061,[202,155,126]],
 [0,.570,-.007,.103,.092,.084,[61,57,51]],
 [0,.721,-.086,.083,.110,.067,[68,92,53]],
 [0,.923,.071,.013,.018,.015,[209,156,121]]
];
for(const s of [-1,1]){
 const rgb=s===1?[223,144,86]:[106,96,179];
 outfit.push([.104*s,.741,-.001,.030,.075,.035,rgb],
  [.124*s,.66,-.002,.027,.065,.033,rgb],[.136*s,.587,.015,.024,.065,.028,[196,139,105]],
  [.139*s,.515,.023,.024,.036,.023,[60,51,47]],[.143*s,.482,.028,.019,.028,.021,[160,112,94]],
  [.053*s,.477,.002,.054,.114,.061,[200,141,107]],
  [.061*s,.38,.006,.046,.12,.051,[189,131,98]],[.067*s,.288,.01,.034,.099,.037,[160,101,78]],
  [.073*s,.192,-.017,.039,.116,.049,[43,37,34]],[.078*s,.084,-.012,.033,.073,.038,[40,38,36]],
  [.082*s,.032,.032,.041,.032,.091,[45,39,37]])
}
function makeView(angle,{shape=outfit,w=size,h=size,shiftX=0,shiftY=0,expand=1,mult=1,palette}={}){
 const a=PI*angle/180,c=cos(a),s=sin(a),zbuf=new Float32Array(w*h).fill(-1000),pixels=new Uint8ClampedArray(w*h*4);
 for(let i=0;i<pixels.length;i+=4){pixels[i]=255;pixels[i+2]=238}
 for(const [cx,cy,cz,rx,ry,rz,hue] of shape){
  const centerX=(cx*c+cz*s)*expand+shiftX,centerY=(cy-.5)*mult+.5+shiftY;
  const ew=hypot(rx*c,rz*s)*expand,eh=ry*mult;
  const du=s*c*(rz*rz-rx*rx)/(ew*ew)*expand;
  const dz=(rx*rz)/ew*expand;
  const left=max(0,floor((.5+centerX-ew)*w)),right=min(w,ceil((.5+centerX+ew)*w));
  const top=max(0,floor((1-centerY-eh)*h)),bottom=min(h,ceil((1-centerY+eh)*h));
  for(let r=top;r<bottom;r++)for(let j=left;j<right;j++){
   const u=(j+.5)/w-.5-centerX,v=1-(r+.5)/h-centerY;
   const q=1-u*u/(ew*ew)-v*v/(eh*eh);if(q<0)continue;
   const d=cz*c-cx*s+du*u+dz*sqrt(q),i=r*w+j;if(zbuf[i]>d)continue;
   zbuf[i]=d;
   const tint=palette||hue;
   pixels[4*i]=tint[0];pixels[4*i+1]=tint[1];pixels[4*i+2]=tint[2];pixels[4*i+3]=255
  }
 }
 return {angle,width:w,height:h,pixels}
}
function check(mesh,detailed=false){
 const {positions:p,normals:n,indices:t,colors:c,stats:q}=mesh;
 assert(p instanceof Float32Array&&n instanceof Float32Array&&c instanceof Uint8Array&&t instanceof Uint32Array);
 assert.equal(p.length,n.length);assert.equal(p.length,c.length);
 assert.equal(q.triangles,t.length/3);assert.equal(q.vertices,p.length/3);
 const box=[Infinity,Infinity,Infinity,-Infinity,-Infinity,-Infinity];
 for(let i=0;i<p.length;i+=3){
  for(let k=0;k<3;k++){
   assert(Number.isFinite(p[i+k]));box[k]=min(box[k],p[i+k]);box[k+3]=max(box[k+3],p[i+k])
  }
  assert(abs(hypot(n[i],n[i+1],n[i+2])-1)<1e-5)
 }
 for(let i=0;i<3;i++){
  assert.equal(box[i],q.bounds.min[i]);assert.equal(box[i+3],q.bounds.max[i]);
 }
 assert(abs(q.height-box[4])<1e-5&&abs(box[1])<1e-6);
 let volume=0,zero=0;
 const edgeTable=detailed?new Map():null;
 const edge=(i,j)=>{
  const k=min(i,j)*q.vertices+max(i,j),tag=(edgeTable.get(k)||0);
  edgeTable.set(k,tag+16+(i<j?1:-1))
 };
 for(let i=0;i<t.length;i+=3){
  const a=t[i]*3,b=t[i+1]*3,d=t[i+2]*3;
  assert(a<p.length&&b<p.length&&d<p.length&&a!==b&&b!==d&&a!==d);
  const x=p[b]-p[a],y=p[b+1]-p[a+1],z=p[b+2]-p[a+2];
  const u=p[d]-p[a],v=p[d+1]-p[a+1],w=p[d+2]-p[a+2];
  const nx=y*w-z*v,ny=z*u-x*w,nz=x*v-y*u;
  if(nx*nx+ny*ny+nz*nz<1e-28)zero++;
  volume+=(p[a]*nx+p[a+1]*ny+p[a+2]*nz)/6;
  if(edgeTable){edge(a/3,b/3);edge(b/3,d/3);edge(d/3,a/3)}
 }
 assert(volume>1e-5,'inverted or empty surface');
 assert.equal(zero,0,'zero area triangles');
 if(edgeTable){
  let wrong=0,doubles=0;
  for(const v of edgeTable.values()){if(v!==32)wrong++;if(v===64)doubles++}
  assert.equal(wrong,0,'non-manifold edge count '+wrong+' including '+doubles+' saddles')
 }
 return volume
}
// Independent orthographic z-buffer. Positive camera rotation sends +Z to
// the right and exposes the -X side. Render RGB and alpha for QA only.
function raster(mesh,angle,w=288,lighting=false,atlas=null){
 const {positions:p,normals:n,indices:t,colors:c,stats:q}=mesh;
 const a=angle*PI/180,co=cos(a),si=sin(a);
 const light=new Float32Array(p.length/3);
 const u=new Float32Array(p.length),out=new Uint8Array(w*w*4),zbuf=new Float32Array(w*w).fill(-10);
 const rgb=new Float32Array(p.length),scale=w/q.height;
 for(let i=0;i<p.length;i+=3){
  u[i]=(p[i]*co+p[i+2]*si)*scale+w/2;
  u[i+1]=w-scale*p[i+1];u[i+2]=-p[i]*si+p[i+2]*co;
  const x=n[i]*co+n[i+2]*si,y=n[i+1],z=-n[i]*si+n[i+2]*co;
  const amp=lighting?.66+.37*max(0,-x*.40+y*.61+z*.68)+.069*y:1;
  light[i/3]=amp;for(let j=0;j<3;j++)rgb[i+j]=c[i+j]*amp
 }
 for(let i=0;i<t.length;i+=3){
  const v=t[i]*3,b=t[i+1]*3,k=t[i+2]*3;
  const x=u[v],y=u[v+1],z=u[v+2];
  const dx=u[b]-x,dy=u[b+1]-y,dz=u[b+2]-z,ax=u[k]-x,ay=u[k+1]-y,az=u[k+2]-z;
  const det=dx*ay-dy*ax;
  if(det>=-1e-10)continue;
  const l=max(0,floor(x+min(0,dx,ax))),r=min(w,ceil(x+max(0,dx,ax)));
  const f=max(0,floor(y+min(0,dy,ay))),g=min(w,ceil(y+max(0,dy,ay)));
  for(let yy=f;yy<g;yy++)for(let xx=l;xx<r;xx++){
   const s=(xx+.5-x),h=yy+.5-y,one=(s*ay-h*ax)/det,two=(dx*h-dy*s)/det;
   if(one<0||two<0||one+two>1)continue;
   const d=z+one*dz+two*az,at=w*yy+xx;if(zbuf[at]>d)continue;
   zbuf[at]=d;
   if(!atlas){
    for(let ch=0;ch<3;ch++)out[4*at+ch]=min(255,round(rgb[v+ch]*(1-one-two)+rgb[b+ch]*one+rgb[k+ch]*two))
   }else{
    const {uv,width:stride,pixels,indices:f}=atlas,first=1-one-two;
    const A=2*f[i],B=2*f[i+1],D=2*f[i+2];
    const u=(uv[A]*first+uv[B]*one+uv[D]*two)*stride-.5;
    const t=(uv[A+1]*first+uv[B+1]*one+uv[D+1]*two)*stride-.5;
    const c=floor(u),r=floor(t),x=u-c,y=t-r,src=4*(c+r*stride);
    const amp=light[v/3]*first+light[b/3]*one+light[k/3]*two;
    for(let ch=0;ch<3;ch++){
     const top=src+ch,bottom=top+stride*4;
     const value=(1-y)*((1-x)*pixels[top]+x*pixels[top+4])+y*((1-x)*pixels[bottom]+x*pixels[bottom+4]);
     out[4*at+ch]=min(255,round(value*amp))
    }
   }
   out[4*at+3]=255
  }
 }
 return out
}
function fidelity(a,b){
 let sum=0,overlap=0;
 for(let i=3;i<a.length;i+=4){
  if(a[i]>0||b[i]>0)sum++;if(a[i]>0&&b[i]>0)overlap++
 }
 return overlap/sum
}
module.exports={MultiHull,makeView,raster,fidelity,check,outfit};
const build=MultiHull.build;
const angles=[0,90,180,-90,33];
function shapeAndAngles(views){
 const parameters={align:false,resolution:96,height:1.72,projection:true};
 const events=[],m=build(views,parameters,(q,s)=>events.push([q,s])),again=build(views,parameters);
 assert.equal(events[0][0],0);assert.equal(events.at(-1)[0],1);
 for(let i=1;i<events.length;i++)assert(events[i][0]>=events[i-1][0]&&events[i][0]<=1&&events[i][1].length>1);
 assert.deepEqual(again,m,'fixed input must produce identical arrays');
 assert(m.stats.human);assert.deepEqual(m.reference.views,angles.map(angle=>({angle,offsetX:.5,offsetY:0,extentY:1})));
 assert.equal(m.positions.length,m.reference.positions.length);
 const shaped=build(views,{...parameters,head:1.25,shoulders:1.12,waist:.81,depth:.86,height:1.83});
 check(shaped,true);
 assert.deepEqual(shaped.reference,m.reference,'shaping changed the projection coordinates');
 assert.deepEqual(shaped.indices,m.indices);assert.deepEqual(shaped.colors,m.colors);
 const ratios=[[.90,.94,1.25],[.77,.81,1.12],[.58,.63,.81],[.22,.33,1]];
 for(const [lo,hi,target] of ratios){
  let count=0;
  for(let i=0;i<m.positions.length;i+=3){
   const t=m.positions[i+1]/m.stats.height;if(t<lo||t>hi||abs(m.positions[i])<.025)continue;
   const r=shaped.positions[i]/m.positions[i]*m.stats.height/shaped.stats.height;
   const d=shaped.positions[i+2]/m.positions[i+2]*m.stats.height/shaped.stats.height;
   assert(abs(r-target)<1e-5,'unexpected shape correction');
   if(abs(m.positions[i+2])>.025)assert(abs(d-.86*(1+(lo>.85?.25*.74:0)))<1e-5);
   count++
  }
  assert(count>20)
 }
 const shifted=angles.slice(0,4).map((a,i)=>makeView(a,{mult:.932,shiftX:[.024,-.018,-.027,.015][i],shiftY:[.016,-.009,.021,-.018][i]}));
 const manual=build(shifted,parameters),aligned=build(shifted,{...parameters,align:true});
 assert(manual.stats.centerX>.025&&manual.stats.centerZ<-.035);
 assert(abs(aligned.stats.centerX)<.015&&abs(aligned.stats.centerZ)<.015&&aligned.stats.coverage>.98);
 assert.deepEqual(manual.reference.views,angles.slice(0,4).map(angle=>({angle,offsetX:.5,offsetY:0,extentY:1})));
 assert.notDeepEqual(aligned.reference.views,manual.reference.views);
 const recentered=build(shifted,{...parameters,recenter:true});
 assert(abs(recentered.stats.centerX)<1.e-5&&abs(recentered.stats.centerZ)<1.e-5);
 for(const angle of [30,150,-30,-150,210,330,390]){
  const two=build([views[0],makeView(angle)],{resolution:64,align:false});
  assert(abs(two.stats.angleSpan-30)<.001);assert(two.stats.warnings.length>0);check(two,true)
 }
 console.log('PASS calibration, pose, body adjustments, repeatability and inclusive angle limits.')
}
function topology(){
 function plate(angle,hole=false,extra=false){
  const w=256,pixels=new Uint8ClampedArray(w*w*4);
  for(let y=0;y<w;y++)for(let x=0;x<w;x++){
   const X=(x+.5)/w-.5,u=abs(X),v=abs((y+.5)/w-.5);
   const body=u<(angle?.123:.209)&&!(hole&&u<.085&&v<.094);
   const detail=extra&&X>.26&&X<.274&&v<.021;
   if(body||detail)pixels.set([21,55,78,255],4*(x+y*w))
  }
  return {width:w,height:w,angle,pixels}
 }
 for(const strict of [false,true]){
  const m=build([plate(0,true),plate(90)],{resolution:96,strict});check(m,true);
  assert(!m.stats.human);assert.equal(m.stats.components,1);
  // For a watertight triangulation E = 3F/2. One tunnel gives chi = 0.
  assert.equal(m.stats.vertices-m.stats.triangles/2,0,'the through hole was filled');
  const img=raster(m,0,119);assert.equal(img[4*(59*119+59)+3],0);assert.equal(img[4*(59*119+78)+3],255)
 }
 const m=build([plate(0,false,true),plate(90,false,true),plate(45)],{resolution:144,smooth:0,align:false,strict:true});
 assert(!m.stats.human);check(m,true);
 const colors=[[211,51,42],[61,166,52],[67,89,219],[215,190,58]];
 const rays=angles.slice(0,4).map((a,i)=>makeView(a,{palette:colors[i],shape:[[0,.5,0,.138,.5,.112,colors[i]]]}));
 const sphere=build(rays,{resolution:96,height:1,align:false,projection:true,smooth:.65});
 check(sphere,true);assert(!sphere.stats.human);
 for(let j=0;j<4;j++){
  const buf=raster(sphere,rays[j].angle,129),i=4*(64*129+64);
  assert.deepEqual([...buf.slice(i,i+4)],[...colors[j],255],'camera orientation or culling changed')
 }
 console.log('PASS through-hole topology, normals, positive volume and four independent colour orientations.')
}
function readGLB(ab){
 assert(ab instanceof ArrayBuffer);
 const buf=Buffer.from(ab),U=at=>buf.readUInt32LE(at);
 assert.equal(U(0),0x46546c67);assert.equal(U(4),2);assert.equal(U(8),ab.byteLength);
 assert.equal(U(16),0x4e4f534a);const len=U(12);assert.equal(len%4,0);
 const json=buf.subarray(20,20+len).toString('utf8'),doc=JSON.parse(json);
 const begin=28+len,bin=buf.subarray(begin);
 assert.equal(U(20+len),bin.length);assert.equal(U(24+len),0x004e4942);
 assert.equal(doc.buffers.length,1);assert.equal(doc.buffers[0].byteLength,bin.length);
 assert.equal(doc.asset.version,'2.0');assert.equal(doc.scene,0);
 assert(!json.includes('uri')&&!json.includes('reference')&&!json.includes('private'));
 for(const v of doc.bufferViews){assert.equal(v.byteOffset%4,0);assert(v.byteLength>0&&v.byteOffset+v.byteLength<=bin.length)}
 const part=i=>{const view=doc.bufferViews[i];return bin.subarray(view.byteOffset,view.byteOffset+view.byteLength)};
 return {doc,bin,part}
}
function exportsQA(mesh){
 const {doc,part}=readGLB(MultiHull.glb(mesh)),attr=doc.meshes[0].primitives[0];
 const p=part(0),n=part(1),color=part(2),t=part(3);
 assert.deepEqual(attr.attributes,{POSITION:0,NORMAL:1,COLOR_0:2});
 assert.equal(doc.accessors[2].componentType,5123);assert.equal(doc.accessors[2].normalized,true);
 assert.equal(doc.accessors[2].type,'VEC4');assert.equal(doc.accessors[3].componentType,5125);
 assert.deepEqual(doc.accessors[0].min,mesh.stats.bounds.min);assert.deepEqual(doc.accessors[0].max,mesh.stats.bounds.max);
 for(let i=0;i<mesh.positions.length;i++){
  assert.equal(p.readFloatLE(4*i),mesh.positions[i]);assert.equal(n.readFloatLE(4*i),mesh.normals[i]);
  const c=mesh.colors[i]/255;
  const expected=round(65535*(c<=.04045?c/12.92:((c+.055)/1.055)**2.4)),o=8*floor(i/3);
  assert.equal(color.readUInt16LE(o+2*(i%3)),expected);assert.equal(color.readUInt16LE(o+6),65535)
 }
 for(let i=0;i<mesh.indices.length;i++)assert.equal(t.readUInt32LE(4*i),mesh.indices[i]);
 const text=MultiHull.obj(mesh),lines=text.trim().split('\n');
 assert(!text.includes('private'));let v=0,vn=0,f=0;
 for(const line of lines){
  const words=line.split(' ');
  if(words[0]==='v'){
   assert.equal(words.length,7);
   for(let i=0;i<3;i++){
    assert(abs(+words[i+1]-mesh.positions[v+i])<1.e-6);
    assert(abs(+words[i+4]-mesh.colors[v+i]/255)<1.e-6)
   }
   v+=3
  }else if(words[0]==='vn'){
   assert.equal(words.length,4);
   for(let i=0;i<3;i++)assert(abs(+words[i+1]-mesh.normals[vn+i])<1.e-6);
   vn+=3
  }else if(words[0]==='f'){
   assert.equal(words.length,4);
   for(let i=0;i<3;i++){
    const ix=mesh.indices[f++]+1;
    assert.equal(words[i+1],ix+'//'+ix)
   }
  }
 }
 assert.equal(v,mesh.positions.length);assert.equal(vn,mesh.normals.length);assert.equal(f,mesh.indices.length);
 console.log('PASS GLB 2.0 linear colour, attribute and binary checks, one-based OBJ+RGB interchange.')
}
function rejects(views){
 const front=views[0],side=views[1];
 for(const angle of [0,180,29.9999,150.0001,-179,359.99,NaN,Infinity]){
  assert.throws(()=>build([front,{...side,angle}],{resolution:64}))
 }
 for(const bad of [null,[],[front],Array(6).fill(front),[front,null],[front,{}],
  [front,{...side,pixels:new Uint8Array(4)}],[front,{...side,pixels:new Float32Array(9)}],
  [front,{...side,pixels:new Uint8Array(side.pixels.length)}],
  [front,{...side,pixels:new Uint8Array(side.pixels.length).fill(255)}],[front,{...side,width:5999}]]){
  assert.throws(()=>build(bad,{resolution:64}))
 }
 for(const opts of [null,[],{resolution:30},{resolution:321},{resolution:64.75},{height:NaN},{height:.2},
  {maxTriangles:360001},{smooth:-1},{depth:9},{maxTriangles:2048}])assert.throws(()=>build(views,opts));
 assert.throws(()=>build(views,{resolution:80},q=>q<.16),/取消/);
 const model=build([front,side],{resolution:64}),wrong=model.indices.slice();
 wrong[0]=wrong[1];
 for(const m of [null,{}, {...model,positions:new Float32Array(12)}, {...model,colors:new Uint8Array(0)},
  {...model,indices:wrong},{...model,indices:new Uint32Array([0,1,4000000000])},
  {...model,normals:model.normals.slice().fill(NaN,0,1)}]){
  assert.throws(()=>MultiHull.glb(m));assert.throws(()=>MultiHull.obj(m))
 }
 console.log('PASS malformed inputs, angular degeneracy, cancellation and size limits.')
}

function inspectPNG(buffer,atlas){
 const zlib=require('node:zlib');
 assert.equal(buffer.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
 const tags=[],chunks=[];
 let cursor=8;
 while(cursor<buffer.length){
  const size=buffer.readUInt32BE(cursor),name=buffer.subarray(cursor+4,cursor+8).toString('ascii');
  const b=buffer.subarray(cursor+8,cursor+size+8);
  let crc=-1;
  for(let i=cursor+4;i<cursor+size+8;i++){
   crc^=buffer[i];for(let bit=0;bit<8;bit++)crc=(crc>>>1)^((crc&1)?0xedb88320:0)
  }
  assert.equal((~crc)>>>0,buffer.readUInt32BE(cursor+size+8),'invalid PNG checksum');
  if(name==='IHDR'){
   assert.equal(b.readUInt32BE(0),atlas.width);assert.equal(b.readUInt32BE(4),atlas.height);
   assert.deepEqual([...b.subarray(8)],[8,2,0,0,0])
  }
  if(name==='IDAT')chunks.push(b);
  tags.push(name);cursor+=size+12
 }
 assert.deepEqual(tags,['IHDR','IDAT','IEND']);
 const scan=zlib.inflateSync(Buffer.concat(chunks));
 let src=0,offset=0;
 for(let y=0;y<atlas.height;y++){
  assert.equal(scan[src++],0);
  for(let x=0;x<atlas.width;x++){
   if(scan[src++]!==atlas.pixels[offset++]||scan[src++]!==atlas.pixels[offset++]||scan[src++]!==atlas.pixels[offset++])
    assert.fail('decoded PNG does not match source texels at '+x+','+y);
   offset++
  }
 }
 assert.equal(src,scan.length)
}
function testAtlas(views){
 const file=local('hull-atlas.js');
 assert(file,'missing texture baker');
 const script=fs.readFileSync(file,'utf8'),atlasApi=Function(script+';return HullAtlas')();
 assert(!/\b(fetch|localStorage|XMLHttpRequest|WebSocket)\b/.test(script));
 const mesh=build(views,{resolution:96,projection:true,align:false});
 assert.throws(()=>atlasApi.bake({...mesh,reference:null},views));
 assert.throws(()=>atlasApi.bake(mesh,views.slice(1)));
 assert.throws(()=>atlasApi.bake(mesh,[...views].reverse()));
 assert.throws(()=>atlasApi.bake(mesh,views,{size:4096}));
 assert.throws(()=>atlasApi.bake(mesh,views,{size:1024},q=>q<.12),/取消/);
 const progress=[];
 const a=atlasApi.bake(mesh,views,{size:1024},q=>progress.push(q));
 assert.deepEqual(atlasApi.bake({...mesh,stats:undefined},views,{size:1024}),a,'worker without stats lost projection calibration');
 assert(progress.every((q,i)=>i===0?q===0:q>=progress[i-1]));assert.equal(progress.at(-1),1);
 assert.equal(a.indices.length,mesh.indices.length);assert(a.uv instanceof Float32Array);
 assert(a.indices instanceof Uint32Array&&a.source instanceof Uint32Array&&a.pixels instanceof Uint8Array);
 assert(a.uv.every(v=>v>=0&&v<=1));assert.equal(a.source.length*2,a.uv.length);
 assert.equal(a.pixels.length,4*1024*1024);assert(a.stats.islands>1);assert(a.stats.covered>a.width*a.width*.23);
 const used=new Uint8Array(a.source.length);
 for(let i=0;i<a.indices.length;i++){
  assert.equal(a.source[a.indices[i]],mesh.indices[i]);used[a.indices[i]]=1
 }
 assert(used.every(x=>x===1));
 for(let i=0;i<a.pixels.length;i+=4)if(!a.pixels[i+3])
  assert.equal(a.pixels[i]|a.pixels[i+1]|a.pixels[i+2],0,'unused atlas space must remain blank');
 for(const v of views){
  const baked=raster(mesh,v.angle,v.width,false,a);
  assert(fidelity(v.pixels,baked)>.89);
  let overlap=0,delta=0;
  for(let j=0;j<baked.length;j+=4){
   if(baked[j+3]<128||v.pixels[j+3]<128)continue;
   overlap++;delta+=abs(baked[j]-v.pixels[j])+abs(baked[j+1]-v.pixels[j+1])+abs(baked[j+2]-v.pixels[j+2])
  }
  assert(delta/(3*overlap)<34,'texture samples disagree with the source frame')
 }
 const {doc,part}=readGLB(atlasApi.glb({...mesh,atlas:a,private:'private-photo.jpg'}));
 assert.equal(doc.images.length,1);assert.equal(doc.images[0].mimeType,'image/png');assert.equal(doc.images[0].bufferView,4);
 assert.deepEqual(doc.meshes[0].primitives[0].attributes,{POSITION:0,NORMAL:1,TEXCOORD_0:2});
 assert.equal(doc.accessors[2].count,a.source.length);
 assert.equal(doc.accessors[2].componentType,5126);assert.equal(doc.accessors[2].type,'VEC2');
 const p=part(0),n=part(1),uv=part(2),indices=part(3);
 for(let j=0;j<a.source.length;j++)for(let c=0;c<3;c++){
  assert.equal(p.readFloatLE(12*j+4*c),mesh.positions[a.source[j]*3+c]);
  assert.equal(n.readFloatLE(12*j+4*c),mesh.normals[a.source[j]*3+c])
 }
 for(let i=0;i<a.uv.length;i++)assert.equal(uv.readFloatLE(4*i),a.uv[i]);
 for(let i=0;i<a.indices.length;i++)assert.equal(indices.readUInt32LE(4*i),a.indices[i]);
 inspectPNG(part(4),a);
 const bad=a.source.slice();bad[0]=999999;
 for(const q of [{...a,pixels:a.pixels.subarray(4)},{...a,source:bad},{...a,uv:a.uv.slice().fill(NaN,0,1)}])
  assert.throws(()=>atlasApi.glb(mesh,q));
 // All opaque foreground pixels are constant. A poisoned RGB background
 // must leave both the base mesh and the baked canvas exactly constant.
 const palette=[31,67,156];
 const plain=[0,90,180,-90].map(a=>makeView(a,{shape:[[0,.5,0,.127,.499,.111,palette]],w:256,h:256}));
 const hull=build(plain,{resolution:64,projection:true,align:false});
 const b=atlasApi.bake(hull,plain);
 assert.equal(b.width,2048);assert.equal(b.height,2048);
 let missed=0,seen=0;
 for(let j=0;j<b.pixels.length;j+=4){
  if(!b.pixels[j+3])continue;
  seen++;for(let c=0;c<3;c++)if(abs(b.pixels[j+c]-palette[c])>1)missed++
 }
 assert(seen>100000);assert.equal(missed,0,'background RGB reached a textured model');
 assert(hull.colors.every((v,i)=>v===palette[i%3]),'background RGB reached vertex colours');
 inspectPNG(readGLB(atlasApi.glb(hull,b)).part(4),b);
 console.log('PASS 1024 and 2048 atlas, per-corner topology, privacy, GLB, embedded PNG and projected colours.')
}
function diagnostics(){
 const f=angles.map(angle=>makeView(angle)),original=f.map(v=>v.pixels.slice());
 const config={height:1.72,align:false};
 for(const resolution of [96,144,208,320]){
  const start=performance.now(),m=build(f,{...config,resolution}),ms=Math.round(performance.now()-start);
  const coverage=f.map(q=>+fidelity(q.pixels,raster(m,q.angle,q.width)).toFixed(3));
  const stats=m.stats;
  check(m,true);
  assert.equal(stats.components,1);assert(stats.coverage>.97);
  assert(stats.triangles<360000&&stats.triangles>12000);
  assert(coverage.every(v=>v>.9),'projected silhouette differs from source');
  assert(!m.reference,'projection buffers should be optional');
  if(resolution===320){
   const {doc,part}=readGLB(MultiHull.glb(m));
   assert(doc.accessors[0].count>65535&&doc.accessors[3].componentType===5125);
   assert.equal(part(3).length,m.indices.byteLength)
  }
  console.log(resolution,ms+'ms',stats.vertices,'vertices',stats.triangles,'triangles','IoU',coverage.join('/'))
 }
 shapeAndAngles(f);topology();rejects(f);
 exportsQA(build(f,{resolution:96,projection:true}));
 testAtlas(f);
 for(let i=0;i<f.length;i++)assert.deepEqual(f[i].pixels,original[i],'an input frame was modified');
 console.log('PASS visual hull and static texture pipeline.')
}
if(require.main===module)diagnostics();

