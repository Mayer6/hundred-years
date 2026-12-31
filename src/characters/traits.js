'use strict';
// One character identity for the crowd, dialogue mesh and material layers.
// Only the wardrobe depends on the era. Coordinates are in local metres,
// before applying tall, breadth, and the vertical faceLength multiplier.
function portraitTraits(job,seed,era='tang',presentAge,style='natural') {
  // Keep changes to facial details independent from clothing and body size.
  function stream(key) {
    let hash=2166136261;
    for(const ch of String(key))hash=Math.imul(hash^ch.charCodeAt(0),16777619);
    return ()=>((hash=(Math.imul(1664525,hash)+1013904223)>>>0)/4294967296);
  }
  const child=job==='child',guard=job==='guard',monk=job==='monk',
    farmer=job==='farmer',weaver=job==='weaver',merchant=job==='merchant',
    healer=job==='healer',sailor=job==='sailor',scholar=job==='scholar';
  const body=stream(seed),dyes=stream(job+'-'+seed),pick=arr=>arr[Math.floor(dyes()*arr.length)];
  const tall=child? .748+body()*.039:.995+body()*.047;
  const breadth=guard?1.07:weaver? .91:child? .96:.93+body()*.12;
  const skin=pick(farmer||sailor?['#ba7c50','#c88a5b','#c29066']:['#d29a72','#dfad83','#c88d68','#ebbe97','#d5a078']);
  const hair=monk?skin:pick(['#211f20','#302a29','#242325','#342b25']);
  const byEra={
    tang:['#46716a','#993d32','#be823b','#586e49','#51637c','#b4573d'],
    han:['#8d4536','#574353','#477477','#97663c','#565959'],
    qin:['#47484a','#5d4a3f','#663931','#4f6057','#394a54'],
    ming:['#863a3a','#3c6578','#526347','#6b4c5b','#a3783c'],
    song:['#788a79','#bca882','#547576','#778fa0','#916452'],
    shang:['#9b754d','#997a5e','#796455','#70674e','#915241'],
    myth:['#278784','#ae4942','#66517c','#ba8d3f','#345372']
  };
  const dye=pick(byEra[era]||byEra.tang),accent=pick(['#ad4834','#355962','#6f4146','#648166','#cc994f']);
  const cloth=guard?'#445055':monk?pick(['#b36931','#995332','#a78748']):farmer?pick(['#876a4c','#7f8062','#a98757']):healer?'#c8c4a6':scholar?pick(['#c7b995','#557489','#699184']):dye;
  const band=guard?'#923328':monk?'#91442b':merchant?'#d7a451':accent;
  const skirt=weaver||child?accent:guard?'#723e34':monk?'#954531':cloth;
  const trouser=pick(['#484650','#4b514b','#52463d','#4b5c68']);
  const wardrobe={dye,accent,cloth,band,skirt,trouser};
  const person=stream('person/'+seed+'/'+job),jitter=()=>2*person()-1;
  const female=weaver||person()<(healer? .61:child? .49:farmer? .32:merchant? .28:scholar? .16:sailor? .11:0);
  const minAge=child?7:monk?31:healer?26:merchant?23:18;
  const maxAge=child?12:guard?46:monk?77:healer?72:weaver?52:farmer?67:62;
  const initialAge=Math.floor(minAge+(maxAge-minAge+1)*person());
  const age=Number.isSafeInteger(presentAge)&&presentAge>=5&&presentAge<=109?presentAge:initialAge;
  const maturity=Math.max(0,Math.min(1,(age-19)/52));
  const complexion=({'#ebbe97':.11,'#dfad83':.23,'#d5a078':.36,'#d29a72':.43,
    '#c88d68':.54,'#c29066':.58,'#c88a5b':.65,'#ba7c50':.76})[skin];
  // A correlated set for each family of face shapes avoids mixing extremes
  // of jaw, brow and cheek independently. Individual variation is continuous.
  const archetype=child?'round':['oval','round','square','heart','diamond','oblong'][Math.floor(person()*6)];
  const [span,jaw,length,cheek,chinWidth,browWidth]={
    oval:[1,.981,.972,.002,1,-.18],
    round:[1.041,1.045,.914,.0045,1.066,.05],
    square:[1.012,1.105,.953,.0017,1.132,.27],
    heart:[1.029,.936,.955,.003,.943,-.07],
    diamond:[.992,.96,.964,.005,.99,.12],
    oblong:[.972,1.02,1,.0014,1.045,-.12]
  }[archetype];
  const chin=child?1.402:female?1.419:1.425;
  const faceLength=child? .961+.013*jitter():length+.016*jitter()-(female? .011:0);
  const wide=span*(child?1.105:female? .978:1.017)*(1+.022*jitter())/Math.pow(breadth,.77);
  const jawRatio=jaw*(child? .984:female? .961:1.018)*(1+.042*jitter());
  const eyeX=(.0314+.00178*jitter()+(child? .001:0))*(1+(wide-1)*.59);
  const eyeY=(child? .1045:.111)+.0028*jitter()+(female? .0008:0);
  const eyeW=(child? .01645:female? .01571:.01548)*(1+.074*jitter())*(1+(wide-1)*.53);
  const eyeH=(child? .00547:female? .00495:.00462)*(1+.113*jitter()-.12*maturity);
  const tilt=.00131+.00149*jitter()+(female? .00042:0)-.00128*maturity;
  const mouthW=(child? .0205:female? .02283:.02425)*(1+.102*jitter())*(1+(wide-1)*.45);
  const nose=(child? .0138:female? .0182:.0211)+.00282*jitter()+maturity*.00146;
  const beard=!child&&!female&&!monk&&age>=24&&person()<(merchant? .87:scholar? .71:guard? .45:.51);
  const height=(chin+.241*faceLength)*tall;
  const profile={age,female,complexion,height,tall,breadth,skin,hair,wardrobe,archetype,
    maturity,wide,jawRatio,eyeX,eyeY,eyeH,eyeW,tilt,mouthW,nose,beard,chin,
    faceLength,cheek,chinWidth,browWidth};
  if(style!=='anime')return profile;
  // Preserve the cast's identities, body proportions and garment colours.
  // Eye and jaw proportions are authored in local metres for both rigs.
  const eyeGain=child?1.23:female?1.19:1.12;
  const lidGain=child?1.45:female?1.43:1.28;
  const warmSkin={
   '#ba7c50':'#c78b66','#c88a5b':'#d89874','#c29066':'#d7a486',
   '#d29a72':'#e6ad91','#dfad83':'#efbfa2','#c88d68':'#dfa282',
   '#ebbe97':'#f1cdb6','#d5a078':'#e8b69b'
  };
  const darkHair={'#211f20':'#232031','#302a29':'#3d2a30','#242325':'#292839','#342b25':'#372931'};
  const illustratedLength=faceLength*illustratedScale(female,child);
  // One colour pair for life. The same child keeps the iris colour when
  // growing into a new trade and when moving between levels of detail.
  const gems=[
   ['#53404c','#c9a5ae'],['#85503d','#dfa96a'],['#3f5263','#8bb6cb'],['#395e5c','#8bc4a8'],
   ['#86572b','#eaae60'],['#644439','#bf8973'],['#764152','#df9094'],['#666043','#c6b373']
  ];
  const [iris,irisLight]=gems[Math.floor(stream('iris/'+seed)()*gems.length)];
  const coiffure=Math.floor(stream('coiffure/'+seed)()*4);
  return {...profile,iris,irisLight,coiffure,
   faceLength:illustratedLength,height:(chin+.241*illustratedLength)*tall,
   skin:warmSkin[skin]||skin,hair:monk?warmSkin[skin]:darkHair[hair]||hair,
   jawRatio:jawRatio*(child?.958:female?.928:.961),
   chinWidth:chinWidth*(child?.962:female?.892:.943),
   eyeW:eyeW*eyeGain,eyeH:eyeH*lidGain,
   tilt:tilt*(child?.83:female?1.12:1.01),
   mouthW:mouthW*(child?.916:female?.966:.93),
   nose:nose*(child?.755:female?.774:.847),
   cheek:cheek*(child?1.06:.89),browWidth:browWidth*(female?.85:.94)
  };
}

// Social state drives a visual response, never the inverse. A recent
// fright can temporarily suppress a smile toward a well-liked friend.
function residentAffect(mood){
 switch(mood){
  case '亲厚':return .91;
  case '亲切':return .67;
  case '愉快':return .48;
  case '警戒':return -.57;
  case '恼火':return -.93;
  case '惊慌':return -.87;
  case '受惊':return -.73;
  case '戒备':return -.6;
  default:return 0
 }
}
// A painted forehead motif is a costume choice, never an inherited
// characteristic. The two designs are original stylised ornaments.
function foreheadOrnament(era,job,traits,seed){
 if(!traits.female||traits.age<18||traits.age>52||!(era==='tang'||era==='myth'))return 0;
 if(job!=='weaver'&&job!=='healer'&&job!=='merchant')return 0;
 const variation=(seed>>>8)%4;
 return variation<2?0:variation-1
}
// The economic modelId only changes on succession or a change of trade.
// Also key the visible face by the wearer's age and the lens preference.
function actorAppearanceId(id,style,age){
 return id+(style==='anime'?':a'+(age||''):Number.isInteger(age)?':n'+age:'')
}
function illustratedScale(female,child){return child?1:female?.972:.988}
// Callers supply the original resident profile. Never mutate an economic
// record or swap its identity when changing an optical preference.
function renderedEyeHeight(traits,style,child){
 const factor=style==='anime'?illustratedScale(traits.female,child):1;
 return (traits.chin+traits.eyeY*traits.faceLength*factor)*traits.tall
}

// Shared, appearance-only landmarks. Street meshes and portrait morphs
// keep the same identity, eye centres, iris diameter and neutral UV charts.
function illustratedLid(x,q,y0,cant,open,smile,closure){
 const arc=Math.pow(Math.max(.00004,1-q*q),.693);
 const vertical=1-q*q;
 const tip=Math.exp(-((q+.805)**2)/.0529);
 const y=y0+(.00046+.54*cant)*q-.00023*vertical+.00041*smile*(q+.58)
   -.00014*tip+.00016*Math.exp(-((q-.836)**2)/.0529);
 const top=y+(open*(1.065-.151*q-.071*q*q)-.00063*tip)*arc
   +.00046*Math.exp(-((q+.194)**2)/.201)*arc;
 const bot=y-(open*(.802+.108*q-.034*q*q)+.00031*Math.exp(-((q-.211)**2)/.18))*arc
   +.00058*smile*arc;
 const seam=y-.00187*arc*(1+.068*q);
 return {x,y,top,bot,upper:top,lower:bot,arc,
   hi:top+(seam-top)*closure,lo:bot+(seam-bot)*closure}
}
function illustratedJaw(width,h,maturity){
 // Retain each subject's jaw/cheek ratio. Narrow the angle more than the
 // chin, then blend back into the unmodified skull below the cheekbone.
 const k=Math.min(1,Math.max(0,(h-.068)/.031));
 const angle=Math.exp(-(((h-.032)/.030)**2));
 const chin=Math.exp(-(((h-.011)/.015)**2));
 return width*(1+(1-k*k*(3-2*k))*(.014*chin-(.077-.025*maturity)*angle))
}
