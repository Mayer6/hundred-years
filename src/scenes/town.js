'use strict';
// The walled ward and the rural market share a street plan.
function buildTown({add,site,items,obj,plain,era,environment}){
  items.push(obj(plain,0,0,0,0,1,48));
  for(let j of [-1,1]){
   for(let x of [-29,-17,-6,6,17,29]){
    if(x===6||x===-6)continue;
    add('house',x,j*25,j>0?PI:0,(x+j+41)%6)
   }
   for(let z of [-17,-6.8,7,17])add(z===17?'house':'shop',j*10.2,z,-j*PI/2,floor(z+20)%6);
   for(let z of [-16,-5,7,17])add('house',j*27,z,-j*PI/2,abs(z)%6);
   for(let z of [-14.2,4,20.6,-20.6])add('tree',j*5.18,z,0,abs(floor(z+j))%6);
   if(environment!=='乡村'){
    for(let z of [-27,27])for(let k=0;k<4;k++)add('wall',j*(12+6*k),z*1.15,0,k);
    add('gate',0,j*27,0,0)
   }
   for(let k=0;k<3;k++)add('stall',j*4.1,(k-1)*9,-j*PI/2,k+(j>0?2:0));
   for(let z of [-45,-35,37,49])add('house',j*29,z,-j*PI/2,abs(z)%4)
  }
  add(['shang','qin','han'].includes(era)?'gate':'pagoda',11,-43,0,0);
  add('well',-3,14);site(-3,14,'坊井',['rest','organize','relief']);
  site(4,0,'东市布棚',['trade','work','craft']);site(0,-26,'北门',['petition','organize','relief']);
  site(11,-39,'讲堂',['teach','learn','petition']);
}
