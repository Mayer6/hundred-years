'use strict';
// Shared numerical format for face deformation. A polygon-corner ID indexes
// a sample in a 256-column plane. The right half of each row stores the
// normal delta. Six layers share a single half-float texture on the GPU.
// A zero ID is fixed clothing or hair and incurs no texture reads.
const faceTargets=[
 {speak:.90},{blink:1},{gazeX:-.6},{gazeX:.6},{smile:.62},{smile:-.55,brow:-.70}
];
function makeFaceBind(job,era,seed,age,style='natural'){
 const g=new Geometry(123);
 // Keep Geometry's colour, UV and normal rules. Stream the largest array
 // directly into GPU-width floats instead of growing a boxed JS array.
 let data=new Float32Array(9*262144);
 g.data={length:0,push(x,y,z,nx,ny,nz,r,g,b){
  const p=this.length;
  if(p===data.length){
   const grown=new Float32Array(data.length*2);grown.set(data);data=grown
  }
  data[p]=x;data[p+1]=y;data[p+2]=z;data[p+3]=nx;data[p+4]=ny;data[p+5]=nz;
  data[p+6]=r;data[p+7]=g;data[p+8]=b;
  this.length+=9
 }};
 g.morphIds=[];
 buildPortrait(g,job,era,seed,null,{rig:true,age,style});
 const N=g.data.length/9;
 if(g.morphIds.length!==N||g.types.length!==N||g.uvs.length!==N*2)throw Error('Incomplete facial rig');
 let highest=0;
 for(const i of g.morphIds)if(i>highest)highest=i;
 if(highest===0||highest>65535)throw Error('Facial ID range');
 const rows=Math.ceil((highest+1)/256);
 const origin=new Float32Array(rows*256*6);
 for(let i=0;i<N;i++){
  const id=g.morphIds[i];if(!id)continue;
  for(let k=0;k<6;k++)origin[id*6+k]=data[9*i+k]
 }
 return {
  bind:{job,era,seed,age,style,rows,origin,n:N},
  mesh:{vertices:data.slice(0,g.data.length),materials:new Uint8Array(g.types),
   uvs:new Float32Array(g.uvs),ids:new Uint16Array(g.morphIds),rows,toolSpan:g.toolSpan||null,pendants:g.pendants||null}
 }
}
function bakeFaceLayer(bind,index){
 const {job,era,seed,age,style,rows,origin}=bind;
 const pixels=new Float32Array(rows*512*4);
 const done=new Uint8Array(rows*256);
 let n=0;
 // Collect the samples directly from the parametric surface tessellator.
 // This avoids producing six extra full coloured/UV buffer sets.
 const point=(id,p,normal)=>{
  n++;
  if(!id||done[id])return;
  if(id>=done.length||!normal)throw Error('Incompatible facial sample');
  done[id]=1;
  const v=((id>>8)*512+(id&255))*4,o=id*6;
  for(let k=0;k<3;k++){
   pixels[v+k]=Math.fround(p[k])-origin[o+k];
   pixels[v+1024+k]=Math.fround(normal[k])-origin[o+3+k]
  }
 };
 const g={material:0,uvFace:null,faceSample:point,eyesOnly:index>=1&&index<=3,skipped:0};
 if(!faceTargets[index])throw Error('Unknown expression');
 buildPortrait(g,job,era,seed,null,{rig:true,age,style,...faceTargets[index]});
 if(n+g.skipped!==bind.n)throw Error('Facial topology changed');
 return pixels
}
// Speech, blinking, gaze and expression are independent channels. Saccades
// consist mostly of fixation, with short transitions and a return to eye contact.
function faceMotion(t,seed,feeling,speech,examining=false,social=0){
 const sat=x=>Math.max(0,Math.min(1,x));
 const ease=x=>{x=sat(x);return x*x*(3-2*x)};
 const pulse=(x,a,b,c,d)=>ease((x-a)/(b-a))*(1-ease((x-c)/(d-c)));
 const period=3.07+(seed%71)*.021;
 const angle=2*Math.PI*t/period;
 const phase=(t+.15*Math.sin(.65*t))%period;
 const blink=pulse(phase,1.78,1.879,1.937,2.063);
 const pause=(.86+.14*Math.cos(t*7.2))*(1-pulse(t%1.59,1.24,1.35,1.47,1.586));
 const articulation=.68*Math.abs(Math.sin(t*10.77))+.25*Math.abs(Math.sin(t*15.5+.9));
 const talk=examining?0:articulation*pause*ease(t*7)*ease((speech-t)*4);
 const fix=pulse(phase,.63,.775,1.036,1.205)-.59*pulse(phase,2.29,2.43,2.82,3.01);
 const gaze=(.11*Math.sin(angle)+.33*fix)*(1-blink);
 const attitude=feeling>=6?.9:feeling<=-5?-.88:feeling*.049;
 const mood=social<0?Math.min(social,attitude):social>0?Math.max(social,attitude):attitude;
 const affect=mood*(.91+.07*Math.sin(t*2.45))*(1-.17*talk);
 return [talk,blink,gaze,affect]
}
const faceMotionGLSL=`
 layout(location=6) in float sampleId;
 uniform highp sampler2D faceDeltas;
 uniform int shapeRows;
 uniform vec4 expression;
 void blendPose(inout vec3 v,inout vec3 n,ivec2 uv,int layer,float w){
  if(abs(w)<.0001)return;
  uv.y+=shapeRows*layer;
  v+=texelFetch(faceDeltas,uv,0).xyz*w;
  n+=texelFetch(faceDeltas,uv+ivec2(256,0),0).xyz*w;
 }
 void faceBlend(inout vec3 v,inout vec3 n){
  int id=int(sampleId+.5);
  if(shapeRows==0||id==0)return;
  ivec2 uv=ivec2(id&255,id>>8);
  float eyes=1.-expression.y;
  // The lip and iris charts have a different origin from the skin.
  // The whole mouth, including the inner seam, keeps an identical smile
  // through a blink. The whole globe tucks under the same closing lid.
  float above=surfaceType==3.?1.:surfaceType==4.?0.:
   surfaceType==1.&&chartUV.x>=0.?smoothstep(.051,.074,chartUV.y*.277-.015):
    smoothstep(-.058,-.021,v.y-faceCentre.y);
  float mood=abs(expression.w)*mix(1.,eyes,above);
  blendPose(v,n,uv,0,expression.x);
  blendPose(v,n,uv,1,expression.y);
  blendPose(v,n,uv,expression.z<0.?2:3,abs(expression.z)*eyes);
  blendPose(v,n,uv,expression.w>0.?4:5,mood);
  n=normalize(n);
 }`;
