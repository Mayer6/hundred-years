'use strict';
(()=>{
 const $=id=>document.getElementById(id),cfg=(key,v)=>$(key).textContent=v;
 const fnum=x=>x.toLocaleString('zh-CN',{maximumFractionDigits:1});
 const display=key=>$(key).hidden=false;
 const hide=key=>$(key).hidden=true;
 const forBody=parent!==window&&location.hash==='#body';
 const embedded=forBody||parent!==window&&location.hash==='#edit';
 const target=location.protocol==='file:'?'*':location.origin;
 const send=(action,params={},transfer=[])=>parent.postMessage({scope:'hundred-years',action,...params},target,transfer);
 const rev=/^https?:$/.test(location.protocol)?'?v=0.9.1':'';
 const presets=[
  ['height','身高',135,220,174,1,' cm'],['head','头部比例',82,123,100,1,'%'],
  ['shoulders','肩宽',76,132,100,1,'%'],['waist','腰围',73,131,100,1,'%'],
  ['depth','前后厚度',60,142,100,1,'%'],['roundness','轮廓圆润度',0,120,100,2,'%'],
  ['smooth','表面平滑',0,3,1,.1,'']
 ];
 const demo={era:'tang',seed:618729,environment:'都城'};
 const eraLabels={shang:'商末',qin:'秦初',han:'东汉末',tang:'唐初',song:'北宋末',ming:'明初',custom:'自定',myth:'西游'};
 let config=demo,job=0,worker=null,spin=false,model=null,photos=null,actors=[],records=[],ready=false,dirty=false;
 let section='sculpt',brush=null,brushMode='',sculpted=false,strokes=0;
 let sourceCount=0,busy=false,noticeID=0,dialogAction=null,cancelWork=null,activeMode='color',loadingSamples=false,unsaved=false;
 let hanging=false,baseSource='本地重建',shapeTimer=0,prior=null;
 // A comparison is local to one opened packet. Each side owns its brush
 // history and save state. Neither side can overwrite the other in place.
 let jaw=null,jawMessage='';
 const jawSource=()=>!!(model&&!photos&&!model.reference&&model.atlas&&
  (model.atlas.width===1024||model.atlas.width===2048)&&model.atlas.width===model.atlas.height);
 const otherDraft=()=>jaw?.[jaw.side==='before'?'after':'before']?.unsaved;
 const hasUnsaved=()=>!!(model&&(unsaved||otherDraft()));
 function notice(t,bad=false){
  clearTimeout(noticeID);$('notice').dataset.error=String(bad);
  cfg('notice',t);display('notice');noticeID=setTimeout(()=>hide('notice'),bad?8500:3600)
 }
 function warn(msg){return notice(msg,true)}
 function ask(title,description,action){
  cfg('question',title);cfg('explain',description);dialogAction=action;
  $('confirmDialog').showModal()
 }
 $('noop').onclick=()=>$('confirmDialog').close();
 $('yes').onclick=()=>{const op=dialogAction;dialogAction=null;$('confirmDialog').close();op?.()};
 $('how').onclick=()=>$('guide').showModal();$('closeHelp').onclick=()=>$('guide').close();
 let preview;
 try{
  preview=MeshPreview.create($('preview'),{
   onView:(angle,zoom)=>cfg('orientation',Math.round(angle)+'°　'+zoom.toFixed(1)+'×'),
   onError:e=>warn(e.message)
  })
 }catch(e){
  $('intro').replaceChildren();const label=document.createElement('p');label.textContent=e.message+' 仍可在本地生成并导出模型。';$('intro').append(label)
 }
 function validCurrent(){return !!model&&!dirty&&!busy}
 // The preview, editable coordinates and the frames that created them
 // stay together until a replacement has actually finished building.
 function canExport(){return !!model&&!busy&&!hanging&&(!dirty||!!prior)}
 function currentRow(){return records.find(v=>v.key===$('resident').value)}
 function controls(){
  const usable=validCurrent();
  const pending=!!(dirty&&model&&prior),exportable=canExport();
  $('priorBuild').hidden=!pending;$('restoreSource').disabled=!pending||busy||hanging;
  $('generate').disabled=!ready||busy||hanging;
  $('generate').textContent=model&&ready?'重新生成模型':'生成三维模型';
  $('apply').disabled=!usable||!$('resident').value||hanging;
  $('asPlayer').disabled=!usable||hanging;
  for(const id of ['glb','obj','pack'])$(id).disabled=!exportable;
  $('pack').textContent=pending?'保存当前造型包':'保存造型包';
  for(const id of ['import','sample','clearAll','try'])$(id).disabled=busy||hanging;
  $('resident').disabled=busy||hanging||!actors.length;
  $('texture').disabled=!model||!model.reference||!photos||busy;
  $('projection').disabled=!preview||!photos||!model?.reference||busy;
  $('reopen').disabled=$('remove').disabled=busy||hanging||!currentRow();
  $('shot').disabled=!exportable;
  $('next').disabled=!exportable;
  $('next').textContent=$('brushNext').textContent=pending?'导出画面中的模型　→':'指定居民或导出模型　→';
  brushControls();
  $('intro').hidden=!!model||busy;
  $('materials').hidden=$('tools').hidden=!model||!preview;
  if(!preview)$('intro').hidden=busy;
  $('display').classList.toggle('ready',usable);
  cfg('display',busy?'本机处理…':dirty&&model?'轮廓已改 · 待更新':model?baseSource:'模型预览')
 }
 function switchTab(tab){
  if(section==='brush'&&tab!=='brush')brushSet('');
  section=tab;
  $('sculpt').hidden=tab!=='sculpt';$('install').hidden=tab!=='install';$('brush').hidden=tab!=='brush';
  for(const b of document.querySelectorAll('[data-tab]'))b.setAttribute('aria-pressed',String(b.dataset.tab===tab));
  document.querySelector('.detailScroll').scrollTop=0;controls()
 }
 $('controlTabs').onclick=e=>{if(e.target.dataset.tab)switchTab(e.target.dataset.tab)};
 $('next').onclick=$('brushNext').onclick=()=>switchTab('install');
 function brushControls(){
  const usable=validCurrent()&&!!preview&&!hanging,active=!!brushMode&&usable;
  for(const b of $('brushButtons').querySelectorAll('button')){
   b.disabled=!usable;
   b.setAttribute('aria-pressed',String(brushMode===b.dataset.brush&&usable))
  }
  for(const id of ['brushSize','brushStrength','mirror'])$(id).disabled=!usable;
  $('undo').disabled=!usable||!(brush?.canUndo||jaw?.side==='after'&&!brush?.dirty);
  $('redo').disabled=!usable||!(brush?.canRedo||jaw?.redo);
  $('backToView').disabled=!active;
  $('brushNext').disabled=!canExport();
  $('rotate').disabled=active;
  cfg('brushHint',dirty&&prior?'恢复上次的参考图和比例后，可继续雕刻或撤销。':!usable?'生成模型或载入造型包后，可直接在三维表面拖动笔刷。':active?'拖动修改表面。按住空格旋转，滚轮放大。':'选择笔刷后在三维表面拖动，可以保留原有贴图。');
  cfg('brushStatus',strokes?'本次已编辑 '+strokes+' 笔。重新生成网格前请保存造型包。':
    jaw?.side==='after'?'已在副本上修整下颌。':'当前未改动原始网格。');
  $('jawFit').hidden=!!jaw;
  $('jawFit').disabled=!usable||!jawSource()||!!jaw||typeof JawFit==='undefined';
  $('jawVersions').hidden=!jaw;
  for(const [id,key] of [['jawBefore','before'],['jawAfter','after']]){
   $(id).disabled=!usable||!jaw;
   $(id).setAttribute('aria-pressed',String(jaw?.side===key))
  }
  cfg('jawHint',jaw?(
    (jaw.side==='after'?'已修整 '+fnum(jaw.stats.affectedVertices)+' 个顶点，最大位移 '+fnum(jaw.stats.maxMove*1000)+' 毫米。':'正在显示修整前的版本。')+
    '两版各自保留笔刷记录，保存和应用以当前画面为准。'):
    jawMessage||(!jawSource()?'在「应用与导出」读入带 1K 或 2K 贴图的 .hylook 造型包后可用。':
     typeof JawFit==='undefined'?'本机缺少下颌修整模块，请检查游戏文件。':
     '检测下巴与颈部间的横线。仅在轮廓和肤色可靠时修整副本，可对照原版。'))
 }
 function refreshChanges(){
  sculpted=!!brush?.dirty||jaw?.side==='after';
  if(jaw)jaw.redo=false;
  jawMessage='';
  if(brush)model={...model,positions:brush.mesh.positions,normals:brush.mesh.normals,stats:brush.mesh.stats};
  unsaved=true;metrics();brushControls()
 }
 function brushSet(mode){
  if(!mode){
   brushMode='';preview?.setBrush(null);brushControls();return
  }
  if(!validCurrent()||!preview||hanging)return;
  try{
   if(!brush){
    const next=SculptBrush.create(model);
    // An export can cache a seam-split atlas on the editable model.
    // Live projection needs the original vertex order. Both views share
    // the brush's coordinates, while a standalone packet keeps its atlas.
    preview.setMesh(photos&&next.mesh.reference?atlasSource(next.mesh):next.mesh);
    brush=next;model=brush.mesh;showProjection()
   }
   setSpin(false);brushMode=mode;
   preview.setBrush({brush,mode,radius:Number($('brushSize').value)/1000,strength:Number($('brushStrength').value)/100,mirror:$('mirror').checked,
    onEnd(changed){if(changed){strokes++;refreshChanges()}else brushControls()}});
   brushControls()
  }catch(err){brushMode='';warn(err.message);brushControls()}
 }
 function jawSnapshot(){
  return {model,brush,sculpted,strokes,unsaved,baseSource,label:$('label').value}
 }
 function switchJaw(side,redo=false){
  if(!jaw||jaw.side===side||!validCurrent()||hanging||brush?.active)return;
  const next=jaw[side];
  // Upload first, so a failed allocation leaves the current mesh active.
  try{
   if(!preview?.setMesh(next.model))throw Error('预览暂不可用，当前模型已保留。')
  }catch(e){warn(e.message);return}
  jaw[jaw.side]=jawSnapshot();jaw.side=side;jaw.redo=redo;
  ({model,brush,sculpted,strokes,unsaved,baseSource}=next);
  $('label').value=next.label;
  brushMode='';setSpin(false);cfg('applied','');
  showProjection();metrics();controls()
 }
 $('jawBefore').onclick=()=>switchJaw('before');
 $('jawAfter').onclick=()=>switchJaw('after');
 $('jawFit').onclick=()=>{
  if(jaw||!jawSource()||!validCurrent()||!preview||hanging||brush?.active||typeof JawFit==='undefined')return;
  return run('检查下颌与颈部',async token=>{
   await new Promise(go=>requestAnimationFrame(()=>requestAnimationFrame(go)));
   if(token!==job||brush?.active||!jawSource())return;
   const result=JawFit.apply(model);
   if(!result.changed){
    jawMessage=result.reason;notice(jawMessage);return
   }
   const before={...jawSnapshot(),baseSource:'修整前 · '+baseSource};
   if(!preview.setMesh(result.model))throw Error('预览暂不可用，当前模型已保留。');
   brushMode='';brush=null;model=result.model;strokes=0;
   const title=before.label.trim()||'旅人行装';
   $('label').value=Array.from(title).slice(0,29).join('')+'·修整';
   unsaved=true;sculpted=true;baseSource='修整后 · 本地造型包';
   jaw={side:'after',before,after:jawSnapshot(),stats:result.stats,redo:false};
   setSpin(false);cfg('applied','');showProjection();metrics();
   notice('已生成下颌修整副本，可切换前后版本对照。')
  })
 };
 function historyStep(redo){
  if(!validCurrent()||brush?.active||hanging)return;
  if(redo&&jaw?.redo)return switchJaw('after');
  if(!redo&&jaw?.side==='after'&&!brush?.dirty&&!brush?.canUndo)return switchJaw('before',true);
  if(!brush)return;
  if(redo?brush.redo():brush.undo()){
   preview.refresh(brush.changed);strokes=Math.max(0,strokes+(redo?1:-1));refreshChanges()
  }
 }
 $('brushButtons').onclick=e=>{const mode=e.target.closest('button')?.dataset.brush;if(mode){brushSet(mode===brushMode?'':mode);if(brushMode)$('preview').focus({preventScroll:true})}};
 $('brushSize').oninput=$('brushStrength').oninput=$('mirror').onchange=()=>{
  cfg('radiusText',$('brushSize').value+' mm');cfg('strengthText',$('brushStrength').value+'%');
  if(brushMode)brushSet(brushMode)
 };
 $('undo').onclick=()=>historyStep(false);$('redo').onclick=()=>historyStep(true);
 $('backToView').onclick=()=>brushSet('');
 document.addEventListener('keydown',e=>{
  if(section!=='brush'||document.querySelector('dialog[open]'))return;
  if(e.key==='Escape'&&brushMode){e.preventDefault();e.stopImmediatePropagation();if(!brush?.active)brushSet('');return}
  if((e.ctrlKey||e.metaKey)&&!e.altKey&&['z','y'].includes(e.key.toLowerCase())){
   e.preventDefault();historyStep(e.shiftKey||e.key.toLowerCase()==='y')
  }
 });
 function installRecords(all){
  records=all;const row=currentRow();
  cfg('count',records.length+' 套');
  cfg('binding',row?row.label+'　·　'+fnum(row.triangles)+' 面'+(row.textureSize?'　'+row.textureSize/1024+'K':'')+(row.persistent?'':'　当前窗口有效'):'当前使用游戏原有造型。');
  $('manage').hidden=!row;controls()
 }
 function roster(list,selected){
  actors=list;
  $('resident').replaceChildren();
  for(const {key,actor:a} of actors){
   const el=document.createElement('option');el.value=key;
   el.textContent=a.name+' · '+a.kind+' · '+a.age+' 岁';$('resident').append(el)
  }
  if(actors.some(x=>x.key===selected))$('resident').value=selected;
  cfg('scope',embedded?eraLabels[config.era]+' · 此次开局，只改变选中居民的外观。':'唐初 · 示范世界。应用后从游戏首页进入「人物特写」查看。在自己的旅程中，可从居民对话或众生名册指定人物。');
  installRecords(records)
 }
 async function standalone(){
  const used=new Set(),list=[],trades=['商贩','农人','先生','卫士','织工','医者','孩童','船家','行者'];
  for(let i=0;i<90;i++){
   if(i===25)continue;
   const p=residentProfile(i,config.seed,config.era,0,residentFounderName(i,config.seed,used));
   const actor={id:'p'+i,name:p.name,age:p.age,generation:p.generation,job:p.job,kind:trades[p.job]};
   const key=NPCCostumes.key(config,actor);if(key)list.push({key,actor})
  }
  roster(list);installRecords(await NPCCostumes.list(config))
 }
 function showProgress(fraction,label){
  $('progress').value=Math.round(Math.min(1,Math.max(0,fraction))*100);
  cfg('phase',label)
 }
 function terminate(){
  if(worker)worker.terminate();
  worker=null;cancelWork?.();cancelWork=null
 }
 function cancel(){
  job++;clearTimeout(shapeTimer);terminate();busy=false;$('overlay').hidden=true;controls()
 }
 $('cancel').onclick=()=>{cancel();notice('已取消本次处理。')};
 function loadedScript(name){
  if(fileTasks.has(name))return fileTasks.get(name);
  const task=new Promise((resolve,reject)=>{
   const el=document.createElement('script');el.src='src/'+name+'.js'+rev;
   el.onload=resolve;el.onerror=()=>{fileTasks.delete(name);reject(Error('本地模块未能载入，请检查解压目录。'))};
   document.head.append(el)
  });
  fileTasks.set(name,task);return task
 }
 const fileTasks=new Map();
 async function local(data,token){
  if(data.kind==='sample'){
   for(const s of ['graphics/geometry','graphics/packed-geometry','characters/traveler-body','characters/traveler-gear','characters/natural-head','characters/sample-views'])await loadedScript(s)
  }
  if(data.kind==='bake'||data.kind==='glb'&&data.mesh.atlas)await loadedScript('characters/hull-atlas');
  await new Promise(go=>requestAnimationFrame(()=>requestAnimationFrame(go)));
  if(job!==token)return;
  if(data.kind==='sample')return SampleViews.build(768,showProgress);
  if(data.kind==='build')return MultiHull.build(data.frames,data.options,showProgress);
  if(data.kind==='bake')return HullAtlas.bake(data.mesh,data.frames,{size:data.size},showProgress);
  return data.kind==='obj'?MultiHull.obj(data.mesh):data.mesh.atlas?HullAtlas.glb(data.mesh,data.mesh.atlas):MultiHull.glb(data.mesh)
 }
 async function task(data,token){
  if(job!==token)return;
  if(typeof Worker==='undefined'||location.protocol==='file:')return local(data,token);
  const failed=Symbol('worker');
  const value=await new Promise((resolve,reject)=>{
   function settle(value,error=false){
    worker?.terminate();worker=null;cancelWork=null;
    if(error)reject(value);else resolve(value)
   }
   cancelWork=()=>resolve(null);
   try{
    worker=new Worker('src/characters/hull-worker.js'+rev);
    worker.onerror=e=>{e.preventDefault();settle(failed)};
    worker.onmessageerror=()=>settle(failed);
    worker.onmessage=({data:reply})=>{
     if(token!==job)return;
     if(reply.kind==='progress')return showProgress(reply.fraction,reply.label);
     if(reply.kind==='error')settle(Error(reply.message),true);
     else settle(reply.result)
    };
    worker.postMessage(data)
   }catch{settle(failed)}
  });
  return value===failed?local(data,token):value
 }
 async function run(label,fn){
  cancel();const token=job;
  busy=true;display('overlay');hide('notice');showProgress(.01,label);controls();
  try{await fn(token)}
  catch(e){if(job===token)warn(e.message||'处理失败，请检查参考图。')}
  finally{if(job===token){busy=false;hide('overlay');controls()}}
 }
 function metrics(){
  const m=model?.stats;
  $('metrics').replaceChildren();
  if(!m){cfg('report','尚未生成模型。选择两张以上不同角度的全身图。');return}
  const entries=[['三角面',fnum(m.triangles)],['顶点',fnum(m.vertices)],['身高',fnum(m.height*100)+' cm'],['前后厚度',fnum(m.depth*100)+' cm']];
  if(m.views)entries.push(['视图数',m.views],['独立部分',m.components]);
  if(model.atlas)entries.push(['贴图',model.atlas.width+'²']);
  if(jaw)entries.push(['当前版本',jaw.side==='after'?'修整后':'修整前']);
  for(const [k,v] of entries){
   const box=document.createElement('div'),term=document.createElement('dt'),desc=document.createElement('dd');
   term.textContent=k;desc.textContent=v;box.append(term,desc);$('metrics').append(box)
  }
  cfg('report',dirty?'重新生成后才能应用新调整。也可以恢复原设定，继续编辑画面中的模型。':m.warnings?.length?m.warnings.join(' '):'请旋转模型，检查双手、后脑及衣摆等遮挡处。')
 }
 function showProjection(){
  if(!preview)return;
  const on=!!photos&&!!model?.reference&&$('projection').checked;
  try{
   const high=preview.setFrames(on?photos:null);
   if(on&&!high)throw Error('当前设备不支持投影，已使用模型顶点色。');
   cfg('projectionInfo',on?'高清投影仅用于预览。应用或导出时可选择烘焙贴图。':model?.atlas&&!photos?'已载入含贴图造型包。':'预览使用模型顶点色。')
  }catch(e){$('projection').checked=false;preview.setFrames(null);warn(e.message)}
 }
 $('projection').onchange=showProjection;
 function checkpoint(){
  return {restore:refs.checkpoint(),strict:$('strict').checked,resolution:$('resolution').value,
   values:presets.map(([id])=>$(id).value)}
 }
 function restoreSource(){
  if(!prior||!dirty||busy||hanging)return;
  clearTimeout(shapeTimer);
  loadingSamples=true;
  try{prior.restore()}finally{loadingSamples=false}
  $('resolution').value=prior.resolution;$('strict').checked=prior.strict;
  for(let i=0;i<presets.length;i++){
   const input=$(presets[i][0]);
   input.value=prior.values[i];input.previousElementSibling.textContent=input.value+presets[i][6]
  }
  dirty=false;metrics();controls();notice('已恢复上次的参考图和比例。模型和雕刻记录已保留。')
 }
 $('restoreSource').onclick=()=>{
  if(prior&&dirty&&!busy&&!hanging)ask('恢复上次的参考图和比例？','这会放弃尚未生成的参考图、蒙版和比例调整。当前模型、贴图和雕刻记录都会保留。',restoreSource)
 };
 function show(mesh,source,frames=null,snapshot=null){
  if(brushMode)brushSet('');
  preview?.setMesh(mesh);
  brush=null;sculpted=false;strokes=0;jaw=null;jawMessage='';
  model=mesh;photos=frames;prior=mesh?snapshot||checkpoint():null;
  dirty=false;unsaved=true;baseSource=source;
  $('texture').value=mesh?.atlas?String(mesh.atlas.width):frames&&mesh?.reference?'2048':'0';
  $('label').value='旅人行装';$('applied').textContent='';
  showProjection();metrics();controls()
 }
 function reset(){
  cancel();refs.reset();show(null,'');unsaved=false;activeMode='color';setSpin(false);preview?.reset();
  material('color');switchTab('sculpt')
 }
 function onSource(n,ok){
  sourceCount=n;ready=ok;
  if(!loadingSamples){
   if(brushMode)brushSet('');
   if(busy&&(n||model))cancel();
   clearTimeout(shapeTimer);
   if(model){dirty=true;metrics()}
  }
  controls()
 }
 const refs=ReferenceViews.mount($('refs'),{onChange:onSource});
 function params(){
  const o={resolution:Number($('resolution').value),strict:$('strict').checked,align:false,projection:true};
  for(const [k,name,low,high,v,step,unit] of presets)o[k]=Number($(k).value)/(unit?100:1);
  return o
 }
 async function build(token){
  if(!ready)return warn('请放入至少两张不同角度的全身图。');
  showProgress(0,'校准投影与轮廓');
  const snapshot=checkpoint(),frames=refs.frames(+$('resolution').value>=288?1024:768);
  const next=await task({kind:'build',frames,options:params()},token);
  if(token!==job||!next)return;
  const rebuild=!!model;
  show(next,'本地重建 · '+sourceCount+' 视角',frames,snapshot);
  if(!rebuild)preview?.setView(0,0,1);
  if(next.stats.warnings.length)notice('已生成，部分轮廓需要复查。')
 }
 function generate(){
  if(sculpted||jaw)return ask('重新生成网格？',jaw?'生成成功后将替换修整前后的两个版本和笔刷记录。若要保留两版，请分别导出造型包。':'重新生成会清除现有的局部雕刻。取消后可在应用与导出中保存当前模型。',()=>run('计算轮廓交集',build));
  return run('计算轮廓交集',build)
 }
 function startSample(){
  run('生成示范角色',async token=>{
   const frames=await task({kind:'sample'},token);
   if(token!==job||!frames)return;
   loadingSamples=true;
   try{refs.load(frames)}finally{loadingSamples=false}
   if(model){dirty=true;metrics()}
   await build(token)
  })
 }
 $('try').onclick=$('sample').onclick=()=>sourceCount||model?
  ask('改用内置示例？','这会替换当前参考图与未保存的模型。已安装的居民造型不受影响。',startSample):startSample();
 $('clearAll').onclick=()=>sourceCount||model?ask('清空当前工作台？','清除当前参考图和预览模型，保留你的居民造型库与导出文件。',reset):reset();
 $('generate').onclick=generate;
 function ranges(){
  const root=$('controls');root.replaceChildren();
  for(const [k,text,a,b,value,step,unit] of presets){
   const label=document.createElement('label');label.className='range';label.htmlFor=k;
   const input=document.createElement('input');input.type='range';input.id=k;
   input.min=a;input.max=b;input.step=step;input.value=value;
   const out=document.createElement('output');out.textContent=value+unit;
   label.append(text,out,input);root.append(label);
   input.oninput=()=>{out.textContent=input.value+unit;invalidate(false)};
   input.onchange=()=>invalidate(true)
  }
 }
 function invalidate(auto){
  clearTimeout(shapeTimer);
  if(busy)cancel();
  if(!model||!ready||!model.reference)return;
  if(brushMode)brushSet('');
  dirty=true;metrics();controls();
  if(auto&&!sculpted)shapeTimer=setTimeout(generate,220)
 }
 ranges();
 $('standard').onclick=()=>{ranges();$('strict').checked=false;$('resolution').value=208;invalidate(true)};
 $('resolution').onchange=$('strict').onchange=()=>invalidate(true);
 function setSpin(value){spin=value;preview?.spin(spin);$('rotate').setAttribute('aria-pressed',String(spin))}
 function material(id){
  activeMode=id;preview?.setMode(id);
  for(const b of $('materials').querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.dataset.mode===id))
 }
 $('materials').onclick=e=>{if(e.target.dataset.mode)material(e.target.dataset.mode)};
 $('tools').onclick=e=>{
  if(e.target.dataset.angle!==undefined){setSpin(false);preview?.setView(Number(e.target.dataset.angle))}
 };
 $('rotate').onclick=()=>setSpin(!spin);
 $('reset').onclick=()=>{setSpin(false);preview?.reset()};
 $('shot').onclick=async()=>{if(!await preview.download())warn('当前设备无法保存预览图。')};
 $('resident').onchange=()=>{installRecords(records);cfg('applied','')};
 function file(blob,ending){
  const u=URL.createObjectURL(blob),el=document.createElement('a');
  el.download='百年行旅-'+($('label').value.trim().replace(/[^\p{L}\p{M}\p{N}_-]/gu,'').slice(0,24)||'居民')+'.'+ending;
  el.href=u;el.click();setTimeout(()=>URL.revokeObjectURL(u),30000)
 }
 function atlasSource(mesh){
  const {positions,normals,colors,indices,reference,stats}=mesh;
  return {positions,normals,colors,indices,reference,stats}
 }
 async function finishMesh(token,exportPrior=false){
  const value=+$('texture').value;
  if(!model||dirty&&!(exportPrior&&prior))throw Error('请先更新模型。');
  if(!value)return atlasSource(model);
  if(model.atlas?.width===value)return model;
  if(!photos||!model.reference)throw Error('请重新导入参考图后烘焙贴图。');
  showProgress(.01,'准备多角度贴图');
  const mesh=atlasSource(model);
  const atlas=await task({kind:'bake',mesh,frames:photos,size:value},token);
  if(token!==job||!atlas)return;
  model={...model,atlas};metrics();return model
 }
 function exportFile(type){
  if(!canExport())return;
  return run('整理模型文件',async token=>{
   const mesh=type==='obj'?atlasSource(model):await finishMesh(token,true);
   if(job!==token||!mesh)return;
   showProgress(.97,'写入本地文件');
   let blob;
   if(type==='hylook')blob=new Blob([NPCCostumes.encode(mesh,$('label').value)],{type:'application/octet-stream'});
   else{
    const output=await task({kind:type,mesh},token);if(job!==token||!output)return;
    blob=new Blob([output],{type:type==='glb'?'model/gltf-binary':'text/plain;charset=utf-8'})
   }
   file(blob,type);unsaved=type!=='hylook'&&unsaved;
   notice((dirty?'已导出画面中的模型 · ':'已导出 ')+type.toUpperCase()+' · '+fnum(blob.size/(1024*1024))+' MiB')
  })
 }
 $('pack').onclick=()=>exportFile('hylook');
 $('obj').onclick=()=>exportFile('obj');
 $('glb').onclick=()=>exportFile('glb');
 function decoded(data,saved=false){
  if(data.byteLength>NPCCostumes.maxBytes)throw Error('造型包不能超过 64 MiB。');
  const row=NPCCostumes.decode(data);
  show(row.model,saved?'造型库':'本地造型包');$('label').value=row.label;unsaved=false;
  if(row.model.atlas)cfg('projectionInfo','本地造型包 · '+row.model.atlas.width+'² 贴图');
  notice(saved?'已载入该居民的造型。':'已读入造型包，可指定给其他居民。')
 }
 $('files').onchange=async e=>{
  const file=e.target.files[0];e.target.value='';if(!file)return;
  try{
   if(file.size>NPCCostumes.maxBytes)throw Error('造型包不能超过 64 MiB。');
   const data=await file.arrayBuffer();
   decoded(data)
  }catch(err){warn(err.message)}
 };
 $('import').onclick=()=>{
  if(hasUnsaved())ask('读入另一套造型？',jaw?'读入后将替换修整前后的两版模型和雕刻记录。若要保留两版，请分别导出造型包。':'成功读入后会替换尚未保存的模型和雕刻记录。需要保留时，请先保存造型包。',()=>$('files').click());
  else $('files').click()
 };
 function applied(key){
  const row=records.find(r=>r.key===key);
  if(row){
   unsaved=false;
   cfg('applied',row.persistent?'已保存，返回游戏即可看到。':'浏览器没有持久存储，仅当前窗口有效，请导出造型包。');
   notice('已应用到 '+actors.find(v=>v.key===key)?.actor.name)
  }else{
   cfg('applied','已恢复原貌，预览模型仍可继续修改。');
   notice('这位居民已恢复原有造型。')
  }
 }
 async function store(action){
  const key=$('resident').value,entry=actors.find(v=>v.key===key);
  if(!entry||hanging||busy)return;
  const {actor}=entry;
  await run(action==='install'?'保存本地造型':'读取角色库',async token=>{
   const result=action==='install'?await finishMesh(token):null;
   if(job!==token)return;
   if(embedded){
    const data=action==='install'?NPCCostumes.encode(result,$('label').value):null;
    hanging=true;controls();
    try{send(action,{key,data},data?[data]:[])}catch(e){hanging=false;throw e}
    return
   }
   if(action==='install')await NPCCostumes.install(config,actor,result,$('label').value);
   if(action==='remove')await NPCCostumes.remove(key);
   if(action==='read'){
    const row=await NPCCostumes.get(key);
    if(!row)throw Error('尚未保存此角色的造型。');
    if(job===token)decoded(NPCCostumes.encode(row.model,row.label),true);
    return
   }
   installRecords(await NPCCostumes.list(config));applied(key)
  })
 }
 function useBody(){
  if(!validCurrent()||hanging)return;
  return run('保存本体模型',async token=>{
   const mesh=await finishMesh(token);if(!mesh||job!==token)return;
   const data=NPCCostumes.encode(mesh,$('label').value);
   if(forBody){
    hanging=true;controls();try{send('setBody',{data},[data])}catch(e){hanging=false;throw e}
    return
   }
   const row=await LocalAvatar.save(data);
   if(!row.persistent||location.protocol==='file:'){
    file(new Blob([data],{type:'application/octet-stream'}),'hylook');
    cfg('applied','已导出本体造型包。请到自定开局，选「身穿」和「自制模型」，再导入这个文件。');
    notice('本地浏览器存储可能不互通，已为你备份造型包。',true);
    unsaved=false;return
   }
   unsaved=false;location.href='./index.html#outfit/'+row.id
  })
 };
 $('asPlayer').onclick=()=>otherDraft()?
  ask('使用画面中的版本？','另一版还有未保存的改动。若要保留，请取消并切换到另一版，先保存造型包。',useBody):useBody();
 $('apply').onclick=()=>{
  if(currentRow())ask('替换已保存的造型？','要保留旧版，可取消后先载入旧造型并导出造型包。',()=>store('install'));
  else store('install')
 };
 $('remove').onclick=()=>ask('恢复这位居民的原貌？','只清除本机为该人保存的自定义外观，不会修改游戏存档。',()=>store('remove'));
 $('reopen').onclick=()=>{
  if(hasUnsaved())ask('载入已保存的造型？',jaw?'载入后会替换修整前后的两版模型。若要保留两版，请分别导出造型包。':'当前未保存的预览模型会被替换。参考图仍在工作台上。',()=>store('read'));
  else store('read')
 };
 function done(e){
  e?.preventDefault();
  if(hanging||busy){notice('正在处理，可取消或等待完成。');return}
  const exit=()=>embedded?send('close'):location.href='./index.html';
  if(hasUnsaved())ask('离开工坊？',jaw?'仍有未保存的版本。离开后将释放两版预览及笔刷记录。若要保留两版，请分别导出造型包。':'当前模型尚未保存为造型包或应用到居民。离开将释放参考图和预览。',exit);
  else exit()
 }
 $('exit').onclick=done;
 if(forBody){hide('npcFields');hide('apply');cfg('asPlayer','确认作为本体')}
 else if(embedded)hide('asPlayer');
 if(embedded){
  hide('studioLink');display('done');
  $('exit').onclick=$('done').onclick=done;
  if(forBody)cfg('done','返回开局');
  document.addEventListener('keydown',e=>{
   if(e.key==='Escape'&&!document.querySelector('dialog[open]'))done(e)
  });
  window.addEventListener('message',e=>{
   if(e.source!==parent||e.origin!==(location.protocol==='file:'?'null':location.origin)||e.data?.scope!=='hundred-years')return;
   const m=e.data;
   try{
    if(m.action==='start'&&Array.isArray(m.actors)){
     config=m.config;roster(m.actors,m.selected);installRecords(m.records)
    }
    if(m.action==='changed'){installRecords(m.records);applied(m.key)}
    if(m.action==='file')decoded(m.data,true);
    if(m.action==='error')warn(m.text)
   }catch(err){warn(err.message)}
   finally{hanging=false;controls()}
  });
  send('ready')
 }else{
  standalone().catch(e=>warn(e.message));
  if(location.hash==='#example')Promise.resolve().then(startSample)
 }
 window.addEventListener('pagehide',e=>{if(!e.persisted){cancel();preview?.dispose();model=photos=prior=jaw=brush=null}});
 controls()
})();
