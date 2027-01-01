'use strict';
// Local multi-view preparation. A frame's X range is one body height,
// centred on the vertical axis. Angles are in degrees. All image reads,
// masks and measurements remain in memory on the player's device.
const ReferenceViews=(()=>{
 const {min,max,abs,floor,round,ceil,sin,PI}=Math;
 const clamp=(v,l,h)=>max(l,min(h,v));
 const dimensions=[0,90,180,-90,33];
 const labels=['正面','左侧','背面','右侧','斜侧'];
 const maxInput=24000000,maxBytes=24*1024*1024;
 const maxPixels=1350000,maxFrames=5;
 const validSize=(w,h,limit)=>Number.isSafeInteger(w)&&Number.isSafeInteger(h)&&w>0&&h>0&&w*h<=limit&&w<=16384&&h<=16384;
 const rawOK=(r,limit)=>r&&validSize(r.width,r.height,limit)&&(r.pixels instanceof Uint8ClampedArray||r.pixels instanceof Uint8Array)&&
   r.pixels.length===4*r.width*r.height;
 const labelsFor=(a,i)=>dimensions.includes(a)?labels[dimensions.indexOf(a)]:a===-180?'背面':a===-33?'斜侧':Number.isFinite(a)?a+'°':labels[i];
 const imageError='请选择可读取的 PNG、JPEG 或 WebP 图片。';
 const decodeError='图片过大，请将单图限制在 24 MB、2400 万像素以内。';
 const modeList=['auto','alpha','full'];
 const boxCopy=a=>({x:a.x,y:a.y,width:a.width,height:a.height});
 function hasAlpha(source){
  const {pixels}=source;
  const limit=max(1,floor(pixels.length*.001));
  let translucent=0;
  for(let i=3;i<pixels.length;i+=4)if(pixels[i]<128&&++translucent>=limit)return true;
  return false
 }
 function bounds(mask,w,h){
  let l=w,t=h,r=-1,b=-1,n=0;
  for(let y=0,i=0;y<h;y++)for(let x=0;x<w;x++,i++){
   if(mask[i]<128)continue;
   if(x<l)l=x;if(x>r)r=x;if(y<t)t=y;if(y>b)b=y;n++
  }
  return n?{x:l,y:t,width:r-l+1,height:b-t+1,count:n}:null
 }
 // The left and right strips are sampled independently on each scanline.
 // Their robust medians follow a softly lit paper sweep and interpolate
 // across the subject. A short vertical median removes noisy edge pixels.
 function borders(source){
  const {width:w,height:h,pixels:p}=source;
  const a=new Float32Array(h*6),b=new Float32Array(h*6);
  const m=max(1,min(13,round(w*.036))),v=[];
  for(let y=0;y<h;y++){
   for(let k=0;k<6;k++){
    v.length=0;
    for(let i=0;i<m;i++){
     const u=(y*w+(k<3?i:w-i-1))*4;
     if(p[u+3]>96)v.push(p[u+k%3])
    }
    v.sort((x,y)=>x-y);
    a[6*y+k]=v.length?v[v.length>>1]:0
   }
  }
  const radius=max(1,min(12,round(h*.007)));
  for(let y=0;y<h;y++)for(let k=0;k<6;k++){
   v.length=0;
   for(let j=max(0,y-radius);j<=min(h-1,y+radius);j++)v.push(a[6*j+k]);
   v.sort((x,y)=>x-y);b[6*y+k]=v[v.length>>1]
  }
  return b
 }
 function matte(source,cut){
  const {width:w,height:h,pixels:p}=source,samples=borders(source),mask=new Uint8Array(w*h);
  for(let y=0,i=0;y<h;y++){
   const k=y*6,l=samples[k],u=samples[k+1],v=samples[k+2];
   const dr=(samples[k+3]-l)/max(1,w-1),dg=(samples[k+4]-u)/max(1,w-1),db=(samples[k+5]-v)/max(1,w-1);
   for(let x=0;x<w;x++,i++){
    const z=4*i;if(p[z+3]<128)continue;
    const r=p[z]-l-x*dr,g=p[z+1]-u-x*dg,b=p[z+2]-v-x*db;
    const value=(r+2*g+b)*.25,tint=max(r,g,b)-min(r,g,b);
    // A hue shift can distinguish skin or clothing with a luminance near
    // that of the backdrop. Floor shadows have very little chroma shift.
    const low=y>=h*.735&&tint<cut*.58;
    const threshold=low?max(32,cut*1.65):cut;
    if(value*value+1.46*tint*tint>threshold*threshold)mask[i]=255;
   }
  }
  return mask
 }
 // Connected components are scored by height and area, never by colour.
 // Detached nameplates, text and ground shadows do not set the foot line.
 function connected(mask,w,h){
  const ids=new Int32Array(mask.length),queue=new Int32Array(mask.length);
  const pieces=[];let label=0,big=null;
  const cutoff=max(2,round(w*h*.000034));
  for(let start=0;start<mask.length;start++){
   if(!mask[start]||ids[start])continue;
   let a=0,n=1,x0=w,y0=h,x1=-1,y1=-1;
   ids[start]=++label;queue[0]=start;
   while(a<n){
    const i=queue[a++],y=floor(i/w),x=i-y*w;
    x0=min(x0,x);x1=max(x1,x);y0=min(y0,y);y1=max(y1,y);
    for(let j=max(0,y-1);j<=min(h-1,y+1);j++)for(let b=max(0,x-1);b<=min(w-1,x+1);b++){
     const q=j*w+b;
     if(mask[q]&&!ids[q]){ids[q]=label;queue[n++]=q}
    }
   }
   if(n<cutoff)continue;
   const score=n*(.21+(y1-y0+1)/h)*(1-.43*abs((x0+x1+1)/w-1))*(y0>.78*h?.13:1);
   const p={x0,y0,x1,y1,n,score,label};
   if(!big||score>big.score)big=p;
   pieces.push(p)
  }
  if(!big)return new Uint8Array(mask.length);
  const keep=new Uint8Array(label+1);keep[big.label]=1;
  const sy=big.y1-big.y0+1,sx=big.x1-big.x0+1;
  for(const p of pieces){
   if(p===big)continue;
   const gapX=max(0,big.x0-p.x1,p.x0-big.x1),gapY=max(0,big.y0-p.y1,p.y0-big.y1);
   const form=p.n>=big.n*.021&&p.y1-p.y0>=sy*.08;
   const near=gapX<max(2,sx*.09)&&gapY<max(2,sy*.016);
   // Small detached fingers, headgear and straps may survive. A low, flat
   // component entirely underneath the subject is never treated as a boot.
   if(p.y0>big.y1&&p.y1-p.y0<sy*.102)continue;
   if(p.y0>big.y1-sy*.037&&p.x1-p.x0>max(4,2.1*(p.y1-p.y0)))continue;
   if(near&&(form||p.n>big.n*.00039&&p.y1-p.y0>sy*.012)||form&&gapY<sy*.085&&gapX<sx*.15)
    keep[p.label]=1
  }
  for(let i=0;i<mask.length;i++)mask[i]=keep[ids[i]]?255:0;
  return mask
 }
 function segment(source,mode='auto',cut=23){
  const {width:w,height:h,pixels:p}=source;
  if(mode==='full')return new Uint8Array(w*h).fill(255);
  if(mode==='alpha'||hasAlpha(source)){
   const out=new Uint8Array(w*h);
   for(let n=0;n<out.length;n++)out[n]=p[n*4+3]>=128?255:0;
   return mode==='alpha'?out:connected(out,w,h)
  }
  return connected(matte(source,cut),w,h)
 }
 function usable(box,w,h){
  return !!box&&box.width>=min(3,w)&&box.height>=min(7,h)&&box.count>=min(w*h*.002,96)
 }
 function fresh(source,angle,aligned=false){
  const mode=aligned?'alpha':'auto',cut=23;
  const mask=segment(source,mode,cut),box=bounds(mask,source.width,source.height);
  const rect=aligned?{x:0,y:0,width:source.width,height:source.height}:box;
  const crop=rect?boxCopy(rect):{x:0,y:0,width:source.width,height:source.height};
  return {source,angle,original:angle,alpha:hasAlpha(source),mode,cut,mask,crop,box,aligned,scale:1,x:0,y:0,mirror:false,undo:null,painted:false,tilt:0}
 }
 function transform(item){
  const {crop,scale,x,y,mirror}=item;
  const factor=crop.height/scale,angle=item.tilt*PI/180;
  return {cx:crop.x+crop.width*.5,cy:crop.y+crop.height*.5,fx:factor*(mirror?-1:1),fy:factor,
    ox:.5+x,oy:.5+y,angle,c:Math.cos(angle),s:Math.sin(angle)}
 }
 function inside(item,u,v){
  const a=transform(item);
  const x=u-a.ox,y=v-a.oy;
  return {x:a.cx+(a.c*x+a.s*y)*a.fx,y:a.cy+(-a.s*x+a.c*y)*a.fy}
 }
 // Alpha-aware bilinear resampling. Edge pixels retain subject colour
 // without picking up white, grey or transparent-black fringes.
 function alignedFrame(item,size=384){
  const {source,mask}=item,{width:w,height:h,pixels:p}=source;
  const {cx,cy,fx,fy,ox,oy,c,s}=transform(item);
  const pixels=new Uint8ClampedArray(size*size*4);
  for(let y=0;y<size;y++){
   const b0=(y+.5)/size-oy;
   const x0=cx+s*b0*fx-.5,y0=cy+c*b0*fy-.5;
   for(let x=0;x<size;x++){
    const a0=(x+.5)/size-ox;
    const vx=x0+c*a0*fx,vy=y0-s*a0*fy;
    if(vx<=-1||vx>=w||vy<=-1||vy>=h)continue;
    const xx=floor(vx),dx=vx-xx,yy=floor(vy),dy=vy-yy;
    let a=0,r=0,g=0,b=0;
    for(let j=0;j<2;j++)for(let i=0;i<2;i++){
     const px=xx+i,py=yy+j,q=py*w+px;
     if(px<0||px>=w||py<0||py>=h||mask[q]<128)continue;
     const weight=(i?dx:1-dx)*(j?dy:1-dy);
     r+=p[q*4]*weight;g+=p[q*4+1]*weight;b+=p[q*4+2]*weight;a+=weight
    }
    if(a<.5)continue;
    const k=(y*size+x)*4;
    pixels[k]=r/a;pixels[k+1]=g/a;pixels[k+2]=b/a;pixels[k+3]=255
   }
  }
  return {angle:item.angle,width:size,height:size,pixels}
 }
 function ready(list){
  return list.some((a,i)=>list.slice(i+1).some(b=>abs(sin((a.angle-b.angle)*PI/180))>=.5-1e-8))
 }
 // Find the quietest gutter around each expected division. This keeps
 // asymmetrical turnarounds and extra margins from slicing off a hand.
 // Measuring above the feet ignores most nameplates and ground shadows.
 function cuts(source,count){
  const {width:w,height:h,pixels}=source;
  const span=w/count,profile=new Uint32Array(w+1),rows=hasAlpha(source)?null:matte(source,23);
  const top=floor(h*.036),stop=ceil(h*.86);
  for(let y=top;y<stop;y++)for(let x=0,i=y*w;x<w;x++,i++){
   if(rows?rows[i]:pixels[i*4+3]>=128)profile[x+1]++
  }
  for(let x=1;x<=w;x++)profile[x]+=profile[x-1];
  const out=[0];
  for(let j=1;j<count;j++){
   const nominal=j*span,range=floor(span*.377);
   let best=round(nominal),score=Infinity;
   const near=max(1,floor(span*.043)),far=max(2,floor(span*.149));
   for(let x=max(4,ceil(nominal-range));x<=min(w-4,floor(nominal+range));x++){
    const small=profile[min(w,x+near)]-profile[max(0,x-near)];
    const wide=profile[min(w,x+far)]-profile[max(0,x-far)];
    const value=small/near+wide/(far*5)+h*.041*((x-nominal)/span)**2;
    if(value<score){best=x;score=value}
   }
   out.push(best)
  }
  out.push(w);return out
 }
 // Only split automatically when separate, tall subjects have broad,
 // nearly empty gutters and comparable scales. A single figure's trouser
 // gap is shorter than its torso and cannot form two qualifying runs.
 function automaticCount(source){
  const {width:w,height:h,pixels}=source;
  if(w<h*.54||w<30||h<30)return 1;
  const active=hasAlpha(source)?null:matte(source,23),cols=new Uint32Array(w);
  const top=floor(.066*h),stop=ceil(.835*h);
  for(let y=top;y<stop;y++)for(let x=0,i=y*w;x<w;x++,i++)if(active?active[i]:pixels[i*4+3]>=128)cols[x]++;
  const runs=[],minimum=max(3,h*.037),gap=max(2,round(h*.026));
  for(let x=0;x<w;x++){
   if(cols[x]<minimum)continue;
   const prior=runs.at(-1);
   if(prior&&x-prior.b<=gap)prior.b=x;
   else runs.push({a:x,b:x});
  }
  const broad=runs.filter(q=>q.b-q.a>=h*.071);
  if(broad.length<2||broad.length>5)return 1;
  const span=w/broad.length;
  for(const [i,q] of broad.entries()){
   const width=q.b-q.a+1;if(width>=h*.827||width>=span*.974)return 1;
   if(abs((q.b+q.a+1)*.5-(i+.5)*span)>span*.394)return 1;
   let first=h,last=-1,occupied=0;
   for(let y=top;y<stop;y++){
    const start=y*w;let n=0;
    for(let x=q.a;x<=q.b;x++)if(active?active[start+x]:pixels[(start+x)*4+3]>=128)n++;
    if(n<width*.073)continue;
    if(first===h)first=y;last=y;occupied++
   }
   if(last-first<h*.561||occupied<h*.506)return 1
  }
  return broad.length
 }
 function pieces(source,count){
  const {width:w,height:h,pixels:p}=source;
  if(!Number.isSafeInteger(count)||count<2||count>maxFrames||floor(w/count)<4)throw Error('请检查横排张数和图片宽度。');
  const out=[],gaps=cuts(source,count);
  for(let i=0;i<count;i++){
   const a=gaps[i],b=gaps[i+1],width=b-a;
   const pixels=new Uint8ClampedArray(width*h*4);
   for(let y=0;y<h;y++)pixels.set(p.subarray((y*w+a)*4,(y*w+b)*4),y*width*4);
   out.push({width,height:h,pixels})
  }
  return out
 }
 // Read dimensions before asking the browser to allocate a decompressed
 // bitmap. EXIF orientation is applied by the decoder, then canvas fit.
 function header(a){
  const v=new DataView(a.buffer,a.byteOffset,a.byteLength),n=a.byteLength;
  const tag=i=>String.fromCharCode(a[i],a[i+1],a[i+2],a[i+3]);
  if(n>=24&&v.getUint32(0)===0x89504e47&&v.getUint32(4)===0x0d0a1a0a)
   return [v.getUint32(16),v.getUint32(20)];
  if(n>=30&&tag(0)==='RIFF'&&tag(8)==='WEBP'){
   const type=tag(12);
   if(type==='VP8X')return [(v.getUint32(24,true)&0xffffff)+1,
                            a[27]+(a[28]<<8)+(a[29]<<16)+1];
   if(type==='VP8L'&&a[20]===0x2f){
    const bits=v.getUint32(21,true);return [(bits&0x3fff)+1,((bits>>>14)&0x3fff)+1]
   }
   if(type==='VP8 '&&a[23]===157&&a[24]===1&&a[25]===42)
    return [v.getUint16(26,true)&0x3fff,v.getUint16(28,true)&0x3fff];
  }
  if(n>=10&&v.getUint16(0)===0xffd8){
   let i=2;
   while(i+3<n){
    if(a[i++]!==255)continue;
    while(i<n&&a[i]===255)i++;
    const marker=a[i++];
    if(marker===0xda||marker===0xd9)break;
    if(marker===1||marker>=0xd0&&marker<=0xd8)continue;
    if(i+2>n)break;
    const length=v.getUint16(i);
    if(length<2||i+length>n)break;
    if(marker>=0xc0&&marker<=0xcf&&![0xc4,0xc8,0xcc].includes(marker)&&length>=7)
     return [v.getUint16(i+5),v.getUint16(i+3)];
    i+=length
   }
  }
  return null
 }
 async function readFile(file,count,doc){
  if(!file||!file.size||file.size>maxBytes)throw Error(decodeError);
  const bytes=new Uint8Array(await file.slice(0,Math.min(1024*1024,file.size)).arrayBuffer());
  const dimensions=header(bytes);
  if(!dimensions)throw Error(imageError);
  if(!validSize(dimensions[0],dimensions[1],maxInput))throw Error(decodeError);
  const tmp=doc.createElement('canvas');
  const context=tmp.getContext('2d',{willReadFrequently:true});
  if(!context)throw Error('这台设备暂时无法读入图片。');
  let image=null,url=null;
  try{
   if(typeof createImageBitmap==='function'){
    try{image=await createImageBitmap(file,{imageOrientation:'from-image'})}catch{}
   }
   if(!image){
    url=URL.createObjectURL(file);image=doc.createElement('img');image.src=url;await image.decode()
   }
   const w=image.naturalWidth||image.width,h=image.naturalHeight||image.height;
   if(!validSize(w,h,maxInput))throw Error(decodeError);
   const fit=min(1,4096/w,1640/h,sqrtLimit(maxPixels*count/(w*h)));
   const width=tmp.width=max(1,floor(w*fit)),height=tmp.height=max(1,floor(h*fit));
   if(width<4*count||height<7)throw Error('图片过小，无法辨认人物。');
   context.imageSmoothingEnabled=true;context.imageSmoothingQuality='high';
   context.drawImage(image,0,0,width,height);
   return {width,height,pixels:context.getImageData(0,0,width,height).data}
  }finally{
   image?.close?.();if(url)URL.revokeObjectURL(url);tmp.width=tmp.height=1
  }
 }
 const sqrtLimit=v=>Math.sqrt(max(.000001,v));
 function downsample(source){
  const {width:w,height:h,pixels:p}=source;
  if(w*h<=maxPixels)return source;
  const fit=sqrtLimit(maxPixels/(w*h)),width=max(1,floor(w*fit)),height=max(1,floor(h*fit));
  const pixels=new Uint8ClampedArray(width*height*4);
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
   const a=(floor((y+.5)*h/height)*w+floor((x+.5)*w/width))*4,b=(y*width+x)*4;
   pixels[b]=p[a];pixels[b+1]=p[a+1];pixels[b+2]=p[a+2];pixels[b+3]=p[a+3]
  }
  return {width,height,pixels}
 }
 // A previously calibrated demo is already in the reconstruction square.
 // Its transparent border is intentional and survives a reset.
 function recenter(item,crop=item.box){
  if(!crop)crop={x:0,y:0,width:item.source.width,height:item.source.height};
  item.crop=boxCopy(crop);item.scale=1;item.x=item.y=0
 }
 function sampleCount(item){
  if(!item||!usable(item.box,item.source.width,item.source.height))return false;
  const t=transform(item),r=item.box;
  let left=1,right=0,top=1,bottom=0;
  for(const x of [r.x,r.x+r.width])for(const y of [r.y,r.y+r.height]){
   const u=(x-t.cx)/t.fx,v=(y-t.cy)/t.fy;
   const i=t.c*u-t.s*v+t.ox,j=t.s*u+t.c*v+t.oy;
   left=min(left,i);right=max(right,i);top=min(top,j);bottom=max(bottom,j)
  }
  return min(1,right)-max(0,left)>.008&&min(1,bottom)-max(0,top)>.04
 }
 function stroke(item,a,b,radius,target){
  const {width:w,height:h,pixels}=item.source,mask=item.mask;
  const dx=b.x-a.x,dy=b.y-a.y,rr=radius*radius,dd=dx*dx+dy*dy;
  for(let y=max(0,floor(min(a.y,b.y)-radius));y<min(h,ceil(max(a.y,b.y)+radius));y++){
   for(let x=max(0,floor(min(a.x,b.x)-radius));x<min(w,ceil(max(a.x,b.x)+radius));x++){
    const ix=x+.5-a.x,iy=y+.5-a.y,t=dd>0?clamp((ix*dx+iy*dy)/dd,0,1):0;
    if((ix-t*dx)**2+(iy-t*dy)**2>rr)continue;
    const z=y*w+x;
    if(target&&pixels[4*z+3]<128)continue;
    mask[z]=target
   }
  }
 }
 const marks={
  plus:'M12 4v16M4 12h16',upload:'M4 15v5h16v-5M12 16V3M6.5 8.5L12 3l5.5 5.5',
  move:'M12 2v20M2 12h20M9 5l3-3 3 3M9 19l3 3 3-3M5 9l-3 3 3 3M19 9l3 3-3 3',
  erase:'M3 14l9.5-10a2 2 0 0 1 3 0L21 9.5a2 2 0 0 1 0 3L13 21H9l-6-6Z M7.5 9.5L16 18M11 21h10',
  paint:'M8 13L19 2l3 3-11 11-3-3ZM9 15c-5 0-3 5-7 6 5 1 10 0 9-5',
  undo:'M4 11l6-6M4 11l6 6M5 11h10a5 5 0 0 1 0 10h-2',
  mirror:'M12 3v18M8 5v14H2L8 5Zm8 0v14h6L16 5Z',
  frame:'M3 8V3h5M16 3h5v5M3 16v5h5M16 21h5v-5M8 8h8v8H8Z'
 };
 const icon=k=>'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+marks[k]+'"></path></svg>';
 const tool=(k,title)=>'<button type="button" data-action="tool" data-value="'+k+'" aria-pressed="'+(k==='move')+'">'+icon(k)+title+'</button>';
 function markup(){
  return '<div class="rvHead"><h2>参考图</h2><span data-ref="count">0 / 5</span></div>'+
   '<div class="rvFiles" data-ref="drop">'+
    '<label class="rvLayout"><span class="rvSr">文件布局</span><select data-ref="layout" aria-label="文件布局">'+
    '<option value="0">智能识别</option><option value="1">独立图片</option>'+[2,3,4,5].map(n=>'<option value="'+n+'">横排 '+n+' 视图</option>').join('')+'</select></label>'+
    '<button type="button" data-action="import">'+icon('upload')+'导入图片</button>'+
    '<input type="file" multiple accept="image/png,image/jpeg,image/webp" hidden data-ref="file" aria-label="选择本机图片"></div>'+
   '<p class="rvHelp" data-ref="fileNote">可拖入 1–5 张图片。单张替换所选角度，多张依次填入。</p>'+
   '<div class="rvSlots" role="group" aria-label="参考视角">'+labels.map((name,i)=>
    '<button type="button" data-action="slot" data-value="'+i+'" aria-label="'+name+'参考图" aria-pressed="'+(i===0)+'">'+
    '<span class="rvMini"><canvas width="112" height="120" data-ref="mini'+i+'" aria-hidden="true" hidden></canvas>'+
    '<span data-ref="plus'+i+'">'+icon('plus')+'</span></span><span data-ref="title'+i+'">'+name+'</span></button>').join('')+'</div>'+
   '<div class="rvMessage" data-ref="message" role="status" aria-live="polite"></div>'+
   '<div class="rvBar"><h3 data-ref="slotName">正面 · 校准</h3>'+
   '<div class="rvToggle" role="group" aria-label="预览模式">'+
    [['subject','人物'],['mask','剪影'],['photo','原图']].map(([k,n])=>
    '<button type="button" data-action="preview" data-value="'+k+'" aria-pressed="'+(k==='subject')+'">'+n+'</button>').join('')+'</div></div>'+
   '<div class="rvWork" data-ref="work">'+
    '<canvas class="rvCanvas" data-ref="canvas" width="696" height="510" tabindex="0" aria-label="校准画布。方向键移动，按住 Shift 加大步长，擦除或补回时按空格落笔。"></canvas>'+
    '<div class="rvBlank" data-ref="blank"><span>'+icon('frame')+'</span><b>选择一张全身图</b><span>头顶与脚底都要入画</span>'+
    '<button type="button" data-action="import">选择本机图片</button></div>'+
    '<span class="rvCorner" data-ref="angleLabel" aria-hidden="true"></span></div>'+
   '<div class="rvTools" role="group" aria-label="校准工具">'+tool('move','移动')+tool('frame','框选')+tool('erase','擦除')+tool('paint','补回')+
    '<button type="button" data-action="undo" aria-label="撤销笔触" title="撤销上一次笔触">'+icon('undo')+'</button></div>'+
   '<p data-ref="toolNote" class="rvToolNote" hidden></p>'+
   '<div class="rvEdit" data-ref="edit">'+
    '<label class="rvRange" data-ref="brushLine" hidden><span>笔刷</span><input type="range" min="1" max="20" step="1" value="5" data-ref="brush"><output data-ref="brushOut">5%</output></label>'+
    '<div class="rvPair"><label><span>背景</span><select data-ref="background" aria-label="背景处理">'+
    '<option value="auto">自动去底</option><option value="alpha">保留透明</option><option value="full">使用整图</option></select></label>'+
    '<button type="button" data-action="fit">'+icon('frame')+'对齐头脚</button></div>'+
    '<label class="rvRange" data-ref="cutLine"><span>去底强度</span><input data-ref="strength" type="range" min="4" max="88" step="1" value="23"><output data-ref="strengthOut">23</output></label>'+
    '<label class="rvRange"><span>人物缩放</span><input data-ref="scale" type="range" min="40" max="180" step="1" value="100"><output data-ref="scaleOut">100%</output></label>'+
    '<div class="rvPair rvAngles"><label><span>视角</span><input type="number" min="-180" max="180" step="1" data-ref="angle" aria-label="视角度数" value="0"><span>°</span></label>'+
    '<button type="button" data-action="mirror" aria-pressed="false">'+icon('mirror')+'水平镜像</button></div>'+
    '<details class="rvFine"><summary>进阶对齐</summary>'+
   '<label class="rvRange"><span>校正倾斜</span><input type="range" data-ref="tilt" min="-18" max="18" step=".5" value="0"><output data-ref="tiltOut">0°</output></label>'+
   '<label class="rvGhost"><input type="checkbox" data-ref="ghost"><span>叠加首张参考轮廓</span></label></details>'+
   '<div class="rvPair rvActions"><button type="button" data-action="default">还原此图</button><button type="button" data-action="remove">移除此图</button></div>'+
   '</div><details class="rvGuide"><summary>取景和校准方法</summary>'+
    '<p>建议用同一角色、相同站姿与柔和纯色背景。按正面、左侧、背面、右侧、斜侧的顺序导入。右侧图的鼻尖应朝左。角度不符时可改度数或镜像。</p>'+
    '<p>拖动人物对齐中轴。基准框内才会参与重建。“框选”可从人物外侧拖出一个选框，或按两次空格确认首尾角，只保留框内主体。可用方向键微调，按住 Shift 加速。在画布按空格可用当前工具落笔，Ctrl 或 ⌘ 加 Z 撤销一次。补回时会显示底图。</p>'+
    '<p>透明图会自动使用已有透明通道。去底强度越大，去掉的近背景色越多。更换背景模式或强度会重新计算蒙版。PNG、JPEG、WebP 每张至多 24 MB、2400 万像素。图片仅在本机处理。</p></details>'
 }
 function mount(container,options={}){
  const doc=container.ownerDocument||document;
  const root=doc.createElement('section');root.className='rv';
  root.setAttribute('aria-label','参考图与对齐');
  root.innerHTML=markup();container.replaceChildren(root);
  const el=n=>root.querySelector('[data-ref="'+n+'"]');
  const buttons=k=>root.querySelectorAll('button[data-action="'+k+'"]');
  const all=Array(maxFrames).fill(null);
  let current=0,ticket=0,busy=false,mode='subject',instrument='move',radius=5,grab=null;
  let cursor={x:.5,y:.5,on:false},scheduled=0,painter=null,corner=null;
  let notified=0;
  const canvas=el('canvas'),ctx=canvas.getContext('2d');
  const layer=doc.createElement('canvas'),work=layer.getContext('2d');
  const outline=doc.createElement('canvas'),ink=outline.getContext('2d');
  outline.width=outline.height=384;
  let outlineAt=null;
  let sourceImage=null,sourceItem=null,maskCache=null,cachedMode='';
  const notify=(message,status='')=>{
   el('message').textContent=message;
   el('message').dataset.state=status
  };
  function check(){
   const list=all.filter(sampleCount),ok=ready(list);
   return {count:list.length,ok}
  }
  function report(){
   if(root.parentNode!==container)return;
   notified++;
   const {count,ok}=check(),has=all.filter(Boolean).length;
   el('count').textContent=has+' / 5';
   if(!has)notify('先放入正面与一个侧面。');
   else if(has>count)notify('有图片缺少有效轮廓，请调低强度或补回蒙版。','error');
   else if(!ok)notify('再选一个侧向视角，与现有方向至少错开 30°。');
   else notify('已对齐 '+count+' 个视角，可生成模型。','ready');
   if(typeof options.onChange==='function')options.onChange(count,ok)
  }
  function signal(){
   if(scheduled===ticket+1)return;
   // Slider changes are coalesced. Never call back after clear or unmount.
   const n=ticket;scheduled=n+1;
   const fn=()=>{if(scheduled===n+1)scheduled=0;if(n===ticket)report()};
   if(typeof requestAnimationFrame==='function')requestAnimationFrame(fn);else fn()
  }
  const commandState=(k,test)=>{for(const b of buttons(k))b.setAttribute('aria-pressed',String(b.dataset.value===test))};
  function clipOf(item){
   const t=transform(item),w=canvas.width,h=canvas.height,a=min(w-16,h-29);
   return {a,x:w/2-a*.5,y:h/2-a*.5,t}
  }
  function rebuildSource(item,visible){
   const {width:w,height:h,pixels}=item.source;
   if(item!==sourceItem||!sourceImage){
    layer.width=w;layer.height=h;
    sourceImage=work.createImageData(w,h);sourceImage.data.set(pixels);
    sourceItem=item;maskCache=null
   }
   if(maskCache!==item.mask||visible!==cachedMode){
    const out=sourceImage.data;
    if(visible==='photo')out.set(pixels);
    else for(let i=0;i<item.mask.length;i++){
     const q=i*4,inside=item.mask[i]===255;
     out[q]=visible==='mask'?39:pixels[q];
     out[q+1]=visible==='mask'?65:pixels[q+1];
     out[q+2]=visible==='mask'?61:pixels[q+2];
     out[q+3]=inside?255:instrument==='paint'&&pixels[q+3]>127?69:0;
    }
    work.putImageData(sourceImage,0,0);
    maskCache=item.mask;cachedMode=visible
   }
  }
  function drawGuide(item,x,y,a){
   if(!el('ghost').checked||!ink)return;
   const first=all.find(sampleCount);
   if(!first||first===item)return;
   if(outlineAt!==first){
    const pic=alignedFrame(first,384),mask=pic.pixels,layer=ink.createImageData(384,384);
    for(let i=0;i<384*384;i++){
     const k=i*4;if(!mask[k+3])continue;
     const row=floor(i/384),col=i%384;
     const edge=row<2||row>381||col<2||col>381||!mask[k-8+3]||!mask[k+8+3]||!mask[k-3072+3]||!mask[k+3072+3];
     layer.data[k]=228;layer.data[k+1]=98;layer.data[k+2]=41;layer.data[k+3]=edge?224:35
    }
    ink.putImageData(layer,0,0);outlineAt=first
   }
   ctx.drawImage(outline,x,y,a,a)
  }
  function draw(){
   if(!ctx)return;
   const w=canvas.width,h=canvas.height,item=all[current];
   ctx.clearRect(0,0,w,h);
   if(!item){sourceImage=sourceItem=maskCache=null;layer.width=layer.height=1;return}
   const {x,y,a,t}=clipOf(item),image=item.source;
   rebuildSource(item,mode);
   ctx.save();
   ctx.translate(x+a*t.ox,y+a*t.oy);ctx.rotate(t.angle);ctx.scale(a/t.fx,a/t.fy);
   ctx.drawImage(layer,-t.cx,-t.cy);ctx.restore();drawGuide(item,x,y,a);
   ctx.save();
   ctx.fillStyle='rgba(38,43,45,.23)';
   ctx.fillRect(0,0,w,y);ctx.fillRect(0,y+a,w,h-y-a);
   ctx.fillRect(0,y,x,a);ctx.fillRect(x+a,y,w-x-a,a);
   ctx.strokeStyle='#f5f1e6';ctx.lineWidth=3;ctx.strokeRect(x,y,a,a);
   ctx.strokeStyle='rgba(55,79,77,.72)';ctx.lineWidth=1.5;ctx.strokeRect(x,y,a,a);
   ctx.beginPath();ctx.setLineDash([9,6]);ctx.moveTo(x+a/2,y);ctx.lineTo(x+a/2,y+a);
   ctx.strokeStyle='rgba(146,76,50,.79)';ctx.stroke();
   ctx.beginPath();
   for(let i=1;i<=3;i++){ctx.moveTo(x,y+a*i*.25);ctx.lineTo(x+a,y+a*i*.25)}
   ctx.strokeStyle='rgba(65,84,82,.24)';ctx.stroke();
   ctx.setLineDash([]);
   ctx.lineWidth=3;ctx.strokeStyle='#994631';ctx.beginPath();
   for(const row of [y,y+a]){ctx.moveTo(x+a/2-16,row);ctx.lineTo(x+a/2+16,row)}
   ctx.stroke();
   if(instrument==='frame'&&cursor.on){
    const u=x+cursor.x*a,v=y+cursor.y*a;
    ctx.strokeStyle='#a53828';ctx.fillStyle='rgba(252,247,224,.19)';ctx.lineWidth=2;
    if(corner){
     const b=x+corner.x*a,c=y+corner.y*a;
     ctx.fillRect(b,c,u-b,v-c);ctx.strokeRect(b,c,u-b,v-c)
    }else{
     ctx.beginPath();ctx.moveTo(u-12,v);ctx.lineTo(u+12,v);ctx.moveTo(u,v-12);ctx.lineTo(u,v+12);ctx.stroke()
    }
   }else if(instrument!=='move'&&cursor.on){
    ctx.beginPath();ctx.arc(x+cursor.x*a,y+cursor.y*a,a*radius*.005,0,2*PI);
    ctx.lineWidth=4;ctx.strokeStyle='#fff';ctx.stroke();
    ctx.lineWidth=2;ctx.strokeStyle=instrument==='paint'?'#317965':'#b3402b';ctx.stroke()
   }
   ctx.restore()
  }
  function queuePaint(){
   if(painter!==null)return;
   if(typeof requestAnimationFrame!=='function')return draw();
   painter=requestAnimationFrame(()=>{painter=null;if(root.parentNode===container)draw()})
  }
  function thumbnail(i){
   outlineAt=null;
   const c=el('mini'+i),item=all[i];c.hidden=!item;el('plus'+i).hidden=!!item;
   const name=labelsFor(item?.angle,i);
   el('title'+i).textContent=name;
   for(const b of buttons('slot'))if(Number(b.dataset.value)===i)b.setAttribute('aria-label',name+'参考图'+(item?'，已导入':'，未导入'));
   if(!item)return;
   const t=c.getContext('2d');if(!t)return;
   const dims=min(c.width,c.height),pic=alignedFrame(item,dims),data=t.createImageData(dims,dims);
   data.data.set(pic.pixels);t.clearRect(0,0,c.width,c.height);t.putImageData(data,(c.width-dims)/2,(c.height-dims)/2)
  }
  function update(){
   const item=all[current],valid=!!item;
   el('slotName').textContent=labelsFor(item?.angle,current)+' · 校准';
   el('blank').hidden=valid;el('edit').hidden=!valid;
   el('angleLabel').textContent=valid?item.angle+'°':'';
   el('work').dataset.tool=instrument;
   commandState('slot',String(current));commandState('preview',mode);commandState('tool',instrument);
   for(const b of buttons('mirror'))b.setAttribute('aria-pressed',String(!!item?.mirror));
   for(const k of ['tool','preview','fit','default','remove','mirror','undo'])for(const b of buttons(k))b.disabled=!valid||busy||(k==='undo'&&!item.undo);
   for(const b of buttons('import'))b.disabled=busy;
   el('layout').disabled=busy;canvas.tabIndex=valid?0:-1;
   el('brushLine').hidden=instrument!=='erase'&&instrument!=='paint';
   el('toolNote').hidden=!valid||instrument==='move';
   el('toolNote').textContent=instrument==='frame'?'沿人物外缘拖出选框，或方向键移动并按两次空格。':
    instrument==='erase'?'拖动擦除误入画面的部分。空格可在光标处落笔。':'底图以浅色显示。拖动补回误删的衣角或发丝。';
   if(valid){
    el('brush').value=String(radius);el('brushOut').textContent=radius+'%';
    el('tilt').value=String(item.tilt);el('tiltOut').textContent=item.tilt+'°';
    el('ghost').disabled=all.find(sampleCount)===item||!all.some(sampleCount);
    el('angle').value=String(item.angle);el('scale').value=String(round(item.scale*100));
    el('scaleOut').textContent=round(item.scale*100)+'%';
    el('background').value=item.mode;el('strength').value=String(item.cut);
    el('cutLine').hidden=item.mode!=='auto'||item.alpha;
    el('strengthOut').textContent=String(item.cut)
   }
   draw()
  }
  function select(i){
   if(!Number.isInteger(i)||i<0||i>=maxFrames)return;
   grab=corner=null;current=i;cursor.on=false;instrument='move';maskCache=null;update()
  }
  function refresh(){
   for(let i=0;i<maxFrames;i++)thumbnail(i);
   update();report()
  }
  function reset(){
   ticket++;busy=false;current=0;instrument='move';mode='subject';grab=corner=null;
   cursor={x:.5,y:.5,on:false};all.fill(null);el('file').value='';refresh()
  }
  function load(frames){
   if(!Array.isArray(frames)||frames.length>maxFrames)throw Error('一次最多导入五个视图。');
   const views=frames.map((f,i)=>{
    if(!rawOK(f,maxPixels)||f.width!==f.height||!Number.isFinite(f.angle))throw Error('示范图像的尺寸或视角不正确。');
    const source={width:f.width,height:f.height,pixels:new Uint8ClampedArray(f.pixels)};
    const slot=fresh(source,clamp(f.angle,-180,180),true);
    return slot
   });
   ticket++;busy=false;grab=corner=null;instrument='move';mode='subject';current=0;
   all.fill(null);
   for(let i=0;i<views.length;i++)all[i]=views[i];
   refresh()
  }
  function frames(size=384){
   if(!Number.isSafeInteger(size)||size<8||size>1024)throw Error('校准尺寸应在 8 到 1024 之间。');
   return all.filter(sampleCount).map(item=>alignedFrame(item,size))
  }
  // Hold exactly one build's editable plates in the owner. Source pixels
  // are immutable. A mask is only copied when a brush writes to it.
  function checkpoint(){
   const selected=current,slots=all.map(item=>item&&{...item,undo:null});
   return ()=>{
    ticket++;busy=false;grab=corner=null;mode='subject';instrument='move';current=selected;
    cursor={x:.5,y:.5,on:false};maskCache=outlineAt=null;
    for(let i=0;i<maxFrames;i++)all[i]=slots[i]&&{...slots[i]};
    el('file').value='';refresh()
   }
  }
  const note=()=>{
   const n=Number(el('layout').value);
   el('file').multiple=n<=1;
   el('fileNote').textContent=n===0?'可拖入横排多视图，或一次选择 1–5 张独立图片。':n===1?'可拖入 1–5 张图片。单张替换所选角度，多张依次填入。':
    '导入横排的 '+n+' 视图长图，按左到右切分并覆盖整组。'
  };
  function frameBox(item,a,b){
   const {width:w,height:h}=item.source;
   const t=transform(item);
   const x0=min(a.x,b.x),y0=min(a.y,b.y),x1=max(a.x,b.x),y1=max(a.y,b.y);
   corner=null;
   if((x1-x0)*t.fy<4||(y1-y0)*t.fy<7){notify('请从人物一角拖到对角，框住完整身体。','error');queuePaint();return}
   beginEdit(item);
   for(let y=0,k=0;y<h;y++)for(let x=0;x<w;x++,k++){
    if(!item.mask[k])continue;
    const u=(x+.5-t.cx)/t.fx,v=(y+.5-t.cy)/t.fy;
    const i=t.c*u-t.s*v+t.ox,j=t.s*u+t.c*v+t.oy;
    if(i<x0||i>x1||j<y0||j>y1)item.mask[k]=0
   }
   finishEdit(item,true)
  }
  function beginEdit(item,replace=false){
   item.undo={mask:item.mask,crop:boxCopy(item.crop),scale:item.scale,x:item.x,y:item.y,
    painted:item.painted,cut:item.cut,mode:item.mode};
   if(!replace)item.mask=item.mask.slice();
   item.painted=true
  }
  function finishEdit(item,fit=false){
   item.box=bounds(item.mask,item.source.width,item.source.height);
   if(fit)recenter(item);
   maskCache=null;thumbnail(current);update();signal()
  }
  function undo(){
   const item=all[current];if(!item?.undo)return;
   Object.assign(item,item.undo);item.undo=null;finishEdit(item)
  }
  function recut(item,nextMode,cut){
   beginEdit(item,true);
   item.cut=cut;item.mode=nextMode;
   item.mask=segment(item.source,item.mode,item.cut);item.painted=false;
   finishEdit(item,true)
  }
  async function imported(input){
   const files=Array.from(input||[]),layout=Number(el('layout').value)||0;
   if(!files.length)return;
   if(files.length>maxFrames||layout>1&&files.length!==1){
    notify(layout>1?'横排模式只需选择一张长图。':'一次最多选择五张。','error');return
   }
   const id=++ticket,target=current,prepared=[];
   busy=true;update();
   try{
    for(let j=0;j<files.length;j++){
     notify('正在本机读取 '+(j+1)+' / '+files.length+' …');
     const joint=layout===0&&files.length===1;
     const image=await readFile(files[j],joint?5:max(1,layout),doc);
     if(id!==ticket||root.parentNode!==container)return;
     const count=joint?automaticCount(image):layout;
     if(count>1)prepared.push(...pieces(image,count).map(downsample));
     else prepared.push(downsample(image))
    }
    if(id!==ticket||root.parentNode!==container)return;
    const start=prepared.length>1?0:target;
    const views=prepared.map((img,j)=>fresh(img,dimensions[j+start]));
    if(prepared.length>1||all.some(v=>v?.aligned))all.fill(null);
    for(let i=0;i<views.length;i++)all[start+i]=views[i];
    busy=false;instrument='move';mode='subject';current=start;grab=null;refresh();
    if(prepared.length===1&&files.length===1&&prepared[0].width>prepared[0].height*1.35)
     notify('导入的是长图吗？切换到“横排”后重新选择即可分割。')
   }catch(e){
    if(id===ticket){
     busy=false;update();
     notify([decodeError,imageError].includes(e?.message)?e.message:'无法读图，请核对格式或换一张较小的图片。','error')
    }
   }
  }
  function edit(item,dx,dy){
   item.x=clamp(item.x+dx,-.83,.83);item.y=clamp(item.y+dy,-.82,.82)
  }
  function dab(item,a,b){
   stroke(item,inside(item,a.x,a.y),inside(item,b.x,b.y),item.crop.height*radius*.005/item.scale,
     instrument==='erase'?0:255);
   maskCache=null;queuePaint()
  }
  function pos(e,item){
   const b=canvas.getBoundingClientRect(),p=clipOf(item);
   return {x:((e.clientX-b.left)*canvas.width/b.width-p.x)/p.a,
    y:((e.clientY-b.top)*canvas.height/b.height-p.y)/p.a,on:true}
  }
  const pointer=e=>{
   const item=all[current];if(!item||busy||grab&&grab.id!==e.pointerId)return;
   const p=pos(e,item);cursor=p;
   if(grab){
    if(instrument==='move')edit(item,p.x-grab.p.x,p.y-grab.p.y);
    else if(instrument!=='frame')dab(item,grab.p,p);
    grab.p=p
   }
   if(grab||instrument!=='move')queuePaint()
  };
  const lift=e=>{
   if(!grab||grab.id!==e.pointerId)return;
   const a=grab;grab=null;
   if(all[current]!==a.item)return;
   if(instrument==='move'){thumbnail(current);queuePaint();signal()}
   else if(instrument==='frame')frameBox(a.item,corner||a.p,cursor);
   else finishEdit(a.item)
  };
  canvas.addEventListener('pointerdown',e=>{
   const item=all[current];if(!item||busy||grab||e.button!==0)return;
   e.preventDefault();canvas.focus({preventScroll:true});
   const p=pos(e,item);cursor=p;grab={id:e.pointerId,p,item};
   canvas.setPointerCapture(e.pointerId);
   if(instrument==='frame'){corner=p;queuePaint()}
   else if(instrument!=='move'){beginEdit(item);dab(item,p,p)}
  });
  canvas.addEventListener('pointermove',pointer);
  canvas.addEventListener('pointerup',e=>{pointer(e);lift(e)});
  canvas.addEventListener('lostpointercapture',lift);canvas.addEventListener('pointercancel',lift);
  canvas.addEventListener('pointerleave',()=>{if(!grab){cursor.on=false;queuePaint()}});
  canvas.addEventListener('keydown',e=>{
   const item=all[current];if(!item||busy)return;
   const moves={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]};
   if((e.ctrlKey||e.metaKey)&&e.code==='KeyZ'){e.preventDefault();undo();return}
   if(e.ctrlKey||e.metaKey||e.altKey)return;
   if(e.code==='Escape'&&instrument==='frame'){corner=null;queuePaint();return}
   if(e.code==='Space'&&instrument==='frame'){
    e.preventDefault();if(e.repeat)return;
    cursor.on=true;
    if(!corner){corner={...cursor};queuePaint()}else frameBox(item,corner,cursor);
    return
   }
   if(e.code==='Space'&&instrument!=='move'){
    e.preventDefault();beginEdit(item);cursor.on=true;dab(item,cursor,cursor);finishEdit(item);return
   }
   if(!Object.hasOwn(moves,e.code))return;
   const [x,y]=moves[e.code],k=(e.shiftKey?10:1)/384;
   e.preventDefault();
   if(instrument==='move'){
    edit(item,x*k,y*k);thumbnail(current);signal()
   }else{
    cursor.x=clamp(cursor.x+x*k,0,1);cursor.y=clamp(cursor.y+y*k,0,1);cursor.on=true
   }
   queuePaint()
  });
  root.addEventListener('click',e=>{
   const button=e.target.closest?.('button[data-action]');if(!button||button.disabled)return;
   const {action,value}=button.dataset,item=all[current];
   if(action==='import'){el('file').click();return}
   if(action==='slot'){select(Number(value));return}
   if(!item||busy)return;
   if(action==='preview'){
    mode=value;
    if(value==='photo')instrument='move';
    maskCache=null;update();return
   }
   if(action==='tool'){
    corner=null;instrument=value;cursor={x:.5,y:.5,on:false};
    if(instrument!=='move'&&mode==='photo')mode='subject';
    maskCache=null;update();return
   }
   if(action==='undo'){undo();return}
   if(action==='fit'){
    if(!item.box){notify('蒙版为空，请先补回人物或还原这张图。','error');return}
    recenter(item)
   }else if(action==='default'){
    all[current]=fresh(item.source,item.original,item.aligned);
    instrument='move';mode='subject'
   }else if(action==='remove'){
    all[current]=null;instrument='move'
   }else if(action==='mirror')item.mirror=!item.mirror;
   else return;
   thumbnail(current);update();signal()
  });
  el('layout').addEventListener('change',note);
  el('file').addEventListener('change',e=>{
   const files=Array.from(e.target.files||[]);e.target.value='';imported(files)
  });
  for(const key of ['dragenter','dragover','dragleave','drop'])root.addEventListener(key,e=>{
   e.preventDefault();
   if(key==='dragleave'&&root.contains(e.relatedTarget))return;
   el('drop').classList.toggle('rvDropping',key==='dragover'||key==='dragenter');
   if(key==='drop'&&!busy)imported(e.dataTransfer?.files)
  });
  el('brush').addEventListener('input',e=>{
   radius=clamp(+e.target.value||5,1,20);el('brushOut').textContent=radius+'%';cursor.on=true;queuePaint()
  });
  el('angle').addEventListener('change',e=>{
   const item=all[current];if(!item||busy)return;
   const val=e.target.value;
   if(val!==''&&Number.isFinite(+val))item.angle=clamp(round(+val),-180,180);
   thumbnail(current);update();signal()
  });
  el('scale').addEventListener('input',e=>{
   const item=all[current];if(!item||busy)return;
   item.scale=clamp(+e.target.value||100,40,180)/100;
   el('scaleOut').textContent=round(item.scale*100)+'%';thumbnail(current);queuePaint();signal()
  });
  el('tilt').addEventListener('input',e=>{
   const item=all[current];if(!item||busy)return;
   item.tilt=clamp(round(Number(e.target.value)*2)/2||0,-18,18);
   el('tiltOut').textContent=item.tilt+'°';thumbnail(current);queuePaint();signal()
  });
  el('ghost').addEventListener('change',queuePaint);
  el('strength').addEventListener('input',e=>{el('strengthOut').textContent=e.target.value});
  el('strength').addEventListener('change',e=>{
   const item=all[current];if(!item||busy)return;
   const cut=clamp(round(+e.target.value||23),4,88);
   if(cut!==item.cut)recut(item,item.mode,cut)
  });
  el('background').addEventListener('change',e=>{
   const item=all[current];if(!item||busy||!modeList.includes(e.target.value))return;
   if(e.target.value!==item.mode)recut(item,e.target.value,item.cut)
  });
  note();for(let i=0;i<maxFrames;i++)thumbnail(i);update();
  Promise.resolve().then(()=>{if(!notified&&!ticket)report()});
  return {frames,reset,load,checkpoint}
 }
 return {mount}
})();
