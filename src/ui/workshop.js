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
 const rev=/^https?:$/.test(location.protocol)?'?v=0.9.0':'';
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
 let hanging=false,baseSource='本地重建',shapeTimer=0;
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
 function currentRow(){return records.find(v=>v.key===$('resident').value)}
 function controls(){
  const usable=validCurrent();
  $('generate').disabled=!ready||busy;
  $('generate').textContent=model&&ready?'重新生成模型':'生成三维模型';
  $('apply').disabled=!usable||!$('resident').value||hanging;
  $('asPlayer').disabled=!usable||hanging;
  for(const id of ['glb','obj','pack'])$(id).disabled=!usable;
  for(const id of ['import','sample','clearAll','try'])$(id).disabled=busy||hanging;
  $('resident').disabled=busy||hanging||!actors.length;
  $('texture').disabled=!model||!model.reference||!photos||busy;
  $('projection').disabled=!preview||!photos||!model?.reference||dirty;
  $('reopen').disabled=$('remove').disabled=busy||hanging||!currentRow();
  $('shot').disabled=busy||dirty;
  $('next').disabled=!usable;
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
  $('undo').disabled=!usable||!brush?.canUndo;
  $('redo').disabled=!usable||!brush?.canRedo;
  $('backToView').disabled=!active;
  $('brushNext').disabled=!validCurrent();
  $('rotate').disabled=active;
  cfg('brushHint',!usable?'生成模型或载入造型包后，可直接在三维表面拖动笔刷。':active?'拖动修改表面。按住空格旋转，滚轮放大。':'选择笔刷后在三维表面拖动，可以保留原有贴图。');
  cfg('brushStatus',sculpted?'本次已编辑 '+strokes+' 笔。重新生成网格前请保存造型包。':'当前未改动原始网格。')
 }
 function refreshChanges(){
  sculpted=!!brush?.dirty;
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
    brush=SculptBrush.create(model);
    preview.setMesh(brush.mesh);model=brush.mesh;showProjection()
   }
   setSpin(false);brushMode=mode;
   preview.setBrush({brush,mode,radius:Number($('brushSize').value)/1000,strength:Number($('brushStrength').value)/100,mirror:$('mirror').checked,
    onEnd(changed){if(changed){strokes++;refreshChanges()}else brushControls()}});
   brushControls()
  }catch(err){brushMode='';warn(err.message);brushControls()}
 }
 function historyStep(redo){
  if(!validCurrent()||!brush||brush.active)return;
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
  for(const [k,v] of entries){
   const box=document.createElement('div'),term=document.createElement('dt'),desc=document.createElement('dd');
   term.textContent=k;desc.textContent=v;box.append(term,desc);$('metrics').append(box)
  }
  cfg('report',dirty?'已修改轮廓，请重新生成后再应用。':m.warnings?.length?m.warnings.join(' '):'请旋转模型，检查双手、后脑及衣摆等遮挡处。')
 }
 function showProjection(){
  if(!preview)return;
  const on=!!photos&&!!model?.reference&&$('projection').checked&&!dirty;
  try{
   const high=preview.setFrames(on?photos:null);
   if(on&&!high)throw Error('当前设备不支持投影，已使用模型顶点色。');
   cfg('projectionInfo',on?'高清投影仅用于预览。应用或导出时可选择烘焙贴图。':model?.atlas?'已载入含贴图造型包。':'预览使用模型顶点色。')
  }catch(e){$('projection').checked=false;preview.setFrames(null);warn(e.message)}
 }
 $('projection').onchange=showProjection;
 function show(mesh,source,frames=null){
  if(brushMode)brushSet('');
  preview?.setMesh(mesh);
  brush=null;sculpted=false;strokes=0;
  model=mesh;photos=frames;dirty=false;unsaved=true;baseSource=source;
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
   if(model){dirty=true;showProjection();metrics()}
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
  const frames=refs.frames(+$('resolution').value>=288?1024:768);
  const next=await task({kind:'build',frames,options:params()},token);
  if(token!==job||!next)return;
  const rebuild=!!model;
  show(next,'本地重建 · '+sourceCount+' 视角',frames);
  if(!rebuild)preview?.setView(0,0,1);
  if(next.stats.warnings.length)notice('已生成，部分轮廓需要复查。')
 }
 function generate(){
  if(sculpted)return ask('重新生成网格？','重新生成会清除现有的局部雕刻。取消后可在应用与导出中保存当前模型。',()=>run('计算轮廓交集',build));
  return run('计算轮廓交集',build)
 }
 function startSample(){
  run('生成示范角色',async token=>{
   const frames=await task({kind:'sample'},token);
   if(token!==job||!frames)return;
   loadingSamples=true;
   try{refs.load(frames)}finally{loadingSamples=false}
   if(model)dirty=true;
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
  if(sculpted){cfg('report','新比例将在下一次生成时生效。保存当前雕刻后可手动重新生成。');return}
  dirty=true;metrics();controls();
  if(auto)shapeTimer=setTimeout(generate,220)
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
 async function finishMesh(token){
  const value=+$('texture').value;
  if(!model||dirty)throw Error('请先更新模型。');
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
  if(!validCurrent())return;
  return run('整理模型文件',async token=>{
   const mesh=type==='obj'?atlasSource(model):await finishMesh(token);
   if(job!==token||!mesh)return;
   showProgress(.97,'写入本地文件');
   let blob;
   if(type==='hylook')blob=new Blob([NPCCostumes.encode(mesh,$('label').value)],{type:'application/octet-stream'});
   else{
    const output=await task({kind:type,mesh},token);if(job!==token||!output)return;
    blob=new Blob([output],{type:type==='glb'?'model/gltf-binary':'text/plain;charset=utf-8'})
   }
   file(blob,type);unsaved=type!=='hylook'&&unsaved;
   notice('已导出 '+type.toUpperCase()+' · '+fnum(blob.size/(1024*1024))+' MiB')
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
 $('import').onclick=()=>$('files').click();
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
 $('asPlayer').onclick=()=>{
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
 $('apply').onclick=()=>{
  if(currentRow())ask('替换已保存的造型？','要保留旧版，可取消后先载入旧造型并导出造型包。',()=>store('install'));
  else store('install')
 };
 $('remove').onclick=()=>ask('恢复这位居民的原貌？','只清除本机为该人保存的自定义外观，不会修改游戏存档。',()=>store('remove'));
 $('reopen').onclick=()=>{
  if(unsaved&&model)ask('载入已保存的造型？','当前未保存的预览模型会被替换。参考图仍在工作台上。',()=>store('read'));
  else store('read')
 };
 function done(e){
  e?.preventDefault();
  if(hanging||busy){notice('正在处理，可取消或等待完成。');return}
  const exit=()=>embedded?send('close'):location.href='./index.html';
  if(unsaved&&model)ask('离开工坊？','当前模型尚未保存为造型包或应用到居民。离开将释放参考图和预览。',exit);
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
 window.addEventListener('pagehide',e=>{if(!e.persisted){cancel();preview?.dispose();model=photos=null}});
 controls()
})();
