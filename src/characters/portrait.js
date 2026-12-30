'use strict';
// First-person conversation LOD. Anatomical features, sewing, and hair
// are generated from the character seed, without image or model files.
// Material codes shared with the renderer: 0 matte, 1 skin, 2 hair,
// 3 eye, 4 lips, 5 metal, 6 silk. All dimensions are in local metres.
// The same seed selects proportions and wardrobe at both distances.
function buildPortrait(g,job,era,seed,phase=null,pose={}) {
  g.material=0;
  if(phase!=null) return buildPerson(g,job,era,seed,phase);
  const child=job==='child', guard=job==='guard', monk=job==='monk',
    farmer=job==='farmer', weaver=job==='weaver', merchant=job==='merchant',
    healer=job==='healer', sailor=job==='sailor', scholar=job==='scholar';
  const base=figureTools(g,seed,1);
  const tall=child ? .748+base.rand()*.039 : (.995+base.rand()*.047);
  const breadth=guard?1.07:weaver? .91:child? .96:.93+base.rand()*.12;
  const {pick,rand}=figureTools(g,job+'-'+seed,tall,breadth);
  const baseSkin=pick(farmer||sailor?['#ba7c50','#c88a5b','#c29066']:['#d29a72','#dfad83','#c88d68','#ebbe97','#d5a078']);
  const hair=monk?baseSkin:pick(['#211f20','#302a29','#242325','#342b25']);
  const dark='#28252a',linen='#e7d8b4', leather='#654032', gold='#d7a451';
  const byEra={
    tang:['#46716a','#993d32','#be823b','#586e49','#51637c','#b4573d'],
    han:['#8d4536','#574353','#477477','#97663c','#565959'],
    qin:['#47484a','#5d4a3f','#663931','#4f6057','#394a54'],
    ming:['#863a3a','#3c6578','#526347','#6b4c5b','#a3783c'],
    song:['#788a79','#bca882','#547576','#778fa0','#916452'],
    shang:['#9b754d','#997a5e','#796455','#70674e','#915241'],
    myth:['#278784','#ae4942','#66517c','#ba8d3f','#345372']
  };
  const dye=pick(byEra[era]||byEra.tang), accent=pick(['#ad4834','#355962','#6f4146','#648166','#cc994f']);
  const cloth=guard?'#445055':monk?pick(['#b36931','#995332','#a78748']):farmer?pick(['#876a4c','#7f8062','#a98757']):healer?'#c8c4a6':scholar?pick(['#c7b995','#557489','#699184']):dye;
  const band=guard?'#923328':monk?'#91442b':merchant?gold:accent;
  const skirt=weaver||child?accent:guard?'#723e34':monk?'#954531':cloth;
  const trouser=pick(['#484650','#4b514b','#52463d','#4b5c68']);
  const {sin,cos,abs,sqrt,exp,pow,max,min,PI,hypot}=Math, turn=2*PI;
  const fabric=(weaver||merchant||scholar||era==='myth')?6:0;
  // Gaussian influences below 0.000006 are smaller than a screen-space
  // fraction of a pore. Most samples lie outside the local feature.
  const bell=(x,w)=>{const r=x/w,t=r*r;return t>12?0:exp(-t)};
  const sq=x=>x*x;
  const mix=(a,b,t)=>a+(b-a)*t, cut=(x,l=0,h=1)=>max(l,min(h,x));
  const smooth=(a,b,x)=>{const t=cut((x-a)/(b-a));return t*t*(3-2*t)};
  const blink=cut(+pose?.blink||0), speak=cut(+pose?.speak||0);
  const vec=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
  const unit=v=>{const d=1/(sqrt(v[0]*v[0]+v[1]*v[1]+v[2]*v[2])||1);return [v[0]*d,v[1]*d,v[2]*d]};
  const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
  // Low-frequency shape variations move skin, brows, hair and all facial
  // attachments together. This keeps eyelids and the cornea registered.
  const morph=figureTools(g,'shape/'+seed+'/'+job,1).rand;
  const shape=()=>2*morph()-1;
  const chin=child?1.402:weaver?1.419:1.425, youth=child||weaver;
  const templeSpan=.034*shape()+(monk? .034:scholar?-.014:0);
  const templeHeight=.0041*shape()+(monk?-.0021:0);
  const lowFace=.09*shape()+(monk||guard? .078:child?-.064:weaver?-.022:0);
  const lowerBreadth=.05*shape()+(guard? .045:merchant? .062:monk? .017:0);
  const angleBias=.0021*shape(),skew=.001*shape(),chinHeight=.003*shape();
  const lowerNeck=monk?1.003:weaver||child? .952:.984;
  const shoulderSet=(monk? .095:weaver? .071:guard? .014:.049)+.012*shape();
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
    return [x*breadth*tall,y*tall,z*tall];
  };
  // Accessory details must use the same anatomical transform as their host.
  const tri=(a,b,c,col)=>g.tri(pt(a),pt(b),pt(c),col);
  const quad=(a,b,c,d,col)=>{tri(a,b,c,col);tri(a,c,d,col)};
  const blend=(a,b,k)=>{
    const A=parseInt(a.slice(1),16),B=parseInt(b.slice(1),16);
    const r=Math.round(mix(A>>16,B>>16,k)),g=Math.round(mix(A>>8&255,B>>8&255,k)),b2=Math.round(mix(A&255,B&255,k));
    return '#'+(0x1000000+(r<<16)+(g<<8)+b2).toString(16).slice(1);
  };
  const shade=(col,t)=>blend(col,t>0?'#fff1cd':'#180f14',abs(t));
  // Preserve the palette chosen at the other LODs, gently compensating
  // for the additional diffuse scatter used in the portrait shader.
  const skin=blend(shade(baseSkin,baseSkin==='#ebbe97'?-.078:-.044),'#b56756',.044);
  const warm=blend(skin,'#be6250',.15);
  // Parametric patches with shared normals and seam wrap. Normal directions
  // are derived after scaling, including the nonuniform breadth of the body.
  function surface(w,h,at,mat,wrap=false,flip=false,colored=false,relax=null) {
    const cols=wrap?w:w+1, count=cols*(h+1);
    const points=new Array(count),normals=new Array(count),tints=colored?new Array(count):null;
    for(let j=0,k=0;j<=h;j++)for(let i=0;i<cols;i++,k++){
      const v=at(i/w,j/h,j);
      points[k]=pt(v);
      if(colored)tints[k]=v[3];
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
      const A=points[a],B=points[b],C=points[c];
      if(!g.smoothTri && !g.shadedTri){g.tri(A,B,C,color);return}
      const abx=B[0]-A[0],aby=B[1]-A[1],abz=B[2]-A[2];
      const acx=C[0]-A[0],acy=C[1]-A[1],acz=C[2]-A[2];
      const fac=[aby*acz-abz*acy,abz*acx-abx*acz,abx*acy-aby*acx];
      let na=normals[a],nb=normals[b],nc=normals[c];
      if(dot(na,fac)<=0)na=unit(fac);
      if(dot(nb,fac)<=0)nb=unit(fac);
      if(dot(nc,fac)<=0)nc=unit(fac);
      if(colored && g.shadedTri)g.shadedTri(A,B,C,tints[a],tints[b],tints[c],na,nb,nc);
      else if(g.smoothTri)g.smoothTri(A,B,C,color,na,nb,nc);
      else g.shadedTri(A,B,C,color,color,color,na,nb,nc);
    };
    for(let j=0;j<h;j++)for(let i=0;i<w;i++){
      const a=j*cols+i,b=j*cols+(i+1)%cols;
      const color=colored?tints[a]:typeof mat==='string'?mat:mat((i+.5)/w,(j+.5)/h,j);
      face(a,b,b+cols,color);face(a,b+cols,a+cols,color);
    }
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
    surface(5,18,(u,v)=>{
      const x=mix(start,end,v)+(u-.5)*radius, y=mix(from,to,v);
      return [x,y,front(chest,x,y)+offset*smooth(0,.1,v)+.002*sin(u*PI)];
    },(u)=>u<.2||u>.8?shade(c,-.1):c,false,to<from);
  }
  // A low curve below the jaw flows into the upper trapezius. Shallow
  // diagonal ridges from the ear to sternum suggest neck tendons.
  g.material=1;
  const neck=weaver? .92:child? .94:monk? .924:.968;
  const throat=[[1.32,.106,.068,0,-.007],[1.353,.078,.061,0,-.008],
    [1.371,.061,.056,0,-.008],[1.385,.054,.053,0,-.008],
    [1.399,.051,.052,0,-.009],[1.412,.05,.052,0,-.01],
    [1.426,.05,.053,0,-.012],[1.441,.053,.056,0,-.013],
    [1.456,.055,.058,0,-.013],[1.472,.057,.06,0,-.015],[1.52,.056,.063,0,-.017]];
  paint(34,throat.length-1,(u,v,i)=>{
    const [y,w,d,,z]=throat[i],a=(u-.5)*turn;
    const tendon=bell(abs(a)-(.4+v*.99),.19)*bell(y-1.412,.044);
    const hollow=bell(a,.45)*bell(y-1.373,.019);
    const larynx=bell(a,.27)*bell(y-1.406,.011)*(weaver||child? .0011:.00265);
    const sculpt=.0021*tendon-.002*hollow+larynx;
    const darken=.099*bell(y-1.374+.01*cos(a),.013)+.19*bell(y-1.447,.032)*(.68+.32*cos(a))+.032*hollow;
    return [(w*neck+sculpt)*sin(a),y,(d+sculpt)*cos(a)+z,shade(skin,.017*tendon-darken-.034)];
  },true);
  g.material=fabric;
  // The over-robe and both lapels share a single continuous mesh from
  // the breast to the throat, including all seams visible from above.
  const lapels=[.911,.945,.982,1.007,1.038,1.065,1.1,1.129,1.157,1.184,
    1.213,1.239,1.262,1.285,1.303,1.313,1.326,1.337,1.345,1.352,1.361,1.37,1.377,1.381,1.384];
  const back=shade(linen,-.13), trim=shade(band,-.23);
  function shoulder(t,side,j) {
    const y=lapels[j], [,w,d,,z=0]=section(chest,y);
    const upper=cut((y-1.157)/.207);
    const edge=.0018+.049*upper**1.58;
    const inner=min(.768*w,edge), outer=min(.91*w,inner+.041);
    const center=t<=.25?inner*t*4:t<=.5?mix(inner,outer,t*4-1):0;
    const a=t<=.5?Math.asin(center/w):mix(Math.asin(outer/w),PI,t*2-1);
    const x=sin(a)*w;
    const seam=cut((y-1.13)/.04);
    const arch=(t>=.25&&t<=.5)?(.0018*sin((t-.25)*4*PI)+.0012*bell(t-.322,.029)+.001*bell(t-.461,.016))*seam:0;
    const wrapFold=seam*(.0017*bell(y-(1.303-.43*x*side),.009)-.0012*bell(y-(1.31-.43*x*side),.009))*(1-smooth(.16,.27,t));
    const folds=(.0024*sin(a*8+vCurve(y,side))+.0014*cos(a*13-9*y))*
      (1-smooth(1.262,1.369,y))*smooth(.44,.7,t)*(1-smooth(.89,1,t));
    const drape=x+.04*side*cos(y*8)+.45*(y-1.23);
    const wrinkle=.0026*bell(drape-.128,.023)*sin(drape*147)*smooth(.36,.58,t)*bell(y-1.239,.121)*(1-smooth(.89,1,t));
    const tend=arch+folds+wrinkle+wrapFold;
    const opening=.017*(1-smooth(0,.548,t))*smooth(1.28,1.394,y);
    return [side*(w+tend)*sin(a),y-opening,z+(d+tend)*cos(a)];
  }
  function vCurve(y,side){return 22*(y-1.237)*(y-1.237)+side*4.7*y}
  for(const side of [-1,1]){
    surface(32,lapels.length-1,(u,v,j)=>shoulder(u,side,j),(u,v,j)=>{
      if(lapels[j]<1.157)return cloth;
      if(u<.25)return back;
      if(u<.3125)return linen;
      if(u<.344)return shade(linen,-.16);
      if(u<.436)return band;
      if(u<.469)return trim;
      return cloth;
    },false,side<0);
    // Tiny, spaced stitches follow the lapel rather than floating above it.
    for(let k=0;k<26;k++){
      const j=8+Math.floor(k/2),t=(k%2)/2;
      const a=shoulder(.40625,side,j),b=shoulder(.40625,side,j+1);
      const st=(f,r)=>[mix(a[0],b[0],f)+r,mix(a[1],b[1],f),mix(a[2],b[2],f)+.00075];
      quad(st(t,-.00038),st(t,.00038),st(t+.28,.00038),st(t+.28,-.00038),shade(band,.34));
    }
  }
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
    const grasp=s>0&&(guard||farmer), bundle=s<0&&(weaver||scholar);
    const x=s*(grasp? .351:.294),y=grasp? .993:.826,z=grasp? .183:bundle? .079:.04;
    const sleeve=[[y,.057,.067,x,z,0,linen],[y+.026,.06,.068,x,z,.001,band],
      [y+.034,.081,.084,x,z,.003,shade(band,.14)],[y+.042,.081,.085,x,z,.003,band],
      [y+.063,.081,.085,x,z,.003],[y+.082,.079,.086,x,z,.003],
      [grasp?1.119:1.003,.089,.092,s*.291,grasp? .074:.009,.006],
      [grasp?1.145:1.077,.085,.097,s*.269,.001,.008],
      [1.217,.085,.094,s*.215,-.003,.005],[1.251,.084,.094,s*.205,0,.003],
      [1.287,.077,.087,s*.193,0,.002],[1.309,.067,.073,s*.184,0,.001],
      [1.321,.055,.063,s*.172,0],[1.332,.036,.044,s*.16,0],[1.334,.015,.016,s*.143,0]];
    lathe(sleeve,cloth,22,7,s);
    g.material=1;
    // Palms face the thighs; the thumb opposes the curled fingertips.
    if(grasp){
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
    g.material=0;
    if(grasp) {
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
      const a=x+.022,b=y-.046,d=scholar? .15:.19;
      tube([a,b,z-d],[a,b,z+d],.032,.032,scholar?linen:band,12);
      for(const t of [-1,1])egg(a,b,z+t*d,.034,.034,.007,leather,9,5);
    }
  }
  if(guard) {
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
    crossing(.118,-.155,1.326,.977,.034,.016,monk?'#b67533':leather);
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
  // The first six random draws intentionally match the middle-distance LOD.
  // Subsequent detail uses isolated streams, so blinking never re-rolls a face.
  g.material=1;
  const wide=(child?1.123:1)*(.957+.092*rand());
  const faceRng=figureTools(g,'face-'+seed,1).rand;
  const vary=()=>2*faceRng()-1;
  const jawRatio=(youth? .989:1.013)+.076*vary();
  const lipSlope=(faceRng()-.41)*.0049+(guard?-.001:monk? .001:0);
  const cheek=(youth? .004:.003)+faceRng()*.0022;
  const eyeX=(.0307+.0027*rand())*(1+(wide-1)*.55)+.0011*shape();
  const eyeY=.110+rand()*.005+(weaver? .0017:monk?-.0025:0), eyeH=((child? .00546:weaver? .00437:monk? .00365:.00415)+rand()*.00092)*(1+.074*shape());
  const mouthW=(.021+.0034*rand()+.00175*shape()+(monk? .0021:0))*wide*(1-.13*speak);
  const nose=(child? .013:weaver? .016:monk? .021:.018)+rand()*.0056;
  const gaze=.0013*(rand()-.5), tilt=(guard? .0022:monk?-.0009:weaver? .00168:.0006)+rand()*.0008+.00049*shape();
  const beard=!child&&!monk&&!weaver&&!healer&&(merchant||rand()>.59);
  const sideBias=vary(),browArch=vary(),browWidth=vary(),lidFold=vary();
  const eyeBias=.00084*vary(),smirk=.00088*vary(),philtrum=.0014*vary();
  const alar=(monk? .013:weaver? .0106:.0118)+.00125*vary(),deviation=.00145*vary(),ridge=(monk? .0125:.0107)+.00186*vary();
  const nostril=(monk? .0665:weaver? .0695:.068)+.0019*vary(),noseTip=nostril+.01+.0015*vary();
  const faceFlat=(weaver? .775:.806)+.077*vary(),hollow=.0017+.00127*vary();
  const cheekX=.045+.003*vary(),chinZ=.0024*vary(),forehead=.0021*vary();
  const eyeDepth=.0054+.0016*vary(), lipVolume=(monk? .82:1)+.175*vary(),malar=.003*vary();
  const maturity=child?0:weaver? .12+.27*faceRng():monk? .78+.2*faceRng():.12+.87*faceRng();
  const part=.019*vary(), arch=.005*vary(),partSide=part<0?-1:1;
  const sunWear=farmer||sailor||guard? .11:.02;
  const freckles=shape()>.27&&!monk;
  const crowFeet=smooth(.31,.85,maturity);
  const browLift=.0013*shape(),bridgeWidth=1+.086*shape();
  const noseWidth=.0028*shape(), lipShape=shape();
  const cheekTone=.125*shape(), upperLipSwing=shape()*.0006;
  const laughLine=.00066+.00104*maturity;
  const foreheadLines=monk||maturity>.73;
  const blush=blend(skin,'#cc6a58',youth? .31:.25);
  const profile=[
    [0,.017,.029,.05],[.004,.027,.041,.041],[.009,.037,.055,.03],[.016,.046,.064,.022],
    [.025,.054,.072,.0135],[.035,.060,.079,.006],[.043,.063,.083,.0025],
    [.052,.066,.087,-.002],[.061,.069,.091,-.006],[.072,.073,.095,-.0105],
    [.083,.076,.096,-.0107],[.095,.078,.098,-.011],[.108,.0785,.099,-.012],
    [.12,.0788,.101,-.013],[.131,.0785,.102,-.013],[.14,.079,.104,-.013],
    [.155,.0805,.105,-.013],[.172,.081,.104,-.013],[.188,.079,.099,-.014],
    [.204,.072,.091,-.016],[.218,.063,.077,-.018],[.229,.051,.061,-.019],
    [.236,.035,.042,-.019],[.240,.016,.018,-.019],[.241,.001,.001,-.019]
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
    let width=interp(1)*wide*(1+(jawRatio-1)*bell(h-.034,.043)),depth=interp(2);
    if(monk){
      // Bring the crown to a tangent ellipsoid with no angular rim.
      const dome=sqrt(max(.00011,1-sq((h-.147)/.094))),t=smooth(.141,.181,h);
      width=mix(width,.0813*wide*dome,t);
      depth=mix(depth,.1058*dome,t);
    }
    row=[width,depth,interp(3)+chinZ*bell(h-.012,.028)+forehead*bell(h-.166,.047)];
    rowCache.set(key,row);
    return row;
  }
  const jawDrop=h=>speak*.0115*(1-smooth(.003,.057,h));
  const peakShift=h=>deviation*bell(h-noseTip,.028);
  const level=(x)=>eyeY+eyeBias*cut(x/eyeX,-1,1);
  const hairline=(a)=>{
    const f=cos(a),s=sin(a);
    const base=.05+.134*pow(cut((f+.125)/1.125),1.04)+
      arch*bell(s,.65)+.003*sq(sin(a*4.7))-.0034*bell(s-part*7,.14)*max(0,f)+
      .003*sideBias*sin(2*a);
    // A cut-out around the pinna keeps swept-back hair behind the ear.
    return base+(.126-base)*bell(f-.022,.227);
  };
  function sculpt(x,h) {
    if(h>.188)return 0;
    const ax=abs(x), E=ax-eyeX, hEye=h-level(x);
    const mid=x-peakShift(h), an=abs(mid), r=an-alar;
    const oval=E*E/(.020**2)+sq((hEye-.0006)/.014);
    // Orbit and brow. The saddle between the brows gives way to a broad
    // bridge, a cartilaginous tip, alar wings and a shallow alar crease.
    const orbital=.0028*bell(E,.023)*bell(hEye-.021,.012)
      +.0023*bell(ax,.014)*bell(h-.133,.018)
      -eyeDepth*exp(-oval)
      +.00081*bell(E,.017)*bell(hEye+.008,.0061)
      -(.0002+.0006*maturity)*bell(E+.004,.017)*bell(hEye+.013,.0057)
      -.0011*bell(ax-.064,.011)*bell(h-.126,.023);
    const bridge=an>.035||h>.183?0:nose*(.566*bell(mid,ridge*bridgeWidth)*bell(h-noseTip-.018,.037)+
      .632*bell(mid,.0107+.26*noseWidth)*bell(h-noseTip,.0108)+
      .408*bell(r,.0062)*bell(h-nostril-.0045,.0065))+
      .0054*bell(mid,.0046)*bell(h-nostril-.0006,.0068)
      -.0014*bell(r-.006,.0029)*bell(h-nostril-.004,.008)
      -.00132*bell(r+.003,.0034)*bell(h-nostril,.0024)
      -.0011*bell(r-.0018,.0038)*bell(h-nostril-.011,.0044);
    // Malar fat pad, buccal hollow, philtrum, nasolabial folds and lip shelf.
    const cheeks=cheek*bell(ax-cheekX,.023)*bell(h-.091-malar,.019)
      +(child? .003:.001)*bell(ax-.039,.027)*bell(h-.069,.023)
      -.0017*maturity*bell(ax-.049,.021)*bell(h-.059,.021)
      -laughLine*bell(ax-(.019+.361*(.069-h)),.0043)*bell(h-.056,.017);
    const muzzle=h>.116?0:.0055*bell(x,.029)*bell(h-.047,.019)-
      .00085*bell(x,.0036)*bell(h-.057,.006)+
      .00045*bell(ax-.0046,.0029)*bell(h-.056,.007)
      -.0011*bell(ax-mouthW,.0041)*bell(h-.045,.005)
      -hollow*bell(x,.018)*bell(h-.032,.0047)
      +.0033*bell(x,.021)*bell(h-.016,.011)
      -.0025*speak*bell(x,.021)*bell(h-.041,.012);
    const temple=.00069*crowFeet*bell(E-.019,.012)*bell(hEye+.005,.009)*sin(hEye*633+E*201);
    return orbital+bridge+cheeks+muzzle+temple+.00095*sideBias*(x/.05)*bell(h-.07,.053);
  }
  const faceZ=(x,h)=>{
    const [w,d,z]=cranium(h), c=sqrt(max(.000001,1-sq(x/w)));
    return z+d*pow(c,faceFlat)+sculpt(x,h)*c;
  };
  const skull=(a,h)=>{
    const [w,d,z]=cranium(h),c=cos(a),x=w*sin(a);
    return [x,chin+h-jawDrop(h),c>=0?z+d*pow(c,faceFlat)+sculpt(x,h)*c-jawDrop(h)*.16:z+d*c];
  };
  const backSkin=shade(skin,-.063);
  function pigment(a,h,x) {
    if(cos(a)<0)return backSkin;
    const ax=abs(x),front=max(0,cos(a)),dx=ax-eyeX,dy=h-level(x);
    const side=front<.12? .1:.02;
    const temples=.03*bell(ax-.068,.016)*bell(h-.12,.033);
    const eyeSocket=.121*bell(dx,.022)*bell(dy-.003,.011)+
      (.02+.032*maturity)*bell(dx,.019)*bell(dy+.01,.0055);
    const noseRoot=ax>.035?0:.113*bell(ax-alar-.002,.0043)*bell(h-nostril-.003,.0075)+
      .168*bell(ax,.018)*bell(h-nostril+.002,.0038);
    const mouthShadow=.088*bell(ax,.016)*bell(h-.034,.004)+
      .064*bell(ax-mouthW,.004)*bell(h-.044,.005);
    const cheekbone=.069*bell(ax-cheekX+.002,.019)*bell(h-.097,.012);
    const crease=foreheadLines? .035*sq(sin(h*351+1.26*cos(x*56)))*bell(x,.036)*bell(h-.157,.015):0;
    const foreheadGlow=.044*bell(x,.044)*bell(h-.162,.021)-crease;
    const noseShine=.07*bell(x-deviation,.006)*bell(h-noseTip-.005,.025);
    const tint=blend(skin,blush,cut(
      (.62+cheekTone)*bell(ax-cheekX,.025)*bell(h-.084,.021)
      +.46*bell(ax,.018)*bell(h-noseTip,.014)
      +.43*bell(ax,.031)*bell(h-.044,.008)
      +.12*bell(dx,.014)*bell(dy,.014)));
    const jawShade=.14*bell(h,.012);
    const weathered=sunWear*bell(h-.097,.039);
    const hollowEye=.019*crowFeet*bell(dx-.012,.016)*bell(dy+.01,.009);
    const nasolabial=.039*maturity*bell(ax-(.019+.361*(.069-h)),.0038)*bell(h-.056,.017);
    const fringe=monk?0:.13*bell(h-hairline(a),.01);
    return shade(tint,front*(foreheadGlow+cheekbone+noseShine-eyeSocket-noseRoot-mouthShadow-temples)
      -jawShade-fringe-side*(1-front)-weathered-nasolabial-hollowEye);
  }
  const rows=[0,.002,.004,.007,.011,.016,.021,.025,.029,.032,.035,.038,.041,
    .044,.047,.05,.053,.056,.059,.062,.064,.066,.068,.07,.072,.074,.076,
    .078,.08,.082,.085,.088,.091,.094,.097,.1,.103,.106,.109,.112,.115,
    .118,.121,.124,.127,.13,.134,.138,.142,.147,.152,.157,.162,.168,.174,
    .18,.186,.192,.198,.204,.21,.216,.222,.228,.232,.235,.237,.239,.24,.241];
  const angle=u=>{const t=(u-.5)*2;return t*(.89+(PI-.89)*t*t)};
  paint(94,rows.length-1,(u,v,j)=>{
    const a=angle(u),h=rows[j],q=skull(a,h);
    return [...q,pigment(a,h,q[0])];
  },true);
  // Close the chin under the jaw with its own shadow tone.
  egg(0,chin+.005-jawDrop(0),.047-.002*speak,.024,.006,.031,shade(skin,-.09),12,5);
  for(const s of [-1,1]){
    // Soft rim under each nostril with an oblique, recessed dark center.
    paint(15,4,(u,v)=>{
      const a=turn*u,rad=.04+v*.96;
      const x=peakShift(nostril)+s*(alar*.76+.00368*cos(a)*rad);
      const h=nostril+.00122*sin(a)*rad-.00079*cos(a)*rad+s*sideBias*.00029;
      const z=faceZ(x,h)+.00059+.00084*bell(v-.72,.29);
      const c=blend('#57302c',warm,smooth(.39,1,v));
      return [x,chin+h,z,c];
    },true,s>0);
    // Helix, antihelix forks, conchal bowl, tragus and hanging lobe are
    // oriented outward and forward, so the rim remains visible in profile.
    const ear=s*.0767*wide;
    const point=(x,h,z)=>[ear+s*(x*.54+z*.806),chin+.096+h,.004+z*.59-x*.832];
    const earTone=blend(skin,'#bc6551',.29);
    egg(ear-s*.002,chin+.096,-.003,.009,.026,.013,shade(earTone,-.066),12,7,-s*.14);
    paint(22,9,(u,v)=>{
      const a=turn*u, r=.032+.968*v;
      const x=.016*r*cos(a)*(1+.18*sin(a));
      const y=.030*r*sin(a);
      const z=.0062+.0058*bell(r-.802,.164)+.002*bell(r-.42,.099)-.0016*bell(r-.22,.24);
      const tone=shade(earTone,-.246*bell(r-.23,.42)+.093*bell(r-.832,.12));
      return [...point(x+.0015*r,y,z),tone];
    },true,s>0);
    const earLine=(a0,a1,len,amp,rise,c)=>{
      paint(6,len,(u,v)=>{
        const t=mix(a0,a1,v),r=amp*(.19+.81*sin(v*PI)**.68);
        const x=(.014+cos(u*turn)*r)*cos(t)*(1+.22*sin(t));
        const h=(.026+cos(u*turn)*r)*sin(t);
        return [...point(x+.001,h,rise+sin(u*turn)*r),c];
      },true,s<0);
    };
    earLine(-1.24,2.76,20,.0023,.0106,shade(earTone,.061));
    egg(ear+s*.002,chin+.073,.006,.008,.009,.009,earTone,8,5);
    egg(...point(-.006,-.004,.01),.004,.006,.004,warm,8,5);
    for(const branch of [-1,1]){
      surface(6,6,(u,v)=>{
        const x=.003+v*v*.0053*branch+.0015*cos(u*turn);
        const h=mix(.0003,.0128,v),z=.0081+.0017*sin(u*turn)-v*v*.002;
        return point(x,h,z);
      },shade(earTone,-.052),true,s<0);
    }
    if(weaver){
      g.material=5;
      egg(...point(-.001,-.023,.009),.0027,.0027,.0027,gold,8,4);
      tube(point(-.001,-.023,.009),point(-.001,-.045,.009),.00084,.00076,gold);
      egg(...point(-.001,-.045,.009),.0039,.006,.0039,'#d6b977',9,6);
      g.material=1;
    }
  }
  // A few irregular low-contrast sun spots follow the cheek surface.
  if(freckles||sunWear>.08) {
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
  const irisBase=pick(['#654738','#49332b','#583828','#543a2d','#604134']);
  const brow=child?shade(hair,.077):monk?'#50392f':hair;
  const eyeW=(child? .0164:weaver? .01595:.0155)*wide*(1+.033*shape());
  const eyelidTint=blend(skin,'#a15643',.173);
  for(const side of [-1,1]){
    // q moves from the tear duct to the outer corner on each eye. The
    // asymmetric upper and lower contour close on the same curved seam.
    const y0=eyeY+side*eyeBias, height=eyeH*(1+.046*side*sideBias);
    const targetX=side*(eyeX-.00038)+gaze,targetY=y0+.00025-.00018*side*sideBias;
    const eye=(q)=>{
      const x=side*(eyeX+eyeW*q);
      const y=y0+(tilt*.74+.00019*side*sideBias)*q-.00038*(1-q*q);
      const arc=pow(max(.00008,1-q*q),.745);
      const upper=y+height*arc*(.99-.09*q), lower=y-height*.699*arc*(1+.132*q);
      const seam=y-.00179*arc;
      return {x,y,arc,upper,lower,hi:mix(upper,seam,blink),lo:mix(lower,seam,blink)};
    };
    // Corneal surface is convex, following the orbit at both corners.
    const lens=(x,h)=>faceZ(x,h)+lensOffset(x,h);
    const lensOffset=(x,h)=>{
      const q=(side*x-eyeX)/eyeW,dx=x-targetX;
      return .00067+.0026*(1-q*q)-.00054*sq((h-y0)/.0052)+.00059*bell(dx,.0057)*bell(h-targetY,.0056);
    };
    if(blink<.981){
      g.material=3;
      paint(28,7,(u,v)=>{
        const t=(2*u-1)*.996,{x,hi,lo}=eye(t), h=mix(lo,hi,v);
        const white=blend('#d7cfc3','#c2766a',.58*smooth(.46,1,-t)+.42*smooth(.56,1,t));
        const c=shade(white,-.155*smooth(.56,1,v)-.077*abs(t)-.04*(1-v));
        return [x,chin+h,lens(x,h),c];
      },false,side<0);
      for(const inner of [false,true]){
        const radius=inner? .00282:.00602;
        const w=inner?14:25,h=inner?6:13;
        paint(w,h,(u,v)=>{
          const t=(2*u-1)*.997,x=targetX+radius*t;
          const {hi,lo}=eye((side*x-eyeX)/eyeW);
          const k=radius*sqrt(1-t*t);
          const bot=cut(targetY-k,lo,hi-.000014),top=cut(targetY+k,bot+.000009,hi);
          const y=mix(bot,top,v);
          const r=hypot(t,(y-targetY)/radius),angle=Math.atan2(y-targetY,x-targetX);
          const irisLight=.126*max(0,sin(-angle))+.049*sin(angle*28+sin(37*angle)+r*4)+.031*cos(angle*41-r);
          const ring=shade(irisBase,irisLight-.19*smooth(.72,1,r)-.26*smooth(.54,.32,r)-.17*smooth(.66,1,v));
          const pigment=inner?shade('#18171a',.035*(1-r)):blend(ring,'#251c1b',smooth(.81,.97,r));
          return [x,chin+y,lens(x,y)+(inner? .00046:.00023),pigment];
        });
      }
      // A pair of catchlights rides the lens, clipped out as the eyelid passes.
      for(const [dx,dy,r,col] of [[-.00189,.00129,.00085,'#fff9e5'],[.00208,-.00144,.00047,'#d0bca1']]){
        const x=targetX+dx, y=targetY+dy;
        const {hi,lo}=eye((side*x-eyeX)/eyeW);
        if(y+r<hi&&y-r>lo)egg(x,chin+y,lens(x,y)+.00054,r,r*.87,r*.4,col,8,4);
      }
      g.material=1;
      const duct=eye(-.93);
      egg(duct.x,chin+duct.y,lens(duct.x,duct.y)+.00011,.00139,max(.00027,.00101*(1-blink)),.00055,'#b47669',8,4);
    }
    for(const upper of [false,true]){
      g.material=1;
      const lid=(q,v)=>{
        const {x,arc,hi,lo,upper:rim,lower:lash}=eye(q),edge=upper?hi:lo;
        const span=(upper? .0137:.0148)*(.3+.7*arc);
        const end=upper?rim+span:lash-span;
        const h=mix(edge,end,v);
        const z=lensOffset(x,edge);
        const raise=upper? .00071:.00032;
        const fold=upper? .63+.09*lidFold:.68;
        const height=mix(z+.00029,-.00014,smooth(-.06,.92,v))
          +raise*bell(v-.21,.167)*arc-.00048*bell(v-fold,.139)*arc*(upper?1:.18);
        const d=v<.15?-.086*bell(v,.063):-(upper? .091:.022)*bell(v-fold,.121);
        const tone=shade(blend(eyelidTint,skin,smooth(.2,.65,v)),d+.018*bell(v-.25,.19)-.03*abs(q));
        const tint=pigment(Math.asin(cut(x/cranium(h)[0],-1,1)),h,x);
        return [x,chin+h,faceZ(x,h)+height,blend(tone,tint,smooth(.04,.69,v))];
      };
      const levels=[0,.045,.11,.195,.28,.4,.51,.61,.72,.84,1];
      // Blend toward the orbital plane where the thin lid merges into the
      // cheek. A hard normal break here looks like a separate, pasted eye.
      paint(26,levels.length-1,(u,v,j)=>lid((u*2-1)*.995,levels[j]),false,(side<0)!==(!upper),(n,u,v)=>{
        const q=(u*2-1)*.995, {x,arc,hi,lo,upper:rim,lower:lash}=eye(q);
        const span=(upper? .0137:.0148)*(.3+.7*arc);
        const r=levels[Math.round(v*(levels.length-1))];
        const h=upper?mix(hi,rim+span,r):mix(lo,lash-span,r);
        const dx=.00083, dh=.00087;
        const offset=faceZ(x,h);
        const tangent=(faceZ(x-dx,h)-offset)/(dx*breadth);
        const rise=(faceZ(x,h-dh)-offset)/dh;
        const surfaceN=unit([tangent,rise,1]);
        const softness=mix(upper? .13:.29,1,smooth(.07,.77,r));
        return unit([mix(n[0],surfaceN[0],softness),mix(n[1],surfaceN[1],softness),mix(n[2],surfaceN[2],softness)]);
      });
      // Thin lash line with tapered corners, separate from the eyelid.
      g.material=2;
      paint(24,2,(u,v)=>{
        const t=mix(-.94,.99,u),edge=lid(t,0);
        const w=(upper? .00102:.00028)*(.14+.86*sin(PI*u)**.67);
        return [edge[0],edge[1]+(upper?1:-1)*v*w,edge[2]+.00022,
          upper?blend('#34201f',hair,u*.46):shade(eyelidTint,-.31)];
      },false,(side<0)!==(!upper));
      const lashes=upper?15:7;
      for(let i=0;i<lashes;i++){
        const q=mix(upper?-.77:-.29,.93,(i+.42+.12*vary())/lashes);
        const edge=lid(q,0),length=(upper? .0032:.00174)*(.79+.32*faceRng());
        const drift=side*(q*.00141+.00021), flip=(side<0)!==(!upper);
        surface(1,3,(u,v)=>[edge[0]+v*drift+(u-.5)*side*.00041*(1-v*.95),
          edge[1]+(upper?1:-1)*length*(.19*v+.43*v*v),
          edge[2]+.00021+length*v],upper?shade(hair,.034):shade(eyelidTint,-.39),false,flip);
      }
    }
    g.material=2;
    const browShape=t=>{
      const x=side*(eyeX+t*.0228*wide-.00037);
      const h=y0+(guard? .0157:monk? .0162:.0182)+browLift+(.00291+.00162*browArch)*(1-(t-.14)**2)
        +t*(guard? .0033:monk?-.0017:weaver? .00065:.00119)+side*.00113*sideBias-.0031*max(0,t-.28)**2;
      const width=(weaver? .0049:monk? .0071:.0063)*(1+.17*browWidth)*
        (.35+.68*pow(max(0,1-t*t),.51))*(1-.255*t);
      return [x,h,width];
    };
    paint(24,6,(u,v)=>{
      const t=(2*u-1)*.99,[x,h,w]=browShape(t),y=h+(v-.5)*w;
      const edge=smooth(.166,.5,abs(v-.5))*.578+.435*smooth(.655,1,abs(t));
      const color=blend(brow,skin,cut((weaver? .259:monk? .287:.181)+edge,0,.946));
      return [x,chin+y,faceZ(x,y)+.00076+.00052*sin(v*PI),color];
    },false,side<0);
    for(let k=0;k<42;k++){
      const start=mix(-.984,.875,(k+.75*faceRng())/42);
      const d=.06+.11*faceRng(),slant=.54+faceRng()*.58;
      const c=blend(shade(brow,faceRng()*.093),skin,.125+.22*abs(start));
      surface(1,3,(u,v)=>{
        const t=start+d*v,[x,y,w]=browShape(t);
        const h=y+w*(v*slant-.48)+.00042*(u-.5)*(1-v*.91)+.00049*sin(v*PI);
        return [x,chin+h,faceZ(x,h)+.00137];
      },c,false,side>0);
    }
  }
  // Mouth. Both lips, the dark opening and the exposed portion of the teeth
  // share the same boundary at each horizontal sample.
  g.material=4;
  const baseLip=blend(skin,weaver?'#bd5349':'#aa574c',weaver? .656:.473);
  const mouth=(t)=>{
    const arc=pow(max(.00005,1-t*t),.798);
    const x=t*mouthW+philtrum*.49;
    const line=.0433+philtrum+smirk*t+lipSlope*t*t
      +upperLipSwing*bell(t,.28)-.00038*bell(t,.26)+.00017*bell(abs(t)-.36,.21);
    const hi=line+arc*.0024*speak,lo=line-pow(arc,.884)*.0121*speak;
    const crown=arc*lipVolume*(.00422+(.00143+.00047*lipShape)*bell(abs(t)-.268,.198)-.00035*bell(t,.15));
    const pad=arc*lipVolume*(.00573+.00037*bell(t,.5));
    return {arc,x,line,hi,lo,crown,pad};
  };
  if(speak>.005){
    paint(32,8,(u,v)=>{
      const t=(2*u-1)*.996,{x,hi,lo,arc}=mouth(t),h=mix(lo,hi,v);
      const c=blend('#482326','#aa5254',.83*bell(v-.11,.19)*bell(t,.72));
      return [x,chin+h,faceZ(x,h)+.00181+.00057*arc,c];
    });
    if(speak>.27){
      const width=.79*smooth(.25,.76,speak);
      const enamel=blend('#d9c7a6','#f2e2c3',speak*.44);
      paint(32,3,(u,v)=>{
        const t=(2*u-1)*width,{x,hi,lo,arc}=mouth(t);
        const h=hi-(1-v)*(hi-lo)*(.26+.041*bell(t,.42)+.017*sin(t*33));
        const c=shade(enamel,-.2*v-.095*sq(cos(u*6*PI))-.135*abs(t));
        return [x,chin+h,faceZ(x,h)+.00217+.00084*arc,c];
      });
    }
  }
  for(const upper of [true,false]){
    const levels=[0,.076,.158,.28,.44,.58,.753,.91,1];
    paint(34,levels.length-1,(u,v,j)=>{
      const t=(2*u-1)*.996,{x,hi,lo,arc,crown,pad}=mouth(t);
      const r=levels[j], h=upper?hi+crown*r:lo-pad*r;
      const lipRound=upper? .0014:.00212;
      const offset=.00046+arc*(.00333*(1-r*r)+lipRound*sin(PI*r))-.00078*r**4;
      const light=upper?-.104+.043*bell(r-.66,.14):.092*bell(r-.49,.18);
      const c=shade(blend(baseLip,skin,smooth(.73,1,r)),light-.19*bell(r,.101)-.088*abs(t));
      return [x,chin+h,faceZ(x,h)+offset,c];
    },false,!upper);
  }
  // The facial hair is combed down from the upper lip, then gathered into
  // a small tapered beard. It follows the moving jaw, not the neck.
  if(beard){
    g.material=2;
    const jaw=chin-.0107*speak;
    const bristle=blend(hair,'#746859',.25*maturity);
    for(const side of [-1,1]){
      const moustache=(t,v)=>{
        const x=side*.026*t+philtrum*.49;
        const h=.0576-.013*t*t+.0043*v*(1.1-.4*t)+.00072*sideBias*x;
        return [x,chin+h,faceZ(x,h)+.00152];
      };
      paint(15,3,(u,v)=>{
        const t=mix(.047,1,u);
        return [...moustache(t,v),blend(bristle,skin,.1+.25*t*t+.26*v)];
      },false,side<0);
      const comb=figureTools(g,'beard'+side+seed,1).rand;
      for(let j=0;j<24;j++){
        const start=.04+j*.036+.024*comb(),length=.66+comb()*.78;
        surface(1,4,(u,v)=>{
          const t=start+.115*v;
          const p=moustache(t,1-length*v+.099*u*(1-v*.93));
          p[2]+=.00018+.00118*v;
          return p;
        },shade(bristle,.117*comb()),false,side<0);
      }
    }
    const baseBeard=(a,t)=>{
      const w=.004+.023*pow(t,.78),z=.09-.021*t;
      const r=(.003+.016*t)*(.93+.068*sin(a*9+t*2.03));
      const roots=t**4*(.0055*sq(sin(a))-.0022*cos(a*3+.15));
      return [w*sin(a)+.0019*sideBias*(1-t),jaw-.023+.047*t-roots,z+r*cos(a)+.006*t];
    };
    paint(28,8,(u,v)=>[...baseBeard(u*turn,v),blend(shade(bristle,.03*cos(u*turn*9)-.12*v),skin,.27*smooth(.76,1,v))],true);
    for(let i=0;i<26;i++){
      const a=mix(-1.34,1.34,(i+faceRng())/26);
      surface(1,5,(u,v)=>{
        const p=baseBeard(a+.13*sin(v*PI)+.049*u,v);
        p[2]+=.00038;
        p[1]-=.0035*sin(i);
        return p;
      },shade(bristle,.086*faceRng()));
    }
  }
  if(!monk){
    g.material=2;
    const locks=figureTools(g,'locks-'+seed,1).rand;
    const hairTint=blend(hair,'#776153',.14*maturity);
    // Hair follows the same skull as the face. Each root advances toward
    // the rear knot along a slightly different, continuous swept path.
    const cap=(a0,v,extra=0)=>{
      const start=hairline(a0),fan=sin(a0)*.177+partSide*.057;
      const a=a0+fan*sin(v*PI*.84)+.021*sin(4*a0+3.3*v)*v;
      const h=mix(start,.2409,v),q=skull(a,h),full=weaver||child;
      const ridge=.00086*cos(18*a0+.63*v)+.00054*sin(33*a0-2.1*v);
      const r=(.0062+ridge+(full? .0042:.0013)*bell(v-.47,.28))*(1-v**5)*smooth(-.013,.126,v)
        -.0024*(1-smooth(0,.065,v))+extra;
      return [q[0]+r*sin(a),q[1]+(.008+extra)*v*v,q[2]+r*cos(a)-.014*v*v];
    };
    paint(76,15,(u,v)=>{
      const a=turn*u;
      const raw=.032*sq(cos(11*a+.75*v))+.017*sq(sin(31*a))-.083*(1-v);
      return [...cap(a,v),shade(hairTint,raw)];
    },true);
    const bare=weaver||child;
    const n=bare?161:96;
    for(let i=0;i<n;i++){
      const a=(i+.91*locks())/n*turn;
      const inset=mix(-.021,.106,locks()), stop=mix(bare? .69:.39,.998,locks());
      const w=mix(.0053,.017,locks()),bend=.012*(locks()-.44);
      const sheen=.021+.083*locks(),bound=bare?14:9;
      paint(1,bound,(u,v)=>{
        const t=mix(inset,stop,v);
        const angle=a+bend*sin(v*PI)+w*(u-.5)*(1-.88*v*v);
        const rise=.00033+.00057*sin(v*PI)+.00023*sin(a*6);
        const c=shade(hairTint,sheen*(.25+.75*bell(t-.41,.24))-.021*u);
        return [...cap(angle,t,rise),c];
      });
    }
    // Fine strands on the temples graduate from the root into wisps.
    for(const side of [-1,1]){
      const n=bare?11:5;
      for(let k=0;k<n;k++) {
        const start=mix(1.01,1.344,(k+locks())/n);
        const stop=(bare? .087:.093)+.031*locks();
        const amplitude=.027+.082*locks(),phase=locks()*1.33;
        const width=.008+locks()*.027;
        paint(1,11,(u,v)=>{
          const a=start+amplitude*sin(v*2.7+phase)+v*.045+width*(u-.5)*(1-v*.96);
          const h=mix(.157+.005*sin(start),stop,v);
          const q=skull(side*a,h);
          const dist=.0029+.0038*sq(sin(v*3.34+phase))-.0032*v;
          return [q[0]+side*dist*sin(a),q[1],q[2]+dist*cos(a)+.0012,blend(shade(hair,.024+.026*(1-v)),skin,.23*smooth(.59,1,v))];
        },false,side>0);
      }
    }
    if(guard){
      g.material=5;
      lathe([[chin+.152,.118,.134,0,-.008,0,gold],[chin+.162,.117,.134,0,-.008],
        [chin+.175,.102,.122,0,-.009],[chin+.222,.092,.108,0,-.011],
        [chin+.254,.068,.077,0,-.013],[chin+.273,.025,.026,0,-.014,0,gold],
        [chin+.284,.023,.024,0,-.014,0,'#9a372a'],[chin+.319,.008,.009,0,-.068]],'#465458',32);
      for(const side of [-1,1]) egg(side*.097,chin+.095,-.041,.018,.079,.064,'#394347',14,8);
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
        tube([sin(a)*.281,chin+.168,cos(a)*.29-.01],[sin(a)*.031,chin+.299,cos(a)*.036-.01],.0018,.001,'#98703b',5);
      }
    }else if(merchant||scholar){
      g.material=6;
      const rise=scholar? .04:0;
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
        [chin+.275+rise,.001,.002,0,-.042]],dark,34,7);
      for(const side of [-1,1]){
        surface(3,9,(u,v)=>[side*(.054+v*(era==='song'? .189:.099)),
          chin+.19-.045*v*v+(u-.5)*.024*(1-.3*v),-.084-.098*v+.006*sin(PI*u)],
          shade(dark,.027),false,side>0);
      }
    }else if(sailor||healer) {
      g.material=0;
      const kerchief=healer?linen:accent;
      lathe([[chin+.151,.102,.124,0,-.01,.001,shade(kerchief,-.17)],[chin+.173,.102,.125,0,-.01,.003],
        [chin+.202,.1,.116,0,-.013,.003],[chin+.247,.074,.079,0,-.029,.003],
        [chin+.259,.012,.021,0,-.02]],kerchief,27,7);
      for(const side of [-1,1])tri([0,chin+.19,-.12],[side*.049,chin+.193,-.111],[side*.093,chin+.014,-.16],kerchief);
    }else{
      for(const side of child?[-1,1]:[0]){
        g.material=2;
        const x=side*.081;
        const coil=(a,b,r)=>{
          const u=a+.44*sin(b), rib=.0028*cos(10*a+2*b);
          return [x+(.061+rib+r)*sin(u)*cos(b),chin+.25+(.06+r)*sin(b),
            -.047+(.064+rib+r)*cos(u)*cos(b)];
        };
        paint(23,12,(u,v)=>{
          const a=turn*u,b=(v-.5)*(PI-.052);
          return [...coil(a,b,0),shade(hair,.035*sq(sin(a*5+1.4*v)))];
        },true);
        for(let j=0;j<18;j++){
          const start=turn*(j+.79*locks())/18;
          surface(1,10,(u,v)=>coil(start+.033*u,(v-.5)*2.69,.0013),shade(hair,.037+.058*locks()));
        }
        g.material=6;
        lathe([[chin+.224,.054,.062,x,-.046],[chin+.235,.063,.068,x,-.046,0,trim],[chin+.238,.063,.067,x,-.046]],band,17);
      }
      if(weaver){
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
  g.material=0;
}
