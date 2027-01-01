'use strict';
const {DatabaseSync}=require('node:sqlite'),{createHash,randomUUID}=require('node:crypto');
const G=require('./global.cjs');
const People=require('./people.cjs');
const Relax=require('./relax.cjs'),LiveRelax=require('./live-relax.cjs'),LiveStory=require('./live-story.cjs');
const Events=require('../worlds/events.cjs'),Corridor=require('./corridor.cjs'),Commitments=require('./commitments.cjs');
const M=require('./model.cjs'),{Sim,Chronicle,PopulationEvidence,totalSlots,integer,checkInput}=M;
const sha=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const canonical=value=>Array.isArray(value)?value.map(canonical):value&&typeof value==='object'?Object.fromEntries(Object.keys(value).sort().map(k=>[k,canonical(value[k])])):value;
function hasWalResetFix(v){
 const [a,b,c]=String(v).split('.').map(Number);
 return a>3||a===3&&(b>51||b===51&&c>=3||b===50&&c>=7||b===44&&c>=6);
}
const signature=r=>sha({s:r.s,hour:r.hour});
const LiveClock=require('./live-clock.cjs');
function openStore(file,{now=LiveClock.now}={}){
 const db=new DatabaseSync(file);
 const sqlite=db.prepare('SELECT sqlite_version() AS version,sqlite_source_id() AS source').get();
 // Official WAL-reset corruption fix: 3.51.3+, backports 3.50.7/3.44.6.
 // Refuse vulnerable runtimes before enabling WAL.
 if(!hasWalResetFix(sqlite.version)){db.close();throw Error('SQLite '+sqlite.version+' lacks the required WAL-reset fix; upgrade runtime before opening the database')}
 db.exec(`PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA busy_timeout=5000;
 CREATE TABLE IF NOT EXISTS worlds(id TEXT PRIMARY KEY, config TEXT NOT NULL, revision INTEGER NOT NULL, hour REAL NOT NULL, state_hash TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS commands(world TEXT NOT NULL REFERENCES worlds(id), revision INTEGER NOT NULL, command_id TEXT NOT NULL, request_hash TEXT NOT NULL, body TEXT NOT NULL, result TEXT NOT NULL, PRIMARY KEY(world,revision), UNIQUE(world,command_id));
 CREATE TABLE IF NOT EXISTS operations(world TEXT NOT NULL REFERENCES worlds(id), seq INTEGER NOT NULL, kind TEXT NOT NULL,arg TEXT NOT NULL,old_day INTEGER NOT NULL,PRIMARY KEY(world,seq));
 CREATE TABLE IF NOT EXISTS residents(world TEXT NOT NULL REFERENCES worlds(id), person_id TEXT NOT NULL, slot INTEGER NOT NULL, household INTEGER NOT NULL, region INTEGER NOT NULL,first_day INTEGER NOT NULL,source TEXT NOT NULL,first_seen_day INTEGER,initial_json TEXT NOT NULL,last_day INTEGER NOT NULL,age INTEGER,active_current INTEGER NOT NULL DEFAULT 0,alive INTEGER,health INTEGER,assets INTEGER,activity TEXT,heard_count INTEGER NOT NULL DEFAULT 0,last_heard_day INTEGER,PRIMARY KEY(world,person_id));
 CREATE INDEX IF NOT EXISTS resident_world_slot ON residents(world,slot);
 CREATE TABLE IF NOT EXISTS messages(world TEXT NOT NULL REFERENCES worlds(id), message_id TEXT NOT NULL, source_id TEXT NOT NULL, target_id TEXT NOT NULL,target_slot INTEGER NOT NULL,target_snapshot TEXT NOT NULL,created_day INTEGER NOT NULL,due_day INTEGER NOT NULL, status TEXT NOT NULL,delivered_day INTEGER,PRIMARY KEY(world,message_id));
 CREATE INDEX IF NOT EXISTS message_queue ON messages(world,status,due_day);
 CREATE TABLE IF NOT EXISTS edges(world TEXT NOT NULL REFERENCES worlds(id),source_id TEXT NOT NULL,target_id TEXT NOT NULL,kind TEXT NOT NULL,first_day INTEGER NOT NULL,last_day INTEGER NOT NULL,events INTEGER NOT NULL,PRIMARY KEY(world,source_id,target_id,kind));
 CREATE TABLE IF NOT EXISTS resident_memories(world TEXT NOT NULL REFERENCES worlds(id),person_id TEXT NOT NULL,command_id TEXT NOT NULL,kind TEXT NOT NULL,day INTEGER NOT NULL,summary TEXT NOT NULL,PRIMARY KEY(world,person_id,command_id,kind));
 CREATE TABLE IF NOT EXISTS influence(world TEXT NOT NULL REFERENCES worlds(id),event_id TEXT NOT NULL,day INTEGER NOT NULL,kind TEXT NOT NULL,region INTEGER NOT NULL,model TEXT NOT NULL,PRIMARY KEY(world,event_id,kind,region));`);
 // Separate sparse receipt ledger: a probability-selected identity is not
 // an activated resident. A promoted identity still owns those receipts.
 db.exec(`CREATE TABLE IF NOT EXISTS local_exposure_people(world TEXT NOT NULL REFERENCES worlds(id), person_id TEXT NOT NULL, slot INTEGER NOT NULL, region INTEGER NOT NULL, joined_day INTEGER NOT NULL, exit_day INTEGER NOT NULL, first_day INTEGER NOT NULL, last_day INTEGER NOT NULL, receipts INTEGER NOT NULL, PRIMARY KEY(world,person_id));
 CREATE INDEX IF NOT EXISTS local_exposure_region ON local_exposure_people(world,region,exit_day);
 CREATE TABLE IF NOT EXISTS local_exposure_receipts(world TEXT NOT NULL REFERENCES worlds(id), event_id TEXT NOT NULL, kind TEXT NOT NULL, region INTEGER NOT NULL, day INTEGER NOT NULL, person_id TEXT NOT NULL, PRIMARY KEY(world,event_id,kind,region,person_id), FOREIGN KEY(world,person_id) REFERENCES local_exposure_people(world,person_id));
 CREATE INDEX IF NOT EXISTS local_exposure_receipt_person ON local_exposure_receipts(world,person_id,day);`);
 db.exec(`CREATE TABLE IF NOT EXISTS couriers(world TEXT NOT NULL REFERENCES worlds(id), courier_id TEXT NOT NULL, route_id TEXT NOT NULL, topic TEXT NOT NULL, sent_day INTEGER NOT NULL, status TEXT NOT NULL, PRIMARY KEY(world,courier_id));
 CREATE TABLE IF NOT EXISTS courier_hops(world TEXT NOT NULL REFERENCES worlds(id), courier_id TEXT NOT NULL, step INTEGER NOT NULL, edge_id TEXT NOT NULL, from_node TEXT NOT NULL,to_node TEXT NOT NULL,depart_day INTEGER NOT NULL,due_day INTEGER NOT NULL,status TEXT NOT NULL,arrival_day INTEGER,exposure INTEGER,population_base INTEGER,PRIMARY KEY(world,courier_id,step),FOREIGN KEY(world,courier_id) REFERENCES couriers(world,courier_id));
 CREATE INDEX IF NOT EXISTS courier_hop_due ON courier_hops(world,status,due_day);
 CREATE TABLE IF NOT EXISTS corridor_controls(world TEXT NOT NULL REFERENCES worlds(id), edge_id TEXT NOT NULL, enabled INTEGER NOT NULL, changed_day INTEGER NOT NULL,PRIMARY KEY(world,edge_id));`);
 db.exec(`CREATE TABLE IF NOT EXISTS commitments(world TEXT NOT NULL REFERENCES worlds(id),promise_id TEXT NOT NULL,person_id TEXT NOT NULL,slot INTEGER NOT NULL,kind TEXT NOT NULL,status TEXT NOT NULL,created_day INTEGER NOT NULL,earliest_day INTEGER NOT NULL,due_day INTEGER NOT NULL,updated_day INTEGER NOT NULL,closed_day INTEGER,PRIMARY KEY(world,promise_id),FOREIGN KEY(world,person_id) REFERENCES residents(world,person_id));
 CREATE INDEX IF NOT EXISTS commitments_person ON commitments(world,person_id,status);`);
 db.exec(`CREATE TABLE IF NOT EXISTS world_camera(world TEXT PRIMARY KEY REFERENCES worlds(id), x REAL NOT NULL,z REAL NOT NULL,y REAL NOT NULL,yaw REAL NOT NULL,pitch REAL NOT NULL,focal REAL NOT NULL,aspect REAL NOT NULL);`);
 // Additive prototype schema migration; the original identity rows are untouched.
 const columns=new Set(db.prepare('PRAGMA table_info(residents)').all().map(c=>c.name));
 const worldColumns=new Set(db.prepare('PRAGMA table_info(worlds)').all().map(c=>c.name));
 const worldAdditions={dimension:"TEXT NOT NULL DEFAULT 'history'",pack_id:"TEXT NOT NULL DEFAULT 'core/history'",parent_world:'TEXT',parent_revision:'INTEGER',parent_hash:'TEXT',branch_day:'INTEGER',branch_label:'TEXT',fork_key:'TEXT',journal_revision:'INTEGER NOT NULL DEFAULT 0',fork_expected_revision:'INTEGER'};
 for(const [name,type] of Object.entries(worldAdditions))if(!worldColumns.has(name))db.exec('ALTER TABLE worlds ADD COLUMN '+name+' '+type);
 db.exec('CREATE UNIQUE INDEX IF NOT EXISTS world_fork_key ON worlds(parent_world,fork_key) WHERE fork_key IS NOT NULL');
 const additions={seen_count:'INTEGER NOT NULL DEFAULT 0',last_seen_stamp:'INTEGER',talk_count:'INTEGER NOT NULL DEFAULT 0',aid_count:'INTEGER NOT NULL DEFAULT 0',detail_level:'INTEGER NOT NULL DEFAULT 0',detail_json:"TEXT NOT NULL DEFAULT '{}'"};
 for(const [name,type] of Object.entries(additions))if(!columns.has(name))db.exec('ALTER TABLE residents ADD COLUMN '+name+' '+type);
 if(!columns.has('seen_count'))db.exec('UPDATE residents SET seen_count=CASE WHEN first_seen_day IS NOT NULL THEN 1 ELSE 0 END,detail_level=CASE WHEN first_seen_day IS NOT NULL THEN 1 ELSE 0 END,last_seen_stamp=CASE WHEN first_seen_day IS NOT NULL THEN first_seen_day*86400 ELSE NULL END');
 db.exec('CREATE TABLE IF NOT EXISTS world_live_clock(world TEXT PRIMARY KEY REFERENCES worlds(id), anchor_ms INTEGER NOT NULL, carry_ms INTEGER NOT NULL, move_ms INTEGER NOT NULL)');
 const journal=require('./journal.cjs').createJournal(db);
 const cache=new Map();
 const query=(sql,...args)=>db.prepare(sql).get(...args);
 const all=(sql,...args)=>db.prepare(sql).all(...args);
 const run=(sql,...args)=>db.prepare(sql).run(...args);
 const row=id=>query('SELECT * FROM worlds WHERE id=?',id);
 function invalidate(id){const r=cache.get(id);r?.society.dispose();cache.delete(id)}
 function get(id,w=row(id)){
  checkInput(w,'时间线不存在',404);
  const prior=cache.get(id);
  if(prior&&prior.revision===w.revision&&signature(prior)===w.state_hash){cache.delete(id);cache.set(id,prior);return prior}
  invalidate(id);
  const ops=all('SELECT kind,arg,old_day FROM operations WHERE world=? ORDER BY seq',id).map(x=>({kind:x.kind,arg:JSON.parse(x.arg),old:x.old_day}));
  const r=M.runtime(JSON.parse(w.config),ops,w.hour);
  checkInput(signature(r)===w.state_hash,'服务端时间线摘要不一致',500);
  r.revision=w.revision;cache.set(id,r);while(cache.size>2)invalidate(cache.keys().next().value);return r;
 }
 const isTown=r=>r.s.config.sceneMode==='town';
 const live=r=>r.s.config.playRulesVersion===1;
 function clockRecord(id){const c=query('SELECT anchor_ms AS anchorMs,carry_ms AS carryMs,move_ms AS moveMs FROM world_live_clock WHERE world=?',id);checkInput(c,'自然时间锚点缺失',500);return c}
 function storeClock(id,c){run('UPDATE world_live_clock SET anchor_ms=?,carry_ms=?,move_ms=? WHERE world=?',c.anchorMs,c.carryMs,c.moveMs,id)}
 function createClock(id){const c=LiveClock.initial(now());run('INSERT INTO world_live_clock VALUES(?,?,?,?)',id,c.anchorMs,c.carryMs,c.moveMs)}
 const Town=()=>require('./town-map.cjs');
 function pose(id){const p=query('SELECT x,z,y,yaw,pitch,focal,aspect FROM world_camera WHERE world=?',id);checkInput(p,'缺少服务端视角记录',500);return p}
 function sceneFor(id,r,region,offset){
  if(!isTown(r))return M.scene(r,region,offset);
  checkInput(region===0&&offset===0,'真实城坊实验仅限地区0，不按页改变人物坐标');
  return Town().scene(r,pose(id),M)
 }
 function observed(id,r,region,offset,camera){
  if(!isTown(r))return M.visible(r,region,offset,camera);
  checkInput(region===0&&offset===0,'真实城坊实验仅限地区0');
  // Camera coordinates are server-owned. A client-supplied camera is
  // deliberately ignored in the town mode, including spoofed coordinates.
  return Town().visible(r,pose(id),M)
 }
 function create(body){
  const c=M.config(body),id=randomUUID(),r=M.runtime(c);
  db.exec('BEGIN IMMEDIATE');try{
   run('INSERT INTO worlds(id,config,revision,hour,state_hash,dimension,pack_id) VALUES(?,?,?,?,?,?,?)',id,JSON.stringify(c),0,r.hour,signature(r),c.worldPack?.dimension??'history',c.worldPack?.id??'core/history');
   if(live(r))createClock(id);
   r.revision=0;cache.set(id,r);while(cache.size>2)invalidate(cache.keys().next().value);
   if(isTown(r)){const p=Town().spawn;run('INSERT INTO world_camera VALUES(?,?,?,?,?,?,?,?)',id,p.x,p.z,p.y,p.yaw,p.pitch,p.focal,p.aspect);Town().layout(r)}
   journal.record(id,0,r.s.day,r.hour,signature(r));const result=snapshot(id,r,0);db.exec('COMMIT');return result
  }catch(e){db.exec('ROLLBACK');invalidate(id);throw e}
 }
 function remember(id,pid,commandId,kind,day,summary){
  if(commandId)run('INSERT OR IGNORE INTO resident_memories VALUES(?,?,?,?,?,?)',id,pid,commandId,kind,day,summary)
 }
 function enrich(id,r,p){
  const current=query('SELECT * FROM residents WHERE world=? AND person_id=?',id,p.personId);if(!current)return;
  const stage=current.first_seen_day===null?0:current.talk_count>=4&&current.seen_count>=2?4:current.talk_count>=2||current.aid_count>=1?3:current.talk_count>=1||current.seen_count>=2?2:1;
  if(stage<=current.detail_level)return;
  const detail=JSON.parse(current.detail_json);
  if(stage>=2&&!detail.temperament){
   const trait=k=>20+(parseInt(sha([r.s.config.seed,p.personId,k]).slice(0,8),16)%61);
   detail.temperament={curiosity:trait('curiosity'),sociability:trait('sociability'),caution:trait('caution'),patience:trait('patience'),kind:'模拟性格，不作真实心理诊断'};
   detail.home={region:p.region,household:p.household,label:p.home,recordedDay:r.s.day};
   detail.occupation={initial:p.job,recordedDay:r.s.day};
   detail.routine={morning:'家庭与生计',daytime:p.activity,evening:'回到住处或与街坊往来',kind:'游戏推演时段，不是实测轨迹'};
  }
  if(stage>=3&&!detail.household){
   const group=Math.floor(p.id/4)*4;
   detail.household={recordedDay:r.s.day,members:Array.from({length:4},(_,j)=>r.society.person(group+j)).filter(q=>q.household===p.household&&q.personId!==p.personId).map(q=>({id:q.personId,name:q.name,role:'同户成员（亲属关系未定）'}))};
  }
  if(stage>=4&&!detail.biography)detail.biography={openedDay:r.s.day,kind:'仅从真实游戏经历和已登记社会关系扩展，不补造旧日事实'};
  run('UPDATE residents SET detail_level=?,detail_json=? WHERE world=? AND person_id=?',stage,JSON.stringify(detail),id,p.personId)
 }
 function activate(id,r,p,source,day,seconds,commandId){
  let old=query('SELECT person_id,first_seen_day,last_seen_stamp FROM residents WHERE world=? AND person_id=?',id,p.personId);const stamp=day*86400+seconds;
  if(old){
   if(source==='sight'&&(old.first_seen_day===null||stamp-(old.last_seen_stamp??-60)>=60)){
    run('UPDATE residents SET first_seen_day=coalesce(first_seen_day,?),last_seen_stamp=?,seen_count=seen_count+1 WHERE world=? AND person_id=?',day,stamp,id,p.personId);
    remember(id,p.personId,commandId,'sight',day,'玩家再次看见本人');enrich(id,r,p)
   }
   return false
  }
  const initial=M.record(r,p,day,seconds,r.ops.length);
  run(`INSERT INTO residents(world,person_id,slot,household,region,first_day,source,first_seen_day,initial_json,last_day)
    VALUES(?,?,?,?,?,?,?,?,?,?)`,id,p.personId,p.id,p.household,p.region,day,source,source==='sight'?day:null,JSON.stringify(initial),-1);
  if(source==='sight'){run('UPDATE residents SET seen_count=1,last_seen_stamp=? WHERE world=? AND person_id=?',stamp,id,p.personId);remember(id,p.personId,commandId,'sight',day,'玩家首次看见本人');enrich(id,r,p)}
  return true
 }
 function influenceEvent(id,r,eventId,kind,region,eventDay=r.s.day){
  checkInput(integer(eventDay,0,r.s.day)&&integer(region,0,999),'传播时间或区域无效',500);
  // Do not select a slot's successor when a long time jump delivers a
  // message on an earlier day. The view of already-known persons is as
  // of that day, not the end of the jump.
  const known=new Set(all('SELECT person_id FROM residents WHERE world=? AND region=? AND first_day<=?',id,region,eventDay).map(p=>p.person_id));
  const eligible=Array.from({length:1000},(_,i)=>M.populationIdentityAt(r.s.config.seed,region*1000+i,eventDay)).filter(p=>!known.has(p.personId));
  const {row:sample,recipients}=G.localEdge(kind,eligible,r.s.config.seed,eventId,region);
  let newUnique=0;
  for(const p of recipients){
   const old=query('SELECT receipts,joined_day,exit_day FROM local_exposure_people WHERE world=? AND person_id=?',id,p.personId);
   if(old)checkInput(old.joined_day===p.joinedDay&&old.exit_day===p.exitDay,'暴露记录身份冲突',500);
   else newUnique++;
   run(`INSERT INTO local_exposure_people(world,person_id,slot,region,joined_day,exit_day,first_day,last_day,receipts) VALUES(?,?,?,?,?,?,?,?,1)
    ON CONFLICT(world,person_id) DO UPDATE SET first_day=min(first_day,excluded.first_day),last_day=max(last_day,excluded.last_day),receipts=receipts+1`,id,p.personId,p.slot,p.region,p.joinedDay,p.exitDay,eventDay,eventDay);
   run('INSERT INTO local_exposure_receipts VALUES(?,?,?,?,?,?)',id,eventId,kind,region,eventDay,p.personId)
  }
  const output={...sample,eventDay,newUnique,repeated:recipients.length-newUnique};
  run('INSERT INTO influence VALUES(?,?,?,?,?,?)',id,eventId,eventDay,kind,region,JSON.stringify(output));return output
 }
 function exposureStats(id,day,region){
  const filter=region===undefined?'':' AND p.region=?',args=region===undefined?[id]:[id,region];
  const q=query(`SELECT count(*) AS uniqueEver,coalesce(sum(p.receipts),0) AS receipts,
    coalesce(sum(p.exit_day>?),0) AS current,
    coalesce(sum(p.exit_day>? AND r.person_id IS NULL),0) AS currentUnactivated,
    coalesce(sum(p.exit_day>? AND r.person_id IS NOT NULL),0) AS currentActivated,
    coalesce(sum(p.exit_day>? AND r.first_seen_day IS NOT NULL),0) AS currentSeen,
    coalesce(sum(r.person_id IS NOT NULL),0) AS everActivated
    FROM local_exposure_people p LEFT JOIN residents r ON p.world=r.world AND p.person_id=r.person_id
    WHERE p.world=?`+filter,day,day,day,day,...args);
  const legacy=query("SELECT count(*) AS n FROM influence WHERE world=? AND region>=0 AND kind IN ('household','aid') AND day<=? AND json_extract(model,'$.sampling')!='identity-seeded-bernoulli-v2'"+(region===undefined?'':' AND region=?'),id,day,...(region===undefined?[]:[region])).n;
  return {...q,repeatedReceipts:q.receipts-q.uniqueEver,formerSlotOccupants:q.uniqueEver-q.current,legacyUnattributedEvents:legacy,
   meaning:'唯一指当前有记录的模拟身份；已激活子集不再计入未具象人数，前代保留记录。旧事件和远端队列未分配具体身份。'};
 }
 function knownExposure(id,pid,day){
  const p=query('SELECT first_day,last_day,receipts,exit_day FROM local_exposure_people WHERE world=? AND person_id=?',id,pid);
  if(!p)return null;
  const latest=query('SELECT kind,day FROM local_exposure_receipts WHERE world=? AND person_id=? ORDER BY day DESC,event_id DESC LIMIT 1',id,pid);
  const topic=p.exit_day>day&&day-p.last_day<=3?(latest.kind==='aid'?'想核实坊间赈济消息':'想问问街坊消息'):null;
  return {count:p.receipts,firstDay:p.first_day,lastDay:p.last_day,lastKind:latest.kind,current:p.exit_day>day,topic,
   meaning:'概率产生的游戏消息记忆；不是亲见、实际收到资助或真实历史事实。'};
 }
 function globalModel(id,r){
  const current=query('SELECT coalesce(sum(active_current),0) AS n FROM residents WHERE world=?',id).n;
  const year=Chronicle.yearAt(r.s.config,r.s.day),pack=r.s.config.worldPack,fiction=pack&&pack.dimension!=='history';
  const version=r.s.config.historicalRegistryVersion??1;
  const named=fiction?[]:G.atYear(M.ChronicleLives,year,version);
  const partition=fiction?{year,total:pack.population.total,background:pack.population.total-current,distinctPersonModel:current,activatedOrdinary:current,reservedHistorical:0,unactivatedLocal:totalSlots-current,distantBackground:pack.population.total-totalSlots,
    regional:[{region:'author-world',total:pack.population.total,activatedOrdinary:current,unactivatedLocal:totalSlots-current,outerCohort:pack.population.total-totalSlots,reservedHistorical:0}],source:'作者设定 · 虚构世界，不是地球人口'}:G.partition(year,totalSlots,current,named);
  const modeled=all('SELECT model FROM influence WHERE world=? AND day<=? ORDER BY day DESC,event_id DESC LIMIT 100',id,r.s.day).map(x=>JSON.parse(x.model));
  return {population:partition,historicalRegistryVersion:fiction?null:version,historicalCandidateCount:fiction?null:People.countAt(year),historicalCandidateStatus:'仅名录生卒时间候选，不参与人口重复计算或个人影响结算',namedDocumented:named.map(p=>({id:p.id,name:p.name,scopes:p.documentedScopes})),
   localExposure:exposureStats(id,r.s.day),corridor:corridorView(id,r,partition),defaultDistantEdge:partition?G.edge('disconnected',partition.distantBackground,r.s.config.seed,'no-route',-1):null,
   pendingEdges:query('SELECT count(*) AS n FROM influence WHERE world=? AND day>?',id,r.s.day).n+query("SELECT count(*) AS n FROM courier_hops WHERE world=? AND status='pending'",id).n,recentEdges:modeled,
   note:'本地按稳定身份去重；远端和旧事件仍只有每事件暴露量，不可相加为唯一人数。名人范围为实际史料记录，未设任意覆盖百分比。'}
 }
 function refresh(id,r){
  // Only activated records need individual persistent updates. The other
  // population slots are computed by the cohort model; no identity eviction.
  const update=db.prepare('UPDATE residents SET last_day=?,age=?,active_current=?,alive=?,health=?,assets=?,activity=? WHERE world=? AND person_id=?');
  for(const row of all('SELECT * FROM residents WHERE world=? AND last_day<>?',id,r.s.day)){
   const p=M.profile(r,row,false);checkInput(p,'人口记录摘要损坏',500);
   update.run(r.s.day,p.age,+p.current,+p.alive,p.health,p.assets,p.activity,id,row.person_id)
  }
 }
 function census(id,r){
  const x=query('SELECT count(*) AS activated,coalesce(sum(first_seen_day IS NOT NULL),0) AS seen,coalesce(sum(active_current),0) AS activated_current,coalesce(sum(alive=0),0) AS archived FROM residents WHERE world=?',id);
  return {...x,unactivated_current:totalSlots-x.activated_current,model_slots:totalSlots,
   meaning:'同一当前槽至多一个激活身份；未见个体按群推进。槽位是模拟容量，不是历史真实人口。',reference:r.s.config.worldPack?.dimension&&r.s.config.worldPack.dimension!=='history'?null:PopulationEvidence.reference(r.s.config,Chronicle.yearAt(r.s.config,r.s.day))};
 }
 function corridorView(id,r,partition){
  const year=Chronicle.yearAt(r.s.config,r.s.day),view=Corridor.view(r.s.config,year,partition);
  return {...view,edges:view.edges.map(e=>({...e,enabled:edgeOpen(id,e.id)})),
   pending:query("SELECT count(*) AS n FROM courier_hops WHERE world=? AND status='pending'",id).n,
   deliveries:all('SELECT courier_id,step,edge_id,from_node,to_node,depart_day,due_day,status,arrival_day,exposure,population_base FROM courier_hops WHERE world=? ORDER BY due_day DESC,courier_id,step DESC LIMIT 100',id),
   messages:all('SELECT courier_id,topic,sent_day,status FROM couriers WHERE world=? ORDER BY sent_day DESC,courier_id LIMIT 100',id)}
 }
 function edgeOpen(id,edge){return query('SELECT enabled FROM corridor_controls WHERE world=? AND edge_id=?',id,edge)?.enabled!==0}
 function scheduleHop(id,courier,step,day){
  const edge=Corridor.edges[step];if(!edge)return;
  const due=day+edge.delayDays;
  if(!edgeOpen(id,edge.id)||due>Sim.END){
   run('INSERT INTO courier_hops VALUES(?,?,?,?,?,?,?,?,?,?,?,?)',id,courier,step,edge.id,edge.from,edge.to,day,due,'blocked',null,null,null);
   run("UPDATE couriers SET status='blocked' WHERE world=? AND courier_id=?",id,courier);return false
  }
  run('INSERT INTO courier_hops VALUES(?,?,?,?,?,?,?,?,?,?,?,?)',id,courier,step,edge.id,edge.from,edge.to,day,due,'pending',null,null,null);return true
 }
 function dispatchCourier(id,r,commandId,command){
  checkInput(Object.keys(command).every(k=>['kind','routeId','topic','region'].includes(k))&&command.routeId===Corridor.id&&command.topic==='market-price'&&command.region===0,'只允许从长安实验区托付原创市价消息');
  const year=Chronicle.yearAt(r.s.config,r.s.day);
  checkInput(Corridor.eligible(r.s.config,year)&&edgeOpen(id,Corridor.edges[0].id)&&r.s.day+Corridor.edges[0].delayDays<=Sim.END,'本时段或走廊尚未开放',409);
  checkInput(!r.s.dead&&r.s.coins>=1,'此生尚未结束并有一钱才可托付',409);
  appendOp(id,r,'courier-fee','');run('INSERT INTO couriers VALUES(?,?,?,?,?,?)',id,commandId,Corridor.id,command.topic,r.s.day,'in-transit');
  scheduleHop(id,commandId,0,r.s.day);return {kind:'courier',courierId:commandId,cost:1,scheduled:Corridor.edges[0].id}
 }
 function settleCouriers(id,r){
  let arrived=0,blocked=0;
  // Only after a hop actually arrived is the next hop scheduled. Large
  // jumps process in due-day order including newly scheduled due hops.
  while(true){
   const hop=query("SELECT * FROM courier_hops WHERE world=? AND status='pending' AND due_day<=? ORDER BY due_day,courier_id,step LIMIT 1",id,r.s.day);
   if(!hop)break;
   const edge=Corridor.edges[hop.step],year=Chronicle.yearAt(r.s.config,hop.due_day),source=Corridor.nodes.find(n=>n.id===edge.to),base=G.partition(year,totalSlots,0,G.atYear(M.ChronicleLives,year,r.s.config.historicalRegistryVersion??1));
   const current=Corridor.view(r.s.config,year,base);
   if(!edgeOpen(id,edge.id)||!current.available){
    run("UPDATE courier_hops SET status='blocked' WHERE world=? AND courier_id=? AND step=?",id,hop.courier_id,hop.step);
    run("UPDATE couriers SET status='blocked' WHERE world=? AND courier_id=?",id,hop.courier_id);blocked++;continue
   }
   const count=Corridor.sample(edge,source.group,r.s.config.seed,hop.courier_id);
   run("UPDATE courier_hops SET status='arrived',arrival_day=?,exposure=?,population_base=? WHERE world=? AND courier_id=? AND step=?",hop.due_day,count,source.group,id,hop.courier_id,hop.step);
   arrived++;
   if(hop.step+1<Corridor.edges.length){if(!scheduleHop(id,hop.courier_id,hop.step+1,hop.due_day))blocked++}
   else run("UPDATE couriers SET status='complete' WHERE world=? AND courier_id=?",id,hop.courier_id)
  }
  return {courierArrivals:arrived,courierBlocked:blocked}
 }
 function snapshot(id,r=get(id),region=0){
  checkInput(integer(region,0,999)&&(!isTown(r)||region===0),'地区无效');
  const metadata=row(id);
  return {id,dimension:metadata.dimension,packId:metadata.pack_id,lineage:metadata.parent_world?{parent:metadata.parent_world,revision:metadata.parent_revision,hash:metadata.parent_hash,day:metadata.branch_day,label:metadata.branch_label}:null,revision:r.revision,day:r.s.day,hour:r.hour,calendarYear:Chronicle.yearAt(r.s.config,r.s.day),stateHash:signature(r),state:{food:r.s.food,coins:r.s.coins,health:r.s.health,trust:r.s.trust,dead:r.s.dead,score:Sim.score(r.s).total},...(live(r)?{playRulesVersion:1,liveAction:r.s.liveAction??null,liveStory:LiveStory.view(r.s,Math.round(r.hour*3600),Town().storyAccess(r,pose(id)))}:{}),
   authorStories:Events.list(r.s,Sim,region),relax:live(r)?LiveRelax.view(r.s,Chronicle,Math.round(r.hour*3600),Town().relaxAccess(r,pose(id))):Relax.view(r.s,Chronicle),population:census(id,r),global:globalModel(id,r),region:r.society.region(region),weather:r.society.weather(region),
   messages:query("SELECT count(*) AS total,coalesce(sum(status='pending'),0) AS pending,coalesce(sum(status='delivered'),0) AS delivered,coalesce(sum(status='expired'),0) AS expired FROM messages WHERE world=?",id),
   edges:query('SELECT count(*) AS total FROM edges WHERE world=?',id).total,
   render:{source:'server',scene:isTown(r)?'authoritative-town':'open-square-lab',region,year:Chronicle.yearAt(r.s.config,r.s.day),...(isTown(r)?{player:pose(id),geometry:Town().layout(r).metadata}:{})}};
 }
 function appendOp(id,r,kind,arg){
  checkInput(r.ops.length<50000,'时间线操作达到当前上限',409);
  const old=r.s.day;
  let effect=null;
  if(kind==='wait'){checkInput(integer(arg,1,Sim.END-old),'时间跨度无效');Sim.advance(r.s,arg)}
  else if(kind==='live-wait'){checkInput(live(r)&&integer(arg,1,Sim.END-old)&&Sim.advanceLiving(r.s,arg)>0,'自然时间无效',409)}
  else if(kind==='live-start'){checkInput(live(r),'仅自然时间模式',409);effect=Sim.beginLive(r.s,arg.id,arg.arg,arg.sec);checkInput(effect.ok,effect.reason,409)}
  else if(kind==='live-cancel'){checkInput(live(r),'仅自然时间模式',409);effect=Sim.cancelLive(r.s,arg.sec,arg.reason);checkInput(effect.ok,'不能取消该事务',409)}
  else if(kind==='live-complete'){checkInput(live(r),'仅自然时间模式',409);effect=Sim.completeLive(r.s,arg.sec);checkInput(effect.ok,effect.reason,409);arg={sec:arg.sec,...Sim.liveResult(effect)}}
  else if(kind==='live-relax'){checkInput(live(r),'仅自然时间模式',409);effect=LiveRelax.apply(r.s,arg,M)}
  else if(kind==='live-story'){checkInput(live(r),'仅自然时间模式',409);effect=LiveStory.apply(r.s,arg,Sim)}
  else if(kind==='live-handover'){checkInput(live(r)&&M.populationIdentityAt(r.s.config.seed,arg.slot,r.s.day)?.personId===arg.personId,'原交付对象已不在世',409);effect=Sim.liveHandover(r.s,arg.slot);checkInput(effect.ok,effect.reason,409)}
  else if(kind==='relax')effect=Relax.apply(r.s,arg,M);
  else if(kind==='story-choice')Events.mark(r.s,arg);
  else if(kind==='courier-fee')Corridor.applyFee(r.s);
  else{const why=Sim.cost(r.s,kind,arg);checkInput(!why,why,409);Sim.act(r.s,kind,arg)}
  r.ops.push([kind,arg,old]);run('INSERT INTO operations VALUES(?,?,?,?,?)',id,r.ops.length,kind,JSON.stringify(arg),old);r.society.sync();return effect;
 }
 function deliverDue(id,r){
  let newContacts=0,delivered=0,expired=0;
  // Identity at actual delivery day, not the identity at the end of a jump.
  // A known unchanged generation can be checked cheaply; only a crossed
  // generation boundary needs an isolated, disposable cohort calculation.
  for(const msg of all("SELECT * FROM messages WHERE world=? AND status='pending' AND due_day<=? ORDER BY due_day,message_id",id,r.s.day)){
   const target=M.populationIdentityAt(r.s.config.seed,msg.target_slot,msg.due_day);
   if(target.personId!==msg.target_id){
    run("UPDATE messages SET status='expired' WHERE world=? AND message_id=?",id,msg.message_id);expired++;continue
   }
   const original=JSON.parse(msg.target_snapshot);
   newContacts+=+activate(id,r,original,'household',msg.due_day,9*3600,msg.message_id);
   run("UPDATE messages SET status='delivered',delivered_day=? WHERE world=? AND message_id=?",msg.due_day,id,msg.message_id);
   run('UPDATE residents SET heard_count=heard_count+1,last_heard_day=? WHERE world=? AND person_id=?',msg.due_day,id,msg.target_id);
   remember(id,msg.target_id,msg.message_id,'household',msg.due_day,'从同户成员收到游戏中的消息');
   influenceEvent(id,r,msg.message_id,'household',original.region,msg.due_day);
   run(`INSERT INTO edges VALUES(?,?,?,?,?,?,1) ON CONFLICT(world,source_id,target_id,kind)
     DO UPDATE SET last_day=excluded.last_day,events=events+1`,id,msg.source_id,msg.target_id,'household-message',msg.due_day,msg.due_day);
   delivered++;
  }
  return {newContacts,delivered,expired}
 }
 function queueHousehold(id,r,speaker,commandId){
  // Four slots share the same household grouping in the existing cohort.
  // A conversation creates specific delayed receipts; mere sight does not.
  const base=Math.floor(speaker.id/4)*4;
  let queued=0;
  for(let slot=base;slot<base+4;slot++){
   if(slot===speaker.id)continue;
   const target=r.society.person(slot);
   if(!target||target.household!==speaker.household)continue;
   const due=r.s.day+1;if(due>Sim.END)continue;
   run("INSERT INTO messages VALUES(?,?,?,?,?,?,?,?,'pending',NULL)",id,commandId+':'+slot,speaker.personId,target.personId,slot,JSON.stringify(target),r.s.day,due);queued++
  }
  return queued
 }
 function nearbyResident(id,r,command){
  const resident=query('SELECT * FROM residents WHERE world=? AND person_id=? AND first_seen_day IS NOT NULL',id,command.personId);
  checkInput(resident,'尚未见过这个人',409);
  const target=r.society.person(resident.slot);
  checkInput(target?.personId===resident.person_id,'人物已离开当前世代',409);
  const offset=command.offset??0,c=isTown(r)?pose(id):M.camera(command.camera);
  const actor=observed(id,r,target.region,offset,c).find(a=>a.id===target.personId);
  checkInput(actor&&Math.hypot(actor.x-c.x,actor.z-c.z)<=4,'需靠近本人并看向他',409);
  return {resident,target}
 }
 function commitmentView(id,r,personId){
  const filter=personId===undefined?'':' AND person_id=?',params=personId===undefined?[id]:[id,personId];
  const camera=live(r)?pose(id):null;const close=camera?new Set(Town().visible(r,camera,M).filter(a=>Math.hypot(a.x-camera.x,a.z-camera.z)<=4).map(a=>a.id)):null;
  const items=all('SELECT * FROM commitments WHERE world=?'+filter+' ORDER BY created_day DESC,promise_id LIMIT 200',...params).map(p=>{
   const available=!r.s.dead&&r.s.food>=Commitments.terms.grain&&(live(r)?close.has(p.person_id)&&M.populationIdentityAt(r.s.config.seed,p.slot,r.s.day)?.personId===p.person_id:M.populationIdentityAt(r.s.config.seed,p.slot,Math.min(Sim.END,r.s.day+Commitments.terms.deliveryDays))?.personId===p.person_id&&!Sim.cost(r.s,'deliver','relief/'+p.slot));
   return {id:p.promise_id,personId:p.person_id,status:p.status,createdDay:p.created_day,earliestDay:p.earliest_day,dueDay:p.due_day,updatedDay:p.updated_day,closedDay:p.closed_day,
    title:Commitments.terms.title,options:Commitments.options(p,r.s.day,available,live(r))}
  });
  let offer=null;
  if(personId!==undefined){
   const person=query('SELECT * FROM residents WHERE world=? AND person_id=?',id,personId);
   const current=person&&r.society.person(person.slot)?.personId===person.person_id;
   offer=Commitments.offer(r.s.day,person,items[0],current&&(!live(r)||close.has(personId)),!r.s.dead,live(r))
  }
  return {items,offer,note:'这是一件可自由拒绝、兑现或说明的约定。世界不会自动扣除粮食。'}
 }
 function chooseCommitment(id,r,eventKey,command){
  checkInput(Object.keys(command).every(k=>['kind','personId','promiseId','choice','offset','camera'].includes(k))&&typeof command.personId==='string'&&command.promiseId===Commitments.idFor(command.personId)&&['accept','decline','fulfil','explain'].includes(command.choice),'约定选择无效');
  checkInput(!r.s.dead,'此生已尽，不能再作约定',409);
  const {resident,target}=nearbyResident(id,r,command);
  let p=query('SELECT * FROM commitments WHERE world=? AND promise_id=?',id,command.promiseId);
  const choice=command.choice,beforeFood=r.s.food,day=r.s.day,T=Commitments.terms;
  if(choice==='accept'||choice==='decline'){
   const offer=Commitments.offer(day,resident,p,true,true,live(r));checkInput(offer,'没有可选的新约定',409);
   const status=choice==='accept'?'promised':'declined';
   run('INSERT INTO commitments VALUES(?,?,?,?,?,?,?,?,?,?,?)',id,command.promiseId,target.personId,target.id,T.kind,status,day,offer.earliestDay,offer.dueDay,day,choice==='decline'?day:null);
   remember(id,target.personId,eventKey,'promise-'+choice,day,choice==='accept'?'约好下次见面带两份口粮；尚未交付':'玩家暂不答应；尊重其选择');
   return {kind:'commitment',promiseId:command.promiseId,personId:target.personId,status,foodDelta:0}
  }
  checkInput(p&&p.person_id===target.personId&&['promised','overdue'].includes(p.status),'此约定已结清或没有成立',409);
  if(choice==='explain'){
   run("UPDATE commitments SET status='explained',updated_day=?,closed_day=? WHERE world=? AND promise_id=?",day,day,id,p.promise_id);
   remember(id,target.personId,eventKey,'promise-explain',day,'玩家当面说明无法兑现；没有扣除口粮');
   return {kind:'commitment',promiseId:p.promise_id,personId:target.personId,status:'explained',foodDelta:0}
  }
  checkInput(p.status==='promised'&&day>=p.earliest_day&&day+(live(r)?0:T.deliveryDays)<=p.due_day,'尚未到约定日或无法在期限内完成，可当面说明',409);
  if(live(r))appendOp(id,r,'live-handover',{slot:target.id,personId:target.personId});
  else{
  checkInput(M.populationIdentityAt(r.s.config.seed,target.id,day+T.deliveryDays)?.personId===p.person_id,'约定对象的世代将改变，不能把口粮交给继任者',409);
  checkInput(!Sim.cost(r.s,'deliver','relief/'+target.id),'目前口粮或时间不足，可以当面说明',409);
  // One exact rule preview, not model approximation. Avoid recording a
  // successful handover if the player cannot complete the actual delivery.
  const preview=structuredClone(r.s);Sim.act(preview,'deliver','relief/'+target.id);checkInput(!preview.dead,'目前无法安全完成这次交付，可以当面说明',409);
  appendOp(id,r,'deliver','relief/'+target.id);
  }
  run("UPDATE commitments SET status='fulfilled',updated_day=?,closed_day=? WHERE world=? AND promise_id=?",r.s.day,r.s.day,id,p.promise_id);
  run('UPDATE residents SET aid_count=aid_count+1 WHERE world=? AND person_id=?',id,target.personId);
  remember(id,target.personId,eventKey,'promise-fulfil',r.s.day,'玩家兑现之前的约定，送来两份口粮');enrich(id,r,target);
  const edge=influenceEvent(id,r,eventKey,'aid',target.region);
  return {kind:'commitment',promiseId:p.promise_id,personId:target.personId,status:'fulfilled',foodDelta:r.s.food-beforeFood,deliveryGrain:T.grain,edge}
 }
 function settleCommitments(id,r){
  for(const p of all("SELECT * FROM commitments WHERE world=? AND status IN ('promised','overdue')",id)){
   const current=M.populationIdentityAt(r.s.config.seed,p.slot,r.s.day)?.personId===p.person_id;
   if(!current||r.s.dead){
    const at=Math.min(r.s.day,!current?M.populationIdentityAt(r.s.config.seed,p.slot,p.created_day).exitDay:Infinity,r.s.dead?r.s.deathDay??r.s.day:Infinity);
    run("UPDATE commitments SET status='unavailable',updated_day=?,closed_day=? WHERE world=? AND promise_id=?",at,at,id,p.promise_id)
   }else if(p.status==='promised'&&r.s.day>p.due_day)run("UPDATE commitments SET status='overdue',updated_day=? WHERE world=? AND promise_id=?",p.due_day+1,id,p.promise_id)
  }
 }
 function settleLive(id,r,seconds){
  // Batch real elapsed days only up to the next work-due boundary. The
  // simulation stops exactly on death instead of continuing a large gap.
  let remaining=seconds,completed=null;
  while(!r.s.dead&&r.s.day<Sim.END){
   const sec=Math.round(r.hour*3600),absolute=r.s.day*86400+sec;
   if(r.s.liveAction&&absolute>=r.s.liveAction.dueAt){
    const a=r.s.liveAction,person=a.id==='talk'?query('SELECT slot,person_id FROM residents WHERE world=? AND person_id=?',id,a.arg):null;
    if(a.id==='talk'&&(!person||r.society.person(person.slot)?.personId!==person.person_id))completed=appendOp(id,r,'live-cancel',{sec,reason:'person-unavailable'});
    else completed=appendOp(id,r,'live-complete',{sec});continue
   }
   if(!remaining)break;
   const untilWork=r.s.liveAction?r.s.liveAction.dueAt-absolute:Infinity;
   const step=Math.min(remaining,untilWork,(Sim.END-r.s.day)*86400-sec);remaining-=step;
   const total=sec+step,days=Math.floor(total/86400);
   if(days){appendOp(id,r,'live-wait',days);r.hour=r.s.dead||r.s.day===Sim.END?0:(total%86400)/3600}
   else r.hour=total/3600;
  }
  return completed;
 }
 function mutate(id,body){
  checkInput(body&&typeof body==='object'&&!Array.isArray(body)&&typeof body.commandId==='string'&&/^[A-Za-z0-9_-]{1,80}$/.test(body.commandId)&&integer(body.expectedRevision,0,100000000),'命令ID或版本无效');
  // Idempotency ignores expectedRevision for a retry, but not the command.
  const {expectedRevision,commandId,...command}=body,requestHash=sha(canonical(command));
  db.exec('BEGIN IMMEDIATE');
  try{
   const w=row(id);checkInput(w,'时间线不存在',404);
   const existing=query('SELECT request_hash,result FROM commands WHERE world=? AND command_id=?',id,commandId);
   if(existing){checkInput(existing.request_hash===requestHash,'命令ID已用于不同操作',409);db.exec('COMMIT');return JSON.parse(existing.result)}
   checkInput(w.revision===expectedRevision,'时间线已更新，请同步后重试',409);
   const r=get(id,w),revision=w.revision+1,eventKey=id+':'+commandId;
   run('UPDATE worlds SET journal_revision=? WHERE id=?',revision,id);
   let effect={kind:command.kind},strictClock=null,strictNow=null,completed=null;
   if(live(r)){
    // Only the explicitly migrated commands are enabled in this development
    // mode. Legacy laboratory commands never cross the normal time boundary.
    checkInput(['tick','sight','move','act','talk','commitment','courier','relax','aid','live-story','finish-after-death'].includes(command.kind),'正常时间不支持此操作或该事务尚未接入',409);
    strictNow=now();const elapsed=LiveClock.tick(clockRecord(id),strictNow);strictClock=elapsed.clock;completed=settleLive(id,r,elapsed.seconds);
   }
   if(command.kind==='tick'){
    checkInput(live(r)&&Object.keys(command).length===1,'不接受客户端时长',409);
    effect={kind:'tick',completed};
   }else if(command.kind==='finish-after-death'){
    checkInput(live(r)&&Object.keys(command).length===1&&LiveClock.finishing(r.s,Sim.END)>0,'仅死亡后可推演剩余百年',409);
    appendOp(id,r,'wait',LiveClock.finishing(r.s,Sim.END));r.hour=0;
   }else if(command.kind==='sight'){
    const region=command.region??0,offset=command.offset??0;
    checkInput(!r.s.dead,'此生已尽，此处仅旁观后世',409);
    const actors=observed(id,r,region,offset,command.camera);
    let created=0;for(const a of actors)created+=+activate(id,r,r.society.person(a.slot),'sight',r.s.day,Math.floor(r.hour*3600),eventKey);
    effect={kind:'sight',visible:actors.map(a=>a.id),created};
   }else if(command.kind==='move'){
    checkInput(isTown(r)&&!r.s.dead,'仅在城坊实验中可以移动',409);
    checkInput(Object.keys(command).every(k=>['kind','dx','dz','yaw','pitch','aspect'].includes(k)),'移动参数无效');
    if(live(r)){checkInput(typeof command.dx==='number'&&typeof command.dz==='number'&&Number.isFinite(command.dx+command.dz),'移动参数无效');const m=LiveClock.move(strictClock,strictNow,Math.hypot(command.dx,command.dz));checkInput(m.allowed,'移动过快，请沿道路正常行走',409);strictClock=m.clock}
    const {next,blocked,distance}=Town().move(r,pose(id),command,M);
    run('UPDATE world_camera SET x=?,z=?,y=?,yaw=?,pitch=?,focal=?,aspect=? WHERE world=?',next.x,next.z,next.y,next.yaw,next.pitch,next.focal,next.aspect,id);
    const actors=Town().visible(r,next,M);let created=0;for(const a of actors)created+=+activate(id,r,r.society.person(a.slot),'sight',r.s.day,Math.floor(r.hour*3600),eventKey);
    effect={kind:'move',blocked,distance,visible:actors.map(a=>a.id),created};
   }else if(command.kind==='wait'){
    checkInput(integer(command.days,1,Math.min(3600,Sim.END-r.s.day)),'推演天数无效');
    appendOp(id,r,'wait',command.days);if(r.s.day===Sim.END)r.hour=0;
   }else if(command.kind==='clock'){
    const precise=isTown(r)&&[1,2].includes(r.s.config.townScheduleVersion)&&Object.keys(command).every(k=>['kind','seconds'].includes(k))&&integer(command.seconds,1,86400);
    checkInput(precise||Object.keys(command).every(k=>['kind','hours'].includes(k))&&integer(command.hours,1,8640),'时间跨度无效');
    const sum=Math.round(r.hour*3600)+(precise?command.seconds:command.hours*3600),days=Math.floor(sum/86400);checkInput(r.s.day+days<=Sim.END&&r.s.day<Sim.END,'百年边界',409);
    if(days)appendOp(id,r,'wait',days);r.hour=r.s.day===Sim.END?0:(sum%86400)/3600;
   }else if(command.kind==='story-choice'){
    checkInput(Object.keys(command).every(k=>['kind','eventId','choiceId','region'].includes(k))&&integer(command.region,0,999)&&typeof command.eventId==='string'&&typeof command.choiceId==='string','故事选项参数无效');
    const chosen=Events.select(r.s,Sim,command.eventId,command.choiceId,command.region),before={food:r.s.food,coins:r.s.coins,day:r.s.day};
    if(chosen.action!=='abstain')appendOp(id,r,chosen.action,'');
    appendOp(id,r,'story-choice',{eventId:command.eventId,choiceId:command.choiceId,action:chosen.action,day:r.s.day});
    if(r.s.day===Sim.END)r.hour=0;
    effect={kind:'story-choice',eventId:command.eventId,choiceId:command.choiceId,action:chosen.action,delta:{food:r.s.food-before.food,coins:r.s.coins-before.coins,day:r.s.day-before.day}};
   }else if(command.kind==='live-story'){
    checkInput(live(r)&&Object.keys(command).every(k=>['kind','action','answer'].includes(k)),'故事参数无效',409);
    const at=Town().storyAccess(r,pose(id)),action=command.action;
    checkInput(action==='decline'||((action==='start'||action==='read')?at.well:action==='answer'&&at.hall),'请实际到坊井或讲堂，不能远程解题',409);
    const {kind,...args}=command;effect=appendOp(id,r,'live-story',{...args,sec:Math.round(r.hour*3600)});
   }else if(command.kind==='relax'){
    checkInput(Object.keys(command).every(k=>['kind','action','region','direction'].includes(k)),'日常操作字段无效');
    const {kind,...args}=command;
    if(live(r)){const zone=LiveRelax.zone(args.action);checkInput(zone&&args.region===0,'仅正常城坊活动');checkInput(Town().relaxAccess(r,pose(id))[zone],'请实际走到河埠或试验田，不能远程操作',409);effect=appendOp(id,r,'live-relax',{...args,sec:Math.round(r.hour*3600)})}
    else effect=appendOp(id,r,'relax',args);if(r.s.day===Sim.END)r.hour=0;
   }else if(command.kind==='act'){
    checkInput(['observe','work','eat','rest','farm','irrigate','teach','relief','explore','craft','plant','organize','petition','trade'].includes(command.action),'不支持的世界行动');
    if(live(r)){checkInput(Object.keys(command).every(k=>['kind','action'].includes(k)),'事务参数无效');const result=appendOp(id,r,'live-start',{id:command.action,arg:'',sec:Math.round(r.hour*3600)});effect={kind:'act',result}}
    else appendOp(id,r,command.action,'');if(r.s.day===Sim.END)r.hour=0;
   }else if(command.kind==='commitment'){
    effect=chooseCommitment(id,r,eventKey,command);
   }else if(command.kind==='courier'){
    effect=dispatchCourier(id,r,eventKey,command);
   }else if(command.kind==='corridor-control'){
    checkInput(Object.keys(command).every(k=>['kind','edgeId','enabled'].includes(k))&&typeof command.enabled==='boolean'&&Corridor.edges.some(e=>e.id===command.edgeId),'走廊控制无效');
    checkInput(w.dimension==='counterfactual'&&r.s.config.era==='tang','只有唐代假设时间线可以更改走廊',409);
    run('INSERT INTO corridor_controls VALUES(?,?,?,?) ON CONFLICT(world,edge_id) DO UPDATE SET enabled=excluded.enabled,changed_day=excluded.changed_day',id,command.edgeId,+command.enabled,r.s.day);
    effect={kind:'corridor-control',edgeId:command.edgeId,enabled:command.enabled};
   }else if(command.kind==='aid'){
    checkInput(typeof command.personId==='string','缺少人物ID');
    const resident=query('SELECT * FROM residents WHERE world=? AND person_id=? AND first_seen_day IS NOT NULL',id,command.personId);
    checkInput(resident,'尚未核实这户人家的身份',409);
    const target=r.society.person(resident.slot);
    checkInput(target.personId===resident.person_id,'人物已离开当前世代',409);
    if(live(r)){checkInput(Object.keys(command).every(k=>['kind','personId'].includes(k)),'当面送粮字段无效');nearbyResident(id,r,command);appendOp(id,r,'live-handover',{slot:target.id,personId:target.personId})}
    else appendOp(id,r,'deliver','relief/'+target.id);if(r.s.day===Sim.END)r.hour=0;
    run('UPDATE residents SET aid_count=aid_count+1 WHERE world=? AND person_id=?',id,target.personId);
    remember(id,target.personId,eventKey,'aid',r.s.day,'玩家送来两份口粮');enrich(id,r,target);
    effect={kind:'aid',personId:target.personId,region:target.region,edge:influenceEvent(id,r,eventKey,'aid',target.region)};
   }else if(command.kind==='talk'){
    checkInput(typeof command.personId==='string','缺少人物ID');
    const {resident,target:speaker}=nearbyResident(id,r,command);
    const repeated=live(r)&&query("SELECT 1 AS yes FROM resident_memories WHERE world=? AND person_id=? AND kind='talk' AND day=? LIMIT 1",id,speaker.personId,r.s.day);
    if(repeated){effect={kind:'talk',personId:speaker.personId,repeat:true,queued:0};}
    else{
    if(live(r)){if(!r.s.liveAction)appendOp(id,r,'live-start',{id:'talk',arg:speaker.personId,sec:Math.round(r.hour*3600)});}
    else appendOp(id,r,'talk',speaker.personId);if(r.s.day===Sim.END)r.hour=0;
    run('UPDATE residents SET talk_count=talk_count+1 WHERE world=? AND person_id=?',id,speaker.personId);
    const awareness=knownExposure(id,speaker.personId,r.s.day);
    remember(id,speaker.personId,eventKey,'talk',r.s.day,awareness?.topic?'与玩家攀谈：'+awareness.topic+'（推演）':'与玩家攀谈');enrich(id,r,speaker);
    const still=r.society.person(resident.slot);
    effect={kind:'talk',personId:speaker.personId,...(live(r)?{deepening:r.s.liveAction?.id==='talk'&&r.s.liveAction.arg===speaker.personId}:{}),queued:!r.s.dead&&still.personId===speaker.personId?queueHousehold(id,r,still,eventKey):0,modeledTopic:awareness?.topic??null};
    }
   }else checkInput(false,'未知命令');
   if(isTown(r)&&[1,2].includes(r.s.config.townScheduleVersion)&&(['wait','clock'].includes(command.kind)||live(r)&&command.kind==='tick')&&!r.s.dead){
    // Only the final, explicitly observed instant counts; skipped hours
    // do not invent encounters with everybody who passed while unseen.
    const current=pose(id);
    // A natural tick cannot stop time because a resident moved past the
    // player. Legacy explicit jumps still validate the landing.
    if(!live(r))checkInput(!Town().currentPositions(r,M).some(p=>Math.hypot(p.x-current.x,p.z-current.z)<.62),'该时刻有人在当前位置，请先移步',409);
    const actors=Town().visible(r,current,M);let created=0;for(const a of actors)created+=+activate(id,r,r.society.person(a.slot),'sight',r.s.day,Math.floor(r.hour*3600+1e-6),eventKey);
    effect={...effect,visible:actors.map(a=>a.id),created};
   }
   const delivered={...deliverDue(id,r),...settleCouriers(id,r)};settleCommitments(id,r);refresh(id,r);r.revision=revision;
   if(strictClock)storeClock(id,strictClock);
   run('UPDATE worlds SET revision=?,hour=?,state_hash=? WHERE id=?',revision,r.hour,signature(r),id);
   const result={...snapshot(id,r,command.region??0),effect:{...effect,...delivered}};
   run('INSERT INTO commands VALUES(?,?,?,?,?,?)',id,revision,commandId,requestHash,JSON.stringify(command),JSON.stringify(result));
   journal.record(id,revision,r.s.day,r.hour,signature(r));
   db.exec('COMMIT');return result;
  }catch(e){db.exec('ROLLBACK');invalidate(id);throw e}
 }
 function fork(id,body){
  checkInput(body&&Object.keys(body).every(k=>['expectedRevision','fromRevision','commandId','label'].includes(k))&&integer(body.expectedRevision,0,100000000)&&
    (body.fromRevision===undefined||integer(body.fromRevision,0,body.expectedRevision))&&typeof body.commandId==='string'&&/^[A-Za-z0-9_-]{1,80}$/.test(body.commandId)&&typeof body.label==='string'&&body.label.trim().length>0&&body.label.length<=40,'分叉参数无效');
  const chosen=body.fromRevision??body.expectedRevision;let newId;
  db.exec('BEGIN IMMEDIATE');
  try{
   const parent=row(id);checkInput(parent,'时间线不存在',404);
   const prior=query('SELECT * FROM worlds WHERE parent_world=? AND fork_key=?',id,body.commandId);
   if(prior){
    checkInput(prior.parent_revision===chosen&&(prior.fork_expected_revision??prior.parent_revision)===body.expectedRevision&&prior.branch_label===body.label,'分叉命令ID已用于不同请求',409);
    const result=snapshot(prior.id);db.exec('COMMIT');return result
   }
   checkInput(parent.revision===body.expectedRevision,'父时间线已更新，请重新核对',409);
   const point=journal.point(id,chosen);checkInput(point,'该历史版本没有保存的时间点，不能虚构恢复',409);
   if(chosen===parent.revision)checkInput(parent.state_hash===point.stateHash,'当前版本摘要不一致',500);
   newId=randomUUID();const dimension=parent.dimension==='history'?'counterfactual':parent.dimension;
   run(`INSERT INTO worlds(id,config,revision,hour,state_hash,dimension,pack_id,parent_world,parent_revision,parent_hash,branch_day,branch_label,fork_key,fork_expected_revision)
    VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,newId,parent.config,0,point.hour,point.stateHash,dimension,parent.pack_id,id,chosen,point.stateHash,point.day,body.label,body.commandId,body.expectedRevision);
   if(chosen===parent.revision){
    for(const table of journal.tables){
     const names=all('PRAGMA table_info('+table+')').map(c=>c.name).filter(n=>n!=='world').join(',');
     run('INSERT INTO '+table+'(world,'+names+') SELECT ?,'+names+' FROM '+table+' WHERE world=?',newId,id)
    }
   }else journal.copyAt(id,newId,chosen);
   const r=get(newId);if(live(r))createClock(newId);
   checkInput(r.s.day===point.day&&signature(r)===point.stateHash,'历史点摘要不一致',500);
   refresh(newId,r);journal.record(newId,0,point.day,point.hour,point.stateHash);
   const result=snapshot(newId,r);db.exec('COMMIT');return result
  }catch(e){db.exec('ROLLBACK');if(newId)invalidate(newId);throw e}
 }
 function points(id,limit=100,offset=0){
  checkInput(!!row(id),'时间线不存在',404);
  checkInput(integer(limit,1,200)&&integer(offset,0,100000000),'时间点分页无效');return journal.list(id,limit,offset)
 }
 function contacts(id,limit=50,offset=0){
  const r=get(id);checkInput(integer(limit,1,200)&&integer(offset,0,3000000),'分页无效');
  return all('SELECT * FROM residents WHERE world=? ORDER BY first_day,person_id LIMIT ? OFFSET ?',id,limit,offset).map(row=>({...M.profile(r,row),source:row.source,firstSeenDay:row.first_seen_day,firstActivatedDay:row.first_day,heardCount:row.heard_count,lastHeardDay:row.last_heard_day,detailLevel:row.detail_level,
   encounters:row.seen_count,talks:row.talk_count,aidCount:row.aid_count,details:JSON.parse(row.detail_json),
   edgeExposure:knownExposure(id,row.person_id,r.s.day),memories:all('SELECT kind,day,summary FROM resident_memories WHERE world=? AND person_id=? ORDER BY day DESC,command_id DESC LIMIT 30',id,row.person_id)}));
 }
 function decorateScene(id,r,region,offset){
  const f=sceneFor(id,r,region,offset);
  const q=db.prepare('SELECT first_seen_day,heard_count,last_heard_day,detail_level FROM residents WHERE world=? AND person_id=?');
  return {...f,revision:r.revision,actors:f.actors.map(a=>{
   const known=q.get(id,a.id);return {...a,seen:known?.first_seen_day!=null,detailLevel:known?.detail_level??0,heardCount:known?.heard_count??0,lastHeardDay:known?.last_heard_day??null,edgeExposure:known?knownExposure(id,a.id,r.s.day):null}
  })};
 }
 function getScene(id,region,offset){return decorateScene(id,get(id),region,offset)}
 function liveView(id){
  const r=get(id);checkInput(live(r),'只有自然时间城坊支持实时观察',409);
  const committedHour=r.hour,committedHash=signature(r),sec=Math.round(committedHour*3600),elapsed=LiveClock.tick(clockRecord(id),now()).seconds;
  const stamp=r.s.day*86400+sec+elapsed;
  const boundary=!r.s.dead&&r.s.day<Sim.END&&(sec+elapsed>=86400||r.s.liveAction&&stamp>=r.s.liveAction.dueAt);
  if(boundary)return {needsTick:true,reason:'boundary',revision:r.revision};
  try{
   if(!r.s.dead&&r.s.day<Sim.END)r.hour=(sec+elapsed)/3600;
   const scene=decorateScene(id,r,0,0),observedAt=r.s.day*86400+Math.round(r.hour*3600);
   // Only newly observed identities or an actual minute-separated repeat
   // need a journal event. Never invent contacts during an offline gap.
   if(!r.s.dead&&scene.actors.some(a=>{const prior=query('SELECT first_seen_day,last_seen_stamp FROM residents WHERE world=? AND person_id=?',id,a.id);return !prior||prior.first_seen_day===null||observedAt-(prior.last_seen_stamp??-60)>=60}))return {needsTick:true,reason:'observed-contact',revision:r.revision};
   const world=snapshot(id,r);world.stateHash=committedHash;world.committedHour=committedHour;world.livePreview=true;
   return {needsTick:false,revision:r.revision,world,scene};
  }finally{r.hour=committedHour}
 }
 function artTarget(id,personId){const r=get(id);checkInput(isTown(r)&&live(r)&&/^n\d{1,6}g\d{1,2}$/.test(personId??''),'仅正常城坊中的指定街坊可导出美术目标',409);return require('./art-target.cjs').target(r,sceneFor(id,r,0,0),personId)}
 function renderState(id){const r=get(id);checkInput(isTown(r),'此时间线不是城坊实验',409);return {...Town().renderState(r),stateHash:signature(r),revision:r.revision}}
 function stories(id,region=0,diagnostic=false){
  const r=get(id);checkInput(integer(region,0,999),'地区无效');
  const {patterns,story}=require('../training/story-patterns.cjs'),selectedPatterns=r.s.config.worldPack?r.s.config.worldPack.storyPatterns.map(id=>patterns.find(p=>p.id===id)):patterns,record=Chronicle.current(r.s,true);
  if(!selectedPatterns.length)return [];
  const match=record?.kind==='drought'?'river-supply':record?.kind==='epidemic'?'clinic-record':record?.kind==='migration'?'new-neighbor':null;
  const offset=parseInt(sha([r.s.config.seed,r.s.day,region,r.revision]).slice(0,8),16)%selectedPatterns.length;
  const ids=[...new Set([selectedPatterns.some(p=>p.id===match)?match:null,selectedPatterns[offset].id,selectedPatterns[(offset+7)%selectedPatterns.length].id].filter(Boolean))];
  return ids.map(id=>{
   const result=story(r.s,M,patterns.find(p=>p.id===id),region);
   return {...result,preview:{source:'exact-rule-snapshot',executed:false,revision:r.revision},...(diagnostic?{modelPreview:require('../training/transition.cjs').recommend(r.s,region,result.output.choices)}:{})}
  })
 }
 function commitments(id,personId){const r=get(id);checkInput(personId===undefined||/^n\d{1,6}g\d{1,2}$/.test(personId),'人物ID无效');return commitmentView(id,r,personId)}
 function audit(id,limit=100,offset=0){
  get(id);checkInput(integer(limit,1,200)&&integer(offset,0,100000000),'分页无效');
  return all('SELECT revision,command_id,body,result FROM commands WHERE world=? ORDER BY revision LIMIT ? OFFSET ?',id,limit,offset).map(x=>({revision:x.revision,id:x.command_id,command:JSON.parse(x.body),effect:JSON.parse(x.result).effect}));
 }
 // An existing store gains a baseline at its *current* verified revision.
 // It cannot claim snapshots before the migration. New worlds record v0.
 for(const w of all('SELECT * FROM worlds WHERE NOT EXISTS(SELECT 1 FROM world_points p WHERE p.world=worlds.id)')){
  db.exec('BEGIN IMMEDIATE');try{const r=get(w.id,w);journal.baseline(w.id,w.revision,r.s.day,r.hour,w.state_hash);db.exec('COMMIT')}catch(e){db.exec('ROLLBACK');invalidate(w.id);db.close();throw e}
 }
 return {sqlite,create,fork,points,figures:(version=G.registryVersion)=>{checkInput([1,2,3].includes(version),'未知历史人物名录版本');return G.registry(M.ChronicleLives,version)},snapshot:(id,region=0)=>snapshot(id,get(id),region),mutate,contacts,scene:getScene,liveView,artTarget,renderState,exposure:(id,region)=>{const r=get(id);checkInput(region===undefined||integer(region,0,999),'地区无效');return exposureStats(id,r.s.day,region)},audit,stories,commitments,close(){for(const id of cache.keys())invalidate(id);db.close()}};
}
module.exports={openStore,hasWalResetFix};
