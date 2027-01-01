'use strict';
// EDH names are inscriptions' attestations, not a census of living people.
// The separate corpus is read-only, attribution-sharealike, and never
// inserted into the persistent population ledger or named scope registry.
const fs=require('node:fs'),path=require('node:path'),{gunzipSync}=require('node:zlib'),{createHash}=require('node:crypto');
const root=path.join(__dirname,'data/edh'),manifest=require('./data/edh/manifest.json'),cache=new Map();
if(manifest.schema!=='hy-edh-name-attestations/1'||manifest.license!=='CC-BY-SA-4.0')throw Error('Invalid EDH evidence manifest');
const note='这些是铭文中的具名记录，同人可出现多次；铭文制作日期和发现地不等于人物当时活着、个人出身/迁移或实际影响人口。';
const assert=(c,msg)=>{if(!c)throw Object.assign(Error(msg),{status:400})};
const validYear=y=>Number.isInteger(y)&&y!==0&&y>=-3500&&y<=1500;
const norm=s=>s.normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase();
function getShard(info){
 if(cache.has(info.file)){const a=cache.get(info.file);cache.delete(info.file);cache.set(info.file,a);return a}
 assert(/^edh-\d{2}\.json\.gz$/.test(info.file),'非法数据分片');
 const bytes=fs.readFileSync(path.join(root,info.file));if(createHash('sha256').update(bytes).digest('hex')!==info.sha256)throw Error('EDH shard hash mismatch');
 const data=JSON.parse(gunzipSync(bytes));if(data.length!==info.inscriptions||data.reduce((a,i)=>a+i[2].length,0)!==info.attestations)throw Error('EDH shard count mismatch');
 cache.set(info.file,data);if(cache.size>3)cache.delete(cache.keys().next().value);return data
}
function object(hd,m){const n=Number(hd.slice(2)),file='inscriptions/'+(Math.floor(n/10000)+1)+'/'+(Math.floor(n%10000/1000)+1)+'/'+hd+'.xml';return {inscriptionId:hd,source:'https://edh-www.adw.uni-heidelberg.de/edh/inschrift/'+hd,sourceFile:m?manifest.sourceMetadata.url+'/blob/'+manifest.sourceMetadata.revision+'/'+file:null,metadataMatched:!!m,objectSourceLicense:m?m[6]:null,
 date:m?{from:m[0],to:m[1],label:m[2],meaning:'铭文编目日期区间，非人物生卒或活动窗'}:null,
 objectOrigin:m?m[3].map(([name,type,reference])=>({name,type,reference})):[],findspot:m?m[4].map(([name,type,reference])=>({name,type,reference})):[],inscriptionTypes:m?m[5]:[]}}
function person(hd,p){const [n,names,gender,status,wikidata,romanIds,identifiers]=p;return {attestationId:hd+'/'+n,inscriptionId:hd,sourcePerson:'https://edh-www.adw.uni-heidelberg.de/edh/person/'+hd+'/'+n,
 names:names.map(([name,language])=>({name,language})),gender,status,links:{wikidata,romans1by1:romanIds,identifiers},confidence:'inscription-index-attestation',populationAdmission:false}}
function metadata(){return {...manifest,meaning:note}}
function inscription(hd){assert(/^HD\d{6}$/.test(hd),'铭文编号无效');const n=Math.floor((Number(hd.slice(2))-1)/5000),info=manifest.shards.find(s=>s.file==='edh-'+String(n).padStart(2,'0')+'.json.gz');if(!info)return null;const found=getShard(info).find(x=>x[0]===hd);return found?{...object(hd,found[1]),people:found[2].map(p=>person(hd,p)),meaning:note}:null}
function search({year,q='',country='',status='',offset=0,limit=50}={}){
 assert(year===undefined||validYear(year),'历史年份无效');assert(typeof q==='string'&&q.length<=100&&typeof country==='string'&&country.length<=80&&typeof status==='string'&&status.length<=60,'检索条件无效');
 assert(Number.isSafeInteger(offset)&&offset>=0&&offset<=manifest.stats.nameAttestations&&Number.isSafeInteger(limit)&&limit>=1&&limit<=200,'分页参数无效');let count=0;const records=[],needle=norm(q.trim()),c=norm(country.trim()),s=norm(status.trim());
 for(const info of manifest.shards)for(const [hd,m,people] of getShard(info)){
   // Date filter only searches the object's known catalogue window, not a
   // person's estimated life. Incomplete dates do not match any year.
   if(year!==undefined&&(!m||m[0]===null||m[1]===null||m[0]>year||m[1]<year))continue;
   if(c&&(!m||!m[4].some(x=>x[1]==='modernCountry'&&norm(x[0])===c)))continue;
   for(const p of people){
     if(s&&!p[3].some(x=>norm(x)===s))continue;
     if(needle&&!p[1].some(x=>norm(x[0]).includes(needle))&&!norm(hd+'/'+p[0]).includes(needle)&&!p[4].some(x=>norm(x)===needle))continue;
     if(count>=offset&&records.length<limit)records.push({...person(hd,p),object:object(hd,m)});
     count++;
   }
 }
 return {total:count,offset,limit,records,meaning:note,license:manifest.license}
}
function* records(){for(const info of manifest.shards)for(const [hd,m,people] of getShard(info))yield {...object(hd,m),people:people.map(p=>person(hd,p))}}
module.exports={metadata,inscription,search,records};
