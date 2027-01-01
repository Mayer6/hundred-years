'use strict';
// Exercise the actual single-portrait controls and scalar blink equations
// against the card mesh. No GL context, canvas or browser is required.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'../src');
const read=name=>fs.readFileSync(path.join(root,name+'.js'),'utf8');
const {build,Profile,Sink,expression}=Function(['core/math','graphics/geometry','graphics/packed-geometry',
 'core/traveler-profile','characters/cropped-hair','characters/traveler-head','graphics/traveler-materials']
 .map(read).join('\n')+'\nreturn {build:buildTravelerHead,Profile:TravelerProfile,Sink:PackedGeometry,expression:travelerExpressionGLSL}')();
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
const smoothstep=(a,b,x)=>{const t=clamp((x-a)/(b-a));return t*t*(3-2*t)};
function section(src,start,end){
 const a=src.indexOf(start),b=src.indexOf(end,a+start.length);
 assert(a>=0&&b>a,'missing studio or expression section '+start);
 return src.slice(a+start.length,b)
}
const stage=section(read('graphics/character-stage'),'const aim=','const a=floor(i*w/n)');
const controls=Function('blink','expression','clamp',
 'const n=1,angle=0,gazeX=0,gazeY=0;const aim='+stage+'\nreturn exp;');
const blink=section(expression.slice(expression.indexOf('if(bone>=5.&&bone<=8.)')),'}else if(trCoif.z>.5){','\n  }else{\n   float t=(x-.03152)');
const pose=Function('p','bone','w','clamp','smoothstep',
 'const x=Math.abs(p.x),hemi=Math.sign(p.x),{exp,sin,pow,min,max,abs}=Math,mix=(a,b,t)=>a+(b-a)*t;'+
 blink.replace(/\bfloat\b/g,'const').replaceAll('trExpression.w','w')+'\nreturn p;');
function draw(mesh,w){
 const {data:d,bones:b,types:m}=mesh;
 const W=568,H=136,scale=5;
 const depth=new Float32Array(W*H).fill(-1),id=new Uint8Array(W*H);
 function vertex(k,bone){
  const p={x:d[k],y:d[k+1],z:d[k+2]};
  if(bone>=5&&bone<=8)pose(p,bone,w,clamp,smoothstep);
  return [W/2+p.x*1000*scale,H/2+(1.62208-p.y+.039*(p.z-.08))*1000*scale,p.z]
 }
 for(let i=0,k=0;i<b.length;i+=3,k+=27){
  const bone=b[i];
  if(bone!==0&&(bone<5||bone>8)||bone===0&&m[i]!==1)continue;
  if(Math.max(d[k+1],d[k+10],d[k+19])<1.604||Math.min(d[k+1],d[k+10],d[k+19])>1.644)continue;
  const a=vertex(k,bone),u=vertex(k+9,bone),v=vertex(k+18,bone);
  const xmin=Math.max(0,Math.floor(Math.min(a[0],u[0],v[0]))),xmax=Math.min(W-1,Math.ceil(Math.max(a[0],u[0],v[0])));
  const ymin=Math.max(0,Math.floor(Math.min(a[1],u[1],v[1]))),ymax=Math.min(H-1,Math.ceil(Math.max(a[1],u[1],v[1])));
  const xx=u[0]-a[0],xy=u[1]-a[1],yx=v[0]-a[0],yy=v[1]-a[1],det=xx*yy-xy*yx;
  if(Math.abs(det)<1e-10||xmin>xmax||ymin>ymax)continue;
  for(let y=ymin;y<=ymax;y++)for(let x=xmin;x<=xmax;x++){
   const dx=x+.5-a[0],dy=y+.5-a[1],s=(dx*yy-dy*yx)/det,t=(dy*xx-dx*xy)/det;
   if(s<0||t<0||s+t>1)continue;
   const z=(1-s-t)*a[2]+s*u[2]+t*v[2],j=y*W+x;
   if(z>=depth[j]){depth[j]=z;id[j]=bone}
  }
 }
 const eyes=[0,1].map(()=>({iris:0,white:0,upper:0,lower:0}));
 for(let i=0;i<id.length;i++){
  const eye=eyes[+(i%W>=W/2)];
  if(id[i]===5)eye.white++;
  if(id[i]===6)eye.iris++;
  if(id[i]===7)eye.upper++;
  if(id[i]===8)eye.lower++
 }
 return eyes
}
function validate(lod){
 const high=lod>.74,p={...Profile.reference(617),style:1};
 const mk=card=>{const g=new Sink(high?459000:87000);build(g,lod,card);return g};
 const classic=mk(null),mesh=mk(p);
 const {data:d,bones:b,types:m,uvs:uv}=mesh,original=classic.data;
 assert.equal(mesh.vertices,classic.vertices,'changed triangle budget');
 assert(mesh.vertices/3<=(high?152592:28216),'head budget');
 const old={version:1,name:p.name,...Object.fromEntries(Profile.legacyKeys.map(k=>[k,p[k]]))};
 assert(Profile.valid(old));assert.equal(Profile.headKey(old),Profile.headKey(p));
 if(!high){
  const legacy=mk(old);
  for(const k of ['data','bones','uvs','types'])assert.deepEqual(legacy[k],mesh[k],'card changed when opening v1 in the editor')
 }
 let irisError=0,extent=0,oldExtent=0,lip=0,triangles=0;
 const mat={5:[6],6:[6],7:[1,8],8:[1,8],9:[1,8],10:[7]};
 for(let j=0,k=0;j<b.length;j+=3,k+=27){
  const f=b[j];if(!f)continue;
  triangles++;
  assert(mat[f].includes(m[j]));
  const ux=d[k+9]-d[k],uy=d[k+10]-d[k+1],uz=d[k+11]-d[k+2];
  const vx=d[k+18]-d[k],vy=d[k+19]-d[k+1],vz=d[k+20]-d[k+2];
  const nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx;
  assert(nx*nx+ny*ny+nz*nz>1e-29,'collapsed triangle');
  for(let c=0;c<3;c++){
   const o=k+9*c,x=d[o],y=d[o+1],z=d[o+2],s=2*(j+c);
   const ax=d[o+3],ay=d[o+4],az=d[o+5];
   assert(Number.isFinite(x+y+z)&&Math.abs(Math.hypot(ax,ay,az)-1)<1e-5);
   assert(nx*ax+ny*ay+nz*az>0,'flipped normal');
   if(f===5){
    assert.equal(uv[s],-2);assert.equal(uv[s+1],-2);
    extent=Math.max(extent,Math.abs(x));oldExtent=Math.max(oldExtent,Math.abs(original[o]))
   }
   if(f===6||f===10){
    assert(uv[s]>=0&&uv[s]<=1&&uv[s+1]>=0&&uv[s+1]<=1,'untinted iris or lip crease');
    if(f===10){lip++;continue}
    const cx=x-(uv[s]-.5)*.01508,cy=y-(uv[s+1]-.5)*.01508,side=Math.sign(x);
    irisError=Math.max(irisError,Math.abs(cx-side*.03135-.000103),Math.abs(cy-1.6228-side*.00026))
   }
  }
 }
 assert(irisError<1e-7&&lip>1500);
 assert(triangles<=(high?23856:4564));
 assert(oldExtent>.0487&&oldExtent<.0489&&extent<.0475&&extent>.0473,'classic and card eye widths');
 const frames=[0,.5,1].map(t=>draw(mesh,controls(t,high?'soft':'smile',clamp)[3]));
 for(let i=0;i<2;i++){
  const [open,half,closed]=frames.map(f=>f[i]);
  const area=open.white+open.iris;
  const iris=open.iris/area;
  assert(area>3450&&area<6770&&iris>.505&&iris<.743,'eye opening or exposed sclera');
  assert(half.iris>open.iris*.171&&half.iris<open.iris*.71,'mid-blink should occlude part of the iris');
  assert.equal(closed.iris+closed.white,0,'globe visible at full studio blink');
  assert(closed.upper>.56*area&&closed.lower>.39*area,'lid collapsed')
 }
 console.log('PASS anime cards LOD',lod,'with',triangles,'facial triangles, iris UV anchors and studio blink.')
}
validate(.5);validate(1);

