'use strict';
// Original stationary character study. Control points are in millimetres,
// with the chin as the origin; only the geometry sink uses world metres.
// 1 skin, 4 anodised metal, 5 hair, 6 eyes, 7 lips, 8 brow/lashes,
// 9 luminous trim, 10 rubber. Hair charts run from root to tip along V.
function buildTravelerHead(g,detail=1,appearance=null){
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
 const profile=[
  [0,.052,.063,54.2],[1,10.26,12.21,53.6],[3,16.91,22.29,48.3],[6,22.91,31.37,42.3],
  [10,28.47,40.8,34.84],[16,34.73,49.83,27.23],[23,40.86,58.31,18.8],
  [30,46.19,66.21,11.64],[39,51.68,73.88,5.83],[49,56.63,81.18,-.53],
  [60,61.37,86.45,-4.81],[72,65.54,91.9,-8.62],[86,69.22,95.65,-11.32],
  [98,71.03,97.9,-12.6],[110,71.68,98.7,-13.7],[122,71.59,99.38,-13.89],
  [134,71.8,100.5,-13.5],[146,72.8,102.5,-13.2],[160,73.1,101.8,-13.1],
  [171,72,100.1,-13.7],[183,68.5,95.4,-14.7],[194,63.6,88.1,-16.1],
  [203,57.6,77.8,-18.3],[211,48,64.1,-20.5],[217,36.4,49,-22.7],
  [221,22,30,-23.2],[222.8,8.8,12,-23.2],[223.2,.6,1,-23.2]
 ];
 const sections=new Map();
 function section(h){
  const key=Math.round(h*100),hit=sections.get(key);if(hit)return hit;
  h=sat(key*.01,0,223.2);
  let i=0;while(i<profile.length-2&&h>profile[i+1][0])i++;
  const a=profile[max(i-1,0)],b=profile[i],c=profile[i+1],d=profile[min(i+2,profile.length-1)];
  const span=c[0]-b[0],f=(h-b[0])/span;
  const sample=j=>mix(b[j],c[j],f*f*(3-2*f))+span*f*(1-f)*((1-f)*(c[j]-a[j])/(c[0]-a[0])-f*(d[j]-b[j])/(d[0]-b[0]));
  const row=[sample(1),sample(2),sample(3)];
  sections.set(key,row);return row
 }
 // Profiled characters have a common rig in both versions of the editor.
 // Keep the unprofiled original, including its seeded hair stream, intact.
 const portrait=!!appearance;
 const eyeX=31.52,eyeY=117.08,eyeW=portrait?15.914:17.32;
 const level=x=>eyeY+.26*sat(x/25,-1,1),lipY=48.72;
 // Cross sections supply the cranial volume. The lateral cheek plane,
 // orbital socket, alar cartilage, lip pads and chin have separate fields.
 function relief(x,h){
  if(h>191)return 0;
  const ax=abs(x),s=sat(x/7,-1,1),E=ax-eyeX,Y=h-level(x);
  const cheek=bell(ax-41.55-.51*s,24.7)*bell(h-92.3+.152*(ax-42),21.6);
  const arch=bell(E+.92,22.3)*bell(Y-18.7-.25*s,14.7);
  const orbit=2.13*arch+1.17*bell(x,16.9)*bell(h-136,17.2)
   -3.68*bell(E,20.72)*bell(Y+.47,14.8)+1.28*bell(E+14.7,8.1)*bell(Y-.82,8.1)
   +.51*bell(E,16.3)*bell(Y+9.29,5.72)-.12*bell(E-1.2,16)*bell(Y+13.4-.006*sq(E-1.2),4.87)
   -1.01*bell(ax-61,14.7)*bell(h-128,24);
  const malar=4.34*cheek+2.94*bell(ax-33.5,23)*bell(h-72.4+.17*(ax-34),24)
    +1.34*bell(ax-51,17.35)*bell(h-94-.22*(ax-48),18)
    -.39*bell(ax-49,19)*bell(h-53-.1*(ax-44),26)
    -.39*bell(ax-17-.39*(71-h),5.4)*bell(h-60,18);
  const mid=x-.32*bell(h-83,24),an=abs(mid),y=h-80.6-.18*s,r=an-10.05;
  const nose=9.26*bell(mid,9.6+1.24*smooth(97,125,h))*bell(y-18.62,28.31)
   +11.25*bell(mid,9.17)*bell(y-.91,9.17)+5.29*bell(r,5.89)*bell(y+4.72,6.53)
   +1.28*bell(an-3.21,4.28)*bell(y+.97,5.23)+4.37*bell(mid,4.32)*bell(y+7.94,5.46)
   -1.1*bell(r-5.02+.21*(y+5.28),3.27)*bell(y+5.1,6.39)
   -1.03*bell(r+3.34,3.58)*bell(y+7.7,2.39)-.67*bell(mid,9.1)*bell(y-33.4,8.1);
  const k=lipY+.29*s;
  const lips=3.98*bell(x,28.7)*bell(h-k-3.72,18.5)
   -.57*bell(x,3.75)*bell(h-61.4,7.5)+.62*bell(ax-4.48,2.34)*bell(h-61.33,7.25)
   -.92*bell(ax-20.78,4.97)*bell(h-k-1.88,5.4)
   -.86*bell(x,15.6)*bell(h-k+11.53,5.09)
   +2.48*bell(x-.37,19.93)*bell(h-17.33,13.1);
  return orbit+malar+nose+lips+.38*x/54*bell(h-87,64)
 }
 const front=(x,h)=>{
  const [w,d,z]=section(h),c=sqrt(max(.000001,1-sq(x/w)));
  return z+d*c**.745+relief(x,h)*c
 };
 const color=(x,h,a=0)=>{
  const ax=abs(x),E=ax-eyeX,Y=h-level(x),c=cos(a),light=sat(c);
  const warmth=.198*bell(ax-40.5,23.3)*bell(h-90.9+.14*(ax-37),18.1)
   +.148*bell(x,12)*bell(h-79.5,12)+.15*bell(ax,25)*bell(h-lipY,9.7)
   +.085*bell(E+3,22)*bell(Y+3,15);
  const hollow=.072*bell(E,23)*bell(Y-2.1,11.22)+.043*bell(E+13.4,7.1)*bell(Y+7,9.9)
   +.055*bell(ax-13.18,4.43)*bell(h-75,8.4)+.103*bell(x,16)*bell(h-70.9,4.55)
   +.084*bell(x,15)*bell(h-38.4,4.83)+.056*bell(ax-20.43,5.2)*bell(h-50,5.4)
   +.044*bell(ax-50,14.3)*bell(h-55.3+.24*(ax-50),23.8);
  const glow=.038*bell(x,39)*bell(h-160,24)+.044*bell(x,5.2)*bell(h-85,18)
    +.049*bell(ax-39.6,18.1)*bell(h-98+.1*(ax-35),11);
  const under=.123*bell(h-.83,9.6)+.065*(1-light)*bell(h-14.6,15.8);
  const coverage=.143*smooth(136,172,h)+.17*smooth(51,73,ax)*smooth(78,148,h);
  return lighten(tint(skin,'#bc4c49',light*warmth),light*(glow-hollow)-.068*(1-light)-under-coverage)
 };
 const sectionY=[0,1,2,3,5,7,9,12,15,18,21,24,27,29,31];
 for(let i=0;i<38;i++)sectionY.push(32+i*1.44);
 for(let i=0;i<32;i++)sectionY.push(87+i*1.64);
 sectionY.push(140,143,146,149,153,157,161,165,169,173,177,181,185,189,193,197,201,
  205,208,211,214,216,218,220,221,222,222.7,223.2);
 const faceRows=high?sectionY:sectionY.filter((v,k)=>!(k%2)||k===sectionY.length-1);
 const skull=(a,h)=>{
  const [w,d,z]=section(h),c=cos(a),x=w*sin(a);
  const lift=6.14*smooth(.31,12,h)*(1-smooth(-.41,.71,c))*bell(h-14,23.3);
  return [x+.65*bell(h-13,26),h+lift,c>=0?z+d*pow(c,.745)+relief(x,h)*c:z+d*c]
 };
 patch(L(156,62),faceRows.length-1,1,(u,v,i,j)=>{
  const t=u*2-1,a=t*(.925+(PI-.925)*t*t),h=faceRows[j],p=skull(a,h);
  return [...p,color(p[0],h,a),.5+p[0]/192,(h+15)/277]
 },false,true);
 // Nose apertures are shallow, tilted hollows, with a thin returning alar edge.
 for(const side of [-1,1]){
  patch(L(30,12),L(10,4),1,(u,v)=>{
   const a=u*T,r=.018+.986*v,dx=3.76*(cos(a)+.184*sin(a)-.147*cos(a)*sin(a))*r;
   const h=73.36+.21*side+r*(1.58*sin(a)-.72*cos(a)-.26*sq(cos(a)));
   const x=.35+side*(7.92+dx),ridge=bell(v-.852,.136);
   const k=smooth(.154,.98,v),tone=tint('#80483c',color(x,h),.36+.64*k);
   const depth=front(x,h)+.104+.102*ridge+.094*(1-v);
   return [x,h,depth,lighten(tone,-.098*(1-k)),.5+x/192,(h+15)/277]
  },side>0,true)
 }
 const faceDye=(x,h)=>color(x,h,Math.asin(sat(x/section(h)[0],-.999,.999)));
 const soften=(n,m,t)=>unit([mix(n[0],m[0],t),mix(n[1],m[1],t),mix(n[2],m[2],t)]);
 const surface=(x,h)=>unit([front(x-.42,h)-front(x+.42,h),front(x,h-.42)-front(x,h+.42),.84]);
 // Eyelids, globe, iris and the wet line share a common aperture, from
 // canthus to canthus. A radial cornea chart is separate from the sclera.
 for(const side of [-1,1]){
  const line=eyeY+side*.26,cx=side*(eyeX-.17)+.103,cy=line+.72;
  // Keep these two rim equations in sync with the card blink in travelerExpressionGLSL.
  function eye(q){
   const f=1-q*q,arc=max(.000001,f)**(portrait?.705-.112*abs(q)**5:.752);
   if(portrait){
    const x=side*(eyeX+q*eyeW);
    const guide=line-.113+1.046*q+.178*sin(q*1.89)-.391*bell(q+.82,.238)+.29*bell(q-.61,.32);
    const hi=guide+arc*(5.844-.768*q-.442*q*q-1.452*bell(q+.774,.248)+.062*side);
    const lo=guide-arc*(4.939+.808*q-.646*q*q+.212*bell(q-.183,.377)-.059*side)+.384*arc*smooth(.24,.98,q);
    return {x,hi,lo,arc}
   }
   const x=side*(eyeX+q*eyeW),slope=1.46*q+.168*sin(q*1.87);
   const center=line+slope-.066*f-.237*bell(q+.74,.235)+.31*bell(q-.82,.225);
   const hi=center+arc*(6.68-1.031*q-.472*q*q-.522*bell(q+.74,.232));
   const lo=center-arc*(5.603+.798*q-.521*q*q+.166*bell(q-.19,.379))+.68*arc*smooth(.34,.89,q);
   return {x,hi,lo,arc}
  }
  function globe(x,h){
   const q=(x*side-eyeX)/eyeW;
   if(portrait){
    const dx=(x-cx)*side,dy=h-cy;
    const apex=front(x,line)+.214+1.524*(1-q*q)+2.539*bell(dx,11.38);
    const lens=.351*dx*bell(dx,10.45)*bell(dy,13.19);
    const depth=apex+lens-.034*sq(dy-.889*q)-.0028*sq(dx)*sq(dy/8);
    const outer=front(x,h)+.128,d=depth-outer;
    return outer+.5*(d+sqrt(d*d+.092))
   }
   const cornea=.463*bell(x-cx,9.3)*bell(h-cy,8.67);
   return front(x,h)+.664+2.89*(1-q*q)-.0266*sq(h-line-1.45*q)+cornea
  }
  const rim=L(48,20);
  const q0=portrait?u=>.99942*sin((u-.5)*PI):u=>(u*2-1)*.997;
  const optical=portrait?(n,u,v,p)=>{
   const dx=p[0]*1e3-cx,dy=(p[1]-1.505)*1e3-cy;
   return soften(n,unit([dx/13.1,dy/13.7,1]),.769*(1-smooth(2.8,14.71,abs(dx))))
  }:null;
  g.bone=5;
  patch(rim,L(13,6),6,(u,v)=>{
   const q=q0(u),e=eye(q),h=mix(e.lo,e.hi,v);
   const z=globe(e.x,h)-.136*sq(2*v-1);
   if(portrait){
    const top=e.hi-h,bottom=h-e.lo;
    const shade=.072+.153*smooth(.286,1,v)+.117*sq(q)+.241*bell(top,2.07)+.169*bell(bottom,.873);
    const edge=.87*bell(q+.944,.243)+.587*bell(q-.914,.256)+.189*bell(bottom,.838);
    return [e.x,h,z,lighten(tint('#eee6e1','#b17a73',sat(edge)),-shade)]
   }
   const shadow=.099*smooth(.594,1,v)+.032*sq(1-v)+.083*sq(q);
   const tone=tint('#f4ede5','#ce9a8b',.43*bell(q+.92,.198)+.137*sq(q));
   return [e.x,h,z,lighten(tone,-shadow)]
  },side<0,false,optical);
  // A single painted iris disc, occluded at both lids, carries radial
  // pigment bands, a dark limbus and an off-centre catchlight.
  g.bone=6;
  const R=7.54;
  patch(L(39,18),L(25,9),6,(u,v)=>{
   const dx=portrait?sin(PI*(u-.5))*R*.99978:(u*2-1)*R*.9985,x=cx+dx;
   const p=eye((side*x-eyeX)/eyeW),k=sqrt(max(.001,R*R-dx*dx));
   const bottom=sat(cy-k,p.lo,p.hi-.008),top=sat(cy+k,bottom+.002,p.hi);
   const h=mix(bottom,top,v),dy=h-cy,r=hypot(dx,dy)/R,a=atan2(dy,dx);
   const glint=.216+.429*sat(-dy/R+.23);
   const spoke=.053*sin(51*a+.78*cos(17*a)+r*4.11)+.054*cos(a*31-2.3*r)+.03*sin(91*a);
   const circle=bell(r-.557,.068)*.182;
   let iris=tint('#352021','#aa7744',sat(glint+spoke+circle));
   iris=tint(iris,'#191516',smooth(.822,.993,r));
   iris=lighten(iris,-.341*smooth(.109,.84,dy/R));
   iris=tint('#161217',iris,smooth(.384,.44,r));
   if(portrait){
    iris=tint(iris,'#291922',.68*smooth(.747,.951,r));
    iris=tint('#171119',iris,smooth(.428,.506,r));
    iris=lighten(iris,-.428*bell(p.hi-h,1.975)-.152*bell(h-p.lo,.91))
   }
   return [x,h,globe(x,h)+.146+.093*(1-r*r),iris,.5+dx/(2*R),.5+dy/(2*R)]
  },false,false,optical);
  patch(L(18,10),L(9,4),6,(u,v)=>{
   const t=q0(u),dx=t*(portrait?3.433:3.13),dy=(2*v-1)*sqrt(1-t*t)*(portrait?3.49:3.26),x=cx+dx,y=cy+dy;
   return [x,y,globe(x,y)+.269-.024*(dx*dx+dy*dy)/9,'#141016',.5+dx/(R*2),.5+dy/(R*2)]
  },false,false,optical);
  // The studio and world shaders place the reflections from the
  // active key light on the curved iris rather than baking opaque dots.
  for(const upper of [false,true]){
   g.bone=upper?7:8;
   const direction=upper?1:-1,flipped=(side<0)!==(!upper);
   function lid(q,v){
    if(portrait){
     const e=eye(q),arc=max(.00001,1-q*q)**.551;
     const x=e.x+side*q*q*q*v*(q<0?4.21:7.28),y=upper?e.hi:e.lo;
     const h=y+direction*(upper?14.69:13.71)*(.059+.941*arc)*v;
     const root=globe(e.x,y)-front(e.x,y)+(upper?.884:.553)*arc+.115;
     const fold=.258+.041*q+.007*side-.134*bell(q+.771,.376);
     const pad=upper?.659*bell(v-.115,.135):.324*bell(v-.184,.213);
     const crease=upper?.371*bell(v-fold,.067)*smooth(-.918,-.378,q):.106*bell(v-.424,.159);
     const depth=mix(root,-.197,smooth(0,upper?.829:.942,v))+arc*(pad-crease);
     const warm=upper?.342*bell(v-.129,.377):.218*bell(v-.05,.162);
     const lining=upper?.219*bell(v,.168):.118*bell(v-.029,.07);
     const shadow=upper?.109*bell(v-fold,.065)*smooth(-.936,-.465,q):.021*bell(v-.429,.17);
     const shine=upper?.046*bell(v-.363,.176):.041*bell(v-.192,.171);
     const cast=.197*bell(q-.691,.381)*bell(v,.361);
     const tinting=tint(faceDye(x,h),upper?'#7e4b4f':'#a66a60',warm*arc+cast);
     return [x,h,front(x,h)+depth,lighten(tinting,(shine-lining-shadow)*arc),.5+x/192,(h+15)/277]
    }
    const p=eye(q),{x,hi,lo,arc}=p,y=upper?hi:lo,span=(upper?15.11:16.73)*(.41+.59*arc);
    const h=y+direction*span*v;
    const root=globe(x,y)-front(x,y);
    const pad=upper?.7*bell(v-.132,.145):.51*bell(v-.176,.172)+.077*bell(v-.05,.065);
    const fold=.342+.069*q+.016*side;
    const overlap=.62*bell(q+.754,.224)*bell(v-.12,.21);
    const groove=upper?.52*bell(v-fold,.071)*smooth(-.93,-.28,q):.234*bell(v-.626,.139);
    const rz=front(x,h)+mix(root+.399,-.114,smooth(.007,.974,v))+(pad-groove)*arc+overlap;
    const eyeshadow=upper?.156*bell(v-.113,.271)+.093*bell(v-fold,.081):.018*bell(v-.125,.17);
    const liner=upper?.115*bell(v,.055):.032*bell(v,.072);
    const tintK=upper?.25*bell(v-.186,.334):.113*bell(v-.15,.139);
    const lip=tint(color(x,h),'#a6645b',tintK*arc);
    const pigment=lighten(lip,(-eyeshadow-liner)*arc-.015*sq(q)+.02*bell(v-.221,.114));
    return [x,h,rz,pigment,.5+x/192,(h+15)/277]
   }
   patch(rim,L(18,8),1,(u,v)=>lid(q0(u),v),flipped,false,(n,u,v,p)=>{
    const x=p[0]*1e3,h=(p[1]-1.505)*1e3;
    if(portrait){
     const f=max(smooth(upper?.299:.244,.807,v),smooth(.532,.927,abs(q0(u))));
     return soften(n,surface(x,h),mix(upper?.175:.48,1,f))
    }
    const z=front(x,h),normal=unit([front(x-.9,h)-z,front(x,h-.9)-z,.9]);
    const k=(upper?.12:.36)+(upper?.88:.64)*max(smooth(upper?.39:.19,.965,v),smooth(.69,.988,abs(q0(u))));
    return unit(n.map((a,i)=>mix(a,normal[i],k)))
   });
   patch(rim,L(3,2),1,(u,v)=>{
    const q=q0(u),p=lid(q,0),arc=max(0,1-q*q)**.728;
    if(portrait){
     const y=p[1]-direction*((upper?.894:.758)*arc+.029)*(1-v);
     const z=p[2]-.534*(1-v)+(.265*arc+.053)*sin(v*PI);
     const wet=bell(v-.644,.238)*(.136+.813*bell(q-.013,.568))*(.779+.203*sin(16*q)+.084*sin(36*q));
     const flesh=upper?tint('#502931','#865651',v):tint('#955453','#e6aa93',v);
     const tone=upper?flesh:tint(flesh,'#fff0d1',wet*.74);
     return [p[0],y,z,tint(tone,p[3],smooth(.78,1,v)*.79),.5+p[0]/192,(y+15)/277]
    }
    const width=(upper?.32:.377)*arc;
    return [p[0],p[1]-width*direction*(1-v),p[2]+.156-.32*(1-v),
     tint(upper?'#ac6c5c':'#ce8878',upper?'#6f473c':'#f5d0b9',v)]
   },flipped);
   // Narrow tapered lid edge, with the outer sweep standing clear of the
   // eye. Small groups depart at irregular angles, not as a comb.
   patch(rim,L(4,2),8,(u,v)=>{
    const q=q0(u),p=lid(q,0),span=sin(u*PI)**.64;
    if(portrait){
     const area=max(.00001,1-q*q)**.55;
     const width=upper?.072+(1.871+1.273*q+.135*q*q)*area:.025+.386*area*(1+.623*q);
     const y=p[1]+direction*(width*v-(upper?.71:.158)*area);
     const z=p[2]+.166+.115*sin(PI*v)+front(p[0],y)-front(p[0],p[1]);
     const fade=(upper?.018:.247)+.765*v*v+.567*bell(q+.932,.269)+.061*sq(q);
     return [p[0],y,z,tint(upper?'#25171d':'#854b47',p[3],sat(fade))]
    }
    const base=upper?.17+1.18*span*(1+.51*q):.29*span*(.78+.61*q);
    const y=p[1]+direction*(v*base-.12*span);
    return [p[0],y,p[2]+.219+.158*v,
      tint(upper?'#372126':'#8a5a52',p[3],(upper?.49:.62)*v**3+.33*sq(q))]
   },flipped);
   if(upper)patch(L(10,6),L(4,2),8,(u,v)=>{
    if(portrait){
     const p=lid(.641+.358*u,0),tail=smooth(0,1,u);
     const x=p[0]+side*2.619*tail;
     const width=.712*sin(PI*u)**.698+.008;
     const y=p[1]+.158+.7*tail+.53*sin(PI*u)+(v-.5)*2*width;
     const z=front(x,y)+(p[2]-front(p[0],p[1]))*(1-.72*tail)+.448;
     const blend=.063+.547*abs(2*v-1)**3+.29*tail;
     return [x,y,z,tint('#291a21',p[3],sat(blend))]
    }
    const t=.69+.307*u,p=lid(t,.018);
    const y=p[1]+u*u*(2.5+side*.071)+(v-.5)*1.97*(1-u*.99);
    const x=p[0]+side*3.14*u*u;
    return [x,y,front(x,y)+.743+(p[2]-front(p[0],p[1]))*(1-u),'#342120']
   },side<0);
   const number=upper?L(45,14):L(10,4);
   for(let j=0;j<number;j++){
    const pos=(j+.18+.58*rand())/number,t=mix(upper?-.748:-.177,.956,pos);
    const p=lid(t,.008),reach=(upper?6.42:2.57)*(.612+.371*rand())*(.67+.507*pos);
    const dx=side*reach*(-.06+.807*pos+.17*rand()),slope=.29+.234*rand();
    const tip=.191+.255*rand(),w=(.336+.289*rand())*(upper?1:.55);
    const tone=upper?'#291f21':'#8b6156';
    patch(1,L(6,3),8,(u,v)=>{
     if(portrait){
      const length=reach*(.591+.262*smooth(.02,.49,pos)+.128*cos(j*2.106));
      const flick=sin(j*2.113)*.161;
      const x=p[0]+v*(.949*dx+side*length*flick)+(u-.5)*w*.732*(1-.95*v*v);
      const y=p[1]+direction*(length*v*(slope*.549+tip*v*.973)-.18+flick*v);
      return [x,y,p[2]+.26+length*v*(.95-.253*v),lighten(tone,.087*v)]
     }
     const bend=v*reach;
     return [p[0]+dx*v+(u-.5)*w*(1-.948*v),p[1]+direction*(bend*(slope+tip*v)-.051),
      p[2]+.20+bend*(.867-.243*v),lighten(tone,v*.075)]
    },!upper)
   }
  }
  g.bone=8;
  patch(L(12,6),L(4,2),1,(u,v)=>{
   if(portrait){
    const q=mix(-.999,-.787-.052*sin(PI*v)+.053*(1-v),u),p=eye(q);
    const h=mix(p.lo,p.hi,v),r=sin(PI*v)*sin(PI*u);
    const ridge=bell(v-.31-.25*u,.173)*bell(u-.383,.262);
    const tone=tint('#8c4d4b','#e6a18c',sat(.211+.337*r+.132*v+.231*ridge));
    const z=globe(p.x,h)-.136*sq(2*v-1)+.089+.073*r+.097*ridge-.238*u*u;
    return [p.x,h,z,tone]
   }
   const q=-.996+u*.154,p=eye(q),y=mix(p.lo,p.hi,v),w=sin(PI*v)*u;
   return [p.x,y,globe(p.x,y)+.31-.58*u+.29*w,tint('#ae695f','#f0bba0',.51*v)]
  },side<0);
  // Tint the soft base on the skin. Individual hairs keep the brow material.
  g.bone=9;
  const arch=q=>{
   const t=(q+1)*.5,x=side*(eyeX+q*21.91+.368),f=max(0,sin(PI*t));
   if(portrait){
    const y=line+14.312+.204*side+.073*q+2.976*f**.775+.706*sin(PI*(t*2-.906))-1.34*smooth(.659,.993,t);
    const half=(2.671-.279*q)*(.314+.686*f**.412)*(1-.907*smooth(.695,.997,t));
    return [x,y,half]
   }
   const y=line+15.97+.29*side+.178*q+3.09*f+.694*sin(PI*(t*2-.987));
   const half=(2.46-.63*q)*(.13+.87*f**.507)*(1-.69*smooth(.69,1,t));
   return [x,y,half]
  };
  patch(L(35,17),L(8,3),portrait?1:8,(u,v)=>{
   const [x,y,k]=arch(u*2-1),h=y+k*(2*v-1)+.18*sin(5*u+v);
   if(portrait){
    const strength=sin(PI*v)**.774*(.642+.176*bell(u-.572,.387))*(.117+.883*smooth(.001,.193,u))*(1-.78*smooth(.876,1,u));
    const z=front(x,h)+.153+.181*sin(PI*v)-.151*sq(2*v-1)-.154*bell(u,.084);
    return [x,h,z,tint(faceDye(x,h),'#301d21',strength),.5+x/192,(h+15)/277]
   }
   const strength=sat(.69-.384*sq(2*v-1)-.408*bell(u,.177)-.053*bell(u-.79,.39));
   return [x,h,front(x,h)+.438+.21*sin(PI*v),tint(color(x,h),'#3e2c2a',strength)]
  },side<0,false,portrait?(n,u,v,p)=>soften(n,surface(p[0]*1e3,(p[1]-1.505)*1e3),.897):null);
  for(let j=0;j<L(72,20);j++){
   const u=.957*(j+.668*rand())/L(72,20),layer=rand(),width=.277+.193*rand();
   const reach=.052+.074*rand(),slope=.927-.847*u+.1*rand();
   const tone=tint('#624d46','#9a7a70',rand()*.79);
   patch(1,L(4,2),8,(a,b)=>{
    if(portrait){
     const t=u+min(.999-u,reach*(.369+.631*smooth(.01,.236,u)))*b;
     const [x,y,k]=arch(t*2-1);
     const lane=1.387*(layer-.507)+(.224+.287*slope-.286*layer)*(2*b-1)+.143*sin(PI*b);
     const h=y+lane*k+(a-.5)*width*.824*(1-.962*b);
     const cast=.106+.361*b*b+.297*bell(b,.178)+.477*bell(t,.175);
     const ink=tint('#291922',tone,.336+.129*layer);
     return [x,h,front(x,h)+.415+.066*sin(PI*b),tint(ink,faceDye(x,h),sat(cast))]
    }
    const t=min(.999,u+reach*b*(.34+.66*smooth(0,.196,u)));
    const [x,y,k]=arch(t*2-1),h=y+(-1.14+1.64*layer+slope*b+.19*sin(PI*b))*k+
     (a-.5)*width*(1-.93*b);
    return [x,h,front(x,h)+.785+.069*sin(b*PI),lighten(tone,.073*b)]
   },portrait?side<0:side>0)
  }
  g.bone=0;
 }
 g.bone=10;
 // Vermilion border, cupid's bow, inner crevice and lip pad. The two
 // halves meet along a shallow, asymmetric seam.
 function lips(t){
  if(portrait){
   const wing=abs(t),arc=sat(1-t*t)**.819,tip=bell(wing-.268,.206);
   const x=t*21.894+.137*arc;
   const h=lipY+.257+1.954*sq(t)+.143*t-.208*bell(t,.193)+.235*tip-.457*bell(wing-.554,.273);
   return {x,h,arc,upper:arc*(5.612+1.277*tip-.377*bell(t,.194)),lower:arc*(6.992+1.412*bell(t,.624)-.761*bell(wing-.731,.183))}
  }
  const s=1-t*t,arc=sat(s)**.765,tip=bell(abs(t)-.286,.176);
  const x=t*21.61+.12*arc;
  const h=lipY+1.38*sq(t)+.085*t-.278*bell(t,.138)+.409*tip-.22*bell(abs(t)-.54,.21);
  return {x,h,arc,upper:arc*(5.31+1.24*tip-.58*bell(t,.198)),lower:arc*(6.21+1.23*bell(t,.716))}
 }
 patch(L(46,20),L(5,2),7,(u,v)=>{
  const {x,h,arc}=lips((2*u-1)*.998);
  if(portrait){
   const t=abs(u*2-1),y=h+(v-.5)*arc*(1.146+.298*bell(t,.182));
   const edge=smooth(.734,.992,t),wet=tint('#693536','#be6d60',.597*sq(2*v-1));
   const z=front(x,y)+1.489*arc+.125+.089*arc*sq(2*v-1);
   return [x,y,z,tint(wet,faceDye(x,y),edge*.968),u,.45+.1*v]
  }
  const y=h+(v-.5)*arc*.88;
  return [x,y,front(x,y)+1.615*arc+.142,tint(tint('#803e3b','#b2645a',sq(2*v-1)),color(x,y),smooth(.68,1,abs((u-.5)*2))*.83)]
 });
 for(const upper of [false,true]){
  patch(L(54,25),L(13,6),7,(u,v)=>{
   const t=.999*(2*u-1),p=lips(t);
   if(portrait){
    // Let the vermilion sink into its own skin hue and surface normal.
    // Both lobes share the crease and UV band with the shader's wet line.
    const a=abs(t),inner=(upper?.355:.451+.116*bell(t,.238))*p.arc;
    const h=p.h+(upper?1:-1)*mix(inner,upper?p.upper:p.lower,v);
    const roll=sin(PI*v)**1.586;
    const pad=upper?1.18+.341*bell(t,.251):1.271+.366*bell(t,.512);
    const shape=1.578*(1-smooth(.016,.852,v))+pad*roll;
    const ridge=.027*sq(sin(t*32+1.7*v+.49*sin(t*49)))*roll;
    const z=front(p.x,h)+mix(.115,-.174,smooth(.654,1,v))+p.arc*(shape+ridge)*(.91+.09*p.arc);
    const tinting=tint(upper?'#a75558':'#b85d5b',upper?'#df897f':'#efa798',.341+.354*roll+.131*(1-a));
    const rim=smooth(upper?.49:.357,.897,v),corner=smooth(.58,.928,a);
    const wet=.032*bell(v-.383,.162)*bell(t+.175,.525);
    const pigment=lighten(tinting,-.052*a*a-.197*bell(v,.179)+(upper?0:wet));
    const match=faceDye(p.x,h);
    const cast=(upper?.014:.054)*smooth(.298,.851,v)+.042*corner;
    const dye=tint(pigment,lighten(match,-cast),1-(1-rim)*(1-corner));
    return [p.x,h,z,dye,u,.5+(upper?1:-1)*(.048+.452*v)]
   }
   const h=p.h+(upper?1:-1)*((upper?p.upper:p.lower)*v+.287*p.arc*(1-v));
   const k=sin(PI*v),outer=smooth(.68,1,v);
   const puff=upper?1.31+.499*bell(t,.264):1.94+.345*bell(t,.51);
   const ridge=.122*sq(sin(37*t+2*v+.4*sin(t*55)))*k;
   const z=front(p.x,h)+.158+p.arc*(1.739*(1-v)**1.08+puff*k+ridge)*(.87+.13*p.arc);
   const hue=tint(upper?'#a84b49':'#ba5755',upper?'#d4786b':'#ee9e8e',.28+.41*k+.142*(1-abs(t)));
   const edge=outer*(.96+.04*abs(t))+1.51*abs(t)**3,gloss=.076*bell(v-.541,.18)*bell(t+.179,.52);
   return [p.x,h,z,lighten(tint(hue,color(p.x,h),sat(edge)),-.043*sq(t)-.132*bell(v,.147)+(upper?0:gloss)),
    u,.5+(upper?1:-1)*.5*v]
  },!upper,false,portrait?(n,u,v,p)=>{
   const f=max(smooth(.317,.79,v),smooth(.49,.934,abs(2*u-1)));
   const x=p[0]*1e3,h=(p[1]-1.505)*1e3;
   return soften(n,surface(x,h-8.73*(1-smooth(5,65,h))),mix(upper?.144:.287,1,f))
  }:null)
 }
 g.bone=0;
 // Black layered shag. The scalp is closed everywhere under the
 // headband. Above it, each lock has an elliptical cross section with
 // a longitudinal chart, plus finer separate tapered strands.
 const black='#141418',ash='#242329',ink='#111218';
 if(appearance?.hair===3)buildCroppedHair(g,detail,appearance);
 else{
 // Per-feature streams prevent a change in tessellation from restyling the hair.
 seed=50711;
 const hairTone=(a,v=.5)=>lighten(black,.025*sin(11*a+4*v)+.012*cos(36*a-3.56*v)-.027*(1-v));
 const capRows=[
  [-53,83,47,-68],[-41,91,51,-68],[-29,95,55,-67],[-15,94,62,-62],
  [1,90,71,-55],[16,87,82,-46],[36,84,92,-35],[54,81,99,-26],
  [77,77,105,-18],[98,76,106,-16],[118,77,107,-15],[142,80.3,107,-14.7],
  [162,82.07,108.92,-14.7],[179,79.41,106.3,-15.8],[192,73.94,98.65,-17.1],
  [207,63.54,85.3,-19.6],[218,50.67,67.78,-21.2],[226,36.4,48.3,-22.6],
  [231,19.4,28.31,-23.9],[232.3,10.11,15.3,-24],[232.7,.9,1.3,-24]
 ];
 const capCache=new Map();
 function hairSize(y){
  const key=Math.round(y*10),saved=capCache.get(key);if(saved)return saved;
  const h=sat(key*.1,-53,232.7);let i=0;
  while(i<capRows.length-2&&capRows[i+1][0]<h)i++;
  const a=capRows[max(i-1,0)],b=capRows[i],c=capRows[i+1],d=capRows[min(i+2,capRows.length-1)];
  const span=c[0]-b[0],v=(h-b[0])/span;
  const k=j=>mix(b[j],c[j],v*v*(3-2*v))+v*(1-v)*span*((1-v)*(c[j]-a[j])/(c[0]-a[0])-v*(d[j]-b[j])/(d[0]-b[0]));
  const vals=[k(1),k(2),k(3)];capCache.set(key,vals);return vals
 }
 const roots=a=>{
  const q=abs(a);
  return 188-2.36*bell(a+.092,.131)-11*smooth(.27,.68,q)-23*smooth(.48,.925,q)-
   30*smooth(.85,1.24,q)-129*smooth(1.19,1.78,q)-23*smooth(1.58,2.62,q)+
   4.4*sin(6*a+1.37)*smooth(1.16,1.84,q)-2.3*cos(11.2*a)+1.2*sin(24*a)
 };
 function mantle(a,h,r=0){
  const [w,d,z]=hairSize(h),fall=1-smooth(65,149,h);
  const wave=.63*sin(11.1*a+1.5*sin(3.3*a)+h*.027)+.35*sin(25*a+1.4*sin(.054*h-1.6*a));
  const spread=(1-smooth(216,232.6,h))*(1.33+1.52*fall)*wave;
  const line=-.082+.041*sin(.077*h);
  const hollow=3.72*bell(a-line,.063)*smooth(172,195,h)*(1-smooth(224,232.7,h));
  const lift=(2.62*bell(abs(a-line)-.431,.342)-1.48*bell(a-line,.13))*
   smooth(186,224,h)*(1-smooth(229,232.7,h))*max(.18,cos(a));
  const side=max(0,1-sq(cos(a)));
  return [(w+r+spread-hollow)*sin(a)+fall*1.6*sin(.08*h),h+lift,
   z+(d+r+spread-hollow)*cos(a)+fall*6.18*side*cos(.055*h+a*3.5)]
 }
 patch(L(112,49),L(35,17),5,(u,v)=>{
  const a=(u-.5)*T,root=roots(a),h=mix(root,232.7,1-(1-v)**1.49);
  const t=(232.7-h)/285,f=smooth(0,9,h-root);
  const r=-4.55*(1-f)*max(0,cos(a))+.31*cos(a*43+4.6*t);
  return [...mantle(a,h,r),hairTone(a,t),.49+.976*(u-.5),t]
 });
 // A transported normal frame around the centreline gives the lock real
 // thickness in profile. Its root contour is buried, its last millimetre
 // is tapered, and the seam lies on the inward side.
 function lock(rows,width,deep,dir,hue,n,m,wisps,twist=0){
  const section=t=>curve(rows,t);
  const phase=rand()*T,uv=.099+.802*rand(),extent=width*.0081;
  const scale=dir[3]||1;
  const arc=(v,a,slip=0,rise=0)=>{
   const p=section(v),t=unit(diff(section(min(1,v+.008)),section(max(0,v-.008))));
   let d=[dir[0]+.18*twist*sin(v*5.4),dir[1]*sq(1-v),dir[2]];
   const sideways=unit(cross(t,d)),normal=unit(cross(sideways,t));
   const rot=a+twist*sin(v*PI)*.493+.067*sin(4.5*v+phase);
   const wiggle=1+.036*cos(4*rot+phase+.82*v)+.031*sin(7*rot-2.18*v+phase);
   const bulb=smooth(.016,.293,v);
   const w=width*max(.006,p[3]??1)*wiggle*(.15+.85*bulb);
   const feather=smooth(.61,.965,v);
   const turn=.89*feather*sin(phase+v*5.7);
   p[0]+=turn*.105*width;
   p[1]+=feather*width*sqrt(max(.001,p[3]))*(.19*abs(sin(rot))+.078*sin(rot*2.121+phase));
   p[2]+=turn*.039*width;
   const lat=w*sin(rot)+slip;
   const q=w*deep*cos(rot)+rise;
   return [p[0]+sideways[0]*lat+normal[0]*q,p[1]+sideways[1]*lat+normal[1]*q,
    p[2]+sideways[2]*lat+normal[2]*q]
  };
  const tone=(a,v)=>{
   const fold=.021*cos(4*a+phase+v*.98)+.018*sin(a*7-1.67*v);
   const light=(fold+.019*bell(v-.34,.24)-.049*(1-max(0,cos(a))))*scale;
   return lighten(hue,light-.021*sq(2*v-1))
  };
  patch(n,m,5,(u,v)=>{
   const a=(u-.5)*T;
   return [...arc(v,a),tone(a,v),uv+(u-.5)*extent,v]
  });
  for(let k=0;k<wisps;k++){
   const edge=k%3===0,sign=k%2?1:-1,a=sign*(edge?1.044+.52*rand():.043+.87*rand());
   const p=rand()*T,lo=.056+.181*rand(),limit=.823+.176*rand();
   const bend=(edge?.99+rand()*2.32:.24+rand()*.51)*sign;
   const offset=(rand()-.43)*.426,depth=.37+.91*rand(),w=.169+.422*rand();
   const c=lighten(hue,-.02+.068*rand());
   patch(1,max(7,m-4),5,(u,t)=>{
    const v=mix(lo,limit,t),wave=sin(PI*t);
    const s=bend*wave*(.43+.71*t+.11*sin(7*t+p))+w*(u-.5)*(.044+.956*wave**.691);
    const d=depth*wave-.49*(1-wave);
    return [...arc(v,a+offset*wave,s,d),c,uv+a*extent/T+w*(u-.5)*.0024,v]
   })
  }
 }
 // The nape has a shadowed inner layer and two diverging outer layers.
 // Six irregular S-bends per side keep the tips away from the neck.
 for(let layer=0;layer<2;layer++){
  const count=layer?22:24;
  for(let j=0;j<count;j++){
   if(!high&&(j%2===1&&j!==count-1))continue;
   seed=1601+layer*173000+j*20769;
   const f=(j+.26+.47*rand())/count,raw=mix(1.157,T-1.157,f),a=raw>PI?raw-T:raw;
   const sign=a<0?-1:1,edge=1-smooth(1.18,1.92,abs(a)),phase=rand()*T;
   const bottom=(layer? -26:-47.8)+14*(rand()-.56)+3.72*sin(a*9.38)+4.28*edge;
   const top=(layer?206:156)+rand()*10;
   const spread=layer?2.29:-.48,drift=.041+.038*rand();
   const rows=[];
   for(let i=0;i<=9;i++){
    const t=i/9,y=mix(top,bottom,t),swing=1-smooth(46,154,y);
    const turn=sign*(.107*smooth(.16,.51,t)+drift*sin(t*10.1+phase)*(.36+.64*swing));
    const offset=spread+1.84*sin(11*t+phase)*swing+2.21*sq(sin(PI*t))-3.26*sq(1-t);
    const p=mantle(a+turn,y,offset);
    p[0]+=sign*(.74+4.46*sin(13.3*t+phase)+2.19*sin(19*t+2*phase))*swing;
    p[2]+=swing*(3*sin(11*t+phase)+edge*(7.9+8.6*t));
    p[1]+=2.3*swing*cos(22*t+phase);
    rows.push([...p,.008+.98*(1-smooth(.751,.996,t))+.032*sin(2*PI*t+phase)]);
   }
   const inkColor=lighten(black,(rand()-.41)*.066+(layer?.021:-.017));
   lock(rows,(layer?8.1:9.4)*(1+.33*rand())*(high?1:1.21),.449,[sin(a),.49,cos(a)],inkColor,L(9,5),L(26,11),L(4,0),.68*sin(phase))
  }
 }
 // Short, uneven layers underneath the outer nape soften its silhouette.
 if(high)for(let i=0;i<15;i++){
  seed=207517+12281*i;
  const a=mix(1.36,4.93,(i+.36*rand())/15),phase=T*rand(),rows=[];
  for(let j=0;j<7;j++){
   const t=j/6,h=mix(74,-50.3+5.25*cos(phase),t);
   const p=mantle(a+.049*sin(phase+6*t),h,2.14+1.74*sin(t*8.25+phase)-5.3*(1-t));
   p[0]+=3.29*t*sin(phase+8.3*t);
   rows.push([...p,.03+.94*(1-smooth(.647,.97,t))])
  }
  lock(rows,4.88+1.44*rand(),.48,[sin(a),.18,cos(a)],lighten(black,.009+rand()*.029),7,17,2,.66*cos(phase))
 }
 // From the quiet centre part, the crown falls in swept fans. A single
 // band of highlights across a spherical cap would hide these turns.
 for(const side of [-1,1]){
  for(let k=0;k<13;k++){
   if(!high&&k%2)continue;
   seed=918473+side*15409+k*77834;
   const p=(k+.22+.3*rand())/13,angle=.47+p*2.225,phase=rand()*T;
   const a=side*angle;
   const rows=[];
   for(let i=0;i<=7;i++){
    const t=i/7,h=232.16-(232.16-mix(149,93,smooth(.63,1.76,angle)))*t**1.79;
    const q=mantle(a+side*(.27*sin(.96*PI*t)-.106*t+.051*sin(phase+t*3.91)),h,-1.86+4.11*sin(t*PI));
    q[0]-=(1-t)*2.13;
    q[1]+=1.44*sq(sin(PI*t));
    rows.push([...q,.126+.83*sin(t*PI)**.827]);
   }
   lock(rows,6.2+2.55*rand(),.37,[sin(a),1.13,cos(a)],lighten(black,(rand()-.42)*.059),L(8,5),L(20,10),L(3,0),sin(phase))
  }
 }
 // Forelock profiles run over the forehead rather than through it.
 // The part is left of centre. Its two longest fringe tips graze the brow.
 const fronts=[
  [[-7.6,223.7,17,.29],[-6.7,217.9,54,.63],[-4.6,207.7,76,.72],[-2.9,191.2,91,.81],[-2.7,177.1,95.1,.72],[-5.33,161.51,94.08,.391],[-10.13,151.23,91.2,.006]],
  [[-9.8,227,14,.28],[-13.1,222,51,.727],[-21.6,207.9,77.4,1],[-29.15,189.46,89.33,.91],[-38,174,86.6,.73],[-43.4,161.7,80.3,.368],[-42.1,151.5,76.1,.008]],
  [[-11.4,227,9,.27],[-18,219,51,.78],[-30,207,75,1],[-44.3,187.9,79.4,.914],[-53.42,167.4,74.8,.72],[-56.61,152.7,68.9,.46],[-59.2,139.7,57.9,.007]],
  [[-10.4,225,0,.26],[-29,218,44,.68],[-49,194,62,1],[-60,170,62,.91],[-66.5,149,51,.56],[-69,134,42.6,.018]],
  [[-5.8,225.1,11,.27],[-.44,222.1,49.2,.661],[4.02,213.63,73,.84],[6.19,198.5,89.2,.997],[9.67,180,96.8,.92],[14.37,162.18,97.4,.817],[19.69,151.62,93.4,.427],[22.34,147.1,90.6,.013]],
  [[-4.6,226.6,9,.27],[6.13,220.15,53,.68],[15.7,206.4,80,1],[20.72,186.49,93.9,.97],[25.67,167.3,94.1,.81],[32.6,154.8,89.64,.63],[37.89,151.5,85.04,.012]],
  [[-3.6,228.1,3,.29],[14,221,47,.71],[28.3,205,75.26,1],[33.45,182,88.01,.97],[40.63,164.39,84.11,.81],[48.21,151.93,76.43,.59],[52.29,148.41,68.1,.015]],
  [[1,226,-2,.224],[23,218,42,.76],[41,197,70,1],[49.4,176,76,.94],[54.77,155.45,69,.68],[57.67,146.7,63.02,.376],[56.12,138.7,58,.01]],
  [[2,221,0,.21],[31,209,43,.75],[50.9,193,61,1],[63.5,171,56,.94],[69.3,150.3,47,.67],[68.8,130.25,36.43,.012]]
 ];
 const near=[4.18,8.72,9.38,8.27,8.43,9.87,9.3,8.85,8.44];
 for(let k=0;k<fronts.length;k++){
  seed=4481+k*90877;
  const a=k<4?-.36:.39;
  lock(fronts[k],near[k],.428,[a,.93,1],lighten(black,.016+.018*cos(k*4.368)),
    L(12,6),L(27,14),L(8,1),.81*sin(2.27*k+.43));
 }
 // Finer in-between locks leave narrow, unequal gaps along the part.
 for(const [s,j,offset,y0,depth]of [[1,4,-4.8,138,92],[1,5,2.1,141,86.4],[1,6,-1.4,142,76],
   [1,7,2.3,136,66],[-1,1,4.3,148,84.4],[-1,2,-1.1,141,63.1],[-1,3,-3.4,135,45.2]]){
  seed=34711+j*35191;
  const rows=fronts[j].map(([x,y,z,w],i)=>{
   const t=i/(fronts[j].length-1);
   return [x+t*offset+s*1.27*sin(t*PI),mix(y,y0,t**5),mix(z-2.17+3.45*sin(PI*t),depth,t**4),w]
  });
  lock(rows,1.15+.799*rand(),.48,[s*.46,.85,1],tint(black,ash,rand()*.47),L(6,4),L(19,8),L(3,0),.83*s)
 }
 for(const side of [-1,1]){
  // Temple hairs fold around the cushion. Two thin layers remain in
  // front of each cup, while longer side pieces turn toward the collar.
  const s=side;
  const locks=[
   [[s*28,218,9,.32],[s*56,194,51,.88],[s*69,160,46,1],[s*72,136,33,.63],[s*68,114,35,.29],[s*65,99,32,.022]],
   [[s*44,205,13,.31],[s*62,179,40,.82],[s*73,156,31,1],[s*78,134,26,.88],[s*73,103,27,.596],[s*73,80,25,.023]],
   [[s*54,185,-18,.33],[s*75,150,15,.79],[s*77,116,22,1],[s*76,88,19,.84],[s*81,61,19,.674],[s*80,31,16,.583],[s*87,0,9,.382],[s*80,-37,11,.02]],
   [[s*70,159,5,.44],[s*77,124,11,.81],[s*80,89,11,1],[s*79,63,7,.93],[s*74,38,11,.96],[s*77,13,10,.73],[s*71,-17,5,.53],[s*81,-51,-7,.013]],
   [[s*66,124,-24,.32],[s*75,89,-11,.81],[s*75,60,-7,1],[s*77,31,-4,1],[s*87,12,-5,.82],[s*91,-11,-17,.62],[s*83,-34,-14,.49],[s*85,-53,-20,.012]],
   [[s*74,125,-26,.22],[s*74,96,-24,.77],[s*83,61,-20,1],[s*91,38,-27,.93],[s*94,16,-27,.79],[s*103,-3,-37,.46],[s*98,-25,-41,.034]],
   [[s*63,119,-18,.28],[s*75,85,-11,.85],[s*68,48,-9,1],[s*73,28,-1,.85],[s*68,0,2,.587],[s*61,-23,8,.161],[s*64,-46,9,.014]]
  ];
  for(let j=0;j<locks.length;j++){
   seed=64577+j*12873+side*93261;
   const phase=rand()*T;
   const rows=locks[j].map(([x,y,z,f],i)=>[x+s*(1-f)*3.74*sin(phase+i*.74),y+side*(1.72+j*.31),z+1.4*cos(phase+.61*i),f]);
   lock(rows,[7.44,8.13,6.41,8.45,9.32,8.07,5.6][j],.473,[s,.44,.67],
     lighten(black,.008+.049*rand()),L(9,5),L(24,12),L(6,1),.87*sin(phase))
  }
 }
 // Shallow arches at the part keep a visible gap over the inner brow.
 // Each hair emerges inside a larger lock and curls clear at its tip.
 for(const side of [-1,1]){
  const s=side;
  for(let i=0;i<L(7,3);i++){
   seed=503561+1839*i+739*side;
   const e=i<3,k=[.116,.217,.76,.16,.67,.37,.85][i],dr=rand()-.5;
   const x=s*(e?13.23+k*26.13:54.46+k*12.01)+dr*3.87;
   const y=(e?151.42+12.31*k:128.44-26.51*k)+dr*10.93;
   const pts=e?[
    [-6+4*s,224.1+1.84*rand(),26,.146],
    [-3+9*s,211,69,.83],
    [-1+s*(5.64+k*19.04),188,93.8-k*8.61,1],
    [x-s*(4.33+7.1*dr),171.49,94.4-k*8.14,.879],
    [x-s*(.92+1.67*dr),mix(171.49,y,.643),92.34-k*9.64,.41],
    [x+s*1.66*dr,y,91.5-k*10.2,.011]]:
    [[s*42,197,56,.162],[s*56.3,172,65,1],[s*(57.69+6*k),154,64-8*k,.928],
     [x+s*.67,136.4,61.3-9.28*k,.694],[x-2.2*s,y+7.2,60.1-8.8*k,.408],
     [x+.7*s,y,58.01-9.2*k,.017]];
   lock(pts,.213+.19*rand(),.54,[s*.47,.662,1],lighten(black,.098+.051*rand()),L(4,3),L(27,11),0,s*.34)
  }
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
