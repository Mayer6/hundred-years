'use strict';
// Field kit for the 1.74 m traveller. Coordinates in metres. The panels and
// embroidery share the same parametric torso as the garment underneath.
function buildTravelerGear(g,detail=1,appearance=null){
 const hi=detail>.72, D=(a,b)=>hi?a:b;
 const {PI,sin,cos,sqrt,pow,abs,sign,exp,hypot,min,max}=Math,tw=2*PI;
 const orig=g.material,originalBone=g.bone,mat=m=>g.material=m;
 const add=(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]], sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],
  mul=(a,k)=>[a[0]*k,a[1]*k,a[2]*k], unit=a=>mul(a,1/(hypot(...a)||1)),
  cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],
  lerp=(a,b,t)=>a+(b-a)*t, mix=(a,b,t)=>add(a,mul(sub(b,a),t)),
  sat=x=>min(1,max(0,x)),smooth=t=>(t=sat(t))*t*(3-2*t),ease=(a,b,x)=>smooth((x-a)/(b-a)),
  bell=x=>exp(-x*x),signed=(x,p)=>sign(x)*pow(abs(x),p),
  seq=(n,f)=>Array.from({length:n+1},(_,i)=>f(i/n,i));
 const X=[1,0,0],Y=[0,1,0],Z=[0,0,1];
 const palette=[
  ['#a2282d','#60202a','#851f26','#4a2427'],['#205f5d','#133338','#184743','#123033'],
  ['#365681','#253551','#253f63','#192b40'],['#845447','#4b3231','#664239','#3b2823'],
  ['#5b3f68','#38273e','#493054','#302039'],['#343337','#19191d','#232327','#1c1c1e']
 ];
 const [red,shadow,berry,trim]=palette[appearance?.coat||0],silk='#ddc7ac',
  hide='#27272b',black='#19191d',welt='#363439',sole='#17171a',cloth='#4c4a40',olive='#565345',
  tape='#444236',tapeEdge='#35342b',steel='#aca69a',gun='#635f56',stud='#898474',thread='#8a8067';
 // Each patch is evaluated once per vertex. Across the periodic edge,
 // derivatives share samples. Open edges keep their own sharp normal.
 function grid(n,m,at,col,rev=false,wrap=false){
  const w=n+1,pts=[],norm=[];
  for(let j=0;j<=m;j++)for(let i=0;i<=n;i++)pts.push(wrap&&i===n?pts[j*w]:at(i/n,j/m,i,j));
  for(let j=0;j<=m;j++)for(let i=0;i<=n;i++){
   const k=j*w+i;
   const u=sub(pts[i<n?k+1:wrap?j*w+1:k],pts[i?k-1:wrap?j*w+n-1:k]),
    v=sub(pts[j<m?k+w:k],pts[j?k-w:k]);
   norm.push(unit(rev?cross(v,u):cross(u,v)))
  }
  function tri(a,b,c){g.smoothTri(pts[a],pts[b],pts[c],col,norm[a],norm[b],norm[c])}
  for(let j=0;j<m;j++)for(let i=0;i<n;i++){
   const a=j*w+i,b=a+1,c=b+w,d=a+w;
   if(rev){tri(a,d,b);tri(b,d,c)}else{tri(a,b,d);tri(b,c,d)}
  }
 }
 // Ellipse rings in the XZ plane. Sections are [y,x,z,rx,rz].
 function shell(rows,n,col,p=1,modifier=null){
  grid(n,rows.length-1,(u,v,i,j)=>{
   const a=u*tw,r=rows[j],x=sin(a),z=cos(a);
   const pt=[r[1]+r[3]*signed(x,p),r[0],r[2]+r[4]*signed(z,p)];
   return modifier?modifier(pt,a,r,j):pt
  },col,false,true)
 }
 function dome(c,rx,ry,rz,col,n=D(10,6),m=D(6,4)){
  grid(n,m,(u,v)=>{
   const a=tw*u,t=(v-.5)*(PI-.022);
   return [c[0]+rx*sin(a)*cos(t),c[1]+ry*sin(t),c[2]+rz*cos(a)*cos(t)]
  },col,false,true)
 }
 function pad(x,y,z,rx,ry,rz,col,n=D(20,10),p=.43){
  const rows=(hi?[[-1,.07],[-.99,.69],[-.92,.91],[-.72,.986],[0,1],[.72,.986],[.92,.91],[.99,.69],[1,.07]]:
   [[-1,.44],[-.88,.95],[-.52,1],[.52,1],[.88,.95],[1,.44]]).map(([v,f])=>[y+ry*v,x,z,rx*f,rz*f]);
  shell(rows,n,col,p);
  for(const j of [0,rows.length-1]){
   const r=rows[j],p0=[x,r[0],z],pos=a=>[x+r[3]*signed(sin(a),p),r[0],z+r[4]*signed(cos(a),p)];
   for(let i=0;i<n;i++){let a=pos(i*tw/n),b=pos((i+1)*tw/n);j?g.tri(p0,a,b,col):g.tri(p0,b,a,col)}
  }
 }
 function tube(path,r,col,n=D(6,4)){
  const m=path.length-1,f=[],b=[];
  for(let j=0;j<=m;j++){
   const t=unit(sub(path[min(j+1,m)],path[max(0,j-1)]));
   // Parallel-transport frame avoids corkscrews in bent piping.
   const q=unit(cross(t,j?b[j-1]:abs(t[1])<.82?Y:Z));
   f.push(q);b.push(unit(cross(q,t)))
  }
  grid(n,m,(u,v,i,j)=>{
   const a=u*tw,k=typeof r==='number'?r:r[j];
   return add(path[j],add(mul(f[j],k*sin(a)),mul(b[j],k*cos(a))))
  },col,false,true)
 }
 function pipe(n,fn,r,col,k){tube(seq(n,fn),r,col,k)}
 function band(path,width,normal,col,edging=true,thick=.0028){
  const n=path.length-1,rows=[];
  for(let j=0;j<=n;j++){
   const p=path[j],t=unit(sub(path[min(n,j+1)],path[max(0,j-1)]));
   const norm=typeof normal==='function'?normal(j/n,j):normal;
   const side=unit(cross(t,norm)),up=unit(cross(side,t)),w=typeof width==='number'?width:width[j];
   rows.push([p,side,up,w])
  }
  const at=(j,h,f)=>{const [p,x,z,w]=rows[j];return add(p,add(mul(x,h*w*.5),mul(z,f*thick)))};
  const shape=hi?[[-1,0],[-.92,.77],[-.68,1],[.68,1],[.92,.77],[1,0]]:[[-1,0],[0,1],[1,0]];
  grid(shape.length-1,n,(u,v,i,j)=>at(j,...shape[i]),col);
  grid(1,n,(u,v,i,j)=>at(j,1-u*2,0),col);
  if(edging&&hi)for(const s of [-1,1])pipe(n,(_,j)=>at(j,.83*s,.93),.0006,tapeEdge,4)
 }
 function clasp(c,U,V,w,h,col=steel,r=.0019,prong=true){
  const dx=w/2,dy=h/2,k=min(.004,dx*.36,dy*.36),pt=(a,b)=>add(c,add(mul(U,a),mul(V,b)));
  const points=[[-dx+k,-dy],[dx-k,-dy],[dx,-dy+k],[dx,dy-k],[dx-k,dy],[-dx+k,dy],[-dx,dy-k],[-dx,-dy+k],[-dx+k,-dy]];
  tube(points.map(z=>pt(...z)),r,col,D(7,4));
  if(prong)tube([pt(0,-dy),pt(0,dy)],r*.84,col,D(6,4))
 }
 function stitches(n,fn,r,col){
  if(hi)for(let j=0;j<n;j++)tube([fn(j/n),fn((j+.52)/n)],r,col,3)
 }
 // Jacket surface parametrised from opening (u=0) to centre back (u=1).
 // The lower band drops slightly at either placket, like a woven bomber hem.
 function edge(y){
  return .682-.137*ease(1.25,1.337,y)-.226*ease(1.337,1.437,y)+.55*ease(1.436,1.472,y)
 }
 function jacket(s,u,y,extra=0){
  const a=lerp(edge(y),PI,u),sn=sin(a),cs=cos(a),p=travelerTorsoPoint(y,a*s);
  const folds=.0014*sin(a*17+y*18)*bell((y-1.322)/.083)+.0011*sin(a*11-y*87)*bell((y-1.292)/.031);
  const d=.008+.004*bell((y-1.325)/.051)+extra+folds;
  return [p[0]+sn*d*s,y,p[2]+cs*(d+.003*bell((y-1.291)/.021))]
 }
 const hem=u=>1.254+.009*ease(0,.14,u)+.005*cos(u*PI*.93);
 function coat(s){
  mat(2);const H=(u,t)=>lerp(hem(u),1.471,t),C=(u,t,d=0)=>jacket(s,u,H(u,t),d);
  grid(D(44,22),D(35,17),(u,t)=>C(u,t),red,s<0);
  grid(D(22,10),D(15,7),(u,v)=>jacket(s,.50+.5*u,1.383+.065*v+.008*sin(u*PI),.0014),berry,s<0);
  const rib=(u,v,d)=>jacket(s,.022+.978*u,hem(.022+.978*u)+v,d);
  for(const [a,b,c] of [[0,.003,trim],[.003,.0095,'#e3d7c8'],[.0095,.012,berry],[.012,.018,'#c4bab2'],[.018,.0215,shadow]]){
   grid(D(40,17),1,(u,v)=>rib(u,lerp(a,b,v),.0026),c,s<0)
  }
  // Front opening has a turned facing, piping, topstitch and metal snaps.
  grid(D(4,2),D(28,13),(u,v)=>C(u*.022,v,.0024+.001*sin(u*PI)),berry,s<0);
  grid(1,D(27,12),(u,v)=>C(0,v,lerp(-.008,.0036,u)),trim,s<0);
  for(const u of [0,.023])pipe(D(29,13),t=>C(u,t,.0033),u?.001:.0016,u?'#68202a':trim);
  stitches(37,t=>C(.017,t,.004),.00045,'#c65f54');
  if(hi)pipe(24,t=>C(.598+.02*t,t,.0025),.0013,'#6b1b23');
  mat(4);
  for(const y of [1.271,1.313,1.374,1.432]){
   const p=jacket(s,.011,y,.0057);
   dome(p,.0043,.0045,.0035,gun);
   if(hi)dome(add(p,[s*.0011,0,.0026]),.0026,.0026,.00135,stud,8,4)
  }
  // Short stand collar with a folded grey inner binding.
  mat(2);
  const collar=(u,t,d=0)=>{
   const a=lerp(.66,PI,u),fr=cos(a),side=sin(a);
   const y=1.446+.010*ease(0,.21,u)+(.033-.003*fr)*t;
   return [s*side*(.053+.028*(1-t)+d),y,-.017+fr*(.052+.016*(1-t)+d)]
  };
  grid(D(22,12),D(5,2),(u,t)=>collar(u,t),berry,s<0);
  grid(D(22,12),2,(u,t)=>mix(jacket(s,u,1.436,.001),collar(u,0),t),red,s<0);
  grid(D(22,12),D(4,2),(u,t)=>collar(u,t,-.003),silk,s>0);
  pipe(D(18,9),u=>collar(u,1,-.001),.0018,'#c7bfb2');
  pipe(D(8,4),u=>collar(0,u),.0016,trim);
  if(appearance?.detail===1)return;
  if(appearance?.detail===2){
   for(const n of [-1,1]){
    pipe(D(34,15),t=>C(.065+.104*t,.5+.31*t+n*.019,.0035),.00196,n===1?silk:steel);
    pipe(D(34,15),t=>C(.07+.12*t,.44+.31*t+n*.006,.0033),.00088,silk)
   }
   return
  }
  // A forked spray of satin-stitched blossom. Each petal follows the cloth
  // rather than lying in a plane across the bust.
  mat(2);
  const sprig=(x,y,d=.0038)=>jacket(s,x,y,d);
  const stem=t=>sprig(.047+.083*t+.01*sin(t*6),1.367+.073*t);
  pipe(D(16,7),stem,.0013,'#bac0a1',D(5,3));
  const branches=[ [.066,1.381,.122,1.393],[.092,1.404,.048,1.421],[.118,1.43,.073,1.442] ];
  for(const [x,y,q,b] of branches)pipe(D(5,2),t=>sprig(lerp(x,q,t),lerp(y,b,t)+.003*sin(t*PI)),.00088,'#d1ac78',D(4,3));
  function leaf(x,y,a,h,w,c){
   const fx=cos(a),fy=sin(a);
   grid(D(2,1),D(4,2),(u,t)=>{
    const len=h*t,side=(u*2-1)*w*(.1+.90*sin(PI*t));
    return sprig(x+(fx*len-fy*side)/.35,y+fy*len+fx*side,.0047+.0011*sin(u*PI)*sin(t*PI))
   },c,s>0)
  }
  for(const [x,y,a] of [[.091,1.397,-.69],[.068,1.379,2.26],[.106,1.417,.49],[.117,1.431,-.45],[.074,1.409,2.87],[.047,1.37,2.1]])
   leaf(x,y,a,.011,.0023,'#c4c7af');
  for(const [x,y,r] of [[.061,1.387,.0095],[.106,1.397,.0075],[.082,1.412,.010],[.127,1.422,.0058],[.069,1.435,.0062],[.041,1.372,.0043]]){
   for(let k=0;k<5;k++)leaf(x,y,k*tw/5+x*25,r,.34*r,k%2?'#f2dbbb':'#e9cdaf');
   dome(sprig(x,y,.0061),.002,.002,.0017,'#d69a54',D(7,4),D(4,3))
  }
  if(hi)for(let k=0;k<21;k++){
   const u=.04+.098*(.5+.5*sin(k*16.34)),y=1.366+.078*(.5+.5*sin(k*32.651));
   dome(sprig(u,y,.005),.0015,.0016,.00125,k%3?'#efd7b6':'#b1b493',6,3)
  }
 }
 // Distinct elbow and cuff folds, alternating around the seam. The body
 // underneath is intentionally never used as a substitute for a cut edge.
 function sleeve(s){
  const rows=[
   [1.090,.209,-.003,.042,.044],[1.094,.209,-.004,.043,.045],
   [1.111,.206,-.011,.043,.045],[1.129,.203,-.018,.042,.046],
   [1.135,.202,-.021,.042,.045],[1.139,.201,-.022,.052,.052],
   [1.145,.201,-.025,.056,.056],[1.151,.200,-.027,.055,.056],
   [1.159,.198,-.029,.048,.049],[1.168,.195,-.031,.048,.050],
   [1.18,.194,-.031,.052,.055],[1.186,.193,-.031,.052,.055],
   [1.194,.193,-.030,.045,.049],[1.206,.192,-.028,.045,.049],
   [1.218,.191,-.026,.051,.053],[1.226,.19,-.025,.051,.053],
   [1.238,.188,-.023,.047,.051],[1.252,.187,-.022,.05,.052],
   [1.269,.185,-.020,.053,.054],[1.293,.182,-.019,.053,.055],
   [1.322,.179,-.018,.053,.055],[1.35,.176,-.017,.053,.056],
   [1.38,.172,-.016,.053,.057],[1.405,.168,-.015,.052,.054],
   [1.421,.165,-.014,.048,.05],[1.435,.163,-.014,.041,.043],
   [1.447,.160,-.013,.028,.030],[1.452,.159,-.013,.014,.016],
   [1.453,.158,-.013,.003,.003]
  ];
  function pt(r,a,offset=0){
   const [y,c,z,rx,rz]=r,fa=cos(a),sa=sin(a);
   const w=bell((y-1.185)/.073),v=ease(1.133,1.148,y)*(1-ease(1.395,1.448,y));
   const sway=sin(2*a+(y-1.14)*35+s*.4),dr=.0030*sin(6*a+14*y)+.0018*sin(9*a-38*y);
   const wrinkle=v*(dr+.0048*w*sway+.0035*bell((y-1.231)/.064)*sin(3*a-y*120)+
    .0022*bell((y-1.320)/.078)*sin(4*a+y*19));
   return [s*(c+(rx+wrinkle+offset)*sa),y+.005*sa+.011*v*w*(.73*fa+.64*sway),z+(rz+wrinkle+offset)*fa]
  }
  mat(3);
  const n=D(36,16);
  const body=hi?rows.slice(4):rows.filter((r,j)=>j>=4&&![9,13,17,21,23,27].includes(j));
  grid(n,body.length-1,(u,v,i,j)=>pt(body[j],u*tw),hide,s<0,true);
  mat(2);
  grid(n,4,(u,v,i,j)=>pt(rows[j],u*tw),black,s<0,true);
  for(const j of [0,4,6])pipe(n,t=>pt(rows[j],t*tw,.0004),j===6?.00105:.0016,j===4?black:welt,D(6,3));
  grid(n,1,(u,v)=>pt(rows[0],u*tw,-v*.007),'#121114',s<0,true);
  mat(3);
  const seam=t=>pt(body[t],1.31+.08*sin(t*.29),hi?.0007:-.00065);
  pipe(body.length-1,(_,j)=>seam(j),.00112,'#1b191b',D(5,3));
  if(hi){
   for(let k=0;k<32;k++)pipe(2,t=>pt([1.094+t*.034,.208-.005*t,-.005-t*.012,.043,.045],k*tw/32,.0001),.00042,'#333136',3);
   for(const side of [-.032,.032])pipe(body.length-1,(_,j)=>pt(body[j],1.31+.08*sin(j*.29)+side,.00135),.00052,welt,3)
  }
  // A dark red armscye separates the leather from the padded body.
  // The bound shoulder edge belongs to the coat, not to the moving arm.
  const arm=g.bone;g.bone=0;mat(2);
  const sc=a=>[s*(.146+.010*cos(a)),1.353+.102*cos(a),-.012+.071*sin(a)];
  const hood=(a,t)=>{
   const p=sc(a),q=cos(a),r=sin(a);
   const inner=[s*(.103+.003*q),1.349+.097*q,-.012+r*(r>0?.122:.081)];
   const b=mix(inner,p,t);
   b[1]+=.007*sin(t*PI)*max(0,q);
   b[2]+=.005*sin(t*PI)*r;
   return b
  };
  grid(D(40,20),D(8,4),(u,t)=>hood(u*tw,t),red,s<0,true);
  pipe(D(38,18),t=>sc(t*tw),.0041,berry,D(7,4));
  if(hi)pipe(38,t=>add(sc(t*tw),[s*.003,0,0]),.0015,trim,5);
  g.bone=arm
 }
 function waist(){
  function belt(t,h,delta=0){
   const a=t*tw;
   return [(.151+delta-h*.19+.002*cos(a))*sin(a),1.066-.013*cos(a)+h,-.008+(.115+delta-h*.14+.001*cos(a))*cos(a)]
  }
  const n=D(64,30);
  mat(2);
  grid(n,3,(u,t)=>belt(u,lerp(-.0155,.0155,t),.0008*sin(t*PI)),olive,false,true);
  for(let j of [-1,1]){
   grid(n,1,(u,t)=>belt(u,.0155*j,-.012*t),tapeEdge,j<0,true);
   pipe(n,t=>belt(t,.015*j,.0005),.0013,tapeEdge,D(5,3));
   stitches(96,t=>belt(t,.0128*j,.00065),.00051,thread)
  }
  for(let k=0;k<8;k++){
   const base=[.063,.161,.316,.423,.577,.684,.839,.937][k];
   const f=(u,t)=>belt(base+(u-.5)*.013,lerp(-.021,.020,t),.0033-.012*pow(2*t-1,4));
   grid(D(3,1),D(8,5),f,hide);
   if(hi)for(let u of [.12,.88])pipe(8,t=>f(u,t),.0007,'#494444',4)
  }
  mat(4);
  pad(0,1.053,.111,.032,.015,.004,gun,D(14,8));
  pad(-.002,1.053,.116,.024,.0135,.0028,'#7f7968',D(12,8));
  for(let s of [-1,1]){
   clasp([s*.031,1.053,.114],X,Y,.012,.027,'#49443c',.0021,false);
   clasp([s*.056,1.054,.104],[.90,0,-s*.435],Y,.010,.032,gun,.0016,false);
   if(hi)for(let k=0;k<3;k++)dome([s*(.013+k*.003),1.053,.119],.0006,.005,.00055,stud,5,3)
  }
 }
 function pack(){
  // Canvas rucksack, rear yoke, carry loop, compression straps and front
  // pouch. All rear-facing dimensions include the back's small lordosis.
  mat(2);
  pad(0,1.275,-.139,.104,.162,.051,cloth,D(32,14),.54);
  pad(0,1.276,-.115,.098,.147,.022,tapeEdge,D(22,10));
  pad(0,1.213,-.182,.083,.090,.022,'#454339',D(22,10));
  pad(0,1.381,-.179,.093,.058,.029,'#5b584a',D(28,14));
  pad(0,1.337,-.196,.089,.031,.016,'#565346',D(22,10));
  pad(0,1.256,-.193,.079,.048,.021,'#464437',D(20,10));
  pad(0,1.245,-.206,.080,.039,.024,'#514f43',D(22,10));
  pad(0,1.267,-.224,.079,.016,.009,'#5d594b',D(22,10));
  const loop=t=>[.038*cos(t*PI),1.426+.030*pow(sin(t*PI),.62),-.139+.004*sin(t*PI)];
  band(seq(D(14,7),loop),.013,[0,0,-1],tapeEdge,true,.0045);
  pipe(D(14,7),loop,.003,'#24231f');
  // Raised seams sit on the rounded flap itself. Keep zipper teeth small
  // relative to the webbing, so they read as a single fine line at distance.
  for(const [cx,cy,cz,w,h] of [[0,1.37,-.208,.084,.054],[0,1.245,-.230,.074,.033]]){
   const flap=t=>[cx+w*signed(sin(t*tw),.53),cy+h*signed(cos(t*tw),.54),cz+.003*cos(tw*t)];
   pipe(D(36,16),flap,.0017,tapeEdge,D(5,3));
   if(hi)stitches(60,t=>add(flap(t),[0,0,-.00135]),.0005,thread)
  }
  for(const s of [-1,1]){
   mat(2);
   pad(s*.101,1.194,-.142,.021,.053,.036,cloth,D(18,8));
   pad(s*.105,1.239,-.142,.022,.017,.037,tape,D(16,8));
   for(const y of [1.235,1.316]){
    const a=[[s*.077,y,-.176],[s*.1,y,-.169],[s*.108,y,-.14],[s*.101,y,-.111],[s*.09,y,-.088]];
    band(a,.014,[s,0,0],tapeEdge,false,.004);
    mat(4);clasp([s*.111,y,-.131],Z,Y,.016,.019,gun,.00155,false);mat(2)
   }
   for(const y of [1.16,1.178,1.196]){
    const loop=t=>[s*(.003+.072*t),y,-.206+.012*pow(t,5)];
    band(seq(D(8,4),loop),.011,[0,0,-1],tape,false,.0018);
    if(hi)for(const a of [.26,.58,.88])pipe(1,t=>add(loop(a),[0,(t-.5)*.010,-.0023]),.0005,'#302e28',4)
   }
   // Shoulder straps climb from the side, roll over the acromion and
   // wrap down the back of the bag. No rigid plates cross the shoulder.
   const path=[[.109,1.175,-.117],[.111,1.177,-.081],[.115,1.194,-.042],
    [.127,1.232,-.004],[.139,1.274,.031],[.145,1.311,.062],[.145,1.35,.072],
    [.145,1.392,.066],[.143,1.424,.049],[.138,1.445,.030],
    [.132,1.455,.011],[.125,1.46,-.011],[.118,1.459,-.032],[.111,1.451,-.052],
    [.101,1.439,-.071],[.088,1.426,-.09],[.068,1.413,-.114]].map(([x,y,z])=>[s*x,y,z]);
   const ns=[[.97,0,.18],[1,0,.17],[1,0,.2],[.99,0,.2],[.87,0,.42],[.78,0,.63],[.64,.05,.81],[.58,.18,.8],[.55,.33,.72],[.42,.68,.49],[.27,.94,.22],[.21,.98,-.01],[.19,.9,-.39],[.17,.78,-.64],[.17,.55,-.83],[.15,.31,-.93],[0,0,-1]].map(([x,y,z])=>[s*x,y,z]);
   const width=path.map((p,i)=>i<5?.017:i<7?.024:.033);
   band(path,width,(_,j)=>ns[j],olive,true,.0057);
   // Loose adjustment tongue emerges below the slider. A second end on
   // the lower anchor stays over the pack rather than passing through skin.
   const tailFront=[[.142,1.282,.039],[.143,1.264,.030],[.143,1.237,.017],[.138,1.208,.008],[.136,1.182,.006]].map(([x,y,z])=>[s*x,y,z]);
   band(tailFront,.0115,[s*.97,0,.32],tape,true,.0023);
   mat(4);
   clasp([s*.139,1.184,.006],[s*.3,0,-.954],Y,.010,.004,gun,.00082,false);
   mat(2);
   if(hi){
    const dist=path.slice(5).map((p,j)=>add(p,mul(ns[j+5],.0055)));
    band(dist,.021,(_,j)=>ns[j+5],cloth,false,.0012);
    for(let j=6;j<=14;j++){
     const t=unit(sub(path[j+1],path[j-1])),b=unit(cross(t,ns[j]));
     for(const k of [-1,1])tube([add(add(path[j],mul(ns[j],.0065)),mul(b,k*.012)),add(add(mix(path[j],path[j+1],.37),mul(ns[j],.0066)),mul(b,k*.012))],.00053,thread,4)
    }
   }
   mat(4);
   for(const j of [4,7]){
    const t=unit(sub(path[j+1],path[j-1])),b=unit(cross(t,ns[j]));
    clasp(add(path[j],mul(ns[j],.0066)),b,t,j===4?.021:.036,j===4?.014:.019,gun,.0023,false)
   }
   dome([s*.071,1.336,-.211],.004,.004,.0026,stud);
   // Side zipper and pull, with one thin indigo thread woven into the tab.
   const zipper=t=>[s*(.0995-.007*ease(.70,1,t)),1.216+.181*t,-.166-.013*sin(PI*t)];
   mat(3);pipe(D(20,8),zipper,.00255,'#282722',D(6,4));
   if(hi)stitches(48,t=>add(zipper(t),[s*.0021,0,0]),.00068,gun);
   mat(4);clasp(add(zipper(.88),[s*.0035,-.008,0]),Z,Y,.007,.016,stud,.00115,false);
   mat(2);band([add(zipper(.88),[s*.004,-.014,0]),add(zipper(.88),[s*.007,-.028,.002]),add(zipper(.88),[s*.008,-.041,0])],.006,[s,0,0],tapeEdge,false,.002);
   mat(2);
   const tail=[[s*.063,1.151,-.151],[s*.063,1.103,-.146],[s*.062,1.077,-.138],[s*.063,1.057,-.144]];
   band(tail,.012,[0,0,-1],tapeEdge,false,.0035)
  }
  const cinch=[[0,1.438,-.161],[0,1.431,-.19],[0,1.413,-.208],[0,1.374,-.209],[0,1.339,-.215],[0,1.302,-.211],[0,1.278,-.233],[0,1.229,-.232],[0,1.204,-.207]];
  band(cinch,.023,[0,0,-1],tape,true,.0033);
  mat(4);for(const [y,z,col] of [[1.312,-.218,steel],[1.281,-.234,gun],[1.366,-.214,gun]])clasp([0,y,z],X,Y,.025,.021,col,.0028,false);
  pad(0,1.303,-.218,.009,.012,.003,gun,D(10,6));
  if(hi){
   // Reinforced lower pocket perimeter, two webbing anchors and brass
   // bar tacks. These are raised by a millimetre above the canvas.
   for(const s of [-1,1]){
    mat(2);
    const low=t=>[s*.069,1.139+.072*t,-.205+.002*cos(t*tw)];
    pipe(10,low,.0017,tapeEdge,5);
    stitches(14,t=>add(low(t),[s*-.003,0,-.0003]),.00062,thread);
    const web=[[s*.048,1.272,-.232],[s*.046,1.255,-.231],[s*.046,1.237,-.232],[s*.046,1.220,-.229]];
    band(web,.011,[0,0,-1],cloth,true,.0024);
    mat(4);clasp([s*.046,1.231,-.234],X,Y,.013,.011,gun,.0012,false);
    for(const x of [-.007,.007])for(const y of [1.35,1.399])dome([s*.045+x,y,-.206],.001,.001,.001,stud,6,3)
   }
  }
  for(const s of [-1,1])dome([s*.0034,1.304,-.221],.00185,.002,.0013,steel,6,4)
 }
 // Local axes at the relaxed hand. The back of the glove faces outwards
 // and a little forwards. The thumb is opposed, not a fifth parallel digit.
 function glove(s){
  const n=D(22,10),palm=(x,y,z)=>[s*(.245+.918*x-.397*z),y,.048+.397*x+.918*z];
  const cuff=(t,y,extra=0)=>{
   const d=.975-y;
   return [s*(.234+.20*d+(.0255+extra)*sin(t*tw)),y+.003*sin(t*tw),.042+d*.32+(.030+extra)*cos(t*tw)]
  };
  mat(3);
  const rows=[[.886,.002,.003,.019,.027],[.894,.003,.002,.022,.036],[.906,.004,.001,.024,.040],
   [.920,.003,.001,.024,.038],[.935,0,.001,.023,.034],[.951,-.004,-.001,.024,.031],
   [.965,-.006,-.003,.025,.029],[.974,-.010,-.003,.025,.029]];
  const palmAt=(a,j,d=0)=>{
   const [y,x,z,rx,rz]=rows[j],q=sin(a),b=cos(a);
   return palm(x+(rx+d)*signed(q,.81),y-.003*b,z+(rz+d)*signed(b,.81))
  };
  grid(n,rows.length-1,(u,v,i,j)=>palmAt(u*tw,j),hide,s<0,true);
  grid(n,1,(u,v)=>mix(palmAt(u*tw,0),palm(.002,.88,.003),v*.98),black,s>0,true);
  for(const [j,a,b] of [[2,.12,2.91],[5,.16,2.7],[6,.26,2.84]])
   pipe(D(12,6),t=>palmAt(lerp(a,b,t),j,.0009),.0012,welt,D(5,3));
  // Raised leather reinforcement and wrist closure.
  grid(D(10,5),4,(u,v,i,j)=>palmAt(.66+u*1.84,j+2,.0021+.00135*sin(u*PI)*sin(PI*v)),black,s<0);
  if(hi)for(const a of [.7,2.45])pipe(4,(_,j)=>palmAt(a,j+2,.0028),.00083,welt,4);
  for(const [i,len] of [.070,.080,.074,.058].entries()){
   const z=.030-i*.0193,dy=.905-.0009*(i-1)**2+(i===3?.003:0),curl=.029+.002*i;
   const k=(i===3?.86:i===0?.96:1),path=t=>palm(.006+.003*sin(PI*t)-curl*pow(t,2.32),
    dy-len*(t+.094*sin(PI*t)),z+.0038*(1.1-i)*t+.002*sin(t*PI));
   mat(1);
   const ext=seq(D(14,6),t=>path(.36+.64*t)),rad=seq(D(14,6),t=>k*(.00915-.00135*t+.00055*bell((t-.48)/.12))*
    (1-.87*ease(.91,1,t)));
   tube(ext,rad,'#e4ad99',D(12,6));
   const tip=path(.956);dome(tip,.00705*k,.0065*k,.00705*k,'#e8b6a3',D(12,6),D(6,3));
   if(hi){
    const tipPt=path(.871);
    // Curled fingertip: the nail faces out and down.
    const q=add(tipPt,[s*.0046,-.0053,.0017]);
    grid(6,4,(u,v)=>{
     const a=(u-.5)*.009*k*(1-.42*pow(v*2-1,4));
     return add(q,[s*((v-.5)*.008-.40*a),.009*(v-.5)+.00115*(1-(u*2-1)**2),a])
    },'#f2c8b7',s>0);
    for(const t of [.62,.75]){
     const a=path(t);
     pipe(5,v=>add(a,[s*(.0076-.0018*(2*v-1)**2),-.0034-.0009*sin(v*PI),.012*(v-.5)+.0027]),.00029,'#cb907e',3)
    }
   }
   mat(3);
   const finger=seq(D(7,4),t=>path(.505*t)),size=seq(D(7,4),t=>k*(.01165-.00125*t+.0008*bell((t-.92)/.11)));
   tube(finger,size,black,D(12,6));
   const p=path(.07);
   dome(add(p,[s*.0089,0,.0025]),.007,.0093,.0073,welt,D(9,5),D(5,3));
   if(hi){
    dome(add(p,[s*.0143,0,.005]),.0025,.004,.0024,'#151518',8,4);
    pipe(3,t=>path(.448+.042*t),.01085*k,'#343337',12)
   }
  }
  const thumbPts=[[0,.949,.018],[-.006,.936,.032],[-.011,.922,.043],[-.012,.908,.050],
   [-.013,.895,.054],[-.014,.882,.055],[-.017,.874,.053]].map(r=>palm(...r));
  mat(1);tube(thumbPts.slice(3),[.0109,.01045,.0093,.005],'#e4ad99',D(12,7));
  dome(mix(thumbPts[5],thumbPts[6],.61),.0085,.0081,.0084,'#e7b4a2',D(10,6),D(6,3));
  mat(3);tube(thumbPts.slice(0,5),[.019,.020,.016,.013,.0126],hide,D(13,7));
  if(hi)tube([mix(thumbPts[3],thumbPts[4],.76),thumbPts[4]],.0132,welt,12);
  mat(10);
  for(const [start,end,d,c] of [[.962,.971,.001,'#1a191b'],[.969,.987,.002,'#e95c19'],[.971,.983,.003,'#f97422'],[.986,.988,.001,'#602c1b']])
   grid(n,1,(u,v)=>cuff(u,lerp(start,end,v),d),c,s<0,true);
  mat(4);
  pad(s*.260,.973,.044,.0047,.012,.013,'#3a3834',D(10,6));
  pad(s*.264,.977,.044,.0019,.0066,.009,gun,D(10,6));
  mat(9);pad(s*.266,.978,.044,.0007,.0013,.0065,'#ff8837',D(8,5))
 }
 // High shaft over a contoured, asymmetric last. Its sole, heel, vamp and
 // toe cap have different silhouettes; the tongue follows the lacing.
 function boot(s){
  const N=D(32,16);
  const shaft=[
   [.076,.147,.002,.044,.064],[.091,.147,-.001,.043,.058],[.113,.146,-.006,.042,.054],
   [.133,.145,-.009,.041,.051],[.153,.144,-.012,.040,.049],[.162,.144,-.013,.037,.045],
   [.171,.144,-.013,.038,.046],[.178,.144,-.014,.041,.048],[.185,.143,-.014,.040,.047],
   [.191,.143,-.014,.037,.045],[.201,.142,-.014,.042,.048],[.211,.142,-.015,.038,.045],
   [.224,.141,-.015,.038,.045],[.243,.140,-.015,.040,.047],[.263,.139,-.015,.043,.050],
   [.284,.137,-.016,.046,.052],[.313,.136,-.017,.050,.056],[.337,.134,-.018,.054,.060],
   [.368,.132,-.019,.057,.064],[.395,.130,-.020,.060,.066],[.425,.128,-.020,.062,.067],
   [.432,.128,-.020,.062,.067],[.435,.128,-.020,.061,.066]
  ];
  const atS=(a,j,d=0)=>{
   const [y,x,z,w,h]=shaft[j],t=sin(a),c=cos(a),u=bell((y-.19)/.043),v=bell((y-.28)/.13);
   const dr=.0013*v*sin(a*7-y*23)+.0024*u*sin(a*3+y*114);
   return [s*(x+t*(w+d+dr)),y+.004*t+.005*u*sin(a*2-y*41)-.008*bell(t/.21)*max(0,c)*ease(.390,.435,y),z+c*(h+d+dr)]
  };
  mat(3);
  const index=hi?shaft.map((_,j)=>j):[0,2,4,5,7,9,10,11,13,15,17,19,20,22];
  grid(N,index.length-1,(u,v,i,j)=>atS(u*tw,index[j]),hide,s<0,true);
  grid(N,1,(u,v)=>atS(u*tw,22,-v*.006),welt,s<0,true);
  grid(N,1,(u,v)=>add(atS(u*tw,22,-.006),[0,-.027*(1-v),0]),black,s>0,true);
  pipe(N,t=>atS(t*tw,22),.0018,black,D(5,3));
  for(let a of [-1.59,1.59,PI]){
   pipe(index.length-1,(_,j)=>atS(a,index[j],.001),.0014,black,D(5,3));
   if(hi)for(const side of [-1,1])pipe(index.length-1,(_,j)=>atS(a+side*.037,index[j],.0012),.00049,'#4b4846',3)
  }
  for(const [j,h] of [[4,.012],[16,.011],[19,.013]]){
   const around=(u,t,d=0)=>{
    const a=tw*u,p=atS(a,j,d+.0045);
    return add(p,[s*.001*sin(a)*(t*2-1),h*(t*2-1),.0013*cos(a)*(t*2-1)])
   };
   grid(N,2,(u,t)=>around(u,t,.0005*sin(t*PI)),black,s<0,true);
   for(const end of [0,1]){
    pipe(N,t=>around(t,end),.0013,welt,D(5,3));
    grid(N,1,(u,v)=>around(u,end,-v*.0058),hide,end?(s<0):(s>0),true);
    if(hi)stitches(46,t=>around(t,end?.88:.12,.0007),.00035,'#625951')
   }
   const a=.205,center=around(a,.5,.0046),side=[s*cos(a*tw),0,-sin(a*tw)];
   mat(4);
   clasp(center,side,Y,.025,h*2+.003,'#958b77',.0021,false);
   tube([add(center,mul(side,-.012)),add(center,mul(side,.002))],.0014,stud,D(7,4));
   for(const delta of [0,.049,.082])dome(around(a-delta,.5,.00075),.0019,.0024,.002,'#100f10',D(7,4),D(4,3));
   mat(3);
   grid(D(7,3),2,(u,t)=>around(.108+.073*u,.095+.81*t,.0021),hide,s<0)
  }
  // Ankle-to-toe sections run in +Z. A slightly flattened arch is filled
  // by two separate rubber blocks with individually modelled tread.
  const shoe=[
   [-.076,.065,.003,.003],[-.073,.069,.036,.032],[-.057,.073,.040,.040],
   [-.029,.077,.045,.045],[.004,.081,.050,.045],[.027,.082,.051,.044],
   [.043,.078,.047,.044],[.064,.069,.039,.045],[.084,.058,.029,.049],
   [.101,.055,.027,.051],[.120,.054,.027,.052],[.143,.054,.026,.051],
   [.162,.053,.024,.047],[.176,.052,.021,.036],[.183,.051,.017,.024],[.186,.053,.011,.013],[.1873,.054,.0016,.0014]
  ];
  const last=(a,j,d=0)=>{
   const [z,y,h,w]=shoe[j];
   return [s*(.147+.091*(z+.025)+(w+d)*signed(sin(a),.82)),y+(h+d)*signed(cos(a),.79),z]
  };
  grid(N,shoe.length-1,(u,v,i,j)=>last(u*tw,j),hide,s>0,true);
  for(const j of [0,shoe.length-1]){
   const p=last(0,j);p[1]=shoe[j][1];
   for(let i=0;i<N;i++){
    let a=last(i*tw/N,j),b=last((i+1)*tw/N,j);
    if((s>0)===!!j)g.tri(p,b,a,hide);else g.tri(p,a,b,hide)
   }
  }
  // Curved toe shield with double topstitching.
  const toe=(u,t,d=0)=>{
   const f=9+t*7,j=min(15,Math.floor(f)),a=(u-.5)*4.7;
   return mix(last(a,j,.0025+d),last(a,j+1,.0025+d),f-j)
  };
  grid(D(22,12),7,(u,t)=>toe(u,t),'#302f33',s>0);
  pipe(D(20,10),u=>toe(u,.012,.0006),.0012,black,D(5,3));
  stitches(27,u=>toe(u,.063,.00075),.00042,'#706358');
  // Stacked outsole follows the asymmetric forefoot, arch and heel.
  const outline=[
   [0,-.080],[.031,-.078],[.043,-.068],[.046,-.049],[.046,-.006],[.044,.034],[.045,.057],
   [.050,.081],[.055,.110],[.055,.142],[.050,.166],[.040,.181],[.023,.189],[0,.192],
   [-.025,.188],[-.043,.177],[-.050,.161],[-.055,.135],[-.055,.109],[-.050,.08],[-.045,.059],
   [-.042,.035],[-.045,-.011],[-.046,-.05],[-.042,-.07],[-.032,-.078]
  ];
  const rubber=(j,y,d)=>{
   const [x,z]=outline[j%outline.length];
   return [s*(.147+.091*(z+.025)+x*(1+d)),y+.0057*ease(.135,.191,z),z]
  };
  mat(10);
  const levels=[[.009,-.017],[.013,.012],[.029,.014],[.033,0],[.036,-.024],[.039,-.036]];
  grid(outline.length,levels.length-1,(u,v,i,j)=>rubber(i,...levels[j]),sole,s>0,true);
  for(const [y,k] of [[.009,0],[.038,-.04]])for(let j=0;j<outline.length;j++){
   const p=[s*.152,y,.053],a=rubber(j,y,k),b=rubber(j+1,y,k);
   if((s>0)===(y>.02))g.tri(p,b,a,sole);else g.tri(p,a,b,sole)
  }
  for(const y of [.014,.032])pipe(outline.length,(_,j)=>rubber(j,y,.014),.0012,'#29272a',D(5,3));
  if(hi)stitches(86,t=>{
   const h=t*outline.length,j=Math.floor(h);
   return mix(rubber(j,.034,.014),rubber(j+1,.034,.014),h-j)
  },.00046,'#706255');
  for(let j=0;j<16;j++){
   const z=-.069+j*.016;
   if(z>-.003&&z<.042)continue;
   const w=z<0?.082:z<.09?.084:z<.154?.101:.076;
   g.box(s*(.147+.091*(z+.025)),.006+.0052*ease(.135,.19,z),z,w,.012,.012,sole,0,s*.088)
  }
  mat(3);
  const tongue=(h,t)=>{
   const z=.102-.069*t+.003*cos(t*PI);
   return [s*(.147+.091*(z+.025)+h*.026),.082+.071*t-.0075*h*h+.002*sin(PI*t),z]
  };
  grid(D(12,6),D(12,6),(u,t)=>tongue(2*u-1,t),black,s<0);
  for(const sign of [-1,1]){
   const panel=(u,t)=>{
    const p=tongue(sign*(.62+u),t);
    p[1]+=.0023-.028*u*u;p[2]-=.012*u*u;
    return p
   };
   grid(D(6,3),D(12,6),panel,hide,s*sign<0);
   pipe(D(12,6),t=>panel(0,t),.0015,welt,D(5,3));
   if(hi)stitches(19,t=>panel(.093,t),.00044,'#554e48')
  }
  function tie(t,k,side){
   const edge=side*(t*2-1),p=tongue(edge*.81,(k+t)/6);
   return add(p,[0,.0020+.00095*sin(t*PI),.0014+.0010*sin(t*PI)+side*.00084])
  }
  for(let k=0;k<6;k++)for(let side of [-1,1]){
   const c=tie(0,k,side);
   mat(4);
   pipe(D(9,4),t=>add(c,[.004*cos(t*tw),.0027*sin(t*tw),-.0027*sin(t*tw)]),.00087,gun,D(4,3));
   mat(2);pipe(D(7,3),t=>tie(t,k,side),.00185,'#363337',D(6,4))
  }
  // Quarter overlays from the heel to the welt keep the leather seams
  // flowing around the boot instead of ending on the ankle joint.
  mat(3);
  for(const side of [-1,1]){
   const sidewall=(u,v,d=0)=>{
    const q=2+u*6,j=min(7,Math.floor(q)),a=side*(1.94-v*(1.21-.32*sin(PI*u)));
    const p=mix(last(a,j,d+.0019),last(a,j+1,d+.0019),q-j);
    p[1]+=.009*bell((u-.15)/.34)*v;return p
   };
   grid(D(18,8),D(6,3),(u,t)=>sidewall(u,t),hide,side*s>0);
   pipe(D(20,10),t=>sidewall(t,1,.0006),.0013,welt,D(5,3));
   if(hi)stitches(24,t=>sidewall(t,.915,.0008),.00039,'#716354');
   const heel=t=>{
    const a=(1.98-1.20*t)*side;
    return mix(last(a,2,.0021),last(a,4,.0021),t*.72)
   };
   if(hi)pipe(10,heel,.00112,welt,5)
  }
 }
 for(const s of [-1,1]){
  g.bone=0;coat(s);
  g.bone=s<0?1:2;sleeve(s);glove(s);
  g.bone=s<0?3:4;boot(s)
 }
 g.bone=0;waist();if(!appearance||appearance.pack)pack();
 mat(orig);g.bone=originalBone
}
