'use strict';
// A bounded narrative notebook, separate from the economic action log. This
// script requires core/resident-data, characters/traits and generations.
// No DOM, timers, persistent storage, simulation writes or random draws.
const ResidentRecollections=(()=>{
  const MAX=4,MAX_DAY=36000,MAX_BYTES=16384;
  // Slots and enum codes are the only identity/event data serialized. Duration
  // is in simulation days. An absent public phrase means "never retransmit".
  // Intentionally omit route requests, private transactions, a generic
  // anonymous rumor (7), and uncertain attempts to identify a culprit.
  const entries=new Map();
  const define=(codes,topic,life,kind,label,line,publicLine='',tone=0)=>{
    for(const n of codes)entries.set(n,{topic,life,kind,label,line,publicLine,tone})
  };
  define([1],'salute',12,'direct','初次相识','咱们曾经相互作揖。');
  define([2],'talk',45,'direct','说过话','我还记得咱们上回说过话。');
  define([4],'favor',180,'direct','搭手','你帮过我的忙，这份人情我记着。','',1);
  define([5],'collision',48,'direct','冲撞','我亲身挨了你那一下，走路时得留意旁人。','你曾冲撞了行人。',-1);
  define([6],'collision',40,'witness','冲撞','我亲眼见你撞到了人。','你曾冲撞了行人。',-1);
  define([8],'noise',8,'witness','呼喊','我亲耳听见你在街上大喊。','你在街上高声呼喊，惊动了旁人。',-1);
  define([9],'peace',60,'direct','赔礼','你当面赔了礼。事情已经说开了。','',1);
  define([10],'companion',3,'direct','同行','咱们结伴走过一段。');
  define([11],'aid',18,'direct','求助','你有一回找我帮忙。');
  define([12],'aid',18,'direct','照应','我曾托你照应街坊。');
  define([14],'learn',180,'direct','礼数','咱们一道学过本地的礼数。');
  define([15],'order',15,'direct','劝解','上回街面上那场争执，我也来劝过。');
  define([16],'relief',540,'direct','施粮','你给邻里施过粮，我记得这份善意。','你曾出粮照应邻里。',1);
  define([17],'aid',18,'direct','相助','我曾主动上前问你需不需要帮忙。');
  define([18],'teaching',360,'direct','传艺','我还记得你给街坊传授技艺。','你曾把手艺教给街坊。',1);
  define([19],'pouch',10,'witness','拾物','我亲眼看见你拾起过货囊。');
  define([20],'pouch',720,'direct','失物归还','你亲手把货囊还给我，这份情我记着。','你捡到货囊，又还给了失主。',1);
  define([21],'pouch',360,'witness','失物归还','我当时在场，亲眼见你把货囊还给了失主。','你捡到货囊，又还给了失主。',1);
  define([22],'pouch',12,'witness','拾物','我见你拿着货囊离开，后来的事我不清楚。');
  define([23,24],'pouch',22,'direct','寻找失物','我还记得你帮忙找过货囊。');
  define([25,26,27],'cloth',540,'direct','追回布匹','上回多亏你，丢失的布匹才追得回来。','你帮人追回了失窃的布匹。',1);
  define([28],'cloth',50,'direct','交还布匹','我记得你曾拦下我，劝我交还布匹。');
  define([29],'cloth',180,'witness','追回布匹','我亲眼看见你帮布贩解了围。','你帮人追回了失窃的布匹。',1);
  define([30,31],'cloth',60,'direct','未能追回','那回布匹没能找回来，想起来还有些可惜。');
  define([32],'cloth',12,'witness','旁观','那回我见你在旁边看着。');
  define([33],'cloth',180,'direct','报信','记得上回你给我们指明了方向。','你协助卫士追回了布匹。',1);
  define([34],'order',40,'witness','骚动','巡街时，我看见你惊动了不少人。');
  define([35,36,38,39],'order',20,'direct','巡查','我还记得那回巡查时的事。');
  define([37],'peace',90,'direct','说明缘由','你当面讲清了缘由，我还记得。');
  const int=(n,low,high)=>Number.isSafeInteger(n)&&n>=low&&n<=high;
  const slot=f=>{
    const id=typeof f==='string'?f:f?.id;
    return validResidentId(id)?Number(id.slice(1)):-1
  };
  const capacity=env=>env==='都城'?89:env==='乡村'?48:env==='山林'?4:0;
  const allowed=(id,env)=>int(id,0,89)&&id!==25&&
    (env==='都城'||env==='乡村'&&id<=48||env==='山林'&&[0,28,29,30].includes(id));
  const hop=r=>(r.length-2)/2;
  const eventDay=r=>r[1],heardOn=r=>r[r.length-1];
  const lifetime=r=>hop(r)===0?entries.get(r[0]).life:
    Math.min(entries.get(r[0]).life,hop(r)===1?48:18);
  const relevant=(r,day)=>day>=heardOn(r)&&day-eventDay(r)<lifetime(r);
  function same(a,b){
    return a.length===b.length&&a.every((v,i)=>v===b[i])
  }
  // An event is a compact path of people who actually passed on the news:
  // [code, day], [code, day, source, heardDay], or
  // [code, day, original, firstDay, intermediary, secondDay].
  // Keep the complete predecessor path, never just a plausible speaker name.
  function proved(books,r){
    if(r.length===2)return true;
    const previous=books.get(r[r.length-2]);
    return !!previous?.some(row=>same(row,r.slice(0,-2)))
  }
  function validRole(id,code,job,env){
    if(code>=19&&code<=33&&env==='山林')return false;
    if(code===20||code===23)return id===5&&job===0;
    if([19,21,22].includes(code)&&id===5)return false;
    if(code===15||code>=33&&code<=39)return job===3;
    if([25,26,27,30,31].includes(code))return job===0&&id!==5;
    if([28,29,32].includes(code))return job!==3&&job!==6&&id!==0&&id!==5;
    if(code===10)return job!==6;
    return true
  }
  function valid(data,day,env,seed){
    if(data===undefined)return true;
    if(!data||data.v!==1||Array.isArray(data)||!int(day,0,MAX_DAY)||!int(seed,0,4294967295)||
       !capacity(env)||Object.keys(data).some(k=>k!=='v'&&k!=='people')||
       !Array.isArray(data.people)||data.people.length===0||data.people.length>capacity(env))return false;
    const books=new Map(),profiles=new Map();
    const career=(id,date)=>{
      const k=id*40000+date;
      if(!profiles.has(k))profiles.set(k,residentCareer(id,seed,date));
      return profiles.get(k)
    };
    let previous=-1;
    for(const group of data.people){
      if(!Array.isArray(group)||group.length<2||group.length>MAX+1)return false;
      const [id,...rows]=group;
      if(!allowed(id,env)||id<=previous)return false;
      previous=id;
      const joined=career(id,day)?.joinedDay;
      if(!int(joined,0,day))return false;
      let last=day,rumors=0;const topics=new Set();
      for(const r of rows){
        if(!Array.isArray(r)||![2,4,6].includes(r.length)||!r.every(Number.isSafeInteger))return false;
        const code=r[0],rule=entries.get(code);
        if(!rule||topics.has(rule.topic)||!int(r[1],joined,day)||heardOn(r)>last||!relevant(r,day))return false;
        topics.add(rule.topic);last=heardOn(r);
        if(r.length===2){
          if(!validRole(id,code,career(id,r[1])?.job,env))return false
        }else{
          if(!rule.publicLine||++rumors>2)return false;
          const path=new Set([id]);
          for(let j=2;j<r.length;j+=2){
            const source=r[j],spoken=r[j+1];
            if(!allowed(source,env)||path.has(source)||!int(spoken,r[j-1],day)||
               spoken-r[1]>(j===2?15:8)||career(source,day)?.joinedDay>r[1])return false;
            path.add(source)
          }
        }
      }
      books.set(id,rows)
    }
    for(const rows of books.values())for(const r of rows)if(!proved(books,r))return false;
    return JSON.stringify(data).length<=MAX_BYTES
  }
  function make({s,folks}){
    const {environment:env,seed}=s.config;
    const cast=new Map(folks.map(f=>[slot(f),f]));
    const notebook=new Map(),met=new Map(),names=new Map();
    // Recreate canonical names, including same-surname collisions in sparse
    // worlds, from the identity generator. Never read a user-supplied label.
    const registry=new Set(),founders=new Map();
    for(const [i] of cast)if(allowed(i,env))founders.set(i,residentFounderName(i,seed,registry));
    let cleanDay=-1;
    const identify=i=>{
      const f=cast.get(i);
      if(!f)return '街坊';
      const generation=f.generation??0;
      let name=names.get(i);
      if(!name||name.generation!==generation){
        const profile=residentProfile(i,seed,s.config.era,s.day,founders.get(i));
        name={generation,value:profile?.name||'街坊'};names.set(i,name)
      }
      return name.value
    };
    // A handed-over slot cannot be a new witness to an old event. Remove
    // descendants of an expired account and its second-hand retellings.
    function sweep(force=false){
      if(!force&&cleanDay===s.day)return;
      cleanDay=s.day;
      for(const [i,rows] of notebook){
        const actor=cast.get(i);
        const next=rows.filter(r=>actor&&relevant(r,s.day)&&(actor.joinedDay||0)<=r[1]);
        if(next.length)notebook.set(i,next);else notebook.delete(i)
      }
      for(let n=0;n<2;n++)for(const [i,rows] of notebook){
        const next=rows.filter(r=>proved(notebook,r));
        if(next.length)notebook.set(i,next);else notebook.delete(i)
      }
      for(const [key,stamp] of met)if(stamp!==s.day)met.delete(key)
    }
    function put(i,r){
      const rule=entries.get(r[0]),rows=notebook.get(i)||[];
      const similar=rows.find(v=>entries.get(v[0]).topic===rule.topic);
      if(similar){
        if(hop(r)>0&&(hop(similar)===0||similar[1]>=r[1]))return false;
        if(r[0]===similar[0]&&r[1]===similar[1]&&hop(r)>=hop(similar))return false
      }
      const next=rows.filter(v=>v!==similar);
      if(hop(r)>0&&next.filter(v=>hop(v)>0).length>=2){
        let oldest=next.length-1;
        while(oldest>0&&!hop(next[oldest]))oldest--;
        next.splice(oldest,1)
      }
      if(next.length>=MAX){
        const weight=v=>(hop(v)?1:entries.get(v[0]).tone?5:2)+
          Math.max(0,1-(s.day-v[1])/lifetime(v));
        let weakest=0;
        for(let j=1;j<next.length;j++)if(weight(next[j])<=weight(next[weakest]))weakest=j;
        if(hop(r)&&hop(next[weakest])===0)return false;
        if(!rule.tone&&next.every(v=>!hop(v)&&entries.get(v[0]).tone&&s.day-v[1]<3))return false;
        next.splice(weakest,1)
      }
      next.unshift(r);notebook.set(i,next);
      if(similar||rows.length>=MAX||hop(r)>0&&rows.filter(v=>hop(v)>0).length>=2)sweep(true);
      return true
    }
    const active=f=>{
      const id=slot(f),actor=cast.get(id);
      return actor&&(typeof f==='string'||f===actor)&&allowed(id,env)?actor:null
    };
    const near=(a,b)=>Number.isFinite(a.x)&&Number.isFinite(a.z)&&Number.isFinite(b.x)&&Number.isFinite(b.z)&&
      Math.hypot(a.x-b.x,a.z-b.z)<=2.3;
    function ready(a,b){
      if(!a||!b||a===b||s.dead||s.day>=MAX_DAY||a.pursuit||b.pursuit||!near(a,b))return false;
      // The resident service has already checked walls and assigned the
      // reciprocal pair. A private sale is not a gossip session.
      return a.partnerId===b.id&&b.partnerId===a.id&&a.exchange==='converse'&&b.exchange==='converse'&&
        ['greeting','company'].includes(a.social)&&b.social===a.social
    }
    let lastExchange=null;
    function pass(from,to,code){
      const i=slot(from),j=slot(to);
      const list=notebook.get(i)||[];
      for(const r of list){
        const rule=entries.get(r[0]);
        if(!rule.publicLine||hop(r)>=2||code!==undefined&&r[0]!==code)continue;
        if(r[2]===j||s.day-r[1]>(hop(r)===0?15:8)||r[1]<(to.joinedDay||0))continue;
        if(put(j,r.concat(i,s.day))){
          // Report only the public event and whether it was heard or
          // witnessed. References last just until the next exchange.
          lastExchange={sender:from.id,recipient:to.id,code:r[0],heard:hop(r)>0};
          return true
        }
      }
      return false
    }
    // Fresh public news can motivate a conversation. A sender cannot see
    // the listener's notebook. The actual exchange still requires both
    // people to meet and uses the normal privacy, time and hop limits.
    function newsInterest(f){
      const rows=notebook.get(slot(f));
      if(!rows||s.dead||s.day>=MAX_DAY)return 0;
      let score=0;
      for(const r of rows){
        const hops=hop(r),age=s.day-heardOn(r);
        if(hops>=2||!entries.get(r[0]).publicLine||!relevant(r,s.day)||
           s.day-r[1]>(hops===0?15:8))continue;
        score=Math.max(score,(hops===1?2.1:1.45)/(1+age*.35))
      }
      return score
    }
    function share(f1,f2,code){
      lastExchange=null;sweep();
      const a=active(f1),b=active(f2);
      if(!ready(a,b))return false;
      const i=slot(a),j=slot(b),key=Math.min(i,j)*90+Math.max(i,j);
      if(met.get(key)===s.day)return false;
      // At most one new public item per real exchange and pair per day.
      const changed=pass(a,b,code)||(code===undefined&&pass(b,a));
      if(changed)met.set(key,s.day);
      return changed
    }
    function record(f,code,delta=0,source){
      sweep();
      const actor=active(f),rule=entries.get(code);
      if(!actor||!rule||!Number.isFinite(delta)||s.dead||!int(s.day,0,MAX_DAY-1))return false;
      if(source!==undefined&&source!==null)return share(source,actor,code);
      const i=slot(actor);
      if(!validRole(i,code,actor.job,env)||(actor.joinedDay||0)>s.day)return false;
      // Never turn an unverified "someone said" event into a first-hand
      // account. Neither caller text nor opinion magnitudes are persisted.
      if(code===9||code===37){
        const rows=notebook.get(i)||[];
        const remaining=rows.filter(r=>!['collision','noise','order'].includes(entries.get(r[0]).topic));
        if(remaining.length<rows.length){notebook.set(i,remaining);sweep(true)}
      }
      return put(i,[code,s.day])
    }
    function describe(f){
      sweep();
      const actor=active(f),i=slot(actor);
      if(!actor)return [];
      return (notebook.get(i)||[]).map(r=>{
        const hops=hop(r),rule=entries.get(r[0]),type=hops?'heard':rule.kind;
        const day=r[1],age=s.day-day,time=age===0?'今日':age===1?'昨日':age+'日前';
        const source=identify(hops?r.at(-2):i),origin=identify(hops?r[2]:i);
        const strength=+(Math.max(0,1-age/lifetime(r))*[1,.6,.32][hops]).toFixed(3);
        const line=hops===1?'我听'+source+'说，'+rule.publicLine:
          hops===2?source+'告诉我，最先是'+origin+'说的。'+rule.publicLine:rule.line;
        return {type,time,day,name:source,line,code:r[0],hops,source,origin,strength,
          heardDay:heardOn(r),tone:rule.tone,label:rule.label}
      })
    }
    function dismiss(f){
      const i=slot(active(f)),rows=notebook.get(i);
      if(!rows)return;
      const remaining=rows.filter(r=>r[0]!==10);
      if(remaining.length)notebook.set(i,remaining);else notebook.delete(i)
    }
    function populationChanged(ids=[]){
      if(!ids.length)return;
      const changed=new Set();
      for(const id of ids){
        const i=slot(id);changed.add(i);notebook.delete(i);names.delete(i)
      }
      for(const key of met.keys())if(changed.has(Math.floor(key/90))||changed.has(key%90))met.delete(key);
      sweep(true)
    }
    function save(){
      sweep();
      const people=[...notebook].sort((a,b)=>a[0]-b[0]).map(([id,rows])=>[id,...rows.map(r=>r.slice())]);
      return people.length?{v:1,people}:undefined
    }
    function restore(data){
      if(!valid(data,s.day,env,seed))return false;
      if(data?.people.some(([i])=>!cast.has(i)))return false;
      notebook.clear();met.clear();names.clear();cleanDay=s.day;
      for(const [id,...rows] of data?.people||[]){
        notebook.set(id,rows.map(r=>r.slice()));
        // A same-day reload must not let a pair immediately trade the
        // second story they were prevented from sharing before saving.
        for(const r of rows)if(hop(r)&&heardOn(r)===s.day){
          const j=r.at(-2);met.set(Math.min(id,j)*90+Math.max(id,j),s.day)
        }
      }
      return true
    }
    return {record,share,newsInterest,describe,save,restore,dismiss,populationChanged,exchange:()=>lastExchange&&{...lastExchange}}
  }
  return {make,valid}
})();
function makeRecollections(context){return ResidentRecollections.make(context)}
function validRecollections(data,day,environment,seed){return ResidentRecollections.valid(data,day,environment,seed)}
