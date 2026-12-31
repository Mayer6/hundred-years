'use strict';
// Sample the same independent landmark stream as the conversation portrait.
// Both the bind mesh and the animation palette need these offsets. Sampling
// never depends on the number of rings at the current viewing distance.
function humanFaceFit(job,seed,traits,anime=false){
  const {maturity,archetype,female}=traits,child=job==='child',weaver=job==='weaver';
  const smile=(weaver?.274:child?.19:job==='healer'?.083:0)+(anime?(child?.142:female?.077:.018):0);
  const faceRand=figureTools(null,'face-'+seed,1).rand;
  const next=()=>faceRand()*2-1;
  const lipSlope=(faceRand()-.48)*(weaver?.0021:.00363)+(job==='guard'?-.0009:job==='monk'?.00081:weaver?.00061:0);
  const cheek=traits.cheek+(child?.0038:female?.0024:.0014)+.00084*next();
  const gaze=.00024*next(),sideBias=next(),browArch=next(),browWidth=traits.browWidth+.74*next(),lidFold=next();
  const soft=anime&&female&&!child;
  const eyeBias=(soft?.00043:.00084)*next(),smirk=(soft?.00047:.00088)*next(),philtrum=(soft?.00091:.0014)*next();
  const alar=((child?.0103:female?.01125:.01245)+.00119*next()+.00072*maturity)*(anime?(child?.812:female?.769:.865):1);
  const deviation=.00152*next(),ridge=(child?.0115:female?.0106:.0121)+.00174*next();
  const nostril=(child?.0675:female?.0683:.0663)+.00198*next()-.0015*maturity+
    (anime?(child?.0008:female?.00523:.001):0);
  const noseTip=nostril+.0092+.00163*next(),tipRadius=.0102+.0017*next()+(child?.0011:0);
  const faceFlat=(child?.71:female?.735:.774)+.061*next()-(anime?.047:0);
  const hollow=(female?.0012:.00165)+.00077*next()+.00073*maturity;
  const cheekX=.0437+.0042*next(),chinZ=.00264*next(),forehead=.00274*next();
  const eyeDepth=(female?.00561:.00657)+.00135*next()+.0014*maturity;
  const lipVolume=(child?.995:female?1.192:1.052)+.122*next()-.113*maturity;
  const malar=.00365*next()+.0017*smile-.0034*maturity;
  const broad=archetype==='round'||archetype==='square',angular=archetype==='diamond'||archetype==='heart';
  const fat=child?1:Math.min(1,Math.max(0,(broad?.68:angular?.31:.46)+.21*next()-.34*maturity));
  const glabella=(female?.0022:.0035)+.00081*next();
  const noseBridge=(child?.42:female?.487:.557)+.047*next();
  const nasalDip=(child?.00052:female?.00075:.00126)+.00048*next();
  const mouthHeight=(child?.0414:female?.043:.0424)+.00137*next()+.0012*smile+philtrum+
    (anime?(child?.0017:female?.00925:.0028):0);
  const chinDepth=(child?.00086:female?.0017:.0029)+.0014*next();
  const foldSet=.00137*next(),browTail=.00122*next(),lipArc=.00088*next(),part=.019*next(),arch=.005*next();
  return {cheek,gaze,sideBias,browArch,browWidth,lidFold,eyeBias,smirk,alar,deviation,ridge,nostril,
    noseTip,tipRadius,faceFlat,hollow,cheekX,chinZ,forehead,eyeDepth,lipVolume,malar,broad,angular,fat,
    glabella,noseBridge,nasalDip,chinDepth,foldSet,browTail,part,arch,smile,
    mouthHeight:mouthHeight+.66*lipArc,lipSlope:lipSlope+.00368*smile-.66*lipArc+(soft?.00049:0)};
}
// Bind meshes for articulated street residents. All dimensions are local metres.
// The same seed selects proportions and wardrobe at both distances.
function buildHuman(g,job,era,seed,phase=null,pose={}) {
  if(phase!=null) return buildPerson(g,job,era,seed,phase);
  const child=job==='child', guard=job==='guard', monk=job==='monk',
    farmer=job==='farmer', weaver=job==='weaver', merchant=job==='merchant',
    healer=job==='healer', sailor=job==='sailor', scholar=job==='scholar';
  const anime=pose?.style==='anime';
  const details=portraitTraits(job,seed,era,pose?.age,anime?'anime':undefined);
  const {tall,breadth,female,age,chin,faceLength,wide,jawRatio,eyeX,eyeY,eyeW,eyeH,tilt,
    beard,nose,maturity,chinWidth,wardrobe:{cloth,band,skirt,trouser,accent}}=details;
  const soft=anime&&female&&!child;
  const fit=humanFaceFit(job,seed,details,anime);
  const grooming=anime?illustratedHairPlan(job,era,details):null;
  const dark='#28252a',linen='#e7d8b4',leather='#654032',gold='#d7a451';
  const mid=!!pose?.lod, fabric=weaver||merchant||scholar||era==='myth'?6:0;
  const savedBone=g.bone||0,savedMaterial=g.material||0,savedUV=g.uvFace||null;
  g.uvFace=null;
  const tag=(bone,material=0)=>{g.bone=bone;g.material=material};
  const {sin,cos,abs,sqrt,exp,pow,max,min,PI,hypot}=Math, turn=2*PI;
  const mix=(a,b,t)=>a+(b-a)*t, cut=(x,l=0,h=1)=>max(l,min(h,x));
  const smooth=(a,b,x)=>{const t=cut((x-a)/(b-a));return t*t*(3-2*t)};
  const bell=(x,w)=>{const t=x/w;return abs(t)>3.5?0:exp(-t*t)};
  const blink=cut(+pose?.blink||0), speak=cut(+pose?.speak||0);
  const vec=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
  const unit=v=>{const d=hypot(...v)||1;return v.map(t=>t/d)};
  const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const shoulderSet=monk?.092:female?.082:guard?.024:.058;
  const pt=([x,y,z])=>{
    const ax=abs(x);
    if(y>1.13&&y<1.52&&ax>.066&&g.bone!==2){
      const shoulder=bell(y-1.29,.109)*smooth(.066,.18,ax)*(1-smooth(.298,.329,ax));
      x*=1-shoulder*shoulderSet;
      y-=shoulder*(monk?.014:.0095);
    }
    return [x*breadth*tall,(g.bone===2?chin+(y-chin)*faceLength:y)*tall,z*tall];
  };
  const tri=(a,b,c,col)=>g.tri(pt(a),pt(b),pt(c),col);
  const quad=(a,b,c,d,col)=>{tri(a,b,c,col);tri(a,c,d,col)};
  const blend=(a,b,k)=>{
    const A=parseInt(a.slice(1),16),B=parseInt(b.slice(1),16);
    const r=Math.round(mix(A>>16,B>>16,k)),g=Math.round(mix(A>>8&255,B>>8&255,k)),b2=Math.round(mix(A&255,B&255,k));
    return '#'+(0x1000000+(r<<16)+(g<<8)+b2).toString(16).slice(1);
  };
  const shade=(col,t)=>blend(col,t>0?'#fff1cd':'#180f14',abs(t));
  const skin=anime?blend(details.skin,'#f6d3bf',child?.066:female?.037:.013):
    blend(shade(details.skin,details.skin==='#ebbe97'?-.067:-.026),'#b56756',.037);
  const hairRng=figureTools(g,'locks-'+seed,1).rand;
  const silver=smooth(.31,.92,maturity)*(.66+.31*hairRng())*.784;
  const hair=monk?skin:anime?blend(details.hair,'#a19788',.706*silver):
    blend(details.hair,'#aca79e',cut((age-44)/42)*.66);
  const brush=figureTools(g,'brush/'+job+'/'+era+'/'+seed,1).rand;
  brush(); // Keep the old landmark stream stable.
  const irisHue=details.iris;
  const eyeCut=brush()*2-1,browFlow=brush()*2-1,faceFlow=brush()*2-1;
  const expressionSeed=figureTools(g,'landmarks/'+job+'/'+seed,1).rand;
  const sideLandmarks=Array.from({length:14},()=>2*expressionSeed()-1);
  const palpebral=sideLandmarks[1],wingSkew=sideLandmarks[6],tipSkew=sideLandmarks[7];
  const profileSeed=figureTools(g,'shape/'+seed+'/'+job,1).rand;
  // Portrait samples temple, jaw, shoulder and complexion before brow lift.
  for(let k=0;k<9;k++)profileSeed();
  const browLift=.0013*(profileSeed()*2-1);
  const warm=blend(skin,'#be6250',.15);
  // Parametric patches with shared normals and seam wrap. Normal directions
  // are derived after scaling, including the nonuniform breadth of the body.
  function surface(w,h,at,mat,wrap=false,flip=false,colored=false,relax=null) {
    if(mid)w=Math.max(wrap?5:2,Math.round(w*.51));
    const points=[],normals=[],cols=wrap?w:w+1;
    const tex=colored?[]:null,tints=colored?[]:null;
    for(let j=0;j<=h;j++)for(let i=0;i<cols;i++){
      const local=at(i/w,j/h,j);
      if(tex){
        tints.push(local[3]);
        tex.push(local.length>=6?[cut(local[4]),cut(local[5])]:null);
      }
      points.push(pt(local));
    }
    for(let j=0;j<=h;j++)for(let i=0;i<cols;i++) {
      const a=j*cols, b=a+i;
      const tangent=vec(points[a+(wrap?(i+1)%w:min(i+1,w))],points[a+(wrap?(i+w-1)%w:max(0,i-1))]);
      const rise=vec(points[b+(j<h?cols:0)],points[b-(j?cols:0)]);
      const N=unit(flip?cross(rise,tangent):cross(tangent,rise));
      normals.push(relax?relax(N,i/w,j/h):N);
    }
    const face=(a,b,c,color)=>{
      // Split the normal at an abrupt fold instead of interpolating through
      // the opposite hemisphere at a tucked seam.

      if(flip)[b,c]=[c,b];
      if(tex)g.uvFace=tex[a]&&tex[b]&&tex[c]?[...tex[a],...tex[b],...tex[c]]:null;
      if(g.smoothTri){
        const fac=cross(vec(points[b],points[a]),vec(points[c],points[a]));
        let n;
        const adjacent=i=>{
          const v=normals[i];
          if(fac[0]*v[0]+fac[1]*v[1]+fac[2]*v[2]>0)return v;
          return n??(n=unit(fac));
        };
        if(colored&&g.shadedTri)g.shadedTri(points[a],points[b],points[c],
          tints[a],tints[b],tints[c],adjacent(a),adjacent(b),adjacent(c));
        else g.smoothTri(points[a],points[b],points[c],color,adjacent(a),adjacent(b),adjacent(c));
      }
      else g.tri(points[a],points[b],points[c],color);
    };
    for(let j=0;j<h;j++)for(let i=0;i<w;i++){
      const a=j*cols+i,b=j*cols+(i+1)%cols;
      const color=colored?tints[a]:typeof mat==='string'?mat:mat((i+.5)/w,(j+.5)/h,j);
      face(a,b,b+cols,color);face(a,b+cols,a+cols,color);
    }
    if(tex)g.uvFace=null;
  }
  const paint=(w,h,at,wrap=false,flip=false,relax=null)=>surface(w,h,at,null,wrap,flip,true,relax);
  // Cross sections [height, half breadth, half depth, offset X, offset Z,
  // cloth ripple amplitude, paint of band above].
  function lathe(rows,col,n=16,fold=0,phase=0){
    surface(n,rows.length-1,(u,v,j)=>{
      const [h,w,d,x=0,z=0,a=0]=rows[j], t=turn*u;
      const pleat=a*(.64*sin(fold*t+.43*v+phase)+.36*sin((fold-2)*t-1.04*v));
      return [x+(w+pleat)*sin(t),h,z+(d+pleat)*cos(t)];
    },(u,v,j)=>rows[j][6]||col,true);
  }
  function egg(x,y,z,w,h,d,c,n=10,m=6,tilt=0){
    surface(n,mid?Math.max(2,Math.ceil(m*.52)):m,(u,v)=>{
      const a=u*turn,b=(v-.5)*(PI-.05),dx=w*sin(a)*cos(b),dy=h*sin(b);
      return [x+dx*cos(tilt)-dy*sin(tilt),y+dy*cos(tilt)+dx*sin(tilt),z+d*cos(a)*cos(b)];
    },c,true);
  }
  // Tubes use a consistent cross section along an arbitrary axis.
  function tube(a,b,r1,r2,c,n=7) {
    const T=unit(vec(b,a)),X=unit(cross(T,abs(T[2])>.94?[0,1,0]:[0,0,1])),Z=cross(X,T);
    surface(n,1,(u,v)=>a.map((x,i)=>mix(x,b[i],v)+mix(r1,r2,v)*(sin(u*turn)*X[i]+cos(u*turn)*Z[i])),c,true);
  }
  const short=farmer||sailor||child||guard;
  const shoe=guard?'#352d29':weaver||merchant?'#44312d':farmer?'#6d5036':'#3d3431';
  const sole=shade(shoe,-.34),welt=shade(shoe,.29);
  const hem=short? .604:weaver||monk? .169:.297, flare=short? .233:.274, hemDepth=short? .157:.192;
  for(const s of [-1,1]){
    const x=s*.102;
    tag(s<0?11:12);
    lathe([[0,.049,.124,x,.042,0,sole],[.008,.058,.135,x,.042,0,sole],
      [.016,.06,.137,x,.043,0,welt],[.021,.059,.136,x,.043,0,shade(shoe,-.16)],
      [.031,.058,.134,x,.043],[.043,.057,.129,x,.043],[.063,.054,.122,x,.043],
      [.078,.052,.104,x,.032],[.086,.051,.092,x,.02],[.103,.05,.068,x,-.002,0,welt],
      [.112,.043,.057,x,-.002]],shoe,mid?14:20);
    tag(s<0?7:8);
    // End the breeches inside the garment. Hidden upper legs do not need
    // to be rasterized, and cannot break through the skirt in a deep bow.
    const pants=[[.088,.047,.059,x,0,0,'#9a8b72'],[.159,.052,.061,x,0,0,'#82715b'],
      [.174,.054,.065,x,.001,0,'#9a8b72'],[.219,.06,.067,x,.004,0,trouser],
      [.24,.078,.084,x,0,.006],[.288,.072,.078,x,0,.004]];
    if(short)pants.push([.363,.077,.086,x,.009,.007],[.408,.081,.094,x,.015,.006],
      [.458,.077,.085,x,.018,.005],[.54,.081,.095,x,.011,.006],[.613,.074,.083,x,.007,.004],
      [.683,.058,.066,x*.96,0,.003],[.726,.046,.055,x*.91,0,.002]);
    else pants.push([hem<.2?.319:.394,.063,.075,x,.01,.003]);
    lathe(pants,trouser,14,5);
    if(!mid&&short){
      // Cloth puttees wound around the ankle, each over the previous turn.
      for(let j=0;j<3;j++)surface(14,1,(u,v)=>{
        const a=turn*u,y=.113+.029*j+.012*v+.011*sin(a+.92*j);
        const r=.052+.005*j-.002*v;
        return [x+r*sin(a),y,.003+(r+.009)*cos(a)];
      },guard?'#7d6855':j===1?'#ad9c7e':'#c0ac8e',true);
    }
    // The shader blends the tibia into the thigh across the knee.
    // Raised toe seam.
    tag(s<0?11:12);
    surface(10,1,(u,v)=>{
      const a=(u-.5)*2.48;
      return [x+sin(a)*.058,.047+v*.005+.011*cos(a),.044+cos(a)*.127];
    },welt);
    if(!mid){
      surface(15,2,(u,v)=>{
        const a=(u-.5)*2.56;
        return [x+sin(a)*(.057-.004*v),.029+v*(.025+.007*cos(a)),.044+cos(a)*(.136-.012*v)];
      },shade(shoe,.084));
      for(let k=-4;k<=4;k++){
        const a=k*.24;
        const edge=t=>[x+.06*sin(t),.024+.002*sin(t),.043+.137*cos(t)];
        tube(edge(a-.054),edge(a+.054),.00098,.00098,welt,4);
      }
    }
  }
  const lower=[[hem,flare,hemDepth,0,.007,.022,band],[hem+.013,flare+.002,hemDepth,0,.007,.022,shade(band,.12)],
    [hem+.021,flare,hemDepth,0,.007,.022,band],[hem+.04,flare-.003,hemDepth-.002,0,.007,.021]];
  // Rings straddle the bent knees to keep both the silhouette and the
  // pleats continuous as their contact point travels up the cloth.
  const rings=short?4:mid?7:11;
  for(let j=1;j<rings;j++){
    const f=j/rings;
    lower.push([mix(hem+.04,.851,f),mix(flare-.003,.208,f),mix(hemDepth-.002,.137,f),
      0,.007*(1-f),mix(.021,.007,f)]);
  }
  lower.push([.851,.208,.137,0,0,.007],[.924,.171,.117,0,0,.006]);
  tag(13,fabric);
  lathe(lower,skirt,38,12,1.4);
  const chest=[[.911,.169,.114,0,0,.003],[.982,.178,.119,0,0,.005],[1.007,.188,.127,0,0,.006],
    [1.038,.185,.122,0,0,.005],[1.1,.189,.123,0,.003,.005],[1.184,.211,.131,0,.006,.001],
    [1.239,.21,.12,0,.004,.002],[1.285,.207,.111,0,0,.001],
    [1.313,.195,.104],[1.337,.162,.09],[1.352,.123,.08],[1.37,.079,.064],
    [1.381,.062,.06],[1.384,.043,.044]];
  // The robe turns in under the neck. The last ring sits under the skin,
  // leaving no hollow rim from above or from the first-person camera.

  function section(rows,t) {
    let k=0;
    while(k<rows.length-2 && rows[k+1][0]<t)k++;
    const a=rows[k],b=rows[k+1], f=cut((t-a[0])/(b[0]-a[0]));
    return a.map((v,i)=>mix(v,b[i]||0,f));
  }
  const front=(rows,x,y)=>{
    const [,w,d,,z=0]=section(rows,y);
    return z+d*sqrt(max(.004,1-x*x/w/w));
  };
  function crossing(start,end,from,to,radius,offset,c) {
    const strap=(u,v)=>{
      const x=mix(start,end,v)+(u-.5)*radius, y=mix(from,to,v);
      return [x,y,front(chest,x,y)+offset+.002*sin(u*PI)];
    };
    const edge=u=>u<.2||u>.8?shade(c,-.12):c;
    surface(5,18,strap,edge,false,to<from);
    surface(5,mid?4:7,(u,v)=>{
      const [x,y,z]=strap(u,0),a=v*PI*.97;
      return [x+.0093*sin(a),y+(.046-.0133*u)*sin(a)-.012*v*v,z*cos(a)-.0067*v];
    },edge);
  }
  const neck=female?.929:child?.946:monk?.981:.993;
  tag(1,1);
  const throat=[[1.32,.106,.068,0,-.007],[1.353,.078,.061,0,-.008],
    [1.371,.061,.056,0,-.008],[1.385,.054,.053,0,-.008],
    [1.399,.051,.052,0,-.009],[1.412,.05,.052,0,-.01],
    [1.426,.05,.053,0,-.012],[1.441,.053,.056,0,-.013],
    [1.456,.055,.058,0,-.013],[1.472,.057,.06,0,-.015],[1.52,.056,.063,0,-.017]];
  // Under-jaw shade moves with this person's chin, including children.
  paint(22,throat.length-1,(u,v,j)=>{
    const [y,w,d,,z]=throat[j],a=(u-.5)*turn,n=cos(a),l=sin(a);
    const slope=.386+.734*smooth(1.358,1.455,y);
    const tendon=bell(abs(a)-slope,.244)*bell(y-1.411,.052);
    const hollow=bell(a,.494)*bell(y-1.372,.021);
    const relief=.00253*tendon-.00219*hollow+bell(a,.27)*bell(y-1.401,.011)*(female||child?.00111:.00248);
    const under=bell(y-chin+.008*speak-.0074-.0221*l*l,.028)*(.58+.42*n);
    const tone=blend(skin,'#874f41',.136*under);
    return [(w*neck+relief)*l,y,(d+relief)*n+z,shade(tone,.038*tendon-.25*under-.054*hollow-.052)];
  },true);
  // The over-robe and both lapels share a single continuous mesh from
  // the breast to the throat, including all seams visible from above.
  tag(1,fabric);
  const lapels=[.911,.982,1.007,1.038,1.1,1.157,1.184,1.213,1.239,1.262,1.285,1.303,1.313,1.326,1.337,1.345,1.352,1.361,1.37,1.377,1.381,1.384];
  const back=shade(linen,-.13);
  const shoulder=(t,side,j)=>{
    const y=lapels[j], [,w,d,,z=0]=section(chest,y);
    const upper=cut((y-1.157)/.207);
    const edge=.0018+.0489*upper**1.143+.0067*sin(upper*PI);
    const inner=min(.768*w,edge), outer=min(.91*w,inner+.041);
    const center=t<=.25?inner*t*4:t<=.5?mix(inner,outer,t*4-1):0;
    const a=t<=.5?Math.asin(center/w):mix(Math.asin(outer/w),PI,t*2-1);
    const trim=t>.25&&t<.5? .0031*sin((t-.25)*4*PI)*cut((y-1.14)/.04):
      .0032*sin(8*a+4.7*side*y)*(1-smooth(1.262,1.369,y))*smooth(.44,.7,t)*(1-smooth(.89,1,t));
    const open=(female?.029:.027)*(1-smooth(.009,.529,t))*smooth(1.279,1.396,y);
    return [side*(w+trim)*sin(a),y-open,z+(d+trim)*cos(a)];
  };
  for(const side of [-1,1]){
    surface(20,lapels.length-1,(u,v,j)=>shoulder(u,side,j),(u,v,j)=>{
      if(lapels[j]<1.157)return cloth;
      if(u<.25)return back;
      if(u<.34)return linen;
      if(u<.465)return band;
      return cloth;
    },false,side<0);
  }
  paint(24,mid?3:5,(u,v)=>{
    const a=turn*u,f=cos(a),drop=(female?.028:.024)*pow(max(0,f),1.44);
    const y=1.3861-drop+.0015*sin(2*a+.56)-.019*(1-v);
    const [,w,d,,z]=section(throat,y);
    const seam=-.00119+.0068*smooth(.038,.586,v)-.0058*smooth(.91,1,v);
    return [(w*neck+seam)*sin(a),y,z+(d+seam)*f,shade(linen,-.088-.094*bell(v-.67,.11))];
  },true);
  if(!guard){
    // The lower half is one opaque sash, tucked under the waist belt.
    surface(6,12,(u,v)=>{
      const y=mix(1.169,.963,v), x=.002-.144*v+(.044-.009*v)*u;
      return [x,y,front(chest,x,y)+.005*cut(v*14)+.002*sin(u*PI)];
    },u=>u<.34?linen:u<.84?band:cloth,false,true);
    surface(4,3,(u,v)=>{
      const y=mix(1.169,1.121,v),x=-.002+.035*v-.044*u;
      return [x,y,front(chest,x,y)+.006*cut(v*17)];
    },u=>u<.34?linen:band);
  }
  tag(1);
  lathe([[.909,.175,.127,0,0,0,shade(leather,-.21)],[.921,.181,.129],[.971,.187,.132],
    [.982,.184,.131]],leather,28);
  tag(1,guard||merchant?5:fabric);
  egg(.014,.947,.13,.042,.027,.012,guard||merchant?gold:band,12,5);
  for(const s of [-1,1]) {
    tag(13,fabric);
    surface(3,10,(u,v)=>{
      const y=.923-.227*v, x=.017+s*(.011+.048*v)+(u-.5)*.034;
      return [x,y,front(lower,x,y)+.024+.012*sin(v*4)+.003*sin(u*PI)];
    },band,false,true);
    const grasp=s>0&&(guard||farmer), bundle=s<0&&(weaver||scholar||merchant||healer||sailor||monk);
    const x=s*(grasp? .351:.294),y=grasp? .993:.826,z=grasp? .183:bundle? .079:.04;
    const sleeve=[[y+.005,.031,.039,x,z,0,shade(linen,-.56)],[y,.057,.067,x,z,0,linen],
      [y+.011,.058,.068,x,z,.001,shade(linen,-.12)],[y+.017,.059,.068,x,z,.001,linen],[y+.026,.06,.068,x,z,.001,band],
      [y+.034,.081,.084,x,z,.003,shade(band,.14)],[y+.042,.081,.085,x,z,.003,band],
      [y+.063,.081,.085,x,z,.003],[y+.082,.079,.086,x,z,.003],
      [grasp?1.108:1.008,.087,.091,s*.291,grasp? .105:.013,.005],
      [grasp?1.123:1.056,.086,.093,s*.287,grasp? .051:.009,.006],
      [grasp?1.152:1.092,.084,.096,s*.259,.001,.007],
      [1.217,.085,.094,s*.215,-.003,.005],[1.251,.084,.094,s*.205,0,.003],
      [1.287,.077,.087,s*.193,0,.002],[1.309,.067,.073,s*.184,0,.001],
      [1.321,.055,.063,s*.172,0],[1.332,.036,.044,s*.16,0],[1.334,.015,.016,s*.143,0]];
    tag(s<0?3:4,fabric);
    lathe(sleeve,cloth,mid?16:20,5,s);
    if(!mid){
      // Overlapping, slightly sloping creases where the cuff is gathered.
      for(let k=0;k<2;k++)surface(18,2,(u,v)=>{
        const a=turn*u,h=.043+k*.023+.006*cos(a*2+k)+.008*v;
        const r=.081+.003*sin(v*PI)+.002*sin(a*5);
        return [x+r*sin(a),y+h,z+(r+.004)*cos(a)];
      },v=>v<.5?shade(k?cloth:band,-.135):shade(k?cloth:band,.063),true);
    }
    tag(s<0?5:6,1);
    lathe([[y-.018,.029,.036,x,z],[y+.009,.029,.037,x,z],[y+.032,.031,.039,x,z]],skin,9);
    // Palms face the thighs; the thumb opposes the curled fingertips.
    if(mid){
      egg(x,y-.039,z,.036,.073,.041,skin,10,5,-s*.068);
      egg(x-s*.023,y-.039,z+.033,.018,.034,.017,warm,8,4);
    }else if(grasp){
      egg(x-.008,y-.036,z,.035,.055,.04,skin,10,6,-.08);
      for(let k=0;k<4;k++){
        const h=y-.029-k*.016;
        const a=[x+.013,h,z+.007],b=[x-.008,h-.004,z+.033],c=[x-.034,h-.003,z+.024];
        tube(a,b,.011,.009,skin,6);tube(b,c,.009,.007,warm,6);
        egg(...c,.007,.007,.008,warm,6,3);
      }
      tube([x-.037,y-.015,z],[x-.039,y-.043,z+.031],.014,.009,skin,7);
    }else{
      egg(x,y-.005,z,.028,.058,.043,skin,10,6);
      for(let k=0;k<4;k++) {
        const baseZ=z+.027-.018*k;
        const length=[.071,.076,.068,.055][k]*(bundle? .68:1);
        const knuckle=[x+s*.01,y-.037,baseZ],joint=[x+s*.004,y-.038-length*.55,baseZ+.004-k*.001],
          tip=[x-s*(bundle? .036:.012),y-.037-length,baseZ+.005-k*.003];
        tube(knuckle,joint,.0103,.0088,skin,6);
        tube(joint,tip,.009,.0064,warm,6);
        egg(...tip,.0066,.007,.0067,warm,6,3);
      }
      tube([x,y-.006,z+.029],[x-s*.023,y-.035,z+.051],.016,.013,skin);
      tube([x-s*.023,y-.035,z+.051],[x-s*.036,y-.053,z+.039],.013,.009,warm);
    }
    if(grasp) {
      tag(14);
      const a=x-.018;
      lathe([[.009,.018,.018,a,z-.037],[1.54,.018,.018,a,z+.025],
        [1.584,.017,.017,a,z+.027]],'#74502f',9);
      g.material=5;
      if(guard){
        lathe([[1.485,.042,.043,a,z+.02,0,'#9b3222'],[1.563,.021,.024,a,z+.025,0,gold],
          [1.59,.023,.023,a,z+.026],[1.639,.036,.018,a,z+.027],[1.734,.002,.002,a,z+.03]],'#a7b3ac',10,5);
      }else{
        tube([a-.082,1.562,z+.032],[a+.082,1.562,z+.032],.017,.017,'#424641');
        quad([a-.08,1.558,z+.03],[a+.08,1.558,z+.03],[a+.101,1.486,z+.17],[a-.101,1.486,z+.17],'#555850');
      }
    }
    if(bundle){
      // A second grip holds the object upright as the wrist flexes. Nothing
      // is attached to the torso or baked into the animation frames.
      tag(14,weaver||scholar?6:0);
      const a=x+.022,b=y-.046;
      if(weaver||scholar){
        // Rolled silk with a loose selvedge, or a narrow tied scroll.
        const d=scholar?.17:.195,r=scholar?.029:.046;
        const silk=weaver?blend(cloth,'#4f9c9b',.65):linen;
        const selvedge=weaver?blend(band,'#f4d080',.51):'#9d4241';
        const shaft=(start,end,radius,c)=>tube([a,b,z+start],[a,b,z+end],radius,radius,c,mid?10:18);
        shaft(-d,d,r,silk);
        shaft(-d-.016,d+.016,.014,'#724327');
        for(const t of [-1,1]){
          const tip=z+t*d;
          egg(a,b,tip,r+.001,r+.001,.004,linen,14,6);
          shaft(t*(d-.029),t*(d-.024),r+.0008,selvedge);
          shaft(t*(d-.016),t*(d-.008),r+.001,selvedge);
          const cord=weaver?'#975248':selvedge;
          shaft(t*(d*.52-.008),t*(d*.52+.008),r+.002,cord);
          if(!mid){
            // Spiral end-grain gives the roll a readable cross-section.
            surface(42,1,(u,v)=>{
              const theta=u*turn*3,k=mix(.016,r-.004,u)+v*.0021;
              return [a+k*cos(theta),b+k*sin(theta),tip+t*.0043];
            },silk,false,t>0);
            egg(a,b,tip+t*.015,.014,.014,.007,leather,9,4);
          }
        }
        if(weaver){
          surface(mid?7:14,mid?6:11,(u,v)=>{
            const w=u*2-1;
            return [a-r*.61-.029*sin(v*2.08)-.01*cos(u*turn*2.7)*v,
              b-.028-v*(.13+.014*cos(3*PI*u)),z+w*(d-.003)+.004*sin(v*3.4)];
          },(u,v)=>u<.054||u>.946||v>.887&&v<.971?selvedge:
            shade(silk,.104*sin(turn*2.7*u)-.14*(1-v)));
          if(!mid)for(let i=0;i<8;i++){
            const zz=z+(i-3.5)*.042;
            const edge=[a-.062,b-.119,zz];
            const gem=(dy,dz)=>[edge[0]-.005,edge[1]+dy,edge[2]+dz];
            quad(gem(.011,0),gem(0,.012),gem(-.011,0),gem(0,-.012),selvedge);
          }
        }
      }else if(merchant){
        // Bound account tablets. Slats and two cords stay legible in motion.
        for(let k=-3;k<=3;k++){
          const p=a+k*.019,top=b-.019-.0014*k*k;
          const left=[p-.0087,top,z-.107],right=[p+.0087,top,z-.107];
          quad(left,right,[p+.0087,top,z+.107],[p-.0087,top,z+.107],k%2?'#b88247':'#d69c5c');
          quad(left,[p-.0087,top-.008,z-.107],[p+.0087,top-.008,z-.107],right,'#775333');
          if(!mid)for(let j=-2;j<3;j++)tube([p,top+.001,z+j*.026],[p,top+.002,z+j*.026+.012],.0016,.0016,dark,4);
        }
        for(const side of [-1,1])tube([a-.068,b-.023,z+side*.083],[a+.068,b-.023,z+side*.083],.0032,.0032,leather);
      }else if(healer){
        lathe([[b-.147,.032,.027,a,z],[b-.138,.058,.052,a,z],[b-.097,.074,.058,a,z,.004],
          [b-.057,.067,.056,a,z,.008],[b-.022,.024,.021,a,z,.004,leather],[b-.009,.024,.021,a,z,.004],
          [b,.031,.029,a,z,.005]],'#91824f',16,6);
        for(const side of [-1,1]){
          tube([a,b-.014,z+.017],[a+side*.047,b-.052,z+.061],.0026,.0028,band);
          tube([a+side*.047,b-.052,z+.061],[a+side*.049,b-.081,z+.066],.003,.0065,band);
        }
      }else if(sailor||monk){
        // A coil of hemp line for a boatman, a single knotted mala for a monk.
        const r=monk?.045:.078,len=monk?.075:.108,n=mid?14:24;
        for(let k=0;k<(monk?1:mid?3:5);k++){
          const p=t=>[a+(r+.002*k)*sin(t),b-len+len*cos(t),z+k*.013+.003*sin(t*2)];
          for(let j=0;j<n;j++){
            const u=turn*j/n;
            const color=monk?'#78462b':k%2?'#b19a6d':'#927348';
            tube(p(u),p(turn*(j+1)/n),monk?.003:.007,monk?.003:.007,color,5);
            if(monk)egg(...p(u),.008,.009,.008,j%6?color:gold,5,3);
          }
        }
        if(monk)tube([a,b-2*len,z],[a+.004,b-2*len-.039,z],.004,.01,'#943833');
        else for(const k of [-1,1])tube([a+k*.077,b-.107,z-.012],[a+k*.077,b-.107,z+.068],.012,.012,'#6b513f');
      }
    }
  }
  tag(1,fabric);
  if(anime&&guard){
    illustratedGuardCuirass(g,mid?0:1,paint,egg,quad,shade);
  }else if(guard) {
    tag(1,5);
    for(let i=0;i<4;i++){
      const y=.989+i*.069,w=.203+i*.008;
      lathe([[y,w,.151,0,0,0,'#b08a55'],[y+.009,w,.15],[y+.068,w-.011,.143]],'#384349',20);
      for(let k=-1;k<=1;k++){
        const t=k*.62;
        egg(w*sin(t),y+.023,.151*cos(t),.005,.005,.005,gold,5,3);
      }
    }
    for(const s of [-1,1])egg(s*.233,1.256,0,.11,.049,.115,'#806345',12,5,-s*.28);
  } else if(monk||healer||merchant){
    crossing(.129,-.166,1.317,.984,.032,.021,monk?'#b67533':leather);
    if(monk){
      let last;
      for(let i=-11;i<=11;i++) {
        const t=i*.134,x=.13*sin(t),h=1.352-.26*cos(t),z=front(chest,x,h)+.021;
        const bead=[x,h,z];
        if(last)tube(last,bead,.0027,.0027,'#2c2017',5);
        egg(...bead,.013,.014,.013,'#67432d',6,4);
        last=bead;
      }
    }
    else{
      tag(13);
      lathe([[.756,.052,.032,-.177,.114],[.783,.09,.045,-.177,.114],
        [.853,.094,.052,-.177,.114,0,'#ad7041'],[.911,.087,.048,-.177,.114],
        [.934,.016,.013,-.177,.114]],'#7c4934',12);
      g.material=5;
      egg(-.177,.857,.165,.013,.015,.005,gold,7,4);
    }
  }
  // Face profile is measured upward from the chin. Spend more rings on the
  // nose, lips and eyes and more meridians on the front of the skull.
  tag(2,1);
  const {lipSlope,gaze,cheek,smile,smirk,sideBias,browArch,browWidth,lidFold,eyeBias,
    alar,deviation,ridge,nostril,noseTip,tipRadius,faceFlat,hollow,cheekX,chinZ,forehead,
    eyeDepth,lipVolume,malar,broad,angular,fat,glabella,noseBridge,nasalDip,chinDepth,
    foldSet,browTail,part,arch,mouthHeight}=fit;
  const mouthW=details.mouthW*(1-.112*speak+.086*smile);
  const sq=x=>x*x;
  const profile=[
    [0,.015,.020,.055],[.002,.0235,.032,.049],[.006,.033,.044,.039],[.010,.04,.053,.031],
    [.017,.0485,.063,.021],[.026,.0566,.0725,.011],[.035,.0625,.08,.0038],
    [.043,.066,.084,.0003],[.052,.069,.088,-.0047],[.061,.071,.0915,-.0083],
    [.072,.0736,.0945,-.0115],[.084,.0759,.097,-.0125],[.095,.0778,.099,-.013],
    [.108,.0776,.1005,-.0138],[.121,.0768,.101,-.0138],[.133,.0765,.1025,-.0134],
    [.143,.077,.104,-.0135],[.155,.078,.106,-.014],
    [.171,.0785,.1047,-.0142],[.188,.076,.099,-.015],[.204,.0705,.09,-.0165],
    [.218,.0607,.076,-.018],[.229,.0475,.059,-.0185],
    [.236,.032,.037,-.019],[.24,.015,.018,-.019],[.241,.001,.001,-.019]
  ];
  // Nonuniform cubic interpolation, with derivatives in metres. This avoids
  // a visible ring where the forehead crosses a more densely sampled eyelid.
  const rowCache=new Map();
  function cranium(h) {
    // Reuse cross sections at 10 micron intervals, within this mesh only.
    const key=Math.round(h*100000);
    let row=rowCache.get(key);
    if(row)return row;
    h=key/100000;
    let i=0;
    while(i<profile.length-2&&profile[i+1][0]<h)i++;
    const a=profile[i],b=profile[i+1],c=profile[max(0,i-1)],d=profile[min(i+2,profile.length-1)];
    const span=b[0]-a[0],t=cut((h-a[0])/span),tt=t*t;
    const interp=k=>mix(a[k],b[k],tt*(3-2*t))+span*t*(1-t)*(
      (1-t)*(b[k]-c[k])/(b[0]-c[0])-t*(d[k]-a[k])/(d[0]-a[0]));
    // The angle of the mandible, menton and zygomatic arch vary independently.
    const mandible=(jawRatio-1)*.84*bell(h-.037,.034);
    const acrossChin=(chinWidth-1)*.79*bell(h-.006,.015);
    const jowl=(anime?.009:.018)*maturity*bell(h-.036,.019);
    const zygoma=(angular? .015:broad? .003:-.007)*bell(h-.092,.021);
    let width=interp(1)*wide*(1+mandible+acrossChin+jowl+zygoma),depth=interp(2);
    if(anime){
      const slim=(child?.003:female?.011:.004)*(1-.47*maturity);
      width*=1-slim*bell(h-.057,.027)+.011*fat*bell(h-.076,.031);
      depth-=.00103*bell(h-.046,.042);
      if(soft)width=illustratedJaw(width,h,maturity);
    }
    if(monk){
      // Bring the crown to a tangent ellipsoid with no angular rim.
      const dome=sqrt(max(.00011,1-sq((h-.139)/.102))),t=smooth(.117,.18,h);
      width=mix(width,.078*wide*dome,t);
      depth=mix(depth,.1058*dome,t);
    }
    row=[width,depth,interp(3)+chinZ*bell(h-.012,.028)+forehead*bell(h-.166,.047)];
    rowCache.set(key,row);
    return row;
  }
  const jawDrop=h=>speak*.0109*(1-smooth(.002,.055,h));
  const peakShift=h=>deviation*bell(h-noseTip,.028);
  const level=(x)=>eyeY+eyeBias*cut(x/eyeX,-1,1);
  const hairline=(a)=>{
    const f=cos(a),s=sin(a);
    const recession=(female? .0037:.0096)*maturity*bell(abs(s)-.68,.29)*max(0,f);
    const baby=.00089*sin(13*a+part*181)+.00048*sin(26*a+.74);
    const base=.056+.123*pow(cut((f+.136)/1.136),1.17)+recession+
      arch*bell(s,.65)+.0024*sq(sin(a*4.7))-.0031*bell(s-part*7,.175)*max(0,f)+
      .0038*sideBias*sin(2*a)+baby*smooth(-.013,.61,f);
    // A cut-out around the pinna keeps swept-back hair behind the ear.
    if(anime)return base+(.13-base)*bell(f-.012,.265)-.028*smooth(-.062,-.685,f);
    return base+(.13-base)*bell(f-.012,.225);
  };
  // Shape the same orbital rim, tear trough, bridge and cheeks at a coarser
  // frequency than in dialogue. Leave pore-scale detail in the skin chart.
  function sculpt(x,h){
    if(h>.188)return 0;
    const ax=abs(x),dx=ax-eyeX,dy=h-level(x);
    const central=x-peakShift(h),an=abs(central),wing=an-alar;
    if(anime){
      const side=cut(x/.006,-1,1),r=wing-.00065*wingSkew*side;
      const stern=(guard?.85:female?.19:.52)+.19*maturity;
      const orbit=-eyeDepth*.555*bell(dx,.0229)*bell(dy-.0003,.0157)
        +(.00187+.00146*stern)*bell(dx+.003,.0244)*bell(dy-.022,.0139)
        +.00153*bell(x,.0162)*bell(h-.13,.0184)
        +(.00027+.00045*maturity)*bell(dx-.0006,.018)*bell(dy+.0106,.00521)
        -.0007*bell(ax-.063,.013)*bell(h-.127,.023);
      const ridgeWidth=(child?.0098:female?.0093:.0109)+.00071*faceFlow;
      const tipH=noseTip+.00017*tipSkew*side;
      const bridge=nose*((soft?.382:female?.424:.469)*bell(central,ridgeWidth)*bell(h-tipH-(soft?.0146:.0181),soft?.0264:.0344)
        +.571*bell(central,.00971+tipSkew*.00037)*bell(h-tipH,.00971)
        +.217*bell(r,.00573)*bell(h-nostril-.0044,.00604))
        +.00237*bell(central,.00457)*bell(h-nostril-.00071,.00588)
        -.00042*bell(r-.00443,.00361)*bell(h-nostril-.0037,.00547)
        -.00053*bell(r+.00331,.00343)*bell(h-nostril-.0013,.00234);
      const cheekLift=bell(ax-cheekX+.0018,.028)*bell(h-.0896-malar+.133*(ax-.044),.024);
      const apple=(cheek*.559+.00041*(child?1:.38))*cheekLift
        +(.00031+.0023*fat)*bell(ax-.034,.024)*bell(h-.068,.026)
        +.00059*bell(ax-.053,.022)*bell(h-.089,.0213)
        +.00106*smile*bell(ax-.035,.022)*bell(h-.078,.018)
        -.00107*maturity*(1-fat)*bell(ax-.05,.0235)*bell(h-.055,.029);
      const lips=(soft?.00313:.00354)*bell(x,.027)*bell(h-mouthHeight-.003,.021)
        -.00029*bell(x,.0035)*bell(h-mouthHeight-.012,.007)
        -.00068*bell(ax-mouthW,.0042)*bell(h-mouthHeight-.0034*smile,.006)
        -.00086*bell(x,.0163)*bell(h-mouthHeight+.0102,.0051)
        +(.00157+.00072*stern)*bell(x,.0225)*bell(h-.0158,.012);
      return orbit+bridge+apple+lips+.00056*sideBias*(x/.052)*bell(h-.073,.054);
    }
    const orbital=(female?.00255:.00398)*bell(dx+.002,.023)*bell(dy-.019,.011)
      +glabella*bell(ax,.014)*bell(h-.13,.015)-eyeDepth*bell(dx,.0202)*bell(dy-.0003,.0143)
      +.00132*bell(dx+.014,.007)*bell(dy-.002,.008)
      +(.00068+.00072*maturity)*bell(dx,.016)*bell(dy+.008,.00415)
      -.00169*bell(ax-.064,.012)*bell(h-.124,.023);
    const bridge=an>.046?0:nose*(noseBridge*bell(central,ridge)*bell(h-noseTip-.02,.034)
      +.67*bell(central,tipRadius)*bell(h-noseTip,.01032)
      +.464*bell(wing,.00613)*bell(h-nostril-.00461,.00604))
      +.0055*bell(central,.00463)*bell(h-nostril+.00015,.00696)
      -(nasalDip+.0005)*bell(wing-.00573,.00257)*bell(h-nostril-.00521,.0061)
      -.00136*bell(wing+.00375,.00333)*bell(h-nostril-.00147,.00297)
      -.00127*bell(central,.0089)*bell(h-.113,.0086);
    const cheekPad=bell(ax-cheekX,.0235)*bell(h-.0904-malar,.021);
    const foldX=.0188+foldSet+.41*(.07-h)+.0051*smile;
    const cheeks=cheek*cheekPad+(.00097+.0042*fat)*bell(ax-.035,.028)*bell(h-.066,.024)
      +.00157*bell(ax-.056,.016)*bell(h-.091,.016)
      -(.00067+.00234*maturity)*(1-fat)*bell(ax-.049,.019)*bell(h-.054,.023)
      -(.00018+.00097*maturity)*bell(ax-foldX,.00328)*bell(h-.056,.016);
    const muzzle=h>.113?0:.0063*bell(x,.029)*bell(h-mouthHeight-.004,.0186)
      -.00057*bell(x,.00345)*bell(h-mouthHeight-.011,.0067)
      -.00138*bell(ax-mouthW,.0044)*bell(h-mouthHeight-.0003-.0042*smile,.0057)
      -hollow*bell(x,.0164)*bell(h-mouthHeight+.0114,.004)
      +chinDepth*bell(x,.022)*bell(h-.016,.011)+.00118*bell(ax-.032,.018)*bell(h-.024,.015)
      -.00109*bell(ax-.043,.017)*bell(h-.039,.013);
    return orbital+bridge+cheeks+muzzle+.00101*sideBias*x/.05*bell(h-.07,.053);
  }
  const faceZ=(x,h)=>{
    const [w,d,z]=cranium(h),c=sqrt(max(.000001,1-sq(x/w)));
    return z+d*pow(c,faceFlat)+sculpt(x,h)*c;
  };
  const skull=(a,h)=>{
    const [w,d,z]=cranium(h),c=cos(a),x=w*sin(a);
    const tuck=pow(1-cut((c+.28)/1.03),1.17)*bell(h-.022,.041);
    return [x,chin+h-jawDrop(h)+.0069*tuck,c>=0?z+d*pow(c,faceFlat)+sculpt(x,h)*c-jawDrop(h)*.16:z+d*c];
  };
  const backSkin=shade(skin,-.063),blush=blend(skin,'#cc6a58',child||age<26?.31:.25);
  function pigment(a,h,x){
    if(cos(a)<0)return backSkin;
    const ax=abs(x),front=max(0,cos(a)),dx=ax-eyeX,dy=h-level(x);
    const socket=.148*bell(dx,.023)*bell(dy-.003,.011)+(.02+.042*maturity)*bell(dx,.019)*bell(dy+.01,.0055);
    const noseRoot=.113*bell(ax-alar-.002,.0043)*bell(h-nostril-.003,.0075)+.112*bell(ax,.018)*bell(h-nostril+.001,.004);
    const light=.048*bell(ax-cheekX+.002,.019)*bell(h-.097,.012)+.039*bell(x,.044)*bell(h-.162,.021)+
      .07*bell(x-deviation,.006)*bell(h-noseTip-.005,.025);
    const flush=.62*bell(ax-cheekX,.025)*bell(h-.084,.021)+.46*bell(ax,.018)*bell(h-noseTip,.014)
      +.43*bell(ax,.031)*bell(h-.044,.008)+.12*bell(dx,.014)*bell(dy,.014);
    const tint=blend(skin,blush,cut(flush));
    const jaw=.153*bell(h-.001,.011)+.089*bell(h-.014-.007*(1-front),.013)*(1-front);
    const weather=(farmer||sailor||guard?.11:.02)*bell(h-.097,.039);
    const shadeLip=.089*bell(ax,.016)*bell(h-.034,.004)+.064*bell(ax-mouthW,.004)*bell(h-.044,.005);
    const fringe=monk?.061*smooth(.135,.217,h):.145*bell(h-hairline(a),.01);
    if(anime){
      const rose=bell(ax-cheekX,.025)*bell(h-.086,.017);
      const cheekTint=blend(tint,'#d97267',rose*(female||child?.108:.054));
      return shade(cheekTint,front*(light*.8-socket*.54-noseRoot*.5-shadeLip*.57)-
        .69*jaw-.91*fringe-.044*(1-front)-.49*weather);
    }
    return shade(tint,front*(light-socket-noseRoot-shadeLip)-jaw-fringe-.055*(1-front)-weather
      -(.027+.028*maturity)*bell(ax-.049,.021)*bell(h-.051,.022));
  }
  const rows=mid?[0,.007,.019,.035,.044,.056,.064,.071,.078,.088,.099,.11,.12,.132,.145,.166,.19,.213,.23,.241]:
    [0,.003,.008,.015,.022,.029,.035,.041,.046,.05,.055,.06,.064,.068,.072,.076,.081,.086,.092,.099,.105,.11,.115,.12,.125,.131,.138,.146,.154,.166,.178,.193,.207,.22,.231,.237,.24,.241];
  const angles=u=>{const m=(u-.5)*2;return m*(.87+(PI-.87)*m*m)};
  const faceSegments=anime?(mid?48:56):mid?44:56;
  paint(faceSegments,rows.length-1,(u,v,j)=>{
    const a=angles(u),h=rows[j],q=skull(a,h);
    return cos(a)>=0?[...q,pigment(a,h,q[0]),.5+q[0]/.19,(h+.015)/.277]:[...q,backSkin];
  },true);
  paint(faceSegments,1,(u,v)=>{
    const q=skull(angles(u),0),r=.015+.985*v;
    return [q[0]*r,q[1]-.00112*(1-r*r),mix(.054-.00174*speak,q[2],r),shade(skin,-.11-.074*(1-r))];
  },true);
  for(const s of [-1,1]){
    paint(10,mid?2:3,(u,v)=>{
      const a=turn*u,c=cos(a),sn=sin(a),r=.05+.95*v;
      const dx=(anime?.00363:.0051)*(female?.956:1.028)*(c+.167*sn-.126*c*sn)*r;
      const h=nostril+.00014+s*sideBias*.00033+r*(.00191*sn-.00086*c+.00037*sn*c-.00034*c*c);
      const x=peakShift(h)+s*(alar*.796+dx);
      const border=blend(anime?'#925449':'#542925',skin,smooth(.13,1,v)*.82+.07);
      return [x,chin+h,faceZ(x,h)+.00046+.00034*sin(v*PI),border];
    },true,s>0);
    // The pinna is one thick asymmetric shell. Its bowl and branching
    // antihelix are folds of the same continuous surface.
    const ear=s*.07491*wide, earH=.0948+.00178*sideBias*s+.00089*maturity;
    const earScale=(child? .928:1)+.074*maturity+.014*sideBias;
    const eTilt=.197+.117*sideBias*s;
    const point=(x,h,z)=>[ear+s*(x*.493+z*.855+.00148),chin+earH+h*earScale,
      .0015+z*.515-(x+eTilt*h)*.878];
    const earTone=blend(skin,'#b85b4c',.235);
    const pinna=(a,r)=>{
      const ct=cos(a),st=sin(a);
      const x=.0166*r*ct*(1+.163*st)+.00143*st*r;
      const h=.0301*r*st;
      const front=bell(x+.0076,.0047),tip=bell(h+.0217,.0081);
      const rim=bell(r-.84,.124)*(.68+.32*smooth(-.016,-.006,x))*(1-.7*tip);
      const ridge=bell(r-.592,.115)*smooth(-.009,.003,x)*smooth(-.025,-.009,h);
      const bowl=bell(x+.001,.0084)*bell(h+.0018,.0114);
      const fork=bell(h-.008-.39*x,.0023)*bell(x-.0021,.0054);
      const root=bell(h-.0027+.49*x,.0024)*bell(x+.0069,.0054);
      const canal=bell(x+.00386,.0036)*bell(h+.0028,.00431);
      const lobe=bell(x+.0026,.0105)*tip;
      const notch=bell(x+.0053,.0028)*bell(h+.0093,.0028);
      const tragus=front*bell(h+.0043,.0053);
      const z=.0074+.00531*rim+.0036*ridge+.00191*fork+.00257*root-.00267*bowl
        -.0023*canal+.00315*lobe-.0023*notch+.00492*tragus-.0026*smooth(.888,1,r);
      const tone=shade(earTone,-.178*bowl-.241*canal+.069*rim+.028*ridge-.091*notch+.043*lobe);
      return [x,h,z,tone];
    };
    paint(15,mid?3:7,(u,v)=>{
      const [x,h,z,tint]=pinna(turn*u,.015+.985*v);
      return [...point(x,h,z),tint];
    },true,s>0);
    paint(15,mid?1:3,(u,v)=>{
      const [x,h,z]=pinna(turn*u,1),r=1-.98*v*v;
      return [...point(x*r,h*r,z-.0108*sin(v*PI*.61)),shade(earTone,-.082*v)];
    },true,s>0);
    // A short continuous bridge runs below the concha into the side of
    // the head. Its lower end follows narrower faces, even at the lobe.
    paint(8,mid?1:2,(u,v)=>{
      const a=turn*u,h=mix(-.026,.024,v),r=.0024+.0042*sin(PI*v)**.69;
      const root=cranium(earH+h)[0];
      return [s*(mix(root,.074*wide,.42)+r*cos(a)-.005),
        chin+earH+h,-.0001-h*.171+r*.995*sin(a),
        blend(earTone,skin,.54+.42*cos(a))];
    },true,s>0);
    if(anime&&female&&!child&&(weaver||healer||merchant||scholar)){
      g.material=5;
      const jade=grooming?.jade||(era==='myth'?'#8ad4cc':era==='qin'?'#759e91':'#68a695');
      const base=point(-.0012,-.0219,.0091);
      const coord=(x,y,z)=>[base[0]+s*x,base[1]+y,base[2]+z];
      egg(...base,.0036,.0036,.00291,gold,6,3);
      for(const sign of [-1,1]){
        const a=coord(0,-.003,0),b=coord(sign*.0047,-.011,.00076),c=coord(0,-.018,.00151);
        tube(a,b,.00088,.00069,gold,5);tube(b,c,.00079,.00074,gold,5);
      }
      if(!mid)egg(...coord(0,-.0101,.00137),.00241,.00286,.00217,'#efe3be',6,3);
      tube(coord(0,-.018,.00151),coord(0,-.021,.0016),.00079,.00074,gold,5);
      paint(7,mid?3:5,(u,v)=>{
        const a=turn*u,r=.00428*(.059+.941*sin(PI*v)**.679)*(.69+.532*v);
        return [...coord(r*sin(a),-.021-.0153*v,.0016+r*cos(a)),
          shade(jade,.17*cos(v*2.68)+.092*bell(v-.215,.11)*sq(cos(a*2)))];
      },true,s>0);
      g.material=1;
    }else if(female&&!child&&(weaver||merchant||healer)){
      g.material=5;
      egg(...point(-.001,-.023,.009),.0027,.0027,.0027,gold,6,3);
      tube(point(-.001,-.023,.009),point(-.001,-.045,.009),.00084,.00076,gold);
      egg(...point(-.001,-.045,.009),.0039,.006,.0039,'#d6b977',7,4);
      g.material=1;
    }
  }
  // Sclera and iris are clipped to a single asymmetric eyelid contour.
  // The iris chart uses exactly the same origin and scale as the portrait.
  // At street distance the material supplies the catchlight; an extra
  // white sphere would alias into a flashing pixel as the eye moves.
  const closure=blink>.975?1:blink;
  const irisRadius=anime?(child?.0097:female?.009:.0079)*(1-.064*maturity):.006;
  const eyeSegments=anime?22:16;
  const lacquer=monk?'#33272c':blend(details.hair,'#291723',female?.501:.329);
  const ink=blend(lacquer,'#776864',.457*smooth(.523,.96,maturity));
  const lashLength=child?.00125:female?.0027:.0018;
  const brow=blend(child?shade(hair,.053):monk?'#3a2d28':hair,'#a09789',smooth(.31,.92,maturity)*.36);
  const crease=blend(skin,'#99473e',.254);
  for(const side of [-1,1]){
    const y0=eyeY+side*eyeBias;
    const height=soft?eyeH*(1.146+side*(.011*sideBias+.009*palpebral)-.141*smile)+.00011:
      anime?eyeH*(((female?1.133:1.103)+.031*side*sideBias+.027*side*palpebral)*
      (child?.992:female?.964:.975)-.141*smile):
      eyeH*((female?1.157:1.116)+.041*side*sideBias-.141*smile);
    const targetX=side*(eyeX-eyeX*.0116/.86)+gaze;
    const targetY=anime?y0+.00123-.000091*side*sideBias:y0+.00027-.000132*side*sideBias;
    function eye(q){
      const x=side*(eyeX+eyeW*q),t=max(.00004,1-q*q),arc=t**.727;
      if(anime){
        const cant=.00031+.637*tilt+.00015*side*sideBias+(child?.00016:female?.00082:guard?.00117:.00058)+.00065*eyeCut;
        if(soft)return illustratedLid(x,q,y0,cant,height,smile,closure);
        const y=y0+cant*q-.00036*t+.00062*smile*(q+.72);
        const a=t**.771,tip=bell(q+.816,.224);
        const top=y+(height*(1.025-.164*q-.052*q*q)-.00121*tip)*t**(child?.669:.763)+.00047*bell(q+.133,.39)*a;
        const bot=y-height*(.75+.126*q-.036*q*q)*t**(child?.719:.855)-.00034*bell(q-.261,.398)*a+.00075*smile*a;
        const seam=y-.00218*a*(1+.106*q);
        return {x,top,bot,arc:a,hi:mix(top,seam,closure),lo:mix(bot,seam,closure)};
      }
      const y=y0+(.00038+.689*tilt+.000147*side*sideBias)*q-.00021*t+.00048*smile*(q+.72);
      const top=y+(height*(1.022-.181*q-.041*q*q)-.00151*bell(q+.865,.185))*t**.776;
      const bot=y-height*t**.682*(.753+.233*q-.041*q*q)+.00042*smile*arc;
      const seam=y-.00184*arc*(1+.166*q);
      return {x,top,bot,arc,hi:mix(top,seam,closure),lo:mix(bot,seam,closure)};
    }
    const lensOffset=(x,h)=>{
      const q=(side*x-eyeX)/eyeW;
      if(soft)return .00068+.00313*(1-q*q)-.00086*sq((h-y0)/.0087)
        +.00049*bell(x-targetX,.0094)*bell(h-targetY,.0091);
      if(anime)return .00072+.00367*(1-q*q)-.00092*sq((h-y0)/.00845)
        +.00061*bell(x-targetX,.0092)*bell(h-targetY,.0089);
      return .00047+.00308*(1-q*q)-.00074*sq((h-y0)/.0052)
        +.00104*bell(x-targetX,.0056)*bell(h-targetY,.0058);
    };
    const lens=(x,h)=>faceZ(x,h)+lensOffset(x,h);
    if(closure<1){
      g.material=3;
      paint(eyeSegments,mid?2:4,(u,v)=>{
        const t=(u*2-1)*.996,{x,lo,hi,arc}=eye(t),inset=min(.00024*arc,.136*(hi-lo));
        const h=mix(lo+inset*.53,hi-inset,v);
        const sclera=anime?blend('#f4e8dc','#c2998f',.34*abs(t)**1.73):
          blend('#b9afa2','#9c665b',.59*smooth(.32,1,-t)+.55*smooth(.43,1,t));
        const shadeLid=.154*smooth(.44,.91,v)+.21*smooth(.866,1,v)+.137*sq(1-v)+.131*abs(t);
        return [x,chin+h,lens(x,h)-.00023*smooth(.795,1,v)-.00011*sq(1-v),
          shade(sclera,-shadeLid*(anime?.82:1)-.074*closure)];
      },false,side<0);
      for(const pupil of [false,true]){
        const radius=anime?irisRadius*(pupil?(child?.482:.454):1):pupil?(child?.00318:.00286)-.00024*maturity:.006;
        paint(anime?(pupil?12:18):pupil?8:14,mid?2:pupil?3:5,(u,v)=>{
          const t=(u*2-1)*.997,x=targetX+radius*t,curve=radius*sqrt(1-t*t);
          const {lo,hi,arc}=eye((side*x-eyeX)/eyeW),inset=min(.00023*arc,.136*(hi-lo));
          const low=cut(targetY-curve,lo+inset*.53,hi-inset-.000011);
          const high=cut(targetY+curve,low+.000009,hi-inset),h=mix(low,high,v);
          const r=hypot(t,(h-targetY)/radius);
          let col;
          if(anime){
            const angle=Math.atan2(h-targetY,x-targetX);
            const glimmer=bell(r-.72,.183)*max(0,-sin(angle));
            const stone=blend(irisHue,details.irisLight,(soft?.568:.476)*glimmer);
            const shadow=(soft?.344:.42)*smooth(-.24,.786,(h-targetY)/radius);
            col=pupil?blend('#201823','#3a2532',.19*glimmer):
              blend(shade(stone,.13*glimmer-shadow),'#241b28',max(.872*smooth(.778,.997,r),.811*smooth(.61,.39,r)));
          }else col=pupil?'#171719':blend(shade('#58372a',.112*(1-v)-.174*v),'#251d1b',smooth(.73,.988,r));
          return [x,chin+h,lens(x,h)+(pupil?.00044:.00024),col,
            .5+(x-targetX)/(irisRadius*2),.5+(h-targetY)/(irisRadius*2)];
        });
      }
    }
    // The mid-distance lid uses fewer rings. Its lash line follows the
    // same aperture and keeps an almond silhouette even in profile.
    for(const upper of [false,true]){
      g.material=1;
      const steps=mid?[0,.19,1]:[0,.096,.21,.43,.69,1];
      const lid=(q,v)=>{
        const {x,lo,hi,bot,top,arc}=eye(q),edge=upper?hi:lo;
        const span=(anime?(upper?.0119:.0116):upper?.0137:.0148)*(.3+.7*arc);
        const h=mix(edge,upper?top+span:bot-span,v);
        const fold=.419+.085*lidFold+.116*q+.038*sideBias*side+.161*closure;
        const canopy=(upper?.00084:.00043)*bell(v-.186,.142);
        const trough=(upper?.00053:.00019)*bell(v-fold,.106);
        const lift=mix(lensOffset(x,edge)+.00034,-.00018,smooth(.014,.974,v))+
          arc*(canopy-trough)*(anime?.48:1);
        const occlusion=(upper?.21:.089)*bell(v,.078)+(upper?.124:.045)*bell(v-fold,.124)*arc;
        const tint=pigment(Math.asin(cut(x/cranium(h)[0],-1,1)),h,x);
        const lidColor=blend(crease,tint,smooth(.03,.69,v));
        return [x,chin+h,faceZ(x,h)+lift,shade(lidColor,-occlusion*(anime?.57:1)),
          .5+x/.19,(h+.015)/.277];
      };
      paint(eyeSegments,steps.length-1,(u,v,j)=>lid((2*u-1)*.996,steps[j]),false,(side<0)!==!upper,
        (n,u,v)=>{
          const a=(u*2-1)*.996,t=smooth(.063,.776,v);
          const softness=anime?.42+.51*t:.38*t,vertical=anime?.52+.39*t:.51*t;
          return unit([mix(n[0],side*(.272+.196*a),softness),n[1]*(1-vertical),mix(n[2],.96,softness)]);
        });
      if(anime){
        // The ink strip is attached to the actual eyelid rim. The auxiliary
        // chart stores its local strip offset for the blink, not texture UV.
        g.material=7;
        const margin=(q,v)=>{
          const r=lid(q,0),arc=pow(max(.001,1-q*q),.47);
          const w=(upper?(soft?.00179:female?.00192:child?.00161:.00152):soft?.00036:.00054)*
            (.187+.813*arc)*(upper?1+.34*q:.69+.35*q);
          const delta=(upper?1:-1)*((v-.092)*w);
          const col=upper?blend(ink,hair,.1+.33*v*v):
            blend(crease,ink,.28+.41*smooth(.13,.94,q));
          return [r[0],r[1]+delta,r[2]+.000341+.000105*v,col,.5+.49*q,.5+delta/.018];
        };
        paint(eyeSegments,mid?1:2,(u,v)=>margin((u*2-1)*.996,v),false,(side<0)!==!upper);
        if(upper){
          // Outer wing, then a short fan of tapered lashes. These use the
          // same animated seam so the line never floats above a closed eye.
          const q=.896,root=margin(q,.23),tip=margin(.988,.45);
          paint(4,1,(u,v)=>{
            const x=mix(root[0],tip[0]+side*lashLength*1.34,u);
            const h=mix(root[1],tip[1]+lashLength*1.12,u)+.0013*(v-.22)*(1-.89*u);
            const z=faceZ(x,h-chin)+mix(root[2]-faceZ(root[0],root[1]-chin),.00061,u);
            return [x,h,z,ink,.974,.5+((v-.22)*.0013*(1-.89*u)+.00189*u)/.018];
          },false,side<0);
          const count=mid?2:female?6:child?4:3;
          for(let k=0;k<count;k++)paint(2,2,(u,v)=>{
            const st=.268+.641*(k+.55)/count;
            const q=st+.055*(u-.5)*(1-v*.92),p=margin(q,.648);
            const reach=(.47+.35*k/count+.31*cos(k*3.7)**2)*lashLength;
            const rise=v*reach*(1.24-.53*st);
            return [p[0]+side*reach*(.47+st)*v,p[1]+rise,p[2]+v*.0014,
              blend(ink,hair,.18*v),p[4],p[5]+rise/.018];
          },false,side<0);
        }
      }else if(upper||!mid){
        g.material=2;
        paint(16,1,(u,v)=>{
          const q=(2*u-1)*.996,r=lid(q,0);
          const taper=.083+.917*pow(max(0,sin(PI*u)),.673),direction=upper?1:-1;
          const width=(upper?(female?.00128:.00113):.00032)*taper;
          return [r[0],r[1]+direction*(-.00011*taper+v*width),r[2]+.000203+.000165*v,
            upper?blend('#352324',brow,.32*u):shade(crease,-.16)];
        },false,(side<0)!==!upper);
      }
    }
    const browShape=t=>{
      if(anime){
        const male=!female&&!child;
        const rise=(guard?.00312:male?.00204:female?.00058:.00061)+browFlow*.00081;
        const peak=(male?.00185:.00321)+.00077*browArch+[0,.00074,-.00045,.00026][(seed>>>3)%4];
        const x=side*(eyeX+(male?.02372:.02311)*wide*t+.00014);
        const h=y0+(child?.0203:female?.01871:.0171)+(soft?.00041:.00073)*side*sideBias+browLift+rise*t+
          peak*(1-sq(t-.188))+.00091*bell(t-.508,.294)-(.0057+.00071*browFlow)*max(0,t-.286)**1.77+.00119*smile*(t-.251);
        const w=(child?.00306:female?.00332:.00496)*(1+.149*browWidth)*
          (.086+.923*pow(max(.00001,1-t*t),.697))*(1-.396*t);
        return [x,h,w];
      }
      const x=side*(eyeX+t*.02208*wide-.00047);
      const h=y0+(guard?.01517:female?.01738:.01604)+(anime?.00229:0)+side*.00108*sideBias+
        (.00267+.00152*browArch)*(1-(t-.235)**2)+t*((guard?.00278:female?.00127:.00109)+browTail)
        -.0053*max(0,t-.18)**2+.0011*smile*(t-.23);
      const w=(child?.00483:female?.00558:.00686)*(1+.203*browWidth)*
        (.106+.887*pow(max(0,1-t*t),.499))*(1-.256*t);
      return [x,h,w];
    };
    g.material=1;
    if(!anime)paint(14,mid?2:4,(u,v)=>{
      const t=(u*2-1)*.994,[x,h,w]=browShape(t),y=h+(v-.49)*w*1.23+.00017*sin(42*u+.83*v);
      const raw=pigment(Math.asin(cut(x/cranium(y)[0],-1,1)),y,x);
      const thick=bell(v-.492,.394)*(1-.17*abs(t));
      const taper=smooth(-1.02,-.684,t)*(1-smooth(.684,1.025,t));
      const ink=blend(raw,brow,taper*thick*(female?.729:monk?.638:.802));
      return [x,chin+y,faceZ(x,y)+.00032+.0004*thick,ink,.5+x/.19,(y+.015)/.277];
    },false,side<0);
    g.material=anime?7:2;
    if(anime){
      // A continuous soft arched brow with tapered tails, not a box or
      // a pair of identical straight strips. The seed determines its arch.
      paint(17,2,(u,v)=>{
        const t=(2*u-1)*.993,[x,h,w]=browShape(t);
        const rise=h+(v-.51)*w+.00013*sin(u*12.08);
        const tint=blend(ink,skin,child?.271:female?.298:.147);
        const color=blend(tint,skin,.181*sq(2*v-1)+.222*smooth(.61,.989,-t)+.046*t*t);
        return [x,chin+rise,faceZ(x,rise)+.00099+.00028*sin(PI*v),color];
      },false,side<0);
    }
    const hairs=anime?(mid?0:5):mid?4:14;
    for(let i=0;i<hairs;i++){
      const a=-.938+1.8*(i+.3)/hairs;
      const [x,h,w]=browShape(a),[x1,h1,w1]=browShape(min(.992,a+.083+.084*(a+1)));
      const y=h-w*(.274+.087*sin(i*3.4)),y1=h1+w1*(.37-.17*a);
      tri([x,chin+y,faceZ(x,y)+.00082],[x1,chin+y1,faceZ(x1,y1)+.00092],
        [x+side*.00068,chin+y+.00008,faceZ(x,y)+.00086],blend(brow,skin,.21));
    }
  }
  // Keep the lip contour, inner opening and animated mouth line in register.
  g.material=4;
  const lip=anime?blend(skin,child?'#cd756d':female?'#b63949':'#924e48',child?.404:female?.663-.17*maturity:.421):
    blend(skin,female?'#b6554d':'#a45249',(female?.593:.441)-maturity*.068);
  const mouth=(u,upper)=>{
    const t=(2*u-1)*.986,x=t*mouthW,arc=pow(1-t*t,soft?.746:.82);
    const h=mouthHeight+smirk*t+lipSlope*t*t+arc*speak*(upper?.0016:-.0088);
    return [x,h,arc];
  };
  surface(20,4,(u,v)=>{
    const [x,low,arc]=mouth(u,false),high=mouth(u,true)[1];
    const h=mix(low,high,v)+.00045*(v*2-1)*arc;
    return [x,chin+h,faceZ(x,h)+.0007+.001*arc];
  },(u,v,j)=>speak>.47&&j===3&&u>.17&&u<.83?'#d2b99b':j===0?'#883f3c':soft?'#7b383f':'#50272a');
  for(const upper of [true,false]){
    paint(20,4,(u,v)=>{
      const [x,seam,arc]=mouth(u,upper);
      const w=upper?.00481+.00112*bell(abs(x/mouthW)-.267,.211):-.00651-.00057*bell(x/mouthW,.49);
      const h=seam+(upper?.00043:-.00043)*arc+w*lipVolume*arc*v*(soft?(upper?.977:.922):anime?.842:1);
      const c=shade(lip,(upper?-.072:.069)-.134*bell(v,.147)-.039*abs(x/mouthW));
      return [x,chin+h,faceZ(x,h)+.00051+(.0027+.001*sin(PI*v))*arc*(1-v*v),
        blend(c,skin,.55*v**3),u,upper?.5+.5*v:.5-.5*v];
    },false,!upper);
  }
  // Hair follows the skull from a variable, temple-cut hairline to the crown.
  g.material=2;
  if(beard&&(!anime||age>37||guard)){
    const groom=figureTools(g,'groom/'+job+'/'+seed,1).rand;
    const style=age<30?0:Math.floor(groom()*4),spread=style===3||sailor||farmer;
    const gray=smooth(.31,.92,maturity)*(.69+.27*groom());
    const bristle=blend(details.hair,'#bfb5a5',.86*gray);
    const length=style===2?.034+.024*groom():style===3?.015+.018*groom():style===1?.004+.009*groom():0;
    const flare=style===2?.034:spread?.04:.0296;
    for(const side of [-1,1]){
      const half=details.mouthW*(style===0?1.023:1.077)+.0028*groom();
      paint(11,mid?2:3,(u,v)=>{
        const x=side*(.00107+half*u),outer=smooth(.54,1,u),reach=style===2||spread;
        const w=((reach?.00681:.00512)+.00236*maturity)*(.163+.837*sin(PI*(.105+.865*u))**.646);
        const h=mouthHeight+.01382-.00392*u-.00416*u*u-outer*(reach?.00818:.00383)
          +w*(v-.35)-.00042*side*sideBias+.00131*speak-.00052*smile;
        const edge=max(smooth(.81,1,u),1-smooth(-.13,.152,u),smooth(.412,.58,abs(v-.552)));
        const lift=.00069+.00134*sin(v*PI)*sin(u*PI)+.0019*outer*(1-v);
        return [x,chin+h,faceZ(x,h)+lift,blend(bristle,skin,.18+.48*edge+.083*v)];
      },false,side<0);
    }
    const jawHair=(t,v)=>{
      const x=flare*t*(1-(.104+length*7.34)*(1-v))+.00167*sideBias*(1-v);
      const top=.0181+.0074*bell(t,.254)+.0047*t*t+(spread?.0148:.0059)*t**4;
      const low=.0018-length*(1-.56*t*t)+.0137*t*t+.00181*sin(7.1*t+sideBias);
      const h=mix(low,top,v)+.00082*cos(t*19.7)*(.18+.82*(1-v));
      const root=max(.0051+.0091*t*t,h),limit=.976*cranium(root)[0];
      const z=faceZ(cut(x,-limit,limit),root)-.16*jawDrop(root);
      const lift=.0015+.00312*sq(sin(PI*v))+.00063*cos(31*t-1.7*v);
      return [x,chin+h-jawDrop(cut(h,0,.054)),z+lift+max(0,-h)*.137];
    };
    paint(16,mid?3:5,(u,v)=>{
      const t=u*2-1,p=jawHair(t,v);
      const fade=max(smooth(.665,1,v),smooth(.796,1,abs(t)));
      return [...p,blend(shade(bristle,.068*cos(32*t+v)-.076*v),shade(skin,-.09),.089+.62*fade)];
    });
    if(length>.003){
      surface(12,2,(u,v)=>{
        const t=u*2-1,p=jawHair(t,v);
        p[2]-=.001+(.0043+length*.397)*(1-t*t)*(.5+.5*sin(PI*v));
        p[1]+=.0016*(1-v);return p;
      },shade(bristle,-.13),false,true);
      surface(12,1,(u,v)=>{
        const t=2*u-1,p=jawHair(t,0);
        return [p[0],p[1]+.0016*v,p[2]-v*(.001+(.0043+length*.397)*(1-t*t)*.5)];
      },shade(bristle,-.13),false,true);
    }
    if(!mid)for(let i=0;i<14;i++){
      const t=(i+.81*groom())/14*1.94-.97;
      const tint=blend(bristle,'#d7cfc2',groom()<gray*.43?.53:.043);
      surface(1,3,(u,v)=>{
        const p=jawHair(t+.024*(u-.5)*(1-v*.77),.827-v*.894);
        p[2]+=.00067+.00029*sin(v*PI);return p;
      },tint,false,true);
    }
  }
  if (!monk){
    const locks=figureTools(g,'locks-'+seed,1).rand;
    const gray=smooth(.31,.92,maturity)*(.66+.31*locks())*(anime?.784:1);
    const style=Math.floor(locks()*4),swept=weaver&&(style===0||style===3);
    const split=part*12.1+(part<0?-1:1)*(swept?.117:.013);
    const mass=(anime?(weaver?.00429:child?.00387:.00255):weaver?.00471:child?.004:.0028)*(1-.44*gray);
    const scatter=figureTools(g,'scalp/'+job+'/'+seed,1).rand;
    const phaseA=turn*scatter(),phaseB=turn*scatter(),phaseC=turn*scatter();
    if(!anime&&(weaver||child))for(const side of [-1,1])for(let k=0;k<(mid?2:4);k++){
      const start=1.04+.075*k;
      surface(2,mid?5:7,(u,v)=>{
        const a=start+.118*sin(v*2.7)+v*.024+.068*(u-.5)*(1-v*.87);
        const h=mix(.169,.083+.008*k,v),[w]=cranium(h),x=w*sin(a);
        return [side*(x+(.002+.0003*k)*sin(a)),chin+h,faceZ(x,h)+.009*cos(a)+.003*sin(v*3)];
      },shade(hair,(k%3)*.034),false,side>0);
    }
    // The UV seam sits behind the head. V runs up the sweep of the hair,
    // including lifted roots at the temples and the split at the part.
    const scalp=(t,v,extra=0)=>{
      const parting=bell(sin(t-split),.078)*max(0,cos(t));
      const a=t+(.224*sin(t)+.082*(part<0?-1:1)+.163*Math.tanh(7*sin(t-split)))*sin(v*PI*.843);
      const h=mix(hairline(t),.24095,v),q=skull(a,h);
      const ridge=.00136*cos(15*t+.68*v)+.00066*sin(31*t-2.1*v);
      const deep=.00614+ridge+mass*bell(v-.42,.32)+mass*.78*bell(abs(t)-.875,.53)*bell(v-.24,.294)
        -.00297*parting*bell(v-.31,.39);
      const r=deep*(1-v**5)*smooth(-.002,.122,v)-.00064*(1-smooth(0,.052,v))+extra;
      const hide=weaver||child||farmer?1:1-.069*smooth(.145,.164,h);
      const hue=blend(shade(hair,.032*sq(cos(13*t+.8*v))-.041*(1-v)),skin,
        .16*parting*bell(v-.09,.26)+.29*(1-smooth(0,.085,v))*max(0,cos(t)));
      return [(q[0]+r*sin(a))*hide,q[1]+(.0076+extra)*v*v,(q[2]+r*cos(a)-.014*v*v)*hide,hue];
    };
    paint(40,mid?7:10,(u,v)=>[...scalp((u-.5)*turn,v),u,v]);
    if(anime){
      // Swept locks are closed flattened tubes, with the width axis
      // following the forehead. Their tapered lower ends turn toward the
      // face. Rigid, seeded construction preserves the facial blend chart.
      const bare=weaver||child,partSide=part<0?-1:1;
      const hairTint=hair,grey=silver;
      // Reserve the same stream draws at both LODs. Simplifying the
      // tessellation cannot change the part, bangs or temple curl.
      const plume=figureTools(g,'forelocks/'+job+'/'+era+'/'+seed,1).rand;
      const bangShift=(.009+.011*plume())*partSide;
      const cord=grooming?.cord||(era==='song'?'#487577':era==='myth'?'#6b5490':'#9e3836');
      const gloss=blend(hairTint,grey>.51?'#ddd8ca':'#8b798b',grey>.51? .244:.181);
      // Control points are [angle, chin-relative height, outward depth,
      // half-width]. A Hermite centreline keeps adjacent spans tangent.
      const spline=(rows,v)=>{
        const k=v*(rows.length-1),i=min(rows.length-2,Math.floor(k)),t=k-i;
        const a=rows[max(0,i-1)],b=rows[i],c=rows[i+1],d=rows[min(rows.length-1,i+2)];
        return b.map((p,n)=>mix(p,c[n],t*t*(3-2*t))+
          .5*t*(1-t)*((1-t)*(c[n]-a[n])-t*(d[n]-p)));
      };
      const curl=(rows,weight,tint,segments=18)=>{
        const offset=plume(),twist=plume()*1.23-.61;
        if(mid&&segments===16)return;
        paint(6,mid?4:segments>=22?9:7,(u,v)=>{
          const [a,y,dist,span]=spline(rows,v);
          const phase=u*turn+.33*twist*sin(PI*v);
          const root=smooth(0,.224,v);
          const w=max(.00019,span)*(.276+.724*root),lat=w*sin(phase),bulge=w*weight*cos(phase);
          const h=max(.0069,y),tuck=1-smooth(.008,.064,y);
          const p=skull(a,h);
          const r=dist+bulge+.00046*bell(v-.426,.153)*cos(phase)
            -.00843*(1-root);
          const x=p[0]+sin(a)*r+cos(a)*lat;
          const z=p[2]+cos(a)*r-sin(a)*lat;
          const height=chin+y+.0016*twist*sin(phase)*sin(PI*v);
          const ribbon=.065+.238*bell(v-.331-.109*twist,.143)*max(0,cos(phase));
          const hue=blend(hairTint,blend(shade(tint,-.061*(1-cos(phase))),gloss,
            ribbon+.193*sq(sin(phase))),.21+.79*smooth(.074,.32,v));
          return [x+tuck*(a<0?-.014:.014),height,z,hue,
            cut(.493+a/turn+lat*1.36+offset*.014),1-v];
        },true,true);
      };
      const sweep=(side,d)=>{
        // The off-centre part breaks into two unequal arcs. At the temple
        // each lock opens to reveal a thinner strand under the main arc.
        const bias=side===partSide? .0067:-.0024;
        const start=bangShift*7.1+side*(.081+d*.133);
        const end=side*(.824+.139*d+.063*plume());
        const broad=d===0? .0114:.0083;
        curl([[start,.218,.0056,.005],
          [start+side*.145,.202,.0116+d*.0017,broad],
          [side*(.431+.108*d),.179+.0061*d,.0129+d*.0016,broad*1.32],
          [side*(.658+.094*d),.161+.004*d+bias,.01184,broad*1.036],
          [end,.144+.007*d+bias,.00849,broad*.52],
          [end-side*(.041+.025*d),.13+.006*d+bias,.00479,.00028]],.372,
          blend(hairTint,gloss,.031+.185*d),22);
      };
      // Broad raised locks break up the crown; their long edges fold
      // back underneath the scalp so a silhouette never shows loose cards.
      if(!mid&&bare)for(let k=0;k<9;k++){
        const base=-1.41+k*.358+.042*sin(phaseA+2.6*k);
        paint(3,5,(u,v)=>{
          const a=base+.083*(u-.5)*(1-.56*v)+.021*sin(PI*v+phaseB);
          const h=.052+.842*v;
          const [x,y,z,c]=scalp(a,h,-.00031+.00193*sin(PI*v)*sq(sin(PI*u)));
          return [x,y,z,shade(c,.032*sin(PI*u)-.016),.5+a/turn,h];
        });
      }
      if(weaver&&grooming.style!==1){
        illustratedBangs(grooming,curl,hairTint,gloss,blend);
      }else if(weaver){
        for(const s of [-1,1]){
          sweep(s,0);sweep(s,1);
          if(s===partSide)curl([[bangShift*7.4+s*.081,.198,.0077,.0036],
            [s*.282,.184,.01183,.00666],
            [s*.471,.173,.00961,.00446],
            [s*(.622+.042*plume()),.158,.00641,.0023],
            [s*.692,.148+.004*plume(),.00371,.00021]],.31,blend(hairTint,gloss,.29),19);
        }
      }else if(child){
        // Short, soft overlapping fringe. Individual locks never cover
        // the eyes or the upper lid even when looking to the side.
        for(let k=-3;k<=3;k++){
          const a=k*.226+.019*(plume()-.5),h=.1397+.0126*plume()+.0011*abs(k);
          const bend=(k<0?-1:1)*(.038+.095*plume());
          curl([[a*.71,.212,.0052,.0051],
            [a*.836,.189,.01162,.0144],
            [a+.073*bend,.172,.0092,.01283],
            [a+bend*.63,h+.008,.0066,.0072],
            [a+bend*.924,h,.00517,.00031]],.41,blend(hairTint,gloss,.12*plume()),18);
        }
      }
      // Framing wisps never touch the moving eyelids. Female side locks
      // descend below the ear. Men's hair is caught behind the headband.
      for(const s of [-1,1]){
        const loose=female&&!child,front=s===partSide;
        const length=loose? .014+.024*plume()+(grooming&&grooming.style!==1?[.008,0,.023,.032][grooming.style]:0):child? .075+.012*plume():.082+.016*plume();
        const start=bare? .193:.15,shift=(front? .016:-.008)+.006*plume();
        const a=s*(.927+shift);
        curl([[s*.911,start,.0037,.004],
          [s*.976,.149,.0102,.0091],
          [s*1.015,.130,.0103,loose? .00976:.00661],
          [s*1.068,.112,.0087,loose? .00886:.00424],
          [s*1.158,mix(.11,length,.51),loose? .0104:.0059,loose? .00539:.0022],
          [s*(loose?1.237:1.134),length,loose? .0199:.00439,.00031]],.411,
          blend(hairTint,gloss,.12),22);
        if(loose||child){
          curl([[s*1.048,.154,.0062,.0031],
            [s*1.071,.133,.011,.00486],
            [s*1.112,.11,.00961,.00451],
            [s*1.112,mix(.11,length,.578),.01141,.00321],
            [s*1.081,length+.0084,.0147,.00029]],.398,hairTint,19);
          curl([[a,.154,.0059,.00261],[s*.864,.131,.0113,.00252],
            [s*.908,.109,.00941,.00214],[s*1.004,.087,.009,.00138],
            [s*.981,loose? .062:.076,.00782,.00025]],.413,blend(hairTint,gloss,.191),16);
        }
        if(weaver){
          // Gathered, tapered tresses behind the ear. Use world height
          // below the nape so the tips stay clear of the collar.
          paint(7,mid?5:10,(u,v)=>{
            const a=turn*u,swirl=.0114*sin(v*4.41+phaseC)*v;
            const w=(.012+.016*sin(PI*v))*(1-.966*v**2);
            return [s*(.067+.043*v+swirl+w*sin(a)),
              chin+.171-.29*grooming.tress*v+.0025*sin(v*PI)*cos(a),
              -.065-.063*v+.014*sin(v*4.02)+w*.473*cos(a),
              shade(hairTint,.042*bell(v-.69,.22)*sq(sin(a*2))),.5+s*.237+.021*sin(a),1-v];
          },true,s>0);
        }
      }
      if(weaver){
        // Flowing ribbons emerging from the hairpin under the rear knot.
        g.material=6;
        for(const s of [-1,1]){
          paint(3,mid?6:11,(u,v)=>{
            const w=.0141*(.703+.277*sin(PI*v))*(1-.56*v**5);
            const q=illustratedRibbon(grooming,s,phaseB,v);
            const x=q[0]+w*(u-.5),y=chin+q[1]+.005*sin(PI*u)*v,z=q[2]+.004*sin(PI*u);
            return [x,y,z,u<.18||u>.82?shade(gold,-.041):shade(cord,.071*sin(v*18.73))];
          },false,true);
        }
        g.material=2;
      }
    }
    if(!anime&&!mid&&(weaver||child)){
      for(let k=0;k<18;k++){
        const angle=-1.49+(k+.42*locks())*2.98/18;
        paint(1,4,(u,v)=>{
          const a=angle+.018*(u-.5)*(1-.6*v),h=.017+.68*v;
          const [x,y,z,c]=scalp(a,h,.00045+.00063*sin(PI*v));
          return [x,y,z,shade(c,.058+.013*cos(k)),.5+a/turn,h];
        });
      }
    }
    if(anime&&guard){
      illustratedGuardHelm(g,mid?0:1,chin,seed,paint,lathe,tube,egg,shade,blend);
    }else if(guard){
      g.material=5;
      lathe([[chin+.152,.118,.134,0,-.008,0,gold],[chin+.162,.117,.134,0,-.008],
        [chin+.175,.102,.122,0,-.009],[chin+.222,.092,.108,0,-.011],
        [chin+.254,.068,.077,0,-.013],[chin+.273,.025,.026,0,-.014,0,gold],
        [chin+.284,.023,.024,0,-.014,0,'#9a372a'],[chin+.319,.008,.009,0,-.068]],'#465458',20);
      for(const side of [-1,1]){
        paint(9,mid?3:6,(u,v)=>{
          const a=mix(1.184,2.926,u),w=.1023-.0051*v+.0046*sin(PI*v);
          const h=.042+.105*v+.019*(1-u)*sq(1-v)+.0038*sin(PI*u);
          const edge=v<.095||u<.119||u>.91;
          return [side*w*sin(a),chin+h,-.014+.114*cos(a),
            edge?'#8f734e':shade('#39494b',.043*sin(v*turn*4))];
        },false,side<0);
      }
    }else if(farmer){
      g.material=0;
      lathe([[chin+.158,.285,.294,0,-.01,0,'#875c30'],[chin+.166,.285,.294,0,-.01,0,'#ac7e41'],
        [chin+.18,.256,.267,0,-.01],[chin+.249,.123,.137,0,-.01],[chin+.299,.031,.036,0,-.01],
        [chin+.303,.002,.002,0,-.01]],'#c39756',24);
      for(let i=0;i<16;i++){
        const a=turn*i/16;
        tube([sin(a)*.281,chin+.168,cos(a)*.29-.01],[sin(a)*.031,chin+.299,cos(a)*.036-.01],.0018,.001,'#98703b',5);
      }
      for(const s of [-1,1]){
        const a=[s*.115,chin+.185,-.002],b=[s*.078,chin+.054,.032];
        const c=[s*.033,chin+.003,.052],d=[0,chin-.012,.055];
        tube(a,b,.0017,.0016,'#816041',5);
        tube(b,c,.0016,.00156,'#82613f',5);
        tube(c,d,.00156,.00154,'#82613f',5);
      }
    }else if(merchant||scholar){
      g.material=6;
      const rise=scholar?(era==='ming'? .038:era==='qin'? .018:.027):.004;
      const ribbon=era==='qin'||era==='han'||era==='shang';
      const visor=era==='song'||era==='ming';
      lathe([[chin+.149,.096,.112,0,-.011,.001,shade(band,-.24)],
        [chin+.151,.098,.114,0,-.011,.001,band],
        [chin+.158,.099,.115,0,-.011,.001,shade(band,.26)],
        [chin+.16,.098,.115,0,-.011,.001,band],
        [chin+.164,.097,.115,0,-.011,.001,shade(band,-.28)],
        [chin+.166,.098,.116,0,-.011,.001],
        [chin+.205,.099,.116,0,-.012,.003],
        [chin+.228,.096,.113,0,-.013,.003],
        [chin+.244+.82*rise,.088,.102,0,-.021,.004],
        [chin+.258+rise,.076,.086,0,-.031,.003],
        [chin+.266+rise,.058,.066,0,-.04,.003],
        [chin+.271+rise,.033,.046,0,-.043,.0015],
        [chin+.275+rise,.001,.002,0,-.042]],ribbon?shade(cloth,-.48):dark,20,7);
      // Piped lower band and a central knot stamped with a tiny disc.
      if(!mid)lathe([[chin+.15,.0987,.1145,0,-.011,0,shade(band,-.23)],
        [chin+.152,.0994,.1155,0,-.011],[chin+.153,.0998,.1156,0,-.011]],shade(band,.26),20);
      if(merchant||visor){
        g.material=5;
        egg(0,chin+.158,.105,.0071,.0076,.00163,shade(gold,-.16),8,4);
        egg(0,chin+.158,.1067,.0051,.0054,.00135,merchant?'#708e7e':band,7,3);
        g.material=6;
      }
      for(const side of [-1,1]){
        surface(3,6,(u,v)=>[side*(.054+v*(ribbon? .031:era==='song'? .189:visor? .145:.092)),
          chin+.19-(ribbon? .164:visor? .012:.053)*v*v+(u-.5)*.024*(1-.3*v),
          -.084-(ribbon? .054:.098)*v+.006*sin(PI*u)],
          (u,v)=>u<.19?shade(dark,.128):shade(dark,.027),false,side>0);
      }
    }else if(sailor||healer) {
      g.material=0;
      const kerchief=healer?linen:accent;
      lathe([[chin+.152,.099,.121,0,-.012,.001,shade(kerchief,-.17)],
        [chin+.156,.1,.122,0,-.012,.001],[chin+.168,.099,.121,0,-.011,.002],
        [chin+.174,.102,.123,0,-.011,.003],[chin+.18,.098,.119,0,-.011,.003],
        [chin+.199,.095,.113,0,-.013,.003],[chin+.216,.088,.103,0,-.015,.003],
        [chin+.231,.077,.095,0,-.018,.004],
        [chin+.245,.062,.081,0,-.023,.003],[chin+.254,.04,.055,0,-.021,.003],
        [chin+.259,.003,.003,0,-.02]],kerchief,20,7);
      surface(19,2,(u,v)=>{
        const a=turn*u,bend=.009*sin(a-.36)+.003*sin(3*a+.792);
        const r=.106+.0026*sin(v*PI)+.00081*sin(7*a);
        return [r*sin(a),chin+.158+bend+.017*v,-.011+(r+.018)*cos(a)];
      },(u,v)=>v<.19?shade(kerchief,-.161):shade(kerchief,.039),true);
      for(const side of [-1,1])tri([0,chin+.19,-.12],[side*.049,chin+.193,-.111],[side*.093,chin+.014,-.16],kerchief);
    }else{
      const paired=child&&(female||style===0),alternate=weaver&&grooming&&grooming.style!==1;
      if(alternate)illustratedCrown(grooming,(mid?0:1),chin,hair,paint,shade,g);
      else for(const side of paired?[-1,1]:[0]){
        const x=side*.064,r=paired?.667:child?.683:1;
        g.material=2;
        paint(anime?20:16,mid?5:8,(u,v)=>{
          if(anime){
            const a=turn*u,b=(v-.5)*(PI-.031),t=a+.51*sin(b)+.073*sin(3*a+phaseC)*cos(b);
            const rib=.00134*cos(7*a+2.44*b+phaseA)+.00083*sin(13*a-2.3*b+phaseB);
            const size=.0596+rib,crest=.00219*cos(phaseA+side)+.0023*side;
            const tone=.014+.017*sin(7*a+phaseA+1.73*v)+.006*sin(23*a+phaseB);
            return [x+r*(size*sin(t)*cos(b)+crest*sq(sin(b))),
              chin+(paired?.233:.251)+r*(.0574*sin(b)+.00134*cos(a*3)*cos(b)),
              -.047+r*((size+.0038)*cos(t)*cos(b)-.0038*sin(b)),shade(hair,tone),u,v];
          }
          const a=turn*u,b=(v-.5)*(PI-.046),t=a+.44*sin(b),ridge=.0028*cos(10*a+2*b);
          return [x+r*(.061+ridge)*sin(t)*cos(b),chin+(paired?.233:.251)+r*.0585*sin(b),
            -.047+r*(.064+ridge)*cos(t)*cos(b),shade(hair,.042*sq(sin(a*5+1.4*v))),u,v];
        });
        g.material=6;
        lathe([[chin+.224,.054*r,.062*r,x,-.046],[chin+.234,.063*r,.067*r,x,-.046]],band,14);
      }
      if(alternate){
        illustratedHairpin(grooming,(mid?0:1),chin,g,paint,egg,tube,shade,blend,gold,null);
      }else if(anime&&weaver){
        // Gilt plum blossom comb with enamel petals, stamens and a
        // double droplet chain. Slight foreshortening keeps its profile.
        g.material=5;
        tube([-.104,chin+.228,-.039],[.099,chin+.259,-.021],.0016,.00325,gold,5);
        const center=[.077,chin+.254,-.018];
        const jewel=(x,y,z)=>[center[0]+x,center[1]+y,center[2]+z];
        const plum=era==='myth'?'#8b7abe':era==='han'?'#a74946':'#ac3846';
        for(let k=0;k<7;k++){
          const a=turn*k/7+.317;
          paint(6,mid?3:5,(u,v)=>{
            const t=turn*u,r=.01241*(.064+.936*sin(PI*v)**.636);
            const x=r*sin(t),y=.003+.031*v;
            const z=r*.443*cos(t)+.00431*sin(v*PI)+.0011*sin(2*t)*v;
            const tint=blend(plum,'#ffbd8c',.15+.47*v*v);
            return [...jewel(x*cos(a)+y*sin(a),-x*sin(a)+y*cos(a),z),shade(tint,.077*cos(t))];
          },true);
          if(mid)continue;
          const b=a+.126;
          tube(jewel(0,0,.002),jewel(.016*sin(b),.016*cos(b),.0088),.00064,.00054,gold,5);
          egg(...jewel(.016*sin(b),.016*cos(b),.0088),.00183,.00183,.00183,'#f9d895',5,2);
        }
        egg(...jewel(0,0,.011),.0081,.0081,.0036,gold,7,3);
        egg(...jewel(0,0,.014),.00582,.00582,.00331,'#e9deb5',7,3);
        for(const dir of [-1,1]){
          const a=jewel(.014,-.005,-.003),d=.018+.01*dir;
          const b=jewel(.028+.012*dir,-.063-d,-.004);
          tube(a,b,.00071,.00061,gold,5);
          if(!mid)for(const v of [.29,.69])egg(...a.map((p,i)=>mix(p,b[i],v)),.0024,.0024,.0024,'#eedfbe',5,2);
          egg(...b,.00386,.0074,.00386,'#6fac9e',7,4);
        }
      }else if(weaver){
        g.material=5;
        tube([-.129,chin+.244,-.035],[.116,chin+.283,-.044],.002,.004,gold);
        for(let i=0;i<5;i++){
          const a=turn*i/5;
          egg(.104+sin(a)*.016,chin+.278+cos(a)*.014,-.04,.012,.012,.008,'#ae493a',7,4);
        }
        egg(.104,chin+.278,-.03,.007,.007,.006,gold,7,4);
        if(!mid){
          tube([.116,chin+.278,-.044],[.132,chin+.216,-.052],.0016,.00091,gold,6);
          egg(.132,chin+.216,-.052,.004,.008,.004,'#79a398',6,3);
        }
      }
    }
  }
  // A working cap or kerchief remains the dominant silhouette. Only
  // a small enamel pin follows the same palette as the jade drops.
  if(grooming&&!weaver){
    const s=grooming.side;
    const r=healer?.112:.104,theta=.774*s;
    const px=r*sin(theta),py=chin+(healer?.169:.158),pz=r*cos(theta)-.01;
    const center=(x,y,z)=>[px+x*cos(theta)+z*sin(theta),py+y,pz-x*sin(theta)+z*cos(theta)];
    g.material=5;
    for(let i=0;i<4;i++){
      const a=.786+i*PI/2;
      const at=(d,w)=>center(d*sin(a)+w*cos(a),d*cos(a)-w*sin(a),.002+.34*d);
      quad(at(.001,0),at(.006,-.003),at(.011,0),at(.006,.003),grooming.tip);
    }
    egg(...center(0,0,.007),.005,.0051,.0043,grooming.jade,8,4);
  }
  tag(savedBone,savedMaterial);g.uvFace=savedUV;
}

// Street rig, local +Z forward. The same shader runs for visible and shadow passes.
// 1 chest, 2 head, 3–6 shoulders/elbows, 7–10 hips/knees, 11–12 shoes,
// 13 pelvis/robes, 14 a held tool. Slots 0 and 15 hold expression and fit data.
const humanMotionGLSL=`
layout(location=4) in float boneId;
uniform mat4 joints[16];
uniform float streetAffect;
void skinHuman(inout vec3 v,inout vec3 n){
 int i=int(boneId+.5);
 if(i<=0||i>14)return;
 vec4 rest=joints[15][0];
 vec3 p=v/rest.x;
 mat4 skin=joints[i];
 // Breathing is a change in rib-cage volume, with the sternum leading
 // and the shoulders settling under the load. Cloth at the shoulder cap
 // follows the same profile on both sides of the sleeve seam.
 if((i==1||i==3||i==4||i==13)&&p.y>.946&&p.y<1.389){
  float breath=joints[15][3].y;
  float upper=smoothstep(1.06,1.245,p.y)*(1.-smoothstep(1.306,1.389,p.y));
  float outside=smoothstep(.084,.22,abs(p.x)/rest.y);
  float inhale=smoothstep(.946,1.145,p.y)*(1.-smoothstep(1.222,1.364,p.y));
  float chest=inhale*(1.-smoothstep(.166,.258,abs(p.x)/rest.y));
  v.y+=rest.x*upper*outside*(-.014+.0033*breath);
  v.z+=rest.x*breath*.0041*chest*smoothstep(-.014,.088,p.z);
  v.x+=breath*.011*chest*v.x;
 }
 if(i==1||(i==13&&p.y>.935)){
  // The far LOD uses one continuous robe. Its upper rings follow the
  // identical waist-to-chest blend as the separate closer garment panels.
  float chest=smoothstep(.935,1.072,p.y);
  skin=joints[13]*(1.-chest)+joints[1]*chest;
  if(p.y>1.36&&surfaceType==1.) {
   float t=smoothstep(1.36,1.449,p.y);
   skin=skin*(1.-t)+joints[2]*t;
  }
 }else if(i==2&&p.z>.032){
  vec4 face=joints[0][0],eyes=joints[0][1];
  float front=smoothstep(.032,.063,p.z);
  float dx=abs(abs(p.x)-eyes.x),dy=p.y-eyes.z-face.w*sign(p.x);
  bool anime=fract(rest.w)>.125;
  if(surfaceType==3.&&chartUV.x>=0.){
   // Slide only the iris and pupil over the exposed cornea. Keep the
   // tear line fixed; the upper and lower edges tuck underneath the lids.
   float sight=joints[0][3].w*(1.-face.x);
   float along=p.x-sign(p.x)*eyes.x;
   float displace=sight*(1.-smoothstep(anime?.0037:.0023,anime?.0081:.005,abs(dy)));
   v.x+=rest.x*displace;
   v.z-=rest.x*displace*(.367*sign(p.x)+along*26.);
  }
  if(anime&&face.x>0.&&abs(dy)<.021&&dx<eyes.y*1.56){
   // Iris and sclera must both disappear behind a closed lid. A lash
   // carries its own small offset so the upper line retains thickness.
   // Brows deliberately have no auxiliary coordinates and stay in place.
   bool rim=surfaceType==7.&&chartUV.x>=0.;
   bool globe=surfaceType==3.;
   float side=clamp((abs(p.x)-eyes.x)/eyes.y,-1.,1.);
   float arc=max(.0,1.-side*side);
   float lash= rim ? (chartUV.y-.5)*.018*eyes.w : 0.;
   float span=1.-smoothstep(.96,1.42,dx/eyes.y);
   float skinMask=(surfaceType==1.?1.:0.)*span*(1.-smoothstep(.0088,.0175,abs(dy)));
   float mask=rim||globe?1.:skinMask;
   float lidClose=mask*face.x*(rim||globe?1.:front);
   float crease=-.00203*arc+.00107*side+lash;
   v.y+=rest.x*lidClose*(crease-dy);
   v.z-=rest.x*lidClose*(globe?.0069:rim?.00025:.00048);
  }else if(!anime&&face.x>0.&&abs(dy)<.018&&dx<eyes.y*1.61){
   // Sink the eye surface behind the closing lid. The dark upper lash
   // moves with it while the brow and cheeks keep their original shapes.
   float lid=face.x*front*(1.-smoothstep(.88,1.61,dx/eyes.y))*(1.-smoothstep(.006,.018,abs(dy)));
   v.y-=rest.x*lid*(.974*dy+.0028);
   v.z-=rest.x*lid*(surfaceType==3. ? .0047 : .00038);
  }
  float h=(p.y-face.z)/eyes.w;
  if(face.y>0.&&h<.07){
   float x=p.x/joints[0][2].x;
   float reach=face.y*front;
   if(surfaceType==4.){
    float coverage=max(.001,pow(max(.0,1.-x*x),.82));
    float seam=h-joints[0][3].y-joints[0][3].z*x-joints[0][3].x*x*x;
    float row=clamp(seam/(.00045*coverage),-1.,1.);
    v.y+=rest.x*reach*eyes.w*coverage*(.0054*row-.0038);
   }else{
    float jaw=reach*(1.-smoothstep(.019,.066,h))*(1.-smoothstep(.037,.078,abs(p.x)));
    v.y-=rest.x*.0069*jaw;
    v.z-=rest.x*.0018*jaw;
   }
  }
  if(anime&&abs(streetAffect)>.001){
   // A positive attitude lifts the mouth corners and the inner cheek.
   // Brows move independently from eyelashes so the blink stays sealed.
   float amount=streetAffect*rest.x*front;
   if(surfaceType==7.&&chartUV.x<0.&&dy>.007){
    float arch=clamp((abs(p.x)-eyes.x)/eyes.y,-1.,1.);
    v.y+=amount*(.00128-.00194*arch);
   }
   if(h<.077&&(surfaceType==4.||surfaceType==1.)){
    float span=abs(p.x)/joints[0][2].x;
    float cheek=1.-smoothstep(.006,.023,abs(h-joints[0][3].y));
    float edge=smoothstep(.14,.973,span)*(1.-smoothstep(.99,1.64,span));
    v.y+=amount*eyes.w*.00357*edge*cheek;
    v.z+=max(.0,amount)*.00058*cheek*edge;
   }
  }
 }else if(i==3||i==4){
  float y=rest.w>.5&&i==4?1.123:1.056;
  float elbow=1.-smoothstep(y-.074,y+.074,p.y);
  // Preserve a little volume at the joint on deep flexion. A uniform
  // average of two rotations otherwise pinches through the sleeve.
  if(elbow>.0&&elbow<1.){
   float bend=1.-clamp(dot(joints[i][1].xyz,joints[i+2][1].xyz),-1.,1.);
   float crease=elbow*(1.-elbow)*bend;
   float midZ=rest.w>.5&&i==4?.042:.008;
   v.z+=rest.x*(p.z-midZ)*crease*.47;
   v.x+=rest.x*(p.x-sign(p.x)*rest.y*.287)*crease*.17;
  }
  skin=skin*(1.-elbow)+joints[i+2]*elbow;
  // Inner shoulder vertices overlap the chest while the outside pivots freely.
  float anchor=smoothstep(1.213,1.34,p.y)*(1.-smoothstep(.134,.238,abs(p.x)/rest.y));
  skin=skin*(1.-anchor)+joints[1]*anchor;
 }else if((i==5||i==6)&&surfaceType==1.){
  vec4 hand=joints[0][2];
  float s=i==5?-1.:1.;
  if(s==hand.y&&hand.z+hand.w>.001){
   // The free hand turns palm-out to wave. During a pointing gesture
   // three fingers curl toward the palm and the index finger extends.
   float root=.294*rest.y;
   vec3 rel=vec3(s*p.x-root,p.y-.785,p.z-.04);
   float curl=hand.z*(1.-smoothstep(.009,.024,rel.z))*(1.-smoothstep(-.029,.001,rel.y));
   float angle=1.17*curl;
   rel.xy=mat2(cos(angle),-sin(angle),sin(angle),cos(angle))*rel.xy;
   rel.y-=hand.z*.008*smoothstep(.012,.023,rel.z)*(1.-smoothstep(-.053,-.011,rel.y));
   float wrist=hand.w*1.08*(1.-smoothstep(.004,.055,rel.y));
   rel.xz=mat2(cos(wrist),sin(wrist),-sin(wrist),cos(wrist))*rel.xz;
   v=rest.x*vec3(s*(rel.x+root),rel.y+.785,rel.z+.04);
   n.xy=mat2(cos(angle),-s*sin(angle),s*sin(angle),cos(angle))*n.xy;
   n.xz=mat2(cos(wrist),s*sin(wrist),-s*sin(wrist),cos(wrist))*n.xz;
  }
 }else if(i==7||i==8){
  // Tuck the upper trouser fabric under a short coat as it bunches at the
  // hip. The sock and the exposed knee retain their original volume.
  float tuck=smoothstep(.068,.196,joints[15][3].x)*smoothstep(.465,.61,p.y);
  v.x-=rest.x*(p.x-sign(p.x)*.102*rest.y)*tuck*.211;
  v.z-=rest.x*(p.z-.012)*tuck*.31;
  float knee=1.-smoothstep(.397,.531,p.y);
  skin=skin*(1.-knee)+joints[i+2]*knee;
  float foot=1.-smoothstep(.091,.173,p.y);
  skin=skin*(1.-foot)+joints[i+4]*foot;
 }else if(i==13&&p.y<.855){
  // The two moving legs push the fabric forward and aft. The shared seam
  // follows the belt. Each side of the robe follows a different knee.
  vec4 ankle=joints[15][1],knee=joints[15][2],hips=joints[15][3];
  float side=smoothstep(-.155,.155,p.x/rest.y);
  float drape=1.-smoothstep(knee.w,.855,p.y);
  float freeHem=knee.w<.4?1.:.535;
  float lift=drape*(hips.x*freeHem+.032*knee.z+.09*mix(ankle.z,ankle.w,side));
  vec2 height=vec2(p.y+lift-hips.x),shin=max(vec2(.06),hips.zw-ankle.zw-.092);
  vec2 thigh=max(vec2(.09),vec2(.832-hips.x)-hips.zw);
  vec2 low=clamp((hips.zw-height)/shin,0.,1.);
  vec2 high=clamp((height-hips.zw)/thigh,0.,1.);
  vec2 shift=mix(knee.xy,ankle.xy,low)*(1.-high);
  // Contact is strongest at the knees. The side seams can trail between
  // the legs, while the central panels cover the full reach of each step.
  float front=smoothstep(-.104,.104,p.z);
  float leading=smoothstep(-.062,.062,shift.y-shift.x);
  float cover=1.-smoothstep(.105,.259,abs(p.x/rest.y));
  float weight=mix(side,mix(1.-leading,leading,front),cover);
  float pull=mix(.775,.98,smoothstep(.17,.48,p.y));
  if(knee.w>.4)v.z+=rest.x*front*drape*min(.051,hips.x*.25);
  v.z+=rest.x*mix(shift.x,shift.y,weight)*pull;
  v.y+=rest.x*lift;
  vec2 slope=mix((knee.xy-ankle.xy)/shin,-knee.xy/thigh,smoothstep(hips.zw-.048,hips.zw+.048,height));
  n.y-=n.z*mix(slope.x,slope.y,weight)*pull;
 }
 v=(skin*vec4(v,1.)).xyz;
 n=normalize(mat3(skin)*n);
}
`;

// Small rigid transforms in column-major order. Pivots are expressed in bind
// coordinates, so the elbow and wrist inherit the upper arm's exact motion.
const humanPose=(()=>{
  const {sin,cos,min,max,hypot,sqrt,PI}=Math;
  const clamp=(v,a,b)=>min(b,max(a,v));
  const mix=(a,b,t)=>a+(b-a)*t;
  const smooth=(a,b,x)=>{const f=clamp((x-a)/(b-a),0,1);return f*f*(3-2*f)};
  const envelope=(x,a,b,c,d)=>smooth(a,b,x)*(1-smooth(c,d,x));
  const pi2=PI*2;
  function joint(out,j,parent,x,y,z,rx=0,ry=0,rz=0,dx=0,dy=0,dz=0){
    const i=j*16,p=parent*16;
    const a=cos(rx),b=sin(rx),c=cos(ry),d=sin(ry),u=cos(rz),v=sin(rz);
    // R = Y * Z * X, followed by parent world transformation.
    const xx=c*u,xy=d*b-c*v*a,xz=d*a+c*v*b;
    const yx=v,yy=u*a,yz=-u*b;
    const zx=-d*u,zy=c*b+d*v*a,zz=c*a-d*v*b;
    const tx=x+dx-xx*x-xy*y-xz*z,ty=y+dy-yx*x-yy*y-yz*z,tz=z+dz-zx*x-zy*y-zz*z;
    for(let k=0;k<3;k++){
      const A=out[p+k],B=out[p+4+k],C=out[p+8+k];
      out[i+k]=A*xx+B*yx+C*zx;
      out[i+4+k]=A*xy+B*yy+C*zy;
      out[i+8+k]=A*xz+B*yz+C*zz;
      out[i+12+k]=A*tx+B*ty+C*tz+out[p+12+k];
    }
    out[i+15]=1;
  }
  // Map an original segment onto a solved joint chain in the sagittal plane.
  function align(out,j,x,by,bz,ey,ez,X,Y,Z,E,F,h,bank,root){
    const angle=Math.atan2(F-Z,E-Y)-Math.atan2(ez-bz,ey-by);
    // Solve in the leg's own plane, then bank that plane about Z. The two
    // adjacent bones share the exact knee point even during lateral sway.
    const px=X+(root-Y)*sin(bank),py=root+(Y-root)*cos(bank);
    joint(out,j,0,x*h,by*h,bz*h,angle,0,bank,(px-x)*h,(py-by)*h,(Z-bz)*h);
  }
  function foot(phase,walk,run,style,side){
    const t=phase/pi2-Math.floor(phase/pi2);
    // Stance speed equals travel speed. The swing matches the stance tangent
    // at toe-off and heel-strike, and neither foot slides at mid-stance.
    const half=PI*(walk/5.2+run/3.85)*.5;
    // Neighbouring left and right steps can be different lengths without
    // breaking the distance-to-phase conversion in resident navigation.
    // This offset never varies during stance, so the sole cannot skate.
    const lead=side*style.lead*(walk+.84*run);
    if(t<.5)return [half*(1.-4*t)+lead,0];
    const u=t*2-1;
    const swing=sin(PI*u),arc=swing*swing;
    const drive=style.strideCurve+side*style.asymmetry;
    const z=half*(-1.-2*u+12*u*u-8*u*u*u+drive*arc);
    return [z+lead,(.104*walk+.219*run)*style.lift*arc*(1+drive*(1-2*u))];
  }
  // Solve both segments against the current ankle target. No joint state
  // accumulates across saves, time jumps or changes of mesh detail.
  function leg(out,k,hipY,hipZ,ankleZ,raise,tall,breadth,transfer,stance){
    const side=k?1:-1,x=side*.102*breadth;
    const X=x+transfer,lateral=side*stance-transfer;
    const bank=Math.atan2(lateral,hipY-.092-raise);
    const dy=-hypot(hipY-.092-raise,lateral),dz=ankleZ-hipZ,len=hypot(dy,dz);
    const L=.376**2+.016**2,S=.364**2+.016**2;
    const dist=(L-S+len*len)/(2*len);
    const bend=sqrt(max(0,L-dist*dist));
    const ky=hipY+(dy*dist+dz*bend)/len,kz=hipZ+(dz*dist-dy*bend)/len;
    align(out,7+k,x,.832,0,.456,.016,X,hipY,hipZ,ky,kz,tall,bank,hipY);
    align(out,9+k,x,.456,.016,.092,0,X,ky,kz,hipY+dy,ankleZ,tall,bank,hipY);
    // Flat sole while planted. A small dorsiflexion only during free swing.
    joint(out,11+k,0,x*tall,.092*tall,0,-raise*.62,0,0,side*stance*tall,raise*tall,ankleZ*tall);
    out[244+k]=ankleZ-hipZ;out[246+k]=raise;out[248+k]=kz-.016-hipZ;
    out[254+k]=hipY+(ky-hipY)*cos(bank);
  }
  const poses=['idle','walk','run','work','talk','wave','cower','guard','rest','point','help','bow','give'];
  // Pitch, gaze, torso turn and tempo, then two independent sets of
  // shoulder flexion, elbow flexion, inward rotation and arm abduction.
  // Reference angles are in radians. Rest and movement are blended below.
  const trade={
    weaver:[.071,.314,.039,2.18, [.33,1.46,.72,-.042],[.38,1.39,.71,-.036]],
    merchant:[.067,.296,.046,1.91, [.35,1.55,.91,-.028],[.31,1.48,.96,-.046]],
    healer:[.056,.316,.055,1.47, [.32,1.49,.82,-.052],[.27,1.37,.94,-.036]],
    scholar:[.031,.198,.021,1.18, [.36,1.68,.64,-.048],[.33,1.63,.61,-.033]],
    sailor:[.134,.282,.092,2.49, [.35,1.33,.89,-.057],[.47,1.42,.96,-.044]],
    monk:[.016,.164,.008,1.26, [.17,1.65,.97,-.031],[.13,1.87,.96,-.043]],
    guard:[.006,.014,.154,.91, [.062,.42,.464,.029],[.01,.03,0,.005]],
    farmer:[.186,.194,.096,2.29, [.105,.504,.35,.066],[.169,.014,0,.028]],
    child:[.062,.044,.137,3.25, [.25,.36,.18,.258],[.44,.44,.21,.172]]
  };
  // Cache only the compact kinematic measurements, not mesh data.
  const proportions=new Map();
  function body(job,seed,options){
    const anime=options?.style==='anime',years=options?.age;
    const id=job+'_'+seed+(anime?'_a':'')+(years==null?'':'_'+years);
    let b=proportions.get(id);
    if(!b){
      const p=portraitTraits(job,seed,options?.era,years,anime?'anime':undefined);
      const fit=humanFaceFit(job,seed,p,anime);
      const r=figureTools(null,'motion/'+seed,1).rand;
      b={tall:p.tall,breadth:p.breadth,age:p.maturity,offset:r()*pi2,rate:.86+r()*.28,tilt:r()-.5,
        chin:p.chin,eyeX:p.eyeX*p.breadth,eyeW:p.eyeW*p.breadth,eyeY:p.chin+p.eyeY*p.faceLength,
        faceLength:p.faceLength,mouthW:p.mouthW*p.breadth*(1+.086*fit.smile),
        lipSlope:fit.lipSlope,mouthHeight:fit.mouthHeight,smirk:fit.smirk,eyeBias:fit.eyeBias*p.faceLength,
        // Kinematic traits have their own stream. They do not depend on
        // the order in which meshes finish loading or on previous frames.
        lift:(.87+.31*r())*(job==='child'?1.16:1-.143*p.maturity),
        strideCurve:r()*.28-.14,asymmetry:.056*(r()-.5),
        stance:(r()-.47)*.042+(job==='guard'?.011:0),sway:.017+.012*r(),
        reach:.78+.37*r(),carry:.19*r(),armLag:r()*.27-.075,
        stoop:.033*r()+(job==='guard'?-.018:job==='farmer'?.018:0),
        habit:r()>.5?1:-1,handRest:r()*.154,handCurl:.094+.27*r(),
        cadence:7.38+4.3*r(),origin:41*r(),sequence:Math.floor(r()*4),
        breathRate:1.53+r()*.516,inhale:.69+r()*.34,turnRate:.77+.34*r(),lead:(r()-.5)*.041,
        stagger:(r()-.5)*(job==='guard'?.055:.149),posture:r(),relax:r()};
      if(proportions.size>=512)proportions.delete(proportions.keys().next().value);
      proportions.set(id,b);
    }
    return b;
  }
  function pose(job,seed,action,time,phase=0,look=0,amount=1,out=new Float32Array(256),options){
    const shape=body(job,seed,options);
    const {tall:h,breadth:b,age,offset,rate,tilt}=shape;
    const guard=job==='guard',farmer=job==='farmer',child=job==='child',tool=guard||farmer;
    const style=trade[job]||trade.child, prop=!!trade[job]&&!tool&&!child;
    const prev=typeof amount==='object'&&amount?amount.previous:'idle';
    const raw=clamp(typeof amount==='number'?amount:amount?.mix??1,0,1);
    const t=raw*raw*(3-2*raw);
    const part=name=>(prev===name?1-t:0)+(action===name?t:0);
    const walk=part('walk'),run=part('run'),go=walk+run,work=part('work'),
      talk=part('talk'),wave=part('wave'),cower=part('cower'),watch=part('guard'),
      rest=part('rest'),point=part('point'),help=part('help'),bow=part('bow'),give=part('give');
    const idle=1-go,waiting=part('idle'),clock=time*rate+offset;
    const cycle=clock*shape.breathRate+.147*sin(.674*clock);
    const breath=(.865*sin(cycle)+.135*sin(2*cycle-.52))*shape.inhale;
    // Independent pauses between self-contained gestures. The entire
    // envelope is zero at both ends so wrapping never changes the pose.
    const waitClock=time+shape.origin;
    const period=Math.floor(waitClock/shape.cadence);
    const u=waitClock-period*shape.cadence;
    const index=(period+shape.sequence)&3;
    const allow=waiting*(1-.84*smooth(.25,.69,Math.abs(look)));
    const freeSide=prop?1:-1;
    // A straw brim or helmet obstructs a forehead wipe. Uniformed guards
    // and farmers look out along their route instead of reaching through it.
    const adjust=allow*(index===0?envelope(u,.24,1.08,2.04,2.94):0);
    const wipe=allow*(index===1&&!tool?envelope(u,.31,1.14,1.84,2.73):0);
    const greet=allow*(index===2?envelope(u,.24,.99,1.87,2.52):0);
    const watchRoad=allow*(index===3||index===1&&tool?envelope(u,.21,1.08,3.35,4.35):0);
    const brush=smooth(1.11,1.9,u);
    const adjusting=adjust+wipe+greet+watchRoad;
    const gazeCue=allow*(index===0?envelope(u,.02,.616,2.2,3.15):
      index===2?envelope(u,.03,.48,1.94,2.64):0);
    const lookCycle=(clock*shape.turnRate+.37*sin(.47*clock))/4.77;
    const glancePhase=lookCycle-Math.floor(lookCycle);
    const glanceSign=(Math.floor(lookCycle)&1?-1:1)*shape.habit;
    const attention=(waiting+.42*watch+.22*talk+.13*rest)*(1-.89*adjusting)*
      (1-smooth(.13,.6,Math.abs(look)));
    const neckTurn=attention*glanceSign*envelope(glancePhase,.224,.324,.526,.664);
    const fixation=attention*glanceSign*envelope(glancePhase,.174,.208,.521,.574);
    const pulse=clock*style[3]+.237*sin(.739*clock);
    const rhythm=.5+.5*sin(pulse),beat=.5+.5*sin(2.46*clock+.39),nod=sin(clock*5.77);
    const slope=walk*(.023+shape.stoop)+run*(.135+shape.stoop),fold=work*(style[0]+(farmer?.224:child?.08:.012)*rhythm)+
      cower*.52+rest*.155+bow*(.335+.189*beat)+adjust*.051;
    const armSwing=cos(phase-shape.armLag),shift=sin(phase);
    out.fill(0);out[0]=out[5]=out[10]=out[15]=1;
    const strideA=foot(phase,walk,run,shape,-1),strideB=foot(phase+PI,walk,run,shape,1);
    // The hips settle at contact and rise over the supporting foot. Keep
    // both legs within reach during long strides, crouches and transitions.
    const settle=shape.habit*Math.tanh(2.24*sin(clock*.597+.24*sin(clock*.832)));
    const balance=(waiting+.59*talk+.41*rest+.34*watch+.36*work)*settle;
    const transfer=shape.sway*(balance*1.28-go*shift)+watchRoad*freeSide*.014;
    const stance=shape.stance*(1-.38*run);
    const dip=rest*(.182+.009*breath)+cower*(.208+.046*rhythm)+
      work*(farmer?.022+.028*rhythm:child?.026*rhythm:.003)+bow*.024+
      waiting*(.003+.004*(1-settle*settle))+.005*watchRoad;
    const stagger=shape.stagger*(waiting+.82*talk+.6*watch+.63*work+.51*wave);
    const hipZ=-dip*.591, ankleA=strideA[0]-stagger,ankleB=strideB[0]+stagger;
    const reach=(z,lift,side)=>.092+lift+sqrt(max(.05,.737**2-(z-hipZ)**2-(side*stance-transfer)**2));
    const hipY=min(.828-dip-.011*go+.009*shift*shift*go,
      reach(ankleA,strideA[1],-1),reach(ankleB,strideB[1],1));
    leg(out,0,hipY,hipZ,ankleA,strideA[1],h,b,transfer,stance);
    leg(out,1,hipY,hipZ,ankleB,strideB[1],h,b,transfer,stance);
    out[240]=h;out[241]=b;out[242]=go;
    // The integral part is the legacy long-tool flag. The fractional bit
    // selects a wider eyelid motion in the shared vertex/shadow program.
    out[243]=(tool?1:0)+(options?.style==='anime'?.25:0);
    out[250]=.56*walk+run;
    out[251]=tool||job==='sailor'||child?.604:job==='weaver'||job==='monk'?.169:.297;
    out[252]=.832-hipY;out[253]=breath;
    const yaw=-armSwing*(.102*walk+.187*run)*shape.reach+talk*.064*sin(clock*3.14)+.108*wave-.155*point+
      work*style[2]*sin(pulse+.31)+.027*idle*sin(clock*.872)+.052*balance+.046*neckTurn+
      freeSide*(-.084*greet-.063*adjust+.115*watchRoad);
    const turn=clamp(look,-.85,.85);
    const lean=.022*tilt+go*shift*.022+.041*balance+idle*.009*sin(clock*.949)-.053*wave-.045*point+
      freeSide*(.027*adjust-.078*wipe-.049*greet+.04*watchRoad);
    const pitch=slope+fold+.024*age+shape.stoop*(waiting+.45*talk)-.010*idle*breath;
    joint(out,13,0,0,0,0,0,0,0,transfer*h,(hipY-.832)*h,hipZ*h);
    joint(out,1,13,0,.929*h,0,pitch,yaw+.19*turn,lean,0,h*.0044*breath,0);
    const curious=idle*(.024+.025*watch)*(sin(clock*1.24)+.32*sin(clock*3.26));
    const headPitch=-.64*slope-.27*fold+style[1]*work+.168*cower+.131*rest+.055*bow+
      .032*talk*nod+.018*idle*sin(1.4*clock+.7)-.033*help+.301*adjust+.066*gazeCue*(index===0?1:-.52)
      +.055*greet*sin(6.2*u)-.074*wipe;
    const glance=guard?.42*sin(pulse-.09):prop?-.086+.07*sin(pulse+.52):child?.25*sin(pulse):.122;
    const attentionYaw=neckTurn*(.214+.063*shape.habit)+freeSide*(.33*watchRoad-.09*adjust+.078*greet);
    joint(out,2,1,0,1.435*h,-.013*h,headPitch,.79*turn+curious-.657*yaw+.32*watch*sin(clock*.94)+work*glance+attentionYaw,
      -.65*lean+.018*idle*sin(clock*.793)+.054*talk*sin(clock*1.76)+.046*wipe*freeSide);
    for(let i=0;i<2;i++){
      const s=i?1:-1, gripping=i===1&&tool, carry=i===0&&prop;
      const primary=i===(prop?1:0)?1:0;
      const speak=sin(4.042*clock+s*.785),raise=wave*primary+help*(gripping||carry?0:1),reachOut=point*primary;
      const offer=give*(gripping?.22:1);
      const bent=gripping?.0:carry?.78:1;
      const pumping=s*armSwing;
      const swing=pumping*(.294*walk+.651*run)*shape.reach*(1+shape.asymmetry*s);
      let shoulder=swing*(gripping?.114:carry?.39:1)-.032*(1-go)*sin(1.842*clock+s)
        +.013*age-(gripping?0:.072+.037*balance*s);
      let elbow=(.168+.058*beat+shape.handRest)*bent+
        (.098*walk+.791*run+.062*walk*pumping+.193*run*pumping)*bent;
      let open=s*((gripping?.003:carry?.032:-.078)+.007*breath+run*.074+.018*s*balance);
      let inward=-s*(gripping?0:.096+.041*breath),wrist=0;
      if(!gripping&&!carry){
        // Some people rest a hand close to the hip. Others carry the
        // forearm a little forward. The other hand remains independent.
        const relaxed=waiting*(1-adjusting);
        const folded=smooth(.54,.99,shape.posture);
        shoulder+=relaxed*(.045-.17*shape.relax+.059*folded);
        elbow+=relaxed*(.095*shape.relax+.54*folded);
        inward-=s*relaxed*(.152*shape.relax+.231*folded);
        open+=s*relaxed*(.066*shape.posture+.017*sin(clock*1.066+s));
        wrist+=s*relaxed*.097*(shape.posture-.33);
      }
      if(!gripping){
        shoulder+=(.18+.14*speak+.163*primary)*talk+
          .814*raise+1.27*reachOut+.821*offer+.61*cower+.27*watch+.115*rest+.272*bow;
        elbow+=(.715+.239*speak)*talk+1.467*raise+.177*reachOut+
          .665*offer+1.582*cower+.396*watch+.455*rest+1.212*bow;
        open+=s*(raise*(.97+.182*nod)+help*.1+.093*cower+.056*reachOut-.099*bow);
        inward+=-s*(.462*offer+.666*bow+.705*cower+.203*talk+.587*rest-.855*raise);
        wrist+=s*(.36*raise*sin(clock*6.11)-.197*bow-.112*cower+.042*go*sin(phase-.46));
        if(carry){
          const relaxed=max(0,1-go-work-bow-cower-give-rest-talk);
          shoulder+=.113*relaxed;
          elbow+=((job==='monk'||job==='scholar')?.69:.27+shape.carry)*relaxed+.112*walk;
          inward+=.134*relaxed;
          open-=.059;
        }
      }else{
        shoulder+=.048*watch+.113*offer+.097*rest+.213*cower;
        elbow+=.041*beat+.029*watch+.071*cower;
        open+=.023*rest+.047*cower;
      }
      if(work){
        const [lift,bend,turnIn,space]=style[4+i];
        const effort=sin(pulse+.87*s),cycle=cos(pulse+.36*s);
        const amplitude=child?.45:farmer?.142:job==='sailor'?.133:guard?.039:carry?.034:.064;
        shoulder=mix(shoulder,lift+effort*amplitude,work);
        elbow=mix(elbow,bend+(child?.21:gripping?.024:carry?.033:.105)*cycle,work);
        inward=mix(inward,-s*(turnIn+(carry?.024:.074)*effort),work);
        open=mix(open,s*(space+(child?.13:.012)*cycle),work);
        wrist=mix(wrist,-s*.043*sin(pulse*1.7),work);
      }
      if(primary&&adjusting>0){
        // Free hand only: thumb skims the lapel, pauses at the sash, then
        // releases. The elbow opens first on the lift and follows on return.
        const cuff=.17*sin(PI*adjust),arch=4*wipe*(1-wipe);
        const stroke=1-smooth(1.16,1.82,u);
        const flutter=sin((u-1.07)*8.72);
        const target=1-adjusting;
        shoulder=shoulder*target+adjust*(.716-.202*brush)+wipe*(2.116+.119*stroke)+
          greet*(.918+.055*flutter)-.197*watchRoad+.13*arch;
        elbow=elbow*target+adjust*(1.61-.498*brush)+wipe*(1.228-.194*stroke)+
          greet*(1.98-.082*flutter)+1.48*watchRoad+.173*arch+cuff;
        open=open*target+s*(adjust*(-.214+.097*brush)+wipe*(.178+.313*stroke)+
          greet*(.327+.071*flutter)+.668*watchRoad+.208*arch);
        inward=inward*target-s*(adjust*(1.248+.227*brush)+wipe*(.684-.117*stroke)-
          greet*(.321+.213*flutter)+1.193*watchRoad);
        wrist=wrist*target+s*(.04*adjust+.011*wipe+.139*greet*flutter+.032*watchRoad);
      }
      const shoulderX=.207*h*b*s;
      joint(out,3+i,1,shoulderX,1.27*h,0,-shoulder,0,open);
      joint(out,5+i,3+i,s*(gripping?.287:.291)*h*b,(gripping?1.123:1.056)*h,gripping?.042*h:.008*h,-elbow,inward,wrist);
    }
    if(prop){
      // Rolls rotate from a tucked position to a cross-body reading or
      // unfolding position. Bags, beads and line hang under gravity.
      const px=-.272*b*h,py=.78*h,pz=.079*h,m=5*16;
      const at=k=>out[m+k]*px+out[m+4+k]*py+out[m+8+k]*pz+out[m+12+k];
      const spread=job==='weaver'||job==='scholar'||job==='merchant';
      const use=work+.64*give+.34*bow+.14*talk;
      const yaw=spread?.728+use*.782:.111*sin(clock*.783);
      const slope=job==='merchant'?.28-.649*use:spread?-.312+.259*use:0;
      joint(out,14,0,px,py,pz,slope,yaw,.061*work*sin(pulse),
        at(0)-px,at(1)-py,at(2)-pz);
    }
    if(tool){
      // The implement rotates around the actual grip, independently of the
      // forearm. Limit its attitude to avoid dragging the handle into the road.
      const px=.333*b*h,py=.953*h,pz=.184*h,m=6*16;
      const moved=k=>out[m+k]*px+out[m+4+k]*py+out[m+8+k]*pz+out[m+12+k];
      const x=moved(0),y=moved(1),z=moved(2);
      const aim=(farmer?work*(1.04+1.2*rhythm):.13*watch)+.17*go+.167*bow+.201*cower;
      const tilt=max(aim,Math.acos(clamp((y/h-.019)/.944,0,1)));
      const axis=farmer?-.132:.033;
      joint(out,14,0,px,py,pz,tilt,0,axis,x-px,y-py,z-pz);
    }
    // All parent transforms have finished using the identity. Reuse its
    // uniform slot for the small, continuous eye, mouth and hand gestures.
    const interval=3.89+.41*tilt;
    const blinkClock=clock+.17*sin(.79*clock);
    const blink=Math.abs(blinkClock-interval*Math.round(blinkClock/interval));
    const lid=max(0,1-blink/.117);
    const syllable=sin(16.33*clock+.87*sin(4.13*clock))*.37+.47+.19*sin(9.03*clock);
    out[0]=lid*lid*(3-2*lid);
    out[1]=clamp(syllable,0,1)*(talk+.81*help+.44*wave+.26*point+.19*give);
    out[2]=shape.chin;out[3]=shape.eyeBias;
    out[4]=shape.eyeX;out[5]=shape.eyeW;out[6]=shape.eyeY;out[7]=shape.faceLength;
    out[8]=shape.mouthW;out[9]=freeSide;
    out[10]=point+shape.handCurl*(waiting*(1-adjusting)+go)+.53*adjust+.39*watchRoad;
    out[11]=wave+.74*help+.94*greet;
    out[12]=shape.lipSlope;out[13]=shape.mouthHeight;out[14]=shape.smirk;
    out[15]=clamp(.00177*turn+.00117*fixation-.00071*neckTurn+
      .00024*sin(clock*2.98)+.00038*watchRoad*freeSide,-.00171,.00171);
    return out;
  }
  pose.actions=Object.freeze(poses);
  return pose;
})();
