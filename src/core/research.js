'use strict';
// One network boundary. Nothing is sent when visiting the title, editing
// characters, inspecting a save, or refusing. No upload of saves or metadata.
const Research=(()=>{
 const origin='https://hundred-years-research.grittychart3.chatgpt.site';
 const permission='hundred-years/research/consent-v1',queue='hundred-years/research/counts-v1';
 const ranges=[[7,13,7,14,8],[7,7,5,20,8],[7,4,10,31,3],[1,5,5,5,5]];
 const eras=['shang','qin','han','tang','song','ming','myth','custom'];
 const roles=['wild','poor','artisan','merchant','official','ruler'];
 const actions=['deliver','dispatch','palace','observe','talk','learn','trade','work','eat','rest','farm','irrigate','teach','organize','relief','sail','explore','craft','plant','petition','wait'];
 const interactions=['greet','talk','learn','trade','ask','follow','apologize','explain','help','bump','relief','work','teach','farm','plant'];
 const reactions=['交谈','还礼','挥手','指路','交付','同行','协助','回避','警戒'];
 const achievements=['','初识此身','异乡知己','融会贯通','半城皆用','救百人于危难','添丁兴业','立足乡里','第一笔买卖','一粒新种','引水入田','传道授业','众望所归','雪中送炭','乘风归来','利其器','前人栽树','一议兴邦','改写玄武门','天子门生','秦府上宾','东宫救命恩人','长安守坊人','关中义仓主事','一纸动公卿','百年回响','增产'];
 const limits=[0,1,10,100,1000,1e4,1e5,1e6,1e7,1e8];
 const bounds=(v,m)=>Number.isSafeInteger(v)&&v>=0&&v<=m;
 const valid=r=>Array.isArray(r)&&r.length===7&&bounds(r[0],3)&&r.slice(1,6).every((v,i)=>bounds(v,ranges[r[0]][i]))&&bounds(r[6],4)&&r[6]>0;
 const key=r=>r.slice(0,6).join('.');
 // Missing and inaccessible records must never be treated as equivalent.
 const unreadable=Symbol('storage unavailable');
 const read=k=>{try{return localStorage.getItem(k)}catch{return unreadable}};
 const write=(k,v)=>{try{if(v===null)localStorage.removeItem(k);else localStorage.setItem(k,v);return true}catch{return false}};
 // A local consent epoch distinguishes a withdrawn page from a new
 // consent in another tab. It never leaves the browser or indexes a player.
 const yes=x=>typeof x==='string'&&/^yes\.[a-f0-9]{16}$/.test(x);
 // If the shared store becomes inaccessible, keep a tab-local veto on
 // that grant across reloads whenever session storage remains available.
 const veto='hundred-years/research/retired-v1';
 let retired=null,channel=null;
 try{const id=window.sessionStorage?.getItem(veto);if(yes(id))retired=id}catch{}
 function remember(id){
  retired=yes(id)?id:null;
  try{
   if(retired)window.sessionStorage?.setItem(veto,retired);
   else window.sessionStorage?.removeItem(veto)
  }catch{}
 }
 let grant=read(permission),allowed=yes(grant)&&grant!==retired,active=false,epoch=0,ctrl=null,flight=null,last='待提交',timer=0;
 let uncertain=0,model=null,stored=true,onlineModel=false,failures=0,persistent=allowed,revoked=null,erased=true;
 let cleanup='',loadedAt=0;
 function notifyStop(){
  const stopped=epoch;
  if(revoked)Promise.resolve().then(()=>{if(!allowed&&epoch===stopped)revoked()})
 }
 function permitted(){
  if(allowed&&persistent){
   const current=read(permission);
   if(current!==grant){
    withdraw(true,current);
    notifyStop()
   }
  }
  return allowed
 }
 const dialects=['商末','秦初','东汉末','唐初','北宋末','明初','西游','自定'];
 const professions=['商贩','农人','先生','卫士','织工','医者','孩童','船家','行者'];
 const gestures=['问候','攀谈','学礼','交易','问路','结伴','赔礼','解释','求助','相撞','赈济','做工','授业','开田','植树'];
 const conditions=['平常','缺粮','体力低','灾变','权力较高','身后'];
 const outcomes=['其他变化','口粮增加','体力恢复','钱增加','信任增加','技术提升','权力上升','新增成就','角色离世'];
 const ranks=['原始人','佃农','匠人','行商','地方官','君主'];
 const permit=t=>typeof t==='string'&&/^[a-f0-9]{32}$/.test(t);
 const fresh=()=>({bins:[],pending:null});
 let data=fresh(),buffered=[];
 // One transient readwrite transaction acts as a lock on platforms
 // without Web Locks. No data is ever written to this object store.
 let database=null;
 function lockFallback(fn){
  let dbFactory;
  try{dbFactory=window.indexedDB}catch{}
  if(!dbFactory)return fn();
  if(!database)database=new Promise(resolve=>{
   let request;
   try{request=dbFactory.open('hundred-years-queue-guard',1)}
   catch{return resolve(null)}
   request.onupgradeneeded=()=>request.result.createObjectStore('guard');
   request.onerror=request.onblocked=()=>resolve(null);
   request.onsuccess=()=>resolve(request.result)
  });
  return database.then(db=>!db?fn():new Promise((resolve,reject)=>{
   let q;
   try{q=db.transaction('guard','readwrite').objectStore('guard').get(0)}
   catch{return resolve(fn())}
   q.onsuccess=()=>{try{resolve(fn())}catch(e){reject(e)}};
   q.onerror=()=>reject(Error('storage'))
  }))
 }
 const mutex=fn=>{
  if(!persistent)return fn();
  let locks;try{locks=window.navigator?.locks}catch{}
  if(!locks?.request)return lockFallback(fn);
  try{return locks.request('hundred-years-v1-bins',fn)}
  catch{return lockFallback(fn)}
 };
 function restore(){
  if(!allowed||!persistent)return true;
  let raw;
  try{raw=localStorage.getItem(queue)}catch{stored=false;return false}
  try{
   if(!raw||raw.length>20000){data=fresh();return true}
   const q=JSON.parse(raw),p=q.pending,rows=xs=>xs.filter(valid).map(a=>a.slice());
   if(q.epoch!==grant){data=fresh();return true}
   const seen=new Set(),bins=rows(q.bins.slice(0,192)).filter(row=>{
    const k=key(row);if(seen.has(k))return false;seen.add(k);return true
   });
   const pending=p&&permit(p.token)&&Array.isArray(p.rows)&&p.rows.length&&p.rows.length<=32&&p.rows.every(valid)&&new Set(p.rows.map(key)).size===p.rows.length?
    {token:p.token,rows:rows(p.rows)}:null;
   data={bins,pending}
  }catch{data=fresh()}
  return true
 }
 function store(){
  if(!permitted())return false;
  if(!persistent){stored=false;return true}
  const raw=data.bins.length||data.pending?JSON.stringify({...data,epoch:grant}):null;
  stored=write(queue,raw)&&read(queue)===raw;
  return stored
 }
 function add(rows,r){
  const found=rows.find(v=>key(v)===key(r));
  if(found)found[6]=Math.min(4,found[6]+r[6]);
  else{if(rows.length>=192)rows.shift();rows.push(r.slice())}
 }
 function commitBuffered(version){
  if(version!==epoch||!permitted())return false;
  if(!restore())return false;
  if(!buffered.length)return true;
  for(const row of buffered)add(data.bins,row);
  if(!store()){restore();return false}
  buffered=[];return true
 }
 if(allowed){if(retired)remember(null);restore()}
 else if(retired&&grant===retired){
  // A previous stop could not confirm erasure. Never restore that queue.
  stored=false;erased=false;cleanup='blocked'
 }
 else if(grant===unreadable){
  // An unreadable permission does not authorize touching an existing queue.
  stored=false;erased=false;cleanup='unavailable'
 }else{
  const rows=read(queue);
  if(rows===unreadable){stored=false;erased=false;cleanup='unavailable'}
  else if(rows){
   erased=write(queue,null)&&!read(queue);
   if(!erased)cleanup='blocked'
  }
 }
 function approve(){
  if(permitted())return;
  const old=read(permission);
  // Another page may already have a newer grant. Join only on a fresh
  // explicit choice. Never erase its queue, or reuse a retired grant.
  const reuse=yes(old)&&old!==retired&&grant!==unreadable;
  const clean=old!==unreadable&&(reuse||(!yes(old)||old===retired)&&
   (write(queue,null)||write(queue,''))&&!read(queue));
  data=fresh();buffered=[];
  grant=reuse?old:'yes.'+Array.from(crypto.getRandomValues(new Uint32Array(2)),v=>v.toString(16).padStart(8,'0')).join('');
  allowed=true;persistent=clean&&(reuse||write(permission,grant))&&read(permission)===grant;
  stored=persistent;erased=clean&&(!retired||persistent);
  if(erased){cleanup='';remember(null)}
 }
 function stop(){
  active=false;epoch++;ctrl?.abort();ctrl=null;flight=null;clearTimeout(timer);timer=0
 }
 function withdraw(fromOtherPage=false,current=read(permission),relay=true){
  // Visibility, storage events and the deferred UI callback can observe the
  // same stop. Keep the first result, including a failed verification.
  if(fromOtherPage&&!allowed)return erased;
  const previous=persistent?grant:retired??grant;
  stop();allowed=false;data=fresh();buffered=[];model=null;onlineModel=false;failures=0;last='已停止';
  persistent=false;stored=false;uncertain=0;loadedAt=0;
  remember(previous);
  // Same-origin pages can still stop when a denied write prevents a
  // storage event. Relay only the retired local grant, never any counts.
  if(!fromOtherPage&&relay&&yes(previous)){
   try{channel?.postMessage(previous)}catch{}
  }
  if(current===unreadable){
   cleanup='unavailable';erased=false;return false
  }
  if(yes(current)&&current!==previous){
   // A newer opt-in belongs to another page. Its data is not ours to erase.
   cleanup='changed';erased=false;return false
  }
  if(!fromOtherPage){
   if(current!==null&&!write(permission,null))write(permission,'no');
   const after=read(permission);
   if(after===unreadable){cleanup='unavailable';erased=false;return false}
   if(yes(after)&&after!==previous){cleanup='changed';erased=false;return false}
   if(!write(queue,null))write(queue,'')
  }
  const consent=read(permission),rows=read(queue);
  erased=consent!==unreadable&&rows!==unreadable&&!yes(consent)&&!rows;
  cleanup=erased?'removed':consent===unreadable||rows===unreadable?'unavailable':
   yes(consent)&&consent!==previous?'changed':'blocked';
  if(erased)remember(null);
  return erased
 }
 try{
  if(typeof window.BroadcastChannel==='function'){
   channel=new window.BroadcastChannel('hundred-years-research-stop-v1');
   channel.onmessage=event=>{
    if(!allowed||!persistent||event.data!==grant)return;
    // A sibling with access can finish the requested cleanup. Re-check
    // the live epoch before touching shared storage, and never echo.
    const current=read(permission);
    withdraw(current!==grant,current,false);notifyStop()
   }
  }
 }catch{}
 function schedule(ms){
  if(!allowed||!active||timer||typeof window.fetch!=='function')return;
  timer=setTimeout(()=>{timer=0;void flush()},ms)
 }
 function activate(){
  if(!permitted()||active)return;
  active=true;last='尚未联网';restore();schedule(data.pending||data.bins.length?500:2500)
 }
 function count(r){
  if(!permitted()||!active||!valid(r))return;
  add(buffered,r);
  const now=epoch;
  const storedOrPending=mutex(()=>commitBuffered(now));
  storedOrPending?.catch?.(()=>{if(epoch===now)stored=false});
  schedule(data.bins.length+buffered.length>=24?1000:16000)
 }
 function shape(p){
  if(!allowed||!active)return;
  const v=TravelerProfile.group(p);if(v)count([3,...v,1])
 }
 const situation=s=>s.dead?5:s.health<35?2:s.food<=2?1:s.shock?.type?3:s.power>=35?4:0;
 function before(s){
  if(!permitted()||!active)return null;
  return [s.known===false&&!s.dead?0:situation(s),s.food,s.health,s.coins,s.trust,s.tech,s.power,s.achievements.length,Math.floor(s.day/3600),s.known===false&&!s.dead]
 }
 function play(s,id,pre,intentional=true){
  if(!pre||!active||!allowed)return;
  const a=eras.indexOf(s.config.era),d=actions.indexOf(id);
  const e=s.dead&&pre[0]!==5?8:s.achievements.length>pre[7]?7:s.power>pre[6]?6:s.tech>pre[5]?5:s.trust>pre[4]?4:
   s.coins>pre[3]?3:s.health>pre[2]?2:s.food>pre[1]?1:0;
  if(d<0||a<0)return;
  if(intentional)count([1,a,pre[9]?6:roles.indexOf(s.role),pre[0],d,e,1]);
  // An unknown host's social class, power and score multiplier must
  // remain undisclosed, including in the local contribution inspector.
  if(s.known===false&&!s.dead&&s.day!==Sim.END)return;
  if(s.achievements.length===pre[7]&&Math.floor(s.day/3600)===pre[8]&&s.day!==Sim.END)return;
  const sc=Sim.score(s);
  const b=difficulty(sc);
  const band=limits.filter(n=>sc.total>=n).length;
  const phase=s.day===Sim.END?3:s.dead?2:s.day<3600?0:1;
  const awards=s.achievements.slice(pre[7]);
  // One score observation per checkpoint, independently of how many
  // achievements unlock during a time jump. Separate rows for awards.
  count([2,a,b,band,0,phase,1]);
  for(const reward of awards){
   const k=achievements.indexOf(/^增产 /.test(reward)?'增产':reward);
   if(k>0)count([2,a,b,band,k,phase,1])
  }
 }
 const climate=(sky,h)=>Math.max(0,['sun','rain','fog','snow'].indexOf(sky))+(h<6||h>=19?4:0);
 function npc(s,f,kind,sky,h,response){
  if(!active||!allowed||!f||!bounds(f.job,13))return;
  const value=bounds(response,8)?response:['guard','alarm','investigate','chase','respond','question'].includes(f.intent)?8:['flee','evade','dodge'].includes(f.intent)?7:
   ['guide','guideWait','guidePoint'].includes(f.intent)?3:
   f.intent==='assist'?6:f.intent==='follow'?5:f.intent==='point'?3:({bow:1,wave:2,point:3,give:4,help:6})[f.pose]||0;
  count([0,eras.indexOf(s.config.era),f.job,climate(sky,h),interactions.indexOf(kind),value,1])
 }
 // Only bounded categorical predictions are loaded. There are no executable
 // weights, descriptive strings or changes to a saved world's simulation.
 function parseModel(v){
  if(v?.v!==1||v.algorithm!=='categorical-v1'||v.minimum!==24||!Array.isArray(v.heads)||v.heads.length!==4)return null;
  const out=[];
  for(let i=0;i<4;i++){
   const h=v.heads[i];
   if(!Array.isArray(h)||h.length>512)return null;
   const m=new Map();out.push(m);
   for(const row of h){
    if(!Array.isArray(row)||row.length!==5)return null;
    const max=[[13,8,14,8,100],[7,5,22,row[2]?8:20,100],[7,4,5,row[2]===1?31:10,100],[1,5,1,5,100]][i];
    if(!row.every((x,j)=>bounds(x,max[j])))return null;
    m.set(row.slice(0,3).join('.'),row.slice(3))
   }
  }
  return out
 }
 function lookup(i,a,b,c){return allowed&&active&&model?.[i]?.get([a,b,c].join('.'))||null}
 function forecast(s){
  if(s.known===false&&!s.dead)return null;
  const a=eras.indexOf(s.config.era),p=lookup(1,a,situation(s),0);
  if(!p)return null;
  const name=p[0]===20?'等待时机':Sim.actions[actions[p[0]]]?.name;
  return name?{name,confidence:p[1]}:null
 }
 // An aggregate may select a topic only after urgent conditions have
 // been handled by the resident. It cannot execute a choice or unlock it.
 function suggestion(s,job){
  if(!s.known||s.dead||s.day>=Sim.END||s.food<=2||s.health<35)return null;
  const p=lookup(1,eras.indexOf(s.config.era),situation(s),0);
  if(!p||p[1]<30)return null;
  const id=actions[p[0]];
  const byTrade=[['trade','work','organize'],['farm','irrigate','plant','teach'],
   ['learn','teach','petition','organize'],['organize','relief','work'],
   ['craft','work','teach'],['rest','relief','learn'],[],
   ['trade','work','craft'],['explore','plant','rest']];
  if(!byTrade[job]?.includes(id)||Sim.cost(s,id,''))return null;
  if(id==='irrigate'&&!s.counts?.farm||id==='rest'&&s.health>86||id==='teach'&&s.skill<12)return null;
  return id
 }
 function greeting(f,sky,h,temperament){
  // This only affects spontaneous animation. Train on player-initiated
  // responses, never on the gesture chosen by the prediction itself.
  const p=expect(f,'greet',sky,h);
  if(!p||p.confidence<40||temperament>.46)return null;
  return ({'交谈':'talk','还礼':'bow','挥手':'wave'})[p.name]||null
 }
 function outcome(s,id){
  if(!s.known&&!s.dead)return null;
  const action=actions.indexOf(id);if(action<0)return null;
  const p=lookup(1,eras.indexOf(s.config.era),situation(s),2+action);
  return p&&p[0]?{name:outcomes[p[0]],confidence:p[1]}:null
 }
 function expect(f,kind,sky,h){
  const id=interactions.indexOf(kind);
  const p=lookup(0,f.job,climate(sky,h),id)||lookup(0,f.job,8,id);
  return p?{name:reactions[p[0]],confidence:p[1]}:null
 }
 const network=()=>typeof window.fetch==='function'&&window.navigator?.onLine!==false;
 async function request(path,body,version){
  if(!permitted()||!active||epoch!==version||!network())throw Error('offline');
  const controller=new AbortController();ctrl=controller;
  const clock=setTimeout(()=>controller.abort(),10000);
  try{
   const res=await window.fetch(origin+'/v1/'+path,{
    method:body?'POST':'GET',credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',cache:'no-store',
    ...(body?{body:JSON.stringify(body),headers:{'Content-Type':'text/plain;charset=UTF-8'}}:{}),signal:controller.signal
   });
   if(!permitted()||!active||epoch!==version)throw Error('inactive');
   const text=await res.text();
   if(!permitted()||!active||version!==epoch)throw Error('inactive');
   if(res.status===403&&path==='submit'&&text.length<128&&JSON.parse(text)?.error==='expired')return {expired:true};
   if(!res.ok)throw Error('unavailable');
   if(text.length>(path==='model'?80000:500)||!permitted()||!active||epoch!==version)throw Error('ignored');
   return JSON.parse(text)
  }finally{clearTimeout(clock);if(ctrl===controller)ctrl=null}
 }
 async function submit(version){
  for(let i=0;i<8&&active&&allowed&&version===epoch;i++){
   let p=await mutex(()=>{
    if(!commitBuffered(version))throw Error('storage');
    return data.pending||(!data.bins.length?null:false)
   });
   if(p===null||version!==epoch)return;
   if(!p){
    const reply=await request('permit',{v:1,consent:1},version);
    if(reply?.v!==1||!permit(reply.token)||version!==epoch)throw Error('permit');
    p=await mutex(()=>{
     if(!commitBuffered(version))throw Error('storage');
     if(data.pending)return data.pending;
     if(!data.bins.length)return null;
     // Reduce counts before sorting. Reserve a durably saved ticket
     // before any request so a quota error cannot cause a double count.
     const rows=data.bins.splice(0,32).sort((a,b)=>key(a).localeCompare(key(b),'en'));
     data.pending={token:reply.token,rows};
     if(!store()){restore();throw Error('storage')}
     return data.pending
    });
    if(!p)return
   }
   if(version!==epoch)return;
   const reply=await request('submit',{v:1,consent:1,token:p.token,rows:p.rows},version);
   if(version!==epoch)return;
   if(!reply?.expired&&!(reply?.v===1&&reply.accepted===true))throw Error('not accepted');
   await mutex(()=>{
    if(!commitBuffered(version))throw Error('storage');
    // If the receipt was lost and expired, never replay the ambiguous
    // batch under a fresh token. The UI reports the number affected.
    if(data.pending?.token!==p.token)return;
    data.pending=null;
    if(!store()){restore();throw Error('storage')}
    if(reply.expired)uncertain+=p.rows.length;
    last=reply.expired?'上次凭据已过期':'统计已合并'
   })
  }
 }
 async function send(version,refresh){
  try{
   if(!network())throw Error('offline');
   // The queue lock covers the move into pending. A concurrent sender
   // may see the same ticket. The server consumes it at most once.
   await submit(version);
   if(!active||!allowed||version!==epoch)return;
   // Refresh on an ordinary sync after five minutes. No extra heartbeat,
   // wall-clock field or token is added to any contribution.
   if(!onlineModel||refresh||Date.now()-loadedAt>=300000){
    const m=parseModel(await request('model',null,version));
    if(epoch!==version||!m)throw Error('bad model');
    model=m;onlineModel=true;loadedAt=Date.now();
    if(!data.bins.length&&!data.pending&&last!=='统计已合并'&&last!=='上次凭据已过期')last='已连接'
   }
   failures=0
  }catch(error){
   if(version===epoch){last=error?.message==='storage'?'本机存储受限，暂停发送':'离线暂存';failures++;schedule(Math.min(240000,8000*2**Math.min(5,failures)))}
  }
 }
 function flush(refresh=false){
  if(!permitted()||!active||typeof window.fetch!=='function')return Promise.resolve();
  clearTimeout(timer);timer=0;
  if(flight)return flight;
  const version=epoch;
  flight=send(version,refresh).finally(()=>{if(version===epoch){flight=null;if(data.bins.length||data.pending||buffered.length)schedule(16000)}});
  return flight
 }
 const difficulty=sc=>[.05,.25,.55,1.1].filter(n=>sc.multiplier>=n).length;
 function range(b){
  return b===0?'低于 0 分':b===10?'一亿分或以上':limits[b-1]+' 至不足 '+limits[b]+' 分'
 }
 function insight(s){
  if(!s.known&&!s.dead&&s.day!==Sim.END)return null;
  const phase=s.day===Sim.END?3:s.dead?2:s.day<3600?0:1;
  const p=lookup(2,eras.indexOf(s.config.era),difficulty(Sim.score(s)),2+phase);
  if(!p)return null;
  return {band:range(p[0]),confidence:p[1]}
 }
 function commonAward(s){
  if(!s.known&&!s.dead&&s.day!==Sim.END)return null;
  const p=lookup(2,eras.indexOf(s.config.era),difficulty(Sim.score(s)),1);
  if(!p||!p[0]||!achievements[p[0]])return null;
  // The comparison covers the era, not the current year. Hide
  // succession outcomes and historical titles before the finale.
  if(p[0]>=18&&p[0]<=24&&s.day!==Sim.END&&!s.achievements.includes(achievements[p[0]]))return null;
  return {name:p[0]===26?'增产里程碑':achievements[p[0]],confidence:p[1]}
 }
 function appearance(p){
  const v=TravelerProfile.group(p);if(!v)return null;
  const hair=lookup(3,v[0],v[1],0),coat=lookup(3,v[0],v[2],1);
  const out=[];
  if(hair&&TravelerProfile.labels.hair[hair[0]])out.push(TravelerProfile.labels.hair[hair[0]]+'发式（'+hair[1]+'%）');
  if(coat)out.push(TravelerProfile.labels.coat[coat[0]]+'夹克（'+coat[1]+'%）');
  return out.join('、')
 }
 // A read-only explanation of exactly the numeric bins saved locally.
 // Never show or export the transport ticket or a player identifier.
 function review(){
  if(!permitted())return [];
  restore();
  const combined=data.bins.map(a=>a.slice());for(const r of buffered)add(combined,r);
  return [...(data.pending?.rows||[]),...combined].filter(valid)
   .map(r=>{
    const [kind,a,b,c,d,e,n]=r;
    const fields=kind===0?[dialects[a],professions[b]||'其他职业',['晴','雨','雾','雪'][c%4]+(c>=4?'夜':'天'),gestures[d],reactions[e]]:
     kind===1?[dialects[a],ranks[b]||'身份未明',b===6?'处境未明':conditions[c],d===20?'等待':Sim.actions[actions[d]]?.name||'其他行动',outcomes[e]]:
     kind===2?[dialects[a],'难度 '+(b+1)+' 档',range(c),achievements[d]||'阶段得分',['初期','中后期','身后','百年结算'][e]]:
     [TravelerProfile.labels.style[a],TravelerProfile.labels.frame[Math.floor(b/3)]+'体型 · 脸型 '+(b%3+1)+' 档','肤色 '+(Math.floor(c/2)+1)+' 档 · 下颌 '+(c%2+1)+' 档',TravelerProfile.labels.hair[d]||'其他发式',TravelerProfile.labels.coat[e]];
    return {kind,values:r.slice(),description:fields.join(' · '),count:n}
   }).sort((a,b)=>a.kind-b.kind||a.values.join('.').localeCompare(b.values.join('.'),'en'))
 }
 function status(){
  const waiting=review().length;
  return {allowed:permitted(),active,stored,persistent,erased,cleanup,last,uncertain,waiting,
   predictions:model?.map(m=>m.size)||[0,0,0,0],working:!!flight,onlineModel}
 }
 return {permission,queue,approve,activate,stop,withdraw,flush,status,before,play,npc,shape,forecast,expect,outcome,suggestion,greeting,valid,parseModel,review,insight,commonAward,appearance,
  permitted,onRevoke(fn){revoked=fn},
  get allowed(){return allowed},get active(){return active}}
})();
