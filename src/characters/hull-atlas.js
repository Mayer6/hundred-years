'use strict';
// Bake a portable texture from calibrated, segmented views. No DOM, storage,
// image codecs or network are needed. All coordinates use an upper-left UV
// origin, matching glTF. The original mesh remains the source of topology.
const HullAtlas=(()=>{
 const {min,max,abs,floor,ceil,round,sqrt,sin,cos,PI}=Math;
 const check=(ok,why)=>{if(!ok)throw new Error(why)};
 const bytes=a=>a instanceof Uint8Array||a instanceof Uint8ClampedArray;
 const clamp=(x,l,h)=>min(h,max(l,x));
 const smooth=(l,h,v)=>{const t=clamp((v-l)/(h-l),0,1);return t*t*(3-2*t)};
 const sizeOK=n=>n===1024||n===2048;
 function geometry(mesh){
  const p=mesh?.positions,t=mesh?.indices,n=mesh?.normals;
  check(p instanceof Float32Array&&n instanceof Float32Array&&p.length===n.length&&p.length>=9&&
   p.length%3===0&&p.length<=5760000&&t instanceof Uint32Array&&t.length>=3&&t.length%3===0&&
   t.length<=1920000,'请先生成有法线和三角面的模型。');
  for(let i=0;i<p.length;i++)check(Number.isFinite(p[i]+n[i])&&abs(p[i])<=32&&abs(n[i])<1.01,'模型中的顶点或法线无效。');
  for(let i=0;i<t.length;i++)check(t[i]<p.length/3,'模型索引越界。')
 }
 function calibrate(mesh,frames,side){
  geometry(mesh);
  const p=mesh?.reference?.positions,views=mesh?.reference?.views;
  check(p instanceof Float32Array&&p.length===mesh.positions.length&&bytes(mesh.colors)&&
   mesh.colors.length===p.length,'模型缺少原始投影坐标或颜色，请从多视图重新生成。');
  for(let i=0;i<p.length;i++)check(Number.isFinite(p[i])&&abs(p[i])<=3,'投影坐标超出范围。');
  check(sizeOK(side),'贴图边长应为 1024 或 2048。');
  check(Array.isArray(views)&&Array.isArray(frames)&&views.length===frames.length&&views.length>=2&&views.length<=5,
   '参考图数量与模型不一致。');
  const list=views.map((view,index)=>{
   const f=frames[index],w=f?.width,h=f?.height,pixels=f?.pixels;
   check(Number.isInteger(w)&&Number.isInteger(h)&&w>=8&&h>=8&&w<=3072&&h<=3072&&w*h<=2400000&&
    bytes(pixels)&&pixels.length===w*h*4,'参考图尺寸或颜色通道无效。');
   check(Number.isFinite(view?.angle)&&Number.isFinite(f.angle)&&abs(sin((view.angle-f.angle)*PI/360))<.0001&&
    abs(view.offsetX)<=2&&abs(view.offsetY)<=2&&view.extentY>.1&&view.extentY<=2,'参考图与校准角度不一致。');
   const angle=view.angle*PI/180,c=cos(angle),s=sin(angle);
   return {w,h,c,s,pixels,ox:view.offsetX,oy:view.offsetY,sy:view.extentY,quality:1}
  });
  if(list.some(v=>v.c>.997)&&list.some(v=>abs(v.s)>.997)){
   for(const v of list)v.quality=1-.93*smooth(.02,.25,abs(v.c*v.s))
  }
  return list
 }

 // Choose a locally well-conditioned orthographic chart for each triangle.
 // A flat normal prevents UV folds. Smooth normals share a chart over noisy
 // geometry. Adjacent faces are linked through a *common edge*, not just
 // a collision between two projections onto the same canvas position.
 const uAxis=[0,2,0,2,0,0],uSign=[1,1,-1,-1,1,1];
 const vAxis=[1,1,1,1,2,2],vSign=[-1,-1,-1,-1,1,-1];
 function charts(mesh){
  const p=mesh.reference.positions,t=mesh.indices,n=mesh.normals,N=p.length/3,F=t.length/3;
  const label=new Int8Array(F),first=new Int32Array(N),next=new Int32Array(t.length);
  const face=new Float32Array(6),average=new Float32Array(6);
  first.fill(-1);
  for(let i=0;i<t.length;i++){const j=t[i];next[i]=first[j];first[j]=i}
  for(let f=0;f<F;f++){
   const i=3*f,a=t[i]*3,b=t[i+1]*3,d=t[i+2]*3;
   const ux=p[b]-p[a],uy=p[b+1]-p[a+1],uz=p[b+2]-p[a+2];
   const vx=p[d]-p[a],vy=p[d+1]-p[a+1],vz=p[d+2]-p[a+2];
   const x=uy*vz-uz*vy,y=uz*vx-ux*vz,z=ux*vy-uy*vx;
   const r=1/max(1e-20,sqrt(x*x+y*y+z*z));
   face[0]=z*r;face[1]=-x*r;face[2]=-face[0];face[3]=-face[1];face[4]=y*r;face[5]=-face[4];
   average[0]=(n[a+2]+n[b+2]+n[d+2])/3;average[1]=-(n[a]+n[b]+n[d])/3;
   average[2]=-average[0];average[3]=-average[1];
   average[4]=(n[a+1]+n[b+1]+n[d+1])/3;average[5]=-average[4];
   let best=-9,k=0;
   for(let j=0;j<6;j++){
    if(face[j]<.226)continue;
    const score=face[j]*.25+average[j]*.75+(j===0?.056:0);
    if(score>best){best=score;k=j}
   }
   check(best>-9,'网格有面积为零的面，无法展开贴图。');
   // A separate portrait island gives the eyes and hair a larger budget.
   if(k<4&&(p[a+1]+p[b+1]+p[d+1])>2.505)k+=6;
   label[f]=k
  }
  const queue=new Uint32Array(F),result=[];
  const nextEdge=i=>i%3===2?i-2:i+1;
  for(let seed=0;seed<F;seed++){
   const k=label[seed];if(k<0)continue;
   const axis=k%6,ux=uAxis[axis],vx=vAxis[axis],su=uSign[axis],sv=vSign[axis];
   let l=Infinity,r=-Infinity,h=Infinity,b=-Infinity,at=0,end=1;
   queue[0]=seed;label[seed]=-1;
   while(at<end){
    const i=queue[at++]*3;
    for(let j=i;j<i+3;j++){
     const a=t[j],q=t[nextEdge(j)],u=p[3*a+ux]*su,v=p[3*a+vx]*sv;
     l=min(l,u);r=max(r,u);h=min(h,v);b=max(b,v);
     for(let e=first[q];e!==-1;e=next[e]){
      const candidate=floor(e/3);
      if(label[candidate]!==k||t[nextEdge(e)]!==a)continue;
      label[candidate]=-1;queue[end++]=candidate;break
     }
    }
   }
   const factor=k===6?1.83:k>=6?1.16:k===0?1.23:k>=4?.81:1;
   const w=r-l,d=b-h,rotate=w<d;
   result.push({faces:queue.slice(0,end),axis,l,h,rotate,factor,w:max(w,d)*factor,hgt:min(w,d)*factor});
   check(result.length<=16000,'网格碎片过多，请清理遮罩或降低建模精度。')
  }
  return result
 }
 function unwrap(mesh,size){
  const islands=charts(mesh),t=mesh.indices,p=mesh.reference.positions;
  const padding=size===2048?3:2;
  islands.sort((a,b)=>b.hgt-a.hgt||b.w-a.w);
  function attempt(scale){
   let level=0;
   const shelves=[];
   for(const chart of islands){
    const w=ceil(chart.w*scale)+1+2*padding,h=ceil(chart.hgt*scale)+1+2*padding;
    if(w>size||h>size)return false;
    let row=null;
    for(const s of shelves)if(s.used+w<=size&&s.h>=h&&(!row||s.h<row.h))row=s;
    if(!row){
     if(level+h>size)return false;
     row={y:level,h,used:0};level+=h;shelves.push(row)
    }
    chart.x=row.used;chart.y=row.y;chart.width=w;chart.height=h;row.used+=w
   }
   return true
  }
  let best=0,hi=size*8;
  for(let i=0;i<16;i++){
   const mid=(best+hi)*.5;
   if(attempt(mid))best=mid;else hi=mid
  }
  check(best>size*.115&&attempt(best),'贴图无法容纳全部碎片。请调低建模精度或提高贴图尺寸。');
  const indices=new Uint32Array(t.length),source=new Uint32Array(t.length),uv=new Float32Array(t.length*2);
  const lookup=new Int32Array(p.length/3);lookup.fill(-1);
  let count=0;
  for(const chart of islands){
   const {axis,l,h,x,y,rotate,factor,faces}=chart,scale=best*factor,start=count;
   for(const f of faces){
    for(let i=3*f;i<3*f+3;i++){
     const a=t[i];let j=lookup[a];
     if(j<start){
      j=count++;lookup[a]=j;source[j]=a;
      const u=(uSign[axis]*p[3*a+uAxis[axis]]-l)*scale;
      const v=(vSign[axis]*p[3*a+vAxis[axis]]-h)*scale;
      uv[2*j]=(x+padding+.5+(rotate?v:u))/size;
      uv[2*j+1]=(y+padding+.5+(rotate?u:v))/size
     }
     indices[i]=j
    }
   }
  }
  return {indices,source:source.slice(0,count),uv:uv.slice(0,count*2),islands,padding,scale:best}
 }

 // Project the unshaped surface before painting. A close garment can
 // hide a limb in one source but leave it visible in a second source.
 function cameraDepth(v,p,t){
  const ratio=min(1,1024/max(v.w,v.h));
  const w=v.dw=max(8,round(v.w*ratio)),h=v.dh=max(8,round(v.h*ratio));
  const depth=v.depth=new Float32Array(w*h),projected=new Float32Array(p.length);
  depth.fill(-100);
  for(let i=0;i<p.length;i+=3){
   projected[i]=(v.ox+p[i]*v.c+p[i+2]*v.s)*w-.5;
   projected[i+1]=(v.oy+(1-p[i+1])*v.sy)*h-.5;
   projected[i+2]=-p[i]*v.s+p[i+2]*v.c
  }
  for(let i=0;i<t.length;i+=3){
   const a=3*t[i],b=3*t[i+1],c=3*t[i+2],x=projected[a],y=projected[a+1],z=projected[a+2];
   const dx=projected[b]-x,dy=projected[b+1]-y,dz=projected[b+2]-z;
   const ex=projected[c]-x,ey=projected[c+1]-y,ez=projected[c+2]-z;
   const det=dx*ey-dy*ex;if(abs(det)<1e-8)continue;
   const left=max(0,ceil(x+min(0,dx,ex))),right=min(w-1,floor(x+max(0,dx,ex)));
   const top=max(0,ceil(y+min(0,dy,ey))),bottom=min(h-1,floor(y+max(0,dy,ey)));
   for(let j=top;j<=bottom;j++)for(let k=left;k<=right;k++){
    const u=((k-x)*ey-(j-y)*ex)/det,v=(dx*(j-y)-dy*(k-x))/det;
    if(u<-.0001||v<-.0001||u+v>1.0001)continue;
    const q=j*w+k;
    depth[q]=max(depth[q],z+u*dz+v*ez)
   }
  }
 }
 // Bilinear filtering is alpha-weighted. Matte RGB is never included,
 // even where only one of the four neighbouring samples is foreground.
 function read(v,u,t,colour){
  const px=u*v.w-.5,py=t*v.h-.5,x=floor(px),y=floor(py),dx=px-x,dy=py-y;
  let r=0,g=0,b=0,sum=0;
  for(let j=0;j<2;j++)for(let k=0;k<2;k++){
   const i=4*(clamp(y+j,0,v.h-1)*v.w+clamp(x+k,0,v.w-1));
   const a=v.pixels[i+3];if(a<128)continue;
   const weight=(j?dy:1-dy)*(k?dx:1-dx)*a;
   sum+=weight;r+=v.pixels[i]*weight;g+=v.pixels[i+1]*weight;b+=v.pixels[i+2]*weight
  }
  if(sum<1)return 0;
  colour[0]=r/sum;colour[1]=g/sum;colour[2]=b/sum;return sum/255
 }

 // Evaluate the same orthographic rays and depth tolerance used by the
 // interactive projection viewer. Static baking favours a stable frontal
 // portrait instead of changing the blend with the observer's viewpoint.
 function paint(mesh,views,layout,size,report){
  const {indices,uv,islands}=layout,t=mesh.indices,p=mesh.reference.positions,n=mesh.normals,c=mesh.colors;
  const pixels=new Uint8Array(size*size*4),colour=new Float32Array(3);
  const unit=1/clamp(Number(mesh.reference.resolution??mesh.stats?.resolution)||144,48,320);
  const hasFront=views.some(v=>v.c>.997),person=(mesh.reference.human??mesh.stats?.human)===true&&hasFront;
  // Use measured scanlines instead of a fixed forehead height. A source
  // may be cropped just above the head or include several percent margin.
  let minY=1,maxY=0;
  if(person)for(let i=1;i<p.length;i+=3){minY=min(minY,p[i]);maxY=max(maxY,p[i])}
  const invSpan=1/max(.15,maxY-minY);
  // Compare the neck band with the upper head. A standing subject with
  // hair covering the neck needs a wider frontal blend. On short hair
  // this would paint the ear twice, once from the front and once in profile.
  let curtain=0;
  if(person){
   let neck=0,temple=0;
   for(let i=0;i<p.length;i+=3){
    const row=(p[i+1]-minY)*invSpan;
    if(row>.851&&row<.873)neck=max(neck,abs(p[i]));
    if(row>.902&&row<.956)temple=max(temple,abs(p[i]))
   }
   curtain=smooth(.58,.839,neck/max(.02,temple))
  }
  let covered=0,projected=0,samples=0,fallbacks=0,seen=0,duplicates=0;
  function shade(a,b,d,A,B,D,index){
   const x=p[a]*A+p[b]*B+p[d]*D,y=p[a+1]*A+p[b+1]*B+p[d+1]*D,z=p[a+2]*A+p[b+2]*B+p[d+2]*D;
   const nx=n[a]*A+n[b]*B+n[d]*D,nz=n[a+2]*A+n[b+2]*B+n[d+2]*D;
   const h=(y-minY)*invSpan,ax=abs(x),az=abs(z);
   const head=person?smooth(.804,.843,h):0;
   // On a visual hull the frontal cheek and the hair behind it can
   // share an edge. Side plates then paint a patch of cheek on the hair.
   // Prefer the front plate throughout the anterior head, and fade into
   // the profile before the ears. Orthographic projection is calibrated
   // on the original, unshaped geometry, independent of pose or colour.
   const temple=smooth(.879,.927,h);
   const brow=smooth(-.009,.016,z)*head*(1-smooth(.048,.067,ax))*(1-smooth(.945,.975,h));
   const jaw=(1-temple)*head*smooth(-.012,.012,z);
   const chin=smooth(-.015,.008,z)*head*(1-smooth(.886,.917,h));
   const wideHead=curtain*max(brow,jaw,chin);
   const shortHead=(1-curtain)*head*smooth(.015,.041,z)*(1-smooth(.023,.041,ax));
   const lock=wideHead+shortHead;
   // A profile may contain a glove in front of the hips. Prefer an
   // unobstructed front/back ray within this central overlap band.
   const overlap=person?smooth(.404,.474,y)*(1-smooth(.595,.662,y))*(1-smooth(.106,.118,ax)):0;
   const sleeve=person?smooth(.51,.631,h)*(1-smooth(.739,.844,h))*smooth(.081,.109,ax)*smooth(.002,.031,az):0;
   let sum=0,r=0,g=0,blue=0;
   for(const v of views){
    const facing=nz*v.c-nx*v.s;
    const frontal=v.c>.997,central=abs(v.c)>.997;
    if(facing<=-.069&&!(central&&z*v.c>0&&(overlap||sleeve||frontal&&lock)))continue;
    const u=x*v.c+z*v.s+v.ox,t=(1-y)*v.sy+v.oy;
    if(u<0||u>=1||t<0||t>=1)continue;
    const f=v.depth[floor(t*v.dh)*v.dw+floor(u*v.dw)];
    if(f< -5)continue;
    const delta=f-(z*v.c-x*v.s);
    const tol=unit*(1.64-.8*smooth(.05,.55,facing))+.5/min(v.dw,v.dh);
    const cover=1-smooth(.26*tol,1.16*tol,delta);if(cover<.003)continue;
    const alpha=read(v,u,t,colour);if(alpha<.14)continue;
    const main=central?max(overlap,sleeve*.954)*smooth(-.009,.009,z*v.c)*.93:0;
    const q=max(0,facing+.079,main,frontal?lock*1.074:0),q2=q*q;
    const trust=(frontal?1+3.1*head:1-lock*.984)*(abs(v.s)>.02?1-max(overlap,sleeve*.784):1);
    const weight=q2*q2*q2*q2*cover*smooth(.14,.91,alpha)*v.quality*trust;
    if(weight<1e-10)continue;
    r+=weight*colour[0]*colour[0];g+=weight*colour[1]*colour[1];blue+=weight*colour[2]*colour[2];sum+=weight
   }
   // At hip level a glove in a profile plate may hide a sizeable area.
   // Carry the closest unobstructed garment colour out from the same
   // scanline. Never sample a blank or unprojected source pixel.
   if(overlap>.001&&abs(nx)>.2&&abs(x)>.047&&sum<.94){
    const carry=overlap*(1-smooth(.093,.113,abs(x)))*smooth(.24,.92,abs(nx))*
      smooth(.047,.069,abs(x))*(1-smooth(.15,.94,sum));
    for(const v of views){
     if(abs(v.c)<.997)continue;
     const u=Math.sign(x)*min(.074,abs(x)*.888)*v.c+v.ox,t=(1-y)*v.sy+v.oy;
     if(u<0||t<0||u>=1||t>=1)continue;
     if(v.depth[floor(t*v.dh)*v.dw+floor(u*v.dw)]< -5)continue;
     const weight=carry*smooth(-.023,.027,z*v.c)*.48;
     if(weight<1e-10||read(v,u,t,colour)<.14)continue;
     r+=weight*colour[0]*colour[0];g+=weight*colour[1]*colour[1];
     blue+=weight*colour[2]*colour[2];sum+=weight
    }
   }
   const k=index*4;
   if(pixels[k+3]===0){covered++;if(sum>.000001)projected++}else duplicates++;
   const use=smooth(.000001,.00032,sum);
   if(use<.999){
    fallbacks++;
    for(let j=0;j<3;j++)pixels[k+j]=round((c[a+j]*A+c[b+j]*B+c[d+j]*D)*(1-use))
   }
   if(use>0){
    const left=(use<.999?1:0);
    pixels[k]=min(255,round(sqrt(r/sum)*use+left*pixels[k]));
    pixels[k+1]=min(255,round(sqrt(g/sum)*use+left*pixels[k+1]));
    pixels[k+2]=min(255,round(sqrt(blue/sum)*use+left*pixels[k+2]))
   }
   pixels[k+3]=255;samples++
  }
  for(const chart of islands){
   for(const f of chart.faces){
    const i=f*3,a=t[i]*3,b=t[i+1]*3,d=t[i+2]*3;
    const ia=indices[i]*2,ib=indices[i+1]*2,id=indices[i+2]*2;
    const x=uv[ia]*size-.5,y=uv[ia+1]*size-.5,dx=(uv[ib]-uv[ia])*size,dy=(uv[ib+1]-uv[ia+1])*size;
    const ex=(uv[id]-uv[ia])*size,ey=(uv[id+1]-uv[ia+1])*size,det=dx*ey-dy*ex;
    const left=ceil(x+min(0,dx,ex)),right=floor(x+max(0,dx,ex));
    const top=ceil(y+min(0,dy,ey)),bottom=floor(y+max(0,dy,ey));
    const before=samples;
    if(abs(det)>1e-10)for(let row=top;row<=bottom;row++)for(let col=left;col<=right;col++){
     const B=((col-x)*ey-(row-y)*ex)/det,D=(dx*(row-y)-dy*(col-x))/det,A=1-B-D;
     if(min(A,B,D)<-1e-6)continue;
     shade(a,b,d,A,B,D,row*size+col)
    }
    // A sliver thinner than one texel can be a belt seam or a fingertip.
    // It may claim a nearby unused centre, never overwrite a larger face.
    if(samples===before){
     const at=round(y+(dy+ey)/3)*size+round(x+(dx+ex)/3);
     if(!pixels[at*4+3])shade(a,b,d,1/3,1/3,1/3,at)
    }
    if((++seen&4095)===0)report(.28+.63*seen/(t.length/3),'烘焙衣饰与面部细节')
   }
  }
  // Grow colours through the gutters only inside each chart's allocation.
  // Blank atlas space stays transparent black. No original image rectangle
  // is ever spliced into the exported texture.
  for(const chart of islands){
   const {x,y,width,height}=chart;
   for(let pass=1;pass<=layout.padding;pass++){
    const flag=255-pass;
    for(let r=y;r<y+height;r++)for(let j=x;j<x+width;j++){
     const at=4*(r*size+j);
     if(pixels[at+3])continue;
     let red=0,green=0,blue=0,count=0;
     for(let dy=-1;dy<=1;dy++){
      if(r+dy<y||r+dy>=y+height)continue;
      for(let dx=-1;dx<=1;dx++){
       if(j+dx<x||j+dx>=x+width)continue;
       const k=at+4*(size*dy+dx);if(pixels[k+3]<=flag)continue;
       red+=pixels[k];green+=pixels[k+1];blue+=pixels[k+2];count++
      }
     }
     if(count){
      pixels[at]=round(red/count);pixels[at+1]=round(green/count);pixels[at+2]=round(blue/count);pixels[at+3]=flag
     }
    }
   }
  }
  let painted=0;
  for(let i=3;i<pixels.length;i+=4)if(pixels[i]){pixels[i]=255;painted++}
  return {pixels,stats:{covered,painted,projections:projected,overlaps:duplicates,fallbacks,samples,
   scale:layout.scale,islands:islands.length,padding:layout.padding}}
 }
 function bake(mesh,frames,options={},progress){
  const size=options?.size??2048;
  const report=(q,s)=>{if(typeof progress==='function')check(progress(q,s)!==false,'贴图烘焙已取消。')};
  report(0,'检查模型与视图');
  const views=calibrate(mesh,frames,size),layout=unwrap(mesh,size);
  report(.13,'展开模型贴图');
  for(let i=0;i<views.length;i++){
   cameraDepth(views[i],mesh.reference.positions,mesh.indices);report(.13+.15*(i+1)/views.length,'检查各视图遮挡')
  }
  const {pixels,stats}=paint(mesh,views,layout,size,report);
  report(1,'贴图烘焙完成');
  const {indices,source,uv}=layout;
  return {width:size,height:size,pixels,indices,source,uv,stats}
 }

 // Portable PNG encoder. The fixed DEFLATE codebook and distance-one
 // runs keep the blank gutters small without a codec, canvas or async API.
 function png(pixels,w,h){
  const data=new Uint8Array((w*3+1)*h);
  let p=0;
  for(let y=0;y<h;y++){
   let j=y*(w*3+1)+1;
   for(let x=0;x<w;x++,p+=4){
    data[j++]=pixels[p];data[j++]=pixels[p+1];data[j++]=pixels[p+2]
   }
  }
  const stream=new Uint8Array(128+ceil(data.length*1.14));
  stream[0]=120;stream[1]=1;
  let at=2,buffer=0,available=0;
  function bits(x,n){
   buffer|=x<<available;available+=n;
   while(available>=8){stream[at++]=buffer&255;buffer>>>=8;available-=8}
  }
  const codes=new Uint16Array(288),lengths=new Uint8Array(288);
  for(let i=0;i<288;i++){
   let value=i<144?48+i:i<256?400+i-144:i<280?i-256:i-280+192;
   const n=lengths[i]=i<144?8:i<256?9:i<280?7:8;
   let reversed=0;
   for(let j=0;j<n;j++){reversed=(reversed<<1)|(value&1);value>>>=1}
   codes[i]=reversed
  }
  const bases=[3,4,5,6,7,8,9,10,11,13,15,17,19,23,27,31,35,43,51,59,67,83,99,115,131,163,195,227,258];
  const runCode=new Uint8Array(259),extra=new Uint8Array(29);
  for(let j=0;j<bases.length;j++){
   runCode.fill(j,bases[j],bases[j+1]??259);extra[j]=j===28?0:max(0,(j>>2)-1)
  }
  bits(3,3);
  for(let i=0;i<data.length;){
   const value=data[i];let end=i;
   if(i&&data[i-1]===value){
    const last=min(data.length,i+258);while(end<last&&data[end]===value)end++
   }
   if(end-i>=3){
    const code=runCode[end-i],symbol=257+code;
    bits(codes[symbol],lengths[symbol]);bits(end-i-bases[code],extra[code]);bits(0,5);i=end
   }else{
    bits(codes[value],lengths[value]);i++
   }
  }
  bits(codes[256],lengths[256]);if(available)stream[at++]=buffer&255;
  let a=1,b=0;
  for(let k=0;k<data.length;){
   const next=min(data.length,k+5552);
   while(k<next){a+=data[k++];b+=a}
   a%=65521;b%=65521
  }
  stream[at++]=b>>>8;stream[at++]=b;stream[at++]=a>>>8;stream[at++]=a;
  const header=new Uint8Array(13),dims=new DataView(header.buffer);
  dims.setUint32(0,w);dims.setUint32(4,h);header[8]=8;header[9]=2;
  const crcTable=new Uint32Array(256);
  for(let i=0;i<256;i++){
   let code=i;
   for(let j=0;j<8;j++)code=(code>>>1)^((code&1)?0xedb88320:0);
   crcTable[i]=code
  }
  const result=new Uint8Array(8+12*3+13+at),view=new DataView(result.buffer);
  result.set([137,80,78,71,13,10,26,10]);let pos=8;
  function chunk(type,body){
   view.setUint32(pos,body.length,false);pos+=4;
   const first=pos;
   for(let j=0;j<4;j++)result[pos++]=type.charCodeAt(j);
   result.set(body,pos);pos+=body.length;
   let crc=-1;
   for(let j=first;j<pos;j++)crc=(crc>>>8)^crcTable[(crc^result[j])&255];
   view.setUint32(pos,~crc,false);pos+=4
  }
  chunk('IHDR',header);chunk('IDAT',stream.subarray(0,at));chunk('IEND',new Uint8Array(0));
  return result
 }
 function verify(mesh,atlas){
  geometry(mesh);
  const {height:h,width:w,pixels,indices:t,source,uv}=atlas||{};
  check(sizeOK(w)&&w===h&&bytes(pixels)&&pixels.length===w*h*4,'模型贴图像素无效。');
  check(t instanceof Uint32Array&&source instanceof Uint32Array&&uv instanceof Float32Array&&
    t.length===mesh.indices.length&&source.length>=3&&source.length<=t.length&&uv.length===source.length*2,
    '贴图展开的索引格式无效。');
  const seen=new Uint8Array(source.length);
  for(let i=0;i<t.length;i++){
   check(t[i]<source.length&&source[t[i]]===mesh.indices[i],'贴图与原网格的索引不匹配。');
   seen[t[i]]=1
  }
  for(let i=0;i<seen.length;i++)check(seen[i]===1,'贴图存在未使用的顶点。');
  for(let i=0;i<uv.length;i++)check(uv[i]>=0&&uv[i]<=1,'纹理坐标越界。')
 }
 function glb(mesh,atlas=mesh?.atlas){
  verify(mesh,atlas);
  const {height:h,width:w,pixels,indices,source,uv}=atlas,p=mesh.positions,n=mesh.normals;
  const texture=png(pixels,w,h),N=source.length;
  const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];
  for(const j of source)for(let k=0;k<3;k++){lo[k]=min(lo[k],p[3*j+k]);hi[k]=max(hi[k],p[3*j+k])}
  const bufferViews=[],accessors=[];
  let size=0;
  function block(bytes,componentType,type,count,target,options={}){
   const index=bufferViews.length;
   const view={buffer:0,byteLength:bytes,byteOffset:size};
   if(target)view.target=target;
   bufferViews.push(view);size+=(bytes+3)&~3;
   if(componentType)accessors.push({bufferView:index,byteOffset:0,componentType,type,count,...options})
  }
  block(12*N,5126,'VEC3',N,34962,{min:lo,max:hi});
  block(12*N,5126,'VEC3',N,34962);
  block(8*N,5126,'VEC2',N,34962);
  block(indices.length*4,5125,'SCALAR',indices.length,34963);
  block(texture.length);
  const scene={asset:{version:'2.0',generator:'Hundred Years / Local Texture Bake'},scene:0,
   scenes:[{nodes:[0]}],nodes:[{name:'VisualHull',mesh:0}],
   meshes:[{name:'VisualHull',primitives:[{mode:4,attributes:{POSITION:0,NORMAL:1,TEXCOORD_0:2},indices:3,material:0}]}],
   materials:[{name:'Baked surface',pbrMetallicRoughness:{baseColorTexture:{index:0,texCoord:0},metallicFactor:0,roughnessFactor:.79}}],
   textures:[{source:0,sampler:0}],samplers:[{wrapS:33071,wrapT:33071,magFilter:9729,minFilter:9987}],
   images:[{bufferView:4,mimeType:'image/png'}],accessors,bufferViews,buffers:[{byteLength:size}]};
  const header=new TextEncoder().encode(JSON.stringify(scene)),json=(header.length+3)&~3;
  const buffer=new ArrayBuffer(28+json+size),data=new DataView(buffer),bytes=new Uint8Array(buffer);
  const u32=(at,value)=>data.setUint32(at,value,true);
  u32(0,0x46546c67);u32(4,2);u32(8,buffer.byteLength);u32(12,json);u32(16,0x4e4f534a);
  bytes.fill(32,20,20+json);bytes.set(header,20);u32(20+json,size);u32(24+json,0x004e4942);
  let cursor=28+json;
  for(const attribute of [p,n]){
   for(const j of source)for(let k=0;k<3;k++,cursor+=4)data.setFloat32(cursor,attribute[3*j+k],true)
  }
  for(let i=0;i<uv.length;i++,cursor+=4)data.setFloat32(cursor,uv[i],true);
  for(let i=0;i<indices.length;i++,cursor+=4)u32(cursor,indices[i]);
  bytes.set(texture,cursor);return buffer
 }
 return {bake,glb}
})();

