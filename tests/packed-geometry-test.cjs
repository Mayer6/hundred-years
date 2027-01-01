'use strict';
// CPU check. For a like-for-like process peak measurement add --bench.
// Each process builds the same high-detail character and prepares uploads.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const src=[path.join(__dirname,'../src'),path.join(__dirname,'../dev81/src')].find(p=>fs.existsSync(path.join(p,'core/math.js')));
const read=file=>fs.readFileSync(path.join(src,file+'.js'),'utf8');
function source(file,name){
 const local=path.join(__dirname,name+'.js');
 return fs.existsSync(local)?fs.readFileSync(local,'utf8'):read(file)
}
const packed=source('graphics/packed-geometry','packed-geometry');
const parts=['core/math','graphics/geometry','core/traveler-profile','characters/traveler-body',
 'characters/traveler-head','characters/cropped-hair','characters/natural-head','characters/traveler-gear',
 'characters/crowd','characters/traits','characters/coiffure','characters/armour','characters/humans'];
// Prove the standalone file can be evaluated before the base class.
const api=Function(packed+'\n'+parts.map(read).join('\n')+';return {PackedGeometry,Geometry,TravelerProfile,buildHuman}')();
const {PackedGeometry,Geometry,TravelerProfile:T,buildHuman}=api;
const channels=['data','types','bones','uvs'];
const profile=T.reference(617);
function upload(g){
 const streams=[];
 for(const name of channels){
  const a=g[name],type=(name==='types'||name==='bones')?Uint8Array:Float32Array;
  streams.push(a?(a instanceof type?a:new type(a)):null)
 }
 return streams
}
function bench(mode,only){
 const before=process.memoryUsage(),start=performance.now();
 const g=mode==='plain'?new Geometry(617):new PackedGeometry(mode==='reserved'?(only?917504:1572864):65536,617);
 for(const part of only?[2]:[0,1,2])T.drawPiece(g,part,1,profile);
 const buffers=upload(g),lengths=buffers.map(a=>a?.byteLength||0),end=performance.now(),after=process.memoryUsage();
 const mib=n=>+(n/1048576).toFixed(1),peak=process.resourceUsage().maxRSS*1024;
 const result={mode,part:only?'head':'all',triangles:g.data.length/27,capacity:g.capacity,
  uploadedMiB:mib(lengths.reduce((a,b)=>a+b,0)),rssBeforeMiB:mib(before.rss),peakMiB:mib(peak),
  peakOverStartMiB:mib(peak-before.rss),rssAfterMiB:mib(after.rss),ms:Math.round(end-start)};
 assert.equal(buffers[0][0],Math.fround(g.data[0]));console.log(JSON.stringify(result))
}
function compare(name,draw){
 const a=new Geometry(617),b=new PackedGeometry(7,617);
 for(const g of [a,b])draw(g);
 assert.equal(a.rand(),b.rand(),'seed mismatch');
 for(const k of ['material','bone','uvFace'])assert.deepEqual(b[k],a[k]);
 const streams=upload(a);
 for(let j=0;j<4;j++){
  const k=channels[j],other=streams[j],typed=b[k];
  if(!other){assert.equal(typed,null);continue}
  assert(typed instanceof other.constructor,name+' type '+k);assert.equal(typed.length,other.length,name+' count '+k);
  const bytes=t=>Buffer.from(t.buffer,t.byteOffset,t.byteLength);
  assert(bytes(typed).equals(bytes(other)),name+' byte mismatch in '+k);
  assert(typed.every(Number.isFinite),name+' non-finite '+k)
 }
 assert(b.vertices<=b.capacity);assert.equal(b.vertices*9,a.data.length);
 console.log('PASS:',name,b.vertices/3,'triangles, all uploaded bytes match')
}
function primitive(g){
 const a=[1,0,0],b=[0,1,0],c=[0,0,1],d=[1,1,1];
 g.tri(a,b,c,'#0100ef');g.bone=6;
 g.quad(d,c,b,a,'#010203');g.bone=0;g.material=3;
 g.shadedTri(a,b,c,'#0000ff','#00ff00','#ff0000',a,b,c);
 g.material=0;g.uvFace=[.2,.3,.4,.5,.6,.7];
 g.smoothTri(a,b,c,'#f1ad45',a,b,c);g.uvFace=null;
 g.box(.5,.5,0,.3,.4,.2,'#abcdef',.5,.7,1.3);
 g.beam([0,1,1],[0,2,1],.3,'#896754')
}
function basic(){
 assert.doesNotThrow(()=>Function(packed)());
 for(const k of [-1,3.5,'3',null,NaN,Infinity,1e9])assert.throws(()=>new PackedGeometry(k));
 const g=new PackedGeometry(0);
 assert.equal(g.data.length,0);assert.equal(g.types,null);assert.equal(g.uvs,null);assert.equal(g.bones,null);
 g.tri([1,0,0],[0,1,0],[0,0,1],'#ffffff');
 const old=g.data;g.reserve(320);assert.deepEqual(g.data,old);assert.equal(old.length,27);
 assert.throws(()=>g.reserve(-1));assert.throws(()=>g.reserve(1e12));
 assert.throws(()=>g.appendPacked(new Float64Array(27)));assert.throws(()=>g.appendPacked(new Float32Array(54),new Uint8Array(5)));
 const two=new PackedGeometry(2);primitive(two);
 const original=two.data,material=two.types,bones=two.bones,uv=two.uvs;
 const t=new PackedGeometry(0);t.appendPacked(original,material,bones,uv);
 assert.equal(t.data.buffer,original.buffer);assert.equal(t.types.buffer,material.buffer);
 t.appendPacked(g.data);t.appendPacked(original,material,bones,uv);
 assert.equal(t.vertices,two.vertices*2+3);assert.deepEqual(t.uvs.subarray(uv.length,uv.length+6),new Float32Array(6).fill(-2));
 assert.deepEqual(t.types.subarray(material.length,material.length+3),new Uint8Array(3));
 assert.deepEqual(t.data.subarray(-original.length),original);
 compare('primitives, deferred channels and growth',primitive);
 compare('position and normal only',g=>g.box(0,0,0,1,1,1,'#ee99a0'));
 const ref=T.reference(617),other={...T.random(6134,{frame:1,style:1}),wear:2,pack:0,audio:0};
 for(const [name,lod,p] of [['natural',1,ref],['alternative',.5,other]]){
  for(let i=0;i<3;i++)compare(name+' '+['body','gear','head'][i],g=>T.drawPiece(g,i,lod,p))
 }
 compare('street clothes',g=>buildHuman(g,'weaver','tang',5257,null,{lod:1,style:'anime',age:26}));
 compare('guard armour',g=>buildHuman(g,'guard','tang',1111,null,{lod:0,style:'natural',age:40}))
}
if(process.argv[2]==='--measure')bench(process.argv[3],process.argv[4]==='head');
else if(process.argv[2]==='--bench'){
 const run=require('node:child_process').execFileSync;
 for(const target of ['head','all'])for(const mode of ['plain','packed','reserved']){
  const row=run(process.execPath,['--max-old-space-size=1024',__filename,'--measure',mode,target],{encoding:'utf8'});
  console.log(JSON.parse(row))
 }
}else basic();
