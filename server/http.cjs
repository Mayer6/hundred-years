'use strict';
const http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const {openStore}=require('./store.cjs');
const {checkInput}=require('./model.cjs');
const People=require('./people.cjs');
const lab=fs.readFileSync(path.join(__dirname,'lab.html'),'utf8');
function createServer(file){
 const store=openStore(file);
 const server=http.createServer(async(req,res)=>{
  res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('Referrer-Policy','no-referrer');
  res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'");
  const json=(code,body)=>{res.writeHead(code,{'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify(body))};
  try{
   const allowedHost=['127.0.0.1','localhost'].map(x=>x+':'+server.address().port);
   checkInput(allowedHost.includes(req.headers.host),'仅限本机实验服务',403);
   checkInput(!req.headers.origin||req.headers.origin==='http://'+req.headers.host,'拒绝跨站请求',403);
   const u=new URL(req.url,'http://'+req.headers.host),parts=u.pathname.split('/').filter(Boolean);
   const num=(k,d)=>u.searchParams.has(k)?Number(u.searchParams.get(k)):d;
   async function body(){
    checkInput(/^application\/json(?:;|$)/i.test(req.headers['content-type']||''),'需要 JSON 请求',415);
    let n=0,buf=[];
    for await(const b of req){n+=b.length;checkInput(n<=16384,'请求过大',413);buf.push(b)}
    try{return JSON.parse(Buffer.concat(buf).toString('utf8'))}catch{checkInput(false,'JSON 格式错误')}
   }
   if(req.method==='GET'&&(u.pathname==='/play'||u.pathname==='/town-player.js'||/^\/src\/[a-z-]+\/[a-zA-Z0-9-]+\.js$/.test(u.pathname))){
    // Strictly allow only actual game JS under src and the two new
    // player files; never expose server data, database or arbitrary paths.
    const page=u.pathname==='/play',local=u.pathname==='/town-player.js';
    const file=page?path.join(__dirname,'town-player.html'):local?path.join(__dirname,'town-player.js'):path.resolve(__dirname,'..','.'+u.pathname);
    if(!fs.existsSync(file)||!fs.statSync(file).isFile())return json(404,{error:'资源不存在'});
    res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; connect-src 'self'; worker-src 'self' blob:; img-src 'self' data: blob:; base-uri 'none'; frame-ancestors 'none'");
    res.writeHead(200,{'Content-Type':page?'text/html; charset=utf-8':'application/javascript; charset=utf-8'});return res.end(fs.readFileSync(file));
   }
   if(req.method==='GET'&&u.pathname==='/'){res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});return res.end(lab)}
   if(req.method==='GET'&&u.pathname==='/v1/world-packs')return json(200,[require('../worlds/history-example.json'),require('../worlds/fiction-example.json'),require('../worlds/myth-example.json'),require('../worlds/author-example.json')]);
   if(req.method==='GET'&&u.pathname==='/v1/transition-model')return json(200,require('../training/transition.cjs').report());
   if(req.method==='GET'&&u.pathname==='/v1/historical-figures')return json(200,store.figures(num('version',undefined)));
   if(req.method==='GET'&&u.pathname==='/v1/historical-coverage'){const version=num('version',require('./global.cjs').registryVersion);checkInput([1,2,3].includes(version),'未知历史人物名录版本');return json(200,require('./global.cjs').coverage(require('./model.cjs').ChronicleLives,require('./model.cjs').starts,version))}
   if(req.method==='GET'&&u.pathname==='/v1/tang-evidence')return json(200,{records:require('./tang-evidence.cjs').list({year:num('year',undefined),q:u.searchParams.get('q')??''}),meaning:'记录日期按其证据类型区分；纪念碑或死亡记录不是活人活动。'});
   if(req.method==='GET'&&u.pathname==='/v1/historical-attestations/metadata')return json(200,require('./epigraphy.cjs').metadata());
   if(req.method==='GET'&&u.pathname==='/v1/historical-attestations')return json(200,require('./epigraphy.cjs').search({year:num('year',undefined),q:u.searchParams.get('q')??'',country:u.searchParams.get('country')??'',status:u.searchParams.get('status')??'',offset:num('offset',0),limit:num('limit',50)}));
   if(req.method==='GET'&&parts.length===3&&parts[0]==='v1'&&parts[1]==='historical-attestations'){const a=require('./epigraphy.cjs').inscription(parts[2]);return a?json(200,a):json(404,{error:'铭文不存在'})}
   if(req.method==='GET'&&u.pathname==='/v1/historical-candidates')return json(200,People.search({year:num('year',undefined),occupation:u.searchParams.get('occupation')??undefined,q:u.searchParams.get('q')??'',offset:num('offset',0),limit:num('limit',50)}));
   if(req.method==='GET'&&parts.length===3&&parts[0]==='v1'&&parts[1]==='historical-candidates'){const p=People.person(parts[2]);return p?json(200,p):json(404,{error:'人物不存在'})}
   if(req.method==='GET'&&u.pathname==='/health')return json(200,{ok:true,mode:'local-world-lab',storage:'SQLite WAL',sqliteVersion:store.sqlite.version});
   if(parts[0]!=='v1'||parts[1]!=='worlds')return json(404,{error:'路径不存在'});
   if(parts.length===2&&req.method==='POST')return json(201,store.create(await body()));
   if(!/^[a-f0-9-]{36}$/.test(parts[2]||''))return json(404,{error:'时间线不存在'});
   const id=parts[2],action=parts[3];
   if(parts.length===3&&req.method==='GET')return json(200,store.snapshot(id,num('region',0)));
   if(parts.length!==4)return json(404,{error:'路径不存在'});
   if(req.method==='GET'&&action==='points')return json(200,store.points(id,num('limit',100),num('offset',0)));
   if(req.method==='POST'&&action==='forks')return json(201,store.fork(id,await body()));
   if(req.method==='POST'&&action==='commands')return json(200,store.mutate(id,await body()));
   if(req.method==='GET'&&action==='exposures')return json(200,store.exposure(id,num('region',undefined)));
   if(req.method==='GET'&&action==='contacts')return json(200,store.contacts(id,num('limit',50),num('offset',0)));
   if(req.method==='GET'&&action==='render-state')return json(200,store.renderState(id));
   if(req.method==='GET'&&action==='scene')return json(200,store.scene(id,num('region',0),num('offset',0)));
   if(req.method==='GET'&&action==='live-view')return json(200,store.liveView(id));
   if(req.method==='GET'&&action==='art-target')return json(200,store.artTarget(id,u.searchParams.get('personId')));
   if(req.method==='GET'&&action==='stories')return json(200,store.stories(id,num('region',0),u.searchParams.get('diagnostic')==='1'));
   if(req.method==='GET'&&action==='commitments')return json(200,store.commitments(id,u.searchParams.get('personId')??undefined));
   if(req.method==='GET'&&action==='audit')return json(200,store.audit(id,num('limit',100),num('offset',0)));
   return json(404,{error:'路径不存在'})
  }catch(e){
   if(res.headersSent)return res.end();
   const status=e.status||500;
   if(status===500)console.error(e);
   json(status,{error:status===500?'世界模型内部校验失败':e.message});
  }
 });
 server.requestTimeout=15000;server.headersTimeout=10000;server.keepAliveTimeout=5000;
 server.on('close',()=>store.close());
 return server
}
if(require.main===module){
 const file=process.argv[2],port=Number(process.argv[3]||8799);
 if(!file||/^(?:[A-Za-z]+:\/\/|\\\\|\/\/)/.test(file)||!Number.isInteger(port)||port<0||port>65535){console.error('Usage: node server/http.cjs /path/to/local.sqlite [port]');process.exit(2)}
 const server=createServer(path.resolve(file));server.listen(port,'127.0.0.1',()=>console.log(JSON.stringify({port:server.address().port,mode:'local-world-lab'})));
 for(const signal of ['SIGINT','SIGTERM'])process.on(signal,()=>server.close(()=>process.exit(0)))
}
module.exports={createServer};
