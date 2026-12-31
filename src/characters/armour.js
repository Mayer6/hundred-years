'use strict';
// Original guard equipment for the illustrated cast. The same stamping and
// silhouette serve all three meshes. Only the sampling density changes.
// quality: 0 street, 1 near, 2 portrait. Heights are in bind-space metres.
function illustratedGuardHelm(g,quality,chin,seed,paint,lathe,tube,egg,shade,blend){
 const {sin,cos,PI,max,min,abs}=Math,tau=PI*2,full=quality===2,mid=quality===0;
 const steel='#2c3c4c',edge='#ad7742',light='#d4aa67',dark='#1c2735',seam='#182431';
 const blood='#781f2b',red='#ac3036',shadow='#481a27',brass='#87603a';
 const phase=(seed>>>5)%29*.074,flourish=.88+.16*((seed>>>2)%13)/12;
 const stream=(seed>>>3)%2?1:-1;
 const mix=(a,b,t)=>a+(b-a)*t;
 const dome=(a,t,relief=0)=>{
  // Elliptic bowl, with an asymmetric nape and shallow fluted panels.
  const phi=.037+t*1.397,lip=max(0,cos(a));
  const groove=.00157*sin(t*PI)*cos(a*8);
  const d=cos(phi),w=.1047*d+groove+relief;
  const y=.162+.109*sin(phi)+.0034*lip*(1-t);
  return [w*sin(a),chin+y,-.011-.008*t+(.1217*d+groove+relief)*cos(a)];
 };
 g.material=5;
 paint(full?56:24,full?12:mid?5:8,(u,v)=>{
  const a=tau*u,tone=-.144+.178*v+.057*cos(8*a)+.019*cos(24*a+phase);
  return [...dome(a,v),shade(steel,tone)];
 },true);
 // Bronze and blued-steel folded ribs run from the brow to the finial.
 for(let i=0;i<8;i++){
  const axis=tau*i/8;
  paint(full?4:2,full?10:mid?3:6,(u,v)=>{
   const a=axis+(u-.5)*(i===0?.108:.082)*(1+.61*v);
   const relief=.00104+.00239*sin(u*PI);
   const col=i===0||i===4?edge:blend(steel,brass,.68);
   return [...dome(a,.014+.951*v,relief),shade(col,.213*sin(u*PI)-.12)];
  });
 }
 const rim=(a,v)=>{
  const f=max(0,cos(a)),wing=sin(a),gold=v<.114||v>.846;
  const w=.112+.0047*(1-v)+.00121*sin(PI*v);
  const y=.142+.025*v+.0095*f-.0061*f*max(0,1-abs(a)/.321)+.0017*cos(4*a);
  const r=.127+.009*(1-v)+.005*f*f;
  return [w*wing,chin+y,-.01+r*cos(a),gold?edge:shade(dark,.046*sin(v*PI)+.016*cos(12*a))];
 };
 paint(full?60:24,full?8:mid?3:5,(u,v)=>rim((u-.5)*tau,v),true);
 // A visor has a real underside. It projects over the temples but leaves
 // the sight line, eyebrows and the entire iris chart free to move.
 paint(full?34:16,full?5:2,(u,v)=>{
  const a=(u-.5)*2.77,q=rim(a,0),r=mix(-.026,.003,v);
  return [q[0]+r*sin(a),q[1]-.0022-.0016*sin(v*PI),q[2]+r*cos(a),
    v>.85?light:shade(seam,.022*sin(a*7))];
 });
 // Fitted brow crest. The two stepped wings are curved on the same visor,
 // with raised tips and a central vermilion stone held by gilt leaves.
 const brow=(x,y,d=0)=>{
  const angle=Math.asin(max(-.985,min(.985,x/.115)));
  const p=rim(angle,(y-.144)/.025);
  return [x,chin+y,p[2]+.005+d];
 };
 for(const s of [-1,1]){
  for(let l=0;l<(mid?1:2);l++){
   paint(full?16:6,full?4:2,(u,v)=>{
    const x=.006+.072*u-.012*l*u;
    const y=.151+.0064*l+.0101*u+.0083*sin(PI*u)+.0057*v*(1-.894*u);
    return [...brow(s*x,y,.00104+.0012*sin(PI*v)),shade(l?brass:edge,.21*sin(PI*v)-.079)];
   },false,s<0);
  }
 }
 paint(full?18:8,full?6:3,(u,v)=>{
  const a=tau*u,k=.089+.911*v;
  const r=.746+.254*abs(cos(a*2));
  const x=.0147*sin(a)*k*r,y=.172+.0253*cos(a)*k*r;
  return [...brow(x,y,.005+(1-v)*.005),v<.531?blood:v>.89?edge:light];
 },true);
 if(!mid)egg(0,chin+.173,.1338,.0049,.0081,.0036,'#973234',full?12:6,full?6:3);
 for(const sign of [-1,1]){
  for(const a of (full?[.23,.48,.758,1.024,1.31,1.62,2.06,2.54,2.98]:mid?[1.22]:[.92,1.25,1.69,2.32])){
   const p=rim(sign*a,.48),r=a>1?.0033:.0029;
   egg(p[0]+sign*.0011,p[1],p[2]+.00121*cos(a),r,r,r,light,full?6:5,full?3:2);
  }
 }
 // Layered temple guards, with overlapping seams and a deeper nape.
 // The open front edge slopes away from the jaw instead of hiding it.
 for(const s of [-1,1]){
  const guard=(a,v,j,lift=0)=>{
   const t=(a-1.023)/2.112;
   const w=.1004+.0047*j+.0029*v+lift;
   const h=.1548-.0314*j-.0365*v-.019*t+.0159*(1-t)**3+.0033*cos(6*a);
   return [s*w*sin(a),chin+h,-.014+(.1149+.00417*j+.0017*v+lift)*cos(a)];
  };
  for(let j=0;j<3;j++){
   const lamella=(u,v)=>{
    const a=mix(1.023+.052*j+.107*v,PI+.007,u);
    return [...guard(a,v,j),v>.87?brass:v<.089?seam:
      shade(j===1?'#344758':steel,.029*cos(8*a)+.01*v)];
   };
   paint(full?16:9,full?5:mid?2:4,lamella,false,s>0);
   paint(2,full?5:2,(u,v)=>{
    const a=1.023+.052*j+.107*v+.052*u;
    return [...guard(a,v,j,.0018),u<.42?light:edge];
   },false,s>0);
   if(!mid)for(const a of full?[1.43,1.89,2.42,2.97]:[1.43,2.38]){
    const p=guard(a,.58,j,.0019);
    egg(...p,.00258,.0027,.0029,j===1?edge:brass,full?6:5,full?3:2)
   }
  }
  // Woven ties and cheek hinges. One small red insert is left visible
  // between bronze rims to echo the colour of the crest above.
  const hinge=[s*.103,chin+.125,.0095];
  tube([s*.094,chin+.125,.0095],[s*.106,chin+.125,.0095],.011,.015,edge,full?12:5);
  paint(full?16:8,full?5:2,(u,v)=>{
   const a=tau*u,r=.0021+.0149*v;
   return [hinge[0]+s*(.0054-.0021*v),hinge[1]+r*cos(a),hinge[2]+r*sin(a),
     v<.36?blood:v<.69?light:brass];
  },true,s>0);
  if(full)for(let j=0;j<3;j++){
   const a=1.826+.376*j;
   tube(guard(a,.37,0,.0031),guard(a+.115,.46,1,.0028),.00126,.00124,blood,5);
   tube(guard(a+.115,.46,1,.0028),guard(a,.66,2,.0027),.00121,.00113,blood,5);
  }
 }
 // Spun socket, reinforced collar, flared bronze bound tip.
 lathe([[chin+.259,.032,.036,0,-.019,0,brass],[chin+.269,.035,.037,0,-.019,0,light],
   [chin+.273,.035,.037,0,-.019,0,steel],[chin+.279,.023,.025,0,-.019,0,brass],
   [chin+.289,.019,.021,0,-.018,0,edge],[chin+.293,.023,.026,0,-.019,0,blood],
   [chin+.303,.021,.022,0,-.018]],edge,full?24:12);
 // A tied horsehair plume with a raised leading tuft and a swept tail.
 // Each clump has a twisting lenticular section and its own cut length.
 // The silhouette stays below 0.35 m above the chin for portrait framing.
 g.material=0;
 const strands=full?23:mid?8:12;
 for(let k=0;k<strands;k++){
  const t=k*2.399963+phase,sinus=sin(t),depth=cos(t);
  const reach=.123+.016*depth+.038*sin(3.7*k+phase);
  const plume=(u,v)=>{
   const a=tau*u+t+.64*v,bend=v*v*(2-v),rise=sin(PI*v*.88);
   const thickness=(.0064+.0077*rise)*(.047+.953*(1-v**2.3));
   const width=(.006+.014*rise)*sinus*flourish;
   const x=stream*(.031*v+reach*.54*bend)+width+.012*bend*sin(t+.41)+thickness*cos(a);
   const y=.290+(.051+.008*depth)*rise-(.038+.021*sin(2.5*k))*bend+
     .0049*depth*v+thickness*(.65*sin(a)-.36*stream*cos(a));
   const z=-.016-reach*bend+.0082*depth*(1-v)+.0031*cos(a)*v+.0034*sin(a)*v;
   const tint=k%4===0?shadow:k%3===1?red:blood;
   return [x,chin+y,z,shade(tint,.081*cos(a-.76)+.062*rise-.071*v*v)];
  };
  paint(full?7:5,full?15:mid?5:8,plume,true);
 }
 g.material=5;
}

// The raised shoulder shells and lamellar breastplate turn with the original
// chest bone. Preserve the collar, belt clasp and weapon ranges for overlays.
function illustratedGuardCuirass(g,quality,paint,egg,quad,shade){
 const {sin,cos,PI,abs,max}=Math,tau=2*PI,full=quality===2,mid=quality===0;
 const steel='#314355',dark='#223140',deep='#1b2637',edge='#a57641',light='#d5a35b',red='#8e2932';
 g.material=5;
 const ring=(a,j,v,d=0)=>{
  const width=.207+.008*j-.012*v,depth=.154-.011*v;
  const scallop=.0031*(1-cos(18*a))*(1-v);
  const x=(width+d)*sin(a),z=(depth+d)*cos(a);
  return [x,.985+.067*j+.073*v+scallop,z]
 };
 const studs=(x,y,z,r,col)=>egg(x,y,z,r,r,r*.78,col,full?6:5,full?3:2);
 for(let row=0;row<4;row++){
  const panels=(u,v)=>{
   const a=tau*u,rough=.031*sin(18*a)+.022*cos(36*a+row*.7);
   return [...ring(a,row,v),v<.087?edge:shade(row%2?steel:dark,rough-.09*v)];
  };
  paint(full?44:20,full?5:3,panels,true);
  // Tuck alternating plates into one another, in the same place at both
  // distances. Narrow dark seams and split pins suggest actual thickness.
  const columns=full?8:mid?2:5;
  for(let k=-columns;k<=columns;k++){
   const a=(k+.5)*PI/9;
   const p=(t,h)=>ring(a+t,row,h,.0021);
   quad(p(-.011,.109),p(.011,.109),p(.009,.871),p(-.009,.871),deep);
   if(full){
    const hole=ring(a-.07,row,.45,.003);
    studs(...hole,.00323,light);
   }
   if(full||!mid&&k>=-3&&k<=2){
    const q=(t,h)=>ring(a+t,row,h,.00361);
    quad(q(-.126,.332),q(-.098,.317),q(.103,.696),q(.075,.712),red);
    quad(q(-.101,.697),q(-.074,.716),q(.126,.322),q(.096,.31),red);
   }
  }
 }
 // Scale courses with a circular, four-lobed boss. The disk turns back into
 // the plates at its rim. Upper cords run under the robe's gold collar pins.
 paint(full?28:12,full?7:3,(u,v)=>{
  const a=u*tau,k=.035+.965*v,r=.053*k*(.964+.036*cos(4*a));
  const x=sin(a)*r,y=1.202+cos(a)*r,z=.156+.011*(1-k*k);
  return [x,y,z,v<.207?light:v<.674?deep:v<.876?edge:dark];
 },true);
 for(let i=0;i<4;i++){
  const a=i*PI*.5;
  const q=(h,w)=>[sin(a)*h+cos(a)*w,1.202+cos(a)*h-sin(a)*w,.169-.008*h/.044];
  quad(q(.004,0),q(.022,.008),q(.039,0),q(.022,-.008),i%2?edge:light);
 }
 if(!mid)studs(0,1.202,.169,.0079,red);
 for(const s of [-1,1]){
  // Three curved plates on the deltoid. The top cap overlaps the shirt and
  // the lower scales stay clear of a bent arm, lantern and lance grip.
  const shoulder=(a,row,v,d=0)=>{
   const peak=row===2,span=peak?1-.915*v*v:1-.099*v;
   const x=.237-.014*row-.016*v+(.104-.002*row+d)*cos(a)*span;
   const z=(.118+.002*row+d)*sin(a)*span;
   const y=1.201+.041*row+v*(peak?.064:.046)-.026*cos(a)*span-.007*sin(3*a)*span;
   return [s*x,y,z]
  };
  for(let row=0;row<3;row++){
   paint(full?22:12,full?6:mid?2:4,(u,v)=>{
    const a=tau*u,col=v<.091?edge:v<.232?deep:row===1?dark:steel;
    return [...shoulder(a,row,v),shade(col,.048*cos(6*a)+.029*v)];
   },true,s>0);
   for(const offset of (mid?[0]:[-.31,.31])){
    const a=1.236+offset;
    const p=(da,v)=>shoulder(a+da,row,v,.00264);
    quad(p(-.044,.17),p(.044,.17),p(.044,.756),p(-.044,.756),red);
    if(full)studs(...p(0,.731),.00398,light)
   }
  }
  const p=(x,y,z)=>[s*x,y,z];
  quad(p(.151,1.242,.121),p(.172,1.242,.117),p(.18,1.315,.08),p(.154,1.32,.088),edge);
  if(full)for(let k=0;k<3;k++){
   const a=.541+.392*k;
   studs(...shoulder(a,2,.27,.0041),.0048,edge)
  }
 }
}
