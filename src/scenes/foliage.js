'use strict';
// Matched close-up tree meshes. "seed" is the valley seed, index the same k as str('tree', k).
function buildFoliage(g,era,index,seed){
  const {sin,cos,PI,sqrt}=Math,T=2*PI;
  let key=1779033703;
  for(const c of String(seed+index))key=Math.imul(key^c.charCodeAt(0),3432918353);
  const step=k=>(Math.imul(k,1664525)+1013904223)>>>0;
  const random=()=>((key=step(key))/4294967296);
  const skip=n=>{while(n-->0)random()};
  const pick=a=>a[Math.floor(random()*a.length)];
  // Preserve the coarse tree's entropy stream. Detail uses its own PRNG below.
  skip(3);
  const willow=random()<.36, blossom=!willow&&(era==='myth'||random()<.112);
  const leaf=blossom?pick(['#ce7f73','#ddaca0','#d98f8c']):willow?'#809543':pick(['#54744a','#638348','#607447','#718343','#728742','#808c4b']);
  const bark='#68452e', stick='#573c29';
  let dkey=key^1799231;
  const fine=()=>((dkey=step(dkey))/4294967296);
  const shade=(col,v)=>'#'+[16,8,0].map(i=>Math.max(0,Math.min(255,((parseInt(col.slice(1),16)>>i)&255)+Math.round(v))).toString(16).padStart(2,'0')).join('');
  const fac=(a,t)=>[a[0]*t,a[1]*t,a[2]*t];
  const plus=(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]];
  const along=(a,b,t)=>plus(fac(a,1-t),fac(b,t));
  const lift=(a,t,r,h)=>[a[0]+cos(t)*r,a[1]+h,a[2]+sin(t)*r];
  const tri=(a,b,c,col)=>g.tri(a,b,c,col);
  const smooth=(a,b,c,col,u,v,w)=>g.smoothTri(a,b,c,col,u,v,w);
  // Parallel rings with a branch-local basis also work for nearly horizontal forks.
  function limb(points,rs,n,base,ridges=false){
    const axis=unit(vec(points.at(-1),points[0]));
    const right=unit(cross(axis,Math.abs(axis[1])>.95?[0,0,1]:[0,1,0])),back=cross(axis,right);
    const colors=[],jitter=[];
    for(let i=0;i<n;i++){
      colors.push(shade(base,(fine()-.55)*26));
      jitter.push(.905+fine()*.156);
    }
    let previous=null;
    for(let j=0;j<points.length;j++){
      const ring=[],normals=[];
      for(let i=0;i<n;i++){
        const a=i*T/n+.073*j;
        const v=plus(fac(right,cos(a)),fac(back,sin(a)));
        ring.push(plus(points[j],fac(v,jitter[i]*rs[j])));
        normals.push(v);
      }
      if(previous)for(let i=0;i<n;i++){
        const k=(i+1)%n,col=colors[i];
        const a=previous.ring[i],b=previous.ring[k],c=ring[k],d=ring[i];
        smooth(a,b,c,col,previous.normals[i],previous.normals[k],normals[k]);
        smooth(a,c,d,col,previous.normals[i],normals[k],normals[i]);
        if(ridges){
          const p=(u,v)=>plus(along(along(a,b,u),along(d,c,u),v),fac(normals[i],.006));
          const f=.1+fine()*.57;
          tri(p(f,0),p(f+.176,.22),p(f+.09,.89),shade(col,-19));
          tri(p(f,.258),p(f+.056,.48),p(f-.044,.98),shade(col,14));
        }
      }
      previous={ring,normals};
    }
  }
  // A folded blade whose two faces differ slightly in colour. Lit from either side.
  function blade(root,a,len,width,dy,col){
    const mid=lift(root,a,len*.53,dy*.42+len*.135),tip=lift(root,a,len,dy);
    const b=lift(mid,a+PI*.5,width,len*.059),c=lift(mid,a-PI*.5,width,-len*.063);
    tri(root,b,tip,col);
    tri(root,tip,c,shade(col,-7));
  }
  function spray(o,r,a,tint){
    const n=6, ring=[], top=[],normals=[];
    const c=shade(leaf,tint),low=[o[0]-.09*r,o[1]-.378*r,o[2]],high=[o[0]+.14*r,o[1]+.618*r,o[2]];
    for(let i=0;i<n;i++){
      const t=T*i/n+a;
      ring.push(lift(o,t,r*(.72+.22*fine()),r*(fine()-.55)*.21));
      top.push(lift(o,t+.27,.52*r,r*(.29+.14*fine())));
      normals.push([cos(t),0,sin(t)]);
    }
    for(let i=0;i<n;i++){
      const k=(i+1)%n,u=normals[i],v=normals[k],w=unit(plus(u,[0,1,0])),e=unit(plus(v,[0,1,0]));
      smooth(ring[i],ring[k],low,shade(c,-23),u,v,[0,-1,0]);
      const col=shade(c,(fine()-.67)*17);
      smooth(ring[i],top[i],top[k],col,u,w,e);
      smooth(ring[i],top[k],ring[k],col,u,e,v);
      smooth(top[i],high,top[k],shade(c,15),w,[0,1,0],e);
    }
    const leaves=willow?18:33;
    for(let j=0;j<leaves;j++){
      const t=j*2.39996+a, dy=2*(j+.39)/leaves-1, u=sqrt(1-dy*dy);
      const p=lift(o,t,r*.58*u,r*(.11+.403*dy));
      const hue=tint+dy*17+fine()*37-15;
      blade(p,t+fine()*.64-.32,r*(.271+fine()*.374)*(.57+.43*u),
        r*(.085+fine()*.084),r*(dy*.36+(fine()-.5)*.335),shade(leaf,hue));
    }
  }
  function crown(center,r,phase){
    const nodes=[];
    for(let j=0;j<4;j++){
      const a=phase+j*T/4+.33*fine();
      const o=lift(center,a,(.391+fine()*.112)*r,(j%2?.205:-.134)*r);
      const size=r*(.494+fine()*.17);
      const mid=lift(center,a+.176,r*.225,-r*.156);
      limb([center,mid,o],[.036,.025,.009],3,stick);
      spray(o,size,a,j%2?7:-4);
      nodes.push(o);
    }
    if(!willow)return;
    for(let i=0;i<9;i++){
      const j=i%4,a=phase+j*T/4+fine()*1.66-.8, len=r*(1.19+fine()*.78);
      const origin=lift(nodes[j],a,.263*r,.055);
      const strand=t=>lift(origin,a+.134*t,.24*sin(t*PI)+.091*t,-len*t);
      const c=shade(leaf,22*fine()-9),l=lift(strand(.45),a+PI/2,.025,0);
      tri(origin,l,strand(.45),c);tri(l,strand(1),strand(.45),c);
      for(let j=0;j<6;j++) {
        const t=j*.139+fine()*.07;
        blade(strand(t),a+(j%2?1.51:-1.38),.058+fine()*.127,.036+fine()*.035,-len*(.129+fine()*.082),shade(c,15*fine()));
      }
    }
  }
  const base=[0,.009,0],bend=[.12,1.51,-.118],fork=[-.17,2.74,.04],top=[.08,4.83,.126];
  limb([base,[.041,.512,-.067],bend,fork,[-.073,3.41,.143],top],[.329,.251,.225,.169,.129,.067],11,bark,true);
  skip(21); // coarse stem has three seven-sided segments
  for(let i=0;i<7;i++){
    const a=i*2.4+random()*.39,c=cos(a),s=sin(a),radius=1.26+random()*.64;
    const elbow=[c*radius*.67,2.85+i*.192,s*radius*.69],tip=[c*radius,3.43+i*.248,s*radius];
    const start=i%2?bend:fork, joint=lift(along(start,elbow,.483),a+PI/2,.121+.024*i,.117);
    limb([start,joint,elbow,tip],[.119,.099,.075,.032],6,bark);
    const root=lift(base,a,.092,.363),toe=lift(base,a,.776,-.018);
    limb([root,lift(base,a,.327,.118),toe],[.125,.118,.019],4,stick);
    skip(14); // two seven-sided coarse branches
    crown(tip,1.027+random()*.47,a);
    skip(42+(willow?36:0)); // coarse crown perturbations, bands, cap and hanging sprigs
  }
  crown([.11,5.06,.143],1.387,.43);
}
