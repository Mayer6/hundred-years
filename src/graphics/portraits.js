'use strict';
// A single mesh and a small delta atlas per speaker replace multiple full
// meshes. Deliver rest first, then one target at a time. All GPU resources
// are created, cached, and freed by the renderer on the main thread.
function portraitPool(upload,lookup,addTarget){
 let worker=null,session=0,failed=false,jobNumber=0,outstanding=null,timeout=0;
 let localKey='',localBind=null,localSkip=0;
 const local=location.protocol!=='https:'&&location.protocol!=='http:';
 function release(){
  clearTimeout(timeout);session++;outstanding=null;
  if(worker){
   worker.onerror=worker.onmessageerror=worker.onmessage=null;
   worker.terminate();worker=null
  }
  localKey='';localBind=null;localSkip=0
 }
 function fallback(){
  failed=true;release();
  Stream.request('portrait')
 }
 function use(data){
  const {key,vertices,materials,uvs,ids,rows,pixels,index,toolSpan}=data;
  if(data.error)return false;
  if(index===-1){
   if(!vertices?.length||vertices.length!==materials?.length*9||uvs?.length!==2*materials.length||
      ids?.length!==materials.length||!Number.isInteger(rows)||rows<1||rows>256)return false;
   if(toolSpan&&(!Array.isArray(toolSpan)||toolSpan.length!==2||
      !toolSpan.every(n=>Number.isInteger(n)&&n%3===0&&n>=0&&n<=materials.length)||toolSpan[0]>=toolSpan[1]))return false;
   if(!lookup(key))upload(key,vertices,materials,null,uvs,ids,rows,toolSpan)
  }else{
   const m=lookup(key);if(!m)return true;
   if(!Number.isInteger(index)||index<0||index>=6||pixels?.length!==512*m.rows*4)return false;
   addTarget(m,index,pixels)
  }
  return true
 }
 function startThread(info){
  try{
   if(!worker){
    worker=new Worker('src/characters/portrait-worker.js'+(typeof assetQuery==='string'?assetQuery:''));
    const background=worker,token=session;
    worker.onerror=e=>{e.preventDefault?.();if(worker===background&&token===session)fallback()};
    worker.onmessageerror=()=>{if(worker===background&&token===session)fallback()};
    worker.onmessage=({data})=>{
     if(worker!==background||token!==session)return;
     if(!outstanding||data.session!==session||data.number!==outstanding.number||
        data.key!==outstanding.key||data.index!==outstanding.index)return;
     clearTimeout(timeout);outstanding=null;
     if(!use(data))fallback()
    }
   }
   outstanding={...info,session,number:++jobNumber};
   const expected=outstanding;
   timeout=setTimeout(()=>{if(outstanding===expected)fallback()},15000);
   worker.postMessage(outstanding)
  }catch{fallback()}
 }
 function request(id,job,era,seed,age){
  const key='actor:portrait:'+id+'_rig'+(Number.isInteger(age)?age:''),m=lookup(key);
  const index=m?m.done.findIndex(value=>!value):-1;
  if(m&&index<0)return m;
  if(!failed&&!local&&typeof Worker==='function'){
   if(!outstanding)startThread({key,job,era,seed,age,index});
   return m||null
  }
  if(!Stream.request('portrait'))return null;
  // A folder opened through file:// cannot use a same-origin file worker.
  // Leave the already-visible portrait on screen while filling each layer.
  if(m&&localSkip>0){localSkip--;return m}
  if(!m||!localBind||localKey!==key){
   const result=makeFaceBind(job,era,seed,age);
   localBind=result.bind;localKey=key;localSkip=1;
   if(!m)use({key,index:-1,...result.mesh});
   return lookup(key)
  }
  use({key,index,pixels:bakeFaceLayer(localBind,index)});
  if(index===5){localBind=null;localKey=''}
  localSkip=1;
  return m
 }
 return {request,release}
}
