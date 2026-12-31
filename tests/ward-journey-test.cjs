'use strict';
// Exercise the same entry points as the UI with real scene objects. The
// century score is independent of ambient encounters and portrait inspection.
const {localRun,runPursuit,make}=require('./social-integration.cjs');
const assert=require('node:assert/strict');
const person=(app,id)=>app.level.folks.find(f=>f.id===id);
const copy=x=>JSON.parse(JSON.stringify(x));
function questions(){
 const {app,press,button,content,el,snapshot,handlers}=localRun();
 const base=snapshot(),input=el('sayInput');
 press('KeyE');assert.match(content(),/向街坊提问/);
 input.value='请告诉我织坊怎么走';
 let stopped=0;
 const key=(code,isComposing=false)=>handlers.keydown({code,target:input,preventDefault:()=>stopped++,isComposing});
 key('KeyZ');assert(!el('veil').classList.contains('portraitInspect'));
 key('Enter',true);assert.equal(stopped,0);assert(input.value);
 key('Enter');assert.equal(stopped,1);assert.equal(input.value,'');
 assert.match(el('answerAction').innerHTML,/标记织坊内室/);
 assert.equal(app.nav,null);
 button('inquire:mark');assert.equal(app.nav.name,'织坊内室');
 assert.equal(app.modal,'');assert.equal(app.state.day,0);
 press('KeyE');input.value='我能和你一道走吗？';button('inquire:send');
 assert(!el('answerAction').innerHTML.includes('signal:follow'));
 input.value='你好';button('inquire:send');
 assert.match(el('answerAction').innerHTML,/signal:greet:p0/);
 assert.equal(app.packet().digest,base.digest);
 assert(!JSON.stringify(app.packet()).includes('请告诉我织坊'));
 button('close');
}
function pursuit(){
 const {app,press,button,key,content,snapshot}=runPursuit();
 const base=snapshot();
 press('KeyE');assert.equal(app.modal,'chase');
 assert(!content().includes('reply:p1'));button('close');
 press('KeyF');assert.match(content(),/追逐将随之结束/);
 assert(!content().includes('act:talk:p1'));button('close');
 key('ShiftLeft');key('KeyW');
 for(let i=0;i<43&&!app.level.pursuit.canIntercept(app.cam);i++)app.frame();
 key('KeyW',false);key('ShiftLeft',false);
 assert(app.level.pursuit.canIntercept(app.cam));
 press('KeyQ');assert.equal(app.modal,'chase');
 assert.equal(app.level.pursuit.status().phase,'running');
 button('chase:intercept');assert.equal(app.level.pursuit.status().reason,'player');
 assert.equal(app.packet().digest,base.digest);
}
function guard(){
 const {app,press,button,content,snapshot}=localRun(),base=snapshot();
 press('KeyR');app.frame(29);press('KeyR');app.frame();
 button('meet:p0');assert.equal(app.modal,'actions');
 assert(!content().includes('reply:')&&!content().includes('signal:follow'));
 assert.match(content(),/赔礼/);button('close');app.frame(30);press('KeyR');
 for(let k=0;k<160&&!app.level.residents.stats().investigation?.canExplain;k++)app.frame();
 assert(app.level.residents.stats().investigation?.canExplain);
 press('KeyX');app.frame(4);assert.equal(app.level.residents.stats().alert,0);
 assert.equal(app.packet().digest,base.digest)
}
function lineage(){
 const {app,press,button,snapshot}=localRun();
 const child=person(app,'p15'),founder=person(app,'p0');
 const first=[child.name,founder.name,child.seed];
 assert.equal(child.traits.age,8);assert.equal(child.job,6);
 app.apply('observe');app.apply('talk','p0');app.apply('wait',3599);
 assert.equal(app.state.day,3600);assert.equal(child.traits.age,18);
 assert.notEqual(child.job,6);assert.equal(child.name,first[0]);
 assert.equal(child.seed,first[2]);assert.equal(founder.traits.age,47);
 const saved=snapshot();const worked=copy(saved);
 // Preserve an adult companion in a former child slot. The same party
 // flag on the original eight-year-old must be rejected on import.
 const body=worked.residents.people.find(row=>row[0]==='p15');
 body[8]=1;delete worked.check;assert.doesNotThrow(()=>app.verify(worked));
 app.apply('wait',28*360);
 assert.equal(app.state.day,38*360);assert(!app.state.dead);assert.notEqual(founder.name,first[1]);
 assert.equal(founder.generation,1);assert.equal(app.level.residents.relation(founder).visits,0);
 assert.equal(app.level.residents.describe(founder).memory,'初次相识');
 app.apply('talk','p0');
 assert.equal(app.ops.at(-1)[1],founder.relationId);
 assert.equal(app.level.residents.relation(founder).visits,1);
 assert.equal(app.state.relations['#p0'].visits,1);
 const later=snapshot();assert(later.street.points.length>=3);
 const forged=copy(later);delete forged.check;forged.events.at(-1)[1]='p0g2';
 assert.throws(()=>app.verify(forged),/无效行动/);
 const citizens=app.level.folks.map(p=>[p.id,p.name,p.job,p.traits.age,p.seed,p.generation]);
 app.openPacket(later);
 assert.deepEqual(citizens,app.level.folks.map(p=>[p.id,p.name,p.job,p.traits.age,p.seed,p.generation]));
 button('fork:3');assert.equal(app.state.day,3600);assert.equal(person(app,'p0').name,first[1]);
 assert.equal(person(app,'p15').traits.age,18);assert.equal(app.packet().digest,saved.digest);
 button('fork:0');assert.equal(person(app,'p15').traits.age,8);
 const invalid=snapshot();invalid.residents.people.find(row=>row[0]==='p15')[8]=1;delete invalid.check;
 assert.throws(()=>app.verify(invalid));
 press('KeyQ');assert.equal(app.modal,'neighbors')
}
function portraits(){
 const {app,button,press,el,snapshot}=localRun();
 const before=snapshot(); // The live journey is backed up on entry.
 button('portraitTour');assert(app.demo);assert(!el('portraitCast').hidden);
 const pose=snapshot(),names=[];
 for(let i=0;i<89;i++){
  names.push(el('portraitName').textContent);
  button('portrait:next');app.frame(1,.05)
 }
 assert.equal(new Set(names).size,89);
 assert.equal(el('portraitName').textContent,names[0]);
 button('portrait:light:lantern');button('portrait:turn:-30');button('portrait:frame:figure');app.frame();
 assert.deepEqual(app.read('auto'),before);
 assert.equal(snapshot().digest,pose.digest);assert.equal(app.hour,9);
 press('Escape');assert.equal(app.person.id,'p0');button('close');
 app.openPacket(before);press('KeyE');press('KeyZ');assert(el('portraitCast').hidden)
}
function sparse(){
 const {app}=make();app.start(332,'山林');assert.equal(app.level.folks.length,4);
 assert.equal(person(app,'p29').name,'章青仁');
 app.apply('wait',36000);const final=app.packet();
 assert.equal(app.verify(final).day,36000);
 assert(app.level.folks.every(f=>f.generation>=1));
}
for(const test of [questions,pursuit,guard,lineage,portraits,sparse]){
 test();console.log('PASS:',test.name)
}
