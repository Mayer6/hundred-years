'use strict';
class Geometry{
 constructor(seed){this.data=[];this.rand=rng(seed);this.material=0;this.types=null;this.bone=0;this.bones=null;this.uvFace=null;this.uvs=null}
 // Material IDs are stored separately. Ordinary scenery uses a constant
 // zero attribute and allocates no extra per-vertex material buffer.
 materialFace(){
  const count=this.data.length/9;
  if(this.bone||this.bones){
   this.bones??=Array(count).fill(0);
   this.bones.push(this.bone,this.bone,this.bone)
  }
  // UVs stay attached to the actual skin as its pose changes. Negative
  // coordinates mark faces that use stable rest-space projection instead.
  if(this.uvFace||this.uvs){
   this.uvs??=Array(count*2).fill(-2);
   const f=this.uvFace;
   if(f)this.uvs.push(f[0],f[1],f[2],f[3],f[4],f[5]);
   else this.uvs.push(-2,-2,-2,-2,-2,-2)
  }
  if(!this.material&&!this.types)return;
  this.types??=Array(this.data.length/9).fill(0);
  this.types.push(this.material,this.material,this.material)
 }
 shadedTri(a,b,c,ca,cb,cc,na,nb,nc){
  this.materialFace();
  const colors=[ca,cb,cc],normals=[na,nb,nc],points=[a,b,c];
  for(let k=0;k<3;k++){
   const p=points[k],n=normals[k],v=parseInt(colors[k].slice(1),16);
   this.data.push(p[0],p[1],p[2],n[0],n[1],n[2],(v>>16)/255,(v>>8&255)/255,(v&255)/255)
  }
 }
 tri(a,b,c,color){
  this.materialFace();
  const n=unit(cross(vec(b,a),vec(c,a))),v=parseInt(color.slice(1),16),R=(v>>16)/255,G=(v>>8&255)/255,B=(v&255)/255;
  for(let p of [a,b,c])this.data.push(p[0],p[1],p[2],n[0],n[1],n[2],R,G,B)
 }
 smoothTri(a,b,c,color,na,nb,nc){
  this.materialFace();
  const v=parseInt(color.slice(1),16),R=(v>>16)/255,G=(v>>8&255)/255,B=(v&255)/255;
  for(let [p,n] of [[a,na],[b,nb],[c,nc]])this.data.push(p[0],p[1],p[2],n[0],n[1],n[2],R,G,B)
 }
 quad(a,b,c,d,col){this.tri(a,b,c,col);this.tri(a,c,d,col)}
 cube(pts,col){for(let [a,b,c,d] of [[0,2,3,1],[4,5,7,6],[0,1,5,4],[2,6,7,3],[0,4,6,2],[1,3,7,5]])this.quad(pts[a],pts[b],pts[c],pts[d],col)}
 box(x,y,z,w,h,d,col,rx=0,ry=0,rz=0){
  let pts=[];
  for(let k=0;k<8;k++){let a=(k&1?.5:-.5)*w,b=(k&2?.5:-.5)*h,c=(k&4?.5:-.5)*d;
   if(rx)[b,c]=[b*cos(rx)-c*sin(rx),b*sin(rx)+c*cos(rx)];
   if(ry)[a,c]=[a*cos(ry)+c*sin(ry),c*cos(ry)-a*sin(ry)];
   if(rz)[a,b]=[a*cos(rz)-b*sin(rz),a*sin(rz)+b*cos(rz)];
   pts.push([x+a,y+b,z+c])}
  this.cube(pts,col)
 }
 beam(a,b,d,col){
  const t=unit(vec(b,a)),u=unit(cross(t,abs(t[1])>.97?[0,0,1]:[0,1,0])),v=cross(t,u),p=[];
  for(let k=0;k<8;k++)p.push((k&4?b:a).map((x,i)=>x+d*((k&1?.5:-.5)*u[i]+(k&2?.5:-.5)*v[i])));
  this.cube(p,col)
 }
}
