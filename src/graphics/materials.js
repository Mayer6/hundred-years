'use strict';
// Shader library. RGB is authored in display space by the model builders.
// Actors are lit in linear space, with independent diffuse and specular lobes.
// Geometry built before the material attributes uses stable palette colours.
// The GLSL compares the full key after indexing, so an unlisted pigment can
// never alias an entry. One 1 KiB constant table avoids a long expression
// with short-circuit branches in a large fragment program.
const scenePalette=(()=>{
 const table=new Uint32Array(256);
 function swatches(tag,values){
  for(const value of values){
   const index=Math.imul(value^(value>>>11),0xf0aee55f)>>>24;
   if(table[index])throw Error('场景材质颜色冲突。');
   table[index]=value|(tag<<24)
  }
 }
 // Exact pigments from the valley, the bridge and the capital road kits.
 swatches(1,[0xa97042,0xae7547]);
 swatches(4,[0x889859,0x90a363,0x94a673]);
 swatches(7,[0x908574,0x8c8477,0x817d6f,0x90846f,0x908979,0xbaa588,0xad9370]);
 swatches(3,[0xd6b67e,0xc9a571,0xcfab78,0xc4ac82,0xc6a679,0xccb280,0xc09970,0xb59870,
  0xd1b786,0xc99b62,0xbc8f59,0xc3a578,0xc6b58f,0xac8051,0x8a6b45,0x9d925c]);
 swatches(2,[0xe1c394,0xdbbb8d,0xe3c99c,0xd7b98b,0xbc9162,0xd2b38a,0xd7b887,0xdac193]);
 // Timber, pillars and frames. A brown colour alone is not a wood tag.
 swatches(9,[0x8b5935,0x986341,0x94543a,0x855638,0x67432d,0x4a3026,0x935836,0xa36b3e,
  0x965c37,0x885839,0x573927,0x76452d,0x593726,0x845234,0x915636,0x795034,0x935038,
  0x54362a,0xa87242,0x95613e,0x855234,0x6f432c,0x48342a,0x774832,0xac784b,0x593b2a,
  0x795037,0x6a3728,0x803c2c,0x913e29,0x6e412e,0x8f2f24,0x6d4329,0xa43533,0x764431]);
 // For the seeded tone() variants store successive channel differences.
 const shades=(...colors)=>colors.map(rgb=>{
  const r=rgb>>>16,g=(rgb>>>8)&255,b=rgb&255;
  return ((r-g)<<8)|(g-b)
 });
 swatches(10,shades(0xac7952,0xb38f64));
 swatches(11,shades(0xac9e87,0xafa791));
 swatches(12,shades(0xecd2a0,0xd4ae7f,0xdcbe91,0xeee1c3,0xdfd6bf,0xc8a374,0xffe7ae,0xdfc197,
  0xe6c69b,0xb39b7d,0xdac098,0xceab7e));
 return Array.from(table,x=>x+'u').join(',')
})();
const materialLibrary=`
uniform highp sampler2D faceTint,faceNormal,detailTint,detailNormal,worldTint,worldNormal;
uniform highp sampler2DShadow portraitShadow;
uniform vec4 phenotype; // variation, maturity, melanin, surface family

flat in float chart;
in vec2 surfaceUV;
in vec3 closeLight;
vec3 basisNormal(vec3 n,vec2 uv,vec2 sampleXY,float amount){
 vec3 q1=dFdx(P),q2=dFdy(P);vec2 s1=dFdx(uv),s2=dFdy(uv);
 vec3 a=cross(q2,n),b=cross(n,q1);
 vec3 t=a*s1.x+b*s2.x,k=a*s1.y+b*s2.y;
 float l=max(dot(t,t),dot(k,k));
 vec2 xy=(sampleXY*2.-1.)*amount;
 vec3 offset=(t*xy.x+k*xy.y)*inversesqrt(max(l,1e-22));
 return normalize(n+offset);
}
vec2 tileCoord(vec2 uv,vec2 tile){return .5*tile+.003+.494*uv;}
float saturate(float x){return clamp(x,0.,1.);}
float square(float x){return x*x;}
float gauss(float x,float k){float r=x/k;return exp(-r*r);}
float gauss2(vec2 x,vec2 k){vec2 r=x/k;return exp(-dot(r,r));}
float fifth(float x){float xx=x*x;return xx*xx*x;}
float speakerVisibility(float cosine){
 vec3 p=closeLight;
 if(category<1.5||max(abs(p.x-.5),abs(p.y-.5))>.497||p.z>=1.)return 1.;
 float bias=.00052+.00091*(1.-cosine),total=0.;
 for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){
  total+=texture(portraitShadow,vec3(p.xy+vec2(i,j)*.00238,p.z-bias));
 }
 return total/9.;
}
vec3 ggx(vec3 n,vec3 v,vec3 lightDir,float rough,vec3 f0){
 float nv=max(.065,dot(n,v)),nl=max(.001,dot(n,lightDir));
 vec3 halfway=normalize(v+lightDir);
 float nh=max(0.,dot(n,halfway)),vh=max(0.,dot(v,halfway));
 float a2=square(rough*rough);
 float denom=square(nh)*(a2-1.)+1.;
 float distribution=a2/max(1e-6,3.14159*denom*denom);
 float g1=nl*sqrt(nv*nv*(1.-a2)+a2);
 float g2=nv*sqrt(nl*nl*(1.-a2)+a2);
 vec3 fresnel=mix(f0,vec3(1.),fifth(1.-vh));
 return min(vec3(1.55),distribution*.5/max(.0001,g1+g2)*fresnel*nl);
}
${illustrativeLibrary}
vec3 renderActor(vec3 base,vec3 N0,vec3 e,float d,float farShadow){
 if(characterArt>.5)return shadeIllustrated(base,N0,e,d,farShadow);
 bool skin=material==1.,hair=material==2.,eyeBall=material==3.,lip=material==4.;
 bool metal=material==5.,silk=material==6.,onChart=chart>.5;
 bool wood=material<.5&&phenotype.w==2.;
 bool fur=material<.5&&phenotype.w==3.;
 bool fabric=material<.5&&!wood&&!fur||silk;
 float maturity=phenotype.y;
 float melanin=phenotype.z;
 float randomKey=phenotype.x;
 vec3 n=N0;
 float rough=skin?.54:hair?.37:eyeBall?.19:lip?.4:metal?.32:silk?.49:.76;
 float ao=1.,fibreMask=1.,strandWidth=0.;

 vec3 gloss=vec3(skin?.032:eyeBall?.037:fabric?.025:.038);
 vec3 local=localPoint;
 if(d<13.){
  vec2 uv=local.xy+vec2(.37,.54)*local.z;
  vec2 baseUV=uv;
  vec4 colorMap,normalMap;
  if(skin){
   if(onChart){
    baseUV=clamp(surfaceUV,vec2(.002),vec2(.998));
    colorMap=texture(faceTint,baseUV);
    normalMap=texture(faceNormal,baseUV);
    // The field is aligned with the true chin/eye chart. Small-scale
    // asymmetry and pigmentation differ per seed, independent of expression.
    vec2 mm=(baseUV-.5)*vec2(190.,277.);
    float fade=smoothstep(.035,.16,min(baseUV.x,1.-baseUV.x));
    float nose=gauss2(mm-vec2(0.,-51.),vec2(16.,13.));
    vec2 cheeks=vec2(abs(mm.x)-37.,mm.y+39.);
    float malar=gauss2(cheeks,vec2(25.,23.));
    float eyeShade=gauss2(vec2(abs(mm.x)-32.,mm.y+15.),vec2(20.,10.));
    float stubble=smoothstep(14.,33.,abs(mm.x)+max(0.,-76.-mm.y))*(1.-smoothstep(-93.,-57.,mm.y-.28*abs(mm.x)));
    float speckle=field(mm*.37+randomKey*43.);
    float grain=field(mm*1.8+randomKey*21.);
    float ageing=maturity*maturity;
    float creases=colorMap.a;
    vec2 s=mm*.24+vec2(randomKey*43.73,randomKey*57.3);
    vec2 spot=fract(s)-.5+.17*vec2(hash2(floor(s))-.5,hash2(floor(s)+11.)-.5);
    float freckle=gauss2(spot,vec2(.105,.088))*smoothstep(.81,.99,hash2(floor(s)-1.));
    vec2 mark=vec2(randomKey>.48?1.:-1.,1.)*vec2(22.+fract(randomKey*18.)*34.,-44.-fract(randomKey*73.)*42.);
    float mole=gauss2(mm-mark,vec2(.86,1.03))*step(.56,fract(randomKey*9.));
    // Sparse, individually placed facial hairs and pigment islands.
    // Keep each stochastic field attached to the rig through the UV chart.
    float stubbleRegion=stubble*(1.-phenotype.w)*(.218+.72*maturity);
    vec2 f=mm*vec2(1.12,.98)+randomKey*130.;
    float seed =hash2(floor(f)+24.);
    vec2 at=fract(f)-.5+.48*(vec2(hash2(floor(f)+5.),hash2(floor(f)+9.))-.5);
    float follicle=gauss2(at,vec2(.11,.18))*smoothstep(.47,.92,seed);
    float island=field(mm*.119+randomKey*91.);
    float exposure=phenotype.w>.5?.65:.83;
    float tZone=gauss2(mm+vec2(0.,27.),vec2(15.,39.));
    vec3 tint=1.88*(colorMap.rgb-.5);
    tint+=vec3(.019,.024,.027)*(island-.5)*(.8+.9*melanin);
    tint-=vec3(.12,.101,.082)*follicle*stubbleRegion;
    tint-=vec3(.078,.092,.074)*smoothstep(.72,.974,island)*ageing*(.56+.44*malar);
    tint+=vec3(.006,-.005,-.004)*field(mm*.68+randomKey)*tZone;
    tint-=vec3(.039,.025,.018)*stubbleRegion*exposure;
    tint+=vec3(.038,.029,.026)*(speckle-.5)+vec3(.013,.041,.038)*(grain-.5);
    tint-=vec3(.237,.284,.242)*freckle*(.31+malar*.67+ageing*.39)*(1.13-.34*melanin);
    tint-=vec3(.392,.446,.437)*mole;
    tint-=vec3(.167,.188,.174)*eyeShade*(.19+.52*ageing);
    tint-=vec3(.139,.161,.143)*creases*(.094+.97*ageing);
    tint-=vec3(.046,.038,.023)*stubbleRegion;
    tint+=vec3(.012,-.004,-.007)*(malar+.5*nose);
    base*=1.+fade*tint;
    base*=vec3(1.004,1.021,1.019);
    if(realReady>.5){
     // The authored head chart is 190 x 277 mm, the same scale as the
     // two masked albedo tiles. Remove their individual DC tint so a
     // change of lighting or complexion does not become a change of face.
     bool female=phenotype.w>.5;
     vec4 skinDetail=realColor(baseUV,female?7.:8.,false);
     vec3 mean=(female?vec3(147.68,146.90,142.91):vec3(137.07,135.38,131.91))/255.;
     vec3 detail=clamp(skinDetail.rgb-mean,vec3(-.15),vec3(.15));
     vec3 variation=mix(vec3(dot(detail,vec3(.2126,.7152,.0722))),detail,.59);
     float strength=fade*skinDetail.a*(1.-smoothstep(1.9,6.8,d));
     base*=1.+.64*strength*variation;
    }
    // A broader cheek highlight and a sharper lipid lobe on the nose.
    rough=normalMap.b+.045*maturity-.027*tZone+.039*(island-.5);
    ao=mix(1.,normalMap.a,.74);
    n=basisNormal(n,baseUV,normalMap.xy,mix(.4,.63,maturity)*fade);
   }else{
    // Hands, ears, forearms and back of neck use the same pore field,
    // without the cheek pigmentation and the large-scale forehead lines.
    vec2 U=abs(n.y)>.72?local.xz:uv;
    baseUV=.2+.156*fract(U*14.6+randomKey);
    vec2 dx=.156*dFdx(U*14.6),dy=.156*dFdy(U*14.6);
    colorMap=textureGrad(faceTint,baseUV,dx,dy);
    normalMap=textureGrad(faceNormal,baseUV,dx,dy);
    base*=1.+(colorMap.rgb-.5)*1.15;
    n=basisNormal(n,U,normalMap.xy,.28);
    rough=normalMap.b;
   }
  }else if(eyeBall||lip){
   if(onChart){
    baseUV=tileCoord(surfaceUV,lip?vec2(1.,1.):vec2(0.,1.));
    colorMap=texture(detailTint,baseUV);normalMap=texture(detailNormal,baseUV);
    if(lip){
     base*=1.+(colorMap.rgb-.5)*1.37;rough=normalMap.b;
     n=basisNormal(n,baseUV,normalMap.xy,.27);
    }else{
     // A dark radial limbus, warm iris fibres and a clean pupil. The
     // clear outer cornea keeps its geometry normal for bright glints.
     base=mix(base,base*colorMap.rgb*vec3(1.94,2.14,2.21),.77);
     float distanceToPupil=length(surfaceUV-.5)*2.;
     float lid=smoothstep(.535,.935,surfaceUV.y);
     float irisLight=(1.-smoothstep(.75,1.,distanceToPupil))*smoothstep(.32,.451,distanceToPupil);
     base*=1.-.30*lid;
     base+=vec3(.046,.031,.017)*irisLight*(1.-lid);
     rough=.236;
    }
   }
  }else if(wood||fur){
   // Axle, wheel, shaft and horse coat use bind-space grain. Motion in
   // world space does not drag the texture through the surface.
   vec2 frame=abs(n.y)>.72?local.xz:abs(n.x)>.67?local.yz:local.xy;
   vec2 q=frame*(wood?vec2(1.87,.68):vec2(4.1,1.26));
   vec2 dx=.494*dFdx(q),dy=.494*dFdy(q);
   vec2 u=tileCoord(fract(q),wood?vec2(0.):vec2(1.,0.));
   colorMap=wood?textureGrad(worldTint,u,dx,dy):textureGrad(detailTint,u,dx,dy);
   normalMap=wood?textureGrad(worldNormal,u,dx,dy):textureGrad(detailNormal,u,dx,dy);
   base*=1.+(colorMap.rgb-.5)*(wood?1.26:.74);
   n=basisNormal(n,q,normalMap.xy,wood?.27:.195);
   rough=wood?.67:.47;
  }else if(hair||fabric||metal){
   vec2 plane=local.xy+vec2(.39,.22)*local.z;
   if(abs(n.y)>.73)plane=local.xz+vec2(.16,.26)*local.y;
   vec2 U=hair&&onChart?surfaceUV*vec2(2.8,1.):plane*(hair?vec2(6.2,4.1):vec2(9.,8.7));
   if(hair&&onChart){
    U.x+=.0026*(field(vec2(U.x*18.+randomKey*13.,U.y*2.45))-.5);
   }
   vec2 coords=tileCoord(fract(U+vec2(randomKey,.55*randomKey)),hair?vec2(1.,0.):vec2(0.,0.));
   float prefilter=metal?1.:hair?1.21:1.31;
   vec2 dx=.494*prefilter*dFdx(U),dy=.494*prefilter*dFdy(U);
   if(hair&&onChart)strandWidth=abs(dFdx(U.x))+abs(dFdy(U.x));
   colorMap=textureGrad(detailTint,coords,dx,dy);
   normalMap=textureGrad(detailNormal,coords,dx,dy);
   float attenuation=1.-smoothstep(2.,9.,d);
   if(hair&&onChart){
    float root=smoothstep(.008,.12,surfaceUV.y);
    float fit=1.-smoothstep(.31,.7,367.*strandWidth);
    fibreMask=(.48+.52*root)*(.43+.57*colorMap.a);
    attenuation*=.66+.34*fit;
   }
   base*=1.+(colorMap.rgb-.5)*attenuation*(hair?1.29:metal?.23:1.41);
   if(!metal)n=basisNormal(n,U,normalMap.xy,(hair?.31:silk?.3:.49)*attenuation);
   ao=mix(1.,normalMap.a,attenuation*.72);
   if(!silk&&!metal)rough=normalMap.b;
   if(realReady>.5&&fabric){
    // The same bind coordinates travel with a walking or seated actor.
    // The plain, dark shoe upper is the only unlabelled leather surface.
    // Keep the sheen and embroidered pattern of silk, even at close range.
    bool leather=!silk&&local.y<.117&&abs(local.x)<.19&&base.r<.48;
    vec2 weave=plane*(leather?vec2(3.7,3.2):vec2(3.65,4.08))+vec2(randomKey,.55*randomKey);
    float tile=leather?5.:4.;
    vec3 dyed=realColor(weave,tile,true).rgb;
    vec4 relief=realRelief(weave,tile,true);
    float footprint=max(length(dFdx(weave)),length(dFdy(weave)));
    float blend=attenuation*(1.-smoothstep(.017,.072,footprint))*(silk?.31:1.);
    // The two scans have different mean slope, roughness and AO. Apply
    // only local variation on top of the original cloth response.
    vec2 slope=relief.xy+(leather?vec2(.0614,.0597):vec2(.002,.0017));
    base*=clamp(1.+(dyed-.502)*(leather?1.22:2.07)*blend,.74,1.25);
    n=realMaterialNormal(n,P,weave,slope,(leather?.66:1.03)*blend);
    rough+=blend*(relief.b-(leather?.6413:.7163))*.74;
    ao*=clamp(1.+blend*(relief.a-(leather?.3675:.7726))*.29,.89,1.045);
   }
   if(hair&&onChart){
    rough=max(.432,rough)+.091*(1.-fibreMask);
    gloss*=.53+.21*fibreMask;
   }
   if(silk||fabric){
    // Repeating lozenge brocade with concentric flower petals. Dye and
    // stitch contrast depend on the person rather than world coordinates.
    vec2 q=(local.xy+vec2(.13,.4)*local.z)*vec2(10.,9.);
    q.x+=.5*mod(floor(q.y),2.);
    vec2 c=fract(q)-.5;
    float diamond=abs(c.x)+abs(c.y);
    float border=gauss(diamond-.432,.018)+.6*gauss(diamond-.384,.013);
    float petal=gauss(length(c)-(.176+.044*cos(atan(c.y,c.x)*6.)),.019);
    float thread=clamp((border+petal)*.95,0.,1.)*(1.-smoothstep(.85,3.8,d));
    base=mix(base,base*vec3(1.19,1.15,1.09)+vec3(.05,.031,.009),thread*(silk?.47:.1));
   }
  }
 }
 // The narrow hairs of the brow and lashes do not share the lacquer-
 // like highlight of a whole lock of hair. Keep the sclera in shadow.
 if(hair&&!onChart){rough=max(rough,.62);gloss*=.49;}
 if(hair&&phenotype.w<1.5){
  float salt=smoothstep(.43,.99,maturity);
  float silver=.28+.72*smoothstep(.35,.81,field(local.xy*vec2(715.,21.)+randomKey));
  base=mix(base,vec3(.65,.635,.59),salt*silver*.73);
 }
 if(eyeBall&&!onChart){
  float k=1.-smoothstep(.82,.925,C.r);
  base*=1.-.11*k;gloss*=1.-.59*k;rough+=.22*k;
 }
 rough=clamp(rough-moisture.x*.032,.13,.94);
 base=clamp(base,vec3(.017),vec3(.995));
 float nv=saturate(dot(n,e)),nl=dot(n,sun);
 float edge=fifth(1.-nv),dusk=weather.y;
 float detailShade=speakerVisibility(max(0.,nl));
 // The 56 m shadow catches walls and eaves. Sub-centimetre self
 // occlusion comes from the separate head-local map.
 float shadow=category>1.5?min(mix(skin?.47:.19,1.,farShadow),detailShade):farShadow;
 if(skin&&category>1.5)shadow=.27+.73*shadow;
 vec3 albedo=pow(base,vec3(2.2));
 float day=weather.x,indoors=weather.w;
 float hemi=.46+.54*saturate(n.y*.68+.45);
 vec3 bounce=vec3(.14,.085,.056)*(.49-.38*n.y)*day;
 vec3 ambient=mix(vec3(.032,.057,.126),vec3(.331,.387,.49),day)*hemi+bounce;
 ambient*=1.-.24*indoors;
 vec3 sunlight=mix(vec3(.054,.11,.205),mix(vec3(1.,.875,.687),vec3(1.18,.503,.203),dusk),day);
 sunlight*=1.-.751*moisture.x-.20*moisture.y;
 vec3 f0=metal?mix(vec3(.1),albedo,.63):gloss;
 vec3 result=albedo*ambient*ao;
 if(skin||lip){
  // Channel-dependent wrap approximates superficial and deeper scattering.
  // Soft red transmission is limited to a thin rim at backlit silhouettes.
  vec3 wrap=vec3(.354,.195,.138);
  vec3 diff=clamp((nl+wrap)/(1.+wrap),0.,1.);
  vec3 warmth=vec3(.145,.059,.032)*(1.-smoothstep(-.3,.5,nl))*(.5+.5*day);
  result+=albedo*(diff*sunlight*mix(.075,1.,shadow)+warmth*ao);
  if(skin&&onChart&&category>1.5){
   // Thin skin scatters the warm part of backlight preferentially.
   vec2 mm=surfaceUV*vec2(190.,277.)-vec2(95.,15.);
   float nose=gauss2(vec2(abs(mm.x)-8.,mm.y-74.),vec2(11.,9.));
   float thin=gauss2(vec2(abs(mm.x)-29.,mm.y-111.),vec2(16.,10.));
   float wrapMask=clamp(.123+nose*.61+thin*.48,0.,1.);
   result+=albedo*sunlight*wrapMask*vec3(.089,.018,.006)*(.35+.65*shadow)*(1.-smoothstep(.01,.62,nl));
   float peach=pow(clamp(1.-nv,0.,1.),3.1)*max(.0,dot(N0,normalize(e+sun)));
   result+=vec3(.174,.117,.071)*peach*(.31+.69*day);
  }
  result+=sunlight*shadow*(ggx(n,e,sun,rough,f0)*.49+ggx(n,e,sun,.29,f0)*.14);
  result+=vec3(.091,.026,.012)*edge*max(0.,-nl)*day;
 }else{
  result+=sunlight*shadow*(albedo*max(0.,nl)+ggx(n,e,sun,rough,f0)*(eyeBall?.44:metal?.78:.65));
 }
 if(hair||silk||fur){
  float strip=pow(max(0.,dot(n,normalize(e+vec3(-.12,.69,.11)))),hair?29.:19.);
  float fuzz=pow(1.-nv,2.7);
  result+=vec3(.14,.14,.159)*(.22+.78*day)*(strip*(hair?.162:.15)+fuzz*(hair?.248:.21))*fibreMask*(hair&&!onChart?.28:1.);
 }
 if(category>1.5){
  // A large, soft sky fill models light reflected from the street in front
  // of the player. Preserve relief instead of brightening all angles equally.
  vec3 soft=normalize(.71*e-.66*rightV+.61*upV);
  vec3 rim=normalize(-.34*e+.78*rightV+.53*upV);
  // Broad sky reflection and warm bounce from the sunlit paving.
  float rimLight=smoothstep(.05,.91,dot(N0,rim))*(1.-.28*weather.w);
  float sideFill=clamp(.54+.46*dot(N0,normalize(.61*e-.82*rightV)),0.,1.);
  if(skin||lip){
   result*=.75+.30*sideFill;
   result+=albedo*vec3(.105,.087,.071)*rimLight*day*ao;
   result+=albedo*vec3(.078,.029,.012)*max(0.,dot(n,-upV))*(.29+.71*day);
  }
  float facing=max(0.,dot(n,soft));
  if(skin&&onChart){
   vec2 mm=surfaceUV*vec2(190.,277.)-vec2(95.,15.);
   // Wider shadows from the brow and cheekbones boost facial depth in
   // indirect light without painting a black line in each eyelid fold.
   float hollow=gauss2(vec2(abs(mm.x)-33.,mm.y-113.),vec2(19.,11.));
   float underside=gauss2(vec2(abs(mm.x)-8.,mm.y-66.),vec2(8.,3.8));
   float lowerLip=gauss2(vec2(mm.x,mm.y-34.),vec2(13.,3.5));
   float side=gauss2(vec2(abs(mm.x)-57.,mm.y-54.),vec2(22.,24.));
   float aoFace=.164*hollow+.214*underside+.127*lowerLip+.107*side;
   result*=1.-aoFace;ao*=1.-aoFace;
  }
  float eyeFill=eyeBall&&!onChart?.46:1.;
  result+=albedo*mix(vec3(.136,.148,.198),vec3(.271,.236,.202),day)*(.105+.895*facing)*ao*eyeFill;
  if(hair&&onChart){
   float reflection=pow(max(0.,dot(N0,normalize(e+rim))),31.);
   result+=vec3(.024,.022,.020)*reflection*(.4+.6*day)*fibreMask;
  }
  if(skin||lip)result+=ggx(n,e,soft,max(.35,rough),gloss)*(.138+.16*day);
  if(eyeBall&&onChart){
   // Corneal reflection follows the key and the observer as the face
   // turns. Highlights live on the tear film, above iris pigmentation.
   vec2 source=vec2(dot(sun,rightV),dot(sun,upV));
   vec2 tilt=vec2(dot(N0,rightV),dot(N0,upV));
   vec2 spot=surfaceUV-vec2(.381,.638)-source*.059+tilt*.093;
   float keyLight=gauss2(spot,vec2(.061,.068));
   float edgeLight=gauss2(spot-vec2(.253,-.218),vec2(.049,.027));
   float skyBand=gauss2(spot-vec2(.069,.033),vec2(.184,.037));
   float glint=keyLight+.127*edgeLight+.073*skyBand;
   result+=vec3(.943,.939,.88)*glint*(.44+.56*day);
  }
 }
 for(int j=0;j<7;j++){
  if(j>=lightCount)break;
  vec3 v=lamps[j].xyz-P;float d2=dot(v,v);if(d2>58.)continue;
  v*=inversesqrt(.002+d2);
  float flicker=.958+.026*sin(11.*skyTime+float(j)*2.)+.016*sin(6.8*skyTime);
  vec3 radiance=vec3(1.,.425,.134)*lamps[j].w*flicker*max(0.,1.-d2/58.)/(.81+.342*d2);
  float lambert=max(0.,dot(n,v));
  result+=radiance*(albedo*(.185+.845*lambert)+ggx(n,e,v,rough,f0)*(eyeBall?.162:.46))*ao;
 }
 if(C.r>.995&&C.g>.62&&C.b<.47)result+=vec3(.941,.414,.089);
 if(moonlit>.5&&category>1.5){
  float blue=smoothstep(-.28,.9,dot(n,normalize(.14*e+.92*rightV+.62*upV)));
  result+=albedo*vec3(.098,.15,.237)*blue+vec3(.104,.186,.294)*blue*pow(1.-nv,2.5);
 }
 vec3 mapped=result/(1.+.263*result);
 return pow(max(vec3(.0001),mapped*1.152),vec3(.454545));
}
// Read the authored colour before applying any noise or lighting. Ground,
// upright plaster and straight-cut timber have different eligibility rules.
// ES fragment integers otherwise default to mediump on some GPUs.
const highp uint sceneKeys[256]=uint[256](${scenePalette});
int sceneTag(highp uint key){
 highp uint sampleKey=sceneKeys[((key^(key>>11u))*0xf0aee55fu)>>24u];
 return (sampleKey&0xffffffu)==key?int(sampleKey>>24u):0;
}
float sceneTile(vec3 n,vec3 raw,float y){
 highp uvec3 c=uvec3(floor(clamp(raw,0.,1.)*255.+.5));
 highp uint rgb=(c.r<<16u)|(c.g<<8u)|c.b;
 int tag=sceneTag(rgb);
 if(tag==9&&max(max(abs(n.x),abs(n.z)),abs(n.y))>.973)return 0.;
 // Seeded brightness variations preserve the two channel differences.
 int shade=sceneTag(((c.r-c.g)<<8u)|(c.g-c.b));
 if(n.y>.84&&y<.19&&y>-.08){
  if(tag==1||shade==10&&abs(y-.045)<.003)return 0.;
  if(tag==4)return 3.;
  if(tag==3)return 2.;
  if(tag==7||shade==11&&c.r>=150u&&c.r<193u)return 6.;
 }
 // The cream lamp panel and one bolt of silk in the market have the
 // same channel differences as plaster but need to keep their own finish.
 if(abs(n.y)<.22&&(tag==2||shade==12&&c.r>=157u)&&rgb!=0xf4dca3u&&rgb!=0xdcc290u)return 1.;
 return -1.;
}
vec3 sceneMaterial(inout vec3 n,vec3 C0,vec2 uv,float d,out float rough){
 vec3 base=C0;
 rough=-1.;
 if(realReady>.5&&category> -1.5){
  float id=sceneTile(n,C,P.y);
  if(id>=0.){
   bool plank=id==0.,plaster=id==1.,dirt=id==2.,grass=id==3.;
   // Longitudinal details run along uprights, across bridges and down
   // floorboards. Projection is world-locked, including the distant city.
   vec2 q=plank?(abs(n.y)>.67?uv:uv.yx)*vec2(.55,.605):
          uv*(grass?.49:dirt?.53:plaster?.82:.34);
   vec3 tint=realColor(q,id,true).rgb-.502;
   vec4 detail=realRelief(q,id,true);
   float fade=1.-smoothstep(12.,41.,d);
   float footprint=max(length(dFdx(q)),length(dFdy(q)));
   fade*=1.-smoothstep(.024,.102,footprint);
   float luma=dot(tint,vec3(.2126,.7152,.0722));
   float gain=plank?(C.r>C.g*1.95?.56:.90):plaster?2.9:grass?1.15:dirt?1.63:1.43;
   base*=clamp(1.+mix(vec3(luma),tint,plank?.38:grass?.47:.69)*gain*fade,.57,1.32);
   vec2 slope=detail.xy+(plank?vec2(.0903,.081):vec2(.002));
   n=realMaterialNormal(n,P,q,slope,(plank?.53:plaster?.75:grass?.50:.83)*fade);
   rough=mix(.78,clamp(detail.b,.31,.97),fade);
   float contact=(detail.a-(grass?.74:plank?.93:dirt?.90:.95))*.53;
   return base*clamp(1.+contact*fade,.77,1.07);
  }
 }
 bool timber=C0.r>C0.g*1.19&&C0.b<C0.r*.76&&C0.r<.8;
 bool fieldGrass=C0.g>=C0.r&&C0.g>C0.b*1.17;
 bool floorStone=n.y>.69&&P.y<.58&&!fieldGrass&&!(timber&&P.y>.035);
 vec2 tile=fieldGrass?vec2(1.,1.):floorStone?vec2(0.,1.):timber?vec2(0.,0.):vec2(1.,0.);
 if(timber&&abs(n.y)>.67)uv=uv.yx;
 vec2 U=uv*(fieldGrass?.66:timber?.782:floorStone?.68:.87);
 vec2 coords=tileCoord(fract(U),tile);
 vec2 dx=.494*dFdx(U),dy=.494*dFdy(U);
 vec4 tint=textureGrad(worldTint,coords,dx,dy),dome=textureGrad(worldNormal,coords,dx,dy);
 float fade=1.-smoothstep(12.,41.,d);
 base*=1.+(tint.rgb-.5)*fade*(timber?.86:1.24);
 n=basisNormal(n,U,dome.xy,(timber?.26:.51)*fade);
 return base*mix(1.,dome.a,fade*.66);
}
`;
