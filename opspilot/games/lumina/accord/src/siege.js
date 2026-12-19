// Galehaven's six bonded properties are part of the world, never a player's
// homestead. The clock, demolition, shell trajectories and individual spoils
// live exclusively in the host simulation (or the offline world).
const cart={id:'cart',x:4,z:17,action:'siege',name:'Mara’s powder cart',range:2.4}
export const quarters=[
  ['mint','Tide Mint',-9,8,6,'ore','gold ore'],
  ['armory','Sky Arsenal',9,8,6,'bomb','fire flask'],
  ['bell','Salt Chapel',-9,-3,8,'potion','healing tonic'],
  ['forge','Boilerworks',9,-3,8,'essence','wild essence'],
  ['observatory','Pilot House',-9,-14,10,'pearl','moon pearl'],
  ['tower','Clock Vault',9,-14,10,'shard','crown shard']
].map(([id,name,x,z,hp,item,label],i)=>({id,name,x,z,hp,item,label,i,front:x-Math.sign(x)*3.25}))
const range=(p,x,z)=>Math.hypot(p.x-x,p.z-z)
const roundTime=900
const clock=t=>Math.floor(t/60)+':'+String(Math.floor(t%60)).padStart(2,'0')
const gun=p=>p.inv.broadside?'Broadside':p.inv.deckMortar?'Mortar':'Sling'
const upgrades=[
  {item:'deckMortar',label:'Brass deck mortar',cost:12,cogs:0,desc:'Double damage to buildings. Unlimited shells.'},
  {item:'broadside',label:'Thunder broadside',cost:20,cogs:2,desc:'Twice the mortar’s power. Blast a wider circle.'}
]
export function initSiege(w){
  w.siege={left:0,hp:quarters.map(q=>q.hp),claimed:quarters.map(()=>new Set()),salvos:[],struck:quarters.map(()=>-10)}
}
export function advanceSiege(w,seconds){
  const c=w.siege
  if(!w.players.length&&c?.salvos.length)c.salvos.length=0
  if(!c?.left)return
  if((c.left-=seconds)<=.000001){
    initSiege(w)
    if(w.players.some(p=>p.zone==='gale'))w.events.push({type:'notice',zone:'gale',msg:'The clock strikes. Galehaven rises from the ashes!'})
  }
}
export function siegeView(w,p){
  if(p.zone!=='gale')return {}
  const {hp,left,claimed,salvos,struck}=w.siege
  return {siege:{hp:[...hp],left:Math.ceil(left),struck:[...struck],opened:claimed.map(a=>a.has(p.id)),
    salvos:salvos.map(({i,x,z,at,power})=>({i,x,z,at,power}))}}
}
export function siegePoints(s){
  const {self:p,siege:c}=s
  if(p.zone!=='gale')return []
  const reload=p.nodeTimers?.siege||0
  return [cart,...quarters.map(({id,i,name,front,z,hp:max})=>{
    const hp=c?.hp[i]??max,opened=c?.opened[i]
    const label=hp?(reload?'Reload '+reload.toFixed(1)+'s':gun(p)+' · '+name+' '+hp+'/'+max):opened?'Salvaged · '+name:'Loot · '+name
    return {id,x:front,z,action:'siege',name:label,range:hp?6.3:2.6}
  })]
}
export function siegeSummary({self:p,siege:c}){
  const label=gun(p)+(p.inv.starLens?' ✦':'')
  if(c?.left)return label+' · Loot '+c.opened.filter(Boolean).length+'/6 · Rebuild in '+clock(c.left)
  return p.inv.deckMortar?label+' · Approach a gate and fire. Loot each ruin.':'Visit Mara by the pier or use your free sling at any gate.'
}
export function siegeOptions({self:p}){
  return upgrades.map(({item,label,cost,cogs,desc})=>{
    const owned=!!p.inv[item],locked=cogs&&!p.inv.deckMortar
    const price=cost+' crystals'+(cogs?' + '+cogs+' tide cogs':'')
    return {id:cart.id,item,label,action:'siege',
      disabled:!!(owned||locked||(p.inv.crystal||0)<cost||(p.inv.tideCog||0)<cogs),
      detail:owned?'Owned · '+desc:locked?'Buy the deck mortar first. Collect a cog at each ruin.':price+' · '+desc}
  })
}
function purchase(w,p,msg){
  if(range(p,cart.x,cart.z)>cart.range+.2)return 'Visit Mara beside the pier.'
  const u=upgrades.find(a=>a.item===msg.item)
  if(!u||siegeOptions({self:p}).find(a=>a.item===msg.item).disabled)return 'Check your supplies at the cart.'
  p.inv.crystal-=u.cost
  if(u.cogs)p.inv.tideCog-=u.cogs
  p.inv[u.item]=1
  w.events.push({type:'craft',zone:'gale',x:p.x,z:p.z,who:p.id})
  return u.label+' ready · At a gate, interact to fire.'
}
function salvage(w,p,q){
  const claims=w.siege.claimed[q.i]
  if(claims.has(p.id))return 'Already salvaged. Visit another gate.'
  if(range(p,q.front,q.z)>2.8)return 'Move closer to the gilded chest.'
  if(w.time-w.siege.struck[q.i]<1.25)return 'Wait for the dust to settle.'
  claims.add(p.id)
  const give=(key,n)=>{const old=p.inv[key]||0;p.inv[key]=Math.min(Math.max(1e9,old),old+n)}
  give('crystal',q.hp)
  give('tideCog',1)
  give(q.item,1)
  p.xp+=q.hp
  p.counts.galeLoot=(p.counts.galeLoot||0)+1
  let bonus=''
  // Even an unlucky raider recovers the lens by opening twelve chests.
  if(!p.inv.starLens&&(p.counts.galeLoot>=12||Math.random()<.08)){
    give('starLens',1)
    bonus=' · Rare! Starfall lens grants +1 siege power'
  }
  w.events.push({type:'quest',zone:'gale',x:q.front,z:q.z,who:p.id})
  return '+'+q.hp+' crystals · tide cog · '+q.label+bonus
}
export function siegeAct(w,p,msg){
  if(p.zone!=='gale'||p.travel||!(p.hp>0))return
  if(msg.id===cart.id)return purchase(w,p,msg)
  const q=quarters.find(a=>a.id===msg.id)
  if(!q||msg.item!=='breach')return
  if(!w.siege.hp[q.i])return salvage(w,p,q)
  if(p.z>15||p.mode!=='fight'||p.mount)return 'Cross the line on foot in combat mode.'
  if(range(p,q.front,q.z)>6.5)return 'Approach the gate to fire.'
  if(p.roll||p.block)return 'Release your guard first.'
  if(p.nodeTimers.siege>0)return 'Reloading…'
  const power=(p.inv.broadside?4:p.inv.deckMortar?2:1)+(p.inv.starLens?1:0)
  p.nodeTimers.siege=p.inv.broadside?1.15:1.45
  p.yaw=Math.atan2(q.front-p.x,q.z-p.z)
  p.attack=.31
  p.cd.attack=Math.max(p.cd.attack,.26)
  p.alert=4
  w.siege.salvos.push({i:q.i,x:p.x,z:p.z,at:w.time,power,who:p.id})
  w.events.push({type:'attack',x:p.x,z:p.z,who:p.id,zone:'gale',yaw:p.yaw})
}
function strike(w,q,power){
  const c=w.siege
  if(!c.hp[q.i])return false
  c.hp[q.i]=Math.max(0,c.hp[q.i]-power)
  c.struck[q.i]=w.time
  if(!c.left)c.left=roundTime
  if(!c.hp[q.i])w.events.push({type:'notice',zone:'gale',msg:q.name+' has fallen! Every traveler can loot the chest.'})
  return true
}
export function siegeBomb(w,p,x,z){
  if(!w.siege||p.zone!=='gale'||p.z>15||p.travel||p.hp<=0)return
  for(const q of quarters){
    if(range({x,z},q.x,q.z)<=5&&strike(w,q,2)&&!w.siege.hp[q.i])
      w.events.push({type:'explosion',kind:'wall',x:q.x,z:q.z,zone:'gale',r:5})
  }
}
export const flight=.53
export function tickSiege(w,dt,ctx,siegeBlast){
  advanceSiege(w,dt)
  const c=w.siege
  while(c.salvos.length&&w.time-c.salvos[0].at>=flight){
    const shot=c.salvos.shift(),q=quarters[shot.i]
    if(!strike(w,q,shot.power))continue
    const p=w.players.find(a=>a.id===shot.who&&a.zone==='gale'&&a.hp>0&&!a.travel&&a.z<=15)
    const x=q.x-Math.sign(q.x)*2.28,z=q.z,r=c.hp[q.i]?2.7+shot.power*.4:5
    w.events.push({type:'explosion',kind:'wall',x,z,r,zone:'gale'})
    if(p)siegeBlast(w,x,z,p,ctx,r)
  }
}
