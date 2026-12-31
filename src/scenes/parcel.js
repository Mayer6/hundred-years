'use strict';
// The pursued resident carries a crimson bolt of patterned silk. Instantiate
// at the actor's origin and reuse their pose palette and model transform.
// Human bind space is +Y up, +Z forward. The roll sits behind the shoulders.
function buildParcel(g,job,era,seed){
  if(job==='child'||job==='guard')return;
  const {tall,breadth}=portraitTraits(job,seed,era);
  const savedBone=g.bone||0,savedMaterial=g.material||0,savedUV=g.uvFace||null;
  g.bone=1;g.uvFace=null;g.material=6;
  const {sin,cos,PI,hypot,abs,min,max}=Math,tau=2*PI;
  const silk='#ad172c',wine='#741727',red='#c62e3b',shadow='#57151f';
  const gold='#ebc475',pale='#ffe1a0',saffron='#bd8847',core='#763b25';
  const rope='#ce9c57',cord='#96572e',leather='#623729';
  const mix=(a,b,t)=>a+t*(b-a);
  const point=(x,y,z)=>[x*breadth*tall,y*tall,z*tall];
  const add=(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]];
  const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
  const mul=(a,t)=>[a[0]*t,a[1]*t,a[2]*t];
  const unit=a=>mul(a,1/(hypot(...a)||1));
  const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const angle=.49,dx=cos(angle),dy=sin(angle),height=1.231;
  const base=(u,v,z)=>point(dx*u-dy*v,height+dy*u+dx*v,-.209-z);
  const at=(u,a,r)=>base(u,r*sin(a),r*cos(a));
  const N=24;
  function round(rows,segments=N){
    // Profiles are ordered from one end of the bolt to the other.
    const loops=rows.map(([u,r])=>Array.from({length:segments},(_,i)=>at(u,tau*i/segments,r)));
    for(let j=1;j<loops.length;j++){
      const a=loops[j-1],b=loops[j],col=rows[j-1][2];
      for(let k=0;k<segments;k++){
        const h=(k+1)%segments;
        const c=typeof col==='function'?col(k):col;
        if(!g.smoothTri||rows[j][0]===rows[j-1][0]){
          g.quad(a[k],a[h],b[h],b[k],c);
        }else{
          const normal=i=>{
            const angle=tau*i/segments;
            return unit([-dy*sin(angle)/breadth,dx*sin(angle),-cos(angle)]);
          };
          const q=normal(k),r=normal(h);
          g.smoothTri(a[k],a[h],b[h],c,q,r,r);
          g.smoothTri(a[k],b[h],b[k],c,q,r,q);
        }
      }
    }
  }
  const redFace=i=>i%6===2?'#b61d30':i%6===3?'#a7172b':silk;
  round([[-.272,.078,shadow],[-.269,.084,red],[-.265,.086,pale],[-.259,.086,wine],
    [-.252,.086,gold],[-.231,.086,wine],[-.226,.086,pale],[-.222,.086,silk],
    [-.169,.085,silk],[-.147,.079,redFace],[-.135,.085,redFace],[0,.087,redFace],
    [.135,.085,redFace],[.147,.079,silk],[.169,.085,silk],[.222,.086,pale],
    [.226,.086,wine],[.231,.086,gold],[.252,.086,wine],[.259,.086,pale],
    [.265,.086,red],[.269,.084,shadow],[.272,.078,shadow]]);
  for(const sign of [-1,1]){
    // A spiralling selvedge and projecting lacquered core distinguish the
    // cut ends from a solid staff, even from a side street.
    const end=sign*.272;
    const face=[[end,.078,red],[end,.071,pale],[end,.068,silk],[end,.022,wine],[end,.017,core]];
    round(sign<0?face:face.slice().reverse());
    const lip=(a,k)=>at(end+sign*.00091,a,.021+.048*a/(tau*3)+k);
    for(let j=0;j<54;j++){
      const a=tau*j/18,b=tau*(j+1)/18;
      g.quad(lip(a,0),lip(a,.0029),lip(b,.0029),lip(b,0),j%2?gold:pale);
    }
    g.material=0;
    const pin=[[.27,.019,core],[.282,.018,core],[.285,.021,saffron],[.292,.021,'#4e2d21'],
      [.296,.016,core]].map(([u,r,c])=>[u*sign,r,c]);
    round(sign<0?pin.reverse():pin,10);
    for(let j=0;j<10;j++)g.tri(at(.296*sign,tau*j/10,.016),
      at(.296*sign,tau*(j+1)/10,.016),base(.296*sign,0,0),core);
    g.material=6;
    // Reverse-colour diamonds in the two wide borders.
    for(let k=0;k<N;k++){
      const a=tau*k/N,p=(u,t)=>at(sign*(.2415+u),a+t,.0873);
      g.quad(p(-.008,0),p(0,.105),p(.008,0),p(0,-.105),k%2?wine:silk);
    }
  }
  // The loose end is a short folded section on the underside. It stays
  // clear of the belt during a running lean or a lowered shoulder.
  const flap=(u,v)=>{
    const w=.118+.013*cos(9*u),x=u*.265-.1325+.011*sin(v*PI);
    return base(x,-.037-v*w,.081-.028*v+.004*sin(u*17+2*v));
  };
  for(let j=0;j<5;j++)for(let k=0;k<14;k++){
    const u=k/14,next=(k+1)/14,v=[0,.19,.69,.79,.919,1];
    g.quad(flap(u,v[j]),flap(next,v[j]),flap(next,v[j+1]),flap(u,v[j+1]),
      j===3?(k%2?gold:pale):j===4?wine:k%3===0?'#a2182a':'#971829');
  }
  // Silk motifs lie on the curved cloth. Each lozenge encloses a four- or
  // six-petalled flower, surrounded by smaller staggered shoots.
  const embroidered=(u,a,v=0)=>at(u,a,.0885+v);
  for(const [x,a,r] of [[0,.22,.042],[-.084,.196,.025],[.084,.196,.025],
    [-.043,.884,.017],[.043,.884,.017],[0,1.32,.015]]){
    const stitch=(s,t,v=0)=>embroidered(x+r*s,a+t*r/.087,v);
    const petals=r>.034?6:4;
    for(let k=0;k<petals;k++){
      const theta=k*tau/petals+PI*.5;
      const petal=(v,w)=>stitch(v*cos(theta)-w*sin(theta),v*sin(theta)+w*cos(theta));
      const tip=petal(.94,0),root=petal(.112,0);
      g.quad(root,petal(.56,.22),tip,petal(.56,-.22),k%2?pale:gold);
    }
    g.quad(stitch(-.17,0,.0008),stitch(0,.17,.0008),stitch(.17,0,.0008),stitch(0,-.17,.0008),pale);
    if(r>.021)for(let k=0;k<4;k++){
      const p=(i,f)=>stitch(1.18*f*cos(tau*i/4),1.23*f*sin(tau*i/4));
      g.quad(p(k,1),p(k+1,1),p(k+1,1.073),p(k,1.073),saffron);
    }
  }
  // Sweep a short braided line or tassel along its actual three-dimensional
  // path. Carry the previous cross-section to keep the yarn from twisting.
  function braid(path,width,col,n=5){
    let last,side=[1,0,0];
    for(let j=0;j<path.length;j++){
      const start=path[max(0,j-1)],end=path[min(j+1,path.length-1)];
      const dir=unit(sub(end,start));
      let normal=unit(cross(dir,side));
      if(hypot(...normal)<.01)normal=unit(cross(dir,abs(dir[1])<.85?[0,1,0]:[0,0,1]));
      side=unit(cross(normal,dir));
      const radius=(typeof width==='number'?width:width[j])*tall;
      const ring=Array.from({length:n},(_,i)=>{
        const a=tau*i/n;
        return add(path[j],add(mul(side,radius*cos(a)),mul(normal,radius*sin(a))));
      });
      if(last)for(let k=0;k<n;k++){
        const h=(k+1)%n;
        g.quad(last[k],last[h],ring[h],ring[k],k%3===2&&col===rope?gold:col);
      }
      last=ring;
    }
  }
  g.material=0;
  for(const sign of [-1,1]){
    const x=.151*sign;
    // The load-bearing loops remain visible from the side when the arm
    // swings forward. Both ends run underneath the binding.
    const socket=sign>0?[point(.139,1.349,-.014),point(.161,1.343,-.076),at(x,2.23,.089),at(x,1.75,.087)]:
      [point(-.18,1.066,-.054),point(-.18,1.079,-.103),at(x,-2.48,.087),at(x,-2.031,.087)];
    braid(socket,.0125,leather,6);
    braid(socket.map(q=>add(q,[sign*.009,.003,-.002])),.0047,rope);
    // Two turns are slightly out of parallel and meet under a square knot.
    for(let k=0;k<2;k++){
      const line=[];
      for(let j=0;j<=18;j++){
        const a=j*tau/18;line.push(at(x+(k-.5)*.012+.0028*sin(2*a+.65*k),a,.086));
      }
      braid(line,.0061,k?rope:cord);
    }
    const knot=at(x,-.451,.088);
    const loop=Array.from({length:10},(_,j)=>{
      const t=tau*j/9;
      return add(knot,[sign*.029*(1-cos(t)),.018*sin(t)-.011*(1-cos(t)),-.009*(1-cos(t))]);
    });
    braid(loop,.0049,rope);
    const tail=[knot,add(knot,[.009*sign,-.023,-.007]),add(knot,[.017*sign,-.052,-.013]),
      add(knot,[.016*sign,-.072,-.01]),add(knot,[.023*sign,-.094,-.004])];
    braid(tail,[.005,.004,.006,.008,.011],rope,6);
    g.material=5;
    braid(tail.slice(2,4),[.008,.0093],saffron,6);
    g.material=0;
  }
  // One broad cross-body sling. Its upper turn passes over the wearer's
  // right shoulder, the lower return hooks around the opposite flank.
  const strap=[
    [-.143,1.16,-.198],[-.167,1.115,-.139],[-.188,1.061,-.068],[-.193,1.044,.011],
    [-.171,1.035,.069],[-.13,1.043,.101],[-.061,1.1,.133],[.029,1.184,.146],
    [.083,1.243,.125],[.119,1.305,.091],[.132,1.34,.061],[.129,1.356,.016],
    [.131,1.353,-.029],[.133,1.342,-.08],[.139,1.326,-.142],[.144,1.307,-.2]
  ];
  const band=(i,k)=>{
    const [x,y,z]=strap[i];
    if(i<5)return point(x,y+k,z);
    if(i<9)return point(x+.668*k,y-.749*k,z+.001);
    return point(x+k,y,z);
  };
  const selvedge=[[-.018,leather],[-.014,saffron],[-.011,wine],[.011,saffron],[.014,leather],[.018,leather]];
  for(let k=1;k<selvedge.length;k++)for(let j=1;j<strap.length;j++){
    const [l,col]=selvedge[k-1],[r]=selvedge[k];
    g.quad(band(j-1,l),band(j-1,r),band(j,r),band(j,l),col);
  }
  g.bone=savedBone;g.material=savedMaterial;g.uvFace=savedUV;
}
