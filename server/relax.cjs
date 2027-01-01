'use strict';
// The first two mobile activities, using the same saved Sim state and clock.
// Region 3 is an authored test plot; not a geolocated historical fishery.
// No client timing, quantity, random seed, balance or clock is trusted.
const {createHash}=require('node:crypto');
const site=3;
const fail=(message,status=409)=>{throw Object.assign(Error(message),{status})};
const ensure=(ok,msg,status)=>{if(!ok)fail(msg,status)};
const source='模拟实验水域与田地，不代表史实地理或实测产量';
const fresh=()=>({fish:null,plot:null,lastFishDay:null,casts:0,harvests:0,caught:0,harvested:0});
function state(s){return s.relax??fresh()}
const weather=(s,Chronicle)=>Chronicle.weather(s.config,s.day,9,site);
function float(s,cast,day){
 const n=createHash('sha256').update([s.config.seed,cast,day,site].join(':')).digest().readUInt32LE();
 return ['left','center','right'][n%3]
}
function view(s,Chronicle){
 const st=state(s),w=weather(s,Chronicle),cold=w.temperature<5,storm=w.force>=6;
 const fish=st.fish&&st.fish.day===s.day?st.fish:null;
 const plot=st.plot&&s.day<=st.plot.planted+35?st.plot:null;
 const growing=plot?Math.max(0,s.day-plot.planted):0,ready=plot&&growing>=6;
 return {site,source,weather:{temperature:w.temperature,sky:w.sky,force:w.force},
  fish:{active:!!fish,drift:fish?.drift??null,castable:!s.dead&&s.day<36000&&!fish&&!storm&&st.lastFishDay!==s.day,cold,storm,caught:st.caught},
  garden:{plot:plot?{...plot,growthDays:growing,ready:!!ready,stage:ready?'可收获':growing>=3?'长叶':'萌芽'}:null,canSow:!s.dead&&s.day+7<=36000&&!plot&&s.food>=1,harvests:st.harvests,harvested:st.harvested},
  note:'口粮是同一个主世界资源；鱼和作物按口粮份数折算，未模拟食物品种库存。'};
}
function apply(s,arg,{Sim,Chronicle}){
 ensure(arg&&typeof arg==='object'&&!Array.isArray(arg)&&Object.keys(arg).every(k=>['action','region','direction'].includes(k))&&arg.region===site,'仅实验水域与田地可玩',400);
 ensure(['cast','reel','cancel','sow','water','harvest','clear'].includes(arg.action),'未知休闲操作',400);
 ensure(arg.action==='reel'?['left','center','right'].includes(arg.direction):arg.direction===undefined,'操作参数不合法',400);
 ensure(!s.dead&&s.day<Sim.END,'此生已尽或百年已满');
 const v=view(s,Chronicle),old=s.day,st=state(s);s.relax=st;
 let gain=0,memo='';
 if(arg.action==='cast'){
  ensure(v.fish.castable,'今天已垂钓、已有浮漂或天气不宜');
  st.casts++;st.lastFishDay=old;st.fish={day:old,drift:float(s,st.casts,old)};
  memo='浮漂已入水，注意偏移方向。';
 }else if(arg.action==='reel'){
  ensure(v.fish.active,'没有有效浮漂，先抛竿');
  const ok=arg.direction===v.fish.drift;st.fish=null;
  Sim.advance(s,1);
  if(ok&&!s.dead){gain=v.fish.cold?1:2;s.food+=gain;st.caught+=gain}
  memo=gain?'收竿，鱼获折合 '+gain+' 份口粮。':'这次鱼游走了，结束一天的垂钓。';
 }else if(arg.action==='cancel'){
  ensure(v.fish.active,'无需收竿');st.fish=null;memo='收起空竿，不扣口粮、不奖励，今天可去做别的。';
 }else if(arg.action==='sow'){
  ensure(v.garden.canSow,'已有田地、口粮不足或余下时间不足');
  s.food--;st.plot={planted:old,watered:null,seedPortions:1};Sim.advance(s,1);
  memo='用一份口粮作为留种，已播种；第六个世界日后可收获。';
 }else if(arg.action==='water'){
  ensure(v.garden.plot&&!v.garden.plot.ready&&st.plot.watered===null,'田地不需要重复浇水');
  st.plot.watered=old;Sim.advance(s,1);memo='已照料田地，其他人物与天气同样推进一天。';
 }else if(arg.action==='harvest'){
  ensure(v.garden.plot?.ready,'作物还没成熟或已过季');const watered=st.plot.watered!==null;
  const rain=Array.from({length:6},(_,j)=>Chronicle.weather(s.config,st.plot.planted+j,9,site).sky==='rain').filter(Boolean).length;
  st.plot=null;Sim.advance(s,1);
  if(!s.dead){gain=2+(watered?2:0)+(rain>=2?1:0);s.food+=gain;st.harvests++;st.harvested+=gain}
  memo=gain?'收获 '+gain+' 份口粮，已入主世界行囊。':'没有完成这次收获。';
 }else if(arg.action==='clear'){
  ensure(st.plot!==null,'没有田地需要清理');st.plot=null;memo='清理田地，不返还种粮。';
 }
 // Explicit result is replayable; log shares the same bounded ledger.
 s.log.push({day:s.day,text:'日常 · '+memo});if(s.log.length>400)s.log.shift();
 return {kind:'relax',action:arg.action,foodProduced:gain,daySpent:s.day-old,memo};
}
module.exports={apply,view,site};
