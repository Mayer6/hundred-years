'use strict';
const $=id=>document.getElementById(id), esc=v=>String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])),fmt=n=>Number(n).toLocaleString('zh-CN',{maximumFractionDigits:2}),dist=(a,b)=>hypot(a.x-b.x,a.z-b.z);
portraitView.init();
const paths={
 arrow:'M3 12h18m-7-7 7 7-7 7',help:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9 9a3 3 0 1 1 4 2.8c-1 .4-1 1-1 2.2m0 3h.01',settings:'M3 6h9m4 0h5M3 12h3m4 0h11M3 18h11m4 0h3M12 4v4m-6 2v4m8 2v4',
 book:'M12 6Q7 3 2 5v14q6-2 10 1 4-3 10-1V5q-5-2-10 1v14',award:'M19 9a7 7 0 1 0-14 0 7 7 0 0 0 14 0M8 15 6 22l6-3 6 3-2-7m-7-6 2 2 4-4',pin:'M12 22S4 14 4 9a8 8 0 1 1 16 0c0 5-8 13-8 13M15 9a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
 hand:'m3 12 7-7 3 2 5-4 3 3-5 5 2 3-7 7-8-9M6 10l8 8',map:'m2 5 7-3 6 3 7-3v17l-7 3-6-3-7 3zM9 2v17m6-14v17',save:'M3 3h14l4 4v14H3zM7 3v6h9V3M7 21v-8h10v8',time:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 5v7l5 3',close:'M5 5l14 14M5 19 19 5',menu:'M3 6h18M3 12h18M3 18h18',jump:'M5 11l7-7 7 7M12 4v16',
 muted:'M2 9h4l6-5v16l-6-5H2zM16 9l6 6m0-6-6 6',sound:'M2 9h4l6-5v16l-6-5H2zM16 8q4 4 0 8M19 5q6 7 0 14',
 life:'M12 21 3 12C-2 5 7-1 12 6c5-7 14-1 9 6z',cash:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9 9h6v6H9z',food:'M2 11h20q-1 8-10 8T2 11M8 21h8M7 8q-2-2 0-5m5 5q-2-2 0-6m5 6q-2-2 0-5',people:'M15 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0M3 20q0-6 8-6t8 6M17 5q5 3 1 6m1 3q3 1 3 5',play:'M6 3 21 12 6 21z',pause:'M8 5v14M16 5v14'};
const icon=(id)=>'<svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+paths[id]+'"/></svg>';
document.querySelectorAll('[data-icon]').forEach(el=>el.innerHTML=icon(el.dataset.icon));
const eras={
 shang:['商末',-1050,'关中原野','渭水苍茫，聚落初成','乡村'],
 qin:['秦初',-220,'咸阳近郊','车同轨，书同文','乡村'],
 han:['东汉末',184,'关中长安','烽烟起，故人散','都城'],
 tang:['唐初',618,'长安里坊','春风又过长安城','都城'],
 song:['北宋末',1120,'京兆府','市声如潮，帆影入画','都城'],
 ming:['明初',1368,'关中府城','城郭新开，百业待兴','都城'],
 myth:['西游',618,'流沙河畔','云开万里，山海有灵','山林'],
 custom:['自定',1200,'无名聚落','此去无前例，落笔即山河','乡村']
};
const roles={random:'随机 · 身份隐藏',wild:'原始人',poor:'佃农',artisan:'匠人',merchant:'行商',official:'地方官',ruler:'君主'};
const dateY=y=>y<0?'前 '+(-y)+' 年':y+' 年', numSeed=()=>crypto.getRandomValues(new Uint32Array(1))[0],
 defaultW=Object.values(Sim.weights).map(x=>Math.round(x*100)), validW=w=>Array.isArray(w)&&w.length===9&&w.every(x=>Number.isInteger(x)&&x>=0&&x<=100)&&w.reduce((a,b)=>a+b,0)===100;
let custom={era:'tang',year:618,lat:34.26,lon:108.94,place:'长安里坊',mode:'soul',role:'random',memory:false,system:'翻译乡音、解释语境与礼仪',environment:'都城',seed:numSeed(),weights:defaultW};
// New saves are isolated from the old game even on the same origin. Read
// an old slot only when no new slot exists; never rewrite or delete it.
const key='hundred-years/v1/',saveKey='hundred-years/v2/',saveSlots=new Set(['auto','fork','one','two','three','rank']);
const slotKey=k=>(saveSlots.has(k)?saveKey:key)+k;
function hasSavedSlot(k){try{return localStorage.getItem(slotKey(k))!==null||saveSlots.has(k)&&localStorage.getItem(key+k)!==null}catch{return false}}
function legacySlot(k){try{
 if(!saveSlots.has(k)||localStorage.getItem(slotKey(k))===null)return null;
 const raw=localStorage.getItem(key+k);return raw===null?null:JSON.parse(raw)
}catch{return null}}
const read=(k,f=null)=>{try{
 const current=localStorage.getItem(slotKey(k));
 const raw=current===null&&saveSlots.has(k)?localStorage.getItem(key+k):current;
 return raw===null?f:JSON.parse(raw)??f
}catch{return f}};
const archiveMaxBytes=32*1024*1024;
const archiveBytes=text=>text.length*3<=archiveMaxBytes?null:new TextEncoder().encode(text).byteLength;
function archiveText(text){
 if(typeof text!=='string'||(archiveBytes(text)??0)>archiveMaxBytes)throw Error('轨迹超过 32 MiB；尚不支持此规模的便携备份');
 return text
}
// A local rendering preference. It never enters the simulation packet.
let humanStyle=read('humanStyle')==='natural'?'natural':'anime';
let localFootsteps=read('footsteps',true)!==false;
let sound=read('sound',false),audio=null,tipTime=0,saveProblem='',lastContactSave=0,savedContactCount=0,withdrawalRecovery=false;
function write(k,v){try{
 const text=JSON.stringify(v);if(saveSlots.has(k)&&k!=='rank')archiveText(text);
 // Web Storage setItem is atomic on quota failure; no deletion or eviction
 // of previous slots to make room. Do not claim success without readback.
 localStorage.setItem(slotKey(k),text);
 if(saveSlots.has(k)&&localStorage.getItem(slotKey(k))!==text)throw Error('写入后校验失败');
 return true
}catch{return false}}
function toast(str,ms=3400){$('toast').textContent=str;$('toast').hidden=false;clearTimeout(tipTime);tipTime=setTimeout(()=>$('toast').hidden=true,ms)}
function clickSound(high=false){
 if(!sound)return;
 try{audio??=new AudioContext();if(audio.state==='suspended')audio.resume();
 const osc=audio.createOscillator(),amp=audio.createGain(),t=audio.currentTime;
 osc.type='sine';osc.frequency.setValueAtTime(high?760:365,t);osc.frequency.exponentialRampToValueAtTime(high?609:145,t+.14);
 amp.gain.setValueAtTime(.00001,t);amp.gain.exponentialRampToValueAtTime(.068,t+.009);amp.gain.exponentialRampToValueAtTime(.00001,t+.38);
 osc.connect(amp).connect(audio.destination);osc.start();osc.stop(t+.4)
 }catch{sound=false}
}
function soundIcon(){document.querySelectorAll('.sound').forEach(el=>{el.innerHTML=icon(sound?'sound':'muted');el.title=sound?'关闭音效':'开启音效';el.setAttribute('aria-label',el.title);el.dataset.do='sound'})}
const btn=(doit,text,cls='outline',off=false)=>'<button class="'+cls+'" data-do="'+doit+'" '+(off?'disabled':'')+'>'+text+'</button>',
 chip=(cmd,text,active=false)=>btn(cmd,text,'chip'+(active?' active':'')),opt=(dict,val)=>Object.entries(dict).map(([id,name])=>'<option value="'+id+'" '+(val===id?'selected':'')+'>'+name+'</option>').join(''),
 block=t=>'<div class="block">'+t+'</div>',note=t=>'<p class="note">'+t+'</p>';
let state=null,level=null,gpu=null,cam,ops=[],speed=1,hour=9,modal='',focus=null,goal='grow',title='',keys={},stickX=0,stickY=0,nav=null,previousFocus,elapsed=0;
const skies={auto:'随日历',sun:'晴天',rain:'细雨',fog:'薄雾'};
let skyMode=Object.hasOwn(skies,read('skyMode','auto'))?read('skyMode','auto'):'auto';
let demo=false,strictTimeline=false,ambience=null,stepsTravelled=0,armRetraction=0,busy=false,conversation=null,portraitTime=0,glance=false,lantern=false,inspect=0,zoom=0,gait=0,hiddenUI=false;
let speechDuration=0,streets=null,slowPace=false,society=null;
// The save format stores the hour as a fraction. Timestamp differences
// use integral microseconds so 60/144/slow frames all cross the same second.
const CLOCK_RATES=Object.freeze([0,1,10,100,1000]); // legacy archive/lab only
const normalTimeline=()=>strictTimeline&&!demo;
const opLabel=(id,arg)=>id==='wait'?'时间流逝 '+arg+' 日':id==='live-start'?'开始事务':id==='live-complete'?'完成事务':Sim.actions[id]?.name||id;
const HOUR_US=3600000000, DAY_US=24*HOUR_US;
const secondOfDay=h=>Math.min(86399,Math.floor(Math.round(h*HOUR_US)/1000000));
function clockText(h){
 const sec=secondOfDay(h);
 return [floor(sec/3600),floor(sec/60)%60,sec%60].map(x=>String(x).padStart(2,'0')).join(':')
}
const nextMorning=(target,current)=>secondOfDay(target)<secondOfDay(current);
let calendarAnchor=null,calendarHidden=!!document.hidden,lastShown=-1;
function setAnchor(now=performance.now()){
 calendarAnchor=Math.round(now*1000)
}
function settleCalendar(now=performance.now()){
 const stamp=Math.round(now*1000);
 if(calendarAnchor===null){calendarAnchor=stamp;return}
 // A RAF timestamp can predate an input handler on the very same frame.
 if(stamp<=calendarAnchor)return;
 const dt=stamp-calendarAnchor;
 calendarAnchor=stamp;
 if(!state||busy||calendarHidden||modal||!speed||state.day>=Sim.END)return;
 const before=hour;
 const total=Math.round(hour*HOUR_US)+dt*(normalTimeline()?1:speed);
 const days=Math.min(Sim.END-state.day,floor(total/DAY_US));
 hour=state.day+days>=Sim.END?0:(total%DAY_US)/HOUR_US;
 if(days>0)apply('wait',days,true,before);
 if(normalTimeline()&&state?.liveAction&&!state.dead&&!modal)finishLiveAction()
}
function pauseForVisibility(hidden){
 if(hidden===calendarHidden)return;
 const now=performance.now();
 if(hidden)settleCalendar(now);
 calendarHidden=hidden;setAnchor(now);last=now;
 if(hidden){quiet();release();if(state)save('auto')}
}
const voices=makeResidentVoice();
function residentSpeech(f,line,kind='street',priority=1){
 if(!f||!line||!voices.status().enabled)return;
 voices.speak({id:f.id,text:line,traits:f.traits,seed:f.seed,kind,priority})
}
function stepControls(){
 return '<div class="flex wrap"><b>街坊脚步与衣声</b>'+btn('footsteps',localFootsteps?'跟随环境音效':'已关闭',
  'chip'+(localFootsteps?' active':''))+'</div>'+note(sound?'近处脚步的方向、音量与距离、地面和遮挡有关。':'右上角的音效开关已关闭，街坊脚步也已静音。')
}
function voiceControls(){
 const v=voices.status();
 return '<div class="flex wrap"><b>居民语音</b>'+
  btn('voice',v.enabled?'关闭居民语音':'开启居民语音','chip'+(v.enabled?' active':''),!v.available)+'</div>'+
  note(esc(v.reason)+(v.available?' · 只读游戏台词，音效另行控制。':''))
}
voices.onchange=()=>{
 if(modal==='menu'&&$('voiceSettings'))$('voiceSettings').innerHTML=voiceControls()
};
let detail=[.67,1,1.24].includes(read('quality'))?read('quality'):1;
function localWeather(s,h=hour){
 if(skyMode!=='auto'||!s)return skyMode;
 if(s.chronicle){
  const region=s===state&&cam&&level?.city?level.city.locate(cam.x,cam.z)?.region||0:0;
  return Chronicle.weather(s.config,s.day,h,region).sky
 }
 // Visual conditions do not consume the social simulation's random stream.
 if(s.shock?.type==='大旱')return 'sun';
 if(s.shock?.type==='洪涝'&&s.day%360<12)return 'rain';
 const n=hash(s.config.seed,Math.floor(s.day/3))%100;
 return s.day<3?'sun':n<18?'rain':n<29?'fog':'sun'
}
function quiet(stop=false){
 voices.stop();
 if(!ambience)return;
 if(stop){ambience.stop();ambience=null}
 else ambience.update({active:false})
}
function ambientFrame(scene,dt){
 if(!audio||!sound||!dt||!Stream.request('ambience'))return;
 try{
  ambience??=makeAmbience(audio);
  const velocity=abs(cam.vy)>.05?0:hypot(cam.vx,cam.vz);
  stepsTravelled+=dt*velocity;
  ambience.update({zone:scene.zone,hour,speed:velocity,steps:stepsTravelled,water:level.river(cam.x,cam.z),
   inside:scene.inside,wood:scene.wood,lantern,dt,
   residentAudio:localFootsteps,folks:level.folks,guideId:guideView.person()?.id,
   roomAt:level.roomAt,visible:level.canSee,riverAt:level.river,
   carts:level.traffic.vehicles,listener:cam,running:velocity>4.3,active:!modal&&!document.hidden,
   rain:scene.rain*(scene.sheltered?.32:1)})
 }catch(e){quiet(true);sound=false;soundIcon();toast('环境声不可用，可以继续行旅。')}
}
function framing(person=null){
 if(person!==conversation){if(conversation)voices.stop();portraitTime=0;portraitView.reset()}
 conversation=person;$('veil').classList.toggle('conversation',!!person);
 $('hud').classList.toggle('immersive',!!person||hiddenUI)
}
function resetView(){
 socialView.reset();gestureKind='';
 hiddenUI=glance=lantern=slowPace=false;armRetraction=inspect=zoom=gait=0;framing();viewButtons()
}
function viewButtons(){
 $('hud').classList.toggle('looking',glance);
 $('pace').setAttribute('aria-pressed',String(slowPace));
 $('pace').innerHTML=(slowPace?'慢走中':'慢走')+'<kbd>K</kbd>';
 for(const [key,on,a,b,hint] of [['glance',glance,'低头','抬头','V'],['lantern',lantern,'点灯','熄灯','L']]){
  $(key).innerHTML=(on?b:a)+'<kbd>'+hint+'</kbd>';$(key).setAttribute('aria-pressed',String(on))
 }
}
function popup(tag,kicker,heading,html,footer='',wide=false){
 if(!modal)previousFocus=document.activeElement;
 if(state&&lastShown!==secondOfDay(hour))hud();
 quiet();release();framing();$('toast').hidden=true;modal=tag;
 $('veil').hidden=false;$('panel').classList.toggle('wide',wide);
 $('kicker').textContent=kicker;$('heading').textContent=heading;
 $('content').innerHTML=html+'<p id="err" role="alert"></p>';$('content').scrollTop=0;$('pBottom').innerHTML=footer;
 $('dismiss').focus({preventScroll:true})
}
function closePanel(){
 if(withdrawalRecovery&&state)return;
 if(modal==='missingLook'||modal==='setup')AvatarLibrary.cancel();
 if(modal){last=performance.now();setAnchor(last)}
 streetInquiry.clear();framing();modal='';$('veil').hidden=true;$('content').replaceChildren();$('pBottom').replaceChildren();if(previousFocus?.isConnected)previousFocus.focus({preventScroll:true});if(state)hud()}
function release(){drag=null;keys={};stickX=stickY=0;$('knob').style.transform='';if(document.pointerLockElement)document.exitPointerLock()}
function home(skipSave=false){
 if(state&&!skipSave&&!save('auto')){
  if(!Research.allowed){
   withdrawalRecovery=true;
   popup('withdrawRecovery','研究已停止','未能保存本次进度',note('研究提交已停止，游戏暂停，原存档未被覆盖。请先导出当前轨迹，确认文件保存后可返回标题；或释放空间后重试保存。'),
    btn('export','导出当前进度','primary')+btn('home','重试保存并退出')+btn('leaveUnsaved','放弃未保存进度并退出','outline'));
  }
  return false;
 }
 withdrawalRecovery=false;
 if(Research.active)Research.flush().finally(()=>{if(!state)Research.stop()});
 Workbench.close();AvatarLibrary.set(null);AvatarLibrary.cancel();
 if(demo&&typeof location!=='undefined'&&location.hash&&typeof history!=='undefined'){
  try{history.replaceState(null,'',location.pathname+location.search)}catch{}
 }
 society?.dispose();society=null;worldPanel.reset();
 quiet(true);resetView();demo=false;strictTimeline=false;state=null;level=null;streets=null;gpu?.clear();speed=1;closePanel();$('hud').hidden=$('view').hidden=true;$('front').hidden=false;
 custom.seed=numSeed();front()
}
function front(){
 const c=custom;
 $('starting').innerHTML=icon('pin')+eras[c.era][0]+' · '+esc(c.place.length>9?c.place.slice(0,8)+'…':c.place)+'<small>'+dateY(c.year)+'</small>';
 $('summary').textContent=(c.mode==='body'?(c.avatar==='custom'?c.character.name+' · 身穿':c.avatar==='random'?'随机本体 · 身穿':c.avatar==='workshop'?'工坊本体 · 身穿':'身穿'):c.memory?'魂穿 · 继承记忆':'魂穿 · 零记忆')+'　/　'+(c.role==='random'?'随机身份':roles[c.role])+'　/　'+(Sim.preview(c.system).join('、')||'无')+'系统';
 $('verse').textContent=eras[c.era][3];
 $('rail').innerHTML=Object.entries(eras).map(([id,[name,y]])=>'<button class="era" data-do="era:'+id+'" aria-pressed="'+(c.era===id)+'"><b>'+name+'</b><small>'+(id==='custom'?'时空坐标':id==='myth'?'神话世界':dateY(y))+'</small></button>').join('');
 $('bookText').textContent=read('auto')?'继续行旅':'行旅存档';paint($('art'),c.era)
}
function choose(id){
 let [,year,place,,environment]=eras[id];custom={...custom,era:id,year,place,environment,lat:34.26,lon:108.94};front();
 if(id==='custom')setup()
}
function setup(){
 const c=custom;
 popup('setup','时空坐标  /  开局规则','自定开局',`
 <div class="formgrid">
 <label>时代模板<select id="era">${opt(Object.fromEntries(Object.keys(eras).map(id=>[id,eras[id][0]])),c.era)}</select></label>
 <label>年份 · 公元前填负数<input type="number" id="year" value="${c.year}" step="1"></label>
 <label>地点名称<input id="place" maxlength="20" value="${esc(c.place)}"></label>
 <label>环境<select id="env">${opt({都城:'都城 · 街市',乡村:'乡村 · 集镇',山林:'山林 · 荒野'},c.environment)}</select></label>
 <label>纬度（北为正）<input id="lat" type="number" step="any" value="${c.lat}"></label>
 <label>经度（东为正）<input id="lon" type="number" step="any" value="${c.lon}"></label>
 </div><p class="note" style="margin-top:7px">经纬度与种子共同决定地貌细节。采用架空聚落，无卫星数据。</p>
 <div id="eraPreview" class="block" aria-live="polite"></div>
 <h3>穿越者</h3><div class="formgrid">
 <label>穿越方式<select id="mode">${opt({soul:'魂穿 · 附身本地人',body:'身穿 · 本体入世'},c.mode)}</select></label>
 <label>身份<select id="role">${opt(roles,c.role)}</select></label>
 <label id="appearanceBox">角色造型<select id="appearance">${opt({random:'现代本体 · 随机',custom:'现代本体 · 自定义',workshop:'自制模型 · 本机造型包',period:'当世衣装'},c.avatar||(c.mode==='body'?'period':'random'))}</select></label>
 <label id="realName">角色名 · 留空随机<input id="playerName" placeholder="随机生成" autocomplete="off" maxlength="28" value="${esc(c.playerName||'')}"></label>
 <div id="lookNotes"></div>
 ${AvatarLibrary.panel()}
 <label>宿主记忆<select id="memory">${opt({'0':'从零开始','1':'继承记忆'},c.memory?'1':'0')}</select></label>
 <label>世界种子 <button class="warn" data-do="dice" type="button">换一个</button><input id="seed" type="number" value="${c.seed}"></label>
 </div>
 <h3>随身系统</h3><div class="row wrap">${['不带系统','语言礼仪','农业水利','医疗救护','工艺技术','航海贸易','政治外交'].map((label,i)=>chip('ability:'+i,label)).join('')}</div>
 <textarea rows="2" maxlength="180" id="system" aria-label="系统能力描述" placeholder="留空不带系统，或用一句话组合能力">${esc(c.system)}</textarea>
 <div id="preview" class="block"></div>
 ${note('离线关键词匹配，可组合八类能力。使用能力会积累经验，越多辅助，评分倍率越低。')}
 <details class="det"><summary>百年评分权重 · 总和需为 100%</summary>
 <div id="weights">${Object.keys(Sim.weights).map((t,i)=>'<label>'+t+' %<input type="number" value="'+c.weights[i]+'"></label>').join('')}</div>${chip('resetW','恢复默认')}</details>
 `,btn('close','取消')+btn('accept','确认设定','primary')+btn('begin','确认并入世','primary'));
 Workbench.init(c);
 const eraPreview=()=>{
  const el=$('eraPreview');if(!el||typeof EraWorld==='undefined')return;
  const y=Number($('year').value);if(!Number.isInteger(y)||!y){el.textContent='请输入有效年份。';return;}
  const t=EraWorld.describe({era:$('era').value,year:y,lat:Number($('lat').value),lon:Number($('lon').value)});
  el.innerHTML='<b>'+esc(t.phase?.name||(t.fiction?'架空时空':'此年份尚无完整考据'))+'</b>'+note(esc(t.phase?.history||'不套用其他时代历史'))+note(esc(t.land.name+' · '+t.land.pattern));
 };
 $('era').onchange=()=>{const [,y,place,,env]=eras[$('era').value];$('year').value=y;$('place').value=place;$('env').value=env;eraPreview()};
 for(const k of ['year','lat','lon'])$(k).oninput=eraPreview;eraPreview();
 $('system').oninput=preview;preview()
}
function preview(){
 const a=Sim.preview($('system').value);
 $('preview').innerHTML=a.length?a.map(id=>'<div><b>'+id+'</b>　'+Sim.effects[id]+'</div>').join(''):$('system').value.trim()?'未识别能力，确认后将无系统入世。':'无系统 · 只能靠自身经历学习。'
}
function confirmConfig(){
 const val=id=>$(id).value.trim(),num=id=>val(id)===''?NaN:Number(val(id)),weights=Array.from(document.querySelectorAll('#weights input'),el=>el.valueAsNumber);
 let c={era:val('era'),year:num('year'),place:val('place'),lat:num('lat'),lon:num('lon'),environment:val('env'),mode:val('mode'),role:val('role'),memory:val('mode')==='soul'&&val('memory')==='1',system:val('system'),seed:num('seed'),weights};
 Workbench.update(c,val('appearance'),val('playerName'));
 let msg=checkConfig(c,true);
 if(msg){$('err').textContent=msg;$('err').scrollIntoView({block:'nearest'});toast(msg);return false}
 custom=c;closePanel();front();return true
}
function checkConfig(c,draft=false){
 const inList=(o,x)=>typeof x==='string'&&Object.hasOwn(o,x);
 if(!c||!inList(eras,c.era)||!inList(roles,c.role)||!['body','soul'].includes(c.mode)||typeof c.memory!=='boolean'||!['都城','乡村','山林'].includes(c.environment))return '开局设定无效';
 if(c.avatar==='workshop'&&!LocalAvatar.valid(c.localLook))return '请导入或选择本机造型包。';
 if(['model','positions','indices','geometry','photos','frames','atlas','image','pixels','token','research'].some(k=>Object.hasOwn(c,k)))return '轨迹不能携带图片、原始模型或研究凭据';
 if(c.localLook!==undefined&&c.avatar!=='workshop')return '本体模型配置不符';
 if(c.avatar!==undefined&&(!TravelerProfile.modern(c)&&!(draft&&c.mode==='body'&&c.avatar==='random'))||
   c.character!==undefined&&c.avatar!=='custom'||c.playerName!==undefined&&c.avatar!==undefined&&c.avatar!=='workshop')return '穿越者外观与开局不符';
 if(c.playerName!==undefined&&!TravelerProfile.nameValid(c.playerName))return '角色名限 1–14 个字，可用中英文、数字和间隔号。';
 if(c.worldVersion!==undefined&&c.worldVersion!==1)return '世界模型版本不受支持';
 if(c.contextVersion!==undefined&&c.contextVersion!==1)return '时代背景版本不受支持';
 if(c.playRulesVersion!==undefined&&c.playRulesVersion!==1)return '玩法时序版本不受支持';
 if(!Number.isInteger(c.year)||!c.year||abs(c.year)>9999999)return '请输入非零整数年份，绝对值不超过 9999999';
 if(typeof c.place!=='string'||!c.place.trim()||c.place.length>20||typeof c.system!=='string'||c.system.length>180)return '请检查地点和系统描述长度';
 if(!Number.isFinite(c.lat)||abs(c.lat)>90||!Number.isFinite(c.lon)||abs(c.lon)>180)return '纬度范围 ±90，经度范围 ±180';
 if(!Number.isInteger(c.seed)||c.seed<0||c.seed>4294967295)return '种子需为 0 至 4294967295 之间的整数';
 if(!validW(c.weights))return '九项权重必须为非负整数，总和为 100';
 return ''
}
function guide(){
 popup('guide','游玩指南  /  离线沙盒','初入此世',`
 <p>你只有一生，世界却会走满一百年。你可以随处行走，靠做工换取钱粮，也可以开一块试田，看看几代人后有多少家学会新耕法。</p>
 <h3>如何行走</h3>${note('WASD 移动，K 切换慢走，Shift 奔跑，空格跳跃。拖动画面或按方向键环视，双击锁定鼠标，Esc 释放。手机用左侧摇杆，右侧拖动。走近人或物按 E，也可直接点互动提示。V 低头伸手，L 点灯，按住 Z 凝视，U 隐藏界面，Esc 恢复。身穿选择现代本体后，N 切换第一人称、跟随、回望和近照。在回望或近照中拖动绕看，按 O 可保存无界面留影。按 I 查天下、先知年表、人物和百万众生。唐初长安按 M 打开城坊图。按 T 可等到清晨、正午、黄昏或入夜。按 Esc 在菜单中切换晴雨和薄雾。')}
 <h3>怎样和居民打交道</h3>${note('Q 查看街坊，E 面对面交谈。输入一句话或点击话题，可打听近况、询问去处或回顾往事。离线规则识别有限。问话不会消耗天数，涉及行动时另行确认。白天问织工「织坊怎么走」，点击「请她带路」，跟着青绿色标记走。跟不上时她会先放慢脚步，拉开距离后停下等你。还可以问「刚才怎么停下了？」听她解释。读档后需要重新邀请。可以问路、作揖、求助或邀人同行。普通成人好感达到 5、卫士达到 18 才愿同行。R 呼喊，连喊或撞人会引起骚动。找当事人或卫士赔礼，可以让街坊散开。三级警觉时，卫士会追赶或在最后目击处搜查。待卫士走近，按 X 或点「当面解释」。熟人会记得几件往事。街坊相遇时会互相传话。展开「过往见闻」可区分亲历、目击与听说。交谈时按 Z 进入人物特写，左右拖动转身，滚轮切换景别。试玩中的「百年相簿」可以预览不同年份的同一户人家。')}
 <h3>人物与留影</h3>${note('交谈时按 Z 进入特写。拖动转身，滚轮切换取景。人物风格可以在 CG 动漫和写实之间切换，街景也会同步。斜阳、灯下和月下只调整镜头里的光线。「留影」保存纯画面，「竖幅」按 3∶4 重新取景。标题页的人物特写另有神态预览和百年相簿。点人物编号打开名册，可按姓名或职业选择街坊。')}
 <h3>两件街坊逸事</h3>${note('东街有一只红布货囊，可拾起、呼唤失主、当面交还。北市布摊附近按 Q 可介入追逐。按 R 报信，或跟着背绛红布卷的人跑，走到两米内对准他按 E 拦下。进入试玩路线可直接遇上这两件事。')}
 <h3>如何入户</h3>${note('沿着主街看向两侧，穿过敞开的木门便能进入民居和织坊。按 M 也可直达民居、渡口、驿亭或古树。前往田垄后按 E 开试田，可以等到作物拔节或成熟。场景随行程载入，下载版要保留完整的 src 目录。')}
 <h3>如何活下去</h3>${note('点「行动」或按 F，先观察身份、做工或开试田。每十天消耗 1 份口粮，安顿后每月获得口粮。原始人须开田，或学会乡音并赢得信任。用饭和休养恢复体力。')}
 <h3>如何改变历史</h3>${note('开试田 → 改良农具 → 授业 → 推广。建议先交谈几次建立信任。水渠与赈济降低灾年损失。打开功业查看同一场灾害下两条时间线的差异，转手所得的私财不计作社会增产。')}
 <h3>如何看见后世</h3>${note('M 舆图，T 时钟，J 纪事，C 功业，B 存档。正常旅程现实过 1 秒，游戏也过 1 秒；菜单及后台暂停时不能行动。耗时事务随自然时间完成，地图只标记道路，不瞬移。每月 30 日，每年 360 日。角色离世后才可一次推演剩余百年。历史分叉保留原本时间线。测试路线属于隔离实验，不计入正常功业。')}
 ${block(note('世界由本地算法生成，地貌、人物与灾变均为模拟。系统通过关键词解释指令。存档保存在当前浏览器，请导出备份再清除站点数据。'))}
 `,btn('close','知道了','primary'))
}
const startPos=()=>({x:0,z:13.5,y:1.58,yaw:-.13,pitch:-.065,vy:0,feet:0,vx:0,vz:0});
const signal=()=>demo?'试玩路线':state.day>=Sim.END?'百年已满':state.dead?'后世旁观':Sim.settled(state)?'已安顿':'未安顿';
function withScenes(names,label,activate){
 if(busy)return;
 if(names.every(Stream.loaded))return activate();
 settleCalendar();busy=true;quiet();release();$('loading').hidden=false;$('sceneTitle').textContent=label;
 $('loadText').textContent='准备山川与人物…';$('loadBar').value=2;
 return Stream.ensure(names,(fraction,key)=>{
  $('loadBar').value=3+fraction*94;
  $('loadText').textContent=({geometry:'生成形体',sky:'校准日月',people:'绘制面容',body:'整理衣袖',rooms:'布置室内',farm:'踏入田垄',forest:'铺开山野',harbor:'停船靠岸',town:'铺开街巷'}[key]||'装载场景')+' · '+Math.round(fraction*100)+'%'
 }).then(()=>activate()).catch(err=>{
  console.error(err);
  popup('loadError','场景未载入','无法进入此地',note('请检查网络连接，或确认已完整解压项目并保留 src 目录。')+block(esc(err.message)),btn('close','返回')+btn('retryScene','重试','primary'));
  retryScene=()=>withScenes(names,label,activate)
 }).finally(()=>{busy=false;$('loading').hidden=true;last=performance.now();setAnchor(last)})
}
let retryScene=null;
function enterGame(s,events=[],at=startPos(),name='初行',time=9,prefs={}){
 if(!StudyPanel.gate(()=>enterGame(s,events,at,name,time,prefs)))return;
 if(s.config.avatar==='workshop'&&!Object.hasOwn(prefs,'localModel')){
  return AvatarLibrary.resolve(s.config.localLook,row=>enterGame(s,events,at,name,time,{...prefs,localModel:row}))
 }
 const modules=Stream.initial(s.config,at);
 // A saved position inside a building needs its furniture collision data
 // before the position can be validated.
 if(abs(at.x)>4.5||abs(at.z)>24||prefs.residents)modules.push('rooms');
 return withScenes(modules,s.config.place,()=>activateGame(s,events,at,name,time,prefs))
}
function activateGame(s,events,at,name,time,prefs){
 if(!Research.permitted())return;
 if(!gpu){
  try{gpu=renderer($('view'))}catch(err){
   console.error(err);
   popup('unsupported','图形初始化','着色器未能启动',note('当前驱动未能编译此场景。请尝试更新浏览器或显卡驱动。')+block(esc(err.message.slice(0,330))),btn('close','返回'));return
  }
  if(!gpu){popup('unsupported','图形支持','需要 WebGL 2',note('当前浏览器未提供 WebGL 2。请启用浏览器硬件加速后重新打开，或换用新版 Chrome、Edge、Firefox 或 Safari。'),btn('close','返回'));return}
 }
 const timeline=createStreetHistory(prefs.street,events,s.config.environment,s.config.seed);
 let position={...startPos(),...at};
 const prepare=()=>{
  const next=world(gpu,s,events);
  next.city?.setHour(time);
  if(prefs.opening&&next.city?.get(prefs.opening)&&!next.city.denied(prefs.opening,time)){
   const {x,z,yaw,pitch}=next.city.get(prefs.opening);position={...startPos(),x,z,yaw,pitch}
  }
  if(prefs.residents&&!next.residents.restore(prefs.residents))throw Error('居民记录无效');
  if(!next.recollections.restore(prefs.recollections))throw Error('居民往事无效');
  if(prefs.lost&&!next.lost.restore(prefs.lost))throw Error('失物记录无效');
  if(prefs.pursuit&&!next.pursuit.restore(prefs.pursuit))throw Error('追踪记录无效');
  if(prefs.route===7)next.lost.act('start',position);
  if(prefs.route===8)next.pursuit.act('start',position);
  if(prefs.view>=2&&TravelerProfile.modern(s.config)){
   // Frame the arrival with the market behind the traveller. The body
   // looks south while a north-facing lens views her from the main aisle.
   position.yaw=PI-.071;position.pitch=0;
   if(prefs.opening==='w1-4'||prefs.opening==='w8-4')position.z-=10
  }
  position.feet=next.floorAt(position.x,position.z);
  if(next.collides(position.x,position.z,position.feet))position=startPos();
  position.pitch=clamp(position.pitch,-1.34,1.34);
  next.pursuit.tick({camera:position,t:0,hour:time});
  next.residents.tick({camera:position,t:0,hour:time,rain:localWeather(s,time)==='rain'});
  return next
 };
 const next=gpu.stage?gpu.stage(prepare):prepare();
 quiet(true);stepsTravelled=0;resetView();demo=prefs.trial===true;strictTimeline=!demo&&(s.config.playRulesVersion===1||prefs.strict===true);
 state=s;ops=events;streets=timeline;cam=position;level=next;speed=s.day===Sim.END||normalTimeline()&&s.dead?0:normalTimeline()?1:prefs.speed??1;
 hour=time;nav=null;goal=prefs.goal??'grow';elapsed=0;title=name;
 society?.dispose();worldPanel.reset();
 if(demo)Research.stop();else Research.activate();
 if(!demo&&prefs.confirmedLook&&s.config.avatar==='custom')Research.shape(s.config.character);
 AvatarLibrary.set(prefs.localModel);Workbench.bind(s.config);

 society=makeWorldSociety(s,next.folks,events,()=>hour,{contacts:prefs.contacts});
 lastContactSave=performance.now();savedContactCount=0;
 next.city?.bind(society);
 if(s.chronicle)society.sync();
 TravelerView.reset(prefs.view??0);
 focus=null;$('focus').hidden=true;
 $('front').hidden=true;$('view').hidden=$('hud').hidden=false;
 closePanel();const autoSaved=save('auto');
 if(demo){
  if(prefs.route===1){lantern=true;viewButtons()}
  toast(prefs.hint||'隔离测试路线 · 自动存档不受影响，不计入榜单，另存时标为实验。',4800)
 }else if(autoSaved)toast(events.length?'已回到「'+name+'」 · '+dateY(state.year):state.log[0].text+'　按 F 行动。',6200);
 last=performance.now();setAnchor(last);cancelAnimationFrame(frameId);frameId=requestAnimationFrame(loopOnce);
 if(demo&&['world','million','annals','history','geo','city','capital','xuanwu','relief','drought'].includes(prefs.entry)){
  drawFrame(0);
  if(prefs.entry==='xuanwu')worldPanel.show('court');
  else if(['relief','drought'].includes(prefs.entry))worldPanel.show('event',{id:'tang-628-drought'});
  else worldPanel.show(({world:'overview',million:'people',annals:'future',geo:'geo',city:'city',capital:'city',history:'annals'})[prefs.entry],prefs.entry==='million'?{id:999999}:{id:'axis'})
 }else if(demo&&prefs.entry==='pace'){
  slowPace=true;viewButtons();
  actions(true,level.folks[0]);
  $('sayInput').value='织坊怎么走？';streetInquiry.send('send');drawFrame(0)
 }else if(demo&&prefs.entry==='portrait'){
  // No ordinary timeline saves or preferences are touched by a shared demo.
  actions(true,level.folks[0]);portraitView.command('enter');portraitView.compose(prefs.shot);drawFrame(0)
 }else if(demo&&prefs.entry==='walk'){
  const weaver=level.folks[0];
  actions(true,weaver);
  $('sayInput').value='织坊怎么走？';
  streetInquiry.send('send');drawFrame(0)
 }else if(demo&&prefs.entry==='chase'){
  drawFrame(0);chaseView.options()
 }
 if(s.day===Sim.END){
  if(!demo)addRank();
  drawFrame(0);scores()
 }
}
async function openDemo(entry){
 const [route,...shot]=String(entry).split('/');
 if(shot.length&&route!=='portrait')return;
 entry=route;
 const routes={traveler:0,journey:0,arrival:0,modern:0,market:0,world:0,million:0,annals:0,history:0,geo:0,city:0,capital:0,xuanwu:0,relief:0,drought:0,avenue:0,mingde:0,westmarket:0,palace:0,portrait:0,street:0,realtime:0,pace:0,walk:0,pouch:7,chase:8,night:1};
 if(!Object.hasOwn(routes,entry)||state||busy)return;
 if(!StudyPanel.gate(()=>openDemo([route,...shot].join('/'))))return;
 const begin=()=>launchTour(routes[entry],entry,shot);
 try{
  if(!Stream.loaded('journeys'))await Stream.load('journeys');
  if(!busy&&!state&&!modal)return begin()
 }catch{
  if(!state&&!modal)toast('示范路线暂未载入，请点「试玩路线」重试。')
 }
}
function beginPersonalJourney(){
 if(!StudyPanel.gate(beginPersonalJourney))return;
 const cfg={...Workbench.finalize(custom),worldVersion:1,contextVersion:1,playRulesVersion:1};
 enterGame(Sim.create(cfg),[],startPos(),'初行',9,{confirmedLook:custom.avatar==='custom'})
}
function start(){
 if(!StudyPanel.gate(start))return;
 if(hasSavedSlot('auto')){popup('replace','开启另一条时间线','另起一世？',note('上次的自动存档会被替换。可先去存档页备份旧旅程，手动存档始终保留。'),btn('book','查看存档')+btn('fresh','开启新旅程','primary'));return}
 beginPersonalJourney()
}
const nearName=f=>f.kind?f.name+' · '+f.kind:f.name;
function nearest(){
 if(level.pursuit.canIntercept(cam))return level.folks.find(f=>f.pursuit==='runner');
 const pouch=level.lost.near(cam);
 if(pouch){
  const dx=pouch.x-cam.x,dz=pouch.z-cam.z;
  if(dx*sin(cam.yaw)-dz*cos(cam.yaw)>-.1||dist(pouch,cam)<.84)return pouch
 }
 let best=null,score=Infinity;
 for(let f of [...level.folks,...(level.city?.actors()||[]),...level.sites,...level.around(cam.x,cam.z).sites]){
  if(f.pursuit==='runner')continue;
  let d=dist(f,cam),dot=((f.x-cam.x)*sin(cam.yaw)-(f.z-cam.z)*cos(cam.yaw))/(d||1),cost=d-dot;
  if(d<(f.kind?3.75:4.25)&&(dot>-.12||d<1.5)&&cost<score&&level.canSee(cam,f)){best=f;score=cost}
 }
 return best
}
function region(){
 if(level.city?.remote(cam.x,cam.z))return level.city.locate(cam.x,cam.z)?.name||'长安近郊';
 const room=level.roomAt(cam.x,cam.z);
 if(room)return room.type==='shop'?'织坊内室':'民居内院';
 if(abs(cam.x+16)<8.65&&abs(cam.z-36)<6)return '试田 · '+level.crop().label;
 const n=level.stops.slice(0,9).reduce((a,b)=>hypot(cam.x-a[0],cam.z-a[1])<hypot(cam.x-b[0],cam.z-b[1])?a:b);
 return hypot(cam.x-n[0],cam.z-n[1])<23?n[2]:'郊野'
}
const dates=day=>Math.floor(day%360/30)+1+'月'+(day%30+1)+'日',eventDate=d=>(d<360?'入世首年':'已历 '+floor(d/360)+' 年')+' · '+dates(d);
const calendarStamp=(s,h)=>dateY(s.year)+' '+dates(s.day)+' '+clockText(h);
const travelerName=s=>(s.config.character?.name||s.config.playerName||(s.config.avatar==='yao'?'沈遥':s.config.mode==='body'?'本体':'本地'))+' · '+roles[s.role];
const aims={
 grow:['新法入乡',['开一块试田','传授一次新法','让一半人家采用新法'],s=>!s.counts.farm?0:!s.counts.teach?1:s.adoption<50?2:3],
 friend:['四海知己',['认识一位乡人','与三位乡人交谈','赢得 20 点信任'],s=>s.reach<1?0:s.reach<3?1:s.trust<20?2:3],
 help:['守望一方',['植树护土','修一条水渠','开仓赈济'],s=>!s.counts.plant?0:!s.counts.irrigate?1:!s.counts.relief?2:3],
 free:['自在行旅',[],()=>0]
};
function hud(){
 let s=state;if(!s)return;
 $('saveWarning').hidden=!saveProblem||demo;
 lastShown=secondOfDay(hour);
 const story=Chronicle.current(s,true),trial=PalaceChronicle.windowFor(s);
 const initial=trial&&s.day>=trial.start&&s.day<trial.end;
 const worldLabel=initial?'变局 '+(trial.end-s.day)+'天':story&&story.kind!=='background'?'有急报':'天下';
 $('worldKey').innerHTML=worldLabel+'<kbd>I</kbd>';
 $('worldKey').classList.toggle('notified',!!initial||!!story?.damage);
 $('stats').innerHTML='<b>'+esc(s.config.place.slice(0,9))+' · '+region()+'</b><div class="hudDate">'+calendarStamp(s,hour)+'</div><div class="row" id="resources">'+[['life',s.health,'体力'],['food',s.food,'口粮'],['cash',s.coins,'钱'],['people',s.trust,'信任']].map(([k,n,v])=>'<span title="'+v+'">'+icon(k)+fmt(n)+'</span>').join('')+'</div>';
 let [name,steps,progress]=aims[goal],i=progress(s);
 $('mission').innerHTML='<strong>'+signal()+' · '+(s.dead?'遗泽传世':name)+'</strong><br>'+(s.dead?'打开推演，查看此后的岁月':steps[i]?('可选 '+(i+1)+'/3　'+steps[i]):goal==='free'?'自由探索，无指定目标':'已达成 · 可在纪事更换目标')+'<br>已历 '+floor(s.day/360)+' / 100 年　功业 '+fmt(Sim.score(s).total);
 if(initial&&s.chronicle){
  const sent=s.chronicle.court?.plans.some(p=>PalaceChronicle.steps[p.kind].lead);
  $('mission').innerHTML='<strong>玄武门前一月 · 余 '+(trial.end-s.day)+' 日</strong><br>'+(sent?'密信已送达，静候六月':'查簿 · 请托 · 进言')+'<br>按 I 查看变局'
 }
 if($('clock').dataset.mode!==speed+'-'+(s.day>=Sim.END)){
 $('clock').dataset.mode=speed+'-'+(s.day>=Sim.END);
 $('clock').innerHTML=normalTimeline()?'<span> '+(s.dead?'后世':'自然时间 1×')+'</span>':CLOCK_RATES.map(v=>btn('speed:'+v,v?v+'×':icon('pause'),v===speed?'on':'',s.day>=Sim.END)).join('');
 $('clock').firstChild.title='暂停日历';$('clock').firstChild.setAttribute('aria-label','暂停日历');
 }
 drawMap($('mini'),true)
}
function refreshNearby(){
 let f=nearest();
 const catching=f?.pursuit==='runner';
 if($('focus').dataset.catch!==String(catching)||f!==focus||$('focus').hidden!==(!f||state.dead||state.day===Sim.END)){
  focus=f;$('focus').hidden=!f||state.dead||state.day===Sim.END;
  $('focus').classList.toggle('onGround',f?.type==='lost');
  $('focus').dataset.catch=String(catching);
  if(f)$('focus').innerHTML='<kbd>E</kbd> '+(catching?'拦下 '+esc(f.name):esc(nearName(f))+'　互动')
 }
 const headings=['北','东北','东','东南','南','西南','西','西北'];
 let angle=cam.yaw,way='';
 if(nav){const dx=nav.x-cam.x,dz=nav.z-cam.z,d=hypot(dx,dz),bearing=Math.atan2(dx,-dz)-angle;
  way='　'+(cos(bearing)>.94?'↑':sin(bearing)>0?'→':'←')+' '+Math.round(d)+'m';if(d<2.5&&!nav.chase&&!nav.escort){toast('已抵达 · '+nav.name);nav=null}}
 $('compass').textContent='·　'+headings[(Math.round(angle*4/PI)%8+8)%8]+'　·'+way
}
function jump(){
 if(!state||modal||busy||cam.vy>0)return;
 if(cam.feet<=level.floorAt(cam.x,cam.z)+.003)cam.vy=level.roomAt(cam.x,cam.z)&&cam.feet>.57?2.62:4.2
}
function move(dt){
 TravelerView.moveStarted();
 let a=(keys.KeyW||0)-(keys.KeyS||0)-stickY,b=(keys.KeyD||0)-(keys.KeyA||0)+stickX;
 let speed=(level.river(cam.x,cam.z)?1.5:keys.ShiftLeft||keys.ShiftRight?6.7:slowPace?.88:3.8)/max(1,hypot(a,b));
 const k=1-Math.exp(-dt*14);
 cam.yaw+=dt*1.93*((keys.ArrowRight||0)-(keys.ArrowLeft||0));cam.pitch=clamp(cam.pitch+dt*1.53*((keys.ArrowUp||0)-(keys.ArrowDown||0)),-1.34,1.34);
 const c=cos(cam.yaw),d=sin(cam.yaw);
 cam.vx+=((d*a+c*b)*speed-cam.vx)*k;cam.vz+=((-c*a+d*b)*speed-cam.vz)*k;
 const support=level.floorAt(cam.x,cam.z);
 cam.vy-=9.81*dt;cam.feet+=cam.vy*dt;
 if(cam.feet<=support){cam.feet=support;cam.vy=0}
 if(level.roomAt(cam.x,cam.z)&&cam.feet>1.4){cam.feet=1.4;cam.vy=min(cam.vy,0)}
 let n=Math.ceil(dt*60);for(let i=0;i<n;i++){
  const can=(x,z)=>{
   if(level.collides(x,z,min(cam.feet,1.28),cam)||level.traffic.blocked(x,z,cam.feet,cam))return false;
   const contact=level.folks.find(f=>abs(f.x-x)<.55&&abs(f.z-z)<.55&&hypot(f.x-x,f.z-z)<.51&&dist(cam,f)>hypot(f.x-x,f.z-z));
   if(contact&&!state.dead&&hypot(cam.vx,cam.vz)>4.16){
    const line=level.residents.signal('bump',cam,contact);
    if(line)socialView.announce(contact,line,0,'bump',3)
   }
   return !contact
  };
  let x=cam.x+cam.vx*dt/n,z=cam.z+cam.vz*dt/n;
  if(can(x,cam.z))cam.x=x;else cam.vx=0;
  if(can(cam.x,z))cam.z=z;else cam.vz=0
 }
 cam.y=1.57+cam.feet+(level.river(cam.x,cam.z)?-.76:0)+min(.036,.009*hypot(cam.vx,cam.vz))*sin(elapsed*11)
}
let last=0,lastHud=0,lastGateNotice=-4000,frameId=0,gestureKind='',gestureStart=0;
function handAction(kind){
 gestureKind=kind;gestureStart=elapsed;
 glance=false;viewButtons()
}
function gestureScale(){
 if(!gestureKind)return 0;
 const u=clamp((elapsed-gestureStart)/1.29,0,1);
 if(u>=1){gestureKind='';return 0}
 return sin(u*PI)
}
function fillAvatar(scene,t){
 const velocity=hypot(cam.vx,cam.vz),walking=velocity>.32,airborne=cam.feet>level.floorAt(cam.x,cam.z)+.05;
 const gesture=gestureScale();
 const pose=gesture>.01?gestureKind:inspect>.03?'reach':lantern?'lantern':airborne?'jump':walking?(velocity>4.2?'run':'walk'):'idle';
 const frame=gesture>.01?Math.round(gesture*8):pose==='reach'?Math.round(inspect*8):walking&&!airborne?Math.round(gait*16/TAU)%16:-1;
 const phase=gesture>.01?frame*PI/16:pose==='reach'?frame*PI/16:walking&&!airborne?frame*TAU/16:null;
 const compact=innerWidth/innerHeight<.90;
 const mesh=gpu.mesh('avatar:'+pose+frame+(compact?'mobile':''),g=>buildBody(g,state.config.era,state.role,state.config.seed,phase,pose,compact));
 const x=cam.x,z=cam.z,y=cam.y-1.57,rot=-cam.yaw;
 scene.push({mesh,x,z,y,rot,radius:1.9,person:true,hands:true,art:humanStyle});
 // The head casts a shadow, but must never cover the eye camera.
 const head=gpu.mesh('avatar:head',g=>{
  for(let j=0;j<6;j++)for(let k=0;k<10;k++){
   const v=(i,l)=>[.104*cos(i*TAU/10)*sin(l*PI/6),1.53+.155*cos(l*PI/6),.05+.124*sin(i*TAU/10)*sin(l*PI/6)];
   g.quad(v(k,j),v(k+1,j),v(k+1,j+1),v(k,j+1),'#302523')
  }
 });
 scene.push({mesh:head,x,z,y,rot,radius:2,onlyShadow:true})
}
function portraitCamera(person){
 const dx=person.x-cam.x,dz=person.z-cam.z,heading=Math.atan2(dx,-dz);
 const narrow=innerWidth<=780&&!(innerHeight<=550&&innerWidth>innerHeight),aspect=innerWidth/innerHeight;
 const distance=max(.14,hypot(dx,dz)),traits=person.traits;
 const targetY=NPCCostumes.meta(state.config,person)?.height*.928||renderedEyeHeight(traits,humanStyle,person.child);
 let reach=min(.94,distance*.92);
 const blocked=r=>level.collides(person.x-sin(heading)*r,person.z+cos(heading)*r,0);
 while(reach<distance&&blocked(reach))reach=min(reach+.12,distance);
 if(portraitView.active){
  let desired=reach;
  for(let r=reach+.11;r<=1.84*traits.tall;r+=.11){
   if(blocked(r)||level.traffic.blocked(person.x-sin(heading)*r,person.z+cos(heading)*r))break;
   desired=r
  }
  return portraitView.camera(person,heading,desired,targetY)
 }
 const focal=(narrow?1.50:2.46)*reach/(.94*traits.tall);
 const angle=narrow?0:Math.atan(.443*aspect/focal);
 return {x:person.x-sin(heading)*reach,z:person.z+cos(heading)*reach,y:targetY+.011,
  yaw:heading+angle,pitch:-Math.atan((narrow?.331:.103)*traits.tall/reach),focal,focusAt:reach*cos(angle)}
}
function drawFrame(dt){
 const smooth=1-Math.exp(-dt*9);
 inspect+=((glance?1:0)-inspect)*smooth;
 zoom+=((keys.KeyZ?1:0)-zoom)*smooth;
 gait=(gait+dt*hypot(cam.vx,cam.vz)*3.27)%TAU;
 const subject=portraitView.subject();
 let camera=subject?portraitCamera(subject):{...cam,pitch:cam.pitch*(1-inspect)-.76*inspect,focal:1.44+zoom*1.45};
 if(!conversation&&innerWidth/innerHeight<.86)camera.focal*=.78;
 if(!subject&&!conversation)camera=TravelerView.camera(camera,detail);
 if(!conversation&&gestureKind){
  const wave=gestureScale();camera.pitch=camera.pitch*(1.-wave)-.276*wave
 }
 camera.aspect=camera.vertical?.75:innerWidth/innerHeight;camera.style=humanStyle;
 const expression=subject?faceMotion(portraitTime,subject.seed,
  subject.archive?0:level.residents.describe(subject).attitude,speechDuration,portraitView.active,
  subject.archive?0:residentAffect(subject.mood)):null;
 if(expression)portraitView.animate(expression,portraitTime,subject.seed);
 const speaking=voices.status().id;
 if(speaking){
  if(conversation&&!portraitView.active&&speaking===conversation.id)expression[0]=voices.mouth(conversation.id);
  else if(!conversation){camera.speaker=speaking;camera.mouth=voices.mouth(speaking)}
 }
 const sky=localWeather(state);
 let scene=level.visible(camera,elapsed,hour,subject,expression,sky==='rain'?1:0,detail);
 scene.rain=sky==='rain'?1:0;scene.fog=sky==='fog'?1:sky==='rain'?.44:0;
 // A visible character is activated in the world ledger, independently
 // of LOD, mesh disposal, and the NPC's own attention. Gallery previews
 // are not in-world encounters.
 if(society?.contacts&&!subject&&!modal&&!camera.showcase&&!state.dead){
  for(const f of scene.contactActors||[]){
   const id=f.relationId||f.id;
   if(!society.contacts.has(id)&&ContactWorld.visible(camera,f,level.canSee,{night:hour<6||hour>=19,rain:sky==='rain'}))
    society.observe(f,secondOfDay(hour),ops.length);
  }
 }
 if(!conversation){
  ambientFrame(scene,dt);
  const desired=level.armFold(cam);
  armRetraction=max(desired,armRetraction-dt*1.17);scene.fold=armRetraction;
  if(!TravelerView.add(scene,elapsed,camera))fillAvatar(scene,elapsed)
 }
 if(lantern&&inspect<.04&&!gestureKind){
  const offset=innerWidth/innerHeight<.9?.112:.305;
  const reach=.455-armRetraction;
  scene.lights.unshift([cam.x+offset*cos(cam.yaw)+reach*sin(cam.yaw),cam.y-.145-armRetraction*.37,cam.z+offset*sin(cam.yaw)-reach*cos(cam.yaw),.75,1])
 }
 const renderHour=portraitView.adjust(scene,camera,hour);
 // The explicit inspection view uses high-quality skin by default on
 // desktop. The low preset and all mobile preferences remain authoritative.
 const autoDetail=portraitView.active&&detail===1&&innerWidth>780&&innerHeight>550&&
  !(typeof matchMedia==='function'&&matchMedia('(pointer:coarse)').matches);
 const quality=TravelerView.shooting?max(1.42,detail):autoDetail?1.24:detail;
 gpu.render(camera,scene,elapsed+portraitTime,renderHour,state.day,quality)
}
function loopOnce(now){
 if(!state||!Research.allowed)return;
 frameId=requestAnimationFrame(loopOnce);
 if(busy||document.hidden||Workbench.active){last=now;return}
 if(modal){
  if(conversation&&now-last>=40){portraitTime+=min(.15,(now-last)/1000);last=now;drawFrame(0)}
  else if(!conversation)last=now;
  return
 }
 // Only physics is bounded. A two-second foreground stall still counts
 // as two seconds of calendar time at 1x, with no giant collision step.
 settleCalendar(now);
 if(modal||!state){last=now;return}
 // Split a slow frame into safe movement and perception steps. Do not
 // replay more than one second of stale keyboard input after a long stall.
 const dt=clamp((now-last)/1000,0,1);last=Math.max(now,last);
 level.city?.setHour(hour);
 const count=Math.ceil(dt/.08);
 for(let i=0;i<count;i++){
  const step=dt/count;elapsed+=step;move(step);
  if(i+1<count)level.updateStreet(cam,elapsed,hour,localWeather(state)==='rain'?1:0)
 }
 const denial=level.city?.consumeBlock();
 if(denial&&now-lastGateNotice>2400){lastGateNotice=now;toast(denial)}
 refreshNearby();
 if(now-lastHud>240||lastShown!==secondOfDay(hour)){hud();lastHud=now}
 drawFrame(dt);socialView.reaction();chaseView.refresh();guideView.mark();
 // Sight-only encounters may happen without economic actions. Batch the
 // checkpoint at most once per five seconds, never on every render frame.
 if(!demo&&!saveProblem&&contactDirty()&&now-lastContactSave>=5000)save('auto')

}
// Resolve immediate time changes and travel before autosaving. A modal
// can prevent the next animation frame from ever running.
function syncPursuit(manualJump=false){
 level.city?.setHour(hour);
 const args={camera:cam,t:elapsed,hour,manualJump,rain:localWeather(state)==='rain'};
 level.pursuit.tick(args);level.residents.tick(args)
}
function liveAt(){return [Math.round(cam.x*100)/100,Math.round(cam.z*100)/100]}
function startLiveAction(id,arg,subject){
 if(ops.length>=49996){toast('轨迹已满，尚不能开始新事务。');return}
 const target=subject||(arg&&typeof arg==='string'?level.folks.find(f=>f.id===arg):null);
 if(target?.generation&&arg===target.id&&['talk','trade','learn'].includes(id))arg=target.relationId;
 const result=Sim.beginLive(state,id,arg,secondOfDay(hour));
 if(!result.ok){toast(result.reason);return}
 if(result.kind!=='pending')throw Error('timed action expected');
 streets.capture(ops.length,state.day,level,false);
 ops.push(['live-start',JSON.stringify([id,arg]),state.day,liveAt(),0,hour]);
 if(target&&society?.contacts)society.observe(target,secondOfDay(hour),Math.max(0,ops.length-1));
 closePanel();save('auto');hud();toast(Sim.actions[id].name+' 已开始，将随自然时间完成。')
}
function finishLiveAction(){
 if(!state?.liveAction||state.dead||ops.length>=49999)return;
 const prior=Research.before(state),result=Sim.completeLive(state,secondOfDay(hour));
 if(!result.ok)return;
 streets.capture(ops.length,state.day,level,false);
 ops.push(['live-complete',JSON.stringify(Sim.liveResult(result)),state.day,liveAt(),0,hour]);
 if(result.kind==='completed')Research.play(state,result.id,prior,true);
 syncPursuit();level.update();if(state.chronicle)society?.sync();save('auto');hud();toast(result.text);
 if(state.dead){speed=0;timePanel()}
}
function apply(id,arg='',silent=false,startHour=hour,subject=conversation){
 if(normalTimeline()){
  if(id==='wait'&&!silent&&(!state.dead||arg!==Sim.END-state.day)){toast('生前只能等待自然时间；不能跳过日历。');return}
  if(id!=='wait'&&Sim.liveDuration(id,arg)>0){startLiveAction(id,arg,subject);return}
 }
 if(state.day===Sim.END){scores();return}
 const skip=id==='wait',why=skip?'':Sim.cost(state,id,arg);
 if(why){toast(why);return}
 if(ops.length>=49998&&id!=='wait'){toast('轨迹已满，请推演至百年或从较早节点分叉。');return}
 const old=state.day,wasDead=state.dead,n=state.achievements.length;
 const target=subject||(arg&&typeof arg==='string'?level.folks.find(f=>f.id===arg):null);
 if(target?.generation&&arg===target.id&&['talk','trade','learn'].includes(id))arg=target.relationId;
 if(target&&society?.contacts&&!state.dead)society.observe(target,secondOfDay(hour),ops.length);
 const prev=ops[ops.length-1];
 const merged=skip&&prev?.[0]==='wait'&&((silent&&prev[4]===1)||ops.length>=49998);
 streets.capture(ops.length,state.day,level,merged);
 const prior=Research.before(state);
 const text=skip?Sim.advance(state,arg):Sim.act(state,id,arg);
 if(!skip&&target&&!state.dead)level.residents.signal(id,cam,target);
 if(!silent||n!==state.achievements.length||prior&&floor(state.day/3600)!==prior[8])Research.play(state,id,prior,!silent);
 const at=[Math.round(cam.x*100)/100,Math.round(cam.z*100)/100];
 if(merged)prev[1]+=state.day-old;
 else ops.push([id,skip?state.day-old:arg,old,at,silent?1:0,startHour]);
 if(state.day===Sim.END){speed=0;hour=0}
 else if(!wasDead&&state.dead)speed=0;
 if(!silent)closePanel();
 // Settle any current chase before exchanging household occupants.
 syncPursuit(!silent&&state.day!==old);level.update();
 if(state.chronicle||society?.info().day>=0)society?.sync();
 if(state.dead||state.day===Sim.END)guideView.reset();
 else if(nav?.escort)guideView.reflect(level.residents.stats());
 if(floor(old/360)!==floor(state.day/360)){focus=null;refreshNearby()}
 save('auto');hud();
 if(state.day===Sim.END){speed=0;if(!demo)addRank();scores();return}
 if(!wasDead&&state.dead){speed=0;popup('after','时间线还在继续','此生已尽',block(state.log.filter(e=>e.text.includes('此生止于')).at(-1)?.text||'你留下的影响仍在延续。')+note('仍可行走旁观、推演至百年，也可在纪事中选择先前的节点，另开一世。'),btn('journal','回看纪事')+btn('time','推演后世','primary'));return}
 if(!silent||n!==state.achievements.length||floor(old/360)<floor(state.day/360)&&state.shock){
  toast((silent?(state.shock?.type||'岁月流转'):text)+(n<state.achievements.length?'　✦ '+state.achievements.slice(n).join(' · '):''),4800);
  if(n<state.achievements.length)clickSound(true)
 }
}
function actionCard(id,npc=''){
 let a=Sim.actions[id],why=Sim.cost(state,id,npc);
 return btn('act:'+id+':'+npc,'<div class="flex"><b>'+(id==='talk'?'深入结交':a.name)+'</b><span class="tag">'+(a.days?a.days+' 日':'即时')+'</span></div><span class="note">'+a.hint+(id==='sail'?' · 风险 '+fmt(Sim.seaRisk(state)*100)+'%':'')+'</span>'+(why?'<span class="warn note">'+why+'</span>':StudyPanel.outcome(state,id)),'',!!why)
}
const partner=(id,f)=>['talk','learn','trade'].includes(id)?f.id:'';
function checkChoice(choice,f){
 const draft=JSON.parse(JSON.stringify(state));
 for(let id of choice.ids){
  const who=partner(id,f),why=Sim.cost(draft,id,who);if(why)return why;
  Sim.act(draft,id,who)
 }
 return ''
}
function reply(npc,i){
 const f=level.folks.find(a=>a.id===npc);
 if(!f||level.pursuit.status().phase==='running'||socialView.occupied(f)||modal!=='actions'||conversation!==f||dist(cam,f)>3.85||!level.canSee(cam,f))return;
 const choice=encounter(state,f).choices[i],why=checkChoice(choice,f);
 if(why){toast(why);return}
 for(let id of choice.ids){
  apply(id,partner(id,f),false,hour,f);
  if(normalTimeline()&&state.liveAction)break;
 }
 if(!modal&&!(normalTimeline()&&state.liveAction))toast(choice.outcome+' '+state.log.at(-1).text,5500)
}
function actions(interact=false,selected=null){
 if(state.dead||state.day===Sim.END){scores();return}
 let f=selected||nearest();
 if(interact&&(f?.worldPerson||f?.type==='capital'))return worldPanel.concierge(f);
 if(interact&&!selected&&level.pursuit.canIntercept(cam)){chaseView.act('intercept');return}
 if(interact&&f?.kind&&level.pursuit.status().phase==='running'){chaseView.options();return}
 if(interact&&f?.kind&&level.residents.describe(f).guiding){guideView.options();return}
 if(interact&&f?.kind)level.residents.engage(f);
 if(interact&&f?.type==='lost'){socialView.pouchPanel();return}
 if(interact&&!f){toast('走近街坊、井或摊位，朝向它再互动。');return}
 const chase=level.pursuit.status().phase==='running';
 const urgent=socialView.occupied(f);
 if(interact&&urgent){
  const rel=level.residents.describe(f);
  const line=rel.line||(f.job===3?'先把方才的事说清楚。':'我正忙着避让，等街上静下来再谈吧。');
  popup('actions','街头动静  /  '+region(),nearName(f),socialView.summary(f)+
   '<blockquote class="spoken">'+esc(line)+'</blockquote>'+socialView.controls(f,true)+
   note('等事情平息后再商量买卖或邀人同行。'),btn('close','暂且离开','primary'));
  speechDuration=clamp(.16*line.length,2.1,6);
  framing(f);residentSpeech(f,line,'dialogue',3);return
 }
 let npc=f?.kind&&!urgent&&!chase&&!level.residents.describe(f)?.guiding&&(interact||!level.residents.stats().alert)?f.id:'',intro='';
 if(interact){
  if(npc){
   let rel=level.residents.relation(f),story=encounter(state,f);
   const notice=Chronicle.street(state);
   intro=socialView.summary(f)+socialView.answer(f,notice&&(state.abilities.includes('通言')||state.skill>=12)?notice.report(f.job):story.line)+streetInquiry.field(f)+
    socialView.controls(f,true)+socialView.memories(f)+socialView.proposal(f);
   intro+='<div class="speechNote">往来 '+rel.visits+' 次　·　私交 '+rel.trust+(state.abilities.includes('通言')?'　·　通言已启用':'')+'</div>';
   intro+=StudyPanel.encounter(f)+Workbench.actorControl(f);
   intro+='<h3>投入时间</h3>'+note('问答、作揖和问路不跳时。下方耗时事务按自然时间完成。')+
    '<div class="grid">'+story.choices.map((choice,i)=>{
    const why=checkChoice(choice,f),days=choice.ids.reduce((n,id)=>n+Sim.actions[id].days,0);
    return btn('reply:'+npc+':'+i,'<b>'+esc(choice.label)+'</b>'+note(days+' 日 · '+choice.ids.map(id=>Sim.actions[id].hint).join('，'))+(why?'<span class="warn">'+why+'</span>':''),'',!!why)
   }).join('')+'</div>'
  }else if(f.type==='farm'){
   const c=level.crop(),irrigated=state.irrigation>0;
   intro=block('<b>试田 · '+c.label+'　/　'+(irrigated?'渠水已通':'尚未通渠')+'</b>'+
    note('当地新法采用率 '+state.adoption+'%　累计净增产 '+fmt(state.surplus)+' 份。')+
    (c.days?note('下一阶段为'+c.next+'。作物随日历生长，村民会自行收割与补种。')+
     (normalTimeline()?'':chip('wait:'+c.days,'等到'+c.next+' · '+c.days+'日')):note('先开试田。试种所得的口粮计入随身储备，新法的社会增产按年结算。')))
  }else intro=note('你停在'+f.name+'，可就地安排以下事务。')
 }else intro=note((state.known?esc(travelerName(state))+' · '+(state.dead?'终年 ':'')+state.age+' 岁':'身份未明 · 先观察自身')+'　/　体力 '+state.health+'　/　口粮 '+state.food+'　/　钱 '+state.coins+'　/　'+signal());
 if(chase)intro=block('北市追踪正在进行。耗时行动会推进日历，追逐将随之结束。'+btn('chase:open','回到追踪选项','chip'))+intro;
 let tabs=interact?{'眼前可做':f.list}:{'起居':['observe','work','eat','rest','explore'],'人情':['talk','learn','trade','organize','petition'],'营生与远行':['farm','irrigate','craft','teach','plant','relief','sail']};
 popup('actions',region()+'  /  '+dates(state.day),interact?nearName(f):'今日做什么',intro+Object.entries(tabs).map(([label,list])=>'<h3>'+label+'</h3><div class="grid">'+list.map(id=>actionCard(id,['talk','learn','trade'].includes(id)?npc:'')).join('')+'</div>').join('')+(interact?'':block(note('可就近找人交往，或通过行动面板委托街坊处理远方事务。'+(npc?'眼前是'+nearName(f)+'。':'')))),interact?btn('actions','全部行动')+btn('close','告辞'):'',!interact)
 if(interact&&npc){
  $('pBottom').innerHTML='<button class="outline" id="portraitBtn" data-do="portrait:enter" title="查看衣着与面容 · Z">人物特写</button>'+$('pBottom').innerHTML;
  const line=$('content').querySelector?.('.spoken')?.textContent||'';
  speechDuration=clamp(.161*line.length,2.35,7.8);
  framing(f);residentSpeech(f,line,'dialogue',3)
 }
}
function waitFor(h){
 const before=hour;
 if(normalTimeline()){toast('正常游戏不支持跳过时辰。');return}
 if(state.day===Sim.END||!Number.isFinite(h)||h<0||h>=24)return;
 const tomorrow=nextMorning(h,before);
 if(secondOfDay(h)!==secondOfDay(before))hour=h;
 speed=0;closePanel();setAnchor();
 if(tomorrow)apply('wait',1,true,before);
 if(!modal){syncPursuit(!tomorrow&&hour!==before);hud();save('auto');toast('已等到 '+clockText(hour)+' · 按 P 继续日历')}
}
function timePanel(){
 const s=state;
 if(s.day>=Sim.END)return scores();
 const left=Sim.END-s.day;
 if(normalTimeline()){popup('time','历法 / '+calendarStamp(s,hour),s.dead?'后世结算':'自然时间',
 '<div class="metric">已历 '+floor(s.day/360)+' 年 '+s.day%360+' 日</div>'+note('距百年终点还有 '+fmt(left)+' 日。现实 1 秒等于游戏 1 秒，不可快进。')+
 (s.liveAction?note('当前事务：'+Sim.actions[s.liveAction.id].name+'，剩余 '+Math.ceil(Math.max(0,s.liveAction.dueAt-state.day*86400-secondOfDay(hour))/3600)+' 小时。'):'')+
 (s.dead?note('此生已尽，可以一次推演剩余百年。'):''),btn('close','返回')+(s.dead?btn('finish','推演剩余百年','primary'):''));return}
 popup('time','历法  /  '+calendarStamp(s,hour),'推演岁月',
 '<div class="metric">已历 '+floor(s.day/360)+' 年 '+s.day%360+' 日</div>'+note('距百年结算还有 '+fmt(left)+' 日。')+
 block(s.dead?'你已离世，仍可以看见新法的传播与世界的变化。':Sim.settled(s)?'你已经安顿，日常供给稳定。岁月流逝，宿主也会老去。':'你还没有安顿。缺粮将损耗体力，直接推演可能导致饥亡。')+
 '<h3>等到指定时辰</h3><div class="grid">'+[6,12,18,22].map((n,i)=>chip('hour:'+n,(nextMorning(n,hour)?'次日':'今日')+['清晨','正午','黄昏','入夜'][i]+' · '+clockText(n).slice(0,5))).join('')+'</div>'+note('到达后暂停日历，按 P 以 1× 继续。')+
 '<h3>跳过一段时间</h3><div class="grid">'+[1,30,360,3600].map((n,i)=>btn('wait:'+n,['一日','一月 · 30 日','一年 · 360 日','十年 · 3,600 日'][i],'',n>left)).join('')+'</div>'+note('直接跳到目标日期的同一时刻。')+
 '<h3>连续流逝</h3><div class="row wrap">'+CLOCK_RATES.map(n=>chip('speed:'+n,n?n+'×':'暂停',speed===n)).join('')+'</div>'+note('1× 时，现实 1 秒等于游戏 1 秒。1000× 时，现实 86.4 秒过一日。交谈、菜单打开或切到后台时暂停。'),
 btn('close','返回')+btn('finish','推演至百年','primary'))
}
function finish(){
 if(normalTimeline()&&!state?.dead){toast('角色在世时不能推演至百年。');return}
 popup('confirm','百年挑战','让后世作答？',note('将直接演化到百年终点，其间无法手动干预。结算时仍可从纪事创建分支。'),btn('time','再想想')+btn('wait:'+(normalTimeline()?Sim.END-state.day:36000),'确认推演','primary'))
}
function mapCenter(){
 if(level.city?.remote(cam.x,cam.z))return {x:cam.x,z:cam.z};
 return {x:Math.round(cam.x/256)*256+19,z:Math.round(cam.z/256)*256}
}
function drawMap(canvas,tiny=false){
 const g=canvas.getContext('2d'),w=canvas.width,h=canvas.height,scale=tiny?5.2:3.75,ox=tiny?cam.x:mapCenter().x,oz=tiny?cam.z:mapCenter().z;
 g.save();g.fillStyle='#ded9af';g.fillRect(0,0,w,h);g.translate(w/2,h/2);g.scale(scale,scale);g.translate(-ox,-oz);
 let rect=(x,z,b,d,col)=>{g.fillStyle=col;g.fillRect(x,z,b,d)},dot=(x,z,r,col)=>{g.fillStyle=col;g.beginPath();g.arc(x,z,r,0,TAU);g.fill()};
 if(level.city?.remote(ox,oz))level.city.smallMap(g,ox,oz,rect,dot);
 else{
 const cx=Math.round(ox/256)*256,cz=Math.round(oz/256)*256;
 for(let i of [-256,0,256]){
  rect(cx+i-4,oz-100,8,200,'#faf0d2');rect(cx+i+36,oz-100,13,200,'#78a9a2');
  rect(ox-100,cz+i-3,200,6,'#faf0d2');rect(cx+35.8,cz+i-3,13.4,6,'#b58257');
 }
 for(let o of level.cell(cx/256,cz/256)){
  if(!o.flat&&o.radius===9)dot(o.x,o.z,1.48*o.scale,'#8f9e6d');
 }
 for(let o of level.walls)rect(o.x-o.w,o.z-o.d,2*o.w+.15,2*o.d+.15,'#836048');
 for(let j of [36,49])rect(cx-24.5,cz+j-5.5,17,11,'#b6b05c');
 if(cx||cz)for(let i of [-1,1])for(let j of [-1,1])rect(cx+12*i-4,cz+j*10-3,8,6,'#95573f');
 if(!cx&&!cz){
  if(state.irrigation)rect(-7,29,1.6,26,'#53989b');
  for(let j=0;j<min(3,Math.ceil(state.adoption/34));j++)rect(4.5,29.5+j*12,17,11,'#cfa74e');
 }
 for(const v of level.traffic.vehicles){
  rect(v.x-.65,v.z-1.04,1.3,2.08,'#78421f');dot(v.horse.x,v.horse.z,.64,'#6b3018')
 }
 const pursuit=level.pursuit.status(),leader=guideView.person();
 for(let f of level.folks){
  if(f.pursuit==='runner'&&!pursuit.visible)continue;
  if(f===leader){dot(f.x,f.z,1.64,'#0c625e');dot(f.x,f.z,.94,'#d8e6a7');continue}
  const color=f.pursuit==='runner'?'#a8180b':f.intent==='follow'?'#158d77':f.job===3?'#25476c':f.intent==='flee'?'#bf1c1f':'#bb583a';
  dot(f.x,f.z,f.pursuit==='runner'?1.21:f.intent==='follow'?.92:.55,color)
 }
 for(let f of [...level.sites,...level.around(ox,oz).sites])dot(f.x,f.z,.92,'#a57929');
 if(!tiny){
  g.font='bold 6.4px sans-serif';g.textAlign='center';g.lineWidth=.76;g.strokeStyle='#fff2d6';g.fillStyle='#163b33';
  for(let [x,z,t] of (cx||cz?level.around(ox,oz).sites.map(f=>[f.x,f.z,f.name]):level.stops)){g.strokeText(t,x,z-2);g.fillText(t,x,z-2)}
 }
 }
 const event=level.lost.status();
 if(event.marker&&!state.dead&&state.day<Sim.END){
  const {x,z}=event.marker;
  dot(x,z,1.45,'#873023');dot(x,z,.83,'#f9d47b');
 }
 if(nav){dot(nav.x,nav.z,1.9,'#ffaf27');dot(nav.x,nav.z,.95,'#914621')}
 g.translate(cam.x,cam.z);g.rotate(cam.yaw);g.fillStyle='#163d36';g.strokeStyle='white';g.lineWidth=.4;
 g.beginPath();g.moveTo(0,-2.5);g.lineTo(1.65,1.95);g.lineTo(0,1.25);g.lineTo(-1.65,1.95);g.closePath();g.fill();g.stroke();g.restore();
 g.font='bold '+(tiny?21:17)+'px serif';g.fillStyle='#183832';g.textAlign='center';g.fillText('北',w/2,26)
}
function mapPanel(){
 popup('map','本地舆图  /  '+state.config.lat+'°, '+state.config.lon+'°','行路问津',
 note('红点是街坊，蓝点是卫士，青点是同伴，金点是场所，墨箭是你。点击地图或选择地点标记方向，再沿道路前往。')+
 '<canvas id="mapCanvas" width="760" height="660"></canvas><div class="row wrap">'+level.stops.map((e,i)=>chip('go:'+i,e[2])).join('')+'</div>'+
 note('当前位置 · 东 '+Math.round(cam.x)+' 米，北 '+Math.round(-cam.z)+' 米。图外仍可行走。')+(nav?chip('clearNav','移除标记'):''),
 btn('close','收起舆图'));
 let el=$('mapCanvas');drawMap(el);el.onclick=e=>{let b=el.getBoundingClientRect();nav={x:mapCenter().x+((e.clientX-b.left)/b.width-.5)*760/3.75,z:mapCenter().z+((e.clientY-b.top)/b.height-.5)*660/3.75,name:'标记地点'};closePanel();toast('已标记方向 · 跟随上方罗盘')}
}
function go(i){
 const current=level;
 if(!Number.isInteger(i)||!level.stops[i])return;
 let [x,z,t]=level.stops[i];if(i===8)z-=3.65;if(i===7)z+=3.6;
 if(normalTimeline()){nav={x,z,name:t};closePanel();refreshNearby();toast('已标记 · '+t);return}
 return withScenes(level.needs(x,z),t,()=>{
  if(level!==current)return;
  if(level.collides(x,z,0)||level.traffic.blocked(x,z)){toast('落点被占用，请在舆图标记附近空地。');return}
  if(level.residents.stats().guide)level.residents.stopGuide();
  cam={...startPos(),x,z,pitch:i===2?-.244:i>=9?-.17:i>=7?.18:-.055,yaw:i===2?-.01:i>=9?-PI/2:i===3?PI/2:i===8?PI:i===0?-.13:0};
  glance=false;inspect=zoom=0;viewButtons();nav=null;syncPursuit();socialView.reset();closePanel();save('auto');toast('抵达 · '+t)
 })
}
function chart(){
 const el=$('chart'),g=el.getContext('2d'),data=state.history,top=max(...data.flatMap(e=>[e.population,e.baselinePopulation]))*1.08;
 g.font='18px sans-serif';g.textAlign='right';g.lineWidth=1;g.strokeStyle='#e5dfcd';g.fillStyle='#6d705e';
 for(let j=0;j<=4;j++){let y=218-46*j;g.beginPath();g.moveTo(107,y);g.lineTo(850,y);g.stroke();g.fillText(fmt(Math.round(j*top/4)),97,y+5)}
 for(let [k,col] of [['baselinePopulation','#b59368'],['population','#146253']]){
  g.strokeStyle=g.fillStyle=col;g.lineWidth=4;g.beginPath();let x,y;
  data.forEach((e,i)=>{x=107+i/max(1,data.length-1)*743;y=218-184*e[k]/top;i?g.lineTo(x,y):g.moveTo(x,y)});g.stroke();g.beginPath();g.arc(x,y,5,0,TAU);g.fill()
 }
 g.fillStyle='#61604e';g.textAlign='left';g.fillText('开局',107,245);g.textAlign='right';g.fillText('第 '+(data.length-1)+' 年',850,245)
}
function scores(){
 const s=state,r=Sim.score(s),end=s.day===Sim.END;
 popup('score',dateY(s.config.year)+' — '+dateY(s.year)+'  /  '+(end?'百年结算':'行旅中'),end?'百年之后':'此世功业',
 '<div class="flex wrap"><div><div class="big">'+fmt(r.total)+'</div>'+note('功业积分 · 开局倍率 ×'+(s.known||s.dead||end?r.multiplier:'？'))+'</div><div class="end">'+note('已历 '+floor(s.day/360)+' 年 '+s.day%360+' 日<br>'+s.achievements.length+' 项成就')+'</div></div>'+
 '<div class="grid">'+[['累计社会净增产',s.surplus,'份'],['额外人口',s.population-s.baselinePopulation,'人'],['地方年产出',s.production,'份'],['新法采用率',s.adoption,'%']].map(([k,n,u])=>block(note(k)+'<span class="metric">'+fmt(n)+'</span> '+u)).join('')+'</div>'+
 '<div class="flex"><b>地方人口 · '+fmt(s.population)+'</b><small>墨绿　此世　　赭色　无干预</small></div><canvas id="chart" width="880" height="260"></canvas>'+
 note('两条时间线共享气候与灾变。净增产每年结算，私人钱财不直接计分。'+(s.day<360?'推演满一年后可比较曲线。':''))+
 StudyPanel.score(s)+'<h3>成就印记</h3><div class="row wrap">'+(s.achievements.map(t=>'<span class="tag">'+esc(t)+'</span>').join('')||note('开一块试田，或和街坊完成第一笔买卖。'))+'</div>'+
 '<details class="det"><summary>查看九项评分与开局倍率</summary>'+r.dimensions.map(x=>'<div class="flex lineitem"><span>'+x.name+' × '+fmt(x.weight*100)+'%</span><b>'+fmt(x.value)+'</b></div>').join('')+block(s.known||s.dead||end?Object.entries(s.factors).map(([k,n])=>k+' ×'+n).join('　'):'身份尚未揭晓，开局倍率暂时隐藏。')+note('各项原始分乘以权重后求和，再乘以全部开局倍率。生存时间以年为单位。')+'</details>',
 btn('journal','纪事与分叉')+(demo?btn('tours','其他路线'):btn(end?'rank':'time',end?'百年榜':'推演岁月'))+btn('export','导出轨迹','primary'));chart()
}
function journal(){
 let s=state;
 const popular=s.config.character?Research.appearance(s.config.character):'';
 popup('journal','平行历史  /  '+escTitle(),'行旅纪事',
 block('<b>'+ (s.known?esc(travelerName(s)):'陌生的衣袖 · 身份未明')+'</b>'+note((s.dead?'已离世 · 终年 '+s.age+' 岁':s.known?'此刻 '+s.age+' 岁':'尚在辨认身份')+' · 乡音 '+s.skill+' · 权力 '+s.power+' · 技术 '+s.tech+' · 民生 '+s.welfare+' · 生态 '+s.ecology+' · 防灾 '+s.resilience))+
 (popular?note('同类游戏造型中常见的搭配 · '+esc(popular)):'')+'<h3>随身系统</h3>'+(s.abilities.map(k=>'<div class="lineitem"><b>'+k+' · '+min(3,1+floor((s.training[k]||0)/3))+' 级</b>　'+Sim.effects[k]+'</div>').join('')||note('此行未携带系统。'))+
 '<h3>可选目标</h3><div class="row wrap">'+Object.entries(aims).map(([k,a])=>chip('goal:'+k,a[0],goal===k)).join('')+'</div>'+
 note(aims[goal][1].map((x,i)=>(i<aims[goal][2](s)?'✓ ':'○ ')+x).join('　'))+
 '<h3>历史分叉</h3>'+note(demo?'从所选决定之前继续试玩。试玩分叉不写入个人存档。':'选择一项决定，将在它发生前另开时间线。旧时间线保存在「分叉前」，再次分叉会替换此备份。')+
 (ops.length?'<select id="forkAt" aria-label="分叉节点">'+ops.map(([a,b,d,,,h],i)=>'<option value="'+i+'">'+(i+1)+' · '+eventDate(d)+(h==null?'':' '+clockText(h))+' · '+opLabel(a,b)+'</option>').reverse().join('')+'</select><div class="row wrap" style="margin-top:10px">'+chip('fork','从此处另开一世')+chip('replay','逐步回看')+'</div>':note('行动之后，便会留下可分叉的节点。'))+
 '<h3>岁月留痕</h3>'+s.log.slice(-100).reverse().map(e=>'<div class="lineitem">'+note(eventDate(e.day))+esc(e.text)+'</div>').join(''),btn('book','管理存档')+btn('close','返回世界','primary'))
}
function escTitle(){return title.slice(0,30)}
let archive=null;
function replayView(i,record=null){
 archive=record;
 const ops=record?record.events:packet(false).events;
 i=clamp(i,0,ops.length);
 let s=rebuild(record?record.config:state.config,ops.slice(0,i)),e=ops[i-1];
 popup('replay','确定性重放  /  '+i+' of '+ops.length,'回看此世',
 '<input aria-label="轨迹进度" id="scrub" type="range" min="0" max="'+ops.length+'" value="'+i+'">'+
 block('<b>'+dateY(s.year)+' '+dates(s.day)+'　'+(e?opLabel(e[0],e[1]):'入世')+'</b><p>'+esc(s.log.at(-1).text)+'</p>')+
 note('人口 '+fmt(s.population)+' · 年产 '+fmt(s.production)+' · 累计净增产 '+fmt(s.surplus)+' · 功业 '+fmt(Sim.score(s).total))+
 '<div class="row wrap">'+btn('step:'+(i-1),'上一步','outline',i===0)+btn('step:'+(i+1),'下一步','outline',i===ops.length)+'</div>',record?btn('rank','返回百年榜'):btn('journal','返回纪事')+btn('fork:'+i,'在此分叉','primary',i===ops.length));
 $('scrub').onchange=e=>replayView(+e.target.value,record)
}
const dataVersion='hy-1',contactDataVersion='hy-2';
function validPersonId(id,environment){
 if(typeof id!=='string'||!/^p(?:[0-9]|1[0-9]|2[0-46-9]|[3-8][0-9])$/.test(id))return false;
 if(environment==='山林')return ['p0','p28','p29','p30'].includes(id);
 return environment==='都城'||Number(id.slice(1))<=48
}
function validVisitId(id,config,day){
 // Bare IDs are required for compatibility with pre-generation recordings.
 // Once a suffix is present its occupant must actually be alive at that date.
 if(validPersonId(id,config.environment))return true;
 const m=/^(p[0-9]{1,2})g([1-9][0-9]?)$/.exec(id);
 return !!m&&validPersonId(m[1],config.environment)&&
  residentCareer(m[1],config.seed,day)?.generation===Number(m[2])
}
function fingerprint(s){
 let v=0x811c9dc5;
 for(const c of JSON.stringify(s))v=Math.imul(v^c.codePointAt(0),16777619);
 return (v>>>0).toString(16).padStart(8,'0')
}
function rebuild(c,events){
 const error=checkConfig(c);if(error)throw Error(error);
 const s=Sim.create(c);
 if(!Array.isArray(events)||events.length>50000)throw Error('轨迹数量异常');
 for(let e of events){
  if(!Array.isArray(e)||![5,6].includes(e.length)||e.length===6&&(!Number.isFinite(e[5])||e[5]<0||e[5]>=24)||e[2]!==s.day||s.day===Sim.END||!Array.isArray(e[3])||e[3].length!==2||!e[3].every(n=>Number.isFinite(n)&&abs(n)<=1e6)||![0,1].includes(e[4]))throw Error('轨迹时序或坐标错误');
  const [id,arg]=e;
  if(id==='wait'){
   if(!Number.isInteger(arg)||arg<1||arg+s.day>Sim.END)throw Error('推演跨度异常');
   if(c.playRulesVersion===1&&e[4]!==1&&(!s.dead||arg!==Sim.END-s.day))throw Error('生前不能手动快进');
   Sim.advance(s,arg)
  }else if(id==='live-start'){
   if(e.length!==6||typeof arg!=='string'||arg.length>256)throw Error('事务起始记录无效');
   let pair;try{pair=JSON.parse(arg)}catch{throw Error('事务起始记录无效')}
   if(!Array.isArray(pair)||pair.length!==2||!pair.every(x=>typeof x==='string')||!(Sim.liveDuration(...pair)>0)||
      (['talk','learn','trade'].includes(pair[0])&&pair[1]&&!validVisitId(pair[1],c,s.day)))throw Error('事务类型无效');
   const r=Sim.beginLive(s,...pair,secondOfDay(e[5]));if(!r.ok||r.kind!=='pending')throw Error('事务无法开始');
  }else if(id==='live-complete'){
   if(e.length!==6)throw Error('事务完成记录无效');
   const declared=Sim.liveResult(arg),actual=Sim.completeLive(s,secondOfDay(e[5]));
   if(!declared||!actual.ok||JSON.stringify(declared)!==JSON.stringify(Sim.liveResult(actual)))throw Error('事务完成时刻或结果无效');
  }else{
   const special=['dispatch','palace','deliver'].includes(id);
   if(c.playRulesVersion===1&&Sim.liveDuration(id,arg)>0)throw Error('耗时事务必须经过起止记录');
   if(typeof id!=='string'||!Object.hasOwn(Sim.actions,id)||typeof arg!=='string'||arg!==''&&!special&&(!['talk','learn','trade'].includes(id)||!validVisitId(arg,c,s.day))||Sim.cost(s,id,arg))throw Error('轨迹含无效行动');
   Sim.act(s,id,arg)
  }
 }
 return s
}
function packet(withHistory=true){
 const p={version:dataVersion,name:title,config:state.config,events:ops,clock:hour,camera:[cam.x,cam.z,cam.yaw,cam.pitch],goal,speed,digest:fingerprint(state),...(demo?{labOnly:true}:{})};
 p.residents=level.residents.save();
 if(withHistory&&society?.contacts){p.version=contactDataVersion;p.contacts=society.contacts.save()}
 const lost=level.lost.save();if(lost)p.lost=lost;
 const pursuit=level.pursuit.save();if(pursuit)p.pursuit=pursuit;
 const memories=level.recollections.save();if(memories&&withHistory)p.recollections=memories;
 if(withHistory&&streets){
  const history=streets.save(streetBudget(p));if(history)p.street=history
 }
 p.check=fingerprint(p);return p
}
function verify(p){
 if(!p||![dataVersion,contactDataVersion].includes(p.version)||typeof p.name!=='string'||p.name.length>50||!Number.isFinite(p.clock)||p.clock<0||p.clock>=24||!Array.isArray(p.camera)||p.camera.length!==4||!p.camera.every(n=>Number.isFinite(n)&&abs(n)<=1e6))throw Error('版本或视角信息不符');
 if(p.labOnly!==undefined&&p.labOnly!==true)throw Error('实验轨迹标记无效');
 if(p.goal!==undefined&&(!Object.hasOwn(aims,p.goal)||typeof p.goal!=='string')||p.speed!==undefined&&!CLOCK_RATES.includes(p.speed))throw Error('旅程设置无效');
 if(p.version===contactDataVersion&&(p.config?.contextVersion!==1||!p.contacts||typeof p.check!=='string'))throw Error('此版本必须保留接触人口与校验字段');
 if(p.contacts!==undefined&&p.config?.contextVersion!==1)throw Error('接触人口与世界版本不符');
 if(p.check!==undefined){let {check,...fields}=p;if(check!==fingerprint(fields))throw Error('轨迹内容已变化')}
 const s=rebuild(p.config,p.events);
 if(p.contacts!==undefined&&(typeof ContactWorld==='undefined'||!ContactWorld.valid(p.contacts,s.day,s.config.seed)))throw Error('接触人口记录无效');
 if(!validRecollections(p.recollections,s.day,s.config.environment,s.config.seed))throw Error('居民往事无效');
 if(!validStreetHistory(p.street,p.events,s.config.environment,s.config.seed))throw Error('街坊分叉记录无效');
 if(!validResidentSave(p.residents,s.day,s.config.seed)||p.residents?.people.some(row=>!validPersonId(row[0],s.config.environment)))throw Error('居民记录无效');
 if(!validLostSave(p.lost,s.day)||p.lost&&(s.config.environment==='山林'||p.lost.seen.some(id=>!validPersonId(id,s.config.environment))))throw Error('失物记录无效');
 if(!validPursuitSave(p.pursuit,s.day,s.config.seed)||!validPursuitParty(p.pursuit,p.residents)||p.pursuit&&(s.config.environment==='山林'||
  ![p.pursuit.owner,p.pursuit.runner,...p.pursuit.guards,...p.pursuit.witnesses].every(id=>validPersonId(id,s.config.environment))))throw Error('追踪记录无效');
 if(fingerprint(s)!==p.digest){
  if(p.check!==undefined)throw Error('模拟结果与存档不符');
  const legacy=JSON.parse(JSON.stringify(s));legacy.reach=0;
  const seen=new Set();
  for(let [id,who] of p.events)if(['talk','trade','learn'].includes(id)){if(id==='talk'&&!seen.has(who))legacy.reach++;seen.add(who)}
  for(let r of Object.values(legacy.relations))delete r.talked;
  if(fingerprint(legacy)!==p.digest)throw Error('模拟结果与存档不符')
 }
 return s
}
function contactDirty(){return !!society?.contacts&&society.contacts.count()!==savedContactCount}
function save(slot){
 if(!state)return false;
 if(demo&&(slot==='auto'||slot==='fork'))return true;
 let ok=false;
 try{ok=write(slot,packet())}catch{}
 if(slot==='auto'){
  lastContactSave=performance.now();if(ok)savedContactCount=society?.contacts?.count()??0;
  saveProblem=ok?'':'自动存档未写入，当前进度仍在内存。请导出并确认备份，或清理空间后重试。';
  $('saveWarning').hidden=ok;
 }
 if(!ok)toast(slot==='auto'?saveProblem:'未能确认存档写入；请导出当前轨迹。',6000);
 return ok
}
let pendingLoad=null;
function previewLoad(p){
 pendingLoad=null;
 try{
  const s=verify(p);
  pendingLoad=p;
  popup('confirm','已校验 · '+p.digest,'载入这段旅程？',
   block('<b>'+esc(s.config.place)+' · '+calendarStamp(s,p.clock)+'</b>'+note('已历 '+floor(s.day/360)+' 年 '+s.day%360+' 日 · 功业 '+fmt(Sim.score(s).total)))+
   note('载入会替换最近一世的自动存档，手动存档不受影响。'),
   btn('book','返回存档')+btn('applyLoad','确认载入','primary'))
 }catch(e){toast('无法读取 · '+e.message)}
}
function openPacket(p){
 if(!StudyPanel.gate(()=>openPacket(p)))return;
 try{
  const s=verify(p);
  if(state&&!demo&&!save('auto'))return;
  let [x,z,yaw,pitch]=p.camera;
  // Extending a loaded run can append actions and merge consecutive
  // waits. Its verified import stays immutable, including nested positions.
  const history=p.events.map(event=>{
   const row=event.slice();row[3]=event[3].slice();return row
  });
  enterGame(s,history,{x,z,yaw,pitch},p.name,p.clock,{goal:p.goal,speed:p.speed,strict:p.labOnly!==true,trial:p.labOnly===true,residents:p.residents,lost:p.lost,pursuit:p.pursuit,street:p.street,recollections:p.recollections,contacts:p.contacts})
 }
 catch(e){toast('无法读取 · '+e.message)}
}
function fork(i){
 if(!Number.isSafeInteger(i)||i<0||i>ops.length)return;
 const sub=ops.slice(0,i),s=rebuild(state.config,sub);
 if(!save('fork'))return;
 const past=i===ops.length?{residents:level.residents.save(),lost:level.lost.save(),pursuit:level.pursuit.save(),street:streets.save(),recollections:level.recollections.save()}:streets.fork(i);
 if(society?.contacts)past.contacts=society.contacts.prefix(s.day,secondOfDay(ops[i]?.[5]??hour),i);
 let [x,z]=ops[i]?.[3]||[cam.x,cam.z];
 enterGame(s,sub,{x,z},'支线 '+i+' · '+dateY(s.year),ops[i]?.[5]??hour,{...past,goal,speed:0,strict:normalTimeline(),trial:demo,...(s.config.avatar==='workshop'?{localModel:AvatarLibrary.current}:{})});toast(demo?'已进入试玩分支，个人存档不受影响。':'已在第 '+i+' 次行动后分叉，原时间线已保留。')
}
function rankList(){let arr=read('rank',[]);return Array.isArray(arr)?arr.filter(p=>p&&p.labOnly!==true&&typeof p.digest==='string').slice(-40):[]}
function addRank(){
 const p=packet(false);if(verify(p).day!==Sim.END)return;
 const arr=rankList().filter(a=>a.digest!==p.digest);arr.push(p);
 if(!write('rank',arr.slice(-40)))toast('榜单保存失败，请导出备份。')
}
function rank(){
 let entries=[];for(let p of rankList()){
  try{const s=verify(p);if(s.day===Sim.END)entries.push([p,Sim.score(s).total])}catch{}
 }
 entries.sort((a,b)=>b[1]-a[1]);const normal=entries.filter(([p])=>String(p.config.weights)===String(defaultW));
 popup('rank','本机记录  /  完成百年后入榜','百年榜',
 note('已重算每条轨迹。默认权重同榜，自定权重另列。只保留最近 40 条完整记录，导入他人百年轨迹也可同场比较。')+
 (entries.length?[normal,entries.filter(item=>!normal.includes(item))].map((arr,j)=>arr.length?'<h3>'+(j?'自定权重 · 仅展示':'默认权重')+'</h3>'+arr.map(([p,n],i)=>'<div class="lineitem flex"><div><b>'+(i+1)+'　'+esc(p.config.place)+' · '+dateY(p.config.year)+'</b>'+note(esc(p.name)+' · '+p.digest)+'</div><div class="metric">'+fmt(n)+'</div>'+chip('review:'+p.digest,'回看')+'</div>').join(''):'').join(''):block('尚无人走完百年。'+note('先开试田、授业，再点「推演至百年」，看看你能留下什么。'))),
 btn('import','导入轨迹')+btn('close','返回','primary'))
}
function book(){
 let html=note(demo?'试玩不会自动保存，也不写入百年榜。写入任一手动存档后，便可作为普通旅程读取。':'自动存档记录最近一世。手动存档用于保留不同旅程，本机与在线页面分别存储。');
 if(saveProblem)html+=block('<b>当前进度尚未保存</b>'+note(esc(saveProblem))+btn('retryAuto','重试自动存档','primary'));
 for(let [k,label] of Object.entries({auto:'最近一世',fork:'分叉前',one:'卷一',two:'卷二',three:'卷三'})){
  const p=read(k);let info=hasSavedSlot(k)?'存档无法读取，原数据未改动':'空白';
  if(p){try{const s=verify(p);info=esc(p.config.place)+' · '+calendarStamp(s,p.clock)+' · 已历 '+floor(s.day/360)+' / 100 年 · '+esc(p.name)}catch{info='版本不符或轨迹损坏'}}
  html+='<div class="flex lineitem"><div class="grow"><b>'+label+'</b>'+note(info)+'</div>'+(p?chip('load:'+k,'读取')+chip('exportSlot:'+k,'导出'):'')+(state&&!['auto','fork'].includes(k)?chip('save:'+k,hasSavedSlot(k)?'覆盖':'写入'):'')+'</div>'
 }
 const oldEntries=Object.entries({auto:'最近一世',fork:'分叉前',one:'卷一',two:'卷二',three:'卷三'}).filter(([k])=>legacySlot(k));
 if(oldEntries.length)html+='<details><summary>旧版存档（原样保留）</summary>'+oldEntries.map(([k,label])=>'<div class="flex lineitem"><b>'+label+'</b>'+chip('loadLegacy:'+k,'查看与载入')+'</div>').join('')+'</details>';
 popup('book','本地时间线','行旅存档',html+block(note('导出与导入均支持最多 32 MiB JSON；不会删减已见居民。旧版存档独立保留。工坊模型请另存造型包。分享前请确认没有私人信息。下载后请确认文件实际保存。')),btn('import','导入轨迹')+(state?btn('export','导出当前轨迹','primary'):''))
}
function exportRun(p=packet()){
 let u;
 try{
  if(!p)throw Error('没有可导出存档');
  const text=archiveText(JSON.stringify(p)),blob=new Blob([text],{type:'application/json'});
  if(blob.size>archiveMaxBytes)throw Error('轨迹超过 32 MiB');
  // Verify the serialized representation, not just the in-memory source.
  const restored=JSON.parse(text);verify(restored);
  if(restored.check!==p.check||restored.contacts?.rows.length!==p.contacts?.rows.length)throw Error('备份校验失败');
  u=URL.createObjectURL(blob);const a=document.createElement('a');
  a.download='hundred-years-'+p.digest+'.json';a.href=u;a.click();
  const url=u;setTimeout(()=>URL.revokeObjectURL(url),10000);
  toast('轨迹校验通过，已请求下载；请确认文件保存完成。')
 }catch(e){if(u)URL.revokeObjectURL(u);toast('导出失败 · '+e.message,6000)}
}
$('upload').onchange=async e=>{
 let file=e.target.files[0];e.target.value='';if(!file)return;
 pendingLoad=null;
 try{
  if(!Number.isFinite(file.size)||file.size<0||file.size>archiveMaxBytes)throw Error('文件超过 32 MiB 或大小无效');
  let p=JSON.parse(archiveText(await file.text()));previewLoad(p)
 }catch(e){toast('导入失败 · '+e.message)}
};
const journeyInfo=[
 ['街坊初见','坊南 · 清晨','问织工「织坊怎么走」，请她亲自带路。','按 E 交谈，问织坊在哪里，邀请织工带路。Q 找街坊，R 呼喊。'],
 ['提灯夜渡','渡口 · 入夜','带一盏灯，沿木桥走过深夜的河面。','向前走上桥。L 可熄灯，Esc 可以切换细雨。'],
 ['走进织坊','织坊 · 清晨','从织机旁回到街道，看看光线怎样变化。','按 S 退出敞开的门，按 W 回到织机旁。'],
 ['开一块田','田垄 · 待垦','在荒地上选种、开渠，把新法教给邻里。','按 E 查看田头禾牌，选择「开试田」。'],
 ['麦浪初黄','田垄 · 成熟','看新渠和金色作物，一直等到收割。','按 E 查看试田，选择「等到收割」。'],
 ['新法传世','百年 · 有干预','试种、通渠、授业，查阅百年人口与产出。',''],
 ['照旧耕作','百年 · 对照','沿用同一开局和灾变，观察没有开田的结果。',''],
 ['东街遗物','街坊 · 见闻','一只红色货囊落在脚边。谁看见了，又是谁丢的？','按 E 查看红布货囊。拾起后可以呼唤失主，或自己去找他。'],
 ['北市追踪','街坊 · 追逐','布贩大声求助。追上去、报信，或看看这场追逐的结局。','留意背绛红布卷的人。按 R 报信，Q 跟踪，靠近按 E 拦下。']
];
function tours(){
 return withScenes(['journeys'],'试玩路线',()=>{
  popup('tours','唐初长安  /  九段行旅','试玩路线',
   note('普通开局和实时长街使用 1×。九段固定示例在原时刻暂停日历。试玩不会覆盖个人自动存档。')+
   '<div class="row wrap liveStarts">'+chip('live:traveler','随机本体 · 身穿长安')+chip('live:realtime','实时长街 · 1×')+chip('live:pace','与织工慢行')+chip('live:city','108 坊长安城')+chip('live:xuanwu','玄武门前一月')+chip('live:relief','贞观旱情')+chip('live:million','百万众生')+'</div>'+
   '<div class="routes">'+journeyInfo.map(([name,when,copy],i)=>
    btn('tour:'+i,'<span class="tourN">0'+(i+1)+'</span><span><b>'+name+'</b><small>'+when+'</small><span class="note">'+copy+'</span></span>'+icon('arrow'),'tourCard')).join('')+'</div>',
   btn('close',state?'继续行旅':'返回标题')+btn('compareTours','对照两条百年历史','primary'),true)
 })
}
function launchTour(i,entry='',shot){
 if(!journeyInfo[i]||!StudyPanel.gate(()=>launchTour(i,entry,shot)))return;
 const p=sampleJourneys()[i>=7?0:i];if(!p)return;
 try{
  const s=verify(p),[x,z,yaw,pitch]=p.camera;
  if(state&&!demo&&!save('auto'))return;
  if(['traveler','arrival','journey','modern','market','world','million','annals','geo','history','city','capital','xuanwu','relief','drought','avenue','mingde','westmarket','palace','realtime','street'].includes(entry)){
   const config={...p.config,worldVersion:1};
   const modern=['traveler','arrival','journey','modern','market'].includes(entry);
   if(modern)Object.assign(config,{mode:'body',avatar:'custom',character:TravelerProfile.random(numSeed()),memory:false});
   const modernView=entry==='journey'?0:entry==='modern'?3:entry==='arrival'?1:2;
   const op=[],person=Sim.create(config);
   const timeline=Chronicle.catalog(config);
   const id=entry==='xuanwu'?PalaceChronicle.id:['relief','drought'].includes(entry)?'tang-628-drought':'';
   const day=id?timeline.find(e=>e.id===id).day-(entry==='xuanwu'?30:18):entry==='history'?3630:0;
   if(day){
    Sim.act(person,'observe');op.push(['observe','',0,[0,13.5],0,9]);
    Sim.advance(person,day);op.push(['wait',day,0,[0,13.5],0,9])
   }
   const descriptions={traveler:'身穿长安',journey:'第一人称',arrival:'走进西市',modern:'长安留影',market:'东市',xuanwu:'玄武门前一月',relief:'贞观旱情',drought:'贞观旱情',city:'长安城坊',million:'百万众生',avenue:'朱雀大街',mingde:'明德门',palace:'太极殿',westmarket:'西市'};
   // Demo entry positions share the same coordinates as the city atlas.
   const stop=({traveler:'w1-4',arrival:'w1-4',modern:'w1-4',market:'w8-4',journey:'mingde',avenue:'axis',mingde:'mingde',palace:'hall',westmarket:'w1-4',xuanwu:'xuanwu'})[entry];
   if(entry==='palace'){config.role='ruler';return enterGame(Sim.create(config),[],startPos(),descriptions[entry],9,{entry,opening:stop,goal:'free',speed:1,trial:true,hint:'太极殿前 · 君主身份试玩。按 M 打开城坊图。'})}
   return enterGame(person,op,startPos(),descriptions[entry]||'长安行旅',modern?15.6:9,{goal:'free',speed:1,trial:true,route:0,entry,opening:stop,
    view:modern?modernView:0,hint:modern?config.character.name+' · N 换视角，拖动绕看，W 开始行走，M 看长安。':'按 I 看天下 · M 查城坊。此为隔离测试路线，不计入正式存档或榜单。'})
  }
  const at=i===8?{x:.15,z:-6.4,yaw:.18,pitch:-.055}:i===7?{x:.63,z:10.6,yaw:.28,pitch:-.472}:{x,z,yaw,pitch};
  return enterGame(s,p.events,at,i>=7?journeyInfo[i][0]:p.name,p.clock,{goal:i>=7?'free':p.goal,speed:['realtime','street','pace'].includes(entry)?1:0,trial:true,route:i,entry,shot,hint:journeyInfo[i][3]})
 }catch{toast('示例旅程校验未通过，请确认已更新完整目录。')}
}
function compareTours(){
 const [changed,base]=sampleJourneys().slice(5).map(verify);
 popup('compareTours','同一起点  /  618 年至 718 年','如果当初没有开田',
  note('两条旅程共用同一个世界种子和灾变。第 5 天起，一条试种、修渠并授业，另一条维持原状。')+
  '<div class="ledger"><div><b>百年结果</b><b>推行新法</b><b>照旧耕作</b></div>'+
  [['地方人口','population','人'],['年产出','production','份'],['累计净增产','surplus','份'],['采用率','adoption','%']].map(([label,k,u])=>'<div><span>'+label+'</span><b>'+fmt(changed[k])+u+'</b><span>'+fmt(base[k])+u+'</span></div>').join('')+'</div>'+
  block('<b>当地多养活了 '+fmt(changed.population-base.population)+' 人</b>'+note('这是本局的模拟结果。回到开田前，可以选择另一条路。'))+
  '<div class="row wrap">'+chip('tour:5','查看新法结算')+chip('tour:6','查看对照结算')+'</div>',
  btn('tours','返回路线')+btn('tour:3','回到开田前','primary'))
}
function styleControls(){
 return '<h3>人物风格</h3><div class="row wrap">'+chip('style:anime','CG 动漫',humanStyle==='anime')+
  chip('style:natural','写实',humanStyle==='natural')+'</div>'
}
function changeStyle(style){
 if(!['anime','natural'].includes(style)||style===humanStyle)return;
 humanStyle=style;write('humanStyle',style);
 if(portraitView.active)portraitView.styleChanged();
 else if(modal==='menu')$('styleSettings').innerHTML=styleControls();
 if(state)drawFrame(0)
}
function menu(){
 voices.refresh();
 popup('menu','百年行旅 / 离线单机','旅途小憩',note(demo?'试玩进度不会自动保存。可在行旅存档中手动另存。':'日历与行动已暂停。'+(saveProblem?'当前进度尚未写入，请进入存档页。':'退出到标题画面时自动保存。'))+
 '<h3>天色 · '+skies[localWeather(state)]+'</h3><div class="row wrap">'+Object.entries(skies).map(([id,label])=>chip('sky:'+id,label,skyMode===id)).join('')+'</div>'+note('天色影响光照、能见度和环境声。下雨时街坊会避雨，车马会减速。自动天色随地理和时辰推演。手动天色不改变史事和计分。')+
 '<div id="voiceSettings">'+voiceControls()+'</div><div id="stepSettings">'+stepControls()+'</div>'+
 '<div id="styleSettings">'+styleControls()+'</div>'+
 '<h3>画面精度</h3><div class="row wrap">'+[.67,1,1.24].map((n,i)=>chip('quality:'+n,['流畅','标准','精细'][i],detail===n)).join('')+'</div>'+note('精细档启用 2K 面部贴图。V 看手，L 点灯，按住 Z 凝视，U 隐藏界面。Q 街坊，R 呼喊。')+
 '<div class="grid" style="margin-top:16px">'+btn('guide','游玩指南')+btn('book','行旅存档')+btn('rank','百年榜')+btn('tours','隔离测试路线')+btn('workshop','居民造型工坊')+btn('study','数据与参与')+btn('home','返回标题')+'</div>',btn('close','继续行旅','primary'))
}
function command(op){
 if(busy)return;
 if(withdrawalRecovery&&!['export','home','leaveUnsaved'].includes(op))return;
 if(state&&!modal){
  settleCalendar();
  if(modal)return
 }
 let [k,id,arg]=op.split(':');
 if(k==='sound'){sound=!sound;if(!sound){ambience?.stop();ambience=null}write('sound',sound);soundIcon();clickSound();return}
 clickSound();
 switch(k){
 case 'footsteps':localFootsteps=!localFootsteps;write('footsteps',localFootsteps);
  $('stepSettings').innerHTML=stepControls();break;
 case 'voice':voices.setEnabled(!voices.status().enabled);$('voiceSettings').innerHTML=voiceControls();break;
 case 'live':if(['traveler','modern','journey','realtime','pace','world','city','xuanwu','relief','million','avenue','mingde','westmarket','palace'].includes(id))launchTour(0,id);break;
 case 'world':case 'droughtClue':case 'droughtCheck':case 'droughtChoice':case 'droughtSubmit':case 'learningKind':case 'learningChoice':case 'learningCheck':case 'learningApply':case 'contact':case 'contactPage':case 'atlas':case 'worldEvent':case 'bio':case 'personKey':case 'person':case 'region':
 case 'palace':case 'dispatch':case 'prove':case 'historyJump':case 'rethink':case 'deliver':case 'city':case 'localMap':
  return worldPanel.command(k,id,arg);
 case 'pace':
  if(!state||modal)break;
  slowPace=!slowPace;viewButtons();
  toast(slowPace?'慢走 · 每秒约 0.88 米，按 K 切回正常步速':'恢复正常步速');break;
 case 'lead':guideView.act(id);break;
 case 'inquire':streetInquiry.send(id,arg);break;
 case 'chase':chaseView.act(id);break;
 case 'style':changeStyle(id);break;
 case 'portrait':portraitView.command(id,arg);break;
 case 'pouch':socialView.pouchAct(id);break;
 case 'neighbors':socialView.menu();break;
 case 'signal':socialView.signal(id,arg);break;
 case 'favor':socialView.useOffer(id,arg);break;
 case 'locate':socialView.locate(id);break;
 case 'meet':socialView.meet(id);break;
 case 'study':StudyPanel.open();break;
 case 'dataReview':StudyPanel.review();break;
 case 'syncData':StudyPanel.sync();break;
 case 'withdraw':StudyPanel.confirm();break;
 case 'withdrawNow':StudyPanel.withdraw();break;
 case 'decline':StudyPanel.reject();break;
 case 'participate':StudyPanel.approve();break;
 case 'exportSlot':if(['auto','fork','one','two','three'].includes(id))exportRun(read(id));break;
 case 'workshop':Workbench.open(id||'');break;
 case 'enter':start();break;
 case 'tours':tours();break;
 case 'portraitTour':if(state)launchTour(0,'portrait');else openDemo('portrait');break;
 case 'tour':launchTour(+id);break;
 case 'compareTours':compareTours();break;
 case 'retryScene':if(retryScene){closePanel();retryScene()}break;
 case 'hour':waitFor(+id);break;
 case 'perspective':TravelerView.tap();break;
 case 'travelShot':TravelerView.photograph();break;
 case 'glance':if(TravelerView.modern())TravelerView.switchTo(0);glance=!glance;$('toast').hidden=true;viewButtons();break;
 case 'lantern':lantern=!lantern;if(lantern)glance=false;viewButtons();break;
 case 'immersive':hiddenUI=!hiddenUI;framing();$('toast').hidden=true;break;
 case 'sky':if(Object.hasOwn(skies,id)){skyMode=id;write('skyMode',id);closePanel();toast('天色 · '+skies[localWeather(state)])}break;
 case 'quality':detail=+id;write('quality',detail);closePanel();break;
 case 'fresh':beginPersonalJourney();break;
 case 'era':choose(id);break;
 case 'setup':setup();break;
 case 'look':Workbench.edit();break;
 case 'importLook':AvatarLibrary.chooseFile();break;
 case 'relinkLook':AvatarLibrary.chooseFile(true);break;
 case 'skipLook':AvatarLibrary.resume(null);break;
 case 'saveLook':AvatarLibrary.exportLook();break;
 case 'shapeLook':Workbench.shape();break;
 case 'dropLook':AvatarLibrary.remove();break;
 case 'dropLookNow':AvatarLibrary.drop();break;
 case 'undoDrop':AvatarLibrary.details();break;
 case 'accept':case 'begin':if(confirmConfig()&&k==='begin')start();break;
 case 'ability':{const t=['','语言礼仪','农业水利','医疗救护','工艺技术','航海贸易','政治外交'][+id];$('system').value=t?[$('system').value,t].filter(Boolean).join('，').slice(0,180):'';preview();break}
 case 'dice':$('seed').value=numSeed();break;
 case 'resetW':document.querySelectorAll('#weights input').forEach((el,i)=>el.value=defaultW[i]);break;
 case 'close':closePanel();break;
 case 'guide':guide();break;
 case 'menu':menu();break;
 case 'actions':case 'interact':actions(k==='interact');break;
 case 'act':{
  const who=arg&&level.folks.find(f=>f.id===arg);
  if(who&&(level.pursuit.status().phase==='running'||socialView.occupied(who)||dist(who,cam)>3.85||!level.canSee(cam,who))){
   toast('眼下不方便交谈，等街上安静后再靠近对方。');return
  }
  apply(id,arg);break
 }
 case 'reply':reply(id,+arg);break;
 case 'time':timePanel();break;
 case 'wait':apply('wait',+id);break;
 case 'speed':
  if(normalTimeline()){toast('正常游戏固定自然流速。');break}
  if(!state||state.day>=Sim.END||!CLOCK_RATES.includes(+id))break;
  speed=+id;setAnchor();save('auto');closePanel();
  toast(speed===1?'实时 1× · 现实一秒，游戏一秒':speed?'时间流速 ×'+speed:'日历已暂停，仍可自由走动');break;
 case 'finish':finish();break;
 case 'journal':journal();break;
 case 'goal':goal=id;save('auto');journal();break;
 case 'score':scores();break;
 case 'rank':rank();break;
 case 'map':if(level.city)worldPanel.show('city');else mapPanel();break;
 case 'go':go(+id);break;
 case 'clearNav':nav=null;closePanel();break;
 case 'fork':fork(+(id??$('forkAt').value));break;
 case 'replay':replayView(0);break;
 case 'step':replayView(+id,archive);break;
 case 'book':book();break;
 case 'retryAuto':if(state&&!demo&&save('auto')){book();toast('自动存档已写入并核对。')}break;
 case 'load':if(id==='auto')openPacket(read(id));else previewLoad(read(id));break;
 case 'loadLegacy':{const p=legacySlot(id);if(p)previewLoad(p);break}
 case 'applyLoad':openPacket(pendingLoad);pendingLoad=null;break;
 case 'review':{
  const record=rankList().find(p=>p.digest===id);
  try{verify(record);replayView(record.events.length,record)}catch{toast('该轨迹无法回看')}break
 }
 case 'save':if(hasSavedSlot(id))popup('save','手动存档','替换这份存档？',note('此卷旧内容将被当前时间线覆盖。'),btn('book','取消')+btn('write:'+id,'确认覆盖','primary'));else if(save(id))book();break;
 case 'write':if(save(id))book();break;
 case 'import':$('upload').click();break;
 case 'export':exportRun();break;
 case 'home':home();break;
 case 'leaveUnsaved':if(withdrawalRecovery&&!Research.allowed)home(true);break;
 }
}
document.addEventListener('click',e=>{let b=e.target.closest('button[data-do]');if(b&&!b.disabled)command(b.dataset.do);else if(e.target===$('veil'))closePanel()});
window.addEventListener('pagehide',()=>{if(state&&!demo&&contactDirty())save('auto')});
window.addEventListener('beforeunload',e=>{
 if(state&&!demo&&contactDirty()&&!saveProblem)save('auto');
 if(state&&!demo&&saveProblem){e.preventDefault();e.returnValue=''}
});
window.addEventListener('keydown',e=>{
 if(Workbench.active){if(e.code==='Escape')Workbench.close();return}
 if(busy)return;
 // Keep text composition, including pinyin candidates and Latin Z,
 // separate from in-game shortcuts.
 if(e.isComposing)return;
 if(modal==='world'&&!e.repeat&&(e.code==='Enter'||e.code==='NumpadEnter')){
  if(e.target?.id==='citySearch'){e.preventDefault();command('city:find');return}
  if(peopleAtlas.enter(e.target?.id)){e.preventDefault();return}
 }
 if(modal&&e.target?.id==='sayInput'&&e.code!=='Escape'&&e.code!=='Tab'){
  if(e.code==='Enter'||e.code==='NumpadEnter'){
   e.preventDefault();if(!e.repeat)streetInquiry.send('send')
  }
  return
 }
 if(portraitView.key(e)){e.preventDefault();return}
 if(e.code==='Escape'&&hiddenUI&&!modal){hiddenUI=false;framing();return}
 if(e.code==='Escape'){
  if(modal)closePanel();
  else if(state&&!document.pointerLockElement){settleCalendar();if(!modal)menu()}
  return
 }
 if(modal){
  if(e.code==='Tab'){let nodes=Array.from($('panel').querySelectorAll('button:enabled,select:enabled,input:enabled,summary,textarea')).filter(n=>n.offsetWidth);
   if(e.shiftKey&&document.activeElement===nodes[0]){e.preventDefault();nodes.at(-1).focus()}else if(!e.shiftKey&&document.activeElement===nodes.at(-1)){e.preventDefault();nodes[0].focus()}}
  return
 }
 if(!state)return;
 if(e.ctrlKey||e.metaKey||e.altKey)return;
 const cmd={KeyO:'travelShot',KeyN:'perspective',KeyI:'world:overview',KeyK:'pace',KeyQ:'neighbors',KeyX:'signal:explain',KeyR:'signal:shout',KeyG:'signal:greet',KeyV:'glance',KeyL:'lantern',KeyU:'immersive',KeyE:'interact',KeyF:'actions',KeyM:'map',KeyT:'time',KeyJ:'journal',KeyC:'score',KeyB:'book',KeyP:'speed:'+(speed?0:1),KeyH:'guide'}[e.code];
 if(cmd){e.preventDefault();if(!e.repeat)command(cmd);return}
 if(e.code==='Space'){e.preventDefault();if(!e.repeat)jump()}
 keys[e.code]=1
});
window.addEventListener('keyup',e=>keys[e.code]=0);
window.addEventListener('blur',()=>{quiet();release()});
window.addEventListener('pagehide',()=>{pauseForVisibility(true);quiet(true)});
function changedVisibility(){
 if(!document.hidden&&!Research.permitted()&&state){StudyPanel.withdraw(true);return}
 pauseForVisibility(!!document.hidden)
}
window.addEventListener('pageshow',changedVisibility);
document.addEventListener('visibilitychange',changedVisibility);
let drag=null;
const look=(dx,dy)=>{if(state&&!modal){if(TravelerView.look(dx,dy))return;if(glance&&abs(dy)>1){glance=false;viewButtons()}cam.yaw+=dx*.0043;cam.pitch=clamp(cam.pitch-dy*.0043,-1.34,1.34)}};
$('view').onpointerdown=e=>{if(!drag&&!document.pointerLockElement){drag={id:e.pointerId,x:e.clientX,y:e.clientY};$('view').setPointerCapture(e.pointerId)}};
$('view').onpointermove=e=>{if(drag?.id===e.pointerId&&!document.pointerLockElement){look(e.clientX-drag.x,e.clientY-drag.y);drag.x=e.clientX;drag.y=e.clientY}};
$('view').onlostpointercapture=e=>{if(drag?.id===e.pointerId)drag=null};
$('view').ondblclick=()=>{if(matchMedia('(pointer:fine)').matches)$('view').requestPointerLock?.()?.catch(()=>toast('拖动画面也可以环视。'))};
document.addEventListener('mousemove',e=>{if(document.pointerLockElement=== $('view'))look(e.movementX,e.movementY)});
function joy(e){const b=$('pad').getBoundingClientRect();let x=e.clientX-b.left-b.width/2,y=e.clientY-b.top-b.height/2,m=max(34,hypot(x,y));stickX=x/m;stickY=y/m;$('knob').style.transform='translate('+stickX*34+'px,'+stickY*34+'px)'}
$('pad').onpointerdown=e=>{$('pad').setPointerCapture(e.pointerId);joy(e)};
$('pad').onpointermove=e=>{if($('pad').hasPointerCapture(e.pointerId))joy(e)};
$('pad').onlostpointercapture=()=>{stickX=stickY=0;$('knob').style.transform=''};
$('jump').onpointerdown=jump;
window.addEventListener('resize',()=>{if(!state)paint($('art'),custom.era)});
$('view').addEventListener('webglcontextlost',e=>{e.preventDefault();quiet(true);if(state)save('auto');toast('图形上下文丢失，请刷新后读取最近一世。',30000)});
soundIcon();front();
if(typeof location!=='undefined'&&location.hash&&!Workbench.arrival(location.hash.slice(1)))openDemo(location.hash.slice(1));
