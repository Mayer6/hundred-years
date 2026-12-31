'use strict';
// Original low-poly figures. Local forward +Z, up +Y. Seed controls the person,
// phase only controls their pose. No game state or global PRNG is touched.
function figureTools(g, seed, scale, width = 1) {
  let hash = 2166136261;
  for (const c of String(seed)) hash = Math.imul(hash ^ c.charCodeAt(0), 16777619);
  const rand = () => {
    hash = (Math.imul(1664525, hash) + 1013904223) >>> 0;
    return hash / 4294967296;
  };
  const pick = a => a[Math.floor(rand() * a.length)];
  const pos = p => [p[0] * scale * width, p[1] * scale, p[2] * scale];
  const tri = (a,b,c,col) => g.tri(pos(a),pos(b),pos(c),col);
  const quad = (a,b,c,d,col) => { tri(a,b,c,col); tri(a,c,d,col); };
  const beam = (a,b,r,col) => g.beam(pos(a),pos(b),r*scale,col);
  const box = (x,y,z,w,h,d,col,rx=0,ry=0,rz=0) =>
    g.box(...pos([x,y,z]),w*scale*width,h*scale,d*scale,col,rx,ry,rz);
  // Each horizontal cross section is [y, radius X, radius Z, center X,
  // center Z, optional color of band above it]. Slightly faceted silhouettes.
  function loft(rows, col, n=8, cap=true, alongZ=false) {
    let prev;
    rows.forEach(([y,w,d,x=0,z=0], j) => {
      const ring = [];
      for (let i=0;i<n;i++) {
        const a=(i+.5)*Math.PI*2/n;
        const px=x+w*Math.sin(a), pz=z+d*Math.cos(a);
        ring.push(alongZ ? [px,pz,y] : [px,y,pz]);
      }
      const paint=j>0 && rows[j-1][5] || col;
      if (prev) for (let i=0;i<n;i++) {
        const next=(i+1)%n;
        if(alongZ) quad(prev[next],prev[i],ring[i],ring[next],paint);
        else quad(prev[i],prev[next],ring[next],ring[i],paint);
      }
      if (cap && (j===0 || j===rows.length-1)) {
        const reverse=(j===0)!==alongZ;
        for (let i=1;i<n-1;i++)
          tri(ring[0],ring[reverse?i+1:i],ring[reverse?i:i+1],col);
      }
      prev=ring;
    });
  }
  const oval = (x,y,z,w,h,d,c,n=7) => loft([
    [y-h,w*.43,d*.43,x,z],[y-h*.1,w,d,x,z],[y+h*.58,w*.86,d*.86,x,z],
    [y+h,w*.39,d*.39,x,z]],c,n);
  return {rand,pick,tri,quad,box,beam,loft,oval};
}

function buildPerson(g,job,era,seed,phase,rig=false,style='natural',age) {
  // The distant mesh uses the same bind matrices as the closer figures.
  // Baking a new mesh for every gait frame changes clothes when LOD switches
  // and multiplies buffer allocations as the street gets busier.
  const restore=[g.bone,g.material];
  const tag=(bone,type=0)=>{if(rig){g.bone=bone;g.material=type}};
  const child=job==='child', guard=job==='guard', monk=job==='monk',
    farmer=job==='farmer', weaver=job==='weaver', merchant=job==='merchant',
    healer=job==='healer', sailor=job==='sailor', scholar=job==='scholar';
  const base=figureTools(g,seed,1);
  const tall=child ? .748+base.rand()*.039 : (.995+base.rand()*.047);
  const breadth=guard?1.07:weaver? .91:child? .96:.93+base.rand()*.12;
  const {pick,rand,tri,quad,box,beam,loft,oval}=figureTools(g,job+'-'+seed,tall,breadth);
  let skin=pick(farmer||sailor?['#ba7c50','#c88a5b','#c29066']:['#d29a72','#dfad83','#c88d68','#ebbe97','#d5a078']);
  let hair=monk?skin:pick(['#211f20','#302a29','#242325','#342b25']);
  // Keep all dye draws in the same order when the viewer changes style.
  const identity=rig||style==='anime'?portraitTraits(job,seed,era,age,style):null;
  if(style==='anime')({skin,hair}=identity);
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
  const step=phase==null?0:Math.sin(phase), bounce=phase==null?0:.021*Math.cos(phase*2);
  const lean=step*.018, y=1.42+bounce;
  const short=farmer||sailor||guard||child;
  // Folded trousers, linen puttees and upturned cloth shoes.
  for (const side of [-1,1]) {
    tag(side<0?7:8);
    const x=side*.102, swing=side*step;
    const lift=phase==null?0:Math.max(0,side*Math.cos(phase))*.074;
    const z=swing*.235;
    loft([[.075+lift,.053,.061,x,z,'#87765f'],[.215+lift,.06,.072,x,z*.72,trouser],
      [.387+lift,.081,.09,x,z*.46+.045],[.475+lift,.087,.092,x,z*.4+.038],
      [.82+bounce,.095,.101,x*.84,0]],trouser,6,false);
    tag(side<0?11:12);
    loft([[lift,.064,.129,x,z+.031,'#49372a'],[lift+.025,.068,.134,x,z+.034],
      [lift+.073,.059,.114,x,z+.031],[lift+.107,.051,.063,x,z]],dark,6);
  }
  tag(13);
  const hem=(short? .605:weaver||monk? .185:.296)+bounce;
  const flare=short? .246:.275+Math.abs(step)*.02;
  const depth=short? .154:.192+Math.abs(step)*.073;
  loft([[hem,flare,depth,0,.01,band],[hem+.028,flare-.003,depth-.001,0,.01,skirt],
    [.785+bounce,.217,.146],[.921+bounce,.183,.125,0,0,leather],
    [.986+bounce,.182,.123,0,0,cloth],[1.213+bounce,.231,.137,lean,0],
    [1.307+bounce,.216,.116,lean,0],[1.352+bounce,.112,.09,lean,0]],cloth,10);
  // Fold at the opening of the robe. Border and collar follow the chest profile.
  quad([-.065,hem+.03,depth-.001],[-.041,hem+.03,depth+.002],[.136,.906+bounce,.091],[.119,.906+bounce,.1],band);
  tag(1,1);
  loft([[y-.107,.084,.081,lean,0],[y+.059,.073,.074,lean,0]],skin,7,false);
  tag(1);
  const collar=(x,h,z)=>[x+lean,h+bounce,z];
  quad(collar(-.1,1.353,.061),collar(-.135,1.328,.084),collar(.065,1.129,.135),collar(.088,1.158,.13),linen);
  quad(collar(.107,1.352,.059),collar(.14,1.323,.082),collar(-.115,1.028,.11),collar(-.144,1.053,.094),linen);
  quad(collar(.141,1.321,.085),collar(.17,1.29,.079),collar(-.088,1.006,.119),collar(-.118,1.027,.111),band);
  box(.011,.955+bounce,.125,.075,.046,.015,merchant||guard?gold:band);
  // Taper upper arm and flare toward the wrist. Forearms swing in opposition
  // to the feet, except the hand gripping a spear or a field implement.
  for(const s of [-1,1]){
    tag(s<0?3:4);
    const holding=(guard||farmer)&&s===1;
    const az=holding? .182:-s*step*.204+.038, ax=s*(holding? .359:.303)+lean;
    const ay=.789+bounce+Math.abs(az)*.219+(holding? .168:0);
    loft([[ay,.063,.064,ax,az],[ay+.05,.069,.067,ax,az,linen],
      [ay+.078,.088,.089,ax,az,band],[ay+.103,.096,.096,ax,az,cloth],
      [1.073+bounce,.094,.107,s*.288+lean,az*.34],
      [1.255+bounce,.088,.101,s*.217+lean,-.003],
      [1.312+bounce,.05,.075,s*.182+lean,0]],skin,6);
    tag(s<0?5:6,1);
    box(ax,ay-.017,az,.083,.105,.104,skin,.15);
    tag(14);
    if(holding){
      const wood='#755032';
      beam([ax,.025,az-.039],[ax,1.584+bounce,az+.067],.036,wood);
      if(guard){
        loft([[1.501+bounce,.042,.04,ax,az+.065,'#af3525'],
          [1.577+bounce,.026,.027,ax,az+.069,'#acb4aa'],
          [1.746+bounce,.002,.002,ax,az+.08]],'#899893',5);
      }else box(ax,1.56+bounce,az+.126,.167,.033,.16,'#4d504b',-.52);
    }else if(s===-1 && (scholar||weaver)) {
      const end=scholar? .155:.19;
      beam([ax,ay,az-end],[ax,ay,az+end],.079,scholar?linen:band);
      beam([ax,ay,az-end-.012],[ax,ay,az-end+.016],.087,leather);
      beam([ax,ay,az+end-.016],[ax,ay,az+end+.012],.087,leather);
    }
  }
  // Face. Planar forehead, cheekbones, small chin, inset eyes and brows.
  tag(2,1);
  const faceWidth=(child? .126:.113)*(rand()*.1+.965);
  const loc=(x,h,z)=>[x+lean,h+y,z];
  const head=(rows,c,n=9,cap=true)=>loft(rows.map(([h,w,d,x=0,z=0,paint])=>[h+y,w,d,x+lean,z,paint]),c,n,cap);
  head([[0,.054,.074,0,.038],[.058,faceWidth*.88,.106,0,.016],
    [.126,faceWidth,.111,0,.013],[.194,faceWidth*.99,.11,0,.01],
    [.244,.081,.087,0,0],[.26,.045,.052,0,0]],skin,10);
  for (const s of [-1,1]){
    box(lean+s*faceWidth*.956,y+.094,.001,.029,.059,.038,skin);
    const iris=s*.044;
    box(lean+iris,y+.111,.121,.034,.009,.009,dark,0,s*.16);
    box(lean+iris,y+.139,.12,.046,.009,.009,dark,0,s*.22,s*(guard? .15:-.052));
  }
  tri(loc(0,.135,.125),loc(-.016,.076,.123),loc(0,.076,.145),skin);
  tri(loc(0,.135,.125),loc(0,.076,.145),loc(.016,.076,.123),'#ae7454');
  tri(loc(-.016,.076,.123),loc(.016,.076,.123),loc(0,.076,.145),'#996649');
  box(lean,y+.044,.117,.048,.008,.008,weaver?'#b84a40':'#99584a');
  tag(2,2);
  if (identity?identity.beard&&(style!=='anime'||identity.age>37||guard):!child && !monk && !weaver && !healer && (merchant||rand()>.59)){
    tri(loc(-.038,.031,.115),loc(.038,.031,.115),loc(.008,-.049,.116),hair);
    for (const s of [-1,1]) tri(loc(0,.066,.125),loc(s*.046,.043,.12),loc(s*.012,.054,.125),hair);
  }
  if (!monk) {
    head([[.032,.095,.081,0,-.033],[.103,faceWidth*1.048,.109,0,-.02],
      [.181,faceWidth*1.067,.125,0,.002],[.226,.104,.116],[.263,.066,.072]],hair,8);
    tag(2);
    if (guard) {
      head([[.166,.158,.158],[.186,.154,.156,0,0,'#465458'],
        [.256,.118,.133],[.294,.056,.065]],'#ac8144');
      head([[.279,.041,.038],[.332,.026,.032,0,-.049]],'#a72c23',6);
      for (const s of [-1,1]) box(lean+s*.128,y+.097,-.04,.035,.156,.13,'#4b5253');
    } else if(farmer){
      head([[.159,.308,.306],[.176,.301,.3,0,0,'#cca767'],[.309,.069,.07]],'#a57c41',12);
    } else if(merchant||scholar){
      head([[.156,.137,.137,0,0,band],[.179,.139,.139],
        [.245,.126,.127,0,-.006],[scholar? .324:.28,.094,.09,0,-.046]],dark);
      for(const s of [-1,1]) beam(loc(s*.086,.202,-.088),loc(s*(era==='song'? .276:.167),.158,-.184),.027,dark);
    } else if(sailor||healer){
      head([[.15,.133,.133,0,0],[.209,.133,.14,0,0],[.269,.083,.09,0,-.024]],healer?linen:accent);
      for(const s of [-1,1]) tri(loc(0,.194,-.14),loc(s*.084,.206,-.125),loc(s*.104,.01,-.19),healer?linen:accent);
    } else {
      for (const s of child?[-1,1]:[0]){
        oval(lean+s*.102,y+.27,-.035,.072,.061,.071,hair,6);
        box(lean+s*.1,y+.236,-.045,.117,.022,.139,band);
      }
      if (weaver) {
        beam(loc(-.126,.251,-.042),loc(.134,.294,-.049),.012,gold);
        oval(lean+.122,y+.292,-.034,.035,.031,.031,'#bc5142',5);
        for(const s of [-1,1]) box(lean+s*.112,y+.045,.03,.012,.041,.015,gold);
      }
    }
  }
  tag(1);
  if(guard){
    // Separate lacquered lamellae on a padded vest.
    for(let j=0;j<3;j++){
      const h=1+bounce+j*.089,w=.208+.01*j;
      loft([[h,w,.149,lean,0,'#a97a43'],[h+.014,w,.149,lean,0,'#41494b'],
        [h+.088,w-.01,.142,lean,0]],'#424e50',8,false);
    }
    for(const s of [-1,1]) box(lean+s*.24,1.267+bounce,0,.151,.071,.248,'#806342',0,0,-s*.269);
  } else if(monk || healer || merchant){
    const c=monk?'#ad7a34':leather;
    quad(collar(.148,1.334,.092),collar(.197,1.281,.094),collar(-.187,.911,.128),collar(-.215,.956,.123),c);
    if (monk) {
      for(let i=-3;i<=3;i++){
        const t=i*.394;
        box(lean+.141*Math.sin(t),1.318+bounce-.22*Math.cos(t),.15,.035,.035,.034,'#603d28');
      }
    } else {
      box(-.191,.858+bounce,.096,.161,.175,.13,healer?'#80533b':'#995636');
      box(-.191,.899+bounce,.163,.17,.075,.018,healer?'#ae7947':'#bf843d');
      box(-.19,.868+bounce,.177,.026,.032,.012,gold);
    }
  }else {
    for(const s of [-1,1])quad([.051,.94+bounce,.126],[.003,.944+bounce,.127],
      [s*.059,.646+bounce,.182],[s*.055+.035,.649+bounce,.179],band);
  }
  if(rig)[g.bone,g.material]=restore;
}

function buildAnimal(g,kind,seed,phase) {
  const {pick,tri,quad,box,beam,loft,oval} = figureTools(g,kind+'-'+seed,1);
  const step=phase==null?0:Math.sin(phase), moving=phase!==null;
  const black='#2b2626',bone='#e4d0a1',gold='#cb8b36',red='#a94232';
  if(kind==='hen'){
    const feathers=pick(['#b0753b','#b8ada1','#d7bf8b','#663c2a']);
    oval(0,.192,0,.098,.095,.152,feathers);
    loft([[.213,.067,.08,0,.068],[.299,.048,.046,0,.119],[.36,.033,.034,0,.137]],'#b97939');
    oval(0,.344,.14,.046,.044,.051,feathers,6);
    for(let i=0;i<3;i++) oval(0,.378+.008*i,.116+i*.022,.009,.024,.018,red,5);
    oval(0,.304,.174,.012,.023,.016,red,5);
    tri([-.026,.34,.175],[.026,.34,.175],[0,.323,.222],gold);
    tri([-.026,.34,.175],[0,.323,.222],[0,.31,.173],gold);
    tri([.026,.34,.175],[0,.323,.222],[0,.31,.173],gold);
    for(const s of [-1,1]){
      box(s*.039,.354,.162,.009,.011,.01,black);
      oval(s*.079,.195,-.002,.026,.057,.101,'#865133',6);
      const foot=[s*.036,.006,.036*step*s];
      beam([s*.034,.132,0],foot,.013,gold);
      for(const a of [-1,1])beam(foot,[s*.036+.021*a,.004,foot[2]+.049],.008,gold);
    }
    for(let i=-2;i<=2;i++) {
      const x=i*.017;
      tri([x-.026,.16,-.078],[x+.026,.246,-.079],[x,.361-.03*Math.abs(i),-.215],i%2?black:'#465c54');
    }
    return;
  }
  const horse=kind==='horse';
  const coat=pick(horse?['#8f5034','#663d30','#bd895d','#ad9c84']:['#ba814a','#9b6737','#dfc393','#766054']);
  const mane=pick(['#352926','#43312a','#4c3b34']);
  // Animal torso runs along Z. Set each section's vertical center in slot 5.
  const trunk=horse?[[-.884,.145,.209,0,1.123],[-.69,.305,.357,0,1.112],
    [-.42,.318,.348,0,1.088],[-.08,.286,.356,0,1.049],
    [.25,.307,.382,0,1.046],[.523,.272,.375,0,1.07],[.689,.159,.231,0,1.082]]:
    [[-.357,.055,.077,0,.379],[-.27,.115,.134,0,.37],[-.118,.111,.116,0,.379],
     [.11,.123,.145,0,.363],[.226,.117,.155,0,.36],[.319,.065,.089,0,.39]];
  loft(trunk,coat,9,true,true);
  for(const s of [-1,1]) for(const front of [-1,1]){
    const shift=s*front*step, lift=moving?Math.max(0,s*front*Math.cos(phase)):0;
    const x=s*(horse? .168:.066), z=horse?(front===1? .452:-.607):(front===1? .19:-.248);
    const end=z+shift*(horse? .241:.096), foot=lift*(horse? .128:.055);
    const joint=z+(front===1? .025:horse?-.091:-.026)+shift*(horse? .11:.05);
    if(horse){
      loft([[foot,.083,.112,x,end+.024,black],[foot+.107,.06,.076,x,end,black],
        [foot+.179,.05,.066,x,end-.026],[.445+foot,.054,.072,x,joint],
        [.552+foot,.063,.074,x,joint],[.737+foot,.091,.117,x,z+.05],
        [1.026,.148,.219,x,z]],coat,6);
    }else{
      loft([[foot,.035,.056,x,end+.016,bone],[foot+.045,.023,.036,x,end],
        [.14+foot,.025,.029,x,joint],[.224+foot,.033,.051,x,z+.036],
        [.376,.059,.09,x,z]],coat,6);
    }
  }
  if(horse){
    loft([[.986,.225,.227,0,.446],[1.29,.204,.265,0,.567],
      [1.538,.145,.178,0,.698],[1.717,.121,.128,0,.815]],coat,8);
    loft([[1.256,.053,.13,0,.324],[1.495,.064,.148,0,.498],
      [1.71,.046,.174,0,.675],[1.761,.023,.108,0,.801]],mane,6);
    loft([[.682,.093,.128,0,1.652],[.826,.151,.19,0,1.624],
      [.963,.139,.172,0,1.57],[1.112,.088,.117,0,1.441],
      [1.163,.094,.096,0,1.398,black],[1.252,.071,.06,0,1.392]],coat,8,true,true);
    for(const s of [-1,1]){
      loft([[1.731,.049,.043,s*.082,.804],[1.827,.035,.032,s*.107,.812],
        [1.903,.006,.006,s*.131,.839]],coat,5);
      oval(s*.126,1.623,.96,.022,.027,.026,black,6);
      box(s*.061,1.411,1.237,.022,.024,.024,black);
      beam([s*.111,1.722,.793],[s*.112,1.524,1.114],.025,'#522e21');
      beam([s*.085,1.391,1.154],[s*.204,1.176,.39],.015,'#553623');
      quad([s*.02,1.442,-.329],[s*.02,1.45,.147],[s*.303,1.286,.147],[s*.311,1.293,-.329],red);
      box(s*.306,1.19,-.089,.034,.246,.488,red);
      box(s*.307,1.073,-.089,.04,.042,.49,gold);
      beam([s*.309,1.311,-.04],[s*.33,.953,-.04],.03,'#654531');
      box(s*.331,.944,-.04,.058,.031,.138,'#46413a');
    }
    box(0,1.453,-.086,.411,.076,.409,'#67412c');
    loft([[.303,.083,.061,step*.12,-1.008],[.739,.089,.08,step*.056,-.992],
      [1.108,.074,.076,0,-.92],[1.327,.052,.061,0,-.794]],mane,6);
  } else {
    loft([[.298,.087,.11,0,.219],[.412,.112,.109,0,.265],[.559,.096,.092,0,.312]],coat);
    oval(0,.546,.337,.117,.115,.117,coat,8);
    loft([[.391,.084,.064,0,.509],[.509,.051,.039,0,.497]],bone,6,true,true);
    oval(0,.516,.511,.043,.028,.029,black,6);
    for(const s of [-1,1]){
      const a=[s*.034,.62,.385],b=[s*.11,.571,.326],t=[s*.113,.744,.269];
      tri(a,t,b,coat); tri(b,t,[s*.03,.579,.26],mane); tri(a,[s*.03,.579,.26],t,coat);
      oval(s*.063,.561,.423,.016,.017,.017,black,5);
    }
    const tail=[[0,.404,-.28],[.064*step,.501,-.429],[.09*step,.604,-.396],[.08*step,.615,-.294],[.06*step,.565,-.28]];
    for(let i=1;i<tail.length;i++)beam(tail[i-1],tail[i],.071-i*.007,i===4?bone:coat);
    loft([[.416,.125,.124,0,.261],[.446,.122,.116,0,.278]],red,8,false);
  }
}
