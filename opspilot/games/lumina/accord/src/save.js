import {prizes} from './voyage.js'
const record=v=>v!==null&&typeof v==='object'&&!Array.isArray(v)
const natural=v=>Number.isSafeInteger(v)&&v>=0
const requireSave=ok=>{if(!ok)throw Error('Unreadable traveler. The original save has been retained.')}

// Pure projection. Never invent elapsed time or spend an item during migration.
// Harbors before v2 did not have a schema field. Unknown extensions survive.
export function migrateSave(raw){
 const p=typeof raw==='string'?JSON.parse(raw):structuredClone(raw)
 if(record(p)&&![undefined,1,2].includes(p.saveVersion))
  throw new RangeError('Newer save version. Use the latest build to resume.')
 requireSave(record(p))
 for(const key of ['inv','counts','bosses','skills','claims','bonds','nodeTimers','answers','lines']){
  if(p[key]!==undefined)requireSave(record(p[key]))
 }
 if(p.inv)requireSave(Object.values(p.inv).every(natural))
 for(const key of ['level','gear','xp','savedAt','pityCounter','chestSerial']){
  if(p[key]!==undefined)requireSave(natural(p[key]))
 }
 requireSave(p.level!==0)
 if(p.hp!==undefined)requireSave(Number.isFinite(p.hp))
 for(const k of ['x','z','yaw'])if(!Number.isFinite(p[k]))delete p[k]
 if(p.plots!==undefined){
  requireSave(Array.isArray(p.plots)&&p.plots.length===12&&p.plots.every(b=>record(b)&&typeof b.crop==='string'&&
   (!b.crop||Number.isFinite(b.age)&&b.age>=0&&Number.isFinite(b.duration)&&b.duration>0)))
 }
 for(const key of ['catalog','mastery','donated']){
  p[key]??={}
  requireSave(record(p[key]))
 }
 p.parcels??=[]
 p.furniture??=[]
 requireSave(Array.isArray(p.furniture)&&p.furniture.every(q=>record(q)&&Number.isFinite(q.x+q.z+q.angle)))
 requireSave(Array.isArray(p.parcels)&&p.parcels.every(c=>record(c)&&Object.hasOwn(prizes,c.kind)&&
  natural(c.tier)&&c.tier>=1&&c.tier<=5&&typeof c.id==='string'&&record(c.stats)&&!c.opened))
 requireSave(new Set(p.parcels.map(c=>c.id)).size===p.parcels.length)
 p.saveVersion=2
 p.pityCounter??=0
 p.chestSerial??=0
 p.savedAt??=0
 for(const [key,n] of Object.entries(p.counts||{})){
  if(n>0&&key.startsWith('kill:')&&key!=='kill:*')p.catalog['enemy:'+key.slice(5)]=true
 }
 for(const k of ['roseheart','fuse','deepEye','ironSeal','feather','crownstone','gift']){
  if(p.inv?.[k])p.catalog['relic:'+k]=true
 }
 return p
}
function envelope(bytes){
 const doc=JSON.parse(bytes)
 requireSave(record(doc)&&record(doc.player)&&Number.isFinite(doc.time)&&doc.time>=0)
 return {...doc,player:migrateSave(doc.player)}
}
export function loadOffline(read,save){
 const bytes=read('save',null)
 if(bytes===null)return null
 let state
 try{state=envelope(bytes)}
 catch(err){
  if(err instanceof RangeError)throw err
  const prior=read('save.previous',null)??read('save.legacy',null)
  if(prior===null)throw err
  try{state=envelope(prior)}
  catch{
   const original=read('save.legacy',null)
   if(!original)throw err
   state=envelope(original)
  }
  if(!save('save.damaged',bytes)||!save('save',JSON.stringify(state)))throw err
  return {...state,recovered:true}
 }
 if(JSON.parse(bytes).player.saveVersion!==2&&!read('save.legacy',null)&&!save('save.legacy',bytes))
  throw Error('No space for a backup. Your original save is intact.')
 return state
}
export function saveOffline(read,save,state){
 try{
  const next=JSON.stringify(state)
  envelope(next)
  const prior=read('save',null)
  if(prior!==null){
   envelope(prior)
   if(!save('save.previous',prior))return false
  }
  return save('save',next)
 }catch{return false}
}
