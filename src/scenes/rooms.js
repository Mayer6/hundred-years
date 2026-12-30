// Optional close-range meshes for the eight-by-six metre courtyard houses.
// These boxes are local to the building. Keep them available independently of LOD.
function interiorWalls(type) {
  const footprints=type==='house'?[
    [-2.83,-1.53,.824,1.126,1.02], // sleeping platform
    [2.7,-1.62,.795,.48,1.15],     // low writing table
    [2.95,.44,.36,.36,.5],
    [-1.79,-1.53,.17,1.04,1.81],  // folding screen
    [-3.405,1.41,.312,1.10,2.08],
    [2.62,2.11,.837,.399,.86],
    [1.43,-2.398,.304,.31,1.04]
  ]:type==='shop'?[
    [0,-1.93,3,.509,1.34],         // street shop's existing rear counter
    [-2.53,.29,.842,1.20,2.05],   // weaving frame
    [-2.53,1.95,.483,.279,.517],
    [3.37,.38,.318,1.574,2.124],
    [2.086,1.62,.381,.39,.792],
    [2.359,-.658,.31,.315,.618]
  ]:[];
  return footprints.map(([x,z,w,d,h])=>({x,z,w,d,h}));
}
function roomArt(g,era,seed){
  const tau=2*Math.PI, sin=Math.sin, cos=Math.cos;
  let key=32779;
  for(const c of String(seed))key=Math.imul(key^c.charCodeAt(0),16777619);
  const random=()=>((key=Math.imul(1664525,key)+1013904223>>>0)/4294967296), pick=a=>a[Math.floor(random()*a.length)];
  const tone=(col,v)=>'#'+[16,8,0].map(k=>Math.max(0,Math.min(255,(parseInt(col.slice(1),16)>>k&255)+v)).toString(16).padStart(2,'0')).join('');
  const older=['shang','qin','han'].includes(era), plain=era==='shang';
  const [lacquer,blue,glaze,gold,linen]=({
    shang:['#82442f','#5d5851','#955e40','#b9925b','#d3ab6b'],
    qin:['#9d3c2e','#34444c','#827758','#c89d50','#d7b374'],
    han:['#a9482b','#374c56','#727947','#c79044','#dfbd79'],
    song:['#9b4d3e','#486d7b','#85a99b','#d2aa6c','#f1e1be'],
    ming:['#b63027','#314d73','#7198aa','#d8ab53','#f2d6a8'],
    myth:['#bd3654','#395685','#46a69a','#e2af48','#fce0b4']
  })[era]||['#aa422b','#38636c','#628d80','#dbad5d','#ecc98d'];
  const wood=pick(['#935836','#a36b3e','#965c37','#885839']), dark='#573927', ink='#343634',
    dye=pick([blue,lacquer,older?'#977443':'#5a8064']),clay=pick(['#bc7048','#a75c37','#ad6338','#a56445']);
  const box=(...p)=>g.box(...p), beam=(...p)=>g.beam(...p), tri=(...p)=>g.tri(...p);
  const q=(a,b,c,d,col)=>{tri(a,b,c,col);tri(a,c,d,col)};
  function floor(x,y,z,w,d,col){
    const a=w*.5,b=d*.5;
    q([x-a,y,z-b],[x-a,y,z+b],[x+a,y,z+b],[x+a,y,z-b],col);
  }
  function panel(x,y,z,w,h,col){
    const a=w*.5,b=h*.5;
    q([x-a,y-b,z],[x+a,y-b,z],[x+a,y+b,z],[x-a,y+b,z],col);
  }
  // Revolved profile with foot, changing glazes, rim, and a shaded recessed opening.
  function lathe(x,y,z,r,h,profile,n=10) {
    let prev;
    for(const [v,w,c] of profile){
      const row=[];
      for(let j=0;j<n;j++)row.push([x+sin(tau*j/n)*r*w,y+v*h,z+cos(tau*j/n)*r*w]);
      if(prev)for(let j=0;j<n;j++){
        const k=(j+1)%n;
        q(prev[j],prev[k],row[k],row[j],c);
      }
      prev=row;
    }
    for(let j=1;j<n-1;j++)tri(prev[0],prev[j],prev[j+1],profile[profile.length-1][2]);
  }
  function vessel(x,y,z,r,h,c,kind='jar',n=10){
    const rim=tone(c,21), shade=tone(c,-24);
    const profile=kind==='cup'?
      [[0,.47],[.18,.53,shade],[.84,.98,c],[1,1,rim],[.98,.85,gold],[.47,.62,shade],[.46,.59,ink]]:
      kind==='bowl'?[[0,.35],[.26,.5,shade],[.85,.98,c],[1,1,rim],[.99,.89,gold],[.27,.39,shade]]:
      [[0,.53],[.11,.716,shade],[.52,1,c],[.724,.94,c],[.81,.74,rim],[.91,.42,c],[.985,.49,rim],[1,.35,rim],[.82,.33,ink]];
    lathe(x,y,z,r,h,profile,n);
  }
  function leaves(x,y,z,h,col,flowers=false){
    for(let i=0;i<7;i++){
      const t=i*2.399,w=(.27+.21*random())*h,b=(.55+.41*random())*h;
      const p=(a,e,f)=>[x+cos(t)*w*a+sin(t)*e*h,y+b*f,z+sin(t)*w*a-cos(t)*e*h];
      const mid=p(.55,0,.88),tip=p(1,0,.76+random()*.42),low=p(.21,0,.45);
      if(flowers)beam([x,y,z],tip,.014,'#657339');
      else tri([x,y,z],low,p(.22,.019,.46),'#52633c');
      for(const side of [-1,1]){
        const q=p(.64,.096*side,.71),c=tone(col,side===1?9:-11);
        tri(low,mid,q,c);tri(q,mid,tip,c);
      }
      if(flowers)for(let k=0;k<5;k++){
        const a=t+k*1.2566;
        tri(tip,[tip[0]+.066*sin(a),tip[1]+.026,tip[2]+.066*cos(a)],[tip[0]+.059*sin(a+1.24),tip[1]+.063,tip[2]+.059*cos(a+1.24)],k%2?'#eca277':'#f7cc83');
      }
    }
  }
  function lamp(x,y,z){
    lathe(x,y,z,.149,.27,[[0,.87],[.1,.91,dark],[.24,.21,gold],[.64,.18,'#896632'],[.945,1,gold],[1,.935,'#865939']],9);
    box(x,y+.281,z,.018,.066,.019,ink);
    for(let j=0;j<5;j++){
      const p=a=>[x+sin(a)*.032,y+.295,z+cos(a)*.032];
      tri(p(j*tau/5),p((j+1)*tau/5),[x+.02,y+.416,z],j%2?'#ffaf38':'#ffdc6e');
    }
  }
  function basket(x,y,z,r,h,n=10){
    lathe(x,y,z,r,h,[[0,.75],[.14,.877,wood],[.257,.91,gold],[.75,.99,'#bd8949'],[.815,1,wood],[.93,.977,gold],[1,1.022,wood],[.998,.898,'#deaf64'],[.507,.833,'#885931']],n);
    for(let i=0;i<n;i++){
      const p=(t,u,v)=>[x+r*sin(t)*u,y+h*v,z+r*cos(t)*u],t=tau*(i+.5)/n;
      q(p(t,.79,.027),p(t+.065,.79,.027),p(t+.065,.995,.95),p(t,.995,.95),'#dbb077');
    }
  }
  return {box,beam,tri,q,panel,floor,lathe,vessel,leaves,lamp,basket,tau,sin,cos,random,pick,tone,
    older,plain,lacquer,blue,glaze,gold,linen,wood,dark,ink,dye,clay};
}
function buildInterior(g,type,era,seed){
  if(type!=='house'&&type!=='shop')return [];
  const {box,beam,tri,q,panel,floor,lathe,vessel,leaves,lamp,basket,tau,sin,cos,random,pick,tone,
    older,plain,lacquer,blue,glaze,gold,linen,wood,dark,ink,dye,clay}=roomArt(g,era,seed);
  const house=type==='house',signs=[-1,1],pi=tau/2;
  // A shadow gap between planks, a raised threshold and timber corner posts.
  floor(0,.043,0,7.69,5.7,dark);
  for(let i=0;i<19;i++){
    const z=-2.7+i*.3;
    const c=older?'#b38f64':'#ac7952';
    floor(0,.045,z,7.702,.295,tone(c,Math.floor(random()*12)-6));
    const joint=(random()-.5)*6;
    floor(joint,.046,z,.012,.295,'#735337');
    for(let j=0;j<5;j++){
      const x=random()*6.6-3.3;
      floor(x,.047,z+random()*.232-.114,.08+random()*.39,.0075,tone(c,-15));
    }
  }
  box(0,.061,2.866,2.199,.083,.206,wood);
  for(let i=-3;i<=3;i++)box(i*1.07,3.078,0,.113,.177,5.751,dark);
  for(const v of signs){
    box(0,2.994,v*1.632,7.625,.166,.171,wood);
    box(3.714*v,1.596,-2.714,.181,3.139,.181,wood);
    box(3.712*v,1.596,2.714,.177,3.125,.177,wood);
    box(3.754*v,.332,0,.117,.185,5.616,dark);
    box(3.754*v,2.674,0,.117,.133,5.616,wood);
    box(3.754*v,2.596,0,.12,.019,5.616,gold);
    for(const u of signs)beam([3.713*v,2.353,u*2.706],[3.713*v,2.984,u*2.06],.129,timberColor());
    const x=v*2.535;
    // Interior lattice with amber silk backing. No paint projected through a wall.
    box(x,1.817,2.797,1.899,1.414,.068,dark);
    panel(x,1.817,2.752,1.759,1.24,'#ffc779');
    for(let m=-3;m<=3;m++)box(x+m*.217,1.817,2.731,.041,1.254,.043,wood);
    for(let m=-1;m<=1;m++)box(x,1.817+m*.31,2.73,1.757,.05,.049,wood);
    box(x,1.089,2.753,2.013,.102,.16,wood);
    box(v*1.207,1.158,1.814,.169,.068,.091,gold);
  }
  function timberColor(){return tone(wood,-19)}
  box(0,.296,-2.766,7.61,.167,.136,wood);
  box(0,2.72,-2.772,7.61,.135,.113,wood);
  // Interleaved rows avoid coplanar patterns on the rush mat.
  function mat(x,z,w,d,hem){
    floor(x,.053,z,w,d,hem);
    floor(x,.056,z,w-.139,d-.139,'#caa36c');
    const rows=Math.floor((d-.19)/.04);
    for(let j=0;j<rows;j++){
      const off=z-.5*d+.099+j*.04;
      floor(x,.057,off,w-.176,.016,j%2?'#d3ac72':'#b88b52');
      for(let k=-2;k<=2;k++)floor(x+k*w*.175+(j%2?.018:0),.058,off,.043,.02,'#b28c52');
    }
    for(const i of signs){
      floor(x+i*(w*.5-.035),.059,z,.012,d-.018,gold);
      floor(x,.059,z+i*(d*.5-.035),w-.098,.012,gold);
      for(let j=0;j<12;j++)floor(x+(j-5.5)*(w-.04)/12,.055,z+i*(d*.5+.037),.052,.086,'#b78948');
    }
  }
  mat(0,house?-.358:.371,house?2.52:2.307,house?3.405:2.766,dye);
  // Side-wall shelving oriented inwards, with woven containers, glazed wares and cloth.
  function shelf(side,z,w){
    const x=side*(house?3.405:3.37),front=x-side*.288;
    for(const a of signs)for(const b of signs){
      box(x+.241*a,1.067,z+b*(w*.5-.07),.07,2.105,.09,dark);
    }
    for(const h of [.224,.827,1.43,2.046]){
      box(x,h,z,.612,.068,w,wood);
      box(front,h-.025,z,.071,.11,w,dark);
      box(front-side*.038,h,z,.018,.022,w,gold);
    }
    for(const a of signs)beam([x+.236*side,.25,z+a*(w*.5-.104)],[x+.236*side,2.007,z-a*(w*.5-.104)],.051,wood);
    let num=house?3:4;
    for(let i=0;i<num;i++){
      const b=z+(i-(num-1)*.5)*(w-.34)/num;
      const c=pick([blue,dark,glaze,clay,wood,dye]);
      if(i%2===0){
        vessel(x,.26,b,.203,.432,clay,'jar',8);
        vessel(x,1.464,b,.16,.347+i*.055,c,'jar',9);
      }else{
        box(x,.463,b,.435,.4,.487,wood);
        box(x,.633,b,.467,.091,.519,tone(wood,14));
        box(x-side*.222,.494,b,.033,.115,.111,gold);
        for(let j=0;j<3;j++)vessel(x,1.469+j*.091,b,.174,.135,glaze,'bowl',7);
      }
      for(let j=0;j<3;j++){
        const cy=.94+j*.155,dy=pick([linen,glaze,dye,blue,clay]);
        box(x,cy,b,.445,.151,.496,dy,0,.04*(random()-.5));
        for(const a of signs)box(x,cy,b+a*.147,.471,.152,.034,j%2?gold:linen);
      }
    }
  }
  shelf(house?-1:1,house?1.41:.38,house?2.186:3.135);
  if(house){
    // Padded coverlet over the existing bed. Folds continue down the exposed edge.
    const quilt=(i,j)=>{
      const a=i/12,b=j/8;
      const t=Math.max(0,(j-6)/2);
      return [-3.596+1.533*a,.609+.108*sin(pi*a)**.45+.019*sin(23*a+1.2*b)-.385*t,-2.012+1.562*Math.min(1,j/6)+.03*t];
    };
    for(let i=0;i<12;i++)for(let j=0;j<8;j++){
      const c=j===0||j===7?gold:i%6===0||i%6===5?tone(dye,17):dye;
      q(quilt(i,j),quilt(i,j+1),quilt(i+1,j+1),quilt(i+1,j),c);
    }
    for(const i of [0,12])for(let j=0;j<6;j++){
      const a=quilt(i,j),b=quilt(i,j+1);
      q(a,[a[0],.557,a[2]],[b[0],.557,b[2]],b,dye);
    }
    for(const u of signs){
      box(-2.83+u*.472,.675,-2.243,.061,.154,.397,linen);
      box(-2.83+u*.764,.85,-2.564,.081,.657,.088,dark);
    }
    for(let j=0;j<3;j++) box(-2.83,.808+j*.14,-2.581,1.532,.078,.063,wood);
    // Hinged silk panels, with hills, reeds and a small solar disc painted from triangles.
    for(let j=0;j<3;j++){
      const a=j%2?-.237:.237, z=-2.199+j*.663;
      const pt=(u,v,d=.029)=>[-1.79+sin(a)*u+cos(a)*d,v,z+cos(a)*u-sin(a)*d];
      const stroke=(u,v,w,h,c,d)=>q(pt(u-w/2,v-h/2,d),pt(u+w/2,v-h/2,d),pt(u+w/2,v+h/2,d),pt(u-w/2,v+h/2,d),c);
      box(-1.79,.977,z,.056,1.606,.66,linen,0,a);
      for(const k of signs)beam(pt(k*.323,.05,0),pt(k*.323,1.811,0),.059,dark);
      for(const y of [.24,.407,1.712])beam(pt(-.33,y,0),pt(.33,y,0),.063,wood);
      for(const d of [-.035,.035]){
        for(const u of [-.261,.261])stroke(u,1.071,.013,1.196,gold,d);
        for(let k=0;k<6;k++) {
          const x=-.258+k*.086,y=older?.881:1.17+.212*sin(k*.77+j*2.19),c=older?lacquer:'#819184';
          tri(pt(x,.504,d*1.05),pt(x+.038,y,d*1.05),pt(x+.087,.504,d*1.05),c);
          tri(pt(x,.504,d*1.07),pt(x,.642+.09*cos(k*2),d*1.07),pt(.26,.504,d*1.07),blue);
        }
        if(j===1)for(let i=0;i<12;i++){
          const p=t=>pt(.117+.079*sin(t),1.428+.079*cos(t),d*1.13);
          tri(pt(.117,1.428,d*1.13),p(tau*i/12),p(tau*(i+1)/12),lacquer);
        }
      }
    }
    // Paper/bamboo slips, inkstone and warm oil light on the existing low table.
    lamp(2.227,.653,-1.77);
    floor(2.535,.654,-1.417,.461,.32,linen);
    for(let j=0;j<7;j++){
      if(older)floor(2.359+j*.058,.655,-1.417,.007,.32,dark);
      for(let k=0;k<5;k++)if(random()>.19)floor(2.359+j*.058,.656,-1.533+k*.043,.019,.027,ink);
    }
    box(3.202,.671,-1.324,.184,.041,.104,ink);
    beam([2.862,.676,-1.321],[3.166,.688,-1.411],.018,wood);
    leaves(2.93,1.063,-1.66,.624,'#66844a',!older);
    vessel(1.43,.052,-2.398,.304,.836,clay);
    leaves(1.43,.859,-2.398,1.035,'#688353');
    const x=2.62,z=2.11;
    box(x,.377,z,1.601,.616,.738,dark);
    box(x,.726,z,1.666,.126,.791,wood);
    for(const i of signs){
      box(x+i*.528,.401,z,.073,.683,.752,lacquer);
      box(x+i*.528,.725,z,.077,.137,.803,gold);
    }
    box(x,.61,z-.371,.112,.181,.046,gold);
    for(let i=0;i<2;i++)box(x-.192,.853+i*.095,z,.759,.092,.462,i?blue:linen,0,-.083);
  }else{
    // Cross-braced loom. The warp runs from the beam to the shuttle and down to the roller.
    const x=-2.53;
    for(const v of signs){
      const a=x+v*.722;
      for(const z of [-.798,1.351])box(a,1.026,z,.113,2.029,.114,wood);
      for(const h of [.236,1.014,1.934])box(a,h,.278,.107,.115,2.36,dark);
      beam([a,.16,-.766],[a,.984,.42],.086,wood);
      beam([a,.204,1.328],[a,1.02,.47],.073,wood);
      box(x+v*.285,.189,.836,.174,.082,1.159,wood,.17);
      beam([x+v*.286,.281,.296],[x+v*.279,1.299,.084],.028,linen);
    }
    for(const [y,z] of [[1.94,-.8],[1.94,1.35],[1.374,-.723],[.881,1.336],[1.924,.14],[1.894,.483]]){
      box(x,y,z,1.657,.107,.106,wood);
    }
    for(const v of signs){
      const a=x+v*.606;
      beam([a,1.944,.16],[a,1.216,.16],.043,wood);
      beam([a,1.928,.45],[a,1.318,.454],.037,wood);
      box(x,1.109+v*.126,.173,1.248,.064,.078,dark);
    }
    for(let i=0;i<36;i++){
      const a=x+(i-17.5)*.0295, c=i%8<2?gold:i%2?linen:dye, h=1.17+(i%2?.079:-.072);
      const run=(y,z,t,b)=>q([a-.009,y,z],[a+.009,y,z],[a+.009,t,b],[a-.009,t,b],c);
      run(1.39,-.719,h,.173);run(h,.173,.952,1.207);
      q([a-.007,.972,.18],[a+.007,.972,.18],[a+.007,1.249,.18],[a-.007,1.249,.18],linen);
    }
    box(x,.969,1.176,1.12,.037,.304,dye,.177);
    box(x,.887,1.37,1.086,.179,.162,dye,.19);
    for(const i of [-1,1])box(x+i*.406,.882,1.37,.068,.188,.175,gold,.19);
    box(x,.397,1.95,.89,.083,.505,tone(wood,16));
    for(const u of signs)for(const v of signs)box(x+u*.345,.209,1.95+v*.158,.089,.342,.092,dark,0,0,-.08*u);
    // Hand-dyed lengths and the pole they hang from.
    box(0,2.524,-2.571,6.314,.083,.085,dark);
    for(const i of signs)box(i*3.011,2.499,-2.675,.086,.209,.273,wood);
    for(let j=0;j<7;j++){
      const x=(j-3)*.832, c=pick([blue,linen,lacquer,glaze,gold]),h=1.189+random()*.247;
      const p=(i,y)=>[x+(i-4)*.091,y,-2.527+.047*sin(i*1.927)+.034*(2.49-y)];
      for(let i=0;i<8;i++)for(const [a,b,col] of [[h,h+.081,gold],[h+.081,2.263,c],[2.263,2.307,linen],[2.307,2.54,c]]){
        q(p(i,a),p(i+1,a),p(i+1,b),p(i,b),col);
      }
      for(const u of signs)box(x+u*.274,2.541,-2.571,.052,.105,.148,c);
    }
    lamp(-2.627,1.026,-1.818);
    vessel(2.623,1.023,-1.936,.166,.322,glaze,'jar',8);
    vessel(.021,1.025,-1.82,.078,.116,clay,'cup',8);
    for(const x of [-2.03,-1.01,0,1.01,2.03])box(x,.493,-1.459,.066,.835,.079,wood);
    for(const [x,z] of [[2.086,1.62],[2.359,-.658]]){
      basket(x,.05,z,.316,.429,9);
      for(let j=0;j<7;j++){
        const a=tau*j/7;
        box(x+.201*sin(a),.452+random()*.087,z+.201*cos(a),.118,.32,.129,pick([linen,dye,lacquer,glaze]),.248*cos(a),a,-.269*sin(a));
      }
    }
  }
  return interiorWalls(type);
}
function buildStreetDetail(g,type,era,seed){
  if(type!=='house'&&type!=='shop')return;
  const {box,beam,tri,q,panel,floor,lathe,vessel,leaves,lamp,basket,tau,sin,cos,random,pick,tone,
    older,plain,lacquer,blue,glaze,gold,linen,wood,dark,ink,dye,clay}=roomArt(g,era,seed);
  // Keep every low prop inside the narrow strip by the plastered facade.
  if(type==='house'){
    if(random()<.53){
      vessel(-3.234,.022,3.242,.249,.49,clay,'jar',10);
      leaves(-3.234,.45,3.242,.885,'#667a39',!older);
      vessel(-2.69,.022,3.197,.165,.33,glaze,'bowl',9);
      leaves(-2.69,.233,3.197,.394,'#668642');
    }else{
      for(let i=0;i<3;i++)for(let j=0;j<3-i;j++)
        box(-2.796,.094+.133*i,3.138+.152*j+.076*i,.88+random()*.39,.137,.146,i%2?wood:dark,.19*i,0,0);
      for(const i of signsForProps())beam([-2.88+i*.266,.025,3.097],[-2.88+i*.266,.18,3.589],.039,'#d5aa55');
    }
    box(-2.565,2.715,3.403,2.152,.058,.063,dark);
    for(const x of [-3.577,-1.548])beam([x,2.715,3.414],[x,2.917,3.006],.057,wood);
    for(let i=0;i<3;i++){
      const x=-3.28+.59*i, c=pick([dye,linen,blue,clay]), h=.759+.25*random();
      const p=(j,v)=>[x+.074*(j-3)+v*.064,2.727-v*h,3.435+.043*sin(j*1.773)+.143*v*v];
      for(let j=0;j<6;j++)for(const [a,b,t] of [[0,.46,c],[.46,.87,c],[.87,.928,gold],[.928,1,c]])q(p(j,a),p(j+1,a),p(j+1,b),p(j,b),t);
    }
  }else{
    const x=-2.576;
    box(x,.074,3.279,1.56,.092,.43,wood);
    for(let j=0;j<5;j++){
      const a=x+(j-2)*.281,c=pick([linen,dye,clay,blue]),h=.51+random()*.41;
      box(a,.118+.5*h,3.296,.244,h,.313,c,0,(random()-.5)*.192);
      for(const v of signsForProps())box(a,.119+h*(.5+.315*v),3.296,.257,.043,.338,gold);
    }
    box(x,.325,3.495,1.598,.114,.063,dark);
    for(let v of signsForProps())box(x+v*.77,.23,3.479,.087,.451,.079,wood);
    for(let i=0;i<8;i++){
      const a=1.709+i*.258;
      beam([a,2.541,4.492],[a,2.261,4.502],.021,linen);
      box(a,2.14,4.518,.1,.251,.103,i%2?lacquer:gold,0,.43);
      box(a,1.974,4.512,.057,.08,.061,linen);
    }
  }
  function signsForProps(){return [-1,1]}
}
