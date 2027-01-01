'use strict';
// Calendar, households and counterfactual history. No DOM, network, timers or ambient RNG.
const Sim = (() => {
  const END = 36000;
  // Starting year, regional population, techniques, difficulty, annual shock probability.
  // These are balancing parameters for a fictional settlement, not census estimates.
  const eras = {
    tang: [618, 24800, 28, 1, 0.24], qin: [-220, 16400, 18, 1.24, 0.32],
    han: [184, 18300, 23, 1.32, 0.43], song: [1120, 31400, 37, 0.9, 0.27],
    ming: [1368, 27100, 34, 1.08, 0.28], shang: [-1050, 8100, 9, 1.5, 0.36],
    myth: [618, 12800, 25, 1.16, 0.34], custom: [618, 20000, 25, 1.08, 0.26]
  };
  // A privileged start has contacts and income, but inherited power earns no points.
  const roles = {
    wild: ['原始人', 1, 0, 0], poor: ['佃农', 0.95, 0, 1], artisan: ['匠人', 0.82, 3, 2], merchant: ['行商', 0.64, 8, 3],
    official: ['地方官', 0.22, 38, 4], ruler: ['君主', 0.01, 95, 6]
  };
  const rules = [
    ['通言', /翻译|语[言境]|口音|方言|礼[仪节]|社交|融入|称谓|通言|通晓|沟通|language|translat|social|etiquette/i, '解释称谓与礼数，交谈更易获得信任。'],
    ['农学', /农|种植|栽培|丰收|高产|庄稼|土豆|粮|耕|育种|水利|farm|agri|crop/i, '试田增收，改良种法传播更快。'],
    ['匠造', /工[程业艺]|匠|制造|科技|技术|发明|机械|craft|engineer|tech/i, '改造农具时获得更多技术进步。'],
    ['医理', /医|药|疗|健康|救护|生存|medicine|healing|survival/i, '休养效果提升，组织救济可降低疫病损失。'],
    ['经世', /治[理国]|权[利力]|政[治策]|外交|号令|经世|组织|govern|politic/i, '组建互助社和争取地方支持更有效。'],
    ['舟舆', /船|海|航|水运|舟|sail|naval|ocean/i, '辨识风浪，降低航行事故概率。'],
    ['商道', /商|交[易换]|经济|财富|理财|买卖|trade|business|wealth/i, '卖粮议价更有利，每次多得 2 至 6 钱。'],
    ['博闻', /知识|百科|学[习术]|历史|教育|智慧|记忆|knowledge|learn|history/i, '更快掌握本地习俗，授业时增加技艺传播。']
  ];
  const effects = Object.fromEntries(rules.map(([name, , text]) => [name, text]));
  function preview(prompt) {
    const parts = String(prompt || '').trim().split(/[。；，、,.!;\n]|但是|但要|只要/).filter(
      t => !/^\s*(禁用|拒绝|不要|不需要|不带|关闭|不得|避免|没有|without\b|no\b)/i.test(t)
    );
    return rules.filter(([name, pattern]) => parts.some(t => t.includes(name) || pattern.test(t))).map(r => r[0]);
  }
  const actions = Object.fromEntries([
    ['deliver','托付乡人','按人号送去口粮或书册，惠及一户人家',2],
    ['dispatch','托人进言','2 钱、1 份口粮，递交一份有时限的建议',2],
    ['palace','玄武门密信','查证、结交与劝谏，按所选计划消耗钱粮和时间',0],
    ['observe','观察自身','辨认衣着与随身物件，确认身份',0],
    ['talk','攀谈','听取街坊消息，增进交情',1],
    ['learn','学习礼俗','跟随乡人熟悉口音和礼节',2],
    ['trade','市集售粮','出售 2 份口粮，结交商户',1],
    ['work','做工','出力换取钱粮，消耗 4 点体力',3],
    ['eat','用饭','吃 1 份口粮恢复体力',0],
    ['rest','休养','休息 2 天，调养身体',2],
    ['farm','开试田','用 1 份口粮选种，试验高产耕法',6],
    ['irrigate','开渠引水','用 12 钱、2 份口粮修水渠，抗旱增产',10],
    ['teach','开班授业','用 3 钱传授技艺，扩大受益范围',5],
    ['organize','结互助社','用 6 钱召集街坊，提升号召力',5],
    ['relief','开仓赈济','捐出 4 份口粮，改善民生和防灾准备',2],
    ['sail','随船远行','用 4 钱、2 份口粮启航，风浪可能造成损失',12],
    ['explore','踏勘乡野','采集野食，消耗 3 点体力',2],
    ['craft','改良农具','用 5 钱改良工具，提高生产技术',4],
    ['plant','植树护土','用 2 钱抚育林地，改善水土',4],
    ['petition','议事推行','用 8 钱推广已有措施，扩大采用范围',7]
  ].map(([id,name,hint,days]) => [id,{name,hint,days}]));
  const costs = {trade:[0,2],eat:[0,1],farm:[0,1],irrigate:[12,2],teach:[3,0],
    organize:[6,0],relief:[0,4],sail:[4,2],craft:[5,0],plant:[2,0],petition:[8,0]};
  const clamp = (x,lo=0,hi=100) => Math.max(lo, Math.min(hi,x));
  const round = x => Math.round(x * 100) / 100;
  const has = (o,k) => Object.prototype.hasOwnProperty.call(o,k);
  // A stateless integer hash gives a separate stream for each event and calendar year.
  function roll(seed, index, channel) {
    let h = seed ^ Math.imul(index, 0x9e3779b1) ^ Math.imul(channel, 0x85ebca6b);
    h = Math.imul(h ^ (h >>> 16),0x7feb352d);
    h = Math.imul(h ^ (h >>> 15),0x846ca68b);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }
  function record(s,text,day=s.day) {
    s.log.push({day,text});
    if (s.log.length>400) s.log.shift();
    return text;
  }
  function unlock(s,name) {
    if (s.achievements.includes(name)) return;
    s.achievements.push(name);
    record(s,'成就 · '+name);
  }
  const frame = s => ({year:s.year, day:s.day, population:s.population,baselinePopulation:s.baselinePopulation,
    production:s.production,baselineProduction:s.baselineProduction,surplus:s.surplus});
  function create(input={}) {
    const era = has(eras,input.era) ? input.era : 'tang';
    const [start,pop,tech,openness] = eras[era];
    const year = Number.isSafeInteger(+input.year) && Math.abs(+input.year)<10000000 && +input.year ? +input.year : start;
    const seed = (+input.seed || 0) >>> 0;
    const config = {...input,era,year,seed,mode:input.mode==='body'?'body':'soul',memory:!!input.memory,
      role:has(roles,input.role)?input.role:'random',system:String(input.system||''),place:String(input.place||'关中')};
    if (Array.isArray(input.weights) && input.weights.length===9 &&
        Array.from(input.weights).every(w => Number.isInteger(w) && w>=0 && w<=100) &&
        input.weights.reduce((a,b)=>a+b,0)===100) config.weights=input.weights.slice();
    else delete config.weights;
    const body = config.mode==='body', known = body || config.memory;
    const random = config.role==='random';
    const role = random ? ['poor','poor','poor','artisan','artisan','merchant','official'][Math.floor(roll(seed,year,1)*7)] : config.role;
    const abilities = preview(config.system);
    const habitat = String(input.environment || input.terrain || config.place);
    const remote = /森林|荒野|原野|荒漠|山林|深山|forest|wild|desert/i.test(habitat);
    const capital = /首都|长安|咸阳|都城|京城|汴京|capital/i.test(habitat);
    const density = remote?0.32:capital?1.2:1;
    const population = Math.round(pop*density*(0.92+0.16*roll(seed,year,2)));
    const production = Math.round(population*(1+tech/100));
    if(config.avatar==='custom'){
      if(!body||typeof TravelerProfile==='undefined')throw Error('本体需要有效的角色卡');
      config.character=TravelerProfile.copy(config.character)
    }
    const age = config.avatar==='custom'?config.character.age:18+Math.floor(roll(seed,year,3)*19);
    const named=config.avatar==='custom'?config.character.name:config.playerName;
    const host = (named?named+' · ':'')+(body?'本体':'本地')+' · '+roles[role][0]+' · '+age+' 岁';
    const factors = {身份:roles[role][1],时代:openness,地势:remote?1.45:capital?0.92:1,
      记忆:known?1:1.2,随机:random?1.1:1,系统:round(1/(1+abilities.length*0.12))};
    const s = {
      config,role,host,known,abilities,factors,age,year,day:0,dead:false,deathDay:null,
      lifespan:67+Math.floor(roll(seed,year,4)*21),health:100,food:role==='wild'?6:remote?7:12,coins:role==='wild'?0:remote?9:18,
      trust:known?12:0,skill:known?18:0,power:roles[role][2],tech,ecology:65,welfare:55,resilience:10,
      population,baselinePopulation:population,production,baselineProduction:production,surplus:0,
      adoption:0,innovation:0,network:0,irrigation:0,mortalityAverted:0,reach:0,training:{},
      relations:{},counts:{},log:[],history:[],achievements:[],
      baseTech:tech,initialPower:roles[role][2],initialTrust:known?12:0,peakPower:0,shock:null
    };
    s.history.push(frame(s));
    if(config.worldVersion===1)Chronicle.init(s);
    record(s,known?'你带着记忆醒来。'+host:'意识落入一具陌生的身体。先看看衣着和双手，或向旁人打听。');
    if (role==='wild' && known) record(s,'孤身求生。开试田，或学会乡音并结交街坊，才能稳定获得口粮。');
    return s;
  }
  function settled(s) {
    if (s.role==='wild') return !!s.counts.farm || (s.skill>=12 && s.trust>=8);
    return !!(s.known || s.trust>=8 || s.counts.work || s.counts.farm);
  }
  function relation(s,npcId='') {
    const key = '#'+String(npcId||'街坊').slice(0,90);
    const r = s.relations[key];
    if (!r) return {trust:0,visits:0,lastDay:null};
    return {...r,trust:Math.max(0,r.trust-Math.floor((s.day-r.lastDay)/180))};
  }
  function affinity(s,id,amount) {
    const r=relation(s,id);
    s.relations['#'+String(id||'街坊').slice(0,90)] = {...r,trust:clamp(r.trust+amount),visits:r.visits+1,lastDay:s.day};
    s.trust=clamp(s.trust+Math.max(1,Math.ceil(amount/(2+r.visits/2))));
    if (r.trust<30 && r.trust+amount>=30) unlock(s,'异乡知己');
    return r;
  }
  function talent(s,name) {
    return s.abilities.includes(name)?1+Math.min(2,Math.floor((s.training[name]||0)/3)):0;
  }
  function train(s,name) {
    const t = talent(s,name);
    if (t) {
      s.training[name]=(s.training[name]||0)+1;
      if (talent(s,name)>t) {
        record(s,'系统演化 · '+name+'升至第 '+(t+1)+' 级。');
        unlock(s,'融会贯通');
      }
    }
    return t;
  }
  const seaRisk = s => Math.round(10000*0.32/(1+s.tech/36+s.resilience/40+talent(s,'舟舆')*0.7))/10000;
  function cost(s,id,arg,elapsed=false) {
    if (!has(actions,id)) return '没有这种行动。';
    if (s.day>=END) return '百年已满，本条时间线已结算。';
    if (s.dead) return '此生已尽。仍可推进时间，观察后世。';
    if(id==='deliver'){
      if(!s.chronicle||typeof arg!=='string'||!/^(relief|school)\/(?:0|[1-9][0-9]{0,5})$/.test(arg))return '人号或托付事项无效。';
      const [kind,slot]=arg.split('/');
      if(+slot<({'都城':89,'乡村':48,'山林':4})[s.config.environment])return '请当面与本地街坊交流。';
      if(!elapsed&&s.day+2>END)return '余下时间不足。';
      if(kind==='relief'&&s.food<2||kind==='school'&&s.coins<3)return '随身钱粮不足。';
      return ''
    }
    if (id==='dispatch'||id==='palace') {
      if (!s.chronicle) return '旧旅程保留原有推演规则。';
      return id==='dispatch'?Chronicle.cost(s,arg):PalaceChronicle.cost(s,arg,elapsed)
    }
    if (!elapsed&&s.day+actions[id].days>END) return '余下时间不足，请推进至百年结算。';
    const [cash,grain]=costs[id]||[0,0];
    if (s.coins<cash) return '需要 '+cash+' 钱，可做工或售粮。';
    if (s.food<grain) return '需要 '+grain+' 份口粮，可做工或踏勘。';
    if (id==='eat' && s.health>=100) return '体力充足，留着口粮赶路吧。';
    if (id==='work' && s.health<=4 || id==='explore' && s.health<=3) return '体力不支，先用饭或休养。';
    if (id==='organize' && s.trust<8 && s.power<20) return '需要 8 点信任，先和街坊攀谈。';
    if (id==='petition' && s.power<12 && s.trust<20) return '需要 12 点权力或 20 点信任。';
    if (id==='petition' && !s.adoption) return '还没有可推广的成果，先开试田、授业或改良农具。';
    return '';
  }
  function die(s,why) {
    s.dead=true; s.deathDay=s.day; s.health=0;
    if(s.liveAction)delete s.liveAction;
    record(s,why+'。此生止于 '+s.age+' 岁，你留下的改变仍在延续。');
  }
  // Same weather and shock in both histories. Only altered exposure, output,
  // diffusion and the resulting demography may separate the two trajectories.
  function annual(s) {
    const n = s.day/360, seed=s.config.seed;
    s.year++; if (!s.year) s.year=1;
    if (!s.dead) {
      s.age++;
      if (s.age>=s.lifespan) die(s,'寿终');
    }
    const historic=s.chronicle?Chronicle.annual(s,n):null;
    const climate = historic?historic.climate:960+Math.floor(roll(seed,n,10)*81);
    const hit = historic?historic.damage>0:roll(seed,n,11)<eras[s.config.era][4];
    const hazard = historic?historic.hazard:['大旱','洪涝','时疫','兵乱','地动'][Math.floor(roll(seed,n,12)*5)];
    const damage = historic?historic.damage:hit?100+Math.floor(roll(seed,n,13)*230):0; // per thousand
    const protection = clamp(s.resilience-10 + (s.tech-s.baseTech)*0.3 +
      (hazard==='大旱'?s.irrigation*0.4:hazard==='时疫'?(s.welfare-55)*0.5:0),0,90);
    const loss = historic?historic.loss:Math.round(damage*(1-protection/100));
    if (s.adoption>0) {
      const spread = 0.032 + s.network/1200 + s.reach/2300 + (s.tech-s.baseTech)/2500;
      s.adoption = round(clamp(s.adoption+spread*s.adoption*(1-s.adoption/100)));
    }
    const productivity = 1+(s.baseTech+n*0.06)/100;
    const gain = ((s.innovation*0.006+s.irrigation*0.0025+(s.tech-s.baseTech)*0.006)*s.adoption/100
      +(s.ecology-65)*0.001+(s.welfare-55)*0.001+s.network*0.0006);
    function harvest(pop,damageRate,growth) {
      return Math.round(pop*productivity*climate/1000*(1-damageRate/1000)*(1+growth));
    }
    s.production=harvest(s.population,loss,gain);
    s.baselineProduction=harvest(s.baselinePopulation,damage,0);
    const diff = s.production-s.baselineProduction;
    s.surplus+=diff;
    function next(pop,lossRate,bonus) {
      return Math.max(1,Math.round(pop*(1+0.006+(climate-1000)/20000-lossRate/16500+bonus)));
    }
    s.mortalityAverted+=Math.round(s.population*(damage-loss)/16500);
    s.population=next(s.population,loss,clamp(gain*0.022+(s.welfare-55)*0.00008,-0.01,0.035));
    s.baselinePopulation=next(s.baselinePopulation,damage,0);
    s.shock=hit?{year:historic?historic.year:s.year,type:hazard,damage,loss}:null;
    if (historic&&s.shock) s.shock.records=historic.records;
    if (hit) record(s,(historic?'本局年结 · '+historic.year+' 年 · ':'本地遭遇')+hazard+'，减产 '+(loss/10)+'%'+(damage>loss?'，防备挽回 '+round((damage-loss)/10)+' 个百分点。':'。'));
    s.history.push(frame(s));
    if (s.adoption>=50) unlock(s,'半城皆用');
    if (s.mortalityAverted>=100) unlock(s,'救百人于危难');
    if (s.population>=s.baselinePopulation*1.2) unlock(s,'添丁兴业');
    for (const step of [1e3,1e4,1e5,1e6,1e7,1e8]) {
      if (s.surplus>=step && s.surplus-diff<step) unlock(s,'增产 '+step.toLocaleString('en-US')+' 份');
    }
    if (n%10===0) record(s,'第 '+n+' 年 · 地方人口 '+s.population+'，累计净增产 '+s.surplus+' 份。');
    if (n===100) unlock(s,'百年回响');
  }
  function tick(s,days,stopOnDeath=false) {
    const until=Math.min(END,s.day+days);
    while (s.day<until) {
      const step=s.dead?360:10;
      const target=Math.min(until,(Math.floor(s.day/step)+1)*step);
      s.day=s.chronicle?Chronicle.next(s,target):target;
      // A settled household supplies monthly meals. A wanderer must provision.
      if (!s.dead && s.day%10===0) {
        if (settled(s) && s.day%30===0) {
          s.food+=3;
          s.coins+=roles[s.role][3];
        }
        if (s.food>0) s.food--;
        else if (s.coins>=2) s.coins-=2;
        else {
          s.health=Math.max(0,s.health-9);
          if (s.health===0) die(s,'饥病交加');
          else if (s.day%30===0) record(s,s.role==='wild'?'缺粮伤身。先踏勘取食，再开试田，或学会礼俗并结交乡人。':'缺粮伤身，观察身份、结交街坊或做工可安顿下来。');
        }
      }
      // Close the old harvest before processing an event in the new year.
      if (s.day%360===0) annual(s);
      if(s.chronicle)Chronicle.advance(s,(text,day)=>record(s,text,day));
      if(stopOnDeath&&s.dead)break;
    }
  }
  function advanceLiving(s,days){
    if(s.dead||!Number.isSafeInteger(days)||days<=0)return 0;
    const before=s.day;tick(s,days,true);return s.day-before;
  }
  function advance(s,days) {
    if (!Number.isSafeInteger(days) || days<=0) return '请输入正整数天数。';
    if (s.day>=END) return '百年已满，本条时间线已结算。';
    const start=s.day, alive=!s.dead;
    tick(s,days);
    const d=s.day-start;
    const summary=(alive&&s.dead?'此生已尽，后世仍在演化。':'')+
      (s.day===END?'百年已满，累计净增产 '+s.surplus+' 份。':'已推演 '+(d%360===0?d/360+' 年':d+' 天')+'。');
    return summary;
  }
  function applyAction(s,id,npcId='',elapsed=false) {
    const why=cost(s,id,npcId,elapsed);
    if (why) return why;
    if(id==='dispatch'||id==='palace'){
      const a=id==='palace'?PalaceChronicle.steps[npcId]:{coins:2,food:1,days:2};
      s.coins-=a.coins;s.food-=a.food;
      s.counts[id]=(s.counts[id]||0)+1;
      if(!elapsed)tick(s,a.days);
      if(s.dead)return record(s,'此生已尽，未能送达。');
      let text;
      if(id==='dispatch'){
        const result=Chronicle.submit(s,npcId);
        text=result.lead+' · '+result.outcome+'。'+result.line;
        if(result.accepted)unlock(s,s.chronicle.titles.at(-1))
      }else text=PalaceChronicle.commit(s,npcId);
      s.peakPower=Math.max(s.peakPower,s.power-s.initialPower);
      return record(s,text)
    }
    if(id==='deliver'){
      const [kind,slot]=npcId.split('/');
      if(kind==='relief')s.food-=2;else s.coins-=3;
      s.counts.deliver=(s.counts.deliver||0)+1;
      if(!elapsed)tick(s,2);
      return record(s,'已将'+(kind==='relief'?'两份口粮':'一卷书册')+'送至第 '+(Number(slot)+1)+' 号住户。')
    }
    const [cash,grain]=costs[id]||[0,0];
    s.coins-=cash; s.food-=grain;
    // Old packets retain their exact original ordering. A project in a
    // new world helps only after its completion, never during construction.
    if(!elapsed&&s.chronicle&&actions[id].days){
      tick(s,actions[id].days);
      if(s.dead)return record(s,'此生已尽，这次行动没有完成。')
    }
    const count=s.counts[id]=(s.counts[id]||0)+1;
    let text='';
    function inc(k,n){s[k]=round(clamp(s[k]+n));}
    function diffuse(points) {inc('adoption',points*(1+s.power/35+s.network/100)*(1-s.adoption/100));}
    switch (id) {
      case 'observe':
        s.known=true;
        text='你辨认出自己的来历。'+s.host+(s.role==='wild'?'。开试田，或将乡音升至 12、信任升至 8，才能安顿。':'。安顿后，每月有口粮与工钱。');
        unlock(s,'初识此身');
        break;
      case 'talk': {
        const t=train(s,'通言');
        const r=affinity(s,npcId,8+t*3+Math.floor(s.skill/15));
        inc('skill',2+t);
        if(t||s.skill>=12) text=r.visits? '「又见面了。上回的事，我还记着呢。」':'「新来此地？先找份活计，街坊会照应你。」';
        else text='乡音难辨。你跟着对方拱手回礼，听懂了几句问候。';
        if (t) text+=' 礼数提示 · 先问安，再问来意。';
        if (!r.talked) { s.reach++; s.relations['#'+String(npcId||'街坊').slice(0,90)].talked=true; }
        if (s.trust>=8) unlock(s,'立足乡里');
        break;
      }
      case 'learn': {
        const t=train(s,'博闻')+train(s,'通言');
        inc('skill',9+3*t); affinity(s,npcId,5);
        text='你学会了本地的问候与称谓，乡音熟练度 '+s.skill+'。';
        break;
      }
      case 'trade': {
        const sale=5+train(s,'商道')*2+Math.floor(s.trust/25)+(s.role==='merchant'?2:0);
        s.coins+=sale; affinity(s,npcId,6);
        text='售出 2 份口粮，得 '+sale+' 钱。易手的钱粮不计入社会增产。';
        unlock(s,'第一笔买卖');
        break;
      }
      case 'work': {
        const wage=6+(s.role==='artisan'?3:0)+Math.floor(s.skill/25);
        s.coins+=wage; s.food+=3; inc('health',-4);
        text='做工换来 '+wage+' 钱与 3 份口粮。'+(settled(s)?'你找到了安身的活计。':'还需务农或学会乡音与人相处，才有稳定口粮。');
        break;
      }
      case 'eat':
        inc('health',14+talent(s,'医理')*3); text='热饭下肚，体力恢复至 '+s.health+'。'; break;
      case 'rest':
        inc('health',24+train(s,'医理')*6); text='一觉醒来，体力恢复至 '+s.health+'。'; break;
      case 'farm': {
        const t=train(s,'农学');
        inc('innovation',12+4*t); diffuse(2+t); inc('health',-3); inc('ecology',-1);
        s.food+=5+t;
        text='试田收得 '+(5+t)+' 份口粮。新种法将在年末结算产出，授业可加快传播。';
        unlock(s,'一粒新种'); break;
      }
      case 'irrigate':
        inc('irrigation',18+train(s,'农学')*3); inc('resilience',10); diffuse(4);
        text='沟渠接入农田，旱年损失将降低。防灾能力 '+s.resilience+'。'; unlock(s,'引水入田'); break;
      case 'teach': {
        const t=train(s,'博闻');
        inc('tech',2+t); inc('network',4+t); diffuse(6+t); inc('trust',3); inc('welfare',1);
        text='学徒带走了你的方法。本地采用率 '+s.adoption+'%。'; unlock(s,'传道授业'); break;
      }
      case 'organize':
        inc('power',8+train(s,'经世')*3); inc('network',8); inc('resilience',3);
        text='街坊结社守望，推你出面议事。号召力 '+s.power+'。'; unlock(s,'众望所归'); break;
      case 'relief':
        inc('welfare',6+train(s,'医理')*2); inc('trust',6); inc('resilience',7);
        text='四份口粮送到急需的人家，乡人记住了这份善意。'; unlock(s,'雪中送炭'); break;
      case 'sail': {
        const risk=seaRisk(s);
        const lost=roll(s.config.seed,s.day,count+200)<risk;
        train(s,'舟舆');
        if (lost) {
          inc('health',-22); text='船遇风浪，货物尽失，体力受损。';
        } else {
          s.coins+=18; inc('network',5); inc('tech',2); diffuse(2);
          text='顺利归航，得 18 钱，带回外地技艺。'; unlock(s,'乘风归来');
        }
        text+=' 此行风险 '+round(risk*100)+'%。'; break;
      }
      case 'explore': {
        const found=2+Math.floor(roll(s.config.seed,s.day,count+400)*4);
        s.food+=found; inc('health',-3); text='沿着野径找到 '+found+' 份可食野果。'; break;
      }
      case 'craft':
        inc('tech',6+train(s,'匠造')*3); diffuse(3); text='新器具省了农人不少力气。技术水平 '+s.tech+'。'; unlock(s,'利其器'); break;
      case 'plant':
        inc('ecology',6); inc('resilience',3); text='树苗扎根，日后可护住河岸和表土。'; unlock(s,'前人栽树'); break;
      case 'petition':
        inc('power',4+train(s,'经世')*2); diffuse(14); inc('network',5);
        text='地方采纳了你的提议，新法覆盖 '+s.adoption+'% 的人家。'; unlock(s,'一议兴邦'); break;
    }
    s.peakPower=Math.max(s.peakPower,s.power-s.initialPower);
    if (s.health===0) die(s,'遭遇意外');
    if(!elapsed&&!s.chronicle)tick(s,actions[id].days);
    if (s.dead) text+=' 此生已尽，可继续推演后世。';
    return record(s,text);
  }
  // Normal play only: start work without jumping the calendar. A trusted
  // game clock advances the world separately; settlement cannot add days.
  // The legacy act() remains for versioned history replay and lab fixtures.
  const act=(s,id,arg='')=>applyAction(s,id,arg);
  function liveDuration(id,arg=''){
    return id==='palace'?(typeof PalaceChronicle==='undefined'?null:PalaceChronicle.steps[arg]?.days??null):actions[id]?.days??null;
  }
  const validSecond=sec=>Number.isInteger(sec)&&sec>=0&&sec<86400;
  const atSecond=(s,sec)=>s.day*86400+sec;
  function beginLive(s,id,arg='',sec=0){
    if(!validSecond(sec))return {ok:false,reason:'时钟无效'};
    const duration=liveDuration(id,arg),why=cost(s,id,arg);
    if(why||duration===null)return {ok:false,reason:why||'行动时长无效'};
    if(duration===0)return {ok:true,kind:'instant',text:act(s,id,arg)};
    if(s.liveAction)return {ok:false,reason:'正在完成另一项事务'};
    const startAt=atSecond(s,sec),dueAt=startAt+duration*86400;
    if(dueAt>=END*86400)return {ok:false,reason:'百年结束前不能完成'};
    s.liveAction={id,arg,startAt,dueAt};
    return {ok:true,kind:'pending',dueAt};
  }
  function cancelLive(s,sec,reason){
    if(!validSecond(sec)||s.dead||!s.liveAction||atSecond(s,sec)<s.liveAction.dueAt||reason!=='person-unavailable')return {ok:false};
    const a=s.liveAction;delete s.liveAction;return {ok:true,kind:'cancelled',id:a.id,arg:a.arg,text:record(s,'事务未能完成：原交往对象已离开。')};
  }
  function completeLive(s,sec){
    const a=s.liveAction;
    if(!validSecond(sec)||s.dead||!a||atSecond(s,sec)<a.dueAt)return {ok:false,reason:'尚未到完成时刻'};
    delete s.liveAction;
    // Resources and historical eligibility are checked again on delivery;
    // an impossible project never grants its rewards retroactively.
    const why=cost(s,a.id,a.arg,true);
    if(why)return {ok:true,kind:'cancelled',id:a.id,arg:a.arg,text:record(s,'事务未能完成：'+why)};
    const before=s.day,text=applyAction(s,a.id,a.arg,true);
    if(s.day!==before)throw Error('live action unexpectedly advanced time');
    return {ok:true,kind:'completed',id:a.id,arg:a.arg,text};
  }
  function liveHandover(s,slot){
    if(s.config.playRulesVersion!==1||s.dead||s.day>=END||!Number.isSafeInteger(slot)||slot<0||slot>=1000000||s.food<2)return {ok:false,reason:'无法当面送粮'};
    s.food-=2;s.counts.deliver=(s.counts.deliver||0)+1;
    return {ok:true,foodDelta:-2,text:record(s,'已当面交付两份口粮，惠及第 '+(slot+1)+' 号住户。')};
  }
  function liveResult(value){
    let data=value;try{if(typeof data==='string')data=JSON.parse(data)}catch{return null}
    return data&&['completed','cancelled'].includes(data.kind)&&has(actions,data.id)&&typeof data.arg==='string'?{kind:data.kind,id:data.id,arg:data.arg}:null;
  }
  const weights = Object.freeze({社会增产:0.30,影响力:0.20,权力:0.15,人口承载:0.15,技术:0.10,民生:0.05,生态:0.03,救灾:0.02,生存时间:0});
  function score(s) {
    const values = [s.surplus/100, s.adoption*10+s.network*3+s.reach*2+(s.trust-s.initialTrust)*2,
      s.peakPower*15,(s.population-s.baselinePopulation)/10,(s.tech-s.baseTech)*20,
      (s.welfare-55)*25,(s.ecology-65)*20,s.mortalityAverted*2, (s.deathDay??s.day)/360];
    const dimensions=Object.entries(weights).map(([name,weight],i)=>({name,value:round(values[i]),weight:s.config.weights?s.config.weights[i]/100:weight}));
    const multiplier=Math.round(Object.values(s.factors).reduce((a,b)=>a*b,1)*10000)/10000;
    return {total:round(multiplier*dimensions.reduce((a,x)=>a+x.value*x.weight,0)),multiplier,dimensions};
  }
  return {create,act,advance,score,cost,relation,preview,seaRisk,actions,effects,END,weights,settled,liveDuration,beginLive,completeLive,cancelLive,advanceLiving,liveResult,liveHandover};
})();
