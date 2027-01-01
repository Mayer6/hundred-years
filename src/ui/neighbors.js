'use strict';
// Small first-person interaction layer. The residents own perception and
// memory. Economic actions still pass through Sim and the normal history.
const socialView=(()=>{
 let cooldown=0,subtitleUntil=-1,lastCheck=-5,tracked=null,conversationReply='',lastPouch='inactive';
 const tracking=()=>tracked&&level.folks.find(f=>f.id===tracked);
 const status=()=>level.residents.stats();
 const byId=id=>level.folks.find(f=>f.id===id);
 const relation=f=>level.residents.describe(f);
 const nearby=()=>level.folks.filter(f=>dist(cam,f)<3.8&&level.canSee(cam,f))
   .sort((a,b)=>dist(cam,a)-dist(cam,b));
 const getPartner=()=>conversation||((focus?.kind&&dist(cam,focus)<3.8&&level.canSee(cam,focus))?focus:nearby()[0]);
 const reset=()=>{
  chaseView.reset();guideView.reset();cooldown=0;subtitleUntil=-1;lastCheck=-5;tracked=null;conversationReply='';
  lastPouch='inactive';$('errand').hidden=true;$('bark').hidden=true;$('pulse').hidden=true;$('crowdBox').hidden=false
 };
 function announce(f,line,duration=0,kind='street',priority=1){
  if(!line)return;
  if(f)residentSpeech(f,line,kind,priority);
  $('bark').innerHTML=(f?'<b>'+esc(f.name)+'</b>　':'')+esc(line);
  $('bark').hidden=false;subtitleUntil=elapsed+(duration||clamp(.16*line.length+1.5,3,5.6))
 }
 function track(f){
  tracked=f?.id||null;
  nav=f?{x:f.x,z:f.z,name:f.name,person:true}:null;
  if(f)toast('跟随罗盘寻找 '+f.name+' · '+f.kind)
 }
 function reaction(){
  if(modal||hiddenUI||!state)return;
  if(tracked){
   const f=tracking();
   if(!nav?.person||!f)tracked=null;
   else{nav.x=f.x;nav.z=f.z}
  }
  if(elapsed>=subtitleUntil)$('bark').hidden=true;
  if(state.dead||state.day>=Sim.END){guideView.reset();$('errand').hidden=true;$('bark').hidden=true;$('pulse').hidden=true;$('crowdBox').hidden=true;return}
  if(elapsed-lastCheck<.21)return;
  lastCheck=elapsed;
  const ai=level.residents,a=status();
  guideView.reflect(a);
  const warning=['','听见动静','街头骚动','卫士戒备'][a.alert];
  const hints=[],inquiry=a.investigation;
  const feedback={chase:'卫士追赶中',search:'搜查最后目击处',question:'卫士近前问话'};
  if(a.alert){
   hints.push('<span class="stars" aria-label="警觉 '+a.alert+' 级">'+'◆'.repeat(a.alert)+'◇'.repeat(3-a.alert)+'</span> '+(inquiry?feedback[inquiry.phase]:warning));
   hints.push(a.witnessesNow+' 人知情'+(a.responding?' · '+a.responding+' 名卫士响应':''));
  }else if(a.followers)hints.push('有 '+a.followers+' 位街坊同行');
  $('pulse').hidden=!hints.length;
  $('pulse').classList.toggle('hot',!!a.alert);
  if(inquiry?.canExplain)hints.push('<span class="answerGuard">当面解释 <kbd>X</kbd></span>');
  const content=hints.join('<br>');
  if($('pulse').innerHTML!==content)$('pulse').innerHTML=content;
  $('pulse').dataset.do=inquiry?.canExplain?'signal:explain':'neighbors';
  $('pulse').title=inquiry?.canExplain?'向卫士说明情况':'查看街坊动向';
  const chasing=level.pursuit.status().phase==='running';
  const pouch=level.lost.status();
  if(pouch.phase!==lastPouch){
   lastPouch=pouch.phase;
   if(pouch.phase==='lost'&&dist(cam,pouch)<13&&!a.alert)
    announce(byId(pouch.owner),'我那只红布货囊呢？明明搁在摊前的。')
  }
  const active=pouch.phase==='lost'&&dist(cam,pouch)<15||pouch.phase==='carried';
  $('errand').hidden=!active||a.alert>0||chasing;
  if(active&&a.guide)$('errand').hidden=true;
  if(active){
   const pos=pouch.marker;
   const text=pouch.phase==='lost'?'东街遗物':level.lost.canReturn(cam)?'当面归还':'寻找失主';
   $('errand').innerHTML='<span class="knot">◇</span> '+text+'　'+Math.max(1,Math.round(dist(cam,pos)))+' 米';
   if(nav?.property){nav.x=pos.x;nav.z=pos.z}
  }
  const coach=level.traffic.poll();
  if(coach&&!a.alert&&$('bark').hidden&&dist(cam,coach)<16)announce(coach,coach.text);
  const voice=ai.poll();
  if(voice&&($('bark').hidden||['guard','panic','bump','guide'].includes(voice.type))){
   const f=byId(voice.id);if(f&&dist(cam,f)<20)announce(f,voice.text,voice.type==='chat'?2.04:0,voice.type,['guard','panic','bump'].includes(voice.type)?3:1)
  }
 }
 function summary(f){
  const a=relation(f),age=f.traits.age;
  const attitude=a.attitude>0?'+'+a.attitude:String(a.attitude);
  return '<div class="personMeta"><span>'+age+' 岁'+(f.generation?' · 第 '+(f.generation+1)+' 代':'')+'</span><span>'+esc(a.activity)+(a.partner?' · '+esc(a.partner):'')+'</span><span>'+esc(a.mood)+'</span><span>好感 '+attitude+'</span></div>'+
    '<p class="memory">'+esc(a.memory)+(a.following?'　·　正在同行':'')+'</p>'
 }
 function memories(f){
  const list=level.recollections.describe(f);
  if(!list.length||!(state.abilities.includes('通言')||state.skill>=12))return '';
  const label={direct:'亲历',witness:'见闻',heard:'听说'};
  return '<details class="memories"><summary>过往见闻 · '+list.length+
   (list.some(e=>e.hops)?'　有街坊传话':'')+'</summary>'+
   list.map(e=>'<div class="recollection '+e.type+'"><span>'+label[e.type]+'</span><div><b>'+esc(e.label)+
    '</b> <small>'+esc(e.time)+'</small>'+note(esc(e.line))+'</div></div>').join('')+'</details>'
 }
 function controls(f,compact=false){
  const a=relation(f);
  const inquiry=f.job===3?status().investigation:null;
  if(a.guiding)return '<div class="contacts">'+btn('lead:options','查看路线')+btn('lead:end','结束带路')+'</div>';
  const list=[['greet','作揖'],['ask','问路'],['help','求助'],['follow',a.following?'结束同行':'邀同行'],['apologize','赔礼']];
  if(f.job===6)list.splice(3,1);
  if(inquiry?.guard===f.id&&inquiry.canExplain)list[2]=['explain','解释'];
  if(socialView.occupied(f)){
   const explain=inquiry?.guard===f.id&&inquiry.canExplain?btn('signal:explain:'+f.id,'当面解释 <kbd>X</kbd>','primary'):'';
   return '<div class="contacts">'+explain+btn('signal:apologize:'+f.id,'赔礼')+'</div>'
  }
  return '<div class="contacts">'+list.map(([id,label])=>chip('signal:'+id+':'+f.id,label,id==='follow'&&a.following)).join('')+'</div>'+
    (compact?'':note('交谈可以增进私交。好感达到 5 可邀请同行，卫士需要 18。'))
 }
 function pouchPanel(){
  const p=level.lost.status();
  if(!p.marker||state.dead||state.day>=Sim.END)return;
  const carried=p.phase==='carried',near=level.lost.near(cam),can=level.lost.canReturn(cam);
  let labels=carried?(
    note('拾取时有 '+p.witnesses+' 位街坊看见。'+(p.late?'有人注意到你带着失物离开了。':'')+'交还后，失主和看见这件事的人会记住你。')
   ):note(near?esc(level.lost.act('inspect',cam)):'一只系着金色绳结的红布货囊落在东街摊前。靠近它即可查看。');
  const option=carried?(can?btn('pouch:return','当面归还','primary'):btn('pouch:find','寻找失主','primary')):
   near?btn('pouch:take','拾起货囊','primary'):btn('pouch:find','标记位置','primary');
  popup('pouch','街坊逸事  /  '+region(),carried?'物归原主':'东街遗物',
    '<div class="pouchScene"><span>囊</span><div><b>'+esc(p.notice)+'</b>'+labels+'</div></div>'+
    note('距离'+(carried?'失主':'货囊')+'约 '+Math.max(1,Math.round(dist(cam,p.marker)))+' 米。可以直接呼唤失主，街坊也可能帮你传话。'),
    btn('close','稍后再说')+btn('pouch:call','呼唤失主')+option)
 }
 function pouchAct(action){
  const p=level.lost.status();
  if(action==='inspect'){pouchPanel();return}
  if(!p.marker||state.dead||state.day>=Sim.END)return;
  if(action==='find'){
   tracked=null;nav={...p.marker,property:true};closePanel();
   toast('跟随罗盘 · '+p.marker.name);return
  }
  const owner=byId(p.owner),reply=level.lost.act(action,cam,owner);
  if(modal)closePanel();
  const after=level.lost.status();
  if(!level.residents.stats().guide)guideView.reset();
  if(action==='take'&&after.phase==='carried'){
   tracked=null;nav={...after.marker,property:true};
   handAction('give')
  }
  if(action==='return'&&after.phase==='returned'){
   nav=null;tracked=null;handAction('give');lastPouch=after.phase
  }
  if(action==='call')handAction('greet');
  $('toast').hidden=true;announce(null,reply);lastCheck=-5;save('auto');hud()
 }
 function occupied(f){
  if(!f?.kind)return false;
  return !!(f.pursuit||relation(f).alert||
   ['guard','flee','respond','fear','escape','pursue','investigate','searchGuard','question','recover'].includes(f.intent))
 }
 function proposal(f){
  if(occupied(f)||relation(f).guiding)return '';
  if(level.lost.canReturn(cam,f))return btn('pouch:return','<b>归还货囊</b><span>交还给 '+esc(f.name)+' · 即时</span>','offer');

  const offer=relation(f).offer;
  if(!offer)return '';
  const why=Sim.cost(state,offer.id,partner(offer.id,f));
  const work=Sim.actions[offer.id];
  return btn('favor:'+f.id+':'+offer.id,
   '<b>'+esc(offer.label)+'</b><span>'+esc(why||work.hint)+' · '+work.days+' 日</span>','offer',!!why)
 }
 function answer(f,ordinary){
  const a=relation(f),p=level.lost.status(),v=level.pursuit.status();
  const returned=p.phase==='returned'&&f.id===p.owner&&p.day>=(f.joinedDay||0);
  const aided=v.phase==='caught'&&f.id===v.owner&&v.day>=(f.joinedDay||0);
  const story=level.recollections.describe(f).find(e=>e.hops>0);
  const heard=story&&!returned&&!aided&&!a.alert&&(state.abilities.includes('通言')||state.skill>=12)?story.line:'';
  const line=conversationReply||a.line||heard||(
    returned?'是你呀！那回你把货囊还给我，我一直记在心上。':
    aided?'多亏你照应，先前那匹布才没丢。今天想看些什么？':
    a.memory==='记得你归还了自己的货囊'?'原来是恩人。那日多亏你找回货囊，今日有什么用得着我的地方？':
    a.alert&&f.job===3?'这里有些动静，先停下说清楚。':
    a.alert?'街上怎么回事？你也当心些。':
    a.attitude< -5?(a.memory==='被你撞了一下'?'你上回撞了人，眼下还想说什么？':'上回街上那场风波，我还记着。'):ordinary);
  conversationReply='';
  return '<blockquote class="spoken" aria-live="polite">'+esc(line)+'</blockquote>'
 }
 function useOffer(who,id){
  const f=byId(who);
  if(!f||occupied(f)||dist(cam,f)>4.6||!level.canSee(cam,f))return;
  const a=relation(f);if(a.offer?.id!==id)return;
  const arg=partner(id,f),why=Sim.cost(state,id,arg);
  if(why){toast(why);return}
  apply(id,arg,false,hour,f)
 }
 function signal(kind,who=''){
  if(!state||state.day>=Sim.END||state.dead)return;
  if(kind==='shout'&&level.pursuit.status().phase==='running'){chaseView.act('call');return}
  if(kind==='explain'){
   const inquiry=status().investigation;
   if(!inquiry){toast('眼下没有卫士要向你问话。');return}
   who=inquiry.guard;
   if(!inquiry.canExplain){toast('等卫士走近，面对他说明情况。');return}
  }
  const f=kind==='shout'?null:who?byId(who):getPartner();
  if(!f&&!['help','shout','greet'].includes(kind)){toast('靠近一位街坊再试。');return}
  if(kind==='shout'&&elapsed<cooldown){toast('稍等片刻再喊。');return}
  const text=level.residents.signal(kind,cam,f);
  if(!text)return;
  if(kind==='shout')cooldown=elapsed+1.32;
  if(['greet','apologize','explain'].includes(kind))handAction('greet');
  if(kind==='ask'&&f){
   const point=relation(f).destination;
   if(point&&f.intent==='point'){tracked=null;nav={x:point.x,z:point.z,name:point.name}}
  }
  const stay=kind==='help'&&f&&dist(cam,f)<3.6&&level.canSee(cam,f)&&relation(f).offer;
  if(stay){
   conversationReply=text;actions(true,f);
  }else{
   if(modal)closePanel();
   $('toast').hidden=true;
   announce(f,text,0,'reaction',2);
  }
  save('auto');lastCheck=-5;hud()
 }
 function menu(){
  if(state.dead||state.day===Sim.END){scores();return}
  if(level.pursuit.status().phase==='running'){
   chaseView.options();
   return
  }
  const f=getPartner(),a=status(),list=nearby();
  const contacts=level.folks.filter(p=>relation(p).following);
  const known=level.folks.filter(p=>level.residents.relation(p).visits||relation(p).memory!=='初次相识');
  const row=p=>{
   const mem=relation(p),d=dist(cam,p);
   return '<div class="neighborRow"><div><b>'+esc(nearName(p))+'</b> <small>'+Math.round(d)+' 米</small>'+
    note(esc(mem.activity)+' · '+esc(mem.mood)+' · '+esc(mem.memory))+'</div>'+
    (mem.guiding?chip('lead:options','查看路线'):mem.following?chip('signal:follow:'+p.id,'结束同行'):d<3.8&&level.canSee(cam,p)?chip('meet:'+p.id,'交谈'):chip('locate:'+p.id,'寻找'))+'</div>'
  };
  let body='<div class="publicCall">'+btn('signal:shout',icon('sound')+' 高声呼喊 <kbd>R</kbd>','outline')+
   btn('signal:help',icon('people')+' 向人求助','outline')+'</div>'+
   note('喊声会引人回头，接连呼喊或冲撞可能惊动巡街卫士。对当事人或赶来的卫士赔礼可以平息冲突。');
  const pouch=level.lost.status();
  if(a.investigation){
   const v=a.investigation;
   const label=v.phase==='question'?'卫士正在问话':v.phase==='search'?'卫士正在最后目击处搜查':'卫士正在追赶你';
   body+=block('<b>'+label+'</b>'+note('领头的卫士是 '+esc(byId(v.guard)?.name||'巡卫')+'。走到他面前可以解释，也可以继续离开。')+
    btn('signal:explain:'+v.guard,'当面解释 <kbd>X</kbd>','outline',!v.canExplain))
  }
  if(a.guide)body+=guideView.row(a.guide);
  const thinking=list.filter(p=>relation(p).thought&&!relation(p).guiding).slice(0,3);
  if(thinking.length&&(state.abilities.includes('通言')||state.skill>=12)){
   body+='<div class="noticePlans"><b>听街坊说</b>'+thinking.map(p=>
    '<p><strong>'+esc(p.name)+'</strong>　'+esc(relation(p).thought.detail)+'</p>').join('')+'</div>'
  }
  body+=chaseView.menuItem();
  if(pouch.marker)body+=btn('pouch:inspect','<b>东街遗物</b><span>'+esc(pouch.notice)+'</span>','offer');
  else if(pouch.phase==='returned')body+=block('物归原主 · '+esc(pouch.ownerName)+' 已取回货囊。');
  const news=level.folks.reduce((n,p)=>n+Number(level.recollections.describe(p).some(item=>item.hops>0)),0);
  if(news&&(state.abilities.includes('通言')||state.skill>=12)){
   const listeners=list.filter(p=>p.id!==a.guide?.id&&level.recollections.describe(p).some(e=>e.hops>0));
   body+=note('已有 '+news+' 位街坊听说过你的事。交谈时可问「你听谁说的？」');
   if(listeners.length)body+='<div class="row wrap">'+listeners.slice(0,3).map(p=>chip('meet:'+p.id,'听'+esc(p.name)+'说说')).join('')+'</div>'
  }
  if(level.traffic.vehicles.length||a.pairs){
   const line=[];
   if(a.pairs)line.push(a.pairs+' 组街坊正在往来');
   if(level.traffic.vehicles.length)line.push(level.traffic.vehicles.length+' 辆马车在路上');
   body+=note(line.join(' · '))
  }
  if(a.alert)body+=block('<b>现场警觉 '+a.alert+' / 3</b>'+note(a.witnessesNow+' 名居民知情，'+a.responding+' 名卫士正在响应。'));
  if(f){
   body+='<h3>眼前的'+esc(f.kind)+' · '+esc(f.name)+'</h3>'+summary(f)+controls(f)+memories(f)+(a.guide?.id===f.id?'':proposal(f)+btn('meet:'+f.id,'面对面交谈','primary'))
  }
  const waiting=list.filter(p=>p!==f&&!contacts.includes(p));
  if(contacts.length)body+='<h3>同行街坊</h3>'+contacts.map(row).join('');
  if(waiting.length)body+='<h3>周围的人</h3>'+waiting.slice(0,6).map(row).join('');
  const old=known.filter(p=>!list.includes(p)&&!contacts.includes(p)&&p!==f);
  if(old.length)body+='<h3>曾经遇见</h3>'+old.sort((a,b)=>dist(a,cam)-dist(b,cam)).slice(0,16).map(row).join('');
  body+='<details class="det"><summary>此地作息与街坊动向</summary>'+
   note('居民会赶集、上工、避雨、闲谈、休息和巡夜。最近的居民能看见你奔跑，也会听见动静。小地图中青色代表同行者，深蓝代表卫士。')+
   '<div class="row wrap">'+Object.entries(a.tally).map(([k,n])=>{
    const labels={work:'营生',patrol:'巡行',market:'赶集',social:'闲谈',rest:'歇脚',watch:'巡夜',home:'归家',breakfast:'早食',shelter:'避雨',help:'求助',guard:'警戒',flee:'避让',talk:'交谈',follow:'同行',respond:'出勤',assist:'互助',dodge:'让路',witness:'观望',point:'指路',fear:'受惊',search:'寻找失物',retrieve:'认领失物',investigate:'追查',searchGuard:'搜查',question:'盘问',yield:'避让车马',guide:'领路',guideWait:'等候',guidePoint:'指路',escape:'奔逃',pursue:'追赶',recover:'寻回货物'};
    return '<span class="tag">'+(labels[k]||'途中')+' '+n+'</span>'
   }).join('')+'</div></details>';
  popup('neighbors',a.total+' 位居民  /  '+a.moving+' 人在路上','街坊往来',body,btn('map','打开舆图')+btn('close','回到街上','primary'))
 }
 function locate(id){
  const f=byId(id);if(!f)return;
  closePanel();track(f)
 }
 function meet(id){
  const f=byId(id);
  if(!f||dist(cam,f)>3.8||!level.canSee(cam,f)){toast('请走近再交谈。');return}
  actions(true,f)
 }
 return {reset,announce,reaction,menu,memories,occupied,signal,answer,summary,controls,proposal,useOffer,locate,meet,pouchAct,pouchPanel}
})();

// The physical encounter is simulated in characters/pursuit.js. Mark only
// what the player or a witness could actually locate.
const chaseView=(()=>{
 let previous='inactive',cached='',lastHud=-1;
 function reset(){
  previous='inactive';lastHud=-1;cached='';
  $('pursuitBox').hidden=$('runnerPin').hidden=true;
  $('callOut').innerHTML='呼喊<kbd>R</kbd>';
  $('callOut').title='高声呼喊 · R'
 }
 function menuItem(){
  if(state.config.environment==='山林'||state.dead||state.day>=Sim.END)return '';
  const event=level.pursuit,p=event.status();
  if(p.phase==='inactive'){
   const near=event.canStart(cam);
   return btn('chase:open','<b>北市追踪</b><span>'+(near?'摊前有动静，看看发生了什么。':'布摊前的街头逸事 · 距你约 '+Math.round(dist(cam,p.marker))+' 米')+'</span>','offer')
  }
  return btn('chase:open','<b>'+(p.phase==='running'?'北市追踪 ':p.phase==='caught'?'追回布匹':'失去踪迹')+'</b><span>'+esc(p.notice)+'</span>','offer')
 }
 function options(){
  const event=level.pursuit,p=event.status(),running=p.phase==='running';
  if(p.phase==='inactive'){
   const go=event.canStart(cam);
   popup('chase','街坊逸事  /  北市','北市追踪',
    block('<b>布摊前的人群忽然让出一条道。</b>'+note('留意背着绛红布卷的人。可以亲自追赶、报信、跟踪，也可以站在原地看事情如何收场。'))+
    note(go?'开始后街上照常运转，打开面板会暂停追逐。':'先去北市布摊，在早市人多时靠近商贩。周围发生骚动时，等人群平静再来。'),
    btn('close','稍后再说')+btn(go?'chase:start':'chase:find',go?'上前查看':'标记布摊','primary'));return
  }
  const near=event.canIntercept(cam);
  let text=block('<b>'+esc(p.notice)+'</b>'+note('布贩 '+esc(p.ownerName)+'　·　'+p.seen+' 位目击者　·　'+p.guards.length+' 名卫士'));
  let buttons=btn('close',running?'继续追逐':'回到街上','primary');
  if(running){
   text+=note('沿主街追向北门。移动时保持在对方身后 12 米内，持续看着他约 3.5 秒，街坊就会帮忙报信。看丢了就回到最后目击处。');
   text+='<div class="grid chaseGrid">'+
    btn('chase:watch','<b>留在一旁</b>'+note('让事情自然发展。'))+
    btn('chase:track','<b>跟上去</b>'+note('按住 Shift 奔跑，别跟丢了。'))+
    btn('chase:call','<b>请卫士 <kbd>R</kbd></b>'+note('向巡街卫士指明去向。'),'',p.called)+
    btn('chase:intercept','<b>当面拦下 <kbd>E</kbd></b>'+note('面对目标，进入约两米内。'),'',!near)+'</div>'
  }
  popup('chase','街坊逸事  /  北市',running?'北市追踪':p.phase==='caught'?'追回布匹':'失去踪迹',text,buttons)
 }
 function act(kind){
  if(!state||state.dead||state.day>=Sim.END||state.config.environment==='山林')return;
  const event=level.pursuit;
  if(kind==='open'){options();return}
  if(kind==='find'){
   const pos=event.status().marker;
   if(pos){nav={...pos};closePanel();toast('循着罗盘前往北市布摊。到了以后，按 Q 查看北市追踪。')}
   return
  }
  const reply=event.act(kind,cam);
  if(kind==='start')syncPursuit();
  if(modal)closePanel();
  if(['call','intercept'].includes(kind))handAction('greet');
  if(reply){$('toast').hidden=true;socialView.announce(null,reply)}
  previous=event.status().phase==='caught'?'running':previous;
  lastHud=-1;refresh();save('auto');hud()
 }
 function marker(p){
  const pin=$('runnerPin');
  if(!p.visible||!p.marker||modal||glance||hiddenUI||level.pursuit.canIntercept(cam)){
   pin.hidden=true;return
  }
  const person=level.folks.find(f=>f.id===p.runner);
  if(!person){pin.hidden=true;return}
  const x=person.x-cam.x,z=person.z-cam.z,y=1.91*person.tall-cam.y;
  const depth=x*sin(cam.yaw)-z*cos(cam.yaw),forward=depth*cos(cam.pitch)+y*sin(cam.pitch);
  const scale=(1.44+zoom*1.45)*(innerWidth/innerHeight<.86?.78:1);
  const k=innerHeight*.5*scale/max(forward,.08);
  const u=innerWidth*.5+k*(x*cos(cam.yaw)+z*sin(cam.yaw)),v=innerHeight*.5-k*(y*cos(cam.pitch)-depth*sin(cam.pitch));
  pin.hidden=forward<=0||u<22||u>=innerWidth-22||v<80||v>innerHeight-62;
  if(!pin.hidden){pin.style.left=Math.round(u)+'px';pin.style.top=Math.round(v)+'px'}
 }
 function refresh(){
  if(!state||modal||hiddenUI)return;
  const p=level.pursuit.status(),changed=p.phase!==previous;
  const running=p.phase==='running'&&!state.dead&&state.day<Sim.END;
  if(changed){
   if(running){
    $('callOut').innerHTML='报信<kbd>R</kbd>';$('callOut').title='请卫士 · R'
   }else{
    $('callOut').innerHTML='呼喊<kbd>R</kbd>';$('callOut').title='高声呼喊 · R';
    if(previous==='running'){
     $('toast').hidden=true;socialView.announce(null,p.notice,6.1);
     save('auto')
    }
    if(nav?.chase)nav=null
   }
   previous=p.phase
  }
  $('pursuitBox').hidden=!running;
  if(!running){$('runnerPin').hidden=true;return}
  marker(p);
  if(!changed&&elapsed-lastHud<.11)return;
  lastHud=elapsed;
  if(nav?.chase||!nav||changed)nav={...p.marker,chase:true};
  const label=p.called?'卫士追赶中':p.mode==='track'?'跟踪 '+Math.round(p.trail*100)+'%':'请卫士 R';
  const text='<b>北市追踪</b>　'+(p.visible?esc(p.runnerName):'最后目击处')+' · '+Math.round(dist(p.marker,cam))+' 米'+
   '<span>'+label+'　·　'+p.seen+' 人目击</span>';
  if(text!==cached){cached=text;$('pursuitBox').innerHTML=text}
 }
 return {reset,options,menuItem,refresh,act}
})();

// Wayfinding with a resident. The HUD follows the guide as they move, but
// never teleports the player or replaces their heading and movement inputs.
const guideView=(()=>{
 let who=null,phase='',lastText='',lastReason='',label='';
 const labels={walking:'正在带路',waiting:'等你跟上',yield:'正在让车',arrived:'已经抵达'};
 function person(){return who&&level?.folks.find(f=>f.id===who)}
 function reset(){
  who=null;lastText=lastReason=phase=label='';
  $('leadBox').hidden=$('leadPin').hidden=true;
  if(nav?.escort)nav=null
 }
 function row(g){
  return btn('lead:options','<b>'+esc(g.name)+' · '+labels[g.phase]+'</b><span>前往'+
   esc(g.destination.name)+'　·　距带路人 '+Math.round(g.distance)+' 米</span>','offer')
 }
 function start(f,dest){
  const ai=level.residents,msg=ai.guide(f,dest,cam);
  const stats=ai.stats();
  if(!stats.guide||stats.guide.id!==f.id){$('answerAction').innerHTML=note(esc(msg));return}
  closePanel();$('toast').hidden=true;
  Research.npc(state,f,'ask',localWeather(state),hour);
  reflect(stats);socialView.announce(f,msg,4.5,'guide',2);hud()
 }
 function reflect(stats){
  const g=stats.guide;
  if(!g){
   if(who){
    const message=stats.guideEnd;reset();
    if(message&&!stats.alert&&!state.dead)toast(message,3400)
   }
   return
  }
  const start=!who||who!==g.id;
  who=g.id;label=g.name;
  const f=person();if(!f){reset();return}
  if(start&&slowPace)toast('按住 W 跟上 · K 调整步速 · 点击带路提示可查看她的判断',4900);
  if(start||nav?.escort){
   const target=g.phase==='arrived'?g.destination:f;
   nav={x:target.x,z:target.z,name:target.name,escort:true}
  }
  const distance=Math.round(g.distance);
  const text='<span class="guideArrow">◇</span><span><b>'+esc(g.name)+' · '+esc(g.destination.name)+'</b>'+
    '<small>'+esc(g.reason||(labels[g.phase]+'　'+distance+' 米'))+'</small></span>';
  const node=$('leadBox');
  if(text!==lastText){node.innerHTML=text;lastText=text}
  node.hidden=!!(stats.alert||state.dead||state.day>=Sim.END);
  node.classList.toggle('guideStop',g.phase==='waiting'||g.phase==='yield');
  if(g.phase==='arrived'&&phase!=='arrived')toast('已抵达 · '+g.destination.name+'　'+g.name+'正在指路。',3600);
  if(g.phase==='yield'&&g.reason!==lastReason&&g.reason.includes('靠边'))toast(g.reason);
  phase=g.phase;lastReason=g.reason
 }
 function options(){
  const g=level.residents.stats().guide;
  if(!g){reset();if(modal)closePanel();return}
  const notice=g.reason&&g.reason!==labels[g.phase]?g.reason:'沿着青绿色标记跟上。带路人过街时会避让车马，走得太快时会停下来等你。';
  popup('lead','街坊往来  /  '+esc(region()),g.name+' · '+g.destination.name,
    block('<b>'+labels[g.phase]+'</b>'+note(esc(notice)))+
    (g.forecast?note('“'+esc(g.forecast.detail)+'”'):'')+
    (g.forecast?.action==='match'?note('若不停步，约 '+g.forecast.seconds.toFixed(1)+' 秒后会相距 '+
     g.forecast.predicted.toFixed(1)+' 米。放慢后预计相距 '+g.forecast.adjusted.toFixed(1)+' 米。'):'')+
    note('带路人离你约 '+Math.round(g.distance)+' 米，离目的地直线约 '+Math.round(g.remaining)+' 米。打开舆图可以查看位置。')+
    note('可以自由离开、绕道或结束带路。读档、远行、跳过时辰或出现紧急状况时，需重新邀请。'),
    btn('lead:end','结束带路')+btn('lead:pace',slowPace?'恢复步速':'慢走跟随')+btn('map','查看舆图')+btn('lead:resume','继续跟随','primary'))
 }
 function act(key){
  if(!state)return;
  if(key==='options'){options();return}
  if(key==='pace'){if(modal)closePanel();command('pace');return}
  const f=person();
  if(key==='end'){
   const message=level.residents.stopGuide();
   reset();if(modal)closePanel();socialView.announce(f,message,3,'guide',2)
  }else if(key==='resume'){
   if(modal)closePanel();
   if(f)nav={x:f.x,z:f.z,name:f.name,escort:true}
  }
 }
 function mark(){
  const pin=$('leadPin'),f=person();
  if(!f||hiddenUI||modal||glance||state.dead||state.day>=Sim.END||$('leadBox').hidden){
   pin.hidden=true;return
  }
  if(nav?.escort&&phase!=='arrived'){nav.x=f.x;nav.z=f.z}
  const dx=f.x-cam.x,dz=f.z-cam.z,dy=f.tall*1.94-cam.y;
  const z=dx*sin(cam.yaw)-dz*cos(cam.yaw);
  const d=z*cos(cam.pitch)+dy*sin(cam.pitch);
  const k=.5*innerHeight*(1.44+zoom*1.45)*(innerWidth/innerHeight<.86?.78:1)/max(.08,d);
  const x=innerWidth*.5+k*(dx*cos(cam.yaw)+dz*sin(cam.yaw));
  const y=innerHeight*.5-k*(dy*cos(cam.pitch)-z*sin(cam.pitch));
  pin.hidden=d<.18||x<26||x>innerWidth-26||y<82||y>innerHeight-64||!level.canSee(cam,f);
  if(!pin.hidden){
   pin.style.left=Math.round(x)+'px';pin.style.top=Math.round(y)+'px';
   pin.title=label
  }
 }
 return {person,start,row,reset,mark,reflect,options,act}
})();
