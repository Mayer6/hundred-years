'use strict';
// Contributors supply inert descriptive data and enum actions only. No code,
// formulas, URLs, output resource deltas, external model calls or mutation.
const safeActions=new Set(['observe','work','eat','rest','farm','irrigate','teach','relief','explore','craft','plant','organize','petition','trade','abstain']);
const key=x=>typeof x==='string'&&x!=='constructor'&&x!=='prototype'&&/^[a-z0-9][a-z0-9-]{1,59}$/.test(x);
const txt=(x,n)=>typeof x==='string'&&x.trim().length>0&&x.length<=n;
const obj=x=>x&&typeof x==='object'&&!Array.isArray(x);
const fields=(x,names)=>obj(x)&&Object.keys(x).every(k=>names.includes(k));
function validEvents(events){
 if(!Array.isArray(events)||events.length>30)return false;
 const ids=new Set();
 for(const e of events){
  if(!fields(e,['id','title','prompt','reason','trigger','choices','trainingPermission'])||!key(e.id)||ids.has(e.id)||!txt(e.title,50)||!txt(e.prompt,500)||!txt(e.reason,500)||!['excluded','explicit-project-authorized'].includes(e.trainingPermission))return false;
  ids.add(e.id);const t=e.trigger;
  if(!fields(t,['fromDay','toDay','region'])||!Number.isSafeInteger(t.fromDay)||!Number.isSafeInteger(t.toDay)||t.fromDay<0||t.toDay<t.fromDay||t.toDay>36000||!Number.isSafeInteger(t.region)||t.region<0||t.region>999)return false;
  if(!Array.isArray(e.choices)||e.choices.length<2||e.choices.length>8)return false;
  const choices=new Set();
  for(const c of e.choices){if(!fields(c,['id','label','action'])||!key(c.id)||choices.has(c.id)||!txt(c.label,80)||!safeActions.has(c.action))return false;choices.add(c.id)}
  if(e.choices.filter(c=>c.action==='abstain').length!==1)return false;
 }
 return true
}
const err=(msg,status=409)=>{throw Object.assign(Error(msg),{status})};
function declared(s,id){return s.config.worldPack?.events?.find(e=>e.id===id)}
function isActive(s,e,region){return !s.dead&&s.day>=e.trigger.fromDay&&s.day<=e.trigger.toDay&&region===e.trigger.region&&!s.authorEvents?.[e.id]}
function prepare(s,Sim,e,region){
 return {id:e.id,title:e.title,prompt:e.prompt,reason:e.reason,origin:'contributor-authored-fiction',packId:s.config.worldPack.id,trainingPermission:e.trainingPermission,active:isActive(s,e,region),
  completed:s.authorEvents?.[e.id]??null,choices:e.choices.map(c=>({...c,available:isActive(s,e,region)&&(c.action==='abstain'||!Sim.cost(s,c.action,'')),reason:c.action==='abstain'?null:Sim.cost(s,c.action,'')||null}))}
}
function list(s,Sim,region){return (s.config.worldPack?.events??[]).filter(e=>e.trigger.region===region&&(isActive(s,e,region)||s.authorEvents?.[e.id])).map(e=>prepare(s,Sim,e,region))}
function select(s,Sim,eventId,choiceId,region){
 const e=declared(s,eventId),c=e?.choices.find(c=>c.id===choiceId);
 if(!e||!c||!isActive(s,e,region))err('贡献故事不存在、已经结算或当前未触发');
 if(c.action!=='abstain'){const why=Sim.cost(s,c.action,'');if(why)err(why)}
 return c
}
function mark(s,record){
 const e=declared(s,record.eventId),c=e?.choices.find(c=>c.id===record.choiceId);
 if(!c||c.action!==record.action||s.authorEvents?.[record.eventId]||record.day!==s.day)err('故事结算记录不一致',500);
 if(!s.authorEvents)s.authorEvents={};s.authorEvents[record.eventId]={choiceId:c.id,action:c.action,day:s.day};
}
module.exports={validEvents,list,select,mark};
