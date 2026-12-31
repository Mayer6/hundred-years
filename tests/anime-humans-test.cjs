'use strict';
// Software-only verification of the two bind levels and the shared palette.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..');
const read=id=>fs.readFileSync(path.join(root,'src',id+'.js'),'utf8');
const deps=['core/math','graphics/geometry','characters/crowd','characters/traits','characters/coiffure','characters/armour','characters/carry-props'].map(read).join('\n');
const load=module=>Function(deps+'\n'+module+'\nreturn {Geometry,buildHuman,humanPose,humanMotionGLSL,humanFaceFit,portraitTraits,residentPropPose,residentPropAllowed,residentPropTransform}')();
const {Geometry,buildHuman,humanPose,humanMotionGLSL,humanFaceFit,portraitTraits,residentPropPose,residentPropAllowed,residentPropTransform}=load(read('characters/humans'));
const close=(a,b,msg,eps=.000002)=>assert(Math.abs(a-b)<eps,msg+' '+a+' / '+b);
const xyz=(m,b,x,y,z)=>[0,1,2].map(k=>m[16*b+k]*m[241]*x+m[16*b+4+k]*y+
  m[16*b+8+k]*z+m[16*b+12+k]/m[240]);
const same=(p,q,msg)=>p.forEach((x,k)=>close(x,q[k],msg));
const build=(job,seed,opt,builder=buildHuman)=>{
 const g=new Geometry(123);builder(g,job,'tang',seed,null,opt);return g
};
let frames=0,meshes=0,maxNear=0,maxMid=0,inkVertices=0,irisVertices=0,maxEyeError=0;
const roles=['weaver','merchant','guard','child','monk','scholar','healer','sailor','farmer'];
const counts=new Set();
for(const [i,job] of roles.entries()){
 const seed=9831+i*971,age=job==='child'?10:i%2?58:28,child=job==='child';
 const opt={style:'anime',age,era:'tang'};
 const traits=portraitTraits(job,seed,'tang',age,'anime');
 const old=portraitTraits(job,seed,'tang',age);
 assert.equal(traits.age,age);assert.equal(traits.female,old.female);
 close(traits.eyeX,old.eyeX,'eye centre changed');
 close(traits.eyeW/old.eyeW,child?1.23:traits.female?1.19:1.12,'eye span');
 close(traits.eyeH/old.eyeH,child?1.45:traits.female?1.43:1.28,'lid height');
 assert(traits.mouthW<old.mouthW&&traits.nose<old.nose&&traits.chinWidth<old.chinWidth);
 const fit=humanFaceFit(job,seed,traits,true);
 const diameter=2*(child?.0097:traits.female?.009:.0079)*(1-.064*traits.maturity);
 for(const lod of [0,1]){
  const g=build(job,seed,{...opt,lod}),triangles=g.data.length/27;
  const n=triangles*3;
  assert(n===g.types.length&&n===g.bones.length&&n*2===g.uvs.length);
  assert(g.data.every(Number.isFinite)&&g.uvs.every(Number.isFinite));
  assert(g.types.every(x=>x>=0&&x<=7)&&g.bones.every(x=>x>=1&&x<=14));
  assert.equal(g.uvFace,null);assert.equal(g.material,0);assert.equal(g.bone,0);
  assert(triangles<(lod?8000:22000),'bind mesh over budget '+job);
  if(lod)maxMid=Math.max(maxMid,triangles);else maxNear=Math.max(maxNear,triangles);
  meshes++;counts.add(triangles);
  let lashes=0,brows=0,iris=0,enamel=0;
  const drops=[0,0],ears=[0,0],fringe=new Set(),ribbons=[0,0],rearHair=[0,0];
  const irisWidth=[0,0];
  for(let j=0;j<n;j++){
   const mat=g.types[j],k=j*9;
   if(g.bones[j]===2&&(mat===2||mat===5||mat===6)){
    const x=g.data[k]/traits.breadth/traits.tall;
    const h=(g.data[k+1]/traits.tall-traits.chin)/traits.faceLength,z=g.data[k+2]/traits.tall;
    const r=g.data[k+6],green=g.data[k+7],b=g.data[k+8];
    if(mat===5&&green>r&&green>b&&h>.148&&x>.087)drops[x<.105?0:1]++;
    if(mat===5&&green>r&&green>b&&h<.066&&Math.abs(x)>.055)ears[x<0?0:1]++;
    if(mat===5&&h>.219&&x>.038&&r>green*1.3&&b>green*.7)enamel++;
    if(mat===2&&h<-.075&&z<-.09)rearHair[x<0?0:1]++;
    if(mat===6&&h<.025&&z<-.081)ribbons[x<0?0:1]++;
    if(mat===2&&z>.047&&h>.131&&h<.164)fringe.add(Math.round(x*100));
   }
   if(mat!==7&&mat!==3)continue;
   assert.equal(g.bones[j],2,'facial element on a different joint');
   const x=g.data[k]/traits.breadth/traits.tall,h=(g.data[k+1]/traits.tall-traits.chin)/traits.faceLength;
   const side=Math.sign(x),u=g.uvs[j*2],v=g.uvs[j*2+1];
   const eye=traits.eyeY+side*fit.eyeBias;
   if(mat===7){
    inkVertices++;
    if(u<0){brows++;assert(h>eye+.009,'brow dropped into aperture');continue}
    lashes++;
    assert(v>=0&&v<=1&&u<=1,'lash chart overflow');
    assert(g.data[k+2]/traits.tall>.032&&Math.abs(h-eye)*traits.faceLength<.021,'lash outside animated blink');
    assert(Math.abs(Math.abs(x)-traits.eyeX)<1.56*traits.eyeW,'lash outside horizontal mask');
   }else if(u>=0){
    iris++;irisVertices++;
    const X=side*(traits.eyeX-traits.eyeX*.0116/.86)+fit.gaze;
    const Y=eye+.00123-.000091*side*fit.sideBias;
    close(u,.5+(x-X)/diameter,'iris u');close(v,.5+(h-Y)/diameter,'iris v');
    irisWidth[side>0?1:0]=Math.max(irisWidth[side>0?1:0],Math.abs(x-X));
    maxEyeError=Math.max(maxEyeError,Math.abs(u-.5-(x-X)/diameter));
   }
  }
  assert(iris>90&&brows>60&&lashes>84,'incomplete eye geometry');
  assert(irisWidth.every(r=>r>diameter*.49),'iris width mismatch');
  if(job==='weaver'){
   assert(drops.every(Boolean)&&ears.every(Boolean)&&enamel>90,'missing two-chain comb or jade earrings');
   assert(rearHair.every(n=>n>12)&&ribbons.every(Boolean),'left or right rear lock or ribbon missing');
  }
  if(child)assert(fringe.size>=7,'child lost the short fringe');
 }
 const tool=job==='guard'||job==='farmer';
 for(const action of humanPose.actions)for(let k=0;k<24;k++){
  const clock=k*.193,phase=k*Math.PI/12;
  const args=[job,seed,action,clock,phase,.46*Math.sin(clock),1];
  const m=humanPose(...args,undefined,opt);
  assert(m.every(Number.isFinite));assert.equal(m.length,256);
  assert.equal(m[243],tool?1.25:.25);
  close(m[240],traits.tall,'tall');close(m[241],traits.breadth,'breadth');
  close(m[4],traits.eyeX*traits.breadth,'lid anchor');
  close(m[5],traits.eyeW*traits.breadth,'eyelid size');
  close(m[8],traits.mouthW*(1+.086*fit.smile)*traits.breadth,'lip size');
  for(let k=0;k<2;k++){
    const side=k?1:-1,x=side*.102;
    same(xyz(m,7+k,x,.456,.016),xyz(m,9+k,x,.456,.016),'knee detached');
    same(xyz(m,11+k,x,.092,0),xyz(m,9+k,x,.092,0),'ankle detached');
    same(xyz(m,1,side*.207,1.27,0),xyz(m,3+k,side*.207,1.27,0),'shoulder detached');
  }
  if(!child){
    const grip=tool?[.333,.953,.184]:[-.272,.78,.079];
    same(xyz(m,14,...grip),xyz(m,tool?6:5,...grip),'grip drift');
  }
  if(k<2&&residentPropAllowed('lantern',job,action)){
    const p=residentPropPose(m,'lantern',job,clock,phase);
    const lamp=residentPropTransform({x:0,z:0,rot:0},p,'lantern',job);
    assert(lamp.light.slice(0,4).every(Number.isFinite)&&lamp.light[4]===true&&p[243]===(tool?1.25:.25));
  }
  frames++;
 }
 const a=humanPose(job,seed,'talk',.3,.71,0,1,undefined,opt);
 const b=humanPose(job,seed,'talk',.3,.71,0,1,undefined,{age});
 const older=humanPose(job,seed,'talk',.3,.71,0,1,undefined,{...opt,age:74});
 assert.notEqual(a[5],b[5]);
 assert.notDeepEqual(a.slice(16,32),older.slice(16,32),'age did not change the torso posture');
 assert.deepEqual(a,humanPose(job,seed,'talk',.3,.71,0,1,undefined,opt),'style cache was polluted by age changes');
}
const eyesClosed=build('weaver',9831,{lod:1,style:'anime',age:36,blink:1,speak:.58});
assert(!eyesClosed.types.includes(3)&&eyesClosed.types.includes(7),'eyeliner lost on blink');
assert(eyesClosed.data.every(Number.isFinite));assert(counts.size>10,'insufficient occupational detail');
assert(humanMotionGLSL.includes('surfaceType==7.')&&humanMotionGLSL.includes('globe?.0069'));
console.log('PASS: both street LODs, all roles and actions, style/age cache, eye charts, closed lids and rig contacts.');
console.log({meshes,frames,maxNear,maxMid,inkVertices,irisVertices,maxEyeError});
