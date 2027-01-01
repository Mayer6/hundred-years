'use strict';
// Play is opt-in, across title buttons, deep links, saves, trials and forks.
// The local editors and the save exporter remain accessible independently.
const StudyPanel=(()=>{
 let resume=null;
 const types=['居民互动','玩法选择','得分成就','捏脸成品'];
 const uses=['熟人问候时的手势与交谈提示','天下页的行动建议、行动卡和居民答复','功业页的得分区间和常见成就','纪事中的发型与服装搭配'];
 function modelDetails(st){
  if(!st.active)return '';
  const amount=st.predictions.reduce((a,b)=>a+b,0);
  const summary=!st.onlineModel?'尚未载入':!amount?'样本不足，沿用本地规则':'已载入 '+amount+' 项情境预测';
  return '<details class="det modelStatus"><summary>群体推演 · '+summary+'</summary>'+
   note('每种情境累计至少 24 次，最常见的结果至少出现 10 次，才会提供估计。同一玩家可以贡献多次。下表列出可用的预测项数。')+
   '<dl>'+types.map((type,i)=>'<div><dt>'+type+'<span>'+(st.onlineModel?st.predictions[i]+' 项':'未载入')+'</span></dt><dd>'+uses[i]+'</dd></div>').join('')+'</dl>'+
   note('未覆盖的情境使用本地规则。群体推演不能替你行动，也不会改动史实、财富或功业。')+'</details>'
 }
 const needsCleanup=st=>st.cleanup==='unavailable'||st.cleanup==='blocked';
 function stopped(st){
  if(st.cleanup==='changed')return '其他页面已更改参与记录。本页已停止，不影响新的授权。';
  if(st.cleanup==='unavailable')return '本页已停止。无法读取浏览器存储，不能确认旧授权和待发统计已清除。恢复访问后，请在「数据与参与」中重试清理。';
  if(!st.erased)return '本页已停止。浏览器未能清除全部参与记录。请恢复存储权限后重试清理。';
  return '已经停止参与，未提交的统计已清空。'
 }
 function open(action=null){
  resume=action;
  const st=Research.status(),ok=st.allowed;
  if(!ok&&state){withdraw(true);return}
  const clear=!ok&&needsCleanup(st);
  const explainer='<div class="studyGrid">'+[
   '时代、职业、天气与时段、互动和回应的类别',
   '时代、身份类型、当前处境、行动和结果类别',
   '时代、开局难度、得分区间、成就种类和百年阶段',
   '确认入世的游戏预设档位。保留画风、角色体型与脸型、肤色与下颌、发式、夹克配色的粗略组合'
  ].map((text,i)=>'<article><b>'+types[i]+'</b>'+note(text)+'</article>').join('')+'</div>';
  const warning=(st.stored?'':'当前浏览器无法持久保存，关闭页面会丢失暂存。')+
   (st.uncertain?' 有 '+st.uncertain+' 组统计的凭据已过期，无法确认是否送达，为防重复已停止重试。':'');
  const visible=ok?block('<b>'+st.last+'　·　待送出 '+st.waiting+' 组</b>'+(warning?note(warning):'')+modelDetails(st)+btn('dataReview','查看待提交内容','chip')+(st.active?btn('syncData',st.working?'正在同步…':'立即同步','chip',st.working):'')):'';
  popup('study','世界模型研究　/　参与说明',ok?'数据与参与设置':'入世前，请你选择',
   '<p class="studyLead">本研究版需要你同意提交以下四类游戏统计，用于训练新世界模型，改善居民反应与玩法平衡。'+(ok?'':'不同意将停留在标题页，仍可使用本地工坊和导出存档。')+'</p>'+
   explainer+visible+(clear?block('<b>本机清理尚未确认</b>'+note('旧授权和待发统计可能仍保存在浏览器中。恢复存储权限后，点「不同意，重试清理」只清理研究记录。若要手动清除全部站点数据，请先另行备份存档、角色卡和造型包。')):'')+
   '<h3>留在本机的内容</h3>'+note('不提交姓名、对话与自填文字、坐标、存档、种子、设备标识、精细面部参数、原图、导入模型或照片拟合结果。应用不将网络地址写入训练库，网络服务商在连接时会处理必要的网络信息。')+
   '<h3>发送与保存</h3>'+note('同意后，试玩和下载版都在本机合并计数，联网时自动提交。离线也能玩。研究站合并同类计数，模型使用最近 13 个周次的统计，过期计数在下次处理时清理。一次性提交凭据与计数分开保存，约 10–15 分钟失效。')+
   note('进入游戏后可随时在菜单撤回。撤回会结束游戏、清空未提交统计，保留本地存档。已合并的计数没有玩家索引，无法逐人撤销。')+
   (ok?note((st.persistent?'本浏览器已同意参与。':'仅本页已同意参与，关闭后需重新选择。')+'游戏存档和角色文件的手动导出与研究统计分开。'):''),
   ok?btn('withdraw','撤回同意','outline')+btn('close',state?'回到游戏':'返回','primary'):
    btn('decline',clear?'不同意，重试清理':'不同意，返回标题')+btn('participate',action?'同意并进入':'同意参与','primary'))
 }
 function review(){
  if(!Research.allowed)return;
  const samples=Research.review();
  const html=types.map((type,i)=>{
   const rows=samples.filter(s=>s.kind===i);
   const entries=rows.map(r=>'<li>'+esc(r.description)+'<br><code>['+r.values.join(', ')+']</code>　× '+r.count+'</li>').join('');
   return '<details class="det"'+(rows.length?' open':'')+'><summary>'+type+' · '+rows.length+' 组</summary>'+
    (entries?'<ul class="evidenceRows">'+entries+'</ul>':note('没有待提交计数。'))+'</details>'
  }).join('');
  popup('dataReview','数据与参与 / 本机快照','待提交统计',
   note('展开查看本机待送的数字行。每行包括类别、五个分类值和出现次数，不带行动顺序。重复计数最大为 4。同步可能在查看时完成。')+
   html+note('协议另含版本、同意标记与短期一次性凭据。同步成功后，本机清除对应统计。撤回同意可丢弃全部未提交内容。'),
   btn('study','返回设置')+btn('dataReview','刷新快照','primary'))
 }
 function score(s){
  const result=Research.insight(s),award=Research.commonAward(s);
  if(!result&&!award)return '';
  const points=result?'相近阶段的常见区间为「'+result.band+'」，估计占 '+result.confidence+'%。':'';
  const badge=award?'同类开局的成就记录中，「'+esc(award.name)+'」约占 '+award.confidence+'%。':'';
  return note('群体推演 · '+points+badge+'只比较相同时代和难度，得分与成就仍由本局决定。')
 }
 function gate(enter){
  if(Research.permitted())return true;
  open(enter);return false
 }
 function approve(){
  if(modal!=='study'||Research.allowed)return;
  const action=resume;resume=null;Research.approve();closePanel();
  if(action)action();else toast('已同意参与，进入游戏后开始统计。')
 }
 function reject(){
  if(modal!=='study')return;
  const before=Research.status();
  resume=null;Research.withdraw();closePanel();if(state)home();
  const st=Research.status();
  toast(before.cleanup||!st.erased?stopped(st):'未参与研究。可以继续使用本地工坊和存档导出。',st.erased?5000:10000)
 }
 function confirm(){
  if(!Research.allowed)return;
  popup('withdraw','世界模型研究','撤回并返回标题？',
   note((demo?'试玩不会自动保存，可先手动存档。':state?'将保留最近一世及手动存档。':'本地存档与角色卡不会被删除。')+'本机未提交的计数会被清空，已合并的统计无法逐人取回。'),
   (state?btn('book','先去存档'):'')+btn('study','取消')+btn('withdrawNow','确认撤回','primary'))
 }
 function withdraw(other=false){
  if(!other&&modal!=='withdraw')return;
  // Storage and visibility callbacks may both observe the same stop.
  // Leave a freshly opened, unauthorised gate in place on the title.
  if(other&&!state&&(!['study','withdraw','dataReview'].includes(modal)||modal==='study'&&resume))return;
  resume=null;Research.withdraw(other);
  if(state)home();else if(['study','withdraw','dataReview'].includes(modal))closePanel();
  const st=Research.status();
  toast(stopped(st),st.erased?6000:10000)
 }
 async function sync(){
  if(!Research.active||modal!=='study')return;
  const result=Research.flush(true);open();await result;
  if(modal==='study'&&Research.allowed)open()
 }
 function advice(s){
  const f=Research.forecast(s);
  return f?block('<b>群体推演 · '+esc(f.name)+'</b>'+note('处境相近的旅程中，这是模型预测最常见的下一步，估计占 '+f.confidence+'%。仅供参考，不影响你的时间线或得分。')):''
 }
 function outcome(s,id){
  const r=Research.outcome(s,id);
  return r?'<span class="note">同类处境的常见结果 · '+esc(r.name)+'（'+r.confidence+'%）</span>':''
 }
 function encounter(f){
  const p=Research.expect(f,'greet',localWeather(state),hour);
  return p?note('群体推演 · 同类居民受到问候时最可能出现「'+p.name+'」反应，估计占 '+p.confidence+'%。'):''
 }
 Research.onRevoke(()=>withdraw(true));
 window.addEventListener('online',()=>{if(Research.active)void Research.flush(true)});
 window.addEventListener('storage',e=>{
  if((e.key===Research.permission||e.key===null)&&Research.allowed&&!Research.permitted())withdraw(true)
 });
 return {open,review,score,outcome,gate,approve,reject,withdraw,confirm,sync,advice,encounter}
})();
