// Server-only projections of a single traveler's Honeybell stock and garden.
// Only names with the same meaning on both shores are interchangeable. In
// particular, a named fish, sea glass, Cedar, Obsidian, Prism or ammunition
// stays in its own bag for the island recipes. No conversion on each crossing.
import {crops,villagers} from '../src/town.js'
import {catchList} from '../src/riding.js'

const varieties=Object.keys(crops)
const supplies=[...varieties.flatMap(k=>[k,crops[k].seed]),
  'apple','honey','fir','bramble','jam','soup','tea','skewer',
  'chimes','lantern','sprig','garland']
const campStock={wood:'timber',meals:'meals',scrap:'scrap'}
const skills=['Gardening','Foraging','Fishing','Cooking','Crafting']
const amount=n=>Number.isSafeInteger(n)&&n>0?n:0
const stackLimit=1e6
const best=(a,b)=>Math.max(amount(a),amount(b))

// These values never go down. Reconcile per crop, then derive the wildcard.
// Preserve album, story and quest state without firing any reward callbacks.
function discoveries(row,p) {
  const f=row.farm
  if(!f.harvests)f.harvests=Object.fromEntries(varieties.filter(k=>amount(f.bag[k])).map(k=>[k,f.bag[k]]))
  let total=0
  for(const k of varieties){
    const key='harvest:'+k, n=best(f.harvests[k],p.counts[key])
    if(n)f.harvests[k]=p.counts[key]=n
    total+=n
  }
  if(total)p.counts['harvest:*']=best(total,p.counts['harvest:*'])
  for(const k of skills) {
    const key=k.toLowerCase()
    p.skills[key]=best(p.skills[key],f.skills[k])
    f.skills[k]=Math.min(50,p.skills[key]) // island professions cap at level 6
  }
  for(const k of Object.keys(villagers))f.bonds[k]=p.bonds[k]=Math.min(5,best(f.bonds[k],p.bonds[k]))
  const tides=row.tasks.tides??={bag:{'Star seed':2,'Sun seed':1},book:[]}
  const book=new Set([...(tides.book||[]),...(p.fishBook||[])])
  tides.book=[...book]
  p.fishBook=catchList.filter(k=>book.has(k))
  p.moonElk=!!(p.moonElk||tides['Moon elk']||p.fishBook.length===catchList.length)
  if(p.moonElk)tides['Moon elk']=true
}

function bed(crop='',age=0,water=false) {
  if(!crop)return {crop:'',age:0,days:0,duration:0,ready:false,water:false,color:'#6d422c'}
  if(!Object.hasOwn(crops,crop)||!Number.isFinite(age)||age<0)throw Error('Invalid garden bed')
  const {days,duration,color}=crops[crop]
  return {crop,age:Math.min(duration,age),days,duration,ready:age>=duration,water:!!water,color}
}

function importBeds(f,p,initial){
  const reserve=p.gardenReserve||[]
  for(const [i,old] of f.plots.entries()){
    const rest=old.partial&&old.crop===old.partial.crop ? old.partial.seconds : 0
    const incoming=bed(old.crop,(old.age??0)*12+rest,old.water)
    const prev=p.plots[i]
    if(initial&&prev?.crop){
      if(!incoming.crop)continue
      if(incoming.crop===prev.crop){
        p.plots[i]=bed(prev.crop,Math.max(incoming.age,prev.age),incoming.water||prev.water)
        continue
      }
      // Two previously independent gardens can have different crops at the
      // same index. Move the displaced plant to a free bed, preserving growth.
      reserve.push(bed(prev.crop,prev.age,prev.water))
    }
    p.plots[i]=incoming
  }
  for(let i=0;reserve.length&&i<p.plots.length;i++){
    if(!p.plots[i].crop)p.plots[i]=reserve.shift()
  }
  if(reserve.length)p.gardenReserve=reserve
  else delete p.gardenReserve
}

// Run with initial=true only for a pre-existing split save. After the first
// merge, the active coast owns consumables, including depleted stacks.
export function toHarbor(row,p,initial=false){
  const f=row.farm,camp=row.tasks.camp
  discoveries(row,p)
  for(const k of supplies){
    const held=amount(f.bag[k])+amount(f.reserveStock?.[k])
    // The split importer also counted Cedar as fir. Cedar is still intact.
    const prior=k==='fir'?amount(p.inv.fir)-amount(row.tasks.tides.bag?.Cedar):p.inv[k]
    const n=initial?best(held,prior):held
    if(n)p.inv[k]=n
    else delete p.inv[k]
  }
  if(p.decor&&!p.inv[p.decor])p.decor=''
  if(camp) {
    for(const [k,key] of Object.entries(campStock)){
      p.inv[key]=initial?best(camp[k],p.inv[key]):amount(camp[k])
    }
    p.settlement.harvest=best(camp.harvest,p.settlement.harvest)
  }
  importBeds(f,p,initial)
  if(initial)toShores(row,p)
  return p
}

export function toShores(row,p) {
  const f=row.farm
  discoveries(row,p)
  // The older shipping crate accepts up to one million units in a stack.
  // Keep excess in storage and refill on future crossings, without truncation.
  const reserve={}
  for(const k of supplies) {
    const n=amount(p.inv[k])
    if(n)f.bag[k]=Math.min(n,stackLimit)
    else delete f.bag[k]
    if(n>stackLimit)reserve[k]=n-stackLimit
  }
  if(Object.keys(reserve).length)f.reserveStock=reserve
  else delete f.reserveStock

  const camp=row.tasks.camp??={ammo:8,gun:'Knife',kills:0}
  for(const [k,key] of Object.entries(campStock))camp[k]=amount(p.inv[key])
  camp.harvest=best(camp.harvest,p.settlement.harvest)

  for(const [i,q] of p.plots.entries()){
    const b=f.plots[i]??={}
    const {crop,age,water}=bed(q.crop,q.age,q.water)
    Object.assign(b,{crop,age:Math.floor(age/12),water,tilled:!!(b.tilled||crop)})
    // One island night equals 12 harbor seconds. Keep the integer night
    // display and carry sub-night growth through any number of crossings.
    if(age%12)b.partial={crop,seconds:age%12}
    else delete b.partial
  }
  return row
}
