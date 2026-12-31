'use strict';
// Constant-time identity lookup for any day in the same cohort. This is
// intentionally identity/tenure only; historical health and assets still
// require full simulation replay. Used by the server for delayed exposures.
function populationIdentityAt(seed,slot,day){
 if(!Number.isSafeInteger(seed)||seed<0||seed>0xffffffff||!Number.isInteger(slot)||slot<0||slot>=1000000||!Number.isInteger(day)||day<0||day>36000)return null;
 const mix=x=>{x=Math.imul(x^(x>>>16),0x7feb352d);x=Math.imul(x^(x>>>15),0x846ca68b);return (x^(x>>>16))>>>0};
 const a=mix(seed+slot),b=mix(a^0xa2e76b51),age0=b%24000;
 const start=Math.max(1080+(a>>>6)%1440,(65+(a>>>15)%18)*360-age0);
 const span=(a%4===0?61+(a>>>8)%9:46+(a>>>8)%9)*360;
 const generation=day<start?0:1+Math.floor((day-start)/span),joinedDay=generation?start+(generation-1)*span:0,exitDay=generation?start+generation*span:start;
 return {slot,personId:'n'+slot+'g'+generation,region:Math.floor(slot/1000),generation,joinedDay,exitDay};
}
// One million addressable places in a fictional population, not a census.
// 0..locals-1 belong to the live cast and optional historical profiles.
// The world controller supplies dated observations, never a per-person tick.
function makePopulation({seed=1,era='tang',locals=89,day=0}={}){
 const TOTAL=1e6,REGIONS=1000,SIZE=1000,END=36000,MAX_EVENTS=65535;
 const {min,max,floor,round,imul}=Math;
 const integer=(x,a,b)=>Number.isSafeInteger(x)&&x>=a&&x<=b;
 const clamp=(x,l=0,h=100)=>x<l?l:x>h?h:x;
 if(!integer(seed,0,0xffffffff)||!integer(locals,0,SIZE)||!integer(day,0,END)||
    typeof era!=='string'||era.length>40)throw RangeError('Invalid population scenario');
 // Integer permutation keeps all million founder seeds distinct.
 function mix(x){
  x=imul(x^(x>>>16),0x7feb352d);
  x=imul(x^(x>>>15),0x846ca68b);
  return (x^(x>>>16))>>>0
 }
 const kinds=['harvest','flood','drought','war','school','trade','relief','irrigation',
              'cold','quake','epidemic','tax','migration'];
 // Per-event response, in index points at full strength. The final three
 // columns control household assets, personal study and personal health.
 const impact=[
 // food wealth health education security water trade   property study health
  [ 22, 10,  4, 0,  2,  0,  4,  31, 0,  2],
  [-23,-16, -9,-1, -8, -7,-10, -33, 0, -9],
  [-25,-13, -8, 0, -5,-27, -4, -28, 0, -7],
  [-18,-21,-12,-5,-33, -6,-19, -46,-2,-16],
  [  0,  1,  1,21,  2,  0,  3,   3,14,  0],
  [  2, 15,  0, 2,  2,  0, 22,  38, 1,  0],
  [ 13,  6, 10, 0,  6,  1,  2,  16, 0, 11],
  [  9,  4,  3, 1,  0, 24,  2,  13, 1,  2],
  [-13, -5, -9, 0, -1, -1, -5, -12, 0,-10],
  [-15,-18,-13,-3,-14,-13,-13, -45, 0,-16],
  [ -8,-10,-25,-1, -7,  0,-11, -19, 0,-23],
  [ -4,-12, -1, 0, -4,  1, -4, -32, 0, -1],
  [ -6,  3, -2, 2, -4, -1,  7,   6, 2, -2]
 ];
 const jobs=['农人','织工','商贩','陶工','木匠','医者','先生','船家','卫士','牧人','铁匠','书吏','孩童'];
 const occupations=['照看田垄','赶织布匹','往集市送货','收拾陶坯','修整门窗','出门问诊','讲授蒙学','搬运货物','巡查街巷','照看牲畜','修理农具','核对簿册','跟人识字'];
 const reactions=['入仓晾谷','清淤晒物','挑水护苗','照看家人','学习新字','赶集换货','领粮分粥','清理水渠',
                  '添衣生火','修缮住处','休养避疾','核算赋钱','安顿新邻'];
 const youthReactions=['跟着家人晾谷','随家人收拾住处','帮家人送水','随大人避乱','学习新字','跟家人赶集',
   '随家人领粮','在田边看人修渠','在家烤火','和家人一起避险','留在家中休养','听家里商量收支','结识新邻'];
 // Keep every event's meaning in the memory, even when it uses the
 // same economic response curve as another kind of emergency.
 const additional=[
  ['security',11,'配合盘查'],['repression',11,'收存家中书卷'],['military',11,'绕开戒严地带'],
  ['requisition',11,'备办军需'],['coup',11,'等候坊门通报'],['famine',2,'寻找余粮'],
  ['displacement',12,'收拾行装'],['pests',8,'察看虫害'],['hail',8,'清点雹损'],
  ['compound',10,'照应缺粮病户'],['wind',8,'扶正被风吹倒的树'],['fire',9,'提水防火'],
  ['collapse',9,'绕开危房'],['rain',1,'晾晒受潮的物件'],['storm',1,'加固屋瓦'],['works',5,'运送工料']
 ];
 for(const [key,curve,text] of additional){
  kinds.push(key);impact.push(impact[curve].slice());
  reactions.push(text);youthReactions.push('和家人留在安全处')
 }
 const surnames='王李张刘陈杨赵黄周吴徐孙胡朱马郭何高林罗郑梁谢宋唐许韩冯邓曹彭曾萧田董袁潘于蒋蔡余杜叶程苏魏吕丁任沈姚卢姜崔钟谭陆汪范金石廖贾夏韦付方白邹孟熊秦邱江尹薛段雷侯龙史陶贺顾毛郝龚邵万钱严赖武戴莫孔向汤温裴阎';
 const leads=['安长怀仲承敬元松明尚子景云怀修伯季青文守少玄成彦兴弘道茂知永良仲天德正之至允廷嘉远世闻君昭清思',
              '安明兰月青婉玉如秋文元芳长知碧令怀春清锦云素若惠晓宁乐琼嘉宜昭思映静敬希和雪依含巧采瑶幽雨灵佩'];
 const tails=['和生石常光远川朴信平安宁义清山文德松成仁之翰荣礼仪新庭言温初言章修正举华达敬俭知宏行舟明林全',
              '华月香宁娥儿玉兰娘禾云春君绣梅简书秀黛雪心和柳瑛清霜婉容芷琴柔秋莲雨云珠香青悦琼芝采如英姝'];
 const first='青渭槐上新南西东长北松白春云凤安江宁永丰';
 const last='河山溪桥坡柳关井梁渡台陌石原营泉平谷陵泽塬城亭岗沙岭湖林陂湾渠口堤潭门田岑巷涧峪川沟港坂圩池园洲崖岸';
 const areaName=i=>i===0?'本坊':first[(i/50)|0]+last[i%50]+'乡';
 const streets=['桥东','坡下','中街','河西','南巷','上里','下里','北街','井旁','东门'];
 const eraShift=({shang:-9,qin:-6,han:-3,tang:0,song:5,ming:3,myth:7})[era];
 const literacy=typeof eraShift==='number'?eraShift:0;
 const n=TOTAL-locals;
 let bytes=0;
 const arr=(type,count=n)=>{const a=new type(count);bytes+=a.byteLength;return a};
 // Stored founder identity, age offset in days, and initial economic state.
 // Mutable fields are held by a household or by its current occupant.
 const origin=arr(Uint32Array),age0=arr(Uint16Array),job0=arr(Uint8Array);
 const purse=arr(Uint16Array),study=arr(Uint8Array),vital=arr(Int8Array);
 const generation=arr(Uint8Array),experience=arr(Uint16Array),lastDay=arr(Uint16Array),lastKind=arr(Uint8Array);
 // Region values are fixed-point hundredths. Their seasonal transitions
 // and occupation-specific effects also affect residents not directly hit.
 const field=()=>arr(Int16Array,REGIONS);
 const food=field(),wealth=field(),health=field(),education=field(),security=field(),water=field(),trade=field();
 const regionSeed=arr(Uint32Array,REGIONS),eventDay=arr(Uint16Array,REGIONS),eventKind=arr(Uint8Array,REGIONS);
 const counts=arr(Uint16Array,REGIONS),witness=arr(Int32Array,REGIONS);
 const season=[-55,-49,-21,12,47,22,-16,-12,75,128,23,-30];
 const log=[],sent=new Set();
 let today=0,month=0,updates=0,lastBatch=-1,applied=0;
 function reset(){
  today=month=updates=applied=0;lastBatch=-1;log.length=0;sent.clear();
  for(let r=0;r<REGIONS;r++){
   const a=regionSeed[r]=mix(seed+r+0x72c75f35);
   food[r]=5200+a%1901;wealth[r]=3700+(a>>>7)%3001;health[r]=5900+(a>>>12)%1801;
   education[r]=2000+(a>>>3)%2601+100*literacy;security[r]=4900+(a>>>11)%2801;
   water[r]=4100+(a>>>13)%3301;trade[r]=3100+(a>>>5)%3801;
   eventDay[r]=eventKind[r]=counts[r]=0;witness[r]=-1
  }
  // This is the sole O(population) pass. It is not run on time jumps.
  for(let i=0;i<n;i++){
   const a=origin[i]=mix(seed+i+locals),b=mix(a^0xa2e76b51);
   age0[i]=(b%24000); // days lived by the founding occupant
   const k=(a>>>5)%100;
   job0[i]=k<45?0:k<56?1:k<64?2:3+(b>>>12)%9;
   purse[i]=20+(a>>>13)%480;
   study[i]=(b>>>5)%18+((a>>>2)%13===0?16:0)
  }
  vital.fill(0);generation.fill(0);experience.fill(0);lastDay.fill(0);lastKind.fill(0)
 }
 // Age and succession are computed directly from an absolute day. A
 // successor inherits household assets but never a predecessor's wounds,
 // education bonuses or memories. There is no hundred-year annual scan.
 function firstHandover(i,a){
  return max(1080+(a>>>6)%1440,(65+(a>>>15)%18)*360-age0[i])
 }
 // A proportion of households is succeeded by young dependants. The
 // others appoint adults. Keep children's tenure longer so passing a
 // century never turns all settlements into exclusively adult casts.
 function tenure(a){
  return (a%4===0?61+(a>>>8)%9:46+(a>>>8)%9)*360
 }
 function life(i,a,d){
  const start=firstHandover(i,a);
  return d<start?0:1+floor((d-start)/tenure(a))
 }
 const lifeSeed=(a,g)=>g?mix(a^imul(g,0x9e3779b1)):a;
 const successorAge=(a,b)=>a%4===0?(b>>>10)%3240:17*360+(b>>>10)%3060;
 const career=(i,g,b)=>g&&b%5<2?(mix(b^0xa2e76b51)>>>9)%12:job0[i];
 // Probe only occupations that can receive a farm-specific response.
 // A successor can change profession, and a child is not yet an artisan.
 function farmBias(i,k,d){
  const a=origin[i],bias=72+((a>>>7)%57);
  if(k>2&&k!==7)return bias;
  const start=firstHandover(i,a);
  if(d<start)return bias+(job0[i]===0&&d+age0[i]>=5760?24:0);
  const span=tenure(a),g=1+floor((d-start)/span),b=lifeSeed(a,g);
  const ageDays=d-start-(g-1)*span+successorAge(a,b);
  return bias+(ageDays>=5760&&career(i,g,b)===0?24:0)
 }
 function touch(i,d,k,asset,school,hp){
  const a=origin[i],g=life(i,a,d);
  if(g!==generation[i]){
   generation[i]=g;experience[i]=0;lastKind[i]=0;lastDay[i]=0;
   vital[i]=study[i]=0
  }
  purse[i]=clamp(purse[i]+asset,0,65535);
  if(hp)vital[i]=clamp(vital[i]+hp,-68,22);
  if(school)study[i]=clamp(study[i]+school,0,90);
  if(k>=0){lastDay[i]=d;lastKind[i]=k+1}
  if(experience[i]<65535)experience[i]++;
  updates++
 }
 function advanceMonth(m){
  const seasonal=season[(m-1)%12],d=m*30;
  for(let r=0;r<REGIONS;r++){
   const a=regionSeed[r],u=mix(a+imul(m,0x9e3779b1));
   const rain=(u%145)-72,noise=((u>>>16)%105)-52;
   const f=food[r],h=health[r],w=water[r],c=wealth[r],e=education[r],s=security[r],v=trade[r];
   water[r]=clamp(w+((5520+(a>>>8)%760-w)>>4)+rain,0,10000);
   food[r]=clamp(f+((5430+a%1060-f)>>4)+((w-5050)>>6)+seasonal+noise,0,10000);
   security[r]=clamp(s+((6020+(a>>>13)%830-s)>>5)+((f-5550)>>7)+(noise>>2),0,10000);
   health[r]=clamp(h+((6360+(a>>>10)%851-h)>>4)+((f+w-11200)>>7)+(noise>>2),0,10000);
   education[r]=clamp(e+((3250+literacy*100+(a>>>6)%961-e)>>7)+((c-4510)>>8)+(rain>>4),0,10000);
   wealth[r]=clamp(c+((4670+a%865-c)>>5)+((f+v-10400)>>7)+(noise>>1),0,10000);
   trade[r]=clamp(v+((4310+(a>>>12)%1460-v)>>5)+((c+s-11000)>>7)+(rain>>1),0,10000);
   // A rotating staggered roster touches two residents per region per
   // month. Even a quiet century reaches every generated slot at least twice.
   const start=max(r*SIZE,locals),size=(r+1)*SIZE-start;
   if(!size)continue;
   const p=(a+2*m)%size;
   touch(start-locals+p,d,-1,(u>>>15)%17-6,(u&31)===0?2:0,h<4400?-3:1);
   if(size>1)touch(start-locals+(p+1)%size,d,-1,(u>>>8)%15-5,(u&15)===0?1:0,f<4200?-2:1)
  }
 }
 function until(d){
  const end=floor(d/30);
  while(month<end)advanceMonth(++month);
  today=d
 }
 function apply(row){
  const d=row[0],r=row[1],k=row[2],strength=row[3],v=impact[k];
  if(row.length===6){
   // Directed assistance is personal. It must never become a change to
   // the whole region or overwrite a different resident's experience.
   const i=row[5]-locals;
   const bias=farmBias(i,k,d);
   const q=strength*bias*.0001;
   touch(i,d,k,round(v[7]*q)||Math.sign(v[7]),round(v[8]*q)||Math.sign(v[8]),
              round(v[9]*q)||Math.sign(v[9]));
   applied++;return
  }
  const start=r<0?r===-1?0:(-r-2)*100:r,end=r<0?r===-1?REGIONS:start+100:r+1;
  const token=mix(d+imul(k+1,59359)+imul(strength,7907)+seed);
  for(let j=start;j<end;j++){
   const z=mix(regionSeed[j]^token^imul(counts[j]+1,0x9e3779b1));
   const amt=max(1,((84+(z%33))*strength+50)/100|0);
   food[j]=clamp(food[j]+v[0]*amt,0,10000);
   wealth[j]=clamp(wealth[j]+v[1]*amt,0,10000);
   health[j]=clamp(health[j]+v[2]*amt,0,10000);
   education[j]=clamp(education[j]+v[3]*amt,0,10000);
   security[j]=clamp(security[j]+v[4]*amt,0,10000);
   water[j]=clamp(water[j]+v[5]*amt,0,10000);
   trade[j]=clamp(trade[j]+v[6]*amt,0,10000);
   counts[j]++;eventDay[j]=d;eventKind[j]=k+1;
   const base=max(j*SIZE,locals),size=(j+1)*SIZE-base;
   if(!size)continue;
   const p=z%size;
   witness[j]=base+p;
   // The wider effect lives in the seven regional fields. These people
   // also carry a direct memory. A global event never scans a million rows.
   const take=min(size,r>=0?10+(strength>>2):r===-1?2:4),stride=size%37?37:1;
   for(let q=0;q<take;q++){
    const i=base-locals+(p+q*stride)%size;
    const bias=farmBias(i,k,d);
    const weight=amt*bias*.0001;
    const asset=v[7]?round(v[7]*weight)||Math.sign(v[7]):0;
    const school=v[8]?round(v[8]*weight)||Math.sign(v[8]):0;
    const hp=v[9]?round(v[9]*weight)||Math.sign(v[9]):0;
    touch(i,d,k,asset,school,hp)
   }
   applied+=take
  }
 }
 function parse(e,from,to){
  if(!e||typeof e!=='object'||Array.isArray(e)||!integer(e.day,from,to)||
      !integer(e.region,-11,999)||!integer(e.strength,1,100))return null;
  const k=kinds.indexOf(e.kind);
  if(k<0)return null;
  const z=[e.day,e.region,k,e.strength];
  if(e.id!==undefined){
   if(!integer(e.id,0,Number.MAX_SAFE_INTEGER)&&!(typeof e.id==='string'&&e.id.length>0&&e.id.length<=48))return null;
   z.push(e.id)
  }
  if(e.target!==undefined){
   if(!integer(e.target,locals,TOTAL-1)||floor(e.target/SIZE)!==e.region)return null;
   if(z.length===4)z.push(null);
   z.push(e.target)
  }
  return z
 }
 const signature=row=>row[4]!=null?typeof row[4]+':'+row[4]:row[1]+':'+row[2]+':'+row[3]+':'+(row[5]??'');
 function commit(rows,d){
  for(const row of rows){
   if(lastBatch!==row[0]){lastBatch=row[0];sent.clear()}
   const sig=signature(row);
   if(sent.has(sig))continue;
   sent.add(sig);until(row[0]);apply(row);log.push(row)
  }
  until(d)
 }
 function advanceTo(d,events=[]){
  if(!integer(d,today,END)||!Array.isArray(events)||events.length>MAX_EVENTS)return false;
  if(!events.length){until(d);return stats()}
  const rows=[];
  for(const e of events){
   const q=parse(e,today,d);if(!q)return false;rows.push(q)
  }
  rows.sort((a,b)=>a[0]-b[0]);
  if(log.length+rows.length>MAX_EVENTS){
   const extra=new Set();
   for(const row of rows){
    const key=signature(row);
    if(row[0]!==lastBatch||!sent.has(key))extra.add(row[0]+'-'+key)
   }
   if(log.length+extra.size>MAX_EVENTS)return false
  }
  commit(rows,d);return stats()
 }
 function person(id){
  if(!integer(id,0,TOTAL-1))return null;
  if(id<locals)return {id,region:0,local:true,localIndex:id};
  const i=id-locals,r=floor(id/SIZE),a=origin[i],g=life(i,a,today);
  const joinedDay=g?firstHandover(i,a)+(g-1)*tenure(a):0;
  const b=lifeSeed(a,g),t=mix(b^0xa2e76b51);
  const bornDay=g?joinedDay-successorAge(a,b):-age0[i];
  const age=floor((today-bornDay)/360),self=g===generation[i],female=!!(t&1);
  const family=floor((id%SIZE)/4),household=r*250+family;
  const familyKey=mix(seed+imul(household,0x1d872b41));
  const gender=+female,left=leads[gender],right=tails[gender];
  const name=surnames[familyKey%surnames.length]+left[(b>>>5)%left.length]+right[(b>>>16)%right.length];
  const baseJob=career(i,g,b),jobId=age<16?12:baseJob;
  const learned=self?study[i]:0,trained=jobId===6||jobId===11||jobId===5;
  const edu=clamp(round((education[r]*(30+(t>>>8)%61))*.0001)+learned+(trained?24:0)-max(0,16-age)*3);
  const money=max(0,purse[i]+round(((wealth[r]-4500)*(56+(t>>>13)%93)+
    (food[r]-5500)*(baseJob===0?116:35)+(trade[r]-4500)*(baseJob===2?104:21))*.00032));
  const hp=clamp(round(health[r]*.005+(food[r]+water[r])*.0011)+(self?vital[i]:0)+
    22+(t>>>10)%24-max(0,age-47)-(age<5?5:0),1,100);
  const last=self&&lastKind[i]?lastKind[i]-1:-1,recent=last>=0?lastDay[i]:-1;
  const activity=hp<26?'在家养病':age<2?'由家人照看':age<5?'跟在家人身边':
    recent>=0&&today-recent<12?(age<16?youthReactions:reactions)[last]:
    age<16?occupations[jobId]:security[r]<2500?'照看门户':food[r]<2200?'外出寻粮':occupations[jobId];
  return {id,local:false,region:r,regionName:areaName(r),generation:g,personId:'n'+id+'g'+g,name,
    female,age,job:jobs[jobId],jobId,home:streets[family%10]+(floor(family/10)+1)+'户',
    household,education:edu,assets:money,health:hp,experience:self?experience[i]:0,
    lastEvent:last<0?null:kinds[last],lastDay:recent,activity,seed:b,bornDay,joinedDay,
    nearbyEvent:eventKind[r]?kinds[eventKind[r]-1]:null,nearbyDay:eventKind[r]?eventDay[r]:-1}
 }
 function region(r){
  if(!integer(r,0,REGIONS-1))return null;
  const kept=r===0?locals:0,k=eventKind[r]-1;
  return {id:r,name:areaName(r),population:SIZE,locals:kept,simulated:SIZE-kept,
   food:round(food[r]/100),wealth:round(wealth[r]/100),health:round(health[r]/100),
   education:round(education[r]/100),security:round(security[r]/100),
   water:round(water[r]/100),trade:round(trade[r]/100),lastEvent:k>=0?kinds[k]:null,
   lastDay:k>=0?eventDay[r]:-1,events:counts[r],witnessId:witness[r]<0?null:witness[r],
   activity:k>=0&&today-eventDay[r]<30?reactions[k]:food[r]<3000?'筹粮':trade[r]>6400?'赶集':'日常劳作'}
 }
 function sample(r,limit=8,offset=0){
  if(!integer(r,0,REGIONS-1)||!integer(limit,0,SIZE)||!integer(offset,0,SIZE))return [];
  const out=[];for(let j=offset;j<min(SIZE,offset+limit);j++)out.push(person(r*SIZE+j));return out
 }
 function stats(){return {day:today,month,total:TOTAL,locals,simulated:n,regions:REGIONS,bytes,
    events:log.length,updates,months:month,direct:applied,regionMonths:month*REGIONS}}
 function save(){return {v:1,seed,era,locals,day:today,events:log.map(row=>row.slice())}}
 function restore(data){
  if(!data||data.v!==1||data.seed!==seed||data.era!==era||data.locals!==locals||
    !integer(data.day,0,END)||!Array.isArray(data.events)||data.events.length>MAX_EVENTS)return false;
  const rows=[],seen=new Set();let last=-1;
  for(const row of data.events){
   if(!Array.isArray(row)||row.length<4||row.length>6||!integer(row[2],0,kinds.length-1))return false;
   const z=parse({day:row[0],region:row[1],kind:kinds[row[2]],strength:row[3],
     id:row[4]??undefined,target:row[5]},max(0,last),data.day);
   if(!z||z.length!==row.length)return false;
   if(last!==z[0]){last=z[0];seen.clear()}
   const key=signature(z);if(seen.has(key))return false;
   seen.add(key);rows.push(z)
  }
  if(today!==0||log.length)reset();
  commit(rows,data.day);return true
 }
 reset();until(day);
 return {advanceTo,person,sample,region,stats,save,restore}
}
