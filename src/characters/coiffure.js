'use strict';
// Anime-only grooming. Both bind levels and the conversation mesh sample
// these same control points. No game identity, iris or equipment RNG is
// advanced; the ordinal only chooses a silhouette, never a particular NPC.
function illustratedHairPlan(job,era,traits){
 const {coiffure,female,age}=traits;
 if(!female||job==='child'||!['weaver','scholar','merchant','healer'].includes(job))return null;
 const style=coiffure===2&&age>=45?3:coiffure;
 // Blossom, petal tip, ribbon and pendants. Muted colours on an older
 // wearer keep the metalwork legible against silver hair.
 const tones=[
  ['#7fb7a3','#fff5da','#35776f','#6eaa9e'],
  [era==='myth'?'#8b7abe':era==='han'?'#a74946':'#ac3846','#ffbd8c',
   era==='song'?'#487577':era==='myth'?'#6b5490':'#9e3836',era==='myth'?'#8ad4cc':era==='qin'?'#759e91':'#68a695'],
  ['#bd7436','#ffde85','#b45438','#71b8ad'],
  ['#7a5a8d','#efa7c7','#654276','#8faac8']
 ][style];
 if(age>=58&&style!==1){tones[2]='#62404a';tones[3]='#78968d'}
 return {style,petal:tones[0],tip:tones[1],cord:tones[2],jade:tones[3],
   side:style===0||style===3?-1:1,
   center:style===0?[-.073,.276,.003]:style===2?[.091,.249,-.022]:style===3?[-.092,.231,.003]:[.077,.254,-.018],
   ribbonRoot:style===0?[.012,.024,.235,-.052]:style===2?[0,.046,.221,-.046]:
      style===3?[.018,.043,.229,-.073]:[0,.044,.248,-.059],
   tress:style===0?.849:style===2?.711:style===3?.812:1,
   ribbon:style===0?.926:style===2?.871:style===3?.872:1}
}

// The first row of each ribbon and its swinging attachment share one
// parametrization. Tying the bow lower on a low bun keeps it out of view
// from above, while the ends flare away from the neck when the head turns.
function illustratedRibbon(plan,side,phase,v){
 const [center,x,y,z]=plan.ribbonRoot;
 const sway=plan.style===1?.0127:.005+.007*v;
 return [center*(1-v)+side*(x+(.128-x)*v+sway*Math.sin(5.608*v+phase)),
   y-.257*plan.ribbon*v,z-.068*v+.012*Math.sin(v*5.96)]
}

// Angle, height above the chin, distance from the scalp and half width.
// The bangs stop above the eye socket. Side strands go around the temple.
function illustratedBangs(plan,curl,hair,shine,blend){
 const style=plan.style;
 if(style===0){
  // A left part drawn across the brow, with a shorter counter-sweep.
  for(let i=0;i<3;i++){
   const d=i*.052;
   curl([[-.489+d,.211+.006*i,.0068,.005],
    [-.362+d,.186+.006*i,.0148,.0143],
    [.031+d,.158+.009*i,.0144,.0148],
    [.48+d,.149+.011*i,.0124,.0118],
    [.816+d,.141+.009*i,.0091,.0063],
    [.944+d,.133+.007*i,.0061,.00024]],.389,blend(hair,shine,.094*i),22);
  }
  for(let i=0;i<2;i++)curl([[-.455-.064*i,.2,.0067,.0043],
    [-.57-.063*i,.176,.0129,.0113],[-.716-.094*i,.153,.0102,.0102],
    [-.869-.102*i,.139,.0083,.0046],[-.861-.114*i,.132,.0052,.00029]],.424,blend(hair,shine,.078*i),19);
 }else if(style===2){
  // Arched fringe under the two upright loops, with a fine centre point.
  for(let i=-3;i<=3;i++){
   const a=i*.245,h=.145+.0035*Math.abs(i)+.004*(i&1);
   curl([[a*.69,.212,.0051,.006],[a*.782,.191,.0109,.0149],
    [a-.038,.169,.0131,.0141],[a-.079,h+.0066,.01,.0089],
    [a-.096,h,.0067,.00027]],.372,blend(hair,shine,.067*(i&1)),18);
  }
 }else if(style===3){
  // Lifted rolls reveal the centre forehead, then curl back at the ear.
  for(const s of [-1,1])for(let i=0;i<2;i++){
   const k=i*.116;
   curl([[s*(.141+k),.218,.0041,.0052],
    [s*(.297+k),.198+.008*i,.0148,.0135],
    [s*(.538+k),.181+.01*i,.0176,.0157],
    [s*(.811+k),.169+.008*i,.0159,.0139],
    [s*(.972+k),.153+.007*i,.0124,.0068],
    [s*(.951+k),.137+.005*i,.0064,.00031]],.42,blend(hair,shine,.145*i),22);
  }
 }
}

// Only the three alternate crowns reach here. Quality 0/1/2 denotes the
// distant street, nearby street and portrait meshes. Preserve chart seams
// at the back of each coil and keep crown vertices out of the facial rig.
function illustratedCrown(plan,quality,chin,hair,paint,shade,g){
 const {sin,cos,PI}=Math,turn=2*PI;
 const near=quality===1,full=quality===2;
 g.material=2;
 if(plan.style===2){
  // Closed braided loops with a visible opening and a slight outward tilt.
  for(const s of [-1,1]){
   paint(full?34:near?15:18,full?13:near?9:5,(u,v)=>{
    const a=turn*u,t=turn*v,twist=3*a+.49*s;
    const w=.0139+.0021*cos(3*t+twist)+.0011*cos(5*t-twist);
    const y=.248+(.047+w*cos(t))*sin(a);
    const x=.058+(.031+w*cos(t))*cos(a)+.284*(y-.247);
    const z=-.048+.019*sin(a+.541)+w*sin(t);
    return [s*x,chin+y,z,shade(hair,.04+.045*cos(3*t+twist)),u,v];
   },false,s>0);
  }
 }else{
  const high=plan.style===0;
  paint(full?46:near?24:24,full?19:near?11:7,(u,v)=>{
   const a=turn*u,t=(v-.5)*(PI-.028),b=a+.63*sin(t)+.101*cos(3*a)*cos(t);
   const fibre=.56*cos(6*a-3.4*t)+.44*cos(11*a+3.8*t);
   const w=cos(t)*(1+.037*fibre),h=sin(t);
   const x=high?.01-.023*h+.049*w*sin(b):.019+.084*w*sin(b);
   const y=high?.259+.076*h:.215+.044*h+.009*sin(b)*w;
   const z=high?-.051-.012*h+.048*w*cos(b):-.078+.052*w*cos(b);
   return [x,chin+y,z,shade(hair,.018+.043*fibre),u,v];
  });
 }
 // A folded band closes the hair around its root. It is separate from
 // the animated ribbons so the comb and its anchors never drift apart.
 g.material=6;
 for(const side of plan.style===2?[-1,1]:[0]){
  const wide=plan.style===2?.038:plan.style===0?.048:.076;
  const y=plan.style===2?.224:plan.style===0?.238:.215;
  const cx=side?side*.049:plan.style===0?.016:.019;
  const z=plan.style===3?-.076:-.043;
  paint(full?28:near?15:14,full?5:2,(u,v)=>{
   const a=turn*u,r=wide+.0021*sin(PI*v);
   return [cx+r*sin(a),chin+y+.011*v+.0027*cos(a),z+r*.91*cos(a),
    shade(plan.cord,.067*sin(PI*v)),u,v];
  },true);
 }
 g.material=2;
}

// The crown, its pin and the two suspended drops use the same centres in
// all three representations. Only tessellation and tiny stamens differ.
function illustratedHairpin(plan,quality,chin,g,paint,egg,tube,shade,blend,gold,suspend){
 const {sin,cos,PI}=Math,turn=2*PI,full=quality===2,near=quality===1;
 const {style,petal,tip,jade,center}=plan;
 const pair=style===2,lotus=style===3;
 const pivot=(side,x,y,z)=>[side*center[0]+x,chin+center[1]+y,center[2]+z];
 g.material=5;
 if(!pair){
  const end=pivot(1,-.006,.003,-.009);
  tube([.096,chin+(lotus?.241:.21),-.057],end,.00154,.0032,gold,full?9:5);
  if(!lotus)tube([.076,chin+.206,-.063],pivot(1,.012,.016,-.012),.00119,.00223,gold,full?8:5);
 }
 for(const s of pair?[-1,1]:[1]){
  const q=(x,y,z)=>pivot(s,x,y,z);
  if(pair)tube([s*.029,chin+.213,-.051],q(s*.014,.007,-.003),.00194,.0028,gold,full?8:5);
  const count=pair?5:lotus?8:5;
  for(let k=0;k<count;k++){
   const theta=turn*k/count+(lotus?.383:pair?.257:.087);
   const outer=lotus&&!(k&1);
   const length=pair?.023:lotus?(outer?.032:.021):.034;
   const width=pair?.0095:lotus?.0116:k===0?.009:.012;
   paint(full?10:5,full?8:near?5:3,(u,v)=>{
    const a=turn*u,r=width*(.048+.952*sin(PI*v)**(lotus?1.137:.734));
    const x=r*sin(a)*(pair?1:1+.201*v),y=.002+length*v;
    const z=(outer?-.0021:.004)+.0061*v+.0031*sin(v*PI)+r*cos(a)*.341;
    const tint=blend(petal,tip,(lotus? .157:.202)+v*(outer?.337:.603));
    return [...q(x*cos(theta)+y*sin(theta),-x*sin(theta)+y*cos(theta),z),shade(tint,.093*cos(a))];
   },true);
   if(full||near&&!pair){
    const end=q(.0118*sin(theta),.0118*cos(theta),.0129);
    tube(q(0,0,.0076),end,.00069,.00047,gold,full?6:4);
    egg(...end,.00174,.00173,.00168,'#fee09b',full?7:5,full?4:2);
   }
  }
  egg(...q(0,0,.0126),.00761,.00761,.00341,gold,full?10:6,full?6:3);
  egg(...q(0,0,.0157),.00497,.00497,.00281,lotus?'#f1c675':'#f7edcf',full?9:6,full?5:3);
  // Two jade leaves at the side of the magnolia or lotus. A gilt spine
  // runs along each leaf's ridge. Nothing here is a camera-facing sprite.
  if(!pair)for(const d of [-1,1]){
   const leaf=(u,v)=>{
    const offset=(u-.5)*.0139*(.07+.93*sin(v*PI)**.736);
    return q(-.006-.0321*v+offset,.004+d*(.008+.0181*v)+offset,
      -.003+.00571*sin(PI*u)+.0021*v);
   };
   paint(full?5:2,full?10:near?5:3,(u,v)=>[...leaf(u,v),shade(jade,.081*sin(PI*u)-.059*v)]);
   if(full)tube(leaf(.5,.031),leaf(.5,.977),.00069,.00031,gold,5);
  }
 }
 for(const dir of [-1,1]){
  const side=pair?dir:1;
  const root=pivot(side,(pair?dir:-1)*.008,-.004,.001);
  const length=pair?.066:lotus?.055+.008*dir:.081+.012*dir;
  const end=pivot(side,pair?dir*.014:-.016-.009*dir,-length,-.005);
  const finish=suspend?.(4,root);
  tube(root,end,.00081,.00062,gold,full?7:5);
  if(near||full)for(const f of full?[.27,.52,.79]:[.36,.731]){
   const p=root.map((v,i)=>v+(end[i]-v)*f);
   egg(...p,.00251,.00256,.00253,tip,full?8:5,full?4:2);
  }
  egg(...end,.00392,lotus?.0055:.0074,.00391,jade,full?10:6,full?6:4);
  finish?.();
 }
}
