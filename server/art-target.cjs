'use strict';
// A read-only render target, generated from the authoritative geometry and
// current resident; never taken from a claimed artist model or camera.
const {createHash}=require('node:crypto');
const hash=o=>createHash('sha256').update(JSON.stringify(o)).digest('hex');
function target(r,scene,personId){
 const a=scene.actors.find(x=>x.id===personId);
 if(!a||a.age<18)throw Object.assign(Error('仅可导出当前视线中成年街坊的数字建模参数'),{status:409});
 const g=scene.terrain;
 const core={schema:1,era:r.s.config.era,layoutHash:g.hash,metersPerUnit:1,scene:{bound:g.bound,anchors:g.sites.map((p,i)=>({id:'hy-site-'+i,name:p.name,type:p.type,x:p.x,z:p.z}))},
  actor:{personId:a.id,age:a.age,job:a.job,heightCm:a.appearance.heightCm,genomeHash:hash(a.genome),appearanceHash:hash(a.appearance),appearance:a.appearance,genome:a.genome}};
 return {...core,targetHash:hash(core)};
}
module.exports={target,hash};
