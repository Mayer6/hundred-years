'use strict';
// Independently transcribed factual name/date pairs, not article text.
// The admitted dates are annual documentary windows, not daily locations.
// Earlier unconfirmed Japanese chronology, uncertain coalescences, and
// duplicate aliases are deliberately excluded. See WORLD-MULTIVERSE.md.
const japan='https://www.metmuseum.org/toah/hd/jaru/hd_jaru.htm';
const lineage='https://www.kunaicho.go.jp/e-about/genealogy/pdf/keizu-e.pdf';
const islam='https://www.metmuseum.org/toah/hd/isru/hd_isru.htm';
const egypt='https://www.metmuseum.org/toah/hd/phar/hd_phar.htm';
const records=[];
function add(prefix,baseRegion,role,geography,channel,url,people,extra={}){
 for(const [key,name,...years] of people){
  if(years.length%2)throw Error('Incomplete year pair');
  const windows=[];for(let i=0;i<years.length;i+=2)windows.push({from:years[i],to:years[i+1],role,geography,channel,evidence:{url,precision:'reign-year-window',...extra}});
  records.push({id:'hist-'+prefix+'-'+key,name,baseRegion,windows,caution:'仅根据公开年表记录登记该身份及制度、宫廷或社会事务的可能作用渠道；重叠在位年份、分立政权和摄政不可视作共同实际控制全国；无精确人头、疆界或每日行踪。'});
 }
}
const court='皇室与宫廷制度、礼仪及有载事务';
add('japan','Asia','日本列岛宫廷君主','飞鸟时代日本畿内宫廷及相关政权核心',court,japan,[
 ['kinmei','钦明天皇',539,571],['bidatsu','敏达天皇',572,585],['yomei','用明天皇',585,587],['sushun','崇峻天皇',587,592],['suiko','推古天皇',592,628],['jomei','舒明天皇',629,641],
 ['kogyoku-saimei','皇极天皇（齐明天皇）',642,645,655,661],['kotoku','孝德天皇',645,654],['tenji','天智天皇',668,671],['kobun','弘文天皇',671,672],['tenmu','天武天皇',673,686],['jito','持统天皇',690,697],['monmu','文武天皇',697,707]
],{additionalSource:lineage,precision:'conservative-reign-year-window'});
add('japan','Asia','日本列岛宫廷君主','奈良时代日本畿内宫廷及相关政权核心',court,japan,[
 ['genmei','元明天皇',707,715],['gensho','元正天皇',715,724],['shomu','圣武天皇',724,749],['koken-shotoku','孝谦天皇（称德天皇）',749,758,764,770],['junnin','淳仁天皇',758,764],['konin','光仁天皇',770,781]
],{additionalSource:lineage});
add('japan','Asia','日本列岛宫廷君主','平安时代日本畿内宫廷及相关政治机构',court,japan,[
 ['kanmu','桓武天皇',781,806],['heizei','平城天皇',806,809],['saga','嵯峨天皇',809,823],['junna','淳和天皇',823,833],['ninmyo','仁明天皇',833,850],['montoku','文德天皇',850,858],['seiwa','清和天皇',858,876],
 ['yozei','阳成天皇',876,884],['koko','光孝天皇',884,887],['uda','宇多天皇',887,897],['daigo','醍醐天皇',897,930],['suzaku','朱雀天皇',930,946],['murakami','村上天皇',946,967],['reizei','冷泉天皇',967,969],
 ['enyu','圆融天皇',969,984],['kazan','花山天皇',984,986],['ichijo','一条天皇',986,1011],['sanjo','三条天皇',1011,1016],['go-ichijo','后一条天皇',1016,1036],['go-suzaku','后朱雀天皇',1036,1045],['go-reizei','后冷泉天皇',1045,1068],
 ['go-sanjo','后三条天皇',1068,1072],['shirakawa','白河天皇',1072,1086],['horikawa','堀河天皇',1086,1107],['toba','鸟羽天皇',1107,1123],['sutoku','崇德天皇',1123,1141],['konoe','近卫天皇',1141,1155],
 ['go-shirakawa','后白河天皇',1155,1158],['nijo','二条天皇',1158,1165],['rokujo','六条天皇',1165,1168],['takakura','高仓天皇',1168,1180],['antoku','安德天皇',1180,1185]
],{additionalSource:lineage});
add('japan','Asia','日本列岛宫廷君主（非幕府将军）','镰仓时期日本朝廷与畿内相关机构',court,japan,[
 ['go-toba','后鸟羽天皇',1183,1198],['tsuchimikado','土御门天皇',1198,1210],['juntoku','顺德天皇',1210,1221],['chukyo','仲恭天皇',1221,1221],['go-horikawa','后堀河天皇',1221,1232],['shijo','四条天皇',1232,1242],
 ['go-saga','后嵯峨天皇',1242,1246],['go-fukakusa','后深草天皇',1246,1259],['kameyama','龟山天皇',1259,1274],['go-uda','后宇多天皇',1274,1287],['fushimi','伏见天皇',1287,1298],['go-fushimi','后伏见天皇',1298,1301],['go-nijo','后二条天皇',1301,1308],['hanazono','花园天皇',1308,1318]
],{additionalSource:lineage});
add('japan','Asia','日本南朝宫廷君主','南朝宫廷及其支持者活动的地区（不将北朝计入）',court,japan,[
 ['go-daigo','后醍醐天皇',1318,1339],['go-murakami','后村上天皇',1339,1368],['chokei','长庆天皇',1368,1383],['go-kameyama','后龟山天皇',1383,1392]
],{additionalSource:lineage});
add('japan','Asia','日本北朝宫廷君主','北朝朝廷与畿内相关机构（不将南朝计入）',court,japan,[
 ['kogon','光严天皇',1331,1333],['komyo','光明天皇',1336,1348],['suko','崇光天皇',1348,1351],['go-kogon','后光严天皇',1352,1371],['go-enyu','后圆融天皇',1371,1382]
],{additionalSource:lineage});
add('japan','Asia','日本列岛宫廷君主（非幕府将军）','室町时期日本朝廷与畿内相关机构',court,japan,[
 ['go-komatsu','后小松天皇',1382,1412],['shoko','称光天皇',1412,1428],['go-hanazono','后花园天皇',1428,1464],['go-tsuchimikado','后土御门天皇',1464,1500]
],{additionalSource:lineage});
// Go-Daigo begins before the formal later Southern Court; partition location
// into broad earlier court and later Southern Court. No control claims.
const g=records.find(p=>p.id==='hist-japan-go-daigo');
g.windows=[{...g.windows[0],from:1318,to:1336,role:'日本列岛宫廷君主',geography:'镰仓末期至建武时期的日本朝廷'},{...g.windows[0],from:1336,to:1339}];
const k=records.find(p=>p.id==='hist-japan-go-komatsu');
k.windows=[{...k.windows[0],from:1382,to:1392,role:'日本北朝宫廷君主',geography:'北朝朝廷与畿内相关机构'},{...k.windows[0],from:1392,to:1412}];
records.find(p=>p.id==='hist-japan-kogyoku-saimei').aliases=['齐明天皇','皇极天皇'];
records.find(p=>p.id==='hist-japan-koken-shotoku').aliases=['称德天皇','孝谦天皇'];
// Both catalogs explicitly distinguish the two reign titles. Conservative
// anniversary-year intersections avoid treating early legendary dates as facts.
const governing='朝廷任命、地方行政及制度传播（非人口覆盖率）';
add('rashidun','Asia','正统哈里发','阿拉伯半岛政权核心及其朝廷',governing,islam,[
 ['abu-bakr','阿布·伯克尔',632,634],['umar1','欧麦尔一世',634,644],['uthman','奥斯曼·本·阿凡',644,656],['ali','阿里·本·阿比·塔利卜',656,661]
]);
add('umayyad','Asia','倭马亚哈里发','大马士革朝廷及叙利亚政权核心',governing,islam,[
 ['muawiya1','穆阿维叶一世',661,680],['yazid1','叶齐德一世',680,683],['muawiya2','穆阿维叶二世',683,684],['marwan1','马尔万一世',684,685],['abd-al-malik','阿卜杜勒·马利克',685,705],['walid1','瓦利德一世',705,715],['sulayman','苏莱曼·本·阿卜杜勒·马利克',715,717],['umar2','欧麦尔二世',717,720],['yazid2','叶齐德二世',720,724],['hisham','希沙姆·本·阿卜杜勒·马利克',724,743],['walid2','瓦利德二世',743,744],['yazid3','叶齐德三世',744,744],['ibrahim','易卜拉欣·本·瓦利德',744,744],['marwan2','马尔万二世',744,750]
]);
add('abbasid','Asia','阿拔斯哈里发','两河流域的阿拔斯朝廷与相关政治机构',governing,islam,[
 ['saffah','萨法赫',749,754],['mansur','曼苏尔（阿拔斯）',754,775],['mahdi','马赫迪（阿拔斯）',775,785],['hadi','哈迪（阿拔斯）',785,786],['harun','哈伦·拉希德',786,809],['amin','阿明（阿拔斯）',809,813],['mamun','马蒙（阿拔斯）',813,833],['mutasim','穆阿台绥姆',833,842],['wathiq','瓦提克',842,847],['mutawakkil','穆塔瓦基勒',847,861],['muntasir','蒙塔西尔',861,862],['mustain','穆斯塔因',862,866],['mutazz','穆塔兹',866,869],['muhtadi','穆赫塔迪',869,870],['mutamid','穆塔米德',870,892],['mutadid','穆塔迪德',892,902],['muktafi','穆克塔菲',902,908],['muqtadir','穆克塔迪尔',908,932],['qahir','卡希尔（阿拔斯）',932,934],['radi','拉迪（阿拔斯）',934,940],['muttaqi','穆塔基（阿拔斯）',940,944],['mustakfi','穆斯塔克菲',944,946],['muti','穆提（阿拔斯）',946,974],['tai','塔伊（阿拔斯）',974,991],['qadir','卡迪尔（阿拔斯）',991,1031],['qaim','卡伊姆（阿拔斯）',1031,1075],['muqtadi','穆克塔迪（阿拔斯）',1075,1094],['mustazhir','穆斯塔兹希尔',1094,1118],['mustarshid','穆斯塔尔希德',1118,1135],['rashid','拉希德（阿拔斯）',1135,1136],['muqtafi','穆克塔菲（1136年继位）',1136,1160],['mustanjid','穆斯塔恩吉德',1160,1170],['mustadi','穆斯塔迪',1170,1180],['nasir','纳西尔（阿拔斯）',1180,1225],['zahir','扎希尔（阿拔斯）',1225,1226],['mustansir','穆斯坦西尔（阿拔斯）',1226,1242],['mustasim','穆斯塔绥姆（阿拔斯）',1242,1258]
]);
add('tulunid','Africa','图伦王朝统治者','埃及的图伦王朝政权核心',governing,islam,[
 ['ahmad','艾哈迈德·本·图伦',868,884],['khumarawayh','胡马拉韦',884,896],['jaysh','杰伊什·本·胡马拉韦',896,896],['harun','哈伦·本·胡马拉韦',896,905],['shayban','谢班·本·艾哈迈德',905,905]
]);
add('ikhshidid','Africa','伊赫什德王朝统治者','埃及的伊赫什德王朝政权核心',governing,islam,[
 ['tughj','穆罕默德·本·图格杰',935,946],['unujur','乌努朱尔',946,960],['ali','阿里·本·伊赫什德',960,966],['kafur','卡富尔（埃及）',966,968],['ahmad','艾哈迈德·本·阿里',968,969]
]);
add('fatimid','Africa','法蒂玛哈里发','北非伊弗里基亚的法蒂玛朝廷',governing,islam,[
 ['mahdi','欧贝德拉·马赫迪',909,934],['qaim','卡伊姆（法蒂玛）',934,946],['mansur','曼苏尔（法蒂玛）',946,953],['muizz','穆伊兹（法蒂玛）',953,975]
]);
const muizz=records.find(p=>p.id==='hist-fatimid-muizz');
muizz.windows=[{...muizz.windows[0],to:973},{...muizz.windows[0],from:973,geography:'埃及开罗的法蒂玛朝廷',evidence:{...muizz.windows[0].evidence,additionalSource:'https://www.metmuseum.org/essays/the-art-of-the-fatimid-period-909-1171'}}];
add('fatimid','Africa','法蒂玛哈里发','埃及开罗朝廷及相应政权核心',governing,islam,[
 ['aziz','阿齐兹（法蒂玛）',975,996],['hakim','哈基姆（法蒂玛）',996,1021],['zahir','扎希尔（法蒂玛）',1021,1036],['mustansir','穆斯坦西尔（法蒂玛）',1036,1094],['mustali','穆斯塔利（法蒂玛）',1094,1101],['amir','阿米尔（法蒂玛）',1101,1130],['hafiz','哈菲兹（法蒂玛）',1131,1149],['zafir','扎菲尔（法蒂玛）',1149,1154],['faiz','法伊兹（法蒂玛）',1154,1160],['adid','阿迪德（法蒂玛）',1160,1171]
]);
// Ancient Egypt: conservative local anchors for parallel dynasties.
// Psusennes I already exists in the previous registry and is not re-added.
const ancient='王室、地方行政与有记录的宗教机构';
const approx={precision:'approximate-reign-year-window'};
add('egy21','Africa','埃及第二十一王朝统治者','塔尼斯及尼罗河三角洲东部的王朝核心',ancient,egypt,[
 ['smendes','斯门戴斯一世',-1070,-1044],['amenemnisu','阿蒙尼姆尼苏',-1044,-1040],['amenemope','阿蒙尼莫普',-993,-984],['osochor','奥索霍尔',-984,-978],['siamun','西阿蒙',-978,-959],['psusennes2','普苏森尼斯二世',-959,-945]
],approx);
add('egy-amun','Africa','阿蒙神庙高级祭司','上埃及底比斯的阿蒙神庙及其相关机构','神庙事务、宗教与地方经济',egypt,[
 ['painedjem1','皮涅杰姆一世',-1070,-1032],['masaharta','马萨哈塔',-1054,-1046],['djedkhonsefankh','杰德洪塞凡赫',-1046,-1045],['menkheperre','门赫佩尔拉',-1045,-992],['smendes2','斯门戴斯二世（大祭司）',-992,-990],['painedjem2','皮涅杰姆二世',-990,-969]
],approx);
add('egy22','Africa','埃及第二十二王朝统治者','尼罗河三角洲及王朝有载的地方政权核心',ancient,egypt,[
 ['sheshonq1','舍顺克一世',-945,-924],['osorkon1','奥索尔孔一世',-924,-889],['sheshonq2','舍顺克二世',-890,-890],['takelot1','塔克洛特一世',-889,-874],['osorkon2','奥索尔孔二世',-874,-850],['sheshonq3','舍顺克三世',-825,-773],['pami','帕米',-773,-767],['sheshonq5','舍顺克五世',-767,-730],['osorkon4','奥索尔孔四世',-730,-712]
],approx);
add('egy25','Africa','库施/埃及第二十五王朝统治者','尼罗河上游库施政权及有载的埃及地区（非固定全埃及）',ancient,egypt,[
 ['piye','皮耶',-743,-712],['shabaqa','沙巴卡',-712,-698],['shebitku','沙巴塔卡',-698,-690],['taharqa','塔哈尔卡',-690,-664],['tantamani','坦沃塔玛尼',-664,-653]
],approx);
add('egy26','Africa','埃及第二十六王朝统治者','赛斯及埃及相应王朝政权核心',ancient,egypt,[
 ['necho1','尼科一世',-672,-664],['psamtik1','普萨美提克一世',-664,-610],['necho2','尼科二世',-610,-595],['psamtik2','普萨美提克二世',-595,-589],['apries','阿普里斯',-589,-570],['amasis','阿玛西斯二世',-570,-526],['psamtik3','普萨美提克三世',-526,-525]
],approx);
add('egy29','Africa','埃及第二十九王朝统治者','门德斯及相应王朝的埃及政权核心',ancient,egypt,[
 ['nepherites1','奈费里特斯一世',-399,-393],['psammuthis','普萨穆提斯',-393,-393],['achoris','阿科里斯',-393,-380],['nepherites2','奈费里特斯二世',-380,-380]
],approx);
add('egy30','Africa','埃及第三十王朝统治者','塞本尼托斯及相应王朝的埃及政权核心',ancient,egypt,[
 ['nectanebo1','内克塔内布一世',-380,-362],['teos','特欧斯',-365,-360],['nectanebo2','内克塔内布二世',-360,-343]
],approx);
add('ptolemy','Africa','托勒密王朝君主或共同统治成员','亚历山大里亚朝廷及托勒密埃及的相关机构',ancient,egypt,[
 ['ptolemy1','托勒密一世',-304,-284],['ptolemy2','托勒密二世',-285,-246],['arsinoe2','阿尔西诺伊二世',-278,-270],['ptolemy3','托勒密三世',-246,-221],['berenice2','贝勒尼基二世',-246,-221],['ptolemy4','托勒密四世',-222,-205],['ptolemy5','托勒密五世',-205,-180],['cleopatra1','克利奥帕特拉一世',-194,-176],['ptolemy6','托勒密六世',-180,-145],['cleopatra2','克利奥帕特拉二世',-175,-115],['ptolemy8','托勒密八世',-170,-116],['ptolemy9','托勒密九世',-116,-80]
],approx);
// A concrete object attests a named maker and a specific recorded year.
// Teacher names or unidentified painters are not counted as living that year.
for(const [id,name,baseRegion,year,role,geography,channel,object,url,caution] of [
 ['hist-art-sugawara-mitsushige','Sugawara Mitsushige','Asia',1257,'经卷书写者','日本镰仓时代','书写、跨地区文本传播','1257年《法华经》普门品手卷','https://www.metmuseum.org/art/collection/search/44849','卷末铭文记录制作年份和参照的宋代文本；绘画者未署名，不补造。'],
 ['hist-art-wang-zhenpeng','王振鹏','Asia',1308,'元代画家','元代宫廷','宫廷委托绘画、文化交流','1980.276','https://www.metmuseum.org/art/collection/search/40513','有日期的画卷及作者跋，不能把全部元代宫廷成员视为直接接触者。'],
 ['hist-art-umar-jaldak','Umar ibn al-Hajji Jaldak','Asia',1226,'金属器工匠','伊拉克，可能为摩苏尔（馆方归属判断）','手工业与师徒传承','91.1.586','https://www.metmuseum.org/art/collection/search/444586','铭文写明作者和老师；老师的生卒、当年在场与否未确认，不另列为当年活动。'],
 ['hist-art-petrus-christus','彼得鲁斯·克里斯蒂斯','Europe',1449,'画家','布鲁日及佛兰德斯艺术网络','绘画与城市工艺表现','1975.1.110','https://www.metmuseum.org/art/collection/search/459052','画家签名与年份明确；画面并非特定实际店铺或全部人物真实交易记录。'],
 ['hist-art-willem-van-vleuten','Willem van Vleuten','Europe',1449,'金匠','布鲁日及勃艮第宫廷的委托联系','工艺委托与地方商业','1975.1.110 馆藏研究中记录的婚礼礼物委托','https://www.metmuseum.org/art/collection/search/459052','1449年委托记录；不能确认画作中金匠是他本人。']
]) records.push({id,name,baseRegion,windows:[{from:year,to:year,role,geography,channel,evidence:{url,object,precision:'year',kind:'documented-attestation',credit:'The Met collection catalogue; original factual summary only'}}],caution});
// Exact name/identity matches reviewed against the existing licensed
// candidate index. These are identity links, not source of reign dates.
const japaneseIds={
 kinmei:329792,bidatsu:316637,yomei:349281,sushun:349238,suiko:298057,jomei:329761,'kogyoku-saimei':235296,kotoku:317980,tenji:314802,kobun:357242,tenmu:335181,jito:232026,monmu:357246,genmei:233224,gensho:235343,shomu:349263,'koken-shotoku':232955,junnin:329713,konin:958662,kanmu:314846,heizei:353558,saga:316654,junna:374136,ninmyo:349271,montoku:357225,seiwa:349243,yozei:349280,koko:440518,uda:349267,daigo:329753,suzaku:361019,murakami:374015,reizei:374125,enyu:374104,kazan:361000,ichijo:449540,sanjo:357231,'go-ichijo':374087,'go-suzaku':349296,'go-reizei':356060,'go-sanjo':45844,shirakawa:60949,horikawa:464267,toba:349284,sutoku:349287,konoe:373997,'go-shirakawa':317984,nijo:440149,rokujo:357046,takakura:357261,antoku:316651,'go-toba':316658,tsuchimikado:357269,juntoku:357249,chukyo:357253,'go-horikawa':357221,shijo:374020,'go-saga':349259,'go-fukakusa':349246,kameyama:360972,'go-uda':440538,fushimi:373949,'go-fushimi':440454,'go-nijo':374075,hanazono:440503,'go-daigo':313942,'go-murakami':440447,chokei:464039,'go-kameyama':451864,kogon:471885,komyo:555520,suko:471888,'go-kogon':555465,'go-enyu':471799,'go-komatsu':123052,shoko:451827,'go-hanazono':451926,'go-tsuchimikado':380623
};
for(const [id,num] of [...Object.entries(japaneseIds).map(([key,n])=>['hist-japan-'+key,n]),['hist-abbasid-harun',131002],['hist-ptolemy-ptolemy1',168261],['hist-art-petrus-christus',312616]]){
 const p=records.find(x=>x.id===id);if(!p)throw Error('Identity link without record: '+id);p.qid='Q'+num;p.identitySource='https://www.wikidata.org/wiki/'+p.qid;
}
module.exports=records;
