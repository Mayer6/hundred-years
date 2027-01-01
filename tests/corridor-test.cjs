'use strict';
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict'),{DatabaseSync}=require('node:sqlite'),{createServer}=require('../server/http.cjs'),G=require('../server/global.cjs');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'hy-corridor-')),file=path.join(dir,'route.sqlite');let server,base;
async function boot(){server=createServer(file);await new Promise(r=>server.listen(0,'127.0.0.1',r));base='http://127.0.0.1:'+server.address().port}
async function stop(){if(server){const s=server;server=null;await new Promise(r=>s.close(r))}}
async function req(u,body,code=200){const r=await fetch(base+u,body===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}),v=await r.json();assert.equal(r.status,code,JSON.stringify(v));return v}
const url=id=>'/v1/worlds/'+id;
const field=w=>w.global.corridor;
let serial=0;async function cmd(w,body,code=200){const packet={expectedRevision:w.revision,commandId:'c-'+(++serial),...body};return {packet,result:await req(url(w.id)+'/commands',packet,code)}}
const courier={kind:'courier',routeId:'chang-an-tianshan',topic:'market-price',region:0};
(async()=>{
 await boot();
 let w=await req('/v1/worlds',{era:'tang',seed:618729,role:'merchant'},201);
 assert(!field(w).available);const local=await cmd(w,{kind:'act',action:'trade'});w=local.result;assert.equal(w.global.pendingEdges,0);assert.equal(field(w).messages.length,0);assert.equal(w.state.food,10);
 await cmd(w,courier,409);await cmd(w,{kind:'corridor-control',edgeId:'qocho-suyab',enabled:false},409);
 w=(await cmd(w,{kind:'wait',days:3600})).result;w=(await cmd(w,{kind:'wait',days:Math.max(1,3960-w.day)})).result;
 assert.equal(w.calendarYear,629);assert(field(w).available);assert(!w.state.dead);assert.equal(field(w).allocation.totalWithinParent+field(w).allocation.unassignedOuter,field(w).allocation.outerCohort);
 assert.equal(w.global.population.total,w.global.population.distinctPersonModel+w.global.population.background);
 await cmd(w,{...courier,region:3},400);
 const before=w,dispatch=await cmd(w,courier);w=dispatch.result;assert.equal(w.state.coins,before.state.coins-1);assert.equal(w.day,before.day);
 assert.equal(field(w).pending,1);assert.equal(field(w).deliveries.length,1);assert.equal(field(w).deliveries[0].due_day,before.day+45);
 assert.deepEqual(await req(url(w.id)+'/commands',dispatch.packet),dispatch.result);
 // Fork identical pending message; hypothetical edge closure in one branch.
 const fork=await req(url(w.id)+'/forks',{expectedRevision:w.revision,commandId:'closed-route',label:'中转暂停'},201);let closed=(await cmd(fork,{kind:'corridor-control',edgeId:'qocho-suyab',enabled:false})).result;
 w=(await cmd(w,{kind:'wait',days:44})).result;assert.equal(field(w).deliveries[0].status,'pending');assert.equal(field(w).deliveries[0].exposure,null);
 w=(await cmd(w,{kind:'wait',days:1})).result;assert.equal(field(w).deliveries.length,2);
 const first=field(w).deliveries.find(h=>h.step===0),next=field(w).deliveries.find(h=>h.step===1);
 assert.equal(first.status,'arrived');assert.equal(first.arrival_day,before.day+45);assert.equal(first.population_base,1200);assert(first.exposure>0&&first.exposure<1200);
 assert.equal(next.status,'pending');assert.equal(next.depart_day,first.arrival_day);assert.equal(next.due_day,first.arrival_day+30);
 closed=(await cmd(closed,{kind:'wait',days:75})).result;const blocked=field(closed).deliveries.find(h=>h.step===1);
 assert.equal(blocked.status,'blocked');assert.equal(blocked.arrival_day,null);assert.equal(blocked.exposure,null);assert.deepEqual(field(closed).deliveries.find(h=>h.step===0),first);assert.equal(field(closed).messages[0].status,'blocked');
 assert.equal(field(closed).allocation.outerCohort,field(w).allocation.outerCohort);
 w=(await cmd(w,{kind:'wait',days:30})).result;const finalHop=field(w).deliveries.find(h=>h.step===1);assert.equal(finalHop.status,'arrived');assert.equal(finalHop.arrival_day,before.day+75);assert.equal(finalHop.population_base,800);assert(finalHop.exposure>0&&finalHop.exposure<800);assert.equal(field(w).messages[0].status,'complete');
 assert.equal(w.global.recentEdges.filter(e=>e.kind.startsWith('trade-')).length,0);
 // Restore back to send point after later progress. Pending hop, paid cost,
 // and no later delivery are reconstructed by the row journal.
 const past=await req(url(w.id)+'/forks',{expectedRevision:w.revision,fromRevision:dispatch.result.revision,commandId:'past-route',label:'商队出发'},201);assert.deepEqual(field(past),field(dispatch.result));assert.equal(past.stateHash,dispatch.result.stateHash);
 const jumped=(await cmd(past,{kind:'wait',days:75})).result;assert.deepEqual(field(jumped).deliveries,field(w).deliveries);
 const snapshot=await req(url(w.id));await stop();await boot();assert.deepEqual(await req(url(w.id)),snapshot);
 // A synthetic pre-v2 pending edge remains a legacy event; migration neither
 // erases it nor expands it into fictitious corridor recipients.
 await stop();const db=new DatabaseSync(file);db.prepare('INSERT INTO influence VALUES(?,?,?,?,?,?)').run(w.id,'legacy-trade-record',w.day+90,'trade-europe',-101,JSON.stringify(G.edge('trade-europe',1000,1,'legacy','Europe')));db.close();
 await boot();const old=await req(url(w.id));assert.equal(old.global.pendingEdges,1);const delivered=(await cmd(old,{kind:'wait',days:90})).result;assert(delivered.global.recentEdges.some(e=>e.kind==='trade-europe'));assert.equal(field(delivered).messages.length,1);assert.equal(delivered.global.pendingEdges,0);
 const fiction=await req('/v1/worlds',{pack:require('../worlds/fiction-example.json'),seed:618729},201);assert(!field(fiction).available);await cmd(fiction,courier,409);
 await stop();
 console.log(JSON.stringify({localSaleNoRemote:true,sourceYear:629,hopOneDelay:45,hopTwoDelay:30,qochoExposure:first.exposure,suyabExposure:finalHop.exposure,blockedSuyab:null,sameFirstReceipt:true,stableOriginal:true,branchFromPriorPoint:true,populationConserved:true,legacyPreserved:true,restartParity:true,realHTTP:true}))
})().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{await stop();fs.rmSync(dir,{recursive:true,force:true})});
