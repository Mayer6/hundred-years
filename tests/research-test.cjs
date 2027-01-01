'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {make}=require('./social-integration.cjs');
const consent='hundred-years/research/consent-v1',queue='hundred-years/research/counts-v1';
const source=['core/traveler-profile','core/research'].map(v=>fs.readFileSync(path.resolve(__dirname,'../src',v+'.js'),'utf8')).join('\n');
const origin='https://hundred-years-research.grittychart3.chatgpt.site';
const token='5b'.repeat(16);
const sim={END:36000,score:()=>({total:225,multiplier:.53}),actions:{farm:{name:'开试田'}}};
function environment(transport,storage=new Map(),blocked=false){
 const localStorage={getItem:k=>storage.get(k)||null,setItem(k,v){if(blocked)throw Error();storage.set(k,v)},removeItem:k=>storage.delete(k)};
 const window={fetch:transport,navigator:{onLine:true}};
 const {Research:R,TravelerProfile:T}=Function('window','localStorage','Sim','setTimeout','clearTimeout',
  source+'\nreturn {Research,TravelerProfile}')(window,localStorage,sim,()=>0,()=>{});
 return {R,T,window,storage}
}
const sample={v:1,algorithm:'categorical-v1',minimum:24,heads:[[[4,0,0,1,80]],[[3,0,0,10,70]],[],[]]};
const state=()=>({config:{era:'tang',seed:123456789,place:'private place',system:'private text'},role:'poor',day:1,achievements:[],
 food:4,health:72,trust:17,power:8,coins:2,tech:7,log:[{text:'private words'}]});
function collect(R,T){
 const s=state();
 R.npc(s,{job:4,name:'a private citizen',x:0,z:5,pose:'bow'},'greet','sun',14);
 const p={...T.reference(1234),name:'自定义姓名'};R.shape(p);
 R.shape({...p,image:'photo://private'});R.shape({positions:new Float32Array(256)});
 const before=R.before(s);s.achievements.push('一粒新种','此项绝不发送');s.food-=1;
 R.play(s,'farm',before);
 R.play(s,'private text',R.before(s));R.npc(s,{job:3},'message:private','fog',23)
}
const response=(o,status=200)=>({ok:status===200,status,text:async()=>JSON.stringify(o)});
async function suite(){
 for(const hash of ['','#traveler','#portrait','#world','#million','#night','#pouch','#market']){
  const e=make({hash,consent:false});
  if(!hash)e.button('enter');
  assert.equal(e.app.modal,'study');assert(!e.app.state);
  assert.match(e.content(),/不同意/);assert(!e.saved.has(queue));
  e.button('decline');assert(!e.app.state);assert(!e.saved.has(queue));
  assert(!e.app.Research.allowed);e.button('live:traveler');e.button('participate');
  assert(e.app.state&&e.app.demo);assert.equal(e.app.Research.active,false);
  e.app.apply('observe');assert.equal(e.app.Research.review().length,0);
  e.button('study');e.button('withdraw');e.button('withdrawNow');
  assert(!e.app.state);assert(!e.saved.has(queue)&&!e.saved.has(consent));
  e.button('tour:0');assert.equal(e.app.modal,'study');e.press('Escape');
  assert(!e.app.state&&!e.app.Research.allowed)
 }
 const demo=make({consent:false});demo.button('enter');demo.button('participate');
 const saved=demo.snapshot();demo.app.apply('observe');demo.saved.delete(consent);demo.saved.delete(queue);demo.handlers.storage({key:consent,newValue:null});
 assert(!demo.app.state&&!demo.saved.has(consent)&&!demo.saved.has(queue));
 assert(demo.app.read('auto'));demo.app.openPacket(saved);assert(!demo.app.state);assert.equal(demo.app.modal,'study');
 demo.button('participate');assert.deepEqual(demo.snapshot().config,saved.config);
 const paused=make();paused.app.start();paused.app.visible(false);
 paused.saved.delete(consent);paused.app.visible(true);
 assert(!paused.app.state&&!paused.app.Research.active&&!paused.saved.has(queue));
 const secret=make();secret.app.start();
 secret.app.state.role='official';secret.app.state.power=57;secret.app.apply('wait',1);
 assert(!secret.app.state.known);
 const secretRows=secret.app.Research.review();assert.equal(secretRows[0].values[2],6);
 assert.doesNotMatch(JSON.stringify(secretRows),/地方官|权力较高/);
 const calls=[];
 let fail=true;
 const transport=async(url,options)=>{
  assert(url.startsWith(origin+'/v1/'));assert.equal(options.credentials,'omit');assert.equal(options.referrerPolicy,'no-referrer');assert.equal(options.redirect,'error');
  const what=url.split('/').at(-1);const b=options.body?JSON.parse(options.body):null;calls.push([what,b]);
  assert(!/private|姓名|123456789|photo|自定义|此项绝不发送/.test(options.body||''));
  if(what==='permit'){assert.deepEqual(b,{v:1,consent:1});return response({v:1,token})}
  if(what==='model')return response(sample);
  if(what==='submit'){
   assert.deepEqual(Object.keys(b).sort(),['consent','rows','token','v']);
   assert.deepEqual(b.rows.map(row=>row[0]),[0,1,2,2,3]);
   assert(b.rows.every(r=>r.length===7&&r.every(Number.isSafeInteger)));assert.equal(b.token,token);
   if(fail){fail=false;throw Error('response lost')}
   return response({v:1,accepted:true,duplicate:true})
  }
  throw Error('unknown path')
 };
 const e=environment(transport);collect(e.R,e.T);await e.R.flush();assert(!calls.length&&!e.storage.has(queue));
 e.R.approve();await e.R.flush();assert(!calls.length);
 e.R.activate();e.window.navigator.onLine=false;collect(e.R,e.T);await e.R.flush();
 assert.equal(calls.length,0);assert.equal(e.R.status().waiting,5);
 const beforeRead=e.R.review();assert.equal(beforeRead.length,5);
 assert.equal(beforeRead.filter(r=>r.kind===2&&r.values[4]===0).length,1);
 assert.doesNotMatch(JSON.stringify(beforeRead),/private|姓名|123456789|photo|自定义|此项绝不发送/);
 beforeRead[0].values[1]=99;assert(e.R.review()[0].values[1]<8);
 e.window.navigator.onLine=true;await e.R.flush();assert.equal(calls.length,2);
 const retry=environment(transport,e.storage);
 assert(!retry.R.active);await retry.R.flush();assert.equal(calls.length,2);
 retry.R.activate();await retry.R.flush();assert.equal(retry.R.status().waiting,0);assert(!e.storage.has(queue));
 assert.deepEqual(calls.map(v=>v[0]),['permit','submit','submit','model']);assert.deepEqual(calls[1][1],calls[2][1]);
 assert.deepEqual(retry.R.forecast(state()),{name:'开试田',confidence:70});assert.deepEqual(retry.R.expect({job:4},'greet','sun',9),{name:'还礼',confidence:80});
 retry.R.withdraw();assert(!retry.R.forecast(state()));assert(!e.storage.has(consent));
 const f=environment(transport,new Map(),true);f.R.approve();f.R.activate();collect(f.R,f.T);
 assert(!f.R.status().stored&&f.R.status().waiting===5);await f.R.flush();assert(!f.R.status().waiting);
 let finish;
 const stuck=environment((url,o)=>new Promise(resolve=>{finish=()=>{assert(o.signal.aborted);resolve(response({v:1,token}))}}));
 stuck.R.approve();stuck.R.activate();collect(stuck.R,stuck.T);
 const waiting=stuck.R.flush();await Promise.resolve();stuck.R.withdraw();finish();await waiting;
 assert(!stuck.storage.has(queue)&&!stuck.storage.has(consent));assert.equal(stuck.R.status().waiting,0);
 const q=environment(()=>{throw Error('request should not complete')});
 q.R.approve();q.R.activate();
 for(let i=0;i<600;i++)q.R.npc(state(),{job:i%13,pose:'wave'},['talk','trade','help','farm','learn'][Math.floor(i/13)%5],['sun','rain','fog','snow'][Math.floor(i/65)%4],i%24);
 assert.equal(q.R.status().waiting,192);assert(!q.R.valid([2,1,2,5,2,1,5]));assert(!q.R.valid([1,2,1,2,'text',1,1]));
 assert.equal(q.R.parseModel({...sample,heads:[[],[],[[0,0,0,-1,90]],[]]}),null);
 console.log('PASS consent on direct, demo and saved starts, withdrawal, 4 bounded categories, offline retry, no private fields, anonymous inferences.')
}
suite().catch(e=>{console.error(e);process.exitCode=1});
