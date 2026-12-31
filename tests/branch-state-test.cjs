'use strict';
// Node-only, in-memory checkpoint regressions. Run with node tests/branch-state-test.cjs.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..');
const code=fs.readFileSync(path.join(root,'src/core/resident-data.js'),'utf8')+'\n'+
 fs.readFileSync(path.join(root,'src/core/branch-state.js'),'utf8');
const {createStreetHistory,validStreetHistory,streetBudget}=Function(code+
 '\nreturn {createStreetHistory,validStreetHistory,streetBudget}')();
const {localRun}=require(path.join(root,'tests/social-integration.cjs'));
const copy=v=>v===undefined?undefined:JSON.parse(JSON.stringify(v));
const bytes=v=>v===undefined?0:Buffer.byteLength(JSON.stringify(v),'utf8');
const event=(i,day=i)=>['observe','',day,[0,13.5],0,9];
const strip=scene=>Object.fromEntries(['residents','lost','pursuit'].flatMap(k=>{
  const v=scene[k]?.save?.()??(typeof scene[k]?.save!=='function'?scene[k]:undefined);
  return v===undefined?[]:[[k,copy(v)]]
}));
function actual(){
 const {app,button,press,snapshot}=localRun();
 const env=app.state.config.environment,run=createStreetHistory(undefined,app.ops,env);
 assert.equal(run.save(),undefined);
 assert.deepEqual(run.fork(0),{});
 const capture=()=>run.capture(app.ops.length,app.state.day,app.level);
 const actions=[];
 const action=(id,arg='')=>{
  const before=strip(app.level),i=app.ops.length;
  assert(capture());actions.push(before);
  app.apply(id,arg);
  const fork=run.fork(i);delete fork.street;assert.deepEqual(fork,before);
  assert(validStreetHistory(run.save(),app.ops,env));
  assert.deepEqual(app.verify(snapshot()),app.state)
 };
 button('signal:greet:p0');action('observe');
 app.frame(2);action('talk','p0');button('signal:follow:p0');action('learn','p0');
 button('signal:follow:p0');app.go(.63,10.6,.28);app.frame(2);
 button('pouch:take');assert.equal(app.level.lost.status().phase,'carried');
 action('work');
 button('pouch:return');assert.equal(app.level.lost.status().phase,'returned');
 action('farm');
 app.go(.15,-6.4,.18);button('chase:start');app.frame();
 assert.equal(app.level.pursuit.status().phase,'running');
 action('observe');press('KeyR');app.frame(150);
 assert.equal(app.level.pursuit.status().phase,'caught');action('work');
 const json=copy(run.save()),restored=createStreetHistory(json,app.ops,env);
 for(let i=0;i<app.ops.length;i++){
  const fork=restored.fork(i),earlier=app.ops.slice(0,i);
  assert(validStreetHistory(fork.street,earlier,env));assert(!fork.street||fork.street.points.every(p=>p[0]<i));
  const state={...fork};delete state.street;
  assert.deepEqual(state,actions[i],'Original pre-action snapshot '+i);
  const branch=createStreetHistory(fork.street,earlier,env);
  assert(branch.capture(i,app.ops[i][2],state));
  assert(validStreetHistory(branch.save(),app.ops.slice(0,i+1),env));
  assert.deepEqual(restored.save(),json,'Fork mutated its parent')
 }
 assert.equal(restored.fork(2).residents.people.find(r=>r[0]==='p0')[8],1);
 assert.equal(restored.fork(3).lost.phase,'carried');
 assert.equal(restored.fork(4).lost.phase,'returned');
 assert.equal(restored.fork(4).pursuit,undefined);
 assert.equal(restored.fork(5).pursuit.phase,'running');assert.equal(restored.fork(6).pursuit.phase,'caught');
 const impact=restored.fork(6);impact.residents.people[0][1]=44444;impact.pursuit.guards.length=0;
 json.points[0][3].length=0;
 assert.deepEqual(restored.fork(6).pursuit,actions[6].pursuit);assert.equal(restored.fork(0).residents.people.length,89);
 console.log('Real timeline',run.stats());return {run,app,actions}
}
function merged(){
 const {app,press}=localRun(),env=app.state.config.environment;
 const h=createStreetHistory(undefined,[],env);const old=strip(app.level);
 h.capture(0,0,app.level);app.apply('wait',1,true);
 const loaded=createStreetHistory(copy(h.save()),app.ops,env);
 for(let i=1;i<40;i++){
  if(i===6)press('KeyR');
  assert.equal(loaded.capture(app.ops.length,app.state.day,app.level,true),false);
  app.apply('wait',1,true)
 }
 assert.equal(app.ops.length,1);assert.equal(app.ops[0][1],40);
 assert.deepEqual(loaded.fork(0),old);assert.equal(loaded.stats().count,1);
 assert(validStreetHistory(loaded.save(),app.ops,env));
 assert(loaded.capture(1,app.state.day,app.level));
 app.apply('wait',3,false);assert.equal(app.ops.length,2);
 const sub=loaded.fork(1).street;assert(validStreetHistory(sub,app.ops.slice(0,1),env));
}
function older(example){
 const {app,actions}=example;
 const env='都城',h=createStreetHistory(undefined,[],env),events=[];
 const first=copy(actions[0]),scene=copy(actions[6]);
 h.capture(0,0,first);events.push(event(0,0));
 const before=performance.now();
 for(let i=1;i<=1800;i++){
  const day=100+i,person=scene.residents.people[0];
  person[4]=1+i%18;person[5]=day;person[6]=i%45;
  for(const f of scene.residents.people){f[1]+=i%2?1:-1;f[9]=i%6283}
  h.capture(i,day,scene);events.push(event(i,day))
 }
 const elapsed=performance.now()-before;
 const packet=h.save(),stats=h.stats();
 assert(stats.full===25&&stats.archived<=16);
 assert.equal(packet.points[0][0],0);assert.equal(packet.points.at(-1)[0],1800);
 assert(bytes(packet)<=131072);assert(validStreetHistory(packet,events,env));
 assert.deepEqual(h.fork(0),first);
 assert.equal(h.fork(2).lost,undefined,'An early branch inherited a later event');
 const old=h.fork(1773);
 assert.equal(old.lost?.phase,'returned');assert.equal(old.pursuit?.phase,'caught');
 assert(!old.residents.alarm&&!old.residents.people.some(row=>row[8]||row[10]||row[11]));
 const recent=h.fork(1793);
 assert.equal(recent.residents.people[0][5],1893);
 const narrowed=h.save(7600);
 assert(bytes(narrowed)<=7600);assert(validStreetHistory(narrowed,events,env));
 assert.equal(narrowed.points.at(-1)[0],1800);assert.equal(h.save(30),undefined);
 assert.equal(h.save(1),undefined);assert.equal(h.save(-1),undefined);
 const storageBefore=bytes(packet);
 for(let i=0;i<20;i++)h.save();
 assert.equal(bytes(h.save()),storageBefore);
 const legacy=createStreetHistory(undefined,events,env);
 assert.deepEqual(legacy.fork(1700),{});assert.equal(legacy.save(),undefined);
 legacy.capture(events.length,2000,app.level);events.push(event(1801,2000));
 assert.deepEqual(legacy.fork(0),{});assert(validStreetHistory(legacy.save(),events,env));
 assert.throws(()=>legacy.fork(-1));
 console.log('Bounded series',stats,{saved:storageBefore,msPerCapture:+(elapsed/1800).toFixed(3)})
}
function pressure(example){
 const scene=copy(example.actions[6]),events=[],h=createStreetHistory();
 // Simulate a whole town whose citizens all carry a memory and have seen
 // the same disturbance. Bound the output even under that unusual load.
 for(const row of scene.residents.people){
  row[1]=-62001;row[2]=62112;row[3]=-2987;row[4]=11;row[5]=32123;
  row[6]=-67;row[7]=31941;row[8]=0;row[9]=6102;row[10]=3;row[11]=567
 }
 scene.residents.alarm=[1400,-2700,3,410];
 for(let i=0;i<175;i++){
  scene.residents.people[0][5]=32124+i;
  h.capture(i,33100,scene);events.push(event(i,33100))
 }
 const saved=h.save();
 assert(bytes(saved)<=131072);assert(validStreetHistory(saved,events,'都城'));
 assert.equal(saved.points[0][0],0);assert.equal(saved.points.at(-1)[0],174);
 assert(saved.points.length<41);assert(saved.points.length>=22);
 const resumed=createStreetHistory(copy(saved),events,'都城');
 assert.deepEqual(resumed.fork(174).residents,scene.residents);
 const unchanged=resumed.save();
 assert.throws(()=>resumed.capture(174,33000,scene));
 assert.deepEqual(resumed.save(),unchanged,'Rejected capture discarded good history');
 const prefix=resumed.fork(160);assert(validStreetHistory(prefix.street,events.slice(0,160),'都城'));
 const reduced=createStreetHistory(prefix.street,events.slice(0,160),'都城');
 assert.equal(reduced.capture(160,33100,scene),true);
 assert(validStreetHistory(reduced.save(),events.slice(0,161),'都城'));
 console.log('All residents remembered',saved.points.length,'snapshots,',bytes(saved),'bytes')
}
function deduplicate(){
 const {app}=localRun(),h=createStreetHistory(),entries=[];
 for(let i=0;i<90;i++){
  app.frame();h.capture(i,0,app.level);entries.push(event(i,0))
 }
 const snap=h.save();assert(validStreetHistory(snap,entries,'都城'));
 assert(h.stats().archived<5,'Body animation should not create archived memories');
 const first=h.fork(0);assert(first.residents);assert.equal(first.street,undefined);
 const lossy=h.fork(8);assert(!lossy.residents.alarm);assert.equal(lossy.pursuit,undefined);
 const old=createStreetHistory(undefined,entries,'都城');
 for(let i=90;i<185;i++){
  old.capture(i,0,app.level);entries.push(event(i,0));
  if(i%14===0)assert(validStreetHistory(old.save(),entries,'都城'))
 }
 assert.deepEqual(old.fork(0),{});assert.deepEqual(old.fork(89),{});
 const afterReload=createStreetHistory(old.save(),entries,'都城');
 assert.deepEqual(afterReload.fork(0),{})
}
function invalid(example){
 const {run,app}=example,env='都城';const packet=run.save(),events=app.ops;
 const changes=[
  p=>p.v=0,p=>p.arbitrary='unexpected',p=>p.points=[...p.points,...p.points],
  p=>p.points[0][0]=-1,p=>p.points[2][1]++,p=>p.points[1][2]=2,p=>p.points[2][0]=1,
  p=>p.points[1][3][0][0]=25,p=>p.points[1][3][0][1]='text',p=>p.points[3][3][0][6]=30000,
  p=>p.points[0][3].push(copy(p.points[0][3][0])),p=>p.points[0][4]=[0,0,2,3],
  p=>p.points[3][5].seen=['p25'],p=>p.points[3][5].day=36000,p=>p.points[3][5].description='later',
  p=>p.points[5][6].owner='p10',p=>p.points[5][6].runner='p12',
  p=>p.points[5][6].point=[null,0],p=>p.points[5][6].guards=['p0'],
  p=>{const r=p.points[5][3].find(r=>r[0]===10);if(r.length===5)r.push(0,-1,0,-1,1,0,0);else r[9]=1},
  p=>p.points[5][3]=p.points[5][3].filter(r=>r[0]!==10),
  p=>p.points[5][6].witnesses=['p26'],p=>p.points[5][6].reason='bad',
  p=>p.points[1][3][2]=['1',0,1,2,0],p=>p.points[2][5]=false
 ];
 for(const [i,change] of changes.entries()){
  const bad=copy(packet);change(bad);
  assert(!validStreetHistory(bad,events,env),'Accepted corruption '+i);
  assert.throws(()=>createStreetHistory(bad,events,env))
 }
 assert(!validStreetHistory(packet,events,'山林'));assert(!validStreetHistory(packet,events.slice(0,-1),env));
 assert(validStreetHistory(undefined,events,env));assert(!validStreetHistory(null,events,env));
 console.log('Rejected malformed histories',changes.length)
}
function capacity(example){
 const {run,app}=example;
 const sample=copy(app.packet());delete sample.street;delete sample.check;
 const budget=streetBudget(sample);assert.equal(budget,131072);
 const big={...sample,padding:'x'.repeat(3985000)};
 const small=run.save(streetBudget(big));if(small)big.street=small;
 big.check='12345678';
 assert(bytes(big)<=4000000);
 assert.equal(streetBudget({padding:'字'.repeat(1400000)}),0);
 const ranked=Array.from({length:40},()=>{const p={...sample};delete p.street;return p});
 assert(ranked.every(p=>!p.street));
 console.log('Maximum import',bytes(big),'bytes')
}
const example=actual();merged();older(example);invalid(example);capacity(example);deduplicate();pressure(example);
console.log('PASS: economic action boundaries, compressed memories, automatic waits, old journeys, branch isolation, capacity and role checks.');
