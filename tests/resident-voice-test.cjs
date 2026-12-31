'use strict';
// No real voice engine, speaker or microphone is touched. The fake clock
// drives a local-only SpeechSynthesis stand-in synchronously.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const srcPath=path.resolve(__dirname,'../src/audio/resident-voice.js');
const code=fs.readFileSync(srcPath,'utf8');
const makeResidentVoice=Function(code+';return makeResidentVoice')();
const eventTarget=()=>{
 const events=new Map();
 return {
  addEventListener(k,fn){if(!events.has(k))events.set(k,new Set());events.get(k).add(fn)},
  removeEventListener(k,fn){events.get(k)?.delete(fn)},
  emit(k,arg){for(const fn of events.get(k)||[])fn(arg)},
  count(){return [...events.values()].reduce((n,s)=>n+s.size,0)}
 }
};
const voice=(name,lang='zh-CN',localService=true)=>({name,lang,voiceURI:'local:'+name,localService});
const localA=voice('Local Female'),localB=voice('Local Male'),other=voice('Local Taiwan','zh-TW');
const english=voice('English','en-US'),cloud=voice('Cloud','zh-CN',false),unknown={name:'Unknown',lang:'zh-CN'};
const sample={id:'p0',text:'早上好，今天还进城吗？',seed:24000036,traits:{age:24,female:true}};
function fixture(list=[localA,localB,other,english,cloud,unknown],auto=true){
 let now=0,timer=0,cancels=0,spoken=[],ready=list;
 const timers=new Map();
 const document={...eventTarget(),hidden:false,visibilityState:'visible',hasFocus:()=>true};
 const synth={...eventTarget(),speaking:false,pending:false,paused:false,
  getVoices(){return ready},
  speak(u){assert.strictEqual(u.voice.localService,true);spoken.push(u);if(auto)this.start();else this.pending=true},
  start(){this.pending=false;this.speaking=true;spoken.at(-1).onstart?.({})},
  finish(){this.speaking=false;this.pending=false;spoken.at(-1)?.onend?.({})},
  cancel(){cancels++;this.speaking=this.pending=false},
  fail(){this.speaking=false;spoken.at(-1).onerror?.({error:'voice-unavailable'})}};
 const host={...eventTarget(),document,speechSynthesis:synth,
   SpeechSynthesisUtterance:class {constructor(text){this.text=text;this.volume=1}},
   setTimeout(fn,ms){const id=++timer;timers.set(id,{at:now+ms,fn});return id},
   clearTimeout(id){timers.delete(id)},performance:{now:()=>now}};
 const api=makeResidentVoice(host);
 return {api,synth,host,document,spoken,timers,
   voices(list){ready=list;synth.emit('voiceschanged')},
   advance(ms){now+=ms;for(const [id,t] of timers)if(t.at<=now){timers.delete(id);t.fn()}},
   cancelled:()=>cancels}
}
function eligibility(){
 const empty=makeResidentVoice({});assert(!empty.status().supported);
 assert(!empty.setEnabled(true));assert(!empty.speak(sample));empty.stop();empty.dispose();
 for(const bad of [english,cloud,unknown,voice('wrong','zh-CN','true'),voice('unknown',''),voice('bad','zh_CN@bad')]){
  const {api,spoken}=fixture([bad]);
  assert(!api.status().available);assert(!api.setEnabled(true));assert(!api.speak(sample));
  assert.equal(spoken.length,0);api.dispose()
 }
 const {api,voices,spoken,synth,cancelled}=fixture([]);
 assert(!api.setEnabled(true));let changes=0;api.onchange=()=>changes++;
 voices([cloud,english,other]);assert(changes);assert.equal(api.status().count,1);
 assert(!api.status().enabled);assert(!api.speak(sample));assert(api.setEnabled(true));
 assert(api.speak(sample));assert.equal(spoken[0].lang,'zh-TW');
 voices([english,cloud]);assert.equal(cancelled(),1);
 assert(!api.status().active&&!api.status().enabled&&!api.status().available);
 voices([localA]);assert(!api.status().enabled);
 assert(!api.speak(sample));assert(!synth.speaking)
}
function personalities(){
 const {api,synth,spoken,advance}=fixture();
 assert(!api.status().enabled);assert.equal(api.status().count,3);
 assert(!api.speak(sample));assert(api.setEnabled(true));
 const read=(traits,id='p0')=>{
  assert(api.speak({...sample,traits,id,kind:'dialogue'}));
  const u=spoken.at(-1);synth.finish();advance(3000);return u
 };
 const woman=read({age:30,female:true}),man=read({age:30,female:false});
 assert.equal(woman.voice,localA);assert.equal(man.voice,localB);
 assert(man.pitch<woman.pitch);assert.equal(woman.lang,'zh-CN');
 const child=read({age:9,female:true}),elder=read({age:70,female:true});
 assert(child.pitch>elder.pitch&&child.rate>elder.rate);
 const calm=read({age:29,female:false,temperament:'沉稳'}),eager=read({age:29,female:false,temperament:'活泼'});
 assert(calm.rate<eager.rate);
 const again=read({age:30,female:true});assert.equal(again.pitch,woman.pitch);assert.equal(again.rate,woman.rate);
 assert(spoken.every(u=>u.volume>0&&u.volume<=.8&&u.rate>.75&&u.rate<1.3&&u.pitch>.7&&u.pitch<1.4))
}
function progress(){
 const {api,synth,advance,spoken,timers}=fixture();
 api.setEnabled(true);assert(api.speak(sample));
 const u=spoken[0];assert.equal(api.status().id,'p0');
 assert.equal(api.mouth('p1'),0);assert.equal(api.progress('p1'),0);
 advance(82);assert(api.mouth('p0')>.4);const begin=api.progress('p0');assert(begin>0&&begin<.3);
 u.onboundary({charIndex:3});assert.equal(api.mouth('p0'),0,'Punctuation should close the mouth');
 const before=api.progress('p0');assert(before>=3/sample.text.length);
 u.onboundary({charIndex:-1});u.onboundary({charIndex:NaN});u.onboundary({charIndex:1});
 assert(api.progress('p0')>=before);
 u.onboundary({charIndex:5});advance(75);assert(api.mouth('p0')>.4);
 u.onpause();const frozen=api.progress('p0');advance(1000);
 assert.equal(api.mouth('p0'),0);assert.equal(api.progress('p0'),frozen);
 u.onresume();advance(40);assert(api.progress('p0')>frozen);
 synth.finish();assert.equal(api.mouth('p0'),0);assert.equal(api.progress('p0'),0);
 assert(!api.status().active);assert.equal(timers.size,0);
 advance(3000);assert(api.speak(sample));advance(510);
 assert(api.progress('p0')>.14,'No boundary events still need a fallback');synth.finish()
}
function interruptions(){
 const {api,host,document,synth,advance,spoken,cancelled,timers}=fixture();
 api.setEnabled(true);
 // Another app already owns the speech engine. Do not interrupt it or join
 // its queue, even when an urgent line has been requested.
 synth.speaking=true;assert(!api.speak({...sample,priority:3}));api.stop();assert.equal(cancelled(),0);
 synth.speaking=false;synth.pending=true;assert(!api.speak(sample));synth.pending=false;
 synth.paused=true;assert(!api.speak(sample));synth.paused=false;
 assert(api.speak(sample));const former=spoken.at(-1).onend;
 for(let i=0;i<50;i++)assert(!api.speak({...sample,id:'p3',text:'看这里。'}));
 assert.equal(spoken.length,1);assert.equal(cancelled(),0);
 const dialogue={...sample,id:'p1',text:'快往街边走！',kind:'dialogue'};
 assert(api.speak(dialogue));assert.equal(spoken.length,2);assert.equal(cancelled(),1);
 former();assert.equal(api.status().id,'p1','Stale completion cleared a different NPC');
 assert(!api.speak({...sample,id:'p3',priority:1}));synth.pending=true;api.stop();
 assert.equal(cancelled(),1,'A foreign queued utterance was cancelled');assert(!api.status().active);
 synth.finish();advance(3000);assert(api.speak(sample));document.hidden=true;
 document.emit('visibilitychange');assert.equal(cancelled(),2);assert(!api.speak(dialogue));
 document.hidden=false;document.emit('visibilitychange');assert(!api.status().active);
 advance(3100);assert(api.speak(dialogue));host.emit('blur');assert.equal(cancelled(),3);
 assert(!api.speak(sample));host.emit('focus');advance(3000);assert(api.speak(sample));
 host.emit('pagehide');assert.equal(cancelled(),4);host.emit('pageshow');assert(!api.status().active);
 api.dispose();api.dispose();assert(!api.speak(sample));assert.equal(timers.size,0);
 assert.equal(host.count()+synth.count()+document.count(),0)
}
function failures(){
 const {api,synth,advance,spoken,host,cancelled,timers}=fixture([localA],false);
 api.setEnabled(true);assert(api.speak(sample));assert(!api.status().active);assert.equal(api.mouth('p0'),0);
 host.emit('blur');assert.equal(cancelled(),0);assert.equal(spoken[0].volume,0);
 synth.start();assert.equal(cancelled(),1);assert(!api.status().active);
 host.emit('focus');advance(3000);assert(api.speak(sample));synth.start();synth.fail();
 assert(!api.status().enabled);assert.equal(timers.size,0);assert.match(api.status().reason,/字幕/);
 advance(3000);api.setEnabled(true);assert(api.speak(sample));synth.start();advance(20000);
 assert(!api.status().enabled);assert.equal(cancelled(),2);
 const bad=fixture([localA]);bad.synth.speak=()=>{throw Error('Not available')};
 assert(bad.api.setEnabled(true));assert(!bad.api.speak(sample));
 assert(!bad.api.status().enabled);assert.equal(bad.timers.size,0);
 const unsupported=fixture([localA]);unsupported.synth.getVoices=()=>{throw Error('Denied')};
 assert(!unsupported.api.setEnabled(true));assert.equal(unsupported.spoken.length,0)
}
function privacy(){
 const {api,spoken}=fixture();api.setEnabled(true);
 for(const change of [{source:'config'},{kind:'prompt'},{id:'player'},{id:'p90'},{id:'p25'},{id:null},
   {text:'<script>不合适</script>'},{text:'过长'.repeat(400)},{text:'https://example.invalid/测试'},{text:''},{text:'no Chinese text'}]){
   assert(!api.speak({...sample,...change}))
 }
 assert.equal(spoken.length,0)
}
eligibility();personalities();progress();interruptions();failures();privacy();
console.log('PASS: opt-in Chinese system voices, no remote fallback or queue, identity and age controls, boundary timing, missing boundaries, inactivity, cleanup and no-API fallback.');
