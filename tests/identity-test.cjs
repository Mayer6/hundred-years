'use strict';
// Local character-card and save compatibility checks. All browser APIs
// below are isolated stand-ins. The controller uses its own synthetic
// storage and a simulated opt-in, never the player's profile or consent.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const assert=require('node:assert/strict');
const root=[path.resolve(__dirname,'..'),process.cwd()].find(dir=>fs.existsSync(path.join(dir,'src/core/traveler-profile.js')));
assert(root,'Run in the game tree');
const read=part=>fs.readFileSync(path.join(root,'src',part+'.js'),'utf8');
const previousFetch=globalThis.fetch;
let attempts=0;
globalThis.fetch=()=>{attempts++;throw Error('Network disabled in identity tests')};
const {make,fitCurrentCheck}=require(path.join(root,'tests/social-integration.cjs'));
const raw=read('core/traveler-profile');
const T=Function(raw+';return TravelerProfile')();
const copy=o=>JSON.parse(JSON.stringify(o));
const code=p=>encodeURIComponent(JSON.stringify(p));
const names=['叶青','Adele 2','Zoë-Lin','黎·白','e\u0301','甲'.repeat(13)+'𠮷'];
const unsafe=['',' ','·--',' 张三','张三 ','张\n三','甲'.repeat(15),'<svg onload=x>','&amp;','x/y','a\\b','A\0B',
 '"><script>','a\u202eb','a\u200bb','👋','\ud842','\u0301',null,0,false,{},['李']];
const card=(overrides={})=>({...T.reference(711),name:'苏初云',...overrides});
const seedConfig={era:'tang',year:618,lat:34.26,lon:108.94,place:'长安里坊',mode:'body',role:'artisan',memory:false,
 system:'通晓乡音、礼仪解释、选种与水利知识',environment:'都城',seed:618729,weights:[30,20,15,15,10,5,3,2,0],worldVersion:1};
const geometryKeys=(p,api=T)=>[api.bodyKey(p),api.kitKey(p),api.headKey(p)];

function randomCards(){
 const seen=new Map(T.keys.map(k=>[k,new Set()])),unique=new Set(),names=new Set(),frames=[0,0];
 const N=2048,hairstyles=[new Set(),new Set()];
 for(let i=0;i<N;i++){
  const p=T.random(i);assert(T.valid(p));
  assert.deepEqual(T.random(i),p);assert.equal(T.given(i,p.frame),p.name);
  assert(T.nameValid(p.name));assert.deepEqual(T.decode(T.encode(p)),p);
  assert(!p.frame||p.wear!==0);
  for(const field of T.keys)seen.get(field).add(p[field]);
  unique.add(T.visual(p));names.add(p.name);frames[p.frame]++;hairstyles[p.frame].add(p.hair);
  if(i<128)for(const frame of [0,1])for(const style of [0,1]){
   const requested=T.random(i,{frame,style});assert(T.valid(requested));
   assert.equal(requested.style,style);assert.equal(requested.frame,frame)
  }
 }
 assert(names.size>N*.86);assert(unique.size>N*.99);
 assert(frames.every(n=>n>N*.35&&n<N*.65));
 for(const k of ['age','height','build','face','chin','eyes','tilt','space','nose','mouth','brow'])
  assert(seen.get(k).size>=12,'insufficient variation in '+k);
 for(const k of ['frame','wear','pack','audio','hair','skin','iris','coat','detail'])assert.equal(seen.get(k).size,T.labels[k].length,k);
 assert.equal(seen.get('tint').size,T.labels.tint.length);
 for(const h of hairstyles)assert.equal(h.size,T.labels.hair.length);
 for(const seed of [0,1,2147483647,2147483648,4294967295])assert(T.valid(T.random(seed)));
 console.log('PASS: seeded diversity, names, frame and style overrides.',{frames,names:names.size,unique:unique.size})
}

function validation(){
 const p=card();
 for(const [k,[lo,hi]] of Object.entries(T.specs)){
  const base=k==='frame'?{...p,wear:1}:p;
  for(const v of [lo,hi]){
   const edited={...base,[k]:v};assert(T.valid(edited),k+' '+v);
   assert.deepEqual(T.assert(edited),edited);assert.notStrictEqual(T.copy(edited),edited);
   assert.deepEqual(T.decode(T.encode(edited)),edited)
  }
  for(const v of [lo-1,hi+1,lo+.5,String(lo),null,undefined,Infinity,-Infinity,NaN,false,true]){
   const edited={...base,[k]:v};assert(!T.valid(edited),k+' '+v);
   assert.equal(T.group(edited),null);assert.throws(()=>T.copy(edited));assert.throws(()=>T.encode(edited))
  }
  const missing={...p};delete missing[k];assert(!T.valid(missing))
 }
 for(const name of names){assert(T.nameValid(name));assert.deepEqual(T.decode(T.encode({...p,name})),{...p,name})}
 for(const name of unsafe){assert(!T.nameValid(name));assert.equal(T.decode(code({...p,name})),null)}
 for(const bad of [null,{},[],true,'x',14,{...p,version:0},{...p,frame:1,wear:0},
   {...p,extra:0},{...p,sourceFile:'private.png'},{...p,constructor:[]},
   JSON.parse(JSON.stringify(p).replace('{','{"__proto__":{"added":true},'))]){
  assert(!T.valid(bad));assert.equal(T.decode(code(bad)),null);assert.throws(()=>T.assert(bad))
 }
 for(const bad of [undefined,true,3,null,'', '%','%C3','%E0%A4%A','not JSON','{','x'.repeat(2401),code([p])])assert.equal(T.decode(bad),null);
 assert.equal(T.cleanName('  苏/<青>  '),'苏青');assert.equal(T.cleanName('e\u0301'),'é');
 const memory=new Map(),storage={getItem:k=>memory.get(k),setItem:(k,v)=>memory.set(k,v)};
 assert.equal(T.last(storage),null);assert(T.save(p,storage));
 const restored=T.last(storage);restored.name='改名';assert.equal(T.last(storage).name,p.name);
 assert(!T.save({...p,name:'<invalid>'},storage));assert.deepEqual(T.last(storage),p);
 const id=memory.keys().next().value;
 for(const bad of ['not JSON','[1,2]',JSON.stringify({...p,age:10})]){memory.set(id,bad);assert.equal(T.last(storage),null)}
 assert.equal(T.save(p,{setItem(){throw Error('quota')}}),false);
 assert.equal(T.last({getItem(){throw Error('denied')}}),null);
 console.log('PASS: all card field limits, exact schema, hostile names, malformed JSON, isolated storage and copy semantics.')
}

async function editor(){
 // Use the shipping editor's change, import and confirmation handlers.
 const elements=new Map(),events=new Map(),status=[],changes=[],chosen=[];
 const el=id=>{
  if(!elements.has(id))elements.set(id,{id,querySelectorAll:()=>[],setAttribute(){},addEventListener(k,fn){events.set(id+'/'+k,fn)}});
  return elements.get(id)
 };
 const document={getElementById:el},storage={getItem:()=>null};
 const editor=Function('document','localStorage','crypto',raw+'\n'+read('ui/creator')+';return CharacterEditor')(
   document,storage,{getRandomValues:a=>{a[0]=3981;return a}});
 const p=card(),ui=editor.mount(p,{changed:(p,k)=>changes.push([copy(p),k]),tab(){},status:m=>status.push(m),apply:p=>chosen.push(p)});
 assert.deepEqual(ui.current,p);assert.notStrictEqual(ui.current,p);
 const click=(key,value)=>el('sliders').onclick({target:{closest:()=>({dataset:{pick:key,n:String(value)}})}});
 const rename=name=>events.get('sliders/input')({target:{id:'alias',dataset:{},value:name}});
 const importText=async(text,size=Buffer.byteLength(text))=>{
  const target={files:[{size,text:async()=>text}],value:'in-memory'};
  await el('openCard').onchange({target});assert.equal(target.value,'')
 };
 click('frame',1);assert.equal(ui.current.wear,1);assert(T.valid(ui.current));
 click('style',1);assert.equal(ui.current.style,1);assert.equal(changes.length,2);
 rename('<李>');assert(el('use').disabled&&el('exportCard').disabled);el('use').onclick();assert(!chosen.length);
 rename('  周清  ');assert(!el('use').disabled);el('use').onclick();assert.equal(chosen[0].name,'周清');
 chosen[0].name='周云';assert.equal(ui.current.name,'周清');
 const prev=copy(ui.current);
 for(const [text,length] of [['bad json'],['[]'],[JSON.stringify({...p,age:-1})],
    [JSON.stringify({...p,name:'<svg>'})],[JSON.stringify({...p,file:'bad'})],[JSON.stringify(p),4097]]){
  await importText(text,length);assert.match(status.at(-1),/无法读取/);assert.deepEqual(ui.current,prev)
 }
 await importText(JSON.stringify(p));assert.deepEqual(ui.current,p);assert.match(status.at(-1),/已载入/);
 console.log('PASS: editor frame switch, malformed imports, independent confirmed draft and 4 KiB input limit.')
}

function geometry(){
 const pieces=['core/math','graphics/geometry','graphics/packed-geometry','core/traveler-profile',
  'characters/traveler-body','characters/traveler-gear','characters/cropped-hair',
  'characters/natural-head','characters/traveler-head','graphics/traveler-materials'];
 const api=Function(pieces.map(read).join('\n')+';return {P:PackedGeometry,T:TravelerProfile,shader:applyTravelerIdentity}')();
 const identity=p=>{
  const values={},gl={uniform4f:(key,...v)=>values[key]=v,uniform3f:(key,...v)=>values[key]=v};
  const uniforms=['trBuild','trTraits','trDetail','trCoif','trSkin','trIris','trHair'];
  api.shader(gl,Object.fromEntries(uniforms.map(k=>[k,k])),p);
  assert.equal(Object.keys(values).length,uniforms.length);assert(Object.values(values).flat().every(Number.isFinite));
  return values
 };
 const build=(part,p)=>{
  const g=new api.P(150000,617);api.T.drawPiece(g,part,.5,p);
  const d=g.data,t=g.types,uv=g.uvs,bones=g.bones;
  assert(d.length&&d.length%27===0&&t.length===d.length/9);
  assert(!uv||uv.length===2*t.length);assert(!bones||bones.length===t.length);
  assert(d.every(Number.isFinite));
  return [d,t,uv,bones].map(v=>v?Buffer.from(v.buffer,v.byteOffset,v.byteLength):null)
 };
 function same(a,b){return a.every((v,i)=>v===null?b[i]===null:b[i]&&v.equals(b[i]))}
 const p=card(),fields=geometryKeys(p);
 const aliases={...p,name:'程清',height:189,build:71,age:31,mouth:31,chin:34,skin:4,eyes:66,iris:5,tint:3,hair:2};
 assert.deepEqual(geometryKeys(aliases),fields);assert.notDeepEqual(identity(aliases),identity(p));
 assert.equal(T.visual(p),T.visual({...p,name:'白青'}));assert.notEqual(T.visual(p),T.visual(aliases));
 assert.deepEqual(identity(p),identity({...p,name:'白青'}));assert(!T.visual(p).includes(p.name));
 const changed=[[0,{wear:1}],[0,{wear:2}],[1,{detail:1}],[1,{detail:2}],[1,{coat:4}],[1,{pack:0}],
  [2,{style:1}],[2,{hair:3}],[2,{audio:0}]];
 for(const part of [0,1,2]){
  const main=build(part,p);assert(same(main,build(part,aliases)),'unexpected geometry change '+part);
  for(const [i,update] of changed)if(i===part){
   const alt={...p,...update};assert.notEqual(geometryKeys(alt)[part],fields[part]);
   assert(!same(main,build(part,alt)),'missing geometry variation '+JSON.stringify(update))
  }
 }
 const all=new Set();
 for(const style of [0,1])for(const frame of [0,1])for(const wear of frame?[1,2]:[0,1,2]){
  const a=card({style,frame,wear}),keys=geometryKeys(a),shader=identity(a);
  assert.equal(shader.trBuild[1],frame);assert.equal(shader.trCoif[1],style);
  assert.equal(shader.trCoif[2],1);assert.equal(shader.trCoif[3],frame);
  assert(!all.has(keys.join('|')));all.add(keys.join('|'))
 }
 assert.equal(all.size,10);assert.deepEqual(geometryKeys(null),['original','original','original']);
 const profile=card({frame:1,wear:2,hair:3,style:1,audio:0});
 assert(!same(build(2,profile),build(2,{...profile,style:0})));
 assert(!same(build(2,profile),build(2,{...profile,hair:4})));
 console.log('PASS: real typed geometry, shader values, part reuse, both styles and ten frame/outfit cache identities.')
}

function profilesAndController(){
 const e=make({consent:false}),a=e.app,W=a.Workbench;
 const config={...seedConfig};const p=card({name:'江月',age:33,frame:1,wear:2,hair:3,pack:0});
 const stream=Function(read('core/math')+'\n'+read('core/stream')+';return Stream')();
 const modules=c=>new Set(stream.initial(c,{x:0,z:13.5}));
 const modern={...config,avatar:'custom',character:p};
 assert.equal(a.checkConfig(modern),'');
 const draft={...config,avatar:'random'};assert(a.checkConfig(draft));assert.equal(a.checkConfig(draft,true),'');
 const random=W.finalize(draft);assert.equal(draft.avatar,'random');assert.equal(random.avatar,'custom');
 assert(T.valid(random.character));assert.equal(a.checkConfig(random),'');assert(!random.playerName);
 const real=W.finalize(modern);assert.deepEqual(real.character,p);assert.notStrictEqual(real.character,p);
 const files=modules(real);assert(files.has('realHead')&&files.has('shortHair')&&files.has('packed'));
 const anime=modules({...real,character:{...p,style:1}});
 assert(anime.has('shortHair')&&anime.has('modernHead')&&!anime.has('realHead'));
 assert(!modules({...real,character:{...p,hair:1}}).has('shortHair'));
 assert(!modules(seedConfig).has('modernBody'));
 assert(!modules({...seedConfig,mode:'soul'}).has('modernBody'));
 for(const invalid of [{...modern,mode:'soul'},{...modern,playerName:'多余姓名'},{...config,character:p},
  {...config,avatar:'yao',character:p},{...config,avatar:'other'},{...config,avatar:'custom'},
  {...modern,character:{...p,wear:0}},{...modern,character:{...p,name:'<img>'}},
  {...modern,character:{...p,unused:true}},{...config,playerName:'坏名\0'}])assert(a.checkConfig(invalid));
 for(const mode of ['soul','body'])for(const name of ['','林知遥']){
  const c={...seedConfig,mode};W.update(c,'period',name);
  const complete=W.finalize(c);assert.equal(a.checkConfig(complete),'');
  assert.equal(complete.playerName,name||T.given(complete.seed,complete.seed%2));
  assert(T.nameValid(complete.playerName));assert(!('character' in complete));assert(!('avatar' in complete));
  assert.deepEqual(complete,W.finalize(c),'same seed should give same default name');
  const s=a.Sim.create(complete);assert(s.host.startsWith(complete.playerName+' · '));
  assert.equal(s.known,mode==='body');assert.equal(T.modern(complete),false);
  const live=make(),packet=minimal(live.app,s.config);
  live.app.openPacket(packet);assert.deepEqual(live.app.state,s);
  live.button('journal');
  if(mode==='soul'){
   assert(!live.content().includes(complete.playerName));live.button('close');live.app.apply('observe');
   live.button('journal');assert(live.content().includes(complete.playerName))
  }else assert(live.content().includes(complete.playerName));
  assert.deepEqual(live.app.verify(live.snapshot()),live.app.state)
 }
 const memory=a.Sim.create({...seedConfig,mode:'soul',memory:true,playerName:'秦月'});assert(memory.known);
 assert.equal(a.Research.allowed,false);assert.equal(a.Research.active,false);
 assert(!e.saved.has(a.Research.permission)&&!e.saved.has(a.Research.queue));
 console.log('PASS: modern load plans, age and mode boundaries, generated or chosen local names and zero-memory reveal.')
}
function minimal(app,config){
 const s=app.Sim.create(config);
 const packet={version:'hy-1',name:'离线角色测试',config:s.config,events:[],clock:9,
  camera:[0,13.5,-.13,-.065],goal:'grow',speed:1,digest:app.fingerprint(s)};
 return fitCurrentCheck(app,packet)
}
function arrive(p){
 const scene=make({consent:false});
 // These three form controls are normally populated by parsing setup HTML.
 scene.el('system').value='';scene.el('mode').value='body';scene.el('appearance').value='custom';
 assert(scene.app.Workbench.arrival('traveler/'+T.encode(p)));
 assert.equal(scene.app.modal,'setup');assert(!scene.app.state);assert(!scene.app.Research.allowed);
 assert(scene.el('lookNotes').innerHTML.includes(p.name));assert.deepEqual(T.last(scene.storage),p);
 assert(!scene.saved.has(scene.app.Research.queue));assert(!scene.saved.has(scene.app.Research.permission));
 scene.button('close');scene.button('enter');assert.equal(scene.app.modal,'study');assert(!scene.app.state);
 scene.button('participate');assert(scene.app.state);assert.equal(scene.app.state.config.mode,'body');return scene
}
function runtimeKeys(scene,expected){
 const a=scene.app;a.frame();const meshes=scene.view().travelers;
 assert.equal(meshes.length,3);const keys=geometryKeys(expected);
 const source=expected?'custom':'yao';
 for(let i=0;i<3;i++){
  const obj=meshes[i],tag=['body','gear','face'][i];
  assert.equal(obj.mesh.key,'avatar:'+source+':'+tag+':'+keys[i]+'L');
  assert.deepEqual(obj.appearance,expected);
  if(expected)assert(!obj.mesh.key.includes(expected.name))
 }
}
function editorHandshake(){
 const e=make({consent:false}),a=e.app,frame=e.el('workbench'),messages=[];
 const initial=card({name:'柳星'}),next=card({name:'苏澜',style:1,frame:1,wear:2});
 frame.removeAttribute=key=>{delete frame[key]};
 frame.contentWindow={postMessage:msg=>messages.push(copy(msg))};
 e.el('system').value='';e.el('mode').value='body';e.el('appearance').value='custom';
 a.Workbench.arrival('traveler/'+T.encode(initial));a.Workbench.edit();
 assert(a.Workbench.active);assert.equal(a.modal,'setup');
 const post=(payload,source=frame.contentWindow,origin='null')=>e.handlers.message({
  source,origin,data:{scope:'hundred-years',...payload}
 });
 post({action:'ready'});assert.deepEqual(messages[0].profile,initial);
 for(const [msg,source,origin] of [
   [{action:'confirm',profile:next},{},'null'],
   [{action:'confirm',profile:next},frame.contentWindow,'https://outside.invalid'],
   [{action:'confirm',scope:'other',profile:next},frame.contentWindow,'null'],
   [{action:'confirm',profile:{...next,name:'<img>'}},frame.contentWindow,'null'],
   [{action:'confirm',profile:{...next,privateFile:'host'}},frame.contentWindow,'null']]){
  post(msg,source,origin);assert(a.Workbench.active);assert.deepEqual(T.last(e.storage),initial)
 }
 post({action:'confirm',profile:next});assert(!a.Workbench.active);
 assert.deepEqual(T.last(e.storage),next);assert(e.el('lookNotes').innerHTML.includes(next.name));
 const c={...seedConfig};a.Workbench.update(c,'custom','unused');
 assert.deepEqual(c.character,next);assert.equal(c.avatar,'custom');assert.equal(a.checkConfig(c),'');
 assert(!a.state&&!a.Research.active&&!a.Research.allowed);assert(!e.saved.has(a.Research.queue));
 console.log('PASS: setup approval, rejected foreign editor messages, isolated profile storage and no game activation.')
}

function journey(){
 for(const style of [0,1])for(const frame of [0,1]){
  const p=card({name:frame?'程安远':'秦如霜',style,frame,wear:frame?2:0,age:frame?45:18,
    height:frame?192:155,pack:frame,audio:1-frame,hair:frame?3:4,coat:2+style,detail:1+style});
  const scene=arrive(p),a=scene.app;
  assert.equal(a.state.age,p.age);assert.equal(a.state.config.avatar,'custom');
  assert(a.state.host.startsWith(p.name+' · '));assert.deepEqual(a.state.config.character,p);
  assert(a.TravelerView.modern());runtimeKeys(scene,p);
  const base={x:0,y:1.57,z:0};const camera=a.TravelerView.camera(base,1);
  assert(Math.abs(camera.y-1.57*p.height/174)<1e-8);
  a.apply('farm');a.step(6*86400000);const farmOps=a.ops.length;
  a.apply('work');a.step(3*86400000);const saved=scene.snapshot(),untouched=copy(saved);
  assert.equal(saved.events.filter(e=>e[0]==='live-complete').length,2);assert.deepEqual(a.verify(saved),a.state);
  assert.equal(saved.config.character.name,p.name);assert(!saved.config.playerName);
  assert(!JSON.stringify(saved).includes('research/'));assert(!JSON.stringify(saved).includes('yes.'));
  scene.button('fork:'+farmOps);assert.equal(a.ops.length,farmOps);
  assert.equal(a.read('fork').events.length,saved.events.length);assert.deepEqual(a.state.config.character,p);
  assert.deepEqual(a.verify(scene.snapshot()),a.state);runtimeKeys(scene,p);
  a.apply('rest');assert.deepEqual(a.read('fork').events,saved.events);
  assert.deepEqual(a.read('fork').config.character,p);
  const loaded=make({consent:false});loaded.app.openPacket(saved);
  assert.equal(loaded.app.modal,'study');assert(!loaded.app.state);
  loaded.button('participate');assert.deepEqual(loaded.app.state,a.verify(saved));
  assert(!loaded.app.Research.review().length,'loading a save must not resubmit a confirmed card');
  runtimeKeys(loaded,p);assert.equal(loaded.app.state.config.character.age,p.age);
  loaded.app.step(360*86400000);assert.deepEqual(saved,untouched);
  assert.equal(loaded.app.state.config.character.age,p.age);assert.equal(loaded.app.state.age,p.age+1);
  assert.deepEqual(loaded.app.verify(loaded.snapshot()),loaded.app.state);
  const bad=copy(saved);bad.config.character.name='<img>';assert.throws(()=>a.verify(fitCurrentCheck(a,bad)));
  bad.config.character={...p,extra:1};assert.throws(()=>a.verify(fitCurrentCheck(a,bad)))
 }
 const refused=make({consent:false});assert(refused.app.Workbench.arrival('traveler/%C3'));
 assert(!refused.app.state&&!refused.app.Research.allowed);assert.equal(T.last(refused.storage),null);
 assert.equal(refused.app.Workbench.arrival('other'),false);
 console.log('PASS: four style/frame journeys, live cache keys, camera height, deep links, save/fork/restore, no implicit consent.')
}
function legacy(){
 // These short, original hy-1 fixtures were emitted by 0.8.0 before
 // character cards existed. Keep field order and both stored checks fixed.
 const cases=[
  [{...seedConfig,avatar:'yao'},'ac8a03b2','07ab34d3','沈遥'],
  [{...seedConfig},'2e3aff24','0cdc0b6e','本体'],
  [{...seedConfig,mode:'soul'},'a76f0c0e','9a33059c','本地']
 ];
 for(const [config,digest,check,name] of cases){
  const packet={version:'hy-1',name:'旧版',config,events:[],clock:9,camera:[0,13.5,-.13,-.065],goal:'grow',speed:1,digest,check};
  const original=copy(packet),e=make(),a=e.app;
  const state=a.verify(packet);assert.equal(a.fingerprint(state),digest);assert.equal(state.age,34);
  assert(!state.config.playerName&&!state.config.character);
  assert.equal(state.host,(config.mode==='body'?'本体':'本地')+' · 匠人 · 34 岁');
  a.openPacket(packet);assert.deepEqual(a.state,state);assert.deepEqual(e.snapshot().config,config);
  assert.equal(a.TravelerView.modern(),config.avatar==='yao');
  if(config.avatar==='yao'){
   assert.deepEqual(a.Workbench.finalize(config),config);
   runtimeKeys(e,null)
  }
  if(config.mode==='soul')a.apply('observe');
  e.button('journal');assert(e.content().includes(name+' · 匠人'));e.button('close');
  assert.deepEqual(a.verify(e.snapshot()),a.state);assert.deepEqual(original,packet)
 }
 console.log('PASS: fixed 0.8.0 modern (沈遥), period and spirit saves, names and deterministic replay.')
}
function storageUnavailable(){
 const denied=vm.createContext({get localStorage(){throw Error('local storage is blocked')}});
 const isolated=vm.runInContext(raw+';TravelerProfile',denied);
 assert.equal(isolated.save(card()),false);assert.equal(isolated.last(),null);
 const unusual=names.at(-1);assert.equal(T.cleanName(unusual),unusual);assert.equal(T.cleanName(unusual+'初'),unusual);
 assert(T.nameValid(T.cleanName(unusual)));
 console.log('PASS: denied storage getter and Unicode supplementary characters at the 14-character limit.')
}
async function run(){
 randomCards();validation();storageUnavailable();await editor();
 geometry();profilesAndController();editorHandshake();journey();legacy();assert.equal(attempts,0)
}
run().catch(error=>{console.error(error.stack?.slice(0,1400));process.exitCode=1})
 .finally(()=>{globalThis.fetch=previousFetch});
