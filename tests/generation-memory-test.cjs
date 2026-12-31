'use strict';
const assert=require('node:assert/strict'),{setup}=require('./traffic-test.cjs');
const {localRun}=require('./social-integration.cjs');
const byId=(env,id)=>env.level.folks.find(f=>f.id===id);
const copy=x=>JSON.parse(JSON.stringify(x));
function next(env,id,job){
 const f=byId(env,id);
 f.generation=(f.generation||0)+1;f.joinedDay=env.s.day;f.name='白青禾';
 f.traits={...f.traits,tall:1.03,age:26};f.job=job??f.job;f.seed=f.seed+7731;
 env.level.residents.populationChanged([id]);
 return f
}
{
 const env=setup(42),{s,level,cam,step}=env,ai=level.residents;
 step();s.relations['#p0']={visits:5,trust:40,talked:true,lastDay:0};
 ai.signal('relief',cam,'p0');ai.signal('follow',cam,'p0');
 assert(ai.describe('p0').following);
 const old=copy(ai.save());s.day=360;
 const original=copy(s);const f=next(env,'p0');
 assert.equal(ai.stats().total,89);assert.equal(ai.stats().followers,0);
 assert.deepEqual(ai.relation(f),{visits:0,trust:0,lastDay:null});
 assert.equal(ai.describe(f).memory,'初次相识');assert.equal(ai.describe(f).attitude,0);assert(!ai.describe(f).offer);
 assert.deepEqual(s,original);
 const clean=ai.save().people.find(p=>p[0]==='p0');assert.deepEqual(clean.slice(4),[0,-1,0,-1,0,0,0,0]);
 assert(ai.restore(old));step();assert.equal(ai.describe(f).memory,'初次相识');assert.equal(ai.stats().followers,0);
 assert.equal(ai.describe(f).attitude,0);assert(!ai.describe(f).offer);
 const unstamped=copy(old);unstamped.people[0][5]=-1;assert(ai.restore(unstamped));step();assert(!ai.describe(f).following);
 s.relations['#p0']={visits:1,trust:9,talked:true,lastDay:360};
 ai.signal('greet',cam,'p0');ai.signal('follow',cam,'p0');
 const current=ai.save();assert(ai.describe('p0').following);assert(ai.restore(current));step();
 assert(ai.describe('p0').following);assert.equal(ai.relation('p0').trust,9);
 for(let i=0;i<100;i++)step();
 assert.equal(ai.stats().total,89);assert(!level.collides(f.x,f.z,0));
 console.log('Generation replacement, stale and current saves, and public history passed')
}
{
 const env=setup(42),{s,level,cam,step}=env,ai=level.residents;step();
 ai.signal('help',cam,'p0');assert(ai.describe('p0').offer);assert(ai.describe('p0').line);
 s.day+=1;step();assert(ai.describe('p0').offer,'One day should not forcibly expire every gesture');
 s.day+=1;step();assert(!ai.describe('p0').offer);assert(!ai.describe('p0').line);
 ai.signal('help',cam,'p0');s.day+=3600;step();
 assert(!ai.describe('p0').offer);assert(!ai.describe('p0').line);assert.notEqual(ai.describe('p0').activity,'主动相助');
 assert.match(ai.describe('p0').memory,/求助/);
 const f=byId(env,'p24');Object.assign(cam,{x:f.x,z:f.z-.9});
 ai.signal('greet',cam,f);
 const prior=ai.describe(f).memory;
 f.job=4;f.traits={...f.traits,age:19,tall:1.01};ai.populationChanged([],['p24']);
 assert.equal(ai.describe(f).memory,prior);assert(!f.activity.includes('嬉戏'));
 console.log('Temporary invitations expire, maturation preserves personal memories')
}
{
 const env=setup(42),{level,cam,step}=env,ai=level.residents;let f;
 for(let n=0;n<110&&!f;n++){step();f=level.folks.find(f=>f.exchange==='converse')}
 assert(f);const mate=byId(env,f.partnerId);
 assert(f.line||mate.line);assert(ai.engage(f));assert(!mate.line&&!f.line&&!mate.partnerId&&!f.partnerId);
 for(let n=0;n<25;n++)step();
 ai.signal('shout',cam);const before=ai.save();assert(ai.engage('p0'));assert.deepEqual(ai.save(),before);
 ai.signal('bump',{x:byId(env,'p0').x,z:byId(env,'p0').z+.83},'p0');
 env.s.day=360;next(env,'p0');assert.equal(ai.describe('p0').alert,0);assert.equal(ai.describe('p0').memory,'初次相识');
 assert(!ai.save().people[0][10]);step();assert.equal(ai.stats().alert,0);
 console.log('Engagement releases the pair without clearing unrelated alarms or events')
}
{
 const {app,button,press}=localRun();
 app.apply('observe');press('KeyQ');button('signal:help:p0');button('close');
 app.apply('wait',3600);app.frame();
 const info=app.level.residents.describe('p0');assert(!info.offer);assert(!info.line);assert.notEqual(info.activity,'主动相助');
 assert.deepEqual(app.verify(app.packet()),app.state);
 console.log('Controller upgrade and 10-year jump passed')
}
