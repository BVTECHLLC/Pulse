// The server and the menu read the same plans. Only the server spends materials.
// Coordinates are integral metres, rotation is measured in whole degrees.
import {outfitBonus} from './merchandise.js'
import {plots} from './map.js'
import {fish} from './angling.js'
import {tuning,prizes,rarities} from './voyage.js'
import {outports} from './outer-isles.js'
import {guardianRelics as expeditions} from './relics.js'
import crops from './data/lore/crops.json' with {type:'json'}

const {farm,decor}=tuning
const range=(x,z,q,r)=>Math.hypot(q.x-x,q.z-z)<=r
const own=(o,k)=>typeof k==='string'&&Object.hasOwn(o,k)
const count=n=>Number.isSafeInteger(n)&&n>=0?n:0
export const designs={
 sprinkler:{name:'Rainwheel',icon:'CloudRain',cost:{ore:2,crystal:4},detail:'Waters growing beds within '+farm.sprinkler+' m.'},
 brazier:{name:'Starfire brazier',icon:'Flame',cost:{ore:2,bramble:1,crystal:3},detail:'A bronze hearth fed by blue flame.'},
 arch:{name:'Wildrose arch',icon:'Flower2',cost:{rose:1,fir:2,crystal:4},detail:'Walk beneath its flowering branches.'},
 banner:{name:'Harbor pennant',icon:'Flag',cost:{crystal:4},detail:'An indigo swallowtail trimmed in gold.'},
 dock:{name:'Fishing dock',icon:'Anchor',cost:{fir:3,fish:2,crystal:6},detail:'A low boardwalk for the waterfront.'},
 trophy:{name:'Guardian effigy',icon:'Trophy',cost:{raidDust:2,shard:1},detail:'A winged guardian cast from raid spoils.'}
}
export const supplies={
 wardDraught:{name:'Pearl ward',icon:'Shield',cost:{turnip:1,essence:1},timer:'shield',seconds:12,detail:'Shield against incoming damage for 12s.'},
 sonarFlare:{name:'Sonar flare',icon:'Waves',cost:{fish:1,honey:1},timer:'sonar',seconds:90,detail:'Improves your catch for 90s at sea.'},
 attunement:{name:'Attunement kit',icon:'Gem',cost:{raidDust:1,carrot:1,ore:1},timer:'charmTime',seconds:180,detail:'Forge a charm for +10% damage against monsters for 3 min.'}
}
// The open spaces between these pads leave a continuous path to every
// garden row, doorway and villager, even when every pad is occupied.
export const districts=[
 {name:'Orchard',cols:4,rows:[[-13,3],[-10,3],[-7,3],[-2,3],[-13,5],[-10,5],[-7,5],[-4,5]]},
 {name:'North walk',cols:4,rows:[[-13,-6],[-7,-7],[-4,-7],[4,-7],[-17,-4],[-17,-2],[12,-2],[14,-2]]},
 {name:'Quayside',cols:4,rows:[[-8,14],[5,15],[8,15],[16,15],[-9,19],[8,19],[11,19],[14,19]]}
]
export const pads=districts.flatMap(d=>d.rows.map(([x,z])=>({x,z,district:d.name})))
export const museum={action:'homestead',id:'museum',x:6,z:11,range:2,name:'Trophy gallery'}
// Soil patches are 1.76 m wide. A jet reaching the edge waters the bed.
function reaches(pad,plot){
 return Math.hypot(Math.max(0,Math.abs(pad.x-plot.x)-.88),Math.max(0,Math.abs(pad.z-plot.z)-.88))<=farm.sprinkler
}
function legalSpot(pad,kind){
 if(!pad||!decor.types.includes(kind)||!own(designs,kind))return false
 if(pad.x%decor.grid||pad.z%decor.grid)return false
 if(kind==='dock')return pad.z===19
 if(kind==='sprinkler')return plots.some(q=>reaches(pad,q))
 return true
}
export function blockedBy(pad,angle,kind,x,z){
 if(kind==='dock')return false
 if(kind==='arch'){
  const a=angle*Math.PI/180,dx=Math.cos(a)*.76,dz=-Math.sin(a)*.76
  return range(x+dx,z+dz,pad,.39)||range(x-dx,z-dz,pad,.39)
 }
 return range(x,z,pad,kind==='banner'?.49:.74)
}
export function collidesDecor(p,x,z){
 if(p.zone!=='harbor')return false
 if(Math.abs(x-museum.x)<1.68&&Math.abs(z-11.9)<.53)return true
 const all=p.furniture
 if(all)for(let i=0;i<all.length;i++){
  const q=all[i]
  if(Math.abs(q.x-x)<=1.2&&Math.abs(q.z-z)<=1.2&&blockedBy(q,q.angle,q.kind,x,z))return true
 }
 return false
}
const creatureNames={ray:'Moonveil ray',dolphin:'Reef dolphin',turtle:'Sea turtle',leviathan:'Leviathan'}
const foes={brawler:'Brass knuckle',archer:'Roofbow',sapper:'Ash sapper',wolf:'Rimefang',wisp:'Gloam wisp',
 ray:'Moonveil ray',colossus:'Vaultheart',wyvern:'Cinderwing',breaker:'Riftbreaker',yule:'Briarhart',
 ...Object.fromEntries(Object.values(expeditions).map(e=>[e.boss,e.name]))}
const relics={...Object.fromEntries(Object.entries(outports).map(([id,q])=>[id,q.name+' beacon'])),
 ...Object.fromEntries(Object.values(expeditions).map(e=>[e.relic,e.title])),
 kestrel:'Kestrel lantern',scribe:'Scribe lantern',aurora:'Aurora lantern',
 ironSeal:'Marshal’s seal',feather:'Prism feather',crownstone:'Riftstone',gift:'Snowbell parcel',
 petal:'Petal Sigil',star:'Star Sigil',brass:'Brass Sigil'}
const categories={
 fish:fish.map(f=>f.name),creature:creatureNames,enemy:foes,
 trap:{spinner:'Startle vortex',plate:'Rune plate',rune:'Pulse stone'},relic:relics,
 loot:Object.fromEntries(Object.entries(prizes).flatMap(([kind,table])=>
   table.map((item,i)=>[kind+':'+rarities[i],item+' · '+rarities[i]])))
}
export const exhibits=Object.fromEntries(tuning.catalog.flatMap(type=>
 Object.entries(categories[type]).map(([id,title])=>[type+':'+id,{title,type}])))
export const titles=['','Tidewatcher','Curator of Echoes','Star Archivist']
export const milestones=[5,15,30]
function updatePerks(p){
 const kinds=new Set(p.furniture.map(q=>q.kind)).size
 p.comfort=Number(kinds>=2)+Number(kinds>=4)
 p.museumRank=milestones.filter(n=>Object.keys(p.donated).length>=n).length
 if(!titles.slice(0,p.museumRank+1).includes(p.museumTitle))p.museumTitle=''
}
export function learnFinds(p){
 for(const [i,f] of fish.entries())if(p.angling?.best?.[i]||p.fishBook?.includes(f.name))p.catalog['fish:'+i]=true
 for(const kind in foes)if(p.counts?.['kill:'+kind]||p.bosses?.[kind])p.catalog['enemy:'+kind]=true
 if(p.catalog['enemy:ray'])p.catalog['creature:ray']=true
 for(const key in relics)if(p.inv?.[key]||p.sigils?.[key])p.catalog['relic:'+key]=true
}
// Peers are other trusted saves on the same roster. Share discoveries only,
// never items, balances, carried buffs, plants or the placement of furniture.
export function shareCatalog(p,peers=[]){
 p.catalog??={}
 p.donated??={}
 for(const peer of peers){
  if(!peer)continue
  const source={...peer,catalog:{...peer.catalog}}
  learnFinds(source)
  for(const key in exhibits){
   if(key.startsWith('relic:')&&Object.hasOwn(outports,key.slice(6)))continue // Personal chart rewards
   if(source.catalog[key]===true)p.catalog[key]=true
   if(source.catalog[key]===true&&source.donated?.[key]===true)p.donated[key]=true
  }
 }
 if(p.furniture)updatePerks(p)
 return p
}
export function initHomestead(p){
 p.catalog??={}
 p.mastery??={}
 p.sonar=Math.min(90,countTime(p.sonar))
 p.charmTime=Math.min(180,countTime(p.charmTime))
 learnFinds(p)
 p.donated=Object.fromEntries(Object.keys(p.donated||{}).filter(k=>own(exhibits,k)&&p.catalog[k]&&p.donated[k]===true).map(k=>[k,true]))
 const seen=new Set()
 p.furniture=(Array.isArray(p.furniture)?p.furniture:[]).filter(q=>{
  const pad=pads.findIndex(a=>a.x===q?.x&&a.z===q?.z)
  if(seen.has(pad)||!legalSpot(pads[pad],q?.kind)||!Number.isInteger(q.angle)||q.angle<0||q.angle>=360)return false
  seen.add(pad)
  return true
 })
 for(const k in crops)p.mastery[k]=Math.max(count(p.mastery[k]),count(p.counts['harvest:'+k]))
 for(const k of ['ore','fir','wild','orchard'])p.mastery[k]=Math.max(count(p.mastery[k]),count(p.counts['gather:'+k]))
 updatePerks(p)
}
const countTime=n=>Number.isFinite(n)&&n>0?n:0
const stored=kind=>'stored_'+kind
export const furnitureAt=(p,pad)=>p.furniture.find(a=>a.x===pad.x&&a.z===pad.z)
export const covered=pad=>plots.filter(q=>reaches(pad,q))
export const hasMaterials=(p,cost)=>Object.entries(cost).every(([k,n])=>count(p.inv[k])>=n)
export const stocked=(p,kind)=>count(p.inv[stored(kind)])
export const canPlace=(p,pad,kind)=>legalSpot(pad,kind)&&!furnitureAt(p,pad)
function spend(p,cost){
 if(!hasMaterials(p,cost))return false
 for(const [key,n] of Object.entries(cost))p.inv[key]-=n
 return true
}
function announce(p,ctx,type,msg){
 ctx.emit?.({type,x:p.x,z:p.z,zone:p.zone,who:p.id,to:p.id})
 return msg
}
export function homesteadAct(p,{id,item},ctx={}){
 if(!(p.hp>0)||p.travel||p.zone==='arena'||typeof item!=='string')return 'Wait until you are safe.'
 const [verb,key,deg,extra]=item.split(':')
 if(verb==='use'&&own(supplies,key)){
  const s=supplies[key]
  if(key==='sonarFlare'&&p.zone!=='sea')return 'Launch your skiff to use sonar.'
  if(p[s.timer]>0)return s.name+' is already active.'
  if(!spend(p,{[key]:1}))return 'Craft this supply in Lumina Harbor.'
  if(key==='wardDraught')p.ward=null
  p[s.timer]=s.seconds
  return announce(p,ctx,'heal',s.name+' · '+s.seconds+'s')
 }
 if(verb==='title'){
  const choice=titles.slice(0,p.museumRank+1)
  if(!/^\d$/.test(key)||Number(key)>=choice.length)return 'Title not unlocked.'
  p.museumTitle=choice[key]
  return p.museumTitle||'Title hidden'
 }
 if(p.zone!=='harbor')return 'Return to Lumina Harbor to tend your homestead.'
 if(verb==='exhibit'){
  const name=item.slice(8)
  if(!own(exhibits,name)||!p.catalog[name]||p.donated[name])return 'Choose a new discovery.'
  const old=p.museumRank
  p.donated[name]=true
  updatePerks(p)
  if(old<p.museumRank)p.museumTitle=titles[p.museumRank]
  return announce(p,ctx,'quest',old<p.museumRank?'Title earned · '+p.museumTitle:'On display · '+exhibits[name].title)
 }
 if(verb==='make'&&own(supplies,key)){
  const recipe=supplies[key]
  if(count(p.inv[key])>=99)return 'The supply case is full.'
  if(!spend(p,recipe.cost))return 'Gather the missing ingredients.'
  p.inv[key]=count(p.inv[key])+1
  return announce(p,ctx,'craft',recipe.name+' packed')
 }
 const pad=Number.isInteger(id)&&id>=0&&pads[id]
 if(!pad)return 'Choose a marked pad.'
 const existing=furnitureAt(p,pad)
 if(verb==='store'&&existing&&existing.kind===key){
  p.furniture.splice(p.furniture.indexOf(existing),1)
  p.inv[stored(key)]=stocked(p,key)+1
  updatePerks(p)
  return announce(p,ctx,'craft',designs[key].name+' packed · Reuse for free')
 }
 const angle=Number(deg)
 if(extra!==undefined||!/^\d{1,3}$/.test(deg)||angle>=360||!legalSpot(pad,key))return 'Select a design and orientation.'
 if(blockedBy(pad,angle,key,p.x,p.z))return 'Step off that spot first.'
 if(verb==='turn'&&existing&&existing.kind===key)existing.angle=angle
 else if(verb==='place'&&canPlace(p,pad,key)){
  const cost=stocked(p,key)?{[stored(key)]:1}:designs[key].cost
  if(!spend(p,cost))return 'Gather the missing materials.'
  p.furniture.push({x:pad.x,z:pad.z,kind:key,angle})
 }else return 'That pad has changed. Check the grid.'
 updatePerks(p)
 return announce(p,ctx,'craft',designs[key].name+' · '+angle+'°')
}

// The bridge stores twelve age units per island night. The wall-clock rate
// varies while the stored units and partial-night precision stay compatible.
export const masteryTier=(p,k)=>Math.min(2,Math.floor((p.mastery?.[k]||0)/farm.mastery))
function rate(p,bed){
 const dry=farm.min+(farm.max-farm.min)*(((bed.days||crops[bed.crop]?.days||1)-1)/3)**2
 const base=bed.water?1.8:!p.counts['harvest:*']?1:bed.duration/dry
 return base*outfitBonus(p,'growth')*(1+(masteryTier(p,bed.crop)>=1?.2:0)+(p.comfort?.05:0))
}
export const plotSeconds=(p,bed)=>bed.crop?Math.ceil((bed.duration-bed.age)/rate(p,bed)):0
export const plotStage=b=>!b.crop?'Empty':b.ready?'Ready':b.age<b.duration*.15?'Planted':'Growing'
export function growGarden(p,elapsed,wet,water){
 if(!Number.isFinite(elapsed)||elapsed<=0)return 0
 const irrigated=p.furniture.filter(q=>q.kind==='sprinkler')
 let ready=0
 for(const [i,bed] of p.plots.entries()){
  if(!bed.crop||bed.ready)continue
  if(!bed.water&&(wet||irrigated.some(q=>reaches(q,plots[i]))))water(p,bed)
  bed.age=Math.min(bed.duration,bed.age+elapsed*rate(p,bed))
  if(bed.age>=bed.duration){bed.ready=true;ready++}
 }
 return ready
}
export function catchUpGarden(p,savedAt,now=Date.now()){
 if(!Number.isFinite(savedAt)||savedAt<=0||!Number.isFinite(now)||now<=savedAt)return ''
 const dt=Math.min(farm.offline,(now-savedAt)/1000)
 const n=growGarden(p,dt,false,(_,b)=>{b.water=true})
 for(const k of Object.keys(p.nodeTimers))p.nodeTimers[k]=Math.max(0,p.nodeTimers[k]-dt)
 p.savedAt=now
 return n?'While you were away · '+n+(n===1?' crop is':' crops are')+' ready to harvest.':''
}
