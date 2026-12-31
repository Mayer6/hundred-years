'use strict';
// Geography is an offline reference layer. Its schematic coordinates never
// enter navigation, weather, historical exposure or the player's save.
const eraAtlas=(()=>{
 const labels={shang:'商末',qin:'秦初',han:'东汉末',tang:'唐初',song:'北宋末',ming:'明初'};
 const kinds={capital:'都邑',city:'城邑',county:'县地',pass:'关隘',bridge:'津梁',site:'地望',plain:'台塬',settlement:'聚落',palace:'宫苑'};
 const shelf={
  shang:[[121,143],[290,111],[357,318],[588,374],[787,318]],
  qin:[[513,109],[733,130],[821,328],[275,172],[275,172],[376,339],[582,341]],
  han:[[547,339],[414,137],[252,89],[91,143],[690,150],[863,334],[225,342]],
  tang:[[589,372],[589,372],[499,129],[333,324],[248,137],[758,349],[855,167]],
  song:[[588,376],[588,376],[731,90],[453,130],[224,306],[128,409],[851,187]],
  ming:[[627,356],[627,356],[462,132],[684,169],[855,167],[244,133],[409,391]]
 };
 const yearText=y=>(y<0?'前 '+(-y):y)+' 年';
 const fmtCoord=(n,pos,neg)=>Math.abs(n).toFixed(2)+'°'+(n===0?'':n>0?pos:neg);
 const escCoord=c=>Number.isFinite(c.lat)&&Number.isFinite(c.lon)?
  fmtCoord(c.lat,'N','S')+' · '+fmtCoord(c.lon,'E','W'):'';
 const path=(d,attr='')=>'<path d="'+d+'" '+attr+'/>';
 const txt=(x,y,label,attrs='')=>'<text x="'+x+'" y="'+y+'" '+attrs+'>'+esc(label)+'</text>';
 const point=(x,y)=>Math.round(x)+' '+Math.round(y);
 const dot=(x,y,r,attrs)=>'<circle cx="'+x+'" cy="'+y+'" r="'+r+'" '+attrs+'/>';
 const group=(x,y,content,attr='')=>'<g transform="translate('+x+' '+y+')" '+attr+'>'+content+'</g>';
 const north='<g transform="translate(926 69)" stroke="#425948" stroke-width="1.8">'+
   '<circle r="29" fill="#f6ebce" fill-opacity=".61"/><circle r="23" opacity=".66" fill="none"/>'+
   '<path d="M-36 0H36M0 37V-36M-17-17L17 17M-17 17L17-17" opacity=".45"/>'+
   '<path fill="#953c29" stroke="#953c29" d="M0-34L9 7L0 3Z"/><path fill="#fbf4d5" d="M0-34L-9 7L0 3Z"/>'+
   '<path fill="#405c48" d="M0 28L-5 6L0 3L5 6Z"/><circle r="3.4" fill="#eedba7"/>'+
   '<text y="-42" font-size="19" fill="#424e40" stroke="none" text-anchor="middle">北</text></g>';
 // Ink ridges and split washes. Shapes are fixed across epochs so a
 // traveller sees the same valleys as the names on the map change.
 let underlay='';
 function terrain(){
  if(underlay)return underlay;
  let seed=128179;
  const r=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
  const band=(x,y,w,h,depth)=>{
   const top=x+(.29+.4*r())*w,apex=y-h;
   const l=point(x,y),a=point(top,apex),end=point(x+w,y+2);
   const mid=(f,t,h)=>point(x+w*f,y-h*t);
   const sh=.32+.19*r(),offset=.043+.066*r(),ledge=.57+.17*r();
   const slope='M'+l+'Q'+mid(.12,.19,h)+' '+mid(.2,sh,h)+' L'+mid(.24,sh+.055,h)+
    ' Q'+point(top-w*offset,apex+h*.37)+' '+point(top-w*.037,apex+h*.089)+'L'+a+
    'Q'+point(top+w*.08,apex+2)+' '+mid(.67,ledge,h)+
    'L'+mid(.72,ledge-.04,h)+' Q'+mid(.81,.17,h)+' '+end;
   let shade=path(slope+'Z','fill="'+['#c5cab1','#9cad91','#729282'][depth]+'" fill-opacity="'+[.36,.34,.29][depth]+'"')+
    path('M'+a+'Q'+point(top+2,y-h*.47)+' '+mid(.49,.27,h)+'L'+end+'Q'+mid(.81,.39,h)+' '+mid(.7,.47,h)+'Z','fill="#517564" fill-opacity=".15"')+
    path(slope,'stroke="'+['#8c9c80','#617f6c','#415e52'][depth]+'" stroke-width="'+[1.2,1.55,1.9][depth]+'" stroke-opacity=".72"');
   let lines='';
   for(let i=0;i<5;i++){
    const dx=top+w*(.016+.047*i),dy=apex+h*(.153+.107*i+.052*r());
    lines+='M'+point(dx,dy)+'q'+point(w*.026,h*.14)+' '+point(w*(.079+.051*r()),h*(.21+.163*r()));
   }
   return shade+path(lines,'stroke="#4f705c" stroke-width="1.25" stroke-opacity=".54"')
  };
  function ridge(y,layers,n,start,size){
   let t='';
   for(let j=0;j<layers;j++){
    let x=-48,dx=1020/n;
    while(x<992){
     const h=(.56+.66*r())*size,base=y+j*size*.41+12*Math.sin(x/107+5*j)+9*r();
     t+=band(x,base,(1.31+.34*r())*dx,h,Math.min(2,j+start));
     x+=dx*(.87+.28*r())
    }
   }
   return t
  }
  const ink=(d,col,w,opacity=1)=>path(d,'fill="none" stroke="'+col+'" stroke-width="'+w+'" stroke-opacity="'+opacity+'"');
  const river=(d,w)=>ink(d,'#98b5a7',w+6,.32)+ink(d,'#547e77',w+1.6,.85)+ink(d,'#a7c5b6',w)+ink(d,'#f7edd2',1.3,.86);
  let body='<g fill="none" stroke-linecap="round" stroke-linejoin="round">'+
   path('M0 55Q181 128 361 91T742 157T1000 72V0H0Z','fill="#b4bf9b" fill-opacity=".2"')+
   path('M0 397Q103 324 301 358T646 367T1000 363V520H0Z','fill="#aec2a0" fill-opacity=".27"');
  // Slightly broken low terraces, quiet enough for labels and routes.
  const curls=[['M0 122C160 154 247 97 341 139S510 128 641 160S806 92 1000 138','#b4a777'],
   ['M11 338Q167 286 306 342T564 307T799 330T1000 312','#84966e']];
  for(const [d,c] of curls)for(const y of [-23,-16,-9,0,18])
   body+='<g transform="translate(0 '+y+')">'+ink(d,c,1.2,.23)+'</g>';
  body+=ridge(67,2,12,0,54)+ridge(421,3,13,0,76);
  // Forests use individual silhouettes rather than a tiled pattern.
  let stems='',leaves='';
  for(const [x,y]of [[26,335],[178,366],[295,387],[358,418],[528,446],[636,410],[726,371],[807,407],[913,378],[276,80],[698,73],[84,105]]){
   for(let j=0;j<5;j++){
    const x0=x+10*j+Math.round(4*r()),y0=y+Math.round(r()*14),size=8+Math.round(r()*12);
    stems+='M'+x0+' '+y0+'v-'+size;
    leaves+='M'+point(x0,y0-size-3)+'l-5 '+Math.round(.65*size)+'h3l-6 6h16l-6-6h3Z'
   }
  }
  body+=ink(stems,'#405f4a',1.7,.74)+path(leaves,'fill="#436450" fill-opacity=".61"');
  // Broad, translucent mist bands interrupt the lower range.
  for(const [x,y,w] of [[16,431,252],[221,462,233],[389,449,175],[650,463,311],[110,61,134],[547,92,152]]){
   body+=path('M'+x+' '+y+'q'+point(w*.22,-7)+' '+point(w*.31,-2)+'q'+point(w*.12,-13)+' '+point(w*.31,-3)+'h'+Math.round(w*.37)+'q'+point(-w*.51,12)+' '+point(-w*.98,5)+'Z','fill="#fbf0d4" fill-opacity=".61"');
  }
  // Field boundaries are ink texture, not archaeological sites.
  let fields='';
  for(const [x,y] of [[39,210],[183,175],[377,313],[587,163],[741,275],[825,225]]){
   for(let j=0;j<5;j++)fields+='M'+point(x+j*8,y+j*.7)+'l-8 13 3 5-5 8';
   fields+='M'+point(x,y)+'l33 3m-42 9l33 3m-36 3l33 3m-38 4l34 3'
  }
  body+=ink(fields,'#907c4b',1.2,.32);
  body+=ink('M68 119q10-4 13 6q6-11 17-8M103 126q7-3 10 4q4-7 12-5M754 74q8-6 14 3q3-7 11-9','#395548',2,.74);
  // Physical features, not political or player boundaries.
  body+=river('M289 -3Q320 29 357 52T432 93C465 134 521 111 539 143S565 207 611 226',4)+
   river('M504 425Q478 366 489 335T474 287T483 245',3.8)+
   river('M981 -8C955 72 983 87 960 139S938 207 1000 224',10)+
   river('M-6 263Q72 257 108 268T193 245C238 224 261 275 339 263S392 256 431 252Q466 241 493 244T569 229C608 223 624 246 674 225S746 218 778 234S846 253 886 235T949 207',8);
  let ripples='';
  for(const [x,y]of [[60,246],[267,269],[335,248],[405,238],[586,246],[749,207],[818,254],[911,209],[955,150]]){
   ripples+='M'+x+' '+y+'q8-4 16-1t17-2M'+(x+6)+' '+(y+5)+'q8-3 13-1'
  }
  body+=ink(ripples,'#547c77',1.1,.76);
  body+='<g stroke="none" font-weight="600" text-anchor="middle">'+
   txt(475,481,'秦　　岭','font-size="33" letter-spacing="6" fill="#3f5d50"')+
   txt(163,251,'渭 水','font-size="22" fill="#345e5b" stroke="#f4e7c9" stroke-width="5" paint-order="stroke" transform="rotate(-13 163 251)"')+
   txt(974,128,'黄 河','font-size="18" fill="#365e59" transform="rotate(90 974 128)"')+
   txt(396,67,'泾 水','font-size="18" fill="#45695e" transform="rotate(22 396 67)"')+
   txt(463,338,'沣 水','font-size="18" fill="#42665c" transform="rotate(-81 463 338)"')+'</g>'+north;
  // The double rule resembles the folds of a hand-bound atlas leaf.
  body+=ink('M12 12H988V508H12ZM19 42V19H44M956 19H981V42M19 478V501H44M956 501H981V478','#856c45',1.65,.53);
  underlay=body+'</g>';return underlay
 }
 const routeShapes={
  shang:'M219 172Q246 225 381 221T450 338Q476 341 520 338T660 317',
  qin:'M390 218Q458 204 510 203L575 192 660 172M510 203Q490 243 480 286Q570 272 610 259T700 286',
  han:'M120 213Q180 181 260 166T390 218L550 265Q623 244 700 255T870 270M120 213Q143 267 190 286M550 265Q540 339 550 390',
  tang:'M150 156Q297 127 460 208L420 255 580 307Q669 274 760 270T940 244',
  song:'M70 348L120 322Q113 210 235 210T460 208L580 307Q640 241 670 104M580 307Q712 262 810 275T940 244',
  ming:'M150 156Q293 208 392 214T460 208L580 307Q618 287 670 270T819 269L940 244M580 307Q558 355 550 400'
 };
 // The dotted thread follows broad geographic corridors, not a survey
 // of roads. It never exposes future event IDs or draws the player.
 function routes(era){
  const stroke=routeShapes[era];
  return path(stroke,'stroke="#f9efcf" opacity=".88" stroke-width="5" fill="none"')+
   path(stroke,'stroke="#97653a" opacity=".8" stroke-dasharray="6 6" stroke-width="2.5" fill="none"')
 }
 function mark(kind,x,y,on){
  let picture;
  if(kind==='bridge'){
   picture='<path d="M-15 7Q0-17 15 7L15 10Q0-7-15 10ZM-12-3V4M0-9V-3M12-3V4" fill="#f5e6bd"/>';
  }else if(kind==='pass'){
   picture='<path d="M-15 8H15M-12 8V-5H-5V8M5 8V-5H12V8M-15-5L-9-11L-3-5H-15ZM3-5L9-11L15-5H3ZM-5-2H5" fill="#fdeaca"/>';
  }else if(kind==='capital'||kind==='city'||kind==='palace'){
   picture='<path d="M-15 9H15M-11 8V-1H11V8M-15-2Q-7-3 0-10Q7-3 15-2ZM-4 8V3Q0-1 4 3V8M0-10V-14" fill="#fcf0d1"/>';
  }else if(kind==='site'||kind==='plain'){
   picture='<path d="M-14 8L-6-6L-2-1L3-10L14 8ZM-2-1L-5 5M0-5L4 0L6-2" fill="#f4eed3"/>';
  }else{
   picture='<path d="M-11 8H10V-3H-11ZM-14-3L-5-10H5L14-3ZM-3 7V1H3V7" fill="#fcf0d1"/>';
  }
  return group(x,y,(on?dot(0,0,24,'fill="#a23622" fill-opacity=".13" stroke="#a23622" stroke-width="2"'):'')+
   dot(0,0,18,'fill="#fbefd2" stroke-width="1.75"')+picture,'stroke="'+(on?'#ab3522':'#335949')+'" fill="none" stroke-width="2.4"')
 }
 function cartography(era,points,index){
  const indexed=points.map(({p,slot},i)=>{
   const anchor=shelf[era][slot],x=p.x*10,y=Math.round(5.2*p.y),on=i===index;
   const a=anchor?.[0]??x,b=anchor?.[1]??Math.max(32,y-60);
   const tether=path('M'+point(x,y)+'L'+point(a,b),'fill="none" stroke="'+(on?'#a43924':'#6b755a')+'" stroke-width="'+(on?'2.2':'1.7')+'" opacity=".93"');
   const label='<button type="button" class="gaPin" data-do="atlas:'+i+'" aria-pressed="'+on+
    '" aria-label="查看'+esc(p.name)+'" style="left:'+(a/10)+'%;top:'+(b/5.2).toFixed(3)+'%">'+esc(p.name)+
    '<span class="gaTouch" aria-hidden="true" style="--dx:'+((x-a)/10).toFixed(2)+'cqi;--dy:'+((y-b)/10).toFixed(2)+'cqi"></span></button>';
   return {label,tether,mark:mark(p.kind,x,y,on)}
  });
  return '<div class="gaViewport" tabindex="0" role="region" aria-label="关中方位示意，放大后可左右滚动">'+
   '<div class="gaMap"><svg class="gaArt" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 520" aria-hidden="true">'+terrain()+routes(era)+
   indexed.map(q=>q.tether).join('')+indexed.map(q=>q.mark).join('')+'</svg>'+indexed.map(q=>q.label).join('')+'</div></div>'
 }
 // Use the chronicle's scheduled day. A map entry alone does not license
 // a local disaster: do not match distant news or province-wide reports.
 function matches(p,e,era){
  if(e.scope==='external'||e.scope==='broad')return false;
  const text=e.place||'';
  if(p.name==='京兆府')return /京兆|永兴军/.test(text);
  if(p.name==='西安府')return /奉元|西安/.test(text);
  if(p.name==='槐里'&&era==='qin')return text.includes('废丘');
  if(p.name==='阿房')return e.id==='qin-212-afang'||text.includes('阿房');
  if(p.name==='长安'&&era==='tang'&&text.includes('便桥'))return false;
  return text.includes(p.name)
 }
 function layerYear(era,year,day,rows){
  // A building or a new name can become visible partway through a year.
  // Use the same scheduled day as the chronicle even for an undated work.
  const change=era==='ming'&&year===1369?'ming-1369-fengyuan':
   era==='qin'&&year===-212?'qin-212-afang':
   era==='shang'&&year===-1046?'shang-1046-muye':'';
  if(change){
   const record=rows.find(r=>r.id===change);
   if(record?record.day>day:era==='ming'&&day%360<60)return year-1
  }
  return year
 }
 function view(state,placeIndex=0){
  const c=state.config,era=c.era,map=ChronicleMaps.find(m=>m.era===era);
  const stamp=(era==='shang'?'约':'')+esc(yearText(state.year)),coords=esc(escCoord(c));
  if(!map||era==='myth'||era==='custom')return '<div class="eraAtlas gaOutside">'+
   '<div class="gaHeading"><strong>'+esc(c.place||'此地')+'</strong><small>'+stamp+'</small></div>'+
   note(era==='myth'?'此处是神话场景，没有可据以定位的关中史地图层。':'自定时空没有对应的历史底图。可从行路舆图查看当前聚落。')+'</div>';
  const rows=Chronicle.catalog(c),local=Chronicle.here(c),branched=!!state.chronicle?.branches?.length;
  const anyPeriod=rows.length>0,year=layerYear(era,state.year,state.day,rows);
  const pts=map.places.map((p,slot)=>({p,slot})).filter(({p})=>
   (p.from==null||year>=p.from)&&(p.until==null||year<=p.until));
  const i=Number.isInteger(+placeIndex)&&+placeIndex>=0&&+placeIndex<pts.length?+placeIndex:0;
  const chosen=pts[i].p;
  const present=rows.filter(r=>Number.isFinite(r.day)&&r.day<=state.day&&matches(chosen,r,era)).reverse();
  const caption=branched?'已分叉 · 原史地名参照':!local?'坐标在关中外 · 原史参照':!anyPeriod?'时代模板 · 地名参照':'方位示意 · 非等比例';
  const badge=esc(labels[era]||'关中');
  const disclaimer=branched||!local||!anyPeriod?' · 示意图':'';
  const list=pts.map(({p},ix)=>'<button type="button" data-do="atlas:'+ix+'" aria-pressed="'+(ix===i)+'">'+esc(p.name)+'</button>').join('');
  const records=present.map(r=>'<button type="button" class="gaEntry" data-do="worldEvent:'+esc(r.id)+'">'+
    '<small>'+(era==='shang'?'约':'')+esc(yearText(r.year))+'</small><span>'+esc(r.title)+'</span><b aria-hidden="true">›</b></button>');
  return '<section class="eraAtlas" aria-label="关中地理">'+
   '<input class="gaToggle" type="checkbox" id="gaZoom" aria-label="放大关中舆图">'+
   '<div class="gaHeading"><span class="gaSeal" aria-hidden="true">舆图</span><strong>'+esc(map.region)+'</strong>'+
    '<small>'+badge+'开局　'+stamp+'</small><label for="gaZoom"><span>放大</span><b>缩回</b></label></div>'+
   cartography(era,pts,i)+
   '<div class="gaKey"><span>'+caption+disclaimer+'</span><span class="gaStroke">通行方向</span><span class="gaCoords">开局　'+coords+'</span></div>'+
   '<div class="gaSelector" role="group" aria-label="选择地名">'+list+'</div>'+
   '<div class="gaPanel"><section class="gaDetail" aria-live="polite"><div class="gaTitle">'+
    '<strong>'+esc(chosen.name)+'</strong><span>'+esc(kinds[chosen.kind]||'地望')+'</span></div>'+
    '<p>'+esc(chosen.description)+'</p><details class="gaSource"><summary>查阅出处</summary>'+
    '<div>'+esc(chosen.source.work)+'<br>'+esc(chosen.source.locator)+'</div></details></section>'+
    '<div class="gaLandscape"><p><b>地势</b>'+esc(map.terrain)+'</p><p><b>往来</b>'+esc(map.roads)+'</p></div></div>'+
   (records.length?'<div class="gaRelated"><div class="gaSub">'+(branched||!local?'相关史料':'此地旧事')+'<small>'+records.length+' 则</small></div>'+
     records.slice(0,2).join('')+(records.length>2?'<details><summary>再看 '+(records.length-2)+' 则</summary>'+records.slice(2).join('')+'</details>':'')+'</div>':'')+
   '</section>'
 }
 return {view}
})();
