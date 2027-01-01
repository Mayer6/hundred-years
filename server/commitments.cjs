'use strict';

// Original everyday relationship scenario. No promise reserves or deducts
// goods; it has no auto-fulfilment, score optimisation or forced punishment.
const terms=Object.freeze({kind:'bring-grain',title:'下次见面带些口粮',grain:2,earliestDays:1,deadlineDays:7,deliveryDays:2});
const idFor=personId=>'grain:'+personId;
function offer(day,person,existing,current,alive,live=false){
 if(!person||person.first_seen_day==null||person.detail_level<2||!live&&person.slot<89||existing||!current||!alive||day+terms.deadlineDays>36000)return null;
 return {id:idFor(person.person_id),personId:person.person_id,title:terms.title,earliestDay:day+terms.earliestDays,dueDay:day+terms.deadlineDays,grain:terms.grain,
  choices:[{id:'accept',label:'约好下次带两份粮',deltaFood:0},{id:'decline',label:'这次暂不答应',deltaFood:0}],note:'只是约定，不预收粮食。能做到再当面确认；也可解释情况。'};
}
function options(p,day,available,live=false){
 if(!p||!['promised','overdue'].includes(p.status))return [];
 const canFulfil=p.status==='promised'&&day>=p.earliest_day&&day+(live?0:terms.deliveryDays)<=p.due_day&&available;
 return [{id:'fulfil',label:'兑现约定：两份口粮',available:canFulfil,deltaFood:canFulfil?-terms.grain:null,note:canFulfil?'还需当面确认；服务器再核对状态。':'日期、身体、身份或口粮条件不满足。'},
  {id:'explain',label:'当面说明无法兑现',available:true,deltaFood:0}];
}
module.exports={terms,idFor,offer,options};
