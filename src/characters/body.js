// First-person avatar. Metres, +Y up, -Z forward, eyes at (0, 1.57, 0).
// The body follows yaw only. Head pitch belongs to the camera, never the torso.
// phase: null for rest, radians for gait, [0, PI] for a reach and withdrawal.
function buildBody(g,era,role,seed,phase=null,pose='idle',compact=false) {
  const {sin,cos,PI,hypot,max,min,abs,sqrt}=Math, tau=2*PI;
  const previousMat=g.material||0,previousUV=g.uvFace||null;
  g.uvFace=null;
  const add=(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]];
  const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
  const mul=(a,v)=>[a[0]*v,a[1]*v,a[2]*v];
  const lerp=(a,b,t)=>add(a,mul(sub(b,a),t));
  const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
  const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const unit=a=>mul(a,1/(hypot(...a)||1)),X=[1,0,0],Y=[0,1,0],Z=[0,0,1];
  const tint=(c,k)=>'#'+[16,8,0].map(i=>min(255,max(0,(parseInt(c.slice(1),16)>>i&255)+k)).toString(16).padStart(2,'0')).join('');
  const smooth=g.smoothTri?g.smoothTri.bind(g):g.tri.bind(g);
  const sat=x=>max(0,min(1,x)),mix=(a,b,t)=>a+(b-a)*t,ease=t=>sat(t)**2*(3-2*sat(t));
  const pigment=(ax,bx,t)=>{
    const a=parseInt(ax.slice(1),16),b=parseInt(bx.slice(1),16),u=sat(t);
    const val=(Math.round(mix(a>>16,b>>16,u))<<16)+(Math.round(mix(a>>8&255,b>>8&255,u))<<8)+Math.round(mix(a&255,b&255,u));
    return '#'+(0x1000000+val).toString(16).slice(1);
  };
  const moving=phase!==null && (pose==='idle'||pose==='run'||pose==='walk'||pose==='lantern'),running=pose==='run',jumping=pose==='jump';
  const advance=moving?sin(phase):0, swing=moving?cos(phase):0;
  const raised=phase==null?1:phase>=PI||phase<=0?0:sin(phase);
  const reaching=pose==='reach'?raised:0;
  const greet=pose==='greet'?ease(raised):0,give=pose==='give'?ease(raised):0;
  const kin=greet+give;
  const wild=role==='wild',elite=['ruler','official'].includes(role);
  const artisan=role==='artisan',merchant=role==='merchant',poor=role==='poor';
  const work=wild||artisan||poor, silk=elite||merchant||era==='myth';
  const detailed=!moving||pose==='lantern';
  const palette={
    tang:['#39635f','#284546','#c0934d'],han:['#814738','#502c31','#c59863'],
    qin:['#42494b','#27282b','#a94931'],shang:['#917352','#543c2c','#ba7e43'],
    song:['#738c81','#344f4b','#cab691'],ming:['#425c74','#252f47','#bc7543'],
    myth:['#3c766d','#202c48','#e4bd71'],custom:['#526f7d','#2f4654','#ba8f63']
  };
  const [base,trim,metal]=palette[era]||palette.custom;
  const [dye,edge,gold]=wild?['#96704c','#5c3b29','#c29a67']:role==='ruler'?['#ae7131','#652920','#e9c076']:
    poor?[pigment(base,'#887760',.69),'#665640','#b5a282']:
    artisan?[pigment(base,'#405467',.58),'#272f3d','#bb834c']:
    merchant?[pigment(base,'#863e2f',.58),'#582e34','#d4a35e']:
    elite?[pigment(base,'#773d4c',.56),'#47283b','#d4a664']:[base,trim,metal];
  const robe=tint(dye,(seed>>>4)%15-7),dark=tint(robe,-22),bright=tint(robe,12);
  const ivory=wild?'#c3a482':'#e3d4ac',leather='#503628',shoe='#322e2b',pants='#4b4d4a';
  const skin=tint(['#c68b66','#ce9770','#bf855e','#d49e7b'][(seed>>>2)%4],wild?-11:work?-5:elite?7:0);
  const knuckle=pigment(skin,'#aa4034',.222),shadow=pigment(skin,'#572d23',.215);
  const palmBase=pigment(skin,'#f6c1a1',.36),blush=pigment(palmBase,'#ca6050',.238);
  const vein=pigment(skin,'#5e7371',.234),nail=pigment(skin,'#f6bba9',.62);
  const nailTip=pigment(nail,'#f1e3ce',work?.49:.68);
  const bell=(x,r)=>Math.exp(-x*x/(r*r));
  g.material=silk?6:0;

  // Sweep elliptical cross-sections along a centre line. Tangents are derived
  // from the actual wrinkled surface, to keep highlights continuous at seams.
  function sweep(rows,axis=X,n=10,ripple=null,cap=true,axisT=null,paint=null) {
    const rings=rows.map(([p,w,h],j)=>{
      let a=axisT?axisT(j):unit(sub(rows[min(j+1,rows.length-1)][0],rows[max(0,j-1)][0]));
      let v=unit(cross(a,abs(dot(a,axis))>.98?Z:axis)),u=cross(v,a);
      return Array.from({length:n},(_,i)=>{
        let t=tau*i/n,k=ripple?1+ripple(t,j):1;
        return add(p,add(mul(u,w*k*cos(t)),mul(v,h*k*sin(t))));
      });
    });
    const normals=rings.map((ring,j)=>ring.map((p,i)=>unit(cross(
      sub(ring[(i+1)%n],ring[(i+n-1)%n]),
      sub(rings[min(j+1,rings.length-1)][i],rings[max(0,j-1)][i])
    ))));
    const rgb=paint&&g.shadedTri?rings.map((ring,j)=>ring.map((p,i)=>paint(p,j,i,rows[j][3]))):null;
    for(let j=1;j<rings.length;j++){
      const l=rings[j-1],r=rings[j],nl=normals[j-1],nr=normals[j],c=rows[j-1][3];
      for(let i=0;i<n;i++){
        const k=(i+1)%n;
        if(rgb){
          const lo=rgb[j-1],hi=rgb[j];
          g.shadedTri(l[i],l[k],r[k],lo[i],lo[k],hi[k],nl[i],nl[k],nr[k]);
          g.shadedTri(l[i],r[k],r[i],lo[i],hi[k],hi[i],nl[i],nr[k],nr[i]);
        }else{
          smooth(l[i],l[k],r[k],c,nl[i],nl[k],nr[k]);smooth(l[i],r[k],r[i],c,nl[i],nr[k],nr[i]);
        }
      }
    }
    if(cap)for(let i=0;i<n;i++){
      const k=(i+1)%n,m=rows.length-1;
      g.tri(rows[0][0],rings[0][k],rings[0][i],rows[0][3]);
      g.tri(rows[m][0],rings[m][i],rings[m][k],rows[m][3]);
    }
    return rings;
  }
  function stripe(path,color,normal) {
    for(let i=1;i<path.length;i++){
      const [a,b]=path[i-1],[d,c]=path[i];
      const front=dot(cross(sub(b,a),sub(c,a)),normal)>0;
      if(front)g.quad(a,b,c,d,color);else g.quad(a,d,c,b,color);
    }
  }
  const bodyShift=advance*.009,hem=wild?.72:elite?.535:.625,frontStep=abs(advance)*(running?.16:.126)+(jumping?.112:0);
  // Upper garment, crossed lapels and binding. Centre of the shoulders is
  // behind the eyes so looking straight down reveals the sash and toes.
  const trunk=[
    [hem,.235,.146+frontStep,.095,edge],[hem+.014,.234,.145+frontStep,.095,gold],
    [hem+.019,.233,.145+frontStep,.095,edge],[hem+.042,.231,.142+frontStep,.095,robe],
    [.797,.205,.139+frontStep*.38,.103,robe],[.89,.194,.125,.114,dark],
    [.946,.18,.118,.121,robe],[1.01,.181,.119,.134,robe],
    [1.069,.177,.112,.139,dark],[1.091,.185,.118,.143,robe],
    [1.174,.199,.121,.182,robe],[1.269,.216,.123,.199,robe],
    [1.332,.222,.106,.211,robe],[1.368,.176,.087,.20,ivory],[1.389,.094,.063,.192,ivory]
  ];
  function pleat(a,j){return (j<5?.028:.012)*(cos(a*12+advance*.6+j*.07)+.5*cos(a*7+j*.3))}
  const rings=sweep(trunk.map(([y,w,d,z,c])=>[[bodyShift*(y-1),y,z],w,d,c]),X,32,pleat,true,()=>Y);
  function front(j,x,lift){
    const a=Math.acos(max(-1,min(1,(x-bodyShift*(trunk[j][0]-1))/trunk[j][1])))*32/tau;
    const i=Math.floor(a),p=lerp(rings[j][i],rings[j][i+1],a-i);
    return [p[0],p[1],p[2]-lift];
  }
  function tape(path,w,col,lift){
    stripe(path.map(([j,x])=>[front(j,x-w,lift),front(j,x+w,lift)]),col,[0,0,-1]);
  }
  const under=[[14,.062],[13,.085],[12,.076],[11,.033],[10,-.037]];
  const over=[[14,-.062],[13,-.085],[12,-.077],[11,-.049],[10,.016],[9,.094],[8,.12],[7,.141],[6,.144]];
  const opening=[[6,.144],[5,.125],[4,.094],[3,.05],[2,.041],[1,.037],[0,.033]];
  for(const [i,line] of [under,over,opening].entries()){
    const lift=.003+i*.004;
    tape(line,.026,ivory,lift);tape(line,.02,edge,lift+.0015);
    tape(line.map(([j,x])=>[j,x-.011]),.002,gold,lift+.0025);
  }
  const beltFront=-.017;
  g.material=0;
  sweep([[.938,.185,.125,dark],[.952,.189,.136,leather],[.965,.19,.137,gold],
    [.969,.19,.137,edge],[1.002,.19,.136,leather],[1.011,.188,.134,ivory],
    [1.018,.186,.131,leather],[1.025,.181,.125,leather]].map(([y,w,d,c])=>[[0,y,.119],w,d,c]),X,28);
  g.material=work?0:5;
  for(let side of [-1,1]){
    g.box(.044*side,.986,beltFront-.007,.008,.058,.014,gold);
    g.box(0,.986+side*.026,beltFront-.007,.091,.008,.014,gold);
    g.box(.099*side,.986,.002,.018,.078,.016,leather,0,-side*.56);
  }
  g.box(0,.986,beltFront-.004,.081,.042,.01,elite?gold:leather);
  g.box(.013,.985,beltFront-.011,.05,.007,.011,gold);
  g.material=0;
  const cord=[[-.092,.978,-.009],[-.11+advance*.013,.906,-.025],[-.08+advance*.023,.844,-.042-frontStep*.52]];
  sweep(cord.map(p=>[p,.004,.004,gold]),X,6);
  const knot=cord[2];
  sweep([[add(knot,[0,-.074,-.012]),.018,.012,edge],[add(knot,[0,-.019,0]),.008,.008,gold],
    [knot,.012,.011,leather],[add(knot,[0,.012,0]),.007,.006,gold]],X,9);

  for(const side of [-1,1]) {
    g.material=0;
    const step=advance*side,march=jumping?(side===1?.16:.065):max(0,swing*side)*(running?.153:.086);
    const ankle=[side*(.109+abs(step)*.018),.095+march,-.036-step*(running?.35:.27)+(jumping?.046:0)];
    const knee=[side*.125,.474+march*.56,ankle[2]*.35-.012-march*.75];
    const hip=[side*.09,.867,.095];
    const band=wild?'#8c6243':'#b6a680';
    let shins=[[0,.049,.055,shoe],[.14,.056,.058,band],[.23,.057,.059,leather],
      [.28,.055,.061,band],[.46,.059,.066,leather],[.5,.061,.066,band],
      [.62,.062,.065,pants],[.7,.085,.077,pants],[.76,.079,.081,pants],[.9,.085,.094,pants],[1,.082,.096,pants]];
    sweep(shins.map(([t,w,d,col])=>[lerp(ankle,knee,t),w,d,col]).concat(
      [[lerp(knee,hip,.27),.094,.102,pants],[lerp(knee,hip,.62),.104,.11,pants],[hip,.109,.11,pants]]
    ),X,12,(a,j)=>j<7?0:.034*cos(5*a+.7*j),true,()=>Y);
    // Shoes have a distinct sole, raised toe-box, heel and instep.
    const foot=(x,y,z)=>[ankle[0]+x-side*z*.11,march+y,ankle[2]+z];
    sweep([[.006,.059,.135,-.068,leather],[.025,.064,.143,-.071,ivory],
      [.035,.063,.142,-.071,shoe],[.057,.062,.14,-.072,shoe],
      [.078,.059,.123,-.064,shoe],[.104,.051,.076,-.013,edge],[.135,.048,.061,0,edge]]
      .map(([y,w,d,z,c])=>[foot(0,y,z),w,d,c]),X,16,null,true,()=>Y);
    sweep([[foot(0,.04,-.185),.04,.024,shoe],[foot(0,.062,-.19),.043,.025,shoe],
      [foot(0,.081,-.195),.026,.017,leather],[foot(0,.087,-.196),.018,.01,leather]],X,9,null,true,()=>Y);
    for(let i=0;i<3;i++)g.beam(foot(-.048,.066,-.14+i*.025),foot(.048,.066,-.14+i*.025),.006,band);

    g.material=silk?6:0;
    const lamp=pose==='lantern' && side===1;
    const reach=lamp?1:reaching, armSwing=lamp?0:step*(running?.134:.076);
    const lifted=lamp?[compact?.131:.324,1.305,-.374]:
      side===1?[compact?.073:.155,1.337,compact?-.377:-.326]:
        [compact?-.074:-.174,1.322,compact?-.389:-.339];
    const shoulder=[side*.205,1.318,.14];
    let wrist=jumping?[side*(compact?.187:.376),1.34,-.34]:lerp(
      [side*((compact?.15:.322)+(running?.028:0)),1.254+side*.006-armSwing*.62+(running?.035:0),-.378-side*.007+armSwing*.65],
      lifted,reach);
    if(kin){
      const salute=side>0?[.108,1.347,-.391]:[-.08,1.374,-.364];
      const offer=side>0?[.074,1.369,-.452]:[-.078,1.355,-.435];
      wrist=lerp(wrist,greet?salute:offer,kin);
      // The arms rise before moving inward. The lead hand is slightly higher
      // to leave a natural space for the other fingers to close beneath it.
      const arc=4*kin*(1-kin);
      wrist[1]+=arc*(.061+.006*side);
      wrist[2]-=arc*(.04+.01*side);
    }
    // Two-bone solve, with an outward/downward elbow pole.
    const path=sub(wrist,shoulder),dir=unit(path),pole=[.57*side,-1,.1],bend=unit(sub(pole,mul(dir,dot(dir,pole))));
    const elbow=add(lerp(shoulder,wrist,.506),mul(bend,sqrt(max(.0008,.317**2-dot(path,path)/4))));
    const width=unit([side,0,-.21]);
    const sleeve=[
      [shoulder,.095,.089,robe],[lerp(shoulder,elbow,.28),.105,.103,robe],
      [lerp(shoulder,elbow,.6),.092,.094,dark],[lerp(shoulder,elbow,.69),.096,.101,robe],
      [lerp(shoulder,elbow,.84),.091,.094,robe],[elbow,.09,.099,robe],
      [lerp(elbow,wrist,.18),.086,.093,dark],[lerp(elbow,wrist,.24),.078,.081,bright],
      [lerp(elbow,wrist,.31),.086,.09,robe],[lerp(elbow,wrist,.48),.078,.078,dark],
      [lerp(elbow,wrist,.53),.071,.074,bright],[lerp(elbow,wrist,.61),.076,.078,robe],
      [lerp(elbow,wrist,.72),.065,.067,edge],[lerp(elbow,wrist,.754),.066,.068,gold],
      [lerp(elbow,wrist,.768),.065,.067,edge],[lerp(elbow,wrist,.858),.06,.061,gold],
      [lerp(elbow,wrist,.876),.059,.06,edge],[lerp(elbow,wrist,.908),.059,.06,ivory],
      [lerp(elbow,wrist,.936),.055,.054,ivory],[lerp(elbow,wrist,.962),.051,.048,shadow]
    ];
    // Blend ring orientations along the sleeve, distributing the bend across
    // the fabric. Using the centreline tangent alone would fold the inner elbow.
    const upper=unit(sub(elbow,shoulder)),lower=unit(sub(wrist,elbow));
    const blend=[0,0,.205,.267,.36,.46,.58,.62,.672,.79,.82,.876,.945,.97,.983,1,1,1,1,1];
    const expanse=elite?1.119:merchant?1.065:wild?.92:artisan?.941:1;
    for(let j=0;j<sleeve.length;j++){
      const f=1+(expanse-1)*ease(j/8)*(1-ease((j-16)/4));
      sleeve[j][1]*=f;sleeve[j][2]*=f;
      if(wild&&j>=12)sleeve[j][3]=j%2?leather:dark;
      else if(poor&&j>=12)sleeve[j][3]=j%3===0?'#998464':'#c0ac8b';
      else if(artisan&&j>=12&&j<18)sleeve[j][3]=j===13||j===15?'#a66a42':'#553829';
    }
    const sleeveRings=sweep(sleeve,width,16,(a,j)=>(j<12?.044:.012)*sin(7*a+.4*j+side),
      true,j=>unit(lerp(upper,lower,blend[j])));
    const facing=unit([-.46*side,1,0]),seam=side===1?11:5;
    const piping=sleeveRings.slice(5,13).map((ring,j)=>{
      const mid=sleeve[j+5][0],a=ring[seam],p=add(a,mul(unit(sub(a,mid)),.0008));
      return [lerp(p,ring[seam-1],.085),lerp(p,ring[seam+1],.085)];
    });
    stripe(piping,elite?gold:dark,facing);
    if(silk)for(let i=0;i<16;i+=2){
      const a=sleeveRings[14],b=sleeveRings[15],m=lerp(a[i+1],b[i+1],.5);
      const n=unit(sub(m,lerp(elbow,wrist,.812))),lift=p=>add(p,mul(n,.0014));
      const d=[lerp(a[i+1],m,.18),lerp(m,lerp(a[i],b[i],.5),.51),lerp(b[i+1],m,.18),lerp(m,lerp(a[(i+2)%16],b[(i+2)%16],.5),.51)].map(lift);
      stripe([[d[0],d[1]],[d[3],d[2]]],elite?ivory:gold,n);
    }
    const rim=(j,t,lift=0)=>{
      const a=Math.floor(t),i=(a%16+16)%16,q=lerp(sleeveRings[j][i],sleeveRings[j][(i+1)%16],t-a);
      return add(q,mul(unit(sub(q,sleeve[j][0])),lift));
    };
    const cuff=(j,k,t,v,lift=.001)=>lerp(rim(j,t,lift),rim(k,t,lift),v);
    // Surface-following strips are stitched onto the actual curved cloth.
    // The six backgrounds have visibly different cuff construction.
    if(work){
      for(let turn=0;turn<(wild?3:2);turn++){
        const trail=[];
        for(let i=0;i<=32;i++){
          const t=i*.5,at=.05+turn*(wild?.28:.46)+.082*sin(t*PI/8+.24*side);
          trail.push([cuff(12,17,t,at,.003),cuff(12,17,t,at+(wild?.147:.219),.003)]);
        }
        stripe(trail,poor?(turn?'#9b8868':'#e0c99f'):turn===1?'#885831':'#4c3025',facing);
      }
      const seam=side===1?4:12;
      for(let i=0;i<5;i++){
        const t=seam-1.6+.73*i;
        const a=cuff(14,15,t,.1,.0045),b=cuff(14,15,t+.26,.84,.0045);
        g.beam(a,b,.00175,poor?'#ecdbb2':'#d1a571');
        if(artisan){
          g.material=5;
          const c=cuff(14,15,t,.42,.006),n=unit(sub(c,sleeve[15][0]));
          sweep([[c,.0033,.0034,'#aa7442'],[add(c,mul(n,.0019)),.0028,.0029,'#e0ae60']],X,6);
          g.material=0;
        }
      }
    }else{
      // Brocade border with an inner braid and a worked metallic edge.
      for(const j of [13,16]){
        const path=[];
        for(let i=0;i<=32;i++){
          const t=i*.5;
          path.push([cuff(j,j+1,t,.09),cuff(j,j+1,t,.61)]);
        }
        stripe(path,elite?'#efd099':'#e1b980',facing);
      }
      if(detailed&&silk){
        for(let i=0;i<16;i++){
          const a=cuff(14,15,i,.45,.0023),b=cuff(14,15,i+.39,.82,.0023);
          const c=cuff(14,15,i+.75,.46,.0023);
          g.beam(a,b,.0016,ivory);g.beam(b,c,.0016,gold);
        }
      }
    }

    // Local hand coordinates: lateral (positive towards the little finger),
    // dorsal (positive towards the knuckles), longitudinal (towards the tips).
    g.material=1;
    const restForward=[-.382*side,.122-armSwing*.75,-1];
    const handGoal=greet?(side>0?[-.92,.397,-.297]:[.99,.23,-.216]):
      give?[-.136*side,.238-.038*side,-1]:
      lamp?[-.218,.01,-1]:[-side*(compact?.105:.203),.892+.079*side,-1];
    const forward=unit(lerp(restForward,handGoal,reach+kin));
    const tilt=-.33+reach*(lamp?3.47:3.393-.074*side)+(jumping?.17:0)+
      greet*(side>0?-.34:.09)+give*3.224;
    const dorsal0=unit(mul(cross(forward,width),-side));
    const lateral0=unit(mul(cross(forward,dorsal0),side));
    const lateral=add(mul(lateral0,cos(tilt)),mul(dorsal0,-sin(tilt)));
    const dorsal=add(mul(dorsal0,cos(tilt)),mul(lateral0,sin(tilt)));
    const hand=(x,h,z)=>add(wrist,add(mul(lateral,x),add(mul(dorsal,h),mul(forward,z))));
    const palm=[[-.05,.032,.027,-.001,-.003,shadow],[-.027,.0315,.0243,0,0,skin],
      [0,.0305,.0221,0,0,skin],[.012,.031,.0222,0,.001,skin],[.038,.0413,.0255,-.004,-.001,skin],
      [.062,.0434,.0229,-.002,0,skin],[.082,.0432,.0193,0,.001,skin],
      [.091,.0406,.0168,-.002,0,skin],[.098,.032,.0123,-.003,-.003,skin]];
    const metacarpals=sweep(palm.map(([z,w,h,x,y,col])=>[hand(x,y,z),w,h,col]),lateral,24,
      (t,j)=>{
        const d=-side*sin(t),x=cos(t),f=ease((j-2)/3);
        const pad=.13*bell(x+.46,.32)*bell(j-4.31,1.18)+.099*bell(x-.58,.28)*bell(j-4.7,1.8);
        return d>0?f*(.049+.045*cos(4.17*PI*x+.282))*d*d:
          (pad-.15*bell(x,.34)*bell(j-4.76,1.25))*(-d);
      },true,()=>forward,(p,j,i,c)=>{
        const a=tau*i/24,x=cos(a),palmar=-sin(a)*side;
        const pale=pigment(c,palmBase,ease((.36-palmar)*1.24));
        const warm=.38*bell(j-6.2,.76)+.34*bell(j-4.19,1.02)*bell(x+.55,.29)+.143*bell(j-2.46,.43);
        return pigment(pale,palmar<0?blush:knuckle,warm);
      });
    // Fine dorsal tendons rise from the wrist toward the index and ring knuckles.
    // Keep both edges conformal to the underlying skin on this bent hand.
    function palmSurface(u,v,lift,front){
      const angle=(front?(side===1?6:18):(side===1?18:6))+(front?-1:1)*side*u;
      const i=Math.floor(angle),j=Math.floor(v),next=min(j+1,metacarpals.length-1);
      const at=ring=>lerp(ring[i],ring[i+1],angle-i);
      return add(lerp(at(metacarpals[j]),at(metacarpals[next]),v-j),mul(dorsal,(front?-1:1)*lift));
    }
    const dorsalPt=(u,v,h)=>palmSurface(u,v,h,false);
    for(const f of [-1.5,-.5,.5,1.5]){
      const edge=[],light=[];
      for(let k=0;k<=8;k++){
        const t=k/8,v=2.35+3.91*t,u=f*(.297+1.538*t)+.14*sin(t*PI);
        const w=(.018+.146*sin(PI*t))*(1-.12*abs(f)),p=dorsalPt(u,v,.00049*sin(PI*t)+.00015);
        edge.push([dorsalPt(u-w,v,.00014),p]);light.push([p,dorsalPt(u+w,v,.00014)]);
      }
      stripe(edge,tint(skin,-6),dorsal);stripe(light,tint(skin,6),dorsal);
    }
    // Subtle branching superficial veins, with tapered ends under the skin.
    const offset=((seed>>>5)%17-8)*.022*side;
    for(const [branch,path] of [
      [[-.72,1.4],[-.64,2.7],[-.78,2.99],[-.87,3.34],[-.96,3.78],[-1.23,4.14],[-1.09,4.45],[-1.24,4.93],[-1.61,5.47]],
      [[-1.21,4.15],[-.64,4.33],[-.22,4.48],[.28,4.42],[.69,4.77],[1.15,5.18],[1.89,5.51]],
      [[.02,4.39],[.34,4.13],[.42,3.86],[.79,3.45],[.71,3.27],[.84,2.8],[1.17,2.44]]
    ].entries()){
      const line=path.map(([u,v],i)=>{
        const w=(.027+.066*sin(PI*i/(path.length-1)))*(work?1:.79);
        return [dorsalPt(u+offset-w,v,.00033),dorsalPt(u+offset+w,v,.00033)];
      });
      stripe(line,branch===0?vein:pigment(vein,skin,.37),dorsal);
    }
    // The thumb pad and three major palmar creases follow the wrist roll.
    // Coordinates interpolate the original skin rings to avoid floating decals.
    const palmOut=mul(dorsal,-1), palmCol=tint(skin,-20);
    function onPalm(u,v,h){
      return palmSurface(1.2*u,v,h,true);
    }
    for(const line of [
      [[-2.76,5.62],[-2,5.54],[-1,5.47],[0,5.36],[1,5.35],[2,5.46],[2.81,5.68]],
      [[-2.56,5.19],[-2,5.16],[-1,4.93],[0,4.62],[1,4.31],[1.76,4.21]],
      [[-2.34,5.14],[-1.44,4.8],[-1,4.53],[-.76,4.1],[-.81,3.78],[-1.29,3.2],[-1.83,2.91]],
      [[-2.22,2.34],[-1,2.42],[0,2.46],[1,2.4],[2.2,2.25]]
    ]){
      const mark=[],edge=[];
      for(let k=0;k<line.length;k++){
        const [u,v]=line[k],w=.019+.029*sin(PI*k/(line.length-1));
        const p=onPalm(u,v,.00036);
        mark.push([onPalm(u-.026,v-w,.00039),p]);
        edge.push([p,onPalm(u+.027,v+w,.00038)]);
      }
      stripe(mark,pigment(palmBase,palmCol,.64),palmOut);
      stripe(edge,tint(palmBase,4),palmOut);
    }
    if(detailed){
      for(let i=0;i<4;i++){
        const u=(i-1.5)*1.06;
        for(let k=0;k<2;k++){
          const trail=[];
          for(let j=0;j<=5;j++){
            const t=j/5,a=u+(t-.5)*.69,h=5.87+.087*k+.09*sin(t*PI)-.09*abs(i-1.5);
            trail.push([onPalm(a,h,.00032),onPalm(a,h+.028,.00031)]);
          }
          stripe(trail,pigment(blush,shadow,.33),palmOut);
        }
      }
    }
    const spread=jumping?.78:lamp?.58:.26+reach*.81+give*.21-greet*(side>0?.29:.11);
    const curl=lamp?.81:mix((jumping?.17:running?1.14:.54)*(1-(side===1?.65:.40)*reach),
      greet?(side>0?2.35:1.04):.423,kin);
    function digit(bones,u,up,thumb=false) {
      const n=detailed?12:8,m=bones.length-1;
      const direction=unit(sub(bones[1][0],bones[0][0]));
      const handed=dot(cross(direction,u),up)>0?1:-1;
      const tip=n*(handed>0?.25:.75);
      const rings=sweep(bones,u,n,(a,j)=>{
        const d=handed*sin(a);
        return j>m-5?(d<0?.086:-.038)*d*d:(j===3||j===6?.054:.012)*d*d;
      },true,null,(p,j,i,c)=>{
        const pad=-handed*sin(i*tau/n),light=pigment(c,palmBase,.59*max(0,pad));
        return pigment(light,blush,.42*ease((j-m+4)/3)+.21*bell(j-3,.72)+.17*bell(j-6,.78));
      });
      // Interpolate on each actual bent finger. The nail cannot jump round
      // to the underside as the last phalanx curls into the palm.
      function surface(t,v,lift,under=false){
        const a=tip+(under?n*.5:0)+t*n/12,i=Math.floor(a),low=Math.floor(v),h=min(m,low+1);
        const at=ring=>lerp(ring[(i+n)%n],ring[(i+1+n)%n],a-i);
        const q=lerp(at(rings[low]),at(rings[h]),v-low);
        const center=lerp(bones[low][0],bones[h][0],v-low);
        return add(q,mul(unit(sub(q,center)),lift));
      }
      for(const j of thumb?[3,5]:[3,6]){
        for(const inside of [false,true]){
          for(let p=0;p<(detailed&&inside?2:1);p++){
            const joint=[];
            for(let i=-3;i<=3;i++){
              const z=j-.172+p*.27+.11*(i/3)**2,w=.086-.024*abs(i/3);
              joint.push([surface(i*.39,z,.00024,inside),surface(i*.39,z+w,.00023,inside)]);
            }
            stripe(joint,inside?pigment(blush,shadow,.47):pigment(knuckle,shadow,.58),inside?mul(up,-1):up);
          }
        }
      }
      const start=m-(thumb?3.38:3.09);
      const nailRows=[[0,.55],[.09,.91],[.19,1.02],[.38,1.03],[.72,1.06],[.871,.956],[.94,.76],[1,.41]];
      const polish=nailRows.map(([v,w])=>Array.from({length:7},(_,i)=>{
        const x=(i-3)/3,r=(thumb?1.44:1.265)*w;
        return surface(x*r,mix(start,m-.65,v)+.04*x*x*(1-2*v),.00043+.00024*(1-x*x));
      }));
      for(let i=0;i<6;i++){
        for(let j=1;j<polish.length;j++){
          const color=j===1?pigment(nail,knuckle,.26):j===2?nailTip:j>=6?nailTip:
            pigment(nail,blush,.183*abs(i-2.5)+.074);
          stripe([[polish[j-1][i],polish[j-1][i+1]],[polish[j][i],polish[j][i+1]]],color,up);
        }
      }
      if(detailed){
        const line=[];
        for(let i=0;i<=6;i++){
          const t=(i-3)*.232,v=start-.052+.142*(i/3-1)**2;
          line.push([surface(t,v,.00023),surface(t,v+.056,.00021)]);
        }
        stripe(line,knuckle,up);
      }
    }
    for(let f=0;f<4;f++){
      const x=[-.031,-.0103,.0105,.0298][f],baseZ=[.082,.087,.083,.075][f];
      const len=[.081,.089,.082,.067][f],w=[.0102,.0107,.00995,.00885][f];
      const tip=(f-1.45)*.135*spread;
      const levels=[0,.14,.32,.43,.53,.675,.74,.818,.92,.973,1];
      const bends=[0,.04,.11,.19,.55,.72,.79,1.06,1.07,1.07,1.07];
      const size=[1.02,1.045,.94,.997,.91,.846,.89,.813,.782,.633,.31];
      let point=hand(x,0,baseZ);
      const bones=levels.map((t,j)=>{
        const bind=greet&&side>0?greet:0;
        const b=bends[j]*curl*(.88+f*.113)+.046-.057*reach+
          bind*(j<=3?.632:j<=6?.452:.301)-.064*give;
        if(j)point=add(point,mul(unit(add(mul(lateral,tip),add(mul(forward,cos(b)),mul(dorsal,-sin(b))))),(t-levels[j-1])*len));
        return [point,w*size[j],w*size[j]*1.065,j===3||j===6?knuckle:skin];
      });
      digit(bones,lateral,dorsal);
    }
    const thumbAxis=unit(add(lateral,mul(forward,.68))),opposition=.013*spread;
    const thumb=[[-.015,-.006,.014,.012],[-.023,-.011,.029,.0185],[-.035,-.011,.043,.018],
      [-.045-opposition*.42,-.008,.056,.0155],[-.052-opposition*.72,-.007,.067,.0133],
      [-.055-opposition*.96,-.006,.076,.0129],[-.057-opposition*1.08,-.007,.083,.0114],
      [-.058-opposition*1.22,-.009,.092,.0109],[-.058-opposition*1.3,-.011,.098,.0083],[-.058-opposition*1.33,-.012,.101,.004]];
    digit(thumb.map(([x,y,z,w],j)=>{
      const curl=(side>0?1:.45)*greet*ease((j-2)/7);
      return [hand(x+.047*curl,y-.035*curl,z-.009*curl),w,w*1.07,j===4?knuckle:skin];
    }),thumbAxis,dorsal,true);
  }

  g.material=0;
  if(pose==='lantern'){
    g.material=5;
    // Oil lamp resting on the upturned right palm. The wick is at
    // (0.305, 1.425, -0.455), or x = 0.112 for compact portrait screens.
    const brass='#bb8742',iron='#442b20',rim='#8b502c',wax='#ffb641',flame='#ffde71';
    const at=(x,y,z)=>[(compact?.112:.305)+x,1.425+y,-.455+z];
    const lathe=(a,n=12)=>sweep(a.map(([y,r,c])=>[at(0,y,0),r,r,c]),X,n);
    lathe([[-.098,.044,iron],[-.094,.061,brass],[-.089,.061,rim],[-.085,.052,iron],
      [-.077,.049,rim],[-.074,.059,brass],[-.07,.057,iron],[-.064,.054,iron]]);
    lathe([[-.064,.024,rim],[-.056,.037,brass],[-.051,.036,rim],[-.045,.025,brass],
      [-.04,.023,brass],[-.038,.009,iron],[-.031,.005,iron]]);
    g.material=0;
    lathe([[-.032,.005,wax],[-.016,.017,flame],[.003,.013,flame],[.016,.008,wax],[.031,.001,wax]]);
    g.material=5;
    const sides=8,point=(i,y,r=.053)=>at(sin((i+.5)*tau/sides)*r,y,cos((i+.5)*tau/sides)*r);
    for(let i=0;i<sides;i++){
      g.beam(point(i,-.068),point(i,.058),.0065,iron);
      for(let y of [-.061,.047])g.beam(point(i,y),point(i+1,y),.0046,brass);
      if(i>=1&&i<=5) {
        // Warm translucent-looking paper behind the open viewing side.
        const ys=[-.059,-.035,-.017,.014,.032,.046],cols=['#da6427','#ffac46','#ffcf5d','#ffb641','#e98539'];
        for(let j=0;j+1<ys.length;j++){
          const a=point(i,ys[j],.052),b=point(i+1,ys[j],.052),c=point(i+1,ys[j+1],.052),d=point(i,ys[j+1],.052);
          g.quad(a,b,c,d,cols[j]);
        }
        for(let y of [-.041,.027])g.beam(point(i,y),point(i+1,y),.0024,rim);
      }
      if(i!==6){
        const mid=y=>lerp(point(i,y),point(i+1,y),.5);
        for(const v of [i,i+1]){
          g.beam(point(v,-.031),mid(-.058),.0028,iron);
          g.beam(point(v,.019),mid(.045),.0028,iron);
        }
      }
      g.beam(point(i,.056,.071),point(i,.079,.024),.0037,brass);
    }
    lathe([[.047,.054,iron],[.052,.071,brass],[.057,.071,rim],[.066,.043,iron],
      [.078,.025,brass],[.084,.023,iron],[.089,.015,brass],[.096,.009,rim],[.101,.004,brass]],8);
    for(let j=0;j<12;j++){
      const loop=i=>at(.013*cos(i*tau/12),.105+.015*sin(i*tau/12),.007*cos(i*tau/12));
      g.beam(loop(j),loop(j+1),.0032,brass)
    }
  }
  g.material=previousMat;g.uvFace=previousUV;
}
