// Shared coordinates in metres. North is negative y (rendered as Z).
// The server checks movement here. This module has no DOM or network dependencies.
import {ZONES,sanctuary,spawns,NODES,CAMPS} from './luminaConfig.js'
import {worldMaps as islands,islandWalk} from './archipelago.js'
const {min,max,abs,sin,cos,hypot,PI}=Math
const clamp=t=>max(0,min(1,t))
function ease(a,b,x){
  const t=clamp((x-a)/(b-a))
  return t*t*(3-2*t)
}
export const shore=z=>-11.15-.28*(1+sin(z*1.4))-.24*(1+cos(z*.8))
export const huts=[[-6,7,2.1],[6,10,2.1],[6,-4,2.1],[-5,-6,1.7]]
export const stalls=[[-4.65,14,1.3],[4.65,6,1.3],[4.65,15.55,1.3]]
export const pillars=[]
for(let i=1;i<14;i++){
  if(i===7)continue
  const a=i*PI/7
  pillars.push([9*sin(a),-63+9*cos(a),.79])
}
export const minePosts=[[-8,-11,.8],[8,-11,.8],[-8,-24,.8],[8,-24,.8],[-8,-37,.8],[8,-37,.8]]
export const road=(x,y)=>min(
  abs(x-.49*sin(y*.44)),abs(y-2-.46*sin(x*.65)),hypot(x,y+8)-3.1,hypot(x,y+63)-6.6,
  x<0&&x>-6?abs(y-7):40,x>0&&x<6?min(abs(y-10),abs(y+4)):40,
  x>-5&&x<5?abs(y-14):40,
  x>=0&&x<=51?abs(y-31+9*sin(x*.15)):40,
  x>0&&x<49?abs(y+23-8*sin(x*.15)):40,
  y>=-24&&y<=28?abs(x-49-1.4*sin(y*.174)):40)
export function region(x,y,zone='field'){
  const camp=CAMPS.find(c=>c.zone===zone&&hypot(c.x-x,c.y-y)<9)
  if(camp)return camp.name
  if(zone==='coast')return sanctuary({x,y,zone})?'Mirrorhaven':ZONES.coast.name
  if(zone!=='field')return ZONES[zone]?.name||'Realm of Lumina'
  if(hypot(x-49,y-2)<=8)return 'Aurora Quay'
  if(y< -28)return 'Starfall Rise'
  if(x>24)return 'Emberwood'
  if(y>21)return 'Sunthread Downs'
  return 'Dawnwell'
}

// The low channel empties into the lake. The raised path spans its full width.
const ravine=(x,y)=>ease(6,2,abs(y+29))*ease(20,10,x)
export const bridgeLevel=y=>2.86-(y+29)*.24
export function terrain(x,y) {
  if(x<shore(y))return max(-2,(x-shore(y))*1.3,.82-.112*((x+15.35)**2+(y-13)**2))
  const slope=ease(0,13,max(x-18,-y-15,y-19))
  const hills=1.12+.63*sin(.19*x+.09*y)*cos(.23*y)+.42*cos(.38*x-.14*y)
  const rise=3*ease(19,37,-y)+3.6*ease(39,52,-y)
  const ridge=2.15*ease(40,62,x)
  const plain=1-ease(0,4,max(0,hypot(x,y+63)-10))
  const roll=(.7+(hills-.7)*(1-plain))*slope
  const cliff=ease(39,52,-y)
  let h=(rise+ridge+roll)*ease(-11-1.4*cliff,-7-3*cliff,x)
  const ramp=ease(10,6,abs(y+29))*ease(6,2,abs(x))
  h=h*(1-ramp)+(bridgeLevel(y)-.014)*ramp
  const cut=ravine(x,y)
  // A level plaza under the eastern porticoes. Blend into the existing hills.
  const quay=ease(12,8,hypot(x-49,y-2))
  return (h*(1-cut)-1.45*cut)*(1-quay)+1.88*quay
}
// Old sea terraces rise gently from the breakwater, then undulate around
// the spurs of a high ridge. The shrine and the harbor have flat footings.
export const coastRoad=(x,z)=>min(abs(x),abs(z-7-.46*sin(x*.3)),
  abs(z+23-5*sin(x*.15)),abs(z-33+7*cos(x*.15)),abs(x-46-3*sin(z*.22)))
export function coastHeight(x,z){
  const sea=-11.3-.21*(1+sin(z*.75))
  if(x<sea)return max(-2.1,(x-sea)*1.18+.13)
  const harbor=ease(16,9,hypot(x,z-7))
  const wave=sin(x*.291+z*.188)*.69+cos(z*.352-x*.21)*.47+sin(z*.047+x*.115)*1.08
  const ridge=ease(-9,9,x)*(1.93+wave+ease(14,38,-z)*3.4+2.7*ease(44,64,x))
  return max(.12,.15+ridge)*(1-harbor)+.52*harbor
}
export function heightAt(x,y,zone='field'){
  if(zone==='coast')return coastHeight(x,y)
  if(zone!=='field')return 0
  if(abs(y+29)<=6&&abs(x)<1.95)return bridgeLevel(y)
  if(x<=-10&&x>=-16&&abs(y-2)<.88)return .065
  return terrain(x,y)
}

// Tree placements and collision cylinders are generated together from an integer
// seed. Separate axes for roads keep a continuous north/south and east/west route.
export const groves=[
  [-9.54,11.35,4.05,0],[-9.72,15.8,4.46,1],[-8.79,5.8,4.18,1],[-8,-10,6,2],
  [-9,-8,4,1],[-3.65,-15.6,4.85,0],[8.8,7,5,2],[8.82,14.24,5.32,0],
  [12,-9,6,1],[9,-6,4,0],[8,18,5,1],[10,17,6,1],[4,-14,6,1],[9,-12,6,0],
  [-7.7,18.7,5.2,2],[5.8,20.4,5.3,0]
]
const clearings=[[0,-63,13],[0,-8,7],[0,31,5],[12,38,4],[28,27,5],[7,-20,4],
  [30,2,5],[48,-15,5],[4,-40,6],[51,23,5],[0,-29,8],[15,2,7]]
const intersects=(points,x,y)=>points.some(([u,v,r])=>(x-u)**2+(y-v)**2<r*r)
let seed=43791
const next=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
for(let i=0;i<980&&groves.length<183;i++){
  const x=next()*77-10.5,y=next()*129-77.5
  if((x<17&&y>-18&&y<22)||road(x,y)<2.4||abs(x)<2.8||abs(y-2)<2.9)continue
  if((x<23&&abs(y+29)<7)||intersects(clearings,x,y))continue
  if(groves.some(([u,v])=>(x-u)**2+(y-v)**2<(x>25?18:32)))continue
  const name=region(x,y)
  const kind=(name==='Emberwood'||name==='Aurora Quay'||(name==='Thornwake Thicket'&&x>24))?2:name==='Starfall Rise'?1:next()<.45?0:3
  groves.push([x,y,3.6+next()*(kind===1?6:4.32),kind])
}
// Preserve original tree placements everywhere except at the new buildings.
for(let i=groves.length-1;i>=0;i--)if(hypot(groves[i][0]-49,groves[i][1]-2)<9.72)groves.splice(i,1)
export const quayHouses=[[44,-2.5,1.76],[54,-3.6,1.87],[44,6.7,1.65],[54,7.2,1.74],[58.7,2,1.62]]
export const mirrorHouses=[[-5,2,1.87],[5.2,2,1.96],[6.7,11.4,1.72],[-5.7,12.2,1.91],
  [-8.7,18,1.48],[-4.6,-3.8,1.68],[5.9,-4.7,1.64]]
export const coastTrees=[]
for(let i=0;i<840&&coastTrees.length<128;i++){
  const x=next()*76-10,z=next()*127-76
  if(hypot(x,z-7)<14||coastRoad(x,z)<2.4||abs(x)<3||abs(z-7)<3)continue
  if(coastTrees.some(([u,v])=>(x-u)**2+(z-v)**2<32))continue
  coastTrees.push([x,z,3+next()*4.6,next()])
}
const coastSites=[...NODES.filter(p=>p.zone==='coast').map(p=>[p.x,p.y]),
  ...spawns.filter(p=>p[3]==='coast').map(p=>[p[1],p[2]])]
for(let i=coastTrees.length-1;i>=0;i--){
  const [x,z]=coastTrees[i]
  if(coastSites.some(([u,v])=>hypot(x-u,z-v)<3.2))coastTrees.splice(i,1)
}
const coastSolids=[...mirrorHouses,...coastTrees.map(([x,z,h])=>[x,z,.19+h*.044])]
const solids=[...quayHouses,...huts,...stalls,...pillars,...groves.map(([x,y,h])=>[x,y,.19+h*.045])]
for(const side of [-1,1])for(let i=0;i<3;i++)solids.push([13+i*1.8,2+side*2.84,1.66])
// Spatial bins keep movement checks local even when the canopy gets dense.
const cell=(x,y)=>Math.floor(x/6)+64*Math.floor(y/6)
function index(obstacles){
  const bins=new Map()
  for(const point of obstacles){
    const [x,y,r]=point
    for(let u=Math.floor((x-r)/6);u<=Math.floor((x+r)/6);u++)
      for(let v=Math.floor((y-r)/6);v<=Math.floor((y+r)/6);v++){
        const k=u+64*v
        if(!bins.has(k))bins.set(k,[])
        bins.get(k).push(point)
      }
  }
  return bins
}
const bins=index(solids), coastBins=index(coastSolids)
export function walkable(x,y,zone='field'){
  if(!Number.isFinite(x)||!Number.isFinite(y))return false
  const rect=ZONES[zone]?.bounds
  if(!rect||x<rect[0]||x>rect[2]||y<rect[1]||y>rect[3])return false
  if(Object.hasOwn(islands,zone))return islandWalk(x,y,zone)
  if(zone==='arena')return true
  if(zone==='coast')return !intersects(coastBins.get(cell(x,y))||[],x,y)
  if(zone!=='field')return !intersects(minePosts,x,y)
  if(x<18&&abs(y+29)<5.66&&abs(x)>1.52)return false
  return !intersects(bins.get(cell(x,y))||[],x,y)
}
