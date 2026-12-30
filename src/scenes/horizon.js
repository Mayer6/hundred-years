'use strict';
// A camera-relative far field. The valley itself and all traversable landmarks
// use world coordinates. The distant landforms are scenery, not a collision wall.
function buildHorizon(g,era,seed) {
  const {PI,sin,cos,floor,abs,max,min,pow,hypot}=Math,tau=2*PI;
  const rand=rng(hash(seed,84047)),myth=era==='myth';
  const lerp=(a,b,t)=>a+(b-a)*t, sat=x=>min(1,max(0,x));
  const mix=(a,b,t)=>a.map((x,i)=>lerp(x,b[i],t));
  const polar=(a,r,y)=>[sin(a)*r,y,cos(a)*r];
  const tint=(hex,v)=>{
    const n=parseInt(hex.slice(1),16);
    return '#'+[16,8,0].map(k=>min(255,max(0,((n>>k)&255)+Math.round(v))).toString(16).padStart(2,'0')).join('');
  };
  // All octaves wrap at one revolution, including normals and trees at the seam.
  function noise(n){
    const v=Array.from({length:n},()=>rand()*2-1);
    return u=>{
      const x=(u-floor(u))*n,i=floor(x)%n,t=x-floor(x);
      return lerp(v[i],v[(i+1)%n],t*t*(3-2*t));
    };
  }
  const phase=(rand()-.5)*.62;
  const mesa=noise(8),fold=noise(21);
  const N=336;
  // Layer profiles deliberately alternate between long, low valleys and clusters
  // of steep spurs. The northern view has a low break in the first two ridges.
  for(let layer=0;layer<3;layer++){
    const col=myth?['#407463','#456771','#464e70'][layer]:['#526f4b','#40665c','#355366'][layer];
    const spruce=myth?'#295b58':['#395b3c','#294e45','#34535a'][layer];
    const height=[9.6,23.4,41.7][layer]*(myth?1.19:1);
    const base=[106,134,167][layer], span=[39,55,71][layer];
    const coarse=noise(7+layer),vein=noise(22+layer*2),crag=noise(55+layer*5),
      fracture=noise(124),grain=noise(281),grove=noise(37),strata=noise(9);
    const rows=[], normals=[];
    const levels=[0,.225,.49,.72,.91,1];
    for(let j=0;j<levels.length;j++){
      const row=[],t=levels[j];
      for(let i=0;i<N;i++){
        const u=i/N, a=tau*u;
        const breakThrough=.5+.5*sin(a*2.0+.793*layer+phase);
        const lobe=pow(.5+.5*cos(a*3+phase+layer*1.257),1.6);
        const density=.35+.19*breakThrough+.34*lobe+.184*mesa(u)+.127*coarse(u);
        const k=u+.013*(1-t)*strata(u);
        const teeth=.117*vein(k)+.087*crag(k)+.064*fracture(k)+.034*grain(k);
        const ridge=(.127+sat(density+teeth+.094*lobe))*height;
        const edge=base+8*coarse(u)+5.12*fold(u)+2*crag(u);
        const r=edge+span*t*(1+.118*vein(u)+.066*fold(u));
        const h=ridge*pow(t,1.03+layer*.451)+height*t*(1-t)*(.32*vein(k)+.26*fold(k)-.13*crag(k))-.54*(1-t);
        row.push(polar(a,r,h));
      }
      rows.push(row);
    }
    for(let j=0;j<rows.length;j++){
      const row=rows[j],prev=rows[max(0,j-1)],next=rows[min(j+1,rows.length-1)];
      normals.push(row.map((p,i)=>unit(cross(vec(next[i],prev[i]),vec(row[(i+1)%N],row[(i+N-1)%N])))));
    }
    for(let j=0;j<rows.length-1;j++){
      const nr=normals[j],ns=normals[j+1],r=rows[j],s=rows[j+1];
      for(let i=0;i<N;i++){
        const k=(i+1)%N,u=i/N;
        const glow=3.5*grain(u)+5.6*fold(u)+6.7*grove(u)+3.6*strata(u)-1.78*j;
        const c=tint(col,glow);
        g.smoothTri(r[i],s[i],s[k],c,nr[i],ns[i],ns[k]);
        g.smoothTri(r[i],s[k],r[k],tint(col,glow+1.6*crag(u)),nr[i],ns[k],nr[k]);
      }
    }
    if(layer===2)continue;
    // Small triangular fans at right angles to the line of sight make irregular
    // clusters of overlapping trees without requiring dozens of mesh draws.
    const num=layer===0?1130:640;
    for(let j=0;j<num;j++){
      const u=(j+.87*rand())/num,a=tau*u, i=floor(u*N),k=(i+1)%N;
      const concentration=sat(.59+grove(u)*.74+.31*vein(u)-.144*layer);
      if(rand()>concentration)continue;
      const level=rand()<.69?5:3+floor(rand()*2);
      const p=mix(rows[level][i],rows[level][k],u*N-i);
      const h=(1.4+rand()*2.47)*(.65+.45*concentration)*(level===5?1:.74);
      const y=p[1]-.26,w=h*(.192+rand()*.23),delta=(rand()-.5)*.39;
      const right=cos(a),forward=sin(a),c=tint(spruce,rand()*24-8);
      const point=(v,b,z=0)=>[p[0]+w*v*right+z*forward,y+h*b,p[2]-w*v*forward+z*right];
      const top=point(delta,1),left=point(-1,.12),middle=point(.013,.27,-.16),edge=point(1,.176);
      const flare=rand()<.206;
      if(flare){
        const t1=point(-.86,.68),t2=point(.91,.73);
        g.tri(left,t1,middle,c);g.tri(t1,top,middle,tint(c,5));
        g.tri(middle,top,t2,c);g.tri(middle,t2,edge,tint(c,9));
      }else{
        g.tri(left,top,middle,c);g.tri(top,edge,middle,tint(c,8));
        const b=point(delta*.66,.787),l=point(-1.09,.02),r=point(1.06,.02);
        g.tri(l,b,r,tint(c,-4));
      }
      g.tri(point(-.19,-.088),point(.047,.47),point(.18,-.088),c);
    }
  }
  // Several asymmetric skeins. Slight bank and varying wing flex break repetition.
  for(let flock=0;flock<4;flock++){
    const azimuth=PI*.89+flock*1.57+phase*.28, distance=78+rand()*19;
    const y=distance*(.258+rand()*.085),total=5+floor(rand()*6);
    for(let j=0;j<total;j++){
      const index=j%2?-j:j;
      const a=azimuth+index*.022+rand()*.009, lift=y+rand()*1.1-.47*j;
      const r=distance+rand()*2.4,bank=(rand()-.5)*.213;
      const point=(v,h,d)=>[sin(a)*(r+d)+cos(a)*v,lift+h+bank*v,cos(a)*(r+d)-sin(a)*v];
      const wing=rand()*.421-.11,span=.62+rand()*.434;
      for(const side of [-1,1]){
        const root=point(0,0,-.22),back=point(0,-.083,.173);
        const joint=point(side*.49*span,wing+.14,.033),tip=point(side*span,wing*.86,.194);
        const inboard=point(side*.55*span,wing-.001,.083);
        g.tri(root,joint,back,'#3d4b49');g.tri(back,joint,inboard,'#464d49');g.tri(joint,tip,inboard,'#384344');
      }
    }
  }
}
