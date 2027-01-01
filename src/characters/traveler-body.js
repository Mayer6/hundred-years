'use strict';
// Adult traveller, 1.74 m reference stature. Metres. +Z front, +Y up.
// The same cross sections drive the face of the crop top, the shoulders
// and the clearance surface used by the separately modelled open jacket.
const travelerSurface=(()=>{
 const {PI,sin,cos,abs,max,min,sqrt,exp,sign}=Math;
 const sat=x=>max(0,min(1,x)),ease=t=>(t=sat(t))*t*(3-2*t);
 const ramp=(a,b,t)=>ease((t-a)/(b-a)),bell=t=>exp(-t*t);
 // Nonuniform Hermite sections keep the derivative continuous through the
 // abdomen and neck and avoid hostile slopes at a sudden taper.
 function profile(data){
  const slopes=data.map((row,i)=>row.map((_,j)=>{
   const a=data[max(0,i-1)],b=data[min(data.length-1,i+1)];
   if(!i||i===data.length-1)return (b[j]-a[j])/(b[0]-a[0]);
   const l=(row[j]-a[j])/(row[0]-a[0]),r=(b[j]-row[j])/(b[0]-row[0]);
   return l*r<=0?0:2*l*r/(l+r)
  }));
  return y=>{
   const n=data.length-1;let k=0;
   while(k<n-1&&data[k+1][0]<y)k++;
   const a=data[k],b=data[k+1],h=b[0]-a[0],t=sat((y-a[0])/h),u=1-t;
   const out=[];
   for(let j=1;j<a.length;j++)out.push(a[j]*u*u*(1+2*t)+b[j]*t*t*(3-2*t)+
     h*(slopes[k][j]*t*u*u-slopes[k+1][j]*t*t*u));
   return out
  }
 }
 // y, half-width, anterior depth, posterior depth, centre of silhouette.
 const torso=profile([
  [1.007,.151,.103,-.122,-.008],[1.028,.146,.102,-.117,-.008],
  [1.052,.140,.099,-.111,-.007],[1.072,.136,.099,-.105,-.006],
  [1.10,.128,.098,-.098,-.005],[1.13,.121,.096,-.092,-.005],
  [1.16,.1175,.092,-.089,-.004],[1.19,.119,.091,-.089,-.004],
  [1.22,.123,.094,-.092,-.004],[1.25,.128,.097,-.098,-.005],
  [1.27,.131,.100,-.101,-.006],[1.282,.133,.108,-.102,-.006],
  [1.30,.137,.125,-.103,-.006],[1.325,.145,.137,-.104,-.006],
  [1.35,.150,.133,-.102,-.007],[1.37,.153,.121,-.100,-.008],
  [1.39,.157,.104,-.095,-.009],[1.405,.161,.094,-.091,-.010],
  [1.420,.167,.078,-.081,-.011],[1.430,.164,.069,-.076,-.012],
  [1.438,.150,.060,-.071,-.013],[1.446,.130,.051,-.066,-.014],
  [1.454,.101,.043,-.064,-.015],[1.463,.066,.034,-.064,-.016],
  [1.475,.048,.029,-.065,-.019],[1.485,.042,.027,-.067,-.020],
  [1.502,.0405,.027,-.069,-.020],[1.525,.0415,.029,-.070,-.020],
  [1.546,.043,.031,-.071,-.020],[1.56,.044,.032,-.072,-.020]
 ]);
 function point(y,a){
  const [radius,fr,bk,zc]=torso(y),u=sin(a),v=cos(a),x=radius*u;
  let z=zc+(v>=0?fr-zc:zc-bk)*v;
  if(v>0){
   const front=ramp(0,.55,v),across=abs(x);
   // Clothed front. A continuous bridge holds the garment away from the
   // sternum. The central shaping and rib knit remain present in profile.
   const support=bell((y-1.332)/.048);
   z+=front*support*(.023*bell((across-.062)/.046)-.004*bell(x/.025));
   const abdomen=bell((y-1.186)/.093);
   z+=front*abdomen*(.0028*bell((across-.034)/.024)-.0016*bell(x/.009));
   z+=.0035*bell((y-1.085)/.044)*bell(x/.056);
   // Skin folds and shallow umbilical depression, sculpted into the body.
   const pocket=bell((y-1.131)/.0085)*bell(x/.0055);
   z-=.0054*pocket+.0012*bell((y-1.136)/.004)*bell(x/.011);
   z+=.00095*bell((y-1.124)/.0037)*bell(x/.009);
   const edge=1.089+.056*across/.135;
   z-=.0019*bell((y-edge)/.009)*bell((across-.101)/.032);
   // Collar bones flow out from the notch just below the throat.
   const ridge=1.425+.013*ramp(.009,.090,across)-.006*ramp(.09,.153,across);
   z+=front*.0032*bell((y-ridge)/.0048)*bell((across-.070)/.066);
   z-=front*.0038*bell(x/.016)*bell((y-1.434)/.011);
   z+=front*.0018*bell((across-.021-.26*(y-1.466))/.008)*bell((y-1.47)/.041)
  }else{
   // A slight lumbar channel and the two scapular planes.
   z+=.0034*bell(x/.013)*bell((y-1.243)/.208);
   z-=.0046*bell((abs(x)-.064)/.040)*bell((y-1.40)/.048);
   z+=.0019*bell((abs(x)-.041)/.017)*bell((y-1.092)/.017)
  }
  return [x,y,z]
 }
 return {profile,point,bell,ease,ramp,sat}
})();
function travelerTorsoPoint(y,theta){return travelerSurface.point(y,theta)}

// All detail is modelled with cross sections and per-vertex pigments.
// Only visible skin is generated. The athletic top and two cut-and-sewn
// panels of shorts form the opaque torso and pelvic surfaces themselves.
function buildTravelerBody(g,detail=1,appearance=null){
 const covered=!!appearance&&(appearance.frame===1||appearance.wear!==0);
 const sport=appearance?.wear===2;
 const {PI,sin,cos,abs,sqrt,round,exp,min,max,hypot,sign}=Math,T=2*PI;
 const {point,profile,bell,ramp,ease}=travelerSurface;
 const fine=detail>.72,num=(hi,lo)=>fine?hi:lo;
 const old=[g.material,g.uvFace,g.bone];g.uvFace=null;g.bone=0;
 const mix=(a,b,t)=>a+(b-a)*t,add=(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]],
  sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],mul=(a,t)=>[a[0]*t,a[1]*t,a[2]*t];
 const cross=([a,b,c],[d,e,f])=>[b*f-c*e,c*d-a*f,a*e-b*d];
 const norm=p=>mul(p,1/(hypot(...p)||1));
 const rgb=(r,g,b)=>'#'+(0x1000000+(max(0,min(255,round(r)))<<16)+
   (max(0,min(255,round(g)))<<8)+max(0,min(255,round(b)))).toString(16).slice(1);
 const skin=(light=0,red=0,cool=0)=>rgb(237+light+red-2*cool,193+light-red*.66-cool,175+light-red*.68+cool);
 const slate=(bright=0,edge=0)=>rgb(38+bright+edge,37+bright+edge*.17,40+bright-edge*.55);
 const sage=(bright=0)=>sport?rgb(53+bright,54+bright*.94,59+bright*.91):rgb(101+bright,104+bright*.98,93+bright*.89);
 // Evaluate a surface only once per vertex. Derivatives use the final
 // shaped grid, shared across the longitude seam and mirrored halves.
 function grid(nx,ny,mat,fn,pigment,reverse=false,loop=false,checkFold=false){
  g.material=mat;
  let prev=null,row=null,next=null;
  const ring=j=>{
   const v=j/ny,r=[];
   for(let i=0;i<(loop?nx:nx+1);i++){
    const u=i/nx,p=fn(u,v);
    r.push({p,c:typeof pigment==='function'?pigment(u,v,p):pigment})
   }
   if(loop)r.push(r[0]);return r
  };
  const face=(a,b,c)=>{
   if(reverse){const tmp=b;b=c;c=tmp}
   let na=a.n,nb=b.n,nc=c.n;
   if(checkFold){
    const d=cross(sub(b.p,a.p),sub(c.p,a.p)),n=add(add(na,nb),nc);
    if(d[0]*n[0]+d[1]*n[1]+d[2]*n[2]<0){
     const tmp=b;b=c;c=tmp;nb=b.n;nc=c.n
    }
   }
   if(g.shadedTri)g.shadedTri(a.p,b.p,c.p,a.c,b.c,c.c,na,nb,nc);
   else if(g.smoothTri)g.smoothTri(a.p,b.p,c.p,a.c,na,nb,nc);
   else g.tri(a.p,b.p,c.p,a.c)
  };
  row=ring(0);
  for(let j=0;j<=ny;j++){
   next=j===ny?null:ring(j+1);
   for(let i=0;i<(loop?nx:nx+1);i++){
    const u=sub(row[i===nx?nx:i+1].p,row[i===0?(loop?nx-1:0):i-1].p);
    const v=sub((next||row)[i].p,(prev||row)[i].p);
    row[i].n=norm(reverse?cross(v,u):cross(u,v))
   }
   if(prev)for(let i=0;i<nx;i++){
    face(prev[i],prev[i+1],row[i]);face(row[i],prev[i+1],row[i+1])
   }
   prev=row;row=next
  }
 }
 // A raised round piping, following the development of the sewn surface.
 function cord(path,n,r,col,mat=2,facets=5){
  const rings=[];
  for(let j=0;j<=n;j++){
   const u=j/n,p=path(u),t=norm(sub(path(min(1,u+.004)),path(max(0,u-.004))));
   let axis=rings.length?rings.at(-1).n:abs(t[1])<.76?[0,1,0]:[1,0,0];
   const b=norm(cross(t,axis)),normal=norm(cross(b,t));
   rings.push({p,n:normal,b})
  }
  grid(facets,n,mat,(u,v)=>{
   const q=rings[round(v*n)],a=u*T;
   return add(q.p,add(mul(q.n,r*cos(a)),mul(q.b,r*sin(a))))
  },col,false,true)
 }
 const roundBody=(y,a,d=0)=>{
  const p=point(y,a);
  p[0]+=d*sin(a);p[2]+=d*cos(a);return p
 };
 const sides=[-1,1];
 // The underband describes a subtle arch over the front and sits a little
 // lower along the back. The neck scoop and shoulder tops change together.
 const band=a=>1.266+.018*max(0,cos(a))**3+.003*max(0,-cos(a));
 const neckline=a=>{
  const v=cos(a),u=abs(sin(a)),back=v<0;
  const shoulder=(back?1.398:1.352)+(back?.034:.080)*ramp(.025,.79,u);
  if(covered)return mix(1.398,back?1.429:1.415+.014*u,ramp(.07,.64,abs(v)));
  return mix(1.374,shoulder,ramp(.03,.58,abs(v)))
 };
 const abdominalPoint=(u,v)=>{
  const a=u*T;
  return point(mix(1.051-.009*cos(a),band(a)+.002,v),a)
 };
 function middleColor(u,v,[x,y,z]){
  const f=max(0,cos(T*u)),a=abs(x);
  const shadow=6*bell((y-1.113)/.057)*ramp(.068,.147,a)+
    f*10*bell((y-band(T*u))/.015)+11*bell((y-1.055)/.017);
  const pocket=f*bell(x/.0057)*bell((y-1.131)/.0077);
  const tendon=f*bell((a-.036)/.021)*bell((y-1.182)/.083);
  return skin(-shadow+1.6*tendon-53*pocket-3.1*f*bell(x/.009)*bell((y-1.20)/.071),
   2.7*f*bell((y-1.11)/.051)+11*pocket,.88*ramp(.093,.126,a))
 }
 if(!covered)grid(num(116,52),num(50,22),1,abdominalPoint,middleColor,false,true);
 else{
  // Folds gathered at the belt and seams that follow the torso.
  const tucked=(u,v,d=0)=>{
   const a=u*T,y=mix(1.042-.009*cos(a),band(a)+.003,v);
   const ripples=.0026*sin(27*v+1.55*sin(a*3)+.65*cos(a))*bell((v-.28)/.28)
    +.00125*cos(15*v-5*a)+.0012*sin(a*13+v*1.64);
   return roundBody(y,a,d+.0024+(.0062*bell((v-.46)/.39)+ripples)*sin(PI*v))
  };
  grid(num(116,52),num(50,22),2,tucked,(u,v)=>sage(-13*bell(v/.17)+2*sin(15*v-5*u*T)-6*bell((v-1)/.08)),false,true);
  for(const u of [.25,.75])cord(t=>tucked(u,t,.0009),num(27,12),.00093,slate(8));
 }
 grid(num(112,48),num(42,20),1,(u,v)=>{
  const a=T*u,y=v<.43?mix(neckline(a)-.002,1.443,v/.43):mix(1.443,1.56,(v-.43)/.57);
  return point(y,a)
 },(u,v,[x,y,z])=>{
  const f=max(0,cos(u*T));
  const throat=f*bell(x/.029)*bell((y-1.481)/.050);
  const clavicle=bell((y-1.432)/.011)*bell((abs(x)-.052)/.067);
  return skin(-throat*8+clavicle*2-5*ramp(1.494,1.529,y)-6*(1-f)*bell((y-1.40)/.046),
    2.9*clavicle+1.8*bell((y-1.388)/.035),1.3*throat)
 },false,true,true);
 function jersey(a,v,lift=0){
  const y=mix(band(a),neckline(a),v),f=max(0,cos(a)),s=sin(a);
  const ripples=bell((v-.27)/.29)*f*(.00115*sin(28*v+1.8*s*s)+.00036*sin(47*v+3.2*s));
  const tight=.00050*bell((v-.62)/.24)*sin(11*a-.45)*ramp(.27,.94,abs(s));
  const hem=.00108*bell((v-.082)/.047)+.00083*bell((v-.954)/.045);
  return roundBody(y,a,.002+lift+ripples+hem+tight)
 }
 grid(num(140,60),num(38,17),2,(u,v)=>jersey(T*u,v),(u,v,[x,y,z])=>{
  const a=T*u;
  return sage(-8*bell(v/.09)-5*bell((v-.085)/.023)+3*bell((v-.14)/.055)
    -13*bell((v-.96)/.043)+3.2*bell((v-.82)/.15)+2*sin(31*v+sin(a)*1.55)*max(0,cos(a))+
    4*bell((abs(x)-.053)/.047)*bell((y-1.331)/.030)-8*ramp(.88,1,abs(sin(a))))
 },false,true,true);
 // Jacquard binding and a second folded knit line. They use the exact
 // scoop contour, so the seams stay on the cloth at both detail levels.
 for(const edge of [0,1]){
  grid(num(140,60),num(6,3),2,(u,v)=>{
   const a=u*T,d=.0048/(neckline(a)-band(a));
   return jersey(a,edge?1-(1-v)*d:v*d,.00073+.00055*sin(PI*v))
  },(u,v)=>sage(-11+14*sin(v*PI)),false,true,true);
  if(fine)cord(t=>jersey(T*t,edge?.986:.026,.00144),144,.00041,sage(17),2,4)
 }
 // The two straps cross the shoulder crest, under the jacket collar.
 for(const sign of sides){
  grid(num(20,10),num(34,13),2,(u,v)=>{
   const x=.076+.043*u,t=PI*v;
   const d=1.41+.041*sin(t)-.005*u;
   const z=-.011+.070*cos(t);
   return [sign*x,d,z]
  },(u,v)=>sage(-5+3*sin(PI*v)-12*bell((u-.052)/.04)-12*bell((u-.948)/.04)),sign<0)
 }
 // A single section stack spans each arm. Small offsets at the triceps,
 // wrist and elbow avoid cylinder joints even where the sleeves cover them.
 const arm=profile([
  [.944,.239,.050,.021,.022],[.961,.237,.046,.0206,.023],
  [.975,.234,.042,.021,.025],[.989,.231,.036,.0222,.025],
  [1.013,.226,.027,.024,.028],[1.048,.218,.015,.0281,.033],
  [1.085,.211,-.001,.0337,.037],[1.108,.206,-.011,.0355,.038],
  [1.133,.201,-.023,.0342,.036],[1.157,.197,-.031,.034,.035],
  [1.165,.195,-.032,.035,.0354],[1.182,.192,-.032,.034,.037],
  [1.209,.189,-.031,.0358,.039],[1.248,.186,-.027,.039,.042],
  [1.292,.183,-.022,.042,.047],[1.332,.178,-.017,.045,.049],
  [1.372,.17,-.014,.048,.05],[1.399,.163,-.013,.047,.049],
  [1.417,.16,-.013,.043,.046],[1.432,.155,-.013,.035,.037],
  [1.442,.15,-.013,.023,.025],[1.449,.144,-.013,.005,.006]
 ]);
 for(const side of sides){
  g.bone=side<0?1:2;
  grid(num(44,20),num(71,32),1,(u,v)=>{
   const a=T*u,s=sin(a),c=cos(a),y=mix(.944,1.449,v),[x,z,w,d]=arm(y);
   const extensor=bell((y-1.054)/.081)*bell((s-.49)/.36)*max(0,-c);
   const fore=bell((y-1.082)/.06)*bell((s+.31)/.54)*max(0,c);
   const tip=bell((y-1.166)/.014)*max(0,-c)**6;
   const tendon=bell((y-1.008)/.044)*bell((s-.12)/.19)*max(0,c);
   const bone=bell((y-.981)/.009)*max(0,s)**7;
   const dimple=bell((y-1.173-.005*s)/.0055)*max(0,c)**3;
   // Keep a clearance margin only beneath the gathered sleeves. Its
   // folds dip below the nominal radius when the arm turns behind the body.
   const tuck=.0094*ramp(1.11,1.176,y)*(1-ramp(1.33,1.404,y));
   const delta=.0017*extensor+.0019*fore+.004*tip+.00079*tendon+.00142*bone-.0017*dimple-tuck;
   return [side*(x+(w+delta)*s),y,z+(d+delta)*c]
  },(u,v,[x,y,z])=>{
   const a=u*T,c=cos(a),s=sin(a);
   const blue=max(0,c)*bell((s+.18+.12*sin(y*48))/.128)*bell((y-1.041)/.052);
   const elbow=bell((y-1.166)/.031)*(1-.45*c),wrist=bell((y-.981)/.012);
   return skin(-7*max(0,-s)-2.1*blue-6.7*elbow-5.1*wrist,4.5*elbow+2.1*wrist+.9,2.4*blue)
  },side<0,true)
 }
 // Tibia, lateral and medial knee condyles, vastus, tibialis and both
 // gastrocnemius heads share one closed tube. The upper ring follows
 // the cut of each shorts opening, including its upward outer sweep.
 const leg=profile([
  [.328,.137,-.026,.043,.048],[.373,.133,-.023,.049,.056],
  [.407,.130,-.022,.052,.059],[.435,.128,-.020,.052,.059],
  [.461,.125,-.017,.052,.059],[.493,.120,-.012,.050,.056],
  [.523,.114,-.005,.047,.051],[.548,.109,.004,.045,.0475],
  [.573,.105,.008,.046,.047],[.592,.103,.010,.048,.050],
  [.609,.102,.011,.0485,.050],[.628,.101,.010,.049,.052],
  [.660,.100,.005,.052,.057],[.707,.098,-.002,.057,.064],
  [.761,.095,-.007,.065,.073],[.818,.092,-.009,.073,.082],
  [.860,.089,-.009,.077,.088],[.887,.087,-.009,.0795,.092],
  [.916,.084,-.009,.080,.095],[.940,.083,-.009,.078,.094],
  [.970,.082,-.009,.076,.089],[.986,.082,-.009,.074,.086]
 ]);
 const hemline=(s,f)=>.939+.022*s-.003*max(0,-f)+.0017*f;
 const legs=(side,a,v)=>{
  const s=sin(a),f=cos(a),y=mix(.328,hemline(s,f)+.012,v),[x,z,w,d]=leg(y);
  const front=max(0,f),rear=max(0,-f),outer=max(0,s);
  // The small medial bulge sits a little lower than the lateral quadriceps.
  const outerQuad=bell((y-.789)/.121)*bell((s-.58)/.46)*front;
  const drop=bell((y-.664)/.055)*bell((s+.53)/.40)*front;
  const hamstring=bell((y-.747)/.11)*rear*bell((abs(s)-.41)/.45);
  const knee=bell((y-.6015)/.026)*front**6;
  const tendon=bell((y-.56)/.020)*front**7;
  const hollow=bell((y-.582)/.023)*rear**6;
  const fibula=bell((y-.563)/.015)*outer**5;
  const crest=bell((y-.495)/.07)*front*bell((s+.13)/.20);
  const muscles=rear*(bell((y-.453)/.054)*bell((s+.38)/.41)+
     .74*bell((y-.478)/.062)*bell((s-.41)/.50));
  const split=.0019*bell((y-.613)/.026)*front*bell((abs(s)-.54)/.12);
  const dr=(.0031*outerQuad+.0039*drop+.0029*hamstring+.0085*knee+.0026*tendon-.0041*hollow+
    .0023*fibula+.0022*crest+.0031*muscles-split)*ramp(.433,.49,y);
  const torsion=.0018*bell((y-.705)/.148);
  return [side*(x+(w+dr)*s+f*torsion),y,z+(d+dr)*f]
 };
 for(const side of sides){
  g.bone=side<0?3:4;
  if(covered){
   const pant=(u,v,offset=0)=>{
    const a=T*u,p=legs(side,a,v),y=p[1],s=sin(a),f=cos(a);
    const pleat=(.0029*cos(135*y+1.8*s)+.0017*sin(194*y+3.12*f))*bell((y-.57)/.067);
    const boot=.0032*cos(158*y-2.42*f)*bell((y-.454)/.051);
    const dr=offset+(.0045+pleat+boot+.00148*sin(13*a+8*y))*ramp(.391,.465,y)*(1-ramp(.86,.951,y));
    return [p[0]+side*dr*s,y,p[2]+dr*f]
   };
   grid(num(68,32),num(104,49),2,(u,v)=>pant(u,v),(u,v,[x,y,z])=>
    slate((sport?8:1)+3.4*cos(u*T)-3*bell((y-.43)/.039)+2.5*sin(y*86+u*8)),side<0,true);
   for(const u of [.231,.258])cord(t=>pant(u,.167+t*.818,.0009),num(61,24),.0011,slate(sport?29:12));
   continue
  }
  grid(num(72,30),num(121,46),1,(u,v)=>legs(side,T*u,v),(u,v,[x,y,z])=>{
   const a=u*T,s=sin(a),f=cos(a),front=max(0,f),rear=max(0,-f);
   const inside=max(0,-s),h=hemline(s,f),knee=bell((y-.596)/.034)*front**2;
   const fold=bell((y-.587-.008*s)/.006)*rear**4;
   const calves=bell((y-.515)/.063),warm=knee*9+2*calves+3*fold;
   const cast=inside**3*ramp(.62,.93,y),contact=bell((y-h)/.014);
   const veins=bell((y-.69)/.105)*max(0,-s)*bell((f-.10-.19*sin(y*37+side))/.09);
   const value=1.9*front-3.7*rear-9*cast-7*knee-10*fold-12*contact-
     5.3*bell((y-.433)/.012)+2.3*bell((y-.612)/.013)*front**7-
     2.4*bell((y-.574)/.011)*front**3+1.4*bell((s-.37)/.32)*bell((y-.78)/.118);
   return skin(value,warm+1.2+1.8*cast,1.08*rear+.6*inside+1.8*veins)
  },side<0,true)
 }
 // Each leg opening is a complete ring at the top of the thigh. At the
 // inseam it joins the opposite panel. Above, the front and rear curves
 // become single waist sections, so there is no doubled belt or inner cap.
 // u goes from the centre seam to the lateral seam on each panel.
 const hips=profile([
  [.910,.163,.101,.111],[.933,.166,.105,.119],
  [.955,.166,.109,.127],[.973,.163,.110,.131],
  [.991,.159,.110,.130],[1.010,.154,.110,.125],
  [1.033,.149,.110,.116],[1.052,.146,.109,.111],
  [1.070,.143,.107,.108],[1.093,.140,.105,.106]
 ]);
 function cut(side,front,u,v,lift=0){
  const lon=u*PI*.5,ax=sin(lon),az=cos(lon),s=-cos(PI*u),f=front*sin(PI*u);
  const lo=hemline(s,f),hi=1.080-.013*az*front;
  const y=mix(lo,hi,v),[w,d,b]=hips(y);
  const roll=1-ease(v/.76);
  const lower=(w*.5)*(1+s),upper=w*ax;
  const x=mix(upper,lower,roll);
  const sideGather=bell((u-.68)/.31)*bell((v-.24)/.27);
  const fo=sideGather*(.0015*sin(32*v-9*u)+.00082*sin(47*v+3*u));
  const fly=front>0?.0015*bell((u-.052)/.045)*bell((v-.58)/.43):0;
  const fold=front>0?.0019*bell((v-.22-.25*(u-.63)**2)/.05)*bell((u-.72)/.29):0;
  const crease=(front<0?.0056*bell(u/.047)*bell((v-.34)/.31):.0014*bell(u/.047))*ramp(0,.13,v);
  const depth=front>0?d:b;
  // The paired low loops become the single broad seat yoke; accelerating
  // the centre arc leaves a rounded bridge above the inseam.
  const envelope=sqrt(max(0,1-(x/w)**2))*depth;
  const section=mix((front>0?.100:.105)*abs(f),envelope,1-(1-v)**7);
  const seat=front<0?.0055*bell((u-.32)/.225)*bell((v-.39)/.30)*ramp(0,.16,v):0;
  const trim=.0016*bell((v-.034)/.035)+.0009*bell((v-.110)/.022);
  const dr=lift+fo+trim-fold;
  return [side*(x+dr*ax),y,-.008+front*(section+seat+fly-crease+dr*az)]
 }
 const panelColor=(u,v,front)=>{
  const seam=bell(u/.018)*9+bell((1-u)/.016)*5;
  const mottled=1.3*sin(u*29+v*43)*bell((v-.22)/.31);
  const wear=3*bell((u-.71)/.30)*bell((v-.24)/.18);
  return slate(-seam-7*bell(v/.033)-6*bell((v-.093)/.017)-6*bell((v-.90)/.061)+
    3*bell((v-.131)/.032)+wear+mottled+(front===1?.6:0))
 };
 // Two mirrored pieces share the centre of each face. At the inner
 // bottom corner use the common contact point for the hem and body.
 for(const side of sides)for(const front of sides){
  g.bone=side<0?3:4;
  const reverse=side*front<0,p=(u,v,d=0)=>cut(side,front,u,v,d);
  grid(num(48,22),num(40,18),2,p,(u,v)=>panelColor(u,v,front),reverse);
  // Rolled cuff with an inward return lip and contrasting twill.
  grid(num(48,22),num(5,2),2,(u,v)=>p(u,.078*v,.00052+sin(PI*v)*.00063),
    (u,v)=>slate(-4+7*sin(v*PI)),reverse);
  grid(num(48,22),num(3,1),2,(u,v)=>{
   const a=p(u,0,.0005),s=-cos(PI*u),f=front*sin(PI*u);
   return [a[0]-side*.0087*s*(.06+.94*ramp(0,.13,u))*(1-v),a[1]+.0021*(1-v),
     a[2]-.014*(1-v)*f]
  },slate(-11),reverse);
  // Raised single and double-needle seams with a gently abraded edge.
  const hem=t=>p(t,.081,.00113);
  cord(hem,num(39,19),.00068,slate(11,2),2,num(5,4));
  cord(t=>p(.985,t,.00091),num(18,9),.00083,slate(-7),2,num(5,4));
  if(fine){
   cord(t=>p(.963,t,.00114),23,.00038,slate(16,3),2,4);
   cord(t=>p(t,.106,.00118),41,.00041,slate(13,3),2,4)
  }
  if(front>0){
   // Curved front pocket mouth and separate coin seam.
   const opening=(t,lift=.0017,dy=0)=>p(.368+.575*t,.804-.244*sin(t*PI*.55)+dy,lift);
   grid(num(32,13),num(4,2),2,(u,v)=>opening(u,.0014+.0014*sin(PI*v),-.046+.048*v),
    (u,v)=>slate(-7+8*sin(v*PI)),reverse);
   cord(t=>opening(t,.0021,-.046),num(26,11),.00066,slate(10,4),2,4);
   if(fine)cord(t=>opening(t,.0025,-.020),26,.00038,slate(14,6),2,4)
  }else{
   // Two pentagonal back pockets. Use the deformed panel's parameters
   // as the pocket chart so both topstitches hug the underlying fabric.
   const pocket=(t,j,d=0)=>{
    const u=.218+.454*t+.023*(1-j);
    const top=.783-.052*t;
    const bottom=.30-.082*(1-abs(2*t-1))-.028*t;
    return p(u,mix(bottom,top,j),.00165+d+.00125*bell((j-.84)/.14))
   };
   grid(num(24,10),num(21,7),2,pocket,(u,v)=>slate(1.9-6*bell((v-.90)/.02)-6*bell((v-.04)/.047)),reverse);
   for(const [a,b] of [[0,0],[1,0],[0,1],[1,1]]){
    const path=t=>b?pocket(t,a,.00064):pocket(a,t,.00064);
    cord(path,num(17,7),.00073,slate(10,2),2,num(5,4))
   }
   if(fine){
    for(const a of [0,1])cord(t=>pocket(.036+.928*t,a?.929:.038,.00097),18,.0004,slate(16,4),2,4);
    cord(t=>p(.07+.89*t,.79-.069*sin(PI*t),.0022),23,.00075,slate(-8),2,5)
   }
  }
 }
 // Concealed fly, centred at the front; the overlap faces the same way as
 // the real garment on both sides. The belt is supplied by the gear pass.
 g.bone=0;
 const fly=(u,v)=>cut(1,1,u*(.065+.01*v),.35+.54*v,.0019);
 grid(num(7,4),num(20,9),2,fly,(u,v)=>slate(2.5-6*bell((u-.94)/.061)));
 cord(t=>cut(1,1,.071*ramp(.29,.45,t),.29+.59*t,.00265),num(20,9),.00072,slate(11,3),2,4);
 cord(t=>cut(1,1,0,.04+.84*t,.0023),num(30,13),.00093,slate(-10),2,5);
 cord(t=>cut(1,-1,0,.03+.85*t,.002),num(29,11),.00094,slate(-8),2,5);
 g.material=old[0];g.uvFace=old[1];g.bone=old[2]
}
