'use strict';
// Node only. Exercise the shipping control tree and local image pipeline with
// synthetic turnarounds. No browser, network, user files or file picker.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const installed=path.join(__dirname,'../src/ui/reference-views.js');
const source=fs.readFileSync(fs.existsSync(installed)?installed:path.join(__dirname,'reference-views.js'),'utf8');
const boot=source.replace('return {mount}\n})();','return {mount,header,segment,automaticCount,bounds,stroke,inside,alignedFrame,pieces,fresh,ready,cuts,downsample}\n})();');
const {mount,header,segment,automaticCount,bounds,stroke,inside,alignedFrame,pieces,fresh,ready,cuts,downsample}=
 Function('createImageBitmap',boot+';return ReferenceViews')(
  async file=>{if(file.wait)await file.wait;return {...file.frame,close(){}}});
const {min,max,round,abs,ceil,floor}=Math;
function sheet(n,{alpha=false,permute=false}={}){
 const h=208,w=n*103,pixels=new Uint8ClampedArray(w*h*4),width=w,height=h;
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const k=(y*w+x)*4,v=131+round(x/w*23+y/h*27)+((13*x+19*y)%5)-2;
  pixels.set([v+2,v+1,v+2,alpha?0:255],k)
 }
 const put=(x,y,w0,h0,c)=>{
  for(let j=0;j<h0;j++)for(let i=0;i<w0;i++)pixels.set(c,((y+j)*w+x+i)*4)
 };
 for(let i=0;i<n;i++){
  const x=103*i+51+(permute?[15,-1,0,4,-15][i]:0),a=i%2?14:21;
  const ink=[27,21,34,255],skin=[217,153,123,255];
  put(x-9,4,18,26,skin);put(x-10,2,20,8,ink);put(x-a,25,a*2,67,[104,52,42,255]);
  put(x-a,77,2*a,22,[42,45,39,255]);put(x-a+4,98,a-5,77,skin);put(x+1,98,a-5,72,skin);
  put(x-a+2,157,a-2,32,ink);put(x+1,157,a-1,32,ink);
  put(x-a-17,29,17,8,skin);put(x-a-17,29,6,55,ink);
  // Detached sign and detached bright speck should disappear.
  put(x-21,195,44,10,[32,38,42,255]);put(x-31,8,2,2,ink)
 }
 return {width,height,pixels}
}
const countMask=mask=>mask.reduce((s,v)=>s+(v>=128),0);
function opaque(r){
 const a=new Uint8Array(r.width*r.height);
 for(let i=0;i<a.length;i++)a[i]=r.pixels[4*i+3];return a
}
const encoded=(frame,wait)=>{
 const bytes=Buffer.alloc(26);
 bytes.writeUInt32BE(0x89504e47,0);bytes.writeUInt32BE(0x0d0a1a0a,4);
 bytes.writeUInt32BE(frame.width,16);bytes.writeUInt32BE(frame.height,20);
 return {frame,size:bytes.length,slice:()=>({arrayBuffer:async()=>new Uint8Array(bytes).buffer}),wait}
};
function masks(){
 assert(!ready([])&&!ready([{angle:0}]));
 for(const n of [180,-180,1,29,157,-155,0])assert(!ready([{angle:0},{angle:n}]));
 for(const n of [-150,30,45,90,147,33])assert(ready([{angle:0},{angle:n}]));
 for(let n=1;n<=5;n++){
  for(const alpha of [false,true])for(const permute of [false,true]){
   const raw=sheet(n,{alpha,permute});
   assert.equal(automaticCount(raw),n,'detection '+[n,alpha,permute]);
   const components=n===1?[raw]:pieces(raw,n);
   assert.equal(components.length,n);
   assert.equal(components.reduce((v,q)=>v+q.width,0),raw.width);
   for(let i=0;i<n;i++){
    const q=components[i],item=fresh(q,[0,90,180,-90,33][i]);
    const b=item.box;
    assert.equal(b.y,2);assert.equal(b.height,187);assert(b.x>0&&b.x+b.width<q.width,'bad gutter '+[n,i,alpha,permute]);
    assert.equal(item.mask.slice(192*q.width).some(Boolean),false);
    const a=alignedFrame(item,129),m=opaque(a),rect=bounds(m,129,129);
    assert.equal(rect.y,0);assert.equal(rect.height,129);assert(rect.width<51&&rect.width>18);
    assert(abs(rect.x+rect.width*.5-64.5)<1.7);
    assert.equal(a.angle,item.angle);assert.equal(a.pixels.length,129*129*4);
    const immutable=q.pixels.slice();const size=countMask(item.mask);stroke(item,{x:b.x,y:39},{x:b.x+10,y:121},9,0);
    const erased=countMask(item.mask);assert(erased<size);
    stroke(item,{x:b.x,y:39},{x:b.x+10,y:121},9,255);
    assert(countMask(item.mask)>=size);assert.deepEqual(q.pixels,immutable);
    item.mirror=true;
    const mid=inside(item,.5,.5);assert.equal(mid.x,item.crop.x+item.crop.width/2);
    item.mask=segment(q);const mirrored=alignedFrame(item,129);
    for(let p=0;p<129;p+=3)for(let j=0;j<129;j+=7){
     const k=(j*129+p)*4,a1=(j*129+128-p)*4;
     for(let channel=0;channel<4;channel++)assert(abs(a.pixels[k+channel]-mirrored.pixels[a1+channel])<=1)
    }
   }
  }
 }
 assert.throws(()=>pieces(sheet(1),6));assert.throws(()=>pieces(sheet(1),1));
 const tight=sheet(1,{alpha:true});
 assert(countMask(segment(tight,'alpha'))>countMask(segment(tight,'auto')));
 assert.equal(countMask(segment(tight,'full')),tight.width*tight.height);
 const gradient=sheet(1);gradient.pixels.fill(185);
 assert.equal(bounds(segment(gradient),gradient.width,gradient.height),null);
 const small={width:33,height:33,pixels:new Uint8ClampedArray(33*33*4)};small.pixels.fill(255);
 assert.deepEqual(alignedFrame(fresh(small,0,true),33).pixels,small.pixels);
 const huge=downsample({width:1800,height:1300,pixels:new Uint8ClampedArray(1800*1300*4)});
 assert(huge.width*huge.height<=1350000);
 console.log('PASS: 20 synthetic layouts, grey gradient, transparent background, label removal, alpha edges, front/side calibration and mirroring.')
}
function headers(){
 assert.equal(header(new Uint8Array([8,19,99])),null);
 const raw=Buffer.alloc(36);
 raw.writeUInt16BE(0xffd8);raw.writeUInt16BE(0xffe0,2);raw.writeUInt16BE(7,4);
 raw.writeUInt16BE(0xffc2,11);raw.writeUInt16BE(18,13);raw.writeUInt16BE(1002,16);raw.writeUInt16BE(864,18);
 assert.deepEqual(header(raw),[864,1002]);
 const web=Buffer.alloc(31);
 web.write('RIFF');web.write('WEBPVP8X',8);web.writeUInt32LE(711,24);web.writeUInt16LE(894,27);
 assert.deepEqual(header(web),[712,895]);
 web.write('VP8L',12);web[20]=0x2f;web.writeUInt32LE(38+(75<<14),21);
 assert.deepEqual(header(web),[39,76]);
 web.write('VP8 ',12);web[23]=157;web[24]=1;web[25]=42;web.writeUInt16LE(140,26);web.writeUInt16LE(120,28);
 assert.deepEqual(header(web),[140,120]);
 console.log('PASS: compressed dimensions before decode, malformed input, JPEG progressive and three WebP flavours.')
}
function fixture(){
 const nil=()=>{};
 class Node{
  constructor(doc){this.ownerDocument=doc;this.dataset={};this.attrs={};this.listeners={};this.hidden=false;this.value='';
   this.width=696;this.height=510;this.classList={toggle:nil};this.children=[];this.textContent='';this.files=[]}
  getContext(){
   const self=this;
   return new Proxy({
    createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),
    drawImage:i=>{self.drawn=i},
    getImageData:()=>({data:self.drawn.pixels.slice()}),
    putImageData:img=>{self.painted=img.data.slice()}
   },{get:(obj,k)=>obj[k]||nil})
  }
  replaceChildren(element){if(this.children.length)this.children[0].parentNode=null;this.children=[element];element.parentNode=this}
  setPointerCapture(){} focus(){} contains(){return false}
  getBoundingClientRect(){return {width:this.width,height:this.height,left:0,top:0}}
  setAttribute(k,v){this.attrs[k]=String(v)}
  addEventListener(k,fn){this.listeners[k]=fn}
  closest(){return this}
  dispatch(kind,props={}){return this.listeners[kind]({target:this,preventDefault:nil,...props})}
  set innerHTML(v){
   this.markup=v;this.fields={};this.actions=[];
   for(const match of v.matchAll(/<(input|select|canvas|output|button|span|div|h3|p|label)\b([^>]*)>/g)){
    const at=Object.fromEntries([...match[2].matchAll(/([\w-]+)="([^"]*)"/g)].map(q=>[q[1],q[2]]));
    if(!at['data-ref']&&!at['data-action'])continue;
    const n=new Node(this.ownerDocument);
    if(at.value)n.value=at.value;
    if(at.width)n.width=Number(at.width);if(at.height)n.height=Number(at.height);
    if(at['data-ref'])this.fields[at['data-ref']]=n;
    if(at['data-action']){
     n.dataset={action:at['data-action'],value:at['data-value']};this.actions.push(n)
    }
   }
   this.fields.layout.value='0'
  }
  querySelector(select){const k=select.match(/data-ref="([^"]+)"/)[1];assert(this.fields[k],select);return this.fields[k]}
  querySelectorAll(select){const k=select.match(/data-action="([^"]+)"/)[1];return this.actions.filter(b=>b.dataset.action===k)}
 }
 const document={createElement:()=>new Node(document)},host=new Node(document),log=[];
 const refs=mount(host,{onChange:(count,ready)=>log.push([count,ready])});
 const root=host.children[0],ui=root.fields,click=(act,arg)=>{
  const b=root.actions.find(b=>b.dataset.action===act&&(arg==null||b.dataset.value===String(arg)));
  assert(b,'missing '+[act,arg]);root.dispatch('click',{target:b})
 };
 const input=(k,val,evt='change')=>{ui[k].value=String(val);ui[k].dispatch(evt)};
 const motion=(kind,u,v)=>ui.canvas.dispatch(kind,{pointerId:1,button:0,clientX:348+481*(u-.5),clientY:255+481*(v-.5)});
 return {refs,root,ui,click,input,log,motion,host,document}
}
const tick=()=>new Promise(resolve=>setImmediate(resolve));
async function integration(){
 const {refs,root,ui,click,input,log,motion,host,document}=fixture();await tick();
 const change=(...frames)=>{ui.file.files=frames;ui.file.dispatch('change')};
 const submit=async(...inputs)=>{change(...inputs);await tick()};
 assert.deepEqual(log.at(-1),[0,false]);
 const pair=[0,90].map(a=>alignedFrame(fresh(sheet(1),a),192));
 refs.load(pair);assert.deepEqual(log.at(-1),[2,true]);
 assert.deepEqual(refs.frames(192),pair);assert.throws(()=>refs.frames(4096));
 const restore=refs.checkpoint();
 click('tool','erase');motion('pointerdown',.5,.5);motion('pointerup',.54,.5);
 assert.notDeepEqual(refs.frames(192),pair);input('angle',-12);click('mirror');
 click('slot',1);click('remove');assert.equal(refs.frames(192).length,1);
 restore();assert.deepEqual(refs.frames(192),pair);
 click('tool','frame');motion('pointerdown',.37,.12);motion('pointerup',.58,.779);
 assert.notDeepEqual(refs.frames(192),pair);
 restore();assert.deepEqual(refs.frames(192),pair);
 refs.reset();assert.equal(refs.frames().length,0);restore();assert.deepEqual(refs.frames(192),pair);
 assert.throws(()=>refs.load([...pair,{width:-1}]));
 assert.deepEqual(refs.frames(192),pair);assert.throws(()=>refs.load(Array(6).fill(pair[0])));
 const demo=refs.frames(192)[0];demo.pixels.fill(0);assert.deepEqual(refs.frames(192),pair);
 assert(ui.ghost.disabled);click('slot',1);assert(!ui.ghost.disabled);
 ui.ghost.checked=true;ui.ghost.dispatch('change');
 input('tilt',13.5,'input');assert.notDeepEqual(refs.frames(192)[1].pixels,pair[1].pixels);
 assert.equal(refs.frames()[1].angle,90);assert.equal(ui.tiltOut.textContent,'13.5°');
 input('tilt',0,'input');assert.deepEqual(refs.frames(192),pair);
 input('angle',180);assert.deepEqual(log.at(-1),[2,false]);
 input('angle',33);assert.deepEqual(log.at(-1),[2,true]);click('mirror');click('default');
 assert.deepEqual(refs.frames(192),pair);
 input('scale',138,'input');assert.notDeepEqual(refs.frames(192),pair);click('default');
 click('slot',0);motion('pointerdown',.5,.5);motion('pointermove',.6,.58);motion('pointerup',.62,.59);
 assert.notDeepEqual(refs.frames(192),pair);click('default');
 click('tool','erase');motion('pointerdown',.5,.5);motion('pointerup',.54,.5);
 const edited=refs.frames(192);assert(countMask(opaque(edited[0]))<countMask(opaque(pair[0])));
 click('undo');assert.deepEqual(refs.frames(192),pair);
 ui.canvas.dispatch('keydown',{code:'Space'});assert.notDeepEqual(refs.frames(192),pair);
 ui.canvas.dispatch('keydown',{code:'KeyZ',ctrlKey:true});assert.deepEqual(refs.frames(192),pair);
 click('tool','frame');motion('pointerdown',.40,.24);motion('pointermove',.57,.68);motion('pointerup',.60,.77);
 assert.notDeepEqual(refs.frames(192),pair);
 click('undo');assert.deepEqual(refs.frames(192),pair);
 click('tool','frame');ui.canvas.dispatch('keydown',{code:'Space'});
 for(let i=0;i<8;i++){
  ui.canvas.dispatch('keydown',{code:'ArrowRight',shiftKey:true});
  ui.canvas.dispatch('keydown',{code:'ArrowDown',shiftKey:true})
 }
 ui.canvas.dispatch('keydown',{code:'Space'});assert.notDeepEqual(refs.frames(192),pair);
 click('undo');assert.deepEqual(refs.frames(192),pair);
 click('tool','move');ui.canvas.dispatch('keydown',{code:'ArrowRight'});assert.notDeepEqual(refs.frames(192),pair);
 click('default');click('preview','mask');click('preview','photo');
 await submit(encoded(sheet(5)));assert.deepEqual(log.at(-1),[5,true]);assert.equal(refs.frames().length,5);
 assert.deepEqual(refs.frames().map(a=>a.angle),[0,90,180,-90,33]);
 click('slot',1);input('angle',30);assert.equal(refs.frames()[1].angle,30);
 click('remove');assert.deepEqual(log.at(-1),[4,true]);
 input('layout',1);await submit(encoded(sheet(1)));
 assert.equal(refs.frames().length,5);
 input('background','full');assert(ui.cutLine.hidden);
 input('background','auto');input('strength',42);assert.equal(ui.strengthOut.textContent,'42');
 input('layout',3);await submit(encoded(sheet(3)));assert.deepEqual(log.at(-1),[3,true]);
 await submit(encoded(sheet(1)),encoded(sheet(3)));assert.equal(ui.message.dataset.state,'error');assert.equal(refs.frames().length,3);
 input('layout',0);refs.load(pair);await submit(encoded(sheet(1)));assert.deepEqual(log.at(-1),[1,false]);
 await submit(encoded(sheet(1)),encoded(sheet(1,{alpha:true})));assert.deepEqual(log.at(-1),[2,true]);
 const huge=encoded({width:20000,height:12000});await submit(huge);assert.equal(ui.message.dataset.state,'error');assert.equal(refs.frames().length,2);
 let finish;const pending=new Promise(resolve=>{finish=resolve});change(encoded(sheet(5),pending));refs.reset();finish();await tick();
 assert.deepEqual(log.at(-1),[0,false]);assert.deepEqual(refs.frames(),[]);
 const oldLog=log.length;host.replaceChildren(document.createElement('div'));refs.load(pair);assert.equal(log.length,oldLog);
 console.log('PASS: mount, callbacks, view edits, input limits, undo, original isolation, multi-file import, stale decode and teardown.')
}
(async()=>{masks();headers();await integration()})().catch(e=>{console.error(e.stack?.slice(0,880));process.exitCode=1});
