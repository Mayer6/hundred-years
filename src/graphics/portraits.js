'use strict';
// A single mesh and a small delta atlas per speaker replace multiple full
// meshes. Deliver rest first, then one target at a time. All GPU resources
// are created, cached, and freed by the renderer on the main thread.
function validPendants(parts,count){
 if(!Array.isArray(parts)||parts.length>8)return false;
 let previous=0;
 for(const part of parts){
  if(!Array.isArray(part)||part.length!==6||!part.every(Number.isFinite))return false;
  const [start,end,x,y,z,kind]=part;
  if(!Number.isInteger(start)||!Number.isInteger(end)||start%3||end%3||
    start<previous||end<=start||end>count||Math.max(Math.abs(x),Math.abs(y),Math.abs(z))>3||
    ![1,2,3,4].includes(kind))return false;
  previous=end
 }
 return true
}
function portraitPool(upload,lookup,addTarget){
 let worker=null,session=0,failed=false,jobNumber=0,outstanding=null,timeout=0;
 let wanted='',localKey='',localBind=null,localSkip=0;
 const local=location.protocol!=='https:'&&location.protocol!=='http:';
 function release(){
  clearTimeout(timeout);session++;outstanding=null;
  if(worker){
   worker.onerror=worker.onmessageerror=worker.onmessage=null;
   worker.terminate();worker=null
  }
  suspend()
 }
 function suspend(){wanted=localKey='';localBind=null;localSkip=0}
 function fallback(){
  failed=true;release();
  Stream.request('portrait')
 }
 function use(data){
  const {key,vertices,materials,uvs,ids,rows,pixels,index,toolSpan,pendants}=data;
  if(data.error)return false;
  if(index===-1){
   if(!vertices?.length||vertices.length!==materials?.length*9||uvs?.length!==2*materials.length||
      ids?.length!==materials.length||!Number.isInteger(rows)||rows<1||rows>256)return false;
   if(toolSpan&&(!Array.isArray(toolSpan)||toolSpan.length!==2||
      !toolSpan.every(n=>Number.isInteger(n)&&n%3===0&&n>=0&&n<=materials.length)||toolSpan[0]>=toolSpan[1]))return false;
   if(pendants&&!validPendants(pendants,materials.length))return false;
   if(!lookup(key))upload(key,vertices,materials,null,uvs,ids,rows,toolSpan,pendants)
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
     if(wanted===data.key&&!use(data))fallback()
    }
   }
   outstanding={...info,session,number:++jobNumber};
   const expected=outstanding;
   timeout=setTimeout(()=>{if(outstanding===expected)fallback()},15000);
   worker.postMessage(outstanding)
  }catch{fallback()}
 }
 function request(id,job,era,seed,age,style='natural'){
  const key='actor:portrait:'+id+'_rig'+(Number.isInteger(age)?age:'')+(style==='anime'?'a':''),m=lookup(key);
  wanted=key;
  const index=m?m.done.findIndex(value=>!value):-1;
  if(m&&index<0)return m;
  if(!failed&&!local&&typeof Worker==='function'){
   if(!outstanding)startThread({key,job,era,seed,age,style,index});
   return m||null
  }
  if(!Stream.request('portrait'))return m||null;
  // A folder opened through file:// cannot use a same-origin file worker.
  // Leave the already-visible portrait on screen while filling each layer.
  if(m&&localSkip>0){localSkip--;return m}
  if(!m||!localBind||localKey!==key){
   const result=makeFaceBind(job,era,seed,age,style);
   localBind=result.bind;localKey=key;localSkip=1;
   if(!m)use({key,index:-1,...result.mesh});
   return lookup(key)
  }
  use({key,index,pixels:bakeFaceLayer(localBind,index)});
  if(index===5){localBind=null;localKey=''}
  localSkip=1;
  return m
 }
 return {request,release,suspend}
}

// A small, independent pendulum for each earring, lock, ribbon and pin.
// Use rest-space anchors and closed-form damped motion. Repeated shadow
// draws or a PNG capture at the same time never advance a second step.
function ornamentRig(){
 const pivots=new Float32Array(8*4),spans=new Float32Array(8*4);
 const result={pivots,spans,count:0};
 const angles=new Float64Array(8),rates=new Float64Array(8);
 const length=[0,.032,.241,.201,.081],loss=[0,4.27,3.842,2.29,3.38];
 let previous=null,turn=0,lastTime=0;
 function reset(){previous=null;angles.fill(0);rates.fill(0);result.count=0}
 function step(actor,time){
  const parts=actor?.mesh?.pendants;
  if(!parts?.length||!actor.portrait||actor.art!=='anime'){reset();return result}
  const h=actor.eyeY||1.55;
  const looking=actor.expression?.[2]||0;
  const yaw=actor.rot+.038*(Math.sin(time*.88)+.47*Math.sin(time*1.71))+
   .032*looking*(actor.mesh.done?.[looking<0?2:3]||0);
  if(previous!==parts||time<lastTime||time-lastTime>.75){
   reset();previous=parts;lastTime=time;turn=yaw;
   result.count=parts.length;
   for(let i=0;i<result.count;i++){
    const [a,b,x,y,z,kind]=parts[i];
    spans.set([a,b,0,0],4*i);pivots.set([x,y,z,kind],4*i)
   }
  }
  const dt=time-lastTime,delta=Math.atan2(Math.sin(yaw-turn),Math.cos(yaw-turn));
  for(let i=0;i<result.count;i++){
   const k=i*4,kind=pivots[k+3],s=Math.sign(pivots[k]);
   const size=length[kind]*h/1.55;
   const damping=loss[kind],w2=9.81/size,w=Math.sqrt(w2-damping*damping);
   const gain=kind===1?.12:kind===4?.156:kind===2?.071:.134;
   if(dt>0||delta){
    const impulse=Math.max(-.19,Math.min(.19,delta));
    const u=angles[i]-gain*impulse;
    const speed=rates[i]-gain*impulse*w*.87;
    const phase=w*dt,attenuation=Math.exp(-dt*damping),a=Math.cos(phase),b=Math.sin(phase)/w;
    angles[i]=attenuation*(u*a+(speed+damping*u)*b);
    rates[i]=attenuation*(speed*a-(speed*damping+w2*u)*b);
   }
   const drift=.48*Math.sin(time*2.93+i*.47)+.32*Math.sin(time*1.87-s*.67)+.20*Math.sin(time*4.21+.67*i);
   spans[k+2]=Math.max(-.17,Math.min(.17,angles[i]+drift*(kind===1?.047:kind===2?.022:.038)));
   spans[k+3]=.41*angles[i]*s+.017*Math.sin(time*2.09+s*.89+.5*i)
  }
  turn=yaw;lastTime=time;return result
 }
 return {step,reset}
}
const ornamentGLSL=`
 uniform int partCount;
 uniform vec4 locks[8],hinges[8];
 void animateOrnaments(inout vec3 v,inout vec3 n){
  if(partCount<=0||float(gl_VertexID)<locks[0].x)return;
  for(int i=0;i<8;i++){
   if(i>=partCount)break;
   vec4 span=locks[i];
   if(float(gl_VertexID)<span.x)break;
   if(float(gl_VertexID)>=span.y)continue;
   vec4 anchor=hinges[i];
   vec3 offset=v-anchor.xyz;
   bool fibre=anchor.w==2.||anchor.w==3.;
   float bend=fibre?smoothstep(.0,.218,-offset.y):1.;
   vec2 angle=span.zw*bend,cs=cos(angle),sn=sin(angle);
   mat2 spin=mat2(cs.x,sn.x,-sn.x,cs.x);
   mat2 swing=mat2(cs.y,sn.y,-sn.y,cs.y);
   offset.xy=spin*offset.xy;offset.yz=swing*offset.yz;
   n.xy=spin*n.xy;n.yz=swing*n.yz;
   v=anchor.xyz+offset;break;
  }
 }`;
