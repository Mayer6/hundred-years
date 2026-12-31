'use strict';
// The renderer owns all meshes. Only a single outstanding build and the
// current frame's missing, visible LODs are kept here. No pending mesh holds
// a renderer handle that might have expired while the actor was off screen.
function makeCrowdStream(upload,lookup,mesh){
 const threaded=typeof location!=='undefined'&&/^https?:$/.test(location.protocol)&&typeof Worker==='function';
 const wants=new Map();
 let worker=null,session=0,number=0,flight=null,timer=0,failed=false,open=false,spent=false;
 const keyFor=(id,lod)=>(lod===0?'actor:face:':lod===1?'actor:body:':'actor:far:')+id;
 function begin(){
  // Re-ranking from scratch also drops actors that left the ward, moved
  // behind the player or changed their desired level since last frame.
  wants.clear();open=true;spent=false
 }
 function release(){
  session++;clearTimeout(timer);timer=0;flight=null;wants.clear();
  const old=worker;worker=null;old?.terminate();
  open=false;spent=false;failed=false
 }
 function fallback(){
  // Keep the current requests, but never start a heavy synchronous build
  // inside a Worker event. Only end() may spend the next frame's slot.
  session++;clearTimeout(timer);timer=0;flight=null;failed=true;
  const old=worker;worker=null;old?.terminate()
 }
 function build(task){
  return mesh(task.key,g=>buildHuman(g,task.job,task.era,task.seed,null,{lod:task.lod,style:task.style,age:task.age}))
 }
 function request(id,job,era,seed,lod,distance,priority=false,style='natural',age){
  id=actorAppearanceId(id,style,age);
  if(!open)begin();
  if(lod!==0&&lod!==1){
   wants.delete(id);
   return mesh(keyFor(id,2),g=>buildPerson(g,job,era,seed,null,true,style,age))
  }
  const key=keyFor(id,lod),hit=lookup(key);
  if(hit){wants.delete(id);return hit}
  const task={id,key,job,era,seed,lod,distance,priority,style,age};
  // Only the designated speaker or opening subject may bypass the queue.
  // A synchronous build counts against the local budget even on file://.
  if(priority&&!spent&&flight?.key!==key){
   spent=true;wants.delete(id);return build(task)
  }
  const last=wants.get(id);
  if(!last||lod<last.lod||priority&&!last.priority||distance<last.distance)wants.set(id,task);
  // Reuse a cached neighbouring level while crossing a threshold. All
  // three meshes use the same bind dimensions and the same joint palette.
  return lookup(keyFor(id,1-lod))||mesh(keyFor(id,2),g=>buildPerson(g,job,era,seed,null,true,style,age))
 }
 function next(){
  let best=null;
  for(const task of wants.values()){
   if(!best||+task.priority>+best.priority||
     task.priority===best.priority&&(task.lod<best.lod||task.lod===best.lod&&task.distance<best.distance)){
    best=task
   }
  }
  return best
 }
 function valid(data){
  const {vertices,materials,bones,uvs}=data,count=materials?.length||0;
  return !data.error&&vertices instanceof Float32Array&&materials instanceof Uint8Array&&
   bones instanceof Uint8Array&&uvs instanceof Float32Array&&count>0&&count%3===0&&
   vertices.length===9*count&&bones.length===count&&uvs.length===2*count
 }
 function start(task){
  try{
   if(!worker){
    const background=new Worker('src/characters/crowd-worker.js'+(typeof assetQuery==='string'?assetQuery:''));
    worker=background;
    background.onerror=e=>{
     e.preventDefault?.();
     if(worker===background)fallback()
    };
    background.onmessageerror=()=>{if(worker===background)fallback()};
    background.onmessage=({data})=>{
     if(worker!==background||!flight||!data||data.session!==session||
       data.number!==flight.number||data.key!==flight.key)return;
     const item=flight;flight=null;clearTimeout(timer);timer=0;
     const target=wants.get(item.id);
     // An actor can cross several thresholds or leave the map while this
     // build is in flight. Old-session buffers are never uploaded.
     if(!target||target.key!==item.key||target.seed!==item.seed||
       target.job!==item.job||target.era!==item.era)return;
     if(!valid(data)){fallback();return}
     wants.delete(item.id);
     if(!lookup(item.key))upload(item.key,data.vertices,data.materials,data.bones,data.uvs)
    }
   }
   const current={...task,session,number:++number};flight=current;
   timer=setTimeout(()=>{if(flight===current)fallback()},15000);
   worker.postMessage(current)
  }catch{fallback()}
 }
 function end(){
  if(!open)return;
  open=false;
  if(flight||!wants.size)return;
  const task=next();
  if(threaded&&!failed){
   start(task);
   if(!failed)return
  }
  if(!spent){
   spent=true;wants.delete(task.id);
   if(!lookup(task.key))build(task)
  }
 }
 return {begin,request,end,release}
}
