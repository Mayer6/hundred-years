'use strict';
// One shared prefix and seven immutable, replayable scenarios. The same
// packets are available as plain JSON under examples/ for manual imports.
function sampleJourneys(){
 const config={"era":"tang","year":618,"lat":34.26,"lon":108.94,"place":"长安里坊","mode":"soul","role":"artisan","memory":false,"system":"通晓乡音、礼仪解释、选种与水利知识","environment":"都城","seed":618729,"weights":[30,20,15,15,10,5,3,2,0]};
 const timeline=[
  ["learn","p0",0,[0,13.5],0,9],
  ["talk","p0",2,[0,13.5],0,9],
  ["observe","",3,[0,13.5],0,9],
  ["wait",1,3,[33,0],1,22],
  ["farm","",4,[-15,42.9],0,9],
  ["irrigate","",10,[-15,42.9],0,9],
  ["teach","",20,[-15,42.9],0,9],
  ["wait",25,25,[-15,42.9],0,9],
  ["wait",120,50,[-15,42.9],0,9],
  ["wait",35830,170,[-15,42.9],0,9]
 ];
 const locations=[
  ["01-初到坊南",0,9,[0,13.5,-0.13,-0.065],"cb0f087c","ac5b1bcc"],
  ["02-夜渡",3,22,[33,0,1.5707963267948966,-0.055],"daa1a3c5","0fde795e"],
  ["03-织坊清晨",4,9,[-8.24,7,-1.5707963267948966,-0.17],"fec2f9d8","1b9c84f2"],
  ["04-一块荒田",4,9,[-15,42.9,-0.01,-0.244],"fec2f9d8","1750b364"],
  ["05-金色试田",9,9,[-15,42.9,-0.01,-0.244],"fc984a5f","66550b31"],
  ["06-百年有新法",10,9,[-15,42.9,-0.01,-0.244],"b2bfb823","26454b98"],
  ["07-百年未开田",5,9,[-15,42.9,-0.01,-0.244],"831749de","5b47af8c"]
 ];
 return locations.map(([name,n,clock,camera,digest,check],i)=>{
  const events=timeline.slice(0,n);
  if(i===6)events[4]=['wait',35996,4,[-15,42.9],0,9];
  return {version:'hy-1',name,config,events,clock,camera,goal:'grow',speed:0,digest,check}
 })
}
