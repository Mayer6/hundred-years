'use strict';
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict'),{DatabaseSync}=require('node:sqlite'),{createServer}=require('../server/http.cjs');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'hy-points-')),file=path.join(dir,'world.sqlite');let server,base;
async function boot(){server=createServer(file);await new Promise(r=>server.listen(0,'127.0.0.1',r));base='http://127.0.0.1:'+server.address().port}
async function stop(){if(server){const s=server;server=null;await new Promise(r=>s.close(r))}}
async function req(u,body,code=200){const r=await fetch(base+u,body===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}),v=await r.json();assert.equal(r.status,code,JSON.stringify(v));return v}
const url=id=>'/v1/worlds/'+id;
const stateFields=x=>{const {id,revision,dimension,lineage,...rest}=x;return rest};
const cam=p=>({x:p.x,y:1.6,z:p.z+1.5,yaw:0,pitch:0,focal:2.5,aspect:.5});
async function capture(id){return {snapshot:await req(url(id)+'?region=3'),contacts:await req(url(id)+'/contacts?limit=200'),scene:await req(url(id)+'/scene?region=3'),exposures:await req(url(id)+'/exposures')}}
function compare(a,b){assert.deepEqual(stateFields(a.snapshot),stateFields(b.snapshot));assert.deepEqual(a.contacts,b.contacts);assert.deepEqual(a.exposures,b.exposures);const {revision,...old}=a.scene,{revision:rev,...now}=b.scene;assert.deepEqual(old,now)}
(async()=>{
 await boot();let p=await req('/v1/worlds',{era:'tang',seed:618729,role:'merchant'},201);const id=p.id,points=new Map();
 points.set(0,await capture(id));
 async function cmd(body,code=200){const result=await req(url(id)+'/commands',{expectedRevision:p.revision,commandId:'r'+(p.revision+1),...body},code);if(code===200){p=result;points.set(p.revision,await capture(id))}return result}
 const resident=(await req(url(id)+'/scene?region=3')).actors[0];
 await cmd({kind:'sight',region:3,camera:cam(resident)});
 await cmd({kind:'talk',personId:resident.id,camera:cam(resident)});
 const pendingPoint=p.revision;assert(p.messages.pending===3);
 await cmd({kind:'wait',days:1});const observedPoint=p.revision;assert(p.global.localExposure.uniqueEver>0);
 await cmd({kind:'aid',personId:resident.id});
 await cmd({kind:'relax',action:'cast',region:3});
 await cmd({kind:'act',action:'trade'});
 await cmd({kind:'wait',days:3600});
 const last=p.revision,baseline=await capture(id);
 const history=await req(url(id)+'/points');assert.equal(history.total,last+1);assert.equal(history.earliestRevision,0);assert.equal(history.latestRevision,last);
 const recorded=history.points.find(x=>x.revision===pendingPoint);assert.equal(recorded.stateHash,points.get(pendingPoint).snapshot.stateHash);
 // A rejected transaction does not leave a journal version.
 await cmd({kind:'act',action:'work',region:1000},400);assert.deepEqual(await req(url(id)+'/points'),history);
 const request={expectedRevision:last,fromRevision:pendingPoint,commandId:'fork-prior',label:'旧日交谈之后'};
 const child=await req(url(id)+'/forks',request,201);assert.equal(child.revision,0);assert.equal(child.lineage.revision,pendingPoint);assert.equal(child.lineage.hash,recorded.stateHash);
 const childState=await capture(child.id);compare(points.get(pendingPoint),childState);assert.equal((await req(url(child.id)+'/points')).total,1);
 const retry=await req(url(id)+'/forks',request,201);assert.equal(retry.id,child.id);
 await req(url(id)+'/forks',{...request,fromRevision:observedPoint},409);
 const progressed=await req(url(child.id)+'/commands',{expectedRevision:0,commandId:'child-wait',kind:'wait',days:1});
 assert.equal(progressed.effect.delivered,3);compare(points.get(observedPoint),await capture(child.id));
 const priorExposure=await req(url(id)+'/forks',{expectedRevision:last,fromRevision:observedPoint,commandId:'fork-exposure',label:'边缘影响已发生'},201);
 compare(points.get(observedPoint),await capture(priorExposure.id));
 const root=await req(url(id)+'/forks',{expectedRevision:last,fromRevision:0,commandId:'fork-begin',label:'最初来处'},201);compare(points.get(0),await capture(root.id));
 const nested=await req(url(child.id)+'/forks',{expectedRevision:1,fromRevision:0,commandId:'nested-prior',label:'再次分支'},201);compare(points.get(pendingPoint),await capture(nested.id));
 await req(url(id)+'/forks',{expectedRevision:last-1,fromRevision:0,commandId:'stale',label:'过期版本'},409);
 assert.deepEqual(await capture(id),baseline);
 await stop();await boot();assert.deepEqual(await capture(id),baseline);compare(points.get(observedPoint),await capture(child.id));compare(points.get(pendingPoint),await capture(nested.id));
 await stop();
 // Isolated synthetic pre-journal DB: data exists but history didn't.
 const db=new DatabaseSync(file);db.exec('PRAGMA foreign_keys=ON');for(const r of db.prepare("SELECT name FROM sqlite_master WHERE type='trigger' AND name LIKE 'hy_journal_%'").all())db.exec('DROP TRIGGER '+r.name);
 db.exec('DROP TABLE world_history; DROP TABLE world_points;');db.close();
 await boot();const migrated=await req(url(id)+'/points');assert.equal(migrated.earliestRevision,last);assert.equal(migrated.total,1);assert.deepEqual(await capture(id),baseline);
 await req(url(id)+'/forks',{expectedRevision:last,fromRevision:0,commandId:'unavailable',label:'缺记录'},409);
 const moved=await req(url(id)+'/commands',{expectedRevision:last,commandId:'post-migrate',kind:'wait',days:1});
 const restored=await req(url(id)+'/forks',{expectedRevision:moved.revision,fromRevision:last,commandId:'covered-baseline',label:'已记录旧点'},201);compare(baseline,await capture(restored.id));
 await stop();
 const verify=new DatabaseSync(file,{readOnly:true});assert.equal(verify.prepare('PRAGMA integrity_check').get().integrity_check,'ok');const journals=verify.prepare('SELECT count(*) n FROM world_history').get().n;verify.close();
 console.log(JSON.stringify({parentRevisions:last,fromPending:pendingPoint,fromObserved:observedPoint,uniqueRecovered:points.get(observedPoint).exposures.uniqueEver,journalRecords:journals,preMigrationHistoryRejected:true,realHTTP:true,parentUnchanged:true,exactRestoredState:true,nestedBranch:true,restartParity:true,legacyCurrentBaseline:true}))
})().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{await stop();fs.rmSync(dir,{recursive:true,force:true})});
