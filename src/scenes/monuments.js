'use strict';
// Original interpretations for the playable city, not measured restorations.
// Metres, +Y up, main facade toward +Z. The footprint includes all eaves,
// stair toes and swept corners. Passage widths are CLEAR openings, before a
// controller applies its own radius. Gate axes go right through the model.
function changAnBounds(kind){
 const table={
  //          width  depth height  openings   clear width
  mingde:    [47,    14,   17,      5,         4.2],
  zhuque:    [34,    12,   15,      3,         4.2],
  chengtian: [48,    15,   18.6,    5,         4.2],
  xuanwu:    [32,    12,   14.2,    3,         4.2],
  ward:      [11,     5.6,  7,      1,         3.8],
  hall:      [46,    24,   18,      0,         0],
  office:    [26,    14,   10.6,    0,         0],
  market:    [18,    12,   13.8,    0,         0],
  drum:      [ 7,     6,    9.2,    0,         0]
 };
 if(!Object.hasOwn(table,kind))throw new RangeError('Unknown Chang’an monument: '+kind);
 const [width,depth,height,n,clear]=table[kind];
 return {width,depth,height,passages:Array.from({length:n},(_,i)=>({x:(i-(n-1)/2)*6,width:clear}))}
}
function buildChangAnMonument(g,kind,seed=42){
 const {width:W,depth:D,height:H,passages}=changAnBounds(kind);
 const {sin,cos,PI,abs,hypot,max,min,round,floor}=Math,T=PI*2,signs=[-1,1];
 const big=kind==='mingde'||kind==='chengtian'||kind==='hall',
  ceremonial=kind==='chengtian'||kind==='hall',military=kind==='xuanwu',
  small=kind==='ward',market=kind==='market',drum=kind==='drum';
 let state=2166136261;
 for(const ch of String(seed)+'/'+kind)state=Math.imul(state^ch.charCodeAt(0),16777619);
 const random=()=>((state=Math.imul(state,1664525)+1013904223>>>0)/4294967296);
 const tone=(col,v)=>{const c=parseInt(col.slice(1),16);
  return '#'+[16,8,0].map(n=>min(255,max(0,(c>>n&255)+v)).toString(16).padStart(2,'0')).join('')};
 const tint=(col,r=6)=>tone(col,floor((random()-.5)*r*2));
 const tile=tint(ceremonial?'#465957':military?'#434b4d':'#525d5b',4);
 const roll=tone(tile,17),rim=tone(tile,-18),shadow='#362825';
 const red=tint(military?'#803d31':market?'#92432d':ceremonial?'#a34831':'#97452e',5);
 const deep=tone(red,-25),wood='#76452d',oiled='#593726',edge='#b97441',gold='#d2a15e',buff='#f2d59a';
 const green=military?'#425253':'#32625c',lake=tone(green,18),linen='#ead4aa';
 const plaster=tint(ceremonial?'#e6c69b':military?'#b39b7d':small?'#dac098':'#ceab7e');
 const ash='#8f8879',pale=ceremonial?'#d3c7ae':'#b9ad94',sill='#6e695f';
 const tri=(a,b,c,col)=>g.tri(a,b,c,col),box=(...a)=>g.box(...a),beam=(...a)=>g.beam(...a);
 function quad(a,b,c,d,col){tri(a,b,c,col);tri(a,c,d,col)}
 const move=(p,x,y,z)=>[p[0]+x,p[1]+y,p[2]+z];
 // All one-sided inlays are laid just proud of a solid substrate. Reverse
 // the winding on the back rather than asking for a second material pass.
 function rect(x,y,z,w,h,col,s=1){
  const a=s*w*.5,b=h*.5;
  quad([x-a,y-b,z],[x+a,y-b,z],[x+a,y+b,z],[x-a,y+b,z],col)
 }
 function lozenge(x,y,z,w,h,col,s=1){
  quad([x-s*w,y,z],[x,y-h,z],[x+s*w,y,z],[x,y+h,z],col)
 }
 function disk(x,y,z,r,col,n=10,s=1){
  for(let i=0;i<n;i++){
   const a=T*i/n,b=T*(i+1)/n;
   tri([x,y,z],[x+r*cos(a),y+s*r*sin(a),z],[x+r*cos(b),y+s*r*sin(b),z],col)
  }
 }
 function post(x,z,y0,y1,r,col,segments=8){
  const b=.90*r;
  for(let i=0;i<segments;i++){
   const u=T*i/segments,v=T*(i+1)/segments;
   const p=(a,h,w)=>[x+w*sin(a),h,z+w*cos(a)];
   const a=p(u,y0,r),k=p(v,y0,r),l=p(v,y1,b),d=p(u,y1,b);
   if(g.smoothTri){
    const n=t=>[sin(t),0,cos(t)],n0=n(u),n1=n(v);
    g.smoothTri(a,k,l,col,n0,n1,n1);g.smoothTri(a,l,d,col,n0,n1,n0)
   }else quad(a,k,l,d,col)
  }
 }
 // Balanced tapered beams. Coordinates are along the facade and normal to
 // it. Wider upper arms project in two directions beneath the purlins.
 function bracket(x,y,z,s,k,turned=false,simple=false){
  const a=(u,v,t,w,h,d,col)=>box(x+(turned?t*s:u)*k,y+v*k,z+(turned?u:t*s)*k,
     (turned?d:w)*k,h*k,(turned?w:d)*k,col);
  a(0,.08,0,.51,.24,.52,deep);
  a(0,.22,.09,.97,.155,.34,green);
  a(0,.33,.23,.24,.22,.99,red);
  if(simple){a(0,.50,.42,1.30,.16,.44,edge);return}
  for(const side of signs)a(.384*side,.375,.08,.244,.177,.34,edge);
  a(0,.48,.37,1.53,.14,.38,red);
  a(0,.595,.54,.31,.13,1.06,lake);
  a(0,.715,.85,.46,.16,.41,deep)
 }
 // A four-sided hipped roof. All slopes share the corner curve. Tile ribs
 // are modelled with a raised crown and shaded return, not horizontal slats.
 // A skirt may end at the raised clerestory rather than continuing inside it.
 function roof(y,w,d,rise,crest,opts={}){
  const A=w*.5,B=d*.5-(opts.slim?0:.01),slim=opts.slim||false,smallRoof=w<12;
  const R=max(0,A-B*(ceremonial?.96:1.03)),end=opts.stop||1;
  const lift=min(.91,B*.146,rise*.29),thick=min(.27,B*.055);
  const steps=slim?3:smallRoof?3:5;
  const corner=(side,u,t)=>{
   const a=A-(A-R)*t,b=B*(1-t);
   const h=y+rise*(.617*t+.383*t*t)+lift*u**4*(1-t)**1.6;
   return side===0?[a*u,h,b]:side===1?[a,h,-b*u]:side===2?[-a*u,h,-b]:[-a,h,b*u]
  };
  for(let side=0;side<4;side++){
   const lateral=side%2===1,run=lateral?d:w;
   const n=max(6,round(run/(smallRoof?.43:slim?.86:.75))),th=smallRoof?.034:.048;
   const at=(u,t)=>corner(side,u,t);
   for(let i=0;i<n;i++){
    const u=2*i/n-1,v=2*(i+1)/n-1,mid=(u+v)/2;
    const col=tint(tile,5);
    for(let j=0;j<steps;j++){
     const t=end*j/steps,h=end*(j+1)/steps;
     const a=at(u,t),b=at(v,t),c=at(v,h),e=at(u,h);
     tri(a,b,c,col);
     const apex=h===1&&(lateral||R===0);
     if(!apex)tri(a,c,e,col);
     if((!smallRoof||!lateral)&&j<steps-(lateral?1:0)){
      const sideWidth=(v-u)*.162;
      const p=move(at(mid,t),0,th,0),q=move(at(mid,h),0,th,0);
      quad(at(mid-sideWidth,t),p,q,at(mid-sideWidth,h),roll);
      quad(p,at(mid+sideWidth,t),at(mid+sideWidth,h),q,rim)
     }
    }
    const a=at(u,0),b=at(v,0),down=(p,h)=>move(p,0,-h,0);
    quad(a,down(a,thick*.53),down(b,thick*.53),b,rim);
    quad(down(a,thick*.53),down(a,thick),down(b,thick),down(b,thick*.53),red);
    // A closed timber soffit, lifted to the first purlin. Below the eave
    // the pale board ends and alternating dark rafters are visible from foot.
    const under=u=>down(at(u,min(end,.30)),thick+.075);
    quad(down(a,thick),under(u),under(v),down(b,thick),i%2?oiled:wood);
    if(!slim&&!lateral){
     const tip=down(at(mid,0),thick*.56);
     rect(tip[0],tip[1],tip[2]+(side===0?.01:-.01),smallRoof?.093:.145,thick*.31,edge,side===0?1:-1)
    }
   }
   // Bent hip ridge of half-round tiles. Its broad saddle ends exactly
   // at the eave; along both slopes it has a narrow highlight and a return.
   const parts=steps+1;
   for(let j=0;j<parts;j++){
    const a=end*j/parts,b=end*(j+1)/parts;
    const lip=t=>move(at(1,t),0,.11*(smallRoof?.67:1),0);
    const edge=(s,t)=>corner(s,s===side?1-.17/max(1,lateral?B:A):-1+.17/max(1,lateral?A:B),t);
    for(const f of [side,(side+1)%4]){
     const x=edge(f,a),z=edge(f,b);
     quad(x,lip(a),lip(b),z,f===side?roll:rim)
    }
   }
  }
  if(end<1)return;
  const top=y+rise,topH=crest-top;
  if(R<.12){
   box(0,top+topH*.15,0,.40,topH*.30,.40,rim);
   post(0,0,top+.30*topH,crest-.075,.11,edge);
   box(0,crest-.04,0,.17,.08,.17,gold);return
  }
  const r=min(.35,topH*.34);
  box(0,top+.088,0,R*2+.16,.19,r*1.43,rim);
  box(0,top+.19,0,R*2+.27,.076,r*1.56,roll);
  if(ceremonial)box(0,top+.041,0,R*2+.31,.052,r*1.69,green);
  // A pair of slender, inward-curving chiwei. Layer the outer ceramic
  // back and the recessed band, leaving the tip as part of the silhouette.
  for(const s of signs){
   const P=(u,v,z)=>[s*(R+u*topH),top+v*topH,z*min(.26,topH*.28)];
   const path=[[-.22,.04],[.23,.02],[.43,.27],[.48,.67],[.39,1],[.13,.81],[.23,.66],[.17,.45],[-.075,.27]];
   const n=path.length;
   for(let i=0;i<n;i++){
    const a=path[i],b=path[(i+1)%n];
    quad(P(...a,-1),P(...b,-1),P(...b,1),P(...a,1),i<4?roll:rim)
   }
   for(const f of signs){
    for(const [a,b,c] of [[0,1,8],[8,1,7],[1,2,7],[2,3,7],[7,3,6],[3,4,6],[4,5,6]])
     tri(P(...path[a],f),P(...path[b],f),P(...path[c],f),green);
    for(let k=0;k<3;k++){
     const v=.255+k*.121;
     quad(P(.22,v,f*1.03),P(.415,v+.10,f*1.03),P(.42,v+.145,f*1.03),P(.22,v+.045,f*1.03),k===0?gold:lake)
    }
   }
  }
 }
 // Inlay strokes are drawn from original ten-unit calligraphic skeletons.
 // Reading order on the +Z side of the lintel is right to left.
 // Each pair of digits gives an (x,y) from the upper left.
 const letters={
  '明':['1118','11414717','1444','61819878','616549','6383','6585'],
  '德':['2103','2406','1519','3292','6153','34949636','3436','5456','7476','3797','3829','48598998','6869','8899'],
  '門':['1119','11414414','1232','61919989','616494','7292'],
  '朱':['2204','2393','1595','5059','4509','5599'],
  '雀':['3203','505343','7192','3306','2429','2494','2696','2898','6369','2999'],
  '承':['218153','535947','031409','2444','3666','3878','736599','9375'],
  '天':['2181','1494','51544419','5499'],
  '玄':['4051','1292','532565','7438','1898','7699'],
  '武':['2171','0494','3558','1618','0967','4353','6064789997','8192'],
  '太':['1393','51554419','5499','4758'],
  '極':['1019','0323','1407','1426','3191','615372','3444473734','739478','7897','3999'],
  '殿':['111608','11515313','1323','2434','2427','4447','1525','2555','1757','2819','4859','717263','718193','6484','657899','958669'],
  '市':['4051','1292','2528','258588','535947'],
  '坊':['1117','0323','0827','6071','3393','534609','54848868'],
  '署':['11919313','3133','6163','3494','5057','1595','8328','47979949','4878','4749']
 };
 function plaque(label,y,z,width,height){
  const scale=height/1.24,cx=width/2;
  box(0,y,z,width,height,.13*scale,oiled);
  const face=z+.074*scale;
  rect(0,y,face,width*.963,height*.904,gold);
  rect(0,y,face+.008,width*.943,height*.823,'#203d39');
  const stride=min(width/(label.length+.48),height*.895),size=min(stride*.83,height*.686);
  for(const side of signs)lozenge(side*(cx-height*.281),y,face+.023,height*.063,height*.084,edge);
  Array.from(label).forEach((ch,i)=>{
   const x=(.5*(label.length-1)-i)*stride;
   for(const contour of letters[ch]){
    for(let j=2;j<contour.length;j+=2){
     const ax=(Number(contour[j-2])-4.8)*size/10+x,ay=y+(4.8-Number(contour[j-1]))*size/10;
     const bx=(Number(contour[j])-4.8)*size/10+x,by=y+(4.8-Number(contour[j+1]))*size/10;
     const len=hypot(bx-ax,by-ay);
     if(!len)continue;
     const u=(bx-ax)/len,v=(by-ay)/len,k=size*(abs(v)>.65?.036:.029),at=face+.027;
     const p=(x,y,j,t)=>[x+u*j*k+v*t*k,y+v*j*k-u*t*k,at];
     quad(p(ax,ay,-.52,1),p(bx,by,.59,1.06),p(bx,by,.9,-1.06),p(ax,ay,-.69,-.85),buff)
    }
   }
  })
 }
 function rail(z,y,w,n,scale,col=red){
  const v=scale;
  for(const h of [.12,.62])box(0,y+h*v,z,w,.101*v,.119*v,h===.62?edge:col);
  for(let i=0;i<=n;i++){
   const x=(i/n-.5)*w;
   box(x,y+.391*v,z,.157*v,.789*v,.157*v,col);
   box(x,y+.76*v,z,.216*v,.083*v,.212*v,pale);
   if(i<n)for(const r of [.34,.66])box(x+w*r/n,y+.37*v,z,.082*v,.43*v,.073*v,col)
  }
 }
 // Timber lattice with a lighter paper backing on inhabited rooms. A real
 // gallery in front casts shadows over the alternating doors and windows.
 function screens(y,z,w,h,bays,s,doors=false){
  const delta=w/bays;
  for(let i=0;i<bays;i++){
   const x=w*((i+.5)/bays-.5),door=doors&&abs(x)<delta*1.38;
   const ww=delta*(door?.84:.76),ht=h*(door?.86:.584);
   const cy=y+(door?.5:.551)*h;
   const surface=t=>z+s*t;
   rect(x,cy,surface(.023),ww+.12,ht+.16,deep,s);
   rect(x,cy,surface(.031),ww,ht,door?wood:tint('#8e7959',13),s);
   if(door){
    for(const p of signs){
     const dx=p*ww*.25+x;
     rect(dx,cy,surface(.044),ww*.445,ht*.91,deep,s);
     rect(dx,cy+ht*.137,surface(.054),ww*.364,ht*.525,shadow,s);
     rect(dx,cy-ht*.286,surface(.054),ww*.365,ht*.236,tone(red,-13),s);
     lozenge(dx,cy-ht*.286,surface(.064),ww*.088,ht*.087,edge,s);
     for(let k=-2;k<=2;k++)rect(dx+k*.061*ww,cy+ht*.137,surface(.072),.042,ht*.53,edge,s)
    }
   }else{
    const n=round(ww/.26);
    for(let j=0;j<=n;j++)rect(x+(j/n-.5)*ww,cy,surface(.048),.052,ht,deep,s);
    for(const j of [-.3,0,.3])rect(x,cy+j*ht,surface(.059),ww,.048,wood,s);
    box(x,cy-ht*.5-.096,surface(.063),ww+.23,.13,.214,deep)
   }
  }
 }
 function colonnade(base,roofY,w,d,bays,sideBays,scale,simple=false){
  const beamH=roofY-.91*scale;
  const shaftTop=beamH+.02*scale;
  const column=(x,z,side,s)=>{
   const k=scale;
   box(x,base+.096*k,z,.696*k,.192*k,.696*k,pale);
   post(x,z,base+.177*k,shaftTop,.238*k,tint(red,6),simple?6:9);
   bracket(x,beamH,z,s,k,side,simple)
  };
  for(const s of signs){
   const z=d*.5*s;
   box(0,beamH-.105*scale,z,w+.43*scale,.276*scale,.31*scale,deep);
   box(0,beamH+.53*scale,z+s*.74*scale,w+1.78*scale,.195*scale,.295*scale,green);
   box(0,beamH+.698*scale,z+s*.752*scale,w+1.86*scale,.14*scale,.347*scale,edge);
   for(let i=0;i<=bays;i++)column(w*(i/bays-.5),z,false,s);
   const x=w*.5*s;
   box(x,beamH-.11*scale,0,.306*scale,.276*scale,d,deep);
   box(x+s*.75*scale,beamH+.53*scale,0,.294*scale,.205*scale,d+1.57*scale,green);
   for(let i=1;i<sideBays;i++)column(x,d*(i/sideBays-.5),true,s)
  }
  box(0,roofY-.246*scale,0,w+1.8*scale,.205*scale,d+1.8*scale,oiled)
 }
 function streamer(x,y,z,h,col,turn=1){
  const w=h*.237;
  box(x,y,z,w+.24,.085,.10,wood);
  const sample=(u,t)=>[x+w*(u+.135*t*t*turn),y-t*h,z+.053+.097*t*t+.09*sin(t*7+.44)*u];
  for(let k=0;k<4;k++){
   const t=k*.25,v=(k+1)*.25;
   for(const s of signs){
    quad(sample(0,t),sample(s*.42,t),sample(s*.42,v),sample(0,v),col);
    quad(sample(s*.42,t),sample(s*.5,t),sample(s*.5,v),sample(s*.42,v),gold)
   }
  }
  const fn=(a,b)=>move(sample(a,b),0,0,.026);
  quad(fn(0,.17),fn(.29,.29),fn(0,.41),fn(-.29,.29),buff);
  quad(move(fn(0,.23),0,0,.013),move(fn(.16,.29),0,0,.013),move(fn(0,.35),0,0,.013),move(fn(-.16,.29),0,0,.013),col);
  for(const a of [-.41,-.2,0,.2,.41]){
   const b=sample(a,1);
   tri(move(b,-.064,0,0),move(b,.064,0,0),move(b,.03*turn,-h*.09,0),col)
  }
 }
 function gate(){
  const base=small?3.57:military?5.77:ceremonial?6.46:big?6.28:5.99;
  const clear=small?3.33:military?4.27:ceremonial?4.86:big?4.69:4.41;
  const body=small?D*.445:D*.757,front=body*.5,K=small?.68:1;
  // Interiors of the openings are kept clear of ALL geometry below the lintel.
  // The leaves are folded into the jamb recesses, not across the travel line.
  const pads=[];let x0=-W/2;
  for(const {x,width} of passages){
   pads.push([x0,x-width/2-.22*K]);x0=x+width/2+.22*K
  }
  pads.push([x0,W/2]);
  for(const [i,[a,b]] of pads.entries()){
   const w=b-a,c=(a+b)*.5,end=i===0||i===pads.length-1;
   box(c,base*.5,0,w-.008,base,body,tint(plaster,4));
   box(c,.331*K,0,w-.018,.662*K,body+.18*K,sill);
   box(c,base-.19*K,0,w-.018,.327*K,body+.17*K,tone(plaster,-19));
   if(end){
    const sign=i===0?-1:1;
    // Irregular bonded stone ends visible from beyond the curtain wall.
    for(let j=0;j<2;j++){
     const count=round(body/1.19)+j;
     for(let k=0;k<count;k++){
      const h=body/count;
      const y=(.167+.321*j)*K,Z=body*(k+.5)/count-front,Y=.154*K,V=h*.5-.014,X=sign*W*.5;
      quad([X,y-Y,Z-sign*V],[X,y+Y,Z-sign*V],[X,y+Y,Z+sign*V],[X,y-Y,Z+sign*V],tint(ash,11))
     }
    }
   }
   for(const s of signs){
    // Flush ochre rammed-earth lifts above a bonded stone footing.
    for(let k=0;k<2;k++){
     const n=max(1,round(w/1.12)+k),step=w/n;
     for(let j=0;j<n;j++)rect(a+(j+.5)*step,(.165+k*.327)*K,(front+.097*K)*s,step-.026,.307*K,tint(ash,13),s)
    }
    const layer=(base-.9*K)/(small?6:11);
    for(let k=0;k<(small?6:11);k++){
     const y=K*.71+layer*(k+.5);
     rect(c,y,s*(front+.009),w-.027,layer-.021,tint(plaster,4),s)
    }
    if(end){
     const dir=i===0?-1:1;
     box(c+dir*(w*.5-.39*K),base*.485,s*(front+.107*K),.756*K,base*.97,.292*K,tone(plaster,-15));
     if(!small){
      const fat=w*.30;
      const u=c+dir*(fat*.78);
      // Raised pilasters and a recessed relieving panel break up the long
      // approach walls. No graphically invented arrow loops or arches.
      for(const edge of [-1,1]){
       const t=u+edge*fat*.43;
       box(t,base*.487,s*(front+.083),.185,base*.736,.199,tone(plaster,-12));
       box(t,.753,s*(front+.111),.295,.216,.268,ash)
      }
      box(u,base*.846,s*(front+.115),fat+.23,.152,.251,tone(plaster,-13));
      box(u,base*.871,s*(front+.119),fat+.32,.086,.335,sill);
      // Weathered outer corner guards, iron tie plates and timber wedges.
      for(let k=0;k<5;k++){
       const x=c+dir*(w*.5-.42),y=.89+k*.97;
       rect(x,y,s*(front+.262),.64,.11,sill,s);
       rect(x,y,s*(front+.267),.102,.19,wood,s)
      }
      if(s===1)streamer(c-1.32*dir,base-.57,front+.26,3.66,military?'#456162':ceremonial?'#a23c2b':'#a3412e',dir)
     }
    }
   }
  }
  box(0,(base+clear)*.5,0,W-.02,base-clear,body-.022,tone(plaster,-8));
  box(0,base+.036,0,W-.015,.101,body+.27*K,sill);
  box(0,base+.145*K,0,W-.025,.181*K,body+.324*K,pale);
  for(const {x,width} of passages){
   const half=width*.5;
   for(const sign of signs){
    const jamb=x+sign*(half+.11*K);
    // Solid timber reveals and transverse lintels give depth from inside.
    box(jamb,clear*.5,0,.153*K,clear,body+.052*K,wood);
    for(const s of signs){
     const z=s*(front+.132*K);
     box(x+sign*(half+.232*K),clear*.5,z,.455*K,clear,.364*K,red);
     box(x+sign*(half+.27*K),.31*K,z,.533*K,.62*K,.50*K,ash);
     box(x+sign*(half+.248*K),clear-.249*K,z,.493*K,.257*K,.452*K,green);
     const e=x+sign*(half+.346*K);
     for(let n=0;n<3;n++)rect(e,.94*K+n*.954*K,z+s*.19*K,.077*K,.32*K,edge,s)
    }
    const z=small?-.13:.42,w=small?1.28:2.18,h=clear-.26*K;
    const u=x+sign*(half+.020*K);
    box(u+sign*.064*K,h*.5+.08*K,z,.128*K,h,w,deep);
    for(let j=0;j<(small?3:5);j++){
     const n=small?3:5;
     box(u-sign*.004*K,h*.5+.08*K,z+(j+.5-n*.5)*w/n,.009*K,h-.045,w/n-.035,tint(red))
    }
    for(const v of [.12,.48,.87])box(u-sign*.012*K,.08*K+h*v,z,.009*K,.133*K,w-.015,shadow)
   }
   for(const s of signs){
    const z=s*(front+.22*K);
    box(x,clear+.164*K,z,width+.82*K,.328*K,.47*K,deep);
    box(x,clear+.341*K,z,width+.98*K,.108*K,.514*K,edge);
    if(!small){
     box(x,clear+.50*K,z,width+.92*K,.20*K,.382*K,green);
     for(let j=-2;j<=2;j++){
      const u=x+j*width*.194;
      box(u,clear+.175*K,z+s*.245*K,.215*K,.201*K,.118*K,red);
      lozenge(u,clear+.175*K,z+s*.312*K,.069*K,.067*K,gold,s)
     }
    }
   }
   if(!small){
    const n=7;
    for(let j=0;j<n;j++){
     const z=body*((j+.5)/n-.5);
     box(x,clear+.027,z,width+.51,.18,.224,oiled);
     for(const side of signs)box(x+side*(half+.09),clear*.5,z,.173,clear,.191,deep)
    }
    for(let j=-2;j<=2;j++)box(x+j*.732,clear+.163,0,.365,.071,body-.13,oiled)
   }
  }
  if(small){
   box(0,3.89,0,10.32,.53,2.29,deep);
   for(const f of signs){
    box(0,4.26,f*1.33,10.34,.22,.26,green);
    for(let j=-2;j<=2;j++)bracket(j*2.20,4.035,f*1.306,f,.719,false,true)
   }
   plaque('坊門',4.01,1.75,2.01,.674);
   roof(4.65,W,D,1.77,H);
   return
  }
  const label={mingde:'明德門',chengtian:'承天門',zhuque:'朱雀門',xuanwu:'玄武門'}[kind];
  plaque(label,clear+.995,front+.50,4.35,1.11);
  // Gate towers sit on a deep independent terrace, so the rampart can
  // abut either side without intersecting a tile edge or the open passages.
  const balcony=base+.25,n=big?9:7;
  const eave=military?9.98:kind==='zhuque'?10.67:ceremonial?11.11:10.87;
  const colW=W-7.28,colD=D-4.56,coreW=colW-2.26,coreD=colD-2.16;
  box(0,balcony+.026,0,W-1.72,.198,body+.138,pale);
  box(0,(balcony+eave)/2,0,coreW,eave-balcony,coreD,ceremonial?linen:tone(plaster,4));
  for(const s of signs){
   screens(balcony+.10,coreD*.5*s,coreW-.32,eave-balcony-1.01,n,s,ceremonial);
   rail(s*(front-.092),balcony+.095,W-2.51,n+4,1.06,ceremonial?red:wood);
   for(let i=-1;i<=1;i++)box(s*(coreW*.5+.018),balcony+1.67,i*coreD*.284,.066,1.67,coreD*.21,shadow);
   box(s*(W*.5-1.28),balcony+.77,0,.14,.117,body-.12,wood);
   for(const f of signs)box(s*(W*.5-1.28),balcony+.41,f*(front*.72),.182,.826,.169,red)
  }
  colonnade(balcony+.114,eave,colW,colD,n,3,big?1.22:1.01,military);
  if(military){
   // A timber watch screen along either wing of the northern gateway.
   for(const s of signs)for(const f of signs){
    const cx=s*(W*.5-1.87),z=f*(front-.35);
    box(cx,balcony+1.077,z,2.26,.19,.28,deep);
    for(let j=-2;j<=2;j++)box(cx+j*.389,balcony+.56,z,.237,.954,.176,wood)
   }
  }
  if(big){
   const upperY=ceremonial?13.91:12.76;
   const upperW=W-10.55,upperD=D-5.54;
   const topRise=H-upperY-1.026;
   roof(eave,W,D,3.33,0,{stop:.521,slim:true});
   // The seat board bridges the hip to the narrower gallery. An
   // open ring would show daylight through the lower roof at the corners.
   const neck=eave+1.32;
   box(0,neck+.053,0,W-5.93,.27,D*.567,deep);
   box(0,(neck+upperY)*.5,0,upperW,upperY-neck,upperD,deep);
   for(const f of signs){
    const z=f*(upperD*.5+.112);
    box(0,neck+.091,z,upperW+.51,.19,.261,green);
    box(0,upperY-.19,z,upperW+.78,.157,.37,edge);
    const h=upperY-neck-.377;
    for(let i=0;i<9;i++){
     const d=upperW/9,x=d*(i-4);
     rect(x,neck+.164+.5*h,z,h>.54?d*.83:d*.7,h*.78,shadow,f);
     for(let k=-1;k<=1;k++)rect(x+k*d*.202,neck+.164+h*.5,z+f*.08,.096,h*.862,red,f)
    }
   }
   roof(upperY,W-4.98,D-2.85,topRise,H)
  }else roof(eave,W,D,H-eave-.865,H)
 }
 function stairs(cx,width,rise,depth,s,start,n){
  for(let i=0;i<n;i++){
   const h=rise*(i+1)/n,z=s*(start-(i+.5)*depth/n);
   box(cx,h*.5,z,width,h,depth/n+.004,i%2?ash:tone(ash,5));
   box(cx,h-.038,z+s*.047,width+.045,.078,depth/n-.004,tint(pale,3))
  }
  for(const f of signs){
   const x=cx+f*(width/2+.17);
   beam([x,.149,s*(start-.151)],[x,rise+.087,s*(start-depth-.066)],.252,pale)
  }
 }
 function hall(){
  const side=D*.5,platform=ceremonial?1.98:.89;
  const stairDepth=ceremonial?3.41:1.67,plinthD=D-2*stairDepth,plinthW=W-2.14;
  const base=platform*.172;
  box(0,base*.5,0,plinthW,base,plinthD,sill);
  box(0,platform*.548,0,plinthW-.77,platform*.822,plinthD-.54,ash);
  box(0,platform-.12,0,plinthW-.26,.24,plinthD+.04,pale);
  for(const f of signs){
   const n=ceremonial?17:11,step=(plinthW-.82)/n;
   for(let i=0;i<n;i++){
    const x=(i-(n-1)/2)*step;
    rect(x,platform*.512,(plinthD/2-.254)*f,step-.031,platform*.55,tint(ash,7),f);
    if(ceremonial)rect(x,platform*.499,(plinthD/2-.207)*f,step*.81,.651,tone(ash,-10),f)
   }
   if(ceremonial)for(const x of [-12,0,12])stairs(x,x===0?6.29:4.24,platform,stairDepth-.15,f,side-.17,11);
   else stairs(0,5.62,platform,stairDepth-.16,f,side-.15,5)
  }
  const eave=ceremonial?9.28:6.16;
  const colW=W-(ceremonial?8.74:5.36),colD=plinthD-1.21;
  const coreW=colW-(ceremonial?4.61:3.61),coreD=colD-(ceremonial?4.89:3.49);
  const n=ceremonial?9:5;
  box(0,(platform+eave)*.5,0,coreW,eave-platform,coreD,ceremonial?'#a44b31':linen);
  for(const s of signs){
   const z=s*coreD*.5,k=ceremonial?1.09:.83;
   box(0,platform+.18,z,coreW+.2,.36,.275,deep);
   screens(platform+.18,z,coreW-.32,eave-platform-1.36,n,s,true);
   for(let i=0;i<=n;i++){
    const x=(coreW-.21)*(i/n-.5);
    box(x,(platform+eave)*.5,z+s*.128,.23*k,eave-platform,.22,red)
   }
   for(let j=-1;j<=1;j++){
    const x=s*(coreW*.5+.071);
    box(x,platform+(eave-platform)*.493,j*coreD*.307,.135,(eave-platform)*.567,coreD*.251,deep);
    for(let p=-2;p<=2;p++)box(x+s*.081,platform+(eave-platform)*.493,j*coreD*.307+p*coreD*.046,.094,(eave-platform)*.53,.058,edge)
   }
   if(ceremonial){
    // Stone balusters are interrupted for the three broad flights.
    for(const [a,b] of [[-21.46,-14.56],[-9.57,-3.67],[3.67,9.57],[14.56,21.46]]){
     const z=s*(plinthD*.5-.278);
     box((a+b)*.5,platform+.705,z,b-a,.133,.16,pale);
     for(let j=0;j<=5;j++){
      const x=a+(b-a)*j/5;
      box(x,platform+.43,z,.153,.854,.153,pale);
      box(x,platform+.863,z,.206,.137,.206,ash)
     }
    }
   }
  }
  colonnade(platform,eave,colW,colD,n,ceremonial?5:3,ceremonial?1.67:1.18);
  plaque(ceremonial?'太極殿':'署',eave-(ceremonial?1.95:1.37),colD*.5+.29,ceremonial?4.92:1.53,ceremonial?1.4:1.03);
  if(ceremonial){
   const upper=12.38;
   roof(eave,W,D,4.53,0,{stop:.391,slim:true});
   box(0,10.27,0,37.44,4.19,15.67,deep);
   for(const f of signs){
    const z=7.861*f;
    box(0,10.915,z,37.94,.262,.33,green);
    box(0,11.965,z,38.47,.164,.34,edge);
    for(let i=-4;i<=4;i++){
     rect(i*3.967,11.48,z+.036*f,3.44,.66,shadow,f);
     for(const p of [-1,0,1])rect(i*3.967+p*.849,11.48,z+.054*f,.082,.713,red,f);
     bracket(i*3.967,11.382,z+.12*f,f,.88,false,true)
    }
   }
   roof(upper,42.4,20.97,H-upper-1.17,H)
  }else roof(eave,W,D,H-eave-.823,H)
 }
 function suspendedDrum(x,y,z,r){
  const n=18;
  // Tang-style barrel drum, axle along the sight line, muted hide heads.
  const ring=(t,k,a)=>[x+cos(a)*k*r,y+sin(a)*k*r,z+r*t];
  const rows=[[-.74,.83,deep],[-.635,.854,edge],[-.31,.956,red],[0,1,red],[.31,.956,red],[.635,.854,red],[.74,.83,edge]];
  for(let i=0;i<n;i++){
   const a=i*T/n,b=(i+1)*T/n;
   for(let j=1;j<rows.length;j++){
    const [u,v]=rows[j-1],[t,k,c]=rows[j];
    quad(ring(u,v,a),ring(u,v,b),ring(t,k,b),ring(t,k,a),i%2?c:tone(c,-6))
   }
  }
  for(const f of signs){
   const h=z+f*.743*r;
   disk(x,y,h,r*.827,linen,n,f);
   disk(x,y,h+f*.011,r*.759,'#d6b784',n,f);
   disk(x,y,h+f*.019,r*.163,'#b98658',12,f);
   for(let i=0;i<n;i++){
    const a=i*T/n;
    disk(x+cos(a)*r*.783,y+sin(a)*r*.783,h+f*.023,r*.029,wood,5,f)
   }
  }
  for(const f of signs){
   const u=x+f*r*1.142;
   box(u,y,z,r*.14,2.59*r,r*.183,deep);
   box(u,y-1.29*r,z,.37*r,.15*r,1.34*r,wood);
   beam([x+.89*r*f,y-.168*r,z],[u,y+.147*r,z],.085,edge)
  }
  box(x,y+r*1.234,z,2.83*r,.164*r,.169*r,red);
  for(const f of signs)beam([x+f*.521*r,y+.784*r,z],[x+f*.66*r,y+1.265*r,z],.049,gold)
 }
 function tower(){
  // The trading hall has a shuttered lower shop and a covered lookout.
  // The street drum sits lower and can be seen through the open frame.
  const base=drum?.447:.731,low=drum?0:5.25,deck=drum?2.85:6.13,top=drum?6.81:10.26;
  const w=W*(drum?.685:.796),d=D*(drum?.654:.694);
  box(0,base*.5,0,w+.974,base,d+.91,ash);
  box(0,base-.082,0,w+1.17,.183,d+1.08,pale);
  if(market){
   const n=5,inside=w-1.96;
   box(0,(base+low)*.5,0,inside,low-base,d-1.94,plaster);
   for(const s of signs){
    const z=s*(d*.5-.97);
    screens(base+.135,z,inside-.21,low-base-1.21,n,s,true);
    box(0,base+.571,z+s*.188,inside+.31,.121,.524,wood);
    for(const f of signs){
     const x=f*w*.358;
     for(let i=0;i<4;i++){
      const u=x+(i-1.5)*.659,cloth=i%2?'#437371':'#b25e39';
      rect(u,low-1.54,s*(d*.5+.266),.631,1.58,cloth,s);
      rect(u,low-2.174,s*(d*.5+.286),.632,.063,linen,s)
     }
     box(x,low-.739,s*(d*.5+.251),2.93,.104,.119,deep)
    }
   }
   colonnade(base,low,w,d,n,3,.99,true);
   roof(low,W,D,1.97,0,{stop:.531,slim:true});
   box(0,5.534,0,w-.77,1.519,d-1.289,deep)
  }else{
   for(const s of signs)for(const f of signs){
    const x=s*(w*.5-.216),z=f*(d*.5-.239);
    box(x,base+.095,z,.593,.198,.593,pale);
    post(x,z,base+.177,deck,.212,red);
    beam([x,deck-.788,z],[x*.64,deck-.137,z],.143,deep);
    beam([x,deck-.788,z],[x,deck-.137,z*.62],.143,deep)
   }
   for(const s of signs){
    box(0,deck-.218,s*(d*.5-.25),w+.22,.239,.299,green);
    box(s*(w*.5-.212),deck-.218,0,.297,.236,d+.11,red)
   }
  }
  const uw=w*(drum?.924:.85),ud=d*(drum?.94:.79);
  box(0,deck,0,uw+1.12,.28,ud+1.091,oiled);
  box(0,deck+.14,0,uw+1.17,.104,ud+1.12,edge);
  for(const s of signs){
   rail(s*(ud*.5+.334),deck+.187,uw+.744,drum?4:8,.897);
   for(let j=0;j<=4;j++)box(s*(uw/2+.35),deck+.561,ud*(j/4-.5),.136,.762,.139,red);
   box(s*(uw/2+.35),deck+.826,0,.108,.111,ud+.49,wood)
  }
  if(market){
   for(const f of signs){
    box(f*4.04,deck+1.714,0,3.36,3.341,ud-.916,plaster);
    for(const s of signs){
     rect(f*4.04,deck+1.96,s*((ud-.916)*.5+.029),2.87,1.868,shadow,s);
     for(let i=-3;i<=3;i++)rect(f*4.04+i*.371,deck+1.96,s*((ud-.916)*.5+.052),.064,1.88,wood,s)
    }
   }
   plaque('市',4.31,d*.5+.215,1.738,1.22)
  }
  const r=drum?.948:1.073;
  suspendedDrum(0,deck+.26+1.36*r,.013,r);
  colonnade(deck+.2,top,uw,ud,drum?1:3,drum?1:2,drum?.752:.944,drum);
  roof(top,drum?W:W-1.24,drum?D:D-1.57,H-top-(drum?.607:.808),H,{slim:drum})
 }
 const attributes=[g.material,g.bone,g.uvFace];
 try{
  g.material=0;g.bone=0;g.uvFace=null;
  if(passages.length)gate();else if(market||drum)tower();else hall()
 }finally{[g.material,g.bone,g.uvFace]=attributes}
}
