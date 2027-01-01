'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'../src/core');
const code=['math','history','counsel','court','chronicle','simulation','population','society'].map(n=>fs.readFileSync(path.join(root,n+'.js'),'utf8')).join('\n');
const {EraWorld:E,Chronicle:C,Sim,ChronicleLives}=Function(code+';return {EraWorld,Chronicle,Sim,ChronicleLives}')();
const starts={shang:-1050,qin:-220,han:184,tang:618,song:1120,ming:1368};
const c={era:'tang',year:618,seed:456,worldVersion:1,contextVersion:1,role:'merchant',environment:'都城',lat:34.26,lon:108.94};
let covered=0;
for(const [era,year] of Object.entries(starts)){
 for(let d=0;d<=36000;d+=360){
  const ctx=E.describe({...c,era,year},d);
  assert.equal(ctx.year,C.yearAt({year},d));
  assert(ctx.phase&&ctx.material&&ctx.geography,JSON.stringify({era,year:ctx.year}));
  assert(Object.values(E.source).includes(ctx.phase.source));covered++;
 }
 const phase=E.phases[era];
 for(let i=1;i<phase.length;i++)assert.equal(phase[i-1][1]+1,phase[i][0]);
}
assert.equal(E.describe({...c,year:690}).phase.polity,'武周');
assert.match(E.describe({...c,year:690}).phase.transition,/唐.*武周/);
assert.equal(E.describe({...c,year:705}).phase.polity,'唐');
assert.match(E.describe({...c,era:'qin',year:-202}).phase.polity,/汉/);
assert.match(E.describe({...c,era:'han',year:220}).phase.name,/三国/);
assert.match(E.describe({...c,era:'song',year:1141}).phase.society,/金|宋/);
assert.equal(E.describe({...c,era:'tang',year:1500}).phase,null);
assert.equal(E.describe({...c,era:'myth'}).phase,null);
assert.equal(E.yearAt({year:-1},360),1);
assert.equal(E.region({...c,lat:51,lon:127}),'northeast');
assert.equal(E.region({...c,lat:23,lon:113}),'lingnan');
assert.equal(E.region({...c,lat:29.6,lon:91}),'plateau');
assert.equal(E.region({...c,lat:40,lon:100}),'northwest');
assert.equal(E.region({...c,lat:30,lon:121}),'yangtze');
assert.equal(E.region({...c,lat:30,lon:104}),'southwest');
assert.equal(E.region({...c,lat:39.9,lon:116.4}),'north');
assert.equal(E.region({...c,lat:51,lon:0}),'unknown');
assert.equal(E.describe({...c,lat:23,lon:113}).geography,null);
assert.equal(E.describe({...c,lat:23,lon:113}).material,null);
const winter=15,summer=195, north={...c,lat:48,lon:126},south={...c,lat:23,lon:113};
assert(C.weather(south,winter,12).temperature>C.weather(north,winter,12).temperature+20);
assert(C.weather(south,summer,12).chance>C.weather(north,summer,12).chance);
assert.deepEqual(C.weather(c,summer,12),C.weather(c,summer,12));
const legacy={...c,contextVersion:undefined};
assert.deepEqual(C.weather({...legacy,lat:23,lon:113},15,12),C.weather({...legacy,lat:48,lon:126},15,12));
assert.equal(C.weather(c,summer,12).temperature,C.weather(legacy,summer,12).temperature);
const drought=C.catalog(c).find(x=>x.id==='tang-628-drought');
assert(drought&&C.weather(c,drought.day,12).history===drought.id);
const s=Sim.create(c);assert.equal(s.config.contextVersion,1);
assert.equal(C.profile(s,'李治'),null,'future historical figure must not appear as known');
console.log('PASS',covered,'era-year checkpoints; distinct climate zones and legacy weather; historical override, no year zero, no future cast.');
