'use strict';
// Two fictional Tang trading courts. The city controller already supplies
// their tower and drums. All dimensions are local metres from the tower.
// Use one cached mesh per side. Only the arrangement consumes space; the
// seed changes goods, hues, branches and fabric, never the navigation plan.
function buildMarketLanes(g,side,seed=42){
 const old=[g.material,g.bone,g.uvFace];
 try{
  g.material=0;g.bone=0;g.uvFace=null;
  changAnMarketCourt(g,side,seed)
 }finally{[g.material,g.bone,g.uvFace]=old}
}
function marketLaneWalls(side){return changAnMarketCourt(null,side).walls}
function marketLaneLights(side){return changAnMarketCourt(null,side).lights}
function marketLaneSites(side){return changAnMarketCourt(null,side).sites}
function changAnMarketCourt(g,side,seed=42){
 if(side!=='west'&&side!=='east')throw new RangeError('Expected east or west market');
 const west=side==='west',walls=[],lights=[],sites=[];
 const {PI,sin,cos,abs,min,max,hypot,floor}=Math,T=PI*2,S=[-1,1];
 let state=((Number(seed)|0)^(west?0x6ec31027:0x15d6b443))>>>0;
 const f=()=>((state=Math.imul(state,1664525)+1013904223>>>0)/4294967296);
 const pick=a=>a[floor(f()*a.length)];
 const tone=(c,n)=>{const v=parseInt(c.slice(1),16);return '#'+[16,8,0].map(k=>min(255,max(0,((v>>k)&255)+Math.round(n))).toString(16).padStart(2,'0')).join('')};
 const dye=west?['#355273','#a34a34','#be8941','#396867','#794963','#525789']:
  ['#467573','#a54b38','#527992','#af5e57','#578573','#9c7039'];
 const bolts=west?['#2d506b','#b76b35','#8c3d36','#dcc290','#40695e','#965252','#937242']:
  ['#98aba3','#a75b6f','#dda977','#456e82','#ba624f','#e2cdaa','#668879'];
 const brown='#64402d',oak='#95613e',cut='#b88651',dark='#422d27',red='#9b402d',brass='#dda450',light='#f2d9a6',
  rope='#c2a06b',cane='#b87e3f',paper='#eed6a8',jade='#779587',terra='#af6846',slate='#4b5c5e',rim='#334749';
 const names={
  cloth:['罗绮行','绢帛铺','彩帛铺'],rug:['织毯铺','绣毡行','毛毡铺'],tea:['茶汤摊','煎茶肆','茗饮铺'],
  fruits:['鲜果摊','时蔬摊','瓜果行'],spice:['香料行','胡椒铺','沉香铺'],ceramic:['青瓷铺','陶器行','茶盏铺'],
  food:['胡饼炉','饼食铺','炊饼摊'],grain:['粟米行','麦粉铺','粮铺'],wine:['酒肆','酒瓮摊','酒坊'],
  jade:['玉器铺','琢玉行','珠饰铺']
 };
 // Quarter turns (positive rotation is local +Z towards world +X).
 let X=0,Z=0,A=1,B=0;
 function at(x,z,q){X=x;Z=z;A=[1,0,-1,0][q&3];B=[0,1,0,-1][q&3]}
 const p=(x,y,z)=>[X+x*A+z*B,y,Z+z*A-x*B];
 const tri=(a,b,c,t)=>g.tri(a,b,c,t),quad=(a,b,c,d,t)=>{tri(a,b,c,t);tri(a,c,d,t)};
 const beam=(a,b,w,c)=>g.beam(a,b,w,c);
 const box=(x,y,z,w,h,d,c)=>g.box(...p(x,y,z),A?w:d,h,A?d:w,c);
 const hard=(x,z,w,d,h)=>{const [a,,b]=p(x,0,z);walls.push({x:a,z:b,w:(A?w:d)*.5,d:(A?d:w)*.5,h})};
 const site=(x,z,name,list)=>{const [a,,b]=p(x,0,z);sites.push({x:a,z:b,name,list})};
 const surface=(x,z,w,d,y,col)=>quad(p(x-w/2,y,z+d/2),p(x+w/2,y,z+d/2),p(x+w/2,y,z-d/2),p(x-w/2,y,z-d/2),col);
 const face=(x,y,z,w,h,col)=>quad(p(x-w/2,y-h/2,z),p(x+w/2,y-h/2,z),p(x+w/2,y+h/2,z),p(x-w/2,y+h/2,z),col);
 function mass(x,y,z,w,h,d,col,top=true){
  const q=([u,v],t)=>p(x+w*u,y+t,z+d*v),c=[[-.5,.5],[.5,.5],[.5,-.5],[-.5,-.5]];
  for(let i=0;i<4;i++){
   const a=c[i],b=c[(i+1)&3];quad(q(a,0),q(b,0),q(b,h),q(a,h),col)
  }
  if(top)surface(x,z,w,d,y+h,col)
 }
 function pottery(x,y,z,r,h,profile,col,n=7){
  let a;
  for(const [v,u,tint] of profile){
   const b=Array.from({length:n},(_,i)=>p(x+r*u*sin(T*i/n),y+h*v,z+r*u*cos(T*i/n)));
   if(a)for(let i=0;i<n;i++){const k=(i+1)%n;quad(a[i],a[k],b[k],b[i],tint||col)}
   a=b
  }
  for(let i=1;i<n-1;i++)tri(a[0],a[i],a[i+1],profile.at(-1)[3]||col)
 }
 const jar=[[0,.58],[.24,.87],[.62,1],[.82,.77],[.87,.45],[.96,.45,cut],[1,.55,brass,dark]];
 const flask=[[0,.53],[.40,1],[.67,.89],[.76,.4],[1,.43,null,dark]];
 const basket=[[0,.73],[.86,.98],[.98,1.02,rope],[1,.9,brown,dark]];
 function gem(x,y,z,r,h,col,n=5){
  const node=i=>p(x+r*sin(T*i/n),y,z+r*cos(T*i/n));
  const a=p(x+.12*r,y+h,z),b=p(x,y-h,z),low=tone(col,-15);
  for(let i=0;i<n;i++){
   const q=node(i),v=node(i+1);
   tri(q,v,a,col);tri(v,q,b,low)
  }
 }
 function lamp(x,y,z,r=.29,cream=false){
  lights.push([...p(x,y,z),cream?1.25:1.47]);
  if(!g)return;
  const col=cream?'#f2c36c':'#d76438';
  pottery(x,y-1.12*r,z,r,2.24*r,[[0,.51],[.115,.58,brown],[.24,.94,col],[.74,1,cream?'#f4dca3':'#ed8750'],[.91,.62,col],[1,.54,dark]],col,8);
  for(let i=0;i<4;i++){
   const a=i*PI*.5,u=sin(a),v=cos(a),b=.037;
   const k=(n,j,t)=>p(x+r*(u*j+v*t),y+n*r,z+r*(v*j-u*t));
   quad(k(-.58,.96,-b),k(-.58,.96,b),k(.56,1.014,b),k(.56,1.014,-b),cane)
  }
  box(x,y-1.48*r,z,.061,.81*r,.061,red)
 }
 // Geometry-only shop marks, with short angled ends on each brush stroke.
 const glyphs={
  布:['1292','41152505','3438','34949888','5359'],
  茶:['1292','3133','7173','53442506','537496','3777','5659','4729','6789'],
  香:['8122','1494','5256','543516','547596','2676782826','2777'],
  米:['1223','8374','1595','5159','453709','557899'],
  酒:['1122','0314','1926','3191','3339','33939939','515445','717585','3777'],
  果:['2181852521','2383','5159','1696','463819','567899'],
  瓷:['1122','0315','5133','529283','625406','647596','1777','372969','478898','5879'],
  玉:['1191','2575','5159','1999','7687'],
  饼:['2103','124223','242918','5062','8162','4393','4696','53562539','7379'],
  毡:['7122','1363','0564','31388999','7075','6383','4686884846']
 };
 function letter(ch,pos,reverse){
  const grid=(x,y)=>{
   const a=pos((x-5)*.086*(reverse?-1:1),.476+(y-5)*.048);
   a[2]+=reverse?-.012:.012;return a
  };
  for(const strand of glyphs[ch])for(let j=2;j<strand.length;j+=2){
   const x=+strand[j-2],y=+strand[j-1],u=+strand[j],v=+strand[j+1];
   const speed=hypot(u-x,v-y);if(!speed)continue;
   const a=(u-x)/speed,b=(v-y)/speed,k=.347;
   const pen=(x,y,q,n)=>grid(x+k*(a*q-b*n),y+k*(b*q+a*n));
   // Break long strokes into short runs following the billowing fabric.
   const length=Math.ceil(speed/2.4);
   for(let i=0;i<length;i++){
    const h=i/length,r=(i+1)/length;
    const from=[x+(u-x)*h,y+(v-y)*h],to=[x+(u-x)*r,y+(v-y)*r];
    const q=i?0:-.70,t=i===length-1?.67:0;
    quad(pen(...from,q,1),pen(...to,t,1),pen(...to,t,-1),pen(...from,q,-1),light)
   }
  }
 }
 function signpost(s,z,y,kind,col){
  const x=s*5.19,xx=s*6.03;
  g.box(xx,(y+2.3)/2,z,.093,y-2.17,.093,brown);
  g.box(s*5.54,y,z,1.28,.082,.076,cut);
  g.beam([xx,y-.62,z],[s*5.55,y-.04,z],.053,brown);
  const pos=(u,v)=>[x+u*.82+.049*sin(v*4.2),y-.06-v*1.43-.049*u*u,z+.041*sin(5*u+v*3)*v+.011*sin(8*v)];
  for(let j=0;j<4;j++)for(let k=0;k<5;k++){
   const l=k*.2-.5,h=l+.2,a=j*.25,b=a+.25;
   quad(pos(l,b),pos(h,b),pos(h,a),pos(l,a),j===3?tone(col,-11):col);
   if(j===3)tri(pos(l,b),pos((l+h)/2,b+.12+f()*.05),pos(h,b),k%2?col:tone(col,-12))
  }
  for(const u of [-.427,.427]){
   for(let i=0;i<4;i++){
    const q=(a,b)=>{const c=pos(a,b);c[2]+=.008;return c};
    quad(q(u-.012,i/4),q(u-.012,(i+1)/4),q(u+.012,(i+1)/4),q(u+.012,i/4),brass)
   }
  }
  const symbol={cloth:'布',rug:'毡',tea:'茶',spice:'香',fruits:'果',grain:'米',food:'饼',wine:'酒',jade:'玉',ceramic:'瓷'}[kind];
  letter(symbol,pos,false);letter(symbol,pos,true)
 }
 function cloth(x,y,z,w,h,col,n=5){
  const v=(a,b,off=0)=>p(x+a*w,y-b*h+.038*sin(5*a)*b,z+.065*sin(12*a+.8*b)+.065*b*b+off);
  for(let i=0;i<n;i++){
   const a=i/n-.5,b=(i+1)/n-.5;
   for(const [l,r,c] of [[0,.78,col],[.78,.806,brass],[.806,.967,col],[.967,1,light]])
    quad(v(a,r),v(b,r),v(b,l),v(a,l),c);
   if(n>4){
    const u=(a+b)*.5;
    quad(v(a,.54,.01),v(u,.6,.01),v(b,.54,.01),v(u,.48,.01),i%2?brass:light)
   }
  }
 }
 function display(kind,rich,i){
  const h=.934;
  if(kind==='cloth'||kind==='rug'){
   for(let j=0;j<5;j++){
    const x=(j-2)*.805,c=bolts[(j+i)%bolts.length];
    cloth(x,2.56,-1.03,.774,1.47+.17*sin(j*3.143+i*.8),c,rich?6:3);
    for(let k=0;k<(rich?3:1);k++){
     const a=k<2?-.142+k*.284:0,y=h+.113+.204*(k>>1),t=bolts[(j+2*k+i)%bolts.length];
     const ring=(t,u)=>p(x+a+.127*sin(u*T),y+.128*cos(u*T),t);
     for(let l=0;l<6;l++){
      const b=l/6,c=(l+1)/6;
      quad(ring(.67,b),ring(.67,c),ring(1.46,c),ring(1.46,b),t);
      tri(ring(1.46,c),ring(1.46,b),p(x+a,y,1.46),tone(t,17))
     }
     if(rich)gem(x+a,y,1.475,.035,.035,rope,4)
    }
   }
  }else if(kind==='fruits'||kind==='spice'||kind==='grain'||kind==='food'){
   const produce=kind==='fruits'||kind==='food';
   for(let j=0;j<5;j++){
    const x=(j-2)*.815,c=kind==='food'?'#d99845':kind==='grain'?['#dfbe79','#edce91','#c29147'][j%3]:
     kind==='spice'?['#ad5731','#e7af45','#76402b','#9b3642','#788548'][j]:['#d98837','#829b46','#cb5133','#7e9a51','#bc8949'][j];
    pottery(x,h,1.046,.345,.224,basket,cane,8);
    const heap=kind==='food'?.041:kind==='fruits'?.077:.064;
    if(produce){
     for(let k=0;k<(rich?9:6);k++){
      const outer=k<6,r=outer?.192:.082,t=T*k/(outer?6:3);
      const xx=x+sin(t)*r,z=1.046+cos(t)*r;
      gem(xx,h+.247+(outer?0:heap),z,kind==='food'?.122:.107,heap*1.31,tone(c,f()*29-13),5)
     }
    }else{
     pottery(x,h+.207,1.046,.318,.129,[[0,1],[.73,.54],[1,.16,tone(c,11)]],c,8);
     if(rich)beam(p(x-.111,h+.322,1.112),p(x-.199,h+.519,1.021),.031,cut)
    }
   }
   if(rich)for(let k=0;k<5;k++){
    const x=(k-2)*.78,c=pick([jade,brown,terra,cut]);
    pottery(x,.866,-1.13,.202,.477,flask,c,6)
   }
  }else{
   const colors=kind==='jade'?[jade,'#a3b692','#74a69c']:kind==='wine'?[brown,'#85432e','#936348']:[jade,'#97aa91',terra,'#d6c7ac'];
   for(let k=0;k<7;k++){
    const x=(k-3)*.613,r=.194+f()*.073,c=pick(colors);
    if(kind==='jade'){
     gem(x,h+.154,1.03,.196,.181,c,7);box(x,h+.031,1.03,.42,.057,.36,brown)
    }else pottery(x,h,1.045,r,kind==='tea'?.281:r*2.28,rich?jar:flask,c,rich?8:6)
   }
   if(rich)for(const x of [-1.6,-.8,0,.8,1.6])pottery(x,.85,-1.138,.225,.513,flask,pick(colors),6)
  }
 }
 const southern=west?['spice','fruits','rug','wine','food','spice']:['cloth','ceramic','fruits','tea','jade','cloth'];
 const northern=west?['grain','cloth','food','ceramic','spice','tea']:['tea','grain','cloth','food','fruits','ceramic'];
 function stall(s,half,i){
  const south=half>0,k=i*2+(s>0?1:0),rich=south;
  const z=half*[18.86,25.29,31.88][i],x=s*7.6;
  const kind=(south?southern:northern)[k],color=dye[(k+(south?0:3))%6];
  const h=2.88+.15*(k%3),a=2.42,flank=1.39;
  at(x,z,-s);
  hard(0,1.027,4.8,.95,1.33);
  hard(0,-1.115,4.9,.79,2.7);
  for(const j of S)for(const v of S)hard(a*j,flank*v,.156,.156,h+.08);
  const list=kind==='cloth'||kind==='rug'||kind==='jade'||kind==='ceramic'?['trade','craft','work']:
   kind==='food'||kind==='tea'||kind==='fruits'?['trade','eat','work']:['trade','work'];
  site(0,2.18,names[kind][(k+(south?0:1))%3],list);
  lamp(-s*1.95,h-.635,1.73,.247,!west&&k%3===0);
  if(south)lamp(s*1.83,h-.65,1.77,.265,!west);
  if(!g)return;
  surface(0,0,5.04,3.04,.006,'#ad8c64');
  beam(p(-s*1.95,h-.38,1.73),p(-s*1.95,h+.008,1.73),.026,brown);
  if(south){
   beam(p(s*1.83,h-.39,1.77),p(s*1.83,h+.011,1.77),.027,brown)
  }
  mass(0,0,1.034,4.74,.866,.83,oak);
  box(0,.894,1.044,4.89,.078,.958,cut);
  face(0,.447,1.461,4.56,.663,color);
  for(const y of [.169,.751])face(0,y,1.465,4.56,.028,brass);
  for(let j=-2;j<=2;j++){
   const x=j*.824,a=.139;
   quad(p(x-a,.46,1.471),p(x,.46-a,1.471),p(x+a,.46,1.471),p(x,.46+a,1.471),j%2?paper:brass);
   quad(p(x-a*.59,.46,1.477),p(x,.46-a*.59,1.477),p(x+a*.59,.46,1.477),p(x,.46+a*.59,1.477),color)
  }
  mass(0,0,-1.124,4.78,.866,.745,brown);
  face(0,1.729,-1.477,4.833,1.803,'#896141');
  for(let j=-4;j<=4;j++)face(j*.502,1.709,-1.465,.035,1.754,'#5b3927');
  if(south){
   // Recessed shelf with compact drawers, visible in the gap under the
   // canopy. Its alternating pulls and pegs also break up the stall backs.
   for(const j of S){
    const x=j*1.6;
    for(let l=0;l<2;l++){
     const y=.222+l*.339;
     face(x,y,-1.508,1.438,.294,'#885538');
     face(x,y,-1.523,.277,.048,brass)
    }
   }
   box(0,2.571,-1.063,4.76,.079,.086,brown);
   if(kind!=='cloth'&&kind!=='rug'){
    for(let j=-2;j<=2;j++){
     const x=j*.76,c=pick([dye[(k+1)%6],brown,paper,red]);
     cloth(x,2.537,-1.12,.676,.603+f()*.273,c,3);
     for(let i=0;i<3;i++){
      const u=x+(i-1)*.184;
      const y=2.285-.051*(j%2);
      quad(p(u-.032,y+.028,-1.026),p(u-.032,y-.028,-1.026),p(u+.032,y-.028,-1.026),p(u+.032,y+.028,-1.026),light)
     }
    }
   }
  }
  for(const j of S){
   for(const v of S){
    mass(a*j,.012,flank*v,.145,h-.006,.147,brown);
    mass(a*j,0,flank*v,.244,.185,.233,'#8e7c61');
    box(a*j,h-.13,flank*v,.172,.103,.177,rope)
   }
   box(0,h,j*flank,5.69,.111,.127,oak);
   box(a*j,h,.002,.133,.101,3.75,oak);
   beam(p(a*j,h-.41,flank),p((a-.484)*j,h-.028,flank),.082,cut);
   beam(p(a*j,h-.06,-1.45),p(a*j,h+.52,-.23),.076,brown);
   if(south)cloth(2.38*j,2.49,.91,.304,1.18,tone(color,-16),3)
  }
  // Bamboo poles support the suspended textiles and the rear cloth.
  const clothGoods=kind==='cloth'||kind==='rug';
  if(!south&&clothGoods)box(0,2.571,-1.062,4.779,.078,.086,brown);
  if(south||clothGoods)for(const j of S)beam(p(j*2.22,2.569,-1.06),p(j*2.22,h,-1.39),.029,rope);
  box(0,h+.488,-.22,5.73,.103,.166,brown);
  const q=(u,t,v=0)=>p(2.83*u,h+.562-.689*abs(t)+.075*u*u-.088*sin(abs(t)*PI)+v,-.218+t*(t>0?2.17:1.772));
  const n=10;
  for(let j=0;j<n;j++){
   const u=j*2/n-1,b=u+.2;
   const c=j===0||j===n-1?color:j%2?tone(color,11):tone(color,-3);
   for(let l=-2;l<2;l++)quad(q(u,l*.5),q(u,(l+1)*.5),q(b,(l+1)*.5),q(b,l*.5),c);
   for(const v of S){
    const low=-.172-.06*(j%2);
    quad(q(u,v,low),q(b,v,low),q(b,v),q(u,v),tone(c,-7));
    quad(q(u,v,low-.032),q(b,v,low-.032),q(b,v,low),q(u,v,low),brass);
    tri(q(u,v,low-.033),q((u+b)/2,v,low-.149),q(b,v,low-.033),j%2?light:c)
   }
  }
  for(const j of S){
   tri(q(j,-1),q(j,1),q(j,0),tone(color,-19));
   if(south)beam(q(j,-1),q(j,0),.058,cut)
  }
  if(south){
   // A hanging steelyard on the end of the counter; two triangular
   // suspension cords meet a shallow pan, with a brass weight opposite.
   const x=s*2.209,z=.883;
   if(kind!=='cloth'&&kind!=='rug'){
    beam(p(x,1.22,z),p(x,2.776,z),.022,rope);
    beam(p(x-.42,1.746,z),p(x+.346,1.846,z),.043,brown);
    const cx=x-s*.282;
    for(const j of S)beam(p(cx,1.78,z),p(cx+j*.159,1.472,z),.012,rope);
    pottery(cx,1.404,z,.184,.068,[[0,.49],[1,1]],brass,7);
    gem(x+s*.166,1.564,z,.065,.156,brass,5);
    beam(p(x+s*.166,1.81,z),p(x+s*.166,1.664,z),.021,brown)
   }
   for(const j of S){
    const x=j*2.355;
    beam(p(x,h-.05,-.494),p(x,h-.518,-1.355),.076,brown);
    for(const y of [.105,.818])box(x,y,1.391,.203,.046,.195,brass)
   }
  }
  display(kind,rich,(k+(south?4:0))%bolts.length);
  signpost(s,z+2.42,h+1.59+(s<0?.107:0),kind,tone(color,-13))
 }
 function wheel(x,y,z,r){
  const n=12,pt=(a,v,d=0)=>p(x+d,y+v*r*sin(a),z+v*r*cos(a));
  for(let i=0;i<n;i++){
   const a=T*i/n,b=T*(i+1)/n;
   for(const j of S){
    quad(pt(a,.84,.059*j),pt(a,1,.059*j),pt(b,1,.059*j),pt(b,.84,.059*j),oak)
   }
   quad(pt(a,1,-.059),pt(b,1,-.059),pt(b,1,.059),pt(a,1,.059),'#594837');
   if(i<6)beam(pt(a,-.876),pt(a,.876),.049,cut)
  }
  box(x,y,z,.28,.215,.224,brown)
 }
 function cart(s,half){
  const q=s<0?1:3,x=half>0?s*17.5:s*15.83,z=half>0?20.49:-26.73;
  at(x,z,q);
  hard(0,-.42,2.29,3.28,2.03);
  for(const j of S)hard(j*.692,2.005,.15,2.61,1.15);
  site(0,2.23,west?'商旅货车':'运帛车',['work','trade']);
  if(!g)return;
  box(0,.657,-.424,1.894,.164,3.184,brown);
  box(0,.596,-.51,2.39,.127,.126,dark);
  for(const j of S){
   wheel(j*1.045,.611,-.533,.609);
   beam(p(.697*j,.63,.729),p(.697*j,.149,3.28),.111,oak);
   for(let l=0;l<3;l++){
    box(.894*j,.831+l*.185,-.42,.085,.166,3.145,l===1?oak:cut);
    box(0,.831+l*.185,-.426+1.533*j,1.849,.156,.081,l===1?oak:cut);
    box(.916*j,.985,-1.869+l*1.469,.097,.828,.133,brown)
   }
  }
  if(west){
   const atArch=(a,z,d=0)=>p((.953+d)*cos(PI*a),1.249+(.998+d)*sin(PI*a),z);
   for(let i=0;i<9;i++){
    const a=i/9,b=(i+1)/9;
    quad(atArch(a,-2.118),atArch(a,1.019),atArch(b,1.019),atArch(b,-2.118),i%2?'#caab7c':'#dcc499');
    for(const z of [-2.063,-.63,.971])quad(atArch(a,z,.012),atArch(a,z+.051,.012),atArch(b,z+.051,.012),atArch(b,z,.012),brown)
   }
   for(const j of S)pottery(j*.395,.773,1.005,.353,.757,flask,terra,7)
  }else for(let k=0;k<4;k++){
   const x=k%2?.413:-.413,z=k<2?-1.17:.342;
   mass(x,.763,z,.811,.863,1.332,bolts[2+k]);
   for(const v of S){
    box(x,1.632,z+.388*v,.829,.032,.047,rope);
    face(x,.944,z+.669,.038,.83,rope)
   }
  }
 }
 function willow(x,z,scale){
  at(x,z,0);hard(0,0,.804,.802,4.9);
  if(!g)return;
  const bend=(f()-.5)*.637;
  const center=p(bend,3.47*scale,.213);
  beam(p(0,.034,0),center,.429*scale,'#674c34');
  pottery(0,.005,0,.571,.204,[[0,1],[1,.93]],'#97846a',7);
  const leaf=west?['#687942','#82894a','#849157','#536736']:['#768844','#78964b','#91a754','#637b3c'];
  for(let j=0;j<7;j++){
   const a=T*j/7,dx=sin(a),dz=cos(a),u=j===6?.16:1.55+f()*.56,r=1.16+f()*.54;
   const y=(j===6?6.21:4.62+f()*.93)*scale,xx=bend+dx*u*scale,zz=.213+dz*u*scale;
   beam(center,p(xx,y-.42,zz),.167*scale,'#6b5236');
   const c=pick(leaf),shade=tone(c,-18),sun=tone(c,17);
   const tuft=(t,d,h)=>p(xx+sin(t)*d*r*scale,y+h*r*scale,zz+cos(t)*d*r*scale);
   const crown=tuft(0,0,.84),base=tuft(0,0,-.67);
   for(let k=0;k<6;k++){
    const a=T*k/6,b=T*(k+1)/6,v=tuft(a,1,-.11),w=tuft(b,1,-.11);
    tri(v,w,crown,k%2?c:sun);tri(w,v,base,shade);
    const len=(.8+f()*1.54)*scale;
    if(j<6&&(k+j)%3){
     const point=(u,t)=>p(xx+sin(a+u)*scale*r*(.76+.27*t),y-r*.13-len*t,zz+cos(a+u)*scale*r*(.76+.23*t));
     const mid=point(.09,.59);
     tri(point(-.09,0),mid,point(.27,0),c);tri(point(.27,0),mid,point(.20,1),k%2?shade:c)
    }
   }
  }
 }
 function paving(){
  at(0,0,0);
  for(const half of S){
   surface(0,half*22.194,9.128,31.49,-.008,'#b59d78');
   surface(0,half*11,85.94,4.268,-.006,'#c6ad80');
   for(let i=0;i<29;i++){
    const z=half*(6.98+i*1.069);
    for(let j=0;j<6;j++){
     const x=(j-2.5)*1.509;
     surface(x,z,1.485,1.045,-.0007,pick(['#c0af90','#c9b495','#ceba98','#bdaa8b','#cdb895']))
    }
   }
   for(const s of S){
    for(const [a,b] of [[13.52,37.77],[6.68,8.64]]){
     const d=b-a,z=half*(a+b)*.5,x=4.64*s;
     surface(x,z,.481,d,.003,'#637c75');
     surface(x+.029,z,.18,d,.005,'#708989');
     for(const i of S)box(x+.272*i,.014,z,.117,.057,d,'#9d8c72');
     if(a>12){
      for(let j=0;j<14;j++){
       const c=half*(a+f()*d);
       surface(x+(f()-.5)*.378,c,.037,.178,.007,'#a1ae99')
      }
      for(let j=0;j<3;j++){
       const v=half*[18.86,25.29,31.88][j];
       for(let k=-1;k<=1;k++)box(x,.049,v+.451*k,.907,.073,.438,k?'#af9b78':'#c0af93')
      }
     }
    }
    for(let n=0;n<19;n++){
     const x=s*(5.577+1.955*n);
     for(const delta of [-1.967,1.967])surface(x,half*11+delta,1.916,.304,.003,'#a79170')
    }
   }
  }
 }
 // Deep, low-profile side shops define the perimeter without forcing the
 // player to enter a corridor. Leave both transverse streets uncovered.
 function gallery(s,half){
  const x=s*35.2,z=half*1.81;
  at(x,z,-s);
  hard(0,-1.48,10.74,5.21,5.48);
  if(!g)return;
  mass(0,.012,-1.48,10.74,.34,5.21,'#a99a81');
  mass(0,.35,-1.48,10.5,3.74,4.99,'#caa779');
  for(let j=-2;j<=2;j++){
   face(j*2.054,2.01,1.024,1.85,3.35,brown);
   face(j*2.054,2.04,1.036,1.57,2.864,j===0?dark:'#e1c59a');
   for(let q=-2;q<=2;q++)face(j*2.054+q*.297,2.04,1.049,.052,2.91,oak);
   for(const q of [-1,1])face(j*2.054,2.04+.743*q,1.054,1.627,.053,oak);
   if(j)cloth(j*2.047,3.912,1.15,1.833,.74,dye[(j+3)%6],3)
  }
  for(const k of S){
   const roof=(t,v)=>p((6.04-.97*v)*t,4.02+1.48*v+.303*t**4*(1-v),-1.34+k*3.676*(1-v));
   for(let j=0;j<12;j++){
    const u=j/6-1,v=u+1/6;
    quad(roof(u,0),roof(v,0),roof(v,1),roof(u,1),j%3?slate:'#607071');
    const a=roof(u,0),b=roof(v,0);quad(a,b,[b[0],b[1]-.162,b[2]],[a[0],a[1]-.162,a[2]],rim)
   }
   tri(roof(k,0),roof(k,1),p(k*6.04,4.323,-1.34-k*3.676),rim)
  }
  box(0,5.59,-1.34,10.577,.228,.339,rim);
  for(let i=0;i<=5;i++)box((i-2.5)*2.081,2.189,1.067,.195,3.951,.211,red);
  box(0,3.953,1.44,11.51,.283,.563,red)
 }
 if(g)paving();
 for(const s of S){
  for(const half of S){
   for(let i=0;i<3;i++)stall(s,half,i);
   cart(s,half);
   willow(s*(half>0?14.35:15.4),half*(half>0?31.37:17.95),half>0?1.05:.95)
  }
  willow(s*19.74,3.24,1.19);
  willow(s*30.91,-20.507,1.08);
  gallery(s,1)
 }
 return {walls,lights,sites}
}
