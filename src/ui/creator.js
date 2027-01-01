'use strict';
// Card edits are local. The renderer gets the updated profile; file
// exchange and confirmation accept only a complete, validated card.
const CharacterEditor=(()=>{
 const T=TravelerProfile,$=id=>document.getElementById(id);
 const groups=[
  ['身份',[
   ['人物',['style','frame']],['年龄与体格',['age','height','build']]
  ]],
  ['脸型',[
   ['骨相与轮廓',['faceLength','face','forehead','temple']],
   ['颧骨与面颊',['cheekHeight','cheekVolume','midDepth']],
   ['下颌与下巴',['chin','jawAngle','chinWidth','chinLength','chinDepth']]
  ]],
  ['眉眼',[
   ['眼形与位置',['eyes','eyeWidth','eyeHeight','space','tilt','eyeDepth']],
   ['眼睑与虹膜',['innerCorner','lidFold','lowerLid','irisSize','iris']],
   ['眉形',['brow','browArch','browLength','browWeight']]
  ]],
  ['鼻唇',[
   ['鼻梁与鼻尖',['nose','noseWidth','noseLength','noseTip','noseWing']],
   ['人中与嘴唇',['philtrum','mouth','lipUpper','lipLower','lipDepth','lipCurve','cupid']]
  ]],
  ['肤妆',[
   ['肤色与光泽',['skin','warmth','roughness']],
   ['面部气色',['blush','lipTint','undereye','liner']],
   ['皮肤细节',['freckles','beard']]
  ]],
  ['穿搭',[
   ['头发与配饰',['hair','tint','audio']],
   ['衣着与行囊',['coat','wear','detail','pack']]
  ]]
 ];
 const titles={frame:'体型',style:'面部风格',skin:'肤色',iris:'瞳色',hair:'发式',tint:'发色',coat:'夹克配色',wear:'内搭与下装',detail:'衣襟图样',pack:'行囊',audio:'头戴设备'};
 const advice=[
  '选择画风与体型后，再调整五官。', '拖动查看侧面，重点对照额头、面颊和下巴。',
  '把视角转回正面，先调眼距，再调眼睑与眉峰。','侧面看鼻尖和嘴唇的前后关系，正面看宽度。',
  '切换柔光与夕照，观察气色和皮肤光泽。','查看全身和背面，检查衣领、行囊与头发。'
 ];
 const fields=groups.map(([,sets])=>sets.flatMap(([,keys])=>keys));
 const isTab=n=>Number.isInteger(n)&&n>=0&&n<groups.length;
 const numeric=k=>Object.hasOwn(T.specs,k)&&!Object.hasOwn(T.labels,k);
 const unit=k=>k==='height'?'cm':k==='age'?'岁':'';
 const escaped=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
 const corners=[
  [13.1,11.9,8.2,35.8,3.15,.35,2.06], [11.7,10.4,6.1,38.2,2.15,-1.73,1.1],
  [14,13.4,10.4,34.4,3.76,1.24,2.84], [14,13.7,12.2,36.4,2.11,.36,.48],
  [14.35,12.1,6.2,35.4,3.19,.07,3.03], [12.75,12.42,8.63,38.1,1.64,-1.37,.69]
 ];
 // These tiny line drawings are controls, not rendered character photos.
 function sketch(i){
  const [w,cheek,jaw,bottom,lid,tilt,smile]=corners[i],chin=i===3?5.7:i===2?4.4:2.94;
  const brow=i===3?1.82:i===5?1.55:1.17;
  const lower=i===2?27.8:i===3?31.9:30;
  const outline='M20 3.8 C'+(20+w*.73)+' 3.8 '+(20+w+.72)+' 9.2 '+(20+w)+' 17.3 Q'+(20+cheek)+' 25.2 '+(20+jaw)+' '+lower+
    ' Q'+(20+chin)+' '+bottom+' 20 '+bottom+' Q'+(20-chin)+' '+bottom+' '+(20-jaw)+' '+lower+
    ' Q'+(20-cheek)+' 25.2 '+(20-w)+' 17.3 C'+(20-w-.72)+' 9.2 '+(20-w*.73)+' 3.8 20 3.8Z';
  const eyes=[-1,1].map(side=>{
   const a=20+side*2.6,b=20+side*8.8,m=20+side*6;
   return '<path d="M'+a+' 18.8Q'+m+' '+(18.88-lid)+' '+b+' '+(18.5+tilt)+' M'+(a+side*.42)+' 19Q'+m+' '+(19+lid*.39)+' '+(b-side*.41)+' '+(18.76+tilt)+'"/>'+
    '<path stroke-width="'+brow+'" d="M'+(a-.2*side)+' 15Q'+m+' '+(12.7+tilt*.81)+' '+(b+.44*side)+' '+(14.74+tilt*.52)+'"/>'
  }).join('');
  return '<svg viewBox="0 0 40 42" aria-hidden="true" focusable="false"><path d="'+outline+'" fill="currentColor" fill-opacity=".045" stroke-width="1.4"/>'+
   eyes+'<path d="M20.45 19.6 19.05 23.6 Q20.1 24.42 21.42 23.85 M16.6 27Q20 '+(26.45+smile)+' 23.4 27"/></svg>'
 }
 function mount(initial,options={}){
  let p=T.upgrade(initial),tab=isTab(options.initialTab)?options.initialTab:0;
  const host=$('sliders'),tabs=$('methods'),back=[],ahead=[],positions=groups.map(()=>0);
  const seed=()=>T.newSeed(),baseline=T.reference(617);
  let batch=null,ticket=0,preset=-1,direct=null;
  const sealed=()=>T.valid(p),copy=()=>({...p}),live=()=>({...p,name:T.nameValid(p.name)?p.name:'旅人'});
  const status=msg=>options.status?.(msg);
  const changed=key=>options.changed?.(p,key);
  const label=k=>T.labels[k][p[k]];
  const faceMatches=q=>T.facialKeys.every(k=>q[k]===p[k]);
  function activePreset(){
   preset=T.presets.findIndex((_,i)=>faceMatches(T.preset(live(),i)))
  }
  function syncHistory(){
   const pending=direct&&direct.keys.some(k=>direct.start[k]!==p[k]);
   $('undoEdit').disabled=!back.length&&!pending;
   $('redoEdit').disabled=!ahead.length||!!pending
  }
  function heading(){
   const ok=sealed();
   $('characterName').textContent=ok?p.name:'无名客';
   $('brief').textContent=label('style')+'　/　'+p.age+' 岁　/　'+p.height+' cm';
   $('use').disabled=$('exportCard').disabled=!ok;
   $('use').title=ok?'将当前角色带入开局':'请在「身份」页填写有效的角色名';
   const nameTab=$('editTab-0');
   nameTab?.setAttribute?.('data-error',String(!ok));
   nameTab?.setAttribute?.('aria-label',ok?'身份':'身份，角色名需要修正');
   if($('errorName'))$('errorName').textContent=ok?'':'请输入 1–14 个字的角色名';
   $('alias')?.setAttribute?.('aria-invalid',String(!ok));
   syncHistory()
  }
  function end(){batch=null}
  function push(snapshot){
   back.push(snapshot);if(back.length>80)back.shift();
   ahead.length=0
  }
  function mark(key=null){
   endDrag();
   // A single slider drag / naming session contributes one history item.
   if(!key||batch!==key)push(copy());
   batch=key;ticket++
  }
  function replace(q,reason,scroll=true){
   endDrag();
   if(q.name===p.name&&T.keys.every(k=>q[k]===p[k])){end();return}
   mark();p=q;show(scroll);changed(reason)
  }
  function history(redo=false){
   endDrag();
   const src=redo?ahead:back,dest=redo?back:ahead;
   if(!src.length)return;
   end();ticket++;dest.push(copy());p=src.pop();
   show();changed(redo?'重做':'撤销');status(redo?'已重做':'已撤销')
  }
  function buttons(k){
   const palette=T.palette(k),rows=T.labels[k];
   const cells=rows.map((v,i)=>{
    if(k==='wear'&&!i&&p.frame)return '';
    const txt=escaped(v);
    return '<button type="button" data-pick="'+k+'" data-n="'+i+'" aria-label="'+titles[k]+' · '+txt+'" aria-pressed="'+(p[k]===i)+'" title="'+txt+'">'+
     (palette?'<i style="background:'+palette[i]+'"></i>':txt)+'</button>'
   }).join('');
   return '<fieldset class="pick pick-'+k+'"><legend>'+titles[k]+(palette?'<em id="value-'+k+'">'+escaped(label(k))+'</em>':'')+'</legend>'+
    '<div class="'+(palette?'palette':'options')+(k==='wear'?' stack':'')+'">'+cells+'</div></fieldset>'
  }
  function slider(k){
   const [lo,hi]=T.specs[k],num=p[k],caption=escaped(T.caps[k]),suffix=unit(k);
   const fill=((num-lo)*100/(hi-lo)).toFixed(3);
   return '<div class="range" data-parameter="'+k+'"><label for="slide-'+k+'">'+caption+'</label>'+
    '<input class="track" id="slide-'+k+'" data-range="'+k+'" type="range" min="'+lo+'" max="'+hi+'" step="1" value="'+num+'" style="--fill:'+fill+'%" aria-valuetext="'+num+suffix+'">'+
    '<span class="numberBox"><input id="value-'+k+'" type="number" data-number="'+k+'" min="'+lo+'" max="'+hi+'" step="1" inputmode="numeric" aria-label="'+caption+'数值'+(suffix?'（'+suffix+'）':'')+'" value="'+num+'">'+(suffix?'<small>'+suffix+'</small>':'')+'</span>'+
    '<button class="resetOne" type="button" data-reset="'+k+'" title="恢复'+caption+'为 '+baseline[k]+'" aria-label="恢复'+caption+'为 '+baseline[k]+'"><svg aria-hidden="true" viewBox="0 0 20 20"><path d="M4.1 8a6.1 6.1 0 1 1 .8 5M4 3.8V8h4.2"/></svg></button></div>'
  }
  function presets(){
   return '<div class="faceSet"><div class="lineHead"><h2>组合脸型</h2><span>同时调整五官与肤妆</span></div>'+
    '<div class="looks" role="group" aria-label="组合脸型">'+T.presets.map(({name,hint},i)=>
     '<button type="button" class="look" data-preset="'+i+'" aria-pressed="'+(i===preset)+'" aria-label="'+escaped(name)+' · '+escaped(hint)+'" title="'+escaped(hint)+'">'+
      sketch(i)+'<span><strong>'+escaped(name)+'</strong><small>'+escaped(hint.split(' · ')[0])+'</small></span></button>').join('')+
    '</div><p class="presetHint" id="presetHint" aria-live="polite">'+presetNote()+'</p></div>'
  }
  function presetNote(){
   return preset<0?'保留姓名、体型、肤色和穿搭。可随时撤销。':T.presets[preset].hint
  }
  function updatePresets(){
   if(tab!==1)return;
   activePreset();
   for(const b of host.querySelectorAll('[data-preset]'))b.setAttribute('aria-pressed',String(+b.dataset.preset===preset));
   if($('presetHint'))$('presetHint').textContent=presetNote()
  }
  function section(i){
   const [title,keys]=groups[tab][1][i];
   return '<section class="part" aria-label="'+title+'"><div class="lineHead"><h2>'+title+'</h2>'+
    '<button type="button" class="partVary" data-vary="'+i+'" title="只随机'+title+'" aria-label="只随机'+title+'">'+
     '<svg aria-hidden="true" viewBox="0 0 20 20"><path d="M3 6h2.1c3.5 0 5.5 8 9.1 8H17m-3 3 3-3-3-3M3 14h2.1c1.2 0 2.1-1 3-2m4-5c.8-.7 1.3-1 2.2-1H17m-3-3 3 3-3 3"/></svg>随机</button></div>'+
    '<div class="partControls">'+keys.map(k=>T.labels[k]?buttons(k):slider(k)).join('')+'</div></section>'
  }
  function identity(){
   return '<div class="nameBlock"><label class="editName" for="alias">角色名</label>'+
    '<div class="names"><input id="alias" maxlength="28" aria-describedby="errorName" autocomplete="off" spellcheck="false" placeholder="输入名字">'+
    '<button type="button" id="rename">换名</button></div><div id="errorName" role="alert"></div></div>'
  }
  function show(keepScroll=true){
   const offset=keepScroll?host.scrollTop||0:positions[tab];
   if(tab===1)activePreset();
   host.setAttribute('aria-labelledby','editTab-'+tab);
   for(const b of tabs.querySelectorAll('[data-tab]')){
    const selected=+b.dataset.tab===tab;
    b.setAttribute('aria-selected',String(selected));
    b.tabIndex=selected?0:-1
   }
   const count=fields[tab].filter(numeric).length;
   $('sectionTitle').textContent=tab===0?'人物设定':tab===5?'发型与衣装':count+' 项细调';
   $('sectionTitle').setAttribute('data-scroll-hint',tab===1&&offset<32?'true':'false');
   $('varyGroup').title='只随机'+groups[tab][0]+'页的选项';
   $('varyGroup').setAttribute('aria-label','局部随机 · '+groups[tab][0]);
   host.innerHTML=(tab===0?identity():tab===1?presets():'')+
    groups[tab][1].map((_,i)=>section(i)).join('')+
    '<div class="editorEnd">'+(tab===0?'<button type="button" data-jump="1">细调五官 →</button>':'')+
     '<button type="button" id="redJacket" title="更换为红黑夹克和背包，保留面部和发型">红黑行装预设</button></div>'+
    '<p class="editorNote">'+advice[tab]+'</p>';
   if($('alias'))$('alias').value=p.name;
   host.scrollTop=offset;heading()
  }
  function select(n,focus=false){
   if(!isTab(n))return;
   endDrag();end();positions[tab]=host.scrollTop||0;tab=n;show(false);options.tab?.(n);
   if(focus)$('editTab-'+tab)?.focus?.({preventScroll:true})
  }
  function syncNumber(k,editing=false){
   const [lo,hi]=T.specs[k],n=p[k],range=$('slide-'+k),value=$('value-'+k);
   if(range){
    range.value=String(n);range.style?.setProperty('--fill',((n-lo)/(hi-lo)*100)+'%');
    range.setAttribute('aria-valuetext',n+unit(k))
   }
   if(value&&!editing)value.value=String(n)
  }
  // The canvas owns the pointer and camera. Reveal the named controls by
  // scrolling the editor alone, without focusing them or reframing the face.
  function beginDrag(keys){
   if(!Array.isArray(keys)||keys.length<1||keys.length>2||new Set(keys).size!==keys.length)return false;
   const selected=[...keys];
   if(!selected.every(k=>T.facialKeys.includes(k)))return false;
   const group=fields.findIndex(list=>selected.every(k=>list.includes(k)));
   if(group<0)return false;
   endDrag();end();ticket++;
   if(tab!==group){positions[tab]=host.scrollTop||0;tab=group;show(false)}
   const rows=Array.from(host.querySelectorAll('[data-parameter]'));
   const controls=selected.map(k=>rows.find(r=>r.dataset.parameter===k));
   controls.forEach((row,i)=>row?.setAttribute('data-drag',i?'secondary':'primary'));
   const primary=controls[0]||$('slide-'+selected[0]);
   const region=host.getBoundingClientRect?.(),target=primary?.getBoundingClientRect?.();
   if(region&&target&&region.bottom>region.top){
    const margin=8;
    if(target.top<region.top+margin||target.bottom>region.bottom-margin){
     const center=(target.top+target.bottom-region.top-region.bottom)/2;
     host.scrollTop=Math.max(0,host.scrollTop+center)
    }
   }
   direct={keys:selected,controls,start:copy()};
   return Object.fromEntries(selected.map(k=>[k,p[k]]))
  }
  function drag(values){
   if(!direct||!values||typeof values!=='object'||Array.isArray(values))return false;
   let first=null;
   for(const k of direct.keys){
    if(!Object.hasOwn(values,k)||!Number.isFinite(values[k]))continue;
    const n=Math.max(0,Math.min(100,Math.round(values[k])));
    if(p[k]===n)continue;
    p[k]=n;syncNumber(k);first??=k
   }
   if(!first)return false;
   // Notify once per pointer sample, after both axes have been applied.
   updatePresets();syncHistory();changed(first);return true
  }
  function endDrag(cancel=false){
   if(!direct)return false;
   const {start,keys,controls}=direct;direct=null;end();
   for(const row of controls)row?.removeAttribute('data-drag');
   const first=keys.find(k=>p[k]!==start[k]);
   // History remains intact during preview, including a prior redo branch.
   if(first&&cancel){
    for(const k of keys){p[k]=start[k];syncNumber(k)}
    updatePresets()
   }else if(first)push(start);
   syncHistory();
   if(first&&cancel)changed(first);
   return !!first&&!cancel
  }
  function change(k,n,session=null){
   endDrag();
   if(!Object.hasOwn(T.specs,k)||!Number.isInteger(n))return;
   const [lo,hi]=T.specs[k];
   if(n<lo||n>hi||k==='wear'&&!n&&p.frame||p[k]===n)return;
   mark(session);p[k]=n;if(p.frame&&p.wear===0)p.wear=1;
   if(T.labels[k]){
    for(const btn of host.querySelectorAll('[data-pick="'+k+'"]'))btn.setAttribute('aria-pressed',String(+btn.dataset.n===n));
    if($('value-'+k))$('value-'+k).textContent=label(k)
   }else{
    syncNumber(k,session==='number-'+k);
    if(tab===1&&preset>=0)updatePresets()
   }
   heading();changed(k)
  }
  function load(v,from='整套'){
   const next=T.upgrade(v);end();
   replace(next,from)
  }
  function vary(keys){
   if(!keys?.length)return;
   const q=T.vary(live(),keys,seed());q.name=p.name;replace(q,keys[0]);
   status('已随机调整'+(keys===fields[tab]?groups[tab][0]:groups[tab][1].find(([,list])=>list===keys)?.[0]||'所选部分'))
  }
  function presetAt(i){
   if(!T.presets[i])return;
   const q=T.preset(live(),i);q.name=p.name;replace(q,'脸型预设');
   status(T.presets[i].name+' · '+T.presets[i].hint)
  }
  function defaults(){
   const q=copy();
   for(const k of fields[tab])q[k]=baseline[k];
   if(q.frame&&q.wear===0)q.wear=1;
   replace(q,fields[tab][0]);status('已重置'+groups[tab][0]+'页')
  }
  function setName(name,group=false){
   if(p.name===name)return;
   mark(group?'alias':null);p.name=name;heading();changed('name')
  }
  function numberInput(target,commit=false){
   const k=target.dataset.number;if(!numeric(k))return;
   const n=Number(target.value),[lo,hi]=T.specs[k];
   if(target.value!==''&&Number.isFinite(n)){
    if(commit)change(k,Math.max(lo,Math.min(hi,Math.round(n))),'number-'+k);
    else if(Number.isInteger(n)&&n>=lo&&n<=hi)change(k,n,'number-'+k)
   }
   if(commit){target.value=String(p[k]);if(tab===1)updatePresets();end()}
  }
  tabs.innerHTML=groups.map(([title],i)=>'<button type="button" role="tab" id="editTab-'+i+'" aria-controls="sliders" data-tab="'+i+'" aria-selected="'+(i===tab)+'" tabindex="'+(i===tab?0:-1)+'">'+title+'</button>').join('');
  tabs.onclick=e=>{const b=e.target.closest('[data-tab]');if(b)select(+b.dataset.tab)};
  tabs.onkeydown=e=>{
   if(!['ArrowRight','ArrowLeft','Home','End'].includes(e.key))return;
   e.preventDefault();select(e.key==='Home'?0:e.key==='End'?groups.length-1:(tab+(e.key==='ArrowRight'?1:-1)+groups.length)%groups.length,true)
  };
  host.addEventListener('input',e=>{
   const target=e.target,k=target.dataset.range;
   if(k&&numeric(k))change(k,Number(target.value),'range-'+k);
   else if(target.dataset.number)numberInput(target);
   else if(target.id==='alias'&&!e.isComposing)setName(target.value.trim().normalize('NFC'),true)
  });
  host.addEventListener('scroll',()=>{
   const hint=tab===1&&host.scrollTop<32;
   $('sectionTitle').setAttribute('data-scroll-hint',String(hint))
  },{passive:true});
  host.addEventListener('compositionend',e=>{
   if(e.target.id==='alias')setName(e.target.value.trim().normalize('NFC'),true)
  });
  const finish=e=>{
   if(e.target.dataset.number)numberInput(e.target,true);
   else{
    if(e.target.dataset.range&&tab===1)updatePresets();
    end()
   }
  };
  host.addEventListener('change',finish);
  host.addEventListener('focusout',finish);
  for(const event of ['pointerup','pointercancel','keyup'])host.addEventListener(event,e=>{
   if(e.target.dataset.range)end()
  });
  host.onclick=e=>{
   const b=e.target.closest('button');if(!b||b.disabled)return;
   const d=b.dataset;
   if(d.pick)change(d.pick,+d.n);
   else if(d.preset!==undefined)presetAt(+d.preset);
   else if(d.jump!==undefined)select(+d.jump,true);
   else if(d.vary!==undefined)vary(groups[tab][1][+d.vary]?.[1]);
   else if(d.reset&&numeric(d.reset))change(d.reset,baseline[d.reset]);
   else if(b.id==='rename'){
    const next=T.given(seed(),p.frame);setName(next);$('alias').value=p.name
   }else if(b.id==='redJacket'){
    const v=copy();
    for(const k of ['coat','wear','detail','audio','pack'])v[k]=baseline[k];
    if(v.frame)v.wear=1;
    replace(v,'wear');status('已换上红黑夹克与背包')
   }
  };
  $('undoEdit').onclick=()=>history(false);$('redoEdit').onclick=()=>history(true);
  $('varyGroup').onclick=()=>vary(fields[tab]);$('defaults').onclick=defaults;
  $('randomize').onclick=()=>load(T.random(seed(),{style:p.style}),'随机');
  $('previous').disabled=!T.last();
  $('previous').onclick=()=>{
   const q=T.last();if(q){load(q,'上次造型');status('已载入本机上次确认的角色')}
  };
  document.addEventListener?.('keydown',e=>{
   if(e.isComposing||e.altKey||!(e.ctrlKey||e.metaKey))return;
   if(e.target?.isContentEditable||['text','number','search','password'].includes(e.target?.type))return;
   const key=e.key?.toLowerCase();
   if(key!=='z'&&key!=='y')return;
   e.preventDefault();history(e.shiftKey||key==='y')
  });
  $('exportCard').onclick=()=>{
   endDrag();
   if(!sealed())return;
   const blob=new Blob([JSON.stringify(T.copy(p),null,2)],{type:'application/json'});
   const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='百年行旅-角色卡-'+p.name+'.json';
   a.click();setTimeout(()=>URL.revokeObjectURL(a.href),12000)
  };
  $('importCard').onclick=()=>{endDrag();$('openCard').click()};
  $('openCard').onchange=async e=>{
   const f=e.target.files?.[0];e.target.value='';if(!f)return;
   const job=++ticket;
   try{
    if(f.size>4096)throw Error();
    const v=JSON.parse(await f.text());
    if(job!==ticket)return;
    load(v,'导入');status('已载入角色卡')
   }catch{if(job===ticket)status('无法读取，请选择本游戏导出的有效角色卡。')}
  };
  $('use').onclick=()=>{endDrag();if(sealed())options.apply(T.copy(p))};
  show(false);return {load,beginDrag,drag,endDrag,get current(){return p}}
 }
 return {mount}
})();
