// A purchase is a server-side exchange. No total, tier, character ID or stock
// count comes from a client. Keep the old wallet and ingredient ledger intact.
import {equipment,record} from './fleet.js'
import crops from './data/lore/crops.json' with {type:'json'}

export const shops={
 cloth:['Tailor','Shirt','Garden uniforms','Saltwind sails','Midnight brocade'],
 plate:['Armorer','Shield','Quay patrol','Glacier guard','Sun court'],
 arms:['Weaponsmith','Swords','Forge stamps','Icelight edges','Astral crests'],
 farm:['Seed exchange','Wheat','Early crops','Kitchen garden','Long harvest'],
 navy:['Skiff works','Sailboat','Harbor class','Ocean class','Flagship class'],
 builder:['Builders’ yard','Hammer','Willow lumber','Glassworks','Estate pieces'],
 angler:['Tackle house','Fish','Fishmongers','Open water','Tournament pins'],
 elixir:['Apothecary','FlaskConical','First aid','Powder room','Ritual kits'],
 gems:['Lapidary','Gem','Cut stones','Royal stones','Starlight hearts'],
 colors:['Heraldry','Flag','Trade guilds','Seasonal orders','Royal standards']
}
export const stock=Object.create(null)
const add=(shop,line,id,name,price,detail,fields={})=>{
 stock[id]={shop,line,id,name,price,detail,icon:shops[shop][1],...fields}
}
const collections=[
 ['Hearth','#2c968a','#a7ffd8',['Orchard mantle','Copper watch','Quayside edge','Dewdrop','Ferry seal']],
 ['Aurora','#4160bd','#baf5ff',['Navigator’s coat','Tusk guard','Frostbrand','Polar sapphire','Ice pennant']],
 ['Eclipse','#803f9d','#ffdb8d',['Astronomer’s cape','Corona plate','Nova sigil','Solstice heart','Nine stars']]
]
const alt=[
 ['Rosewood','#ae3955','#ffbcbd',['Cherry blossom','Rosethorn mail','Briar edge','Rose opal','Garden seal']],
 ['Osprey','#295178','#73e7fe',['Pilot’s uniform','Breaker mail','Stormglass','Deepwater eye','Tide ensign']],
 ['Regent','#994643','#ffedab',['Imperial velvet','Palace cuirass','Lightbringer','Crownfire','Sun standard']]
]
const styles=['cloth','plate','arms','gems','colors']
for(const [line,family] of [collections,alt].entries()){
 for(const [tier,[series,base,trim,names]] of family.entries()){
  const rank=tier+1
  const descriptions=[
   '+'+rank*4+'% garden growth in the harbor.',
   'Receive '+rank*2+'% less monster damage.',
   'Deal '+rank*2+'% more weapon damage to monsters.',
   'Healing tonics restore '+(40+rank*4)+' HP.',
   'A heraldic sash in '+series+' colors. Cosmetic.'
  ]
  names.forEach((name,i)=>{
   const shop=styles[i]
   const level=tier===0?1:tier===1?3:6
   const gate=shop==='cloth'?['gardening',[0,8,28][tier],'harvests']:
     shop==='colors'?['quests',[0,3,12][tier],'quests']:
     shop==='gems'?['crafting',[0,4,12][tier],'crafts']:
     ['level',level,'level']
   add(shop,rank,shop+rank+(line?'b':'a'),name,[28,138,480][tier]+[0,14,16,8,22][i]+line*7,descriptions[i],{
    slot:shop,base,trim,series,gate
   })
  })
 }
}
for(let i=1;i<=3;i++){
 const grade=['Bronze','Silver','Starsteel'][i-1]
 add('navy',i,'armor'+i,grade+' plates',[45,125,330][i-1],(100+10*i)+' hull · also earn with '+[3,10,24][i-1]+' catches.',{rig:'armor',icon:'Shield'})
 add('navy',i,'cannon'+i,grade+' cannons',[60,150,370][i-1],(25+3*i)+' shot · also earn with '+[1,4,8][i-1]+' quests.',{rig:'cannon',icon:'Bomb'})
}
// Exclude the four guardian crops. Their original progression gates and
// Pipkin's single-seed offers stay at the Crystal Market.
for(const [k,c] of Object.entries(crops)){
 if(['sunflower','orchid','starfruit','snowdrop'].includes(k))continue
 const line=Math.min(3,c.days)
 add('farm',line,'seeds'+k,c.name+' × 4',c.buy*4, c.days+' day crop · sell each for '+c.sell+' crystals.',{
  produce:k,goods:{[k+'Seed']:4}
 })
}
for(const [line,id,name,price,detail,goods,icon] of [
 [1,'boards','Mill offcuts',12,'Timber × 6 · enough for two planters.',{timber:6},'TreePine'],
 [1,'rivet','Shipbreaker’s bin',16,'Scrap × 4 for the foundry and watchtower.',{scrap:4},'Hammer'],
 [1,'mine','Miners’ pack',32,'Gold ore × 3 for bindings and machinery.',{ore:3},'Pickaxe'],
 [2,'prism','Prism panes',48,'Prismglass × 3 for Willowstead.',{prismglass:3},'Gem'],
 [2,'silk','Loom spool',42,'Sea silk × 3 from the tidal looms.',{seaSilk:3},'Wind'],
 [2,'pearlbox','Tide coffer',44,'Tide pearls × 2 from the deep.',{tidePearl:2},'Waves'],
 [2,'cloud','Cloud bouquet',48,'Cloud blooms × 2 from the mist gardens.',{cloudBloom:2},'Flower2'],
 [3,'canal','Rainwheel',36,'Ready to place · waters nearby garden beds.',{stored_sprinkler:1},'CloudRain'],
 [3,'archway','Wildrose arch',60,'Ready to place · a flowering gateway.',{stored_arch:1},'Flower2'],
 [3,'dockkit','Angler’s dock',62,'Ready to place · fits waterfront pads.',{stored_dock:1},'Anchor'],
 [3,'flamepit','Starfire brazier',38,'Ready to place · a blue flame hearth.',{stored_brazier:1},'Flame']
])add('builder',line,id,name,price,detail,{goods,icon})
for(const [line,id,name,price,detail,goods,icon] of [
 [1,'fresh','Fresh catch',22,'River fish × 3 · cook chowder or make sonar.',{fish:3},'FishSymbol'],
 [1,'moons','Pearl purse',125,'Moon pearl × 2 · use in a Moonseal binding.',{pearl:2},'Moon'],
 [2,'echo','Echo tube',44,'Sonar flare × 2 · improve sea catches for 90s each.',{sonarFlare:2},'Waves'],
 [2,'bait','Ocean crossing',55,'Sonar, two tonics and a trail meal.',{sonarFlare:1,potion:2,meals:1},'Ship']
])add('angler',line,id,name,price,detail,{goods,icon})
for(const [i,name] of ['Bellfin brooch','Marlin clasp','Eclipse pin'].entries()){
 add('angler',3,'pin'+i,name,[36,165,420][i],'Earn '+(i+1)+' extra crystals on each perfect reel.',{
  slot:'angler',base:['#2c7277','#4357b6','#923973'][i],trim:['#8dffe2','#b1e3ff','#ffd8a2'][i],
  series:'Tide',power:i+1,gate:['fishing',[2,12,30][i],'catches']
 })
}
for(const [line,id,name,price,detail,goods,icon] of [
 [1,'tonics','Herbalist’s belt',34,'Healing tonic × 3 · use in combat.',{potion:3},'FlaskConical'],
 [1,'rations','Willow provisions',28,'Trail meals × 2 · share at the village board.',{meals:2},'Utensils'],
 [2,'flasks','Powder satchel',38,'Fire flask × 4 · ignite foes and powder stores.',{bomb:4},'Bomb'],
 [2,'expedition','Expedition crate',78,'Four tonics and four fire flasks.',{potion:4,bomb:4},'Package'],
 [3,'tonicward','Pearl ward',23,'12s shield · activate in the workshop.',{wardDraught:1},'ShieldCheck'],
 [3,'attune','Attunement kit',105,'+10% damage against monsters for 3 minutes.',{attunement:1},'Zap']
])add('elixir',line,id,name,price,detail,{goods,icon})

export const gearSlots=[...styles,'angler']
export const wears=(p,slot)=>stock[p.attire?.[slot]]
export const shopSafe=p=>p.hp>0&&!p.duel&&!p.arena&&!p.travel&&!p.harborFight&&
 (['harbor','market','home','forge','settlement','manor','chalet','inn','library'].includes(p.zone)||p.zone?.startsWith('atelier-'))
export const shopSerial=p=>p.outfitter?.serial??0
export function outfitBonus(p,stat){
 if(!p.attire||p.duel||p.arena)return 1
 if(stat==='damage')return 1+(wears(p,'arms')?.line||0)*.02
 if(stat==='defense')return 1-(wears(p,'plate')?.line||0)*.02
 if(stat==='tonic')return 1+(wears(p,'gems')?.line||0)*.1
 if(stat==='growth')return 1+(wears(p,'cloth')?.line||0)*.04
 return 1
}
// Only known, equipped SKU codes reach another traveler. Their own account,
// receipts, locked products and wallet stay out of the appearance snapshot.
export function fitAttire(p){
 const worn={}
 for(const slot of gearSlots){
  const id=p.attire?.[slot]
  if(typeof id==='string'&&stock[id]?.slot===slot&&p.outfitter?.owned?.[id]===true)worn[slot]=id
 }
 if(Object.keys(worn).length)p.attire=worn
 else delete p.attire
}
export const outfitKey=p=>p.attire?gearSlots.map(s=>p.attire[s]||'').join(','):''
export function offer(p,q){
 const owned=!!q.slot&&p.outfitter?.owned?.[q.id]===true
 const equipped=owned&&p.attire?.[q.slot]===q.id
 if(owned)return {owned,equipped,action:equipped?'remove':'wear',lock:shopSafe(p)?'':'Return to town'}
 if(q.rig){
  const tier=equipment(record(p))[q.rig]
  if(tier>=q.line)return {owned:true,lock:'Unlocked'}
  if(tier+1!==q.line)return {lock:'Get tier '+(q.line-1)+' first'}
 }
 if(q.gate){
  const [skill,goal,name]=q.gate
  const current=skill==='level'?p.level:skill==='quests'?record(p).quests:p.skills?.[skill]||0
  if(current<goal)return {lock:skill==='level'?'Reach level '+goal:current+' / '+goal+' '+name}
 }
 if(!shopSafe(p))return {lock:'Return to town'}
 if((p.inv.crystal||0)<q.price)return {lock:'Need '+(q.price-(p.inv.crystal||0))+' more'}
 if(q.goods&&Object.entries(q.goods).some(([k,n])=>(p.inv[k]||0)>1e9-n))return {lock:'Pack full'}
 return {action:'buy'}
}
export function merchandiseAct(p,{id,item},ctx={}){
 const q=typeof id==='string'&&stock[id]
 if(!q||typeof item!=='string')return 'Select an item from the shop.'
 const {action,lock}=offer(p,q)
 if(lock)return lock
 const serial=shopSerial(p)
 if(!Number.isSafeInteger(serial)||serial<0||serial>=Number.MAX_SAFE_INTEGER||item!==action+':'+serial)
  return 'Your pack changed. Review the order again.'
 const wallet=p.outfitter??={owned:{}}
 wallet.serial=serial+1
 if(action==='buy'){
  p.inv.crystal-=q.price
  if(q.goods){
   for(const [k,n] of Object.entries(q.goods))p.inv[k]=(p.inv[k]||0)+n
  }else{
   wallet.owned??={}
   wallet.owned[id]=true
   if(q.rig)delete p.fleet[q.rig] // Auto-fit the strongest purchased or earned tier.
  }
  ctx.progress?.(p,'buy',id)
  ctx.emit?.({type:'craft',who:p.id,to:p.id,x:p.x,z:p.z,zone:p.zone})
 }
 if(q.slot){
  p.attire??={}
  if(action==='remove')delete p.attire[q.slot]
  else p.attire[q.slot]=id
  fitAttire(p)
 }
 return q.name+(action==='remove'?' stored':q.goods?' packed':' equipped')+(action==='buy'?' · −'+q.price+' crystals':'')
}
