'use strict';
// Landscape cells regenerate from their own coordinates. A river crosses each valley.
const jobs=['merchant','farmer','scholar','guard','weaver','healer','child','sailor','monk'];
const titles=['商贩','农人','先生','卫士','织工','医者','孩童','船家','行者'];
function world(R,s,events=[]){
 const {era,environment,lat,lon}=s.config,seed=hash(s.config.seed,hash(Math.round(lat*1e5),Math.round(lon*1e5))), buildings=[],lamps=[],items=[],walls=[],folks=[],sites=[],cells=new Map();
 const city=s.chronicle&&era==='tang'&&environment==='都城'&&Chronicle.central(s.config)&&s.config.year>=618&&s.config.year<=717?
  makeChangAn(s,R):null;
 const sparse=environment==='山林',r=rng(seed),str=(t,k=0)=>R.mesh(t+k,g=>buildStructure(g,t,era,k+seed));
 function obj(mesh,x,z,rot=0,y=0,scale=1,radius=9){return {mesh,x,z,rot,scale,y,radius}}
 function solid(x,z,w,d,h=3){walls.push({x,z,w:w/2,d:d/2,h})}
 function site(x,z,name,list,type='place'){sites.push({x,z,name,list,type})}
 function add(type,x,z,rot=0,k=0,scale=1){
  // Keep metadata, not GPU buffers, in the settlement plan.
  items.push(obj({type,k},x,z,rot,0,scale,type==='gate'?15:10));
  const wall=(dx,dz,w,d,h)=>{const odd=abs(sin(rot))>.5;solid(x+dx*cos(rot)+dz*sin(rot),z+dz*cos(rot)-dx*sin(rot),odd?d:w,odd?w:d,h)};
  if(type==='house'||type==='shop'){
   buildings.push({type,x,z,rot,k});
   if(!['shang','qin','han'].includes(era))lamps.push([x-1.55*cos(rot)+3.27*sin(rot),2.66,z+3.27*cos(rot)+1.55*sin(rot),1.1]);
   wall(-3.94,0,.18,6);wall(3.94,0,.18,6);wall(0,-2.96,8,.18);
   for(let i of [-1,1])wall(i*2.55,2.94,2.9,.22);
   if(type==='shop')wall(2.65,3.6,2.46,1.12,1.05);
   if(type==='shop')wall(-2.58,3.28,1.6,.48,1.42);else wall(-2.85,3.27,1.82,.58,1.1);
   for(let i of [-1,1])wall(i*1.21,2.26,.16,1.2);
  }else if(type==='gate'){for(let i of [-1,1])wall(6*i,0,6,6)}
  else if(type==='wall')wall(0,0,6,.5);
  else if(type==='stall')wall(0,0,3,2);
  else if(type==='well')wall(0,0,2,2);
  else if(type==='tree')wall(0,0,.6,.6);
  else if(type==='pagoda')wall(0,0,8,8)
 }
 const land=R.mesh('valley',g=>{
  const slab=(x1,z1,x2,z2,y,c)=>g.quad([x1,y,z1],[x1,y,z2],[x2,y,z2],[x2,y,z1],c);
  slab(-128,-128,36,128,-.013,'#889859');slab(49,-128,128,128,-.013,'#90a363');
  slab(36,-128,49,128,-.16,'#438a91');
  slab(-4,-128,4,128,.003,'#c9a571');slab(-128,-3,36,3,.005,'#cfab78');slab(49,-3,128,3,.005,'#cfab78');
  for(let x of [36,49]){
   for(let j=-128;j<128;j+=4){
    g.box(x,-.18,j+2,.41,.4,3.96,'#908979');
    if(j<-4||j>=4)for(let i=0;i<5;i++){
     let t=j+r()*4;g.tri([x-.2,0,t],[x+r()-.5,.2+r()*.65,t+.2],[x+.2,0,t+.1],'#b6ad5f')
    }
   }
  }
  for(let j=0;j<31;j++)g.box(35.75+j*.45,.021,0,.433,.09,6.9,j%3?'#ae7547':'#a97042');
  for(let a of [-1,1]){
   g.box(42.5,1,a*3.3,.13,.14,13.9,'#8e3e25',0,PI/2);
   for(let k=0;k<10;k++){g.box(35.75+k*1.5,.42,a*3.3,.2,1.7,.2,'#91442c');g.box(35.75+k*1.5,1.27,a*3.3,.24,.12,.24,'#d59e4a')}
  }
  for(let j=0;j<580;j++){
   let x=r()*256-128,z=r()*256-128;
   if(abs(x)<5||abs(z)<4||x>35&&x<50||abs(x)<35&&abs(z)<60)continue;
   for(let i=0;i<6;i++){let a=x+r(),b=z+r();g.tri([a,0,b],[a+.13,.17+r()*.33,b+.09],[a+.19,0,b+.1],i%2?'#627840':'#b4b254')}
  }
 });
 const field=R.mesh('field',g=>{
  g.box(0,.02,0,17,.05,11,'#ab8449');
  for(let x=-8;x<=8;x++){
   g.box(x,.1,0,.69,.1,10.7,'#a69c39');
   for(let i=-5;i<=5;i+=.42){
    let a=x+r()*.45,b=.37+r()*.45;
    g.tri([a-.22,.12,i],[a+.11,b,i-.1],[a,.11,i+.13],r()>.5?'#e3b541':'#f2cc64');
    g.tri([a,.11,i-.15],[a-.08,b*.72,i+.13],[a,.11,i+.17],'#82923d')
   }
  }
 });
 const plain=R.mesh('townGround',g=>{
  g.box(0,-.064,0,67,.112,59,'#d6b67e');
  for(let j of [-1,1]){
   g.box(j*4.7,.026,0,.31,.084,58,'#ad9370');
   for(let z=-28;z<28;z+=1.6)g.box(j*5.24,.032,z,.76,.09,1.57,'#baa588');
   for(let k of [-1,1])g.box(j*15,.012,k*11,18,.035,13,'#c6a679')
  }
 });
 const mountains=R.mesh('peaks',g=>{
  buildHorizon(g,era,seed)
 });
 function getCell(X,Z){
  let id=X+'/'+Z;
  if(!cells.has(id)){
   let cell=[{...obj(land,X*256,Z*256,0,0,1,185),flat:true}],q=rng(hash(X,Z)^seed);
   const free=(!X&&!Z&&sparse),count=free?305:122;
   for(let j=0;j<count;j++){
    let x=q()*252-126,z=q()*252-126;
    if(x>=67&&x<=113&&abs(z)>=57&&abs(z)<=103||abs(x)<5||abs(z)<5||x>33&&x<51||abs(x)<34&&abs(z)<61&&!free||abs(x)<18&&abs(z)<20||x<0&&x>-38&&z>28&&z<55)continue;
    cell.push(obj(str('tree',j%6),x+256*X,z+256*Z,j,0,.63+q()*.82))
   }
   for(let z of [36,49])cell.push(obj(field,-16+256*X,z+256*Z,0,0,1,13));
   if(X||Z){
    for(let i of [-1,1])for(let j of [-1,1])cell.push(obj(str('house',j+1),256*X+i*12,256*Z+j*10,j===1?PI:0));
   }
   cell.landmarks=landmarks(s,obj,str,X,Z);
   cells.set(id,cell)
  }
  return cells.get(id)
 }
 // The trial plot starts fallow. The experiment awards seed grain
 // immediately, then a display crop cycles with the simulation's calendar.
 // Derive the field from history rather than adding non-replayable save data.
 let lastPlanting=-1;
 function crop(hour=9){
  if(s.config.playRulesVersion===1&&s.relaxLive){
   const now=s.day*86400+Math.round(hour*3600),p=s.relaxLive.plot;
   if(p&&now>=p.plantedAt&&now<=p.plantedAt+35*86400){const elapsed=now-p.plantedAt;return elapsed>=6*86400?{stage:'ripe',label:'可收获',days:0,next:'收获'}:elapsed>=3*86400?{stage:'green',label:'长叶',days:Math.ceil((6*86400-elapsed)/86400),next:'成熟'}:{stage:'sown',label:'萌芽',days:Math.ceil((3*86400-elapsed)/86400),next:'长叶'}}
   if(p||s.relaxLive.harvests>0)return {stage:p?'fallow':'cut',label:p?'已过季':'收后',days:0,next:'下种'};
  }
  if(!s.counts.farm)return {stage:'fallow',label:'待垦',days:0,next:'下种'};
  const since=(s.day-max(0,lastPlanting))%360;
  if(since<40)return {stage:'sown',label:'出苗',days:40-since,next:'拔节'};
  if(since<160)return {stage:'green',label:'拔节',days:160-since,next:'成熟'};
  if(since<238)return {stage:'ripe',label:'成熟',days:238-since,next:'收割'};
  return {stage:'cut',label:'收后',days:360-since,next:'来年新苗'}
 }
 const birthplace=sparse?'山径':environment==='乡村'?'村口':'坊南';
 const stops=[[0,13,birthplace],[0,0,'长街'],[-15,42.9,'田垄'],[33,0,'渡口'],[53,0,'东郊'],[0,-30,'北道'],[-38,0,'西林']];
 if(!sparse){
  buildTown({add,site,items,obj,plain,era,environment});
 }else{
  add('house',-9,7,PI/2);add('stall',6,6,-PI/2);add('well',-3,16);site(-3,16,'山井',['rest','irrigate'])
 }
 for(let i of [-1,1]){items.push(obj({type:'boat',k:1},39,i*11,0,-.15));add('tree',32,i*6,0,4)}
 const trialActions=['farm','irrigate','plant','teach'];
 site(-15,36,'试验田',trialActions,'farm');site(-13.44,40.61,'田头禾牌',trialActions,'farm');
 for(const fz of [36,49]){
  solid(-13.44,fz+4.61,.78,.20,1.27);solid(-12.57,fz+4.6,.82,.80,1.31)
 }
 site(35,0,'河埠',['sail','trade','work']);site(54,0,'河岸林地',['explore','plant']);
 // The slot stays stable in the economic log. The actual person can
 // grow up or be succeeded by a younger member of the same household.
 const tasks=[['trade','work'],['farm','irrigate'],['teach','petition'],['organize','petition'],
  ['craft','work'],['rest','relief'],['explore'],['sail','trade'],['teach','plant']];
 function assignResident(f,profile){
  Object.assign(f,profile);
  f.tall=f.traits.tall;
  f.kind=titles[f.job];
  f.relationId=f.generation?f.id+'g'+f.generation:f.id;
  f.list=['talk','learn',...tasks[f.job]];
  f.modelId=f.generation||f.job!==f.baseJob?f.id+'g'+f.generation+'j'+f.job:f.id
 }
 const foundingNames=new Set();
 function npc(i,x,z,walk=0){
  const f={x,z,homeX:x,homeZ:z,id:'p'+i,walk,rot:0};
  f.founderName=residentFounderName(i,s.config.seed,foundingNames);
  assignResident(f,residentProfile(i,s.config.seed,era,s.day,f.founderName));
  folks.push(f)
 }
 let cohort=floor(s.day/360);
 function advanceResidents(){
  const year=floor(s.day/360);if(cohort===year)return;
  cohort=year;
  const changes=[],matured=[];
  for(const f of folks){
   const profile=residentProfile(f.id,s.config.seed,era,s.day,f.founderName);
   if(profile.generation!==f.generation)changes.push(f.id);
   else if(profile.job!==f.job)matured.push(f.id);
   assignResident(f,profile)
  }
  if(changes.length||matured.length){
   residents.populationChanged(changes,matured);
   lost.populationChanged(changes)
  }
 }
 npc(0,-1.05,11.15);
 if(!sparse){
  for(let i=1;i<25;i++){
   let j=i%2?1:-1;
   if(i<=6)npc(i,j*2.15,(floor((i-1)/2)-1)*9);
   else if(i<=14)npc(i,j*(.6+r()*.63),-18+floor((i-7)/2)*7.4,2.7+r()*.53);
   else npc(i,j*17,(i-19)*3.2,4)
  }
  npc(26,-2,-23);npc(27,7,-37)
 }
 npc(28,34,2);npc(29,-5,34);npc(30,53,-2);
 const animals=[['horse',19,3.9],['dog',2.5,5],['hen',1.9,16],['hen',2.4,16.9],['horse',-8,32]];
 const originLandmarks=getCell(0,0).landmarks;
 for(let t of originLandmarks.sites)stops.push([t.x,t.z,t.name]);
 const homeX=sparse?-9:-10.2,homeZ=sparse?7:17;
 stops.push([homeX+1.96,homeZ,'民居内院']);
 site(homeX,homeZ,'民居',['rest','eat','observe']);
 if(!sparse){
  stops.push([-8.24,7,'织坊内室']);
  site(-10.2,7,'织坊',['craft','trade','work'])
 }
 const around=(x,z)=>city?.remote(x,z)?{sites:city.points(x,z),walls:[],objects:[]}:
  getCell(Math.round(x/256),Math.round(z/256)).landmarks;
 const upgrades=[];
 function update(){
  city?.update();advanceResidents();
  if(events.length&&s.counts.farm){
   for(let n=events.length-1;n>=0;n--){
    if(events[n][0]==='farm'){lastPlanting=events[n][2]+Sim.actions.farm.days;break}
    if(events[n][0]==='live-complete'){const a=Sim.liveResult(events[n][1]);if(a?.kind==='completed'&&a.id==='farm'){lastPlanting=events[n][2];break}}
   }
  }
  upgrades.length=0;
  if(s.irrigation)upgrades.push(obj(R.mesh('canal',g=>{g.box(0,.03,0,1.1,.09,26,'#549598');for(let a of [-1,1])g.box(a*.7,.09,0,.27,.22,26,'#796c52')}),-6.65,42));
  for(let j=0;j<min(s.counts.plant||0,18);j++)upgrades.push(obj(str('tree',j%6),-5-j*2.8,31,0,0,min(.96,.32+s.day/3600)));
  for(let j=0;j<min(3,Math.ceil(s.adoption/34));j++)upgrades.push(obj(field,13,35+j*12,0,0,1,13));
 }
 update();
 // Local coordinates of a player relative to a doorway.
 function local(b,x,z){
  const dx=x-b.x,dz=z-b.z;
  return [dx*cos(b.rot)-dz*sin(b.rot),dz*cos(b.rot)+dx*sin(b.rot)]
 }
 function roomsAt(x,z){
  const X=Math.round(x/256),Z=Math.round(z/256);
  if(!X&&!Z)return buildings;
  if(city)return [];
  const result=[];
  for(let i of [-1,1])for(let j of [-1,1])result.push({type:'house',x:X*256+i*12,z:Z*256+j*10,rot:j===1?PI:0,k:j+1});
  return result
 }
 function roomAt(x,z){
  for(const b of roomsAt(x,z)){
   const [u,v]=local(b,x,z);
   if(abs(u)<3.89&&abs(v)<2.95)return b
  }
 }
 function needs(x,z){
  if(city?.remote(x,z))return [];
  const names=Stream.nearby(x,z);
  if(hypot(x+16,z-42)<27&&!names.includes('farm'))names.push('farm');
  if(roomsAt(x,z).some(b=>hypot(b.x-x,b.z-z)<9.65))names.push('rooms');
  // Trigger from either side of a cell boundary.
  if(around(x,z).sites.some(f=>hypot(f.x-x,f.z-z)<88)&&!names.includes('forest'))names.push('forest');
  return names
 }
 let makeWild=null,portWalls;
 const furniture=new Map();
 function houseContents(type){
  if(!furniture.has(type))furniture.set(type,interiorWalls(type));
  return furniture.get(type)
 }
 // The larger ward reuses the stable IDs of earlier journeys. Extra
 // people are placed on walkable lanes, keeping travel points and the
 // player's initial sight line clear for every world seed.
 const count=sparse?4:environment==='乡村'?48:89;
 const crowdRng=rng(hash(seed,401));
 const occupied=(x,z,spacing)=>folks.some(f=>hypot(x-f.x,z-f.z)<spacing)||
  stops.some(p=>hypot(x-p[0],z-p[1])<1.12)||hypot(x,z-13.5)<3.3||
  abs(x+1.12)<1.28&&z>-17.2&&z< -10.65||hypot(x-.63,z-10.6)<1.26;
 for(let j=0;j<count-30;j++){
  const index=j+31,side=j%2?1:-1;
  let x=0,z=0;
  let found=false;
  for(let a=0;a<90;a++){
   const region=a<20?j%7:2+floor(crowdRng()*4);
   if(region===0){x=(.47+crowdRng()*1.76)*side;z=crowdRng()*44-23}
   else if(region===1){x=side*(6.3+crowdRng()*17);z=crowdRng()*3.85-1.92}
   else if(region===2){x=side*(14.65+crowdRng()*6);z=crowdRng()*39-19.5}
   else if(region===3){x=side*(18+crowdRng()*5);z=(crowdRng()-.5)*53}
   else if(region===4){x=side*(.55+crowdRng()*4.6);z=(crowdRng()>.5?1:-1)*(23+crowdRng()*14)}
   else if(region===5){x=side*(5.7+crowdRng()*17.7);z=(crowdRng()>.5?1:-1)*(3.1+crowdRng()*17.2)}
   else{x=30.3+crowdRng()*4.3;z=side*(3.4+crowdRng()*12)}
   if(!occupied(x,z,a<50?1.34:.88)&&!roomAt(x,z)&&!collides(x,z,0)&&!river(x,z)){
    found=true;break
   }
  }
  if(found)npc(index,x,z,3)
 }
 const recollections=makeRecollections({s,folks});
 const residents=makeResidents({folks,s,recollections,buildings,walls,trees:getCell(0,0).filter(o=>!o.flat&&o.radius===9),
  collides,river,roomAt,canSee,stops,sites});
 const lost=makeLostProperty({folks,s,residents,collides,river,canSee});
 const pursuit=makePursuit({folks,s,residents,collides,river,canSee});
 const traffic=makeTraffic({folks,s,residents,collides,river,stops});
 const poseBuffers=new Map(),faceState=new Map();
 const outfits=s.config.sceneMode!=='town'&&typeof OutfitBudget!=='undefined'&&typeof NPCCostumes!=='undefined'?OutfitBudget.create(NPCCostumes,R):null;
 let firstFrame=true;
 function drawResident(f,t,dist,photo,expression,quality,camera){
  const job=jobs[f.job],portrait=f===photo,traits=f.traits;
  const style=camera.style==='anime'?'anime':'natural',age=traits.age;
  const model=actorAppearanceId(f.modelId,style,age);
  if(!portrait&&photo&&dist<1.1)return null;
  const dx=f.x-camera.x,dz=f.z-camera.z;
  const angle=camera.yaw||0;
  const forward=dx*sin(angle)-dz*cos(angle);
  const side=abs(dx*cos(angle)+dz*sin(angle));
  const ratio=camera.aspect||1.78;
  const projected=forward*ratio/(camera.focal||1.44);
  // Keep the edge of the view warm, and use a cheap articulated shadow
  // caster behind the player. Hysteresis prevents popping at a threshold.
  const facing=dist<3.2||forward> -2&&side<max(0,projected)+3.1;
  // Focused views leave the street behind the subject out of focus.
  // Do not queue a 22k-triangle face for each blurred bystander. Keep
  // silhouettes just outside the view for near shadow continuity.
  const backdrop=!!photo&&!portrait&&camera.showcase;
  if(backdrop&&(forward< -2.6||side>max(0,projected)+4.6&&dist>7))return null;
  const near=portrait||!backdrop&&facing&&dist<(quality<1?4.8:quality>1?9.3:6.7)+(f.lod===0?.9:0);
  const bodyRange=backdrop?(quality<1?6.3:11.6):quality<1?11:quality>1?26:18;
  const medium=!near&&facing&&dist<bodyRange+(f.lod===1?1.8:0);
  if(!photo)f.lod=near?0:medium?1:2;
  const action=f.pose||'idle';
  if(action!==f.currentPose){
   f.previousPose=f.currentPose||'idle';f.currentPose=action;f.changed=t
  }
  // Only actors with a locally installed mesh override the regular rig.
  // The key identifies the current person, not whoever lives here next.
  const slot=outfits?.get(f);
  if(slot?.duplicate)return null;
  if(slot?.mesh){
   const {mesh,costume,wardrobe}=slot;
   const stride=portrait?0:f.walking||['walk','run','hurry'].includes(action)?(action==='run'?1:.76):0;
   const arm=portrait?0:['greet','give','point','wave','help'].includes(action)?.94:action==='talk'?.31:0;
   return {...obj(mesh,f.x,f.z,f.rot,0,costume.height/1.74,2.2),person:true,costume:true,portrait,actorId:f.id,wardrobe,
    visitorPose:[f.stride||0,stride,arm,portrait?0:f.gaze||0],eyeY:costume.height*.928,footTall:1,footBreadth:1}
  }
  let m,joints,affect=0;
  if(portrait){
   if(R.portrait)m=R.portrait(f.modelId,job,era,f.seed,age,style);
   else if(Stream.request('portrait'))m=R.mesh('actor:portrait:'+model+'_rig',
     g=>buildPortrait(g,job,era,f.seed,null,{rig:true,age,style}))
  }
  if(!m){
   const priority=portrait||firstFrame&&f.id==='p0'&&dist<4;
   if(R.crowd)m=R.crowd.request(f.modelId,job,era,f.seed,near?0:medium?1:2,dist,priority,style,age);
   else m=near||medium?
    R.mesh((near?'actor:face:':'actor:body:')+model,g=>buildHuman(g,job,era,f.seed,null,{lod:near?0:1,style,age})):
    R.mesh('actor:far:'+model,g=>buildPerson(g,job,era,f.seed,null,true,style,age));
   if(!portrait){
    if(!poseBuffers.has(f.id))poseBuffers.set(f.id,new Float32Array(256));
    joints=humanPose(job,f.seed,action,t,f.stride,f.gaze||0,
     {previous:f.previousPose,mix:clamp((t-f.changed)/.225,0,1)},poseBuffers.get(f.id),{style,age,era});
    if(camera.speaker===f.id)joints[1]=camera.mouth;
    if(style==='anime'&&(near||medium)){
     const target=residentAffect(f.mood),last=faceState.get(f.id);
     // Preserve continuity across walking LODs, but never let an heir
     // inherit the previous wearer's expression.
     const keep=last&&last.seed===f.seed&&last.t<=t;
     const current=keep?last:{seed:f.seed,t,amount:target};
     current.amount+=(target-current.amount)*(1-Math.exp(-9*(t-current.t)));
     current.t=t;faceState.set(f.id,current);affect=current.amount
    }
   }
  }
  return {...obj(m,f.x,f.z,f.rot,0,1,2),person:true,art:style,portrait,joints,affect,actorId:f.id,expression:portrait?expression:null,
   identity:(f.seed%7919)/7919,maturity:traits.maturity,complexion:traits.complexion,
   ornament:style==='anime'&&(near||medium)?foreheadOrnament(era,job,traits,f.seed):0,
   female:traits.female,footTall:traits.tall,footBreadth:traits.breadth,
   eyeY:renderedEyeHeight(traits,style,job==='child')}
 }
 // The street also advances between renders on slow devices. Keep physics
 // and perception bounded without building meshes for intermediate steps.
 function updateStreet(camera,t,hour,rain,photo=null){
  traffic.tick({camera,t,hour,photo,rain});
  pursuit.tick({camera,t,hour,photo,rain});
  if(photo?.preview)photo.rot=Math.atan2(camera.x-photo.x,camera.z-photo.z);
  else residents.tick({camera,t,hour,photo,rain});
  lost.tick({camera,t,hour,photo,rain});
 }
 function visible(camera,t,hour,photo=null,expression=[0,0,0,0],rain=0,quality=1){
  const {x,z}=camera,required=needs(x,z);
  const outer=city?.remote(x,z);
  for(const key of required)Stream.request(key);
  const room=roomAt(x,z),lights=lamps.filter(p=>hypot(x-p[0],z-p[2])<23);
  const contactActors=[];
  let out=[...(outer?[]:upgrades),obj(mountains,x,z,0,0,1,265)],cx=Math.round(x/256),cz=Math.round(z/256);
  for(let o of items){
   const {type,k}=o.mesh,d=hypot(o.x-x,o.z-z);
   if(d>120+o.radius)continue;
   if(!type){out.push(o);continue}
   const mesh=type==='tree'?str(type,k):R.mesh('lod:town:'+type+k,g=>buildStructure(g,type,era,k+seed));
   out.push({...o,mesh})
  }
  if(!sparse&&hypot(x,z)<46&&Stream.loaded('market')){
   out.push(obj(R.mesh('lod:market',g=>buildMarket(g,era,seed)),0,0,0,0,1,24))
  }
  if(Stream.loaded('rooms')){
   for(const b of roomsAt(x,z)){
    const d=hypot(b.x-x,b.z-z),{k,type,rot}=b;
    if(d>15.5)continue;
    out.push(obj(R.mesh('lod:front:'+type+k,g=>buildStreetDetail(g,type,era,k+seed)),b.x,b.z,rot));
    if(d>10.4)continue;
    out.push(obj(R.mesh('lod:room:'+type+k,g=>buildInterior(g,type,era,k+seed)),b.x,b.z,rot));
    let [dx,dy,dz]=type==='house'?[2.227,1.08,-1.77]:[-2.627,1.46,-1.818];
    lights.push([b.x+dx*cos(rot)+dz*sin(rot),dy,b.z+dz*cos(rot)-dx*sin(rot),1.12,true])
   }
  }
  if(Stream.loaded('harbor')&&hypot(x-42,z)<48){
   if(!['shang','qin','han'].includes(era)){
    out.push({...obj(R.mesh('lod:wheel',g=>buildWheel(g)),47.688,-7.816,0,2.868,1,3.75),wheel:true})
   }
   out.push(obj(R.mesh('lod:harbor',g=>buildHarbor(g,era,seed)),0,0,0,0,1,60));
   lights.push([38,2.67,-4.25,1.55],[41.32,2.222,4.284,1.3])
  }
  if(Stream.loaded('forest'))makeWild??=wildFactory(era);
  for(let [id] of cells){let [a,b]=id.split('/').map(Number);if(abs(a-cx)>1||abs(b-cz)>1)cells.delete(id)}
  for(let j=cx-1;j<=cx+1;j++)for(let k=cz-1;k<=cz+1;k++){
   if(city&&(j||k))continue;
   if(abs(x-j*256)>281||abs(z-k*256)>281)continue;
   if(makeWild)for(const o of getCell(j,k).landmarks.objects){
    if(hypot(o.x-x,o.z-z)>100)continue;
    const {feature,k:num}=o.mesh;
    if(feature===undefined)out.push(o);
    else out.push({...o,mesh:R.mesh('lod:wild:'+feature+'_'+num,g=>makeWild(g,feature,num))})
   }
   for(let o of getCell(j,k))if(o.flat||hypot(o.x-x,o.z-z)<(o.scale>1?111:92))out.push(o)
  }
  for(let i=0;i<out.length;i++){
   const o=out[i],key=o.mesh.key;
   if(key==='field'&&o.x===-16&&[36,49].includes(o.z)&&Stream.loaded('farm')&&hypot(o.x-x,o.z-z)<38){
    const stage=o.z===36?crop(hour).stage:s.day%360<100?'green':s.day%360<237?'ripe':'cut';
    const irrigated=s.irrigation>0||o.z===36&&!!s.relaxLive?.plot&&s.relaxLive.plot.wateredAt!==null;
    const mesh=R.mesh('lod:farm:'+stage+(irrigated?'wet':'dry'),g=>buildFarmDetail(g,era,seed,stage,irrigated));
    out[i]={...o,mesh}
   }
   if(key&&/^tree[0-5]$/.test(key)&&hypot(o.x-x,o.z-z)<26){
    const k=Number(key[4]);
    out[i]={...o,mesh:R.mesh('lod:foliage:'+k,g=>buildFoliage(g,era,k,seed))}
   }
  }
  if(!camera.serverOnly)updateStreet(camera,t,hour,rain,photo);
  const pouch=lost.status();
  if(!camera.serverOnly&&pouch.phase==='lost'&&hypot(x-pouch.x,z-pouch.z)<30){
   out.push(obj(R.mesh('lod:pouch',g=>buildPouch(g)),pouch.x,pouch.z,-.24,.012,1,.59))
  }
  // Detached props share five canopy patterns or thirteen lamp tints.
  // Their grips follow the actor. The canopy and the lamp hang vertically.
  const dark=hour<5.85||hour>=18.75,canopies=[];
  const propsReady=(dark||rain)&&Stream.loaded('props');
  function addResident(actor,f,d){
   if(!actor)return;
   out.push(actor);
   if(!f.preview&&!f.archive)contactActors.push(f);
   if(actor.art!=='anime'||!actor.portrait&&(d>(quality<1?3.5:quality>1?8:5.6)||!actor.mesh.key.startsWith('actor:face:')))return;
   // The pieces sit on the actual torso. The walking and conversation
   // meshes have different necklines, including during the first worker job.
   const portrait=actor.mesh.key.startsWith('actor:portrait:'),age=f.traits.age;
   const key='lod:attire:'+f.modelId+':'+age+(portrait?'p':'w');
   const mesh=R.mesh(key,g=>buildAttire(g,jobs[f.job],era,f.seed,{portrait,age}));
   out.push({...actor,mesh,portrait:false,attire:true,poseWithSpeaker:actor.portrait,expression:null})
  }
  if(!camera.serverOnly)R.crowd?.begin();
  const visitors=city?city.render(camera,t,hour,lights,out,quality,str):[];
  if(!camera.serverOnly)outfits?.begin(s.config,camera,quality,photo,folks,visitors);
  if(city){
   if(!camera.serverOnly)for(const f of visitors){
    const d=hypot(f.x-x,f.z-z);
    addResident(drawResident(f,t,d,photo,expression,quality,camera),f,d)
   }
   if(poseBuffers.size>225){
    const current=new Set(visitors.map(a=>a.id));
    for(const id of poseBuffers.keys())if(id.startsWith('n')&&!current.has(id)){poseBuffers.delete(id);faceState.delete(id)}
   }
  }
  if(!camera.serverOnly&&photo?.preview){
   const d=hypot(x-photo.x,z-photo.z);
   addResident(drawResident(photo,t,d,photo,expression,quality,camera),photo,d)
  }
  if(!camera.serverOnly)for(const f of folks){
   if(photo?.preview&&f.id===photo.id)continue;
   const dist=hypot(f.x-x,f.z-z);
   if(dist>(camera.showcase?40:quality<1?38:62))continue;
   if(camera.showcase&&photo&&f!==photo&&dist<hypot(x-photo.x,z-photo.z)+.48)continue;
   const actor=drawResident(f,t,dist,photo,expression,quality,camera);
   addResident(actor,f,dist);
   if(propsReady&&actor?.joints&&!photo&&dist<24&&
     !f.pursuit&&!f.social&&!roomAt(f.x,f.z)&&
     (f.lod!==2||dist<5)){
    const job=jobs[f.job],kind=dark&&(f.job===3||!rain)?'lantern':'umbrella';
    const eligible=kind==='lantern'?f.job===3||f.seed%3===0:f.seed%5!==0;
    if(eligible&&residentPropAllowed(kind,job,f.pose)&&!residents.describe(f).alert&&
      !(abs(f.x)<8.1&&abs(abs(f.z)-27)<3.12)){
     const m=actor.joints,umbrella=kind==='umbrella';
     const clear=(!umbrella||!collides(f.x-.51,f.z,1.96)&&!collides(f.x+.51,f.z,1.96)&&
      !collides(f.x,f.z-.51,1.96)&&!collides(f.x,f.z+.51,1.96)&&
      !canopies.some(v=>hypot(v.x-f.x,v.z-f.z)<1.63)&&dist>1.08);
     if(clear){
      residentPropPose(m,kind,job,t,f.stride);
      const p=residentPropTransform(f,m,kind,job);
      const id='lod:held:'+kind+':'+(f.seed%(umbrella?5:13))+(f.job===3?'g':'');
      out.push({...p,mesh:R.mesh(id,g=>buildResidentProp(g,kind,job,era,f.seed)),
       person:true,radius:umbrella?1.8:1.13});
      if(umbrella)canopies.push(f);
      else if(p.light&&dist<10)lights.push(p.light)
     }
    }
   }
   if(actor&&!actor.costume&&f.pursuit==='runner'&&!photo){
    out.push({...actor,art:null,mesh:R.mesh('lod:parcel:'+f.modelId,g=>buildParcel(g,jobs[f.job],era,f.seed))})
   }
  }
  if(!camera.serverOnly)R.crowd?.end();firstFrame=false;
  if(!camera.serverOnly)for(const m of traffic.vehicles){
   const d=hypot(x-m.x,z-m.z);
   if(d>(quality<1?53:74))continue;
   const {horse,cart,driver}=m;
   const k='lod:cart:', vehicle=(name,build,at,r=2.5)=>
    ({...obj(R.mesh(k+name,build),at.x,at.z,at.rot,at.y,1,r),person:true,fur:at===horse,timber:at!==horse&&at!==driver});
   const step=m.stopped?-1:Math.round(16*m.phase/TAU)%16;
   out.push(vehicle('horse'+step,g=>buildDraftHorse(g,era,step<0?null:step*TAU/16),horse),
    vehicle('body'+m.cargo,g=>buildCart(g,era,m.cargo),cart,3),
    vehicle('driver'+m.cargo,g=>buildDriver(g,era,hash(seed,m.cargo.length*7+m.cargo.charCodeAt(0))),driver,1.7));
   for(let side of [-1,1]){
    const axle={x:m.x+cos(m.rot)*.73*side,z:m.z-sin(m.rot)*.73*side,y:.48,rot:m.rot};
    out.push({...vehicle('wheel',g=>buildCartWheel(g,era),axle,.65),angle:m.wheel})
   }
  }
  if(!camera.serverOnly)for(let [kind,px,pz] of animals){
   if(hypot(x-px,z-pz)>54)continue;
   let a=t*.48+pz,moving=kind!=='horse',frame=moving?floor(t*8)%8:-1;
   out.push(obj(R.mesh(kind+frame,g=>buildAnimal(g,kind,seed,frame<0?null:frame*PI/4)),px+(moving?sin(a)*(kind==='dog'?.31:.84):0),pz,moving?(cos(a)>0?PI/2:-PI/2):2.7,0,1,3))
  }
  out.contactActors=contactActors;
  out.lights=lights.sort((a,b)=>hypot(x-a[0],z-a[2])-hypot(x-b[0],z-b[2])).slice(0,6);
  out.inside=!!room;out.speaker=photo?.id;
  out.sheltered=!!room||!sparse&&environment!=='乡村'&&abs(x)<8.1&&abs(abs(z)-27)<3.1||
   around(x,z).sites.some(f=>f.name==='山道驿亭'&&abs(f.x-x)<3.16&&abs(f.z-z)<3.1);
  out.wood=out.inside||x>35.4&&x<49.7&&abs(z)<3.42||Stream.loaded('harbor')&&harborDeck(x,z);
  out.zone=outer?(city.lake(x,z)?'river':'market'):out.inside?'home':abs(x-42.5)<13?'river':abs(x+16)<14&&abs(z-42)<16?'field':
   !sparse&&abs(x)<34&&abs(z)<31?'market':'woods';
  return out
 }
 // Four-metre bins are a broad phase only. Exact edge, doorway and height
 // comparisons below stay in metres. A bin table covers just one 256 m
 // valley, so a stride of 128 keeps its local rows distinct, also at x<0.
 function collisionGrid(objects,radius){
  const bins=new Map(),empty=[];
  for(const o of objects){
   const w=radius??o.w+.27,d=radius??o.d+.27;
   const x0=floor((o.x-w-1e-7)/4),x1=floor((o.x+w+1e-7)/4);
   const z0=floor((o.z-d-1e-7)/4),z1=floor((o.z+d+1e-7)/4);
   for(let i=x0;i<=x1;i++)for(let j=z0;j<=z1;j++){
    const id=i*128+j;
    let bucket=bins.get(id);
    if(!bucket){bucket=[];bins.set(id,bucket)}
    bucket.push(o)
   }
  }
  return (x,z)=>bins.get(floor(x/4)*128+floor(z/4))||empty
 }
 function collides(x,z,y,from){
  if(city?.remote(x,z))return city.collides(x,z,y,from);
  // Spawn validation calls this before world() has returned. Keep the lazy
  // cache local to this world's function, and never pin evicted valleys.
  const index=collides.index??={houses:collisionGrid(buildings,6),walls:collisionGrid(walls),cells:new WeakMap()};
  const X=Math.round(x/256),Z=Math.round(z/256),a=x-256*X,b=z-256*Z;
  for(const house of (!X&&!Z?index.houses(x,z):roomsAt(x,z))){
   if(hypot(house.x-x,house.z-z)>6)continue;
   const [u,v]=local(house,x,z);
   if(!Stream.loaded('rooms')){
    if(abs(u)<3.88&&abs(v)<2.99)return true
   }else for(const w of houseContents(house.type))if(abs(u-w.x)<w.w+.27&&abs(v-w.z)<w.d+.27&&y<w.h)return true
  }
  if(Stream.loaded('harbor')&&hypot(x-42,z)<47){
   index.port??=collisionGrid(portWalls??=harborWalls());
   for(const w of index.port(x,z))if(abs(x-w.x)<w.w+.27&&abs(z-w.z)<w.d+.27&&y<w.h)return true
  }
  if(abs(x-39)<1.83&&abs(abs(z)-11)<4.24&&y<1.96){
   const dz=abs(abs(z)-11),width=1.48-max(0,dz-2.28)*.664;
   if(abs(x-39)<width+.23)return true
  }
  if(a>35.5&&a<49.5&&abs(abs(b)-3.3)<.34&&y<1.3)return true;
  const cell=getCell(X,Z);
  let localIndex=index.cells.get(cell);
  if(!localIndex){
   localIndex={walls:collisionGrid(cell.landmarks.walls),trees:collisionGrid(cell.filter(o=>!o.flat&&o.radius===9),.5)};
   index.cells.set(cell,localIndex)
  }
  for(const wall of localIndex.walls(x,z))if(abs(x-wall.x)<wall.w+.27&&abs(z-wall.z)<wall.d+.27&&y<wall.h)return true;
  // Planted trees change size with the calendar, so test the short live
  // upgrade list directly rather than retaining a stale radius in a bin.
  if(upgrades.some(o=>o.radius===9&&o.z===31&&hypot(o.x-x,o.z-z)<.33*o.scale+.2))return true;
  if(abs(x)>128||abs(z)>128){
    let u=abs(a)-12,v=abs(b)-10;
    if(abs(u)<4.28&&abs(v)<3.3&&(abs(u)>3.58||v>2.63||v< -2.63&&abs(u)>.83))return true
  }else for(const wall of index.walls(x,z))if(abs(x-wall.x)<wall.w+.27&&abs(z-wall.z)<wall.d+.27&&y<wall.h)return true;
  for(const o of localIndex.trees(x,z))if(hypot(x-o.x,z-o.z)<.5)return true;
  return false
 }
 // Ground support for jumpable objects. High obstacles stay solid even
 // when the player stands on a raised support.
 function floorAt(x,z,ceiling=1.28){
  if(city?.remote(x,z))return 0;
  let support=0;
  const scan=(w,u,v)=>{
   if(w.h<=ceiling&&w.h>support&&abs(u-w.x)<w.w+.27&&abs(v-w.z)<w.d+.27)support=w.h
  };
  if(abs(x)<=128&&abs(z)<=128)for(const w of walls)scan(w,x,z);
  for(const w of around(x,z).walls)scan(w,x,z);
  if(Stream.loaded('harbor')&&hypot(x-42,z)<47)for(const w of (portWalls??=harborWalls()))scan(w,x,z);
  if(Stream.loaded('rooms'))for(const b of roomsAt(x,z)){
   if(hypot(b.x-x,b.z-z)>6)continue;
   const [u,v]=local(b,x,z);
   for(const w of houseContents(b.type))scan(w,u,v)
  }
  return support
 }
 // Segment versus a rectangular wall. Ignore the target's own footprint
 // for sites such as a well whose interaction point is inside its stone rim.
 function canSee(a,b){
  if(city?.remote(a.x,a.z)){
   const n=Math.ceil(hypot(a.x-b.x,a.z-b.z)/.24);
   for(let step=1;step<n;step++){
    const t=step/n;
    if(city.collides(a.x+(b.x-a.x)*t,a.z+(b.z-a.z)*t,1.41))return false
   }
   return true
  }
  const src=roomAt(a.x,a.z),dest=roomAt(b.x,b.z);
  if(src?.x!==dest?.x||src?.z!==dest?.z)return false;
  const dx=b.x-a.x,dz=b.z-a.z;
  const crosses=(w)=>{
   if(w.h<1.22||abs(a.x-w.x)>w.w+abs(dx)||abs(a.z-w.z)>w.d+abs(dz))return false;
   if(!b.kind&&abs(b.x-w.x)<=w.w+.02&&abs(b.z-w.z)<=w.d+.02)return false;
   let lo=0,hi=1;
   for(const [start,step,c,r] of [[a.x,dx,w.x,w.w],[a.z,dz,w.z,w.d]]){
    if(abs(step)<1e-7){if(abs(start-c)>r)return false;continue}
    const t=(c-r-start)/step,u=(c+r-start)/step;
    lo=max(lo,min(t,u));hi=min(hi,max(t,u));if(lo>hi)return false
   }
   return hi>.005&&lo<.995
  };
  if(walls.some(crosses)||around(a.x,a.z).walls.some(crosses))return false;
  if(Stream.loaded('harbor')&&hypot(a.x-42,a.z)<46&&(portWalls??=harborWalls()).some(crosses))return false;
  return true
 }
 // The collision boxes already include the capsule radius. Sample the
 // remaining reach from the centre of each wrist to keep hands in the room.
 function armFold(camera){
  const {x,z,yaw,feet}=camera,c=cos(yaw),d=sin(yaw);
  let amount=0;
  for(const side of [-.178,.178])for(const reach of [.37,.25,.13,.015]){
   const u=x+side*c+reach*d,v=z+side*d-reach*c;
   if(collides(u,v,feet+1.08)||folks.some(f=>hypot(f.x-u,f.z-v)<.29)){
    amount=max(amount,min(.305,.405-reach))
   }
  }
  return amount
 }
 function river(x,z){if(city?.remote(x,z))return city.lake(x,z);if(Stream.loaded('harbor')&&harborDeck(x,z))return false;x-=256*Math.round(x/256);z-=256*Math.round(z/256);return x>36&&x<49&&abs(z)>3.4}
 return {items,city,folks,residents,recollections,lost,traffic,pursuit,sites,cell:getCell,around,stops,walls,visible,updateStreet,collides,river,update,needs,roomAt,canSee,floorAt,armFold,crop}
}
