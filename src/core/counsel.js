'use strict';
// Fictional decision scenes. The history table remains the only source of
// documented facts. These lines are neither original speeches nor quotations.
// No direct audience, stock, purchases, score or outcome is implied here.
function tangCounsel(event,context={}){
 const e=typeof event==='string'?{id:event}:event;
 if(!e||typeof e.id!=='string'||!context||context.closed||context.alive===false)return null;
 const option=(kind,title,line,why)=>({kind,title,line,why});
 function scene(year,month,lead,role,motive,...options){
  // These are nominal Tang annal months. The caller owns conversion to its
  // simulation clock, the active decision window and alternative lineages.
  if(e.year!=null&&e.year!==year||e.month!=null&&e.month!==month||
     context.year!=null&&context.year!==year||context.month!=null&&context.month!==month)return null;
  if(Array.isArray(e.people)&&!e.people.some(p=>p===lead||p?.name===lead))return null;
  return {lead,role,motive,notice:'模拟推演 · 人物答复为原创台词，未见于史书。',options}
 }
 switch(e.id){
  case 'tang-618-accession':
   return scene(618,5,'李渊','新即位的皇帝',
    '改元的诏令到了长安。新旧文书交接，李渊需要知道百姓最怕哪件事办不成。',
    option('school','请识字人到坊口读诏',
     '榜文贴得再高，挑担的老人也看不懂。请人念给他听，留些工夫让他问。',
     '找先生记下街坊最常问的几件事，请他代呈。讲清诏令能少些误传，却要占用授课的时间。'),
    option('trade','让旧契据继续验货',
     '郡改作州，昨夜写下的货契，今早总得有地方可验。',
     '请商贩出示旧契和货单，向办事人说明交货何处受阻。沿用旧契可保买卖，重验文书仍需人手。'),
    option('migration','替返乡人核对地名',
     '故里换了地名，亲人却还在旧处。先替他们把两处名字对上。',
     '向归乡者收集旧地名和投亲去处，请人转交对照名册。可帮人找路，也会分走办理其他文书的人手。'));
  case 'tang-626-xuanwu':
   return scene(626,6,'李世民','秦王',
    '宫门附近气氛紧张。秦王能约束身边人，尚不能以皇帝身份向天下发令。眼下要先顾哪一处百姓？',
    option('migration','劝赶集的人折返',
     '让我的人去路口相劝。带着孩子的，先领回各自坊里。',
     '向巡街人指出哪些路口已有行人聚集，请他把情况报给秦王府。人群散得快，赶早市的人却可能误了生意。'),
    option('relief','在坊内接应伤者',
     '若有人受伤，就近寻医。别让家属还得挤到宫门前问人。',
     '问医者哪里能接诊，托人递上可接应的去处。伤者能少走一段路，平常求医的人可能要等候。'),
    option('trade','留住送粮的车',
     '车先在坊外停稳。粮是谁家的，记清了再分送，别叫人趁乱冒领。',
     '从车夫处核实货主和待收粮的坊，托人呈报名单。可保住供给，卸货分送却比整车直达更慢。'));
  case 'tang-626-wei':
   return scene(626,8,'李世民','新即位的皇帝',
    '渭水两岸仍在交涉。李世民要在京师戒严时维持城中供给，又不能让未证实的消息催人出城。',
    option('trade','分批核放粮车',
     '先验粮车。城中灶火等不得，旁的货物容后再议。',
     '请商贩与车夫核对货单，托人转报急需粮食的坊。粮车优先，其他行商要多等一阵。'),
    option('migration','为河边人家找落脚处',
     '河边来的，问清还有谁没到。先让一家人能在一处过夜。',
     '向渡口居民问清同行家属，再找愿意借宿的人家。能减少夜间奔走，接应的坊也要多备口粮。'),
    option('relief','先匀口粮给滞留者',
     '等在路上的人也要吃饭。今日能匀出多少，先把实数报来。',
     '请粮商和坊老列出可借的粮与等候的人数，托人递报。可解眼下之急，后续储备会减少。'));
  case 'tang-628-drought':
   return scene(628,3,'李世民','在位皇帝',
    '关内旱饥，已有家庭为衣食骨肉离散。李世民要兼顾眼下救人和下一季种粮。',
    option('relief','替离散人家核对名册',
     '先问清孩子去了哪里，谁还在原乡等着。赎回了人，也得让他们有饭吃。',
     '请坊老把寻亲人和知情者的记录相互核对，再托人递报。先救离散之家，留给其他缺粮户的财帛就少了。'),
    option('irrigation','修最缺水的一段渠',
     '上游若有水，先听听渠尾的农人怎么说。白挖一条干渠，只会误了田里的活。',
     '随农人查看渠首和渠尾，把可引水的位置和所需人手交给乡里。若上游有水，能救部分田地，但修渠要占用农时。'),
    option('harvest','把种粮与口粮分开',
     '种粮一旦下锅，来年拿什么播？先查各家还能留多少。',
     '请农人逐户分清余粮与种粮，呈报缺口。留种有利补播，却会加重眼下缺粮的压力。'));
  case 'tang-710-tanglong':
   return scene(710,6,'李隆基','临淄王',
    '宫苑附近将有变动。李隆基要约束追随者，免得未经核实的消息让坊中百姓也卷进来。',
    option('school','请人辨明消息出处',
     '说是亲眼所见，便问他站在何处。听旁人讲的，莫添作自家见闻。',
     '请识字人把见闻和转述分栏记下，托人递给临淄王身边的人。查证能少些误传，但会耽误报信。'),
    option('relief','请坊内医者接应',
     '若有负伤的人送来，先照看伤处。姓名和住处，等他能说话再问。',
     '问医者能否腾出安静的屋子，托人转报可接诊之处。能缩短伤者等待，夜间出诊的人手会减少。'),
    option('migration','让走散的人就近相认',
     '把寻人的消息留在坊里。天黑了，别叫老幼沿街追着人声跑。',
     '请坊老核对走散家人的姓名和约定地点，向随从转报。就近等候更稳妥，家在远坊的人可能要多等一夜。'));
  default:return null
 }
}
