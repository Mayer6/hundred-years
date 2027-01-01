'use strict';
const {readFileSync}=require('node:fs'),{gunzipSync}=require('node:zlib'),{join}=require('node:path'),{createHash}=require('node:crypto');
let catalog,scopes;
function evidence(){
 if(scopes)return scopes;
 const d=JSON.parse(readFileSync(join(__dirname,'data/historical-activity-evidence.json'),'utf8'));
 if(d.schema!=='hy-person-activity-evidence/1'||d.license!=='CC0-1.0')throw Error('Unexpected evidence schema/license');
 scopes=new Map(d.records.map(r=>[r.qid,r]));return scopes;
}
const ordinal=y=>y<0?y:y-1;
function data(){
 if(catalog)return catalog;
 const d=JSON.parse(gunzipSync(readFileSync(join(__dirname,'data/historical-candidates.json.gz'))));
 if(d.schema!=='hy-historical-candidates/1'||d.license!=='CC-BY-SA-4.0')throw Error('Unexpected catalog schema/license');
 const byId=new Map();
 for(const row of d.records){
  const [qid,name,birthYear,deathYear,occupation,birthPlace,deathPlace]=row;
  if(byId.has(qid)||!/^Q[1-9][0-9]*$/.test(qid)||!name||!Number.isInteger(birthYear)||!Number.isInteger(deathYear)||!birthYear||!deathYear||birthYear>deathYear)throw Error('Invalid historical person record');
  byId.set(qid,{qid,name,birthYear,deathYear,occupation,birthPlace,deathPlace,source:'Pantheon 2025',confidence:'catalog-candidate',influenceStatus:'not-established',sourceUrl:'https://www.wikidata.org/wiki/'+qid,...(evidence().has(qid)?{wikidata:evidence().get(qid)}:{})});
 }
 const wdDir=join(__dirname,'data/wikidata'),wd=JSON.parse(readFileSync(join(wdDir,'manifest.json'),'utf8'));
 if(wd.schema!=='hy-wikidata-candidate-shards/1'||wd.license!=='CC0-1.0')throw Error('Unexpected Wikidata catalog schema/license');
 let wdCount=0,overlap=0,conflicts=0;const wdSeen=new Set();
 for(const shard of wd.shards){
  if(!/^people-\d{2}\.json\.gz$/.test(shard.file))throw Error('Invalid candidate shard');
  const compressed=readFileSync(join(wdDir,shard.file));
  if(createHash('sha256').update(compressed).digest('hex')!==shard.sha256)throw Error('Candidate shard checksum mismatch');
  const rows=JSON.parse(gunzipSync(compressed));if(rows.length!==shard.rows)throw Error('Candidate shard count mismatch');
  for(const [qid,birthYear,deathYear,name,labelLang,zhLabel,occupationQids] of rows){
   if(wdSeen.has(qid)||!/^Q[1-9][0-9]*$/.test(qid)||!name||!Number.isInteger(birthYear)||!Number.isInteger(deathYear)||!birthYear||!deathYear||birthYear>deathYear||!Array.isArray(occupationQids)||occupationQids.some(q=>!Object.hasOwn(wd.occupationLabels,q)))throw Error('Invalid Wikidata candidate');
   wdSeen.add(qid);wdCount++;const occupations=occupationQids.map(q=>({qid:q,label:wd.occupationLabels[q]})),candidate={birthYear,deathYear,name,labelLang,zhLabel,occupations,source:'Wikidata CC0 via QLever',datePrecision:'year-candidate'};
   const old=byId.get(qid);
   if(old){overlap++;old.wikidataCandidate=candidate;old.dateConflict=old.birthYear!==birthYear||old.deathYear!==deathYear;conflicts+=+old.dateConflict}
   else byId.set(qid,{qid,name,birthYear,deathYear,occupation:occupations[0]?.label??'未知',birthPlace:null,deathPlace:null,source:candidate.source,confidence:'catalog-candidate',influenceStatus:'not-established',sourceUrl:'https://www.wikidata.org/wiki/'+qid,wikidataCandidate:candidate});
  }
 }
 if(wdCount!==wd.rows)throw Error('Wikidata catalog count mismatch');
 for(const p of [...require('./attestations.cjs'),...require('./verified-scopes.cjs'),...require('./extended-scopes.cjs')])if(p.qid&&byId.has(p.qid))byId.get(p.qid).documentedScopeId=p.id;
 const sorted=[...byId.values()].sort((a,b)=>a.birthYear-b.birthYear||Number(a.qid.slice(1))-Number(b.qid.slice(1)));
 const deltas=new Map(),counts=new Map();
 for(const p of sorted){const from=ordinal(p.birthYear),to=ordinal(p.deathYear)+1;deltas.set(from,(deltas.get(from)||0)+1);deltas.set(to,(deltas.get(to)||0)-1)}
 let n=0;for(let year=-3500;year<=1500;year++){n+=deltas.get(year)||0;counts.set(year,n)}
 const meta={source:d.source,sourceSha256:d.sourceSha256,license:d.license,sourceRows:d.sourceRows,total:byId.size,pantheonCandidates:d.records.length,wikidataCandidates:wdCount,wikidataRawRows:wd.stats.rawRows,wikidataChineseLabels:wd.stats.zh,wikidataWithOccupation:wd.stats.withOccupation,wikidataOccupationTypes:Object.keys(wd.occupationLabels).length,overlap,dateConflicts:conflicts,sources:[{name:'Pantheon 2025',license:'CC-BY-SA-4.0',rows:d.records.length},{name:wd.source,license:wd.license,rows:wdCount,rawRows:wd.stats.rawRows,sourceFiles:wd.sourceFiles}],checkedWikidataHuman:sorted.filter(x=>x.wikidata).length,reviewableActivity:sorted.filter(x=>x.wikidata?.activity.length).length,meaning:'资料名录，生卒与职业可能有误或为估计；出生地和死亡地不是活动或影响范围。重叠 QID 只保留一个候选，日期冲突单列，不自动计入已确认活动人物。'};
 catalog={byId,sorted,counts,meta};
 return catalog;
}
function metadata(){return data().meta}
function search({year,occupation,q='',offset=0,limit=50}={}){
 if(year!==undefined&&(!Number.isInteger(year)||!year||year< -3500||year>1500))throw Object.assign(Error('历史年份范围无效'),{status:400});
 if(!Number.isInteger(limit)||limit<1||limit>200||!Number.isInteger(offset)||offset<0||typeof q!=='string'||q.length>100||occupation!==undefined&&(typeof occupation!=='string'||occupation.length>100))throw Object.assign(Error('人物查询参数无效'),{status:400});
 const needle=q.trim().toLowerCase(),hits=[];let total=0;
 for(const p of data().sorted){
  if(year!==undefined&&!(ordinal(p.birthYear)<=ordinal(year)&&ordinal(year)<=ordinal(p.deathYear)))continue;
  if(occupation&&p.occupation!==occupation&&!p.wikidataCandidate?.occupations.some(o=>o.qid===occupation||o.label===occupation))continue;
  if(needle&&![p.name,p.qid,p.wikidata?.labels?.zh,p.wikidata?.labels?.en,p.wikidataCandidate?.name,p.wikidataCandidate?.zhLabel,p.birthPlace?.[0],p.deathPlace?.[0]].some(x=>x?.toLowerCase().includes(needle)))continue;
  if(total>=offset&&hits.length<limit)hits.push(p);total++;
 }
 return {total,offset,limit,records:hits,metadata:metadata()}
}
function countAt(year){if(!Number.isInteger(year)||!year||year< -3500||year>1500)return null;return data().counts.get(ordinal(year))??0}
function person(qid){return data().byId.get(qid)||null}
module.exports={metadata,search,person,countAt}
