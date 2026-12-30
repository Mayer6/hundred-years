// Origin valley ferry. The two timber fingers sit between the bridge and the moored boats.
function harborDeck(x,z) {
  const d=Math.abs(z);
  return x>=34.91&&x<=37.19&&d>=4&&d<=14.32 ||
         x>37.19&&x<=42.71&&d>=4&&d<=6.35;
}
function harborWalls(){
  const walls=[];
  function add(x,z,w,d,h){walls.push({x,z,w,d,h})}
  for(const side of [-1,1]){
    for (const z of [4.27,6.17])add(42.51,z*side,.136,.136,1.14);
    for (const z of [7.53,10.58,14.14])add(36.94,z*side,.118,.118,1.09);
    add(34.94,12.6*side,.109,1.614,2.54);
    add(35.55,9.41*side,.406,.618,.89);
    add(36.085,13.41*side,.32,.317,.86);
  }
  add(38.61,-4.25,.149,.148,3.69);
  add(40.71,4.284,.139,.138,3.16);
  add(41.91,-5.792,.43,.401,.97);
  add(39.47,5.87,.697,.391,1.29);
  add(47.688,-7.816,1.28,3.186,6.49);
  add(44.819,9.176,1.186,3.324,6.79);
  return walls;
}
function buildHarbor(g,era,seed){
  let state=2166136261;
  for(const c of String(seed))state=Math.imul(state^c.charCodeAt(0),16777619);
  const rnd=()=>((state=Math.imul(1664525,state)+1013904223>>>0)/4294967296);
  const {sin,cos,PI}=Math, tau=2*PI, pair=[-1,1];
  const dry='#ac784b',dark='#593b2a',oak='#795037',old=['shang','qin','han'].includes(era),
    gold='#d6a555',reed='#aba353', twine='#c09155',tan='#d6b274',red=era==='myth'?'#e44b58':'#b34b30',
    indigo=old?'#414844':'#355f69',salt='#f3d9a0', iron='#4c4238';
  const box=(...a)=>g.box(...a),beam=(...a)=>g.beam(...a),tri=(...a)=>g.tri(...a),
    q=(a,b,c,d,col)=>{tri(a,b,c,col);tri(a,c,d,col)};
  // Flat double-sided lines for thin fibres. Thicker poles use solid geometry.
  const cord=(a,b,c,d,col)=>q(a,b,[b[0]+c,b[1]+d,b[2]],[a[0]+c,a[1]+d,a[2]],col);
  function hoop(x,y,z,r,h,col,n=10){
    const p=(i,b)=>[x+r*sin(i*tau/n),y+h*b,z+r*cos(i*tau/n)];
    for(let i=0;i<n;i++)q(p(i,0),p(i+1,0),p(i+1,1),p(i,1),col);
  }
  function piling(x,z,h){
    box(x,h*.5-.33,z,.203,h+.66,.204,oak);
    box(x,h+.014,z,.229,.056,.231,dry);
    hoop(x,h-.226,z,.146,.112,twine);
    hoop(x,h-.182,z,.147,.021,dark);
  }
  function lamp(x,z,h,dir){
    box(x,h*.5,z,.135,h,.134,dark);
    box(x+dir*.274,h-.16,z,.991,.094,.092,oak);
    beam([x,h-.757,z],[x+dir*.503,h-.136,z],.064,dry);
    box(x,h,z,.171,.133,.17,gold);
    const lx=x+.61*dir,ly=h-.86;
    box(lx,h-.329,z,.031,.341,.031,iron);
    for(const a of pair)box(lx,ly+a*.315,z,.392,.098,.396,indigo,0,.21);
    for(let j=0;j<8;j++){
      const p=(i,t,r)=>[lx+sin(i*tau/8)*r,ly+t,z+cos(i*tau/8)*r];
      for(const [y1,y2,r1,r2,col] of [[-.289,-.212,.165,.237,red],[-.212,.214,.237,.237,j%2?'#ffc05a':'#ff9140'],[.214,.28,.237,.165,red]]){
        q(p(j,y1,r1),p(j+1,y1,r1),p(j+1,y2,r2),p(j,y2,r2),col);
      }
      q(p(j,-.212,.24),p(j+.088,-.212,.24),p(j+.088,.214,.24),p(j,.214,.24),red);
    }
    box(lx,ly-.493,z,.052,.303,.053,red);
    box(lx,ly-.386,z,.073,.046,.075,gold);
  }
  function crate(x,y,z,w,h,d){
    box(x,y+h*.5,z,w,h,d,dry);
    for(const a of pair){
      box(x+a*w*.34,y+h*.5,z,.052,h+.022,d+.019,oak);
      box(x,y+h*.5,z+a*d*.34,w+.03,h+.028,.048,oak);
    }
    for(let j=0;j<3;j++)box(x,y+.026+j*(h-.044)*.5,z,w+.017,.044,d+.016,dark);
  }
  function creel(x,z,r,h){
    const n=14;
    const p=(i,t,v)=>[x+sin(tau*i/n)*v*r,.074+h*t,z+cos(tau*i/n)*v*r];
    for(let i=0;i<n;i++){
      const shade=i%2?twine:dry;
      q(p(i,0,.73),p(i+1,0,.73),p(i+1,.62,.973),p(i,.62,.973),shade);
      q(p(i,.62,.973),p(i+1,.62,.973),p(i+1,.96,.493),p(i,.96,.493),shade);
      q(p(i,.959,.49),p(i+1,.959,.49),p(i+1,.711,.41),p(i,.711,.41),dark);
      tri(p(i,.71,.41),p(i+1,.71,.41),[x,.074+.68*h,z],'#4c3627');
    }
    for(const [t,w] of [[.12,.79],[.58,.989],[.946,.528]])hoop(x,.074+h*t,z,r*w,.043,oak,n);
  }
  function net(z,side){
    // Drying net with suspended floats, weights and a slack diamond weave.
    const x=34.94;
    for(const a of pair)box(x,1.269,z+1.54*a,.092,2.538,.093,dry);
    box(x,2.398,z,.101,.092,3.369,oak);
    const point=(u,v)=>[x+.077+.134*sin(v*PI),2.381-1.757*v-.274*sin(u*PI),z+side*(u-.5)*3.02];
    for(let j=0;j<10;j++)for(let i=0;i<14;i++){
      const u=i/14,v=j/10;
      for(const a of [0,1])cord(point(u+a/14,v),point(u+(1-a)/14,v+.1),.018,.007,(i+j)%2?tan:oak);
    }
    for(let j=0;j<=7;j++){
      box(...point(j/7,0),.131,.138,.099,j%2?red:salt,.25);
      box(...point(j/7,1),.067,.181,.069,iron);
    }
  }
  for(const side of pair){
    for(let i=0;i<28;i++)box(36.05,.004,side*(4.184+i*.368),2.28,.137,.359,[dry,'#9c6d44','#ae7f50','#a87144'][i%4]);
    for(let i=0;i<15;i++)box(37.374+i*.368,.004,side*5.175,.358,.137,2.35,i%2?dry:'#a37147');
    for(const x of [35.14,36.954])box(x,-.079,9.132*side,.163,.196,10.308,dark);
    for(const z of [4.27,6.17]){
      box(39.93,-.072,z*side,5.56,.213,.172,dark);
      piling(42.51,z*side,1.116);
    }
    for(const z of [7.53,10.58,14.14])piling(36.94,z*side,1.066);
    net(12.6*side,side);
    crate(35.55,.072,9.41*side,.742,.708,1.103);
    creel(36.085,13.41*side,.297,.741);
    // Curved mooring line from the inner pile to the hull. Avoid spanning the bridge.
    for(let j=0;j<6;j++){
      const p=t=>[36.94+t*.84,.897-.46*t-.216*sin(t*PI),side*(10.58+.61*t)];
      beam(p(j/6),p((j+1)/6),.037,twine);
    }
  }
  lamp(38.61,-4.25,3.53,-1);
  lamp(40.71,4.284,3.082,1);
  creel(41.91,-5.792,.355,.746);
  crate(39.445,.072,5.877,1.254,.679,.728);
  crate(39.813,.771,5.859,.494,.416,.509);
  // Far bank. A low timber trestle holds a bucket wheel or a cantilever fishing net.
  const X=47.688,Y=2.868,Z=-7.816;
  for(const a of pair){
    const x=X+a*.904;
    for(const b of pair)beam([x,-.394,Z+b*1.72],[x,Y+.24,Z],.196,oak);
    box(x,.831,Z,.157,.163,2.701,dark);
    box(x,Y,Z,.28,.38,.514,dry);
  }
  box(X,Y,Z,2.491,.268,.268,dark);
  if(!old){
    // Later eras mount the rotating wheel as a separately animated mesh.
  }else{
    // Early periods use a suspended square lift net.
    const tip=[45.66,4.174,Z];
    beam([49.432,1.81,Z],tip,.156,dry);
    beam([49.424,.02,Z],[49.424,1.91,Z],.115,dark);
    for(const a of pair)for(const b of pair)beam(tip,[45.66+a*1.92,.68,Z+b*1.92],.058,twine);
    const p=(u,v)=>[45.66+u*1.92,.126+.277*(u*u+v*v),Z+v*1.92];
    for(let i=0;i<=12;i++)for(let j=0;j<5;j++){
      const a=i/6-1,b=j*.4-1;
      cord(p(a,b),p(a,b+.4),.025,.013,tan);
      cord(p(b,a),p(b+.4,a),0,.027,tan);
    }
  }
  // A gently bellied, battened sail on a cargo raft, up the channel.
  const x=44.819,z=9.176;
  for(let i=-4;i<=4;i++)box(x+i*.234,-.062,z,.225,.224,6.513,i%2?dry:'#bc8e53');
  for(const a of pair)box(x,.107,z+a*2.489,2.24,.108,.21,dark);
  box(x,3.238,z,.152,6.621,.159,oak);
  beam([x,5.89,z],[x,.146,z+2.91],.031,twine);
  beam([x,5.89,z],[x,.146,z-2.91],.031,twine);
  const sail=(u,v)=>[x-.107-.594*sin(u*PI)*sin(v*PI),1.24+4.36*v+.41*u,z-2.351+u*4.62+v*(1.268-u*1.171)];
  for(let j=0;j<6;j++)for(let i=0;i<7;i++){
    const a=i/7,b=j/6,c=(i+1)/7,d=(j+1)/6;
    const cloth=j===0||j===5?indigo:i===0||i===6?red:j%2?salt:'#d7b37c';
    q(sail(a,b),sail(c,b),sail(c,d),sail(a,d),cloth);
    beam(sail(a,b),sail(c,b),.052,oak);
    if(j===5)beam(sail(a,1),sail(c,1),.058,oak);
  }
  tri([x,6.531,z],[x,6.024,z],[x-.179,6.165,z+1.176],red);
  // Free growing reeds, cattails and narrow blades. Keep the two approaches clear.
  for(const side of pair)for(let i=0;i<95;i++){
    const b=i%2?36.139+rnd()*.536:48.83-rnd()*.478;
    const d=side*(i%2?14.75+rnd()*15.261:10.959+rnd()*17.405);
    const h=.28+rnd()*.926;
    for(let j=0;j<6;j++){
      const t=tau*j/6,w=.136+rnd()*.26;
      const p=[b+w*sin(t),h*(.45+rnd()*.66),d+w*cos(t)];
      tri([b-.047,-.182,d-.01],p,[b+.042,-.18,d+.027],j%2?'#728644':reed);
    }
    if(i%8===0){
      cord([b,-.168,d],[b+.052,h+.285,d+.068],.023,0,'#71804a');
      box(b+.052,h+.229,d+.068,.057,.237,.053,'#94552e',.08,0,-.068);
    }
  }
  return harborWalls();
}

// Wheel vertices are in axle-local coordinates. Both render passes rotate it.
function buildWheel(g){
 const X=0,Y=0,Z=0,pair=[-1,1],tau=2*Math.PI,{sin,cos}=Math;
 const dry='#ac784b',oak='#795037',twine='#bd9c6a';
 const q=(...v)=>g.quad(...v),beam=(...v)=>g.beam(...v),box=(...v)=>g.box(...v);
    const n=20;
    const p=(i,r,u)=>[X+u,Y+sin(i*tau/n)*r,Z+cos(i*tau/n)*r];
    for(let j=0;j<n;j++){
      const a=j*tau/n;
      for(const side of pair){
        const u=.561*side;
        for(const r of [2.46,2.826]){
          q(p(j,r-.072,u),p(j+1,r-.072,u),p(j+1,r+.072,u),p(j,r+.072,u),r>2.5?oak:dry);
          q(p(j,r+.072,u),p(j+1,r+.072,u),p(j+1,r+.072,u-.073*side),p(j,r+.072,u-.073*side),twine);
        }
        if(j%2===0)beam([X+u,Y,Z],p(j,2.831,u),.127,dry);
      }
      box(...p(j,2.796,0),1.338,.151,.553,j%3?dry:'#925233',-.318-a,0,0);
      box(...p(j+.168,2.97,0),1.17,.194,.136,oak,-a);
    }
    for(const side of pair)box(X+.55*side,Y,Z,.281,.659,.679,oak,.79);
}
