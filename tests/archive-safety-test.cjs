'use strict';
// Real game controller + synthetic contact rows, isolated in-memory storage.
const assert=require('node:assert/strict'),{make}=require('./social-integration.cjs');
const clone=p=>JSON.parse(JSON.stringify(p));
const oldKey='hundred-years/v1/auto',newKey='hundred-years/v2/auto';
const count=65000,seed=618729;
function seal(app,p){delete p.check;p.check=app.fingerprint(p);return p}
function fresh(){const e=make();e.app.start(seed,'都城',{},9,true);return e}
async function run(){
 const first=fresh(),a=first.app;
 assert.equal(a.packet().version,'hy-2');
 const baseline=first.snapshot(),legacy=seal(a,{...clone(baseline),version:'hy-1'});
 assert.deepEqual(a.verify(legacy),a.state);
 const large=clone(baseline);
 large.contacts.rows=Array.from({length:count},(_,i)=>['n'+(1000+i)+'g0','居民甲乙',i,false,-7200,0,Math.floor((1000+i)/1000),'工坊织工',0,32400,0]);
 seal(a,large);
 const text=JSON.stringify(large),bytes=Buffer.byteLength(text);
 assert(bytes>4000000&&bytes<a.archiveMaxBytes);a.verify(large);
 assert.equal(a.archiveText(text),text);
 const broken=seal(a,clone(large));delete broken.contacts;seal(a,broken);assert.throws(()=>a.verify(broken),/必须保留接触人口/);
 const badVersion=seal(a,{...clone(large),version:'hy-3'});assert.throws(()=>a.verify(badVersion));
 const loaded=make({saved:new Map([[oldKey,JSON.stringify(legacy)]])});
 await loaded.upload(large);
 assert.equal(loaded.app.modal,'confirm');
 loaded.button('applyLoad');
 const live=loaded.snapshot();
 assert.equal(live.version,'hy-2');assert.deepEqual(live.contacts.rows,large.contacts.rows);
 assert.equal(loaded.saved.get(oldKey),JSON.stringify(legacy));
 loaded.button('book');assert.match(loaded.content(),/旧版存档/);
 loaded.button('loadLegacy:auto');assert.equal(loaded.app.modal,'confirm');loaded.button('close');
 assert.deepEqual(loaded.snapshot().contacts.rows,large.contacts.rows);
 assert.equal(JSON.parse(loaded.saved.get(newKey)).contacts.rows.length,count);
 const reopened=make({saved:loaded.saved});reopened.button('load:auto');
 assert.deepEqual(reopened.snapshot().contacts.rows,large.contacts.rows);
 // An oversized file must not replace the live world or the prior slot.
 await reopened.el('upload').onchange({target:{value:'x',files:[{size:a.archiveMaxBytes+1,text:async()=>text}]}});
 assert.deepEqual(reopened.snapshot().contacts.rows,large.contacts.rows);
 assert.match(reopened.el('toast').textContent,/超过 32 MiB/);
 const old=JSON.stringify(baseline),quota=make({saved:new Map([[newKey,old],[oldKey,JSON.stringify(legacy)]]),quota:128*1024});
 await quota.upload(large);assert.equal(quota.app.modal,'confirm');quota.button('applyLoad');
 assert.equal(quota.snapshot().contacts.rows.length,count,'valid large import should remain in memory');
 assert.equal(quota.saved.get(newKey),old,'quota failure must preserve previous autosave bytes');
 assert.equal(quota.saved.get(oldKey),JSON.stringify(legacy),'legacy slot changed');
 assert(!quota.el('saveWarning').hidden);quota.button('home');assert(quota.app.state,'unsaved large world was discarded');
 assert.equal(quota.snapshot().contacts.rows.length,count);
 quota.button('book');assert.match(quota.content(),/当前进度尚未保存/);
 let prevented=false;quota.handlers.beforeunload({preventDefault(){prevented=true}});assert(prevented);
 // Revocation must never discard an unsaved archive on quota failure,
 // or allow unrelated UI actions to resume play without consent.
 quota.button('study');quota.button('withdraw');quota.button('withdrawNow');
 assert.equal(quota.app.Research.allowed,false);assert.equal(quota.app.modal,'withdrawRecovery');
 assert.equal(quota.snapshot().contacts.rows.length,count);assert.equal(quota.saved.get(newKey),old);
 quota.press('Escape');assert.equal(quota.app.modal,'withdrawRecovery');
 quota.button('actions');assert.equal(quota.app.modal,'withdrawRecovery');
 quota.button('home');assert.equal(quota.app.modal,'withdrawRecovery');
 quota.button('leaveUnsaved');assert(!quota.app.state);assert.equal(quota.saved.get(newKey),old);

 // Previous development hy-1 files with contacts upgrade on read, never
 // discard identities. Old slot remains untouched even on same origin.
 const prior=seal(a,{...clone(large),version:'hy-1'});
 const oldStorage=new Map([[oldKey,JSON.stringify(prior)]]);
 const migrate=make({saved:oldStorage});migrate.button('load:auto');
 assert.equal(migrate.snapshot().version,'hy-2');
 assert.deepEqual(migrate.snapshot().contacts.rows,large.contacts.rows);
 assert.equal(oldStorage.get(oldKey),JSON.stringify(prior));
 // A corrupt new namespace is not silently replaced by an old save.
 const corrupt=make({saved:new Map([[newKey,'{broken'],[oldKey,JSON.stringify(legacy)]])});
 corrupt.button('enter');assert.equal(corrupt.app.modal,'replace');
 corrupt.button('book');assert.match(corrupt.content(),/存档无法读取/);
 assert.equal(corrupt.saved.get(newKey),'{broken');assert.match(corrupt.content(),/旧版存档/);
 // Sight-only contact checkpoint: no economic operation is required.
 const sight=fresh(),s=sight.app;
 const p={personId:'n123456g0',name:'见过的居民',seed:7,female:false,bornDay:-9000,joinedDay:0,region:123,job:'农人'};
 assert(s.society.contacts.see(p,0,32400,0));
 assert(s.contactDirty());s.step(5100);
 assert(s.read('auto').contacts.rows.some(row=>row[0]===p.personId));
 assert(!s.contactDirty());
 console.log(JSON.stringify({bytes,contacts:count,oldVersionPreserved:true,largeImportAndReopen:true,quotaOldSlotPreserved:true,withdrawQuotaPreserved:true,sightCheckpoint:true}));
}
run().catch(e=>{console.error(e);process.exitCode=1});
