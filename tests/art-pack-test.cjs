'use strict';
// Deliberately synthetic tiny geometry exercises the interchange gate only.
// It is not a character, a scene, a render, or an accepted artwork.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict'),{createHash}=require('node:crypto');
const {openStore}=require('../server/store.cjs'),{verify,select,bones,clips}=require('../tools/art-packs/verify.cjs'),{hash}=require('../server/art-target.cjs');
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'hy-art-pair-')),dir=path.join(tmp,'pack');fs.mkdirSync(dir);let s;
const sha=b=>createHash('sha256').update(b).digest('hex');
function fixture(target,style,kind,opts={}){
 const j={asset:{version:'2.0'},scene:0,scenes:[{nodes:[]}],nodes:[],meshes:[],buffers:[{byteLength:0}],bufferViews:[],accessors:[],materials:[{pbrMetallicRoughness:{baseColorTexture:{index:0}},normalTexture:{index:0}}],textures:[{source:0}],images:[]};
 let parts=[],offset=0;
 const block=b=>{const n=j.bufferViews.length;j.bufferViews.push({buffer:0,byteOffset:offset,byteLength:b.length});parts.push(b);const pad=(-b.length)&3;if(pad)parts.push(Buffer.alloc(pad));offset+=b.length+pad;return n};
 const acc=(values,type,componentType)=>{const dims={SCALAR:1,VEC2:2,VEC3:3,VEC4:4,MAT4:16},size=componentType===5126?4:componentType===5123?2:1,b=Buffer.alloc(values.length*size);values.forEach((x,i)=>componentType===5126?b.writeFloatLE(x,i*4):componentType===5123?b.writeUInt16LE(x,i*2):b.writeUInt8(x,i));const n=j.accessors.length;j.accessors.push({type,componentType,count:values.length/dims[type],bufferView:block(b)});return n};
 const add=(o,root=true)=>{const i=j.nodes.length;j.nodes.push(o);if(root)j.scenes[0].nodes.push(i);return i};
 const img=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aQYkAAAAASUVORK5CYII=','base64');j.images.push({mimeType:'image/png',bufferView:block(img)});
 const h=target.actor.heightCm/100,real=style==='real',isChar=kind==='character',b=target.scene.bound;
 let pos=isChar?[-.1,0,0,.1,0,0,0,h*.45,.05,-.1,h*.6,0,.1,h*.7,0,0,h+(opts.extraHeight??0),.03]:[-b,0,-b,b,0,-b,b,0,b,-b,0,b];
 const n=pos.length/3,p={attributes:{POSITION:acc(pos,'VEC3',5126),NORMAL:acc(Array.from({length:n},()=>[0,1,0]).flat(),'VEC3',5126),TEXCOORD_0:acc(Array.from({length:n},()=>[0,0]).flat(),'VEC2',5126)},indices:acc(isChar?[0,1,2,3,4,5]:[0,1,2,0,2,3],'SCALAR',5123),material:0};
 j.meshes.push({primitives:[p]});
 if(isChar){
  add({mesh:0,skin:0});
  const shift=opts.restShift??[0,0,0], angle=opts.restRotation??0, c=Math.cos(angle),d=Math.sin(angle);
  const joints=bones.map(name=>add({name,translation:name==='hips'?shift:[0,0,0],...(name==='hips'&&angle?{rotation:[0,0,Math.sin(angle/2),Math.cos(angle/2)]}:{})},name==='hips'));
  const parent={spine:'hips',head:'spine',leftUpperArm:'spine',rightUpperArm:'spine',leftLowerArm:'leftUpperArm',rightLowerArm:'rightUpperArm',leftHand:'leftLowerArm',rightHand:'rightLowerArm',leftUpperLeg:'hips',rightUpperLeg:'hips',leftLowerLeg:'leftUpperLeg',rightLowerLeg:'rightUpperLeg',leftFoot:'leftLowerLeg',rightFoot:'rightLowerLeg'};
  for(const [a,b] of Object.entries(parent)){const i=joints[bones.indexOf(b)];(j.nodes[i].children??=[]).push(joints[bones.indexOf(a)])}
  p.attributes.JOINTS_0=acc(Array.from({length:n},(_,i)=>[i,0,0,0]).flat(),'VEC4',5121);
  p.attributes.WEIGHTS_0=acc(Array.from({length:n},()=>[opts.badWeight?.8:1,0,0,0]).flat(),'VEC4',5126);
  const restInverse=opts.rebind?[c,-d,0,0,d,c,0,0,0,0,1,0,-c*shift[0]-d*shift[1],d*shift[0]-c*shift[1],-shift[2],1]:[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1];
  j.skins=[{joints,inverseBindMatrices:acc(Array.from({length:joints.length},()=>restInverse).flat(),'MAT4',5126)}];
  add({name:'hy-head-top',translation:[0,h,0]});add({name:'hy-chin',translation:[0,h-h/(opts.badRatio?2:real?7.5:4),0]});
  const ti=acc([0,1],'SCALAR',5126),ot=acc([0,0,0,0,.05,0],'VEC3',5126);
  const motions={idle:['spine'],walk:['leftUpperLeg','rightUpperLeg'],turn:['hips'],talk:['head']};
  j.animations=clips.filter(c=>!opts.missingClip||c!=='walk').map(name=>({name,channels:motions[name].map(n=>({sampler:0,target:{node:joints[bones.indexOf(n)],path:'translation'}})),samplers:[{input:ti,output:ot,interpolation:'LINEAR'}]}));
 }else{add({mesh:0});for(const a of target.scene.anchors)add({name:a.id,translation:[a.x+(opts.drift??0),0,a.z]})}
 j.extras={fixtureOnly:true,style,kind};if(opts.external)j.images[0].uri='https://example.invalid/a.png';j.buffers[0].byteLength=offset;
 let js=Buffer.from(JSON.stringify(j));js=Buffer.concat([js,Buffer.alloc((-js.length)&3,32)]);const bin=Buffer.concat(parts),out=Buffer.alloc(28+js.length+bin.length);out.write('glTF');out.writeUInt32LE(2,4);out.writeUInt32LE(out.length,8);out.writeUInt32LE(js.length,12);out.write('JSON',16);js.copy(out,20);out.writeUInt32LE(bin.length,20+js.length);out.write('BIN\0',24+js.length);bin.copy(out,28+js.length);return out;
}
try{
 s=openStore(path.join(tmp,'world.sqlite'));const w=s.create({era:'tang',seed:618729,role:'merchant',sceneMode:'town',playRulesVersion:1}),a=s.scene(w.id,0,0).actors.find(a=>a.age>=18),t=s.artTarget(w.id,a.id);
 assert.equal(t.actor.personId,a.id);assert.equal(t.actor.heightCm,a.appearance.heightCm);const {targetHash,...core}=t;assert.equal(hash(core),targetHash);
 assert.deepEqual(s.snapshot(w.id),w);assert.throws(()=>s.artTarget(w.id,'n999999g0'),/视线/);
 const manifest={schema:1,targetHash,styles:{q:{},real:{}}};
 function put(style,kind,opts={}){const file=style+'-'+kind+'.glb',b=fixture(t,style,kind,opts);fs.writeFileSync(path.join(dir,file),b);manifest.styles[style][kind]={file,sha256:sha(b),source:{license:'project-original',citation:'synthetic test only',attribution:'test fixture'}}}
 function save(){fs.writeFileSync(path.join(dir,'pack.json'),JSON.stringify(manifest))}
 for(const st of ['q','real'])for(const k of ['scene','character'])put(st,k);save();
 const v=verify(dir,t);assert(v.technicalPass&&!v.artisticAccepted);assert.equal(v.styles.q.character.headBodyRatio,4);assert.equal(v.styles.real.character.headBodyRatio,7.5);assert.equal(v.styles.q.scene.anchors,t.scene.anchors.length);
 assert.equal(select(v,'q',require('../art/accepted.json')).ready,false);assert.equal(select(v,'real',{schema:1,accepted:[]}).ready,false);assert.throws(()=>select(v,'anime',{schema:1,accepted:[]}));
 const admitted={schema:1,accepted:[{targetHash,packHash:v.packHash,reviewed:true}]};assert.equal(select(v,'q',admitted).assets.character.sha256,manifest.styles.q.character.sha256);assert.equal(select(v,'real',admitted).assets.scene.sha256,manifest.styles.real.scene.sha256);
 for(const [st,k,opts,re] of [['q','scene',{drift:.2},/anchor drift/],['real','character',{badWeight:true},/weights/],['real','character',{extraHeight:.2},/height/],['q','character',{badRatio:true},/head\/body/],['q','character',{missingClip:true},/missing/],['q','scene',{external:true},/external/]]){put(st,k,opts);save();assert.throws(()=>verify(dir,t),re);put(st,k);save()}
 // A 32 cm stale neutral bind must not pass merely because bounds and
 // joint names are unchanged. Correctly recomputed rigid transforms pass.
 for(const opt of [{restShift:[.20,.25,0]},{restRotation:.4}]){
  put('q','character',opt);save();assert.throws(()=>verify(dir,t),/rest inverse bind/);
  put('q','character',{...opt,rebind:true});save();assert(verify(dir,t).styles.q.character.restBind.translationErrorM<.00001);
 }
 put('q','character');save();
 const m=manifest.styles.real.character;manifest.styles.real.character={...m,sha256:'0'.repeat(64)};save();assert.throws(()=>verify(dir,t),/hash/);manifest.styles.real.character=m;save();
 manifest.styles.anime={};save();assert.throws(()=>verify(dir,t),/exactly/);delete manifest.styles.anime;save();
 const t2=structuredClone(t);t2.scene.anchors[0].x++;assert.throws(()=>verify(dir,t2),/digest/);
 const old=manifest.styles.q.scene.file;manifest.styles.q.scene.file='../q-scene.glb';save();assert.throws(()=>verify(dir,t),/basename/);manifest.styles.q.scene.file=old;save();
 console.log(JSON.stringify({targetHash,styles:['q','real'],actorHeightCm:t.actor.heightCm,geometryAnchors:t.scene.anchors.length,verifiedGlb:true,rigAndAnimationChecks:true,artisticAccepted:false,negativeCases:12,worldUnchanged:true}));
}finally{s?.close();fs.rmSync(tmp,{recursive:true,force:true})}
