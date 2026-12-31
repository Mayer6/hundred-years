'use strict';
// Focused check of the illustrated guard and its head/torso binding.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.dirname(__dirname);
const read=name=>fs.readFileSync(path.join(root,'src',name+'.js'),'utf8');
const files=['core/math','graphics/geometry','characters/traits','characters/coiffure','characters/armour','characters/crowd','characters/humans',
 'characters/portrait','characters/facial-rig','characters/carry-props'];
const api=Function(files.map(read).join('\n')+'\nreturn {Geometry,buildHuman,makeFaceBind,bakeFaceLayer,portraitTraits,humanPose,residentPropPose,residentPropTransform}')();
const {Geometry,buildHuman,makeFaceBind,bakeFaceLayer,portraitTraits,humanPose,residentPropPose,residentPropTransform}=api;
const options={style:'anime',age:49,era:'tang'};
let peakMid=0,peakNear=0,eyes=Infinity,minPole=10,minLamp=10,frames=0,crest=0;
const point=(mat,b,x,y,z)=>[0,1,2].map(i=>{
 const a=b*16+i;
 return mat[a]*x*mat[241]+mat[a+4]*y+mat[a+8]*z+mat[a+12]/mat[240]
});
const distance=(a,b)=>Math.hypot(...a.map((x,i)=>x-b[i]));
function audit(shape,vertices,types,bones,ids,level){
 let metal=0,red=0,plume=0,skirt=0,cap=0,ornament=0,armour=0,hinge=0;
 const tooth=[0,0],helms=[],shoulders=[];
 const face=shape.chin,sc=shape.tall,wide=sc*shape.breadth;
 assert([22000,8000,105000][level]>vertices.length/27,'triangle budget');
 assert.equal(vertices.length,types.length*9);
 for(let k=0;k<types.length;k++){
  const m=types[k],j=9*k,x=vertices[j]/wide,Y=vertices[j+1]/sc,z=vertices[j+2]/sc;
  const y=(Y-face)/shape.faceLength,r=vertices[j+6],b=vertices[j+8];
  if(m===0&&y>.28&&z<.013&&Math.abs(x)<.18&&r>b*1.26){
   plume++;crest=Math.max(crest,y);
   if(bones)assert.equal(bones[k],2,'crest assigned to wrong bone');
   if(ids)assert.equal(ids[k],0,'crest in morph atlas');
  }
  if(m!==5)continue;
  const normal=Math.hypot(vertices[j+3],vertices[j+4],vertices[j+5]);
  assert(Math.abs(normal-1)<1e-5,'invalid armour normal');
  if(y>0&&Math.abs(x)<.134&&z<.175){
   if(bones)assert.equal(bones[k],2,'helmet mesh detached');
   if(ids)assert.equal(ids[k],0,'helmet in morph atlas');
   metal++;if(r>b*1.26)red++;
   if(y>.145&&Math.abs(x)<.042&&z>.097)ornament++;
   if(y>.062&&y<.15&&Math.abs(x)>.088)tooth[+(x>0)]++;
   if(y>.119&&y<.135&&Math.abs(x)>.104&&z<.025&&z>-.008)hinge++;
   if(y>.181&&r<b)cap++;
   const dx=Math.max(0,Math.abs(Math.abs(x)-shape.eyeX)-shape.eyeW);
   const dy=Math.max(0,Math.abs(y-shape.eyeY)-shape.eyeH*1.1);
   // A rear nape plate can overlap the eyes in XY. Only the forward
   // surfaces can obstruct the actual eye aperture.
   eyes=Math.min(eyes,Math.hypot(dx,dy,Math.max(0,.055-z)));
   if(k%47===0)helms.push([x,Y,z]);
  }
  if((!bones||bones[k]===1)&&Y>.982&&Y<1.364&&Math.abs(x)<.354){
   if(Math.abs(x)>.204&&Y>1.18){armour++;if(k%83===0)shoulders.push([x,Y,z])}
   if(z>.117&&Math.abs(x)<.16&&Y<1.251)skirt++;
  }
 }
 assert(crest>.303&&crest<.36&&plume>300,'missing plume');
 assert(metal>1100&&cap>110&&red>100&&ornament>48&&hinge>0);
 assert(tooth.every(x=>x>90)&&armour>220&&skirt>160,'incomplete armour');
 assert(eyes>.011,'blindfolded by helmet');
 return {helms,shoulders};
}
function motion(seed,samples){
 const m=new Float32Array(256),wearer={x:0,z:0,rot:0};
 for(const action of ['walk','run','wave','guard','bow','rest','idle','work','point','cower']){
  for(let k=0;k<12;k++){
   const phase=k*Math.PI/6,t=k*.137;
   humanPose('guard',seed,action,t,phase,.59*Math.sin(phase),1,m,options);
   const grip=point(m,6,.333,.953,.184);
   assert(distance(grip,point(m,14,.333,.953,.184))<1e-5,'spear grip displaced');
   const a=point(m,14,.333,.009,.146),z=point(m,14,.333,1.734,.213);
   const shaft=z.map((c,i)=>c-a[i]),len=shaft.reduce((s,x)=>s+x*x,0);
   for(const p of samples.helms){
    const helmet=point(m,2,...p);
    const t=Math.min(1,Math.max(0,shaft.reduce((s,x,i)=>s+x*(helmet[i]-a[i]),0)/len));
    minPole=Math.min(minPole,distance(helmet,shaft.map((x,i)=>a[i]+t*x)));
   }
   if(action==='walk'||action==='guard'||action==='idle'){
    residentPropPose(m,'lantern','guard',t,phase);
    const lamp=residentPropTransform(wearer,m,'lantern','guard');
    for(const p of samples.shoulders){
     minLamp=Math.min(minLamp,distance(point(m,1,...p),[lamp.x/m[240],lamp.y/m[240],lamp.z/m[240]]));
    }
   }
   frames++;
  }
 }
}
for(const seed of [11,68,814,2701]){
 const shape=portraitTraits('guard',seed,options.era,options.age,'anime');
 for(const lod of [0,1]){
  const g=new Geometry(seed);
  buildHuman(g,'guard','tang',seed,null,{...options,lod});
  const mesh=audit(shape,g.data,g.types,g.bones,null,lod);
  assert(g.data.every(Number.isFinite));assert.equal(g.material,0);assert.equal(g.bone,0);assert.equal(g.uvFace,null);
  assert(g.uvs.every(x=>x===-2||x>=0&&x<=1));
  if(lod)peakMid=Math.max(peakMid,g.data.length/27);else{
   peakNear=Math.max(peakNear,g.data.length/27);motion(seed,mesh);
  }
 }
}
const {mesh,bind}=makeFaceBind('guard','tang',11,49,'anime');
const sample=audit(portraitTraits('guard',11,'tang',49,'anime'),mesh.vertices,mesh.materials,null,mesh.ids,2);
assert(mesh.toolSpan&&mesh.toolSpan[1]>mesh.toolSpan[0]);
assert(mesh.toolSpan[1]<mesh.materials.length&&mesh.toolSpan[0]>0);
assert(mesh.ids.length===mesh.materials.length&&mesh.uvs.length===mesh.ids.length*2);
for(const index of [0,1]){const layer=bakeFaceLayer(bind,index);assert(layer.every(Number.isFinite))}
assert(minPole>.046,'helmet reached by spear '+minPole);
assert(minLamp>.118,'lamp entered shoulder plates '+minLamp);
console.log('PASS: illustrated helmets, paired guards, cuirass, tool spans, dialogue and blink deltas.');
console.log({peakNear,peakMid,portrait:mesh.vertices.length/27,frames,
 eyeSpaceMM:Math.round(eyes*1000),minPoleMM:Math.round(minPole*1000),minLampMM:Math.round(minLamp*1000)});
