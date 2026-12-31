'use strict';
// CPU-only check of both courts, including the three pre-existing buildings.
// node tests/market-lanes-test.cjs
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'../src');
const file=path.join(root,'scenes/market-lanes.js');
const source=['core/math','graphics/geometry','scenes/monuments'].map(f=>fs.readFileSync(path.join(root,f+'.js'),'utf8')).join('\n');
const {Geometry,buildMarketLanes,marketLaneWalls,marketLaneLights,marketLaneSites,changAnBounds,changAnMarketCourt}=Function(
 source+'\n'+fs.readFileSync(file,'utf8')+';return {Geometry,buildMarketLanes,marketLaneWalls,marketLaneLights,marketLaneSites,changAnBounds,changAnMarketCourt}')();
const norm=Math.hypot;
function inspect(side,seed){
 const g=new Geometry(seed),uv=[0,0,.5,1,1,0];g.material=4;g.bone=7;g.uvFace=uv;
 buildMarketLanes(g,side,seed);
 assert(g.material===4&&g.bone===7&&g.uvFace===uv);
 const data=g.data,n=data.length/27;
 assert(n>=16000&&n<=32000,'triangle budget '+side+' '+n);
 let top=0;
 for(let i=0;i<data.length;i+=9){
  const x=data[i],y=data[i+1],z=data[i+2];
  assert(Math.abs(x)<=43&&Math.abs(z)<=38&&y>=-.02&&y<11,'model extents');
  assert(Math.abs(norm(data[i+3],data[i+4],data[i+5])-1)<.0001,'normal');
  for(let j=i+6;j<i+9;j++)assert(data[j]>=0&&data[j]<=1,'invalid colour');
  if(y>.16){
   assert(Math.abs(x)>4,'geometry inside main aisle');
   if(y<2.3)assert(Math.abs(z)<9||Math.abs(z)>13,'blocked transverse street')
  }
  top=Math.max(y,top)
 }
 return {n,top}
}
function traversal(side){
 const w=marketLaneWalls(side),lights=marketLaneLights(side),sites=marketLaneSites(side);
 assert.equal(sites.length,16);assert.equal(lights.length,18);
 const g=new Geometry(1),joined=changAnMarketCourt(g,side,188);
 assert.deepEqual(w,joined.walls);assert.deepEqual(lights,joined.lights);assert.deepEqual(sites,joined.sites);
 for(const [x,y,z,p] of lights)assert(Math.abs(x)<43&&y>2&&y<3&&Math.abs(z)<38&&p>0&&p<=2);
 const existing=[['market',0,0],['drum',-26,23],['drum',26,23]].map(([kind,x,z])=>{
  const a=changAnBounds(kind);return {x,z,w:a.width/2,d:a.depth/2,h:a.height}
 });
 for(const a of w){
  assert(a.w>0&&a.d>0&&a.h>0&&Math.abs(a.x)+a.w<43&&Math.abs(a.z)+a.d<38);
  assert(Math.abs(a.x)-a.w>=4.27);
  assert(Math.abs(a.z)+a.d<=8.73||Math.abs(a.z)-a.d>=13.27);
  for(const b of existing)assert(Math.abs(a.x-b.x)>a.w+b.w||Math.abs(a.z-b.z)>a.d+b.d)
 }
 // Rasterize footprint inflation with an extra 7 cm margin for a walking
 // capsule. Traverse at 20 cm resolution from the exact city arrival point.
 const scale=5,W=86*scale+1,H=76*scale+1,blocked=new Uint8Array(W*H);
 for(const a of [...existing,...w]){
  const x0=Math.ceil((a.x-a.w-.34+43)*scale),x1=Math.floor((a.x+a.w+.34+43)*scale);
  const z0=Math.ceil((a.z-a.d-.34+38)*scale),z1=Math.floor((a.z+a.d+.34+38)*scale);
  for(let y=z0;y<=z1;y++)blocked.fill(1,y*W+x0,y*W+x1+1)
 }
 const index=(x,z)=>Math.round((x+43)*scale)+Math.round((z+38)*scale)*W;
 const seen=new Uint8Array(W*H),q=new Int32Array(W*H);
 let lo=0,hi=0;
 function add(u){if(!blocked[u]&&!seen[u]){q[hi++]=u;seen[u]=1}}
 add(index(0,36));
 while(lo<hi){
  const u=q[lo++],x=u%W;
  if(x>0)add(u-1);if(x+1<W)add(u+1);
  if(u>=W)add(u-W);if(u<(H-1)*W)add(u+W)
 }
 for(const p of sites){
  assert(p.name&&p.list.includes('trade')&&p.list.includes('work'));
  assert(seen[index(p.x,p.z)],'unreachable '+p.name+' '+[p.x,p.z])
 }
 for(let x=-43;x<=43;x++)for(const z of [9,-9,13,-13])assert(seen[index(x,z)]);
 for(let z=-38;z<=38;z++)if(Math.abs(z)>7)for(const x of [-4,0,4])assert(seen[index(x,z)]);
 return {walls:w.length,lights:lights.length,reachable:sites.length}
}
for(const side of ['west','east']){
 const a=inspect(side,618729),b=inspect(side,4294967295);
 assert.equal(a.n,b.n);
 console.log(side,{...a,...traversal(side)})
}
assert.notDeepEqual(marketLaneSites('east'),marketLaneSites('west'));
assert.throws(()=>marketLaneLights('invalid'),RangeError);
