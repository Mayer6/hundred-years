'use strict';
// Natural-time town activities. The only clock is the authenticated game's
// authoritative elapsed time. The persisted op contains a server-supplied
// second; requests never accept it. Legacy region-3 lab is unchanged.
const {createHash}=require('node:crypto');
const DAY=86400, READY=4, WINDOW=14, GROW=6*DAY, EXPIRE=35*DAY;
const fishActions=new Set(['cast','reel','cancel']),gardenActions=new Set(['sow','water','harvest','clear']);
const source='长安城坊实验中的河埠和试验田；地点为现有游戏布局推定，产量为模拟值。';
const fail=(message,status=409)=>{throw Object.assign(Error(message),{status})};
const ensure=(ok,msg,status)=>{if(!ok)fail(msg,status)};
const fresh=()=>({fish:null,plot:null,lastFishDay:null,casts:0,harvests:0,caught:0,harvested:0});
function stamp(s,sec){ensure(Number.isInteger(sec)&&sec>=0&&sec<DAY,'服务器时刻不合法',400);return s.day*DAY+sec}
function drift(s,cast,day){const b=createHash('sha256').update([s.config.seed,cast,day,'town-fish-v1'].join(':')).digest();return ['left','center','right'][b.readUInt32LE()%3]}
function zone(action){return fishActions.has(action)?'fish':gardenActions.has(action)?'garden':null}
function view(s,Chronicle,sec,at={fish:false,garden:false}){
 const t=stamp(s,sec),st=s.relaxLive??fresh(),w=Chronicle.weather(s.config,s.day,sec/3600,0),storm=w.force>=6,cold=w.temperature<5;
 const fish=st.fish&&t<st.fish.expiresAt?st.fish:null,ready=!!fish&&t>=fish.readyAt;
 const plot=st.plot&&t<=st.plot.plantedAt+EXPIRE?st.plot:null,growing=plot?Math.max(0,t-plot.plantedAt):0;
 const matured=!!plot&&growing>=GROW,alive=!s.dead&&s.day<36000;
 return {site:0,source,at:{fish:!!at.fish,garden:!!at.garden},weather:{temperature:w.temperature,sky:w.sky,force:w.force},
  fish:{active:!!fish,ready,drift:ready?fish.drift:null,readyIn:fish?Math.max(0,fish.readyAt-t):0,expiresIn:fish?Math.max(0,fish.expiresAt-t):0,
   castable:alive&&!!at.fish&&!fish&&!storm&&st.lastFishDay!==s.day,cold,storm,caught:st.caught},
  garden:{plot:plot?{...plot,growthDays:Math.floor(growing/DAY),ready:matured,remainingSeconds:Math.max(0,GROW-growing),stage:matured?'可收获':growing>=3*DAY?'长叶':'萌芽'}:null,
   canSow:alive&&!!at.garden&&t+GROW<36000*DAY&&!plot&&s.food>=1,harvests:st.harvests,harvested:st.harvested},
  note:'真实经过的秒数和天数决定收竿和成熟；操作不推进日历，产物计入主世界口粮。'};
}
function apply(s,arg,{Sim,Chronicle}){
 ensure(s.config.playRulesVersion===1&&arg&&typeof arg==='object'&&!Array.isArray(arg)&&Object.keys(arg).every(k=>['action','region','direction','sec'].includes(k))&&arg.region===0,'仅正常城坊活动',400);
 ensure(!!zone(arg.action)&&(arg.action==='reel'?['left','center','right'].includes(arg.direction):arg.direction===undefined),'日常操作参数不合法',400);
 ensure(!s.dead&&s.day<Sim.END,'此生已尽或百年已满');
 const old=s.day,t=stamp(s,arg.sec),v=view(s,Chronicle,arg.sec,{fish:true,garden:true}),st=s.relaxLive??fresh();
 let gain=0,memo='';
 if(arg.action==='cast'){
  ensure(v.fish.castable,'今日已垂钓、已有浮漂或天气不宜');
  st.casts++;st.lastFishDay=old;st.fish={castAt:t,readyAt:t+READY,expiresAt:t+WINDOW,drift:drift(s,st.casts,old),cold:v.fish.cold};memo='浮漂已入水，稍等自然经过四秒。';
 }else if(arg.action==='reel'){
  ensure(v.fish.active&&v.fish.ready,'浮漂尚未就绪或已经错过时机');
  const ok=arg.direction===st.fish.drift,cold=st.fish.cold;st.fish=null;
  if(ok){gain=cold?1:2;s.food+=gain;st.caught+=gain}memo=gain?'收竿，鱼获折合 '+gain+' 份口粮。':'鱼游走了，下次再试。';
 }else if(arg.action==='cancel'){
  ensure(v.fish.active,'没有正在进行的垂钓');st.fish=null;memo='收起空竿，不扣口粮、不奖励。';
 }else if(arg.action==='sow'){
  ensure(v.garden.canSow,'已有田地、口粮不足或余下时间不足');s.food--;st.plot={plantedAt:t,wateredAt:null,seedPortions:1};memo='已播种，实际六日后成熟。';
 }else if(arg.action==='water'){
  ensure(v.garden.plot&&!v.garden.plot.ready&&st.plot.wateredAt===null,'田地不需要重复浇水');st.plot.wateredAt=t;memo='已经浇水，等待自然生长。';
 }else if(arg.action==='harvest'){
  ensure(v.garden.plot?.ready,'作物尚未成熟或已经过季');const start=Math.floor(st.plot.plantedAt/DAY),watered=st.plot.wateredAt!==null;
  const rain=Array.from({length:6},(_,j)=>Chronicle.weather(s.config,start+j,9,0).sky==='rain').filter(Boolean).length;
  gain=2+(watered?2:0)+(rain>=2?1:0);st.plot=null;s.food+=gain;st.harvests++;st.harvested+=gain;memo='已收获 '+gain+' 份口粮。';
 }else if(arg.action==='clear'){
  ensure(st.plot,'没有田地需要清理');st.plot=null;memo='田地已清理，不返还种粮。';
 }
 s.relaxLive=st;s.log.push({day:old,text:'日常 · '+memo});if(s.log.length>400)s.log.shift();
 ensure(s.day===old,'休闲操作不得跳日',500);return {kind:'relax',action:arg.action,foodProduced:gain,daySpent:0,memo};
}
module.exports={apply,view,zone,READY,WINDOW,GROW,EXPIRE};
