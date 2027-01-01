'use strict';
// Each reconstruction owns a worker. Closing the editor, changing a mask
// or cancelling a job drops every temporary raster and buffer together.
const revision=self.location?.search||'';
function loadPieces(names){importScripts(...names.map(path=>path+'.js'+revision))}
self.onmessage=({data})=>{
 const {kind,frames,options,mesh,size}=data;
 const progress=(fraction,label)=>self.postMessage({kind:'progress',fraction,label});
 try{
  if(kind==='sample'){
   loadPieces(['../core/math','../graphics/geometry','../graphics/packed-geometry','../core/traveler-profile',
    'traveler-body','traveler-gear','natural-head','sample-views']);
   const sample=SampleViews.build(768,progress);
   self.postMessage({kind,result:sample},sample.map(f=>f.pixels.buffer));return
  }
  loadPieces(['visual-hull']);
  if(kind==='build'){
   const result=MultiHull.build(frames,options,progress);
   const transfers=[result.positions.buffer,result.normals.buffer,result.colors.buffer,result.indices.buffer];
   if(result.reference?.positions)transfers.push(result.reference.positions.buffer);
   self.postMessage({kind,result},transfers);return
  }
  if(kind==='bake'){
   loadPieces(['hull-atlas']);
   const result=HullAtlas.bake(mesh,frames,{size},progress);
   const buffers=[...new Set(Object.values(result).filter(ArrayBuffer.isView).map(a=>a.buffer))];
   self.postMessage({kind,result},buffers);return
  }
  if(kind==='glb'||kind==='obj'){
   if(kind==='glb'&&mesh.atlas)loadPieces(['hull-atlas']);
   const result=kind==='glb'?(mesh.atlas?HullAtlas.glb(mesh,mesh.atlas):MultiHull.glb(mesh)):MultiHull.obj(mesh);
   self.postMessage({kind,result},result instanceof ArrayBuffer?[result]:[]);return
  }
  throw Error('未知建模操作。')
 }catch(e){self.postMessage({kind:'error',message:e.message||'建模失败。'})}
};
