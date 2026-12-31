'use strict';
// Interactive crowd regressions, using the actual street, NPC paths, wagon
// and lost-property system. The shared test fixture does no WebGL work.
const assert=require('node:assert/strict');
const {setup}=require('./traffic-test.cjs');
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z),face=(a,b)=>Math.atan2(b.x-a.x,b.z-a.z);
const opposite=(a,b)=>Math.cos(a.rot-face(a,b))>.999;
const alarmIntents=['flee','fear','witness','respond','guard','dodge'];
function settlement(){
  const {cam,level,step,s}=setup(42),ai=level.residents,worker=level.folks.find(f=>f.id==='p0');
  const before=JSON.stringify(s);
  step();
  ai.signal('shout',cam);
  for(let i=0;i<28;i++)step();
  ai.signal('shout',cam);
  step();
  assert.equal(ai.stats().alert,2);
  assert(['flee','fear'].includes(worker.intent));
  assert(distance(worker,cam)<4.6);
  const response=ai.signal('apologize',cam,worker);
  assert.match(response,/下次/);
  const immediate=ai.describe(worker);
  assert.equal(immediate.mood,'平静');assert.equal(immediate.activity,'接受赔礼');
  assert.equal(immediate.alert,0);assert.equal(worker.pose,'bow');
  assert(!worker.walking);assert(!immediate.line.includes('让一让'));
  assert.equal(ai.stats().alert,0);assert.equal(ai.stats().responding,0);
  for(const f of level.folks){
    assert(!alarmIntents.includes(f.intent),'Stale response after apology '+f.id);
    assert(!['惊慌','受惊','警戒'].includes(f.mood),'Stale mood '+f.id)
  }
  for(let i=0;i<18;i++){step();assert.equal(worker.pose,'bow')}
  for(let i=0;i<125;i++){
    step();const msg=ai.poll();assert(!['bump','panic','witness','dodge'].includes(msg?.type))
  }
  assert(!alarmIntents.includes(worker.intent));assert.notEqual(worker.activity,'接受赔礼');
  assert.equal(JSON.stringify(s),before)
}
function pairJourney(seed){
  const {cam,level,s,cars,step,report}=setup(seed),ai=level.residents;
  const byId=new Map(level.folks.map(f=>[f.id,f]));
  const start=JSON.stringify(s),known=new Set(),sounds=[];
  let meetings=0,exchanges=0,sideBySide=0,closedDistance=0,peak=0;
  const starts=new Map(),speakers=new Map(),greeted=new Set();
  for(let n=0;n<2360;n++){
    step(9);const snapshot=ai.stats(),voice=ai.poll();
    if(voice?.type==='chat')sounds.push({at:n,speaker:voice.id});
    peak=Math.max(peak,snapshot.pairs);
    assert(snapshot.pairs<=9,'Unbounded gatherings');
    const checked=new Set();
    for(const f of level.folks){
      if(!f.partnerId){
        assert(!f.social&&!f.exchange);continue
      }
      if(checked.has(f.id))continue;
      const g=byId.get(f.partnerId);assert(g);
      assert.equal(g.partnerId,f.id);assert.equal(g.exchange,f.exchange);assert.equal(g.social,f.social);
      assert.equal(ai.describe(f).partner,g.name);
      checked.add(f.id);checked.add(g.id);known.add(f.id);known.add(g.id);
      const d=distance(f,g),id=f.id+'/'+g.id;
      if(f.exchange==='approach'){
        if(!starts.has(id))starts.set(id,d);
      }else if(f.exchange==='converse'){
        assert(!f.walking&&!g.walking);assert(d<2.23);
        assert(level.canSee(f,g)&&level.canSee(g,f),'Talking through wall');
        assert(opposite(f,g)&&opposite(g,f),'One resident faced away from the other');
        if(starts.has(id)&&starts.get(id)-d>.36){closedDistance++;starts.delete(id)}
        if(f.social==='trade'){
          assert(f.job===0||g.job===0);
          if(f.pose==='give'&&g.pose==='bow'||g.pose==='give'&&f.pose==='bow')exchanges++
        }
        if(f.social==='greeting'&&(f.pose==='wave'||g.pose==='wave'))greeted.add(id);
        if(f.line||g.line){
          const actor=f.line?f:g;
          if(speakers.has(id)&&speakers.get(id)!==actor.id)meetings++;
          speakers.set(id,actor.id)
        }
      }else{
        assert.equal(f.exchange,'walking');assert.equal(f.social,'company');
        if(f.walking&&g.walking&&d<2.2&&Math.cos(f.rot-g.rot)>.8)sideBySide++
      }
    }
    assert.equal(checked.size,snapshot.pairs*2,'One partner disconnected');
  }
  const stats=ai.stats();
  assert(stats.trades>=2&&stats.greetings>=4&&stats.companions>=1);
  assert(stats.pairCompleted>20&&known.size>23);
  assert(closedDistance>=1&&meetings>=3&&exchanges>15&&sideBySide>15&&greeted.size>1);
  assert(sounds.length>0&&sounds.length<=16,'Conversation noise too frequent');
  for(let i=2;i<sounds.length;i++)assert(sounds[i].at-sounds[i-2].at>213);
  assert.equal(report().overlaps,0);assert(cars.stats().arrivals>0);
  assert.equal(JSON.stringify(s),start);
  // The room is not a time machine: an interrupted conversation cannot
  // reappear on the other side of a long night or a distant map transfer.
  step(23);assert.equal(ai.stats().pairs,0);
  for(let i=0;i<200;i++)step(23);assert.equal(ai.stats().pairs,0);
  Object.assign(cam,{x:1280,z:520});step(9);assert.equal(ai.stats().pairs,0);
  console.log({seed,peak,participants:known.size,trade:stats.trades,hello:stats.greetings,
    company:stats.companions,meetings,closedDistance,sideBySide,completed:stats.pairCompleted,heard:sounds.length})
}
function interrupt(){
  const {level,cam,step}=setup(91),ai=level.residents;
  let subject,partner;
  for(let i=0;i<290&&!subject;i++){
    step();
    subject=level.folks.find(f=>f.exchange==='converse'&&f.job!==3);
    if(subject)partner=level.folks.find(f=>f.id===subject.partnerId)
  }
  assert(subject&&partner);
  Object.assign(cam,{x:partner.x,z:partner.z});
  assert(ai.signal('greet',cam,subject));
  assert.equal(subject.partnerId,'');assert.equal(partner.partnerId,'');
  assert.equal(subject.pose,'wave');assert.equal(subject.activity,'与你交谈');
  assert(ai.stats().pairInterrupted>=1);
  for(let i=0;i<14;i++)step();
  assert.equal(subject.pose,'wave');
  for(let i=0;i<120;i++)step(9,1);
  assert.equal(ai.stats().pairs,0,'Heavy rain should interrupt a street gathering')
}
settlement();pairJourney(42);pairJourney(618729);interrupt();
console.log('PASS: prompt de-escalation, reciprocal encounters, conversations, deliveries, walking together, interruptions and carriage right of way.');
