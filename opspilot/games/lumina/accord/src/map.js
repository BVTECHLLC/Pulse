import {bellPorts} from './bellspire.js'
import {outports} from './outer-isles.js'
// Distances in metres. North = −Z. Coordinates are used by both the navigator and the simulation.
export const zones={
 ...bellPorts,
 ...Object.fromEntries(Object.entries(outports).map(([id,{name,route,description,rating,guardian}])=>[id,{name,route,description,rating,sub:guardian}])),
 harbor:{name:'Lumina Harbor',sub:'Honeybell village',rating:0,route:'H',description:'Tend the garden, visit friends and furnish your cottage.'},
 orchid:{name:'Orchid Wilds',sub:'The pollinator’s road',rating:1,route:'G',description:'Follow the moths to the Petal Sigil. Hunt the Briar Matriarch.'},
 ember:{name:'Emberblast Citadel',sub:'Powder district',rating:2,route:'A',description:'Chain powder kegs to break the siege. Watch the rooftops.'},
 caldera:{name:'Shattered Caldera',sub:'The Ruinlands',rating:4,route:'B',description:'Cross the lava rifts. Challenge the crystal wing and the demolisher.'},
 frost:{name:'Frostpine Outpost',sub:'Snowbell Reach',rating:3,route:'C',description:'Shatter the ice and seek the winter guardian for holiday loot.'},
 gale:{name:'Galehaven',sub:'The clockwork city',rating:3,route:'I',description:'Buy explosives on the quay. Raid the Brass Admiral’s vaults and recover the Brass Sigil.'},
 lagoon:{name:'Starling Depths',sub:'The drowned choir',rating:4,route:'J',description:'Find the Star Sigil beyond the coral. Face the Sunken Oracle beneath the bells.'},
 sea:{name:'Nine Shores',sub:'The Tidebound Passage',rating:0,route:'D',description:'Pilot a skiff, fish the shoals and moor at sixteen ports.'},
 arena:{name:'Sunspire Arena',sub:'The dueling circle',rating:1,route:'E',description:'Meet a sparring partner for an opt-in duel. Spectators stay safe.'},
 settlement:{name:'Willowstead',sub:'The founders’ strand',rating:0,route:'F',description:'Gather supplies, build a homestead and visit other settlements.'}
}
export const houses=[
 ['home','Honeybell Cottage',-11,-10,6,5],['manor','Stonewake Manor',-19,3,6,6],
 ['chalet','Hollylight Chalet',0,-15,7,6],['library','Starfall Observatory',18,-12,7,6],
 ['inn','The Gilded Gull',10,-7,7,6],['forge','Flint’s Forge',19,3,6,5],['market','Crystal Market',11,10,6,5]
].map(([id,name,x,z,w,d])=>({id,name,x,z,w,d}))
export const plots=Array.from({length:12},(_,id)=>({id,x:-11.5+2*(id%4),z:-4+2*Math.floor(id/4)}))
export const sites=[['pond','Fisher’s pier',-6,19],['wild','Wild berries',-17,12],['fir','Silver firs',-20,-8],['ore','Lumen vein',18,14],['orchard','Apple grove',-10,10],['well','Garden well',-14,-2]].map(([id,name,x,z])=>({id,name,x,z}))
export const npcHomes={mira:{x:-9,z:-6},pipkin:{x:-4,z:1},clove:{x:8,z:-2},flint:{x:17,z:7},lark:{x:-1,z:-9},finch:{x:3,z:16},rosie:{x:-14,z:7},pearl:{x:7,z:10},ivo:{x:17,z:-6}}
export const wharves=[
 {id:'shipyard',action:'shipyard',name:'Tideglass Shipyard',x:-13.5,z:31.5,range:3.2},
 {id:'challenges',action:'challenges',name:'Sunflare Ring',x:13.5,z:31.5,range:3.2}
]
export const wharfSize={width:13,length:12,bridge:3.8,shore:19}
export const dock={x:0,z:22}
export const entrance=h=>({x:h.x,z:h.z+h.d/2+.8})
export const exit={x:0,z:4}

const terrain={glassfin:'frost',wicklight:'frost',bellspire:'frost',rime:'frost',cinder:'caldera',falls:'harbor',solar:'harbor',orbit:'frost',sea:'harbor',settlement:'harbor',orchid:'harbor',arena:'ember',gale:'ember',lagoon:'frost'}
export const terrainMap=id=>terrain[id]||id
export const settlementPlots=Array.from({length:8},(_,id)=>({id,x:id%2?10:-10,z:-17+9*Math.floor(id/2)}))
export const settlementSites=[
 ['pine',-18,-11,'Timber grove'],['quarry',18,-11,'Stone quarry'],
 ['grove',-18,7,'Cider orchard'],['dock',15,18,'Angler’s dock']
].map(([id,x,z,name])=>({id,x,z,name,kind:id}))
