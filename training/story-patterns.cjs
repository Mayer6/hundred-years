'use strict';
// Newly authored scenario patterns. General story mechanisms (not copied
// plotlines, named copyrighted characters, dialogue or scene sequences).
const patterns=[
 ['village-seed','经营成长','农人希望尝试留种，但担心眼下口粮不足。','先观察土地、核对余粮，再决定是否试种。',['farm','work','explore']],
 ['river-supply','工艺物理','渠尾田地缺水，坊老希望找到水源，邻人怕耽误农时。','区分地势和未经证实的水源，先踏勘再决策。',['irrigate','explore','relief']],
 ['paper-orders','工艺语文','工匠收到两份用纸订单，账目与库存记录有一处不一致。','核对数量与时间，说明误会并选择实际行动。',['craft','work','teach']],
 ['salt-market','化学经济','盐场商户需要分辨蒸发后的质量和可以出售的份额。','用虚构质量守恒练习核算；交易需遵守本局资源。',['craft','work']],
 ['winter-store','物理生存','气温下降，居民想把可用的储藏空间分给粮食和过冬物资。','计算体积与不同储物需求，先保留必要资源。',['work','rest','relief']],
 ['lost-ledger','悬疑断案','市集有一本失落的账册，两份目击记录的时序不完全一致。','比较证词与时间；不能因为猜测就定罪，允许暂缓。',['observe','explore']],
 ['ink-letter','古文文言','旅人读不懂坊老短札中的文言表达，需要核实送粮次序。','分辨词义、来源和日期；拟写清楚的通知。',['teach','observe']],
 ['clinic-record','医学伦理','虚构居民身体不适，邻里意见相左。','倾听并记录症状，寻求有资质的医疗角色评估，不凭传闻诊断。',['relief','rest','observe']],
 ['new-neighbor','社会心理','迁入的新住户还不熟悉坊间生活，老居民担忧资源分配。','先核对情况，考虑互助关系与长期公平。',['organize','relief','work']],
 ['two-promises','情感选择','一个熟识的街坊与另一位邻人都希望玩家履行同一天的约定。','坦诚说明时间限制、允许改期，尊重对方回应。',['observe','rest','work']],
 ['fair-grain','哲学伦理','有限粮仓需要兼顾急需家庭与下一季种粮。','呈现公平、急迫与长远价值的取舍，不设唯一道德答案。',['relief','farm','organize']],
 ['night-sky','天文地理','路人想根据日影与天色规划返程，却遇到天气变化。','理解观测不确定性，比较路径、天色和过夜选择。',['explore','rest']],
 ['guild-skill','职业成长','手艺人愿意分享技艺，但希望先有稳定订单和学徒。','比较训练、工钱和共享收益。',['craft','teach','work']],
 ['market-choice','商业经济','行商需要决定是出售物品、备荒还是学习其他营生。','考虑机会成本与风险，不凭答题增发物资。',['trade','work','rest']],
 ['source-check','历史语文','两份不同年代的记录描述同一次地方事件。','分别标注成书年代和事件日期，保留原始时间精度。',['observe','teach']],
 ['field-biology','生物生态','同类作物在两个地方长势不同，居民争论原因。','比较光照、水分、温度和土壤，避免单一原因武断解释。',['farm','plant','explore']],
 ['route-tolls','地理经济','两条商路长度相近，一条翻山，一条经河谷。','比较地形、天气、时间和沿途补给。',['explore','work','rest']],
 ['rumor-source','社会悬疑','街坊传来一条令人担忧的消息，却没有清楚的目击者。','区分亲历、转述和推测，不传播未核实结论。',['observe','organize']],
 ['energy-wheel','物理工艺','工坊希望提高水轮利用效率，但水流季节变化明显。','比较虚拟输入、输出和损耗，不跨时代随意置入现代设备。',['craft','irrigate']],
 ['nature-walk','解压采集','林间天气平稳，玩家可以短暂休息、观察或采集。','允许自由离开，活动成本统一由世界引擎决定。',['explore','rest','plant']],
 ['public-request','社会历史','乡人希望将可核实的地方问题呈报当事人。','整理证据，区分历史已发生事实与可改变的后续选择。',['observe','petition','organize']],
 ['craft-repair','解压手作','工坊里的器具需要整理和修缮，学徒在旁观察。','选择与当前时代相符的材料和工作，不凭空产出。',['craft','teach','work']],
 ['morning-farm','解压种植','清晨田间有一小段空闲时间，可照料试田或休息。','考虑季节资源，种植结算进入主账本。',['farm','plant','rest']],
 ['tea-visit','解压人情','茶叙中的街坊愿谈近况，却不一定愿意接受建议。','倾听、记录实际回应，尊重不同人生选择。',['observe','rest','teach']]
].map(([id,category,prompt,reason,actions])=>({id,category,prompt,reason,actions,sourceType:'original-motif',rights:'project-authored'}));
function story(s,rules,pattern,region=0){
 const {Sim,Chronicle,EraWorld}=rules;
 const before={day:s.day,food:s.food,coins:s.coins,health:s.health,trust:s.trust,score:Sim.score(s).total};
 const choices=[...new Set(pattern.actions)].map(action=>{
  const why=Sim.cost(s,action,'');
  if(why)return {action,available:false,reason:why,effect:null};
  const copy=structuredClone(s);Sim.act(copy,action,'');
  const after={day:copy.day,food:copy.food,coins:copy.coins,health:copy.health,trust:copy.trust,score:Sim.score(copy).total};
  return {action,available:true,requiresConfirmation:true,effect:Object.fromEntries(Object.keys(before).map(k=>[k,after[k]-before[k]]))}
 });
 choices.push({action:'abstain',available:true,requiresConfirmation:false,effect:Object.fromEntries(Object.keys(before).map(k=>[k,0]))});
 const known=Chronicle.current(s,true),w=Chronicle.weather(s.config,s.day,9,region);
 return {
  id:pattern.id+'-'+s.config.seed+'-'+s.day,sourceType:pattern.sourceType,rights:pattern.rights,
  input:{character:{role:s.role,skill:s.skill,abilities:[...s.abilities],training:structuredClone(s.training),counts:structuredClone(s.counts),power:s.power,adoption:s.adoption,dead:s.dead},era:s.config.era,year:Chronicle.yearAt(s.config,s.day),day:s.day,region,weather:{label:w.label,temperature:w.temperature},
   context:EraWorld.describe(s.config,s.day).phase?.name??'其他时代',knownEvent:known&&known.day<=s.day?{id:known.id,title:known.title,source:known.source}:null,state:before},
  output:{title:pattern.category,prompt:pattern.prompt,reason:pattern.reason,choices},
  constraints:{noAutonomousMutation:true,keepIdentity:true,noFutureLeak:true,fictionNotFact:true,verifyActionOnServer:true}
 }
}
module.exports={patterns,story};
