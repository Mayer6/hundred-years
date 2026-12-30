'use strict';
// Street dressing for the six stalls in buildTown. No lettering textures:
// the shop marks, wicker strands, folds and brasswork are all geometry.
function buildMarket(g,era,seed) {
  const {cos,sin,PI}=Math, tau=2*PI, sides=[-1,1];
  const ancient=['shang','qin','han'].includes(era);
  const f=rng(hash(seed,618729)), pick=a=>a[Math.floor(f()*a.length)];
  const honey='#d0a05f',cane='#c28a4d',umber='#633925',rope='#dfbb7b',
    dark='#53372a',brick='#686d6a',red=ancient?'#98452f':'#b6432d',clay='#b36949',
    tint=era==='ming'?'#426281':ancient?'#424e50':'#315d65',wax='#edd09a',
    bronze='#ad7740',rim='#e1ac57',jade='#638474',ink='#263c3a',green='#657a38';
  const shade=(hex,n)=>'#'+[16,8,0].map(k=>Math.min(255,Math.max(0,
    ((parseInt(hex.slice(1),16)>>k)&255)+Math.round(n))).toString(16).padStart(2,'0')).join('');
  // Outside aisle lies along local +z. Positive 'side' means the east stall.
  let side=1, origin=0, axis=4.1;
  const world=([x,y,z])=>[side*(axis-z),y,origin+side*x];
  const tri=(a,b,c,col)=>g.tri(world(a),world(b),world(c),col);
  const quad=(a,b,c,d,col)=>{tri(a,b,c,col);tri(a,c,d,col)};
  const beam=(a,b,d,col)=>g.beam(world(a),world(b),d,col);
  const box=(x,y,z,w,h,d,col)=>g.box(...world([x,y,z]),d,h,w,col);
  const at=(x,y,z,r,a)=>[x+sin(a)*r,y,z+cos(a)*r];
  function band(x,y,z,r,h,c,n=10){
    for(let j=0;j<n;j++){
      const a=j*tau/n,b=(j+1)*tau/n;
      quad(at(x,y,z,r,a),at(x,y,z,r,b),at(x,y+h,z,r,b),at(x,y+h,z,r,a),c);
    }
  }
  function pot(x,y,z,r,h,c,bowl=false,n=10){
    const rows=bowl?
      [[0,.5],[.19,.53,dark],[.89,.995,c],[.992,1,rim],[1,.89,honey],[.33,.47,shade(c,-36)]]:
      [[0,.56],[.125,.772,shade(c,-20)],[.575,1,c],[.773,.91,c],[.852,.605,shade(c,13)],[.925,.48,c],[.968,.548,bronze],[1,.531,rim],[1,.398,rim],[.787,.39,dark]];
    let prev;
    for(const [level,width,col] of rows){
      const next=Array.from({length:n},(_,i)=>at(x,y+h*level,z,r*width,i*tau/n));
      if(prev)for(let j=0;j<n;j++){
        const k=(j+1)%n;
        quad(prev[j],prev[k],next[k],next[j],col);
      }
      prev=next;
    }
    for(let i=1;i<n-1;i++)tri(prev[0],prev[i],prev[i+1],rows.at(-1)[2]);
  }
  function leaf(x,y,z,a,len,w,dy,col){
    const p=(u,v,t)=>[x+u*len*sin(a)+v*w*cos(a),y+t*dy,z+u*len*cos(a)-v*w*sin(a)];
    const root=p(0,0,0),tip=p(1,0,1),vein=p(.43,0,.789);
    for(const d of sides){
      const edge=p(.516,d,.62),c=d===1?col:shade(col,13);
      tri(root,vein,edge,c);tri(edge,vein,tip,c);
    }
  }
  function fruit(x,y,z,r,h,c,pear=false){
    const n=6,t=f()*tau;
    const middle=Array.from({length:n},(_,j)=>at(x,y-h*.16,z,r,t+j*tau/n));
    const top=Array.from({length:n},(_,j)=>at(x+.04*r,y+h*.55,z,r*(pear?.427:.821),t+j*tau/n+.316));
    for(let j=0;j<n;j++){
      const k=(j+1)%n;
      tri([x,y-h,z],middle[k],middle[j],shade(c,-19));
      quad(middle[j],middle[k],top[k],top[j],c);
      tri(top[j],top[k],[x+r*.143,y+h,z],shade(c,10));
    }
    if(pear||f()>.481)leaf(x,y+h*.907,z,t,r*1.31,r*.298,.034,green);
  }
  function woven(x,y,z,r,h){
    const n=12;
    const p=(j,v)=>at(x,y+v*h,z,r*(.78+.22*v),j*tau/n);
    for(let j=0;j<n;j++){
      quad(p(j,0),p(j+1,0),p(j+1,1),p(j,1),j%2?honey:cane);
      tri(p(j,.925),p(j+1,.925),[x,y+.89*h,z],dark);
      for(let i=0;i<3;i++){
        const v=.126+i*.27,off=(i+j)%2?.125:.078;
        const wire=(k,v)=>at(x,y+v*h,z,r*(.789+.222*v),k*tau/n);
        quad(wire(j,v),wire(j+1,v+.041),wire(j+1,v+off),wire(j,v+.081),j%2?rope:umber);
      }
    }
    band(x,y+h*.886,z,r*1.016,h*.132,umber,n);
  }
  function fill(x,z,kind,h=.92){
    // The underlying low-LOD counter has 0.255-m baskets. Their woven sleeves
    // and a shallow mound meet the fruit below the exposed rim.
    woven(x,h,z,.27,.26);
    const palette=[['#dd7e26','#efad3e'],['#b14321','#da552f'],['#9caa4c','#cbb359'],
      ['#789437','#9eaf49'],['#974a3c','#733141'],['#d3af7a','#dec197']];
    const a=kind%6, colors=palette[a];
    for(let j=0;j<7;j++){
      const b=j*tau/7,xx=x+sin(b)*.166,zz=z+cos(b)*.166;
      const y=h+.269+f()*.016;
      if(a===3){
        for(let i=0;i<5;i++)leaf(xx,y,zz,b+i*2.4,.064+.071*f(),.046,.093+f()*.134,pick(colors));
      }else fruit(xx,y,zz,.074,.072+(a===2?.041:0),pick(colors),a===2);
    }
    if(a===3){
      for(let j=0;j<14;j++)leaf(x,h+.288,z,j*2.4,.19*f()+.068,.046,.147+f()*.171,pick(colors));
    }else{
      for(let j=0;j<3;j++){
        const b=tau*j/3+.136;
        fruit(x+.083*sin(b),h+.371,z+.083*cos(b),.078,a===2?.102:.08,pick(colors),a===2);
      }
      fruit(x,h+.461,z,.078,a===2?.099:.078,pick(colors),a===2);
    }
  }
  function herbs(x,y,z){
    const h=.257+.118*f();
    beam([x,y,z],[x,y-.153,z],.012,rope);
    for(let i=0;i<9;i++){
      const a=tau*i/9, c=pick(['#748139','#917539','#899040','#897641','#58693b']);
      leaf(x,y-.127,z,a,.067+f()*.089,.033,-h*(.737+f()*.481),c);
    }
    band(x,y-.178,z,.041,.026,rope,7);
  }
  // A stowed balance with two bronze pans and a central bamboo handle.
  function balance(x,y,z){
    box(x,y+.019,z,.403,.038,.189,dark);
    box(x,y+.294,z,.028,.553,.028,bronze);
    beam([x-.264,y+.416,z],[x+.264,y+.459,z],.026,honey);
    box(x,y+.536,z,.062,.056,.057,rim);
    for(let i of sides){
      const xx=x+i*.207, yy=y+.143+i*.019;
      pot(xx,yy,z,.094,.057,bronze,true,7);
      for(let j=0;j<3;j++)beam(at(xx,yy+.052,z,.093,j*tau/3),[xx,y+.434+i*.016,z],.006,rope);
    }
  }
  // A slatted display and small ochre or celadon wares occupy the stall's back strip.
  function display(k){
    const x=1.116*side;
    box(x,.388,-.466,.459,.723,.656,umber);
    for(let j=0;j<4;j++)box(x,.164+j*.159,-.47,.468,.069,.677,'#9b653e');
    box(x,.787,-.473,.518,.093,.742,cane);
    if(k%3===1){
      woven(x,.834,-.465,.211,.229);
      for(let j=0;j<11;j++)leaf(x,1.007,-.465,j*2.4,.091+.158*f(),.027,.24+.247*f(),pick([green,'#8a8d41']));
    }else{
      pot(x,.839,-.568,.139,.359,k===0?bronze:jade);
      pot(x,.839,-.271,.112,.174,clay,true,8);
    }
    if(k%3===2||ancient){
      beam([-.76,2.333,-.50],[1.11,2.337,-.50],.046,dark);
      for(const a of [-.677,1.047])beam([a,2.34,-.5],[a,2.654,-.5],.019,rope);
      for(let i=0;i<5;i++)herbs(-.566+i*.368,2.333,-.5);
    }
    if(k===0||k===3)balance(-.087,.926,.742);
    else{
      pot(side*.432,.925,.645,.111,.183,k===2?bronze:jade,true,7);
      pot(-side*.403,.925,.644,.093,.154,clay,true,7);
    }
  }
  // A scribe's few direct shop marks, in local stroke coordinates on vertical cloth.
  const marks={
    '布':[[[-.40,.26],[.416,.296]],[[-.068,.452],[-.19,.173],[-.441,-.081]],[[-.25,.013],[-.244,-.337]],[[-.258,.018],[.319,.049],[.33,-.275],[.226,-.236]],[[.042,.182],[.053,-.43]]],
    '米':[[[-.281,.36],[-.17,.155]],[[.306,.384],[.152,.129]],[[-.411,.029],[.417,.052]],[[.01,.447],[.008,-.457]],[[.005,.041],[-.21,-.211],[-.416,-.343]],[[.029,.036],[.215,-.179],[.404,-.287]]],
    '果':[[[-.285,.399],[-.257,.068]],[[-.277,.391],[.256,.409],[.247,.096],[-.256,.075]],[[-.27,.249],[.245,.258]],[[0,.39],[.002,-.451]],[[-.413,-.052],[.409,-.037]],[[0,-.034],[-.225,-.254],[-.404,-.351]],[[0,-.032],[.233,-.236],[.406,-.311]]],
    '茶':[[[-.411,.274],[.393,.304]],[[-.202,.444],[-.166,.136]],[[.189,.461],[.157,.154]],[[.045,.211],[-.158,.026],[-.41,-.077]],[[.006,.18],[.206,.043],[.405,-.02]],[[-.272,-.129],[.29,-.105]],[[0,.004],[0,-.453]],[[-.128,-.212],[-.347,-.382]],[[.131,-.19],[.308,-.368]]],
    '酒':[[[-.384,.41],[-.269,.322]],[[-.439,.14],[-.324,.056]],[[-.425,-.354],[-.26,-.076]],[[-.191,.364],[.443,.388]],[[-.144,.204],[-.135,-.392]],[[-.143,.195],[.355,.212],[.355,-.355],[-.141,-.37]],[[.027,.37],[.023,.083],[-.086,-.031]],[[.185,.366],[.192,.047],[.323,.031]],[[-.11,-.158],[.322,-.138]]],
    '陶':[[[-.39,-.4],[-.389,.381],[-.172,.383],[-.244,.15],[-.141,-.06],[-.223,-.155],[-.327,-.102]],[[.024,.44],[-.122,.171]],[[.018,.293],[.403,.316],[.391,-.364],[.302,-.458],[.223,-.408]],[[.017,.2],[-.021,.094]],[[.018,.143],[.258,.156]],[[-.073,-.034],[.306,-.031]],[[.111,.13],[.105,-.237]],[[-.037,-.126],[-.045,-.264],[.249,-.245],[.239,-.114]]]
  };
  function standard(k,c,symbol) {
    // South-facing blade sign on a bamboo mast, visible from the south ward.
    const x=side*(k===2?-1.405:1.42),z=.93,peak=(k===2?4.437:4.61+(k%3)*.154), width=.868,drop=1.478;
    box(x,2.34+(peak-2.34)*.5,z,.092,peak-2.34,.082,dark);
    box(x,peak-.122,z+.451,.092,.089,1.143,cane);
    for(const y of [2.616,peak-.112])box(x,y,z,.123,.058,.124,rope);
    beam([x,peak-.69,z],[x,peak-.18,z+.543],.042,umber);
    const p=(u,v,off=0)=>[x+side*(off+.082*sin(v*4.221)*u+.024*sin(7*u)*v),peak-.18-v*drop-.083*u*u,z+.069+width*u+.076*v*v];
    for(let j=0;j<7;j++)for(let i=0;i<7;i++){
      const u=i/7,v=j/7,b=u+1/7,t=v+1/7;
      const col=j===6||i===0||i===6?shade(c,-15):c;
      quad(p(u,v),p(b,v),p(b,t),p(u,t),col);
      if(j===6)tri(p(u,t),p(b,t),p(u+.071,t+.047+f()*.057),col);
    }
    for(const i of [.084,.895])for(let j=0;j<6;j++){
      const v=j/6;
      quad(p(i,v,.009),p(i+.024,v,.009),p(i+.024,v+1/6,.009),p(i,v+1/6,.009),honey);
    }
    for(const v of [.132,.803])for(let i=0;i<5;i++){
      const a=i*.163+.097;
      quad(p(a,v,.009),p(a+.163,v,.009),p(a+.163,v+.012,.009),p(a,v+.012,.009),rope);
    }
    if(ancient){
      for(let j=0;j<3;j++){
        const u=.497,v=.254+j*.21;
        quad(p(u-.152,v,.016),p(u,v+.09,.016),p(u+.152,v,.016),p(u,v-.09,.016),wax);
      }
      return;
    }
    for(const stroke of marks[symbol])for(let i=1;i<stroke.length;i++){
      const [a,b]=stroke[i-1],[d,e]=stroke[i];
      const mark=(h,v)=>p(.49-side*h*.783,.467-v*.42,.026);
      const m=mark(a,b),n=mark(d,e),thickness=stroke.length>2?.037:.041;
      beam(m,n,thickness,wax);
    }
  }
  function parasol(k,c){
    const x=side*(k===1?-1.41:1.41),z=-.215,y=3.659+(k===5?-.203:k===1?.059:.19),r=1.071,n=18;
    box(x,y*.5,z,.087,y,.099,dark);
    box(x,y+.076,z,.079,.213,.077,bronze);
    const p=(a,t,off=0)=>at(x,y-.565*t**1.49+off,z,t*r,a*tau/n);
    for(let i=0;i<n;i++){
      const main=i%3?c:shade(c,12);
      tri(p(i,0),p(i,.57),p(i+1,.57),main);
      for(const [a,b,col] of [[.57,.879,main],[.879,.9,wax],[.9,.985,main],[.985,1,tint]]){
        quad(p(i,a),p(i,b),p(i+1,b),p(i+1,a),col);
      }
      beam(p(i,0,-.029),p(i,.57,-.027),.021,cane);
      beam(p(i,.57,-.027),p(i,1.016,-.015),.023,cane);
      if(i%2===0)beam([x,y-.568,z],p(i,.574,-.029),.017,umber);
    }
    box(x,y-.549,z,.178,.12,.173,honey);
  }
  // A dyed counter apron sewn in wide gores. Small frayed ends hang below the trim.
  function apron(k,c) {
    const w=k%2?1.12:1.036,h=k===0||k===4?.66:.514;
    const p=(a,v,t=0)=>[a*w,.927-v*h,.859+.012*sin(12*a+.399)*v+.029*v*v+t];
    for(let i=0;i<21;i++){
      const a=i/10.5-1,b=(i+1)/10.5-1;
      const dye=shade(c,6*cos(a*7));
      quad([a*w,.922,.718],[b*w,.922,.718],p(b,0),p(a,0),dye);
      for(const [v,u,col] of [[0,.13,dye],[.13,.17,honey],[.17,.82,dye],[.82,.88,rope],[.88,1,dye]])
        quad(p(a,v),p(a,u),p(b,u),p(b,v),col);
      if(!(i%2))tri(p(a,1),p(a+.047,1.10+f()*.067),p(b,1),honey);
      if(i%3===1){
        const x=(a+b)*.5;
        quad(p(x-.096,.486,.009),p(x,.631,.009),p(x+.096,.486,.009),p(x,.341,.009),goldColor);
        quad(p(x-.043,.486,.013),p(x,.556,.013),p(x+.043,.486,.013),p(x,.416,.013),dye);
      }
    }
  }
  function rearStock(k){
    // A narrow rack at the rear, behind the main counter. Furthest left and
    // right display stands have their own shelving and do not use this strip.
    box(0,1.245,-.648,1.899,.089,.426,umber);
    for(const v of sides){
      box(.842*v,.639,-.769,.068,1.23,.069,dark);
      beam([.842*v,.899,-.773],[.842*v,1.204,-.469],.046,cane);
      box(.842*v,.816,-.765,.082,.069,.083,rope);
    }
    for(let i=0;i<4;i++){
      const a=-.685+i*.444;
      if(k===5||k===1) {
        const c=pick([clay,jade,bronze,ink]);
        pot(a,1.292,-.635,.156,.357+f()*.187,c,false,9);
      }else{
        const col=pick([honey,rope,tint,red,green,clay]);
        for(let b=0;b<3;b++){
          const y=1.341+b*.094;
          box(a,y,-.649,.376,.091,.292,shade(col,9*b));
          box(a-.091,y,-.649,.016,.093,.298,rope);
          box(a+.091,y,-.649,.016,.093,.298,rope);
        }
      }
    }
  }
  const goldColor='#d1aa64';
  const shades=[red,'#a37434',tint,'#5e6d42',red,'#97582d'];
  const slogans=['米','陶','果','茶','布','酒'];
  for(side of sides)for(let j=0;j<3;j++){
    origin=(j-1)*9;
    const k=(side===1?3:0)+j;
    for(const a of sides)for(const b of sides){
      const u=a*1.397,v=b*.9;
      box(u,.108,v,.182,.212,.197,brick);
      box(u,.229,v,.164,.064,.178,'#9b927e');
    }
    display(k);
    if(k===5||k===1||k===4)rearStock(k);
    for(let i=-1;i<=1;i++)fill(i*.84456,.37,(i+1+k+(k===3?1:0))%6);
    if(k===2||k===4||k===0||k===3)standard(k,shades[k],slogans[k]);
    if(k===2||k===5||k===0||k===4)apron(k,shades[k]);
    if((k===5||k===1||k===3)&&!ancient)parasol(k,k===5?'#c9633b':k===1?'#be903d':tint);
    for(const x of [-1.186,1.186])for(const y of [.167,.721])box(x,y,.812,.083,.083,.044,bronze);
    for(let i=0;i<4;i++){
      const x=-1.064+i*.711;
      for(const m of [-.196,.196])box(x+m,1.99,-.886,.031,.904,.016,i%2?rope:honey);
    }
  }
  // Small shop counters stand against the plastered walls. Their produce bowls
  // and hanging collections remain within the stationary awning and counter.
  axis=10.2;
  for(side of sides)for(const j of [-17,-6.8,7]){
    origin=j;
    const a=side===1?2.31:2.99;
    if(j===-17){
      pot(a,.919,3.929,.117,.285,side===1?clay:bronze,false,8);
      pot(5.3-a,.919,3.929,.094,.133,jade,true,8);
    }else if(j===7){
      for(const i of [-1,1]){
        const x=2.65+i*.363;
        box(x,.954,3.89,.213,.071,.245,shade(tint,12*i));
        box(x,1.031,3.89,.193,.067,.223,i===1?red:honey);
        box(x,.993,3.89,.029,.149,.251,rope);
      }
    }else{
      box(2.65,2.53,3.68,2.429,.063,.069,dark);
      for(const x of [1.512,3.801])box(x,2.606,3.68,.047,.216,.047,rope);
      for(let i=0;i<6;i++)herbs(1.639+i*.398,2.512,3.684);
    }
  }
}
