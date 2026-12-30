'use strict';
// Original procedural scenery. Era palettes are art direction, not measured reconstructions.
// Local axes: +Y up, +Z toward the street. All dimensions are metres.
function buildStructure(g, type, era, seed) {
  let key = 1779033703;
  for (const ch of String(seed ?? g.rand())) key = Math.imul(key ^ ch.charCodeAt(0), 3432918353);
  const rnd = () => ((key = Math.imul(1664525,key)+1013904223 >>> 0) / 4294967296);
  const pick = items => items[Math.floor(rnd()*items.length)];
  const box = (...a) => g.box(...a), beam = (...a) => g.beam(...a), tri = (...a) => g.tri(...a);
  function shade(color, n) {
    const v = parseInt(color.slice(1),16);
    return '#' + [16,8,0].map(shift => Math.min(255, Math.max(0, ((v>>shift)&255)+n)).toString(16).padStart(2,'0')).join('');
  }
  const early = era==='shang' || era==='qin', straw = era==='shang', myth = era==='myth';
  const [tile,timber,earth,trim,cloth,curl] = ({
    qin:  ['#465051','#6a3728','#d4ae7f','#ab792f','#313e46',.16],
    han:  ['#495054','#803c2c','#dcbe91','#bf8d46','#9e3931',.27],
    tang: ['#455a5a','#913e29','#ecd2a0','#deb46a','#bf4935',.35],
    song: ['#46575b','#6e412e','#eee1c3','#c7a066','#3e6d7b',.42],
    ming: ['#38464d','#8f2f24','#dfd6bf','#ce9846','#be402b',.52],
    shang:['#b79152','#6d4329','#c8a374','#cb9952','#94562d',.07],
    myth: ['#287072','#a43533','#ffe7ae','#f7c354','#cf4051',.65],
    custom:['#505b59','#764431','#dfc197','#c99750','#597275',.28]
  })[era] || ['#485454','#764431','#dfc197','#c99750','#597275',.27];
  const wood = pick(['#8b5935','#986341','#94543a','#855638']), bark='#67432d', dark='#4a3026';
  const stone = early ? '#988066' : '#8c8477', ink='#362e2a', sun='#f9cc77';
  const linen=pick([cloth,cloth,'#316372','#b97c32','#a14630']), plaster=shade(earth,Math.floor(rnd()*18)-10);
  const pi=Math.PI, tau=pi*2, signs=[-1,1];
  const q=(a,b,c,d,col)=>{tri(a,b,c,col);tri(a,c,d,col)};
  const move=(p,dx,dy,dz)=>[p[0]+dx,p[1]+dy,p[2]+dz];
  const down=(p,h)=>move(p,0,-h,0);
  const face=(x,y,z,w,h,col)=>q([x-w/2,y-h/2,z],[x+w/2,y-h/2,z],[x+w/2,y+h/2,z],[x-w/2,y+h/2,z],col);
  function ring(x,y,z,r,n=8,phase=pi/n) {
    return Array.from({length:n},(_,j)=>[x+Math.sin(phase+tau*j/n)*r,y,z+Math.cos(phase+tau*j/n)*r]);
  }
  function tube(a,b,col,variation=0) {
    for (let i=0;i<a.length;i++) {
      const j=(i+1)%a.length;
      q(a[i],a[j],b[j],b[i],variation ? shade(col,Math.floor((rnd()-.5)*variation)) : col);
    }
  }
  function lathe(x,y,z,profile,col,n=8,top=true) {
    let prev;
    for (const [h,r,c] of profile) {
      const next=ring(x,y+h,z,r,n);
      if(prev) tube(prev,next,c||col);
      prev=next;
    }
    if(top) for(let i=1;i<n-1;i++) tri(prev[0],prev[i],prev[i+1],col);
  }
  // The four skirt surfaces meet exactly at the upswept hip ridges.
  function roof(y,w,d,rise,r,detail=2,roofColor=tile) {
    const steps=detail===2?4:3, n=detail===0?6:detail===1?10:16;
    const lift=Math.min(curl*rise*1.03, .15*Math.min(w,d));
    const bands=[-5,0,4,0,-2,3], rim=shade(roofColor,-20);
    for(let side=0;side<4;side++){
      const count = side%2 ? (detail===0?6:8) : n;
      const point=(u,t)=> {
        const a=r+(w-r)*t,b=d*t;
        const h=y+rise*Math.pow(1-t,1.56)+lift*Math.pow(u,4)*t*t;
        return side===0?[u*a,h,b]:side===1?[a,h,-u*b]:side===2?[-u*a,h,-b]:[-a,h,u*b];
      };
      for(let j=0;j<count;j++){
        const u=2*j/count-1,v=2*(j+1)/count-1;
        const color=shade(roofColor,bands[(j+side)%6]);
        for(let k=0;k<steps;k++){
          const t=k/steps,s=(k+1)/steps;
          const a=point(u,t),b=point(u,s),c=point(v,s),e=point(v,t);
          tri(a,b,c,color);
          if(k||(!(side%2)&&r>0)) tri(a,c,e,color);
          if(detail>0 && k>0 && (detail===2 || side===0)){
            // Narrow raised tile rolls and a darker edge on the leeward face.
            const b1=move(b,0,.048,0),a1=move(a,0,.048,0);
            q(point(u+.014,t),a1,b1,point(u+.014,s),shade(roofColor,16));
            q(point(u-.014,s),b1,a1,point(u-.014,t),rim);
          }
        }
        const l=point(u,1),h=point(v,1);
        q(l,down(l,.135),down(h,.135),h,rim);
        q(down(l,.135),down(l,.205),down(h,.205),down(h,.135),straw?wood:detail===0?trim:timber);
      }
      const edge=shade(roofColor,15);
      for(let k=0;k<steps;k++){
        const a=point(1,k/steps),b=point(1,(k+1)/steps);
        const dx=(side===0||side===2)?.085:0,dz=dx?0:.085;
        q(move(a,dx,0,dz),move(a,0,.1,0),move(b,0,.1,0),move(b,dx,0,dz),edge);
        q(move(a,0,.1,0),move(a,-dx,0,-dz),move(b,-dx,0,-dz),move(b,0,.1,0),edge);
      }
      if(detail===2 && !early){
        const tip=point(1,1);
        const tail=[tip[0]*1.043,tip[1]+lift*.53,tip[2]*1.043];
        beam(tip,tail,.128,edge);
        tri(tip,tail,move(tip,0,-.15,0),trim);
      }
    }
    if(r>0){
      box(0,y+rise+.07,0,r*2+.27,.18,.2,shade(roofColor,10));
      for(const s of signs){
        beam([s*r,y+rise+.08,0],[s*(r+.24),y+rise+.23,0],.15,rim);
        if(!early && detail===2) box(s*(r+.2),y+rise+.25,0,.10,.15,.16,trim,0,0,-s*.25);
      }
    }
  }
  function bracket(x,y,z,scale=1) {
    box(x,y,z,.43*scale,.17*scale,.34*scale,timber);
    for(const s of signs) box(x+s*.18*scale,y+.13*scale,z,.43*scale,.13*scale,.28*scale,wood,0,0,s*.42);
    box(x,y+.25*scale,z,.86*scale,.12*scale,.41*scale,trim);
  }
  function pendant(x,y,z,size=1) {
    const s=size;
    if(early || era==='han'){
      banner(x,y,z,.36*s,.86*s,cloth);
      return;
    }
    box(x,y-.12*s,z,.024,.26*s,.024,bark);
    lathe(x,y-.61*s,z,[[0,.116*s],[.08*s,.181*s],[.29*s,.181*s],[.39*s,.11*s]],pick(['#cb4b2c','#dd6133','#b83c27']),8);
    for(const h of [.22,.6]) box(x,y-h*s,z,.21*s,.06*s,.21*s,trim);
    box(x,y-.72*s,z,.044*s,.21*s,.044*s,'#bd3d1d');
    face(x,y-.413*s,z+.171*s,.054*s,.16*s,sun);
  }
  function banner(x,y,z,w,h,col) {
    box(x,y,z,w+.16,.054,.078,dark);
    const a=[x-w/2,y,z],b=[x+w/2,y,z],c=[x+w*.48,y-h*.85,z+.07],d=[x-w*.51,y-h*.85,z+.07];
    q(a,d,c,b,col);
    tri(d,[x+.035,y-h,z+.1],c,col);
    for(const k of [-.38,.38])q([x+w*k,y,z+.005],[x+w*(k-.04),y,z+.005],[x+w*(k-.04),y-h*.84,z+.076],[x+w*k,y-h*.84,z+.076],trim);
    const half=w*.235;
    q([x,y-h*.39+half,z+.077],[x-half,y-h*.39,z+.084],[x,y-h*.39-half,z+.088],[x+half,y-h*.39,z+.084],trim);
    face(x,y-h*.39,z+.09,half,half,col);
  }
  function basket(x,y,z,r,goods) {
    lathe(x,y,z,[[0,r*.8],[r*.77,r],[r*.87,r*1.035,trim]],'#ac763a',8,false);
    const rim=ring(x,y+r*.83,z,r*.98);
    for(let i=0;i<8;i++)tri(rim[i],rim[(i+1)%8],[x,y+r*1.28,z],shade(goods,i%2?6:0));
    if(r>.21) for(let i=0;i<4;i++) {
      const a=i*pi/2;
      box(x+r*.6*Math.cos(a),y+.99*r,z+r*.6*Math.sin(a),r*.39,r*.4,r*.46,goods,.5,a,.4);
    }
  }
  function canopy(x,y,z,w,d) {
    const m=7,v=i=>x-w*.5+w*i/m;
    for(let i=0;i<m;i++){
      const c=i%2?shade(linen,15):linen;
      const a=v(i),b=v(i+1),c0=[a,y,z],c1=[b,y,z], c2=[b,y-.28,z+d*.54],c3=[a,y-.28,z+d*.54],c4=[a,y-.34,z+d],c5=[b,y-.34,z+d];
      q(c0,c3,c2,c1,c);
      q(c3,c4,c5,c2,c);
      q(c4,down(c4,.16),down(c5,.16),c5,c);
      tri(down(c4,.16),[(a+b)/2,y-.57,z+d+.025],down(c5,.16),c);
      face((a+b)/2,y-.405,z+d+.008,b-a,.027,'#e5c585');
    }
    box(x,y-.37,z+d,w+.17,.075,.077,bark);
    for (const s of signs) {
      box(x+s*(w/2-.08),(y-.37)/2,z+d-.04,.08,y-.37,.08,wood);
      beam([x+s*(w/2-.08),y-.4,z+d],[x+s*(w/2-.08),y-.81,z+d-.41],.058,bark);
    }
  }
  function goods(x,z,w) {
    box(x,.425,z,w,.85,.84,wood);
    box(x,.875,z,w+.11,.08,.95,'#bd8e59');
    for(const s of signs)box(x+s*(w*.5-.06),.43,z+.425,.08,.86,.04,bark);
    for(let i=0;i<4;i++)face(x,.17+i*.19,z+.434,w-.16,.021,'#684431');
    const c=pick([['#d89b28','#b13c22','#718643'],['#e7bb72','#d4af66','#ba7c3b'],['#95a443','#d06933','#947638']]);
    for(let i=-1;i<=1;i++)basket(x+i*w*.306,.92,z,.255,c[i+1]);
  }
  function windowPanel(x,z,side=1) {
    box(x,1.8,z,1.94,1.44,.08,dark);
    const zz=z+.046*side;
    box(x,1.815,zz,1.78,1.235,.022,pick(['#92754e','#6f6150','#bd9f6c','#716556']));
    for(let i=-3;i<=3;i++)box(x+i*.224,1.81,zz+.028*side,.045,1.25,.04,bark);
    for(let i=-1;i<=1;i++)box(x,1.805+i*.313,zz+.031*side,1.79,.041,.05,'#553726');
    box(x,1.055,z,2.08,.11,.225,wood);
  }
  if (type==='house' || type==='shop') {
    const shop=type==='shop';
    box(0,1.57,-2.91,8,3.14,.18,plaster);
    box(0,.18,-2.91,8,.36,.24,stone);
    for(const s of signs){
      box(s*3.91,1.57,0,.18,3.14,5.78,plaster);
      box(s*3.91,.19,0,.24,.38,5.88,stone);
      box(s*3.91,2.98,0,.25,.19,5.92,timber);
      box(s*2.62,1.57,2.91,2.76,3.14,.18,plaster);
      box(s*2.62,.195,2.91,2.76,.39,.25,stone);
      windowPanel(s*2.535,3.025);
      box(s*1.18,1.44,2.9,.16,2.88,.29,timber);
      box(s*1.21,1.24,2.26,.105,2.48,1.14,wood);
      for(const h of [.34,2.13])box(s*1.21,h,2.26,.16,.113,1.14,dark);
      for(const zz of [-2.87,0,2.87])box(s*3.885,1.56,zz,.28,3.12,.28,timber);
      for(const zz of [-2.94,2.94])box(s*3.87,.24,zz,.34,.48,.34,stone);
      for(const xx of [1.18,3.87])bracket(s*xx,2.855,3.05,.9);
      box(0,2.97,s*2.92,8.56,.23,.32,timber);
      box(0,3.13,s*3.17,8.73,.112,.15,wood);
      box(0,3.15,s*1.98,7.97,.14,.145,bark);
      box(s*3.73,2.93,0,.18,.23,6.48,wood);
    }
    box(0,2.817,2.88,2.22,.407,.2,timber);
    box(0,2.81,3.05,1.62,.3,.09,trim);
    face(0,2.81,3.105,1.54,.234,'#403834');
    for(let i=-1;i<=1;i++)face(i*.32,2.81,3.11,.128,.118,trim);
    roof(3.245,4.66,3.59,1.57,2.56,2,straw?shade(tile,8):tile);
    box(0,3.29,0,8.06,.13,6.09,'#664731');
    // The back wall and furniture stay outside the forward walking corridor.
    if(shop) {
      canopy(2.63,2.96,2.99,2.86,1.5);
      goods(2.65,3.69,2.38);
      banner(-3.33,2.97,3.52,.56,1.58,linen);
      beam([-3.33,2.97,3.04],[-3.33,2.97,3.57],.071,bark);
      pendant(-1.54,3.04,3.27);
      box(0,.43,-1.93,5.9,.86,.92,bark);
      box(0,.94,-1.93,6,.16,1,'#b4814f');
      for(let i=0;i<4;i++)box(-1.8+1.2*i,1.104,-1.92,.64,.22+.08*(i%2),.83,pick([cloth,earth,wood,linen]),0,(rnd()-.5)*.2,0);
    } else {
      pendant(-1.56,3.095,3.26,.93);
      box(-2.83,.26,-1.53,1.62,.52,2.24,wood);
      box(-2.83,.557,-1.53,1.55,.074,2.17,'#c49b61');
      box(-2.83,.655,-2.24,1.12,.15,.39,linen);
      box(2.7,.29,-1.62,1.42,.58,.8,bark);
      box(2.7,.612,-1.62,1.57,.073,.94,wood);
      lathe(2.93,.65,-1.66,[[0,.116],[.21,.192],[.35,.088],[.44,.099]],'#476d6a');
      basket(2.95,0,.44,.38,'#b89861');
      banner(.14,2.73,-2.78,.92,1.45,linen);
      // Air-drying laundry and woven rush blinds are kept clear of the doorway.
      if(rnd()<.45) {
        const z=3.13;
        box(2.55,2.583,z,2.045,.082,.108,bark);
        for(let i=0;i<6;i++)face(2.55,2.47-i*.102,z+.054,1.936,.093,shade('#c39760',i%2?6:0));
        for(const x of [1.8,3.3])face(x,2.23,z+.067,.028,.714,wood);
      } else {
        box(3.408,.561,3.24,.065,1.133,.078,wood);
        box(3.151,1.013,3.24,.064,1.107,.078,wood,0,0,.553);
        basket(3.397,0,3.36,.315,'#e9b454');
      }
    }
  } else if (type==='gate') {
    const base=shade(earth,-30);
    for(const s of signs){
      const x=s*6;
      box(x+s*.035,2.6,0,5.93,5.2,6,base);
      box(x+s*.035,.35,0,5.938,.7,6.23,stone);
      box(x+s*.035,4.84,0,5.94,.27,6.21,shade(stone,13));
      box(x+s*.035,5.09,0,5.94,.23,6.35,dark);
      for(const f of signs){
        for(let i=0;i<9;i++) {
          // Two alternating courses at the openings.
          face(s*(3.31+i%2*.12),.27+i*.535,f*3.121,.62+i%2*.24,.512,shade(stone,(i%4)*8-12));
          face(x,1.04+i*.386,f*3.012,5.8,.027,shade(base,-19));
        }
        for(const dx of [-2.65,2.65])box(x+dx,2.78,f*3.13,.34,4.98,.275,timber);
        if(f===1) {
          banner(x,4.61,3.21,1.03,2.72,cloth);
          pendant(x-s*1.92,4.68,3.27,1.38);
        }
      }
      box(s*3.052,2.485,1.5,.076,4.97,2.87,wood);
      for(let i=0;i<4;i++)box(s*3.014,.57+1.2*i,1.5,.028,.144,2.78,ink);
    }
    box(0,5.17,0,18.37,.322,6.44,timber);
    box(0,5.36,0,18.56,.109,6.56,trim);
    box(0,5.995,0,14.44,1.29,4.95,plaster);
    for(const f of signs){
      box(0,6.47,f*2.91,17.67,.25,.33,timber);
      for(let j=-3;j<=3;j++){
        const x=j*2.53;
        box(x,5.992,2.89*f,.235,1.24,.24,timber);
        if(j<3)face(x+1.26,5.976,2.491*f,1.81,.89,dark);
        if(f===1 && j%2===0) bracket(x,6.409,2.98,1);
      }
      box(0,5.609,3.067*f,16.78,.135,.13,timber);
    }
    box(0,5.86,3.31,3.9,.865,.12,trim);
    face(0,5.86,3.386,3.72,.723,'#253c3a');
    for(let i=-1;i<=1;i++) {
      const x=i*.84;
      q([x-.24,5.86,3.39],[x,5.63,3.39],[x+.24,5.86,3.39],[x,6.09,3.39],trim);
      face(x,5.86,3.398,.198,.198,'#253c3a');
    }
    roof(6.82,9.71,3.85,1.43,5.46,1);
    box(0,7.91,0,12.78,1.64,4.68,timber);
    for(const f of signs){
      box(0,8.54,2.42*f,13.51,.28,.31,wood);
      for(let i=-3;i<=3;i++)face(i*1.78,8.065,f*2.359,1.39,.792,ink);
      box(0,8.017,f*2.389,12.75,.059,.08,trim);
    }
    roof(8.68,7.62,3.26,1.23,4.53,1);
  } else if(type==='pagoda') {
    const tower=early || era==='han';
    box(0,.18,0,6.44,.36,6.44,stone);
    box(0,.496,0,5.98,.277,5.98,shade(stone,20));
    for(let j=0;j<5;j++){
      const a=2.56-j*.29, y=.635+3.66*j;
      box(0,y+1.312,0,a*2,2.624,a*2,tower?wood:plaster);
      box(0,y+2.325,0,2*a+.195,.32,2*a+.195,timber);
      box(0,y+2.55,0,2*a+.68,.15,2*a+.68,tower?wood:trim);
      for(const sx of signs)for(const sz of signs)box(sx*a,y+1.18,sz*a,.202,2.36,.202,timber);
      for(let s=0;s<4;s++){
        const to=(u,h,b=.012)=>s===0?[u,y+h,a+b]:s===1?[a+b,y+h,-u]:s===2?[-u,y+h,-a-b]:[-a-b,y+h,u];
        const rect=(u,v,b,t,col,o=.012)=>q(to(u,b,o),to(v,b,o),to(v,t,o),to(u,t,o),col);
        for(let k=-1;k<=1;k++){
          const x=.64*a*k, w=.178*a;
          const sill=k===0&&j===0?0:.66;
          rect(x-w,x+w,sill,1.83,dark);
          if(!tower) tri(to(x-w,1.83),to(x+w,1.83),to(x,2.071),dark);
          rect(x-.038,x+.038,sill,1.83,wood,.026);
          rect(x-w,x+w,1.37,1.442,wood,.026);
        }
      }
      roof(y+2.72,a+1.36,a+1.36,1.49,0,0,shade(tile,j%2?5:0));
    }
    if(tower) {
      box(0,20.46,0,.14,2.91,.14,dark);
      for(const s of signs)tri([0,21.91,0],[s*1.36,21.47,.23],[0,21,0],cloth);
    } else {
      lathe(0,19.43,0,[[0,.195],[.4,.39],[.74,.25],[.77,.126],[2.51,.031]],trim);
      for(let i=0;i<5;i++)lathe(0,20.25+i*.236,0,[[0,.436-i*.058],[.096,.27-i*.042]],trim,8,false);
      lathe(0,21.44,0,[[0,.08],[.21,.152],[.56,.009]],sun);
    }
  } else if(type==='wall'){
    box(0,1.36,0,6,2.72,.48,plaster);
    box(0,.251,0,5.996,.502,.56,stone);
    box(0,2.63,0,6,.124,.54,shade(earth,-48));
    for(const s of signs){
      for(let i=0;i<8;i++)face(-2.625+.75*i,.251,s*.283,.719,.433,shade(stone,Math.floor(rnd()*24)-12));
      box(0,2.81,.172*s,6,.117,.425,tile,.47*s,0,0);
      for(let i=0;i<22;i++)box(-2.866+i*.273,2.853,.164*s,.058,.079,.427,shade(tile,14),.47*s,0,0);
    }
    box(0,2.949,0,6,.102,.163,shade(tile,-14));
    box(-2.72,1.374,0,.392,2.735,.625,shade(plaster,-22));
  } else if(type==='well') {
    const n=12;
    for(let k=0;k<3;k++)for(let i=0;i<n;i++){
      const a=(i+k*.5)*tau/n, r=.844;
      box(Math.sin(a)*r,.156+k*.285,Math.cos(a)*r,.44,.276,.287,shade(stone,Math.floor(rnd()*33)-12),0,a,0);
    }
    lathe(0,.194,0,[[0,.75],[.024,.75]],'#285359',12);
    for (const s of signs) {
      box(.846*s,1.43,0,.137,2.86,.156,wood);
      beam([.846*s,2.029,0],[.846*s,2.485,.47],.105,bark);
      beam([.846*s,2.029,0],[.846*s,2.485,-.47],.105,bark);
    }
    box(0,2.44,0,2.28,.136,.201,bark);
    box(0,1.91,0,2.27,.121,.123,bark);
    box(0,1.91,0,.41,.21,.21,wood,.35,0,0);
    box(1.13,1.789,0,.068,.37,.069,bark);
    box(1.213,1.61,0,.26,.072,.075,bark);
    box(.031,1.568,.12,.025,.692,.025,'#c1a56f');
    lathe(.031,.952,.12,[[0,.139],[.271,.202],[.308,.208,dark]],wood,8,false);
    roof(2.58,1.29,.79,.476,.67,0);
  } else if(type==='stall'){
    goods(0,.37,2.76);
    canopy(0,2.79,-.966,2.98,1.99);
    for(const s of signs)box(s*1.41,1.39,-.962,.09,2.78,.086,wood);
    box(0,2.755,-.96,3.11,.104,.072,dark);
    box(0,2.454,-.96,2.84,.082,.061,wood);
    for(let i=0;i<4;i++){
      const x=-1.07+.71*i;
      box(x,1.983,-.925,.59,.926,.068,pick([cloth,linen,earth,trim]));
    }
    pendant(-1.138,2.401,.978,.72);
  } else if(type==='boat') {
    // Open hull, rising prow and stern. Local waterline is at y=0.
    const sections=[[-4,.09,.941],[-3.52,.86,.681],[-2.56,1.31,.502],[-1.07,1.46,.478],[1.5,1.38,.513],[2.84,1.14,.63],[3.64,.57,.94],[4,.043,1.24]];
    const rail=(s,i,h)=>{const [z,w,y]=sections[i]; return [s*w*(.56+h*.44),-.14+(y+.14)*h,z]};
    for(const i of [0,sections.length-1]) q(rail(-1,i,0),rail(1,i,0),rail(1,i,1),rail(-1,i,1),wood);
    for(let i=1;i<sections.length;i++){
      for(const s of signs){
        for(let k=0;k<3;k++){
          const l=k/3,h=(k+1)/3;
          q(rail(s,i-1,l),rail(s,i-1,h),rail(s,i,h),rail(s,i,l),[dark,wood,bark][k]);
        }
        beam(rail(s,i-1,1),rail(s,i,1),.103,shade(wood,22));
      }
      q(rail(-1,i-1,.24),rail(-1,i,.24),rail(1,i,.24),rail(1,i-1,.24),wood);
    }
    for(const z of [-2.42,-1.39,-.31,.87,1.84,2.58])box(0,.358,z,Math.abs(z)>2?2.16:2.49,.087,.343,shade(wood,18));
    const arch=(j,z)=>[1.215*Math.cos(pi*j/9),.47+1.484*Math.sin(pi*j/9),z];
    for(let j=0;j<9;j++){
      q(arch(j,-2.34),arch(j+1,-2.34),arch(j+1,.27),arch(j,.27),shade('#b69056',(j%3)*6));
      for(const z of [-2.34,-1.1,.27])beam(arch(j,z),arch(j+1,z),.055,bark);
    }
    beam([-.95,.34,-2.31],[-1.59,.13,-4.38],.082,wood);
    box(0,1.572,2.52,.074,2.95,.076,bark);
    banner(.39,2.98,2.52,.74,.96,cloth);
    basket(.56,.442,1.85,.31,'#bf9d65');
  } else if(type==='tree'){
    const willow=rnd()<.36, blossom=!willow && (myth || rnd()<.112);
    const leaf=blossom?pick(['#ce7f73','#ddaca0','#d98f8c']):willow?'#809543':pick(['#54744a','#638348','#607447','#718343','#728742','#808c4b']);
    function branch(a,b,r0,r1) {
      tube(ring(...a,r0,7),ring(...b,r1,7),bark,18);
    }
    function crown(x,y,z,r) {
      const m=7,mid=ring(x,y,z,r,m);
      const top=ring(x+.13*r,y+.51*r,z,.656*r,m,0);
      const low=ring(x-.1*r,y-.395*r,z,.754*r,m,0);
      for(const a of [top,mid,low])for(const p of a)p[1]+=(rnd()-.5)*r*.22;
      tube(low,mid,shade(leaf,-14),24);
      tube(mid,top,leaf,34);
      for(let j=0;j<m;j++) {
        const k=(j+1)%m;
        tri(top[j],top[k],[x,y+.75*r,z+.094*r],shade(leaf,8+Math.floor(rnd()*20)));
        tri(low[k],low[j],[x,y-.52*r,z],shade(leaf,-25));
      }
      if(willow) for(let j=0;j<12;j++){
        const a=tau*j/12,len=r*(1.32+rnd()*.69),offset=r*(.66+rnd()*.26);
        const point=(t,delta)=>[x+(offset+Math.sin(t*pi)*.135)*Math.sin(a)+delta,y-t*len,z+(offset+Math.sin(t*pi)*.17)*Math.cos(a)+Math.sin(2*a)*delta];
        const color=shade(leaf,Math.floor(rnd()*33)-13);
        q(point(0,-.082),point(.53,-.077),point(.53,.061),point(0,.093),color);
        tri(point(.53,-.077),point(1,-.037),point(.53,.061),shade(color,7));
      }
    }
    const trunk=[0,0,0],bend=[.12,1.51,-.118],fork=[-.17,2.74,.04],top=[.08,4.83,.126];
    branch(trunk,bend,.309,.225); branch(bend,fork,.225,.169);branch(fork,top,.169,.071);
    for(let i=0;i<7;i++) {
      const a=i*2.4+rnd()*.39, c=Math.cos(a),s=Math.sin(a), r=1.26+rnd()*.64;
      const twig=[c*r*.67,2.85+i*.192,s*r*.69],tip=[c*r,3.43+i*.248,s*r];
      branch(i%2===0?fork:bend,twig,.102,.08);
      branch(twig,tip,.08,.042);
      crown(...tip,1.027+rnd()*.47);
      tri([c*.25+s*.122,.008,s*.25-c*.122],[c*.26,.54,s*.26],[c*.72,.01,s*.72],bark);
    }
    crown(.11,5.06,.143,1.387);
  }
}
