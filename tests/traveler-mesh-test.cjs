'use strict';
// CPU-only QA for the three modular parts. The heavy Geometry and its
// streams are local to inspect(). Keep only tiny cross-sections and bounds
// between calls. Supports: node --max-old-space-size=320 traveler-mesh-test.cjs
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'../src');
const read=n=>fs.readFileSync(path.join(root,n+'.js'),'utf8');
const {Geometry,body,head,gear}=Function(['core/math','graphics/geometry','characters/traveler-body',
 'characters/traveler-head','characters/traveler-gear'].map(read).join('\n')+
 ';return {Geometry,body:buildTravelerBody,head:buildTravelerHead,gear:buildTravelerGear}')();
const parts={body,gear,head},limits={body:[26000,130000],gear:[31000,113000],head:[33000,173000]};
const materials={body:[1,2],gear:[1,2,3,4,9,10],head:[1,4,5,6,7,8,9,10]};
const expression={5:[6],6:[6],7:[1,8],8:[1,8],9:[8],10:[7]};
const {abs,min,max,round,imul,PI}=Math;
function bounds(){return [Infinity,Infinity,Infinity,-Infinity,-Infinity,-Infinity,0]}
function include(b,x,y,z){
 if(x<b[0])b[0]=x;if(x>b[3])b[3]=x;
 if(y<b[1])b[1]=y;if(y>b[4])b[4]=y;
 if(z<b[2])b[2]=z;if(z>b[5])b[5]=z;b[6]++
}
const range=(v,l,h,what)=>assert(v>=l&&v<=h,what+' out of range '+v+' vs '+[l,h]);
const near=(a,b,err,label)=>assert(abs(a-b)<=err,label+' '+a+' vs '+b);
const rays=Array.from({length:20},(_,i)=>[Math.cos((i+.27)*PI/10),Math.sin((i+.27)*PI/10)]);
// Independent horizontal cuts through moving joints. Intersect the drawn
// faces, not the control points. For closed sleeves/boots every direction
// must have a hit, and the skin must fit within the clothing shell.
function cuts(part){
 const out=[];
 const add=(key,bone,material,x,y,z)=>out.push({key,bone,material,x,y,z,r:new Float64Array(rays.length)});
 if(part!=='gear')add('neck',0,1,0,1.5521,-.020);
 if(part!=='head')for(const side of [-1,1]){
  const a=side<0?1:2,b=a+2,outer=part==='gear';
  add('wrist'+side,a,outer?10:1,.234*side,.9747,.042);
  add('sleeve'+side,a,outer?3:1,.184*side,1.266,-.025);
  add('boot'+side,b,outer?3:1,.130*side,.4151,-.020);
  if(!outer){
   add('knee'+side,b,1,.103*side,.5991,.010);
   add('thigh'+side,b,1,.089*side,.863,-.009)
  }
 }
 return out
}
function intersect(c,d,i){
 let x0,z0,x1,z1;
 for(let f=0;f<3;f++){
  const a=i+f*9,b=i+((f+1)%3)*9;
  if((d[a+1]<c.y)===(d[b+1]<c.y))continue;
  const t=(c.y-d[a+1])/(d[b+1]-d[a+1]);
  const x=d[a]+(d[b]-d[a])*t-c.x,z=d[a+2]+(d[b+2]-d[a+2])*t-c.z;
  if(x0===undefined){x0=x;z0=z}else{x1=x;z1=z}
 }
 if(x1===undefined)return;
 const dx=x1-x0,dz=z1-z0;
 for(let a=0;a<rays.length;a++){
  const [x,z]=rays[a],den=x*dz-z*dx;
  if(abs(den)<1e-14)continue;
  const t=(x*z0-z*x0)/(-den),h=(x0*dz-z0*dx)/den;
  if(t>=-1e-7&&t<=1.0000001&&h>c.r[a])c.r[a]=h
 }
}
function inspect(part,detail,seed){
 const g=new Geometry(seed),prefix=part+' '+detail+' ';
 const fail=(i,why)=>assert.fail(prefix+'triangle '+(i/27)+' '+why);
 g.bone=9;g.material=10;g.uvFace=null;
 parts[part](g,detail);
 assert.equal(g.material,10,prefix+'leaked material');assert.equal(g.bone,9,prefix+'leaked bone');
 assert.equal(g.uvFace,null,prefix+'leaked face chart');
 const d=g.data,n=d.length/9,count=n/3,hi=detail===1;
 assert(Number.isInteger(count)&&count>1e4);assert(count<=limits[part][+hi],prefix+'budget '+count);
 assert.equal(g.types?.length,n,prefix+'material stream');assert.equal(g.bones?.length,n,prefix+'bone stream');
 if(part==='head')assert.equal(g.uvs?.length,n*2,prefix+'UV stream');else assert.equal(g.uvs,null,prefix+'unexpected chart');
 const dims=bounds(),byBone=Array.from({length:11},bounds),byMat=Array.from({length:11},bounds);
 const iris=[bounds(),bounds()],chart=Array.from({length:11},bounds),sections=cuts(part);
 const seam=[new Set(),new Set()];
 const keyed=Array.from({length:121},()=>[]);
 for(const q of sections)keyed[11*q.bone+q.material].push(q);
 const valid=new Set(materials[part]);let smooth=0,dissent=0,checksum=2166136261;
 for(let i=0,p=0;i<d.length;i+=27,p+=3){
  const b=g.bones[p],m=g.types[p];
  if(!valid.has(m)||g.types[p+1]!==m||g.types[p+2]!==m)fail(i,'mixed or unknown material');
  if(!Number.isInteger(b)||b<0||b>10||b!==g.bones[p+1]||b!==g.bones[p+2])fail(i,'mixed or invalid bone');
  if(part==='head'?(b!==0&&!expression[b]?.includes(m)):b>4)fail(i,'unexpected material/bone assignment');
  const x=d[i],y=d[i+1],z=d[i+2],a=d[i+9]-x,h=d[i+10]-y,c=d[i+11]-z,
   l=d[i+18]-x,v=d[i+19]-y,w=d[i+20]-z;
  const nx=h*w-c*v,ny=c*l-a*w,nz=a*v-h*l;
  if(!(nx*nx+ny*ny+nz*nz>1e-28))fail(i,'degenerate');
  let sum=0;const on=g.uvs&&g.uvs[p*2]>=0;
  for(let j=0;j<3;j++){
   const q=i+9*j,X=d[q],Y=d[q+1],Z=d[q+2],A=d[q+3],B=d[q+4],C=d[q+5];
   if(!Number.isFinite(X+Y+Z+A+B+C))fail(i,'non-finite xyz or normal');
   if(abs(A*A+B*B+C*C-1)>2e-5)fail(i,'normal length');
   const dot=nx*A+ny*B+nz*C;
   if(dot<=0)dissent++;sum+=dot;
   if(!(d[q+6]>=0&&d[q+6]<=1&&d[q+7]>=0&&d[q+7]<=1&&d[q+8]>=0&&d[q+8]<=1))fail(i,'invalid color');
   if((b===1||b===3)&&X>.003||(b===2||b===4)&&X<-.003)fail(i,'wrong side of moving joint');
   if(b>=5&&(Y<1.505||Z<.032||abs(X)>.076))fail(i,'outside expression mask');
   include(dims,X,Y,Z);include(byBone[b],X,Y,Z);include(byMat[m],X,Y,Z);
   // Both independently generated halves of the shorts must share front
   // and rear crotch-to-waist edges. Exclude the additional raised fly.
   if(part==='body'&&m===2&&(b===3||b===4)&&abs(X)<1e-9&&Y>.928&&Y<1.055)
    seam[b-3].add(round(Y*1e6)*1e6+round(Z*1e6));
   if(g.uvs){
    const u=g.uvs[2*(p+j)],v=g.uvs[2*(p+j)+1];
    if(on){
     if(!(u>=0&&v>=0&&u<=1&&v<=1))fail(i,'bad UV');
     if(m!==1&&m!==5&&m!==6&&m!==7)fail(i,'chart on non-chart material');
     include(chart[m],u,v,0);
     checksum=imul(checksum^(u*65535|0),16777619);checksum=imul(checksum^(v*65535|0),16777619);
     if(b===6)include(iris[+(X>0)],X-.01508*(u-.5),Y-.01508*(v-.5),Z)
    }else if(u!==-2||v!==-2)fail(i,'mixed UV sentinel')
   }
  }
  if(!(sum>0))fail(i,'face opposed to all three normals');
  if(abs(d[i+3]-d[i+12])+abs(d[i+4]-d[i+13])+abs(d[i+5]-d[i+14])>1e-6)smooth++;
  const cutsHere=keyed[11*b+m];
  if(cutsHere.length)for(const q of cutsHere)if(q.y>=min(y,d[i+10],d[i+19])&&q.y<=max(y,d[i+10],d[i+19]))intersect(q,d,i);
  // Reproducibility fingerprint samples all faces, including normals and tint.
  checksum=imul(checksum^(b*16+m),16777619);
  for(let k=0;k<27;k++)checksum=imul(checksum^(d[i+k]*1e7|0),16777619)
 }
 for(const m of valid)assert(byMat[m][6]>60,prefix+'material '+m+' missing');
 assert(smooth/count>.80,prefix+'faceted surface');assert(dissent/n<.002,prefix+'excessive split-normal reversal');
 const sec=Object.fromEntries(sections.map(c=>[c.key,Array.from(c.r)]));
 for(const [name,r]of Object.entries(sec))assert(r.every(v=>v>0),prefix+'open seam at '+name);
 if(part==='body'){
  assert(seam[0].size>20,prefix+'no centre seam');
  assert.deepEqual(seam[0],seam[1],prefix+'unwelded seam')
 }
 return {dims,byBone,byMat,chart,iris,sec,count,smooth,dissent,checksum:checksum>>>0}
}
function compareParts(parts,lod){
 const {body:b,gear:g,head:h}=parts;
 const top=h.dims[4],base=g.dims[1],label='LOD '+lod+' ';
 near(base,0,.0005,label+'sole height');near(top-base,1.74,.015,label+'stature');
 range(h.byMat[1][3]-h.byMat[1][0],.141,.169,label+'head width');
 range(b.byBone[0][3]-b.byBone[0][0],.313,.371,label+'shoulder width');
 range(h.byMat[1][1],1.50,1.522,label+'chin');range(b.dims[4],1.545,1.575,label+'neck');
 range(h.byBone[10][3]-h.byBone[10][0],.039,.051,label+'mouth span');
 for(let i=5;i<=10;i++){
  const v=h.byBone[i];assert(v[6]>500,label+'expression channel missing '+i);
  assert(v[0]<-.012&&v[3]>.012,label+'asymmetric expression '+i);
  if(i<10)range(v[1],1.593,1.646,label+'eye/brow range')
 }
 for(const [i,q] of h.iris.entries()){
  assert(q[6]>500);const side=i===0?-1:1;
  near(q[0],side*.03135+.000103,.00018,label+'iris X vs shader');
  near(q[1],1.6228+side*.00026,.00018,label+'iris Y vs shader');
  near(q[0],q[3],.000001,label+'iris chart mismatch x');
  near(q[1],q[4],.000001,label+'iris chart mismatch y')
 }
 for(const m of [1,5,6,7]){
  const v=h.chart[m];assert(v[6]>500&&v[3]-v[0]>.55&&v[4]-v[1]>.5,label+'chart coverage '+m)
 }
 for(const i of [1,2,3,4]){
  assert(b.byBone[i][6]>1000&&g.byBone[i][6]>1000,label+'joint '+i);
  const sign=i%2?-1:1,axis=i<3?'wrist':'boot';
  const skin=b.sec[axis+sign],cloth=g.sec[axis+sign];
  for(let k=0;k<rays.length;k++)range(cloth[k]-skin[k],-.0027,.024,label+axis+' radial clearance');
  if(i<3){
   range(b.byBone[i][1],.925,.957,label+'forearm end');
   range(g.byBone[i][1],.78,.855,label+'fingertips');
   for(let k=0;k<rays.length;k++)range(g.sec['sleeve'+sign][k]-b.sec['sleeve'+sign][k],-.002,.039,label+'arm to sleeve')
  }else{
   near(g.byBone[i][1],0,.0005,label+'both heels');near(g.byBone[i][4],.439,.014,label+'boot cuff');
   assert(g.byBone[i][4]-b.byBone[i][1]>.071,label+'boot and calf overlap');
   range(max(...b.sec['knee'+sign]),.048,.073,label+'kneecap');
   range(max(...b.sec['thigh'+sign]),.074,.102,label+'thigh')
  }
 }
 for(let k=0;k<rays.length;k++)assert(h.sec.neck[k]>=b.sec.neck[k]-.003,label+'neck outside jaw');
 const total=b.count+g.count+h.count;
 range(total,lod===1?285000:52000,lod===1?394000:86000,label+'combined budget');
 return total
}
function validate(lod){
 const measured={};
 for(const part of ['head','body','gear']){
  measured[part]=inspect(part,lod,618729);
  if(global.gc)global.gc()
 }
 const total=compareParts(measured,lod);
 console.log('LOD',lod, 'triangles',total,'by part',Object.fromEntries(Object.entries(measured).map(([k,d])=>[k,d.count])));
 return measured
}
const play=validate(.5),studio=validate(1);
for(const part of ['head','body','gear']){
 const a=play[part],b=studio[part];
 assert(a.count<b.count/2,part+' missing mesh reduction');
 for(let i=0;i<6;i++)near(a.dims[i],b.dims[i],.006,part+' changed silhouette');
 for(let n=5;n<=10&&part==='head';n++)for(let k=0;k<6;k++)near(a.byBone[n][k],b.byBone[n][k],.0022,'facial anchor '+n);
 // This traveller has a single authored identity. The RNG used by the rest
 // of the world is not allowed to change its meshes or expression bindings.
 const second=inspect(part,.5,42);
 assert.equal(a.checksum,second.checksum,part+' mesh depends on ambient seed');
 assert.deepEqual(a.byBone,second.byBone);assert.deepEqual(a.sec,second.sec);
 if(global.gc)global.gc()
}
console.log('PASS: traveller materials, UV charts, normals, expression masks, LODs, joint clearances and independent rebuilds.');
