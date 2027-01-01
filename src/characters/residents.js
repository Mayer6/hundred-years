'use strict';
// Residents are part of the physical scene, not an alternate economic ledger.
// Speech, perceptions, paths and gestures never consume the history RNG. Work,
// trade, healing etc. offered to a player are regular replayable Sim actions.
// 0.5 metre navigation grid, stamped from actual world colliders. Only built
// when the player is near this ward. Search scratch arrays are shared by all
// residents, with generation stamps instead of a full reset for each route.
function residentNavigation({walls,trees,buildings,s,river,collides},stats){
  const W=281,H=281,N=W*H,C=140;
  const blocked=new Uint8Array(N),occupied=new Int16Array(N),seen=new Uint32Array(N),
    closed=new Uint32Array(N),prev=new Int32Array(N),cost=new Float32Array(N),
    heap=new Int32Array(N+1),priority=new Float32Array(N),slot=new Uint32Array(N);
  const key=(x,z)=>(Math.round(z*2)+C)*W+Math.round(x*2)+C;
  const xOf=k=>(k%W-C)*.5,zOf=k=>(Math.floor(k/W)-C)*.5;
  const bounds=(x,z)=>Math.abs(x)<69&&Math.abs(z)<69;
  const steps=[1,-1,W,-W,1+W,-1+W,1-W,-1-W];
  let version='',serial=0,heapSize=0;
  function box(x,z,w,d){
    const x1=Math.max(0,Math.ceil(C+2*(x-w))),x2=Math.min(W-1,Math.floor(C+2*(x+w)));
    const z1=Math.max(0,Math.ceil(C+2*(z-d))),z2=Math.min(H-1,Math.floor(C+2*(z+d)));
    if(x2<x1)return;
    for(let j=z1;j<=z2;j++)blocked.fill(1,j*W+x1,j*W+x2+1)
  }
  function rebuild(){
    const rooms=typeof interiorWalls==='function'&&(typeof Stream==='undefined'||Stream.loaded('rooms'));
    const harbor=typeof harborWalls==='function'&&(typeof Stream==='undefined'||Stream.loaded('harbor'));
    const planted=Math.min(18,s.counts?.plant||0);
    const next=+rooms+' '+(+harbor)+' '+planted;
    if(next===version)return false;
    version=next;blocked.fill(0);stats.grids++;
    const solid=w=>box(w.x,w.z,w.w+.32,w.d+.32);
    for(const w of walls)solid(w);
    for(const o of trees)box(o.x,o.z,.57,.57);
    for(let n=0;n<planted;n++)box(-5-n*2.8,31,.55,.55);
    // The east road crosses on the bridge only; mooring fingers are not
    // through-routes. A small margin keeps bodies off the railing.
    for(const sign of [-1,1]){
      box(42.5,sign*36.4,6.67,33.67);
      box(39,sign*11,1.77,4.25)
    }
    if(harbor)for(const w of harborWalls())solid(w);
    for(const b of buildings){
      const c=Math.cos(b.rot),d=Math.sin(b.rot),side=Math.abs(d)>.5;
      if(!rooms){box(b.x,b.z,side?3:3.91,side?3.91:3);continue}
      for(const w of interiorWalls(b.type)){
        box(b.x+w.x*c+w.z*d,b.z+w.z*c-w.x*d,(side?w.d:w.w)+.32,(side?w.w:w.d)+.32)
      }
    }
    for(let i=0;i<2;i++){
      blocked.fill(1,i*W,(i+1)*W);blocked.fill(1,N-(i+1)*W,N-i*W);
      for(let j=0;j<H;j++)blocked[j*W+i]=blocked[j*W+W-1-i]=1
    }
    return true
  }
  const free=(x,z)=>bounds(x,z)&&!blocked[key(x,z)];
  const legal=(x,z)=>bounds(x,z)&&!river(x,z)&&!collides(x,z,0);
  // Find a walkable cell with a free berth. Reserve destinations separately
  // from agent positions so two customers need not stand on the same spot.
  function nearest(x,z,radius=10,reserve=false,avoid=null){
    const k=key(x,z);
    let best=-1,bestCost=Infinity;
    for(let r=0;r<=radius;r++){
      for(let a=-r;a<=r;a++)for(let b=-r;b<=r;b++){
        if(Math.abs(a)!==r&&Math.abs(b)!==r)continue;
        const i=k+a+b*W;
        if(i<0||i>=N||blocked[i]||avoid&&avoid.has(i))continue;
        const px=xOf(i),pz=zOf(i);
        if(!bounds(px,pz)||Math.abs(px-x)>radius*.5+.3)continue;
        let v=(px-x)**2+(pz-z)**2;
        if(reserve)v+=64*occupied[i]+7*(occupied[i-1]+occupied[i+1]+occupied[i-W]+occupied[i+W]);
        if(v<bestCost){best=i;bestCost=v}
      }
      if(best>=0&&bestCost<(r*.5+.22)**2)break
    }
    return best
  }
  function berth(x,z,avoid){
    const i=nearest(x,z,10,true,avoid);
    if(i<0)return null;
    occupied[i]++;return {x:xOf(i),z:zOf(i),i}
  }
  function release(g){if(g&&g.i!==undefined&&occupied[g.i]>0)occupied[g.i]--}
  function clearLine(x,z,X,Z){
    const n=Math.max(1,Math.ceil(Math.hypot(X-x,Z-z)*4));
    for(let i=1;i<=n;i++)if(!free(x+(X-x)*i/n,z+(Z-z)*i/n))return false;
    return true
  }
  function push(id,score){
    let p=slot[id]||++heapSize;
    priority[id]=score;
    while(p>1&&priority[heap[p>>1]]>score){
      heap[p]=heap[p>>1];slot[heap[p]]=p;p>>=1
    }
    heap[p]=id;slot[id]=p
  }
  function pop(){
    const id=heap[1],last=heap[heapSize--];slot[id]=0;
    if(heapSize){
      let p=1;
      while(p*2<=heapSize){
        let child=p*2;
        if(child<heapSize&&priority[heap[child+1]]<priority[heap[child]])child++;
        if(priority[last]<=priority[heap[child]])break;
        heap[p]=heap[child];slot[heap[p]]=p;p=child
      }
      heap[p]=last;slot[last]=p
    }
    return id
  }
  function path(f,goal,avoid){
    const first=nearest(f.x,f.z,6),last=goal.i??nearest(goal.x,goal.z,8);
    if(first<0||last<0)return null;
    if(!avoid&&clearLine(f.x,f.z,goal.x,goal.z))return [goal];
    stats.searches++;
    while(heapSize)slot[heap[heapSize--]]=0;
    serial++;seen[first]=serial;cost[first]=0;prev[first]=-1;
    push(first,0);
    let attempts=0;
    const tx=last%W,tz=Math.floor(last/W);
    while(heapSize&&attempts++<5200){
      const u=pop();
      if(u===last){
        stats.expanded+=attempts;
        const ids=[];let k=last;
        while(k!==first){ids.push(k);k=prev[k]}
        const out=[];let x=f.x,z=f.z;
        // String-pulling only across open space, never through a corner.
        for(let i=ids.length-1;i>=0;){
          let j=i;
          while(j>0&&i-j<14&&clearLine(x,z,xOf(ids[j-1]),zOf(ids[j-1])))j--;
          x=xOf(ids[j]);z=zOf(ids[j]);out.push({x,z});i=j-1
        }
        return out.length?out:[goal]
      }
      closed[u]=serial;
      for(let j=0;j<8;j++){
        const v=u+steps[j];
        if(blocked[v]||closed[v]===serial)continue;
        if(j>=4&&(blocked[u+(j%2?-1:1)]||blocked[u+(j<6?W:-W)]))continue;
        const d=cost[u]+(j<4?1:1.4142)+(avoid&&avoid.has(v)?12:0);
        if(seen[v]===serial&&d>=cost[v]-.0001)continue;
        seen[v]=serial;cost[v]=d;prev[v]=u;
        const dx=Math.abs(v%W-tx),dz=Math.abs(Math.floor(v/W)-tz);
        push(v,d+1.09*(Math.max(dx,dz)+.4142*Math.min(dx,dz)))
      }
    }
    stats.expanded+=attempts;stats.failed++;return null
  }
  return {rebuild,free,legal,key,berth,release,path,clearLine,bounds}
}

function makeResidents({folks,s,recollections,buildings=[],walls=[],trees=[],collides,river,roomAt,canSee,stops=[]}){
  const {min,max,abs,sin,cos,PI,atan2,hypot,round,floor}=Math;
  const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),tau=2*PI;
  const angle=v=>atan2(sin(v),cos(v)),wrap=h=>(h%24+24)%24;
  const dist=(a,b)=>hypot(a.x-b.x,a.z-b.z),face=(a,b)=>atan2(b.x-a.x,b.z-a.z);
  const info={grids:0,searches:0,expanded:0,failed:0,arrivals:0,steps:0,reroutes:0,evaded:0,yields:0,
    trades:0,greetings:0,companions:0,pairCompleted:0,pairInterrupted:0,pairLines:0,
    investigations:0,questions:0,searchesEnded:0,explanations:0,
    guidesStarted:0,guidesArrived:0,guideWaits:0,guideYields:0,guideStops:0,
    streetPredictions:0,roadHolds:0,shelterPlans:0,guideMatches:0,
    witnesses:0,relays:0,dispatched:0,resolved:0,contacts:0,remoteTicks:0,repairs:0,dayJumps:0};
  const nav=residentNavigation({buildings,walls,trees,s,collides,river},info);
  const homeList=buildings.filter(b=>b.type==='house'&&!(abs(b.x)===29&&b.z===25));
  const shops=buildings.filter(b=>b.type==='shop'),sparse=s.config.environment==='山林';
  const people=new Map(),all=[],inbox=[],shelterUse=new Map(),pairs=new Set();
  const at=(x,z,name)=>({x,z,name});
  const stop=(n,x,z,name)=>stops[n]?at(...stops[n]):at(x,z,name);
  const place=(b,u,v,name)=>at(b.x+u*cos(b.rot)+v*sin(b.rot),b.z+v*cos(b.rot)-u*sin(b.rot),name);
  const defaults=[['招呼客人','开市摆货','核对秤量'],['照看禾苗','整理田埂','挑选谷种'],['授课','访友问学','整理书卷'],
    ['巡查坊门','巡街','守望街口'],['整理经线','织布','收拾梭子'],['分拣草药','上门问诊','照看病人'],
    ['追逐嬉戏','听先生讲书','看摊前杂耍'],['系船理缆','搬运货物','等候渡客'],['访寻旧友','赶路','沿河散步']];
  function add(f,i){
    const id=Number(f.id.slice(1))||0,k=f.seed>>>0;
    const q=rng(hash(k,1523+i)),u=q(),v=q(),w=q();
    const a={f,i,id,k,u,v,w,origin:at(f.homeX??f.x,f.homeZ??f.z,'常去的地方'),
      home:homeList.length?homeList[(i*7+3)%homeList.length]:null,
      pace:.92+.44*u+(f.job===6?.19:0),start:(v-.5)*1.08,
      memory:0,stamp:-1,opinion:0,gift:-1,following:false,alert:0,
      seen:false,heard:false,hello:0,hold:0,faceUntil:0,evade:0,
      pair:null,pairAfter:.8+1.38*u,lastPartner:-1,pairGoal:null,
      poseUntil:0,speech:0,panic:0,report:0,invite:0,heardAt:-99,
      homeSlot:floor(i/max(1,homeList.length)),
      planned:'',goal:null,path:null,nextPlan:0,nextThink:0,blocked:0,dwell:0,cycle:0,
      progressAt:0,progressX:f.x,progressZ:f.z,avoid:null,aid:0,asked:null,askedUntil:0,arrived:false,validated:false,
      lastBump:-10,lastGreeting:-80,lastReport:0,waitUntil:0,unreachable:0};
    f.walking=false;f.stride=0;f.gaze=0;f.rot=f.x>0?-PI/2:PI/2;
    f.tall=f.traits?.tall??(typeof portraitTraits==='function'&&typeof jobs!=='undefined'?portraitTraits(jobs[f.job],f.seed,s.config.era).tall:1);
    f.partnerId=f.social=f.exchange=f.pursuit='';
    f.pose='idle';f.intent='work';f.activity=defaults[f.job][0];f.line='';f.mood='平静';
    a.model=StreetModel.create();a.scanAt=0;a.roadPause=0;
    people.set(f.id,a);all[i]=a;return a
  }
  folks.forEach(add);
  // Allocate household berths near the day's main occupation. A trip across
  // the whole map every two in-game hours would never end at normal speed.
  const beds=new Map();
  for(const a of all){
    const workplace=work(a,0);
    let best=null,score=Infinity;
    for(const b of homeList){
      const used=beds.get(b)||0;
      const weight=dist(workplace,b)+used*3.7+max(0,used-2)*8+max(0,used-3)*60;
      if(weight<score){score=weight;best=b}
    }
    if(best){a.home=best;a.homeSlot=beds.get(best)||0;beds.set(best,a.homeSlot+1)}
  }
  let camera={x:0,z:13.5,vx:0,vz:0},time=0,previous=null,clock=null,hour=9,rain=false,
    incident=null,serial=0,quietUntil=0,away=false,active=false,turn=0,searchBudget=0,nextSense=0,nextJump=0,nextPair=1.25,nextConversation=3,pairRound=0;
  // A guided walk is real-time only. Nothing here is serialized into the
  // economic log, social notebook, resident rows or the current save packet.
  let guideState=null,guideEnd='',guideEndAt=0;
  const guiding=a=>!!guideState&&guideState.a===a;
  const find=f=>people.get(typeof f==='string'?f:f?.id);
  const nearTown=p=>abs(p.x)<134&&abs(p.z)<134;
  const validPos=p=>p&&Number.isFinite(p.x)&&Number.isFinite(p.z);
  const language=()=>s.abilities.includes('通言')||s.skill>=12;
  // Legacy histories use the stable household number. New encounters
  // have a generation suffix so an heir builds independent friendships.
  const joined=f=>f.generation>0&&Number.isSafeInteger(f.joinedDay)?Math.max(0,f.joinedDay):0;
  const unknown=()=>({trust:0,visits:0,lastDay:null});
  function relation(a){
    if(!a)return unknown();
    const r=Sim.relation(s,a.f.relationId||a.f.id);
    if(a.f.generation>0&&joined(a.f)>(r.lastDay??-1)){
      const legacy=Sim.relation(s,a.f.id);
      return legacy.lastDay!==null&&legacy.lastDay>=joined(a.f)?legacy:unknown()
    }
    return r
  }
  const feeling=a=>Math.round(clamp(relation(a).trust+a.opinion*max(0,1-max(0,s.day-a.stamp)/120),-100,100));
  function remember(a,code,delta=0){
    a.opinion=clamp(round(a.opinion*max(0,1-max(0,s.day-a.stamp)/120))+delta,-80,65);
    a.memory=code;a.stamp=s.day;recollections?.record(a.f,code,delta)
  }
  const queue=(a,type,text,priority=1)=>{
    if(dist(a.f,camera)>(priority>=3?20:9))return;
    const event={id:a.f.id,name:a.f.name,type,text,expires:time+4.5,priority};
    if(inbox.some(v=>v.id===event.id&&v.type===type))return;
    if(inbox.length<4||priority>inbox.at(-1).priority){
      inbox.push(event);inbox.sort((x,y)=>y.priority-x.priority);inbox.length=min(4,inbox.length)
    }
  };
  function poll(){
    while(inbox.length&&inbox[0].expires<time)inbox.shift();
    if(away||!inbox.length||time<quietUntil)return null;
    const {id,name,type,text}=inbox.shift();quietUntil=time+2.35;
    return {id,name,type,text}
  }
  let reacting='';
  function speak(a,type,text,pose='talk',seconds=3.1,priority=1){
    const f=a.f;
    f.line=text;a.speech=time+seconds+.65;a.lineDay=s.day;
    if(pose){a.gesture=pose;a.poseUntil=time+seconds;f.pose=pose}
    if(priority)queue(a,type,text,priority);
    // Only record a concrete resident response. Range and visibility
    // errors return plain UI hints and never enter this branch.
    if(reacting&&(type===reacting||reacting==='explain'&&type==='guard'&&pose==='bow'||
       reacting==='follow'&&type==='farewell')&&typeof Research!=='undefined'&&Research.active){
      const sky=typeof localWeather==='function'?localWeather(s,hour):rain?'rain':'sun';
      const reaction=reacting==='follow'?(type==='farewell'?2:pose==='talk'?0:5):
       reacting==='bump'?(f.job===3?8:7):undefined;
      Research.npc(s,f,reacting,sky,hour,reaction);reacting=''
    }
    return text
  }
  function hold(a,duration,focus=camera){
    a.hold=time+duration;a.holdDay=s.day;a.look={x:focus.x,z:focus.z};a.faceUntil=a.hold;
    a.f.walking=false;a.f.rot=face(a.f,focus);a.f.gaze=0
  }
  function status(a){
    const f=a.f,bond=feeling(a);
    f.mood=a.alert&&f.job===3?'警戒':a.panic>time?'惊慌':a.evade>time?'受惊':
      a.memory===5&&a.stamp===s.day?'恼火':bond< -6?'戒备':bond>=25?'亲厚':bond>=7?'亲切':a.following?'愉快':'平静'
  }
  function offer(a){
    if(!a||guiding(a)||a.pursuitTask||a.alert||a.panic>time||s.dead||s.day>=Sim.END||feeling(a)<-5)return null;
    const friendly=feeling(a)>=12||s.day-a.stamp<=9&&(a.memory===16||a.memory===4);
    const needy=s.food<=2||s.health<48;
    if(!friendly&&!needy&&(a.aid<=time||s.day-(a.aidDay??s.day)>1))return null;
    const ids=s.health<48?['rest','learn']:s.food<3?['work','explore','rest']:
      [['trade','work'],['farm','work'],['learn','teach'],['learn','organize'],['work','learn'],
       ['rest','learn'],['explore','learn'],['work','learn'],['explore','rest']][a.f.job];
    const id=ids.find(k=>!Sim.cost(s,k,a.f.id));
    if(!id)return null;
    const label={trade:'替你找收粮的熟客',work:'介绍一份有饭吃的活',farm:'带你下田挑种',
      learn:'教你当地方言',teach:'邀你给学徒讲一课',organize:'请你帮忙轮值',
      rest:'借你一处清静地方休养',explore:'带你寻找野果'}[id];
    return {id,label}
  }
  function describe(f){
    const a=find(f);
    if(!a)return null;
    const m=a.f,g=guiding(a)?guideState.destination:a.askedUntil>time?a.asked:a.goal;
    const memory=a.memory?residentMemories[a.memory]:relation(a).visits?'上回见过你':'初次相识';
    return {activity:m.activity,mood:m.mood,line:m.line,memory,attitude:feeling(a),
      partner:people.get(m.partnerId)?.f.name||'',social:m.social,exchange:m.exchange,
      offer:offer(a),alert:a.alert,following:a.following,guiding:guiding(a),thought:reason(a),
      destination:g?at(g.x,g.z,g.name):null}
  }
  // Gates, bedroom doorways and shop fronts are individual goals. A home can
  // be shared by several occupants with distinct berths inside the same room.
  function home(a,name='住处'){
    if(!a.home)return at(a.origin.x,a.origin.z,name);
    const inside=typeof interiorWalls==='function'&&(typeof Stream==='undefined'||Stream.loaded('rooms'));
    const u=[-.58,.62,.26,-.42,.85,-.91][a.homeSlot%6];
    return place(a.home,u,inside?[-.94,-.38,.87,.06,1.16,-.33][a.homeSlot%6]:3.84,name)
  }
  function work(a,slot){
    const f=a.f,j=f.job,side=a.i%2?1:-1,n=(a.id+slot)%3;
    if(sparse&&j===4)return home(a,'山居');
    const market=()=>at(side*(2.01+((a.id+slot)%2)*.32),(n-1)*9+(a.v-.5)*2.8,'市集');
    if(j===0)return market();
    if(j===1)return at(-20+a.v*10,32+((a.id+slot)%4)*5.4,'田垄');
    if(j===2)return at(4.8+a.u*6.4,-35.6-2.4*a.v,'讲堂前');
    if(j===3)return [at(1.9,-24,'北门'),at(-1.8,24,'南门'),at(16,1.9,'东街'),at(-16,-1.5,'西街')][(a.id+slot)%4];
    if(j===4&&shops.length){
      const b=a.id===0?shops.find(b=>b.x<0&&b.z===7)||shops[0]:shops[(a.i+slot)%shops.length];
      return place(b,0,typeof Stream!=='undefined'&&Stream.loaded('rooms')?.38:3.75,'织坊')
    }
    if(j===5)return at(side*(15+a.v*5),-12+11*n,'药铺门前');
    if(j===6)return n===1?at(-2.4,18.6+a.v*2,'井边空地'):at(side*(1.05+a.u),-12+10*n,'长街');
    if(j===7)return at(33.5+a.v*1.15,1.7+((a.id+slot)%3)*2.2,'渡口');
    return [at(53,-2,'东郊'),at(-34,0,'西林'),at(1,-32,'北道')][n]
  }
  const task=(key,activity,goal,pose='idle',options={})=>({key,activity,goal,pose,...options});
  let bulletin=null,bulletinDay=-1,bulletinCount=-1;
  function wardNotice(){
    if(!s.chronicle)return null;
    if(bulletinDay!==s.day||bulletinCount!==s.chronicle.branches.length){
      bulletinDay=s.day;bulletinCount=s.chronicle.branches.length;bulletin=Chronicle.street(s)
    }
    return bulletin
  }
  function routine(a){
    const f=a.f,j=f.job,delta=a.start,local=wrap(hour-delta),day=s.day;
    const early=j===1||j===7||j===8,night=local<(early?4.65:5.68)||local>=(j===6?19.75:21.18);
    const watch=j===3&&(a.id===26||(a.id+day)%3===1);
    const anchor=(a.id<=6||a.id>=26&&a.id<=30);
    const morning=hour>=(a.id===0?7.8:8.25)&&hour<(a.id===0?11.65:10.05+delta*.5);
    if(watch&&night)return task('watch','巡夜',work(a,a.cycle), 'guard',{patrol:true});
    if(night||watch&&local>10.8&&local<15.2)return task('home','回家歇息',home(a),'rest');
    if(rain&&j!==3&&a.wetAt<=time){
      if(!a.cover){
        // Familiar eaves are landmarks, not a live view of every room.
        // Only visible pedestrians contribute to the perceived queue.
        const candidates=[];
        for(let i=0;i<buildings.length;i++){
          const h=buildings[i];if(abs(h.x)===29&&h.z===25)continue;
          const door=place(h,0,3.54,'屋檐下');
          candidates.push({id:i,distance:dist(f,door),door,shop:h.type==='shop'})
        }
        candidates.sort((a,b)=>a.distance-b.distance||a.id-b.id);
        candidates.length=min(4,candidates.length);
        for(const p of candidates){
          p.seen=perceive(f,p.door).seen;p.queue=0;
          if(p.seen)for(const other of all){
            if(other!==a&&dist(other.f,p.door)<2.9&&perceive(f,other.f).seen)p.queue++
          }
        }
        const forecast=StreetModel.select(a.model,StreetModel.shelter(a.model,candidates,a.pace));
        if(forecast){info.shelterPlans++;info.streetPredictions++}
        const b=forecast?buildings[forecast.best.id]:null;
        const enter=typeof Stream!=='undefined'&&Stream.loaded('rooms');
        const ticket=shelterUse.get(b)||0;
        if(b)shelterUse.set(b,ticket+1);
        const slot=ticket%5;
        a.cover=b?place(b,[-.55,.68,.56,-.62,.11][slot],enter?[-.7,-.34,.86,.55,1.56][slot]:3.54,'屋檐下'):home(a,'避雨处')
      }
      return task('shelter','避雨',a.cover,'rest')
    }
    const notice=wardNotice();
    if(notice&&local>6.6&&local<18.75&&j!==6&&a.id!==0&&(j===3||j===5||a.id%3!==1)){
      const spot=notice.mode==='security'&&j===3?at(a.id%2?2.1:-2.1,a.id%2?-25:25,'坊门'):
       notice.mode==='drought'&&j===1?at(-8+a.u*3,36+a.w*5,'水渠'):
       notice.mode==='supply'&&j===0?at(2.8+a.u,-6+a.w*12,'分粮处'):work(a,a.cycle);
      return task(j===3?'patrol':'work',notice.plans[j],spot,j===3?'guard':j===5?'help':'work',{fixed:true})
    }
    if(morning&&anchor){
      const spot=at(a.origin.x,a.origin.z,(['市集','田垄','讲堂前','坊门','街口','药摊','街巷','渡口','东郊'])[j]);
      return task('work',defaults[j][(a.id+a.cycle)%3],spot,j===3?'guard':'work',{fixed:true})
    }
    if(local<6.62&&!early)return task('breakfast','晨起用饭',home(a),'rest');
    if(local>=11.45&&local<13.02){
      if(!a.meal||a.mealDay!==day){
        a.mealDay=day;
        a.meal=at(f.x+sin(6.28*a.w)*2.6,f.z+cos(6.28*a.w)*2.6,'附近歇脚处')
      }
      return task('rest','吃饭歇脚',a.meal,'rest')
    }
    if(local>=18.9)return task('home','收工回家',home(a),'rest');
    if(local>=16.84&&local<18.9&&(floor(a.i/2)+day)%3!==1||local>=9.58&&local<10.4&&j===6){
      const pair=floor(a.i/2),side=a.i%2?1:-1;
      const x=(pair%2===0?-1:1)*(16.2+((pair/20)|0)*3.3),z=-18+((pair>>1)%10)*4.1;
      return task('social','与街坊闲谈',at(x+side*.81,z,'街坊聚处'),'talk',{mate:all[a.i^1]})
    }
    if(local<7.55&&!early&&(a.id+day)%2===0||local>=14.56&&local<15.9&&j!==3&&j!==7&&(a.id+day)%3===0){
      const x=(a.i%2?1:-1)*(.78+1.55*a.u),z=((a.id+day)%3-1)*9+7.9*(a.v-.5);
      return task('market',j===0?'开市摆货':'赶集买货',at(x,z,'市集'),j===0?'work':'give')
    }
    const slot=a.cycle+(local>=13?1:0);
    return task(j===3?'patrol':'work',defaults[j][(a.id+slot)%3],work(a,slot),
      j===3?'guard':j===8?'idle':'work',{patrol:j===3||j===6||j===8||j===5})
  }
  // Vision uses the body's actual yaw plus head turn. Short interaction
  // rays handle doors and harbor props. A second, full-length slab test
  // catches walls in the middle of long sight lines between street corners.
  function clearSight(f,p,d=dist(f,p)){
    if(d>16.5||!canSee(f,p)||!canSee(p,f))return false;
    const dx=p.x-f.x,dz=p.z-f.z;
    if(d>4.1||f.job===3||p.job===3){
      const west=min(f.x,p.x),east=max(f.x,p.x),north=min(f.z,p.z),south=max(f.z,p.z);
      for(const w of walls){
        if(w.h<1.22||w.x+w.w<west||w.x-w.w>east||w.z+w.d<north||w.z-w.d>south)continue;
        const a=abs(dx)<1e-8?-Infinity:(w.x-w.w-f.x)/dx;
        const b=abs(dx)<1e-8?Infinity:(w.x+w.w-f.x)/dx;
        const c=abs(dz)<1e-8?-Infinity:(w.z-w.d-f.z)/dz;
        const e=abs(dz)<1e-8?Infinity:(w.z+w.d-f.z)/dz;
        if(max(.002,min(a,b),min(c,e))<=min(.998,max(a,b),max(c,e)))return false
      }
    }
    return true
  }
  function perceive(f,p,noise=0){
    const a=find(f);
    if(!a||!validPos(p)||!nearTown(p))return {seen:false,heard:false};
    const actor=a.f,d=dist(actor,p),dir=actor.rot+actor.gaze;
    if(d>max(16.5,noise))return {seen:false,heard:false};
    const cone=d<.025||((p.x-actor.x)*sin(dir)+(p.z-actor.z)*cos(dir))>d*.24;
    const vision=(hour>=6&&hour<19?14:7.4)*(rain?.83:1);
    let hearing=noise*(rain?.72:1);
    const open=(d<vision&&cone||d<hearing)&&clearSight(actor,p,d);
    if(!open)hearing*=.23;
    return {seen:!!(d<vision&&cone&&open),heard:d<hearing}
  }
  function senses(a,p,noise=0){
    const result=perceive(a.f,p,noise);
    a.seen=result.seen;a.heard=result.heard;
    return a.seen||a.heard
  }
  function redirect(a){
    nav.release(a.goal);a.goal=null;a.task=null;a.planned='';a.path=null;a.nextThink=0;
    a.nextPlan=0;a.arrived=false;a.blocked=0;a.avoid=null
  }
  function targetNear(a,p,d,name){
    const r=face(p,a.f)+(a.u-.5)*.56;
    return at(p.x+sin(r)*d,p.z+cos(r)*d,name)
  }
  function evade(a,p,panic=false){
    endPair(a.pair);
    const f=a.f,dir=face(p,f),movement=hypot(p.vx||0,p.vz||0);
    const side=movement>.2?atan2(p.vx,p.vz)+((f.x-p.x)*p.vz-(f.z-p.z)*p.vx>=0?PI/2:-PI/2):dir;
    const n=panic?6.7:1.68,angle=panic?dir:side;
    let best=null,bestCost=-Infinity;
    for(const shift of [0,.75,-.75,1.52,-1.52,PI]){
      const x=f.x+n*sin(angle+shift),z=f.z+n*cos(angle+shift);
      if(!nav.bounds(x,z)||!nav.free(x,z))continue;
      const score=hypot(x-p.x,z-p.z)+1.8*(nav.clearLine(f.x,f.z,x,z)?1:0)-abs(shift)*.65;
      if(score>bestCost){best=at(x,z,'路旁');bestCost=score}
    }
    a.escape=best||targetNear(a,p,n,'路旁');a.evade=time+(panic?4.1+2*a.v:1.4+.65*a.u);
    if(panic)a.panic=time+5.7+3.2*a.v;
    a.hold=0;
    if(a.following)recollections?.dismiss(a.f);
    a.following=false;a.poseUntil=0;
    redirect(a);info.evaded++;
    f.intent=panic?'flee':'dodge';f.activity=panic?'慌忙避开':'侧身让路';f.pose='cower'
  }
  function witness(a,event,how){
    if(a.lastReport===event.n||a.pursuitTask)return;
    endPair(a.pair);
    const f=a.f;
    a.lastReport=event.n;a.alert=event.level;event.known.add(a);
    if(how==='seen')info.witnesses++;else if(how==='relay')info.relays++;
    if(f.job===3){
      if(event.guards.size<(event.level>=2?2:1)){
        a.report=event.n;event.guards.add(a);
        if(a.following)recollections?.dismiss(a.f);
        a.following=false;a.faceUntil=0;a.hold=0;
        a.reportPoint={x:event.x,z:event.z};
        redirect(a);f.activity='赶往事发处';f.intent='respond';f.pose='guard';info.dispatched++;
        if(dist(f,camera)<12)speak(a,'guard','我去看看，诸位先让出一条路！',null,2.8,3)
      }
      return
    }
    if(a!==event.victim){
      remember(a,how==='relay'?7:event.reason==='bump'&&how==='seen'?6:8,how==='seen'&&event.reason==='bump'?-5:event.level>1?-2:0);
      const d=dist(f,event);
      if(event.level>1&&d<8.1&&how!=='relay'){
        evade(a,event,true);
        if(a.u>.72)speak(a,'panic','当心，往巷边让一让！',null,2.6,2)
      }else if(d<11.4&&a.hold<=time){
        const length=2.4+2.35*a.v;
        hold(a,length,event);f.intent='witness';f.activity=how==='seen'?'停步围观':'循声张望';
        a.gesture=a.u<.23?'help':a.u<.53?'point':'talk';a.poseUntil=time+min(2.6,length);
        f.pose=a.gesture;
        if(event.reason==='shout'&&event.level===1&&d>3.8&&d<9&&
           event.curious<5&&clearSight(f,event)){
          event.curious++;
          a.drawNear=time+5.4+a.u*2;a.hold=time+.45+a.v*.54;
          a.gather=targetNear(a,event,2.76+1.23*a.w,'围观处');redirect(a)
        }
        if(event.level>1&&a.u<.28)speak(a,'witness','快请巡街的卫士过来！','help',1.84,2)
      }
    }
    a.relay=time+.42+a.v*.86;
    if(event.level>=2&&a!==event.victim&&event.known.size<6)a.relay=time+.24+a.u*.41
  }
  function clearIncident(a){
    const f=a.f;
    a.alert=0;a.report=0;a.reportPoint=null;a.panic=0;a.evade=0;a.relay=0;a.drawNear=0;
    a.escape=a.gather=null;a.faceUntil=a.hold=a.poseUntil=a.speech=0;a.look=null;
    a.waitUntil=0;a.gesture='idle';f.gaze=0;f.line='';f.walking=false;
    redirect(a);
    const plan=choose(a);
    f.intent=plan.key;f.activity=plan.activity;f.pose='idle';status(a)
  }
  function calm(apology=false,reason=''){
    if(!incident)return;
    // An old "run!" announcement or queued witness line must not outlive a
    // settlement. Clear physical responses before the UI asks for a summary.
    for(let i=inbox.length-1;i>=0;i--)if(['guard','bump','panic','witness','dodge'].includes(inbox[i].type))inbox.splice(i,1);
    for(const a of incident.known){
      if(apology&&a===incident.victim&&a.memory===5)remember(a,9,Math.min(12,Math.max(0,-a.opinion)));
      clearIncident(a);
      if(a.f.job===3&&incident.guards.has(a)){
        if(reason==='lost'){
          if(a===incident.lead)remember(a,38);
          continue
        }
        remember(a,reason==='explain'&&a===incident.lead?37:15);hold(a,2.8,incident);
        a.f.intent='talk';a.f.activity=reason==='explain'?'听完解释':'劝街坊散去';
        const line=reason==='explain'?'事情说清楚了。街上人多，慢些走。':
          apology?'既已赔过礼，大家各自赶路吧。':'没事了，大伙儿散开，留条路给过客。';
        speak(a,'guard',line,'guard',2.7,reason==='explain'?0:3)
      }
    }
    incident=null;info.resolved++
  }
  function alarm(reason,p,victim){
    if(!nearTown(p)||s.dead||time<(incident?.again??-1)||!nav.bounds(p.x,p.z))return;
    // A player already reporting the stolen cloth is helping the patrol.
    // Shoulder contact in that pursuit must not reassign either chase team.
    if(all.some(a=>a.pursuitTask&&a.f.pursuit==='runner'))return;
    const prior=incident,level=min(3,(prior?.level||0)+(reason==='bump'?2:1));
    if(prior)for(const a of prior.known)clearIncident(a)
    if(guideState)endGuide('街上有动静，这趟带路先停下。',false);
    const event=incident={x:p.x,z:p.z,n:++serial,level,reason,victim,known:new Set(),guards:new Set(),
      next:time+.15,expires:time+19+level*4,again:time+1.25,dispatch:time+1.15,arrived:0,curious:0};
    // The nearest guard who can actually hear the disturbance gets there
    // first. A distant guard only learns of it from a witness or runner.
    const nearby=all.filter(a=>dist(a.f,p)<17).sort((a,b)=>dist(a.f,p)-dist(b.f,p));
    for(const a of nearby){
      if(a===victim||senses(a,p,reason==='shout'?16:8.3))witness(a,event,a===victim||a.seen?'seen':'heard')
    }
    if(!event.known.size){incident=null;return}
    if(!event.guards.size&&reason==='shout'&&event.known.size>=3){
      let guard=nearby.find(a=>a.f.job===3&&clearSight(a.f,p));
      // On a crowded street a second voice carries the alarm around
      // corners to the nearest patrol, even out of the player's earshot.
      if(!guard&&abs(p.x)<33&&abs(p.z)<31){
        const candidates=all.filter(a=>a.f.job===3).sort((a,b)=>dist(a.f,p)-dist(b.f,p));
        guard=candidates.find(a=>[...event.known].some(b=>perceive(a.f,b.f,16).heard))
      }
      if(guard)witness(guard,event,'relay')
    }
    if(event.level===3)investigate(event)
  }
  // Reuse the four-number alarm [x,z,level,remainingTenths]. At grade three
  // x/z is the LAST sighting, or the reported disturbance if unconfirmed.
  // A lead guard's normal memory entry identifies who conducted the enquiry.
  // A search only follows these coordinates. It never navigates to a live
  // camera location until the guard has acquired it through their own eyes.
  function phaseFor(a){
    return a.memory===34?'chase':a.memory===36?'question':'search'
  }
  function details(e=incident){
    if(!e||e.level!==3||!e.lead)return null;
    const guard=e.lead.f;
    const seen=e.phase!=='search'&&perceive(guard,camera).seen;
    return {phase:seen?e.phase:'search',guard:guard.id,seen,lastX:e.x,lastZ:e.z,
      seconds:Math.ceil(max(0,e.expires-time)),canExplain:seen&&dist(guard,camera)<=3.5}
  }
  function investigate(e){
    if(e.level!==3||!e.guards.size)return;
    const eligible=[...e.guards].filter(a=>!a.pursuitTask);
    if(!eligible.length)return;
    const nearest=list=>list.reduce((best,a)=>!best||dist(a.f,e)<dist(best.f,e)?a:best,null);
    const eyes=eligible.filter(a=>perceive(a.f,camera).seen);
    const lead=eyes.includes(e.lead)?e.lead:nearest(eyes)||(eligible.includes(e.lead)?e.lead:nearest(eligible));
    const seen=eyes.includes(lead),old=e.phase,switched=lead!==e.lead;
    if(switched){
      if(e.lead){
        remember(e.lead,39);e.lead.reportPoint={x:e.x,z:e.z};
        e.lead.hold=0;e.lead.faceUntil=0;e.lead.poseUntil=0;redirect(e.lead)
      }
      else info.investigations++;
      e.lead=lead
    }
    const d=dist(lead.f,camera);
    const phase=!seen?'search':d<=(old==='question'?3.5:2.76)?'question':'chase';
    if(seen){
      const moved=hypot(e.x-camera.x,e.z-camera.z);
      e.x=clamp(camera.x,-68.8,68.8);e.z=clamp(camera.z,-68.8,68.8);
      if(moved>.31||!e.destination||hypot(e.destination.x-e.x,e.destination.z-e.z)>.56){
        e.destination={x:e.x,z:e.z};lead.nextThink=0
      }
      lead.look={x:e.x,z:e.z};lead.faceUntil=time+.23
    }
    if(old!==phase||switched){
      e.phase=phase;lead.hold=0;lead.poseUntil=0;lead.waitUntil=0;
      lead.f.line='';lead.speech=0;redirect(lead);
      const memory=phase==='chase'?34:phase==='question'?36:35;
      if(lead.memory!==memory)remember(lead,memory);
      if(phase==='search'){
        e.expires=min(e.expires,time+(old?9.2:13.2));
        e.searchFacing=face(lead.f,e);e.scanSince=time;
        lead.faceUntil=0;lead.look=null;
        lead.f.activity='搜查最后目击处';lead.f.intent='searchGuard'
      }else if(phase==='chase'){
        lead.f.activity='跟上去问话';lead.f.intent='investigate';
        if(time>=(e.warnAt||0)){
          e.warnAt=time+5.2;
          speak(lead,'guard','前面那位，请留步，把刚才的事说清楚。',null,2.8,4)
        }
      }else{
        info.questions++;lead.f.activity='请你说明情况';lead.f.intent='question';
        if(time>=(e.askAt||0)){
          e.askAt=time+5;
          speak(lead,'guard','方才街上怎么了？请把来由说一说。','guard',2.7,4)
        }
      }
    }
    if(phase==='question'){
      // The guard stops; the player remains free to walk or talk.
      hold(lead,.16,e);lead.f.activity='请你说明情况';lead.f.intent='question';lead.f.pose='guard'
    }else if(phase==='search'&&dist(lead.f,e)<2){
      // Sweep the original direction rather than looking at the hidden
      // player. Either search can end without someone being found.
      lead.f.walking=false;lead.hold=time+.13;lead.faceUntil=0;lead.f.gaze=0;
      lead.f.rot=(e.searchFacing??face(lead.f,e))+.92*sin((time-(e.scanSince||0))*1.21);
      lead.f.pose='guard';lead.f.intent='searchGuard';lead.f.activity='在原处查看动静'
    }
  }
  function respond(){
    const e=incident;
    if(!e)return;
    if(time>=e.expires||e.level<3&&e.arrived&&time-e.arrived>5.5){
      const lost=e.level===3&&e.phase==='search';
      if(lost)info.searchesEnded++;
      calm(false,lost?'lost':'');return
    }
    if(e.level===3)investigate(e);
    if(time<e.next)return;
    e.next=time+.18;
    // Reports travel between neighbours. A guard outside hearing distance
    // receives the call after a runner's delay, only when someone heard it.
    for(const a of e.known)if(a.relay&&a.relay<time){
      a.relay=0;
      if(dist(a.f,e)>20)continue;
      for(const b of all)if(!e.known.has(b)&&dist(a.f,b.f)<(b.f.job===3?11.5:6.1)&&
        dist(b.f,e)<23&&senses(b,a.f,8.3))witness(b,e,'relay')
    }
    if(!e.guards.size&&e.known.size&&time>e.dispatch){
      let best=null,d=Infinity;
      for(const a of all)if(a.f.job===3&&!a.pursuitTask&&dist(a.f,e)<d){d=dist(a.f,e);best=a}
      if(best)witness(best,e,'relay')
    }
    if(e.level===3){
      if(!e.lead)investigate(e);
      return
    }
    for(const a of e.guards)if(dist(a.f,e)<3.5&&clearSight(a.f,e)){
      if(!e.arrived){
        e.arrived=time;remember(a,15,-2);
        speak(a,'guard',e.reason==='bump'?'慢些！撞了人，先向人家赔个礼。':'街上出了什么事？都往两边让一让。','guard',4.5,4)
      }
      hold(a,.4,e);a.f.activity='维持秩序';a.f.intent='guard'
    }
  }
  // Only genuine public stop records can become a route. Coordinates for
  // a person, a house or a quest objective never become a walking request.
  // For the weaving shop stop just outside the existing east-facing door.
  function guideDestination(dest){
    const marker=Array.isArray(dest)?at(dest[0],dest[1],dest[2]):dest;
    if(!validPos(marker)||typeof marker.name!=='string')return null;
    const i=stops.findIndex(([x,z,name])=>name===marker.name&&hypot(x-marker.x,z-marker.z)<.06);
    if(i<0||i>6&&i!==10)return null;
    const [x,z,name]=stops[i];
    const labels=['坊南','村口','山径','长街','田垄','渡口','东郊','北道','西林','织坊内室'];
    if(!labels.includes(name)||sparse&&i===1)return null;
    const door=i===10&&name==='织坊内室';
    const destination=at(door?x+1.94:x,z,door?'织坊门前':name);
    if(!nav.bounds(destination.x,destination.z)||!nav.free(destination.x,destination.z)||!nav.legal(destination.x,destination.z)||
       roomAt(destination.x,destination.z))return null;
    return {i,destination,point:at(x,z,name)}
  }
  function guideOption(f,dest,cam=camera){
    const a=find(f),label=a?.f.traits?.female?'请她带路':'请他带路';
    const no=reason=>({ok:false,reason,label});
    if(!a||typeof f!=='string'&&a.f!==f||!validPos(cam))return no('找不到这位街坊。');
    const actor=a.f;
    if(s.dead||s.day>=Sim.END)return no('这次行旅已结束。');
    if(!language())return no('还听不懂乡音，先学几句本地话吧。');
    if(guideState)return no(guiding(a)?'我正在给你带路。':'你已经有人领路了。');
    if(actor.job===6||actor.traits?.age<18)return no('我还小，不能领人出门。');
    if(!active||away||!nearTown(cam)||dist(actor,cam)>3.8||!clearSight(actor,cam))return no('请到这位街坊面前再问。');
    if(hour<6||hour>=20.5)return no('天色太暗了，天亮再走吧。');
    if(incident||a.alert||a.report||a.pursuitTask||a.panic>time||a.evade>time||
       a.errand?.until>time||['search','retrieve','recover','pursue','escape'].includes(actor.intent)||
       a.invite>time||all.some(v=>v.f.pursuit==='runner'))
      return no('眼下有急事，等街上平静些再说。');
    if(a.following)return no('咱们还在同行，先结束同行再请我带路吧。');
    const location=guideDestination(dest);
    if(!location)return no('这条路我不能带你去。请选本地的公共去处。');
    const {i,destination}=location,d=dist(actor,destination);
    if(d>67)return no('路途太远，我只能给你指个方向。');
    if(d<1.15)return no('已经到了，就在这里。');
    const localTrade=d<=16&&(actor.job===4&&i===10||actor.job===7&&i===3||
      actor.job===1&&i===2||actor.job===0&&i===1);
    const required=actor.job===3?18:localTrade?0:5;
    if(feeling(a)<required)return no(actor.job===3?'我还在当值，只能帮熟识的朋友。':'咱们还不熟，先聊上几句吧。');
    return {ok:true,reason:'',label,destination:{...destination},required}
  }
  const guideStateInfo=()=>{
    const g=guideState;if(!g)return null;
    return {id:g.a.f.id,name:g.a.f.name,phase:g.phase,destination:{...g.destination},
      distance:dist(camera,g.a.f),remaining:dist(g.destination,g.a.f),
      reason:g.reason||(g.paceSample?.mode==='match'?'放慢脚步，等你跟上':''),
      forecast:guideReason(g)}
  };
  function clearGuideSpeech(a){
    for(let i=inbox.length-1;i>=0;i--)if(inbox[i].id===a.f.id&&inbox[i].type==='guide')inbox.splice(i,1)
  }
  function endGuide(reason,announce=true){
    const g=guideState;if(!g)return '';
    const a=g.a,f=a.f;
    guideState=null;guideEnd=reason;guideEndAt=time+6.8;
    clearGuideSpeech(a);redirect(a);
    a.faceUntil=a.poseUntil=a.hold=a.speech=a.waitUntil=0;
    a.look=null;a.lastGreeting=time;a.pairAfter=time+3;
    f.line='';f.walking=false;f.gaze=0;f.pose='idle';
    const plan=choose(a);f.intent=plan.key;f.activity=plan.activity;
    if(g.phase!=='arrived')info.guideStops++;
    if(announce&&dist(camera,f)<9)queue(a,'guide',reason,2);
    return reason
  }
  function stopGuide(){
    return guideState?endGuide('好，咱们就在这里分别。',false):'眼下没有人带路。'
  }
  function guide(f,dest,cam=camera){
    const option=guideOption(f,dest,cam);
    if(!option.ok)return option.reason;
    const a=find(f),actor=a.f,{point}=guideDestination(dest),goal=option.destination;
    const route=nav.path(actor,goal);
    if(!route||!route.length)return '前面走不通，我没法领你过去。';
    const length=route.reduce((n,p,i)=>n+dist(i?route[i-1]:actor,p),0);
    if(length>92)return '这条路要绕得太远，我只能给你指个方向。';
    camera=cam;engage(actor);redirect(a);clearGuideSpeech(a);
    a.waitUntil=0;a.askedUntil=0;a.asked=null;a.aid=0;
    guideEnd='';guideEndAt=0;
    guideState={a,destination:goal,point,phase:'walking',reason:'',day:s.day,started:time,
      turnFrom:face(actor,cam),turnTo:face(actor,route[0]),yieldFrom:0,askedSide:false,
      waitingSince:0,hiddenSince:0,lastCall:time-4,clock:s.day*24+hour,arrival:0,
      progressX:actor.x,progressZ:actor.z,progressAt:time,depart:time+.52,previousCam:{x:cam.x,z:cam.z}};
    info.guidesStarted++;
    actor.intent='guide';actor.activity='带你去'+goal.name;
    hold(a,.52,cam);
    return speak(a,'guide','好，我领你去'+goal.name+'。跟紧些，落下了我会等你。','wave',.52,0)
  }
  function guideReason(g){
    if(!g)return null;
    const r=g.paceSample;
    if(g.phase!=='walking'||!r?.tracked||r.predicted==null)return null;
    return {kind:'guide',action:r.mode,pace:r.pace,observed:r.observed,confidence:r.confidence,
      predicted:r.predicted,adjusted:r.adjusted,error:r.error,seconds:1.68,
      detail:r.mode==='match'?'按刚才的脚程，咱们会越走越远。我放慢一些。':
       r.mode==='stationary'?'你停下了，我再走几步就等你。':'咱们离得不远，就这样往前走。'}
  }
  function reason(a){
    if(a.alert||a.report||a.pursuitTask||a.panic>time||a.evade>time)return null;
    if(guiding(a))return guideReason(guideState);
    const r=StreetModel.describe(a.model,time);
    if(r?.kind==='shelter'&&!rain)return null;
    return r
  }
  function sampleGuidePace(g,cam){
    if(!g||time<g.depart||g.phase!=='walking'){
      if(g){g.paceSample=null;g.paceAnchor=null;g.scan=0}
      return
    }
    if(g.paceSample&&time-g.paceSample.t<.1999)return;
    // A guide intentionally checks behind them, unlike a random bystander.
    // A wall, distance or poor visibility cuts off the observation stream.
    const f=g.a.f,seen=dist(f,cam)<(hour>6&&hour<19?12:7)*(rain?.8:1)&&clearSight(f,cam);
    const previous=g.paceSample;
    const guideAdvance=seen&&previous?.tracked&&g.paceAnchor?dist(f,g.paceAnchor)-previous.distance:0;
    const update=guideForecast(previous,{t:time,visible:seen,distance:seen?dist(f,cam):null,
      guideAdvance,nominal:1.48+.18*g.a.u,phase:g.phase});
    if(update.predicted!=null)info.streetPredictions++;
    if(update.mode==='match'&&previous?.mode!=='match')info.guideMatches++;
    g.paceSample=update;
    g.paceAnchor=seen?{x:cam.x,z:cam.z}:null;
    if(seen&&(!g.glanced||time-g.glanced>2.34||update.mode==='match'&&previous?.mode!=='match')){
     g.glanced=time;g.scan=angle(face(f,cam)-f.rot)>0?1:-1
    }
  }
  function updateGuide(cam,stamp){
    const g=guideState;if(!g)return;
    const a=g.a,f=a.f,d=dist(f,cam),goal=g.destination;
    if(s.dead||s.day>=Sim.END)return endGuide('这次行旅已经结束。',false);
    if(!nearTown(cam)||!nav.bounds(cam.x,cam.z)||dist(cam,g.previousCam)>9.5)
      return endGuide('你已离开带路的街区，这趟就送到这里。',false);
    g.previousCam.x=cam.x;g.previousCam.z=cam.z;
    if(hour<6||hour>=20.5)return endGuide('天色晚了，我得回去。改日再带你走。');
    if(s.day!==g.day||abs(stamp-g.clock)>1.25)return endGuide('时辰已过，这趟带路就到这里。');
    g.clock=stamp;
    if(incident||a.alert||a.report||a.pursuitTask||a.errand?.until>time||a.following)
      return endGuide('街上有事，我得先离开。');
    if(d>15)return endGuide('你离得太远，带路的街坊已先行离开。',false);
    if(time-g.started>145)return endGuide('走了好一阵，我得先回去了。');
    if(g.phase==='arrived'){
      if(time>=g.arrival)return endGuide('已经抵达'+goal.name+'。',false);
      return
    }
    if(a.yieldUntil>time&&a.sidewalk){
      if(g.phase!=='yield'){
        g.pausedWait=g.phase==='waiting';
        g.phase='yield';g.reason='先等车马过去。';info.guideYields++;
        g.yieldFrom=time;g.askedSide=false;
        a.nextThink=0;a.hold=0;a.poseUntil=0;g.progressAt=time;
        clearGuideSpeech(a);queue(a,'guide',g.reason,2)
      }
      if(time-g.yieldFrom>23)return endGuide('车道还堵着，我只能送到这里了。');
      if(a.cart?.reason==='player'&&time-g.yieldFrom>1.25&&!g.askedSide){
        g.askedSide=true;g.reason='一起靠边，给马车让条路。';
        clearGuideSpeech(a);queue(a,'guide',g.reason,2)
      }
      return
    }
    if(g.phase==='yield'){
      g.phase=g.pausedWait?'waiting':'walking';g.reason=g.pausedWait?'等你跟上':'';g.progressAt=time;redirect(a);
      if(g.pausedWait){f.activity='停步等你';f.intent='guideWait'}
    }
    if(d>3.6&&!clearSight(f,cam)){
      if(!g.hiddenSince)g.hiddenSince=time
    }else g.hiddenSince=0;
    const occluded=g.hiddenSince>0&&time-g.hiddenSince>.76;
    if(g.phase==='waiting'){
      if(time-g.waitingSince>19)return endGuide('等了好一阵也没跟上。改日再走吧。');
      if(d<=3.35&&clearSight(f,cam)){
        clearGuideSpeech(a);g.phase='walking';g.reason='';g.progressAt=time;
        a.hold=0;a.poseUntil=0;a.speech=0;f.line='';redirect(a);
        f.intent='guide';f.activity='带你去'+goal.name
      }else{
        if(time-g.lastCall>7.8){g.lastCall=time;speak(a,'guide','我在这儿，跟上来再走。','wave',1.62,2)}
        return
      }
    }
    if(d>5.6||occluded||d>=4.35&&dist(f,goal)<1.1){
      info.guideWaits++;g.phase='waiting';g.reason='等你跟上';g.waitingSince=g.lastCall=time;
      g.progressAt=time;redirect(a);clearGuideSpeech(a);
      f.intent='guideWait';f.activity='停步等你';f.walking=false;f.rot=face(f,cam);
      speak(a,'guide','慢些，我在这里等你。','wave',1.9,2);return
    }
    if(dist(f,goal)<(goal.name==='织坊门前'?.62:1.09)&&d<4.35&&!roomAt(f.x,f.z)&&clearSight(f,goal)){
      g.phase='arrived';g.reason='已经抵达'+goal.name+'。';g.arrival=time+3.7;
      info.guidesArrived++;redirect(a);clearGuideSpeech(a);
      const hint=goal.name==='织坊门前'?'到了，穿过这道门就是织坊。':'到了，前面就是'+goal.name+'。';
      f.intent='guidePoint';f.activity='指给你看'+goal.name;
      hold(a,3.7,g.point);speak(a,'guide',hint,'point',3.7,3);
      return
    }
    if(time-g.progressAt>=12){
      if(hypot(f.x-g.progressX,f.z-g.progressZ)<.68)return endGuide('路上太挤，暂时走不通。稍后再找我吧。');
      g.progressAt=time;g.progressX=f.x;g.progressZ=f.z
    }

  }
  function ask(a,p){
    let n=[1,2,5,5,10,9,0,3,7][a.f.job];
    if(a.f.job===4&&sparse)n=9;
    const poi=stop(n,0,0,'长街');
    const dx=poi.x-p.x,dz=poi.z-p.z,d=hypot(dx,dz);
    const direction=['北','东北','东','东南','南','西南','西','西北'][(round(atan2(dx,-dz)*4/PI)+8)%8];
    a.asked=poi;a.askedUntil=time+38;remember(a,3);
    hold(a,3.3,poi);a.f.activity='指路';a.f.intent='point';
    return speak(a,'ask',d<3?'这里就是'+poi.name+'。':poi.name+'在'+direction+'边，约有'+round(d)+'米。','point',3.3,0)
  }
  function assist(a,requested=false){
    a.aid=time+25;a.aidDay=s.day;
    const result=offer(a);
    if(!result)return '这会儿顾不上，容我忙完再说。';
    // Volunteering alone gives the player no reputation. Only actual
    // cooperation should improve the relationship, even across reloads.
    remember(a,requested?11:17);
    hold(a,3.4);a.f.intent='assist';a.f.activity='主动相助';
    const line=(a.gift===s.day?'还你一份人情。':'')+'我能'+result.label+'，要不要一起去？';
    return speak(a,'help',line,'give',3.4,requested?0:2)
  }
  function signal(type,cam,who){
    const prior=reacting;reacting=type;
    try{return respondToSignal(type,cam,who)}
    finally{reacting=prior}
  }
  function respondToSignal(type,cam,who){
    if(s.dead||s.day>=Sim.END)return '';
    if(validPos(cam))camera=cam;
    const p=camera;
    if(!nearTown(p))return '这里没有街坊应声。';
    let a=find(who);
    if(type==='explain'){
      const e=incident;
      if(!e||e.level!==3||!e.lead)return '眼下没有卫士要向你问话。';
      a=who?find(who):e.lead;
      if(!a||!e.guards.has(a))return '向赶来问话的卫士解释吧。';
      if(dist(a.f,p)>3.5||!perceive(a.f,p).seen)return '卫士还没看清你。请走到他面前再说。';
      e.lead=a;info.explanations++;calm(false,'explain');
      hold(a,2.84,p);a.f.intent='talk';a.f.activity='听完解释';a.f.mood='平静';
      return speak(a,'guard','说清楚就好。下回若有急事，直接来找我。','bow',2.8,0)
    }
    if(type==='shout'){
      alarm(type,p,null);
      return incident?.known.size?'街头有人回头张望。':'喊声传出去，四下没有回应。'
    }
    if((type==='help'||type==='greet')&&!a){
      let value=Infinity;
      for(const b of all){
        const d=dist(b.f,p);
        if(d>14||b.alert||b.f.job===6||!senses(b,p,type==='help'?13.5:6))continue;
        const cost=d-(b.f.job===5?4:0)-feeling(b)*.12;
        if(cost<value){a=b;value=cost}
      }
      if(!a)return '四下无人应声。'
    }
    if(!a)return '';
    if(guiding(a)&&type!=='bump')
      return '我正在给你带路。要办别的事，先结束带路吧。';
    const f=a.f,d=dist(f,p);
    if((d<=4.6&&clearSight(f,p,d))||type==='help'&&d<16)endPair(a.pair);
    if(type==='follow'&&a.following){
      recollections?.dismiss(a.f);a.following=false;redirect(a);hold(a,2.3);return speak(a,'farewell','就送你到这里，我也该回去了。','wave',2.3,0)
    }
    if(type==='help'&&d>3.6&&d<=16&&senses(a,p,14)){
      a.invite=time+14;a.inviteDay=s.day;redirect(a);f.intent='assist';f.activity='循声赶来';
      return speak(a,'help','听见了，我这就来！','help',1.4,0)
    }
    if(d>(type==='bump'?1.38:4.6)||!clearSight(f,p,d))return '离得太远，走近些再说。';
    if(type==='bump'){
      if(a.pursuitTask||time-a.lastBump<2.4)return '';
      if(guiding(a))endGuide('刚才险些撞上了，先各自走吧。',false);
      a.lastBump=time;remember(a,5,-16);
      if(f.job!==3)evade(a,p,true);
      alarm(type,p,a);status(a);
      return speak(a,'bump',['看着点儿，险些把人撞倒了！','当心我的货！赶路也不能往人身上撞。','哎哟！走路慢些！'][a.id%3],null,3.4,4)
    }
    if(type==='apologize'){
      const accept=[5,6,7,8,15].includes(a.memory)||!!a.alert;
      if(incident&&(incident.victim===a||incident.guards.has(a)||!incident.victim&&incident.known.has(a)))calm(true);
      if(accept&&a.memory!==9)remember(a,9,Math.min(8,Math.max(0,-a.opinion)));
      if(!a.alert)clearIncident(a);
      a.panic=a.evade=0;redirect(a);hold(a,2.8);status(a);
      f.intent='talk';f.activity=accept?'接受赔礼':'向你回礼';f.pose='bow';
      if(accept&&!a.alert)f.mood='平静';
      return speak(a,type,accept?'这回算了。下次经过闹市，脚下留意些。':'不妨事，客气了。','bow',2.8,0)
    }
    if(type==='ask')return ask(a,p);
    if(type==='follow'){
      if(a.pursuitTask)return '眼下有急事，稍后再说！';
      if(a.alert||feeling(a)<5||f.job===6||f.job===3&&feeling(a)<18){
        hold(a,2.2);return speak(a,type,f.job===6?'家里人不许我跟人走远。':a.alert?'这里有事，先别走。':f.job===3?'我在当值，只能陪熟识的朋友。':'我们还不熟，先坐下说几句话吧。','talk',2.2,0)
      }
      if(all.filter(v=>v.following).length>=3)return '你已有同伴照应，我就不跟着了。';
      a.following=true;remember(a,10);redirect(a);hold(a,1.5);
      f.intent='follow';f.activity='结伴同行';
      return speak(a,type,'好，前面带路。走出这片地界，我就得回去了。','wave',1.5,0)
    }
    if(type==='help')return assist(a,true);
    const answer={
      greet:[1,'wave','有礼了。',1],talk:[2,'talk','这事我记下了。',0],
      trade:[13,'give','点清钱粮，回头再来。',1],learn:[14,'bow','慢慢来，开口多说几遍就熟了。',1],
      relief:[16,'bow','邻里受过你的照应，往后有事只管来找我。',12],
      work:[4,'give','多亏你来搭把手，辛苦了。',4],teach:[18,'bow','这门手艺，我也会教给旁人。',6],
      farm:[4,'work','看这块地，来年有盼头了。',4],plant:[4,'bow','树长起来，后来人能有个阴凉。',4],
      assist:[4,'bow','你肯帮忙，真是太好了。',6],thanks:[4,'bow','街里街坊，应该的。',1]
    };
    if(!Object.hasOwn(answer,type))return '';
    const [memory,pose,text,change]=answer[type];
    const old=feeling(a);
    // A greeting can establish first contact but cannot farm trust. A
    // repeated request to chat only uses evidence from the simulation.
    if(type==='greet'){
      if(!a.memory)remember(a,memory,1);
      a.lastGreeting=time;a.hello=time+40
    }else if(type==='ask'||type==='talk'||a.memory===memory&&a.stamp===s.day)remember(a,memory);
    else remember(a,memory,change);
    if(type==='relief'||type==='work'||type==='assist'||type==='teach')a.gift=s.day;
    hold(a,2.65);status(a);f.intent='talk';f.activity=type==='trade'?'交接钱粮':'与你交谈';
    return speak(a,type,type==='greet'&&old>=7?'又见面了，近来可好？':text,pose,2.65,0)
  }
  // Short, reciprocal encounters. Both participants share one transient
  // record; either one can interrupt it. Pairing never creates money, player
  // trust or inventory, and never persists a stale partner reference.
  const exchanges={
    trade:[
      ['掌柜的，这一袋是新谷么？','今早才送来。过了秤，你再收好。'],
      ['上次的布还剩多少？','还有两匹，先给你留一匹。'],
      ['这只竹篮，提梁够牢么？','你试着提提。绳子是我新换的。'],
      ['这把葱也一并算上吧。','好，收好了，路上别压坏。']],
    greeting:[
      ['你也是刚从渡口回来？','是啊，桥上好些车，绕了点路。'],
      ['你家老人的腿可好些了？','好多了，今早还出来走了一圈。'],
      ['前几日借的篮子，我明日送回去。','不急，等你用完再说。'],
      ['这几日来赶集的人又多了。','是啊，巷口的摊子都排满了。']],
    company:[
      ['往前走一段？我也顺路。','好，一道走吧。'],
      ['正巧遇上了，咱们结个伴。','等我系好包袱，这就走。'],
      ['前头人多，走这边吧。','好，劳你带个路。']]
  };
  function endPair(pair,finished=false){
    if(!pair||!pairs.delete(pair))return;
    if(finished)info.pairCompleted++;else info.pairInterrupted++;
    for(const a of [pair.a,pair.b]){
      const f=a.f;
      a.pair=null;a.pairGoal=null;a.pairPose='idle';a.pairAfter=time+8.4+a.w*11.6;
      a.lastPartner=a===pair.a?pair.b.i:pair.a.i;
      f.partnerId=f.social=f.exchange='';f.line='';a.speech=0;a.faceUntil=0;
      if(!f.walking)f.pose='idle';
      redirect(a);
      const plan=choose(a);
      f.intent=plan.key;f.activity=plan.activity
    }
  }
  // Open a face-to-face conversation only after releasing both participants
  // from their old exchange. Keep alarms, task speech and personal memories.
  function engage(f){
    const a=find(f);
    if(!a)return false;
    const pair=a.pair;
    if(pair){
      for(let i=inbox.length-1;i>=0;i--){
        const msg=inbox[i];
        if(msg.type==='chat'&&(msg.id===pair.a.f.id||msg.id===pair.b.f.id))inbox.splice(i,1)
      }
      endPair(pair)
    }
    return true
  }
  function facingPlace(a,b,radius){
    const dir=face(a.f,b.f);
    for(const shift of [0,.46,-.46,.93,-.93,1.47,-1.47]){
      const x=a.f.x+radius*sin(dir+shift),z=a.f.z+radius*cos(dir+shift);
      if(!nav.free(x,z)||!nav.clearLine(b.f.x,b.f.z,x,z)||vehicleBlock?.(x,z,b.f))continue;
      if(crowd(b,x,z,.72)||hypot(x-camera.x,z-camera.z)<.91)continue;
      return at(x,z,a.f.name+'身旁')
    }
    return null
  }
  function setPairGoal(a,key,activity,p,pose){
    redirect(a);
    a.pairGoal=task(key,activity,p,pose);
    a.f.intent=key;a.f.activity=activity;a.waitUntil=0;a.faceUntil=0
  }
  function beginPair(a,b,kind){
    const merchant=kind==='trade',meeting=facingPlace(a,b,merchant?1.16:1.39);
    if(!meeting)return false;
    const pair={a,b,kind,phase:'approach',start:time,timeout:time+5.4,part:-1,pace:min(a.pace,b.pace)};
    pairs.add(pair);
    for(const p of [a,b]){
      const other=p===a?b:a;
      p.pair=pair;p.f.partnerId=other.f.id;p.f.social=kind;p.f.exchange='approach';
      p.f.line='';p.speech=0;p.f.gaze=0;p.pairPose='idle'
    }
    setPairGoal(a,merchant?'market':'social',merchant?'招呼顾客':'停步等候'+b.f.name,at(a.f.x,a.f.z,'街边'),'wave');
    setPairGoal(b,merchant?'market':'social',merchant?'走向摊位':'上前问候'+a.f.name,meeting,'idle');
    return true
  }
  function beginConversation(pair){
    const {a,b,kind}=pair;
    pair.phase='converse';pair.start=time;pair.timeout=time+(kind==='trade'?5.4:kind==='greeting'?4.44:3.75);
    const lines=exchanges[kind];
    pair.lines=lines[(a.i*5+b.i+floor(time/4))%lines.length];
    pair.audible=!incident&&time>=nextConversation&&dist(camera,a.f)<6.8&&dist(camera,b.f)<7.6&&
      clearSight(a.f,camera)&&!inbox.some(v=>v.priority>1);
    if(pair.audible)nextConversation=time+15;
    for(const p of [a,b]){
      const f=p.f,other=p===a?b.f:a.f;
      f.exchange='converse';f.rot=face(f,other);f.walking=false;f.gaze=0;
      f.activity=kind==='trade'?(p===a?'与'+other.name+'议价':'向'+other.name+'问价'):
        (kind==='company'?'邀'+other.name+'同行':'与'+other.name+'寒暄');
      p.pairGoal.activity=f.activity;
      p.nextThink=time+6
    }
    if(recollections?.share(a.f,b.f)){
      info.retellings=(info.retellings||0)+1;
      const news=recollections.exchange(),first=news.sender===b.f.id;
      const sources={
       5:['那位过路人先前撞了我一下。','穿过闹市还是慢些好。'],
       6:['方才街上有人撞了行人。','可有人受伤？大伙儿都留意些。'],
       8:['有人在街上大喊，连巡街的都惊动了。','盼着早些安静下来。'],
       16:['有人给街坊送了粮。','那几户人家总算能松口气了。'],
       18:['有人把手艺教给街坊了。','我也想学两手。'],
       20:['有位好心人把我的货囊还给我了。','找回来就好，下一回可要收妥。'],
       21:['东街丢的货囊让人捡着，交还给失主了。','那摊主总算不用再找了。'],
       25:['北市丢的那匹布追回来了。','多亏有人肯出手。']
      };
      const key=[26,27,29,33].includes(news.code)?25:news.code;
      const messages=sources[key];
      if(messages){
       const retold={5:'街上有位行人让人撞了一下。',20:'东街的商贩找回货囊了。'};
       pair.lines=[news.heard?'听说'+(retold[key]||messages[0]):messages[0],messages[1]];
       pair.firstSpeaker=first?b:a;
      }
    }
    info.contacts++;
    if(kind==='trade')info.trades++;else if(kind==='greeting')info.greetings++
  }
  function exchangeLine(pair,part){
    const {a,b,kind}=pair;
    pair.part=part;
    const first=pair.firstSpeaker||b;
    const speaker=part===0?first:first===a?b:a,other=speaker===a?b:a;
    a.f.line=b.f.line='';a.speech=b.speech=0;
    if(kind==='trade'){
      a.pairPose=part===0?'idle':part===1?'talk':'give';
      b.pairPose=part===0?'talk':part===1?'idle':'bow'
    }else{
      a.pairPose=part===2?'bow':speaker===a?'talk':part===0?'wave':'idle';
      b.pairPose=part===2?'wave':speaker===b?'talk':part===0?'wave':'idle'
    }
    if(part<2){
      const line=pair.lines[part];
      speaker.f.line=language()?line:'两人在用乡音交谈。';
      speaker.speech=pair.timeout;other.f.line='';
      if(pair.audible&&time>=pair.start&&!incident&&dist(camera,speaker.f)<7.2&&clearSight(speaker.f,camera)){
        queue(speaker,'chat',speaker.f.line,0);info.pairLines++
      }
    }else if(kind==='trade'){
      a.f.activity='递交货物';b.f.activity='收下货物'
    }
  }
  function walkTogether(pair){
    const {a,b}=pair,direction=face(a.f,b.f),length=4.3+a.w*2.4;
    // Keep the segment short and verify both parallel lanes. Individual
    // avoidance still handles pedestrians who move in after this check.
    for(const shift of [PI/2,-PI/2,1.2,-1.2,1.88,-1.88]){
      const dx=length*sin(direction+shift),dz=length*cos(direction+shift);
      const goals=[a,b].map(p=>at(p.f.x+dx,p.f.z+dz,'街巷前方'));
      if(![a,b].every((p,i)=>nav.clearLine(p.f.x,p.f.z,goals[i].x,goals[i].z)&&
        !vehicleBlock?.(goals[i].x,goals[i].z,p.f)))continue;
      pair.phase='walking';pair.timeout=time+10.4;info.companions++;
      for(const [i,p] of [a,b].entries()){
        p.f.exchange='walking';p.f.line='';p.speech=0;
        setPairGoal(p,'social','与'+(p===a?b:a).f.name+'同行',goals[i],'idle')
      }
      return true
    }
    return false
  }
  function available(a){
    const f=a.f;
    if(guiding(a)||a.pair||a.pursuitTask||a.alert||a.following||a.hold>time||a.invite>time||a.evade>time||a.panic>time||
      a.yieldUntil>time||a.errand?.until>time||a.pairAfter>time||a.poseUntil>time||!a.task||
      f.job===3||a.id===0&&hour<11.65||f.intent==='shelter'||f.intent==='home'||f.intent==='watch')return false;
    return abs(f.x)<35&&abs(f.z)<51&&dist(f,camera)>1.58
  }
  function socialTick(){
    for(const pair of pairs){
      const {a,b,kind}=pair,d=dist(a.f,b.f);
      if(d>6.4||a.alert||b.alert||rain||hour<6.1||hour>20.25){endPair(pair);continue}
      if(pair.phase==='approach'){
        if(d<1.91&&clearSight(a.f,b.f,d))beginConversation(pair);
        else if(time>=pair.timeout){endPair(pair);continue}
      }
      if(pair.phase==='converse'){
        if(d>2.22||!clearSight(a.f,b.f,d)){endPair(pair);continue}
        if(time>=pair.timeout){
          if(kind!=='company'||!walkTogether(pair))endPair(pair,true);
          continue
        }
        const u=(time-pair.start)/(pair.timeout-pair.start);
        const part=u<.41?0:u<.79?1:2;
        if(part!==pair.part)exchangeLine(pair,part)
      }
      if(pair.phase==='walking'&&(time>=pair.timeout||a.arrived&&b.arrived||d>3.3))endPair(pair,true)
    }
    if(time<nextPair||rain||hour<6.1||hour>20.25||incident||sparse||pairs.size>=min(9,Math.ceil(all.length/9)))return;
    nextPair=time+.49;pairRound++;
    const list=all.filter(available);
    if(list.length<2)return;
    const offset=(pairRound*17)%list.length;
    let best=null,value=Infinity;
    for(let i=0;i<list.length;i++){
      const a=list[(i+offset)%list.length],f=a.f;
      const seller=f.job===0&&a.arrived&&abs(f.x)<5.8&&abs(f.z)<15.8;
      if(!seller&&a.id<=6&&hour<10.2)continue;
      const news=seller?0:recollections?.newsInterest?.(f)||0;
      if(!seller&&!news&&!f.walking&&f.intent!=='social'&&f.intent!=='rest')continue;
      for(let j=0;j<list.length;j++){
        const b=list[j],g=b.f;
        if(a===b||abs(f.x-g.x)>4.65||abs(f.z-g.z)>4.65)continue;
        if(b.id<=6&&hour<10.2||g.job===0&&seller||g.job===6&&seller)continue;
        const d=dist(f,g);if(d>4.65||d<.73)continue;
        const local=dist(camera,f);
        const score=d+min(local,18)*.12+(a.lastPartner===b.i?2.8:0)-(seller?2.7:news)+
          (g.intent==='market'&&seller?-1:0)+((a.i*3+b.i+pairRound)%13)*.075;
        if(score>=value||!clearSight(f,g,d)||!nav.clearLine(f.x,f.z,g.x,g.z))continue;
        if(roomAt(f.x,f.z)||roomAt(g.x,g.z))continue;
        value=score;best={a,b,kind:seller?'trade':(a.i+b.i+pairRound)%3===0?'company':'greeting'}
      }
    }
    if(best)beginPair(best.a,best.b,best.kind)
  }
  function choose(a){
    const f=a.f;
    if(a.report&&a.report===incident?.n){
      const e=incident;
      if(e.level===3&&e.lead===a){
        if(e.phase==='question')return task('question','请你说明情况',at(f.x,f.z,'问话处'),'guard');
        if(e.phase==='chase')return task('investigate','跟上去问话',targetNear(a,e,1.19,'目击处'),'guard',{run:true,pace:3.66});
        return task('searchGuard','搜查最后目击处',targetNear(a,e,.61,'最后目击处'),'guard',{run:true,pace:2.79})
      }
      return task('respond','赶往事发处',targetNear(a,a.reportPoint||e,1.65,'事发处'),'guard',{run:true})
    }
    if(a.evade>time)return task(a.panic>time?'flee':'dodge',a.panic>time?'慌忙避开':'侧身让路',a.escape,'cower',{run:true});
    if(a.yieldUntil>time&&a.sidewalk&&!(a.pursuitTask&&a.cart&&abs(f.x-a.cart.x)>1.32))
      return task('yield','给车马让路',a.sidewalk,'idle');
    if(a.pursuitTask)return a.pursuitTask;
    if(guiding(a)){
      const g=guideState;
      if(g.phase==='waiting')return task('guideWait','停步等你',at(f.x,f.z,'等候处'),'wave');
      if(g.phase==='arrived')return task('guidePoint','指给你看'+g.destination.name,at(f.x,f.z,'到达处'),'point');
      return task('guide','带你去'+g.destination.name,g.destination,'walk')
    }
    if(a.panic>time)return task('fear','躲避骚动',at(f.x,f.z,'路边'),'cower');
    if(a.drawNear>time&&a.gather)return task('witness','停步围观',a.gather,'talk');
    if(a.following||a.invite>time){
      const buddy=a.following;
      return task(buddy?'follow':'assist',buddy?'结伴同行':'循声赶来',targetNear(a,camera,1.62,'你身边'),buddy?'idle':'help',{run:dist(f,camera)>4.7})
    }
    if(a.errand&&a.errand.until>time&&!a.alert)return a.errand.task;
    if(a.pair&&a.pairGoal)return a.pairGoal;
    return routine(a)
  }
  function inspect(a){
    const f=a.f,D=dist(f,camera),speed=hypot(camera.vx||0,camera.vz||0);
    if(s.dead||D>17){a.seen=a.heard=false;return}
    const perceived=senses(a,camera,speed>4.1?9.2:speed>1.2?3.2:0);
    if(!perceived)return;
    if(guiding(a)||a.report||a.pursuitTask||a.evade>time||a.panic>time)return;
    if(speed>4.1&&D<3.85&&f.job!==3&&time-a.lastBump>2.4){
      const vx=(camera.vx||0)/speed,vz=(camera.vz||0)/speed,x=f.x-camera.x,z=f.z-camera.z;
      const forward=x*vx+z*vz;
      if(forward>.03&&abs(x*vz-z*vx)<.88&&clearSight(f,camera)){
        if(D<.91)signal('bump',camera,f);
        else{
          evade(a,camera);
          if(D<2.55&&time-a.heardAt>7){
            a.heardAt=time;speak(a,'dodge','借过，慢些走！',null,1.55,2)
          }
        }
        return
      }
    }
    if(a.hold>time||a.alert||a.following||a.pair||f.intent==='home'&&roomAt(f.x,f.z)&&hour<5)return;
    if(D<7.2){a.look={x:camera.x,z:camera.z};a.faceUntil=time+.47}
    if(a.invite>time&&D<3.3&&a.seen){a.invite=0;assist(a);return}
    if(D>5.4||!a.seen||speed>2.5||time-a.lastGreeting<32)return;
    const familiar=feeling(a),need=s.food<3||s.health<48;
    if(a.invite<=time&&((need&&(f.job===5||f.job===1||f.job===0))||
       familiar>=12&&a.gift>=0&&s.day-a.gift<=9)&&a.aid<=time){
      a.lastGreeting=time;
      if(D<3.25)assist(a);else{a.invite=time+9;a.inviteDay=s.day;redirect(a);speak(a,'help','等等，我能帮上忙。','wave',1.8,1)}
      return
    }
    if(familiar>=7&&D<4.4&&time>=a.hello){
      a.lastGreeting=time;a.hello=time+32;hold(a,1.92);
      const prior=typeof Research==='undefined'||!Research.active?null:
       Research.greeting(f,typeof localWeather==='function'?localWeather(s,hour):rain?'rain':'sun',hour,a.u);
      const gesture=prior||([2,3,8].includes(f.job)&&a.u<.31?'bow':'wave');
      const sound=language()?(familiar>=24?'老朋友，近来一切都好？':'又碰面了，慢走啊。'):
       gesture==='bow'?'向你拱了拱手。':gesture==='talk'?'笑着同你打了声招呼。':'朝你笑了笑，挥手问候。';
      speak(a,'greet',sound,gesture,1.9,1)
    }else if(f.job===0&&D<4&&f.intent==='work'&&time>6&&a.arrived){
      a.lastGreeting=time;
      speak(a,'market',language()?['看一看新到的布匹！','今日的谷子，粒粒饱满。','秤在这里，买卖公平。'][a.id%3]:'摊主朝你招了招手。','wave',2.4,1)
    }
  }
  function setPlan(a){
    const f=a.f,plan=choose(a),p=plan.goal;
    a.nextThink=time+.34+a.u*.28;
    const label=plan.key+'@'+round(p.x*2)+'/'+round(p.z*2);
    if(plan.key==='follow'||plan.key==='assist')a.nextThink=time+.22;
    if(a.planned===label&&a.goal){a.task=plan;return}
    if((plan.key==='follow'||plan.key==='assist'||plan.key==='respond')&&a.task?.key===plan.key&&
       a.goal&&dist(a.goal,p)<.96&&!a.arrived){a.task=plan;return}
    nav.release(a.goal);
    const g=guiding(a)&&plan.key==='guide'?at(p.x,p.z,p.name):nav.berth(p.x,p.z);
    if(!g){a.goal=null;a.path=null;a.planned='';return}
    a.task=plan;a.planned=label;a.goal={...g,name:p.name};
    a.progressAt=time+1.45;a.progressX=f.x;a.progressZ=f.z;
    a.path=null;a.index=0;a.nextPlan=0;a.arrived=false;a.blocked=0;a.dwell=0;a.avoid=null;
    if(a.hold<=time){f.intent=plan.key;f.activity=plan.activity}
  }
  function arrive(a){
    if(a.arrived)return;
    const f=a.f;
    a.arrived=true;a.dwell=time+4.2+a.v*6.3;a.path=null;a.blocked=0;info.arrivals++;
    if(a.task.key==='home')f.activity='在家歇息';
    if(a.task.key==='shelter')f.activity='檐下避雨';
    if(a.task.key==='market'&&f.job===0)f.activity='开市招客';
    if(a.task.key==='social'&&a.task.mate){
      a.look=a.task.mate.f;a.faceUntil=a.dwell;f.activity='等候街坊'
    }
  }
  // Coarse cells for local avoidance. Update each bucket immediately after a
  // move so the next pedestrian sees the new position, even at a narrow door.
  const buckets=new Map();
  const bucket=(x,z)=>floor(x/2)+128*floor(z/2);
  function reindex(a){
    const f=a.f,k=bucket(f.x,f.z);
    if(k===a.bucket)return;
    if(a.bucket!==undefined)buckets.get(a.bucket)?.delete(a);
    if(!buckets.has(k))buckets.set(k,new Set());
    buckets.get(k).add(a);a.bucket=k
  }
  function crowd(a,x,z,radius=.65,collect=false){
    const k=bucket(x,z);let hit=null;
    for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++){
      const group=buckets.get(k+i+j*128);if(!group)continue;
      for(const b of group){
        if(a===b)continue;
        const f=b.f,u=x-f.x,v=z-f.z;
        if(abs(u)>=radius||abs(v)>=radius||u*u+v*v>=radius*radius)continue;
        if(!collect)return b;
        hit??=new Set();
        for(let dx=-1;dx<=1;dx++)for(let dz=-1;dz<=1;dz++)hit.add(nav.key(f.x+.5*dx,f.z+.5*dz))
      }
    }
    return hit
  }
  function validate(a){
    const f=a.f;
    if(nav.legal(f.x,f.z)&&!crowd(a,f.x,f.z,.61)){a.validated=true;return}
    const old={x:f.x,z:f.z};
    // Used only on initial spawn, an invalid import or a newly built object.
    for(let i=1;i<=14;i++){
      const n=8*i;
      for(let j=0;j<n;j++){
        const x=old.x+.35*i*sin(j*tau/n),z=old.z+.35*i*cos(j*tau/n);
        if(!nav.free(x,z)||crowd(a,x,z,.68)||!nav.legal(x,z))continue;
        f.x=x;f.z=z;info.repairs++;a.validated=true;reindex(a);redirect(a);return
      }
    }
  }
  function stand(a){
    const f=a.f;
    f.walking=false;
    if(time<a.poseUntil){f.pose=a.gesture;return}
    if(a.panic>time)f.pose='cower';
    else if(a.report)f.pose='guard';
    else if(a.hold>time)f.pose='talk';
    else if(a.arrived){
      f.pose=a.task.pose;
      if(a.task.key==='social'&&a.task.mate&&!a.pair){
        const other=a.task.mate.f;
        if(dist(f,other)<2.7&&clearSight(f,other))f.rot=face(f,other);
        f.pose='idle'
      }
    }else f.pose='idle'
  }
  function blocked(a,dt){
    a.blocked+=dt;stand(a);
    if(a.blocked<.58)return;
    const f=a.f;
    if(a.goal&&dist(f,a.goal)<1.26&&!a.report&&!a.following&&!guiding(a)){arrive(a);return}
    a.avoid=crowd(a,f.x,f.z,1.78,true)||new Set();
    a.avoid.add(nav.key(camera.x,camera.z));a.path=null;a.nextPlan=time+.08+.16*a.u;
    a.blocked=0;a.unreachable++;info.reroutes++;
    if(a.unreachable>=4&&!guiding(a)){
      a.unreachable=0;a.cycle++;
      const task=a.task,base=task.goal,ang=a.k*.01+a.cycle*1.8;
      const alt=nav.berth(base.x+sin(ang)*1.55,base.z+cos(ang)*1.55,a.avoid);
      if(alt){nav.release(a.goal);a.goal={...alt,name:base.name};a.nextThink=time+2.3}
    }
  }
  function yieldStep(a,dt){
    const f=a.f,m=a.cart;
    if(!m||a.yieldUntil<=time)return false;
    const across=f.x-m.x,forward=(f.z-m.z)*m.dir;
    if(forward< -1.86||forward>9.2)return false;
    if(abs(across)>1.34){
      f.walking=false;f.pose='idle';f.gaze=0;f.rot=face(f,m.horse);
      f.intent='yield';f.activity='等车马经过';return true
    }
    // At the horse's nose, A* for a long route could point back into the
    // shafts. Walk laterally first, then resume the ordinary route. Bend
    // around a stalled pedestrian without cutting into the team.
    const side=abs(across)>.16?Math.sign(across):(a.sidewalk.x>m.x?1:-1);
    const amount=(1.35+.32*a.u)*dt,d=dist(f,camera);
    const preferred=side*(.5*PI);
    for(const bias of [0,-.45,.45,-.94,.94,-1.45,1.45,-1.82,1.82,-2.29,2.29,PI]){
      const h=preferred+bias*side*m.dir;
      const x=f.x+amount*sin(h),z=f.z+amount*cos(h);
      if(vehicleBlock&&vehicleBlock(x,z,f))continue;
      if((z-m.z)*m.dir<forward&&forward<4.76&&abs(x-m.x)<1.21)continue;
      if(hypot(x-camera.x,z-camera.z)<min(.70,d)||crowd(a,x,z)||!nav.legal(x,z))continue;
      f.x=x;f.z=z;f.rot=angle(h);f.walking=true;f.pose='walk';
      f.stride=(f.stride+amount*5.2/(f.tall||1))%tau;
      a.movedAt=time;info.steps++;reindex(a);return true
    }
    return false
  }
  function advance(a,dt){
    const f=a.f,p=a.task;
    if(guiding(a)&&time<guideState.depart&&guideState.phase==='walking'){
      const g=guideState,u=clamp((time-g.started)/.52,0,1);
      f.rot=angle(g.turnFrom+angle(g.turnTo-g.turnFrom)*u*u*(3-2*u));
      f.pose='wave';f.walking=false;f.gaze=0;return
    }
    if(guiding(a)&&(guideState.phase==='waiting'||guideState.phase==='arrived')){
      const atEnd=guideState.phase==='arrived';
      f.walking=false;f.rot=face(f,atEnd?guideState.point:camera);f.gaze=0;
      f.pose=atEnd?'point':time<a.poseUntil?'wave':'idle';return
    }
    if(a.pair){
      const pair=a.pair,other=pair.a===a?pair.b:pair.a;
      if(pair.phase==='converse'||pair.phase==='approach'&&a===pair.a){
        f.walking=false;f.rot=face(f,other.f);f.gaze=0;
        f.pose=pair.phase==='approach'?'wave':a.pairPose;return
      }
      if(pair.phase==='walking'&&dist(f,other.f)>1.98&&dist(f,a.pairGoal.goal)<dist(other.f,other.pairGoal.goal)-.62){
        f.walking=false;f.pose='idle';f.rot=face(f,other.f);return
      }
    }
    if(!p||!a.goal||a.hold>time||a.waitUntil>time||dt<=0){stand(a);return}
    if(p.key==='yield'&&yieldStep(a,dt))return;
    const d=dist(f,camera);
    if(a.invite>time&&d<2.82&&clearSight(f,camera)){a.invite=0;assist(a);stand(a);return}
    if(a.following&&d<2.21&&clearSight(f,camera)){stand(a);f.rot=face(f,camera);return}
    // A passer-by will pause for someone standing directly in their path,
    // then walk around them instead of being held indefinitely by proximity.
    if(!p.run&&!a.pair&&!a.pursuitTask&&!guiding(a)&&p.key!=='yield'&&!a.following&&a.seen&&d<2.45&&hypot(camera.vx||0,camera.vz||0)<.65&&
       time>a.waitUntil+5&&a.panic<=time){
      a.waitUntil=time+1.17+a.u*.61;f.rot=face(f,camera);stand(a);return
    }
    if(!a.arrived&&dist(f,a.goal)<(p.fixed?.36:.27))arrive(a);
    if(!a.arrived&&time>=a.progressAt){
      // A blocked person can still take lots of tiny lateral steps while
      // making no net progress. Mark moving neighbours in the next search.
      if(hypot(f.x-a.progressX,f.z-a.progressZ)<.48&&a.path){
        a.blocked=.6;blocked(a,0);
      }
      a.progressAt=time+1.41;a.progressX=f.x;a.progressZ=f.z
    }
    if(a.arrived){
      stand(a);
      if(time>=a.dwell&&p.patrol){
        a.cycle++;a.nextThink=0;a.dwell=Infinity
      }
      return
    }
    if(!a.path){
      if(time<a.nextPlan||searchBudget<=0&&!guiding(a)){stand(a);return}
      searchBudget--;
      a.path=nav.path(f,a.goal,a.avoid);a.avoid=null;a.index=0;
      if(!a.path){
        a.nextPlan=time+1.6+a.u;a.unreachable++;
        if(a.unreachable>1&&!guiding(a)){
          a.unreachable=0;a.cycle++;
          const alternate=nav.berth(a.goal.x+2.65*sin(a.k+a.cycle*1.57),a.goal.z+2.65*cos(a.k+a.cycle*1.57));
          if(alternate){nav.release(a.goal);a.goal={...alternate,name:p.goal.name};a.nextThink=time+4.8}
        }
        stand(a);return
      }
    }
    while(a.index<a.path.length-1&&dist(f,a.path[a.index])<.21)a.index++;
    const point=a.path[a.index],dx=point.x-f.x,dz=point.z-f.z,len=hypot(dx,dz);
    if(len<.025){a.path=null;stand(a);return}
    const run=p.run||p.key==='shelter'&&rain&&a.w>.52;
    const pace=run?(p.pace||(p.key==='dodge'?3.45:2.84+a.v*.65)):p.key==='guide'?(guideState?.paceSample?.pace??(1.48+.18*a.u)):a.pair?.phase==='walking'?a.pair.pace:a.pace;
    // Do not apply the prediction to an emergency, an escort or someone
    // already clearing the lane. Their existing safety constraints win.
    if(!run&&!a.pair&&!guiding(a)&&!a.report&&!a.pursuitTask&&!a.following&&p.key!=='yield'&&
       a.model.track&&time-a.model.track.t<=.64){
      const m=a.model,last=m.choice;
      if(!last||last.kind!=='road'||last.t<m.track.t||time-last.t>.28){
        const decision=StreetModel.road(m,time,f,{x:dx/len,z:dz/len},pace,a.u);
        if(decision){
          StreetModel.select(m,decision);info.streetPredictions++;
          if(decision.action!=='cross'){
            if(a.roadPause<=time)info.roadHolds++;
            a.roadPause=time+(decision.action==='pause'?.31:.44);
            a.look={x:m.track.x,z:m.track.z};a.faceUntil=a.roadPause;
          }else a.roadPause=0
        }else a.roadPause=0
      }
      if(time<a.roadPause){
        f.activity='看车等候';f.walking=false;f.pose='idle';
        if(a.look)f.rot=face(f,a.look);
        a.progressAt=time+1.42;
        return
      }
    }
    if(f.activity==='看车等候')f.activity=p.activity;
    const step=min(len,dt*pace),heading=atan2(dx,dz);
    let moving=false;
    for(const off of [0,.56,-.56,1.04,-1.04,1.58,-1.58]){
      const angle=heading+off;
      const x=f.x+step*sin(angle),z=f.z+step*cos(angle);
      if(!nav.free(x,z)&&nav.free(f.x,f.z))continue;
      const toPlayer=hypot(x-camera.x,z-camera.z);
      if(toPlayer<.705&&toPlayer<=d+.00001)continue;
      if(crowd(a,x,z)||vehicleBlock&&vehicleBlock(x,z,f)||!nav.legal(x,z))continue;
      f.x=x;f.z=z;f.rot=atan2(sin(angle),cos(angle));f.walking=true;
      f.pose=run?'run':'walk';f.stride=(f.stride+step*(run?3.85:5.2)/(f.tall||1))%tau;
      if(abs(off)<1.1){a.blocked=0;a.unreachable=0}else a.blocked+=dt;
      moving=true;a.movedAt=time;info.steps++;reindex(a);break
    }
    if(!moving||a.blocked>.58)blocked(a,dt)
  }
  // Re-seed occupants only after world.update has committed the new name,
  // traits and job. Their physical place in the crowd and household berth
  // stay stable. Contact records in Sim are intentionally never rewritten.
  function populationChanged(changedIds=[],maturedIds=[]){
    const changed=new Set(changedIds),matured=new Set(maturedIds);
    if(!changed.size&&!matured.size)return;
    if(guideState&&changed.has(guideState.a.f.id))endGuide('时过境迁，带路的街坊已经离开。',false);
    recollections?.populationChanged(changedIds);
    const affected=new Set([...changed,...matured]);
    for(const a of all)if(affected.has(a.f.id))engage(a.f);
    for(let j=inbox.length-1;j>=0;j--)if(affected.has(inbox[j].id))inbox.splice(j,1);
    // A linked pair, social plan, or investigation may still reference an
    // outgoing agent. Release these references before replacing a slot.
    for(const a of all){
      if(a.task?.mate&&changed.has(a.task.mate.f.id)){
        a.look=null;a.faceUntil=0;redirect(a)
      }
      if(a.lastPartner>=0&&changed.has(all[a.lastPartner]?.f.id))a.lastPartner=-1
    }
    for(const id of affected){
      const old=people.get(id);
      if(!old)continue;
      const f=old.f;
      if(changed.has(id)){
        nav.release(old.goal);
        if(old.bucket!==undefined)buckets.get(old.bucket)?.delete(old);
        if(incident){
          incident.known.delete(old);incident.guards.delete(old);
          if(incident.victim===old)incident.victim=null;
          if(incident.lead===old){incident.lead=null;incident.phase=null}
          if(!incident.known.size)incident=null
        }
        const rot=f.rot;
        const a=add(f,old.i);
        a.home=old.home;a.homeSlot=old.homeSlot;
        a.wetAt=time+a.v*.9;a.pairAfter=time+1.5+a.u;
        a.validated=old.validated;f.rot=rot;
        f.currentPose=f.previousPose='idle';f.changed=time;delete f.clueUntil;
        if(active&&!away)reindex(a);
        const plan=choose(a);
        f.activity=plan.activity;f.intent=plan.key;
        status(a)
      }else{
        // Growing up is the same person. Keep their friendships, memories,
        // alerts and each previous decision, but discard child-specific jobs.
        const a=old;
        a.k=f.seed>>>0;a.pace=.92+.44*a.u+(f.job===6?.19:0);
        f.tall=f.traits?.tall??f.tall;f.stride=0;
        a.meal=null;a.cover=null;a.cycle=0;a.waitUntil=0;
        if(!a.report&&!a.alert&&!a.pursuitTask){
          a.hold=a.poseUntil=a.speech=0;f.line='';f.pose='idle';f.walking=false
        }
        redirect(a);
        const plan=choose(a);
        f.activity=plan.activity;f.intent=plan.key;status(a)
      }
    }
    if(incident?.level===3&&!incident.lead&&incident.guards.size)investigate(incident)
  }
  // Short gestures use real seconds, yet an explicit jump of many days
  // can happen between two frames. Preserve reactions just created by the
  // action that advanced the date, and a normal crossing of midnight.
  let lastCalendarDay=s.day;
  function expireVisits(){
    const elapsedDays=s.day-lastCalendarDay;
    if(elapsedDays===0)return;
    lastCalendarDay=s.day;
    for(const a of all){
      if(a.aid&&s.day-(a.aidDay??s.day)>1)a.aid=0;
      if(a.invite&&s.day-(a.inviteDay??s.day)>1){a.invite=0;redirect(a)}
      if(elapsedDays>1){
        a.asked=null;a.askedUntil=0;a.errand=null;a.waitUntil=0;
        a.look=null;a.faceUntil=0;a.yieldUntil=0;a.cart=null;a.sidewalk=null;
        a.lastGreeting=-80;a.hello=0;a.lastBump=-10;
        if(a.holdDay!==s.day){a.hold=0;a.poseUntil=0}
        if(a.lineDay!==s.day){
          a.f.line='';a.speech=0;a.f.pose='idle';
          a.f.walking=false;a.f.gaze=0
        }
        redirect(a)
      }else if(a.speech&&s.day-(a.lineDay??s.day)>1){
        a.f.line='';a.speech=0;a.hold=0;a.poseUntil=0;redirect(a)
      }
    }
    if(elapsedDays>1){
      for(const pair of pairs)endPair(pair);
      inbox.length=0;
      if(incident){
        for(const a of incident.known)clearIncident(a);
        incident=null;info.resolved++
      }
    }
  }
  // The player's death or completion can open a blocking results dialog
  // before the next frame. No active alarm or escort should survive that
  // transition in the saved snapshot. Preserve each person's memories.
  let ended=false;
  function endContacts(){
    if(ended||!s.dead&&s.day<Sim.END)return;
    ended=true;inbox.length=0;
    if(guideState)endGuide('这次行旅已经结束。',false);
    for(const a of all){
      if(!a.following&&!a.alert&&!a.report&&!a.invite&&a.panic<=time&&a.evade<=time)continue;
      if(a.following)recollections?.dismiss(a.f);a.following=false;a.invite=0;
      clearIncident(a)
    }
    incident=null
  }
  function tick({camera:cam,t=0,hour:local=9,photo=null,rain:wet=0,manualJump=false}){
    if(!validPos(cam))return;
    endContacts();
    // Portrait sessions don't advance the physical world or consume animation
    // time. Only the subject faces the close camera during a conversation.
    if(photo){
      const a=find(photo);if(a){engage(photo);a.f.rot=face(a.f,cam);a.f.gaze=0;a.f.walking=false;a.f.pose='talk'}
      previous=t;return
    }
    const dt=previous===null?0:clamp(t-previous,0,.09);
    previous=t;camera=cam;hour=wrap(local);time+=dt;
    expireVisits();
    const next=s.day*24+hour;
    if(manualJump&&guideState)endGuide('时辰已过，这趟带路就到这里。',false);
    updateGuide(cam,next);
    sampleGuidePace(guideState,cam);
    // Calendar acceleration can cross hours every frame. Coalesce such
    // changes without building a backlog of journeys or teleporting anyone.
    const jump=manualJump||clock!==null&&abs(next-clock)>1.25&&time>=nextJump;
    if(jump)nextJump=time+.68;
    clock=next;
    if(!nearTown(cam)){
      if(!away){
        inbox.length=0;for(const pair of pairs)endPair(pair);
        for(const a of all){
          a.f.walking=false;a.f.pose='idle';a.f.line='';if(a.following)recollections?.dismiss(a.f);a.following=false;a.invite=0;
          a.alert=0;a.report=0;a.panic=0;a.evade=0;a.drawNear=0;a.errand=null
        }
        incident=null;away=true
      }
      info.remoteTicks++;return
    }
    if(folks.length>all.length)for(let i=all.length;i<folks.length;i++)add(folks[i],i);
    const changed=nav.rebuild(),raining=wet===true||wet==='rain'||wet>.1,weatherChanged=rain!==raining;
    rain=raining;searchBudget=max(2,Math.ceil(all.length/28));
    if(!active||away||jump||changed||weatherChanged){
      if(changed||weatherChanged||jump)shelterUse.clear();
      if(changed||weatherChanged||jump)for(const pair of pairs)endPair(pair);
      if(jump){info.dayJumps++;inbox.length=0}
      if(jump&&incident)calm();
      for(const a of all){
        if(changed||!a.validated){reindex(a);validate(a)}
        if(changed||jump||away)redirect(a);
        if(jump||away){a.model=StreetModel.create();a.roadPause=a.scanAt=0;a.cover=null}
        if(changed||weatherChanged||a.wetAt===undefined){
          a.cover=null;a.wetAt=time+a.v*1.74;
          a.nextThink=0
        }
        if(jump){
          a.cycle=0;a.nextThink=0;a.evade=0;a.panic=0;
          if(!a.following&&a.hold<time)a.invite=0
        }
      }
      active=true;away=false
    }
    respond();
    socialTick();
    const sense=time>=nextSense;if(sense)nextSense=time+.089;
    turn=all.length?(turn+1)%all.length:0;
    for(let i=0;i<all.length;i++){
      const a=all[(turn+i)%all.length],f=a.f;
      if(a.following&&(dist(f,cam)>21||abs(cam.x)>63||abs(cam.z)>63||s.dead)){
        recollections?.dismiss(a.f);a.following=false;redirect(a);
        if(!s.dead)speak(a,'farewell','我只送到这里。前面的路，你多保重。','wave',2.7,2)
      }
      if(a.speech<=time)f.line='';
      StreetModel.observeRain(a.model,time,rain);
      if(sense||!a.task)inspect(a);
      if(time>=a.nextThink||!a.task){
        setPlan(a);
        if(a.task&&time>=a.hold){
          const resumed=f.intent!==a.task.key;
          f.intent=a.task.key;
          if(!a.arrived||resumed)f.activity=a.task.activity
        }
        status(a)
      }
      advance(a,dt);
      if(!f.walking&&a.drawNear>time&&a.arrived&&incident){f.rot=face(f,incident);a.look=incident;a.faceUntil=a.drawNear}
      const look=!a.pair&&a.faceUntil>time?a.look:null;
      if(look&&!f.walking&&a.hold>time&&!(guiding(a)&&time<guideState.depart))f.rot=face(f,look);
      const checking=guiding(a)&&guideState.phase==='walking'&&guideState.scan&&time-guideState.glanced<.59;
      const desired=checking?.86*guideState.scan:look?clamp(angle(face(f,look)-f.rot),-.86,.86):0;
      f.gaze+=(desired-f.gaze)*min(1,dt*7.8);
      if(a.speech<=time&&a.hold<=time&&a.arrived&&a.task&&
         ['与你交谈','交接钱粮','主动相助','指路','听完解释','向你道谢','接受赔礼','向你回礼','劝街坊散去','侧身让路'].includes(f.activity))f.activity=a.task.activity
    }
  }
  function save(){
    endContacts();
    const mm=n=>round(n*1000)||0;
    const people=all.map(a=>{
      const f=a.f;
      const stamp=joined(f)>0&&(a.following||a.alert)&&a.stamp<joined(f)?s.day:a.stamp;
      return [f.id,mm(f.x),mm(f.z),clamp(mm(angle(f.rot)),-3141,3141),a.memory,stamp,a.opinion,
        a.gift,+a.following,round(f.stride*1000),a.alert,clamp(round((a.panic-time)*10),0,600)]
    });
    const packet={v:1,people};
    if(incident)packet.alarm=[mm(incident.x),mm(incident.z),incident.level,clamp(round((incident.expires-time)*10),1,600)];
    return packet
  }
  function restore(data){
    if(data===undefined){if(guideState)endGuide('读档后须重新请街坊带路。',false);return true}
    if(!validResidentSave(data,s.day,s.config.seed))return false;
    const ready=[];
    for(const row of data.people){
      const [id,x,z,rot,memory,stamp,opinion,gift,following,stride,alert,fear]=row;
      if(stamp>s.day||gift>s.day)return false;
      const a=people.get(id);
      if(!a)continue;
      const since=joined(a.f),old=a.f.generation>0&&stamp<since;
      ready.push({a,x:x/1000,z:z/1000,rot:rot/1000,memory:old?0:memory,stamp:old?-1:stamp,
        opinion:old?0:opinion,gift:old||gift<since?-1:gift,following:!old&&!!following,
        stride:old?0:stride/1000,alert:old?0:alert,fear:old?0:fear/10})
    }
    if(guideState)endGuide('读档后须重新请街坊带路。',false);
    for(const pair of pairs)endPair(pair);
    buckets.clear();inbox.length=0;active=false;away=false;incident=null;ended=false;lastCalendarDay=s.day;
    const alarm=data.alarm;
    if(alarm)incident={x:alarm[0]/1000,z:alarm[1]/1000,n:++serial,level:alarm[2],reason:'bump',victim:null,
      known:new Set(),guards:new Set(),next:time,expires:time+alarm[3]/10,again:time+1,dispatch:time+.8,arrived:0,curious:0};
    for(const a of all){a.bucket=undefined;a.validated=false;a.f.pursuit='';a.pursuitTask=null;redirect(a)}
    for(const row of ready){
      const {a,x,z,rot,memory,stamp,opinion,gift,following,stride,alert,fear}=row;
      // A restore is not a new encounter. Leave the latest event intact
      // until normal perception has resumed after a short settling period.
      a.lastGreeting=time-27;
      Object.assign(a,{memory,stamp,opinion,gift,following,alert:incident?alert:0,panic:time+fear,report:0});
      Object.assign(a.f,{x,z,rot,stride,walking:false,pose:fear?'cower':'idle',line:''});status(a);
      if(incident&&alert){
        incident.known.add(a);a.lastReport=incident.n;
        if(memory===5)incident.victim=a;
        if(a.f.job===3&&incident.guards.size<(incident.level>=2?2:1)){
          a.report=incident.n;a.reportPoint={x:incident.x,z:incident.z};incident.guards.add(a)
        }
      }
    }
    if(incident&&!incident.known.size)incident=null;
    if(incident?.level===3){
      const e=incident;
      // A legacy grade-three alarm can lack a prior lead. Start those at
      // the reported location. Re-test actual sight on the first live tick.
      const lead=[...e.known].filter(a=>a.f.job===3&&[34,35,36].includes(a.memory))
        .sort((a,b)=>dist(a.f,e)-dist(b.f,e))[0];
      if(lead){
        if(!e.guards.has(lead)&&e.guards.size>=2){
          const old=[...e.guards].at(-1);old.report=0;e.guards.delete(old)
        }
        e.guards.add(lead);lead.report=e.n;e.lead=lead;e.phase=phaseFor(lead);
        e.searchFacing=lead.f.rot;e.scanSince=time
      }
    }
    endContacts();return true
  }
  function stats(){
    const tally={};
    for(const a of all)tally[a.f.intent]=(tally[a.f.intent]||0)+1;
    return {...info,guide:guideStateInfo(),guideEnd:guideEndAt>time?guideEnd:'',total:all.length,pairs:pairs.size,moving:all.filter(a=>a.f.walking).length,arrived:all.filter(a=>a.arrived).length,
      followers:all.filter(a=>a.following).length,alert:incident?.level||0,responding:incident?.guards.size||0,
      witnessesNow:incident?.known.size||0,investigation:details(),tally}
  }
  // The lost-property scene can request a short errand or a gesture but
  // cannot move a person through the world. All routes still go through A*.
  function property(action,f,p){
    const a=find(f);
    if(!a||s.dead||a.pursuitTask)return false;
    if(guiding(a)){
      // Passers-by do not abandon an escort to help with an unrelated
      // errand. The owner must still be able to receive the item in person.
      if(action!=='called'&&action!=='thanks')return false;
      endGuide('商贩要先认领货囊，这趟带路就到这里。',false)
    }
    endPair(a.pair);
    const actor=a.f,available=!a.alert&&!a.following&&a.panic<=time&&a.evade<=time;
    const gesture=(line,pose,duration,priority=0)=>{
      if(!available)return false;
      if(validPos(p))hold(a,duration,p);
      speak(a,'property',line,pose,duration,priority);return true
    };
    if(action==='stop'){a.errand=null;redirect(a);return true}
    if(action==='search'||action==='retrieve'){
      if(!available||!validPos(p)||!nav.bounds(p.x,p.z))return false;
      const seek=action==='search';
      const goal=seek?at(p.x,p.z,'找寻货囊'):targetNear(a,p,1.58,'领回货囊');
      a.errand={until:time+(seek?6.1:13.4),task:task(action,seek?'低头寻找货囊':'赶来认领货囊',goal,seek?'work':'give',{run:!seek&&dist(actor,p)>5})};
      actor.intent=action;actor.activity=a.errand.task.activity;
      a.nextThink=0;return true
    }
    if(action==='lost'){
      if(available){actor.intent='search';actor.activity='寻找货囊'}
      return gesture('谁见过我的货囊？上头缝着我的名字。','help',2.5,2)
    }
    if(action==='look')return gesture('刚才有人从这儿经过，我也帮你找找。','point',2.1,0);
    if(action==='saw'){
      remember(a,19);return gesture('那货囊是摊主的，正找着呢。','point',2.2,0)
    }
    if(action==='called'){
      remember(a,23,1);
      return gesture('听到了，我这就来！','wave',1.3,1)
    }
    if(action==='late'){
      remember(a,22,-6);status(a);
      return gesture('那是人家的货囊，请你还给失主。','help',2.6,1)
    }
    if(action==='thanks'){
      a.errand=null;redirect(a);remember(a,20,18);a.gift=s.day;a.aid=time+40;a.aidDay=s.day;status(a);
      actor.intent='talk';actor.activity='向你道谢';
      return gesture('这就是我的货囊！多谢你送回来，日后有事来找我。','bow',3.5,0)
    }
    if(action==='returned'){
      const saw=a.memory===19||a.memory===22;
      remember(a,21,saw?7:3);status(a);
      return gesture(saw?'我就说你是替人保管。好心人！':'货囊找回来了，真好。','wave',1.9,0)
    }
    return false
  }
  // Dynamic obstacles are passed by the optional carriage scene. Drivers
  // always wait for a gap. Pedestrians keep their jobs and resume them when
  // the last axle has passed, with a short individual delay.
  let vehicleBlock=null;
  function traffic(vehicles,blockedByCart){
    vehicleBlock=vehicles.length?blockedByCart:null;
    if(!active||away)return;
    if(!vehicles.length){
      for(const a of all)if(a.model.track)StreetModel.observe(a.model,time,null);
      return
    }
    for(const a of all){
      const f=a.f;
      if(time>=a.scanAt){
        a.scanAt=time+.16;
        let nearest=null,range=15;
        for(const m of vehicles){
          const d=dist(f,m);
          if(d<range&&perceive(f,m).seen){range=d;nearest=m}
        }
        // Only the last visible axle sample is passed to the learner.
        // The physical system below remains the final contact backstop.
        StreetModel.observe(a.model,time,nearest&&{id:nearest.id,x:nearest.x,z:nearest.z})
      }
      for(const m of vehicles){
        const dx=f.x-m.x,z=(f.z-m.z)*m.dir;
        if(abs(dx)>2.74||z< -2.4||z>8.4)continue;
        if(a.pursuitTask&&abs(dx)>1.32){
          if(a.yieldUntil>time){a.yieldUntil=0;redirect(a)}
          continue
        }
        if(a.yieldUntil>time&&a.vehicle===m.id&&a.sidewalk){
          a.yieldUntil=time+.78+.44*a.v;
          if(abs(dx)>1.25||time<a.trySide)break
        }
        if(abs(dx)>1.36||z< -1.3||a.panic>time||a.evade>time)continue;
        if(a.report&&abs(dx)>1.15)continue;
        if(a.hold>time&&z>5)continue;
        const side=dx<-.09?-1:dx>.09?1:a.u>.5?1:-1;
        let best=null,value=Infinity;
        for(const sign of [side,-side]){
          if(z<4.1&&sign!==side)continue;
          for(const offset of [0,.83,-.83,1.72,-1.72,2.6,-2.6]){
            const x=m.x+sign*(1.55+.41*a.w),p=f.z+offset;
            if(!nav.free(x,p)||crowd(a,x,p,.81)||hypot(camera.x-x,camera.z-p)<.89)continue;
            const cost=abs(offset)+(sign===side?0:.94)+(nav.clearLine(f.x,f.z,x,p)?0:2.5);
            if(cost<value){value=cost;best=at(x,p,'路旁')}
          }
        }
        if(!best)best=at(m.x+side*1.75,f.z,'路旁');
        endPair(a.pair);
        if(a.vehicle!==m.id||!(a.yieldUntil>time))info.yields++;
        a.cart=m;a.vehicle=m.id;a.sidewalk=best;a.yieldUntil=time+1.28+a.u*.4;
        a.trySide=time+1.7;a.waitUntil=0;a.nextThink=0;
        if(z<5.1&&a.hold>time&&!a.report)a.hold=0;
        a.look=m.horse;a.faceUntil=time+.72;
        break
      }
    }
  }
  // A scene can request movement, never assign a position. Transient chase
  // roles are re-established from the pursuit save separately from memories.
  function pursuit(role,f,p,options={}){
    const a=find(f);
    if(!a)return false;
    const actor=a.f;
    if(guideState&&['runner','owner','guard'].includes(role))endGuide('街坊正在追赶失物，这趟带路先停下。',false);
    if(role==='release'){
      if(!actor.pursuit&&!a.pursuitTask)return false;
      actor.pursuit='';a.pursuitTask=null;a.hold=0;a.poseUntil=0;a.speech=0;
      actor.line='';actor.walking=false;actor.pose='idle';a.waitUntil=0;redirect(a);
      const plan=choose(a);actor.intent=plan.key;actor.activity=plan.activity;status(a);
      return true
    }
    if(role==='result'){
      const {memory,opinion=0,line,pose='talk',activity='停步交谈'}=options;
      if(memory)remember(a,memory,opinion);
      if(memory===25||memory===26||memory===27){a.gift=s.day;a.aid=time+35;a.aidDay=s.day}
      status(a);
      if(line&&validPos(p)){
        actor.intent='talk';actor.activity=activity;hold(a,2.75,p);
        speak(a,'pursuit',line,pose,2.75,0)
      }
      return true
    }
    if(!validPos(p)||a.following||!nav.bounds(p.x,p.z))return false;
    endPair(a.pair);
    const initial=actor.pursuit!==role;
    if(initial){
      redirect(a);a.waitUntil=0;a.panic=0;a.evade=0;a.drawNear=0;
      a.hold=0;a.faceUntil=0;a.poseUntil=0;a.invite=0;a.speech=0;actor.line='';
      actor.pursuit=role
    }
    if(role==='witness'){
      if(initial){
        hold(a,1.78+a.v,p);actor.intent='witness';actor.activity='指认逃跑方向';
        speak(a,'pursuit','往北门那头跑了！','point',1.95,0);
        a.pursuitTask=task('witness','指认逃跑方向',at(actor.x,actor.z,'街头'),'point')
      }
      return true
    }
    const runner=role==='runner',guard=role==='guard';
    const key=runner?'escape':guard?'pursue':'recover';
    const activity=runner?'抱着布匹逃跑':guard?'追赶拿走布匹的人':'追寻失窃的布匹';
    const goal=at(p.x,p.z,runner?'北门外':'逃跑者身旁');
    const fresh=initial||!a.pursuitTask||dist(a.pursuitTask.goal,goal)>.51;
    if(fresh){
      a.pursuitTask=task(key,activity,goal,runner?'cower':guard?'guard':'help',
        {run:true,pace:runner?3.48:guard?4.45:2.42});
      a.nextThink=0;
      if(a.yieldUntil<=time||!a.yieldUntil){
        actor.intent=key;actor.activity=activity
      }
    }
    if(initial&&options.line){
      hold(a,options.delay??.66,p);
      speak(a,'pursuit',options.line,guard?'guard':runner?'idle':'help',options.delay??.66,options.silent?0:2)
    }
    return true
  }
  return {tick,signal,describe,poll,save,restore,stats,perceive,property,traffic,pursuit,
    populationChanged,engage,guide,guideOption,stopGuide,relation:f=>relation(find(f))}
}
