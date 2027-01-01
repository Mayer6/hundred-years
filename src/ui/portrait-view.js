'use strict';
// A close look at the current character, inside the same WebGL world.
// Temporary light, viewing angle and distance never change game state.
const portraitView=(()=>{
 let active=false,turn=0,framing='face',light='world',drag=null,index=0,selected=null;
 let list=[],portraitReady=false,previousDrawing=false,year=0,preview=null;
 let mood='natural',affect=0,articulation=0,lastT=0;
 let shooting=false,vertical=false,cursor=0,attention=0,attentionAt=-5;
 let directory=false,rows=[],catalogYear=-1;
 function closeDirectory(focus=false){
  if(!directory)return;
  directory=false;$('castSheet').hidden=true;$('openCast').setAttribute('aria-expanded','false');
  if(focus)$('openCast').focus({preventScroll:true})
 }
 function searchDirectory(){
  if(!active||!demo||!directory)return;
  const query=$('castSearch').value.trim().slice(0,15),job=$('castTrade').value;
  const entries=rows.filter(f=>(job===''||String(f.job)===job)&&f.name.includes(query));
  $('castHeading').textContent='街坊名册 · '+entries.length+' 人';
  $('castList').innerHTML=entries.map(f=>
   '<button class="castChoice" data-do="portrait:pick:'+f.index+'" aria-pressed="'+(f.index===index)+'">'+
   '<span>'+esc(f.name)+'</span><small>'+esc(titles[f.job])+'　'+f.age+' 岁</small></button>'
  ).join('')||'<p class="emptyCast">没有符合条件的街坊</p>';
  $('castList').scrollTop=0
 }
 function openDirectory(){
  if(!active||!demo||list.length<2)return;
  if(directory){closeDirectory(true);return}
  if(year!==catalogYear){
   catalogYear=year;
   rows=list.map((f,i)=>{
    const p=year===floor(state.day/360)?f:residentProfile(f.id,state.config.seed,state.config.era,year*360,f.founderName);
    return {index:i,name:p.name,age:p.traits.age,job:p.job}
   });
   $('castTrade').innerHTML='<option value="">全部职业</option>'+titles.map((name,i)=>
    '<option value="'+i+'">'+esc(name)+'</option>').join('');
   $('castTrade').value='';$('castSearch').value=''
  }
  directory=true;$('portraitYears').open=false;
  $('openCast').setAttribute('aria-expanded','true');$('castSheet').hidden=false;
  searchDirectory();$('closeCast').focus({preventScroll:true})
 }
 // Public links contain an address, relative year and camera settings.
 // The title's seed is fixed. Neither personal saves nor preferences are
 // imported, exported or modified by a link.
 function compose(path){
  if(!active||!demo||!Array.isArray(path)||!path.length)return;
  const [id,date,source,frame,rotation,expression]=path;
  const at=list.findIndex(p=>p.id===id);
  if(at<0)return;
  closeDirectory();
  if(/^\d{1,3}$/.test(date)&&+date<=100)year=+date;
  if(Object.hasOwn(lights,source))light=source;
  if(Object.hasOwn(modes,frame))framing=frame;
  if(['natural','warm','uneasy','talk'].includes(expression))mood=expression;
  choose(at);
  if(/^-?\d{1,3}$/.test(rotation))turn=clamp(+rotation,-105,105);
  show()
 }
 function animate(weights,t,seed){
  if(!active)return;
  // Gaze leads the head by a few degrees. Dampen pupil travel on a
  // profile view, where the outer edge would otherwise cross the canthus.
  const dt=Math.max(0,Math.min(.18,t-lastT));lastT=t;
  const k=1.-Math.exp(-8*dt);
  const track=drag||directory?0:cursor*clamp(1.72-(t-attentionAt)*.82,0,1);
  attention+=(track-attention)*(1.-Math.exp(-12*dt));
  const compensate=-.67*Math.sin(turn*PI/180)*clamp((91-Math.abs(turn))/31,0,1);
  const look=clamp(compensate+attention*.76+weights[2]*.71,-.93,.93);
  if(shooting)weights[1]=0;
  weights[2]=look*(1-weights[1]);
  if(!demo)return;
  const target=mood==='warm'?.85:mood==='uneasy'?-.89:weights[3];
  affect+=(target-affect)*k;
  articulation+=((mood==='talk'?1:0)-articulation)*k;
  weights[3]=affect;
  if(articulation>.01)weights[0]=faceMotion(t%6,seed,0,5.9)[0]*articulation
 }
 function previewYear(n){
  if(!active||!demo||!Number.isInteger(n)||n<0||n>100)return;
  closeDirectory();year=n;portraitTime=0;portraitReady=false;
  setupFace();show()
 }
 function setupFace(){
  preview=null;
  if(!demo||!selected)return;
  const original=selected,day=year*360;
  if(Math.floor(state.day/360)===year)return;
  const record=residentProfile(original.id,state.config.seed,state.config.era,day,original.founderName);
  preview={...original,...record,kind:titles[record.job],tall:record.traits.tall,
   modelId:original.id+'g'+record.generation+'j'+record.job,preview:true,archive:true}
 }
 function subject(){
  if(!active||!selected||!conversation)return conversation;
  // In demo mode only, cast another resident in the original standing
  // position. Never move a resident or start an interaction from afar.
  if(!preview&&selected===conversation)return selected;
  return {...(preview||selected),x:conversation.x,z:conversation.z,rot:conversation.rot,
   pose:'talk',walking:false,preview:true}
 }
 function choose(i){
  if(!list.length)return;
  closeDirectory();
  index=(i+list.length)%list.length;selected=list[index];setupFace();
  portraitReady=false;portraitTime=0;turn=0;lastT=cursor=attention=0;attentionAt=-5;
  show()
 }
 function ready(on){
  portraitReady=!!on;
  $('savePortrait').disabled=$('tallPortrait').disabled=!on||previousDrawing;
  $('savePortrait').textContent=on?'留影':'生成中'
 }
 function capture(tall=false){
  if(!active||!portraitReady||previousDrawing)return;
  const view=$('view'),record=preview||selected;
  // Snapshot the label, too. The same resident object can age or be
  // replaced while a large PNG is being encoded.
  const filename='hundred-years-'+(humanStyle==='anime'?'anime-':'')+record.id+'-g'+record.generation+'-'+record.traits.age+
   (tall?'-'+light+'-'+framing+'-3x4':'')+'.png';
  previousDrawing=shooting=true;vertical=tall;ready(true);
  const end=()=>{previousDrawing=false;if(active)ready(portraitReady)};
  try{
   // Capture in the same task as drawing. The normal WebGL canvas uses
   // preserveDrawingBuffer:false and the browser may discard it afterward.
   drawFrame(0);
   view.toBlob(blob=>{
    end();
    if(!blob){toast('留影失败，可在浏览器中截屏。');return}
    const url=URL.createObjectURL(blob),a=document.createElement('a');
    a.href=url;a.download=filename;
    a.click();setTimeout(()=>URL.revokeObjectURL(url),15000)
   },'image/png')
  }catch{end();toast('当前浏览器不支持留影，可以直接截屏。')}
  finally{
   // toBlob snapshots synchronously. Restore the full scene before the
   // next composite so a vertical export never stretches on the display.
   shooting=vertical=false;
   if(active&&tall)drawFrame(0)
  }
 }
 const stage=()=> $('portraitStage');
 const modes={face:'面部',bust:'半身',figure:'全身'};
 const lights={world:'现场',sun:'斜阳',lantern:'灯下',moon:'月下'};
 const show=()=>{
  const face=preview||selected;
  $('portraitName').textContent=nearName(face)+' · '+face.traits.age+' 岁';
  $('portraitYears').hidden=!demo;$('portraitMood').hidden=!demo;
  if(demo){
   $('familyYear').value=year;
   const start=state.config.year;
   const date=start+year+(start<0&&start+year>=0?1:0);
   $('portraitYearLabel').textContent='百年相簿 · '+dateY(date);
   $('portraitFamily').textContent=face.name[0]+'家第 '+(face.generation+1)+' 代　·　'+
    (face.generation?'接手于第 '+Math.floor(face.joinedDay/360)+' 年':face.child?'尚未成年':'入世时的街坊');
   for(const el of $('familyTicks').querySelectorAll('button'))el.setAttribute('aria-pressed',String(el.dataset.do==='portrait:year:'+year))
  }
  $('portraitIndex').textContent=(index+1)+' / '+list.length;
  $('portraitCast').hidden=list.length<2;
  ready(portraitReady);
  $('portraitDegree').textContent=(turn>0?'+':'')+Math.round(turn)+'°';
  for(const [key,value] of [['frame',framing],['light',light],['mood',mood],['art',humanStyle]]){
   for(const el of stage().querySelectorAll('[data-'+key+']')){
    el.setAttribute('aria-pressed',String(el.dataset[key]===value))
   }
  }
 };
 function setActive(on){
  closeDirectory();rows=[];catalogYear=-1;
  active=!!on;drag=null;turn=0;framing='face';light='world';
  mood='natural';affect=articulation=lastT=cursor=attention=0;attentionAt=-5;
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
  index=0;preview=null;year=state?floor(state.day/360):0;
  $('portraitYears').open=false;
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
  if(action==='directory'){openDirectory();return}
  if(action==='pick'){
   const i=Number(value);
   if(directory&&demo&&Number.isInteger(i)&&String(i)===value&&list[i]){
    closeDirectory(true);choose(i)
   }
   return
  }
  closeDirectory();
  if(action==='mood'&&demo&&['natural','warm','uneasy','talk'].includes(value))mood=value;
  if(action==='year'){previewYear(Number(value));return}
  if(action==='next'||action==='prev'){choose(index+(action==='next'?1:-1));return}
  if(action==='save'||action==='tall'){capture(action==='tall');return}
  if(action==='light'&&Object.hasOwn(lights,value))light=value;
  if(action==='frame'&&Object.hasOwn(modes,value))framing=value;
  if(action==='turn')turn=clamp(turn+Number(value),-105,105);
  if(action==='front')turn=0;
  show()
 }
 function key(e){
  if(!conversation||e.ctrlKey||e.metaKey||e.altKey)return false;
  if(active&&directory){
   if(e.code==='Escape'){closeDirectory(true);return true}
   if(e.target?.id==='castSearch'||e.target?.id==='castTrade')return false;
  }
  if(e.code==='KeyZ'){if(!e.repeat)active?exit():setActive(true);return true}
  if(!active)return false;
  if(e.code==='Escape'){exit();return true}
  if(e.code==='PageUp'||e.code==='PageDown'){
   choose(index+(e.code==='PageDown'?1:-1));return true
  }
  if(e.target?.id==='familyYear')return false;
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
  const look=typeof NPCCostumes==='undefined'?null:NPCCostumes.meta(state.config,person);
  const tall=look?look.height/1.74:person.traits.tall,aspect=innerWidth/innerHeight;
  const face=framing==='face',full=framing==='figure';
  // The optical axis is parallel to the street. Compensate for the
  // distance from the neck to the cornea at steep profile angles.
  const d=Math.max(.21,reach-.106*tall*Math.cos(turn*PI/180));
  // Reframe the original 3D scene at native resolution. No bitmap
  // cropping, resizing, copied DOM, or second graphics context is needed.
  if(vertical){
   const coverage=(face?.548:full?2.025:1.073)*tall;
   const centerY=full?.866*tall:targetY-(face?.052:.189)*tall;
   return {x:person.x-sin(heading)*reach,z:person.z+cos(heading)*reach,y:centerY,
    yaw:heading,pitch:0,focal:2*d/coverage,focusAt:d,showcase:true,headshot:face,vertical:true}
  }
  const portraitScreen=innerWidth<=780&&aspect<1.08;
  const compact=innerWidth<=510;
  // In a narrow window the controls sit across the optical axis. Frame
  // the face or figure inside the gap between the two control strips.
  const top=demo?109:60,bottom=compact?166:119;
  const space=Math.max(.375,1-(top+bottom)/innerHeight);
  const margin=portraitScreen?(bottom-top)/(2*innerHeight):innerHeight<520?.088:full?.066:.063;
  const coverage=(face?.466:full?2.52:1.055)*tall;
  const width=(face?.317:full?1.09:.63)*tall;
  const clearHeight=portraitScreen?(face?.343:full?1.786:.718)*tall/space:0;
  const focal=2*d/Math.max(coverage,width/aspect,clearHeight);
  const y=full?.857*tall:targetY+(face?(portraitScreen?.038:.011):portraitScreen?-.143:-.158)*tall;
  return {x:person.x-sin(heading)*reach,z:person.z+cos(heading)*reach,y:y-2*margin*d/focal,
   yaw:heading,pitch:0,focal,focusAt:d,showcase:true,headshot:face}
 }
 function adjust(scene,camera,skyHour){
  if(!active)return skyHour;
  const actor=scene.find(p=>p.portrait);
  if(!actor)return skyHour;
  // Baked imports have no authored facial rig or style switch.
  $('portraitStyle').hidden=!!actor.costume;
  $('portraitMood').hidden=!demo||!!actor.costume;
  const awaitingModel=!actor.costume&&typeof NPCCostumes!=='undefined'&&NPCCostumes.has(state.config,subject());
  const finished=!awaitingModel&&(!!actor.costume||!!actor.mesh.delta&&actor.mesh.done.every(Boolean));
  if(portraitReady!==finished)ready(finished);
  actor.rot+=turn*PI/180;
  for(const item of scene)if(item.poseWithSpeaker)item.rot=actor.rot;
  if(light==='world')return skyHour;
  scene.rain=scene.fog=0;
  scene.inside=false;
  scene.lights.length=0;
  if(light==='sun')return 16.8;
  const a=camera.yaw;
  if(light==='moon'){
   // Moonlit fill and one dim practical to reflect in enamel and eyes.
   // All lighting here belongs to a disposable camera and draw list.
   camera.moonlit=true;
   scene.lights.push([actor.x-.72*cos(a)-.42*sin(a),actor.eyeY-.072,actor.z-.72*sin(a)+.42*cos(a),.424,1]);
   return 22.35
  }
  scene.lights.push([actor.x-.53*cos(a)-.38*sin(a),actor.eyeY+.14,actor.z-.53*sin(a)+.38*cos(a),1.12,1]);
  return 21
 }
 function init(){
  $('castTrade').onchange=searchDirectory;$('castSearch').oninput=searchDirectory;
  $('portraitYears').ontoggle=()=>{if($('portraitYears').open)closeDirectory()};
  // Commit a slider selection on release to avoid baking a new face for
  // every sample of a pointer drag.
  $('familyYear').oninput=e=>{
   const value=Number(e.target.value);
   $('portraitFamily').textContent='预览第 '+value+' 年 · 松开切换'
  };
  $('familyYear').onchange=e=>previewYear(Number(e.target.value));
  const orbit=$('portraitTurn');
  orbit.onpointerdown=e=>{
   if(!active||drag)return;
   if(directory){closeDirectory();return}
   drag={id:e.pointerId,x:e.clientX,turn};
   orbit.setPointerCapture(e.pointerId)
  };
  orbit.onpointermove=e=>{
   if(!drag&&active&&!directory&&e.pointerType==='mouse'){
    cursor=clamp((e.clientX/innerWidth-.5)*2.6,-1,1);
    attentionAt=portraitTime;
    return
   }
   if(drag?.id!==e.pointerId)return;
   turn=clamp(drag.turn+(e.clientX-drag.x)*200/Math.max(275,Math.min(innerWidth,innerHeight)),-105,105);
   $('portraitDegree').textContent=(turn>0?'+':'')+Math.round(turn)+'°'
  };
  orbit.onlostpointercapture=()=>{drag=null;cursor=0};
  orbit.onpointerleave=()=>{cursor=0};
  orbit.onwheel=e=>{
   if(!active)return;
   e.preventDefault();
   const names=Object.keys(modes),index=names.indexOf(framing);
   command('frame',names[clamp(index+Math.sign(e.deltaY),0,2)])
  };
 }
 function styleChanged(){
  if(!active)return;
  ready(false);show()
 }
 return {init,subject,animate,styleChanged,compose,get active(){return active},command,reset(){if(active)setActive(false)},adjust,camera,key}
})();
