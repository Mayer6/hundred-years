'use strict';
const fs=require('node:fs'),path=require('node:path'),{createHash}=require('node:crypto');
const rules=require('../server/model.cjs'),G=require('../server/global.cjs'),{patterns,story}=require('./story-patterns.cjs');
const {Sim,Chronicle,ChronicleLives,config}=rules;
function build(){
 const all={train:[],validation:[],test:[],fiction:[],evidence:[]},eras=Object.keys(rules.starts);
 // Group all variants of a motif into one split, and use disjoint seeds.
 // This reduces leakage compared to a random row split.
 for(let i=0;i<patterns.length;i++){
  const p=patterns[i],split=i<16?'train':i<20?'validation':'test';
  const seedBase={train:10000,validation:20000,test:30000}[split];
  for(let e=0;e<eras.length;e++)for(let j=0;j<5;j++){
   const seed=seedBase+e*100+i*5+j,s=Sim.create(config({era:eras[e],seed,role:['merchant','artisan','poor','official','ruler'][j]}));
   Sim.act(s,'observe','');if(j%2)Sim.act(s,'work','');Sim.advance(s,j*30+(i%4)*15);
   const row=story(s,rules,p,e);
   row.split=split;row.group=p.id;row.input.dimension='historical-context-with-fictional-event';row.input.population=G.base(row.input.year);row.input.historicalRegistryVersion=s.config.historicalRegistryVersion;row.input.documentedScopeIds=G.atYear(ChronicleLives,row.input.year,s.config.historicalRegistryVersion).map(x=>x.id);
   all[split].push(row)
  }
 }
 const authored=[require('../worlds/fiction-example.json'),require('../worlds/myth-example.json')];
 for(const [i,pack] of authored.entries())for(let j=0;j<12;j++){
  const p=patterns.find(x=>x.id===pack.storyPatterns[j%pack.storyPatterns.length]),s=Sim.create(config({pack,seed:40000+100*i+j,role:'artisan'}));Sim.act(s,'observe','');Sim.advance(s,(j%6)*30);
  const row=story(s,rules,p,0);row.split='fiction';row.group=p.id;row.input.dimension=pack.dimension;row.input.worldPack=pack.id;row.input.population={total:pack.population.total,source:'作者设定，不是地球史实'};row.input.documentedScopeIds=[];
  all.fiction.push(row)
 }
 for(const a of G.anchors)all.evidence.push({type:'population-comparison',rights:'public factual estimates; attributed',year:a[0],estimate:G.censusComparison(a[0]),use:'independent historical comparison, not HYDE uncertainty'});
 for(const a of G.hyde.rows)all.evidence.push({type:'population-baseline',rights:'HYDE 3.2 CC0; geographic aggregation with attribution',year:a.year,estimate:G.base(a.year),use:'historical baseline, not exact census'});
 for(const f of G.registry(ChronicleLives))all.evidence.push({type:'historical-person',rights:'factual records and original summaries; attributed',record:f,use:'historical scope; do not infer precise affected population'});
 for(const c of require('../server/tang-evidence.cjs').list())all.evidence.push({type:'dated-source-claim',rights:'original factual abstract with source attribution; no modern text or pictures copied',record:c,use:'evidence-type benchmark, not automatic population admission'});
 return all;
}
function exportTo(out){
 fs.mkdirSync(out,{recursive:true});const data=build(),manifest={version:2,historicalRegistryVersion:G.registryVersion,created:'deterministic',splits:{},licensePolicy:'Original patterns and fact summaries. No copied modern novel or screenplay text.'};
 for(const [name,rows] of Object.entries(data)){
  const text=rows.map(row=>JSON.stringify(row)).join('\n')+'\n';fs.writeFileSync(path.join(out,name+'.jsonl'),text);
  manifest.splits[name]={rows:rows.length,sha256:createHash('sha256').update(text).digest('hex')};
 }
 fs.writeFileSync(path.join(out,'manifest.json'),JSON.stringify(manifest,null,2)+'\n');return manifest
}
if(require.main===module){if(!process.argv[2]){console.error('Usage: node training/export.cjs /path/to/new-data-folder');process.exit(2)}console.log(JSON.stringify(exportTo(path.resolve(process.argv[2])),null,2))}
module.exports={build,exportTo};
