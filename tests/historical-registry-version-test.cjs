'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{createHash}=require('node:crypto'),{DatabaseSync}=require('node:sqlite'),M=require('../server/model.cjs'),G=require('../server/global.cjs'),P=require('../server/people.cjs'),{openStore}=require('../server/store.cjs');
const old=G.registry(M.ChronicleLives,1),expanded=G.registry(M.ChronicleLives,2),addition=require('../server/extended-scopes.cjs');
assert.equal(old.length,204);assert.equal(expanded.length,418);assert.deepEqual(expanded.slice(0,old.length),old);
assert.equal(new Set(expanded.map(p=>p.id)).size,expanded.length);assert.equal(new Set(expanded.map(p=>p.name)).size,expanded.length);
assert.equal(new Set(expanded.filter(p=>p.qid).map(p=>p.qid)).size,expanded.filter(p=>p.qid).length);
for(const p of addition){for(const w of p.windows){assert(Number.isSafeInteger(w.from)&&Number.isSafeInteger(w.to)&&w.from!==0&&w.to!==0&&w.from<=w.to&&w.geography&&w.role&&w.channel&&w.evidence.url.startsWith('https://'));}if(p.qid)assert.equal(P.person(p.qid).documentedScopeId,p.id)}
const at=(year,id,v=2)=>G.atYear(M.ChronicleLives,year,v).find(x=>x.id===id);
assert(at(618,'hist-japan-suiko'));assert(!at(618,'hist-japan-suiko',1));assert(at(644,'hist-japan-kogyoku-saimei'));assert(!at(650,'hist-japan-kogyoku-saimei'));assert(at(658,'hist-japan-kogyoku-saimei'));assert(!at(760,'hist-japan-koken-shotoku'));assert(at(768,'hist-japan-koken-shotoku'));
assert(at(1383,'hist-japan-go-kameyama').documentedScopes[0].geography.includes('南朝'));assert(at(1383,'hist-japan-go-komatsu').documentedScopes[0].geography.includes('北朝'));assert(at(1393,'hist-japan-go-komatsu').documentedScopes[0].geography.includes('室町'));assert(!at(1393,'hist-japan-go-kameyama'));
for(const p of addition.filter(p=>p.id.startsWith('hist-art-'))){const w=p.windows[0];assert.equal(w.from,w.to);assert(at(w.from,p.id));assert(!at(w.from+1,p.id));assert(!at(w.from-1,p.id));}
assert.equal(G.coverage(M.ChronicleLives,M.starts,1).attestedPersons,14);assert.equal(G.coverage(M.ChronicleLives,M.starts,2).attestedPersons,19);
const d=fs.mkdtempSync(path.join(os.tmpdir(),'hy-version-')),file=path.join(d,'db.sqlite');let store,db;
try{
 store=openStore(file);const fresh=store.create({era:'tang',seed:618729});assert.equal(fresh.global.historicalRegistryVersion,2);assert.equal(fresh.global.namedDocumented.length,13);
 // Construct an initial pre-v2 fixture, using the exact original configuration
 // and state hash contract. This only edits the newly created test database.
 const legacy=store.create({era:'tang',seed:618729});store.close();store=null;
 db=new DatabaseSync(file);const row=db.prepare('SELECT config FROM worlds WHERE id=?').get(legacy.id),cfg=JSON.parse(row.config);delete cfg.historicalRegistryVersion;
 const runtime=M.runtime(cfg),hash=createHash('sha256').update(JSON.stringify({s:runtime.s,hour:runtime.hour})).digest('hex');
 db.prepare('UPDATE worlds SET config=?,state_hash=? WHERE id=?').run(JSON.stringify(cfg),hash,legacy.id);
 db.prepare('UPDATE world_points SET state_hash=? WHERE world=? AND revision=0').run(hash,legacy.id);db.close();db=null;
 store=openStore(file);const a=store.snapshot(legacy.id),b=store.snapshot(fresh.id);
 assert.equal(a.stateHash,hash);assert.equal(a.global.historicalRegistryVersion,1);assert.equal(a.global.namedDocumented.length,12);assert.equal(b.global.historicalRegistryVersion,2);assert.equal(b.global.namedDocumented.length,13);
 assert.equal(a.global.population.total,b.global.population.total);assert.equal(a.global.population.background-b.global.population.background,1);
 assert.equal(b.global.population.reservedHistorical-a.global.population.reservedHistorical,1);
 const advance=store.mutate(legacy.id,{commandId:'legacy-tick',expectedRevision:0,kind:'clock',hours:1});
 assert.equal(advance.global.historicalRegistryVersion,1);
 const fork=store.fork(legacy.id,{expectedRevision:advance.revision,fromRevision:0,commandId:'legacy-fork',label:'旧名录版本'});
 assert.equal(fork.global.historicalRegistryVersion,1);assert.equal(fork.stateHash,a.stateHash);assert.deepEqual(fork.global.namedDocumented,a.global.namedDocumented);
 store.close();store=openStore(file);assert.deepEqual(store.snapshot(fork.id),fork);assert.deepEqual(store.snapshot(fresh.id),fresh);
 console.log(JSON.stringify({old:old.length,expanded:expanded.length,addition:addition.length,identityLinks:addition.filter(p=>p.qid).length,attested:19,oldTang:12,newTang:13,oldForkStable:true,restart:true,populationConserved:true}));
}finally{if(db)db.close();if(store)store.close();fs.rmSync(d,{recursive:true,force:true})}
