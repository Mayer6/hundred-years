'use strict';
// World-owned identity records. Neither a renderer cache nor a display LOD
// decides who exists. No DOM, GPU, machine clock, network or mutable RNG.
// An observed individual is activated once; archival records never get
// silently evicted. Unseen population stays in the existing cohort ledger.
const ContactWorld=(()=>{
 const integer=(n,min,max)=>Number.isSafeInteger(n)&&n>=min&&n<=max;
 const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
 const idOK=id=>typeof id==='string'&&/^(?:p(?:[0-9]|[1-8][0-9])(?:g[1-9]\d?)?|n\d{1,6}g\d{1,2})$/.test(id);
 function hash(seed,key){
  let h=seed>>>0;for(const ch of key)h=Math.imul(h^ch.codePointAt(0),16777619);
  h=Math.imul(h^(h>>>16),0x7feb352d);h=Math.imul(h^(h>>>15),0x846ca68b);return (h^(h>>>16))>>>0;
 }
 // Project-neutral character authoring contract (cm and dimensionless
 // morph values), NOT Epic MetaHuman Creator slider names or measured
 // historical anthropometry. An external rig/asset adapter translates it.
 function genome(seed,id,female){
  const r=key=>hash(seed,id+'/'+key)/4294967295;
  const normal=key=>((r(key+'0')+r(key+'1')+r(key+'2'))/3-.5)*2;
  const morph=key=>+clamp(.5+normal(key)*.48,0,1).toFixed(4);
  const heightCm=Math.round((female?157:168)+normal('height')*17);
  return {version:1,id,female,adultHeightCm:heightCm,
   body:{build:morph('build'),weight:morph('weight'),muscle:morph('muscle'),shoulderWidth:morph('shoulder'),hipWidth:morph('hip'),torsoLength:morph('torso'),legLength:morph('leg'),armLength:morph('arm'),neckWidth:morph('neck')},
   face:Object.fromEntries(['headWidth','headLength','forehead','cheekbone','jawWidth','chinLength','eyeSize','eyeSpacing','eyeTilt','browDepth','noseWidth','noseLength','noseBridge','mouthWidth','lipFullness','earSize'].map(key=>[key,morph(key)])),
   skinTone:morph('skin'),hairTone:morph('hair'),eyeTone:morph('iris')};
 }
 function shape(g,age){
  const growth=age<=1?.36:age<18?.42+.58*Math.pow(age/18,.7):1;
  const senior=clamp((age-48)/45,0,1);
  return {heightCm:Math.round(g.adultHeightCm*growth*(1-.045*senior)),age:Math.max(0,age),maturity:clamp(age/18,0,1),aging:senior,
   body:g.body,face:g.face};
 }
 // A record stores one initial snapshot and an immutable first contact
 // point. Additional sightings never allocate a second individual.
 // Fields: id, name, seed, female, birthDay, joinedDay, region,
 // occupation, firstDay, seconds, firstAction.
 const validRow=(r,day)=>Array.isArray(r)&&r.length===11&&idOK(r[0])&&typeof r[1]==='string'&&r[1].length>=1&&r[1].length<=32&&
  integer(r[2],0,0xffffffff)&&typeof r[3]==='boolean'&&integer(r[4],-40000,day)&&integer(r[5],0,day)&&r[4]<=r[5]&&
  integer(r[6],0,999)&&typeof r[7]==='string'&&r[7].length>=1&&r[7].length<=24&&
  integer(r[8],0,day)&&r[5]<=r[8]&&integer(r[9],0,86399)&&integer(r[10],0,50000);
 function valid(data,day,seed){
  if(data===undefined)return true;
  if(!data||data.v!==1||data.seed!==seed||!Array.isArray(data.rows)||data.rows.length>3000000)return false;
  const keys=new Set();
  for(const r of data.rows){if(!validRow(r,day)||keys.has(r[0]))return false;keys.add(r[0])}
  return true;
 }
 function create(seed,data,day=0){
  if(!integer(seed,0,0xffffffff)||!valid(data,day,seed))throw Error('接触人口记录无效');
  const rows=new Map((data?.rows||[]).map(row=>[row[0],row.slice()]));
  function see(p,day,seconds,op){
   const id=p?.personId||p?.relationId||p?.id;
   if(rows.has(id))return false;
   const r=[id,p?.name,p?.seed,!!p?.female,p?.bornDay,p?.joinedDay,p?.region,p?.job||p?.kind,day,seconds,op];
   if(!validRow(r,day))return false;
   rows.set(id,r);return true;
  }
  function read(id,day,personLookup,regionLookup,withAppearance=true){
   const r=rows.get(id);if(!r||day<r[8])return null;
   const [identity,name,origin,female,birth,joined,region,occupation,first,seconds,action]=r;
   const age=Math.floor((day-birth)/360);
   const param=withAppearance?genome(origin,identity,female):null;
   // Preserve old cohort identities after the household slot is reused.
   // Handover does not prove death. Model late-life continuity separately.
   const lifetime=Math.max(Math.floor((first-birth)/360)+1,65+hash(origin,identity+'/life')%24);
   const present=personLookup?.(identity);
   const current=present&&(present.personId||present.relationId||present.id)===identity?present:null;
   const alive=!!current||age<lifetime;
   const conditions=regionLookup?.(region);
   const health=current?.health??clamp(Math.round(76-(Math.max(0,age-43)*.7)+((conditions?.health??60)-60)*.32),1,100);
   // Derived sparse state; current remote resident details are authoritative.
   // Exposure is awareness, not a claim of a beneficial historical effect.
   return {id:identity,name,female,region,bornDay:birth,joinedDay:joined,occupation:current?.job||occupation,
    firstSeenDay:first,firstSeenSeconds:seconds,firstAction:action,age,alive,archived:!alive,
    current:!!current,health:alive?health:null,assets:current?.assets??null,education:current?.education??null,
    activity:alive?(current?.activity||(health<28?'休养':'离开视野后继续生活')):'生命记录保留',
    elapsedDays:Math.max(0,day-first),...(param?{appearance:shape(param,age),genome:param}:{}),conditions};
  }
  function save(){return {v:1,seed,rows:[...rows.values()].map(r=>r.slice())}}
  function prefix(day,seconds,op){
   return {v:1,seed,rows:[...rows.values()].filter(r=>r[8]<day||r[8]===day&&r[9]<=seconds&&r[10]<=op).map(r=>r.slice())};
  }
  function stats(day,personLookup,regionLookup){
   let living=0,archived=0,elapsedDays=0;
   for(const r of rows.values()){
    if(day<r[8])continue;
    const age=Math.floor((day-r[4])/360),limit=Math.max(Math.floor((r[8]-r[4])/360)+1,65+hash(r[2],r[0]+'/life')%24);
    const p=personLookup?.(r[0]);
    if((p&&(p.personId||p.relationId||p.id)===r[0])||age<limit)living++;else archived++;
    elapsedDays+=day-r[8];
   }
   return {seen:rows.size,living,archived,elapsedDays};
  }
  return {see,has:id=>rows.has(id),count:()=>rows.size,read,stats,save,prefix,ids:()=>[...rows.keys()]};
 }
 // Recognition in camera frustum plus a world-owned visibility ray. This
 // deliberately does not use mesh count, texture detail, or NPC's gaze.
 function visible(c,p,canSee,{range=28,night=false,rain=false}={}){
  if(!c||!p||!Number.isFinite(p.x)||!Number.isFinite(p.z))return false;
  const dx=p.x-c.x,dz=p.z-c.z,dist=Math.hypot(dx,dz);
  if(dist>range*(night?.64:1)*(rain?.82:1))return false;
  const a=c.yaw||0,pitch=c.pitch||0,cos=Math.cos,sin=Math.sin;
  const dy=(p.traits?.height??1.65)*.65-(c.y??1.58);
  const forward=dx*sin(a)*cos(pitch)+dy*sin(pitch)-dz*cos(a)*cos(pitch);
  const right=dx*cos(a)+dz*sin(a);
  const up=-dx*sin(a)*sin(pitch)+dy*cos(pitch)+dz*cos(a)*sin(pitch);
  const f=Math.max(.4,c.focal||1.44),aspect=c.aspect||1.5;
  if(forward<=0||Math.abs(right)>forward*aspect/f+.2||Math.abs(up)>forward/f+.3)return false;
  return !canSee||canSee(c,p);
 }
 return {create,valid,genome,shape,visible};
})();


// Registered population anchors are evidence inputs, not one million
// uniformly distributed people or a claim of exact total inhabitants.
// Incomplete and different jurisdiction/registration scopes stay distinct.
const PopulationEvidence=(()=>{
 const data={
  shang:[],
  qin:[{year:2,people:59594978,scope:'西汉登记人口',source:'《汉书·地理志》',note:'超出秦初百年窗口，仅作后世对照'}],
  han:[{year:157,people:56486856,scope:'东汉登记人口',source:'《晋书·地理志》',note:'早于开局，不能当184年人口'},
       {year:280,people:16213863,scope:'西晋登记人口',source:'《晋书·地理志》',note:'史籍登记与实际总人口不同，不能据此直接推算同一疆域的人口降幅'}],
  tang:[{year:639,people:13252894,scope:'唐登记人口',source:'全国哲学社会科学工作办公室《唐宋时期经济增长的大国效应》',note:'早唐史载口数'},
        {year:726,people:41419712,scope:'唐登记人口',source:'中国农业大学相关人口史研究资料',note:'超出本局标准百年，作为后续扩展参考'}],
  song:[{year:1193,toYear:1195,people:76335486,scope:'宋金两朝在籍合计',source:'国家统计局《中国信息报》历史人口统计材料',note:'并非单一政权人口、非现代国界'}],
  ming:[{year:1381,people:59873305,scope:'明在籍口数',source:'《明太祖实录》卷140；人口统计史资料',note:'黄册登记口数，与未登记人口有差异'}]
 };
 function anchors(c){
  return (data[c.era]||[]).map(a=>({...a}));
 }
 function reference(c,year){
  const rows=anchors(c),inWindow=rows.filter(a=>a.year>=c.year&&a.year<=c.year+100);
  return {year,anchors:rows,before:rows.filter(a=>(a.toYear??a.year)<=year).at(-1)||null,
    exact:rows.find(a=>year>=a.year&&year<=(a.toYear??a.year))||null,covered:inWindow.length>0,
    note:'人口依据历史户籍、区域估计和误差范围。当前百万住户是技术模型容量，不是当时全国户口。缺少可靠年份时不伪造人口。'};
 }
 return {anchors,reference};
})();

// Lightweight deterministic story problems. The engine returns only an
// educational finding; the existing transaction path decides whether a
// player can afford the corresponding in-world action. No autonomous reward.
const LearningCases=(()=>{
 function h(s,k){let a=s>>>0;for(const x of k)a=Math.imul(a^x.codePointAt(0),16777619);return a>>>0}
 const supported=['water','paper','salt','ice','energy','logic','mystery','society','mind','ethics','language','classics','classical','biology','medicine','geography','astronomy','history','economy'];
 function choose(s,event=''){
  if(/drought|旱|缺水/.test(event))return 'water';
  if(/flood|涝|河水/.test(event))return 'water';
  if(/lost|pouch|失物|断案/.test(event))return 'mystery';
  if(/epidemic|疫病|时疫/.test(event))return 'medicine';
  if(/migration|迁徙|流离/.test(event))return 'society';
  if(/tax|赋役|粮价/.test(event))return 'economy';
  return supported[h(s.config.seed,String(event)+'/'+s.day)%supported.length];
 }
 function create(s,kind,region=0,event='daily'){
  if(!s?.config||!Number.isInteger(s.day)||s.day<0||!supported.includes(kind)||!Number.isInteger(region)||region<0||region>999)return null;
  // Case details are explicitly simulated, not source quotations.
  const n=h(s.config.seed,kind+'/'+s.day+'/'+region+'/'+event),a=3+n%5,b=2+(n>>>6)%6,c=4+(n>>>10)%7;
  const id=[s.config.seed,s.day,region,kind,h(n,String(event))].join(':');
  const map={
   water:{title:'分配口粮和水',prompt:'虚构'+a+'户居民，每户领取'+b+'份水。水仓有'+(a*b+c)+'份，还剩多少份？',answer:c,why:a*b+c+' − '+a+' × '+b+' = '+c,action:'relief'},
   paper:{title:'纸张账册',prompt:'工坊要准备'+a+'册样书，每册需要'+b+'页。共需要多少页？',answer:a*b,why:a+' × '+b+' = '+a*b,action:'craft'},
   salt:{title:'蒸发与质量守恒',prompt:'虚拟盐水有'+(a*b+c)+'份质量，只蒸发'+c+'份水且盐不损失，混合物还剩几份？',answer:a*b,why:a*b+c+' − '+c+' = '+a*b,action:'craft'},
   ice:{title:'冰窖空间',prompt:'冰窖的虚拟长、宽、高分别为'+a+'、'+b+'、'+c+'个单位。内部体积是多少立方单位？',answer:a*b*c,why:a+' × '+b+' × '+c+' = '+a*b*c,action:'explore'},
   energy:{title:'虚拟能量账',prompt:'游戏水轮每次收到'+b+'份能量，共转化'+a+'次。输入累计多少份？',answer:a*b,why:a+' × '+b+' = '+a*b+'；实际输出还要考虑损耗。',action:'craft'},
   logic:{title:'符号机关',prompt:'机关每行有'+b+'个抽象光点，共'+a+'行。还剩'+c+'个未发光时，已发光数量？',answer:Math.max(0,a*b-c),why:'先求光点总数，再减去未发光数量（本局范围内）。',action:null},
   mystery:{title:'失物时间线',prompt:'账册显示虚拟事件先后相隔'+a+'刻，又经过'+b+'刻，才得到第二份记录。共相隔几刻？',answer:a+b,why:a+' + '+b+' = '+(a+b)+'；时间吻合并不能单独证明某人有罪。',action:'observe'}
  };
  // Keep logic count nonnegative and coherent, even when random c exceeds total.
  if(kind==='logic'){const missing=Math.min(a*b,c);map.logic.prompt='机关每行有'+b+'个抽象光点，共'+a+'行。还剩'+missing+'个未发光时，已发光数量？';map.logic.answer=a*b-missing;map.logic.why=a*b+' − '+missing+' = '+(a*b-missing);}
  const choices={
   society:{title:'街坊互助',prompt:'新来的人家缺少熟悉的邻里。哪一种措施更可能形成稳定互助而非一次性援助？',options:['让家庭、工坊和邻里建立可持续联系','认为他们完全不需要帮助','仅记下户数就当作已经融入'],answer:0,why:'社会关系需要实际互惠和反复交往。',action:'organize'},
   mind:{title:'理解居民',prompt:'一个玩家熟悉的居民说话变少、神色疲惫。怎样理解更加可靠？',options:['只凭神色判断此人品性','询问此人的近况，听取回应，并保留不确定性','把猜测向其他人传播为事实'],answer:1,why:'情绪的单个可观察信号不能证明他人的意图。',action:'talk'},
   ethics:{title:'粮仓的两难',prompt:'虚构粮荒中，有限存粮应如何安排？每一种选择都涉及不同价值和后果。',options:['优先最急需者','平均分配可用粮','先保证下一季种粮，再救助'],open:true,answer:null,why:'分别权衡急迫需要、公平分配与未来生存；考察实际世界后果。',action:null},
   language:{title:'写坊间告示',prompt:'哪一份告示最清楚地传达领粮安排？',options:['大家都懂，照旧办。','今日巳时在村井旁领粮，每户登记一次；如不便请托人代领。','有要紧事，赶快过来。'],answer:1,why:'明确时间、地点、对象、行动及例外，能够减少误会。',action:null},
   classics:{title:'辨识古代文献',prompt:'一本后世抄本讲述更早年代的事件。研究时哪种处理更可靠？',options:['直接当成目击实录','推定书中每月每日都准确','区分成书年代与事件年代，并交叉核实证据'],answer:2,why:'古代文献需要辨析来源、版本与成书时点。',action:null},
   classical:{title:'读懂文言书信',prompt:'练习句「乃遣人问之」。其中「乃」在这个语境中最接近哪个意思？',options:['于是','谁','然而一定'],answer:0,why:'在这句顺承语境中，“乃”可理解为于是。',action:null},
   biology:{title:'田间观察',prompt:'为什么同一类植物在不同季节的长势可能不同？',options:['因为名字不同','光、水分、温度等环境条件共同作用','只看土色就能确定所有生长因素'],answer:1,why:'生长受多个环境条件影响，观察与比较才能寻找原因。',action:'farm'},
   medicine:{title:'虚构居民的健康线索',prompt:'NPC说自己近来不适，现有证据很少。剧情中哪项决策更合理？',options:['仅凭一个迹象自行确定病因','把传闻当成确定诊断','记录症状与不确定性，请有资质的医疗角色评估'],answer:2,why:'单一症状不足以确诊；本题只讨论虚构游戏中的健康证据。',action:null},
   geography:{title:'行旅地理',prompt:'地图上的两条路直线距离相同。一条越山，一条沿平缓河谷。比较行程还需考虑什么？',options:['只比较地图颜色','地势、路径长度、通行条件及天气','只比较两地名称'],answer:1,why:'距离和地形、天气等共同影响实际旅程。',action:'explore'},
   astronomy:{title:'观天辨时',prompt:'观测同一地点的太阳和影子时，什么会影响影子的长短？',options:['太阳高度随时刻和季节变化','物体名称','只由观测者年龄决定'],answer:0,why:'太阳高度和几何关系决定影长；阴天与本地遮蔽会影响观测。',action:null},
   history:{title:'史料与日期',prompt:'已有史料只记录某年某月，没有日子。世界年表应怎样表示？',options:['推定事件在月初第一天确实发生','编一个准确的时刻','保留月份精度，模拟挂接点注明为推演'],answer:2,why:'原史的时间精度必须与游戏计算节点区分。',action:null},
   economy:{title:'机会成本',prompt:'同一批虚拟粮食可用于出售换钱或留下备荒。选择出售时需要考虑什么？',options:['只看收到的钱，不看后续风险','出售收入与放弃的备用粮价值，以及需求变化','假设出售和保留能同时获得全部收益'],answer:1,why:'机会成本包括放弃的最佳替代用途；资源有限。',action:'trade'}
  };
  return {id,day:s.day,region,event:String(event).slice(0,80),kind,...(map[kind]||choices[kind]),fictional:true};
 }
 function grade(q,input){if(!q||!q.fictional||!/^\d+$/.test(String(input).trim()))return {correct:false,valid:false};if(q.options&&Number(input)>=q.options.length)return {correct:false,valid:false};if(q.open)return {valid:true,correct:false,reflection:true,explanation:q.why,proposedAction:null,reward:null};const correct=Number(input)===q.answer;return {valid:true,correct,explanation:q.why,proposedAction:correct?q.action:null,reward:null}}
 return {choose,create,grade};
})();


// A case tied to the existing historical decision, not a new economy.
// All village details are fictional; the dated source belongs to Chronicle.
const DroughtInquiry=(()=>{
 const eventId='tang-628-drought';
 function create(s,e){
  if(!s?.chronicle||s.config.era!=='tang'||e?.id!==eventId)return null;
  const seed=s.config.seed>>>0,households=4+seed%4,share=2+((seed>>>4)%3),
   reserve=3+((seed>>>8)%4),grain=households*share+reserve;
  return {eventId,households,share,reserve,grain,answer:grain-reserve,
   clues:[
    {id:'map',title:'渠首与渠尾',text:'虚构简图：渠首水位尚未实测，渠尾农田缺水。不能只凭地势判断上游水量。'},
    {id:'letter',title:'坊老短札',text:'游戏拟作「有'+households+'户待哺，愿按户给粮。其余数户，尚未核名。」并非古籍引文。'},
    {id:'ledger',title:'仓单',text:'虚构账册：可调粮 '+grain+' 份，下一季留种 '+reserve+' 份；每户暂按 '+share+' 份估算。'}
   ]};
 }
 function answer(q,n){return !!q&&/^\d+$/.test(String(n).trim())&&Number(n)===q.answer}
 return {eventId,create,answer};
})();
