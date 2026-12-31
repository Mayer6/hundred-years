'use strict';
// A close look at the current character, inside the same WebGL world.
// Temporary light, viewing angle and distance never change game state.
const portraitView=(()=>{
 let active=false,turn=0,framing='face',light='world',drag=null,index=0,selected=null;
 let list=[],portraitReady=false,previousDrawing=false;
 function subject(){
  if(!active||!selected||!conversation)return conversation;
  // In demo mode only, cast another resident in the original standing
  // position. Never move a resident or start an interaction from afar.
  if(selected===conversation)return selected;
  return {...selected,x:conversation.x,z:conversation.z,rot:conversation.rot,
   pose:'talk',walking:false,preview:true}
 }
 function choose(i){
  if(!list.length)return;
  index=(i+list.length)%list.length;selected=list[index];
  portraitReady=false;portraitTime=0;turn=0;
  show()
 }
 function ready(on){
  portraitReady=!!on;
  $('savePortrait').disabled=!on;
  $('savePortrait').textContent=on?'留影':'生成中'
 }
 function capture(){
  if(!active||!portraitReady||previousDrawing)return;
  const view=$('view'),record=selected;
  previousDrawing=true;
  try{
   // Capture in the same task as drawing. The normal WebGL canvas uses
   // preserveDrawingBuffer:false and the browser may discard it afterward.
   drawFrame(0);
   view.toBlob(blob=>{
    previousDrawing=false;
    if(!blob){toast('留影失败，可在浏览器中截屏。');return}
    const url=URL.createObjectURL(blob),a=document.createElement('a');
    a.href=url;a.download='hundred-years-'+record.id+'-'+record.traits.age+'.png';
    a.click();setTimeout(()=>URL.revokeObjectURL(url),15000)
   },'image/png')
  }catch{previousDrawing=false;toast('当前浏览器不支持留影，可以直接截屏。')}
 }
 const stage=()=> $('portraitStage');
 const modes={face:'面部',bust:'半身',figure:'全身'};
 const lights={world:'现场',sun:'斜阳',lantern:'灯下'};
 const show=()=>{
  $('portraitName').textContent=nearName(selected)+' · '+selected.traits.age+' 岁';
  $('portraitIndex').textContent=(index+1)+' / '+list.length;
  $('portraitCast').hidden=list.length<2;
  ready(portraitReady);
  $('portraitDegree').textContent=(turn>0?'+':'')+Math.round(turn)+'°';
  for(const [key,value] of [['frame',framing],['light',light]]){
   for(const el of stage().querySelectorAll('[data-'+key+']')){
    el.setAttribute('aria-pressed',String(el.dataset[key]===value))
   }
  }
 };
 function setActive(on){
  active=!!on;drag=null;turn=0;framing='face';light='world';
  portraitReady=false;selected=on?conversation:null;
  list=on?[conversation]:[];
  if(on&&demo){
   const first=[],rest=[],jobs=new Set([conversation.job]);
   for(const f of level.folks){
    if(f===conversation||f.pursuit)continue;
    if(jobs.has(f.job))rest.push(f);else{first.push(f);jobs.add(f.job)}
   }
   list.push(...first,...rest)
  }
  index=0;
  $('veil').classList.toggle('portraitInspect',active);
  stage().hidden=!active;
  $('panel').setAttribute('aria-labelledby',active?'portraitName':'heading');
  if(active){voices.stop();show();$('returnPortrait').focus({preventScroll:true})}
 }
 function exit(){
  setActive(false);($('portraitBtn')||$('dismiss')).focus({preventScroll:true})
 }
 function command(action,value){
  if(!conversation)return;
  if(action==='enter'){setActive(true);return}
  if(!active)return;
  if(action==='exit'){exit();return}
  if(action==='next'||action==='prev'){choose(index+(action==='next'?1:-1));return}
  if(action==='save'){capture();return}
  if(action==='light'&&Object.hasOwn(lights,value))light=value;
  if(action==='frame'&&Object.hasOwn(modes,value))framing=value;
  if(action==='turn')turn=clamp(turn+Number(value),-105,105);
  if(action==='front')turn=0;
  show()
 }
 function key(e){
  if(!conversation||e.ctrlKey||e.metaKey||e.altKey)return false;
  if(e.code==='KeyZ'){if(!e.repeat)active?exit():setActive(true);return true}
  if(!active)return false;
  if(e.code==='Escape'){exit();return true}
  if(e.code==='PageUp'||e.code==='PageDown'){
   choose(index+(e.code==='PageDown'?1:-1));return true
  }
  if(e.code==='ArrowLeft'||e.code==='ArrowRight'){
   command('turn',e.code==='ArrowLeft'?-8:8);return true
  }
  if(e.code==='ArrowDown'||e.code==='ArrowUp'){
   const keys=Object.keys(modes);
   command('frame',keys[clamp(keys.indexOf(framing)+(e.code==='ArrowUp'?-1:1),0,2)]);
   return true
  }
  return false
 }
 function camera(person,heading,reach,targetY){
  const tall=person.traits.tall,aspect=innerWidth/innerHeight;
  const face=framing==='face',full=framing==='figure';
  // The optical axis is parallel to the street. Compensate for the
  // distance from the neck to the cornea at steep profile angles.
  const d=Math.max(.21,reach-.106*tall*Math.cos(turn*PI/180));
  const margin=innerHeight<520?.113:innerWidth<=510?.095:full?.066:.063;
  const coverage=(face?.43:full?2.52:1.055)*tall;
  const width=(face?.317:full?1.09:.63)*tall;
  const focal=2*d/Math.max(coverage,width/aspect);
  const y=full?.84*tall:targetY+(face?.009:-.158)*tall;
  return {x:person.x-sin(heading)*reach,z:person.z+cos(heading)*reach,y:y-2*margin*d/focal,
   yaw:heading,pitch:0,focal,focusAt:d,showcase:true,headshot:face}
 }
 function adjust(scene,camera,skyHour){
  if(!active)return skyHour;
  const actor=scene.find(p=>p.portrait);
  if(!actor)return skyHour;
  if(portraitReady!==!!actor.mesh.delta)ready(!!actor.mesh.delta);
  actor.rot+=turn*PI/180;
  if(light==='world')return skyHour;
  scene.rain=scene.fog=0;
  scene.inside=false;
  scene.lights.length=0;
  if(light==='sun')return 16.8;
  const a=camera.yaw;
  scene.lights.push([actor.x-.53*cos(a)-.38*sin(a),actor.eyeY+.14,actor.z-.53*sin(a)+.38*cos(a),1.12,1]);
  return 21
 }
 function init(){
  const orbit=$('portraitTurn');
  orbit.onpointerdown=e=>{
   if(!active||drag)return;
   drag={id:e.pointerId,x:e.clientX,turn};
   orbit.setPointerCapture(e.pointerId)
  };
  orbit.onpointermove=e=>{
   if(drag?.id!==e.pointerId)return;
   turn=clamp(drag.turn+(e.clientX-drag.x)*200/Math.max(275,Math.min(innerWidth,innerHeight)),-105,105);
   $('portraitDegree').textContent=(turn>0?'+':'')+Math.round(turn)+'°'
  };
  orbit.onlostpointercapture=()=>{drag=null};
  orbit.onwheel=e=>{
   if(!active)return;
   e.preventDefault();
   const names=Object.keys(modes),index=names.indexOf(framing);
   command('frame',names[clamp(index+Math.sign(e.deltaY),0,2)])
  };
 }
 return {init,subject,get active(){return active},command,reset(){if(active)setActive(false)},adjust,camera,key}
})();
