'use strict';
// Offline controller integration. These are the original handle, editor,
// camera and animation scripts. The document, clocks, GPU renderer and
// PNG sink are isolated doubles. No browser, filesystem exports or sockets.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..'),read=name=>fs.readFileSync(path.join(root,name),'utf8');
const game=id=>read('src/'+id+'.js'),html=read('studio.html');
const profile=game('core/traveler-profile'),controls=game('ui/creator'),handles=game('ui/face-handles'),studio=game('ui/studio');
const T=Function(profile+';return TravelerProfile')(),H=Function(handles+';return FaceHandles')();
const source=H.points.flatMap(p=>p.slice(0,3)),copy=v=>structuredClone(v);
const near=(actual,expected,eps=1e-6)=>assert(Math.abs(actual-expected)<eps,actual+' != '+expected);
const equal=(a,b)=>assert.deepEqual(a,b);
const legacy=p=>Object.fromEntries([['version',1],['name',p.name],...T.legacyKeys.map(k=>[k,p[k]])]);
const currentFetch=globalThis.fetch;
let network=0;
const offline=()=>{network++;throw Error('Unexpected network access')};
globalThis.fetch=offline;
function projections(){
 const at=(angle,w=1080,h=834,zoom=7.12,center=1.594)=>H.project(source,w,h,angle,zoom,center);
 const front=at(0),compact=at(0,390,321),left=at(90),right=at(-90);
 assert(front.length>compact.length&&compact.length>=6);
 assert(front.some(r=>r.title==='眼尾')&&!compact.some(r=>r.title==='眼尾'));
 assert(!front.some(r=>r.compact));assert(compact.every(r=>r.compact));
 assert(!at(180).length&&!at(121).length&&!at(-135).length);
 assert(!at(0,0,600).length&&!at(0,900,30).length&&!at(0,900,640,NaN).length);
 for(const [w,h] of [[1080,834],[390,321],[180,760]])for(const angle of [0,12,33,90,-90,360]){
  const radians=angle*Math.PI/180,ca=Math.cos(radians),sa=Math.sin(radians),z=7.12,center=1.594;
  const extent=Math.max(1.978/z,.749/z*h/w);
  for(const r of at(angle,w,h,z,center)){
   const [x,y,depth]=H.points[r.i];
   near(r.X,w/2+h/extent*(ca*x+sa*depth));near(r.Y,h/2-h/extent*(y-center-.039*(ca*depth-sa*x)));
   assert(r.X>0&&r.X<w&&r.Y>0&&r.Y<h&&Number.isFinite(r.scale));
   assert(T.facialKeys.includes(r.kx)&&T.facialKeys.includes(r.ky))
  }
 }
 for(const r of front.filter(r=>r.side===1)){
  const mirror=front.find(q=>q.title===r.title&&q.side===-1);
  assert(mirror);near(r.X+mirror.X,1080);near(r.Y,mirror.Y);
  equal([r.kx,r.ky,r.sx,r.sy],[mirror.kx,mirror.ky,-mirror.sx,mirror.sy])
 }
 for(const [title,kx] of [['鼻尖','noseTip'],['下巴','chinDepth'],['眼睛','eyeDepth'],['嘴角','lipDepth']]){
  const a=left.find(r=>r.title===title),b=right.find(r=>r.title===title);
  assert(a&&b);equal(a.kx,kx);equal(b.kx,kx);near(a.X+b.X,1080);near(a.Y,b.Y);
  equal(a.sx,-b.sx);equal(a.sx,title==='眼睛'?-1:1)
 }
 assert(!left.some(r=>r.side===1||['鼻梁','下颌'].includes(r.title)));
 assert(!right.some(r=>r.side===-1));assert(front.find(r=>r.title==='下巴').sy===1);
 const fixed=front.find(r=>r.title==='鼻尖'),adjusted=source.slice();
 adjusted[3*fixed.i]+=.012;
 near(H.project(adjusted,1080,834,0,7.12,1.594).find(r=>r.i===fixed.i).X,fixed.X+.012*fixed.scale);
 const stage=game('graphics/character-stage');
 assert(stage.includes('projectFace(')&&stage.includes('getBufferSubData')&&stage.includes('trShape('));
 console.log('PASS: front/side projections, depth controls, mirror axes, compact mobile selection and offscreen culling.')
}
function clock(){
 let time=0,next=1,frames=new Map(),timers=new Map();
 const handle=()=>next++;
 const addFrame=fn=>{const n=handle();frames.set(n,fn);return n};
 const addTimer=(fn,ms)=>{const n=handle();timers.set(n,{at:time+ms,fn});return n};
 function advance(ms=16){
  const end=time+ms;
  for(let i=0;i<100;i++){
   const first=[...timers].filter(([,job])=>job.at<=end).sort((a,b)=>a[1].at-b[1].at)[0];
   if(!first){time=end;return}
   const [id,job]=first;timers.delete(id);time=job.at;job.fn()
  }
  throw Error('Runaway timer')
 }
 async function tick(ms=16){
  advance(ms);const pending=[...frames.keys()];
  for(const id of pending){const f=frames.get(id);frames.delete(id);if(f)f(time)}
  await Promise.resolve();await Promise.resolve()
 }
 return {tick,advance,frames,timers,addTimer,addFrame,performance:{now:()=>time},
  clearTimer:id=>timers.delete(id),clearFrame:id=>frames.delete(id),
  async framesFor(n,ms=16){for(let j=0;j<n;j++)await tick(ms)},
  async settle(){
   for(let i=0;i<35;i++){await tick();if(!frames.size)return}
   throw Error('The studio did not become idle')
  },
  async animate(){
   assert(timers.size,'expected one sleeping animation timer');
   const due=Math.min(...[...timers.values()].map(q=>q.at))-time;
   await tick(Math.max(0,due));await this.framesFor(21)
  }
 }
}
function events(object={}){
 const table=new Map();
 return Object.assign(object,{
  addEventListener(key,fn,options){
   const handlers=table.get(key)||[];table.set(key,handlers);
   if(options===true||options?.capture)handlers.unshift(fn);else handlers.push(fn)
  },
  emit(type,properties={}){
   const event={type,target:this,currentTarget:this,preventDefault(){this.defaultPrevented=true},
    stopPropagation(){this.stopped=true},stopImmediatePropagation(){this.stopped=this.stopNow=true},...properties};
   for(const fn of table.get(type)||[]){fn(event);if(event.stopNow)break}
   if(!event.stopNow)this['on'+type]?.(event);
   return event
  }
 })
}
function fixture({w=1080,h=834,view='reference-face',reduced=false,projection=true}={}){
 const time=clock(),map=new Map(),registry=new Set(),renders=[],passes=[],captures=[],downloads=[],sent=[],building=[];
 const storage=new Map(),tab=new Map(),quiet=events({matches:reduced});
 const win=events({fetch:offline}),doc=events({hidden:false,activeElement:null,hasFocus:()=>focused});
 let focused=true,element=null,disposed=0,seed=618729,editor=null,blobCallback=null;
 const node=(tag,attrs={},owner=null)=>{
  const capture=new Set(),styles=new Map(),classes=new Set();
  const self=events({
   tagName:tag.toUpperCase(),attrs:{...attrs},dataset:{},id:attrs.id||'',type:attrs.type||'',
   value:attrs.value||'',textContent:'',hidden:Object.hasOwn(attrs,'hidden'),disabled:Object.hasOwn(attrs,'disabled'),
   clientWidth:w,clientHeight:h,scrollTop:0,children:[],parentNode:owner,
   style:{setProperty(k,v){styles.set(k,v)}},
   classList:{add:k=>classes.add(k),remove:k=>classes.delete(k),contains:k=>classes.has(k),
    toggle(k,b){if(b)classes.add(k);else classes.delete(k)}},
   setAttribute(k,v){this.attrs[k]=String(v)},getAttribute(k){return this.attrs[k]??null},removeAttribute(k){delete this.attrs[k]},
   setPointerCapture(id){capture.add(id)},hasPointerCapture(id){return capture.has(id)},
   releasePointerCapture(id){if(capture.delete(id))this.emit('lostpointercapture',{pointerId:id})},
   getBoundingClientRect(){return {left:0,top:0,width:this.clientWidth,height:this.clientHeight,right:this.clientWidth,bottom:this.clientHeight}},
   append(child){child.parentNode=this;this.children.push(child)},
   contains(child){for(let el=child;el;el=el.parentNode)if(el===this)return true;return false},
   focus(){doc.activeElement=this;this.emit('focus')},
   matches(q){
    if(q.startsWith('#'))return this.id===q.slice(1);
    if(q==='button')return this.tagName==='BUTTON';
    const m=q.match(/^\[([\w-]+)(?:="([^"]+)")?\]$/);
    return !!(m&&Object.hasOwn(this.attrs,m[1])&&(m[2]===undefined||this.attrs[m[1]]===m[2]))
   },
   closest(q){
    for(let el=this;el;el=el.parentNode)if(el.matches(q))return el;
    return null
   },
   querySelectorAll(q){return this.children.filter(el=>el.matches(q))},
   querySelector(q){if(q==='span')return this.badge??=(node('span',{},this));return this.querySelectorAll(q)[0]||null},
   click(){
    if(this.disabled)return;
    if(this.tagName==='A'){downloads.push({href:this.href,download:this.download});return}
    const ev=this.emit('click',{detail:1});
    if(!ev.stopped)doc.emit('click',{target:this,detail:1})
   },
   getContext(kind){
    assert.equal(kind,'2d');
    return {drawImage:()=>captures.push(copy(renders.at(-1))),measureText:s=>({width:s.length*18}),fillRect(){},fillText(){}}
   },
   toBlob(callback,type){assert.equal(type,'image/png');blobCallback=callback}
  });
  Object.defineProperty(self,'innerHTML',{
   get(){return this.markup||''},
   set(value){
    for(const old of this.children){registry.delete(old);if(old.id)map.delete(old.id)}
    this.markup=value;this.children=parse(value,this);this.scrollTop=0
   }
  });
  for(const [name,value] of Object.entries(attrs))if(name.startsWith('data-'))self.dataset[name.slice(5)]=value;
  registry.add(self);if(self.id)map.set(self.id,self);
  return self
 };
 function parse(text,owner=null){
  const result=[];
  for(const m of text.matchAll(/<(main|button|input|a|canvas|progress|span|nav|section|aside|strong|div|p|em|output)\b([^>]*)>/g)){
   const attrs=Object.fromEntries([...m[2].matchAll(/([\w-]+)="([^"]*)"/g)].map(a=>[a[1],a[2]]));
   for(const key of ['hidden','disabled'])if(new RegExp('\\s'+key+'\\b').test(m[2]))attrs[key]='';
   if(!attrs.id&&!Object.keys(attrs).some(k=>k.startsWith('data-'))&&m[1]!=='main')continue;
   const child=node(m[1],attrs,owner);result.push(child);
   if(m[1]==='main')element=child
  }
  return result
 }
 parse(html);
 const el=id=>{const value=map.get(id);assert(value,'Missing studio element '+id);return value};
 for(const id of ['sliders','methods','randomize','undoEdit','redoEdit','defaults','varyGroup'])el(id).parentNode=el('customizer');
 Object.assign(doc,{getElementById:id=>map.get(id)||null,querySelector:q=>q==='main'?element:null,
  querySelectorAll:q=>[...registry].filter(b=>b.matches(q)),createElement:tag=>node(tag)});
 const mockStage={
  render(config){renders.push(copy(config));return {triangles:12345}},
  buildPart(piece,quality,card){building.push([piece,quality,card.version])},
  projectFace(points,appearance,expression){
   passes.push({appearance:copy(appearance),expression});
   const coords=points.flatMap(p=>p.slice(0,3));return projection?new Float32Array(coords):null
  },
  dispose(){disposed++}
 };
 const store=m=>({getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,String(v)),removeItem:k=>m.delete(k)});
 const location={hash:view?'#'+view:'',protocol:'file:',origin:'null'},parent=view==='edit'?{postMessage:msg=>sent.push(copy(msg))}:win;
 const globals={document:doc,window:win,localStorage:store(storage),sessionStorage:store(tab),location,parent,innerWidth:w,innerHeight:h,
  devicePixelRatio:1,crypto:{getRandomValues:a=>{a[0]=++seed;return a}},URL:{createObjectURL:()=> 'blob:offline',revokeObjectURL(){}},
  makeTravelerStudio:()=>mockStage,performance:time.performance,matchMedia:()=>quiet,requestAnimationFrame:time.addFrame,
  cancelAnimationFrame:time.clearFrame,setTimeout:time.addTimer,clearTimeout:time.clearTimer,fetch:offline};
 const code=game('core/math')+'\n'+profile+'\n'+controls+'\n'+handles+'\nreturn {CharacterEditor,FaceHandles,TravelerProfile,clamp};';
 const api=Function(...Object.keys(globals),code)(...Object.values(globals));
 const local={...globals,...api,CharacterEditor:{mount(...args){editor=api.CharacterEditor.mount(...args);return editor}}};
 Function(...Object.keys(local),studio)(...Object.values(local));
 function control(k,v){
  const button=doc.querySelectorAll('[data-'+k+']').find(n=>n.dataset[k]===String(v));
  assert(button,'Missing '+k+' '+v);button.click()
 }
 function grip(name){
  const b=el('directPoints').children.find(q=>!q.hidden&&q.getAttribute('aria-label')?.startsWith(name+' ·'));
  assert(b,'Missing handle '+name);return b
 }
 const pointer=(b,type,x=0,y=0,id=7,props={})=>b.emit('pointer'+type,{pointerId:id,clientX:x,clientY:y,button:0,pointerType:'mouse',...props});
 function forwarded(profile){
  win.emit('message',{source:parent,origin:'null',data:{scope:'hundred-years',action:'start',profile}})
 }
 return {time,el,control,win,doc,quiet,grip,pointer,forwarded,renders,passes,captures,downloads,sent,building,
  last:()=>renders.at(-1),get editor(){return editor},get disposed(){return disposed},
  setFocus(f){focused=f;win.emit(f?'focus':'blur')},visible(value){doc.hidden=!value;doc.emit('visibilitychange')},
  completeBlob(success=true){assert(blobCallback);const fn=blobCallback;blobCallback=null;fn(success?new Blob(['stub']):null)}
 }
}

// Integrated journeys. Animation timers are advanced deterministically,
// independent of the speed or refresh rate of the machine running Node.
const still=view=>{
 assert(view);equal([view.blink,view.gazeX,view.gazeY],[0,0,0])
};
async function ready(options={}){
 const e=fixture(options);
 assert(!e.renders.length&&e.el('keep').disabled);
 await e.time.settle();assert(e.editor);assert(!e.el('keep').disabled);
 equal(e.building.map(([part,q])=>[part,q]),[[0,.5],[1,.5],[2,.5],[0,1],[1,1],[2,1]]);
 assert.equal(e.time.frames.size,0);return e
}
function slide(e,key,value){
 const host=e.el('sliders'),slider=e.el('slide-'+key);slider.value=String(value);
 host.emit('input',{target:slider});host.emit('change',{target:slider})
}
async function direct(e){
 e.el('direct').click();await e.time.settle();
 assert(!e.el('directPoints').hidden);assert(e.el('living').disabled);still(e.last())
}
async function gestures(){
 const e=await ready(),{el,time,editor,pointer,grip}=e;
 const original=copy(editor.current);
 await direct(e);assert.equal(e.passes.length,1);
 const side=grip('右侧眼睛'),x=Number.parseFloat(side.style.left),y=Number.parseFloat(side.style.top);
 const eye=H.project(source,1080,834,0,e.last().zoom,e.last().center).find(r=>r.title==='眼睛'&&r.side===1);
 near(x,eye.X,.001);near(y,eye.Y,.001);
 side.emit('pointerenter');assert(el('directHint').textContent.includes('眼距'));
 pointer(side,'down',x,y,1,{button:2});assert(!side.hasPointerCapture(1));
 const down=pointer(side,'down',x,y);
 assert(down.defaultPrevented&&down.stopped&&side.hasPointerCapture(7));
 assert.equal(el('sliders').attrs['aria-labelledby'],'editTab-2');
 pointer(side,'move',x+71,y-19,11);
 pointer(side,'move',x+1.5,y-2);equal(editor.current,original);
 for(let dx=3;dx<31;dx++)pointer(side,'move',x+dx,y-14);
 const live=copy(editor.current);assert(live.space>original.space&&live.eyeHeight>original.eyeHeight);
 equal(live,{...original,space:live.space,eyeHeight:live.eyeHeight});
 pointer(side,'up',x+30,y-14);assert(!side.hasPointerCapture(7));await time.settle();
 equal(e.last().appearance,live);assert(e.passes.length>=2);assert(!el('compare').disabled);
 el('undoEdit').click();await time.settle();equal(editor.current,original);
 assert(el('undoEdit').disabled,'double drag commit');assert(!el('redoEdit').disabled);
 const mirror=grip('左侧眼睛');
 pointer(mirror,'down',0,0);pointer(mirror,'move',-30,-14);equal(editor.current,live);
 pointer(mirror,'cancel');await time.settle();equal(editor.current,original);
 assert(!el('redoEdit').disabled&&el('undoEdit').disabled);
 pointer(mirror,'down');pointer(mirror,'move',-30,-14,7,{shiftKey:true});
 assert(editor.current.space>original.space&&editor.current.space<live.space);
 const esc=e.doc.emit('keydown',{key:'Escape'});
 assert(esc.defaultPrevented&&esc.stopNow);assert(!mirror.hasPointerCapture(7));
 equal(editor.current,original);assert(!el('directPoints').hidden);
 const key=mirror.emit('keydown',{key:'ArrowLeft',shiftKey:true});assert(key.defaultPrevented&&key.stopped);
 assert.equal(editor.current.space,original.space+5);el('undoEdit').click();equal(editor.current,original);
 const beforeClick=copy(editor.current);grip('鼻尖').emit('click',{detail:0});equal(editor.current,beforeClick);
 assert.equal(el('sliders').attrs['aria-labelledby'],'editTab-3');
 for(const angle of [1,3]){
  const sign=angle===1?1:-1;
  e.control('angle',angle);await time.settle();
  for(const [title,kx,ky,dy] of [['鼻尖','noseTip','noseLength',-12],['下巴','chinDepth','chinLength',12]]){
   const b=grip(title);assert(b.title.includes(T.caps[kx]));
   pointer(b,'down',0,0,9,{pointerType:'touch'});pointer(b,'move',sign*18,dy,9,{pointerType:'touch'});
   pointer(b,'up',0,0,9,{pointerType:'touch'});await time.settle();
   assert(editor.current[kx]>original[kx]&&editor.current[ky]>original[ky]);
   equal(editor.current,{...original,[kx]:editor.current[kx],[ky]:editor.current[ky]});
   el('undoEdit').click();equal(editor.current,original);await time.settle()
  }
 }
 e.control('angle',2);await time.settle();
 assert(el('directPoints').children.every(n=>n.hidden));assert.match(el('directHint').textContent,/正面|侧面/);
 e.doc.emit('keydown',{key:'Escape'});await time.settle();assert(el('directPoints').hidden);
 e.el('direct').click();await time.settle();equal(e.last().angles,[0]);assert(grip('鼻尖'));
 el('model').emit('wheel',{deltaY:900,clientY:300});
 await time.settle();assert(el('directPoints').hidden);assert.equal(el('direct').attrs['aria-pressed'],'false');
 console.log('PASS: real editor and handles, mirrored drags, touch profiles, precision, cancel, shortcuts and one undo.')
}
async function animation(){
 const e=await ready(),{el,win,doc,time,renders}=e;
 assert.equal(el('living').attrs['aria-pressed'],'true');assert.equal(time.timers.size,1);
 const n=renders.length;await time.framesFor(3);
 assert.equal(renders.length,n,'idle view rendered continuously');
 await time.animate();
 assert(renders.some(v=>v.blink>.95));assert(renders.every(v=>v.blink>=0&&v.blink<=1));
 assert(renders.some(v=>v.blink>.1&&v.blink<.88));
 assert.equal(e.last().blink,0);assert.notEqual(e.last().gazeX,0);
 assert.equal(time.frames.size,0);assert.equal(time.timers.size,1);
 e.setFocus(false);await time.settle();still(e.last());assert.equal(time.timers.size,0);
 const count=renders.length;
 time.advance(15000);assert.equal(time.frames.size,0);assert.equal(renders.length,count);
 e.setFocus(true);await time.settle();assert.equal(time.timers.size,1);
 e.visible(false);assert.equal(time.timers.size,0);assert.equal(time.frames.size,0);
 time.advance(15000);assert.equal(time.frames.size,0);
 e.visible(true);await time.settle();assert.equal(time.timers.size,1);
 const face=el('slide-face');
 doc.emit('pointerdown',{target:face});slide(e,'face',77);await time.settle();
 still(e.last());assert.equal(e.last().appearance.face,77);assert.equal(time.timers.size,0);
 time.advance(15000);assert.equal(time.frames.size,0);win.emit('pointerup');assert.equal(time.timers.size,1);
 el('living').click();await time.settle();still(e.last());assert.equal(time.timers.size,0);
 assert.equal(el('living').attrs['aria-pressed'],'false');
 e.pointer(el('model'),'move',0,0);await time.settle();still(e.last());
 el('living').click();await time.settle();assert.equal(time.timers.size,1);
 e.quiet.emit('change',{matches:true});await time.settle();assert.equal(el('living').attrs['aria-pressed'],'false');
 still(e.last());assert.equal(time.timers.size,0);
 const q=await ready({reduced:true});
 assert.equal(q.el('living').attrs['aria-pressed'],'false');assert.equal(q.time.timers.size,0);
 q.time.advance(16000);await q.time.settle();still(q.last());
 const full=await ready({view:'full'});assert.equal(full.time.timers.size,0);assert(full.el('focusTools').hidden);
 full.control('shot','face');await full.time.settle();assert.equal(full.time.timers.size,1);
 full.control('angle','all');await full.time.settle();assert(!full.time.timers.size);still(full.last());
 console.log('PASS: blink and gaze event, no idle frame loop, blur, visibility, reduced motion, editing and full-body power saving.')
}
async function comparison(){
 const e=await ready(),{el,editor,time,doc,win}=e;
 const before=copy(editor.current);
 assert(el('compare').disabled);e.control('angle',4);e.control('light','moon');e.control('expression','smile');
 await time.settle();slide(e,'faceLength',72);await time.settle();
 const b={...editor.current,skin:3,frame:1,wear:1,iris:4,hair:3,build:62,age:38,height:175,style:1};
 editor.load(b,'编辑');await time.settle();assert(!el('compare').disabled);
 const now=copy(e.last());el('compare').click();await time.settle();const original=e.last();
 assert.equal(original.appearance.faceLength,before.faceLength);
 for(const k of ['style','frame','age','height','build','wear','hair','skin','iris','name'])equal(original.appearance[k],b[k]);
 for(const key of ['angles','light','zoom','center','expression'])equal(original[key],now[key]);
 equal(editor.current,b);still(original);assert(el('living').disabled);assert.equal(time.timers.size,0);
 el('keep').click();assert(el('keep').disabled);
 assert.equal(e.captures.length,1);const shot=e.captures[0];
 equal(shot.appearance,b);still(shot);equal([shot.width,shot.height],[1536,2048]);
 equal(shot.angles,now.angles);equal(shot.expression,'smile');equal(shot.light,'moon');
 assert.equal(el('compare').attrs['aria-pressed'],'false');
 el('keep').click();assert.equal(e.captures.length,1);
 const later={...b,name:'另一个名字',eyes:18,coat:(b.coat+1)%6};
 editor.load(later,'编辑');
 e.completeBlob();assert(e.downloads[0].download.includes(b.name));assert(!e.downloads[0].download.includes(later.name));
 assert(el('keep').disabled,'previous PNG completion re-enabled a pending mesh build');
 await time.settle();assert(!el('keep').disabled);equal(e.last().appearance,later);
 el('compare').click();await time.settle();assert.equal(el('compare').attrs['aria-pressed'],'true');
 doc.emit('pointerdown',{target:el('slide-faceLength')});slide(e,'faceLength',32);
 await time.settle();assert.equal(el('compare').attrs['aria-pressed'],'false');still(e.last());
 assert.equal(e.last().appearance.faceLength,32);win.emit('pointerup');
 e.control('angle','all');await time.settle();
 el('keep').click();const sheet=e.captures[1];still(sheet);equal([sheet.width,sheet.height],[3200,1600]);
 equal(sheet.angles,[0,90,180,-90,33]);equal(sheet.appearance,editor.current);
 e.completeBlob(false);assert(!el('keep').disabled);assert.match(el('status').textContent,/失败/);
 const mid=await ready(),m=mid.time,first=mid.last().appearance;
 m.advance(Math.min(...[...m.timers.values()].map(q=>q.at))-m.performance.now());await m.framesFor(7);
 assert(mid.last().blink>.75);mid.el('keep').click();still(mid.captures[0]);equal(mid.captures[0].appearance,first);
 mid.completeBlob();await m.settle();assert(mid.downloads[0].download.endsWith('特写.png'));
 console.log('PASS: same-view comparison, completed card exposure, still photo during blink, deferred PNG, failures and five-view capture.')
}
async function suspend(){
 for(const why of ['blur','visibility','pagehide']){
  const e=await ready(),{time,el,pointer,editor}=e;await direct(e);
  const initial=copy(editor.current),nose=e.grip('鼻尖');
  pointer(nose,'down');pointer(nose,'move',31,-14);await time.settle();assert.notDeepEqual(editor.current,initial);
  assert(nose.hasPointerCapture(7));
  if(why==='blur')e.setFocus(false);
  else if(why==='visibility')e.visible(false);
  else e.win.emit('pagehide',{persisted:true});
  assert(!nose.hasPointerCapture(7),why+' did not release the pointer');
  equal(editor.current,initial);assert(el('undoEdit').disabled);
  await time.settle();assert.equal(time.timers.size,0);assert.equal(time.frames.size,0);
  if(why==='blur')e.setFocus(true);
  else if(why==='visibility')e.visible(true);
  else e.win.emit('pageshow',{persisted:true});
  await time.settle();equal(e.last().appearance,initial);assert.equal(e.disposed,0);
  el('direct').click();await time.settle();assert.equal(time.timers.size,1);
  e.win.emit('pagehide',{persisted:false});assert.equal(e.disposed,1);
  assert.equal(time.frames.size,0);assert.equal(time.timers.size,0)
 }
 const compact=await ready({w:390,h:321});await direct(compact);
 const nodes=compact.el('directPoints').children.filter(b=>!b.hidden);
 assert(nodes.length>5&&nodes.length<15);assert(nodes.every(b=>b.dataset.compact==='true'));
 const unsupported=await ready({projection:false});await direct(unsupported);
 assert(unsupported.el('directPoints').children.every(b=>b.hidden));
 assert.match(unsupported.el('directHint').textContent,/滑杆/);
 slide(unsupported,'face',66);await unsupported.time.settle();assert.equal(unsupported.last().appearance.face,66);
 console.log('PASS: cancelled edits on blur, hidden and cached pages, cleanup on page exit, compact layout and projection fallback.')
}
async function embedding(){
 const e=fixture({view:'edit'});assert(!e.editor);equal(e.sent.map(v=>v.action),['ready']);
 const original=legacy(T.reference(671)),untouched=copy(original);
 e.forwarded({...original,unauthorized:'other'});assert(!e.editor);
 e.forwarded(original);await e.time.settle();
 equal(e.editor.current,T.upgrade(original));assert(e.building.every(row=>row[2]===2));equal(original,untouched);
 assert(e.el('workshopLink').hidden);assert.equal(e.el('use').textContent,'确认造型');
 e.control('shot','face');await e.time.settle();await direct(e);
 const chin=e.grip('下巴');e.pointer(chin,'down');e.pointer(chin,'move',14,22);e.doc.emit('keydown',{key:'Escape'});
 assert(!chin.hasPointerCapture(7));equal(e.editor.current,T.upgrade(original));equal(e.sent.map(m=>m.action),['ready']);
 e.doc.emit('keydown',{key:'Escape'});await e.time.settle();assert(e.el('directPoints').hidden);
 e.el('use').click();equal(e.sent.map(m=>m.action),['ready','confirm']);
 equal(e.sent.at(-1).profile,T.upgrade(original));assert.equal(e.disposed,0);
 e.doc.emit('keydown',{key:'Escape'});assert.equal(e.sent.at(-1).action,'close');
 console.log('PASS: embedded v1 card upgrade, rejected input, Escape priority, confirmed v2 and close.')
}
async function triptych(){
 const e=await ready({view:'reference-trio'}),{el,time,editor}=e;
 equal(e.last().angles,[0,33,90]);still(e.last());assert.equal(time.timers.size,0);
 assert(el('living').disabled);assert(!el('focusTools').hidden);
 const before=editor.current.face;
 slide(e,'face',before+11);await time.settle();equal(e.last().angles,[0,33,90]);
 equal(e.last().appearance.face,before+11);el('compare').click();await time.settle();
 equal(e.last().appearance.face,before);equal(e.last().angles,[0,33,90]);
 el('keep').click();equal(e.captures[0].angles,[0,33,90]);
 equal(e.captures[0].appearance.face,before+11);still(e.captures[0]);
 equal([e.captures[0].width,e.captures[0].height],[3072,1360]);e.completeBlob();
 await time.settle();el('direct').click();await time.settle();equal(e.last().angles,[0]);
 assert(!el('directPoints').hidden);e.control('angle','trio');await time.settle();
 equal(e.last().angles,[0,33,90]);assert(el('directPoints').hidden);
 e.control('shot','full');await time.settle();assert.equal(e.last().angles.length,1);
 console.log('PASS: live front, three-quarter and side, frozen motion, same-view comparison, full-res export and one-face editing.')
}
async function test(){
 projections();await triptych();await gestures();await animation();await comparison();await suspend();await embedding();
 assert.equal(network,0)
}
test().catch(error=>{console.error(error.stack?.slice(0,1400));process.exitCode=1})
 .finally(()=>{globalThis.fetch=currentFetch});
