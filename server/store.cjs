'use strict';
const {DatabaseSync}=require('node:sqlite'),{createHash,randomUUID}=require('node:crypto');
const G=require('./global.cjs');
const People=require('./people.cjs');
const Relax=require('./relax.cjs');
const Events=require('../worlds/events.cjs');
const M=require('./model.cjs'),{Sim,Chronicle,PopulationEvidence,totalSlots,integer,checkInput}=M;
const sha=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const canonical=value=>Array.isArray(value)?value.map(canonical):value&&typeof value==='object'?Object.fromEntries(Object.keys(value).sort().map(k=>[k,canonical(value[k])])):value;
function hasWalResetFix(v){
 const [a,b,c]=String(v).split('.').map(Number);
 return a>3||a===3&&(b>51||b===51&&c>=3||b===50&&c>=7||b===44&&c>=6);
}
const signature=r=>sha({s:r.s,hour:r.hour});
function openStore(file){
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
 // Additive prototype schema migration; the original identity rows are untouched.
 const columns=new Set(db.prepare('PRAGMA table_info(residents)').all().map(c=>c.name));
 const worldColumns=new Set(db.prepare('PRAGMA table_info(worlds)').all().map(c=>c.name));
 const worldAdditions={dimension:"TEXT NOT NULL DEFAULT 'history'",pack_id:"TEXT NOT NULL DEFAULT 'core/history'",parent_world:'TEXT',parent_revision:'INTEGER',parent_hash:'TEXT',branch_day:'INTEGER',branch_label:'TEXT',fork_key:'TEXT'};
 for(const [name,type] of Object.entries(worldAdditions))if(!worldColumns.has(name))db.exec('ALTER TABLE worlds ADD COLUMN '+name+' '+type);
 db.exec('CREATE UNIQUE INDEX IF NOT EXISTS world_fork_key ON worlds(parent_world,fork_key) WHERE fork_key IS NOT NULL');
 const additions={seen_count:'INTEGER NOT NULL DEFAULT 0',last_seen_stamp:'INTEGER',talk_count:'INTEGER NOT NULL DEFAULT 0',aid_count:'INTEGER NOT NULL DEFAULT 0',detail_level:'INTEGER NOT NULL DEFAULT 0',detail_json:"TEXT NOT NULL DEFAULT '{}'"};
 for(const [name,type] of Object.entries(additions))if(!columns.has(name))db.exec('ALTER TABLE residents ADD COLUMN '+name+' '+type);
 if(!columns.has('seen_count'))db.exec('UPDATE residents SET seen_count=CASE WHEN first_seen_day IS NOT NULL THEN 1 ELSE 0 END,detail_level=CASE WHEN first_seen_day IS NOT NULL THEN 1 ELSE 0 END,last_seen_stamp=CASE WHEN first_seen_day IS NOT NULL THEN first_seen_day*86400 ELSE NULL END');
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
 function create(body){
  const c=M.config(body),id=randomUUID(),r=M.runtime(c);
  run('INSERT INTO worlds(id,config,revision,hour,state_hash,dimension,pack_id) VALUES(?,?,?,?,?,?,?)',id,JSON.stringify(c),0,r.hour,signature(r),c.worldPack?.dimension??'history',c.worldPack?.id??'core/history');r.revision=0;cache.set(id,r);while(cache.size>2)invalidate(cache.keys().next().value);
  return snapshot(id,r,0)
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
 function influenceEvent(id,r,eventId,kind,region){
  refresh(id,r);
  const current=query('SELECT count(*) AS n FROM residents WHERE world=? AND region=? AND active_current=1',id,region).n;
  const row=G.edge(kind,Math.max(0,1000-current),r.s.config.seed,eventId,region);
  run('INSERT INTO influence VALUES(?,?,?,?,?,?)',id,eventId,r.s.day,kind,region,JSON.stringify(row));return row
 }
 function globalModel(id,r){
  const current=query('SELECT coalesce(sum(active_current),0) AS n FROM residents WHERE world=?',id).n;
  const year=Chronicle.yearAt(r.s.config,r.s.day),pack=r.s.config.worldPack,fiction=pack&&pack.dimension!=='history';
  const named=fiction?[]:G.atYear(M.ChronicleLives,year);
  const partition=fiction?{year,total:pack.population.total,background:pack.population.total-current,distinctPersonModel:current,activatedOrdinary:current,reservedHistorical:0,unactivatedLocal:totalSlots-current,distantBackground:pack.population.total-totalSlots,
    regional:[{region:'author-world',total:pack.population.total,activatedOrdinary:current,unactivatedLocal:totalSlots-current,outerCohort:pack.population.total-totalSlots,reservedHistorical:0}],source:'作者设定 · 虚构世界，不是地球人口'}:G.partition(year,totalSlots,current,named);
  const modeled=all('SELECT model FROM influence WHERE world=? AND day<=? ORDER BY day DESC,event_id DESC LIMIT 100',id,r.s.day).map(x=>JSON.parse(x.model));
  return {population:partition,historicalCandidateCount:fiction?null:People.countAt(year),historicalCandidateStatus:'仅名录生卒时间候选，不参与人口重复计算或个人影响结算',namedDocumented:named.map(p=>({id:p.id,name:p.name,scopes:p.documentedScopes})),
   defaultDistantEdge:partition?G.edge('disconnected',partition.distantBackground,r.s.config.seed,'no-route',-1):null,
   pendingEdges:query('SELECT count(*) AS n FROM influence WHERE world=? AND day>?',id,r.s.day).n,recentEdges:modeled,
   note:'传播样本是各事件暴露量，重复接触不可相加为唯一人数。名人范围为实际史料记录，未设任意覆盖百分比。'}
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
 function queueTradeEdges(id,r,commandId){
  const year=Chronicle.yearAt(r.s.config,r.s.day),routes=r.s.config.worldPack?.dimension&&r.s.config.worldPack.dimension!=='history'?[]:G.tradeRoutes(year),out=[];
  for(const [i,route] of routes.entries()){
   const due=r.s.day+route.delayDays;if(due>Sim.END)continue;
   const targetYear=Chronicle.yearAt(r.s.config,due),named=G.atYear(M.ChronicleLives,targetYear);
   const base=G.partition(targetYear,totalSlots,0,named)?.regional.find(x=>x.region===route.region);
   if(!base)continue;
   const edge={...G.edge(route.kind,base.outerCohort,r.s.config.seed,commandId,route.region),dueDay:due,sourceDay:r.s.day,evidence:route.evidence};
   run('INSERT INTO influence VALUES(?,?,?,?,?,?)',id,commandId,due,route.kind,-100-i,JSON.stringify(edge));out.push(edge)
  }
  return out
 }
 function snapshot(id,r=get(id),region=0){
  checkInput(integer(region,0,999),'地区无效');
  const metadata=row(id);
  return {id,dimension:metadata.dimension,packId:metadata.pack_id,lineage:metadata.parent_world?{parent:metadata.parent_world,revision:metadata.parent_revision,hash:metadata.parent_hash,day:metadata.branch_day,label:metadata.branch_label}:null,revision:r.revision,day:r.s.day,hour:r.hour,calendarYear:Chronicle.yearAt(r.s.config,r.s.day),stateHash:signature(r),state:{food:r.s.food,coins:r.s.coins,health:r.s.health,trust:r.s.trust,dead:r.s.dead,score:Sim.score(r.s).total},
   authorStories:Events.list(r.s,Sim,region),relax:Relax.view(r.s,Chronicle),population:census(id,r),global:globalModel(id,r),region:r.society.region(region),weather:r.society.weather(region),
   messages:query("SELECT count(*) AS total,coalesce(sum(status='pending'),0) AS pending,coalesce(sum(status='delivered'),0) AS delivered,coalesce(sum(status='expired'),0) AS expired FROM messages WHERE world=?",id),
   edges:query('SELECT count(*) AS total FROM edges WHERE world=?',id).total,
   render:{source:'server',scene:'open-square-lab',region,year:Chronicle.yearAt(r.s.config,r.s.day)}};
 }
 function appendOp(id,r,kind,arg){
  checkInput(r.ops.length<50000,'时间线操作达到当前上限',409);
  const old=r.s.day;
  let effect=null;
  if(kind==='wait'){checkInput(integer(arg,1,Sim.END-old),'时间跨度无效');Sim.advance(r.s,arg)}
  else if(kind==='relax')effect=Relax.apply(r.s,arg,M);
  else if(kind==='story-choice')Events.mark(r.s,arg);
  else{const why=Sim.cost(r.s,kind,arg);checkInput(!why,why,409);Sim.act(r.s,kind,arg)}
  r.ops.push([kind,arg,old]);run('INSERT INTO operations VALUES(?,?,?,?,?)',id,r.ops.length,kind,JSON.stringify(arg),old);r.society.sync();return effect;
 }
 function deliverDue(id,r){
  let newContacts=0,delivered=0,expired=0;
  // Identity at actual delivery day, not the identity at the end of a jump.
  // A known unchanged generation can be checked cheaply; only a crossed
  // generation boundary needs an isolated, disposable cohort calculation.
  const historical=new Map();
  for(const msg of all("SELECT * FROM messages WHERE world=? AND status='pending' AND due_day<=? ORDER BY due_day,message_id",id,r.s.day)){
   let target=r.society.person(msg.target_slot);
   if(target.personId!==msg.target_id||target.joinedDay>msg.due_day){
    if(!historical.has(msg.due_day))historical.set(msg.due_day,M.makePopulation({seed:r.s.config.seed,era:r.s.config.era,locals:0,day:msg.due_day}));
    target=historical.get(msg.due_day).person(msg.target_slot)
   }
   if(target.personId!==msg.target_id){
    run("UPDATE messages SET status='expired' WHERE world=? AND message_id=?",id,msg.message_id);expired++;continue
   }
   const original=JSON.parse(msg.target_snapshot);
   newContacts+=+activate(id,r,original,'household',msg.due_day,9*3600,msg.message_id);
   run("UPDATE messages SET status='delivered',delivered_day=? WHERE world=? AND message_id=?",msg.due_day,id,msg.message_id);
   run('UPDATE residents SET heard_count=heard_count+1,last_heard_day=? WHERE world=? AND person_id=?',msg.due_day,id,msg.target_id);
   remember(id,msg.target_id,msg.message_id,'household',msg.due_day,'从同户成员收到游戏中的消息');
   influenceEvent(id,r,msg.message_id,'household',original.region);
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
   let effect={kind:command.kind};
   if(command.kind==='sight'){
    const region=command.region??0,offset=command.offset??0;
    checkInput(!r.s.dead,'此生已尽，此处仅旁观后世',409);
    const actors=M.visible(r,region,offset,command.camera);
    let created=0;for(const a of actors)created+=+activate(id,r,r.society.person(a.slot),'sight',r.s.day,Math.floor(r.hour*3600),eventKey);
    effect={kind:'sight',visible:actors.map(a=>a.id),created};
   }else if(command.kind==='wait'){
    checkInput(integer(command.days,1,Math.min(3600,Sim.END-r.s.day)),'推演天数无效');
    appendOp(id,r,'wait',command.days);if(r.s.day===Sim.END)r.hour=0;
   }else if(command.kind==='clock'){
    checkInput(integer(command.hours,1,8640),'时间跨度无效');
    const sum=r.hour+command.hours,days=Math.floor(sum/24);checkInput(r.s.day+days<=Sim.END&&r.s.day<Sim.END,'百年边界',409);
    if(days)appendOp(id,r,'wait',days);r.hour=r.s.day===Sim.END?0:sum%24;
   }else if(command.kind==='story-choice'){
    checkInput(Object.keys(command).every(k=>['kind','eventId','choiceId','region'].includes(k))&&integer(command.region,0,999)&&typeof command.eventId==='string'&&typeof command.choiceId==='string','故事选项参数无效');
    const chosen=Events.select(r.s,Sim,command.eventId,command.choiceId,command.region),before={food:r.s.food,coins:r.s.coins,day:r.s.day};
    if(chosen.action!=='abstain')appendOp(id,r,chosen.action,'');
    appendOp(id,r,'story-choice',{eventId:command.eventId,choiceId:command.choiceId,action:chosen.action,day:r.s.day});
    if(r.s.day===Sim.END)r.hour=0;
    effect={kind:'story-choice',eventId:command.eventId,choiceId:command.choiceId,action:chosen.action,delta:{food:r.s.food-before.food,coins:r.s.coins-before.coins,day:r.s.day-before.day}};
   }else if(command.kind==='relax'){
    checkInput(Object.keys(command).every(k=>['kind','action','region','direction'].includes(k)),'日常操作字段无效');
    const {kind,...args}=command;effect=appendOp(id,r,'relax',args);if(r.s.day===Sim.END)r.hour=0;
   }else if(command.kind==='act'){
    checkInput(['observe','work','eat','rest','farm','irrigate','teach','relief','explore','craft','plant','organize','petition','trade'].includes(command.action),'不支持的世界行动');
    const beforeTrade=r.s.counts.trade||0;appendOp(id,r,command.action,'');if(r.s.day===Sim.END)r.hour=0;
    if(command.action==='trade'&&(r.s.counts.trade||0)>beforeTrade)effect={kind:'act',action:'trade',scheduledEdges:queueTradeEdges(id,r,eventKey)};
   }else if(command.kind==='aid'){
    checkInput(typeof command.personId==='string','缺少人物ID');
    const resident=query('SELECT * FROM residents WHERE world=? AND person_id=? AND first_seen_day IS NOT NULL',id,command.personId);
    checkInput(resident,'尚未核实这户人家的身份',409);
    const target=r.society.person(resident.slot);
    checkInput(target.personId===resident.person_id,'人物已离开当前世代',409);
    appendOp(id,r,'deliver','relief/'+target.id);if(r.s.day===Sim.END)r.hour=0;
    run('UPDATE residents SET aid_count=aid_count+1 WHERE world=? AND person_id=?',id,target.personId);
    remember(id,target.personId,eventKey,'aid',r.s.day,'玩家送来两份口粮');enrich(id,r,target);
    effect={kind:'aid',personId:target.personId,region:target.region,edge:influenceEvent(id,r,eventKey,'aid',target.region)};
   }else if(command.kind==='talk'){
    checkInput(typeof command.personId==='string','缺少人物ID');
    const resident=query('SELECT * FROM residents WHERE world=? AND person_id=? AND first_seen_day IS NOT NULL',id,command.personId);
    checkInput(resident,'尚未见过这个人',409);
    const speaker=r.society.person(resident.slot);checkInput(speaker.personId===resident.person_id,'人物已离开当前世代',409);
    const offset=command.offset??0,c=M.camera(command.camera);
    const actor=M.visible(r,speaker.region,offset,c).find(a=>a.id===speaker.personId);
    checkInput(actor&&Math.hypot(actor.x-c.x,actor.z-c.z)<=4,'需靠近人物并看向他',409);
    appendOp(id,r,'talk',speaker.personId);if(r.s.day===Sim.END)r.hour=0;
    run('UPDATE residents SET talk_count=talk_count+1 WHERE world=? AND person_id=?',id,speaker.personId);
    remember(id,speaker.personId,eventKey,'talk',r.s.day,'与玩家攀谈');enrich(id,r,speaker);
    const still=r.society.person(resident.slot);
    effect={kind:'talk',personId:speaker.personId,queued:!r.s.dead&&still.personId===speaker.personId?queueHousehold(id,r,still,eventKey):0};
   }else checkInput(false,'未知命令');
   const delivered=deliverDue(id,r);refresh(id,r);r.revision=revision;
   run('UPDATE worlds SET revision=?,hour=?,state_hash=? WHERE id=?',revision,r.hour,signature(r),id);
   const result={...snapshot(id,r,command.region??0),effect:{...effect,...delivered}};
   run('INSERT INTO commands VALUES(?,?,?,?,?,?)',id,revision,commandId,requestHash,JSON.stringify(command),JSON.stringify(result));
   db.exec('COMMIT');return result;
  }catch(e){db.exec('ROLLBACK');invalidate(id);throw e}
 }
 function fork(id,body){
  checkInput(body&&integer(body.expectedRevision,0,100000000)&&typeof body.commandId==='string'&&/^[A-Za-z0-9_-]{1,80}$/.test(body.commandId)&&typeof body.label==='string'&&body.label.trim().length>0&&body.label.length<=40,'分叉参数无效');
  db.exec('BEGIN IMMEDIATE');
  try{
   const parent=row(id);checkInput(parent,'时间线不存在',404);
   const prior=query('SELECT * FROM worlds WHERE parent_world=? AND fork_key=?',id,body.commandId);
   if(prior){
    checkInput(prior.parent_revision===body.expectedRevision&&prior.branch_label===body.label,'分叉命令ID已用于不同请求',409);
    const result=snapshot(prior.id);db.exec('COMMIT');return result
   }
   checkInput(parent.revision===body.expectedRevision,'父时间线已更新，请重新核对',409);
   const source=get(id,parent),newId=randomUUID(),dimension=parent.dimension==='history'?'counterfactual':parent.dimension;
   run(`INSERT INTO worlds(id,config,revision,hour,state_hash,dimension,pack_id,parent_world,parent_revision,parent_hash,branch_day,branch_label,fork_key)
    VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)`,newId,parent.config,0,parent.hour,parent.state_hash,dimension,parent.pack_id,id,parent.revision,parent.state_hash,source.s.day,body.label,body.commandId);
   // Copy the current verified point, including pending messages and
   // historical resident memories. New actions/IDs are branch scoped.
   for(const table of ['operations','residents','messages','edges','resident_memories','influence']){
    const names=all('PRAGMA table_info('+table+')').map(c=>c.name).filter(n=>n!=='world').join(',');
    run('INSERT INTO '+table+'(world,'+names+') SELECT ?,'+names+' FROM '+table+' WHERE world=?',newId,id)
   }
   const result=snapshot(newId);db.exec('COMMIT');return result
  }catch(e){db.exec('ROLLBACK');throw e}
 }
 function contacts(id,limit=50,offset=0){
  const r=get(id);checkInput(integer(limit,1,200)&&integer(offset,0,3000000),'分页无效');
  return all('SELECT * FROM residents WHERE world=? ORDER BY first_day,person_id LIMIT ? OFFSET ?',id,limit,offset).map(row=>({...M.profile(r,row),source:row.source,firstSeenDay:row.first_seen_day,firstActivatedDay:row.first_day,heardCount:row.heard_count,lastHeardDay:row.last_heard_day,detailLevel:row.detail_level,
   encounters:row.seen_count,talks:row.talk_count,aidCount:row.aid_count,details:JSON.parse(row.detail_json),
   memories:all('SELECT kind,day,summary FROM resident_memories WHERE world=? AND person_id=? ORDER BY day DESC,command_id DESC LIMIT 30',id,row.person_id)}));
 }
 function getScene(id,region,offset){
  const r=get(id),f=M.scene(r,region,offset);
  const q=db.prepare('SELECT first_seen_day,heard_count,last_heard_day,detail_level FROM residents WHERE world=? AND person_id=?');
  return {...f,revision:r.revision,actors:f.actors.map(a=>{
   const known=q.get(id,a.id);return {...a,seen:known?.first_seen_day!=null,detailLevel:known?.detail_level??0,heardCount:known?.heard_count??0,lastHeardDay:known?.last_heard_day??null}
  })};
 }
 function stories(id,region=0){
  const r=get(id);checkInput(integer(region,0,999),'地区无效');
  const {patterns,story}=require('../training/story-patterns.cjs'),selectedPatterns=r.s.config.worldPack?r.s.config.worldPack.storyPatterns.map(id=>patterns.find(p=>p.id===id)):patterns,record=Chronicle.current(r.s,true);
  if(!selectedPatterns.length)return [];
  const match=record?.kind==='drought'?'river-supply':record?.kind==='epidemic'?'clinic-record':record?.kind==='migration'?'new-neighbor':null;
  const offset=parseInt(sha([r.s.config.seed,r.s.day,region,r.revision]).slice(0,8),16)%selectedPatterns.length;
  const ids=[...new Set([selectedPatterns.some(p=>p.id===match)?match:null,selectedPatterns[offset].id,selectedPatterns[(offset+7)%selectedPatterns.length].id].filter(Boolean))];
  return ids.map(id=>story(r.s,M,patterns.find(p=>p.id===id),region))
 }
 function audit(id,limit=100,offset=0){
  get(id);checkInput(integer(limit,1,200)&&integer(offset,0,100000000),'分页无效');
  return all('SELECT revision,command_id,body,result FROM commands WHERE world=? ORDER BY revision LIMIT ? OFFSET ?',id,limit,offset).map(x=>({revision:x.revision,id:x.command_id,command:JSON.parse(x.body),effect:JSON.parse(x.result).effect}));
 }
 return {sqlite,create,fork,figures:()=>G.registry(M.ChronicleLives),snapshot:(id,region=0)=>snapshot(id,get(id),region),mutate,contacts,scene:getScene,audit,stories,close(){for(const id of cache.keys())invalidate(id);db.close()}};
}
module.exports={openStore,hasWalResetFix};
