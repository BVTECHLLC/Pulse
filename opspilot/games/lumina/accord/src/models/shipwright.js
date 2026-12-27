// All keels face +Z. The cockpit, muzzle sockets, waterline and mast
// origin are shared so a repaint or refit never moves the helm or wake.
const {sin,cos,PI}=Math
const ink=0x193347,teal=0x107575,mint=0x6eecd9,navy=0x115268,gold=0xf8bb56,
 amber=0xa2622c,wood=0x824226,linen=0xfff0ce,ivory=0xffe5ad,tar=0x191c30
const signs=[-1,1]

// Timber deck, hinged tiller, brass spokes and two cage lanterns.
export function wheel({beam,gem}){
 beam(wood,[0,.053,.177],[0,.964,.177],.052)
 const rim=(i,r)=>[r*sin(i*PI/4),.917+r*cos(i*PI/4),.127]
 for(let i=0;i<8;i++){
  beam(amber,rim(i,.249),rim(i+1,.249),.027)
  beam(gold,[0,.917,.127],rim(i,.304),.017)
  gem(ivory,...rim(i,.304),.031,.032,.032)
 }
 gem(mint,0,.917,.092,.074,.077,.062)
}
function outfit({box,beam,gem},width,height,z){
 wheel({beam,gem})
 for(let i=-4;i<=4;i++)box(i%2?0xc97b41:0xe7a966,i*.156,.061,-.37,.148,.054,1.79)
 for(const s of signs){
  const x=s*width,y=height
  beam(ink,[x,.11,z],[x,y,z],.035)
  beam(gold,[x,y,z],[x,y+.061,z],.085,.122)
  beam(ivory,[x,y+.058,z],[x,y+.255,z],.096,.101)
  for(const i of signs)beam(amber,[x+i*.067,y,z],[x+i*.082,y+.29,z],.014)
  beam(ink,[x,y+.255,z],[x,y+.38,z],.145,.024)
  gem(mint,x,y+.39,z,.043,.073,.043)
 }
}
function mast({beam,gem},height,width){
 beam(wood,[0,.07,1.21],[0,height,1.21],.08,.037)
 for(const y of [.77,height-.14])beam(gold,[0,y,1.21],[0,y+.107,1.21],.082)
 gem(gold,0,height,1.21,.078,.16,.078)
 for(const s of signs)beam(ivory,[s*width,.24,.37],[0,height-.32,1.21],.012)
}

// Two rings of inset, individually bevelled scutes around an open coaming.
// Offset the seams halfway between rows as on a loggerhead's carapace.
function turtle(tools){
 const {beam,quad,push,oval,gem}=tools
 const moss=0x154e48,jade=0x269781,fern=0x47b598,pine=0x113738
 const station=(a,r,y)=>[1.31*r*sin(a),y,r*1.85*cos(a)-.08-.24*(1-r)]
 const band=(r,y,R,Y,color,n=28)=>{
  for(let i=0;i<n;i++){
   const a=i*2*PI/n,b=(i+1)*2*PI/n
   quad(color,station(a,r,y),station(b,r,y),station(b,R,Y),station(a,R,Y))
  }
 }
 band(.48,-.52,.93,-.2,ink);band(.93,-.2,1,.032,teal)
 band(1,.032,1.012,.102,amber);band(1.012,.102,1,.18,gold)
 band(1,.18,.535,.61,pine);band(.535,.61,.499,.619,gold)
 band(.499,.619,.48,.518,amber);band(.48,.518,.48,.067,ink)
 // A plate is a small six-sided dome with a chamfer and a bright center.
 for(let row=0;row<2;row++)for(let i=0;i<14;i++){
  const r=.656+row*.222,center=(i+row*.5)*PI/7
  const at=(u,v,h=0)=>{
   const rad=r+.109*v
   return station(center+u*PI/14,rad,.19+.924*(1-rad)+h)
  }
  const corners=[[-1,-.67],[0,-1],[1,-.67],[1,.67],[0,1],[-1,.67]]
  const tone=[teal,fern,jade,moss,jade,teal,fern][(i+3*row)%7]
  for(let j=0;j<6;j++){
   const pt=(index,k,h)=>at(corners[index%6][0]*k,corners[index%6][1]*k,h)
   quad(j<3?gold:moss,pt(j,.97,.016),pt(j+1,.97,.016),pt(j+1,.83,.058),pt(j,.83,.058))
   push(tone,pt(j,.83,.058),pt(j+1,.83,.058),at(0,0,.119))
  }
  if(!(i%2))gem(row?ivory:mint,...at(0,0,.118),.053,.052,.052)
 }
 // Cast bronze head, hinged beak and luminous inset eyes.
 beam(amber,[0,.071,1.42],[0,.51,1.89],.249,.272)
 oval(gold,0,.494,2.072,.363,.219,.42)
 oval(moss,0,.631,2.046,.385,.324,.42)
 oval(teal,0,.719,2.153,.36,.239,.357)
 oval(ink,0,.509,2.355,.276,.049,.156)
 gem(gold,0,.592,2.425,.299,.147,.201)
 gem(mint,0,.959,2.048,.122,.075,.254)
 for(const s of signs){
  oval(gold,s*.283,.725,2.315,.122,.123,.087)
  oval(ink,s*.302,.726,2.345,.101,.1,.088)
  gem(mint,s*.333,.727,2.397,.069,.073,.055)
  gem(ivory,s*.334,.756,2.442,.024,.024,.02)
  for(let i=0;i<3;i++)gem(fern,s*.34,.648,1.893+.102*i,.059,.077,.052)
 }
 mast(tools,3.053,1.02);outfit(tools,.54,.603,-1.51)
}

// Both port and starboard vanes share a single baked part. Their hinge is
// inside the rim so a stroke never separates a fin from its armor.
export function paddle(part){
 return part('Tideback flippers',({push,beam})=>{
  for(let j=0;j<2;j++){
   // Swept fins have a separate dorsal ridge, edge and brass vane.
   const k=j?-1:1,x=j?.83:1.04,z=j?-1.16:.72
   const fin=(u,v,h=0)=>[x-.956+.74*u-.106*v,-.244*u+h,z+k*(v*.371+.503*u)]
   const edge=[[-.04,-.71],[.46,-.76],[.86,.12],[1,.93],[.65,.81],[0,.65]]
   for(let i=0;i<6;i++){
    const a=fin(...edge[i]),b=fin(...edge[(i+1)%6])
    push(i%2?0x154e48:teal,a,b,fin(.47,.12,.18))
    push(amber,a,b,fin(.42,.16,-.077))
    beam(gold,a,b,.027)
   }
   beam(mint,fin(.17,-.1,.121),fin(.89,.73,.034),.042,.011)
  }
 })
}

// Loft one section at a time so the two floats taper in plan and elevation.
function catamaran(tools){
 const {quad,beam,gem,box,push}=tools
 const stations=[[-2.01,.034,.29],[-1.62,.18,.158],[-.63,.243,.117],[.8,.237,.162],[1.72,.122,.324],[2.38,.012,.741]]
 for(const s of signs){
  const x=s*.978
  for(const k of signs)for(let i=1;i<stations.length;i++){
   const pt=(j,y,r)=>[x+k*stations[j][1]*r,stations[j][2]+y,stations[j][0]]
   let a=pt(i-1,-.621,0),b=pt(i,-.621,0)
   for(const [h,r,c] of [[-.262,.85,ink],[-.082,1,navy],[-.027,1.017,gold],[.104,.938,teal],[.13,.832,mint],[.136,0,wood]]){
    const d=pt(i-1,h,r),e=pt(i,h,r)
    quad(c,a,b,e,d);a=d;b=e
   }
  }
  for(let i=0;i<4;i++){
   const at=(r,h,z)=>[x+s*r,h,z-i*.27]
   const wing=at(.34-.04*i,.534-.07*i,1.126)
   push(i%2?gold:mint,at(0,.226,1.224),at(0,.183,1.66),wing)
   beam(gold,at(0,.21,1.66),wing,.029,.008)
  }
  gem(mint,x,.958,2.369,.112,.227,.153)
  beam(gold,[x,.834,2.31],[x,.23,1.27],.047)
  beam(ivory,[x,.8,2.33],[0,3.06,1.21],.016)
  beam(teal,[x,.244,-1.43],[x,.465,-1.68],.092,.051)
  beam(amber,[x,.49,-1.68],[x,.409,1.44],.025)
  for(const z of [-1.17,-.2,.81])beam(gold,[x,.095,z],[x,.452,z],.034)
  for(let i=0;i<6;i++){
   beam(ivory,[s*.554,.074,-1.11+i*.297],[x,.164,-.887+i*.297],.013)
   beam(ivory,[s*.554,.074,-.887+i*.297],[x,.164,-1.11+i*.297],.013)
  }
 }
 for(const z of [-1.23,.35,1.19]){
  box(wood,0,-.009,z,2.13,.138,.172)
  box(gold,0,.031,z,2.141,.049,.182)
 }
 beam(wood,[0,.057,.26],[0,.116,1.57],.125)
 mast(tools,3.64,1.01);outfit(tools,.911,.482,-1.33)
}

function frigate(tools,pirate){
 const {quad,box,beam,gem,push}=tools
 const plank=pirate?0x563444:wood,steel=pirate?0xc2cee1:gold,light=pirate?0xff613f:ivory
 const lines=[[-2.04,.768,.82],[-1.59,.916,.706],[-.91,1.018,.357],[.51,1.006,.333],[1.41,.741,.452],[2.24,.023,.734]]
 for(const s of signs){
  for(let i=1;i<lines.length;i++){
   const at=(j,r,v)=>[lines[j][1]*s*r,v*lines[j][2],lines[j][0]]
   let a=at(i-1,.48,-1.46),b=at(i,.48,-1.46)
   for(const [r,h,c] of [[.81,-.52,ink],[.961,-.14,navy],[1,.13,steel],[1.02,.57,plank],[1.018,.692,steel],[1,.986,teal],[1.012,1.076,steel],[.934,1.079,ivory],[.899,.008,plank],[0,.008,plank]]){
    const d=at(i-1,r,h),e=at(i,r,h)
    quad(c,a,b,e,d);a=d;b=e
   }
   beam(steel,at(i-1,1,1.081),at(i,1,1.081),.039)
  }
  for(let i=0;i<4;i++){
   const z=-.909+.429*i
   box(tar,s*1.019,.153,z,.092,.205,.227)
   beam(ink,[s,.15,z],[s*1.19,.15,z],.093)
   beam(steel,[s*1.17,.15,z],[s*1.211,.15,z],.098)
   beam(0x12121f,[s*1.21,.15,z],[s*1.223,.15,z],.059)
  }
  for(let i=0;i<3;i++){
   const pt=(u,h,z)=>[s*(.136+u+.119*i),h-.111*i,z-.148*i]
   push(pirate?ivory:mint,pt(0,.62,2.07),pt(.16,.832,1.861),pt(.246,1.433,2.136))
   beam(steel,pt(0,.6,2.081),pt(.246,1.433,2.136),.05,.013)
  }
  for(let i=0;i<3;i++){
   const r=j=>[s*(1-j*.94),.324+3.262*j,.152+i*.366+j*(1-i*.366)]
   beam(amber,r(0),r(1),.016)
   if(i<2)for(let k=0;k<6;k++){
    const a=r(.082+.086*k)
    beam(amber,a,[a[0],a[1],a[2]+.36*(1-.082-.086*k)],.012)
   }
  }
 }
 box(plank,0,.122,-2.026,1.53,1.271,.075)
 // Aft cabin with a chart door, louvres and a gilded transom.
 box(steel,0,.193,-2.077,1.539,.073,.078)
 box(teal,0,.046,-2.079,1.526,.22,.051)
 box(steel,0,.566,-1.302,.49,.565,.076)
 box(plank,0,.55,-1.263,.403,.516,.063)
 box(steel,0,.633,-1.226,.289,.214,.036)
 box(light,0,.633,-1.199,.229,.162,.018)
 gem(gold,.136,.467,-1.209,.039,.039,.038)
 for(const side of signs){
  beam(steel,[side*.789,.969,-2.041],[side*.789,1.125,-2.041],.022)
  beam(steel,[side*.789,1.119,-2.041],[side*.731,1.128,-1.768],.022)
  for(let i=0;i<3;i++){
   box(amber,side*.493,.48+i*.098,-1.332,.344,.038,.108)
   beam(steel,[side*(.206+.178*i),.163,-2.12],[side*(.363+.178*i),-.041,-2.12],.029)
  }
 }
 beam(steel,[-.797,1.118,-2.04],[.797,1.118,-2.04],.027)
 gem(steel,0,.088,-2.147,.192,.177,.044)
 gem(mint,0,.098,-2.174,.123,.119,.031)
 box(teal,0,.58,-1.694,1.684,.549,.714)
 box(steel,0,.873,-1.694,1.787,.063,.823)
 box(plank,0,.933,-1.694,1.773,.076,.825)
 for(let i=-2;i<=2;i++){
  box(steel,i*.292,.572,-2.076,.258,.366,.066)
  box(tar,i*.292,.572,-2.112,.216,.317,.047)
  for(const s of signs)box(light,i*.292+s*.046,.572,-2.149,.067,.242,.022)
 }
 beam(steel,[0,.41,1.329],[0,1.23,2.69],.096,.026)
 beam(ivory,[0,1.23,2.69],[0,3.93,1.21],.012)
 if(pirate){
  // Ram and gaffs read clearly from above, even in silhouette.
  for(const s of signs)beam(steel,[s*.46,.465,1.642],[s*.217,.673,2.818],.119,.005)
 }
 mast(tools,4.08,.986);outfit(tools,.705,1.128,-1.787)
}

// A battened fan, split kite or square course. Embroidery on both sides
// of the sail remains attached because the entire yard turns as one mesh.
function canvas({quad,beam,push},kind){
 const junk=kind==='turtle',kite=kind==='catamaran',pirate=kind==='raider'
 const at=(i,j)=>{
  const u=i/8-1,v=j/12
  const width=junk?1.126-.562*v+.163*sin(v*PI):kite?.879-.733*v:1.25-.123*v
  const notch=pirate&&j===0?[0,.15,.04,.29,.01,.21,.09][i%7]:0
  const y=junk?1.097+1.826*v+Math.abs(u)*(.094+.137*v):
    kite?1.065+2.347*v-.274*Math.abs(u):1.026+1.751*v+.136*u*u*(1-v)+notch
  return [width*u,y,.355*sin(v*PI)*(1-.27*u*u)]
 }
 for(let i=0;i<16;i++)for(let j=0;j<12;j++){
  const accent=i===0||i===15||j===11||j===0
  const c=accent?teal:i===1||i===14?mint:linen
  quad(c,at(i,j),at(i+1,j),at(i+1,j+1),at(i,j+1))
 }
 for(const j of junk?[0,3,6,9,12]:[0,12]){
  if(pirate&&!j)continue
  for(let i=0;i<16;i+=2)beam(j===12?wood:gold,at(i,j),at(i+2,j),j===12?.039:.016)
 }
 if(kite){
  for(const s of signs){
   const wing=(i,j)=>{
    const v=j/10,u=i/4
    return [s*(1.49-v*1.18-u*.434*(1-v)),.74+v*2.386+.576*u*(1-v),-.222-.219*sin(v*PI)]
   }
   for(let i=0;i<4;i++)for(let j=0;j<10;j++)quad([gold,teal,mint,teal][i],wing(i,j),wing(i+1,j),wing(i+1,j+1),wing(i,j+1))
   beam(amber,wing(0,0),wing(0,10),.023)
   beam(amber,wing(0,10),[0,3.31,0],.023)
   beam(amber,wing(0,0),at(s===1?16:0,0),.021)
  }
 }else if(!junk){
  const top=(i,j)=>[(i-5)*(.186-j*.006),2.878+.172*j+.003*(i-5)**2,.179*sin(j*PI/5)]
  for(let i=0;i<10;i++)for(let j=0;j<5;j++)quad(i===0||i===9?gold:j===0||j===4?teal:linen,top(i,j),top(i+1,j),top(i+1,j+1),top(i,j+1))
  beam(wood,[-.96,3.83,0],[.96,3.83,0],.036)
  for(const s of signs){
   push(teal,[s*.93,3.83,0],[s*.93,3.36,0],[s*1.37,3.726,-.09])
   beam(gold,[s*.93,3.83,0],[s*1.13,2.775,0],.017)
  }
 }
}
export function newKeel(part,kind){
 const draw=kind==='turtle'?turtle:kind==='catamaran'?catamaran:t=>frigate(t,kind==='raider')
 const keel=part('Keel · '+kind,draw)
 const sail=part('Canvas · '+kind,t=>canvas(t,kind))
 return [keel,sail,kind==='turtle'?3.034:kind==='catamaran'?3.581:4.064]
}
