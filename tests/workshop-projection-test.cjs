'use strict';
// Run the actual workshop handlers, mesh builder, atlas baker, brush and
// preview without a browser. The fixture only replaces DOM and WebGL I/O.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {load,mock,picture}=require('./mesh-preview-test.cjs');
const read=name=>fs.readFileSync(path.join(__dirname,'../src',name+'.js'),'utf8');
const NPCCostumes=Function(read('core/npc-costumes')+';return NPCCostumes')();
const MeshPreview=load('mesh-preview','MeshPreview',load('view-projection','ViewProjection'));
const MultiHull=load('visual-hull','MultiHull'),SculptBrush=load('sculpt-brush','SculptBrush');
const baker=load('hull-atlas','HullAtlas');
const JawFit=load('jaw-fit','JawFit');
const {fixture}=require('./jaw-test.cjs');
async function sequence(format,project){
 const gpu=mock(),events={},elements={},exports=[];
 const node=()=>({dataset:{},value:'',checked:false,classList:{toggle(){}},setAttribute(){},querySelectorAll:()=>[],
  append(){},replaceChildren(){},click(){this.clicked=true},focus(){},showModal(){this.open=true},close(){this.open=false},
  previousElementSibling:{},set id(k){elements[k]=this}});
 const $=key=>elements[key]??=node();
 elements.preview=Object.assign(node(),gpu.canvas);
 const document={getElementById:$,createElement:node,querySelectorAll:()=>[],querySelector:node,
  addEventListener(){},head:{append(el){el.onload()}}};
 const window={addEventListener(key,handler){events[key]=handler}};
 const windowParent={postMessage(){}},location={protocol:'file:',hash:'#body'};
 const frames=[0,90].map(picture);
 let current=frames,change;
 const ReferenceViews={mount(el,{onChange}){
  change=next=>{current=next;onChange(next.length,next.length>1)};
  change(frames);
  return {frames:()=>current,checkpoint(){const stored=current;return ()=>change(stored)}}
 }};
 let bakes=0;
 const HullAtlas={...baker,bake(...args){
  bakes++;assert.equal(args[1],frames,'A pending edit leaked into the previous texture');return baker.bake(...args)
 }};
 const URL={createObjectURL(blob){exports.push(blob);return 'blob:model'},revokeObjectURL(){}};
 $('resolution').value='56';$('projection').checked=project;
 $('brushSize').value='52';$('brushStrength').value='65';
 let defer=false,queued=[];
 const globals={document,window,parent:windowParent,location,MeshPreview,ReferenceViews,SculptBrush,MultiHull,HullAtlas,JawFit,
  NPCCostumes,URL,requestAnimationFrame:fn=>defer?queued.push(fn):fn(),setTimeout:()=>0,clearTimeout(){},Worker:undefined};
 Function(...Object.keys(globals),read('ui/workshop'))(...Object.values(globals));
 const draw=()=>{
  gpu.step();const body=gpu.passes.find(p=>p.kind==='body');assert.ok(body);return body
 };
 const sculpt=()=>{
  $('controlTabs').onclick({target:{dataset:{tab:'brush'}}});
  $('brushButtons').onclick({target:{closest:()=>({dataset:{brush:'inflate'}})}})
 };
 await $('generate').onclick();draw();
 $('texture').value='1024';
 await $(format).onclick();
 assert.equal(exports.length,1,$('notice').textContent);assert.equal(bakes,1);
 sculpt();const body=draw();
 assert.equal($('projection').checked,project,'First stroke switched off source projection');
 assert.equal($('notice').dataset.error,'false',$('notice').textContent);
 assert.equal(body.hasDye[0],0,'Baked seam indices must not replace the reference vertex order');
 if(project)assert.equal(body.vpCount[0],2);
 else assert.match($('projectionInfo').textContent,/顶点色/);
 $('projection').checked=true;$('projection').onchange();assert.equal(draw().vpCount[0],2);
 gpu.emit('pointerdown',{clientX:240,clientY:300});gpu.emit('pointerup',{clientX:240,clientY:300});
 assert.equal(draw().vpCount[0],2);assert.equal($('undo').disabled,false);
 await $('pack').onclick();assert.equal(exports.length,2,$('notice').textContent);
 const packet=await exports[1].arrayBuffer(),saved=NPCCostumes.decode(packet).model;
 assert.equal(saved.atlas.width,1024);assert.equal(bakes,1,'An unchanged UV layout should retain its atlas');
 gpu.emit('pointerdown',{clientX:239,clientY:308});gpu.emit('pointerup',{clientX:239,clientY:308});draw();
 $('import').onclick();assert.equal($('confirmDialog').open,true);$('noop').onclick();
 assert.equal($('files').clicked,undefined,'An unconfirmed import should leave the sculpt intact');
 change([]);assert.equal($('priorBuild').hidden,false);
 assert.equal($('generate').disabled,true);assert.equal($('asPlayer').disabled,true);
 assert.equal($('pack').disabled,false);assert.equal($('brushNext').disabled,false);
 assert.equal($('undo').disabled,true);
 $('resolution').value='320';$('strict').checked=true;$('waist').value='82';$('waist').onchange();
 if(project)$('texture').value='2048';
 await $('pack').onclick();assert.equal(exports.length,3,$('notice').textContent);
 const held=NPCCostumes.decode(await exports[2].arrayBuffer()).model;
 assert.notDeepEqual(held.positions,saved.positions,'Pending images discarded the latest stroke');
 assert.equal(held.atlas.width,project?2048:1024);
 assert.equal(bakes,project?2:1);assert.equal($('priorBuild').hidden,false);
 change([picture(0),picture(90)]);
 $('generate').onclick();assert.equal($('confirmDialog').open,true);$('noop').onclick();
 assert.equal($('pack').disabled,false);
 defer=true;$('generate').onclick();$('yes').onclick();
 assert.equal($('overlay').hidden,false);$('cancel').onclick();defer=false;
 for(const fn of queued.splice(0))fn();await new Promise(resolve=>setImmediate(resolve));
 assert.equal($('priorBuild').hidden,false);assert.equal($('pack').disabled,false);
 change([picture(0),picture(180)]);$('generate').onclick();
 assert.equal($('confirmDialog').open,true);$('yes').onclick();
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal($('notice').dataset.error,'true','A collinear rebuild should fail');
 assert.equal($('pack').disabled,false,'Failed rebuild blocked old model export');
 await $('pack').onclick();
 assert.deepEqual(NPCCostumes.decode(await exports[3].arrayBuffer()).model.positions,held.positions);
 $('restoreSource').onclick();$('noop').onclick();assert.equal($('priorBuild').hidden,false);
 $('restoreSource').onclick();$('yes').onclick();
 assert.equal(current,frames);assert.equal($('priorBuild').hidden,true);
 assert.equal($('resolution').value,'56');assert.equal($('strict').checked,false);
 assert.equal(Number($('waist').value),100);assert.equal($('undo').disabled,false);
 assert.equal($('asPlayer').disabled,false);
 $('undo').onclick();await $('pack').onclick();
 assert.deepEqual(NPCCostumes.decode(await exports[4].arrayBuffer()).model.positions,saved.positions);
 // A finished packet has no source plates. Its first sculpt must continue
 // to use the baked UVs even if the previous model had live references.
 await $('files').onchange({target:{files:[exports[1]]}});draw();
 assert.equal($('projection').disabled,true);sculpt();
 assert.equal(draw().hasDye[0],1);
 gpu.emit('pointerdown',{clientX:239,clientY:300});gpu.emit('pointerup',{clientX:239,clientY:300});draw();
 change([]);assert.equal($('pack').disabled,false);
 await $('pack').onclick();
 const sculpted=NPCCostumes.decode(await exports[5].arrayBuffer()).model;
 assert.equal(sculpted.atlas.width,1024);
 assert.notDeepEqual(sculpted.positions,saved.positions);
 $('restoreSource').onclick();$('yes').onclick();assert.equal($('undo').disabled,false);
 assert.equal($('projection').disabled,true);
 change([picture(0),picture(90)]);$('generate').onclick();$('yes').onclick();
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal($('priorBuild').hidden,true);assert.equal($('undo').disabled,true);
 assert.equal($('projection').disabled,false);assert.equal(draw().vpCount[0],2);
 if(project){
  // A live projection must keep its own calibration and sculpting flow.
  assert.equal($('jawFit').disabled,true);
  const open=async model=>{
   const bytes=NPCCostumes.encode(model,'合成测试');
   await $('files').onchange({target:{files:[new Blob([bytes])]}});draw();
   return bytes
  };
  const save=async()=>{
   const count=exports.length;await $('pack').onclick();
   assert.equal(exports.length,count+1,$('notice').textContent);
   return NPCCostumes.decode(await exports.at(-1).arrayBuffer()).model
  };
  const stamp=(x=240,y=327)=>{
   gpu.emit('pointerdown',{clientX:x,clientY:y});
   gpu.emit('pointerup',{clientX:x,clientY:y});draw()
  };
  await open(fixture({}).model);assert.equal($('jawFit').disabled,true);
  const clean=fixture({atlas:true,gap:false}).model;
  await open(clean);assert.equal($('jawFit').disabled,false);
  await $('jawFit').onclick();assert.equal($('jawVersions').hidden,true);
  assert.match($('jawHint').textContent,/保留原模型/);
  assert.deepEqual((await save()).positions,clean.positions);
  const original=fixture({atlas:true}).model;
  await open(original);sculpt();stamp();
  const first=await save();assert.notDeepEqual(first.positions,original.positions);
  stamp(247,323);
  assert.equal($('undo').disabled,false);
  // A cancelled operation must not reset the current tool or history.
  defer=true;const cancelled=$('jawFit').onclick();$('cancel').onclick();defer=false;
  for(const fn of queued.splice(0))fn();await cancelled;
  assert.equal($('jawVersions').hidden,true);assert.equal($('undo').disabled,false);
  await $('jawFit').onclick();assert.equal($('jawVersions').hidden,false,$('notice').textContent);
  assert.equal(draw().hasDye[0],1);assert.equal($('undo').disabled,false);
  assert.equal($('label').value,'合成测试·修整');
  $('label').value='新版本';
  const after=await save();
  assert.notDeepEqual(after.atlas.pixels,original.atlas.pixels);assert.deepEqual(after.atlas.uv,original.atlas.uv);
  $('exit').onclick();assert.equal($('confirmDialog').open,true,'the other unexported version must be guarded');
  $('noop').onclick();
  $('undo').onclick();assert.equal(draw().hasDye[0],1);
  assert.equal($('label').value,'合成测试');
  assert.equal($('redo').disabled,false);assert.equal($('undo').disabled,false);
  const before=await save();assert.deepEqual(before.atlas.pixels,original.atlas.pixels);
  assert.notDeepEqual(before.positions,after.positions);assert.notDeepEqual(before.positions,first.positions);
  $('redo').onclick();draw();assert.deepEqual((await save()).positions,after.positions);
  assert.equal($('label').value,'新版本');
  sculpt();stamp(236,333);const another=await save();
  assert.notDeepEqual(another.positions,after.positions);
  $('jawBefore').onclick();draw();$('undo').onclick();draw();
  assert.deepEqual((await save()).positions,first.positions,'original brushes were lost');
  $('jawAfter').onclick();draw();assert.deepEqual((await save()).positions,another.positions);
  $('undo').onclick();draw();assert.deepEqual((await save()).positions,after.positions);
  change([]);assert.equal($('jawBefore').disabled,true);
  $('restoreSource').onclick();$('yes').onclick();assert.equal($('jawBefore').disabled,false);
  $('jawBefore').onclick();draw();assert.deepEqual((await save()).positions,first.positions);
  await open(clean);assert.equal($('jawVersions').hidden,true);assert.equal($('undo').disabled,true);
  console.log('PASS finished-packet jaw repair, skip, cancellation, two independent stroke histories, rollback and export.')
 }
 events.pagehide({persisted:false});assert.equal(gpu.ids.size,0)
}
(async()=>{
 await sequence('glb',true);await sequence('pack',false);
 console.log('PASS workshop: export before sculpting, retain edits and textures across failed rebuilds, restore inputs, undo and re-import.')
})().catch(error=>{console.error(error);process.exitCode=1});
