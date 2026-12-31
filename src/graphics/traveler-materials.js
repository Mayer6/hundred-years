'use strict';
// A shared physically based material pass for the character room and
// first/third-person play. All fibres, pores and micro-roughness are
// evaluated in bind space. No image files or generated view impostors.
const travelerSurfaceGLSL=`
float trHash(vec3 p){
 vec3 q=fract(p*vec3(.1031,.103,.0973));q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);
}
float trNoise(vec3 p){
 vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(mix(trHash(i),trHash(i+vec3(1,0,0)),f.x),mix(trHash(i+vec3(0,1,0)),trHash(i+vec3(1,1,0)),f.x),f.y),
  mix(mix(trHash(i+vec3(0,0,1)),trHash(i+vec3(1,0,1)),f.x),mix(trHash(i+vec3(0,1,1)),trHash(i+vec3(1)),f.x),f.y),f.z);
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
 bool skin=kind==1.,cloth=kind==2.,leather=kind==3.,metal=kind==4.,hair=kind==5.,eye=kind==6.;
 bool lips=kind==7.,brow=kind==8.,glow=kind==9.,rubber=kind==10.;
 if(dot(n,v)<0.)n=-n;
 vec3 c=pow(max(vec3(.014),color),vec3(2.2));
 float no=trNoise(p*170.)-.5;
 float faceRegion=smoothstep(1.497,1.571,p.y)*(1.-smoothstep(.068,.087,abs(p.x)))*smoothstep(.009,.056,p.z);
 float warmth=clamp(dot(keyColor,vec3(.24,.62,.14)),.29,1.);
 float facial=faceRegion*(skin||lips||brow||eye?1.:0.);
 visibility=mix(visibility,.38+.62*visibility,facial*.61);
 ao=mix(ao,.98,facial*.77);
 float foot=clamp(p.y/.088,0.,1.);
 vec3 dpdx=dFdx(worldP),dpdy=dFdy(worldP);
 float px=max(length(dpdx),length(dpdy));
 float micro=1.-smoothstep(.00032,.003,px);
 float crisp=1.-smoothstep(.001,.009,px);
 float pore=trNoise(p*1510.)-.5;
 float rough=skin?.53:cloth?.68:leather?.405:metal?.235:hair?.37:eye?.18:lips?.375:rubber?.57:.7;
 float h=.000008;
 vec3 f0=vec3(.035);
 if(skin){
  float mottled=trNoise(p*46.)-.5;
  c*=1.+(pore*.048+no*.036)*micro+mottled*vec3(.025,.073,.094)*crisp;
  h=(pore*.000025+no*.000031)*micro*(1.-.63*faceRegion);
  rough=clamp(.518+pore*.09*micro+no*.08*crisp,.38,.65);f0=vec3(.027);
  // Soft diffuse subsurface tint. It eases the bridge of the nose and
  // lids without smearing hair, lashes, nostrils or the edge of the jaw.
  vec2 cheek=(vec2(abs(p.x),p.y)-vec2(.042,1.595))/vec2(.025,.014);
  float blush=exp(-dot(cheek,cheek));
  vec3 rosy=c*vec3(1.034,.946,.965)+vec3(.008,.002,.004);
  c=mix(c,rosy,blush*.26*faceRegion);
  c*=vec3(.996,.977,.992);
  rough+=.037*faceRegion;
  float neck=(1.-smoothstep(.03,.069,abs(p.x)))*smoothstep(1.41,1.48,p.y)*(1.-smoothstep(1.49,1.54,p.y));
  float leg=(1.-smoothstep(.004,.04,abs(p.x)))*smoothstep(.68,.88,p.y)*(1.-smoothstep(.9,1.0,p.y));
  ao*=1.-.165*neck-.21*leg;
 }else if(cloth||leather){
  vec2 t=p.xy+vec2(.48,.67)*p.z;
  float rib=sin(t.x*3491.)*sin(t.y*4784.);
  float stitch=sin(t.y*1235.+cos(t.x*274.));
  h=leather?(pore*.000095+no*.00017)*micro:(rib*.000061*micro+no*.000055*crisp);
  c*=1.+(leather?.16:.098)*no*crisp+micro*(cloth?rib*.072:pore*.113)+.029*stitch*crisp;
  if(leather){rough=clamp(.331+no*.085+pore*.13*micro,.24,.55);f0=vec3(.044);}
  else{rough=.66;f0=vec3(.019);}
 }else if(hair){
  float strand=uv.x>=0.?uv.x*236.+sin(uv.y*13.)*.8:p.x*4503.+p.y*100.+p.z*2208.;
  float strokes=sin(strand)*.5+sin(strand*1.701+2.)*.3+sin(strand*.473)*.2;
  c*=1.+strokes*.57*crisp+no*.17;
  float striation=sin(uv.x*1034.+sin(uv.y*21.)*1.27)+.48*sin(uv.x*1675.-uv.y*3.12);
  float show=uv.x>=0.?(1.-smoothstep(.0013,.011,fwidth(uv.x))):0.;
  c+=vec3(.003,.0027,.0038)+vec3(.0016)*striation*show;
  rough=.32+.032*strokes;h=.000055*strokes*crisp;f0=vec3(.042);
 }else if(metal){
  f0=mix(vec3(.28),c,.76);
  c*=.30;rough=clamp(.255+no*.083*crisp,.15,.4);
  h=.000023*pore*micro;
 }else if(eye){
  f0=vec3(.024);
  if(uv.x>=0.){
   vec2 q=2.*uv-1.;
   float r=length(q),a=atan(q.y,q.x);
   float spokes=sin(a*89.+cos(a*37.)*.7+r*18.);
   c*=1.+.19*spokes*micro;
   c*=1.-.12*smoothstep(.76,1.,r);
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
 }else if(lips){
  c=mix(c,vec3(.485,.154,.153),.115);
  c*=vec3(1.04,.966,.976)*(1.+pore*.016);f0=vec3(.026);rough=.426;
 }
 else if(brow){
  f0=vec3(.006);rough=.76;
  c+=smoothstep(1.632,1.644,p.y)*vec3(.021,.010,.008);
 }
 else if(glow){return min(vec3(1.),color*1.22+vec3(.0,.052,.066));}
 else if(rubber){f0=vec3(.026);h=.00007*pore*micro;}
 vec2 uvDx=dFdx(uv),uvDy=dFdy(uv);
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
 vec3 diff=fillColor*(.76+.31*fill+.12*n.y)+keyColor*trWrap(n,key,skin)*visibility+
   edgeColor*max(0.,dot(n,edge))*.24;
 diff+=vec3(.066,.046,.035)*max(-n.y,0.)*ambient;
 if(skin)diff+=vec3(.064,.029,.021)*(1.-visibility)*ambient;
 vec3 beautyFill=vec3(.90,.848,.84)*(.80+.20*max(.0,dot(n,v)));
 if(skin||lips){
  float soften=facial*(lips?.34:.21);
  diff=mix(diff,beautyFill*warmth,soften);
 }
 if(eye)diff=mix(diff,vec3(.841,.844,.878)*max(.74,warmth),.66);
 vec3 bounce=c*diff*ao*(.84+.16*foot);
 vec3 gloss=trLobe(n,v,key,f0,rough)*keyColor*visibility*(skin?.25:hair?.16:eye?.27:.36);
 gloss+=trLobe(n,v,edge,f0,rough)*edgeColor*(skin?.25:hair?.17:.36);
 if(!brow){
  float power=hair?.85:eye?.68:leather?.94:metal?1.14:skin?.113:cloth?.106:.41;
  gloss+=fst*power*((studio*.75*visibility)*keyColor+(strip+top*.65)*edgeColor);
  gloss+=fst*fillColor*(metal?.75:leather?.22:.085);
 }
 if(hair){
  vec3 t=vec3(0,-1,0)+n*n.y;
  // The chart's V derivative follows the actual comb direction.
  vec3 strands=uvDx.x*dpdy-uvDy.x*dpdx;
  strands-=n*dot(n,strands);
  if(uv.x>=0.&&dot(strands,strands)>1.e-19){
   strands=normalize(strands);
   if(dot(t,strands)<0.)strands=-strands;
   t=mix(t,strands,.83);
  }
  t/=max(.001,length(t));
  float flow=uv.x>=0.?sin(uv.x*177.+uv.y*8.)*.03:no*.028;
  vec3 shifted=normalize(t+n*(.17+flow));
  vec3 halfway=normalize(key+v);
  float dp=clamp(dot(shifted,halfway),-1.,1.);
  float silk=pow(sqrt(max(0.,1.-dp*dp)),68.)*max(0.,dot(n,key));
  float thread=uv.x>0.?sin(uv.x*193.+uv.y*2.3)*.28+sin(uv.x*551.-uv.y*7.)*.17+.86:.87;
  gloss+=silk*vec3(.092,.093,.104)*keyColor*visibility*thread;
  gloss+=vec3(.012,.013,.016)*ambient*(1.-nv)*.75;
 }
 if(leather||metal){
  float ribLight=trStudioBox(reflected,vec3(-.91,.18,.30),vec3(1,0,.22),vec2(.091,.62),.18);
  gloss+=vec3(.053,.054,.059)*ribLight*ambient;
  gloss+=vec3(.026,.029,.034)*ambient*pow(1.-nv,2.2);
  if(leather)bounce+=vec3(.0046,.0044,.0052)*ambient*(1.+no*.15);
 }
 if(cloth)gloss+=vec3(.021)*ambient*pow(1.-nv,3.);
 if(eye&&uv.x>=0.){
  vec2 q=uv*2.-1.;
  vec2 source=normalize(key+v).xy;
  vec2 spot=vec2(clamp(source.x*1.04,-.49,.47),clamp(source.y*.94,.16,.48));
  float catchlight=1.-smoothstep(.057,.171,length((q-spot)*vec2(1.,1.18)));
  float pin=1.-smoothstep(.019,.072,length(q+spot*.78));
  float waterline=exp(-pow(abs(length(q-vec2(.0,-.083))-.699)*13.,2.))*(1.-smoothstep(-.6,-.2,q.y));
  gloss+=(vec3(.966,.976,1.)*(catchlight*.96+pin*.53)+vec3(.16,.091,.046)*waterline)*ambient;
 }
 if(eye&&uv.x<0.)gloss*=.28;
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
uniform vec4 trExpression; // gaze x, gaze y, smile, partial blink
vec3 travelerExpression(vec3 p,float bone){
 float x=abs(p.x),hemi=sign(p.x);
 if(p.y<1.505||p.z<.032||x>.076)return p;
 if(bone==6.){
  // Move the pupil around the cornea. Keep the pigmented rim at its bind
  // position so no iris fragment can cross the lid margin.
  vec2 iris=vec2(hemi*.03135+.000103,1.6228+hemi*.00026);
  vec2 d=(p.xy-iris);
  float w=1.-smoothstep(.0031,.00748,length(d));
  vec2 delta=trExpression.xy*w;
  p.xy+=delta;
  p.z+=.00016*w-dot(d,delta)*34.;
 }
 if(bone>=5.&&bone<=8.){
  float t=(x-.03152)/.01732;
  float y=1.62208+hemi*.00026+.0015*t-.0007;
  float closeEye=trExpression.w*(1.-smoothstep(.011,.022,abs(p.y-y)));
  p.y=mix(p.y,y,closeEye);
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
