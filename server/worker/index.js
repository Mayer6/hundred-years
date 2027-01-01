const gameOrigin='https://mayer6.github.io';
const slotLength=300000;
const infoPage="<!doctype html><html lang=\"zh-CN\"><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><title>世界推演研究站 · 百年行旅</title><style>\n*{box-sizing:border-box}body{margin:0;background:#f5f3ed;color:#173e38;font:17px/1.75 -apple-system,BlinkMacSystemFont,\"PingFang SC\",sans-serif}main{max-width:780px;margin:auto;padding:clamp(26px,6vw,76px) 22px}h1,h2{font-family:\"Songti SC\",serif;text-wrap:balance}h1{font-size:clamp(30px,6vw,48px);margin:.5em 0 .15em;letter-spacing:.06em}h2{font-size:24px;margin:1.45em 0 .5em}.seal{padding:9px 12px;border:1px solid #883c27;color:#883c27;font-size:16px;letter-spacing:.16em}p{margin:.4em 0 .9em}li{margin-bottom:7px}a{color:#813c2d;font-weight:600}hr{border:0;height:1px;background:#384d3926;margin:2em 0}nav{display:flex;gap:1.2em;flex-wrap:wrap}footer{font-size:15px}\n</style><main><span class=\"seal\">百年行旅</span><h1>世界推演研究站</h1><p>本服务汇集经确认的游戏内统计，用于估计不同处境下的行动与回应。打开本页不会提供游戏样本。</p>\n<h2>只接收四类数字</h2><ul><li>NPC 的职业、环境、互动和回应类别</li><li>时代、开局身份类型、行动选择与结果类别</li><li>难度、得分区间、成就类别与挑战阶段</li><li>游戏内确认的造型组合，包括画风、角色体型与脸型、肤色与下颌、发式和夹克配色的分档</li></ul>\n<h2>哪些内容留在本机</h2>\n<p>不发送角色名、提问、存档、世界种子、位置、图像、照片拟合结果、原始模型、精细面部参数或设备标识。服务端不将网络地址、浏览器信息或账号写入训练库。网络连接仍需经过提供服务的基础设施。</p>\n<p>同意是本研究版游戏的进入条件。你可以在游戏菜单撤回，未提交的样本会清空。已合并的计数没有玩家索引，无法逐人取回或删除。模型只使用最近十三个周次的汇总，过期计数在服务下次处理时清理。短期提交凭据用于防止重复写入，与样本分开保存。</p>\n<hr><footer><nav><a href=\"https://mayer6.github.io/hundred-years/\">回到游戏</a><a href=\"https://github.com/Mayer6/hundred-years\">查看开源项目</a></nav></footer></main></html>";
// Versioned, bounded categorical model. It learns conditional frequencies;
// no free text, persistent client identifier or individual timeline exists.
const revision=1, maximum=32, minSupport=24;
const ranges=[
 [7,13,7,14,8],    // NPC: era, job, climate/time, interaction, response
 [7,7,5,20,8],     // Play: era, role, situation, action, outcome
 [7,4,10,31,3],    // Score: era, difficulty, score band, award, phase
 [1,5,5,5,5]       // Completed, in-game looks only: style, face/skin/hair, palette
];
function recordValid(r){
 if(!Array.isArray(r)||r.length!==7||!r.every(Number.isSafeInteger))return false;
 const [kind,a,b,c,d,e,count]=r;
 if(kind<0||kind>=ranges.length||count<1||count>4)return false;
 return [a,b,c,d,e].every((v,i)=>v>=0&&v<=ranges[kind][i])
}
function validate(body){
 const exact=(o,keys)=>o&&!Array.isArray(o)&&typeof o==='object'&&
   Object.keys(o).sort().join(',')===keys;
 if(!exact(body,'consent,rows,token,v')||body.v!==revision||body.consent!==1||
    typeof body.token!=='string'||!/^([a-f0-9]{32})$/.test(body.token)||
    !Array.isArray(body.rows)||!body.rows.length||body.rows.length>maximum)return false;
 const seen=new Set();
 for(const row of body.rows){
  if(!recordValid(row))return false;
  const key=row.slice(0,6).join('.');
  if(seen.has(key))return false;
  seen.add(key)
 }
 return true
}
// Split sparse contexts by parent feature. Each output is a bounded
// posterior prediction with symmetric smoothing, never an event list.
function fit(bins){
 const heads=[new Map(),new Map(),new Map(),new Map()];
 for(const {kind:k,a,b,c,d,e,n} of bins){
  if(!Number.isSafeInteger(n)||n<=0||!recordValid([k,a,b,c,d,e,1]))continue;
  // Kind 2 carries one checkpoint d=0 plus optional award rows.
  // A multi-award time jump thus contributes exactly one score. Each
  // conditional estimate has its own support threshold.
  const targets=k===0?[[b,c,d,e],[b,8,d,e]]:k===1?(b===6?[]:[[a,c,0,d],[a,c,1,e],[a,c,d+2,e]]):
    k===2?(d===0?[[a,b,0,c],[a,b,e+2,c]]:[[a,b,1,d]]):[[a,b,0,d],[a,c,1,e]];
  for(const [l,m,j,out] of targets){
   const key=[l,m,j].join('.');
   const h=heads[k].get(key)||{context:[l,m,j],weights:[],sum:0};
   // Bound a single input cell's leverage and maintain deterministic ties.
   const q=Math.min(n,16384);
   h.weights[out]=(h.weights[out]||0)+q;h.sum+=q;heads[k].set(key,h)
  }
 }
 return {v:revision,algorithm:'categorical-v1',minimum:minSupport,heads:heads.map((table,k)=>
   [...table.values()].filter(h=>h.sum>=minSupport)
    .sort((x,y)=>y.sum-x.sum||x.context[0]-y.context[0]||x.context[1]-y.context[1]||x.context[2]-y.context[2])
    .slice(0,512).flatMap(h=>{
     const n=k===0?9:k===1?(h.context[2]?9:21):k===2?(h.context[2]===1?32:11):6;
     const row=Array.from({length:n},(_,i)=>h.weights[i]||0);
     const top=Math.max(...row);
     if(top<10)return [];
     const best=row.indexOf(top),confidence=Math.round((top+1)/(h.sum+n)*20)*5;
     return [[...h.context,best,confidence]]
    }))};
}
function cors(req){
 const origin=req.headers.get('Origin');
 if(origin===null)return {};
 if(origin!==gameOrigin&&origin!=='null'&&origin!==new URL(req.url).origin&&
    !/^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:[0-9]{1,5})?$/.test(origin))return null;
 return {'Access-Control-Allow-Origin':origin,'Vary':'Origin',
  'Access-Control-Allow-Methods':'GET, POST, OPTIONS','Access-Control-Allow-Headers':'content-type',
  'Access-Control-Max-Age':'600'}
}
function send(value,status,headers,format='application/json'){
 return new Response(value===null?null:typeof value==='string'?value:JSON.stringify(value),{status,headers:{
  'Content-Type':format+'; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff',
  'Referrer-Policy':'no-referrer','Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'",
  ...headers}})
}
async function read(req){
 if(!/^(application\/json|text\/plain)(?:\s*;\s*charset=utf-8)?$/i.test(req.headers.get('Content-Type')||'')||
   +(req.headers.get('Content-Length')||0)>4096)return null;
 let text='',bytes=0;
 const reader=req.body?.getReader(),decoder=new TextDecoder();
 if(!reader)return null;
 try{
  for(;;){
   const {value,done}=await reader.read();if(done)break;
   bytes+=value.byteLength;
   if(bytes>4096){await reader.cancel();return null}
   text+=decoder.decode(value,{stream:true})
  }
  return JSON.parse(text+decoder.decode())
 }catch{return null}
}
const randomPermit=()=>crypto.randomUUID().replaceAll('-','');
const weekNow=()=>Math.floor(Date.now()/604800000);
const slotNow=()=>Math.floor(Date.now()/slotLength);
function prune(db,week,slot){
 return [db.prepare('DELETE FROM permits WHERE slot < ?').bind(slot-2),
  db.prepare('DELETE FROM lockout WHERE slot < ?').bind(slot-2),
  db.prepare('DELETE FROM evidence WHERE week < ?').bind(week-12),
  db.prepare('DELETE FROM weight_cache WHERE computed < ?').bind(slot-2)]
}
async function ticket(db,headers){
 const slot=slotNow(),token=randomPermit(),week=weekNow();
 const r=await db.batch([
  ...prune(db,week,slot),
  db.prepare('INSERT INTO lockout(slot,total) VALUES (?,1) ON CONFLICT(slot) DO UPDATE SET total=min(total+1,5001)').bind(slot),
  db.prepare('INSERT INTO permits(token,slot,used) SELECT ?,?,0 WHERE (SELECT total FROM lockout WHERE slot=?)<=5000').bind(token,slot,slot)
 ]);
 return r.at(-1).meta.changes===1?send({v:revision,token},200,headers):send({error:'busy'},429,headers)
}
async function collect(db,body,headers){
 const slot=slotNow(),week=weekNow();
 const ok=await db.prepare('SELECT used FROM permits WHERE token=? AND slot>=?').bind(body.token,slot-2).first();
 if(!ok)return send({error:'expired'},403,headers);
 if(ok.used)return send({v:revision,accepted:true,duplicate:true},200,headers);
 // D1 batch is one transaction. The data table never includes a ticket.
 // A concurrent replay can only observe the already consumed permit.
 const writes=body.rows.map(row=>db.prepare(
  'INSERT INTO evidence(week,kind,a,b,c,d,e,n) SELECT ?,?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM permits WHERE token=? AND used=0 AND slot>=?) ON CONFLICT(week,kind,a,b,c,d,e) DO UPDATE SET n=min(1000000,evidence.n+excluded.n)'
 ).bind(week,...row,body.token,slot-2));
 writes.push(db.prepare('UPDATE permits SET used=1 WHERE token=? AND used=0 AND slot>=?').bind(body.token,slot-2));
 // A concurrent cleanup may have removed an expired ticket after
 // the preflight read. Only report success if the transaction actually
 // consumed it, or can still observe a previously consumed ticket.
 writes.push(db.prepare('SELECT used FROM permits WHERE token=? AND slot>=?').bind(body.token,slot-2));
 const result=await db.batch(writes);
 if(result.at(-1).results?.[0]?.used!==1)return send({error:'expired'},403,headers);
 return send({v:revision,accepted:true,duplicate:result.at(-2).meta.changes===0},200,headers)
}
async function model(db,headers){
 const slot=slotNow(),week=weekNow();
 const cached=await db.prepare('SELECT content FROM weight_cache WHERE id=1 AND computed=?').bind(slot).first();
 if(cached)return send(cached.content,200,headers);
 const batch=await db.batch([...prune(db,week,slot),
  db.prepare('SELECT kind,a,b,c,d,e,sum(n) AS n FROM evidence WHERE week>=? GROUP BY kind,a,b,c,d,e ORDER BY n DESC,kind,a,b,c,d,e LIMIT 24000').bind(week-12)]);
 const content=JSON.stringify(fit(batch.at(-1).results));
 await db.prepare('INSERT INTO weight_cache(id,computed,content) VALUES (1,?,?) ON CONFLICT(id) DO UPDATE SET computed=excluded.computed,content=excluded.content').bind(slot,content).run();
 return send(content,200,headers)
}
async function handle(req,env){
 const url=new URL(req.url),path=url.pathname,headers=cors(req);
 if(url.search||!headers)return send({error:'forbidden'},403,{});
 if(req.method==='OPTIONS')return send(null,204,headers);
 if(req.method==='GET'){
  if(path==='/')return send(infoPage,200,headers,'text/html');
  if(path==='/v1/health'){
   const test=await env.DB.prepare('SELECT count(*) AS tables FROM sqlite_schema WHERE type=? AND name IN (?,?,?,?)').bind('table','evidence','permits','weight_cache','lockout').first();
   return send({v:revision,ready:test?.tables===4},test?.tables===4?200:503,headers)
  }
  if(path==='/v1/model')return model(env.DB,headers);
  return send({error:'not-found'},404,headers)
 }
 if(req.method!=='POST'||!['/v1/permit','/v1/submit','/v1/check'].includes(path))return send({error:'not-found'},404,headers);
 const body=await read(req);
 if(path==='/v1/permit'){
  if(!body||Object.keys(body).sort().join(',')!=='consent,v'||body.v!==revision||body.consent!==1)return send({error:'consent'},400,headers);
  return ticket(env.DB,headers)
 }
 if(!validate(body))return send({error:'invalid'},400,headers);
 if(path==='/v1/check')return send({v:revision,valid:true,stored:false},200,headers);
 return collect(env.DB,body,headers)
}
export {recordValid,validate,fit};
export default {async fetch(req,env){
 try{return await handle(req,env)}catch{return send({error:'unavailable'},503,cors(req)||{})}
}};
