'use strict';
// Geometry checks for the four procedural hair styles.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.dirname(__dirname);
const from=id=>fs.readFileSync(path.join(root,'src',id+'.js'),'utf8');
const {buildHuman,buildPortrait,illustratedHairPlan,portraitTraits,validPendants}=Function(
 ['core/math','graphics/portraits','characters/crowd','characters/traits','characters/coiffure','characters/armour','characters/humans','characters/portrait'].map(from)
   .join('\n')+'\nreturn {buildHuman,buildPortrait,illustratedHairPlan,portraitTraits,validPendants}')();
const roles=['healer','merchant','scholar','guard','farmer','sailor','monk','child'];
let heads=0;
const stats=[],samples=[];
const intro=3160276480,plan=(seed,age=28,job='weaver',era='tang')=>
 illustratedHairPlan(job,era,portraitTraits(job,seed,era,age,'anime'));
assert.equal(plan(intro,37).style,1,'original seven-petal comb changed');
assert.equal(plan(9831).style,1,'legacy earring fixture changed');
for(let seed=0;seed<96;seed++){
 const a=plan(seed),b=plan(seed,28,'weaver','qin');
 assert.deepEqual(a,plan(seed),'nondeterministic seed');
 assert.equal(a.style,b.style,'era changed the bun');
 if(!samples[a.style])samples[a.style]=seed;
 assert.notEqual(plan(seed,68).style,2,'elder wearing double loops');
 const base=portraitTraits('weaver',seed,'tang',28);
 const illustrated=portraitTraits('weaver',seed,'tang',28,'anime');
 assert(!('coiffure' in base),'grooming leaked into natural traits');
 assert.deepEqual(base.wardrobe,illustrated.wardrobe,'grooming changed dyes');
 for(const job of roles){
  const config=plan(seed,28,job);
  if(config)assert(['healer','merchant','scholar'].includes(job)&&portraitTraits(job,seed).female);
 }
}
assert.equal(new Set(samples).size,4);samples[1]=intro;
const sample=(seed,lod,job='weaver',age=28,action={})=>{
 const full=lod===2,body=portraitTraits(job,seed,'tang',age,'anime'),draw=full?buildPortrait:buildHuman;
 let n=0,head=0,lowMetal=0,blue=0,high=0,wide=0,minFront=9,nearest=9,nonUnit=0;
 const eyes=body.eyeX,eyeH=body.eyeY;
 const samplePoints=[];
 const g={bone:0,material:0,morphIds:[],uvFace:null,data:{length:0},tri(a,b,c,col){
   this.shadedTri(a,b,c,col,col,col)
 },smoothTri(a,b,c,col,A,B,C){this.shadedTri(a,b,c,col,col,col,A,B,C)},
 shadedTri(a,b,c,ca,cb,cc,A,B,C){
   if(!Number.isFinite(a[0]+a[1]+a[2]+b[0]+b[1]+b[2]+c[0]+c[1]+c[2]))throw Error('nonfinite point');
   if(g.uvFace&&!g.uvFace.every(x=>x>=0&&x<=1))throw Error('bad UV');
   if(A&&Math.abs(A[0]**2+A[1]**2+A[2]**2-1)>1e-5)nonUnit++;
   const m=this.material;
   if(m===2||m===5||m===6)for(const p of [a,b,c]){
     const x=p[0]/body.breadth/body.tall,y=(p[1]/body.tall-body.chin)/body.faceLength,z=p[2]/body.tall;
     if(y<-.132)continue;
     if(m===2&&y>.218){high=Math.max(high,y);wide=Math.max(wide,Math.abs(x))}
     if(m===5&&y>.13)head++;
     if(m===5&&y>.01&&y<.08)lowMetal++;
     // Keep a 37 mm central band. Right at the temples the cut crosses
     // a rapidly descending lock at unequal tessellation densities.
     if(m===2&&y>.128&&z>.065&&Math.abs(x)<.037)minFront=Math.min(minFront,y);
     if(m===5&&y>.13&&z>-.035)blue++;
     if(y>.034&&y<.205&&z>.024){
       const hx=Math.max(0,Math.abs(Math.abs(x)-eyes)-body.eyeW);
       const hy=Math.max(0,Math.abs(y-eyeH)-body.eyeH*1.16);
       const hz=Math.max(0,.066-z);
       nearest=Math.min(nearest,Math.hypot(hx,hy,hz));
     }
   }
   if(full&&m===5&&a[1]>(body.chin+.135)*body.tall){
     samplePoints.push([n,a,b,c]);
   }
   n+=3;this.data.length=n*9;
 }};
 draw(g,job,'tang',seed,null,{age,style:'anime',rig:true,lod:lod===1?1:0,...action});
 const count=n/3;
 assert(count<[23000,8000,105000][lod],'triangle budget '+count);
 if(nonUnit)throw Error('invalid normals '+job+' seed '+seed+' at lod '+lod+': '+nonUnit);
 assert(nearest>.002,'hair or ornament entered eye socket '+seed+' '+nearest);
 assert.equal(g.material,0);assert.equal(g.uvFace,null);
 if(job==='weaver'){
   assert(head>270&&lowMetal>45&&blue>150,'accessory missing');
   if(full){
    assert.equal(g.morphIds.length,n);
    assert.equal(g.pendants.length,8);assert(validPendants(g.pendants,n));
    assert.deepEqual(g.pendants.map(p=>p[5]),[1,1,2,2,3,3,4,4]);
    for(const [from,to,x,y,z,kind]of g.pendants){
     assert(from<to&&to<=n&&Number.isFinite(x+y+z));
     if(kind===4){
      assert(y/body.tall>body.chin+.18);
      assert(Math.abs(x/body.breadth/body.tall)>.066);
      const first=samplePoints.find(q=>q[0]===from);
      assert(first,'chain start outside metalwork');
      const d=Math.hypot(first[1][0]-x,first[1][1]-y,first[1][2]-z);
      assert(d<.002,'chain is detached from its pivot');
     }
    }
   }
 }
 heads++;
 return {seed,lod,style:plan(seed,age,job)?.style,count,high,wide,minFront,nearest,pendants:g.pendants}
};
for(const seed of samples){
 const years=seed===intro?37:28;
 const near=sample(seed,0,'weaver',years),mid=sample(seed,1,'weaver',years),full=sample(seed,2,'weaver',years);
 assert(Math.abs(near.high-full.high)<.006,'portrait crown changed');
 assert(Math.abs(mid.high-full.high)<.011,'distant crown changed');
 assert(Math.abs(near.wide-full.wide)<.011,'street breadth changed');
 assert(near.minFront<.21&&full.minFront<.21,'forehead locks missing');
 assert(Math.abs(near.minFront-full.minFront)<.012,'forehead fringe changed');
 assert(Math.abs(mid.minFront-full.minFront)<.016,'mid-distance fringe changed');
 if(near.style===2){
   const moving=sample(seed,2,'weaver',years,{blink:.86,speak:.47,smile:.54});
   assert.equal(moving.count,full.count,'moving face changed the braid topology');
   assert.deepEqual(moving.pendants,full.pendants,'moving face displaced a hair attachment');
 }
 stats.push({style:near.style,seed,near:near.count,mid:mid.count,portrait:full.count,
  crownMM:Math.round(1000*near.high),spanMM:Math.round(2000*near.wide),
  eyeGapMM:+(1000*Math.min(near.nearest,mid.nearest,full.nearest)).toFixed(1)});
}
for(const job of ['healer','merchant','scholar']){
 const id=Array.from({length:120},(_,i)=>i+1).find(s=>!!plan(s,36,job));
 const item=sample(id,0,job,36);
 assert(item.count<22000);
}
console.table(stats);
console.log('PASS: '+heads+' builds, four seeded silhouettes, eight anchored parts, eye clearance and mesh budgets.');
