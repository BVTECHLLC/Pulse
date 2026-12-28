// Shared by the navigator, encounter director, mesh compiler and tactical map.
// A run number distinguishes a fresh replay from a party still looting a hall.
import {tuning} from './voyage.js'

const route={
 // Expedition, ambusher, lieutenant, guardian, trap element, branch objective.
 orchid:['Mothglass Canopy','wolf','wisp','briar','petal','Gather pollen'],
 ember:['Vault of Cinders','brawler','sapper','colossus','artillery','Disarm fuse'],
 caldera:['Sundered Orrery','wisp','wolf','breaker','fissure','Align crystal'],
 frost:['Midwinter Belfry','wolf','wolf','yule','hail','Ring bell'],
 gale:['Meridian Engine','sapper','brawler','admiral','cannon','Wind gear'],
 lagoon:['Sunken Sanctuary','ray','wisp','oracle','tide','Tune shell'],
 rime:['Catacombs of Hoarfrost','wolf','wisp','rimelord','hail','Thaw seal'],
 cinder:['The Ember Kilns','sapper','brawler','cinderlord','fissure','Vent furnace'],
 falls:['Underfall Grotto','ray','wolf','fallslord','tide','Divert flow'],
 solar:['Temple of Noon','wisp','sapper','solarlord','bloom','Focus lens'],
 orbit:['The Broken Ephemeris','wisp','ray','orbitlord','vortex','Anchor star']
}
// Stable per expedition and tier. The same replay always preserves routes,
// while a new tier rewires the maze, traps, branch objectives and crossings.
function makePlan(port,tier,index){
 const [name,ambusher,lieutenant,guardian,burst,objective]=route[port]
 let seed=port.split('').reduce((a,c)=>Math.imul(a,31)+c.charCodeAt(0),tier)
 const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
 const rooms=[],areas=[],links=[]
 function room(x,z,name,r=2){
  const q={x,z,name,r}
  rooms.push(q)
  areas.push({x,z,w:r*2,d:r*2})
  return q
 }
 function link(u,v,width=4){
  links.push({x:u.x,z:u.z,to:v})
  areas.push({x:(u.x+v.x)/2,z:(u.z+v.z)/2,
   w:Math.abs(u.x-v.x)||width,d:Math.abs(u.z-v.z)||width})
 }
 const sign=(index+Math.floor((tier-1)/2))%2?-1:1
 const a=sign*(tier%2?18:12),b=-sign*(rand()<.5?18:12)
 // Randomized spanning tree, with an extra shortcut on the early tiers.
 // Cells are 6×7 apart. Four-metre corridors leave solid gaps between them.
 const landing=room(0,18,'Landing',3)
 const cells=[]
 for(const z of [18,11])for(let x=-18;x<=18;x+=6)
  cells.push(x===0&&z===18?landing:room(x,z,'Junction'))
 const plate=cells.find(q=>q.x===a&&q.z===11)
 plate.name='Rune plate'
 const edges=[],component=cells.map((_,i)=>i),degree=cells.map(()=>0)
 for(let i=0;i<14;i++){
  if(i%7!==6)edges.push([i,i+1,rand()])
  if(i<7)edges.push([i,i+7,rand()])
 }
 let shortcut=tier<=2
 for(const [i,j] of edges.sort((a,b)=>a[2]-b[2])){
  const from=component[i],to=component[j]
  if(from===to){
   if(!shortcut)continue
   shortcut=false
  }
  for(let k=0;k<14;k++)if(component[k]===from)component[k]=to
  link(cells[i],cells[j])
  degree[i]++;degree[j]++
 }
 const count=guardian.endsWith('lord')?Math.ceil((tier+2)/2):Math.max(0,tier-2)
 // Favour dead ends. Pick nearest first among equivalent branches so a
 // four-rune circuit doesn't gratuitously bounce between opposite wings.
 // Vent and lens blasts must be placed beyond the landing's safe strip.
 const exposed=port==='cinder'||port==='solar'
 const choices=cells.filter(q=>q!==landing&&q!==plate&&(!exposed||q.z<=15)),runes=[]
 for(let i=0;i<count;i++){
  const origin=runes.at(-1)||landing
  const cost=q=>degree[cells.indexOf(q)]*60+Math.hypot(q.x-origin.x,q.z-origin.z)
  choices.sort((a,b)=>cost(a)-cost(b))
  const {x,z}=choices.shift()
  runes.push({id:'rune-'+i,x,z,name:objective+' '+(i+1),hold:port==='rime'?1.65:port==='solar'?.85:0})
 }
 const watch=room(a,0,'Watch',3),shrine=room(0,0,'Wayshrine',3)
 const warden=room(b,0,'Warden',4),span=room(b,-12,'Span',3)
 const crossing=room(0,-12,'Keyway',3),boss=room(0,-29,'Sanctum',9)
 link(plate,watch,6)
 // The shrine approach can snake above or below the watch floor. A narrower
 // second arm links the two platforms without crossing a gate.
 const dogleg=rand()<.5?-4:4
 const turn=room(a/2,0,'Turn'),spur=room(a/2,dogleg,'Switchback')
 const end=room(0,dogleg,'Bend')
 link(watch,turn)
 link(turn,spur);link(spur,end);link(end,shrine)
 if(tier<3)link(turn,shrine)
 link(shrine,warden,6);link(warden,span,6)
 link(span,crossing,6);link(crossing,boss,6)
 // A detour beside the sanctuary supplies one emergency refill per traveler.
 const bend=room(sign*(rand()<.5?12:14),-12,'Aqueduct')
 const branch=room(bend.x,-18,'Sluice')
 // The reservoir now sits at the end of a sheltered spillway. This branch
 // connects only to the far side of the second gate, away from the sanctum.
 const head=room(21*sign,-18,'Headgate',3)
 const pier=room(29*sign,-18,'Spillway',3)
 const spring=room(29*sign,-26-(tier%3)*3,'Tidewell',4)
 link(crossing,bend);link(bend,branch)
 link(branch,head);link(head,pier);link(pier,spring)
 // An enlarged warden gallery on the opposite wall gives room to dodge.
 const balcony=room(-28*sign,0,'Watch gallery',4)
 link(warden,balcony,5)
 const gates=[{x:a,z:5.5},{x:b,z:-6},{x:0,z:-17}]
 const breach={x:b/2,z:-12,w:4,d:2}
 const hazards=[cells[8],cells[11],cells[12],turn,{x:b,z:-8.5},{x:b/2,z:-10},{x:b/2,z:0},branch]
 const traps=hazards.slice(3).concat(hazards.slice(0,3)).slice(0,4+Math.min(tier-1,4))
  .map(({x,z},i)=>({x,z,style:(index+tier+i)%4,phase:rand()*Math.PI*2,
   axis:i===1?'x':i===2?'fixed':'z'}))
 const props=[['barrel',a+1.6,1.1],['keg',a-1.5,-1.2],
  ['barrel',b+1.5,2.1],['barrel',b-1.5,-10.3],
  [burst==='hail'?'ice':'pylon',5.3,-31],['keg',-5.3,-26]]
 return {port,tier,name,a,b,ambusher,lieutenant,guardian,burst,rooms,areas,links,gates,breach,traps,props,
  plate,shrine,warden,crossing,boss,runes,spring}
}
export function trapPosition(q,t){
 const shift=Math.sin(q.phase+t*1.75)
 return {x:q.x+(q.axis==='x'?shift:0),z:q.z+(q.axis==='z'?shift:0)}
}
const cache=new Map()
for(const [i,port] of tuning.depth.ports.entries())
 for(let tier=1;tier<=tuning.depth.tiers;tier++)cache.set('deep-'+port+'-'+tier,makePlan(port,tier,i))
export function depthPlan(zone){
 if(typeof zone!=='string'||!zone.startsWith('deep-'))return
 return cache.get(zone)??cache.get(zone.replace(/^(deep-[a-z]+-\d+)-[1-9]\d*$/,'$1'))
}
export const isDepth=zone=>!!depthPlan(zone)
export const depthPort=zone=>depthPlan(zone)?.port||zone
export const depthTier=zone=>depthPlan(zone)?.tier||1

const contains=(q,x,z,gap)=>Math.abs(q.x-x)<=q.w*.5-gap&&Math.abs(q.z-z)<=q.d*.5-gap
export function depthWalkable(zone,x,z){
 const plan=depthPlan(zone)
 return !!plan&&plan.areas.some(q=>contains(q,x,z,.26))&&!contains(plan.breach,x,z,-.26)
}
export function depthFree(p,x,z){
 const plan=depthPlan(p.zone)
 return !plan||!plan.gates.some((q,i)=>i>=(p.depth?.stage||0)&&Math.abs(q.x-x)<3.4&&Math.abs(q.z-z)<.54)
}
// Sample the same swept line for ranged target checks, including closed runes.
export function depthLOS(a,b){
 if(!isDepth(a.zone))return true
 const n=Math.ceil(Math.hypot(a.x-b.x,a.z-b.z)/.35)
 for(let i=1;i<n;i++){
  const x=a.x+(b.x-a.x)*i/n,z=a.z+(b.z-a.z)*i/n
  if(!depthWalkable(a.zone,x,z)||!depthFree(a,x,z))return false
 }
 return true
}
