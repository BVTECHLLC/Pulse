// A crossing is a navigable approach to an island represented on both charts.
// Walking, steering and fishing stay under the sea simulation's authority.
// Only a connected Portal traveler can continue through an outer buoy.
import {points as localPoints,closest as localClosest,dist} from './sim.js'
export const outerPorts=[
 ['harbor','Honeybell Harbor',-10,22],
 ['bloom','Petal Isle',-16,9],
 ['shoal','Pearl Strand',16,8],
 ['mist','Moonpine Isle',-4,-14],
 ['sun','Sunspoke Cay',-40,-2],
 ['frost','Snowbell Reach',-10,-61],
 ['willow','Willowstead · Shared meadows',-31,45]
].map(([id,port,x,z])=>({id,port,x,z,range:3,action:'cross',name:'Dock · '+port}))
export function points(s){
 return s.landings?[...localPoints(s),...s.landings]:localPoints(s)
}
export function closest(s){
 if(!s.landings)return localClosest(s)
 return points(s).filter(q=>dist(q,s.self)<=q.range).sort((a,b)=>dist(a,s.self)-dist(b,s.self))[0]
}
