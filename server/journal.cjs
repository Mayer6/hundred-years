'use strict';
// A sparse row-version journal for committed historical points. We do not
// serialize a million residents or entire DB per tick. Derived per-day fields
// of individually activated residents are recomputed from the selected prefix.
const tables={
 operations:['seq'],
 residents:['person_id'],
 messages:['message_id'],
 edges:['source_id','target_id','kind'],
 resident_memories:['person_id','command_id','kind'],
 influence:['event_id','kind','region'],
 local_exposure_people:['person_id'],
 local_exposure_receipts:['event_id','kind','region','person_id'],
 couriers:['courier_id'],
 courier_hops:['courier_id','step'],
 corridor_controls:['edge_id'],
 commitments:['promise_id'],
 world_camera:[]
};
const derived=new Set(['last_day','age','active_current','alive','health','assets','activity']);
function createJournal(db){
 db.exec(`CREATE TABLE IF NOT EXISTS world_points(world TEXT NOT NULL REFERENCES worlds(id), revision INTEGER NOT NULL, day INTEGER NOT NULL, hour REAL NOT NULL, state_hash TEXT NOT NULL, PRIMARY KEY(world,revision));
 CREATE TABLE IF NOT EXISTS world_history(world TEXT NOT NULL REFERENCES worlds(id), revision INTEGER NOT NULL, table_name TEXT NOT NULL, row_key TEXT NOT NULL, row_json TEXT, PRIMARY KEY(world,revision,table_name,row_key));
 CREATE INDEX IF NOT EXISTS world_history_key ON world_history(world,table_name,row_key,revision DESC);`);
 const schemas={};
 for(const [name,keys] of Object.entries(tables)){
  const cols=db.prepare('PRAGMA table_info('+name+')').all().map(c=>c.name).filter(c=>c!=='world'&&!(name==='residents'&&derived.has(c)));
  if(!keys.every(k=>cols.includes(k)))throw Error('Journal primary key mismatch');
  schemas[name]={cols,keys};
  const expr=(xs,ref)=>xs.map(c=>(ref?ref+'.':'')+c).join(',');
  const key=ref=>'json_array('+expr(keys,ref)+')',json=ref=>'json_object('+cols.map(c=>"'"+c+"',"+(ref?ref+'.':'')+c).join(',')+')';
  const insert=(ref,body)=>`INSERT INTO world_history VALUES(${ref}.world,(SELECT journal_revision FROM worlds WHERE id=${ref}.world),'${name}',${key(ref)},${body}) ON CONFLICT(world,revision,table_name,row_key) DO UPDATE SET row_json=excluded.row_json;`;
  db.exec(`CREATE TRIGGER IF NOT EXISTS hy_journal_${name}_insert AFTER INSERT ON ${name} BEGIN ${insert('NEW',json('NEW'))} END;
  CREATE TRIGGER IF NOT EXISTS hy_journal_${name}_update AFTER UPDATE OF ${cols.join(',')} ON ${name} WHEN ${cols.map(c=>'OLD.'+c+' IS NOT NEW.'+c).join(' OR ')} BEGIN ${insert('NEW',json('NEW'))} END;
  CREATE TRIGGER IF NOT EXISTS hy_journal_${name}_delete AFTER DELETE ON ${name} BEGIN ${insert('OLD','NULL')} END;`);
 }
 const point=db.prepare('INSERT INTO world_points VALUES(?,?,?,?,?)'),getPoint=db.prepare('SELECT revision,day,hour,state_hash AS stateHash FROM world_points WHERE world=? AND revision=?');
 function record(id,revision,day,hour,hash){point.run(id,revision,day,hour,hash)}
 function baseline(id,revision,day,hour,hash){
  db.prepare('UPDATE worlds SET journal_revision=? WHERE id=?').run(revision,id);
  for(const [name,{cols,keys}] of Object.entries(schemas)){
   const key='json_array('+keys.join(',')+')',json='json_object('+cols.map(c=>"'"+c+"',"+c).join(',')+')';
   db.prepare(`INSERT INTO world_history(world,revision,table_name,row_key,row_json) SELECT world,?,'${name}',${key},${json} FROM ${name} WHERE world=? ON CONFLICT(world,revision,table_name,row_key) DO UPDATE SET row_json=excluded.row_json`).run(revision,id)
  }
  record(id,revision,day,hour,hash)
 }
 function list(id,limit=100,offset=0){
  const range=db.prepare('SELECT min(revision) AS earliestRevision,max(revision) AS latestRevision,count(*) AS total FROM world_points WHERE world=?').get(id);
  return {...range,points:db.prepare('SELECT revision,day,hour,state_hash AS stateHash FROM world_points WHERE world=? ORDER BY revision DESC LIMIT ? OFFSET ?').all(id,limit,offset),
   note:'仅已真实提交并记录的版本点。旧数据库升级前缺失的中途状态不会被补造。'}
 }
 function copyAt(source,dest,revision){
  const q=db.prepare(`SELECT row_json FROM (
    SELECT row_json, row_number() OVER(PARTITION BY row_key ORDER BY revision DESC) AS ordinal FROM world_history WHERE world=? AND table_name=? AND revision<=?
  ) WHERE ordinal=1 AND row_json IS NOT NULL`);
  for(const [name,{cols}] of Object.entries(schemas)){
   const names=['world',...cols,...(name==='residents'?['last_day']:[])];
   const ins=db.prepare('INSERT INTO '+name+'('+names.join(',')+') VALUES('+names.map(()=>'?').join(',')+')');
   for(const {row_json} of q.iterate(source,name,revision)){
    const row=JSON.parse(row_json);if(!cols.every(c=>Object.hasOwn(row,c)))throw Error('Journal schema mismatch for '+name);
    ins.run(dest,...cols.map(c=>row[c]),...(name==='residents'?[-1]:[]))
   }
  }
 }
 return {tables:Object.keys(tables),record,baseline,point:(id,rev)=>getPoint.get(id,rev),list,copyAt}
}
module.exports={createJournal};
