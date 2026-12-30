// First-person avatar. Metres, +Y up, -Z forward, eyes at (0, 1.57, 0).
// The body follows yaw only. Head pitch belongs to the camera, never the torso.
// phase: null for rest, radians for gait, [0, PI] for a reach and withdrawal.
function buildBody(g,era,role,seed,phase=null,pose='idle',compact=false) {
  const {sin,cos,PI,hypot,max,min,abs,sqrt}=Math, tau=2*PI;
  const add=(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]];
  const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
  const mul=(a,v)=>[a[0]*v,a[1]*v,a[2]*v];
  const lerp=(a,b,t)=>add(a,mul(sub(b,a),t));
  const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
  const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const unit=a=>mul(a,1/(hypot(...a)||1)),X=[1,0,0],Y=[0,1,0],Z=[0,0,1];
  const tint=(c,k)=>'#'+[16,8,0].map(i=>min(255,max(0,(parseInt(c.slice(1),16)>>i&255)+k)).toString(16).padStart(2,'0')).join('');
  const smooth=g.smoothTri?g.smoothTri.bind(g):g.tri.bind(g);
  const moving=phase!==null && (pose==='idle'||pose==='run'||pose==='walk'||pose==='lantern'),running=pose==='run',jumping=pose==='jump';
  const advance=moving?sin(phase):0, swing=moving?cos(phase):0;
  const reaching=pose==='reach'?(phase===null?1:max(0,sin(phase))):0;
  const wild=role==='wild',elite=['ruler','official'].includes(role);
  const palette={
    tang:['#39635f','#284546','#c0934d'],han:['#814738','#502c31','#c59863'],
    qin:['#42494b','#27282b','#a94931'],shang:['#917352','#543c2c','#ba7e43'],
    song:['#738c81','#344f4b','#cab691'],ming:['#425c74','#252f47','#bc7543'],
    myth:['#3c766d','#202c48','#e4bd71'],custom:['#526f7d','#2f4654','#ba8f63']
  };
  const [dye,edge,gold]=wild?['#9f7851','#533a29','#c29866']:role==='ruler'?['#b17939','#612e21','#edc375']:
    (palette[era]||palette.custom);
  const robe=tint(dye,(seed>>>4)%15-7),dark=tint(robe,-22),bright=tint(robe,12);
  const ivory=wild?'#c3a482':'#e3d4ac',leather='#503628',shoe='#322e2b',pants='#4b4d4a';
  const skin=['#c89069','#ce9770','#bd835a','#d19a75'][(seed>>>2)%4];
  const knuckle=tint(skin,-7),nail=tint(skin,27),shadow=tint(skin,-21);

  // Sweep elliptical cross-sections along a centre line. Tangents are derived
  // from the actual wrinkled surface, to keep highlights continuous at seams.
  function sweep(rows,axis=X,n=10,ripple=null,cap=true,axisT=null) {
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
    for(let j=1;j<rings.length;j++){
      const l=rings[j-1],r=rings[j],nl=normals[j-1],nr=normals[j],c=rows[j-1][3];
      for(let i=0;i<n;i++){
        const k=(i+1)%n;
        smooth(l[i],l[k],r[k],c,nl[i],nl[k],nr[k]);smooth(l[i],r[k],r[i],c,nl[i],nr[k],nr[i]);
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
  sweep([[.938,.185,.125,dark],[.952,.189,.136,leather],[.965,.19,.137,gold],
    [.969,.19,.137,edge],[1.002,.19,.136,leather],[1.011,.188,.134,ivory],
    [1.018,.186,.131,leather],[1.025,.181,.125,leather]].map(([y,w,d,c])=>[[0,y,.119],w,d,c]),X,28);
  for(let side of [-1,1]){
    g.box(.044*side,.986,beltFront-.007,.008,.058,.014,gold);
    g.box(0,.986+side*.026,beltFront-.007,.091,.008,.014,gold);
    g.box(.099*side,.986,.002,.018,.078,.016,leather,0,-side*.56);
  }
  g.box(0,.986,beltFront-.004,.081,.042,.01,elite?gold:leather);
  g.box(.013,.985,beltFront-.011,.05,.007,.011,gold);
  const cord=[[-.092,.978,-.009],[-.11+advance*.013,.906,-.025],[-.08+advance*.023,.844,-.042-frontStep*.52]];
  sweep(cord.map(p=>[p,.004,.004,gold]),X,6);
  const knot=cord[2];
  sweep([[add(knot,[0,-.074,-.012]),.018,.012,edge],[add(knot,[0,-.019,0]),.008,.008,gold],
    [knot,.012,.011,leather],[add(knot,[0,.012,0]),.007,.006,gold]],X,9);

  for(const side of [-1,1]) {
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

    const lamp=pose==='lantern' && side===1;
    const reach=lamp?1:reaching, armSwing=lamp?0:step*(running?.134:.076);
    const lifted=lamp?[compact?.131:.324,1.305,-.374]:
      side===1?[compact?.094:.143,1.226,-.271]:[compact?-.106:-.172,1.185,-.252];
    const shoulder=[side*.205,1.318,.14];
    const wrist=jumping?[side*.376,1.34,-.34]:lerp(
      [side*((compact?.21:.322)+(running?.028:0)),1.25+side*.006-armSwing*.62+(running?.035:0),-.378-side*.007+armSwing*.65],
      lifted,reach);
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
    const sleeveRings=sweep(sleeve,width,16,(a,j)=>(j<12?.041:.012)*sin(7*a+.4*j+side),
      true,j=>unit(lerp(upper,lower,blend[j])));
    const facing=unit([-.46*side,1,0]),seam=side===1?11:5;
    const piping=sleeveRings.slice(5,13).map((ring,j)=>{
      const mid=sleeve[j+5][0],a=ring[seam],p=add(a,mul(unit(sub(a,mid)),.0008));
      return [lerp(p,ring[seam-1],.085),lerp(p,ring[seam+1],.085)];
    });
    stripe(piping,elite?gold:dark,facing);
    if(!wild)for(let i=0;i<16;i+=2){
      const a=sleeveRings[14],b=sleeveRings[15],m=lerp(a[i+1],b[i+1],.5);
      const n=unit(sub(m,lerp(elbow,wrist,.812))),lift=p=>add(p,mul(n,.0014));
      const d=[lerp(a[i+1],m,.18),lerp(m,lerp(a[i],b[i],.5),.51),lerp(b[i+1],m,.18),lerp(m,lerp(a[(i+2)%16],b[(i+2)%16],.5),.51)].map(lift);
      stripe([[d[0],d[1]],[d[3],d[2]]],elite?ivory:gold,n);
    }

    // Local hand coordinates: lateral (positive towards the little finger),
    // dorsal (positive towards the knuckles), longitudinal (towards the tips).
    const forward=unit(lerp([-.41*side,.018-armSwing*.75,-1],
      lamp?[-.218,.01,-1]:side===1?[compact?-.18:-.277,.925,-1]:[compact?.25:.435,.74,-1],reach));
    const tilt=-.38+reach*(lamp?3.52:side===1?3.31:3.17)+(jumping?.17:0);
    const dorsal0=unit(mul(cross(forward,width),-side));
    const lateral0=unit(mul(cross(forward,dorsal0),side));
    const lateral=add(mul(lateral0,cos(tilt)),mul(dorsal0,-sin(tilt)));
    const dorsal=add(mul(dorsal0,cos(tilt)),mul(lateral0,sin(tilt)));
    const hand=(x,h,z)=>add(wrist,add(mul(lateral,x),add(mul(dorsal,h),mul(forward,z))));
    const palm=[[-.05,.032,.027,-.001,-.003,shadow],[-.027,.031,.025,0,0,skin],
      [0,.03,.023,0,0,skin],[.012,.032,.023,0,.001,skin],[.038,.042,.026,-.004,-.001,skin],
      [.062,.044,.023,-.002,0,skin],[.082,.043,.02,0,.001,skin],[.091,.04,.017,0,0,skin],[.098,.031,.012,0,-.003,skin]];
    const metacarpals=sweep(palm.map(([z,w,h,x,y,col])=>[hand(x,y,z),w,h,col]),lateral,20,
      (t,j)=>j>=4?.033*cos(12*t+.09*side)*abs(sin(t)):0);
    // Fine dorsal tendons rise from the wrist toward the index and ring knuckles.
    // Keep both edges conformal to the underlying skin on this bent hand.
    for(const offset of [-2,1]){
      const strip=metacarpals.slice(2,7).map((ring,j)=>{
        const i=(side===1?15:5)+offset;
        const mid=ring[i],normal=unit(sub(mid,hand(0,0,palm[j+2][0])));
        const apex=add(mid,mul(normal,.00046));
        return [lerp(apex,ring[i-1],.043),lerp(apex,ring[i+1],.063)];
      });
      stripe(strip,tint(skin,-8),dorsal);
    }
    // The thumb pad and three major palmar creases follow the wrist roll.
    // Coordinates interpolate the original skin rings to avoid floating decals.
    const palmOut=mul(dorsal,-1), palmCol=tint(skin,-20);
    function onPalm(u,v,h){
      const angle=(side===1?5:15)-side*u;
      const i=Math.floor(angle),j=Math.floor(v);
      const at=ring=>lerp(ring[i],ring[i+1],angle-i);
      return add(lerp(at(metacarpals[j]),at(metacarpals[j+1]),v-j),mul(palmOut,h));
    }
    for(const line of [
      [[-2.76,5.62],[-2,5.54],[-1,5.47],[0,5.36],[1,5.35],[2,5.46],[2.81,5.68]],
      [[-2.56,5.19],[-2,5.16],[-1,4.93],[0,4.62],[1,4.31],[1.76,4.21]],
      [[-2.34,5.14],[-1.44,4.8],[-1,4.53],[-.76,4.1],[-.81,3.78],[-1.29,3.2],[-1.83,2.91]],
      [[-2.22,2.34],[-1,2.42],[0,2.46],[1,2.4],[2.2,2.25]]
    ]){
      stripe(line.map(([u,v])=>[onPalm(u,v-.024,.00073),onPalm(u,v+.024,.00073)]),palmCol,palmOut);
    }
    const spread=jumping?.78:lamp?.58:.26+reach*1.04;
    const curl=lamp?.81:(jumping?.17:running?1.14:.54)*(1-(side===1?.65:.40)*reach);
    function digit(bones,u,up) {
      const rings=sweep(bones,u,8);
      // The nail follows three distal rings and the direction of the last joint.
      for(const j of [3,6]){
        const [center]=bones[j],r=rings[j],prev=rings[j-1];
        const k=dot(sub(r[2],center),up)<0?2:6;
        stripe([k-1,k,k+1].map(i=>{
          const lift=mul(unit(sub(r[i],center)),.00021);
          return [add(r[i],lift),add(lerp(r[i],prev[i],.12),lift)];
        }),palmCol,mul(up,-1));
      }
      const polish=[];
      for(let j=bones.length-4;j<bones.length-1;j++){
        const [center]=bones[j],ring=rings[j],k=dot(sub(ring[2],center),up)>0?2:6;
        const apex=ring[k], out=unit(sub(apex,center));
        const border=idx=>add(lerp(apex,ring[idx],j===bones.length-4?.48:.71),mul(out,.00058));
        polish.push([border(k-1),add(apex,mul(out,.00047)),border(k+1)]);
      }
      for(let i=0;i<2;i++)stripe(polish.map(r=>[r[i],r[i+1]]),nail,up);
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
        const b=bends[j]*curl*(.88+f*.15)+.046-.057*reach;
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
    digit(thumb.map(([x,y,z,w],j)=>[hand(x,y,z),w,w*1.07,j===4?knuckle:skin]),thumbAxis,dorsal);
  }

  if(pose==='lantern'){
    // Oil lamp resting on the upturned right palm. The wick is at
    // (0.305, 1.425, -0.455), or x = 0.112 for compact portrait screens.
    const brass='#bb8742',iron='#442b20',rim='#8b502c',wax='#ffb641',flame='#ffde71';
    const at=(x,y,z)=>[(compact?.112:.305)+x,1.425+y,-.455+z];
    const lathe=(a,n=12)=>sweep(a.map(([y,r,c])=>[at(0,y,0),r,r,c]),X,n);
    lathe([[-.098,.044,iron],[-.094,.061,brass],[-.089,.061,rim],[-.085,.052,iron],
      [-.077,.049,rim],[-.074,.059,brass],[-.07,.057,iron],[-.064,.054,iron]]);
    lathe([[-.064,.024,rim],[-.056,.037,brass],[-.051,.036,rim],[-.045,.025,brass],
      [-.04,.023,brass],[-.038,.009,iron],[-.031,.005,iron]]);
    lathe([[-.032,.005,wax],[-.016,.017,flame],[.003,.013,flame],[.016,.008,wax],[.031,.001,wax]]);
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
}
