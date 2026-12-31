'use strict';
// One optional local street encounter. The pouch is a quest object only:
// returning it changes personal standing. Any later favor still uses Sim.
function makeLostProperty({folks,s,residents,collides,river,canSee}){
  const byId=new Map(folks.map(f=>[f.id,f])),merchant=byId.get('p5');
  const spot={id:'lostPouch',type:'lost',name:'遗落的货囊',x:1.25,z:8.6,list:[]};
  const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
  const valid=p=>p&&Number.isFinite(p.x)&&Number.isFinite(p.z);
  const home=p=>Math.abs(p.x)<65&&Math.abs(p.z)<65;
  const open=()=>merchant&&s.config.environment!=='山林'&&!s.dead&&s.day<Sim.END;
  const visible=(cam,f,r)=>valid(cam)&&distance(cam,f)<=r&&canSee(cam,f)&&canSee(f,cam);
  const react=(what,f,p)=>residents.property(what,f,p);
  let phase='inactive',day=0,seen=new Set(),called=false,late=false;
  let now=0,last=null,marketTime=0,nextLook=0,nextCall=0,nextHint=0,step=0,picked=0;
  const points=[[1.05,9.57],[2.13,7.9],[.37,8.23],[1.49,10.07],[2.12,9.54]];
  function status(){
    const ownerName=phase==='returned'&&merchant?.joinedDay>day?
     residentProfile(merchant.id,s.config.seed,s.config.era,day,merchant.founderName).name:merchant?.name||'';
    const marker=phase==='lost'?{x:spot.x,z:spot.z,name:spot.name}:
      phase==='carried'?{x:merchant.x,z:merchant.z,name:ownerName}:null;
    const notice=phase==='lost'?'东街的商贩正在寻找货囊。':
      phase==='carried'?'袋口缝着「'+ownerName+'」的名字。找到失主当面归还。':
      phase==='returned'?ownerName+'已经取回了货囊。':'';
    return {phase,day,x:spot.x,z:spot.z,owner:'p5',ownerName,marker,witnesses:seen.size,notice,called,late}
  }
  function near(cam){
    return phase==='lost'&&open()&&visible(cam,spot,2.5)?spot:null
  }
  function canReturn(cam,f=merchant){
    const id=typeof f==='string'?f:f?.id;
    return !!(phase==='carried'&&open()&&id==='p5'&&!merchant.pursuit&&visible(cam,merchant,3.75))
  }
  function start(){
    if(!open()||phase!=='inactive'||merchant.pursuit||residents.describe(merchant).guiding)return '';
    if(collides(spot.x,spot.z,0)||river(spot.x,spot.z))return '';
    phase='lost';day=s.day;nextLook=now+1;nextHint=now+16;
    react('lost',merchant,spot);
    let helping=0;
    for(const f of folks){
      if(f===merchant||f.id==='p0'||distance(f,spot)>6.5||helping>=3)continue;
      if(residents.perceive(f,merchant,6.5).heard&&react('look',f,merchant))helping++
    }
    return '商贩'+merchant.name+'在东街丢了一只货囊，正低头四处寻找。'
  }
  function search(){
    const [x,z]=points[step++%points.length];
    react('search',merchant,{x,z});
    // One nearby neighbour checks a different side of the stall. Leave
    // p0 at the opening interaction point and do not interrupt companions.
    for(const f of folks){
      if(f===merchant||f.id==='p0'||f.job===3||distance(f,spot)>6.4)continue;
      if(!residents.perceive(f,merchant,5.4).heard)continue;
      const [u,v]=points[(step+2)%points.length];
      if(react('search',f,{x:u,z:v}))break
    }
  }
  function call(cam){
    if(phase!=='lost'&&phase!=='carried')return '眼下没有要认领的失物。';
    if(!valid(cam)||!home(cam))return '离市集太远，先回东街找失主。';
    if(now<nextCall)return '稍等片刻，听听有没有人应声。';
    nextCall=now+2.9;
    if(!residents.perceive(merchant,cam,16).heard){
      for(const f of folks){
        if(f===merchant||distance(f,cam)>7.5||distance(f,merchant)>10)continue;
        if(residents.perceive(f,cam,8).heard&&residents.perceive(merchant,f,12).heard){
          react('look',f,cam);return recall(cam,'街坊替你传了话，')
        }
      }
      return '失主没有听见。循着标记再走近些。'
    }
    return recall(cam,'')
  }
  function recall(cam,prefix){
    if(called&&residents.describe(merchant).guiding)return '失主正在给你带路。先结束带路，再叫他来认领。';
    if(merchant.pursuit||residents.describe(merchant).alert)return '失主正有急事，等街上平静后再唤他。';
    if(!called&&!react('called',merchant,cam))return '失主暂时没能过来。循着标记找找看。';
    called=true;nextLook=now+1.55;
    if(phase==='lost')react('search',merchant,{x:spot.x+.97,z:spot.z+.84});
    else react('retrieve',merchant,cam);
    return prefix+merchant.name+'应了声，正往这边赶来。'
  }
  function take(cam){
    if(phase==='carried')return '货囊已在你手中。';
    if(!near(cam))return '请走近货囊再拾取。';
    phase='carried';day=s.day;picked=now;nextLook=now+1.7;
    react('stop',merchant);
    for(const f of folks){
      if(distance(f,cam)>10||!residents.perceive(f,cam).seen)continue;
      seen.add(f.id);
      if(f!==merchant)react('saw',f,cam)
    }
    if(seen.has(merchant.id)||called)react('retrieve',merchant,cam);
    return '你拾起货囊，袋口缝着「'+merchant.name+'」。'+(seen.size?'有'+seen.size+'人看见了。':'四周无人留意。')
  }
  function give(cam,f){
    if(phase==='returned')return '这只货囊已经物归原主。';
    if(phase!=='carried')return '你还没有拾起货囊。';
    if(!canReturn(cam,f))return '请把货囊当面交给商贩'+merchant.name+'。';
    phase='returned';day=s.day;
    react('thanks',merchant,cam);
    for(const other of folks){
      if(other===merchant||distance(other,cam)>11)continue;
      if(residents.perceive(other,cam).seen||residents.perceive(other,merchant).seen)
        react('returned',other,cam)
    }
    return merchant.name+'收回货囊，向你作揖道谢。再交谈时，可以请失主帮忙。'
  }
  function act(type,cam,f=merchant){
    if(!open())return '此地眼下没有失物可寻。';
    if(type==='start')return start()||status().notice;
    if(type==='inspect')return near(cam)?'袋口用深色丝线缝着「'+merchant.name+'」，里面像是几卷布。':'走近些才能看清。';
    if(type==='take')return take(cam);
    if(type==='call')return call(cam);
    if(type==='return')return give(cam,f);
    return ''
  }
  function tick({camera,t=0,hour=9,photo=null}){
    if(!open()||phase==='returned')return;
    const dt=last===null?0:Math.max(0,Math.min(.1,t-last));last=t;
    if(photo||!valid(camera)||!home(camera))return;
    now+=dt;
    if(phase==='inactive'){
      if(hour<7||hour>=16.8||distance(camera,spot)>13)return;
      marketTime+=dt;
      if(marketTime>=8||distance(camera,spot)<2.5)start();
      return
    }
    if(phase==='carried'&&!late&&(now-picked>12||s.day>day)&&distance(camera,spot)>7.5){
      late=true;
      for(const id of seen){
        const f=byId.get(id);
        if(f&&distance(f,camera)<12&&residents.perceive(f,camera).seen)react('late',f,camera)
      }
    }
    if(now<nextLook)return;
    if(phase==='lost'){
      nextLook=now+4.36;
      if(hour<6.5||hour>=19.5||distance(camera,spot)>20)return;
      search();
      if(now>=nextHint&&distance(camera,merchant)<9){
        react('lost',merchant,spot);nextHint=now+23
      }
    }else{
      nextLook=now+1.13;
      const d=distance(camera,merchant);
      if(d<=19&&d>2.34&&(called||seen.has('p5'))&&now-picked<45)react('retrieve',merchant,camera)
    }
  }
  function save(){
    if(phase==='inactive')return undefined;
    return {v:1,phase,day,seen:[...seen],called:+called,late:+late}
  }
  function restore(data){
    if(data===undefined)return true;
    if(!merchant||!validLostSave(data,s.day)||data.seen.some(id=>!byId.has(id)))return false;
    phase=data.phase;day=data.day;seen=new Set(data.seen);called=!!data.called;late=!!data.late;
    picked=now;nextLook=now+1;nextHint=now+15;
    return true
  }
  function populationChanged(ids){
    for(const id of ids)seen.delete(id);
    // A long forgotten, unclaimed item belongs to the former merchant.
    // Never assign its inscription to a different person.
    if(phase!=='returned'&&ids.includes('p5')){
      phase='inactive';day=0;marketTime=0;nextLook=0;nextCall=0;nextHint=0;
      seen.clear();called=late=false
    }
  }
  return {status,near,canReturn,act,tick,save,restore,populationChanged}
}
