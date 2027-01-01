'use strict';
// Inspecting the world is free. Every change is routed back through the
// simulation's normal validation and replay path.
const worldPanel=(()=>{
 const tags={overview:'天下',context:'时代',city:'长安',geo:'地理',annals:'史事',lives:'人物',contacts:'接触',learning:'学堂',people:'众生'};
 const classes={drought:'旱情',relief:'赈济',quake:'震动',migration:'迁徙',war:'兵乱',school:'兴学',irrigation:'开渠',
  trade:'商运',harvest:'年成',tax:'徭役',cold:'寒潮',epidemic:'时疫',flood:'水患'};
 const link=(doit,text,cls='wpLink')=>btn(doit,esc(text),cls);
 const at=(c,d)=>dateY(Chronicle.yearAt(c,d))+' '+dates(d);
 const badges=(s)=>s.chronicle?.titles.map(n=>'<span class="wpTitle">'+esc(n)+'</span>').join('')||'';
 const desc=(title,text,command='')=>'<div class="wpStrip"><div><b>'+esc(title)+'</b>'+note(esc(text))+'</div>'+command+'</div>';
 const event=(id)=>Chronicle.catalog(state.config).find(e=>e.id===id);
 const live=()=>!!state?.chronicle;
 const marker=(id,text='查阅')=>link('worldEvent:'+id,text+' ›');
 const person=(name)=>link('bio:'+name,name);
 const cta=(id,t,disabled=false)=>btn(id,esc(t),'primary',disabled);
 const tabs=(tab)=>'<nav class="wpTabs" aria-label="世界视图">'+Object.entries(tags).filter(([id])=>id!=='city'||level.city).map(([id,t])=>
  '<button data-do="world:'+id+'" aria-pressed="'+(id===tab)+'">'+t+'</button>').join('')+'</nav>';
 const high=(s,id)=>s.chronicle?.outcomes.find(e=>e.id===id);
 const territory=(s)=>s.config.era==='myth'?'神话世界':s.config.era==='custom'?'自定聚落':!Chronicle.here(s.config)?'关中以外':ChronicleMaps.find(q=>q.era===s.config.era)?.region||'关中';
 let memoryTab='',ledgerToken=0,selectedCity='',caseNow=null,caseSolved=false,inquiry=null;
 const skyArt=(w,h)=>{
  const dark=h<6||h>=19,wet=w.sky==='rain',foggy=w.sky==='fog';
  const orbs=dark?'<circle cx="302" cy="37" r="17" fill="#faecc3"/><circle cx="309" cy="31" r="15" fill="#36525b"/>':
   '<circle cx="293" cy="39" r="28" fill="'+(wet||foggy?'#e4d6ac':'#f0ad58')+'"/>';
  return '<svg viewBox="0 0 380 134" preserveAspectRatio="xMidYMid slice" class="wpSky" aria-hidden="true">'+
   '<rect width="380" height="134" fill="'+(dark?'#36525b':wet?'#89a19b':'#dcc79c')+'"/>'+orbs+
   '<path fill="#829687" d="M0 72 L49 43 87 70 116 55 156 76 197 47 225 66 255 52 303 74 327 57 380 85V135H0Z"/>'+
   '<path fill="#476e64" d="M0 83 Q56 65 94 91T194 86T290 74T380 85V134H0Z"/>'+
   '<path fill="#c5b997" d="M0 117Q92 94 201 112T390 105V134H0Z"/>'+
   '<path fill="#536b60" d="M120 134Q280 117 182 108 Q295 117 256 134Z"/>'+
   '<g fill="#223f3d"><path d="M255 119V89H242Q268 90 291 70Q315 90 339 89H327V119H319V93H298V119H283V93H263V119Z"/>'+
   '<path d="M261 83V65H251Q284 60 291 48Q311 66 332 65H319V83L313 81V67H268V81Z"/>'+
   '<path d="M201 126V106H189Q215 104 218 96Q232 107 247 106H240V126ZM321 131V109H310Q345 106 350 95Q361 106 380 107V134Z"/></g>'+
   (wet?'<path d="M189 6l-13 30M214 22l-13 30M266 12l-13 30M323 27l-13 30M355 32l-13 30M185 63l-13 34M271 71l-13 34M352 77l-13 34" stroke="#eef0da" stroke-width="1.4" opacity=".72"/>':'')+'</svg>'
 };
 function bar(name,n){
  return '<div class="wpBar"><span>'+esc(name)+'</span><i><i style="width:'+clamp(n,0,100)+'%"></i></i><b>'+fmt(n)+'</b></div>'
 }
 function overview(){
  const s=state,w=s.chronicle,travel=level.city?.locate(cam.x,cam.z);
  const region=travel?.region||0;
  const sky=Chronicle.weather(s.config,s.day,hour,region);
  const active=Chronicle.current(s,true);
  const reports=Chronicle.catalog(s.config).filter(e=>e.day<=s.day).reverse();
  const slice=reports.slice(0,3),last=w?.branches.at(-1);
  const city=level.city,ready=society.info().ready;
  const life=ChronicleLives.filter(p=>p.era===s.config.era&&Chronicle.profile(s,p.name)).length;
  const colony=ready?society.region(region):null;
  const mode=skyMode==='auto'?sky.label:skies[skyMode]+' · 手动';
  const panel=city?'城坊图 · 108 坊':'关中舆图';
  const h=hour;
  const forecast=[0,6,12,18].map(delta=>{
   const d=s.day+floor((h+delta)/24),f=Chronicle.weather(s.config,d,(h+delta)%24,region);
   if(d>=36000)return '';
   return '<div><small>'+(delta?'+'+delta+' 时':'此刻')+'</small><b>'+f.label+'</b><span>'+f.temperature+'°</span></div>'
  }).join('');
  let html='<div class="wpOverview"><section class="wpHero">'+skyArt(sky,h)+
   '<div class="wpAir"><small>'+esc((travel?.name||s.config.place)+' · '+mode)+'</small><strong>'+sky.temperature+'°</strong>'+
   '<span>'+sky.wind+'　·　降水倾向 '+sky.chance+'%</span></div></section><div class="wpForecast">'+forecast+'</div></div>';
  html+=StudyPanel.advice(s);
  if(!w)html+=note('旧版旅程沿用原计分与天气。可查阅史料和模拟人口，改史请另开新旅程。');
  if(skyMode!=='auto')html+=note('正在使用手动天色。预报和作物仍看模拟天气。')+chip('sky:auto','恢复随日历变化');
  const court=PalaceChronicle.windowFor(s);
  if(court&&s.day>=court.start&&s.day<=court.end+60)html+=courtBanner(s,court);
  else if(active&&active.kind!=='background')html+=desc('此刻 · '+active.title,active.place+'　'+Chronicle.tier[active.zone],marker(active.id,'查看与应对'));
  else if(s.day<Sim.END&&w&&Chronicle.catalog(s.config).length)html+=desc('若你记得后来发生的事','打开先知年表，挑一个史事提前准备。',link('world:future','选择契机 ›'));
  if(last)html+=desc('已改写 · '+last.title,last.result,marker(last.id,'看对照'));
  if(w?.titles.length)html+='<div class="wpHonors">'+badges(s)+'</div>';
  html+='<div class="wpLinks">'+link('world:context','时代背景 ›')+link(city?'world:city':'world:geo',panel)+link('world:lives',life+' 人有传记')+link('world:contacts','接触人口')+link('world:learning','工艺学堂')+link('world:people','百万居民 ›')+'</div>';
  if(colony)html+='<div class="wpLocal"><b>'+esc(colony.name)+' · 地区指数</b><div class="wpMeters">'+
    bar('余粮',colony.food)+bar('水源',colony.water)+bar('安定',colony.security)+bar('民生',colony.health)+'</div></div>';
  if(slice.length)html+='<h3>近日与旧闻</h3>'+slice.map(row).join('');
  if(!slice.length)html+=note(Chronicle.catalog(s.config).length?'尚未走到首条史事。城中居民只知道当下的消息。':'这个开局没有配套史事，天气和居民仍然推演。');
  return html+note('气温、风力和降水为本局模拟。天灾史料记录地理范围与纪年，街坊的实际损益取决于本局选择。')
 }

 function context(){
  const s=state,e=EraWorld.describe(s.config,s.day),w=s.chronicle;
  const p=e.phase;
  const season=['冬','冬','春','春','春','夏','夏','夏','秋','秋','秋','冬'][Math.floor(s.day/30)%12];
  const baseline=EraWorld.seasonal(s.config,Math.floor(s.day/30));
  const stamp=p?(dateY(p.from)+' 至 '+dateY(p.to)):'未覆盖的历史时间窗';
  let html='<div class="wpFact"><span>原史背景 · '+esc(dateY(e.year))+'</span><h3>'+esc(p?.name||(e.fiction?'架空时空':'年代待考据'))+'</h3>'+
   '<p>'+esc(p?.transition||p?.polity||'不推定历史政权')+'</p>'+note(esc(stamp+' · 年级阶段，不表示具体日期'))+'</div>';
  if(p)html+=desc('历史与社会',p.history+(p.transition?' 此年存在先后变化，此处仅列原史全年背景；具体时点见史事。':''))+desc('人物生活',p.society);
  if(w?.branches.length)html+=note('此处为原史参照，本局人物及已改写事件以纪事为准。');
  html+='<h3>地理与季节</h3>'+desc(e.land.name,e.land.terrain)+desc(season+'季 · '+e.land.pattern,e.land.farm);
  if(baseline&&s.config.contextVersion===1)html+=note('本月模拟基准 '+baseline.mean+'℃ · 降水权重 '+baseline.rain+'%。'+e.climateCaution);
  else html+=note('当前旅程保留原天气模型。'+e.climateCaution);
  if(e.geography)html+=desc(e.geography.region,e.geography.terrain,link('world:geo','看地图 ›'))+desc('交通与地望',e.geography.roads);
  if(e.material)html+='<h3>时代生活与资产约束</h3>'+[
   ['衣着',e.material.dress],['饮食',e.material.food],['建筑',e.material.building],['交通与交易',e.material.trade],['年代禁止混用',e.material.avoid]
  ].map(([title,body])=>desc(title,body)).join('');
  const cast=ChronicleLives.filter(x=>x.era===s.config.era).map(x=>Chronicle.profile(s,x.name)).filter(x=>x&&!x.died);
  if(p&&cast.length)html+='<h3>原史已见载的人物</h3>'+cast.map(x=>desc(x.name,x.role,link('bio:'+x.name,'查传记 ›'))).join('')+
   note('可查传记不代表本人就在玩家身边。人物出现依据史事与地点，未知行踪不生成常驻角色。');
  // Keep the playable runtime entirely offline. Full source links live in
  // docs/ERA-WORLD.md instead of network-dependent game content.
  html+='<details class="wpSource"><summary>考据来源与边界</summary><p>'+esc(EraWorld.source.museum)+'</p>'+
   (p?'<p>'+esc(p.source)+'</p>':'')+
   '<p>'+esc(EraWorld.source.geo)+'　'+esc(EraWorld.source.climate)+'　'+esc(EraWorld.source.paleo)+'</p>'+
   note('时代、衣食住行与自然区为有证据约束的概况，非逐人逐日还原。建筑、美术和物价仍需独立完成与验收。项目 docs/ERA-WORLD.md 保留完整来源链接。')+'</details>';
  return html;
 }

 function contacts(params){
  if(!society.contacts)return note('此为旧旅程。新开局将启用独立接触人口记录，旧档不回填虚构相遇。');
  const evidence=PopulationEvidence.reference(state.config,Chronicle.yearAt(state.config,state.day));
  const info=society.contactStats(),ids=society.contacts.ids(),page=Math.max(0,Math.min(Math.floor((ids.length-1)/30),Number(params.index)||0));
  let html='<div class="wpFact"><span>世界模型 · 已激活个人身份</span><h3>'+fmt(info.seen)+' 人</h3>'+
   note('仍生活 '+fmt(info.living)+' 人 · 生命记录保留 '+fmt(info.archived)+' 人 · 累计个人经历 '+fmt(info.elapsedDays)+' 人日')+'</div>'+
   note('视野内可识别或实际交谈的人即加入长期人口记录。重复遇见不增加人数；渲染消失不删除身份。见过不等于改变命运或获得功业。')+
   '<details class="wpSource"><summary>历史人口参照</summary>'+evidence.anchors.map(a=>desc(dateY(a.year)+(a.toYear?' 至 '+dateY(a.toYear):'')+' · '+a.scope,fmt(a.people)+' 人 · '+a.note+' · '+a.source)).join('')+note(evidence.note)+'</details>';
  for(const id of ids.slice(page*30,page*30+30)){
   const p=society.contactRecord(id);if(!p)continue;
   html+=desc(p.name+' · '+p.occupation+' · '+p.age+' 岁','首次见于 '+at(state.config,p.firstSeenDay)+' · '+p.activity+' · 资产目标身高 '+p.appearance.heightCm+' cm',link('contact:'+id,'查看参数 ›'))
  }
  if(!ids.length)html+=note('走到街上看见或接触居民，便会在这里留下身份。');
  if(ids.length>30)html+='<div class="wpLinks">'+(page?link('contactPage:'+(page-1),'上一页'):'')+note((page+1)+' / '+Math.ceil(ids.length/30))+(page+1<Math.ceil(ids.length/30)?link('contactPage:'+(page+1),'下一页'):'')+'</div>';
  return html;
 }
 function individualContact(id){
  const p=society.contactRecord(id);if(!p)return note('人物不在这条时间线。');
  return '<div class="wpFact"><span>持久身份 · '+esc(id)+'</span><h3>'+esc(p.name)+'</h3><p>'+esc(p.occupation+' · '+p.age+' 岁 · '+p.activity)+'</p></div>'+
   desc('首次遇见',at(state.config,p.firstSeenDay))+desc('经过岁月',fmt(p.elapsedDays)+' 日')+
   desc('资产参数','身高 '+p.appearance.heightCm+' cm · 成年目标 '+p.genome.adultHeightCm+' cm')+
   '<details class="wpSource"><summary>生成参数（跨引擎接口）</summary><p>'+esc(JSON.stringify({body:p.genome.body,face:p.genome.face}))+'</p></details>'+
   note('参数是角色库接口，不是 MetaHuman 实际滑块值。目前尚未接入开源真人模型的显示；年龄与体型参数可复现。');
 }


 function drought(){
  const s=state,e=event(DroughtInquiry.eventId),q=DroughtInquiry.create(s,e);
  if(!q)return note('这段调查仅在唐初的贞观旱情故事中出现。');
  const result=s.chronicle.proposals.find(r=>r.id===e.id);
  let html='<div class="wpFact"><span>剧情调查 · 贞观二年</span><h3>一仓粮，几户人</h3><p>坊老请你核对仓单和待救人家，别让传闻替代实数。</p>'+note('历史背景：'+esc(e.source.work)+'，'+esc(e.source.locator)+'。下方村坊、账册与数值均为游戏虚构。')+'</div>';
  if(result)return html+reply(result)+note('这次进言已经结算。可继续行旅，也可以在纪事中从此前节点另开时间线。');
  if(!Chronicle.activeCases(s).includes(e))return html+note('当前不在此史事的递信窗口。')+link('worldEvent:'+e.id,'查看史事 ›');
  if(!inquiry||inquiry.day!==s.day)inquiry={day:s.day,read:new Set(),solved:false,choice:null};
  html+='<div class="wpInquiry">'+q.clues.map(c=>'<section><button class="outline" data-do="droughtClue:'+c.id+'" aria-expanded="'+inquiry.read.has(c.id)+'">'+(inquiry.read.has(c.id)?'✓　':'')+esc(c.title)+'</button>'+
    (inquiry.read.has(c.id)?(c.id==='map'?'<svg class="wpInquiryMap" viewBox="0 0 320 120" role="img" aria-label="虚构示意图：渠首水量待查，渠尾农田缺水"><rect width="320" height="120" rx="12" fill="#eee1c4"/><path d="M16 30 Q85 30 116 60T303 81" fill="none" stroke="#698d8e" stroke-width="13" stroke-dasharray="12 5"/><g fill="#aaa272" stroke="#f4e8ce" stroke-width="2"><rect x="214" y="14" width="86" height="48"/><path d="M235 14v48m22-48v48m22-48v48M214 38h86"/></g><g font-size="12" fill="#294342"><text x="15" y="16">渠首 · 待测</text><text x="204" y="108">渠尾 · 缺水田</text></g><circle cx="16" cy="30" r="7" fill="#3f796d"/><circle cx="303" cy="81" r="7" fill="#a66b3c"/></svg>':'')+'<p>'+esc(c.text)+'</p>':'')+'</section>').join('')+'</div>';
  if(inquiry.read.size<q.clues.length)return html+note('点开线索查看，不扣钱粮、不推进日历；随时离开。')+link('close','暂缓调查');
  html+='<div class="block"><b>核对粮数</b><p>先留下种粮，还能用于救助的粮食有几份？</p><label><input type="number" id="droughtAnswer" inputmode="numeric" min="0" step="1" placeholder="输入数字" value="'+(inquiry.solved?q.answer:'')+'"></label>'+cta('droughtCheck','核对账目')+'<div id="droughtFeedback" aria-live="polite"></div></div>';
  if(!inquiry.solved)return html+note('也可先不作结论，继续观察。');
  html+=note('账目相符：'+q.grain+' − '+q.reserve+' = '+q.answer+'，恰能暂按 '+q.households+' 户分配。未登记居民仍不确定，渠首水量也需另行实测。')+
    '<h3>接下来怎么做？</h3>'+note('没有唯一伦理标准。先照顾眼下的困难、保护来年或先查水源，各有代价。')+
    '<div class="wpLearningChoices">'+[
      ['relief','核实名册，优先救助'],
      ['irrigation','先查水源，再议修渠'],
      ['harvest','分开口粮与种粮']
    ].map(([kind,label])=>btn('droughtChoice:'+kind,esc(label),'outline')).join('')+'</div>';
  if(inquiry.choice){
   const v=Chronicle.optionInfo(s,e,inquiry.choice),arg=e.id+'/'+inquiry.choice,why=Sim.cost(s,'dispatch',arg);
   if(v)html+=block('<b>'+esc(v.title)+'</b><p>'+esc(v.why)+'</p>'+note('递信消耗 2 钱、1 份口粮及 2 日。答复取决于实绩、声望和当事人的判断。')+(!v.trial?note('目前只有纸面核算，尚未做过实际试验。可以先去史事页准备。')+link('worldEvent:'+e.id,'准备实绩 ›'):'')+cta('droughtSubmit:'+inquiry.choice,'确认递信',!!why)+(why?note(esc(why)):''));
  }
  return html+link('close','证据不足，暂缓决策');
 }
 function droughtCommand(k,id){
  if(modal!=='world'||memoryTab!=='drought'||!inquiry||inquiry.day!==state.day)return;
  const e=event(DroughtInquiry.eventId),q=DroughtInquiry.create(state,e);
  if(!q||!Chronicle.activeCases(state).includes(e)||state.chronicle.proposals.some(p=>p.id===e.id))return;
  if(k==='droughtClue'&&q.clues.some(c=>c.id===id)){inquiry.read.add(id);return show('drought')}
  if(k==='droughtCheck'&&inquiry.read.size===q.clues.length){
   inquiry.solved=DroughtInquiry.answer(q,$('droughtAnswer')?.value);inquiry.choice=null;
   if(inquiry.solved)return show('drought');
   $('droughtFeedback').textContent='再核对仓单：总粮减去留下的种粮。';return
  }
  if(!inquiry.solved||!['relief','irrigation','harvest'].includes(id))return;
  if(k==='droughtChoice'){inquiry.choice=id;return show('drought')}
  if(k==='droughtSubmit'&&inquiry.choice===id){
   const arg=e.id+'/'+id,why=Sim.cost(state,'dispatch',arg);
   if(why){$('err').textContent=why;return}
   inquiry=null;return changed('dispatch',arg,()=>show('drought'))
  }
 }

 function learning(params){
  if(typeof LearningCases==='undefined')return note('该版本未加载工艺学习。');
  const s=state,local=level.city?.locate(cam.x,cam.z),region=local?.region||0,record=Chronicle.current(s,true);
  const kinds={water:'水利',paper:'造纸',salt:'盐场',ice:'储冰',energy:'能量',logic:'机关',mystery:'断案',society:'社会',mind:'心理',ethics:'哲学',language:'语文',classics:'古文',classical:'文言',biology:'生物',medicine:'医学',geography:'地理',astronomy:'天文',history:'历史',economy:'经济'};
  const context=record?record.id+'/'+record.kind+'/'+record.title:'daily';
  const kind=Object.hasOwn(kinds,params.id)?params.id:LearningCases.choose(s,context);
  caseNow=LearningCases.create(s,kind,region,context);caseSolved=false;
  if(!caseNow)return note('此时没有可用的学习问题。');
  return (record?.id===DroughtInquiry.eventId?desc('贞观旱情 · 调查','查短札、仓单与地理线索，然后由你决定。',link('world:drought','进入调查 ›')):'')+'<div class="wpFact"><span>剧情启发 · '+esc(record?.title||'街坊日常')+'</span><h3>'+esc(caseNow.title)+'</h3>'+
   '<p>'+esc(caseNow.prompt)+'</p>'+note('虚构练习数值，不代表史书记载或实际库存。答对后可以选择对应的世界行动。')+'</div>'+
   '<details class="wpSource"><summary>其他学科与工艺</summary><div class="row wrap">'+Object.entries(kinds).map(([id,t])=>chip('learningKind:'+id,t,id===kind)).join('')+'</div></details>'+
   '<div class="block">'+(caseNow.options?'<div class="wpLearningChoices">'+caseNow.options.map((v,i)=>btn('learningChoice:'+i,esc(v),'outline')).join('')+'</div>':'<label>你的答案<input id="learnAnswer" type="number" inputmode="numeric" min="0" step="1" placeholder="输入数字"></label><div class="row wrap">'+cta('learningCheck','检查答案')+'</div>')+'<div id="learnFeedback" aria-live="polite"></div></div>'+
   note('随剧情产生的问题也可以选择不做，练习本身不增加金钱、功业或人物影响。选择行动仍会扣除对应世界资源和时间。');
 }
 function checkLearning(choice){
  if(!caseNow||memoryTab!=='learning'||caseNow.day!==state.day)return;
  const grade=LearningCases.grade(caseNow,choice??$('learnAnswer')?.value);
  caseSolved=grade.correct;const out=$('learnFeedback');
  if(!grade.valid){out.innerHTML=note('请输入有效的整数。');return}
  const action=grade.proposedAction,why=action?Sim.cost(state,action):'';
  out.innerHTML='<b>'+ (grade.reflection?'你的取舍':grade.correct?'回答正确':'再试一试')+'</b>'+note(esc(grade.explanation||''))+
   (grade.correct&&action?'<div class="row">'+cta('learningApply:'+action,'实际行动 · '+Sim.actions[action].name,!!why)+(why?note(esc(why)):'')+'</div>':'');
 }
 function applyLearning(action){
  if(!caseSolved||!caseNow||memoryTab!=='learning'||caseNow.day!==state.day||caseNow.action!==action)return;
  if(Sim.cost(state,action))return;
  caseSolved=false;caseNow=null;apply(action);
 }

 function courtBanner(s,w){
  const result=s.chronicle?.court?.result;
  return '<section class="wpCall"><div><small>武德九年 · 玄武门</small><h3>'+
   esc(s.day<w.end?'离六月还剩 '+(w.end-s.day)+' 天':result?.title||'六月的宫门')+'</h3>'+
   note(esc(s.day<w.end?'查簿、联署、递信。你只来得及押一次。':result?.result||'没有足以改变赴约的证据。'))+
   '</div>'+cta('world:court',s.day<w.end?'入局':'查结局')+'</section>'
 }
 function row(e){
  const r=high(state,e.id),changed=r?.changed||state.chronicle?.branches.some(b=>b.id===e.id);
  return '<button class="wpRow" data-do="worldEvent:'+e.id+'"><span>'+esc(dateY(e.year)+(e.month?' '+e.month+' 月':''))+'</span>'+
    '<strong>'+esc(e.title)+'</strong><small>'+(changed?'已分叉':Chronicle.labels[e.kind]||'史事')+'</small><i>›</i></button>'
 }
 function annals(future){
  const s=state,rows=Chronicle.catalog(s.config),past=rows.filter(e=>e.day<=s.day).reverse();
  const list=future?rows.filter(e=>e.day>s.day):past;
  const sub='<div class="wpSub">'+chip('world:annals','已经发生 · '+past.length,!future)+chip('world:future','先知年表 · '+(rows.length-past.length),future)+'</div>';
  let head=future?note('以下为原史参照，含未来信息。先到事件前 30 天准备，或直接等到事发。只有穿越者看得到。'):
   note('原史写在史料中，改动记录在本局。没有标出月份的条目只把年份或季节当作依据。');
  if(!rows.length)return note('当前百年没有对应史料。可以查看天气和众生，或到试玩路线选择唐初。');
  if(!list.length)return sub+head+block(future?'这条年表已经走完。':'还没有消息传来。')+(future?'':link('world:future','查阅先知年表 ›'));
  return sub+head+'<div class="wpRows">'+list.map(row).join('')+'</div>'
 }
 function compare(e){
  const s=state,w=s.chronicle,eventResult=high(s,e.id);
  const branch=w?.branches.filter(r=>r.id===e.id)||[];
  const head=e.day>s.day?'原史预览':branch.length?'原史对照':'史书记载';
  const sources='<details class="wpSource"><summary>考据与时间口径</summary><p>'+esc(e.source.work)+' · '+esc(e.source.locator)+'</p>'+
   note(esc(e.caution))+'<p>原文纪年　'+esc(e.when)+'</p>'+note('本局挂接点　'+at(s.config,e.day)+'。每月按 30 日映射，未换算为精确公历日。')+'</details>';
  let html='<div class="wpFact"><span>'+head+'　·　'+esc(Chronicle.tier[e.zone])+'</span><h3>'+esc(e.title)+'</h3>'+
   '<p>'+esc(e.summary)+'</p>'+note(esc(e.when)+'　·　'+esc(e.place))+sources+'</div>';
  if(!w)return html+note('旧旅程只保留史料对照。');
  for(const b of branch)html+=block('<b class="wpAccent">'+(b.recovery?'事后恢复 · ':'本局 · ')+esc(b.title)+'</b><p>'+esc(b.result)+'</p>');
  if(eventResult&&eventResult.damage)html+=desc('本局暴露 · 模拟值','未干预减产 '+fmt(eventResult.damage/10)+'%　｜　本局 '+fmt(eventResult.loss/10)+'%　｜　挽回 '+fmt((eventResult.damage-eventResult.loss)/10)+' 个百分点',link('world:people','查居民 ›'));
  if(eventResult&&!e.local)html+=note('消息来自别处。本坊不结算这项直接灾损。');
  if(eventResult&&!eventResult.damage&&!eventResult.changed)html+=note('本局记录了这条史事，没有据此扣减本坊产出。');
  if(eventResult)for(const r of w.responses.filter(x=>x.id===e.id&&!x.mirror))html+=desc('人物应对 · '+r.lead,r.line,person(r.lead));
  return html
 }
 function travel(e){
  const s=state;
  if(e.day<=s.day||!s.chronicle)return '';
  if(normalTimeline())return note('此事在 '+fmt(e.day-s.day)+' 日之后，需按自然时间经历。');
  const n=e.day-s.day;
  const end=max(0,n-30);
  return '<div class="wpAdvance">'+(end?cta('historyJump:prepare:'+e.id,'先到事前 30 日 · 跳过 '+fmt(end)+' 日'):'')+
   link('historyJump:event:'+e.id,'等到事发 · '+fmt(n)+' 日','outline')+'</div>'+note('以上会直接推进日历，期间会消耗口粮、衰老。可在纪事中回到跳转前。')
 }
 function entry(e){
  const s=state,w=s.chronicle;
  const isHistoric=e.day<=s.day;
  let html=compare(e);
  if(w&&e.id===PalaceChronicle.id&&PalaceChronicle.windowFor(s)&&e.day-s.day<=30)html+=chip('world:court','进入玄武门挑战');
  html+=travel(e);
  if(w&&e.id===DroughtInquiry.eventId&&Chronicle.activeCases(s).includes(e))html+=desc('街坊调查','查看虚构线索，核对口粮，再决定要不要呈报。',link('world:drought','开始调查 ›'));
  if(w&&Chronicle.activeCases(s).includes(e))html+=proposal(e);
  else{
   const result=w?.proposals.find(r=>r.id===e.id);
   if(result)html+=reply(result)
  }
  if(e.people?.length)html+='<h3>史料涉及的人物</h3>'+e.people.map(p=>
   '<div class="wpCastRow">'+(Chronicle.profile(s,p.name)?person(p.name):'<b>'+esc(p.name)+'</b>')+
   '<span>'+esc(p.role)+'</span><span>'+esc(p.relation)+'</span></div>').join('');
  if(isHistoric&&w&&e.code)html+='<div class="wpLinks">'+link('region:'+max(0,e.region),'查受影响地区')+link('world:people','本坊名册')+link('journal','纪事分叉')+'</div>';
  return html
 }
 function reply(r){
  return '<section class="wpReply"><small>本局推演 · 原创答复</small><h3>'+esc(r.lead+'　'+r.outcome)+'</h3><p>“'+esc(r.line)+'”</p>'+
    note('选择「'+esc(r.title)+'」　说服力 '+r.score+' / '+r.bar+'　'+at(state.config,r.day))+person(r.lead)+'</section>'
 }
 function proposal(e){
  const s=state,sc=PalaceChronicle.roleIn(s,e,Chronicle.scene(s.config,e));
  if(!sc)return '';
  const prior=s.chronicle.proposals.find(r=>r.id===e.id);
  if(prior)return reply(prior);
  const end=Chronicle.sceneBounds(s.config,e).end;
  const priorRole=Chronicle.profile(s,sc.lead)?.role;
  const role=s.day<e.day&&priorRole?priorRole:sc.role;
  const motive=s.day<e.day?'你从原史预知即将发生的事。先准备证据，再请当事人提早应对。':sc.motive;
  return '<h3>'+esc(sc.lead)+' · '+esc(role)+'</h3><p>'+esc(motive)+'</p>'+
   note((s.day>=e.day?'事后恢复，不回改已发生的损失。':'')+'本局推演 · '+(end-s.day)+' 日内送达，每事只能进言一次。已有实绩、交情和声望决定答复。')+
   '<div class="wpOptions">'+sc.options.map(opt=>{
    const v=Chronicle.optionInfo(s,e,opt.kind),doit='dispatch:'+e.id+':'+opt.kind;
    const a=Sim.actions[v.prep],cost=Sim.cost(s,v.prep),aloud=Sim.cost(s,'dispatch',e.id+'/'+opt.kind);
    const safe=s.day+a.days+2<=end;
    return '<div><strong>'+esc(v.title)+'</strong><p>'+esc(v.why)+'</p><small>说服力 '+v.score+' / '+v.bar+'　'+
     (v.trial?'已有实绩':'缺少实绩')+'</small><div class="wpChoices">'+btn('prove:'+e.id+':'+v.prep,esc(a.name)+' · '+a.days+' 日','outline',!!cost||!safe)+
     cta(doit,'递信 · 2 日',!!aloud)+'</div>'+note(esc(cost||(!safe?'已来不及再准备。':a.hint)))+'</div>'
   }).join('')+'</div>'+note('递信消耗 2 钱和 1 份口粮。随身 '+fmt(s.coins)+' 钱、'+fmt(s.food)+' 份粮。'+esc(Sim.cost(s,'dispatch',e.id+'/'+sc.options[0].kind)))
 }
 function court(){
  const s=state,w=PalaceChronicle.windowFor(s);
  if(!w)return note('本挑战在唐初关中开局开放。');
  const e=w.e,casework=s.chronicle.court,a=casework?.result;
  const plan=PalaceChronicle.plans(s),order=plan.find(x=>PalaceChronicle.steps[x.kind].lead);
  const ledger=plan.length?'<div class="wpRecord">'+plan.map(p=>'<p><b>'+esc(PalaceChronicle.steps[p.kind].name)+'</b>　'+esc(p.result)+'</p>').join('')+'</div>':'';
  if(s.day>=w.end){
   let result='<section class="wpReply"><small>武德九年六月 · '+(a?'平行历史':'原史节点')+'</small><h3>'+esc(a?.title||'玄武门之变')+'</h3>'+
     '<p>'+esc(a?.result||e.summary)+'</p>'+(a?'<div class="wpHonors">'+badges(s)+'</div>':'')+note('本局权力 '+fmt(s.power)+'　信任 '+fmt(s.trust)+'　随身 '+fmt(s.coins)+' 钱')+'</section>';
   if(a)result+=block('<b>原史对照</b>'+note(esc(e.summary)));
   result+='<div class="wpLinks">'+['李建成','李世民','李元吉'].map(n=>link('bio:'+n,n+' · '+(Chronicle.profile(s,n)?.died?'已故':'在世'))).join('')+'</div>';
   for(const story of a?.after||[])result+=desc(story.title,story.result,marker(story.id));
   const next=['tang-626-wei','tang-628-drought'].map(event).find(f=>f&&f.day>s.day);
   const redo=ops.findIndex(r=>r[0]==='palace'||r[2]>=w.start);
   if(next&&!normalTimeline())result+=cta('historyJump:event:'+next.id,'看后续 · '+next.title+'　+'+(next.day-s.day)+' 日');
   if(redo>=0)result+='<div class="wpSub">'+chip('rethink:'+redo,'回到递信前另选')+chip('journal','查看完整纪事')+'</div>';
   return result+ledger
  }
  if(s.day<w.start)return compare(e)+travel(e);
  const before=order?'密信已经送达':'你比长安早知道一个月';
  const choices=(type)=>Object.entries(PalaceChronicle.steps).filter(([,a])=>!!a.lead===type).map(([k,a])=>{
   const done=PalaceChronicle.has(s,k),why=PalaceChronicle.cost(s,k),assess=PalaceChronicle.readiness(s,k);
   return '<button class="wpPlan'+(done?' isDone':'')+'" data-do="palace:'+k+'" '+(why?'disabled':'')+'>'+
    '<strong>'+(done?'✓ ':'')+esc(a.name)+'</strong><small>'+a.days+' 日 · '+a.coins+' 钱 · '+a.food+' 粮</small>'+
    '<p>'+esc(why&&!done?why:a.desc)+'</p>'+(assess?'<span>把握 '+assess.points+' / '+assess.need+'　'+(assess.points>=assess.need?'有望说服':'证据不足')+'</span>':'')+'</button>'
  }).join('');
  const msg=order?(order.accepted?'收信人决定改变原计划。':'收信人未被说服。'): '当月只有一次递信机会。先备证，再选一人。你也可以不出手，亲眼看原史如何发生。';
  return '<div class="wpCase"><small>武德九年五月 · 长安</small><h3>'+before+'</h3><p>'+msg+'</p>'+
   '<div class="wpHonors"><span>余 '+(w.end-s.day)+' 天</span><span>'+fmt(s.food)+' 粮</span><span>'+fmt(s.coins)+' 钱</span><span>信任 '+s.trust+'</span></div></div>'+
   (order?ledger:'<h3>先把话说得有人信</h3><div class="wpOptions">'+choices(false)+'</div><h3>把信交给谁</h3><div class="wpOptions">'+choices(true)+'</div>'+ledger)+
   '<div class="wpSub">'+(normalTimeline()?note('按自然时间等待六月。'):cta('historyJump:event:'+e.id,order?'等到六月，揭晓结局':'不递信，等到六月'))+
   (level.city?link(normalTimeline()?'city:mark:xuanwu':'city:go:xuanwu',normalTimeline()?'标记玄武门 ›':'亲赴玄武门 ›'):'')+'</div>'+note('把握达到右侧门槛，对方才会改变安排。递信与答复为平行历史推演。')
 }

 function lives(){
  const s=state,people=new Set(),profiles=[];
  for(const m of s.chronicle?.minds||[])people.add(m.name);
  for(const e of Chronicle.catalog(s.config).slice().reverse())if(e.day<=s.day)for(const q of e.people)people.add(q.name);
  for(const p of ChronicleLives)if(p.era===s.config.era)people.add(p.name);
  for(const name of people){
   const p=Chronicle.profile(s,name);
   if(p)profiles.push(p)
  }
  profiles.sort((a,b)=>Number(!!b.mind)-Number(!!a.mind)||Number(!!b.traits)-Number(!!a.traits)||Number(a.died)-Number(b.died));
  if(!profiles.length)return note('这段时间还没有登场的史中人物。可在史事中查看先知年表。')+chip('world:future','查看先知年表');
  return note('只显示走到今天能见到的生平。朱色印记表示受到干预，人物会记住来信与决策。')+
   '<div class="wpPeople">'+profiles.map(p=>'<button data-do="bio:'+esc(p.name)+'"><i class="'+(p.mind?'active':'')+'">'+esc(p.name[0])+'</i><span><strong>'+esc(p.name)+
    '</strong><small>'+esc(p.role)+'</small></span><em>'+(p.mind?'变':p.traits?'传':'录')+'</em></button>').join('')+'</div>'
 }
 function biography(name){
  const s=state,p=Chronicle.profile(s,name);
  if(!p)return lives();
  const royal=s.chronicle?.court?.result,branch=PalaceChronicle.roleAt(s,name);
  const position=branch?'本局 · ':p.died?'讣闻 · ':'见载身份 · ';
  const active=Chronicle.activeCases(s).filter(e=>Chronicle.scene(s.config,e)?.lead===name);
  const lines=p.originalPast.slice().reverse().map(q=>{
   const divergent=branch&&Chronicle.lifeDay(s.config,q)>=royal.day;
   return '<div class="wpLife'+(divergent?' sourceOnly':'')+'"><div><small>'+(divergent?'原史对照 · ':'')+dateY(q.year)+(q.month?' '+q.month+' 月':'')+
    '</small><b>'+esc(q.role)+'</b></div><div><b>'+esc(q.place)+'</b><p>'+esc(q.text)+'</p>'+note(esc(q.source.work)+' · '+esc(q.source.locator))+'</div></div>'
  }).join('');
  const t=p.traits;
  return '<div class="wpLine"><div class="wpBigSeal">'+esc(name[0])+'</div><div><h3>'+esc(name)+'</h3><p>'+position+esc(p.role)+'</p>'+
   note(esc(p.birth&&Chronicle.days(s.config,p.birth)<=s.day?'生于 '+dateY(p.birth):'首次记载后入册')+(p.death?'　卒于 '+dateY(p.death):''))+'</div></div>'+
   (t?'<section class="wpLocal"><p>'+esc(p.biography)+'</p><div class="wpMeters">'+bar('谨慎',t.caution)+bar('恤民',t.compassion)+bar('抱负',t.ambition)+bar('纳谏',t.openness)+
    '</div>'+note('性格数值是游戏设定。'+(p.mind?'此人对你的信任变化 '+(p.mind.trust>0?'+':'')+p.mind.trust+'。':'尚未受到你的干预。'))+'</section>':'')+
   active.map(r=>desc('可以进言',r.title,marker(r.id,'查看机会'))).join('')+
   (p.mind?'<h3>本局的决定</h3>'+p.mind.log.slice().reverse().map(r=>'<div class="wpLife"><small>'+at(s.config,r.day)+'</small><p>'+esc(r.line)+'</p></div>').join(''):'')+
   (lines?'<h3>史载生平</h3>'+lines:'')+(p.scenes.length?'<h3>相关史事</h3>'+p.scenes.slice().reverse().map(row).join(''):'')
 }
 function atlas(params){
  const a=society.info();
  if(a.error)return note('名册推演失败，请从存档恢复。');
  if(!a.ready){
   const token=ledgerToken,origin=society;
   society.watch(info=>{
    if(token!==ledgerToken||society!==origin||modal!=='world'||memoryTab!=='people'){origin.watch(null);return}
    if(info.ready||info.error){origin.watch(null);show('people',params)}
    else if($('wpProgress')){
     $('wpProgress').value=info.progress;
     $('wpPercent').textContent=info.progress+'%'
    }
   });
   return '<div class="wpLoading"><h3>各地户册正在汇集</h3><progress id="wpProgress" max="100" value="'+a.progress+'"></progress> <span id="wpPercent">'+a.progress+
     '%</span>'+note('可以继续行走，名册会在后台推演。')+'</div>'
  }
  return peopleAtlas.view(society,params)
 }
 function concierge(f){
  if(f.worldPerson){
   const data=society.person(f.number);
   if(!data)return;
   return popup('visitor',level.city.locate(cam.x,cam.z).name+'  /  '+data.job,data.name,
    '<blockquote class="spoken">'+esc('我住在'+data.regionName+data.home+'。'+(data.lastDay>=0&&state.day-data.lastDay<12?'前些天赶上了'+(classes[data.lastEvent]||'变故')+'，':'')+'这会儿正要'+data.activity+'。')+'</blockquote>'+
    block('<b>人号 '+fmt(data.id+1)+'</b>'+note('现年 '+data.age+' 岁　·　第 '+(data.generation+1)+' 代　·　健康 '+fmt(data.health)))+
    note('城里遇到的过客会在众生名册中保留同一编号。'),btn('close','道别')+cta('person:'+f.number,'查看住户'))
  }
  if(f.type==='capital'){
   const where=f.where||level.city.locate(cam.x,cam.z)?.id||'axis';
   const w=PalaceChronicle.windowFor(state),inTime=w&&state.day>=w.start&&state.day<=w.end+60;
   popup('cityGate','长安  /  '+calendarStamp(state,hour),f.name,
    block('<b>'+esc(f.lock||'此处可以通行')+'</b>'+note('本局坊门于 05∶30 开、20∶00 闭。皇城与宫城另验身份。'))+
    (inTime&&where==='xuanwu'?courtBanner(state,w):'')+
    (f.lock?'<div class="wpSub">'+(normalTimeline()?note('等待坊门自然开放。'):chip('hour:6','等到清晨'))+chip('world:overview','寻找机遇')+'</div>':''),
    btn('close','继续行走')+cta('city:pick:'+where,'看城坊图'))
  }
 }
 function cityTravel(k,id){
  const city=level?.city;if(!city)return;
  if(k==='find'){
   const q=cityAtlas.find(city,$('citySearch')?.value||'');
   if(!q){$('err').textContent='没有唯一结果，请多写一个字或换用全名。';$('citySearch')?.focus();return}
   id=q;k='pick'
  }
  const p=city.get(id);
  if(k==='pick'){
   const viewport=$('content').querySelector?.('.caViewport'),y=$('content').scrollTop;
   const scroll=viewport?[viewport.scrollLeft,viewport.scrollTop]:null;
   const zoom=$('cityZoom')?.checked;
   selectedCity=p?.id||'axis';show('city',{id:selectedCity});
   if(viewport&&scroll){
    const next=$('content').querySelector?.('.caViewport');
    if($('cityZoom'))$('cityZoom').checked=!!zoom;
    if(next){next.scrollLeft=scroll[0];next.scrollTop=scroll[1]}
    $('content').scrollTop=y;
    if(innerWidth<650)$('content').querySelector?.('.caDetail')?.scrollIntoView?.({block:'nearest'})
   }
   return
  }
  if(!p)return;
  if(k==='mark'){
   nav={x:p.x,z:p.z,name:p.name};closePanel();refreshNearby();toast('已标记 · '+p.name);return
  }
  if(k!=='go')return;
  if(normalTimeline()){nav={x:p.x,z:p.z,name:p.name};closePanel();refreshNearby();toast('已标记 · '+p.name);return}
  const why=city.denied(id,hour);
  if(why){$('err').textContent=why;return}
  const snapshot=level;
  return withScenes(level.needs(p.x,p.z),p.name,()=>{
   if(level!==snapshot)return;
   if(!city.free(p.x,p.z,hour)||level.traffic.blocked(p.x,p.z)){$('err').textContent='落点被占用，稍后再来。';return}
   if(level.residents.stats().guide)level.residents.stopGuide();
   cam={...startPos(),x:p.x,z:p.z,yaw:p.yaw,pitch:p.pitch};
   glance=false;zoom=inspect=0;viewButtons();nav=null;focus=null;selectedCity=id;
   syncPursuit();socialView.reset();closePanel();save('auto');refreshNearby();drawFrame(0);
   toast('抵达 · '+p.name+'　按 I 查阅天下，M 看城坊图')
  })
 }
 function show(tab='overview',params={}){
  if(!state||!level||!society)return;
  if(tab==='city'&&!level.city)tab='geo';
  ledgerToken++;society.watch(null);memoryTab=tab;
  if(tab==='people')society.sync();
  const s=state,entryId=params.id;
  const tag=({future:'annals',bio:'lives',event:'annals',court:'annals',contact:'contacts',drought:'learning'})[tab]||tab;
  const item=tab==='event'?event(entryId):null;
  const content=tab==='city'?cityAtlas.view(s,level.city,cam,hour,entryId||selectedCity,normalTimeline()):
   tab==='drought'?drought():tab==='learning'?learning(params):tab==='contact'?individualContact(entryId):tab==='contacts'?contacts(params):tab==='context'?context():tab==='geo'?eraAtlas.view(s,params.index||0):tab==='people'?atlas(params):tab==='court'?court():
   tab==='lives'?lives():tab==='bio'?biography(params.name):tab==='future'?annals(true):
   tab==='annals'?annals(false):item?entry(item):overview();
  const title=tab==='city'?'长安城坊图':tab==='overview'?'天下风物':tab==='context'?'此时此地':tab==='contacts'?'接触人口':tab==='contact'?'居民档案':tab==='drought'?'旱情调查':tab==='learning'?'工艺与解题':tab==='geo'?'关中山河':tab==='court'?'玄武门前一月':
   tab==='event'?'史事与抉择':tab==='lives'?'一代人物':tab==='bio'?String(params.name||'人物'):
   tab==='people'?'众生名册':tab==='future'?'先知年表':'百年史事';
  const nav=tab==='event'?btn(item?.day>s.day?'world:future':'world:annals','回到年表'):
   tab==='bio'?btn('world:lives','人物名录'):tab==='city'?btn('localMap','街坊小图'):
   tab==='people'?btn('region:0','回到本坊'):btn('time','推演时间');
  popup('world',territory(s)+'  /  '+calendarStamp(s,hour),title,
   '<div class="wp">'+tabs(tag)+content+'</div>',nav+btn('close','继续行旅','primary'),true);
  const rail=$('content').querySelector?.('.wpTabs'),active=rail?.querySelector?.('[aria-pressed=true]');
  if(active&&rail.scrollWidth>rail.clientWidth)rail.scrollLeft=Math.max(0,active.offsetLeft-rail.offsetLeft-(rail.clientWidth-active.offsetWidth)/2);
 }
 function changed(action,arg,then){
  const why=Sim.cost(state,action,arg);
  if(why){$('err').textContent=why;return}
  const old=ops.length;apply(action,arg);
  if(ops.length>old&&!state.dead&&!modal&&!(normalTimeline()&&state.liveAction))then()
 }
 function command(k,id,arg){
  if(!state||!society)return;
  if(k==='world'){
   if(id==='people'&&level.city){
    const where=level.city.locate(cam.x,cam.z);
    return show('people',{region:where?.region??0})
   }
   return show(id||'overview')
  }
  if(k==='personKey'&&modal==='world'&&memoryTab==='people')return peopleAtlas.command(id,arg);
  if(k.startsWith('drought'))return droughtCommand(k,id);
  if(k==='learningKind')return show('learning',{id});
  if(k==='learningCheck')return checkLearning();
  if(k==='learningChoice')return checkLearning(id);
  if(k==='learningApply')return applyLearning(id);
  if(k==='contact')return show('contact',{id});
  if(k==='contactPage')return show('contacts',{index:+id});
  if(k==='atlas')return show('geo',{index:+id});
  if(k==='bio')return show('bio',{name:id});
  if(k==='worldEvent')return show('event',{id});
  if(k==='region')return show('people',{region:+id});
  if(k==='person')return show('people',{id:+id});
  if(k==='city')return cityTravel(id,arg);
  if(k==='localMap')return mapPanel();
  if(k==='deliver')return changed('deliver',id+'/'+arg,()=>show('people',{id:+arg}));
  if(k==='palace')return changed('palace',id,()=>show('court'));
  if(k==='rethink'){
   const v=+id;if(!Number.isInteger(v)||v<0||v>=ops.length)return;
   fork(v);if(!busy&&state)show('court');return
  }
  const e=event(k==='historyJump'?arg:id);
  if(!e||!safelyActive())return;
  if(k==='prove'){
   const sc=Chronicle.scene(state.config,e);
   if(Chronicle.activeCases(state).includes(e)&&sc?.options.some(o=>Chronicle.supported[o.kind]===arg))
    return changed(arg,'',()=>show('event',{id}))
  }
  if(k==='dispatch')return changed('dispatch',id+'/'+arg,()=>show('event',{id}));
  if(k==='historyJump'){
   if(normalTimeline()){toast('正常游戏不支持跳过历史时间。');return}
   const n=e.day-state.day-(id==='prepare'?30:0);if(n<=0)return;
   speed=0;apply('wait',n);
   if(!modal&&state.day<Sim.END){
    const context=PalaceChronicle.windowFor(state);
    const focus=context&&(e.id===PalaceChronicle.id||state.chronicle.court?.result&&
      ['tang-626-wei','tang-628-drought'].includes(e.id)&&id!=='prepare');
    show(focus?'court':'event',{id:e.id})
   }
  }
 }
 function safelyActive(){return live()&&state.day<Sim.END}
 function reset(){memoryTab=selectedCity='';caseNow=null;caseSolved=false;inquiry=null;ledgerToken++}
 return {show,command,reset,concierge}
})();
