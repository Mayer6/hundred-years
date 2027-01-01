'use strict';
// Bounded, optional street checkpoints for economic timeline forks. Position i
// means i actions have finished; checkpoint i is taken BEFORE events[i].
// The history never includes the whole simulation, arbitrary dialogue or
// nested save packets. The verified economic event log remains authoritative.
const StreetHistory=(()=>{
  const RECENT=24,ARCHIVE=16,MAX=131072;
  const own=(object,key)=>Object.prototype.hasOwnProperty.call(object,key);
  const copy=value=>value===undefined?undefined:JSON.parse(JSON.stringify(value));
  const allowed=(id,env)=>validResidentId(id)&&(env==='都城'||
    (env==='乡村'?Number(id.slice(1))<=48:env==='山林'&&['p0','p28','p29','p30'].includes(id)));
  const count=env=>env==='都城'?89:env==='乡村'?48:env==='山林'?4:0;
  // Compact rows put animation phase beside the transform. Five numbers are
  // enough for a stranger. Store the numeric slot and omit default fields.
  function pack(row){
    const [id,x,z,rot,memory,stamp,mood,gift,follow,stride,alert,fear]=row;
    const short=[Number(id.slice(1)),x,z,rot,stride];
    return memory||stamp!==-1||mood||gift!==-1||follow||alert||fear?
      short.concat(memory,stamp,mood,gift,follow,alert,fear):short
  }
  function unpack(row){
    const [id,x,z,rot,stride,memory=0,stamp=-1,mood=0,gift=-1,follow=0,alert=0,fear=0]=row;
    return ['p'+id,x,z,rot,memory,stamp,mood,gift,follow,stride,alert,fear]
  }
  function expand(entry){
    const [, , ,rows,alarm,lost,pursuit]=entry;
    const data={residents:{v:1,people:rows.map(unpack)}};
    if(alarm!==null)data.residents.alarm=alarm.slice();
    if(lost!==null)data.lost=copy(lost);
    if(pursuit!==null)data.pursuit=copy(pursuit);
    if(entry[7])data.recollections=copy(entry[7]);
    return data
  }
  function encode(index,day,scene,seed){
    const read=v=>typeof v?.save==='function'?v.save():v;
    const r=read(scene.residents);
    const item=[index,day,1,r.people.map(pack),r.alarm?.slice()||null,
      copy(read(scene.lost))??null,copy(read(scene.pursuit))??null];
    // The eighth field is optional, keeping original hy-1 checkpoints
    // readable and not materialising a notebook in an untouched world.
    const history=seed===undefined?null:read(scene.recollections);
    if(history)item.push(copy(history));
    return item
  }
  function archive(entry){
    const [index,day,,rows,,lost,pursuit]=entry;
    // Sparse snapshots omit strangers and all live escorts, alerts and
    // pursuits. A remembered person's old location remains a legal input to
    // the ordinary scene loader, which checks the actual collision geometry.
    const memories=[];
    for(const r of rows){
      if(r.length<12||(!r[5]&&r[6]===-1&&!r[7]&&r[8]===-1))continue;
      memories.push([r[0],r[1],r[2],r[3],0,r[5],r[6],r[7],r[8],0,0,0])
    }
    return [index,day,0,memories,null,lost?.phase==='returned'?lost:null,
      pursuit&&pursuit.phase!=='running'?pursuit:null]
  }
  const memoryKey=entry=>JSON.stringify([entry[3].map(r=>[r[0],r[5],r[6],r[7],r[8]]),entry[5],entry[6]]);
  function validEntry(entry,env,seed){
    if(!Array.isArray(entry)||![7,8].includes(entry.length))return false;
    const [index,day,full,rows,alarm,lost,pursuit]=entry;
    if(!Number.isSafeInteger(index)||index<0||index>49999||!Number.isSafeInteger(day)||day<0||day>36000||
       (full!==0&&full!==1)||!Array.isArray(rows)||rows.length>count(env)||
       (full&&!rows.length)||alarm!==null&&(!Array.isArray(alarm)||alarm.length!==4))return false;
    if(entry.length===8&&(!full||!entry[7]||!validRecollections(entry[7],day,env,seed)))return false;
    if(!full&&(alarm!==null||lost&&lost.phase!=='returned'||pursuit&&pursuit.phase==='running'))return false;
    for(const r of rows){
      if(!Array.isArray(r)||(r.length!==5&&r.length!==12)||!r.every(Number.isSafeInteger)||
        !allowed('p'+r[0],env))return false;
      if(!full&&(r.length!==12||r[4]||r[9]||r[10]||r[11]))return false
    }
    if(lost!==null){
      if(env==='山林'||lost===undefined||!validLostSave(lost,day)||!lost.seen.every(id=>allowed(id,env)))return false
    }
    if(pursuit!==null){
      if(env==='山林'||pursuit===undefined||!validPursuitSave(pursuit,day,seed)||
        ![pursuit.owner,pursuit.runner,...pursuit.guards,...pursuit.witnesses].every(id=>allowed(id,env)))return false
    }
    const people={v:1,people:rows.map(unpack)};
    if(alarm)people.alarm=alarm;
    return validResidentSave(people,day,seed)&&validPursuitParty(pursuit??undefined,people)
  }
  function valid(data,events,env,seed){
    if(data===undefined)return true; // Legacy hy-1 journey or score record.
    if(!data||typeof data!=='object'||Array.isArray(data)||data.v!==1||!own(data,'points')||
       Object.keys(data).some(k=>k!=='v'&&k!=='points')||!Array.isArray(events)||!count(env)||
       !Array.isArray(data.points)||!data.points.length||data.points.length>1+RECENT+ARCHIVE)return false;
    let previous=-1,previousDay=-1,recent=0,compressed=0;
    for(const row of data.points){
      if(!validEntry(row,env,seed))return false;
      const [index,day,full]=row;
      if(index<=previous||day<previousDay||index>=events.length||events[index]?.[2]!==day)return false;
      if(full){
        if(index!==0&&++recent>RECENT)return false
      }else if(index===0||recent>0||++compressed>ARCHIVE)return false;
      previous=index;previousDay=day
    }
    // All fields are now bounded ASCII enums, numeric arrays or known IDs.
    return JSON.stringify(data).length<=MAX
  }
  function budget(packet){
    // The optional field is emitted before the check field. Leave room for
    // both names, punctuation and the check value at the matching archive cap.
    const text=JSON.stringify(packet);
    if(text.length<1200000)return MAX;
    const bytes=new TextEncoder().encode(text).byteLength;
    return Math.max(0,Math.min(MAX,(packet.version==='hy-2'?32*1024*1024:4000000)-bytes-80))
  }
  function create(data,events=[],env='都城',seed){
    if(!valid(data,events,env,seed))throw Error('街坊分叉记录无效');
    const points=copy(data?.points)||[];
    let lastArchiveKey=null;
    function capture(i,day,scene,merged=false){
      // An automatic wait update extends the existing action. Its original
      // before-image must survive, including after save/load halfway through.
      if(merged)return false;
      if(!scene||!scene.residents||!Number.isSafeInteger(i)||i<0||i>49999)return false;
      const item=encode(i,day,scene,seed);
      if(!validEntry(item,env,seed))throw Error('无法保存街坊分叉记录');
      let prior=points.length-1;
      while(prior>=0&&points[prior][0]>=i)prior--;
      if(prior>=0&&day<points[prior][1])throw Error('街坊分叉时间逆序');
      // A second capture at the same index is an explicit replacement.
      if(points.length&&points.at(-1)[0]>=i){
        while(points.length&&points.at(-1)[0]>=i)points.pop();
        lastArchiveKey=null
      }
      points.push(item);
      const n=points.length-RECENT-1;
      if(n>=0&&points[n][0]!==0&&points[n][2]){
        const small=archive(points[n]);
        if(lastArchiveKey===null&&n>0)lastArchiveKey=memoryKey(archive(points[n-1]));
        const key=memoryKey(small);
        if(lastArchiveKey===key)points.splice(n,1);
        else {points[n]=small;lastArchiveKey=key}
      }
      if(points.length>RECENT+ARCHIVE+(points[0]?.[0]===0?1:0))points.splice(points[0][0]===0?1:0,1);
      return true
    }
    function serialize(source,limit=MAX){
      if(!source.length||!Number.isFinite(limit)||limit<32)return undefined;
      const cap=Math.min(MAX,Math.floor(limit)),rows=source.slice();
      // Entries contain ASCII only. Measure once, then remove the oldest
      // non-initial checkpoints before sacrificing the newest or entry zero.
      let size=JSON.stringify({v:1,points:rows}).length;
      while(rows.length&&size>cap){
        const idx=rows.length>2&&rows[0][0]===0?1:0;
        if(rows.length>1)size--;
        size-=JSON.stringify(rows[idx]).length;rows.splice(idx,1)
      }
      return rows.length?{v:1,points:copy(rows)}:undefined
    }
    function fork(i){
      if(!Number.isSafeInteger(i)||i<0||i>50000)throw Error('分叉位置无效');
      let past=null;
      for(const entry of points){
        if(entry[0]>i)break;
        past=entry
      }
      // Never use live data on a missing checkpoint. For an old sparse
      // interval, only already-recorded memories and settled events return.
      const result=past?expand(past[0]===i?past:archive(past)):{};
      const prefix=serialize(points.filter(entry=>entry[0]<i));
      if(prefix)result.street=prefix;
      return result
    }
    function save(maxBytes){return serialize(points,maxBytes)}
    function stats(){
      return {count:points.length,full:points.filter(e=>e[2]).length,archived:points.filter(e=>!e[2]).length,
        first:points[0]?.[0]??null,last:points.at(-1)?.[0]??null,bytes:points.length?JSON.stringify({v:1,points}).length:0}
    }
    return {capture,fork,save,stats}
  }
  return {valid,budget,create}
})();
function createStreetHistory(data,events,environment,seed){return StreetHistory.create(data,events,environment,seed)}
function validStreetHistory(data,events,environment,seed){return StreetHistory.valid(data,events,environment,seed)}
function streetBudget(packet){return StreetHistory.budget(packet)}
