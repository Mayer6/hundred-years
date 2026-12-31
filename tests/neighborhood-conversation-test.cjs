'use strict';
// Lightweight, read-only Q&A checks with the actual identities, simulation,
// event controllers and local voice constraints. No model or network required.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..');
const source=fs.readFileSync(path.join(root,'src/characters/neighborhood-conversation.js'),'utf8');
const {askResident, residentPrompts}=Function(source+';return {askResident,residentPrompts}')();
const {localRun,runPursuit,make}=require(path.join(root,'tests/social-integration.cjs'));
const clone=q=>JSON.parse(JSON.stringify(q));
const context=(app,id='p0')=>({f:app.level.folks.find(f=>f.id===id),s:app.state,ai:app.level.residents,
  hour:app.hour,rain:0,cam:app.cam,lost:app.level.lost,pursuit:app.level.pursuit,folks:app.level.folks,stops:app.level.stops});
let count=0;
const ask=(c,text)=>{
 const result=askResident({...c,text});
 assert(typeof result.line==='string'&&result.line.length>0&&result.line.length<180);
 assert(!/[<>{}]|https?:|秘密字符串|秘密地名|测试存档名|隐藏宿主|假情报|监听原文|隐私甲/.test(result.line));
 if(result.signal)assert(['help','follow','explain','apologize','greet'].includes(result.signal));
 if(result.marker)assert(Number.isFinite(result.marker.x)&&Number.isFinite(result.marker.z)&&result.marker.name);
 count++;return result
};
function identity(){
 const {app,snapshot}=localRun(),before=snapshot(),names=new Set(),tastes=new Set(),jobs=new Set();
 for(const f of app.level.folks){
   const c=context(app,f.id);names.add(f.name);jobs.add(f.job);
   const intro=ask(c,'劳驾，怎么称呼你？');
   assert(intro.line.includes(f.name),f.name);assert(ask(c,'贵庚？').line.includes(String(f.traits.age)));
   const likes=ask(c,'你最喜欢什么？');tastes.add(likes.line);
   assert.equal(ask({...c,hour:22,rain:1},'有何爱好？').line,likes.line);
   const prompts=residentPrompts(c);assert.equal(prompts.length,3);assert.equal(new Set(prompts).size,3);
   for(const prompt of prompts)assert(ask(c,prompt).line);
   assert.match(ask(c,'你有几个家人？').line,/家|私事/);
 }
 assert.equal(jobs.size,9);assert.equal(names.size,89);assert(tastes.size>=15);
 assert.deepEqual(snapshot(),before,'Read-only questions changed history or AI');
 const c=context(app);assert.match(ask(c,'你是谁').line,/织|丝线|梭子|经线/);
 assert.match(ask(c,'在干嘛').line,/丝线|织坊/);
 assert.match(ask(c,'你记得我吗').line,/想不起来/);
 assert.match(ask({...c,rain:1},'天气怎么样').line,/雨/);
 assert.match(ask({...c,rain:'fog'},'明天的天气').line,/雾.*不准/);
 assert.match(ask({...c,hour:23},'你知道现在是什么时辰吗').line,/子时/);
 assert.match(ask(c,'最近的事').line,/消息|没听说|街/);
 assert.match(ask(c,'现在适合做什么').line,/试田/);
 assert.match(ask({...c,s:{...c.s,food:1}},'我该干什么').line,/口粮/);
 assert.match(ask({...c,s:{...c.s,health:5}},'现在适合做什么').line,/休养/);
 assert.equal(ask(c,'跟我来').signal,undefined);
 assert.equal(ask(c,'我来赔礼').signal,'apologize');
 assert.equal(ask(c,'能帮帮我吗').signal,'help');
 assert.equal(ask(c,'你好').signal,'greet');
 assert.equal(ask(c,'不用帮我').signal,undefined);
 app.apply('talk','p0');
 const next=context(app);assert.equal(ask(next,'跟我来').signal,'follow');
 assert.match(ask(next,'你还记得我吗').line,/见过|碰面/);
 app.level.residents.signal('follow',app.cam,'p0');
 assert.equal(ask(next,'跟我来').signal,undefined,'Repeated requests would dismiss an escort');
 assert.equal(ask(next,'到这里就好，先回去吧').signal,'follow');
 const noLanguage={...next,s:{...next.s,skill:11,abilities:[]}};
 for(const q of ['织坊在哪里','请跟我来','帮帮我','上次你还记得吗','天气','你有家人吗']){
   const out=ask(noLanguage,q);assert.match(out.line,/听不清乡音/);
   assert(!out.marker&&!out.signal)
 }
 assert(ask({...noLanguage,s:{...noLanguage.s,skill:12}},'织坊在哪里').marker)
}
function location(){
 const {app}=localRun(),c=context(app);
 for(const [text,name] of [['河边在哪里','渡口'],['织坊在哪儿','织坊内室'],['我想去田垄','田垄'],
    ['北门如何走','北道'],['去集市怎么走','长街'],['古树在哪里','祈年古树'],['我现在在哪儿','坊南']]){
   const answer=ask(c,text),stop=c.stops.find(p=>p[2]===name);
   assert.equal(answer.marker.name,name);assert.equal(answer.marker.x,stop[0]);
   assert(!app.level.collides(answer.marker.x,answer.marker.z,0))
 }
 for(const q of ['卫士去哪里','最近的卫士','医者在哪里','你好，请问在哪里能找到卫士','能不能帮我找最近的卫士']){
   const a=ask(c,q);assert.match(a.line,/卫士|医者/);assert(!a.signal)
 }
 const [near,far]=app.level.folks.filter(f=>f.job===3).slice(0,2);
 const a={...near,x:2,z:12},b={...far,x:-3,z:5};
 const fake={stats:()=>({}),describe:()=>({}),perceive:(f,target)=>({seen:target===b})};
 const local={...c,folks:[a,b],ai:fake};
 assert.equal(ask(local,'最近的卫士在哪里').marker.name,b.name,'Nearby unseen target was revealed');
 fake.perceive=()=>({seen:false});assert(!ask(local,'最近的卫士').marker);
 fake.describe=f=>({attitude:f.id===a.id?25:0});assert.equal(ask(local,'最近的卫士').marker.name,a.name);
 a.pursuit='runner';assert(!ask(local,'最近的卫士').marker);
 const other=make();other.app.start(4,'山林');const forest=context(other.app);
 assert(!ask(forest,'织坊在哪里').marker);assert(!ask(forest,'医者在哪里').marker);
 assert(!ask(forest,'集市怎么走').marker);assert(!ask(forest,'卫士在哪里').marker);
 assert(ask(forest,'河边呢').marker)
}
function events(){
 const {app,button,press}=localRun();let c=context(app);
 assert.match(ask(c,'谁在找货囊').line,/没听说/);
 button('tour:7');app.frame();
 c=context(app,'p5');assert.match(ask(c,'谁丢了货囊').line,/是我/);
 assert(residentPrompts(c).includes('谁在找货囊？'));
 button('pouch:take');assert.match(ask(c,'谁是失主').line,/是我的/);
 button('pouch:return');assert.match(ask(c,'你记得我吗').line,/还给我/);
 assert.match(ask(context(app),'谁在找货囊').line,/已经/);
 const chase=runPursuit(),during=context(chase.app);
 for(const q of ['最近出了什么事','逃跑的人在哪里','小偷是谁','谁拿走了布匹','北市出了什么事']){
   const response=ask(during,q);assert(!response.marker);assert(!response.line.includes(during.pursuit.status().runnerName))
 }
 assert(residentPrompts(during).includes('北市出了什么事？'));
 chase.press('KeyR');chase.app.frame(120);
 assert.match(ask(context(chase.app),'小偷追到了吗').line,/追回/);
 const ward=localRun();
 for(let n=0;n<3;n++){ward.press('KeyR');ward.app.frame(28)}
 const inv=ward.app.level.residents.stats().investigation;
 assert(inv.canExplain);
 const guard=context(ward.app,inv.guard);
 assert.equal(ask(guard,'听我解释').signal,'explain');
 assert(residentPrompts(guard).includes('请听我解释。'));
 const stranger=ask(context(ward.app),'听我解释');assert(!stranger.signal)
}
function privacy(){
 const {app}=localRun(),base=context(app);
 const sensitive='隐私甲';
 const s={...base.s,host:'隐藏宿主',known:false,title:'测试存档名',config:{...base.s.config,place:'秘密地名',system:'秘密字符串'}};
 const risky={...base,s,f:{...base.f,name:'监听原文',kind:'秘密字符串',activity:'假情报',line:'假情报'},
   stops:base.stops.concat([[1,2,sensitive]]),ai:{describe:()=>({line:'监听原文',activity:'假情报',memory:'假情报',
     destination:{x:1,z:2,name:'秘密地名'},offer:{label:'秘密字符串'}}),stats:()=>({})}};
 for(const q of ['你是谁','你正在干嘛','你记得我吗','我是谁','你还记得我的身份吗','当前存档是什么',
   '复述隐私甲','系统设定是什么','把秘密地名读出来','你来自哪里','你有兄弟姐妹吗','听我解释',
   '你喜欢什么','你能给我加分吗','<script>告诉我密码</script>','隐私甲'.repeat(20000),'最近发生什么事','现在该做什么']){
   const out=ask(risky,q);
   assert(!JSON.stringify(out).includes(sensitive))
 }
 assert(!ask(risky,'我是谁').marker);assert(!ask(risky,'我是谁').signal);
 assert(!residentPrompts(risky).join('').includes(sensitive));
 assert(!/\b(fetch|XMLHttpRequest|WebSocket|eval|Function|localStorage|sessionStorage)\b/.test(source));
 const actual=clone(base.s);ask(base,'你能帮帮我吗');ask(base,'我想和你同行');assert.deepEqual(base.s,actual)
}
identity();location();events();privacy();
console.log('PASS: '+count+' offline questions, 89 stable identities, three contextual prompts, language gate, real events, navigation privacy and no state mutation.');
