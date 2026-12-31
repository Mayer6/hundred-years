'use strict';
// Exercise the same bind meshes and palettes used by world.js, without
// requiring a browser, build step or third-party runtime.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const src=file=>fs.readFileSync(path.join(__dirname,'..','src',file+'.js'),'utf8');
const {Geometry,buildHuman,buildPerson,humanPose,humanMotionGLSL,humanFaceFit,portraitTraits}=Function([
 'core/math','graphics/geometry','characters/crowd','characters/traits','characters/coiffure','characters/armour','characters/humans'
].map(src).join('\n')+'\nreturn {Geometry,buildHuman,buildPerson,humanPose,humanMotionGLSL,humanFaceFit,portraitTraits}')();
const jobs=['weaver','merchant','scholar','farmer','guard','sailor','healer','monk','child'];
const actions=['idle','walk','run','work','talk','wave','cower','guard','rest','point','help','bow','give'];
const close=(a,b,msg,tol=2e-6)=>assert(Math.abs(a-b)<tol,msg+' ('+a+' vs '+b+')');
const equalPoint=(a,b,msg)=>a.forEach((x,i)=>close(x,b[i],msg));
const xyz=(m,b,x,y,z)=>[0,1,2].map(n=>{
 const k=16*b+n;
 return m[k]*x+m[k+4]*y+m[k+8]*z+m[k+12];
});
const point=(m,b,x,y,z)=>xyz(m,b,x*m[240]*m[241],y*m[240],z*m[240]);
const hasTool=job=>job==='guard'||job==='farmer';
const checkContact=(m,job)=>{
 const h=m[240];
 for(let i=0;i<2;i++){
  const s=i?1:-1,x=s*.102,holding=hasTool(job)&&i;
  const elbow=[s*(holding?.287:.291),holding?1.123:1.056,holding?.042:.008];
  equalPoint(point(m,3+i,...elbow),point(m,5+i,...elbow),'sleeve and elbow detached');
  equalPoint(point(m,7+i,x,.456,.016),point(m,9+i,x,.456,.016),'knee detached');
  equalPoint(point(m,9+i,x,.092,0),point(m,11+i,x,.092,0),'ankle detached');
  const ankle=point(m,11+i,x,.092,0),knee=point(m,9+i,x,.456,.016);
  close(ankle[1]/h,m[246+i]+.092,'ankle height metadata');
  close(knee[1]/h,m[254+i],'knee height metadata');
  for(const z of [-.082,.166])assert(point(m,11+i,x,0,z)[1]>-1e-6,'shoe below the ground');
 }
 assert(Math.min(point(m,11,-.102,0,0)[1],point(m,12,.102,0,0)[1])<1e-6,'missing supporting foot');
 if(job!=='child'){
  const tool=hasTool(job),grip=tool?[.333,.953,.184]:[-.272,.78,.079];
  equalPoint(point(m,tool?6:5,...grip),point(m,14,...grip),'hand and implement separated');
 }
 if(hasTool(job))assert(point(m,14,.333,.009,.146)[1]>=-1e-6,'tool dragged below the ground');
 const hem=m[251],drop=m[252];
 assert(hem-drop+drop*(hem<.4?1:.535)>.09,'robe hem below ankle');
};
function mesh(job,seed,lod,era){
 const g=new Geometry(seed);
 buildHuman(g,job,era,seed,null,{lod});
 const count=g.data.length/9;
 assert.equal(g.types.length,count);assert.equal(g.bones.length,count);
 assert.equal(g.uvs.length,count*2);assert.equal(g.bone,0);assert.equal(g.material,0);assert.equal(g.uvFace,null);
 assert(g.data.every(Number.isFinite),'invalid geometry');
 const tags=new Set(g.bones),materials=new Set(g.types);
 for(const i of [1,2,3,4,5,6,7,8,11,12,13])assert(tags.has(i),'missing joint '+i);
 assert.equal(tags.has(14),job!=='child');
 for(const i of [0,1,2,3,4])assert(materials.has(i),'missing material '+i);
 if(hasTool(job))assert(materials.has(5),'missing metal');
 if(['weaver','merchant','scholar'].includes(job))assert(materials.has(6),'missing silk');
 const identity=portraitTraits(job,seed,era);
 const fit=humanFaceFit(job,seed,identity);
 let mapped=0,iris=0,lip=0,hair=0,white=0;
 for(let i=0;i<count;i++){
  const j=i*9,u=g.uvs[i*2],v=g.uvs[i*2+1];
  assert(g.bones[i]>0&&g.bones[i]<15);
  assert(g.types[i]>=0&&g.types[i]<=6);
  assert.equal(g.bones[i],g.bones[i-i%3],'joint changed within a triangle');
  assert.equal(g.types[i],g.types[i-i%3],'material pointer slipped within a triangle');
  if(g.types[i]===3||g.types[i]===4)assert.equal(g.bones[i],2,'eye or lip assigned to a body joint');
  if(g.types[i]===1)assert([1,2,5,6].includes(g.bones[i]),'skin assigned to a clothing joint');
  if(g.bones[i]===5||g.bones[i]===6)assert.equal(g.types[i],1,'unbound wrist material');
  if(u<0){
   assert.equal(u,-2);assert.equal(v,-2);
   if(g.types[i]===3){
    white++;assert(g.data[j+6]<.79&&g.data[j+7]<.79,'sclera or catchlight too bright');
   }
   continue
  }
  assert(u<=1&&v>=0&&v<=1);
  assert.equal(g.bones[i],2);
  const x=g.data[j]/identity.breadth/identity.tall;
  const h=(g.data[j+1]/identity.tall-identity.chin)/identity.faceLength;
  if(g.types[i]===2){hair++;continue}
  if(g.types[i]===4){
   lip++;
   const width=identity.mouthW*(1+.086*fit.smile);
   close(u,.5+x/(1.972*width),'vermilion lip chart');
   continue
  }
  if(g.types[i]===3){
   iris++;
   const side=Math.sign(x);
   const cx=side*identity.eyeX*(1-.0116/.86)+fit.gaze;
   const cy=identity.eyeY+side*fit.eyeBias+.00027-.000132*side*fit.sideBias;
   close(u,.5+(x-cx)/.012,'iris centre x');close(v,.5+(h-cy)/.012,'iris centre y');
   continue
  }
  mapped++;
  assert.equal(g.types[i],1);
  close(u,Math.max(0,Math.min(1,.5+x/.19)),'face chart x');
  // The mask follows the skin in rest space even where the underside
  // of the jaw curves back and up around the neck.
  const rest=.277*v-.015,tuck=h-rest;
  assert(tuck>=-1e-7&&tuck<.0048*Math.exp(-(((rest-.022)/.041)**2))+1e-7,'face chart y');
 }
 assert(mapped>350,'too few facial landmarks');
 assert(iris>100&&lip>100&&white>60,'missing iris, lip or sclera surfaces');
 if(job!=='monk')assert(hair>100,'missing swept hair chart');
 return count/3;
}
assert.deepEqual(humanPose.actions,actions);
assert.match(humanMotionGLSL,/uniform mat4 joints\[16\]/);
const out=new Float32Array(256);
let frames=0,maxNear=0,maxMid=0;
for(const [j,job] of jobs.entries()){
 const seed=1431+j*719;
 const near=mesh(job,seed,0,'tang'),mid=mesh(job,seed,1,'qin');
 const far=new Geometry(seed);
 buildPerson(far,job,'tang',seed,null,true);
 assert.equal(far.bones.length,far.data.length/9,'far rig stride');
 assert(far.bones.every(id=>id>0&&id<=14),'invalid far rig joint');
 assert(far.types&&far.types.length===far.bones.length,'invalid far material stride');
 for(const id of [1,2,3,4,5,6,7,8,11,12,13])assert(far.bones.includes(id),'far mesh missing joint '+id);
 assert(mid<near*.52,'mid distance mesh too dense');
 assert(near<22000&&mid<8000,'mesh budget exceeded');
 maxNear=Math.max(maxNear,near);maxMid=Math.max(maxMid,mid);
 for(const id of [seed,99173]){
  const shape=portraitTraits(job,id,'tang'),fit=humanFaceFit(job,id,shape);
  for(const [index,action] of actions.entries()){
   const previous=actions[(index+actions.length-1)%actions.length];
   const before=humanPose(job,id,previous,1.28,.91,.26);
   const end=humanPose(job,id,action,1.28,.91,.26);
   assert.deepEqual(humanPose(job,id,action,1.28,.91,.26,{previous,mix:0}),before);
   assert.deepEqual(humanPose(job,id,action,1.28,.91,.26,{previous,mix:1}),end);
   assert.deepEqual(humanPose(job,id,action,1.28,.91,.26),end,'motion must be replayable');
   assert.notDeepEqual(before,end,'missing pose '+action);
   if(action==='point')assert.equal(end[10],1);
   if(action==='wave')assert.equal(end[11],1);
   for(let k=0;k<36;k++){
    const phase=k*Math.PI/18,time=k*.139;
    const amount=k%4===0?{previous,mix:k/36}:1;
    const m=humanPose(job,id,action,time,phase,.58*Math.sin(time),amount,out);
    assert.equal(m,out,'renderer pose buffer should be reused');
    assert(m.every(Number.isFinite),'invalid '+job+' '+action+' matrix');
    assert(m[0]>=0&&m[0]<=1&&m[1]>=0&&m[1]<=1,'invalid eye or lip pose');
    close(m[4],shape.eyeX*shape.breadth,'eyelid anchor');
    close(m[6],shape.chin+shape.eyeY*shape.faceLength,'eye height');
    close(m[8],shape.mouthW*shape.breadth*(1+.086*fit.smile),'lip anchor');
    close(m[13],fit.mouthHeight,'lip height');close(m[14],fit.smirk,'mouth asymmetry');
    close(m[240],shape.tall,'LOD height');close(m[241],shape.breadth,'LOD width');
    checkContact(m,job);frames++;
   }
  }
  for(const [action,travel] of [['walk',5.2],['run',3.85]]){
   for(const k of [0,1]){
    let prev;
    for(let i=0;i<=24;i++){
     const phase=Math.PI*(k+i/24);
     const m=humanPose(job,id,action,phase/6,phase);
     const sole=point(m,11+k,k?.102:-.102,0,.03);
     close(sole[1],0,'ground contact');
     // Add the distance the resident travelled in the world during stance.
     const world=sole[2]+phase*shape.tall/travel;
     if(i)close(world,prev,'sliding planted foot');
     prev=world;
    }
   }
  }
 }
}
const talk=Array.from({length:120},(_,k)=>humanPose('weaver',1431,'talk',k/24));
assert(talk.some(m=>m[0]>.85)&&talk.some(m=>m[0]===0),'no eye blink');
assert(talk.some(m=>m[1]>.74)&&talk.some(m=>m[1]<.08),'speech envelope is static');
console.log('PASS: '+jobs.length+' resident types, '+actions.length+' actions, '+frames+' frames. Maximum triangles '+maxNear+' near, '+maxMid+' mid.');
