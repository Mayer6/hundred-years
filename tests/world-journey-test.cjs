'use strict';
// Controller acceptance: actual commands, real NPCs, derivative state,
// no access to the host browser, desktop files or personal saves.
const assert=require('node:assert/strict'),{make}=require('./social-integration.cjs');
const clone=x=>JSON.parse(JSON.stringify(x));
function verify(e){
 const p=e.snapshot();
 assert.deepEqual(e.app.verify(p),e.app.state);
 assert.equal(e.app.society.info().day,e.app.state.day);
 return p
}
function travel(){
 const saved=new Map([['hundred-years/v1/auto','{"fake":"original"}']]);
 const e=make({hash:'#xuanwu',saved}),{app,button,content,press}=e;
 assert.equal(app.state?.day,3000);
 assert.equal(app.modal,'world');assert(app.level.city);
 assert.match(content(),/从街坊查到两份出入簿/);
 assert.match(content(),/17 \/ 68/);
 for(const k of ['evidence','ally','service','council']){button('palace:'+k);verify(e)}
 assert.match(content(),/密信已经送达/);
 assert.equal(app.state.day,3012);
 const replay=verify(e),old=app.state.power;
 button('historyJump:event:tang-626-xuanwu');
 assert.match(content(),/三王分门/);assert.equal(app.state.day,3030);
 assert.equal(app.state.chronicle.court.result.both,true);
 assert(app.state.power>old&&app.state.power>=35);
 assert(!app.level.city.denied('hall',app.hour));
 assert.match(content(),/李建成 · 在世/);
 const council=verify(e);
 for(const id of ['tang-626-wei','tang-628-drought']){
  button('historyJump:event:'+id);verify(e)
 }
 assert.match(content(),/督粮|分符/);
 const books=app.state.chronicle.responses,actual=app.state.chronicle.court.result.after;
 assert.equal(actual.length,2);
 assert(books.every(m=>m.kind&&m.lead));
 button('bio:李建成');assert.match(content(),/留居东宫的皇太子/);assert.match(content(),/原史对照/);
 button('world:lives');assert.match(content(),/魏徵/);
 button('world:geo');assert.match(content(),/关中|关内/);
 button('atlas:1');assert.match(content(),/地图|舆图|图层|关中/);
 button('world:annals');assert.match(content(),/关内旱饥/);assert(!content().includes('太庙屋坏'));
 button('world:future');assert.match(content(),/太庙屋坏/);
 button('world:overview');assert.match(content(),/已改写/);
 button('world:people');assert.match(content(),/个人记录/);
 const before=verify(e);
 for(const n of [1,3001,1000000]){
  e.el('populationPerson').value=String(n);button('personKey:find:');
  assert(content().includes(n.toLocaleString('zh-CN')));assert.match(content(),/编号随家庭/);
  if(n===1)assert(content().includes(app.level.folks[0].name))
 }
 e.el('populationPerson').value='0';button('personKey:find:');
 assert.match(e.el('populationHint').textContent,/1,000,000/);
 assert.deepEqual(verify(e).events,before.events);
 const person=app.society.person(999999);
 button('person:999999');button('deliver:relief:999999');
 const after=app.society.person(999999);
 assert.equal(after.lastEvent,'relief');assert(after.assets>person.assets);
 const packet=verify(e),step=app.state.day;
 assert.equal(step,3662);
 assert(packet.events.some(([id])=>id==='deliver'));
 assert(packet.events.some(([id])=>id==='palace'));
 const fresh=make();fresh.app.openPacket(packet);
 assert.equal(fresh.app.state.day,step);
 assert.deepEqual(fresh.app.society.person(999999),after);
 assert.deepEqual(fresh.app.state.chronicle,app.state.chronicle);
 assert.equal(saved.get('hundred-years/v1/auto'),'{"fake":"original"}');
 const invalid=clone(packet);invalid.events.at(-1)[1]='relief/1000000';delete invalid.check;
 assert.throws(()=>app.verify(invalid),/无效/);
 button('fork:2');assert.equal(app.state.day,3000);
 assert.equal(app.state.chronicle.court,undefined);
 button('historyJump:event:tang-626-xuanwu');
 assert.match(content(),/李建成 · 已故/);assert.equal(app.state.chronicle.branches.length,0);
 assert.notEqual(app.packet().digest,council.digest);
 assert.equal(app.Chronicle.profile(app.state,'李世民').role,'皇太子');
 assert.equal(replay.clock,9);
 console.log('PASS: unaltered history, persuaded court, consequences, six tabs, family aid, replay, fork and original save.')
}
function geography(){
 const e=make({hash:'#city'}),{app:a,button,press,content}=e;
 assert.equal(a.modal,'world');assert.match(content(),/长安城坊图/);
 const city=a.level.city,origin=verify(e);
 assert.equal(city.wards.filter(x=>x.kind==='ward').length,108);
 e.el('citySearch').value='W5-10';button('city:find');
 assert.match(content(),/class="caChosen"[^]*淳和坊/);
 button('city:pick:hall');assert.match(content(),/权力达到 35/);
 button('city:go:hall');assert.equal(a.cam.x,0,'courtyard permission bypass');
 button('city:mark:hall');assert(a.nav);press('KeyM');
 button('city:pick:w1-4');button('city:go:w1-4');
 a.frame(2);assert.equal(city.locate(a.cam.x,a.cam.z).name,'西市');assert.equal(a.modal,'');
 assert(city.actors().length>0);
 assert(city.actors().every(p=>a.society.person(p.number).name===p.name));
 const traveler=city.actors()[0];
 a.go(traveler.x,traveler.z+1.6);a.refreshNearby();
 if(a.nearest()?.worldPerson){press('KeyE');assert.equal(a.modal,'visitor');button('close')}
 press('KeyI');button('world:city');button('city:go:axis');a.frame(2);
 assert.equal(city.locate(a.cam.x,a.cam.z).name,'朱雀大街');
 const road=verify(e);assert.deepEqual(road.events,origin.events);
 a.openPacket(road);assert.equal(a.level.city.locate(a.cam.x,a.cam.z).name,'朱雀大街');
 press('KeyT');button('hour:22');press('KeyM');button('city:pick:w8-4');
 assert.match(content(),/坊门落锁/);
 button('city:go:w8-4');assert.equal(a.level.city.locate(a.cam.x,a.cam.z).name,'朱雀大街');
 console.log('PASS: 108 wards and two markets, gates, traveller identity, map lookup, road saves, palace access and curfew.')
}
function water(){
 const e=make({hash:'#relief'}),{app:a,button,content,press}=e;
 assert.equal(a.state.day,3642);assert.match(content(),/开渠引水/);
 const b=a.society.region(0);
 button('prove:tang-628-drought:irrigate');
 assert.equal(a.state.day,3652);assert(a.state.irrigation>0);
 assert(a.society.region(0).water>b.water);
 button('dispatch:tang-628-drought:irrigation');
 assert.equal(a.state.day,3654);assert.match(content(),/原创答复/);
 assert(a.state.chronicle.proposals.at(-1).accepted);
 button('historyJump:event:tang-628-drought');
 const row=a.state.chronicle.outcomes.at(-1);assert.equal(row.id,'tang-628-drought');
 assert(row.loss<row.damage&&row.protection>0);assert.equal(a.society.weather(0).label,'晴燥');
 assert.equal(a.society.region(0).lastEvent,'drought');
 const copy=verify(e);button('close');a.frame();
 assert(a.level.folks.some(p=>['挑水护苗','看守井台','照应中暑的人'].includes(p.activity)));
 a.go(0,13.5,-.13);press('KeyE');assert.equal(a.modal,'actions');
 const speech={textContent:''};
 e.el('content').querySelector=sel=>sel==='.spoken'?speech:null;
 e.el('sayInput').value='坊里出了什么事？';button('inquire:send');
 assert(/缺水|旱|井边|递了法子|粮食/.test(speech.textContent));
 assert.equal(verify(e).digest,copy.digest);
 console.log('PASS: historical drought, active preparation, irrigation, role-specific response, contact, weather and unmodified history.')
}
function inquiry(){
 const e=make({hash:'#relief'}),{app:a,button,content}=e;
 const before=verify(e);
 button('world:drought');
 assert.match(content(),/一仓粮，几户人/);
 for(const k of ['map','letter','ledger'])button('droughtClue:'+k);
 const q=a.DroughtInquiry.create(a.state,a.Chronicle.catalog(a.state.config).find(e=>e.id===a.DroughtInquiry.eventId));
 e.el('droughtAnswer').value='0';button('droughtCheck');assert.match(e.el('droughtFeedback').textContent,/再核对/);
 e.el('droughtAnswer').value=String(q.answer);button('droughtCheck');button('droughtChoice:relief');
 assert.match(content(),/确认递信/);assert.equal(verify(e).digest,before.digest);
 button('droughtSubmit:relief');
 const after=verify(e);assert.equal(after.events.length,before.events.length+1);assert.equal(a.state.day,before.events.at(-1)[1]+2);
 assert.equal(a.state.chronicle.proposals.length,1);
 button('droughtSubmit:relief');assert.equal(verify(e).digest,after.digest);
 a.openPacket(after);button('world:drought');assert.match(content(),/已经结算/);
 button('droughtSubmit:relief');assert.deepEqual(verify(e).events,after.events);
 console.log('PASS: story clues and arithmetic are read-only; confirmation is one-time, replay and reopen preserve the decision.')
}
function million(){
 const e=make({hash:'#million'}),{app:a,content,button,press}=e;
 assert.equal(a.society.stats().total,1e6);assert.match(content(),/人号 1,000,000/);
 assert.equal(a.society.person(0).name,a.level.folks[0].name);assert.equal(a.society.stats().locals,89);
 button('region:0');button('personKey:area:998');button('personKey:area:999');assert.match(content(),/999 区/);
 e.el('populationPerson').value='１，０００，０００';
 e.handlers.keydown({target:{id:'populationPerson'},code:'Enter',preventDefault(){},repeat:false});
 assert.match(content(),/人号 1,000,000/);
 const start=verify(e);button('close');a.step(500);press('KeyI');a.step(13000);press('Escape');a.step(500);
 assert(Math.abs(a.hour*3600-start.clock*3600-1)<.0001);
 console.log('PASS: last person, region boundary, fullwidth keys, Enter search and no time charged by world panels.')
}
let problems=0;
for(const fn of [travel,geography,water,inquiry,million])try{fn()}catch(e){problems++;console.error(fn.name,e.stack?.slice(0,680))}
if(problems)process.exitCode=1;
