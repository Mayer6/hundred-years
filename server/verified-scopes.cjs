'use strict';
// Original normalized factual dates drawn from Met Heilbrunn lists.
// Date granularity is a year. Adjacent reigns can overlap in a transition
// year; this does not imply simultaneous full control or exact locations.
// Regional assignment is a simulation anchor, NOT a measured residence.
const root='https://www.metmuseum.org/toah/hd/';
const groups=[
 ['roman','Europe','罗马帝国','罗马皇帝','roru/hd_roru.htm',[
 ['augustus','奥古斯都',-27,14],['tiberius','提比略',14,37],['caligula','卡利古拉',37,41],['claudius','克劳狄乌斯',41,54],['nero','尼禄',54,68],
 ['galba','加尔巴',68,69],['otho','奥托',69,69],['vitellius','维特里乌斯',69,69],['vespasian','韦斯巴芗',69,79],['titus','提图斯',79,81],['domitian','图密善',81,96],
 ['nerva','涅尔瓦',96,98],['trajan','图拉真',98,117],['hadrian','哈德良',117,138],['antoninus','安敦宁·毕尤',138,161],['marcus','马可·奥勒留',161,180],['lucius','卢基乌斯·维鲁斯',161,169],['commodus','康茂德',177,192],
 ['pertinax','佩尔蒂纳克斯',193,193],['didius','狄狄乌斯·尤利安努斯',193,193],['septimius','塞普蒂米乌斯·塞维鲁',193,211],['geta','盖塔',211,212],['macrinus','马克里努斯',217,218],['diadumenianus','迪亚杜梅尼安',218,218],['elagabalus','埃拉伽巴路斯',218,222],['alexander','亚历山大·塞维鲁',222,235],['maximinus','马克西米努斯一世',235,238],['gordian3','戈尔迪安三世',238,244],['philip','阿拉伯人菲利普',244,249],['decius','德西乌斯',249,251]
 ]],
 ['byzantine','Europe','东罗马政权、君士坦丁堡宫廷','东罗马皇帝','byru/hd_byru.htm',[
 ['constantine1','君士坦丁一世',324,337],['constantius2','君士坦提乌斯二世',337,361],['julian','尤利安',361,363],['jovian','约维安',363,364],['valens','瓦伦斯',364,378],['theodosius1','狄奥多西一世',379,395],['arcadius','阿卡狄乌斯',395,408],['theodosius2','狄奥多西二世',408,450],['marcian','马尔基安',450,457],['leo1','利奥一世',457,474],['leo2','利奥二世',474,474],['zeno','芝诺',474,475,476,491],['basiliscus','巴西利斯库斯',475,476],
 ['anastasius1','阿纳斯塔修斯一世',491,518],['justin1','查士丁一世',518,527],['justinian1','查士丁尼一世',527,565],['justin2','查士丁二世',565,578],['tiberius2','提比略二世',578,582],['maurice','莫里斯',582,602],['phocas','福卡斯',602,610],
 ['constantine3','君士坦丁三世',641,641],['heracleonas','赫拉克利奥纳斯',641,641],['constans2','君士坦斯二世',641,668],['constantine4','君士坦丁四世',668,685],['justinian2','查士丁尼二世',685,695,705,711],['leontius','利昂提奥斯',695,698],['tiberius3','提比略三世',698,705],['philippicus','菲利皮科斯',711,713],['anastasius2','阿纳斯塔修斯二世',713,715],['theodosius3','狄奥多西三世',715,717],
 ['leo3','利奥三世',717,741],['constantine5','君士坦丁五世',741,775],['leo4','利奥四世',775,780],['constantine6','君士坦丁六世',780,797],['irene','伊琳娜',797,802],['nicephorus1','尼基弗鲁斯一世',802,811],['stauracius','斯陶拉基奥斯',811,811],['michael1','米海尔一世',811,813],['leo5','利奥五世',813,820],['michael2','米海尔二世',820,829],['theophilus','狄奥斐卢斯',829,842],['michael3','米海尔三世',842,867],['basil1','巴西尔一世',867,886],['leo6','利奥六世',886,912],['alexander','亚历山大（东罗马）',912,913],['constantine7','君士坦丁七世',913,959],['romanus1','罗曼努斯一世',920,944],['romanus2','罗曼努斯二世',959,963],['nicephorus2','尼基弗鲁斯二世',963,969],['john1','约翰一世·齐米斯基斯',969,976],['basil2','巴西尔二世',976,1025],['constantine8','君士坦丁八世',1025,1028],['romanus3','罗曼努斯三世',1028,1034],['michael4','米海尔四世',1034,1041],['michael5','米海尔五世',1041,1042],['zoe','佐伊',1042,1042],['theodora','狄奥多拉',1042,1042,1055,1056],['constantine9','君士坦丁九世',1042,1055],['michael6','米海尔六世',1056,1057],['isaac1','伊萨克一世',1057,1059]
 ]],
 ['sasanian','Asia','萨珊政权、伊朗高原与两河流域核心地区','萨珊君主','saru/hd_saru.htm',[
 ['ardashir1','阿尔达希尔一世',224,241],['shapur1','沙普尔一世',241,272],['hormozd1','霍尔米兹德一世',270,271],['bahram1','巴赫拉姆一世',271,274],['bahram2','巴赫拉姆二世',274,293],['bahram3','巴赫拉姆三世',293,293],['narseh','纳尔塞赫',293,302],['hormozd2','霍尔米兹德二世',303,309],['shapur2','沙普尔二世',310,379],['ardashir2','阿尔达希尔二世',379,383],['shapur3','沙普尔三世',383,388],['bahram4','巴赫拉姆四世',388,399],['yazdgard1','伊嗣俟一世',399,420],['bahram5','巴赫拉姆五世',420,438],['yazdgard2','伊嗣俟二世',438,457],['hormozd3','霍尔米兹德三世',457,459],['peroz1','卑路斯一世',459,484],['valash','瓦拉赫什',484,488],['kavad1','卡瓦德一世',488,497,499,531],['zamaspes','扎马斯普',496,498],['khusrau1','霍斯劳一世',531,579],['hormozd4','霍尔米兹德四世',579,590],['khusrau2','霍斯劳二世',590,590,591,628],['bahram6','巴赫拉姆六世',590,591],['kavad2','卡瓦德二世',628,628],['ardashir3','阿尔达希尔三世',628,629],['shahrvaraz','沙赫尔巴拉兹',629,629],['boran','波兰女王（Boran）',630,630,631,632],['azarmidokht','阿扎尔米多赫特',630,631],['yazdgard3','伊嗣俟三世',633,651]
 ]],
 ['goguryeo','Asia','高句丽政权、朝鲜半岛北部与东北亚相关地区','高句丽王','koru/hd_koru.htm',[
 ['gwanggaeto','广开土王',391,413],['jangsu','长寿王',413,491],['munja','文咨王',491,519],['anjang','安藏王',519,531],['anwon','安原王',531,545],['yangwon','阳原王',545,559],['pyeongwon','平原王',559,590],['yeongyang','婴阳王',590,618],['yeongnyu','荣留王',618,642],['bojang','宝藏王',642,668]
 ]],
 ['baekje','Asia','百济政权、朝鲜半岛西南部','百济王','koru/hd_koru.htm',[
 ['munyeong','武宁王',501,523],['seong','圣王',523,554],['wideok','威德王',554,598],['hye','惠王',598,599],['beob','法王',599,600],['mu','武王（百济）',600,641],['uija','义慈王',641,660]
 ]]
];
const records=groups.flatMap(([prefix,baseRegion,geography,role,path,people])=>people.map(([localId,name,...dates])=>{
 if(dates.length%2)throw Error('Uneven reign window');
 const windows=[];for(let i=0;i<dates.length;i+=2)windows.push({from:dates[i],to:dates[i+1],role,geography,channel:'政权制度、宫廷及有记录的行政事务',evidence:{url:root+path,precision:'reign-year-window'}});
 return {id:'hist-'+prefix+'-'+localId,name,baseRegion,windows,caution:'来源为博物馆整理的在位年表；政权是制度作用范围，不代表其当日所在、实际疆界、个人触及人数或对每位居民的影响。洲别为模拟锚点。早期纪年可能有不同方案。'}
}));
records.push({id:'hist-cn-han-wu',name:'刘彻（汉武帝）',baseRegion:'Asia',windows:[{from:-141,to:-87,role:'西汉皇帝',geography:'西汉及有记录的中亚交往地区',channel:'行政、商贸与制度',evidence:{url:'https://asia.si.edu/education/educator-resources/teaching-china-with-the-smithsonian/explore-by-dynasty/han-dynasty/',precision:'reign-year-window'}}],caution:'在位时间和史料区域不等于实际个人位置或受影响人口。'});
module.exports=records;

// Maya city-polity reigns recorded by the Met Heilbrunn chronology. Use
// only the named polity, never treat the full Maya area as a ruler's reach.
// The legendary founder and uncertainly identified 292 CE image are excluded.
const mayaEarly='https://www.metmuseum.org/zh/toah/ht/05/caa';
const mayaClassic='https://artistproject.metmuseum.org/toah/ht/06/caa.html';
const mayaRulers=[
 ['chak-toh-ichak-i','Chak Toh Ich’ak I','Tikal（今危地马拉）',360,378,mayaEarly],
 ['siyaj-chan-kawiil-ii','Siyaj Chan K’awiil II','Tikal（今危地马拉）',411,456,mayaEarly],
 ['yax-kuk-mo','Yax K’uk Mo’','Copán（今洪都拉斯）',426,437,mayaEarly,'末年约437'],
 ['kuk-balam-i','K’uk’ Balam I','Palenque（今墨西哥 Chiapas）',431,435,mayaEarly],
 ['balam-nan','B’alam Nan','Copán（今洪都拉斯）',504,524,mayaClassic],
 ['wak-chan-kawiil','Wak Chan K’awiil','Tikal（今危地马拉）',537,562,mayaClassic,null,'Q4539889'],
 ['pakal-i','K’inich Janaab’ Pakal I','Palenque（今墨西哥 Chiapas）',615,683,mayaClassic,null,'Q371384'],
 ['yuknoom-cheen-ii','Yuknoom Ch’een II','Calakmul（今墨西哥 Campeche）',636,686,mayaClassic,null,'Q3083253'],
 ['jasaw-chan-kawiil-i','Jasaw Chan K’awiil I','Tikal（今危地马拉）',682,734,mayaClassic],
 ['waxaklajuun','Waxaklajuun Ub’aah K’awiil','Copán（今洪都拉斯）',695,738,mayaClassic],
 ['kak-tiliw-chan-yoaat','K’ak’ Tiliw Chan Yoaat','Quiriguá（今危地马拉 Motagua 河谷）',724,785,mayaClassic],
 ['chan-muwan','Chan Muwan','Bonampak（今墨西哥 Chiapas）',776,790,mayaClassic],
 ['bird-jaguar-iv','Bird Jaguar IV','Yaxchilan（今墨西哥 Chiapas）',752,768,'https://www.metmuseum.org/art/collection/search/313240'],
 ['shield-jaguar-iv','Shield Jaguar IV','Yaxchilan（今墨西哥 Chiapas）',769,771,'https://www.metmuseum.org/art/collection/search/313240','原文末年未精确，保守止于771有记录时间；非此前709年同名祖先']
];
for(const [key,name,geography,from,to,url,note,qid] of mayaRulers){
 records.push({id:'hist-maya-'+key,name,baseRegion:'North America',...(qid?{qid,identitySource:'https://www.wikidata.org/wiki/'+qid}:{}),
  windows:[{from,to,role:'具名玛雅城邦统治者',geography,channel:'宫廷、公共营建及已载制度事务',evidence:{url,precision:note?'conservative-year-window':'reign-year-window'}}],
  caution:'博物馆铭文/年表事实的原创简述；区域限具名城邦，不推导私人行踪、边界或具体受影响人口。'+(note??'')})
}
