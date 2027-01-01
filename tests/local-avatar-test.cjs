'use strict';
// No real files, settings or browser databases are imported by the tests.
// Each library gets a fresh realm with an in-memory IndexedDB stand-in.
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
const root=[path.resolve(__dirname,'..'),process.cwd()].find(d=>fs.existsSync(path.join(d,'src/core/npc-costumes.js')));
const file=path.join(__dirname,'local-avatar.js');
const moduleSource=fs.readFileSync(fs.existsSync(file)?file:path.join(root,'src/core/local-avatar.js'),'utf8');
const wardrobe=fs.readFileSync(path.join(root,'src/core/npc-costumes.js'),'utf8');
const previousFetch=globalThis.fetch;
globalThis.fetch=()=>{network++;throw Error('Network disabled')};
const read=Function(wardrobe+';return NPCCostumes')();
let seed=123456,network=0;
const random={getRandomValues(a){
 // Per-call deterministic fixture, unrelated to the input model.
 for(let i=0;i<a.length;i++){seed=Math.imul(seed,1664525)+1013904223>>>0;a[i]=seed>>>24}
 return a
}};
function library(idb,crypto=random){
 const blocked=()=>{network++;throw Error('Network disabled')};
 return Function('indexedDB','crypto','fetch','localStorage','window',
  wardrobe+'\n'+moduleSource+';return LocalAvatar')(idb,crypto,blocked,undefined,{fetch:blocked})
}
function fixture(){
 const databases=new Map(),calls=[];
 const clone=x=>x===undefined?undefined:structuredClone(x);
 const owner={calls,databases,blocked:false,fail:false,open(name){
  calls.push(name);if(owner.blocked)throw Error('database denied');
  let db=databases.get(name);const fresh=!db;
  if(!db){
   const stores=new Map(),keys=new Map();
   db={stores,transaction(names,mode){
    const operations=[];
    const tx={objectStore(name){
     assert(names.includes(name));
     const queue=(op,k,value)=>{
      const request={};operations.push({name,request,op,k,value:clone(value)});return request
     };
     return {
      get:k=>queue('get',k),getAll:()=>queue('getAll'),
      add:(obj,k=obj[keys.get(name)])=>queue('add',k,obj),delete:k=>queue('delete',k)
     }
    },abort(){tx.cancelled=true}};
    queueMicrotask(()=>{
     const shadow=new Map([...stores].map(([k,v])=>[k,new Map(v)]));
     for(const {name,request:r,op,k,value} of operations){
      const m=shadow.get(name);
      if(op==='get')r.result=clone(m.get(k));
      else if(op==='getAll')r.result=clone([...m.values()]);
      else if(op==='add'){
       if(m.has(k)){
        tx.error=r.error=Object.assign(Error('key used'),{name:'ConstraintError'});
        r.onerror?.();tx.onabort?.();return
       }
       m.set(k,value);r.result=k
      }else if(op==='delete')m.delete(k);
      r.onsuccess?.()
     }
     if(tx.cancelled||owner.fail&&mode==='readwrite'){
      tx.error=Error('quota');tx.onabort?.();return
     }
     if(mode==='readwrite')for(const [k,m] of shadow)stores.set(k,m);
     tx.oncomplete?.()
    });
    return tx
   },createObjectStore(name,options={}){keys.set(name,options.keyPath);stores.set(name,new Map())},
   objectStoreNames:{contains:k=>stores.has(k)},close(){}};
   databases.set(name,db)
  }
  const r={result:db};queueMicrotask(()=>{if(fresh)r.onupgradeneeded?.();r.onsuccess?.()});return r
 }};
 return owner
}
function packet(version=1){
 // Three-dimensional, closed five-point standing mesh with a UV seam.
 const model={positions:Float32Array.of(-.174,0,-.11,.174,0,-.11,.156,0,.181,-.156,0,.181,0,1.716,0),
  normals:Float32Array.of(-1,0,0,1,0,0,0,0,1,0,0,1,0,1,0),
  colors:Uint8Array.of(20,40,50,50,20,20,80,70,70,39,41,57,210,140,120),
  indices:Uint32Array.of(0,1,2,2,3,0,1,0,4,2,1,4,3,2,4,0,3,4),
  stats:{source:'hidden-source.png'},reference:{path:'/private/path'},name:'not exported'};
 if(version===2){
  const count=model.indices.length,uv=new Float32Array(2*count),pixels=new Uint8Array(4*1024*1024);
  for(let i=0;i<count;i++){uv[i*2]=i/count;uv[i*2+1]=1-i/count}
  pixels.set([159,82,43,255],0);pixels.set([120,76,81,255],pixels.length-4);
  model.atlas={width:1024,height:1024,uv,pixels,indices:Uint32Array.from(model.indices,(_,i)=>i),source:model.indices.slice()}
 }
 return read.encode(model,version===1?'本体甲':'本体乙')
}
const bytes=(a,b)=>assert(Buffer.from(a).equals(Buffer.from(b)));
function metadata(m){
 assert(!Object.hasOwn(m,'model'));assert(!Object.hasOwn(m,'positions'));assert(!Object.hasOwn(m,'atlas'));
 assert(!Object.hasOwn(m,'reference'));assert(!Object.hasOwn(m,'source'));
 assert(!JSON.stringify(m).includes('private'));assert(JSON.stringify(m).length<512)
}
async function firstImport(){
 const db=fixture(),a=library(db),b=library(db);
 assert.deepEqual(await a.list(),[]);
 const v1=packet(),v2=packet(2);
 const padded=new Uint8Array(v1.byteLength+300);padded.fill(115);padded.set(new Uint8Array(v1),33);
 const pending=a.save(padded.subarray(33,33+v1.byteLength));padded.fill(0);
 const first=await pending,second=await a.save(v2);
 assert(first.persistent&&second.persistent);
 assert(a.valid(first.id)&&a.valid(second.id));assert.notEqual(first.id,second.id);
 assert.equal(first.label,'本体甲');assert.equal(second.label,'本体乙');
 assert.equal(first.textureSize,0);assert.equal(second.textureSize,1024);
 assert.equal(first.triangles,6);assert.equal(first.vertices,5);assert(Math.abs(first.height-1.716)<1e-5);
 assert.equal(first.bytes,v1.byteLength);assert.equal(second.bytes,v2.byteLength);
 assert.deepEqual(first.model,read.decode(v1).model);assert.deepEqual(second.model,read.decode(v2).model);
 assert.strictEqual(a.lookup(first.id),first);assert.equal(b.lookup(second.id),null);
 const all=await b.list();assert.equal(all.length,2);all.forEach(metadata);
 all[0].label='被改动';assert(!(await a.list()).some(m=>m.label==='被改动'));
 assert.equal(b.lookup(second.id),null,'listing metadata loaded a mesh');
 const restored=await b.get(second.id);
 assert.deepEqual(restored,second);assert.strictEqual(b.lookup(second.id),restored);
 const blob=await b.exportFile(restored.id);assert(blob instanceof Blob);
 const encoded=await blob.arrayBuffer();bytes(encoded,v2);bytes(await (await b.exportFile(first.id)).arrayBuffer(),v1);
 assert(!Buffer.from(encoded).includes(second.id));assert(!Buffer.from(encoded).includes(second.revision));
 const clone=await a.save(v1);assert.notEqual(first.id,clone.id);assert.notEqual(first.revision,clone.revision);
 assert(db.calls.every(name=>name==='hundred-years-local-avatars-v1'));
 assert.equal(db.databases.size,1);
 await assert.rejects(b.rebind(first.id,v2));await assert.rejects(b.temporary(first.id,v2));
 assert.equal((await b.get(first.id)).label,'本体甲');
 const [keyStore]=db.databases.values();
 assert.deepEqual([...keyStore.stores.keys()].sort(),['geometry','manifest']);
 const stored=keyStore.stores.get('geometry').get(first.id);
 assert(stored instanceof ArrayBuffer);bytes(stored,v1);
 assert.equal(await b.remove(first.id),true);assert.equal(await b.remove(first.id),false);
 assert.equal(await a.get(first.id),null);assert.equal(a.lookup(first.id),null);await assert.rejects(a.exportFile(first.id));
 const rebound=await a.rebind(first.id,v2);assert.equal(rebound.id,first.id);assert.notEqual(rebound.revision,first.revision);
 assert.equal((await b.get(first.id)).textureSize,1024);
 assert(await a.remove(first.id));await b.list();assert.equal(b.lookup(first.id),null);
 console.log('PASS: v1/v2, private buffer copy, metadata, two-page reload, removal, rebind and portable byte-identical export.')
}
async function temporary(){
 const id='look-'+'45'.repeat(16),v1=packet(),v2=packet(2);
 const db=fixture(),a=library(db),b=library(db);
 const result=await a.temporary(id,v1);assert(!result.persistent);
 assert.equal(a.lookup(id).id,id);assert.equal(await b.get(id),null);assert.equal((await a.list()).length,1);
 const other=await b.rebind(id,v2);assert(other.persistent);
 assert.equal((await a.get(id)).textureSize,0);
 // Removing a temporary link must not remove a persistent version made
 // independently by another page in the meantime.
 assert(await a.remove(id));assert.equal((await a.get(id)).textureSize,1024);
 await assert.rejects(a.temporary(id,v1));assert(await b.remove(id));
 const lock=fixture();lock.fail=true;
 const limited=library(lock),local=await limited.save(v2);
 assert(!local.persistent);assert.deepEqual(local.model,read.decode(v2).model);
 assert.equal((await library(lock).list()).length,0,'failed transaction committed part of a model');
 bytes(await (await limited.exportFile(local.id)).arrayBuffer(),v2);
 lock.fail=false;
 const saved=await limited.save(v1);lock.fail=true;
 await assert.rejects(limited.remove(saved.id));
 assert((await limited.get(saved.id)).persistent);lock.fail=false;assert(await limited.remove(saved.id));
 for(const idb of [undefined,{open(){throw Error('policy')}}]){
  const offline=library(idb),row=await offline.save(v1);
  assert(!row.persistent);assert.deepEqual((await offline.get(row.id)).model,row.model);
  assert.equal(offline.lookup(row.id).id,row.id);
  assert.equal((await offline.list()).length,1);
  bytes(await (await offline.exportFile(row.id)).arrayBuffer(),v1);
  assert(await offline.remove(row.id));assert.equal(offline.lookup(row.id),null);
  const use=await offline.rebind(id,v1);assert(!use.persistent);assert.equal(use.id,id)
 }
 console.log('PASS: temporary relinking, blocked storage, failed transactions, one-tab isolation and export rescue.')
}
async function validation(){
 const db=fixture(),a=library(db),v1=packet();
 for(const bad of [null,true,42,{},'','../x','__proto__','look-'+('z'.repeat(32)),
    'look-'+('0'.repeat(31)),'look-'+('0'.repeat(32))+'\n','<img src=x>',new String('look-'+'1'.repeat(32))]){
  assert(!a.valid(bad));assert.equal(a.lookup(bad),null);assert.equal(await a.get(bad),null);
  assert.equal(await a.remove(bad),false);
  await assert.rejects(a.rebind(bad,v1));await assert.rejects(a.temporary(bad,v1));await assert.rejects(a.exportFile(bad))
 }
 assert.equal(db.calls.length,0);
 const broken=v1.slice(0);new Uint8Array(broken)[42]^=1;
 for(const data of [null,{},'file.hylook',[],new ArrayBuffer(0),v1.slice(0,-1),broken,new Uint8Array(64*1024*1024+1)]){
  await assert.rejects(a.save(data));
  await assert.rejects(a.rebind('look-'+'f'.repeat(32),data))
 }
 assert.equal(db.calls.length,0,'invalid file opened a database');
 assert.deepEqual(await a.list(),[]);
 await assert.rejects(library(undefined,{getRandomValues(){throw Error('random unavailable')}}).save(v1));
 const w=await a.save(v1),[store]=db.databases.values();
 new Uint8Array(store.stores.get('geometry').get(w.id))[42]^=1;
 const other=library(db);await assert.rejects(other.get(w.id));assert.equal(other.lookup(w.id),null);
 assert((await other.list()).find(m=>m.id===w.id).damaged);assert(await other.remove(w.id));
 const x=await a.save(v1),entry=store.stores.get('manifest').get(x.id);entry.label='<svg onload=bad>';
 const wrong=library(db);const meta=await wrong.list();
 assert(meta[0].damaged);assert(!JSON.stringify(meta).includes('<svg'));
 await assert.rejects(wrong.get(x.id));assert(await wrong.remove(x.id));assert.deepEqual(await wrong.list(),[]);
 const small=packet(),id='look-'+'06'.repeat(16),res=await Promise.allSettled([a.rebind(id,small),other.rebind(id,small)]);
 assert.equal(res.filter(x=>x.status==='fulfilled').length,1);
 assert.equal(res.filter(x=>x.status==='rejected').length,1);
 assert.equal((await a.get(id)).label,'本体甲');
 console.log('PASS: strict asset IDs, invalid packets, storage corruption, safe metadata, concurrent association and idempotent deletion.')
}
async function eviction(){
 const db=fixture(),a=library(db),v1=packet(),rows=[];
 for(let k=0;k<7;k++)rows.push(await a.save(v1));
 assert.equal((await a.list()).length,7);assert(!a.lookup(rows[0].id));
 const restored=await a.get(rows[0].id);assert.equal(restored.revision,rows[0].revision);assert(a.lookup(rows[0].id));
 const v2=packet(2),person=library(db),npc=Function('indexedDB',wardrobe+';return NPCCostumes')(undefined);
 const config={era:'tang',seed:618729,environment:'都城'},actor={id:'p0',age:25,job:4};
 const installed=await npc.installPacket(config,actor,v2);
 const body=await person.save(await (await npc.pack(installed.key)).arrayBuffer());
 assert.equal(body.textureSize,1024);assert.notEqual(body.id,installed.key);
 assert.deepEqual(body.model,installed.model);
 assert(await person.remove(body.id));assert(npc.has(config,actor));
 assert.deepEqual(npc.lookup(config,actor).model,installed.model);
 assert(!/\b(?:fetch|XMLHttpRequest|navigator|localStorage|sessionStorage|Research|postMessage|sendBeacon|WebSocket)\b/.test(moduleSource));
 assert.equal(network,0);
 console.log('PASS: bounded live cache, restoration and independent use of the same file by player and NPC.')
}
async function worldRoundTrip(){
 const {make,fitCurrentCheck}=require(path.join(root,'tests/social-integration.cjs'));
 const tick=()=>new Promise(resolve=>setImmediate(resolve));
 const enabled=make({consent:false}),a=enabled.app;
 const selected=await a.LocalAvatar.save(packet(2));
 assert(!a.Research.allowed&&!a.Research.active&&!a.state);
 const cfg={era:'tang',year:618,lat:34.26,lon:108.94,place:'长安里坊',mode:'body',role:'artisan',memory:false,
  system:'',environment:'都城',seed:618729,weights:[30,20,15,15,10,5,3,2,0],worldVersion:1,
  avatar:'workshop',localLook:selected.id,playerName:'江月'};
 assert.equal(a.checkConfig(cfg),'');
 for(const c of [{...cfg,mode:'soul'},{...cfg,localLook:'file:///unsafe'},{...cfg,localLook:null},
   {...cfg,localLook:selected},{...cfg,character:a.TravelerProfile.reference(1)},
   {...cfg,avatar:'custom',character:a.TravelerProfile.reference(1),playerName:undefined}])assert(a.checkConfig(c));
 const state=a.Sim.create(cfg),initial=fitCurrentCheck(a,{version:'hy-1',name:'造型测试',config:state.config,events:[],clock:9,
  camera:[0,13.5,-.13,-.065],goal:'grow',speed:1,digest:a.fingerprint(state)});
 a.openPacket(initial);assert.equal(a.modal,'study');assert(!a.state);
 enabled.button('participate');await tick();a.frame();
 assert.equal(a.AvatarLibrary.current.id,selected.id);assert(a.TravelerView.modern());
 const view=enabled.view().travelers;assert.equal(view.length,1);
 assert(view[0].costume&&view[0].selfCamera);assert(view[0].mesh.key.includes(selected.revision));
 assert(Math.abs(view[0].scale-selected.height/1.74)<1e-6);assert(!view[0].wardrobe);
 a.TravelerView.switchTo(3);a.frame();assert.equal(enabled.view().travelers[0].wardrobe.width,1024);
 a.apply('farm');a.apply('work');const saved=enabled.snapshot(),serialized=JSON.stringify(saved);
 assert.equal(saved.config.localLook,selected.id);assert.deepEqual(a.verify(saved),a.state);
 // The shared controller fixture returns the same deterministic number
 // for every random draw, so its revision can be a substring of the ID.
 assert(!serialized.includes(selected.label)&&!serialized.replaceAll(selected.id,'').includes(selected.revision));
 for(const field of ['atlas','uv','geometry','positions','normals','indices','pixels','localModel'])
  assert(!serialized.includes('"'+field+'":'),field+' was embedded in the save');
 assert(!JSON.stringify(a.Research.review()).includes(selected.id));assert(!JSON.stringify(a.Research.review()).includes(selected.label));
 assert(!a.Research.review().some(r=>r.kind===3),'imported body counted as a manually created character card');
 const fallback=make();fallback.app.openPacket(saved);await tick();
 assert.equal(fallback.app.modal,'missingLook');assert(!fallback.app.state);
 fallback.button('skipLook');await tick();fallback.app.frame();
 assert.equal(fallback.app.AvatarLibrary.current,null);assert.equal(fallback.app.state.config.localLook,selected.id);
 assert(!fallback.view().travelers.some(w=>w.costume));
 assert.deepEqual(fallback.app.Sim.score(fallback.app.state),a.Sim.score(a.state));
 assert.equal(fallback.snapshot().digest,saved.digest);
 const linked=make(),b=linked.app;b.openPacket(saved);await tick();
 assert.equal(b.modal,'missingLook');
 const replacement=await b.LocalAvatar.rebind(selected.id,packet(1));b.AvatarLibrary.resume(replacement);
 await tick();b.frame();assert.equal(b.AvatarLibrary.current.label,'本体甲');
 assert.equal(b.state.config.localLook,selected.id);assert.equal(linked.snapshot().digest,saved.digest);
 assert.deepEqual(b.Sim.score(b.state),a.Sim.score(a.state));
 linked.button('fork:1');await tick();b.frame();
 assert.equal(b.ops.length,1);assert.equal(b.state.config.localLook,selected.id);
 assert.equal(b.AvatarLibrary.current.id,selected.id);
 assert.deepEqual(b.verify(linked.snapshot()),b.state);assert.equal(JSON.stringify(saved),serialized);
 const other={...cfg,era:'han',seed:617,year:184};
 const fresh=a.Sim.create(other);
 a.openPacket(fitCurrentCheck(a,{...initial,config:fresh.config,digest:a.fingerprint(fresh)}));
 await tick();a.frame();assert.equal(a.state.config.era,'han');
 assert.equal(a.AvatarLibrary.current.id,selected.id);
 assert(!JSON.stringify(enabled.snapshot()).includes(selected.label));
 console.log('PASS: no implicit permission, local reference only, missing-file fallback, model swap, replay, fork and another era.')
}
(async()=>{await firstImport();await temporary();await validation();await eviction();await worldRoundTrip();assert.equal(network,0)})()
 .catch(error=>{console.error(error.stack?.slice(0,1500));process.exitCode=1}).finally(()=>{globalThis.fetch=previousFetch});
