'use strict';
// Frontispiece painted from layered silhouettes. All drawing units use a 1600 × 900 frame.
function rng(n) { return ()=>((n=Math.imul(1664525,n)+1013904223>>>0)/4294967296) }
function paint(canvas,era){
 const ctx=canvas.getContext('2d'),W=innerWidth,H=innerHeight,dpr=Math.min(devicePixelRatio,1.65);
 canvas.width=W*dpr;canvas.height=H*dpr;
 const ratio=W/H, narrow=ratio<1.15;
 ctx.scale(dpr*W/1600,dpr*H/900);
 const r=rng(12981), tau=Math.PI*2;
 function poly(points,c){ctx.beginPath();points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();ctx.fillStyle=c;ctx.fill()}
 function rect(x,y,w,h,c){ctx.fillStyle=c;ctx.fillRect(x,y,w,h)}
 function ellipse(x,y,w,h,c){ctx.fillStyle=c;ctx.beginPath();ctx.ellipse(x,y,w,h,0,0,tau);ctx.fill()}
 function line(x,y,X,Y,c,w=1){ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(X,Y);ctx.strokeStyle=c;ctx.lineWidth=w;ctx.stroke()}
 function grad(y,y2,colors){let g=ctx.createLinearGradient(0,y,0,y2);colors.forEach((v,i)=>g.addColorStop(i/(colors.length-1),v));return g}
 const night=era==='myth', cold=era==='han'||era==='qin';
 const gold=night?'#ffc779':cold?'#dc8142':'#ce4a25',sky=night?['#726480','#d4b3ad','#f9daba']:cold?['#86a6ac','#e4e0c9','#f4ebd5']:['#90b6b3','#efdcb8','#faebce'];
 rect(0,0,1600,900,grad(0,520,sky));
 ctx.save();
 if(narrow){ctx.translate(1600*.76,108);ctx.scale(1.44/ratio,.88);ctx.translate(-1215,0)}
 const sunX=1070, sunY=247;
 let glow=ctx.createRadialGradient(sunX,sunY,62,sunX,sunY,360);glow.addColorStop(0,'#fff1bdab');glow.addColorStop(1,'#fff0c000');rect(500,0,1100,620,glow);
 ellipse(sunX,sunY,87,87,grad(159,346,[gold,'#ffad61']));
 for(let i=0;i<55;i++){
 let x=350+r()*1400,y=50+r()*340,w=r()*270+10;
 ellipse(x,y,w,1+r()*3,'#fff3d84d');ellipse(x-w*.34,y-4,w*.4,1,'#fff3d855')}
 function ridge(base,amp,col,offset){
 let a=[],v=0;
 for(let x=-15;x<1620;x+=3){v=v*.90+(r()-.5)*amp*.125;
 let y=base-amp*(.44*Math.sin(x/79+offset)+.26*Math.sin(x/33+offset)+.14*Math.cos(x/16+2*offset)+.05*Math.sin(x/5)+.8*Math.max(0,(x-1180)/420))+v;
 a.push([x,y])}
 poly([...a,[1620,700],[-15,700]],col);
 ctx.save();ctx.clip();
 for(let [x,y] of a){let h=r()*amp*1.9;poly([[x,y],[x-3-r()*20,y+h],[x+12,y+3]],r()>.6?'#e5ebd422':'#103b4120')}
 ctx.restore()
 }
 ridge(335,85,'#aab8a7',2.75);ridge(390,103,'#769b95',1.25);ridge(429,83,'#507e7a',-1);
 rect(0,320,1600,190,grad(320,506,['#fce9cb00','#fce9cbce']));
 ridge(506,97,'#416b66',-1.7);
 rect(0,400,1600,170,grad(400,566,['#fce9cb00','#fce9cbb5']));
 rect(0,557,1600,400,grad(557,910,['#ced7bb','#80a9a0','#356e70']));
 for(let i=0;i<1800;i++){let x=r()*1600,y=559+r()*341;rect(x,y,3+r()*65,r()*1.9,Math.abs(x-1040)<r()*140?'#ffe4a79a':r()>.5?'#f3eac73a':'#18484b26')}
 function roof(x,y,w,h,c,edge){
 ctx.beginPath();ctx.moveTo(x-w*.56,y-h);ctx.lineTo(x+w*.56,y-h);
 ctx.quadraticCurveTo(x+w*.82,y+1,x+w,y-h*.45);ctx.lineTo(x+w*.89,y+2);ctx.quadraticCurveTo(x,y+h*.18,x-w*.89,y+2);ctx.lineTo(x-w,y-h*.45);ctx.quadraticCurveTo(x-w*.82,y+1,x-w*.56,y-h);ctx.fillStyle=c;ctx.fill();
 line(x-w*.58,y-h,x+w*.58,y-h,edge,Math.max(.7,h*.04));
 for(let j=-1;j<=1;j+=.08)line(x+w*.54*j,y-h,x+w*.88*j,y,edge,Math.max(.35,h*.015));
 for(let j of [-1,1]){line(x+j*w*.52,y-h,x+j*w*.61,y-h*1.22,c,h*.078);line(x+j*w*.94,y-h*.25,x+j*w*1.03,y-h*.65,c,h*.07)}
 }
 function house(x,y,w,h,c,col){
 rect(x-w*.74,y-h,w*1.48,h,col);
 for(let i=-.64;i<.7;i+=.27){rect(x+w*i,y-h,w*.058,h,c);if(r()>.36)rect(x+w*(i+.065),y-h*.75,w*.15,h*.43,r()>.55?'#ffc173':'#202e2b')}
 roof(x,y-h,w,w*.28,c,'#ffefc52e')}
 function tower(x,y,w,n,c,wood){
 for(let i=0;i<n;i++){
 let a=w*(1-i*.065);house(x,y,a,a*.38,c,wood);
 rect(x-a*.75,y-a*.13,1.5*a,a*.047,c);
 for(let k=-7;k<=7;k++)rect(x+k*a*.10,y-a*.195,a*.018,a*.09,c);
 y-=a*.58;
 if(i===n-1){poly([[x-a*.72,y+.09*a],[x,y-.55*a],[x+a*.72,y+.09*a]],c);line(x,y,x,y-a*1.1,c,.05*a);for(let j=0;j<6;j++)ellipse(x,y-a*(.54+j*.08),a*(.11-j*.011),.024*a,c)}
 }}
 const grove=(x,y,a,c)=>{line(x,y,x+a*.09,y-a*.79,c,a*.04);for(let j=0;j<18;j++)ellipse(x+(r()-.43)*a*.74,y-a*(.56+r()*.44),a*(.09+r()*.19),a*(.06+r()*.11),c)};
 for(let i=0;i<150;i++)grove(300+r()*1300,562,10+r()*55,'#42685e');
 for(let i=0;i<5;i++)for(let x=375;x<1680;x+=13+r()*29)house(x,530+i*10+r()*9,13+r()*36,8+r()*11,'#385855','#b09c79');
 tower(747,521,49,4,'#385753','#966b4e');tower(904,543,68,2,'#314f4f','#754436');
 rect(300,544,1300,28,'#687362');for(let x=315;x<1610;x+=12)rect(x,539,8,7,'#576458');
 rect(280,478,1320,106,grad(478,584,['#f1dfc200','#ffeacb91']));
 poly([[1610,465],[1250,515],[1170,564],[1050,618],[1087,632],[971,651],[1140,662],[1610,714]],'#274b47');
 for(let i=0;i<140;i++){let x=1100+r()*520;grove(x,597+(x-1100)*.13+r()*38,20+r()*77,['#33584b','#214847','#b67138','#426457'][i%4])}
 tower(1255,584,92,era==='shang'?2:era==='qin'||era==='han'?3:6,'#193c3b','#894733');
 for(let j=0;j<3;j++)for(let x=1090+r()*64;x<1610;x+=38+r()*85)house(x,598+16*j+r()*20,42+r()*47,17+r()*27,'#1a3939','#ad7750');
 // West bank, stone embankment and log bridge
 poly([[0,548],[586,560],[855,594],[731,621],[822,673],[696,718],[580,768],[435,934],[0,955]],'#3f5b4f');
 for(let x=360;x<812;x+=26)house(x,577+r()*20,27+r()*44,12+r()*17,'#2d4b46','#9c7552');
 for(let j=0;j<45;j++)grove(320+r()*411,635+r()*90,40+r()*127,['#274846','#426452','#8b6239'][j%3]);
 for(let k=0;k<28;k++){let x=701+k*22,y=603-28*Math.sin(k*Math.PI/28)+k*1.1;rect(x,y-15,2,17,'#233d37');line(x,y-12,x+22,y-11-Math.cos(k*Math.PI/28)*3.14,'#233d37',2);line(x,y,x+23,y+1-Math.cos(k*Math.PI/28)*3.14,'#233d37',6);if(k%3===0){rect(x-2,y,7,636-y,'#344b3e');rect(x-3,636,9,9+r()*22,'#344b3e55')}}
 function junk(x,y,w){
 ellipse(x,y+4,w,.048*w,'#2e505668');poly([[x-w,y-w*.22],[x-w*.71,y],[x+w*.58,y],[x+w,y-w*.20],[x+w*.35,y-w*.12],[x-w*.5,y-w*.12]],'#18383a');
 line(x,y,x,y-w*1.68,'#3e3929',w*.028);
 for(let j=0;j<9;j++){const a=y-w*1.52+j*w*.137,b=w*(.47+.21*Math.sin(j*.5));poly([[x-w*.12,a],[x+b,a-w*.085],[x+b+w*.025,a+w*.04],[x-w*.12,a+w*.127]],j%2?'#bc532b':'#d87037')}
 poly([[x-w*.62,y-w*.26],[x-w*.45,y-w*.42],[x-w*.22,y-w*.42],[x-w*.1,y-w*.26]],'#152f30');
 line(x-w*.65,y-w*.22,x-w*.65,y-w*.62,'#18383a',1.4);ellipse(x-w*.65,y-w*.52,.05*w,.061*w,'#ffb649');
 for(let j=0;j<18;j++)rect(x-w*.6+r()*w,y+j*w*.06,2+r()*w*.32,1.3,'#621e143d')
 }
 junk(848,746,72);junk(1007,659,24);junk(614,812,38);
 for(let i=0;i<16;i++){
 let x=706+r()*275,y=175+r()*88+(x-755)*.13,w=r()*10+4;
 ctx.beginPath();ctx.moveTo(x-w,y-w*.4);ctx.quadraticCurveTo(x-w*.4,y-w*.45,x,y);ctx.quadraticCurveTo(x+w*.38,y-w*.68,x+w,y-w*.73);ctx.strokeStyle='#244341';ctx.lineWidth=w*.12;ctx.stroke()}
 // near pavilion with flying eaves
 house(1565,869,227,150,'#102f30','#5e3929');
 for(let i=0;i<12;i++)grove(1150+r()*600,901,125+r()*126,['#1b403c','#102f30','#395643'][i%3]);
 function pine(x,y,l,a,t){
 let X=x+l*Math.cos(a),Y=y+l*Math.sin(a);
 line(x,y,X,Y,'#112d2c',l*.108);
 if(t>0){pine(X,Y,l*.76,a-.25,t-1);pine(X,Y,l*.66,a+.53,t-1)}
 else for(let j=0;j<70;j++)ellipse(X+(r()-.5)*l*2,Y+(r()-.5)*l*.68,l*r()*.38,l*r()*.16,'#123432')}
 pine(1710,-28,139,2.67,4);pine(1690,125,91,2.81,3);
 ctx.restore();
 let wash=ctx.createLinearGradient(0,0,1600,0);
 [[0,.99],[.18,.96],[.30,.83],[.43,.31],[.62,0]].forEach(([a,b])=>wash.addColorStop(a,'rgba(247,240,218,'+b+')'));
 if(!narrow)rect(0,0,1600,900,wash);
 else rect(0,0,1600,900,grad(0,790,['#f7f0daef','#f7f0daf0','#f7f0dabe','#f7f0da18','#17343542']));
 rect(0,700,1600,200,grad(700,900,['#0e2e2c00','#0e2e2c92']));
 const paper=document.createElement('canvas');paper.width=paper.height=200;let p=paper.getContext('2d'),b=p.createImageData(200,200);for(let i=0;i<b.data.length;i+=4){b.data[i]=b.data[i+1]=b.data[i+2]=r()>.5?24:249;b.data[i+3]=r()*21}p.putImageData(b,0,0);
 ctx.resetTransform();rect(0,0,canvas.width,canvas.height,ctx.createPattern(paper,'repeat'))
}
