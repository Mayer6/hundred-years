'use strict';
// An integration test from anonymous rows, through the actual server
// estimator, to the offline NPC decision. No request goes to a live Site.
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
const root=path.resolve(__dirname,'..'),read=id=>fs.readFileSync(path.join(root,id),'utf8');
const fit=Function(read('server/worker/index.js').split('export {recordValid')[0]+'\nreturn fit')();
const code=['core/math','core/simulation','core/traveler-profile','core/research','characters/neighborhood-conversation']
 .map(p=>read('src/'+p+'.js')).join('\n');
let trained=fit([]),calls=0;
const window={navigator:{onLine:true},fetch:async (url,init)=>{
 calls++;assert(url.endsWith('/v1/model'));assert.equal(init.method,'GET');assert(!init.body);
 return {ok:true,status:200,text:async()=>JSON.stringify(trained)}
}};
const store=new Map(),localStorage={getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)};
const {R,S,T,ask}=Function('window','localStorage','crypto','setTimeout','clearTimeout',code+
 '\nreturn {R:Research,S:Sim,T:TravelerProfile,ask:askResident}')(
 window,localStorage,{getRandomValues:t=>{t.fill(11);return t}},()=>0,()=>{});
const c={era:'tang',year:618,mode:'body',seed:4377,role:'artisan',environment:'都城',system:'翻译乡音'};
const s=S.create(c),f={id:'p1',kind:'农人',job:1,name:'李安和',traits:{age:37},seed:43,x:.1,z:1};
const baseline=JSON.stringify(s);
const query=(overrides={})=>ask({f,s,hour:10,rain:'sun',text:'我该干什么？',stops:[[0,2,'田垄']],...overrides}).line;
const row=(kind,a,b,c,d,e,n=40)=>({kind,a,b,c,d,e,n});
async function run(){
 R.approve();R.activate();await R.flush();assert.equal(calls,1);assert(!R.forecast(s));assert.match(query(),/试田/);
 const sc=S.score(s),difficulty=[.05,.25,.55,1.1].filter(n=>n<=sc.multiplier).length;
 const look=T.reference(182),v=T.group(look);
 trained=fit([
  row(1,3,2,0,18,5),row(1,3,2,0,10,1,11),row(0,3,1,0,0,1,120),
  row(2,3,difficulty,4,0,0),row(2,3,difficulty,8,0,3),row(2,3,difficulty,8,4,3,200),
  row(3,v[0],v[1],v[2],3,4),row(3,0,0,0,0,1,3)
 ]);
 await R.flush(true);assert.equal(calls,2);
 assert.equal(R.forecast(s).name,'植树护土');assert.equal(R.outcome(s,'plant').name,'技术提升');
 assert.equal(R.suggestion(s,1),'plant');assert.equal(R.suggestion(s,3),null);
 assert.equal(R.greeting(f,'sun',10,.08),'bow');assert.equal(R.greeting(f,'sun',10,.8),null);
 assert.equal(R.insight(s).band,'100 至不足 1000 分');
 assert.equal(R.insight({...s,day:36000}).band,'1000000 至不足 10000000 分');
 assert.match(R.appearance(look),/利落短发.*黛紫/);
 assert.equal(R.commonAward(s).name,'半城皆用');assert.equal(R.commonAward({...s,known:false}),null);
 trained=fit([row(2,3,difficulty,8,19,1,200)]);
 await R.flush(true);
 assert(!R.insight(s));assert(!R.commonAward(s),'No future succession spoilers');
 assert.equal(R.commonAward({...s,day:36000}).name,'天子门生');
 trained=fit([row(1,3,2,0,18,5),row(1,3,2,0,10,1,11),row(0,3,1,0,0,1,120)]);
 await R.flush(true);
 assert.match(query(),/栽几棵树/);assert.match(query({s:{...s,health:1}}),/休养/);
 assert.match(query({s:{...s,food:1}}),/口粮/);assert.match(query({rain:'rain'}),/屋檐/);
 assert.match(query({hour:23}),/歇一歇/);
 assert.doesNotMatch(query({s:{...s,known:false}}),/栽几棵树/);
 assert.equal(R.suggestion({...s,coins:0},1),null);
 assert.equal(JSON.stringify(s),baseline);assert.deepEqual(R.review(),[]);
 for(const malformed of [{...trained,minimum:2},{...trained,heads:[[],[],[],[[0,1,0,'unsafe',70]]]},
  {...trained,heads:[[],[[0,0,5,20,101]],[],[]]},{...trained,heads:[[],[],[],Array(513).fill([0,1,0,2,75])]}]){
  assert.equal(R.parseModel(malformed),null)
 }
 R.withdraw();assert(!R.forecast(s));assert.match(query(),/试田/);
 console.log('PASS server fit → local recommendation, real NPC dialogue, emergency priority, no automatic action, private appearance and score phases.')
}
run().catch(e=>{console.error(e);process.exitCode=1})
