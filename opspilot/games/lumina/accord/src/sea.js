// Shared chart. Port coordinates are navigable approaches on the seaward
// side of the pier. Positive Z is south. Islands include a hull clearance.
export const bounds={left:-52,right:52,top:-72,bottom:24}
export const islands=[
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
  ['spire','Storm Crown',14,-50,4],
  ['orchid','Orchid Wilds',-41,13,4],
  ['lagoon','Starling Depths',33,12,5]
].map(([id,name,x,z,r])=>({id,name,x,z,r}))
export const ports=[
  ['harbor','Lumina Harbor',0,22],['orchid','Orchid Wilds',-41,19],
  ['ember','Emberblast Citadel',-33,-35],['gale','Galehaven',42,-6],['lagoon','Starling Depths',33,19],
  ['caldera','Shattered Caldera',30,-35],['frost','Frostpine Outpost',0,-57]
].map(([id,name,x,z])=>({id,name,x,z,range:4}))
export const hotspots=[
  ['pearl','Pearl shallows',0,6],['kelp','Honeykelp beds',-24,-18],
  ['reef','Coral shelf',24,-18],['lantern','Lantern trench',-6,-43],['ice','Glacier run',40,-53]
].map(([id,name,x,z])=>({id,name,x,z,range:3.4}))
export function isOpenSea(x,z){
  if(!Number.isFinite(x+z)||x<bounds.left||x>bounds.right||z<bounds.top||z>bounds.bottom)return false
  if(x>2.1&&x<5.9&&z>19.4)return false
  // The beacons sit behind each usable approach. Stop the bow before it
  // reaches the planks, even where the hull clears the circular shoreline.
  for(const p of ports){
    const inland=(z-p.z)*(p.id==='harbor'?1:-1)
    if(inland>1.36&&inland<7&&Math.abs(x-p.x)<2.12)return false
  }
  for(const i of islands){
    const dx=x-i.x,dz=z-i.z
    if(dx*dx+dz*dz<(i.r+.82)**2)return false
  }
  return true
}
