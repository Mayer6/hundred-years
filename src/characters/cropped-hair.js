'use strict';
// A short, swept two-block cut. A close cap underlies every lock. The
// hairline turns around the ear, the nape tapers into the occiput, and
// the longer top is combed from an offset part. All controls use the
// same chin-relative millimetre coordinates as the two portrait heads.
function buildCroppedHair(g,detail=1,appearance=null){
 const {max,min,abs,hypot,sin,cos,sqrt,exp,floor,PI,sign,fround}=Math,T=2*PI,hi=detail>.74;
 const saved=[g.material,g.bone,g.uvFace],audio=!!appearance?.audio;
 const lerp=(a,b,t)=>a+(b-a)*t,clamp=t=>min(1,max(0,t));
 const ease=(a,b,v)=>{const t=clamp((v-a)/(b-a));return t*t*(3-2*t)};
 const bell=(v,d)=>exp(-((v/d)**2));
 const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
 const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
 const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
 const norm=a=>{const s=1/(hypot(a[0],a[1],a[2])||1);return [a[0]*s,a[1]*s,a[2]*s]};
 const add=(a,b,k)=>[a[0]+b[0]*k,a[1]+b[1]*k,a[2]+b[2]*k];
 const mix=(a,b,t)=>[lerp(a[0],b[0],t),lerp(a[1],b[1],t),lerp(a[2],b[2],t)];
 const pigment=k=>{
  const v=min(63,max(6,Math.round(k)));
  return '#'+(0x1000000+65536*v+256*(v-1)+v+2).toString(16).slice(1)
 };
 function random(seed){
  let n=seed>>>0;
  return ()=>((n=Math.imul(n,1664525)+1013904223>>>0)/4294967296)
 }
 function fitted(p){
  if(!audio)return p;
  const [x,h,z]=p,dx=abs(x),across=-27+14*(dx/89)**2.3;
  const band=(1-ease(7.4,19.7,abs(z-across)))*ease(132,168,h);
  const ear=(1-ease(.93,1.56,((h-105)/34)**2+((z+9)/32)**2))*ease(58,74,dx);
  return [x-sign(x)*(band*ease(39,76,dx)*3.04+ear*2.2),h-band*ease(192,228,h)*4.25,z]
 }
 // A single shaded patch handles the cap, solid ribbons and soft cards.
 // All adjoining faces share a normal unless a ribbon folds past itself.
 function patch(n,m,kind,point){
  g.material=kind;
  const stride=n+1;
  let prev=null,row=null,next=null;
  function ring(j){
   const r=[];
   for(let i=0;i<=n;i++){
    const [pos,tone,u,v]=point(i/n,j/m,i,j);
    const [x,h,z]=fitted(pos);
    r.push({p:[fround(x*.001),fround(1.505+h*.001),fround(z*.001)],c:pigment(tone),u:clamp(u),v:clamp(v)})
   }
   return r
  }
  function face(a,b,c){
   const normal=cross(sub(b.p,a.p),sub(c.p,a.p));
   const area=dot(normal,normal);if(area<2.25e-27)return;
   const limit=sqrt(area)*.0001;
   const na=dot(normal,a.n)>limit?a.n:norm(normal),nb=dot(normal,b.n)>limit?b.n:norm(normal),nc=dot(normal,c.n)>limit?c.n:norm(normal);
   g.uvFace=[a.u,a.v,b.u,b.v,c.u,c.v];
   if(g.shadedTri)g.shadedTri(a.p,b.p,c.p,a.c,b.c,c.c,na,nb,nc);
   else if(g.smoothTri)g.smoothTri(a.p,b.p,c.p,a.c,na,nb,nc);
   else g.tri(a.p,b.p,c.p,a.c)
  }
  next=ring(0);
  for(let j=0;j<=m;j++){
   prev=row;row=next;next=j<m?ring(j+1):row;
   for(let i=0;i<=n;i++){
    const du=sub(row[min(i+1,n)].p,row[max(0,i-1)].p),dv=sub(next[i].p,(prev||row)[i].p);
    row[i].n=norm(cross(du,dv))
   }
   if(prev)for(let i=0;i<n;i++){
    face(prev[i],prev[i+1],row[i]);face(prev[i+1],row[i+1],row[i])
   }
  }
 }
 const head=[
  [21,36.7,59.7,17.8],[30,46.1,70.7,10.3],[39,51.6,77.8,4.8],[49,56.9,83.5,-.92],
  [60,61.36,88.4,-5.17],[72,65.4,92.32,-8.61],[86,69.29,96.34,-11.29],
  [100,71.38,98.4,-12.59],[112,71.9,99.13,-13.71],[123,71.83,99.6,-13.82],
  [134,72.12,100.51,-13.5],[146,72.81,102.54,-13.23],[160,73.18,101.9,-13.15],
  [171,72.1,100.4,-13.87],[183,68.7,95.54,-14.76],[194,63.86,88.22,-16.12],
  [203,57.65,77.99,-18.3],[211,48.1,64.2,-20.51],[217,36.54,49.11,-22.68],
  [221,22.12,30.1,-23.2],[222.8,8.87,12.16,-23.2],[223.2,0,0,-23.2]
 ];
 const line=[
  [0,177.8],[.116,181.5],[.271,181.4],[.431,175.1],[.593,169.2],[.733,168.5],
  [.811,169.1],[.937,153.2],[1.018,148.9],[1.109,145.1],[1.204,127.5],
  [1.289,103.92],[1.32,102.5],[1.38,115.2],[1.45,124.5],[1.51,127.2],
  [1.589,126.4],[1.675,116.4],[1.752,95.7],[1.85,79.6],[2.08,69.8],
  [2.34,61.2],[2.65,56.91],[2.895,54.1],[PI,53.12]
 ];
 function section(rows,h){
  const last=rows.length-1;
  let i=0;while(i<last-1&&h>rows[i+1][0])i++;
  const a=rows[max(0,i-1)],b=rows[i],c=rows[i+1],d=rows[min(last,i+2)];
  const span=c[0]-b[0],t=clamp((h-b[0])/span),s=t*t*(3-2*t);
  const calc=k=>lerp(b[k],c[k],s)+span*t*(1-t)*((1-t)*(c[k]-a[k])/(c[0]-a[0])-t*(d[k]-b[k])/(d[0]-b[0]));
  return rows===line?calc(1):[calc(1),calc(2),calc(3)]
 }
 function root(a){
  if(a>PI)a-=T;if(a<-PI)a+=T;
  const x=abs(a);
  return section(line,x)+.92*sin(8*a)+.53*cos(17*a)+.24*sin(28*a)+.39*cos(41*a)
 }
 function shell(a,h,lift=0){
  const [w,d,z0]=section(head,h),s=sin(a),c=cos(a),x=w*s,z=z0+d*c;
  const U=clamp((h-143)/80.2),A=sqrt(max(0,1-U*U));
  const n=norm([s*A*1.11,U,c*A*.923]);
  const fromEdge=ease(0,29,h-root(a)),crown=ease(129,218,h);
  const front=max(0,c),swell=bell(h-194,39);
  const amount=(3.34+5.46*crown+1.56*swell+5.61*front*swell*ease(0,.39,A))*(.245+.755*fromEdge);
  const loft=bell(z-24,68)*bell(x+20,49)*ease(163,216,h);
  const bias=audio?1-ease(9,23,abs(z+24)):0;
  const ripple=A*(.33*sin(a*20+h*.029)+.39*sin(13*a+h*.021))*(.25+.75*fromEdge);
  const part=bell(x-(7.8+z*.165),4.9)*ease(184,218,h);
  const liftTop=2.34*bell(x-23,30)*bell(z-9,42)*ease(188,213,h);
  return add([x,h+loft*(7.61-2.4*bias)+liftTop,z],n,amount+ripple-2.21*part+lift)
 }
 function curve(path,t){
  const N=path.length-1,f=clamp(t)*N,i=min(N-1,floor(f)),u=f-i;
  const a=path[max(0,i-1)],b=path[i],c=path[i+1],d=path[min(N,i+2)];
  const k=u*u*(3-2*u),m=.5*u*(1-u);
  return [0,1,2].map(j=>lerp(b[j],c[j],k)+m*((c[j]-a[j])*(1-u)-(d[j]-b[j])*u))
 }
 // Each tuft has a convex centre, feathered slivers, and a few
 // submillimetre flyaways. A continuous guide follows the local scalp.
 function lock(path,width,depth,seed,mode=0){
  const rand=random(seed),wave=rand()*T,shade=14.02+rand()*9.86;
  const bang=mode===1,small=mode===2,top=mode===3,silk=mode===4;
  const phase=rand()*4.7,turn=(rand()-.5)*(bang?.62:.29);
  const cache=new Map();
  function guide(t){
   const found=cache.get(t);if(found)return found;
   const p=curve(path,t),tangent=norm(sub(curve(path,t+.0021),curve(path,t-.0021)));
   const normal=norm([p[0]/73,max(-.06,(p[1]-128)/84),(p[2]+13)/97]);
   const side=norm(cross(tangent,normal)),out=norm(cross(side,tangent));
   const a=turn*sin(4.1*t+phase)+.058*sin(5.2*t+wave);
   const right=add([side[0]*cos(a),side[1]*cos(a),side[2]*cos(a)],out,sin(a));
   const ahead=norm(cross(right,tangent));
   const k=.007+.993*(.28+.72*ease(0,.287,t))*(1-ease(bang?.312:.526,1,t))**(bang?.905:.698);
   const row={p,right,ahead,k};cache.set(t,row);return row
  }
  const steps=hi?(bang?31:small?14:top?24:25):(bang?18:small?7:11);
  function place(f,q,t,lateral=0,height=0){
   const ribs=.064*cos(10*q+phase+t*2)+.036*cos(17*q+wave-3*t);
   const rise=f.k*depth*(.76-.907*q*q+ribs)+height;
   return add(add(f.p,f.right,width*f.k*q+lateral),f.ahead,rise)
  }
  const tint=(t,q,h)=>shade+3.11*sin(PI*t)-2.94*q*q+1.26*sin(9*q+t+phase)+.97*cos(q*5-wave-t*1.4)+h+
   (silk?4.29:bang||top?0:7.25*ease(.63,.97,t));
  patch(hi?(bang?10:small?4:6):bang?5:3,steps,5,(u,t)=>{
   const q=u*2-1;
   return [place(guide(t),q,t),tint(t,q,0),u,t]
  });
  const count=hi?(bang?12:small?3:top?7:6):bang?3:small?0:1;
  for(let i=0;i<count;i++){
   const card=i< (bang?3:small?1:2),polarity=i%2?-1:1;
   const centre=polarity*(i<2?.68+.21*rand():.84*rand());
   const offset=(rand()-.5)*.41,reach=.24+rand()*(bang?2.56:1.33);
   const drift=(rand()-.5)*(bang?5.16:2.61),height=.36+rand()*(bang?1.29:.62);
   const span=card?width*(.168+rand()*.218):.052+.105*rand();
   const bias=rand()*6.8-.72,begin=.033+rand()*.27,stop=.918+rand()*.081;
   const frequency=3+rand()*4.2;
   patch(card?2:1,hi?steps-3:steps-2,card?11:5,(u,v)=>{
    const t=lerp(begin,stop,v),f=guide(t),amp=max(0,sin(v*PI)),end=ease(.61,1,v);
    const q=centre+offset*sin(frequency*v+phase)*amp;
    const across=(u*2-1)*span*(.037+amp**.61);
    const lateral=across+amp*drift*(silk?.95:.42)+end*polarity*reach;
    const rise=height*amp*(silk?1.74:1)+.184*sin(v*6.1+wave)*amp-.32*(1-amp);
    const p=place(f,q,t,lateral,rise);
    if(bang&&!card){
     p[0]+=end*polarity*reach*.51;p[1]-=end*(reach*.83);p[2]+=end*reach*.21
    }
    return [p,tint(t,q,bias),u,v]
   })
  }
 }
 try{
  g.bone=0;g.uvFace=null;
  patch(hi?140:74,hi?42:24,5,(u,v)=>{
   const a=(.5-u)*T,edge=root(a),h=223.2-(223.2-edge)*v**1.82;
   const p=shell(a,h,-.31-1.78*ease(.911,1,v));
   const k=14.23+1.11*cos(21*a+2*v)+1.42*sin(17*a+.75*v)-2.34*(1-v);
   return [p,k,u,v]
  });
  // Tapered sides and nape. Ends are turned inward, never splayed over
  // the cheek. Shorter groups near the ear break up the hairline.
  const perimeter=T-1.72;
  for(let i=0;i<51;i++){
   const rnd=random(6311+i*5171),r=rnd(),a=.86+perimeter*(i+.28+.47*rnd())/51;
   const left=a<PI,side=left?1:-1,bottom=root(a)-1.3-rnd()*3.4;
   const top=202+11*rnd(),phase=rnd()*T,points=[];
   const nape=abs(a-PI)<1.14;
   for(let j=0;j<=9;j++){
    const t=j/9,h=lerp(top,bottom,t);
    const swirl=(nape?.169*(1-t)-.116*sin(4.72*t)*sin(a):side*(-.37*(1-t)+.142*sin(PI*t)))+
      .057*sin(t*PI+.15)*sin(phase+1.671*t);
    const lift=-1.65+3.57*sin(t*PI)**.82+.52*sin(phase+4*t);
    points.push(shell(a+swirl,h,lift))
   }
   lock(points,5.42+1.88*r,1.64+rnd()*.77,91637+951*i)
  }
  for(let i=0;i<34;i++){
   const rnd=random(3661+19427*i),a=.81+(T-1.62)*(i+.15+.71*rnd())/34;
   const base=root(a)-3.66*rnd(),length=18+22*rnd(),points=[];
   for(let j=0;j<=5;j++){
    const t=j/5;
    points.push(shell(a+.035*sin(t*PI)-.028*(1-t),base+length*(1-t),-.63+1.95*sin(PI*t)-.28*t))
   }
   lock(points,2.7+1.57*rnd(),.92+.46*rnd(),72172+i*1229,2)
  }
  // Comb the crown away from an offset part. The individual paths fan
  // rearwards and then bend into the longer outer layer above the ear.
  for(const side of [-1,1])for(let i=0;i<16;i++){
   const rnd=random(136431+7133*i+side),u=(i+.48+.39*rnd())/16;
   const a=side*(.962+2.381*u),start=13.6-21.62*u;
   const to=117+31*rnd()-33*u,phase=rnd()*T,points=[],swing=3.96+rnd()*4.71;
   for(let j=0;j<=11;j++){
    const t=j/11,h=223.2-(223.2-to)*t**1.8;
    const angle=a+side*(.074-.366*sin(t*PI)+.084*sin(5*t+phase));
    const lift=-1.2+sin(t*PI)**.73*(swing+.64*sin(4.9*t+phase))-.93*t;
    const p=shell(angle,h,lift);
    p[0]+=start*(1-ease(0,.729,t));p[2]-=(u-.43)*18.7*(1-ease(0,.82,t));
    p[1]-=(1-t)**4*(1.46+1.75*u);
    if(side<0)p[1]+=2.62*sin(t*PI)*bell(u-.16,.38);
    points.push(p)
   }
   lock(points,7.39+rnd()*2.46,2.56+1.27*rnd(),41219+i*3259+side*4287,3)
  }
  // Paired forelocks are designed as separate guides. The wider sweep
  // curls the opposite way to the shorter lock on the parted side.
  const sweep=[
   [[16,213,41],[14,216,57],[4,216,73],[-9,211,86],[-17,201,94],[-20,189,98],[-19,176,98],[-13,164,96],[-6,152,94],[-2,145,91]],
   [[11,225,22],[-4,234,41],[-19,234,58],[-34,224,72],[-47,211,79],[-52,194,81],[-52,179,80],[-47,166,81],[-40,151,81],[-33,139,81]],
   [[8,231,-4],[-10,241,19],[-31,236,39],[-49,224,55],[-63,209,61],[-68,192,60],[-69,173,56],[-64,158,55],[-59,148,56],[-55,142,54]],
   [[7,230,-24],[-17,239,1],[-41,228,17],[-62,215,29],[-73,198,33],[-79,181,32],[-80,161,29],[-77,147,24],[-72,137,22],[-70,130,21]]
  ];
  const counter=[
   [[17,213,44],[22,217,61],[30,214,69],[37,207,79],[42,197,84],[43,186,86],[41,178,87],[37,167,88],[32,157,88],[27,149,87]],
   [[13,222,19],[24,224,38],[37,219,53],[48,212,66],[56,202,71],[59,190,73],[61,177,70],[58,166,70],[52,157,71],[46,151,71]],
   [[8,225,-3],[24,230,17],[44,222,31],[58,213,46],[69,200,49],[73,187,47],[74,173,45],[72,160,45],[67,150,43],[63,141,43]],
   [[8,227,-22],[29,231,-4],[49,222,9],[66,209,20],[77,196,20],[81,179,17],[81,162,16],[78,148,14],[74,135,12],[72,126,12]]
  ];
  for(const side of [-1,1]){
   const guides=side<0?sweep:counter,count=side<0?14:11;
   for(let i=0;i<count;i++){
    const rnd=random(79369+i*13931+17071*side),u=(i+.11+.34*rnd())/count*3;
    const first=floor(u),frac=u-first,offset=(rnd()-.5)*4.3;
    const drift=(rnd()-.476)*19.1,amp=rnd()*4.07,phase=rnd()*T;
    const points=guides[first].map((start,j)=>{
     const other=guides[first+1][j],p=mix(start,other,frac),t=j/9,arc=sin(t*PI);
     p[0]+=offset*arc+5.1*sin(3.83*t+phase)*t-side*4.81*ease(.69,.96,t)*bell(u-1.1,1.1);
     p[1]+=drift*t*t+amp*arc+1.43*sin(phase+4.9*t);
     if(side<0)p[1]+=3.47*arc*bell(u-.92,.78);
     p[2]+=amp*arc+.92*sin(phase+4.14*t)-1.94*ease(.75,.986,t);
     return p
    });
    lock(points,(side<0?6.4:5.72)+rnd()*2.58,1.76+1.81*rnd(),89137+9587*i+side*973,1)
   }
  }
  // Smaller comma locks soften the part and separate at its base.
  const accents=[
   [[16,202,64],[17,205,77],[14,205,85],[6,201,91],[2,194,95],[1,183,97],[4,174,96],[9,169,95]],
   [[13,214,51],[10,216,68],[1,214,82],[-7,207,91],[-12,198,98],[-13,186,103],[-10,175,105],[-4,165,104],[2,158,99],[7,155,96]],
   [[9,211,57],[6,214,71],[-6,211,85],[-15,203,94],[-19,192,99],[-17,177,102],[-12,164,102],[-4,153,97],[.5,146,93]],
   [[22,204,66],[26,207,79],[32,202,88],[35,194,91],[34,184,92],[30,176,91],[26,168,91],[26,161,91]],
   [[21,203,65],[23,201,78],[27,195,87],[29,186,92],[28,178,92],[25,173,91],[23,171,90]],
   [[-5,227,41],[-21,229,60],[-37,221,75],[-47,208,85],[-49,195,89],[-45,181,92],[-38,165,93],[-27,153,93],[-22,142,91]],
   [[12,221,38],[33,223,59],[49,215,73],[59,202,77],[60,184,76],[56,167,78],[47,153,81],[40,143,81]]
  ];
  const widths=[5.17,6.4,3.99,4.89,4.43,5.75,5.36];
  for(let k=0;k<accents.length;k++)lock(accents[k],widths[k],1.92,99181+4663*k,1);
  // A fine underlayer breaks the blunt edge of the dark cap between
  // neighbouring forelocks and lets the tips part at different heights.
  for(const side of [-1,1]){
   const guides=side<0?sweep:counter,count=side<0?14:11;
   for(let i=0;i<count;i++){
    const rnd=random(56133+1283*i+side*2197),u=(i+.41+rnd()*.3)/count*2.785;
    const j=floor(u),fraction=u-j,phase=rnd()*T,short=4+12.7*rnd();
    const points=guides[j].map((row,k)=>{
     const q=mix(row,guides[j+1][k],fraction),t=k/9,middle=sin(t*PI);
     q[0]-=side*(2.44+2.36*middle+1.89*sin(phase+4.3*t));
     q[1]+=short*t*t-6.15*(1-t)+1.71*sin(3*t+phase);
     q[2]-=3.24+3.73*middle;
     return q
    });
    lock(points,5.97+2.83*rnd(),1.31+rnd(),151122+i*5159+side*353,2)
   }
  }
  // Short tapered baby hairs at the part wrap gradually into the skin.
  for(let i=0;i<(hi?81:21);i++){
   const rnd=random(82217+3317*i),s=rnd()<.43?1:-1;
   const x=14+s*(1.31+23*rnd()),phase=rnd()*T,length=(5.2+12.65*rnd())*(1+.29*bell(x,9.42));
   const y=186.3-.011*(x-13.7)**2-1.81*sin(x*.23)+1.91*rnd();
   const width=.052+.087*rnd(),bend=1.21+2.84*rnd();
   patch(1,hi?10:5,5,(u,t)=>{
    const arc=sin(PI*t),k=width*(.066+.934*arc**.64);
    const lat=x+s*bend*arc+2.6*t*sin(phase)+(2*u-1)*k;
    const h=y-length*t,angle=Math.asin(max(-.96,min(.96,lat/section(head,h)[0])));
    const p=shell(angle,h,-.96+.76*arc+ease(.06,.53,t)*1.79);
    return [p,22+8*sin(4.46*t+phase),u,t]
   })
  }
  // Subtle raised guide hairs span the crown part. Inner tips blend
  // back into the cap, leaving only their narrow highlights visible.
  for(let side of [-1,1])for(let j=0;j<12;j++){
   const rnd=random(12911+side*16921+j*17431),u=(j+.13+.61*rnd())/12;
   const z=lerp(-69,38,u),x=6.11+z*.17,phase=rnd()*T;
   const rows=[];
   for(let i=0;i<=8;i++){
    const t=i/8,k=.94+.06*cos(t*4+phase),xx=x+side*k*49*t,zz=z+11.5*sin(PI*t)+6.34*t;
    const r=hypot(xx/73,(zz+18)/97);
    const a=Math.atan2(xx/73,(zz+18)/97),h=142+81.2*sqrt(max(.0001,1-min(.957,r)**2));
    const p=shell(a,h,-1.25+sin(PI*t)*4.62);p[1]+=1.29*sin(PI*t)**.661;
    if(u<.45)p[1]-=4.14*ease(.44,.06,u)*ease(.42,0,t);
    rows.push(p)
   }
   lock(rows,3.84+rnd()*2.14,1.05+.84*rnd(),93131*side+19489*j,2)
  }
  // Longer diagonal top sections overlap the crop rather than running
  // parallel to the lower clippers. Their tips tuck back into the crown.
  const waves=[
   [[9,224,38],[2,232,57],[-17,229,80],[-31,216,90],[-36,199,97],[-31,181,100],[-18,165,100],[-11,156,98],[-10,147,94]],
   [[12,223,32],[-4,237,51],[-25,231,72],[-44,218,84],[-53,201,85],[-53,181,85],[-49,163,85],[-37,150,87],[-33,142,88]],
   [[12,228,13],[-12,240,34],[-33,236,54],[-52,223,65],[-64,209,71],[-71,189,66],[-72,173,54],[-67,156,49],[-65,142,46]],
   [[18,225,15],[2,238,20],[-27,242,23],[-56,228,30],[-70,213,33],[-80,193,34],[-83,173,27],[-80,153,19],[-77,143,9]],
   [[12,227,23],[29,233,45],[46,222,65],[57,207,75],[60,191,78],[56,177,82],[48,165,85],[35,151,88],[26,145,88]],
   [[16,229,15],[32,233,32],[51,222,52],[66,207,59],[72,190,60],[72,175,54],[70,159,46],[66,147,41],[60,140,44]],
   [[12,228,2],[34,233,15],[55,221,26],[72,205,35],[79,189,29],[81,173,20],[79,158,11],[76,147,4],[74,139,-2]]
  ];
  for(let k=0;k<waves.length;k++){
   const rows=waves[k],w=[3.1,3.94,4.87,5.52,3.91,3.32,4.27][k];
   lock(rows,w,1.82,k*12351+24950,4);
   if(hi)for(let i=0;i<5;i++){
    const rnd=random(14179*i+13143*k+927),side=k<4?-1:1;
    const shift=(rnd()-.47)*10.1,raise=rnd()*3.16,phase=rnd()*T;
    const path=rows.map((p,j)=>{
     const t=j/(rows.length-1),arc=sin(t*PI);
     const nx=p[0]+shift*arc+side*sin(t*5.73+phase)*2.41;
     const y=p[1]+(raise+.51*sin(phase+t*4.2))*arc-1.21;
     const z=p[2]+.66*raise*arc+1.14*sin(t*5+phase);
     return [nx,y,z]
    });
    const bias=.25+.58*rnd(),start=.017+.22*rnd(),end=.88+.12*rnd();
    patch(1,25,5,(u,t)=>{
     const v=lerp(start,end,t),p=curve(path,v),tangent=norm(sub(curve(path,v+.003),curve(path,v-.003)));
     const axis=norm(cross(tangent,[p[0]/76,(p[1]-127)/86,(p[2]+14)/98]));
     const q=add(p,axis,(u-.5)*(.036+sin(PI*t)**.67)*bias);
     return [q,21.4+8.1*sin(t*PI)+3.6*sin(5.2*t+phase),u,t]
    })
   }
  }
 }finally{[g.material,g.bone,g.uvFace]=saved}
}
