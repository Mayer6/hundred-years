'use strict';
// Real-time sun/moon shadows, local flame lights and a material pass on the generated meshes.
const surfaceFragment=atmosphereGLSL+`
in vec3 N,C,P,L,localPoint;flat in float material;
uniform vec3 eye;
uniform highp sampler2DShadow atlas;
uniform vec4 lamps[7];
uniform float category,texel;
uniform int lightCount;
out vec4 frag;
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
 bool skin=material==1.||(person&&material==0.&&C.r>.54&&C.r>C.g*1.11&&C.g>C.b*1.09&&C.g>.31&&C.b>.22);
 bool hair=material==2.,eyeBall=material==3.,lip=material==4.,metal=material==5.,silk=material==6.;
 bool ground=category<-.5;
 bool water=ground&&abs(P.y+.16)<.001&&C.b>C.r;
 float spec=person?.042:.024;
 // Coordinates are fixed to the surface, never to the viewer.
 vec2 uv=abs(n.y)>.65?P.xz:(abs(n.x)>abs(n.z)?P.zy:P.xy);
 if(person)uv=localPoint.xy+vec2(.21,.43)*localPoint.z;
 if(d<42.){
  float grain=hash2(floor(uv*(person?680.:92.)))-.5;
  float crisp=1.-smoothstep(15.,42.,d);
  base*=1.+(person?.045:.095)*grain*crisp;
  if(person&&d<3.){
   float micro=1.-smoothstep(1.1,3.,d);
   if(skin||lip){
    float red=field(uv*89.)-.5;
    float pores=field(uv*831.)-.5;
    base+=vec3(.032,-.004,-.008)*red*micro;
    base*=1.+.041*pores*micro;
    spec=lip?.168:.075;
   }else if(hair){
    float fibres=field(vec2(uv.x*492.+sin(uv.y*41.),uv.y*63.));
    base*=.835+.314*fibres;spec=.097;
   }else if(eyeBall||metal)spec=eyeBall?.54:.71;
   else{
    vec2 p=uv*vec2(972.,708.);
    float threads=sin(p.x)*sin(p.y);
    base*=1.+threads*.035*micro;
    spec=silk?.148:.043;
   }
  }
  if(!person&&!water){
   float patina=field(uv*1.6)*.5+field(uv*7.6)*.3+field(uv*19.)*.2-.5;
   base*=1.+.22*patina*crisp;
   if(abs(P.y)<.035){
    vec2 q=P.xz*vec2(.94,1.63);q.x+=mod(floor(q.y),2.)*.5;
    vec2 f=abs(fract(q)-.5);
    if(C.r>C.g){
     float seam=smoothstep(.458,.493,max(f.x,f.y))*(1.-smoothstep(6.,23.,d));
     base*=.939+.109*hash2(floor(q))-.14*seam+.13*patina;
    }else base*=.88+.23*field(uv*.7);
   }else if(base.r>base.g*1.18&&base.b<base.r*.8){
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
 float wrap=skin?.19:0.;
 float diffuse=max(0.,(dot(n,sun)+wrap)/(1.+wrap));
 vec3 direct=mix(vec3(.165,.238,.374),mix(vec3(.65,.596,.513),vec3(.91,.43,.174),weather.y),weather.x);
 vec3 ambient=mix(vec3(.127,.182,.31),vec3(.514,.573,.66),weather.x);
 ambient+=vec3(.102,.113,.134)*n.y*(.38+.62*weather.x);
 ambient*=1.-.19*weather.w;
 // Soft bounce from soil and warm highlights through the thinner parts of the face.
 ambient+=vec3(.124,.077,.041)*(.57-.43*n.y)*weather.x;
 if(skin)ambient+=vec3(.061,.032,.026);
 float shininess=water?125.:skin?32.:hair?34.:lip?55.:eyeBall?137.:metal?57.:silk?25.:person?13.:19.;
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
 if(person&&d<3.){
  float fresnel=pow(1.-clamp(dot(e,n),0.,1.),3.);
  float reflected=max(0.,dot(reflect(-e,n),vec3(-.36,.87,.34)));
  if(skin||lip){
   float scatter=smoothstep(-.68,.12,dot(n,sun))*(1.-lit);
   col+=vec3(.059,.025,.015)*scatter*weather.x;
   col+=vec3(.078,.061,.052)*fresnel*(.31+.69*weather.x);
  }
  if(hair||silk){
   float band=pow(max(0.,dot(n,normalize(e+vec3(-.13,.83,.37)))),silk?13.:31.);
   col+=vec3(.144,.131,.117)*(fresnel+band*.68)*(.3+.7*weather.x);
  }
  if(eyeBall||metal)col+=vec3(.38,.42,.46)*pow(reflected,6.)*(.5+.5*weather.x);
  if(category>1.5){
   float facing=max(0.,dot(n,normalize(e+vec3(-.41,.33,-.08))));
   col+=base*vec3(.158,.142,.125)*(.38+.62*facing);
   if(eyeBall)col+=vec3(.16,.185,.205)*pow(facing,72.);
  }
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
   if(person&&material>0.)col+=spec*pow(max(dot(n,normalize(v+e)),0.),shininess)*warm*energy;
  }
 }
 if(!person){
  bool lamp=(length(C-vec3(203,75,44)/255.)<.004||length(C-vec3(221,97,51)/255.)<.004||length(C-vec3(184,60,39)/255.)<.004);
  if(lamp)col+=vec3(.78,.253,.046)*(.15+.85*(1.-weather.x));
  if(C.r>.99&&C.b<.47&&C.g>.62)col+=vec3(.62,.36,.12);
 }
 if(person&&C.r>.995&&C.g>.62&&C.b<.47)col+=vec3(.78,.45,.14);
 float haze=1.-exp(-d*d*(category< -1.5?.000031+.000009*weather.y:.000061+.000021*weather.y));
 vec3 fog=category< -1.5?mix(horizon(),vec3(.55,.70,.73),.28*weather.x*(1.-weather.y)):horizon();
 float mist=1.-exp(-max(0.,d-2.)*.044*moisture.y);
 col=mix(col,fog,1.-(1.-haze)*(1.-mist));
 // A soft shoulder keeps highlights on faces and pale plaster.
 col-=max(vec3(0.),col-.84)*.41;
 frag=vec4(max(vec3(0.),col),1.);
}`;
