// Bellspire is the actual palace seen over Honeybell. Its distant stonework
// is reused at the sea dock and behind the courtyard, including the crest.
import {bellScenery,bellRooms,rescued} from '../bellspire.js'
import {eastGate,hourCourt} from './hourcourt.js'
import {westWing} from './tideworks.js'
import {starfall} from './horizon.js'
import {lantern} from './honeybell/village.js'
import {pine,crystals,rosette,cobble} from './detail.js'

const {sin,cos,PI}=Math,tau=2*PI
const stone='#e0d7bc',snow='#f3faff',shadow='#7185ac',gold='#e2a358',brass='#986043'
const roof='#203466',blue='#2861a2',dark='#172644',plum='#482952',wood='#84483f',red='#ab3958'
const sun=[1.42,1.1,.45],fire=[1.62,.43,.14],ice=[.51,1.39,1.52],violet=[.81,.46,1.44]
function lampTower(f,h,r,lit=false){
 f.spire(0,-.16,0,r*1.1,h+.16,lit?wood:stone,r*.87,10)
 for(let j=0;j<8;j++){
  const g=f.rotate(tau*j/8)
  for(let k=0;k<2;k++){
   const y=h*(.27+.41*k),z=(1.04-.09*k)*r
   g.facing(0,y,z,r*.42,1.35,.08,dark)
   g.facing(0,y+.14,z+.056,r*.24,1.07,.07,lit?fire:sun)
  }
 }
 f.spire(0,h-.37,0,r,.37,gold,r*1.05,10)
 f.spire(0,h,0,r*1.08,.39,roof,r*1.1,10)
 f.spire(0,h+.39,0,r*1.11,.19,snow,r*1.03,10)
 f.spire(0,h+.58,0,r*1.04,r*.43,lit?red:blue,r*.78,10)
 f.spire(0,h+.58+r*.43,0,r*.78,r*1.62,lit?plum:roof,.06,10)
 f.jewel(0,h+.66+r*2.05,0,.17,.99,sun)
}
function clockFace(g,y,r,animated=false){
 g.ring(0,y,0,r,r,dark,32)
 g.ring(0,y,.02,r,.08*r,gold,32)
 g.ring(0,y,.04,.78*r,.02*r,blue,32)
 for(let i=0;i<12;i++){
  const a=i*PI/6
  g.jewel(.83*r*sin(a),y+.83*r*cos(a),.075,r*.045,r*.10,i%3?gold:sun,4)
 }
 g.rod([0,y,.09],[0,y+r*.7,.09],r*.035,sun)
 if(!animated)g.rod([0,y,.11],[-r*.27,y+r*.468,.11],r*.047,ice)
 g.jewel(0,y,.13,r*.083,r*.22,gold)
}
function kiln(g){
 g.spire(0,-.05,0,2.77,2.7,wood,2.23,12)
 g.spire(0,2.65,0,2.33,.3,brass,2.45,12)
 g.spire(0,2.95,0,2.48,1.83,plum,.93,12)
 g.spire(0,4.78,0,1,3.52,wood,.78,10)
 for(let i=0;i<5;i++)g.spire(0,5+i*.7,0,1.11-.05*i,.21,i===4?gold:brass,1.11-.05*i,10)
 for(let i=0;i<6;i++){
  const q=g.rotate(i*PI/3)
  q.box(0,.12,2.51,1.18,1.78,.36,dark)
  q.facing(0,.22,2.71,.96,1.34,.035,fire)
  for(let j=-1;j<=1;j++)q.box(j*.34,.16,2.75,.05,1.57,.08,brass)
 }
 g.jewel(0,8.64,0,.7,2.67,fire)
 g.halo(0,1,2.84,1.81)
}
export function bellHorizon(w,q){
 const {id,x,z}=q
 if(id==='bellspire'){
  w.part('Starfall · Bellspire Castle',x,z,g=>starfall(g,1),.92,1.15,.92,.4)
  w.part('Gate of the last hour',x,z+7,g=>{
   g.box(0,.6,0,10,4.54,2.8,stone)
   g.box(0,.63,1.41,2.95,3.7,.09,dark)
   g.ring(0,3.64,1.56,1.58,.13,gold,20)
   for(const s of [-1,1]){
    lampTower(g.at(4.3*s,0),6,1.4)
    lampTower(g.at(8*s,-3),4.5,1.24)
   }
  })
  return
 }
 w.part(q.name+' · north shore',x,z,g=>{
  if(id==='glassfin'){
   for(let i=0;i<4;i++)crystals(g.rotate(i*1.57).at(0,3.7),1.72,5.45+i*.72,2)
   g.ring(0,6,0,4.3,.21,gold,24)
   g.jewel(0,6,0,1.73,6.4,ice,9)
  }else{
   kiln(g.at(-1.4,1.85))
   lampTower(g.at(2.9,-1.34),6.9,1.26,true)
   for(let i=0;i<3;i++)pine(g.at(-4.1+i*1.6,-2.83),3.75+i*.4,true)
  }
 },1,1,1,.78)
}
// Decorate a visible gateway, not an invisible transition trigger.
function arch(g,r,h){
 for(const s of [-1,1]){
  g.box(s*(r+.25),0,0,.54,h,.63,stone)
  g.box(s*(r+.25),0,.28,.66,.41,.57,shadow)
  g.box(s*(r+.25),h-.33,.12,.78,.34,.78,gold)
  lantern(g,s*(r+.25),h-.71,.58,1.13)
 }
 for(let i=0;i<16;i++){
  const p=(j,d)=>[d*cos(j*PI/16),h+d*sin(j*PI/16),.32]
  g.quad(p(i,r),p(i,r+.54),p(i+1,r+.54),p(i+1,r),i%2?stone:snow,[0,0,1])
  g.quad(p(i,r-.08),p(i,r),p(i+1,r),p(i+1,r-.08),gold,[0,0,1])
 }
 g.jewel(0,h+r+.24,.45,.26,.83,sun)
}
function gate(w){
 const {f}=w
 w.part('Starfall · north keep',0,-27,g=>starfall(g),1.74,1.67,1.41,1)
 const g=f.at(0,-15.5)
 g.box(0,-.09,-2.05,48,8.24,4.1,stone)
 g.box(0,7.45,.1,48,.35,.5,shadow)
 g.box(0,7.86,0,48,.39,.51,snow)
 for(let i=-11;i<=11;i++){
  g.box(i*2,8.25,-.19,1.16,.87,.85,stone)
  g.box(i*2,9.12,-.19,1.27,.16,.95,snow)
  if(Math.abs(i)<2)continue
  g.facing(i*2,1.75,.06,.64,3.43,.1,blue)
  g.facing(i*2,1.92,.14,.29,3.09,.07,sun)
 }
 g.facing(0,.02,.07,4,3,.04,dark)
 g.ring(0,3.02,.12,2,2,dark,24)
 for(let i=-4;i<=4;i++)g.box(.43*i,.03,.15,.055,2.96+Math.sqrt(4-(i*.43)**2),.04,blue)
 arch(g,2,3)
 clockFace(g.at(0,.37),6.63,.95)
}
function skyLanterns(w,x,z,color){
 const o=w.part('Lantern snow',x,z,g=>{
  for(let i=0;i<12;i++)g.rotate(i*2.4).jewel(0,1.2+(i%6)*.71,1.12+.62*cos(i),.065,.23,color,4)
 },1,1,1,0,0,false)
 w.anim.push(t=>{o.rotation.y=t*.27;o.position.y=.35*sin(2*t+x)})
}
function shelf(g,w,d){
 g.box(0,0,0,w,3.62,d,wood)
 for(const s of [-1,1]){
  const row=g.rotate(s>0?0:PI)
  row.facing(0,.24,d/2+.02,w-.3,3.18,.06,dark)
  for(let j=0;j<4;j++){
   const y=j*.78+.27
   row.box(0,y,d/2+.07,w,.105,.18,brass)
   for(let i=0;i<w*2-1;i++){
    const color=[red,'#418386',blue,stone,brass][(i+3*j)%5]
    const x=-w/2+.48+i*.5
    row.facing(x,y+.11,d/2+.097,.422,.5+.14*cos(i+2*j),.02,color)
    row.facing(x,y+.22,d/2+.12,.39,.041,.01,gold)
   }
  }
 }
 g.box(0,3.5,0,w+.18,.21,d+.34,gold)
}
function driveWheel(w,x,z,r,y){
 const gear=w.part('Clockwork escapement',x,z,g=>{
  g.ring(0,0,0,r,r*.19,brass,32)
  g.ring(0,0,.06,r*.91,r*.03,sun,32)
  g.ring(0,0,0,r*.24,r*.17,gold,16)
  for(let i=0;i<24;i++){
   const a=tau*i/24,p=(d,e=0)=>[d*sin(a+e),d*cos(a+e),.04]
   g.quad(p(r,-.085),p(r*1.11,-.055),p(r*1.11,.055),p(r,.085),gold,[0,0,1])
   if(i%4===0)g.rod(p(r*.22),p(r*.85),r*.04,gold,.09,6)
  }
 },1,1,1,y)
 w.anim.push(t=>{gear.rotation.z=(x<0?-1:1)*t*.24})
}
function bell(w,x,z){
 const name=x<0?'dusk':x>0?'dawn':'noon',color=x<0?violet:x>0?sun:ice
 const g=w.f.at(x,z)
 g.spire(0,0,0,1.46,.38,brass,1.34,12)
 g.spire(0,.38,0,1.36,.12,gold,1.36,12)
 g.spire(0,.5,0,1.36,.12,blue,.02,12)
 arch(g,1,2.11)
 const pendulum=w.part('Chime · '+name,x,z,k=>{
  k.spire(0,-1.73,0,.79,.24,gold,.61,12)
  k.spire(0,-1.49,0,.61,.91,brass,.41,12)
  k.spire(0,-.58,0,.41,.33,gold,.11,12)
  k.rod([0,-.25,0],[0,0,0],.078,gold)
  k.rod([0,-1.49,0],[0,-1.82,0],.054,gold)
  k.jewel(0,-1.86,0,.19,.42,color)
  k.ring(0,-1.09,.53,.27,.052,gold,12)
  k.jewel(0,-1.09,.57,.137,.37,color)
 },1,1,1,3.1)
 const lit=w.part('Hour seal · '+name,x,z,k=>rosette(k,2.16,[color,stone,gold],0,.052),1,1,1,0,0,false)
 w.anim.push((t,dt,p)=>{
  lit.visible=!!p?.catalog?.['bell:'+name]
  pendulum.rotation.z=lit.visible?.14*sin(2*t+x):0
 })
}
function library(w,open){
 const {f}=w
 f.box(0,-.53,-1,48, .51,44,dark)
 for(let i=-12;i<12;i++)for(let j=-11;j<10;j++){
  f.box(1+i*2,-.02,1+j*2,1.974,.024,1.974,(i+j)%2?open?'#4e4886':'#627ba3':open?'#474477':'#56709a')
 }
 for(const s of [-1,1]){
  const wall=f.at(23.78*s,-1,-s*PI/2)
  wall.box(0,0,0,44,open?1:8,1.18,shadow)
  for(let i=-4;i<=4;i++){
   const q=wall.at(4.7*i,.63)
   if(!open){
    q.facing(0,1,0,3,6,.05,roof)
    for(let k=-1;k<=1;k++)q.facing(k*.89,1.37,.07,.69,k?3.95:5.09,.03,k?ice:sun)
    q.ring(0,6.04,.16,.57,.06,gold,14)
   }
   lantern(q,0,1.06,.32,1.17)
  }
 }
 f.box(0,0,-22.72,48,open?1:9,1.18,shadow)
 for(let i=-5;i<=5;i++){
  f.box(i*4.19,0,-22.06,.58,open?1.5:9,.5,stone)
  f.jewel(i*4.19,open?1.61:9,-22.05,.31,.83,sun)
 }
 f.box(0,.008,0,3.86,.009,40,open?plum:roof)
 for(const s of [-1,1]){
  f.box(s*1.81,.019,0,.069,.006,40,gold)
  f.box(s*12.72,0,20.38,21.5,1,.68,shadow)
  lantern(f,s*2.44,1.21,20.24,1.4)
 }
 rosette(f.at(0,18),1.72,[gold,ice,stone],0,.046)
 if(open){
  rosette(f.at(0,-5),8.4,[gold,stone,ice],0,.046)
  for(const s of [-1,1]){
   f.box(s*2.5,0,-22.96,1.17,8.7,1.79,shadow)
   f.box(s*2.5,7.83,-22.96,1.29,.36,1.95,gold)
  }
  clockFace(f.at(0,-21.8),6.17,4.75,true)
  midnight(w)
  for(const s of [-1,1])lampTower(f.at(14*s,-23.9),8.1,1.95)
 }else{
  for(const s of [-1,1]){
   driveWheel(w,s*8,-21.74,3.58,4.51)
   driveWheel(w,s*14,-21.69,2.13,6.16)
  }
  rosette(f,3.22,[gold,snow,ice],0,.045)
  arch(f.at(0,-21.9),2.7,5)
  for(let i=0;i<8;i++)f.box(0,.31*i,-18.18-i*.43,5.76,.31,.42,i%2?stone:shadow)
 }
}
// A saved rescue resumes at midnight. Only a transition witnessed in
// this room starts the brief shower of brass and ice around the clock.
function midnight(w){
 const hand=w.part('Last hour',0,-21.56,g=>{
  g.rod([0,0,0],[0,2.43,0],.145,ice,.092,8)
  g.jewel(0,2.48,0,.26,.84,ice)
 },1,1,1,6.17)
 const stars=w.part('Midnight burst',0,-21.16,g=>{
  for(let i=0;i<36;i++){
   const a=i*tau/36,r=3.2+(i%5)*.64
   g.jewel(sin(a)*r,cos(a)*r,.42*sin(i*5),.079,.24,i%2?ice:sun,4)
  }
 },1,1,1,6.17,0,false)
 const reduced=typeof matchMedia!=='undefined'&&matchMedia('(prefers-reduced-motion: reduce)').matches
 let prior,start
 w.anim.push((t,dt,p)=>{
  if(!p)return
  const free=rescued(p)
  if(free&&prior===false&&!reduced)start=t
  prior=free
  const age=start===undefined?4:Math.max(0,t-start)
  const progress=free?Math.min(1,age/.92):0
  hand.rotation.z=PI/6*(1-progress*progress*(3-2*progress))
  const burst=(age-.72)/1.73
  stars.visible=burst>0&&burst<1
  if(stars.visible){
   stars.scale.setScalar(.2+1.63*(1-(1-burst)**2))
   stars.rotation.z=burst*.48;stars.position.y=6.17-4.8*burst*burst
  }
 })
}
function ward(w,x,z){
 const g=w.f.at(x,z)
 g.spire(0,-.04,0,1.62,.062,brass,1.62,16)
 rosette(g,1.57,[gold,stone,ice],0,.04)
 const cage=w.part('Frozen minute',x,z,f=>{
  for(let i=0;i<12;i++){
   const a=f.rotate(tau*i/12)
   a.rod([0,.04,1.45],[0,2,1.45],.032,i%2?ice:violet)
   a.rod([0,2,1.45],[0,3.34,.1],.035,gold)
  }
  f.jewel(0,3.48,0,.24,.69,sun)
 })
 const glow=w.part('The first new hour',x,z,f=>{
  for(let i=0;i<44;i++){
   const k=f.rotate(tau*i/44)
   k.jewel(0,1.93+sin(3.1*i),1.79+.16*sin(i),.047,.16,i%2?sun:ice)
  }
 },1,1,1,0,0,false)
 w.anim.push((t,dt,p)=>{
  cage.visible=!p||!rescued(p);glow.visible=!cage.visible
  cage.rotation.y=.16*t;glow.rotation.y=-.46*t;glow.position.y=.21*sin(2*t)
 })
}
export function bellScene(w){
 const {id,f,b,rng}=w,inside=!!bellRooms[id]
 if(inside){
  if(id==='hourcourt')return hourCourt(w,{clockFace,arch})
  if(id==='gearhall'||id==='lanterncrown')eastGate(w,arch)
  if(id==='gearhall'||id==='belfry')library(w,id==='belfry')
  if(id!=='belfry')westWing(w,{arch,driveWheel})
  if(id!=='gearhall'&&id!=='belfry')return
 }
 else{
  for(let j=0;j<31;j++)for(let k=-1;k<=1;k++)
   cobble(b,rng,1.21*k,18.6-j*1.09,1.17,1.05,(j+k)%2?'#a4c2da':'#bbd4e8',.013)
  for(let k=0;k<38;k++)f.box(-22.2+k*1.2,.024,15,.92,.014,.16,ice)
  for(const s of [-1,1]){
   for(let i=0;i<7;i++)pine(f.at(41.2*s,-21+i*5.28),4+rng()*5,true)
   for(let i=0;i<4;i++)pine(f.at((3.5+i*5.17)*s,-24.6),5+rng()*6,true)
  }
  if(id==='bellspire')gate(w)
  else rosette(f.at(0,-10),5,[gold,shadow,id==='glassfin'?ice:fire],0,.047)
 }
 for(const [kind,x,z,width,depth] of bellScenery[id]){
  const g=f.at(x,z)
  switch(kind){
   case 'pine':pine(g,5.4+rng()*2,true);break
   case 'ice':case 'vein':case 'spire':
    crystals(g,width*.45,kind==='vein'?2.64:width*1.55,kind==='vein'?0:2)
    if(kind==='vein')skyLanterns(w,x,z,ice)
    break
   case 'kiln':kiln(g);skyLanterns(w,x,z,fire);break
   case 'wood':
    for(let i=-1;i<=1;i++){
     const q=[-1.49,.47,i*.58],d=[1.49,.47,i*.58]
     g.rod(q,d,.31,wood,.3,8)
     for(const s of [-1,1])g.rod([s*1.49,.47,i*.58],[s*1.53,.47,i*.58],.28,stone,.27,8)
    }
    skyLanterns(w,x,z,sun);break
   case 'shrine':
    g.box(0,0,0,3,1.47,1.56,shadow)
    g.box(0,1.47,0,3.19,.19,1.78,gold)
    for(let i=-1;i<=1;i++)g.facing(i*.79,1.71,.09,.75,.73,.07,stone)
    g.ring(0,.79,.82,.54,.13,sun,14)
    break
   case 'watch':case 'tower':lampTower(g,x<0?8:9,width*.44,kind==='watch');break
   case 'hedge':
    g.box(0,0,0,width,1.2,depth,'#285957')
    g.box(0,1.2,0,width+.12,.18,depth+.12,snow)
    for(const s of [-1,1])lantern(g,0,1.63,s*3.8,1.11)
    break
   case 'gear':
    g.box(0,0,0,4.5,1.3,3.7,roof)
    driveWheel(w,x,z+1.91,2.41,2.78);break
   case 'shelf':shelf(g,width,depth);break
   case 'pillar':
    g.spire(0,0,0,1.02,6.62,stone,.72,10)
    for(const h of [.3,1.8,5.62,6.3])g.spire(0,h,0,1.04,.18,gold,1.03,10)
    g.jewel(0,6.88,0,.83,1.76,ice);break
   case 'dial':bell(w,x,z);break
   case 'ward':ward(w,x,z);break
  }
 }
}
