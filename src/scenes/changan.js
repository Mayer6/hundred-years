'use strict';
// Full-sized walking grid, anchored at the existing neighbourhood. Ward
// positions are approximations based on street order, not survey points.
// Tang dates before 634 do not include the later north-eastern palace.
function makeChangAn(s,R){
 const {abs,min,max,floor,round,sin,cos,hypot,PI}=Math;
 const X=[-4860,-3710,-2560,-1410,-705,0,705,1410,2560,3710,4860];
 const Z=[0,770,1492,2340,3200,3806,4412,5018,5624,6230,6836,7442,8048,8652];
 const homeX=353,homeZ=4109,seed=s.config.seed;
 const cityX=x=>x-homeX,cityZ=z=>z-homeZ;
 const backX=x=>x+homeX,backZ=z=>z+homeZ;
 const off=x=>abs(x)<=128;
 const local=(x,z)=>off(x)&&off(z);
 const wards=ChangAnWards.map(p=>{
  const west=X[p.col]+(p.col===5?76:p.col===0?20:24),east=X[p.col+1]-(p.col===4?76:p.col===9?20:24);
  const north=Z[p.row]+(p.row===4?51:p.row?21:18);
  const south=Z[p.row+p.rows]-(p.row+p.rows===4?51:p.row+p.rows===13?18:21);
  const w=cityX(west),u=cityX(east),n=cityZ(north),v=cityZ(south);
  const region=p.col===5&&p.row===5?0:1+p.col*13+p.row;
  return {...p,w,u,n,v,cx:(w+u)/2,cz:(n+v)/2,region,baseName:p.name}
 });
 const byCell=new Map();
 for(const w of wards)for(let z=w.row;z<w.row+w.rows;z++)byCell.set(w.col*20+z,w);
 const band=(v,arr)=>{if(v<arr[0]||v>=arr.at(-1))return -1;let i=0;while(arr[i+1]<=v)i++;return i};
 function wardAt(x,z){
  const col=band(backX(x),X),row=band(backZ(z),Z);
  if(col<0||row<0)return null;
  const p=byCell.get(col*20+row);
  return p&&x>=p.w&&x<=p.u&&z>=p.n&&z<=p.v?p:null
 }
 const targets=[],pins=new Map(),gates=[],fences=[],features=[],fixed=[];
 const target=(id,name,x,z,info,kind='gate',yaw=0,pitch=.085,region=0)=>{
  const value={id,name,x:cityX(x),z:cityZ(z),kind,info,yaw,pitch,region};targets.push(value);pins.set(id,value);return value
 };
 target('home','初醒的街坊',homeX,homeZ+13.5,'织坊、街摊和河埠所在的生活街区。','home',-.13,-.065);
 target('axis','朱雀大街',-5,3305,'北向朱雀门，南通明德门。两侧排列坊墙、行道树和排水沟。','avenue',.08,.075,140);
 target('mingde','明德门',0,8691,'外郭城南正门，五门道通向朱雀大街。','gate',0,.148,141);
 target('zhuque','朱雀门',0,3235,'皇城南正门，街坊不能凭空穿过门禁。','gate',0,.144,142);
 target('chengtian','承天门',0,1538,'宫城南正门，殿阁与朝会空间位于其北。','gate',0,.145,143);
 target('xuanwu','玄武门',4,-33,'宫城北门。武德九年，在这里等候一封足以改变继承之争的信。','gate',PI-.09,.142,144);
 target('hall','太极殿',0,1076,'太极宫内的正殿。现阶段开放殿前广场。','palace',0,.14,145);
 target('office','皇城官署',-51,2924,'分列街道两侧的官署，进言和查验文书的去处。','court',-.19,.095,146);
 target('lake','曲江池',4245,7854,'城东南园池，沿堤可行。','lake',.03,-.05,147);
 for(const w of wards){
  const market=w.kind==='market',end=market?w.cz+36:w.v-26;
  w.streetX=w.region===0?0:w.cx;
  const dest=target(w.id,w.name,backX(w.streetX),backZ(end),market?'市楼与店肆之间，商贩正在往来。':'里坊南门内，沿坊中主路可以走到北门。',w.kind,market?0:PI,market?.12:.085,w.region);
  w.dest=dest
 }
 let nameStamp=-1;
 function update(){
  const date=s.year*12+floor(s.day%360/30);if(nameStamp===date)return;nameStamp=date;
  for(const w of wards){
   let name=w.baseName;
   for(const c of w.changes||[])if(s.year>c.year||s.year===c.year&&s.day%360>=30*((c.month||7)-1))name=c.name;
   if(name==='宜仁坊'&&s.year>=627)name='胜业坊';
   w.name=name;w.dest.name=name
  }
 }
 update();
 const insidePalace=(x,z)=>abs(x)<1410&&z>=0&&z<1492;
 const insideCourt=(x,z)=>abs(x)<1410&&z>=1492&&z<3200;
 function locate(x,z){
  const a=backX(x),b=backZ(z);
  if(local(x,z))return pins.get('home');
  for(let i=0;i<9;i++){
   const p=targets[i];if(hypot(p.x-x,p.z-z)<50&&i!==1)return p
  }
  if(abs(a)<=76&&b>=3200&&b<=8652)return pins.get('axis');
  if(insidePalace(a,b))return {id:'hall',name:'宫城 · 太极宫',region:145};
  if(insideCourt(a,b))return {id:'office',name:'皇城 · 官署',region:146};
  const w=wardAt(x,z);if(w)return w.dest;
  if(a>3710&&a<4860&&b>7442&&b<8652)return pins.get('lake');
  if(abs(a)<4860&&b>=0&&b<=8652)return {id:'',name:'外郭城 · 坊间街',region:140};
  return {id:'',name:b<0?'宫城以北':'长安城郊',region:149}
 }
 // Access is a game rule, not an assertion about a uniform historical hour.
 const night=h=>h<5.5||h>=20;
 const rank=()=>s.dead?100:max(s.power,s.role==='official'?30:s.role==='ruler'?100:0);
 const duty=()=>rank()>=35||!!s.chronicle?.court?.result;
 const curfew=h=>night(h)&&rank()<20;
 function denied(id,hour){
  if(!pins.has(id))return '此地不在舆图上。';
  if(id==='hall'&&!duty())return '宫城有禁。权力达到 35，或在宫门之变中获准入内。';
  if(['office','chengtian'].includes(id)&&rank()<12)return '皇城验牒。权力达到 12 后方可进入。';
  if(curfew(hour)&&id!=='home')return '暮鼓已过，坊门落锁。等到清晨，或凭 20 点权力通行。';
  return ''
 }
 const addMon=(kind,x,z,rot=0,access='')=>{
  const shape=changAnBounds(kind),odd=abs(sin(rot))>.5;
  const obj={kind,x:cityX(x),z:cityZ(z),rot,shape,odd,access};
  features.push(obj);
  if(shape.passages.length)gates.push(obj);
  return obj
 };
 function wall(x1,z1,x2,z2,h=4,d=1.74){
  const odd=x1===x2,a=cityX(min(x1,x2)),b=cityZ(min(z1,z2));
  const len=abs((x2-x1)+(z2-z1));
  if(len<.02)return;
  fences.push({odd,a,b,len,h,d,x:odd?a:a+len/2,z:odd?b+len/2:b,w:odd?d/2:len/2,v:odd?len/2:d/2})
 }
 function border(x1,z1,x2,z2,holes,h,d){
  const odd=x1===x2,L=odd?z1:x1,U=odd?z2:x2;
  let start=L;
  for(const [at,kind,access,flip] of holes){
   const size=changAnBounds(kind).width/2-.3;
   if(odd)wall(x1,start,x1,at-size,h,d);else wall(start,z1,at-size,z1,h,d);
   addMon(kind,odd?x1:at,odd?at:z1,(odd?PI/2:0)+(flip?PI:0),access);
   start=at+size
  }
  if(odd)wall(x1,start,x1,U,h,d);else wall(start,z1,U,z1,h,d)
 }
 // One coherent wall network. The palace shares the central northern
 // perimeter, with its own gate. There is no second wall over the opening.
 border(-4860,0,4860,0,[[-2560,'zhuque','outer',1],[0,'xuanwu','north',1],[2560,'zhuque','outer',1]],6.2,7);
 border(-4860,8652,4860,8652,[[-1410,'zhuque','outer'],[0,'mingde','outer'],[1410,'zhuque','outer']],6.2,7);
 for(const side of [-1,1]){
  border(side*4860,0,side*4860,8652,[1492,3200,5624].map(z=>[z,'zhuque','outer',side<0]),6.2,7);
  border(side*1410,0,side*1410,1492,[],7.4,6);
  border(side*1410,1492,side*1410,3200,[[2340,'zhuque','court',side<0]],6.4,5)
 }
 border(-1410,3200,1410,3200,[[-705,'zhuque','court'],[0,'zhuque','court'],[705,'zhuque','court']],6.4,5);
 border(-1410,1492,1410,1492,[[-705,'zhuque','palace'],[0,'chengtian','palace'],[705,'zhuque','palace']],7.4,6);
 addMon('hall',0,1032);
 for(const k of [-1,1]){
  for(const z of [102,176,260,338,430,522,626,732,838,930,1030,1140,1260,1360,1450])addMon('office',k*62,z,k<0?PI/2:-PI/2);
  for(let z=1544;z<3140;z+=83){
   if(abs(z-2340)>32)addMon('office',k*62,z,k<0?PI/2:-PI/2)
  }
  for(const z of [1472,1510,3175,3220,8630])addMon('drum',k*34,z)
 }
 for(const w of wards){
  const x=backX(w.streetX),z=backZ(w.cz),l=backX(w.w),r=backX(w.u),t=backZ(w.n),b=backZ(w.v);
  border(l,t,r,t,[[x,'ward','ward',1]],3.5,.96);
  border(l,b,r,b,[[x,'ward','ward']],3.5,.96);
  const extra=w.kind==='market'||w.street>=3;
  border(l,t,l,b,extra?[[z,'ward','ward',1]]:[],3.5,.96);
  border(r,t,r,b,extra?[[z,'ward','ward']]:[],3.5,.96);
  if(w.kind==='market'){
   addMon('market',x,z);addMon('drum',x-26,z+23);addMon('drum',x+26,z+23)
  }
 }
 // The market tower, forecourts and stalls have a single source of
 // truth for contact, lamp placement, sight tests and interaction points.
 const sets=[];
 const dressed=(id,kind,x,z,rot,radius,build,obstacles,lights,sites=[])=>{
  const u=cos(rot),v=sin(rot);
  const pos=(a,b)=>({x:x+a*u+b*v,z:z+b*u-a*v});
  for(const w of obstacles){
   const p=pos(w.x,w.z);
   fences.push({...p,w:w.w,v:w.d,h:w.h,block:true})
  }
  sets.push({id,kind,x,z,rot,radius,build,lights:lights.map(([a,h,b,power,steady])=>{
   const p=pos(a,b);return [p.x,h,p.z,power,!!steady]
  }),sites:sites.map(s=>({...s,...pos(s.x,s.z),type:'place'}))})
 };
 for(const w of wards)if(w.kind==='market'){
  const a=w.side;
  dressed('lanes:'+a,'market',w.cx,w.cz,0,60,g=>buildMarketLanes(g,a,seed),
    marketLaneWalls(a),marketLaneLights(a),marketLaneSites(a))
 }
 for(const o of gates)if(!o.odd&&abs(o.x+homeX)<.01&&['mingde','xuanwu','chengtian','zhuque'].includes(o.kind)){
  const k=o.kind;
  dressed('forecourt:'+k,k,o.x,o.z,o.rot,118,g=>buildGateCourt(g,k,seed),gateCourtWalls(k),gateCourtLights(k))
 }
 // The two markets retain cross streets. Outside the central court the
 // main aisle continues between staggered shops. Reuse four plot patterns.
 function avenueRun(kind,x,z,side,k){
  const variant=hash(seed^k,side*461)&3;
  dressed('row:'+kind+variant,'verge',x,z,side===1?0:PI,kind==='market'?56:93,
    g=>buildAvenueLife(g,kind,variant),avenueWalls(kind,variant),[])
 }
 for(const sign of [-1,1]){
  for(let row=4;row<13;row++){
   const center=(Z[row]+Z[row+1])*.5;
   for(let i=0;i<6;i++)avenueRun('avenue',cityX(0),cityZ(center+(i-2.5)*96),sign,row*23+i)
  }
  for(const market of wards)if(market.kind==='market'){
   for(const end of [-1,1])for(let i=0;i<5;i++){
    avenueRun('market',market.cx,market.cz+end*(88+96*i),sign,market.col*694+i+end*371)
   }
  }
 }
 // Spatial hashing stores feature indices, never 84 square kilometres of
 // triangles. The same narrow phase drives walking, landmarks and sight.
 const index=new Map(),key=(x,z)=>floor(x/128)*65536+floor(z/128);
 function bin(o,w,d){
  for(let a=floor((o.x-w-1)/128);a<=floor((o.x+w+1)/128);a++)
   for(let b=floor((o.z-d-1)/128);b<=floor((o.z+d+1)/128);b++){
    const k=a*65536+b;if(!index.has(k))index.set(k,[]);index.get(k).push(o)
   }
 }
 for(const o of features)bin(o,(o.odd?o.shape.depth:o.shape.width)/2,(o.odd?o.shape.width:o.shape.depth)/2);
 for(const o of fences)bin(o,o.w,o.v);
 const bucket=(x,z)=>index.get(key(x,z))||[];
 const nearby=(x,z,r=161)=>{
  const result=new Set();
  for(let a=floor((x-r)/128);a<=floor((x+r)/128);a++)for(let b=floor((z-r)/128);b<=floor((z+r)/128);b++){
   const part=index.get(a*65536+b);if(part)for(const o of part)result.add(o)
  }
  return result
 };
 let now=9,blockMessage='',society=null;
 const bind=v=>society=v;
 function reason(g,h){
  if(g.access==='court'&&rank()<12)return '皇城验牒 · 需 12 点权力';
  if((g.access==='palace'||g.access==='north')&&!duty())return '宫门禁入 · 需 35 点权力或改写玄武门';
  if(curfew(h))return '暮鼓已过 · 坊门落锁，清晨再来';
  return ''
 }
 const lake=(x,z)=>((backX(x)-4260)/373)**2+((backZ(z)-7710)/123)**2<1;
 const landscapes=new Map(),geometry=new Map();
 const inCity=(x,z)=>abs(backX(x))<4860&&backZ(z)>0&&backZ(z)<8652;
 const marketAt=w=>w?.kind==='market';
 function parcel(x,z){
  const i=round(x/46),j=round(z/40),id=i+':'+j;
  if(landscapes.has(id))return landscapes.get(id);
  if(landscapes.size>850)landscapes.clear();
  const a=i*46,b=j*40,w=wardAt(a,b);
  let p=null;
  const skip=abs(a)<155&&abs(b)<150;
  const isOffice=abs(backX(a))<1377&&backZ(b)>36&&backZ(b)<3167;
  const plain=!inCity(a,b)&&backZ(b)>-38;
  if(!skip&&w&&a-w.w>23&&w.u-a>23&&b-w.n>20&&w.v-b>20&&abs(a-w.streetX)>30&&abs(b-w.cz)>24&&
    (!marketAt(w)||abs(a-w.cx)>48&&hypot(a-w.cx,b-w.cz)>61)){
   const k=hash(seed^i,j*7);
   const kind=marketAt(w)?['shop','shop','workshop','inn','shop'][k%5]:
    ['yard','yard','inn','yard','workshop','grove','shop','yard','yard','grove'][k%10];
   p={x:a,z:b,kind,variant:(k>>>8)%4,flip:b<w.cz&&abs(b-w.cz)<81?0:(k>>>12)&1}
  }else if(!skip&&isOffice&&abs(backX(a))>111&&abs(backZ(b)-1492)>33&&
    abs(backZ(b)-2340)>39&&abs(abs(backX(a))-705)>38){
   p={x:a,z:b,kind:'yard',variant:hash(i,j)%4,flip:0}
  }else if(!skip&&plain&&abs(backX(a))>4890&&abs(backZ(b)-3200)>36&&hash(i,j)%6===1){
   p={x:a,z:b,kind:'grove',variant:hash(i,j)%4,flip:0}
  }
  landscapes.set(id,p);return p
 }
 function bounds(p){
  const key=p.kind+p.variant;
  if(!geometry.has(key))geometry.set(key,quarterWalls(p.kind,p.variant));
  return geometry.get(key)
 }
 const featureHit=(o,x,z,y,h,from)=>{
  if(!o.shape)return y<o.h&&abs(o.x-x)<o.w+.28&&abs(o.z-z)<o.v+.28;
  const a=o.odd?z-o.z:x-o.x,b=o.odd?x-o.x:z-o.z;
  if(abs(a)>o.shape.width/2+.25||abs(b)>o.shape.depth/2+.22||y>=o.shape.height)return false;
  if(!o.shape.passages.some(p=>abs(p.x-a)<p.width/2-.27))return true;
  const message=reason(o,h);
  if(message&&abs(b)<.42){
   const prior=from&&(o.odd?from.x-o.x:from.z-o.z);
   // A closing gate must never entomb someone standing on its threshold.
   if(prior!=null&&abs(prior)<.42&&abs(prior)<=abs(b))return false;
   if(from)blockMessage=message;
   return true
  }
  return false
 };
 function collides(x,z,y=0,from=null){
  if(local(x,z))return false;
  for(const o of bucket(x,z))if(featureHit(o,x,z,y,now,from))return true;
  const p=parcel(x,z);
  if(p){
   const m=p.flip?-1:1,dx=(x-p.x)*m,dz=(z-p.z)*m;
   for(const v of bounds(p))if(y<v.h&&abs(dx-v.x)<v.w+.27&&abs(dz-v.z)<v.d+.27)return true
  }
  return false
 }
 const consumeBlock=()=>{const text=blockMessage;blockMessage='';return text};
 const setHour=h=>{now=h};
 const get=id=>pins.get(id)||null;
 const free=(x,z,h=now)=>{const old=now;now=h;const result=!collides(x,z);now=old;return result};
 function ground(g,inside){
  g.quad([-32,-.014,-32],[-32,-.014,32],[32,-.014,32],[32,-.014,-32],inside?'#c4ac82':'#94a673');
  const r=rng(139);
  for(let k=0;k<110;k++){
   const x=r()*63-31,z=r()*63-31;
   g.tri([x,-.013,z],[x+.06,-.012,z+.08],[x+.25,-.012,z-.02],k%3?'#8c765b':'#d9c4a2')
  }
 }
 function road(g,kind){
  if(kind==='axis'){
   g.box(0,-.029,0,151,.056,64.02,'#ccb280');
   for(const side of [-1,1]){
    for(const x of [49,50,64,65,74])g.box(side*x,.026,0,.27,.085,64.02,'#a08869');
    g.box(side*57,.001,0,13,.047,64.04,'#c09970');
    for(const x of [5,13,26,42,57])for(const q of [-1,1])g.box(side*x+.81*q,.007,0,.137,.013,64.01,'#b59870')
   }
  }else{
   g.box(0,-.019,0,33,.052,64.01,'#d1b786');
   for(const n of [-1,1])g.box(n*16.2,.035,0,.32,.09,64,'#b39775')
  }
 }
 function shortWall(g,height,d,width){
  const stone=height>5?'#bc9162':'#d2b38a';
  g.box(0,height/2,0,width+.014,height,d,stone);
  g.box(0,.24,0,width+.017,.48,d+.16,'#90846f');
  g.box(0,height-.05,0,width+.02,.25,d+.38,'#8d6e52');
  if(height>5){
   for(let x=-width/2+.64;x<width/2;x+=1.66)g.box(x,height+.39,0,1.1,.82,d*.64,'#a48059')
  }else{
   for(const side of [-1,1])g.box(0,height+.14,side*.38,width+.05,.14,.97,'#525e5e',side*.46);
   for(let x=-width/2+.7;x<width/2;x+=6.1)g.box(x,height*.5,0,.18,height,d+.145,'#b38b66')
  }
 }

 function remote(x,z){return !local(x,z)}
 const roles=[1,4,0,4,4,5,2,7,3,1,4,2,6];
 // Visiting households are authoritative in society. The small moving
 // cast below only owns its physical position, path and current pose.
 let actors=[],roster=[],epoch=-1,lastKey='',previousTime=-1,lastBook=null;
 const markets=sets.filter(o=>o.kind==='market').map(o=>({...o,region:wardAt(o.x,o.z).region}));
 const marketZone=(x,z)=>markets.find(m=>abs(x-m.x)<52&&abs(z-m.z)<51);
 const angleDelta=(a,b)=>Math.atan2(sin(b-a),cos(b-a));
 const openStreet=(x,z)=>!local(x,z)&&!lake(x,z)&&!collides(x,z);
 function candidateBook(x,z,t,hour,book){
  const dark=night(hour),used=new Set(),prior=new Map(),next=[];
  const bookChanged=lastBook!==society;
  const sameDate=epoch===s.day&&!bookChanged;
  epoch=s.day;lastBook=society;
  // Reserve existing positions through tile seams. A changed year can
  // replace a house's occupant, but never relabel an old person as an heir.
  if(!bookChanged)for(const r of roster){
   if(r.departed||(r.x-x)**2+(r.z-z)**2>77*77)continue;
   const p=sameDate?r.person:society.person(r.n);
   if(!p||p.personId!==r.person.personId||p.jobId!==r.person.jobId||p.age<5||p.health<26)continue;
   if(!openStreet(r.x,r.z))continue;
   if(dark&&!r.night&&((r.x-x)**2+(r.z-z)**2>15*15||abs(s.day-r.day)>0))continue;
   if(dark&&!r.night)r.closing??=t+3.2+(r.n%10)*.67;
   else delete r.closing;
   if(!sameDate){
    r.person=p;r.actor.activity=p.activity;
    if(p.age!==r.actor.traits.age)r.actor.traits=portraitTraits(jobs[r.actor.job],r.actor.seed,'tang',p.age)
   }
   r.day=s.day;prior.set(r.key,r);used.add(r.n);next.push(r)
  }
  const available=(x,z,radius=.94)=>{
   for(const a of next)if((a.x-x)**2+(a.z-z)**2<radius*radius)return false;
   return true
  };
  function household(region,k,jobsWanted,marketOnly,urban){
   // Reserve part of the local index range for market duty. If a craft
   // cannot be filled, leave that place vacant rather than invent a seller.
   const start=region*1000,cut=!marketOnly&&markets.some(m=>m.region===region)?280:0;
   const size=marketOnly?280:1000-cut;
   const tries=marketOnly?92:urban?10:4;
   let spare=null;
   for(let i=0;i<tries;i++){
    const n=start+cut+((k%size)+i*73)%size;
    if(n<book.locals||used.has(n))continue;
    const p=society.person(n);
    if(!p||p.local||p.age<5||p.health<26||!p.personId||p.region!=null&&p.region!==region||roles[p.jobId]===undefined)continue;
    if(dark&&(p.age<18||p.jobId!==8&&p.seed%8!==0))continue;
    if(marketOnly){
     if(p.age<18||p.age>72||!jobsWanted.includes(p.jobId))continue;
     if(p.jobId!==jobsWanted[0]&&i<18){spare??={p,n};continue}
    }else if(urban&&(p.jobId===0||p.jobId===9||p.age<14)&&i<tries-1){
     spare??={p,n};continue
    }
    return {p,n}
   }
   return spare
  }
  function admit(key,cx,cz,k,dir,reach,urban=false,stall=null,area=null){
   if(prior.has(key)||(cx-x)**2+(cz-z)**2>72*72||!openStreet(cx,cz))return;
   if((cx-x)**2+(cz-z)**2<1.91**2||!available(cx,cz,stall?.97:1.2))return;
   const region=area??locate(cx,cz)?.region??140;
   const picked=household(region,k,stall?.jobs,!!stall,urban);if(!picked)return;
   const {p,n}=picked;
   const rand=rng(hash(k,seed^377));
   const dx=sin(dir),dz=cos(dir),side=rand()<.5?-1:1;
   const turn=stall?0:(.15+rand()*.33)*side;
   function trace(u){
    const offset=turn*sin(PI*u/reach);
    return [cx+u*dx+offset*dz,cz+u*dz-offset*dx]
   }
   let low=0,high=0;
   if(!stall){
    // Each extension is walked in capsule-sized increments. A route ends
    // ahead of a post or wall. It never projects a traveller across it.
    const extend=sign=>{
     let length=0;
     for(let u=.31;u<reach;u+=.31){
      const [a,b]=trace(sign*u);
      if(!openStreet(a,b))break;
      length=u
     }
     return max(0,length-.18)
    };
    low=-extend(-1);high=extend(1);
    if(high-low<1.85)return
   }
   let job=roles[p.jobId];
   // Only the closest supported wardrobe is chosen here. E and the atlas
   // always use the true profession, home and ID from the household ledger.
   if(job!==6&&((p.female&&[3,7].includes(job))||(!p.female&&job===4)))job=p.female?4:0;
   let appearance=p.seed,traits=portraitTraits(jobs[job],appearance,'tang',p.age);
   for(let i=0;traits.female!==p.female&&i<48;i++)traits=portraitTraits(jobs[job],++appearance,'tang',p.age);
   const direction=stall?1:high<.71?-1:low>-.71?1:side;
   const actor={id:p.personId,modelId:p.personId,number:n,name:p.name,kind:p.job,job,seed:appearance,traits,
    activity:p.activity,walking:!stall,worldPerson:true,pose:stall?'work':'walk',mood:'平静',
    stride:rand()*PI*2,rot:dir+(direction<0?PI:0),changed:t,x:cx,z:cz};
   if(stall)actor.stall=stall.name;
   const speed=(p.age>61?.68:p.age<14?.95:.87)+rand()*.36;
   const visitor={key,n,person:p,actor,x:cx,z:cz,cx,cz,dir,reach,turn,dx,dz,low,high,direction,
    speed,velocity:stall?0:speed*.78,u:0,side:0,wait:0,stuck:0,pace:rand()*12,day:s.day,
    night:!stall&&(p.jobId===8||p.age>=18&&p.seed%8===0),stall};
   used.add(n);next.push(visitor)
  }
  // Stalls have 1.3 m of clear space between counter and back bench.
  // Place staff at one end, keeping the middle of each counter available
  // for trade and the other end accessible to the household query ray.
  for(const m of markets){
   if((x-m.x)**2+(z-m.z)**2>111*111)continue;
   const region=m.region;
   let i=0;
   for(const point of m.sites){
    if(abs(point.x-m.x)>8)continue;
    const k=hash(seed^region,i*339+317),sign=point.x>m.x?1:-1;
    const a=m.x+sign*7.645,b=point.z+(k%2?1:-1)*1.54;
    const preference=/绮|绢|帛|毡|毯/.test(point.name)?[1,2]:/瓷|陶|盏/.test(point.name)?[3,2]:/玉|饰/.test(point.name)?[2,4,10]:[2];
    if(!dark)admit(m.id+'-stall-'+i,a,b,k,-sign*PI/2,0,true,{jobs:preference,name:point.name},region);
    i++
   }
   if(dark)continue;
   // Two circulating files, plus slower shoppers approaching the crossing.
   // The entrance, central view and the trade positions retain clear space.
   for(const sign of [-1,1])for(const end of [-1,1]){
    for(let j=0;j<5;j++){
     const id=(sign+2)*41+(end+2)*239+j,k=hash(seed^region,id+209);
     const lane=j===4?11.18:j%2?3.58:1.84;
     const a=m.x+sign*lane,b=m.z+end*([14.91,20.3,26.73,32.6,23.8][j]+(k%50)*.018);
     admit(m.id+'-walk-'+id,a,b,k,0,j===4?8.4:5.4,true,null,region)
    }
    const k=hash(seed^region,(sign+2)*87+(end+2)*52);
    admit(m.id+'-cross-'+sign+':'+end,m.x+sign*(9.93+k%9*.68),m.z+end*(10.63+sign*.7),k,PI/2,7.4,true,null,region)
   }
  }
  const gx=floor(x/48),gz=floor(z/48);
  for(let i=gx-2;i<=gx+2;i++)for(let j=gz-2;j<=gz+2;j++){
   const tileX=i*48+24,tileZ=j*48+24;if(abs(tileX-x)>96||abs(tileZ-z)>96)continue;
   const localWard=wardAt(tileX,tileZ),bx=backX(tileX),bz=backZ(tileZ);
   const road=abs(bx)<72&&bz>0&&bz<8704,inside=insideCourt(bx,bz)||insidePalace(bx,bz);
   const count=dark?2:road?8:inside?5:localWard?6:4;
   for(let l=0;l<count;l++){
    const key='cell'+i+':'+j+':'+l;if(prior.has(key))continue;
    const k=hash(hash(seed^i,j*119),l*719+947),rnd=rng(k);
    let cx=tileX+40*(rnd()-.5),cz=tileZ+40*(rnd()-.5),dir=rnd()<.5?0:PI/2;
    const w=wardAt(cx,cz);
    if(w&&abs(cx-w.streetX)<32){
     cx=w.streetX+(l%2?1:-1)*(1.7+5.5*rnd());dir=0
    }else if(w&&abs(cz-w.cz)<26){
     cz=w.cz+(l%2?1:-1)*(1.9+4*rnd());dir=PI/2
    }else if(road&&abs(backX(cx))<35){
     cx=cityX((l%2?1:-1)*(3.55+13*rnd()));dir=0
    }
    // The tower and its stalls have hand-placed, non-overlapping aisles.
    // Approaching those blocks must not also stack the generic grid here.
    const core=marketZone(cx,cz);
    if(core&&abs(cx-core.x)<23&&abs(cz-core.z)<42&&!dark)continue;
    admit(key,cx,cz,k,dir+(rnd()-.5)*.28,4.7+rnd()*4.6,!!(w||inside||road))
   }
  }
  return next
 }
 function candidates(x,z,t,hour,camera={}){
  const book=society?.info();
  actors=[];
  if(!book?.ready)return actors;
  const px=Number.isFinite(camera.travelerX)?camera.travelerX:x,pz=Number.isFinite(camera.travelerZ)?camera.travelerZ:z;
  const group=floor(px/10)+':'+floor(pz/10)+':'+(night(hour)?1:0);
  const reset=t<previousTime;
  if(reset)roster=[];
  if(reset||epoch!==s.day||group!==lastKey||lastBook!==society){
   roster=candidateBook(px,pz,t,hour,book);lastKey=group
  }
  const dt=previousTime<0?0:max(0,min(.22,t-previousTime));previousTime=t;
  const dark=night(hour),selfie=!!camera.travelerCamera;
  const vx=px-x,vz=pz-z,framing=vx*vx+vz*vz;
  const inShot=(a,b)=>{
   if(!selfie||framing<.01)return false;
   const h=max(0,min(1,((a-x)*vx+(b-z)*vz)/framing));
   return (a-x-h*vx)**2+(b-z-h*vz)**2<(.63+.29*h)**2
  };
  const clear=(r,a,b)=>{
   const d=(a-px)**2+(b-pz)**2;
   if(d<.845**2&&d<=(r.x-px)**2+(r.z-pz)**2||inShot(a,b)||!openStreet(a,b))return false;
   if((a-r.x)**2+(b-r.z)**2>.16**2&&!openStreet(.5*(a+r.x),.5*(b+r.z)))return false;
   for(const q of roster){
    if(q===r||q.departed)continue;
    if((q.x-a)**2+(q.z-b)**2<(q.stall?.79:.75)**2)return false
   }
   return true
  };
  function steer(r){
   const f=r.actor,dx=px-r.x,dz=pz-r.z,dist=dx*dx+dz*dz;
   if(dark&&!r.night&&(dist>225||r.day!==s.day||t>=r.closing&&dist>16)){r.departed=true;return}
   if(!openStreet(r.x,r.z)){r.departed=true;return}
   if(dt<=0&&!r.stall)return;
   const oldX=r.x,oldZ=r.z,clock=t+r.pace;
   let aim=f.rot;
   if(r.stall){
    const face=Math.atan2(dx,dz),delta=angleDelta(r.dir,face);
    const near=dist<13.5&&abs(delta)<1.34&&!dark;
    aim=r.dir+(near?delta*.53:.103*sin(clock*.73));
    f.gaze=near?delta*.35:.117*sin(clock*.97);
    f.pose=near?'talk':!dark&&sin(clock*.71)>.18?'work':'idle';f.walking=false
   }else{
    r.wait=max(0,r.wait-dt);
    const sign=r.direction,remaining=sign>0?r.high-r.u:r.u-r.low;
    const towards=r.dir+(sign<0?PI:0);
    const turn=abs(angleDelta(f.rot,towards));
    const willing=r.wait<=0&&turn<1.23;
    const approaching=sign*(r.dx*dx+r.dz*dz),across=r.dz*dx-r.dx*dz;
    const yielding=approaching>-.15&&approaching<1.9&&abs(across)<.99;
    const target=willing?min(r.speed,.28+remaining*1.29,yielding?.58:r.speed):0;
    r.velocity+=max(-dt*3.8,min(dt*2.7,target-r.velocity));
    const step=min(remaining,dt*r.velocity);
    const u=r.u+step*sign,offset=r.turn*sin(PI*u/r.reach);
    const advance=(v,slide)=>[r.cx+v*r.dx+slide*r.dz,r.cz+v*r.dz-slide*r.dx];
    const desired=yielding?(across>0?-.62:.62):0;
    const slide=r.side+max(-dt*.77,min(dt*.77,desired-r.side));
    const proposal=advance(u,offset+slide);
    const close=clear(r,proposal[0],proposal[1]);
    if(close&&remaining>.002){
     r.x=proposal[0];r.z=proposal[1];r.u=u;r.side=slide;r.stuck=0
    }else if(remaining>.002&&step>.00001){
     // If two walkers meet, first yield to the closer one. A small
     // shoulder-width sidestep is checked against both walls and people.
     r.stuck+=dt;
     const direction=r.n%2?1:-1;
     for(const dir of [direction,-direction]){
      const side=max(-.62,min(.62,r.side+dir*dt*.81));
      const next=r.u+step*sign*.41;
      const q=advance(next,r.turn*sin(PI*next/r.reach)+side);
      if(clear(r,q[0],q[1])){
       r.x=q[0];r.z=q[1];r.u=next;r.side=side;break
      }
     }
    }
    if((remaining<=.002||r.stuck>1.13)&&r.wait===0){
     r.direction*=-1;r.velocity=0;r.wait=.49+(r.n%5)*.123;r.stuck=0
    }
    const walk=hypot(r.x-oldX,r.z-oldZ);
    f.walking=walk>.008*dt&&dt>0;
    if(f.walking){
     f.stride=(f.stride+walk*5.2/f.traits.tall)%(2*PI);
     aim=Math.atan2(r.x-oldX,r.z-oldZ)
    }else aim=r.dir+(r.direction<0?PI:0);
    f.pose=f.walking?'walk':r.wait>.47&&r.n%5===1?'wave':'idle';
    f.gaze=dist<8?max(-.51,min(.51,angleDelta(f.rot,Math.atan2(dx,dz)))):.09*sin(clock*.83)
   }
   f.rot+=max(-dt*4.9,min(dt*4.9,angleDelta(f.rot,aim)));
   f.x=r.x;f.z=r.z
  }
  for(const r of roster){
   if(r.departed)continue;
   const range=(r.x-px)**2+(r.z-pz)**2;
   if(range<63**2)steer(r);
   const after=(r.x-px)**2+(r.z-pz)**2;
   if(r.departed||after>54**2||inShot(r.x,r.z)||after<.71**2)continue;
   actors.push(r.actor)
  }
  return actors
 }
 function render(camera,t,hour,lights,out,quality,tree){
  const x=camera.x,z=camera.z,ax=backX(x),az=backZ(z),range=quality<1?113:160;
  const mesh=(id,build)=>R.mesh('lod:capital:'+id,build);
  function add(id,build,px,pz,r=10,rot=0,y=0,scale=1,flat=false){
   out.push({mesh:mesh(id,build),x:px,z:pz,y,scale,rot,radius:r,flat})
  }
  now=hour;
  const gx=floor(x/64),gz=floor(z/64);
  for(let i=gx-3;i<=gx+3;i++)for(let j=gz-3;j<=gz+3;j++){
   const a=i*64+32,b=j*64+32;if(local(a,b))continue;
   const town=inCity(a,b);
   add(town?'ground':'grass',g=>ground(g,town),a,b,46,0,0,1,true)
  }
  if(abs(ax)<230&&az>3027&&az<8827){
   for(let j=max(0,floor((az-3200)/64)-3);j<min(86,floor((az-3200)/64)+4);j++){
    const b=cityZ(3232+64*j);
    add('axis',g=>road(g,'axis'),cityX(0),b,101,0,0,1,true);
   }
  }
  if(abs(ax)<200&&az<3380&&az>-175){
   for(let j=max(0,floor(az/64)-3);j<min(50,floor(az/64)+4);j++){
    add('court-road',g=>road(g,'court'),cityX(0),cityZ(j*64+32),43,0,0,1,true)
   }
  }
  if(abs(ax-4260)<560&&abs(az-7710)<320){
   add('qujiang',g=>{
    for(let i=0;i<80;i++){
     const u=i*PI/40,v=(i+1)*PI/40;
     g.tri([0,.005,0],[373*cos(v),.005,123*sin(v)],[373*cos(u),.005,123*sin(u)],'#548d92')
    }
   },cityX(4260),cityZ(7710),402,0,0,1,true)
  }
  for(const site of sets){
   if(hypot(site.x-x,site.z-z)>site.radius+range)continue;
   add(site.id,site.build,site.x,site.z,site.radius,site.rot);
   for(const lamp of site.lights)if(hypot(lamp[0]-x,lamp[2]-z)<26)lights.push(lamp)
  }
  for(const o of nearby(x,z,range+16)){
   if(o.block)continue;
   if(o.shape){
    const d=hypot(o.x-x,o.z-z);if(d>range+22)continue;
    add('monument:'+o.kind,g=>buildChangAnMonument(g,o.kind,seed),o.x,o.z,o.shape.width*.76,o.rot);
    if(d<34)lights.push([o.x+(o.odd?3.1:1.7),3.55,o.z+(o.odd?1.7:3.1),1.33]);
    if(o.access&&reason(o,now))for(const p of o.shape.passages){
     add('shutter'+p.width,g=>{
      const w=p.width,h=w<4?3.34:4.6;
      g.box(0,h/2,0,w+.09,h,.3,'#873a26');
      for(const side of [-1,1]){
       g.box(side*.04,h/2,.04,.065,h,.41,'#4a3829');
       for(let a=.44;a<w/2;a+=.58)for(let b=.48;b<h;b+=.67)
        g.box(side*a,b,0,.09,.09,.39,'#d1a455')
      }
     },o.x+(o.odd?0:p.x),o.z+(o.odd?p.x:0),4,o.rot)
    }
   }else{
    const along=o.odd?z-o.b:x-o.a,side=o.odd?o.a-x:o.b-z;
    if(abs(side)>range||along< -range||along>o.len+range)continue;
    const step=48,from=max(0,floor((along-range)/step)),to=min(Math.ceil(o.len/step),Math.ceil((along+range)/step));
    for(let j=from;j<to;j++){
     const length=min(step,o.len-j*step),u=j*step+length/2;
     add('wall'+o.h+'_'+o.d+'_'+length,g=>shortWall(g,o.h,o.d,length),o.a+(o.odd?0:u),o.b+(o.odd?u:0),length/2+7,o.odd?PI/2:0)
    }
   }
  }
  for(let i=round(x/46)-4;i<=round(x/46)+4;i++)for(let j=round(z/40)-4;j<=round(z/40)+4;j++){
   const a=i*46,b=j*40,d=hypot(a-x,b-z);if(d>range)continue;
   const p=parcel(a,b);if(!p)continue;
   const near=d<(quality<1?63:89);
   if(near)add('plot:'+p.kind+p.variant,g=>buildQuarter(g,p.kind,p.variant),a,b,28,p.flip?PI:0);
   else add('simple:'+p.kind,g=>{
    if(p.kind==='grove'){
     for(let k of [-1,1]){g.box(k*6,3,0,1,6,.9,'#8b6741');g.box(k*6,6,0,6,3,5,'#76885a')}
    }else for(const k of [-1,1]){
     const h=p.kind==='inn'?7:4.3;
     g.box(k*8,h/2,-4,14,h,15,'#c5a376');
     for(const side of [-1,1])g.box(k*8,h+1.1,-4+4*side,16,.45,9.5,'#4b5552',side*.25)
    }
   },a,b,29,p.flip?PI:0);
   if(near&&d<37&&p.kind==='shop')lights.push([a-3,2.8,b+(p.flip?-1:1)*11,1.24])
  }
  return remote(x,z)?candidates(x,z,t,hour,camera):(actors=[])
 }
 function points(x,z){
  const list=[];
  for(const d of sets)if(d.sites.length&&hypot(d.x-x,d.z-z)<d.radius+48)list.push(...d.sites);
  for(const o of nearby(x,z,28)){
   if(!o.shape||hypot(x-o.x,z-o.z)>34)continue;
   const gate=o.access,kind=o.kind,dist=o.shape.depth/2+1.7;
   const name=gate==='ward'?'坊门':kind==='zhuque'&&gate==='outer'?'外郭城门':
    kind==='zhuque'&&o.x!==cityX(0)?'皇城侧门':pins.get(kind)?.name||({market:'市楼',drum:'街鼓',office:'官署',hall:'太极殿'})[kind]||'城门';
   for(const side of [-1,1])list.push({type:'capital',x:o.x+(o.odd?side*dist:0),z:o.z+(o.odd?0:side*dist),
     name,lock:gate?reason(o,now):"",where:locate(o.x,o.z)?.id,gate})
  }
  return list
 }
 function smallMap(g,x,z,rect,dot){
  const begin=max(cityZ(3200),z-120),end=min(cityZ(8652),z+120);
  if(abs(backX(x))<200&&begin<end)rect(cityX(-75),begin,150,end-begin,'#edce98');
  if(abs(backX(x)-4260)<500&&abs(backZ(z)-7710)<260){
   for(let i=-123;i<=123;i+=3){
    const w=373*Math.sqrt(max(0,1-(i/123)**2));
    rect(cityX(4260)-w,cityZ(7710)+i,2*w,3.05,'#74a6a3')
   }
  }
  for(const o of nearby(x,z,120)){
   if(o.shape){
    const width=o.odd?o.shape.depth:o.shape.width,depth=o.odd?o.shape.width:o.shape.depth;
    rect(o.x-width/2,o.z-depth/2,width,depth,o.access?'#a44b29':'#80624d')
   }else rect(o.x-o.w,o.z-o.v,o.w*2,o.v*2,'#705141')
  }

  for(let a=-3;a<=3;a++)for(let b=-3;b<=3;b++){
   const p=parcel((round(x/46)+a)*46,(round(z/40)+b)*40);
   if(p)rect(p.x-18,p.z-14,36,28,p.kind==='grove'?'#89945e':'#b98b64')
  }
  for(const f of actors)dot(f.x,f.z,.58,'#9e3c2a')
 }
 return {wards,targets,pins,features,gates,fences,sets,locate,denied,get,setHour,render,remote,collides,consumeBlock,
  actors:()=>actors,points,bind,smallMap,free,update,night,curfew,lake,wardAt,rank,homeX,homeZ}
}
