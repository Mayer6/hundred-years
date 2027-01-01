'use strict';
// Bind-space guide samples in millimetres, Y measured up from the chin.
// The stage projects these samples through the same face shader and view
// as the character. A drag operates on the ordinary, local card controls.
const FaceHandles=(()=>{
 const guides=[];
 function mark(title,x,y,z,mat,bone,horizontal,up,options={}){
  for(const side of x?[1,-1]:[0])guides.push({
   title,side,horizontal,up,...options,
   p:[.001*x*side,1.505+.001*y,.001*z,mat,bone]
  })
 }
 mark('眉峰',36,134,78,8,9,'browLength','browArch',{compact:1});
 mark('眼睛',31,117,82,6,6,'space','eyeHeight',{compact:-1,sideX:'eyeDepth',invertSide:true});
 mark('眼尾',46,118.5,71,8,7,'eyeWidth','tilt',{fine:true});
 mark('颧骨',50,91,65,1,0,'face','cheekHeight',{compact:1,sideX:'cheekVolume'});
 mark('鼻梁',0,101,96,1,0,'noseWidth','nose',{fine:true,frontOnly:true});
 mark('鼻尖',0,81.6,103,1,0,'noseWing','noseLength',{sideX:'noseTip'});
 mark('嘴角',21,51,79,7,10,'mouth','lipCurve',{compact:1,sideX:'lipDepth'});
 mark('下颌',47,44,39,1,0,'chin','jawAngle',{compact:-1,invertY:true,frontOnly:true});
 mark('下巴',0,16,76,1,0,'chinWidth','chinLength',{sideX:'chinDepth',invertY:true});
 const points=guides.map(g=>g.p);
 const cap=(n,l,h)=>Math.min(h,Math.max(l,n));
 // Character height multiplies both the orthographic view and vertex
 // positions, and therefore cancels out of the normalized screen position.
 function project(source,width,height,angle,zoom,center){
  const a=angle*Math.PI/180,ca=Math.cos(a),sa=Math.sin(a);
  const sy=Math.max(1.978/zoom,.749*height/(width*zoom)),scale=height/sy;
  const compact=scale<1850,sideView=Math.abs(sa)>.62,farSide=sa>0?1:-1;
  const rows=[];
  if(ca<-.12||!Number.isFinite(scale)||width<60||height<90)return rows;
  for(let i=0;i<guides.length;i++){
   const g=guides[i],s=g.side;
   if(sideView&&(g.frontOnly||s===farSide))continue;
   if(g.fine&&(compact||sideView||Math.abs(sa)>.39))continue;
   if(!sideView&&compact&&g.compact&&g.compact!==s)continue;
   const x=source[3*i],y=source[3*i+1],z=source[3*i+2];
   const X=width*.5+scale*(ca*x+sa*z);
   const Y=height*.5-scale*(y-center-.039*(ca*z-sa*x));
   if(!(X>9&&X<width-9&&Y>12&&Y<height-15))continue;
   const sideAxis=sideView&&g.sideX;
   const kx=sideAxis||g.horizontal,ky=g.up;
   const sx=sideAxis?(sa>0?1:-1)*(g.invertSide?-1:1):s||1;
   rows.push({i,X,Y,kx,ky,sx,sy:g.invertY?1:-1,compact,scale,side:s,title:g.title})
  }
  return rows
 }
 function mount({root,info,getEditor,getStage,invalidate}){
  let enabled=false,live=false,active=null,rows=new Map(),projections=null,lastKey='';
  const setHint=text=>{if(info.textContent!==text)info.textContent=text};
  const description=()=>rows.size?'拖动圆点调整五官 · 拖动空白处转身':'转到正面或侧面查看控制点';
  const explain=r=>'↔ '+TravelerProfile.caps[r.kx]+'　↕ '+TravelerProfile.caps[r.ky];
  function finish(cancel=false){
   if(!active)return;
   const saved=active;active=null;
   saved.el.removeAttribute('data-moving');
   if(saved.el.hasPointerCapture?.(saved.id))saved.el.releasePointerCapture(saved.id);
   getEditor().endDrag(cancel);setHint(description());invalidate()
  }
  function down(e,i,el){
   if(!live||active||e.button!==0&&e.pointerType==='mouse'||!rows.has(i))return;
   const row=rows.get(i),start=getEditor().beginDrag([row.kx,row.ky]);
   if(!start)return;
   e.preventDefault();e.stopPropagation();
   el.setPointerCapture(e.pointerId);el.setAttribute('data-moving','true');
   active={row,el,id:e.pointerId,start,x:e.clientX,y:e.clientY};
   setHint(explain(row))
  }
  function move(e){
   if(!active||active.id!==e.pointerId)return;
   const {row:r,x,y,start}=active;
   const delta=e.shiftKey ? .22 : 1;
   const factor=delta/cap(r.scale*.00055,.75,1.85);
   let dx=e.clientX-x,dy=e.clientY-y;
   if(Math.abs(dx)<2.5)dx=0;
   if(Math.abs(dy)<2.5)dy=0;
   const value=(key,d)=>cap(Math.round(start[key]+d*factor),0,100);
   const a=value(r.kx,r.sx*dx),b=value(r.ky,r.sy*dy);
   getEditor().drag({[r.kx]:a,[r.ky]:b});
   setHint('↔ '+TravelerProfile.caps[r.kx]+' '+a+'　↕ '+TravelerProfile.caps[r.ky]+' '+b)
  }
  const buttons=guides.map((g,i)=>{
   const b=document.createElement('button');b.type='button';b.hidden=true;
   b.className='faceGrip';b.setAttribute('aria-describedby',info.id);
   b.addEventListener('pointerdown',e=>down(e,i,b));
   b.addEventListener('pointermove',move);
   b.addEventListener('pointerup',e=>{if(active?.id===e.pointerId)finish()});
   b.addEventListener('pointercancel',e=>{if(active?.id===e.pointerId)finish(true)});
   b.addEventListener('lostpointercapture',e=>{if(active?.id===e.pointerId)finish()});
   const highlight=()=>{if(!active&&rows.has(i))setHint(explain(rows.get(i)))};
   b.addEventListener('pointerenter',highlight);b.addEventListener('focus',highlight);
   b.addEventListener('pointerleave',()=>{if(!active)setHint(description())});
   b.addEventListener('blur',()=>{if(!active)setHint(description())});
   b.addEventListener('keydown',e=>{
    if(active||!live||!rows.has(i))return;
    const r=rows.get(i),shift=e.shiftKey?5:1;
    const dist={ArrowLeft:-r.sx,ArrowRight:r.sx,ArrowUp:-r.sy,ArrowDown:r.sy};
    if(!Object.hasOwn(dist,e.key))return;
    e.preventDefault();e.stopPropagation();
    const k=e.key==='ArrowLeft'||e.key==='ArrowRight'?r.kx:r.ky;
    const start=getEditor().beginDrag([k]);
    if(start){getEditor().drag({[k]:start[k]+shift*dist[e.key]});getEditor().endDrag()}
   });
   // A click generated by screen readers opens the relevant sliders.
   b.addEventListener('click',e=>{
    if(!e.detail&&live&&rows.has(i)){
     const r=rows.get(i);
     if(getEditor().beginDrag([r.kx,r.ky]))getEditor().endDrag()
    }
   });
   root.append(b);return b
  });
  function update(view,allowed){
   live=enabled&&allowed;
   root.hidden=info.hidden=!live;
   if(!live){if(active)finish(true);return}
   const {appearance,angles,zoom,center,expression}=view;
   const key=TravelerProfile.visual(appearance)+'/'+expression;
   if(lastKey!==key||!projections){
    lastKey=key;
    projections=getStage()?.projectFace(points,appearance,expression)||null
   }
   if(!projections){
    for(const b of buttons)b.hidden=true;rows=new Map();
    setHint('此设备未能开启控制点，请使用右侧或下方滑杆');return
   }
   const w=root.clientWidth,h=root.clientHeight;
   const next=project(projections,w,h,angles[0],zoom,center);
   rows=new Map(next.map(r=>[r.i,r]));
   for(let i=0;i<buttons.length;i++){
    const node=buttons[i],r=rows.get(i);
    if(!r){if(active?.el!==node)node.hidden=true;continue}
    node.hidden=false;node.style.left=r.X+'px';node.style.top=r.Y+'px';
    node.dataset.compact=String(r.compact);
    const name=(r.side<0?'左侧':r.side>0?'右侧':'')+r.title;
    node.setAttribute('aria-label',name+' · '+TravelerProfile.caps[r.kx]+'与'+TravelerProfile.caps[r.ky]);
    node.title=explain(r)
   }
   if(!active&&!root.contains(document.activeElement))setHint(description())
  }
  function toggle(value){
   enabled=!!value;
   if(!enabled){finish(true);live=false;root.hidden=info.hidden=true}
   invalidate()
  }
  return {update,toggle,finish,get enabled(){return enabled},get active(){return !!active}}
 }
 return {mount,project,points}
})();
