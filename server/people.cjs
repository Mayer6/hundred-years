'use strict';
const {readFileSync}=require('node:fs'),{gunzipSync}=require('node:zlib'),{join}=require('node:path');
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
 catalog={...d,byId};
 return catalog;
}
function metadata(){const d=data();return {source:d.source,sourceSha256:d.sourceSha256,license:d.license,sourceRows:d.sourceRows,total:d.byId.size,checkedWikidataHuman:[...d.byId.values()].filter(x=>x.wikidata).length,reviewableActivity:[...d.byId.values()].filter(x=>x.wikidata?.activity.length).length,meaning:'资料名录，生卒与职业可能有误或为估计；出生地和死亡地不是活动或影响范围。不自动计入已确认活动人物。'}}
function search({year,occupation,q='',offset=0,limit=50}={}){
 if(year!==undefined&&(!Number.isInteger(year)||!year||year< -3500||year>1500))throw Object.assign(Error('历史年份范围无效'),{status:400});
 if(!Number.isInteger(limit)||limit<1||limit>200||!Number.isInteger(offset)||offset<0||typeof q!=='string'||q.length>100||occupation!==undefined&&(typeof occupation!=='string'||occupation.length>100))throw Object.assign(Error('人物查询参数无效'),{status:400});
 const needle=q.trim().toLowerCase();const hits=[];
 for(const p of data().byId.values()){
  if(year!==undefined&&!(ordinal(p.birthYear)<=ordinal(year)&&ordinal(year)<=ordinal(p.deathYear)))continue;
  if(occupation&&p.occupation!==occupation)continue;
  if(needle&&![p.name,p.qid,p.wikidata?.labels?.zh,p.wikidata?.labels?.en,p.birthPlace?.[0],p.deathPlace?.[0]].some(x=>x?.toLowerCase().includes(needle)))continue;
  hits.push(p);
 }
 return {total:hits.length,offset,limit,records:hits.slice(offset,offset+limit),metadata:metadata()}
}
function countAt(year){if(!Number.isInteger(year)||!year||year< -3500||year>1500)return null;let n=0;for(const p of data().byId.values())if(ordinal(p.birthYear)<=ordinal(year)&&ordinal(year)<=ordinal(p.deathYear))n++;return n}
function person(qid){return data().byId.get(qid)||null}
module.exports={metadata,search,person,countAt}
