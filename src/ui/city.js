'use strict';
// A schematic, interactive sheet for the city's current ward catalogue.
// All gate decisions, movement and routing remain with the game controller.
const cityAtlas=(()=>{
 const titles={axis:'朱雀大街',mingde:'明德门',zhuque:'朱雀门',chengtian:'承天门',
  xuanwu:'玄武门',hall:'宫城',office:'皇城',lake:'曲江',home:'来处'};
 const hints={axis:['朱雀街','朱雀大街'],mingde:['明德门','明德'],zhuque:['朱雀门'],
  chengtian:['承天门','承天'],xuanwu:['玄武门','玄武'],hall:['宫城','太极殿','太极宫'],
  office:['皇城','官署'],lake:['曲江','曲江池'],home:['来处','出发地','起点']};
 const status={inferred:'坊名拟补',restored:'旧名复原',unknown:'坊名待考',listed:'坊志有载'};
 const numerals=['〇','一','二','三','四','五','六','七','八','九','十','十一','十二','十三'];
 const traditional={'長':'长','門':'门','東':'东','宮':'宫','極':'极','興':'兴','義':'义','寧':'宁',
  '順':'顺','遠':'远','親':'亲','貞':'贞','豐':'丰','聖':'圣','壽':'寿','禮':'礼','國':'国','廣':'广','龍':'龙',
  '賢':'贤','業':'业','啓':'启','啟':'启','勝':'胜','懷':'怀','歸':'归','賓':'宾','樂':'乐','舊':'旧',
  '靜':'静','晉':'晋','顯':'显','輔':'辅','開':'开','軌':'轨','華':'华','慶':'庆','頒':'颁',
  '濟':'济','軒':'轩','陽':'阳','鳳':'凤','頤':'颐','貴':'贵','舉':'举','縣':'县'};
 const clean=q=>String(q??'').normalize('NFKC').trim().toLowerCase().replace(/[\s　·・，、。]/g,'')
  .replace(/[\u3400-\u9fff]/g,k=>traditional[k]||k);
 const tag=t=>String(t.id);
 const short=n=>n.endsWith('坊')?n.slice(0,-1):n;
 function find(city,query){
  // Printed reference codes are upper-case and can overlap lower-case
  // map indices. Preserve the distinction when the exact code was typed.
  const raw=String(query??'').normalize('NFKC').trim();
  if(raw.length>48)return '';
  const ref=city.wards.find(w=>w.reference===raw);
  if(ref)return tag(ref);
  const q=clean(query);if(!q||q.length>48)return '';
  const exact=new Set(),other=new Set(),partial=new Set();
  // A city can keep aliases in its historical source. Only names in
  // the visible catalogue and public street references are searchable.
  const check=(s,id,base=false)=>{
   const name=clean(s);if(!name)return;
   if(name===q||short(name)===q)(base?exact:other).add(id);
   else if(q.length>=2&&name.includes(q))partial.add(id)
  };
  for(const t of city.targets){
   const id=tag(t);
   if(q===clean(id))return id;
   check(t.name,id,true);
   for(const v of hints[id]||[])check(v,id)
  }
  for(const w of city.wards){
   const id=tag(w);
   check(w.name,id,true);
   if(w.reference&&clean(w.reference)===q)other.add(id);
   if(w.status==='unknown')check(w.name.split('·').at(-1),id);
  }
  for(const group of [exact,other,partial])if(group.size)return group.size===1?[...group][0]:'';
  return ''
 }
 // Ten longitudinal strips, with a reserved fifty-unit spine. Central
 // wards south of the imperial precinct are narrower than the outer wards.
 const widths=[94,101,108,64,69,69,64,108,101,94];
 const left=[39,133,234,342,406,525,594,658,766,867];
 const H=888;
 const rows=[54,123,188,265,342,397,451,506,560,616,670,725,780,834];
 const rect=w=>[left[w.col],rows[w.row],widths[w.col],rows[w.row+w.rows]-rows[w.row]];
 const fixed={
  xuanwu:[500,49,132,39],hall:[500,117,151,46],chengtian:[500,188,127,38],
  office:[500,263,146,42],zhuque:[500,326,125,37],axis:[500,582,43,226],
  mingde:[500,855,141,38],lake:[913,774,81,90]
 };
 const path=(d,a='')=>'<path d="'+d+'" '+a+'/>';
 const tile=(x,y,w,h,color,more='')=>'<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" fill="'+color+'" '+more+'/>';
 const at=(x,y,html,a='')=>'<g transform="translate('+x+' '+y+')" '+a+'>'+html+'</g>';
 const roof=(x,y,w,accent=false)=>{
  const a=Math.round(.5*w),b=Math.round(.35*w),e=Math.round(.1*w),c=accent?'#b15236':'#476456';
  return at(x,y,tile(-b,-1,2*b,11,'#f6dfab','stroke="#705233" stroke-width="1.2"')+
    path('M-'+b+' 9V0M'+b+' 9V0M-'+Math.round(b*.54)+' 9V0M'+Math.round(b*.54)+' 9V0','stroke="#a74b31" stroke-width="2.5"')+
    path('M-'+a+' -3Q-'+b+' -2 -'+e+' -11H'+e+'Q'+b+' -2 '+a+' -3L'+b+' 1H-'+b+'Z','fill="'+c+'" stroke="#514e35" stroke-width="1.3"')+
    path('M-'+b+' -3H'+b+'M-'+e+' -9H'+e,'stroke="#e2c78a" stroke-width="1.25"')+
    path('M-'+(b+3)+' 11H'+(b+3),'stroke="#866044" stroke-width="2"'))
 };
 const ink=(d,c,w=1.5,o=1)=>path(d,'stroke="'+c+'" stroke-width="'+w+'" opacity="'+o+'" fill="none"');
 function garden(){
  const lake='M872 730C897 730 896 713 920 719Q949 724 935 748C922 769 958 779 952 799Q943 829 914 825Q897 824 903 802Q907 787 887 781Q865 778 880 758Q887 749 872 741Z';
  return tile(870,717,88,114,'#c2c79a','rx="7"')+path(lake,'stroke="#617b64" fill="#83a795" stroke-width="3"')+
   ink('M896 738q14-4 24-2m-30 31q14-4 22-1m8 24q17-5 24-2m-28 19q12-3 23 0','#f3e3b7',2)+
   ink('M934 714L941 722L947 714M887 786L896 794L897 813M939 741L953 751','#4d705a',4)+
   roof(884,813,22)
 }
 function precinct(){
  let a=tile(342,54,316,288,'#e2c791','stroke="#815441" stroke-width="5"')+
   tile(350,61,300,120,'#c79569','stroke="#ae6d48" stroke-width="1.7"')+
   tile(350,196,300,139,'#d3b886','stroke="#97684a" stroke-width="1.7"')+
   tile(475,60,50,276,'#f2dcb5')+
   ink('M342 188H658M342 342H658','#934c33',7)+
   ink('M344 188H656M344 342H656','#f4d297',2.2);
  for(const side of [-1,1]){
   const sign=side;
   for(const [x,y,w] of [[103,80,69],[109,117,49],[110,158,62],[110,220,57],[110,263,52],[110,306,59]]){
    a+=roof(500+sign*x,y,w,y===109||y===234)
   }
   const u=side<0?426:574;
   a+=ink('M'+u+' 67v111M'+u+' 201v128','#f6dda2',4)
  }
  for(const yy of [80,155,215,306])a+=roof(500,yy,74,yy<180);
  return a
 }
 let frame='';
 function ground(){
  if(frame)return frame;
  let drawing=tile(0,0,1000,H,'#f1e4c2')+tile(32,46,936,796,'#faf0d3');
  // Ink garden channels, a broken outer rule, and the city's moat.
  drawing+=ink('M5 139Q12 163 19 170V824Q19 857 44 857H957Q982 857 982 832V455Q979 418 998 408','#b1bd98',9)+
   ink('M6 140Q14 161 19 170V824Q19 857 44 857H957Q982 857 982 832V455Q979 420 998 407','#6d9580',1.4)+
   ink('M4 19H996V876H4ZM11 42V26H29M969 26H989V45M11 852V869H30M970 869H989V851','#907754',1.35,.77);
  drawing+=tile(476,349,48,479,'#dfbb83')+
   ink('M481 349V828M519 349V828','#8e6246',1.7,.6)+
   ink('M500 349V830','#fbefd0',4.4);
  for(let j=0;j<8;j++){
   const y=rows[j+5];
   drawing+=ink('M478 '+y+'h44','#f3dfb3',6)
  }
  drawing+=precinct()+garden();
  const wall='M33 50H967V838H33Z';
  drawing+=ink(wall,'#75583f',11)+ink(wall,'#b6915e',6)+ink(wall,'#f5d7a4',1.35,.74);
  for(const x of [33,967]){
   for(const y of [50,838]){
    drawing+=tile(x-12,y-11,24,22,'#c49a64','stroke="#7e5e3d" stroke-width="2"');
    drawing+=roof(x,y-1,26)
   }
   for(const y of [188,342,560]){
    drawing+=tile(x-10,y-10,20,20,'#eee4ba','stroke="#92714d" stroke-width="2"');
    drawing+=ink('M'+(x-7)+' '+y+'h14','#a9523b',4);
   }
  }
  for(const x of [234,766])for(const y of [50,836])drawing+=roof(x,y,43);
  for(const y of [50,188,342,836])drawing+=roof(500,y,191,true);
  drawing+=at(922,29,'<path d="M0-18L7 7L0 3L-7 7Z" fill="#9e3d2b" stroke="#7c5232" stroke-width="1.5"/><text y="5" x="-33" fill="#384d40" font-size="21" stroke="none">北</text>');
  frame=drawing;return frame
 }
 function paper(wards){
  let courtyards='',alleys='',buildings='',markets='';
  for(const w of wards){
   const [x,y,b,h]=rect(w),right=x+b-4,top=y+4;
   if(w.kind==='market'){
    markets+=tile(x+3,y+3,b-6,h-6,'#d9ae65','stroke="#886134" stroke-width="2.3"')+
     tile(x+9,y+9,b-18,h-18,'#ecd5a4','stroke="#ae7842" stroke-width="1.5"');
    for(const dy of [21,h-21])for(const dx of [.24,.5,.76])markets+=roof(Math.round(x+b*dx),y+dy,21,true);
    continue
   }
   const c=w.status==='unknown'?'#eadfcb':['#dcd6ab','#d6d7b0','#ddd5a7','#e1d7ad','#dcd3a1'][(w.col*7+w.row*13)%5];
   courtyards+=tile(x+3,y+3,b-6,h-6,c,'rx="1" stroke="#8e865b" stroke-width="1.45"');
   alleys+='M'+(x+7)+' '+(top+6)+'H'+(right-3)+'M'+(x+7)+' '+(y+h-10)+'H'+(right-3);
   const shift=(3*w.row+w.col*7)%9;
   buildings+='M'+(x+10+shift)+' '+(top+6)+'h'+(b/4|0)+'M'+(right-23-shift)+' '+(y+h-10)+'h18'
  }
  return '<svg class="caInk" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 '+H+'" aria-hidden="true">'+
   ground()+courtyards+ink(alleys,'#a69970',1.1,.55)+ink(buildings,'#787953',3.3,.37)+markets+'</svg>'
 }
 const typeWords={axis:'御街',mingde:'外郭南门',zhuque:'皇城南门',chengtian:'宫城南门',xuanwu:'宫城北门',
  hall:'宫城',office:'皇城',lake:'水岸',home:'来处'};
 const positions={axis:'南北中轴',mingde:'朱雀大街南端',zhuque:'朱雀大街北端',chengtian:'皇城与宫城之间',
  xuanwu:'宫城北垣',hall:'城北正中',office:'宫城以南',lake:'外郭东南隅'};
 function clock(h){
  const m=Math.min(1439,Math.floor(h*60+1e-7));
  return String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0')
 }
 function command(id,name,cls='',off=false,attrs=''){
  return '<button type="button" data-do="city:'+esc(id)+'" class="'+cls+'"'+(off?' disabled':'')+attrs+'>'+esc(name)+'</button>'
 }
 function place(x,y,w,h){
  const pc=(n,d=1000)=>(100*n/d).toFixed(3)+'%';
  return ' style="left:'+pc(x-w/2)+';top:'+pc(y-h/2,H)+';width:'+pc(w)+';height:'+pc(h,H)+'"'
 }
 function cityButton(key,label,name,cls,bounds,selected,current){
  const on=key===selected,here=key===current,extra=(here?'，当前位置':'')+(on?'，已选中':'');
  return command('pick:'+key,label,'caPlot '+cls+(here?' caHere':''),false,
   place(...bounds)+' aria-label="'+esc(name+extra)+'" title="'+esc(name)+'" aria-pressed="'+on+'"')
 }
 function sheet(city,places,chosen,current,cam){
  const wards=city.wards,home=places.get('home');
  const origin=home&&(city.wardAt?.(home.x,home.z)||wards.find(q=>q.region===0));
  const resolve=k=>k==='home'&&origin?tag(origin):k;
  let marker='';
  if(!current&&Number.isFinite(city.homeX)&&Number.isFinite(city.homeZ)){
   // Map the physical road between adjacent rectangles to their shared
   // printed margin. The north/south sides of markets have a single span.
   const ax=cam.x+city.homeX,bz=cam.z+city.homeZ;
   if(Math.abs(ax)<=4860&&bz>=0&&bz<=8652){
    const X=[-4860,-3710,-2560,-1410,-705,0,705,1410,2560,3710,4860];
    const i=Math.min(9,Math.max(0,X.findIndex(v=>v>ax)-1));
    const px=ax===4860?961:left[i]+widths[i]*(ax-X[i])/(X[i+1]-X[i]);
    marker='<i class="caRoadDot" aria-hidden="true" style="left:'+(px/10).toFixed(3)+'%;top:'+((54+780*bz/8652)/8.88).toFixed(3)+'%"></i>'
   }
  }
  const boxes=wards.map(w=>{
   const [x,y,b,h]=rect(w);
   const name=w.name||places.get(tag(w))?.name||'待考';
   const approximate=w.status==='unknown';
   const label=approximate?'待考':short(name);
   const cls=w.kind==='market'?'caShop':'caWard'+(b<80?' caSlim':'')+(approximate?' caUncertain':'');
   return cityButton(tag(w),label,name,cls,[x+b/2,y+h/2,b-7,h-7],resolve(chosen),resolve(current))
  }).join('');
  const landmarks=Object.entries(fixed).map(([id,bounds])=>{
   const t=places.get(id);if(!t)return '';
   const cls=id==='axis'?'caAxis':id==='lake'?'caLake':id==='hall'||id==='office'?'caHall':'caGate';
   return cityButton(id,titles[id],t.name===titles[id]?t.name:titles[id]+' · '+t.name,cls,bounds,chosen,current)
  }).join('');
  return '<div class="caCanvas" role="group" aria-label="长安里坊，北上东右">'+paper(wards)+boxes+landmarks+marker+'</div>'
 }
 function brief(t,w){
  const id=tag(t);
  if(!w)return positions[id]||'';
  const side=w.side==='east'?'东':'西',a=numerals[w.street]||w.street,b=numerals[w.ordinal]||w.ordinal;
  return '朱雀街'+side+'第'+a+'街 · 自北第'+b+(w.kind==='market'?'格起':'坊')
 }
 function detail(t,w,cur,reason,walkOnly=false){
  const id=tag(t),arrived=cur===id;
  const where=brief(t,w),type=w?(w.kind==='market'?'市署与行肆':'里坊'):typeWords[id]||'地标';
  const statusText=w?(w.status==='unknown'?'早期坊名待考':status[w.status]||'示意方位'):'';
  const info=id==='xuanwu'?'宫城北门。由此可辨宫城与北面苑地的方位。':t.info&&t.info!==where?String(t.info):'';
  // Some dossier notes discuss later renamings. Keep those research
  // notes out of this in-world panel until the current name is known.
  const raw=w?.note||'';
  const safeNote=raw&&!/後|后|避|改|隋|唐初|[0-9]|十王宅|本格|条|格|本初|时期|[帝宗]名/.test(raw)?raw:'';
  const uncertain=w?.status==='unknown'?'早期坊名尚无定论，此处以图中位置编号。':
    w?.status==='inferred'?'坊名据相关记载拟补。':w?.status==='restored'?'此处采用复原的旧坊名。':'';
  const prose=uncertain||safeNote||(w?.kind==='market'?'南北两格连为一市，市内另有街巷。':info);
  const source=w?.source?.work?'<details class="caSource"><summary>坊名依据</summary><p>'+
    esc(w.source.work)+(w.source.locator?' · '+esc(w.source.locator):'')+'</p></details>':'';
  return '<section class="caDetail" aria-label="已选地点"><div class="caChosen"><small>'+esc(type)+'</small>'+
   '<strong>'+esc(t.name)+'</strong>'+(arrived?'<i>你在此处</i>':'')+'</div>'+
   (where?'<div class="caPosition">'+esc(where)+'</div>':'')+
   (prose?'<p class="caProse">'+esc(prose)+'</p>':'')+
   (statusText?'<p class="caEvidence">'+esc(statusText)+(w.approx?' · 位置示意':'')+'</p>':'')+
   (reason?'<div class="caLimit" role="status">'+esc(reason)+'</div>':'')+
   '<div class="caTravel">'+command('mark:'+id,'追踪','caMark')+(walkOnly?'':command('go:'+id,'前往','caGo',!!reason))+'</div>'+
   source+'</section>'
 }
 function view(state,city,cam,hour,selected,walkOnly=false){
  const loc=city.locate(cam.x,cam.z),current=loc?tag(loc):'';
  const places=new Map(city.targets.map(t=>[tag(t),t]));
  const chosen=places.get(String(selected??''))||places.get(current)||places.get('axis')||city.targets[0];
  const id=tag(chosen),w=city.wards.find(p=>tag(p)===id),reason=city.denied(id,hour)||'';
  const home=places.get('home'),nearby=home&&city.wardAt?.(home.x,home.z);
  const atHome=current==='home'&&nearby;
  const wards=city.wards.filter(q=>q.kind==='ward').length;
  const actual=atHome?nearby.name+' · 初醒处':loc?.name||places.get(current)?.name||'坊外道路';
  const area=loc&&places.has(current)?command('pick:'+current,actual,'caOrigin'):esc(actual);
  const star=['home','axis','xuanwu','hall','chengtian','office','zhuque','mingde','lake'];
  for(const q of city.wards)if(q.kind==='market')star.push(tag(q));
  const fast=star.map(k=>{
   const t=places.get(k);if(!t)return '';
   const title=k==='home'?'初醒处':k==='hall'?'宫城':k==='office'?'皇城':k==='axis'?'朱雀街':t.name;
   return command('pick:'+k,title,'caGap',false,' aria-pressed="'+(id===k)+'" title="'+esc(t.name)+'"')
  }).join('');
  return '<section class="cityAtlas" aria-label="长安城坊图">'+
   '<div class="caTop"><div class="caFrom"><span class="caPlaceDot" aria-hidden="true"></span><span>所在</span>'+area+'</div>'+
    '<div class="caYear">'+esc(state.year)+' 年　'+clock(hour)+'</div></div>'+
   '<div class="caSearch"><input type="search" autocomplete="off" spellcheck="false" id="citySearch" maxlength="48" aria-label="查找坊市、城门或宫城" placeholder="查坊名、城门或市集">'+
    command('find','查找','caFind')+'</div>'+
   '<div class="caBody"><div class="caLeft"><input class="caZoom" id="cityZoom" type="checkbox" aria-label="放大长安城坊图">'+
    '<div class="caHead"><span class="caSeal">长安</span><span>'+wards+' 坊 · 东西两市</span>'+
     '<label for="cityZoom"><span>放大</span><b>缩回</b></label></div>'+
    '<div class="caViewport" role="region" tabindex="0" aria-label="城坊示意，放大后拖动阅图">'+sheet(city,places,id,current,cam)+'</div>'+
    '<div class="caLegend"><span><i class="caPlaceDot"></i>所在</span><span><i class="caSwatch"></i>选中</span>'+
     '<span><i class="caSwatch caOchre"></i>市</span><span class="caAccuracy">北上东右 · 示意</span></div></div>'+
    '<div class="caRight">'+detail(chosen,w,current,reason,walkOnly)+
     '<div class="caQuick" role="group" aria-label="常用去处">'+fast+'</div>'+
     '<div class="caFine">图内省去“坊”字。题签“待考”指坊名未定，放大后可拖动阅图。</div>'+
    '</div></div></section>'
 }
 return {view,find}
})();
