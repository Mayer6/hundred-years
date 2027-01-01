'use strict';
// Orthographic silhouette carving. Coordinates are right-handed metres:
// +X screen right, +Y up, +Z towards a camera looking at the front.
// All temporaries and source rasters are local to build(). No image data,
// file names, URIs, or subject identifiers are bundled into an export.
const MultiHull=(()=>{
 const {sin,cos,PI,abs,max,min,floor,ceil,round,sqrt,hypot}=Math;
 const MAX_TRIANGLES=360000,MAX_SIDE=320,MAX_PIXELS=2400000;
 const clamp=(a,b,c)=>min(c,max(b,a));
 const smooth=(l,h,v)=>{const t=clamp((v-l)/(h-l),0,1);return t*t*(3-2*t)};
 const error=msg=>{throw new Error(msg)};
 const stopping=()=>error('轮廓过于复杂，请清理背景或降低精度。');
 function parameter(o,k,d,l,h){
  const x=o[k]===undefined?d:o[k];
  if(typeof x!=='number'||!Number.isFinite(x)||x<l||x>h)error('建模参数超出范围。');
  return x
 }
 function pictures(input,align){
  if(!Array.isArray(input)||input.length<2||input.length>5)error('请提供 2 至 5 张不同角度的轮廓。');
  const views=[];
  let span=0;
  for(let j=0;j<input.length;j++){
   const f=input[j],w=f?.width,h=f?.height,p=f?.pixels;
   if(!Number.isSafeInteger(w)||!Number.isSafeInteger(h)||w<8||h<8||w>3072||h>3072||w*h>MAX_PIXELS||
     !(p instanceof Uint8ClampedArray||p instanceof Uint8Array)||p.length!==w*h*4)
    error('第 '+(j+1)+' 张视图的像素尺寸或颜色通道无效。');
   if(!Number.isFinite(f.angle)||abs(f.angle)>36000)error('视角需要用度数表示。');
   const angle=((f.angle%360)+360)%360,a=angle*PI/180,c=cos(a),s=sin(a);
   for(const v of views)span=max(span,abs(c*v.s-s*v.c));
   let l=w,r=-1,t=h,b=-1,area=0;
   for(let y=0,k=3;y<h;y++)for(let x=0;x<w;x++,k+=4){
    if(p[k]<128)continue;
    if(x<l)l=x;if(x>r)r=x;if(y<t)t=y;if(y>b)b=y;area++
   }
   if(b-t<4||r-l<1||area<12)error('第 '+(j+1)+' 张视图缺少可用的前景，请检查抠图与透明度。');
   if(area>=w*h*.992)error('第 '+(j+1)+' 张图几乎没有背景，请先分离主体。');
   // The optional correction is intentionally small. An editor supplying
   // calibrated views can disable all additional registration with align:false.
   let ox=w/2,oy=0,sy=h;
   if(align){
    ox+=clamp((l+r+1-w)*.5,-.037*w,.037*w);
    oy=min(t,.055*h);sy=h-oy-min(h-1-b,.055*h)
   }
   views.push({angle,c,s,p,w,h,ox,oy,sy,top:1-(t-oy)/sy,bottom:1-(b+1-oy)/sy,
    left:(l-ox)/w,right:(r+1-ox)/w,area})
  }
  if(span<.5-1e-8)error('缺少侧面信息。请让至少两个视角相差 30° 至 150°，仅正背两面无法确定厚度。');
  return {views,angleSpan:Math.asin(min(1,span))*180/PI}
 }
 // Convert each matte to a signed distance field at twice the voxel rate.
 // Border padding closes the crown and soles even on tightly cropped input.
 // The two directional sweeps also store the nearest valid colour sample.
 function prepare(v,n,strict){
  const r=2*n,pitch=r+8,len=pitch*pitch,p=v.p,w=v.w,h=v.h;
  const mask=new Uint8Array(len),dist=new Float32Array(len),near=new Int32Array(len),support=new Float32Array(len);
  let area=0;
  dist.fill(1e4);near.fill(-1);
  for(let y=4;y<r+4;y++){
   const t=(y-3.5)/r,py=v.oy+t*v.sy-.5,y0=floor(py),dy=py-y0,ya=clamp(y0,0,h-1)*w,yb=clamp(y0+1,0,h-1)*w;
   for(let x=4,i=y*pitch+4;x<r+4;x++,i++){
    const px=v.ox+((x-3.5)/r-.5)*w-.5;
    if(px<-.5||px>w-.5)continue;
    const x0=floor(px),dx=px-x0,xa=clamp(x0,0,w-1),xb=clamp(x0+1,0,w-1);
    const alpha=(1-dy)*(p[4*(ya+xa)+3]*(1-dx)+p[4*(ya+xb)+3]*dx)+
      dy*(p[4*(yb+xa)+3]*(1-dx)+p[4*(yb+xb)+3]*dx);
    if(alpha>=128){mask[i]=1;near[i]=i;area++}
   }
  }
  if(area<16)error('当前精度无法保留主体，请检查轮廓或调高精度。');
  for(let y=1;y<pitch-1;y++){
   let start=-1;
   for(let x=1,i=y*pitch+1;x<pitch-1;x++,i++){
    const inside=mask[i];
    if(inside&&start<0)start=x;
    if(!inside&&start>=0){
     const half=(x-start)*.25;
     support.fill(half,y*pitch+start,i);
     start=-1
    }
    if(inside!==mask[i-1]||inside!==mask[i+1]||inside!==mask[i-pitch]||inside!==mask[i+pitch]){
     dist[i]=.5;
     if(!inside)near[i]=mask[i-1]?i-1:mask[i+1]?i+1:mask[i-pitch]?i-pitch:i+pitch
    }
   }
  }
  function step(i,j,cost){
   if(mask[i]!==mask[j]||dist[i]<=dist[j]+cost)return;
   dist[i]=dist[j]+cost;near[i]=near[j]
  }
  for(const dir of [1,-1]){
   for(let row=1;row<pitch-1;row++){
    const y=dir>0?row:pitch-1-row;
    for(let col=1;col<pitch-1;col++){
     const x=dir>0?col:pitch-1-col,i=y*pitch+x;
     step(i,i-dir,1);step(i,i-dir*pitch,1);
     step(i,i-dir*pitch-1,1.414214);step(i,i-dir*pitch+1,1.414214)
    }
   }
  }
  // Raster pixel units -> field units. A sub-voxel allowance absorbs
  // slight matte differences without filling intentional interior holes.
  const margin=strict?0:min(1.04,.26+.00216*n);
  for(let i=0;i<len;i++){
   dist[i]=(mask[i]?1:-1)*.5*dist[i]+margin;
   if(!mask[i]&&near[i]>=0)support[i]=support[near[i]]
  }
  // A separable filter on the signed field (not on RGB) removes pixel
  // quantisation at near-vertical surfaces. Preserve the topology of
  // sub-pixel features by never moving an edge by over a third of a voxel.
  if(!strict){
   const scratch=new Float32Array(len);
   const tap=(src,i,s)=>(src[i]*6+(src[i-s]+src[i+s])*4+src[i-2*s]+src[i+2*s])/16;
   for(let y=1;y<pitch-1;y++)for(let x=3,i=y*pitch+3;x<pitch-3;x++,i++)scratch[i]=tap(dist,i,1);
   for(let y=3;y<pitch-3;y++)for(let x=3,i=y*pitch+3;x<pitch-3;x++,i++){
    dist[i]+=clamp(tap(scratch,i,pitch)-dist[i],-.318,.318)
   }
   // A one-row break in a matte must not turn into a hard ledge in 3D.
   for(let y=1;y<pitch-1;y++)for(let x=3,i=y*pitch+3;x<pitch-3;x++,i++)scratch[i]=tap(support,i,1);
   const second=new Float32Array(len);
   for(let y=3;y<pitch-3;y++)for(let x=3,i=y*pitch+3;x<pitch-3;x++,i++)second[i]=tap(scratch,i,pitch);
   for(let y=3;y<pitch-3;y++)for(let x=3,i=y*pitch+3;x<pitch-3;x++,i++){
    support[i]=tap(second,i,pitch)
   }
  }
  Object.assign(v,{r,pitch,dist,near,support})
 }
 // Bound the XZ section using the intersection of projected foreground
 // strips. Two rolling layers then suffice even at high export resolutions.
 function envelope(views,n){
  let poly=[[-1,-1],[1,-1],[1,1],[-1,1]];
  for(const v of views)for(const sign of [-1,1]){
   const limit=(sign<0?-v.left:v.right)+3/n;
   const next=[];
   for(let i=0;i<poly.length;i++){
    const a=poly[i],b=poly[(i+1)%poly.length];
    const p=sign*(a[0]*v.c+a[1]*v.s)-limit,q=sign*(b[0]*v.c+b[1]*v.s)-limit;
    if(p<=0)next.push(a);
    if((p<0&&q>0)||(p>0&&q<0)){
     const t=p/(p-q);
     next.push([a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1])])
    }
   }
   poly=next
  }
  if(poly.length<3)error('各角度的轮廓没有重叠，请调整位置或镜像方向。');
  const xs=poly.map(z=>z[0]*n),zs=poly.map(z=>z[1]*n);
  const x0=floor(min(...xs))-2,x1=ceil(max(...xs))+2,z0=floor(min(...zs))-2,z1=ceil(max(...zs))+2;
  const nx=x1-x0+1,nz=z1-z0+1,count=nx*nz;
  if(count>178000||count*n>43000000)error('当前轮廓很宽，请缩小主体、增加侧面或降低精度。');
  for(const v of views){
   const samples=v.samples=new Int32Array(count),fx=v.fx=new Float32Array(count);
   for(let j=0,p=0;j<nz;j++)for(let i=0;i<nx;i++,p++){
    const u=clamp(n+3.5+2*((x0+i)*v.c+(z0+j)*v.s),.5,v.pitch-1.5);
    const at=floor(u);samples[p]=at;fx[p]=u-at
   }
  }
  return {x0,z0,nx,nz,count}
 }
 // At a checkerboard saddle two surface components share one voxel.
 // Connect across each face consistently, surrounding the foreground
 // corners. The index assigned to a cut belongs to its own local loop.
 const edges=[[0,1],[2,3],[4,5],[6,7],[0,2],[1,3],[4,6],[5,7],[0,4],[1,5],[2,6],[3,7]];
 const faces=[
  [[0,1,3,2],[0,5,1,4]],[[4,5,7,6],[2,7,3,6]],
  [[0,1,5,4],[0,9,2,8]],[[2,3,7,6],[1,11,3,10]],
  [[0,2,6,4],[4,10,6,8]],[[1,3,7,5],[5,11,7,9]]
 ];
 const loops=Array.from({length:256},(_,mask)=>{
  const cut=edges.map(([a,b])=>((mask>>a)^(mask>>b))&1);
  const group=cut.map((b,i)=>b?i:-1);
  function link(i,j){
   const a=group[i],b=group[j];if(a===b)return;
   for(let k=0;k<12;k++)if(group[k]===b)group[k]=a
  }
  for(const [corners,perimeter] of faces){
   const active=perimeter.filter(i=>cut[i]);
   if(active.length===2)link(active[0],active[1]);
   else if(active.length===4){
    for(let i=0;i<4;i++)if((mask>>corners[i])&1)link(perimeter[(i+3)%4],perimeter[i])
   }
  }
  const bins=[];
  for(let i=0;i<12;i++)if(group[i]>=0)(bins[group[i]]??=[]).push(i);
  return bins.filter(Boolean)
 });

 // A standing figure can project both hands over the hips in profile.
 // Use separate, softly rounded sections only where there is evidence for
 // them in independent frontal and lateral masks. This is a shape prior,
 // not a rig. strict:true and human:false disable this optional pass.
 function personModel(views,n,rounded){
  const front=views.find(v=>v.c>.997),side=views.find(v=>abs(v.s)>.997);
  if(!front||!side||!rounded)return null;
  const rows=[];
  function ranges(v,row){
   const out=[],step=round(row*2),at=(3+2*n-step)*v.pitch;
   const gap=max(.8,n*.007);
   for(let i=4;i<2*n+4;){
    if(v.dist[at+i]<0){i++;continue}
    const l=i++;
    while(i<2*n+4&&v.dist[at+i]>=0)i++;
    const x=(l-n-4)*.5,y=(i-n-4)*.5;
    if(out.length&&x-out[out.length-1][1]<gap)out[out.length-1][1]=y;
    else out.push([x,y])
   }
   return out.filter(a=>a[1]-a[0]>.0036*n)
  }
  const pair=(a,b)=>[(a+b)*.5,max((b-a)*.5,.5)];
  for(let y=0;y<n;y++){
   const fx=ranges(front,y),sz=ranges(side,y);
   if(!fx.length||!sz.length){rows.push(null);continue}
   const w=pair(fx[0][0],fx[fx.length-1][1]),k=pair(sz[0][0],sz[sz.length-1][1]);k[0]*=Math.sign(side.s);
   rows.push({w,k,segments:fx})
  }
  const base=rows.findIndex(Boolean),top=rows.length-1-rows.slice().reverse().findIndex(Boolean);
  const height=top+1-base;
  if(height<.7*n)return null;
  const at=y=>rows[round(y*height+base)];
  const leg=at(.24),hip=at(.555),neck=at(.914);
  if(!leg||!hip||!neck||leg.segments.length!==2||neck.w[1]>.099*n||hip.w[1]<neck.w[1]*1.28||
    leg.w[1]>.216*n||leg.w[1]<.041*n||neck.w[1]<.024*n||abs(neck.w[0])>.11*n)return null;
  // Diagnose systematic silhouette disagreement in the crown and legs.
  // Small errors in a posed oblique plate should not slice through a hand.
  // Do not translate the plate, nor the calibrated points used to paint it.
  for(const v of views){
   if(abs(v.c*v.s)<.14)continue;
   const deviations=[];
   for(let y=round(.083*n);y<n;y+=max(1,round(.02*n))){
    if(y>.43*n&&y<.87*n)continue;
    const row=rows[y],projected=ranges(v,y);
    if(row&&projected.length){
     const measured=(projected[0][0]+projected[projected.length-1][1])*.5;
     deviations.push(abs(measured-row.w[0]*v.c-row.k[0]*v.s))
    }
   }
   if(deviations.length>=6){
    deviations.sort((a,b)=>a-b);
    const median=deviations[floor(deviations.length/2)];
    v.tolerance=min(.016*n,max(0,median*.88-.0027*n))*min(1,rounded)
   }
  }
  for(let y=0;y<n;y++){
   const row=rows[y];if(!row)continue;
   const f=row.segments,t=(y+.5)/n;
   row.t=t;
   const rel=(y+.5-base)/height;
   if(rel>.794&&row.w[1]<.103*n){
    row.kind=1;row.blend=smooth(.807,.846,rel);
    row.cheek=smooth(.808,.847,rel)*(1-smooth(.889,.96,rel));
    row.chin=smooth(.804,.845,rel)*(1-smooth(.852,.898,rel));
   }else if(t<.461&&f.length>=2){
    const centre=leg.w[0];
    const candidates=f.filter(a=>a[0]<centre+.12*n&&a[1]>centre-.12*n&&a[1]-a[0]>.018*n);
    if(candidates.length<2)continue;
    const a=candidates[0],b=candidates[1];
    if(a[1]>centre+.02*n||b[0]<centre-.02*n)continue;
    row.kind=2;row.blend=1-smooth(.392,.462,t);
    row.legs=[pair(a[0],a[1]),pair(b[0],b[1])]
   }
   if(t>.46&&t<.749&&f.length>=3){
    row.arms=[pair(f[0][0],f[0][1]),pair(f[f.length-1][0],f[f.length-1][1])];
    if(row.arms.some(a=>a[1]>.052*n||a[1]<.005*n))row.arms=null;
   }
  }
  for(let i=round(.44*n);i<round(.74*n);i++){
   const row=rows[i];if(!row)continue;
   const aggregate=[0,0,0,0];
   let count=0;
   const radius=max(3,round(.036*n));
   for(let j=i-radius;j<=i+radius;j++){
    const arms=rows[j]?.arms;if(!arms)continue;
    const q=radius+1-abs(j-i);
    count+=q;
    for(let k=0;k<2;k++){
     aggregate[2*k]+=arms[k][0]*q;aggregate[2*k+1]+=arms[k][1]*q
    }
   }
   if(count)row.filtered=[[aggregate[0]/count,max(.014*n,aggregate[1]/count)],[aggregate[2]/count,max(.014*n,aggregate[3]/count)]]
  }
  return rows
 }
 function humanSection(current,n,x,z,strength,field){
  if(!current)return field;
  const {kind,w,k,t,filtered:arms}=current;
  if(kind===1){
   const ux=(x-w[0])/w[1],uz=(z-k[0])/k[1];
   const cheek=current.cheek;
   const anterior=smooth(-.12,.665,uz);
   // A smooth oblong gives a chin rather than a flat projecting ledge.
   const section=hypot(ux*(1+(.267*cheek+.232*current.chin)*anterior),uz);
   const mask=(1-section)*min(w[1],k[1]);
   field=min(field,mask+(.11*n)*(1-strength*current.blend))
  }
  if(kind===2){
   const a=current.legs[0],b=current.legs[1];
   const ux=min(abs(x-a[0])/a[1],abs(x-b[0])/b[1]);
   const uz=(z-k[0])/k[1];
   const mask=(1-sqrt(ux*ux+uz*uz))*min(a[1],b[1],k[1]);
   field=min(field,mask+(.077*n)*(1-strength*current.blend))
  }
  if(arms){
   const arm=arms[x<w[0]?0:1],u=abs(x-arm[0])/arm[1];
   if(u<2.12){
    const cz=k[0]*.55+n*(.016-.017*smooth(.53,.685,t));
    const rz=max(.0152*n,arm[1]*1.12);
    const mask=(1-sqrt(u*u*.39+((z-cz)/rz)**2))*max(.013*n,arm[1]);
    const factor=strength*smooth(.441,.473,t)*(1-smooth(.645,.737,t))*(1-smooth(1.12,1.67,u));
    field=min(field,mask+(.096*n)*(1-factor))
   }
  }
  return field
 }
 // Layer by layer signed visual hull. At most two XZ slabs of distances
 // and cut indices are resident. Empty space neither creates vertices nor
 // commits a 3D array of cells, colours, or geometry objects.
 function carve(views,n,grid,options,report){
  const {nx,nz,count,x0,z0}=grid,corners=new Float32Array(8);
  let below=new Float32Array(count),above=new Float32Array(count);
  let prev=new Int32Array(12*count),curr=new Int32Array(12*count);
  const cap=options.limit,pts=new Float32Array(3*min(cap,200000)),tris=new Uint32Array(3*cap);
  let nv=0,nt=0;
  const matrix=views.map(a=>views.map(b=>abs(a.c*b.s-a.s*b.c)));
  const ds=new Float64Array(views.length),rr=new Float64Array(views.length);
  const rounded=options.strict?0:options.roundness;
  const rows=options.human?personModel(views,n,rounded):null;grid.human=!!rows;
  function layer(y,buffer){
   if(y<0||y>n){buffer.fill(-1);return}
   const yIndex=round(3.5+(n-y)*2);
   for(let j=0;j<views.length;j++){
    const v=views[j];v.row=yIndex*v.pitch
   }
   const current=rows&&rows[floor(y)];
   for(let i=0;i<count;i++){
    let least=1e5,ok=true,d;
    for(let k=0;k<views.length;k++){
     const v=views[k],a=v.samples[i]+v.row,fx=v.fx[i];
     d=ds[k]=v.dist[a]+fx*(v.dist[a+1]-v.dist[a])+(v.tolerance||0);
     if(d<least)least=d;
     if(d< -2.5){ok=false;break}
     if(rounded)rr[k]=v.support[a]+fx*(v.support[a+1]-v.support[a])
    }
    if(!ok){buffer[i]=-2.5;continue}
    // Retain holes and respect the tightest view. Only round a corner
    // when independent observations both constrain it. Opposite views
    // never count twice. No new volume is borrowed from a hidden view.
    if(rounded&&least>-.9){
     let best=least;
     for(let k=0;k<views.length-1;k++)for(let j=k+1;j<views.length;j++){
      const angle=matrix[k][j];if(angle<.31)continue;
      const radius=min(.058*n,rr[k]*.56,rr[j]*.56)*rounded*angle;
      if(radius<.4)continue;
      const difference=abs(ds[k]-ds[j]);if(difference>=radius)continue;
      const miss=max(0,1-difference/radius);
      best=min(best,min(ds[k],ds[j])-.236*radius*miss*miss)
     }
     least=best
    }
    if(current&&least>-.9)least=humanSection(current,n,x0+i%nx,z0+floor(i/nx),min(1,rounded),least);
    if(abs(least)<.00008)least=least<0?-.00008:.00008;
    buffer[i]=least
   }
   // Keep a closed background layer around every clipped volume.
   buffer.fill(-2.5,0,nx);buffer.fill(-2.5,count-nx);
   for(let p=0;p<count;p+=nx){buffer[p]=-2.5;buffer[p+nx-1]=-2.5}
  }
  // A diagonal contact in the sampled grid is ambiguous. Resolve only
  // those one-cell saddles before emitting the shared face. The completed
  // layer is immutable. Enlarging the closest incoming corner preserves a
  // filament or narrow strap while leaving resolved tunnels untouched.
  let regularized=0;
  function resolve(){
   let changed=true;
   for(let sweep=0;changed&&sweep<12;sweep++){
    changed=false;
    for(let z=0;z<nz-1;z++)for(let x=0,i=z*nx;x<nx-1;x++,i++){
     let a=above[i]>0,b=above[i+1]>0,c=above[i+nx]>0;
     if(a===b&&a===c)continue;
     const d=below[i]>0;
     if(a!==b&&d===b&&(below[i+1]>0)===a){
      above[a?i+1:i]=.183;changed=true;regularized++;a=b=true
     }
     if(a!==c&&d===c&&(below[i+nx]>0)===a){
      above[a?i+nx:i]=.183;changed=true;regularized++;a=c=true
     }
     if(a!==b&&b===c&&a===(above[i+nx+1]>0)){
      const u=a?i+1:i,v=a?i+nx:i+nx+1;
      above[above[u]>=above[v]?u:v]=.183;changed=true;regularized++
     }
    }
   }
   if(changed)stopping()
  }
  const dist2=(A,B)=>{
   const i=A*3,j=B*3,x=pts[i]-pts[j],y=pts[i+1]-pts[j+1],z=pts[i+2]-pts[j+2];
   return x*x+y*y+z*z
  };
  function quad(a,b,c,d,inside){
   if(nt+2>cap)stopping();
   if(!inside){const t=b;b=d;d=t}
   if(dist2(b,d)<dist2(a,c)){const t=a;a=b;b=c;c=d;d=t}
   const q=nt*3;
   tris[q]=a;tris[q+1]=b;tris[q+2]=c;tris[q+3]=a;tris[q+4]=c;tris[q+5]=d;
   nt+=2
  }
  layer(-1.5,below);
  for(let l=0;l<=n+2;l++){
   const y=l-1.5;
   layer(y+1,above);resolve();
   for(let z=0;z<nz-1;z++){
    const r=z*nx;
    for(let x=0;x<nx-1;x++){
     const p=x+r;
     const a=below[p],b=below[p+1],c=above[p],d=above[p+1];
     const e=below[p+nx],f=below[p+nx+1],g=above[p+nx],h=above[p+nx+1];
     const mask=(a>0)|((b>0)<<1)|((c>0)<<2)|((d>0)<<3)|((e>0)<<4)|((f>0)<<5)|((g>0)<<6)|((h>0)<<7);
     if(mask===0||mask===255)continue;
     corners[0]=a;corners[1]=b;corners[2]=c;corners[3]=d;
     corners[4]=e;corners[5]=f;corners[6]=g;corners[7]=h;
     const edge=p*12;
     for(const cut of loops[mask]){
      if(3*nv>=pts.length)stopping();
      let tx=0,ty=0,tz=0;
      for(const side of cut){
       const ij=edges[side],i=ij[0],j=ij[1],from=corners[i],to=corners[j];
       const t=clamp(from/(from-to),.034,.966);
       const bit=i^j;
       tx+=(i&1)+(bit===1?t:0);
       ty+=((i>>1)&1)+(bit===2?t:0);
       tz+=(i>>2)+(bit===4?t:0);
       curr[edge+side]=nv
      }
      const k=1/cut.length;
      pts[3*nv]=x+x0+tx*k;pts[3*nv+1]=y+ty*k;pts[3*nv+2]=z+z0+tz*k;nv++
     }
     const B=edge-12*nx,W=edge-12,D=B-12;
     if((a>0)!==(b>0))quad(curr[edge],prev[edge+1],prev[B+3],curr[B+2],a>0);
     if((a>0)!==(c>0))quad(curr[edge+4],curr[B+6],curr[D+7],curr[W+5],a>0);
     if((a>0)!==(e>0))quad(curr[edge+8],curr[W+9],prev[W+11],prev[edge+10],a>0)
    }
   }
   const x=prev;prev=curr;curr=x;const z=below;below=above;above=z;
   if((l&7)===0)report(.08+.45*l/(n+2),'求取轮廓交集')
  }
  if(nt<12||nv<8)error('没有形成三维表面，请检查视图的方向、遮罩和对齐。');
  return {p:pts.slice(0,nv*3),idx:tris.slice(0,nt*3),regularized}
 }
 // Drop only disconnected speckles, not cavities or detached but
 // significant details. Consolidate indices after component removal.
 function prune(surface,n,strict){
  const p=surface.p,index=surface.idx,N=p.length/3;
  const parent=new Int32Array(N),sizes=new Uint32Array(N);
  for(let i=0;i<N;i++){parent[i]=i;sizes[i]=1}
  function root(i){
   while(parent[i]!==i){parent[i]=parent[parent[i]];i=parent[i]}
   return i
  }
  function join(i,j){
   let a=root(i),b=root(j);if(a===b)return;
   if(sizes[a]<sizes[b]){const z=a;a=b;b=z}
   parent[b]=a;sizes[a]+=sizes[b]
  }
  for(let i=0;i<index.length;i+=3){join(index[i],index[i+1]);join(index[i+1],index[i+2])}
  let count=0,kept=0,largest=0,total=0;
  const threshold=strict?1:max(33,round(n*n*.0069)),map=new Int32Array(N);
  map.fill(-1);
  for(let i=0;i<N;i++){
   const r=root(i);
   if(r===i){largest=max(sizes[r],largest);total++}
   if(sizes[r]<threshold)continue;
   if(r===i)count++;
   map[i]=kept;
   p[3*kept]=p[3*i];p[3*kept+1]=p[3*i+1];p[3*kept+2]=p[3*i+2];kept++
  }
  if(kept<8||largest<threshold)error('未找到连续主体。请将各张图的人物轮廓校准后重试。');
  let k=0;
  for(let i=0;i<index.length;i+=3){
   const v=map[index[i]];if(v<0)continue;
   index[k++]=v;index[k++]=map[index[i+1]];index[k++]=map[index[i+2]]
  }
  return {positions:p.slice(0,3*kept),indices:index.slice(0,k),components:count,largest,removed:total-count,regularized:surface.regularized}
 }
 function polish(p,index,level){
  if(!level)return;
  const N=p.length/3,counts=new Uint32Array(N),accum=new Float32Array(p.length),original=p.slice();
  for(const i of index)counts[i]+=2;
  function add(i,j,k){
   accum[i]+=p[j]+p[k];accum[i+1]+=p[j+1]+p[k+1];accum[i+2]+=p[j+2]+p[k+2]
  }
  function pass(gain){
   accum.fill(0);
   for(let i=0;i<index.length;i+=3){
    const a=index[i]*3,b=index[i+1]*3,c=index[i+2]*3;
    add(a,b,c);add(b,c,a);add(c,a,b)
   }
   for(let i=0,j=0;i<p.length;i+=3,j++){
    const k=1/max(1,counts[j]);
    for(let z=i;z<i+3;z++){
     const delta=p[z]-original[z]+gain*(accum[z]*k-p[z]);
     p[z]=original[z]+clamp(delta,-.49,.49)
    }
   }
  }
  const rounds=ceil(level*4);
  for(let j=0;j<rounds;j++){pass(.49*min(1,4*level-j));pass(-.31*min(1,4*level-j))}
 }
 function normalField(p,index,level){
  const normals=new Float32Array(p.length);
  for(let t=0;t<index.length;t+=3){
   const i=3*index[t],j=3*index[t+1],k=3*index[t+2];
   const ux=p[j]-p[i],uy=p[j+1]-p[i+1],uz=p[j+2]-p[i+2];
   const vx=p[k]-p[i],vy=p[k+1]-p[i+1],vz=p[k+2]-p[i+2];
   const a=uy*vz-uz*vy,b=uz*vx-ux*vz,c=ux*vy-uy*vx;
   const denom=1/max(1e-16,sqrt(sqrt(a*a+b*b+c*c))),A=a*denom,B=b*denom,C=c*denom;
   normals[i]+=A;normals[i+1]+=B;normals[i+2]+=C;
   normals[j]+=A;normals[j+1]+=B;normals[j+2]+=C;
   normals[k]+=A;normals[k+1]+=B;normals[k+2]+=C
  }
  for(let k=0;k<p.length;k+=3){
   const l=hypot(normals[k],normals[k+1],normals[k+2]);
   if(!(l>1e-14))error('轮廓存在重合点。请清理孤立像素或尝试其他精度。');
   normals[k]/=l;normals[k+1]/=l;normals[k+2]/=l
  }
  // Diffuse normals over the one-ring, with bilateral rejection at
  // silhouette creases. Positions and recovered opening sizes are intact.
  if(level>0){
   const acc=new Float32Array(normals.length);
   const add=(i,j)=>{
    const t=normals[i]*normals[j]+normals[i+1]*normals[j+1]+normals[i+2]*normals[j+2];
    const q=smooth(-.22,.62,t);
    acc[i]+=normals[j]*q;acc[i+1]+=normals[j+1]*q;acc[i+2]+=normals[j+2]*q;
    acc[j]+=normals[i]*q;acc[j+1]+=normals[i+1]*q;acc[j+2]+=normals[i+2]*q
   };
   for(let pass=0;pass<min(7,ceil(3*level));pass++){
    acc.fill(0);
    for(let t=0;t<index.length;t+=3){
     const a=index[t]*3,b=index[t+1]*3,c=index[t+2]*3;
     add(a,b);add(b,c);add(c,a)
    }
    for(let k=0;k<normals.length;k+=3){
     const x=normals[k]*3+acc[k],y=normals[k+1]*3+acc[k+1],z=normals[k+2]*3+acc[k+2];
     const t=1/max(.0001,sqrt(x*x+y*y+z*z));
     normals[k]=x*t;normals[k+1]=y*t;normals[k+2]=z*t
    }
   }
  }
  return normals
 }

 // A per-view depth buffer rejects back-projection onto an occluded
 // surface, such as the inside of an arm next to a jacket. Its resolution
 // is independent of the texture raster and of the final physical scale.
 function depths(v,p,index,n){
  const r=v.r,pitch=v.pitch,depth=new Float32Array(pitch*pitch),px=new Float32Array(p.length);
  depth.fill(-1e5);
  const {c,s}=v;
  for(let i=0;i<p.length;i+=3){
   px[i]=n+3.5+2*(p[i]*c+p[i+2]*s);
   px[i+1]=r+3.5-2*p[i+1];
   px[i+2]=-p[i]*s+p[i+2]*c
  }
  for(let t=0;t<index.length;t+=3){
   const i=index[t]*3,j=index[t+1]*3,k=index[t+2]*3;
   const x=px[i],y=px[i+1],z=px[i+2];
   const ax=px[j]-x,ay=px[j+1]-y,az=px[j+2]-z,bx=px[k]-x,by=px[k+1]-y,bz=px[k+2]-z;
   const den=ax*by-ay*bx;
   if(abs(den)<1e-9)continue;
   const x0=max(0,ceil(x+min(0,ax,bx))),y0=max(0,ceil(y+min(0,ay,by)));
   const x1=min(pitch-1,floor(x+max(0,ax,bx))),y1=min(pitch-1,floor(y+max(0,ay,by)));
   for(let row=y0;row<=y1;row++){
    const offset=row*pitch,dy=row-y;
    for(let col=x0;col<=x1;col++){
     const dx=col-x,u=(dx*by-dy*bx)/den,w=(dy*ax-dx*ay)/den;
     if(u<-.0001||w<-.0001||u+w>1.0001)continue;
     const at=offset+col,d=z+u*az+w*bz;if(depth[at]<d)depth[at]=d
    }
   }
  }
  return {depth,px}
 }
 function sample(v,tx,ty,dst){
  const x=clamp((tx-3.5)*v.w/v.r-.5+v.ox-v.w*.5,0,v.w-1);
  const y=clamp((ty-3.5)*v.sy/v.r-.5+v.oy,0,v.h-1);
  const a=floor(x),b=floor(y),dx=x-a,dy=y-b;
  let red=0,green=0,blue=0,total=0;
  const pixels=v.p;
  for(let j=0;j<2;j++)for(let k=0;k<2;k++){
   const offset=4*(min(b+j,v.h-1)*v.w+min(a+k,v.w-1));
   const alpha=pixels[offset+3];
   if(alpha<128)continue;
   const q=(k?dx:1-dx)*(j?dy:1-dy)*alpha;
   total+=q;red+=q*pixels[offset];green+=q*pixels[offset+1];blue+=q*pixels[offset+2]
  }
  if(total<.001)return false;
  dst[0]=red/total;dst[1]=green/total;dst[2]=blue/total;return true
 }
 function colour(views,p,index,normals,n,report){
  const pixels=new Float32Array(p.length),weights=new Float32Array(p.length/3);
  const result=new Uint8Array(p.length),fallback=new Float32Array(p.length/3);
  fallback.fill(-1e8);
  const col=new Float32Array(3);
  const hasFront=views.some(v=>v.c>.997),hasProfile=views.some(v=>abs(v.s)>.997);
  for(let k=0;k<views.length;k++){
   const v=views[k],proj=depths(v,p,index,n),{depth,px}=proj;
   const {c,s,pitch,dist,near}=v;
   for(let i=0,j=0;i<p.length;i+=3,j++){
    const u=px[i],t=px[i+1],x=clamp(round(u),2,pitch-3),y=clamp(round(t),2,pitch-3);
    const at=y*pitch+x,where=near[at];
    if(where<0)continue;
    if(!sample(v,u,t,col)&&!sample(v,where%pitch,floor(where/pitch),col))continue;
    const face=normals[i+2]*c-normals[i]*s;
    const blocked=max(0,depth[at]-px[i+2]);
    const border=dist[at],trust=.19+.81*smooth(-.7,1.61,border);
    const rank=face*2.3+trust-blocked*.29;
    if(rank>fallback[j]){
     fallback[j]=rank;result[i]=round(col[0]);result[i+1]=round(col[1]);result[i+2]=round(col[2])
    }
    const side=max(0,face+.047),visible=1-smooth(.42,1.41,blocked);
    const head=smooth(.80*n,.86*n,p[i+1]);
    const canonical=hasFront&&hasProfile?1-.93*smooth(.02,.25,abs(c*s)):1;
    const portrait=hasFront?1+head*max(0,5.1*c-3.7):1;
    const q=side*side;
    const amount=q*q*q*q*trust*visible*canonical*portrait;
    if(amount<=1e-8)continue;
    weights[j]+=amount;
    // Blend in approximately linear light. No matte RGB from transparent
    // pixels can leak into the output, even at the edge of a thin strap.
    pixels[i]+=col[0]*col[0]*amount;
    pixels[i+1]+=col[1]*col[1]*amount;
    pixels[i+2]+=col[2]*col[2]*amount
   }
   report(.625+.275*(k+1)/views.length,'融合第 '+(k+1)+' 个视角的颜色')
  }
  let unknown=0;
  for(let j=0,i=0;i<p.length;i+=3,j++){
   const q=weights[j];
   if(q<1e-8){unknown++;continue}
   result[i]=min(255,round(sqrt(pixels[i]/q)));
   result[i+1]=min(255,round(sqrt(pixels[i+1]/q)));
   result[i+2]=min(255,round(sqrt(pixels[i+2]/q)))
  }
  // Camera-blind undersides use adjacent visible colours. Carry changes
  // only through connected mesh edges; separate limbs never bleed colour.
  if(unknown){
   for(let pass=0;pass<5&&unknown;pass++){
    pixels.fill(0);fallback.fill(0);
    for(let k=0;k<index.length;k+=3){
     for(let c=0;c<3;c++){
      const a=index[k+c];if(weights[a]>1e-8)continue;
      for(let b=1;b<=2;b++){
       const j=index[k+(c+b)%3];
       if(weights[j]<=1e-8)continue;
       pixels[3*a]+=result[3*j];pixels[3*a+1]+=result[3*j+1];pixels[3*a+2]+=result[3*j+2];fallback[a]++
      }
     }
    }
    for(let j=0;j<weights.length;j++){
     if(fallback[j]<=0||weights[j]>1e-8)continue;
     for(let i=0;i<3;i++)result[3*j+i]=round(pixels[3*j+i]/fallback[j]);
     unknown--;weights[j]=.01
    }
   }
  }
  return result
 }
 function bounds(p){
  const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];
  for(let i=0;i<p.length;i+=3)for(let k=0;k<3;k++){
   if(p[i+k]<lo[k])lo[k]=p[i+k];
   if(p[i+k]>hi[k])hi[k]=p[i+k]
  }
  return {min:lo,max:hi}
 }
 function shape(p,H,o){
  const box=bounds(p),h=box.max[1]-box.min[1],s=H/h;
  if(!(h>0&&Number.isFinite(s)))error('人物高度无效。');
  const cx=o.recenter?(box.min[0]+box.max[0])*.5:0,cz=o.recenter?(box.min[2]+box.max[2])*.5:0;
  for(let i=0;i<p.length;i+=3){
   const t=(p[i+1]-box.min[1])/h;
   const head=smooth(.825,.889,t),waist=smooth(.43,.562,t)*(1-smooth(.647,.744,t));
   const shoulder=smooth(.657,.761,t)*(1-smooth(.826,.873,t));
   const scale=1+head*(o.head-1)+waist*(o.waist-1)+shoulder*(o.shoulders-1);
   p[i]=(p[i]-cx)*s*scale;p[i+1]=t*H;
   p[i+2]=(p[i+2]-cz)*s*o.depth*(1+(o.head-1)*head*.74)
  }
  return bounds(p)
 }
 function build(input,options={},progress){
  if(!options||typeof options!=='object'||Array.isArray(options))error('建模选项无效。');
  const report=(fraction,stage)=>{if(typeof progress==='function'&&progress(fraction,stage)===false)error('建模已取消。')};
  const n=parameter(options,'resolution',144,48,MAX_SIDE);
  if(!Number.isInteger(n))error('精度须为整数。');
  const o={height:parameter(options,'height',1.72,.25,4),head:parameter(options,'head',1,.5,1.7),
   shoulders:parameter(options,'shoulders',1,.5,1.7),waist:parameter(options,'waist',1,.5,1.7),
   depth:parameter(options,'depth',1,.32,2.4),smooth:parameter(options,'smooth',1,0,3),
   human:options.human!==false,strict:options.strict===true,recenter:options.recenter===true,roundness:parameter(options,'roundness',1,0,1.22),
   limit:floor(parameter(options,'maxTriangles',MAX_TRIANGLES,2048,MAX_TRIANGLES))};
  report(0,'检查角度与轮廓');
  const {views,angleSpan}=pictures(input,options.align!==false&&!o.strict);
  const warnings=[];
  if(angleSpan<45-1e-7)warnings.push('侧面角度偏小，补拍接近 90° 的视图可以改善厚度。');
  for(let i=0;i<views.length;i++){
   prepare(views[i],n,o.strict);report(.08*(i+1)/views.length,'分析第 '+(i+1)+' 个轮廓')
  }
  const grid=envelope(views,n);
  const mesh=prune(carve(views,n,grid,o,report),n,o.strict);
  const {positions,indices}=mesh;
  report(.55,'平滑表面并保留孔洞');
  polish(positions,indices,o.smooth);
  const before=bounds(positions),H=(before.max[1]-before.min[1])/n;
  if(H<.12)error('轮廓重合范围太小。请检查头顶、脚底及缩放比例。');
  if(H<.79)warnings.push('重合高度不足画布的八成，请核对头顶和脚底。');
  if(mesh.components>1)warnings.push('轮廓交集有 '+mesh.components+' 个分离部分，请检查姿态与遮罩。');
  const normals0=normalField(positions,indices,o.smooth);
  report(.617,'计算各视角可见范围');
  const colors=colour(views,positions,indices,normals0,n,report);
  const reference=options.projection===true?{
   resolution:n,human:grid.human,
   positions:Float32Array.from(positions,v=>v/n),
   views:views.map((v,i)=>({angle:input[i].angle,offsetX:v.ox/v.w,offsetY:v.oy/v.h,extentY:v.sy/v.h}))
  }:null;
  const dims=shape(positions,o.height,o),normals=normalField(positions,indices,o.smooth),width=dims.max[0]-dims.min[0],depth=dims.max[2]-dims.min[2];
  if(depth>width*2.15)warnings.push('厚度大于宽度的两倍，请检查画面朝向。');
  const stats={views:views.length,resolution:n,vertices:positions.length/3,triangles:indices.length/3,
   height:o.height,base:0,width,depth,centerX:(dims.min[0]+dims.max[0])*.5,centerZ:(dims.min[2]+dims.max[2])*.5,
   bounds:dims,components:mesh.components,removed:mesh.removed,regularized:mesh.regularized,coverage:H,angleSpan,human:grid.human,warnings};
  report(1,'模型已生成');
  const model={positions,normals,colors,indices,stats};
  if(reference)model.reference=reference;
  return model
 }

 function validate(m){
  const p=m?.positions,n=m?.normals,c=m?.colors,t=m?.indices;
  if(!(p instanceof Float32Array)||!(n instanceof Float32Array)||!(t instanceof Uint32Array)||
   !(c instanceof Uint8Array||c instanceof Uint8ClampedArray)||p.length!==n.length||p.length!==c.length||
   p.length<9||p.length>640000*9||p.length%3||t.length<3||t.length%3||t.length>640000*3)
   error('模型属性或索引格式不正确。');
  for(let i=0;i<p.length;i++)if(!Number.isFinite(p[i]+n[i]))error('顶点或法线含无效数字。');
  for(let i=0;i<t.length;i+=3){
   const a=t[i],b=t[i+1],d=t[i+2];
   if(max(a,b,d)>=p.length/3)error('模型索引越界。');
   if(a===b||a===d||b===d)error('模型含有重复顶点的三角面。')
  }
  return {p,n,c,t,count:p.length/3}
 }
 // Wavefront's RGB extension uses normalised display-space channels after
 // each XYZ position. Faces use one-based matching position/normal indices.
 function obj(mesh){
  const {p,n,c,t}=validate(mesh),a=['# Hundred Years - visual hull, metres, +Y up\no VisualHull\n'];
  const scales=Array.from({length:256},(_,i)=>(i/255).toFixed(6)),parts=[];
  function line(s){
   a.push(s);
   if(a.length>=4096){parts.push(a.join(''));a.length=0}
  }
  for(let i=0;i<p.length;i+=3)line('v '+p[i].toFixed(7)+' '+p[i+1].toFixed(7)+' '+p[i+2].toFixed(7)+' '+
   scales[c[i]]+' '+scales[c[i+1]]+' '+scales[c[i+2]]+'\n');
  for(let i=0;i<n.length;i+=3)line('vn '+n[i].toFixed(6)+' '+n[i+1].toFixed(6)+' '+n[i+2].toFixed(6)+'\n');
  a.push('s 1\n');
  for(let i=0;i<t.length;i+=3){
   const x=t[i]+1,y=t[i+1]+1,z=t[i+2]+1;
   line('f '+x+'//'+x+' '+y+'//'+y+' '+z+'//'+z+'\n')
  }
  parts.push(a.join(''));return parts.join('')
 }
 function glb(mesh){
  const {p,n,c,t,count}=validate(mesh),box=bounds(p);
  const linear=Array.from({length:256},(_,i)=>{
   const u=i/255;return round(65535*(u<=.04045?u/12.92:((u+.055)/1.055)**2.4))
  });
  const views=[],accessors=[];
  let length=0;
  function block(bytes,componentType,type,size,target,extra={}){
   const i=views.length;views.push({byteOffset:length,byteLength:bytes,buffer:0,target});
   accessors.push({bufferView:i,byteOffset:0,componentType,type,count:size,...extra});length+=bytes
  }
  block(p.length*4,5126,'VEC3',count,34962,box);
  block(n.length*4,5126,'VEC3',count,34962);
  // Four 16-bit components preserve dark tones and keep the byte stride
  // a multiple of four, as required for GL vertex attribute alignment.
  block(count*8,5123,'VEC4',count,34962,{normalized:true});
  block(t.length*4,5125,'SCALAR',t.length,34963);
  const scene={asset:{version:'2.0',generator:'Hundred Years / Local Visual Hull'},scene:0,
   scenes:[{nodes:[0]}],nodes:[{name:'VisualHull',mesh:0}],
   meshes:[{name:'VisualHull',primitives:[{mode:4,attributes:{POSITION:0,NORMAL:1,COLOR_0:2},indices:3,material:0}]}],
   materials:[{name:'Projected colors',doubleSided:false,pbrMetallicRoughness:{baseColorFactor:[1,1,1,1],metallicFactor:0,roughnessFactor:.78}}],
   accessors,bufferViews:views,buffers:[{byteLength:length}]};
  const header=new TextEncoder().encode(JSON.stringify(scene)),jsonSize=(header.length+3)&~3;
  const buf=new ArrayBuffer(28+jsonSize+length),bytes=new Uint8Array(buf),data=new DataView(buf);
  const put=(offset,value)=>data.setUint32(offset,value,true);
  put(0,0x46546c67);put(4,2);put(8,buf.byteLength);put(12,jsonSize);put(16,0x4e4f534a);
  bytes.fill(32,20,20+jsonSize);bytes.set(header,20);
  put(20+jsonSize,length);put(24+jsonSize,0x004e4942);
  let offset=28+jsonSize;
  for(const source of [p,n])for(let i=0;i<source.length;i++,offset+=4)data.setFloat32(offset,source[i],true);
  for(let i=0;i<c.length;i+=3){
   data.setUint16(offset,linear[c[i]],true);data.setUint16(offset+2,linear[c[i+1]],true);
   data.setUint16(offset+4,linear[c[i+2]],true);data.setUint16(offset+6,65535,true);offset+=8
  }
  for(let i=0;i<t.length;i++,offset+=4)put(offset,t[i]);
  return buf
 }
 return {build,glb,obj}
})();

