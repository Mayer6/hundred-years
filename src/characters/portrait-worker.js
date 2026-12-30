'use strict';
// This thread is used only by web-served games. Standalone local folders
// generate the exact same meshes on the main thread.
importScripts('../core/math.js','../graphics/geometry.js','crowd.js','portrait.js');
self.onmessage=({data})=>{
 const {key,job,era,seed,pose,session}=data;
 try{
  const g=new Geometry(123);
  buildPortrait(g,job,era,seed,null,pose);
  const vertices=new Float32Array(g.data),materials=new Uint8Array(g.types);
  self.postMessage({key,session,vertices,materials},[vertices.buffer,materials.buffer])
 }catch(error){self.postMessage({key,session,error:String(error.message)})}
};
