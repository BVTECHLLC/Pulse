import {tuning} from './voyage.js'

// Shared chart. Port coordinates are navigable approaches on the seaward
// side of the pier. Positive Z is south. Islands include a hull clearance.
export const bounds={left:-90,right:90,top:-96,bottom:48}
export const seaLimit=Math.max(...Object.values(bounds).map(Math.abs))
export const islands=/** @type {[string,string,number,number,number][]} */ ([
  ['harbor','Honeybell Roads',0,34,9],
  ['ember','Emberbreak',-33,-47,9],
  ['caldera','The Violet Teeth',30,-48,10],
  ['frost','Snowbell Light',0,-68,8],
  ['bloom','Petal Isle',-16,-1,7],
  ['shoal','Pearl Strand',16,-2,7],
  ['mist','Moonpine Isle',-4,-24,7],
  ['sun','Sunspoke Cay',-40,-11,6],
  ['gale','Galehaven',42,-14,5],
  ['seals','Seal Banks',-24,-65,4],
  ['spire','Storm Crown',10,-50,4],
  ['orchid','Orchid Wilds',-41,13,4],
  ['lagoon','Starling Depths',33,12,5],
  ['kestrel','Kestrel Atoll',-72,-19,9],
  ['scribe','Scribe Reef',72,-16,10],
  ['aurora','Aurora Sanctuary',35,-83,8]
]).map(([id,name,x,z,r])=>({id,name,x,z,r}))
export const ports=/** @type {[string,string,number,number][]} */ ([
  ['harbor','Lumina Harbor',0,22],['orchid','Orchid Wilds',-41,19],
  ['ember','Emberblast Citadel',-33,-35],['gale','Galehaven',42,-6],['lagoon','Starling Depths',33,19],
  ['caldera','Shattered Caldera',30,-35],['frost','Frostpine Outpost',0,-57]
]).map(([id,name,x,z])=>({id,name,x,z,range:4}))
export const hotspots=/** @type {[string,string,number,number][]} */ ([
  ['pearl','Pearl shallows',0,6],['kelp','Honeykelp beds',-24,-18],
  ['reef','Coral shelf',24,-18],['lantern','Lantern trench',-6,-43],['ice','Glacier run',40,-53]
]).map(([id,name,x,z])=>({id,name,x,z,range:3.4}))
// The blue water inside each gold ring gives a tailwind. Wild companions
// circle the ring with the same phase on every connected player's chart.
export const lanterns=/** @type {[string,string,number,number,string][]} */ ([
 ['kestrel','Kestrel Strait',-72,0,'dolphin'],
 ['scribe','Scribe Reef',72,4,'turtle'],
 ['aurora','Aurora Shrine',17,-83,'leviathan']
]).map(([id,name,x,z,creature])=>({id,name,x,z,creature,range:3.4,patrol:7}))

export const whirlpools=/** @type {[string,number,number][]} */ ([
 ['Pearl Eddy',0,-5],['Rose Riptide',-31,4],['Siren’s Turn',11,-30],
 ['Ember Narrows',-51,-31],['Oracle’s Wheel',54,-46],['Seal Sound',-54,-65],
 ['Dawn Current',-31,32],['Dusk Current',31,34],['Winter’s Eye',-11,-82]
]).map(([name,x,z])=>({name,x,z,r:tuning.spinner.pull,radius:tuning.spinner.pull,core:tuning.spinner.radius}))

export function isOpenSea(x,z,pad=0){
  if(!Number.isFinite(x+z)||x<bounds.left||x>bounds.right||z<bounds.top||z>bounds.bottom)return false
  if(x>2.1-pad&&x<5.9+pad&&z>19.4-pad&&z<28+pad)return false
  // The beacons sit behind each usable approach. Stop the bow before it
  // reaches the planks, even where the hull clears the circular shoreline.
  for(const p of ports){
    const inland=(z-p.z)*(p.id==='harbor'?1:-1)
    if(inland>1.36-pad&&inland<7+pad&&Math.abs(x-p.x)<2.12+pad)return false
  }
  for(const i of islands){
    const dx=x-i.x,dz=z-i.z
    if(dx*dx+dz*dz<(i.r+.82+pad)**2)return false
  }
  return true
}

// Weighted A* on a metre chart. Cache only the static, padded hull checks. The
// simulation still sweeps every move against exact coast and pier geometry.
// A pointer landing inside a vortex selects nearby safe water. The helm
// always has access to the whole chart, including the eddies.
const width=bounds.right-bounds.left+1, size=width*(bounds.bottom-bounds.top+1)
const index=(x,z)=>(z-bounds.top)*width+x-bounds.left
const at=i=>({x:i%width+bounds.left,z:Math.floor(i/width)+bounds.top})
const chart=new Uint8Array(size)
function safe(x,z){
 if(x<bounds.left||x>bounds.right||z<bounds.top||z>bounds.bottom)return false
 const k=index(x,z)
 if(!chart[k]){
  const clear=isOpenSea(x,z,.28)&&!whirlpools.some(a=>(x-a.x)**2+(z-a.z)**2<(a.radius+.55)**2)
  chart[k]=clear?1:2
 }
 return chart[k]===1
}
function closestWater(q){
 const x=Math.round(q.x),z=Math.round(q.z)
 if(safe(x,z))return index(x,z)
 let best,dist=Infinity
 for(let a=x-16;a<=x+16;a++)for(let b=z-16;b<=z+16;b++){
  const d=(a-q.x)**2+(b-q.z)**2
  if(d<dist&&safe(a,b)){best=index(a,b);dist=d}
 }
 return best
}
const offsets=[[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]]
export function seaPath(p,end){
 if(!isOpenSea(p.x,p.z)||!Number.isFinite(end.x+end.z)||Math.max(Math.abs(end.x),Math.abs(end.z))>seaLimit)return []
 const start=closestWater(p),goal=closestWater(end)
 if(start===undefined||goal===undefined)return []
 const dest=at(goal),heap=[],cost=new Int32Array(size),parent=new Int32Array(size)
 function enqueue(k,g,prev){
  const q=at(k),dx=Math.abs(q.x-dest.x),dz=Math.abs(q.z-dest.z)
  // A small octile bias cuts search work across the open sea when
  // several skiffs plot long courses during the same 30 Hz tick.
  const score=g+1.12*(10*Math.max(dx,dz)+4*Math.min(dx,dz))
  cost[k]=g;parent[k]=prev
  let i=heap.length
  while(i&&heap[(i-1)>>1].score>score){
   heap[i]=heap[(i-1)>>1];i=(i-1)>>1
  }
  heap[i]={k,g,score}
 }
 enqueue(start,1,-1)
 while(heap.length){
  const {k,g}=heap[0],last=heap.pop()
  if(k===goal){
   const steps=[]
   for(let j=k;j!==-1;j=parent[j])steps.push(at(j))
   if(Math.hypot(p.x-steps.at(-1).x,p.z-steps.at(-1).z)<.23)steps.pop()
   return steps.reverse()
  }
  if(heap.length){
   let i=0
   while(i*2+1<heap.length){
    let j=i*2+1
    if(j+1<heap.length&&heap[j+1].score<heap[j].score)j++
    if(last.score<=heap[j].score)break
    heap[i]=heap[j];i=j
   }
   heap[i]=last
  }
  if(g!==cost[k])continue
  const {x,z}=at(k)
  for(const [u,v] of offsets){
   const a=x+u,b=z+v
   if(!safe(a,b)||u&&v&&(!safe(a,z)||!safe(x,b)))continue
   const next=index(a,b),total=g+(u&&v?14:10)
   if(!cost[next]||total<cost[next])enqueue(next,total,k)
  }
 }
 return []
}
