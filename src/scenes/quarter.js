'use strict';
// Shared, original street kits. A plot is 40 × 32 m. Local south is +Z,
// origin at ground level. Cache by kind and variant modulo four. Rendering
// and the collision list use the same placement code and no global RNG.
function buildQuarter(g,kind,variant=0){return changAnPlot(g,kind,variant)}
function quarterWalls(kind,variant=0){return changAnPlot(null,kind,variant)}
function changAnPlot(g,kind,variant){
 if(!['yard','shop','inn','grove','workshop'].includes(kind))throw new RangeError('Unknown plot: '+kind);
 const V=(Number(variant)|0)&3,flip=V&2?-1:1,store=kind==='shop';
 const {cos,sin,PI,min,max}=Math,TAU=PI*2,S=[-1,1],walls=[];
 const wood=['#845234','#915636','#795034','#935038'][V],bark='#54362a',oak='#a87242';
 const dark='#362d2a',screen='#9d835e',paper='#efd3a0',pale='#d6c9ac';
 const earth=['#e1c394','#dbbb8d','#e3c99c','#d7b98b'][V],base='#a9987d',stone='#817d6f';
 const brick='#8d5a40',red='#a64c32',gold='#d2a05b',lampRed='#cf623b';
 const dye=['#376b68','#a6622e','#4e697b','#a84832'][V],tint=['#77a29b','#dcac54','#8fb1ac','#d67b3e'][V];
 const clay=['#a4603a','#c58250','#785344','#8b6c4c'],tile=['#4c5756','#525b5b','#535e5f','#4a5352'][V];
 const rim='#37403f',slate='#67706b';
 // Integer quarter turns keep hard footprints bit-for-bit axis aligned.
 let ox=0,oz=0,C=1,F=0;
 function place(x,z,turn,fn){
  const save=[ox,oz,C,F],i=turn&3;
  ox=x;oz=z;C=[1,0,-1,0][i];F=[0,1,0,-1][i];
  fn();[ox,oz,C,F]=save
 }
 function wall(x,z,w,d,h){
  walls.push({x:ox+x*C+z*F,z:oz+z*C-x*F,w:(C?w:d)*.5,d:(C?d:w)*.5,h})
 }
 const p=(x,y,z)=>[ox+x*C+z*F,y,oz+z*C-x*F];
 const box=(x,y,z,w,h,d,c)=>g.box(...p(x,y,z),C?w:d,h,C?d:w,c);
 const quad=(a,b,c,d,col)=>{g.tri(a,b,c,col);g.tri(a,c,d,col)};
 function panel(x,y,z,w,h,col,s=1){
  const a=s*w/2,b=h/2;
  quad(p(x-a,y-b,z),p(x+a,y-b,z),p(x+a,y+b,z),p(x-a,y+b,z),col)
 }
 function diamond(x,y,z,w,h,col){
  quad(p(x-w,y,z),p(x,y-h,z),p(x+w,y,z),p(x,y+h,z),col)
 }
 // Solid masses with no buried face and optional top. Timber, masonry and
 // step courses share this helper, flatter detail is drawn as surface inlay.
 function mass(x,y,z,w,h,d,col,top=false){
  const a=w*.5,b=d*.5;
  const v=[p(x-a,y,z+b),p(x+a,y,z+b),p(x+a,y,z-b),p(x-a,y,z-b)];
  const u=v.map(q=>[q[0],q[1]+h,q[2]]);
  for(let i=0;i<4;i++){const j=(i+1)%4;quad(v[i],v[j],u[j],u[i],col)}
  if(top)quad(...u,col)
 }
 // Four interlocking eaves, sculpted corner lift, visible tile ends, dark
 // barge boards and a flared ridge. Large buildings add a second pitch band.
 function roof(y,w,d,rise,rich=false){
  if(!g)return;
  const a=w*.5,b=d*.5,r=max(.16,a-b*.91),lift=min(.56,d*.059,rise*.25);
  const thick=min(.20,d*.046);
  for(let f=0;f<4;f++){
   const side=f%2,n=side?(rich?4:2):rich?8:4;
   const at=(u,t,h=0)=>{
    const x=a-(a-r)*t,z=b*(1-t);
    const Y=y+rise*(.606*t+.394*t*t)+lift*(1-t)**1.37*u**4+h;
    return f===0?p(u*x,Y,z):f===1?p(x,Y,-u*z):f===2?p(-u*x,Y,-z):p(-x,Y,u*z)
   };
   for(let j=0;j<n;j++){
    const u=2*j/n-1,v=2*(j+1)/n-1;
    const color=[tile,slate,tile,tile][(j+V+f)%4];
    if(rich)quad(at(u,0),at(v,0),at(v,.48),at(u,.48),color);
    const t=rich?.48:0;
    g.tri(at(u,t),at(v,t),at(v,1),color);
    if(!side)g.tri(at(u,t),at(v,1),at(u,1),color);
    quad(at(u,0),at(u,0,-thick),at(v,0,-thick),at(v,0),rim);
    if(!side){
     // A row of shaded rafter tails under the rolled lip.
     quad(at(u,0,-thick),at(u,.21,-thick),at(v,.21,-thick),at(v,0,-thick),j%2?wood:bark);
     if(rich){
      // Follow the change in pitch; the upper tile runs fade into
      // the ridge, rather than ending abruptly halfway up the slope.
      const x=u+(v-u)*.51,dU=.083/a;
      for(const [a,b] of [[0,.48],[.48,1]]){
       quad(at(x-dU,a,.012),at(x,a,.071),at(x,b,.074),at(x-dU,b,.012),slate);
       quad(at(x,a,.071),at(x+dU,a,.012),at(x+dU,b,.012),at(x,b,.074),rim)
      }
      const start=at((u+v)*.5,0,-thick*.6),dx=C*.083,dz=-F*.083;
      const q=(j,k)=>[start[0]+j*dx+F*(f===0?.008:-.008),start[1]+k*.068,start[2]+j*dz+C*(f===0?.008:-.008)];
      quad(q(-1,0),q(0,-1),q(1,0),q(0,1),base)
     }
    }
   }
   if(rich){
    for(const [t,u] of [[0,.48],[.48,1]]){
     quad(at(1,t,.082),at(.951,t,.016),at(.951,u,.016),at(1,u,.082),slate)
    }
   }
  }
  box(0,y+rise+.046,0,2*r+.30,.16,.255,rim);
  for(const s of S){
   const at=(x,h,z)=>p(s*(r+x),y+rise+h,z);
   for(const f of S)quad(at(-.11,.021,.129*f),at(.217,.084,.129*f),at(.252,.492,.129*f),at(.067,.352,.129*f),slate);
   quad(at(.217,.084,-.129),at(.217,.084,.129),at(.252,.492,.129),at(.252,.492,-.129),rim)
  }
 }
 // A shared low-poly profile for jars, roof urns, hanging lamps, kiln and
 // bowls. Profiles are strictly increasing in height. Coordinates are local.
 function vessel(x,y,z,r,h,profile,color,n=6){
  let prev;
  for(const [t,w,col] of profile){
   const next=Array.from({length:n},(_,i)=>p(x+sin(TAU*(i+.5)/n)*r*w,y+h*t,z+cos(TAU*(i+.5)/n)*r*w));
   if(prev)for(let i=0;i<n;i++){const k=(i+1)%n;quad(prev[i],prev[k],next[k],next[i],col||color)}
   prev=next
  }
  for(let j=1;j<n-1;j++)g.tri(prev[0],prev[j],prev[j+1],color)
 }
 function lamp(x,y,z,r=.321){
  vessel(x,y-2.08*r,z,r,1.85*r,[[0,.59],[.18,.99],[.81,.99,lampRed],[1,.57]],red);
  panel(x,y-.93*r,z+.878*r,r*.242,.94*r,gold);
  panel(x,y-2.362*r,z,r*.194,.66*r,red);
  panel(x,y-.147*r,z,.138*r,.33*r,bark)
 }
 function front(y,z,w,h,n){
  const pitch=w/n;
  for(let j=0;j<n;j++){
   const x=(j+.5-n/2)*pitch,door=j===n>>1;
   const d=pitch*.784,a=h*(door?.846:.572),mid=y+h*(door?.441:.552);
   panel(x,mid,z+.013,d+.146,a+.188,bark);
   panel(x,mid,z+.024,d,a,door?wood:screen);
   if(door){
    panel(x,mid,z+.033,.119,a,dark);
    for(const f of S){
     panel(x+f*d*.241,mid+a*.141,z+.037,d*.368,a*.522,dark);
     panel(x+f*d*.241,mid-a*.274,z+.038,d*.365,a*.221,bark);
     diamond(x+f*d*.096,mid-.035,z+.045,.078,.081,gold)
    }
   }else{
    for(let q=-2;q<=2;q++)panel(x+d*q*.17,mid,z+.037,.065,a,bark);
    for(const q of [-.31,.28])panel(x,mid+q*a,z+.043,d,.059,bark);
    panel(x,mid-.5*a-.097,z+.071,d+.27,.119,wood)
   }
  }
 }
 function house(x,z,q,w,d,h,bays,detail=false){
  place(x,z,q,()=>{
   wall(0,0,w,d,h);
   if(!g)return;
   const u=d*.5;
   mass(0,0,0,w+.19,.412,d+.19,stone);
   mass(0,.403,0,w,h-.403,d,earth);
   front(.427,u,w-.461,h-.822,bays);
   for(const f of S){
    panel(0,h-.256,f*(u+.033),w+.12,.317,wood,f);
    panel(0,.786,f*(u+.037),w,.092,bark,f)
   }
   const n=detail?bays:2;
   for(let i=0;i<=n;i++){
    const cx=(i/n-.5)*(w-.344);
    mass(cx,.348,u+.09,.239,h-.442,.23,wood);
    if(detail){
     mass(cx,h-.482,u+.257,.59,.197,.508,red);
     panel(cx,h-.205,u+.521,.94,.161,dye)
    }
   }
   const rw=w+(detail?2.85:1.96),rd=d+(detail?2.39:1.88);
   roof(h+.047,rw,rd,min(d*.29,detail?2.73:1.98),detail)
  })
 }
 function fence(x,z,turn,n,height){
  place(x,z,turn,()=>{
   wall(0,0,n,.391,height+.169);
   if(!g)return;
   mass(0,.235,0,n,height-.235,.391,earth);
   mass(0,0,0,n+.022,.242,.462,stone);
   const m=max(1,roundDiv(n,7));
   for(let i=0;i<=m;i++)mass(n*(i/m-.5),0,0,.261,height+.047,.546,base);
   for(const f of S)quad(p(-n/2,height-.033,.399*f),p(n/2,height-.033,.399*f),
    p(n/2,height+.203,0),p(-n/2,height+.203,0),tile)
  })
 }
 function roundDiv(n,k){return Math.floor(n/k+.41)}
 function fenceLine(w,d,opening,height=2.52,back=true){
  if(back)fence(0,-d/2,0,w,height);
  for(const f of S){
   fence(f*w/2,0,1,d,height);
   if(opening<w)fence(f*(w+opening)/4,d/2,0,(w-opening)*.5,height)
  }
 }
 function gate(z,w,h){
  for(const f of S){
   wall(f*(w*.5+.16),z,.354,1.02,h);
   if(g)mass(f*(w*.5+.16),0,z,.354,h,1.02,wood)
  }
  if(!g)return;
  box(0,h+.122,z,w+.986,.285,.95,deepBrown);
  box(0,h+.341,z,w+1.47,.173,1.25,oak);
  place(0,z,0,()=>roof(h+.434,w+2.94,3.58,1.096));
  for(const f of S)lamp(f*(w*.5+.589),h+.25,z+.676,.278)
 }
 const deepBrown='#60372a';
 // The crown is several intersecting sloping fans with offset crests. Pink
 // plum blossom, white blossom, spring green and a darker evergreen alternate.
 function tree(x,z,h,flower=false,clumps=5){
  const r=h*.037;
  wall(x,z,2.1*r,2.1*r,h*.69);
  if(!g)return;
  const shade=flower?(V&1?['#ad7473','#cb8d83','#e8ae9b','#f2cab3']:['#909064','#bdad83','#dfcfa4','#efe5c6']):
    V&1?['#36503e','#526a42','#71864b','#8b9b58']:['#34554b','#426850','#607d4e','#829052'];
  const axis=(u,v,a)=>p(x+h*u,v*h,z+h*a);
  const top=axis(.037,.473,-.028);
  const root=[[-1,-1],[-1,1],[1,1],[1,-1]];
  for(let i=0;i<4;i++){
   const [a,b]=root[i],[c,d]=root[(i+1)%4];
   const base=(u,v)=>p(x+r*.79*u,0,z+r*.79*v);
   const tip=(u,v)=>p(x+h*.037+r*.58*u,h*.473,z-h*.028+r*.58*v);
   quad(base(a,b),base(c,d),tip(c,d),tip(a,b),bark)
  }
  const offset=.431*V+x*.22-z*.071;
  for(let j=0;j<clumps;j++){
   const a=j*2.396+offset,u=j?.177+.032*sin(j*8.2+V):.038,v=.687+(j?.056*sin(j*9+V):.148);
   const X=u*cos(a),Z=u*sin(a),size=.215+.026*cos(a+.77);
   const center=axis(X,v,Z);
   if(j<3)g.beam(top,center,r*(j?.64:.94),j===1?wood:bark);
   const pole=axis(X+.027,v+.132,Z-.021),foot=axis(X-.014,v-.127,Z+.021);
   // Curved rings with smooth tangent normals instead of the old five-sided
   // crowns. Very small sprays around the rim give real leaf-like outlines.
   const n=7,belts=[],normals=[];
   for(const [rise,spread] of [[-.079,.69],[.008,.98],[.084,.64]]){
    const ring=[],ns=[];
    for(let k=0;k<n;k++){
     const t=a+k*TAU/n,l=size*spread*(.94+.076*sin(a*9+k*1.84));
     ring.push(axis(X+l*cos(t),v+rise+.014*sin(k*4.36+a),Z+l*sin(t)));
     ns.push(unit([cos(t)*spread,rise/.135,sin(t)*spread]))
    }belts.push(ring);normals.push(ns)
   }
   for(let k=0;k<n;k++){
    const t=(k+1)%n,col=shade[1+(k+j)%2];
    g.smoothTri(belts[0][t],foot,belts[0][k],shade[0],normals[0][t],[0,-1,0],normals[0][k]);
    for(let m=0;m<2;m++){
     g.smoothTri(belts[m][k],belts[m+1][t],belts[m][t],col,normals[m][k],normals[m+1][t],normals[m][t]);
     g.smoothTri(belts[m][k],belts[m+1][k],belts[m+1][t],col,normals[m][k],normals[m+1][k],normals[m+1][t]);
    }
    g.smoothTri(belts[2][k],pole,belts[2][t],shade[2+(k+j)%2],normals[2][k],[0,1,0],normals[2][t]);
   }
   for(const k of [0,2,4,6]){
    const at=belts[1][k],w=h*(flower?.025:.035),t=a+k*TAU/n;
    g.tri(at,[at[0]+w*cos(t)+w*.31*sin(t),at[1]+w*.40,at[2]+w*sin(t)-w*.31*cos(t)],
     [at[0]+2*w*cos(t),at[1]+w*.2,at[2]+2*w*sin(t)],flower?'#f4e4b7':shade[3]);
   }
  }
 }
 function banner(x,z,h,colour,live=false){
  if(!g)return;
  mass(x,0,z,.096,h,.096,bark);
  box(x+.531,h-.132,z,1.35,.078,.083,wood);
  const a=(u,v)=>p(x+.09+.99*u+.083*sin(v*5),h-.178-v*2.32,z+.039+.164*v*u+.074*sin(3*u+v*3));
  for(let i=0;i<3;i++){
   const t=i/3,u=(i+1)/3;
   quad(a(.087,t),a(.087,u),a(1,u),a(1,t),colour);
   quad(a(0,t),a(0,u),a(.087,u),a(.087,t),gold)
  }
  const m=(u,v)=>{const q=a(u,v);q[0]+=F*.049;q[2]+=C*.049;return q};
  quad(m(.53,.13),m(.209,.269),m(.53,.416),m(.857,.269),paper);
  for(const v of [.593,.698,.804]){
   const q=m(.54,v);
   const dp=(dx,dy)=>[q[0]+C*dx,q[1]+dy,q[2]-F*dx];
   quad(dp(-.218,-.042),dp(.225,-.042),dp(.225,.042),dp(-.218,.042),live?tint:paper)
  }
  g.tri(a(0,1),a(.5,1.095),a(1,1),colour)
 }
 function bench(x,z,w){
  wall(x,z,w,.66,.59);
  if(!g)return;
  box(x,.538,z,w,.109,.677,wood);
  for(const s of S)mass(x+s*(w*.5-.23),0,z,.26,.485,.49,bark)
 }
 function awning(x,z,w,cloth){
  for(const s of S)wall(x+s*(w*.5-.157),z+1.73,.143,.143,3.15);
  if(!g)return;
  const colour=cloth,trim=paper;
  const at=(u,v)=>{
   const t=2*u-1;
   return p(x+w*(u-.5),3.82-.775*v-.178*sin(v*PI)-.14*(1-t*t),z-1.48+3.36*v)
  };
  for(let j=0;j<7;j++){
   const u=j/7,v=(j+1)/7,m=(u+v)/2,col=j%2?colour:trim;
   for(const k of [0,.5])quad(at(u,k),at(u,k+.5),at(v,k+.5),at(v,k),col);
   const drop=(u,y)=>{const a=at(u,1);a[1]-=y;return a};
   quad(at(u,1),drop(u,.253),drop(v,.253),at(v,1),col);
   g.tri(drop(u,.253),drop(m,.397),drop(v,.253),col)
  }
  for(const s of S){
   const t=x+s*(w*.5-.157);
   mass(t,0,z+1.73,.143,3.15,.143,wood);
   g.beam(p(t,2.32,z+1.73),p(t,3.135,z+.97),.098,bark)
  }
  box(x,3.017,z+1.73,w+.19,.127,.151,wood)
 }
 function stall(x,z,w,v){
  wall(x,z,w,1.099,1.098);
  if(!g)return;
  mass(x,0,z,w,1.025,1.099,wood);
  box(x,1.011,z,w+.20,.137,1.188,oak);
  for(let k=0;k<4;k++){
   const u=x+(k-1.5)*w*.244;
   panel(u,.546,z+.556,w*.21,.71,bark);
   panel(u,.546,z+.57,w*.197,.634,wood);
   if(v===0){
    const col=[dye,'#b96442','#aba25c','#965050'][k];
    box(u,1.15,z,w*.20,.169,1.085,col);
    panel(u,.824,z+.608,w*.20,.759,col);
    for(const h of [.516,.624])panel(u,h,z+.612,w*.20,.041,linen);
    diamond(u,.846,z+.615,.122,.121,paper)
   }else if(v===1){
    vessel(u,1.076,z,.472,.37,[[0,.71],[.79,.96],[1,1,oak]],'#946539',7);
    const c=['#c07c21','#b8502f','#b9ac60','#81503b'][k];
    for(let i=0;i<7;i++){
     const a=TAU*i/7,b=TAU*(i+1)/7;
     g.tri(p(u+.457*sin(a),1.462,z+.451*cos(a)),p(u+.457*sin(b),1.462,z+.451*cos(b)),p(u-.041,1.697,z-.031),c)
    }
   }else if(v===2){
    const tint=k===2?'#6a8072':clay[k];
    vessel(u,1.08,z,.344,.663+.135*(k%2),[[0,.686],[.44,1],[.748,.904],[.94,.511],[1,.613,oak]],tint,5);
    panel(u,1.394,z+.306,.18,.043,paper)
   }else{
    box(u,1.143,z,w*.207,.126,.855,k%2?clay[0]:oak);
    for(const sign of S){
     const X=u+.221*sign;
     vessel(X,1.212,z,.232,.297,[[0,.939],[.5,1],[1,.46]],k%2?'#e3bf75':'#e8d3a0',4)
    }
   }
  }
 }
 const linen='#edce99';
 function courtyard(){
  fenceLine(36.3,26.2,4.35);
  gate(13.10,4.35,3.39);
  house(0,-7.86,0,22.64,7.22,4.67,5,true);
  for(const s of S)house(s*13.428,2.77,s<0?1:3,11.78,5.48,3.84,3);
  // Two portico steps and a solitary flowering tree mark the inner axis.
  tree(5.87*flip,4.24,6.41,true);
  bench(5.81*flip,6.74,3.38);
  if(!g)return;
  for(const j of [0,1])mass(0,0,-3.37-j*.502,5.56-.616*j,.192*(j+1),.55,pale,true);
  for(const f of S)lamp(f*2.27,4.36,-3.712,.341)
 }
 function marketHouse(){
  fenceLine(36.3,26,36.3,2.25);
  house(0,3.55,0,26.4,9.64,4.58,7,true);
  const colour=V===0?'#487874':V===1?'#bd7331':V===2?'#466c70':'#b55233';
  for(const side of S){
   const x=side*6.21;
   awning(x,9.758,8.27,colour);
   stall(x,10.311,6.77,V)
  }
  tree(-15.57*flip,-2.87,6.22,false,4);
  if(g){
   banner(-12.36*flip,10.74,4.12,colour);
   for(const f of S)lamp(f*1.692,4.18,8.896,.356);
   for(const f of S){
    panel(11.44*f,2.612,8.542,1.868,2.44,dye);
    diamond(11.44*f,2.667,8.554,.582,.667,paper);
    diamond(11.44*f,2.667,8.57,.419,.483,colour);
    for(const v of [-.939,.939])panel(11.44*f,2.612+v,8.557,1.838,.046,oak)
   }
   // Narrow lintel plaque with a patterned centre, no invented lettering.
   box(0,3.684,8.653,3.235,.694,.124,bark);
   panel(0,3.684,8.723,3.119,.585,tint);
   for(let k=-1;k<=1;k++)diamond(.75*k,3.684,8.74,.205,.224,paper)
  }
 }
 function inn(){
  fenceLine(36,26.4,36,2.13);
  const w=23.84,d=9.32,z=1.15;
  house(0,z,0,w,d,4.178,5);
  const top=8.637;
  // Behind the first eave stands a quieter, inset row of guest rooms.
  if(g){
   place(0,z,0,()=>{
    mass(0,4.42,0,w-3.51,top-4.42,d-2.39,earth);
    front(5.19,(d-2.39)*.5,w-3.93,3.04,5);
    roof(top,w+1.52,d+1.13,2.68,true)
   });
   const railZ=z+d*.5+.093;
   box(0,5.11,railZ-.581,w-.45,.284,1.974,wood);
   box(0,5.89,railZ+.364,w-.362,.111,.141,red);
   box(0,5.387,railZ+.364,w-.342,.109,.162,dye);
   for(let i=-5;i<=5;i++){
    const x=i*2.261,tall=(i+5)%2===0;
    mass(x,5.22,railZ+.364,tall?.207:.105,tall?3.32:.74,tall?.195:.114,tall?red:oak);
    if(tall){
     mass(x,8.191,railZ+.325,.616,.206,.457,wood);
     box(x,8.557,railZ+.031,.228,.26,1.226,wood)
    }
   }
   for(const s of S)lamp(s*2.281,8.218,railZ+.746,.374)
  }
  for(const s of S){
   bench(s*6.7,8.97,4.37);
   wall(s*11.29,6.55,.341,.327,5.16);
   if(g)mass(s*11.29,0,6.55,.341,5.16,.327,red)
  }
  tree(14.71*flip,-5.87,6.83);
  if(g){
   banner(-12.52*flip,8.95,4.708,dye,true);
   awningDecor();
   for(const s of S)lamp(s*2.14,3.96,6.531)
  }
  function awningDecor(){
   const Z=z+d*.5+.31;
   for(let i=0;i<5;i++){
    const x=(i-2)*1.285;
    panel(x,3.108,Z,1.237,1.353,i%2?dye:tint);
    panel(x,2.61,Z+.019,1.192,.074,paper);
    diamond(x,3.196,Z+.023,.25,.238,paper)
   }
  }
 }
 function grove(){
  fenceLine(36,26.2,6.88,1.84);
  const center=-7.98*flip;
  for(const [x,z,h] of [[12,-7.4,7.531],[10,4.04,6.311],[5.37,-4.68,5.096],[-14,6.28,6.886],[-1.07,-9.34,6.65]])tree(x*flip,z,h,true,5);
  tree(-14.7*flip,-6.37,6.503,false,4);
  const z=-4.75;
  for(const a of S)for(const f of S){
   wall(center+a*2.417,z+f*2.136,.273,.273,3.85);
   if(g){
    mass(center+a*2.417,0,z+f*2.136,.273,3.84,.273,wood);
    mass(center+a*2.417,3.417,z+f*2.136,.681,.231,.447,red)
   }
  }
  if(g){
   place(center,z,0,()=>roof(3.92,7.88,7.051,2.077,true));
   for(const s of S)box(center,3.684,z+s*2.136,5.817,.22,.254,dye);
   lamp(center,3.647,z+2.31,.309)
  }
  bench(center,z-1.48,4.257);
  bench(8.87*flip,7.34,4.742);
  bench(-8.43*flip,7.34,4.742);
  if(g)for(let j=0;j<3;j++)for(const s of S){
   const x=s*(6.3+j*1.671),z=9.06+.362*sin(j*4+s);
   vessel(x,0,z,.46,.49,[[0,.63],[.82,1],[1,.931,oak]],clay[(V+j)%4],5);
   for(let i=0;i<6;i++){
    const theta=i*TAU/6;
    g.tri(p(x-.054,.397,z-.026),p(x+.092,.483,z+.028),
     p(x+.513*cos(theta),.761+.251*sin(theta*3.35),z+.497*sin(theta)),i%2?'#6a8f58':'#578057')
   }
  }
 }
 function workshop(){
  fenceLine(36,26,14.7,2.28);
  house(0,-6.88,0,22.4,8.046,4.684,5,true);
  house(-13.853*flip,3.26,flip===1?1:3,9.916,5.276,3.93,3);
  tree(11.51*flip,8.74,5.63,false,4);
  if(V%2){
   // Freestanding textile frame and three weathering lengths of cloth.
   wall(7.08*flip,2.34,6.49,1.573,3.322);
   if(g)place(7.08*flip,2.34,0,()=>{
    for(const f of S){
     mass(f*3.12,0,0,.192,3.351,.211,wood);
     g.beam(p(f*3.12,2.199,0),p(f*3.12,.094,.746),.149,bark);
     box(0,f===-1?3.144:.399,0,6.635,.153,.152,oak)
    }
    for(let j=-1;j<=1;j++){
     const a=1.852*j;
     const c=[dye,'#ba7143','#637e76'][j+1];
     panel(a,1.984,.1,1.672,2.447,c);
     for(const t of [1.02,1.13,2.949])panel(a,t,.116,1.68,.061,paper);
     for(const t of [1.62,2.336]){
      diamond(a,t,.123,.386,.281,tint);diamond(a,t,.131,.25,.167,c)
     }
    }
   });
   bench(-3.65*flip,6.8,3.82)
  }else{
   // Rounded clay kiln with a blue-black firing mouth and an offset flue.
   const x=7.44*flip,z=2.51;
   wall(x,z,5.016,5.016,4.64);
   if(g){
    vessel(x,0,z,2.673,3.711,[[0,.987],[.178,1],[.628,.788],[.871,.532],[1,.266]],brick,10);
    vessel(x,3.508,z,.73,1.43,[[0,1],[.92,.88],[1,.968,bark]],clay[2],7);
    panel(x,.52,z+2.674,1.396,1.04,dark);
    for(let i=0;i<8;i++){
     const a=i*PI/8,b=(i+1)*PI/8;
     const arch=(v,r)=>p(x+r*cos(v),1.032+r*sin(v),z+2.695);
     g.tri(p(x,1.022,z+2.696),arch(a,.707),arch(b,.707),dark);
     quad(arch(a,.705),arch(b,.705),arch(b,.98),arch(a,.98),i%2?clay[2]:clay[0])
    }
    for(const s of S)box(x+s*.837,.523,z+2.601,.272,1.046,.246,clay[0])
   }
  }
  const workX=-6.52*flip;
  wall(workX,2.29,5.24,1.27,.981);
  if(g){
   mass(workX,0,2.29,5.24,.841,1.27,wood);
   box(workX,.892,2.29,5.423,.11,1.46,oak);
   for(let i=0;i<4;i++){
    const x=workX+(i-1.5)*1.237;
    if(V%2){
     box(x,1.091,2.3,.85,.224,.993,i%2?paper:tint);
     box(x,1.283,2.29,.832,.152,.892,i%2?dye:paper)
    }else vessel(x,.947,2.29,.411,.747+.124*(i%2),[[0,.64],[.536,1],[.836,.587],[1,.632]],clay[i])
   }
   lamp(-2.15,4.288,-2.42,.336);
   banner(-9.435*flip,9.92,4.026,dye)
  }
 }
 const attributes=g&&[g.material,g.bone,g.uvFace];
 try{
  if(g){g.material=0;g.bone=0;g.uvFace=null}
  if(kind==='yard')courtyard();
  else if(store)marketHouse();
  else if(kind==='inn')inn();
  else if(kind==='grove')grove();
  else workshop()
 }finally{if(g)[g.material,g.bone,g.uvFace]=attributes}
 return walls
}
