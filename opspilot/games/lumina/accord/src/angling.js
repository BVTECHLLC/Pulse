// The original six entries are also used by the Nine Shores save bridge.
// Trophy lengths, pier records and rare fish live in their own bounded journal.
import {wears} from './merchandise.js'
import {ports,hotspots,isOpenSea} from './sea.js'
export const fish=[
 ['Bellfin',19,44,''],['Rose carp',31,88,'kelp'],['Pearl skate',54,148,'pearl'],
 ['Lantern eel',65,169,'lantern'],['Solar marlin',128,296,'reef'],['Glacier cod',40,109,'ice'],
 ['Orchid oarfish',184,455,'orchid'],['Thunder sailfish',132,326,'gale'],['Sunburst manta',217,489,'lagoon'],
 ['Honeybell trout',22,56,'pond'],
 ['Whisker catfish',53,103,'whisker'],['Frostblade tuna',87,221,'rime'],
 ['Cinder lionfish',24,48,'basalt'],['Emerald arowana',63,119,'fern'],
 ['Crown butterflyfish',17,39,'palace'],['Comet ray',121,393,'zenith'],
 ['Rime narwhal eel',154,355,'rime'],['Sun emperor',98,232,'palace'],['Eclipse manta',305,615,'zenith'],
 // Keep the first 19 journal indices stable across both shores.
 ['Looking-glass perch',20,51,'mirror'],['Wicklight koi',45,127,'wick'],['Chiming ribbonfish',115,319,'chime'],
 ['Starmap skate',141,355,'mirror'],['Firework sailfish',154,392,'wick'],['Midnight leviathan',408,812,'chime']
].map(([name,min,max,id])=>({name,min,max,id}))
export const rareFish=[6,7,8]
export const reefFish=[10,11,12,13,14,15]
export const winterFish=[19,20,21]
export const trophyFish=[16,17,18,22,23,24]
export const longCast=i=>i===18||i===24
export const caughtSpecies=p=>fish.filter((f,i)=>p.angling?.best?.[i]||(i<6&&p.fishBook?.includes(f.name))).length
const rods=[
 {name:'Cork & cane',range:8,at:0},
 {name:'Silver braid',range:10,at:4},
 {name:'Starlight reel',range:12,at:12}
]
export const tackle=p=>rods[p.skills?.fishing>=12?2:p.skills?.fishing>=4?1:0]
export const shoalAt=q=>hotspots.find(h=>Math.hypot(h.x-q.x,h.z-q.z)<=h.range)

// The reticle and the host resolve the identical water point. Sweep the
// entire cast to rule out throwing through an island from the opposite bank.
export function castTarget(p,hit){
 const reach=tackle(p).range
 function target(dx,dz){
  const d=Math.hypot(dx,dz)
  if(!(d>.01&&Number.isFinite(d)))return null
  const length=Math.min(reach,Math.max(2.5,d))
  const count=Math.ceil(length/.25)
  const x=dx/d*length,z=dz/d*length
  for(let i=1;i<=count;i++)if(!isOpenSea(p.x+x*i/count,p.z+z*i/count))return null
  return {x:p.x+x,z:p.z+z}
 }
 if(hit)return Number.isFinite(hit.x)&&Number.isFinite(hit.z)?target(hit.x-p.x,hit.z-p.z):null
 // Auto-casting from the chart still aims into the selected shoal.
 const spot=shoalAt(p),facing=p.yaw||0
 const direction=spot?Math.atan2(spot.x-p.x,spot.z-p.z):facing+1.12
 let fallback=null
 for(let i=0;i<16;i++){
  const a=direction+Math.ceil(i/2)*(i%2?1:-1)*Math.PI/8
  const length=spot?2.78:4.2
  const point=target(Math.sin(a)*length,Math.cos(a)*length)
  if(!point)continue
  if(!spot||shoalAt(point)===spot)return point
  fallback??=point
 }
 return fallback
}
export const ground=i=>i===0?{x:0,z:15,range:1.8,name:'Open water'}:
  (rareFish.includes(i)?ports:hotspots).find(q=>q.id===fish[i].id)
export function tideAt(p){
 return rareFish.find(i=>{
  const q=ground(i)
  return q&&Math.hypot(q.x-p.x,q.z-p.z)<=6
 })
}
// One pass per 1.35 s, with three generous opportunities before the line
// snaps. A normal catch still works anywhere in the four-second bite window.
export function gauge(line,time){
 const age=time-line.bite
 const position=age<0?0:1-Math.abs((age/1.35)%2-1)
 return {position,perfect:age>=0&&time<=line.end&&Math.abs(position-.5)<=.21}
}
// Called only by an already successful server-side reel. Client packets
// cannot nominate the species, timing verdict, roll, size or payout.
export function landFish(p,line,ctx,base,random=Math.random){
 const {perfect}=gauge(line,ctx.time)
 const location=line.aimed?line:p
 const target=p.zone==='sea'&&tideAt(location)===line.tide?line.tide:undefined
 const log=p.angling??={best:{},attempts:{}}
 let kind=base,reward=perfect?2+(wears(p,'angler')?.power||0):0
 if(perfect&&rareFish.includes(target)){
  const n=(log.attempts[target]||0)+1
  if(n>=4||random()<(p.sonar>0?.5:.25)){kind=target;reward+=12;log.attempts[target]=0}
  else log.attempts[target]=n
 }
 // Once a shoal's resident is logged, a gold reel close to its center
 // brings out a trophy. A newly earned reel applies to the following cast.
 if(perfect&&line.aimed&&p.zone==='sea'&&log.best[base]&&line.reach>=10){
  const trophy=trophyFish.find(i=>fish[i].id===line.spot)
  if(trophy!==undefined&&(!longCast(trophy)||line.reach>=12)){
   const q=ground(trophy)
   if(Math.hypot(line.x-q.x,line.z-q.z)<=1.5){kind=trophy;reward+=10}
  }
 }
 const {name,min,max}=fish[kind]
 if(p.catalog)p.catalog['fish:'+kind]=true
 const cm=min+Math.round((max-min)*(perfect?.45+.55*random():.82*random()))
 const best=cm>(log.best[kind]||0)
 if(best)log.best[kind]=cm
 if(reward)p.inv.crystal=(p.inv.crystal||0)+reward
 ctx.emit?.({type:'landed',who:p.id,zone:p.zone,x:line.x??-6,z:line.z??25.36,kind,cm,perfect,best})
 const pearl=perfect&&p.zone==='sea'&&!!p.inv.jadeWing
 if(pearl)p.inv.pearl=(p.inv.pearl||0)+1
 const notice=(kind===base?'':'Rare · ')+name+' · '+cm+' cm'+(best?' ★':'')+(reward?' · Perfect +'+reward+' crystals':'')
 return {kind,notice:notice+(pearl?' · Rainwing +1 pearl':'')}
}
