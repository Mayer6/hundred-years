'use strict';
// Optional local Chinese dialogue. The caller passes only authored NPC lines,
// never save names, user prompts, controls or narration. This adapter has no
// microphone, network, external voice provider, audio files or persistent data.
function makeResidentVoice(host=globalThis){
  const doc=host.document,clock=()=>host.performance?.now?.()??Date.now();
  let synth=null,Utterance=null;
  try{synth=host.speechSynthesis;Utterance=host.SpeechSynthesisUtterance}catch{}
  const supported=!!(synth&&typeof synth.getVoices==='function'&&typeof synth.speak==='function'&&
    typeof synth.cancel==='function'&&typeof Utterance==='function');
  let voices=[],enabled=false,disposed=false,active=null,blocked=false,problem='';
  let lastLine='',lastId='',lastAt=-Infinity,nextStreet=0;
  const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
  const local=v=>v?.localService===true&&typeof v.lang==='string'&&/^(?:zh|cmn|yue)(?:[-_][a-z0-9]{2,8})*$/i.test(v.lang);
  const locale=v=>v.lang.replaceAll('_','-').toLowerCase();
  const code=v=>locale(v)+'|'+v.voiceURI+'|'+v.name;
  const foreground=()=>!disposed&&!blocked&&!doc?.hidden&&doc?.visibilityState!=='hidden'&&
    (typeof doc?.hasFocus!=='function'||doc.hasFocus());
  const api={setEnabled,refresh,status,speak,stop,progress,mouth,dispose,onchange:null};
  function notify(){if(typeof api.onchange==='function')api.onchange(status())}
  function status(){
    const ready=supported&&!disposed&&voices.length>0;
    const live=enabled&&active?.started&&!active.abandoned&&foreground();
    return {supported,available:ready,enabled:ready&&enabled,count:voices.length,
      active:!!live,id:live?active.id:'',
      reason:disposed?'居民语音已关闭':!supported?'本浏览器不支持语音朗读，保留字幕':
        !ready?'未检测到本机中文语音，保留字幕':problem||
        (enabled?'本机中文语音已开启':'默认关闭，开启后只用本机中文语音')}
  }
  function refresh(){
    if(disposed||!supported)return status();
    let next=[];
    try{next=Array.from(synth.getVoices()||[]).filter(local).sort((a,b)=>{
      const x=code(a),y=code(b);return x<y?-1:x>y?1:0
    })}catch{}
    const changed=voices.length!==next.length||next.some((v,i)=>code(v)!==code(voices[i]));
    voices=next;
    if(!voices.length){enabled=false;problem='';stop()}
    else if(active&&!voices.some(v=>code(v)===active.voiceKey))stop();
    if(changed)notify();
    return status()
  }
  function setEnabled(on){
    if(disposed)return false;
    if(!on){enabled=false;problem='';stop();notify();return false}
    refresh();
    // A catalog that was empty on click must never enable speech later
    // just because a voiceschanged event arrived.
    enabled=supported&&voices.length>0&&foreground();
    problem=enabled?'':voices.length?'请返回游戏窗口再开启语音':'';
    notify();return enabled
  }
  const hash=value=>{
    let h=2166136261;
    for(const c of value)h=Math.imul(h^c.charCodeAt(0),16777619);
    return h>>>0
  };
  function style(id,traits,seed,kind){
    const h=hash(id+'/'+(Number.isSafeInteger(seed)?seed:0)),female=traits?.female===true;
    const age=Number.isFinite(traits?.age)?clamp(traits.age,5,100):36;
    const manner=traits?.temperament??traits?.personality;
    const lively=manner==='lively'||manner==='活泼'?.07:manner==='calm'||manner==='沉稳'?-.06:((h>>>8)%101-50)/950;
    const rate=clamp(.994+lively+(age<15?.052:age>57?-.084:0)+(kind==='panic'?.09:0),.82,1.19);
    const pitch=clamp((age<15?1.24:female?1.055:.94)+((h>>>16)%61-30)/550-(age>57?.048:0),.82,1.34);
    // SpeechSynthesisVoice has no standard gender field. Known voice names
    // are hints only. Prefer Mandarin Chinese, then any installed Chinese.
    let best=-Infinity,pool=[];
    for(const voice of voices){
      const lang=locale(voice),name=String(voice.name||'');
      const gender=/女|female|huihui|ting.?ting|tingting|meijia|xiaoxiao|xiaoyi|hanhan|yating|sinji|karen/i.test(name)?1:
        /男|\bmale\b|kangkang|yaoyao-m|yunxi|yunjian|li.?mu|zhiwei|danny|zhi.?qiang/i.test(name)?0:-1;
      const rank=(/^zh-(?:hans-)?cn(?:-|$)/.test(lang)?9:/^(?:cmn|zh-hans)/.test(lang)?7:3)+
        (gender<0?1:gender===Number(female)?3:0);
      if(rank>best){pool=[voice];best=rank}
      else if(rank===best)pool.push(voice)
    }
    return {voice:pool[h%pool.length],pitch,rate}
  }
  function detach(rec){
    if(rec.timer!==undefined){host.clearTimeout?.(rec.timer);rec.timer=undefined}
    const u=rec.utterance;
    u.onstart=u.onboundary=u.onend=u.onerror=u.onpause=u.onresume=null;
    if(active===rec)active=null
  }
  function stop(){
    const rec=active;
    if(!rec)return;
    rec.abandoned=true;active=null;
    // Web Speech has only a queue-wide cancel. Require a start event from
    // THIS utterance and no other pending work. Never clear an unknown queue.
    // Muting is best effort if another caller queued something alongside us.
    try{rec.utterance.volume=0}catch{}
    if(rec.started){
      detach(rec);
      try{if(synth.speaking&&!synth.pending)synth.cancel()}catch{}
    }else{
      // The utterance may still be waiting for its first start event. A late
      // start must not revive captions or lip sync after hiding the page.
      if(rec.timer!==undefined){host.clearTimeout?.(rec.timer);rec.timer=undefined}
    }
  }
  function speak({id,text,traits,seed,priority=1,kind='street',source='npc'}={}){
    if(!enabled||!foreground()||source!=='npc'||typeof id!=='string'||
       !/^(?:p(?:[0-9]|1[0-9]|2[0-46-9]|[3-8][0-9])|cart[1-9]\d{0,5})$/.test(id)||
       typeof text!=='string'||!text.trim()||text.length>220||!/[\u3400-\u9fff]/.test(text)||
       /[<>\x00-\x08\x0b-\x1f]|(?:https?|file):|@/i.test(text)||
       !['street','dialogue','reaction','chat','guard','witness','panic','bump','dodge','market','greet',
         'pursuit','property','cart','guide','talk','reply','help','trade','ask','follow','apologize','farewell'].includes(kind))return false;
    const t=clock(),line=text.trim().replace(/\s+/g,' '),p=kind==='dialogue'?3:clamp(Number(priority)||1,1,3);
    if(id===lastId&&line===lastLine&&t-lastAt<2600||p===1&&t<nextStreet)return false;
    // Refresh before selecting. A previously installed local voice can be
    // removed while the page stays open. Never let the engine choose a default.
    refresh();
    if(!enabled||!voices.length||synth.paused)return false;
    if(active){
      if(p<=active.priority||!active.started||synth.pending)return false;
      stop()
    }
    if(synth.speaking||synth.pending||synth.paused)return false;
    let rec;
    try{
      const {voice,pitch,rate}=style(id,traits,seed,kind);
      if(!local(voice))return false;
      const utterance=new Utterance(line);
      utterance.voice=voice;
      if(!local(utterance.voice)||code(utterance.voice)!==code(voice))return false;
      utterance.lang=voice.lang;utterance.rate=rate;utterance.pitch=pitch;
      utterance.volume=p===3?.77:p===2?.65:.49;
      const perChar=183/rate;
      rec={utterance,id,priority:p,voiceKey:code(voice),line,perChar,started:false,abandoned:false,
        index:0,anchor:t,position:0,pausedAt:null};
      active=rec;
      const fail=()=>{
        if(active!==rec){detach(rec);return}
        detach(rec);enabled=false;problem='本机语音暂不可用，保留字幕';notify()
      };
      utterance.onerror=fail;
      utterance.onend=()=>detach(rec);
      utterance.onstart=()=>{
        rec.started=true;
        if(rec.abandoned||active!==rec||!enabled||!foreground()){
          detach(rec);
          try{if(!active&&synth.speaking&&!synth.pending)synth.cancel()}catch{}
          return
        }
        rec.anchor=clock()
      };
      utterance.onboundary=e=>{
        if(active!==rec||!rec.started||rec.pausedAt!==null||!Number.isInteger(e.charIndex))return;
        if(e.charIndex<rec.index||e.charIndex>=line.length)return;
        rec.index=e.charIndex;rec.anchor=clock()
      };
      utterance.onpause=()=>{if(active===rec)rec.pausedAt=clock()};
      utterance.onresume=()=>{
        if(active===rec&&rec.pausedAt!==null){rec.anchor+=clock()-rec.pausedAt;rec.pausedAt=null}
      };
      // Bound stalled browser implementations. No retries or queued lines.
      rec.timer=host.setTimeout?.(()=>{
        if(active!==rec)return;
        stop();enabled=false;problem='本机语音没有响应，保留字幕';notify()
      },Math.max(6200,line.length*perChar*2.4+3000));
      synth.speak(utterance);
      if(active!==rec)return false;
      lastId=id;lastLine=line;lastAt=t;nextStreet=t+2200;
      return true
    }catch{
      if(rec)detach(rec);
      enabled=false;problem='无法启动本机语音，保留字幕';notify();return false
    }
  }
  function current(id){
    const rec=active;
    if(!enabled||!rec||!rec.started||rec.abandoned||id!==rec.id||!foreground())return null;
    // Some local voices report word boundaries, others report none. Anchor
    // each estimate at the last real boundary; don't move progress backwards.
    const age=Math.max(0,(rec.pausedAt??clock())-rec.anchor);
    rec.position=clamp(Math.max(rec.position,rec.index+age/rec.perChar),0,rec.line.length);
    return rec
  }
  function progress(id){
    const r=current(id);return r?r.position/r.line.length:0
  }
  function mouth(id){
    const r=current(id);
    if(!r||r.pausedAt!==null||r.position>=r.line.length)return 0;
    const i=Math.floor(r.position),glyph=r.line[i];
    if(/[，。！、；：？…,.!?\s「」“”]/.test(glyph))return 0;
    const amplitude=.57+(glyph.charCodeAt(0)%37)/100;
    return amplitude*Math.pow(Math.max(0,Math.sin(Math.PI*(r.position-i))),.74)
  }
  function hide(){blocked=true;stop()}
  function show(){blocked=false}
  function visibility(){if(doc?.hidden||doc?.visibilityState==='hidden')hide();else show()}
  const handlers=[[synth,'voiceschanged',refresh],[doc,'visibilitychange',visibility],
    [host,'pagehide',hide],[host,'pageshow',show],[host,'blur',hide],[host,'focus',show]];
  if(supported)for(const [target,type,fn] of handlers)target?.addEventListener?.(type,fn);
  function dispose(){
    if(disposed)return;
    stop();enabled=false;disposed=true;voices=[];api.onchange=null;
    if(supported)for(const [target,type,fn] of handlers)target?.removeEventListener?.(type,fn)
  }
  refresh();return api
}
