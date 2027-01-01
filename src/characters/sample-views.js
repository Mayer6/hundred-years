'use strict';
// Five calibrated, transparent orthographic plates generated from the
// game's own mesh. The generator runs unchanged in a local worker. There
// is no canvas, image decoder, asset request, storage or shared state.
const SampleViews=(()=>{
 const {PI,abs,min,max,sqrt,floor,ceil,sin,cos}=Math;
 const angles=[0,90,180,-90,33],titles=['正面','左侧','背面','右侧','斜侧'];
 const smooth=(a,b,v)=>{const u=min(1,max(0,(v-a)/(b-a)));return u*u*(3-2*u)};
 // The same coverage rule as the fine flyaway cards in the dressing room.
 function strand(u,v){
  const tip=smooth(.48,1,v);
  const s=u+sin(v*7+u*3)*.022,fiber=sin(s*147+v*6.9)+.51*sin(s*296+v*9.1);
  const alpha=(1-smooth(.34-tip*.13,.98-tip*.13,abs(s-.5)*2))*(1-smooth(.74,1,v)*.71);
  return alpha+.183*fiber>=.42
 }
 // Soft portrait key, blue sky fill, narrow reflected light and a broad
 // edge on dark cloth. Keep colour near the albedo so the five views can
 // be reprojected onto a single model without baking hard shadows into it.
 function shade(out,i,nx,ny,nz,r,g,b,m,u,v){
  const inv=(nz<0?-1:1)/sqrt(max(1e-14,nx*nx+ny*ny+nz*nz));
  nx*=inv;ny*=inv;nz*=inv;
  const key=-.4671*nx+.5773*ny+.66975*nz;
  const fill=max(0,.72*nx+.189*ny+.668*nz);
  const edge=max(0,.773*nx+.477*ny-.418*nz);
  const half=max(0,-.2556*nx+.3159*ny+.9138*nz);
  const h2=half*half,h4=h2*h2,h8=h4*h4,h16=h8*h8,h32=h16*h16;
  const rim=(1-nz)*(1-nz);
  let gain=.572+.431*max(0,key)+.127*fill+.067*ny;
  let gloss=4*h16+8*rim,red=0,blue=0;
  if(m===1||m===7){
   const wrap=max(0,(key+.36)/1.36);
   gain=.604+.382*wrap+.108*fill+.049*ny;
   const blush=(1-wrap)*8;
   red=blush;blue=-.31*blush;
   gloss=4.3*h16+3.2*rim+6*edge*edge;
   if(m===7){gloss+=17*h32;g*=.936;b*=.957}
  }else if(m===5||m===11){
   const flow=max(0,.239*ny+.97*nz),band=flow*flow*flow*flow;
   gain=.663+.243*max(0,key)+.14*fill;
   const filament=u>=0?.91+.23*sin(u*193+v*2.3)+.18*sin(u*551-v*7):.97;
   const tilt=ny-.287+.081*sin(v*13.7+u*1.6),shine=1/(1+78*tilt*tilt);
   gloss=3+12*h16+band*band*(6+5*max(0,key))+24*edge*edge+9*rim;
   gloss+=filament*shine*max(0,key)*29;
   blue=gloss*.16
  }else if(m===2){
   gloss=6*h8+6*rim+11*edge*edge
  }else if(m===3||m===10){
   const strip=max(0,1-abs(nx+.64)*6)*max(0,1-abs(ny-.13)*1.92);
   gloss=3.5+10*rim+14*edge*edge+(m===3?29:9)*h16+4*h4+22*strip;
   blue=gloss*.074
  }else if(m===4){
   const ribbon=max(0,ny*.85+nz*.535);
   gloss=4+70*h32+34*ribbon*ribbon*ribbon*ribbon+18*edge*edge+16*rim;
   gain=.52+.32*max(0,key)+.147*fill+.128*ny;blue=gloss*.086
  }else if(m===6){
   gain=.766+.124*max(0,key);gloss=4*h32;
   if(u>=0){
    const x=u*2-1,y=v*2-1;
    const a=(x+.32)**2+((y-.412)*1.13)**2,k=(x-.26)**2+(y+.331)**2;
    const sparkle=1-smooth(.0028,.039,a),pin=1-smooth(.0007,.011,k);
    const radius=sqrt(x*x+y*y);
    gloss+=193*sparkle+68*pin+14*(1-smooth(.0,.14,abs(radius-.685)))*(1-smooth(-.65,-.185,y));
    red=6*(1-smooth(-.51,.299,y))
   }
  }else if(m===8){gain=.85+.09*max(0,key);gloss=h16}
  else if(m===9){gain=1.13;gloss=14}
  const light=255*gain;
  out[i]=r*light+red+gloss;out[i+1]=g*light+gloss;
  out[i+2]=b*light+gloss+blue;out[i+3]=255
 }
 // Two-sided triangles are intentional. The jacket lining, hair ribbons
 // and narrow seams all use the original mesh, including its back faces.
 function raster(stream,n,c,s,scale,zbuf,rgba){
  const {d,m,uv}=stream,mid=.5*(n-1),cy=mid+.87*scale;
  for(let k=0,j=0;k<d.length;k+=27,j+=3){
   const x0=d[k],y0=d[k+1],z0=d[k+2],x1=d[k+9],y1=d[k+10],z1=d[k+11],x2=d[k+18],y2=d[k+19],z2=d[k+20];
   const ax=mid+scale*(x0*c+z0*s),ay=cy-scale*y0;
   const bx=mid+scale*(x1*c+z1*s),by=cy-scale*y1;
   const cx=mid+scale*(x2*c+z2*s),cy2=cy-scale*y2;
   const loX=max(0,ceil(min(ax,bx,cx))),hiX=min(n-1,floor(max(ax,bx,cx)));
   if(loX>hiX)continue;
   const loY=max(0,ceil(min(ay,by,cy2))),hiY=min(n-1,floor(max(ay,by,cy2)));
   if(loY>hiY)continue;
   const a=bx-ax,b=by-ay,e=cx-ax,f=cy2-ay,det=a*f-b*e;
   if(abs(det)<1e-9)continue;
   const inv=1/det,tx=f*inv,ty=-e*inv,ux=-b*inv,uy=a*inv;
   const za=z0*c-x0*s,zb=z1*c-x1*s,zc=z2*c-x2*s,kind=m[j];
   for(let y=loY;y<=hiY;y++){
    let t=(loX-ax)*tx+(y-ay)*ty,u=(loX-ax)*ux+(y-ay)*uy;
    for(let x=loX,index=y*n+loX;x<=hiX;x++,index++,t+=tx,u+=ux){
     const w=1-t-u;
     if(w<-.00000001||t<-.00000001||u<-.00000001)continue;
     const z=w*za+t*zb+u*zc;
     if(z<=zbuf[index])continue;
     let texX=-2,texY=-2;
     if((kind===11||kind===5||kind===6)&&uv){
      const i=2*j;
      texX=w*uv[i]+t*uv[i+2]+u*uv[i+4];
      texY=w*uv[i+1]+t*uv[i+3]+u*uv[i+5];
      if(kind===11&&!strand(texX,texY))continue
     }
     zbuf[index]=z;
     const nx=w*d[k+3]+t*d[k+12]+u*d[k+21],ny=w*d[k+4]+t*d[k+13]+u*d[k+22],nz=w*d[k+5]+t*d[k+14]+u*d[k+23];
     shade(rgba,4*index,nx*c+nz*s,ny,nz*c-nx*s,
       w*d[k+6]+t*d[k+15]+u*d[k+24],
       w*d[k+7]+t*d[k+16]+u*d[k+25],
       w*d[k+8]+t*d[k+17]+u*d[k+26],kind,texX,texY)
    }
   }
  }
 }
 function compose(n,size,samples,zbuf,rgba){
  const pixels=new Uint8ClampedArray(size*size*4);
  const radius=max(1,Math.round(n*.0044)),row=radius*n;
  const offsets=[-radius,radius,-row,row,-row-radius,-row+radius,row-radius,row+radius];
  const slope=.009,weight=255/(samples*samples);
  // A handful of neighbouring depth samples soften the contact beneath
  // the fringe, open jacket, belt and backpack. All camera views use the
  // same source size in metres and consistent angular falloff.
  const taps=[];
  for(const distance of [.006,.015,.032,.057,.094]){
   const run=max(1,Math.round(distance*n*.938/1.74));
   const dx=Math.round(run*.61),dy=Math.round(run*.791);
   const reach=.004+distance*.87;
   taps.push([dx+dy*n,reach],[dy+dx*n,reach])
  }
  for(let y=0,pos=0;y<size;y++)for(let x=0;x<size;x++,pos+=4){
   const start=(n*y+x)*samples;
   let r=0,g=0,b=0,count=0;
   for(let i=0;i<samples;i++)for(let j=0;j<samples;j++){
    const at=start+i*n+j,z=zbuf[at];
    if(z===-Infinity)continue;
    // Short-range ambient occlusion only. Never include the transparent
    // background in the colour average at a silhouette or finger gap.
    let occ=0;
    for(let a=0;a<8;a++){
     const gap=zbuf[at+offsets[a]]-z;
     if(gap>slope&&gap<.117)occ+=min(1,(gap-slope)*65)*min(1,(.117-gap)*20)
    }
    let shadow=0;
    for(let a=0;a<taps.length;a++){
     const step=taps[a],difference=zbuf[at-step[0]]-z-step[1];
     if(difference>0&&difference<.185)shadow+=min(1,difference*105)*min(1,(.185-difference)*15)
    }
    const k=(1-.033*occ)*(1-.038*shadow),index=4*at;
    r+=rgba[index]*rgba[index]*k;g+=rgba[index+1]*rgba[index+1]*k;
    b+=rgba[index+2]*rgba[index+2]*k;count++
   }
   if(!count)continue;
   pixels[pos]=sqrt(r/count);pixels[pos+1]=sqrt(g/count);pixels[pos+2]=sqrt(b/count);pixels[pos+3]=weight*count
  }
  return pixels
 }
 function build(size=384,progress=()=>{}){
  if(!Number.isSafeInteger(size)||size<32||size>1024)throw RangeError('示范视图尺寸应在 32 到 1024 之间。');
  if(typeof progress!=='function')throw TypeError('示范视图进度回调无效。');
  progress(0,'准备本地示范角色');
  const profile=TravelerProfile.reference(617),parts=[],reserve=[360448,327680,983040];
  for(let i=0;i<3;i++){
   const g=new PackedGeometry(reserve[i],617);
   TravelerProfile.drawPiece(g,i,1,profile);
   parts.push({d:g.data,m:g.types,uv:g.uvs});
   progress([.097,.18,.36][i],['身体轮廓已生成','衣装与行囊已生成','面部与发丝已生成'][i])
  }
  const samples=size<=256?4:size<=512?3:2,n=size*samples,scale=n*.938/1.74;
  const zbuf=new Float32Array(n*n),rgba=new Uint8ClampedArray(4*n*n),frames=[];
  for(let i=0;i<angles.length;i++){
   const angle=angles[i],a=angle*PI/180,c=cos(a),s=sin(a);
   zbuf.fill(-Infinity);
   for(const part of parts)raster(part,n,c,s,scale,zbuf,rgba);
   frames.push({angle,width:size,height:size,pixels:compose(n,size,samples,zbuf,rgba)});
   progress(i===angles.length-1?1:.36+.64*(i+1)/angles.length,'已生成'+titles[i]+'视图')
  }
  return frames
 }
 return Object.freeze({build})
})();
