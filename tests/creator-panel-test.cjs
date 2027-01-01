'use strict';
// Drive the original studio controls with an in-memory document. No browser,
// profile, GPU, files selected by the player or network access is required.
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
const read=name=>fs.readFileSync(path.join(__dirname,'..',name),'utf8');
const profile=read('src/core/traveler-profile.js'),creator=read('src/ui/creator.js');
const html=read('studio.html'),css=read('src/ui/studio.css');
const T=Function(profile+';return TravelerProfile')();
const clone=p=>({...p});
const legacy=p=>Object.fromEntries([['version',1],['name',p.name],...T.legacyKeys.map(k=>[k,p[k]])]);
function fixture(start,initialTab,stored=null){
 const idMap=new Map(),changes=[],chosen=[],notices=[],views=[],listeners={},files=[],saved=new Map();
 let seed=98232,focused='',clicked=0;
 if(stored)T.save(stored,{setItem:(k,v)=>saved.set(k,v)});
 const create=(tag,attrs={})=>{
  const e={tagName:tag.toUpperCase(),dataset:{},attrs:{...attrs},id:attrs.id||'',type:attrs.type,
   value:attrs.value||'',textContent:'',scrollTop:0,disabled:Object.hasOwn(attrs,'disabled'),events:{},children:[],
   style:{setProperty(k,v){this[k]=v}},setAttribute(k,v){this.attrs[k]=String(v)},removeAttribute(k){delete this.attrs[k]},
   addEventListener(k,fn){this.events[k]=fn},focus(){focused=this.id},
   click(){if(this.disabled)return;clicked++;if(this.tagName==='A')files.push(this);this.onclick?.({target:this})},
   closest(q){if(q==='button')return this.tagName==='BUTTON'?this:null;return this.matches(q)?this:null},
   matches(q){
    const m=q.match(/^\[([\w-]+)(?:="([^"]+)")?\]$/);
    return !!(m&&Object.hasOwn(this.attrs,m[1])&&(m[2]===undefined||this.attrs[m[1]]===m[2]))
   },
   querySelectorAll(q){return this.children.filter(el=>el.matches(q))},
   set innerHTML(v){
    for(const old of this.children)if(old.id)idMap.delete(old.id);
    this.markup=v;this.children=parse(v);
    // Full replacement would lose scroll in the absence of restoration.
    this.scrollTop=0
   },
   get innerHTML(){return this.markup||''}
  };
  if(e.id)idMap.set(e.id,e);
  for(const [name,value] of Object.entries(attrs))if(name.startsWith('data-'))e.dataset[name.slice(5)]=value;
  return e
 };
 function parse(text){
  const result=[];
  for(const match of text.matchAll(/<(button|input|strong|em|span|div|p|output|section|h1|aside)\b([^>]*)>/g)){
   const attrs=Object.fromEntries([...match[2].matchAll(/([\w-]+)="([^"]*)"/g)].map(x=>[x[1],x[2]]));
   if(/\sdisabled\b/.test(match[2]))attrs.disabled='';
   if(!attrs.id&&!Object.keys(attrs).some(k=>k.startsWith('data-')))continue;
   result.push(create(match[1],attrs))
  }
  return result
 }
 parse(html);
 const document={getElementById:id=>idMap.get(id)||null,addEventListener:(name,fn)=>listeners[name]=fn,createElement:create};
 const mockURL={createObjectURL(blob){files.push(blob);return 'blob:offline-card'},revokeObjectURL(){}};
 const storage={getItem:k=>saved.get(k)??null,setItem:(k,v)=>saved.set(k,v)};
 const crypto={getRandomValues:a=>{a[0]=++seed;return a}};
 const editor=Function('document','localStorage','crypto','URL','setTimeout','fetch',profile+'\n'+creator+';return CharacterEditor')(
  document,storage,crypto,mockURL,()=>0,()=>{throw Error('offline only')});
 const panel=editor.mount(start,{initialTab,changed:(p,k)=>changes.push([clone(p),k]),status:s=>notices.push(s),
  apply:v=>chosen.push(v),tab:i=>views.push(i)});
 const el=id=>{const result=idMap.get(id);assert(result,'Missing control '+id);return result};
 const host=el('sliders'),tabs=el('methods');
 const button=(container,field,value,second=null)=>{
  const target=container.children.find(b=>b.tagName==='BUTTON'&&b.dataset[field]===String(value)&&(second===null||b.dataset.n===String(second)));
  assert(target,'Missing '+[field,value,second].join(' '));return target
 };
 const fire=(target,name,extra={})=>host.events[name]?.({target,...extra});
 const press=(field,value,second=null)=>host.onclick({target:button(host,field,value,second)});
 const tab=i=>tabs.onclick({target:button(tabs,'tab',i)});
 const shortcut=(key,opts={})=>{
  let blocked=false;
  listeners.keydown({key,target:host,ctrlKey:true,preventDefault:()=>blocked=true,...opts});return blocked
 };
 const input=(id,value,commit=false)=>{
  const target=el(id);target.value=String(value);fire(target,'input');if(commit)fire(target,'change')
 };
 const upload=(text,size=Buffer.byteLength(text))=>{
  const target=el('openCard');target.files=[{size,text:async()=>text}];return target.onchange({target})
 };
 return {el,idMap,host,tabs,tab,press,input,shortcut,upload,panel,changes,views,notices,chosen,files,fire,
  get clicked(){return clicked},get focused(){return focused}}
}
function controls(){
 const legacyCard=legacy(T.reference(434)),original=clone(legacyCard),f=fixture(legacyCard,1);
 const {el,tabs,host,tab,panel,views}=f;
 assert.equal(panel.current.version,2);assert.deepEqual(panel.current,T.upgrade(legacyCard));assert.deepEqual(legacyCard,original);
 assert.equal(host.attrs['aria-labelledby'],'editTab-1');assert.equal(views.length,0);
 const labels=[...tabs.innerHTML.matchAll(/role="tab"[^>]*>([^<]+)<\/button>/g)].map(x=>x[1]);
 assert.deepEqual(labels,['身份','脸型','眉眼','鼻唇','肤妆','穿搭']);
 const grouped=[],all=[],picks=new Set();
 for(let i=0;i<6;i++){
  tab(i);assert.equal(views.at(-1),i);
  assert.equal(host.attrs['aria-labelledby'],'editTab-'+i);
  assert.equal(tabs.children.filter(b=>b.attrs['aria-selected']==='true').length,1);
  const range=host.querySelectorAll('[data-range]');
  grouped.push(range.filter(b=>T.facialKeys.includes(b.dataset.range)).length);
  for(const control of range){
   const key=control.dataset.range;all.push(key);
   assert.equal(control.type,'range');assert.equal(el('value-'+key).type,'number');
   assert.equal(+control.attrs.min,T.specs[key][0]);assert.equal(+control.attrs.max,T.specs[key][1]);
   assert(host.innerHTML.includes(T.caps[key]));assert(host.innerHTML.includes('for="slide-'+key+'"'));
   assert(host.innerHTML.includes('data-reset="'+key+'"'));
   assert(el('value-'+key).attrs['aria-label'].includes(T.caps[key]))
  }
  for(const b of host.querySelectorAll('[data-pick]'))picks.add(b.dataset.pick)
 }
 assert.deepEqual(grouped,[0,12,14,12,8,0]);assert.equal(T.facialKeys.length,46);
 assert.deepEqual(all.filter(k=>T.facialKeys.includes(k)).sort(),[...T.facialKeys].sort());
 assert.deepEqual([...all,...picks].sort(),[...T.keys].sort(),'Every field should be editable exactly once.');
 const arrow=key=>tabs.onkeydown({key,preventDefault(){}});
 arrow('ArrowRight');assert.equal(f.focused,'editTab-0');arrow('ArrowLeft');assert.equal(f.focused,'editTab-5');
 arrow('Home');assert.equal(f.focused,'editTab-0');
 f.press('jump',1);assert.equal(f.focused,'editTab-1');
 assert.equal(host.querySelectorAll('[data-preset]').length,T.presets.length);
 assert.equal((host.innerHTML.match(/<svg viewBox="0 0 40 42"/g)||[]).length,6);
 for(const {name,hint} of T.presets){assert(host.innerHTML.includes(name));assert(host.innerHTML.includes(hint))}
 for(const value of [undefined,-1,1.25,6,'2'])assert.equal(fixture(T.reference(1),value).host.attrs['aria-labelledby'],'editTab-0');
 console.log('PASS: v1 upgrade, six keyboard-accessible tabs, complete v2 schema and all 46 face controls.')
}
function presets(){
 for(const style of [0,1])for(const frame of [0,1]){
  const base={...T.random(9913,{style,frame}),name:'苏初',hair:3,coat:2,skin:2,iris:4};
  const f=fixture(base,1),{host,el,panel}=f;
  const variants=new Set();
  for(let i=0;i<T.presets.length;i++){
   f.press('preset',i);assert.deepEqual(panel.current,T.preset(base,i));
   for(const k of ['name','style','frame','height','age','skin','iris','hair','tint','coat','wear','pack','audio'])
    assert.equal(panel.current[k],base[k],k+' was changed by a face preset');
   assert.equal(f.changes.at(-1)[1],'脸型预设');
   assert.equal(host.querySelectorAll('[data-preset]').filter(b=>b.attrs['aria-pressed']==='true').length,1);
   assert(host.innerHTML.includes('id="presetHint" aria-live="polite">'+T.presets[i].hint));
   variants.add(T.visual(panel.current))
  }
  assert.equal(variants.size,T.presets.length);const prior=clone(panel.current);
  for(const [tab,fields] of [[1,['faceLength','face','forehead','temple']],[2,['eyes','eyeWidth','eyeHeight','space','tilt','eyeDepth']],
    [3,['nose','noseWidth','noseLength','noseTip','noseWing']],[4,['skin','warmth','roughness']]]){
   f.tab(tab);const prev=clone(panel.current);f.press('vary',0);
   const changed=T.keys.filter(k=>prev[k]!==panel.current[k]);
   assert(changed.length>0);assert(changed.every(k=>fields.includes(k)),'subgroup randomization exceeded its scope');
   el('undoEdit').click();assert.deepEqual(panel.current,prev)
  }
  assert.deepEqual(panel.current,prior);
  f.tab(2);const old=clone(panel.current);el('varyGroup').click();
  const affected=T.keys.filter(k=>panel.current[k]!==old[k]);
  assert(affected.length>1);assert(!affected.some(k=>['skin','face','nose','mouth','hair','coat','frame'].includes(k)));
  el('defaults').click();
  for(const k of ['eyes','brow','eyeDepth','irisSize','iris'])assert.equal(panel.current[k],T.reference(617)[k]);
  assert.equal(panel.current.nose,old.nose);
  const oldLook=clone(panel.current);
  host.onclick({target:el('redJacket')});
  for(const field of [...T.facialKeys,'name','frame','hair','skin','iris','tint'])assert.equal(panel.current[field],oldLook[field]);
  assert.equal(panel.current.pack,1);assert.equal(panel.current.coat,0);
  assert(T.valid(panel.current));el('undoEdit').click();assert.deepEqual(panel.current,oldLook);
  el('randomize').click();assert.equal(panel.current.style,style);assert(T.valid(panel.current))
 }
 console.log('PASS: six distinct presets in four style/frame combinations, clothing retention and local randomization.')
}
function edits(){
 const f=fixture(T.preset(T.reference(84),2),1),{el,host,panel}=f;
 assert.equal(el('sectionTitle').attrs['data-scroll-hint'],'true');
 host.scrollTop=235;f.fire(host,'scroll');assert.equal(el('sectionTitle').attrs['data-scroll-hint'],'false');
 const field=el('slide-cheekHeight'),before=clone(panel.current);
 assert(el('undoEdit').disabled);assert(el('redoEdit').disabled);
 for(const value of [38,40,42,46,50,54,60,67,75,87])f.input(field.id,value);
 assert.equal(host.scrollTop,235);assert.strictEqual(el(field.id),field,'range was rebuilt mid-drag');
 assert.equal(el('value-cheekHeight').value,'87');assert.equal(field.attrs['aria-valuetext'],'87');
 assert.equal(host.querySelectorAll('[data-preset]').filter(b=>b.attrs['aria-pressed']==='true').length,0);
 f.fire(field,'pointerup');assert(f.shortcut('z'));assert.deepEqual(panel.current,before);
 assert(el('undoEdit').disabled,'one slider drag produced multiple undo steps');
 assert(!el('redoEdit').disabled);assert.equal(host.scrollTop,235);
 assert(f.shortcut('Z',{ctrlKey:false,metaKey:true,shiftKey:true}));assert.equal(panel.current.cheekHeight,87);
 assert.equal(host.scrollTop,235);
 el('undoEdit').click();f.input('slide-chinDepth',17,true);assert(el('redoEdit').disabled);
 const noseBefore=panel.current.nose;f.tab(3);assert.equal(host.scrollTop,0);
 host.scrollTop=120;
 f.input('value-nose',999,true);assert.equal(panel.current.nose,100);assert.equal(el('slide-nose').value,'100');
 f.input('value-nose',-9,true);assert.equal(panel.current.nose,0);
 f.input('value-nose',47.8,true);assert.equal(panel.current.nose,48);
 f.input('value-nose','',true);assert.equal(el('value-nose').value,'48');
 assert(!f.shortcut('z',{target:el('value-nose')}));
 f.press('reset','nose');assert.equal(panel.current.nose,T.reference(617).nose);assert.equal(host.scrollTop,120);
 f.tab(1);assert.equal(host.scrollTop,235);assert.equal(panel.current.chinDepth,17);
 f.tab(3);assert.equal(host.scrollTop,120);
 f.input('slide-nose',noseBefore,true);
 f.tab(0);f.press('pick','frame',1);assert.notEqual(panel.current.wear,0);
 f.tab(5);assert(!host.querySelectorAll('[data-pick="wear"]').some(b=>b.dataset.n==='0'));
 console.log('PASS: one undo per drag, numeric limits, redo branch, reset, scroll retention and outfit constraints.')
}
function directManipulation(){
 const start=T.preset(T.reference(618),0);
 for(const style of [0,1]){
  const base={...start,style},f=fixture(base,0),{host,panel,views,changes,el}=f;
  const active=key=>host.querySelectorAll('[data-parameter="'+key+'"]')[0];
  const entered=host.attrs['aria-labelledby'];host.scrollTop=127;
  for(const bad of [null,undefined,'nose',[],[null],['x'],['height'],['iris'],['frame'],['style'],['skin'],['name'],
    ['__proto__'],['eyes','chin'],['lipCurve','blush'],['face','face'],['nose','mouth','cupid']]){
   assert.equal(panel.beginDrag(bad),false);
   assert.equal(host.attrs['aria-labelledby'],entered);assert.deepEqual(panel.current,base)
  }
  assert.equal(panel.drag({nose:8}),false);assert.equal(panel.endDrag(true),false);
  assert.equal(host.scrollTop,127);assert(!changes.length&&!views.length);
  const pair=['chinWidth','chinLength'],initial=panel.beginDrag(pair);
  assert.deepEqual(initial,{chinWidth:base.chinWidth,chinLength:base.chinLength});
  assert.equal(host.attrs['aria-labelledby'],'editTab-1');assert(!views.length&&!changes.length);
  assert.equal(active(pair[0]).attrs['data-drag'],'primary');
  assert.equal(active(pair[1]).attrs['data-drag'],'secondary');
  pair[0]='name';initial.chinWidth=-1;
  const slider=el('slide-chinWidth');host.scrollTop=151;
  for(const invalid of [null,[],{},true,{chinWidth:Infinity,chinLength:NaN},{chinWidth:'7'},
    Object.create({chinLength:22}),{height:188,style:1,age:45,name:'忽略',noseWidth:5}]){
   assert.equal(panel.drag(invalid),false);assert.deepEqual(panel.current,base)
  }
  assert.equal(panel.drag({chinWidth:8.7,chinLength:66.4,skin:5,frame:1,name:'不应使用'}),true);
  assert.equal(changes.length,1);assert.equal(changes[0][1],'chinWidth');
  assert.deepEqual(changes[0][0],{...base,chinWidth:9,chinLength:66});
  assert.strictEqual(el('slide-chinWidth'),slider);assert.equal(host.scrollTop,151);
  assert.equal(slider.value,'9');assert.equal(el('value-chinWidth').value,'9');
  assert.equal(el('value-chinLength').value,'66');assert.equal(slider.attrs['aria-valuetext'],'9');
  assert.equal(host.querySelectorAll('[data-preset]').filter(b=>b.attrs['aria-pressed']==='true').length,0);
  assert(!panel.drag({chinWidth:9,chinLength:66}));assert.equal(changes.length,1);
  for(let i=0;i<75;i++)panel.drag({chinWidth:i+.6,chinLength:100-i+.2});
  panel.drag({chinWidth:-40,chinLength:125});
  assert.deepEqual(panel.current,{...base,chinWidth:0,chinLength:100});assert(panel.endDrag());
  assert(!Object.hasOwn(active('chinLength').attrs,'data-drag'));assert(!Object.hasOwn(active('chinWidth').attrs,'data-drag'));
  assert(!panel.drag({chinWidth:75}));assert.equal(host.scrollTop,151);
  el('undoEdit').click();assert.deepEqual(panel.current,base);assert(el('undoEdit').disabled);
  assert(!el('redoEdit').disabled);
  const beforeCancel=clone(panel.current);
  panel.beginDrag(['chinDepth']);panel.drag({chinDepth:88});assert(el('redoEdit').disabled);
  assert.equal(panel.endDrag(true),false);assert.deepEqual(panel.current,beforeCancel);
  assert.equal(el('slide-chinDepth').value,String(base.chinDepth));
  assert.equal(el('value-chinDepth').value,String(base.chinDepth));
  assert.equal(changes.at(-1)[1],'chinDepth');assert.deepEqual(changes.at(-1)[0],beforeCancel);
  assert.equal(host.querySelectorAll('[data-preset]').filter(b=>b.attrs['aria-pressed']==='true').length,1);
  assert(el('undoEdit').disabled&&!el('redoEdit').disabled);
  panel.beginDrag(['face']);panel.drag({face:99});panel.drag({face:base.face});assert(!panel.endDrag());
  assert(el('undoEdit').disabled&&!el('redoEdit').disabled,'round trip must preserve history');
  el('redoEdit').click();assert.deepEqual(panel.current,{...base,chinWidth:0,chinLength:100});
  const prior=clone(panel.current);panel.beginDrag(['nose','noseTip']);panel.drag({nose:76,noseTip:33});
  assert(!views.length);assert.equal(host.attrs['aria-labelledby'],'editTab-3');
  f.tab(2);assert(!panel.drag({nose:1}),'stale pointer still writes after tab switch');
  assert.deepEqual(views,[2]);assert.equal(panel.current.nose,76);
  el('undoEdit').click();assert.deepEqual(panel.current,prior);
  panel.beginDrag(['eyes','eyeWidth']);panel.drag({eyes:72,eyeWidth:37});
  f.input('slide-lidFold',42,true);assert(!panel.drag({eyes:6}));
  el('undoEdit').click();assert.deepEqual(panel.current,{...prior,eyes:72,eyeWidth:37});
  el('undoEdit').click();assert.deepEqual(panel.current,prior);
  panel.beginDrag(['blush']);panel.drag({blush:99});assert(f.shortcut('z'));assert.deepEqual(panel.current,prior);
  assert(!panel.drag({blush:55}));assert.equal(host.attrs['aria-labelledby'],'editTab-4');
  // Scrolling is restricted to the panel. Only a clipped primary field
  // is centered. Neither tab callback nor focus should move the camera.
  host.getBoundingClientRect=()=>({top:100,bottom:320});
  active('beard').getBoundingClientRect=()=>({top:412,bottom:448});host.scrollTop=35;
  panel.beginDrag(['beard','blush']);assert.equal(host.scrollTop,255);assert.equal(f.focused,'');panel.endDrag();
  active('beard').getBoundingClientRect=()=>({top:119,bottom:153});
  panel.beginDrag(['beard']);assert.equal(host.scrollTop,255);panel.endDrag();
  active('warmth').getBoundingClientRect=()=>({top:20,bottom:56});
  panel.beginDrag(['warmth']);assert.equal(host.scrollTop,83);panel.endDrag();
  assert.deepEqual(views,[2]);assert.deepEqual(panel.current,prior)
 }
 console.log('PASS: direct two-axis sculpting, 0–100 limits, in-panel scrolling, one history commit, cancellation and interrupted edits.')
}
async function files(){
 const base=T.random(15562),prior=legacy(T.reference(582)),f=fixture(base,0,prior),{el,host,panel}=f;
 el('previous').click();assert.deepEqual(panel.current,T.upgrade(prior));el('undoEdit').click();assert.deepEqual(panel.current,base);
 f.input('alias','<img src=x>');assert(el('use').disabled&&el('exportCard').disabled);
 assert.equal(el('editTab-0').attrs['data-error'],'true');assert.match(el('use').title,/身份/);
 el('use').click();assert(!f.chosen.length);f.tab(1);f.press('preset',1);
 assert(!host.innerHTML.includes('<img src=x>'));assert(el('use').disabled);
 f.tab(0);f.input('alias','程未来',true);assert(!el('use').disabled);
 assert.equal(el('editTab-0').attrs['data-error'],'false');
 const file=el('openCard');let finish;
 file.files=[{size:101,text:()=>new Promise(resolve=>{finish=resolve})}];
 const stale=file.onchange({target:file});f.input('slide-height',160,true);
 finish(JSON.stringify(prior));await stale;assert.equal(panel.current.height,160,'a stale import undid an edit');
 const original=clone(panel.current);await f.upload('invalid');assert.deepEqual(panel.current,original);
 await f.upload(JSON.stringify(prior));assert.deepEqual(panel.current,T.upgrade(prior));
 el('exportCard').click();const [blob,anchor]=f.files;
 assert.equal(blob.type,'application/json');assert.deepEqual(JSON.parse(await blob.text()),panel.current);
 assert(anchor.download.endsWith('.json')&&anchor.href==='blob:offline-card');
 el('use').click();assert.deepEqual(f.chosen[0],panel.current);assert.notStrictEqual(f.chosen[0],panel.current);
 assert(!/\b(?:fetch|XMLHttpRequest|sendBeacon|WebSocket|EventSource)\s*\(/.test(creator));
 assert(html.includes('id="model"')&&html.includes('aria-controls="customizer"'));
 assert(css.includes('grid-template-columns:repeat(6,minmax(0,1fr))'));
 assert(css.includes('overflow-y:auto')&&css.includes('max-height:530px')&&css.includes('max-width:780px'));
 assert.equal(css.split('{').length,css.split('}').length);
 console.log('PASS: rejected names, stale import isolation, v1 import, v2 export and offline editor controls.')
}
(async()=>{controls();presets();edits();directManipulation();await files()})().catch(e=>{console.error(e.stack?.slice(0,1600));process.exitCode=1});
