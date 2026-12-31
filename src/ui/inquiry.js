'use strict';
// A typed question is an ephemeral input. Only a player-confirmed action can
// affect a relationship. No question is saved, spoken, or included in replay.
const streetInquiry=(()=>{
 let interlocutor=null,choices=[],destination=null;
 const context=f=>({f,s:state,ai:level.residents,hour,rain:localWeather(state),lost:level.lost,
  pursuit:level.pursuit,recollections:level.recollections,folks:level.folks,stops:level.stops,cam});
 function field(f){
  interlocutor=f;destination=null;
  choices=residentPrompts(context(f));
  return '<div class="inquiry">'+
   '<div class="questionForm"><input id="sayInput" aria-label="向街坊提问" type="text" enterkeyhint="send" placeholder="问问'+esc(f.name)+'，比如「织坊怎么走？」" autocomplete="off" maxlength="100">'+
   btn('inquire:send','问一问','smallAsk')+'</div>'+
   '<div class="topics">'+choices.map((t,i)=>btn('inquire:prompt:'+i,esc(t),'topic')).join('')+'</div>'+
   '<div id="answerAction"></div></div>'
 }
 function send(action,arg){
  const f=interlocutor;
  if(!state||!f||conversation!==f||modal!=='actions'||portraitView.active)return;
  if(action==='lead'){
   if(!destination)return;
   guideView.start(f,destination);return
  }
  if(action==='mark'){
   if(!destination)return;
   nav={...destination};closePanel();
   toast('已标在罗盘上 · '+nav.name);return
  }
  const input=$('sayInput');
  const question=action==='prompt'?choices[Number(arg)]:input.value?.trim();
  if(!question){input.focus();return}
  const answer=askResident({...context(f),text:String(question).slice(0,100)});
  destination=answer.marker||null;
  const line=answer.line;
  const speech=$('content').querySelector?.('.spoken');
  if(speech)speech.textContent=line;
  const confirm=answer.signal?btn('signal:'+answer.signal+':'+f.id,'确认'+esc(answer.label),'chip active'):
   destination?btn('inquire:mark',icon('pin')+' 标记'+esc(destination.name),'chip active'):'';
  const publicPlace=destination&&level.stops.some(p=>p[2]===destination.name&&
   Math.hypot(p[0]-destination.x,p[1]-destination.z)<.08);
  const option=publicPlace?level.residents.guideOption(f,destination,cam):null;
  const lead=option?.ok?btn('inquire:lead',esc(option.label),'chip escort'):'';
  const why=option&&!option.ok?note(esc(option.reason)):'';
  $('answerAction').innerHTML=confirm+lead+why;
  $('content').scrollTop=0;
  input.value='';portraitTime=0;speechDuration=clamp(.161*line.length,2.35,7.8);
  voices.stop();residentSpeech(f,line,'dialogue',3)
 }
 function clear(){destination=null;choices=[];interlocutor=null}
 return {field,send,clear}
})();
