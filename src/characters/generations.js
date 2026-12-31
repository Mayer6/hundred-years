'use strict';
// A household keeps its address (p0 ... p89). Its current occupant, age
// and trade can be reconstructed without loading a scene or replaying days.
// The original world uses 360-day years. All dates are relative to entry.
const residentLineage=(()=>{
  const year=360,adult=18;
  const trades=['merchant','farmer','scholar','guard','weaver','healer','child','sailor','monk'];
  const surnames='白王李崔赵韦张杜温苏韩林宋陈何严郭陆许尹裴阎徐薛贺钱周章萧卢郑杨沈';
  const women=['青阿素秋元长玉如兰安云怀若灵令惠明婉碧锦','禾娘书简黛春知玉花平宁七九瑛柳芷月香儿雪'];
  const men=['青阿仲秋元长景行承安云怀若子怀德思信伯崇','禾川书简远生常玉山平宁七九石柳松和成明仁'];

  // A sparse map can omit earlier namesakes. World creation supplies its
  // own Set, updated in spawn order exactly as in the legacy NPC builder.
  function founderName(id,worldSeed,priorNames=new Set()){
    const baseJob=residentJob(id);
    if(baseJob<0)return null;
    const i=typeof id==='number'?id:Number(id.slice(1));
    const random=rng(hash(worldSeed,i+30)),pick=str=>str[Math.floor(random()*str.length)];
    const woman=portraitTraits(trades[baseJob],hash(i,worldSeed)).female;
    const words=woman?women:men;
    let name;
    for(let attempt=0;attempt<12;attempt++){
      name=pick(surnames)+pick(words[0])+pick(words[1]);
      if(!priorNames.has(name))break;
    }
    priorNames.add(name);
    return name;
  }
  // Standalone lookups use canonical full-town order. Lazily memoize a
  // prefix per seed. Menu validation only calls career and skips this.
  const registries=new Map();
  function founder(slot,worldSeed){
    let book=registries.get(worldSeed);
    if(!book){
      if(registries.size>=4)registries.delete(registries.keys().next().value);
      book={names:[],taken:new Set()};
      registries.set(worldSeed,book);
    }
    for(let i=book.names.length;i<=slot;i++)
      book.names.push(founderName(i,worldSeed,book.taken));
    return book.names[slot];
  }
  // Preserve the child's seed and gender through apprenticeship. A girl
  // can always choose weaving, a boy can always choose the traveller role.
  function profession(seed,female){
    const options=female?[1,2,4,7]:[1,2,7,8];
    const start=hash(seed,2671)%options.length;
    for(let i=0;i<options.length;i++){
      const job=options[(start+i)%options.length];
      if(portraitTraits(trades[job],seed).female===female)return job;
    }
    return female?4:8;
  }
  function successor(origin,generation){
    const seed=hash(origin,Math.imul(generation,0x9e3779b1));
    return seed===origin?(origin+generation)>>>0:seed;
  }
  function career(id,worldSeed,day=0){
    const baseJob=residentJob(id);
    if(baseJob<0||!Number.isSafeInteger(day)||day<0||!Number.isInteger(worldSeed)||
      worldSeed<0||worldSeed>0xffffffff)return null;
    const slot=typeof id==='number'?id:Number(id.slice(1));
    const origin=hash(slot,worldSeed),initial=portraitTraits(trades[baseJob],origin);
    const childSlot=baseJob===6;
    // Founders live to 65–85, with a few more years for elderly arrivals.
    const end=Math.max(65+hash(origin,532)%21,initial.age+3+hash(origin,533)%6);
    const firstChange=(end-initial.age)*year;
    let generation=0,joinedDay=0,seed=origin,entryAge=initial.age;
    if(day>=firstChange){
      // Household tenure is a seeded number of whole years. A direct
      // division makes a distant jump as cheap as the first succession.
      const tenure=(childSlot?54+hash(origin,534)%19:49+hash(origin,534)%7)*year;
      generation=1+Math.floor((day-firstChange)/tenure);
      joinedDay=firstChange+(generation-1)*tenure;
      seed=successor(origin,generation);
      const start=baseJob===5?26:baseJob===0?23:baseJob===8?27:19;
      entryAge=childSlot?7+hash(seed,535)%6:start+hash(seed,535)%(baseJob===8?6:9);
    }
    const bornDay=joinedDay-entryAge*year;
    const age=Math.floor((day-bornDay)/year),child=childSlot&&age<adult;
    const job=childSlot&&!child?profession(seed,portraitTraits('child',seed).female):baseJob;
    const nextDay=day-day%year+year;
    return {job,seed,generation,bornDay,joinedDay,age,child,baseJob,nextDay};
  }

  // The old dialogue accepts a fixed name alphabet. Cross the two original
  // word lists so none of these pairs can occur in a founding name. There
  // are at most two handovers in 100 years. Allocate each slot two of 181
  // disjoint addresses, then permute those addresses by family and seed.
  function heirName(first,slot,female,generation,worldSeed){
    const family=hash(worldSeed,first.charCodeAt(0));
    const k=(family%181+37*(slot*2+generation-1))%181;
    const lead='思景子承仲行信德崇伯';
    // Some addresses have an extra spelling using a suffix reserved for
    // women. This subrange never overlaps either of the other two tables.
    if(k<60)return first+lead[k%10]+'春知瑛月雪儿'[Math.floor(k/10)];
    const j=k-60;
    if(female&&j<50)return first+lead[j%10]+'娘黛花香芷'[Math.floor(j/10)];
    return first+'明令锦玉如兰灵惠素碧婉'[j%11]+'川远生常山石松和成明仁'[Math.floor(j/11)];
  }
  function profile(id,worldSeed,era='tang',day=0,founderName){
    const state=career(id,worldSeed,day);
    if(!state)return null;
    const slot=typeof id==='number'?id:Number(id.slice(1));
    const traits=portraitTraits(trades[state.job],state.seed,era);
    traits.age=state.age;
    traits.maturity=Math.min(1,Math.max(0,(state.age-19)/52));
    // A sparse map may have omitted an earlier namesake. Its own original
    // name can be supplied by world creation without mutating the registry.
    const fullName=typeof founderName==='string'&&founderName.length===3?founderName:founder(slot,worldSeed);
    const name=state.generation===0?fullName:
      heirName(fullName[0],slot,traits.female,state.generation,worldSeed);
    return {...state,traits,name};
  }
  return {career,profile,founderName};
})();
function residentCareer(id,worldSeed,day=0){
  return residentLineage.career(id,worldSeed,day);
}
function residentProfile(id,worldSeed,era='tang',day=0,founderName){
  return residentLineage.profile(id,worldSeed,era,day,founderName);
}
function residentFounderName(id,worldSeed,priorNames){
  return residentLineage.founderName(id,worldSeed,priorNames);
}
