'use strict';
// All material images are baked on this device. There is no photograph, remote
// asset, or lighting baked into the colour. Every pass writes both pigment and
// a tangent-space surface map. UV origin is bottom left, distances in metres.
const materialVertex=`out vec2 tex;
void main(){
 tex=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
 gl_Position=vec4(tex*2.-1.,0.,1.);
}`;
const bakeMaterials=`
in vec2 tex;
layout(location=0)out vec4 pigment;
layout(location=1)out vec4 relief;
uniform int page;
uniform float pixels;
const float pi=3.14159265;
float hash(vec2 v){
 vec3 p=fract(vec3(v.xyx)*vec3(.1031,.1030,.0973));
 p+=dot(p,p.yzx+33.33);
 return fract((p.x+p.y)*p.z);
}
vec2 h22(vec2 p){return vec2(hash(p),hash(p+vec2(29.28,71.13)));}
float noise(vec2 xy){
 vec2 f=fract(xy),i=floor(xy);f=f*f*(3.-2.*f);
 return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y)-.5;
}
float layers(vec2 p){
 return .56*noise(p)+.28*noise(p*2.17+5.)+.116*noise(p*4.73-3.)+.044*noise(p*9.8);
}
float bell(vec2 p,vec2 radius){vec2 r=p/radius;return exp(-dot(r,r));}
float ridge(float x,float w){x=x/max(.00001,w);return exp(-x*x);}
float line(float d,float thickness,float soft){return 1.-smoothstep(thickness,thickness+soft,abs(d));}
void main(){
 vec2 uv=tex;
 float h=0.,rough=.6,cavity=1.,micro=0.,mask=0.;
 vec3 alb=vec3(.5);
 if(page==0){
  // An anatomical UV map spanning 190 x 277 mm. The eye, lip and ear
  // meshes are separate. Pigment is *relative* to each character's skin.
  vec2 q=uv*vec2(190.,277.)-vec2(95.,15.);
  float x=q.x,y=q.y,ax=abs(x);
  float cheek=bell(vec2(ax-39.,y-84.),vec2(22.,19.));
  float orbit=bell(vec2(ax-32.,y-111.),vec2(22.,12.));
  float bridge=bell(vec2(x,y-94.),vec2(10.,27.));
  float tip=bell(vec2(x,y-73.),vec2(14.,12.));
  float chin=bell(vec2(x,y-18.),vec2(21.,12.));
  float brow=bell(vec2(x,y-152.),vec2(51.,21.));
  float freckleMask=clamp(cheek+tip*.39,0.,1.);
  vec2 w=q+vec2(noise(q*.42),noise(q*.67-4.))*.35;
  float tissue=layers(w*.128),mottle=layers(w*.43),capillary=layers(q*.088+80.);
  // A finer branching mesh is strongest around the nostrils and nose.
  float vessels=0.;
  for(int branch=0;branch<3;branch++){
   float j=float(branch);
   vec2 cell=vec2(x,y)*vec2(.136,.055)+vec2(17.*j,-8.4*j);
   float vein=noise(cell+1.25*layers(.46*cell+j))+.17*noise(q*.93+j);
   float lineWeight=ridge(vein,.019)*smoothstep(.038,.31,noise(cell*.45-8.));
   vessels+=lineWeight*(.43*cheek+.67*tip+.18*bridge+.156*orbit)/(1.+j);
  }
  float axes=.43*layers(q*.221+6.)+.57*layers(q*.057-14.);
  vec2 cells=(q+.5*vec2(tissue,mottle))*vec2(.77,.96);
  float fineCrease=pow(1.-abs(2.*fract(cells.x+axes+noise(cells*.74)*.72)-1.),9.);
  fineCrease*=.69*ridge(noise(cells*.62),.24)+.26;
  float melanin=layers(q*.044+16.)+.5*mottle;
  float tZone=clamp(tip+bridge+.47*brow+.22*chin,0.,1.);
  // Stratified pore positions, uneven sizes, shallow rims and an oily
  // center on the nose. Radius intentionally changes across the face.
  vec2 p=w*vec2(1.81,1.68);
  vec2 k=floor(p),r=fract(p)-.5;
  vec2 offset=(h22(k)-.5)*.668;
  float radius=.082+.109*hash(k-15.)+.036*tZone;
  vec2 radial=(r-offset)/vec2(.95,1.15);
  float pores=1.-smoothstep(.021,radius,length(radial));
  float rim=ridge(length(radial)-radius,.061)*.37;
  float grain=hash(floor(uv*2048.))-.5;
  float follicle=pores*(.35+.55*hash(k+64.))*(1.-.61*orbit);
  vec2 sp=w*.281;
  float spot=1.-smoothstep(.034,.186,length(fract(sp)-.5-(h22(floor(sp))-.5)*.52));
  float freckles=spot*smoothstep(.899,.999,hash(floor(sp)-11.))*freckleMask;
  // Fine tension lines curve around the eye, temple and corner of the
  // mouth. Maturity weighted in the lighting pass, not fixed per image.
  float f=0.;
  for(int i=0;i<3;i++){
   float j=float(i);
   float arc=y-145.-j*6.4-.0025*x*x-sin(x*.17+j)*.57;
   f+=ridge(arc+noise(q*.56)*.38,.24+j*.058)*exp(-x*x/1350.);
   float crease=y-109.+(ax-44.)*(.051+j*.25)-j*1.43;
   f+=ridge(crease+.36*noise(q*.6),.235)*smoothstep(43.,49.,ax)*(1.-smoothstep(50.,63.,ax));
  }
  float seam=abs(y-99.-.017*(ax-32.)*(ax-32.));
  f+=ridge(seam,.39)*bell(vec2(ax-32.,y-102.),vec2(14.,6.));
  f+=ridge(ax-(15.5+.58*(69.-y)-.007*(69.-y)*(69.-y)),.64)*bell(vec2(ax-22.,y-55.),vec2(15.,14.));
  // Warm blood supply and independent cool/yellow variation.
  alb+=vec3(.011,-.008,-.006)*cheek+vec3(.011,-.010,-.008)*tip;
  alb+=vec3(.058,-.041,-.045)*vessels;
  alb-=vec3(.009,.011,.011)*fineCrease*(.42+.37*orbit+.22*cheek);
  alb+=vec3(.012,.01,.019)*axes;
  alb+=vec3(.048,.018,.014)*capillary+vec3(.028,.043,.034)*tissue-vec3(.038,.039,.032)*melanin;
  alb+=vec3(.018,.022,.025)*mottle+grain*.024;
  alb-=vec3(.071,.087,.072)*freckles+vec3(.021,.026,.022)*follicle;
  alb-=vec3(.013,.022,.025)*orbit;
  alb+=vec3(.011,.008,.002)*brow;
  h=(rim-follicle)*.083+mottle*.034+noise(q*3.24)*.025+grain*.012-f*.033-.012*fineCrease;
  rough=clamp(.565-.184*tZone+.083*orbit+.17*mottle-.054*grain,.28,.82);
  cavity=1.-.28*follicle-.086*freckles-.063*fineCrease;
  mask=clamp(f*.87,0.,1.);
 }else if(page==1){
  // A 2 x 2 sheet: left lower linen, right lower hair, left upper iris,
  // right upper lip. The two maps use exactly the same grain and warp.
  vec2 t=fract(uv*2.);vec2 p=t-.5;
  float grain=hash(floor(t*1024.))-.5;
  if(uv.y<.5){
   if(uv.x<.5){
    vec2 yarn=t*vec2(62.,58.);
    yarn+=vec2(.041*noise(t*33.),.056*noise(t*26.));
    vec2 arc=sin(yarn*pi);
    float warp=arc.x*arc.x, weft=arc.y*arc.y;
    float twill=sin((yarn.x-yarn.y)*pi*.667);
    float top=smoothstep(-.52,.52,twill);
    float thread=mix(warp,weft,top);
    float fibres=.47*noise(t*vec2(397.,22.))+.31*noise(t*vec2(18.,429.));
    float dye=layers(t*11.);
    float fray=abs(layers(t*2.8));
    alb+=.132*(thread-.5)+.076*fibres+.058*dye+.025*grain+.019*fray;
    h=.15*thread+.023*fibres+.009*grain;rough=.69+.09*thread;cavity=.86+.14*thread;
    mask=top;
   }else{
    float u=t.x+.009*sin(t.y*6.28+t.x*15.8)+.0013*noise(t*17.)+
      .0041*noise(t*vec2(9.,2.12));
    float lock=noise(vec2(u*51.,t.y*2.32));
    float drift=.00057*noise(vec2(111.*u,5.*t.y));
    float strand=noise(vec2((u+drift)*367.,t.y*5.6));
    float split=noise(vec2((u-drift)*116.,t.y*4.11));
    float sheen=sin(261.*u+6.4*lock+2.31*split+noise(t*12.));
    float shortFibres=noise(t*vec2(451.,47.));
    alb+=.185*strand+.033*sheen+.102*lock+.105*split+.023*shortFibres+grain*.019;
    rough=.456+strand*.076+.071*lock+.03*split;
    h=.038*strand+.018*lock+.009*split+.006*sheen;mask=clamp(.48+.26*sheen+.51*split,0.,1.);
   }
  }else if(uv.x<.5){
   float rad=length(p)*2.,theta=atan(p.y,p.x);
   float fibre=layers(vec2(theta*36.+noise(p*7.)*.74,rad*2.1));
   float rays=sin(theta*125.+2.3*sin(theta*8.)+sin(rad*6.));
   float crypts=noise(vec2(32.*theta,rad*14.));
   float ribs=sin(rad*42.+.94*fibre+.18*rays)*smoothstep(.57,.74,rad);
   float ring=ridge(rad-.551+.027*crypts,.042);
   float pupil=1.-smoothstep(.325,.397,rad);
   float limbus=smoothstep(.81,.988,rad);
   float lower=clamp(.58-p.y*1.38,0.,1.);
   float gold=.157*ring+.062*rays+.321*fibre+.127*crypts+.063*ribs;
   alb=mix(vec3(.361,.282,.221)+vec3(.35,.23,.13)*(lower*.48+gold),vec3(.065,.056,.057),pupil);
   alb=mix(alb,vec3(.086,.072,.062),limbus*.85);
   h=.036*fibre+.027*ring;rough=.13;mask=pupil;
  }else{
   float furrow=sin(144.*t.x+6.*noise(t*vec2(23.,4.))+2.*p.y*p.x*19.);
   float split=pow(max(0.,furrow),6.)*smoothstep(.08,.35,abs(p.y));
   float lineM=ridge(p.y,.022);
   alb+=vec3(.048,.029,.033)*noise(t*8.)+.062*grain-.06*split-vec3(.164,.178,.155)*lineM;
   h=-.051*split+.018*grain;rough=.354+.09*split;mask=lineM;
  }
 }else{
  // Four repeatable world surfaces. Height drives normals, weather darkens
  // pigment separately. Small-scale grain breaks up long planar walls.
  vec2 a=fract(uv*2.);float g=hash(floor(a*1024.))-.5;
  vec2 t=a*12.;
  float veins=layers(t),scar=layers(t*6.3+11.),stain=layers(t*.24-3.);
  if(uv.x<.5&&uv.y<.5){
   float u=a.x+.05*veins+.009*scar;
   float band=sin(212.*u+sin(413.*u)*.7+3.85*noise(a*vec2(7.,3.)));
   float knot=bell(a-vec2(.65,.4),vec2(.057,.136));
   float rings=sin(293.*length((a-vec2(.65,.4))*vec2(1.62,.58)))*knot;
   float lines=layers(vec2(u*153.,a.y*5.));
   alb+=vec3(1.,.91,.73)*(.092*band+.095*rings+.2*lines+.079*veins+.062*g);
   h=.083*band+.029*lines+.052*rings+g*.054;rough=.53+.16*scar;
  }else if(uv.x>=.5&&uv.y<.5){
   float pits=smoothstep(.1,.42,scar+g*.38);
   alb+=vec3(.142,.132,.114)*veins+.045*stain+.104*scar+.096*g-pits*.076;
   h=.092*veins+.114*scar-.071*pits+.041*g;rough=.81+scar*.08;cavity=1.-pits*.16;
  }else if(uv.x<.5){
   float chip=layers(t*2.);
   float bedding=abs(noise(vec2(t.x*.51,t.y*3.3)));
   float sand=layers(t*16.)*.15;
   alb+=.088*veins+.15*chip+.063*stain+.081*bedding+.1*g+sand;
   h=.16*chip+.128*scar+.076*bedding+.044*g;
   rough=.78-.14*chip;
  }else{
   float tufts=layers(t*1.63)+.44*layers(t*4.8);
   float fibre=noise(vec2(t.x,t.y*26.+tufts*1.68));
   alb+=vec3(.193,.218,.135)*tufts+.061*veins+.071*g+.102*fibre;
   h=.12*tufts+.077*fibre+.115*scar;rough=.86;
  }
 }
 vec2 grad=vec2(dFdx(h),dFdy(h))*pixels/1024.;
 vec3 n=normalize(vec3(-grad*(page==0?2.56:1.64),1.));
 pigment=vec4(clamp(alb,.001,.999),mask);
 relief=vec4(n.xy*.5+.5,clamp(rough,.06,.97),cavity);
}`;

// Bake once per quality tier, shared by every NPC. The seed-specific
// undertone, moles, age lines and freckles are resolved on the final pass.
function makeTextureBank(gl,compile){
 const baker=compile(materialVertex,bakeMaterials);
 const framebuffer=gl.createFramebuffer();
 const slots=['faceTint','faceNormal','detailTint','detailNormal','worldTint','worldNormal'];
 const handles=[],sizes=[];
 const coarse=matchMedia('(pointer:coarse)').matches;
 let current=-1;
 function destroy(){
  for(const h of handles)gl.deleteTexture(h);
  handles.length=sizes.length=0;current=-1
 }
 function allocate(page,n){
  gl.bindFramebuffer(gl.FRAMEBUFFER,framebuffer);
  for(let j=0;j<2;j++){
   const tex=gl.createTexture(),k=page*2+j;handles[k]=tex;
   gl.activeTexture(gl.TEXTURE0+3+k);gl.bindTexture(gl.TEXTURE_2D,tex);
   gl.texStorage2D(gl.TEXTURE_2D,1+Math.log2(n),gl.RGBA8,n,n);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
   gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0+j,gl.TEXTURE_2D,tex,0)
  }
  gl.drawBuffers([gl.COLOR_ATTACHMENT0,gl.COLOR_ATTACHMENT1]);
  if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('Material framebuffer incomplete');
  gl.useProgram(baker.p);gl.disable(gl.DEPTH_TEST);gl.disable(gl.BLEND);
  gl.viewport(0,0,n,n);gl.uniform1i(baker.page,page);gl.uniform1f(baker.pixels,n);
  gl.bindVertexArray(null);gl.drawArrays(gl.TRIANGLES,0,3);
  gl.bindFramebuffer(gl.FRAMEBUFFER,null);
  for(let j=0;j<2;j++){
   const k=page*2+j;
   gl.activeTexture(gl.TEXTURE0+3+k);gl.bindTexture(gl.TEXTURE_2D,handles[k]);gl.generateMipmap(gl.TEXTURE_2D)
  }
  gl.activeTexture(gl.TEXTURE0);sizes[page]=n
 }
 function prepare(quality){
  const tier=quality>1?2:quality<1?0:1;
  if(current===tier)return;
  destroy();
  const maxSize=gl.getParameter(gl.MAX_TEXTURE_SIZE);
  const res=tier===2?2048:tier===1?1024:512;
  allocate(0,min(res,maxSize));
  allocate(1,min(coarse?min(1024,res):res,maxSize));
  allocate(2,min(1024,res,maxSize));
  current=tier
 }
 function bind(shader){
  for(let j=0;j<slots.length;j++)gl.uniform1i(shader[slots[j]],3+j)
 }
 return {prepare,bind,destroy,sizes}
}
