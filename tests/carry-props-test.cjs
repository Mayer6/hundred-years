'use strict';
// Small deterministic prop and pose checks. No worker or WebGL required.
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
const src=n=>fs.readFileSync(path.join(__dirname,'..','src',n+'.js'),'utf8');
const props=src('characters/carry-props');
const {Geometry,buildResidentProp,residentPropTransform,residentPropPose,residentPropAllowed,humanPose}=
  Function(['core/math','graphics/geometry','characters/crowd','characters/traits','characters/coiffure','characters/armour','characters/humans']
    .map(src).join('\n')+'\n'+props+'\nreturn {Geometry,buildResidentProp,residentPropTransform,residentPropPose,residentPropAllowed,humanPose}')();
const jobs=['merchant','farmer','scholar','guard','weaver','healer','child','sailor','monk'];
const kinds=['umbrella','lantern'];
const near=(a,b,msg)=>assert(Math.abs(a-b)<2e-6,msg+' '+a+' / '+b);
let meshes=0,frames=0,minLamp=10,minPole=10,minHead=10,minTool=10;
const peak={umbrella:0,lantern:0};
for(const kind of kinds)for(const era of ['shang','qin','han','tang','song','ming','myth','custom']){
  const job=kind==='umbrella'?'weaver':era==='tang'?'guard':'merchant',g=new Geometry(9);
  const uv=[.5,.1,.5,.2,.55,.3];g.material=1;g.bone=7;g.uvFace=uv;
  buildResidentProp(g,kind,job,era,87654);
  assert.equal(g.uvFace,uv);assert.equal(g.material,1);assert.equal(g.bone,7);
  assert(g.data.length%27===0&&g.data.length>500*27);
  assert(g.types.length===g.data.length/9);assert(!g.bones);assert(!g.uvs);
  peak[kind]=Math.max(peak[kind],g.data.length/27);
  assert(peak[kind]<3000);
  let bright=0,contact=1,highest=-2,lowest=2;
  for(let i=0;i<g.data.length;i+=9){
    const [x,y,z,nx,ny,nz,r,gr,b]=g.data.slice(i,i+9);
    assert(Number.isFinite(x+y+z+nx+ny+nz+r+gr+b));
    near(Math.hypot(nx,ny,nz),1,'degenerate triangle');
    assert([0,5,6].includes(g.types[i/9]));
    assert([r,gr,b].every(c=>c>=0&&c<=1));
    if(r>.995&&gr>.62&&b<.47)bright++;
    contact=Math.min(contact,Math.hypot(x,y,z));
    highest=Math.max(highest,y);lowest=Math.min(lowest,y);
  }
  if(kind==='lantern'){
    assert(bright>60);assert(highest<.03&&lowest>-.54&&lowest<-.4);
  }else{
    assert(!bright);assert(highest>.921&&lowest>-.145&&lowest<-.1);
  }
  assert(contact<.071,'no pole or grip near the origin');
  meshes++;
}
const point=(m,j,x,y,z)=>{
  const h=m[240],b=m[241];
  return [0,1,2].map(i=>{const q=16*j+i;return m[q]*x*h*b+m[q+4]*y*h+m[q+8]*z*h+m[q+12]});
};
const rotate=(f,p)=>[f.x+p[0]*Math.cos(f.rot)+p[2]*Math.sin(f.rot),f.y+p[1],
  f.z+p[2]*Math.cos(f.rot)-p[0]*Math.sin(f.rot)];
const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]);
for(const [index,job] of jobs.entries())for(const kind of kinds){
  for(const action of ['run','point','give','bow','wave','cower','rest','work','talk','help'])
    assert(!residentPropAllowed(kind,job,action));
  if(!residentPropAllowed(kind,job)){
    assert(job==='farmer'||job==='child'||job==='guard'&&kind==='umbrella');
    assert.equal(residentPropTransform({},null,kind,job),null);continue;
  }
  const side=job==='guard'?-1:1,hand=side>0?6:5;
  for(const action of ['idle','walk',...(job==='guard'?['guard']:[])])for(let k=0;k<10;k++){
    const time=k*.337,phase=k*Math.PI/5,seed=618729+index*1327+k;
    const m=humanPose(job,seed,action,time,phase,.81*Math.sin(k*.912));
    const before=m.slice(),f={x:13.2,y:.073,z:-18.7,rot:phase-.337};
    assert.equal(residentPropPose(m,kind,job,time,phase),m);
    assert(m.every(Number.isFinite));
    for(let b of [1,2,7,8,9,10,11,12,13,14,15,side>0?3:4,side>0?5:6])
      assert.deepEqual(m.slice(16*b,16*b+16),before.slice(16*b,16*b+16),'body or original tool moved');
    const pivot=[side*.291,1.056,.008];
    near(distance(point(m,hand-2,...pivot),point(m,hand,...pivot)),0,'elbow detached');
    near(distance(point(m,1,side*.207,1.27,0),point(m,hand-2,side*.207,1.27,0)),0,'shoulder detached');
    const p=point(m,hand,side*.278,.769,.042),w=rotate(f,p),h=m[240];
    const r=residentPropTransform(f,m,kind,job);
    near(distance(w,[r.x,r.y,r.z]),0,'world grip displaced after yaw');
    near(r.scale,h,'incorrect scale');near(r.rot,f.rot,'rotated twice');
    const handMid=point(m,hand,side*.294,.785,.04);
    assert(distance(handMid,p)<.028*h,'outside hand');
    const face=point(m,2,0,1.561,.034),hat=point(m,2,0,1.758,-.028);
    const tool=job==='guard'?point(m,14,.333,.953,.184):point(m,14,-.272,.78,.079);
    minTool=Math.min(minTool,distance(tool,p));
    if(kind==='umbrella'){
      assert.equal(r.light,undefined);
      // Require the head and hair ornament to fit underneath the fluted
      // roof. Sample both ends of the pin and the crown, with margin.
      const radius=.575*h;
      for(const x of [-.143,0,.143]){
        const vertex=point(m,2,x,1.758,-.028);
        const d=Math.hypot(vertex[0]-(p[0]-.128*h),vertex[2]-(p[2]-.203*h))/radius;
        assert(d<.93,'head outside the shade');
        const clearance=p[1]+(.887-.053*d-.146*d*d)*h-vertex[1];
        minHead=Math.min(minHead,clearance);
      }
      for(const sample of [face,hat,point(m,2,0,1.44,.007)]){
        const t=(sample[1]-p[1])/(.887*h);
        minPole=Math.min(minPole,Math.hypot(sample[0]-p[0]+.128*h*t,sample[2]-p[2]+.203*h*t));
      }
      assert(p[1]/h>1.08);
    }else{
      near(r.light[0],r.x,'lamp x');near(r.light[1],r.y-.284*h,'lamp centre');near(r.light[2],r.z,'lamp z');
      assert(r.light[3]>.55&&r.light[3]<2&&r.light[4]===true);
      minLamp=Math.min(minLamp,p[1]-.512*h);
      const mid=point(m,13,0,.72,0);
      assert(Math.hypot(p[0]-mid[0],p[2]-mid[2])>.325*h,'lantern entered robe');
    }
    frames++;
  }
}
assert(minPole>.146,'shaft too close to face '+minPole);
assert(minHead>.102,'canopy too close to hat '+minHead);
assert(minLamp>.305,'tassel beneath ground '+minLamp);
assert(minTool>.28,'existing tool occluded '+minTool);
console.log('PASS',{meshes,frames,peak,minPole,minHead,minLamp,minTool});
