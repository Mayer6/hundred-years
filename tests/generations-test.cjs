'use strict';
// This is the complete dependency set available to the menu. No world,
// renderer, saved entities or simulated clock is used to rebuild a career.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const source=['core/math','core/resident-data','characters/traits','characters/generations']
  .map(n=>fs.readFileSync(path.join(__dirname,'..','src',n+'.js'),'utf8')).join('\n');
const api=()=>Function(source+'\nreturn {residentCareer,residentProfile,residentFounderName,residentJob,portraitTraits,hash,rng}')();
const {residentCareer,residentProfile,residentFounderName,residentJob,portraitTraits,hash,rng}=api();
const jobs=['merchant','farmer','scholar','guard','weaver','healer','child','sailor','monk'];
const eras=['tang','qin','han','ming','song','shang','myth','custom'];
const full=Array.from({length:90},(_,i)=>i).filter(i=>i!==25);
const village=full.slice(0,48),woods=[0,28,29,30];
const validName=/^[白王李崔赵韦张杜温苏韩林宋陈何严郭陆许尹裴阎徐薛贺钱周章萧卢郑杨沈][青阿仲秋元长景行承安云怀若子德思信伯崇素玉如兰灵令惠明婉碧锦][禾川书简远生常玉山平宁七九石柳松和成明仁娘黛春知花瑛芷月香儿雪]$/;
const seeds=[0,1,332,618729,500,2,6,4294967295];
let checks=0,grown=0,successions=0,returnedChildren=0;
const adultJobs=new Set();

// Independent copy of the old world.js draw order, including the duplicate
// male syllable and the gap between p24 and p26. Map order affects retries.
function original(ids,seed,era){
  const taken=new Set();
  return ids.map(i=>{
    const job=residentJob(i),person=hash(i,seed);
    const traits=portraitTraits(jobs[job],person,era);
    const random=rng(hash(seed,i+30)),pick=s=>s[Math.floor(random()*s.length)];
    const first='白王李崔赵韦张杜温苏韩林宋陈何严郭陆许尹裴阎徐薛贺钱周章萧卢郑杨沈';
    const names=traits.female?['青阿素秋元长玉如兰安云怀若灵令惠明婉碧锦','禾娘书简黛春知玉花平宁七九瑛柳芷月香儿雪']:
      ['青阿仲秋元长景行承安云怀若子怀德思信伯崇','禾川书简远生常玉山平宁七九石柳松和成明仁'];
    let name;
    for(let k=0;k<12;k++){
      name=pick(first)+pick(names[0])+pick(names[1]);
      if(!taken.has(name))break;
    }
    taken.add(name);
    return {i,job,seed:person,name,traits};
  });
}
for(const bad of [-1,25,90,1.5,'25','p25','p090','p-1','p90','p1x','constructor',null,{}]){
  assert.equal(residentCareer(bad,1,0),null);
  assert.equal(residentProfile(bad,1,'tang',0),null);
  const names=new Set();assert.equal(residentFounderName(bad,1,names),null);assert.equal(names.size,0);
}
for(const bad of [-1,1.3,Number.NaN,Infinity,'3',null])assert.equal(residentCareer(0,1,bad),null);
for(const bad of [-1,1.3,4294967296,'3',null])assert.equal(residentCareer(0,bad,0),null);
for(const [index,seed] of seeds.entries()){
  const era=eras[index];
  for(const ids of [full,village,woods]){
    const taken=new Set();
    for(const expected of original(ids,seed,era)){
      const {i}=expected,id='p'+i;
      const name=residentFounderName(id,seed,taken);
      assert.equal(name,expected.name);assert(taken.has(name));
      const p=residentProfile(i,seed,era,0,name);
      assert.equal(p.name,expected.name);assert.equal(p.seed,expected.seed);assert.equal(p.job,expected.job);
      assert.deepEqual(p.traits,expected.traits,'founding appearance changed');
      assert.equal(p.generation,0);assert.equal(p.joinedDay,0);assert.equal(p.bornDay,-360*expected.traits.age);
      assert.deepEqual(p,residentProfile(id,seed,era,359,name));
      if(ids===full)assert.deepEqual(p,residentProfile(id,seed,era,0));
      checks++;
    }
    assert.equal(taken.size,ids.length);
  }
  const seen=new Map();
  for(const i of full){
    const id='p'+i,base=residentJob(i);
    const founder=residentProfile(id,seed,era,0);
    let before=founder;
    for(let year=0;year<=100;year++){
      const day=360*year,p=residentProfile(id,seed,era,day,founder.name);
      const {traits,name,...info}=p;
      assert.deepEqual(residentCareer(i,seed,day),info,'menu disagrees with scene');
      assert.equal(p.baseJob,base);assert.equal(p.age,traits.age);
      assert.equal(p.age,Math.floor((day-p.bornDay)/360));
      assert.equal(p.nextDay,day+360);assert(p.joinedDay<=day&&p.bornDay<p.joinedDay);
      assert.equal(traits.maturity,Math.min(1,Math.max(0,(p.age-19)/52)));
      assert.equal(name[0],founder.name[0]);assert.match(name,validName);
      if(p.generation&&!traits.female)assert(!name.endsWith('娘'),'gendered suffix assigned to a different name');
      assert(p.age>=7&&p.age<=89);assert(p.generation>=0&&p.generation<=2);
      assert.equal(p.child,p.age<18);assert.equal(p.child,p.job===6);
      if(base!==6)assert.equal(p.job,base,'adult slot changed trade');
      else if(!p.child){assert([1,2,4,7,8].includes(p.job));adultJobs.add(p.job)}
      const key=i+'/'+p.generation;
      if(seen.has(name))assert.equal(seen.get(name),key,'name collision '+name);
      seen.set(name,key);
      if(year&&p.generation===before.generation){
        assert.equal(p.age,before.age+1);assert.equal(p.joinedDay,before.joinedDay);
        assert.equal(name,before.name);assert.equal(p.seed,before.seed);
        assert.equal(traits.female,before.traits.female);
        if(before.job!==p.job){
          assert(before.child&&!p.child&&p.age===18);grown++;
          assert.equal(residentCareer(id,seed,day-1).job,6);
        }
      }else if(year){
        assert.equal(p.generation,before.generation+1);assert.equal(p.joinedDay,day);
        assert.equal(residentCareer(id,seed,day-1).seed,before.seed);
        assert.notEqual(p.seed,before.seed);assert.notEqual(name,before.name);
        assert.notEqual(traits.tall,before.traits.tall);
        assert(before.age>=60&&p.age<36);successions++;
        assert.equal(p.child,base===6);
        if(p.child)returnedChildren++;
      }
      before=p;checks++;
    }
    assert(before.generation>0,'missing succession '+id);
  }
}
assert(grown>=40&&successions>89&&returnedChildren>=40);
assert(adultJobs.size>=4);
assert.equal(residentProfile('p0',618729,'tang',0).name,'苏婉简');
assert.equal(residentProfile('p29',332,'tang',0).name,'萧崇简');
assert.equal(original(woods,332,'tang')[2].name,'章青仁');
// A fresh menu with no earlier scene calls must support direct jumps, a
// rewind, and alternate timelines in a different query order.
const fresh=api();
for(const day of [36000,35999,7200,1,0,21798,360,120000])
  for(const i of [89,15,29,24,0,3,26,7]){
    assert.deepEqual(fresh.residentProfile(i,618729,'tang',day),residentProfile('p'+i,618729,'tang',day));
    assert.deepEqual(fresh.residentCareer(i,618729,day),residentCareer('p'+i,618729,day));
  }
const modified=residentProfile(0,618729,'tang',0);
modified.traits.wardrobe.band='changed';modified.traits.age=0;
assert.notEqual(residentProfile(0,618729,'tang',0).traits.wardrobe.band,'changed');
assert.equal(residentProfile(0,618729,'tang',0).traits.age,37);
console.log('PASS:',checks,'resident snapshots,',grown,'apprenticeships,',successions,'household handovers,',returnedChildren,'new children.');
