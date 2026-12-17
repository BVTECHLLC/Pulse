// A player beside a bed can work the whole garden from a single viewpoint.
// Keep the shop, gifts, quests, shipping, and travel at their own locations.
import {beds} from './archipelago.js'
import {farmCrops} from './hearth.js'

export function inGarden(p){
 return p?.zone==='harbor'&&beds.some(b=>Math.hypot(p.x-b.x,p.y-b.y)<=b.range)
}
export function gardenReach(p,spot,action){
 if(!spot||spot.zone!=='harbor'||!inGarden(p))return false
 if(spot.kind==='garden')return ['plant','water','harvest'].includes(action)
 if(spot.id==='well')return ['collectAll','waterAll'].includes(action)
 return spot.id==='mira'&&action==='rest'
}
export function bedState(plot){
 if(!plot.crop)return 'empty'
 if(plot.age>=farmCrops[plot.crop].days)return 'ripe'
 return plot.water?'growing':'dry'
}
export function bedAt(ground){
 if(!ground)return -1
 return beds.findIndex(b=>Math.abs(b.x-ground.x)<=1&&Math.abs(b.y-ground.y)<=1)
}
