'use strict';
// The actual actor palette drives both ground contact and the various
// idle gestures. Test planted feet, grip continuity and independent motion.
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
const root=path.resolve(__dirname,'..');
const read=id=>fs.readFileSync(path.join(root,'src',id+'.js'),'utf8');
const {humanPose,body}=Function(['core/math','graphics/geometry','characters/crowd','characters/traits','characters/coiffure','characters/armour','characters/humans']
 .map(read).join('\n').replace('pose.actions=Object.freeze(poses);','pose.body=body;pose.actions=Object.freeze(poses);')+
 '\nreturn {humanPose,body:humanPose.body}')();
const xyz=(m,b,x,y,z)=>[0,1,2].map(n=>{
 const k=16*b+n;
 return m[k]*x*m[241]+m[k+4]*y+m[k+8]*z+m[k+12]/m[240];
});
const distance=(a,b)=>Math.hypot(...a.map((x,i)=>x-b[i]));
const same=(a,b,msg)=>assert(distance(a,b)<1e-5,msg);
const jobs=['weaver','child','scholar','farmer','guard','healer','monk','sailor','merchant'];
const gestureTime=(shape,index,u)=>{
 let k=(index-shape.sequence+8)%4;
 while(k*shape.cadence-shape.origin<0)k+=4;
 return k*shape.cadence-shape.origin+u
};
let maximumStep=0,poses=0;
for(const [j,job]of jobs.entries()){
 const seed=1453+j*747,shape=body(job,seed);
 const tool=job==='guard'||job==='farmer',hand=tool||job==='child'?5:6,s=hand===6?1:-1;
 for(let k=0;k<4;k++){
  const at=u=>humanPose(job,seed,'idle',gestureTime(shape,k,u));
  const neutral=at(.0001),mid=at(1.46),end=at(4.65);
  const handAt=m=>xyz(m,hand,.294*s,.785,.04);
  const low=handAt(neutral),high=handAt(mid),back=handAt(end);
  if(k===3||k===1&&tool){
   // Someone who normally carries an arm in front moves it back and out
   // to the hip. Check its three-dimensional movement and actual location.
   assert(distance(high,low)>.145&&high[1]>.94&&high[1]<1.07&&
    Math.abs(high[2])<.107&&s*high[0]>.14,'missed the belt for '+job);
  }else if(k===1){
   const brow=xyz(mid,2,0,1.573,.088);
   assert(Math.abs(high[0]-brow[0])<.085&&Math.abs(high[1]-brow[1])<.059&&
    high[2]-brow[2]>.012&&high[2]-brow[2]<.087,'missed forehead '+job);
  }else if(k===2)assert(high[1]>1.38&&s*high[0]>.205,'greeting obscures face for '+job);
  else assert(high[1]>1.063&&high[1]<1.3&&high[2]>.125,'missed lapel '+job);
  assert(Math.abs(back[1]-low[1])<.11,'gesture did not return to rest');
  let last=null;
  for(let i=0;i<140;i++){
   const m=at(i/30),position=handAt(m);
   assert(m.every(Number.isFinite));poses++;
   if(last)maximumStep=Math.max(maximumStep,distance(last,position));
   last=position;
   for(let q=0;q<2;q++){
    const sign=q?1:-1,x=sign*.102;
    const pivot=[sign*.207,1.27,0];
    same(xyz(m,1,...pivot),xyz(m,3+q,...pivot),'shoulder disconnected');
    const elbow=tool&&q?[.287,1.123,.042]:[sign*.291,1.056,.008];
    same(xyz(m,3+q,...elbow),xyz(m,5+q,...elbow),'elbow disconnected');
    same(xyz(m,7+q,x,.456,.016),xyz(m,9+q,x,.456,.016),'knee disconnected');
    same(xyz(m,9+q,x,.092,0),xyz(m,11+q,x,.092,0),'ankle disconnected');
    same(xyz(m,13,x,.832,0),xyz(m,7+q,x,.832,0),'hip disconnected');
    for(const joint of [1,2,3+q,5+q,7+q,9+q,11+q,13]){
     const o=joint*16;
     for(const axis of [0,4,8]){
      const len=Math.hypot(m[o+axis],m[o+axis+1],m[o+axis+2]);
      assert(Math.abs(len-1)<1e-5,'scaled bone '+joint)
     }
    }
   }
   if(job!=='child'){
    const grip=tool?[.333,.953,.184]:[-.272,.78,.079];
    same(xyz(m,14,...grip),xyz(m,tool?6:5,...grip),'tool detached');
   }
  }
 }
}
assert(maximumStep<.129,'abrupt sweep '+maximumStep);
const reach=[],breath=[],sight=[],balance=[],footfall=[],offsets=[];
for(let k=0;k<18;k++){
 const seed=127+k*997,m=humanPose('sailor',seed,'walk',.43,Math.PI*1.5);
 reach.push(m[246]);
 const left=humanPose('sailor',seed,'walk',0,0),right=humanPose('sailor',seed,'walk',0,Math.PI);
 const stepA=xyz(left,11,-.102,0,0)[2]-xyz(left,12,.102,0,0)[2];
 const stepB=xyz(right,12,.102,0,0)[2]-xyz(right,11,-.102,0,0)[2];
 assert(Math.abs((stepA+stepB)-2*Math.PI/5.2)<1e-6,'stride exceeds travel distance');
 footfall.push(stepA);
 const a=humanPose('sailor',seed,'idle',k*.325);
 offsets.push(xyz(a,11,-.102,0,0)[2]-xyz(a,12,.102,0,0)[2]);
 breath.push(a[253]);sight.push(a[15]);balance.push(a[13*16+12]/a[240]);
}
const range=a=>Math.max(...a)-Math.min(...a);
assert(range(reach)>.018,'no variation in gait height');
assert(range(footfall)>.042&&range(offsets)>.11,'stride or starting stance too uniform');
assert(range(breath)>.65&&range(sight)>.0006&&range(balance)>.032,'no variation in waiting poses');
console.log('PASS: '+poses+' idle frames, '+jobs.length+' professions, four complete waiting gestures, rigid pivots and grip contacts.');
console.log({maxWristTravelPer30HzStepM:+maximumStep.toFixed(4),ankleLiftRangeM:+range(reach).toFixed(4),
 stepLengthRangeM:+range(footfall).toFixed(4),waitingStaggerM:+range(offsets).toFixed(4),
 breathRange:+range(breath).toFixed(4),sightRangeM:+range(sight).toFixed(5),balanceRangeM:+range(balance).toFixed(4)});
