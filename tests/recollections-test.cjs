'use strict';
// Standalone, deterministic checks. No graphics, browser, package or speech.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'../src');
const read=k=>fs.readFileSync(path.join(root,k+'.js'),'utf8');
const moduleSource=read('characters/recollections');
const {makeRecollections,validRecollections,residentProfile,residentFounderName,Sim}=Function(
 ['core/math','core/simulation','core/resident-data','characters/traits','characters/generations'].map(read).join('\n')+
 '\n'+moduleSource+';return {makeRecollections,validRecollections,residentProfile,residentFounderName,Sim}')();
const clone=x=>x===undefined?undefined:JSON.parse(JSON.stringify(x));
const seed=618729;
function town(environment='都城',day=0){
 const s=Sim.create({era:'tang',seed,year:618,role:'artisan',environment,place:'地名保密',system:'设定保密'});
 s.day=day;
 const registry=new Set(),folks=[];
 for(let i=0;i<=89;i++){
  if(i===25||environment==='乡村'&&i>48||environment==='山林'&&![0,28,29,30].includes(i))continue;
  const founderName=residentFounderName(i,seed,registry);
  folks.push({id:'p'+i,x:0,z:0,founderName,...residentProfile(i,seed,'tang',day,founderName)})
 }
 const by=i=>folks.find(f=>f.id==='p'+i);
 const store=makeRecollections({s,folks});
 function pair(i,j,kind='greeting'){
  const a=by(i),b=by(j);a.partnerId=b.id;b.partnerId=a.id;
  a.exchange=b.exchange='converse';a.social=b.social=kind;
  a.x=1.05;b.x=2.18;a.z=b.z=3.54;
  return [a,b]
 }
 const share=(i,j,kind)=>store.share(...pair(i,j,kind));
 const verify=data=>validRecollections(data,s.day,environment,seed);
 const record=(i,...args)=>store.record(by(i),...args);
 function advance(delta){
  s.day+=delta;const changes=[];
  for(const f of folks){
   const p=residentProfile(f.id,seed,'tang',s.day,f.founderName);
   if(p.generation!==f.generation)changes.push(f.id);
   Object.assign(f,p)
  }
  store.populationChanged(changes)
 }
 return {store,by,share,pair,verify,record,s,folks,advance}
}
function propagation(){
 const {store,s,by,record,pair,share,verify,advance}=town();
 const old=clone(s);
 assert.equal(store.save(),undefined);assert(store.restore(undefined));
 assert(record(5,20,18));assert.equal(record(5,20,18),false);
 assert(record(5,1,1));assert(record(5,2));assert(record(5,14));
 assert.deepEqual(store.describe(by(5)).map(x=>x.code),[14,2,1,20]);
 assert(!store.share(by(5),by(4)),'Unpaired strangers traded stories');
 assert(!share(5,4,'trade'),'A transaction leaked');
 const [a,b]=pair(5,4);a.x=24;
 assert(!store.share(a,b),'Remote sharing');
 pair(5,4);assert(store.share(a,b));assert(!store.share(b,a));
 const first=store.describe(b);
 assert.equal(first.length,1);assert.equal(first[0].hops,1);
 assert.equal(first[0].type,'heard');assert.equal(first[0].source,by(5).name);
 assert.equal(first[0].origin,by(5).name);assert.match(first[0].line,/听.+说/);
 assert(share(4,2,'company'));assert(!share(2,3));
 const second=store.describe('p2')[0];
 assert.equal(second.hops,2);assert.equal(second.origin,by(5).name);assert.equal(second.source,b.name);
 assert(second.strength<first[0].strength);assert(first[0].strength<store.describe('p5').at(-1).strength);
 assert(!share(2,5),'Round trip to the original witness');
 assert(!record(1,20,5),'Only the actual pouch owner can remember this');
 assert(!record(2,33,2),'Only a guard can remember being alerted');
 assert(!record(2,7,3),'Anonymous second-hand rumors cannot be first-hand');
 assert(!record(2,3));assert(!record(2,13));
 assert.deepEqual(s,old,'Economic state changed');
 const data=clone(store.save());assert(verify(data));
 assert(!/地名|保密|货囊|p[0-9]/.test(JSON.stringify(data)));
 const received=town();
 assert(received.store.restore(data));
 assert.deepEqual(received.store.describe('p2'),store.describe('p2'));
 data.people[0].length=1;assert.deepEqual(received.store.describe('p2'),store.describe('p2'));
 const held=store.describe('p2');held[0].line='伪造';assert.notEqual(store.describe('p2')[0].line,'伪造');
 advance(1);assert.equal(store.describe('p2')[0].time,'昨日');
 advance(17);assert.equal(store.describe('p2').length,0);assert.equal(store.describe('p4').length,1);
 advance(30);assert.equal(store.describe('p4').length,0);
 assert(store.describe('p5').some(e=>e.code===20));
 advance(672);assert(!store.describe('p5').length);
 console.log('PASS: two-hop source chain, no backflow or remote sharing, age decay, safe labels and unchanged economy')
}
function provenance(){
 const {store,record,share,by,verify,pair,advance}=town();
 assert(record(2,6,-5));assert(share(2,4));assert(share(4,3));
 const saved=store.save();assert(verify(saved));
 const again=town();assert(again.store.restore(clone(saved)));
 assert(again.record(2,16,5));assert(!again.share(2,4),'Reload bypassed daily sharing limit');
 const a=store.describe('p2')[0];assert.equal(a.type,'witness');assert(a.tone<0);
 const n=store.describe('p4')[0];assert.equal(n.type,'heard');
 const corruptions=[
  d=>d.v=2,d=>d.raw='设定保密',d=>d.people.push(d.people[0]),d=>d.people.reverse(),
  d=>d.people[0][0]=25,d=>d.people[0][0]='p0',d=>d.people[0][1][0]=13,
  d=>d.people[0][1][0]=99,d=>d.people[0][1][1]=1,d=>d.people[0][1][1]=null,
  d=>d.people.find(r=>r[0]===3)[1][2]=1,d=>d.people.find(r=>r[0]===3)[1][4]=3,
  d=>d.people.find(r=>r[0]===3)[1][4]=2,d=>d.people.find(r=>r[0]===4)[1][2]=3,
  d=>d.people.find(r=>r[0]===4)[1].push(12,0,19,0),d=>d.people.shift(),
  d=>d.people[0].push([6,0]),d=>d.people[0][1]=[35,0],
  d=>d.people[0][1]=[20,0],d=>d.people[0][1].push('隐私',0),
  d=>d.people=[...Array(90)].map((_,i)=>[i,[2,0]]),d=>d.people[0].push([1,0],[4,0],[8,0],[9,0])
 ];
 for(const [i,corrupt] of corruptions.entries()){
   const d=clone(saved);corrupt(d);assert(!verify(d),'Accepted malformed chain '+i);
   assert(!store.restore(d));assert.deepEqual(store.save(),saved,'Partial restore '+i)
 }
 assert(!validRecollections(saved,0,'山林',seed));
 assert(!validRecollections(saved,0,'都城',-1));
 assert(!validRecollections(saved,0,'都城',seed+.3));
 assert(!validRecollections(null,0,'都城',seed));
 assert(!store.record(by(3),6,-8,by(6)),'Unverified hearsay invents a source');
 assert(record(2,9,1));assert(!store.describe('p4').length&&!store.describe('p3').length);
 assert(!share(2,4),'Private apology circulated as news');
 assert(record(3,16,6));pair(3,6);assert(store.record(by(6),16,3,by(3)));
 assert.equal(store.describe('p6')[0].origin,by(3).name);
 assert(record(6,16,3));assert.equal(store.describe('p6')[0].type,'direct');
 assert(record(0,10));assert(store.describe('p0').some(e=>e.code===10));
 store.dismiss('p0');assert(!store.describe('p0').length);
 advance(2);assert(verify(store.save()));
 console.log('PASS: '+corruptions.length+' malformed saves rejected atomically, direct evidence overrides hearsay, apology and departure cleanup')
}
function succession(){
 const t=town(),{s,store,record,share,by,verify,advance}=t;
 // Find a genuine handover. Meetings occur in the week just before it.
 let first=Infinity,owner;
 for(const f of t.folks){
  for(let year=1;year<90;year++){
   if(residentProfile(f.id,seed,'tang',year*360,f.founderName).generation>0){
    if(first>year*360){first=year*360;owner=f}
    break
   }
  }
 }
 advance(first-2);
 const id=Number(owner.id.slice(1)),others=t.folks.filter(f=>f!==owner&&residentProfile(f.id,seed,'tang',first,f.founderName).generation===0)
    .map(f=>Number(f.id.slice(1)));
 const oldName=owner.name;
 assert(record(id,16,5));assert(share(id,others[0]));assert(share(others[0],others[1]));
 const old=store.save();assert(verify(old));
 advance(2);assert.notEqual(by(id).name,oldName);
 assert.equal(store.describe(owner).length,0);assert.equal(store.describe(by(others[0])).length,0);
 assert.equal(store.describe(by(others[1])).length,0);assert(!verify(old));assert(!store.restore(old));
 assert(record(id,16,5));assert.equal(store.describe(owner)[0].source,owner.name);assert(verify(store.save()));
 assert.equal(s.day,first);console.log('PASS: replacement clears retired sources without attributing their memories to heirs')
}
function bounded(){
 const t=town('都城',32000),{store,record,verify}=t;
 for(const f of t.folks){
   const i=Number(f.id.slice(1));
   for(const n of [4,16,18,5,2,1,14])record(i,n);
   assert(store.describe(f).length<=4)
 }
 const data=store.save();assert(verify(data));
 const bytes=Buffer.byteLength(JSON.stringify(data));
 assert(bytes<=16384);assert.equal(data.people.length,89);
 for(const f of t.folks){
   f.name='自定义地名';f.x=1000;f.z=-1000;
   for(const item of store.describe(f)){
    assert(!JSON.stringify(item).includes('自定义地名'));
    assert(!('x' in item)&&!('z' in item)&&!('marker' in item))
   }
 }
 const sparse=town('山林');assert(sparse.record(0,2));assert(!sparse.record(0,21,6));
 assert(!sparse.record(0,30,-1));assert(sparse.verify(sparse.store.save()));
 console.log('PASS: 89 x 4 cap, '+bytes+' bytes with full personal histories')
}
propagation();provenance();succession();bounded();
