'use strict';
// The optional surface library can use two local files, or no files.
// This test verifies the exact artifacts and simulates image callbacks
// and hardware failures without network, external tools or a real GPU.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const base=path.join(__dirname,'..');
const read=file=>fs.readFileSync(path.join(base,file),'utf8');
const sha=bytes=>crypto.createHash('sha256').update(bytes).digest('hex');
const manifest=JSON.parse(read('docs/real-material-sources.json'));
assert.deepEqual(manifest.generated.tiles,['wood','clay','dirt','grass','linen','leather','stone','female_skin','male_skin']);
assert.equal(manifest.scene.length,7);assert.equal(manifest.skin.length,2);
for(const entry of [...manifest.scene,...manifest.skin,manifest.projection_mesh]){
 assert.equal(entry.license,'CC0-1.0');
 if(entry.files)assert.equal(entry.files.length,4);
 for(const file of entry.files||[entry])assert.match(file.sha256,/^[a-f0-9]{64}$/)
}
const parts=new Map();
for(const key of ['color','normal']){
 const described=manifest.generated[key],count=key==='color'?1:8;
 assert.equal(described.parts.length,count);
 const data=described.parts.map((part,index)=>{
  const name='src/textures/'+key+'-'+(index+1)+'.js';
  assert.equal(name,part.path);
  const text=read(name);assert.equal(sha(text),part.sha256);
  assert.equal(Buffer.byteLength(text),part.bytes);
  const start='// CC0-1.0 | '+key+' WebP | '+(index+1)+'/'+count+" | docs/ASSET-SOURCES.md\ndocument.currentScript.hyAtlasData='";
  assert(text.startsWith(start)&&text.endsWith("';\n"));
  const b64=text.slice(start.length,-3);
  assert.equal(Buffer.from(b64,'base64').toString('base64'),b64);
  if(index<count-1)assert.equal(b64.length,655360);
  parts.set(name,b64);
  return b64
 }).join('');
 const raw=Buffer.from(data,'base64');
 assert.equal(sha(raw),described.sha256);assert.equal(raw.length,described.bytes);
 assert.equal(raw.toString('ascii',0,4),'RIFF');assert.equal(raw.toString('ascii',8,12),'WEBP');
 assert.equal(raw.length,raw.readUInt32LE(4)+8);
 let size;
 for(let offset=12;offset+8<raw.length;){
  const type=raw.toString('ascii',offset,offset+4),length=raw.readUInt32LE(offset+4),i=offset+8;
  assert(['VP8X','ALPH','VP8L','VP8 '].includes(type),type);
  assert(i+length<=raw.length);
  if(type==='VP8X')size=[1+raw.readUIntLE(i+4,3),1+raw.readUIntLE(i+7,3)];
  else if(type==='VP8L'){
   assert.equal(raw[i],47);const hdr=raw.readUInt32LE(i+1);size=[1+(hdr&16383),1+((hdr>>>14)&16383)]
  }else if(type==='VP8 ')size=[raw.readUInt16LE(i+6)&16383,raw.readUInt16LE(i+8)&16383];
  offset=i+length+(length%2)
 }
 assert.deepEqual(size,[1536,1536])
}
const files=[...parts.keys()];
assert.deepEqual(files,manifest.distribution.files);
const code=read('src/graphics/real-materials.js');
const tick=()=>new Promise(done=>setImmediate(done));
function fixture({protocol='file:',fail=false,wrong=false,throwUpload=false,brokenResize=false,lose=false,cut=false}={}){
 const active=new Set(),uploads=[],urls=[],values={},events=[];
 let handle=0,unit=0,invocations=0;
 const gl=new Proxy({
  TEXTURE0:100,MAX_TEXTURE_SIZE:2,getParameter:id=>id===2?4096:1,
  createTexture(){const t=++handle;active.add(t);return t},
  deleteTexture(t){assert(active.delete(t))},
  activeTexture(index){unit=index-100;assert([0,12,13].includes(unit))},
  bindTexture(_,t){assert(active.has(t))},
  texImage2D(...args){if(throwUpload&&unit===13)throw Error('unavailable');
   const src=args.at(-1);uploads.push({unit,w:src.naturalWidth??src.width,h:src.naturalHeight??src.height})},
  generateMipmap(){},texParameteri(){},
  pixelStorei(...args){events.push(args)},
  uniform1i(k,v){values[k]=v},uniform1f(k,v){values[k]=v}
 },{get:(s,k)=>s[k]??k});
 class Image{
  set src(url){
   assert.equal(this.referrerPolicy,'no-referrer');assert(url.startsWith('data:image/webp;base64,'));
   const raw=Buffer.from(url.split(',')[1],'base64');
   assert([manifest.generated.color.sha256,manifest.generated.normal.sha256].includes(sha(raw)));
   this.naturalWidth=wrong?32:1536;this.naturalHeight=1536;
   queueMicrotask(()=>fail?this.onerror():this.onload())
  }
 }
 const pending=new Set();
 const document={head:{append(tag){
  assert.equal(tag.referrerPolicy,'no-referrer');assert(tag.async);
  const path=tag.src.split('?')[0];assert(parts.has(path));urls.push(tag.src);pending.add(tag);
  const value=parts.get(path);
  queueMicrotask(()=>{
   if(lose&&path.endsWith('-4.js'))return tag.onerror();
   tag.hyAtlasData=cut?value.slice(1):value;tag.onload()
  })
 }},createElement(name){if(name==='script')return {remove(){assert(!this.hyAtlasData);assert(pending.delete(this))}};
  assert.equal(name,'canvas');return {getContext(){return brokenResize?null:{drawImage(){}}}}}};
 const create=Function('Image','location','document',code+';return makeRealMaterialBank')(Image,{protocol},document);
 const bank=create(gl,()=>invocations++),shader={realReady:'ready',realNormal:'normal',realTint:'tint'};
 return {active,uploads,urls,values,bank,events,pending,bind(){bank.bind(shader);assert.equal(unit,0)},get notifications(){return invocations}}
}
(async()=>{
 for(const protocol of ['file:','https:']){
  const f=fixture({protocol});f.bank.prepare(1);f.bind();
  assert(!f.bank.ready&&f.bank.loading&&f.values.ready===0);
  assert.deepEqual(f.urls,files.map(n=>n+(protocol==='file:'?'':'?v=0.9.1')));
  await tick();assert.equal(f.notifications,1);assert(!f.bank.loading);
  for(const q of [.67,.67,1,1.24,1,.67]){
   f.bank.prepare(q);f.bind();assert(f.bank.ready);
   assert.equal(f.bank.size,q<1?768:1536);assert.deepEqual(f.values,{tint:12,normal:13,ready:1});
   assert.equal(f.active.size,3)
  }
  assert.deepEqual(f.uploads.filter(u=>u.w).map(x=>x.w),[768,768,1536,1536,768,768]);
  assert.equal(f.notifications,1);f.bank.destroy();assert.equal(f.active.size,0);
  f.bank.prepare(1);f.bind();assert.equal(f.urls.length,9);assert(!f.pending.size);assert.equal(f.active.size,2);
  f.bank.dispose();f.bank.prepare(1);assert.equal(f.active.size,0)
 }
 for(const flag of ['fail','wrong','brokenResize','throwUpload','lose','cut']){
  const f=fixture({[flag]:true});f.bank.prepare(.67);await tick();
  f.bank.prepare(.67);f.bind();assert(f.bank.failed&&!f.bank.ready,flag);
  assert.equal(f.values.ready,0);assert.equal(f.active.size,1);f.bank.dispose();assert(!f.active.size)
 }
 const late=fixture();late.bank.prepare(1);late.bank.dispose();await tick();
 assert.equal(late.notifications,0);assert.equal(late.active.size,0);assert(!late.pending.size);
 const runtime=read('src/graphics/renderer.js');assert(runtime.includes('const slot=11;'));
 assert(runtime.includes('realBank.destroy()')&&runtime.includes('realBank.bind(main)'));
 assert(!read('workshop.html').includes('graphics/real-materials.js'));
 console.log('PASS two local CC0 atlases, metadata, origin, file mode, upload budget, quality switching, fallback, late decode and texture isolation.')
})().catch(e=>{console.error(e.stack);process.exitCode=1});
