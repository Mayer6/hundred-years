'use strict';
// Isolated same-origin client. Existing offline index and saves are untouched.
// Only authoritative HTTP state can change coordinates, dates, food or NPCs.
const el=id=>document.getElementById(id);function toast(t){el('status').textContent=t}
let worldData=null,sceneData=null,gpu=null,level=null,renderHash=null,visualState=null,visualEvents=null,visualGeometryHash=null,selected=null,busy=false,focus='',renderedIds=new Set(),visualIds=new Map(),poseBuffers=new Map(),frameError=null,geometryParity=false,frames=0,lastDraw=0,renderReady=false,viewDirty=false;
const keys=new Set(),jobProxy={农人:'farmer',织工:'weaver',商贩:'merchant',陶工:'merchant',木匠:'merchant',医者:'healer',先生:'scholar',船家:'sailor',卫士:'guard',牧人:'farmer',铁匠:'merchant',书吏:'scholar',孩童:'child'};
async function api(url,body){const resp=await fetch(url,body===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});const value=await resp.json();if(!resp.ok)throw Error(value.error);return value}
const base=()=>'/v1/worlds/'+worldData.id;
const normalPreview=new URLSearchParams(location.search).get('normal')==='1';
const normalWorld=()=>worldData?.playRulesVersion===1;
async function task(fn){if(busy)return;busy=true;try{await fn()}catch(e){toast(e.message);if(!worldData)el('setupError').textContent=e.message}finally{busy=false}}
async function hashJson(value){const b=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(value)));return Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,'0')).join('')}
async function setupRender(){
 const data=await api(base()+'/render-state');
 if(!gpu){
  const {state}=data;await Stream.ensure([...Stream.initial(state.config,data.geometry.sites[0]),...data.loaded,'rain']);gpu=renderer(el('worldCanvas'));if(!gpu)throw Error('该设备无法运行 WebGL2');
 }
 if(level&&visualState&&visualGeometryHash===data.geometry.hash&&JSON.stringify(visualState.config)===JSON.stringify(data.state.config)){
  // Keep the renderer/mesh cache alive on a talk or calendar step; update
  // the precise server-supplied visual state and event prefix in place.
  Object.assign(visualState,structuredClone(data.state));
  visualEvents.length=0;for(const e of data.events)visualEvents.push(e);level.update()
 }else{
  visualState=structuredClone(data.state);visualEvents=structuredClone(data.events);
  level=gpu.stage(()=>world(gpu,visualState,visualEvents));visualIds.clear();poseBuffers.clear()
 }
 const actual=await hashJson({walls:level.walls,sites:level.sites});
 geometryParity=actual===data.geometry.hash;if(!geometryParity)throw Error('场景与服务器几何不一致，停止展示');
 visualGeometryHash=data.geometry.hash;renderHash=data.stateHash;

}
function formatTime(hour){const sec=Math.round(hour*3600)%86400;return [Math.floor(sec/3600),Math.floor(sec/60)%60,sec%60].map(n=>String(n).padStart(2,'0')).join(':')}
function hud(){const s=worldData.state;el('timeControl').hidden=![1,2].includes(sceneData?.terrain.scheduleVersion);el('wait').hidden=normalWorld();el('relax').hidden=!normalWorld();el('story').hidden=!normalWorld();el('story').disabled=!!s.dead;el('relax').disabled=!!s.dead;el('talk').disabled=normalWorld()&&worldData.state.dead;el('promises').disabled=normalWorld()&&worldData.state.dead;el('stats').textContent=worldData.calendarYear+'年 · 第'+worldData.day+'日 '+formatTime(worldData.hour)+'　口粮 '+s.food+'　钱 '+s.coins+'　已见 '+worldData.population.seen+'　'+(sceneData?.weather.label??'');el('worldId').value=worldData.id}
async function sync(force=false){sceneData=await api(base()+'/scene?region=0');if(force||renderHash!==worldData.stateHash)await setupRender();hud()}
async function load(id){renderReady=false;worldData=await api('/v1/worlds/'+id);if(worldData.render.scene!=='authoritative-town'){worldData=null;throw Error('此编号不是城坊实验时间线')}
 selected=null;focus='';await sync(true);el('setup').hidden=true;el('controls').hidden=false;el('actions').hidden=false;el('controls').style.display='grid';el('actions').style.display='flex';
 // Once the actual scene is ready, commit those same logical visible IDs.
 const c=sceneData.player;await command({kind:'move',dx:0,dz:0,yaw:c.yaw,pitch:c.pitch,aspect:Math.max(.3,Math.min(3,innerWidth/innerHeight))});renderReady=true;}
function visualSeed(actor,job){
 const key=actor.id+':'+job;let s=visualIds.get(key);if(s!==undefined)return s;
 s=actor.visualSeed>>>0;
 // This is an OLD art proxy, not full genome reconstruction. Hold the seed
 // stable by identity/job and choose the matching visible gender.
 for(let i=0;i<128&&portraitTraits(job,s,'tang',Math.max(18,actor.age)).female!==actor.genome.female;i++)s=(s+2654435761)>>>0;
 visualIds.set(key,s);return s
}
function draw(t){
 requestAnimationFrame(draw);if(!renderReady||!level||!sceneData||!geometryParity||frameError||document.hidden||t-lastDraw<40)return;lastDraw=t;
 const c={...sceneData.player,aspect:innerWidth/innerHeight,style:'natural',serverOnly:true},hour=sceneData.hour,time=t/1000,rain=sceneData.weather.sky==='rain'?1:0;
 try{const objects=level.visible(c,time,hour,null,undefined,rain,.78);objects.rain=rain;objects.fog=sceneData.weather.sky==='fog'?1:rain?.44:0;
  // Never render the offline cast in server mode. The world renderer is
  // used for its existing environment only; all characters come from
  // the actual visible server response.
  const ids=new Set(sceneData.visibleIds),actors=sceneData.actors.filter(a=>ids.has(a.id));renderedIds=new Set();gpu.crowd.begin();
  for(const a of actors){
   const job=jobProxy[a.job]||'merchant',seed=visualSeed(a,job),d=Math.hypot(c.x-a.x,c.z-a.z),lod=d<5?0:d<13?1:2,
    traits=portraitTraits(job,seed,'tang',a.age),m=gpu.crowd.request('srv:'+a.id,job,'tang',seed,lod,d,selected===a.id,'natural',a.age);
   if(!m)continue;
   const scale=a.appearance.heightCm/100/Math.max(.2,traits.height),rot=a.facing;
   let joints;if(lod!==2){if(!poseBuffers.has(a.id))poseBuffers.set(a.id,new Float32Array(256));const action=a.schedule?.moving?'walk':'idle',meters=a.schedule?.progressMeters??0;
    joints=humanPose(job,seed,action,a.schedule?.moving?sceneData.hour*3600:time,meters*5.2,0,1,poseBuffers.get(a.id),{style:'natural',age:a.age,era:'tang'})}
   objects.push({mesh:m,x:a.x,z:a.z,y:0,rot,scale,radius:2,person:true,art:'natural',joints,actorId:a.id,identity:(seed%7919)/7919,maturity:traits.maturity,complexion:traits.complexion,female:traits.female,footTall:traits.tall,footBreadth:traits.breadth});
   renderedIds.add(a.id)
  }
  gpu.crowd.end();gpu.render(c,objects,time,hour,sceneData.day,.78);frames++;
 }catch(e){frameError=String(e);toast('画面暂不可用：'+e.message)}
}
requestAnimationFrame(draw);
async function command(body){const old=worldData.stateHash;worldData=await api(base()+'/commands',{expectedRevision:worldData.revision,commandId:crypto.randomUUID(),...body});await sync(old!==worldData.stateHash);const e=worldData.effect;
 if(e.kind==='move')toast(e.blocked?'前面有障碍':'');else if(e.kind==='talk')toast('已和本人攀谈。');else if(e.kind==='sight')toast('见到 '+e.visible.length+' 位街坊。');else if(e.kind==='commitment')toast(({promised:'只记录约定，不扣口粮。',declined:'暂不答应。',explained:'已说明情况。',fulfilled:'已兑现两份口粮。'})[e.status]??'约定已更新。');else if(e.kind==='relax'||e.kind==='live-story')toast(e.memo);else if(e.kind==='aid')toast('已当面交付两份口粮。');else if(e.kind!=='tick')toast('已由服务器更新世界。');
}
function movement(k){return task(async()=>{if(!sceneData)return;const c=sceneData.player;let dx=0,dz=0,yaw=c.yaw;const step=.8;if(k==='turn-left')yaw-=.30;if(k==='turn-right')yaw+=.30;if(k==='forward'){dx=Math.sin(yaw)*step;dz=-Math.cos(yaw)*step}if(k==='back'){dx=-Math.sin(yaw)*step;dz=Math.cos(yaw)*step}if(k==='left'){dx=-Math.cos(yaw)*step;dz=-Math.sin(yaw)*step}if(k==='right'){dx=Math.cos(yaw)*step;dz=Math.sin(yaw)*step}yaw=Math.atan2(Math.sin(yaw),Math.cos(yaw));await command({kind:'move',dx,dz,yaw,pitch:c.pitch,aspect:Math.max(.3,Math.min(3,innerWidth/innerHeight))});if(focus==='people')showPeople();else if(focus==='relax')showRelax();else if(focus==='story')showStory()})}
for(const b of document.querySelectorAll('[data-step]'))b.onclick=()=>movement(b.dataset.step);
const control={KeyW:'forward',KeyS:'back',KeyA:'left',KeyD:'right',ArrowLeft:'turn-left',ArrowRight:'turn-right'};
document.addEventListener('keydown',e=>{if(!worldData||e.target.tagName==='INPUT'||!control[e.code])return;e.preventDefault();keys.add(e.code);if(!e.repeat)movement(control[e.code])});
document.addEventListener('keyup',e=>keys.delete(e.code));window.addEventListener('blur',()=>keys.clear());window.addEventListener('resize',()=>{viewDirty=true;renderReady=false});setInterval(()=>{
 if(viewDirty&&!busy&&sceneData){viewDirty=false;task(async()=>{const c=sceneData.player;await command({kind:'move',dx:0,dz:0,yaw:c.yaw,pitch:c.pitch,aspect:Math.max(.3,Math.min(3,innerWidth/innerHeight))});renderReady=true});return}
 const k=keys.values().next().value;if(k&&!busy)movement(control[k])},220);
function button(text,fn,disabled=false){const b=document.createElement('button');b.textContent=text;b.disabled=disabled;b.onclick=fn;return b}
function panel(title){const d=el('panelContent');d.replaceChildren();const h=document.createElement('h3');h.textContent=title;d.append(h);el('panel').hidden=false;return d}
function showPeople(){focus='people';const d=panel('视线内街坊');const sorted=[...sceneData.actors].sort((a,b)=>Math.hypot(a.x-sceneData.player.x,a.z-sceneData.player.z)-Math.hypot(b.x-sceneData.player.x,b.z-sceneData.player.z));
 for(const a of sorted){const b=button(a.name+' · '+a.job+(a.schedule?.destination?' · '+(a.schedule.phase==='home'?'在家中':({outbound:'前往',work:'在',return:'从',blocked:'暂时无法前往'})[a.schedule.phase]+a.schedule.destination+(a.schedule.phase==='return'?'返回':'')).trim():'')+' · '+Math.hypot(a.x-sceneData.player.x,a.z-sceneData.player.z).toFixed(1)+'m',()=>{selected=a.id;toast('已选 '+a.name);el('panel').hidden=true;focus=''});d.append(b)}}
async function showPromises(){focus='promises';const data=await api(base()+'/commitments'+(selected?'?personId='+encodeURIComponent(selected):'')),d=panel('街坊的约定');
 if(normalWorld()&&selected)d.append(button('当面赠送两份口粮',()=>task(async()=>{await command({kind:'aid',personId:selected});await showPromises()}),worldData.state.dead||worldData.state.food<2||!sceneData.actors.some(a=>a.id===selected&&Math.hypot(a.x-sceneData.player.x,a.z-sceneData.player.z)<=4)));
 const choose=(personId,promiseId,c)=>button(c.label,()=>task(async()=>{await command({kind:'commitment',personId,promiseId,choice:c.id});await showPromises()}),c.available===false||selected!==personId);
 if(data.offer){const p=document.createElement('p');p.textContent=data.offer.title+'。答应不预扣口粮。';d.append(p);for(const c of data.offer.choices)d.append(choose(data.offer.personId,data.offer.id,c))}
 const labels={promised:'约定中',declined:'不参与',fulfilled:'已兑现',explained:'已说明',overdue:'已过期，可说明',unavailable:'无法赴约'};
 for(const p of data.items){const card=document.createElement('div');card.className='card';card.textContent=p.title+' · '+labels[p.status]+' · 第'+p.dueDay+'日前';for(const c of p.options)card.append(choose(p.personId,p.id,c));d.append(card)}
 if(!data.offer&&!data.items.length)d.append('先和街坊认识、交谈，再查看可选约定。')}
function historyDate(y){return y===null?'未知':(y<0?'公元前':'公元')+Math.abs(y)+'年'}
async function showHistory(query='',offset=0){
 focus='history';const d=panel('当前年代与史料');
 const p=document.createElement('p');p.textContent='当前时间线有 '+worldData.global.namedDocumented.length+' 位有记录的历史活动人物。名录与世界人口分开，史料不等于直接相遇。';d.append(p);
 const details=document.createElement('details'),summary=document.createElement('summary');summary.textContent='本年有载人物';details.append(summary);
 for(const a of worldData.global.namedDocumented){const row=document.createElement('p');row.textContent=a.name+' · '+a.scopes.map(w=>w.role+'，'+w.geography).join('；');details.append(row);const url=a.scopes.find(w=>w.evidence?.url)?.evidence.url;if(url){const l=document.createElement('a');l.href=url;l.target='_blank';l.rel='noopener noreferrer';l.textContent='资料';details.append(l)}}d.append(details);
 const title=document.createElement('h4');title.textContent='罗马时代铭文名录';d.append(title);
 const note=document.createElement('small');note.textContent='查询当前年代的铭文编目记录，不代表铭文中的所有人此时仍健在，不计入玩家影响人数。';d.append(note);
 const inp=document.createElement('input');inp.placeholder='输入姓名或铭文编号';inp.value=query;d.append(inp,button('查找',()=>task(()=>showHistory(inp.value,0))));
 const params=new URLSearchParams({year:String(worldData.calendarYear),q:query,limit:'12',offset:String(offset)}),r=await api('/v1/historical-attestations?'+params);
 const total=document.createElement('p');total.textContent='本年代匹配 '+r.total+' 条具名记录';d.append(total);
 for(const a of r.records){const row=document.createElement('div');row.className='card';const n=document.createElement('b');n.textContent=a.names.map(x=>x.name).join(' / ');row.append(n);
 const meta=document.createElement('p'),o=a.object;meta.textContent=(o.date?historyDate(o.date.from)+(o.date.to!==o.date.from?' – '+historyDate(o.date.to):''):'日期缺失')+' · '+(o.objectOrigin.map(x=>x.name).join(' / ')||o.findspot.map(x=>x.name).join(' / ')||'地点未知');row.append(meta);
 const src=document.createElement('a');src.href=o.sourceFile||o.source;src.target='_blank';src.rel='noopener noreferrer';src.textContent='铭文 '+a.inscriptionId+'（EDH资料）';row.append(src);d.append(row)}
 if(offset>0)d.append(button('上一页',()=>task(()=>showHistory(query,Math.max(0,offset-12)))));
 if(offset+12<r.total)d.append(button('下一页',()=>task(()=>showHistory(query,offset+12))));
 const foot=document.createElement('small');foot.textContent='海德堡铭文数据库（CC BY-SA 4.0 派生索引）';d.append(foot)
}
el('history').onclick=()=>task(()=>showHistory());
el('create').onclick=()=>task(async()=>load((await api('/v1/worlds',{era:'tang',seed:618729,sceneMode:'town',role:'merchant',...(normalPreview?{playRulesVersion:1}:{})})).id));
el('resume').onclick=()=>task(()=>load(el('worldId').value.trim()));el('inspect').onclick=()=>showPeople();el('closePanel').onclick=()=>{el('panel').hidden=true;focus=''};
el('talk').onclick=()=>task(async()=>{if(!selected){showPeople();return}await command({kind:'talk',personId:selected})});
el('wait').onclick=()=>task(()=>command({kind:'wait',days:1}));el('promises').onclick=()=>task(showPromises);
let relaxKey=null;
function timeLeft(seconds){if(seconds<60)return seconds+' 秒';const days=Math.floor(seconds/86400),hours=Math.floor(seconds%86400/3600),mins=Math.floor(seconds%3600/60);return (days?days+' 日 ':'')+(hours?hours+' 时 ':'')+mins+' 分'}
function showRelax(){
 if(!normalWorld())return;const r=worldData.relax,f=r.fish,g=r.garden,alive=!worldData.state.dead;
 const cast=f.active?(f.ready?'浮漂已动 · '+timeLeft(f.expiresIn)+' 内收竿':'等待 '+timeLeft(f.readyIn)+' 浮漂就绪'):(f.storm?'风浪较大，今天不宜垂钓':'未抛竿 · 累计鱼获 '+f.caught+' 份');
 const crop=g.plot?(g.plot.ready?'作物已成熟，可以收获':'田地 '+g.plot.stage+' · 还需 '+timeLeft(g.plot.remainingSeconds)):'未播种 · 累计收获 '+g.harvested+' 份';
 const key=JSON.stringify([r.at,f.active,f.ready,f.castable,f.drift,g.canSow,g.plot?.ready,g.plot?.wateredAt,g.harvests,alive]);
 if(focus!=='relax'||key!==relaxKey){focus='relax';relaxKey=key;const d=panel('日常 · 自然时间');
  const paragraph=(id,text)=>{const p=document.createElement('p');p.id=id;p.textContent=text;d.append(p);return p};
  const act=(label,action,disabled=false,direction)=>button(label,()=>task(async()=>{await command({kind:'relax',region:0,action,...(direction?{direction}:{})});showRelax()}),disabled||!alive);
  paragraph('relax-fish-state',cast);if(!r.at.fish)paragraph('relax-fish-location','请沿道路走到河埠附近，才能垂钓。');
  d.append(act('抛竿','cast',!r.at.fish||!f.castable));
  for(const [dir,label] of [['left','左收竿'],['center','中间收竿'],['right','右收竿']])d.append(act(label,'reel',!r.at.fish||!f.ready,dir));
  d.append(act('收起空竿','cancel',!r.at.fish||!f.active));
  paragraph('relax-crop-state',crop);if(!r.at.garden)paragraph('relax-crop-location','请实际走到试验田或田头禾牌附近。');
  d.append(act('播种','sow',!r.at.garden||!g.canSow),act('浇水','water',!r.at.garden||!g.plot||g.plot.ready||g.plot.wateredAt!==null),act('收获','harvest',!r.at.garden||!g.plot?.ready));
  const tip=document.createElement('small');tip.textContent='没有快进，也不能从这里直接前往目标地点。';d.append(tip);
 }
 el('relax-fish-state').textContent=cast+(f.ready?' · 浮漂向 '+({left:'左',center:'中',right:'右'})[f.drift]:'');el('relax-crop-state').textContent=crop;
}
el('relax').onclick=()=>showRelax();
let storyKey=null;
function showStory(){
 if(!normalWorld()||!worldData.liveStory)return;const q=worldData.liveStory;
 const key=JSON.stringify([q.phase,q.at,q.canStart,q.canRead,q.canAnswer,q.canCancel,q.values,q.choices,q.attempts,q.skillGain]);
 const act=(action,answer)=>task(async()=>{await command({kind:'live-story',action,...(answer===undefined?{}:{answer})});showStory()});
 if(focus!=='story'||storyKey!==key){
  focus='story';storyKey=key;const d=panel(q.title);const intro=document.createElement('small');intro.textContent=q.instructions;d.append(intro);
  const message=document.createElement('p');message.id='story-stage';d.append(message);
  if(q.phase==='available')d.append(button('在坊井测量',()=>act('start'),!q.canStart));
  if(q.phase==='observing')d.append(button('取得水账',()=>act('read'),!q.canRead));
  if(q.phase==='recorded'){
   const prompt=document.createElement('p'),v=q.values;prompt.textContent='账上有 '+v.water+' 份水，'+v.households+' 户每户分 '+v.per+' 份，余下多少份？';d.append(prompt);
   for(const n of q.choices)d.append(button(n+' 份',()=>act('answer',n),!q.canAnswer));
  }
  if(q.canCancel)d.append(button('不参与',()=>act('decline')));
 }
 el('story-stage').textContent=q.phase==='available'?(q.at.well?'就在坊井旁。':'请实际走到坊井。'):q.phase==='observing'?(q.measureIn?'等 '+q.measureIn+' 秒取得记录。':q.at.well?'计数已就绪。':'回到坊井读取记录。'):q.phase==='recorded'?(q.at.hall?'在讲堂核算。':'请带着记录走到讲堂。'):q.phase==='completed'?'账目正确 · 学习经验 +'+q.skillGain:'已选择不参与。';
}
el('story').onclick=()=>showStory();

function showTime(){focus='time';const d=panel('世界时钟 · '+formatTime(sceneData.hour));
 if(normalWorld()){const line=document.createElement('p');line.textContent='自然时间 1×；不接受客户端提供的时长。'+(worldData.liveAction?' 正在进行事务。':'')+(worldData.state.dead?' 此生已尽，可推演剩余百年。':'');d.append(line);if(worldData.state.dead&&worldData.day<36000)d.append(button('推演剩余百年',()=>task(async()=>{await command({kind:'finish-after-death'});showTime()})));return}const info=document.createElement('p');info.textContent='当前城坊有 '+sceneData.terrain.plannedRoutes+' 条试运行日程。'+(sceneData.terrain.blockedRoutes?'另有 '+sceneData.terrain.blockedRoutes+' 条暂时受阻。':'')+'仅观察到的时刻登记接触；跳过的时间不会虚构相遇。';d.append(info);
 for(const [label,seconds] of [['+1秒',1],['+10秒',10],['+1分钟',60],['+1小时',3600]])d.append(button(label,()=>task(async()=>{await command({kind:'clock',seconds});showTime()})));
 const now=Math.round(sceneData.hour*3600),next=(7*3600+45*60-now+86400)%86400;if(next)d.append(button('到次个晨间出发时刻',()=>task(async()=>{await command({kind:'clock',seconds:next});showTime()})));
}
el('timeControl').onclick=()=>showTime();
setInterval(()=>{if(normalWorld()&&renderReady&&!busy&&worldData.day<36000&&!worldData.state.dead&&!document.hidden)task(async()=>{const preview=await api(base()+'/live-view');if(preview.revision!==worldData.revision){worldData=await api(base());await sync(true)}else if(preview.needsTick)await command({kind:'tick'});else{worldData=preview.world;sceneData=preview.scene;hud()}if(focus==='time')showTime();else if(focus==='relax')showRelax();else if(focus==='story')showStory()})},1000);

el('fork').onclick=()=>task(async()=>{if(normalWorld()&&!worldData.state.dead)await command({kind:'tick'});focus='fork';const pts=await api(base()+'/points?limit=30'),d=panel('从已保存节点进入平行世界');for(const p of pts.points)d.append(button('第'+p.day+'日 · '+p.revision,()=>task(async()=>load((await api(base()+'/forks',{expectedRevision:worldData.revision,fromRevision:p.revision,commandId:crypto.randomUUID(),label:'城坊分支'})).id))))});
window.townQA=()=>({id:worldData?.id,revision:worldData?.revision,camera:sceneData?.player,geometryParity,wallCount:sceneData?.terrain.wallCount,plannedRoutes:sceneData?.terrain.plannedRoutes,hour:sceneData?.hour,movingActors:sceneData?.actors.filter(a=>a.schedule?.moving).map(a=>({id:a.id,x:a.x,z:a.z,phase:a.schedule.phase})),frames,visibleIds:sceneData?.visibleIds,renderedIds:[...renderedIds],error:frameError});
