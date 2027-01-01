'use strict';
// Classic scripts keep file:// support. Each URL has at most one request in flight.
// Scene JS stays resident. Geometry and GPU buffers have a separate lifetime.
// Keep page, scene scripts and both worker dependency graphs in sync
// across CDN upgrades. Plain files retain the original filesystem paths.
const assetQuery=typeof location!=='undefined'&&/^https?:$/.test(location.protocol)?'?v=0.9.1':'';
const Stream=(()=>{
 const files={
  realMaps:'graphics/real-materials',outfits:'graphics/outfit-budget',travelerMaterials:'graphics/traveler-materials',packed:'graphics/packed-geometry',shortHair:'characters/cropped-hair',realHead:'characters/natural-head',modernBody:'characters/traveler-body',modernHead:'characters/traveler-head',modernGear:'characters/traveler-gear',
  avenue:'scenes/avenue-life',dressed:'scenes/capital-dressing',lanes:'scenes/market-lanes',
  inquiry:'characters/neighborhood-conversation',props:'characters/carry-props',shoes:'graphics/foot-contact',streamPeople:'graphics/crowd-stream',facial:'characters/facial-rig',parcel:'scenes/parcel',pursuit:'characters/pursuit',traffic:'characters/traffic',carriage:'scenes/carriage',property:'characters/lost-property',pouch:'scenes/pouch',
  textiles:'graphics/textures',illustration:'graphics/illustration',materials:'graphics/materials',beliefs:'characters/world-model',residents:'characters/residents',
  journeys:'ui/journeys',rain:'graphics/rain',ambience:'audio/breathe',portraits:'graphics/portraits',lens:'graphics/optics',market:'scenes/market',portrait:'characters/portrait',surface:'graphics/surfaces',geometry:'graphics/geometry',renderer:'graphics/renderer',sky:'graphics/atmosphere',
  horizon:'scenes/horizon',foliage:'scenes/foliage',architecture:'scenes/architecture',terrain:'scenes/landmarks',town:'scenes/town',
  farm:'scenes/farm',rooms:'scenes/rooms',forest:'scenes/wilderness',harbor:'scenes/harbor',
  crowd:'characters/crowd',people:'characters/humans',hair:'characters/coiffure',armour:'characters/armour',attire:'characters/attire',body:'characters/body',
  wards:'scenes/wards',monuments:'scenes/monuments',quarter:'scenes/quarter',capital:'scenes/changan',townMap:'ui/city',
  dialogue:'characters/dialogue',world:'scenes/world'
 };
 const base=['geometry','outfits','realMaps','travelerMaterials','sky','textiles','illustration','materials','surface','lens','shoes','streamPeople','portraits','facial','renderer','architecture','foliage','horizon','terrain','crowd','beliefs','residents','property','traffic','pursuit','hair','armour','people','attire','body','dialogue','props','inquiry','world'];
 const pending=new Map(),ready=new Set(),retryAt=new Map();
 const loaded=name=>ready.has(name);
 function load(name){
  if(!Object.hasOwn(files,name))return Promise.reject(Error('未知场景'));
  if(ready.has(name))return Promise.resolve(name);
  if(pending.has(name))return pending.get(name);
  const task=new Promise((resolve,reject)=>{
    const script=document.createElement('script');
    script.async=false;script.src='src/'+files[name]+'.js'+assetQuery;
    script.onload=()=>{pending.delete(name);ready.add(name);retryAt.delete(name);resolve(name)};
    script.onerror=()=>{pending.delete(name);script.remove();retryAt.set(name,performance.now()+8000);reject(Error(script.getAttribute('src')))};
    document.head.append(script)
  });
  pending.set(name,task);return task
 }
 function nearby(x,z){
  const set=[];
  if(hypot(x+16,z-42)<27)set.push('farm');
  if(x>13&&x<73&&abs(z)<39)set.push('harbor');
  const u=x-256*Math.round(x/256),v=z-256*Math.round(z/256);
  if(hypot(u-86,abs(v)-76)<88||u< -98&&abs(v)>20)set.push('forest');
  return set
 }
 function request(name){
  if(loaded(name))return true;
  if(!pending.has(name)&&(retryAt.get(name)||0)<performance.now()){
   load(name).catch(err=>toast('场景未能载入 · '+err.message+'　稍后会自动重试。'))
  }
  return false
 }
 async function ensure(names,progress){
  const tasks=[...new Set(names)];let count=0;
  await Promise.all(tasks.map(name=>load(name).then(()=>progress?.(++count/tasks.length,name))));
 }
 function initial(config,at){
  const urban=config.worldVersion===1&&config.era==='tang'&&config.environment==='都城'?
   ['wards','monuments','quarter','dressed','lanes','avenue','capital','townMap']:[];
  if(config.mode==='body'&&['custom','yao','workshop'].includes(config.avatar)){
   urban.push('packed','modernBody','modernGear','modernHead');
   if(config.character?.hair===3)urban.push('shortHair');
   if(config.avatar==='custom'&&!config.character?.style)urban.push('realHead')
  }
  return [...base,...urban,...(config.environment==='山林'?[]:['town','market','pouch','carriage','parcel']),...nearby(at.x,at.z)]
 }
 return {loaded,load,initial,request,ensure,nearby}
})();
