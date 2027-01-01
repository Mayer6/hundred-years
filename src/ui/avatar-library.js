'use strict';
// Imported whole-body models stay in a separate, device-local library.
// A replay contains an opaque item reference only. Missing assets never
// block checking a timeline, and substituting a mesh cannot alter its score.
const AvatarLibrary=(()=>{
 let chosen='',rows=[],focusId='',request=null,current=null,serial=0,loading=false;
 const field=()=>$('outfitId');
 function panel(){
  return '<section id="outfitBox" hidden><label>本机造型<select id="outfitId" aria-label="选择本体模型"></select></label>'+
   '<div class="row wrap">'+chip('importLook','导入造型包')+chip('shapeLook','多视图建模')+
   chip('saveLook','导出')+chip('dropLook','移除')+'</div><p class="note" id="lookStatus"></p></section>'
 }
 function message(text){if(modal==='setup')$('lookStatus').textContent=text}
 function draw(){
  if(modal!=='setup'||!field())return;
  const entries=rows.map(r=>'<option value="'+r.id+'" '+(r.id===chosen?'selected':'')+'>'+esc(r.label)+' · '+Math.round(r.height*100)+' cm'+(r.persistent?'':' · 临时')+'</option>');
  const absent=!!chosen&&!rows.some(x=>x.id===chosen);
  if(absent)entries.unshift('<option value="">上次造型缺失，请重新选择</option>');
  field().innerHTML=entries.join('')||'<option value="">未选择模型</option>';
  if(!absent&&!chosen)chosen=rows[0]?.id||'';
  field().value=absent?'':chosen;
  field().onchange=()=>{chosen=field().value;details()};
  details()
 }
 function details(){
  const item=rows.find(x=>x.id===chosen);
  message(item?.damaged?'造型包损坏，请移除后重新关联。':item?(item.persistent?'已保存到本机。':'浏览器不允许持久写入，请导出备份。')+
   '按 N 查看全身或近照。模型按站姿近似驱动，无法眨眼或对口型。':
   '选择已有 .hylook 文件，或从正侧面全身图开始制作。使用成年角色。模型和照片只在本机处理。');
  $('outfitBox').querySelectorAll('button').forEach(b=>{
   b.disabled=loading||(!item&&['saveLook','dropLook'].includes(b.dataset.do))
  })
 }
 async function list(){
  const n=++serial;
  try{
   const all=await LocalAvatar.list();
   if(n!==serial||modal!=='setup')return;
   rows=all;draw()
  }catch{message('造型库暂不可用。仍可在本页导入造型包。')}
 }
 function initial(c){
  if(LocalAvatar.valid(c.localLook))chosen=c.localLook
 }
 function setup(){
  const visible=$('mode').value==='body'&&$('appearance').value==='workshop';
  $('outfitBox').hidden=!visible;
  if(visible){if(rows.some(r=>r.id===chosen))draw();else{field().innerHTML='<option value="">读取本机造型…</option>';field().value=''}list()}
 }
 function arrival(id){
  if(!LocalAvatar.valid(id))return false;
  chosen=id;custom={...custom,mode:'body',avatar:'workshop',localLook:id,memory:false};
  delete custom.character;delete custom.playerName;
  front();setupGame();return true
 }
 function setupGame(){command('setup')}
 function select(row){
  chosen=row.id;
  rows=[row,...rows.filter(r=>r.id!==row.id)].map(({model,...info})=>info);
  if(modal==='setup'){
   $('mode').value='body';$('appearance').value='workshop';$('appearance').onchange();
   draw();toast('已选本体模型 · '+row.label)
  }
 }
 function chooseFile(missing=false){
  if(loading||missing&&!request||!missing&&modal!=='setup')return;
  focusId=missing?request.id:'';
  const el=$('pickOutfit');
  el.onchange=async()=>{
   const file=el.files?.[0];el.value='';if(!file)return;
   const id=focusId;
   if(id&&(modal!=='missingLook'||request?.id!==id)||!id&&modal!=='setup')return;
   loading=true;
   try{
    if(file.size>NPCCostumes.maxBytes)throw Error('造型包最大 64 MiB。');
    const data=await file.arrayBuffer();
    const row=id?await LocalAvatar.rebind(id,data):await LocalAvatar.save(data);
    if(id&&request?.id===id&&modal==='missingLook')resume(row);
    else if(!id&&modal==='setup')select(row)
   }catch(e){toast(e.message||'造型包无效。')}
   finally{loading=false;if(modal==='setup')details()}
  };
  el.click()
 }
 async function exportLook(){
  if(!chosen)return;
  try{
   const blob=await LocalAvatar.exportFile(chosen),a=document.createElement('a');
   if(!blob)throw Error('本机没有这套造型。');
   a.href=URL.createObjectURL(blob);a.download='百年行旅-本体模型.hylook';a.click();
   setTimeout(()=>URL.revokeObjectURL(a.href),9000)
  }catch(e){toast(e.message)}
 }
 function remove(){
  const item=rows.find(x=>x.id===chosen);
  if(!item||modal!=='setup')return;
  const area=$('lookStatus');
  area.innerHTML='从本机移除「'+esc(item.label)+'」后，相应存档需重新关联模型。'+chip('dropLookNow','确认移除')+chip('undoDrop','取消')
 }
 async function drop(){
  if(modal!=='setup')return;
  const id=chosen;if(!id)return;
  try{
   if(await LocalAvatar.remove(id)){if(chosen===id)chosen='';await list();toast('本机模型已移除。')}
  }catch(e){toast(e.message)}
 }
 function resume(row){
  if(!request||modal!=='missingLook')return;
  const go=request.go;request=null;closePanel();go(row)
 }
 function resolve(id,go){
  const n=++serial;
  const check=row=>{
   if(n!==serial||!Research.permitted())return;
   if(row)return go(row);
   request={id,go};
   popup('missingLook','本机造型库','未找到这个本体模型',
    note('存档只带造型的引用。请选择原来的 .hylook 造型包重新关联，也可以先用默认行装继续。两个选择都保留这条历史的开局、计分和回放。'),
    btn('close','取消')+btn('skipLook','暂用默认行装')+btn('relinkLook','关联造型包','primary'))
  };
  return LocalAvatar.get(id).then(check,()=>check(null))
 }
 function set(row){current=row??null;request=null}
 function cancel(){request=null;serial++}
 return {panel,initial,setup,arrival,chooseFile,remove,drop,details,exportLook,resolve,cancel,resume,set,select,
  get value(){return field()?.value||''},get current(){return current}}
})();
