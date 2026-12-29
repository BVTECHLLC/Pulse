// The two brass clocks share a drive. Keep changes to a player's dials,
// return gate and throne light local even on a busy multiplayer floor.
import {bellScenery,courtOpen,paired,restored,routing} from '../bellspire.js'
import {rosette} from './detail.js'
import {lantern} from './honeybell/village.js'

const {sin,cos,PI}=Math,tau=2*PI
const gold='#dfab61',navy='#13233c',tile='#22465d',light='#355b73',ruby='#983351',stone='#e9d7b1',sea='#287a86'
const ice=[.45,1.36,1.56],sun=[1.51,1.13,.49],rose=[1.36,.36,.6],sides=[-1,1]
const still=()=>typeof matchMedia!=='undefined'&&matchMedia('(prefers-reduced-motion: reduce)').matches

export function eastGate(w,arch){
 const [,x,z]=bellScenery[w.id].find(([k])=>k==='eastgate')
 const g=w.f.at(x,z)
 arch(g,1.54,2.74)
 g.box(0,0,-.39,3.15,2.75,.91,navy)
 g.ring(0,2.73,.11,1.54,1.54,navy,24)
 for(let j=0;j<3;j++)g.box(0,.13*j,1.32-.36*j,3.24,.13,.37,j===1?gold:stone)
 const bars=w.part('East portcullis',x,z,f=>{
  for(let j=-3;j<=3;j++)f.box(j*.43,0,.26,.084,2.74+Math.sqrt(2.38-(j*.43)**2),.11,gold)
  f.ring(0,1.95,.36,.65,.65,ruby,16)
  f.jewel(0,1.95,.43,.24,.87,rose)
 })
 const light=w.part('Court passage',x,z,f=>{
  f.ring(0,2.12,.36,1.07,.071,sun,24)
  f.jewel(0,2.12,.39,.36,1.64,ice)
  rosette(f.at(0,2.92),1.45,[gold,sun,ice],0,.028)
 },1,1,1,0,0,false)
 w.anim.push((t,dt,p)=>{light.visible=!!p&&courtOpen(p);bars.visible=!light.visible})
}

function sandglass(g){
 for(const h of [0,5.2]){
  g.spire(0,h,0,1.76,.37,navy,1.7,10)
  g.spire(0,h+.37,0,1.7,.12,gold,1.6,10)
 }
 for(let i=0;i<6;i++)g.rotate(tau*i/6).rod([0,.42,1.49],[0,5.32,1.49],.1,gold)
 g.spire(0,.49,0,1.21,2.33,sea,.063,10)
 g.spire(0,2.82,0,.063,2.38,ice,1.21,10)
 g.spire(0,.54,0,1.25,1.34,sun,.56,10)
 g.jewel(0,6.1,0,.73,1.24,gold,8)
}
function twindial(w,g,x,z){
 const isWest=x<0,c=isWest?sun:ice
 const key=isWest?'homes':'pilots',name=isWest?'House clock':'Pilot clock'
 g.spire(0,0,0,1.79,.79,navy,1.53,12)
 g.spire(0,.79,0,1.53,.18,gold,1.58,12)
 g.spire(0,.97,0,1.58,.19,sea,.67,12)
 g.ring(0,2.52,0,1.63,1.63,navy,32)
 g.ring(0,2.52,.03,1.63,.14,gold,32)
 for(let j=0;j<12;j++)g.jewel(1.27*sin(j*PI/6),2.52+1.27*cos(j*PI/6),.063,.069,.23,c)
 if(isWest){
  g.box(0,4.18,0,.94,.66,.41,stone)
  g.tri([-.74,4.8,.22],[0,5.45,.22],[.74,4.8,.22],ruby)
  g.facing(0,4.18,.23,.26,.44,.021,navy)
 }else{
  g.spire(0,4.18,0,.37,.27,navy,.78,8)
  g.tri([-.51,4.51,0],[0,5.44,0],[0,4.51,0],stone)
  g.tri([.073,4.51,0],[.073,5.3,0],[.58,4.51,0],ice)
 }
 const hand=w.part(name,x,z,f=>{
  f.rod([0,0,.16],[0,1.17,.16],.093,c,.067)
  f.ring(0,0,.21,.23,.23,gold,16)
 },1,1,1,2.52,0,false)
 const light=w.part(name+' · linked',x,z,f=>{
  rosette(f,2.33,[gold,c,stone],0,.049)
  f.ring(0,2.52,.04,1.72,.065,c,32)
  f.chain([[0,.051,0],[0,.051,-6],[-x,.051,-11]],.044,c,4)
 },1,1,1,0,0,false)
 const reduced=still()
 let angle
 w.anim.push((t,dt,p)=>{
  const both=p&&paired(p),mine=p&&routing(p)===key
  const target=both?0:(isWest?1:-1)*PI*.67
  if(angle===undefined||reduced)angle=target
  else angle+=(target-angle)*(1-Math.exp(-5*dt))
  hand.rotation.z=angle
  light.visible=!!(both||(mine&&p.catalog?.['bell:seal']))
 })
}
function throne(w,g,x,z,clockFace){
 for(let i=0;i<5;i++)g.box(0,.19*i,-.23*i,8-i*.42,.19,6-.47*i,i%2?gold:navy)
 g.box(0,.95,0,3.05,1.06,2,stone)
 g.box(0,2,0,3.14,.32,2.08,ruby)
 g.box(0,2,-.94,3.28,4.39,.47,gold)
 g.facing(0,2.32,-.64,2.92,3.82,.094,ruby)
 for(const s of sides){
  g.box(1.63*s,.95,-.03,.44,2.04,2.16,gold)
  g.jewel(1.63*s,3.2,.74,.34,.72,sun)
  for(let j=0;j<4;j++){
   const h=7.85-j*.82
   g.rod([s*(.62+.77*j),1,-1.54],[s*(.77+.87*j),h,-1.54],.147,gold)
   g.jewel(s*(.77+.87*j),h,-1.54,.39,1.39,j%2?stone:ice)
  }
 }
 clockFace(g.at(0,-3.6),9.1,4.29,true)
 const sunrise=w.part('The thirteenth hour',x,z,f=>{
  for(let j=0;j<13;j++){
   const a=j*tau/13
   f.rod([4.52*sin(a),9.1+4.52*cos(a),-3.3],[6.08*sin(a),9.1+6.08*cos(a),-3.3],.14,sun,.026)
  }
  f.ring(0,4.33,-.39,1.09,.132,sun,24)
  f.jewel(0,4.33,-.32,.39,1.5,ice)
  for(let j=0;j<5;j++)f.box(0,.19*j+.2,2.77-.468*j,2.82,.01,.39,ruby)
 },1,1,1,0,0,false)
 const hand=w.part('The stolen hour',x,z,f=>{
  f.rod([0,0,-3.31],[0,2.88,-3.31],.15,rose,.08)
  f.jewel(0,2.88,-3.31,.25,1.04,rose)
 },1,1,1,9.1,0,false)
 const reduced=still()
 let last
 w.anim.push((t,dt,p)=>{
  sunrise.visible=!!p&&restored(p)
  const goal=sunrise.visible?0:PI/6
  if(last===undefined||reduced)last=goal
  else last+=(goal-last)*(1-Math.exp(-3*dt))
  hand.rotation.z=last
 })
}
export function hourCourt(w,{clockFace,arch}){
 const {f}=w
 f.box(0,-.5,-1,48,.47,43,navy)
 for(let row=-11;row<10;row++)for(let col=-12;col<12;col++){
  f.box(col*2+1,-.029,row*2+1,1.986,.032,1.986,(col+row)%2?tile:light)
 }
 f.box(0,.004,0,4.76,.007,40,ruby)
 for(const s of sides){
  f.box(s*2.18,.012,0,.084,.007,40,gold)
  f.box(s*12.76,-.04,20.47,21.56,1.14,.76,navy)
  lantern(f,s*2.47,1.55,20.18,1.45)
  const wall=f.at(23.64*s,-1,-s*PI/2)
  wall.box(0,-.2,0,43,1.62,1.03,navy)
  for(let i=-4;i<=4;i++){
   const q=wall.at(i*4.61,.05)
   q.box(0,1.42,0,.57,5.12,.76,stone)
   q.spire(0,6.54,0,.64,.32,gold,.49,8)
   q.jewel(0,7.51,0,.49,1.55,i%2?ice:sun)
   if(i<4)for(let j=0;j<4;j++){
    const pt=n=>[1.153*n,5.95-.51*n*(4-n),0]
    q.rod(pt(j),pt(j+1),.063,gold)
   }
  }
 }
 f.box(0,0,-22.75,48,2,1.32,navy)
 for(let i=-4;i<=4;i++){
  const q=f.at(i*5.1,-22.49)
  if(!i)continue
  arch(q,1.8,7.43)
  q.ring(0,6.88,.24,1.55,.129,gold,24)
  q.jewel(0,6.88,.24,.52,2.46,i%2?sun:ice)
  q.facing(0,1.95,.12,1.75,3.14,.08,i%2?ruby:sea)
 }
 rosette(f.at(0,18),1.79,[gold,stone,ice],0,.033)
 rosette(f.at(0,-5),9.25,[gold,sea,stone],0,.034)
 for(const [kind,x,z] of bellScenery.hourcourt){
  const g=f.at(x,z)
  if(kind==='hourglass')sandglass(g)
  if(kind==='dial')twindial(w,g,x,z)
  if(kind==='throne')throne(w,g,x,z,clockFace)
  if(kind==='screen'){
   g.box(0,0,0,2,1,13,navy)
   for(let i=-2;i<=2;i++){
    const q=g.at(0,2.46*i,-Math.sign(x)*PI/2)
    q.box(0,.95,0,2.41,3.72,.78,i%2?sea:ruby)
    q.ring(0,3,.42,.72,.075,gold,20)
    q.jewel(0,3,.43,.22,.97,ice)
    q.box(0,4.64,0,2.42,.26,1.14,gold)
   }
  }
 }
}
