// Dockside residents use jointed, locally batched parts. No imported model,
// physics body or pathfinding obstacle is created for a conversation.
const {PI,cos,sin}=Math
const ink='#142237',milk='#fff0d5',blush='#f49a98',gold='#f1b85d',glint=[1.27,1.31,1.52]
const wrap=a=>Math.atan2(sin(a),cos(a))
const furs={
 rime:['#b7dbe4','#466aa3','#ffe2cb'],cinder:['#e1794b','#71424d','#ffbb81'],
 falls:['#e5a449','#74523d','#f1c394'],solar:['#e6c18d','#5f5d74','#f9e2bf'],
 orbit:['#856bb1','#403969','#b497e0']
}
function head(g,b,t,i,simple){
 const [fur,stripe,inner]=furs[t.id]
 const coat=i%2?stripe:fur,trim=i%2?fur:stripe
 const ball=(x,y,z,r,c)=>b.sphere(x,y,z,r,c,simple?4:6,simple?8:11)
 ball(0,0,0,.412,coat)
 for(const s of [-1,1]){
  // Triangular ears with a padded inner plane on each side of the brow.
  const a=[s*.116,.29,.19],p=[s*.386,.11,.136],q=[s*.385,.593,-.051],d=[s*.219,.203,-.205]
  g.tri(a,p,q,coat);g.tri(a,q,d,trim);g.tri(q,p,d,trim)
  g.tri([s*.183,.284,.186],[s*.34,.208,.141],[s*.359,.487,.034],inner,[0,.12,1])
  ball(s*.129,-.098,.323,.127,milk)
  // A dark rim, a coloured iris and two different glints keep the
  // shopkeepers readable from an overhead camera.
  ball(s*.17,.061,.336,.107,ink)
  g.ring(s*.17,.061,.44,.082,.081,i%2?'#75c8bc':'#e3ab60',12)
  g.ring(s*.17,.066,.443,.061,.062,ink,12)
  for(let j=0;j<3;j++){
   const x=.29+j*.042,y=-.08+.069*j
   g.tri([s*x,y,.26],[s*(x-.057),y-.083,.24],[s*(x+.132),y-.091,.199],coat,[s*.4,.18,.86])
  }
  ball(s*.15,.092,.446,.027,glint)
  ball(s*.191,.025,.445,.016,t.light)
  const r=i%2?.097:.114
  g.ring(s*.17,.061,.427,r,.011,i%2?gold:trim,12)
  g.jewel(s*.324,-.085,.244,.041,.082,blush)
  for(let j=-1;j<=1;j++)g.rod([s*.21,-.113,.379],[s*.472,-.119+j*.064,.323],.009,ink,.004)
 }
 g.jewel(0,-.067,.438,.059,.071,'#943b52')
 for(const s of [-1,1])g.chain([[0,-.092,.439],[s*.064,-.148,.439],[s*.118,-.12,.445]],.011,ink)
 for(let j=-1;j<=1;j++)g.tri([j*.092-.041,.281,.304],[j*.094,.16+.051*Math.abs(j),.384],[j*.092+.041,.281,.304],trim)
 if(i%2){
  g.spire(0,.313,0,.344,.075,gold,.36,12)
  for(let j=0;j<6;j++)g.rotate(j*PI/3).jewel(0,.397,.346,.084,j===0?.274:.18,t.light,4)
 }else{
  g.spire(0,.291,0,.32,.083,t.roof,.35,14)
  g.jewel(0,.358,.328,.083,.186,t.light)
  g.rod([-.091,.339,-.11],[-.22,.652,-.197],.079,t.light,.012,5)
 }
}
function body(g,b,t,i){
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
 g.rod([-.22,.674,0],[-.36,.41,.14],.105,coat,.115,7)
 b.sphere(-.362,.423,.152,.127,milk,4,7)
 // Navigator carries a folio, the trader wears a hip purse.
 if(i%2){
  g.box(-.36,.278,.164,.243,.212,.144,ink)
  g.jewel(-.36,.411,.242,.054,.072,gold)
 }else{
  g.box(-.302,.429,.208,.304,.363,.108,t.trim)
  g.box(-.302,.441,.263,.26,.324,.039,milk)
  g.ring(-.302,.592,.291,.087,.024,t.roof,6)
 }
}
export function dockResident(w,t,n,i){
 const simple=w.b.simple
 const root=w.part(n.name,n.x,n.z,(g,b)=>body(g,b,t,i),1,1,1,.026)
 const face=w.part(n.name+' · face',0,0,(g,b)=>head(g,b,t,i,simple))
 const paw=w.part(n.name+' · paw',0,0,(g,b)=>{
  g.rod([0,0,0],[.172,-.234,.129],.107,i%2?t.slate:t.roof,.108,7)
  g.rod([.155,-.202,.108],[.189,-.247,.128],.115,gold,.123,7)
  b.sphere(.199,-.279,.147,.118,milk,4,7)
 })
 const tail=w.part(n.name+' · tail',0,0,g=>{
  const p=a=>[-.57*sin(2.16*a),.21*a+.161*(1-cos(PI*a)),-.311*sin(PI*a*.76)]
  for(let j=0;j<7;j++)g.rod(p(j/7),p((j+1)/7),.074,j===6?milk:furs[t.id][(j+i)%2],j===6?.023:.074,6)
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
  const u=time*2.1+i*1.77,at=d>64||d<.02?(n.x>0?-1.09:1.09):Math.atan2(dx,dz)
  const turn=wrap(at-root.rotation.y)
  root.rotation.y+=turn*(1-Math.exp(-Math.min(.1,dt)*6.4))
  face.position.y=1.113+.024*sin(u)
  face.rotation.set(.049*cos(u),Math.min(.47,Math.max(-.47,turn)),.059*sin(u*.52))
  const wave=d<37&&d>3&&sin(u*.45)>.3
  paw.rotation.z+=((wave?1.65+.33*sin(4*u):.079*cos(u))-paw.rotation.z)*Math.min(1,dt*7)
  tail.rotation.y=.58*sin(u*.73);tail.rotation.z=.19*cos(u*.79)
 })
}
