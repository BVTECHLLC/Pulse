// Dockside residents use jointed, locally batched parts. No imported model,
// physics body or pathfinding obstacle is created for a conversation.
import {frame} from './honeybell/village.js'
const {PI,cos,sin}=Math
const ink='#142237',milk='#fff0d5',blush='#f49a98',gold='#f1b85d',glint=[1.27,1.31,1.52]
const wrap=a=>Math.atan2(sin(a),cos(a))
const furs={
 rime:['#b7dbe4','#466aa3','#ffe2cb'],cinder:['#e1794b','#71424d','#ffbb81'],
 falls:['#e5a449','#74523d','#f1c394'],solar:['#e6c18d','#5f5d74','#f9e2bf'],
 orbit:['#856bb1','#403969','#b497e0']
}
// The eight workshop trades share tools across islands. The three people
// on each quay carry local instruments that echo their own quest mechanics.
const trades=['phial','hammer','sapling','ladle','clock','quill','spindle','lantern']
const dockTools={
 rime:['bell','glass','key'],cinder:['hammer','pipe','lantern'],
 falls:['nest','paddle','reed'],solar:['mirror','pearl','sun'],
 orbit:['chart','glass','orrery']
}
const copper='#ac6336',mint='#78e093',berry='#cb4966'
function instrument(g,b,t,tool){
 const staff=(h=.32)=>g.rod([0,-.123,0],[0,h,0],.023,copper,.028,6)
 const lens=(r,c)=>{
  g.ring(0,.253,.023,r+.022,.027,gold,12)
  g.ring(0,.253,.024,r,r,c,12)
  g.jewel(-r*.29,.294,.033,.019,.049,glint)
 }
 switch(tool){
 case 'phial':
  b.sphere(0,.089,0,.108,mint,4,7)
  g.spire(0,.167,0,.048,.076,gold,.044)
  g.spire(0,.236,0,.035,.051,copper,.042)
  g.jewel(-.023,.119,.098,.029,.052,milk)
  break
 case 'hammer':
  staff()
  g.box(0,.249,0,.286,.123,.126,ink)
  g.box(0,.243,0,.062,.136,.139,gold)
  break
 case 'sapling':
  g.spire(0,-.038,0,.072,.159,copper,.123,8)
  g.spire(0,.102,0,.133,.039,gold,.133,8)
  for(let j=-1;j<=1;j++){
   const x=.126*j,y=.345-.056*Math.abs(j)
   g.rod([0,.099,0],[x,y,0],.06,j?mint:t.light,.003,5)
   g.rod([0,.119,.035],[x,y,.012],.012,milk)
  }
  break
 case 'ladle':
 case 'paddle':
  staff()
  g.jewel(0,.334,0,.084,tool==='paddle'?.347:.195,gold)
  g.jewel(0,.334,.044,.061,.159,copper)
  break
 case 'clock':
  staff(.182);lens(.107,milk)
  g.chain([[0,.329,.041],[0,.254,.041],[.062,.236,.041]],.009,ink)
  break
 case 'reed':
 case 'quill':
  staff(.226)
  for(let j=0;j<5;j++){
   const v=j*.048
   g.tri([0,.121+v,0],[.145-v*.25,.281+v,0],[0,.221+v,0],j%2?t.trim:milk)
   g.tri([0,.121+v,0],[-.086,.258+v,0],[0,.221+v,0],j%2?gold:t.trim)
  }
  break
 case 'spindle':
  staff()
  g.spire(0,.036,0,.091,.22,berry,.091,8)
  for(const y of [.051,.137,.235])g.spire(0,y,0,.104,.038,gold,.104,8)
  break
 case 'bell':
  g.spire(0,.061,0,.148,.146,gold,.074,9)
  g.spire(0,.044,0,.155,.036,copper,.155,9)
  g.ring(0,.218,0,.05,.016,gold)
  b.sphere(0,.047,0,.044,ink,3,5)
  break
 case 'key':
  staff(.211)
  g.ring(0,.259,0,.088,.03,gold)
  g.box(.041,-.12,0,.094,.047,.048,gold)
  break
 case 'lantern':
  g.spire(0,.044,0,.116,.183,t.light,.116,8)
  g.spire(0,.225,0,.143,.116,gold,.023)
  g.spire(0,.017,0,.121,.043,ink,.132)
  for(const s of [-1,1])g.rod([s*.109,.012,.027],[s*.109,.228,.027],.014,ink)
  break
 case 'nest':
  g.spire(0,-.009,0,.076,.134,copper,.158,8)
  for(const s of [-1,1])b.sphere(s*.062,.142,0,.072,milk,4,7)
  g.jewel(.061,.192,.044,.021,.053,t.light)
  break
 case 'mirror':
 case 'sun':
  staff(.211);lens(.106,t.light)
  if(tool==='sun')for(let j=0;j<8;j++)g.jewel(.141*sin(j*PI/4),.253+.141*cos(j*PI/4),0,.033,.082,gold)
  break
 case 'pearl':
  for(let j=0;j<7;j++)b.sphere(.125*sin(j*.94),.192+.125*cos(j*.94),0,.06,glint,3,6)
  break
 case 'pipe':
 case 'glass':
  g.rod([0,-.129,0],[.087,.356,.074],.031,copper,.068,8)
  g.rod([.081,.322,.068],[.09,.372,.074],.072,gold,.076,8)
  g.jewel(.09,.374,.074,.066,.114,t.light)
  break
 case 'chart':
  g.box(0,-.022,0,.266,.343,.062,ink)
  g.box(0,.006,.035,.217,.294,.013,t.slate)
  g.chain([[-.077,.051,.051],[.062,.119,.051],[-.064,.216,.051]],.008,gold)
  for(const [x,y] of [[-.077,.051],[.062,.119],[-.064,.216]])g.jewel(x,y,.058,.029,.072,t.light)
  break
 case 'orrery':
  staff(.247)
  for(let j=0;j<3;j++)g.rotate(j*PI/3).ring(0,.271,0,.156,.013,gold)
  g.jewel(0,.267,0,.092,.191,t.light)
  b.sphere(.157,.271,0,.04,milk,3,5)
 }
}
function headdress(g,b,t,tool){
 const visor=['glass','hammer','pipe','mirror','lantern'].includes(tool)
 if(visor){
  g.spire(0,.221,0,.366,.064,ink,.345,12)
  for(const s of [-1,1]){
   g.ring(s*.103,.265,.343,.101,.101,gold)
   g.ring(s*.103,.265,.349,.073,.074,t.light)
   g.jewel(s*.103-.025,.294,.364,.018,.045,milk)
  }
 }else if(['quill','chart','clock'].includes(tool)){
  for(const s of [-1,1])g.ring(s*.17,.061,.463,.122,.014,gold,14)
  g.rod([-.051,.082,.464],[.051,.082,.464],.011,gold)
  g.spire(0,.318,0,.274,.103,t.slate,.306,12)
  g.box(0,.409,0,.495,.044,.468,t.roof)
  g.rod([.229,.446,.18],[.429,.338,.209],.016,gold)
  g.jewel(.429,.301,.21,.047,.112,gold)
 }else if(['sapling','nest','phial','reed','paddle'].includes(tool)){
  g.spire(0,.265,0,.486,.168,gold,.22,12)
  g.spire(0,.349,0,.369,.046,t.roof,.311,12)
  for(let j=0;j<3;j++)g.rod([-.109,.382,0],[-.301+.121*j,.589+.044*j,0],.063,mint,.004,5)
 }else if(tool==='ladle'){
  g.spire(0,.248,0,.346,.191,milk,.316,12)
  for(let j=-1;j<=1;j++)b.sphere(.174*j,.451,.033,.161,milk,4,7)
  g.spire(0,.243,0,.358,.056,t.roof,.352,12)
 }else if(tool==='bell'||tool==='spindle'){
  g.spire(0,.31,0,.318,.117,t.roof,.27,12)
  for(const s of [-1,1]){
   g.rod([s*.289,.331,0],[s*.459,.143,.041],.019,gold)
   g.spire(s*.459,.042,.041,.064,.114,gold,.028)
   g.jewel(s*.459,.034,.04,.026,.043,t.light)
  }
 }else{
  g.spire(0,.297,0,.348,.068,gold,.36,12)
  for(let j=0;j<6;j++)g.rotate(j*PI/3).jewel(0,.392,.346,.08,j?.178:.288,t.light,4)
 }
}
function head(g,b,t,i,simple,tool){
 const [fur,stripe,inner]=furs[t.id]
 const coat=i%2?stripe:fur,trim=i%2?fur:stripe
 const ball=(x,y,z,r,c)=>b.sphere(x,y,z,r,c,simple?4:6,simple?8:11)
 ball(0,0,0,.412,coat)
 for(const s of [-1,1]){
  // Triangular ears with a padded inner plane on each side of the brow.
  const tipX=[.392,.491,.351][i%3],tipY=[.599,.485,.651][i%3]
  const a=[s*.116,.29,.19],p=[s*.386,.11,.136],q=[s*tipX,tipY,-.051],d=[s*.219,.203,-.205]
  g.tri(a,p,q,coat);g.tri(a,q,d,trim);g.tri(q,p,d,trim)
  g.tri([s*.183,.284,.186],[s*.34,.208,.141],[s*(tipX-.032),tipY-.108,.034],inner,[0,.12,1])
  ball(s*.129,-.098,.323,.127,milk)
  for(let j=0;j<3;j++){
   const x=.29+j*.042,y=-.08+.069*j
   g.tri([s*x,y,.26],[s*(x-.057),y-.083,.24],[s*(x+.132),y-.091,.199],coat,[s*.4,.18,.86])
  }
  if(i%3===2){
   // Long cheek fur and a broad pale brow on the keepers.
   g.rod([s*.096,.164,.354],[s*.237,.198,.301],.027,milk,.008)
   g.tri([s*.301,.018,.253],[s*.491,-.096,.177],[s*.241,-.198,.265],milk)
   g.tri([s*.29,-.057,.241],[s*.395,-.235,.176],[s*.151,-.206,.311],milk)
  }else if(i%3===1){
   // The river pilots all bear the double stripe of a second watch.
   for(let j=0;j<2;j++)g.rod([s*.237,-.074+j*.036,.327],[s*.349,-.076+j*.058,.254],.016,trim,.006)
  }else g.jewel(s*.324,-.085,.244,.041,.082,blush)
  for(let j=-1;j<=1;j++)g.rod([s*.21,-.113,.379],[s*.472,-.119+j*.064,.323],.009,ink,.004)
 }
 g.jewel(0,-.067,.438,.059,.071,'#943b52')
 for(const s of [-1,1])g.chain([[0,-.092,.439],[s*.064,-.148,.439],[s*.118,-.12,.445]],.011,ink)
 for(let j=-1;j<=1;j++)g.tri([j*.092-.041,.281,.304],[j*.094,.16+.051*Math.abs(j),.384],[j*.092+.041,.281,.304],trim)
 headdress(g,b,t,tool)
}
function eyes(g,b,t,i){
 for(const s of [-1,1]){
  b.sphere(s*.17,0,.336,.107,ink,4,8)
  g.ring(s*.17,0,.44,.082,.081,i%2?'#75c8bc':'#e3ab60',12)
  g.ring(s*.17,.005,.443,.061,.062,ink,12)
  b.sphere(s*.15,.031,.446,.027,glint,3,6)
  b.sphere(s*.191,-.036,.445,.016,t.light,3,5)
 }
}
function body(g,b,t,i,tool){
 const coat=i%2?t.slate:t.roof
 for(const s of [-1,1]){
  g.spire(.146*s,.073,0,.097,.24,ink,.103)
  b.sphere(.146*s,.122,.064,.131,t.slate,4,8)
  g.spire(.146*s,.198,0,.107,.042,gold,.108,7)
 }
 g.spire(0,.236,0,.34,.53,coat,.214,10)
 g.spire(0,.236,0,.346,.061,gold,.33,10)
 g.spire(0,.484,0,.29,.092,ink,.289,10)
 g.jewel(0,.534,.302,.069,.106,gold)
 for(let j=0;j<3;j++)g.jewel(0,.34+.127*j,.331-.027*j,.022,.037,t.light)
 g.spire(0,.709,0,.321,.104,t.trim,.256,10)
 g.jewel(0,.735,.317,.059,.13,t.light)
 if(i%3===2){
  for(let j=-3;j<=3;j++){
   const a=g.rotate(j*.448)
   a.tri([-.127,.298,.334],[0,.148,.369],[.127,.298,.334],j%2?t.slate:t.roof)
   a.jewel(0,.246,.353,.023,.064,gold)
   a.jewel(0,.697,.303,.061,.126,milk)
  }
 }else if(i%3===1){
  g.rod([.203,.77,.207],[-.241,.333,.262],.042,copper)
  g.box(-.248,.277,.24,.201,.183,.096,ink)
  g.box(-.248,.358,.295,.221,.107,.045,copper)
  g.jewel(-.248,.358,.324,.039,.071,gold)
 }else{
  const c=t.id==='rime'?berry:t.light
  for(const s of [-1,1])g.tri([s*.02,.711,.322],[s*.143,.541,.302],[s*.17,.688,.246],c)
  g.spire(0,.723,0,.327,.051,c,.312,10)
 }
 g.rod([-.22,.674,0],[-.36,.41,.14],.105,coat,.115,7)
 b.sphere(-.362,.423,.152,.127,milk,4,7)
 // The local frame is centered on the palm, including the rounded details.
 const x=-.405,y=.43,z=.271
 instrument(frame(b,x,z,0,y),{sphere:(u,v,w,...args)=>b.sphere(u+x,v+y,w+z,...args)},t,tool)
}
export function dockResident(w,t,n,i){
 const simple=w.b.simple
 const shop=n.id.startsWith('atelier-')
 const tool=shop?trades[i]:dockTools[t.id][i]
 const height=[.97,1.02,1.087,1.021,.987,1.063,1,.961][i]
 const wide=[1,1.1,.97,1.08,1,.97,1.07,1.02][i]
 const root=w.part(n.name,n.x,n.z,(g,b)=>body(g,b,t,i,tool),wide,height,1,.026)
 root.userData.instrument=tool
 const face=w.part(n.name+' · face',0,0,(g,b)=>head(g,b,t,i,simple,tool))
 const lids=w.part(n.name+' · gaze',0,0,(g,b)=>eyes(g,b,t,i))
 face.add(lids);lids.position.y=.061
 const paw=w.part(n.name+' · paw',0,0,(g,b)=>{
  g.rod([0,0,0],[.172,-.234,.129],.107,i%2?t.slate:t.roof,.108,7)
  g.rod([.155,-.202,.108],[.189,-.247,.128],.115,gold,.123,7)
  b.sphere(.199,-.279,.147,.118,milk,4,7)
 })
 const tail=w.part(n.name+' · tail',0,0,g=>{
  const sweep=[.69,.54,.73][i%3],curl=[1.96,3.05,1.46][i%3]
  const p=a=>[-sweep*sin(curl*a),.21*a+.161*(1-cos(PI*a)),-.311*sin(PI*a*.76)]
  for(let j=0;j<7;j++)g.rod(p(j/7),p((j+1)/7),.074,j===6?milk:furs[t.id][(j+i)%2],j===6?.023:.074,6)
  if(i%3===2)g.jewel(...p(.951),.125,.246,milk)
 })
 root.add(face,paw,tail)
 paw.position.set(.19,.687,.012);tail.position.set(0,.36,-.189)
 w.b.disc(n.x,.048,n.z,.434,t.slate,12)
 root.rotation.y=n.x>0?-1.09:1.09
 w.anim.push((time,dt=0,player)=>{
  const dx=(player?.x??0)-n.x,dz=(player?.z??18.5)-n.z
  const d=dx*dx+dz*dz
  root.visible=d<(simple?24*24:35*35)
  if(!root.visible)return
  const u=time*(2.1+.12*(i%3))+i*1.77,at=d>64||d<.02?(n.x>0?-1.09:1.09):Math.atan2(dx,dz)
  const turn=wrap(at-root.rotation.y)
  root.rotation.y+=turn*(1-Math.exp(-Math.min(.1,dt)*6.4))
  face.position.y=1.113+.024*sin(u)
  const lift=d<37?Math.min(.29,(player?.mount?1.18:.34)/Math.max(.75,Math.sqrt(d))):0
  face.rotation.x+=(.049*cos(u)-lift-face.rotation.x)*Math.min(1,dt*9)
  face.rotation.y=Math.min(.47,Math.max(-.47,turn))
  face.rotation.z=.059*sin(u*.52)
  lids.position.x=Math.max(-.017,Math.min(.017,turn*.053))
  lids.scale.y=Math.max(.04,Math.min(1,Math.abs((time+i*1.81)%4.52-2.74)/.12))
  const wave=d<37&&d>3&&sin(u*.45)>.3
  paw.rotation.z+=((wave?1.65+.33*sin(4*u):.079*cos(u))-paw.rotation.z)*Math.min(1,dt*7)
  tail.rotation.y=.58*sin(u*.73);tail.rotation.z=.19*cos(u*.79)
 })
}
