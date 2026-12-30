'use strict';
// The main thread continues drawing the normal talking character while the
// finer mesh is generated. Only the WebGL thread owns GPU buffers.
function portraitPool(upload,lookup){
 let worker=null,session=0,failed=false,inFlight=null,timeout=0;
 const pending=new Map();
 const local=location.protocol!=='https:'&&location.protocol!=='http:';
 function release(){
  clearTimeout(timeout);session++;pending.clear();inFlight=null;
  worker?.terminate();worker=null
 }
 function fallback(){
  failed=true;release();
  Stream.request('portrait')
 }
 function pump(){
  if(inFlight||!pending.size||failed)return;
  try{
   if(!worker){
    worker=new Worker('src/characters/portrait-worker.js');
    worker.onerror=e=>{e.preventDefault();fallback()};
    worker.onmessage=e=>{
     const {key,session:stamp,vertices,materials,error}=e.data;
     if(stamp!==session||inFlight!==key)return;
     clearTimeout(timeout);
     if(error||!vertices?.length||vertices.length!==materials?.length*9){fallback();return}
     upload(key,vertices,materials);inFlight=null;pump()
    }
   }
   const next=pending.values().next().value;
   inFlight=next.key;pending.delete(inFlight);
   timeout=setTimeout(fallback,11000);
   worker.postMessage(next)
  }catch{fallback()}
 }
 function request(id,job,era,seed,gesture,pose){
  const prefix='actor:portrait:'+id+'_',key=prefix+gesture,rest=prefix+'0';
  const hit=lookup(key);if(hit)return hit;
  if(failed||local||typeof Worker!=='function'){
   if(!Stream.request('portrait'))return null;
   const g=new Geometry(123);buildPortrait(g,job,era,seed,null,pose);
   return upload(key,new Float32Array(g.data),new Uint8Array(g.types))
  }
  const queue=(name,p)=>{
   if(inFlight===name||pending.has(name))return;
   if(pending.size>=5)pending.delete(pending.keys().next().value);
   pending.set(name,{key:name,job,era,seed,pose:p,session})
  };
  const neutral=gesture?lookup(rest):null;
  if(!neutral)queue(rest,{});
  if(gesture)queue(key,pose);
  pump();return neutral||null
 }
 return {request,release}
}
