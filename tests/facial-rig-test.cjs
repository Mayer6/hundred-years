'use strict';
// Validate all blend shapes as they are consumed by the WebGL renderer.
// No DOM, network, GPU or retained collection of full-size poses is needed.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const read=name=>fs.readFileSync(path.join(__dirname,'..','src','characters',name+'.js'),'utf8');
const {buildPortrait,portraitTraits}=Function(['crowd','traits','coiffure','armour','portrait'].map(read).join('\n')+
  '\nreturn {buildPortrait,portraitTraits}')();
const targets=[['rest',{}],['talk',{speak:.90}],['blink',{blink:1}],
  ['left',{gazeX:-.6}],['right',{gazeX:.6}],['friendly',{smile:.62}],
  ['worried',{smile:-.55,brow:-.70}]];
const cast=[['weaver',3160276480,'tang'],['merchant',10,'qin'],['monk',7,'han'],
  ['healer',77,'ming'],['child',2,'myth'],['guard',11,'song'],
  ['farmer',82,'shang'],['scholar',1803,'custom'],['sailor',3,'tang'],
  // Regression case with a sharp medial canthus on the moving lower lid.
  ['merchant',3143690568,'song']];
let peakId=0,peakTriangles=0,peakMove=0,poseCount=0;
function mesh(job,seed,era,label,pose,base) {
  const traits=portraitTraits(job,seed,era),limit=85000*3;
  // Store every ID and UV but only one transformed position and normal
  // for each shared sample. This catches unstable welding across poses.
  const samples=new Float32Array(65536*6),present=new Uint8Array(65536);
  const order=base?.order||new Uint16Array(limit);
  const chart=base?.chart||new Float32Array(limit*2);
  const types=base?.types||new Uint8Array(limit);
  const rigid=base?.rigid||new Float32Array(limit*6);
  let n=0,maxId=0,moved=0,lipTop=-1,lipBottom=3,pupil=0,irisN=0,corner=0,cornerN=0;
  const fail=reason=>assert.fail(job+' '+label+' vertex '+n+': '+reason);
  const point=(p,normal,k)=>{
    const id=g.morphIds[n],m=g.material,f=g.uvFace,u=f?Math.fround(f[k]):-2,v=f?Math.fround(f[k+1]):-2;
    if(!Number.isInteger(id)||id<0||id>65535)fail('bad morph ID');
    if(!Number.isInteger(m)||m<0||m>6)fail('bad material');
    if(f&&!(u>=0&&u<=1&&v>=0&&v<=1))fail('bad chart coordinate');
    if(n>=limit)fail('triangle budget');
    if(!Number.isFinite(p[0]+p[1]+p[2]))fail('nonfinite position');
    if(normal&&!(Math.abs(normal[0]**2+normal[1]**2+normal[2]**2-1)<1e-5))fail('bad normal');
    if(base){
      if(id!==order[n]||types[n]!==m)fail('changing vertex order or material');
      if(u!==chart[n*2]||v!==chart[n*2+1])fail('rest UV or mask changed');
    }else{
      order[n]=id;types[n]=m;chart[n*2]=u;chart[n*2+1]=v;
    }
    let movedPoint=false;
    for(let j=0;j<6;j++){
      const value=Math.fround(j<3?p[j]:normal?normal[j-3]:0);
      if(!id){
        if(base&&rigid[n*6+j]!==value)fail('rigid vertex moved');
        if(!base)rigid[n*6+j]=value;
        continue;
      }
      const offset=id*6+j;
      if(present[id]&&samples[offset]!==value)fail('sharing a morph index across different vertices or normals');
      samples[offset]=value;
      if(base&&j<3){
        const delta=Math.abs(value-base.samples[offset]);
        if(delta>.014)fail('target exceeds position range');
        peakMove=Math.max(peakMove,delta);movedPoint||=delta>.00001;
      }
    }
    if(movedPoint&&!present[id])moved++;
    if(id){present[id]=1;maxId=Math.max(maxId,id)}
    if(base&&m===3&&label==='blink'){
      if(!id||p[2]>base.samples[id*6+2]-.00086)fail('eye not recessed beneath closed lids');
    }
    if(m===4&&u>=0){
      if(u>.44&&u<.56){lipTop=Math.max(lipTop,p[1]);lipBottom=Math.min(lipBottom,p[1])}
      if(u<.05||u>.95){corner+=p[1];cornerN++}
    }else if(m===3&&u>=0){
      pupil+=p[0]-(u-.5)*.012*traits.breadth*traits.tall;irisN++;
    }
    n++;
  };
  const g={morphIds:[],material:0,uvFace:null,
    tri(a,b,c){this.shadedTri(a,b,c)},
    smoothTri(a,b,c,col,na,nb,nc){this.shadedTri(a,b,c,col,col,col,na,nb,nc)},
    shadedTri(a,b,c,ca,cb,cc,na,nb,nc) {
      point(a,na,0);point(b,nb,2);point(c,nc,4);
    }
  };
  buildPortrait(g,job,era,seed,null,{rig:true,...pose});
  assert.equal(g.morphIds.length,n,'missing morph ID');
  assert.equal(g.uvFace,null);assert.equal(g.material,0);
  assert(n>150000&&n%3===0&&irisN>1000&&cornerN>0);
  assert(present.subarray(1,maxId+1).every(v=>v===1),'unused morph index');
  if(base){
    assert.equal(base.n,n,'unstable vertex count');assert.equal(base.maxId,maxId);
    assert(moved>250,job+' missing '+label+' motion');
    if(label==='talk')assert(lipTop-lipBottom>base.lip+.006,'jaw did not open');
    if(label==='friendly')assert(corner/cornerN>base.corner+.001,'smile did not raise mouth corners');
    if(label==='worried')assert(corner/cornerN<base.corner-.001,'frown did not lower mouth corners');
    if(label==='left')assert(pupil/irisN<base.pupil-.001,'left gaze');
    if(label==='right')assert(pupil/irisN>base.pupil+.001,'right gaze');
  }
  poseCount++;peakId=Math.max(peakId,maxId);peakTriangles=Math.max(peakTriangles,n/3);
  return {order,chart,types,rigid,samples,maxId,n,lip:lipTop-lipBottom,pupil:pupil/irisN,corner:corner/cornerN};
}
for(const [job,seed,era] of cast) {
  let base;
  for(const [label,pose] of targets){
    const shape=mesh(job,seed,era,label,pose,base);
    if(!base)base=shape;
  }
}
console.log('PASS:',poseCount,'facial poses across',cast.length,'actors,',peakTriangles,
  'peak triangles,',peakId,'largest morph ID,',(peakMove*1000).toFixed(2),'mm maximum axis displacement.');
