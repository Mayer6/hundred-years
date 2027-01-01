import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import handler,{recordValid,validate,fit} from './worker/index.js';
const data=new DatabaseSync(':memory:');
data.exec(readFileSync(new URL('./drizzle/0000_learning.sql',import.meta.url),'utf8').replaceAll('--> statement-breakpoint',''));
const DB={prepare(sql){
 const stmt=data.prepare(sql);
 return {args:[],bind(...args){this.args=args;return this},first(){return stmt.get(...this.args)},
 run(){if(stmt.columns().length)return {results:stmt.all(...this.args)};
 return {meta:stmt.run(...this.args)}}}
},batch(rows){
 data.exec('BEGIN');
 try{const r=rows.map(x=>x.run());data.exec('COMMIT');return r}
 catch(e){data.exec('ROLLBACK');throw e}
}};
const send=(path,obj,origin='https://mayer6.github.io',method=obj?'POST':'GET')=>handler.fetch(
 new Request('https://example.test'+path,{method,headers:{Origin:origin,'Content-Type':'text/plain;charset=UTF-8'},body:obj&&JSON.stringify(obj)}),{DB});
const qty=(table='evidence')=>data.prepare('SELECT count(*) AS n FROM '+table).get().n;
const sum=()=>data.prepare('SELECT sum(n) AS n FROM evidence').get().n;
const grant=async(origin)=>{const r=await send('/v1/permit',{v:1,consent:1},origin);
 assert.equal(r.status,200);return (await r.json()).token};
const packet=async()=>({v:1,consent:1,token:await grant(),rows:[[0,3,5,1,2,5,4],[1,2,4,3,6,5,4],[2,1,1,5,19,1,4],[3,1,0,2,3,1,4]]});
assert.equal((await send('/v1/health')).status,200);
assert.equal((await send('/v1/permit',{v:1,consent:0})).status,400);assert.equal(qty('permits'),0);
assert.equal((await send('/v1/permit',{v:1,consent:1},'https://other.test')).status,403);
for(const allowed of ['null','https://mayer6.github.io','http://localhost:8000','http://127.0.0.1:5321']){
 const r=await send('/v1/submit',undefined,allowed,'OPTIONS');assert.equal(r.status,204);
 assert.equal(r.headers.get('Access-Control-Allow-Origin'),allowed);
 assert(!r.headers.has('Access-Control-Allow-Credentials'))
}
const b=await packet();assert(validate(b));
assert.equal((await send('/v1/check',b)).status,200);
for(const bad of [{...b,consent:0},{...b,name:'x'},{...b,id:'x'},{...b,ip:'x'},{...b,seed:9},
 {...b,token:0},{...b,rows:[...b.rows,b.rows[0]]},{...b,rows:[]},{...b,rows:[['3',1,2,3,4,5,1]]},
 {...b,rows:[[-1,1,1,1,1,1,1]]},{...b,rows:[[3,1,2,3,4,6,1]]},{...b,rows:[[0,1,2,3,4,5,999]]},
 {...b,rows:[[0,1,2,3,4,5,3],['text',1,2,3,4,5,6]]},{...b,rows:Array(50).fill([0,1,2,3,4,5,1])},
 {...b,rows:[[0,3,5,1,2,5,1,'tip']]},{...b,notes:'x'.repeat(8192)}]){
 assert.equal((await send('/v1/submit',bad)).status,400)
}
assert.equal(qty(),0);
assert.equal((await send('/v1/submit',{...b,token:'0'.repeat(32)})).status,403);
const expiring=await packet();
const normalBatch=DB.batch;
DB.batch=function(rows){
 data.prepare('DELETE FROM permits WHERE token=?').run(expiring.token);
 return normalBatch.call(this,rows)
};
const expiredRace=await send('/v1/submit',expiring);
assert.equal(expiredRace.status,403);assert.equal((await expiredRace.json()).error,'expired');
assert.equal(qty(),0);DB.batch=normalBatch;
const responses=await Promise.all([send('/v1/submit',b),send('/v1/submit',b)]);
assert(responses.every(r=>r.ok));assert.equal(qty(),4);assert.equal(sum(),16);
const r=await send('/v1/submit',b);assert((await r.json()).duplicate);assert.equal(sum(),16);
const silent=await(await send('/v1/model')).json();assert(silent.heads.every(h=>!h.length));
for(let j=0;j<6;j++)assert((await send('/v1/submit',await packet(),'null')).ok);
assert.equal(sum(),112);assert.equal(qty(),4);
data.exec('DELETE FROM weight_cache');
const learned=await(await send('/v1/model')).json();
assert(learned.heads.every(h=>h.length>0));
assert(!learned.heads[2].some(x=>x[2]===0),'Award rows must not vote on score');
assert(learned.heads[1].some(v=>v[2]===8&&v[3]===5),'Outcome conditional on trade');
assert.equal(fit([{kind:1,a:3,b:6,c:0,d:8,e:2,n:80}]).heads[1].length,0);
const several=fit([{kind:2,a:3,b:2,c:5,d:0,e:1,n:30},
 {kind:2,a:3,b:2,c:9,d:1,e:1,n:16},{kind:2,a:3,b:2,c:9,d:2,e:1,n:26},
 {kind:2,a:3,b:2,c:2,d:0,e:0,n:8}]);
assert.equal(several.heads[2].find(h=>h[2]===0)[3],5);
assert.equal(several.heads[2].find(h=>h[2]===3)[3],5);
assert(!several.heads[2].some(h=>h[2]===2));
assert.equal(several.heads[2].find(h=>h[2]===1)[3],2);
assert(learned.heads[0].some(q=>q[0]===5&&q[1]===1&&q[2]===2&&q[3]===5));
assert.equal((await send('/v1/evidence')).status,404);
assert.equal((await send('/v1/model?token=test')).status,403);
const schema=data.prepare('PRAGMA table_info(evidence)').all().map(x=>x.name);
assert.deepEqual(schema,['week','kind','a','b','c','d','e','n']);
const exp=await packet();
data.exec('UPDATE permits SET slot=0;UPDATE evidence SET week=0;UPDATE weight_cache SET computed=0;');
await grant();assert.equal(qty(),0);assert.equal(qty('permits'),1);
assert.equal((await send('/v1/submit',exp)).status,403);
assert.deepEqual((await(await send('/v1/model')).json()).heads,[[],[],[],[]]);
console.log('PASS allowlists, rejection, concurrent dedupe, aggregation, support threshold, fitted heads, retention, private evidence and CORS.');
