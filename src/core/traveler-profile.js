'use strict';
// Canonical, portable character sheet. Names never enter the visual cache
// key or any research row. Ranges are enforced on every save/import.
const TravelerProfile=(()=>{
 const specs={
  style:[0,1],frame:[0,1],age:[18,45],height:[155,192],build:[0,100],
  face:[0,100],chin:[0,100],eyes:[0,100],tilt:[0,100],space:[0,100],
  nose:[0,100],mouth:[0,100],brow:[0,100],skin:[0,5],iris:[0,5],
  hair:[0,4],tint:[0,5],coat:[0,5],wear:[0,2],pack:[0,1],audio:[0,1],detail:[0,2]
 };
 const keys=Object.keys(specs);
 const colors={
  skin:['#f5cfbd','#edc1af','#deb39b','#cf9876','#a77253','#704939'],
  iris:['#482a20','#301e19','#925531','#48605a','#59718b','#68624e'],
  tint:['#141417','#372722','#51352d','#783e2d','#4c4148','#9f998d'],
  coat:['#a2282d','#205f5d','#365681','#845447','#5b3f68','#343337']
 };
 const labels={
  style:['写实','动漫'],frame:['女','男'],skin:['瓷白','暖杏','蜜桃','小麦','暖棕','深棕'],
  iris:['茶褐','墨棕','琥珀','松绿','湖蓝','榛灰'],hair:['齐肩微卷','耳下短发','披肩长发','利落短发','侧分卷发'],
  tint:['墨黑','黑茶','栗棕','红棕','烟紫','银灰'],coat:['朱红','孔雀青','靛蓝','栗色','黛紫','石墨黑'],
  wear:['短夹克与短裤','浅色内搭与长裤','深色内搭与长裤'],detail:['花枝','素面','织线'],
  pack:['轻装','背包'],audio:['无耳机','耳机']
 };
 const palette=key=>colors[key];
 const caps={face:'颧骨宽度',chin:'下颌轮廓',eyes:'眼睛大小',tilt:'眼尾角度',space:'眼距',nose:'鼻梁高度',mouth:'唇形宽度',brow:'眉弓高度',build:'体格',height:'身高',age:'开局年龄'};
 const names=['林','周','苏','谢','许','温','秦','夏','沈','柳','顾','罗','唐','徐','叶','贺','程','赵','黎','季','陆','高','钟','何','白','江','孟','乔','楚','闻','陈','邵'];
 const prefix=['予云清之雨熙知初怀若令沐映星南今景向昭一安千如婉晚亦宁月','怀承远修明仲予行景临时庭思元清昭书牧之云安以长知向允今沐'];
 const suffix=['岚溪宁辞瑶芷然雨禾玉棠青微意雪澜蔚柔夕笙羽禾珂桑书音霜桐','越竹山林川洲城行辰安舟白野朗珩昀礼明扬澈尧朔轩霖衡庭青初'];
 const nameValid=v=>typeof v==='string'&&v===v.trim()&&/^[\p{L}\p{M}\p{N}· -]{1,14}$/u.test(v)&&/[\p{L}\p{N}]/u.test(v);
 function cleanName(s){return Array.from(String(s||'').normalize('NFC').replace(/[^\p{L}\p{M}\p{N}· -]/gu,'')).slice(0,14).join('').trim()}
 function draw(seed){
  let k=seed>>>0;
  return ()=>{k=(k+0x6d2b79f5)>>>0;let t=Math.imul(k^(k>>>15),k|1);t^=t+Math.imul(t^(t>>>7),t|61);return ((t^(t>>>14))>>>0)/4294967296}
 }
 function given(seed,frame){
  const random=draw(seed^0xbc79d17e),pick=pool=>pool[Math.floor(random()*pool.length)];
  return pick(names)+(random()<.22?'':pick(prefix[frame]))+pick(suffix[frame])
 }
 function random(seed,options={}){
  const r=draw(seed),choose=n=>Math.floor(r()*n),range=(a,b)=>a+choose(b-a+1);
  const frame=options.frame===1||options.frame===0?options.frame:choose(2);
  const style=options.style===1?1:0;
  const p={version:1,name:given(seed,frame),style,frame,age:range(20,35),height:frame?range(169,189):range(158,178),
   build:range(25,78),face:range(21,75),chin:range(18,77),eyes:range(34,82),tilt:range(28,68),space:range(30,70),
   nose:range(27,78),mouth:range(28,75),brow:range(26,71),skin:[0,1,1,1,2,2,3,4,5][choose(9)],iris:[0,1,1,2,3,4,5][choose(7)],
   hair:frame?[3,3,3,3,3,1,4,0,2][choose(9)]:[0,0,0,2,1,4,3][choose(7)],tint:[0,0,0,1,1,2,3,4,5][choose(9)],
   coat:choose(6),wear:frame?1+choose(2):choose(3),pack:choose(2),audio:choose(2),detail:choose(3)};
  return p
 }
 function reference(seed){
  return {...random(seed,{frame:0}),height:174,build:50,age:25,face:50,chin:48,eyes:53,tilt:48,space:50,nose:50,
   mouth:49,brow:51,skin:1,iris:0,hair:0,tint:0,coat:0,wear:0,pack:1,audio:1,detail:0}
 }
 function valid(p){
  if(!p||typeof p!=='object'||Array.isArray(p)||Object.keys(p).length!==keys.length+2||p.version!==1||!nameValid(p.name))return false;
  if(!Object.hasOwn(p,'version')||!Object.hasOwn(p,'name'))return false;
  for(const k of keys){
   const v=p[k],[a,b]=specs[k];if(!Object.hasOwn(p,k)||!Number.isInteger(v)||v<a||v>b)return false
  }
  return !p.frame||p.wear!==0
 }
 function copy(p){
  if(!valid(p))throw Error('角色卡内容或版本不符。');
  const q={version:1,name:p.name};for(const k of keys)q[k]=p[k];return q
 }
 function newSeed(){return crypto.getRandomValues(new Uint32Array(1))[0]}
 function encode(p){return encodeURIComponent(JSON.stringify(copy(p)))}
 function decode(value){
  if(typeof value!=='string'||value.length>2400)return null;
  try{return copy(JSON.parse(decodeURIComponent(value)))}catch{return null}
 }
 function group(p){
  if(!valid(p))return null;
  const form=Math.min(2,Math.floor(p.face/34)),complexion=Math.floor(p.skin/2);
  return [p.style,3*p.frame+form,complexion*2+(p.chin>=50?1:0),p.hair,p.coat]
 }
 function visual(p){return p?keys.map(k=>p[k].toString(36)).join('-'):'legacy'}
 const profileKey='hundred-years/character/v1';
 function save(p,storage){
  try{(storage||localStorage).setItem(profileKey,JSON.stringify(copy(p)));return true}catch{return false}
 }
 function last(storage){
  try{return copy(JSON.parse((storage||localStorage).getItem(profileKey)))}catch{return null}
 }
 function assert(p){if(!valid(p))throw Error('角色卡内容或版本不符。');return copy(p)}
 const kitKey=p=>!p?'original':[p.pack,p.detail,p.coat].join('.');
 const bodyKey=p=>!p?'original':[p.wear,p.frame].join('.');
 const headKey=p=>!p?'original':[p.style,p.audio,Number(p.hair===3)].join('.');
 function drawPiece(g,part,lod,p){
  if(part===0)return buildTravelerBody(g,lod,p);
  if(part===1)return buildTravelerGear(g,lod,p);
  if(!p?.style&&p)return buildNaturalHead(g,lod,p);
  return buildTravelerHead(g,lod,p)
 }
 return {specs,colors,labels,caps,keys,palette,random,reference,copy,assert,valid,given,nameValid,cleanName,newSeed,encode,decode,group,visual,save,last,
  drawPiece,kitKey,bodyKey,headKey,modern:c=>c?.mode==='body'&&(c.avatar==='yao'||c.avatar==='custom'&&valid(c.character)||c.avatar==='workshop'&&typeof LocalAvatar!=='undefined'&&LocalAvatar.valid(c.localLook))}
})();
