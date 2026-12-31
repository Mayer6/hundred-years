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
