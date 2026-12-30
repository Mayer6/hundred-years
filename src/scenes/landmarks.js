'use strict';
// Two seeded wayside clearings per valley, backed by weathered earthen bluffs.
// Mesh keys are bounded. World offsets, site locations and colliders stay per cell.
function landmarks(s,obj,str,X,Z) {
  const {era,lat=0,lon=0}=s.config, objects=[], sites=[], walls=[];
  const seed=hash(s.config.seed,hash(Math.round(lat*1e5),Math.round(lon*1e5)));
  const ox=X*256, oz=Z*256, roll=rng(hash(X,Z)^hash(seed,397));
  const types=[
    ['山道驿亭',['rest','eat','explore','organize']],
    ['祈年古树',['plant','relief','rest','explore']],
    ['陶窑旧址',['craft','work','explore']],
    ['山下药圃',['plant','farm','rest','explore']],
    ['塬边泉眼',['irrigate','explore','rest','plant']]
  ];
  const first=(!X&&!Z), n=first?0:floor(roll()*5);
  for(const sign of [-1,1]){
    const id=sign<0?n:first?1:(n+1+floor(roll()*4))%5;
    const k=floor(roll()*3), x=ox+82+floor(roll()*8), z=oz+sign*(73+floor(roll()*8)), ang=sign===1?PI:0;
    const local=(dx,dz,w,d,h)=>walls.push({x:x-dx*sign,z:z-dz*sign,w,d,h});
    const mesh={feature:id,k:0};
    objects.push(obj(mesh,x,z,ang,0,1,11));
    objects.push(obj({feature:'earth',k},x,z,ang,0,1,13));
    const bx=ox+100+roll()*1.22,bz=oz+sign*(88+roll()*1.4);
    const ridgeAngle=roll()*TAU;
    objects.push(obj({feature:'ridge',k},bx,bz,ridgeAngle,0,1,19));
    walls.push({x:bx,z:bz,w:5.53,d:5.53,h:8});
    for(let j=0;j<12;j++){
      const a=j*TAU/12+ridgeAngle;
      walls.push({x:bx+sin(a)*5.79,z:bz+cos(a)*5.79,w:1.42,d:1.42,h:5});
    }
    local(-3.67,3.4,.074,.074,2.19);
    if(id===0) for(const i of [-1,1])local(i*2.048,0,.305,2.274,3.49);
    if(id===1){
      objects.push(obj(str('tree',2),x,z,0,0,1.79,13));
      local(0,0,.52,.52,7);
      for(let i=0;i<14;i++)local(sin(i*TAU/14)*1.66,cos(i*TAU/14)*1.66,.291,.291,.44);
    }
    if(id===2)local(0,0,2.64,3.19,4.1);
    if(id===3)local(0,-3.42,4.26,.069,2.24);
    if(id===4)local(0,-.479,3.54,3.86,1.1);
    for(const j of [-1,1]){
      const tx=x+j*9.46,tz=z+sign*(3.88+roll()*3.15),scale=.82+roll()*.57;
      objects.push(obj(str('tree',floor(roll()*6)),tx,tz,roll()*TAU,0,scale,10));
      walls.push({x:tx,z:tz,w:.285*scale,d:.285*scale,h:3.1*scale});
    }
    sites.push({x,z:z-sign*[.33,2.41,3.93,0,4.04][id],name:types[id][0],list:types[id][1],type:'place'});
  }
  return {objects,sites,walls};
}
