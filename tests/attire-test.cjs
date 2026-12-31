'use strict';
// Compare the accessory surface to actual garment triangles. No rasterizer,
// browser, GPU, live game objects or external assets are required.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'../src');
const read=name=>fs.readFileSync(path.join(root,name+'.js'),'utf8');
const attire=read('characters/attire');
const source=['core/math','graphics/geometry','characters/traits','characters/coiffure','characters/armour','characters/crowd','characters/humans','characters/portrait'].map(read).join('\n');
const {Geometry,buildHuman,buildPortrait,buildAttire,portraitTraits,hash}=Function(source+'\n'+attire+
  '\nreturn {Geometry,buildHuman,buildPortrait,buildAttire,portraitTraits,hash}')();
const jobs=['weaver','merchant','farmer','scholar','healer','guard','child','sailor','monk'];
function validate(job,era,seed,portrait,age){
 const g=new Geometry(42),uv=[1,2,3,4,5,6],opts={portrait,age};
 g.material=4;g.bone=9;g.uvFace=uv;g.morphIds=[];
 const count=buildAttire(g,job,era,seed,opts);
 assert.equal(g.material,4);assert.equal(g.bone,9);assert.equal(g.uvFace,uv);
 assert.equal(count,g.data.length/27);assert.equal(g.morphIds.length,count*3);assert(g.morphIds.every(n=>n===0));
 assert(g.data.length%27===0&&count>=500&&count<=2800);
 assert.equal(g.bones.length,g.data.length/9);assert.equal(g.types.length,g.bones.length);
 assert(g.types.every(m=>[0,2,5,6].includes(m)));assert(g.bones.every(b=>b===1||b===13));
 assert(g.data.every(Number.isFinite));assert.equal(g.uvs,null);
 const shape=portraitTraits(job,seed,era,age);
 let smallest=Infinity;
 for(let j=0;j<g.data.length;j+=27){
  const v=g.data;
  const a=v[j+9]-v[j],b=v[j+10]-v[j+1],c=v[j+11]-v[j+2];
  const x=v[j+18]-v[j],y=v[j+19]-v[j+1],z=v[j+20]-v[j+2];
  const n=[b*z-c*y,c*x-a*z,a*y-b*x],area=Math.hypot(...n);
  assert(area>1e-13,'Degenerate face');smallest=Math.min(area,smallest);
  for(let k=j;k<j+27;k+=9){
    assert(Math.abs(v[k]/shape.tall)<.18);
    const h=v[k+1]/shape.tall;assert(h>.91&&h<1.35,'Face or grip clearance');
    assert(v[k+2]/shape.tall>.04&&v[k+2]/shape.tall<.18);
    assert(Math.abs(Math.hypot(v[k+3],v[k+4],v[k+5])-1)<1e-5);
    assert(n[0]*v[k+3]+n[1]*v[k+4]+n[2]*v[k+5]>0,'Inverted interpolated normal');
    assert(v[k+6]>=0&&v[k+6]<=1&&v[k+7]>=0&&v[k+7]<=1&&v[k+8]>=0&&v[k+8]<=1)
  }
 }
 return {g,count,shape,smallest}
}
function surface(job,era,seed,portrait,age){
 const {g,count,shape}=validate(job,era,seed,portrait,age),hash=new Map();
 // The original builders run as usual. Retain only the body surfaces so the
 // test does not allocate the full portrait or its expression charts.
 const key=(x,y)=>Math.floor(x*100)+Math.floor(y*100)*512;
 function tri(a,b,c){
  if(Math.max(a[1],b[1],c[1])<.9*shape.tall||Math.min(a[1],b[1],c[1])>1.35*shape.tall||
    Math.max(a[2],b[2],c[2])<.04||Math.min(a[0],b[0],c[0])>.18||Math.max(a[0],b[0],c[0])<-.18)return;
  if(!portrait&&body.bone!==1&&body.bone!==13)return;
  const face=[a,b,c];

  const x0=Math.floor(Math.min(a[0],b[0],c[0])*100),x1=Math.floor(Math.max(a[0],b[0],c[0])*100);
  const y0=Math.floor(Math.min(a[1],b[1],c[1])*100),y1=Math.floor(Math.max(a[1],b[1],c[1])*100);
  for(let x=x0;x<=x1;x++)for(let y=y0;y<=y1;y++){
    const k=x+y*512;if(!hash.has(k))hash.set(k,[]);hash.get(k).push(face)
  }
 }
 const body={material:0,bone:0,data:[],tri,smoothTri:tri,shadedTri:tri};
 (portrait?buildPortrait:buildHuman)(body,job,era,seed,null,{age,style:'anime'});
 const d=g.data,distances=[],miss=[],deep=[];
 for(let i=0;i<d.length;i+=27){
  const x=(d[i]+d[i+9]+d[i+18])/3,y=(d[i+1]+d[i+10]+d[i+19])/3,z=(d[i+2]+d[i+11]+d[i+20])/3;
  let best=-Infinity;
  for(const [a,b,c] of hash.get(key(x,y))||[]){
   const p=b[0]-a[0],q=b[1]-a[1],r=c[0]-a[0],s=c[1]-a[1],det=p*s-q*r;
   if(Math.abs(det)<1e-12)continue;
   const u=((x-a[0])*s-(y-a[1])*r)/det,v=((y-a[1])*p-(x-a[0])*q)/det;
   if(u>=-1e-6&&v>=-1e-6&&u+v<=1.000001)best=Math.max(best,a[2]+u*(b[2]-a[2])+v*(c[2]-a[2]))
  }
  if(best===-Infinity){miss.push([x,y,z]);continue}
  const gap=(z-best)*1000/shape.tall;
  distances.push(gap);
  if(gap>10||gap< -3)deep.push([i/27,+(x/shape.breadth/shape.tall).toFixed(3),+(y/shape.tall).toFixed(3),+gap.toFixed(1)])
 }
 distances.sort((a,b)=>a-b);
 const sample=q=>+distances[Math.floor((distances.length-1)*q)].toFixed(2);
 if(process.env.ATTIRE_DETAIL&&deep.length)console.log(job,portrait,'deep',deep.length,deep.slice(0,5),deep.slice(-5));
 return {job,portrait,count,miss:miss.length,min:sample(0),p05:sample(.05),median:sample(.5),p95:sample(.95),max:sample(1),
  hidden:distances.filter(n=>n<-.05).length,far:distances.filter(n=>n>9).length}
}
if(require.main===module){
 const results=[],eras=['tang','qin','han','song','ming','myth','shang','custom'];
 let combinations=0,low=Infinity,high=0;
 for(const [index,job] of jobs.entries()){
   const seed=hash(index===5?12:index===6?15:index===7?28:index===8?30:index,618729);
   for(const portrait of [false,true]){
     const item=surface(job,'tang',seed,portrait);results.push(item);
     assert.equal(item.miss,0,job+' is off the actual robe');
     assert(item.p05>-2.5&&item.median>.4&&item.median<4.1&&item.p95<9.5&&item.max<13,
       JSON.stringify(item));
     assert(item.hidden<.14*item.count,'Excessive overlap with the clothing');
     for(const [i,era] of eras.entries()){
       const {count}=validate(job,era,hash(index,91+i),portrait,job==='child'?10:i%2?68:25);
       low=Math.min(low,count);high=Math.max(high,count);combinations++
     }
   }
 }
 const a=validate('weaver','tang',hash(0,618729),true,37);
 const b=validate('weaver','tang',hash(0,618729),true,37);
 assert.deepEqual(a.g.data,b.g.data);
 assert.notDeepEqual(a.g.data,validate('weaver','qin',hash(0,618729),true,37).g.data);
 const lighter=validate('weaver','tang',hash(0,618729),false,37);
 assert(lighter.count<a.count);
 console.table(results);
 console.log('PASS:',combinations,'wardrobe combinations,',low,'to',high,'triangles,',results.length,'fitted body overlays')
}
module.exports={validate,surface,jobs,hash};
