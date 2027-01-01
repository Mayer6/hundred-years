'use strict';
// First bounded historical-context corridor. Distances, delays, group size
// and exposure probabilities are *scenario parameters*, not measured facts.
const {createHash}=require('node:crypto');
const id='chang-an-tianshan';
const sources={
 corridor:'https://whc.unesco.org/en/list/1442/',
 coordinates:'https://whc.unesco.org/en/list/1442/maps/',
 travel:'https://mzzjt.fujian.gov.cn/ztbd/fjlt/fjzs/201809/t20180904_4469159.htm',
 alternativeDate:'https://english.scio.gov.cn/featured/chinakeywords/2025-06/12/content_117925455.htm'
};
const nodes=[
 {id:'changan',name:'长安',lat:34.26,lon:108.94,source:'既有唐初游戏地理锚点；非某建筑精确位置',group:0},
 {id:'qocho',name:'高昌',lat:42+51/60+9/3600,lon:89+31/60+40/3600,source:'UNESCO 1442-005 现代遗址坐标',group:1200},
 {id:'suyab',name:'碎叶',lat:42+48/60+7/3600,lon:75+12/60+12/3600,source:'UNESCO 1442-008 现代遗址坐标',group:800}
];
const edges=[
 {id:'changan-qocho',from:'changan',to:'qocho',delayDays:45,probability:.08},
 {id:'qocho-suyab',from:'qocho',to:'suyab',delayDays:30,probability:.05}
];
const scope={fromYear:629,toYear:700,precision:'7世纪史料支持的推演时窗，出发年份有627/629差异；启用边界、耗时和接收概率均为游戏假定，不声称某年商路必然畅通。',sources};
function eligible(c,year){return c.era==='tang'&&(!c.worldPack||c.worldPack.dimension==='history')&&year>=scope.fromYear&&year<=scope.toYear}
function applyFee(s){
 if(s.dead||s.day>=36000||s.coins<1)throw Error('不能委托商队；需要一钱且此生尚未结束');
 s.coins--;s.counts.courier=(s.counts.courier||0)+1;
}
function sample(edge,base,seed,event){
 let n=0;for(let i=0;i<base;i++)if((createHash('sha256').update(seed+'|'+event+'|'+edge.id+'|'+i).digest().readUInt32LE(0)+.5)/4294967296<edge.probability)n++;
 return n
}
function view(config,year,partition){
 const asia=partition?.regional.find(r=>r.region==='Asia');
 const available=eligible(config,year)&&!!asia&&asia.outerCohort>=2000;
 return {id,year,applicable:config.era==='tang'&&(!config.worldPack||config.worldPack.dimension==='history'),available,scope,nodes,edges,allocation:available?{parent:'Asia.outerCohort',totalWithinParent:2000,unassignedOuter:asia.outerCohort-2000,outerCohort:asia.outerCohort}:null,
  note:'高昌/碎叶模拟接收群只是亚洲远端群内的非重叠分配；不增加历史人口总数、不是城镇实测人口或跨事件唯一人头。'};
}
module.exports={id,scope,nodes,edges,eligible,applyFee,sample,view};
