'use strict';
// Small, shared schema for menu imports and the in-world AI.
const residentMemories=[
  '', '曾与你相互作揖', '记得上回一道说话', '曾为你指路', '记得你曾帮过忙',
  '被你撞了一下', '目睹你冲撞行人', '听说街上起了争执', '听见你在街上大喊',
  '接受了你的赔礼', '曾与你同行', '还记得你来求助', '曾托你照应邻里',
  '还记得上回的买卖', '教过你本地的礼数', '曾出面制止争执', '记得你向邻里施粮',
  '听到呼救，赶来相助', '记得你给街坊传授技艺',
  '看见你拾起了货囊', '记得你归还了自己的货囊', '亲眼看见你物归原主',
  '看见你拿着货囊走远', '听见你替失主招呼', '还记得你帮忙寻找货囊',
  '感激你替自己追回布匹', '记得你帮忙报信，及时拦住了人', '记得你循着踪迹一路追来',
  '记得你拦下自己，劝自己交还布匹', '看见你帮布贩解了围', '惋惜布匹没能追回',
  '记得你尽力追赶，虽未赶上', '记得你当时只在一旁观望', '记得你为巡街卫士指明方向',
  '记得巡街时曾亲眼看见你引起骚动', '记得在街上查找过你的下落', '记得曾请你留步说明情况',
  '听过你的解释，知道事情已经说开', '记得你从街头走开，后来没再见到', '曾和同僚一道查看街头的动静'
];
// Only compact, bounded numeric values and known resident IDs cross the save
// boundary. Dialogue, route data and wall information are regenerated locally.
const validResidentId=id=>typeof id==='string'&&/^p(?:[0-9]|1[0-9]|2[0-46-9]|[3-8][0-9])$/.test(id);
// Shared by world creation and preflight validation. Array positions match
// the job names in world.js. Historical slot 25 was never assigned.
const residentJob=(()=>{
  const fixed=[4,0,1,2,5,0,4];
  const extra=[0,1,4,7,3,2,0,5,4,1,6,8,2,0,1,3,4];
  const jobs=Array.from({length:90},(_,i)=>i<7?fixed[i]:i<25?i%9:
    i<=30?[-1,3,2,7,1,8][i-25]:extra[(i-31)%extra.length]);
  return id=>{
    const n=Number.isInteger(id)?id:validResidentId(id)?Number(id.slice(1)):-1;
    return n>=0&&n<jobs.length?jobs[n]:-1
  }
})();
function jobAtDay(id,seed,day){
  const base=residentJob(id);
  return base===6&&seed!==undefined?residentCareer(id,seed,day)?.job??base:base
}
function validResidentSave(data,day=36000,seed){
  if(data===undefined)return true;
  if(!Number.isInteger(day)||day<0||day>36000||!data||Array.isArray(data)||data.v!==1||!Array.isArray(data.people)||data.people.length>89||
     Object.keys(data).some(k=>!['v','people','alarm'].includes(k)))return false;
  const seen=new Set();
  let following=0,alerted=0;
  const integer=(n,a,b)=>Number.isSafeInteger(n)&&n>=a&&n<=b;
  for(const p of data.people){
    if(!Array.isArray(p)||p.length!==12||!validResidentId(p[0])||seen.has(p[0]))return false;
    seen.add(p[0]);
    if(!integer(p[1],-72000,72000)||!integer(p[2],-72000,72000)||
       !integer(p[3],-3141,3141)||!integer(p[4],0,residentMemories.length-1)||
       !integer(p[5],-1,day)||!integer(p[6],-80,65)||!integer(p[7],-1,day)||
       !integer(p[8],0,1)||!integer(p[9],0,6284)||!integer(p[10],0,3)||!integer(p[11],0,600))return false;
    if(p[4]>=34&&p[4]<=39&&residentJob(p[0])!==3)return false;
    if(p[8]&&(jobAtDay(p[0],seed,day)===6||++following>3))return false;
    if(p[10]){
      if(p[10]!==data.alarm?.[2])return false;
      alerted++
    }
  }
  const a=data.alarm;
  return a===undefined||alerted>0&&Array.isArray(a)&&a.length===4&&integer(a[0],-72000,72000)&&integer(a[1],-72000,72000)&&
    integer(a[2],1,3)&&integer(a[3],1,600)
}


// Omitted on old journeys, in the woods, and before the first dropped pouch.
// No arbitrary coordinates or text are accepted from an imported event.
function validLostSave(data,day=36000){
  if(data===undefined)return true;
  if(!data||Array.isArray(data)||data.v!==1||Object.keys(data).some(k=>!['v','phase','day','seen','called','late'].includes(k)))return false;
  return Number.isInteger(day)&&day>=0&&day<=36000&&Number.isInteger(data.day)&&data.day>=0&&data.day<=day&&
    ['lost','carried','returned'].includes(data.phase)&&[0,1].includes(data.called)&&[0,1].includes(data.late)&&
    Array.isArray(data.seen)&&data.seen.length<=89&&data.seen.every(validResidentId)&&
    new Set(data.seen).size===data.seen.length&&(data.phase!=='lost'||!data.seen.length&&!data.late)
}

// A pursuit stores references to existing resident records and a route index,
// never new identities, world geometry, player rewards or arbitrary dialogue.
function validPursuitSave(data,day=36000,seed){
  if(data===undefined)return true;
  if(!data||Array.isArray(data)||data.v!==1)return false;
  const names=['v','phase','mode','day','owner','runner','guards','witnesses','leg','elapsed','trail','called','point','reason'];
  if(Object.keys(data).some(k=>!names.includes(k)))return false;
  const num=(x,lo,hi)=>Number.isSafeInteger(x)&&x>=lo&&x<=hi;
  if(!num(day,0,36000)||!num(data.day,0,day)||!num(data.leg,0,6)||!num(data.elapsed,0,42000)||
     !num(data.trail,0,3500)||!num(data.called,0,1)||!Array.isArray(data.point)||data.point.length!==2||
     !data.point.every(n=>num(n,-70000,70000)))return false;
  if(!Array.isArray(data.guards)||data.guards.length>2||
     !Array.isArray(data.witnesses)||data.witnesses.length>12)return false;
  const ids=[data.owner,data.runner,...data.guards,...data.witnesses];
  if(!ids.every(validResidentId)||new Set(ids).size!==ids.length||
     ids.some(id=>id==='p0'||id==='p5'))return false;
  // Reject a body with the wrong occupation before starting a world or
  // replacing the active timeline. This also applies to old unchecked saves.
  const civilian=id=>![3,6].includes(jobAtDay(id,seed,data.phase==='running'?day:data.day));
  if(residentJob(data.owner)!==0||!civilian(data.runner)||
     !data.guards.every(id=>residentJob(id)===3)||!data.witnesses.every(civilian))return false;
  if(!['watch','track','call','intercept'].includes(data.mode)||!!data.called!==!!data.guards.length)return false;
  if(data.mode==='watch'&&(data.trail||data.called)||data.mode==='call'&&!data.called)return false;
  if(data.phase==='running')return data.reason===''&&data.mode!=='intercept'&&data.elapsed<42000;
  if(data.phase==='caught')return data.reason==='player'&&data.mode==='intercept'||
    data.reason==='guard'&&data.mode==='call'&&!!data.called||
    data.reason==='trail'&&data.mode==='track'&&data.trail===3500&&!!data.called;
  return data.phase==='escaped'&&data.mode!=='intercept'&&['gate','timeout','left','jump'].includes(data.reason)
}

// Validate after validResidentSave and validPursuitSave. A running chase has
// real positions and active participants. Historical witnesses can finish
// pointing, resume their daily routine and later agree to accompany a player.
function validPursuitParty(data,peopleSave){
  if(data===undefined||data?.phase==='caught'||data?.phase==='escaped')return true;
  if(data?.phase!=='running'||!Array.isArray(peopleSave?.people)||
     !Array.isArray(data.guards)||!Array.isArray(data.witnesses))return false;
  const rows=new Map();
  for(const p of peopleSave.people){
    if(!Array.isArray(p)||p.length!==12||rows.has(p[0]))return false;
    rows.set(p[0],p)
  }
  return [data.owner,data.runner,...data.guards].every(id=>rows.get(id)?.[8]===0)&&
    data.witnesses.every(id=>rows.has(id))
}
