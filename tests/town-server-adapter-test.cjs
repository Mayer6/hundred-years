'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),M=require('../server/model.cjs'),T=require('../server/town-map.cjs'),{createServer}=require('../server/http.cjs');
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'hy-town-')),file=path.join(tmp,'world.sqlite');let server,base,serial=0;
async function boot(){server=createServer(file);await new Promise(r=>server.listen(0,'127.0.0.1',r));base='http://127.0.0.1:'+server.address().port}
async function stop(){if(server){const s=server;server=null;await new Promise(r=>s.close(r))}}
async function req(url,body,code=200){const r=await fetch(base+url,body===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}),j=await r.json();assert.equal(r.status,code,JSON.stringify(j));return j}
const url=w=>'/v1/worlds/'+w.id;
async function command(w,body,code=200){const packet={expectedRevision:w.revision,commandId:'town-'+(++serial),...body},result=await req(url(w)+'/commands',packet,code);return {packet,result}}
(async()=>{
 const config=M.config({era:'tang',seed:618729,sceneMode:'town',role:'merchant'}),runtime=M.runtime(config),layout=T.layout(runtime);
 assert.equal(layout.metadata.wallCount,304);assert.equal(layout.positions.length,1000);assert.equal(new Set(layout.positions.map(p=>p.x+'/'+p.z)).size,1000);
 assert(layout.positions.every(p=>!layout.level.collides(p.x,p.z,0)&&!layout.level.river(p.x,p.z)));
 assert.equal(T.renderState(runtime).geometry.hash,layout.metadata.hash);
 const raw=layout.level.visible({...T.spawn,serverOnly:true,style:'natural'},0,9);assert(!raw.contactActors.length);assert(!raw.some(x=>x.person),'local population must not be added to server visual mode');
 const full=T.visible(runtime,T.spawn,M);const concealed=layout.positions.map((p,slot)=>({...p,slot,traits:{height:1.65}})).find(a=>M.ContactWorld.visible(T.spawn,a,()=>true)&&!layout.level.canSee(T.spawn,{...a,kind:'resident'}));assert(concealed);
 await boot();let w=await req('/v1/worlds',{era:'tang',seed:618729,sceneMode:'town',role:'merchant'},201);
 assert.equal(w.render.scene,'authoritative-town');assert.equal(w.render.geometry.hash,layout.metadata.hash);
 const initial=await req(url(w)+'/scene?region=0');assert.deepEqual(initial.visibleIds,full.map(a=>a.id));assert.equal(initial.visibleIds.length,initial.actors.length);
 assert(!initial.actors.some(a=>a.slot===concealed.slot));assert.equal(w.population.seen,0);
 await req(url(w)+'/scene?region=0&offset=1',undefined,400);await req(url(w)+'/scene?region=3',undefined,400);
 const rendered=await req(url(w)+'/render-state');assert.equal(rendered.geometry.hash,initial.terrain.hash);assert.equal(rendered.stateHash,w.stateHash);
 // Client tries to forge a camera behind another wall. Actual seen set
 // comes only from the server-side pose and previously matched geometry.
 const sight=await command(w,{kind:'sight',region:0,camera:{x:40,z:40,y:1.6,yaw:2,pitch:0,aspect:1.5,focal:1.5}});w=sight.result;
 assert.deepEqual(w.effect.visible,initial.visibleIds);assert.equal(w.population.seen,initial.visibleIds.length);
 await command(w,{kind:'move',dx:20,dz:0,yaw:0,pitch:0,aspect:1.5},400);
 const beforeMove=await req(url(w)),startRev=w.revision;
 const moved=await command(w,{kind:'move',dx:-1,dz:.2,yaw:0,pitch:0,aspect:1.5});w=moved.result;assert.equal(w.render.player.x,-1);
 assert.deepEqual(await req(url(w)+'/commands',moved.packet),moved.result);
 let blocked=false;
 for(let i=0;i<5;i++){const moved=await command(w,{kind:'move',dx:-1,dz:.15,yaw:0,pitch:0,aspect:1.5});w=moved.result;if(w.effect.blocked){blocked=true;break}}
 assert(blocked,'wall/well should block real move');
 const at=await req(url(w)+'/scene?region=0'),now=at.player;assert(!layout.level.collides(now.x,now.z,0));let overlap=0;
 for(const a of at.actors){const old=initial.actors.find(x=>x.id===a.id);if(old){assert.equal(a.x,old.x);assert.equal(a.z,old.z);assert.deepEqual(a.genome,old.genome);overlap++}}
 assert(overlap>0);
 const newIds=new Set((await req(url(w)+'/contacts?limit=200')).map(p=>p.id));assert(at.visibleIds.every(id=>newIds.has(id)));
 const original=await req(url(w));const branch=await req(url(w)+'/forks',{expectedRevision:w.revision,fromRevision:startRev,commandId:'town-old',label:'回到城坊初见'},201);
 assert.deepEqual(branch.render.player,beforeMove.render.player);assert.deepEqual(await req(url(w)),original);assert.equal(branch.population.seen,beforeMove.population.seen);
 const oldView=await req(url(branch)+'/scene?region=0');assert.deepEqual(oldView.visibleIds,initial.visibleIds);assert.equal(oldView.terrain.hash,initial.terrain.hash);
 await stop();await boot();assert.deepEqual(await req(url(w)),original);assert.deepEqual(await req(url(branch)+'/scene?region=0'),oldView);
 // Static application is opt-in and directory traversal is not served.
 assert((await fetch(base+'/play')).ok);assert((await fetch(base+'/town-player.js')).ok);assert((await fetch(base+'/src/core/math.js')).ok);assert.equal((await fetch(base+'/server/store.cjs')).status,404);
 await stop();
 console.log(JSON.stringify({actualSharedWalls:layout.metadata.wallCount,uniqueStablePlacements:1000,serverFrustumCount:initial.visibleIds.length,occludedSlot:concealed.slot,spoofIgnored:true,blockedMovement:true,overlapStable:overlap,autoSeen:true,oldCameraFork:true,loadParity:true,offlineCastSuppressed:true,actualHTTP:true}))
})().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{await stop();fs.rmSync(tmp,{recursive:true,force:true})});
