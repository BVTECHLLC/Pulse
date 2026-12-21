import {phase} from '../frontier-houses.js'
import {themes} from './frontiers.js'
import {dockResident} from './frontier-folk.js'
import {rosette} from './detail.js'
import {lantern} from './honeybell/village.js'

const {sin,cos,PI}=Math,tau=2*PI
const brass='#bd7544',gold='#fac15d',paper='#ffe9bc',oak='#914b3d',bark='#60373a',ink='#192640'
const honey=[1.51,.88,.36],fire=[1.71,.38,.16],ice=[.51,1.52,1.67]
const plank=['#754637','#804d3d','#935744','#8d5039']
const warm=['#f3b157','#cd4a49','#32ab92','#798fce','#eb9db3']
function bottle(g,x,y,z,c){
 g.spire(x,y,z,.105,.19,c,.117,7)
 g.spire(x,y+.19,z,.117,.074,c,.052,7)
 g.spire(x,y+.264,z,.052,.09,gold,.061)
 g.jewel(x+.04,y+.164,z+.105,.03,.071,paper)
}
function flower(g,x,y,z,c){
 g.spire(x,y,z,.108,.21,oak,.167)
 g.spire(x,y+.2,z,.18,.05,gold,.18)
 for(let j=0;j<5;j++){
  const v=g.at(x,z,j*1.26)
  v.rod([0,y+.21,0],[0,y+.41+.13*sin(j*3),.185],.079,j%2?'#57a96b':'#90bf58',.012,6)
 }
 g.jewel(x,y+.49,z,.086,.194,c,5)
}
function window(g,t,h){
 const id=h.port
 g.halo(0,3,.22,2.18,t.light.map(v=>v*.43))
 // Town skylines appear through copper-rimmed rose windows.
 g.ring(0,3,0,1.84,1.84,t.slate,28)
 g.ring(0,3,.02,1.64,1.64,t.roof,28)
 for(let j=0;j<31;j++){
  const m=(j*7+h.index)%31/22,a=j*2.391
  g.jewel(m*sin(a),3+m*cos(a),.079,.034,.088,j%4?t.light:honey,4)
 }
 for(let j=0;j<4;j++){
  const a=j*PI/2
  g.rod([0,3,.117],[sin(a)*1.75,3+cos(a)*1.75,.117],.041,gold)
 }
 // A copper starburst set into the stone around each rose window.
 for(let j=0;j<24;j++){
  const a=j*tau/24
  const pt=(v,r)=>[r*sin(a+v),3+r*cos(a+v),.159]
  g.tri(pt(-.092,1.721),pt(0,j%2?1.84:1.99),pt(.092,1.721),j%2?brass:gold,[0,0,1])
  if(j%2===0)g.jewel(...pt(0,1.679),.051,.126,t.light,4)
 }
 g.ring(0,3,.133,1.73,.089,gold,28)
 g.ring(0,3,.144,1.57,.027,t.light,28)
 if(id==='rime'){
  for(let j=-3;j<=3;j++){
   const x=j*.411,y=3+Math.sqrt(2.43-x*x)
   g.spire(x,y,.183,.152,-.57-.27*cos(j+h.index),t.trim,0,5)
  }
  for(let k=0;k<6;k++){
   const a=k*PI/3
   g.rod([0,3,.221],[sin(a)*.87,3+cos(a)*.87,.221],.063,t.light)
   g.jewel(sin(a)*.93,3+cos(a)*.93,.221,.129,.291,paper,4)
  }
 }else if(id==='cinder'){
  for(let j=-5;j<=5;j++){
   const x=j*.228,y=3-Math.sqrt(2.32-x*x)
   g.spire(x,y,.21,.14,(1.7-.23*Math.abs(j))*(1+.28*sin(j+h.index)),j%2?fire:honey,0,6)
  }
  for(let s of [-1,1]){
   g.chain([[s*2.39,.24,.26],[s*2.39,4.42,.26],[s*2.11,4.74,.26],[s*1.4,4.74,.26]],.123,brass,7)
   for(let j=0;j<3;j++)g.spire(s*2.39,1+j*1.3,.26,.172,.14,gold,.172,7)
  }
 }else if(id==='falls'){
  for(let j=0;j<17;j++){
   const a=(j-8)*PI/16,x=1.723*sin(a),y=3+1.71*cos(a)
   const m=g.at(x,.235,j)
   m.rod([0,y,0],[.13,y-.45-.34*sin(j*2.4),.14],.177,j%2?t.roof:t.trim,.018,6)
   if(j%3===0)m.jewel(0,y-.54,.126,.098,.29,honey,4)
  }
  for(let j=-3;j<=3;j++)g.rod([j*.29,3.69,.174],[j*.29+.071,2.31,.174],.053,ice)
 }else if(id==='solar'){
  for(let j=0;j<16;j++){
   const a=j*PI/8,pt=(k,r)=>[sin(a+k)*r,3+cos(a+k)*r,.2]
   g.tri(pt(-.136,.72),pt(0,j%2?1.3:1.52),pt(.136,.72),j%2?honey:gold)
  }
  g.ring(0,3,.212,.674,.674,honey,20)
 }else{
  for(let j=0;j<3;j++){
   const a=(j+h.index)*2.43,r=.52+.436*j
   g.ring(0,3,.221,r,.036,gold,28)
   g.jewel(r*sin(a),3+r*cos(a),.237,.166,.351,j===0?ice:paper)
  }
  g.jewel(0,3,.243,.289,.59,t.light,10)
 }
}
function shell(w,t,h){
 const {f,b}=w, tower=h.index>=4
 f.box(0,-.56,0,11.79,.534,9.36,ink)
 for(let i=0;i<16;i++)for(let k=0;k<5;k++){
  const x=(k-2)*2.31,z=(i-7.5)*.58
  const paint=tower?(i+k+h.index)%2?t.slate:t.roof:plank[(i*7+k*3+h.index)%4]
  f.box(x,-.036,z,2.287,.046,.561,paint)
 }
 f.box(0,-.03,-4.76,11.8,5.42,.32,t.wall)
 for(const y of [.32,1.1,4.97])f.box(0,y,-4.45,11.92,.21,.39,t.slate)
 for(const s of [-1,1]){
  // Brass tracks connect the shelves, teaching stations and entry.
  f.box(s*5.19,.012,0,.06,.006,8.94,gold)
  f.box(s*3.27,.013,4.11,3.84,.006,.061,gold)
  for(let j=-5;j<=5;j++){
   const u=s*4.98,v=.69*j
   f.quad([u,.021,v-.17],[u-.12,.021,v],[u,.021,v+.17],[u+.12,.021,v],j%2?h.hue:gold,[0,1,0])
  }
  f.box(s*5.64,0,0,.27,1.01,9.35,t.slate)
  f.box(s*5.64,1.015,0,.32,.099,9.35,gold)
  for(let j=0;j<4;j++){
   const z=j*2.83-4.28,H=1.42+(3-j)**2*.435
   f.spire(s*5.61,.068,z,.176,H,t.roof,.16)
   f.spire(s*5.61,H,z,.218,.061,gold,.22)
   lantern(f,s*5.61,H+.37,z,1.37)
  }
  if(tower){
   const g=f.at(s*5.31,-4.09,-s*.78)
   g.box(0,0,0,1.6,5.26,.32,t.slate)
   g.spire(0,.02,.22,.279,5.31,t.trim,.197)
   g.spire(0,5.31,.22,.37,.11,gold,.37)
  }
  f.box(s*3.49,0,4.51,4.68,.194,.23,t.slate)
  f.box(s*3.49,.19,4.51,4.72,.076,.25,gold)
  const g=f.at(s*3.62,-3.95)
  g.box(0,.01,0,2.61,3.43,.4,bark)
  for(const x of [-1.26,1.26])g.box(x,0,.12,.17,3.58,.6,t.slate)
  for(let row=0;row<5;row++){
   const y=.31+row*.733
   g.box(0,y,.11,2.76,.103,.74,row===4?gold:oak)
   if(row===4)break
   for(let j=0;j<6;j++){
    const x=(j-2.5)*.373,r=(row*3+j*4+h.index)%warm.length
    if(h.index===2||h.index===0&&j%2)flower(g,x,y+.114,.33,warm[r])
    else if([5,6].includes(h.index)){
     const H=.37+.18*sin(j+h.index+row)
     g.box(x,y+.115,.33,.33,H,.24,warm[r])
     g.box(x,y+.115+H*.66,.461,.27,.056,.035,gold)
    }else if(j%2===1&&h.index!==3)g.jewel(x,y+.315,.328,.129,.423,j===3?t.light:warm[r],5)
    else bottle(g,x,y+.117,.33,j%4?warm[r]:t.light)
   }
  }
  for(let j=0;j<8;j++){
   const x=s*(2.28+j*.413),y=4.69-.38*sin(j*PI/7)
   f.box(x,y,-4.01,.397,.481,.93,j%2?h.hue:t.slate)
   f.tri([x-.19,y,-3.54],[x,y-.29,-3.54],[x+.19,y,-3.54],j%2?paper:h.hue)
  }
  lantern(f,s*1.88,2.87,-3.63,1.74)
 }
 window(f.at(0,-4.23),t,h)
 const x=h.resident.x,z=-1.72
 f.box(x,.015,z,2.19,.714,.64,t.slate)
 f.box(x,.063,z+.325,1.92,.61,.031,h.hue)
 f.box(x,.71,z,2.33,.089,.79,gold)
 f.box(x,.793,z,2.36,.061,.81,oak)
 f.ring(x,.39,z+.361,.28,.056,gold,10)
 f.jewel(x,.392,z+.379,.146,.35,t.light,5)
 bottle(f,x+.83,.86,z,t.light)
 f.box(x-.76,.86,z,.48,.075,.39,h.hue)
 f.box(x-.76,.932,z,.45,.027,.36,paper)
 for(const q of Object.values(h.stations)){
  b.disc(q.center,.013,q.z,1.23,t.slate,24)
  b.disc(q.center,.017,q.z,1.16,gold,24)
  b.disc(q.center,.021,q.z,1.11,t.roof,24)
  for(let j=0;j<12;j++){
   const ray=f.at(q.center,q.z,PI*j/6)
   ray.tri([-.12,.025,.88],[.12,.025,.88],[0,.025,1.09],j%3===0?h.hue:paper,[0,1,0])
  }
 }
 b.disc(0,.016,1.03,2.11,t.slate,36)
 b.disc(0,.02,1.03,2.044,gold,36)
 b.disc(0,.023,1.03,1.977,t.roof,36)
 b.disc(0,.026,1.03,1.872,h.hue,36)
 rosette(f.rotate(h.index*PI/16).at(-1.03*sin(h.index*PI/16),1.03*cos(h.index*PI/16)),1.79,[t.slate,paper,gold],0,.041)
 f.box(0,.034,3.838,2.09,.011,1.09,t.slate)
 for(const s of [-1,1]){
  f.rod([s*.411,.069,3.61],[0,.069,4],.066,honey)
  f.jewel(s*.86,.079,3.87,.092,.226,t.light)
 }
 w.flush(b,h.name+' · great room')
}
function station(g,q,t,h){
 const name=q.name
 // Each object is anchored at its matching navigation solid.
 if(name==='Kiln'||name==='Oven'){
  g.box(0,0,0,1.51,1.14,1.22,t.slate)
  g.spire(0,1.14,0,.82,.42,brass,.32,8)
  g.spire(0,1.56,0,.32,.51,t.slate,.32)
  g.spire(0,2.07,0,.37,.13,gold,.37)
  g.halo(0,.55,.71,1.28)
  g.ring(0,.55,.626,.46,.46,ink,14)
  for(let j=-2;j<=2;j++)g.spire(j*.126,.37,.64,.094,.45-.105*Math.abs(j),j%2?honey:fire,0,6)
  if(name==='Oven')for(let j=-1;j<=1;j++)g.jewel(j*.338,1.23,.45,.178,.247,gold)
  return
 }
 if(name==='Rain barrel'||name==='Dye bath'){
  g.spire(0,.05,0,.55,.51,oak,.669,12)
  g.spire(0,.56,0,.669,.54,oak,.58,12)
  for(const y of [.27,.79])g.spire(0,y,0,.67,.078,gold,.67,12)
  g.spire(0,1.1,0,.56,.014,name==='Rain barrel'?ice:h.hue,0,14)
  g.rod([-.29,.78,0],[.19,1.57,.32],.067,paper)
  return
 }
 g.box(0,.068,0,1.39,.77,1.27,t.slate)
 g.box(0,.12,.64,1.18,.57,.027,h.hue)
 g.box(0,.772,0,1.49,.108,1.36,gold)
 if(name==='Herb rack'||name==='Seed trays'||name==='Pantry'){
  for(let i=0;i<2;i++){
   const y=.908+i*.49,z=.28-i*.581
   g.box(0,y-.062,z,1.42,.075,.569,oak)
   for(let j=-1;j<=1;j++){
    if(name==='Pantry')bottle(g,j*.42,y,z,j?warm[i]:honey)
    else flower(g,j*.42,y,z,j?gold:t.light)
   }
  }
  for(const x of [-.63,.63])g.box(x,.89,-.44,.086,.49,.17,bark)
 }else if(name==='Copper still'){
  g.spire(-.27,.88,0,.39,.549,brass,.33,10)
  g.spire(-.27,1.429,0,.33,.43,gold,.06,10)
  g.chain([[-.27,1.85,0],[-.27,2,0],[.41,2,0],[.41,1.32,0]],.049,brass,6)
  for(let i=0;i<4;i++)g.spire(.41,1.41+i*.115,0,.12,.046,gold,.12,8)
  bottle(g,.41,.88,0,t.light)
 }else if(name==='Anvil'){
  g.spire(0,.88,0,.54,.37,ink,.23,6)
  g.box(0,1.25,0,1.01,.22,.473,ink)
  g.rod([-.42,1.365,0],[-.8,1.417,0],.153,ink,.01)
  g.rod([-.33,1.47,0],[.57,1.84,0],.061,oak)
  g.box(.5,1.632,0,.26,.47,.32,brass)
 }else if(name==='Escapement'||name==='Lens cradle'){
  g.spire(0,.89,0,.186,.73,brass,.131)
  g.ring(0,1.52,0,.644,.089,gold,22)
  if(name==='Lens cradle')g.jewel(0,1.53,0,.419,1.12,t.light,8)
  else for(let j=0;j<12;j++){
   const a=j*PI/6
   g.rod([0,1.52,0],[.697*sin(a),1.52+.697*cos(a),0],.052,gold,.088)
  }
 }else if(name==='Chimes'||name==='Loom'){
  for(const x of [-.64,.64])g.box(x,.88,0,.092,1.315,.183,oak)
  g.box(0,2.12,0,1.48,.175,.21,gold)
  if(name==='Chimes')for(let j=0;j<4;j++){
   const x=(j-1.5)*.304
   g.spire(x,1.21+j*.16,0,.147,.881-j*.16,brass,.076,8)
   g.jewel(x,1.19+j*.16,0,.069,.195,t.light)
  }
  else for(let j=-5;j<=5;j++)g.rod([j*.102,.92,0],[j*.102,2.119,0],.042,j%2?h.hue:paper)
 }else if(name==='Chart drawer'){
  for(let j=0;j<4;j++){
   const y=.88+j*.22
   g.box(0,y,0,1.317,.2,.96,oak)
   g.jewel(0,y+.089,.5,.088,.109,gold)
  }
 }else if(name==='Folio stand'){
  for(const s of [-1,1]){
   g.rod([0,.968,.2],[s*.51,1.079,.2],.081,oak)
   g.quad([0,.97,.36],[s*.61,1.071,.36],[s*.61,1.616,-.28],[0,1.505,-.28],paper)
   for(let j=0;j<4;j++)g.rod([.101*s,1.103+.087*j,.25-j*.104],[.477*s,1.173+j*.087,.25-j*.104],.012,brass)
  }
 }else if(name==='Beacon'){
  g.spire(0,.89,0,.55,.131,brass,.56,8)
  for(let j=0;j<6;j++)g.rotate(j*PI/3).spire(0,1,.51,.041,.914,brass,.041)
  g.halo(0,1.45,.29,1.32,t.light)
  g.jewel(0,1.45,0,.363,.94,t.light)
  g.spire(0,1.91,0,.594,.48,gold,.127,8)
 }
}
export function frontierInterior(w,h){
 const t={id:h.port,...themes[h.port]}
 shell(w,t,h)
 dockResident(w,{...t,roof:h.hue,slate:h.hue},{...h.resident,z:-2.48},h.index)
 for(const q of Object.values(h.stations)){
  const turn=q.x>0?-.48:.48
  w.part(q.name,q.center,q.z,g=>station(g,q,t,h),1,1,1,0,turn)
 }
 // A rotating glint only appears after the favor. It disappears for that
 // player on collection, while the same room stays searchable to a friend.
 const at=h.stations[h.stash]
 const glint=w.part(h.seal,at.center,at.z+.73,g=>{
  g.jewel(0,0,0,.113,.514,honey,4)
  g.rod([-.184,0,0],[.184,0,0],.031,ice)
 },1,1,1,.57,0,false)
 glint.visible=false
 w.anim.push((time,dt,p)=>{
  glint.visible=!!p&&phase(p,h)===3
  glint.rotation.y=time*2.2
  glint.position.y=.66+.117*sin(3.4*time)
 })
}
