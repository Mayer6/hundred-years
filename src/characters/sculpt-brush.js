'use strict';
// Local, topology-preserving sculpting in model metres. Only positions,
// normals and bounds belong to the working copy. Textures, colour, UV seams,
// reference cameras and triangle order remain attached to the same points.
const SculptBrush=(()=>{
 const {min,max,abs,sqrt,floor,hypot}=Math,finite=Number.isFinite;
 const empty=new Uint32Array(0);
 const fail=message=>{throw Error(message)};
 const param=(v,lo,hi,name)=>{
  if(!finite(v)||v<lo||v>hi)fail(name+'超出有效范围。');
  return v
 };
 const vec=(v,name)=>{
  if(!v||v.length!==3||!finite(v[0])||!finite(v[1])||!finite(v[2]))fail(name+'需要三个有限数值。');
  return v
 };
 const ease=x=>{const t=max(0,min(1,x));return t*t*(3-2*t)};
 const distance=(p,i,x,y,z)=>{
  const a=p[i]-x,b=p[i+1]-y,c=p[i+2]-z;return a*a+b*b+c*c
 };
 function create(source,options={}){
  const pos=source?.positions,norm=source?.normals,t=source?.indices;
  if(!(pos instanceof Float32Array)||!(norm instanceof Float32Array)||pos.length!==norm.length||
   pos.length<9||pos.length>5760000||pos.length%3||!(t instanceof Uint32Array||t instanceof Uint16Array)||
   t.length<3||t.length%3||t.length>1920000)fail('请提供有索引和法线的有效人物网格。');
  if(!options||typeof options!=='object')fail('雕刻设置无效。');
  const axis=param(options.mirrorX??0,-4,4,'镜像中心');
  const maxUndo=floor(param(options.history??32,1,128,'撤销次数'));
  const maxBytes=floor(param(options.historyBytes??24*1024*1024,1024,96*1024*1024,'撤销内存'));
  const p=new Float32Array(pos),n=new Float32Array(norm),V=p.length/3,F=t.length/3;
  const stats={...source.stats,vertices:V,triangles:F};
  const mesh={...source,positions:p,normals:n,stats};
  const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];
  function bounds(){
   lo.fill(Infinity);hi.fill(-Infinity);
   for(let i=0;i<p.length;i+=3){
    for(let j=0;j<3;j++){const x=p[i+j];if(x<lo[j])lo[j]=x;if(x>hi[j])hi[j]=x}
   }
   stats.base=lo[1];stats.height=hi[1]-lo[1];stats.width=hi[0]-lo[0];stats.depth=hi[2]-lo[2];
   stats.centerX=(lo[0]+hi[0])*.5;stats.centerZ=(lo[2]+hi[2])*.5;
   stats.bounds={min:lo.slice(),max:hi.slice()}
  }
  for(let i=0;i<p.length;i+=3){
   const m=n[i]*n[i]+n[i+1]*n[i+1]+n[i+2]*n[i+2];
   if(!(max(abs(p[i]),abs(p[i+1]),abs(p[i+2]))<=32)||!(m>=1e-8&&m<=16))fail('顶点位置或法线无效。')
  }
  bounds();
  const size=max(stats.height,stats.width,stats.depth);
  if(!(size>1e-5&&size<32))fail('模型尺寸异常，无法使用雕刻笔。');
  const ground=lo[1],wardrobe=stats.height>=1.3&&stats.height<=2.24&&stats.width>=.12&&
   stats.width<=2.63&&stats.depth>=.035&&stats.depth<=1.65&&abs(ground)<.145&&
   lo[0]>=-1.8&&hi[0]<=1.8&&lo[2]>=-1.8&&hi[2]<=1.8&&hi[1]<=2.28;
  const floorLock=options.lockGround!==false&&wardrobe;
  const ceiling=wardrobe?max(hi[1],min(2.27999,ground+2.23999)):hi[1]+size*.35;
  const bottom=floorLock?ground:wardrobe?-.14499:ground-size*.35;
  const left=wardrobe?max(-1.8,lo[0]-.35*size):lo[0]-.35*size;
  const right=wardrobe?min(1.8,hi[0]+.35*size):hi[0]+.35*size;
  const back=wardrobe?max(-1.8,lo[2]-.35*size):lo[2]-.35*size;
  const front=wardrobe?min(1.8,hi[2]+.35*size):hi[2]+.35*size;
  const initialStats=source.stats?{...source.stats}:{...stats};
  function resetStats(){
   for(const key of Object.keys(stats))if(!(key in initialStats))delete stats[key];
   Object.assign(stats,initialStats)
  }
  if(source.stats&&source.stats.vertices===V&&source.stats.triangles===F)resetStats();
  // Compressed rows of incident face numbers. No object for every edge.
  const offsets=new Uint32Array(V+1),faces=new Uint32Array(t.length);
  for(let i=0;i<t.length;i+=3){
   const a=t[i],b=t[i+1],c=t[i+2];
   if(a>=V||b>=V||c>=V||a===b||b===c||c===a)fail('雕刻网格的索引越界或重复。');
   offsets[a+1]++;offsets[b+1]++;offsets[c+1]++
  }
  for(let i=0;i<V;i++)offsets[i+1]+=offsets[i];
  const cursor=offsets.slice(0,V);
  for(let j=0;j<t.length;j++)faces[cursor[t[j]]++]=floor(j/3);

  // Coarse bounds over consecutive face groups accelerate projected
  // occlusion tests. Only blocks touched by a deformation need refitting.
  const blocks=Math.ceil(F/64),box=new Float32Array(blocks*6);
  const marked=new Uint8Array(blocks),pending=new Uint32Array(blocks);
  function refitBlock(index){
   let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity,z0=Infinity,z1=-Infinity;
   for(let j=192*index,end=min(t.length,j+192);j<end;j++){
    const i=3*t[j],a=p[i],b=p[i+1],c=p[i+2];
    x0=min(x0,a);x1=max(x1,a);y0=min(y0,b);y1=max(y1,b);z0=min(z0,c);z1=max(z1,c)
   }
   const j=6*index;
   box[j]=(x0+x1)*.5;box[j+1]=(y0+y1)*.5;box[j+2]=(z0+z1)*.5;
   box[j+3]=(x1-x0)*.5;box[j+4]=(y1-y0)*.5;box[j+5]=(z1-z0)*.5
  }
  for(let i=0;i<blocks;i++)refitBlock(i);
  function refit(ids){
   let count=0;
   for(const v of ids)for(let j=offsets[v];j<offsets[v+1];j++){
    const b=faces[j]>>>6;if(marked[b])continue;
    marked[b]=1;pending[count++]=b
   }
   for(let j=0;j<count;j++){const b=pending[j];refitBlock(b);marked[b]=0}
  }
  // Bin the candidate vertices, not screen pixels. A thin occluder is
  // tested at the exact camera ray through a vertex, independent of zoom.
  function visible(list,x,y,z,vx,vy,vz,R){
   const q=list.length;if(!q)return;
   const h=abs(vy)<.95?hypot(vx,vz):hypot(vy,vz);
   const ax=abs(vy)<.95?vz/h:0,ay=abs(vy)<.95?0:-vz/h,az=abs(vy)<.95?-vx/h:vy/h;
   const bx=vy*az-vz*ay,by=vz*ax-vx*az,bz=vx*ay-vy*ax;
   const side=min(96,max(6,Math.ceil(sqrt(q)))),mid=side/2,scale=mid/R;
   const head=new Int32Array(side*side).fill(-1),next=new Int32Array(q),points=new Float32Array(3*q);
   const eps=max(size*1e-6,R*1e-5);
   let low=Infinity;
   for(let j=0;j<q;j++){
    const i=list[j]*3,X=p[i]-x,Y=p[i+1]-y,Z=p[i+2]-z,k=3*j;
    const u=points[k]=X*ax+Y*ay+Z*az,v=points[k+1]=X*bx+Y*by+Z*bz;
    const d=points[k+2]=X*vx+Y*vy+Z*vz;
    const cell=min(side-1,max(0,floor(u*scale+mid)))+side*min(side-1,max(0,floor(v*scale+mid)));
    next[j]=head[cell];head[cell]=j;low=min(low,d)
   }
   for(let block=0;block<blocks;block++){
    const k=6*block,X=box[k]-x,Y=box[k+1]-y,Z=box[k+2]-z,rx=box[k+3],ry=box[k+4],rz=box[k+5];
    if(abs(X*ax+Y*ay+Z*az)>R+rx*abs(ax)+ry*abs(ay)+rz*abs(az)||
      abs(X*bx+Y*by+Z*bz)>R+rx*abs(bx)+ry*abs(by)+rz*abs(bz)||
      X*vx+Y*vy+Z*vz+rx*abs(vx)+ry*abs(vy)+rz*abs(vz)<low+eps)continue;
    for(let f=192*block,end=min(t.length,f+192);f<end;f+=3){
     const i=3*t[f],j=3*t[f+1],l=3*t[f+2];
     const x0=p[i]-x,y0=p[i+1]-y,z0=p[i+2]-z,x1=p[j]-x,y1=p[j+1]-y,z1=p[j+2]-z;
     const x2=p[l]-x,y2=p[l+1]-y,z2=p[l+2]-z;
     const a=x0*ax+y0*ay+z0*az,b=x1*ax+y1*ay+z1*az,c=x2*ax+y2*ay+z2*az;
     const u0=min(a,b,c),u1=max(a,b,c);if(u0>R||u1< -R)continue;
     const d=x0*bx+y0*by+z0*bz,e=x1*bx+y1*by+z1*bz,g=x2*bx+y2*by+z2*bz;
     const v0=min(d,e,g),v1=max(d,e,g);if(v0>R||v1< -R)continue;
     const A=x0*vx+y0*vy+z0*vz,B=x1*vx+y1*vy+z1*vz,C=x2*vx+y2*vy+z2*vz;
     if(max(A,B,C)<=low+eps)continue;
     const du=b-a,dv=e-d,eu=c-a,ev=g-d,det=du*ev-dv*eu;
     if(abs(det)<1e-15)continue;
     const left=max(0,floor((u0-eps)*scale+mid)),right=min(side-1,floor((u1+eps)*scale+mid));
     const bottom=max(0,floor((v0-eps)*scale+mid)),top=min(side-1,floor((v1+eps)*scale+mid));
     for(let row=bottom;row<=top;row++)for(let col=left;col<=right;col++){
      for(let r=head[row*side+col];r!==-1;r=next[r]){
       const v=list[r];if(visit[v]===3||t[f]===v||t[f+1]===v||t[f+2]===v)continue;
       const U=points[3*r]-a,W=points[3*r+1]-d;
       const s=(U*ev-W*eu)/det,h=(du*W-dv*U)/det;
       if(s< -1e-6||h< -1e-6||s+h>1.000001)continue;
       if(A+(B-A)*s+(C-A)*h>points[3*r+2]+eps)visit[v]=3
      }
     }
    }
   }
  }

  // Reusable vertex/face slots. Dijkstra only follows edges belonging to
  // the picked connected sheet and stops at creases and the depth gate.
  const slot=new Int32Array(V).fill(-1),faceSeen=new Uint8Array(F);
  const touched=new Uint8Array(V),visit=new Uint8Array(V),dist=new Float32Array(V);
  const drive=new Int32Array(V).fill(-1);
  let heap=new Uint32Array(256),heapSize=0;
  function place(v,i){heap[i]=v;drive[v]=i}
  function push(v,d){
   let i=drive[v];
   if(i<0){
    if(heapSize===heap.length){const a=new Uint32Array(heap.length*2);a.set(heap);heap=a}
    i=heapSize++
   }
   dist[v]=d;
   while(i>0){
    const a=(i-1)>>1,j=heap[a];if(dist[j]<=d)break;
    place(j,i);i=a
   }
   place(v,i)
  }
  function pop(){
   const root=heap[0],v=heap[--heapSize];
   drive[root]=-1;
   if(heapSize){
    let i=0;
    for(;;){
     let j=i*2+1;if(j>=heapSize)break;
     if(j+1<heapSize&&dist[heap[j+1]]<dist[heap[j]])j++;
     if(dist[v]<=dist[heap[j]])break;
     place(heap[j],i);i=j
    }
    place(v,i)
   }
   return root
  }
  function seedNormal(face){
   const i=face*3,a=3*t[i],b=3*t[i+1],c=3*t[i+2];
   const x=n[a]+n[b]+n[c],y=n[a+1]+n[b+1]+n[c+1],z=n[a+2]+n[b+2]+n[c+2];
   const d=hypot(x,y,z);
   if(d<1e-8)return [n[a],n[a+1],n[a+2]];
   return [x/d,y/d,z/d]
  }
  function opposite(x,y,z,nx,ny,nz,R){
   const bound=max(R*.9,size*.016);
   let best=bound*bound,chosen=-1;
   for(let i=0;i<p.length;i+=3){
    const dx=p[i]-x;if(abs(dx)>bound||abs(p[i+1]-y)>bound||abs(p[i+2]-z)>bound)continue;
    const d=distance(p,i,x,y,z);if(d>=best)continue;
    const dp=n[i]*nx+n[i+1]*ny+n[i+2]*nz;if(dp<.21)continue;
    const cost=d*(1+.29*(1-min(1,dp)));
    if(cost<best&&offsets[i/3]!==offsets[i/3+1]){best=cost;chosen=i/3}
   }
   if(chosen<0)return -1;
   let result=-1;best=Infinity;
   for(let j=offsets[chosen];j<offsets[chosen+1];j++){
    const face=faces[j],a=3*t[3*face],b=3*t[3*face+1],c=3*t[3*face+2];
    const dx=(p[a]+p[b]+p[c])/3-x,dy=(p[a+1]+p[b+1]+p[c+1])/3-y,dz=(p[a+2]+p[b+2]+p[c+2])/3-z;
    const d=dx*dx+dy*dy+dz*dz;if(d<best){best=d;result=face}
   }
   return result
  }
  function influence(face,center,view,R,mirror,depth){
   const vertices=[],weights=[],lateral=[],focus=seedNormal(face);
   // A brush smaller than the triangle under the cursor otherwise hits
   // empty space. Widen only the sampling kernel to the nearest vertices,
   // keeping the actual displacement proportional to the requested radius.
   const [x,y,z]=center,[nx,ny,nz]=focus,[vx,vy,vz]=view||focus;
   const a=3*t[3*face],b=3*t[3*face+1],c=3*t[3*face+2];
   const d0=distance(p,a,x,y,z),d1=distance(p,b,x,y,z),d2=distance(p,c,x,y,z);
   const nearest=sqrt(min(d0,d1,d2));
   const span=sqrt(max(distance(p,b,p[a],p[a+1],p[a+2]),distance(p,c,p[b],p[b+1],p[b+2]),
    distance(p,a,p[c],p[c+1],p[c+2])));
   if(nearest<min(size*.047,span*.91)&&nearest>.52*R){
    R=1.92*nearest;depth=max(depth,nearest*1.03)
   }
   function sheet(f,x,y,z,nx,ny,nz,vx,vy,vz,sign){
    const limit=R*1.34,limit2=R*R,list=[];
    const origin=f*3;
    function consider(v,d){
     if(visit[v]===2||visit[v]===1&&d>=dist[v]||d>limit)return;
     const i=3*v,dx=p[i]-x,dy=p[i+1]-y,dz=p[i+2]-z;
     if(dx*dx+dy*dy+dz*dz>=limit2)return;
     if(abs(dx*vx+dy*vy+dz*vz)>depth)return;
     if(n[i]*nx+n[i+1]*ny+n[i+2]*nz<.04||n[i]*vx+n[i+1]*vy+n[i+2]*vz<-.095)return;
     if(!visit[v]){list.push(v);visit[v]=1}
     push(v,d)
    }
    for(let k=0;k<3;k++){
     const v=t[origin+k];consider(v,sqrt(distance(p,v*3,x,y,z)))
    }
    while(heapSize){
     const v=pop(),i=v*3;
     visit[v]=2;
     for(let j=offsets[v];j<offsets[v+1];j++){
      const base=faces[j]*3;
      for(let k=base;k<base+3;k++){
       const b=t[k];if(visit[b]===2)continue;
       consider(b,dist[v]+sqrt(distance(p,b*3,p[i],p[i+1],p[i+2])))
      }
     }
    }
    if(view&&options.occlusion!==false)visible(list,x,y,z,vx,vy,vz,R);
    for(const v of list){
     const i=v*3;
     if(visit[v]===3)continue;
     const direct=sqrt(distance(p,i,x,y,z));
     // The extra geodesic allowance avoids a triangular footprint on a
     // tessellated plane. Paths that fold around an edge lose influence.
     const w=ease(1-direct/R)*(1-ease((dist[v]/R-1.08)/.26));
     if(w>1e-6){
      const index=slot[v];
      if(index<0){
       slot[v]=vertices.length;vertices.push(v);weights.push(w);lateral.push(sign*w)
      }else{
       // Fuse overlapping footprints once. Opposite horizontal motion
       // cancels on the exact symmetry plane.
       weights[index]=max(weights[index],w);lateral[index]+=sign*w
      }
     }
    }
    for(const v of list)visit[v]=0
   }
   sheet(face,x,y,z,nx,ny,nz,vx,vy,vz,1);
   if(mirror){
    const rx=2*axis-x,j=opposite(rx,y,z,-nx,ny,nz,R);
    if(j>=0)sheet(j,rx,y,z,-nx,ny,nz,-vx,vy,vz,-1)
   }
   const incident=[],all=[];
   for(const v of vertices){
    for(let j=offsets[v];j<offsets[v+1];j++){
     const f=faces[j];if(faceSeen[f])continue;
     faceSeen[f]=1;incident.push(f);
     for(let k=f*3;k<f*3+3;k++){
      const b=t[k];if(touched[b])continue;
      touched[b]=1;all.push(b)
     }
    }
    slot[v]=-1
   }
   for(const id of incident)faceSeen[id]=0;
   for(const id of all)touched[id]=0;
   return {vertices:Uint32Array.from(vertices),weights:Float32Array.from(weights),lateral:Float32Array.from(lateral),
    incident:Uint32Array.from(incident),all:Uint32Array.from(all)}
  }

  // Weighted local area vector. Transporting the original shading frame
  // rather than replacing it preserves intentional smooth or custom normals.
  function area(v,out,k){
   let nx=0,ny=0,nz=0;
   for(let j=offsets[v];j<offsets[v+1];j++){
    const i=3*faces[j],a=3*t[i],b=3*t[i+1],c=3*t[i+2];
    const u=p[b]-p[a],v=p[b+1]-p[a+1],w=p[b+2]-p[a+2];
    const x=p[c]-p[a],y=p[c+1]-p[a+1],z=p[c+2]-p[a+2];
    const X=v*z-w*y,Y=w*x-u*z,Z=u*y-v*x,r=1/max(1e-13,sqrt(sqrt(X*X+Y*Y+Z*Z)));
    nx+=X*r;ny+=Y*r;nz+=Z*r
   }
   const inv=1/max(1e-18,sqrt(nx*nx+ny*ny+nz*nz));
   out[k]=nx*inv;out[k+1]=ny*inv;out[k+2]=nz*inv
  }
  function transport(ids,early){
   const late=new Float32Array(3);
   for(let j=0;j<ids.length;j++){
    const v=ids[j],k=j*3,i=v*3;
    area(v,late,0);
    const a=early[k],b=early[k+1],c=early[k+2],x=late[0],y=late[1],z=late[2];
    const d=1+a*x+b*y+c*z;
    if(d<.01)continue;
    const rx=b*z-c*y,ry=c*x-a*z,rz=a*y-b*x;
    const u=n[i],q=n[i+1],w=n[i+2];
    const X=ry*w-rz*q,Y=rz*u-rx*w,Z=rx*q-ry*u;
    const vx=u+X+(ry*Z-rz*Y)/d,vy=q+Y+(rz*X-rx*Z)/d,vz=w+Z+(rx*Y-ry*X)/d;
    const r=1/max(1e-14,sqrt(vx*vx+vy*vy+vz*vz));
    n[i]=vx*r;n[i+1]=vy*r;n[i+2]=vz*r
   }
  }


  function backup(ids,data){
   for(let j=0;j<ids.length;j++){
    const i=ids[j]*3,k=j*6;
    data[k]=p[i];data[k+1]=p[i+1];data[k+2]=p[i+2];
    data[k+3]=n[i];data[k+4]=n[i+1];data[k+5]=n[i+2]
   }
   return data
  }
  function restore(ids,data){
   for(let j=0;j<ids.length;j++){
    const i=ids[j]*3,k=j*6;
    p[i]=data[k];p[i+1]=data[k+1];p[i+2]=data[k+2];
    n[i]=data[k+3];n[i+1]=data[k+4];n[i+2]=data[k+5]
   }
   refit(ids)
  }
  // A stroke records only the first state seen for each affected vertex.
  // 'changed' includes one-ring normal updates. An undo or a cancelled
  // drag can therefore refresh exactly the touched part of a renderer.
  const undo=[],redo=[],recorded=new Uint8Array(V);
  let current=null,changed=empty,historySize=0,trimmed=false;
  function begin(){
   if(current)return false;
   current={length:0,ids:new Uint32Array(256),data:new Float32Array(6*256),cache:null};
   changed=empty;return true
  }
  function remember(ids){
   let count=0;
   for(const j of ids)if(!recorded[j])count++;
   if(!count)return;
   const required=current.length+count;
   if(required*52>maxBytes)fail('本笔覆盖范围过大，请缩小笔刷或分几次处理。');
   if(current.ids.length<required){
    let cap=current.ids.length;
    while(cap<required)cap*=2;
    const ids=new Uint32Array(cap),data=new Float32Array(6*cap);
    ids.set(current.ids);data.set(current.data);current.ids=ids;current.data=data
   }
   for(const j of ids){
    if(recorded[j])continue;
    recorded[j]=1;const i=j*3,k=current.length*6,a=current.data;
    current.ids[current.length++]=j;
    a[k]=p[i];a[k+1]=p[i+1];a[k+2]=p[i+2];a[k+3]=n[i];a[k+4]=n[i+1];a[k+5]=n[i+2]
   }
  }
  function close(cancel){
   if(!current)return false;
   const ids=current.ids.slice(0,current.length),before=current.data.slice(0,current.length*6);
   for(const id of ids)recorded[id]=0;
   current=null;changed=empty;
   if(!ids.length)return false;
   const after=backup(ids,new Float32Array(before.length));
   let difference=false;
   for(let j=0;j<before.length;j++)if(before[j]!==after[j]){difference=true;break}
   if(!difference){if(!trimmed&&!undo.length)resetStats();return false}
   changed=ids;
   if(cancel){restore(ids,before);bounds();if(!trimmed&&!undo.length)resetStats();return true}
   for(const x of redo)historySize-=x.bytes;
   redo.length=0;
   const bytes=ids.byteLength+before.byteLength+after.byteLength;
   undo.push({ids,before,after,bytes});historySize+=bytes;
   while(undo.length>maxUndo||historySize>maxBytes){historySize-=undo.shift().bytes;trimmed=true}
   return true
  }
  function travel(way){
   if(current||!way.length)return false;
   const x=way.pop(),reverse=way===undo;
   restore(x.ids,reverse?x.before:x.after);
   (reverse?redo:undo).push(x);changed=x.ids;bounds();
   if(!trimmed&&!undo.length)resetStats();
   return true
  }

  // Test signed area and edge distortion in the old triangle frame. On
  // difficult input, shrink the entire dab so no individual corner can
  // fold over its neighbour. This also preserves symmetry on retries.
  function triangle(face,buf,k,p=mesh.positions){
   const base=3*face,a=t[base]*3,b=t[base+1]*3,c=t[base+2]*3;
   const u=p[b]-p[a],v=p[b+1]-p[a+1],w=p[b+2]-p[a+2];
   const x=p[c]-p[a],y=p[c+1]-p[a+1],z=p[c+2]-p[a+2];
   buf[k]=v*z-w*y;buf[k+1]=w*x-u*z;buf[k+2]=u*y-v*x;
   buf[k+3]=u*u+v*v+w*w;buf[k+4]=x*x+y*y+z*z;
   buf[k+5]=(u-x)**2+(v-y)**2+(w-z)**2
  }
  function valid(fs,was){
   const now=new Float64Array(6),initial=new Float64Array(6);
   for(let j=0;j<fs.length;j++){
    const k=j*6;
    triangle(fs[j],now,0);
    const x=was[k],y=was[k+1],z=was[k+2],old=x*x+y*y+z*z;
    const area2=now[0]**2+now[1]**2+now[2]**2;
    if(old>1e-27&&(!(area2>=max(1e-27,old*.09))||area2>old*9||
      now[0]*x+now[1]*y+now[2]*z<.27*sqrt(old*area2)))return false;
    for(let a=3;a<6;a++)if(now[a]<was[k+a]*.28||now[a]>was[k+a]*3.84)return false
    // Repeated small dabs must not evade the single-dab area limit or
    // stretch a strand of triangles indefinitely, even across strokes.
    triangle(fs[j],initial,0,pos);
    const start=initial[0]**2+initial[1]**2+initial[2]**2;
    if(start>1e-27&&area2<.0036*start)return false;
    for(let a=3;a<6;a++)if(now[a]<initial[a]*.0144||now[a]>initial[a]*20.25)return false
   }
   return true
  }
  function step(brush,mode,delta,strength,radius){
   const {all,vertices,weights,lateral,incident}=brush,N=vertices.length;
   if(!N)return false;
   const base=new Float32Array(3*N),move=new Float32Array(3*N),early=new Float32Array(3*all.length);
   const was=new Float64Array(6*incident.length);
   for(let j=0;j<incident.length;j++)triangle(incident[j],was,j*6);
   for(let j=0;j<all.length;j++)area(all[j],early,j*3);
   const drag=mode==='drag'?strength*min(1,.245*radius/max(1.e-20,hypot(delta[0],delta[1],delta[2]))):0;
   const lift=(mode==='inflate'?1:-1)*strength*radius*.083;
   for(let j=0;j<N;j++){
    const v=vertices[j],i=v*3,k=j*3,w=weights[j],x=p[i],y=p[i+1],z=p[i+2];
    let dx,dy,dz;
    base[k]=x;base[k+1]=y;base[k+2]=z;
    if(mode==='drag'){
     dx=drag*lateral[j]*delta[0];dy=drag*w*delta[1];dz=drag*w*delta[2]
    }else if(mode==='smooth'){
     // Inverse-length weights protect narrow seams from a much larger
     // triangle on the other side of a vertex.
     let sx=0,sy=0,sz=0,count=0;
     for(let b=offsets[v];b<offsets[v+1];b++){
      const f=faces[b]*3;
      for(let h=f;h<f+3;h++){
       const a=t[h]*3;if(a===i)continue;
       const d=1/max(1e-8,sqrt(distance(p,a,x,y,z)));
       sx+=(p[a]-x)*d;sy+=(p[a+1]-y)*d;sz+=(p[a+2]-z)*d;count+=d
      }
     }
     const q=strength*.71*w/max(1.e-8,count);
     dx=sx*q;dy=sy*q;dz=sz*q
    }else{
     dx=lift*w*n[i];dy=lift*w*n[i+1];dz=lift*w*n[i+2]
    }
    // Preserve foot contact without pinning the whole boot or ankle.
    if(floorLock&&y-ground<.012*size)dy*=ease((y-ground)/(.012*size));
    move[k]=max(left-x,min(right-x,dx));
    move[k+1]=max(bottom-y,min(ceiling-y,dy));
    move[k+2]=max(back-z,min(front-z,dz))
   }
   remember(all);
   let accepted=false;
   for(let attempt=0,gain=1;attempt<10;attempt++,gain*=.5){
    let any=false;
    for(let j=0;j<N;j++){
     const k=j*3,i=3*vertices[j];
     for(let a=0;a<3;a++){p[i+a]=base[k+a]+gain*move[k+a];any=any||p[i+a]!==base[k+a]}
    }
    if(!any)break;
    if(valid(incident,was)){
     bounds();
     if(wardrobe&&(stats.height<1.3||stats.height>2.24||stats.width<.12||stats.width>2.63||
      stats.depth<.035||stats.depth>1.65||abs(stats.base)>.145))continue;
     accepted=true;break
    }
   }
   if(!accepted){
    for(let j=0;j<N;j++){
     const k=j*3,i=3*vertices[j];p[i]=base[k];p[i+1]=base[k+1];p[i+2]=base[k+2]
    }
    bounds();if(!trimmed&&!undo.length&&!current.length)resetStats();
    return false
   }
   transport(all,early);refit(vertices);changed=all;return true
  }
  function dab(hit){
   changed=empty;
   if(!hit||typeof hit!=='object')fail('缺少笔刷命中信息。');
   const face=hit.triangle??hit.face;
   if(!Number.isSafeInteger(face)||face<0||face>=F)fail('命中面不在该模型内。');
   const center=vec(hit.center??hit.point,'笔刷中心'),radius=param(hit.radius,.0001,min(4,max(.02,size*.55)),'笔刷半径');
   const mode=hit.mode??'inflate',mirror=hit.mirror===true;
   if(!['drag','inflate','deflate','smooth'].includes(mode))fail('无法识别的笔刷模式。');
   const strength=param(hit.strength??.5,0,1,'笔刷力度')*param(hit.pressure??1,0,1,'笔压');
   const delta=mode==='drag'?vec(hit.delta,'拖动距离'):null;
   const depth=param(hit.depth??radius*.72,.00001,4,'笔刷深度');
   let view=null;
   if(hit.view!=null){
    const a=vec(hit.view,'观察方向'),m=hypot(a[0],a[1],a[2]);
    if(!finite(m)||m<1.e-7)fail('观察方向无效。');
    view=[a[0]/m,a[1]/m,a[2]/m]
   }
   if(!strength||mode==='drag'&&delta[0]===0&&delta[1]===0&&delta[2]===0)return false;
   const one=!current;if(one)begin();
   try{
    const old=current.cache;
    const reuse=mode==='drag'&&old&&old.face===face&&old.radius===radius&&old.depth===depth&&old.mirror===mirror;
    const brush=reuse?old.brush:influence(face,center,view,radius,mirror,depth);
    current.cache=mode==='drag'?{face,radius,depth,mirror,brush}:null;
    const moved=step(brush,mode,delta,strength,radius);
    if(one)close(false);return moved
   }catch(e){if(one)close(true);throw e}
  }
  return {
   mesh,begin,dab,end:()=>close(false),cancel:()=>close(true),undo:()=>travel(undo),redo:()=>travel(redo),
   get active(){return !!current},get changed(){return changed},
   get dirty(){return trimmed||undo.length>0},
   get canUndo(){return !current&&undo.length>0},get canRedo(){return !current&&redo.length>0},
   get historyBytes(){return historySize},get undoCount(){return undo.length},get redoCount(){return redo.length}
  }
 }
 return Object.freeze({create})
})();

