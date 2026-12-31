'use strict';
// A hand-authored interpretation of the four axial gate approaches.
// Coordinates are local to a gate looking out along +Z. Do not place this
// on the other, smaller openings that happen to share the Zhuque mesh.
// Placement never depends on seed, so collisions and lighting remain valid
// after a mesh cache eviction or when a different visual seed is chosen.
function gateCourtPlan(kind){
 const north=kind==='xuanwu',south=kind==='mingde',outside=north||south;
 const official=kind==='chengtian';
 if(!outside&&!official&&kind!=='zhuque')throw RangeError('Unknown gate '+kind);
 const items=[],put=(type,x,z,w,d,h,q=0)=>items.push({type,x,z,w,d,h,q});
 for(const side of [-1,1]){
  const east=side>0;
  // No obstacle, planting bed or projecting crossbeam in the ceremonial
  // corridor. The existing drum platforms at (+/-34,18..20) stay clear.
  put('standard',side*(official||south?22.4:18.9),north?8.6:9.4,.48,.48,8.45,side);
  put('lantern',side*(north?18.05:18.95),north?14.7:15.6,.36,.36,3.86,side);
  put('lantern',side*(outside?20.9:18.95),outside?36.4:39.4,.36,.36,3.86,side);
  put('rail',side*24.4,11.45,3.18,.15,1.13,side);
  put('rail',side*24.4,20.7,3.18,.15,1.13,side);
  put('standard',side*44.5,8.1,.43,.43,7.55,side);
  if(outside){
   put('tree',side*(north?(east?22.6:26.9):(east?28.8:27.7)),north?(east?7.2:9.9):(east?12.9:14.7),.4,.41,east?10.6:11.1,east?2:3);
   put('tree',side*(east?42.8:39.5),east?16.1:11.9,.3,.29,7.4,1);
   put('tree',side*(east?23.6:22.3),east?31.2:28.2,.36,.36,east?8.5:9.1,2);
   put('tree',side*(east?36.4:32.1),east?52:47,.32,.32,8.4,1);
   put('tree',side*(east?57.6:48.2),east?51.3:28.9,.32,.32,7.8,1);
   put('tree',side*(east?62.7:71.3),east?18.3:16.4,.38,.38,10.6,1);
   put('tree',side*(east?31.6:24.2),east?85.2:76.3,.32,.32,8.9,1);
   put('post',side*(east?19.25:19.5),east?23.4:25.1,.2,.22,1.5,side);
   put('rail',side*24.4,east?45.1:42.7,3.18,.15,1.13,side);
   put('packs',side*21.2,east?19.59:12.64,1.07,.55,1.08,side);
   put('rock',side*(east?22.6:25.2),east?13.9:16.2,.82,.56,.64,side);
   put('rock',side*29.7,east?22.8:24.4,.74,.51,.63,side);
   put('rock',side*23.6,east?72.5:62.4,.88,.6,.74,side);
  }else{
   // Imperial garden trees avoid the nearby office frontage at +/-62.
   for(const [x,z,h] of [[28.5,10.4,7.4],[44.5,22.1,8.9],[25,34.3,7.5],[41,48.6,8.2],[24.5,66.5,8.3],[41,78,8.7]])
    put('tree',side*x,z,.32,.32,h,z<23?2:1);
   put('rail',side*24.4,43.9,3.18,.15,1.13,side);
   put('lantern',side*19,69.7,.36,.36,3.86,side);
   put('post',side*20.5,26.1,.2,.22,1.5,side)
  }
 }
 return items
}
function gateCourtWalls(kind){return gateCourtPlan(kind).map(({x,z,w,d,h})=>({x,z,w,d,h}))}
function gateCourtLights(kind){
 return gateCourtPlan(kind).filter(o=>o.type==='lantern').map(o=>[o.x,2.77,o.z,2.55])
}
function buildGateCourt(g,kind,seed=42){
 const {PI,sin,cos,abs,hypot,max,min,sqrt,floor,imul}=Math,T=PI*2;
 const north=kind==='xuanwu',outside=north||kind==='mingde',official=kind==='chengtian',
  broad=official||kind==='mingde',plan=gateCourtPlan(kind);
 const oxide=north?'#315653':official?'#922e23':'#9b4231',
  flag=north?'#376564':official?'#b63d27':'#a94b33',
  gilt=north?'#d8b16a':'#e1b66f',gold='#ae7845',grain='#774832',dark='#432f26',
  black='#2d3634',tile='#495351',ash='#908574';
 const sides=[-1,1],box=(...a)=>g.box(...a),beam=(...a)=>g.beam(...a);
 let state=seed>>>0;
 for(const c of kind)state=imul(state^c.charCodeAt(0),16777619);
 const rnd=()=>((state=imul(state,1664525)+1013904223>>>0)/4294967296);
 const pick=a=>a[floor(rnd()*a.length)],clamp=x=>max(0,min(255,x));
 const tint=(s,t)=>{const n=parseInt(s.slice(1),16),q=Math.round(t);
  return '#'+(0x1000000+(clamp((n>>16)+q)<<16)+(clamp((n>>8&255)+q)<<8)+clamp((n&255)+q)).toString(16).slice(1)
 };
 const tri=(a,b,c,m)=>g.tri(a,b,c,m);
 const quad=(a,b,c,d,m)=>{tri(a,b,c,m);tri(a,c,d,m)};
 const plane=(x,z,w,d,y,m)=>quad([x-w/2,y,z-d/2],[x-w/2,y,z+d/2],[x+w/2,y,z+d/2],[x+w/2,y,z-d/2],m);
 function disc(x,y,z,w,d,c,n=9){
  for(let k=0;k<n;k++){
   const a=k*T/n,b=(k+1)*T/n;
   tri([x,y,z],[x+w*sin(a),y,z+d*cos(a)],[x+w*sin(b),y,z+d*cos(b)],c)
  }
 }
 // Ringed objects are hollow where seated on a stone or another part.
 function rings(x,z,rows,n,material,shift=0){
  for(let i=1;i<rows.length;i++){
   const b=rows[i],a=rows[i-1];
   const p=(r,k)=>[x+(r[3]||0)+r[1]*sin(k*T/n+shift),r[0],z+(r[4]||0)+(r[2]??r[1])*cos(k*T/n+shift)];
   for(let k=0;k<n;k++)quad(p(a,k),p(a,k+1),p(b,k+1),p(b,k),
    typeof material==='function'?material(i,k):material)
  }
 }
 // Small, bounded, irregular rocks or leaf clusters. The pole uses a
 // triangle fan instead of collapsing an entire ring to a single vertex.
 function mass(x,y,z,w,h,d,m,n=7,bark=false){
  const p=[],q=[],offset=rnd()*.7,top=[x+w*(rnd()-.5)*.44,y+h,z+d*(rnd()-.5)*.44];
  const base=[x,y-h*.94,z];
  for(let i=0;i<n;i++){
   const a=i*T/n+offset,s=sin(a),c=cos(a),rr=.83+.22*rnd();
   p.push([x+w*s*rr,y-h*(.25+.25*rnd()),z+d*c*rr]);
   q.push([x+w*sin(a+.19)*rr*.88,y+h*(.18+.42*rnd()),z+d*cos(a+.19)*rr*.88])
  }
  for(let i=0;i<n;i++){
   const j=(i+1)%n,k=4*rnd()-2;
   tri(base,p[j],p[i],tint(m,-17+k));
   tri(p[i],p[j],q[j],tint(m,k-8));tri(p[i],q[j],q[i],tint(m,k));
   tri(q[i],q[j],top,tint(m,(bark?6:12)+k))
  }
 }
 function linen(){
  // The central carriageway fans into the flanking approaches. It is
  // slightly proud of the underlying continuous city road at all points.
  const half=broad?15.75:11.32,start=official?7.58:kind==='mingde'?7.08:6.14;
  const roadWidth=z=>half+.69*(1-Math.exp(-.061*(z-start)))+
   (outside?1.56*(1-Math.exp(-.034*(z-start))):0);
  const fill=outside?'#c3a578':'#c6b58f';
  const steps=49;
  for(let i=0;i<steps;i++){
   const a=start+(101-start)*i/steps,b=start+(101-start)*(i+1)/steps;
   const w=roadWidth(a),v=roadWidth(b);
   quad([-w,.017,a],[-v,.017,b],[v,.017,b],[w,.017,a],fill);
   for(const side of sides){
    const l=side*(w+.06),r=side*(v+.06);
    const p=side*(w+.74+sin(a*.65)*.18),q=side*(v+.74+sin(b*.65)*.18);
    const tintEdge=tint(outside?'#ab936c':'#b9a482',rnd()*6-3);
    const edgeA=[l,.016,a],edgeB=[r,.016,b],edgeC=[q,.011,b],edgeD=[p,.011,a];
    if(side>0)quad(edgeA,edgeB,edgeC,edgeD,tintEdge);
    else quad(edgeA,edgeD,edgeC,edgeB,tintEdge);
    if(i%2===0&&a<68){
     const x=side*(w-.18);
     plane(x,a+.83,.37,1.67,.036,tint(ash,rnd()*16-4));
     plane(x-side*.28,a+.83,.06,1.68,.029,tint('#75644e',rnd()*10))
    }
   }
  }
  // Broad granite thresholds taper into weathered paving. The narrow
  // mortar joints and the stones themselves are all walkable.
  const tone=outside?'#ac9e87':'#afa791',width=half*2;
  for(let j=0;j<17;j++){
   const depth=j<3?.57:.76,z0=start+(j<3?j*.57:1.71+(j-3)*.76);
   const len=j<3?1.93:1.59,lim=width/2-.46;
   for(let x=-lim-(j%2)*len*.45;x<lim;x+=len){
    const x0=max(-lim,x),x1=min(lim,x+len);
    if(x1-x0<.15||j>13&&rnd()<.14*(j-13))continue;
    const z1=z0+depth,y=.036+.002*rnd()+.008*(j<3?1:0);
    const p=[x0+.017,y,z0+.012],q=[x0+.017,y,z1-.012];
    const r=[x1-.017,y,z1-.012],v=[x1-.017,y,z0+.012],col=tint(tone,21*rnd()-10);
    quad(p,q,r,v,col);
    if(j<3||rnd()<.16)quad(q,[q[0],.019,q[2]],[r[0],.019,r[2]],r,tint(col,-26));
    if(j>1&&rnd()<.23)tri([x0+.22,y+.001,z0+.012],[x0+.26,y+.001,z0+.194],
       [x0+.30,y+.001,z0+.012],tint(col,-19))
   }
  }
  // Low, broad paired wheel ruts. Avoid dark high-frequency strokes that
  // alias in grazing views and keep the centre free for foot traffic.
  for(let p=-(broad?2:1);p<=(broad?2:1);p++){
   const off=p*5.94,phase=(p+2)*.72;
   for(const sign of sides){
    const z0=start+10.8;
    for(let j=0;j<29;j++){
     const a=z0+j*2.78,b=a+2.782;
     const path=z=>off+sign*.77+.087*sin(.21*z+phase)+.004*(z-z0)*p;
     const x=path(a),u=path(b),l=.084+.044*rnd();
     const c=tint(fill,-17+rnd()*8);
     quad([x-l,.029,a],[u-l,.029,b],[u+l,.029,b],[x+l,.029,a],c);
     if(j<16||rnd()>.45)quad([x+l,.03,a],[u+l,.03,b],[u+l+.052,.03,b],[x+l+.052,.03,a],tint(fill,8))
    }
   }
  }
  for(let k=0;k<135;k++){
   const z=19+35*rnd(),x=(rnd()-.5)*2*(half-.6),w=.039+.099*rnd(),h=.033;
   tri([x,h,z],[x-w,h,z+.16*w],[x+.4*w,h,z+w*1.9],pick(['#a08a6b','#c4b18d','#a7906d','#d7be92']))
  }
  // Shallow, broken bands of compacted earth, with a few recycled pavers.
  // Keep them below the wheel tracks. A separate deterministic sequence
  // leaves banner positions and the silhouette of the trees unchanged.
  const stored=state;
  const rows=north?23:9;
  for(let j=0;j<rows;j++){
   const z=start+12.72+j*.71,push=(j%2)*.61;
   for(let x=-half+.64+push;x<half-.84;x+=1.37){
    const side=abs(x)>half-1.96;
    if(!side&&rnd()>.36)continue;
    const w=.43+.187*rnd(),a=.247+.078*rnd(),y=.021+.001*rnd();
    const c=tint(fill,(side?-13:-7)+rnd()*12);
    quad([x-w,y,z-a],[x-w+.068,y,z+a],[x+w,y,z+a*.94],[x+w-.025,y,z-a],c)
   }
  }
  state=stored
 }
 // An octagonal lattice lamp: luminous silk, black cap, folded eaves,
 // strap brackets and the cast finial. Match the scene shader's lantern RGB.
 function lamp(o){
  const {x,z}=o;
  box(x,.105,z,.69,.21,.69,'#8e826e');box(x,.255,z,.51,.12,.51,'#afa28a');
  rings(x,z,[[.31,.19],[.47,.128],[2.23,.103],[2.35,.218]],8,grain);
  for(const y of [.54,1.96,2.14])rings(x,z,[[y-.041,.141],[y+.041,.141]],8,black);
  box(x,2.34,z,.75,.11,.75,dark);box(x,2.416,z,.62,.059,.62,gold);
  rings(x,z,[[2.45,.295],[2.52,.351],[3.045,.351],[3.12,.301]],8,
   (i,j)=>i===2?(j%2?'#cb4b2c':'#dd6133'):'#b83c27',PI/8);
  for(let k=0;k<8;k++){
   const a=(k+.5)*PI/4;
   beam([x+.331*sin(a),2.44,z+.331*cos(a)],[x+.347*sin(a),3.125,z+.347*cos(a)],.036,dark)
  }
  for(const y of [2.532,3.011])rings(x,z,[[y-.017,.356],[y+.017,.356]],8,'#66361d',PI/8);
  box(x,3.145,z,.855,.085,.855,black);
  rings(x,z,[[3.18,.648],[3.246,.56],[3.351,.308],[3.577,.08]],4,
   (i)=>i===1?'#6d7468':tile,PI/4);
  rings(x,z,[[3.543,.093],[3.63,.065],[3.69,.106],[3.827,.014]],6,gold)
 }
 function streamer(o){
  const {x,z,h,q:s}=o,small=abs(x)>40,spread=small?1.23:1.53,L=small?3.21:4.66;
  const top=h-.62;
  box(x,.177,z,.9,.35,.9,'#8b8275');box(x,.42,z,.62,.14,.62,'#a99d83');
  rings(x,z,[[.49,.215],[.68,.128],[top-.05,.075],[h-.40,.06]],7,
    (i)=>i===1?black:oxide);
  beam([x-s*.25,top+.08,z],[x+s*(spread+.34),top+.08,z],.083,grain);
  rings(x,z,[[h-.46,.078],[h-.364,.122],[h-.308,.061],[h,.012]],6,gilt);
  for(const t of [0,.92])box(x+s*(.17+t*spread),top+.021,z,.12,.24,.079,gold);
  const cloth=(u,v,lift=0)=>{
   const yaw=sin(PI*u)*.095*sin(5*v+.32)+.098*sin(10*u+2.5*v);
   return [x+s*(.16+spread*u+.15*v*sin(4.65*v+.48)),top-L*v+.085*v*sin(8*u+.4),
    z+.035+yaw+.134*v*v+.056*v*sin(6*v+5*u)+lift]
  };
  const ribbon=(u0,u1,v0,v1,n,m,col,lift=0)=>{
   for(let i=0;i<n;i++)for(let j=0;j<m;j++){
    const u=u0+(u1-u0)*i/n,v=v0+(v1-v0)*j/m;
    const b=u0+(u1-u0)*(i+1)/n,d=v0+(v1-v0)*(j+1)/m;
    quad(cloth(u,v,lift),cloth(b,v,lift),cloth(b,d,lift),cloth(u,d,lift),typeof col==='function'?col(i,j):col)
   }
  };
  ribbon(0,1,0,1,8,8,(i,j)=>i===0||i===7||j===0||j===7?oxide:flag);
  for(const a of [.113,.866])ribbon(a,a+.023,.08,.925,1,9,gilt,.022);
  for(const a of [.105,.885])ribbon(.105,.895,a,a+.018,7,1,gilt,.021);
  // A stylised linked lozenge woven into both faces, without pseudo-text.
  for(const b of [-1,1]){
   const q=[.19,.35,.5,.65,.81],yp=[.41,.365,.31,.365,.41];
   for(let k=0;k<4;k++){
    const stripe=(i,j)=>cloth(q[i],.408+b*(yp[i]-.408+j),.026);
    quad(stripe(k,0),stripe(k+1,0),stripe(k+1,.021),stripe(k,.021),gilt)
   }
  }
  for(const v of [.408,.627,.688]){
   const w=v===.408?.105:.061;
   quad(cloth(.5-w,v,.029),cloth(.5,v-w*.46,.029),cloth(.5+w,v,.029),cloth(.5,v+w*.46,.029),gilt)
  }
  for(let k=0;k<5;k++){
   const a=k/5,b=(k+1)/5,p=cloth(a,1),r=cloth(b,1);
   tri(p,r,[r[0]+.12*s,r[1]-.65-.23*(k%2),r[2]+.084],k%2?gold:oxide)
  }
 }
 function rail(o){
  const {x,z}=o;
  for(const a of [-2.91,0,2.91]){
   box(x+a,.15,z,.34,.30,.3,'#92856d');
   box(x+a,.66,z,.181,.91,.18,oxide);
   box(x+a,1.102,z,.25,.097,.245,dark);
   box(x+a,1.18,z,.138,.085,.13,gold)
  }
  for(const y of [.374,.91])box(x,y,z,6.10,.108,.135,grain);
  for(let k=0;k<10;k++)box(x-2.585+k*.57,.626,z,.066,.49,.075,
   tint(oxide,k%3*5),0,0,k%2?.16:-.16)
 }
 function hitch(o){
  const {x,z}=o;
  rings(x,z,[[.016,.22],[.31,.221],[.381,.146],[1.2,.131],[1.31,.195],[1.46,.145]],7,
    (i,k)=>tint(i===2||i===4?'#6d6858':'#928572',k%3*3));
  disc(x,1.462,z,.145,.145,'#ae9f88',7);
  for(let i=0;i<9;i++){
   const a=i*T/9,b=(i+1)*T/9;
   beam([x+.078*cos(a),1.17+.101*sin(a),z+.164],[x+.078*cos(b),1.17+.101*sin(b),z+.164],.018,black)
  }
 }
 function packs(o){
  const {x,z,q}=o;
  const straw='#ac8151',flax='#b59766',rope='#d5bb83';
  for(let j=0;j<3;j++){
   const X=x+q*(j===0?-.57:j===1?.35:-.14),Z=z+(j===0?.11:-.09),Y=j===2?.478:0;
   const w=j===2?.426:.44,d=j===2?.259:.324;
   rings(X,Z,[[Y+.035,w*.78,d*.82],[Y+.098,w,d],[Y+.356,w,d],
    [Y+.478,w*.81,d*.78],[Y+.503,.106,.073]],8,(i,k)=>tint(j===1?flax:straw,(k+i)%3*5));
   for(const dy of [.146,.34])rings(X,Z,[[Y+dy-.016,w+.009,d+.009],[Y+dy+.016,w+.009,d+.009]],8,rope);
   for(const side of sides){
    const u=X+w*.449*side;
    beam([u,Y+.042,Z+d*.838],[u,Y+.386,Z+d*.846],.027,rope);
    beam([u,Y+.386,Z+d*.846],[u,Y+.497,Z+.053],.027,rope)
   }
   box(X,Y+.514,Z,.20,.047,.14,'#7d5b36')
  }
  box(x+.794*q,.26,z,.36,.52,.61,'#755034');
  for(const y of [.084,.437])box(x+.794*q,y,z,.396,.048,.627,'#463931')
 }
 // Branch taper is generated in the local transverse frame. The crown
 // combines broad, uneven clusters and small sprays that break the edge.
 function tree(o){
  const {x,z,h,q}=o,size=h*.093;
  const leaf=north?pick(['#586f47','#687e49','#627c4b','#73884e','#7a874c']):
   outside?pick(['#697c41','#829047','#627944','#7d874e']):pick(['#4b7048','#536d49','#718449']);
  const P=(xx,yy,zz)=>[x+xx*size,h*yy,z+zz*size];
  const bend=(rnd()-.5)*.55,lean=(rnd()-.5)*.48;
  const joint=P(bend,.392,lean);
  const crown=P(bend-.22,.704,lean+.08);
  const wood='#624a33';
  function limb(a,b,r,t,n=5){
   const D=[b[0]-a[0],b[1]-a[1],b[2]-a[2]],s=hypot(...D);
   const sx=D[0]/s,sy=D[1]/s,sz=D[2]/s,az=hypot(sx,sy)||1;
   const axis=[sy/az,-sx/az,0],ortho=[sx*sz/az,sy*sz/az,-az];
   const at=(p,v,k)=>p.map((c,i)=>c+v*(cos(k*T/n)*axis[i]+sin(k*T/n)*ortho[i]));
   for(let i=0;i<n;i++)quad(at(a,r,i),at(a,r,i+1),at(b,t,i+1),at(b,t,i),tint(wood,i%3*7-7))
  }
  const ankle=P(-.024,.079,.06);
  limb([x,.011,z],ankle,o.w,.228*size,7);limb(ankle,joint,.228*size,.173*size,7);
  limb(joint,crown,.171*size,.091*size,6);
  const n=q===3?8:q===2?7:5;
  for(let j=0;j<n;j++){
   const a=j*2.39996+bend*3,dy=.55+j*.37/n;
   const reach=1.76+.91*rnd()-.61*j/n;
   const u=sin(a),v=cos(a);
   const tip=P(bend+u*reach,dy,lean+v*reach);
   const elbow=P(bend+u*.987,.46+.16*j/n+.08*rnd(),lean+v*.827);
   limb(j<n*.61?joint:crown,elbow,.102*size,.073*size);
   limb(elbow,tip,.072*size,.029*size,4);
   const branch=tint(leaf,9*rnd()+14*j/n-8);
   const spread=1.26+.32*rnd();
   mass(tip[0],tip[1],tip[2],spread*size,1.05*size,1.41*size,branch,q===1?5:7);
   if(q>1){
    const tx=tip[0]+.79*size*cos(a),tz=tip[2]-.88*size*sin(a);
    mass(tx,tip[1]+.43*size,tz,.94*size,.91*size,.84*size,tint(branch,6),5)
   }
   const tips=q>1?30:10;
   for(let k=0;k<tips;k++){
    const angle=k*2.41,b=.83+.85*rnd(),sx=sin(angle),sz=cos(angle);
    const px=tip[0]+size*(b*sx+.124*u),py=tip[1]+size*(rnd()-.44)*1.63,pz=tip[2]+size*b*sz;
    const radius=(.17+rnd()*.255)*size;
    const m=tint(branch,rnd()*24-7+7*sySign(py-tip[1]));
    const A=[px+radius*sx,py+radius*.48,pz+radius*sz],B=[px+.21*sz,py,pz-.21*sx],
     C=[px-radius*sx,py-.22,pz-radius*sz],D=[px-.21*sz,py-.073,pz+.21*sx];
    tri(A,B,C,m);tri(C,D,A,tint(m,-6))
   }
  }
  function sySign(y){return y>0?1:-1}
  mass(crown[0],h*.858,crown[2],1.88*size,1.52*size,1.8*size,tint(leaf,8),7)
 }
 // A shallow planted verge has no hard edge. Only the roots, rocks and
 // actual posts enter the collision index. The ground changes to turf here;
 // there is no opaque black circle masquerading as a directional shadow.
 function verge(o,index){
  const {x,z,w,type}=o;
  const planting=type==='tree';
  const n=planting?11:7;
  const ox=planting?3.05:1.08,oz=planting?2.91:.88,y=.031+(index%5)*.00035;
  const m=outside?pick(['#7b8850','#7e905c','#919b62']):'#988968';
  function pos(k,step=1){
   const a=k*T/n;
   return [x+ox*step*sin(a),y+(1-step)*.05,z+oz*step*cos(a)]
  }
  for(let k=0;k<n;k++){
   const a=pos(k,.48),b=pos(k+1,.48),v=pos(k+1,1),u=pos(k,1);
   tri([x,y+.086,z],a,b,tint(m,-17));
   if(g.shadedTri){
    const up=[0,1,0],c=tint(m,-6),out=outside?'#919e69':'#c0aa81';
    g.shadedTri(a,u,v,c,out,out,up,up,up);g.shadedTri(a,v,b,c,out,c,up,up,up)
   }else quad(a,u,v,b,m)
  }
  for(let t=0;t<(planting?16:6);t++){
   const a=t*2.4+index,r=planting?.55+1.98*rnd():.51+.49*rnd();
   const px=x+sin(a)*r,pz=z+cos(a)*r;
   if(abs(px)<17.3)continue;
   tuft(px,pz,t,planting?.44:.28)
  }
 }
 function tuft(x,z,j,size){
  const n=5+j%3;
  for(let k=0;k<n;k++){
   const a=k*2.4+j*.7,side=sin(a),away=cos(a),u=.19*rnd(),h=(.36+.62*rnd())*size;
   const l=x+side*u,v=z+away*u;
   const c=pick(['#788541','#848e4b','#667838','#9e9e55','#647342']);
   tri([l-.037*away,.046,v+.037*side],[l+.037*away,.046,v-.037*side],
    [l+h*side*.59+.085,h+.064,v+h*away*.47],c);
   if(k===2&&j%4===1){
    const b=l+h*side*.59+.085,d=v+h*away*.47;
    for(let t=0;t<3;t++){
     const phi=t*T/3;
     tri([b,h+.03,d],[b+.072*cos(phi),h+.111,d+.072*sin(phi)],
      [b+.058*cos(phi+1.98),h+.13,d+.056*sin(phi+1.98)],j%3?'#dfc886':'#f3ddae')
    }
   }
  }
 }
 linen();
 for(let i=0;i<plan.length;i++){
  const o=plan[i];
  if(o.type==='tree'||o.type==='rock')verge(o,i);
  else disc(o.x,.025,o.z,o.w*1.17,o.d*1.19,outside?'#8a8059':'#a58c68',8);
  if(o.type==='tree')tree(o);
  else if(o.type==='standard')streamer(o);
  else if(o.type==='lantern')lamp(o);
  else if(o.type==='rail')rail(o);
  else if(o.type==='post')hitch(o);
  else if(o.type==='packs')packs(o);
  else if(o.type==='rock')mass(o.x,o.h*.397,o.z,o.w,o.h*.617,o.d,pick(['#988878','#858272','#ab9d87']),7,true)
 }
 if(outside){
  // The grove beyond the wall is a low, uneven embankment. Scattered
  // flower heads and gravel at the foot keep its silhouette untrimmed.
  for(const dir of sides){
   const start=dir>0?45.5:43.75;
   const point=(j,k)=>{
    const x=start+2.48*j,z=4.61+.68*sin(.94*j),
     h=.33+.54*(.5+.5*cos(.51*j));
    return [dir*x,k===1?.054+h:.02,z+(k===1?3.2:k===2?10.1:0)]
   };
   for(let j=0;j<16;j++){
    for(let k=0;k<2;k++){
     const a=point(j,k),b=point(j,k+1),c=point(j+1,k+1),d=point(j+1,k);
     if(dir>0)quad(a,b,c,d,k?'#859555':'#76834a');
     else quad(a,d,c,b,k?'#859555':'#76834a')
    }
   }
   for(let n=0;n<43;n++){
    const z=9+rnd()*82,x=dir*(17.73+rnd()*3.17);
    tuft(x,z,n,.19+.24*rnd())
   }
  }
 }
}
