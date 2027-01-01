// Bellspire's west stair. The pits below the registry use actual cut-outs
// in the floor. Their water and each relay reflect the local player's save.
import {pressure,routing,bellScenery,restored} from '../bellspire.js'
import {lantern} from './honeybell/village.js'
import {rosette} from './detail.js'

const {sin,cos,PI}=Math,tau=2*PI
const ink='#17223b',teal='#2a777a',slate='#42506e',jade='#3a9b9c',cream='#ece4c9'
const burgundy='#843852',wood='#785042',copper='#b06656',gold='#d89c5a',ivory='#ffe0a6'
const warm=[1.58,1.04,.4],cool=[.34,1.36,1.46],rose=[1.57,.3,.56]
const both=[-1,1]
function deck(w){
 const {f,id}=w,high=id==='lanterncrown',wet=id==='registry'
 const palette=high?['#7269a5','#675c94']:wet?['#406577','#416b77']:['#68414d','#5b3b49']
 const pits=bellScenery[id].filter(a=>a[0]==='canal')
 for(let z=-22;z<20;z++){
  const spans=pits.filter(a=>Math.abs(z+.5-a[2])<a[4]/2).map(a=>[a[1]-a[3]/2,a[1]+a[3]/2])
  let start=-23.5
  for(const [end,next] of [...spans,[23.5]]){
   for(let x=start;x<end;x+=4){
    const width=Math.min(4,end-x)
    if(width>.01)f.box(x+width/2,-.02,z+.5,width-.015,.023,.981,palette[(z+22+Math.floor((x+24)/4))%2])
   }
   start=next
  }
 }
 f.box(0,-2.68,-1,48,.39,43,ink)
 for(const s of both){
  f.box(s*1.85,.004,-1,.067,.01,42,gold)
  const wall=f.at(23.8*s,-1,-s*PI/2)
  wall.box(0,-2,0,43,high?2.8:12,1,high?cream:slate)
  for(let i=-4;i<=4;i++){
   const a=wall.at(i*4.68,.55)
   if(!high){
    a.facing(0,.44,0,4.24,9,.1,ink)
    a.ring(0,6,.09,1.89,.11,wet?jade:copper,20)
    for(let j=-1;j<=1;j++){
     const h=5.35-1.61*Math.abs(j)
     a.facing(j,1,.11,.69,h,.08,wet?teal:burgundy)
     a.facing(j,1.24,.17,.18,h-.42,.08,wet?cool:warm)
    }
    a.box(2.3,0,0,.5,9.9,.4,wet?jade:copper)
    for(const k of both)a.rod([2.3*k,6,.2],[0,9.1,.2],.15,gold)
   }
   lantern(a,0,1.19,.14,1.34)
  }
  f.box(12.42*s,-.1,20.42,21.45,1,.64,slate)
  lantern(f,s*2.43,1.28,20.25,1.3)
 }
 f.box(0,-1,-22.66,48,high?2:13,1.12,high?cream:ink)
 if(!high){
  ribs(w,wet)
  if(wet)dryingLine(w)
  else feeds(w)
  for(let j=-5;j<=5;j++){
   const a=f.at(j*4.2,-21.97)
   for(let i=0;i<5;i++)a.facing(0,.12+i*2.11,0,4.05,2,.14,i%2?slate:wet?teal:burgundy)
   a.box(1.96,0,.11,.4,11,.45,wet?jade:copper)
   a.ring(0,8.27,.35,1.54,.16,gold,16)
   a.ring(0,8.27,.36,1.23,1.23,ink,16)
   a.jewel(0,8.27,.46,.61,2.24,wet?cool:warm)
  }
 }
 rosette(f.at(0,18),1.78,[gold,ivory,cool],0,.035)
}
// A split vault leaves a clear view of the player's path from above.
// Broken clothes lines in the archive contrast with pressure feeds in the works.
function ribs(w,wet){
 const {f}=w
 for(const s of both)for(let i=0;i<5;i++){
  const z=13-i*7.5
  const g=f.at(0,z)
  for(let b=0;b<2;b++){
   const path=[]
   for(let j=0;j<10;j++){
    const a=.125*j
    path.push([s*(11+11.86*cos(a)),5.11+(8.64-b*1.11)*sin(a),0])
   }
   g.chain(path,b?.101:.23,b?gold:wet?teal:copper,6)
  }
  const x=s*16.1
  g.rod([x,11.85,0],[x,7.91,0],.041,gold)
  g.ring(x,7.34,0,.92,.105,gold,14)
  g.jewel(x,7.33,0,.42,1.2,wet?cool:warm,6)
 }
}
function dryingLine(w){
 const papers=w.part('Unclaimed notices',0,-9,g=>{
  const point=x=>[x,.02*x*x,0]
  for(let i=-11;i<11;i++){
   const x=i*1.65
   g.rod(point(x),point(x+1.65),.031,wood)
   if(i%3===0)continue
   const y=.02*x*x
   g.rod([x,y,0],[x,y-.35,0],.018,ivory)
   g.box(x,y-1.32,0,.78,.97,.044,i%2?cream:ivory)
   for(let j=0;j<3;j++)g.facing(x,y-.61-.115*j,.04,.51,.035,.015,wood)
   g.ring(x+.12,y-1.13,.045,.101,.101,burgundy)
  }
 },1,1,1,6.47,0,false)
 w.anim.push(t=>{papers.rotation.x=.085*sin(t*.87)})
 for(let i=0;i<47;i++){
  const a=i*2.47,x=sin(a)*(1.48+4*w.rng()),z=-12+cos(a)*2.5
  const page=w.f.at(x,z,a)
  page.box(0,.011+i*.00031,0,.73,.006,.51,i%3?cream:ivory)
 }
}
function feeds(w){
 const {f}=w
 for(const s of both){
  for(let j=0;j<3;j++){
   const route=[[s*(4.65+.33*j),.015,-17],[s*(4.65+.33*j),.015,-12.5],[s*(11.8+.33*j),.015,-8.24],[s*(11.8+.33*j),.015,1.89],[s*9.84,.015,5.88]]
   f.chain(route,.052,j===1?warm:copper,4)
  }
 }
 rosette(f.at(0,-9),3.95,[copper,gold,ivory],0,.032)
}
function canal(w,x,z,width,d){
 const g=w.f.at(x,z)
 for(const [a,b,angle] of [[width,d,0],[d,width,PI/2]]){
  for(const s of both){
   const edge=g.rotate(angle+(s===1?0:PI))
   edge.box(0,-2.34,b/2,a,2.45,.12,ink)
   edge.box(0,.1,b/2,a,.047,.17,gold)
   for(let j=-1;j<=1;j++){
    edge.box(.43*j*a,-2.33,b/2-.1,.14,2.71,.21,wood)
    edge.jewel(.43*j*a,.41,b/2-.1,.09,.32,cool)
   }
   edge.rod([-.44*a,.38,b/2],[.44*a,.38,b/2],.047,teal)
  }
 }
 for(let i=0;i<6;i++)g.box(0,-2.23,d/2-.39*i-.3,2,2.18-.345*i,.392,slate)
 for(let i=0;i<6;i++){
  const box=g.at(sin(i*7)*width*.32,-d*.22+.5*cos(i*4.5),i)
  box.box(0,-2.28,0,1.01,.23,.81,wood)
  box.box(0,-2.05,0,.84,.024,.58,ivory)
 }
 const surface=w.part('Flood line',x,z,f=>{
  f.box(0,-.026,0,width-.08,.023,d-.08,'#16788a')
  for(let i=0;i<(w.b.simple?22:53);i++){
   const u=w.rng()-.5,v=w.rng()-.5
   f.box(u*(width-1.52),.005,v*(d-.46),.22+w.rng()*1.18,.01,.026+i%3*.02,i%7?'#4ca8b3':cool)
  }
 },1,1,1,-.086,0,false)
 w.anim.push((t,dt,p)=>{surface.position.y=(p&&(restored(p)||routing(p)==='homes')?-1.85:-.1)+.047*sin(1.4*t+x)})
}
function archives(g,k,width){
 g.box(0,0,0,width,.25,1.4,ink)
 if(k==='laundry'){
  for(const s of both)g.box(s*2.3,.22,0,.15,3.71,.16,wood)
  g.rod([-2.33,3.57,0],[2.33,3.57,0],.04,ivory)
  for(let i=-2;i<=2;i++){
   const h=i===0?1.28:i%2?2.24:1.67
   g.box(i*.83,3.58-h,0,.79,h,.046,i===0?warm:i%2?cream:'#80c0c5')
   g.box(i*.83,3.65-h,.041,.79,.059,.029,i%2?burgundy:teal)
   for(const s of both)g.box(i*.83+s*.28,3.44,.044,.044,.24,.066,wood)
  }
  return
 }
 const rack=k==='plates'
 g.box(0,.24,0,width,3.56,1.4,rack?teal:wood)
 for(let j=0;j<5;j++)for(let i=0;i<width;i++){
  const x=i-width/2+.5,y=.41+.63*j
  g.facing(x,y,.73,.93,.58,.074,rack?ink:burgundy)
  g.facing(x,y+.14,.81,.72,.28,.074,rack?(i===2&&j===2?warm:gold):cream)
  g.facing(x,y+.23,.87,.29,.08,.041,ink)
 }
 g.box(0,3.77,0,width+.2,.21,1.51,gold)
}
function press(w,g,x,z){
 for(const s of both){
  g.box(1.8*s,0,0,.46,4,.68,wood)
  g.rod([s*1.78,2.9,0],[s*.61,4,0],.17,copper)
  lantern(g,1.78*s,2.02,.52,1.5)
 }
 g.box(0,3.86,0,4.7,.37,.91,ink)
 g.box(0,.57,0,4.79,.71,2.9,wood)
 g.box(0,1.29,.76,2.46,.043,1.29,cream)
 for(let i=-2;i<=2;i++)g.box(0,1.34,.77+.19*i,1.64+.18*sin(i),.01,.059,slate)
 const ram=w.part('Registry press',x,z,q=>{
  q.box(0,0,0,2.68,.42,1.96,gold)
  q.spire(0,.42,0,.21,2.86,ink,.21,12)
  for(let j=0;j<9;j++)q.spire(0,.54+j*.29,0,.27,.114,gold,.27,12)
  q.rod([-1.44,3.32,0],[1.44,3.32,0],.078,copper)
 },1,1,1,2.4)
 w.anim.push((t,dt,p)=>{ram.position.y=p?.catalog?.['bell:print']?1.35:2.4})
}
function pump(w,x,z,width){
 const g=w.f.at(x,z),r=width*.42
 g.spire(0,0,0,r,3.6,ink,r,14)
 for(let i=0;i<4;i++)g.spire(0,i*1.13,0,r+.11,.19,copper,r+.11,14)
 for(let i=0;i<10;i++)g.rotate(tau*i/10).box(0,.31,r,.12,2.93,.1,i%2?gold:warm)
 const piston=w.part('Hydraulic ram',x,z,q=>{
  q.spire(0,0,0,r*.61,3.35,slate,r*.61,12)
  q.spire(0,3,0,r*.94,.52,copper,r*.85,12)
  q.spire(0,3.52,0,r*.84,.11,warm,r*.78,12)
  q.spire(0,3.63,0,r*.78,.68,ink,.14,12)
 },1,1,1,1.5)
 w.anim.push((t,dt,p)=>{piston.position.y=1.67+.78*cos(t*1.38+x)*(p?.catalog?.['bell:balance']?.18:1)})
}
function valve(w,g,x,z){
 const key=x<0?'west':x>0?'east':'middle',marks=x<0?2:x>0?4:3
 g.box(0,0,0,2.82,1.74,1.55,ink)
 for(const s of both)g.box(s*1.24,.09,.81,.18,1.53,.12,copper)
 g.box(0,1.62,0,2.96,.12,1.66,gold)
 g.box(0,0,0,2.96,.11,1.69,copper)
 for(let i=0;i<marks;i++)g.facing(.45*(i-(marks-1)/2),.31,.79,.32,.42,.04,warm)
 const wheel=w.part('Valve · '+key,x,z+.85,q=>{
  q.ring(0,0,0,1.02,.19,copper,24)
  for(let j=0;j<6;j++)q.rod([0,0,0],[.88*sin(j*PI/3),.88*cos(j*PI/3),0],.062,gold)
  q.jewel(0,.93,.1,.137,.41,cool)
 },1,1,1,1.96)
 const light=w.part('Valve light · '+key,x,z,q=>rosette(q,1.77,[cool,ivory,gold],0,.036),1,1,1,0,0,false)
 w.anim.push((t,dt,p)=>{
  light.visible=!!p?.catalog?.['bell:'+key]
  wheel.rotation.z=light.visible?-PI/2:0
 })
}
function gauge(w,g,x,z){
 g.box(0,0,0,7.7,4.03,3,slate)
 g.ring(0,4,1.56,3.84,3.84,ink,48)
 g.ring(0,4,1.61,3.8,.23,copper,48)
 for(let j=0;j<=9;j++){
  const a=j*PI/9
  g.jewel(-3.22*cos(a),4+3.22*sin(a),1.73,j===6?.36:.19,j===6?.83:.46,j===6?cool:j>6?rose:gold)
 }
 const dial=w.part('Head pressure',x,z+1.8,q=>{
  q.rod([0,0,0],[-3,0,0],.12,warm,.025)
  q.ring(0,0,.1,.44,.44,gold,14)
 },1,1,1,4)
 w.anim.push((t,dt,p)=>{dial.rotation.z=p?-PI*pressure(p)/9:0})
}
function crown(w){
 const {f}=w
 rosette(f.at(0,-7),10.23,[ivory,teal,gold],0,.036)
 for(let j=0;j<28;j++){
  const angle=tau*j/28
  const tower=f.rotate(angle).at(0,32+6*cos(j*7.32))
  const h=7+3.1*sin(j*2.22)
  tower.spire(0,-14,0,2.1,h+6,slate,1.6,8)
  tower.spire(0,h-8,0,1.93,4.14,j%3?ink:burgundy,.11,8)
  tower.jewel(0,h-3.79,0,.21,1.16,warm)
 }
 const prism=w.part('The held hour',0,-7,g=>{
  g.jewel(0,0,0,1.94,5.33,cool,8)
  for(let i=0;i<8;i++){
   const a=g.rotate(PI*i/4)
   a.rod([0,0,2],[0,2.72,0],.043,gold)
   a.rod([0,0,2],[0,-2.72,0],.043,gold)
   a.jewel(0,0,2,.26,.77,warm)
  }
 },1,1,1,5)
 const beam=w.part('Pilot lamp',0,-7,g=>{
  for(const s of both)for(let i=-1;i<=1;i++)
   g.rod([s*1.41,.1,i*.16],[s*32,.7,i*1.4],.069,i?ivory:warm,.036,6)
 },1,1,1,5,0,false)
 w.anim.push((t,dt,p)=>{
  prism.rotation.y=t*.27
  prism.position.y=5+.29*sin(t)
  beam.rotation.y=-t*.32
  beam.position.y=prism.position.y
  beam.visible=!!(p&&routing(p))
  beam.scale.x=p&&!restored(p)&&routing(p)==='homes'?.21:1
 })
}
function relay(w,g,x,z){
 const key=x<0?'homes':'pilots'
 g.spire(0,0,0,2,.58,slate,1.62,12)
 g.spire(0,.58,0,1.62,1.1,x<0?teal:burgundy,.7,12)
 g.spire(0,1.68,0,.7,.27,ivory,1.06,12)
 g.ring(0,2.56,0,1.47,.11,gold,24)
 if(x<0){
  g.box(0,2.04,0,1.25,.87,.71,cream)
  g.tri([-.86,2.89,.45],[0,3.57,.45],[.86,2.89,.45],teal)
  g.box(.17,2.05,.37,.32,.61,.09,ink)
 }else{
  g.spire(0,2.04,0,.52,.35,wood,.89,8)
  g.tri([-.68,2.51,0],[0,3.56,0],[0,2.51,0],cream)
  g.tri([.09,2.52,0],[.09,3.43,0],[.79,2.52,0],warm)
 }
 const signal=w.part('Relay · '+key,x,z,q=>{
  rosette(q,3.2,[warm,cool,gold],0,.053)
  for(let i=0;i<10;i++)q.rotate(i*tau/10).jewel(0,3.2+sin(i*8),1.8,.063,.59,cool)
 },1,1,1,0,0,false)
 w.anim.push((t,dt,p)=>{signal.visible=!!p&&routing(p)===key;signal.rotation.y=.41*t})
}
export function westWing(w,{arch,driveWheel}){
 const {id,f}=w
 if(id!=='gearhall')deck(w)
 if(id==='lanterncrown'){
  crown(w)
  for(const s of both)for(let i=0;i<6;i++){
   const g=f.at(s*22.71,17-i*7.22)
   g.spire(0,0,0,.51,2.16,slate,.36,6)
   g.jewel(0,2.25,0,.46,1.22,warm)
   if(i<5)for(let j=0;j<5;j++){
    const h=n=>[0,1.96-.21*n*(5-n),-n*1.444]
    g.rod(h(j),h(j+1),.045,gold)
   }
  }
 }
 if(id==='tideworks')for(const s of both){
  driveWheel(w,s*9,-21.17,4.21,5.91)
  driveWheel(w,s*16,-21.07,2.41,7.93)
 }
 for(const [kind,x,z,width,d] of bellScenery[id]){
  const g=f.at(x,z)
  switch(kind){
   case 'canal':canal(w,x,z,width,d);break
   case 'files':case 'laundry':case 'plates':archives(g,kind,width);break
   case 'press':press(w,g,x,z);break
   case 'pump':pump(w,x,z,width);break
   case 'valve':valve(w,g,x,z);break
   case 'meter':gauge(w,g,x,z);break
   case 'relay':relay(w,g,x,z);break
   case 'buttress':
    g.spire(0,0,0,1.5,5.66,cream,1,10)
    for(const h of [.25,1.04,4.66,5.39])g.spire(0,h,0,1.56-h*.077,.21,gold,1.56-h*.077,10)
    for(let i=0;i<8;i++){
     const a=g.rotate(i*PI/4)
     a.rod([0,1.21,1.36],[0,4.64,1.08],.09,slate)
     a.jewel(0,3.07,1.31,.16,1.1,cool)
    }
    g.spire(0,5.66,0,1.42,.41,gold,1.23,10)
    g.spire(0,6.07,0,1.22,3.32,ink,.053,10)
    g.jewel(0,9.5,0,.16,.86,warm);break
   case 'prism':
    g.spire(0,0,0,2.98,1.03,ink,2.6,20)
    g.spire(0,1.03,0,2.61,.23,gold,2.74,20)
    g.spire(0,1.26,0,2.71,.41,jade,.5,20)
    for(const s of both)g.rotate(s*PI/5).ring(0,5,0,3.5,.12,gold,48)
    break
   case 'weststair':case 'lift':{
    const lift=kind==='lift',h=lift?4:2.46
    arch(g,1.66,h)
    g.box(0,0,-.4,3.36,h,1,ink)
    g.ring(0,h,.13,1.66,1.66,ink,24)
    if(lift){
     for(let i=-3;i<=3;i++)g.box(.43*i,0,.24,.087,h,.14,gold)
     for(const s of both)g.box(1.66*s,0,-.3,.11,12,.11,copper)
    }else for(let i=0;i<6;i++)g.box(0,.18*i,1.48-.214*i,3.27,.18,.214,i%2?teal:jade)
    g.jewel(0,h+.65,.33,.25,.97,cool)
    break
   }
  }
 }
}
