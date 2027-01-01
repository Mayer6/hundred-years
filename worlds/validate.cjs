'use strict';
const {patterns}=require('../training/story-patterns.cjs');
const {validEvents}=require('./events.cjs');
const allowed=new Set(patterns.map(x=>x.id));
const eras=new Set(['shang','qin','han','tang','song','ming']);
function valid(p){
 const errors=[];
 if(!p||typeof p!=='object'||Array.isArray(p))return {ok:false,errors:['世界包须为 JSON 对象']};
 if(Object.keys(p).some(k=>!['schema','id','version','dimension','title','epoch','era','population','sources','storyPatterns','contributors','license','events'].includes(k)))errors.push('不支持的字段；内容包不得执行代码');
 if(p.schema!=='hy-world-pack/1')errors.push('世界包接口版本不支持');
 if(typeof p.id!=='string'||!(/^[a-z0-9][a-z0-9-]{1,39}\/[a-z0-9][a-z0-9-]{1,59}$/).test(p.id))errors.push('世界包需要命名空间/名称');
 if(typeof p.version!=='string'||!/^\d+\.\d+\.\d+$/.test(p.version))errors.push('版本需要 major.minor.patch');
 if(!['history','myth','fiction'].includes(p.dimension))errors.push('反事实世界须由已核对的运行时间线分叉，不直接伪造父节点');
 if(typeof p.title!=='string'||!p.title.trim()||p.title.length>40)errors.push('世界名称无效');
 if(!Number.isSafeInteger(p.epoch)||p.epoch===0||Math.abs(p.epoch)>999999)errors.push('时间起点无效');
 if(p.dimension==='history'){
  if(!eras.has(p.era)||p.population?.mode!=='historical')errors.push('历史世界必须使用已有史实时代与估计人口');
 }else{
  if(p.era!==undefined&&p.era!=='custom')errors.push('虚构世界不冒用历史时代');
  if(p.population?.mode!=='authored'||!Number.isSafeInteger(p.population.total)||p.population.total<1000000||p.population.total>1000000000000)errors.push('当前实验支持 100 万至 1 万亿作者设定人口；不能冒用历史人口');
 }
 if(!Array.isArray(p.sources)||!p.sources.length||p.sources.length>100||p.sources.some(x=>!x||!['historical','original','public-domain','licensed'].includes(x.kind)||typeof x.citation!=='string'||!x.citation.trim()||x.citation.length>300||x.kind==='licensed'&&typeof x.permission!=='string'))errors.push('每个世界需要资料来源及授权依据');
 if(p.dimension==='history'&&(!Array.isArray(p.sources)||!p.sources.some(x=>x?.kind==='historical')))errors.push('历史世界必须提供史料来源');
 if(!Array.isArray(p.storyPatterns)||p.storyPatterns.length>100||new Set(p.storyPatterns).size!==p.storyPatterns.length||p.storyPatterns.some(x=>!allowed.has(x)))errors.push('剧情机制必须是已审核的数据模板ID');
 if(p.events!==undefined&&(p.dimension==='history'||!validEvents(p.events)))errors.push('作者事件只允许在神话或原创世界中使用受限 JSON，并须声明训练授权及不行动选项');
 if(!Array.isArray(p.contributors)||!p.contributors.length||p.contributors.some(x=>typeof x!=='string'||x.length>80||!x.trim()))errors.push('需要贡献者署名');
 if(!['MIT','CC0-1.0','CC-BY-4.0','CC-BY-SA-4.0'].includes(p.license))errors.push('需声明可公开使用的世界包许可');
 // No untrusted arbitrary code, command execution, external fetch or asset
 // download. License is a contributor declaration, not automated rights proof.
 return {ok:errors.length===0,errors}
}
function assertPack(p){const r=valid(p);if(!r.ok)throw Object.assign(Error(r.errors.join('；')),{status:400});return JSON.parse(JSON.stringify(p))}
module.exports={valid,assertPack};
