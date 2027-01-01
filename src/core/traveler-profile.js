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
 // Version 1 is preserved verbatim on replay. Version 2 only adds
 // bounded, local appearance values. See upgrade() for legacy defaults.
 const legacyKeys=Object.freeze(Object.keys(specs));
 const advanced={
  faceLength:'脸部长度',temple:'太阳穴饱满度',cheekHeight:'颧骨高度',cheekVolume:'面颊饱满度',
  midDepth:'中面部前凸',jawAngle:'下颌角外展',chinLength:'下巴长度',chinDepth:'下巴前凸',forehead:'额头弧度',chinWidth:'下巴宽度',
  eyeWidth:'眼裂宽度',eyeHeight:'眼位高低',eyeDepth:'眼窝深度',innerCorner:'内眼角高度',lidFold:'上睑褶皱',lowerLid:'卧蚕饱满度',
  irisSize:'虹膜大小',browArch:'眉峰高度',browLength:'眉毛长度',browWeight:'眉毛浓度',
  noseWidth:'鼻梁宽度',noseTip:'鼻尖前凸',noseLength:'鼻尖高低',noseWing:'鼻翼宽度',philtrum:'人中长度',
  lipUpper:'上唇厚度',lipLower:'下唇厚度',lipDepth:'嘴唇前凸',lipCurve:'嘴角弧度',cupid:'唇峰起伏',
  warmth:'肤色冷暖',blush:'颊色深浅',lipTint:'唇色浓度',roughness:'皮肤粗糙度',freckles:'雀斑密度',undereye:'眼下阴影',beard:'胡茬浓度',liner:'睫线浓度'
 };
 const advancedKeys=Object.freeze(Object.keys(advanced));
 for(const k of advancedKeys)specs[k]=[0,100];
 const keys=Object.freeze(Object.keys(specs));
 const facialKeys=Object.freeze(['face','chin','eyes','tilt','space','nose','mouth','brow',...advancedKeys]);
 // Coordinate the facial planes and features first. Small independent
 // variations around these coherent starting points give more natural
 // random characters than independently drawing every field uniformly.
 const looks=[
  ['清和','鹅蛋脸 · 杏眼 · 柔和唇峰',
   {face:50,chin:43,eyes:63,tilt:51,space:51,nose:57,mouth:55,brow:46,faceLength:49,cheekHeight:55,cheekVolume:57,
    midDepth:56,chinLength:45,chinDepth:55,chinWidth:48,forehead:55,eyeWidth:52,eyeHeight:48,eyeDepth:46,innerCorner:48,
    lidFold:49,lowerLid:57,irisSize:47,browArch:44,browWeight:44,noseWidth:44,noseTip:52,noseLength:55,noseWing:44,philtrum:42,
    lipUpper:54,lipLower:56,lipDepth:51,lipCurve:56,cupid:54,blush:54,lipTint:50,roughness:44,undereye:39}],
  ['疏影','窄长脸 · 眼尾上挑 · 高鼻梁',
   {face:37,chin:40,eyes:46,tilt:73,space:55,nose:75,mouth:47,brow:65,faceLength:79,temple:44,cheekHeight:75,
    cheekVolume:32,midDepth:55,jawAngle:35,chinLength:69,chinDepth:63,forehead:59,chinWidth:35,
    eyeWidth:67,eyeHeight:60,eyeDepth:72,innerCorner:34,lidFold:63,lowerLid:41,irisSize:38,
    browArch:72,browLength:65,browWeight:61,noseWidth:37,noseTip:64,noseLength:41,noseWing:37,philtrum:52,
    lipUpper:37,lipLower:44,lipDepth:43,lipCurve:41,cupid:66,warmth:36,blush:36,lipTint:65,liner:70}],
  ['圆月','圆脸 · 低眉 · 饱满面颊',
   {face:70,chin:57,eyes:67,tilt:41,space:61,nose:34,mouth:44,brow:39,faceLength:28,temple:66,cheekHeight:38,cheekVolume:81,
    midDepth:51,jawAngle:48,chinLength:29,chinWidth:71,chinDepth:38,forehead:68,eyeWidth:45,eyeHeight:44,eyeDepth:34,
    innerCorner:56,lidFold:33,lowerLid:72,irisSize:62,browArch:34,browLength:41,browWeight:39,noseWidth:59,noseTip:42,
    noseLength:66,noseWing:52,philtrum:38,lipUpper:64,lipLower:72,lipDepth:62,lipCurve:66,cupid:42,blush:68,undereye:35}],
  ['崇山','阔下颌 · 浓眉 · 深眼窝',
   {face:79,chin:79,eyes:40,tilt:44,space:49,nose:69,mouth:67,brow:39,faceLength:60,temple:63,cheekHeight:58,cheekVolume:33,
    midDepth:65,jawAngle:84,chinLength:54,chinWidth:79,chinDepth:71,forehead:39,eyeWidth:60,eyeDepth:79,
    eyeHeight:52,innerCorner:36,lidFold:45,lowerLid:57,irisSize:34,browArch:45,browLength:76,browWeight:80,
    noseWidth:67,noseTip:65,noseLength:46,noseWing:70,philtrum:65,lipUpper:46,lipLower:51,lipDepth:60,lipCurve:40,
    cupid:45,warmth:57,blush:34,lipTint:35,roughness:64,freckles:31,undereye:62,liner:39}],
  ['流云','心形脸 · 舒展眉眼 · 上扬唇角',
   {face:62,chin:31,eyes:54,tilt:58,space:69,nose:54,mouth:65,brow:54,faceLength:41,temple:68,cheekHeight:71,cheekVolume:64,
    midDepth:61,jawAngle:28,chinLength:51,chinDepth:53,chinWidth:29,forehead:61,eyeWidth:67,eyeHeight:47,eyeDepth:42,
    innerCorner:44,lidFold:61,lowerLid:65,irisSize:48,browArch:62,browLength:59,browWeight:46,noseWidth:55,noseTip:42,
    noseLength:60,noseWing:49,philtrum:41,lipUpper:63,lipLower:60,lipDepth:59,lipCurve:74,cupid:73,
    warmth:63,blush:64,lipTint:69,roughness:41,freckles:58,undereye:42,liner:60}],
  ['朔风','高颧骨 · 细长眼 · 清晰下颌',
   {face:52,chin:60,eyes:35,tilt:61,space:38,nose:65,mouth:59,brow:43,faceLength:68,temple:33,cheekHeight:82,
    cheekVolume:28,midDepth:44,jawAngle:63,chinLength:59,chinDepth:58,chinWidth:57,forehead:45,
    eyeWidth:69,eyeDepth:59,eyeHeight:65,innerCorner:38,lidFold:33,lowerLid:38,irisSize:43,browArch:52,browLength:71,browWeight:67,
    noseWidth:48,noseTip:69,noseLength:37,noseWing:56,philtrum:62,lipUpper:39,lipLower:47,lipDepth:46,lipCurve:48,cupid:64,
    warmth:42,blush:41,lipTint:42,roughness:60,freckles:41,undereye:58,liner:46}]
 ];
 const presets=Object.freeze(looks.map(([name,hint])=>Object.freeze({name,hint})));
 const defaults=Object.freeze({...Object.fromEntries(facialKeys.map(k=>[k,50])),freckles:18,beard:0,undereye:44,liner:46});
 function compose(p,index){
  if(!Number.isInteger(index)||!looks[index])throw RangeError('没有这套脸型。');
  return {...p,...defaults,...looks[index][2],beard:p.frame?(index===3?44:index===5?36:16):0}
 }
 function preset(p,index){return compose(upgrade(p),index)}
 const bound=(k,n)=>Math.max(specs[k][0],Math.min(specs[k][1],Math.round(n)));
 function vary(p,fields,seed){
  const q=upgrade(p),r=draw(seed^0xbfc8a3d5);
  for(const k of new Set(fields)){
   if(!Object.hasOwn(specs,k))continue;
   const [lo,hi]=specs[k];
   if(hi-lo<=8)q[k]=lo+(q[k]-lo+1+Math.floor(r()*(hi-lo)))%(hi-lo+1);
   else if(k==='beard'&&!q.frame)q[k]=0;
   else if(facialKeys.includes(k))q[k]=bound(k,50+(q[k]-50)*.74+(r()+r()-1)*39);
   else q[k]=bound(k,lo+r()*(hi-lo))
  }
  if(q.frame&&q.wear===0)q.wear=1;
  return q
 }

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
 const caps={face:'颧骨宽度',chin:'下颌轮廓',eyes:'眼睛开合',tilt:'眼尾角度',space:'眼距',nose:'鼻梁高度',mouth:'唇形宽度',brow:'眉弓高度',build:'体格',height:'身高',age:'开局年龄',...advanced};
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
  const p={version:2,name:given(seed,frame),style,frame,age:range(20,35),height:frame?range(169,189):range(158,178),
   build:range(25,78),face:range(21,75),chin:range(18,77),eyes:range(34,82),tilt:range(28,68),space:range(30,70),
   nose:range(27,78),mouth:range(28,75),brow:range(26,71),skin:[0,1,1,1,2,2,3,4,5][choose(9)],iris:[0,1,1,2,3,4,5][choose(7)],
   hair:frame?[3,3,3,3,3,1,4,0,2][choose(9)]:[0,0,0,2,1,4,3][choose(7)],tint:[0,0,0,1,1,2,3,4,5][choose(9)],
   coat:choose(6),wear:frame?1+choose(2):choose(3),pack:choose(2),audio:choose(2),detail:choose(3)};
  const index=(frame?[0,1,2,3,3,4,5,5]:[0,0,1,2,3,4,4,5])[choose(8)];
  const q=compose(p,index);
  for(const k of facialKeys){
   const spread=k==='freckles'||k==='beard'?23:k==='lipCurve'||k==='eyes'||k==='eyeHeight'?12:17;
   q[k]=bound(k,q[k]+(r()+r()-1)*spread)
  }
  if(!frame)q.beard=0;
  return q
 }
 function reference(seed){
  return compose({...random(seed,{frame:0}),height:174,build:50,age:25,
   skin:1,iris:0,hair:0,tint:0,coat:0,wear:0,pack:1,audio:1,detail:0},0)
 }
 function upgrade(p){
  const q=copy(p);
  if(p.version===1){
   q.version=2;
   for(const k of advancedKeys)q[k]=k==='beard'?(p.frame?38:0):defaults[k]
  }
  return q
 }
 function valid(p){
  if(!p||typeof p!=='object'||Array.isArray(p)||![1,2].includes(p.version)||!nameValid(p.name))return false;
  const fields=p.version===1?legacyKeys:keys;
  if(Object.keys(p).length!==fields.length+2)return false;
  if(!Object.hasOwn(p,'version')||!Object.hasOwn(p,'name'))return false;
  for(const k of fields){
   const v=p[k],[a,b]=specs[k];if(!Object.hasOwn(p,k)||!Number.isInteger(v)||v<a||v>b)return false
  }
  return !p.frame||p.wear!==0
 }
 function copy(p){
  if(!valid(p))throw Error('角色卡内容或版本不符。');
  const q={version:p.version,name:p.name};for(const k of p.version===1?legacyKeys:keys)q[k]=p[k];return q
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
 function visual(p){return p?(p.version===1?legacyKeys:keys).map(k=>p[k].toString(36)).join('-'):'legacy'}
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
 return {specs,colors,labels,caps,keys,legacyKeys,advancedKeys,facialKeys,presets,preset,vary,upgrade,palette,random,reference,copy,assert,valid,given,nameValid,cleanName,newSeed,encode,decode,group,visual,save,last,
  drawPiece,kitKey,bodyKey,headKey,modern:c=>c?.mode==='body'&&(c.avatar==='yao'||c.avatar==='custom'&&valid(c.character)||c.avatar==='workshop'&&typeof LocalAvatar!=='undefined'&&LocalAvatar.valid(c.localLook))}
})();
