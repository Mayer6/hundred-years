'use strict';
// Detached street props. The local origin is the palm. The lamp and shade
// stay upright as the arm swings. Build once per kind/era/seed and reuse.
//
// After calling humanPose for a visible, non-portrait street resident:
//   if (residentPropAllowed(kind,job,action) && actor.joints) {
//     residentPropPose(actor.joints,kind,job,t,f.stride);
//     const p=residentPropTransform(f,actor.joints,kind,job);
//     out.push({...p,mesh,person:true,radius:kind==='umbrella'?1.8:.7});
//     if(p.light)lights.push(p.light);
//   }
// Do not copy the actor's joints into this separate object. Use one prop
// at a time, outside roofs, doorways and conversations. Skip riders,
// runners, pursuits and active gestures. A .72 m clear radius around the
// canopy avoids overlap with walls. Space neighbouring canopies by 1.3 m.
function residentPropAllowed(kind,job,action='idle'){
  if(action!=='idle'&&action!=='walk'&&!(job==='guard'&&action==='guard'))return false;
  if(job==='guard')return kind==='lantern';
  return (kind==='umbrella'||kind==='lantern')&&
    ['weaver','merchant','scholar','healer','sailor','monk'].includes(job);
}

// Repose only the empty arm, after the ordinary animation has filled the
// palette. The existing bone 14 still holds books, silk, rope or a spear.
// The upper chain inherits breath, pitch, stride, body yaw and actor scale.
function residentPropPose(m,kind,job,time=0,phase=0){
  if(!residentPropAllowed(kind,job))return m;
  const {sin,cos}=Math;
  const h=m[240],b=m[241],s=job==='guard'?-1:1;
  const upper=s>0?4:3,go=m[242],shade=kind==='umbrella';
  const osc=go*sin(phase)+.2*(1-go)*sin(time*2.4),swing=go*cos(phase);
  const pitch=shade? .238+.023*osc:.17+.058*swing;
  const elbow=shade?1.681+.011*swing:1.084+.044*osc;
  const inward=-s*(shade? .262:.093),open=s*(shade? .054:.142);
  // Write a rotation at a bind-space pivot under a column-major parent.
  // Shoulder uses X and Z, forearm uses X and Y.
  function pivot(j,parent,x,y,z,rx,ry,rz){
    const i=j*16,p=parent*16;
    const a=cos(rx),q=sin(rx),c=cos(ry),d=sin(ry),u=cos(rz),v=sin(rz);
    const xx=c*u,xy=d*q-c*v*a,xz=d*a+c*v*q;
    const yx=v,yy=u*a,yz=-u*q;
    const zx=-d*u,zy=c*q+d*v*a,zz=c*a-d*v*q;
    const tx=x-xx*x-xy*y-xz*z,ty=y-yx*x-yy*y-yz*z,tz=z-zx*x-zy*y-zz*z;
    for(let k=0;k<3;k++){
      const A=m[p+k],B=m[p+4+k],C=m[p+8+k];
      m[i+k]=A*xx+B*yx+C*zx;
      m[i+4+k]=A*xy+B*yy+C*zy;
      m[i+8+k]=A*xz+B*yz+C*zz;
      m[i+12+k]=A*tx+B*ty+C*tz+m[p+12+k];
    }
    m[i+3]=m[i+7]=m[i+11]=0;m[i+15]=1;
  }
  pivot(upper,1,s*.207*h*b,1.27*h,0,-pitch,0,open);
  pivot(upper+2,upper,s*.291*h*b,1.056*h,.008*h,-elbow,inward,0);
  // The existing finger shader closes the lower fingers on this side.
  m[9]=s;m[10]=shade? .81:.93;m[11]=0;
  return m;
}

// A small offset from the palm centre places the grip against the curved
// fingers. The palette already includes tall, breadth and lower-body dip.
function residentPropTransform(f,m,kind,job){
  if(!residentPropAllowed(kind,job)||!m)return null;
  const s=job==='guard'?-1:1,h=m[240],b=m[241],i=(s>0?6:5)*16;
  const px=s*.278*h*b,py=.769*h,pz=.042*h;
  const local=k=>m[i+k]*px+m[i+4+k]*py+m[i+8+k]*pz+m[i+12+k];
  const rot=f.rot||0,c=Math.cos(rot),r=Math.sin(rot),X=local(0),Z=local(2);
  const x=f.x+X*c+Z*r,y=(f.y||0)+local(1),z=f.z+Z*c-X*r;
  const result={x,y,z,rot,scale:h};
  if(kind==='lantern')result.light=[x,y-.284*h,z,job==='guard'?1.13:.92,true];
  return result;
}

function buildResidentProp(g,kind,job,era,seed){
  if(kind!=='umbrella'&&kind!=='lantern')return;
  const {sin,cos,PI,hypot}=Math,tau=2*PI;
  const old=[g.material,g.bone,g.uvFace];
  const early=era==='shang'||era==='qin'||era==='han',myth=era==='myth';
  const choice=(seed>>>0)%5;
  const wood=early?'#69492f':'#754127',bamboo='#bb8849',lacquer='#592b26';
  const bronze=early?'#80653b':'#ae7741',brass=early?'#a6874c':'#d1a455';
  const silk=myth?'#467d75':early?'#693a30':era==='ming'?'#85372b':'#97412f';
  const tri=(a,b,c,t)=>g.tri(a,b,c,t);
  const quad=(a,b,c,d,t)=>{tri(a,b,c,t);tri(a,c,d,t)};
  const at=(a,b,t)=>[a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1]),a[2]+t*(b[2]-a[2])];
  // Orient a tapered polygonal tube in any direction. Poles and umbrella
  // ribs stay under the paper instead of intersecting the patterned face.
  function rod(a,b,r,tip,col,n=5,cap=false){
    const dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2];
    const len=hypot(dx,dy,dz),x=dx/len,y=dy/len,z=dz/len;
    const k=hypot(x,z),u=k>1e-8?[z/k,0,-x/k]:[1,0,0];
    const v=[y*u[2],z*u[0]-x*u[2],-y*u[0]];
    const rim=(p,t,r)=>[0,1,2].map(i=>p[i]+r*(u[i]*cos(t)+v[i]*sin(t)));
    let pa=rim(a,0,r),pb=rim(b,0,tip);
    for(let j=1;j<=n;j++){
      const t=tau*j/n,qa=rim(a,t,r),qb=rim(b,t,tip);
      quad(pa,qa,qb,pb,col);
      if(cap){tri(a,qa,pa,col);tri(b,pb,qb,col)}
      pa=qa;pb=qb;
    }
  }
  const ring=(p,r,t)=>[p[0]+r*sin(t),p[1],p[2]+r*cos(t)];
  function band(center,r0,r1,height,n,color){
    const top=[center[0],center[1]+height,center[2]];
    for(let j=0;j<n;j++){
      const a=j*tau/n,b=(j+1)*tau/n;
      quad(ring(center,r0,a),ring(center,r0,b),ring(top,r1,b),ring(top,r1,a),
        typeof color==='function'?color(j):color);
    }
  }
  g.bone=0;g.material=0;g.uvFace=null;
  try{
    if(kind==='umbrella'){
      // Earlier silhouettes use muted woven silk and unpainted ribs.
      // Later panels use oiled paper with two dyed edge bands and blossoms.
      const papers=early?['#928254','#9f7547','#777558','#af9266','#84633c']:
        myth?['#247776','#783e69','#497b80','#946355','#865887']:
        ['#ac4935','#c59d5e','#8d4437','#47756f','#bb6c3e'];
      const pale=early?['#9e8e61','#ab8054','#858765','#b89b71','#976f49']:
        myth?['#388c87','#894e7a','#548d94','#a9796b','#98679e']:
        ['#ba553e','#d2aa6e','#9a5042','#54847b','#c87a48'];
      const n=early?16:20,N=n*2,R=early? .575:.608;
      const hub=[-.128,.887,-.203],pole=t=>[hub[0]*t,hub[1]*t,hub[2]*t];
      const levels=[0,.13,.4,.641,.833,.856,.941,.963,1];
      const rise=t=>hub[1]-.047*t-.132*t*t;
      const pos=(j,t)=>{
        const a=j*tau/N,flute=(j&1)?1:0,r=R*t*(1-.009*flute);
        return [hub[0]+r*sin(a),rise(t)-flute*(.006*t+.014*t*t),hub[2]+r*cos(a)];
      };
      rod(pole(-.119),pole(1.032),.0122,.0092,wood,9,true);
      rod(pole(-.116),pole(.064),.017,.0141,lacquer,9,true);
      for(let j=0;j<3;j++)rod(pole(-.1+j*.016),pole(-.094+j*.016),.0178,.0178,bamboo,8);
      rod(pole(.714),pole(.778),.018,.021,bamboo,8,true);
      g.material=6;
      for(let j=0;j<N;j++){
        const base=(j>>1)%2?papers[choice]:pale[choice];
        for(let k=1;k<levels.length;k++){
          const t0=levels[k-1],t1=levels[k];
          const tint=k===5?brass:k===7?lacquer:k===8?silk:base;
          const a=pos(j,t0),b=pos(j,t1),c=pos(j+1,t1),d=pos(j+1,t0);
          if(k===1)tri(a,b,c,tint);
          else quad(a,b,c,d,tint);
        }
        const a=pos(j,1),b=pos(j+1,1);
        quad(a,b,[b[0],b[1]-.009,b[2]],[a[0],a[1]-.009,a[2]],lacquer);
      }
      g.material=0;
      for(let i=0;i<n;i++){
        const j=2*i,point=t=>{const p=pos(j,t);p[1]-=.007;return p};
        const a=point(.4),b=point(.833),tip=point(1.013);
        rod(point(.012),a,.005,.0041,bamboo,4);
        rod(a,b,.0041,.0033,bamboo,4);
        rod(b,tip,.0033,.0031,wood,4,true);
        rod(pole(.756),point(.519),.0041,.0037,bamboo,4);
        if(i%2===0)rod(point(.976),tip,.0041,.0042,brass,4);
      }
      // A paper motif is interpolated directly inside its canopy triangle.
      // Its height follows that exact triangle even on a scalloped panel.
      if(!early){
        g.material=6;
        const pearl=choice===1?'#963e39':'#e6c58b';
        for(let i=choice%2;i<n;i+=2){
          const a=pos(2*i,.641),b=pos(2*i,.833),c=pos(2*i+1,.833);
          const local=(u,v)=>[0,1,2].map(j=>a[j]*(1-u-v)+b[j]*u+c[j]*v+(j===1? .00135:0));
          const point=(u,v,r,t)=>local(u+r*cos(t),v+r*sin(t));
          for(let k=0;k<5;k++){
            const t=tau*k/5;
            quad(point(.315,.282,.023,t),point(.315,.282,.094,t-.61),
              point(.315,.282,.151,t),point(.315,.282,.094,t+.61),pearl);
          }
        }
      }
      g.material=5;
      rod(pole(.974),pole(.997),.031,.032,bronze,10);
      rod(pole(1.001),pole(1.029),.036,.015,brass,12,true);
      rod(pole(1.028),pole(1.049),.012,.005,bronze,8,true);
    }else{
      // An overhead bail leaves the horizontal grip open to the fingers.
      const n=early?6:era==='ming'?10:8,r=early? .08:.091;
      const atY=y=>[0,y,0],center=-.284;
      const point=(j,y,scale=1)=>ring(atY(y),r*scale,tau*j/n);
      const iron=early?'#55462c':'#673127';
      const light=early?'#ffb24b':myth?'#ffd767':'#ffcb62';
      const warm=early?'#ffa344':'#ffae44';
      const edge=early?'#b27532':myth?'#ba8065':'#d87832';
      rod([-.061,0,0],[.061,0,0],.009,.009,wood,7,true);
      g.material=5;
      for(const side of [-1,1]){
        const handle=[[side*.047,0,0],[side*.068,-.016,0],[side*.084,-.068,0],
          [side*.086,-.119,0],[side*r*.85,-.173,0]];
        for(let i=0;i<handle.length-1;i++)rod(handle[i],handle[i+1],.0035,.0035,bronze);
        rod([side*.042,0,0],[side*.051,0,0],.0106,.0106,brass,7);
      }
      // Vented bronze cap, pale horn or silk panels and lacquered rails.
      const tiers=[[-.407,.67,.86,.012,iron],[-.395,.86,1.04,.01,brass],
        [-.385,1.04,1.04,.012,iron],[-.373,1.04,1,.008,bronze],
        [-.203,1,1.03,.011,bronze],[-.192,1.03,1.093,.011,iron],
        [-.181,1.093,1.09,.005,brass],[-.176,1.09,.55,.035,bronze],
        [-.141,.55,.48,.008,iron],[-.117,.53,.19,.014,bronze]];
      for(const [y,a,b,height,col] of tiers)band(atY(y),r*a,r*b,height,n,col);
      rod(atY(-.409),atY(-.404),r*.676,r*.68,bronze,n,true);
      // The hood is closed above and emits through the vented skirt.
      rod(atY(-.107),atY(-.102),r*.193,r*.159,brass,n,true);
      rod(atY(-.139),atY(-.115),r*.31,r*.31,'#ce733c',n,true);
      for(let j=0;j<n;j++){
        rod(point(j,-.133,.47),point(j,-.117,.496),.0039,.0037,iron,4);
        rod(point(j,-.368,1.015),point(j,-.191,1.015),.0047,.0047,iron,5);
        rod(point(j,-.365,1.021),point(j,-.349,1.021),.0053,.0053,brass,5);
        rod(point(j,-.219,1.021),point(j,-.198,1.021),.0053,.0053,brass,5);
      }
      g.material=6;
      for(const [lo,hi,col] of [[-.365,-.345,edge],[-.345,-.321,warm],[-.321,-.244,light],[-.244,-.222,warm],[-.222,-.203,edge]]){
        band(atY(lo),r,r,hi-lo,n,col);
      }
      g.material=5;
      for(let j=0;j<n;j++){
        const pin=(u,y)=>{
          const p=at(point(j,y),point(j+1,y),u);
          return [p[0]*1.008,p[1],p[2]*1.008];
        };
        for(const sign of [-1,1]){
          const y=center+sign*.082;
          const a=pin(.11,y),b=pin(.5,y-sign*.022),c=pin(.89,y);
          rod(a,b,.00178,.00178,bronze,4);rod(b,c,.00178,.00178,bronze,4);
        }
        if(early||job==='guard'){
          rod(pin(.12,-.348),pin(.88,-.219),.0017,.0017,iron,4);
          rod(pin(.88,-.348),pin(.12,-.219),.0017,.0017,iron,4);
        }else{
          const a=pin(.5,center+.033),b=pin(.788,center),c=pin(.5,center-.033),d=pin(.212,center);
          rod(a,b,.00162,.00162,bronze,4);rod(b,c,.00162,.00162,bronze,4);
          rod(c,d,.00162,.00162,bronze,4);rod(d,a,.00162,.00162,bronze,4);
        }
      }
      rod(atY(-.419),atY(-.402),.011,.014,brass,7,true);
      if(!early){
        g.material=6;
        rod(atY(-.444),atY(-.415),.004,.004,silk,6);
        rod(atY(-.453),atY(-.439),.008,.009,silk,7,true);
        const t=(seed>>>0)%13;
        for(let i=0;i<7;i++){
          const a=t+i*tau/7;
          rod([.005*sin(a),-.448,.005*cos(a)],[.012*sin(a),-.506+.005*sin(2*a),.012*cos(a)],.00187,.002,silk,4);
        }
      }
    }
  }finally{
    [g.material,g.bone,g.uvFace]=old;
  }
}
