'use strict';
// No external assets. Only compact numerical changes after the rest mesh.
// Import the exact same revision as the parent page on a cached deployment.
const revision=self.location?.search||'';
importScripts(...['../core/math.js','../graphics/geometry.js','crowd.js','traits.js','coiffure.js','armour.js','portrait.js','facial-rig.js'].map(path=>path+revision));
let bind=null,active='';
self.onmessage=({data})=>{
 const {key,job,era,seed,age,style,index,session,number}=data;
 const reply={key,index,session,number};
 try{
  if(index===-1||key!==active||!bind){
   const result=makeFaceBind(job,era,seed,age,style);
   active=key;bind=result.bind;
   if(index===-1){
    const {vertices,materials,uvs,ids}=result.mesh;
    self.postMessage({...reply,...result.mesh},[vertices.buffer,materials.buffer,uvs.buffer,ids.buffer]);return
   }
  }
  const pixels=bakeFaceLayer(bind,index);
  if(index===5){bind=null;active=''}
  self.postMessage({...reply,pixels},[pixels.buffer])
 }catch(err){self.postMessage({...reply,error:String(err.message)})}
};
