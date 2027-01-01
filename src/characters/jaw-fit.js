'use strict';
// Optional local correction for an unusually flat, poorly sampled underside
// of a standing character's chin. The caller keeps the original archive.
// All distances below are relative to measured height or local head width.
// No inference is made from a name, file path, identity or image metadata.
const JawFit=(()=>{
 const {min,max,abs,sqrt,hypot,round,floor,ceil}=Math;
 const finite=Number.isFinite;
 const clamp=(v,a,b)=>max(a,min(b,v));
 function fade(a,b,x){const u=clamp((x-a)/(b-a),0,1);return u*u*(3-2*u)}
 const luma=(r,g,b)=>.27*r+.61*g+.12*b;
 const light=(c,i)=>luma(c[i],c[i+1],c[i+2]);
 const q=(data,f)=>data.length?data[round((data.length-1)*f)]:0;
 const sort=data=>data.sort((a,b)=>a-b);
 const warm=(r,g,b)=>r>g*1.045&&g>b*.996&&r-b>r*.135&&b>r*.28;
 function valid(m){
  const {positions:p,normals:n,colors:c,indices:t,stats:s,atlas:a}=m||{};
  if(!(p instanceof Float32Array)||!(n instanceof Float32Array)||
    !(c instanceof Uint8Array||c instanceof Uint8ClampedArray)||!(t instanceof Uint32Array)||
    !p.length||p.length!==n.length||p.length!==c.length||p.length%3||t.length%3||
    t.length>1920000||p.length>5760000||!finite(s?.height)||!finite(s?.base))
   throw Error('请先载入有效的全身模型。');
  const V=p.length/3;
  for(let i=0;i<t.length;i++)if(t[i]>=V)throw Error('原网格索引无效。');
  for(let i=0;i<p.length;i++)if(!finite(p[i])||!finite(n[i]))throw Error('模型中存在无效顶点或法线。');
  if(!a)return;
  if(!(a.uv instanceof Float32Array)||!(a.indices instanceof Uint32Array)||!(a.source instanceof Uint32Array)||
    !(a.pixels instanceof Uint8Array||a.pixels instanceof Uint8ClampedArray)||a.uv.length!==2*a.source.length||
    a.indices.length!==t.length||a.width!==a.height||![1024,2048].includes(a.width)||a.pixels.length!==4*a.width*a.height)
   throw Error('原模型的贴图或 UV 数据不完整。');
  for(let i=0;i<a.uv.length;i++)if(!(a.uv[i]>=0&&a.uv[i]<=1))throw Error('纹理坐标越界。');
  for(let i=0;i<t.length;i++)if(a.source[a.indices[i]]!==t[i])throw Error('贴图与原网格的顶点不一致。')
 }
 function normal(p,a,b,c,out){
  const x=p[b]-p[a],y=p[b+1]-p[a+1],z=p[b+2]-p[a+2];
  const u=p[c]-p[a],v=p[c+1]-p[a+1],w=p[c+2]-p[a+2];
  const X=out[0]=y*w-z*v,Y=out[1]=z*u-x*w,Z=out[2]=x*v-y*u;
  return sqrt(X*X+Y*Y+Z*Z)
 }
 function locate(m,stats){
  const {positions:p,indices:t,stats:s}=m,H=s.height,base=s.base;
  if(H<1.3||H>2.24||s.vertices<900||s.triangles<1000)return null;
  let left=Infinity,right=-Infinity,low=Infinity,high=-Infinity;
  let bodyL=Infinity,bodyR=-Infinity,count=0;
  for(let i=0;i<p.length;i+=3){
   const rel=(p[i+1]-base)/H;
   if(rel>.904&&rel<.948){
    count++;left=min(left,p[i]);right=max(right,p[i]);low=min(low,p[i+2]);high=max(high,p[i+2])
   }else if(rel>.64&&rel<.78){bodyL=min(bodyL,p[i]);bodyR=max(bodyR,p[i])}
  }
  const W=right-left,D=high-low,cx=.5*(right+left),cz=.5*(low+high);
  if(count<36||W<.063*H||W>.164*H||D<.055*H||D>.193*H||bodyR-bodyL<1.32*W||
    abs(cx-.5*(bodyL+bodyR))>.074*H)return null;
  // Find an actual lower-facing ledge. A horizontal slice of the front
  // silhouette by itself is not a sufficient reason to alter anything.
  const bins=new Float64Array(96),v=new Float64Array(3),candidates=[];
  for(let i=0;i<t.length;i+=3){
   const a=t[i]*3,b=t[i+1]*3,c=t[i+2]*3;
   const rel=((p[a+1]+p[b+1]+p[c+1])/3-base)/H;
   if(rel<.841||rel>.899)continue;
   const x=(p[a]+p[b]+p[c])/3-cx,z=(p[a+2]+p[b+2]+p[c+2])/3-cz;
   if(abs(x)>W*.265||z<.018*D)continue;
   const area=normal(p,a,b,c,v);
   if(area<1.e-10||v[1]>-.79*area)continue;
   const id=round((rel-.831)*1200),score=-v[1];
   bins[id]+=score;candidates.push({x,z,rel,id,score});
   if(candidates.length>30000)return null
  }
  let pick=-1,best=0;
  for(let i=2;i<bins.length-2;i++){
   const sum=bins[i]+.75*(bins[i-1]+bins[i+1])+.29*(bins[i-2]+bins[i+2]);
   if(sum>best){best=sum;pick=i}
  }
  if(best<W*D*.015)return null;
  let total=0,height=0,first=Infinity,last=-Infinity;
  const depths=[],flanks=[0,0];
  for(const row of candidates){
   if(abs(row.id-pick)>2)continue;
   total+=row.score;height+=row.rel*row.score;
   first=min(first,row.x);last=max(last,row.x);
   flanks[Number(row.x>0)]++;
   if(abs(row.x)<.15*W)depths.push(row.z)
  }
  if(depths.length<10||min(...flanks)<5||last-first<.236*W)return null;
  const ledge=q(sort(depths),.9)-q(depths,.1),rel=height/max(total,1.e-12);
  if(ledge<.065*D||ledge>.44*D||!finite(rel))return null;
  const y0=base+H*rel;
  stats.relativeHeight=rel;stats.ledgeDepth=ledge;
  return {cx,cz,y0,W,D,H}
 }

 // Require independent, forward-facing observations from above and below
 // the small suspect patch. Use relative contrast in the subject's own
 // colours. A dark complexion is never treated as missing by brightness.
 function witnesses(m,fit,stats){
  const {positions:p,normals:n,colors:c}=m,{cx,cz,y0,W,D,H}=fit;
  const above=[],below=[],sample=[],sides=[0,0],probes=[];
  for(let i=0;i<p.length;i+=3){
   const y=p[i+1]-y0,x=p[i]-cx,z=p[i+2]-cz;
   if(abs(y)>.015*H||abs(x)>.237*W||z<.015*D)continue;
   if(abs(y)<.0046*H&&n[i+1]<-.76&&abs(x)<.145*W){sample.push(i);continue}
   if(abs(y)<.0048*H||n[i+2]<.58)continue;
   const l=light(c,i),k=Number(y>0);
   if(abs(x)>.16*W)continue;
   sides[k]++;
   if(!warm(c[i],c[i+1],c[i+2]))continue;
   (k?above:below).push(l);
   probes.push({x,y,z,i})
  }
  if(sample.length<12||above.length<6||below.length<6||above.length<.74*sides[1]||below.length<.74*sides[0])return null;
  const a=q(sort(above),.5),b=q(sort(below),.5),ref=min(a,b);
  if(ref<16||max(a,b)>ref*1.82)return null;
  const dark=sample.filter(i=>light(c,i)<ref*.26);
  stats.suspectVertices=dark.length;stats.sampleVertices=sample.length;
  // A broad dark area is more likely deliberate facial hair, clothing or
  // a collar. Sparse holes must also be surrounded laterally by live colour.
  if(dark.length<2||dark.length>sample.length*.29||dark.length>86||probes.length>3000||sample.length>1600)return null;
  let good=0;
  for(const i of sample)if(light(c,i)>ref*.63&&warm(c[i],c[i+1],c[i+2]))good++;
  if(good<sample.length*.48)return null;
  const mean=dark.reduce((v,i)=>v+p[i],0)/dark.length;
  if(abs(mean-cx)>.097*W)return null;
  for(const i of dark)if(abs(p[i]-cx)>.118*W)return null;
  const local=[];
  for(const i of sample){
   const x=p[i]-cx,y=p[i+1]-y0,z=p[i+2]-cz;
   if(abs(x)>.132*W||abs(y)>.0042*H)continue;
   const brightness=light(c,i);
   if(brightness>ref*.99)continue;
   let nearby=false;
   for(const b of dark)if((p[b]-p[i])**2+(p[b+2]-p[i+2])**2<(.077*W)**2){nearby=true;break}
   if(!nearby)continue;
   const sum=[0,0,0,0,0,0,0,0];
   for(const v of probes){
    if(abs(v.x-x)>.079*W||abs(v.z-z)>.33*D)continue;
    const j=v.y>0?4:0;
    const w=1/(.21+((v.x-x)/(.034*W))**2+((v.y-y)/(.012*H))**2+((v.z-z)/(.19*D))**2);
    sum[j]+=c[v.i]*w;sum[j+1]+=c[v.i+1]*w;sum[j+2]+=c[v.i+2]*w;sum[j+3]+=w
   }
   if(sum[3]<.01||sum[7]<.01)continue;
   const tone=[];
   for(let j=0;j<3;j++)tone.push(.70*sum[j]/sum[3]+.30*sum[j+4]/sum[7]);
   const localLevel=light(tone,0),target=clamp(localLevel,.82*ref,1.012*ref);
   for(let j=0;j<3;j++)tone[j]*=target/localLevel;
   const factor=1-fade(.73,.986,brightness/max(.01,luma(...tone)));
   if(factor<=.02)continue;
   local.push({i,tone,factor})
  }
  if(local.length<2||dark.some(i=>!local.some(a=>a.i===i)))return null;
  return {local,ref}
 }


 // Relax the crease in a compact front-only neighbourhood. All limits are
 // checked against the original positions, including each triangle crossing
 // the boundary. Recompute shading normals using only the original topology.
 function geometry(m,fit,stats,ref){
  const {cx,cz,y0,W,D,H}=fit,{positions:p,normals:n,indices:t}=m;
  const ids=[],local=new Int32Array(p.length/3).fill(-1),falloff=[];
  for(let i=0;i<p.length;i+=3){
   const u=abs(p[i]-cx)/W,v=abs(p[i+1]-y0)/H,z=(p[i+2]-cz)/D;
   if(u>=.292||v>=.014||z<=-.062)continue;
   if(u>=.135&&(!warm(m.colors[i],m.colors[i+1],m.colors[i+2])||light(m.colors,i)<.58*ref))continue;
   const f=(1-fade(.145,.292,u))*(1-fade(.003,.0138,v))*fade(-.062,.104,z);
   if(f<.002)continue;
   local[i/3]=ids.length;ids.push(i);falloff.push(f)
  }
  if(ids.length<40||ids.length>16000||ids.length>p.length*.04)return null;
  const faces=[],rings=ids.map(()=>[]);
  for(let i=0;i<t.length;i+=3){
   const a=t[i],b=t[i+1],c=t[i+2];
   const j=local[a],k=local[b],l=local[c];
   if(j<0&&k<0&&l<0)continue;
   faces.push(i);
   if(j>=0)rings[j].push(3*b,3*c);
   if(k>=0)rings[k].push(3*c,3*a);
   if(l>=0)rings[l].push(3*a,3*b)
  }
  if(faces.length>34000||rings.some(x=>x.length<4||x.length>52))return null;
  // Reject disconnected components. A beard or a separate scarf must not
  // be pulled into the main body by a Euclidean smoothing neighbourhood.
  let anchor=0,closest=Infinity;
  for(let j=0;j<ids.length;j++){
   const i=ids[j],d=abs(p[i]-cx)+abs(p[i+1]-y0)+.25*abs(p[i+2]-cz-.22*D);
   if(d<closest){closest=d;anchor=j}
  }
  const visited=new Uint8Array(ids.length),stack=[anchor];visited[anchor]=1;
  let count=0;
  while(stack.length){
   const j=stack.pop();count++;
   for(const i of rings[j]){
    const b=local[i/3];
    if(b>=0&&!visited[b]){visited[b]=1;stack.push(b)}
   }
  }
  if(count<ids.length*.97)return null;
  // A few isolated pixels on the edge of a strand can have a warm tint.
  // They are not connected to the detected jaw and must remain fixed.
  for(let j=0;j<ids.length;j++)if(!visited[j])falloff[j]=0;
  const P=p.slice(),N=n.slice(),work=new Float32Array(ids.length*3);
  const maxDisp=.0045*H;
  for(let pass=0;pass<13;pass++){
   for(let j=0;j<ids.length;j++){
    const i=ids[j],a=P[i],b=P[i+1],c=P[i+2],ring=rings[j];
    let dx=0,dy=0,dz=0;
    for(let l=0;l<ring.length;l++){
     const k=ring[l];dx+=P[k]-a;dy+=P[k+1]-b;dz+=P[k+2]-c
    }
    const f=.6*falloff[j]/ring.length;
    dx=a-p[i]+dx*f;dy=b-p[i+1]+dy*f;dz=c-p[i+2]+dz*f;
    const gain=min(1,maxDisp*falloff[j]/max(1e-10,sqrt(dx*dx+dy*dy+dz*dz)));
    work[3*j]=p[i]+gain*dx;work[3*j+1]=p[i+1]+gain*dy;work[3*j+2]=p[i+2]+gain*dz
   }
   for(let j=0;j<ids.length;j++){
    const i=ids[j];P[i]=work[3*j];P[i+1]=work[3*j+1];P[i+2]=work[3*j+2]
   }
  }
  let movement=0;
  for(let j=0;j<ids.length;j++){
   const i=ids[j],w=falloff[j],x=abs(p[i]-cx)/W;
   const dx=P[i]-p[i],dy=P[i+1]-p[i+1]+(.00337*H)*(fade(.02,.286,x)*1.18-.57)*w,dz=P[i+2]-p[i+2];
   const d=hypot(dx,dy,dz),g=min(1,maxDisp*w/max(d,1e-12));
   P[i]=p[i]+g*dx;P[i+1]=p[i+1]+g*dy;P[i+2]=p[i+2]+g*dz;
   movement=max(movement,d*g)
  }
  const before=new Float64Array(3),after=new Float64Array(3),sum=new Float64Array(work.length);
  let minDot=1,minRatio=1,maxRatio=1,inverted=0;
  for(let pass=0;pass<2;pass++){
   if(pass){
    // A single conservative retry reduces an otherwise valid move.
    // An inverted face or a zero-area face always vetoes the operation.
    for(const i of ids)for(let k=i;k<i+3;k++)P[k]=p[k]+.65*(P[k]-p[k]);
    movement*=.65;sum.fill(0);minDot=1;minRatio=1;maxRatio=1
   }
   for(const f of faces){
    const a=3*t[f],b=3*t[f+1],c=3*t[f+2];
    const r=normal(p,a,b,c,before),s=normal(P,a,b,c,after);
    if(!(min(r,s)>1e-11))return null;
    const dot=(before[0]*after[0]+before[1]*after[1]+before[2]*after[2])/(r*s);
    if(dot<=0)inverted++;
    minDot=min(minDot,dot);minRatio=min(minRatio,s/r);maxRatio=max(maxRatio,s/r);
    const w=1/sqrt(s);
    for(let j=f;j<f+3;j++){
     const k=3*local[t[j]];if(k<0)continue;
     sum[k]+=after[0]*w;sum[k+1]+=after[1]*w;sum[k+2]+=after[2]*w
    }
   }
   if(inverted||minDot>=.68&&minRatio>=.26&&maxRatio<=2.5)break
  }
  Object.assign(stats,{affectedVertices:count,affectedFaces:faces.length,maxMove:movement,minDot,minAreaRatio:minRatio,maxAreaRatio:maxRatio,flipped:inverted});
  if(minDot<.68||minRatio<.26||maxRatio>2.5||movement>.00451*H||inverted)return null;
  function store(dst,i,x,y,z){
   const r=hypot(x,y,z);
   if(r<1e-10)return false;
   dst[i]=x/r;dst[i+1]=y/r;dst[i+2]=z/r;return true
  }
  for(let j=0;j<ids.length;j++)if(!store(N,ids[j],sum[3*j],sum[3*j+1],sum[3*j+2]))return null;
  for(let pass=0;pass<13;pass++){
   for(let j=0;j<ids.length;j++){
    const i=ids[j];let x=N[i]*3,y=N[i+1]*3,z=N[i+2]*3;
    for(const v of rings[j]){x+=N[v];y+=N[v+1];z+=N[v+2]}
    if(!store(work,3*j,x,y,z))return null
   }
   for(let j=0;j<ids.length;j++){
    const i=ids[j];N[i]=work[j*3];N[i+1]=work[j*3+1];N[i+2]=work[j*3+2]
   }
  }
  for(let j=0;j<ids.length;j++){
   const i=ids[j],w=falloff[j];
   if(!w){N[i]=n[i];N[i+1]=n[i+1];N[i+2]=n[i+2];continue}
   if(!store(N,i,n[i]+w*(N[i]-n[i]),n[i+1]+w*(N[i+1]-n[i+1]),n[i+2]+w*(N[i+2]-n[i+2])))return null
  }
  return {positions:P,normals:N}
 }

 // An atlas has separate corner indices at seams. Touch only the texels
 // corresponding to affected source faces, retaining the original UVs
 // and alpha. A large UV span is treated as uncertain and never edited.
 function repairColours(m,data,stats){
  const {indices:t,colors:c,atlas:a}=m;
  const mask=new Uint8Array(c.length/3),colors=c.slice();
  let count=0;
  for(const {i,tone,factor} of data.local){
   mask[i/3]=1;
   for(let k=0;k<3;k++)colors[i+k]=round(c[i+k]*(1-factor)+factor*tone[k]);
   count++
  }
  stats.colourVertices=count;stats.texels=0;
  if(!a)return {colors};
  const changes=new Map(),L=a.width,uv=a.uv,tex=a.pixels,near=mask.slice();
  let scanned=0;
  for(let i=0;i<t.length;i+=3){
   const A=3*t[i],B=3*t[i+1],C=3*t[i+2];
   if(!mask[t[i]]&&!mask[t[i+1]]&&!mask[t[i+2]])continue;
   near[t[i]]=near[t[i+1]]=near[t[i+2]]=1;
   const a0=a.indices[i]*2,a1=a.indices[i+1]*2,a2=a.indices[i+2]*2;
   const x=uv[a0]*L-.5,y=uv[a0+1]*L-.5;
   const dx=uv[a1]*L-.5-x,dy=uv[a1+1]*L-.5-y,ex=uv[a2]*L-.5-x,ey=uv[a2+1]*L-.5-y;
   const det=dx*ey-dy*ex;
   const left=max(0,floor(x+min(0,dx,ex))),right=min(L-1,ceil(x+max(0,dx,ex)));
   const top=max(0,floor(y+min(0,dy,ey))),bottom=min(L-1,ceil(y+max(0,dy,ey)));
   scanned+=(right-left+1)*(bottom-top+1);
   if(abs(det)<1e-7||scanned>36000||right-left>L*.028||bottom-top>L*.028)return null;
   for(let r=top;r<=bottom;r++)for(let u=left;u<=right;u++){
    let b=((u-x)*ey-(r-y)*ex)/det,d=(dx*(r-y)-dy*(u-x))/det,v=1-b-d;
    if(min(v,b,d)<-.16)continue;
    v=max(v,0);b=max(b,0);d=max(d,0);const inv=1/(v+b+d);
    v*=inv;b*=inv;d*=inv;
    const index=4*(r*L+u);if(tex[index+3]<128)continue;
    const R=v*colors[A]+b*colors[B]+d*colors[C];
    const G=v*colors[A+1]+b*colors[B+1]+d*colors[C+1];
    const B0=v*colors[A+2]+b*colors[B+2]+d*colors[C+2];
    if(!warm(R,G,B0))continue;
    const lum=light(tex,index),expected=luma(R,G,B0),factor=1-fade(.72,.987,lum/max(1,expected));
    if(factor<.035)continue;
    const prev=changes.get(index);
    if(!prev||prev.factor<factor)changes.set(index,{factor,R,G,B0})
   }
  }
  if(!changes.size||changes.size>L*L*.00095)return null;
  // A hand-built package can reuse the same UV patch on two distant
  // surfaces. Only accept samples exclusive to this one-ring neighbourhood.
  const lines=new Array(L);
  let top=L,bottom=-1,left=L,right=-1,checks=0;
  for(const index of changes.keys()){
   const v=floor(index/(4*L)),u=index/4-v*L;
   (lines[v]??=[]).push(u);
   top=min(top,v);bottom=max(bottom,v);left=min(left,u);right=max(right,u)
  }
  for(let i=0;i<t.length;i+=3){
   if(near[t[i]]||near[t[i+1]]||near[t[i+2]])continue;
   const a0=a.indices[i]*2,a1=a.indices[i+1]*2,a2=a.indices[i+2]*2;
   const x=uv[a0]*L-.5,bx=uv[a1]*L-.5,cx=uv[a2]*L-.5;
   const l=min(x,bx,cx),r=max(x,bx,cx);if(r<left||l>right)continue;
   const y=uv[a0+1]*L-.5,by=uv[a1+1]*L-.5,cy=uv[a2+1]*L-.5;
   const first=max(top,ceil(min(y,by,cy))),last=min(bottom,floor(max(y,by,cy)));
   if(first>last)continue;
   const dx=bx-x,dy=by-y,ex=cx-x,ey=cy-y,det=dx*ey-dy*ex;
   checks+=last-first+1;if(checks>400000)return null;
   for(let row=first;row<=last;row++){
    const xs=lines[row];if(!xs)continue;
    checks+=xs.length;if(checks>400000)return null;
    for(const u of xs){
     if(u<l||u>r)continue;
     if(abs(det)<1e-8)return null;
     const b=((u-x)*ey-(row-y)*ex)/det,d=(dx*(row-y)-dy*(u-x))/det;
     if(min(b,d,1-b-d)>=-.0001)return null
    }
   }
  }
  const pixels=tex.slice();
  for(const [i,{factor,R,G,B0}] of changes){
   pixels[i]=round(tex[i]+factor*(R-tex[i]));
   pixels[i+1]=round(tex[i+1]+factor*(G-tex[i+1]));
   pixels[i+2]=round(tex[i+2]+factor*(B0-tex[i+2]))
  }
  stats.texels=changes.size;
  return {colors,atlas:{...a,pixels}}
 }
 function apply(model){
  valid(model);
  const stats={affectedVertices:0,affectedFaces:0,maxMove:0,colourVertices:0,texels:0,flipped:0};
  const skip=reason=>({model,changed:false,reason,stats});
  const fit=locate(model,stats);
  if(!fit)return skip('未检测到明显的下颌台阶，已保留原模型。');
  const data=witnesses(model,fit,stats);
  if(!data)return skip('下颌附近没有可靠的相邻肤色样本，已保留原模型。');
  const shape=geometry(model,fit,stats,data.ref);
  if(!shape)return skip('局部修整可能影响原有轮廓或网格，已保留原模型。');
  const dye=repairColours(model,data,stats);
  if(!dye)return skip('未能安全定位下颌的贴图区域，已保留原模型。');
  return {model:{...model,...shape,...dye},changed:true,reason:'',stats}
 }
 return Object.freeze({apply})
})();

