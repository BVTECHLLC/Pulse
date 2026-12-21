// Willowstead is a sanctuary. Each character has an independent island.
// The board moves guests to the host's instance without transferring ownership.
import {lodgeView,initLodge,hallOptions,keepsakes} from './willow.js'
import * as map from './map.js'
import {items,itemName} from './town.js'
const {min,max,ceil,floor}=Math
const count=n=>Number.isSafeInteger(n)?max(0,min(1e9,n)):0
import {estateOf,leaveEstate,changeEstate,closeEstate} from './estate.js'
export {estateAudience} from './estate.js'
const confirmations=new WeakMap()
const names={timber:'Timber',scrap:'Scrap',meals:'Trail meal',Fireplum:'Fireplum',Moonpea:'Moonpea',Sunmelon:'Sunmelon',cloudBloom:'Cloudbloom',seaSilk:'Sea silk',prismglass:'Prism glass',tidePearl:'Tide pearl'}
const pricesAtMarket={Fireplum:7,Moonpea:12,Sunmelon:18,cloudBloom:12,seaSilk:7,prismglass:8,tidePearl:11}
for(const [id,name] of Object.entries(names))items[id]={id,name,sell:pricesAtMarket[id]||0}
export const buildings={
 cabin:{name:'Cedar cabin',cost:{timber:17},benefit:'Rest and pack a fresh trail meal.',yield:{meals:1},seconds:45},
 mill:{name:'Windmill',cost:{timber:10,scrap:2},benefit:'Cut planks automatically.',yield:{timber:4},seconds:30},
 planter:{name:'Planter',cost:{timber:3},benefit:'Grow Fireplum, Moonpea, Sunmelon or Cloudbloom.'},
 vault:{name:'Vault',cost:{timber:5,scrap:3},benefit:'Store scrap and earn crystals.',yield:{crystal:4},seconds:50},
 tower:{name:'Watchtower',cost:{timber:9,scrap:4},benefit:'Collect crystals from the beacon.',yield:{crystal:5},seconds:55},
 foundry:{name:'Foundry',cost:{timber:8,ore:3},benefit:'Smelt ore and salvage scrap.',yield:{ore:1,scrap:3},seconds:45},
 apiary:{name:'Apiary',cost:{timber:5,apple:2},benefit:'Collect honey and healing tonics.',yield:{honey:2,potion:1},seconds:75},
 kitchen:{name:'Field kitchen',cost:{timber:7,fish:1},benefit:'Supply meals for the next expedition.',yield:{meals:2},seconds:50},
 glassworks:{name:'Glassblowing kiln',cost:{timber:6,ore:4,scrap:3},benefit:'Blow prism glass for your star mirror and banners.',yield:{prismglass:1},seconds:80},
 loom:{name:'Spindrift loom',cost:{timber:8,bramble:2,fish:2},benefit:'Weave sea silk for the lodge canopy and banners.',yield:{seaSilk:1},seconds:75},
 oyster:{name:'Pearl nursery',cost:{timber:8,scrap:4,fish:3},benefit:'Cultivate tide pearls for pools and blue dyes.',yield:{tidePearl:1},seconds:110},
 conservatory:{name:'Mist greenhouse',cost:{timber:6,prismglass:2,apple:2},benefit:'Raise Cloudbloom for dyes without a planter.',yield:{cloudBloom:1},seconds:120}
}
const seeds={Fireplum:[50,3],Moonpea:[80,5],Sunmelon:[120,8],cloudBloom:[95,6]}
const resources={
 pine:['Chop pine',{timber:5,fir:1}],
 quarry:['Salvage stone',{scrap:4,ore:2}],
 grove:['Gather fruit',{apple:2,bramble:2}],
 dock:['Haul the nets',{fish:2,scrap:1}]
}
const describe=bag=>Object.entries(bag).map(([k,v])=>v+' × '+itemName(k)).join(' · ')
const canPay=(p,cost)=>Object.entries(cost).every(([k,v])=>(p.inv[k]||0)>=v)
const pay=(p,cost,sign=1)=>{for(const [k,v] of Object.entries(cost))p.inv[k]=Math.max(0,Math.min(Math.max(1e9,p.inv[k]||0),(p.inv[k]||0)+sign*v))}
const lot=kind=>({kind,level:1,age:0,batches:0,stock:0,crop:'',water:false})
export function initSettlement(p){
 p.inv??={}
 p.inv.timber??=18
 p.inv.scrap??=0
 p.inv.meals??=0
 p.settlement??={lots:Array(8).fill(null),harvest:0,cooldowns:{}}
 p.settlement.cooldowns??={}
 initLodge(p)
 delete p.settlement.confirm
 p.xp??=0
 return p
}

// The old grid could place loose walls, gates and roofs in multiple districts.
// Recognise complete cabins first, then refund all unused parts at book value.
// Vault deposits are returned directly, even if the eight lots are full.
export function restoreLots(p,pieces=[]){
 const lots=p.settlement.lots
 const prices={Foundation:1,Wall:2,Gate:2,Roof:1,Vault:3,Planter:1,Ramp:1,Tower:4}
 const parts={}
 function insert(kind){
   const i=lots.indexOf(null)
   if(i<0)return null
   return lots[i]=lot(kind)
 }
 for(const q of pieces){
   if(!q||!Object.hasOwn(prices,q.kind))continue
   pay(p,{scrap:count(q.stock)})
   const kind={Vault:'vault',Tower:'tower',Planter:'planter'}[q.kind]
   const placed=kind&&insert(kind)
   if(placed&&Object.hasOwn(seeds,q.crop)){
     placed.crop=q.crop;placed.water=!!q.water
     const sec=seeds[q.crop][0]
     placed.age=min(sec,max(0,sec-(Number(q.at)||0)/1000+Date.now()/1000))
   }
   if(!placed)parts[q.kind]=(parts[q.kind]||0)+1
 }
 while(parts.Gate&&parts.Roof&&parts.Wall>=7&&insert('cabin')){
   parts.Gate--;parts.Roof--;parts.Wall-=7
 }
 for(const [k,n] of Object.entries(parts))pay(p,{timber:prices[k]*n})
}
export function importSettlement(p,camp={},pieces=[]){
 initSettlement(p)
 if(p.settlement.imported)return p
 if(camp?.wood!=null)p.inv.timber=count(camp.wood)
 pay(p,{meals:count(camp?.meals),scrap:count(camp?.scrap),bomb:floor(count(camp?.ammo)/2)})
 p.settlement.harvest=count(camp?.harvest)
 p.settlement.imported=true
 if(Array.isArray(pieces))restoreLots(p,pieces)
 return p
}
const duration=b=>b.kind==='planter'?(b.crop?seeds[b.crop][0]:0):buildings[b.kind].seconds
export function tickSettlement(p,dt){
 const e=p.settlement
 if(!e)return
 if(p.zone!=='settlement')leaveEstate(p)
 for(const key of Object.keys(e.cooldowns))if((e.cooldowns[key]-=dt)<=0)delete e.cooldowns[key]
 for(const b of e.lots){
   if(!b)continue
   const seconds=duration(b)
   if(!seconds)continue
   if(b.kind==='planter'){
     b.age=min(seconds,b.age+dt*(1+.25*(b.level-1)))
   }else if(b.batches<3&&(b.kind!=='vault'||b.stock>=5)){
     b.age+=dt
     if(b.age>=seconds){
       b.batches=min(3,b.batches+floor(b.age/seconds))
       b.age%=seconds
     }
   }
 }
}
export function settlementView(w,p){
 if(p.zone!=='settlement')return {}
 const host=estateOf(w,p)
 // Do not expose account state, timers or balances in visitor snapshots.
 const lots=host===p?host.settlement.lots:host.settlement.lots.map(b=>b&&({kind:b.kind,level:b.level,crop:b.crop,age:b.age}))
 const visitors=w.players.filter(a=>a===p||!a.settlement?.closed).map(a=>({
  id:a.id,name:a.name,home:a.zone==='settlement'&&estateOf(w,a)===a
 }))
 return {estate:{owner:host.id,name:host.name,lots,visitors,lodge:lodgeView(host)}}
}
const view=s=>s.estate||{name:s.self.name,owner:s.self.id,lots:s.self.settlement.lots,visitors:[]}
export function settlementSummary(s){
 const e=view(s), p=s.self
 return e.name+'’s island · '+e.lots.filter(Boolean).length+'/8 lots'+(e.owner!==p.id?' · Visiting': '')+
   ' · '+p.inv.timber+' timber · '+p.inv.scrap+' scrap · '+p.inv.meals+' meals'
}
const siteKey=q=>q.kind==='dock'?'nets':q.id
export function settlementPoints(s){
 const lots=view(s).lots
 const point=(x,z,id,name,range=2.6)=>({x,z,id,name,range,action:'settle'})
 return [point(0,13,'board','Island board'),point(0,-18,'lodge','Trophy lodge',3.5),
   ...map.settlementPlots.map(({x,z,id})=>{
     const b=lots[id], text=b?buildings[b.kind].name+' · '+b.level:'Build · Plot '+(id+1)
     return point(x,z+2.65,'plot'+id,text)
   }),
   ...map.settlementSites.map(q=>point(q.x,q.z,siteKey(q),q.name,2.95))]
}
function choices(s,q){
 const p=s.self,e=view(s),own=e.owner===p.id,a=p.settlement
 const rows=[]
 const option=(item,label,detail,disabled,run)=>rows.push({action:'settle',id:q.id,item,label,detail,disabled:!!disabled,run})
 const buy=(item,label,description,cost,run)=>option(item,label,description+' · '+describe(cost),!canPay(p,cost),()=>{
   pay(p,cost,-1);return run()
 })
 if(q.id==='lodge'){
   hallOptions(p,e,option,buy)
   return rows
 }
 if(q.id==='board'){
   if(own)option(a.closed?'open':'close',a.closed?'Welcome visitors':'Close island gates',
    a.closed?'Invite online travelers to visit again':'Return guests to their homes and hide your island',false,w=>{
     a.closed=!a.closed
     if(a.closed)closeEstate(w,p)
     return a.closed?'Gates closed. Only you can visit.':'Your island is open to visitors.'
    })
   for(const person of e.visitors){
     option('visit:'+person.id,person.id===p.id?'My island':'Visit '+person.name,
       person.id===e.owner?'You are here':person.home?'At home · Meet in person':'Away · See lodge, gardens and trophies',person.id===e.owner,w=>{
         const next=w.players.find(t=>t.id===person.id)
         if(!next||!changeEstate(w,p,next))return 'That island is no longer open.'
         return next===p?'Welcome home.':'Visiting '+next.name+'’s island.'
       })
   }
   buy('reload','Pack fire flasks','Make two bombs',{scrap:3},()=>{pay(p,{bomb:2});return '+2 fire flasks'})
   buy('cook','Cook a trail meal','Prepare supplies for battle',{timber:1,fish:1},()=>{pay(p,{meals:2});return '+2 meals'})
   buy('meal','Share supper','Restore 42 HP and gain +25% damage for 90s',{meals:1},()=>{
     p.hp=min(p.maxHp,p.hp+42);p.buff=min(240,(p.buff||0)+90);return 'Trail meal · +25% damage'
   })
   return rows
 }
 const site=map.settlementSites.find(v=>siteKey(v)===q.id)
 if(site){
   const [label,loot]=resources[site.kind],remaining=ceil(a.cooldowns[q.id]||0)
   option('gather',label,remaining?'Ready in '+remaining+'s':describe(loot),remaining,()=>{
     a.cooldowns[q.id]=15;pay(p,loot);p.xp+=2
     const n=count(a.finds[q.id])
     a.finds[q.id]=min(3,n+1)
     return '+'+describe(loot)+(n===2?' · '+keepsakes[q.id].name+' discovered at your lodge!':'')
   })
   return rows
 }
 const id=map.settlementPlots.find(v=>'plot'+v.id===q.id)?.id
 if(id===undefined)return rows
 const b=e.lots[id]
 if(!own){
   const title=b?buildings[b.kind].name+' · Level '+b.level:'Empty plot'
   option('look',title,b?buildings[b.kind].benefit:'Return to your village at the board.',true)
 }else if(!b){
   for(const [kind,v] of Object.entries(buildings)){
     buy('build:'+kind,v.name,v.benefit,v.cost,()=>{
       a.lots[id]=lot(kind);return v.name+' built'
     })
   }
 }else{
   const spec=buildings[b.kind]
   if(b.kind==='planter'){
     if(!b.crop)for(const [seed,[sec,n]] of Object.entries(seeds)){
       option('plant:'+seed,'Plant '+itemName(seed),ceil(sec/(1+.25*(b.level-1)))+'s · '+n+' scrap',false,()=>{
         b.crop=seed;b.age=0;b.water=false;return itemName(seed)+' planted'
       })
     }else if(b.age<duration(b)){
       const wait=ceil((duration(b)-b.age)/(1+.25*(b.level-1)))
       option('water',b.water?'Growing '+itemName(b.crop):'Water '+itemName(b.crop),wait+'s left'+(b.water?'':' · Save 15s and gain 2 scrap'),b.water,()=>{
         b.water=true;b.age=min(duration(b),b.age+15);return 'Planter watered'
       })
     }else option('pick','Harvest '+itemName(b.crop),'Every fifth harvest grants a Crown shard.',false,()=>{
       const loot={[b.crop]:b.level,scrap:seeds[b.crop][1]+(b.water?2:0)+b.level-1}
       if(b.crop==='Fireplum')loot.bomb=b.level
       if(b.crop==='Moonpea')loot.potion=b.level
       if(b.crop==='Sunmelon')loot.meals=b.level
       if(++a.harvest%5===0)loot.shard=1
       pay(p,loot);p.xp+=6;b.crop='';b.age=0;b.water=false;return '+'+describe(loot)
     })
   }else{
     const yieldBag={}
     for(const [k,n] of Object.entries(spec.yield))yieldBag[k]=n*b.level*(b.batches||1)
     const locked=b.kind==='vault'&&b.stock<5
     option('collect','Collect · '+b.batches+'/3',b.batches?describe(yieldBag):locked?'Deposit 5 scrap to earn crystals':
       describe(yieldBag)+' in '+ceil(spec.seconds-b.age)+'s',!b.batches,()=>{
         b.batches=0;pay(p,yieldBag);return '+'+describe(yieldBag)
       })
     if(b.kind==='vault'){
       buy('store','Deposit 5 scrap',b.stock+' stored',{scrap:5},()=>{b.stock+=5;return 'Scrap stored'})
       option('withdraw','Withdraw scrap',b.stock+' stored',!b.stock,()=>{
         pay(p,{scrap:b.stock});b.stock=0;return 'Vault emptied'
       })
     }
     if(b.kind==='cabin')option('rest','Rest','Fully restore health',p.hp>=p.maxHp,()=>{
       p.hp=p.maxHp;return 'Health restored'
     })
   }
   if(b.level<3){
     const cost=b.level===1?{timber:4,scrap:2,crystal:5}:{timber:8,scrap:4,crystal:10,ore:2}
     buy('upgrade','Upgrade to level '+(b.level+1),b.kind==='planter'?'Faster growth and larger harvests':'Increase production per cycle',cost,()=>{
       b.level++;p.xp+=8;return spec.name+' · Level '+b.level
     })
   }
   if(!b.crop&&!b.stock&&!b.batches){
     option('reclaim','Reclaim building','Recover base materials only',false,()=>{a.confirm=id;confirmations.set(p,b);return 'Select Confirm reclaim to remove this building.'})
     if(a.confirm===id)option('confirm','Confirm reclaim','Upgrade materials will be lost.',false,()=>{
       pay(p,spec.cost);a.lots[id]=null;delete a.confirm;return 'Plot cleared'
     })
   }
 }
 return rows
}
export function settlementOptions(s,q){return choices(s,q).map(({run,...row})=>row)}
export function settlementAct(w,p,msg){
 if(p.zone!=='settlement'||p.travel||p.hp<=0)return 'Visit Willowstead by ferry.'
 const s={self:p,...settlementView(w,p)}
 const q=settlementPoints(s).find(o=>o.id===msg.id)
 if(!q||Math.hypot(p.x-q.x,p.z-q.z)>q.range+.2)return 'Move closer to interact.'
 const choice=choices(s,q).find(row=>row.item===msg.item&&!row.disabled)
 if(!choice)return 'Check your supplies and plot.'
 if(msg.item==='confirm'&&confirmations.get(p)!==p.settlement.lots[p.settlement.confirm])
   return 'Select Reclaim building first.'
 confirmations.delete(p)
 delete p.settlement.confirm
 const response=choice.run(w)
 if(!msg.item.startsWith('visit:')&&msg.item!=='reclaim')w.rewardCheckpoint=true
 const type=msg.item==='gather'||msg.item==='pick'||msg.item==='collect'?'harvest':
   msg.item==='water'?'water':msg.item.startsWith('plant:')?'plant':
   msg.item.startsWith('visit:')||msg.item==='reclaim'?'ui':'craft'
 w.events?.push({type,who:p.id,x:p.x,z:p.z,zone:p.zone})
 return response
}
