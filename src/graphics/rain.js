'use strict';
// Camera-near rain is calculated from world positions and drawn with depth
// testing. A roof mask comes from the active scene, so rain stays outdoors.
function makeRain(gl,program){
 const p=program(`layout(location=0) in vec4 droplet;
 uniform vec3 eye,front,rightV,upV;
 uniform float aspect,focal,clock,light;
 out float coverage;
 void main(){
  float speed=5.1+droplet.w*4.8;
  vec3 q=droplet.xyz;
  float h=mod(q.y-clock*speed,10.);
  q.x+=.135*(10.-h);
  q.z+=.043*(10.-h);
  q.xz=mod(q.xz-eye.xz+10.,20.)-10.;
  float t=float(gl_VertexID%2);
  q.y=h+t*(.125+droplet.w*.083)-eye.y;
  q.x-=t*.031;q.z-=t*.008;
  float z=dot(q,front);
  float width=float(gl_VertexID<2?-1:1);
  q+=rightV*width*max(.0012,z*.00065);
  gl_Position=vec4(dot(q,rightV)*focal/aspect,dot(q,upV)*focal,z*1.00026-.083,z);
  coverage=(.052+.13*droplet.w)*(.58+.42*light)*smoothstep(.6,2.15,z)*(1.-smoothstep(8.,11.,z));
 }`,`
 in float coverage;
 uniform float light;
 out vec4 frag;
 void main(){frag=vec4(mix(vec3(.52,.679,.87),vec3(.825,.916,.996),light),coverage);}
 `);
 const vao=gl.createVertexArray(),buffer=gl.createBuffer();
 gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
 const density=3000,random=rng(713729),records=new Float32Array(density*4);
 for(let i=0;i<density;i++){
  records[i*4]=random()*20;records[i*4+1]=random()*10;
  records[i*4+2]=random()*20;records[i*4+3]=random()
 }
 gl.bufferData(gl.ARRAY_BUFFER,records,gl.STATIC_DRAW);
 gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,4,gl.FLOAT,false,16,0);gl.vertexAttribDivisor(0,1);
 gl.bindVertexArray(null);
 return {
  draw(camera,right,front,up,aspect,focal,time,daylight,intensity){
   gl.useProgram(p.p);gl.uniform3f(p.eye,camera.x,camera.y,camera.z);
   gl.uniform3fv(p.rightV,right);gl.uniform3fv(p.front,front);gl.uniform3fv(p.upV,up);
   gl.uniform1f(p.clock,time);gl.uniform1f(p.aspect,aspect);gl.uniform1f(p.focal,focal);gl.uniform1f(p.light,daylight);
   gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);gl.depthMask(false);
   gl.bindVertexArray(vao);gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,floor(density*intensity));
   gl.bindVertexArray(null);gl.depthMask(true);gl.disable(gl.BLEND)
  },
  release(){gl.deleteBuffer(buffer);gl.deleteVertexArray(vao);gl.deleteProgram(p.p)}
 }
}
