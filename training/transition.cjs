'use strict';
const {createHash}=require('node:crypto'),fs=require('node:fs'),path=require('node:path'),F=require('./fit-world-baseline.cjs');
const file=path.join(__dirname,'models/transition-ridge-v1.json'),bytes=fs.readFileSync(file),model=JSON.parse(bytes);
const id=createHash('sha256').update(bytes).digest('hex');
if(model.schema!==F.VERSION||JSON.stringify(model.features)!==JSON.stringify(F.featureNames)||JSON.stringify(model.outputs)!==JSON.stringify(F.outputs)||
 Object.values(model.models).some(m=>m.weights.length!==F.featureNames.length||m.weights.some(a=>a.length!==F.outputs.length||a.some(x=>!Number.isFinite(x)))))throw Error('Invalid transition model');
function report(){return {schema:model.schema,id,accepted:model.accepted,training:model.splits.train,heldOut:{history:model.splits.finalHistory,world:model.splits.finalWorld},metrics:{history:model.evals.finalHistory,world:model.evals.finalWorld},scope:'真实拟合的小型数值预测器，训练数据全部为游戏原创模拟；不是生成式大模型，不预测历史事实或真实世界结果。',authority:'只提供可选建议；原有服务端规则及用户确认拥有唯一结算权。'}}
function recommend(s,region,choices){
 if(!model.accepted)return null;
 const x=F.features(s,region),available=choices.filter(c=>c.available);
 // Never infer availability or mutate simulation. Actual candidate set comes
 // from the server. Treat any unsupported action as no recommendation.
 const predictions=available.map(c=>({action:c.action,y:F.prediction(model.models,x,c.action)}));
 if(predictions.some(p=>!p.y||p.y.some(n=>!Number.isFinite(n))))return null;
 const ranking=Object.fromEntries(Object.keys(F.utilityWeights).map(style=>[style,predictions.map(p=>({action:p.action,relativeUtility:+F.utility(p.y,style).toFixed(4)})).sort((a,b)=>b.relativeUtility-a.relativeUtility)]));
 return {modelId:id,scope:'模拟转移的近似排序；非实际结算、非自动操作。保留不参与选项。',ranking,predictions:predictions.map(p=>({action:p.action,estimatedDelta:Object.fromEntries(F.outputs.map((k,i)=>[k,+p.y[i].toFixed(3)]))}))};
}
module.exports={report,recommend};
