'use strict';
// Solar direction and atmospheric colours are shared by the shadow, sky and surface passes.
function skyState(hour,day=0){
 const t=PI*(hour-6)/12,season=.17*sin(day/360*TAU);
 const sunUp=sin(t)*.9+season*.55;
 const mix=clamp((sunUp+.17)/.38,0,1);
 const daylight=mix*mix*(3-2*mix);
 const angle=sunUp<-.08?-1:1;
 const source=unit([cos(t)*angle,max(.105,abs(sunUp)),sin(t)*.53*angle-season]);
 return {source,daylight,twilight:clamp(1-abs(sunUp)/.55,0,1),altitude:sunUp}
}
const atmosphereGLSL=`
uniform vec3 sun;
uniform vec4 weather; // day fraction, low sun warmth, altitude, interior
uniform float skyTime;
uniform vec2 moisture; // wetness, atmospheric extinction

float hash2(vec2 p){
  vec3 b=fract(p.xyx*vec3(.1031,.1030,.0973));
  b+=dot(b,b.yzx+33.33);
  return fract((b.x+b.y)*b.z);
}
float field(vec2 uv){
 vec2 f=fract(uv),i=floor(uv); f=f*f*(3.-2.*f);
 return mix(mix(hash2(i),hash2(i+vec2(1,0)),f.x),mix(hash2(i+vec2(0,1)),hash2(i+1.),f.x),f.y);
}
vec3 horizon(){
 vec3 c=mix(vec3(.092,.144,.226),vec3(.96,.901,.776),weather.x);
 c=mix(c,vec3(1.,.58,.315),weather.y*.74*weather.x);
 vec3 humid=mix(vec3(.125,.191,.26),vec3(.767,.805,.804),weather.x);
 return mix(c,humid,moisture.y*.93);
}
vec3 air(vec3 ray){
 float t=clamp(ray.y,0.,1.),y=pow(min(1.,t*1.61),.63);
 vec3 c=mix(horizon(),mix(vec3(.018,.039,.099),vec3(.185,.478,.701),weather.x),y);
 float q=max(0.,dot(ray,sun));
 vec3 glow=mix(vec3(.43,.6,1.),mix(vec3(1.,.863,.58),vec3(1.,.446,.136),weather.y),weather.x);
 return c+glow*(.16*pow(q,5.)+.19*pow(q,44.)+.264*pow(q,290.));
}`;
const skyFragment=atmosphereGLSL+`
in vec2 uv;
out vec4 frag;
uniform vec3 rightV,upV,front;
uniform float aspect,focal;
void main(){
 vec3 ray=normalize(front*focal+rightV*uv.x*aspect+upV*uv.y);
 float t=max(0.,ray.y),s=max(0.,dot(ray,sun));
 vec3 col=air(ray);
 // Drift the cloud deck in world space. Thin, warm light catches its upper edge.
 vec2 p=ray.xz/(.145+t)*vec2(1.7,2.4)+vec2(skyTime*.011,skyTime*.004);
 float c=field(p)*.54+field(p*2.1+11.8)*.28+field(p*4.55)*.13+field(p*9.17)*.05;
 float layer=smoothstep(.455,.726,c)*smoothstep(.04,.3,t);
 vec3 cloud=mix(vec3(.11,.146,.236),mix(vec3(1.,.966,.886),vec3(1.,.689,.439),weather.y),weather.x);
 float border=smoothstep(.445,.58,c)*(1.-smoothstep(.58,.68,c));
 vec2 stars=ray.xz/(.4+t)*641.;
 float st=hash2(floor(stars)),pt=length(fract(stars)-.5);
 col+=step(.9975,st)*(1.-smoothstep(.1,.47,pt))*smoothstep(.02,.29,t)*(1.-weather.x);
 col+=mix(vec3(.71,.84,1.),vec3(1.,.87,.53),weather.x)*smoothstep(.99946,.99958,s)*smoothstep(-.08,.04,abs(weather.z));
 col=mix(col,cloud*(.93-.19*c+.15*border),layer*.79);
 vec3 overcast=mix(horizon(),cloud*.805,smoothstep(.0,.45,t))*(.85+.19*c);
 col=mix(col,overcast,min(.96,.75*moisture.x+.63*moisture.y));
 frag=vec4(col,1.);
}`;
