import {progressInTown} from './frontier-houses.js'
import {outports} from './outer-isles.js'
import quests from './data/lore/quests.json' with {type:'json'}
import {prizes} from './voyage.js'
const guardians=Object.keys(prizes)
// The existing quest, guardian and fishing records are the source of truth.
// Old characters receive their earned equipment immediately, without a migration.
const number=n=>Number.isSafeInteger(n)&&n>0?n:0
export function record(p){
 return {
  quests:quests.filter(q=>p.claims?.[q.id]===true).length+
   Object.keys(outports).reduce((n,id)=>n+progressInTown(p,id)+Number(p.frontier?.[id]?.open===true)+Number(p.frontier?.[id]?.helped===true),0),
  bosses:guardians.filter(id=>number(p.bosses?.[id])).length,
  catches:number(p.skills?.fishing),
  wins:number(p.duelStats?.sea),
  watch:Number(p.catalog?.['bell:finale']===true)+Number(p.catalog?.['bell:lenses']===true),
  purchased:p.outfitter?.owned
 }
}
export const liveries=[
 // id, name, emblem, hull & rigging, sail, luminous highlight, unlock condition
 ['star','North Star','Compass',0x107575,0xfff0ce,0x6eecd9],
 ['kitten','Cat’s Cradle','Moon',0x9c4863,0xffd7c7,0xffbc86],
 ['yule','Holly Bell','TreePine',0xb62645,0x145643,0xffefcb],
 ['bloom','Flower Crown','Flower2',0xb1417b,0x583576,0xffacd6,'quests',2,'quests'],
 ['pearl','Moon Pearl','FishSymbol',0x337dda,0xd2fbff,0x84b5ff,'catches',12,'catches'],
 ['ember','Emberwing','Flame',0xd24825,0x471b29,0xffb044,'bosses',1,'guardian'],
 ['tempest','Tempest','Zap',0x4e53bb,0x152946,0x7cf4ff,'bosses',3,'different guardians'],
 ['watch','Iona’s Watch','Clock',0x168d86,0x19274c,0xffdc83,'watch',2,'throne & beacon'],
 ['regal','Sea King','Trophy',0xe3a53e,0x251946,0xffed9f,'wins',2,'sea wins']
].map(([id,name,symbol,trim,sail,glow,key,goal,label])=>({id,name,symbol,trim,sail,glow,key,goal,label}))
export const dyes={original:0,lagoon:0x00bcb4,rose:0xe44675,iris:0x9766ee,sun:0xefac32,ice:0x9cdcff,jade:0x5bc466}
export const skinFor=id=>liveries.find(q=>q.id===id)||liveries[0]
export const available=(skin,earned)=>!skin.key||earned[skin.key]>=skin.goal

// The same keel clearance, fittings and helm response apply across silhouettes.
// Preserve the absence of a hull field in legacy saves and compact peer packets.
export const hulls=[
 {id:'swift',name:'Swift',kind:'Day sailer',symbol:'Sailboat',detail:'Gilded oars and a single lateen sail.'},
 {id:'turtle',name:'Tideback',kind:'Turtle warship',symbol:'Shield',detail:'A scalloped jade shell with twin brass flippers.'},
 {id:'catamaran',name:'Mistral',kind:'Catamaran',symbol:'Wind',detail:'Twin wave cutters beneath curved wing sails.'},
 {id:'frigate',name:'Bellwether',kind:'Frigate',symbol:'Ship',detail:'Square sails and a lantern-lit stern gallery.'}
]
export const hullFor=id=>hulls.find(q=>q.id===id)||hulls[0]

// Each tier has a solo route and a PvP route. A hull swap never consumes an unlock.
export function equipment({quests,bosses,catches,wins,purchased}){
 const tier=(n,steps)=>steps.filter((limit,i)=>n>=limit||wins>=[1,3,6][i]).length
 const bought=rig=>[3,2,1].find(i=>purchased?.[rig+i]===true)||0
 return {cannon:Math.max(bought('cannon'),tier(quests,[1,4,8]),tier(bosses,[1,2,3])),armor:Math.max(bought('armor'),tier(catches,[3,10,24]))}
}
export function fleetStats(p){
 const max=equipment(record(p)),f=p.fleet||{}
 const level=k=>Number.isInteger(f[k])&&f[k]>=0?Math.min(max[k],f[k]):max[k]
 return {cannon:level('cannon'),armor:level('armor')}
}
export function initFleet(p){
 const f=p.fleet||{},skin=skinFor(f.skin),earned=record(p),max=equipment(earned)
 p.fleet={skin:available(skin,earned)?skin.id:'star',dye:typeof f.dye==='string'&&Object.hasOwn(dyes,f.dye)?f.dye:'original'}
 if(f.hull&&hullFor(f.hull)!==hulls[0])p.fleet.hull=f.hull
 for(const k of ['cannon','armor'])if(Number.isInteger(f[k])&&f[k]>=0&&f[k]<=max[k])p.fleet[k]=f[k]
}
export function fleetAct(p,{id,item}){
 if(p.duel||p.arena)return 'Finish your duel before refitting.'
 const f=p.fleet
 if(id==='hull'){
  const q=hullFor(item)
  if(item!==q.id)return 'Unknown ship design.'
  if(q===hulls[0])delete f.hull
  else f.hull=q.id
  return q.name+' · '+q.kind
 }
 if(id==='skin'){
  const q=skinFor(item)
  if(q.id!==item||!available(q,record(p)))return 'That hull is still locked.'
  f.skin=item
  return q.name+' equipped'
 }
 if(id==='dye'&&typeof item==='string'&&Object.hasOwn(dyes,item)){
  f.dye=item
  return 'Rigging and hull recolored'
 }
 if(id!=='armor'&&id!=='cannon')return
 if(item==='auto')delete f[id]
 else if(typeof item==='string'&&/^[0-3]$/.test(item)&&+item<=equipment(record(p))[id])f[id]=+item
 else return 'Earn that upgrade before fitting it.'
 return (id==='armor'?'Armor plates':'Deck cannons')+' · Tier '+fleetStats(p)[id]
}
// Peers see only the equipped appearance and tiers.
export function fleetView(p){
 return p.zone==='sea'?{skin:p.fleet.skin,dye:p.fleet.dye,...(p.fleet.hull?{hull:p.fleet.hull}:{}),...fleetStats(p)}:undefined
}
