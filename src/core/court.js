'use strict';
// One exceptional succession has its own branch graph. The historic entries
// remain intact as a reference. Fictional offices and survival are never
// written into the source register.
const PalaceChronicle=(()=>{
 const id='tang-626-xuanwu',names=['李渊','李世民','李建成','李元吉','长孙无忌','魏徵','尉迟敬德','房玄龄'];
 const {min,max,floor,round}=Math,cap=(v,h=100)=>min(h,max(0,v));
 const event=s=>s?.chronicle&&s.config.era==='tang'&&Chronicle.central(s.config)&&Chronicle.catalog(s.config).find(e=>e.id===id);
 const steps={
  evidence:{name:'从街坊查到两份出入簿',days:3,coins:3,food:1,desc:'向守门人和车夫分头核实。取得有时刻的两份记录，进言时可以当场对证。'},
  ally:{name:'请魏徵替你递信',days:4,coins:3,food:1,desc:'携带簿册或凭乡里的信任求见。魏徵首先考虑东宫的安危，他不会平白替陌生人担保。'},
  council:{name:'请李渊召三子分门入见',days:2,coins:2,food:1,desc:'请改走不同的宫门，交出兵符，当殿对质。需让李渊相信危险确在眼前。',lead:'李渊'},
  refuge:{name:'告知李建成，请他留在东宫',days:2,coins:2,food:1,desc:'先保住太子性命，再让他自行决定如何应对。齐王未必肯听兄长劝阻。',lead:'李建成'},
  truce:{name:'说服李世民改用当庭对质',days:2,coins:2,food:1,desc:'让秦王握有足够的筹码，缓解他对受制于人的担忧。需要能兑现的支持。',lead:'李世民'},
  service:{name:'开一处临时粮站',days:3,coins:2,food:4,desc:'在坊口安置受阻的粮车。你会取得街坊的联署，临近变故时也能救急。'}
 };
 function windowFor(s){
  const e=event(s);return e&&{e,start:max(0,e.day-30),end:e.day}
 }
 function plans(s){return s.chronicle?.court?.plans||[]}
 const has=(s,k)=>plans(s).some(x=>x.kind===k);
 function readiness(s,k){
  if(!steps[k]?.lead)return null;
  const t=Chronicle.traits(s,steps[k].lead),evidence=has(s,'evidence')?23:0,ally=has(s,'ally')?23:0;
  const standing=min(22,floor(s.trust*.5+s.power*.28+s.skill*.08+s.network*.42+s.reach*2));
  const service=has(s,'service')?13:0;
  const temper=k==='council'?round(t.caution*.14+t.compassion*.1):
    k==='refuge'?round(t.caution*.22+t.openness*.07):round(t.openness*.27-t.ambition*.12);
  const need=k==='council'?68:k==='refuge'?50:66;
  const points=cap(temper+evidence+ally+service+standing+(s.abilities.includes('经世')?5:0));
  return {points,need,standing,evidence,ally,service,temper}
 }
 function cost(s,k,elapsed=false){
  if(!Object.hasOwn(steps,k)||!s.chronicle||s.dead)return '此刻无法入局。';
  const w=windowFor(s),a=steps[k];
  if(!w||s.day<w.start||s.day+(elapsed?0:a.days)>=w.end)return '六月事急，已来不及在事变前赶到。';
  if(has(s,k))return '此事已经办妥。';
  if(plans(s).some(x=>steps[x.kind]?.lead))return '密信已交到收信人手里，只能等来日见分晓。';
  if(k==='ally'&&!has(s,'evidence')&&s.trust<12)return '先查出入簿，或在乡里积累 12 点信任。';
  if(s.coins<a.coins||s.food<a.food)return '钱粮不足，可以先做工或售粮。';
  return ''
 }
 function commit(s,k){
  const a=steps[k],w=s.chronicle;
  const p=w.court??={plans:[],result:null};
  const readinessAtDelivery=readiness(s,k);
  const accepted=readinessAtDelivery?readinessAtDelivery.points>=readinessAtDelivery.need:true;
  const result=readinessAtDelivery?accepted?
   {refuge:'李建成改了入宫的行程，还差一封能劝回齐王的手书。',council:'李渊命人分传口谕，天明前三府各守原处。',truce:'李世民撤下伏兵，要求当面出示凭据。'}[k]:
   {refuge:'李建成不愿仅凭一张口信落人口实，仍将赴宫。',council:'李渊怕惊动诸子，先把你的信压在案上。',truce:'李世民不肯把一府人的生死押在一句承诺上。'}[k]:
   {evidence:'一张簿上记了车马，另一张记着守门人的换班。两份时刻对不上。',ally:'魏徵在信尾署名，愿亲自向东宫陈述。',service:'街坊在粮站排起长队，坊正把联署交到了你手里。'}[k];
  p.plans.push({kind:k,day:s.day,result,accepted,readiness:readinessAtDelivery});
  if(k==='ally')Chronicle.alter(s,'魏徵',s.day,'school',true,result);
  if(a.lead)Chronicle.alter(s,a.lead,s.day,k==='refuge'?'migration':'school',accepted,result);
  if(k==='service'){s.trust=cap(s.trust+8);s.welfare=cap(s.welfare+4)}
  if(k==='evidence')s.skill=cap(s.skill+5);
  if(k==='ally')s.network=cap(s.network+4);
  return result
 }
 function resolve(s,e){
  if(e.id!==id)return null;
  const w=s.chronicle,decision=plans(s).find(r=>steps[r.kind]?.lead);
  if(!decision?.accepted)return null;
  const both=decision.kind!=='refuge'||has(s,'ally');
  const dest=decision.kind,quiet=dest==='council',joint=dest==='truce';
  const lead=steps[dest].lead;
  const title=quiet?'三王分门，玄武无血':joint?'秦王撤伏，廷议夺储':both?'东宫闭门，兄弟避祸':'太子改道，齐王独往';
  const result=quiet?'三府交符，李渊亲审争端。两位皇子均未赴伏，太子暂留储位，秦王仍领军。':
   joint?'李建成与李元吉退回府中。李渊给秦王总领边防之权，继位另议。':
   both?'魏徵亲往齐王府。李建成和李元吉留在东宫，宫门的伏兵等了一日。':
   '李建成留在东宫。齐王仍然入宫，在宫门交锋中身亡。';
  const role=quiet?'裁断诸王的皇帝':'暂掌朝政的皇帝';
  const roles={'李渊':role,'李建成':'留居东宫的皇太子','李世民':'掌西北军务的秦王','李元吉':both?'受约束的齐王':'已故',
   '魏徵':'东宫议事官','长孙无忌':'秦府幕僚','尉迟敬德':'秦府部将','房玄龄':'秦府参谋'};
  const badge=quiet?'天子门生':joint?'秦府上宾':'东宫救命恩人';
  const crown={id,day:e.day,lead,kind:dest,title,result,roles,both,badge,after:[]};
  w.court.result=crown;
  w.branches.push({id,day:e.day,kind:'migration',title,result,scale:both?92:44,lead,royal:true});
  for(const n of names){
   if(roles[n]==='已故')continue;
   Chronicle.alter(s,n,e.day,n==='李建成'?'migration':'school',
    n!== '李世民'||joint,roles[n]+'。'+(n===lead?'记得你那封改变约期的密信。':'必须重估各府的立场。'))
  }
  s.power=cap(s.power+(quiet?36:joint?28:23));s.peakPower=max(s.peakPower,s.power-s.initialPower);
  s.trust=cap(s.trust+(both?20:8));s.network=cap(s.network+12);s.coins+=quiet?120:65;
  w.titles.push(badge);
  for(const a of ['改写玄武门',badge])if(!s.achievements.includes(a))s.achievements.push(a);
  return crown
 }
 function later(s,e){
  const c=s.chronicle?.court?.result;if(!c||e.day<=c.day)return null;
  const emperor=Chronicle.traits(s,'李渊'),qin=Chronicle.traits(s,'李世民'),heir=Chronicle.traits(s,'李建成');
  if(e.id==='tang-643-succession'||e.id==='tang-651-granaries'){
   const succession=e.id==='tang-643-succession';
   const title=succession?'东宫改议，旧诏未下':'李建成准民借粮';
   const result=succession?'李建成在位。秦王无权废立太子，储位改由新君与朝臣议定。':'在位者仍是李建成。虫害影响田收，他沿用两府议定的办法，以地方名册分批放粮。';
   c.after.push({id:e.id,day:e.day,title,result});
   return {id:e.id,day:e.day,kind:succession?'school':'relief',title,result,scale:succession?10:33,lead:'李建成',royal:true}
  }
  if(e.id==='tang-626-wei'){
   // The frontier situation remains. The old emperor and surviving heir
   // change who goes to the river, who holds the granaries and why.
   const shares=emperor.caution+heir.caution>qin.ambition+48;
   const title=shares?'分符守城，秦王赴渭水':'秦王领军，东宫督粮';
   const result=shares?'李渊把守城与出使分开。太子守城，秦王领使团往便桥谈判。':
    '李世民凭军中威望领兵应边，李建成动用坊仓维持粮道。两府都没有独占京城。';
   c.after.push({id:e.id,day:e.day,title,result});
   return {id:e.id,day:e.day,kind:shares?'school':'trade',title,result,scale:shares?32:42,lead:'李渊',royal:true}
  }
  if(e.id==='tang-628-drought'){
   const leader=heir.compassion+heir.openness>=qin.compassion+qin.openness-15?'李建成':'李世民';
   const title=leader+'领赈',result='李渊仍在位，命'+leader+'核对饥户。'+(has(s,'service')?'两年前的坊仓旧册成了第一份可用的底账。':'朝廷先从旧簿中寻找可调拨的粮食。');
   c.after.push({id:e.id,day:e.day,title,result});
   return {id:e.id,day:e.day,kind:'relief',title,result,scale:has(s,'service')?42:21,lead:leader,royal:true}
  }
  return null
 }
 function roleAt(s,name){
  const c=s.chronicle?.court?.result;
  if(!c)return null;
  if(['李治','武则天','李旦','李隆基'].includes(name)){
   const p=Chronicle.life(s.config,name);
   if(!p||Chronicle.lifeDay(s.config,p.milestones[0])>s.day)return null;
   if(s.day>=Chronicle.deathDay(s.config,p))return '已故';
   if(name==='李治')return '秦府宗亲';
   return '本支仕途未定'
  }
  if(!Object.hasOwn(c.roles,name))return null;
  const person=Chronicle.life(s.config,name),end=Chronicle.deathDay(s.config,person);
  if(name==='李元吉'&&!c.both)return '已故';
  if(name==='李建成'||name==='李元吉'){
   // Fictional remaining years, not an assertion about a documented death.
   const reach=c.day+(name==='李建成'?25:28)*360;
   if(s.day>=reach)return '已故';
   if(name==='李建成'&&s.day>=Chronicle.deathDay(s.config,Chronicle.life(s.config,'李渊')))return '继位的皇帝'
  }else if(s.day>=end)return '已故';
  return c.roles[name]
 }
 function roleIn(s,e,sc){
  if(!sc)return null;
  const changed=roleAt(s,sc.lead);
  if(!changed)return sc;
  if(changed==='已故'||['本支仕途未定','秦府宗亲'].includes(changed)||e.id==='tang-643-succession')return null;
  return {...sc,role:changed,motive:sc.lead+'此时是'+changed+'。宫门旧事改变了权力格局。你能拿出什么证据让各府合作？'}
 }
 return {id,names,steps,windowFor,plans,has,readiness,cost,commit,resolve,later,roleAt,roleIn}
})();
