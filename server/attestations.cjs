'use strict';
// Named people in individual dated documentary/epigraphic records.
// No inferred birth/death, invented family identities or affected headcount.
const pap='https://papyri.info/hgv/16900';
const maya='https://peabody.harvard.edu/yaxchilan';
const cast='https://collections.peabody.harvard.edu/objects/details/348457';
const andes='https://www.metmuseum.org/es/toah/ht/08/sanc.html';
function document(id,name,baseRegion,from,to,role,geography,channel,evidence,caution,aliases=[]){
 return {id,name,baseRegion,aliases,windows:[{from,to,role,geography,channel,evidence:{...evidence,kind:'documented-attestation'}}],caution}
}
const papyrus={url:pap,record:'P.Oxy. 31 2586 / TM 16900',precision:'day',date:'264-09-15',credit:'HGV and Duke Databank of Documentary Papyri, CC BY 3.0; factual abstract only',license:'CC-BY-3.0'};
const inscription={url:maya,additionalSource:cast,record:'Yaxchilan Lintel 24; Peabody cast 92-50-20/C1106',precision:'year',date:'709',credit:'Peabody Museum, Corpus of Maya Hieroglyphic Inscriptions and collection catalogue; factual abstract only'};
const andean={url:andes,record:'Central and Southern Andes, 1400–1600',precision:'approximate-year',credit:'The Metropolitan Museum of Art, Heilbrunn Timeline; factual abstract only'};
module.exports=[
 document('hist-poxy2586-hermias','Aurelius Hermias','Africa',264,264,'安排儿子学艺的父亲','埃及 Oxyrhynchos（今 Bahnasa）','家庭与工艺契约',papyrus,'文书明确为父亲，与织工不是同一身份；不推定其职业或此年之外的行踪。'),
 document('hist-poxy2586-dioskoros','Aurelius Dioskoros','Africa',264,264,'亚麻织工及学徒指导者','埃及 Oxyrhynchos（今 Bahnasa）','手工业、学徒契约',papyrus,'学徒为 Hermias 的未具名儿子，不补造姓名或年纪。'),
 document('hist-yax24-xook','Ix K’ab’al Xook','North America',709,709,'玛雅宫廷人物','Yaxchilan（今墨西哥 Chiapas）','宫廷及铭文记载',inscription,'仅具名历史活动证据；两份馆方记录换算日不同（10月24日或28日），仅取共同确认的709年；不重演仪式或推定跨区作用。',["Lady K'abal Xook","Lady Xoc"]),
 document('hist-yax24-balam','Itzamnah Balam','North America',709,709,'Yaxchilan 统治者','Yaxchilan（今墨西哥 Chiapas）','宫廷及铭文记载',inscription,'同一人物以铭文与藏品对齐，避免 Shield Jaguar 各编号重复；日期同上，不外推统治范围。',['Shield Jaguar III','Itzamnaaj Bahlam']),
 document('hist-inca-pachakuti','Pachakuti（帕查库特克）','South America',1438,1438,'印加统治者','库斯科河谷及邻近地区','政治与城市规划',{...andean,date:'约1438'},'年代为近似；库斯科政治与经济中心建设，不等于所有居民受到个人影响。',['Yupanqui','Pachacuti']),
 document('hist-inca-topa','Topa Inca Yupanqui','South America',1471,1471,'印加统治者','库斯科及印加统治核心','政权交接',{...andean,date:'约1471'},'史料为约1471年承继统治记录，不推断全境实际受影响人数。',['Topa Inca','Túpac Inca Yupanqui'])
];
// A second dated fact about the same person, not a new identity.
module.exports.find(p=>p.id==='hist-inca-topa').windows.unshift({from:1463,to:1463,role:'负责军政事务的印加王子',geography:'印加统治核心地区',channel:'政治与军政组织',evidence:{...andean,date:'约1463',kind:'documented-attestation'}});
// Cross-links are identity keys only; independent museum event dates remain
// the source for activity even when a catalog lifespan disagrees.
for(const [id,qid] of [['hist-yax24-xook','Q6470615'],['hist-yax24-balam','Q6095239'],['hist-inca-pachakuti','Q213758'],['hist-inca-topa','Q311415']]){
 const p=module.exports.find(x=>x.id===id);p.qid=qid;p.identitySource='https://www.wikidata.org/wiki/'+qid;
}

// Separately register documentary, monument-dedication and artist-signature
// dates. An image entwined with myth is evidence of its inscription/depiction,
// not literal proof that every depicted gesture occurred that day.
const stela5={url:'https://www.metmuseum.org/art/collection/search/318413',record:'Piedras Negras Stela 5, L.1970.78',precision:'day',date:'716-11-02',credit:'The Met collection catalogue; original factual abstract, loan image not reused'};
const regent={url:'https://www.metmuseum.org/perspectives/maya-stelae-great-hall',record:'Naranjo Stela 24, L.2021.28.1',precision:'year',credit:'The Met and Guatemala MUNAE; original factual abstract, no photo reproduction'};
const laPasadita={url:'https://www.metmuseum.org/art/collection/search/313240',record:'Relief with enthroned ruler and related lintels',precision:'year',credit:'The Met catalogue (James Doyle); factual abstract only'};
const labour={url:'https://papyri.info/hgv/17268',record:'P.Princ. 3 154 / TM 17268, DDbDP transcription and HGV dating',precision:'year',date:'546（编目为9月7日）',credit:'HGV/DDbDP CC BY 3.0; only original factual abstract from those sections, APIS photo/English translation not copied',license:'CC-BY-3.0'};
module.exports.push(
 document('hist-pn-yonal-ahk-ii','K’inich Yo’nal Ahk II','North America',716,716,'Yok’ib 统治者、碑刻委托者','Piedras Negras（今危地马拉）','宫廷委托艺术',stela5,'716为第五号碑奉献日期，并非整个人生或全部活动地点。'),
 document('hist-pn-kan-mo-te','K’an Mo Te’','North America',716,716,'碑文所载低阶贵族','Piedras Negras（今危地马拉）','宫廷访客名号',stela5,'日期为碑刻奉献日，画面融合历史与神话，不能断定实际会见发生于该日。'),
 document('hist-maya-lady-six-sky','Ix Wak Jalam Chan（Lady Six Sky）','North America',682,682,'抵达 Sa’aal 的王族女性','Naranjo（今危地马拉）','王族联姻及宫廷关系',{...regent,date:'682'},'到达年份不是出生年份；铭文记载和象征性图像分别处理。',['Wak Chanil Ajaw']),
 document('hist-maya-ahkal-mo-naab-iii','K’inich Ahkal Mo’ Naab III','North America',721,721,'Palenque 统治者','Palenque（今墨西哥 Chiapas）','政权交接及宫廷艺术',{url:'https://www.metmuseum.org/exhibitions/listings/2018/golden-kingdoms/exhibition-galleries',precision:'year',date:'721',credit:'The Met exhibition gallery, factual abstract'},'仅确认721年登位，不从周边图像推定个人影响人数。'),
 document('hist-la-pasadita-tiloom','Tiloom','North America',759,759,'La Pasadita 地方领主','La Pasadita（今危地马拉）','地方宫廷与跨城邦关系',{...laPasadita,date:'759'},'仅关联有年份的石刻记载，不还原会见或仪式细节。'),
 document('hist-la-pasadita-chakalte','Chakalte’','North America',771,771,'具名雕刻师','La Pasadita（今危地马拉）','工艺、宫廷艺术委托',{...laPasadita,date:'771'},'签名与有年款石刻关联；不推断出生地、师承或整段职业生涯。'),
 document('hist-pprinc154-christodoros','Aurelios Christodoros','Africa',546,546,'运输劳动者','埃及 Oxyrhynchos（今 Bahnasa）','劳务契约与预付报酬',labour,'按HGV校订年份记录；原件残缺且纪年换算曾有异议，不推定合同后续。'),
 document('hist-pprinc154-praous','Aurelios Praous','Africa',546,546,'面包师及合同相对方','埃及 Oxyrhynchos（今 Bahnasa）','工商业与劳动契约',labour,'按铭录身份记录；无证据推断雇佣以外经历。')
);
module.exports.find(p=>p.id==='hist-maya-lady-six-sky').windows.push({from:702,to:702,role:'碑刻所纪摄政女王',geography:'Naranjo（今危地马拉）',channel:'宫廷与碑刻艺术',evidence:{...regent,date:'702-01-22',precision:'day',kind:'documented-attestation'}});
for(const year of [766,771])module.exports.find(p=>p.id==='hist-la-pasadita-tiloom').windows.push({from:year,to:year,role:'La Pasadita 地方领主',geography:'La Pasadita（今危地马拉）',channel:'地方宫廷与跨城交流',evidence:{...laPasadita,date:String(year),kind:'documented-attestation'}});
module.exports.find(p=>p.id==='hist-maya-lady-six-sky').qid='Q7960729';
module.exports.find(p=>p.id==='hist-maya-lady-six-sky').identitySource='https://www.wikidata.org/wiki/Q7960729';
