'use strict';
// Server uses the same simulation rules as the offline game, not a second
// approximate economy. No DOM, GPU, client-provided person record or state.
const fs=require('node:fs'),path=require('node:path'),Relax=require('./relax.cjs'),LiveRelax=require('./live-relax.cjs'),LiveStory=require('./live-story.cjs'),Events=require('../worlds/events.cjs'),Corridor=require('./corridor.cjs');
const root=path.join(__dirname,'../src/core');
const files=['math','history','counsel','court','chronicle','simulation','population','contact-world','society'];
const source=files.map(n=>fs.readFileSync(path.join(root,n+'.js'),'utf8')).join('\n');
const rules=Function(source+';return {Sim,Chronicle,ChronicleLives,EraWorld,PopulationEvidence,ContactWorld,makePopulation,populationIdentityAt,makeWorldSociety}')();
const {Sim,Chronicle,EraWorld,PopulationEvidence,ContactWorld}=rules;
const totalSlots=1000000;
const starts={
 shang:[-1050,'关中原野','乡村'],qin:[-220,'咸阳近郊','乡村'],han:[184,'关中长安','都城'],
 tang:[618,'长安里坊','都城'],song:[1120,'京兆府','都城'],ming:[1368,'关中府城','都城']
};
const integer=(v,a,b)=>Number.isSafeInteger(v)&&v>=a&&v<=b;
const num=(v,a,b)=>typeof v==='number'&&Number.isFinite(v)&&v>=a&&v<=b;
function checkInput(condition,message,status=400){if(!condition){const e=Error(message);e.status=status;throw e}}
function config(body){
 if(body?.pack){
  checkInput(Object.keys(body).every(k=>['pack','seed','role'].includes(k)),'只接受世界包、种子与身份');
  const pack=require('../worlds/validate.cjs').assertPack(body.pack),seed=body.seed??618729,role=body.role??'merchant';
  checkInput(integer(seed,0,0xffffffff)&&['merchant','artisan','ruler','poor','official','wild','random'].includes(role),'开局参数无效');
  if(pack.dimension==='history'){
   checkInput(pack.epoch===starts[pack.era][0],'当前历史世界只支持已经实现的时代起点');
   return {...config({era:pack.era,seed,role}),worldPack:pack}
  }
  return {era:'custom',year:pack.epoch,place:pack.title.slice(0,20),environment:'乡村',seed,role,lat:24,lon:110,mode:'soul',memory:true,system:'翻译乡音及礼仪',worldVersion:1,contextVersion:1,historicalRegistryVersion:require('./global.cjs').registryVersion,
   weights:Object.values(Sim.weights).map(v=>Math.round(v*100)),worldPack:pack};
 }
 checkInput(body&&typeof body==='object'&&!Array.isArray(body)&&Object.keys(body).every(k=>['era','seed','role','sceneMode','playRulesVersion'].includes(k)),'只接受时代、种子与身份');
 const era=body.era??'tang',seed=body.seed??618729,role=body.role??'merchant';
 checkInput(Object.hasOwn(starts,era)&&integer(seed,0,0xffffffff)&&['merchant','artisan','ruler','poor','official','wild','random'].includes(role),'开局参数无效');
 checkInput(body.sceneMode===undefined||body.sceneMode==='town'&&era==='tang','当前真实城坊实验仅支持唐初');
 checkInput(body.playRulesVersion===undefined||body.playRulesVersion===1&&body.sceneMode==='town','自然时间仅在真实城坊实验启用');
 const [year,place,environment]=starts[era];
 return {era,year,place,environment,seed,role,...(body.sceneMode?{sceneMode:body.sceneMode,townScheduleVersion:2}:{}),...(body.playRulesVersion===1?{playRulesVersion:1}:{}),lat:34.26,lon:108.94,mode:'soul',memory:true,system:'翻译乡音及礼仪',worldVersion:1,contextVersion:1,historicalRegistryVersion:require('./global.cjs').registryVersion,
  weights:Object.values(Sim.weights).map(v=>Math.round(v*100))};
}
function runtime(c,ops=[],hour=9){
 const s=Sim.create(c),track=[];
 for(const op of ops){
  checkInput(op.old===s.day,'持久行动时序损坏',500);
  if(op.kind==='wait'){checkInput(integer(op.arg,1,Sim.END-s.day),'持久推演跨度损坏',500);Sim.advance(s,op.arg)}
  else if(op.kind==='live-wait'){checkInput(c.playRulesVersion===1&&integer(op.arg,1,Sim.END-s.day)&&Sim.advanceLiving(s,op.arg)>0,'持久自然时间损坏',500)}
  else if(op.kind==='live-start'){checkInput(c.playRulesVersion===1&&op.arg&&Sim.beginLive(s,op.arg.id,op.arg.arg,op.arg.sec).ok,'持久事务起点损坏',500)}
  else if(op.kind==='live-cancel'){checkInput(c.playRulesVersion===1&&op.arg&&Sim.cancelLive(s,op.arg.sec,op.arg.reason).ok,'持久事务取消损坏',500)}
  else if(op.kind==='live-complete'){checkInput(c.playRulesVersion===1&&op.arg,'持久事务终点损坏',500);const actual=Sim.completeLive(s,op.arg.sec);checkInput(actual.ok&&JSON.stringify(Sim.liveResult(actual))===JSON.stringify(Sim.liveResult(op.arg)),'持久事务结果损坏',500)}
  else if(op.kind==='live-relax')LiveRelax.apply(s,op.arg,rules);
  else if(op.kind==='live-story')LiveStory.apply(s,op.arg,Sim);
  else if(op.kind==='live-handover'){checkInput(c.playRulesVersion===1&&op.arg&&integer(op.arg.slot,0,totalSlots-1)&&rules.populationIdentityAt(c.seed,op.arg.slot,s.day)?.personId===op.arg.personId&&Sim.liveHandover(s,op.arg.slot).ok,'持久当面交付记录损坏',500)}
  else if(op.kind==='relax')Relax.apply(s,op.arg,rules);
  else if(op.kind==='story-choice')Events.mark(s,op.arg);
  else if(op.kind==='courier-fee')Corridor.applyFee(s);
  else{checkInput(!Sim.cost(s,op.kind,op.arg),'持久行动损坏',500);Sim.act(s,op.kind,op.arg)}
  track.push([op.kind,op.arg,op.old]);
 }
 const r={s,ops:track,hour};
 // This lab has no local-renderer special slots; every person is generated
 // by the server's existing population model. Not a real historical census.
 r.society=rules.makeWorldSociety(s,[],track,()=>r.hour,{paced:false});
 r.society.sync();return r;
}
function record(r,p,firstDay,seconds,firstOp){
 const w=ContactWorld.create(r.s.config.seed,undefined,firstDay);
 checkInput(w.see(p,firstDay,seconds,firstOp),'人口快照无效',500);
 return w.save().rows[0];
}
function profile(r,row,full=true){
 const initial=JSON.parse(row.initial_json);
 const w=ContactWorld.create(r.s.config.seed,{v:1,seed:r.s.config.seed,rows:[initial]},r.s.day);
 return w.read(row.person_id,r.s.day,()=>r.society.person(row.slot),region=>r.society.region(region),full);
}
function camera(c){
 checkInput(c&&typeof c==='object'&&!Array.isArray(c),'缺少视角');
 const fields={x:[-50,50],z:[-50,50],y:[.2,10],yaw:[-Math.PI*4,Math.PI*4],pitch:[-1.55,1.55],aspect:[.5,3],focal:[.5,2.5]};
 const result={};for(const [k,[a,b]] of Object.entries(fields)){checkInput(num(c[k],a,b),'视角参数无效：'+k);result[k]=c[k]}
 return result;
}
function scene(r,region=0,offset=0){
 checkInput(integer(region,0,999)&&integer(offset,0,976),'地区或页码无效');
 const weather=Chronicle.weather(r.s.config,r.s.day,r.hour,region);
 const actors=r.society.sample(region,24,offset).map((p,i)=>{
  const genome=ContactWorld.genome(p.seed,p.personId,p.female),body=ContactWorld.shape(genome,p.age);
  // Open-square laboratory geometry. No real city collision/roads in this
  // prototype. Both client and visibility use the same authoritative positions.
  const t=r.s.day*.17+r.hour*.43+(p.seed%17),x=(i%4-1.5)*6+Math.sin(t)*.5,z=-3-Math.floor(i/4)*3+Math.cos(t)*.5;
  return {id:p.personId,slot:p.id,name:p.name,region,household:p.household,age:p.age,job:p.job,activity:p.activity,
    x:+x.toFixed(3),z:+z.toFixed(3),traits:{height:body.heightCm/100},appearance:body,genome};
 });
 return {revisionSource:'server',day:r.s.day,hour:r.hour,region,offset,weather,era:EraWorld.describe(r.s.config,r.s.day),terrain:{type:'open-square-lab',historicalMap:false},actors};
}
function visible(r,region,offset,c){
 const view=camera(c),f=scene(r,region,offset);
 return f.actors.filter(a=>ContactWorld.visible(view,a,()=>true,{night:r.hour<6||r.hour>=19,rain:f.weather.sky==='rain'}));
}
module.exports={...rules,starts,totalSlots,integer,num,checkInput,config,runtime,record,profile,camera,scene,visible};
