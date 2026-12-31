'use strict';
// One job per message, with exactly four transferable geometry streams.
// The renderer and the worker load the same revision of the game sources.
const revision=self.location?.search||'';
importScripts(...['../core/math.js','../graphics/geometry.js','crowd.js','traits.js','coiffure.js','armour.js','humans.js'].map(file=>file+revision));
self.onmessage=({data})=>{
 const {key,job,era,seed,lod,style,age,session,number}=data;
 const reply={key,session,number};
 try{
  if(lod!==0&&lod!==1)throw Error('Missing actor detail level');
  const g=new Geometry(123);
  buildHuman(g,job,era,seed,null,{lod,style,age});
  const vertices=new Float32Array(g.data),materials=new Uint8Array(g.types),
    bones=new Uint8Array(g.bones),uvs=new Float32Array(g.uvs);
  self.postMessage({...reply,vertices,materials,bones,uvs},
    [vertices.buffer,materials.buffer,bones.buffer,uvs.buffer])
 }catch(err){self.postMessage({...reply,error:String(err.message)})}
};
