'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const src=path.resolve(__dirname,'../src');
const files=[path.join(src,'core/math.js'),path.join(src,'graphics/geometry.js'),
 path.join(src,'scenes/quarter.js')];
const {Geometry,buildQuarter,quarterWalls}=Function(...[files.map(n=>fs.readFileSync(n,'utf8')).join('\n')+
 '\nreturn {Geometry,buildQuarter,quarterWalls}'])();
const kinds=['yard','shop','inn','grove','workshop'];
function build(kind,variant=0){
 const g=new Geometry(123),before=quarterWalls(kind,variant);
 const solid=buildQuarter(g,kind,variant);
 assert.deepEqual(solid,before);assert(!g.uvs&&!g.types&&!g.bones);
 return Float32Array.from(g.data)
}
if(require.main===module){
 const reports=[];
 for(const kind of kinds){
  const colors=new Set(),counts=[],sizes=[],hard=[],seen=[];
  for(let v=0;v<4;v++){
   const data=build(kind,v),walls=quarterWalls(kind,v);
   const nt=data.length/27;
   // Rounded tree crowns cost modest geometry; the orchard has six trees.
   const limitTriangles=kind==='grove'?2700:2000;
   assert(nt>=500&&nt<=limitTriangles,kind+' '+v+' mesh budget: '+nt);
   counts.push(nt);hard.push(walls.length);sizes.push(data.byteLength);
   assert.deepEqual(data,build(kind,v+4));assert.deepEqual(data,build(kind,v-4));
   assert.deepEqual(walls,quarterWalls(kind,v+4));assert.deepEqual(walls,quarterWalls(kind,v-4));
   for(const earlier of seen)assert(!Buffer.from(data.buffer).equals(Buffer.from(earlier.buffer)));
   seen.push(data);
   assert(data.every(Number.isFinite));
   let highest=0,lowest=Infinity;
   for(let i=0;i<data.length;i+=9){
    const x=data[i],y=data[i+1],z=data[i+2];highest=Math.max(highest,y);lowest=Math.min(lowest,y);
    assert(Math.abs(x)<=20&&Math.abs(z)<=16&&y>=0&&y<=14,kind+' plot overrun '+[x,y,z]);
    assert(Math.abs(Math.hypot(data[i+3],data[i+4],data[i+5])-1)<.00001,'normal');
    for(let j=6;j<=8;j++)assert(data[i+j]>=0&&data[i+j]<=1);
    colors.add([data[i+6],data[i+7],data[i+8]].join('/'));
    if(i%27===0){
     const ax=data[i+9]-x,ay=data[i+10]-y,az=data[i+11]-z;
     const bx=data[i+18]-x,by=data[i+19]-y,bz=data[i+20]-z;
     assert(Math.hypot(ay*bz-az*by,az*bx-ax*bz,ax*by-ay*bx)>1e-8,'zero-area triangle');
     // Conservative projection test. No polygon crosses the walking path
     // from the south street to the front of the principal facade.
     const left=Math.min(x,data[i+9],data[i+18]),right=Math.max(x,data[i+9],data[i+18]);
     const back=Math.max(z,data[i+11],data[i+20]),bottom=Math.min(y,data[i+10],data[i+19]);
     const limit=kind==='shop'?8.75:kind==='inn'?6.8:0;
     if(back>limit&&bottom<2.22)assert(left>1.4||right< -1.4,kind+' obstructed public access '+[x,y,z])
    }
   }
   assert(highest>5&&lowest===0);assert(walls.length>=5&&walls.length<=22);
   for(const {x,z,w,d,h} of walls){
    assert([x,z,w,d,h].every(Number.isFinite));assert(w>0&&d>0&&h>0);
    assert(Math.abs(x)+w<=20&&Math.abs(z)+d<=16);
    const end=kind==='shop'?8.75:kind==='inn'?6.8:0;
    assert(z+d<end||Math.abs(x)-w>1.72,'collision blocks entry')
   }
   const clear=(x,z)=>!walls.some(w=>Math.abs(w.x-x)<w.w+.32&&Math.abs(w.z-z)<w.d+.32);
   if(kind==='yard'){
    for(let u=-1.6;u<=1.6;u+=.25)for(let z=-3.01;z<16;z+=.25)assert(clear(u,z),'blocked entry to courtyard');
    assert(!clear(0,-7.8));assert(!clear(13.42,2.77));assert(!clear(-13.42,2.77));
    assert(!clear(-6,13.1)&&!clear(6,13.1)&&!clear(18.15,0)&&!clear(0,-13.10))
   }else if(kind==='shop'){
    assert(!clear(-6.21,10.311)&&!clear(6.21,10.311)&&!clear(0,4));
   }else if(kind==='inn')assert(!clear(0,1.15)&&highest>10);
   else if(kind==='grove')assert(clear(0,4)&&clear(0,0));
   else assert(!clear(0,-6.88)&&clear(0,2));
   const backup=walls[0].x;walls[0].x=999;assert.equal(quarterWalls(kind,v)[0].x,backup)
  }
  reports.push({kind,min:Math.min(...counts),max:Math.max(...counts),bytes:Math.max(...sizes),colors:colors.size,walls:Math.max(...hard)})
 }
 assert.throws(()=>quarterWalls('bad'),RangeError);
 console.table(reports);console.log('PASS: 20 street plots, repeatable cache keys, bounds, routes, meshes and matching colliders.')
}
module.exports={build,kinds,quarterWalls};
