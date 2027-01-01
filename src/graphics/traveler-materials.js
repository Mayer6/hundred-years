'use strict';
// A shared physically based material pass for the character room and
// first/third-person play. Skin colour variation, cloth and leather are
// sampled in bind space. The offline maps complement the procedural pass.
// A single set of shape parameters for the dressing room, world and shadow
// passes. Store actual character cards only in local saves, never in mesh keys.
function applyTravelerIdentity(gl,program,p){
 const four=(k,a,b,c,d)=>{if(program[k]!=null)gl.uniform4f(program[k],a,b,c,d)};
 const color=(k,field,n)=>{if(program[k]==null)return;
  const raw=Number.parseInt(TravelerProfile.colors[field][n].slice(1),16);
  gl.uniform3f(program[k],(raw>>16)/255,((raw>>8)&255)/255,(raw&255)/255)
 };
 // Attenuate stacked extremes on the same landmarks. The first half
 // of each slider has a nearly linear response. Avoid abrupt clamps,
 // especially at a jaw/face-width or eye-height/eyelid combination.
 const raw=k=>((p?.[k]??(k==='undereye'?44:k==='liner'?46:50))-50)/50;
 const x=k=>{const v=raw(k);return k==='build'?v:v*(1.017-.275*v*v)};
 const side=k=>{const v=raw(k);return v*(.949-.272*v*v)};
 four('trBuild',p?p.height/174:1,p?.frame||0,x('build'),p?(p.age-18)/27:0);
 four('trTraits',x('face'),side('chin'),x('eyes'),side('tilt'));
 four('trDetail',x('space'),x('nose'),x('mouth'),x('brow'));
 four('trCoif',p?.hair||0,p?.style??1,p?1:0,p?.frame||0);
 four('trHeadForm',x('faceLength'),x('temple'),x('cheekHeight'),x('cheekVolume'));
 four('trContour',x('midDepth'),side('jawAngle'),x('chinLength'),x('chinDepth'));
 four('trSilhouette',x('forehead'),x('chinWidth'),x('eyeWidth'),x('eyeHeight'));
 four('trLids',x('eyeDepth'),x('innerCorner'),x('lidFold'),x('lowerLid'));
 four('trBrow',x('irisSize'),x('browArch'),x('browLength'),x('browWeight'));
 four('trNasal',x('noseWidth'),x('noseTip'),x('noseLength'),x('noseWing'));
 four('trVerm',x('philtrum'),x('lipUpper'),x('lipLower'),x('lipDepth'));
 four('trCorners',x('lipCurve'),x('cupid'),0,0);
 four('trTint',x('warmth'),x('blush'),x('lipTint'),x('roughness'));
 four('trMarks',(p?.freckles??18)/100,x('undereye'),(p?.beard??(p?.frame?38:0))/100,x('liner'));
 color('trSkin','skin',p?.skin??1);color('trIris','iris',p?.iris??0);color('trHair','tint',p?.tint??0)
}
const travelerIdentityGLSL=`
uniform vec4 trBuild,trTraits,trDetail,trCoif;
uniform vec4 trHeadForm,trContour,trSilhouette,trLids,trBrow,trNasal,trVerm,trCorners;
float trBell(vec2 t){return exp(-dot(t,t));}
// A smooth depth field and its two spatial derivatives. Positions are
// measured in mm in this function. The derivative steers the normal so
// highlights follow the nose, cheek crest, socket, lower lip and chin.
vec3 trPlane(vec2 p,vec2 center,vec2 radius){
 vec2 q=(p-center)/radius;
 return exp(-dot(q,q))*vec3(1.,-2.*q/radius);
}
void trSculpt(inout vec3 p,inout vec3 n,float mat,float masculine){
 vec3 mm=(p-vec3(0.,1.505,0.))*1000.;
 float x=abs(mm.x),y=mm.y,z=mm.z,side=sign(mm.x);
 vec2 q=vec2(x,y);
 float surface=smoothstep(-23.,42.,z)*(1.-smoothstep(61.,77.,x));
 float front=smoothstep(21.,63.,z)*(1.-smoothstep(55.,73.,x));
 float sideWall=smoothstep(-91.,-21.,z)*(1.-smoothstep(72.,87.,x));
 float low=smoothstep(-25.,1.,y);
 float top=1.-smoothstep(157.,186.,y);
 // Cranial, mandibular and zygomatic landmarks have different falloffs.
 // Keep the cranium fixed at the hairline, ears and headphone cushions.
 vec2 d=vec2(0.);
 vec3 depth=vec3(0.);
 float lower=1.-smoothstep(8.,138.,y);
 float chin=trBell(vec2(x/31.,(y-18.)/28.))*smoothstep(-50.,12.,z);
 float mandible=trBell((q-vec2(46.,45.))/vec2(32.,34.))*sideWall;
 float temple=trBell((q-vec2(62.,125.))/vec2(20.,25.))*sideWall;
 float malarY=94.+6.3*trHeadForm.z;
 vec3 malar=trPlane(q,vec2(41.,malarY),vec2(21.,19.));
 vec3 cheek=trPlane(q,vec2(39.,74.),vec2(23.,21.));
 float cheekSide=trBell((q-vec2(53.,malarY-7.))/vec2(32.,33.))*sideWall;
 float spread=trTraits.x*.094+.047*masculine;
 d.x+=x*spread*cheekSide;
 d.x+=x*(.089*trHeadForm.y*temple+.174*trSilhouette.y*chin);
 float jawSpan=4.2*trTraits.y+4.18*masculine+3.31*trContour.y;
 d.x+=smoothstep(0.,37.,x)*jawSpan*mandible;
 d.x+=x*.073*trHeadForm.w*cheek.x*sideWall;
 d.y-=(8.25*trHeadForm.x+3.64*masculine)*lower*sideWall;
 d.x+=masculine*(x*.085*chin+1.07*mandible);
 d.y-=trContour.z*5.15*chin;
 d.y+=3.03*trHeadForm.z*cheekSide-trContour.y*3.29*mandible;
 d.y-=1.12*trBuild.w*mandible;
 depth+=trPlane(q,vec2(0.,154.),vec2(49.,29.))*(trSilhouette.x*3.5);
 depth+=trPlane(q,vec2(0.,20.),vec2(23.,18.))*(trContour.w*5.4+2.46*masculine);
 depth+=trPlane(q,vec2(0.,87.),vec2(53.,43.))*(trContour.x*4.65);
 depth+=malar*(1.22+1.82*trHeadForm.w)+cheek*(3.18*trHeadForm.w-.36);
 depth+=trPlane(q,vec2(50.,58.),vec2(17.,19.))*(-1.08+1.81*trHeadForm.w);
 // Stretch a common orbital field across skin, lids, tear line, lashes
 // and iris, so narrowing an opening does not detach painted components.
 vec2 e=q-vec2(31.52,117.08+.26*side);
 float eye=trBell(e/vec2(25.4,14.56))*front;
 float eyeBand=trBell(e/vec2(29.,18.5))*front*smoothstep(0.,12.,x);
 float brow=trBell((q-vec2(32.,134.))/vec2(33.,11.8))*front;
 float arch=trBell((q-vec2(39.,134.))/vec2(11.9,8.8))*front;
 float fold=trBell((e-vec2(0.,8.1))/vec2(15.,3.2))*front;
 float lowerLid=trBell((e+vec2(.4,7.76))/vec2(14.7,3.33))*front;
 float inner=trBell((e+vec2(13.,1.1))/vec2(6.1,6.11))*front;
 d.x+=(4.45*trDetail.x+.232*trSilhouette.z*e.x)*eyeBand;
 d.x+=trBrow.z*e.x*.21*brow*smoothstep(0.,11.,x);
 d.x+=.117*trTraits.z*e.x*eye;
 d.y+=trSilhouette.w*(3.5*eyeBand+1.42*brow)+1.64*trLids.y*inner;
 d.y+=brow*(trDetail.w*4.23-1.62*masculine)+arch*(trBrow.y*3.22-.78*masculine);
 d.y+=masculine*brow*(y-133.9)*.20;
 d.y+=(e.y*(.242*trTraits.z-.043*masculine)+trTraits.w*.149*e.x)*eye;
 d.y+=trLids.z*1.12*fold-.79*trLids.w*lowerLid;
 depth+=trPlane(q,vec2(32.,134.),vec2(28.,11.8))*(1.20+2.83*masculine+.92*trBrow.y);
 depth+=trPlane(q,vec2(31.,117.),vec2(21.,14.9))*(-.79-3.04*trLids.x+.51*trTraits.z);
 depth+=trPlane(q,vec2(31.,125.3),vec2(15.3,2.9))*(-.61*trLids.z);
 depth+=trPlane(q,vec2(31.,109.45),vec2(15.,3.5))*(.86*trLids.w);
 // Scale the pigmented disc within the opening using a smooth shared
 // radial field. Vertical movement tapers near the eyelid rim.
 vec2 radial=e+(trCoif.y<.5?vec2(.57-.103*side,-.45):vec2(.17-.103*side,-.72));
 float pupil=(1.-smoothstep(6.24,12.,length(radial)))*front;
 d.x+=trBrow.x*.136*radial.x*pupil;
 d.y+=trBrow.x*.081*radial.y*pupil*(1.-smoothstep(2.6,5.15,abs(radial.y)));
 // Structure is separated into bridge, nasal tip, alar base, philtrum,
 // lip pads and corners. The seam itself stays shared across both lips.
 float bridge=trBell((q-vec2(0.,95.))/vec2(14.3,24.2))*front;
 float wing=trBell((q-vec2(11.,76.))/vec2(9.7,9.))*front;
 float tip=trBell((q-vec2(0.,80.))/vec2(17.8,14.85))*front;
 d.x+=x*trNasal.x*.194*bridge+x*trNasal.w*.19*wing;
 d.y+=(3.75*trNasal.z-1.55*masculine)*tip;
 d.x+=masculine*x*(.077*wing+.096*bridge);
 depth+=trPlane(q,vec2(0.,97.),vec2(11.6,24.))*(trDetail.y*4.51+2.21*masculine);
 depth+=trPlane(q,vec2(0.,81.5),vec2(10.6,9.5))*(trNasal.y*4.2+.76*masculine);
 depth+=trPlane(q,vec2(11.,76.),vec2(6.8,6.9))*(trNasal.w*1.18);
 float lipY=trCoif.y<.5?51.06:48.72;
 float v=y-lipY;
 float mouth=trBell(vec2(x/32.5,v/15.8))*front;
 float edge=trBell(vec2((x-20.9)/10.1,v/9.85))*front;
 float peak=trBell(vec2((x-6.)/4.42,(v-5.56)/4.48))*front;
 float upper=smoothstep(-1.01,1.12,v);
 float center=trBell(vec2(x/23.,v/11.7))*front;
 d.x+=x*(trDetail.z*.252+.083*masculine)*mouth;
 d.y+=v*mix(trVerm.z,trVerm.y,upper)*.355*center;
 d.y-=(3.32*trVerm.x+2.09*masculine)*mouth;
 d.y-=.091*masculine*v*center;
 d.y+=edge*(.54+2.12*trCorners.x)+1.23*trCorners.y*peak;
 depth+=trPlane(q,vec2(0.,lipY+1.),vec2(23.,13.))*(trVerm.w*3.58);
 depth+=trPlane(q,vec2(0.,lipY+3.2),vec2(18.,4.21))*(trVerm.y*.81);
 depth+=trPlane(q,vec2(0.,lipY-3.9),vec2(17.,4.6))*(trVerm.z*.94);
 depth+=trPlane(q,vec2(21.,lipY+1.),vec2(6.4,6.4))*(-.72-.68*trCorners.x);
 // The centerline is invariant. The warp has a smooth falloff into the
 // nape and hair. Avoid brightness steps on the sloping side of the jaw.
 // Saturate coupled edits smoothly. Even at the corners of the
 // editing range the iris, brow and nasal bridge stay on their side.
 vec2 cap=vec2(mix(4.3,8.5,smoothstep(10.,58.,x)),mix(12.,5.8,smoothstep(18.,99.,y)));
 vec2 shift=d*inversesqrt(1.+.6*(d/cap)*(d/cap))*low*top;
 shift.x*=smoothstep(0.,6.4,x);
 shift.x=max(-.46*x,shift.x);
 float scaleX=max(.64,1.+shift.x/max(x,4.));
 p.x+=side*shift.x*.001;
 p.y+=shift.y*.001;
 p.z+=.001*depth.x*surface*low*top;
 n.x/=scaleX;
 n.xy-=n.z*vec2(side*min(1.,x*.29),1.)*depth.yz*surface*low*top;
}
vec3 trShape(vec3 p,float mat,inout vec3 n){
 if(trCoif.z<.5)return p;
 float masculine=trBuild.y,build=trBuild.z,age=trBuild.w;
 float x=abs(p.x),s=sign(p.x),h=p.y;
 float shoulder=exp(-pow(abs(h-1.385)*5.,2.));
 float waist=exp(-pow(abs(h-1.156)*7.,2.));
 float hips=exp(-pow(abs(h-.968)*7.,2.));
 float body=1.-smoothstep(1.435,1.544,h);
 float torso=body*smoothstep(.49,.92,h);
 float sleeve=smoothstep(.148,.199,x)*smoothstep(.74,.88,h);
 float wide=1.+body*(build*(.048+.060*waist+.017*hips)+masculine*(.173*shoulder+.20*waist-.066*hips+.103*sleeve));
 float depth=1.+build*(.049+.093*waist)*body+masculine*(.056*waist-.065*hips+.069*sleeve);
 float frontFit=smoothstep(.031,.12,p.z)*exp(-pow(abs(h-1.332)*12.5,2.));
 depth-=.15*(1.-masculine)*frontFit;
 wide-=.044*torso*(1.-masculine)*shoulder;
 wide-=.06*masculine*shoulder;
 wide+=.044*masculine*hips;
 if(masculine>.5&&h>1.19&&h<1.48){
  // A broad, continuous reduction keeps all layers of the garment
  // together. The derivative of the warp also moves the fabric normals.
  float y=(h-1.324)*15.;
  float flatten=.323*exp(-y*y)*(1.-smoothstep(.11,.166,x))*smoothstep(.012,.107,p.z);
  depth-=flatten;
  n.y-=n.z*30.*y*flatten*p.z/max(.5,depth);
 }
 p.x*=wide;p.z*=depth;n.x/=wide;n.z/=depth;
 bool hair=mat==5.||mat==11.;
 if(hair){
  float tip=1.-smoothstep(1.456,1.66,h);
  float style=trCoif.x;
  if(mat==5.&&trCoif.y<.5&&style!=3.){
   // Tuck the inner cap below the forehead at the part. The ribbons
   // sit outside this radius. Doing this in bind space also corrects
   // the shadow pass and leaves the skin beneath the centre intact.
   vec2 dome=(p.yz-vec2(1.633,-.013))/vec2(.099,.105);
   float base=1.-smoothstep(1.131,1.246,dot(dome,dome));
   float band=smoothstep(1.677,1.69,h)*(1.-smoothstep(1.701,1.713,h));
   float separation=abs(p.x+.00574-.044*(p.y-1.69));
   float lift=band*base*smoothstep(.039,.067,p.z)*(1.-smoothstep(.0055,.015,separation));
   // Offset the root line by a few tenths of a millimetre along the
   // natural part so its terminal edge has no straight horizontal cut.
   p.z-=(.01037-.00126*sin(p.x*478.))*lift;
  }
  if(style==1.){
   float lock=1.-smoothstep(1.609,1.682,h);
   p.y+=max(0.,1.626-h)*.375*lock;
   p.x*=1.-.165*tip;p.z*=1.-.057*tip;
  }
  if(style==2.){
   p.y-=tip*.115;
   p.z-=tip*.027;
   p.x+=s*tip*(.008+.013*cos(38.*h));
  }
  if(style==4.){
   float fringe=trBell(vec2((h-1.679)*24.,(p.z-.058)*24.));
   float anchor=trCoif.y<.5?.63+.37*smoothstep(-.063,-.026,p.x):1.;
   p.x+=.017*fringe*anchor+.007*tip*cos(65.*h);
   p.y+=.006*fringe+.014*s*tip;
  }
 }else if(h>1.48&&h<1.695&&p.z>-.092&&(mat==1.||mat==6.||mat==7.||mat==8.)){
  trSculpt(p,n,mat,masculine);
 }
 n=normalize(n);return p;
}
`;
const travelerCutoutGLSL=`
void trCut(float material,vec2 uv){
 if(material!=11.)return;
 float tip=smoothstep(.48,1.,uv.y);
 float u=uv.x+sin(uv.y*7.+uv.x*3.)*.022;
 // Thin cards can cover only a few pixels across their width. Average
 // the subpixel coverage field before testing opacity in either pass.
 float footprint=fwidth(u);
 float fiber=sin(u*147.+uv.y*6.9)*(1.-smoothstep(.006,.023,footprint))+
   .51*sin(u*296.+uv.y*9.1)*(1.-smoothstep(.003,.0117,footprint));
 float edge=abs(u-.5)*2.;
 float alpha=1.-smoothstep(.34-tip*.13,.98-tip*.13,edge);
 alpha*=1.-smoothstep(.74,1.,uv.y)*.71;
 if(alpha+.183*fiber<.42)discard;
}
`;

const travelerSurfaceGLSL=`
${travelerCutoutGLSL}
uniform vec3 trSkin,trIris,trHair;
uniform vec4 trCoif,trBuild,trTint,trMarks,trBrow;
float trHash(vec3 p){
 vec3 q=fract(p*vec3(.1031,.103,.0973));q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);
}
float trNoise(vec3 p){
 vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(mix(trHash(i),trHash(i+vec3(1,0,0)),f.x),mix(trHash(i+vec3(0,1,0)),trHash(i+vec3(1,1,0)),f.x),f.y),
  mix(mix(trHash(i+vec3(0,0,1)),trHash(i+vec3(1,0,1)),f.x),mix(trHash(i+vec3(0,1,1)),trHash(i+vec3(1)),f.x),f.y),f.z);
}
// A pixel-wide box over a sinusoid is a sinc. Fade the last fraction
// of an octave instead of keeping the negative lobes beyond Nyquist.
float trFibre(float x,float footprint){
 float f=1.-smoothstep(.87,3.36,footprint);
 return sin(x)*f*f;
}
float trFifth(float x){return x*x*x*x*x;}
vec3 trWrap(vec3 n,vec3 key,bool skin){
 float x=dot(n,key);
 if(!skin)return vec3(max(0.,x));
 return max(vec3(0.),(vec3(x)+vec3(.34,.211,.18))/vec3(1.34,1.211,1.18));
}
vec3 trLobe(vec3 n,vec3 v,vec3 key,vec3 f0,float rough){
 float nl=max(.001,dot(n,key)),nv=max(.07,dot(n,v));
 vec3 h=normalize(v+key);
 float nh=max(0.,dot(n,h)),vh=clamp(dot(v,h),0.,1.);
 float q=rough*rough,qq=q*q,base=nh*nh*(qq-1.)+1.;
 float d=qq/max(1e-6,3.141593*base*base);
 float g=nl*sqrt(nv*nv*(1.-qq)+qq)+nv*sqrt(nl*nl*(1.-qq)+qq);
 vec3 f=f0+(1.-f0)*trFifth(1.-vh);
 return min(f*d*nl*.5/max(g,.0005),vec3(2.6));
}
float trStudioBox(vec3 r,vec3 center,vec3 right,vec2 size,float feather){
 vec3 axis=normalize(center),h=normalize(cross(axis,right)),v=cross(h,axis);
 float c=dot(r,axis);
 vec2 b=abs(vec2(dot(v,r),dot(h,r)))/max(.001,c);
 return (1.-smoothstep(size.x,size.x+feather,b.x))*(1.-smoothstep(size.y,size.y+feather,b.y))*smoothstep(.02,.34,c);
}
vec3 trShade(vec3 color,vec3 p,vec3 worldP,vec3 n,vec3 v,float kind,vec2 uv,vec3 key,vec3 keyColor,vec3 fillColor,
             vec3 edge,vec3 edgeColor,float visibility,float ao,float ambient,float contrast){
 trCut(kind,uv);
 bool skin=kind==1.,cloth=kind==2.,leather=kind==3.,metal=kind==4.,hair=(kind==5.||kind==11.),eye=kind==6.;
 bool lips=kind==7.,brow=kind==8.,glow=kind==9.,rubber=kind==10.;
 bool naturalLip=lips&&(trCoif.y<.5||trCoif.z>.5);
 bool complexion=skin||naturalLip;
 float core=naturalLip?smoothstep(.02,.31,min(uv.y,1.-uv.y))*smoothstep(.01,.195,min(uv.x,1.-uv.x)):0.;
 if(dot(n,v)<0.)n=-n;
 vec3 tinted=color;
 if(trCoif.z>.5){
  if(skin||lips)tinted*=mix(vec3(1.),trSkin/vec3(.9294,.7569,.6863),skin?1.:naturalLip?1.-.183*core:.795);
  if(hair)tinted=max(color*vec3(1.09,1.08,.94),.028)+(trHair-vec3(.078,.078,.09))*(.64+color.r*2.3);
  if(brow)tinted+=(trHair-vec3(.078,.078,.09))*.29*smoothstep(1.634,1.646,p.y);
 }
 vec3 c=pow(max(vec3(.014),tinted),vec3(2.2));
 float no=trNoise(p*170.)-.5;
 float faceRegion=smoothstep(1.497,1.571,p.y)*(1.-smoothstep(.068,.087,abs(p.x)))*smoothstep(.009,.056,p.z);
 float warmth=clamp(dot(keyColor,vec3(.24,.62,.14)),.29,1.);
 float facial=faceRegion*(skin||lips||brow||eye?1.:0.);
 visibility=mix(visibility,.38+.62*visibility,facial*.61);
 ao=mix(ao,.981,facial*.32);
 float foot=clamp(p.y/.088,0.,1.);
 vec3 dpdx=dFdx(worldP),dpdy=dFdy(worldP);
 float px=max(length(dpdx),length(dpdy));
 float micro=1.-smoothstep(.00032,.003,px);
 float crisp=1.-smoothstep(.001,.009,px);
 float pore=trNoise(p*1510.)-.5;
 float rough=skin?.53:cloth?.68:leather?.405:metal?.235:hair?.37:eye?.18:lips?.375:rubber?.57:.7;
 float h=.000008;
 vec2 uvDx=dFdx(uv),uvDy=dFdy(uv);
 float hairShade=0.,hairBody=0.,hairRoot=0.,hairTaper=0.,parting=0.,satin=0.;
 float lipSheen=0.;
 vec3 f0=vec3(.035);
 if(complexion){
  float mottled=trNoise(p*46.)-.5;
  c*=1.+(pore*.048+no*.036)*micro+mottled*vec3(.025,.073,.094)*crisp;
  h=(pore*.000025+no*.000031)*micro*(1.-.63*faceRegion);
  rough=clamp(.518+pore*.09*micro+no*.08*crisp,.38,.65);f0=vec3(.027);
  // Soft diffuse subsurface tint. It eases the bridge of the nose and
  // lids without smearing hair, lashes, nostrils or the edge of the jaw.
  vec2 cheek=(vec2(abs(p.x),p.y)-vec2(.042,1.595))/vec2(.025,.014);
  float blush=exp(-dot(cheek,cheek));
  float flanks=smoothstep(.022,.047,abs(p.x))*(1.-smoothstep(.043,.065,abs(p.x)));
  float hollow=exp(-pow(abs(p.y-1.572-.29*(abs(p.x)-.027))*59.,2.))*flanks;
  c*=1.-faceRegion*hollow*vec3(.041,.057,.054);
  vec3 rosy=c*vec3(1.034,.946,.965)+vec3(.008,.002,.004);
  float cheeks=blush*faceRegion;
  c=mix(c,rosy,clamp(.46+.51*trTint.y,0.,1.)*cheeks);
  c*=vec3(1.)+cheeks*vec3(.092,-.193,-.122)*trTint.y;
  vec2 tear=(vec2(abs(p.x),p.y)-vec2(.032,1.612))/vec2(.017,.0059);
  c*=1.-vec3(.127,.179,.154)*trMarks.y*exp(-dot(tear,tear))*faceRegion;
  c*=vec3(1.006,.989,.992);
  c*=1.-faceRegion*trBuild.y*vec3(.067,.045,.043);
  vec2 noseSpot=vec2(p.x*125.,(p.y-1.593)*51.);
  float tzone=exp(-dot(noseSpot,noseSpot))+.54*exp(-pow(abs(p.y-1.659)*76.,2.));
  rough+=faceRegion*(.034-.108*tzone);
  if(faceRegion>.019){
   float freckleNoise=trNoise(p*654.+vec3(18.12,217.,11.));
   float freckles=trMarks.x*smoothstep(.863-.091*trMarks.x,1.-.074*trMarks.x,freckleNoise);
   float pores=smoothstep(.54,.88,trNoise(p*1362.));
   float sunspots=exp(-pow(abs(p.y-1.599)*79.,2.))*(.31+.69*smoothstep(.008,.032,abs(p.x)));
   c*=1.-faceRegion*micro*(freckles*sunspots*vec3(.271,.404,.423)+pores*.026);
   vec2 crow=vec2(abs(p.x)-.05,p.y-1.619);
   float crease=exp(-pow(abs(crow.y-.27*crow.x)*1551.,2.))*exp(-pow(abs(crow.x-.006)*143.,2.));
   c*=1.-trBuild.w*faceRegion*.086*crease;
   vec2 bridge=vec2(abs(p.x)*79.,(p.y-1.586)*94.);
   c+=vec3(.012,.009,.006)*exp(-dot(bridge,bridge))*micro*faceRegion;
   float shadow=exp(-pow(abs(p.y-1.627-.031*(abs(p.x)-.033))*92.,2.));
   float browArc=exp(-pow(abs(abs(p.x)-.033)*42.,2.))*faceRegion;
   c*=1.-vec3(.068,.093,.088)*browArc*shadow;
   float stubble=smoothstep(.49,.73,trNoise(p*1348.))*micro;
   float beard=(1.-smoothstep(1.528,1.573,p.y))+.75*exp(-pow(abs(p.y-1.567)*195.,2.))*(1.-smoothstep(.012,.028,abs(p.x)));
   float stubbleArea=beard*(.52+.48*smoothstep(.008,.026,abs(p.x)));
   float shade=trMarks.z*faceRegion*min(1.,stubbleArea)*(.311+stubble*.497);
   c*=1.-shade*vec3(1.,.876,.693);
  }
  float neck=(1.-smoothstep(.03,.069,abs(p.x)))*smoothstep(1.41,1.48,p.y)*(1.-smoothstep(1.49,1.54,p.y));
  float leg=(1.-smoothstep(.004,.04,abs(p.x)))*smoothstep(.68,.88,p.y)*(1.-smoothstep(.9,1.0,p.y));
  ao*=1.-.165*neck-.21*leg;
  if(realReady>.5&&skin&&trCoif.y<.5&&uv.x>=0.&&faceRegion>.001){
   // Tiles 7 and 8 contain colour only. The aperture mask preserves the
   // modeled eyelids, nostrils and lips. Keep the procedural skin normals.
   vec2 faceUV=vec2(.5+(uv.x-.5)*(192./190.),uv.y);
   vec4 albedo=realColor(faceUV,trBuild.y>.5?8.:7.,false);
   vec3 mean=mix(vec3(147.68,146.90,142.91),vec3(137.07,135.38,131.91),trBuild.y)/255.;
   vec3 delta=clamp(albedo.rgb-mean,vec3(-.169),vec3(.169));
   float luma=dot(delta,vec3(.2126,.7152,.0722));
   vec3 variation=mix(vec3(luma),delta,.684);
   float density=albedo.a*faceRegion*(.41+.59*micro);
   c*=1.+variation*density*.98;
  }
  if(naturalLip){
   // The outer vermilion belongs to the face. Keep its response to
   // melanin, subsurface light, pores and shadow continuous across the UV
   // seam. Only the moist inner band has its own specular response.
   float lower=1.-smoothstep(.338,.522,uv.y);
   float pad=exp(-pow(abs(uv.y-.256)*8.6,2.))*exp(-pow(abs(uv.x-.481)*3.68,2.));
   float fold=exp(-pow(abs(uv.y-.50)*23.,2.));
   float ridge=trFibre(p.x*4627.+sin(p.y*411.+p.x*316.),px*4627.);
   float damp=core*(.5+.5*lower)*(1.-fold);
   vec3 lip=c*vec3(1.033,.968,.965)*(1.+.022*ridge*micro);
   if(trBuild.y>.5)lip=mix(lip,pow(trSkin,vec3(2.2))*.612,.404);
   c=mix(c,lip,core);rough=mix(rough,.465-.086*pad,damp);
   f0=mix(f0,vec3(.022+.009*pad),core);
   h=mix(h,.000004*micro*ridge,core);
   lipSheen=pad*(.64+.19*ridge)*(.77+.23*micro);
   float moisten=lower*(1.-fold)*smoothstep(.0,.19,uv.y);
   n=normalize(n*vec3(1.,1.-.49*moisten,1.));
   float lowerRim=lower*(1.-smoothstep(.0,.136,uv.y));
   float outerCorner=1.-smoothstep(.02,.158,min(uv.x,1.-uv.x));
   float flatten=max(outerCorner,.73*lowerRim);
   vec3 edgeTint=pow(trSkin,vec3(2.2))*vec3(.927,.871,.858);
   float under=lower*(1.-smoothstep(.0,.206,uv.y));
   c=mix(c,edgeTint,.15*under+.042*outerCorner);
   n=normalize(n*vec3(1.-.169*outerCorner,1.-.238*lowerRim-.217*outerCorner,1.));
   visibility=mix(visibility,1.,flatten*.61);
  }
  rough=clamp(rough+trTint.w*(.116+.043*faceRegion),.264,.83);
  c*=1.+vec3(.114,.012,-.146)*trTint.x;
 }else if(cloth||leather){
  vec2 t=p.xy+vec2(.48,.67)*p.z;
  float rib=sin(t.x*3491.)*sin(t.y*4784.);
  float stitch=sin(t.y*1235.+cos(t.x*274.));
  h=leather?(pore*.000095+no*.00017)*micro:(rib*.000061*micro+no*.000055*crisp);
  float weave=1.+(leather?.16:.098)*no*crisp+micro*(cloth?rib*.072:pore*.113)+.029*stitch*crisp;
  // Dampen the procedural ribs when the scan supplies its own weave.
  float blend=realReady*crisp;
  c*=mix(weave,1.,blend*(leather?.32:.65));
  if(leather){rough=clamp(.331+no*.085+pore*.13*micro,.24,.55);f0=vec3(.044);}
  else{rough=.66;f0=vec3(.019);}
  if(realReady>.5){
   // Anchor the weave and grain to the garment before animation. The
   // scans are dye-neutral. Remove the measured tangent bias and retain
   // relative occlusion so a whole leather panel does not darken.
   vec2 chart=t*(leather?vec2(4.13,4.41):vec2(4.16,4.79));
   float tile=leather?5.:4.;
   vec3 dye=realColor(chart,tile,true).rgb;
   vec4 detail=realRelief(chart,tile,true);
   float show=crisp*(leather?.86:.91);
   vec2 slope=detail.xy+(leather?vec2(.0614,.0597):vec2(.002,.0017));
   n=realMaterialNormal(n,worldP,chart,slope,show*(leather?.831:1.28));
   rough=clamp(rough+(detail.b-(leather?.6413:.7163))*show*.69,.215,.845);
   ao*=clamp(1.+(detail.a-(leather?.3675:.7726))*show*.286,.892,1.047);
   c*=clamp(1.+(dye-.502)*(leather?1.384:2.63)*show,.744,1.24);
   h*=1.-show*(leather?.67:.857);
  }
 }else if(hair){
  // The under-cap has a single 360 degree chart. Smaller locks, cards
  // and individual hairs have their own transverse coordinates. Recover
  // the width of each chart in metres, then choose a band-limited grain.
  vec3 transverse=uvDx.x*dpdy-uvDy.x*dpdx;
  float area=length(cross(dpdx,dpdy));
  float breadth=area/max(1.e-12,length(transverse));
  float baseChart=smoothstep(.049,.136,breadth);
  float scale=mix(1.,5.39,baseChart);
  float u=uv.x*scale;
  // A single wraparound scalp chart is visible at the part. Its edge
  // should resolve into short, uneven roots under the overlying fringe.
  if(trCoif.y<.5&&trCoif.x!=3.&&kind==5.){
   float part=smoothstep(.034,.063,p.z)*(1.-smoothstep(.010,.023,abs(p.x+.0057)))*
     smoothstep(1.669,1.689,p.y)*(1.-smoothstep(1.713,1.729,p.y));
   parting=part*baseChart;
  }
  float footprint=scale*(abs(uvDx.x)+abs(uvDy.x))+.017*(abs(uvDx.y)+abs(uvDy.y));
  float sweep=uv.y*4.3+.647*sin(uv.y*5.77+4.1*u);
  float wisp=sin(u*12.7+sweep)+.453*cos(u*9.38-uv.y*2.2);
  float drift=sin(u*4.23+uv.y*3.2)+.36*sin(uv.y*7.7);
  float lane=trFibre(u*21.9+drift*.954,footprint*22.);
  float fibre=trFibre(u*51.3+.618*wisp,footprint*51.);
  float thread=trFibre(u*122.8+wisp*1.41+1.23,footprint*123.);
  float fine=trFibre(u*272.+drift*3.46+wisp*.94,footprint*272.);
  float line=trFibre(u*557.+wisp*4.14,footprint*557.);
  float path=p.x-.118*(p.y-1.677)+.00084*sin(p.y*94.63+p.x*204.);
  float root=trFibre(path*3181.+.51*sin(path*782.),px*3181.)+
   .641*trFibre(path*8191.+.662*sin(path*3262.),px*8191.)+
   .251*trFibre(path*14129.+.63*cos(p.y*122.),px*14129.);
  float wisps=.412*lane+.241*fibre+.307*thread+.236*fine+.121*line;
  float pulse=trFibre(u*12.57+.608*sin(u*6.97+uv.y*5.49)+.906*sin(uv.y*4.17),footprint*12.6);
  float pigment=mix(wisps+.131*pulse,.61*root+.272*wisps,parting);
  float rootLight=parting*smoothstep(.47,.879,uv.y);
  hairShade=pigment;hairBody=baseChart;
  hairRoot=smoothstep(1.656,1.72,p.y);
  hairTaper=1.-smoothstep(1.455,1.627,p.y);
  float stroke=.336*pigment+.061*no+.031*pore*micro;
  float warm=.396+.317*sin(uv.y*6.08+u*7.81)+.141*hairTaper;
  satin=.189*lane+.149*fibre+.067*thread+.099*pulse;
  vec3 bodyLight=mix(vec3(.0059,.0074,.0115),vec3(.0089,.0071,.0076),warm);
  c*=max(.47,1.+stroke);
  c+=bodyLight*(.74+.125*hairRoot+.659*hairTaper+.204*pigment+.29*parting);
  c+=rootLight*vec3(.0093,.0081,.0082)*(.68+.331*root);
  rough=.434-.023*lane+.019*thread;
  // The fine fibre pattern modulates albedo and the longitudinal lobe,
  // never a normal from a height field smaller than the current pixel.
  h=.0000019*lane*crisp;
  f0=vec3(.024);
 }else if(metal){
  f0=mix(vec3(.28),c,.76);
  c*=.30;rough=clamp(.255+no*.083*crisp,.15,.4);
  h=.000023*pore*micro;
 }else if(eye){
  f0=vec3(.024);
  if(trCoif.y<.5){
   // Fine concentric fibres, a dark iris root and an overhanging lid.
   // The iris is painted in linear light. Preserve the selected hue.
   if(uv.x>=0.){
    vec2 q=2.*uv-1.;
    float r=length(q),a=atan(q.y,q.x);
    float fan=sin(a*49.+cos(a*7.)*1.7+6.*r);
    float spokes=.109*fan+.099*cos(86.*a+fan+9.*r)+.089*sin(137.*a+17.*r+fan);
    float collarette=exp(-pow(abs(r-.557-.024*fan)*17.,2.));
    float border=smoothstep(.74,.946,r);
    float lower=1.-smoothstep(-.76,.334,q.y);
    vec3 dye=pow(trIris,vec3(2.2));
    float light=.256+.664*lower+.196*collarette;
    vec3 stromal=dye*light*(1.+spokes*micro);
    stromal+=vec3(.0094,.0041,.0027)*lower*(.32+.665*collarette);
    stromal=mix(stromal,vec3(.009,.0078,.0094)+.04*dye,border*.9);
    float pupil=smoothstep(.345,.441,r+.009*fan);
    vec3 natural=mix(vec3(.0023,.0018,.0031),stromal,pupil);
    natural*=1.-.36*smoothstep(.125,.681,q.y);
    c=mix(c,natural,.897);
    rough=.223;
   }else{
    float height=p.y-1.62208-.086*(abs(p.x)-.03152);
    float x=abs(abs(p.x)-.03152);
    float corners=smoothstep(.0072,.0146,x);
    float canopy=smoothstep(-.0024,.0045,height);
    float warmth=smoothstep(.008,.014,x);
    c*=vec3(.823,.806,.809)*(.967-.277*canopy-.205*corners);
    c+=vec3(.018,.007,.006)*(1.+.48*warmth);
    rough=.376;
   }
  }else{
   if(uv.x>=0.){
    vec2 q=2.*uv-1.;
    float r=length(q),a=atan(q.y,q.x);
    float spokes=sin(a*89.+cos(a*37.)*.7+r*18.);
    c*=1.+.19*spokes*micro;
    c*=1.-.12*smoothstep(.76,1.,r);
    if(trCoif.z>.5){
     float band=smoothstep(.387,.49,r)*(1.-smoothstep(.83,.98,r));
     float lower=.5-.5*q.y;
     float rays=.93+.104*sin(a*57.-r*9.)+.089*cos(a*91.+5.*r);
     vec3 iris=pow(trIris,vec3(2.2))*(.38+1.3*lower)*rays;
     c=mix(c,iris,band*.774);
     c*=1.-.21*smoothstep(.78,.96,r);
     c*=1.-.22*smoothstep(.18,.73,q.y);
     c+=vec3(.007,.004,.002)*exp(-pow(abs(r-.55)*16.,2.))*max(-q.y,0.);
    }
   }
   if(uv.x<0.){
    // Sclera in shadow keeps the warm diffuse tint of the lower lid.
    float l=dot(c,vec3(.3,.59,.11));
    c=mix(c,vec3(.682,.631,.61),.23*(1.-smoothstep(.58,.89,l)));
    // Occlusion by the upper lid varies with distance to the inner and
    // outer corners. Keeping the sclera below paper white stops a stare.
    float height=(p.y-1.62208)-.117*(abs(p.x)-.03152);
    float inner=smoothstep(.005,.017,abs(abs(p.x)-.03152));
    c*=.91-.264*smoothstep(-.0015,.0054,height)-.159*inner;
    rough=.35;
   }else{
    vec2 iris=2.*uv-1.;float dist=length(iris);
    float ring=smoothstep(.365,.618,dist)*(1.-smoothstep(.69,.978,dist));
    c+=vec3(.044,.022,.014)*ring*(1.-smoothstep(-.57,.49,iris.y));
   }
  }
 }else if(lips){
  float weight=smoothstep(0.,.27,min(uv.y,1.-uv.y))*smoothstep(0.,.175,min(uv.x,1.-uv.x));
  c=mix(c,vec3(.485,.154,.153),.069*weight);
  c*=vec3(1.017,.982,.994)*(1.+pore*.016);
  f0=vec3(.023+.008*weight);rough=.546-.14*weight;
  h=.000010*micro*weight*cos(p.x*6757.+sin(p.y*92.));
  if(trBuild.y>.5)c=mix(c,pow(trSkin,vec3(2.2))*.62,weight*.24);
 }
 else if(brow){
  f0=vec3(.006);rough=.76;
  if(trCoif.z>.5){
   // The base under the brow hairs is a thin skin-coloured veil. It must
   // follow the selected complexion all the way down to the lash roots.
   float underpainting=smoothstep(.096,.572,color.r-.26*color.b);
   float hairZone=smoothstep(1.631,1.634,p.y);
   float melanin=1.-smoothstep(.401,.938,trSkin.r);
   vec3 ratio=trSkin/vec3(.9294,.7569,.6863);
   vec3 painted=color*mix(vec3(1.),ratio,underpainting);
   float strand=1.-smoothstep(.187,.608,color.r);
   painted+=hairZone*(trHair-vec3(.078,.078,.09))*(.101+.372*strand);
   painted*=1.-.137*trBuild.y*hairZone;
   c=pow(max(vec3(.017),painted),vec3(2.2));
   c+=hairZone*vec3(.0081,.0048,.0041)*(.76-.33*melanin)*strand;
  }else c+=smoothstep(1.632,1.644,p.y)*vec3(.021,.010,.008);
 }
 else if(glow){return min(vec3(1.),color*1.22+vec3(.0,.052,.066));}
 else if(rubber){f0=vec3(.026);h=.00007*pore*micro;}
 if(lips){
  float band=smoothstep(.0,.27,min(uv.y,1.-uv.y))*smoothstep(.0,.20,min(uv.x,1.-uv.x));
  float l=dot(c,vec3(.2126,.7152,.0722));
  vec3 glossTint=c*vec3(1.057,.49,.611)+vec3(.011,.001,.004);
  vec3 bare=mix(c,vec3(l)*vec3(1.40,.78,.714),.793);
  c=mix(c,trTint.z<0.?bare:glossTint,abs(trTint.z)*band);
 }
 if(brow||skin){
  float browH=smoothstep(1.632,1.636,p.y)*(1.-smoothstep(1.644,1.648,p.y));
  float browX=smoothstep(.008,.012,abs(p.x))*(1.-smoothstep(.052,.059,abs(p.x)));
  float ink=1.-smoothstep(.21,.777,color.r);
  float weight=(trBrow.w+.21*trBuild.y)*browH*browX*ink*faceRegion;
  if(brow)weight+=(trMarks.w-.33*trBuild.y)*(1.-browH)*ink*faceRegion;
  c=mix(c,c*.36,clamp(weight,0.,1.));
  c=mix(c,pow(trSkin,vec3(2.2))*.48,clamp(-weight*.31,0.,.42));
 }
 vec3 ar=cross(dpdy,n),br=cross(n,dpdx);
 float det=dot(dpdx,ar);
 vec3 slope=sign(det)*(dFdx(h)*ar+dFdy(h)*br);
 n=normalize(n-slope/max(abs(det),1e-11));
 float nv=clamp(dot(n,v),.001,1.);
 vec3 reflected=reflect(-v,n);
 float rim=trFifth(1.-nv);
 float soft=rough*rough*.49;
 vec3 fst=f0+(1.-f0)*rim*.33;
 float studio=trStudioBox(reflected,key,vec3(1,0,0),vec2(.25,.44),soft+.06);
 float strip=trStudioBox(reflected,edge,vec3(1,0,0),vec2(.125,.56),soft+.037);
 float top=trStudioBox(reflected,vec3(.05,.99,-.12),vec3(1,0,0),vec2(.75,.14),soft+.091);
 float fill=.53+.47*max(n.y,0.);
 vec3 diff=fillColor*(.76+.31*fill+.12*n.y)+keyColor*trWrap(n,key,complexion)*visibility+
   edgeColor*max(0.,dot(n,edge))*.24;
 diff+=vec3(.066,.046,.035)*max(-n.y,0.)*ambient;
 if(complexion)diff+=vec3(.064,.029,.021)*(1.-visibility)*ambient;
 vec3 beautyFill=vec3(.90,.848,.84)*(.80+.20*max(.0,dot(n,v)));
 if(skin||lips){
  float soften=facial*(naturalLip?.057+core*.101:lips?.188:.057);
  diff=mix(diff,beautyFill*warmth,soften);
 }
 if(eye)diff=mix(diff,vec3(.841,.844,.878)*max(.74,warmth),.66);
 vec3 bounce=c*diff*ao*(.84+.16*foot);
 vec3 gloss=trLobe(n,v,key,f0,rough)*keyColor*visibility*(complexion?.25:hair?.16:eye?.27:.36);
 gloss+=trLobe(n,v,edge,f0,rough)*edgeColor*(complexion?.25:hair?.17:.36);
 if(!brow){
  float power=hair?.42:eye?.68:leather?.94:metal?1.14:complexion?.113:cloth?.106:.41;
  gloss+=fst*power*((studio*.75*visibility)*keyColor+(strip+top*.65)*edgeColor);
  gloss+=fst*fillColor*(metal?.75:leather?.22:.085);
 }
 if(naturalLip){
  gloss+=vec3(.048,.028,.025)*lipSheen*ambient*max(.29,dot(n,key));
 }
 if(hair){
  vec3 tangent=vec3(0,-1,0)+n*n.y;
  vec3 strand=uvDx.x*dpdy-uvDy.x*dpdx;
  strand-=n*dot(n,strand);
  if(uv.x>=0.&&dot(strand,strand)>1.e-21){
   strand=normalize(strand);
   if(dot(tangent,strand)<0.)strand=-strand;
   float crest=smoothstep(1.652,1.726,p.y);
   tangent=mix(tangent,strand,max(.117,.559-.127*hairBody-.413*hairTaper-.363*crest));
  }
  tangent/=max(.0001,length(tangent));
  vec3 L=normalize(key+v),R=normalize(edge+v);
  float corrugation=.013*hairShade+.016*no+.012*satin;
  float inner=dot(normalize(tangent+n*(.143+corrugation)),L);
  float under=dot(normalize(tangent-n*(.153-corrugation)),L);
  float fringe=dot(normalize(tangent+n*.132),R);
  float incidence=max(.0,dot(n,key));
  float skyLight=max(.0,dot(n,edge));
  float lightGate=smoothstep(-.223,.798,dot(n,key))*(.598+.402*visibility);
  vec3 cool=mix(vec3(.744,.929,1.236),vec3(.963,1.015,1.184),warmth);
  vec3 caramel=vec3(1.163,1.013,.912);
  float lifted=exp(-inner*inner*(27.4-6.7*hairTaper))*(.28+.72*incidence);
  float through=exp(-under*under*14.)*lightGate;
  float striplight=exp(-fringe*fringe*21.)*(.04+.96*skyLight);
  float wave=clamp(.91+.302*hairShade+.066*no+.216*satin,.412,1.48);
  float underglow=exp(-pow(abs(dot(normalize(tangent+n*.031),L))*4.147,2.));
  float rootBand=exp(-pow(abs(p.y-1.702)*64.,2.));
  float valley=exp(-pow(abs(p.x+.005)*62.,2.));
  float shadePart=parting*rootBand*valley;
  float sideLight=hairTaper*max(0.,1.-nv);
  gloss*=.201;
  float roll=1.-.342*smoothstep(1.694,1.728,p.y)-.194*hairTaper;
  gloss+=roll*wave*(keyColor*(.077*lifted*lightGate*cool+.034*through*caramel)+
    edgeColor*striplight*vec3(.013,.015,.021));
  gloss+=ambient*(.0058+.0056*hairTaper)*vec3(.81,.895,1.14)*(.458+.542*(1.-nv));
  gloss+=ambient*wave*(.0025*underglow+.0054*sideLight)*vec3(.785,.941,1.186);
  gloss+=ambient*wave*vec3(.002,.0023,.0029)*shadePart;
 }
 if(leather||metal){
  float ribLight=trStudioBox(reflected,vec3(-.91,.18,.30),vec3(1,0,.22),vec2(.091,.62),.18);
  gloss+=vec3(.053,.054,.059)*ribLight*ambient;
  gloss+=vec3(.026,.029,.034)*ambient*pow(1.-nv,2.2);
  if(leather)bounce+=vec3(.0046,.0044,.0052)*ambient*(1.+no*.15);
 }
 if(cloth)gloss+=vec3(.021)*ambient*pow(1.-nv,3.);
 if(eye&&trCoif.y<.5){
  // The cornea reflects a broad key and the edge of a second softbox.
  // A dim, displaced crescent in the tear film follows the iris bowl.
  if(uv.x>=0.){
   vec2 q=uv*2.-1.;
   vec2 source=normalize(key+v).xy;
   vec2 spot=vec2(clamp(source.x*.89,-.386,.374),clamp(source.y*1.07,.197,.374));
   vec2 rel=q-spot;
   float pixel=clamp(px*62.,.006,.115);
   vec2 p=mat2(.938,.347,-.347,.938)*rel;
   float beam=length(p*vec2(.878,1.196))+.012*sin(37.*p.x+6.*p.y);
   float slat=1.-.22*exp(-pow(abs(p.x-.064+.18*p.y)*91.,2.));
   float softbox=1.-smoothstep(.067-pixel*.26,.183+pixel*.43,beam);
   float heart=1.-smoothstep(.029,.096+pixel,length((p-vec2(-.016,.016))*vec2(.83,1.08)));
   float haze=exp(-dot(rel,rel)*27.);
   vec2 tip=q+spot*1.34-vec2(.025,-.023);
   float glimmer=1.-smoothstep(.018,.062+pixel,length(tip*vec2(.83,1.14)));
   float sky=exp(-pow(abs(length(q-vec2(.0,-.074))-.749)*12.,2.));
   sky*=(1.-smoothstep(-.64,-.282,q.y))*smoothstep(-.688,.413,q.x);
   vec3 keyTint=mix(vec3(.918,.946,1.),keyColor,.19);
   gloss*=.255;
   gloss+=ambient*(keyTint*(.436*softbox*slat+.179*heart+.051*haze)
    +vec3(.794,.889,1.)*.202*glimmer+vec3(.039,.029,.022)*sky);
  }else gloss*=.199;
 }else if(eye&&uv.x>=0.){
  vec2 q=uv*2.-1.;
  vec2 source=normalize(key+v).xy;
  vec2 spot=vec2(clamp(source.x*1.04,-.49,.47),clamp(source.y*.94,.16,.48));
  float catchlight=1.-smoothstep(.057,.171,length((q-spot)*vec2(1.,1.18)));
  float pin=1.-smoothstep(.019,.072,length(q+spot*.78));
  float waterline=exp(-pow(abs(length(q-vec2(.0,-.083))-.699)*13.,2.))*(1.-smoothstep(-.6,-.2,q.y));
  if(trCoif.z>.5){
   // A soft, skewed window reflection with a much fainter return.
   // Follow the iris UV even in oblique views; preserve the lid shadow.
   vec2 r=mat2(.906,.423,-.423,.906)*(q-spot);
   float aperture=length(r*vec2(.841,1.28))+.019*sin(19.*r.y-7.*r.x);
   float beam=1.-smoothstep(.052,.186,aperture);
   float leak=exp(-dot(r,r)*22.);
   vec3 sheen=vec3(.962,.979,1.)*(.53*beam+.098*leak+.213*pin);
   gloss=gloss*.46+ambient*(sheen+vec3(.106,.067,.044)*waterline);
  }else gloss+=(vec3(.966,.976,1.)*(catchlight*.83+pin*.374)+vec3(.16,.091,.046)*waterline)*ambient;
 }
 else if(eye&&uv.x<0.)gloss*=.28;
 vec3 result=max(vec3(.00004),bounce+gloss*mix(.32,1.,ao));
 // Luminance-preserving shoulder keeps detail in the red shell and studs.
 vec3 high=max(result-.675,vec3(0.));
 result=min(result,vec3(.675))+.31*(1.-exp(-high/.31));
 result=pow(result,vec3(1./2.2));
 return clamp((result-.31)*contrast+.31,0.,1.);
}
`;

// Motion uses the same local coordinates for hands, skin, sleeves, boots,
// buckles and shadows. Joint transitions use smooth weights at the seams.
const travelerMotionGLSL=`
uniform vec4 travelerPose; // gait, speed, reach, left-hand light
mat2 visitorTurn(float a){return mat2(cos(a),sin(a),-sin(a),cos(a));}
void travelerPosition(inout vec3 p,inout vec3 n,float b,float clock){
 float bindY=p.y;
 float leg=step(2.5,b)*(1.-step(4.5,b)),arm=step(.5,b)*(1.-step(2.5,b));
 float side=mod(b,2.)>.5?-1.:1.;
 float phase=travelerPose.x+(side<0.?3.14159265:0.);
 float walk=travelerPose.y,reach=travelerPose.z,lantern=travelerPose.w;
 float bob=.026*walk*abs(sin(phase));
 if(leg>.5){
  vec3 pelvis=vec3(side*.088,.918,-.01);
  float influence=(1.-smoothstep(.918,1.047,p.y))*(1.-smoothstep(.835,.936,p.y)*(1.-smoothstep(.002,.035,abs(p.x))));
  float thigh=sin(phase)*walk*.49;
  float bend=max(0.,cos(phase))*walk*.49;
  float calf=(1.-smoothstep(.506,.658,p.y))*bend*influence;
  vec2 knee=vec2(.60,.010);
  p.yz=visitorTurn(calf)*(p.yz-knee)+knee;
  n.yz=visitorTurn(calf)*n.yz;
  p.yz=visitorTurn(-thigh*influence)*(p.yz-pelvis.yz)+pelvis.yz;
  n.yz=visitorTurn(-thigh*influence)*n.yz;
  // Counter hip rotation to keep a planted sole relatively level.
  float ankle=1.-smoothstep(.175,.35,bindY);
  float correction=(thigh-calf)*ankle;
  vec2 heel=vec2(.112,.014);
  vec2 bind=visitorTurn(-calf)*(visitorTurn(thigh)*(p.yz-pelvis.yz)+pelvis.yz-knee)+knee;
  vec2 contact=visitorTurn(-thigh)*(visitorTurn(calf)*(heel-knee)+knee-pelvis.yz)+pelvis.yz;
  p.yz=mix(p.yz,contact+(bind-heel),ankle);
  n.yz=visitorTurn(correction)*n.yz;
  float swing=max(0.,cos(phase));
  p.y+=((.112-contact.x)+swing*walk*.093)*(1.-smoothstep(.175,.57,bindY));
 }else if(arm>.5){
  float useHand=side>0.?max(reach,lantern):reach;
  float curl=-useHand*.99-.104-.095*walk;
  float upper=-.72*useHand+sin(phase)*walk*.44;
  float hinge=1.-smoothstep(1.115,1.193,p.y);
  float shoulder=1.-smoothstep(1.313,1.46,p.y);
  vec2 elbow=vec2(1.165,-.032);
  p.yz=visitorTurn(curl*hinge)*(p.yz-elbow)+elbow;
  n.yz=visitorTurn(curl*hinge)*n.yz;
  vec2 joint=vec2(1.414,-.013);
  p.yz=visitorTurn(upper*shoulder)*(p.yz-joint)+joint;
  n.yz=visitorTurn(upper*shoulder)*n.yz;
  float sweep=side*.224*useHand*shoulder;
  p.xz=visitorTurn(sweep)*(p.xz-vec2(side*.162,-.013))+vec2(side*.162,-.013);
  n.xz=visitorTurn(sweep)*n.xz;
  p.z-=fold*shoulder*hinge;
  p.y-=fold*.5*shoulder*hinge;
 }
 p.y+=bob*smoothstep(.25,.88,bindY);
 float breath=smoothstep(1.19,1.41,p.y)*.00225*sin(clock*1.62);
 p.y+=breath;
 p.z+=breath*(1.-smoothstep(1.39,1.48,p.y));
}
`;

// Expression in millimetre-scale face coordinates. The broad smiling mask
// affects the cheeks as well as lip contours, and does not pull hair or ears.
const travelerExpressionGLSL=`
${travelerIdentityGLSL}
uniform vec4 trExpression; // gaze x, gaze y, smile, partial blink
vec3 travelerExpression(vec3 p,float bone){
 float x=abs(p.x),hemi=sign(p.x);
 if(p.y<1.505||p.z<.032||x>.076)return p;
 if(bone==6.){
  // Move the pupil around the cornea. Keep the pigmented rim at its bind
  // position so no iris fragment can cross the lid margin.
  vec2 iris=trCoif.y<.5?vec2(hemi*.03095+.000103,1.62253+hemi*.00026):vec2(hemi*.03135+.000103,1.6228+hemi*.00026);
  vec2 d=(p.xy-iris);
  float w=1.-smoothstep(.0023,trCoif.y<.5?.00612:.00748,length(d));
  vec2 delta=trExpression.xy*w;
  p.xy+=delta;
  p.z+=.00016*w-dot(d,delta)*34.;
 }
 if(bone>=5.&&bone<=8.){
  if(trCoif.y<.5){
   // Roll the upper lid over the globe and lift the lower lid a little.
   // The crease tails and the cheek field stay anchored in the skull.
   float q=clamp((x-.03152)/.0149665,-1.,1.);
   float f=max(.000001,1.-q*q);
   float endzone=pow(abs(q),5.);
   float a=pow(f,.709-.141*endzone);
   float line=1.62208+.00026*hemi;
   float bend=-.196+1.019*q+.156*sin(1.98*q)
    -.397*exp(-pow(abs(q+.806)/.207,2.))+.309*exp(-pow(abs(q-.643)/.305,2.));
   float roof=5.143-.767*q-.518*q*q+.076*hemi
    -1.658*exp(-pow(abs(q+.788)/.251,2.))+.193*exp(-pow(abs(q+.119)/.373,2.));
   float floorLid=4.442+.869*q-.692*q*q+.283*exp(-pow(abs(q-.246)/.389,2.))-.056*hemi;
   float hi=line+.001*(bend+roof*a);
   float lo=line+.001*(bend-floorLid*pow(f,.69-.097*endzone)
    +.213*exp(-pow(abs(q-.802)/.263,2.))*a);
   float shut=mix(lo,hi,.282+.078*q+.027*q*q);
   float closeEye=min(1.,trExpression.w*1.061);
   if(bone==7.){
    float dist=max(0.,p.y-hi);
    float travel=1.-smoothstep(.00112,.01025,dist);
    p.y+=travel*closeEye*(shut-hi-.000105*a);
    p.z+=travel*a*closeEye*(.000406+.000966*sin(closeEye*3.141593));
   }else if(bone==8.){
    float dist=max(0.,lo-p.y);
    float travel=1.-smoothstep(.00082,.00978,dist);
    p.y+=travel*closeEye*(shut-lo+.000095*a);
    p.z+=travel*a*closeEye*.000556;
   }else{
    // The iris remains circular as the advancing upper lid covers it.
    p.z-=a*closeEye*(.000517+.00057*smoothstep(.62,.99,closeEye));
   }
  }else if(trCoif.z>.5){
   // Anime character cards have wider eyes than the realistic head.
   // Move each lid from its own margin, leaving the brow and cheek fixed.
   float q=clamp((x-.03152)/.015914,-1.,1.);
   float a=pow(max(.000001,1.-q*q),.705-.112*pow(abs(q),5.));
   float guide=1.62208+.00026*hemi+.001*(-.113+1.046*q+.178*sin(q*1.89)
    -.391*exp(-pow(abs(q+.82)/.238,2.))+.29*exp(-pow(abs(q-.61)/.32,2.)));
   float hi=guide+.001*a*(5.844-.768*q-.442*q*q-1.452*exp(-pow(abs(q+.774)/.248,2.))+.062*hemi);
   float lo=guide-.001*a*(4.939+.808*q-.646*q*q+.212*exp(-pow(abs(q-.183)/.377,2.))
    -.059*hemi-.384*smoothstep(.24,.98,q));
   float shut=mix(lo,hi,.277+.074*q+.027*q*q);
   float closeEye=min(1.,trExpression.w*1.059);
   if(bone==7.){
    float travel=closeEye*(1.-smoothstep(.00142,.01062,p.y-hi));
    p.y+=travel*(shut-hi-.000124*a);
    p.z+=travel*a*(.00054+.00108*sin(closeEye*3.141593));
   }else if(bone==8.){
    float travel=closeEye*(1.-smoothstep(.00095,.00931,lo-p.y));
    p.y+=travel*(shut-lo+.000125*a);
    p.z+=travel*a*.000642;
   }else p.z-=a*closeEye*(.00055+.00073*smoothstep(.55,.99,closeEye));
  }else{
   float t=(x-.03152)/.01732;
   float y=1.62208+hemi*.00026+.0015*t-.0007;
   float closeEye=trExpression.w*(1.-smoothstep(.011,.022,abs(p.y-y)));
   p.y=mix(p.y,y,closeEye);
  }
 }
 if(bone==9.)p.y+=trExpression.z*(.00062-.00035*smoothstep(.015,.038,x));
 if(bone==0.||bone==10.){
  float y=p.y-1.554;
  float blend=exp(-y*y*3420.)*(1.-smoothstep(.026,.049,x));
  float roundness=smoothstep(.002,.021,x);
  p.y+=.00228*blend*roundness*trExpression.z;
  p.x+=hemi*.00087*blend*roundness*trExpression.z;
  p.z+=.00075*blend*roundness*trExpression.z;
  vec2 cheek=vec2(x-.039,p.y-1.588);
  p.y+=.00163*exp(-dot(cheek,cheek)*2350.)*trExpression.z;
 }
 return p;
}
`;
