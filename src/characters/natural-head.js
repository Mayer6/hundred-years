'use strict';
// New portrait surface with continuous eyelids and a separate wetline. Control points are in millimetres,
// with the chin as the origin; only the geometry sink uses world metres.
// 1 skin, 4 anodised metal, 5 hair, 6 eyes, 7 lips, 8 brow/lashes,
// 9 luminous trim, 10 rubber. Hair charts run from root to tip along V.
function buildNaturalHead(g,detail=1,appearance=null){
 const high=detail>.74,L=(n,m)=>high?n:m;
 const {hypot,sqrt,sin,cos,PI,min,max,abs,exp,pow,atan2,floor}=Math,T=2*PI;
 const previous=g.material,oldUV=g.uvFace,oldBone=g.bone,skin='#edc1af';
 // GPU channels: 5 sclera, 6 iris & glints, 7/8 upper/lower lids,
 // 9 brows and 10 lips. The underlying cranium is fixed.
 g.bone=0;
 let seed=3093151;
 const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 const sat=(n,l=0,h=1)=>min(h,max(l,n)),mix=(a,b,t)=>a+(b-a)*t;
 const smooth=(a,b,n)=>{const t=sat((n-a)/(b-a));return t*t*(3-2*t)};
 const sq=x=>x*x,bell=(x,d)=>{const q=sq(x/d);return q>14?0:exp(-q)};
 const rgb=(r,g,b)=>'#'+(0x1000000+(sat(r+.5,0,255)|0)*65536+(sat(g+.5,0,255)|0)*256+(sat(b+.5,0,255)|0)).toString(16).slice(1);
 function tint(a,b,t){
  const x=parseInt(a.slice(1),16),y=parseInt(b.slice(1),16);
  return rgb(mix(x>>16,y>>16,t),mix(x>>8&255,y>>8&255,t),mix(x&255,y&255,t))
 }
 const lighten=(a,t)=>tint(a,t>0?'#fff3df':'#170e15',abs(t));
 const diff=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
 const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
 const unit=v=>{const n=hypot(...v)||1;return [v[0]/n,v[1]/n,v[2]/n]};
 const at=(v,a,b)=>[v[0]+a[0]*b,v[1]+a[1]*b,v[2]+a[2]*b];
 // Smooth chart patches with shared tangents, independent capability
 // fallback and analytic per-corner normals on sharp returns.
 function patch(n,m,material,fn,flip=false,wrap=false,relax=null){
  g.material=material;
  const k=wrap?n:n+1,N=(m+1)*k,points=Array(N),colors=Array(N),normal=Array(N),charts=Array(N);
  for(let j=0,a=0;j<=m;j++)for(let i=0;i<k;i++,a++){
   const v=fn(i/n,j/m,i,j);
   const jawLift=material===1||material===6||material===7||material===8?
    8.73*(1-smooth(5,65,v[1]))*smooth(-59,30,v[2]):0;
   points[a]=[v[0]*.001,1.505+(v[1]+jawLift)*.001,v[2]*.001];
   colors[a]=v[3];
   if(v.length>5)charts[a]=[sat(v[4]),sat(v[5])]
  }
  for(let j=0,a=0;j<=m;j++)for(let i=0;i<k;i++,a++){
   const ix=j*k;
   const du=diff(points[ix+(wrap?(i+1)%k:min(k-1,i+1))],points[ix+(wrap?(i+k-1)%k:max(0,i-1))]);
   const dv=diff(points[a+(j<m?k:0)],points[a-(j?k:0)]);
   const axis=unit(flip?cross(dv,du):cross(du,dv));
   normal[a]=relax?relax(axis,i/n,j/m,points[a]):axis;
  }
  function face(a,b,c){
   if(flip)[b,c]=[c,b];
   const A=points[a],B=points[b],C=points[c];
   const geom=cross(diff(B,A),diff(C,A));
   const na=dot(normal[a],geom)>0?normal[a]:unit(geom),nb=dot(normal[b],geom)>0?normal[b]:unit(geom),nc=dot(normal[c],geom)>0?normal[c]:unit(geom);
   const ta=charts[a],tb=charts[b],tc=charts[c];
   g.uvFace=ta&&tb&&tc?[ta[0],ta[1],tb[0],tb[1],tc[0],tc[1]]:null;
   if(g.shadedTri)g.shadedTri(A,B,C,colors[a],colors[b],colors[c],na,nb,nc);
   else if(g.smoothTri)g.smoothTri(A,B,C,colors[a],na,nb,nc);
   else g.tri(A,B,C,colors[a]);
  }
  for(let j=0;j<m;j++)for(let i=0;i<n;i++){
   const a=j*k+i,b=j*k+(i+1)%k;
   face(a,b,b+k);face(a,b+k,a+k);
  }
  g.uvFace=null
 }
 function egg(x,y,z,w,h,d,c,mat,n,m){
  patch(n,m,mat,(u,v)=>{
   const a=T*u,b=(PI-.033)*(v-.5);
   return [x+sin(a)*cos(b)*w,y+sin(b)*h,z+cos(a)*cos(b)*d,c]
  },false,true)
 }
 function curve(rows,t){
  const l=rows.length-1,f=sat(t)*l,i=min(l-1,floor(f)),v=f-i;
  const a=rows[max(0,i-1)],b=rows[i],c=rows[i+1],d=rows[min(l,i+2)];
  return b.map((n,j)=>mix(n,c[j],v*v*(3-2*v))+.5*v*(1-v)*((c[j]-a[j])*(1-v)-(d[j]-n)*v))
 }
 // Section heights and breadths in millimetres. The front and the back
 // taper independently where the submental plane meets the neck.
 const profile=[
  [0,.35,.64,58.86],[.5,7.23,7.39,57.28],[1.8,13.11,16.55,52.29],
  [4,17.94,25.31,46.94],[7,22.39,34.29,40.46],[11,27.44,43.71,33.03],
  [16,32.32,52.62,25.31],[22,37.27,61.43,17.04],[30,43.34,70.51,9.11],
  [38,48.52,77.85,2.47],[49,54.91,83.71,-2.32],[61,59.35,88.31,-5.63],
  [74,64.11,92.47,-8.57],[86,67.92,95.26,-11.14],[100,70.81,98.45,-13.22],
  [111,71.58,99.13,-13.71],[121,71.44,99.57,-13.82],[134,71.1,100.08,-13.45],
  [146,71.72,101.5,-12.92],[160,72.05,101.4,-12.94],[171,71.01,99.83,-13.94],
  [183,67.75,94.81,-14.98],[194,63.34,87.65,-16.15],[203,57.15,77.75,-18.43],
  [211,47.41,63.92,-20.54],[217,36.17,48.76,-22.74],[221,22.17,29.81,-23.11],
  [222.8,8.41,11.39,-23.21],[223.2,.78,1.26,-23.22]
 ];
 // Cache common horizontal rings without quantising either the dermal
 // highlights or the lip and lid boundaries.
 const sections=new Map();
 function section(h){
  h=sat(h,0,223.2);
  const saved=sections.get(h);if(saved)return saved;
  let i=0;while(i<profile.length-2&&h>profile[i+1][0])i++;
  const a=profile[max(i-1,0)],b=profile[i],c=profile[i+1],d=profile[min(i+2,profile.length-1)];
  const k=c[0]-b[0],f=(h-b[0])/k,u=1-f;
  const sample=j=>mix(b[j],c[j],f*f*(3-2*f))+k*f*u*(u*(c[j]-a[j])/(c[0]-a[0])-f*(d[j]-b[j])/(d[0]-b[0]));
  const row=[sample(1),sample(2),sample(3)];if(sections.size<8192)sections.set(h,row);
  return row
 }
 const eyeX=31.52,eyeY=117.08,eyeW=16.18;
 const level=x=>eyeY+.26*sat(x/25,-1,1),lipY=49.42;
 // A narrow septum expands into the lower cartilages. The membrane
 // below the alar rim recedes into the same skin, without a floating cap.
 const ridgeProfile=[
  [61,.0,3.26],[64,.28,3.42],[66,1.07,3.73],[68,3.18,3.99],
  [70,6.156,4.57],[72,9.14,5.84],[74,12.053,7.37],[76,14.762,8.631],
  [79,17.187,9.403],[81.62,17.896,9.702],[84,17.416,9.628],[88,15.376,9.207],
  [96,12.208,8.913],[104,9.723,9.027],[112,6.911,9.674],[120,5.047,10.608],
  [125,4.16,11.47],[132,2.17,12.42],[141,0,13.48]
 ];
 const ridgeCache=new Map();
 function dorsal(h){
  const hit=ridgeCache.get(h);if(hit)return hit;
  let i=0;
  while(i<ridgeProfile.length-2&&h>ridgeProfile[i+1][0])i++;
  const a=ridgeProfile[max(i-1,0)],b=ridgeProfile[i],c=ridgeProfile[i+1],d=ridgeProfile[min(i+2,ridgeProfile.length-1)];
  const k=c[0]-b[0],f=sat((h-b[0])/k),u=1-f;
  const sample=j=>mix(b[j],c[j],f*f*(3-2*f))+k*f*u*(u*(c[j]-a[j])/(c[0]-a[0])-f*(d[j]-b[j])/(d[0]-b[0]));
  const data=[sample(1),sample(2)];if(ridgeCache.size<1600)ridgeCache.set(h,data);return data
 }
 function nostril(x,h){
  const s=sat(x/5,-1,1),a=abs(x-.24);
  const q=(a-7.686+.141*s)/3.133;
  const y=72.346+.094*s-.529*q-.716*q*q+.149*q*q*q;
  const v=(h-y)/(1.043+.174*sat(q,-1,1));
  return q*q+v*v
 }
 const mouthW=23.851;
 function lips(t){
  const f=min(1,abs(t)),cusp=bell(f-.282,.182),edge=max(0,1-f*f);
  const wing=.047+.953*edge**.675;
  // Each half of the lip turns into the cheek at a slightly different
  // angle. The central tubercle descends between the two lower pillows.
  const split=lipY+1.065*f**2.32+.243*t-.621*bell(t+.047,.245)+.227*cusp
   -.533*bell(f-.746,.221)+.189*t*edge+.092*bell(t-.381,.249);
  const upper=wing*(6.681+1.092*cusp-.142*bell(f,.178)+.104*smooth(.473,.873,f));
  const lower=wing*(8.628+.849*bell(f-.251,.373)-.164*bell(t,.183)-1.066*smooth(.49,.918,f));
  return {split,upper,lower,wing,edge}
 }
 function relief(x,h){
  if(h>190)return 0;
  const ax=abs(x),s=sat(x/8,-1,1),E=ax-eyeX,Y=h-level(x);
  // Orbital fat pads, malar eminence and a very shallow tear trough.
  const arch=bell(E+.91,21.42)*bell(Y-18.764-.28*s,13.56);
  const cheek=bell(ax-40.616-.54*s,21.47)*bell(h-93.364+.107*(ax-42),19.455);
  const orbit=2.643*arch+1.191*bell(x,14.9)*bell(h-135,16.2)
   -3.89*bell(E+4.27,20.551)*bell(Y+.37,15.296)+.98*bell(E-18.44,12.38)*bell(Y-.42,13.21)
   +.47*bell(E+13.6,8.42)*bell(Y-1.1,8.6)
   +.802*bell(E-1.214,14.76)*bell(Y+8.87-.079*E,5.346)
   -.271*bell(E+5.431,13.01)*bell(Y+12.456-.091*(E+3),4.784)
   -1.87*bell(ax-63,13.7)*bell(h-130,23.1);
  const malar=6.31*cheek+3.774*bell(ax-32.33,22.8)*bell(h-73.26+.19*(ax-34),22.69)
    +1.13*bell(ax-53.71,16.79)*bell(h-101.31-.151*(ax-48),17)
    -1.56*bell(ax-48,14.7)*bell(h-60.71-.24*(ax-44),19.42)
    -.561*bell(ax-16.51-.37*(71-h),4.1)*bell(h-59.809,15.394)
    +.621*bell(ax-27.31-.118*(57-h),7.93)*bell(h-54.11,11.34);
  let nose=0;
  if(ax<48&&h>=60&&h<142){
   const mid=x-.32*bell(h-83,24),an=abs(mid),y=h-.15*s,fold=an-10.48;
   const [d,w]=dorsal(y);
   const r=nostril(x,h);
   nose=d*bell(mid,w)+.67*bell(an-3.612,3.462)*bell(y-80.745,5.246)
    +5.893*bell(fold,4.631)*bell(y-76.238,5.392)
    +1.14*bell(fold-.36,6.88)*bell(y-79.91,8.34)
    -1.099*bell(fold-5.842+.137*(y-75),3.245)*bell(y-75.947,5.971)
    -.674*bell(fold+2.257,2.872)*bell(y-82.414,6.043)
    -.64*bell(an-5.71,6.71)*bell(y-110.91,11.36)
    -.438*bell(an-10.04,4.37)*bell(y-70.16,1.42+1.03*smooth(6,14,an));
   if(r<6.25)nose+=-.651*(1-smooth(.0,1.915,r))+.133*bell(r-1.79,.92);
  }
  const k=h-lipY-.18*s;
  const perioral=5.36*bell(x,26.824)*bell(k-2.408,17.848)
    -.689*bell(x-.16,3.13)*bell(h-61.214,6.989)
    +.537*bell(ax-4.091-.093*(61-h),2.396)*bell(h-61.35,6.792)
    -1.081*bell(ax-23.636,4.028)*bell(k-.811,4.257)
    -1.023*bell(x,15.56)*bell(k+12.687,5.782)
    +3.48*bell(x-.52,19.79)*bell(h-18.901,14.713)
    +.81*bell(ax-21.62,7.69)*bell(h-37.12-.24*(ax-21),9.13);
  return orbit+malar+nose+perioral+.32*x/54*bell(h-87,64)
 }
 const facePower=h=>.859-.207*bell(h-118.5,24.1)-.054*bell(h-87.4,15.6);
 const front=(x,h)=>{
  const [w,d,z]=section(h),c=sqrt(max(.000001,1-sq(x/w)));
  return z+d*c**facePower(h)+relief(x,h)*c
 };
 // A per-vertex albedo field keeps highlights in the material pass.
 // Darker tones sit at the alar inset, lip corners and under the jaw.
 function color(x,h,a=0){
  const ax=abs(x),E=ax-eyeX,Y=h-level(x),c=cos(a),light=sat(c);
  const cheek=bell(ax-41.8,22.3)*bell(h-93.45+.117*(ax-37),17.8);
  const warmth=.218*cheek+.107*bell(x,12.6)*bell(h-79.68,10.29)
   +.239*bell(x,22.984)*bell(h-lipY,8.617)+.091*bell(E+3.2,21.61)*bell(Y+2.94,15.71);
  const hollow=.096*bell(E-.21,21.18)*bell(Y-2.63,11.61)
   +.058*bell(E+12.67,8.61)*bell(Y+6.54,8.91)
   +.052*bell(ax-14.69-.135*(74-h),3.58)*bell(h-74.85,6.52)
   +.048*bell(x,13.23)*bell(h-70.31,5.13)
   +.061*bell(x,13.084)*bell(h-37.981,4.19)+.143*bell(ax-22.517,3.673)*bell(h-50.641,3.29)
   +.048*bell(ax-50,14.3)*bell(h-55.3+.24*(ax-50),23.8);
  const glow=.043*bell(x,40.6)*bell(h-158,24.1)+.046*bell(x,6.21)*bell(h-84.21,12.4)
    +.053*bell(ax-39.16,18.1)*bell(h-98+.1*(ax-35),11);
  const under=.126*bell(h-.83,12.9)+.064*(1-light)*bell(h-17.6,16.01);
  const coverage=.11*smooth(137,173,h)+.203*smooth(50,73,ax)*smooth(78,148,h);
  let dye=tint(skin,'#b94848',light*warmth);
  dye=tint(dye,'#995f64',.077*light*bell(E+1.71,18.11)*bell(Y+9.43-.122*E,5.67));
  dye=lighten(dye,light*(glow-hollow)-.051*(1-light)-under-coverage);
  if(ax<19&&h>64&&h<81&&c>.5){
   const r=nostril(x,h);
   dye=tint(dye,'#aa6359',.101*bell(r-1.31,1.216));
   dye=tint(dye,'#612d29',.526*(1-smooth(.034,1.819,r)))
  }
  return dye
 }

 // Eyelids, globe, iris and orbital rim, in the face's local millimetres.
 // Inner canthus q=-1, temporal canthus q=+1. A single aperture is shared
 // by globe, tear meniscus and lid. Each side has independent hair streams.
 for(const side of [-1,1]){
  const line=eyeY+.26*side,cx=side*(eyeX-.57)+.103,cy=line+.45,R=6.12;
  const width=.925*eyeW;
  // The upper arc crests just nasal to centre, and the bottom arc is
  // gathered towards the temple. No straight line across either canthus.
  const horizon=q=>line-.196+1.019*q+.156*sin(1.98*q)-.397*bell(q+.806,.207)+.309*bell(q-.643,.305);
  function eye(q){
   const f=max(.000001,1-q*q),arc=pow(f,.709-.141*pow(abs(q),5));
   const x=side*(eyeX+q*width),guide=horizon(q);
   const roof=5.143-.767*q-.518*q*q+.076*side-1.658*bell(q+.788,.251)+.193*bell(q+.119,.373);
   const floor=4.442+.869*q-.692*q*q+.283*bell(q-.246,.389)-.056*side;
   const hi=guide+roof*arc,lo=guide-floor*pow(f,.69-.097*pow(abs(q),5))+.213*bell(q-.802,.263)*arc;
   return {x,hi,lo,arc,guide}
  }
  // Local curvature turns the cornea towards the viewer while the sclera
  // tucks under both canthi. No normal is forced to face the camera.
  function globe(x,h){
   const q=(x*side-eyeX)/width,dx=(x-cx)*side,dy=h-cy;
   const apex=front(x,line)+.156+.724*(1-q*q)+2.753*bell(dx,11.934)+1.013*bell(dx,8.438);
   const cornea=.302*dx*bell(dx,10.784)*bell(dy,12.9);
   const sphere=apex+cornea-.0346*sq(dy-.713*q)-.0027*sq(dx)*sq(dy/8);
   const shell=front(x,h)+.176,delta=sphere-shell;
   return shell+.5*(delta+sqrt(delta*delta+.084))
  }
  const rim=L(58,25);
  const knot=u=>.99959*sin((u-.5)*PI);
  const blendNormal=(n,m,t)=>unit([mix(n[0],m[0],t),mix(n[1],m[1],t),mix(n[2],m[2],t)]);
  const faceNormal=(x,y)=>unit([front(x-.45,y)-front(x+.45,y),front(x,y-.45)-front(x,y+.45),.9]);
  const optical=(n,u,v,p)=>{
   const x=(p[0]*1e3-cx),y=(p[1]-1.505)*1e3-cy;
   const lens=unit([x/12.33,y/12.63,1]);
   return blendNormal(n,lens,(1-smooth(2.1,14.9,abs(x)))*.745)
  };
  g.bone=5;
  patch(rim,L(16,7),6,(u,v)=>{
   const q=knot(u),e=eye(q),h=mix(e.lo,e.hi,v);
   const height=max(.23,e.hi-e.lo),top=(1-v)*height,bottom=v*height;
   const veil=.192*bell(top,2.812)+.197*bell(top,1.036)+.153*bell(bottom,.904);
   const cast=.075+.156*smooth(.243,1,v)+.111*sq(1-v)+.184*sq(q)+veil;
   const red=.993*bell(q+.907,.234)+.739*bell(q-.902,.268);
   const warmth=sat(red+.048*sq(2*v-1)+.28*bell(bottom,.63)+.1*bell(top,.97));
   const ivory=tint('#e4ddd8','#b57971',warmth);
   return [e.x,h,globe(e.x,h)-.105*sq(2*v-1),lighten(ivory,-cast)]
  },side<0,false,optical);
  // The clipped disc uses a continuous radial chart in world millimetres.
  // Its iris and pupil remain co-centred while the actor shifts her gaze.
  g.bone=6;
  patch(L(52,23),L(31,12),6,(u,v)=>{
   const dx=sin((u-.5)*PI)*R*.9996,x=cx+dx;
   const p=eye((side*x-eyeX)/width),k=sqrt(max(.0001,R*R-dx*dx));
   const bottom=sat(cy-k,p.lo,p.hi-.0012),top=sat(cy+k,bottom+.001,p.hi);
   const h=mix(bottom,top,v),dy=h-cy,r=hypot(dx,dy)/R,a=atan2(dy,dx);
   const lower=smooth(-.57,.86,-dy/R);
   const irisRay=sin(a*37.8+sin(a*7)+r*3.3)+cos(17*a-2*r)*.61+sin(71*a+sin(21*a)+r)*.27;
   const collarette=bell(r-.519+.023*sin(a*11),.066);
   const inner=sat(.16+.478*lower+.146*collarette+.079*irisRay);
   let iris=tint('#231a1b','#754932',inner);
   iris=tint(iris,'#241b21',smooth(.742,.948,r)*.93);
   iris=tint('#140f16',iris,smooth(.449,.501,r));
   iris=lighten(iris,-.255*smooth(.18,.859,dy/R)-.337*bell(p.hi-h,1.449)-.126*bell(h-p.lo,.71));
   const border=smooth(.938,1,r)*.258;
   iris=tint(iris,'#9b7763',border);
   return [x,h,globe(x,h)+.14+.071*(1-r*r),iris,.5+dx/(2*R),.5+dy/(2*R)]
  },false,false,optical);
  patch(L(20,10),L(13,6),6,(u,v)=>{
   const a=sin((u-.5)*PI)*.9998,dx=a*2.617,dy=(v*2-1)*sqrt(1-a*a)*2.634;
   const x=cx+dx,h=cy+dy;
   return [x,h,globe(x,h)+.24-.0032*(dx*dx+dy*dy),'#140f15',.5+dx/(2*R),.5+dy/(2*R)]
  },false,false,optical);
  for(const upper of [false,true]){
   g.bone=upper?7:8;
   const dir=upper?1:-1,flip=(side<0)!==(!upper);
   function lid(q,v){
    const e=eye(q),arc=pow(max(.000001,1-q*q),.56);
    const x=e.x+side*(q<0?3.93:7.91)*sq(q)*q*v;
    const y=upper?e.hi:e.lo;
    const span=(upper?14.164:14.12)*(.046+.954*arc);
    const h=y+dir*span*v;
    const z0=front(e.x,y),origin=globe(e.x,y)-z0;
    const lidDepth=(upper?1.006:.517)*arc+.119;
    const upperCrease=.241+.037*q+.005*side-.149*bell(q+.721,.359);
    const corner=1-smooth(.725,.993,abs(q));
    const rimFat=(upper?.712:.273)*bell(v-(upper?.102:.185),upper?.109:.241);
    const fold=upper?.438*bell(v-upperCrease,.051)*smooth(-.918,-.483,q):
     .089*bell(v-.407,.177);
    const reflection=upper?.192*bell(v-.377,.151):.041*bell(v-.174,.181);
    const muscle=arc*(rimFat+reflection-fold)*(.46+.54*corner);
    const depth=mix(origin+lidDepth,-.193,smooth(.004,upper?.783:.964,v))+muscle;
    const z=front(x,h)+depth;
    // Blend the edge back onto the same albedo and normal field as the
    // cheek. A subtle gradient replaces a solid dark outline.
    const a=orbitalAngle(x,h),base=color(x,h,a);
    const warm=upper?.381*bell(v-.116,.431):.214*bell(v-.027,.163);
    const lining=upper?.249*bell(v,.155):.121*bell(v-.032,.084);
    const plane=upper?.127*bell(v-upperCrease,.052)*smooth(-.938,-.476,q):.017*bell(v-.391,.168);
    const highlight=upper?.042*bell(v-.351,.152):.039*bell(v-.169,.144);
    const shadowWing=.247*bell(q-.682,.396)*bell(v,.369);
    const pigment=tint(base,upper?'#774746':'#a4695e',
     arc*warm+shadowWing*(.44+.56*arc));
    const c=lighten(pigment,(highlight-plane-lining)*arc-.027*bell(q+.83,.23)*bell(v,.416));
    return [x,h,z,c,.5+x/192,(h+15)/277]
   }
   patch(rim,L(27,11),1,(u,v)=>lid(knot(u),v),flip,false,(n,u,v,p)=>{
    const x=p[0]*1e3,y=(p[1]-1.505)*1e3;
    const end=max(smooth(upper?.267:.213,.781,v),smooth(.599,.911,abs(knot(u))));
    return blendNormal(n,faceNormal(x,y),mix(upper?.171:.533,1,end))
   });
   // A rolled lid returns towards the globe. The lower waterline uses a
   // warm, narrow ridge and a broken, pale reflection along its upper edge.
   patch(rim,L(6,3),1,(u,v)=>{
    const q=knot(u),p=lid(q,0),arc=pow(max(.000001,1-q*q),.53);
    const y=p[1]-dir*((upper?1.097:.843)*arc+.027)*(1-v);
    const radius=(upper?.527:.352)*arc+.045;
    const z=p[2]-.571*(1-v)+radius*sin(v*PI)*.76;
    const wet=bell(v-.63,.207)*(.13+.824*bell(q-.04,.513))*(.77+.19*sin(17*q)+.072*sin(37*q));
    let c=upper?tint('#42242a','#855755',v):tint('#975557','#d79280',v);
    if(!upper)c=tint(c,'#fff4e0',wet*.661);
    c=tint(c,p[3],smooth(.81,1,v)*.78);
    return [p[0],y,z,c,.5+p[0]/192,(y+15)/277]
   },flip);
   // The shadow of the upper lid wraps back over the wet surface. Narrow,
   // slightly irregular pigmentation extends from the lash bed into skin.
   patch(rim,L(5,3),8,(u,v)=>{
    const q=knot(u),p=lid(q,0),area=pow(max(.00001,1-q*q),.594);
    const thickness=upper?.038+(1.789+1.193*q+.227*q*q)*area:.024+.36*area*(1+.781*q);
    const reach=upper?.38*v*pow(smooth(.52,.978,q),2)*area:0;
    const y=p[1]+dir*(thickness*v-(upper?.849:.175)*area);
    const x=p[0]+side*reach;
    const z=p[2]+.141+.124*sin(PI*v)+front(x,y)-front(p[0],p[1]);
    const fade=sat((upper?.031:.237)+.805*pow(v,2)+.616*bell(q+.964,.295)+.115*sq(q));
    return [x,y,z,tint(upper?'#24171a':'#7f4c42',p[3],fade)]
   },flip);
   if(upper)patch(L(16,8),L(5,3),8,(u,v)=>{
    const q=.644+.354*u,p=lid(q,0);
    const tail=smooth(0,1,u);
    const width=.558*pow(sin(PI*u),.693)+.007;
    const x=p[0]+side*2.213*tail;
    const h=p[1]+.147+.504*tail+.487*sin(PI*u)+(v-.5)*2*width;
    const z=front(x,h)+(p[2]-front(p[0],p[1]))*(1-.667*tail)+.438;
    const fill=.122+.628*pow(abs(2*v-1),3)+.55*tail;
    return [x,h,z,tint('#38252a',p[3],sat(fill))]
   },side<0);
   // The roots follow the curvature of the lid. Neighbouring lashes share
   // a tangent, with small crossing groups and irregular length and taper.
   seed=359831+(upper?82971:12931)+side*1903;
   const groups=upper?L(27,16):L(14,8);
   for(let j=0;j<groups;j++){
    const lane=(j+.247+.456*rand())/groups;
    const root=mix(upper?-.799:-.458,.956,lane);
    const curl=rand(),cluster=rand(),rose=rand();
    const count=high?(upper?3+(rand()>.56?1:0):1+(rand()>.55?1:0)):upper?2:1;
    for(let k=0;k<count;k++){
     const order=(k+.24+.47*rand())/count-.5;
     const q=sat(root+order*(upper?.078:.065),-.95,.987);
     const p=lid(q,.0021),splay=smooth(-.5,.97,q),mixed=.34+.66*smooth(-.864,.491,q);
     const length=(upper?6.119:2.621)*(.601+.218*curl+.297*rand())*mixed*(1-.259*abs(order));
     const dx=length*(-.165+.776*splay+.183*rand()-.372*order);
     const lift=upper?.101+.094*rand()+.097*rose:.321+.188*cluster;
     const radius=(upper?.294:.159)*(.62+.51*rand())*(.83+.17*splay);
     const base=upper?tint('#211719','#50352d',.163+.341*rand()):tint('#83534c','#b3826c',.39*rand());
     const lean=upper?.271+.117*rand():.09+.094*rand();
     patch(1,L(7,4),8,(u,v)=>{
      const w=(u-.5)*radius*(1-.976*v*v);
      const x=p[0]+side*(v*dx+.171*length*order*sin(v*PI)+w);
      const h=p[1]+dir*(v*length*(lift+lean*v)-.133+.209*v*order-w*.14);
      const z=p[2]+.283+length*v*(.854-.397*v)+.17*(front(x,h)-front(p[0],p[1]));
      return [x,h,z,tint(base,p[3],(upper?.154:.39)*v*v)]
     },flip)
    }
   }
  }
  // A low relief band under the lower lid catches strips of sky in the
  // close portrait. The ends disappear into the pigmented waterline.
  g.bone=8;
  patch(L(45,21),L(3,2),8,(u,v)=>{
   const q=mix(-.818,.807,u),e=eye(q);
   const arc=pow(max(.000001,1-q*q),.53);
   const t=.441+.219*v;
   const h=e.lo+(.843*arc+.027)*(1-t);
   const z=globe(e.x,e.lo)+.517*arc+.119+.273*arc*bell(.185,.241)-.571*(1-t)+
    (.352*arc+.045)*sin(t*PI)*.76+.081;
   const weight=.691*pow(max(.0001,sin(PI*u)),.57)*sin(PI*v)*(.553+.295*sin(q*15)+.15*cos(q*34));
   return [e.x,h,z,tint('#aa736e','#faeddd',weight)]
  },side>0);
  // Thin medial crescent follows the actual opening instead of a clipped
  // pink triangle on top of the eyeball.
  g.bone=8;
  patch(L(14,7),L(8,4),1,(u,v)=>{
   const q=mix(-.999,-.791-.047*sin(PI*v)+.073*(1-v),u),p=eye(q);
   const h=mix(p.lo,p.hi,v),elevation=sin(PI*v)*sin(PI*u);
   const ridge=bell(v-(.308+.251*u),.165)*bell(u-.348,.245);
   const flesh=tint('#7f4944','#bb786d',sat(.27+.44*elevation+.13*v));
   const tinting=tint(flesh,'#cea291',.061+.37*ridge+.076*v);
   const edge=globe(p.x,h)-.105*sq(2*v-1);
   return [p.x,h,edge+.096+.071*elevation+.106*ridge-.23*u*u,tinting]
  },side<0);
  // Hair strokes are grown from a soft skin field. Inner strands turn up,
  // then arch laterally and converge along a low, feathered tail.
  g.bone=9;
  const arch=q=>{
   const t=(q+1)*.5,x=side*(eyeX+q*22.247+.862);
   const arc=pow(max(.0001,sin(PI*t)),.759);
   const y=line+13.37+.228*side+.249*q+2.763*arc+.731*sin(PI*(2*t-.903))-1.341*smooth(.689,.996,t);
   const half=(2.839-.248*q)*(.331+.669*pow(max(.00001,sin(PI*t)),.403))*(1-.918*smooth(.698,.998,t));
   return [x,y,half]
  };
  const browColor=(x,h)=>color(x,h,orbitalAngle(x,h));
  patch(L(44,22),L(10,5),1,(u,v)=>{
   const [x,y,w]=arch(2*u-1);
   const h=y+w*(2*v-1)+.083*sin(5*u+v)+.056*sin(72*u+v*6);
   const pigment=pow(sat(sin(PI*v)),.977)*(.637+.19*bell(u-.567,.338))*
    (.038+.962*smooth(.005,.218,u))*(1-.731*smooth(.871,1,u));
   const z=front(x,h)+.147+.189*sin(v*PI)-.144*sq(2*v-1)-.171*bell(u,.079);
   return [x,h,z,tint(browColor(x,h),'#281919',pigment),.5+x/192,(h+15)/277]
  },side<0,false,(n,u,v,p)=>blendNormal(n,faceNormal(1000*p[0],1000*(p[1]-1.505)),.876));
  seed=1843639+side*9301;
  const hairCount=L(229,68);
  for(let j=0;j<hairCount;j++){
   const start=.967*pow((j+.791*rand())/hairCount,1.013),layer=rand(),h=rand();
   const slope=1-smooth(.053,.309,start);
   const travel=.029+.121*rand()*(1-.621*slope);
   const length=.206+.193*rand()+.151*slope;
   const width=(.132+.184*rand())*(.76+.24*smooth(.0,.247,start));
   const tone=tint('#251a1c','#71514f',.071+.603*rand());
   patch(1,L(5,3),8,(a,b)=>{
    const t=min(.9986,start+b*travel/Math.max(1,travel/(.999-start)));
    const [x,y,w]=arch(2*t-1);
    const phi=(layer-.512)*1.454+length*(2*b-1)*(slope*.661+.383-layer*.581)+(.103+.127*h)*sin(PI*b);
    const z=y+phi*w+(a-.5)*width*(1-.943*b);
    const fade=.032+.094*h+.37*pow(b,2)+.218*bell(b,.157)+.298*bell(t,.175);
    return [x,z,front(x,z)+.417+.069*sin(PI*b),tint(tone,browColor(x,z),sat(fade))]
   },side<0)
  }
  g.bone=0;
 }
 function orbitalAngle(x,h){
  return Math.asin(sat(x/section(h)[0],-.999,.999))
 }
 g.bone=10;
 // The vermilion, nostril recesses and facial planes share one vertex
 // field. Staggered lip rows meet along a shallow, continuous wet seam.
 // This avoids a second glossy shell sitting above the upper lip.
 {
  const half=L(120,40),nx=2*half,inner=L(42,15),aLip=Math.asin(mouthW/section(lipY)[0]);
  const lower=L(13,6),crease=L(6,3),upper=L(13,6);
  const angles=Array.from({length:nx},(_,i)=>{
   const m=i-half,s=Math.sign(m),side=abs(m),u=m/inner,f=side/inner;
   const q=max(0,(side-inner)/(half-inner));
   // The tiny radial grid near the nose broadens progressively towards
   // the ear. Most of the back of the skull sits inside the hair mass.
   const a=side<=inner?Math.asin(u*mouthW/section(lipY)[0]):
      s*(aLip+(PI-aLip)*q*(.41+.59*q));
   const t=sat(u,-1,1),{split,lower:lo,upper:hi,wing,edge}=lips(t);
   const outside=smooth(0,.286,abs(a)-aLip);
   const low=mix(split-lo,41.2,outside),high=mix(split+hi,55.7,outside);
   const bottom=mix(split-(.546+.257*bell(t,.283))*wing,48.92,outside),top=mix(split+.503*wing,50.06,outside);
   return {a,s,t,low,high,top,bottom,wing,edge,outside}
  });
  const rings=[];
  const heights=high?[0,.5,1.25,2,3,4,5.36,7,9,11,13,15,17,19,21,23,25,27,29,31,33]:
    [0,.64,1.97,4,7,11,15,19,23,28,33];
  for(const h of heights)rings.push({h});
  const segment=(n,k)=>{for(let j=1;j<=n;j++)rings.push({k,v:j/n})};
  segment(L(7,3),-2);
  const start=rings.length-1;
  segment(lower,-1);segment(crease,0);segment(upper,1);
  const end=rings.length-1;
  segment(L(7,3),2);
  // Tighten the grid around the alar rim and nose tip where the depth
  // changes fastest. The remaining rings follow broad cheek curvature.
  const range=(l,h,n)=>{for(let k=1;k<=n;k++)rings.push({h:mix(l,h,k/n)})};
  range(63,68,L(6,3));range(68,77,L(21,8));range(77,88,L(12,5));range(88,107,L(12,5));
  range(107,134,L(18,8));range(134,186,L(17,7));range(186,217,L(10,5));
  for(const h of high?[219,220.7,221.53,222.29,222.77,223.2]:[220.7,222.29,223.2])rings.push({h});
  function point(i,j){
   const {a,s,t,low,high,top,bottom,wing,edge,outside}=angles[i];
   const {k,v}=rings[j];
   const h=k===-2?mix(33,low,v):k===-1?mix(low,bottom,v):k===0?mix(bottom,top,v):
    k===1?mix(top,high,v):k===2?mix(high,63,v):rings[j].h;
   const [w,d,z]=section(h);
   let angle=a;
   if(abs(a)<aLip+.287&&h>24&&h<84){
    const active=smooth(24,39,h)*(1-smooth(58,84,h));
    const adjust=Math.asin(sat(mouthW*t/w,-.94,.94))-Math.asin(mouthW*t/section(lipY)[0]);
    angle+=adjust*(1-outside)*active
   }
   const c=cos(angle),x=w*sin(angle);
   let y=h+smooth(.29,13.1,h)*(1-smooth(-.52,.775,c))*(5.78*bell(h-15.07,25.9));
   let depth=z+(c>0?d*pow(c,facePower(h))+relief(x,h)*c:d*c);
   let dye=color(x,h,angle);
   const lipRow=j>=start&&j<=end&&abs(i-half)<=inner;
   const lipV=k===-1?.456*v:k===0?.456+.088*v:k===1?.544+.456*v:0;
   if(lipRow){
    const corner=1-smooth(.704,1,abs(t)),panel=smooth(.0,.224,edge);
    const exposure=.668*wing+.332*panel;
    const taper=1-smooth(.607,1,abs(t));
    const curve=k===-1?1-v:k===1?v:k===0?0:1;
    const mouth=smooth(.0,.724,1-curve);
    const peak=k===1?1.76+.608*bell(t,.211)+.216*bell(abs(t)-.344,.188):
     1.64+.413*bell(abs(t)-.216,.247);
    const innerFold=k===0?
     1.127-.852*sq(sin(v*PI))+.138*sq(2*v-1):
     1.265*(1-smooth(.0,.951,curve));
    const mound=k===0?0:peak*pow(max(0,sin(PI*curve**.879)),1.627)*(.963+.079*curve);
    const striae=(.014*sin(64*t+.531*curve+sin(8.2*t))+.0095*sin(107*t-3.1*curve))*
     sin(PI*curve)*corner;
    depth+=(innerFold+mound+striae)*exposure*taper;
    // The neutral expression leaves a narrow dark seam with extra width
    // beneath the upper tubercle. Colour falls back into the skin at the rim.
    const claret=tint('#88403e','#b84949',.173+.571*(1-abs(t)));
    const lowerHue=tint('#bb6060','#e19590',.31+.451*bell(curve-.502,.41)*corner);
    const upperHue=tint(claret,'#db8279',.3+.219*bell(curve-.511,.419));
    const vermilion=k===0?tint('#55201d','#9a4245',.37+.494*sq(2*v-1)):k===1?upperHue:lowerHue;
    const seams=k===0?.041:.078*bell(curve,.151)+.086*sq(t);
    const glaze=k===-1?.103*bell(curve-.456,.118)*bell(t+.051,.428):0;
    const lipTone=lighten(vermilion,glaze-seams+.047*striae);
    const blend=(.61+.219*corner+.123*bell(curve,.16))*mouth*(1-smooth(.724,1,abs(t)));
    dye=tint(dye,lipTone,blend)
   }
   // Match the shared jaw transform used by the eyelid and brow grids.
   y+=6.48*(1-smooth(9,55,depth))*bell(h,19.38);
   y+=8.73*(1-smooth(5,65,y))*smooth(-59,30,depth);
   return {p:[x*.001,1.505+y*.001,depth*.001],dye,skinUV:[sat(.5+x/192),sat((h+15)/277)],
    lipUV:[.5+.5*t,sat(lipV)]}
  }
  function strip(j){
   const row=[];
   for(let i=0;i<nx;i++)row.push(point(i,j));
   return row
  }
  function emit(a,b,c,mouth){
   const uv=mouth?'lipUV':'skinUV';
   g.bone=mouth?10:0;g.material=mouth?7:1;
   g.uvFace=[a[uv][0],a[uv][1],b[uv][0],b[uv][1],c[uv][0],c[uv][1]];
   const geom=cross(diff(b.p,a.p),diff(c.p,a.p));
   const ma=dot(a.n,geom)>0?a.n:unit(geom),mb=dot(b.n,geom)>0?b.n:unit(geom),mc=dot(c.n,geom)>0?c.n:unit(geom);
   if(g.shadedTri)g.shadedTri(a.p,b.p,c.p,a.dye,b.dye,c.dye,ma,mb,mc);
   else if(g.smoothTri)g.smoothTri(a.p,b.p,c.p,a.dye,ma,mb,mc);
   else g.tri(a.p,b.p,c.p,a.dye)
  }
  // Only three rings of construction memory, including the two neighbours
  // for smooth tangents across material boundaries and the back seam.
  let prev=null,cur=strip(0);
  for(let j=0;j<rings.length;j++){
   const next=j<rings.length-1?strip(j+1):null;
   for(let i=0;i<nx;i++){
    const du=diff(cur[(i+1)%nx].p,cur[(i+nx-1)%nx].p);
    const dv=diff((next||cur)[i].p,(prev||cur)[i].p);
    cur[i].n=unit(cross(du,dv))
   }
   if(prev)for(let i=0;i<nx;i++){
    const k=(i+1)%nx,mouth=j>start&&j<=end&&i>=half-inner&&i<half+inner;
    emit(prev[i],prev[k],cur[k],mouth);emit(prev[i],cur[k],cur[i],mouth)
   }
   prev=cur;cur=next
  }
 }
 g.bone=0;g.uvFace=null;

 // Black layered shag. The cap follows the skull under a brushed,
 // off-centre part. Opaque lock centres use material 5. The tips have
 // fine tapered filaments plus feathered cards (11). U is across each
 // bundle, V follows the actual growing direction from root to tip.
 const ink='#111218';
 if(appearance?.hair===3)buildCroppedHair(g,detail,appearance);
 else{
  const hairProfile=[
   [-73,89,63,-71],[-56,89,69,-63],[-34,88.1,79,-53],[-12,84.4,85,-43],
   [12,81.3,91.4,-30.6],[36,79.8,93.8,-22.1],[56,78.1,95.1,-16.4],
   [79,76.26,98.7,-13.53],[100,76,103.6,-13.73],[124,76.3,105.22,-14.78],
   [143,77.4,106.69,-14.6],[158,78.21,107.4,-14.96],
   [170,77.48,106.2,-15.82],[181,75.1,102.65,-16.74],[194,70.1,95.9,-17.91],
   [205,63.2,84.9,-19.64],[213,55.87,74.24,-20.53],[219,47.36,62.49,-21.75],
   [224,36.34,48.21,-22.47],[227,26.31,35.36,-23.1],[229,18.22,23.43,-23.43],
   [230,10.35,13.81,-23.7],[230.52,4.14,5.5,-23.78],[230.64,.58,.82,-23.87]
  ];
  const band=!appearance||!!appearance.audio;
  const sideSign=x=>x<0?-1:1;
  const sectionAt=h=>{
   const rows=hairProfile,l=rows.length-1;
   h=sat(h,rows[0][0],rows[l][0]);
   let i=0;while(i<l-1&&rows[i+1][0]<h)i++;
   const a=rows[max(0,i-1)],b=rows[i],c=rows[i+1],d=rows[min(l,i+2)];
   const dt=c[0]-b[0],v=(h-b[0])/dt,w=v*v*(3-2*v);
   const evalAt=k=>mix(b[k],c[k],w)+v*(1-v)*dt*((1-v)*(c[k]-a[k])/(c[0]-a[0])-v*(d[k]-b[k])/(d[0]-b[0]));
   return [evalAt(1),evalAt(2),evalAt(3)]
  };
  const part=z=>-5.7-.056*z+1.74*sin(.032*z+.45);
  const collar=(x,y,z)=>{
   // Pressure from the headband gradually increases, without a chopped
   // line at its edges. Leave the suede cushions visible in profile.
   const ax=abs(x),hem=sideSign(x);
   const seat=(-27+13.54*(ax*.0112)**2.3),n=1-smooth(8.1,23,abs(z-seat));
   const m=band?n*smooth(116,163,y):0;
   const c=(1-smooth(1.02,1.72,sq((y-105.5)/34)+sq((z+9)/29)))*smooth(65,83,ax);
   // Lift the crown to either side of the headband without moving the seat.
   const clear=1-(band?.997:.089)*bell(z-seat,band?22:33);
   const radial=bell(y-210,29)*smooth(130,215,y);
   y+=clear*(5.58+1.83*sin(.042*x+.022*z))*radial;
   const spread=bell(y-184,38)*smooth(16,55,z)*smooth(28,73,ax);
   x+=hem*spread*2.33;
   const fan=bell(y-204,27)*(1-smooth(43,83,abs(x)));
   z+=clear*(-1.41+4.62*smooth(-8,11,z))*fan;
   y-=m*.88;
   x-=hem*(m*1.85+c*4.76)*smooth(36,71,ax);
   return [x,y,z]
  };
  function drape(a,h,r=0){
   const [w,d,z]=sectionAt(h),fall=1-smooth(40,147,h),c=cos(a),s=sin(a);
   const f=smooth(0,28,230.64-h);
   const bend=f*(1.23+2.1*fall)*(.58*sin(8*a+.027*h+.34*sin(h*.05))+.31*sin(18*a+1.04*sin(h*.053-2*a))+.11*cos(44*a-.09*h));
   const temple=(8.22*bell(h-157,38)+2.62*bell(h-207,26))*bell(c+.03,.413)+
     2.62*bell(h-168,47)*bell(c-.55,.33);
   const x=(w+bend+r+temple)*s+fall*1.52*sin(.078*h+.92);
   const depth=z+(d+bend+r)*c+fall*3.77*s*s*cos(.063*h+3.44*a);
   const split=bell(x-part(depth),4.5)*(1-smooth(50,91,abs(depth+11)))*smooth(185,222,h);
   return collar(x,h-3.19*split,depth)
  }
  const ends=a=>{
   const v=abs(a);
   return 185.1-2.46*bell(a+.115,.181)-21.2*smooth(.11,.74,v)
    -30.2*smooth(.57,1.09,v)-27.3*smooth(.94,1.37,v)-115.7*smooth(1.19,1.92,v)
    -12.2*smooth(1.70,2.34,v)+2.36*sin(a*11+.72)+1.83*cos(a*16.41)+1.61*sin(a*34.45)
  };
  const hue=(k,amber=.3)=>rgb(k+.97*amber,k+.28,k+2.82-2.2*amber);
  const scale=(v,d)=>[v[0]*d,v[1]*d,v[2]*d];
  // Blend the normals of overlapping sheets around the ear and nape.
  // Use the actual vertex in the same frame for the cap, cards and wisps.
  const lowerNormal=(normal,p)=>{
   const x=p[0]*1000,y=(p[1]-1.505)*1000,z=p[2]*1000;
   const f=smooth(195,153,y)*smooth(-21,46,y)*(1-smooth(57,83,z));
   if(!f)return normal;
   const guide=unit([x/79,-.026+.122*sin(y*.028+z*.012)+.244*smooth(131,189,y),(z+15)/103]);
   return unit(at(normal,dot(guide,normal)<0?scale(guide,-1):guide,f*3.17))
  };
  patch(L(126,57),L(40,17),5,(u,v)=>{
   const a=T*(u-.5),h=230.64-(230.64-ends(a))*v**1.72;
   const r=-.77-2.82*smooth(.844,1,v)*max(.0,cos(a))+.29*sin(a*37+2.13*v);
   const p=drape(a,h,r),lift=.96*cos(a*24+1.7*v)+1.48*sin(a*17+.98*v);
   const k=16.12+lift-3.11*smooth(.79,1,v)-2.33*(1-v);
   return [...p,hue(k),u,v]
  },true,false,(normal,u,t,p)=>lowerNormal(normal,p));
  // A path carries a smoothly rotating frame. Near the crown the guide
  // follows the normal of the scalp, then tracks the hair's own fall.
  // Smooth Hermite derivatives avoid a kink at a section boundary.
  const interp=(rows,l,t)=>{
   const f=sat(t)*l,i=min(l-1,floor(f)),r=f-i;
   const a=rows[max(0,i-1)],b=rows[i],c=rows[i+1],d=rows[min(l,i+2)];
   const q=r*r*(3-2*r),m=.5*r*(1-r);
   return [0,1,2,3].map(k=>mix(b[k],c[k],q)+m*((c[k]-a[k])*(1-r)-(d[k]-b[k])*r))
  };
  const lerp=(a,b,f)=>[mix(a[0],b[0],f),mix(a[1],b[1],f),mix(a[2],b[2],f)];
  function buildGuide(rows,turn,phase){
   const l=rows.length-1;
   const sample=t=>interp(rows,l,t);
   const cache=new Map();
   return t=>{
    const stored=cache.get(t);if(stored)return stored;
    const p=sample(t),tangent=unit(diff(sample(t+.0016),sample(t-.0016)));
    const [x,y,z]=p,highBrow=smooth(148,221,y);
    const guide=unit([x/79,highBrow*(y-131)/82,(z+15)/103]);
    const side=unit(cross(guide,tangent)),normal=unit(cross(tangent,side));
    const theta=turn*(.65+.37*t)*sin(t*6.16+phase)+.037*sin(t*9.71-phase);
    const c=cos(theta),s=sin(theta);
    const right=at(scale(side,c),normal,s),ahead=at(scale(normal,c),side,-s);
    const w=max(.003,p[3]);
    const frame={p,right,ahead,w,n:guide};
    cache.set(t,frame);return frame
   }
  }
  // Each group has a solid low-profile underlayer and continuous irregular
  // ribbons. A few loose, tapered filaments leave the main silhouette.
  // The coarse walking mesh keeps the same group centrelines and lengths.
  function group(rows,width,tone,phase,turn,type){
   const bang=type===1,temple=type===2,crown=type===3;
   const guide=buildGuide(rows,turn,phase);
   const depth=width*(bang?.358:temple?.288:crown?.28:.302);
   const style=.5+.42*sin(phase*1.43);
   const flow=(q,t,f,bias,raise,tip)=>{
    const k=f.w*width,limit=1-smooth(.86,1,t);
    const ribs=.037*sin(q*5+phase+t*4.13)+.026*sin(q*12.7+phase+t*3.65)+.009*sin(q*21.73+.271*t);
    const outer=1-.84*q*q+ribs;
    const stroke=bias+q*k;
    const radial=raise+depth*f.w*outer;
    const p=at(at(f.p,f.right,stroke),f.ahead,radial);
    // Preserve a smooth, unobstructed path under the metal headband.
    const bandDepth=-27+14*pow(abs(p[0])*.01125,2.3);
    const pressure=band?bell(p[2]-bandDepth,13)*smooth(114,158,p[1]):0;
    p[0]-=sideSign(p[0])*pressure*smooth(56,85,abs(p[0]))*3.71;
    p[1]-=pressure*smooth(196,232,p[1])*.72;
    // Tuck a tapered root into the underlayer before it thickens.
    if(temple&&t<.482){
     const onScalp=smooth(.036,.482,t);
     p[0]-=sideSign(p[0])*4.82*(1-onScalp);
     p[2]-=1.61*(1-onScalp)
    }
    // Raise a few loose hairs at the silhouette, away from the band.
    if(crown&&(!band||abs(p[2]-bandDepth)>19)&&p[1]>165){
     const v=smooth(165,213,p[1])*(band?smooth(19,41,abs(p[2]-bandDepth)):1);
     const show=sin(phase*5.78+q*3.57+.41*t);
     p[1]+=v*(.82+.73*show);
     p[0]+=v*sideSign(p[0])*smooth(10,55,abs(p[0]))*.81;
    }
    const y=p[1]+tip*(1-limit);
    return [p[0],y,p[2]]
   };
   const thick=bang||temple,n=high?(thick?8:5):(bang?4:3),m=high?(bang?32:temple?33:crown?24:30):(thick?22:12);
   const color=(t,q,k=0)=>{
    const grain=.49*sin(phase+q*11+t*.63)+.51*cos(q*5.74+phase+t*1.72);
    const roots=smooth(.013,.33,t),ends=smooth(.748,1,t);
    const light=tone*(.724+.241*roots+.112*ends)+4.26*grain+k;
    const base=15.3+1.4*cos(phase);
    if(!bang)return hue(mix(base,light,smooth(.043,.376,t)),style+.28*ends);
    return hue(light,style+.28*ends)
   };
   const soften=(normal,t,p,strength)=>{
    const f=guide(t).n;
    const v=dot(f,normal)>0?f:scale(f,-1);
    return lowerNormal(unit(lerp(normal,v,strength)),p)
   };
   patch(n,m,5,(u,t)=>{
    const q=(u*2-1)*(1-(bang?.59:.37)*smooth(.475,.963,t)),f=guide(t);
    const p=flow(q,t,f,0,.046*smooth(.01,.17,f.w)*cos(7.67*q+t+phase),0);
    return [...p,color(t,q),u,t]
   },true,false,(normal,u,t,p)=>soften(normal,t,p,crown?.61:bang?.25:temple?.39:.67));
   // Per-streak direction is chosen before any level-specific work to
   // keep identical colour and curl at camera transitions.
   const count=high?(bang?4:temple?3:crown?2:3):(bang?3:temple?2:1);
   const weave=(k,card)=>{
    const x=phase+3.249*k,pol=k%2?1:-1;
    const lane=card?(k===0?.023:pol*(.56+.25*rand())):pol*(.58+.41*rand());
    const curl=rand()*.66-.33;
    const expo=card?mix(.83,1.25,rand()):mix(.62,1.03,rand());
    const start=card?.016+.136*rand():.037+.39*rand();
    const end=card?.91+.09*rand():.891+.108*rand();
    const lift=card?.29+.63*rand():.68+1.62*rand();
    const spread=card?width*(k===0?.632:.234+.231*rand()):.052+.097*rand();
    const fly=card?(k===0?.32:1.4+rand()*1.48):1.63+4.72*rand();
    const bend=pol*fly*(.43+.68*rand());
    const length=card?(bang?-1.31+7.64*rand():1.58+5.9*rand()):(bang?-1.7+9.13*rand():2.63+3.22*rand());
    const shine=card?(rand()-.35)*15:5.56+rand()*17.8;
    const s0=.025+.653*rand(),v0=s0+.006+rand()*.012;
    const lateral=card?.4+.53*rand():.41+.44*rand();
    const N=card?high?(thick?4:3):1:1;
    const M=high?(thick?29:crown?22:25):bang?16:temple?17:10;
    patch(N,M,card?11:5,(u,t)=>{
     const v=mix(start,end,t),f=guide(v);
     const wave=sin(t*PI),run=t*t*(3-2*t),tip=run**3;
     const q=lane+wave*(.113*sin(5.63*t+x)+.07*cos(t*11.6+phase))+curl*(t-.5);
     const taper=(.021+.979*sin(PI*t**expo)**.538);
     const half=card?spread*max(.011,f.w)**.814*taper:spread*taper;
     const flare=bang?(card?1.04:.83+.41*run):temple?.93:1.07;
     const drift=bend*flare*(.39+.61*run)*(wave+lateral*tip)+.36*sin(7.54*t+x)*wave;
     const rise=lift*wave-.91*(1-smooth(.032,.29,t))+.196*wave*cos(10.73*t+x)+.37*tip;
     const variation=bang&&card?1.04*sin(phase*1.633+q*2.071+t*4.65)*wave:0;
     const diff=(2*u-1)*half;
     const across=q+(card?diff/(width*max(.232,f.w)+.001):0);
     const p=flow(across,v,f,drift+(card?0:diff),rise+variation,-length*tip);
     // The arc continues along the descending tangent past the last
     // cross section. This avoids a straight comb-like terminal edge.
     const tail=tip*(bang?1.44:1.57)*(.35+.61*lateral);
     p[1]-=tail;
     p[0]+=pol*tail*(bang?.21:.47);
     const c=color(v,across,shine+.9*cos(3.92*u+phase+t*.43));
     return [...p,c,card?u:mix(s0,v0,u),t]
    },true,false,(normal,u,t,p)=>soften(normal,mix(start,end,t),p,card?.46:.42));
   };
   for(let k=0;k<count;k++)weave(k,true);
   // Preserve the broken fringe silhouette in the walking mesh too.
   if(high||bang){
    const strokes=high?(bang?12:temple?7:crown?4:5):2;
    for(let k=0;k<strokes;k++)weave(k,false)
   }
  }

  // The loose shoulder-length shag has a shallower wave above the ears
  // and a second, independently moving curl below the occipital bone.
  for(let layer=0;layer<2;layer++){
   const count=layer?22:26;
   for(let j=0;j<count;j++){
    seed=5071100+layer*81173+3191*j;
    const a=(i=>i>PI?i-T:i)(mix(1.24,T-1.24,(j+.24+.48*rand())/count));
    const s=sideSign(a),edge=1-smooth(1.22,2.08,abs(a));
    const phase=T*rand(),peak=layer?220+5*rand():206+13*rand();
    const weight=.82+.39*rand(),drift=(rand()-.5)*.123;
    const bottom=(layer? -29.31:-46.2)+11.46*sin(a*6.41+.34)+13.1*(rand()-.5)+4.96*edge;
    const dir=.61+.47*rand(),rows=[];
    for(let i=0;i<=13;i++){
     const t=i/13,h=mix(peak,bottom,smooth(-.114,1.05,t));
     const fall=1-smooth(-46,162,h),arc=sin(PI*t);
     const turn=a+s*(.08*arc+drift*t+(.038+.061*fall)*cos(t*11.64+phase));
     const y=h+fall*2.4*cos(t*11.2+phase);
     const swell=sin(7.13*t+.32*phase),fluff=sin(12.1*t+1.67*phase);
     const z=(layer?3.12:2.34)+4.06*sin(t*10.1+.78*phase)*fall-2.92*(1-smooth(.011,.225,t))+
      fall*(2.8*fluff+1.47*swell);
     const p=drape(turn,y,z);
     p[0]+=fall*(6.16*sin(14*t+phase+.93)+2.12*cos(24.9*t+phase))*dir;
     p[2]+=fall*(4.3*cos(12.94*t+phase)+edge*(20.1+3.9*t));
     rows.push([...p,.012+.96*smooth(-.221,.27,t)*(1-smooth(.692,1,t))])
    }
    group(rows,(layer?8.74:10.16)*weight,14+rand()*11,phase,.25*sin(phase),4)
   }
  }
  // The crown starts on each side of a thin asymmetric part. Its smooth
  // guides have a common rhythm with the nape without ending at one height.
  for(const s of [-1,1]){
   for(let j=0;j<18;j++){
    seed=77113+j*28403+s*2941;
    const phase=T*rand(),lane=(j+.24+.49*rand())/18;
    const radius=6.13+3.62*rand(),back=lane>.465;
    const endAngle=s*mix(.238,3.133,lane);
    const partZ=mix(79,-92,lane),peak=230.54-.00358*sq(partZ);
    const topWidth=sectionAt(peak)[0];
    const origin=Math.asin(sat((part(partZ-22)+s*1.24)/topWidth,-.973,.973));
    const root=back?s*PI-origin:origin;
    const endY=mix(175.9,23.4,smooth(.37,2.52,abs(endAngle)))+44.31*(rand()-.46);
    const rows=[],relief=smooth(.67,1.83,abs(endAngle));
    for(let i=0;i<=14;i++){
     const t=i/14,arc=sin(t*PI),opening=sin(t*PI*.5)**1.08;
     const angle=mix(root,endAngle,opening)+s*(.083*sin(PI*t)+.029*sin(phase+t*8.1)*arc);
     const h=mix(peak,endY,t**1.91);
     const r=.27-2.89*(1-smooth(.0,.152,t))+1.87*arc-4.42*smooth(.293,.878,t)+relief*(1.23*arc-1.63*smooth(.57,.94,t));
     const p=drape(angle,h,r);
     const clear=band?1-.992*bell(p[2]+23,19):1;
     p[1]+=(1.03+1.48*sin(.73*phase+1.731*t))*clear*arc;
     const split=smooth(.032,.286,t),taper=1-smooth(.61,1,t);
     rows.push([...p,.032+.986*(.25+.75*split)*taper])
    }
    group(rows,radius,16.2+8.9*rand(),phase,.21*cos(phase),3)
   }
  }
  // The two forelock fans part just left of centre. Control points express
  // a growing arc, then a gravity-drawn descent. Fine gaps between the
  // wisp ends let the forehead show without cutting solid triangles in it.
  const fringe=[
   [-1,4.97,[[-8.1,225.1,18],[-8.5,218.35,51.74],[-8.39,208.43,72.37],[-9.43,193.66,87.49],[-9.23,177.38,94.72],[-8.3,161.86,95.33],[-9.16,150.59,93.31],[-12.31,141.14,91.36]]],
   [-1,5.38,[[-9.44,224.74,15.31],[-10.83,218.4,49.3],[-13.97,207.81,73.71],[-17.73,192.63,89.75],[-19.98,178.37,94.13],[-21.97,164.26,92.42],[-23.57,153.53,90.31],[-25.92,149.42,88.41]]],
   [-1,6.86,[[-10.53,225.71,11.58],[-14.49,218.16,53.1],[-20.12,207.46,74.61],[-25.93,191.27,87.58],[-31.25,177.13,90.2],[-34.23,163.66,87.04],[-37.38,153.44,83.58],[-41.64,147.04,79.73]]],
   [-1,6.93,[[-12.57,226.2,8.86],[-17.2,218.54,51.4],[-25.23,205.13,74.81],[-35.07,187.4,84.9],[-40.91,172.64,84.64],[-44.84,157.73,81.7],[-45.98,147.28,78.16],[-43.41,138.86,76.49]]],
   [-1,7.41,[[-12.48,225.77,3.84],[-19.77,218.16,49.83],[-31.39,205.27,72.67],[-42.34,187.67,79.4],[-48.24,173.06,79.02],[-51.99,159.8,75.29],[-52.48,148.24,71.14],[-53.44,138.28,65.72]]],
   [-1,7.74,[[-11.97,226.46,-2.24],[-24.57,217.63,46.83],[-37.35,201.1,69.54],[-48.6,184.77,76.1],[-55.48,168.41,73.12],[-58.17,155.71,68.84],[-58.32,145.58,61.89],[-57.72,135.51,58.11]]],
   [-1,7.55,[[-11.84,225.53,-7.07],[-28.31,216.83,38.2],[-43.27,201.35,60.98],[-55.56,183.29,68.51],[-61.66,169.83,66.22],[-64.55,150.29,60.43],[-63.48,135.67,54.74],[-61.14,126.71,48.53]]],
   [-1,6.88,[[-8.69,225.44,-12.67],[-29.79,216.43,27.54],[-48.25,198.62,56.86],[-59.89,180.41,61.27],[-66.41,164.65,58.63],[-69.53,143.42,50.69],[-69.48,126.67,43.62],[-67.27,110.84,38.3]]],
   [1,4.66,[[-6.96,226.59,11.37],[-4.83,219.13,53.21],[-3.27,208.67,77.52],[.83,189.74,92.55],[4.13,175.67,97.36],[5.4,162.46,96.97],[4.21,149.88,93.83],[2.08,142.63,91.36]]],
   [1,5.91,[[-6.72,227.77,7.55],[-3.12,220.92,52.38],[.76,209.27,77.65],[6.26,188.23,94.27],[12.51,172.54,97.24],[16.48,157.84,94.29],[16.45,146.78,90.63],[14.66,138.88,88.19]]],
   [1,6.12,[[-5.79,227.51,6.8],[.27,220.13,55.43],[7.98,209.43,77.68],[14.12,190.63,92.28],[20.21,173.57,94.4],[24.84,158.35,92.6],[28.42,149.59,90.04],[31.43,146.21,86.82]]],
   [1,6.78,[[-4.46,228.38,4.37],[2.84,223.64,50.36],[12.31,208.28,77.53],[19.58,189.63,91.29],[25.64,173.51,94.13],[30.91,158.7,90.11],[34.81,147.63,85.62],[39.58,139.63,80.21]]],
   [1,7.17,[[-4.12,227.41,1.61],[6.75,220.88,49.1],[17.2,206.34,76.69],[25.1,186.47,89.71],[32.54,171.12,91.47],[39.43,158.47,86.44],[43.82,148.18,81.75],[47.93,140.26,75.05]]],
   [1,7.36,[[-4.2,227.41,-3.08],[9.65,222.07,43.7],[24.13,205.37,73.54],[32.85,187.91,86.7],[39.99,172.64,88.04],[46.92,159.2,82.06],[50.76,148.61,76.76],[53.71,137.71,68.03]]],
   [1,7.67,[[-2.13,226.83,-4.68],[13.35,220.11,43.86],[29.73,203.72,71.26],[40.64,185.13,81.81],[46.73,172.64,83.62],[51.29,158.61,78.64],[54.77,146.36,72.45],[56.28,135.94,65.14]]],
   [1,7.96,[[-1.29,227.34,-9.1],[19.16,220.38,39.72],[36.16,204.31,66.68],[48.36,185.97,74.65],[53.21,169.47,74.61],[58.55,154.46,67.03],[60.4,140.78,59.81],[58.41,129.54,55.62]]],
   [1,7.69,[[-1.43,226.39,-10.63],[23.58,217.39,40.98],[43.97,197.71,62.37],[54.65,179.26,69.69],[60.02,163.07,68.41],[64.28,147.35,61.64],[65.3,132.44,52.61],[64.65,118.55,49.47]]],
   [1,7.51,[[-.81,226.73,-16.17],[27.45,214.62,35.31],[48.24,194.99,56.74],[59.54,178.64,61.41],[67.54,163.42,58.7],[69.23,143.57,51.4],[69.46,124.28,46.05],[67.13,111.2,40.1]]]
  ];
  // Long hairstyles share this mesh. Vary the sweep and free ends of each lock
  // independently, keeping the roots beneath the common hairline.
  const widthRamp=[.241,.72,.971,.914,.825,.516,.232,.009];
  const sweep=[-6.2,-3.8,-3.22,-1.7,-.91,-1.81,-.25,-.83,2.25,1.74,3.25,2.96,4.1,1.4,.33,-.12,-.72,.25];
  const shift=[-11.73,-9.65,-5.22,-2.31,-1.1,1.56,.73,-.11,-.8,-1.1,-1.6,-.84,-1.95,1.14,1.84,2.08,.74,1.51];
  const fringeDrop=[-1.83,2.23,-.42,1.31,4.18,.77,5.63,4.11,1.18,2.42,-3.81,2.14,3.13,1.9,.62,4.03,1.8,6.03];
  for(let j=0;j<fringe.length;j++){
   seed=73897+76199*j;
   const [s,width,row]=fringe[j],phase=T*rand();
   const rows=row.map(([x,y,z],i)=>{
    const t=i/(row.length-1);
    const fan=sweep[j]*smooth(.08,.46,t)+shift[j]*smooth(.38,.88,t);
    const fall=smooth(.435,.944,t);
    const w=(j===0?.635:j===8?.697:j===9?.836:.862)*widthRamp[i];
    const arc=sin(t*PI),curl=sin(phase+4.46*t)*2.02*arc;
    const root=(.72+.41*cos(phase+1.7))*smooth(.025,.19,t)*smooth(.71,.31,t);
    const flick=sin(phase+3.53)*fall*fall*4.24;
    const loft=arc*(.73+2.27*sin(phase*.853+.432))+2.18*root;
    const wind=sin(4.18*t)*sin(PI*t)*(s>0?-2.41:4.87);
    const xx=x+fan+curl+flick+wind;
    const yy=y+(3.36+.39*s)*root+.56*arc-fringeDrop[j]*fall-2.44*(1-smooth(0,.144,t));
    const rest=smooth(194,139,y)*mix(1.83,4.2,smooth(0,47,abs(x)));
    const zz=z+loft-rest-.34*(xx-x)*s-.41*fall*flick*s+1.39*fall;
    return [xx,yy,zz,w]
   });
   group(rows,width,16.3+rand()*8.31,phase,.226*s,1)
  }

  // A few much finer wisps cross the parting. They are short arcs
  // anchored to the fringe and do not thicken the opaque hairline.
  const wisps=[
   [[-19,217,48],[-9,202,81],[-6,188,91],[-6,176,95],[-8,166,96],[-12,156,95],[-16,151,94]],
   [[-12,218,52],[-9,202,84],[-6,189,94],[-3,173,99],[-2,160,98],[-4,153,95],[-8,146,93]],
   [[-7,218,52],[-7,201,86],[-5,186,95],[-1,174,98],[2,163,97],[2,151,95],[1,144,93]],
   [[-7,217,53],[-4,202,86],[-1,186,95],[4,173,99],[8,162,98],[10,151,96],[8,140,93]]
  ];
  for(let j=0;j<wisps.length;j++){
   seed=52793+j*3191;
   const rows=wisps[j].map(([x,y,z],i)=>[x-.36*i,y+2.12,z,[.14,.63,.85,.68,.46,.183,.041][i]]);
   group(rows,[.87,.64,.68,1.06][j],15+2.15*j,rand()*T,.074,3)
  }
  // The shorter roots between the front locks descend across the scalp
  // before separating at the tips. This keeps a solid hairline in profile.
  for(const side of [-1,1])for(let j=0;j<2;j++){
   seed=75129+j*10091+side*33413;
   const phase=T*rand();
   const a=side*(.394+j*.157),rows=[];
   const h0=214+rand()*4.2,h1=175-j*5.39+4.7*cos(phase);
   for(let i=0;i<=7;i++){
    const t=i/7;
    const A=a+side*(.091*sin(t*PI)-.056*(1-t));
    const f=drape(A,mix(h0,h1,t),-2.8+4.41*sin(t*2.78));
    rows.push([...f,.012+.97*sin(PI*t**1.2)**.52])
   }
   group(rows,6.53+rand()*1.73,14.1+rand()*4.63,phase,.164,3)
  }
  // Small cheek-side layers tuck under the headphone rims. Their loose
  // lower ends separate from the back rather than growing out of the pads.
  const sides=[
   [[43,202,16,.19],[63,177,54,.59],[66,154,55,.77],[69,132,53,.73],[69,114,47,.49],[67,101,46,.34],[65,90,45,.18],[63.1,81,43,.011]],
   [[48,204,13,.22],[64,177,44,.68],[69,149,47,.91],[73,123,47,.79],[71,105,42,.71],[68,87,42,.46],[67,77,45,.35],[67,66,43,.233],[66,59,42,.041],[65,55,42,.012]],
   [[53,191,27,.05],[65,172,43,.44],[70,151,43,.82],[72,133,41,.88],[72,113,40,.77],[70,91,38,.68],[65,68,39,.58],[66,49,36,.43],[67,35,34,.268],[66,22,35,.02]],
   [[45,201,37,.08],[61,177,49,.45],[71,150,43,.77],[73,125,38,.86],[75,105,35,.94],[73,84,35,.73],[71,61,31,.64],[68,43,33,.38],[69,23,38,.28],[65,9,37,.012]],
   [[47,202,33,.04],[62,182,46,.26],[68,162,44,.46],[73,136,37,.773],[76,106,30,.918],[75,79,25,.91],[73,53,26,.82],[72,38,30,.72],[69,21,32,.62],[72,9,31,.54],[75,-11,34,.39],[75,-27,35,.14],[73,-36,34,.014]],
   [[53,190,15,.03],[68,163,30,.34],[73,143,33,.64],[73,119,28,.82],[77,96,23,.973],[76,78,17,.91],[75,57,24,.9],[72,34,22,.81],[77,10,28,.64],[73,-14,31,.41],[71,-29,27,.09],[72,-41,25,.016]],
   [[66,154,-23,.21],[73,122,2,.94],[72,91,12,1],[79,71,17,.937],[77,44,21,.849],[80,21,22,.91],[87,4,21,.65],[85,-17,26,.537],[79,-35,30,.31],[82,-53,28,.007]],
   [[73,135,-18,.33],[69,98,8,.87],[78,72,16,1],[79,52,19,.94],[86,32,17,.975],[87,11,18,.83],[84,-11,14,.61],[88,-24,17,.496],[89,-37,12,.302],[86,-50,8,.005]],
   [[74,157,-21,.22],[76,127,-12,.89],[72,98,-7,1],[77,74,2,.91],[84,54,5,.96],[83,32,7,.847],[90,9,3,.617],[88,-4,-3,.54],[89,-17,-6,.416],[96,-35,-8,.135],[94,-52,-14,.01]],
   [[71,128,-31,.33],[72,103,-22,.84],[75,79,-21,.93],[83,57,-16,.91],[87,29,-19,.84],[93,11,-22,.781],[90,-9,-20,.61],[85,-22,-23,.313],[84,-39,-21,.013]],
   [[74,150,-54,.16],[79,124,-44,.82],[79,93,-35,1],[83,66,-32,.984],[90,47,-33,.915],[92,23,-40,.87],[91,1,-48,.688],[96,-22,-49,.42],[102,-30,-44,.163],[104,-34,-39,.008]],
   [[71,154,-46,.16],[78,122,-42,.92],[81,98,-38,.93],[84,78,-42,.978],[86,51,-48,.85],[93,33,-56,.91],[97,18,-61,.742],[94,-4,-60,.55],[92,-20,-56,.499],[96,-34,-54,.344],[96,-44,-51,.003]]
  ];
  const widths=[2.05,2.93,3.46,6.31,7.58,7.21,6.84,7.61,8.36,7.82,7.17,7.59];
  for(const s of [-1,1])for(let j=0;j<sides.length;j++){
   seed=1734439+31957*j+s*2197;
   const phase=rand()*T;
   const rows=sides[j].map(([x,h,z,w],i)=>{
    const f=i/(sides[j].length-1),wave=phase+f*6.43;
    const cradle=smooth(135,79,h)*(1-smooth(86,36,h));
    const tx=x+f*(1.41*sin(wave)+.49*sin(wave*2.4))-(j<4?3.76:j<7?1.67:1.23)*cradle+
     (1-smooth(-2,59,h))*(j<6?4.6:2.31);
    const off=(j<3?1.16:1)*s;
    const depth=z+.93*sin(f*4.45+phase)+off+cradle*(j<4?5.12:j<7?7.19:3.7)-(1-smooth(6,51,h))*(j<6?5.1:2.4);
    const p=collar(tx*s,h+.53*s+f*(1.76*cos(wave)+.83*s),depth);
    return [...p,w]
   });
   group(rows,widths[j],16.76+7.52*rand(),phase,.224*sin(phase),2)
  }
 }


 // Layered oval pads, recessed metal driver cups and a spring-steel
 // bridge. The cushion hugs the head while its outer rim clears the hair.
 const gunmetal='#30363b',silicon='#202126',edge='#48525a';
 for(const side of [-1,1]){
  const y=105.5,z=-9;
  const sidePoint=(depth,dy,dz)=>{
   const a=.116;
   return [side*(depth-.036*dy),y+dy*cos(a)-dz*sin(a),z+dz*cos(a)+dy*sin(a)]
  };
  // An auricle is one continuous surface. The front half carries the
  // relief of the cartilage. The medial half tucks under the temporal
  // skin. The superior pole tilts behind the lobe in profile.
  if(appearance&&!appearance.audio){
   const rootY=103.09+side*.224,rootZ=-10.88+.115*side;
   // [anterior distance, height, ridge radius, relief]. Trace the rolled
   // helix from the lobule, around the scapha, into the conchal bowl.
   const helix=[[-6.3,-16,1.74,.039],[-9.67,-12.9,1.86,.531],[-12.23,-6.6,1.93,.848],
    [-13.82,.4,1.844,.926],[-13.48,8.15,1.836,1],[-11.62,15.71,2.092,1.121],
    [-7.34,21.66,2.387,1.035],[-1.3,24.11,2.334,.975],[5.23,23.26,2.231,.921],
    [10.3,19.16,2.229,.961],[12.16,13.46,2.184,.916],[11.41,8.89,2.137,.934],
    [8.02,6.51,1.879,.872],[3.43,5.85,1.644,.579],[-.7,6.03,1.219,.021]];
   const antihelix=[[.026,-13.1,1.95,.258],[-3.39,-11.39,2.085,.819],[-6.531,-7.61,2.113,1.038],
    [-7.339,-1.761,2.58,.947],[-6.482,3.748,2.247,1.057],[-5.073,7.3,2.371,.991],
    [-4.563,12.167,2.511,.937],[-4.073,16.04,2.025,.718],[-2.74,19.62,1.511,.142]];
   const crus=[[-6.606,4.558,2.125,.305],[-3.878,7.25,2.19,.663],[-.908,9.416,1.982,.926],
    [3.03,11.191,1.766,.797],[6.654,13.52,1.446,.063]];
   function trace(rows){
    const path=Array.from({length:rows.length*3},(_,i)=>curve(rows,i/(rows.length*3-1)));
    return (x,y)=>{
     let d=1000,weight=0;
     for(let i=1;i<path.length;i++){
      const a=path[i-1],b=path[i],u=b[0]-a[0],v=b[1]-a[1];
      const k=sat(((x-a[0])*u+(y-a[1])*v)/(u*u+v*v));
      const q=(sq(x-a[0]-k*u)+sq(y-a[1]-k*v))/sq(mix(a[2],b[2],k));
      if(q<d){d=q;weight=mix(a[3],b[3],k)}
     }
     return d>14?0:exp(-d)*weight
    }
   }
   const outer=trace(helix),inner=trace(antihelix),branch=trace(crus);
   const arc=L(62,30),rows=L(57,26);
   patch(arc,rows,1,(u,v)=>{
    const theta=T*(u+.038*sin(T*u)),b=(v-.5)*(PI-.032),r=cos(b),h=27.04*sin(b);
    const round=.95+.095*bell(h-11,14.51)-.131*bell(h+16.33,8.24)+.136*bell(h+22.38,6.4);
    const d=16.013*r*round;
    let a=d*cos(theta);
    const face=sin(theta),show=smooth(.035,.427,face);
    // The front notch separates the free lobule from the lower cheek.
    const notch=bell(h+11.34,3.609)*smooth(.33,.965,cos(theta));
    a+=.639*bell(h-21.1,8.67)-2.252*notch+.344*bell(h+21.42,4.39);
    const lobe=bell(h+20.04,6.91)*bell(a-.32,7.997);
    const tray=bell(a+1.74,9.63)*bell(h-1.68,11.39);
    const cymba=bell(a+.6,5.864)*bell(h-4.011,2.134);
    const bowl=bell(a-.638,6.41)*bell(h+2.683+.119*a,6.475);
    const canal=bell(a-4.865,2.831)*bell(h+2.558+.255*(a-4.865),3.569);
    const pit=bell(a-1.018-.42*(h-14.55),4.517)*bell(h-15.769,4.923);
    const tragus=bell(a-8.71+.313*(h+3.5),2.847)*bell(h+3.388,4.458);
    const anti=bell(a+.01+.497*(h+10.83),3.145)*bell(h+10.148,2.724);
    const cleft=bell(a-4.789+.128*(h+9.023),2.953)*bell(h+9.868,3.417);
    const scapha=bell(a+10.162+.013*h,2.675)*bell(h-5.712,14.992);
    const rim=show?outer(a,h):0,stem=show?inner(a,h):0,fork=show?branch(a,h):0;
    const roll=3.467*rim+2.819*stem+2.019*fork;
    const relief=roll+4.187*tragus+2.948*anti+1.06*lobe
     -1.147*tray-.923*cymba-2.051*bowl-1.711*canal-.931*pit-1.036*scapha-1.453*cleft;
    const thick=6.147-.706*bell(h-7,9.6)+.932*bell(h+18.81,6.11);
    const spread=72.01+.097*h-.182*a+.391*bell(h-19.84,8.4)-1.515*bell(h+18.31,6.39);
    const x=spread+thick*r*face+show*relief-1.792*smooth(.093,.782,-face);
    const y=rootY+h+.0731*a;
    const z=rootZ+a-.209*h-.0038*h*h+.295*lobe;
    const shadow=.096+.105*(1-show)+(.105*tray+.138*cymba+.167*bowl+.324*canal+
       .133*pit+.146*scapha+.19*cleft-.053*rim-.071*stem-.042*fork-.069*tragus-.065*anti)*show;
    const hue=tint(skin,'#b86154',sat(.099+.069*lobe+.082*rim+.092*tray));
    const color=lighten(hue,-sat(shadow,-.021,.648));
    return [side*x,y,z,color]
   },side<0,true);
   continue
  }
  // Under headphones only the lower edge of the ear is visible.
  egg(side*70.6,103,-10,7.1,25.6,15.2,lighten(skin,-.148),1,L(16,9),L(10,5));
  function ring(rows,n,mat,base){
   patch(n,rows.length-1,mat,(u,v,i,j)=>{
    const [x,r,c]=rows[j],a=T*u;
    const dy=31.06*r*sin(a),dz=26.8*r*cos(a);
    const tone=mat===10?lighten(c||base,.012*cos(a*43)*sin(v*PI)):c||base;
    return [...sidePoint(x,dy,dz),tone]
   },side>0,true)
  }
  ring([[68,.67],[68,.824],[69,.937],[72,1.015],[75,1.055],[79,1.067],[83,1.046],[86,1.01],
   [88,.958],[88.7,.856],[87,.731],[82,.64],[74,.61],[68,.67]],L(48,22),10,'#202226');
  ring([[84,.813],[85.2,.93],[86.9,.974],[89.7,.983],[90.8,.967],[91,.94,'#53595d'],[93,.938],
    [93.1,.919],[95.4,.91],[96.7,.89],[98.8,.816],[99,.695],[99.8,.685],[100,.587],[99.4,.569],
    [99.9,.546],[100.3,.41],[100.56,.215],[100.68,.012]],L(52,24),4,gunmetal);
  ring([[90,.984],[90.38,.991],[90.9,.985],[91,.966]],L(50,24),4,edge);
  ring([[98,.832],[98.5,.85],[99.1,.82],[99.4,.745],[99.1,.712]],L(50,24),10,ink);
  ring([[99.4,.708],[99.65,.715],[100.12,.68],[100,.651]],L(46,22),4,edge);
  // Sparse interrupted arcs avoid the look of a bright circular badge.
  for(const sign of [-1,1]){
   patch(L(23,12),2,9,(u,v)=>{
    const a=sign*PI/2+.89*(2*u-1),r=.646+.043*(v-.5)*(.16+.84*sin(PI*u)**.372);
    return [...sidePoint(100.44,31.06*r*sin(a),26.8*r*cos(a)),v>.5?'#75bfc6':'#64b7c9']
   },side<0)
  }
  ring([[100.3,.485],[100.62,.49],[100.74,.464],[100.83,.091],[100.83,.018]],L(29,14),10,'#292f34');
  if(high){
   for(let j=-3;j<=3;j++){
    const width=7.88-abs(j)*1.31;
    patch(8,2,10,(u,v)=>[...sidePoint(100.94,j*2.18+.67*(v-.5),width*(u*2-1)),j%2?'#171c22':'#1e232b'],side<0)
   }
  }
  // Raised pivot and the pivot pin, threaded through the band.
  for(const dir of [-1,1]){
   const C=sidePoint(88,18,dir*16.9);
   egg(...C,4.59,6.34,4.12,edge,4,L(14,8),L(9,5));
   const pin=sidePoint(92.2,18,dir*16.9);
   egg(...pin,1.28,2.56,2.56,'#858b8b',4,L(12,7),L(7,4))
  }
  const lockRows=[[83.6,124.3,-8,11],[89.7,135,-9.5,10.2],[90.6,145.3,-12.5,10],
    [88.6,154,-15.5,9.7],[85.9,164.5,-18.8,9.3]];
  patch(L(16,10),L(9,6),4,(u,v)=>{
   const [x,h,off,w]=curve(lockRows,v),a=T*u;
   const groove=.94+.06*cos(a*4);
   return [side*(x+3.04*cos(a)*groove),h,off+w*sin(a)*groove,abs(v-.67)<.084?'#242830':'#52565d']
  },side>0,true)
 }
 if(!appearance||appearance.audio){
 const hoop=[[87.8,135,-10.4],[90.1,150,-13.9],[90.11,168,-17.1],[84.43,186,-20.1],
  [74.47,202.4,-22.7],[59.98,216.6,-24.4],[42.49,226.4,-25.6],[21.29,231.41,-26.7],[0,232.26,-27]];
 const frame=hoop.map(([x,h,z])=>[-x,h,z]).concat(hoop.slice(0,-1).reverse());
 const band=(u,v,dr=0)=>{
  const theta=T*v,w=10.1+2.32*sq(sin(PI*u)),p=curve(frame,u);
  const tang=unit(diff(curve(frame,min(1,u+.003)),curve(frame,max(0,u-.003))));
  const outer=(2.66+dr)*Math.sign(sin(theta))*abs(sin(theta))**.466;
  const along=w*Math.sign(cos(theta))*abs(cos(theta))**.574;
  return [p[0]-tang[1]*outer,p[1]+tang[0]*outer,p[2]+along];
 };
 patch(L(87,38),L(16,10),4,(u,v)=>{
  const edge=abs(cos(v*T)),outer=sin(v*T);
  const n=abs(u-.5),c=outer<-.01?'#23292e':edge>.873?'#575e64':'#5f666d';
  const cutout=n>.23&&n<.46,notch=sq(sin(32*PI*u))>.973;
  return [...band(u,v),cutout&&notch?'#25282d':c]
 });
 // Soft liner visible at both sides of the headband.
 patch(L(56,26),L(9,6),10,(u,v)=>{
  const B=band(.037+.926*u,v,-.93);
  const a=mix(-1.17,1.17,u);
  return [B[0]-3.31*sin(a),B[1]-3.27*cos(a),B[2]-.31*cos(v*T),silicon]
 });
 }
 g.material=previous;g.uvFace=oldUV;g.bone=oldBone;
}
