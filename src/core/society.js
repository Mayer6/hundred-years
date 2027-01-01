'use strict';
// A single clock feeds a compact world ledger. Rendering and scoring do
// not depend on when the background job gets CPU time. A save contains
// only verifiable operations, never a million resident objects.
function makeWorldSociety(s,folks,ops,readHour,options={}){
 const {min,max,floor,round}=Math;
 const c=s.config,locals=folks.length;
 const contacts=c.contextVersion===1&&typeof ContactWorld!=='undefined'?ContactWorld.create(c.seed,options.contacts,s.day):null;
 let people=null,disposed=false,failed=false,queued=false,work=null;
 let through=-1,cursor=0,planned=0,done=0,rows=[],listener=null;
 const paced=options.paced??(typeof document!=='undefined'&&typeof document.createEvent==='function');
 const time=()=>typeof performance==='undefined'?Date.now():performance.now();
 const schedule=options.schedule||((fn)=>setTimeout(fn,0));
 const completed=Object.create(null);
 const policy={farm:['harvest',19],irrigate:['irrigation',52],relief:['relief',49],teach:['school',36],
  plant:['irrigation',13],trade:['trade',12],organize:['relief',15],petition:['school',15],
  craft:['trade',18],work:['trade',5]};
 const emit=(day,region,kind,strength,id,target)=>rows.push({day,region,kind,strength,id,target});
 function collect(){
  const end=s.day,from=through+1;
  if(end<from)return;
  for(let m=floor(from/30);m<=floor(end/30)&&m<1200;m++){
   if(m*30+24<from||m*30+24>end)continue;
   rows.push(...Chronicle.pulses(c,m))
  }
  const w=s.chronicle;
  if(w){
   const records=Chronicle.catalog(c);
   for(const r of w.outcomes){
    if(r.day<from||r.day>end)continue;
    const e=records.find(x=>x.id===r.id);
    if(!e?.code)continue;
    const factor=e.damage?max(.08,1-r.protection/100):1;
    emit(e.day,e.region,e.code,max(1,round(e.strength*factor)),e.id)
   }
   for(const r of w.branches){
    if(r.day<from||r.day>end)continue;
    emit(r.day,0,r.kind,max(12,r.scale),'choice-'+r.id+'-'+(r.royal?'royal':'public'))
   }
   for(const r of w.responses){
    if(r.day<from||r.day>end||r.mirror)continue;
    emit(r.day,0,r.kind,r.trust>=0?19:5,'mind-'+r.id+'-'+r.lead)
   }
  }
  for(;cursor<ops.length;cursor++){
   let [id,arg,old]=ops[cursor];if(id==='live-handover'){emit(old,floor(arg.slot/1000),'relief',90,'household-'+cursor,arg.slot);continue}
   const live=id==='live-complete'?Sim.liveResult(arg):null;
   if(live){if(live.kind!=='completed')continue;id=live.id;arg=live.arg}
   const effect=policy[id],delay=live?0:Sim.actions[id]?.days;
   // The death date alone is insufficient. A completed harvest can
   // expend the very last health point, while death mid-project prevents it.
   if(effect){
    completed[id]=(completed[id]||0)+1;
    if(completed[id]>(s.counts[id]||0))continue
   }
   if(id==='palace'&&arg==='service'&&!w?.court?.plans.some(p=>p.kind==='service'&&p.day===old+(live?0:3)))continue;
   if(id==='deliver'){
    const [kind,n]=arg.split('/'),target=Number(n);
    emit(old+(live?0:Sim.actions.deliver.days),floor(target/1000),kind,90,'household-'+cursor,target);
   }else if(id==='palace'&&arg==='service')emit(old+(live?0:3),0,'relief',28,'station-'+cursor);
   else if(effect)emit(old+delay,0,effect[0],effect[1],'action-'+cursor)
  }
  // Mutations with the same date must keep the same order across one
  // giant leap, incremental play, a delayed worker and a fresh load.
  rows.sort((a,b)=>a.day-b.day||(a.id<b.id?-1:a.id>b.id?1:0));
  through=planned=end
 }
 function info(){
  const stat=people?.stats();
  return {day:stat?.day??-1,target:s.day,ready:!!people&&stat.day===s.day&&done>=rows.length,
   error:failed,locals,total:1000000,regions:1000,progress:stat?max(0,min(100,floor(stat.day*100/max(1,s.day)))):0}
 }
 function chunk(){
  queued=false;
  if(disposed)return;
  try{
   collect();
   const start=time();
   if(!people)people=makePopulation({seed:c.seed,era:c.era,locals});
   let count=0;
   do{
    const end=min(planned,(floor(people.stats().day/30)+1)*30);
    const a=done;
    while(done<rows.length&&rows[done].day<=end)done++;
    if(!people.advanceTo(end,rows.slice(a,done)))throw Error('Invalid world event range');
    count++;
    if(end===planned)break
   }while(!paced||time()-start<6&&count<16);
   if(done>256||done===rows.length){rows=rows.slice(done);done=0}
  }catch(error){
   failed=true;
   if(!paced)throw error;
   console.error('Population model',error)
  }
  const progress=info();
  if(listener)listener(progress);
  if(!failed&&!progress.ready)queue()
 }
 function queue(){
  if(queued||disposed||failed)return;
  if(!paced){chunk();return}
  queued=true;work=schedule(chunk)
 }
 function sync(){
  if(disposed||failed)return;
  if(through<s.day||!people)queue()
 }
 function dispose(){disposed=true;listener=null;people=null;rows=[];if(queued)clearTimeout(work)}
 function person(id){
  const f=folks[id];
  if(Number.isInteger(id)&&id>=0&&id<locals&&f)return {
   id,region:0,local:true,localIndex:id,name:f.name,job:f.kind,jobId:f.job,age:f.traits.age,female:f.traits.female,
   generation:f.generation,personId:f.relationId,joinedDay:f.joinedDay,activity:f.activity||'街坊日常'
  };
  return people?.person(id)??null
 }
 function individual(id){
  if(/^p/.test(id)){
   const f=folks.find(x=>(x.relationId||x.id)===id);
   return f?{personId:id,job:f.kind,activity:f.activity}:null
  }
  const m=/^n(\d+)g\d+$/.exec(id);if(!m)return null;
  const p=person(Number(m[1]));return p?.personId===id?p:null
 }
 function observe(f,seconds,op){
  if(!contacts||!f||f.archive||f.preview)return false;
  const id=f.relationId||f.id;if(contacts.has(id))return false;
  if(f.worldPerson){
   const p=individual(id);return !!p&&contacts.see(p,s.day,seconds,op)
  }
  return contacts.see({personId:id,name:f.name,seed:f.seed,female:f.traits?.female,bornDay:f.bornDay,
   joinedDay:f.joinedDay||0,region:0,job:f.kind},s.day,seconds,op)
 }
 function contactRecord(id){return contacts?.read(id,s.day,individual,summary)??null}
 function contactStats(){return contacts?.stats(s.day,individual,summary)??{seen:0,living:0,archived:0,elapsedDays:0}}
 function watch(fn){listener=fn}
 function weather(r=0){return Chronicle.weather(c,s.day,readHour(),r)}
 function summary(r=0){return people?.region(r)??null}
 function sample(r,k=8,offset=0){
  if(!Number.isInteger(r)||r<0||r>999||!Number.isInteger(k)||!Number.isInteger(offset)||offset<0||offset>=1000)return [];
  return Array.from({length:min(max(k,0),1000-offset)},(_,j)=>person(1000*r+offset+j))
 }
 return {dispose,sync,watch,info,person,sample,weather,region:summary,contacts,observe,contactRecord,contactStats,stats:()=>people?.stats()??info()}
}
