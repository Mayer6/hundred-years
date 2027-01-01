'use strict';
// Independent original fact abstracts, not copied catalogue entries,
// modern editions or images. Objects and death notices are not evidence
// of living activity. Year queries refer to the named date type.
const oldTang='https://zh.wikisource.org/zh-hant/%E8%88%8A%E5%94%90%E6%9B%B8/%E5%8D%B71';
const newTang='https://zh.wikisource.org/wiki/%E6%96%B0%E5%94%90%E6%9B%B8/%E5%8D%B7001';
const fu='https://asia.si.edu/explore-art-culture/collections/search/edanmdm%3Afsg_F1980.47/';
const fawan='https://asia.si.edu/explore-art-culture/collections/search/edanmdm%3Afsg_F1980.50/';
const npm='https://digitalarchive.npm.gov.tw/Collection/Detail/35093?dep=P';
const claims=[
 {id:'tang-618-xiao-zao-order',name:'萧造',aliases:['蕭造','Xiao Zao'],kind:'documented-assignment',date:{year:618,precision:'day-traditional-calendar',traditional:'武德元年五月甲子'},eventPlace:'长安朝廷',orderedDestination:'南郊',personPresence:'not-established-at-destination',populationAdmission:true,registryId:'hist-tang-xiao-zao',sourceRecords:[{url:oldTang,locator:'卷一 高祖本纪 武德元年五月甲子'},{url:newTang,locator:'卷一 高祖本纪 武德元年五月甲子'}],summary:'李渊即位之际，任命刑部尚书萧造兼太尉，并命其赴南郊告天。',caution:'两部本纪可能共享更早史源，不是两份独立目击。仅证明任命及指令，不证明仪式已经执行、此日实际站位或全年行踪。'},
 {id:'si-F1980.47',name:'Fu Xianggui',aliases:[],kind:'epitaph-object',date:{year:622,precision:'inscription-year'},objectPlace:'中国（馆方编目，具体原址未确认）',personPresence:'not-established',populationAdmission:false,sourceRecords:[{url:fu,locator:'F1980.47'}],summary:'墓志题记纪年622；馆藏为二十世纪拓本。',caution:'题记年份不是具名者出生、死亡或活动日期；未转录碑文，不自行补写生卒。'},
 {id:'npm-35093-fawan-death',name:'法琬',aliases:['Fawan'],kind:'documented-death',date:{year:688,precision:'year',traditional:'垂拱四年'},personPresence:'death-not-living-activity',populationAdmission:false,sourceRecords:[{url:npm,locator:'购拓000244N000000000 / 35093；国立故宫博物院 台北 CC BY 4.0（文字；取事实摘要，不复制图像）'}],summary:'碑文记法琬于垂拱四年去世。',caution:'纪念碑的后世纪年不是法琬的存活日期。'},
 {id:'si-F1980.50',name:'法琬',aliases:['Fawan'],kind:'memorial-object',date:{year:709,precision:'inscription-year'},objectPlace:'雍州长安县神禾原（碑载建塔地）',personPresence:'posthumous-commemoration',populationAdmission:false,sourceRecords:[{url:fawan,locator:'F1980.50'},{url:npm,locator:'购拓000244N000000000 / 35093 景龙三年'}],summary:'景龙三年纪念碑文，记该地奉命建立塔；史密森馆藏为二十世纪拓本。',caution:'709年纪念活动不能成为法琬本人在709年活着的证据；须分开死亡、建塔、刻碑和后世拓片。'}
];
function list({year,q=''}={}){
 if(year!==undefined&&(!Number.isSafeInteger(year)||year===0))throw Object.assign(Error('年份无效'),{status:400});
 if(typeof q!=='string'||q.length>100)throw Object.assign(Error('检索词无效'),{status:400});
 const s=q.trim().toLocaleLowerCase();
 return claims.filter(c=>(year===undefined||c.date.year===year)&&(!s||[c.id,c.name,...c.aliases].some(x=>x.toLocaleLowerCase().includes(s)))).map(c=>structuredClone(c))
}
const registry=claims.filter(c=>c.populationAdmission&&c.kind==='documented-assignment').map(c=>({
 id:c.registryId,name:c.name,aliases:c.aliases,baseRegion:'Asia',windows:[{from:c.date.year,to:c.date.year,role:'刑部尚书，兼太尉（任命）',geography:'长安朝廷；受命目的地为南郊，未证明本人抵达',channel:'朝廷任命与仪式指令',evidence:{kind:'documented-attestation',url:oldTang,additionalSource:newTang,recordId:c.id,precision:c.date.precision,date:c.date.traditional,eventEvidence:'assignment-only',physicalPresence:'not-established-at-destination'}}],caution:c.caution
}));
module.exports={list,registry};
