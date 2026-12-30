'use strict';
// One 17 × 11 m field. Shared furrows and stable sowing positions make crop
// stages line up after a season change. The centre footpath is at local x=1.
function buildFarmDetail(g,era,seed,stage,irrigated){
  const {sin,cos,PI,floor,abs}=Math,T=2*PI, myth=era==='myth', dry=!irrigated;
  const f=rng(hash(seed,3182)), sprout=rng(hash(seed,40323)), adorn=rng(hash(seed,90091));
  const pick=(a,r=f)=>a[floor(r()*a.length)];
  const old=['shang','qin','han'].includes(era),wild=stage==='fallow',short=stage==='sown',
    tall=stage==='green',gold=stage==='ripe',harvest=stage==='cut';
  const wood='#895732',post='#603821',bamboo='#bb8140',rope='#edd28b',green='#768e39';
  const wheat=myth?['#e99e7d','#efaf93','#ffcf89','#ffc36d']:['#e3a334','#f6c858','#edb93c','#dea038'];
  const blades=myth?['#477a70','#678d67','#427e68','#609677']:['#739134','#7e963d','#5f842d','#89a13d'];
  const straw=['#a87b30','#c89237','#dfb652','#c79843'];
  const loam=wild?['#a28459','#9d8753','#9e8551','#988152']:dry?['#9f693c','#a66c3d','#b3794a','#906038']:['#7c553a','#88593b','#825236','#77513a'];
  const edge=wild?'#9d925c':dry?'#ac8051':'#8a6b45';
  const tri=(a,b,c,col)=>g.tri(a,b,c,col),q=(a,b,c,d,col)=>g.quad(a,b,c,d,col);
  const box=(...a)=>g.box(...a),beam=(...a)=>g.beam(...a);
  const at=(x,y,z,a,r)=>[x+r*cos(a),y,z+r*sin(a)];
  function panel(x1,z1,x2,z2,h,c){q([x1,h,z1],[x1,h,z2],[x2,h,z2],[x2,h,z1],c)}
  function shoot(x,y,z,a,w,length,h,c){
    const left=at(x,y,z,a+PI/2,w),right=at(x,y,z,a-PI/2,w);
    const tip=at(x,y+h,z,a,length);
    tri(left,tip,right,c);
  }
  function blade(x,y,z,a,w,length,h,c){
    const m=at(x,y+h*.826,z,a,length*.438);
    const left=at(...m,a+PI/2,w),right=at(...m,a-PI/2,w);
    const tip=at(x,y+h,z,a,length);
    tri([x,y,z],left,right,c);tri(left,tip,right,c);
  }
  // Tilted seed heads follow each stem. A lighter awn catches the sun above.
  function plume(x,y,z,a,h,c){
    const b=at(x,y+h*.53,z,a,h*.428),e=at(x,y+h*.76,z,a,h*.962);
    const m=at(...b,a+PI/2,.036),n=at(...b,a-PI/2,.036);
    const l=[b[0],b[1]-.041,b[2]],u=[b[0],b[1]+.04,b[2]];
    tri([x,y,z],l,u,c);tri(l,e,u,c);
    tri([x,y,z],m,n,c);tri(m,e,n,c);
    tri([x,y,z],m,u,rope);tri(u,m,e,rope);
    tri(e,u,at(...e,a-.16,.074),'#efc975');
  }
  // A narrow clay verge hides the ground seam, including along the northern tree row.
  const rim=[[-8.5,-5.5],[-8.5,5.5],[8.5,5.5],[8.5,-5.5]];
  panel(-8.49,-5.49,8.49,5.49,.052,edge);
  for(let j=0;j<4;j++){
    const a=rim[j],b=rim[(j+1)%4],p=(v,h,k)=>[v[0]*k,h,v[1]*k];
    q(p(a,-.023,1),p(a,.053,.993),p(b,.053,.993),p(b,-.023,1),edge);
  }
  const z0=-4.17,z1=3.915,width=.846;
  const n=17; // ten rows west and seven east.
  const pathColor=dry?'#c99b62':'#bc8f59';
  for(let j=0;j<12;j++){
    const v=j*.82-4.531;
    panel(.454,v,1.556,v+.82,.063,pathColor);
  }
  for(let i=0;i<14;i++){
    const u=i*1.134-8.212;
    panel(u,z1+.061,u+1.134,5.23,.061,pathColor);
  }
  // Sinuous, slightly raised seed beds. Channel at +X supplies small side furrows.
  for(let i=0;i<n;i++){
    const x=i<10?.434-(9.5-i)*width:1.582+(.5+i-10)*width;
    const columns=[-.5,-.312,0,.312,.5],m=13;
    const rows=[];
    for(let j=0;j<=m;j++){
      const z=z0+(z1-z0)*j/m, taper=j===0||j===m?.28:1;
      const y=wild?.026:.082, off=.016*sin(j*.87+i*1.431);
      const line=columns.map((v,k)=>[x+v*width+off,.059+(y*(1.02-1.87*abs(v))+.016*f())*taper,z]);
      rows.push(line);
      if(j===0)continue;
      for(let k=0;k<4;k++){
        const a=rows[j-1][k],b=line[k],c=line[k+1],d=rows[j-1][k+1];
        const col=k===1||k===2?pick(loam):dry?'#865b38':'#6a4936';
        tri(a,b,c,col);tri(a,c,d, f()<.81?col:pick(loam));
      }
    }
    if(!dry&&!wild){
      const x1=x-width*.5;
      panel(x1+.012,z0-.204,x1+.061,z1-.171,.083,myth?'#669d9c':'#577b73');
    }
    // Independent placement and details preserve each plant's location as it grows.
    for(let k=0;k<22;k++)for(const lane of [-1,1]){
      const a=sprout()*T,b=sprout(),u=sprout(),e=sprout();
      const xx=x+lane*(.102+b*.097)+(i===9?-.118:i===10?.108:0),zz=z0+.153+(k+.279+u*.568)*.351;
      const y=wild?.063:.091;
      if(wild){
        if(e<.29)for(let j=0;j<6;j++){
          const h=.106+f()*.298;
          shoot(xx,y,zz,a+j*2.394,.028,.047+f()*.16,h,pick([green,'#a89c56','#85904b','#b69f5a']));
        }
        if(e>.966){
          const yy=.327+e*.18;
          shoot(xx,.061,zz,a,.017,.008,yy,green);
          for(let j=0;j<5;j++)shoot(xx,yy+.054,zz,a+j*T/5,.023,.048,.026,j%2?rope:'#f3bf43');
        }
        continue;
      }
      if(e<.036)continue;
      if(short){
        for(let j=0;j<4;j++)blade(xx,y,zz,a+j*1.787,.024,.089+.059*f(),.119+.098*f(),pick(blades));
      }else if(tall||gold){
        const h=(gold?.676:.474)+.117*e+.099*sin(xx*1.711+zz*.979)*b+(dry?0:.068);
        const t=a*.412+.407, stalk=at(xx,y+h,zz,t,.058+.049*b);
        const c=gold?pick(straw):pick(blades);
        const base=[xx,y,zz], side=at(xx,y,zz,t+PI/2,.028);
        q(base,side,at(...stalk,t+PI/2,.016),stalk,c);
        tri(at(xx,y,zz,t,.029),stalk,at(xx,y,zz,t,-.012),c);
        for(let j=0;j<(gold?3:5);j++){
          const len=.143+.171*f();
          blade(xx+.026*cos(t),y+h*(.184+.132*j),zz+.026*sin(t),a+j*2.4,.039+.025*f(),len,h*(.24+.15*f()),gold?pick(straw):pick(blades));
        }
        if(gold)plume(...stalk,t,.186+.065*f(),pick(wheat));
        else for(let j=0;j<3;j++)shoot(stalk[0],stalk[1]-.117,stalk[2],t+j*2.17,.028,.128+.087*f(),.198+.078*e,pick(blades));
      }else if(harvest){
        for(let j=0;j<3;j++)shoot(xx+.026*j,y,zz,a+j*2.39,.014,.069*f(),.092+f()*.139,pick(straw));
        if(e>.657){
          const b=at(xx,.172,zz,a,.337);
          tri([xx,.147,zz],b,[xx+.037,.154,zz+.03],pick(straw));
        }
      }
    }
  }
  // Pebbles, animal tracks and stalks on the compacted earth at the field's edge.
  for(let i=0;i<131;i++){
    const path=i%2===0;
    const x=path?.565+adorn()*.867:adorn()*15.48-7.957;
    const z=path?adorn()*8.64-4.39:4.119+adorn()*.91;
    const r=.029+adorn()*.084,y=.065;
    tri([x-r,y,z],[x+.021,y+adorn()*.044,z+r*.63],[x+r,y,z-.018],i%3?'#ac8053':'#977449');
  }
  for(let i=0;i<103;i++){
    const x=-8.186+adorn()*15.771,z=-4.637-adorn()*.469;
    if(i%4===0)continue;
    for(let j=0;j<5;j++)shoot(x,.051,z,j*2.399+i,.027,.047+adorn()*.185,.132+adorn()*.228,pick(blades,adorn));
  }
  if(irrigated){
    // The feed stays entirely inside the plot. Outside canals are a separate mesh.
    for(let k=0;k<21;k++){
      const u=k*.441-4.61,v=u+.441;
      q([7.51,.051,u],[7.51,.051,v],[7.684,.138,v],[7.684,.138,u],'#987048');
      q([8.167,.138,u],[8.167,.138,v],[8.404,.051,v],[8.404,.051,u],'#ae8457');
      panel(7.684,u,8.167,v,.129,k%2?'#588d84':'#5a9086');
      const w=7.746+adorn()*.137;
      tri([w,.134,u+.053],[w+.179,.134,u+.112],[w+.227,.134,u+.074],'#a5c7a6');
    }
    panel(-8.121,-4.51,7.71,-4.179,.093,'#538273');
    for(let i=0;i<3;i++)box(7.937,.157,3.683+i*.204,.879,.083,.19,i===1?wood:bamboo);
  }else{
    for(let j=0;j<53;j++){
      const z=-4.347+adorn()*8.385,x=7.78+.283*adorn();
      for(let i=0;i<3;i++)shoot(x,.05,z,i*2.4+j,.031,.139,.08+adorn()*.189,pick([green,'#cab263','#b79649'],adorn));
    }
  }
  // A first-person reference mark visible at the southern approach.
  const x=2.56,z=4.61,board=old?'#895633':'#935734';
  box(x,.668,z,.097,1.219,.099,post);
  box(x,.977,z,.741,.431,.09,board);
  for(const a of [-1,1]){
    box(x+a*.297,.976,z+.052,.033,.429,.018,rope);
    box(x,.972,z+a*.061,.285,.029,.014,rope);
    box(x,.972,z+a*.06,.023,.276,.014,rope);
    for(const j of [-1,1]){
      box(x+.138*j,.972,z+a*.059,.026,.293,.023,rope);
      box(x,.972+j*.138,z+a*.059,.286,.026,.023,rope);
    }
  }
  box(x,1.232,z,.121,.046,.122,'#d5a264');
  // Plaited back basket and a hoe leaning over the rim.
  const bx=3.43,bz=4.6;
  const ring=(j,v,extra=0)=>at(bx,.066+.592*v,bz,j*T/14,.207+.102*v+extra);
  for(let i=0;i<14;i++){
    for(let j=0;j<5;j++){
      const u=j/5,v=(j+1)/5;
      q(ring(i,u),ring(i+1,u),ring(i+1,v),ring(i,v),(i+j)%2?bamboo:'#c69755');
      q(ring(i,u+.116,.006),ring(i+1,u+.116,.006),ring(i+1,u+.157,.006),ring(i,u+.157,.006),j===4?post:'#956332');
    }
    q(ring(i,.95,.009),ring(i+1,.95,.009),ring(i+1,1,.009),ring(i,1,.009),wood);
    tri(ring(i,.649),ring(i+1,.649),[bx,.443,bz],post);
  }
  for(const a of [-1,1]){
    const p=v=>[bx+a*.124,.162+.439*v,bz+.202+.083*v+.098*sin(v*PI)];
    for(let i=0;i<5;i++)beam(p(i/5),p((i+1)/5),.025,wood);
  }
  beam([bx-.08,.414,bz],[bx+.167,1.287,bz-.19],.053,wood);
  box(bx+.193,1.232,bz-.222,.234,.061,.179,old?'#685749':'#51544c',.4,.096,.118);
  if(gold||harvest){
    for(let i=0;i<14;i++){
      const a=T*i/14,t=at(bx,.48,bz,a,.088);
      shoot(...t,a,.014,.182,.318+adorn()*.19,'#dab458');
    }
  }
  if(harvest){
    // Upright tied sheaves form an uneven group, leaving the path entirely clear.
    for(const [x,z,h] of [[-6.88,3.14,.85],[-6.18,3.26,.93],[-6.51,2.62,1.062],[6.41,-3.16,.972],[5.76,-3.19,.865]]){
      for(let j=0;j<20;j++){
        const a=j*T/20;
        const bottom=at(x,.069,z,a,.298),tie=at(x,h*.56,z,a,.147),top=at(x,h*(.86+f()*.202),z,a,.252);
        const p=at(x,h*.56,z,a+.327,.147);
        q(bottom,at(x,.069,z,a+.327,.298),p,tie,pick(straw));
        q(tie,p,at(x,top[1],z,a+.327,.26),top,pick(wheat));
        q(at(x,h*.51,z,a,.167),at(x,h*.51,z,a+.327,.167),at(x,h*.619,z,a+.327,.167),at(x,h*.619,z,a,.167),wood);
        tri(top,at(x,top[1],z,a+.327,.26),[x,h*.791,z],bamboo);
      }
    }
  }
}
