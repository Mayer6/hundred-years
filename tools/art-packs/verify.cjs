'use strict';
// Strict, limited GLB interchange profile, not a general glTF loader. This
// checks actual file bytes, geometry, skin/animation and authoritative anchors.
// Artistic acceptance is never inferred from measurements or contributor claims.
const fs=require('node:fs'),path=require('node:path'),{createHash}=require('node:crypto');
const {hash}=require('../../server/art-target.cjs');
const fail=(ok,m)=>{if(!ok)throw Error(m)};
const digest=b=>createHash('sha256').update(b).digest('hex');
const SHA=/^[a-f0-9]{64}$/;
const int=(x,a,b)=>Number.isSafeInteger(x)&&x>=a&&x<=b;
const num=x=>typeof x==='number'&&Number.isFinite(x);
const object=x=>x&&typeof x==='object'&&!Array.isArray(x);
const keys=(x,ks)=>object(x)&&Object.keys(x).length===ks.length&&ks.every(k=>Object.hasOwn(x,k));
const allowedLicenses=new Set(['CC0-1.0','CC-BY-4.0','CC-BY-SA-4.0','MIT','Apache-2.0','project-original']);
const styles=['q','real'],labels={q:'Q版',real:'真人写实'};
const bones=['hips','spine','head','leftUpperArm','rightUpperArm','leftLowerArm','rightLowerArm','leftHand','rightHand','leftUpperLeg','rightUpperLeg','leftLowerLeg','rightLowerLeg','leftFoot','rightFoot'];
const clips=['idle','walk','turn','talk'];
const dims={SCALAR:1,VEC2:2,VEC3:3,VEC4:4,MAT4:16},components={5120:1,5121:1,5122:2,5123:2,5125:4,5126:4};
function localFile(dir,name,max){
 fail(typeof name==='string'&&/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,95}$/.test(name),'asset filename must be a plain local basename');
 const f=path.join(dir,name),fd=fs.openSync(f,fs.constants.O_RDONLY|(fs.constants.O_NOFOLLOW??0));try{const st=fs.fstatSync(fd);fail(st.isFile()&&st.size>0&&st.size<=max,'invalid local asset size/type');const b=fs.readFileSync(fd);fail(b.length===st.size,'asset changed during read');return b}finally{fs.closeSync(fd)}
}
function decodeGlb(raw){
 fail(raw.length>=28&&raw.toString('ascii',0,4)==='glTF'&&raw.readUInt32LE(4)===2&&raw.readUInt32LE(8)===raw.length,'invalid GLB header');
 const n=raw.readUInt32LE(12);fail(n>0&&n<=4*1024*1024&&n%4===0&&20+n+8<=raw.length&&raw.toString('ascii',16,20)==='JSON','invalid JSON chunk');
 const j=JSON.parse(raw.toString('utf8',20,20+n)),l=raw.readUInt32LE(20+n);
 fail(l%4===0&&28+n+l===raw.length&&raw.toString('ascii',24+n,28+n)==='BIN\0','one embedded BIN chunk required');
 fail(j.asset?.version==='2.0'&&!j.extensionsRequired?.length&&!j.extensionsUsed?.length,'unsupported GLB extensions/version');
 function inspect(v){if(!v||typeof v!=='object')return;for(const [k,z] of Object.entries(v)){fail(k!=='uri'&&k!=='extensions','external resources and extensions forbidden');inspect(z)}}inspect(j);
 const bin=raw.subarray(28+n);fail(j.buffers?.length===1&&int(j.buffers[0].byteLength,1,bin.length)&&bin.length-j.buffers[0].byteLength<=3,'invalid embedded buffer');
 for(const v of j.bufferViews??[])fail(v.buffer===0&&int(v.byteOffset??0,0,bin.length)&&int(v.byteLength,1,bin.length)&&(v.byteOffset??0)+v.byteLength<=j.buffers[0].byteLength,'buffer view out of range');
 const cache=new Map();let decodedValues=0;
 function read(i,type,componentsAllowed,normal=false){
  fail(int(i,0,(j.accessors?.length??0)-1),'accessor index invalid');const a=j.accessors[i],v=j.bufferViews?.[a.bufferView],d=dims[a.type],bytes=components[a.componentType];
  fail(a.type===type&&componentsAllowed.includes(a.componentType)&&v&&int(a.count,1,1500000)&&!a.sparse&&d&&bytes,'unsupported accessor');
  fail(!a.normalized||normal&&[5121,5123].includes(a.componentType),'unsupported normalized data');
  const step=v.byteStride??d*bytes,start=(v.byteOffset??0)+(a.byteOffset??0);
  fail(int(a.byteOffset??0,0,v.byteLength)&&int(step,d*bytes,252)&&step%bytes===0&&start%bytes===0&&(a.byteOffset??0)+(a.count-1)*step+d*bytes<=v.byteLength,'accessor range/stride invalid');
  if(cache.has(i))return cache.get(i);
  decodedValues+=a.count*d;fail(decodedValues<=12000000,'decoded accessor budget exceeded');
  const values=new Float64Array(a.count*d);
  for(let k=0;k<a.count;k++)for(let c=0;c<d;c++){
   const off=start+k*step+c*bytes;
   const x=a.componentType===5126?bin.readFloatLE(off):a.componentType===5125?bin.readUInt32LE(off):a.componentType===5123?bin.readUInt16LE(off):a.componentType===5121?bin.readUInt8(off):a.componentType===5122?bin.readInt16LE(off):bin.readInt8(off);
   fail(num(x),'nonfinite accessor value');values[k*d+c]=a.normalized?x/(a.componentType===5121?255:65535):x;
  }
  const result={values,count:a.count,components:d};cache.set(i,result);return result;
 }
 const nodes=j.nodes??[],scene=j.scenes?.[j.scene??0];fail(scene&&Array.isArray(scene.nodes)&&nodes.length<=2048,'invalid scene');
 const roots=new Set(scene.nodes),seen=new Set(),parents=new Map();
 function visit(i,p){fail(int(i,0,nodes.length-1)&&!seen.has(i),'cyclic or shared node');seen.add(i);if(p!==null)parents.set(i,p);for(const c of nodes[i].children??[])visit(c,i)}
 for(const i of roots)visit(i,null);
 fail(seen.size===nodes.length&&roots.size===scene.nodes.length,'orphan/duplicate scene node');
 function point(name){
  const n=nodes.filter(x=>x.name===name);fail(n.length===1&&roots.has(nodes.indexOf(n[0]))&&n[0].mesh===undefined&&n[0].skin===undefined&&!n[0].matrix&&Array.isArray(n[0].translation)&&n[0].translation.length===3&&n[0].translation.every(num),'anchor missing or not root-local: '+name);return n[0].translation;
 }
 function identity(n){return !n.matrix&&(!n.translation||JSON.stringify(n.translation)==='[0,0,0]')&&(!n.rotation||JSON.stringify(n.rotation)==='[0,0,0,1]')&&(!n.scale||JSON.stringify(n.scale)==='[1,1,1]')}
 return {j,bin,nodes,roots,parents,read,point,identity};
}
// This project requires the neutral mesh and its default skeleton to
// describe the same bind pose in root-local metres. glTF applications may
// intentionally use other default poses, but those are not our profile.
// Compose every ancestor, including non-joint intermediates. glTF uses
// column-major matrices and local T*R*S, so worldJoint*inverseBind must be I.
const I=Object.freeze([1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]);
function mul(a,b){
 const out=new Float64Array(16);
 for(let c=0;c<4;c++)for(let r=0;r<4;r++)for(let k=0;k<4;k++)out[c*4+r]+=a[k*4+r]*b[c*4+k];
 return out
}
function localMatrix(n){
 const vector=(x,d)=>{fail(Array.isArray(x)&&x.length===d&&x.every(num),'invalid joint transform');return x};
 if(n.matrix!==undefined){
  fail(n.translation===undefined&&n.rotation===undefined&&n.scale===undefined,'joint matrix conflicts with TRS');
  const m=vector(n.matrix,16);fail(m[3]===0&&m[7]===0&&m[11]===0&&m[15]===1,'joint matrix must be affine');return m
 }
 const t=vector(n.translation??[0,0,0],3),q=vector(n.rotation??[0,0,0,1],4),s=vector(n.scale??[1,1,1],3);
 fail(Math.abs(Math.hypot(...q)-1)<=1e-4&&s.every(x=>Math.abs(x)>1e-9),'invalid joint rest rotation/scale');
 const [x,y,z,w]=q,[a,b,c]=s;
 return [(1-2*(y*y+z*z))*a,2*(x*y+z*w)*a,2*(x*z-y*w)*a,0,
  2*(x*y-z*w)*b,(1-2*(x*x+z*z))*b,2*(y*z+x*w)*b,0,
  2*(x*z+y*w)*c,2*(y*z-x*w)*c,(1-2*(x*x+y*y))*c,0,t[0],t[1],t[2],1]
}
function checkBind(decoded,skin){
 const {nodes,parents,read}=decoded;
 fail(skin&&Array.isArray(skin.joints)&&skin.joints.length>0&&skin.joints.length<=128&&new Set(skin.joints).size===skin.joints.length&&skin.joints.every(i=>int(i,0,nodes.length-1)),'invalid rest skin joints');
 const ibm=read(skin.inverseBindMatrices,'MAT4',[5126]);fail(ibm.count===skin.joints.length,'skin inverse binds do not match');
 const cache=new Map();
 function world(i){
  if(cache.has(i))return cache.get(i);
  const local=localMatrix(nodes[i]),m=parents.has(i)?mul(world(parents.get(i)),local):local;
  fail(m.every(Number.isFinite),'invalid joint world matrix');cache.set(i,m);return m
 }
 let translationError=0,linearError=0;
 for(const [k,i] of skin.joints.entries()){
  const m=mul(world(i),ibm.values.subarray(16*k,16*k+16));
  fail(m.every(Number.isFinite),'invalid inverse bind result');
  translationError=Math.max(translationError,Math.hypot(m[12],m[13],m[14]));
  for(let j=0;j<16;j++)if(j<12||j===15)linearError=Math.max(linearError,Math.abs(m[j]-I[j]));
 }
 // 0.3 mm in world coordinates / 0.02% linear deviation: float32
 // matrix quantisation is allowed, a stale re-proportioned rig is not.
 fail(translationError<=.0003&&linearError<=.0002,'rest inverse bind mismatch: neutral pose moves geometry');
 return {jointCount:skin.joints.length,translationErrorM:translationError,linearError}
}
function inspectRestBind(raw){
 const d=decodeGlb(raw),skins=new Set(),result=[];
 for(const [i,n] of d.nodes.entries())if(n.mesh!==undefined){
  fail(d.roots.has(i)&&d.identity(n),'mesh must use root-local meter coordinates');
  fail(int(n.skin,0,(d.j.skins?.length??0)-1),'character must have usable skin');
  if(skins.has(n.skin))continue;skins.add(n.skin);result.push(checkBind(d,d.j.skins[n.skin]));
 }
 fail(result.length>0,'no skinned meshes');
 return {skinCount:result.length,skins:result};
}
function inspectAsset(raw,target,style,kind){
 const d=decodeGlb(raw),{j,bin,nodes,roots,parents,read,point,identity}=d;
 const bounds={min:[Infinity,Infinity,Infinity],max:[-Infinity,-Infinity,-Infinity]};
 const usedMeshes=new Set(),usedMaterials=new Set(),usedJoints=new Set(),skinned=kind==='character';let triangles=0,vertexCount=0;
 let commonJoints=null;const checkedSkins=new Map();
 for(const node of nodes){
  if(node.mesh===undefined)continue;
  fail(roots.has(nodes.indexOf(node))&&identity(node),'mesh must use root-local meter coordinates');
  fail(int(node.mesh,0,(j.meshes?.length??0)-1)&&!usedMeshes.has(node.mesh),'invalid or repeated mesh');usedMeshes.add(node.mesh);
  let skin=null;
  if(skinned){skin=j.skins?.[node.skin];fail(skin&&Array.isArray(skin.joints)&&skin.joints.length>=bones.length&&skin.joints.length<=128&&new Set(skin.joints).size===skin.joints.length,'character must have usable skin');
   fail(skin.joints.every(i=>int(i,0,nodes.length-1)&&nodes[i].name),'skin joint missing');
   const names=skin.joints.map(i=>nodes[i].name);fail(new Set(names).size===names.length&&bones.every(n=>names.includes(n)),'missing canonical joint names');
   const parentOf=(child,par)=>{let i=skin.joints[names.indexOf(child)],target=skin.joints[names.indexOf(par)];while(parents.has(i)){i=parents.get(i);if(i===target)return true}return false};
   for(const [child,par] of [['spine','hips'],['head','spine'],['leftUpperArm','spine'],['rightUpperArm','spine'],['leftLowerArm','leftUpperArm'],['rightLowerArm','rightUpperArm'],['leftHand','leftLowerArm'],['rightHand','rightLowerArm'],['leftUpperLeg','hips'],['rightUpperLeg','hips'],['leftLowerLeg','leftUpperLeg'],['rightLowerLeg','rightUpperLeg'],['leftFoot','leftLowerLeg'],['rightFoot','rightLowerLeg']])fail(parentOf(child,par),'canonical joint hierarchy mismatch: '+child);
   if(!checkedSkins.has(node.skin))checkedSkins.set(node.skin,checkBind(d,skin));
   if(commonJoints)fail(JSON.stringify(skin.joints)===JSON.stringify(commonJoints),'one canonical skin required');else commonJoints=skin.joints;
  }else fail(node.skin===undefined,'environment must be static');
  const primitives=j.meshes[node.mesh].primitives;fail(Array.isArray(primitives)&&primitives.length>0&&primitives.length<=64,'invalid primitives');
  for(const p of primitives){
   fail((p.mode??4)===4&&int(p.material,0,(j.materials?.length??0)-1),'triangle material required');usedMaterials.add(p.material);
   const pos=read(p.attributes?.POSITION,'VEC3',[5126]),norm=read(p.attributes?.NORMAL,'VEC3',[5126]),idx=read(p.indices,'SCALAR',[5121,5123,5125]);
   fail(norm.count===pos.count&&idx.count%3===0&&idx.values.every(x=>int(x,0,pos.count-1)),'invalid geometry attributes/indices');
   const uv=read(p.attributes?.TEXCOORD_0,'VEC2',[5126]);fail(uv.count===pos.count,'UV count mismatch');
   triangles+=idx.count/3;vertexCount+=pos.count;fail(triangles<=500000&&vertexCount<=1000000,'asset budget exceeded');
   const referenced=new Set(idx.values);fail(referenced.size===pos.count,'unused vertices forbidden');
   for(let k=0;k<idx.count;k+=3){const i=idx.values[k]*3,j=idx.values[k+1]*3,l=idx.values[k+2]*3;const a=pos.values,bx=a[j]-a[i],by=a[j+1]-a[i+1],bz=a[j+2]-a[i+2],cx=a[l]-a[i],cy=a[l+1]-a[i+1],cz=a[l+2]-a[i+2];fail(Math.hypot(by*cz-bz*cy,bz*cx-bx*cz,bx*cy-by*cx)>1e-9,'degenerate triangle')}
   for(let a=0;a<pos.count;a++){
    for(let c=0;c<3;c++){const x=pos.values[a*3+c];bounds.min[c]=Math.min(bounds.min[c],x);bounds.max[c]=Math.max(bounds.max[c],x)}
    const n=Math.hypot(...norm.values.subarray(a*3,a*3+3));fail(n>=.5&&n<=1.5,'normal length invalid');
   }
   if(skinned){const jo=read(p.attributes.JOINTS_0,'VEC4',[5121,5123]),w=read(p.attributes.WEIGHTS_0,'VEC4',[5126,5121,5123],true);
    fail(jo.count===pos.count&&w.count===pos.count,'skinning count mismatch');
    for(let i=0;i<jo.count;i++){let sum=0;for(let k=0;k<4;k++){const a=i*4+k,u=w.values[a];fail(int(jo.values[a],0,skin.joints.length-1)&&u>=0&&u<=1,'invalid skin weight/joint');sum+=u;if(u>.001)usedJoints.add(skin.joints[jo.values[a]])}fail(Math.abs(sum-1)<=.025,'skin weights must sum to one')}
   }
  }
 }
 fail(triangles>0&&usedMeshes.size===j.meshes?.length,'empty/unused mesh');
 function texture(info){
  fail(info&&int(info.index,0,(j.textures?.length??0)-1),'embedded PBR texture required');
  const t=j.textures[info.index],im=j.images?.[t.source],v=im&&j.bufferViews?.[im.bufferView];fail(v&&['image/png','image/jpeg'].includes(im.mimeType),'embedded PNG/JPEG required');
  const b=bin.subarray(v.byteOffset??0,(v.byteOffset??0)+v.byteLength);fail(b.length>=24&&b.length<=16*1024*1024,'image size invalid');
  if(im.mimeType==='image/png'){fail(b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))&&b.toString('ascii',12,16)==='IHDR'&&int(b.readUInt32BE(16),1,8192)&&int(b.readUInt32BE(20),1,8192),'invalid PNG header')}
  else fail(b[0]===255&&b[1]===216&&b[b.length-2]===255&&b[b.length-1]===217,'invalid JPEG header');
 }
 for(const m of usedMaterials){const mat=j.materials[m];texture(mat.pbrMetallicRoughness?.baseColorTexture);if(style==='real')texture(mat.normalTexture)}
 if(skinned){
  const h=bounds.max[1]-bounds.min[1],goal=target.actor.heightCm/100;fail(Math.abs(bounds.min[1])<=.03&&Math.abs(h-goal)<=.025,'character ground/height does not match world');
  const top=point('hy-head-top'),chin=point('hy-chin');fail([top,chin].every(p=>[0,2].every(c=>p[c]>=bounds.min[c]-.05&&p[c]<=bounds.max[c]+.05)),'head anchors outside mesh');const ratio=h/(top[1]-chin[1]);fail(Math.abs(top[1]-bounds.max[1])<=.05&&chin[1]>bounds.min[1]&&ratio>=(style==='q'?3.5:6.5)&&ratio<=(style==='q'?4.5:8.5),'head/body target mismatch');
  fail(usedJoints.size>=6,'character must actually use multiple joints');
  for(const action of clips){const list=(j.animations??[]).filter(a=>a.name===action);fail(list.length===1,'missing or duplicate clip '+action);const clip=list[0];const varied=new Set();
   for(const ch of clip.channels??[]){const s=clip.samplers?.[ch.sampler],n=ch.target?.node,prop=ch.target?.path;fail(s&&commonJoints.includes(n)&&['translation','rotation','scale'].includes(prop)&&(!s.interpolation||['LINEAR','STEP'].includes(s.interpolation)),'unsupported animation channel');
    const input=read(s.input,'SCALAR',[5126]),out=read(s.output,prop==='rotation'?'VEC4':'VEC3',[5126]);fail(input.count>=2&&input.count===out.count&&input.values[0]>=0&&input.values[input.count-1]<=60,'invalid animation duration');
    for(let i=1;i<input.count;i++)fail(input.values[i]>input.values[i-1],'non-increasing animation time');
    if(prop==='rotation')for(let i=0;i<out.values.length;i+=4)fail(Math.abs(Math.hypot(...out.values.subarray(i,i+4))-1)<.05,'invalid animated quaternion');
    for(let i=out.components;i<out.values.length;i++)if(Math.abs(out.values[i]-out.values[i%out.components])>1e-5)varied.add(nodes[n].name);
   }const required={idle:['spine'],walk:['leftUpperLeg','rightUpperLeg'],turn:['hips'],talk:['head']}[action];fail(required.every(n=>varied.has(n)),'animation lacks meaningful joint motion: '+action);
  }return {triangles,vertexCount,bounds,headBodyRatio:+ratio.toFixed(3),jointCount:commonJoints.length,clips:[...clips],restBind:{translationErrorM:Math.max(...[...checkedSkins.values()].map(x=>x.translationErrorM)),linearError:Math.max(...[...checkedSkins.values()].map(x=>x.linearError))}};
 }else{
  for(const a of target.scene.anchors){const p=point(a.id);fail(Math.abs(p[0]-a.x)<=.01&&Math.abs(p[2]-a.z)<=.01,'scene anchor drift: '+a.id)}
  const b=target.scene.bound;fail(bounds.min[0]<=-b*.9&&bounds.max[0]>=b*.9&&bounds.min[2]<=-b*.9&&bounds.max[2]>=b*.9,'scene mesh does not cover playable footprint');
  return {triangles,vertexCount,bounds,anchors:target.scene.anchors.length};
 }
}
function verify(dir,target){
 fail(keys(target,['schema','era','layoutHash','metersPerUnit','scene','actor','targetHash'])&&target.schema===1&&target.metersPerUnit===1&&SHA.test(target.layoutHash),'invalid world target');
 const {targetHash,...core}=target;fail(SHA.test(targetHash)&&hash(core)===targetHash&&num(target.actor?.heightCm)&&target.actor.age>=18&&num(target.scene?.bound)&&target.scene.bound>0&&Array.isArray(target.scene.anchors)&&target.scene.anchors.length>0,'target digest/proportions invalid');
 fail(new Set(target.scene.anchors.map(a=>a.id)).size===target.scene.anchors.length&&target.scene.anchors.every(a=>/^hy-site-[0-9]+$/.test(a.id)&&num(a.x)&&num(a.z)),'target anchor list invalid');
 const raw=localFile(dir,'pack.json',128*1024),p=JSON.parse(raw.toString('utf8'));
 fail(keys(p,['schema','targetHash','styles'])&&p.schema===1&&p.targetHash===targetHash&&keys(p.styles,styles),'exactly Q and real style with same world target required');
 const results={},shaSet=new Set();
 for(const style of styles){const pair=p.styles[style];fail(keys(pair,['scene','character']),'both scene and character required');results[style]={};
  for(const kind of ['scene','character']){const a=pair[kind];fail(keys(a,['file','sha256','source'])&&typeof a.file==='string'&&a.file.endsWith('.glb')&&SHA.test(a.sha256)&&keys(a.source,['license','citation','attribution'])&&allowedLicenses.has(a.source.license)&&typeof a.source.citation==='string'&&a.source.citation.trim().length>0&&a.source.citation.length<=1000&&typeof a.source.attribution==='string'&&a.source.attribution.trim().length>0&&a.source.attribution.length<=1000,'asset provenance missing/unsupported');
   const b=localFile(dir,a.file,64*1024*1024);fail(digest(b)===a.sha256&&!shaSet.has(a.sha256),'asset hash mismatch or reused bytes across styles');shaSet.add(a.sha256);
   results[style][kind]={...inspectAsset(b,target,style,kind),file:a.file,sha256:a.sha256,source:a.source};
  }
 }
 return {schema:1,targetHash,packHash:digest(raw),technicalPass:true,artisticAccepted:false,rendererReady:false,styles:results};
}
function select(verified,style,admission){
 fail(styles.includes(style)&&verified?.technicalPass&&admission?.schema===1&&Array.isArray(admission.accepted),'only verified Q/real packs can be selected');
 const row=admission.accepted.find(x=>x.targetHash===verified.targetHash&&x.packHash===verified.packHash&&x.reviewed===true);
 // Admission registry is trusted maintainer data, never supplied inside a
 // contributor pack. A technical result does not certify appearance or rights.
 if(!row)return {ready:false,style,label:labels[style],reason:'待美术与授权验收'};
 return {ready:true,rendererReady:false,style,label:labels[style],targetHash:verified.targetHash,packHash:verified.packHash,assets:verified.styles[style]};
}
if(require.main===module){try{const [dir,target]=process.argv.slice(2);fail(dir&&target,'usage: verify.cjs pack-directory target.json');const res=verify(dir,JSON.parse(fs.readFileSync(target,'utf8')));console.log(JSON.stringify({...res,selection:styles.map(s=>select(res,s,require('../../art/accepted.json')))},null,2))}catch(e){console.error(e.message);process.exitCode=1}}
module.exports={verify,select,inspectAsset,inspectRestBind,bones,clips};
