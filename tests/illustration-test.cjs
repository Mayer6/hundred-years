'use strict';
// Renderer invariants independent from the browser. Actual colour and GL
// compilation are checked on a real WebGL device during release review.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const read=name=>fs.readFileSync(path.resolve(__dirname,'../src',name+'.js'),'utf8');
const api=['characters/traits','characters/facial-rig','graphics/portraits','graphics/optics'].map(read).join('\n');
const {lensSampleCount,portraitTraits,renderedEyeHeight,validPendants,ornamentRig,foreheadOrnament,residentAffect,faceMotion}=Function(api+
 '\nreturn {lensSampleCount,portraitTraits,renderedEyeHeight,validPendants,ornamentRig,foreheadOrnament,residentAffect,faceMotion}')();
const checkEyes=new Set(),names=['weaver','healer','merchant','farmer','monk','guard','sailor','scholar','child'];
for(let seed=0;seed<95;seed++){
 const young=portraitTraits('child',seed,'han',9,'anime');
 for(const job of names){
  const base=portraitTraits(job,seed,'tang',51),a=portraitTraits(job,seed,'tang',51,'anime');
  assert.equal(a.iris,young.iris);assert.equal(a.irisLight,young.irisLight);
  checkEyes.add(a.iris);
  assert.deepEqual(base.wardrobe,a.wardrobe);
  for(const k of ['tall','breadth','age','female','eyeY','eyeX','maturity','complexion'])assert.equal(a[k],base[k]);
  assert.equal(a.height,(a.chin+.241*a.faceLength)*a.tall);
  assert(Math.abs((a.chin+a.eyeY*a.faceLength)*a.tall-renderedEyeHeight(base,'anime',job==='child'))<1e-9);
  assert.equal(renderedEyeHeight(base,'natural',job==='child'),(base.chin+base.eyeY*base.faceLength)*base.tall)
 }
}
assert.equal(checkEyes.size,8);
const lady={female:true,age:25};
assert.equal(foreheadOrnament('tang','weaver',lady,3160276480),1);
assert.equal(foreheadOrnament('tang','weaver',lady,768),2);
for(const era of ['qin','han','ming','song','custom','shang']){
 assert.equal(foreheadOrnament(era,'weaver',lady,768),0)
}
for(const a of [8,17,56,69])assert.equal(foreheadOrnament('tang','weaver',{...lady,age:a},768),0);
for(const job of ['guard','farmer','child','scholar','monk','sailor'])assert.equal(foreheadOrnament('tang',job,lady,768),0);
for(const state of ['受惊','惊慌','恼火','戒备','警戒']){
 const amount=residentAffect(state);
 assert(amount<0);
 for(let tick=0;tick<240;tick++)assert(faceMotion(tick/60,66,40,3,false,amount)[3]<-.3);
}
for(const state of ['亲切','亲厚','愉快']){
 const amount=residentAffect(state);
 assert(amount>0&&faceMotion(1,66,0,3,false,amount)[3]>.3)
}
assert.equal(residentAffect('平静'),0);
const options=[1,2,4,8];
assert.equal(lensSampleCount(1920,1080,options,options),4);
assert.equal(lensSampleCount(1920,1080,[2,4],[2]),2);
assert.equal(lensSampleCount(1920,1080,[2],[4]),0);
assert.equal(lensSampleCount(2560,1440,options,options),2);
assert.equal(lensSampleCount(3840,2160,options,options),0);
for(let w=180;w<8000;w+=61){
 const h=Math.ceil(w/1.86),s=lensSampleCount(w,h,options,options);
 if(s)assert((s+1)*w*h*8<=96*1024*1024)
}
const pieces=Array.from({length:8},(_,i)=>[i*12+3,i*12+15,i%2?.073:-.083,1.524,.04,1+Math.floor(i/2)]);
assert(validPendants(pieces,99));
for(const bad of [null,0,'',{},[[3,9,0,0,0,0]],[[3,9,0,0,0,5]],[[3.2,9,0,0,0,4]],[[3,10,0,0,0,4]],
 [[3,6,NaN,0,.0,1]],[[3,12,0,1.48,0,1],[6,48,0,1.44,0,3]],pieces.concat([pieces[5]])]){
 assert.equal(validPendants(bad,99),false)
}
assert(!validPendants(pieces,98));
const actor={rot:.23,eyeY:1.49,portrait:true,mesh:{pendants:pieces},art:'anime'};
const a=ornamentRig(),b=ornamentRig(),t=1/60;
let maximum=0,initial=0,final=0;
for(let i=0;i<600;i++){
 const still={...actor};
 const moving=a.step({...actor,rot:i>=55?1.06:.23},t*i);
 const baseline=b.step(still,t*i);
 assert.equal(moving.count,8);
 // Shadow, main pass, and immediate capture at identical time must agree.
 const copied=moving.spans.slice();
 assert.deepEqual(copied,a.step({...actor,rot:i>=55?1.06:.23},t*i).spans);
 for(let k=0;k<8;k++){
  assert.equal(moving.spans[4*k],pieces[k][0]);assert.equal(moving.spans[4*k+1],pieces[k][1]);
  const v=Math.abs(moving.spans[4*k+2]-baseline.spans[4*k+2]);
  assert(v<.178);
  if(i===55)initial+=v;
  if(i>500)final+=v;
  if(i<55)assert.equal(v,0);
  maximum=Math.max(maximum,v)
 }
}
assert(initial>.05&&final<.001&&maximum>.021,'Turn energy must damp to rest');
assert.equal(a.step({...actor,art:'natural'},11).count,0);
assert.equal(a.step(null,12).count,0);
a.step(actor,100);assert.deepEqual(a.step(actor,.04),ornamentRig().step(actor,.04));
console.log('PASS: 855 actor identities, eight lifelong iris palettes, anchored pendulums, frame reuse and lens memory budget.');
