'use strict';
const CharacterEditor=(()=>{
 const T=TravelerProfile;
 const groups=[
  ['身份',['frame','style','age','height','build']],
  ['五官',['face','chin','eyes','tilt','space','nose','mouth','brow']],
  ['发妆',['skin','iris','hair','tint']],
  ['穿搭',['coat','wear','detail','pack','audio']]
 ];
 const titles={frame:'体型',style:'面部风格',skin:'肤色',iris:'瞳色',hair:'发式',tint:'发色',coat:'夹克配色',wear:'内搭与下装',detail:'衣襟图样',pack:'行囊',audio:'头戴设备'};
 const $=id=>document.getElementById(id);
 function mount(initial,options){
  let p=T.copy(initial),tab=0;
  const sealed=()=>T.valid(p);
  const label=k=>T.labels[k][p[k]];
  const format=k=>p[k]+(k==='height'?' cm':k==='age'?' 岁':'');
  const heading=()=>{
   $('characterName').textContent=sealed()?p.name:'无名客';
   $('brief').textContent=label('style')+'　/　'+p.age+' 岁　/　'+p.height+' cm';
   $('use').disabled=$('exportCard').disabled=!sealed();
   $('previous').disabled=!T.last();
   if($('errorName'))$('errorName').textContent=sealed()?'':'请输入 1–14 个字的角色名'
  };
  function buttons(k){
   const palette=T.palette(k),rows=T.labels[k];
   const cells=rows.map((v,i)=>{
    if(k==='wear'&&!i&&p.frame)return '';
    return '<button type="button" data-pick="'+k+'" data-n="'+i+'" aria-label="'+titles[k]+' · '+v+'" aria-pressed="'+(p[k]===i)+'" title="'+v+'">'+
     (palette?'<i style="background:'+palette[i]+'"></i>':v)+'</button>'
   }).join('');
   return '<fieldset><legend>'+titles[k]+(palette?'<em id="value-'+k+'">'+label(k)+'</em>':'')+'</legend>'+
    '<div class="'+(palette?'palette':'options')+(k==='wear'?' stack':'')+'">'+cells+'</div></fieldset>'
  }
  const slider=k=>'<label class="range" for="slide-'+k+'">'+T.caps[k]+'<output id="value-'+k+'">'+format(k)+'</output>'+
   '<input id="slide-'+k+'" data-range="'+k+'" type="range" min="'+T.specs[k][0]+'" max="'+T.specs[k][1]+'" value="'+p[k]+'"></label>';
  function show(){
   $('methods').innerHTML=groups.map(([t],i)=>'<button data-tab="'+i+'" aria-pressed="'+(i===tab)+'">'+t+'</button>').join('');
   $('sliders').innerHTML=(tab===0?'<label class="editName" for="alias">角色名</label><div class="names"><input id="alias" maxlength="28" autocomplete="off" spellcheck="false" placeholder="输入名字"><button id="rename" title="随机生成角色名">换名</button></div><div id="errorName" role="alert"></div>':'')+
    groups[tab][1].map(k=>T.labels[k]?buttons(k):slider(k)).join('')+
    '<div class="editorEnd"><button id="defaults">重置本页</button><button id="redJacket">红黑行装预设</button></div>';
   if($('alias'))$('alias').value=p.name;
   $('sliders').scrollTop=0;heading()
  }
  function change(k,n){
   p[k]=n;
   if(p.frame===1&&p.wear===0)p.wear=1;
   if(T.labels[k]){
    for(const btn of $('sliders').querySelectorAll('[data-pick="'+k+'"]'))btn.setAttribute('aria-pressed',String(+btn.dataset.n===n));
    if($('value-'+k))$('value-'+k).textContent=label(k)
   }else if($('value-'+k))$('value-'+k).textContent=format(k);
   heading();options.changed(p,k)
  }
  function load(v,from='整套'){
   p=T.copy(v);show();options.changed(p,from)
  }
  $('methods').onclick=e=>{
   const b=e.target.closest('[data-tab]');if(!b)return;
   tab=+b.dataset.tab;show();options.tab(tab)
  };
  $('sliders').addEventListener('input',e=>{
   const k=e.target.dataset.range;
   if(k)change(k,Number(e.target.value));
   else if(e.target.id==='alias'){p.name=e.target.value.trim().normalize('NFC');heading()}
  });
  $('sliders').onclick=e=>{
   const b=e.target.closest('button');if(!b)return;
   if(b.dataset.pick)change(b.dataset.pick,+b.dataset.n);
   else if(b.id==='rename'){
    p.name=T.given(T.newSeed(),p.frame);$('alias').value=p.name;heading()
   }else if(b.id==='defaults'){
    const ref=T.reference(T.newSeed());
    for(const k of groups[tab][1])p[k]=ref[k];
    if(p.frame===1&&p.wear===0)p.wear=1;
    show();options.changed(p,'重置')
   }else if(b.id==='redJacket'){
    const v=T.reference(T.newSeed());
    if(sealed())v.name=p.name;
    load(v,'预设');options.status('已换上红黑夹克与背包')
   }
  };
  $('randomize').onclick=()=>load(T.random(T.newSeed(),{style:p.style}));
  $('previous').onclick=()=>{
   const q=T.last();if(q){load(q);options.status('已载入本机上次确认的角色')}
  };
  $('exportCard').onclick=()=>{
   if(!sealed())return;
   const blob=new Blob([JSON.stringify(T.copy(p),null,2)],{type:'application/json'});
   const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='百年行旅-角色卡-'+p.name+'.json';
   a.click();setTimeout(()=>URL.revokeObjectURL(a.href),12000)
  };
  $('importCard').onclick=()=>$('openCard').click();
  $('openCard').onchange=async e=>{
   const f=e.target.files[0];e.target.value='';if(!f)return;
   try{
    if(f.size>4096)throw Error();
    load(JSON.parse(await f.text()),'导入');options.status('已载入角色卡')
   }catch{options.status('无法读取，请选择本游戏导出的有效角色卡。')}
  };
  $('use').onclick=()=>{if(sealed())options.apply(T.copy(p))};
  show();return {load,get current(){return p}}
 }
 return {mount}
})();
