'use strict';
// Date/place/context evidence for the world knowledge path, never state
// transitions or demographic targets. Inscription groups and explicit
// source identity links stay together across training/validation/test.
const fs=require('node:fs'),path=require('node:path'),{createHash}=require('node:crypto'),EDH=require('../server/epigraphy.cjs');
const hash=s=>createHash('sha256').update(s).digest('hex');
function keys(p){return [...p.links.wikidata.map(x=>'wd:'+x),...p.links.romans1by1.map(x=>'r1b1:'+x),...p.links.identifiers.map(x=>'bib:'+x.trim().replace(/\s+/g,' '))]}
function splitPlan(){
 const parent=new Map(),links=new Map();
 function find(x){let p=parent.get(x);if(p===undefined){parent.set(x,x);return x}if(x===p)return x;const y=find(p);parent.set(x,y);return y}
 function unite(a,b){a=find(a);b=find(b);if(a===b)return;if(a<b)parent.set(b,a);else parent.set(a,b)}
 let inscriptions=0,attestations=0;
 for(const obj of EDH.records()){
  const hd=obj.inscriptionId;find(hd);inscriptions++;attestations+=obj.people.length;
  for(const p of obj.people)for(const key of keys(p)){const prior=links.get(key);if(prior)unite(hd,prior);else links.set(key,hd)}
 }
 function split(id){const root=find(id),bucket=parseInt(hash('edh:'+root).slice(0,8),16)%100;return {group:root,split:bucket<80?'train':bucket<90?'validation':'test'}}
 return {split,inscriptions,attestations,groups:new Set([...parent.keys()].map(find)).size,explicitLinkKeys:links.size}
}
function exportTo(dir){
 fs.mkdirSync(dir,{recursive:true});const plan=splitPlan(),out=Object.fromEntries(['train','validation','test'].map(s=>[s,{fd:fs.openSync(path.join(dir,s+'.jsonl'),'wx'),hash:createHash('sha256'),objects:0,attestations:0}]));
 try{for(const obj of EDH.records()){
  const {group,split}=plan.split(obj.inscriptionId),o=out[split],line=JSON.stringify({schema:'hy-historical-object-evidence/1',type:'documentary-attestation',license:'CC-BY-SA-4.0',group,split,record:obj,limits:{noLivingStatusInference:true,noPlaceOfBirthInference:true,noPopulationAdmission:true,noCausalImpactCount:true}})+'\n';
  fs.writeSync(o.fd,line);o.hash.update(line);o.objects++;o.attestations+=obj.people.length;
 }}finally{for(const o of Object.values(out))fs.closeSync(o.fd)}
 const manifest={schema:'hy-edh-evidence-corpus/1',license:'CC-BY-SA-4.0',source:EDH.metadata().source,sourceMetadata:EDH.metadata().sourceMetadata,sourcePeople:EDH.metadata().sourcePeople,groups:plan.groups,explicitLinkKeys:plan.explicitLinkKeys,inscriptions:plan.inscriptions,attestations:plan.attestations,splits:Object.fromEntries(Object.entries(out).map(([k,v])=>[k,{objects:v.objects,attestations:v.attestations,sha256:v.hash.digest('hex')}]))};
 fs.writeFileSync(path.join(dir,'manifest.json'),JSON.stringify(manifest,null,2)+'\n',{flag:'wx'});return manifest
}
if(require.main===module){if(!process.argv[2])throw Error('Usage: node training/export-edh.cjs NEW_OUTPUT_DIR');console.log(JSON.stringify(exportTo(path.resolve(process.argv[2])),null,2))}
module.exports={splitPlan,exportTo,keys}
