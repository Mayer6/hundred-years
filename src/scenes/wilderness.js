'use strict';
// Mesh factories are fetched when the player approaches a clearing.
function wildFactory(era){
  const old=era==='shang'||era==='qin', magical=era==='myth';
  const roof=era==='shang'?'#b38d52':magical?'#2b716e':'#425555',
    post=old?'#72412f':'#94482f', ochre='#d9ad59', red=old?'#a9492c':'#cd4029',
    timber='#70432b', sandstone='#a68968', fern='#617939';
  // Each patch is independent of the order in which the player visits cells.
  function rock(g,x,z,w,d,h,col,f,green=true){
    const n=8;
    let last;
    const dx=(f()-.5)*w*.2,dz=(f()-.5)*d*.19;
    for(const [j,a,b] of [[0,-.06,1],[1,.43,.87],[2,.9,.655],[3,1,.477]]){
      const row=[];
      for(let i=0;i<n;i++){
        const angle=TAU*(i+.5)/n, r=b*(.91+f()*.145);
        row.push([x+w*sin(angle)*r+dx*j*.33,h*(a+(j?(f()-.5)*.106:0)),z+d*cos(angle)*r+dz*j*.33]);
      }
      if(last)for(let i=0;i<n;i++){
        const k=(i+1)%n, c=j===3&&green?'#96a354':j===1?'#877860':col;
        g.tri(last[i],last[k],row[k],c);g.tri(last[i],row[k],row[i],j===3&&green?'#859844':f()<.5?c:col);
      }
      last=row;
    }
    for(let i=0;i<n;i++)g.tri(last[i],last[(i+1)%n],[x+dx,h*1.04,z+dz],green?'#9aac64':col);
  }
  function bluff(g,k){
    const f=rng(2307+k*587), c=['#b9996d','#b39266','#9b9080'][k];
    rock(g,0,0,7.15,6.91,[8.6,13.4,10.7][k],c,f);
    for(let i=0;i<12;i++){
      const a=TAU*i/12, r=4+f()*2.1;
      rock(g,sin(a)*r,cos(a)*r,1.6+f()*2,1.7+f()*2,1.43+f()*3.9,c,f,f()>.36);
    }
    // Sparse dark pines growing from the crown of the loess outcrop.
    for(let i=0;i<3;i++){
      const x=i*1.64-1.7,z=f()*1.6-.85,h=[8.6,13.4,10.7][k]-.93,top=h+2+f()*2.7;
      g.beam([x,h-.67,z],[x+.37,top,z],.14,timber);
      for(let j=0;j<3;j++){
        const y=top-j*.66,w=.85+j*.27;
        for(let b=0;b<7;b++){
          const p=a=>[x+.33+w*sin(a*TAU/7),y-.72+cos(a*TAU/7)*.21,z+w*cos(a*TAU/7)];
          g.tri(p(b),p(b+1),[x+.35,y+.7,z],j===2?'#345e4a':'#49754d');
        }
      }
    }
  }
  function clearing(g,k){
    const f=rng(k*137+16);
    for(let i=0;i<17;i++){
      const p=j=>[sin(j*TAU/17)*(5.6+sin((j%17)*4)*.55),.021,cos(j*TAU/17)*5.46];
      g.tri([0,.021,0],p(i),p(i+1),i%4?'#be9f6b':'#c1a371');
    }
    for(let i=0;i<66;i++){
      const a=f()*TAU,b=4.5+f()*4.6,x=sin(a)*b,z=cos(a)*b;
      if(abs(x)<1.45&&z>0)continue;
      for (let j=0;j<4;j++){
        const d=f()*.32,h=.17+f()*.429;
        g.tri([x+d-.083,.01,z],[x+d+f()*.52-.26,h,z+f()*.27],[x+d+.072,.01,z+.069],j%2?fern:'#a4a84c');
      }
      if(i%3===0)g.box(x,.42,z,.12,.075,.125,magical?'#eb94ad':'#f1be4d',0,a,.31);
    }
    for(let i=0;i<5;i++){
      const x=(f()-.5)*.86,z=i*1.16+4.24;
      g.box(x,.031,z,1.13+f()*.63,.054,.64+f()*.224,'#bca67f',0,(f()-.5)*.45);
    }
    g.box(-3.67,1.08,3.4,.115,2.19,.124,timber);
    g.box(-3.67,1.75,3.4,1.18,.34,.16,'#885533');
    for(const t of [-1,1])g.beam([-3.4,1.75,3.488],[-3.56,1.75+t*.11,3.488],.048,ochre);
    g.box(-3.771,1.75,3.489,.45,.059,.05,ochre);
    g.box(-3.67,2.076,3.4,.167,.118,.16,red);
  }
  function pavilion(g){
    for(const sx of [-1,1])for(const sz of [-1,1]){
      const x=sx*2.07,z=sz*2.07;
      g.box(x,1.7,z,.26,3.4,.26,post);
      g.box(x,.19,z,.45,.38,.45,'#908477');
      for(const u of [-1,1]){
        g.beam([x,2.6,z],[x+.712*u,3.31,z],.107,timber);
        g.beam([x,2.6,z],[x,3.31,z+.71*u],.107,timber);
      }
      g.box(x,3.12,z,.61,.155,.61,ochre);
      g.box(x,3.24,z,.86,.17,.86,post);
      for(const h of [2.41,2.83])g.box(x,h,z,.283,.075,.283,ochre);
      if(sz>0) {
        g.box(x,2.85,z+.39,.043,.715,.048,timber);
        g.box(x,2.4,z+.39,.31,.436,.31,red,0,.28);
        g.box(x,2.123,z+.39,.156,.115,.152,ochre);
      }
    }
    for(const t of [-1,1]){
      g.box(t*2.07,3.29,0,.34,.25,5.25,timber);
      g.box(0,3.29,t*2.07,5.25,.25,.34,timber);
      g.box(t*1.96,.49,0,.47,.12,3.84,'#ab7848');
      for(const z of [-1.37,1.37])g.box(t*1.96,.24,z,.27,.476,.19,timber);
      g.box(t*2.065,.95,0,.125,.129,4.16,timber);
    }
    for(let i=0;i<4;i++){
      const point=(u,v)=>{
        const x=u*3.18*v,z=3.18*v,h=3.45+2.44*(1-v)**1.65+(old?.18:.67)*u**4*v*v;
        return [[x,h,z],[z,h,-x],[-x,h,-z],[-z,h,x]][i];
      };
      for(let j=0;j<10;j++){
        const a=j/5-1,b=(j+1)/5-1;
        for(let k=0;k<4;k++){
          const u=k/4,v=(k+1)/4,c=j%2?roof:era==='shang'?'#b89560':'#4d6364';
          g.tri(point(a,u),point(a,v),point(b,v),c);
          if(k)g.tri(point(a,u),point(b,v),point(b,u),c);
          if(j===0)g.beam(point(a,u),point(a,v),.13,ochre);
        }
        g.beam(point(a,1),point(b,1),.142,post);
      }
    }
    g.box(0,6.03,0,.29,.42,.29,ochre,0,pi4);
    g.box(0,6.414,0,.089,.443,.091,post);
  }
  function ribbons(g) {
    const f=rng(8101);
    for(let i=0;i<15;i++){
      const a=i*TAU/15,u=sin(a),v=cos(a),r=1.32+f()*1.92;
      const x=u*r,z=v*r,y=5.68+f()*.98,dy=1.5+f()*2.32;
      const p=[x,y,z],b=[x+.155,y-dy*.64,z+.093],c=[x*.93,y-dy,z+.184];
      g.beam([0,4.68,0],p,.121,timber);
      g.beam(p,b,.096,i%5?red:ochre);
      g.beam(b,c,.109,i%5?red:ochre);
      g.box(c[0],c[1]-.148,c[2],.164,.318,.048,ochre,0,a);
      g.box(c[0],c[1]-.354,c[2],.035,.135,.035,red);
    }
    for(let i=0;i<9;i++)g.box(0,1.34+i*.066,0,.91,.065,.91,i%3?red:ochre,0,i*.23);
    for(let i=0;i<14;i++){
      const a=i*TAU/14;
      g.box(sin(a)*1.66,.22,cos(a)*1.66,.697,.44,.491,'#988f78',0,a);
    }
  }
  function kiln(g){
    const f=rng(87654);
    rock(g,0,0,3.48,3.12,3.89,'#ae6847',f,false);
    for(const t of [-1,1]){
      g.box(1.52*t,2.69,-.96,.93,5.38,.93,'#945238');
      g.box(1.52*t,5.41,-.96,1.07,.26,1.07,'#753c28');
      g.box(1.52*t,5.547,-.96,.73,.024,.73,'#432c23');
      g.box(1.03*t,.68,2.42,.45,1.36,1.7,'#c08c58');
    }
    g.box(0,.55,2.952,1.66,1.14,.586,'#492c26');
    for(let i=0;i<10;i++){
      const a=i*PI/10,b=a+PI/10;
      g.tri([0,1.1,3.245],[.982*cos(a),1.1+.981*sin(a),3.245],[.982*cos(b),1.1+.981*sin(b),3.245],'#492c26');
      g.box(cos((a+b)/2),1.102+sin((a+b)/2),2.73,.426,.307,1.08,i%2?'#b17750':'#c3966a',0,0,(a+b)/2);
    }
    for(let i=0;i<6;i++)g.box(-.62+i*.25,.09,3.09,.133,.174,.86,i%2?'#cf5125':'#863c24',0,.02*i);
    for(let i=0;i<5;i++){
      const x=(i%2?1:-1)*(1.78+i*.396);
      g.box(x,.156,2.74,.443,.316,.452,'#a25e37',0,pi4);
      g.box(x,.373,2.74,.286,.147,.283,'#994d35',0,pi4);
      g.box(x,.482,2.74,.351,.089,.353,'#c98550',0,pi4);
    }
  }
  function garden(g){
    const f=rng(553);
    for(const a of [-1,1]){
      g.box(2.66*a,.071,0,2.92,.139,6.6,'#9a7441');
      for(const b of [-1,1])g.box(2.66*a+1.49*b,.161,0,.129,.31,6.71,timber);
      for(let i=0;i<6;i++)for(let j=0;j<13;j++){
        const x=2.66*a+i*.45-1.13,z=j*.48-2.863,h=.44+f()*.38;
        for(let n=0;n<3;n++){
          const u=cos(n*2.094),v=sin(n*2.094);
          g.tri([x-.07*v,.146,z+.07*u],[x+.32*u,h,z+.32*v],[x+.07*v,.146,z-.07*u],n===1?'#85933a':'#548446');
        }
        if(f()<.25)g.box(x,h-.14,z,.105,.096,.109,'#f0c35b',0,j);
      }
    }
    for(let i=-4;i<=4;i+=2)g.box(i,1.12,-3.42,.119,2.24,.119,timber);
    for(let i=0;i<4;i++)g.box(0,.74+i*.423,-3.42,8.49,.056,.091,timber);
    for(let i=-8;i<=8;i++){
      const x=i*.413;
      g.beam([x,2.04,-3.41],[x+.31,.836,-3.43],.061,'#6d873f');
      g.box(x+.18,1.362+f()*.37,-3.29,.15,.36,.18,i%4?'#99743a':red,0,.4,-.19);
    }
  }
  function spring(g) {
    const f=rng(837);
    for(let i=0;i<19;i++){
      const a=i*TAU/19,b=(i+1)*TAU/19, r=3.36;
      g.tri([0,.096,0],[sin(a)*r,.096,cos(a)*r],[sin(b)*r,.096,cos(b)*r],i%3?'#479393':'#529d9a');
      rock(g,sin(a)*r,cos(a)*r,.76,.764,.39+f()*.52,sandstone,f,false);
    }
    for(let k=0;k<4;k++)rock(g,-1.81+k*1.18,-2.83,1.38,1.57,k===2?4.91:2.9,sandstone,f);
    g.beam([.45,2.427,-2.1],[0,2.28,-.57],.30,timber);
    g.beam([0,2.28,-.57],[0,.103,-.39],.14,'#add6bd');
    for(let i=0;i<27;i++){
      const a=f()*TAU,b=f()*2.67;
      g.box(sin(a)*b,.112,cos(a)*b,.37,.014,.047,'#a2d7c6',0,a);
    }
  }
  const pi4=PI/4, generators=[pavilion,ribbons,kiln,garden,spring];
  return (g,id,k)=>{
    if(id==='ridge')bluff(g,k);
    else if(id==='earth')clearing(g,k);
    else generators[id](g)
  }
}
