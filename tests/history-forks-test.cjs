'use strict';
// Read-only, framework-free controller-independent reproduction of schedule,
// history forks and consequences. node tests/history-forks-test.cjs
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'../src/core');
const source=['math','history','counsel','court','chronicle','simulation','population','society'].map(n=>fs.readFileSync(path.join(root,n+'.js'),'utf8')).join('\n');
const {Sim,Chronicle:C,PalaceChronicle:P,ChronicleLives:lives,ChronicleRecords:records,makeWorldSociety:world}=Function(source+';return {Sim,Chronicle,PalaceChronicle,ChronicleLives,ChronicleRecords,makeWorldSociety}')();
const config={era:'tang',year:618,seed:618729,worldVersion:1,role:'ruler',environment:'都城',lat:34.26,lon:108.94,memory:true,system:'经世与礼仪'};
const test=(name,msg)=>console.log(name,JSON.stringify(msg));
const create=(extra)=>Sim.create({...config,...extra});
const row=(s,id)=>C.catalog(s.config).find(e=>e.id===id);
const to=(s,d)=>{assert(d>=s.day);if(d>s.day)Sim.advance(s,d-s.day);return s};
const when=(s,y,m=1)=>to(s,C.days(s.config,y)+(m-1)*30);
function act(s,id,arg=''){assert.equal(Sim.cost(s,id,arg),'',id+' '+arg);return Sim.act(s,id,arg)}
function seedCourt(choice='council',ally=true){
 const s=create(),e=row(s,P.id);to(s,e.day-30);
 for(const a of ['evidence',...(ally?['ally']:[]),'service',choice])act(s,'palace',a);
 assert(s.chronicle.court.plans.at(-1).accepted);
 to(s,e.day);assert(s.chronicle.court.result);
 return s
}

function incident(){
 const s=create(),e=row(s,P.id);act(s,'relief');to(s,e.day-2);
 assert(Sim.cost(s,'dispatch',e.id+'/relief'),'a two-day courier must arrive before the coup');
 assert(Sim.cost(s,'palace','refuge'),'a secret warning cannot arrive after the coup');
 const sh=create(),a=row(sh,'tang-628-drought');act(sh,'relief');to(sh,a.day+3);
 const before=structuredClone(sh.chronicle.outcomes.at(-1));
 act(sh,'dispatch',a.id+'/relief');
 assert(sh.chronicle.proposals.at(-1).accepted);
 assert(sh.chronicle.branches.at(-1).recovery);
 assert.deepEqual(sh.chronicle.outcomes.at(-1),before,'recovery cannot rewrite original damage');
 const t=create();act(t,'teach');to(t,90);
 assert(Sim.cost(t,'dispatch','tang-618-accession/school'));
 to(t,120);act(t,'dispatch','tang-618-accession/school');
 assert.equal(t.chronicle.proposals.at(-1).role,'皇帝');
 // A project does not protect an event or improve a harvest until it is complete.
 const io=create(),unbuilt=create();to(io,599);act(io,'irrigate');to(unbuilt,io.day);
 assert.deepEqual(io.chronicle.outcomes,unbuilt.chronicle.outcomes);
 assert(io.resilience>unbuilt.resilience);
 const crop=create();to(crop,359);act(crop,'farm');assert.equal(crop.surplus,0);
 to(crop,720);assert(crop.surplus>0);
 // Versionless journeys still replay their old action order.
 const legacy=create({worldVersion:undefined});to(legacy,359);act(legacy,'farm');
 assert(!legacy.chronicle);assert(legacy.surplus>0);
 test('pass','completed projects / pre- and post-event letters / legacy journey');
}
function court(){
 const original=create();to(original,row(original,P.id).day);
 for(const p of ['李建成','李元吉'])assert(C.profile(original,p).died);
 for(const [choice,ally,both] of [['council',true,true],['refuge',true,true],['refuge',false,false],['truce',true,true]]){
  const c=seedCourt(choice,ally),cut=c.day;
  assert.equal(c.chronicle.court.result.both,both);
  assert.equal(C.profile(c,'李元吉').died,!both);
  const p=C.profile(c,'李建成');
  assert(!p.died);assert(p.past.every(m=>C.lifeDay(c.config,m)<cut));
  assert(p.originalPast.some(m=>C.lifeDay(c.config,m)===cut));
  when(c,626,8);assert(!C.profile(c,'李世民').role.includes('皇帝'));
  when(c,649,6);assert(C.profile(c,'李建成').role.includes('皇帝'));
  assert(!C.profile(c,'李治').role.includes('皇帝'));
  when(c,651,1);
  const chosen=c.chronicle.branches.find(b=>b.id==='tang-651-granaries'&&b.royal);
  assert.equal(chosen?.lead,'李建成');
  assert(!C.activeCases(c).some(e=>e.id==='tang-651-granaries'&&C.scene(c.config,e)?.lead==='李治'&&!P.roleIn(c,e,C.scene(c.config,e))));
  to(c,36000);
  for(const p of ['李建成','李元吉','李世民','李渊'])assert(C.profile(c,p).died);
 }
 test('pass','four succession routes / original death / historic reference / no duplicate rulers');
}
function royalMemory(){
 const c=seedCourt();
 when(c,651,1);
 const mind=C.profile(c,'李建成').mind;
 for(const id of ['tang-643-succession','tang-651-granaries']){
  const decision=c.chronicle.branches.find(r=>r.royal&&r.id===id);
  assert.equal(decision?.lead,'李建成');
  assert(mind.log.some(r=>r.day===decision.day),'alternate sovereign missing personal memory of '+id)
 }
 test('pass','alternative sovereign remembers his own decisions');
}
function deterministic(){
 for(const era of new Set(records.map(e=>e.era))){
  const year={tang:618,qin:-220,han:184,shang:-1050,song:1120,ming:1368}[era];
  const a=create({era,year}),b=create({era,year});
  to(a,36000);while(b.day<36000)to(b,Math.min(36000,b.day+137));
  assert.deepEqual(a,b,'step determinism '+era);
  assert(a.chronicle.minds.length===0&&a.chronicle.branches.length===0&&a.chronicle.responses.length===0);
  for(const x of a.chronicle.outcomes)assert.equal(x.loss,x.damage,'untouched damage');
  for(const p of lives.filter(p=>p.era===era&&p.death!=null)){
   const date=C.deathDay(a.config,p);if(date<0||date>35999)continue;
   const v=create({era,year});to(v,Math.max(0,date-1));
   const q=C.profile(v,p.name);if(q)assert(!q.died);
   to(v,date);assert(C.profile(v,p.name).died)
  }
 }
 const branch=seedCourt('refuge');
 const copy=structuredClone(branch);to(branch,36000);while(copy.day<36000)to(copy,Math.min(36000,copy.day+137));
 assert.deepEqual(branch,copy);
 test('pass','unchanged track / six eras / jumps / death timing / changed track end state');
}

// Execute consecutive runs rather than keeping three million-person instances
// alive. Ignore real machine speed: the manual scheduler releases one job at a
// time, so the delayed run accumulates operations before catching up.
function exercise(extra,actions,mode){
 const s=create(extra),ops=[],folks=Array.from({length:89},()=>({})),queue=[];
 const paced=mode==='delayed';
 const w=world(s,folks,ops,()=>9,{paced,schedule:fn=>{queue.push(fn);return 0}});
 const flush=()=>{
  let n=0;while(queue.length){assert(++n<1000,'model failed to catch up');queue.shift()()}
  assert(w.info().ready);assert(!w.info().error)
 };
 if(mode!=='rebuild'){w.sync();flush()}
 for(let i=0;i<actions.length;i++){
  let [id,arg='']=actions[i];const start=s.day;
  if(id==='until'){id='wait';arg-=s.day;assert(arg>0);Sim.advance(s,arg)}
  else act(s,id,arg);
  ops.push([id,arg,start,[0,0],0,9]);
  if(mode==='immediate'){w.sync();flush()}
  if(paced){w.sync();if(i%4===1&&queue.length)queue.shift()()}
 }
 w.sync();flush();
 assert.equal(w.info().day,s.day);
 const regions=[0,1,78,99,100,801,999].map(w.region);
 const sample=[89,90,100,101,999,1000,123456,999999,...regions.map(r=>r.witnessId).filter(Number.isInteger)].map(w.person);
 const result={s,stats:w.stats(),regions,sample};w.dispose();
 return result
}
function sameDate(){
 const cases=[
  [{},[['observe'],['until',22],['deliver','school/100'],['deliver','relief/100'],
    ['until',597],['work'],['until',3000],['palace','evidence'],['palace','ally'],['palace','service'],
    ['palace','council'],['until',3027],['work'],['until',3088],['deliver','school/100'],['until',3663],
    ['dispatch','tang-628-drought/relief'],['until',4320]]],
  [{era:'qin',year:-220},[['until',3058],['deliver','relief/100'],['until',5547],['work']]],
 ];
 for(const [extra,actions] of cases){
  const regular=exercise(extra,actions,'immediate');
  const delayed=exercise(extra,actions,'delayed');
  const restored=exercise(extra,actions,'rebuild');
  assert.deepEqual(delayed,regular,'delayed job must match uninterrupted play');
  assert.deepEqual(restored,regular,'fresh load must match uninterrupted play');
  if(extra.era==='qin'){
   for(const d of [3060,5550])assert.equal(regular.s.chronicle.outcomes.filter(x=>x.day===d).length,2)
  }else{
   assert.equal(regular.regions[0].lastEvent,'fire');
   assert.equal(regular.s.chronicle.court.result.kind,'council')
  }
 }
 test('pass','immediate, delayed and rebuilt society agree on same-day incidents and actions');
}
function lastHarvest(){
 // At zero health from a completed project, the crop has already been
 // collected. Death during the project, by contrast, cancels the crop.
 const v=exercise({role:'wild',memory:false},[['until',159],['work'],['farm'],['farm']],'rebuild');
 assert(v.s.dead);assert.equal(v.s.deathDay,174);assert.equal(v.s.counts.farm,2);assert.equal(v.s.innovation,24);
 assert.equal(v.regions[0].lastEvent,'harvest');assert.equal(v.regions[0].lastDay,174,'completed final harvest missing from region');
 test('pass','harvest completed immediately before death reaches the society ledger');
}
const cases={incident,court,deterministic,sameDate,royalMemory,lastHarvest};
const failures=[];
for(const k of process.argv.slice(2).length?process.argv.slice(2):Object.keys(cases)){
 try{cases[k]()}catch(e){failures.push(k);console.error(k,e.stack)}
}
if(failures.length){console.error('failed: '+failures.join(', '));process.exitCode=1}
