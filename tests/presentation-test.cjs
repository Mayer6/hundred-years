'use strict';
// Real controller, world, residents, inquiry, album and keyboard / look handlers.
// The shared fixture substitutes DOM, local storage and GPU. Inspect the final
// draw list by reference after portraitView.adjust(), without baking meshes.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..');
const {localRun,make}=require(path.join(root,'tests/social-integration.cjs'));
const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
const near=(a,b,epsilon=1e-6)=>assert(Math.abs(a-b)<epsilon,`expected ${a} to be within ${epsilon} of ${b}`);
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
function watch(env){
 const {app,el}=env,level=app.level,visible=level.visible;
 let last,count=0;
 level.visible=function(camera,...args){
  const scene=visible.call(level,camera,...args);
  last={camera,scene,n:++count};
  return scene
 };
 // Give the fixture just the real buttons on which the portrait controller
 // maintains aria-pressed. Never synthesize a button missing from index.html.
 const options=Array.from(html.matchAll(/<button\b[^>]*>/g),([tag])=>{
  const dataset=Object.fromEntries(Array.from(tag.matchAll(/data-([a-z]+)="([^"]+)"/g),m=>[m[1],m[2]]));
  return {dataset,setAttribute(k,v){this[k]=v}}
 });
 el('portraitStage').querySelectorAll=selector=>options.filter(o=>Object.hasOwn(o.dataset,selector.slice(6,-1)));
 el('familyTicks').querySelectorAll=()=>options.filter(o=>o.dataset.do?.startsWith('portrait:year:'));
 const selected=(key,value)=>{
  const items=options.filter(o=>o.dataset[key]);
  assert(items.length>=2,'Missing UI group '+key);
  assert.deepEqual(items.filter(o=>o['aria-pressed']==='true').map(o=>o.dataset[key]),[value]);
  assert(items.every(o=>o['aria-pressed']===String(o.dataset[key]===value)))
 };
 app.frame();
 return {get frame(){return last},selected}
}
function render(view,art,id='p0',portrait=false){
 const {camera,scene}=view.frame;
 assert.equal(camera.style,art);
 const people=scene.filter(o=>o.actorId&&o.art&&!o.attire);
 assert(people.length&&people.every(o=>o.art===art),'Crowd retained the previous style');
 const rows=people.filter(o=>o.actorId===id);
 assert.equal(rows.length,1,'Missing or duplicated selected resident '+id);
 const actor=rows[0],layers=scene.filter(o=>o.attire);
 assert.equal(actor.portrait,portrait);
 assert.equal(people.filter(o=>o.portrait).length,portrait?1:0);
 if(!portrait)assert.equal(scene.find(o=>o.hands)?.art,art,'First-person sleeves did not switch with the crowd');
 if(art==='natural'){
  assert.equal(layers.length,0,'Natural-style shot retained an anime garment');
  assert(!/:a\d+(?:_rig)?$/.test(actor.mesh.key));
  return actor
 }
 assert.equal(layers.filter(o=>o.actorId===id).length,1,'Expected one matching attire layer');
 const seen=new Set();
 for(const layer of layers){
  assert(!seen.has(layer.actorId));seen.add(layer.actorId);
  const owner=people.find(o=>o.actorId===layer.actorId);
  assert(owner,'Detached attire has no visible owner');
  const match=/^actor:(face|portrait):(.+):a(\d+)(_rig)?$/.exec(owner.mesh.key);
  assert(match,'Attire attached to the wrong LOD '+owner.mesh.key);
  const [,kind,model,age]=match;
  assert.equal(layer.mesh.key,'lod:attire:'+model+':'+age+(kind==='portrait'?'p':'w'));
  for(const k of ['x','y','z','rot','identity','footTall','footBreadth','art'])assert.equal(layer[k],owner[k],k+' does not follow '+owner.actorId);
  assert.equal(layer.joints,owner.joints,'Walking attire must share the current rig');
  if(!owner.portrait)assert(owner.joints?.length,'No street joint palette');
  assert.equal(layer.poseWithSpeaker,owner.portrait);
  assert.equal(layer.portrait,false);assert.equal(layer.expression,null)
 }
 return actor
}
function invariant(app,p){
 const live=app.packet();
 assert.equal(live.digest,p.digest);assert.equal(live.clock,p.clock);
 for(const k of ['config','events','goal','speed','street'])assert.deepEqual(live[k],p[k],k+' drifted');
 assert(!Object.hasOwn(live,'humanStyle')&&!Object.hasOwn(live.config,'humanStyle'));
 assert.deepEqual(app.verify(live),app.state);
 assert.deepEqual(app.Sim.score(app.state),app.Sim.score(app.verify(p)))
}
function selectedMenu(html,art){
 const match=Array.from(html.matchAll(/<button class="chip active" data-do="style:([^"]+)"/g),m=>m[1]);
 assert.deepEqual(match,[art]);
 assert.match(html,/style:anime/);assert.match(html,/style:natural/)
}
function street(){
 const env=localRun(),{app,button,press,el,snapshot,content,saved}=env;
 // A non-empty journey exercises event preservation, save hashes and replay.
 button('act:observe:');assert.equal(app.ops[0][0],'observe');
 const view=watch(env),f=app.level.folks[0],first=render(view,'anime');
 assert.equal(first.mesh.key,'actor:face:'+f.modelId+':a'+f.traits.age);
 assert.equal(app.read('humanStyle'),null);
 const personal=app.read('auto'),base=snapshot();
 press('Escape');assert.equal(app.modal,'menu');selectedMenu(content(),'anime');
 for(const style of ['natural','anime']){
  const previous=view.frame.n;
  button('style:'+style);assert.equal(app.read('humanStyle'),style);
  assert.equal(app.modal,'menu');assert(view.frame.n>previous,'Style change must redraw even while paused');
  selectedMenu(el('styleSettings').innerHTML,style);
  const actor=render(view,style);
  assert.equal(actor.identity,first.identity);assert.equal(actor.x,first.x);assert.equal(actor.z,first.z);
  assert.equal(snapshot().check,base.check,'Menu style changes modified the save')
 }
 const n=view.frame.n;
 button('style:bogus');button('style:anime');
 assert.equal(n,view.frame.n);assert.equal(app.read('humanStyle'),'anime');
 press('Escape');press('KeyE');assert.equal(app.person,f);
 press('KeyZ');app.frame();assert(el('portraitCast').hidden&&el('portraitYears').hidden);
 const front=render(view,'anime','p0',true);view.selected('art','anime');
 assert.equal(front.identity,first.identity);
 button('portrait:turn:-30');app.frame();
 const turning=render(view,'anime','p0',true);near(turning.rot,front.rot-Math.PI/6);
 const portrait=snapshot();button('style:natural');view.selected('art','natural');
 const changed=render(view,'natural','p0',true);
 near(changed.rot,turning.rot);assert.equal(changed.identity,first.identity);
 assert.equal(snapshot().check,portrait.check);assert.equal(app.person,f);
 press('Escape');assert.equal(app.modal,'actions');assert.equal(app.person,f);
 press('Escape');app.frame();assert.equal(app.modal,'');render(view,'natural');
 invariant(app,base);assert.deepEqual(app.read('auto'),personal);
 console.log('PASS: default anime, live street and first-person style, menu and close-up toggles, event history unchanged.');
 return {saved,personal}
}
function album({saved,personal}){
 const env=make({hash:'#portrait',saved}),{app,button,press,el,snapshot}=env;
 assert(app.demo);assert.equal(app.modal,'actions');assert.equal(app.person.id,'p0');
 const view=watch(env),base=snapshot(),speaker=app.person;
 const liveResidents=()=>app.level.folks.map(f=>[f.id,f.name,f.traits.age,f.generation,f.seed,f.job,f.x,f.z]);
 const residents=liveResidents();
 render(view,'natural','p0',true);assert.equal(app.read('humanStyle'),'natural');
 button('portrait:next');button('portrait:year:100');button('portrait:mood:warm');
 button('portrait:frame:bust');button('portrait:light:lantern');app.frame();
 const next=render(view,'natural','p1',true);
 assert.match(next.mesh.key,/p1g[1-9]\d*j\d+/);assert.match(el('portraitYearLabel').textContent,/718/);
 assert.equal(el('familyYear').value,100);assert.equal(app.person,speaker);
 button('portrait:turn:30');press('ArrowRight');app.frame();
 const labels=()=>['portraitName','portraitIndex','portraitFamily','portraitDegree','portraitYearLabel'].map(k=>el(k).textContent);
 assert.equal(el('portraitDegree').textContent,'+38°');
 const chosen=labels(),photo=snapshot(),lens=view.frame.camera.focal;
 for(const style of ['anime','natural','anime']){
  button('style:'+style);
  const actor=render(view,style,'p1',true);
  near(actor.rot,next.rot+38*Math.PI/180);near(view.frame.camera.focal,lens);
  assert.equal(actor.identity,next.identity);assert.equal(app.person,speaker);
  assert.equal(view.frame.camera.showcase,true);assert.equal(view.frame.camera.headshot,false);
  assert(!view.frame.scene.some(o=>o.actorId&&o.actorId!=='p1'&&
    (o.mesh.key.startsWith('actor:face:')||o.attire)),'Blurred bystanders requested a close-up');
  assert.equal(view.frame.scene.lights.length,1);assert.equal(view.frame.scene.lights[0][3],1.12);
  for(const [key,value] of [['frame','bust'],['light','lantern'],['mood','warm'],['art',style]])view.selected(key,value);
  assert.deepEqual(labels(),chosen);assert.equal(el('familyYear').value,100);
  assert.equal(snapshot().check,photo.check);assert.equal(app.read('humanStyle'),style)
 }
 button('portrait:front');app.frame();near(render(view,'anime','p1',true).rot,next.rot);
 button('portrait:light:moon');app.frame();
 assert(view.frame.camera.moonlit);view.selected('light','moon');
 assert.equal(view.frame.scene.lights.length,1);
 assert.equal(snapshot().check,photo.check);
 button('portrait:light:world');app.frame();assert(!view.frame.camera.moonlit);
 // Slider previews must not change the face until the user commits.
 const slider=el('familyYear'),oldKey=view.frame.scene.find(o=>o.portrait).mesh.key;
 slider.oninput({target:{value:'30'}});app.frame();assert.equal(render(view,'anime','p1',true).mesh.key,oldKey);
 slider.onchange({target:{value:'30'}});app.frame();assert.notEqual(render(view,'anime','p1',true).mesh.key,oldKey);
 assert.match(el('portraitYearLabel').textContent,/648/);
 assert.deepEqual(liveResidents(),residents);assert.equal(app.state.day,0);
 press('Escape');app.frame();assert.equal(app.person,speaker);
 assert.equal(app.modal,'actions');render(view,'anime','p0',true);
 press('Escape');app.frame();render(view,'anime');
 invariant(app,base);assert.deepEqual(app.read('auto'),personal);
 console.log('PASS: style persisted across a fresh controller. Cast, year, expression controls, lens, light, rotation and layered attire stay in sync.');
}
function walk({saved,personal}){
 const env=make({hash:'#walk',saved}),{app,el,button,key,press,content,snapshot,handlers}=env;
 const base=snapshot(),f=app.person,ai=app.level.residents,guide=()=>ai.stats().guide;
 assert(app.demo);assert.equal(app.modal,'actions');assert.equal(f.id,'p0');assert.equal(app.read('humanStyle'),'anime');
 const view=watch(env);render(view,'anime','p0',true);
 const answer=()=>el('answerAction').innerHTML;
 assert.match(answer(),/inquire:mark/);assert.match(answer(),/织坊内室/);
 assert.match(answer(),/inquire:lead/);assert.match(answer(),/请她带路/);
 assert.equal(guide(),null);assert.equal(app.nav,null);assert.equal(el('sayInput').value,'');
 // A typed follow-up replaces the old offer. An obsolete click must not
 // invoke it; nor can a click through the inspection overlay accept it.
 const ask=text=>{
  const target=el('sayInput');target.value=text;
  handlers.keydown({target,code:'Enter',preventDefault(){},repeat:false});
  assert.equal(target.value,'')
 };
 ask('你是谁？');assert(!answer().includes('inquire:lead'));button('inquire:lead');assert.equal(guide(),null);
 ask('织坊怎么走？');assert.match(answer(),/请她带路/);
 press('KeyZ');button('inquire:lead');assert.equal(guide(),null);press('Escape');
 button('inquire:lead');app.frame(3);
 assert.equal(app.modal,'');assert.equal(guide()?.id,'p0');assert.equal(guide().phase,'walking');
 assert.equal(guide().destination.name,'织坊门前');assert(app.nav.escort);
 assert(!el('leadBox').hidden);assert.equal(ai.describe(f).following,false);
 assert(!Object.hasOwn(snapshot(),'guide'));
 const start={x:app.cam.x,z:app.cam.z},from={x:f.x,z:f.z};
 press('KeyE');assert.equal(app.modal,'lead');assert.match(content(),/lead:end/);assert.match(content(),/lead:resume/);
 button('lead:resume');assert.equal(app.modal,'');
 const dt=.085;
 for(let i=0;i<75&&guide()?.phase!=='waiting';i++)app.frame(1,dt);
 app.frame(3,dt);assert.equal(guide()?.phase,'waiting');assert.match(el('leadBox').innerHTML,/等你跟上/);
 assert(el('leadBox').classList.contains('guideStop'));assert(distance(f,from)>2);
 near(distance(start,app.cam),0);near(distance(app.nav,f),0);
 // Use real drag and W input, including camera collision and pedestrian
 // avoidance. Aim down the aisle first, then turn behind the weaver.
 const canvas=el('view'),drag={pointerId:1,clientX:0,clientY:0};canvas.setPointerCapture=()=>{};
 canvas.onpointerdown(drag);
 let resumed=false,frames=0;
 while(guide()&&guide().phase!=='arrived'&&frames++<160){
  const before={x:app.cam.x,z:app.cam.z},target=app.cam.z>7.9?{x:-1.18,z:7.38}:f;
  const yaw=Math.atan2(target.x-app.cam.x,app.cam.z-target.z);
  drag.clientX+=(yaw-app.cam.yaw)/.0043;canvas.onpointermove(drag);
  key('KeyW',distance(f,app.cam)>2.15);app.frame(1,dt);
  if(guide()?.phase==='walking')resumed=true;
  assert(distance(before,app.cam)<=3.8*dt+.0001,'Guide moved the player outside the movement controller');
  assert(!app.level.river(f.x,f.z)&&!app.level.roomAt(f.x,f.z));
  assert(!app.level.collides(f.x,f.z,0))
 }
 key('KeyW',false);canvas.onlostpointercapture(drag);app.frame(3,dt);
 assert(resumed);assert.equal(guide()?.phase,'arrived');assert.equal(f.pose,'point');
 assert(guide().remaining<=.62&&guide().distance<4.35);assert.equal(app.nav.name,'织坊门前');
 assert.match(el('leadBox').innerHTML,/已经抵达/);assert.equal(ai.stats().alert,0);
 press('KeyQ');assert.equal(app.modal,'neighbors');assert.match(content(),/lead:options/);
 button('lead:options');assert.equal(app.modal,'lead');button('lead:end');
 assert.equal(app.modal,'');assert.equal(guide(),null);assert.equal(app.nav,null);
 assert(el('leadBox').hidden&&el('leadPin').hidden);
 app.frame(2);press('KeyE');assert.equal(app.person,f);assert.equal(app.modal,'actions');
 assert.match(content(),/向街坊提问/);assert.match(content(),/act:talk:p0/);
 ask('你还记得我吗？');assert.equal(guide(),null);
 assert(!JSON.stringify(snapshot()).includes('织坊怎么走'));
 invariant(app,base);assert.deepEqual(app.read('auto'),personal);
 console.log('PASS: #walk question, explicit acceptance, E/resume, wait, '+frames+' walking frames, arrival, Q/end, fresh dialogue. Original save intact.')
}
function endOfJourney(){
 const {app,el,button,press,content}=make({hash:'#walk'});
 button('inquire:lead');app.frame(3);press('KeyQ');
 assert.match(content(),/lead:options/);assert(!content().includes('meet:p0'));
 button('lead:options');button('lead:resume');app.frame(2);
 press('KeyT');button('finish');button('wait:36000');
 assert.equal(app.state.day,36000);
 assert.equal(app.nav,null);assert(el('leadBox').hidden&&el('leadPin').hidden);
 press('Escape');app.frame(10);
 assert.equal(app.level.residents.stats().guide,null);
 assert.equal(app.nav,null);assert(el('leadBox').hidden&&el('leadPin').hidden)
}
function albumSizes(){
 for(const [width,height,coarse,preference,expected] of [
  [820,1180,true,1,1],[820,1180,true,1.24,1.24],[1920,1080,false,1,1.24],
  [1920,1080,false,.67,.67],[320,568,true,1,1],[390,844,true,1,1]
 ]){
  const saved=new Map([['hundred-years/v1/quality',String(preference)]]);
  const {app,button,press,view}=make({hash:'#portrait',width,height,saved,coarse});
  assert.equal(view().quality,expected);
  button('portrait:frame:figure');app.frame();
  if(width<500){
   const c=view().camera,f=app.person;
   const reach=Math.hypot(c.x-f.x,c.z-f.z);
   const screenY=Y=>height*.5*(1-(Y-c.y)*c.focal/reach);
   assert(screenY(1.735*f.tall)>103&&screenY(0)<height-150,'Controls cover the subject')
  }
  press('Escape');app.frame();assert.equal(view().quality,preference)
 }
 // Simulate a slow PNG encoder while the live household ages ten years.
 const {app,el,button,press}=make({hash:'#portrait',ready:true});
 const f=app.person,age=f.traits.age,expected='hundred-years-anime-'+f.id+'-g'+f.generation+'-'+age+'.png';
 let finish;
 el('view').toBlob=cb=>{finish=()=>cb(new Blob(['image'],{type:'image/png'}))};
 button('portrait:save');assert(finish);
 button('style:natural');press('Escape');press('Escape');app.apply('wait',3600);
 assert(f.traits.age!==age);finish();assert.equal(el('lastFile'),expected);
 const env=make({hash:'#portrait/p6/0/moon/face/-16/warm',ready:true}),probe=watch(env);
 const saved=env.snapshot(),canvas=env.el('view'),look=env.el('portraitTurn');
 look.onpointermove({pointerType:'mouse',clientX:1560});env.app.frame(10);
 const gaze=()=>probe.frame.scene.find(o=>o.portrait).expression[2];
 const right=gaze();
 look.onpointermove({pointerType:'mouse',clientX:15});env.app.frame(10);
 assert(right>gaze()+.35,'Pupils did not turn with the pointer');
 let shutter;
 canvas.toBlob=callback=>{
  assert.equal(probe.frame.camera.aspect,.75);assert(probe.frame.camera.vertical);
  assert.equal(probe.frame.scene.find(o=>o.portrait).expression[1],0,'Blinking in a photo');
  shutter=()=>callback(new Blob(['photo'],{type:'image/png'}))
 };
 env.button('portrait:tall');assert(shutter);assert(!probe.frame.camera.vertical);
 assert(env.el('tallPortrait').disabled&&env.el('savePortrait').disabled);
 shutter();assert(!env.el('tallPortrait').disabled&&!env.el('savePortrait').disabled);
 assert.match(env.el('lastFile'),/-moon-face-3x4\.png$/);invariant(env.app,saved)
}
function merchantEscort(){
 const {app,el,press,button,key,snapshot,content}=localRun();
 const f=app.level.folks.find(p=>p.id==='p5'),ai=app.level.residents,lost=app.level.lost;
 app.go(.75,11.75,.4);app.frame(2);press('KeyQ');assert(content().includes('meet:p5'));
 button('meet:p5');el('sayInput').value='集市怎么走？';button('inquire:send');
 button('inquire:lead');app.frame();assert.equal(ai.stats().guide?.id,'p5');
 key('KeyW');app.frame(9,.055);key('KeyW',false);
 assert.equal(lost.status().phase,'inactive','A busy guide cannot also search for a lost pouch');
 // The already-carried variant can be handed back directly.
 assert(lost.restore({v:1,phase:'carried',day:0,seen:[],called:0,late:0}));
 press('KeyQ');button('pouch:inspect');assert(content().includes('pouch:return'));
 button('pouch:return');assert.equal(ai.stats().guide,null);
 assert(el('leadBox').hidden&&el('leadPin').hidden);
 assert.equal(lost.status().phase,'returned');assert(ai.describe(f).attitude>=18);
 assert(app.level.recollections.describe(f).some(e=>e.code===20&&!e.hops));
 const favor=ai.describe(f).attitude;button('pouch:return');
 assert.equal(ai.describe(f).attitude,favor);app.verify(snapshot())
}
function directory(){
 const {app,button,el,press,view,snapshot}=make({hash:'#portrait/p6/0/moon/face/-16/warm'});
 assert.equal(app.person.id,'p0');assert.match(el('portraitName').textContent,/沈令娘/);
 assert(view().camera.moonlit);assert(view().camera.headshot);
 assert.equal(el('portraitDegree').textContent,'-16°');
 const base=snapshot();
 button('portrait:directory');assert(!el('castSheet').hidden);assert.match(el('castHeading').textContent,/89/);
 const count=()=>Array.from(el('castList').innerHTML.matchAll(/data-do="portrait:pick:(\d+)"/g),m=>m[1]);
 assert.equal(count().length,89);
 el('castTrade').value='4';el('castTrade').onchange();
 assert.match(el('castList').innerHTML,/苏婉简/);assert(!el('castList').innerHTML.includes('商贩'));
 assert(count().length>5&&count().length<89);
 el('castSearch').value='尹秋';el('castSearch').oninput();
 assert.equal(count().length,1);button('portrait:pick:'+count()[0]);app.frame();
 assert(el('castSheet').hidden);assert.match(el('portraitName').textContent,/尹秋瑛/);
 assert.equal(el('portraitDegree').textContent,'0°');
 button('portrait:year:100');app.frame();
 button('portrait:directory');assert.equal(count().length,89);assert.equal(el('castSearch').value,'');
 assert(el('castList').innerHTML.includes(el('portraitName').textContent.split(' · ')[0]));
 el('castSearch').value='<nope>';el('castSearch').oninput();assert.equal(count().length,0);
 assert(!el('castList').innerHTML.includes('<nope>'));
 press('Escape');assert(el('castSheet').hidden&&!el('portraitStage').hidden);
 invariant(app,base);
 const invalid=make({hash:'#portrait/p25/101/invalid/invalid/55/invalid'});
 assert.match(invalid.el('portraitName').textContent,/苏婉简/);
 assert.equal(invalid.el('portraitDegree').textContent,'0°');
 assert(!invalid.view().camera.moonlit)
}
directory();
const session=street();album(session);walk(session);endOfJourney();albumSizes();merchantEscort();
console.log('PASS: tablet preferences, narrow framing, delayed PNG export and merchant escort hand-off.');
