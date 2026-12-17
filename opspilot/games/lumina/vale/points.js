import {GATES,NODES,MISSIONS,PRIME} from './luminaConfig.js'
import {islandPoints} from './archipelago.js'
// Shared, immutable world interactions. The realm makes the final range check.
export const points = [
 ['orra',-.95,9,'Orra','Talk to the bellkeeper',3],
 ['fish',-10,2,'Fishing pier','Cast a line',3],
 ['ore',10,2,'Gold seam','Mine gold',3],
 ['shop',-3,14,'Pip • Merchant','Trade with Pip',2.6],
 ['craft',3,6,'Sella • Smith','Use the forge',2.6],
 ['bounty',3,15,'Reed • Ranger','View contracts',2.6],
 ['ore1',-6,-5,'Glint vein','Mine gold',3,'mine'],
 ['ore2',6,-16,'Crown vein','Mine gold',3,'mine']
].map(([id,x,y,name,verb,range,zone='field'])=>Object.freeze({id,x,y,name,verb,range,zone})).concat(GATES,NODES,MISSIONS,[PRIME],islandPoints)
export function nearest(p) {
 let best=null,dist=Infinity
 for(const point of points){
   if((p.zone||'field')!==point.zone)continue
   const d=Math.hypot(p.x-point.x,p.y-point.y)
   if(d<=point.range&&d<dist){best=point;dist=d}
 }
 return best
}

