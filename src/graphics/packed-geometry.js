'use strict';
// Typed triangle sink for character builders. The script itself can load
// before Geometry. Only box, cube and beam need its helper methods, and
// those are resolved when the corresponding primitive is actually drawn.
// Read the views after construction, then pass them directly to WebGL.
class PackedGeometry {
 constructor(initialVertices=65536,seed=123){
  if(!Number.isSafeInteger(initialVertices)||initialVertices<0||initialVertices>4194304)
   throw RangeError('角色网格预留顶点数无效。');
  this.rand=rng(seed);
  this.material=0;this.bone=0;this.uvFace=null;
  this._size=0;this._capacity=Math.max(initialVertices,3);
  this._data=new Float32Array(this._capacity*9);
  this._types=null;this._bones=null;this._uvs=null
 }
 // Views expose only populated vertices. Spare capacity must never turn
 // into phantom triangles or additional material/UV values on upload.
 get data(){return this._data.subarray(0,this._size*9)}
 get types(){return this._types?.subarray(0,this._size)??null}
 get bones(){return this._bones?.subarray(0,this._size)??null}
 get uvs(){return this._uvs?.subarray(0,this._size*2)??null}
 get vertices(){return this._size}
 get capacity(){return this._capacity}
 reserve(count){
  if(!Number.isSafeInteger(count)||count<0||count>4194304)
   throw RangeError('角色网格顶点数超出上限。');
  if(count<=this._capacity)return;
  const next=Math.min(4194304,Math.max(count,Math.ceil(this._capacity*1.6)));
  // A fixed-size ArrayBuffer works with WebGL on engines that reject
  // resizable backing buffers. Never detach a previously returned view.
  const grow=(src,stride)=>{
   if(!src)return null;
   const dst=new src.constructor(next*stride);
   dst.set(src.subarray(0,this._size*stride));return dst
  };
  this._data=grow(this._data,9);this._types=grow(this._types,1);
  this._bones=grow(this._bones,1);this._uvs=grow(this._uvs,2);
  this._capacity=next
 }
 // A caller that has already expanded its indexed model may transfer
 // ownership of the complete streams instead of emitting every face again.
 appendPacked(data,types=null,bones=null,uvs=null){
  const n=data?.length/9;
  if(!(data instanceof Float32Array)||!Number.isSafeInteger(n)||n%3!==0||
    types!=null&&(!(types instanceof Uint8Array)||types.length!==n)||
    bones!=null&&(!(bones instanceof Uint8Array)||bones.length!==n)||
    uvs!=null&&(!(uvs instanceof Float32Array)||uvs.length!==2*n)||n+this._size>4194304)
   throw TypeError('角色网格属性数量不完整。');
  if(!n)return;
  if(!this._size){
   this._data=data;this._types=types;this._bones=bones;this._uvs=uvs;
   this._size=this._capacity=n;return
  }
  const i=this._size;this.reserve(i+n);this._data.set(data,i*9);
  if(types){this._types??=new Uint8Array(this._capacity);this._types.set(types,i)}
  if(bones){this._bones??=new Uint8Array(this._capacity);this._bones.set(bones,i)}
  if(uvs||this._uvs){
   this._uvs??=new Float32Array(this._capacity*2).fill(-2,0,i*2);
   if(uvs)this._uvs.set(uvs,i*2);else this._uvs.fill(-2,i*2,(i+n)*2)
  }
  this._size+=n
 }
 materialFace(){
  const i=this._size,after=i+3;
  if(after>this._capacity)this.reserve(after);
  if(this.material||this._types){
   const t=this._types??=new Uint8Array(this._capacity);
   t[i]=t[i+1]=t[i+2]=this.material
  }
  if(this.bone||this._bones){
   const b=this._bones??=new Uint8Array(this._capacity);
   b[i]=b[i+1]=b[i+2]=this.bone
  }
  if(this.uvFace||this._uvs){
   const j=i*2,f=this.uvFace;
   const u=this._uvs??=new Float32Array(this._capacity*2).fill(-2,0,j);
   if(f){u[j]=f[0];u[j+1]=f[1];u[j+2]=f[2];u[j+3]=f[3];u[j+4]=f[4];u[j+5]=f[5]}
   else{u[j]=u[j+1]=u[j+2]=u[j+3]=u[j+4]=u[j+5]=-2}
  }
  this._size=after;return i*9
 }
 _vertex(i,p,n,v){
  const d=this._data;
  d[i]=p[0];d[i+1]=p[1];d[i+2]=p[2];d[i+3]=n[0];d[i+4]=n[1];d[i+5]=n[2];
  d[i+6]=(v>>16)/255;d[i+7]=(v>>8&255)/255;d[i+8]=(v&255)/255
 }
 shadedTri(a,b,c,ca,cb,cc,na,nb,nc){
  const i=this.materialFace();
  this._vertex(i,a,na,parseInt(ca.slice(1),16));
  this._vertex(i+9,b,nb,parseInt(cb.slice(1),16));
  this._vertex(i+18,c,nc,parseInt(cc.slice(1),16))
 }
 smoothTri(a,b,c,color,na,nb,nc){
  const i=this.materialFace(),v=parseInt(color.slice(1),16);
  this._vertex(i,a,na,v);this._vertex(i+9,b,nb,v);this._vertex(i+18,c,nc,v)
 }
 tri(a,b,c,color){
  const n=unit(cross(vec(b,a),vec(c,a)));
  this.smoothTri(a,b,c,color,n,n,n)
 }
 quad(a,b,c,d,col){this.tri(a,b,c,col);this.tri(a,c,d,col)}
 cube(...args){Geometry.prototype.cube.apply(this,args)}
 box(...args){Geometry.prototype.box.apply(this,args)}
 beam(...args){Geometry.prototype.beam.apply(this,args)}
}
