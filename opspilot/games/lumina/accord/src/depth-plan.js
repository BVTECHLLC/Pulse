// Shared by the navigator, encounter director, mesh compiler and tactical map.
// A run number distinguishes a fresh replay from a party still looting a hall.
import {tuning} from './voyage.js'

const route={
 // Title, first elbow, far elbow, ambusher, lieutenant, guardian, burst.
 orchid:['Mothglass Canopy',14,-14,'wolf','wisp','briar','petal'],
 ember:['Vault of Cinders',-16,14,'brawler','sapper','colossus','artillery'],
 caldera:['Sundered Orrery',16,-18,'wisp','wolf','breaker','fissure'],
 frost:['Midwinter Belfry',-14,16,'wolf','wolf','yule','hail'],
 gale:['Meridian Engine',18,-16,'sapper','brawler','admiral','cannon'],
 lagoon:['Sunken Sanctuary',-18,18,'ray','wisp','oracle','tide']
}
const cache=new Map()
for(const port of tuning.depth.ports){
 const [name,a,b,ambusher,lieutenant,guardian,burst]=route[port]
 const room=(x,z,name,r=4)=>({x,z,name,r})
 const rooms=[
  room(0,18,'Landing',3),room(0,11,'Turn',3),room(a,11,'Rune plate'),
  room(a,0,'Watch'),room(0,0,'Wayshrine'),room(b,0,'Warden',5),
  room(b,-12,'Span'),room(0,-12,'Keyway'),room(0,-29,'Sanctum',9)
 ]
 const areas=rooms.map(({x,z,r})=>({x,z,w:r*2,d:r*2}))
 for(const [i,here] of rooms.entries()){
  if(!i)continue
  const prev=rooms[i-1]
  areas.push({x:(prev.x+here.x)/2,z:(prev.z+here.z)/2,
   w:Math.abs(prev.x-here.x)||6,d:Math.abs(prev.z-here.z)||6})
 }
 const gates=[{x:a,z:5.5},{x:b,z:-6},{x:0,z:-17}]
 const breach={x:b/2,z:-12,w:4,d:2}
 const traps=[{x:a/2,z:11},{x:a/2,z:0},{x:b,z:-8.5},{x:b/2,z:-10}]
 const props=[['barrel',1.6,10],['keg',a-1.5,1],
  ['barrel',b+1.5,2.1],['barrel',b-1.5,-10.3],
  [port==='frost'?'ice':'pylon',5.3,-31],['keg',-5.3,-26]]
 const plan={port,name,a,b,ambusher,lieutenant,guardian,burst,rooms,areas,gates,breach,traps,props,
  plate:rooms[2],shrine:rooms[4],warden:rooms[5],crossing:rooms[7],boss:rooms[8]}
 for(let tier=1;tier<=tuning.depth.tiers;tier++)cache.set('deep-'+port+'-'+tier,{...plan,tier})
}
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
