'use strict';
const {createHash}=require('node:crypto');
const hyde=require('./data/world-population.json');
const verifiedScopes=require('./verified-scopes.cjs');
const attestations=require('./attestations.cjs');
const extendedScopes=require('./extended-scopes.cjs'),tangEvidence=require('./tang-evidence.cjs'),registryVersion=3;
// Small selection of relevant dated factual estimates, in millions, from
// US Census Bureau Historical Estimates of World Population (summary).
// A single reported value does not mean zero uncertainty. The central
// number is a game modeling baseline, not a newly measured census.
const source='https://www.census.gov/data/tables/time-series/demo/international-programs/historical-est-worldpop.html';
const anchors=[[-2000,27,null],[-1000,50,null],[-500,100,null],[-400,162,null],[-200,150,231],[1,170,400],
 [200,190,256],[400,190,206],[600,200,206],[700,207,210],[800,220,224],
 [1000,254,345],[1100,301,320],[1200,360,450],[1250,400,416],[1300,360,432],[1340,443,null],[1400,350,374],[1500,425,540]];
const ordinal=y=>y<0?y:y-1; // BCE/CE without year zero
function censusComparison(year){
 if(!Number.isInteger(year)||year===0||year<anchors[0][0]||year>anchors.at(-1)[0])return null;
 const exact=anchors.find(a=>a[0]===year),left=exact||anchors.filter(a=>a[0]<year).at(-1),right=exact||anchors.find(a=>a[0]>year);
 const t=left===right?0:(ordinal(year)-ordinal(left[0]))/(ordinal(right[0])-ordinal(left[0]));
 const mix=(a,b)=>a+(b-a)*t,mid=a=>a[2]===null?a[1]:(a[1]+a[2])/2;
 const millions=Math.round(mix(mid(left),mid(right)));
 const range=left[2]!==null&&right[2]!==null?[Math.floor(mix(left[1],right[1]))*1000000,Math.ceil(mix(left[2],right[2]))*1000000]:null;
 return {year,total:millions*1000000,range,interpolated:!exact,anchors:[...new Set([left,right])].map(a=>({year:a[0],reportedLowMillions:a[1],reportedHighMillions:a[2]})),source,
  method:'历史资料基准，用相邻年份插算并四舍五入至百万；范围是不同估计的区间而非置信区间，单值年份不代表无误差。'};
}
const regions=['Asia','Europe','Africa','North America','South America','Oceania'];
function base(year){
 if(!Number.isInteger(year)||!year||year<hyde.rows[0].year||year>hyde.rows.at(-1).year)return null;
 const exact=hyde.rows.find(a=>a.year===year),left=exact||hyde.rows.filter(a=>a.year<year).at(-1),right=exact||hyde.rows.find(a=>a.year>year);
 const t=left===right?0:(ordinal(year)-ordinal(left.year))/(ordinal(right.year)-ordinal(left.year));
 const raw=regions.map(k=>[k,left.regions[k]+(right.regions[k]-left.regions[k])*t]),total=Math.round(raw.reduce((sum,[,n])=>sum+n,0));
 const counts=Object.fromEntries(raw.map(([k,n])=>[k,Math.floor(n)]));
 let remaining=total-Object.values(counts).reduce((a,b)=>a+b,0);
 for(const [k] of raw.slice().sort((a,b)=>(b[1]-counts[b[0]])-(a[1]-counts[a[0]])))if(remaining-->0)counts[k]++;
 return {year,total,regions:counts,interpolated:!exact,sourceYears:[...new Set([left.year,right.year])],source:hyde.source,doi:hyde.doi,
  comparison:censusComparison(year),method:'HYDE 六洲基准估计，锚点之间按无零年历法插算并守恒取整。美国人口普查局历史文献为独立对照，不是 HYDE 的置信区间。整数用于模拟，不是历史精确人数。'};
}
const regionalChannels={
 household:{probability:0.035,scope:'同一模型区域的口耳相传边缘',mode:'fictional-parameter'},
 aid:{probability:0.012,scope:'同一模型区域的赈济消息边缘',mode:'fictional-parameter'},
 'trade-asia':{probability:.000003,scope:'亚洲境内商贸网络远端',mode:'fictional-parameter'},
 'trade-europe':{probability:.0000003,scope:'丝绸之路连接的欧亚商贸边缘（模型）',mode:'fictional-parameter'},
 'trade-africa':{probability:.0000005,scope:'郑和航海时期印度洋东非商贸边缘（模型）',mode:'fictional-parameter'},
 disconnected:{probability:0,scope:'尚无经过核实或明确建模的传播边，保留背景人口',mode:'no-route'}
};
function seedWord(seed,event,region){
 return createHash('sha256').update(seed+'|'+event+'|'+region).digest().readUInt32LE(0);
}
function sample(baseCount,p,seed,event,region){
 if(!Number.isSafeInteger(baseCount)||baseCount<0||!Number.isFinite(p)||p<0||p>1)throw Error('Invalid probability base');
 if(!p||!baseCount)return 0;if(p===1)return baseCount;
 // Local buckets currently max 1000. Larger cohort calculations store an
 // expectation until a defensible distribution/sampling method is supplied.
 let x=seedWord(seed,event,region)||1,n=0;
 const random=()=>{x^=x<<13;x^=x>>>17;x^=x<<5;return ((x>>>0)+.5)/4294967296};
 if(baseCount<=10000){for(let i=0;i<baseCount;i++)if(random()<p)n++;return n}
 // Deterministic approximation for huge groups: Poisson when rare,
 // bounded normal approximation when mean and complement are large.
 const mean=baseCount*p,complement=baseCount*(1-p);
 if(Math.min(mean,complement)<30){
  const cap=Math.min(mean,complement);let product=1,k=0;
  do{product*=random();k++}while(product>Math.exp(-cap)&&k<10000);
  return Math.max(0,Math.min(baseCount,mean<=complement?k-1:baseCount-(k-1)))
 }
 const z=Math.sqrt(-2*Math.log(random()))*Math.cos(2*Math.PI*random());
 return Math.max(0,Math.min(baseCount,Math.round(mean+z*Math.sqrt(baseCount*p*(1-p)))))
}
function edge(kind,eligible,seed,event,region){
 const c=regionalChannels[kind];if(!c)throw Error('Unregistered propagation channel');
 return {kind,region,populationBase:eligible,probability:c.probability,expected:+(eligible*c.probability).toFixed(4),
  modeledExposure:sample(eligible,c.probability,seed,event,region),scope:c.scope,mode:c.mode,sampling:eligible<=10000?'exact-seeded-bernoulli':'bounded-poisson-or-normal-approximation',meaning:'按传播事件计算的暴露量，不是可累加的唯一受影响人数。'};
}
// Stable Bernoulli per identity, rather than an anonymous per-event count.
function localEdge(kind,eligible,seed,event,region){
 const c=regionalChannels[kind];
 if(!c||!['household','aid'].includes(kind)||!Array.isArray(eligible)||eligible.length>1000||new Set(eligible.map(p=>p.personId)).size!==eligible.length)throw Error('Invalid local exposure bucket');
 const recipients=eligible.filter(p=>(seedWord(seed,event+'|'+kind+'|'+p.personId,region)+.5)/4294967296<c.probability);
 return {recipients,row:{kind,region,populationBase:eligible.length,probability:c.probability,expected:+(eligible.length*c.probability).toFixed(4),modeledExposure:recipients.length,scope:c.scope,mode:c.mode,sampling:'identity-seeded-bernoulli-v2',meaning:'本事件推演的独立身份收件记录；跨事件去重后另计，非史实或真实伤益。'}};
}
function partition(year,slots,activatedCurrent,named=[]){
 const q=base(year);if(!q)return null;
 if(!Array.isArray(named))throw Error('Named registry records required');
 const namedCurrent=named.length;
 if(![slots,activatedCurrent].every(n=>Number.isSafeInteger(n)&&n>=0)||activatedCurrent>slots||slots+namedCurrent>q.total)throw Error('World population cannot be partitioned');
 const regional=regions.map(k=>{
  const total=q.regions[k],namedCount=named.filter(p=>p.baseRegion===k).length;
  const localSlots=k==='Asia'?slots:0,active=k==='Asia'?activatedCurrent:0;
  if(total<namedCount+localSlots)throw Error('Regional population cannot be partitioned');
  return {region:k,total,reservedHistorical:namedCount,activatedOrdinary:active,unactivatedLocal:localSlots-active,outerCohort:total-namedCount-localSlots};
 });
 if(regional.reduce((s,r)=>s+r.reservedHistorical,0)!==namedCurrent)throw Error('Named person has no population region');
 const distantBackground=regional.reduce((s,r)=>s+r.outerCohort,0);
 return {...q,activatedOrdinary:activatedCurrent,reservedHistorical:namedCurrent,unactivatedLocal:slots-activatedCurrent,
  distantBackground,background:q.total-activatedCurrent-namedCurrent,regional,
  distinctPersonModel:activatedCurrent+namedCurrent,
  note:'全球估计总人口 = 已具象普通人 + 史料活动名人保留 + 本地候选群 + 六洲远端概率群。洲级分布为 HYDE 历史估计归并，不能当历史国界；本地槽是亚洲内的模型容量。'};
}
function tradeRoutes(year){
 // Legacy route catalogue, for interpreting old saved aggregate events.
 // New player trade never invokes these routes or schedules by continent.
 const routes=[];
 // Broad route availability is an evidenced model constraint; probability,
 // time lag and exposure are simulated parameters, not historical measurements.
 if(year>=-206&&year<=1500)routes.push(
  {kind:'trade-asia',region:'Asia',delayDays:30,evidence:'https://asia.si.edu/education/educator-resources/teaching-china-with-the-smithsonian/interactives/timelines/timeline-of-chinese-history-art-and-culture/'},
  {kind:'trade-europe',region:'Europe',delayDays:90,evidence:'https://asia.si.edu/education/educator-resources/teaching-china-with-the-smithsonian/interactives/timelines/timeline-of-chinese-history-art-and-culture/'});
 if(year>=1405&&year<=1433)routes.push({kind:'trade-africa',region:'Africa',delayDays:120,evidence:'https://asia.si.edu/whats-on/exhibitions/encompassing-the-globe-portugal-and-the-world-in-the-16th-and-17th-centuries/'});
 return routes
}
// These dated influence windows describe evidenced geography and channels,
// not each person's entire lifetime or a precise affected headcount.
const foreign=[
 ['hist-egy-psusennes','普苏森尼斯一世',-1051,-1002,'埃及第二十一王朝','塔尼斯及尼罗河三角洲东部','王权、宗教建筑','https://www.metmuseum.org/art/collection/search/558558','王朝纪年存在不同方案；范围仅限已考证地点。'],
 ['hist-carthage-hannibal','汉尼拔',-218,-201,'迦太基将领','伊比利亚、意大利、迦太基及西地中海','外交、军事与地方经济','https://www.metmuseum.org/pt/toah/ht/04/afw.html'],
 ['hist-numidia-masinissa','马西尼萨',-201,-148,'努米底亚国王','北非努米底亚','农业、城市发展和统治','https://www.metmuseum.org/pt/toah/ht/04/afw.html'],
 ['hist-rome-caracalla','卡拉卡拉',212,212,'罗马皇帝','罗马帝国境内的自由居民','公民身份与制度','https://www.metmuseum.org/essays/the-severan-dynasty-193-235','212年的法律影响范围不是人人同步收到消息或立即改变生活。'],
 ['hist-byz-heraclius','希拉克略',610,641,'拜占庭皇帝','东罗马帝国及有记录的埃及、叙利亚、波斯相关区域','朝廷、外交、宗教与行政','https://www.metmuseum.org/exhibitions/listings/2012/byzantium-and-islam/blog/characters/posts/heraclius'],
 ['hist-arab-muhammad','穆罕默德',610,632,'伊斯兰教创立者','麦加、麦地那及阿拉伯半岛相关传播','宗教、社群、交流','https://www.metmuseum.org/exhibitions/listings/2012/byzantium-and-islam','仅文字史料，不生成真人形象或虚构神学对白。'],
 ['hist-ayyubid-saladin','萨拉丁',1171,1193,'阿尤布王朝统治者','埃及、叙利亚及耶路撒冷等有记录的地区','行政、宗教机构与公共建设','https://www.metmuseum.org/essays/the-art-of-the-ayyubid-period-ca-1171-1260'],
 ['hist-mongol-temujin','铁木真（成吉思汗）',1206,1220,'蒙古统治者','蒙古草原及早期帝国扩张涉及的北亚、中亚','政治、贸易网络与社群','https://artistproject.metmuseum.org/toah/ht/07/eac.html','本窗口截至1220，并非死亡年份；后世诸汗国不能提前计入本人统治。'],
 ['hist-timurid-timur','帖木儿',1370,1405,'帖木儿王朝统治者','中亚、西亚部分地区及有记载的南俄和印度区域','政治、迁移、艺术营造','https://www.metmuseum.org/ja/toah/ht/07/nc'],
 ['hist-cn-zhenghe','郑和',1405,1433,'明代使团统领','南海、东南亚、印度洋航线及东非港口','外交、商贸、航海技术','https://asia.si.edu/education/educator-resources/teaching-china-with-the-smithsonian/interactives/timelines/timeline-of-chinese-history-art-and-culture/','七次航行的总时间窗不等于同时身处所有港口。'],
 ['hist-ottoman-mehmed','穆罕默德二世',1453,1453,'奥斯曼苏丹','君士坦丁堡及其直接相关地区','政权、城区与文化交流','https://www.metmuseum.org/zh/toah/ht/08/eusb']
].map(([id,name,from,to,role,geography,channel,url,caution])=>({id,name,from,to,role,geography,channel,evidence:{url,precision:from===to?'year':'activity-window'},caution:caution||'有考证的作用区域，不等于精确控制边界、实际人数或每天所在地。'}));
function domestic(lives){
 return lives.map((p,i)=>({baseRegion:'Asia',id:'hist-cn-'+createHash('sha256').update(p.era+'|'+p.name).digest('hex').slice(0,16),name:p.name,birth:p.birth,death:p.death,era:p.era,
  windows:p.milestones.map(m=>({from:m.year,to:m.year,role:m.role,geography:m.place,channel:/皇帝|高帝|王廷|太祖/.test(m.role)?'政权及已载事务':/使|丞相|尚书|司徒|太师|仆射|侍中/.test(m.role)?'行政、建议及已载任务':/将|军|守臣|郡守/.test(m.role)?'地方或所属组织': '已记录的人物经历',evidence:{work:m.source.work,locator:m.source.locator,precision:m.month?'month':'year'}})),
  caution:'仅按已载事件与职位识别渠道，日期之间不假定驻地、权限或影响人数。'}));
}
function registry(lives,version=registryVersion){if(![1,2,3].includes(version))throw Error('Unsupported historical registry');return [...domestic(lives),...foreign.map(f=>({id:f.id,name:f.name,baseRegion:/egy-|carthage-|numidia-|ayyubid/.test(f.id)?'Africa':/rome-|byz-|ottoman/.test(f.id)?'Europe':'Asia',windows:[{from:f.from,to:f.to,role:f.role,geography:f.geography,channel:f.channel,evidence:f.evidence}],caution:f.caution})),...verifiedScopes,...attestations,...(version>=2?extendedScopes:[]),...(version>=3?tangEvidence.registry:[])]}
function atYear(lives,year,version=registryVersion){
 return registry(lives,version).map(p=>{
  const windows=p.windows.filter(w=>w.from<=year&&year<=w.to);
  return {...p,documentedScopes:windows,active:windows.length>0}
 }).filter(p=>p.active)
}
function coverage(lives,starts,version=registryVersion){
 const rows=registry(lives,version),groups=Object.entries(starts).map(([era,[start]])=>{
  const end=ordinal(start)+100;return {era,start,cells:regions.map(region=>{
   const found=rows.filter(p=>p.baseRegion===region&&p.windows.some(w=>ordinal(w.to)>=ordinal(start)&&ordinal(w.from)<=end));
   return {region,persons:found.length,attestations:found.filter(p=>p.windows.some(w=>w.evidence?.kind==='documented-attestation'&&ordinal(w.to)>=ordinal(start)&&ordinal(w.from)<=end)).length,
    channels:[...new Set(found.flatMap(p=>p.windows.filter(w=>ordinal(w.to)>=ordinal(start)&&ordinal(w.from)<=end).map(w=>w.channel)))].sort()}
  })}
 });
 return {registryVersion:version,persons:rows.length,attestedPersons:rows.filter(p=>p.windows.some(w=>w.evidence?.kind==='documented-attestation')).length,groups,meaning:'活动记录覆盖矩阵不是人口统计；空白表示尚无本项目已核证记录，不代表当地没有人物。'};
}
module.exports={registryVersion,anchors,hyde,base,censusComparison,partition,edge,localEdge,registry,atYear,tradeRoutes,coverage};
