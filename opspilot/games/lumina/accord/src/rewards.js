import {bounty,claimBonus} from './guardian-book.js'
import {outports,unlockedTier} from './outer-isles.js'
import {caveOpen} from './frontier.js'
import {prizes,rarities,tuning} from './voyage.js'
import {progress,grantTreasure} from './town.js'
import {depthPort,depthTier,isDepth,enterDepth} from './depths.js'
import {valid} from './navigation.js'

const distance=(p,q)=>Math.hypot(p.x-q.x,p.z-q.z)
const report=(w,p,type,at,extra)=>w.events.push({type,to:p.id,who:p.id,zone:p.zone,x:at.x,z:at.z,...extra})
const {dry,pity,bonus,fast,cap}=tuning.loot
export function weights(tier,misses){
 const n=Math.min(cap,Math.max(1,tier))-1
 const row=[...tuning.loot.weights]
 row[0]-=3*n
 row[2]+=1.5*n
 row[3]+=n
 row[4]+=.5*n
 // After ten misses divert 1.5 percentage points per further attempt.
 // Drain common first, never leave a negative band or an unbounded loop.
 let shift=Math.min(100-row[4],Math.max(0,misses-dry+1)*pity)
 for(let i=0;i<4&&shift>0;i++){
  const take=Math.min(row[i],shift)
  row[i]-=take;row[4]+=take;shift-=take
 }
 return row
}
export function rollPrize(p,chest,rand=Math.random){
 const row=weights(chest.tier,p.pityCounter)
 const draw=()=>{
  let r=rand()*100
  for(let i=0;i<4;i++)if((r-=row[i])<0)return i
  return 4
 }
 const grades=[draw()]
 if((chest.stats.hits===0||chest.stats.time<=fast)&&rand()<bonus)grades.push(draw())
 p.pityCounter=grades.includes(4)?0:p.pityCounter+1
 let dust=chest.tier+(p.inv.orbitLens?2:0)
 const cards=grades.sort((a,b)=>b-a).map(index=>{
  const rarity=rarities[index],key='loot:'+chest.kind+':'+rarity
  const duplicate=!!p.catalog[key]
  if(duplicate)dust++
  p.catalog[key]=true
  return {kind:chest.kind,rarity,item:prizes[chest.kind][index],count:1,duplicate}
 })
 p.inv.raidDust=(p.inv.raidDust||0)+dust
 return {cards,dust,rarity:cards[0].rarity}
}
// Personal rewards don't collide with other players. Pick accessible ground
// even when the enemy died behind a prop or over a gap.
function position(w,zone,x,z,avoid=[]){
 for(let r=0;r<=6;r+=.5)for(let i=0;i<(r?12:1);i++){
  const q={x:x+Math.sin(i*Math.PI/6)*r,z:z+Math.cos(i*Math.PI/6)*r}
  if(valid(zone,q.x,q.z)&&avoid.every(a=>distance(a,q)>2.75)&&
   !w.props.some(a=>a.zone===zone&&a.hp>0&&distance(q,a)<2))return q
 }
 return {x,z}
}
export function victory(w,p,m,stats){
 const tier=isDepth(m.zone)?depthTier(m.zone):1
 if(isDepth(m.zone)){
  const port=depthPort(m.zone)
  p.caveTiers??={}
  p.caveTiers[port]=Math.max(unlockedTier(p,port),Math.min(cap,tier+1))
 }
 progress(p,'kill',m.kind,1,true)
 w.rewardCheckpoint=true
 const spoils=bounty(p,m.kind,tier)
 const token={spoils,kind:m.kind,ordinal:p.bosses[m.kind],tier,stats,id:String(++p.chestSerial),opened:false}
 p.parcels.push(token)
 p.catalog['enemy:'+m.kind]=true
 const center=isDepth(m.zone)?{x:0,z:-29}:m
 const chest=position(w,m.zone,center.x,center.z)
 const portal=position(w,m.zone,chest.x-3.6,chest.z+1,[chest])
 const altar=position(w,m.zone,chest.x+3.6,chest.z+1,[chest,portal])
 p.reward={...token,...chest,zone:m.zone,portal,altar}
 p.raidLog={...stats,kind:m.kind,tier,spoils}
 report(w,p,'victory',m,{boss:true,stats})
}
export function recoverChests(p){
 if(p.reward?.zone!==p.zone||p.hp<=0&&!isDepth(p.zone)){
  p.reward=null;p.confirm=null
 }
 if(p.zone==='harbor'&&p.parcels.length&&(!p.reward||p.reward.opened)){
  const token=p.parcels[0]
  p.reward={...token,zone:'harbor',x:2,z:15}
 }
}
export function rewardPoints(p){
 const c=p.reward
 if(!c||c.zone!==p.zone)return []
 const list=[]
 const add=(id,q,name)=>{
  if(!q)return
  list.push({action:'reward',id,x:q.x,z:q.z,range:2.25,name:p.confirm?.id===id?'Confirm · '+name:name})
 }
 if(!c.opened)add('chest',c,'Open treasure')
 add('portal',c.portal,'Extract to Accord')
 if(!outports[p.zone]||caveOpen(p,p.zone))add('altar',c.altar,!isDepth(p.zone)?'Enter Tier I':c.tier===cap?'Replay Tier V':'Ascend · Tier '+(c.tier+1))
 return list
}
export function rewardAct(w,p,msg,ctx,go){
 const c=p.reward,id=msg.id
 const q=rewardPoints(p).find(a=>a.id===id)
 if(!q||distance(p,q)>q.range+.12)return 'Step closer to the pedestal.'
 if(id==='chest'){
  const i=p.parcels.findIndex(a=>a.id===c.id)
  if(i<0||c.opened)return
  const baseline=grantTreasure(p,c.kind,c.ordinal)+claimBonus(p,c)+(p.inv.solarCoin?' · +10 bonus crystals':'')+(p.inv.magmaCore?' · +2 fire flasks':'')
  if(p.inv.magmaCore)p.inv.bomb=(p.inv.bomb||0)+2
  if(p.inv.solarCoin)p.inv.crystal+=10
  w.rewardCheckpoint=true
  for(const key of [...Object.values(outports).map(q=>q.relic),'roseheart','fuse','deepEye','ironSeal','feather','crownstone','gift'])
   if(p.inv[key])p.catalog['relic:'+key]=true
  const result=rollPrize(p,c)
  p.parcels.splice(i,1)
  Object.assign(c,{opened:true,openedAt:w.time,rarity:result.rarity})
  p.raidLog={...c.stats,kind:c.kind,tier:c.tier,spoils:c.spoils,...result,baseline}
  report(w,p,'chest',c,result)
  return 'Added to the Codex · '+result.cards.map(a=>a.item).join(' + ')
 }
 // Two distinct presses, at least 0.65s apart. Leaving reach disarms it.
 if(!p.confirm||p.confirm.id!==id||p.confirm.chest!==c.id||w.time>p.confirm.until){
  p.confirm={id,chest:c.id,at:w.time,until:w.time+6}
  return 'Press again to confirm.'+(!c.opened?' Your chest will wait at the harbor.':'')
 }
 if(w.time-p.confirm.at<.65)return 'Wait for the rune to light.'
 p.confirm=null
 if(id==='portal'){
  go('harbor',0,14)
  p.mode='farm';p.hp=p.maxHp
  return 'Extracted safely · Lumina Harbor'
 }
 const tier=isDepth(p.zone)?Math.min(cap,c.tier+1):1
 return enterDepth(w,p,depthPort(p.zone),tier,ctx,go)
}
export function tickRewards(w,p){
 recoverChests(p)
 if(p.confirm){
  const q=rewardPoints(p).find(a=>a.id===p.confirm.id)
  if(!q||distance(p,q)>q.range+.12||w.time>p.confirm.until)p.confirm=null
 }
}
