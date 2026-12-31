'use strict';
// Exercise the procedural character API without a browser, a network, or
// retained meshes. The regular scene test also checks the GPU buffer sizes.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const source=name=>fs.readFileSync(path.join(__dirname,'..','src','characters',name+'.js'),'utf8');
const {portraitTraits,buildPortrait}=Function(['crowd','traits','coiffure','armour','portrait'].map(source).join('\n')+
  '\nreturn {portraitTraits,buildPortrait}')();
const jobs=['weaver','merchant','guard','child','scholar','healer','farmer','sailor','monk'];
const eras=['tang','qin','han','song','ming','shang','myth','custom'];
const faces=new Set(),tones=new Set();
const swatch=/^#[\da-f]{6}$/i;
let identities=0,elders=0,beards=0;
for(const job of jobs)for(let seed=0;seed<64;seed++) {
  const a=portraitTraits(job,seed);
  const e=eras[seed%eras.length],b=portraitTraits(job,seed,e);
  const {wardrobe,...same}=a,{wardrobe:other,...later}=b;
  assert.deepEqual(a,portraitTraits(job,seed),'unstable character seed');
  assert.deepEqual(same,later,'changing era changed facial identity');
  for(const color of [a.skin,a.hair,...Object.values(wardrobe),...Object.values(other)])assert(swatch.test(color));
  assert.equal(typeof a.female,'boolean');
  assert(Number.isInteger(a.age)&&a.age>=7&&a.age<=77);
  assert(a.complexion>=0&&a.complexion<=1&&a.maturity>=0&&a.maturity<=1);
  assert(Math.abs(a.height-(a.chin+a.eyeY*a.faceLength)*a.tall)<.16);
  assert(a.eyeX>a.eyeW&&a.eyeW>0&&a.eyeH>0&&a.mouthW>0);
  if(job==='child')assert(a.age<=12&&a.height<1.4);
  else assert(a.age>=18&&a.height>1.55&&a.height<1.8);
  if(a.beard){beards++;assert(a.age>=24&&!a.female&&job!=='monk')}
  if(a.age>=60)elders++;
  identities++;faces.add(a.archetype);tones.add(a.skin);
}
assert(faces.size>=6&&tones.size>=7&&elders>10&&beards>50);

// Check chart placement against the rendered, deformed geometry. The
// fitted surface may move a few millimetres relative to its rest chart.
let peak=0,poses=0;
function render(job,seed,era,pose={}) {
  const id=portraitTraits(job,seed,era);
  const materials=new Int32Array(7),mapped=new Int32Array(7),eyes=[0,0];
  const ranges=Array.from({length:7},()=>[1,0,1,0]);
  const landmarks=[-1,1].map(side=>({side,inner:1,outer:0,lo:1,hi:0,iris:0}));
  let n=0,sole=99,chin=99,upper=-99,lower=99,digest=0;
  const fail=message=>assert.fail(job+' seed '+seed+' #'+n+' '+message);
  function vertex(p,normal,tint,offset) {
    const [x,y,z]=p,k=g.material,f=g.uvFace;
    if(!Number.isFinite(x+y+z)||!swatch.test(tint))fail('invalid vertex');
    if(normal&&Math.abs(normal[0]**2+normal[1]**2+normal[2]**2-1)>1e-5)fail('bad normal');
    sole=Math.min(sole,y);
    // Sparse replay fingerprint to compare independent generation passes.
    if((n&63)===0)digest=Math.imul(digest^Math.round((3*x+5*y+7*z)*1e6),16777619);
    if(!f){
      if(k===3) {
        const e=landmarks[+(x>0)],ax=Math.abs(x)/(id.breadth*id.tall);
        const h=(y/id.tall-id.chin)/id.faceLength;
        if(ax<e.inner){e.inner=ax;e.innerH=h}
        if(ax>e.outer){e.outer=ax;e.outerH=h}
        if(Math.abs(ax-id.eyeX)<.003){e.hi=Math.max(e.hi,h);e.lo=Math.min(e.lo,h)}
      }
      return;
    }
    const u=f[offset],v=f[offset+1];
    if(!(u>=0&&u<=1&&v>=0&&v<=1))fail('unbounded chart');
    const range=ranges[k];
    range[0]=Math.min(range[0],u);range[1]=Math.max(range[1],u);
    range[2]=Math.min(range[2],v);range[3]=Math.max(range[3],v);
    const px=x/(id.breadth*id.tall),h=(y/id.tall-id.chin)/id.faceLength;
    if(k===1) {
      if(Math.abs((u-.5)*.19-px)>.017||Math.abs(v*.277-.015-h)>.021)fail('misplaced face chart');
      if(Math.abs(px)<.02)chin=Math.min(chin,h);
    } else if(k===3) {
      const e=landmarks[+(x>0)];
      const center=e.side*id.eyeX+.0039*(pose.gazeX||0);
      // Infer the pupil from the shader's iris chart origin. The original
      // medial offset made the pupils visibly converge in dialogue.
      e.iris+=e.side*(px-(u-.5)*.012);
      if(Math.abs(px-center-(u-.5)*.012)>.006)fail('iris chart escaped its eye');
      if(Math.abs(h-id.eyeY-(v-.5)*.012)>.009)fail('iris height');
      eyes[x>0?1:0]++;
    } else if(k===4) {
      if(Math.abs(px-(u-.5)*id.mouthW*2)>.009)fail('lip chart below or across the wrong corner');
      if(u>.43&&u<.57){upper=Math.max(upper,h);lower=Math.min(lower,h)}
    }
  }
  const g={material:0,uvFace:null,
    tri(a,b,c,col){this.shadedTri(a,b,c,col,col,col)},
    smoothTri(a,b,c,col,na,nb,nc){this.shadedTri(a,b,c,col,col,col,na,nb,nc)},
    shadedTri(a,b,c,ca,cb,cc,na,nb,nc) {
      const m=this.material,f=this.uvFace;
      n++;materials[m]++;
      if(f){
        if(f.length!==6||m<1||m>4)fail('unexpected chart type');
        mapped[m]++;
      }
      vertex(a,na,ca,0);vertex(b,nb,cb,2);vertex(c,nc,cc,4);
      if(na){
        const ux=b[0]-a[0],uy=b[1]-a[1],uz=b[2]-a[2];
        const vx=c[0]-a[0],vy=c[1]-a[1],vz=c[2]-a[2];
        const nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx;
        if(!(nx*nx+ny*ny+nz*nz>1e-24))fail('degenerate face');
        for(const normal of [na,nb,nc])if(!(nx*normal[0]+ny*normal[1]+nz*normal[2]>0))fail('winding');
      }
    }
  };
  buildPortrait(g,job,era,seed,null,pose);
  assert.equal(g.material,0);assert.equal(g.uvFace,null);
  assert.equal(sole,0);assert(n>50000&&n<85000);
  assert(mapped[1]>14000&&mapped[1]<materials[1],'skin includes chart and projected surfaces');
  assert(mapped[4]>800&&mapped[4]<materials[4],'teeth or mouth interior inherited lip chart');
  assert.deepEqual(ranges[4],[0,1,0,1]);
  if(job==='monk')assert.equal(mapped[2],0);
  else assert(mapped[2]>3000&&mapped[2]<materials[2],'hair and brows need distinct mapping');
  if(pose.blink>.975)assert.equal(materials[3],0);
  else {
    assert(eyes.every(q=>q>500)&&materials[3]>mapped[3],'missing iris or uncharted sclera');
    assert(ranges[3][0]<.01&&ranges[3][1]>.99);
    for(const [i,e] of landmarks.entries()){
      const aim=e.iris/eyes[i]-(e.inner+e.outer)*.5-e.side*.0039*(pose.gazeX||0);
      assert(aim>-.0011&&aim<.00051,'iris has excessive medial or lateral drift');
      assert(e.outer-e.inner>.022&&e.outer-e.inner<.044,'canthi outside expected eye span');
      assert(e.hi>e.lo,'missing central sclera');
    }
  }
  peak=Math.max(peak,n);poses++;
  return {n,digest,chin,lipHeight:upper-lower,eyes,landmarks,mapped:[...mapped]};
}
const samples=[3160276480,10,5,4254545449,1803,2,5,1,7];
for(const [j,job] of jobs.entries()){
  render(job,samples[j],eras[j%eras.length],{blink:.52,speak:.48,smile:.2,brow:.18});
}
const stand=()=>render('weaver',samples[0],'tang');
const rest=stand();
const speaking=render('weaver',samples[0],'tang',{speak:1,smile:.13,gazeX:.42,gazeY:-.23});
const half=render('weaver',samples[0],'tang',{blink:.52});
const nearShut=render('weaver',samples[0],'tang',{blink:.94});
const shut=render('weaver',samples[0],'tang',{blink:1});
for(const [i,e] of rest.landmarks.entries()){
  const gap=o=>o.landmarks[i].hi-o.landmarks[i].lo;
  assert(e.outerH>e.innerH+.001,'the outer canthus was flattened or reversed');
  assert(gap(rest)>.006&&gap(rest)<.013);
  assert(gap(half)<gap(rest)*.64&&gap(half)>gap(rest)*.36);
  assert(gap(nearShut)<gap(half)*.32,'lid stopped closing near the end of a blink');
}
assert(speaking.chin<rest.chin-.008&&speaking.lipHeight>rest.lipHeight+.008,'jaw or lips failed to move');
assert(shut.n<rest.n,'closed eyelids must hide the sclera and both pupils');
assert.deepEqual(rest,stand(),'pose generation mutated identity or subsequent mesh');
console.log('PASS:',identities,'identities,',faces.size,'head shapes,',poses,'portrait meshes,',peak,'peak triangles.');
