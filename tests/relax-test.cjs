'use strict';
const assert=require('node:assert/strict'),{openStore}=require('../server/store.cjs'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'hy-relax-')),file=path.join(dir,'world.sqlite');
let store=openStore(file),w=store.create({era:'tang',seed:618729}),id=w.id,seq=0;
const act=(action,more={})=>{w=store.mutate(id,{kind:'relax',region:3,action,commandId:'r'+(++seq),expectedRevision:w.revision,...more});return w};
try{
 const original=w;assert(w.relax.fish.castable);assert.throws(()=>act('harvest'),/成熟/);assert.throws(()=>act('cast',{region:2}),/实验/);
 act('cast');assert.equal(w.day,original.day);assert.equal(w.state.food,original.state.food);assert.throws(()=>act('cast'),/已有浮漂/);
 const cast=w,correct=cast.relax.fish.drift,reel={kind:'relax',action:'reel',direction:correct,region:3,expectedRevision:w.revision,commandId:'reel'};
 w=store.mutate(id,reel);assert.equal(w.effect.foodProduced,1);assert.equal(w.day,1);assert.equal(w.state.food,original.state.food+1);assert.equal(JSON.stringify(store.mutate(id,reel)),JSON.stringify(w));assert.throws(()=>store.mutate(id,{...reel,direction:'left'===correct?'right':'left'}),/不同操作/);
 assert.throws(()=>act('reel',{direction:correct}),/没有有效浮漂/);
 const preSow=w;act('sow');assert.equal(w.state.food,preSow.state.food-1);assert.equal(w.relax.garden.plot.growthDays,1);assert.throws(()=>act('sow'),/已有田地/);assert.throws(()=>act('harvest'),/成熟/);act('water');assert.throws(()=>act('water'),/重复/);
 w=store.mutate(id,{kind:'wait',days:4,commandId:'grow',expectedRevision:w.revision});assert(w.relax.garden.plot.ready);
 const before=w,req={kind:'relax',action:'harvest',region:3,expectedRevision:w.revision,commandId:'harvest'};w=store.mutate(id,req);assert(w.effect.foodProduced>=4&&w.effect.foodProduced<=5);assert.equal(w.state.food,before.state.food+w.effect.foodProduced);assert.equal(w.relax.garden.plot,null);assert.equal(JSON.stringify(store.mutate(id,req)),JSON.stringify(w));
 const hash=w.stateHash,rev=w.revision;
 const fork=store.fork(id,{expectedRevision:rev,commandId:'fork',label:'独立田园'});assert.deepEqual(fork.relax,w.relax);store.mutate(fork.id,{kind:'relax',action:'sow',region:3,expectedRevision:0,commandId:'branch-sow'});assert.equal(store.snapshot(id).stateHash,hash);
 store.close();store=openStore(file);w=store.snapshot(id);assert.equal(w.stateHash,hash);assert.equal(w.revision,rev);assert.equal(w.relax.garden.harvests,1);assert.equal(w.relax.fish.caught,1);
 console.log(JSON.stringify({caught:w.relax.fish.caught,harvested:w.relax.garden.harvested,day:w.day,food:w.state.food,revision:w.revision,restart:true,fork:true,idempotent:true,invalidActionsRejected:true}));
}finally{store.close();fs.rmSync(dir,{recursive:true,force:true})}
