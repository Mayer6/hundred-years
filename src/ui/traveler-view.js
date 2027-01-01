'use strict';
// The first-person camera is the authoritative position for input, saves,
// interaction and visibility. Other views are reversible framing choices.
const TravelerView=(()=>{
 const names=['第一人称','跟随','回望','近照'];
 let mode=0,watch=0,shooting=false,encoding=false;
 const modern=()=>!!state&&TravelerProfile.modern(state.config);
 const imported=()=>state?.config.avatar==='workshop'?AvatarLibrary.current:null;
 const stature=()=>imported()?.height/1.74||(state.config.character?.height||174)/174;
 function reset(initial=0){
  mode=modern()?initial:0;watch=mode>=2?-.184:0;
  $('perspective').hidden=!modern();buttons()
 }
 function buttons(){
  $('hud').classList.toggle('selfView',modern()&&mode>=2);
  $('travelShot').hidden=!modern();
  const b=$('perspective');
  b.innerHTML=names[mode]+'<kbd>N</kbd>';
  b.title='切换视角 · N　'+names[(mode+1)%4];
  b.setAttribute('aria-label','切换视角 · 当前'+names[mode])
 }
 function switchTo(n){
  if(!modern())return;
  mode=n===undefined?(mode+1)%4:n;
  if(!Number.isSafeInteger(mode)||mode<0||mode>3)mode=0;
  if(mode){glance=false;inspect=0;viewButtons()}
  watch=0;buttons()
 }
 function moveStarted(){
  if(mode>=2&&(keys.KeyW||keys.KeyS||keys.KeyA||keys.KeyD||stickX||stickY))switchTo(1)
 }
 function look(dx,dy){
  if(!modern()||mode<2||modal)return false;
  watch=clamp(watch+dx*.0041,-1.92,1.92);
  cam.pitch=clamp(cam.pitch-dy*.0028,-.61,.62);
  return true
 }
 function camera(base,detail){
  if(!modern())return base;
  if(!mode)return {...base,y:base.y+1.57*(stature()-1)};
  const front=mode>=2,head=mode===3;
  const actor=cam.yaw+(front?PI:0),a=actor+(front?watch:0);
  const factor=stature();
  const aim=(head?1.552:front?.871:1.02)*factor;
  const aspect=innerWidth/innerHeight;
  const lift=head?.102:front?.32:.63;
  const far=(head?.889:front?2.94:3.28)*factor;
  const shift=head?.029:front?(aspect>1.18?.29:.018):(aspect>1.18?.51:.18);
  const pitch=clamp(cam.pitch,-.66,.68)*(head?.27:.64);
  const ground=cam.y-1.57;
  const dx=-sin(a)*far+cos(a)*shift,dz=cos(a)*far+sin(a)*shift;
  let k=1;
  for(let i=.16;i<far;i+=.09){
   const f=i/far,x=cam.x+f*dx,z=cam.z+f*dz;
   if(level.collides(x,z,ground+aim+lift*f)||level.traffic.blocked(x,z)){
    k=max(0,(i-.18)/far);break
   }
  }
  if(k<.31)return base;
  const height=ground+aim+k*(lift+sin(-pitch)*far*.73);
  const focal=(head?2.71:front?2.45:2.65)*min(1,.67+k*.33)*(aspect<.62?.89:1);
  return {...base,x:cam.x+k*dx,z:cam.z+k*dz,y:max(ground+.74,height),yaw:a,
   focal:focal+zoom*(head?1.24:.58),pitch:Math.atan2(ground+aim-height,far*k)+(front?0:-.046),
   travelerCamera:true,travelerX:cam.x,travelerZ:cam.z,travelerMode:mode,
   focusAt:detail>=1&&head?far*k:0}
 }
 function add(scene,t,camera){
  if(!modern())return false;
  const full=!!camera.travelerCamera,fine=full&&mode>=2&&(detail>=1||shooting);
  const distance=full?hypot(camera.x-cam.x,camera.z-cam.z):0;
  const speed=clamp(hypot(cam.vx,cam.vz)*.219,0,1.21);
  const pose=[gait,speed,max(inspect*.96,gestureScale()*.98),lantern?.93:0];
  // Eyes settle after a saccade. A letter/portrait snapshot never
  // catches a closed eyelid, and looking back leaves the camera neutral.
  const cycle=t%4.63,blink=shooting?0:Math.pow(max(0,1-abs(cycle-3.47)/.155),1.28);
  const glanceX=clamp(-watch*.00105,-.00061,.00061)+.00014*sin(t*1.23);
  const affect=[glanceX,.000125+.000115*sin(t*.88),.245+.095*sin(t*.51),.026+.93*blink];
  const anchor={x:cam.x,z:cam.z,y:cam.y-1.57,rot:PI-cam.yaw,radius:2,person:true,traveler:true,pose,expression:affect};
  const outfit=imported();
  if(outfit){
   const high=full&&detail>=1||shooting;
   const mesh=gpu.mesh('avatar:local:'+outfit.revision+':'+(high?'H':'L'),g=>buildVisitorMesh(g,outfit.model,high?1:.5));
   scene.push({...anchor,mesh,costume:true,visitorPose:[gait,speed,max(pose[2],pose[3]),0],
    hands:true,travelerBody:true,scale:outfit.height/1.74,selfCamera:!full,
    wardrobe:high?outfit.model.atlas:null});
   if(full&&distance<1.44)scene.closeTraveler=true;
   return true
  }
  const p=state.config.character||null;
  anchor.appearance=p;
  const make=(part,id,high)=>{
   const key=[TravelerProfile.bodyKey,TravelerProfile.kitKey,TravelerProfile.headKey][part](p);
   return gpu.mesh('avatar:'+(p?'custom:':'yao:')+id+':'+key+(high?'H':'L'),g=>TravelerProfile.drawPiece(g,part,high?1:.5,p))
  };
  const skin=make(0,'body',shooting&&full);
  const kit=make(1,'gear',fine&&(mode===3||shooting));
  const head=make(2,'face',fine);
  scene.push({...anchor,mesh:skin,hands:true,travelerBody:true});
  scene.push({...anchor,mesh:kit});
  scene.push({...anchor,mesh:head,onlyShadow:!full,travelerHead:true});
  if(full&&distance<1.44){
   // Don't project the street's contact rings onto a portrait.
   scene.closeTraveler=true
  }
  return true
 }
 function photograph(){
  if(!state||modal||busy||encoding)return;
  const name='百年行旅-'+(modern()?(state.config.character?.name||state.config.playerName||(state.config.avatar==='yao'?'沈遥':'旅人'))+'-':'')+region().replace(/[^\u3400-\u9fff0-9]/g,'')+'-'+
   (modern()?names[mode]:'行旅')+'.png';
  const b=$('travelShot');encoding=shooting=true;b.disabled=true;
  try{
   drawFrame(0);
   $('view').toBlob(blob=>{
    encoding=false;b.disabled=false;
    if(!blob){toast('设备无法生成这张留影。');return}
    const a=document.createElement('a');
    a.href=URL.createObjectURL(blob);a.download=name;a.click();
    setTimeout(()=>URL.revokeObjectURL(a.href),12000);toast('留影已生成 · '+name)
   },'image/png')
  }catch(e){encoding=false;b.disabled=false;toast('留影失败，请稍后再试。')}
  finally{shooting=false}
 }
 function tap(){
  if(!modern()||modal)return;
  switchTo();toast(names[mode]+'　·　'+(mode>1?'拖动绕看，移动时回到跟随视角。':'按 N 切换视角。'))
 }
 return {modern,reset,look,moveStarted,switchTo,tap,camera,add,photograph,get shooting(){return shooting},get mode(){return mode}}
})();
