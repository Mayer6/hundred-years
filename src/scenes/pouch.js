'use strict';
// A cloth-wrapped bundle, with a folded neck, cord, lacquered name tablet,
// tied coins and jacquard trim. Local +Y up, the cord lies on the street.
function buildPouch(g){
 const n=36,tau=2*Math.PI,{sin,cos}=Math;
 const cloth=['#953c26','#b54a2b','#8b321d','#a34127','#ad4222'];
 const cord='#e7c07c',edge='#6c2b1c',coin='#d79743';
 const radius=(a,i)=>1+(.033+i*.01)*cos(a*9+.33*i)+.084*cos(a*3-.23*i);
 const levels=[[.012,.14],[.031,.189],[.104,.194],[.193,.177],[.226,.121],[.25,.077],[.275,.079],[.311,.116],[.338,.137]];
 const p=(k,j)=>{
  const a=tau*k/n,[y,r]=levels[j],size=r*radius(a,j);
  return [size*cos(a)+.012*j/8,y+(j>5?.011*sin(a*7):.003*cos(a*5)),size*.87*sin(a)]
 };
 for(let i=0;i<n;i++)for(let j=0;j<levels.length-1;j++){
  const c=j===5?edge:cloth[(i+Math.floor(j*.36))%cloth.length];
  g.quad(p(i,j),p(i,j+1),p(i+1,j+1),p(i+1,j),c);
  if(j===1||j===4||j===7)g.beam(p(i,j),p(i+1,j),.0067,j===4?coin:cord);
  if(!j)g.tri(p(i,0),p(i+1,0),[0,.011,0],edge);
  if(j===7)g.tri(p(i+1,8),p(i,8),[.013,.271,0],'#592419')
 }
 function ring(x,y,z,rx,rz,ry,r,color,phase=0){
  const pt=t=>[x+cos(t)*rx,y+sin(t)*ry,z+sin(t)*rz+.009*cos(t+phase)];
  for(let j=0;j<24;j++)g.beam(pt(tau*j/24),pt(tau*(j+1)/24),r,color)
 }
 for(let i=0;i<3;i++)ring(.012,.249+i*.008,0,.098,.086,.004,.008,cord,i*.41);
 for(let i of [-1,1]){
  ring(.055*i,.275,.089,.057,.01,.025,.008,'#d59f49',i);
  g.beam([.004,.269,.095],[i*.046,.144,.185],.008,cord);
  for(let j=-2;j<=2;j++)g.beam([i*.046,.144,.185],[i*.047+j*.006,.081,.20],.0041,i>0?coin:'#96402b')
 }
 g.box(.013,.17,.173,.064,.1,.011,'#4b231a',.35,.07,-.12);
 for(let j=-1;j<2;j++)g.box(.013+j*.013,.166,.185,.004,.038,.004,coin,.35,.09,-.12);
 for(const s of [-1,1])g.box(.013,.17+s*.041,.184+s*.013,.06,.004,.006,'#ceb176',0,0,-.12);
 g.box(.014,.266,.097,.024,.025,.024,coin,.19,.42,.37);
 for(const x of [-.17,.18]){
  ring(x,.018,.176,.028,.027,0,.015,coin);
  g.box(x,.017,.175,.027,.008,.026,'#6c5124')
 }
}
