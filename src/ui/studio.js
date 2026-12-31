'use strict';
(()=>{
 const $=id=>document.getElementById(id),canvas=$('model'),stage=$('stage');
 const point=[0,90,180,-90,33],names=['正面','左侧面','背面','右侧面','斜侧面'];
 const lights=['neutral','gold','moon'];
 let mode=innerWidth>=700?'all':'4',light='neutral',shot='full',angle=33,center=.872,zoom=1,drag=null,frame=0;
 let expression='soft',gazeX=0,gazeY=0;
 let api=null,ready=false,quality=0,request=0,download=false,timer=0,lastView='';
 const status=message=>{clearTimeout(timer);$('status').textContent=message;timer=setTimeout(()=>$('status').textContent='',2800)};
 function setMode(v){
  mode=String(v);
  if(mode==='all'){shot='full';zoom=1;center=.872}
  else if(point[+v]!==undefined)angle=point[+v]
 }
 function setShot(value){
  if(!['full','half','face'].includes(value))return;
  if(mode==='all'&&value!=='full')setMode(4);
  shot=value;[zoom,center]=({full:[1,.872],half:[2.18,1.34],face:[4.61,1.565]})[shot]
 }
 function resizeValues(){
  const r=stage.getBoundingClientRect(),d=Math.min(2.25,Math.max(1.5,devicePixelRatio||1),
   Math.sqrt(4800000/Math.max(1,r.width*r.height)));
  return [Math.max(1,Math.round(r.width*d)),Math.max(1,Math.round(r.height*d))]
 }
 function state(w,h){return {angles:mode==='all'?point:[angle],center,zoom,light,width:w,height:h,expression,gazeX,gazeY}}
 function paint(){
  frame=0;
  if(!api||!ready)return;
  const [w,h]=resizeValues();
  const current=[mode,shot,angle,zoom,light,w,h,quality,center,expression,gazeX,gazeY].join('/');
  if(current!==lastView){api.render(state(w,h));lastView=current}
 }
 function render(){
  for(const [kind,value] of [['angle',mode],['shot',shot],['light',light],['expression',expression]]){
   for(const b of document.querySelectorAll('[data-'+kind+']'))b.setAttribute('aria-pressed',String(b.dataset[kind]===value))
  }
  $('stageNames').hidden=mode!=='all'||stage.clientHeight<312;
  $('degree').textContent=mode==='all'?'选择一面查看细节':Math.round((angle%360+360)%360)+'°　拖动转身 · 滚轮缩放';
  if(!frame)frame=requestAnimationFrame(paint)
 }
 $('angles').innerHTML='<button data-angle="all">五视图</button>'+names.map((n,i)=>'<button data-angle="'+i+'">'+n+'</button>').join('');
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
  mode='drag'
 }
 canvas.addEventListener('pointerdown',e=>{
  if(e.button!==0&&e.pointerType==='mouse')return;
  const r=canvas.getBoundingClientRect();
  if(mode==='all')setMode(clamp(Math.floor((e.clientX-r.left)/r.width*point.length),0,4));
  drag={x:e.clientX,y:e.clientY,id:e.pointerId,initial:angle,center};
  canvas.setPointerCapture(e.pointerId);render()
 });
 canvas.addEventListener('pointermove',e=>{
  if(!drag||drag.id!==e.pointerId){
   if(shot==='face'&&e.pointerType==='mouse'){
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
 canvas.onlostpointercapture=()=>drag=null;
 canvas.addEventListener('pointerleave',()=>{if(gazeX||gazeY){gazeX=gazeY=0;render()}});
 canvas.addEventListener('wheel',e=>{
  e.preventDefault();
  if(mode==='all')setMode(4);
  const old=zoom;
  zoom=clamp(zoom*Math.exp(-e.deltaY*.0014),1,8.4);
  const r=canvas.getBoundingClientRect(),offset=.5-(e.clientY-r.top)/r.height;
  center=zoom===1?.872:clamp(center+1.978*offset*(1/old-1/zoom),.86/zoom,1.80-.82/zoom);
  shot=zoom===1?'full':'custom';render()
 },{passive:false});
 canvas.addEventListener('keydown',e=>{
  if(e.code==='ArrowLeft'||e.code==='ArrowRight'){e.preventDefault();beginRotation();angle+=e.code==='ArrowLeft'?-10:10;render()}
  if(e.code==='Home'){setMode('0');setShot('full');render()}
 });
 canvas.ondblclick=()=>{setShot(shot==='face'?'full':'face');render()};
 window.addEventListener('resize',render);
 function fail(error){
  $('loading').hidden=true;$('failure').hidden=false;$('reason').textContent=error.message||String(error);
  $('keep').disabled=true;console.error(error)
 }
 canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();fail(Error('图形上下文已断开，请刷新后重开。'))});
 $('keep').disabled=true;
 $('keep').onclick=()=>{
  if(!ready||download||quality!==1)return;
  download=true;$('keep').disabled=true;
  try{
   const atlas=mode==='all',height=atlas?1600:2048,width=atlas?3200:1536;
   api.render(state(width,height));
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
     a.download='百年行旅-沈遥-'+(atlas?'五视图':shot==='face'?'特写':shot==='half'?'半身':'全身')+'.png';
     a.click();setTimeout(()=>URL.revokeObjectURL(a.href),10000);
     status('留影已生成')
    }else status('导出失败，请降低其他程序占用后重试。');
    download=false;$('keep').disabled=false
   },'image/png')
  }catch(e){status('设备无法导出这张留影。');download=false;$('keep').disabled=false}
  finally{lastView='';paint()}
 };
 const frameBreak=()=>new Promise(ok=>requestAnimationFrame(ok));
 async function open(){
  const ticket=++request;
  try{
   api=makeTravelerStudio(canvas);
   let i=0;
   for(const q of [.5,1]){
    for(let j=0;j<3;j++){
     if(ticket!==request)return;
     $('progress').textContent=(q===1?'精绘':'准备')+['身形与衣料','皮革与配饰','发丝与眉眼'][j];
     await frameBreak();if(ticket!==request)return;
     api.buildPart(j,q);$('meter').value=++i
    }
    ready=true;quality=q;
    $('loading').classList.add('mini');render();await frameBreak()
   }
   $('loading').hidden=true;$('keep').disabled=false
  }catch(e){fail(e)}
 }
 window.addEventListener('pagehide',e=>{if(e.persisted)return;request++;api?.dispose();api=null});
 const view=location.hash.slice(1);
 if(view==='face'){setMode('0');setShot('face')}
 else if(view==='detail'){setMode('4');setShot('face')}
 else if(view==='full'){setMode('4');setShot('full')}
 else if(view==='five')setMode('all');
 render();open()
})();
