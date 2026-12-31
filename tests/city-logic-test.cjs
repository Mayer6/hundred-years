'use strict';
// CPU only. Use the shipping layout, plot generator, gate footprints,
// near-field renderer and optional atlas. Never open a browser or touch a save.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const src=path.resolve(__dirname,'../src');
const read=n=>fs.readFileSync(path.join(src,n+'.js'),'utf8');
const code=['core/math','characters/traits','scenes/wards','scenes/monuments','scenes/quarter','scenes/market-lanes','scenes/avenue-life','scenes/capital-dressing','scenes/changan'].map(read).join('\n');
const occupations=['merchant','farmer','scholar','guard','weaver','healer','child','sailor','monk'];
const {makeChangAn,quarterWalls,changAnBounds}=Function('jobs',code+';return {makeChangAn,quarterWalls,changAnBounds}')(occupations);
const failures=[],results={};
function check(label,fn){
 try{const result=fn();results[label]=result??'ok'}catch(e){failures.push(label+' — '+e.message)}
}
function setup(seed=618729){
 const state={config:{seed,era:'tang',environment:'都城',year:618},year:618,day:0,power:0,role:'artisan',dead:false,chronicle:{}};
 // The renderer returns immutable cache keys. No objects or GPU buffers are
 // created for invisible geometry. The plot collision generator is real.
 const city=makeChangAn(state,{mesh:key=>key});
 const draw=(x,z,hour=9,t=0,quality=1)=>{
  const out=[],lights=[],actors=city.render({x,z},t,hour,lights,out,quality,(name,n)=>name+n);
  return {out,lights,actors}
 };
 return {city,state,draw}
}
if(require.main!==module){module.exports={setup};return}
const {city:c,state:s,draw}=setup(),{homeX:X,homeZ:Z}=c;
const toWorld=(x,z)=>({x:x-X,z:z-Z}),near=(a,b)=>Math.abs(a-b)<1e-5;
const at=(x,z,h=0)=>c.collides(x-X,z-Z,h);
function rank(power=0,h=9,options={}){
 Object.assign(s,{power,role:'artisan',dead:false,chronicle:{},...options});c.setHour(h);c.consumeBlock()
}
function walk(x0,z0,x1,z1,step=.5){
 const n=Math.ceil(Math.hypot(x1-x0,z1-z0)/step);
 let from={x:x0,z:z0};
 for(let i=0;i<=n;i++){
  const t=n?i/n:0,x=x0+(x1-x0)*t,z=z0+(z1-z0)*t;
  assert(!c.collides(x,z,0,from),'blocked at '+[x,z]+' on '+[x0,z0]+' → '+[x1,z1]);
  from={x,z}
 }
}
function through(g,lateral=0,depth=0){
 return {x:g.x+(g.odd?depth:lateral),z:g.z+(g.odd?lateral:depth)}
}
function mapAt(x,z){
 const marks=[],rect=(a,b,w,d,color)=>marks.push({a,b,w,d,color}),dot=(a,b,r,color)=>marks.push({x:a,z:b,r,color});
 // Common 2D primitives allow the area layer to draw water directly.
 const ctx={beginPath(){},ellipse(a,b,w,d){marks.push({ellipse:true,x:a,z:b,w,d})},
  arc(a,b,r){marks.push({circle:true,x:a,z:b,r})},moveTo(){},lineTo(){},closePath(){},fill(){},stroke(){},
  fillRect:rect,save(){},restore(){}};
 c.smallMap(ctx,x,z,rect,dot);return marks
}
const covers=(o,x,z)=>o.ellipse?((x-o.x)/o.w)**2+((z-o.z)/o.d)**2<1:
 o.a!==undefined&&x>=o.a&&x<=o.a+o.w&&z>=o.b&&z<=o.b+o.d;
check('footprints',()=>{
 const cells=new Map(),names=new Set(),regions=new Set(),market=c.wards.filter(w=>w.kind==='market');
 assert.equal(c.wards.length,110);assert.equal(market.length,2);
 assert.equal(c.wards.filter(w=>w.kind==='ward'&&w.side==='west').length,55);
 assert.equal(c.wards.filter(w=>w.kind==='ward'&&w.side==='east').length,53);
 for(const w of c.wards){
  assert(!names.has(w.id)&&!regions.has(w.region));names.add(w.id);regions.add(w.region);
  assert(w.u>w.w&&w.v>w.n&&near(w.cx,(w.w+w.u)/2)&&near(w.cz,(w.n+w.v)/2));
  assert.equal(w.rows,w.kind==='market'?2:1);
  assert.equal(w.street,w.col<5?5-w.col:w.col-4);
  assert.equal(w.row,w.ordinal-1+(w.street<3?4:0));
  assert.equal(w.side,w.col<5?'west':'east');
  assert.equal(w.dest,c.get(w.id));assert.equal(w.dest.name,w.name);
  for(let r=w.row;r<w.row+w.rows;r++){
   const key=w.col+','+r;assert(!cells.has(key),'overlapping ward '+key);cells.set(key,w)
  }
  // Centres, interiors of all four corners, and both street margins.
  for(const x of [w.w+1,w.cx,w.u-1])for(const z of [w.n+1,w.cz,w.v-1])assert.equal(c.wardAt(x,z),w);
  for(const x of [w.w-3,w.u+3])assert.equal(c.wardAt(x,w.cz),null);
  for(const z of [w.n-3,w.v+3])assert.equal(c.wardAt(w.cx,z),null)
 }
 for(let col=0;col<10;col++)for(let row=0;row<13;row++){
  const reserved=col>=3&&col<=6&&row<4||col===9&&row>=11;
  assert.equal(cells.has(col+','+row),!reserved,'reservation '+col+','+row)
 }
 for(const [key,title] of [['1,4','西市'],['1,5','西市'],['8,4','东市'],['8,5','东市'],['5,5','开化坊']])
  assert.equal(cells.get(key).name,title);
 assert.equal(c.wardAt(0,0).region,0);
 return {wards:c.wards.length-2,markets:market.length,cells:cells.size}
});
check('landing points',()=>{
 rank(100);assert.equal(c.targets.length,c.wards.length+9);
 assert.equal(new Set(c.targets.map(t=>t.id)).size,c.targets.length);
 for(const t of c.targets){
  assert.equal(c.get(t.id),t);
  assert([t.x,t.z,t.yaw,t.pitch].every(Number.isFinite),t.id);
  assert(!c.denied(t.id,9));
  for(const [dx,dz] of [[0,0],[.35,0],[-.35,0],[0,-.35],[0,.35]]){
   assert(c.free(t.x+dx,t.z+dz,9)&&!c.lake(t.x+dx,t.z+dz),'unsafe target '+t.id)
  }
  if(t.kind==='ward'||t.kind==='market')assert.equal(c.wardAt(t.x,t.z)?.id,t.id)
 }
 assert(!c.get('unknown')&&c.denied('unknown',9));
 return c.targets.length
});
check('landing identities',()=>{
 const bad=c.targets.flatMap(t=>{const k=c.locate(t.x,t.z)?.id;return k===t.id?[]:[t.id+' > '+k]});
 assert.equal(bad.length,0,'wrong location label '+bad.join(', '))
});
check('gate passage axes',()=>{
 rank(35);let passages=0;
 for(const g of c.gates){
  const b=changAnBounds(g.kind),end=b.depth/2+2;
  assert.deepEqual(g.shape,b);assert(b.passages.length);
  for(const p of b.passages){
   for(const dx of [0,-p.width/2+.4,p.width/2-.4]){
    const a=through(g,p.x+dx,-end),z=through(g,p.x+dx,end);
    walk(a.x,a.z,z.x,z.z,.18)
   }
   const jamb=through(g,p.x+p.width*.5,0);
   assert(c.collides(jamb.x,jamb.z),'no jamb '+g.kind);
   passages++
  }
 }
 assert.equal(c.gates.find(g=>g.kind==='mingde').shape.passages.length,5);
 return {doors:c.gates.length,passages}
});
check('ward and market paths',()=>{
 rank(0);
 for(const w of c.wards){
  // At the origin the old neighbourhood takes over local collision. This
  // test deliberately verifies only the city layer on that 256 m patch.
  const n=w.n-5,b=w.v+5;
  if(w.kind==='ward')walk(w.dest.x,n,w.dest.x,b,1.05);
  else {
   // Walk around, not through, the market tower.
   assert(c.collides(w.cx,w.cz));
   const path=[[w.cx,b],[w.cx,w.cz+15],[w.cx+14,w.cz+15],[w.cx+14,w.cz-15],[w.cx,w.cz-15],[w.cx,n]];
   for(let i=1;i<path.length;i++)walk(...path[i-1],...path[i],.41)
  }
  if(w.street>=3&&w.kind==='ward')walk(w.w-5,w.cz,w.u+5,w.cz,1.2)
 }
 return c.wards.length
});
check('permissions',()=>{
 for(const [power,h,outer,court,palace] of [[0,9,1,0,0],[11,9,1,0,0],[12,9,1,1,0],[19,21,0,0,0],[20,21,1,1,0],[34,9,1,1,0],[35,9,1,1,1],[35,21,1,1,1]]){
  rank(power,h);
  assert.equal(!c.denied('hall',h),!!palace);assert.equal(!c.denied('office',h),!!court);
  assert.equal(!c.denied('chengtian',h),!!court);
  assert.equal(!c.denied('mingde',h),!!outer);
  for(const g of c.gates){
   const open=g.access==='court'?court:['palace','north'].includes(g.access)?palace:outer;
   for(const p of g.shape.passages){
    const a=through(g,p.x),from=through(g,p.x,.5);
    assert.equal(c.collides(a.x,a.z,1.28,from),!open,g.access+' '+power+' at '+h);
    const message=c.consumeBlock();if(!open)assert(message,'no gate message');
    assert.equal(c.consumeBlock(),'')
   }
  }
 }
 rank(0,9,{role:'official'});assert(!c.denied('office',9)&&c.denied('hall',9));
 rank(0,9,{role:'ruler'});assert(!c.denied('hall',9));
 rank(23,9,{chronicle:{court:{result:{kind:'refuge',day:1}}}});assert(!c.denied('hall',9));
 rank(0,21,{dead:true});assert(!c.denied('hall',21));
 rank(0);assert(c.curfew(5.49)&&!c.curfew(5.5)&&!c.curfew(19.99)&&c.curfew(20));
 assert(!c.denied('home',21))
});
check('no gate bypass',()=>{
 // Scan every possible narrow clearance on the palace perimeter at
 // walking and maximum jump height. Test both flanks and both inner gates.
 rank(0);
 for(const y of [0,1.28]){
  for(let k=-14100;k<=14100;k+=2)for(const z of [0,1492,3200])
   assert(at(k/10,z,y),'perimeter gap '+[k/10,z,y]);
  for(let k=0;k<=32000;k+=2)for(const x of [-1410,1410])
   assert(at(x,k/10,y),'side gap '+[x,k/10,y])
 }
 rank(12);
 for(let x=-1410;x<=1410;x+=.25)assert(at(x,1492,1.28),'court access leaked into palace');
 // From the court, the central avenue and both permitted side routes work.
 for(const x of [-705,0,705])walk(x-X,3215-Z,x-X,3185-Z);
 for(const x of [-1410,1410])walk(x-X-12,2340-Z,x-X+12,2340-Z);
 rank(35);walk(-X,3235-Z,-X,1076-Z,.45);
 rank(0,22);
 for(const g of c.gates){
  const p=g.shape.passages[0],prev=through(g,p.x,.17),away=through(g,p.x,.25),inside=through(g,p.x,.11);
  assert(!c.collides(away.x,away.z,0,prev),'trapped on the closing sill');
  assert(c.collides(inside.x,inside.z,0,prev),'can re-enter a locked gate');
  assert(c.free(g.x,g.z,9)===!['palace','north','court'].includes(g.access));
  assert(c.collides(g.x,g.z),'free() leaked its daytime override')
 }
});
check('axis and lake',()=>{
 rank(0);
 const lake=toWorld(4260,7710),shore=c.get('lake');
 assert(c.lake(lake.x,lake.z)&&!c.lake(shore.x,shore.z));
 assert.equal(c.locate(lake.x,lake.z).id,'lake');assert.equal(c.wardAt(lake.x,lake.z),null);
 assert(c.lake(lake.x+370,lake.z)&&!c.lake(lake.x+376,lake.z));
 assert(c.lake(lake.x,lake.z+120)&&!c.lake(lake.x,lake.z+126));
 const drawn=draw(lake.x,lake.z).out.find(o=>o.mesh.endsWith(':qujiang'));
 assert(drawn&&near(drawn.x,lake.x)&&near(drawn.z,lake.z));
 walk(-X,3215-Z,-X,8680-Z,.8);
 for(let z=3300;z<=8550;z+=130)for(const x of [-64,0,64]){
  const p=toWorld(x,z);assert.equal(c.locate(p.x,p.z).id,'axis');assert(!c.wardAt(p.x,p.z))
 }
});
check('deterministic plots',()=>{
 rank(0);const fresh=setup(),other=setup(17031);
 const probes=c.wards.filter((w,i)=>i%10===0||w.kind==='market').map(w=>[w.cx+97,w.cz+87]);
 const layout=(f,x,z)=>f(x,z).out.filter(o=>o.mesh.includes(':plot:')).map(o=>[o.mesh,o.x,o.z,o.rot]);
 const first=probes.map(p=>layout(draw,...p));
 assert(first.flat().length>40);
 // Cross the 850-entry plot cache cap. A revisit should be indistinguishable
 // from the same street generated in a different traversal order.
 for(const w of c.wards)draw(w.dest.x,w.dest.z);
 assert.deepEqual(probes.map(p=>layout(draw,...p)),first);
 assert.deepEqual(probes.slice().reverse().map(p=>layout(fresh.draw,...p)).reverse(),first);
 assert.notDeepEqual(probes.map(p=>layout(other.draw,...p)),first);
 return first.flat().length
});
check('projection and building footprints',()=>{
 rank(35);
 let placed=0,solids=0,fronts=0;const kinds=new Set(),variants=new Set(),orientations=new Set();
 for(const [index,w] of c.wards.entries()){
  if(index%3!==0&&w.kind!=='market')continue;
  const x=w.cx+101,z=w.cz+(index%2?110:-100);
  const items=draw(x,z).out,marks=mapAt(x,z);
  for(const o of items){
   const match=/^lod:capital:plot:(yard|shop|inn|grove|workshop)([0-3])$/.exec(o.mesh);
   if(!match)continue;
   const [,kind,which]=match,sign=Math.cos(o.rot)>0?1:-1,inside=c.wardAt(o.x,o.z);
   assert(inside===w,'rendered house escaped its ward');
   assert(marks.some(m=>near(m.a+m.w/2,o.x)&&near(m.b+m.d/2,o.z)),'missing parcel on map');
   for(const b of quarterWalls(kind,+which)){
    const a=o.x+sign*b.x,d=o.z+sign*b.z;
    assert(c.collides(a,d,0),'render and collision diverged '+[kind,which,o.rot,a,d]);solids++
   }
   if(kind==='yard'){
    for(const j of [15,11,8,3,0])assert(!c.collides(o.x,o.z+sign*j),'blocked courtyard entry');
    fronts++
   }
   placed++;kinds.add(kind);variants.add(which);orientations.add(sign)
  }
 }
 assert(placed>50&&fronts>5&&solids>500&&kinds.size===5&&variants.size===4&&orientations.size===2);
 for(const f of c.features){
  const rect=mapAt(f.x,f.z).find(m=>near(m.a+m.w/2,f.x)&&near(m.b+m.d/2,f.z)&&
   near(m.w,f.odd?f.shape.depth:f.shape.width)&&near(m.d,f.odd?f.shape.width:f.shape.depth));
  assert(rect,'missing projected footprint for '+f.kind+' '+[f.x,f.z]);
  if(!f.shape.passages.length)assert(c.collides(f.x,f.z));
 }
 return {placed,solids,fronts,monuments:c.features.length}
});
check('gate drawing and lock state',()=>{
 for(const g of [c.gates.find(g=>g.access==='ward'&&g.odd),c.gates.find(g=>g.kind==='mingde'),
   c.gates.find(g=>g.kind==='chengtian'),c.gates.find(g=>g.kind==='xuanwu')]){
  for(const h of [9,22]){
   rank(0,h);
   const {out}=draw(g.x,g.z,h),locked=c.collides(g.x,g.z);
   const shutters=out.filter(o=>o.mesh.includes(':shutter')&&g.shape.passages.some(p=>{
    const a=through(g,p.x);return near(a.x,o.x)&&near(a.z,o.z)
   }));
   assert.equal(shutters.length,locked?g.shape.passages.length:0);
   assert(out.some(o=>o.mesh.endsWith(':monument:'+g.kind)&&o.x===g.x&&o.z===g.z&&o.rot===g.rot))
  }
 }
});
check('map legibility',()=>{
 rank(0);
 const lake=toWorld(4260,7710),marks=mapAt(lake.x,lake.z);
 assert(marks.some(o=>covers(o,lake.x,lake.z)),'lake not shown at its physical centre');
});
check('gate layer priority',()=>{
 for(const z of [3200,8652]){
  const v=toWorld(0,z),rects=mapAt(v.x,v.z).filter(o=>covers(o,v.x,v.z));
  assert(rects.length&&rects.at(-1).w<90,'axis painted over the gate at z='+z)
 }
});
check('non-gate interactions',()=>{
 rank(0,21);
 const obj=c.features.find(o=>o.kind==='drum');
 assert(!c.points(obj.x,obj.z).some(e=>!e.gate&&e.lock),'curfew message attached to a street drum')
});
check('calendar names and rewind',()=>{
 const names=()=>c.wards.map(w=>w.name),base=names();
 const set=(year,month=12)=>{s.year=year;s.day=(year-618)*360+(month-1)*30;c.update();
  for(const w of c.wards)assert(w.name===w.dest.name&&w.name===c.get(w.id).name)};
 const has=name=>names().includes(name);
 assert(has('安民坊')&&!has('安仁坊')&&has('隆庆坊'));
 set(649);assert(has('安民坊')&&has('胜业坊'));set(650);assert(has('安仁坊')&&!has('安民坊'));
 set(709);assert(has('瑶林坊')&&has('玉楼坊'));set(710);assert(has('兴道坊')&&has('务本坊'));
 set(712);assert(has('兴庆坊')&&has('永平坊'));set(618,1);assert.deepEqual(names(),base)
});
check('remote residents and region zero',()=>{
 const local=c.wards.find(w=>w.region===0),seen=[],reserved=105;
 c.bind({info:()=>({ready:true,total:1000000,locals:reserved}),localCount:89,
   person:n=>({id:n,personId:'r'+n,name:'试户',seed:n>>>0,age:24,jobId:0,job:'农人',activity:'行走',female:false})});
 const x=local.w-3,z=local.v-20;
 for(let k=0;k<7;k++){
  const a=draw(x,z-6*k,9,k).actors;
  assert.equal(new Set(a.map(f=>f.number)).size,a.length);
  for(const f of a){
   assert(!c.collides(f.x,f.z)&&!c.lake(f.x,f.z),'resident inside building or water');
   assert(f.number>=reserved);
   if(f.x>local.w+8&&f.z<local.v-8&&c.wardAt(f.x,f.z)===local)seen.push(f.number)
  }
 }
 assert(seen.length>3,'test did not reach the origin ward');
 assert(seen.every(n=>n<1000),'region zero fell back to a street id: '+seen.slice(0,3).join(','));
 assert.equal(draw(0,0).actors.length,0,'nearby cast duplicated by remote simulation');
 return seen.length
});
check('paper atlas',()=>{
 const esc=v=>String(v).replace(/[&<>"']/g,k=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[k]));
 const atlas=Function('esc',read('ui/city')+';return cityAtlas')(esc);
 rank(0);
 const view=atlas.view(s,c,c.get('home'),9,'hall');
 const buttons=new Map();
 for(const match of view.matchAll(/data-do="city:pick:([^"]+)" class="caPlot ([^"]+)" style="left:([.\d]+)%;top:([.\d]+)%;width:([.\d]+)%;height:([.\d]+)%"/g)){
  const [,id,classes,l,t,b,h]=match;
  assert(!buttons.has(id),'duplicate map button '+id);
  const box={x:+l,z:+t,w:+b,d:+h,classes};
  assert(box.x>=0&&box.z>=0&&box.w>0&&box.d>0&&box.x+box.w<=100&&box.z+box.d<=100,id);
  buttons.set(id,box)
 }
 assert(view.includes('data-do="city:go:hall" class="caGo" disabled'),'closed palace enabled in map');
 const current=buttons.get(c.wardAt(0,0).id);assert(current?.classes.includes('caHere'));
 const seen=[];
 for(const w of c.wards){
  const b=buttons.get(w.id);assert(b,w.id+' missing on map');
  assert((w.side==='east'?b.x>50:b.x+b.w<50),'east/west map reversal '+w.id);
  assert.equal(atlas.find(c,w.name),w.id);assert.equal(atlas.find(c,w.reference),w.id);
  assert.equal(b.classes.includes('caShop'),w.kind==='market');
  for(const {w:p,b:o} of seen){
   assert(b.x>=o.x+o.w||b.x+b.w<=o.x||b.z>=o.z+o.d||b.z+b.d<=o.z,'overlapping map cells');
   if(p.col===w.col)assert((b.z-o.z)*(w.cz-p.cz)>0,'wrong N/S order '+w.id);
   if(p.row===w.row)assert((b.x-o.x)*(w.cx-p.cx)>0,'wrong E/W order '+w.id)
  }
  seen.push({w,b})
 }
 assert.equal(atlas.find(c,'東市'),c.wards.find(w=>w.name==='东市').id);
 assert.equal(atlas.find(c,'朱雀門'),'zhuque');
 assert.equal(atlas.find(c,'太極殿'),'hall');
 assert.equal(atlas.find(c,'无此地名'),'');
 return seen.length
});
check('real world integration',()=>{
 const deps=['core/math','core/history','core/counsel','core/court','core/chronicle','core/simulation',
  'core/resident-data','characters/traits','characters/generations','characters/recollections',
  'characters/neighborhood-conversation','scenes/town','scenes/landmarks','scenes/rooms','scenes/harbor',
  'characters/traffic','characters/lost-property','characters/pursuit','characters/world-model','characters/residents',
  'scenes/wards','scenes/monuments','scenes/quarter','scenes/market-lanes','scenes/avenue-life','scenes/capital-dressing','scenes/changan','scenes/world'];
 const {world,Sim}=Function('Stream',deps.map(read).join('\n')+';return {world,Sim}')(
  {loaded:()=>true,nearby:()=>[],request:()=>true});
 const state=Sim.create({worldVersion:1,seed:618729,lat:34.26,lon:108.94,environment:'都城',era:'tang',role:'artisan',system:'通言'});
 const before=JSON.stringify(state);
 const level=world({mesh(key,build){
  if(['valley','field','townGround'].includes(key))build({box(){},tri(){},quad(){}});
  return {key}
 }},state);
 const c=level.city;
 assert.equal(level.folks.length,89);assert.equal(c.targets.length,119);
 for(const p of c.targets){
  assert(!level.collides(p.x,p.z,0)&&!level.river(p.x,p.z)&&!level.roomAt(p.x,p.z),'bad real-world arrival '+p.id);
  if(p.id!=='home')assert(c.remote(p.x,p.z),p.id+' silently became a local arrival')
 }
 assert(level.river(42,11)&&!level.river(42,0),'wrong neighbourhood stream');
 assert(level.river(4260-c.homeX,7710-c.homeZ),'lake absent from world movement');
 assert(!level.river(42+256,11),'unexpected repeated river in the city');
 const w=c.wardAt(0,0),x=w.dest.x;
 const route=[[x,w.n-5],[x,-139],[0,-139],[0,139],[x,139],[x,w.v+5]];
 for(let i=1;i<route.length;i++){
  const [a,b]=route[i-1],[u,v]=route[i],n=Math.ceil(Math.hypot(u-a,v-b)*3);
  for(let j=0;j<=n;j++){
   const f=n?j/n:1,x=a+(u-a)*f,z=b+(v-b)*f;
   assert(!level.collides(x,z,0)&&!level.river(x,z),'disconnected origin at '+[x,z])
  }
 }
 assert.equal(JSON.stringify(state),before,'walking queries changed the simulation');
 return {folks:level.folks.length,targets:c.targets.length}
});
console.log(JSON.stringify(results));
if(failures.length){for(const reason of failures)console.error('FAIL:',reason);process.exitCode=1}
else console.log('PASS: Chang’an atlas, ward geometry, dry arrivals, passage and access, deterministic near-field and household identities.');
