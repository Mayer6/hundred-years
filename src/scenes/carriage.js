'use strict';
// A small freight cart. All units in metres. Local forward is +Z, axle is X.
// The vehicle, wheel, bay horse and seated driver are separately cacheable.
function carriageTools(g,era){
  const {sin,cos,PI,abs,min,max,hypot}=Math,tau=PI*2;
  const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
  const add=(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]];
  const mul=(a,t)=>[a[0]*t,a[1]*t,a[2]*t];
  const at=(a,b,t)=>add(a,mul(sub(b,a),t));
  const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
  const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const unit=a=>mul(a,1/(hypot(...a)||1));
  const X=[1,0,0],Y=[0,1,0],Z=[0,0,1];
  const box=(...a)=>g.box(...a),rod=(...a)=>g.beam(...a);
  const wood=['shang','qin','han'].includes(era)?['#6e442a','#85583a','#96673d','#a77a4f']:
    ['#70442e','#8b5236','#a76a3f','#b77f4d'];
  const dark='#4d3125',metal='#4c4a46',brass='#af8041',linen='#d4bd92';
  const dye=({qin:'#394446',han:'#783c36',tang:'#436b65',song:'#476475',ming:'#86463b',
    shang:'#966e4a',myth:'#456779'})[era]||'#805140';
  // Elliptical cross-sections with continuous normals, local variable radius,
  // optional asymmetric dorsal / ventral profiles, and a selectable end cap.
  function sweep(rows,n=9,axis=X,dir=null,cap=true,shape=null){
    const rings=[],N=[];
    for(let j=0;j<rows.length;j++){
      const [p,w,h]=rows[j],v=dir||unit(sub(rows[min(rows.length-1,j+1)][0],rows[max(0,j-1)][0]));
      const b=unit(cross(v,abs(dot(axis,v))>.98?(abs(v[2])>.88?Y:Z):axis)),a=cross(b,v);
      const ring=[];
      for(let i=0;i<n;i++){
        const t=i*tau/n;let x=cos(t)*w,y=sin(t)*h;
        if(shape)[x,y]=shape(x,y,t,j);
        ring.push(add(p,add(mul(a,x),mul(b,y))));
      }
      rings.push(ring);
    }
    const last=rows.length-1;
    for(let j=0;j<=last;j++){
      N.push(rings[j].map((p,i)=>unit(cross(
        sub(rings[j][(i+1)%n],rings[j][(i+n-1)%n]),sub(rings[min(last,j+1)][i],rings[max(0,j-1)][i])))));
    }
    const face=g.smoothTri?g.smoothTri.bind(g):g.tri.bind(g);
    for(let j=0;j<last;j++){
      const r=rings[j],s=rings[j+1],a=N[j],b=N[j+1],c=rows[j][3];
      for(let i=0;i<n;i++){
        const k=(i+1)%n,paint=typeof c==='function'?c(i,n,j):c;
        face(r[i],r[k],s[k],paint,a[i],a[k],b[k]);face(r[i],s[k],s[i],paint,a[i],b[k],b[i]);
      }
    }
    if(cap)for(let i=0;i<n;i++){
      const k=(i+1)%n;
      const pick=c=>typeof c==='function'?c(i,n):c;
      g.tri(rows[0][0],rings[0][k],rings[0][i],pick(rows[0][3]));
      g.tri(rows[last][0],rings[last][i],rings[last][k],pick(rows[last][3]));
    }
    return rings;
  }
  const pipe=(a,b,r,s,col,n=7,axis=X)=>sweep([[a,r,r,col],[b,s,s,col]],n,axis,null,false);
  const path=(pts,r,c,n=6,axis=X)=>sweep(pts.map(p=>[p,r,r,c]),n,axis,null,false);
  const ov=(x,y,z,w,h,d,c,n=8,m=5)=>{
    const rows=[];
    for(let j=0;j<=m;j++){
      const a=(j/m-.5)*(PI-.038);
      rows.push([[x,y+h*sin(a),z],w*cos(a),d*cos(a),c]);
    }
    return sweep(rows,n,X,Y,false);
  };
  return {X,Y,Z,wood,dark,metal,brass,linen,dye,sweep,pipe,path,ov,rod,box,add,sub,mul,at,unit,cos,sin,PI,tau};
}

function buildCartWheel(g,era){
  const {X,Y,wood,dark,metal,brass,sweep,pipe,cos,sin,tau}=carriageTools(g,era);
  const saved=g.material||0;
  // Turned hub and iron axle caps are concentric about the X axis. This
  // wheel is symmetric and can be instanced on either side of the cart.
  const lathe=(profile,n=14)=>sweep(profile.map(([x,r,c])=>[[x,0,0],r,r,c]),n,Y,X);
  g.material=0;
  lathe([[-.102,.04,dark],[-.089,.065,wood[1]],[-.062,.08,wood[2]],[-.034,.104,wood[1]],
    [.034,.104,wood[2]],[.062,.08,wood[1]],[.089,.065,dark],[.102,.04,dark]]);
  const radial=(t,r,x=0)=>[x,r*cos(t),r*sin(t)];
  for(let j=0;j<14;j++){
    const t=tau*j/14;
    pipe(radial(t,.079),radial(t,.446),.026,.0168,wood[1+j%2],6);
    pipe(radial(t,.117),radial(t,.145),.026,.025,wood[3],6);
  }
  const circle=(r,x)=>Array.from({length:42},(_,k)=>radial(tau*k/42,r,x));
  const profile=[[.431,-.032],[.425,-.02],[.425,.02],[.431,.032],[.465,.032],[.474,.027],[.474,-.027],[.465,-.032]];
  const hoops=profile.map(([r,x])=>circle(r,x));
  for(let k=0;k<hoops.length;k++){
    const a=hoops[k],b=hoops[(k+1)%hoops.length];
    for(let i=0;i<a.length;i++){
      const j=(i+1)%a.length;
      g.quad(a[i],a[j],b[j],b[i],wood[(Math.floor((i+1)/3)%2)+(k===1?0:1)]);
    }
  }
  g.material=5;
  for(let k=0;k<42;k++){
    const arc=(i,x)=>radial(tau*i/42,.48,x);
    g.quad(arc(k,-.031),arc(k,.031),arc(k+1,.031),arc(k+1,-.031),metal);
    for(const s of [-1,1]){
      const a=s*.031,f=(i)=>radial(tau*i/42,.468,s*.033);
      g.quad(f(k),arc(k,a),arc(k+1,a),f(k+1),k%3?metal:'#625e54');
    }
  }
  for(const s of [-1,1]){
    const cap=[[s*.072,.078,metal],[s*.089,.073,metal],[s*.103,.049,brass],[s*.111,.035,metal]];
    lathe(s<0?cap.reverse():cap,10);
    for(let j=0;j<14;j++){
      const t=tau*j/14;
      pipe(radial(t,.454,s*.033),radial(t,.454,s*.038),.0059,.0048,brass,5);
    }
  }
  g.material=saved;
}

function buildCart(g,era,cargo='grain'){
  const {X,Y,Z,wood,dark,metal,brass,linen,dye,sweep,pipe,path,ov,rod,box,add,at,cos,sin,tau}=carriageTools(g,era);
  const saved=g.material||0,rope='#ad8658',leather='#53392b';
  g.material=0;
  box(0,.48,0,1.452,.098,.106,dark);
  for(const s of [-1,1]){
    box(s*.466,.604,0,.095,.135,2.023,wood[0]);
    box(s*.447,.516,0,.184,.115,.193,wood[1]);
    for(const j of [-1,1])box(s*.446,.539,j*.063,.192,.047,.03,dark);
  }
  for(let k=0;k<4;k++)box(0,.656,-.844+k*.548,1.256,.062,.091,dark);
  for(let k=0;k<10;k++){
    const x=(k-4.5)*.12;
    box(x,.706,0,.117,.048,2.012,wood[1+k%3]);
    for(const z of [-.917,.901])box(x,.731,z,.014,.004,.014,dark);
  }
  // Side board joints are held by upright stakes and iron straps.
  for(const s of [-1,1]){
    const x=.592*s;
    for(let k=0;k<3;k++)box(x,.797+k*.131,-.266,.059,.124,1.436,wood[2-k%2]);
    box(x,1.136,-.266,.078,.056,1.514,wood[0]);
    for(const z of [-.953,-.419,.086,.422]){
      box(x*1.067,.924,z,.054,.501,.065,wood[1]);
      box(x*1.067,1.151,z,.057,.031,.068,dark);
      g.material=5;
      for(const y of [.773,.994,1.135])ov(x*1.117,y,z,.006,.009,.009,metal,6,3);
      g.material=0;
    }
    for(let k=0;k<3;k++){
      const y=.791+.129*k,z=-.985;
      if(s===1)box(0,y,z,1.151,.12,.047,wood[1+k%2]);
      if(!k)box(x*.71,.921,z-.031,.058,.421,.036,wood[0]);
    }
    box(s*.444,.94,.655,.087,.43,.095,wood[0]);
    rod([s*.448,.723,.947],[s*.448,1.102,.667],.057,wood[1]);
    // The shafts fit around a 74 cm wide horse; the cross-tie is behind
    // its hind legs and never intersects the swinging hooves.
    const rail=[[s*.492,.611,-.698],[s*.479,.684,.753],[s*.444,.816,1.28],
      [s*.42,1.021,2.19],[s*.411,1.052,2.35]];
    sweep(rail.map((p,i)=>[p,.043-i*.003,.047-i*.004,wood[i===3?0:2]]),8,X);
    for(const t of [.1,.145,.873,.916]){
      const a=at(rail[2],rail[3],t),b=at(rail[2],rail[3],t+.027);
      pipe(a,b,.043,.041,t<.5?rope:leather,8);
    }
    const leatherTie=[[s*.414,1.049,2.345],[s*.373,1.125,2.356],[s*.35,1.282,2.378]];
    path(leatherTie,.013,leather,6);
    for(const z of [.99,1.218])rod([s*.447,.707,.771],[s*.456,.521,z],.033,dark);
    // Reins at both sides of the horse, from the driver's grip to the bit.
    path([[s*.177,1.489,1.028],[s*.237,1.432,1.317],[s*.321,1.437,1.689],
      [s*.347,1.485,2.21],[s*.326,1.515,2.73],[s*.255,1.482,3.152],[s*.104,1.415,3.559]],.0063,leather,5);
  }
  box(0,1.132,-.988,1.191,.056,.063,wood[0]);
  box(0,1.087,.647,1.126,.08,.397,wood[2]);
  box(0,1.133,.647,.82,.054,.331,dye);
  box(0,.511,1.135,1.015,.061,.24,wood[1]);
  box(0,.771,1.11,.83,.061,.058,dark);
  if(cargo==='cloth')g.material=6;
  if(cargo==='grain'){
    // A stack of compressible grain sacks, cinched by crossed hemp ropes.
    const sack=(x,y,z,k)=>{
      const c=['#c09d6b','#b88e56','#cca977','#b1996b'][k%4],xs=k%2?.018:-.013;
      const rows=[[0,.16,.136],[.026,.226,.182],[.127,.265,.219],[.259,.241,.211],
        [.331,.192,.176],[.381,.082,.064],[.414,.035,.035],[.433,.036,.034],[.456,.073,.065]];
      const rings=sweep(rows.map(([h,w,d],i)=>[[x+xs*h*3,y+h,z-.041*h],w,d,i===6?dark:c]),12,X,Y,
        true,(a,b,t,i)=>[a*(1+.029*sin(5*t+i*.1)),b*(1+.041*sin(4*t+.3*i))]);
      path(rings.slice(0,7).map(row=>row[k%2?9:3]),.0038,'#997449',5);
      pipe([x+xs*1.24,y+.405,z-.017],[x+xs*1.31,y+.426,z-.017],.043,.041,rope);
    };
    for(let j=0;j<3;j++)for(const s of [-1,1])sack(s*.267,.728,-.739+j*.446,j*2+(s>0));
    for(let k=0;k<2;k++)sack(.007,1.079,-.512+k*.448,1+k);
    for(const s of [-1,1]){
      const x=s*.606;
      path([[x,.767,-.95],[x,1.171,-.907],[x*.57,1.269,-.674],[x*.28,1.428,-.45],
        [x*.17,1.446,-.23],[-x*.202,1.439,-.071],[-x*.72,1.196,.237],[-x,.802,.411]],.0093,rope);
    }
  }else if(cargo==='cloth'){
    const hues=['#435b67','#884339','#b1a166',dye,'#bb7848','#784a51','#c0b28a','#465141'];
    for(let row=0;row<3;row++){
      const n=4-row;
      for(let k=0;k<n;k++){
        const y=.871+row*.221,z=-.732+(k+row*.5)*.281,col=hues[(k+row*3)%hues.length];
        const ends=[[-.539,.119,linen],[-.521,.134,col],[-.507,.139,col],[-.387,.138,dark],[-.364,.139,col],
          [.364,.139,dark],[.387,.138,col],[.507,.139,col],[.521,.134,linen],[.539,.119,linen]];
        sweep(ends.map(([x,r,c])=>[[x,y,z],r,r,c]),10,Y,X);
        for(const s of [-1,1])pipe([s*.539,y,z],[s*.568,y,z],.039,.037,wood[2],8,Y);
      }
    }
    for(const s of [-1,1])path([[s*.394,.711,-1.027],[s*.395,1.17,-.992],[s*.376,1.378,-.674],
      [s*.373,1.466,-.456],[s*.393,1.454,-.162],[s*.402,1.224,.128],[s*.42,.735,.402]],.012,rope);
  }else{
    // Two travelling ties and a simple woven floor are left in the empty bed.
    for(let k=0;k<3;k++){
      const coil=[];
      for(let i=0;i<=17;i++)coil.push([-.271+.169*cos(i*tau/17),.744+.015*k,-.573+.193*sin(i*tau/17)]);
      path(coil,.0089,rope,5,Y);
    }
  }
  g.material=saved;
}

function buildDraftHorse(g,era,phase=null){
  const {X,Y,Z,dark,metal,brass,dye,sweep,pipe,path,ov,add,at,cos,sin,tau}=carriageTools(g,era);
  const previous=g.material||0;
  const motion=phase==null?0:1,p=phase||0;
  const bob=.017*motion*sin(2*p-.53),nod=.031*motion*sin(2*p+.315);
  const coat=era==='qin'?'#664334':era==='myth'?'#947d67':'#854b32';
  const red=era==='qin'?'#79503d':era==='myth'?'#a58c70':'#93583b';
  const flank=era==='qin'?'#55372c':era==='myth'?'#826954':'#6f402c';
  const sooty='#412827',mane='#271d1c',muzzle='#58423b',sock='#513931',hoof='#302a27';
  const harness='#3a251c',thread='#9b6436',white='#dfcba5';
  g.material=0;
  // Anatomical landmarks from the tail dock, croup, loin and rib cage to
  // the shoulder and breast. The barrel hangs lower than the croup.
  const profile=[[-.759,1.168,.092,.1],[-.707,1.182,.191,.221],[-.619,1.187,.257,.274],
    [-.503,1.183,.305,.302],[-.352,1.174,.306,.269],[-.188,1.135,.297,.278],
    [-.041,1.116,.316,.313],[.154,1.118,.332,.344],[.296,1.139,.33,.358],
    [.413,1.155,.314,.362],[.527,1.155,.262,.331],[.606,1.141,.191,.241],[.665,1.132,.12,.137]];
  const bodyPaint=(i,n)=>i<n/2?(i===3||i===4?red:coat):i>n*.673&&i<n*.84?flank:coat;
  sweep(profile.map(([z,y,w,d])=>[[0,y+bob,z],w,d,bodyPaint]),16,X,Z,true,
    (x,y,t)=>[x*(1-.082*Math.max(0,-sin(t))),y]);
  const neck=[[[0,1.205+bob,.399],.261,.267,coat],[[0,1.367+bob,.471],.231,.31,coat],
    [[0,1.50+nod*.55,.555],.19,.277,coat],[[0,1.607+nod*.68,.618],.162,.222,red],
    [[0,1.692+nod*.83,.704],.137,.183,red],[[0,1.735+nod,.776],.119,.128,coat],
    [[0,1.716+nod,.859],.107,.109,flank]];
  sweep(neck,13,X);
  // Pelvis rolls out of phase with the shoulder. Each stance displaces the
  // hoof by exactly the distance travelled, then flexes on the return.
  for(const s of [-1,1])for(const fore of [false,true]){
    // Offset the foreleg by 19% of a cycle. With the given stride length
    // this leaves 20 cm between the two hooves on the same side as they pass.
    const offset=(s>0?.5:0)+(fore?.81:0),t=(p/tau+offset+4)%1;
    const back=2.45*.505/2,u=(t-.505)/.495,L=u*(1-u);
    const step=motion*back*(t<.505?1-2*t/.505:-1+2*u*u*(3-2*u)-1.96*L*(1-2*u));
    const air=t<.505?0:motion*sin(Math.PI*u)**2;
    const lift=(fore?.185:.165)*air,drive=s*.019*motion*cos(p+(fore?1.72:0));
    const y=(fore?1.138:1.159)+bob+drive;
    const x=s*(fore?.192:.211),toe=s*(fore?.184:.218),z=fore?.495:-.583;
    const foot=[toe,lift,z+step];
    // A toe that has just left the road rolls down, then lifts to plant.
    const angle=air*(fore?.64:.59)*cos(Math.PI*(u-.16));
    const center=(h,fwd=0,lat=0)=>{
      const pitch=angle*(1-Math.min(1,h/.194));
      return [foot[0]+lat*s,foot[1]+h*cos(pitch)-fwd*sin(pitch),foot[2]+fwd*cos(pitch)+h*sin(pitch)];
    };
    const fetlock=center(.177,-.064-.042*air);
    const joint=[s*(fore?.182:.207),.47+.112*air+.039*Math.abs(step),
      (fore?.471:-.666)+step*(fore?.56:.493)+(fore?.206:-.117)*air];
    const elbow=[x,.807+bob*.32+air*.063,(fore?.294:-.26)+step*.338+air*(fore?.16:.09)];
    const upper=[x,y,(fore?.42:-.493)+step*.101];
    // Rounded haunch or shoulder blade, then carpus/hock, cannon and fetlock.
    sweep([
      [[x*.918,y+.189,upper[2]-.014],fore?.087:.108,fore?.112:.157,coat],
      [upper,fore?.129:.144,fore?.178:.225,fore?coat:red],
      [at(upper,elbow,.46),fore?.128:.147,fore?.169:.214,coat],
      [at(upper,elbow,.75),fore?.094:.121,fore?.137:.137,fore?flank:coat],
      [elbow,fore?.079:.098,fore?.093:.116,flank],
      [at(elbow,joint,.31),fore?.068:.083,fore?.077:.101,coat],
      [at(elbow,joint,.64),fore?.048:.056,fore?.059:.073,flank],
      [at(elbow,joint,.83),.047,.061,flank],
      [joint,.056,fore?.067:.081,sock],
      [at(joint,fetlock,.18),.041,.046,sock],
      [at(joint,fetlock,.65),.035,.041,sock],
      [at(joint,fetlock,.89),.044,.047,sock],
      [fetlock,.049,.057,sock],[center(.123,-.035),.043,.049,fore&&s===1?white:sock],
      [center(.074,-.012),.047,.05,fore&&s===1?white:sock]
    ],9,X,Y);
    sweep([[center(0,.012),.062,.079,hoof],[center(.011,.012),.064,.078,'#4e4540'],
      [center(.068,-.001),.056,.061,'#665247'],[center(.085,-.009),.048,.056,sock]],9,X,
      [0,cos(angle),sin(angle)]);
  }
  // Head, face planes, nostrils and bit. The bit is anchored, letting neck
  // flex absorb a small nod without creating a gap at the end of the reins.
  const h=(x,y,z)=>[x,y+nod*Math.max(0,Math.min(1,(y-1.409)/.24)),z];
  sweep([[h(0,1.803,.788),.103,.125,red],[h(0,1.773,.858),.143,.154,red],
    [h(0,1.705,.917),.153,.162,coat],[h(0,1.639,.98),.128,.142,coat],
    [h(0,1.569,1.045),.103,.115,coat],[h(0,1.516,1.094),.094,.103,flank],
    [h(0,1.464,1.151),.101,.097,muzzle],[h(0,1.426,1.176),.101,.09,muzzle],
    [h(0,1.39,1.18),.086,.059,'#4d3734'],[h(0,1.378,1.161),.065,.034,muzzle]],13,X);
  for(const s of [-1,1]){
    const ear=h(s*.07,1.843,.808),f=.012*motion*sin(p+.92*s);
    sweep([[ear,.045,.052,flank],[add(ear,[.015*s,.071,.002]),.037,.046,coat],
      [add(ear,[.031*s,.14,.029+f]),.022,.027,sooty],[add(ear,[.036*s,.173,.041+f]),.005,.008,mane]],7,X,Y);
    g.tri(add(ear,[-.023,.048,.046]),add(ear,[.024,.048,.046]),add(ear,[.029*s,.139,.058+f]),'#633c32');
    ov(s*.125,1.722+nod,.968,.036,.039,.047,flank,7,4);
    g.material=3;
    ov(s*.151,1.727+nod,.981,.015,.018,.027,'#231d1b',8,4);
    ov(s*.164,1.732+nod,.991,.0028,.004,.004,'#d2c6a4',5,3);
    g.material=0;
    ov(s*.071,1.469+nod*.22,1.211,.024,.024,.028,'#2d211f',7,4);
    pipe(h(s*.084,1.403,1.164),h(s*.057,1.394,1.22),.005,.004,mane,6);
    // Browband, cheekpieces, nose strap and headstall.
    path([h(s*.115,1.846,.795),h(s*.15,1.74,.862),h(s*.155,1.658,.92),
      h(s*.124,1.565,1.036),h(s*.108,1.489,1.104),h(s*.104,1.415,1.159)],.011,harness,6,X);
    path([h(s*.119,1.549,1.049),h(s*.096,1.562,1.118),h(s*.07,1.573,1.16),h(0,1.578,1.183)],.011,harness,6);
    path([h(s*.134,1.792,.901),h(s*.098,1.805,.961),h(0,1.813,1.002)],.012,dye,6);
    g.material=5;
    for(const [x,y,z] of [[.152,1.75,.864],[.129,1.568,1.039],[.108,1.415,1.159]])
      ov(...h(s*x,y,z),.01,.016,.016,brass,6,3);
    const bit=[];
    for(let i=0;i<=9;i++)bit.push([s*.112,1.415+.025*cos(tau*i/9),1.159+.025*sin(tau*i/9)]);
    path(bit,.0046,brass,5);
    g.material=0;
  }
  // Pale blaze follows the nasal bridge rather than floating in front.
  const patch=[[1.848,.943,.022],[1.792,1.02,.026],[1.75,1.04,.018],[1.684,1.087,.014],
    [1.633,1.112,.014],[1.58,1.154,.01]];
  for(let j=1;j<patch.length;j++){
    const [ya,za,wa]=patch[j-1],[yb,zb,wb]=patch[j];
    g.quad(h(-wa,ya,za),h(wa,ya,za),h(wb,yb,zb),h(-wb,yb,zb),white);
  }
  // Leather girth, withers pad, breeching, traces and chest collar.
  for(const s of [-1,1]){
    // A shaped felt lining under the harness distributes pressure over
    // the withers. Narrow stitched borders stay visible from both sides.
    const blanket=[[0,1.472],[.096,1.456],[.18,1.416],[.255,1.355],
      [.304,1.284],[.334,1.206],[.341,1.127]];
    const row=(i,z,w=0)=>{
      const [x,y]=blanket[i];
      const fall=Math.min(1,Math.max(0,(.197-z)/.324));
      return [i?s*(x+.008-.018*fall+w):0,y+bob-.066*fall*(1-i/8)+.009,z+.008*cos(i*1.4)];
    };
    const panels=[[-.131,harness],[-.116,thread],[-.098,dye],[.129,thread],[.145,dye],[.264,thread],[.278,harness],[.293,harness]];
    for(let i=0;i<blanket.length-1;i++)for(let k=1;k<panels.length;k++){
      const [a,c]=panels[k-1],b=panels[k][0];
      g.quad(row(i,a),row(i+1,a),row(i+1,b),row(i,b),c);
    }
    for(let j=0;j<4;j++){
      const z=-.074+j*.057,p=row(5,z,.007);
      g.quad(add(p,[0,.023,0]),add(p,[0,0,.019]),add(p,[0,-.023,0]),add(p,[0,0,-.019]),thread);
      g.quad(add(p,[s*.001,.01,0]),add(p,[s*.001,0,.009]),
        add(p,[s*.001,-.01,0]),add(p,[s*.001,0,-.009]),dye);
    }
    const girth=[[s*.035,1.477,.206],[s*.202,1.397,.216],[s*.313,1.274,.219],
      [s*.342,1.151,.208],[s*.321,.993,.209],[s*.23,.866,.214],[s*.042,.789,.203]];
    path(girth.map(v=>add(v,[0,bob,0])),.023,harness,7,Z);
    path(girth.slice(0,4).map(v=>add(v,[0,bob,-.028])),.012,thread,6,Z);
    const tug=[[s*.351,1.269+bob,-.024],[s*.364,1.186+bob,.167],[s*.36,1.079+bob,.356],
      [s*.314,1.057+bob,.502],[s*.194,1.06+bob,.601],[0,1.074+bob,.683]];
    path(tug,.028,harness,7,Y);
    path(tug.map(v=>add(v,[0,.031,0])),.009,thread,5,Y);
    const trace=[[s*.354,1.287+bob,-.02],[s*.326,1.228+bob,-.307],
      [s*.303,1.12+bob,-.543],[s*.205,1.072+bob,-.691],[0,1.065+bob,-.764]];
    path(trace,.017,harness,6,Y);
    path([[s*.356,1.282+bob,-.02],[s*.361,1.144,.025],[s*.407,1.049,-.05]],.012,thread,6);
    g.material=5;
    for(const q of [tug[0],tug[2],trace[1]])ov(...q,.031,.031,.031,brass,6,3);
    for(const y of [1.155,1.228])ov(s*.361,y+bob,.216,.008,.012,.012,brass,5,3);
    g.material=0;
  }
  // The mane follows the curved poll. Individual locks break up the edge.
  g.material=2;
  const maneLine=[[0,1.437+bob,.192],[0,1.496+bob,.294],[0,1.629+nod*.44,.355],
    [0,1.762+nod*.65,.473],[0,1.839+nod*.83,.602],[0,1.871+nod,.738],[0,1.866+nod,.846]];
  sweep(maneLine.map((v,i)=>[v,i===6?.032:.057,.055,i%2?mane:'#332420']),8);
  for(let j=0;j<6;j++)for(let k=0;k<3;k++){
    const a=at(maneLine[j],maneLine[j+1],k/3),b=at(maneLine[j],maneLine[j+1],(k+1.1)/3);
    const c=add(a,[-.172-.031*sin(j*4+k),-.105-.022*cos(j+k),-.061+.016*motion*sin(p+k)]);
    const m=add(a,[-.111,-.036,-.029]);
    g.quad(a,b,add(m,[0,.014,.037]),m,k%2?mane:'#3e2c25');
    g.tri(m,add(m,[0,.014,.037]),c,k%2?'#332520':mane);
  }
  const tailSwing=.089*motion*sin(p)+.036;
  const tail=[[0,1.303+bob,-.659],[.008,1.264+bob,-.788],[.021,1.071,-.891],
    [tailSwing*.52,.803,-.905],[tailSwing,.57,-.886],[tailSwing*1.28,.399,-.942]];
  sweep(tail.map((v,j)=>[v,[.062,.066,.062,.058,.077,.021][j],[.054,.062,.051,.04,.053,.016][j],mane]),8);
  for(let k=0;k<9;k++){
    const t=k*tau/9,base=add(tail[3],[.051*cos(t),0,.039*sin(t)]);
    g.tri(base,add(tail[4],[.062*cos(t+.4),0,.043*sin(t+.4)]),
      add(tail[5],[.085*cos(t),-.08-.069*sin(k*3),.061*sin(t)]),k%2?'#382a25':mane);
  }
  g.material=previous;
}

// Seated driver. Origin at the centre of the cushion; world position relative
// to axle is (0,1.16,.64). All four assemblies share local +Z as forward.
function buildDriver(g,era,seed=1){
  const {X,Y,Z,wood,dark,metal,brass,linen,dye,sweep,pipe,path,ov,add,sub,at,cos,sin,tau}=carriageTools(g,era);
  const initial=g.material||0;
  const pick=(colors,shift)=>colors[((seed>>>shift)+shift)%colors.length];
  const skin=pick(['#c78c62','#b97b55','#cc936b','#c28b5e'],2);
  const warm=pick(['#a5674e','#b57454','#b68061'],7);
  const hair=pick(['#282420','#332c28','#4b4239'],4);
  const robe=pick([dye,'#557473','#976646','#536677'],6);
  const band=pick(['#51362e','#693b34','#404238'],8),silk='#c49861';
  const trouser=pick(['#524b48','#494948','#49464a','#5f584a'],10),shoe='#302b27';
  const cap=pick(['#554442','#684332','#314148'],3);
  g.material=0;
  // The driver perches toward the front rim. Knees sit apart and both
  // soles meet the low footboard, rather than intersecting the bench.
  for(const s of [-1,1]){
    const hip=[s*.103,.095,.043],knee=[s*.206,.01,.381];
    sweep([[hip,.108,.104,trouser],[at(hip,knee,.24),.113,.11,trouser],
      [at(hip,knee,.7),.098,.092,trouser],[knee,.086,.087,trouser],
      [add(knee,[0,-.023,.064]),.074,.074,trouser]],9,X,Z);
    const x=s*.209;
    sweep([[[x,-.543,.437],.051,.058,band],[[x,-.456,.437],.054,.061,'#86806a'],
      [[x,-.418,.431],.056,.063,'#aea184'],[[x,-.352,.418],.059,.069,'#958362'],
      [[x,-.32,.406],.064,.073,trouser],[[x,-.296,.396],.078,.089,trouser],
      [[x,-.199,.39],.069,.081,trouser],[[x,-.114,.396],.083,.086,trouser],
      [[x,-.053,.408],.082,.088,trouser],[[x,.003,.403],.083,.08,trouser]],9,X,Y);
    for(let k=0;k<2;k++){
      const y=-.442+.047*k,z=.436-.012*k;
      const wrap=[[0,.056,.063],[.012,.057,.064]];
      sweep(wrap.map(([h,w,d])=>[[x,y+h,z],w+k*.004,d+k*.007,linen]),9,X,[s*.185,.982,.028],false);
    }
    sweep([[[x,-.616,.496],.056,.12,shoe],[[x,-.598,.496],.06,.129,'#8b755c'],
      [[x,-.584,.496],.059,.127,shoe],[[x,-.549,.48],.056,.11,shoe],
      [[x,-.519,.436],.051,.062,shoe]],10,X,Y);
  }
  // Loose robe over the thighs, two overlapping lapels and leather belt.
  sweep([[[0,.019,.046],.183,.146,band],[[0,.04,.093],.211,.205,robe],
    [[0,.092,.116],.245,.217,robe],[[0,.153,.076],.214,.171,robe],
    [[0,.196,.022],.175,.13,band],[[0,.217,.017],.177,.124,robe],
    [[0,.281,.029],.181,.127,robe],[[0,.369,.045],.192,.128,robe],
    [[0,.453,.051],.212,.128,robe],[[0,.498,.055],.207,.122,robe],
    [[0,.527,.062],.158,.098,robe],[[0,.544,.069],.073,.066,linen]],15,X,Y,true,
    (a,b,t,j)=>[a*(1+.018*sin(t*7+.45*j)),b*(1+.028*cos(t*5-.19*j))]);
  const lapels=[
   [[-.056,.544,.131],[-.04,.505,.169],[.009,.437,.184],[.062,.36,.17],[.12,.28,.132],[.137,.227,.102]],
   [[.056,.544,.131],[.052,.505,.169],[.012,.446,.181],[-.001,.43,.18]]
  ];
  for(const line of lapels){
    for(let j=1;j<line.length;j++){
      const a=line[j-1],b=line[j],edge=p=>add(p,[-.023,0,.002]);
      g.quad(a,b,edge(b),edge(a),linen);
      g.quad(edge(a),edge(b),edge(edge(b)),edge(edge(a)),band);
    }
  }
  g.material=5;
  ov(.018,.207,.153,.037,.022,.009,brass,8,4);
  g.material=1;
  sweep([[[0,.5,.066],.069,.064,skin],[[0,.563,.077],.054,.051,skin],
    [[0,.612,.085],.058,.061,skin]],10,X,Y);
  for(const s of [-1,1]){
    g.material=0;
    const shoulder=[s*.19,.466,.06],elbow=[s*.259,.255,.163];
    const hand=[s*.177,.329,.388],wrist=[s*.191,.312,.336];
    sweep([[add(shoulder,[-s*.042,.028,0]),.059,.061,robe],[shoulder,.086,.094,robe],
      [at(shoulder,elbow,.29),.097,.1,robe],[at(shoulder,elbow,.63),.086,.084,robe],
      [at(shoulder,elbow,.85),.082,.08,robe],[elbow,.088,.086,robe],
      [at(elbow,wrist,.24),.079,.084,robe],[at(elbow,wrist,.5),.084,.082,robe],
      [at(elbow,wrist,.69),.074,.081,band],[at(elbow,wrist,.79),.075,.078,silk],
      [at(elbow,wrist,.824),.074,.074,band],[at(elbow,wrist,.91),.061,.062,linen],
      [wrist,.049,.048,linen]],10,X,null,true,
      (x,y,a,j)=>[x*(1+.036*sin(5*a+.4*j)),y*(1+.048*cos(6*a+.21*j))]);
    const roll=at(elbow,wrist,.55);
    sweep([[at(elbow,wrist,.454),.084,.081,robe],[roll,.089,.087,robe],
      [at(elbow,wrist,.591),.078,.078,robe]],10,X,null,false);
    g.material=1;
    const pal=[s*.179,.331,.383];
    sweep([[at(wrist,elbow,.055),.031,.033,skin],[wrist,.031,.033,skin],
      [pal,.037,.048,skin],[add(pal,[0,0,.021]),.029,.044,skin]],8);
    for(let j=0;j<4;j++){
      const p=add(hand,[s*.017,.022-j*.015,.011]);
      path([p,add(p,[-s*.011,0,.021]),add(p,[-s*.036,.002,.014])],.009,j===2?warm:skin,5);
    }
    pipe(add(hand,[-s*.024,.028,-.012]),add(hand,[-s*.029,.002,.031]),.014,.009,warm,7);
    g.material=0;
    path([hand,add(hand,[-s*.025,-.063,-.014]),[s*.153,.219,.33],[s*.147,.167,.298]],.0057,dark,5);
  }
  // Face sections with temples, cheek bones and chin. The dark hairline
  // overlaps the bound kerchief. The face remains visible under the brim.
  g.material=1;
  const head=[[-.012,.016,.025,.131],[0,.035,.048,.115],[.021,.055,.067,.098],[.042,.065,.078,.089],
    [.068,.073,.091,.082],[.087,.079,.092,.079],[.107,.078,.095,.08],[.143,.082,.103,.076],
    [.169,.084,.102,.074],[.196,.078,.094,.072],[.221,.059,.071,.07],[.24,.021,.035,.07]];
  const chin=.565,age=(seed>>>11)%3;
  sweep(head.map(([y,w,d,z],j)=>[[0,chin+y,z],w,d,j===0?warm:skin]),16,X,Y);
  for(const s of [-1,1]){
    g.material=1;
    ov(s*.079,.662,.084,.014,.026,.016,skin,6,4);
    g.material=3;
    ov(s*.034,.675,.168,.015,.0046,.0043,'#d2bf9e',8,3);
    ov(s*.034,.675,.171,.0055,.0051,.0032,'#241f1c',6,4);
    g.material=2;
    pipe([s*.014,.697,.178],[s*.046,.696,.165],.0037,.0048,hair,5);
    pipe([s*.046,.696,.165],[s*.06,.689,.151],.0049,.0016,hair,5);
    pipe([s*.076,.663,.111],[s*.068,.718,.14],.008,.014,hair,5);
    if(age)pipe([s*.003,.62,.172],[s*.033,.611,.162],.0058,.002,hair,6);
    g.material=1;
    pipe([s*.014,.679,.174],[s*.048,.679,.162],.0024,.0023,warm,6);
    pipe([s*.014,.67,.174],[s*.048,.67,.162],.0017,.0018,skin,6);
  }
  g.material=1;
  sweep([[[0,.633,.166],.016,.009,warm],[[0,.643,.178],.016,.013,skin],
    [[0,.657,.174],.009,.01,skin],[[0,.684,.17],.008,.008,skin]],8,X,Y);
  g.material=4;
  ov(0,.61,.168,.024,.0054,.0042,'#9f5143',10,3);
  if(age){
    g.material=2;
    sweep([[[0,.516,.152],.007,.008,hair],[[0,.548,.148],.023,.017,hair],
      [[0,.578,.145],.036,.024,hair],[[0,.599,.146],.029,.016,hair]],8,X,Y);
  }
  g.material=0;
  sweep([[[0,.715,.071],.092,.114,band],[[0,.728,.072],.097,.126,cap],
    [[0,.744,.07],.103,.131,cap],[[0,.771,.067],.097,.12,cap],
    [[0,.798,.052],.083,.101,cap],[[0,.817,.04],.059,.067,cap],
    [[0,.827,.035],.018,.021,band]],13,X,Y);
  sweep([[[0,.742,.07],.104,.132,band],[[0,.746,.07],.104,.132,cap]],13,X,Y,false);
  for(const s of [-1,1]){
    const top=[s*.042,.752,-.04];
    g.quad(add(top,[.017,0,0]),add(top,[-.017,0,0]),[s*.076,.584,-.081],[s*.093,.598,-.076],cap);
  }
  g.material=initial;
}
