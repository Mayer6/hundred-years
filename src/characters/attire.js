'use strict';
// Original, stylised costume overlays. Use a separate, cached actor mesh,
// not a morph target. +Z forward, +Y up. The whole piece stays on the torso
// (joint 1 blends into the pelvis at the same heights as the actual belt).
// Requires portraitTraits and figureTools. No texture, random or UI state.
function buildAttire(g,job,era,seed,opts={}){
  const {abs,min,max,PI,cos,sin,hypot,exp,sqrt,floor}=Math,tau=2*PI;
  const portrait=!!opts.portrait,traits=portraitTraits(job,seed,era,opts.age);
  const {wardrobe:{cloth,band},female,tall,breadth,age}=traits;
  const weaver=job==='weaver',scholar=job==='scholar',trader=job==='merchant',
    medic=job==='healer',guard=job==='guard',monk=job==='monk',
    sailor=job==='sailor',farmer=job==='farmer',child=job==='child'||age<16;
  const early=era==='shang'||era==='qin',rustic=farmer||sailor||early;
  const ornate=!rustic&&!child&&!monk&&!guard;
  const saved=[g.material,g.bone,g.uvFace],start=g.data.length;
  const mix=(x,y,t)=>x+(y-x)*t,cut=x=>min(1,max(0,x));
  const smooth=(a,b,x)=>{const v=cut((x-a)/(b-a));return v*v*(3-2*v)};
  const bell=(x,r)=>exp(-((x/r)**2));
  const blend=(a,b,t)=>{
    const x=parseInt(a.slice(1),16),y=parseInt(b.slice(1),16);
    let v=0;for(const j of [16,8,0])v|=Math.round(mix((x>>j)&255,(y>>j)&255,t))<<j;
    return '#'+(v+16777216).toString(16).slice(1)
  };
  const add=(a,b,k=1)=>[a[0]+b[0]*k,a[1]+b[1]*k,a[2]+b[2]*k];
  const diff=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
  const cross=(u,v)=>[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];
  const dot=(u,v)=>u[0]*v[0]+u[1]*v[1]+u[2]*v[2];
  const unit=a=>{const k=1/(hypot(...a)||1);return a.map(n=>n*k)};
  const row=(name,choice)=>choice[((seed>>>0)+name)%choice.length];
  const dark=blend(band,'#241e28',.58),silk=blend(band,cloth,.15);
  const metal=early?'#b6945c':guard?'#bf8d45':age>58?'#c4aa73':'#d6ad63';
  const pale=blend(metal,'#fff0c5',.52),bronze=blend(metal,'#532e1c',.54);
  const tint=early?'#d3b890':child?'#efc598':medic?'#90ab9f':
    farmer?'#ceaf76':sailor?'#aeac89':blend('#ebd6a4',band,.16);
  const thread=blend(tint,cloth,.27),jade=row(3,['#568779','#628f88','#749882','#4e817e']);
  const enamel=medic?'#689080':scholar?'#496e70':trader?'#9c4335':jade;
  const petal=female?row(1,['#ce796b','#9f4e53','#bd7357','#c48379']):blend(silk,metal,.43);
  const soft=blend(petal,'#fff0de',.38);
  // Match each builder's low-frequency shoulder shaping and identity scale.
  let shoulderSet=monk?.092:female?.082:guard?.024:.058;
  if(portrait){
    const shape=figureTools(null,'shape/'+seed+'/'+job,1).rand;
    for(let i=0;i<7;i++)shape();
    shoulderSet+=.012*(2*shape()-1)
  }
  function pt([x,y,z]){
    const a=abs(x);
    if(a>.066&&y>1.13){
      const bend=bell(y-1.29,.109)*smooth(.066,.18,a);
      x*=1-bend*shoulderSet;y-=bend*(monk?.014:.0095)
    }
    return [x*breadth*tall,y*tall,z*tall]
  }
  // Small smooth, vertex-tinted surfaces. The normal is reconstructed from
  // the fitted 3D lattice, after the anisotropic body scale has been applied.
  function patch(cols,rows,fn,color,material=6,wrap=false,reverse=false){
    g.material=material;
    const W=wrap?cols:cols+1,P=[],N=[],C=[];
    for(let j=0;j<=rows;j++)for(let i=0;i<W;i++){
      const u=i/cols,v=j/rows;
      P.push(pt(fn(u,v)));C.push(typeof color==='function'?color(u,v):color)
    }
    for(let j=0;j<=rows;j++)for(let i=0;i<W;i++){
      const k=j*W+i,lo=wrap?(i+W-1)%W:max(0,i-1),hi=wrap?(i+1)%W:min(W-1,i+1);
      const U=diff(P[j*W+hi],P[j*W+lo]),V=diff(P[k+(j<rows?W:0)],P[k-(j?W:0)]);
      N.push(unit(reverse?cross(V,U):cross(U,V)))
    }
    function face(i,j,k){
      if(reverse)[j,k]=[k,j];
      const F=cross(diff(P[j],P[i]),diff(P[k],P[i]));
      if(dot(F,F)<1e-26)return;
      let normal=null;
      const n=id=>dot(F,N[id])>0?N[id]:normal??(normal=unit(F));
      if(Array.isArray(g.morphIds))g.morphIds.push(0,0,0);
      if(g.shadedTri)g.shadedTri(P[i],P[j],P[k],C[i],C[j],C[k],n(i),n(j),n(k));
      else if(g.smoothTri)g.smoothTri(P[i],P[j],P[k],C[i],n(i),n(j),n(k));
      else g.tri(P[i],P[j],P[k],C[i])
    }
    for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
      const a=j*W+i,b=j*W+(i+1)%W;
      face(a,b,b+W);face(a,b+W,a+W)
    }
  }
  // The ribbon is a curved strip, slightly ridged down the middle. It
  // follows an arbitrary seam and its colour varies across the thread.
  function ribbon(path,width,n,color,mat=6,ridge=.00046){
    patch(2,n,(u,v)=>{
      const p=path(v),t=unit(diff(path(min(1,v+.002)),path(max(0,v-.002))));
      const w=typeof width==='function'?width(v):width;
      return [p[0]+(u-.5)*w*t[1],p[1]-(u-.5)*w*t[0],p[2]+sin(PI*u)*ridge]
    },u=>blend(color,u===0?'#513829':'#fff5de',u===.5?.16:.10),mat)
  }
  function cord(path,radius,steps,col,mat=6,sides=portrait?6:4){
    // Orient local cross-sections from the curve tangent, including bends.
    patch(sides,steps,(u,v)=>{
      const p=path(v),t=unit(diff(path(min(1,v+.001)),path(max(0,v-.001))));
      const x=unit(cross(t,[0,0,1])),z=cross(x,t),a=tau*u;
      const r=typeof radius==='function'?radius(v):radius;
      return add(add(p,x,r*cos(a)),z,r*sin(a))
    },(u,v)=>blend(col,'#f8eac0',.069+.061*sin(6*PI*v+u*tau)),mat,true,true)
  }
  function bead(p,w,h,d,col,mat=5,n=portrait?10:7,m=portrait?5:4){
    patch(n,m,(u,v)=>{
      const t=tau*u,j=(v-.5)*(PI-.036),r=cos(j);
      return [p[0]+w*sin(t)*r,p[1]+h*sin(j),p[2]+d*cos(t)*r]
    },(u,v)=>blend(col,v<.5?'#2b2124':'#fff1c4',.32*abs(v-.5)),mat,true)
  }
  // A shallow petal or carved leaf with a raised centre vein and tapered
  // tip. Its base is gently sunk into the substrate rather than floating.
  function leaf(base,angle,len,wid,bulge,col,mat=6,n=portrait?6:4,follow=false){
    const x=cos(angle),y=sin(angle);
    patch(2,n,(u,v)=>{
      const w=wid*(.045+.955*sin(PI*v)**.77)*(u-.5),h=len*v;
      const dx=h*x+w*y,dy=h*y-w*x;
      const bend=follow?front(base[0]+dx,base[1]+dy)-front(base[0],base[1]):0;
      return [base[0]+dx,base[1]+dy,
        base[2]+bend+bulge*sin(PI*v)*(.51+.49*sin(PI*u))-.00033*v]
    },(u,v)=>blend(col,u===.5?'#fff0b7':'#432227',u===.5?.27*sin(PI*v):.21),mat)
  }
  // Sections shared with the original robe in both the portrait and the
  // walking mesh. A local meridian keeps the pattern clear of both sleeves.
  const chest=[[.911,.169,.114,0],[.982,.178,.119,0],[1.007,.188,.127,0],
    [1.038,.185,.122,0],[1.1,.189,.123,.003],[1.184,.211,.131,.006],
    [1.239,.21,.12,.004],[1.285,.207,.111,0],[1.313,.195,.104,0],
    [1.337,.162,.09,0],[1.352,.123,.08,0],[1.37,.079,.064,0]];
  const belt=[[.909,.175,.127,0],[.921,.181,.129,0],[.971,.187,.132,0],[.982,.184,.131,0]];
  function section(rows,y){
    let j=0;
    while(j<rows.length-2&&rows[j+1][0]<y)j++;
    const a=rows[j],b=rows[j+1],t=cut((y-a[0])/(b[0]-a[0]));
    return [mix(a[1],b[1],t),mix(a[2],b[2],t),mix(a[3],b[3],t)]
  }
  function front(x,y){
    const [w,d,cz]=section(chest,y);
    return cz+d*sqrt(max(.001,1-(x/w)**2))
  }
  function lapel(side,y,u,offset=0){
    const t=.25+u*.25,[w,d,cz]=section(chest,y),v=cut((y-1.157)/.207);
    const inner=min(.768*w,.0018+.0489*v**1.143+.0067*sin(v*PI));
    const outer=min(.91*w,inner+.041),x=mix(inner,outer,u);
    const a=Math.asin(x/w),seam=cut((y-1.13)/.04);
    let detail=.0031*sin(u*PI)*cut((y-1.14)/.04);
    if(portrait){
      const ridge=(.0031*sin(u*PI)+.00142*bell(t-.322,.029)+.00106*bell(t-.461,.018))*seam;
      const wr=x+.04*side*cos(y*8)+.45*(y-1.23);
      detail=ridge+(.00334*sin(a*8+22*(y-1.237)**2+side*4.7*y)+.00193*cos(a*13-9*y))*
        (1-smooth(1.262,1.369,y))*smooth(.44,.7,t)+
        .0026*bell(wr-.128,.023)*sin(wr*147)*smooth(.36,.58,t)*bell(y-1.239,.121)+
        bell(t-.207,.077)*bell(y-1.295,.089)*(.00152*sin(y*74-side*.48)+.00097)+
        .00387*bell(y-1.173,.128)*bell(t-.593,.098)*sin(34*y+17*t+side)
    }
    const open=(female?.029:.027)*(1-smooth(.009,.529,t))*smooth(1.279,1.396,y);
    return [side*(w+detail)*sin(a),y-open,cz+(d+detail)*cos(a)+offset]
  }
  function strap(t,u=.5,h=0){
    const x=portrait?.112-.287*t+(u-.5)*.033+.0057*sin(t*PI):.129-.295*t+(u-.5)*.032;
    const y=portrait?1.323-.398*t:1.317-.333*t;
    const relief=portrait?.0096+.00128*sin(u*PI)+.00105*bell(abs(u-.5)-.361,.057):.021+.002*sin(u*PI);
    return [x,y,front(x,y)+relief+h]
  }
  function beltPoint(a,y,lift=0){
    // The original leather belt consists of 28 flat sectors. Interpolate
    // those same facets under the inlay, including the rounded shoulders.
    const [w,d]=section(belt,y),p=a*28/tau,i=floor(p),f=p-i,A=i*tau/28,B=(i+1)*tau/28;
    return [w*mix(sin(A),sin(B),f),y,d*mix(cos(A),cos(B),f)+lift]
  }
  function loop(anchor,w,h,depth,thick,color,mat=5,n=portrait?20:14){
    cord(v=>[anchor[0]+w*cos(tau*v),anchor[1]+h*sin(tau*v),
      anchor[2]+depth*sin(tau*v)*sin(tau*v)],thick,n,color,mat,portrait?5:4)
  }
  // The circular inlay has an inset centre, a rolled brass edge and four
  // tiny holdfasts. Its visual scale follows the clasp already on the robe.
  function buckle(){
    const rich=ornate||guard,mineral=rich?5:6;
    for(const y of [.925,.968]){
      for(const sign of [-1,1]){
        const start=sign<0?.185:.325,end=sign<0&&(trader||medic)?.64:.93;
        ribbon(t=>beltPoint(sign*mix(start,end,t),y+.0015*sin(t*PI),.00086),rich?.0031:.0024,
          portrait?12:7,rich?metal:thread,mineral,.00053)
      }
    }
    const centre=[.014,.947,.1396];
    loop(centre,.029,.0171,.0001,.00165,rich?metal:thread,mineral,portrait?22:14);
    bead([.014,.947,.1422],.0193,.0124,.00365,rich?enamel:silk,mineral);
    if(rich){
      for(const v of [0,PI/2,PI,3*PI/2])
        bead([.014+.0279*cos(v),.947+.0166*sin(v),.1419],.00285,.0027,.00235,pale,5,6,3);
      const petals=guard?4:6;
      for(let j=0;j<petals;j++){
        const a=j*tau/petals;
        leaf([.014,.947,.1454],a,.0095,.0038,.001,metal,5,3)
      }
    }else{
      for(const v of [-1,1])ribbon(t=>[.014+.016*(2*t-1),.947+v*.006*(2*t-1),.1458],
        .002,4,tint,6,.00025)
    }
  }
  function edging(){
    const simple=child||early||farmer,embroidery=portrait&&!simple&&!guard;
    for(const side of [-1,1]){
      const start=guard?1.276:monk?1.25:1.188;
      const limit=side>0&&(trader||medic||monk)?1.18:1.339;
      if(start<limit){
        ribbon(t=>lapel(side,mix(start,limit,t),.821,.00127),simple?.0021:.00295,
          portrait?18:11,thread,6,.00043);
        if(!simple||monk)ribbon(t=>lapel(side,mix(start,limit,t),.412,.00142),.00174,portrait?18:11,
          blend(tint,metal,.31),6,.00031);
        if(embroidery&&limit-start>.06){
          const count=monk?4:8;
          for(let j=0;j<count;j++){
            const h=mix(start+.005,limit-.006,(j+.5)/count);
            // A herringbone row interlocks with the existing raised piping.
            for(const k of [-1,1]){
              ribbon(t=>lapel(side,h+(.0065*t-.003),.567+k*t*.094,.00165),.00119,2,tint,6,.00023)
            }
          }
        }
      }
    }
  }
  function silkKnot(cx,cy,depth,scale,rich){
    const count=rich?4:2;
    for(let n=0;n<count;n++){
      const a=n*tau/count+(rich?PI/4:.17),c=cos(a),s=sin(a);
      cord(t=>{
        const b=PI*t,u=.002+.0185*sin(b),v=.00485*sin(2*b)*sin(b);
        const x=cx+scale*(u*c-v*s),y=cy+scale*(u*s+v*c);
        return [x,y,depth+front(x,y)-front(cx,cy)+scale*(.0014+.0017*cos(2*b)+.001*sin(3*b))]
      },scale*.00168,portrait?12:8,n%2?thread:silk,6,portrait?5:4)
    }
    bead([cx,cy,depth+.0025],.0052*scale,.0053*scale,.0038*scale,rich?metal:tint,rich?5:6,8,4)
  }
  function rosette(){
    const y=weaver?1.283:medic?1.276:1.264;
    const stem=lapel(-1,y,.566,.00035),[x,h,z]=stem;
    // A blossom sewn to the left lapel. Each petal is a pitched three-
    // dimensional fold, with the centre bead bound into a separate socket.
    const n=weaver?7:medic?5:6,size=weaver?(age>=58?.0175:.0205):.0156;
    const tone=medic?jade:weaver?petal:enamel;
    bead([x,h,z+.0015],size*.76,size*.76,.0045,dark,6,10,4);
    for(let k=0;k<n;k++){
      const a=tau*(k+.18)/n,accent=k%2?blend(tone,'#fff3cc',.14):tone;
      leaf([x+.001*cos(a),h+.001*sin(a),z+.0023],a,size,size*.62,.0036,accent,6,portrait?6:4,true);
      if(portrait&&weaver)leaf([x+.001*cos(a+.36),h+.001*sin(a+.36),z+.005],a+.36,size*.64,
        size*.48,.00255,soft,6,4,true)
    }
    loop([x,h,z+.0062],.0067,.0067,.00025,.00111,metal,5,portrait?14:10);
    bead([x,h,z+.0067],.0053,.0053,.0036,medic?'#c8d6c0':jade,5,portrait?10:8,4);
    // Twin slender falls curve with the lapel, tied back into the lining.
    for(const side of [-1,1]){
      const path=t=>{
        const p=lapel(-1,y-.0705*t,.566+.117*side*sin(PI*t),.0022+.0011*sin(PI*t));
        return [p[0],p[1],p[2]+.001*cos(PI*t)]
      };
      cord(path,.00112,portrait?10:7,side<0?metal:thread,side<0?5:6,4);
      const b=path(.88);
      bead(b,.0026,.0035,.0022,side<0?pale:jade,5,6,3)
    }
    const beadBase=lapel(-1,y-.0711,.566,.00198);
    bead(beadBase,.0036,.0056,.00324,metal,5,7,4);
    if(weaver){
      for(let i=-2;i<=2;i++){
        const path=t=>lapel(-1,y-.074-.030*t,.566+i*(.033+.032*t),.00145+.0008*sin(PI*t));
        ribbon(path,.00148,4,i%2?soft:silk,6,.00025)
      }
    }
  }
  function strapBuckle(){
    const center=portrait?.285:.308;
    // Two rolled loops over the existing diagonal bag strap, with a narrow
    // rectangular keeper. All corners follow the exact strap generation.
    for(const k of [-1,1]){
      const edge=center+k*.024;
      cord(t=>strap(edge,.115+t*.77,.00143+.00025*sin(t*PI)),.0018,portrait?7:5,
        trader?metal:bronze,5,5);
      ribbon(t=>strap(mix(.085,.68,t),.5+.305*k,.00091),.00172,portrait?16:9,
        trader?tint:thread,6,.00024)
    }
    for(const k of [-1,1])cord(t=>strap(center+.024*(2*t-1),.5+k*.385,.00123),.00166,4,metal,5,5);
    const c=strap(center,.5,.00158);
    bead(c,.0068,.0065,.0039,medic?jade:metal,5,9,4);
    if(portrait)bead(add(c,[0,0,.0037]),.0032,.0032,.0017,medic?pale:enamel,5,7,3)
  }
  function plainFastening(){
    const y=child?1.218:farmer?1.257:1.248;
    const p=lapel(-1,y,.56,.0012);
    silkKnot(...p,child?.64:rustic?.83:.9,false);
    if(!child){
      const second=lapel(-1,y-.051,.56,.00098);
      silkKnot(...second,.69,false);
      ribbon(t=>lapel(-1,y-.051*t,.56,.00155),.00215,8,tint,6,.00026)
    }
  }
  function guardPlate(){
    const y=1.273;
    for(const side of [-1,1]){
      const p=lapel(side,y+.022,.65,.0015);
      // Antiqued gilt studs and a diagonal silk loop above the cuirass.
      bead(p,.0074,.0074,.0046,metal,5);
      bead(add(p,[0,0,.004]),.0031,.0031,.0029,enamel,5,6,3);
      ribbon(t=>lapel(side,mix(y,y+.053,t),.56+.106*sin(t*PI),.0014),.0034,9,metal,5,.00028)
    }
  }
  try{
    g.bone=1;g.uvFace=null;
    buckle();edging();
    if(guard)guardPlate();
    else if(monk){
      // Leave the large existing bead strand clear. Only attach stitching
      // to the unobstructed upper strap near the shoulder.
      for(const u of [.19,.81])ribbon(t=>strap(.012+.038*t,u,.0011),.0026,6,tint,6,.00021);
      const b=lapel(-1,1.302,.55,.00193);
      bead(b,.0048,.0048,.0024,tint,6,9,4)
    }else if(ornate){
      if(!trader)rosette();
      else{
        const p=lapel(-1,1.277,.56,.00145);silkKnot(...p,1,true);
        const a=lapel(-1,1.232,.56,.00145);silkKnot(...a,.71,false)
      }
      if(medic||trader)strapBuckle()
    }else plainFastening()
  }finally{
    [g.material,g.bone,g.uvFace]=saved
  }
  return (g.data.length-start)/27
}
