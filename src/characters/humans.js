// A higher-detail standing pose. All dimensions below are local metres.
// The same seed selects proportions and wardrobe at both distances.
function buildHuman(g,job,era,seed,phase=null,pose={}) {
  if(phase!=null) return buildPerson(g,job,era,seed,phase);
  const child=job==='child', guard=job==='guard', monk=job==='monk',
    farmer=job==='farmer', weaver=job==='weaver', merchant=job==='merchant',
    healer=job==='healer', sailor=job==='sailor', scholar=job==='scholar';
  const base=figureTools(g,seed,1);
  const tall=child ? .748+base.rand()*.039 : (.995+base.rand()*.047);
  const breadth=guard?1.07:weaver? .91:child? .96:.93+base.rand()*.12;
  const {pick,rand,tri,quad}=figureTools(g,job+'-'+seed,tall,breadth);
  const skin=pick(farmer||sailor?['#ba7c50','#c88a5b','#c29066']:['#d29a72','#dfad83','#c88d68','#ebbe97','#d5a078']);
  const hair=monk?skin:pick(['#211f20','#302a29','#242325','#342b25']);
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
  const mix=(a,b,t)=>a+(b-a)*t, cut=(x,l=0,h=1)=>max(l,min(h,x));
  const blink=cut(+pose?.blink||0), speak=cut(+pose?.speak||0);
  const vec=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
  const unit=v=>{const d=hypot(...v)||1;return v.map(t=>t/d)};
  const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const pt=([x,y,z])=>[x*breadth*tall,y*tall,z*tall];
  const blend=(a,b,k)=>{
    const A=parseInt(a.slice(1),16),B=parseInt(b.slice(1),16);
    const r=Math.round(mix(A>>16,B>>16,k)),g=Math.round(mix(A>>8&255,B>>8&255,k)),b2=Math.round(mix(A&255,B&255,k));
    return '#'+(0x1000000+(r<<16)+(g<<8)+b2).toString(16).slice(1);
  };
  const shade=(col,t)=>blend(col,t>0?'#fff1cd':'#180f14',abs(t));
  const warm=blend(skin,'#be6250',.15);
  // Parametric patches with shared normals and seam wrap. Normal directions
  // are derived after scaling, including the nonuniform breadth of the body.
  function surface(w,h,at,mat,wrap=false,flip=false) {
    const points=[],normals=[],cols=wrap?w:w+1;
    for(let j=0;j<=h;j++)for(let i=0;i<cols;i++)points.push(pt(at(i/w,j/h,j)));
    for(let j=0;j<=h;j++)for(let i=0;i<cols;i++) {
      const a=j*cols, b=a+i;
      const tangent=vec(points[a+(wrap?(i+1)%w:min(i+1,w))],points[a+(wrap?(i+w-1)%w:max(0,i-1))]);
      const rise=vec(points[b+(j<h?cols:0)],points[b-(j?cols:0)]);
      const N=unit(flip?cross(rise,tangent):cross(tangent,rise));
      normals.push(N);
    }
    const face=(a,b,c,color)=>{
      // Split the normal at an abrupt fold instead of interpolating through
      // the opposite hemisphere at a tucked seam.

      if(flip)[b,c]=[c,b];
      if(g.smoothTri){
        const fac=cross(vec(points[b],points[a]),vec(points[c],points[a]));
        let n;
        const adjacent=i=>{
          const v=normals[i];
          if(fac[0]*v[0]+fac[1]*v[1]+fac[2]*v[2]>0)return v;
          return n??(n=unit(fac));
        };
        g.smoothTri(points[a],points[b],points[c],color,adjacent(a),adjacent(b),adjacent(c));
      }
      else g.tri(points[a],points[b],points[c],color);
    };
    for(let j=0;j<h;j++)for(let i=0;i<w;i++){
      const a=j*cols+i,b=j*cols+(i+1)%cols;
      const color=typeof mat==='string'?mat:mat((i+.5)/w,(j+.5)/h,j);
      face(a,b,b+cols,color);face(a,b+cols,a+cols,color);
    }
  }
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
  lathe(lower,skirt,38,12,1.4);
  const chest=[[.911,.169,.114,0,0,.003],[.982,.178,.119,0,0,.005],[1.007,.188,.127,0,0,.006],
    [1.038,.185,.122,0,0,.005],[1.1,.189,.123,0,.003,.005],[1.184,.211,.131,0,.006,.001],
    [1.239,.21,.12,0,.004,.002],[1.285,.207,.111,0,0,.001],
    [1.313,.195,.104],[1.337,.162,.09],[1.352,.123,.08],[1.37,.082,.071],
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
      return [x,y,front(chest,x,y)+offset+.002*sin(u*PI)];
    },(u)=>u<.2||u>.8?shade(c,-.1):c,false,to<from);
  }
  const neck=weaver? .91:child? .95:1;
  lathe([[1.329,.078,.06,0,-.009],[1.361,.066*neck,.055,0,-.012],
    [1.381,.054*neck,.052,0,-.01],[1.415,.05*neck,.051,0,-.007],
    [1.439,.053*neck,.055,0,-.008],[1.461,.057,.061,0,-.009],
    [1.512,.061,.057,0,-.01]],shade(skin,-.035),20);
  // The over-robe and both lapels share a single continuous mesh from
  // the breast to the throat, including all seams visible from above.
  const lapels=[.911,.982,1.007,1.038,1.1,1.157,1.184,1.213,1.239,1.262,1.285,1.303,1.313,1.326,1.337,1.345,1.352,1.361,1.37,1.377,1.381,1.384];
  const back=shade(linen,-.08);
  const shoulder=(t,side,j)=>{
    const y=lapels[j], [,w,d,,z=0]=section(chest,y);
    const edge=.002+.049*cut((y-1.157)/.205);
    const inner=min(.765*w,edge), outer=min(.93*w,inner+.044);
    const center=t<=.25?inner*t*4:t<=.5?mix(inner,outer,t*4-1):0;
    const a=t<=.5?Math.asin(center/w):mix(Math.asin(outer/w),PI,t*2-1);
    const trim=t>.25&&t<.5? .0023*sin((t-.25)*4*PI)*cut((y-1.14)/.04):0;
    return [side*(w+trim)*sin(a),y,z+(d+trim)*cos(a)];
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
  lathe([[.909,.175,.127,0,0,0,shade(leather,-.21)],[.921,.181,.129],[.971,.187,.132],
    [.982,.184,.131]],leather,28);
  egg(.014,.947,.13,.042,.027,.012,guard||merchant?gold:band,12,5);
  for(const s of [-1,1]) {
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
    lathe(sleeve,cloth,13,5,s);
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
    if(grasp) {
      const a=x-.018;
      lathe([[.009,.018,.018,a,z-.037],[1.54,.018,.018,a,z+.025],
        [1.584,.017,.017,a,z+.027]],'#74502f',9);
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
      lathe([[.756,.052,.032,-.177,.114],[.783,.09,.045,-.177,.114],
        [.853,.094,.052,-.177,.114,0,'#ad7041'],[.911,.087,.048,-.177,.114],
        [.934,.016,.013,-.177,.114]],'#7c4934',12);
      egg(-.177,.857,.165,.013,.015,.005,gold,7,4);
    }
  }
  // Face profile is measured upward from the chin. Spend more rings on the
  // nose, lips and eyes and more meridians on the front of the skull.
  const chin=child?1.402:weaver?1.419:1.425, youth=child||weaver;
  const wide=(child?1.123:1)*(.957+.092*rand());
  const features=figureTools(g,'face-'+seed,1);
  const jawRatio=(youth? .976:1.012)+.085*(features.rand()-.5);
  const lipSlope=(features.rand()-.33)*.004;
  const cheeks=(youth? .003:.002)+features.rand()*.001;
  const eyeX=(.0305+.0027*rand())*(1+(wide-1)*.58), eyeY=.11+rand()*.005, eyeH=(child? .0057:.00435)+rand()*.0012;
  const mouthW=(.021+.0034*rand())*wide*(1-.13*speak);
  const nose=(child? .013:.019)+rand()*.006;
  const profile=[
    [0,.022,.036,0,.044],[.007,.036,.054,0,.03],[.017,.048,.066,0,.02],
    [.031,.058,.078,0,.008],[.041,.063,.082,0,.005],[.05,.067,.087,0,0],
    [.061,.072,.092,0,-.007],[.073,.075,.095,0,-.011],[.084,.079,.096,0,-.011],
    [.097,.08,.098,0,-.011],[.111,.08,.099,0,-.012],[.126,.079,.101,0,-.013],
    [.142,.082,.104,0,-.013],[.161,.083,.104,0,-.013],[.183,.081,.101,0,-.014],
    [.203,.073,.093,0,-.016],[.222,.058,.073,0,-.018],[.235,.038,.044,0,-.019],
    [.24,.012,.014,0,-.019],[.241,.001,.001,0,-.019]
  ];
  function cranium(h) {
    let i=0;
    while(i<profile.length-2 && profile[i+1][0]<h)i++;
    const a=profile[i],b=profile[i+1],c=profile[max(0,i-1)],d=profile[min(i+2,profile.length-1)];
    const t=cut((h-a[0])/(b[0]-a[0])),s=t*t;
    const at=k=>a[k]+.5*t*((b[k]-c[k])+t*(2*c[k]-5*a[k]+4*b[k]-d[k])+s*(3*(a[k]-b[k])+d[k]-c[k]));
    return [at(1)*wide*(1+(jawRatio-1)*bell(h-.034,.043)),at(2),at(4)];
  }
  const bell=(x,w)=>exp(-x*x/(w*w));
  function sculpt(x,h) {
    const ax=abs(x),E=ax-eyeX;
    return (
      // Tapered ridge, tip and paired alae.
      nose*(.61*bell(x,.011)*bell(h-.095,.034)+.68*bell(x,.012)*bell(h-.078,.012)
        +.44*bell(ax-.012,.007)*bell(h-.072,.007))
      +.005*bell(x,.005)*bell(h-.067,.006)
      +.003*bell(E,.025)*bell(h-.137,.013)
      -.005*bell(E,.019)*bell(h-eyeY,.014)
      +cheeks*bell(ax-.046,.025)*bell(h-.09,.024)
      +.003*bell(x,.027)*bell(h-.045,.019)
      -.0018*bell(x,.003)*bell(h-.057,.006)
      +.002*bell(x,.023)*bell(h-.014,.012)
      -.00085*bell(ax-.021,.004)*bell(h-.046,.006)
      +.0011*bell(ax-.028,.015)*bell(h-.102,.006)
    );
  }
  function faceZ(x,h) {
    const [w,d,z]=cranium(h), c=sqrt(max(.0001,1-(x/w)**2));
    return z+d*pow(c,.8)+sculpt(x,h)*c;
  }
  const rows=[0,.004,.009,.016,.023,.029,.035,.041,.046,.05,.055,.06,.065,.069,.073,.077,.081,.086,.092,.1,.106,.111,.116,.121,.126,.132,.139,.146,.154,.166,.178,.193,.207,.22,.231,.237,.24,.241];
  const angles=u=>{
    const m=(u-.5)*2;
    return m*(.98+2.161592653589793*m*m);
  };
  surface(58,rows.length-1,(u,v,j)=>{
    const a=angles(u),h=rows[j],[w,d,z]=cranium(h),c=cos(a),x=w*sin(a);
    const jaw=speak*max(0,1-h/.052);
    return [x,chin+h-.008*jaw,c>=0?faceZ(x,h)-jaw*.002:z+d*c];
  },(u,v,j)=>{
    const a=angles(u),h=(rows[j]+rows[j+1])*.5;
    if(cos(a)<0)return shade(skin,-.04);
    const ax=abs(cranium(h)[0]*sin(a));
    const color=blend(skin,'#bd584f',(.114*bell(ax-.044,.024)*bell(h-.086,.021)+.08*bell(ax,.015)*bell(h-.078,.013)));
    const gleam=.054*bell(ax-.036,.02)*bell(h-.096,.012)+.05*bell(ax,.012)*bell(h-.084,.021)+.055*bell(ax,.041)*bell(h-.161,.018);
    return shade(color,gleam-.07*bell(ax-eyeX,.022)*bell(h-eyeY,.011)-.075*bell(ax,.026)*bell(h-.064,.005));
  },true);
  egg(0,chin+.005-.008*speak,.048-.002*speak,.027,.006,.032,skin,10,5);
  for(const s of [-1,1]){
    const x=s*.0088,h=.068;
    egg(x,chin+h,faceZ(x,h)+.0005,.00349,.00146,.00124,'#73463b',8,4,-s*.18);
    const ear=s*.08*wide;
    egg(ear,chin+.096,.003,.012,.03,.016,warm,10,6,-s*.12);
    egg(ear+s*.006,chin+.097,.01,.007,.021,.008,shade(warm,-.19),8,5,-s*.13);
    egg(ear+s*.004,chin+.091,.015,.004,.01,.005,warm,7,4);
    surface(6,11,(u,v)=>{
      const a=mix(-.5,3.92,v),b=u*turn;
      return [ear+s*(.004+.005*cos(a)+.002*cos(b)*cos(a)),chin+.097+.021*sin(a)+.0025*cos(b)*sin(a),.012+.0022*sin(b)];
    },shade(warm,.055),true,s>0);
    if(weaver) {
      tube([ear,chin+.071,.007],[ear,chin+.046,.011],.0016,.0012,gold);
      egg(ear,chin+.045,.011,.004,.007,.004,'#bbab7e',8,5);
    }
  }
  const gaze=.001*(rand()-.5), tilt=(guard? .0023:.0011)+rand()*.0008;
  // Sclera, iris, eyelids and lashes are clipped to the same almond contour.
  // The iris never renders over the lower eyelid at oblique angles.
  for(const side of [-1,1]){
    const eyeW=(child? .0168:.0155)*wide;
    function eye(u){
      const t=(2*u-1)*.994,x=side*eyeX+t*eyeW, y=eyeY+t*side*tilt-.0006*(1-t*t);
      const amp=pow(1-t*t,.77)*eyeH, high=y+amp*(1-1.356*blink), low=y-amp*(.72-.359*blink);
      const z=(h)=>faceZ(x,h)+.0013+.0035*(1-t*t)-.0013*((h-y)/eyeH)**2;
      return {t,x,y,high,low,z};
    }
    if(blink<.98){
    surface(14,3,(u,v)=>{
      const {x,low,high,z}=eye(u),h=mix(low,high,v);
      return [x,chin+h,z(h)];
    },(u,v)=>v>.7?'#bcaa98':'#e0d5c2');
    for(const pupil of [false,true]) {
      const radius=pupil? .00284:.00598;
      surface(pupil?9:14,3,(u,v)=>{
        const t=(2*u-1)*.996,dx=radius*t+gaze;
        const {x,low,high,z}=eye(.5+.5*dx/(eyeW*.994));
        const k=radius*sqrt(1-t*t),mid=eyeY+.00068;
        const floor=low+.00003, ceiling=high-.00003;
        const h=mix(cut(mid-k,floor,ceiling-.00001),cut(mid+k,floor+.00001,ceiling),v);
        return [x,chin+h,z(h)+(pupil? .00049:.00026)];
      },(u,v)=>pupil?'#16171a':v<.39?'#674936':v>.66?'#322526':'#49352c');
    }
    const ex=side*eyeX+gaze-.0019,ey=eyeY+.0022;
    if(blink<.29)egg(ex,chin+ey,faceZ(ex,ey)+.00523,.00114,.00108,.00057,'#fffddd',7,3);
    }
    for(const upper of [false,true]){
      surface(16,4,(u,v)=>{
        const {x,low,high,z,t}=eye(u),b=upper?high:low;
        const width=(upper? .008+.005*blink:.004-.001*blink)*(.19+.81*(1-t*t));
        const h=b+(upper?1:-1)*width*[0,.114,.46,.82,1][Math.round(v*4)];
        const offset=mix(z(b)-faceZ(x,b)+.00024,-.00062,v)+sin(PI*v)*.00058;
        return [x,chin+h,faceZ(x,h)+offset];
      },(u,v,j)=>upper?(j===0?'#432d2b':j===3?shade(skin,-.045):blend(skin,warm,.42)):j===0?shade(warm,-.09):skin,false,!upper);
    }
    const brow=child?shade(hair,.16):monk?'#50392f':hair;
    surface(14,2,(u,v)=>{
      const t=2*u-1, x=side*eyeX+t*.022*wide,outer=side*t,
        h=eyeY+(guard? .017:.021)+.004*(1-t*t)+outer*(guard? .004:.0015)+
          (v-.5)*(weaver? .004:.006)*(.75-.28*outer-.41*t*t);
      return [x,chin+h,faceZ(x,h)+.0014];
    },brow);
  }
  // Soft double bow to the upper lip. Shadow line and lower highlight.
  const lip=blend(skin,weaver?'#bf5651':'#ab5b54',weaver? .64:.44);
  const mouth=(u,upper)=>{
    const t=(2*u-1)*.986, x=t*mouthW, arc=pow(1-t*t,.82);
    const h=.0435+lipSlope*t*t+arc*speak*(upper? .0016:-.0088);
    return [x,h,arc];
  };
  if(speak>.005)surface(20,4,(u,v)=>{
    const [x,low,arc]=mouth(u,false),high=mouth(u,true)[1];
    const h=mix(low,high,v);
    return [x,chin+h,faceZ(x,h)+.0007+.001*arc];
  },(u,v,j)=>speak>.47&&j===3&&u>.17&&u<.83?'#d2b99b':j===0?'#923f3f':'#53282a');
  for(const upper of [true,false]){
    surface(20,4,(u,v)=>{
      const [x,seam,arc]=mouth(u,upper);
      const h=seam+(upper? .0046+.0013*bell(abs(x/mouthW)-.27,.2):-.0057)*arc*v;
      return [x,chin+h,faceZ(x,h)+.00085+(.0029+.001*sin(PI*v))*arc*(1-v*v)];
    },(u,v,j)=>upper?(j===0?shade(lip,-.21):shade(lip,-.08)):j===0?shade(lip,-.17):shade(lip,.085),false,!upper);
  }
  // Hair follows the skull from a variable, temple-cut hairline to the crown.
  const beard=!child&&!monk&&!weaver&&!healer&&(merchant||rand()>.59);
  if(beard){
    for(const side of [-1,1]){
      surface(8,2,(u,v)=>{
        const t=mix(.062,1,u),x=side*.029*t,h=.0585-.012*t*t+v*.005*(1.12-t*.5);
        return [x,chin+h,faceZ(x,h)+.0021];
      },hair,false,side<0);
    }
    const jaw=chin-.007*speak;
    lathe([[jaw-.034,.002,.003,0,.084],[jaw-.014,.016,.011,0,.083,.002],
      [jaw+.009,.026,.021,0,.077,.002],[jaw+.023,.024,.016,0,.078,.001],[jaw+.026,.024,.009,0,.08,.001]],hair,15,5);
  }
  if (!monk){
    const line=(a)=>.049+.135*pow(cut((cos(a)+.08)*.93),.93)+.005*sin(a*5)**2;
    if(weaver||child)for(const side of [-1,1])for(let k=0;k<5;k++){
      const start=1.04+.075*k;
      surface(2,10,(u,v)=>{
        const a=start+.118*sin(v*2.7)+v*.024+.044*(u-.5)*(1-v*.87);
        const h=mix(.169,.083+.008*k,v),[w]=cranium(h),x=w*sin(a);
        return [side*(x+(.002+.0003*k)*sin(a)),chin+h,faceZ(x,h)+.009*cos(a)+.003*sin(v*3)];
      },shade(hair,(k%3)*.034),false,side>0);
    }
    surface(40,10,(u,v)=>{
      const a=turn*u,h=mix(line(a),.241,v),[w,d,z]=cranium(h),c=cos(a),x=w*sin(a);
      const radius=(.006+.0014*sin(18*a+.9*v))*(1-v**4)*cut(v*10)-.002*(1-cut(v*10));
      return [x+radius*sin(a),chin+h+v*v*.007,(c>0?faceZ(x,h):z+d*c)+radius*c];
    },u=>shade(hair,.033*(cos(16*turn*u)+1)),true);
    if(guard){
      lathe([[chin+.152,.118,.134,0,-.008,0,gold],[chin+.162,.117,.134,0,-.008],
        [chin+.175,.102,.122,0,-.009],[chin+.222,.092,.108,0,-.011],
        [chin+.254,.068,.077,0,-.013],[chin+.273,.025,.026,0,-.014,0,gold],
        [chin+.284,.023,.024,0,-.014,0,'#9a372a'],[chin+.319,.008,.009,0,-.068]],'#465458',20);
      for(const side of [-1,1]) egg(side*.097,chin+.095,-.041,.018,.079,.064,'#394347',10,6);
    }else if(farmer){
      lathe([[chin+.158,.285,.294,0,-.01,0,'#875c30'],[chin+.166,.285,.294,0,-.01,0,'#ac7e41'],
        [chin+.18,.256,.267,0,-.01],[chin+.249,.123,.137,0,-.01],[chin+.299,.031,.036,0,-.01],
        [chin+.303,.002,.002,0,-.01]],'#c39756',24);
      for(let i=0;i<16;i++){
        const a=turn*i/16;
        tube([sin(a)*.281,chin+.168,cos(a)*.29-.01],[sin(a)*.031,chin+.299,cos(a)*.036-.01],.0018,.001,'#98703b',5);
      }
    }else if(merchant||scholar){
      lathe([[chin+.15,.102,.122,0,-.006,0,band],[chin+.168,.103,.123,0,-.006],
        [chin+.227,.101,.12,0,-.009],[chin+(scholar? .302:.261),.082,.088,0,-.031],
        [chin+(scholar? .315:.272),.031,.046,0,-.043],[chin+(scholar? .319:.276),.001,.002,0,-.042]],dark,19);
      for(const side of [-1,1])tube([side*.058,chin+.199,-.079],[side*(era==='song'? .236:.125),chin+.16,-.179],.013,.007,dark);
    }else if(sailor||healer) {
      const kerchief=healer?linen:accent;
      lathe([[chin+.151,.102,.124,0,-.01,.001,shade(kerchief,-.17)],[chin+.173,.102,.125,0,-.01,.003],
        [chin+.202,.1,.116,0,-.013,.003],[chin+.247,.074,.079,0,-.029,.003],
        [chin+.259,.012,.021,0,-.02]],kerchief,19,7);
      for(const side of [-1,1])tri([0,chin+.19,-.12],[side*.049,chin+.193,-.111],[side*.093,chin+.014,-.16],kerchief);
    }else{
      for(const side of child?[-1,1]:[0]){
        egg(side*.087,chin+.252,-.042,.061,.059,.067,hair,15,9);
        lathe([[chin+.224,.055,.063,side*.087,-.042],[chin+.238,.062,.067,side*.087,-.042]],band,14);
      }
      if(weaver){
        tube([-.129,chin+.244,-.035],[.116,chin+.283,-.044],.002,.004,gold);
        for(let i=0;i<5;i++){
          const a=turn*i/5;
          egg(.104+sin(a)*.016,chin+.278+cos(a)*.014,-.04,.012,.012,.008,'#ae493a',7,4);
        }
        egg(.104,chin+.278,-.03,.007,.007,.006,gold,7,4);
      }
    }
  }
}
