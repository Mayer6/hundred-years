'use strict';
// Published numbers are one-based. Slot indices and 000–999 region codes
// stay zero-based in commands, links and the simulation. Never hold onto a
// complete population object when the panel or the game closes.
const peopleAtlas=(()=>{
 const PAGE=8,SIZE=1000,COUNT=1000000;
 const valid=(v,n)=>Number.isInteger(v)&&v>=0&&v<n;
 const areaCode=r=>('00'+r).slice(-3);
 const slot=id=>esc(fmt(id+1));
 const label={
  harvest:'丰收',flood:'水灾',drought:'旱灾',war:'战乱',school:'兴学',
  trade:'商贸往来',relief:'赈济',irrigation:'兴修水利',cold:'寒潮',
  quake:'地震',epidemic:'疫病',tax:'征税',migration:'迁徙'
 };
 const eventName=k=>Object.hasOwn(label,k)?label[k]:Chronicle.labels[k]||'地方变动';
 const elapsed=(now,d)=>!Number.isInteger(d)||d<0||!Number.isInteger(now)||d>now?'此前':
  d===now?'今日':now-d===1?'昨日':esc(fmt(now-d))+' 天前';
 const action=(a,v,body,cls='paLink',off=false,title='')=>
  '<button type="button" class="'+cls+'" data-do="personKey:'+a+':'+v+'"'+
  (title?' aria-label="'+esc(title)+'"':'')+(off?' disabled':'')+'>'+body+'</button>';
 const age=f=>Number.isInteger(f.age)&&f.age>=0?esc(fmt(f.age))+' 岁':'';
 const category=f=>f.historic?'史中人物':f.local?'本地街坊':'乡里居民';
 const trade=f=>esc(f.job||'未记职业');
 let current=null;
 function search(id,r){
  const field=(key,name,value,range,max,which,text)=>
   '<div class="paInput"><label for="'+key+'">'+name+'</label>'+
    '<input type="text" inputmode="numeric" autocomplete="off" enterkeyhint="search" id="'+key+
    '" aria-describedby="populationHint" aria-label="'+name+'，'+range+'" value="'+value+
    '" maxlength="'+max+'" placeholder="'+range+'">'+action(which,'',text,'paFind')+'</div>';
  return '<div class="paSearch">'+field('populationPerson','人号',id+1,'1–1,000,000',12,'find','查人')+
   field('populationRegion','区号',areaCode(r),'000–999',3,'findRegion','查区')+'</div>'+
   '<div id="populationHint" role="alert" aria-live="polite"></div>'
 }
 function locality(s,z,w,day,chosen){
  const r=z.id,weather=s.weather?.(r);
  const sky=weather?.label?esc(weather.label)+
    (Number.isFinite(weather.temperature)?' · '+esc(fmt(Math.round(weather.temperature)))+'°C':'')+
    (typeof weather.wind==='string'&&weather.wind?' · '+esc(weather.wind):''):'';
  const data=[['粮食',z.food],['水利',z.water],['治安',z.security],['健康',z.health],
              ['家计',z.wealth],['教育',z.education],['商贸',z.trade]]
    .filter(([,value])=>Number.isFinite(value)).map(([title,value])=>
      '<span>'+title+' <b>'+esc(fmt(value))+'</b></span>').join('');
  const same=w&&w.lastEvent===z.lastEvent&&w.lastDay===z.lastDay&&
             (!Number.isFinite(w.joinedDay)||w.joinedDay<=z.lastDay);
  let witness='';
  if(z.lastEvent&&w){
   const kind=same?'亲历者':'相关住户';
   const what=same?esc(w.name):'人号 '+slot(w.id);
   witness=chosen===w.id?'<span class="paSource">'+kind+' · '+what+'</span>':
      action('pick',w.id,'查看'+kind+' · '+what+' ›','paWitness')
  }
  const event=z.lastEvent?'<div class="paEvent"><span>'+elapsed(day,z.lastDay)+' · '+
   eventName(z.lastEvent)+'</span>'+witness+'</div>':'';
  return '<section class="paLocal" aria-label="所在地区"><div class="paLocalTop">'+
   '<div class="paTown"><strong>'+esc(z.name)+'</strong><small>'+areaCode(r)+' 区</small>'+
   (sky?'<span>'+sky+'</span>':'')+'</div>'+
   '<div class="paStep">'+action('area',r-1,'‹','paTurn',r===0,'上一区')+
   action('area',0,'本地','paHome',r===0)+action('area',r+1,'›','paTurn',r===999,'下一区')+'</div></div>'+
   (data?'<div class="paIndexes" aria-label="地区指数，满分一百">'+data+'</div>':'')+event+'</section>'
 }
 function profile(f,z,day){
  const ordinary=!f.local&&!f.historic;
  const info=[trade(f),typeof f.female==='boolean'?(f.female?'女':'男'):'',age(f)].filter(Boolean);
  const here=f.regionName||z.name;
  const location=ordinary&&f.home?esc(here)+' · '+esc(f.home):'';
  const generation=Number.isInteger(f.generation)&&f.generation>=0?f.generation+1:null;
  const measure=[['资产',f.assets],['健康',f.health],['教育',f.education],['经历',f.experience]]
    .filter(([,v])=>Number.isFinite(v)).map(([k,v])=>
     '<div><dt>'+k+'</dt><dd>'+esc(fmt(v))+'</dd></div>').join('');
  const story=f.lastEvent?'<div class="paExperience"><b>亲历</b> '+elapsed(day,f.lastDay)+' · '+
    eventName(f.lastEvent)+'</div>':ordinary&&z.lastEvent&&z.witnessId===f.id&&
    Number.isInteger(f.joinedDay)&&f.joinedDay>z.lastDay?
    '<div class="paExperience">这件事发生在上一代人当家时。</div>':'';
  const title=f.name?esc(f.name):'人号 '+slot(f.id);
  const stamp=esc(Array.from(String(f.name||'籍'))[0]);
  return '<section class="paProfile" id="populationProfile" aria-label="个人记录" tabindex="-1">'+
    '<div class="paHead"><span class="paSeal" aria-hidden="true">'+stamp+'</span><div>'+
    '<div class="paOrigin">'+category(f)+' · 人号 '+slot(f.id)+'</div>'+
    '<h3>'+title+'</h3></div></div>'+
    '<div class="paBio">'+info.join(' · ')+'</div>'+
    (location?'<p class="paResidence">'+location+'</p>':'')+
    (f.activity?'<p class="paNow">'+esc(f.activity)+'</p>':'')+
    (measure?'<dl class="paMeasures">'+measure+'</dl>':'')+story+
    (ordinary&&generation?'<div class="paGeneration">第 '+generation+' 代'+
      (generation>1?' · '+elapsed(day,f.joinedDay)+' 接过家业':' · 开局时在册')+'</div>':'')+
    (ordinary&&state.chronicle&&!state.dead&&state.day+2<=Sim.END?'<div class="wpSub">'+
     btn('deliver:relief:'+f.id,'送粮 · 2 粮','chip',state.food<2)+btn('deliver:school:'+f.id,'送书 · 3 钱','chip',state.coins<3)+'</div>'+
     '<small>送到这户人家，路上需 2 天。</small>':'')+
    (typeof Workbench==='undefined'?'':Workbench.actorControl(f))+
    '<div class="paSwitch">'+action('pick',f.id-1,'‹ 上一人','paLink',f.id===0)+
    action('pick',f.id+1,'下一人 ›','paLink',f.id===COUNT-1)+'</div></section>'
 }
 function page(s,r,offset,selected){
  let rows='';
  for(let j=offset;j<Math.min(offset+PAGE,SIZE);j++){
   const id=r*SIZE+j,f=s.person(id);if(!f)continue;
   rows+='<button type="button" class="paRow" data-do="personKey:pick:'+id+'" aria-pressed="'+
    (id===selected)+'"><small>'+slot(id)+'</small><b>'+esc(f.name||category(f))+'</b><span>'+
    trade(f)+'</span><small>'+age(f)+'</small></button>'
  }
  const nav=action('page',offset-PAGE,'‹ 上页','paLink',offset===0)+
    '<span>'+(1+Math.floor(offset/PAGE))+' / '+Math.ceil(SIZE/PAGE)+'</span>'+
    action('page',offset+PAGE,'下页 ›','paLink',offset+PAGE>=SIZE);
  return '<section class="paRoster" aria-label="本区名册"><div class="paRosterTitle">'+
   '<strong>本区名册</strong><span>'+slot(r*SIZE)+' – '+slot(r*SIZE+SIZE-1)+' 号</span></div>'+
   rows+'<div class="paPaging">'+nav+'</div></section>'
 }
 function view(system,options={}){
  const {id,region,offset}=options||{};
  const asked=valid(id,COUNT),r=asked?Math.floor(id/SIZE):valid(region,1000)?region:0;
  const z=system.region(r),stats=system.stats();
  const w=valid(z.witnessId,COUNT)&&Math.floor(z.witnessId/SIZE)===r?system.person(z.witnessId):null;
  const witness=w&&w.lastEvent&&w.lastEvent===z.lastEvent&&w.lastDay===z.lastDay&&
      (!Number.isFinite(w.joinedDay)||w.joinedDay<=z.lastDay);
  const pick=asked?id:valid(offset,SIZE)?r*SIZE+offset:witness?w.id:r*SIZE;
  const begin=Math.floor((pick%SIZE)/PAGE)*PAGE,f=system.person(pick);
  current={id:pick,region:r,offset:begin};
  if(!f)return '<p class="note">当前名册暂不可用。</p>';
  return '<section class="populationAtlas" id="populationAtlas" aria-label="居民名册">'+
    search(pick,r)+locality(system,z,w,stats.day,pick)+
    '<div class="paBody">'+profile(f,z,stats.day)+page(system,r,begin,pick)+'</div>'+
    '<p class="paLegend">假想人口 · '+esc(fmt(stats.total||COUNT))+' 个编号，分属 '+esc(fmt(stats.regions||1000))+
    ' 个区。编号随家庭延续，亲历只记在当事人名下。地区指数为游戏推演值。</p></section>'
 }
 function read(key,lo,hi,message){
  const input=$(key);if(!input)return null;
  const text=String(input.value||'').normalize('NFKC').trim();
  const n=/^(?:[0-9]+|[0-9]{1,3}(?:,[0-9]{3})+)$/.test(text)?Number(text.replaceAll(',','')):NaN;
  if(Number.isSafeInteger(n)&&n>=lo&&n<=hi)return n;
  const error=$('populationHint');if(error)error.textContent=message;
  input.setAttribute?.('aria-invalid','true');input.focus?.({preventScroll:true});input.select?.();
  return null
 }
 function command(action,value){
  if(!current||!$('populationAtlas'))return false;
  let {id,region,offset}=current;
  const n=typeof value==='number'?value:/^\d+$/.test(value)?Number(value):-1;
  if(action==='find'){
   const v=read('populationPerson',1,COUNT,'请输入 1 到 1,000,000 之间的人号。');if(v===null)return true;
   id=v-1
  }else if(action==='findRegion'){
   const v=read('populationRegion',0,999,'请输入 000 到 999 之间的区号。');if(v===null)return true;
   region=v;id=offset=null
  }else if(action==='pick'&&valid(n,COUNT))id=n;
  else if(action==='area'&&valid(n,1000)){region=n;id=offset=null}
  else if(action==='page'&&valid(n,SIZE)&&n%PAGE===0){offset=n;id=region*SIZE+offset}
  else return false;
  if(id!==null){region=Math.floor(id/SIZE);offset=Math.floor((id%SIZE)/PAGE)*PAGE}
  const host=$('content'),scroll=host?.scrollTop||0,forward=offset>current.offset;
  const anchor=action==='page'?host?.querySelector?.('.paPaging'):null;
  const anchorTop=anchor?.getBoundingClientRect?.().top;
  worldPanel.show('people',{id,region,offset});
  const pane=$('content'),profile=$('populationProfile');
  if(pane&&profile){
   pane.scrollTop=scroll;
   if(action==='page'){
    const at=pane.querySelector?.('.paPaging')?.getBoundingClientRect?.().top;
    if(Number.isFinite(at)&&Number.isFinite(anchorTop))pane.scrollTop+=at-anchorTop;
    const focus=pane.querySelector?.('.paPaging button:'+(forward?'last':'first')+'-child:not(:disabled)')||
      pane.querySelector?.('.paPaging button:not(:disabled)');
    focus?.focus?.({preventScroll:true})
   }else{
    const y=profile.getBoundingClientRect?.().top,box=pane.getBoundingClientRect?.();
    if(Number.isFinite(y)&&Number.isFinite(box?.top)&&(y<box.top-1||y>box.bottom-112)){
     pane.scrollTop+=y-box.top-12
    }
    profile.focus?.({preventScroll:true})
   }
  }
  return true
 }
 function enter(inputId){
  if(inputId==='populationPerson')return command('find');
  if(inputId==='populationRegion')return command('findRegion');
  return false
 }
 return {view,command,enter}
})();
