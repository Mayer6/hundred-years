'use strict';
// One side of a 96 m run, local +X east from the centre line, +Z south.
// Rotate by PI for the west side, and change the variant across repeats.
// These original sketches describe a game streetscape, not a site survey.
function avenueWalls(kind,variant=0){
 return avenuePlan(kind,variant).map(({x,z,w,d,h})=>({x,z,w,d,h}))
}
function avenuePlan(kind,variant){
 const a=(variant|0)&3,out=[];
 const put=(type,x,z,w,d,h,q=0)=>out.push({type,x,z,w,d,h,q});
 if(kind==='avenue'){
  // Detached plantings leave the central avenue and the two side lanes
  // open. The two lines are offset so there is room to cross between them.
  for(let j=0;j<5;j++)put('tree',67.9+(j%2)*.81,-39.4+j*19.6+(a&1?1.1:-.7),
    .30,.30,9.4+((j+a*2)%3)*1.17,(a+j)%4);
  for(let j=0;j<4;j++)put('tree',46.52,-30+j*20.2+(a===1?2.1:a===3?-.88:.12),
    .27,.27,8.5+((j+a)%3)*.94,(a+j+1)%4);
  if(a===0||a===3)put('shelter',71.6,a===0?-27.7:26.5,2.26,4.42,5.72,a);
  else put('seat',71.45,a===1?13.4:-8.1,.42,2.7,.72,a);
  put('beacon',69.16,a&1?-9:9,.32,.32,4.48,a);
  put('stone',47.06,a%2?-19.6:19.8,.24,.24,1.12,a);
  return out
 }
 if(kind!=='market')throw RangeError('Expected avenue or market');
 // Each bay ends on a lane, not against an invisible collision rectangle.
 // The two clusters leave a through lane around the centre of this run.
 const patterns=[
  [-40,-27,-14,8,22,36],[-39,-26,-12,10,24,38],
  [-38,-24,-10,12,26,40],[-40,-26,-12,9,22,36]
 ];
 const sequence=patterns[a];
 for(let j=0;j<sequence.length;j++){
  const wide=((j+a)%3===0),loft=(j+2*a)%4===1;
  const x=16.4+(wide?1.16:0)+(a%2?.48:0),z=sequence[j];
  // Solid shop fronts begin at x=10.8 or further back. The arcade roof
  // projects above the path with a minimum clearance of two metres.
  put('shop',x,z,5.42,wide?6.1:5.72,loft?9.35:6.05,j);
 }
 put('tree',a&1?10.3:11.7,1.2*(a-1.4),.27,.27,8.15+a*.37,1+a%2);
 put('tree',21.8,.74*(a-1.3),.30,.30,9.25+a*.28,2+(a&1));
 put('beacon',8.87,a%2?-32.2:31.9,.23,.23,4.37,a);
 return out
}
function buildAvenueLife(g,kind,variant=0){
 const {sin,cos,PI,min,max,abs,hypot,imul,floor,sqrt}=Math,T=2*PI,side=[-1,1],v=variant&3;
 const items=avenuePlan(kind,v),market=kind==='market';
 let seed=imul(v+15,245371)^(market?0x26963d6:0x3909314);
 const random=()=>((seed=imul(seed,1664525)+1013904223>>>0)/4294967296);
 const choose=list=>list[floor(random()*list.length)];
 const hue=(s,t)=>{
  const n=parseInt(s.slice(1),16),d=Math.round(t),clamp=v=>max(0,min(255,v));
  return '#'+(0x1000000+(clamp((n>>16)+d)<<16)+(clamp((n>>8&255)+d)<<8)+clamp((n&255)+d)).toString(16).slice(1)
 };
 const wood='#855234',teak='#6f432c',dark='#48342a',iron='#3e4440',brass='#c49a55',red='#99402e',
  paper='#d5bd91',chalk='#d7b887',ash='#978976',tile='#48585b',eave='#37464b';
 const cloth=['#9a422f','#44645d','#af7240','#4e6471','#a54c3b','#738475','#ad904b','#884139'];
 const tri=(a,b,c,s)=>g.tri(a,b,c,s);
 const quad=(a,b,c,d,s)=>{tri(a,b,c,s);tri(a,c,d,s)};
 const plane=(x,z,w,d,y,c)=>quad([x-w/2,y,z-d/2],[x-w/2,y,z+d/2],[x+w/2,y,z+d/2],[x+w/2,y,z-d/2],c);
 const block=(x,y,z,w,h,d,c)=>g.box(x,y,z,w,h,d,c);
 // Solid block without a buried soffit. Side shades separate plaster,
 // eaves and exposed end grain at long viewing distances.
 function mass(x,b,z,w,h,d,c,cap=false){
  const a=w/2,l=d/2,t=b+h;
  const p=(s,k,y)=>[x+s*a,y,z+k*l];
  for(const s of side){
   quad(p(s,s,b),p(s,-s,b),p(s,-s,t),p(s,s,t),c);
   quad(p(-s,s,b),p(s,s,b),p(s,s,t),p(-s,s,t),hue(c,-7))
  }
  if(cap)plane(x,z,w,d,t,hue(c,7))
 }
 // Wall face towards the street (-X). A single visible return is enough
 // for an inlay fully seated on plaster.
 function face(x,y,z,w,h,c){
  quad([x,y-h/2,z-w/2],[x,y-h/2,z+w/2],[x,y+h/2,z+w/2],[x,y+h/2,z-w/2],c)
 }
 function jar(x,y,z,rows,n,c){
  for(let j=1;j<rows.length;j++){
   const point=(a,i)=>[x+sin(a)*rows[i][1],y+rows[i][0],z+cos(a)*rows[i][1]];
   for(let i=0;i<n;i++){
    const a=T*i/n,b=T*(i+1)/n;
    quad(point(a,j-1),point(b,j-1),point(b,j),point(a,j),typeof c==='string'?c:c[j-1])
   }
  }
 }
 function limb(p,q,w,t,c){
  const a=q[0]-p[0],b=q[1]-p[1],d=q[2]-p[2],l=hypot(a,b,d),m=hypot(a,b)||1;
  const u=[b/m,-a/m,0],r=[d*a/(l*m),d*b/(l*m),-m/l];
  const f=(o,v,k)=>o.map((x,j)=>x+v*(u[j]*cos(k*1.2566370614)+r[j]*sin(k*1.2566370614)));
  for(let k=0;k<5;k++)quad(f(p,w,k),f(p,w,k+1),f(q,t,k+1),f(q,t,k),hue(c,k%2*8-4))
 }
 // Layered foliage with open gaps through the outer sprays. A deliberately
 // low triangle count lets the full line read as a grove in long views.
 function crown(x,y,z,r,h,c,n=6){
  // Ellipsoidal crown with several radial belts and smooth normals. The
  // uneven lobes and small folded sprays break the polygonal skyline.
  const rings=[],normals=[],m=n+3,offset=T*random();
  for(const [v,w] of [[-.53,.60],[-.13,.95],[.33,.83],[.68,.43]]){
   const ring=[],ns=[];
   for(let j=0;j<m;j++){
    const t=T*j/m+offset,vary=.92+.16*random();
    const dx=w*vary*sin(t),dz=w*vary*cos(t),dy=v+.10*(random()-.5);
    ring.push([x+r*dx,y+h*dy,z+r*dz]);ns.push(unit([dx/r,dy/h,dz/r]));
   }rings.push(ring);normals.push(ns)
  }
  const low=[x-.07*r,y-.78*h,z],top=[x+.14*r,y+.88*h,z-.06*r];
  for(let j=0;j<m;j++){
   const k=(j+1)%m,C=hue(c,random()*11-5);
   g.smoothTri(low,rings[0][k],rings[0][j],hue(C,-11),[0,-1,0],normals[0][k],normals[0][j]);
   for(let i=0;i<rings.length-1;i++){
    g.smoothTri(rings[i][j],rings[i][k],rings[i+1][k],C,normals[i][j],normals[i][k],normals[i+1][k]);
    g.smoothTri(rings[i][j],rings[i+1][k],rings[i+1][j],C,normals[i][j],normals[i+1][k],normals[i+1][j]);
   }
   g.smoothTri(rings[3][j],rings[3][k],top,hue(C,6),normals[3][j],normals[3][k],[0,1,0]);
  }
  for(let j=0;j<(market?26:18);j++){
   const t=j*2.399963+offset,dy=2*(j+.5)/(market?26:18)-1,rim=sqrt(max(.02,1-dy*dy));
   const X=x+r*.87*rim*sin(t),Y=y+h*.67*dy,Z=z+r*.87*rim*cos(t),len=r*(.18+.15*random()),w=len*.30;
   const a=[X,Y,Z],b=[X+len*.55*sin(t)+w*cos(t),Y+.14*len,Z+len*.55*cos(t)-w*sin(t)],
    d=[X+len*.55*sin(t)-w*cos(t),Y-.08*len,Z+len*.55*cos(t)+w*sin(t)],tip=[X+len*sin(t),Y+len*.15*dy,Z+len*cos(t)];
   const tint=hue(c,random()*15-6);tri(a,b,tip,tint);tri(a,tip,d,hue(tint,-6))
  }
 }
 function tree({x,z,h,w,q}){
  const tone=choose(q===2?['#547550','#627b48','#627743']:['#748848','#748047','#66814d','#728948']);
  const bend=(random()-.5)*.39,P=[x+bend,h*.399,z+.09],Q=[x+.33*bend,h*.666,z-.18];
  limb([x,.025,z],P,w,.16,teak);limb(P,Q,.166,.095,wood);
  const n=market?5:4;
  for(let j=0;j<n;j++){
   const t=2.39996*j+v+.832*q;
   const r=h*.167*(.7+.52*random()),y=h*(.603+.186*j/n)+.29*random();
   const A=[x+r*sin(t),y,z+r*cos(t)];
   limb(j<n/2?P:Q,A,.089,.034,teak);
   const size=(market?.2:.192)*h;
   crown(...A,size,size*.73,hue(tone,2*j-3),5)
  }
  crown(x+bend,h*.824,z,.218*h,.176*h,hue(tone,8),6);
  const baseY=market?.022:.041;
  const radius=1.67+q*.105;
  for(let j=0;j<7;j++){
   const a=j*T/7,b=(j+1)*T/7;
   const p=t=>[x+radius*sin(t),baseY,z+radius*cos(t)];
   tri([x,baseY+.09,z],p(a),p(b),j%2?'#847849':'#897e55');
   const y=.32+.16*random(),px=x+.64*radius*sin(a),pz=z+.64*radius*cos(a);
   tri([px-.11,baseY,pz-.11],[px+.12,baseY,pz+.11],[px+.27,y,pz+.04],hue('#788344',random()*16))
  }
 }
 function pennant(x,z,h,col,sign,small=false){
  const length=small?1.45:2.22,w=small?.76:1.07;
  const p=(u,t)=>[x+.084*sin(4.6*t+u*5)+.084*t,h-t*length-.052*u,z+sign*(w*u+.086*t*t)];
  for(let j=0;j<5;j++){
   const t=j*.2,b=t+.2;
   for(const [l,r]of [[0,.14],[.14,.87],[.87,1]]){
    quad(p(l,t),p(r,t),p(r,b),p(l,b),j===4||l===0||r===1?hue(col,-16):col)
   }
  }
  for(const t of [.20,.57]){
   const t0=t-.105,t1=t+.105,q=(u,v)=>{const b=p(u,v);b[0]-=.023;return b};
   quad(q(.23,t),q(.5,t0),q(.78,t),q(.5,t1),t<.5?paper:brass)
  }
  for(let j=0;j<3;j++){
   const a=p(.30*j,1),b=p(.30*j+.28,1);
   tri(a,b,[b[0]+.12,b[1]-.21,b[2]-.04*sign],j%2?brass:col)
  }
 }
 function beacon({x,z,h}){
  mass(x,.012,z,.56,.29,.56,ash,true);
  mass(x,.301,z,.185,h-.48,.185,red,true);
  block(x,h-.3,z+.52,.112,.13,1.53,teak);
  mass(x,h-.22,z,.276,.191,.276,brass,true);
  pennant(x,z,h-.38,cloth[(v+3)%8],1)
 }
 // Long ridge parallel to the road. The raised corners and stepped ridge
 // distinguish a tiled roof from the cloth awning one level below it.
 function roof(x,z,y,W,D,height,tone){
  for(const s of side){
   const profile=(u,t)=>[x+s*W*(1-t),y+t*height+(1-t)*.43*u**4,z+(D-.61*t)*u];
   for(let k=0;k<6;k++){
    const a=k/3-1,b=(k+1)/3-1,L=profile(a,0),R=profile(b,0),M=profile(b,1),N=profile(a,1);
    if(s>0)quad(L,N,M,R,k%2?tone:hue(tone,5));
    else quad(L,R,M,N,k%2?tone:hue(tone,5));
    quad([L[0],L[1]-.151,L[2]],L,R,[R[0],R[1]-.151,R[2]],eave)
   }
   const A=profile(s,0),B=profile(s,1),C=[2*x-A[0],A[1],A[2]];
   tri(A,B,C,teak)
  }
  block(x,y+height+.081,z,.263,.173,2*D-.58,hue(tone,-13))
 }
 function shelter(o){
  const {x,z}=o;
  mass(x,.016,z,4.67,.217,8.97,ash,true);
  for(const s of side){
   for(const p of [-3.98,0,3.98])mass(x+1.932*s,.211,z+p,.205,3.83,.205,red);
   block(x+1.92*s,3.74,z,.34,.32,8.56,teak)
  }
  mass(x+1.18,.194,z,.64,.48,6.9,wood,true);
  mass(x+1.92,.191,z,.142,2.1,7.96,wood,true);
  for(let p=-3;p<=3;p++)face(x+1.839,1.46,z+p*.989,.837,1.28,paper);
  roof(x,z,4,3.04,5.06,1.57,tile)
 }
 function shop(o){
  const {x,z,h,d,q}=o,a=x-o.w,loft=h>8;
  const paint=cloth[[[4,0,1,7,2,3],[5,0,2,6,1,4],[3,2,5,1,0,6],[7,4,1,3,2,0]][v][q]];
  const wall=choose(['#ccaa7b','#d4b78e','#b59773','#b78e6c']);
  const painted=q%2?teak:red,edge=loft?6.91:3.86+.095*((q+v)%4);
  mass(x,.017,z,o.w*2,.39,d*2,ash,true);
  mass(x,.39,z,o.w*2-.09,edge-.29,d*2-.08,wall);
  mass(a+.031,.345,z,.155,3.31,d*2-.1,dark);
  // Lattice storefront and coarse side panels; internal lanes remain empty.
  for(let i=-2;i<=2;i++){
   const p=z+i*d*.38,w=d*.329;
   face(a-.052,1.936,p,w,2.692,i===0?'#412d20':i%2===0?'#a07a51':'#bd976d');
   if(i!==0){
    for(const t of [-.32,0,.32])face(a-.063,2.01,p+t*w,.053,2.25,dark);
    for(const t of [-.71,.67])face(a-.071,1.998+t,p,w,.064,teak)
   }
   if(loft){
    face(a+.039,5.261,p,w,2.4,iron);
    face(a+.032,5.311,p,w*.88,2.06,'#dac193');
    for(const t of [-.26,0,.26])face(a+.018,5.32,p+t*w,.061,2.15,teak)
   }
  }
  for(let k=-3;k<=3;k++)mass(a-.014,.36,z+k*d*.317,.188,edge-.345,.174,painted);
  for(const side of [-1,1]){
   const Z=z+side*d;
   for(const t of [-3,0,3])mass(x+t,.353,Z,.134,edge-.35,.159,teak);
   block(x,edge-.292,Z,10.601,.196,.166,red)
  }
  const ridged=loft?'#43565b':v&1?'#505d5e':'#536462';
  roof(x,z,edge,6.49,d+.45,loft?2.17:1.86,ridged);
  if(loft){
   block(a-.056,4.13,z,.22,.265,d*2+.08,red);
   block(a-.219,4.79,z,.216,.124,d*2+.05,teak);
   for(let j=-5;j<=5;j++)face(a-.332,4.46,z+j*.992,.088,.677,teak)
  }
  // Alternate short valances and deep sloping cloth. The front edge
  // remains overhead and leaves ample walking clearance below.
  const depth=q%2===0?2.225:1.39;
  for(let k=0;k<5;k++){
   const l=z-d+.28+k*(d*2-.56)/5,r=l+(d*2-.56)/5-.037;
   const c=k%3?hue(paint,(k%2)*8):hue(paint,-11);
   const e=[a-depth,3.09,l],f=[a-depth,3.09,r];
   quad([a-.14,3.71,l],[a-.14,3.71,r],f,e,c);
   quad(e,f,[a-depth,2.714,r-.084],[a-depth,2.714,l+.084],c);
   face(a-depth-.014,2.806,(l+r)*.5,r-l-.118,.046,'#d9b981')
  }
  for(const t of [-.76,.76]){
   const Z=z+t*d;
   g.beam([a-.136,2.21,Z],[a-depth,3.045,Z],.074,wood);
   if(q%2===1||t<0){
    jar(a-depth+.664,2.283,Z,[[0,.098],[.11,.231],[.413,.25],[.508,.095]],6,
       [dark,'#cb4b2c',brass]);
    mass(a-depth+.664,2.775,Z,.045,.604,.045,dark);
   }
  }
  if(q%2===0){
   block(a-1.166,4.116,z-d+.76,2.46,.119,.123,teak);
   pennant(a-2.256,z-d+.76,4.058,paint,1,true);
   // A narrow hanging sign edge-on to the facade, readable in silhouette
   // down the street. Both faces carry raised trim, not invented lettering.
   const Z=z+d-1.03;
   mass(a-1.147,3.354,Z,1.767,1.083,.096,hue(paint,-26),true);
   for(const t of side){
    const z0=Z+.051*t;
    const part=(u,y,w,h,c)=>quad([u-w/2,y-h/2,z0],[u+w/2,y-h/2,z0],
      [u+w/2,y+h/2,z0],[u-w/2,y+h/2,z0],c);
    for(const j of side){
     part(a-1.147,3.895+j*.434,1.66,.051,brass);
     part(a-1.147+j*.759,3.895,.043,.868,brass)
    }
    for(const j of [-1,0,1]){
     const x=a-1.147+j*.444;
     quad([x-.16,3.89,z0],[x,4.14,z0],[x+.16,3.89,z0],[x,3.64,z0],paper)
    }
   }
  }
 }
 function edgeLane(){
  // Match the 4.64 m gutter owned by the tower court. Walkable bridges
  // alternate with exposed water. Stone edges stay below walking height.
  plane(2.367,0,4.714,95.986,-.006,'#b8a07c');
  plane(7.751,0,5.425,95.984,-.005,'#c1a880');
  plane(4.64,0,.541,95.979,.004,'#66877e');
  for(const d of [-.293,.293])plane(4.64+d,0,.091,95.973,.012,'#8d8069');
  for(const z of [-30,0,30]){
   for(let q=-2;q<=2;q++)plane(4.64,z+.434*q,.972,.414,.028,'#a99e8b')
  }
  for(let i=-15;i<=15;i++){
   plane(5.32,3.024*i,.428,2.998,.015,i%3?'#b5a586':'#a69982')
  }
 }
 function canal(){
  // The standing road already has stones at 49/50 and a broad walk at
  // 50.5–63.5. A stepped lining sits just above that geometry.
  plane(49.5,0,.668,95.96,.012,'#5d7973');
  for(let j=-12;j<=12;j++){
   const z=j*3.79;
   for(const q of [-1,1])plane(49.5+.5*q,z,.347,3.765,.075,j%3?'#a8997a':'#b3a489');
   plane(49.5-.157,z+.052,.076,2.76,.019,j%4?'#86978a':'#738a7c');
   plane(65.177,z,.58,3.77,.077,j%3?'#8e816a':'#998d75')
  }
  for(const z of [-19.6,19.8])for(let k=-3;k<=3;k++){
   plane(49.5,z+k*.414,1.923,.39,.092,k%3?'#b0a383':'#988970')
  }
  for(let n=0;n<38;n++){
   const x=(n%2?66.9:47.02)+.57*(random()-.5),z=91*(random()-.5);
   const c=choose(['#788645','#768454','#8c9559']);
   for(const q of [-1,1]){
    const u=x+.09*q;
    tri([u-.06,.017,z+.053],[u+.06,.017,z],[u+.24*q,.21+.26*random(),z+.198],c)
   }
  }
 }
 const old=[g.material,g.bone,g.uvFace];
 try{
  g.material=0;g.bone=0;g.uvFace=null;
  if(market)edgeLane();else canal();
  for(const o of items){
   if(o.type==='shop')shop(o);
   else if(o.type==='shelter')shelter(o);
   else if(o.type==='tree')tree(o);
   else if(o.type==='beacon')beacon(o);
   else if(o.type==='stone'){
    mass(o.x,.013,o.z,.47,.255,.47,ash,true);mass(o.x,.266,o.z,.322,.82,.322,'#a19985',true);
    mass(o.x,1.08,o.z,.405,.079,.405,'#877962',true)
   }else if(o.type==='seat'){
    mass(o.x,.388,o.z,.75,.164,5.36,teak,true);
    for(const side of [-1,1])mass(o.x,.033,o.z+side*2.24,.52,.401,.401,ash)
   }
  }
 }finally{[g.material,g.bone,g.uvFace]=old}
}
