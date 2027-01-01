'use strict';
// Measure the unoccluded auricle in millimetres. Uses existing character
// builders on both profiles. The tests do not depend on scene or GPU state.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=['../src','../dev81/src'].map(d=>path.join(__dirname,d)).find(d=>fs.existsSync(path.join(d,'characters/natural-head.js')));
const read=n=>fs.readFileSync(path.join(root,n+'.js'),'utf8');
const pieces=['core/math','graphics/geometry','graphics/packed-geometry','core/traveler-profile','characters/cropped-hair',
 'characters/natural-head','characters/traveler-head'].map(read);
const {Sink,Profile,heads}=Function(pieces.join('\n')+';return {Sink:PackedGeometry,Profile:TravelerProfile,heads:[buildNaturalHead,buildTravelerHead]}')();
const {abs,min,max,hypot,round}=Math;
function verify(style,detail){
 const g=new Sink(110000);
 const profile={...Profile.reference(23),hair:3,style,audio:0};
 heads[style](g,detail,profile);
 const d=g.data,b=g.bones,t=g.types;
 const ears=[[],[]];
 for(let j=0,k=0;j<t.length;j+=3,k+=27){
  if(t[j]!==1||b[j]!==0||abs(d[k])<.063||d[k+2]>.019||d[k+2]<-.049||d[k+1]<1.576||d[k+1]>1.641)continue;
  const side=+(d[k]>0);
  const u=d[k+9]-d[k],v=d[k+10]-d[k+1],w=d[k+11]-d[k+2];
  const l=d[k+18]-d[k],m=d[k+19]-d[k+1],n=d[k+20]-d[k+2];
  const nx=v*n-w*m,ny=w*l-u*n,nz=u*m-v*l;
  assert.ok(hypot(nx,ny,nz)>1e-14);
  for(let a=k;a<k+27;a+=9){
   const x=abs(d[a])*1000,y=(d[a+1]-1.505)*1000,z=d[a+2]*1000;
   const normal=[d[a+3],d[a+4],d[a+5]];
   assert.ok(Number.isFinite(x+y+z));assert.ok(abs(hypot(...normal)-1)<.00001);
   ears[side].push({x,y,z,value:d[a+6],dot:normal[0]*nx+normal[1]*ny+normal[2]*nz})
  }
 }
 const measures=ears.map((region,i)=>{
  const cheek=region.filter(v=>v.x>73);
  assert.ok(cheek.length>(detail>.74?4200:1024),'No detailed pinna');
  const highest=cheek.reduce((v,p)=>max(v,p.y),-Infinity);
  const lowest=cheek.reduce((v,p)=>min(v,p.y),Infinity);
  const width=cheek.reduce((v,p)=>max(v,p.x),-Infinity);
  assert.ok(highest-lowest>46&&highest-lowest<58,'Incorrect ear height');
  assert.ok(width>78&&width<87,'Extreme ear width');
  // The dark central meatus must sit behind the raised helix and tragus.
  const depth=(y,z,r=2.65)=>{
   const close=region.filter(p=>hypot(y-p.y,z-p.z)<r);
   assert.ok(close.length>0,'Missing cartilage section');
   return close.reduce((p,q)=>q.x>p.x?q:p)
  };
  const tragus=depth(100,-1.6),canal=depth(101,-5.9,1.92),helix=depth(111,-25.8,2.51);
  const anti=depth(104,-17.5,2.82),bowl=depth(101,-10.28,2.55),lobe=depth(84,-8.86,3.2);
  assert.ok(tragus.x>canal.x+1.1&&tragus.value>canal.value+.035,'No tragus or canal relief');
  assert.ok(helix.x>bowl.x+1.22&&anti.x>bowl.x+.82,'Flat helix');
  assert.ok(lobe.x>72&&lobe.x<78,'Unexpected ear lobe');
  assert.ok(cheek.filter(p=>p.dot<=0).length<2,'Inverted ear normals');
  return [highest,lowest,width,tragus.x,canal.x,helix.x,anti.x,lobe.x]
 });
 for(let j=0;j<measures[0].length;j++)assert.ok(abs(measures[0][j]-measures[1][j])<2.15,'Asymmetrical profile');
 console.log('PASS auricle '+(style?'anime':'natural')+' / '+(detail>.74?'high':'low')+' · '+
  measures[0].slice(0,3).map(v=>round(v*10)/10).join(' / ')+' mm')
}
for(const q of [.5,1])for(const style of [0,1])verify(style,q);

