'use strict';
// CPU-only regression for the natural portrait. Draws both eyelids, the
// sclera, iris and the surrounding skin to a small depth target. It catches
// holes, a stare caused by oversized sclera and irises visible at full blink.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=['../src','../dev81/src'].map(x=>path.join(__dirname,x)).find(x=>fs.existsSync(path.join(x,'characters/natural-head.js')));
const read=id=>fs.readFileSync(path.join(root,id+'.js'),'utf8');
const {make,Sink,Profile,expression}=Function(['core/math','graphics/geometry','graphics/packed-geometry','core/traveler-profile',
 'characters/cropped-hair','characters/natural-head','graphics/traveler-materials'].map(read).join('\n')+
 ';return {make:buildNaturalHead,Sink:PackedGeometry,Profile:TravelerProfile,expression:travelerExpressionGLSL}')();
const {sin,sqrt,abs,max,min,hypot,pow,floor,ceil,exp,sign}=Math;
const clamp=(v,a=0,b=1)=>max(a,min(b,v)),bell=(x,d)=>exp(-(x*x)/(d*d));
const smooth=(a,b,v)=>{const t=clamp((v-a)/(b-a));return t*t*(3-2*t)};
const radius=6.79,centre=31.35,halfWidth=14.9665;
const valid=[[],[],[],[],[],[6],[6],[1,8],[1,8],[1,8],[7]];
// Positions are in millimetres above the chin. This CPU mirror follows
// the rig's upper arc, lower arc and proximity falloff, without lighting.
function pose(x,y,z,bone,blink,gaze){
 if(bone<5||bone>8)return [x,y,z];
 const side=sign(x);
 const q=clamp((abs(x)-31.52)/halfWidth,-1,1);
 const f=max(.000001,1-q*q),e=abs(q)**5,a=pow(f,.709-.141*e),line=117.08+.26*side;
 if(bone===6){
  const dx=x-(side*centre+.103),dy=y-line-.72;
  const w=1-smooth(2.3,radius,hypot(dx,dy));
  x+=gaze*w;z+=.16*w-dx*gaze*w*.034
 }
 const bend=-.196+1.019*q+.156*sin(1.98*q)-.397*bell(q+.806,.207)+.309*bell(q-.643,.305);
 const roof=5.143-.767*q-.518*q*q+.076*side-1.658*bell(q+.788,.251)+.193*bell(q+.119,.373);
 const low=4.442+.869*q-.692*q*q+.283*bell(q-.246,.389)-.056*side;
 const hi=line+bend+roof*a,lo=line+bend-low*pow(f,.69-.097*e)+.213*bell(q-.802,.263)*a;
 const shut=lo+(hi-lo)*(.282+.078*q+.027*q*q),c=min(1,blink*1.061);
 if(bone===7){
  const travel=1-smooth(1.12,10.25,max(0,y-hi));
  y+=travel*c*(shut-hi-.105*a);z+=travel*a*c*(.406+.966*sin(c*Math.PI))
 }else if(bone===8){
  const travel=1-smooth(.82,9.78,max(0,lo-y));
  y+=travel*c*(shut-lo+.095*a);z+=travel*a*c*.556
 }else z-=a*c*(.517+.57*smooth(.62,.99,c));
 return [x,y,z]
}
function target(mesh,blink,gaze=0){
 const d=mesh.data,b=mesh.bones,m=mesh.types;
 const w=648,h=144,scale=6;
 const depth=new Float32Array(w*h).fill(-1e5),id=new Uint8Array(w*h);
 function vertex(at,bone){
  const [x,y,z]=pose(d[at]*1000,(d[at+1]-1.505)*1000,d[at+2]*1000,bone,blink,gaze);
  return [w/2+x*scale,h/2+(117.08-y+.039*(z-80))*scale,z]
 }
 for(let k=0,j=0;j<b.length;j+=3,k+=27){
  const bone=b[j];
  if(bone!==0&&(bone<5||bone>8)||bone===0&&m[j]!==1)continue;
  if(max(d[k+1],d[k+10],d[k+19])<1.604||min(d[k+1],d[k+10],d[k+19])>1.642)continue;
  const a=vertex(k,bone),u=vertex(k+9,bone),v=vertex(k+18,bone);
  const x0=max(0,floor(min(a[0],u[0],v[0]))),x1=min(w-1,ceil(max(a[0],u[0],v[0])));
  const y0=max(0,floor(min(a[1],u[1],v[1]))),y1=min(h-1,ceil(max(a[1],u[1],v[1])));
  const xx=u[0]-a[0],xy=u[1]-a[1],yx=v[0]-a[0],yy=v[1]-a[1],det=xx*yy-xy*yx;
  if(abs(det)<1e-10||x0>x1||y0>y1)continue;
  for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
   const dx=x+.5-a[0],dy=y+.5-a[1];
   const s=(dx*yy-dy*yx)/det,t=(dy*xx-dx*xy)/det;
   if(s<0||t<0||s+t>1)continue;
   const z=(1-s-t)*a[2]+s*u[2]+t*v[2],at=y*w+x;
   if(z>=depth[at]){depth[at]=z;id[at]=bone}
  }
 }
 const eyes=[0,1].map(()=>({white:0,iris:0,upper:0,lower:0}));
 for(let j=0;j<id.length;j++){
  const eye=eyes[+(j%w>=w/2)];
  if(id[j]===5)eye.white++;else if(id[j]===6)eye.iris++;
  else if(id[j]===7)eye.upper++;else if(id[j]===8)eye.lower++
 }
 return eyes
}
function validate(detail,frame){
 const sink=new Sink(340000);
 const character={...Profile.reference(3),style:0,frame,hair:frame?3:0,wear:frame?1:0};
 sink.bone=2;sink.material=3;
 make(sink,detail,character);
 assert.equal(sink.bone,2);assert.equal(sink.material,3);assert.equal(sink.uvFace,null);
 const b=sink.bones,d=sink.data,t=sink.types,u=sink.uvs;
 assert.equal(d.length,b.length*9);assert.equal(t.length,b.length);assert.equal(u.length,b.length*2);
 const counts=Array.from({length:5},()=>[0,0]);
 let errors=0,reverse=0,radiusError=0,triangles=0;
 for(let j=0,k=0;j<b.length;j+=3,k+=27){
  const f=b[j];if(f<5||f>9)continue;
  counts[f-5][+(d[k]>0)]++;triangles++;
  const ux=d[k+9]-d[k],uy=d[k+10]-d[k+1],uz=d[k+11]-d[k+2];
  const vx=d[k+18]-d[k],vy=d[k+19]-d[k+1],vz=d[k+20]-d[k+2];
  const nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx;
  if(!(nx*nx+ny*ny+nz*nz>1e-29))errors++;
  for(let i=0;i<3;i++){
   const a=k+9*i,x=d[a]*1000,y=(d[a+1]-1.505)*1000,z=d[a+2]*1000;
   const X=d[a+3],Y=d[a+4],Z=d[a+5],cx=(j+i)*2;
   if(nx*X+ny*Y+nz*Z<=0)reverse++;
   assert.ok(Number.isFinite(x+y+z)&&abs(hypot(X,Y,Z)-1)<.00001);
   assert.equal(b[j+i],f);assert.equal(t[j+i],t[j]);assert.ok(valid[f].includes(t[j]));
   if(f===5){assert.equal(u[cx],-2);assert.equal(u[cx+1],-2)}
   if(f===6){
    assert.ok(u[cx]>=0&&u[cx]<=1&&u[cx+1]>=0&&u[cx+1]<=1);
    const X0=x-(u[cx]-.5)*2*radius,Y0=y-(u[cx+1]-.5)*2*radius;
    radiusError=max(radiusError,abs(X0-sign(x)*centre-.103),abs(Y0-117.8-sign(x)*.26))
   }
  }
 }
 assert.equal(errors,0);assert.ok(reverse<=2,'Opposed eye normals');
 assert.ok(radiusError<.00016,'Iris UV drift '+radiusError);
 assert.ok(triangles<(detail>.74?50000:13000),'Eye budget '+triangles);
 for(const pair of counts)assert.ok(min(...pair)>250);
 const open=target(sink,.037),mid=target(sink,.5,.69),shut=target(sink,.954,-.61);
 for(let i=0;i<2;i++){
  const a=open[i],m=mid[i],c=shut[i],area=a.white+a.iris;
  const ratio=a.iris/area;
  assert.ok(area>4700&&area<9000,'Eye aperture '+area);
  assert.ok(ratio>.475&&ratio<.722,'Iris coverage '+ratio);
  assert.ok(m.iris>.17*a.iris&&m.iris<.76*a.iris,'Blink midpoint '+m.iris);
  assert.ok(c.iris+c.white<area*.005,'Globe visible after blink '+JSON.stringify(c));
  assert.ok(c.upper>area*.6&&c.lower>area*.36,'Collapsing upper or lower lid');
 }
 assert.ok(abs(open[0].iris-open[1].iris)<.05*open[0].iris,'Unbalanced gaze');
 console.log('PASS natural eyes, '+(detail>.74?'high':'low')+' / frame '+frame+', '+triangles+
  ' triangles. Iris fraction '+open.map(e=>(e.iris/(e.white+e.iris)).toFixed(3)).join(', ')+'.')
}
assert.match(expression,/trCoif\.y<\.5\?\.00679:/);
assert.match(expression,/floorLid/);
validate(.5,1);validate(1,0);

