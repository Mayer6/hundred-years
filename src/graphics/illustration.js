'use strict';
// Colour keys are hand-authored in display space. Penumbra widths are
// intentionally different on skin, dyed cloth, hair and glazed ornaments.
// The same functions shade the facial rig, walking rig and distant actors.
const illustrativeLibrary=`
uniform float characterArt,moonlit,ornament;
float inkPetal(vec2 p,vec2 d,float width,float height,float aa){
 float along=dot(p,d)/height;
 float radius=width*sqrt(max(0.,1.-square(2.*along-1.)))*(.56+.71*along);
 float pen=max(abs(dot(p,vec2(-d.y,d.x)))-radius,max(-along,along-1.)*height);
 return 1.-smoothstep(-aa,aa,pen);
}
vec3 facePaint(vec3 colour,vec2 q,float aa,float keyLight){
 // Coordinates are in millimetres on the original facial chart.
 // A narrow stem, two unfurling petals and three flecks of gold leaf.
 vec2 p=vec2(abs(q.x),q.y-141.);
 vec3 rouge=mix(vec3(.675,.122,.158),vec3(.614,.176,.292),ornament-1.);
 float petal=inkPetal(p,vec2(.0,1.),1.49,6.56,aa);
 petal=max(petal,inkPetal(p-vec2(.58,1.41),vec2(.758,.652),.974,5.43,aa));
 if(ornament>1.5)petal=max(petal,inkPetal(p-vec2(1.441,.75),vec2(.996,.089),.74,3.06,aa));
 float drop=inkPetal(p+vec2(.0,.11),vec2(.0,-1.),.79,3.82,aa);
 float ink=max(petal,drop);
 float fine=inkPetal(p-vec2(.0,1.65),vec2(.0,1.),.362,3.784,aa);
 float dot1=1.-smoothstep(.67-aa,.67+aa,length(p-vec2(0.,.59)));
 float dot2=1.-smoothstep(.51-aa,.51+aa,length(p-vec2(2.88,6.038)));
 float gold=max(max(dot1,dot2),.78*fine);
 vec3 pigment=mix(colour,rouge*(.874+.194*keyLight),ink*.91);
 return mix(pigment,vec3(1.,.778,.381),.91*gold);
}
vec3 jewelEye(vec3 pigment,vec3 n,float daylight,float warmth){
 // The two disks of each eye share one chart. A small highlight therefore
 // crosses iris and pupil without a seam as the actor changes gaze.
 vec2 p=(surfaceUV-.5)*2.;
 float r=length(p),angle=atan(p.y,p.x+.000001);
 float width=max(.014,.48*fwidth(r));
 float lower=smoothstep(-.21,.82,-p.y);
 float interior=smoothstep(.415-width,.48+width,r)*(1.-smoothstep(.805-width,.968+width,r));
 vec3 rays=texture(detailTint,tileCoord(surfaceUV,vec2(0.,1.))).rgb;
 float petals=.55+.45*cos(angle*15.+.95*sin(angle*6.)+r*4.4);
 float arc=gauss(r-.64,.139)*lower;
 float collar=gauss(r-.51,.046)*(.5+.5*sin(angle*23.+.84));
 vec3 jewel=normalize(max(vec3(.034),pigment*vec3(1.,1.12,1.06)));
 jewel=mix(jewel,jewel*vec3(.78,1.07,1.12),smoothstep(-.03,.09,pigment.g-pigment.r));
 vec3 inner=vec3(.081,.065,.102)+vec3(.081,.049,.063)*lower;
 vec3 tint=pigment*vec3(1.04,1.055,1.146);
 tint*=.81+.27*lower+.37*(rays.r-.37);
 tint+=jewel*((.098+.154*petals)*arc+.091*collar);
 tint+=vec3(.023,.027,.036)*gauss(r-.855,.084)*lower;
 tint*=1.-.09*phenotype.y;
 vec3 c=mix(inner,tint,interior);
 c=mix(c,vec3(.128,.081,.124),smoothstep(.86,.981,r)*.79);
 c*=1.-.26*smoothstep(.12,.66,p.y);
 vec2 key=vec2(dot(sun,rightV),dot(sun,upV));
 vec2 tilt=vec2(dot(n,rightV),dot(n,upV));
 vec2 h=p-vec2(-.321,.255)-key*.079+tilt*.224;
 float crisp=1.-smoothstep(.087-width,.144+width,length(h*vec2(.86,1.12)));
 float shine=gauss2(h,vec2(.213,.168));
 float dot2=gauss2(h-vec2(.211,.093),vec2(.043,.049)+width*.24);
 float dot3=gauss2(h-vec2(.605,-.595),vec2(.079,.068)+width*.19);
 float window=gauss2(h-vec2(.224,.017),vec2(.432,.074));
 float a=1.-smoothstep(.416,.755,p.y);
 c+=moonlit*vec3(.052,.112,.183)*(.37+.63*lower)*interior;
 c*=mix(vec3(.59,.676,.793)+vec3(.42,.17,.052)*warmth,vec3(1.),daylight);
 c+=a*(vec3(.201,.253,.371)*shine+vec3(.146,.191,.238)*window);
 c+=vec3(1.,.969,.886)*(.89*crisp+.84*dot2+.75*dot3)*a*(.71+.29*daylight);
 return min(vec3(1.),c);
}
vec3 shadeIllustrated(vec3 albedo,vec3 n,vec3 e,float d,float farShadow){
 bool face=material==1.,hair=material==2.,iris=material==3.,lips=material==4.;
 bool jewel=material==5.,silk=material==6.,ink=material==7.,mapped=chart>.5;
 bool cloth=material==0.||silk;
 float daylight=weather.x,dusk=weather.y,wet=moisture.x;
 float maturity=phenotype.y,seed=phenotype.x;
 float side=dot(n,rightV),elevation=dot(n,upV);
 float sunDot=dot(n,sun),facing=saturate(dot(n,e)),profile=1.-facing;
 float skyOcclusion=speakerVisibility(max(.0,sunDot));
 float vis=category>1.5?min(.44+.56*farShadow,skyOcclusion):farShadow;
 float direct=vis*(1.-.77*wet-.22*moisture.y);
 // A broad key follows the observer, like bounce from the street. Lamp
 // energy is measured on the actor, so one side remains blue after sunset.
 vec3 key=normalize(.85*e-.62*rightV+.61*upV);
 float soft=dot(n,key);
 float keyLight=smoothstep(-.31,.93,soft);
 float halfTone=.565*soft+.435*sunDot;
 float lamp=0.,lampGlint=0.;
 for(int i=0;i<7;i++){
  if(i>=lightCount)break;
  vec3 v=lamps[i].xyz-P;
  float d2=dot(v,v);if(d2>58.)continue;
  v*=inversesqrt(max(.0001,d2));
  float gain=lamps[i].w*(.97+.023*sin(11.*skyTime+float(i)*2.))*max(.0,1.-d2/58.)/(.85+.33*d2);
  lamp+=gain*(.175+.825*max(0.,dot(n,v)));
  lampGlint+=gain*pow(max(.0,dot(n,normalize(e+v))),28.);
 }
 lamp=lamp/(1.+.35*lamp);
 if(iris&&mapped)return jewelEye(albedo,n,daylight,lamp);
 vec3 moon=vec3(.43,.536,.74)+(.08+.08*keyLight)*vec3(.88,.93,1.);
 vec3 sky=mix(moon,vec3(.998,1.,1.029)-vec3(.014,.045,.094)*dusk,daylight);
 sky*=1.-.095*weather.w-.045*wet;
 float lunarKey=smoothstep(.19,.962,dot(n,normalize(e*.5+rightV*.73+upV*.34)));
 sky+=moonlit*vec3(.201,.297,.359)*(.231+.769*lunarKey);
 vec3 flame=vec3(.74,.383,.139)*lamp;
 vec3 tint=mix(vec3(1.,.933,.857),vec3(1.,.659,.39),dusk);
 vec3 edgeColor=mix(vec3(.407,.601,.953),mix(vec3(1.,.856,.676),vec3(1.,.696,.314),dusk),daylight);
 float rim=smoothstep(.37,.98,dot(n,normalize(-.31*e+.854*rightV+.52*upV)));
 rim*=.49+.51*daylight;
 float detail=1.-smoothstep(2.3,9.,d);
 float halfLight=smoothstep(-.23,.34,halfTone);
 float hardLight=smoothstep(.062,.206,halfTone);
 float sunlight=smoothstep(-.146,.55,sunDot)*direct*daylight;
 float reflection=max(.0,dot(n,normalize(e+key)));
 vec3 c;
 if(ink){
  // Keep eyebrows and the lower and upper lash lines distinct even
  // near a lantern. The tint comes from the geometry, not a black decal.
  return mix(albedo,vec3(.091,.057,.105),.21)*(sky*(.85+.19*keyLight)+.54*flame);
 }else if(iris){
  // Warm corners are built into the sclera. The top rim stays in shade.
  vec3 ivory=mix(albedo,vec3(.821,.772,.736),.18);
  return ivory*(sky*vec3(.952,.957,.966)*(.856+.123*keyLight)+flame*.61);
 }else if(face||lips){
  vec3 shade=vec3(.786,.633,.682)+vec3(.067,.078,.076)*halfLight;
  shade+=vec3(.056,.068,.071)*hardLight+vec3(.11,.176,.164)*keyLight;
  shade+=vec3(.023,.021,.028)*smoothstep(.371,.912,halfTone);
  float softShadow=(1.-vis)*daylight;
  shade-=vec3(.056,.074,.059)*softShadow;
  shade+=vec3(.042,.016,.009)*max(0.,-elevation);
  float hot=.0;
  if(face&&mapped){
   // This is the same chin-anchored millimetre chart on both LODs. Dust,
   // blush, shadow and highlight stay attached through speech and turns.
   vec2 q=surfaceUV*vec2(190.,277.)-vec2(95.,15.);
   float x=abs(q.x);
   float cheek=gauss2(vec2(x-37.,q.y-85.),vec2(21.,14.5));
   float tip=gauss2(q-vec2(.0,73.),vec2(9.,7.));
   float lid=gauss2(vec2(x-32.,q.y-113.),vec2(19.,9.));
   float sidePlane=gauss2(vec2(x-58.,q.y-67.),vec2(19.,44.));
   float brow=gauss2(vec2(x-32.,q.y-121.),vec2(25.,10.));
   float shadow=gauss2(vec2(x-6.,q.y-67.),vec2(8.3,3.));
   float chin=gauss2(vec2(q.x,q.y-30.),vec2(12.,4.6));
   float fringe=gauss2(vec2(x-40.,q.y-156.+.33*(x-40.)),vec2(45.,17.));
   float upperLid=gauss2(vec2(x-31.,q.y-116.-.07*(x-31.)),vec2(17.,6.2));
   float brush=max(.173,.61*max(fwidth(q.x),fwidth(q.y)));
   if(ornament>.5&&x<12.&&q.y>131.&&q.y<155.)
    albedo=mix(albedo,facePaint(albedo,q,brush,keyLight),1.-smoothstep(.52,2.05,brush));
   float cheekColour=(.54+.46*phenotype.w)*(.76+.24*(1.-maturity));
   vec4 skinMap=texture(faceTint,surfaceUV);
   albedo*=1.+.27*(skinMap.rgb-.5);
   // Cooler shade below the fringe, and a fine warm glaze at the outer eye.
   shade-=vec3(.085,.121,.114)*fringe*(.62+.38*softShadow);
   albedo+=vec3(.024,-.067,-.039)*upperLid*(.37+.63*phenotype.w);
   float outer=gauss2(vec2(x-48.3,q.y-114.-.229*(x-45.)),vec2(9.4,4.92));
   albedo+=vec3(.009,-.091,-.047)*outer*(.67*phenotype.w+.19);
   float lustre=gauss2(vec2(x-35.,q.y-102.7-.091*(x-31.)),vec2(13.,1.32));
   hot+=.049*lustre*(.2+.8*phenotype.w);
   albedo+=vec3(.048,-.032,-.014)*(cheek*cheekColour+.64*tip);
   albedo-=vec3(.133,.193,.162)*skinMap.a*(.04+.57*maturity*maturity);
   shade-=vec3(.098,.135,.151)*(lid*.44+brow*.28+chin*.34+sidePlane*.48);
   float cheekBone=gauss2(vec2(x-39.,q.y-91.),vec2(23.,14.));
   vec3 fillTone=vec3(.028,.011,.009)*cheekBone+vec3(.012,.009,.008)*lid;
   shade+=fillTone*(.4+.6*phenotype.w);
   shade-=vec3(.061,.116,.115)*shadow;
   hot+=.089*gauss2(q-vec2(-1.12,77.8),vec2(3.65,2.23));
   hot+=.045*gauss2(q-vec2(-1.42,89.),vec2(2.8,9.));
   hot+=.056*cheek*max(.0,soft);
   hot+=.025*gauss2(q-vec2(-7.,145.),vec2(27.,19.));
  }
  if(lips&&mapped){
   float seam=gauss(surfaceUV.y-.5,.051);
   float pearl=gauss2(surfaceUV-vec2(.423,.284),vec2(.104,.053));
   float fine=gauss2(surfaceUV-vec2(.587,.265),vec2(.043,.039));
   albedo*=1.+.353*(texture(detailTint,tileCoord(surfaceUV,vec2(1.))).rgb-.5);
   albedo=mix(albedo,albedo*vec3(1.085,.86,.948),.38+.38*phenotype.w);
   shade*=1.-seam*.126;
   hot+=.158*pearl+.112*fine;
  }
  vec3 illumination=shade*sky+.096*tint*sunlight+flame;
  c=albedo*illumination;
  c+=vec3(1.,.905,.853)*(hot+.043*pow(reflection,22.))*(.42+.58*daylight+.42*lamp);
  c+=vec3(.084,.049,.036)*lampGlint;
  float kicker=smoothstep(.38,.915,side)*smoothstep(-.68,.234,elevation);
  c+=edgeColor*(rim*(.106+.063*profile)+kicker*.083*daylight);
  c+=vec3(.066,.023,.012)*gauss(halfTone-.089,.214)*daylight;
  c+=vec3(.061,.017,.009)*profile*profile*daylight;
  c*=1.-.082*smoothstep(.77,.982,profile);
 }else if(hair){
  vec2 uv=mapped?surfaceUV*vec2(2.66,1.04):(localPoint.xy+vec2(.45,.24)*localPoint.z)*vec2(6.,4.);
  vec2 tx=tileCoord(fract(uv+vec2(seed,.41*seed)),vec2(1.,0.));
  vec4 strand=textureGrad(detailTint,tx,.56*dFdx(uv),.56*dFdy(uv));
  float fibre=clamp(.37+.76*strand.a,.26,1.);
  float fine=1.-smoothstep(.01,.048,fwidth(uv.x));
  float strandOffset=.142*(strand.r-.5)*fine;
  float filament=sin(uv.x*1266.+sin(uv.y*5.52+seed*53.)*2.6+strand.r*6.);
  float brush=1.-smoothstep(.0004,.0042,fwidth(uv.x));
  float etched=pow(max(.0,filament),6.)*brush;
  float grey=smoothstep(.495,.995,maturity);
  float roots=mapped?smoothstep(.0,.107,surfaceUV.y):1.;
  float darken=1.-smoothstep(.0,.15,surfaceUV.y);
  if(mapped)albedo*=1.-.18*darken*(1.-.67*grey);
  albedo=mix(albedo,vec3(.697,.672,.721),grey*(.52+.33*strand.a));
  albedo*=1.+1.24*(strand.rgb-.5)*detail;
  // Keep two broken ribbons of specular light across the swept locks.
  float wave=elevation+.18*side-.083*facing+strandOffset;
  float lobe=gauss(wave-.31,.141)*(.51+.49*keyLight);
  float slash=gauss(wave-.31,.043)*(.31+.69*fibre);
  float moonBand=gauss(wave+.22,.192)*.25;
  float lacquer=smoothstep(.35,.82,facing)*(.39+.61*fibre);
  float spec=(.72*lobe+.32*slash+moonBand)*lacquer*(mapped?(.16+.84*roots):.31);
  c=albedo*((.655+.232*halfLight+.105*hardLight+.133*keyLight)*sky+flame);
  c+=vec3(.015,.016,.046)*(.81-.36*keyLight);
  c+=mix(vec3(.101,.135,.232),vec3(.214,.195,.237),daylight)*spec;
  c+=tint*(.037+.065*spec)*sunlight*fibre*roots;
  c+=vec3(.067,.066,.101)*etched*roots*(.39+.54*spec+.26*rim)*detail;
  c+=vec3(.087,.074,.091)*gauss(wave-.253,.029)*lacquer*fibre*roots;
  c+=roots*(edgeColor*(.164+.161*fibre)*rim+vec3(.144,.071,.033)*lampGlint*fibre);
  c*=1.-.187*smoothstep(.686,.992,profile);
 }else{
  vec2 q=localPoint.xy+vec2(.271,.226)*localPoint.z;
  float textile=0.;
  if(cloth&&d<11.){
   vec2 uv=q*vec2(8.9,8.4);
   vec2 at=tileCoord(fract(uv),vec2(.0));
   vec4 yarn=textureGrad(detailTint,at,.544*dFdx(uv),.544*dFdy(uv));
   albedo*=1.+(yarn.rgb-.5)*(silk?.82:.98)*detail;
   // A staggered woven flower medallion. Fade subpixel embroidery instead
   // of allowing bright isolated threads to flicker between frames.
   vec2 lattice=(localPoint.xy+vec2(.138,.251)*localPoint.z)*vec2(14.6,13.6);
   float px=max(.001,length(fwidth(lattice)));
   lattice.x+=.5*mod(floor(lattice.y),2.)+.735*seed;
   vec2 cell=fract(lattice)-.5;
   float r=length(cell),theta=atan(cell.y,cell.x+.000001);
   float petal=.155+.045*cos(theta*6.+seed*4.);
   float flower=gauss(r-petal,.014+px*.45)+.61*gauss(r-.081,.014);
   float band=gauss(abs(cell.x)+abs(cell.y)-.43,.016+px*.4);
   float stigma=gauss(r-.035,.022)+.59*gauss(r-.232,.009)*smoothstep(.185,.885,cos(theta*6.+seed*4.));
   float cloud=gauss(r-(.274+.076*cos(theta*4.)),.014);
   float weave=mix(.43*band,.42*cloud,step(.5,fract(seed*9.017)));
   textile=saturate(flower+weave+stigma)*(1.-smoothstep(.022,.108,px))*detail;
   vec3 thread=albedo*vec3(1.178,1.164,1.109)+vec3(.198,.128,.044);
   albedo=mix(albedo,thread,textile*(silk?.418:.111));
  }
  vec3 tone=vec3(.652,.674,.764)+.133*halfLight+.132*hardLight+.118*keyLight;
  tone*=.91+.09*vis;
  float gloss=pow(reflection,jewel?26.:17.);
  c=albedo*(tone*sky+(.159+.026*textile)*tint*sunlight+flame);
  c+=edgeColor*(jewel?.413:silk?.176:.085)*rim;
  c+=vec3(.743,.804,.947)*(.26+.74*daylight)*gloss*(jewel?.436:silk?.104:.034);
  c+=vec3(.038,.051,.104)*pow(profile,2.2);
  if(jewel){
   vec3 gold=mix(vec3(.72,.937,.996),vec3(.995,.854,.48),smoothstep(.01,.32,albedo.r-albedo.b));
   float spark=pow(max(.0,dot(n,normalize(e+sun))),65.)*direct;
   c+=gold*(.232*lampGlint+.41*spark+.247*pow(reflection,86.));
   c+=.111*gold*smoothstep(.51,.85,profile);
  }
  c*=1.-(jewel?.094:.172)*smoothstep(.695,.976,profile);
 }
 if(moonlit>.5){
  // A cold edge from the right shoulder, with a second, low practical
  // on the opposite cheek. This preset belongs to the photo view only.
  float silvery=gauss(dot(n,e)-.238,.197)*smoothstep(-.16,.88,side+.37*elevation);
  float hotSpot=pow(max(0.,dot(n,normalize(e+rightV*.47+upV*.19))),25.);
  c+=vec3(.28,.527,.687)*(silvery*(hair?.89:face?.473:.641)+hotSpot*(jewel?.41:hair?.105:.042));
 }
 // A very soft shoulder retains local hues on sunlit cheeks and pale silk.
 c-=max(vec3(.0),c-.90)*.626;
 return clamp(c,vec3(.015),vec3(.999));
}`;
