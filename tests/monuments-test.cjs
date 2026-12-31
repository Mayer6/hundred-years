'use strict';
const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict');
const src=path.resolve(__dirname,'../src');
const engine=['core/math','graphics/geometry'].map(file=>fs.readFileSync(path.join(src,file+'.js'),'utf8'));
const modulePath=path.resolve(src,'scenes/monuments.js');
const {Geometry,buildChangAnMonument,changAnBounds}=Function([...engine,fs.readFileSync(modulePath,'utf8'),
 'return {Geometry,buildChangAnMonument,changAnBounds}'].join('\n'))();
const kinds=['mingde','zhuque','chengtian','xuanwu','ward','hall','office','market','drum'];
function build(k,seed=42){
 const g=new Geometry(123);buildChangAnMonument(g,k,seed);
 assert(!g.bones&&!g.uvs&&!g.types,'Scenery must avoid auxiliary vertex buffers');
 return Float32Array.from(g.data)
}
const sizes=[
 [47,14,17,5],[34,12,15,3],[48,15,18.6,5],[32,12,14.2,3],[11,5.6,7,1],
 [46,24,18,0],[26,14,10.6,0],[18,12,13.8,0],[7,6,9.2,0]
];
function check(k,index){
 const b=changAnBounds(k),[width,depth,height,n]=sizes[index];
 assert.deepEqual([b.width,b.depth,b.height,b.passages.length],sizes[index]);
 const data=build(k),triangles=data.length/27;
 assert(Number.isInteger(triangles)&&triangles>800&&triangles<21845,k+' triangle budget');
 assert(data.every(Number.isFinite));let clear=Infinity;
 const lo=[Infinity,Infinity,Infinity],hi=lo.map(x=>-x);
 const faces=new Set();
 for(let i=0;i<data.length;i+=27){
  for(let j=i;j<i+27;j+=9){
   for(let a=0;a<3;a++){
    lo[a]=Math.min(lo[a],data[j+a]);hi[a]=Math.max(hi[a],data[j+a]);
    assert(data[j+a+6]>=0&&data[j+a+6]<=1)
   }
   assert(Math.abs(Math.hypot(data[j+3],data[j+4],data[j+5])-1)<1e-5,k+' normals')
  }
  faces.add([data[i+6],data[i+7],data[i+8]].join('/'));
  const ux=data[i+9]-data[i],uy=data[i+10]-data[i+1],uz=data[i+11]-data[i+2],
   vx=data[i+18]-data[i],vy=data[i+19]-data[i+1],vz=data[i+20]-data[i+2];
  assert(Math.hypot(uy*vz-uz*vy,uz*vx-ux*vz,ux*vy-uy*vx)>1e-8,k+' flat triangle '+i/27);
  const minX=Math.min(data[i],data[i+9],data[i+18]),maxX=Math.max(data[i],data[i+9],data[i+18]);
  for(const {x,width} of b.passages)if(minX<x+.5*width-1e-5&&maxX>x-.5*width+1e-5)
   clear=Math.min(clear,data[i+1],data[i+10],data[i+19])
 }
 for(let j=0;j<3;j++){
  assert(Math.abs(lo[j]-[-width/2,0,-depth/2][j])<.002,k+' low '+lo.join('/'));
  assert(Math.abs(hi[j]-[width/2,height,depth/2][j])<.002,k+' high '+hi.join('/'))
 }
 assert(faces.size>20,k+' palette');
 if(n){
  assert(clear>=(k==='ward'?3.3:4.0),k+' low lintel '+clear);
  assert.deepEqual(b.passages.map(p=>p.x),Array.from({length:n},(_,i)=>(i-(n-1)/2)*6));
  assert(b.passages.every(p=>p.width===(k==='ward'?3.8:4.2)));
  b.passages[0].width=0;assert(changAnBounds(k).passages[0].width>0)
 }
 assert.deepEqual(build(k,42),data);
 const other=build(k,733);assert.equal(other.length,data.length);
 let changed=0;
 for(let i=0;i<data.length;i++){
  if(i%9<6)assert.equal(other[i],data[i]);
  else if(other[i]!==data[i])changed++
 }
 assert(changed>200);
 return {kind:k,triangles,vertices:triangles*3,MiB:+(data.byteLength/1048576).toFixed(3),colors:faces.size,clear:n?+clear.toFixed(3):'-'}
}
if(require.main===module){
 const rows=kinds.map(check);
 assert.throws(()=>changAnBounds('constructor'),RangeError);
 assert.throws(()=>changAnBounds(''),RangeError);
 console.table(rows);console.log('PASS: clear passages, bounds, normals, static vertex budgets and seed stability.')
}
module.exports={kinds,build,changAnBounds};
