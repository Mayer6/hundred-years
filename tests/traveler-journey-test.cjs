'use strict';
// All framing commands are orthogonal to the clock and economic log.
const assert=require('node:assert/strict'),{make}=require('./social-integration.cjs');
for(const [hash,mode,place] of [['#traveler',2,'西市'],['#market',2,'东市'],['#arrival',1,'西市'],['#modern',3,'西市'],['#journey',0,'明德门']]){
 const saved=new Map([['hundred-years/v1/auto','unchanged']]);
 const e=make({hash,saved}),a=e.app;
 assert(a.state&&a.demo&&a.state.known);assert.equal(a.state.config.mode,'body');
 assert.equal(a.state.config.avatar,'custom');
 assert(a.TravelerProfile.valid(a.state.config.character));
 assert.equal(a.state.config.character.age,a.state.age);
 const base=e.snapshot(),view=a.TravelerView;
 assert.equal(view.mode,mode);assert(view.modern());
 assert.equal(a.level.city.locate(a.cam.x,a.cam.z).name,place);
 assert(!e.el('perspective').hidden&&!e.el('travelShot').hidden);
 const t=a.hour;
 for(let i=0;i<4;i++){
  a.frame();
  const f=e.view(),actors=f.travelers;
  assert.equal(actors.length,3);
  assert.equal(actors.filter(o=>o.onlyShadow).length,view.mode?0:1);
  for(const m of actors){
   assert(m.pose.every(Number.isFinite)&&m.expression.every(Number.isFinite));
   assert(m.mesh.key.startsWith('avatar:custom:'))
  }
  if(view.mode){
   assert(f.camera.travelerCamera);assert.equal(f.camera.travelerX,a.cam.x);assert.equal(f.camera.travelerZ,a.cam.z);
   assert(!a.level.collides(f.camera.x,f.camera.z,1.3));
   if(view.mode>=2)assert(e.el('hud').classList.contains('selfView'))
  }
  if(place==='西市'||place==='东市'){
   assert(f.sceneKeys.some(k=>k.startsWith('lod:capital:lanes:')));
   assert(f.sceneKeys.some(k=>k.includes('row:market')))
  }else assert(f.sceneKeys.some(k=>k.endsWith('forecourt:mingde')));
  e.press('KeyN')
 }
 assert.equal(view.mode,mode);assert(Math.abs((a.hour-t)*3600-.2)<.0001);
 e.button('speed:0');
 if(view.mode!==3)view.switchTo(3);
 const initial=JSON.stringify(a.cam);
 assert.equal(view.look(41,0),true);a.frame();
 assert.equal(JSON.stringify(a.cam),initial);
 e.key('KeyW',true);a.frame(9);e.key('KeyW',false);
 assert.equal(view.mode,1);assert(e.view().travelers[0].pose[1]>.1);
 e.press('KeyV');assert.equal(view.mode,0);a.frame(5);
 assert(e.view().travelers[0].pose[2]>.7);
 const end=e.snapshot();
 assert.equal(end.digest,base.digest);assert.deepEqual(end.events,base.events);
 assert.deepEqual(a.verify(end),a.state);
 assert.equal(saved.get('hundred-years/v1/auto'),'unchanged');
 const restored=make();restored.app.openPacket(end);
 assert(restored.app.TravelerView.modern());assert.equal(restored.app.TravelerView.mode,0);
 restored.app.frame();
 assert.equal(restored.view().travelers.length,3);
 const corrupt=JSON.parse(JSON.stringify(end));corrupt.config.mode='soul';delete corrupt.check;
 assert.throws(()=>a.verify(corrupt),/穿越者外观/);
 const bad=JSON.parse(JSON.stringify(end));bad.config.avatar='other';delete bad.check;
 assert.throws(()=>a.verify(bad),/穿越者外观/);
 console.log('PASS',hash,place,'perspective cycle, gait, first person, geometry, legacy isolation, restore.')
}
const old=make({hash:'#portrait'});
assert(!old.app.TravelerView.modern());assert(old.el('perspective').hidden&&old.el('travelShot').hidden);
