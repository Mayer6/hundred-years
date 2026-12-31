'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const file=path.join(__dirname,'../src/core/population.js');
const makePopulation=Function(fs.readFileSync(file,'utf8')+';return makePopulation;')();
const config={seed:618729,era:'tang',locals:89};
const p=makePopulation(config);
const initial=p.save(),start=p.stats();
assert.equal(start.total,1000000);
assert.equal(start.locals+start.simulated,start.total);
assert.equal(start.simulated,999911);
assert(start.bytes<24*1024*1024);
assert.deepEqual(p.person(88),{id:88,region:0,local:true,localIndex:88});
assert.deepEqual(p.sample(0,3,87).map(f=>f.local),[true,true,false]);
assert.equal(p.sample(999,8,998).length,2);
assert.deepEqual(p.sample(-1),[]);
for(const key of [-1,.5,1e6,NaN,Infinity,'912'])assert(!p.person(key));
const names=new Set();let count=0;
for(let r=0;r<1000;r++){
 const z=p.region(r);assert.equal(z.id,r);assert(!z.name.includes('undefined'));names.add(z.name);
 count+=z.simulated;assert.equal(z.simulated+z.locals,z.population)
}
assert.equal(names.size,1000);assert.equal(count,start.simulated);
const group=p.sample(482,1000);
assert.equal(new Set(group.map(f=>f.id)).size,1000);
assert.equal(new Set(group.map(f=>f.seed)).size,1000);
assert(new Set(group.map(f=>f.name)).size>900);
assert(new Set(group.map(f=>f.job)).size>=12);
assert(new Set(group.map(f=>f.age)).size>55);
assert(new Set(group.map(f=>f.home)).size===250);
assert(new Set(group.map(f=>f.assets)).size>230);
assert(group.every(f=>f.name.length===3&&f.age>=0&&f.health>=1&&f.health<=100&&f.assets>=0));
const actor=p.person(999999),neighbor=p.person(999998),village=p.region(999);
const grant={day:0,region:999,kind:'school',strength:70,target:999999};
assert(p.advanceTo(0,[grant]));
const learned=p.person(999999);
assert(learned.education>actor.education&&learned.experience===1);
assert.equal(learned.lastEvent,'school');assert.equal(learned.lastDay,0);
assert.deepEqual(p.person(999998),neighbor);assert.deepEqual(p.region(999),village);
assert(p.advanceTo(0,[grant]));assert.deepEqual(p.person(999999),learned);
const also={...grant,target:999998};assert(p.advanceTo(0,[also]));
assert.equal(p.person(999998).lastEvent,'school');
assert(p.advanceTo(0,[{...grant,id:'again'},{...grant,id:'again'}]));
assert.equal(p.stats().events,3);assert.equal(p.person(999999).experience,2);
const checkpoint=p.save();
assert.equal(p.advanceTo(0,[{...grant,target:80,region:0}]),false);
assert.equal(p.advanceTo(0,[{...grant,target:89}]),false);
assert.equal(p.advanceTo(0,[{...grant,target:1e6}]),false);
assert.equal(p.advanceTo(0,[{...grant,region:-1}]),false);
assert.deepEqual(p.save(),checkpoint);
assert(p.restore(JSON.parse(JSON.stringify(checkpoint))));
assert.equal(p.person(999999).experience,2);
assert(p.restore(initial));
const changed={day:0,region:482,kind:'flood',strength:77};
assert(p.advanceTo(0,[changed]));
const affected=p.sample(482,1000).filter(f=>f.lastEvent==='flood'),first=p.region(482).witnessId;
assert(affected.length>=20&&affected.length<=40);
assert(affected.some(f=>f.id===first));
assert(affected.every(f=>f.lastDay===0&&f.experience===1));
assert(affected.some(f=>f.assets<group[f.id%1000].assets));
assert(affected.some(f=>f.health<group[f.id%1000].health));
assert.deepEqual(p.region(999),village);
assert.deepEqual(p.person(999999),actor);
const area={day:2,region:-4,kind:'irrigation',strength:62};
assert(p.advanceTo(2,[area]));
assert.equal(p.region(200).lastEvent,'irrigation');assert.equal(p.region(299).lastEvent,'irrigation');
assert.equal(p.region(199).lastEvent,null);assert.equal(p.region(300).lastEvent,null);
const worldwide={day:3,region:-1,kind:'cold',strength:34};
assert(p.advanceTo(3,[worldwide]));
assert([0,1,483,999].every(id=>p.region(id).lastEvent==='cold'));
assert(p.region(0).witnessId>=config.locals);
const saved=p.save(),snapshot=p.person(first);
for(const e of [{kind:'bad'},{day:2},{day:8},{strength:0},{strength:101},{region:-12},{region:1000},{id:'x'.repeat(49)}]){
 assert.equal(p.advanceTo(7,[{...changed,day:4},{...changed,day:5,...e}]),false);
 assert.deepEqual(p.save(),saved)
}
for(const bad of [{seed:0},{locals:99},{day:36001},{events:[[1,0,44,20]]},{events:[[2,0,1,33],[0,1,1,33]]},
 {events:[[0,0,1,2,null,8]]},{events:[[1,0,0,5],[1,0,0,5]]}]){
 assert.equal(p.restore({...saved,...bad}),false);
 assert.deepEqual(p.save(),saved);assert.deepEqual(p.person(first),snapshot)
}
const kinds=['harvest','flood','drought','war','school','trade','relief','irrigation',
             'cold','quake','epidemic','tax','migration'];
const events=Array.from({length:104},(_,i)=>({day:floorDay(i),region:i%9===0?-1:i%5===0?-3:482,
      kind:kinds[i%13],strength:8+i%53,id:i}));
function floorDay(i){return Math.floor(i/4)*27}
function fingerprint(){
 return {stats:p.stats(),state:p.save(),people:[...p.sample(0,10,87),...p.sample(482,100),...p.sample(999,10,990)],
         regions:[0,100,200,482,999].map(r=>p.region(r))}
}
assert(p.restore(initial));assert(p.advanceTo(810,events));
const one=fingerprint();
assert(p.restore(initial));
for(let d=0;d<=810;d+=3){
 const part=events.filter(e=>e.day===d);
 assert(p.advanceTo(d));
 for(const e of part)assert(p.advanceTo(d,[e,e]))
}
assert.deepEqual(fingerprint(),one);
assert.equal(p.advanceTo(809),false);
assert.equal(p.advanceTo(36001),false);
const transfer=p.save();transfer.events[0][0]=777;assert.deepEqual(p.save(),one.state);
assert(p.restore(JSON.parse(JSON.stringify(one.state))));assert.deepEqual(fingerprint(),one);
const before=p.stats(),ancestor=p.person(999999);
assert(p.advanceTo(36000));
const after=p.stats(),successor=p.person(999999);
assert.equal(after.month,1200);assert.equal(after.bytes,start.bytes);
assert.equal(after.regionMonths,1200000);
assert.equal(after.updates-before.updates,2000*(after.month-before.month));
assert.equal(ancestor.id,successor.id);assert.equal(ancestor.household,successor.household);
assert.notEqual(ancestor.personId,successor.personId);assert(successor.generation>0);
assert(successor.joinedDay>0&&successor.lastDay===-1&&successor.lastEvent===null);
const heirs=p.sample(482,1000);
assert(heirs.some(f=>f.age<16)&&heirs.some(f=>f.age>52));
assert(heirs.every(f=>f.age>=0&&f.age<=90&&f.generation>0&&f.age===Math.floor((36000-f.bornDay)/360)));
console.log('PASS: local reservations, one million stable addresses, direct aid, 13 event kinds, time slicing, valid replay, succession.');
console.log({bytes:start.bytes,first,affected:affected.length,actor:actor.name,education:[actor.education,learned.education],
 successor:successor.personId,updates:after.updates});

{
const make=makePopulation;
const p=make({seed:618729,locals:105});
const grants=[['tax',127],['irrigation',169]];
for(const [kind,target] of grants){
 const entry=p.person(target);
 assert.equal(entry.age,0);
 assert(p.advanceTo(0,[{day:0,kind,target,region:0,strength:80}]));
 const now=p.person(target);
 assert.equal(now.lastEvent,kind);assert.equal(now.lastDay,0);assert(now.activity.includes('家人'),now.activity)
}
const f=p.person(5017);assert.equal(f.job,'农人');
assert(p.advanceTo(18000));
const next=p.person(5017);assert.equal(next.job,'卫士');assert.equal(next.generation,1);
assert(p.advanceTo(18000,[{day:18000,region:5,kind:'harvest',strength:100,target:f.id}]));
const delta=p.person(f.id).assets-next.assets;
assert.equal(delta,Math.round(31*(72+(f.seed>>>7)%57)/100));
assert.equal(delta,38);
const c=p.save();assert(p.restore(c));assert.equal(p.person(f.id).assets-next.assets,38);
console.log('PASS: babies do not perform adult tasks, the current occupation controls harvest bonuses, save restore agrees.');

}
