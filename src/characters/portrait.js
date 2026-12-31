'use strict';
// First-person conversation LOD. Anatomical features, sewing, and hair
// are generated from the character seed, without image or model files.
// Material codes shared with the renderer: 0 matte, 1 skin, 2 hair,
// 3 eye, 4 lips, 5 metal, 6 silk, 7 ink. All dimensions are in local metres.
// The same seed selects proportions and wardrobe at both distances.
function buildPortrait(g,job,era,seed,phase=null,pose={}) {
  g.material=0;
  g.uvFace=null;
  if(phase!=null) return buildPerson(g,job,era,seed,phase);
  const child=job==='child', guard=job==='guard', monk=job==='monk',
    farmer=job==='farmer', weaver=job==='weaver', merchant=job==='merchant',
    healer=job==='healer', sailor=job==='sailor', scholar=job==='scholar';
  const anime=pose?.style==='anime';
  const traits=portraitTraits(job,seed,era,pose?.age,anime?'anime':undefined);
  const {age,female,maturity,tall,breadth,skin:baseSkin,hair,wardrobe,archetype,
    wide,jawRatio,eyeX,eyeY,eyeH,eyeW,tilt,nose,beard,chin,faceLength,chinWidth}=traits;
  const soft=anime&&female&&!child;
  const {cloth,band,skirt,accent,trouser}=wardrobe;
  const {pick}=figureTools(g,job+'-'+seed,tall,breadth);
  const grooming=anime?illustratedHairPlan(job,era,traits):null;
  const dark='#28252a',linen='#e7d8b4', leather='#654032', gold='#d7a451';
  const {sin,cos,abs,sqrt,exp,pow,max,min,PI,hypot}=Math, turn=2*PI;
  const fabric=(weaver||merchant||scholar||era==='myth')?6:0;
  // Gaussian influences below 0.000006 are smaller than a screen-space
  // fraction of a pore. Most samples lie outside the local feature.
  const bell=(x,w)=>{const r=x/w,t=r*r;return t>12?0:exp(-t)};
  const sq=x=>x*x;
  const mix=(a,b,t)=>a+(b-a)*t, cut=(x,l=0,h=1)=>max(l,min(h,x));
  const smooth=(a,b,x)=>{const t=cut((x-a)/(b-a));return t*t*(3-2*t)};
  // A rig retains even fully occluded patches, in exactly the same
  // vertex order. Its UVs are anchored to the neutral pose, so the GPU
  // only needs position and normal deltas per expression.
  const rig=pose?.rig===true;
  // Optional per-character index chart for GPU morph targets. Shared
  // lattice vertices retain one code. Zero denotes rigid geometry.
  const ids=rig&&Array.isArray(g.morphIds)?g.morphIds:null;
  // Expression layers reuse the bind mesh's material and UV buffers.
  // A blink or saccade affects only the two paired eye assemblies.
  const delta=rig&&g.faceSample,eyesOnly=delta&&g.eyesOnly;
  let eyePatch=false;
  let morphing=false,nextId=1,sharp=false,splitColumns=0;
  const blink=cut(+pose?.blink||0), speak=cut(+pose?.speak||0);
  const restingSmile=(weaver? .274:child? .19:healer? .083:0)+(anime?(child? .142:female? .077:.018):0);
  const smile=cut((+pose?.smile||0)+restingSmile,-1,1),browPose=cut(+pose?.brow||0,-1,1);
  const gazeX=cut(+pose?.gazeX||0,-1,1),gazeY=cut(+pose?.gazeY||0,-1,1);
  const delight=max(0,smile);
  const vec=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
  const unit=v=>{const d=1/(sqrt(v[0]*v[0]+v[1]*v[1]+v[2]*v[2])||1);return [v[0]*d,v[1]*d,v[2]*d]};
  const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
  // Low-frequency shape variations move skin, brows, hair and all facial
  // attachments together. This keeps eyelids and the cornea registered.
  const morph=figureTools(g,'shape/'+seed+'/'+job,1).rand;
  const shape=()=>2*morph()-1;
  const youth=child||age<26;
  // Transform the entire head, including hats, around the chin. This keeps
  // the eye, tear duct, brow, strands and muscle poses in the same space.
  let headSpace=false;
  const templeSpan=.017*shape()+(archetype==='heart'? .025:archetype==='diamond'?-.024:0);
  const templeHeight=.0022*shape();
  const lowFace=.044*shape()+(monk||guard? .029:child? .031:female?-.016:0);
  const lowerBreadth=.026*shape()+(guard? .015:merchant? .012:0);
  const angleBias=.00138*shape(),skew=.00091*shape(),chinHeight=.00143*shape();
  const lowerNeck=monk?1.003:female||child? .965:.988;
  const shoulderSet=(monk? .092:female? .082:guard? .024:.058)+.012*shape();
  const pt=([x,y,z])=>{
    if(y>1.13){
      const ax=abs(x);
      const shoulder=ax>.066&&y<1.52?bell(y-1.29,.109)*smooth(.066,.18,ax)*(1-smooth(.298,.329,ax)):0;
      x*=1-shoulder*shoulderSet;
      y-=shoulder*(monk? .014:.0095);
      if(y>1.36&&ax<.18){
        const h=y-chin, extent=1-smooth(.12,.18,ax);
        const jaw=bell(h-.038,.044), lip=bell(h-.051,.044);
        const upper=bell(h-.147,.084), skull=bell(h-.19,.054);
        const cheek=bell(h-.073,.047), neck=bell(h+.023,.047);
        const slope=extent*cut(x/.073,-1,1);
        y+=extent*(chinHeight*jaw+templeHeight*upper+.55*templeHeight*skull)+skew*slope*lip;
        x*=1+extent*((lowerNeck-1)*neck+lowerBreadth*jaw+lowFace*.42*cheek+templeSpan*upper);
        x+=angleBias*jaw*extent+skew*upper;
        z+=extent*lowFace*.017*jaw;
      }
    }
    if(headSpace)y=chin+(y-chin)*faceLength;
    return [x*breadth*tall,y*tall,z*tall];
  };
  // Parts are defined in the builder, never inferred from a colour or
  // from an approximate screen-space location. Pivots undergo the same
  // anatomical transform as the first sample of each strand.
  function suspend(kind,anchor){
    if(!rig||!g.data)return ()=>{};
    const first=g.data.length/9,pivot=pt(anchor);
    return ()=>{
      g.pendants??=[];
      g.pendants.push([first,g.data.length/9,...pivot,kind])
    }
  }
  // Accessory details must use the same anatomical transform as their host.
  const tri=(a,b,c,col)=>{
    if(delta){g.skipped+=3;return}
    if(ids)ids.push(0,0,0);
    g.tri(pt(a),pt(b),pt(c),col);
  };
  const quad=(a,b,c,d,col)=>{tri(a,b,c,col);tri(a,c,d,col)};
  const blend=(a,b,k)=>{
    if(delta)return a;
    const A=parseInt(a.slice(1),16),B=parseInt(b.slice(1),16);
    const r=Math.round(mix(A>>16,B>>16,k)),g=Math.round(mix(A>>8&255,B>>8&255,k)),b2=Math.round(mix(A&255,B&255,k));
    return '#'+(0x1000000+(r<<16)+(g<<8)+b2).toString(16).slice(1);
  };
  const shade=(col,t)=>blend(col,t>0?'#fff1cd':'#180f14',abs(t));
  // Preserve the palette chosen at the other LODs, gently compensating
  // for the additional diffuse scatter used in the portrait shader.
  const skin=anime?blend(baseSkin,'#f6d3bf',child? .066:female? .037:.013):
    blend(shade(baseSkin,baseSkin==='#ebbe97'?-.067:-.026),'#b56756',.037);
  const warm=blend(skin,'#be6250',.15);
  // Parametric patches with shared normals and seam wrap. Normal directions
  // are derived after scaling, including the nonuniform breadth of the body.
  // Faces can carry a chart independent of the camera and body transform.
  // Face, lips, irises and swept hair opt in. Cloth, brows and sclera
  // keep the renderer's default chart.
  let faceUV=false,hairUV=false;
  function surface(w,h,at,mat,wrap=false,flip=false,colored=false,relax=null) {
    const cols=wrap?w:w+1, count=cols*(h+1);
    const split=rig&&morphing&&sharp;
    const baseId=(ids||delta)&&morphing?nextId:0;
    const sharedCols=cols-2*splitColumns;
    if(baseId&&!split)nextId+=sharedCols*(h+1);
    if(delta&&!splitColumns&&(!morphing||eyesOnly&&!eyePatch)){
      // Preserve the corner count and sample addresses even when the
      // corresponding delta pixels are all zero. Only eyelids split columns.
      if(split)nextId+=6*w*h;
      g.skipped+=6*w*h;
      return;
    }
    if(delta)colored=false;
    const cornerId=k=>{
      if(!baseId)return 0;
      if(split)return nextId++;
      if(!splitColumns)return baseId+k;
      const col=k%cols;
      if(col<splitColumns||col>=cols-splitColumns)return nextId++;
      return baseId+Math.floor(k/cols)*sharedCols+col-splitColumns;
    };
    const points=new Array(count),normals=new Array(count),tints=colored?new Array(count):null;
    const facial=faceUV&&g.material===1, atlas=!delta&&(facial||hairUV||g.material===3||g.material===4);
    const tex=atlas?new Array(count):null;
    for(let j=0,k=0;j<=h;j++)for(let i=0;i<cols;i++,k++){
      const v=at(i/w,j/h,j);
      points[k]=pt(v);
      if(colored)tints[k]=v[3];
      if(atlas) {
        if(v.length>=6)tex[k]=[cut(v[4]),cut(v[5])];
        else if(facial&&v[4]!==false)tex[k]=[cut(.5+v[0]/.19),cut((v[1]-chin+.015)/.277)];
      }
    }
    for(let j=0;j<=h;j++)for(let i=0;i<cols;i++) {
      const a=j*cols,b=a+i;
      const tangent=vec(points[a+(wrap?(i+1)%w:min(i+1,w))],points[a+(wrap?(i+w-1)%w:max(0,i-1))]);
      const rise=vec(points[b+(j<h?cols:0)],points[b-(j?cols:0)]);
      const natural=unit(flip?cross(rise,tangent):cross(tangent,rise));
      normals[b]=relax?relax(natural,i/w,j/h):natural;
    }
    const face=(a,b,c,color)=>{
      if(flip)[b,c]=[c,b];
      if(ids){
        // At a lip return, a corneal rim or a combed beard the crease
        // can be hard in one expression and smooth in another. Split
        // corners in every pose, never in response to a moving normal.
        ids.push(cornerId(a),cornerId(b),cornerId(c));
      }
      const A=points[a],B=points[b],C=points[c];
      if(atlas)g.uvFace=tex[a]&&tex[b]&&tex[c]?
        [tex[a][0],tex[a][1],tex[b][0],tex[b][1],tex[c][0],tex[c][1]]:null;
      if(!delta && !g.smoothTri && !g.shadedTri){g.tri(A,B,C,color);return}
      const abx=B[0]-A[0],aby=B[1]-A[1],abz=B[2]-A[2];
      const acx=C[0]-A[0],acy=C[1]-A[1],acz=C[2]-A[2];
      const fac=[aby*acz-abz*acy,abz*acx-abx*acz,abx*acy-aby*acx];
      let na=normals[a],nb=normals[b],nc=normals[c];
      if(dot(na,fac)<=0)na=unit(fac);
      if(dot(nb,fac)<=0)nb=unit(fac);
      if(dot(nc,fac)<=0)nc=unit(fac);
      if(delta){
        delta(cornerId(a),A,na);delta(cornerId(b),B,nb);delta(cornerId(c),C,nc);
      }else if(colored && g.shadedTri)g.shadedTri(A,B,C,tints[a],tints[b],tints[c],na,nb,nc);
      else if(g.smoothTri)g.smoothTri(A,B,C,color,na,nb,nc);
      else g.shadedTri(A,B,C,color,color,color,na,nb,nc);
    };
    for(let j=0;j<h;j++)for(let i=0;i<w;i++){
      const a=j*cols+i,b=j*cols+(i+1)%cols;
      const color=delta?null:colored?tints[a]:typeof mat==='string'?mat:mat((i+.5)/w,(j+.5)/h,j);
      face(a,b,b+cols,color);face(a,b+cols,a+cols,color);
    }
    if(atlas)g.uvFace=null;
  }
  // Pigment applied per vertex for baked-in occlusion, blush and fabric wear.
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
    surface(n,m,(u,v)=>{
      const a=u*turn,b=(v-.5)*(PI-.05),dx=w*sin(a)*cos(b),dy=h*sin(b);
      return [x+dx*cos(tilt)-dy*sin(tilt),y+dy*cos(tilt)+dx*sin(tilt),z+d*cos(a)*cos(b)];
    },c,true);
  }
  // Tubes use a consistent cross section along an arbitrary axis.
  function tube(a,b,r1,r2,c,n=7) {
    const T=unit(vec(b,a)),X=unit(cross(T,abs(T[2])>.94?[0,1,0]:[0,0,1])),Z=cross(X,T);
    surface(n,1,(u,v)=>a.map((x,i)=>mix(x,b[i],v)+mix(r1,r2,v)*(sin(u*turn)*X[i]+cos(u*turn)*Z[i])),c,true);
  }
  // A C1 sweep over knuckles and fingertips. One local frame is reused
  // across every bend, so a curled finger never breaks into floating tubes.
  function digit(rows,axis,nail=true){
    const sample=f=>{
      const i=min(rows.length-2,Math.floor(f)),t=f-i;
      const a=rows[i],b=rows[i+1],c=rows[max(0,i-1)],d=rows[min(i+2,rows.length-1)];
      return a.map((p,k)=>mix(p,b[k],t*t*(3-2*t))+
        .5*t*(1-t)*((1-t)*(b[k]-c[k])-t*(d[k]-p)));
    };
    const m=rows.length-1;
    paint(9,m*3,(u,v)=>{
      const t=v*m,p=sample(t);
      const T=unit(vec(sample(min(m,t+.028)),sample(max(0,t-.028))));
      const X=unit(cross(T,axis)),Z=cross(X,T);
      const a=turn*u,r=max(.0006,p[3]),fold=pow(abs(cos(PI*t)),15);
      const skinTone=blend(skin,warm,.34+.45*v+.13*fold);
      const bed=nail?smooth(.579,.759,v)*(1-smooth(.891,.995,v))*smooth(.541,.874,cos(a)):0;
      const q=T.map((_,j)=>p[j]+r*(X[j]*sin(a)+Z[j]*cos(a)));
      return [...q,blend(shade(skinTone,-.036*fold),'#e9bc9b',.425*bed)];
    },true);
  }
  const short=farmer||sailor||child||guard;
  for(const s of [-1,1]){
    const x=s*.102;
    lathe([[0,.049,.124,x,.042],[.008,.058,.135,x,.042],[.021,.059,.136,x,.043,0,dark],
      [.043,.057,.129,x,.043],[.063,.054,.122,x,.043],[.086,.051,.092,x,.02],
      [.107,.05,.068,x,-.002],[.112,.043,.057,x,-.002]],'#52392a',14);
    lathe([[.088,.047,.059,x,0,0,'#9a8b72'],[.159,.052,.061,x,0,0,'#82715b'],
      [.174,.054,.065,x,.001,0,'#9a8b72'],[.219,.06,.067,x,.004,0,trouser],
      [.24,.078,.084,x,0,.006],[.288,.072,.078,x,0,.004],[.408,.081,.094,x,.015,.006],
      [.458,.077,.085,x,.018,.005],[.54,.081,.095,x,.011,.006],[.825,.096,.1,x*.8,0,.002]],trouser,14,5);
    // Raised toe seam.
    surface(10,1,(u,v)=>{
      const a=(u-.5)*2.48;
      return [x+sin(a)*.058,.047+v*.006+.011*cos(a),.044+cos(a)*.127];
    },'#89765c');
  }
  const hem=short? .604:weaver||monk? .169:.297, flare=short? .233:.274, hemDepth=short? .157:.192;
  const lower=[[hem,flare,hemDepth,0,.007,.022,band],[hem+.013,flare+.002,hemDepth,0,.007,.022,shade(band,.12)],
    [hem+.021,flare,hemDepth,0,.007,.022,band],[hem+.04,flare-.003,hemDepth-.002,0,.007,.021],
    [mix(hem,.859,.4),mix(flare,.212,.38),mix(hemDepth,.136,.4),0,.005,.016],
    [mix(hem,.859,.7),mix(flare,.211,.7),mix(hemDepth,.136,.7),0,.003,.009],
    [.851,.208,.137,0,0,.007],[.924,.171,.117,0,0,.006]];
  g.material=fabric;
  lathe(lower,skirt,42,12,1.4);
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
    // Continue the satchel strap over the shoulder cap and onto the back.
    // A projected strip alone ends at a straight floating edge.
    const strap=(u,t)=>{
      const edge=(u-.5)*radius;
      const swell=.00128*sin(u*PI)+.00105*bell(abs(u-.5)-.361,.057);
      const x=mix(start,end,t)+edge+.0057*sin(t*PI),y=mix(from,to,t);
      return [x,y,front(chest,x,y)+offset+swell];
    };
    const bands=u=>u<.11||u>.89?shade(c,-.24):u<.24||u>.76?shade(c,.086):c;
    surface(8,30,strap,bands,false,true);
    surface(8,12,(u,v)=>{
      const [x,y,z]=strap(u,0);
      const a=v*PI*.97,dist=.0093*sin(a);
      return [x+dist,y+(.046-.0133*u)*sin(a)-.012*v*v,z*cos(a)-.0067*v];
    },bands);
  }
  // A low curve below the jaw flows into the upper trapezius. Shallow
  // diagonal ridges from the ear to sternum suggest neck tendons.
  g.material=1;
  const neck=female? .929:child? .946:monk? .981:.993;
  const throat=[[1.32,.106,.068,0,-.007],[1.353,.078,.061,0,-.008],
    [1.371,.061,.056,0,-.008],[1.385,.054,.053,0,-.008],
    [1.399,.051,.052,0,-.009],[1.412,.05,.052,0,-.01],
    [1.426,.05,.053,0,-.012],[1.441,.053,.056,0,-.013],
    [1.456,.055,.058,0,-.013],[1.472,.057,.06,0,-.015],[1.52,.056,.063,0,-.017]];
  // Shade relative to this person's chin, not a fixed adult height. The
  // transition follows the underside of the jaw as it swings forward.
  const jawY=chin-.0109*speak;
  morphing=true;
  const rings=[1.32,1.346,1.353,1.363,1.371,1.378,1.385,1.391,1.398,1.404,1.409,
    1.414,1.419,1.424,1.43,1.436,1.442,1.449,1.456,1.464,1.472,1.486,1.5,1.52];
  paint(48,rings.length-1,(u,v,i)=>{
    const [y,w,d,,z]=section(throat,rings[i]),a=(u-.5)*turn;
    const normal=cos(a),lateral=abs(sin(a));
    const path=.386+.734*smooth(1.358,1.455,y);
    const tendon=bell(abs(a)-path,.183)*bell(y-1.411,.052);
    const hollow=bell(a,.494)*bell(y-1.372,.021);
    const larynx=bell(a,.27)*bell(y-1.401,.011)*(female||child? .00111:.00248);
    const sling=bell(abs(a)-path-.21,.26)*bell(y-1.409,.041);
    const sculpt=.00193*tendon-.00219*hollow-.00124*sling+larynx;
    const contact=jawY+.0074+.0221*lateral*lateral;
    const under=bell(y-contact,.034)*(.58+.42*normal);
    const side=.044*sling+.038*bell(abs(a)-1.392,.416)*bell(y-1.399,.056);
    const skinFold=.036*bell(y-1.387+.0018*normal,.0029)*bell(a,.81);
    const shadeY=.076*bell(y-1.373+.014*normal,.012)+.154*under+.054*hollow;
    const tone=blend(skin,'#874f41',.126*under+.039*side);
    return [(w*neck+sculpt)*sin(a),y,(d+sculpt)*normal+z,
      shade(tone,.039*tendon-shadeY-side-skinFold-.018)];
  },true);
  morphing=false;
  g.material=fabric;
  // The over-robe and both lapels share a single continuous mesh from
  // the breast to the throat, including all seams visible from above.
  const lapels=[.911,.945,.982,1.007,1.038,1.065,1.1,1.129,1.157,1.184,
    1.213,1.239,1.262,1.285,1.303,1.313,1.326,1.337,1.345,1.352,1.361,1.37,1.377,1.381,1.384];
  const back=shade(linen,-.13), trim=shade(band,-.23);
  function shoulder(t,side,j) {
    const y=lapels[j], [,w,d,,z=0]=section(chest,y);
    const upper=cut((y-1.157)/.207);
    const edge=.0018+.0489*upper**1.143+.0067*sin(upper*PI);
    const inner=min(.768*w,edge), outer=min(.91*w,inner+.041);
    const center=t<=.25?inner*t*4:t<=.5?mix(inner,outer,t*4-1):0;
    const a=t<=.5?Math.asin(center/w):mix(Math.asin(outer/w),PI,t*2-1);
    const x=sin(a)*w;
    const seam=cut((y-1.13)/.04);
    const arch=(t>=.25&&t<=.5)?
      (.0031*sin((t-.25)*4*PI)+.00142*bell(t-.322,.029)+.00106*bell(t-.461,.018))*seam:0;
    const wrapFold=seam*(.0017*bell(y-(1.303-.43*x*side),.009)-.0012*bell(y-(1.31-.43*x*side),.009))*(1-smooth(.16,.27,t));
    const folds=(.00334*sin(a*8+vCurve(y,side))+.00193*cos(a*13-9*y))*
      (1-smooth(1.262,1.369,y))*smooth(.44,.7,t)*(1-smooth(.89,1,t));
    const drape=x+.04*side*cos(y*8)+.45*(y-1.23);
    const wrinkle=.0026*bell(drape-.128,.023)*sin(drape*147)*smooth(.36,.58,t)*bell(y-1.239,.121)*(1-smooth(.89,1,t));
    const lining=bell(t-.207,.077)*bell(y-1.295,.089)*(.00152*sin(y*74-side*.48)+.00097);
    const gravity=.00387*bell(y-1.173,.128)*bell(t-.593,.098)*sin(34*y+17*t+side);
    const tend=arch+folds+wrinkle+wrapFold+lining+gravity;
    const opening=(female? .029:.027)*(1-smooth(.009,.529,t))*smooth(1.279,1.396,y);
    return [side*(w+tend)*sin(a),y-opening,z+(d+tend)*cos(a)];
  }
  function vCurve(y,side){return 22*(y-1.237)*(y-1.237)+side*4.7*y}
  const stitch=blend(band,linen,.477);
  function lapelBand(u){
    if(u<.25)return linen;
    if(u<.375)return shade(linen,-.15);
    if(u<.75)return band;
    if(u<.875)return trim;
    return cloth;
  }
  for(const side of [-1,1]){
    surface(40,lapels.length-1,(u,v,j)=>shoulder(u,side,j),(u,v,j)=>{
      if(lapels[j]<1.157)return cloth;
      if(u<.25)return back;
      return lapelBand((u-.25)*4);
    },false,side<0);
    // Piping and short running stitches sit on the same pattern pieces.
    paint(3,16,(u,v,j)=>{
      const r=.0071*(u-.5),q=shoulder(.424+r,side,j+8);
      return [q[0],q[1],q[2]+.00092+.00059*sin(PI*u),shade(stitch,.026*sin(PI*u))];
    },false,side<0);
    for(let k=0;k<26;k++){
      const j=8+Math.floor(k/2),t=(k%2)/2;
      const a=shoulder(.385,side,j),b=shoulder(.385,side,j+1);
      const st=(f,r)=>[mix(a[0],b[0],f)+r,mix(a[1],b[1],f),mix(a[2],b[2],f)+.00122];
      quad(st(t,-.00038),st(t,.00038),st(t+.28,.00038),st(t+.28,-.00038),shade(band,.34));
    }
  }
  // Turn the pale inner robe around the throat. Its rim is sampled from
  // the same sections as the neck, with a lower curved opening in front
  // and a folded return to the nape; no exposed cut edge at the clavicle.
  const collar=(a,v)=>{
    const f=cos(a),t=sin(a),drop=(female? .028:.024)*pow(max(0,f),1.44);
    const top=1.3861-drop+.0015*sin(a*2+.56);
    const y=top-.019*(1-v);
    const [,w,d,,z]=section(throat,y);
    const add=-.00119+.0059*smooth(.038,.586,v)+.00091*bell(v-.838,.084)-.0058*smooth(.91,1,v);
    return [(w*neck+add)*t,y,z+(d+add)*f];
  };
  paint(60,8,(u,v)=>{
    const a=turn*u;
    const tint=shade(linen,-.086-.109*bell(v-.69,.108)-.056*smooth(.871,1,v)+.039*bell(v-.86,.104));
    return [...collar(a,v),tint];
  },true);
  if(!guard){
    // Continue both lapels from their exact upper pattern edges. The short
    // inner flap turns underneath the long right-hand overlap at the chest.
    const flap=(u,v,outer)=>{
      const start=shoulder(.25+.25*u,outer?1:-1,8);
      const y=mix(1.157,outer? .965:1.124,v);
      const x=outer?mix(start[0],-.138+.035*u,v)+.012*sin(v*PI):mix(start[0],-.021-.004*u,v);
      const swell=.00223*sin(u*PI)+.00116*bell(u-.25,.103);
      const d=front(chest,x,y)+swell+(outer? .00461:.00134)-.0019*pow(v,5);
      return [x,y,mix(start[2],d,smooth(0,.122,v))];
    };
    for(const outer of [false,true]){
      surface(10,outer?17:7,(u,v)=>flap(u,v,outer),lapelBand,false,outer);
      surface(2,outer?17:7,(u,v)=>{
        const p=flap(.694+(u-.5)*.024,v,outer);
        p[2]+=.0009+.00037*sin(PI*u);return p;
      },stitch,false,outer);
    }
  }
  g.material=0;
  lathe([[.909,.175,.127,0,0,0,shade(leather,-.21)],[.921,.181,.129],[.971,.187,.132],
    [.982,.184,.131]],leather,28);
  g.material=guard||merchant?5:fabric;
  egg(.014,.947,.13,.042,.027,.012,guard||merchant?gold:band,12,5);
  for(const s of [-1,1]) {
    g.material=fabric;
    surface(3,10,(u,v)=>{
      const y=.923-.227*v, x=.017+s*(.011+.048*v)+(u-.5)*.034;
      return [x,y,front(lower,x,y)+.024+.012*sin(v*4)+.003*sin(u*PI)];
    },band,false,true);
    const grasp=s>0&&(guard||farmer), bundle=s<0&&(weaver||scholar||merchant||healer||sailor||monk);
    const x=s*(grasp? .341:.283),y=grasp? .997:.826,z=grasp? .111:bundle? .079:.04;
    const sleeve=[[y,.057,.067,x,z,0,linen],[y+.026,.06,.068,x,z,.001,band],
      [y+.034,.081,.084,x,z,.003,shade(band,.14)],[y+.042,.081,.085,x,z,.003,band],
      [y+.063,.081,.085,x,z,.003],[y+.082,.079,.086,x,z,.003],
      [grasp?1.119:1.003,.089,.092,s*.291,grasp? .074:.009,.006],
      [grasp?1.145:1.077,.085,.097,s*.269,.001,.008],
      [1.22,.083,.095,s*.218,-.002,.005],[1.25,.081,.094,s*.214,0,.003],
      [1.28,.073,.089,s*.203,0,.002],[1.303,.067,.082,s*.185,0,.001],
      [1.319,.057,.071,s*.167,0],[1.329,.039,.053,s*.15,0],[1.333,.015,.016,s*.138,0]];
    // The cloth wrinkles are displacements of the sleeve itself. Following
    // the forearm in local coordinates keeps the folds attached at the elbow.
    const rows=[];
    for(let i=0;i<sleeve.length-1;i++){
      const a=sleeve[i],b=sleeve[i+1];
      const count=i<5?2:i<9?4:2;
      for(let k=0;k<count;k++){
        const f=k/count;
        rows.push([0,1,2,3,4,5].map(j=>mix(a[j]||0,b[j]||0,f)).concat(i<5?a[6]||cloth:cloth));
      }
    }
    rows.push(sleeve[sleeve.length-1]);
    paint(27,rows.length-1,(u,v,j)=>{
      const [h,w,d,cx,cz,amp=0,c=cloth]=rows[j],a=turn*u;
      const t=h-y;
      const elbow=h-1.085+.022*cos(a+s)+.012*sin(a*2);
      const wrap=bell(elbow,.054)*sin(elbow*121+s)*(.0021+.0027*sq(cos(a)));
      const cuff=.0042*bell(t-.042,.008)+.0013*bell(t-.017,.007);
      const waver=amp*(.63*sin(7*a+s+.6*v)+.37*sin(a*5-v*1.84));
      const bulge=wrap+cuff+waver;
      return [cx+(w+bulge)*sin(a),h,cz+(d+bulge)*cos(a),shade(c,.031*sin(7*a)*amp/.008-.027*bell(elbow-.014,.019))];
    },true);
    paint(27,3,(u,v)=>{
      const a=u*turn;
      return [x+sin(a)*mix(.057,.022,v),y+.0021*v,z+cos(a)*mix(.067,.029,v),shade(linen,-.32*v)];
    },true);
    g.material=1;
    // Fingers curve around the actual shaft or bundle. Gesture and prop
    // share an anchor, so wrist, sleeve and grasp stay in contact.
    const shaftX=x-.009,shaftZ=z+.11;
    const objectX=x+.022,objectY=y-.066;
    if(grasp){
      const a=shaftX,b=shaftZ;
      lathe([[y-.09,.015,.029,x,.188],[y-.078,.025,.041,x,.183],
        [y-.056,.034,.058,x,.168],[y-.031,.034,.061,x,.151],
        [y-.012,.03,.048,x,.136],[y+.015,.026,.034,x,.114]],skin,18);
      for(let k=0;k<4;k++){
        const h=y-.034-k*.0158;
        digit([[a+.022,h,b-.024,.011],[a+.026,h,b+.001,.0102],
          [a+.017,h-.002,b+.022,.0097],[a-.003,h-.003,b+.026,.0086],
          [a-.021,h-.003,b+.017,.0078],[a-.025,h-.003,b+.008,.0056],
          [a-.024,h-.003,b+.005,.0012]],[0,1,0]);
      }
      digit([[a-.017,y-.019,b-.055,.016],[a-.027,y-.026,b-.027,.0148],
        [a-.032,y-.034,b-.002,.012],[a-.028,y-.047,b+.015,.0101],
        [a-.018,y-.053,b+.024,.008],[a-.013,y-.054,b+.024,.0011]],[0,1,0]);
    }else{
      lathe([[y-.056,.011,.027,x+s*.003,z],[y-.042,.019,.038,x+s*.002,z],
        [y-.018,.024,.041,x,z],[y+.006,.024,.039,x,z],[y+.035,.025,.034,x,z-.002]],skin,16);
      for(let k=0;k<4;k++){
        const h=y-.037-.002*sin(k*1.57),z0=z+.027-.0177*k;
        const len=[.067,.075,.069,.054][k],bow=.0038*(1.4-k);
        const rows=bundle?[
          [x+s*.008,h+.009,z0,.0117],[x+s*.009,h-.018,z0,.0101],
          [x+s*.004,h-.04,z0,.0094],[x-s*.012,h-.057,z0,.0084],
          [x-s*.033,h-.059,z0,.0079],[x-s*.044,h-.05,z0,.006],
          [x-s*.045,h-.047,z0,.0012]]:[
          [x+s*.006,h+.006,z0,.0113],[x+s*.009,h-.014,z0+bow*.21,.0096],
          [x+s*.006,h-.48*len,z0+bow*.63,.0091],[x-s*.003,h-.777*len,z0+bow*.84,.0079],
          [x-s*.012,h-len,z0+bow,.0065],[x-s*.014,h-len-.005,z0+bow,.0011]];
        digit(rows,[0,0,1]);
      }
      digit([[x,y-.007,z+.024,.015],[x-s*.016,y-.022,z+.038,.013],
        [x-s*.029,y-.036,z+.046,.011],[x-s*.039,y-.046,z+.039,.0096],
        [x-s*.044,y-.048,z+.035,.0058],[x-s*.046,y-.048,z+.032,.001]],[0,0,1]);
    }
    g.material=0;
    if(grasp) {
      // Exclude the complete held tool from head shots. Its large, rigid
      // blade can otherwise cover the eyes at a three-quarter angle.
      const toolStart=rig&&g.data?g.data.length/9:-1;
      const a=shaftX,top=shaftZ+.023;
      lathe([[.009,.018,.018,a,shaftZ-.036],[1.54,.018,.018,a,shaftZ+.021],
        [1.584,.017,.017,a,top]],'#74502f',14);
      for(const i of [-1,1]){
        const h=y-.057+i*.06;
        lathe([[h,.019,.019,a,shaftZ],[h+.005,.02,.02,a,shaftZ,0,'#b78a55'],
          [h+.009,.019,.019,a,shaftZ]],leather,12);
      }
      g.material=5;
      if(guard){
        lathe([[1.485,.042,.043,a,top-.006,0,'#9b3222'],[1.563,.021,.024,a,top-.002,0,gold],
          [1.59,.023,.023,a,top],[1.639,.036,.018,a,top],[1.734,.002,.002,a,top+.003]],'#a7b3ac',14,5);
      }else{
        tube([a-.082,1.562,top+.005],[a+.082,1.562,top+.005],.017,.017,'#424641');
        quad([a-.08,1.558,top+.003],[a+.08,1.558,top+.003],[a+.101,1.486,top+.143],[a-.101,1.486,top+.143],'#555850');
      }
      if(toolStart>=0)g.toolSpan=[toolStart,g.data.length/9];
    }
    if(bundle){
      const a=objectX,b=objectY;
      if(weaver||scholar){
        g.material=weaver?6:0;
        const d=scholar? .144:.178,dye=scholar?linen:band;
        tube([a,b,z-d],[a,b,z+d],.031,.031,dye,20);
        for(const sign of [-1,1]){
          const t=z+sign*d;
          egg(a,b,t,.0316,.0316,.0031,shade(dye,-.049),15,5);
          tube([a,b,t-sign*.031],[a,b,t-sign*.022],.0324,.0324,scholar?leather:linen,18);
          egg(a,b,t+sign*.0032,.0185,.0185,.0017,shade(dye,-.23),12,4);
          egg(a,b,t+sign*.005,.0098,.0098,.0018,shade(linen,-.103),10,4);
        }
        if(weaver){
          surface(20,10,(u,v)=>{
            const h=b+.005-v*(.079+.031*sin(u*PI));
            return [a+.027+.004*sin(11*u+v*1.871)-.018*v*v,h,z+(u-.5)*.298];
          },(u,v)=>v>.9?linen:band,false,true);
        }
      }else if(merchant){
        for(let k=-3;k<=3;k++){
          const px=a+.012*sin(k*turn/7),py=b+.012*cos(k*turn/7);
          tube([px,py,z-.077],[px,py,z+.071+.005*k],.0066,.0066,'#ac8150',7);
          egg(px,py,z+.071+.005*k,.0067,.0067,.0018,'#dec38a',7,3);
        }
        for(const s of [-1,1])tube([a,b,z+s*.038],[a,b,z+s*.038+.007],.02,.02,leather,12);
      }else if(sailor){
        for(let k=0;k<3;k++)paint(6,26,(u,v)=>{
          const r=.061+.0052*cos(turn*u)+.004*sin(3*turn*v);
          return [a+.011*(k-1)+.0052*sin(turn*u),b-.056+r*cos(turn*v),
            z+r*sin(turn*v),shade('#a47e4e',.093*cos(9*turn*v+u*turn))];
        },true);
      }else if(healer){
        tube([a,b,z-.033],[a,b,z+.033],.016,.016,leather,9);
        lathe([[b-.109,.02,.019,a,z],[b-.101,.041,.036,a,z,.003],
          [b-.072,.059,.051,a,z,.005],[b-.045,.054,.044,a,z,.005],
          [b-.018,.019,.021,a,z,.002,leather],[b,.013,.016,a,z]],'#8f7247',21,9);
      }else{
        let last;
        for(let k=0;k<=18;k++){
          const a0=turn*k/18,p=[a,b-.042+.047*cos(a0),z+.032*sin(a0)];
          if(last)tube(last,p,.0017,.0017,leather,5);
          egg(...p,.007,.007,.007,'#79452c',7,4);
          last=p;
        }
      }
    }
  }
  if(anime&&guard){
    illustratedGuardCuirass(g,2,paint,egg,quad,shade);
  }else if(guard) {
    g.material=5;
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
    crossing(.112,-.175,1.323,.925,.033,.0096,monk?'#b67533':leather);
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
      lathe([[.756,.052,.032,-.177,.114],[.783,.09,.045,-.177,.114],
        [.853,.094,.052,-.177,.114,0,'#ad7041'],[.911,.087,.048,-.177,.114],
        [.934,.016,.013,-.177,.114]],'#7c4934',12);
      g.material=5;
      egg(-.177,.857,.165,.013,.015,.005,gold,7,4);
    }
  }
  // Each detail channel takes an independent branch of the identity stream.
  // A blink or a different hat never changes the person underneath.
  g.material=1;
  headSpace=true;
  morphing=true;
  const faceRng=figureTools(g,'face-'+seed,1).rand;
  const vary=()=>2*faceRng()-1;
  const lipSlope=(faceRng()-.48)*(weaver? .0021:.00363)+(guard?-.0009:monk? .00081:weaver? .00061:0);
  const cheek=traits.cheek+(child? .0038:female? .0024:.0014)+.00084*vary();
  const mouthW=traits.mouthW*(1-.112*speak+.086*smile);
  const gaze=.00024*vary()+.0039*gazeX;
  // A near target requires only a small medial iris displacement. Rotate
  // the visual axis about the globe, rather than moving the whole eye.
  const convergence=eyeX*.0116/.86;
  const closure=blink>.975?1:blink;
  // A separate stream keeps grooming and equipment stable when these
  // sub-millimetre differences between the two sides of the face change.
  const expressionSeed=figureTools(g,'landmarks/'+job+'/'+seed,1).rand;
  const signed=()=>2*expressionSeed()-1;
  const eyeCant=signed(),palpebral=signed(),orbitSkew=signed();
  const orbitalDepth=signed(),lidWeight=signed(),malarSkew=signed();
  const wingSkew=signed(),tipSkew=signed(),lipSkew=signed(),philtrumBias=signed();
  const earSkew=signed(),masseter=signed(),cheekBias=signed(),browBias=signed();
  const canthus=.996, rimSegments=40;
  const sideBias=vary(),browArch=vary(),browWidth=traits.browWidth+.74*vary(),lidFold=vary();
  const eyeBias=(soft?.00043:.00084)*vary(),smirk=(soft?.00047:.00088)*vary(),philtrum=(soft?.00091:.0014)*vary();
  const alar=((child? .0103:female? .01125:.01245)+.00119*vary()+.00072*maturity)*(anime?(child? .812:female? .769:.865):1);
  const deviation=.00152*vary(),ridge=(child? .0115:female? .0106:.0121)+.00174*vary();
  const nostril=(child? .0675:female? .0683:.0663)+.00198*vary()-.0015*maturity+
    (anime?(child? .0008:female? .00523:.001):0);
  const noseTip=nostril+.0092+.00163*vary(),tipRadius=.0102+.0017*vary()+(child? .0011:0);
  const faceFlat=(child? .71:female? .735:.774)+.061*vary()-(anime? .047:0);
  const hollow=(female? .0012:.00165)+.00077*vary()+.00073*maturity;
  const cheekX=.0437+.0042*vary(),chinZ=.00264*vary(),forehead=.00274*vary();
  const eyeDepth=(female? .00561:.00657)+.00135*vary()+.0014*maturity;
  const lipVolume=(child? .995:female?1.192:1.052)+.122*vary()-.113*maturity;
  const malar=.00365*vary()+.0017*delight-.0034*maturity;
  const broad=archetype==='round'||archetype==='square', angular=archetype==='diamond'||archetype==='heart';
  const fat=child?1:cut((broad? .68:angular? .31:.46)+.21*vary()-.34*maturity);
  const glabella=(female? .0022:.0035)+.00081*vary();
  const noseBridge=(child? .42:female? .487:.557)+.047*vary();
  const nasalDip=(child? .00052:female? .00075:.00126)+.00048*vary();
  const mouthHeight=(child? .0414:female? .043:.0424)+.00137*vary()+.0012*smile+
    (anime?(child? .0017:female? .00925:.0028):0);
  const chinDepth=(child? .00086:female? .0017:.0029)+.0014*vary();
  const foldSet=.00137*vary(),creaseBias=.00122*vary(),lipArc=.00088*vary();
  const part=.019*vary(), arch=.005*vary(),partSide=part<0?-1:1;
  const sunWear=farmer||sailor||guard? .11:.02;
  const freckles=shape()>.27&&!monk;
  const crowFeet=smooth(.31,.85,maturity);
  const browLift=.0013*shape(),bridgeWidth=1+.086*shape();
  const noseWidth=.0028*shape(), lipShape=shape();
  const cheekTone=.125*shape(), upperLipSwing=shape()*.0006;
  const artRng=figureTools(g,'brush/'+job+'/'+era+'/'+seed,1).rand;
  const lacquer=monk?'#33272c':blend(hair,'#291723',female? .501:.329);
  const oldInk=blend(lacquer,'#776864',.457*smooth(.523,.96,maturity));
  artRng(); // The first draw was reserved for the iris. Keep the facial landmarks stable.
  const irisPaint=traits.iris;
  const eyeCut=artRng()*2-1,browFlow=artRng()*2-1,faceFlow=artRng()*2-1;
  const irisR=anime?(child? .0097:female? .009:.0079)*(1-.064*maturity):.006;
  const laughLine=.00018+.00097*maturity+.00044*delight;
  const foreheadLines=maturity>.49;
  const blush=anime?blend(skin,'#de786b',child? .304:female? .253:.166):blend(skin,'#bd7964',youth? .293:.218);
  const profile=[
    [0,.0162,.020,.055],[.002,.0251,.032,.049],[.006,.0341,.044,.039],[.010,.04,.053,.031],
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
    const mandible=(jawRatio-1)*.775*bell(h-.037,.036)
      +(.008+.011*masseter+.012*fat)*bell(h-.045,.021);
    const acrossChin=(chinWidth-1)*.686*bell(h-.006,.016)
      +(.033+.007*masseter)*bell(h-.011,.012);
    const jowl=.018*maturity*bell(h-.036,.019);
    const zygoma=(angular? .012:broad? .003:-.004)*bell(h-.093,.019)
      -.011*bell(h-.112,.017);
    let width=interp(1)*wide*(1+mandible+acrossChin+jowl+zygoma),depth=interp(2);
    if(anime){
      // The chin meets the cheek in one line with a subtle angle in the
      // lower third. Adults keep the underlying cast's jaw differences.
      // Round the cheek into the jaw below the outer eye. A single
      // broad taper keeps the zygomatic arch from kinking in profile.
      const faceWidth=interp(1)*wide;
      const young=1-.387*maturity;
      const sideJaw=(jawRatio-1)*(female? .638:.746)*bell(h-.033,.047);
      const softCheek=(.0138*fat+.0038*faceFlow)*bell(h-.07,.034);
      const chinArc=.77*acrossChin+.0087*bell(h-.016,.017);
      const sides=1+sideJaw+softCheek+chinArc+jowl*.654+.006*masseter*bell(h-.041,.027);
      width=mix(width,faceWidth*sides,.968*(1-smooth(.078,.154,h)));
      width-=.00133*young*bell(h-.093,.013);
      depth-=(.00121+.00042*young)*bell(h-.046,.042);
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
    // Gentle asymmetry at the hairline. A few broader notches carry
    // most of the silhouette. Finer undulations taper near the ear.
    const knot=part*157+sideBias*1.61;
    const baby=.00076*sin(12*a+knot+.43*sin(7*a))+.00041*sin(23*a+.74)
      +.00022*sin(38*a+knot*.69)+.00016*cos(61*a+.46*knot)
      -.00107*bell(a-part*8,.084)+.00072*bell(a+.48*partSide,.117);
    const base=.056+.123*pow(cut((f+.136)/1.136),1.17)+recession+
      arch*bell(s,.65)+.0024*sq(sin(a*4.7))-.0031*bell(s-part*7,.175)*max(0,f)+
      .0038*sideBias*sin(2*a)+baby*smooth(-.013,.61,f);
    // A cut-out around the pinna keeps swept-back hair behind the ear.
    // The hairline slips behind the ear toward the nape. Avoid leaving
    // a triangular wedge of bare skin below a high horizontal hairline.
    const nape=.028*smooth(-.062,-.685,f);
    return base+(.13-base)*bell(f-.012,.265)-nape;
  };
  function sculpt(x,h) {
    if(h>.188)return 0;
    const ax=abs(x), E=ax-eyeX, hEye=h-level(x);
    const mid=x-peakShift(h),an=abs(mid);
    const side=cut(x/.006,-1,1);
    const radius=alar+.00065*wingSkew*side, r=an-radius;
    if(anime){
      // The painted planes meet in broad, softly rounded transitions.
      // Keep the orbital saddle and brow readable under a moving light.
      const stern=(guard? .85:female? .19:.52)+.19*maturity;
      const orbit=-eyeDepth*.555*bell(E,.0229)*bell(hEye-.0003,.0157)
        +(.00187+.00146*stern)*bell(E+.003,.0244)*bell(hEye-.022-browPose*.002,.0139)
        +.00153*bell(x,.0162)*bell(h-.13,.0184)
        +(.00027+.00045*maturity)*bell(E-.0006,.018)*bell(hEye+.0106,.00521)
        -.0007*bell(ax-.063,.013)*bell(h-.127,.023);
      const ridgeWidth=(child? .0098:female? .0093:.0109)+.00071*faceFlow;
      const tipH=noseTip+.00017*tipSkew*side;
      const bridge=nose*((soft?.382:female? .424:.469)*bell(mid,ridgeWidth)*bell(h-tipH-(soft?.0146:.0181),soft?.0264:.0344)
        +.571*bell(mid,.00971+tipSkew*.00037)*bell(h-tipH,.00971)
        +.217*bell(r,.00573)*bell(h-nostril-.0044,.00604))
        +.00237*bell(mid,.00457)*bell(h-nostril-.00071,.00588)
        -.00042*bell(r-.00443,.00361)*bell(h-nostril-.0037,.00547)
        -.00053*bell(r+.00331,.00343)*bell(h-nostril-.0013,.00234);
      const cheekLift=bell(ax-cheekX+.0018,.028)*bell(h-.0896-malar+.133*(ax-.044),.024);
      const apple=(cheek*(soft?.691:.559)+.00041*(child?1:.38))*cheekLift
        +(.00031+.0023*fat)*bell(ax-.034,.024)*bell(h-.068,.026)
        +.00059*bell(ax-.053,.022)*bell(h-.089,.0213)
        +.00106*delight*bell(ax-.035,.022)*bell(h-.078,.018)
        -.00107*maturity*(1-fat)*bell(ax-.05,.0235)*bell(h-.055,.029)
        -.00068*maturity*bell(ax-.0192-.4*(.07-h),.0047)*bell(h-.057,.017);
      const lips=(soft?.00313:.00354)*bell(x,.027)*bell(h-mouthHeight-.003,.021)
        -.00029*bell(x,.0035)*bell(h-mouthHeight-.012,.007)
        -.00068*bell(ax-mouthW,.0042)*bell(h-mouthHeight-.0034*smile,.006)
        -.00086*bell(x,.0163)*bell(h-mouthHeight+.0102,.0051)
        +(.00157+.00072*stern)*bell(x,.0225)*bell(h-.0158,.012)
        -.00211*speak*bell(x,.0221)*bell(h-.041,.0131);
      return orbit+bridge+apple+lips+.00056*sideBias*(x/.052)*bell(h-.073,.054);
    }
    const oval=sq(E/.0197)+sq((hEye-.00021-.00047*orbitSkew*side)/.0141);
    const dimple=bell(E-.005,.018)*bell(hEye+.012,.0067);
    // The tear trough starts medially, then drops away toward the cheek.
    // A broader, shallower form on younger faces avoids a pasted shadow.
    const lowerOrbit=hEye+.01086+.00135*maturity-.00323*sq((E-.0017)/.014)
      +.00053*side*orbitSkew;
    const bag=(.18+.78*crowFeet+.135*delight)*bell(E-.0017,.0156);
    // Orbital rim, supraorbital notch and upper cheek sweep. The small
    // epicanthal pad is part of the skull surface, under the mobile lid.
    const orbital=(female? .00255:.00398)*bell(E+.002,.023)*bell(hEye-.019-browPose*.002,.011)
      +glabella*bell(ax,.014)*bell(h-.13,.015)
      -(eyeDepth+.00053*orbitalDepth)*exp(-oval)
      +.00147*bell(E+.014,.0071)*bell(hEye-.0017,.0082)
      +(.00063+.00061*maturity)*bell(E,.016)*bell(hEye+.0075,.00453)
      -(.00047+.00049*maturity)*dimple
      +bag*(.00113*bell(lowerOrbit,.00397)-.00045*bell(lowerOrbit+.00494,.00266))
      -.00057*bell(E+.0092,.0091)*bell(lowerOrbit+.0037,.00296)
      -.00169*bell(ax-.064,.012)*bell(h-.124,.023);
    // Nasal bone, two lateral cartilages and a rounded columella. The tip
    // and alae have different widths and slopes. Their silhouettes stay
    // continuous even in profile, without spheres glued onto the nose.
    let bridge=0;
    if(an<.046&&h<.17){
      // Bone and lateral cartilage broaden progressively. Each alar rim
      // turns outward around the nostril before tapering into the cheek.
      const tipY=noseTip+.00042*tipSkew*side*cut(an/.006);
      const alarY=nostril+.00057*wingSkew*side;
      const bulb=tipRadius+.00086+.155*noseWidth;
      const shaft=(noseBridge-.019)*bell(mid,ridge*bridgeWidth+.00042)*bell(h-tipY-.0191,.0346);
      const apex=.584*bell(mid,bulb)*bell(h-tipY,.01023);
      const wing=.422*bell(r-.00028,.00688)*bell(h-alarY-.00455,.00633);
      const lobule=bell(an-.0036,.00472)*bell(h-tipY+.0006,.0059);
      const alarGroove=r-.0055+.28*(h-alarY-.0047);
      const wingRoot=bell(alarGroove,.00279)*bell(h-alarY-.0051,.00634);
      const roof=bell(r+.00389,.00371)*bell(h-alarY-.00086,.00253);
      const fold=bell(r-.0014,.0039)*bell(h-alarY-.01083+.147*r,.00431);
      const columella=bell(mid-.00039*tipSkew,.00487)*bell(h-nostril+.00047,.00654);
      bridge=nose*(shaft+apex+wing)+.00153*lobule+.00501*columella
        -(nasalDip+.00025)*wingRoot-.00148*roof-.00081*fold
        +.00077*bell(r-.0027,.004)*bell(h-alarY-.0046,.0044)
        -.00106*bell(mid,.0089)*bell(h-.1126,.00841);
    }
    // Differential cheek fat, a shallow tear trough, the muscle joining
    // the upper lip to the cheek and the fold in front of the jowl.
    // Move the fat pad and lower zygomatic plane in slightly different
    // directions. One side lifts first as a smile reaches the cheek.
    const px=cheekX+side*.00147*cheekBias,py=.0911+malar+side*.00127*malarSkew;
    const cheekPad=bell(ax-px,.0232)*bell(h-py+.179*(ax-px),.0214);
    const lowerPad=bell(ax-.032-.00141*cheekBias*side,.0238)*bell(h-.0671+.137*(ax-.04),.0234);
    const hollowB=bell(ax-.0503,.0187)*bell(h-.0553+.19*(ax-.048),.0201);
    const foldX=.0189+foldSet+.408*(.07-h)+.0051*delight+.00054*wingSkew*side;
    const buccal=(.00073+.00258*maturity+.00037*masseter)*(1-.83*fat);
    const sweep=bell(ax-.054,.0164)*bell(h-.0929-.221*(ax-.049),.0157);
    const jawSide=bell(ax-.052,.0164)*bell(h-.0378,.0167);
    const cheeks=cheek*cheekPad*(1+.074*side*malarSkew)+(.00095+.00421*fat)*lowerPad
      +(.00173+.00049*cheekBias)*sweep-buccal*hollowB
      +(.00054+.00025*masseter)*jawSide
      -laughLine*bell(ax-foldX,.00359)*bell(h-.0552,.0153)
      +(.00057+.00113*maturity)*bell(ax-foldX-.0049,.0053)*bell(h-.055,.016)
      +.00167*delight*bell(ax-.036,.017)*bell(h-.074,.02);
    const phil=bell(h-mouthHeight-.011,.0071);
    const philAxis=x-philtrum*.43-.00071*philtrumBias*bell(h-.058,.009);
    const philWidth=.00348+.088*cut(h-.052,0,.014);
    const muzzle=h>.113?0:.0063*bell(x,.029)*bell(h-mouthHeight-.004,.0186)
      -.00049*bell(philAxis,philWidth)*phil
      +.00053*bell(abs(philAxis)-.00487,.00245)*phil
      -.00138*bell(ax-mouthW,.0044)*bell(h-mouthHeight-.0003-.0042*smile,.0057)
      -hollow*bell(x,.0164)*bell(h-mouthHeight+.0114,.004)
      +chinDepth*.86*bell(x-.00067*lipSkew,.0229)*bell(h-.016,.0116)
      +.00026*bell(ax-.007,.0087)*bell(h-.0165,.0078)
      +.00118*bell(ax-.032,.018)*bell(h-.024,.015)
      -.00081*bell(ax-.043,.017)*bell(h-.039,.014)
      -.0024*speak*bell(x,.021)*bell(h-.041,.013);
    const temple=.00032*crowFeet*bell(E-.021,.012)*bell(hEye+.0035,.009)*sin(hEye*842+E*199);
    return orbital+bridge+cheeks+muzzle+temple+.00101*sideBias*(x/.05)*bell(h-.07,.053);
  }
  const faceZ=(x,h)=>{
    const [w,d,z]=cranium(h), c=sqrt(max(.000001,1-sq(x/w)));
    return z+d*pow(c,faceFlat)+sculpt(x,h)*c;
  };
  const skull=(a,h)=>{
    const [w,d,z]=cranium(h),c=cos(a),x=w*sin(a);
    // Keep the occiput fixed as the jaw drops. Taper the change to the
    // front at the hinge, with a smooth rise toward the base of the ear.
    const hinge=smooth(-.31,.66,c);
    const tuck=pow(1-cut((c+.32)/1.17),1.21)*bell(h-.019,.041);
    const drop=hairUV?0:jawDrop(h)*mix(hinge,1,bell(h,.006));
    const rigidScalp=rig&&hairUV;
    const offset=c<0||rigidScalp?0:sculpt(x,h);
    return [x,chin+h-drop+.0094*tuck,c>=0?z+d*pow(c,faceFlat)+offset*c-drop*.16:z+d*c];
  };
  const backSkin=shade(skin,-.063);
  function pigment(a,h,x) {
    if(delta)return skin;
    if(cos(a)<0)return backSkin;
    const ax=abs(x),front=max(0,cos(a)),dx=ax-eyeX,dy=h-level(x);
    const side=front<.12? .1:.02;
    const temples=.03*bell(ax-.068,.016)*bell(h-.12,.033);
    const eyeSocket=.138*bell(dx,.0226)*bell(dy-.003,.0114)+
      (.021+.027*maturity)*bell(dx,.019)*bell(dy+.0094,.0058)
      +.042*bell(dx+.0113,.0067)*bell(dy+.0068,.0062);
    const noseRoot=ax>.035?0:.113*bell(ax-alar-.002,.0043)*bell(h-nostril-.003,.0075)+
      .112*bell(ax,.018)*bell(h-nostril+.001,.004);
    const mouthShadow=.088*bell(ax,.016)*bell(h-.034,.004)+
      .064*bell(ax-mouthW,.004)*bell(h-.044,.005);
    const cheekbone=.047*bell(ax-cheekX+.0017,.0193)*bell(h-.0965-malar,.0124);
    const sidePlane=(.011+.009*cheekBias)*bell(ax-.063,.013)*bell(h-.084,.029);
    const crease=foreheadLines? .023*sq(sin(h*351+1.26*cos(x*56)))*bell(x,.036)*bell(h-.157,.015):0;
    const foreheadGlow=.039*bell(x,.044)*bell(h-.162,.021)-crease;
    const noseShine=.043*bell(x-deviation,.0077)*bell(h-noseTip-.005,.023);
    const tint=blend(skin,blush,cut(
      (.62+cheekTone)*bell(ax-cheekX,.025)*bell(h-.084,.021)
      +.46*bell(ax,.018)*bell(h-noseTip,.014)
      +.43*bell(ax,.031)*bell(h-.044,.008)
      +.12*bell(dx,.014)*bell(dy,.014)));
    const mandible=.031*bell(ax-.035,.024)*bell(h-.027,.011);
    const cheekHollow=(.027+.023*maturity)*bell(ax-.049,.021)*bell(h-.052-.17*(ax-.043),.022);
    const jawShade=.141*bell(h-.001,.011)+.087*bell(h-.014-.007*(1-front),.013)*(1-front);
    const weathered=sunWear*bell(h-.097,.039);
    const hollowEye=.019*crowFeet*bell(dx-.012,.016)*bell(dy+.01,.009)
      +.056*crowFeet*bell(dx-.002,.015)*bell(dy+.0164-.0029*sq((dx-.0016)/.014),.00233);
    const nasolabial=.039*maturity*bell(ax-(.019+.361*(.069-h)),.0038)*bell(h-.056,.017);
    // A soft root tone belongs to the skin, so there is no cut-out
    // seam under the swept fringe at oblique view angles.
    const gap=monk?0:h-hairline(a);
    const fringe=monk? .061*smooth(.135,.217,h):.086*bell(gap,.011)
      +(.166+.027*cos(23*a+part*52))*smooth(-.0071,.0022,gap);
    if(anime){
      const irisShade=.063*bell(dx,.024)*bell(dy-.002,.012);
      const cheek=bell(ax-cheekX+.003,.024)*bell(h-.088+.124*(ax-.04),.0174);
      const tint=blend(skin,blush,cut(.73*cheek+.24*bell(ax,.011)*bell(h-noseTip,.013)));
      const noseAO=.076*bell(x,.0102)*bell(h-nostril,.00336);
      const lipAO=.058*bell(ax,.011)*bell(h-mouthHeight+.009,.0047);
      const tone=front*(.026*cheek+.026*bell(x-deviation,.0043)*bell(h-noseTip-.006,.018)
        +.019*bell(x,.036)*bell(h-.162,.018)-irisShade-noseAO-lipAO);
      return shade(tint,tone-.69*jawShade-.84*fringe-.61*weathered-.043*(1-front)
        -.49*nasolabial-.33*hollowEye);
    }
    const gray=monk?blend(tint,'#686966',smooth(.159,.231,h)*.148):tint;
    return shade(gray,front*(foreheadGlow+cheekbone+noseShine-eyeSocket-noseRoot-mouthShadow-temples)
      -jawShade-fringe-side*(1-front)-weathered-nasolabial-hollowEye+mandible-cheekHollow-sidePlane);
  }
  // Concentrate samples at the mouth, nose, tear line and under the brow.
  // Wider steps suffice over the back of the head and below the jaw.
  const rows=[0,.001,.002,.004,.006,.008,.01,.013,.016,.019,.022,.025,.028,.031];
  for(let i=0;i<=28;i++)rows.push(.033+i*.0015);
  for(let i=0;i<=17;i++)rows.push(.0764+i*.00132);
  for(let i=0;i<=17;i++)rows.push(.1003+i*.00155);
  rows.push(.13,.133,.136,.139,.143,.147,.151,.155,.16,.165,.171,.178,.185,
    .192,.199,.206,.213,.22,.226,.231,.235,.238,.24,.241);
  const angle=u=>{const t=(u-.5)*2;return t*(.87+(PI-.87)*t*t)};
  faceUV=true;
  paint(124,rows.length-1,(u,v,j)=>{
    const a=angle(u),h=rows[j],q=skull(a,h);
    if(delta)return q;
    // UV coordinates stay fixed as the mandible moves.
    return cos(a)>=0?[...q,pigment(a,h,q[0]),.5+q[0]/.19,(h+.015)/.277]:[...q,backSkin,false];
  },true);
  faceUV=false;
  // Interpolate every meridian to one common centre under the chin.
  // Keeping the rear rim's height at the pole leaves a vertical fin in
  // profile as the jaw opens, so both height and depth converge here.
  paint(124,5,(u,v)=>{
    const p=skull(angle(u),0),r=.019+.981*v;
    const middle=chin-.00091-jawDrop(0),z=.058-.16*jawDrop(0);
    const y=mix(middle,p[1],r*r)-.00035*r*(1-r);
    return [p[0]*r,y,mix(z,p[2],r),shade(skin,-.146-.054*(1-r))];
  },true);
  for(const s of [-1,1]){
    morphing=true;
    faceUV=true;
    // An angled nostril opens into a dark vestibule. Its alar rim turns
    // back underneath the cartilage and blends into the surrounding skin.
    const nostrilScale=(female? .968:1.036)*(1+.044*s*sideBias+.018*s*wingSkew);
    paint(24,8,(u,v)=>{
      const a=turn*u,cs=cos(a),sn=sin(a),r=.026+v*.99;
      // The alar vestibule is tapered medially. The outer wall is softer
      // and the reflection from the lower rim is broken near the septum.
      const dx=(anime? .00384:.00551)*nostrilScale*(cs+.142*sn-.162*cs*sn)*r;
      const h=nostril-.00004+s*(.00031*sideBias+.00044*wingSkew)
        +r*(anime? .607:1)*(.00216*sn-.00106*cs+.00041*sn*cs-.00044*cs*cs);
      const x=peakShift(h)+s*(alar*.774+.00059*wingSkew*s+dx);
      const c=pigment(Math.asin(cut(x/cranium(h)[0],-1,1)),h,x);
      const inside=anime?blend(skin,'#854033',.63-.081*sn-.161*v):blend('#502b28','#8d5c49',.392+.145*sn+.24*v);
      const border=shade(c,-.081-.06*sn+.014*cs);
      const turnBack=bell(v-.746,.186);
      const rim=.000194+(anime? .00012:.00041)*turnBack*(.76-.241*sn+.125*cs);
      const tint=blend(inside,border,smooth(.326,.818,v));
      const reflected=.026*turnBack*max(0,-sn)*max(0,.87+cs*.26);
      return [x,chin+h,faceZ(x,h)+rim,shade(blend(tint,c,smooth(.777,1,v)),reflected)];
    },true,s>0);
    faceUV=false;
    morphing=false;
    // The pinna is one thick asymmetric shell. Its bowl and branching
    // antihelix are folds of the same continuous surface.
    const ear=s*.07416*wide, earH=.0949+.00146*sideBias*s+.00108*maturity+.00052*earSkew*s;
    const earScale=(child? .927:1)+.071*maturity+.017*earSkew*s;
    const eTilt=.181+.113*sideBias*s+.028*earSkew;
    const point=(x,h,z)=>{
      const lobe=bell(h+.022,.0087);
      const sweep=.00094*bell(h-.014,.014)-.00071*lobe;
      return [ear+s*(x*.511+z*.843+.00174+sweep),chin+earH+h*earScale,
        .00196+z*.549-(x+eTilt*h)*.861+.00171*lobe];
    };
    const earTone=blend(skin,'#b56853',.177);
    const pinna=(a,r)=>{
      const ct=cos(a),st=sin(a);
      const x=.01681*r*ct*(1+.154*st-.047*ct*st)+.00169*st*r;
      const h=.0301*r*st;
      const front=bell(x+.0076,.0047),tip=bell(h+.0217,.0081);
      const rim=bell(r-.841,.138)*(.68+.32*smooth(-.016,-.006,x))*(1-.741*tip);
      const ridge=bell(r-.561,.135)*smooth(-.009,.003,x)*smooth(-.025,-.009,h);
      const crura=bell(h-.0133+.59*x,.00261)*bell(x-.0024,.0053);
      const bowl=bell(x+.001,.0084)*bell(h+.0018,.0114);
      const fork=bell(h-.008-.39*x,.0023)*bell(x-.0021,.0054);
      const root=bell(h-.0027+.49*x,.0024)*bell(x+.0069,.0054);
      const canal=bell(x+.00386,.0036)*bell(h+.0028,.00431);
      const lobe=bell(x+.0026,.0105)*tip;
      const notch=bell(x+.0053,.0028)*bell(h+.0093,.0028);
      const tragus=front*bell(h+.0043,.0053);
      const z=.00714+.00507*rim+.00334*ridge+.00163*fork+.00121*crura+.00246*root-.00234*bowl
        -.00206*canal+.00344*lobe-.00227*notch+.00474*tragus-.00283*smooth(.872,1,r);
      const tone=shade(earTone,-.178*bowl-.241*canal+.069*rim+.028*ridge-.091*notch+.043*lobe);
      return [x,h,z,tone];
    };
    paint(36,18,(u,v)=>{
      const [x,h,z,tint]=pinna(turn*u,.015+.985*v);
      return [...point(x,h,z),tint];
    },true,s>0);
    paint(36,7,(u,v)=>{
      const [x,h,z]=pinna(turn*u,1),r=1-.98*v*v;
      return [...point(x*r,h*r,z-.0108*sin(v*PI*.61)),shade(earTone,-.082*v)];
    },true,s>0);
    // A short continuous bridge runs below the concha into the side of
    // the head. Its lower end follows narrower faces, even at the lobe.
    paint(16,8,(u,v)=>{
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
      egg(...base,.0036,.0036,.00291,gold,11,5);
      egg(...coord(0,0,.00281),.00217,.00216,.00174,jade,9,5);
      const finish=suspend(1,coord(0,-.003,0));
      for(const sign of [-1,1]){
        const a=coord(0,-.003,0),b=coord(sign*.0047,-.011,.00076),c=coord(0,-.018,.00151);
        tube(a,b,.00082,.00067,gold,6);tube(b,c,.00074,.00071,gold,6);
      }
      egg(...coord(0,-.0101,.00137),.00241,.00286,.00217,'#efe3be',10,6);
      const tip=coord(0,-.021,.0016);
      tube(coord(0,-.018,.00151),tip,.00079,.00074,gold,6);
      paint(12,9,(u,v)=>{
        const a=turn*u,r=.00428*(.059+.941*sin(PI*v)**.679)*(.69+.532*v);
        return [...coord(r*sin(a),-.021-.0153*v,.0016+r*cos(a)),
          shade(jade,.17*cos(v*2.68)+.092*bell(v-.215,.11)*sq(cos(a*2)))];
      },true,s>0);
      egg(...coord(0,-.0363,.0016),.00121,.00114,.00114,gold,7,4);
      finish();
      g.material=1;
    }else if(female&&!child&&(weaver||merchant||healer)){
      g.material=5;
      egg(...point(-.001,-.023,.009),.0027,.0027,.0027,gold,8,4);
      tube(point(-.001,-.023,.009),point(-.001,-.045,.009),.00084,.00076,gold);
      egg(...point(-.001,-.045,.009),.0039,.006,.0039,'#d6b977',9,6);
      g.material=1;
    }
  }
  morphing=true;
  faceUV=true;
  // A few irregular low-contrast sun spots follow the cheek surface.
  if(!anime&&(freckles||sunWear>.08)) {
    const flecks=figureTools(g,'skin/'+seed,1).rand;
    for(const side of [-1,1]){
      const count=sunWear>.08?25:13;
      for(let k=0;k<count;k++) {
        const x=side*(.015+.042*flecks()),y=.079+(.022*flecks())-.0035*cos(x*93);
        const r=.00023+.00054*flecks(),t=.059+.135*flecks();
        const a=Math.asin(cut(x/cranium(y)[0],-1,1));
        const tint=pigment(a,y,x);
        paint(5,2,(u,v)=>{
          const h=y+sin(turn*u)*r*(.045+.95*v),px=x+cos(turn*u)*r*(.046+v);
          return [px,chin+h,faceZ(px,h)+.00028,blend(tint,'#76412d',t*(1-.88*v*v))];
        },true,true);
      }
    }
  }
  // Fine expression creases follow the local tangent plane instead of
  // floating in front of the face. Every strand varies in length and bow.
  const aged=anime? .43*smooth(.58,1,maturity):smooth(.29,.91,maturity);
  if(aged>.012){
    const detail=figureTools(g,'folds/'+job+'/'+seed,1).rand;
    function furrow(path,width,amount,n){
      paint(n,3,(u,v)=>{
        const [x,y]=path(u);
        const f=.123+.877*pow(max(0,sin(PI*u)),.764);
        const h=y+(v-.44)*width*f,recess=bell(v-.29,.194);
        const natural=pigment(Math.asin(cut(x/cranium(h)[0],-1,1)),h,x);
        const tint=shade(natural,amount*f*(.041*bell(v-.7,.175)-.106*recess));
        return [x,chin+h,faceZ(x,h)+.00013+.000087*amount*f*(1-recess),tint];
      });
    }
    for(let k=0;k<(age>=63?3:2);k++) {
      const scale=.023+.019*detail(),skew=(detail()-.5)*.0046,phase=detail()*turn;
      const base=.1446+.0068*k+creaseBias;
      furrow(u=>{
        const t=u*2-1;
        return [scale*t,base+.0029*t*t+skew*t+.00064*sin(8*t+phase)+.00017*cos(19*t+phase)];
      },.00172,aged*(.58+.33*detail()),21);
    }
    for(const side of [-1,1]){
      for(let k=0;k<(age>=57?4:2);k++){
        const reach=.0078+.0067*detail(),origin=eyeX+eyeW*.977;
        const drift=.0013*detail();
        furrow(u=>{
          const t=side<0?1-u:u;
          return [side*(origin+reach*t),eyeY+.00018-.00187*k+
            t*(.0028-.00286*k)-.00109*sin(t*PI)+drift+.00029*sin(t*8)];
        },.0013,aged*.89,9);
      }
    }
  }
  const irisBase=anime?irisPaint:pick(['#654738','#49332b','#583828','#543a2d','#604134']);
  const argent=smooth(.31,.92,maturity);
  const brow=blend(child?shade(hair,.053):monk?'#3a2d28':hair,'#a09789',argent*.561);
  const creaseStrength=(child? .24:.67+.24*lidFold)*(1+.16*maturity);
  const browTail=.00148*vary();
  const pupilR=anime?irisR*(child? .482:.454):(child? .00301:.00254)+.00021*shape()-.00021*maturity;
  const eyelidTint=blend(skin,'#93584c',.213);
  for(const side of [-1,1]){
    eyePatch=true;
    // q moves from the tear duct to the outer corner on each eye. The
    // asymmetric upper and lower contour close on the same curved seam.
    const y0=eyeY+side*eyeBias;
    const aperture=soft?eyeH*(1.146+side*(.011*sideBias+.009*palpebral))+.00011:
      eyeH*((female?1.133:1.103)+.031*side*sideBias+.027*side*palpebral)
      *(anime?(child? .992:female? .964:.975):1);
    const medial=.00041+.000183*side*eyeCant;
    const upperBend=.181+.044*eyeCant+.034*side*palpebral;
    const underBend=.136+.043*side*eyeCant-.037*palpebral;
    const height=aperture+eyeH*(-.141*delight+.081*browPose);
    const restHeight=aperture-.141*eyeH*restingSmile;
    const targetX=side*(eyeX-convergence)+gaze;
    const targetY=y0+(anime? .00123:.00086)-.000091*side*sideBias+.0027*gazeY;
    const eye=(q,rest=false)=>{
      const lift=rest?restingSmile:delight,open=rest?restHeight:height,close=rest?0:closure;
      const x=side*(eyeX+eyeW*q),t=max(.00004,1-q*q);
      const corner=.00031+.637*tilt+.00015*side*sideBias;
      if(anime){
        const cant=corner+(child? .00016:female? .00082:guard? .00117:.00058)+.00065*eyeCut;
        if(soft)return illustratedLid(x,q,y0,cant,open,lift,close);
        const y=y0+cant*q-.00036*t+.00062*lift*(q+.72);
        const arc=t**.771,tip=bell(q+.816,.224);
        const upper=y+(open*(1.025-.164*q-.052*q*q)-.00121*tip)*t**(child? .669:.763)
          +.00047*bell(q+.133,.39)*arc;
        const lower=y-open*(.75+.126*q-.036*q*q)*t**(child? .719:.855)
          -.00034*bell(q-.261,.398)*arc+.00075*lift*arc;
        const seam=y-.00218*arc*(1+.106*q);
        return {x,y,arc,upper,lower,hi:mix(upper,seam,close),lo:mix(lower,seam,close)};
      }
      const arc=t**.771;
      const y=y0+corner*q-.00034*t+.00044*lift*(q+.712)
        -.00046*bell(q+.804,.207)+.00024*bell(q-.817,.252);
      // The medial fold tucks over the caruncle. The lower lid follows a
      // distinct arc which peaks laterally instead of clipping the iris in
      // a level line. Asymmetric corners remain attached during closure.
      const fold=(.00123+medial)*bell(q+.818,.217);
      const peak=.00034*bell(q+.233,.236)-.00017*bell(q-.648,.31);
      const upper=y+(open*(.946-upperBend*q-.042*q*q)-fold+peak)*t**.754;
      const floor=.00037*bell(q-.24,.318)-.00029*bell(q+.589,.33);
      const lower=y-(open*(.762+underBend*q-.062*q*q)+floor)*t**.808+.00032*lift*arc;
      const seam=y-.00172*arc*(1+.163*q)+.00019*bell(q-.63,.253)*arc;
      return {x,y,arc,upper,lower,hi:mix(upper,seam,close),lo:mix(lower,seam,close)};
    };
    // Corneal bulge under a common lid boundary. The central cornea has
    // tighter curvature than the surrounding sclera and follows the gaze.
    const retraction=rig?(anime? .00227:.00129)*closure:0;
    const lens=(x,h)=>faceZ(x,h)+lensOffset(x,h);
    const globe=(x,h)=>lens(x,h)-retraction;
    const restChart=(x,h,z,tint,h0)=>rig?
      [x,chin+h,z,tint,.5+x/.19,(h0+.015)/.277]:[x,chin+h,z,tint];
    const lensOffset=(x,h)=>{
      const q=(side*x-eyeX)/eyeW,dx=x-targetX;
      // The cornea and iris sit under one continuous broad curvature.
      // A narrow second bulge here would look like an extra glass bead.
      if(soft)return .00068+.00313*(1-q*q)-.00086*sq((h-y0)/.0087)
        +.00049*bell(dx,.0094)*bell(h-targetY,.0091);
      if(anime)return .00072+.00367*(1-q*q)-.00092*sq((h-y0)/.00845)
        +.00061*bell(dx,.0092)*bell(h-targetY,.0089);
      return .00049+.00332*(1-q*q)-.00068*sq((h-y0)/.00525)
        +.00056*bell(dx,.00753)*bell(h-targetY,.00736);
    };
    if(rig||closure<1){
      g.material=3;
      // The first and last rows share their samples with the actual lid.
      // A narrow shaded margin tucks beneath both free edges so a specular
      // white seam cannot flash as the eye closes or the observer moves.
      const bounds=({hi,lo,arc})=>{
        const inner=min(.000215*arc,.136*(hi-lo));
        return [lo+inner*.53,hi-inner];
      };
      sharp=true;
      paint(rimSegments,10,(u,v)=>{
        const t=(2*u-1)*canthus,e=eye(t,rig),[lo,hi]=bounds(e);
        const x=e.x,h=mix(lo,hi,v);
        const vein=.014*sin(14*t+side*2.5+v*1.33)*bell(abs(t)-.722,.249);
        const white=anime?blend('#f4e8dc','#c2998f',.34*abs(t)**1.73):blend('#c3b9aa','#a97465',.61*smooth(.375,.98,-t)+.574*smooth(.43,.99,t)+vein);
        const penumbra=.146*smooth(.458,.854,v)+.167*smooth(.78,1,v);
        // Scatter a small amount of iris pigment into the limbal edge.
        const radial=hypot(x-targetX,h-targetY);
        const limbus=anime? .067*bell(radial-irisR,.0011):.165*bell(radial-.00611,.00103)+.057*bell(radial-.0067,.00232);
        const c=anime?shade(white,-.863*penumbra-.075*abs(t)-.067*sq(1-v)-limbus):
          shade(white,-penumbra-.126*abs(t)-.162*sq(1-v)-.061*closure-limbus);
        const tuck=.00024*smooth(.795,1,v)+.00011*sq(1-v);
        return [x,chin+h,globe(x,h)-tuck,c];
      },false,side<0);
      sharp=false;
      for(const inner of [false,true]){
        const radius=inner?pupilR:irisR;
        const w=inner?18:31,h=inner?7:14;
        paint(w,h,(u,v)=>{
          const t=(2*u-1)*.997,x=targetX+radius*t;
          const [lo,hi]=bounds(eye((side*x-eyeX)/eyeW,rig));
          const k=radius*sqrt(1-t*t);
          const bot=cut(targetY-k,lo,hi-.000014),top=cut(targetY+k,bot+.000009,hi);
          // A full circular iris slides behind the lid on the rig. If
          // it were clipped here, morphs would visibly squash the pupil.
          const y=rig?targetY+k*(2*v-1):mix(bot,top,v);
          const dy=rig?k*(2*v-1):y-targetY;
          const r=hypot(t,dy/radius),angle=Math.atan2(dy,x-targetX);
          const irisLight=.114*max(0,sin(-angle))+.028*sin(angle*28+sin(37*angle)+r*4)+.021*cos(angle*41-r);
          const cover=.251*smooth(.00172,0,hi-y)+.063*smooth(.00079,0,y-lo);
          const ring=shade(irisBase,irisLight-.12*smooth(.78,1,r)-.141*smooth(.57,.31,r)-cover);
          // The material map supplies the dark limbal ring. Tinting
          // the last row towards the sclera avoids a second black rim.
          const boundary=blend('#6d5742','#9e8160',.6*max(0,sin(-angle)));
          const pigment=inner?shade('#211f1d',.026*(1-r)-cover*.48):
            blend(ring,boundary,.62*smooth(.938,1,r));
          if(anime){
            // Upper-lid occlusion, a dark limbal rim and a tinted lower
            // crescent leave a clear place for the moving corneal glints.
            const glimmer=bell(r-.72,.183)*max(0,-sin(angle));
            const streak=.042*sin(19*angle+.713*sin(47*angle)+r*3.61);
            const stone=blend(irisBase,traits.irisLight,(soft?.568:.476)*glimmer);
            const shadeTop=(soft?.344:.42)*smooth(-.24,.786,dy/radius);
            const c=inner?blend('#201823','#3a2532',.19*glimmer):
              blend(shade(stone,.13*glimmer+streak-shadeTop-.079*cover),
                '#241b28',max(.872*smooth(.778,.997,r),.811*smooth(.61,.39,r)));
            return [x,chin+y,globe(x,y)+(inner? .000246:.000133),c,
              .5+t*radius/(2*irisR),.5+dy/(2*irisR)];
          }
          const rim=smooth(.00061,0,hi-y)*.000111+smooth(.00049,0,y-lo)*.000062;
          return [x,chin+y,globe(x,y)+(inner? .000205:.000126)-rim,
            pigment,.5+t*radius/.012,.5+dy/.012];
        });
      }
      // A pair of catchlights rides the lens, clipped out as the eyelid passes.
      for(const [dx,dy,r,col] of [[-.00203,.00193,.00061,'#e0d9c6'],[.00138,-.00087,.00032,'#aa9e8a']]){
        const x=targetX+dx,y=targetY+dy,[lo,hi]=bounds(eye((side*x-eyeX)/eyeW));
        if(!anime&&(rig||y+r<hi&&y-r>lo))paint(10,2,(u,v)=>{
          const p=.098+.902*v,a=turn*u,px=x+r*p*cos(a),h=y+r*.91*p*sin(a);
          return [px,chin+h,globe(px,h)+(rig?-.00061:.00069)+.00013*(1-p*p),shade(col,-.19*p*p)];
        },true,true);
      }
      g.material=1;
      // Caruncle, lacrimal lake and the narrow moist lower tear meniscus.
      paint(9,3,(u,v)=>{
        const t=mix(-.995,-.762,u),{x,hi,lo}=eye(t,rig);
        const h=mix(lo,hi,.061+(.811-.702*u**1.62)*v);
        const pad=sin(u*PI)*sin(v*PI);
        return [x,chin+h,globe(x,h)+.00011+.00026*pad,
          blend('#a56e60','#bea291',.74*u+.144*v)];
      },false,side<0);
      paint(32,2,(u,v)=>{
        const t=mix(-.85,.937,u),{x,lo,arc}=eye(t);
        const level=.00063*arc*v,wet=sin(v*PI);
        const h=lo+level*(1-(rig? .84:1)*closure);
        const glimmer=(.181+.439*arc)*wet*(.63+.37*sq(cos(t*9+side)));
        // As the lids meet keep the tear film thin in both axes, so
        // its normals never flip on the two sides of a folded strip.
        const film=.000101*wet*(1-.913*closure);
        return restChart(x,h,globe(x,h)+.00047+film,
          blend('#af8674','#e7d3b8',glimmer),rig?eye(t,true).lo+level:h);
      },false,side<0);
    }
    for(const upper of [false,true]){
      g.material=1;
      const lid=(q,v)=>{
        const {x,arc,hi,lo,upper:rim,lower:lash}=eye(q),edge=upper?hi:lo;
        const span=(upper? .0137:.0148)*(.3+.7*arc);
        const end=upper?rim+span:lash-span;
        const h=mix(edge,end,v),z=lensOffset(x,edge);
        const fold=.375+.083*lidFold+.097*q+.039*sideBias*side+.161*closure+.031*lidWeight;
        const canopy=upper? .00087*bell(v-.159,.128):
          (.00054+.00011*lidWeight)*bell(v-.211,.175)+.00022*bell(v-.051,.068);
        const trough=upper?creaseStrength*.00074*bell(v-fold,.081)*smooth(-.89,-.18,q):
          .00025*bell(v-.509,.151)*(.32+.59*maturity);
        const epicanthus=upper?
          .00119*bell(q+.765,.223)*bell(v-.131,.237):
          .00023*bell(q+.727,.231)*bell(v-.108,.24);
        const relief=(arc*(canopy-trough)+epicanthus)*(anime? .661:1);
        const lift=mix(z+.00031,-.00019,smooth(.014,.965,v))+
          relief*mix(1,smooth(0,.085,v),closure);
        const rimShade=(upper? .149:.047)*bell(v,.058);
        const crease=(upper? .153*creaseStrength*bell(v-fold,.081):.041*bell(v-.51,.149))*arc;
        const tint=pigment(Math.asin(cut(x/cranium(h)[0],-1,1)),h,x);
        const water=upper?0:.038*bell(v-.046,.049)*arc;
        const outerFold=.058*bell(q-.889,.166)*bell(v-.111,.19);
        const cornerFold=.042*bell(q+.825,.194)*bell(v-.118,.212);
        const light=.017*bell(v-.192,.101)+water-rimShade-crease-.019*abs(q)-outerFold-cornerFold;
        const tone=shade(blend(eyelidTint,tint,smooth(.05,.67,v)),light);
        // Behind a closing eyelid keep a minimum separation between the
        // corneal shell and the exposed lid, even at a three-quarter view.
        const guard=rig?(lensOffset(x,h)+(anime? .00066:.000416)-retraction)*
          (anime?smooth(.892,.549,v):smooth(.826,.35,v)):0;
        const spanOverlap=guard-lift;
        const envelope=.5*(guard+lift+sqrt(spanOverlap*spanOverlap+1.024e-8));
        const surfaceDepth=faceZ(x,h)+(anime&&rig?
          mix(envelope,lift,smooth(.572,.894,v)):rig&&v<.83?max(lift,guard):lift);
        if(delta)return [x,chin+h,surfaceDepth];
        let h0=h;
        if(rig){
          const rest=eye(q,true);
          h0=upper?rest.hi+v*span:rest.lo-v*span;
        }
        return restChart(x,h,surfaceDepth,blend(tone,tint,smooth(.64,.95,v)),h0);
      };
      const levels=[0,.035,.075,.116,.157,.21,.26,.314,.368,.43,.494,.553,.625,.707,.816,.917,1];
      // Blend toward the orbital plane where the thin lid merges into the
      // cheek. A hard normal break here looks like a separate, pasted eye.
      // The curved canthus can expose different sides of the fold while
      // closing. Only the corner columns require per-triangle normals.
      splitColumns=anime?13:4;
      paint(rimSegments,levels.length-1,(u,v,j)=>lid((u*2-1)*canthus,levels[j]),false,(side<0)!==(!upper),(n,u,v)=>{
        const q=(u*2-1)*canthus,{x,arc,hi,lo,upper:rim,lower:lash}=eye(q);
        const span=(upper? .0137:.0148)*(.3+.7*arc);
        const r=levels[Math.round(v*(levels.length-1))];
        const h=upper?mix(hi,rim+span,r):mix(lo,lash-span,r);
        const dx=.00083, dh=.00087;
        const offset=faceZ(x,h);
        const tangent=(faceZ(x-dx,h)-offset)/(dx*breadth);
        const rise=(faceZ(x,h-dh)-offset)/dh;
        const surfaceN=unit([tangent,rise,1]);
        const corner=smooth(.523,.959,abs(q));
        const softness=mix(soft?(upper?.216:.456):upper? .167:.36,1,max(corner,smooth(upper? .11:.062,upper? .751:.646,r)));
        return unit([mix(n[0],surfaceN[0],softness),mix(n[1],surfaceN[1],softness),mix(n[2],surfaceN[2],softness)]);
      });
      splitColumns=0;
      // A curved wet margin turns inward from the free lid edge. Its
      // lower row seals the cavity on the scleral side. Upper and lower
      // margins retract together instead of overlapping during a blink.
      const direction=upper?1:-1;
      if(rig||closure<1)paint(rimSegments,2,(u,v)=>{
        const q=(2*u-1)*canthus,p=lid(q,0),e=eye(q);
        const y=upper?e.hi:e.lo;
        const margin=e=>min((upper? .00034:.00047)*e.arc,.24*(e.hi-e.lo));
        const inset=rig?max(.000024*e.arc,margin(e)):margin(e);
        const h=y-direction*v*inset;
        const target=lens(e.x,h)-.00024;
        const c=soft?blend(upper?'#935c51':'#bd8271',upper?'#ac7467':'#e9bfa7',v):
          upper?blend('#744f42','#936453',v):blend('#ad7868','#d3ad95',.55*v+.35*sin(PI*v));
        const rest=rig?eye(q,true):e;
        const h0=(upper?rest.hi:rest.lo)-direction*v*margin(rest);
        return restChart(e.x,h,mix(p[2],target,v),c,h0);
      },false,(side<0)!==upper);
      if(anime){
        // Calligraphic lash line carried by the mobile lid. The narrow
        // lower stroke dies out near the tear duct. Its upper counterpart
        // grows into a tapered wing with the same moving root.
        g.material=7;
        const lineColor=blend(oldInk,soft?'#472531':'#301b29',female? .51:.303);
        const lineW=upper?(child? .00151:female? .00183:.00163):soft?.000268:.00035;
        const liner=(q,v)=>{
          const e=eye(q),p=lid(q,0);
          const sweep=smooth(-1,-.649,q),tail=smooth(.774,1,q);
          const core=upper?(.701+.304*q+.305*bell(q-.614,.436)):
            (.246+.722*smooth(-.203,.861,q));
          const width=lineW*(.077+.923*sweep)*(.981-.261*tail)*core;
          const offset=(v-.147)*width;
          const h=(upper?e.hi:e.lo)+direction*offset;
          const z=faceZ(e.x,h)+(p[2]-faceZ(e.x,p[1]-chin))+.00066+.00061*v;
          const faded=upper? .077+.239*(1-sweep)+.137*v**3:.46+.31*(1-sweep)+.133*v*v;
          return [e.x,chin+h,z,blend(lineColor,eyelidTint,cut(faded))];
        };
        paint(rimSegments,4,(u,v)=>liner((u*2-1)*canthus,v),false,(side<0)!==(!upper));
        if(upper){
          const reach=child? .00239:female? .00392:.00304;
          const lift=(child? .00141:female? .00331:.00223)+.00043*eyeCut;
          const root=liner(.938,.49);
          paint(9,3,(u,v)=>{
            const q=.921+u*.075;
            const p=liner(q,v),t=smooth(0,.162,u);
            const x=side*(eyeX+eyeW*.938+reach*u);
            const y=root[1]-chin+lift*(.25*u+.75*u*u)+(v-.5)*lineW*(1-.968*u);
            const z=faceZ(x,y)+.00126+.0011*(1-u);
            return [mix(p[0],x,t),mix(p[1],chin+y,t),mix(p[2],z,t),
              blend(lineColor,eyelidTint,.056+.196*pow(u,4))];
          },false,side<0);
        }
        // Several tapered triangles form fans at the lateral canthus.
        // Tapered thickness is a millimetre at the roots and only a
        // fraction of that at the tips. No repeated upright spikes.
        const fans=upper?(child?5:female?8:4):female&&!child?3:2;
        const lashes=figureTools(g,'ink/'+side+'/'+upper+'/'+seed,1).rand;
        for(let k=0;k<fans;k++){
          const f=(k+.33+.297*lashes())/fans,q=mix(upper?-.184:.323,.927,f);
          const root=liner(q,upper? .54:.39);
          const length=(upper?(female? .00484:.00324):.00215)*(.769+.401*lashes())*(.59+.41*f);
          const flick=.403+.14*lashes(),dir=.311+.417*f;
          paint(2,4,(u,v)=>{
            const t=(u-.5)*(1-.961*v);
            const dx=side*length*(dir*v+t*(upper? .257:.125));
            const dy=direction*length*((.157+flick*v)*v-.147*t-.641*closure*v);
            return [root[0]+dx,root[1]+dy,root[2]+.00033+length*v*(.52-.131*v),
              blend(lineColor,eyelidTint,.108+(upper? .19:.393)*v+.173*v*v)];
          },false,(side<0)!==(!upper));
        }
        continue;
      }
      g.material=2;
      paint(rimSegments,3,(u,v)=>{
        const q=(2*u-1)*canthus,p=lid(q,0);
        const taper=.084+.916*pow(max(0,sin(PI*u)),.673);
        const w=(upper?(female? .00071:.00065):.000146)*taper*(upper?1+.184*q:1);
        const tint=upper?blend('#4f3631',brow,.29*u):shade(eyelidTint,-.129);
        const c=blend(tint,eyelidTint,.486*pow(v,3)+.24*smooth(.669,1,abs(q)));
        return [p[0],p[1]+direction*(-.000095*taper+v*w),p[2]+.000183+.0002*v,c];
      },false,(side<0)!==(!upper));
      const lashes=upper?(female?18:15):7;
      const lashRng=figureTools(g,'cilia/'+seed+'/'+side+'/'+upper,1).rand;
      // Uneven small groups fan outward. Near the tear duct the hairs are
      // short and fine. At the outer corner they bend toward the temple.
      const groups=upper?6:3;
      for(let i=0;i<lashes;i++){
        const cluster=Math.floor(i*groups/lashes);
        const phase=(i*groups/lashes)%1;
        const u=(cluster+.175+.514*phase+.172*lashRng())/groups;
        const q=mix(upper?-.799:-.413,.969,u),edge=lid(q,0);
        const outer=smooth(-.72,.594,q),long=.56+.49*bell(q-.325,.566);
        const length=(upper?(female? .00489:.00426):.00223)*(.637+.482*lashRng())*long;
        const drift=side*length*(-.195+.724*outer+.26*(lashRng()-.5)+.284*(phase-.5));
        const pitch=(upper?-.038:.093)+.107*lashRng();
        const tip=upper? .144+.064*outer+.081*lashRng():.106;
        const tint=upper?blend(brow,'#654535',.493):shade(eyelidTint,-.195);
        paint(1,4,(u,v)=>{
          const width=(upper? .00073:.00041)*(1-.753*v);
          const dy=length*v*(pitch+tip*v-(upper? .471:0)*closure);
          const dz=.00019+length*v*(.903-.139*v*v);
          return [edge[0]+v*drift+(u-.5)*side*width,
            edge[1]+(upper?1:-1)*dy,edge[2]+dz,
            blend(tint,eyelidTint,.237+.513*v*v+.117*(1-outer))];
        },false,(side<0)!==(!upper));
      }
    }
    eyePatch=false;
    if(anime){
      g.material=7;
      // Wispy brows vary from a soft willow shape to a strong raised
      // outer third. The two sides share their design but differ in lift.
      const style=(seed>>>3)%4,male=!female&&!child;
      const raised=guard? .00312:male? .00204:female? .00058:.00061;
      const browPeak=(male? .00185:.00321)+.00077*browArch+[0,.00074,-.00045,.00026][style];
      const shape=t=>{
        const x=side*(eyeX+(male? .02372:.02311)*wide*t+.00014);
        const lift=(child? .0203:female? .01871:.0171)+(soft?.00041:.00073)*side*sideBias+browLift;
        const rise=raised+browFlow*.00081;
        const y=y0+lift+rise*t+browPeak*(1-sq(t-.188))
          +.00091*bell(t-.508,.294)-(.0057+.00071*browFlow)*max(0,t-.286)**1.77
          +.00456*browPose*(.772-.423*t)+.00119*smile*(t-.251);
        const tail=pow(max(.00001,1-t*t),.697);
        const width=(child? .00306:female? .00332:.00496)*(1+.149*browWidth)
          *(.086+.923*tail)*(1-.396*t);
        return [x,y,width];
      };
      const color=blend(oldInk,skin,child? .271:female? .298:.147);
      paint(34,6,(u,v)=>{
        const t=(2*u-1)*.993,[x,y,w]=shape(t);
        const h=y+(v-.51)*w+.00013*sin(u*12.08);
        const tone=.181*sq(2*v-1)+.222*smooth(.61,.989,-t)+.046*t*t;
        return [x,chin+h,faceZ(x,h)+.00064+.00021*sin(PI*v),
          blend(color,skin,tone)];
      },false,side<0);
      const n=male?5:4;
      for(let i=0;i<n;i++){
        const t=-.917+.246*i/n;
        paint(1,3,(u,v)=>{
          const [x,y,w]=shape(t+.086*v);
          const h=y+w*(.694*v-.359)+.00057*(u-.5)*(1-.84*v);
          return [x,chin+h,faceZ(x,h)+.00092,blend(color,skin,.162+.28*(1-v)**2)];
        },false,side>0);
      }
      continue;
    }
    // The underlying pigment is carried by skin. Only the individual
    // hairs receive a fibre shader, preventing a hard specular brow band.
    g.material=1;
    const browShape=(t,rest=false)=>{
      const x=side*(eyeX+t*.02286*wide-.00031);
      const y=y0+(guard? .01597:female? .01766:.01649)+browLift+side*.00083*sideBias;
      const lift=(.00216+.00126*browArch)*(1-sq(t-.292));
      const slant=(guard? .00234:female? .00093:.00081)+browTail*.774;
      const bow=(.00121+.00035*side*browBias)*bell(t-.428,.427);
      const h=y+lift+slant*t+bow-.00515*max(0,t-.153)**2
        +.00042*side*browBias*t+.00016*sin(7*t+.91*side)
        +(rest?0:.00384*browPose*(.75-.45*t))+.0011*(rest?restingSmile:smile)*(t-.23);
      const width=(child? .00502:female? .00596:.00716)*(1+.182*browWidth)*
        (.135+.854*pow(max(.001,1-t*t),.474))*(1-.21*t);
      return [x,h,width];
    };
    const browY=(u,v,rest)=>{
      const t=(2*u-1)*.994,[x,h,w]=browShape(t,rest);
      const y=h+(v-.461)*w*1.287+.00024*sin(37*u+v*1.63+side)
        +.00015*sin(93*u+side*.78)*bell(v-.6,.41);
      return [x,y,t];
    };
    paint(36,8,(u,v)=>{
      const [x,y,t]=browY(u,v,false);
      const raw=pigment(Math.asin(cut(x/cranium(y)[0],-1,1)),y,x);
      const density=bell(v-.476-.016*sin(29*u+side),.343)*(1-.134*abs(t));
      const taper=smooth(-1.027,-.584,t)*(1-smooth(.634,.991,t));
      const ripple=.963+.049*cos(u*42+v*8+side)+.033*cos(67*u-2.6*v);
      const color=blend(raw,brow,taper*density*ripple*(female? .672:monk? .577:.734));
      const h0=rig?browY(u,v,true)[1]:y;
      return restChart(x,y,faceZ(x,y)+.000045+.000142*density,color,h0);
    },false,side<0,(n,u,v)=>{
      const [x,y]=browY(u,v,false);
      const dh=.00087,dx=.00091,z=faceZ(x,y);
      const ground=unit([(faceZ(x-dx,y)-z)/(breadth*dx),(faceZ(x,y-dh)-z)/dh,1]);
      const k=.816+.184*max(smooth(.27,.5,abs(v-.5)),smooth(.357,.5,abs(u-.5)));
      return unit(n.map((b,i)=>mix(b,ground[i],k)));
    });
    g.material=2;
    // Interleaved follicles avoid a common baseline. The central hairs
    // sweep upward, then lie diagonally in the direction of the tail.
    const fibres=child?48:female?74:86;
    const hairRng=figureTools(g,'brow/'+side+'/'+seed,1).rand;
    for(let k=0;k<fibres;k++){
      const start=mix(-.96,.91,(k+.982*hairRng())/fibres);
      const dir=smooth(-.806,.61,start);
      const dx=.041+.163*dir+.097*hairRng();
      const root=-.38+.401*hairRng()+(k%3===0? .189:0);
      const rise=.55-.457*dir+.254*(hairRng()-.5)-(k%3===0? .221:0);
      const width=.00063+.0004*hairRng();
      const length=min(dx,.989-start),tail=smooth(.589,.945,abs(start));
      const hue=blend(shade(brow,.084*hairRng()),skin,.313+.173*tail+.086*hairRng());
      const kink=.00021+.00034*hairRng();
      paint(1,4,(u,v)=>{
        const t=start+length*v,[x,y,w]=browShape(t);
        const h=y+w*(root+v*rise)+width*(u-.5)*(1-v*.821)+kink*sin(v*PI);
        const base=blend(skin,brow,.44*(1-tail));
        const tint=blend(hue,base,.332*sq(2*v-1)+.177*tail);
        return [x,chin+h,faceZ(x,h)+.00028+.000129*sin(v*PI),tint];
      },false,side>0);
    }
  }
  faceUV=false;
  // Mouth. Both lips, the dark opening and the exposed portion of the teeth
  // share the same boundary at each horizontal sample.
  g.material=4;
  sharp=true;
  const baseLip=anime?
    blend(skin,child?'#cd756d':female?'#b63949':'#924e48',child? .404:female? .663-.17*maturity:.421):
    blend(skin,female?'#ac594f':'#9f584f',(female? .562:.432)-maturity*.057);
  const commissure=t=>smooth(.688,.997,abs(t));
  const edgeColor=(t,col)=>blend(col,shade(skin,-.142),.92*commissure(t));
  const mouth=(t)=>{
    const arc=pow(max(.00005,1-t*t),soft?.746:.815);
    const x=t*mouthW+philtrum*.49+.00038*lipSkew*arc;
    const line=mouthHeight+philtrum+smirk*t+(lipSlope+.00341*smile+(soft?.00049:0))*t*t+lipArc*.66*(1-t*t)
      +upperLipSwing*.57*bell(t,.285)-.00036*bell(t-.027*lipSkew,.186)
      +.00029*bell(abs(t)-.343,.214)+.00029*lipSkew*sin(t*4.82)*arc;
    const hi=line+arc*(.00198*speak+(soft?.000235:.000143));
    const lo=line-pow(arc,.749)*(.01124*speak+(soft?.000258:.000159));
    const crown=arc*lipVolume*(.00479+(.00136+.00038*lipShape)*bell(abs(t-.019*lipSkew)-.249,.227)
      -.00056*bell(t,.136)+.00027*lipSkew*t);
    const pad=arc*lipVolume*(.00659+.00061*bell(t+.056*lipSkew,.478))*(1-.157*speak);
    if(anime)return {arc,x,line,hi,lo,crown:crown*(soft?.997:female? .866:.714),pad:pad*(soft?.923:female? .861:.741)};
    return {arc,x,line,hi,lo,crown,pad};
  };
  // Invert the monotone jaw deformation to sample the skin at the current
  // lip height. This keeps the lip edges attached across all mouth shapes.
  const restHeight=h=>{
    if(!speak||h>.055)return h;
    let y=h;
    for(let i=0;i<4;i++)y=h+jawDrop(y);
    return y;
  };
  function muzzleZ(x,h) {
    const r=restHeight(h);
    return faceZ(x,r)-.16*jawDrop(r);
  }
  const oralDepth=(x,h,a)=>muzzleZ(x,h)+.00068+.00019*a;
  const edge=.99916;
  // Shadow seam, reflected warmth of the tongue, and a thin strip of the
  // inner lower lip. These never inherit the vermilion border's UV chart.
  paint(42,8,(u,v)=>{
    const t=(2*u-1)*edge,{x,hi,lo,arc}=mouth(t),h=mix(lo,hi,v);
    const tongue=(rig? .65:speak)*(.71*bell(v-.194,.204)+.17*bell(v-.042,.094))*bell(t,.64);
    const tint=blend(soft?'#7b383f':rig||speak>.12?'#401f22':'#632e2c','#bd6866',tongue);
    return [x,chin+h,oralDepth(x,h,arc),edgeColor(t,tint)];
  });
  // Seal the visible thickness of each lip back to the dark cavity.
  // Without the return, a glancing ray can reach the brighter skin
  // through a subpixel gap, especially for a mouth that is almost shut.
  for(const upper of [true,false])paint(42,2,(u,v)=>{
    const t=(2*u-1)*edge,{x,hi,lo,arc}=mouth(t);
    const h=upper?hi:lo,root=oralDepth(x,h,arc),rim=muzzleZ(x,h)+.00022+(anime? .00173:.00267)*arc;
    return [x,chin+h,mix(root,rim,v)+.000014*sin(v*PI),
      edgeColor(t,blend(soft?'#90454b':'#572e2c',baseLip,.558*v))];
  },false,upper);
  if(rig||speak>.085){
    // A dental arch with broad central incisors, shorter lateral incisors
    // and tapered canines. The lips uncover more enamel during speech.
    const margins=[-.85,-.648,-.357,0,.357,.648,.85];
    for(let j=0;j<6;j++){
      const a=margins[j],b=margins[j+1];
      const enamel=blend('#dfc9b3','#f0e5cc',.581-.295*maturity);
      paint(6,4,(u,v)=>{
        const t=mix(a+.0011,b-.0011,u),{x,hi,lo,arc}=mouth(t);
        const curve=pow(abs(2*u-1),3);
        const depth=(.265+.076*bell(t,.4))*(1-.174*curve)*(rig?1:smooth(.073,.432,speak));
        const hidden=rig?1-smooth(0,.86,speak):0;
        const h=hi-(1-v)*(hi-lo)*depth+hidden*(.00103+.00076*v);
        const c=shade(enamel,-.224*v-.123*curve-.119*abs(t)-.061*(j%2));
        const relief=anime&&rig? .00087-.00188*hidden:rig? .00095+.000056*sin(u*PI)-.00151*hidden:.00066+.00032*sin(u*PI);
        return [x,chin+h,oralDepth(x,h,arc)+relief,c];
      });
    }
    if(rig||speak>.587){
      paint(28,3,(u,v)=>{
        const t=(2*u-1)*.64,{x,hi,lo,arc}=mouth(t);
        const hidden=rig?1-smooth(.43,.875,speak):0;
        const h=lo+v*(hi-lo)*(.092+.018*cos(5*PI*t))*(rig? .85:smooth(.58,.997,speak))
          -hidden*(.00281-.00112*v);
        return [x,chin+h,oralDepth(x,h,arc)+.00046-.00172*hidden,shade('#b9937e',-.274*(1-v)-.15*sq(cos(u*6*PI)))];
      });
    }
  }
  for(const upper of [true,false]){
    const levels=[0,.056,.12,.208,.315,.443,.569,.69,.794,.871,.935,1];
    paint(42,levels.length-1,(u,v,j)=>{
      const t=(2*u-1)*edge,{x,hi,lo,arc,crown,pad}=mouth(t);
      const r=levels[j],h=upper?hi+crown*r:lo-pad*r;
      const lipRound=upper? .00119:.00176;
      const centre=upper? .00036*bell(t-.022*lipSkew,.241):.00033*bell(abs(t)-.284,.247);
      const offset=.00022+arc*((anime? .00173:.00267)*(1-r*r)+(lipRound+centre)*(anime? .788:1)*sin(PI*r)
        +.00014*bell(r-.759,.125)*r)-(soft?.000163:.00038)*r**4;
      const pearl=bell(t-.052*lipSkew,.468)*bell(r-.443,.183);
      const light=upper?-.072+.035*bell(r-.61,.211):.045*bell(r-.48,.22)+.043*pearl;
      const rim=upper? .041*bell(r-.814,.083):.014*bell(r-.764,.078);
      const shadow=.144*bell(r,.128)+.043*abs(t);
      const tint=shade(baseLip,light-shadow+rim);
      const rest=restHeight(h),cheek=pigment(Math.asin(cut(x/cranium(rest)[0],-1,1)),rest,x);
      const c=anime?blend(shade(tint,upper?(soft?-.026:-.073):.091*pearl),cheek,max((soft?.847:.629)*commissure(t),smooth(.58,.988,r))):
        blend(tint,cheek,max(.856*commissure(t),smooth(.643,.993,r)));
      return [x,chin+h,muzzleZ(x,h)+offset,c,u,.5+(upper? .5:-.5)*r];
    },false,!upper,(n,u,v)=>{
      const r=levels[Math.round(v*(levels.length-1))],t=(2*u-1)*edge;
      const {x,hi,lo,crown,pad}=mouth(t),h=upper?hi+crown*r:lo-pad*r;
      const dz=muzzleZ(x,h),dx=.00086;
      const plane=unit([(muzzleZ(x-dx,h)-dz)/dx,(muzzleZ(x,h-dx)-dz)/dx,1]);
      const k=.086+.909*max(smooth(.594,.956,r),smooth(.741,.997,abs(t)));
      return unit(n.map((p,i)=>mix(p,plane[i],k)));
    });
  }
  // Facial hair grows from the actual upper lip and mandible. Separate
  // streams set the trim, length, grey fraction and direction of the tufts.
  if(beard&&(!anime||age>37||guard)){
    g.material=2;
    const groom=figureTools(g,'groom/'+job+'/'+seed,1).rand;
    const trim=age<30?0:Math.floor(groom()*4);
    const sail=sailor||farmer, spread=trim===3||sail;
    const gray=argent*(.69+.27*groom());
    const bristle=blend(hair,'#bfb5a5',.86*gray);
    const long=trim===2? .034+groom()*.024:trim===3? .015+.018*groom():trim===1? .004+.009*groom():0;
    const flare=trim===2? .034:spread? .04:.0296;
    const strandColor=(tint,bias=0)=>blend(shade(bristle,tint),
      '#d7cfc2',groom()<gray*(.28+bias)? .37+.39*groom():0);
    for(const s of [-1,1]){
      const half=traits.mouthW*(trim===0?1.023:1.077)+.0028*groom();
      const upperMargin=(t,v)=>{
        const x=s*(.00107+half*t)+philtrum*.49;
        const outer=smooth(.54,1,t),reach=trim===2||spread;
        const gap=.00042+.00166*(1-t),full=(reach? .00681:.00512)+.00236*maturity;
        const width=full*(.163+.837*sin(PI*(.105+.865*cut(t)))**.646);
        const slope=.00226*t+.00416*t*t+.00326*outer;
        const h=mouthHeight+.01174+gap-.00042*s*sideBias-slope
          +width*(v-.35)-outer*(reach? .00492:.00057)+.00131*speak-.00052*smile;
        const lift=.00037+.00134*sin(cut(v)*PI)*sin(cut(t)*PI)+.0019*outer*(1-v);
        return [x,chin+h,muzzleZ(x,h)+lift];
      };
      paint(23,5,(u,v)=>{
        const baseline=upperMargin(u,v),x=baseline[0],h=baseline[1]-chin;
        const tone=pigment(Math.asin(cut(x/cranium(h)[0],-1,1)),h,x);
        const edge=max(smooth(.81,1,u),1-smooth(-.13,.152,u),smooth(.412,.58,abs(v-.552)));
        const tint=blend(bristle,tone,.17+.58*edge+.083*v);
        return [...baseline,tint];
      },false,s<0);
      for(let k=0;k<48;k++){
        const root=(k+.15+.81*groom())/48,reach=(1-root)*(.135+.061*groom());
        const length=.653+.726*groom(),start=.81+.19*groom();
        const col=strandColor(.018+.084*groom(),.09);
        paint(1,4,(u,v)=>{
          const t=root+reach*v+(u-.5)*.025*(1-.81*v);
          const p=upperMargin(t,start-length*v);
          p[2]+=.00034+.00059*sin(v*PI);
          return [...p,blend(col,skin,.147+.21*pow(v,3))];
        },false,s>0);
      }
    }
    const jawHair=(t,v)=>{
      const t2=t*t,yaw=sideBias*.00167*(1-v);
      const x=flare*t*(1-(.104+long*7.34)*(1-v))+yaw;
      const upper=.0181+.0074*bell(t,.254)+.0047*t2+(spread? .0148:.0059)*t2*t2;
      const low=.0018-long*(1-.56*t2)+.0137*t2+.00181*sin(7.1*t+sideBias);
      const h=mix(low,upper,v)+.00082*cos(t*19.7)*(.18+.82*(1-v));
      const rootH=max(.0051+.0091*t2,h);
      const maxX=cranium(rootH)[0]*.976;
      const z=faceZ(cut(x,-maxX,maxX),rootH)-.16*jawDrop(rootH);
      const lift=.0015+.00312*sq(sin(PI*v))+.00063*cos(31*t-1.7*v);
      return [x,chin+h-jawDrop(cut(h,0,.054)),z+lift+max(0,-h)*.137];
    };
    paint(36,10,(u,v)=>{
      const t=u*2-1,p=jawHair(t,v);
      const fringe=smooth(.665,1,v),side=smooth(.796,1,abs(t));
      const tint=shade(bristle,.057*cos(32*t+v)-.076*v);
      return [...p,blend(tint,shade(skin,-.09),.083+.69*max(fringe,side))];
    });
    // Turn the growth underneath the chin, giving longer styles actual
    // depth in profile. The return surface shares its edge with the front.
    paint(36,6,(u,v)=>{
      const t=2*u-1,p=jawHair(t,v);
      const inset=.001+(.0043+long*.397)*(1-t*t)*(.5+.5*sin(PI*v));
      return [p[0],p[1]+.0016*(1-v),p[2]-inset,shade(bristle,-.13)];
    },false,true);
    paint(36,2,(u,v)=>{
      const t=2*u-1,p=jawHair(t,0),depth=.001+(.0043+long*.397)*(1-t*t)*.5;
      return [p[0],p[1]+.0016*v,p[2]-v*depth,shade(bristle,-.132)];
    },false,true);
    const fibres=trim===0?51:84;
    for(let i=0;i<fibres;i++){
      const a=(i+.81*groom())/fibres*1.94-.97;
      const color=strandColor(.011+.097*groom(),.109);
      const bend=(groom()-.45)*.085,start=.809+.207*groom(),end=-.033-.118*groom();
      const w=.0187+.021*groom();
      paint(1,7,(u,v)=>{
        const t=a+bend*sin(v*PI)+w*(u-.5)*(.92-.74*v);
        const p=jawHair(t,mix(start,end,v));
        p[2]+=.00067+.00029*sin(v*PI);
        return [...p,blend(color,skin,.049+.32*sq(1-v))];
      },false,true);
    }
  }
  sharp=false;
  morphing=false;
  if(!monk){
    g.material=2;
    const locks=figureTools(g,'locks-'+seed,1).rand;
    const grey=argent*(.66+.31*locks())*(anime? .784:1);
    const hairTint=blend(hair,'#a19788',.706*grey);
    const bare=weaver||child;
    const style=Math.floor(locks()*4),swept=weaver&&(style===0||style===3);
    const mass=(weaver? .00429:child? .00387:.00255)*(1-.44*grey);
    const partAt=part*12.1+partSide*(swept? .117:.013);
    const scatter=figureTools(g,'scalp/'+job+'/'+seed,1).rand;
    const phaseA=turn*scatter(),phaseB=turn*scatter(),phaseC=turn*scatter();
    // Distances near the brow are measured in metres, independent of the
    // distance from the temple to the crown. The first rows are inside
    // the scalp. Pigment and separation rise gradually over the next 8 mm.
    const rootRows=[-.00368,-.00197,-.00071,.00036,.00138,.00271,.00448,.00679,.00947];
    const sectionCount=bare?21:17,around=bare?154:110;
    const tRoot=(a,j)=>{
      const span=.24095-hairline(a),n=rootRows.length-1;
      if(j<=n)return rootRows[j]/span;
      const k=(j-n)/(sectionCount-n);
      return mix(rootRows[n]/span,1,1-(1-k)**1.27);
    };
    const lockWave=(a,v)=>.48*sin(11*a+1.32*sin(4*a+phaseA)+1.57*v+phaseB)
      +.31*cos(19*a-1.89*v+.79*sin(8*a+phaseC))
      +.14*sin(34*a+phaseB+v*3.71+.45*sin(7*a+v))+.07*cos(57*a+phaseA-2.39*v);
    const cap=(a0,v,extra=0)=>{
      const start=hairline(a0),gap=(.24095-start)*v,t=max(0,v);
      const side=sin(a0-partAt),parting=bell(side,.093)*max(0,cos(a0));
      const sweep=.206*sin(a0)+.068*partSide+.132*Math.tanh(6.51*side);
      const origin=.0061+.0009*sin(6*a0+phaseB);
      const lift=smooth(-.00031,.0153+.00231*sin(7*a0+phaseC),gap);
      const fan=sweep*sin(t*PI*.854)*smooth(0,origin,gap);
      const a=a0+fan+.0148*sin(4*a0+3.3*t)*t;
      const h=start+gap,q=skull(a,h);
      const wave=lockWave(a0,t);
      const bulk=.00554+(anime? .00242:.00182)*wave+mass*bell(t-.426-.054*wave,.339)
        +mass*.674*bell(abs(a0)-.814,.543)*bell(t-.286,.327)
        -.00279*parting*bell(t-.245,.359);
      const root=-.00087*(1-smooth(-.00347,.00057,gap));
      const r=bulk*lift*(1-t**5)+root+extra;
      const crown=(.0073+extra)*t*t+(.00192*sin(3*a0+t*5)+.00114*wave)*sq(sin(t*PI));
      const underHat=bare||farmer?1:1-.073*smooth(.145,.164,h);
      return [(q[0]+r*sin(a))*underHat,q[1]+crown,(q[2]+r*cos(a)-.014*t*t)*underHat];
    };
    const scalpHue=(a,v)=>{
      const gap=(.24095-hairline(a))*v,t=max(0,v);
      const side=sin(a-partAt),divide=bell(side,.071)*max(0,cos(a))*bell(t-.105,.191);
      const temple=bell(abs(a)-1.341,.353)*(.68+.32*lockWave(a,t));
      const hue=blend(hairTint,'#b3ac9e',grey*.414*temple);
      const wave=lockWave(a,t);
      const depth=.026*wave+.009*sin(a*32+phaseB+t*7.6)-.021*(1-t);
      const variation=.00153*wave+.00073*sin(49*a+phaseA);
      const rooted=anime?smooth(-.00311,.0037+variation*.42,gap):smooth(-.00192,.00572+variation,gap);
      const shine=blend(shade(hue,depth),skin,.083*divide);
      const base=blend(skin,hairTint,anime?.535:.107+.083*max(0,-cos(a)));
      return blend(base,shine,rooted);
    };
    // Keep the part continuous in UV space while varying the tangents of
    // nearby bundles. The seam lies at the nape, behind the ornament.
    const texU=(a,v)=>.5+(a+.008*sin(9*a+phaseA+v*1.67)
      +.0031*cos(23*a+v*4.71+phaseB))/turn;
    hairUV=true;
    paint(around,sectionCount,(u,v,j)=>{
      const a=(u-.5)*turn,t=tRoot(a,j);
      return [...cap(a,t),scalpHue(a,t),texU(a,t),max(0,t)];
    });
    // Sparse, bent highlights begin well above the root and sink back
    // into the same surface. Broken lengths and varied widths keep the
    // broad cloth-like striping of a regular array out of the hair.
    const count=anime?(bare?92:54):(bare?122:64);
    for(let k=0;k<count;k++){
      const a=(scatter()-.5)*turn;
      const start=mix(.112,.429,scatter()),stop=mix(.618,.956,scatter());
      const width=mix(.0047,.0161,scatter()),bend=.026*(scatter()-.51);
      const silver=scatter()<grey*(.137+.319*bell(abs(a)-1.18,.462));
      const tone=silver?blend(hairTint,'#d1c9be',.27+.34*scatter()):
        shade(hairTint,-.063+.109*scatter());
      const shift=.58+scatter()*1.32;
      paint(1,bare?11:8,(u,v)=>{
        const t=mix(start,stop,v),arch=sin(PI*v);
        const angle=a+bend*arch*sin(shift+v)+width*(u-.5)*(.167+.833*arch);
        const separation=-.00023+.00049*arch+.00016*sin(v*4.8+phaseA)*arch;
        const color=blend(scalpHue(angle,t),tone,.72*arch);
        return [...cap(angle,t,separation),color,texU(angle,t),t];
      });
    }
    // Uncharted root fibres use the same matte shading as brows. Each
    // short sprout is rooted inside the skin, follows its parent clump
    // up and sideways, and is swallowed by the cap before the crown.
    const clumps=anime?(bare?13:10):(bare?42:23);
    for(let k=0;k<clumps;k++){
      const a0=(scatter()-.5)*2.233;
      if(!bare&&abs(a0)<.671)continue;
      const sweep=Math.tanh(4.37*(a0-partAt));
      const axis=sweep*.047+partSide*.019+(scatter()-.5)*.041;
      const reach=.00077+.00287*scatter(),span=.00683+.00407*scatter();
      const strandCount=2+Math.floor(scatter()*3);
      for(let l=0;l<strandCount;l++){
        const angle=a0+(scatter()-.5)*.058,bend=axis*(.69+.621*scatter());
        const width=.0046+.0073*scatter(),root=reach*(.32+.75*scatter());
        const tone=.363+.312*scatter(),drift=(scatter()-.5)*.024;
        paint(1,6,(u,v)=>{
          const arch=sin(v*PI),a=angle-bend*(1-v)**1.33+drift*arch
            +width*(u-.5)*(.187+.813*arch);
          const d=mix(-root,span,v),t=d/(.24095-hairline(a));
          const ramp=smooth(.044,.641,v),depth=.00069*arch-.000156;
          const pigment=blend(skin,hairTint,anime?.47+.51*ramp:.105+.863*ramp);
          const tint=blend(pigment,scalpHue(a,t),.768-.374*tone*arch);
          return [...cap(a,t,depth),tint];
        });
      }
    }
    // Each sideburn starts inside the side of the head. Let the lock
    // emerge through the base hair on a shallow curved path. Taper into
    // the skin behind the endpoint to avoid sparse dark pixels at the jaw.
    for(const side of [-1,1]){
      const temple=1.112+.071*scatter();
      const bottom=(bare? .091:.096)+.013*scatter();
      const curl=.031+.027*scatter(),phase=turn*scatter();
      const strand=(u,v,root,end,width,bow,twist,depth,body)=>{
        const arc=sin(PI*v),near=pow(1-v,.722);
        const a=temple+root+bow*arc*sin(2.26*v+twist)+.084*v+
          width*(u-.5)*(.174+.826*near);
        const h=mix(.149,end,v);
        const q=skull(side*a,h);
        const surface=smooth(.082,.36,v)*(1-smooth(.79,1,v));
        const radius=mix(-.00179,depth,surface)+.00073*arc;
        const edge=abs(2*u-1),fade=smooth(.535,1,v);
        const overlay=body? .042+.238*edge*edge:.128+.095*edge;
        const hue=blend(hairTint,skin,cut(overlay+.62*fade));
        return [q[0]+side*radius*sin(a),q[1],q[2]+radius*cos(a),hue];
      };
      paint(8,14,(u,v)=>strand(u,v,.023,bottom+.0055,.176,curl*.68,phase,.00242,true),false,side>0);
      const count=anime?2:bare?15:9;
      for(let k=0;k<count;k++){
        const d=2*scatter()-1,offset=.038+.077*d;
        const end=bottom-.0083+.0197*scatter()+.0026*d;
        const width=.0097+.0145*scatter(),bow=curl*(.61+.72*scatter());
        const lean=phase+.72*(scatter()-.5),depth=.00249+.00117*scatter();
        paint(1,12,(u,v)=>strand(u,v,offset,end,width,bow,lean,depth,false),false,side>0);
      }
    }
    if(anime){
      // Swept locks are closed flattened tubes, with the width axis
      // following the forehead. Their tapered lower ends turn toward the
      // face. Rigid, seeded construction preserves the facial blend chart.
      const plume=figureTools(g,'forelocks/'+job+'/'+era+'/'+seed,1).rand;
      const bangShift=(.009+.011*plume())*partSide;
      // The fine strands use their own stream. Changing their density
      // cannot change a large lock, an earring pivot or the flower comb.
      const fibre=figureTools(g,'silk/'+job+'/'+seed,1).rand;
      if(weaver)for(let k=0;k<12;k++){
        // Short, swept hairs emerge below the part and turn along the
        // brow. The fine ends taper toward the colour of the forehead.
        const side=k%2?1:-1,start=bangShift*5+side*(.021+.055*Math.floor(k/2));
        const end=side*(.137+.204*fibre()),width=.00036+.000209*fibre();
        const fall=.00141+.00389*fibre(),phase=turn*fibre();
        paint(1,15,(u,v)=>{
          const bow=sin(PI*v),a=start+end*v;
          const dip=.0057*sq(1-v)-fall*v+.00069*sin(phase+4.4*v);
          const d=dip+width*(u-.5)*(.07+.93*bow);
          const t=d/(.24095-hairline(a));
          const lift=mix(-.00067,.00141,smooth(.053,.51,v))+.00027*bow;
          return [...cap(a,t,lift),blend(hairTint,skin,.061+.46*v*v),
            texU(start,0)+(u-.5)*width*1.8,.09+.53*v];
        },false,side>0);
      }
      if(weaver)for(let k=0;k<24;k++){
        const side=k%2?1:-1,a=partAt+side*(.061+1.83*fibre());
        const lo=.019+.185*fibre(),hi=.592+.32*fibre(),w=.0051+.0054*fibre();
        const arch=.00142+.00277*fibre(),wave=.035+.055*fibre();
        const tone=shade(hairTint,.011+.042*fibre());
        paint(1,17,(u,v)=>{
          const t=mix(lo,hi,v),bow=sin(PI*v);
          const axis=a+side*wave*bow*(.36+v)+w*(u-.5)*(.08+.92*bow);
          const lift=arch*bow*bow-.00089;
          return [...cap(axis,t,lift),tone,texU(a,t)+(u-.5)*w/turn,t];
        });
      }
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
        if(weaver){
          // The ellipse turns across the spline, instead of cutting the
          // forehead in horizontal slices. Keep the UV seam on the back.
          const fall=rows[rows.length-1][1]<.11,side=rows[rows.length-1][0]<0?-1:1;
          const front=fall? .092:.14,base=.163+.657*offset;
          const sample=(v,theta,slip=0,lift=0)=>{
            const [a,y,dist,span]=spline(rows,v);
            const p=spline(rows,max(0,v-.023)),q=spline(rows,min(1,v+.023));
            const slope=Math.atan2(.073*(q[0]-p[0]),p[1]-q[1])*(fall? .34:.57);
            const f=sin(PI*v),root=smooth(.043,fall?.28:.395,v);
            const tip=.36+.64*(1-smooth(.731,1,v));
            const phase=theta+.43*twist*f+.117*f*sin(4.53*v+offset*turn);
            const ridge=.045*cos(4*phase+offset*turn)+.028*sin(7*phase+v*2.6);
            const w=max(.00013,span)*(.183+.817*root)*tip*(1+ridge);
            const lat=w*sin(phase)+slip,dy=lat*sin(slope),h=y+dy;
            const pt=skull(a,max(.0069,h)),tuck=1-smooth(.008,.064,h);
            const r=dist+w*weight*cos(phase)-.0077*(1-smooth(0,.236,v))+lift;
            const x=pt[0]+sin(a)*r+cos(a)*lat*cos(slope);
            const z=pt[2]+cos(a)*r-sin(a)*lat*cos(slope);
            return [x+side*.014*tuck,chin+h,z];
          };
          paint(12,segments+3,(u,v)=>{
            const theta=(u-.5)*turn,fold=cos(4*theta+offset*turn+.73*v);
            const tone=.019*fold+.009*sin(7*theta+2*v)-.083*(1-max(0,cos(theta)));
            const hue=shade(blend(hairTint,tint,.33+.67*sin(PI*v)),tone);
            return [...sample(v,theta),hue,base+front*(u-.5),v];
          },false,true);
          // Hairline slivers peel away in shallow arcs. Each emerges
          // from inside its parent, with a separate, tapered free end.
          const n=fall?5:4;
          for(let k=0;k<n;k++){
            const sign=k%2?-1:1,lo=.041+.17*fibre(),hi=.71+.286*fibre();
            const wing=k<2,theta=sign*(wing?1.11+.214*fibre():.093+.677*fibre());
            const w=.00031+.00034*fibre(),bow=sign*(wing?.00123+.00263*fibre():.00052);
            const rise=.00051+.00115*fibre(),sway=.34*fibre()-.17;
            const shadeK=wing?-.028+.035*fibre():.013+.049*fibre();
            paint(1,segments,(u,t)=>{
              const v=mix(lo,hi,t),arch=sin(PI*t),f=arch*(.44+.56*t);
              const width=w*(.047+.953*arch**.687);
              const slip=bow*f*(.32+t)+width*(u-.5);
              const d=rise*f-.00128*(1-smooth(0,.29,t))-(wing?0:.00117*smooth(.68,1,t));
              const angle=theta+sway*arch;
              return [...sample(v,angle,slip,d),shade(tint,shadeK),base+front*theta/turn+(u-.5)*w*2,v];
            },false,true);
          }
          return;
        }
        paint(9,segments,(u,v)=>{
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
        curl([[start*.74,.224,.0051,.0029],
          [start+side*.094,.203,.0116+d*.0017,broad*.933],
          [side*(.431+.108*d),.179+.0061*d,.0129+d*.0016,broad*1.32],
          [side*(.658+.094*d),.161+.004*d+bias,.01184,broad*1.036],
          [end,.144+.007*d+bias,.00849,broad*.52],
          [end-side*(.041+.025*d),.13+.006*d+bias,.00479,.00028]],.372,
          blend(hairTint,gloss,.031+.185*d),22);
      };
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
          const finish=suspend(2,[s*.067,chin+.171,-.065]);
          const tress=(a,v,slip=0,lift=0)=>{
            const swirl=.0114*sin(v*4.41+phaseC)*v;
            const w=(.012+.016*sin(PI*v))*(1-.991*v**2)*(1+.039*sin(a*4+2.7*v+phaseA));
            return [s*(.067+.043*v+swirl+w*sin(a)+slip),
              chin+.171-.29*grooming.tress*v+.0025*sin(v*PI)*cos(a),
              -.065-.063*v+.014*sin(v*4.02)+w*.473*cos(a)+lift];
          };
          paint(12,25,(u,v)=>{
            const a=turn*(u-.5)+.45*sin(PI*v);
            return [...tress(a,v),shade(hairTint,.031*bell(v-.69,.22)*sq(sin(a*2))),.5+s*.237+.188*(u-.5),v];
          },false,s>0);
          // Belong to the same swinging range as the parent tress.
          for(let k=0;k<7;k++){
            const sign=k%2?-1:1,a=sign*(.675+.721*fibre()),drift=.0024+.0031*fibre();
            const w=.00036+.00059*fibre(),end=.831+.164*fibre(),curve=turn*fibre();
            paint(1,23,(u,t)=>{
              const v=mix(.142,end,t),bow=sin(PI*t);
              const d=sign*drift*(.81+.19*sin(t*5+curve))*bow*(.29+v)+w*(u-.5)*(.06+.94*bow);
              return [...tress(a,v,d,.00281*bow-.00106),shade(hairTint,.031*bow),
                .5+s*.237+.188*a/turn+w*(u-.5)*1.93,v];
            },false,s>0);
          }
          finish();
        }
      }
      if(weaver){
        // Flowing ribbons emerging from the hairpin under the rear knot.
        g.material=6;
        for(const s of [-1,1]){
          const root=illustratedRibbon(grooming,s,phaseB,0);
          const finish=suspend(3,[root[0],chin+root[1],root[2]]);
          paint(5,26,(u,v)=>{
            const w=.0141*(.703+.277*sin(PI*v))*(1-.56*v**5);
            const q=illustratedRibbon(grooming,s,phaseB,v);
            const x=q[0]+w*(u-.5),y=chin+q[1]+.005*sin(PI*u)*v,z=q[2]+.004*sin(PI*u);
            return [x,y,z,u<.18||u>.82?shade(gold,-.041):shade(cord,.071*sin(v*18.73))];
          },false,true);
          finish();
        }
        g.material=2;
      }
    }
    hairUV=false;
    if(anime&&guard){
      illustratedGuardHelm(g,2,chin,seed,paint,lathe,tube,egg,shade,blend);
    }else if(guard){
      g.material=5;
      lathe([[chin+.152,.118,.134,0,-.008,0,gold],[chin+.162,.117,.134,0,-.008],
        [chin+.175,.102,.122,0,-.009],[chin+.222,.092,.108,0,-.011],
        [chin+.254,.068,.077,0,-.013],[chin+.273,.025,.026,0,-.014,0,gold],
        [chin+.284,.023,.024,0,-.014,0,'#9a372a'],[chin+.319,.008,.009,0,-.068]],'#465458',32);
      for(const side of [-1,1]){
        // Articulated cheek and nape guards with rolled metal edges.
        paint(16,9,(u,v)=>{
          const a=mix(1.184,2.926,u),w=.1023-.0051*v+.0046*sin(PI*v);
          const h=.042+.105*v+.019*(1-u)*sq(1-v)+.0038*sin(PI*u);
          const edge=v<.095||u<.119||u>.91;
          return [side*w*sin(a),chin+h,-.014+.114*cos(a),
            edge?'#8f734e':shade('#39494b',.043*sin(v*turn*4))];
        },false,side<0);
        for(let k=0;k<4;k++){
          const a=1.281+.394*k;
          egg(side*.1032*sin(a),chin+.067,-.014+.114*cos(a),.0028,.0028,.003,'#a88555',7,4);
        }
      }
      for(let i=0;i<16;i++){
        const a=turn*i/16;
        egg(.116*sin(a),chin+.161,.134*cos(a)-.008,.0037,.0037,.0037,'#b58747',6,4);
      }
    }else if(farmer){
      g.material=0;
      lathe([[chin+.158,.285,.294,0,-.01,0,'#875c30'],[chin+.166,.285,.294,0,-.01,0,'#ac7e41'],
        [chin+.18,.256,.267,0,-.01],[chin+.249,.123,.137,0,-.01],[chin+.299,.031,.036,0,-.01],
        [chin+.303,.002,.002,0,-.01]],'#c39756',40);
      for(let i=0;i<32;i++){
        const a=turn*i/32;
        const p=[sin(a)*.2835,chin+.167,cos(a)*.289-.01];
        const q=[sin(a)*.122,chin+.25,cos(a)*.137-.01];
        tube(p,q,.0018,.00147,'#98703b',5);
        tube(q,[sin(a)*.032,chin+.299,cos(a)*.036-.01],.0015,.001,'#98703b',5);
      }
      for(const s of [-1,1]){
        const a=[s*.115,chin+.185,-.002],b=[s*.078,chin+.054,.032];
        const c=[s*.033,chin+.003,.052],d=[0,chin-.012,.055];
        tube(a,b,.0017,.0016,'#816041',6);
        tube(b,c,.0016,.00156,'#82613f',6);
        tube(c,d,.00156,.00154,'#82613f',6);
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
        [chin+.275+rise,.001,.002,0,-.042]],ribbon?shade(cloth,-.48):dark,44,7);
      // Piped lower band and a central knot stamped with a tiny disc.
      lathe([[chin+.15,.0987,.1145,0,-.011,0,trim],
        [chin+.152,.0994,.1155,0,-.011],[chin+.153,.0998,.1156,0,-.011]],shade(band,.26),48);
      if(merchant||visor){
        g.material=5;
        egg(0,chin+.158,.105,.0071,.0076,.00163,shade(gold,-.16),14,6);
        egg(0,chin+.158,.1067,.0051,.0054,.00135,merchant?'#708e7e':band,12,5);
        g.material=6;
      }
      for(const side of [-1,1]){
        surface(5,13,(u,v)=>[side*(.054+v*(ribbon? .031:era==='song'? .189:visor? .145:.092)),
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
        [chin+.259,.003,.003,0,-.02]],kerchief,38,7);
      surface(39,5,(u,v)=>{
        const a=turn*u,bend=.009*sin(a-.36)+.003*sin(3*a+.792);
        const r=.106+.0026*sin(v*PI)+.00081*sin(7*a);
        return [r*sin(a),chin+.158+bend+.017*v,-.011+(r+.018)*cos(a)];
      },(u,v)=>v<.19?shade(kerchief,-.161):shade(kerchief,.039),true);
      for(const side of [-1,1])tri([0,chin+.19,-.12],[side*.049,chin+.193,-.111],[side*.093,chin+.014,-.16],kerchief);
    }else{
      const paired=child&&(female||style===0),alternate=weaver&&grooming&&grooming.style!==1;
      if(alternate){
        hairUV=true;
        illustratedCrown(grooming,2,chin,hairTint,paint,shade,g);
        hairUV=false;
      }
      else for(const side of paired?[-1,1]:[0]){
        g.material=2;
        const x=side*.064,coilScale=paired? .667:child? .683:1;
        // Gather the knot as continuous coiled sections. All highlights
        // and wisps sink below the silhouette at their two ends.
        const crest=.00219*cos(phaseA+side)+.0023*side;
        const coil=(a,b,extra=0)=>{
          const u=a+.51*sin(b)+.073*sin(3*a+phaseC)*cos(b);
          const rib=.00134*cos(7*a+2.44*b+phaseA)+.00083*sin(13*a-2.3*b+phaseB);
          const r=.0596+rib+extra;
          return [x+coilScale*(r*sin(u)*cos(b)+crest*sq(sin(b))),
            chin+(paired? .233:.251)+coilScale*((.0574+extra)*sin(b)+.00134*cos(a*3)*cos(b)),
            -.047+coilScale*((r+.0038)*cos(u)*cos(b)-.0038*sin(b))];
        };
        hairUV=true;
        paint(paired?35:42,18,(u,v)=>{
          const a=turn*u,b=(v-.5)*(PI-.031);
          const tone=.014+.017*sin(7*a+phaseA+1.73*v)+.006*sin(23*a+phaseB);
          return [...coil(a,b),shade(hairTint,tone),u,v];
        });
        hairUV=false;
        const coils=paired?12:20;
        for(let j=0;j<coils;j++){
          const a=turn*scatter(),w=.008+.018*scatter();
          const from=-1.414+.55*scatter(),to=.764+.63*scatter();
          const shift=phaseB+scatter()*turn;
          const tint=shade(hairTint,.023+.036*scatter());
          paint(1,11,(u,v)=>{
            const t=sin(PI*v),q=a+.027*sin(shift+v*PI)+w*(u-.5)*(.12+.88*t);
            return [...coil(q,mix(from,to,v),-.00033+.00042*t),blend(hairTint,tint,t)];
          });
        }
        g.material=6;
        lathe([[chin+.224,.054*coilScale,.062*coilScale,x,-.046],
          [chin+.231,.063*coilScale,.068*coilScale,x,-.046,0,trim],
          [chin+.234,.063*coilScale,.067*coilScale,x,-.046]],band,24);
      }
      if(alternate){
        illustratedHairpin(grooming,2,chin,g,paint,egg,tube,shade,blend,gold,suspend);
      }else if(anime&&weaver){
        // Gilt plum blossom comb with enamel petals, stamens and a
        // double droplet chain. Slight foreshortening keeps its profile.
        g.material=5;
        tube([-.104,chin+.228,-.039],[.099,chin+.259,-.021],.0016,.00325,gold,9);
        const center=[.077,chin+.254,-.018];
        const jewel=(x,y,z)=>[center[0]+x,center[1]+y,center[2]+z];
        const plum=era==='myth'?'#8b7abe':era==='han'?'#a74946':'#ac3846';
        for(let k=0;k<7;k++){
          const a=turn*k/7+.317;
          paint(12,8,(u,v)=>{
            const t=turn*u,r=.01241*(.064+.936*sin(PI*v)**.636);
            const x=r*sin(t),y=.003+.031*v;
            const z=r*.443*cos(t)+.00431*sin(v*PI)+.0011*sin(2*t)*v;
            const tint=blend(plum,'#ffbd8c',.15+.47*v*v);
            return [...jewel(x*cos(a)+y*sin(a),-x*sin(a)+y*cos(a),z),shade(tint,.077*cos(t))];
          },true);
          const b=a+.126;
          tube(jewel(0,0,.002),jewel(.016*sin(b),.016*cos(b),.0088),.00064,.00054,gold,6);
          egg(...jewel(.016*sin(b),.016*cos(b),.0088),.00183,.00183,.00183,'#f9d895',7,4);
        }
        egg(...jewel(0,0,.011),.0081,.0081,.0036,gold,12,6);
        egg(...jewel(0,0,.014),.00582,.00582,.00331,'#e9deb5',12,6);
        for(const dir of [-1,1]){
          const a=jewel(.014,-.005,-.003),d=.018+.01*dir;
          const b=jewel(.028+.012*dir,-.063-d,-.004);
          const finish=suspend(4,a);
          tube(a,b,.00071,.00061,gold,7);
          for(const v of [.29,.579,.83])egg(...a.map((p,i)=>mix(p,b[i],v)),.0024,.0024,.0024,'#eedfbe',8,4);
          egg(...b,.00386,.0074,.00386,'#6fac9e',10,6);
          finish();
        }
      }else if(weaver){
        g.material=5;
        tube([-.129,chin+.244,-.035],[.116,chin+.283,-.044],.002,.004,gold);
        for(let i=0;i<5;i++){
          const a=turn*i/5;
          egg(.104+sin(a)*.016,chin+.278+cos(a)*.014,-.04,.012,.012,.008,'#ae493a',8,5);
        }
        egg(.104,chin+.278,-.03,.007,.007,.006,gold,8,5);
        tube([.116,chin+.278,-.044],[.132,chin+.216,-.052],.0016,.00091,gold);
        egg(.132,chin+.216,-.052,.004,.008,.004,'#79a398',7,4);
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
  if(ids&&nextId>65536)throw new RangeError('Portrait morph index overflow');
  g.material=0;
}
