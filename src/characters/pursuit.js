'use strict';
// An opt-in street encounter. This module never writes a transform, moves
// the camera, grants resources or uses the replay RNG. The resident manager
// owns each body and validates every actual step against the ward and carts.
function makePursuit({folks,s,residents,collides,river,canSee}){
  const {abs,min,max,hypot,sin,cos,ceil,round}=Math;
  const byId=new Map(folks.map(f=>[f.id,f])),post={x:1.35,z:-7.1,name:'北市布摊'};
  const route=[[1.38,-12.25],[1.55,-18.5],[.75,-24],[.92,-31.8],[4.5,-34.4],[16.8,-35.2],[21.5,-43.7]]
    .map(([x,z])=>({x,z,name:'北门外'}));
  const distance=(a,b)=>hypot(a.x-b.x,a.z-b.z);
  const point=(a,name=a.name)=>({x:a.x,z:a.z,name});
  const valid=p=>p&&Number.isFinite(p.x)&&Number.isFinite(p.z);
  const open=()=>s.config.environment!=='山林'&&!s.dead&&s.day<Sim.END;
  const witnessSet=new Set(),guards=[];
  const state={phase:'inactive',mode:'watch',reason:'',day:0,elapsed:0,leg:0,called:false,trail:0};
  const role=(name,f,p,opts)=>residents.pursuit(name,f,p,opts);
  let runner=null,owner=null,last=null,lastCam=null,cam=null,known=point(post),nextSearch=0,nextMove=0,
    nextEscort=0,nextDispatch=0,visible=false,seenAt=0,routeTarget=null,previousTime=null;
  const isActive=()=>state.phase==='running';
  const eligibility=f=>f.id!=='p0'&&f.id!=='p5'&&f.job!==6&&!residents.describe(f).following;
  const openStreet=f=>abs(f.x)<5.8&&f.z<2&&f.z> -23&&!river(f.x,f.z)&&!collides(f.x,f.z,0);
  function candidate(p){
    if(!open()||state.phase!=='inactive'||!valid(p)||distance(p,post)>14||residents.stats().alert)return null;
    const list=folks.filter(f=>openStreet(f)&&eligibility(f));
    const sellers=list.filter(f=>f.job===0&&distance(f,post)<12)
      .sort((a,b)=>(a.id==='p1'?-1:b.id==='p1'?1:distance(a,p)-distance(b,p)));
    for(const seller of sellers){
      if(distance(seller,p)>15||!canSee(seller,p)||!canSee(p,seller))continue;
      const buyers=list.filter(f=>f!==seller&&f.job!==3&&distance(f,seller)<=5.8&&canSee(f,seller)&&canSee(seller,f))
        .sort((a,b)=>(a.id==='p10'?-1:b.id==='p10'?1:distance(a,seller)-distance(b,seller)));
      if(buyers.length)return {seller,actor:buyers[0]}
    }
    return null
  }
  const canStart=p=>!!candidate(p);
  function inView(p,subject,radius=15,cosine=.35){
    if(!valid(p)||!subject)return false;
    const d=distance(p,subject);
    if(d>radius||!canSee(p,subject)||!canSee(subject,p))return false;
    if(!Number.isFinite(p.yaw)||d<.09)return true;
    const dot=((subject.x-p.x)*sin(p.yaw)-(subject.z-p.z)*cos(p.yaw))/d;
    return dot>=cosine
  }
  function canIntercept(p){
    return isActive()&&open()&&inView(p,runner,2.25,.32)&&
      (p.feet??0)<1.48&&!river(p.x,p.z)&&!collides(p.x,p.z,p.feet??0)
  }
  function nameAt(f){
    if(!f)return '';
    return state.phase!=='inactive'&&f.joinedDay>state.day?
      residentProfile(f.id,s.config.seed,s.config.era,state.day,f.founderName).name:f.name
  }
  function notice(){
    if(state.phase==='caught'){
      if(state.reason==='player')return '你当面拦下了'+nameAt(runner)+'。布匹已交还，'+nameAt(owner)+'记住了你的帮助。';
      if(state.reason==='trail')return '你一路紧跟，指明了去向。卫士截住了'+nameAt(runner)+'，布匹物归原主。';
      return '接到你的报信，巡街卫士追上了'+nameAt(runner)+'。布贩取回了货物。'
    }
    if(state.phase==='escaped'){
      if(state.reason==='left')return '你离开了街市。布贩来不及赶上，逃跑的人不见了。';
      if(state.reason==='jump')return '时辰已过，街坊早已散去。这匹布没有追回。';
      return state.reason==='timeout'?'耽搁太久，街坊已经追丢了人。':nameAt(runner)+'从北门一带走脱了。'+nameAt(owner)+'空手而归。'
    }
    if(!isActive())return '到北市布摊附近，留心摊前往来的客人。';
    if(state.called)return '卫士正赶来。追上'+nameAt(runner)+'，当面拦下或等卫士合围。';
    if(state.mode==='track')return visible?'跟住'+nameAt(runner)+'，留在十二米内，留意北门方向。':'看不见人影了。往最后目击的地点追。';
    return '有人拿走了'+nameAt(owner)+'的布匹，正往北门跑！'
  }
  function status(){
    const active=isActive(),marker=state.phase==='inactive'?point(post):active?
      point(known,visible?runner.name:'最后目击处'):null;
    return {phase:state.phase,day:state.day,mode:state.mode,reason:state.reason,
      runner:runner?.id||'',runnerName:nameAt(runner),owner:owner?.id||'',ownerName:nameAt(owner),
      guards:guards.map(f=>f.id),witnesses:[...witnessSet].map(f=>f.id),marker,notice:notice(),
      seconds:active?ceil(max(0,42-state.elapsed)):0,seen:witnessSet.size,called:state.called,
      visible:active&&visible,trail:min(1,state.trail/3.5)}
  }
  function observe(p){
    visible=inView(p,runner);
    if(visible){known=point(runner);seenAt=state.elapsed}
  }
  function witnesses(){
    if(witnessSet.size>=12)return;
    for(const f of folks){
      if(witnessSet.size>=12)break;
      if(f===runner||f===owner||f.job===3||witnessSet.has(f)||distance(f,runner)>6.6||!eligibility(f))continue;
      const view=residents.perceive(f,runner,3.3);
      if(!view.seen&&!view.heard)continue;
      witnessSet.add(f);
      role('witness',f,runner);
      f.clueUntil=state.elapsed+1.85
    }
  }
  function target(){
    if(routeTarget&&routeTarget.leg===state.leg)return routeTarget;
    const g=route[state.leg];
    for(const [dx,dz] of [[0,0],[.5,.5],[-.5,.5],[.5,-.5],[-.5,-.5],[1.2,0],[0,1.2]]){
      const x=g.x+dx,z=g.z+dz;
      if(!collides(x,z,0)&&!river(x,z))return routeTarget={x,z,leg:state.leg,name:g.name}
    }
    return g
  }
  function resume(fresh=false){
    role('runner',runner,target(),fresh?{line:'让开！',delay:.46,silent:true}:undefined);
    role('owner',owner,runner,fresh?{line:'拦一拦！那人拿了我的布！',delay:1.45}:undefined);
    for(const f of guards)role('guard',f,runner);
    if(fresh)witnesses()
  }
  function start(p){
    if(state.phase!=='inactive')return notice();
    if(!open())return s.dead||s.day>=Sim.END?'这段旅程已结束。':'这里只有山径，北市的追逐要到集镇才会出现。';
    const pair=candidate(p);
    if(!pair)return residents.stats().alert?'等眼前的骚动平息，再留意北市。':
      distance(p,post)>14?'先去北市布摊，走近些才能看清发生了什么。':'北市这会儿人少，等早市摊前有客人再来。';
    owner=pair.seller;runner=pair.actor;cam=p;lastCam=point(p);
    state.phase='running';state.day=s.day;
    while(state.leg<3&&runner.z<route[state.leg].z+1.2)state.leg++;
    known=point(owner);observe(p);resume(true);
    return notice()
  }
  function dispatch(p,automatic=false){
    if(state.called)return '已经有人去请卫士了。';
    if(!automatic&&!visible&&state.elapsed-seenAt>4.5&&distance(p,owner)>12)return '先找回踪迹，或走近失主再报信。';
    // A patrol behind the runner pursues, another farther north cuts across
    // the escape route. At least one must physically reach the runner.
    const candidates=folks.filter(f=>f.job===3&&eligibility(f)&&distance(f,runner)<44);
    const ahead=candidates.filter(f=>f.z<runner.z-3).sort((a,b)=>abs(a.z-runner.z+10)-abs(b.z-runner.z+10));
    candidates.sort((a,b)=>distance(a,owner)-distance(b,owner));
    const first=ahead[0]||candidates[0];
    const second=candidates.find(f=>f!==first&&distance(f,runner)>3)||candidates.find(f=>f!==first);
    if(!first)return '一时没人应声。再近些，或亲自拦下。';
    guards.push(first);if(second)guards.push(second);
    state.called=true;state.mode=automatic?'track':'call';
    for(const f of guards)role('guard',f,runner,{line:'前头的，停步！行人往两边让。',delay:.32,silent:f!==first});
    return automatic?'你跟上了。街坊已把去向告诉卫士。':'巡街卫士听见了，正在前后合围。'
  }
  function release(){
    for(const f of [owner,runner,...guards,...witnessSet])if(f){
      role('release',f);delete f.clueUntil
    }
  }
  function finish(reason){
    if(!isActive())return notice();
    const caught=reason==='player'||reason==='guard'||reason==='trail';
    state.phase=caught?'caught':'escaped';state.reason=reason;state.day=s.day;visible=false;
    if(reason==='player')state.mode='intercept';
    release();
    const activeEffort=state.called||state.trail>.45;
    const report=(f,memory,opinion,activity,line,pose='talk')=>{
      role('result',f,cam,{memory,opinion,activity,pose,line:valid(cam)&&distance(f,cam)<7?line:''})
    };
    if(caught){
      report(owner,reason==='player'?25:reason==='guard'?26:27,reason==='player'?21:16,
        '向你道谢','多亏你，货物总算保住了。','bow');
      report(runner,28,-6,'交还布匹','布还给你们，别再追了。','give');
      for(const guard of guards)report(guard,33,5,'收队','多谢你指明方向。','guard');
      for(const f of witnessSet)if(distance(f,runner)<9&&residents.perceive(f,runner,4).seen)
        report(f,29,4,'向你致意','幸好有人拦住了。','wave')
    }else{
      report(owner,activeEffort?31:30,activeEffort?2:-2,'收拾摊位',activeEffort?'劳你追这一趟了。':'出了北门，怕是追不回来了。');
      if(!activeEffort&&distance(runner,cam)<9)report(runner,32,0,'匆忙离去','')
    }
    return notice()
  }
  function act(type,p){
    if(!valid(p))return '';
    cam=p;
    if(type==='start')return start(p);
    if(!isActive()||!open())return notice();
    observe(p);
    if(type==='intercept'){
      if(!canIntercept(p))return '看向逃跑的人，走到两米左右再拦。隔墙或背对着都不行。';
      return finish('player')
    }
    if(type==='call')return dispatch(p);
    if(type==='track'){
      if(state.called)return '巡街卫士已经赶来，跟住对方，别让人走脱。';
      state.mode='track';lastCam=point(p);return '跟在后面，保持十二米内，别跟丢了。'
    }
    if(type==='watch'){
      if(state.called)return '卫士已经出发。你可以留在这里等消息。';
      state.mode='watch';state.trail=0;
      return '你退到一边，街上的人仍在追赶。'
    }
    return ''
  }
  function tick({camera,t=0,photo=null,hour=9}){
    if(!isActive()||!valid(camera))return;
    const dt=last===null?0:max(0,min(.09,t-last));last=t;
    if(photo)return;
    cam=camera;
    if(!open()||s.day-state.day>1)return finish('jump');
    const stamp=s.day*24+hour;
    if(previousTime!==null&&abs(stamp-previousTime)>2.2)return finish('jump');
    previousTime=stamp;
    if(abs(cam.x)>76||abs(cam.z)>80||distance(cam,runner)>56)return finish('left');
    state.elapsed=min(42,state.elapsed+dt);observe(cam);
    const moved=lastCam?distance(cam,lastCam):0;lastCam=point(cam);
    if(state.mode==='track'&&!state.called){
      if(visible&&distance(cam,runner)<=12&&moved>dt*.49&&moved<=dt*8+.04){
        state.trail=min(3.5,state.trail+dt);
      }else if(!visible||distance(cam,runner)>12)state.trail=max(0,state.trail-dt*.36);
      if(state.trail>=3.5&&state.elapsed>=nextDispatch){
        nextDispatch=state.elapsed+1;dispatch(cam,true)
      }
    }
    if(state.elapsed>=nextSearch){
      nextSearch=state.elapsed+.28;witnesses()
    }
    for(const f of witnessSet)if(f.pursuit==='witness'&&f.clueUntil<=state.elapsed)role('release',f);
    if(state.elapsed>=nextMove){
      nextMove=state.elapsed+.16;
      if(distance(runner,target())<1.52||state.leg<4&&runner.z<target().z-.45){
        if(state.leg===route.length-1)return finish('gate');
        state.leg++
      }
      role('runner',runner,target());
      role('owner',owner,runner);
      for(const f of guards)role('guard',f,runner)
    }
    if(state.elapsed>=nextEscort){
      nextEscort=state.elapsed+.09;
      for(const f of guards){
        if(state.elapsed>1.95&&distance(runner,f)<1.82&&canSee(runner,f)&&canSee(f,runner))
          return finish(state.mode==='track'?'trail':'guard')
      }
    }
    if(state.elapsed>=42)return finish('timeout');
  }
  function save(){
    if(state.phase==='inactive')return undefined;
    return {v:1,phase:state.phase,mode:state.mode,day:state.day,owner:owner.id,runner:runner.id,
      guards:guards.map(f=>f.id),witnesses:[...witnessSet].map(f=>f.id),leg:state.leg,
      elapsed:min(isActive()?41999:42000,round(state.elapsed*1000)),trail:round(state.trail*1000),
      called:+state.called,point:[round(known.x*1000)||0,round(known.z*1000)||0],reason:state.reason}
  }
  function restore(data){
    if(data===undefined)return true;
    if(!validPursuitSave(data,s.day,s.config.seed))return false;
    const seller=byId.get(data.owner),actor=byId.get(data.runner);
    if(!seller||seller.job!==0||!actor||data.phase==='running'&&[3,6].includes(actor.job)||
      data.guards.some(id=>byId.get(id)?.job!==3)||data.witnesses.some(id=>!byId.has(id)))return false;
    if(isActive())release();
    owner=seller;runner=actor;guards.length=0;witnessSet.clear();
    guards.push(...data.guards.map(id=>byId.get(id)));
    for(const id of data.witnesses)witnessSet.add(byId.get(id));
    Object.assign(state,{phase:data.phase,mode:data.mode,day:data.day,reason:data.reason,leg:data.leg,
      trail:data.trail/1000,elapsed:data.elapsed/1000,called:!!data.called});
    known={x:data.point[0]/1000,z:data.point[1]/1000};last=null;lastCam=null;previousTime=null;
    nextMove=nextSearch=nextEscort=nextDispatch=0;routeTarget=null;visible=false;
    if(isActive()){seenAt=state.elapsed;resume()}
    return true
  }
  return {status,canStart,canIntercept,act,tick,save,restore}
}
