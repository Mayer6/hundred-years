'use strict';
// First built-in, original hypothetical educational scene for normal play.
// The arithmetic is a fictional measurement within the simulation, not a
// statement about historical water quality, census or an actual well.
const {createHash}=require('node:crypto');
const ID='town-well-ledger-v1',OBSERVE=12,EXPIRE=1800,DAY=86400;
const fail=(x,m,status=409)=>{if(!x)throw Object.assign(Error(m),{status})};
const fresh=()=>({phase:'available',startAt:null,recordedAt:null,values:null,attempts:0,skillGain:0});
function stamp(s,sec){fail(Number.isInteger(sec)&&sec>=0&&sec<DAY,'服务器时刻无效',400);return s.day*DAY+sec}
function values(s,startAt){
 const h=createHash('sha256').update([s.config.seed,startAt,ID].join(':')).digest(),households=4+h[0]%5,per=2+h[1]%4,remaining=3+h[2]%9;
 return {water:households*per+remaining,households,per};
}
function choices(v){
 const correct=v.water-v.households*v.per;return [...new Set([correct,v.water-v.households,correct+v.per,Math.max(0,correct-2)])].sort((a,b)=>a-b);
}
function view(s,sec,at={well:false,hall:false}){
 const t=stamp(s,sec),q=s.liveStory??fresh(),expired=q.phase==='observing'&&t>=q.startAt+EXPIRE,phase=expired?'available':q.phase,alive=!s.dead&&s.day<36000;
 const seen=q.values&&['recorded','completed'].includes(phase)?q.values:null;
 return {id:ID,origin:'original-hypothetical-learning-scene',title:'坊井水账',phase,at:{well:!!at.well,hall:!!at.hall},skillGain:q.skillGain,attempts:q.attempts,
  instructions:'原创模拟情境，不是史实或现实用水建议。到坊井留下计数记录，再去讲堂解题。',
  canStart:alive&&phase==='available'&&!!at.well,canRead:alive&&phase==='observing'&&t>=q.startAt+OBSERVE&&!!at.well,
  measureIn:phase==='observing'?Math.max(0,q.startAt+OBSERVE-t):0,
  values:seen,choices:phase==='recorded'?choices(seen):[],canAnswer:alive&&phase==='recorded'&&!!at.hall,canCancel:alive&&['available','observing','recorded'].includes(phase)};
}
function apply(s,arg,Sim){
 fail(s.config.playRulesVersion===1&&s.config.era==='tang'&&s.config.sceneMode==='town'&&arg&&Object.keys(arg).every(k=>['action','answer','sec'].includes(k))&&['start','read','answer','decline'].includes(arg.action),'仅正常城坊原创故事',400);
 fail(arg.action==='answer'?Number.isSafeInteger(arg.answer)&&arg.answer>=0&&arg.answer<=100:arg.answer===undefined,'故事答案参数无效',400);
 fail(!s.dead&&s.day<Sim.END,'此生已尽或百年已满');
 const t=stamp(s,arg.sec),q=s.liveStory??fresh(),v=view(s,arg.sec,{well:true,hall:true});let memo='',correct=null,gain=0;
 if(arg.action==='start'){
  fail(v.canStart,'已经记录、完成或不参与');Object.assign(q,fresh(),{phase:'observing',startAt:t});memo='已开始测量，等待自然经过十二秒。';
 }else if(arg.action==='read'){
  fail(v.canRead,'计数尚未就绪或已过有效期');q.values=values(s,q.startAt);q.recordedAt=t;q.phase='recorded';memo='已记录水量和户数，请到讲堂核算。';
 }else if(arg.action==='answer'){
  fail(v.canAnswer&&v.choices.includes(arg.answer),'先在坊井取得记录，再到讲堂选择答案');
  q.attempts=Math.min(1000,q.attempts+1);correct=arg.answer===q.values.water-q.values.households*q.values.per;
  if(correct){gain=Math.min(1,Math.max(0,100-s.skill));s.skill+=gain;q.skillGain=gain;q.phase='completed';s.counts.wellLedger=1;memo='账目核算正确，学习经验 '+gain+'。'}
  else memo='账目未对上，请用水量减去每户用量乘以户数，再核算。';
 }else{fail(v.canCancel,'故事已经结算');q.phase='declined';q.values=null;memo='已选择不参与，不消耗资源。'}
 s.liveStory=q;s.log.push({day:s.day,text:'见闻 · '+memo});if(s.log.length>400)s.log.shift();
 return {kind:'live-story',action:arg.action,correct,skillGain:gain,daySpent:0,memo};
}
module.exports={ID,OBSERVE,EXPIRE,view,apply};
