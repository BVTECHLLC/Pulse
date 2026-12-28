import {bellRooms} from './bellspire.js'
import {districtSolids,capital} from './districts.js'
import {streetPath} from './district-path.js'
import {depthFree,depthWalkable,isDepth} from './depth-plan.js'
import {collidesDecor} from './homestead.js'
import {isOpenSea,seaPath} from './sea.js'
import {houses,zones,settlementSites,wharves,wharfSize} from './map.js'
import {obstacles} from './landmarks.js'
const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
const anglerPier=settlementSites.find(q=>q.kind==='dock')
export const solids={...obstacles,harbor:[...obstacles.harbor,...houses,...districtSolids]}
// Bucket static colliders so one step checks its own street only.
const streetKey=(x,z)=>Math.floor(x/8)*64+Math.floor(z/8)
const blocks=new Map()
for(const o of solids.harbor){
 const k=streetKey(o.x,o.z)
 for(const i of [-64,0,64])for(const j of [-1,0,1]){
  const id=k+i+j
  if(!blocks.has(id))blocks.set(id,[])
  blocks.get(id).push(o)
 }
}
export function valid(zone,x,z) {
  if(isDepth(zone))return depthWalkable(zone,x,z)
  if(!Number.isFinite(x+z)||!Object.hasOwn(solids,zone))return false
  if(zone==='sea')return isOpenSea(x,z)
  if(Object.hasOwn(bellRooms,zone)){
    if(Math.abs(x)>23||z< -22||z>20)return false
  }else if(Object.hasOwn(zones,zone)){
    if(zone==='harbor'?(Math.abs(x)>capital.east||z<capital.north):(Math.abs(x)>37||z < -22))return false
    // Steering down a plank can converge on 20 plus a few floating point units.
    if(z>20+1e-7){
      const ferry=Math.abs(x)<=1.44&&z<=24.5
      const village=zone==='harbor'&&Math.abs(x+6)<=1&&z<=23.3
      const strand=zone==='settlement'&&Math.abs(x-anglerPier.x)<=1.47&&z<=anglerPier.z+5
      const pier=zone==='harbor'&&wharves.some(q=>{
        const dx=Math.abs(x-q.x)+.32,half=wharfSize.length/2
        return z<=q.z+half-.32&&dx<=(z<q.z-half+.32?wharfSize.bridge:wharfSize.width)/2
      })
      if(!ferry&&!village&&!strand&&!pier)return false
    }
  }else if(Math.abs(x)>5||Math.abs(z)>4)return false
  const nearby=zone==='harbor'?blocks.get(streetKey(x,z))||[]:solids[zone]
  return !nearby.some(o=>Math.abs(x-o.x)<o.w*.5+.26&&Math.abs(z-o.z)<o.d*.5+.26)
}
// Half-metre grid on land, one metre for skiffs with extra mid-edge tests.
// The authority still rejects movement through closed terrain.
export function path(p,end,props=[]){
 if(p.zone==='sea')return seaPath(p,end)
 const free=(x,z)=>valid(p.zone,x,z)&&depthFree(p,x,z)&&
   (p.zone!=='harbor'||!collidesDecor(p,x,z))&&!props.some(q=>q.hp>0&&Math.abs(q.x-x)<(q.kind==='wall'?1.82:.98)&&Math.abs(q.z-z)<.95)
 if(p.zone==='harbor'||(Object.hasOwn(zones,p.zone)&&p.zone!=='arena'))return streetPath(p,end,free)
 const stride=.5
 const start={x:Math.round(p.x/stride)*stride,z:Math.round(p.z/stride)*stride}
 const key=(x,z)=>(x+30)*256+z
 const list=[start], visited=new Set([key(start.x,start.z)])
 let best=start,error=dist(start,end)
 for(let i=0;i<list.length&&i<16000;i++){
  const a=list[i],d=dist(a,end)
  if(d<error){error=d;best=a}
  if(d<Math.max(.32,(end.range||0)*.68))break
  for(const [u,v] of [[0,1],[1,0],[0,-1],[-1,0],[1,1],[1,-1],[-1,-1],[-1,1]]){
   const x=a.x+u*stride,z=a.z+v*stride,id=key(x,z)
   if(visited.has(id)||!free(x,z)||u&&v&&(!free(a.x,z)||!free(x,a.z)))continue
   list.push({x,z,prev:a});visited.add(id)
  }
 }
 const steps=[]
 for(let a=best;a?.prev;a=a.prev)steps.push({x:a.x,z:a.z})
 return steps.reverse()
}
