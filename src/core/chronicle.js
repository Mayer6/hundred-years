'use strict';
// A reproducible, versioned history track. A dated record, its effect on a
// particular settlement and a character's counterfactual choice are distinct.
// No DOM, machine clock, network or unseeded randomness.
const Chronicle=(()=>{
 const {floor,round,min,max,imul}=Math;
 const limit=(n,l=0,h=100)=>min(h,max(l,n));
 const serial=y=>y<0?y:y-1;
 const yearAt=(c,day)=>{const n=serial(c.year)+floor(day/360);return n>=0?n+1:n};
 const lifeDay=(c,r)=>{
  const season=r.precision==='season'||!r.month?r.when||'':'';
  const m=r.kind==='background'?1:r.month||(/春/.test(season)?2:/夏/.test(season)?5:/秋/.test(season)?8:/冬/.test(season)?11:7);
  return (serial(r.year)-serial(c.year))*360+(m-1)*30
 };
 const days=(c,y)=>360*(serial(y)-serial(c.year));
 const here=c=>c.lat>=33.4&&c.lat<=35.55&&c.lon>=106.5&&c.lon<=110.55;
 const central=c=>here(c)&&c.lat>33.9&&c.lat<34.68&&c.lon>108.45&&c.lon<109.33;
 const disabled=c=>c.era==='myth'||c.era==='custom';
 const wordSeed=t=>{let h=2166136261;for(const ch of t)h=imul(h^ch.codePointAt(0),16777619);return h>>>0};
 function mix(x){
  x=imul(x^(x>>>16),0x7feb352d);x=imul(x^(x>>>15),0x846ca68b);
  return (x^(x>>>16))>>>0
 }
 const codes={
  works:'works',government:null,security:'security',repression:'repression',succession:null,
  military:'military',requisition:'requisition',coup:'coup',war:'war',famine:'famine',displacement:'displacement',
  drought:'drought',migration:'migration',earthquake:'quake',pests:'pests',hail:'hail',
  epidemic:'epidemic',compound:'compound',wind:'wind',fire:'fire',collapse:'collapse',
  rain:'rain',flood:'flood',storm:'storm',relief:'relief',locust:null,background:null
 };
 const labels={works:'工程',government:'政令',security:'盘查',repression:'禁令',succession:'更立',
  requisition:'征调',military:'军情',coup:'宫变',war:'兵乱',famine:'饥荒',displacement:'流离',
  drought:'旱情',migration:'迁徙',earthquake:'地动',pests:'虫害',hail:'冰雹',epidemic:'时疫',
  compound:'灾疫',wind:'大风',fire:'失火',collapse:'屋损',rain:'久雨',flood:'水患',storm:'风雨',
  relief:'赈贷',locust:'蝗情',background:'地理'};
 const warning={drought:155,earthquake:65,famine:187,epidemic:122,pests:73,hail:53,rain:100,
  flood:140,storm:82,compound:211,war:180,requisition:63,coup:21,military:25,fire:22,security:14,
  repression:34,wind:23,displacement:71,collapse:8};
 const period={drought:65,earthquake:8,epidemic:38,famine:60,rain:15,war:26,compound:55,wind:3,fire:3,storm:3,hail:2};
 // These are named localities outside the playable ward, or instances
 // without evidence of ward-wide damage. Their news still reaches the map.
 const peripheral=new Set(['qin-205-feiqiu','han-193-hail','han-234-wuzhang','han-263-valleys',
  'song-1130-fuping','song-1131-heshangyuan','song-1216-wheat','ming-1368-tongguan',
  'tang-639-jiucheng','tang-650-lingkou','tang-686-xinfeng','tang-700-hongzhou']);
 const problem=new Set(['tang-671-liang-aid','tang-628-locust-sighting']);
 function area(c,r){
  if(!here(c)||r.scope==='external')return 'external';
  if(peripheral.has(r.id)||r.scope==='broad'||problem.has(r.id)||
     (!central(c)&&['site','city','prefecture'].includes(r.scope)))return 'dispatch';
  if(r.scope==='site')return 'vicinity';
  return r.scope==='region'?'region':'local'
 }
 const tier={local:'京畿推演',region:'区域推演',vicinity:'近处消息',dispatch:'地方来报',external:'远方消息'};
 const cache=new WeakMap();
 function catalog(c){
  if(cache.has(c))return cache.get(c);
  const rows=[];
  if(!disabled(c))for(const r of ChronicleRecords){
   if(r.era!==c.era)continue;
   const day=lifeDay(c,r);
   if(day<0||day>=36000)continue;
   const zone=area(c,r),local=['local','vicinity','region'].includes(zone);
   const region=zone==='region'?-2:local?0:(zone==='external'?300:1)+wordSeed(r.id)%(zone==='external'?700:99);
   const duration=r.id==='han-194-drought'?120:period[r.kind]||12;
   const code=problem.has(r.id)?null:codes[r.kind]||null;
   const strength=!code?0:zone==='vicinity'?9:warning[r.kind]?limit(round(warning[r.kind]*.35),18,84):19;
   const damage=local&&!problem.has(r.id)?round((warning[r.kind]||0)*(zone==='vicinity'?.3:1)):0;
   rows.push({...r,day,zone,local,region,duration,until:min(36000,day+duration),code,strength,damage})
  }
  rows.sort((a,b)=>a.day-b.day||Number(!a.local)-Number(!b.local));
  cache.set(c,rows);return rows
 }
 const current=(s,all=false)=>{
  if(!s?.chronicle||s.day>=36000)return null;
  const rows=catalog(s.config);
  for(let i=rows.length-1;i>=0;i--){
   const e=rows[i];
   if(e.day<=s.day&&s.day<e.until&&(e.local||all)&&e.kind!=='background')return e
  }
  return null
 };
 const climates=[0,3,9,15,21,26,28,26,21,15,7,1];
 const wet=[11,13,19,26,26,29,36,34,31,23,14,10];
 function climate(c,m,zone){
  const a=mix(c.seed^imul(zone+1,196613)^imul(m+13,786433));
  return (a%101)-50
 }
 function weather(c,day,hour=9,r=0){
  const d=limit(day,0,35999),m=floor(d/30),z=floor(r/100),h=limit(floor(hour),0,23);
  const a=mix(c.seed+imul(d+27,293569)+imul(z,0x85ebca6b)),b=mix(a+imul(floor(h/6)+1,9973)+r);
  const anomaly=climate(c,m,z);
  const band=c.contextVersion===1&&typeof EraWorld!=='undefined'?EraWorld.seasonal(c,m):null;
  const mean=(band?.mean??climates[m%12])+(a%7)-3+((r+3)%7-3);
  let rain=limit((band?.rain??wet[m%12])+round(anomaly*.39),3,90),wind=1+((b>>>9)%5);
  let strong='',history=null;
  for(const e of catalog(c)){
   if(e.day>d)break;
   if(d>=e.until||!(e.region===r||e.region===-2&&z===0))continue;
   if(e.kind==='drought'){rain=2;strong='dry';history=e.id}
   if(['rain','flood','storm','hail'].includes(e.kind)){rain=80;strong='wet';history=e.id}
   if(e.kind==='wind'||e.kind==='storm'){wind=7;history=e.id}
  }
  const n=b%100;
  let sky=n<rain?'rain':n<rain+(h<9?14:6)?'fog':'sun';
  if(d<2&&r===0&&!history)sky='sun';
  if(strong==='dry'&&r===0&&history&&d===catalog(c).find(e=>e.id===history).day)sky='sun';
  if(strong==='wet'&&r===0&&history&&d===catalog(c).find(e=>e.id===history).day)sky='rain';
  const temperature=limit(mean+[-5,-5,-6,-6,-6,-5,-4,-3,-1,0,2,3,4,5,5,5,4,3,2,1,0,-1,-3,-4][h]+
    (strong==='dry'?4:sky==='rain'?-2:0),band?-36:-21,43);
  const label=sky==='rain'?(strong==='wet'?'急雨':'细雨'):sky==='fog'?'薄雾':strong==='dry'?'晴燥':wind>5?'大风':'晴';
  return {sky,label,temperature,wind:['东','东南','南','西南','西','西北','北','东北'][(a>>>6)%8]+'风 '+wind+' 级',
   force:wind,chance:rain,history}
 }
 // Regional monthly water balance is sampled from the same signal as the
 // six-hour forecasts. Weather shocks are simulated, never source claims.
 function pulses(c,month){
  const out=[];
  for(let z=0;z<10;z++){
   const v=climate(c,month,z);
   if(Math.abs(v)<34)continue;
   const day=month*30+24,kind=v<0?'drought':month%12>4&&month%12<10?'flood':'harvest';
   if(!z&&catalog(c).some(e=>e.local&&e.damage&&e.day<=day&&e.until>month*30))continue;
   out.push({day,region:-2-z,kind,strength:5+floor((Math.abs(v)-34)/3),id:'season-'+month+'-'+z})
  }
  return out
 }
 function annual(s,n){
  const begin=(n-1)*360,finish=n*360;
  let balance=0;
  for(let m=(n-1)*12;m<n*12;m++){
   const w=climate(s.config,m,0);
   balance+=w>24?48-w:w
  }
  const harvestClimate=1000+limit(round(balance/7),-44,36);
  const shocks=s.chronicle.outcomes.filter(r=>r.day>=begin&&r.day<finish&&r.damage>0);
  // Compound the remaining crop, rather than adding losses until negative.
  const combine=k=>1000-round(shocks.reduce((v,a)=>v*(1000-a[k])/1000,1000));
  return {climate:harvestClimate,damage:combine('damage'),loss:combine('loss'),hazard:[...new Set(shocks.map(x=>x.label))].join('、')||'常年',
   records:shocks.map(e=>e.id),year:yearAt(s.config,begin)}
 }

 const supported={school:'teach',trade:'trade',migration:'organize',relief:'relief',irrigation:'irrigate',harvest:'farm'};
 const leads={
  'qin-220-roads':'嬴政','qin-212-remonstrance':'扶苏','qin-209-supply':'胡亥','qin-205-feiqiu':'刘邦',
  'han-190-westward':'董卓','han-192-siege':'李傕','han-194-drought':'刘协','han-234-wuzhang':'诸葛亮',
  'shang-1046-muye':'姬发','shang-1042-regency':'周公旦','song-1128-yongxing':'唐重',
  'song-1131-heshangyuan':'吴玠','ming-1368-hongwu':'朱元璋','ming-1369-fengyuan':'徐达',
  'ming-1391-prince-inspection':'朱标','tang-624-rain-supply':'李世民','tang-643-succession':'李世民',
  'tang-651-granaries':'李治','tang-713-xiantian':'李隆基','tang-717-temple':'李隆基'
 };
 const generic={
  relief:['保住救命粮','请各户报出急需口粮的人数，用现粮先救急。分完后仓里会更空。','先把有病与年幼的人记清楚，今日的口粮别断了。'],
  trade:['给运粮队开路','联络车夫，分批查验货单。供给恢复得快，别的货物须延后。','只认货单，不看门第。先让装粮的车过去。'],
  school:['让识字人核对文书','核实消息来源并备两份副本。多费些时间，少传一道错令。','把能互证的两份簿子拿来。各处的说法要一一对过。'],
  migration:['为过路人安置住处','请里正登记空屋，让离散的人家有处相认。占用的宅院需要补偿。','把来路和去处各记一份，等家属来认。'],
  irrigation:['先修渠尾','让农人指出最旱的地段，抽出人手清理淤塞。','按渠尾实得的水量记功，不要光报挖了多少土。'],
  harvest:['留足下一季的种粮','让试田农户分开食粮和种粮，今年可动用的存粮会更少。','收多少，留多少，请乡里把两本账摊开看。']
 };
 function life(c,name){return ChronicleLives.find(p=>p.era===c.era&&p.name===name)}
 function deathDay(c,p){
  if(!p||p.death==null)return Infinity;
  return lifeDay(c,p.milestones.at(-1))
 }
 function scene(c,e){
  if(!e||!here(c))return null;
  const original=tangCounsel(e);
  if(original)return original;
  const lead=leads[e.id],person=lead&&e.people.find(p=>p.name===lead);
  if(!person||!life(c,lead))return null;
  const options=(['drought','relief','rain'].includes(e.kind)?['relief','irrigation','harvest']:
   ['war','coup','requisition','displacement'].includes(e.kind)?['relief','trade','migration']:['school','trade','relief'])
   .map(kind=>{const [title,why,line]=generic[kind];return {kind,title,why,line}});
  return {lead,role:person.role,motive:'围绕「'+e.title+'」，你可以先在乡里做出实绩，托人把证据递给'+lead+'。',options,
   notice:'模拟推演 · 答复为原创台词，史料未记载这次进言。'}
 }
 function sceneBounds(c,e){
  const death=deathDay(c,life(c,scene(c,e)?.lead));
  const afterOnly=['government','succession','relief'].includes(e.kind);
  const last=['coup','war','military'].includes(e.kind)?e.day-1:e.day+Math.min(18,e.duration)-1;
  return {start:afterOnly?e.day:max(0,e.day-30),end:min(35999,death-1,last)}
 }
 function activeCases(s,day=s.day){
  return !s.chronicle||s.dead||day>=36000?[]:catalog(s.config).filter(e=>{
   if(day<e.day-30||day>e.day+18||!scene(s.config,e))return false;
   const span=sceneBounds(s.config,e);
   if(!PalaceChronicle.roleIn(s,e,scene(s.config,e)))return false;
   return day>=span.start&&day+2<=span.end
  })
 }
 function traits(s,name){
  const person=life(s.config,name);
  if(!person)return null;
  const memory=s.chronicle?.minds.find(m=>m.name===name);
  return memory?{...memory.traits}:{...person.traits}
 }
 function init(s){
  // The history track is present only on new journeys. Legacy digests
  // and their original random hazards are kept bit-for-bit intact.
  s.chronicle={version:1,cursor:0,outcomes:[],proposals:[],minds:[],branches:[],responses:[],titles:[],linked:0};
  advance(s)
 }
 function optionInfo(s,e,kind){
  const sc=PalaceChronicle.roleIn(s,e,scene(s.config,e)),p=sc?.options.find(o=>o.kind===kind);
  if(!p)return null;
  const t=traits(s,sc.lead);if(!t)return null;
  const prep=supported[kind];
  const trial=s.counts[prep]||0,prior=s.chronicle.minds.find(m=>m.name===sc.lead);
  const match={relief:t.compassion,harvest:t.openness,irrigation:(t.openness+t.ambition)/2,
   trade:t.ambition,school:t.caution,migration:(t.caution+t.compassion)/2}[kind];
  const standing=min(26,floor(s.trust*.60+s.power*.32+s.network*.35+s.skill*.12));
  const evidence=trial?min(33,25+4*(trial-1)):0;
  const cred=limit(round(10+match*.24-t.caution*.07+standing+evidence+
    (prior?.trust||0)*.45+min(9,s.reach*3)+(s.abilities.includes('经世')?5:0)));
  const risk={school:0,trade:3,migration:2,relief:0,irrigation:4,harvest:2}[kind];
  const bar=round(43+t.caution*.105+risk+(!e.local?4:0));
  const last=s.chronicle.proposals.find(d=>d.id===e.id);
  const bonus=kind==='relief'&&s.welfare>=60?4:kind==='irrigation'&&s.irrigation?4:kind==='harvest'&&s.adoption?3:0;
  return {...p,lead:sc.lead,prep,trial,score:min(100,cred+bonus),bar,standing,evidence,prior:last}
 }
 function unpack(s,arg){
  if(!s.chronicle||typeof arg!=='string'||arg.length>72)return null;
  const [id,kind,...extra]=arg.split('/');
  const e=catalog(s.config).find(r=>r.id===id);
  if(!e||extra.length)return null;
  const choice=optionInfo(s,e,kind);
  if(!choice)return null;
  return {e,choice,sc:PalaceChronicle.roleIn(s,e,scene(s.config,e))}
 }
 function cost(s,arg){
  const result=unpack(s,arg);
  if(!result)return '这条进言不在本局的史事中。';
  const {e,choice}=result;
  if(choice.prior)return '这一封信已经送出。';
  if(!activeCases(s).includes(e))return '递送窗口已过，或当事人已经离任。';
  if(s.coins<2||s.food<1)return '递送需要 2 钱、1 份口粮。';
  return ''
 }
 function alter(s,name,day,kind,accepted,line){
  const w=s.chronicle;
  let mind=w.minds.find(p=>p.name===name);
  if(!mind){
   mind={name,first:day,trust:0,traits:traits(s,name),log:[]};
   w.minds.push(mind)
  }
  const t=mind.traits;
  mind.trust=limit(mind.trust+(accepted?12:-5),-30,60);
  t.caution=limit(t.caution+(accepted?-3:5));
  t.openness=limit(t.openness+(accepted?5:-2));
  if(['relief','migration'].includes(kind))t.compassion=limit(t.compassion+(accepted?5:1));
  if(['irrigation','trade','harvest'].includes(kind))t.ambition=limit(t.ambition+(accepted?3:-1));
  mind.log.push({day,kind,accepted,line})
 }
 function branch(s,e,kind,title,result,scale,lead=''){
  const pivot={id:e.id,day:s.day,kind,title,result,scale,lead};
  s.chronicle.branches.push(pivot);
  const past=s.chronicle.outcomes.find(r=>r.id===e.id);
  if(past){
   // Assistance after the incident is recovery. Leave initial exposure,
   // losses and witnesses immutable, including the baseline harvest.
   pivot.recovery=true
  }
  return pivot
 }
 function submit(s,arg){
  const {e,choice:o,sc}=unpack(s,arg);
  const accepted=o.score>=o.bar;
  const partial=!accepted&&o.score>=o.bar-11;
  const outcome=accepted?'采纳':partial?'改议':'驳回';
  let line=accepted?o.line:partial?'你的办法有一处可取。先给我一份小范围的实数，再谈推及全城。':
    '空口预言，出了差错谁来担责？先做给一户人看，再说服旁人。';
  const active=profile(s,o.lead);
  const role=active?.role&&active.role!=='在册'?active.role:sc.role;
  const reply={id:e.id,day:s.day,lead:o.lead,role,kind:o.kind,title:o.title,
   line,score:o.score,bar:o.bar,accepted,partial,outcome};
  s.chronicle.proposals.push(reply);
  alter(s,o.lead,s.day,o.kind,accepted,line);
  const inc=(k,n)=>s[k]=limit(s[k]+n);
  if(accepted||partial){
   const big=o.score>=o.bar+10;
   const title=partial?'一坊先试':big?'上策见用':'进言见用';
   const scale=partial?12:big?61:42;
   let result=partial?'建议仅在本坊试行，朝局仍循原史。':o.title+'获准推行，各户按新法办事。';
   if(accepted&&e.id==='tang-626-xuanwu'){
    result={migration:'坊正约好先引走赶集的人，车夫答应传话，尽量不让本坊卷入交锋。',relief:'药铺和民宅已腾出位置，预备接应伤者。坊里请你主持互助仓。',trade:'商户答应为你作保，先把粮车留在坊内，遇到封门也有余粮可分。'}[o.kind]
   }
   branch(s,e,o.kind,title,result,scale,o.lead);
   inc('trust',partial?2:big?14:8);inc('power',partial?1:big?12:6);
   inc('network',partial?1:6);inc('resilience',partial?1:big?8:5);
   if(o.kind==='irrigation')inc('irrigation',partial?2:11);
   if(o.kind==='school')inc('tech',partial?1:3);
   if(o.kind==='relief')inc('welfare',partial?1:6);
   if(accepted){
    const badge=e.id==='tang-626-xuanwu'?'长安守坊人':e.id==='tang-628-drought'?'关中义仓主事':'一纸动公卿';
    if(!s.chronicle.titles.includes(badge))s.chronicle.titles.push(badge)
   }
  }
  return reply
 }
 function evolve(s,e){
  const w=s.chronicle;
  // Only affected protagonists reconsider later choices. Unrelated people
  // remain on their documented track. No action is emitted after death.
  const known=w.minds.filter(m=>m.first<e.day&&e.people.some(p=>p.name===m.name)&&
    (PalaceChronicle.roleAt(s,m.name)?PalaceChronicle.roleAt(s,m.name)!=='已故':deathDay(s.config,life(s.config,m.name))>e.day));
  for(const m of known){
   if(w.proposals.some(p=>p.id===e.id&&p.lead===m.name)||w.court?.result?.day===e.day)continue;
   const t=m.traits,choices=[
    ['relief',t.compassion+(e.damage>=60?28:3)+(55-s.welfare)*.6,'先核实缺粮和病弱人家，拨出机动口粮。'],
    ['school',t.caution+12+(m.trust<0?26:0),'请两名书吏分别查验传来的消息，暂缓调发。'],
    ['trade',t.ambition+(e.kind==='military'?25:0)+(s.network>8?6:0),'让车队分段通行，先运粮，后发杂货。'],
    ['irrigation',t.openness+(e.kind==='drought'?24:-27)+min(13,s.irrigation/3),'沿着前次留下的渠线补修田间水道。']
   ];
   if(e.kind!=='drought'&&e.kind!=='rain')choices.pop();
   choices.sort((a,b)=>b[1]-a[1]);
   const [kind,,line]=choices[0],accepted=m.trust>=0;
   const response={id:e.id,day:e.day,lead:m.name,kind,line,trust:m.trust};
   w.responses.push(response);alter(s,m.name,e.day,kind,accepted,line);
   if(accepted)w.linked++;
  }
  return w.responses.filter(r=>r.day===e.day&&r.id===e.id)
 }
 function settle(s,e){
  const w=s.chronicle;
  const crown=PalaceChronicle.resolve(s,e);
  const later=PalaceChronicle.later(s,e);
  if(later){
   w.branches.push(later);
   const actor=w.minds.find(m=>m.name===later.lead);
   const changed={id:e.id,day:e.day,mirror:true,lead:later.lead,kind:later.kind,line:later.result,trust:actor?.trust||0};
   w.responses.push(changed);
   alter(s,later.lead,e.day,later.kind,true,later.result);
   w.linked++
  }
  // A superseded edict cannot also be issued by its historical author.
  const hypotheses=later||crown?[]:evolve(s,e);
  const chosen=w.branches.find(r=>r.id===e.id&&r.royal)||w.branches.find(r=>r.id===e.id);
  const protection=limit(s.resilience-10+(s.tech-s.baseTech)*.3+
   (e.kind==='drought'?s.irrigation*.4:e.kind==='epidemic'?(s.welfare-55)*.5:0)+
   (chosen?.scale||0)+min(11,hypotheses.filter(x=>x.trust>=0).length*6),0,92);
  const loss=round(e.damage*(1-protection/100));
  const row={id:e.id,day:e.day,label:labels[e.kind],damage:e.damage,loss,protection:round(protection),
    changed:!!chosen||hypotheses.length>0||loss<e.damage};
  w.outcomes.push(row);
  return row
 }
 function advance(s,report){
  const w=s.chronicle;if(!w)return;
  const list=catalog(s.config);
  while(w.cursor<list.length&&list[w.cursor].day<=s.day){
   const e=list[w.cursor++],r=settle(s,e);
   if(report)report('史事参照 · '+e.title+(r.changed?'　另有推演结果':'')+'。',e.day)
  }
 }
 function next(s,until){
  if(!s.chronicle)return until;
  const r=catalog(s.config)[s.chronicle.cursor];
  return r?min(until,r.day):until
 }
 function profile(s,name){
  const c=s.config,p=life(c,name);
  const scenes=catalog(c).filter(e=>e.day<=s.day&&e.people.some(x=>x.name===name));
  const originalPast=p?p.milestones.filter(r=>lifeDay(c,r)<=s.day):[];
  const mind=s.chronicle?.minds.find(m=>m.name===name);
  if(!scenes.length&&!originalPast.length&&!mind)return null;
  const changedRole=PalaceChronicle.roleAt(s,name);
  const cut=s.chronicle?.court?.result?.day;
  const past=changedRole?originalPast.filter(r=>lifeDay(c,r)<cut):originalPast;
  const died=changedRole?changedRole==='已故':!!p&&s.day>=deathDay(c,p);
  const role=scenes.at(-1)?.people.find(r=>r.name===name)?.role,last=past.at(-1);
  const locked=mind&&mind.first<=s.day;
  return {name,past,originalPast,scenes,died,role:changedRole?changedRole:died?'已故':last&&(!scenes.length||lifeDay(c,last)>=scenes.at(-1).day)?last.role:role||'在册',
   biography:p?.profile||'',mind,traits:traits(s,name),birth:p?.birth??null,
   death:died&&!changedRole?p.death:null,access:ChronicleAccess.find(z=>z.name===name&&z.era===c.era)?.access||'',
   alternate:!!locked}
 }
 const localPlans={
  drought:['清点存粮','挑水护苗','抄写用水次序','看守井台','缝补运粮布袋','照应中暑的人','跟大人取水','运送水瓮','寻访缺水人家'],
  supply:['调拨粮货','照管谷仓','核对名册','守住通道','缝补粮袋','在药铺接诊','跟着家人领粮','帮忙转运口粮','接应外地来客'],
  security:['收拢摊货','挑担绕行','转告坊门消息','巡查坊门','招呼邻里回坊','预备绷带','随大人回家','核对渡口行商','引路人避开拥堵'],
  disaster:['保护货物','照看田舍','登记需要帮助的人家','疏导街坊','帮邻里收拾屋舍','接应伤病','跟大人避险','照看河埠','探望邻里']
 };
 function street(s){
  const e=current(s);if(!e)return null;
  const change=s.chronicle.branches.find(p=>p.id===e.id&&p.royal)||s.chronicle.branches.find(p=>p.id===e.id);
  if(change?.royal&&e.kind==='coup'&&s.chronicle.court?.result?.both)return null;
  const mode=change?.kind==='relief'?'supply':['war','coup','military','security','requisition','repression'].includes(e.kind)?'security':
   e.kind==='drought'?'drought':e.kind==='relief'||e.kind==='famine'?'supply':e.damage?'disaster':null;
  if(!mode)return null;
  const tasks=localPlans[mode];
  return {id:e.id,title:e.title,mode,change,plans:tasks,age:s.day-e.day,
   report(j){
    const line=change?'前些天有人递了法子，如今坊里正忙着'+change.title+'。':
     mode==='drought'?'田里缺水，街坊轮着往井边去。':mode==='security'?'坊门那边有人盘问，别往人堆里挤。':
     mode==='supply'?'有几户人家缺粮，正挨户清点。':'传来灾情，街坊都在互相照应。';
    return line+(j===6?'我得跟紧家里人。':'我这会儿得去'+tasks[j]+'。')
   }}
 }
 return {catalog,yearAt,days,lifeDay,life,profile,deathDay,current,climate,weather,pulses,annual,wordSeed,labels,tier,
  here,central,scene,sceneBounds,activeCases,optionInfo,init,cost,submit,advance,next,street,traits,supported,alter}
})();
