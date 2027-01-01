'use strict';
(()=>{
 const $=id=>document.getElementById(id),canvas=$('model'),stage=$('stage');
 const point=[0,90,180,-90,33],names=['正面','左侧面','背面','右侧面','斜侧面'];
 const faceAngles=[0,33,90],faceIndices=[0,4,1];
 const lights=['neutral','gold','moon'];
 const view=location.hash.slice(1),embedded=view==='edit'&&parent!==window;
 const target=location.protocol==='file:'?'*':location.origin;
 const send=(action,data={})=>parent.postMessage({scope:'hundred-years',action,...data},target);
 let profile=view.startsWith('reference')?TravelerProfile.reference(TravelerProfile.newSeed()):TravelerProfile.random(TravelerProfile.newSeed());
 let editor,hide=false,initialFace=null,compare=null,handles=null;
 const needModel=p=>[TravelerProfile.headKey(p),TravelerProfile.kitKey(p),TravelerProfile.bodyKey(p)].join('/');
 let identity=needModel(profile);
 let mode='4',light='neutral',shot='full',angle=33,center=.872,zoom=1,drag=null,frame=0;
 let expression='soft',gazeX=0,gazeY=0;
 let api=null,ready=false,quality=0,request=0,download=false,timer=0,lastView='';
 const quiet=matchMedia('(prefers-reduced-motion: reduce)');
 let moving=!quiet.matches,sleepTimer=0,blinkFrame=0,handBusy=false,disconnected=false,focused=true;
 let blink=0,restX=0,restY=0,lookStep=0,animation=0;
 const inspectOnly=()=>!focused||mode==='all'||mode==='trio'||shot==='full'||!!handles?.enabled||!!drag||handBusy||document.hidden||!!compare||disconnected||download;
 const atRest=()=>moving&&ready&&quality===1&&!inspectOnly();
 const requestPaint=()=>{if(!frame&&ready&&!document.hidden&&!disconnected)frame=requestAnimationFrame(paint)};
 function sleepEyes(){
  clearTimeout(sleepTimer);sleepTimer=0;
  if(blinkFrame)cancelAnimationFrame(blinkFrame);
  blinkFrame=0;animation++;
  if(blink||restX||restY){blink=restX=restY=0;requestPaint()}
 }
 function nextMovement(){
  if(!atRest()||sleepTimer||blinkFrame)return;
  const waiting=[3290,4910,3650,5640,4170,3050][lookStep%6],version=animation;
  const sequence=[[-.00020,.000022],[.000051,-.000076],[.000217,.000043],[0,0],[-.000084,-.000057],[.00011,.000087]];
  sleepTimer=setTimeout(()=>{
   sleepTimer=0;
   if(!atRest()||version!==animation)return;
   const start=performance.now(),oldX=restX,oldY=restY;
   const [nextX,nextY]=sequence[lookStep++%sequence.length];
   const ease=t=>{const u=clamp(t,0,1);return u*u*(3-2*u)};
   const advance=now=>{
    blinkFrame=0;
    if(!atRest()||version!==animation){sleepEyes();return}
    const ms=now-start;
    // A fast upper-lid sweep, brief closure and slower reopening.
    // Repaint for this short event only. Idle views use no frame loop.
    blink=ease(ms/94)*(1.-ease((ms-115)/153));
    const sweep=ease((ms-108)/87);
    restX=oldX+(nextX-oldX)*sweep;restY=oldY+(nextY-oldY)*sweep;
    requestPaint();
    if(ms<268)blinkFrame=requestAnimationFrame(advance);
    else{blink=0;nextMovement()}
   };
   blinkFrame=requestAnimationFrame(advance)
  },waiting)
 }
 function resetMotion(){
  sleepEyes();gazeX=gazeY=0;
  $('living').setAttribute('aria-pressed',String(moving));
  $('living').querySelector('span').textContent=moving?'动态':'静止';
  nextMovement();requestPaint()
 }
 function updateCompare(){
  const changed=initialFace&&TravelerProfile.facialKeys.some(k=>initialFace[k]!==profile[k]);
  $('compare').disabled=!changed;
  $('compare').setAttribute('aria-pressed',String(!!compare));
  $('compare').textContent=compare?'看当前':'对比';
  stage.classList.toggle('comparing',!!compare)
 }
 const exitCompare=()=>{if(compare){compare=null;updateCompare()}};
 $('compare').onclick=()=>{
  if(!initialFace||$('compare').disabled)return;
  disableDirect();
  if(compare)exitCompare();
  else{
   // Only the editable face channels are exchanged: same age, style,
   // complexion, hairstyle, wear, camera and lighting for a fair A/B.
   compare={...profile};
   for(const k of TravelerProfile.facialKeys)compare[k]=initialFace[k];
   updateCompare();if(shot!=='face')setShot('face')
  }
  resetMotion();render()
 };
 $('living').onclick=()=>{moving=!moving;resetMotion()};
 quiet.addEventListener?.('change',e=>{if(e.matches){moving=false;resetMotion()}});
 function pausePreview(){
  handBusy=false;focused=false;drag=null;handles?.finish(true);resetMotion()
 }
 function resumePreview(){
  if(document.hidden||disconnected)return;
  focused=true;resetMotion();requestPaint()
 }
 document.addEventListener('visibilitychange',()=>document.hidden?pausePreview():resumePreview());
 window.addEventListener('pageshow',()=>{disconnected=false;resumePreview()});
 window.addEventListener('focus',resumePreview);
 document.addEventListener('pointerdown',ev=>{
  if(!ev.target.closest?.('#customizer'))return;
  handBusy=true;sleepEyes();exitCompare();requestPaint()
 },true);
 const idle=()=>{handBusy=false;nextMovement()};
 window.addEventListener('pointerup',idle);
 window.addEventListener('pointercancel',idle);
 function disableDirect(){
  if(!handles?.enabled)return;
  handles.toggle(false);$('direct').setAttribute('aria-pressed','false');nextMovement()
 }
 $('direct').onclick=()=>{
  if(!handles||!ready||quality!==1)return;
  if(handles.enabled)disableDirect();
  else{
   exitCompare();if(mode==='trio')setMode('0');setShot('face');if(Math.cos(angle*Math.PI/180)<-.12)setMode('0');
   zoom=7.12;center=1.594;
   handles.toggle(true);$('direct').setAttribute('aria-pressed','true');resetMotion()
  }
  render()
 };
 document.addEventListener('keydown',e=>{
  if(e.key!=='Escape'||!handles?.enabled)return;
  e.preventDefault();e.stopImmediatePropagation();
  if(handles.active)handles.finish(true);else disableDirect();
  render()
 },true);
 window.addEventListener('blur',pausePreview);
 const status=message=>{clearTimeout(timer);$('status').textContent=message;timer=setTimeout(()=>$('status').textContent='',2800)};
 function setMode(v){
  mode=String(v);if(mode==='all'){exitCompare();disableDirect()}
  if(mode==='trio'){
   disableDirect();shot='face';zoom=5.78;center=1.589;return
  }
  if(mode==='all'){shot='full';zoom=1;center=.872}
  else if(point[+v]!==undefined)angle=point[+v]
 }
 function setShot(value){
  if(!['full','half','face'].includes(value))return;
  if(mode==='all'&&value!=='full'||mode==='trio'&&value!=='face')setMode(4);
  if(value==='full')exitCompare();
  if(value!=='face')disableDirect();
  shot=value;[zoom,center]=({full:[1,.872],half:[2.18,1.34],face:[5.78,1.589]})[shot]
 }
 function resizeValues(){
  const r=stage.getBoundingClientRect(),d=Math.min(2.25,Math.max(1.5,devicePixelRatio||1),
   Math.sqrt(4800000/Math.max(1,r.width*r.height)));
  return [Math.max(1,Math.round(r.width*d)),Math.max(1,Math.round(r.height*d))]
 }
 function state(w,h,still=false){
  const live=!still&&atRest();
  return {appearance:still?profile:compare||profile,angles:mode==='all'?point:mode==='trio'?faceAngles:[angle],center,zoom,light,width:w,height:h,expression,
   gazeX:live?clamp(gazeX+restX,-.000804,.000804):0,gazeY:live?clamp(gazeY+restY,-.00043,.00043):0,blink:live?blink:0}
 }
 function paint(){
  frame=0;
  if(!api||!ready||disconnected)return;
  const [w,h]=resizeValues();
  const config=state(w,h);
  handles?.update(config,!compare&&quality===1&&!disconnected&&mode!=='all'&&mode!=='trio'&&shot==='face'&&!download);
  const current=[mode,shot,angle,zoom,light,w,h,quality,center,expression,config.gazeX,config.gazeY,config.blink,TravelerProfile.visual(config.appearance)].join('/');
  if(current!==lastView){
   const info=api.render(config);lastView=current;
   if(info)$('tech').textContent=Math.round(info.triangles/1000)+' K　/　'+(profile.style?'动漫':'写实')
  }
 }
 function render(){
  for(const [kind,value] of [['angle',mode],['shot',shot],['light',light],['expression',expression]]){
   for(const b of document.querySelectorAll('[data-'+kind+']'))b.setAttribute('aria-pressed',String(b.dataset[kind]===value))
  }
  $('stageNames').hidden=mode!=='all'||stage.clientHeight<312;
  stage.classList.toggle('isAtlas',mode==='all');
  $('degree').textContent=mode==='all'||mode==='trio'?'选择一面查看细节':Math.round((angle%360+360)%360)+'°　拖动转身 · 滚轮缩放';
  if(inspectOnly())sleepEyes();else nextMovement();
  $('focusTools').hidden=mode==='all'||shot==='full'||!ready;
  $('direct').disabled=quality!==1;
  $('living').disabled=!!handles?.enabled||!!compare||mode==='trio';
  requestPaint()
 }
 $('angles').innerHTML='<button data-angle="all">五视图</button><button data-angle="trio" title="同时看正面、斜侧和侧面">三面</button>'+names.map((n,i)=>'<button data-angle="'+i+'">'+n+'</button>').join('');
 $('stageNames').innerHTML=names.map((n,i)=>'<button data-angle="'+i+'" aria-label="单看'+n+'">'+n+'</button>').join('');
 document.addEventListener('click',e=>{
  const b=e.target.closest('button');if(!b||b.disabled)return;
  const {angle:select,light:lit,shot:crop,expression:face}=b.dataset;
  if(select!==undefined)setMode(select);
  else if(lit&&lights.includes(lit))light=lit;
  else if(crop)setShot(crop);
  else if(face){expression=face;if(mode==='all')setMode('4');if(shot==='full')setShot('face')}
  else if(b.id==='reset'){expression='soft';light='neutral';setShot('full');setMode(innerWidth>=700?'all':'4')}
  else return;
  render()
 });
 function beginRotation(){
  if(mode==='all'){setMode(4);setShot('full')}
  if(mode==='trio')setMode(4);
  mode='drag'
 }
 canvas.addEventListener('pointerdown',e=>{
  if(handles?.active||e.button!==0&&e.pointerType==='mouse')return;
  const r=canvas.getBoundingClientRect();
  if(mode==='all')setMode(clamp(Math.floor((e.clientX-r.left)/r.width*point.length),0,4));
  else if(mode==='trio')setMode(faceIndices[clamp(Math.floor((e.clientX-r.left)/r.width*3),0,2)]);
  drag={x:e.clientX,y:e.clientY,id:e.pointerId,initial:angle,center};
  canvas.setPointerCapture(e.pointerId);render()
 });
 canvas.addEventListener('pointermove',e=>{
  if(!drag||drag.id!==e.pointerId){
   if(atRest()&&shot==='face'&&e.pointerType==='mouse'){
    const b=canvas.getBoundingClientRect();
    const gx=Math.round(10*clamp(((e.clientX-b.left)/b.width-.5)*3,-1,1))*.000071;
    const gy=Math.round(10*clamp((.5-(e.clientY-b.top)/b.height)*2,-1,1))*.000037;
    if(gazeX!==gx||gazeY!==gy){gazeX=gx;gazeY=gy;render()}
   }
   return
  }
  if(Math.abs(e.clientX-drag.x)>1){beginRotation();angle=drag.initial+(e.clientX-drag.x)*.49}
  if(zoom>1)center=clamp(drag.center+(e.clientY-drag.y)*1.98/zoom/canvas.clientHeight,.88/zoom,1.79-.84/zoom);
  render()
 });
 canvas.onlostpointercapture=()=>{drag=null;nextMovement()};
 canvas.addEventListener('pointerleave',()=>{if(gazeX||gazeY){gazeX=gazeY=0;render()}});
 canvas.addEventListener('wheel',e=>{
  e.preventDefault();
  if(handles?.active)return;
  if(mode==='all'||mode==='trio')setMode(4);
  const old=zoom;
  zoom=clamp(zoom*Math.exp(-e.deltaY*.0014),1,8.4);
  const r=canvas.getBoundingClientRect(),offset=.5-(e.clientY-r.top)/r.height;
  center=zoom===1?.872:clamp(center+1.978*offset*(1/old-1/zoom),.86/zoom,1.80-.82/zoom);
  if(handles?.enabled&&zoom<4.8)disableDirect();
  shot=zoom===1?'full':handles?.enabled?'face':'custom';if(shot==='full')exitCompare();render()
 },{passive:false});
 canvas.addEventListener('keydown',e=>{
  if(e.code==='ArrowLeft'||e.code==='ArrowRight'){e.preventDefault();beginRotation();angle+=e.code==='ArrowLeft'?-10:10;render()}
  if(e.code==='Home'){setMode('0');setShot('full');render()}
 });
 canvas.ondblclick=()=>{setShot(shot==='face'?'full':'face');render()};
 window.addEventListener('resize',render);
 function fail(error){
  disconnected=true;sleepEyes();$('focusTools').hidden=true;
  $('loading').hidden=true;$('failure').hidden=false;$('reason').textContent=error.message||String(error);
  $('keep').disabled=true;console.error(error)
 }
 canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();fail(Error('图形上下文已断开，请刷新后重开。'))});
 $('keep').disabled=true;
 $('keep').onclick=()=>{
  if(!ready||download||quality!==1||disconnected)return;
  handles?.finish();exitCompare();sleepEyes();download=true;$('keep').disabled=true;
  try{
   const atlas=mode==='all',trio=mode==='trio',height=atlas?1600:trio?1360:2048,width=atlas?3200:trio?3072:1536;
   const filename='百年行旅-'+(TravelerProfile.nameValid(profile.name)?profile.name:'角色')+'-'+(atlas?'五视图':trio?'三面':shot==='face'?'特写':shot==='half'?'半身':'全身')+'.png';
   api.render(state(width,height,true));
   const film=document.createElement('canvas');film.width=width;film.height=height;
   const g=film.getContext('2d');g.drawImage(canvas,0,0);
   if(atlas){
    g.textAlign='center';g.textBaseline='middle';g.font='600 40px "PingFang SC", sans-serif';
    for(let i=0;i<point.length;i++){
     const x=(i+.5)*width/5,y=height-47;
     g.fillStyle='rgba(27,25,28,.77)';g.fillRect(x-111,y-31,222,63);
     g.fillStyle='#fff';g.fillText(names[i],x,y)
    }
   }
   film.toBlob(blob=>{
    if(blob){
     const a=document.createElement('a');a.href=URL.createObjectURL(blob);
     a.download=filename;
     a.click();setTimeout(()=>URL.revokeObjectURL(a.href),10000);
     status('留影已生成')
    }else status('导出失败，请降低其他程序占用后重试。');
    download=false;$('keep').disabled=quality!==1||disconnected;nextMovement();render()
   },'image/png')
  }catch(e){status('设备无法导出这张留影。');download=false;$('keep').disabled=false;nextMovement()}
  finally{lastView='';paint()}
 };
 const frameBreak=()=>new Promise(ok=>requestAnimationFrame(ok));
 async function rebuild(){
  const ticket=++request,current=profile;
  if(!api)return;
  quality=0;disableDirect();sleepEyes();$('loading').hidden=false;$('keep').disabled=true;
  try{
   let i=0;
   for(const q of [.5,1]){
    for(let j=0;j<3;j++){
     if(ticket!==request)return;
     $('progress').textContent=(q===1?'精绘':'准备')+['身形与衣料','皮革与配饰','发丝与眉眼'][j];
     await frameBreak();if(ticket!==request)return;
     api.buildPart(j,q,current);$('meter').value=++i
    }
    ready=true;quality=q;lastView='';
    $('loading').classList.add('mini');render();await frameBreak()
   }
   if(ticket!==request)return;
   $('loading').hidden=true;$('keep').disabled=false
  }catch(e){fail(e)}
 }
 function togglePanel(value){
  hide=value;document.querySelector('main').classList.toggle('clean',hide);
  $('customizer').hidden=hide;$('toggleEditor').textContent=hide?'捏脸与穿搭':'收起面板';
  $('toggleEditor').setAttribute('aria-expanded',String(!hide));render()
 }
 function apply(p){
  if(embedded)return send('confirm',{profile:p});
  TravelerProfile.save(p);
  // Keep a character name out of browser history when shared,
  // per-tab storage is available. File origins can be isolated.
  if(location.protocol!=='file:'){
   try{
    sessionStorage.setItem('hundred-years/draft',TravelerProfile.encode(p));
    location.href='./index.html#dressing';return
   }catch{}
  }
  location.href='./index.html#traveler/'+TravelerProfile.encode(p)
 }
 function changed(p,key){
  exitCompare();sleepEyes();profile=p;
  if(['导入','上次造型','随机'].includes(key))initialFace={...p};
  updateCompare();
  if((TravelerProfile.facialKeys.includes(key)||['iris','skin','hair','tint','脸型预设'].includes(key))&&shot!=='face')setShot('face');
  if((key==='wear'||key==='height'||key==='build')&&shot!=='full')setShot('full');
  const next=needModel(p);
  if(identity!==next){identity=next;rebuild()}
  render()
 }
 $('toggleEditor').onclick=()=>togglePanel(!hide);
 const start=q=>{
  profile=TravelerProfile.upgrade(q);identity=needModel(profile);initialFace={...profile};updateCompare();resetMotion();
  editor=CharacterEditor.mount(profile,{initialTab:(!view||shot==='face')?1:0,apply,changed,status,tab:n=>{
   if(n>=1&&n<=4){if(mode==='all')setMode(0);setShot('face')}
   else if(n===5)setShot('full');
   render()
  }});
  try{
   api=makeTravelerStudio(canvas,()=>{lastView='';render()});
   handles=FaceHandles.mount({root:$('directPoints'),info:$('directHint'),getEditor:()=>editor,getStage:()=>api,invalidate:requestPaint});
   render();rebuild()
  }catch(e){fail(e)}
 };
 window.addEventListener('pagehide',e=>{disconnected=true;pausePreview();if(frame)cancelAnimationFrame(frame);frame=0;if(e.persisted)return;request++;api?.dispose();api=null});
 if(['face','reference-face'].includes(view)){setMode('0');setShot('face')}
 else if(view==='detail'||view==='reference-detail'){setMode('4');setShot('face')}
 else if(view==='trio'||view==='reference-trio'){setMode('trio')}
 else if(view==='full'){setMode('4');setShot('full')}
 else if(view==='five'||view==='reference-five'){setMode('all');togglePanel(true)}
 else if(view==='reference'){setMode('0');setShot('full')}
 else {mode='drag';angle=12;setShot('face')}
 if(embedded){
  $('workshopLink').hidden=true;
  $('use').textContent='确认造型';
  const back=e=>{e.preventDefault();send('close')};
  for(const b of document.querySelectorAll('a[href="./index.html"]'))b.onclick=back;
  document.addEventListener('keydown',e=>{if(e.key==='Escape')back(e)});
  window.addEventListener('message',e=>{
   if(editor||e.source!==parent||e.origin!==(location.protocol==='file:'?'null':location.origin))return;
   if(e.data?.scope==='hundred-years'&&e.data.action==='start'&&TravelerProfile.valid(e.data.profile))start(e.data.profile)
  });
  send('ready')
 }else start(profile)
})();
