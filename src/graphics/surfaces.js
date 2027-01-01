'use strict';
// Real-time sun/moon shadows, local flame lights and a material pass on the generated meshes.
const surfaceFragment=atmosphereGLSL+`
in vec3 N,C,P,L,localPoint;flat in float material;
uniform vec3 eye,rightV,upV;
uniform highp sampler2DShadow atlas;
uniform highp sampler2D costumeMap;
uniform float useCostume;
uniform vec4 lamps[7];
uniform float category,texel;
uniform int lightCount;
out vec4 frag;
${realMaterialGLSL}
${materialLibrary}
${travelerSurfaceGLSL}
float visibility(float lit){
 vec2 edge=abs(L.xy-.5);
 float outside=max(edge.x,edge.y);
 if(outside>.497||lit<=0.||L.z>=1.)return 1.;
 float bias=.00012+min(.00145,.00032*(1.-lit)/max(lit,.17));
 float shade=0.;
 for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++)
  shade+=texture(atlas,vec3(L.xy+vec2(i,j)*texel,L.z-bias))/9.;
 return mix(shade,1.,smoothstep(.4,.497,outside));
}
void main(){
 vec3 e=eye-P; float d=length(e); e/=max(.001,d);
 vec3 n=normalize(N);if(dot(n,e)<0.)n=-n;
 bool person=category>.5;
 vec3 base=C;
 if(category>3.5){
  // Imported geometry has no separate head submesh. Clip the shoulder
  // line only in the player's own camera, keeping a full shadow caster.
  if(category>4.5&&localPoint.y>1.418&&abs(localPoint.x)<.174)discard;
  float nl=clamp(dot(n,normalize(sun)),0.,1.);
  float light=visibility(nl);
  vec3 sky=mix(vec3(.135,.162,.24),vec3(.455,.46,.498),weather.x);
  vec3 key=mix(vec3(.185,.203,.33),vec3(1.02,.941,.852),weather.x);
  vec3 clothColor=C;
  if(useCostume>.5){
   vec4 dye=texture(costumeMap,surfaceUV);
   if(dye.a>.054)clothColor=min(vec3(1.),dye.rgb/dye.a);
  }
  vec3 pigment=pow(max(clothColor,vec3(.009)),vec3(2.16));
  vec3 diffuse=pigment*(sky*(.88+.14*n.y)+key*(nl*.68+.139)*light);
  float rim=pow(max(0.,1.-dot(n,e)),2.7);
  vec3 cloth=pow(diffuse+rim*.015*weather.x,vec3(.463));
  for(int i=0;i<7;i++){
   if(i>=lightCount)break;
   vec3 r=lamps[i].xyz-P;
   float k=clamp(lamps[i].w*max(.0,dot(n,normalize(r)))/(.36+dot(r,r)),.0,1.);
   cloth+=C*vec3(.483,.342,.167)*k;
  }
  float haze=1.-exp(-d*d*(.00007+.0004*moisture.y));
  frag=vec4(mix(cloth,horizon(),haze),1.);return;
 }
 if(category>2.5){
  vec3 key=normalize(sun);
  vec3 edge=normalize(vec3(-key.x,.57,-key.z));
  vec3 fill=mix(vec3(.14,.18,.275),vec3(.436,.462,.486),weather.x);
  vec3 keyColor=mix(vec3(.17,.217,.355),mix(vec3(.991,.931,.856),vec3(1.27,.667,.35),weather.y),weather.x);
  float lit=visibility(max(0.,dot(n,key)));
  float vis=(.23+.77*lit)*(1.-.58*moisture.x);
  vec3 rim=mix(vec3(.356,.458,.65),vec3(.715,.763,.84),weather.x);
  vec3 skin=trShade(C,localPoint,P,n,e,material,surfaceUV,key,keyColor,fill,edge,rim,vis,.97,.58+.42*weather.x,1.);
  for(int i=0;i<7;i++){
   if(i>=lightCount)break;
   vec3 r=lamps[i].xyz-P;
   float k=clamp(lamps[i].w*max(.0,dot(n,normalize(r)))/(.36+dot(r,r)),.0,1.);
   skin+=(C+.12)*vec3(1.,.61,.321)*.62*k;
  }
  frag=vec4(skin,material==1.?0.:1.);return;
 }
 if(person){
  float coarse=visibility(max(0.,dot(n,sun)));
  vec3 personColor=renderActor(C,n,e,d,coarse);
  float fogStrength=1.-exp(-d*d*.000067-max(0.,d-2.)*.044*moisture.y);
  // Only skin from the selected person participates in the lens diffusion
  // pass. The render target alpha is otherwise opaque. Direct drawing to
  // the opaque game canvas does not use this private material channel.
  float mask=category>1.5&&material==1.?0.:1.;
  // Reserve a separate band for colour contours. This is only consumed
  // on the private resolve target. The default framebuffer is opaque.
  if(characterArt>.5)mask=material==1.?.24:material==2.?.39:material==3.||material==7.?.72:.56;
  frag=vec4(mix(personColor,horizon(),fogStrength),mask);
  return;
 }
 bool ground=category<-.5;
 bool water=ground&&abs(P.y+.16)<.001&&C.b>C.r;
 float spec=.024;
 float surfaceRough=-1.;
 // Coordinates are fixed to the surface, never to the viewer.
 vec2 uv=abs(n.y)>.65?P.xz:(abs(n.x)>abs(n.z)?P.zy:P.xy);
 if(d<42.){
  float grain=hash2(floor(uv*116.))-.5;
  float crisp=1.-smoothstep(15.,42.,d);
  base*=1.+.043*grain*crisp;
  if(!water){
   base=sceneMaterial(n,base,uv,d,surfaceRough);
   float patina=field(uv*1.6)*.5+field(uv*7.6)*.3+field(uv*19.)*.2-.5;
   base*=1.+.22*patina*crisp;
   if(surfaceRough<0.&&abs(P.y)<.035){
    vec2 q=P.xz*vec2(.94,1.63);q.x+=mod(floor(q.y),2.)*.5;
    vec2 f=abs(fract(q)-.5);
    if(C.r>C.g){
     float seam=smoothstep(.458,.493,max(f.x,f.y))*(1.-smoothstep(6.,23.,d));
     base*=.939+.109*hash2(floor(q))-.14*seam+.13*patina;
    }else base*=.88+.23*field(uv*.7);
   }else if(surfaceRough<0.&&base.r>base.g*1.18&&base.b<base.r*.8){
    float grainU=uv.x*101.+1.7*sin(uv.y*4.+uv.x*7.)+sin(uv.x*53.);
    base*=1.+crisp*.049*sin(grainU)*(1.-smoothstep(2.,11.,d));
   }
  }
 }
 if(water){
  float q=sin(P.z*13.+P.x*1.3+sin(P.x*4.+skyTime)*1.3+skyTime*1.37);
  float w=sin(P.z*19.-P.x*5.-skyTime*2.)+.7*sin(P.x*7.+skyTime*.66);
  n=normalize(vec3(w*.044,1.,q*.105));
  vec3 refl=reflect(-e,n);
  float f=.21+.68*pow(1.-max(0.,dot(e,n)),3.);
  base=mix(C*.86,air(refl),f);
  spec=.77;
 }
 float lit=max(0.,dot(n,sun)),shade=visibility(lit);
 float wrap=0.;
 float diffuse=max(0.,(dot(n,sun)+wrap)/(1.+wrap));
 vec3 direct=mix(vec3(.165,.238,.374),mix(vec3(.65,.596,.513),vec3(.91,.43,.174),weather.y),weather.x);
 vec3 ambient=mix(vec3(.127,.182,.31),vec3(.514,.573,.66),weather.x);
 ambient+=vec3(.102,.113,.134)*n.y*(.38+.62*weather.x);
 ambient*=1.-.19*weather.w;
 // Soft bounce from soil and warm highlights through the thinner parts of the face.
 ambient+=vec3(.124,.077,.041)*(.57-.43*n.y)*weather.x;

 float shininess=water?125.:19.;
 // A negative sentinel keeps every original material response intact
 // while the optional atlases load, or on a procedural-only surface.
 if(surfaceRough>=0.){
  shininess=mix(68.,19.,saturate(surfaceRough/.78))-max(0.,surfaceRough-.78)*39.;
  spec=clamp(.024+(.78-surfaceRough)*.056,.013,.061);
 }
 float sparkle=pow(max(dot(n,normalize(sun+e)),0.),shininess)*spec;
 direct*=1.-.71*moisture.x-.24*moisture.y;
 ambient*=1.-.095*moisture.x;
 vec3 col=base*ambient+(base*diffuse+sparkle)*direct*shade;
 if(moisture.x>.02&&!person&&category> -1.5){
  float wet=moisture.x*(1.-weather.w*.92);
  float sheen=max(0.,dot(n,normalize(e+sun)));
  if(n.y>.72&&!water&&P.y<.28){
   float pools=smoothstep(.38,.65,field(P.xz*1.16)*.62+field(P.xz*4.53)*.38);
   vec3 mirrored=air(reflect(-e,n));
   float grazing=pow(1.-clamp(dot(e,n),0.,1.),2.);
   col=mix(col*.78,mirrored,(.072+.59*grazing)*pools*wet);
   col+=wet*pools*.071*pow(sheen,26.)*shade;
   if(d<14.){
    vec2 grid=P.xz*4.36,cell=floor(grid);
    float life=fract(hash2(cell)*431.+skyTime*1.94),r=length(fract(grid)-.5);
    col+=wet*pools*(1.-smoothstep(.0,.048,abs(r-life*.48)))*(.105-.105*life);
   }
  }else if(!water)col*=1.-.09*wet;
 }
 if(water)col+=pow(max(dot(reflect(-e,n),sun),0.),235.)*direct;
 if(d<29.){
  vec3 warm=vec3(1.,.55,.227);
  for(int i=0;i<7;i++){
   if(i>=lightCount)break;
   vec3 v=lamps[i].xyz-P;float d2=dot(v,v);
   if(d2>58.)continue;
   v*=inversesqrt(.019+d2);
   float flame=.966+.027*sin(11.*skyTime+float(i)*2.)+.021*sin(6.8*skyTime);
   float energy=lamps[i].w*flame*(.21+.79*max(0.,dot(n,v)))*max(0.,1.-d2/58.)/(.69+.284*d2);
   col+=(base+.058)*warm*energy;

  }
 }
 if(!person){
  bool lamp=(length(C-vec3(203,75,44)/255.)<.004||length(C-vec3(221,97,51)/255.)<.004||length(C-vec3(184,60,39)/255.)<.004);
  if(lamp)col+=vec3(.78,.253,.046)*(.15+.85*(1.-weather.x));
  if(C.r>.99&&C.b<.47&&C.g>.62)col+=vec3(.62,.36,.12);
 }

 float haze=1.-exp(-d*d*(category< -1.5?.000031+.000009*weather.y:.000061+.000021*weather.y));
 vec3 fog=category< -1.5?mix(horizon(),vec3(.55,.70,.73),.28*weather.x*(1.-weather.y)):horizon();
 float mist=1.-exp(-max(0.,d-2.)*.044*moisture.y);
 col=mix(col,fog,1.-(1.-haze)*(1.-mist));
 // A soft shoulder keeps highlights on faces and pale plaster.
 col-=max(vec3(0.),col-.84)*.41;
 frag=vec4(max(vec3(0.),col),1.);
}`;
