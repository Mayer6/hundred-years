'use strict';
// Parent side of two same-origin editors. Only the active child, with a
// reference to this exact iframe, can change a draft or a local costume.
const Workbench=(()=>{
 let mode='',draft=null,back=null,roster=new Map(),selected='',pending=false;
 const convert=f=>({id:f.personId||f.id,name:f.name,kind:f.kind||f.job,age:f.age??f.traits?.age,
  generation:f.generation,job:typeof f.job==='number'?f.job:f.jobId});
 const target=()=>location.protocol==='file:'?'*':location.origin;
 const send=(data,transfer=[])=>$('workbench').contentWindow?.postMessage(data,target(),transfer);
 const localConfig=c=>({era:c.era,seed:c.seed,environment:c.environment});
 function bind(c){
  NPCCostumes.refresh(c).catch(()=>{})
 }
 function openFrame(name,url){
  if(mode)return;
  const frame=$('workbench');back=document.activeElement;
  mode=name;frame.src=url;frame.hidden=false;frame.focus();release();quiet()
 }
 function close(){
  if(!mode)return;
  const frame=$('workbench');mode='';frame.hidden=true;frame.removeAttribute('src');
  roster.clear();selected='';
  if(back?.isConnected)back.focus({preventScroll:true});
  back=null;if(state){last=performance.now();setAnchor(last)}
 }
 function init(c){
  AvatarLibrary.initial(c);
  draft=c.avatar==='custom'?TravelerProfile.copy(c.character):TravelerProfile.last()||TravelerProfile.random(numSeed());
  const display=()=>{
   const body=$('mode').value==='body',selected=body&&$('appearance').value==='custom';
   AvatarLibrary.setup();
   $('memory').disabled=body;$('appearanceBox').hidden=!body;$('realName').hidden=body&&!['period','workshop'].includes($('appearance').value);
   $('lookNotes').hidden=!body||['period','workshop'].includes($('appearance').value);
   $('lookNotes').innerHTML=(selected?'<b>'+esc(draft.name)+'</b> · '+draft.age+' 岁 · '+TravelerProfile.labels.style[draft.style]:'每次入世重新生成姓名与造型')+' '+chip('look','捏脸与穿搭')
  };
  $('mode').onchange=$('appearance').onchange=display;display()
 }
 function edit(){
  if(modal!=='setup'||!draft)return;
  openFrame('character','studio.html#edit')
 }
 function shape(){
  if(modal!=='setup'||mode)return;
  openFrame('body','workshop.html#body')
 }
 function include(f){
  if(!f||!NPCCostumes.key(state.config,f))return;
  const entry=convert(f),key=NPCCostumes.key(state.config,entry);
  if(key)roster.set(key,entry)
 }
 function open(id){
  if(!state||!modal||mode||pending)return;
  roster.clear();for(const f of level.folks)include(f);
  if(id.startsWith('n')&&/^n[0-9]{1,6}g[0-9]{1,2}$/.test(id)){
   const f=society?.person(Number(id.slice(1).split('g')[0]));
   if(f?.personId===id)include(f)
  }
  selected=[...roster.entries()].find(([key,f])=>f.id===id||key.endsWith('/'+id))?.[0]||roster.keys().next().value;
  if(!selected){toast('此地尚无可编辑的成年居民。');return}
  openFrame('resident','workshop.html#edit')
 }
 function actorControl(f){
  if(!state||!f||!NPCCostumes.key(state.config,f))return '';
  return chip('workshop:'+(f.personId||f.id),'编辑这位居民的造型')
 }
 async function respond(msg){
  if(msg.action==='close'){close();return}
  if(mode==='character'&&modal==='setup'){
   if(msg.action==='ready')send({scope:'hundred-years',action:'start',profile:TravelerProfile.copy(draft)});
   if(msg.action==='confirm'&&TravelerProfile.valid(msg.profile)){
    draft=TravelerProfile.copy(msg.profile);TravelerProfile.save(draft);
    $('mode').value='body';$('appearance').value='custom';$('appearance').onchange();
    close();toast('本体已更新 · '+draft.name)
   }
   return
  }
  if(mode==='body'&&modal==='setup'){
   if(msg.action==='ready'){send({scope:'hundred-years',action:'bodyReady'});return}
   if(msg.action!=='setBody'||pending)return;
   pending=true;
   try{
    if(!(msg.data instanceof ArrayBuffer)||msg.data.byteLength>NPCCostumes.maxBytes)throw Error('造型文件过大或无效。');
    const row=await LocalAvatar.save(msg.data);
    if(mode==='body'&&modal==='setup'){close();AvatarLibrary.select(row)}
   }catch(e){
    if(mode==='body')send({scope:'hundred-years',action:'error',text:e.message})
   }finally{pending=false}
   return
  }
  if(mode!=='resident'||!state||!modal)return;
  const config=state.config;
  const respond=(data,transfer)=>{if(mode==='resident'&&state?.config===config)send({scope:'hundred-years',...data},transfer)};
  if(msg.action==='ready'){
   return respond({action:'start',config:localConfig(config),selected,actors:[...roster].map(([key,actor])=>({key,actor})),
    records:await NPCCostumes.list(config)})
  }
  if(pending||!roster.has(msg.key))return;
  const key=msg.key,f=roster.get(key);
  if(NPCCostumes.key(config,f)!==key)return;
  pending=true;
  try{
   if(msg.action==='read'){
    const row=await NPCCostumes.get(key);if(!row)throw Error('找不到该居民的自定义造型。');
    const data=NPCCostumes.encode(row.model,row.label);
    respond({action:'file',data,key},[data]);return
   }
   if(msg.action==='remove')await NPCCostumes.remove(key);
   else if(msg.action==='install'&&msg.data instanceof ArrayBuffer&&msg.data.byteLength<=NPCCostumes.maxBytes){
    await NPCCostumes.installPacket(config,f,msg.data)
   }else throw Error('造型文件过大或无效。');
   respond({action:'changed',key,records:await NPCCostumes.list(config)})
  }catch(e){respond({action:'error',text:e.message})}
  finally{pending=false}
 }
 window.addEventListener('message',e=>{
  if(!mode||e.source!==$('workbench').contentWindow||e.origin!==(location.protocol==='file:'?'null':location.origin)||e.data?.scope!=='hundred-years')return;
  respond(e.data).catch(()=>{if(mode)send({scope:'hundred-years',action:'error',text:'读取本地工坊失败。'})})
 });
 function arrival(fragment){
  if(fragment==='dressing'){
   try{
    const value=sessionStorage.getItem('hundred-years/draft');
    sessionStorage.removeItem('hundred-years/draft');fragment='traveler/'+(value||'')
   }catch{fragment='traveler/'}
  }
  if(fragment.startsWith('outfit/')){
   try{history.replaceState(null,'',location.pathname+location.search)}catch{}
   if(!AvatarLibrary.arrival(fragment.slice(7)))toast('本机模型引用无效，请从工坊重新选择。');
   return true
  }
  if(!fragment.startsWith('traveler/'))return false;
  const p=TravelerProfile.decode(fragment.slice(9));
  try{history.replaceState(null,'',location.pathname+location.search)}catch{}
  if(!p){toast('角色卡无法识别，请重新选择。');return true}
  TravelerProfile.save(p);custom={...custom,mode:'body',avatar:'custom',character:p,memory:false};
  front();setup();return true
 }
 function finalize(c){
  const cfg={...c,worldVersion:1};
  if(c.avatar==='custom')cfg.character=TravelerProfile.copy(c.character);
  else if(c.avatar==='random'){cfg.avatar='custom';cfg.character=TravelerProfile.random(numSeed())}
  else if((!c.avatar||c.avatar==='workshop')&&!c.playerName)cfg.playerName=TravelerProfile.given(c.seed,c.seed%2);
  return cfg
 }
 function update(c,choice,name){
  if(c.mode==='body'&&choice!=='period'){
   if(choice==='custom'){c.avatar='custom';c.character=TravelerProfile.copy(draft)}
   else if(choice==='workshop'){c.avatar='workshop';c.localLook=AvatarLibrary.value;if(name)c.playerName=name}
   else c.avatar='random'
  }else if(name)c.playerName=name
 }
 return {bind,close,open,shape,arrival,actorControl,init,edit,update,finalize,get active(){return !!mode}}
})();
