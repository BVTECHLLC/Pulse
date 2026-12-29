import {bellPatrols,bellSight,bellVictory,bellStrike,bellLife} from './bellspire.js'
import {ionaKit,ionaStance} from './iona.js'
import {houses} from './map.js'
import {outfitBonus} from './merchandise.js'
import {guardians,islandPatrols,islandProps,guardianCast} from './guardians.js'
// The only combat simulation, shared by the offline runner and the server.
// Positions are in metres, time in seconds. No scene graph or wall clock here.
import {templates, elements, itemRules} from './data/lore/templates.js'
import {raiding,harborFallen} from './harbor-battle.js'
import {valid} from './navigation.js'
import {siegeBomb} from './siege.js'
import {isDepth,depthFree,depthLOS} from './depth-plan.js'
import {tuning} from './voyage.js'

const rules=tuning.combat
const {sin,cos,min,max,hypot,atan2,round}=Math
const dist=(a,b)=>hypot(b.x-a.x,b.z-a.z)
const angle=(a,b)=>atan2(b.x-a.x,b.z-a.z)
const clamp=(v,a,b)=>max(a,min(v,b))
const basis=(name,boss,speed,radius,range,windup,rest,aggro=8)=>({name,speed,radius,range,windup,rest,aggro,boss})
const types={
  brawler:basis('Brass knuckle',false,2.5,.52,1.9,.83,1.12),
  archer:basis('Roofbow',false,0,.5,10.5,1.2,1.7,10.5),
  sapper:basis('Ash sapper',false,1.9,.55,7.5,1.27,1.7),
  wolf:basis('Rimefang',false,3.35,.6,2.65,.74,1.2),
  wisp:basis('Gloam wisp',false,2.25,.45,5.5,1.1,1.5),
  colossus:basis('Vaultheart · Iron Marshal',true,2.42,1.42,3.9,1.29,1.35,10),
  wyvern:basis('Cinderwing · Prismatic Gale',true,4.5,1.12,5.8,1.15,1.12,9),
  breaker:basis('Riftbreaker · Hollow Titan',true,1.95,1.5,4.5,1.48,1.54,9),
  yule:basis('Briarhart · Winter King',true,3.05,1.02,5.3,1.18,1.3,10),
  ray:basis('Moonveil ray',false,3.7,.83,4.35,1.14,1.35),
  briar:basis('Briar Matriarch',true,2.38,1.13,5.1,1.42,1.58,8),
  admiral:basis('The Brass Admiral',true,2.6,1.3,6.15,1.25,1.34,8),
  oracle:basis('The Sunken Oracle',true,2.84,1.45,6.42,1.29,1.3,8),
  ...guardians
}
export const bossKinds=Object.keys(types).filter(id=>types[id].boss)
export const towerRange=12
// Movable patrol pairs and sentries. The two elevated positions have matching
// battlements in the Emberblast mesh. Bosses have stable, zone-unique IDs.
const encounters={
  ember:[['brawler',-1,8],['brawler',1,7],['archer',-9,3,3],['sapper',4,2],
    ['brawler',-2,-3,0,'Skeleton_Warrior','Ash sentinel'],['archer',9,-8,3],['sapper',-5,-8],['colossus',0,-15]],
  caldera:[['wisp',-4,9,0,'Wasp','Glass wasp'],['wolf',3,9,0,'Spider','Crag spider'],['wyvern',-2,1],['wisp',6,-6,0,'Skeleton_Mage','Shard caller'],['breaker',0,-15]],
  frost:[['wolf',1,8],['wolf',-1.5,7,0,'Frog','Snowcap hopper'],['wisp',-5,1],['wolf',4,-2,0,'Snake','Rime adder'],['wisp',3,-8],['yule',0,-15]],
  orchid:[['wolf',1,9,0,'Frog','Orchid hopper'],['wisp',-4,3,0,'Wasp','Roseglass wasp'],
    ['wolf',4,0,0,'Snake','Thorncoil'],['wolf',-2,-5,0,'Spider','Silkweaver'],['briar',0,-15,0,'briar']],
  gale:[['brawler',-1.5,9,0,null,'Harbor watch'],['brawler',1,9,0,null,'Gate sergeant'],
    ['sapper',-4,4,0,null,'Brass bombardier'],['archer',4,2,0,null,'Quayside bow'],
    ['brawler',-3,-3,0,null,'Vault marshal'],['sapper',5,-7,0,null,'Fusekeeper'],
    ['brawler',0,-7,0,null,'Admiral’s guard'],['admiral',0,-15,0,'admiral']],
  lagoon:[['ray',-2,9,0,'ray'],['wolf',4,6,0,'Snake','Reef viper'],['ray',5,0,0,'ray','Abyssal ray'],
    ['wisp',-4,-2,0,'Skeleton_Mage','Drowned cantor'],['brawler',-1,-6,0,'Skeleton_Warrior','Coral revenant'],
    ['oracle',0,-15,0,'oracle']],
  ...bellPatrols,
  ...islandPatrols
}
const props={
  ember:[['barrel',-2.5,10],['keg',-5,8],['barrel',-5,5],['wall',-4,2],['barrel',2.5,6],['pylon',5,4],
    ['keg',5,1],['barrel',3,-2],['wall',4,-5],['barrel',-3,-5],['pylon',-6,-7],['keg',-4,-10],
    ['barrel',-3,-13],['keg',5,-13],['barrel',4,-16]],
  caldera:[['pylon',5,6],['pylon',-5,3],['pylon',-6,-1],['wall',3,-6],['pylon',-4,-11],['pylon',4,-15]],
  frost:[['ice',-2.5,10],['ice',-5,8],['ice',4,5],['ice',4,2],['ice',-4,-3],['ice',-5,-6],['ice',4,-11],['ice',-3,-14]],
  orchid:[['pylon',-5,7],['pylon',4,3],['pylon',-4,-8],['pylon',4,-13]],
  gale:[['barrel',-5,9],['keg',-5,6],['barrel',5,5],['keg',5,1],['barrel',5,-3],
    ['keg',-5,-3],['barrel',-5,-7],['barrel',5,-11],['keg',5,-14],['keg',-5,-15]],
  lagoon:[['ice',-5,11],['pylon',-3,7],['ice',3,3],['pylon',4,-4],['pylon',-4,-11],['ice',5,-12]],
  ...islandProps
}
// A raid should survive long enough to show each move, even with a geared
// party. Lock the group multiplier on first contact so late spectators cannot
// refill a wounded guardian. Fresh spawns recalculate from the original HP.
const toughness={colossus:2.16,wyvern:3.1,breaker:3.85,yule:2.56,brawler:1,archer:1.1,wolf:1.2,wisp:1.27,sapper:1.1}
const frontier={...guardians,ray:{hp:82,damage:13},briar:{hp:560,damage:14},admiral:{hp:960,damage:21},oracle:{hp:1180,damage:23}}
const health=kind=>frontier[kind]?.hp??round(templates[kind].hp*toughness[kind])
// Affixes change the puzzle. Numeric growth is deliberately shallower
// than the XP curve, and identical at spawn, engagement and reset.
const baseHP=m=>round(health(m.kind)*bellLife(m.skin)*(m.elite?2:1)*(1+((m.tier||1)-1)*(types[m.kind].boss?.085:.055)))
// Keep contribution records out of public snapshots. Time starts on first
// contact, including the approach to an aggroed guardian.
const encountersInFlight=new WeakMap()
function book(m,p){
  const scores=encountersInFlight.get(m)?.scores
  if(!scores)return
  if(!scores.has(p.id))scores.set(p.id,{damage:0,dodges:0,interrupts:0,hits:0})
  return scores.get(p.id)
}
function record(w,p,key){
  for(const m of w.enemies){
    if(!m.boss||m.zone!==p.zone||m.hp<=0||dist(p,m)>18)continue
    const entry=book(m,p)
    if(entry)entry[key]++
  }
}
function results(w,m,p){
  const time=max(.1,round((w.time-encountersInFlight.get(m).start)*10)/10)
  const entry=book(m,p)
  return {...entry,time,dps:round(entry.damage/time*10)/10}
}
function engage(w,m){
  if(!m.boss)return
  if(!encountersInFlight.has(m))encountersInFlight.set(m,{start:w.time,scores:new Map()})
  if(m.party)return
  const party=w.players.filter(p=>p.mode==='fight'&&vulnerable(p)&&nearby(m,p,14))
  m.party=max(1,party.length)
  // Bindings give up to 12 extra damage per strike. A gentler HP increase
  // lets geared crews see the later patterns while retaining their edge.
  const bindings=frontier[m.kind]?party.reduce((n,p)=>n+clamp(p.gear||0,0,3),0)/m.party:0
  m.hp=m.maxHp=round(baseHP(m)*(1+.64*(m.party-1))*(1+.055*bindings))
}

const explosives={
  barrel:{hp:12,r:3.8,damage:46},keg:{hp:16,r:4.65,damage:58},
  pylon:{hp:24,r:4.85,damage:62},ice:{hp:16,r:4.1,damage:48},wall:{hp:34,r:2.35,damage:34}
}

// Adapted Portal class kit. Cooldowns are seconds. Combos, gear and meals
// improve damage regardless of class. The final slot always spends 100 charge.
const spell=(name,element,detail,cooldown,range,radius,damage,options)=>({name,element,detail,cooldown,range,radius,damage,...options})
const mage=[
  spell('Starfall','storm','Blast a cluster around your target.',4.5,9,4,34,{splash:true}),
  spell('Stillstorm','frost','Interrupt nearby enemy attacks.',9.5,7,7,24,{interrupt:2}),
  spell('Skybreak','storm','Hit every enemy within eight metres.',18,8,8,92)
]
const knight=[
  spell('Challenge','sun','Draw the attention of nearby foes.',6,6,6,31,{taunt:5}),
  spell('Sunwall','sun','Shield your party from half damage.',11,7,7,0,{shield:4}),
  spell('Citadel','sun','Slam foes and shield allies for six seconds.',18,7,7,71,{shield:6,taunt:6})
]
const rogue=[
  spell('Twin Cut','void','Cut one enemy and build a combo.',3.5,5,1,38,{single:true,build:2}),
  spell('Sever','void','Spend a combo to finish a wounded enemy.',6.5,5,1,29,{single:true,finisher:true}),
  spell('Afterimage','void','Deliver one devastating strike.',18,7,1.5,128,{single:true,build:3})
]
const ranger=[
  spell('Briar Spark','leaf','Shoot thorns and heal nearby allies.',4.8,9,7,32,{single:true,heal:18}),
  spell('Bloom','leaf','Restore health to nearby allies.',10.5,8,8,0,{heal:42}),
  spell('Springtide','leaf','Heal your party and strike nearby foes.',18,8,8,63,{heal:70})
]
const barbarian=[
  spell('Fault line','fire','Crush nearby enemies and shatter armour.',4.9,4,4,44,{interrupt:.45}),
  spell('War cry','storm','Drive back enemies and interrupt them.',8,6,6,elements.wave.power*3,{interrupt:1.4}),
  spell('Sunhammer','fire','Smash the ground with an erupting shockwave.',18,7,7,88,{interrupt:2})
]
const shade=[
  spell('Hoarfang','frost','Throw a blade to slow a foe and prime it for shock.',4.2,7,1,34,{single:true}),
  spell('Moonveil','storm','Shock nearby enemies and ward allies for two seconds.',9,5,5,22,{shield:2}),
  spell('Nightfall','storm','Strike nearby foes. Hit a chilled target again to discharge.',18,7,7,96,{interrupt:1})
]
const kits={Mage:mage,Knight:knight,Ranger:ranger,Barbarian:barbarian,Rogue:rogue,Rogue_Hooded:shade}
export const abilities=job=>Object.hasOwn(kits,job)?kits[job]:knight
// These spells travel with every class. Only the three class techniques are
// available to arena fighters. Slots are a local preference, never a source
// of damage, target coordinates or cast costs for the simulation.
const field={
  rime:spell('Rimepin','frost','Chill one foe for 5 s to slow movement and windups.',7,9,1,16,{single:true}),
  flare:spell('Flare','fire','Ignite a group within 2.5 m of your target for 3 s.',9,8,2.5,15,{splash:true}),
  echo:spell('Echo','storm','Shock one foe. Strike a burning or chilled foe to discharge.',6,9,1,20,{single:true}),
  gale:spell('Crosswind','storm','Interrupt nearby foes and push ordinary patrols back.',12,4,4,10,{interrupt:.85,repel:16}),
  ward:spell('Sunveil','sun','Halve damage to nearby allies and yourself for 2.5 s.',14,5,5,0,{shield:2.5}),
  mend:spell('Tide Mend','leaf','Restore 20 health to yourself and nearby allies.',16,5,5,0,{heal:20})
}
const fieldRecovery=1.4
const fieldActions=Object.keys(field)
for(const ability of Object.values(field)){
  ability.cost=12
  ability.detail+=' · '+ability.range+' m · '+ability.cooldown+' s · '+ability.cost+' stamina'
}
export const spellActions=Object.freeze(['skill','support','ultimate',...fieldActions])
const books=new Map(Object.values(kits).map(kit=>[kit,[...kit,...Object.values(field)]]))
export const spellbook=job=>books.get(abilities(job))
const basicRange=p=>p.job==='Ranger'?7:p.job==='Mage'?5.7:p.job==='Rogue_Hooded'?4.25:2.55
const basicPower=p=>p.job==='Barbarian'?21:p.job==='Rogue'?19:p.job==='Rogue_Hooded'?17:p.job==='Mage'?16:p.job==='Knight'?16:15
const boosted=(p,power)=>round((power+min(7,(p.level||1)-1)+(p.gear||0)*itemRules.sword.bonus)*(p.buff>0?1.25:1)*(p.charmTime>0?1.1:1)*outfitBonus(p,'damage'))
const timers=['roll','parry','parryCD','attack','hit','comboWindow','shield','invuln','alert','staminaDelay']
const battle=q=>q.zone==='harbor'?raiding(q):!q.duel&&(Object.hasOwn(encounters,q.zone)||isDepth(q.zone))&&q.z<=15&&!q.travel&&!q.ferry&&!q.room
const vulnerable=q=>q.hp>0&&battle(q)
const clear=(a,b)=>bellSight(a,b)&&(!isDepth(a.zone)||(!a.depth&&b.depth?depthLOS(b,a):depthLOS(a,b)))
// Intersect the weapon's reach with the same footprint used for movement.
// A long facade or barricade can be struck at a corner, and a tracer should
// end on its visible surface instead of extending through the whole building.
const facades=Object.fromEntries(houses.map(h=>[h.id,h]))
const wallSize={w:2.76,d:.86}
const footprint=q=>q.structure?facades[q.structure]:q.kind==='wall'?wallSize:null
function contact(p,q){
  const shape=footprint(q)
  if(!shape)return q
  return {x:clamp(p.x,q.x-shape.w/2,q.x+shape.w/2),z:clamp(p.z,q.z-shape.d/2,q.z+shape.d/2)}
}
function reach(p,q){
  if(footprint(q))return dist(p,contact(p,q))
  return max(0,dist(p,q)-(q.radius||(q.fuse!==undefined?.38:0)))
}
const nearby=(p,q,r)=>p.zone===q.zone&&q.hp>0&&reach(p,q)<=r+1e-7&&clear(p,q)
const buffered=new WeakMap()
const emit=(ctx,q,type,info)=>ctx.emit({type,x:q.x,z:q.z,zone:q.zone,...(q.zone==='harbor'?{battle:true}:{}),...info})
const countdown=(q,k,dt)=>{q[k]=max(0,q[k]-dt)}
const pools=new WeakMap()
function pooled(w){
  if(!pools.has(w)) pools.set(w,{hazards:[],shots:[]})
  return pools.get(w)
}

export function initCombat(w){
  w.enemies=[]
  w.props=[]
  w.hazards=[]
  w.shots=[]
  w.attackSerial=0
  w.spawnSerial=0
  w.storms={ember:6,caldera:4,frost:7}
  for(const [zone,list] of Object.entries(encounters))spawnDepth(w,zone,list,props[zone],1)
}
// A shared factory keeps patrol behaviour, telegraphs and reward credit
// identical across the islands, ambush waves and the deeper tier maps.
export function spawnDepth(w,zone,list,objects=[],tier=1){
  const deep=isDepth(zone)
  const affixes=rules.affixes.slice(0,clamp(tier-1,0,rules.affixes.length))
  for(const [i,[kind,x,z,y=0,skin,name,elite=false]] of list.entries()){
    const def=types[kind], hp=baseHP({kind,skin,elite,tier})
    const id=deep?`${zone}-${kind}-${++w.spawnSerial}`:def.boss?kind:zone+'-'+kind+i
    w.enemies.push({
      id,name:name||def.name,skin,kind,zone,x,y,z,homeX:x,homeZ:z,yaw:0,tier,elite,affixes,status:{},
      hp,maxHp:hp,boss:def.boss,radius:def.radius,phase:1,state:'idle',timer:.35,death:0,hit:0,poise:0,
      target:null,taunt:0,rest:.4,stagger:0,sequence:0,seed:i*2.305,hits:{},vx:0,vz:0
    })
  }
  for(const [i,[kind,x,z]] of objects.entries()){
    const hp=explosives[kind].hp
    w.props.push({zone,id:zone+'-prop'+(deep?++w.spawnSerial:i),kind,x,z,hp,maxHp:hp,fuse:0,respawn:0,by:null})
  }
}
export function initFighter(p){
  buffered.delete(p)
  engagements.delete(p)
  hiddenLock.delete(p)
  huntPaused.delete(p)
  Object.assign(p,{target:null,order:[],combo:0,charge:0,vx:0,vz:0,rollYaw:0,block:false,ward:null,
    stamina:rules.cap,cd:{attack:0,heavy:0,roll:0,bomb:0,potion:0,ionaBolt:0,ionaHeal:0}})
  for(const key of spellActions)p.cd[key]=0
  for(const k of timers)p[k]=0
}

export function blockedByProp(w,zone,x,z){
  if(zone==='ember'&&((Math.abs(x+9)<1.65&&Math.abs(z-3)<1.65)||(Math.abs(x-9)<1.65&&Math.abs(z+8)<1.65)))return true
  return w.props.some(q=>q.zone===zone&&q.hp>0&&(q.kind==='wall'
    ?Math.abs(q.x-x)<1.64&&Math.abs(q.z-z)<.69:hypot(q.x-x,q.z-z)<.64))
}

// Preserve the previous Nine Shores cycle order across moving mobs. A distant
// explicit lock must never cause auto attack to pull the next closest patrol.
function targets(w,p,r){
  return w.enemies.filter(m=>nearby(p,m,r)).sort((a,b)=>dist(p,a)-dist(p,b))
}
const huntPaused=new WeakSet()
function cycle(w,p,dir,range=18){
  huntPaused.delete(p)
  const ids=targets(w,p,range).map(m=>m.id)
  const order=p.target?p.order.filter(id=>ids.includes(id)):[]
  p.order=order.concat(ids.filter(id=>!order.includes(id)))
  const n=p.order.length, i=p.order.indexOf(p.target)
  p.target=n?p.order[i<0?(dir===1?0:n-1):(i+dir+n)%n]:null
  return n?undefined:'No enemies in view.'
}
function lock(w,p,id){
  if(p.target&&p.target===id){
    if(p.activity==='hunt')huntPaused.add(p)
    p.target=null;p.order=[];return
  }
  const ordered=targets(w,p,18)
  const m=ordered.find(m=>m.id===id)
  if(!m)return 'That foe is out of sight.'
  huntPaused.delete(p)
  p.target=m.id
  p.order=ordered.map(m=>m.id)
  p.yaw=angle(p,m)
  if(m.kind==='archer')return 'Skyhook · Strike reaches sentries up to '+towerRange+' m.'
}
// Move packets must not steer the weapon away from the lock while strafing.
// Briefly losing the sight line to a pillar must not pull a different pack.
// Every hit still checks its own range and line of sight at the instant of use.
const hiddenLock=new WeakMap()
function trackLock(w,p){
  if(!p.target){hiddenLock.delete(p);return}
  const m=w.enemies.find(m=>m.id===p.target&&m.zone===p.zone&&m.hp>0)
  if(m&&reach(p,m)<=20){
    if(clear(p,m)){
      hiddenLock.delete(p)
      const q=contact(p,m)
      if(!p.roll&&dist(p,q)>.01)p.yaw=angle(p,q)
      return
    }
    const lost=hiddenLock.get(p)
    if(lost?.id!==p.target){hiddenLock.set(p,{id:p.target,until:w.time+.85});return}
    if(w.time<lost.until)return
  }
  hiddenLock.delete(p)
  p.target=null
}
function select(w,p,r,allowProps){
  if(p.target)return w.enemies.find(m=>m.id===p.target&&nearby(p,m,r))
  const enemy=targets(w,p,r)[0]
  if(!allowProps)return enemy
  // Allow a deliberate swing at a nearby powder keg even when surrounded.
  const facing=q=>cos(angle(p,contact(p,q))-p.yaw)>.62
  const prop=w.props.filter(q=>!q.fuse&&nearby(p,q,r)&&facing(q)).sort((a,b)=>dist(p,a)-dist(p,b))[0]
  return !enemy||prop&&reach(p,prop)<reach(p,enemy)-.2?prop:enemy
}

function heal(ctx,p,n,tag){
  const amount=min(p.maxHp-p.hp,n)
  if(amount<=0)return 0
  p.hp+=amount
  emit(ctx,p,'heal',{who:p.id,amount:round(amount),...(tag?{tag}:{})})
  return amount
}
export function aidCredit(w,p,q){
  if(!w.enemies||p===q||q.alert<=0||p.zone!==q.zone||!battle(p)||!battle(q))return
  for(const m of targets(w,q,14)){
    if(m.target===q.id||w.time-m.hits[q.id]<=25)m.hits[p.id]=w.time
  }
}
function push(q,from,speed){
  const a=angle(from,q)
  q.vx=sin(a)*speed
  q.vz=cos(a)*speed
}
function moveMob(w,m,x,z){
  if(m.y>0||m.structure)return
  if(m.villager){
    if(valid('harbor',x,m.z))m.x=x
    if(valid('harbor',m.x,z))m.z=z
    return
  }
  if(isDepth(m.zone)||Object.hasOwn(bellPatrols,m.zone)){
    const fits=(x,z)=>z<=14.75&&valid(m.zone,x,z)&&depthFree(m,x,z)&&!blockedByProp(w,m.zone,x,z)
    // A dive can span several metres. Resolve the whole path to prevent
    // teleporting through corners or closed gates.
    const n=max(1,Math.ceil(hypot(x-m.x,z-m.z)*4))
    const dx=(x-m.x)/n,dz=(z-m.z)/n
    for(let i=0;i<n;i++){
      if(fits(m.x+dx,m.z))m.x+=dx
      if(fits(m.x,m.z+dz))m.z+=dz
    }
    return
  }
  // Keep patrols in the unobstructed fighting lane. Slide around obstacles.
  const limit=m.zone==='gale'?5.85:m.boss?7.7:8.5
  x=clamp(x,-limit,limit)
  z=clamp(z,-20,14.75)
  if(!blockedByProp(w,m.zone,x,m.z))m.x=x
  if(!blockedByProp(w,m.zone,m.x,z))m.z=z
}
function interrupt(w,m,time,p){
  if(m.structure||m.hp<=0||m.state==='transition'||m.state==='enrage')return
  // Several players alternating stuns should still have to dodge. Phase
  // changes (zero duration) must always retire the previous warning.
  if((m.boss||m.elite)&&time>0){
    if(m.poise>0)return
    if(isDepth(m.zone))m.poise=time+1.4+.45*m.tier
    else if(m.party>1||m.boss)m.poise=time+min(3,1.05+.2*m.party)
  }
  if(p&&time>0&&(m.state==='windup'||m.state==='strike'))record(w,p,'interrupts')
  m.state='stagger'
  m.timer=time
  m.rest=.55
  for(const h of w.hazards)if(h.mob===m.id)h.cancelled=true
}
const dodges=new WeakSet()
function spend(p,cost){
  p.stamina=max(0,p.stamina-cost)
  p.staminaDelay=rules.delay
}
function hurt(w,p,power,source,ctx,m){
  if(!vulnerable(p))return
  if(p.invuln>0){
    // One reward per roll, even through an overlapping wave of hazards.
    if(m&&p.roll>0&&p.mode==='fight'&&!dodges.has(p)){
      dodges.add(p)
      record(w,p,'dodges')
      p.charge=min(100,p.charge+10)
      emit(ctx,p,'parry',{who:p.id,yaw:p.yaw,dodge:true})
    }
    return
  }
  const defending=p.mode==='fight'&&p.block&&p.stamina>0
  if(defending&&p.parry>0&&m?.hp>0){
    interrupt(w,m,m.boss?.8:1.4,p)
    p.charge=min(100,p.charge+25)
    p.stamina=min(rules.cap,p.stamina+20)
    p.staminaDelay=0
    p.invuln=.28
    p.parry=0
    p.yaw=angle(p,m)
    m.hits[p.id]=ctx.time
    emit(ctx,p,'parry',{who:p.id,yaw:p.yaw})
    return
  }
  if(defending){
    spend(p,12)
    if(!p.stamina)p.block=false
    emit(ctx,p,'block',{who:p.id,yaw:p.yaw})
  }
  if(m&&p.shield>0&&p.ward!=null)m.hits[p.ward]=ctx.time
  const amount=min(p.hp,max(1,round(power*(defending?.26:1)*(p.shield>0?.5:1)*(p.job==='Knight'?.8:1)*outfitBonus(p,'defense'))))
  p.hp-=amount
  record(w,p,'hits')
  p.hit=.18
  p.alert=5
  p.invuln=.27
  if(!defending)push(p,source,amount>15?8:4.4)
  emit(ctx,p,'hit',{amount:round(amount),who:p.id,ally:true,heavy:amount>15})
}
const eligible=(m,q,time)=>q.zone===m.zone&&!q.duel&&m.hits[q.id]!=null&&time-m.hits[q.id]<=(m.boss?25:12)&&dist(q,m)<=18
// The kill ledger also includes indirect support and Iona's own damage.
// Keep short-lived player hits separately so she can't chain attacks on
// her own, pull an unengaged patrol, or inherit another traveler's target.
const engagements=new WeakMap()
function assist(w,p,ctx){
  if(p.mode!=='fight'||!battle(p)||p.zone==='harbor'||ionaStance(p)==='rest'){
    engagements.delete(p)
    return
  }
  const hits=engagements.get(p)
  if(!hits&&!p.hit)return
  let target
  if(hits){
    for(const [m,until] of hits){
      if(ctx.time>=until||m.hp<=0||p.zone!==m.zone){hits.delete(m);continue}
      if(p.cd.ionaBolt||p.target&&m.id!==p.target||!nearby(p,m,9))continue
      if(!target||dist(p,m)<dist(p,target))target=m
    }
    if(!hits.size)engagements.delete(p)
  }
  // A swing at empty air sets alert. Second Wind requires actual contact.
  const send=(kind,q,amount)=>emit(ctx,q,'iona',{to:p.id,who:p.id,y:q.y||0,kind,amount})
  if(!p.cd.ionaHeal&&(p.hit>0||hits?.size)&&p.hp<=p.maxHp*.55){
    const kit=ionaKit(p)
    if(p.hp<=p.maxHp*kit.threshold){
      p.cd.ionaHeal=kit.healCD
      send('heal',p,round(heal(ctx,p,kit.heal,'Iona')))
      return
    }
  }
  if(!target)return
  const kit=ionaKit(p),before=target.hp
  p.cd.ionaBolt=kit.boltCD
  // No physical source = no knockback or renewal of the four-second window.
  // Ordinary armor, loot, boss credit and castle seals still apply.
  wound(w,target,p,kit.damage,ctx,null,1,'Iona')
  send('bolt',target,before-target.hp)
}
function wound(w,m,p,power,ctx,source,impact=1,tag=''){
  if(m.hp<=0)return
  engage(w,m)
  // Third swings bypass armor. Breakers, ultimates and explosives crack
  // the shell, leaving a short opening for the rest of the party.
  if(impact>=3&&m.affixes.includes('armored'))m.status.breach=2.5
  const resist=impact===1&&m.affixes.includes('armored')&&!m.status.breach
  if(p)m.hits[p.id]=ctx.time
  let amount=min(m.hp,round(power*(resist?.7:1)))
  // Don't complete a hall if a stray chain reaction would leave no one
  // eligible to see the extraction pedestal. A returning party can finish.
  if(amount===m.hp&&m.boss&&isDepth(m.zone)&&!w.players.some(q=>eligible(m,q,ctx.time))){
    amount=max(0,m.hp-1)
    if(!amount)return
  }
  m.hp-=amount
  if(m.structure)m.hitAt=ctx.time
  m.hit=.15
  if(p&&m.boss)book(m,p).damage+=amount
  emit(ctx,m,'hit',{amount,who:m.id,y:m.y,ally:false,heavy:impact>=2,tag:resist?'Resist':tag})
  if(m.hp<=0){
    m.state='dead'
    m.timer=m.boss?52:26
    m.death=0
    for(const h of w.hazards)if(h.mob===m.id)h.cancelled=true
    emit(ctx,m,'death',{who:m.id,boss:m.boss,kind:m.kind,y:m.y})
    if(m.zone==='harbor')return harborFallen(w,m,ctx)
    for(const q of w.players)if(eligible(m,q,ctx.time)){
      if(q.target===m.id)q.target=null
      bellVictory(w,q,m)
      if(m.boss&&ctx.boss){
        ctx.boss(q,m,results(w,m,q))
        continue
      }
      const msg=ctx.progress(q,'kill',m.kind,1,m.tier,m.elite)
      if(msg)ctx.emit({type:'notice',to:q.id,msg})
    }
    encountersInFlight.delete(m)
    m.hits={}
    return
  }
  if(p&&source&&impact>0&&p.zone!=='harbor'&&ionaStance(p)!=='rest'){
    if(!engagements.has(p))engagements.set(p,new Map())
    engagements.get(p).set(m,ctx.time+4)
  }
  if(source&&!m.structure&&!m.boss&&m.y===0&&impact>0)push(m,source,impact*3.4)
  if(m.boss){
    const phase=m.hp<=m.maxHp*rules.phases[1]?3:m.hp<=m.maxHp*rules.phases[0]?2:1
    if(phase>m.phase){
      interrupt(w,m,0)
      m.state=phase===3?'enrage':'transition'
      m.phase=phase
      m.timer=.84
      m.stagger=0
      emit(ctx,m,'phase',{who:m.id,phase,name:m.name,r:4})
    }else if(impact>=2&&(m.stagger+=impact)>=11+2*(m.party-1)){
      m.stagger=0
      interrupt(w,m,.72,p)
    }
  }else if(impact>=2)interrupt(w,m,.43,p)
}

function light(q,by,damage,delay=.15){
  if(q.hp<=0||q.fuse>0)return
  if(damage<q.hp){q.hp-=damage;return}
  q.hp=1
  q.fuse=delay
  q.by=by
}
function explode(w,q,ctx){
  const {r,damage}=explosives[q.kind]
  const p=w.players.find(p=>p.id===q.by&&p.zone===q.zone)
  q.hp=0
  q.fuse=0
  q.respawn=46
  if(p)ctx.progress(p,'explode',q.kind)
  if(p&&q.zone==='gale')siegeBomb(w,p,q.x,q.z)
  emit(ctx,q,q.kind==='ice'||q.kind==='pylon'?'shatter':'explosion',{r,kind:q.kind})
  for(const m of w.enemies)if(nearby(q,m,r))wound(w,m,p,damage,ctx,q,3)
  for(const hero of w.players)if(nearby(q,hero,r))hurt(w,hero,damage*.32,q,ctx)
  for(const other of w.props)if(other!==q&&nearby(q,other,r+.1))light(other,q.by,damage,.14+.027*dist(q,other))
}
// The shell's position and owner have already been resolved by the host.
// Hit monsters only, so bystanders at the quartermaster remain protected.
export function siegeBlast(w,x,z,p,ctx,r=4){
  if(!p||p.zone!=='gale'||!Number.isFinite(x+z+r))return
  const shell={x,z,zone:'gale'}
  for(const m of w.enemies)if(nearby(shell,m,r))wound(w,m,p,30,ctx,shell,3)
}
function propsTick(w,dt,ctx){
  for(const q of w.props){
    if(q.hp<=0){
      if(isDepth(q.zone))continue
      countdown(q,'respawn',dt)
      if(!q.respawn&&!w.players.some(p=>p.zone===q.zone&&dist(p,q)<3)&&!w.enemies.some(m=>nearby(q,m,1.65)))q.hp=q.maxHp
    }else if(q.fuse>0){
      countdown(q,'fuse',dt)
      if(!q.fuse)explode(w,q,ctx)
    }
  }
}

// A projectile and its ground warning are the same impact. The resolved point
// never follows a player after the warning is drawn. Reuse objects on long raids.
export function warn(w,origin,kind,x,z,r,delay,power,arc=0,shape={}){
  if(w.hazards.length>=96||!clear(origin,{zone:origin.zone,x,z,depth:origin.depth}))return
  const pool=pooled(w)
  const h=pool.hazards.pop()||{}
  const friendly=kind==='bomb'||kind==='storm'
  const id='a'+(++w.attackSerial)
  Object.assign(h,{id,zone:origin.zone,x,z,r,t:delay,delay,power,kind,cancelled:false,
    mob:!friendly&&origin.kind?origin.id:null,by:friendly?origin.id:null,arc,
    shape:'circle',halfWidth:0,halfLength:0,yaw:0,halfAngle:0},shape)
  w.hazards.push(h)
  if(arc){
    const s=pool.shots.pop()||{}
    const y=arc>7?arc:(origin.y||0)+(origin.boss?2.8:1.3)
    Object.assign(s,{id,zone:h.zone,x:origin.x,y,z:origin.z,kind,x0:origin.x,y0:y,z0:origin.z})
    w.shots.push(s)
  }
}
// Geometry is fixed at cast time. Damage and VFX consume the same footprint.
export function covers(h,q){
  const dx=q.x-h.x,dz=q.z-h.z
  if(h.shape==='lane'){
    const across=dx*cos(h.yaw)-dz*sin(h.yaw)
    const along=dx*sin(h.yaw)+dz*cos(h.yaw)
    return Math.abs(across)<=h.halfWidth&&Math.abs(along)<=h.halfLength
  }
  const d=hypot(dx,dz)
  return d<=h.r&&(h.shape!=='cone'||dx*sin(h.yaw)+dz*cos(h.yaw)>=cos(h.halfAngle)*d)
}
function impact(w,h,ctx){
  const {r,kind,power}=h
  const m=h.mob?w.enemies.find(m=>m.id===h.mob):null
  const p=h.by==null?null:w.players.find(q=>q.id===h.by&&q.zone===h.zone)
  if(kind==='dive'&&m)moveMob(w,m,h.x,h.z)
  if(h.by!=null){
    if(p&&kind==='bomb'&&h.zone==='gale')siegeBomb(w,p,h.x,h.z)
    for(const enemy of w.enemies)if(nearby(h,enemy,r)){
      wound(w,enemy,p,power,ctx,h,3)
      if(p&&kind==='bomb')afflict(enemy,p,'fire')
    }
  }else{
    for(const hero of w.players)if(h.zone===hero.zone&&covers(h,hero)&&clear(h,hero))hurt(w,hero,power,m||h,ctx,m)
  }
  if(['frost','hail','volley','tide','vortex','petal','bloom'].includes(kind))emit(ctx,h,'shatter',{r,kind})
  else if(kind==='storm')emit(ctx,h,'skill',{who:h.by,element:'storm',r})
  else if(kind!=='arrow'&&(kind!=='slam'||m?.boss))emit(ctx,h,'explosion',{r,kind})
  // Ordinary arrow and melee hits do not ignite adjacent scenery.
  if(!['arrow','slam','dive','frost','petal','bloom','tide','vortex'].includes(kind)){
    for(const q of w.props)if(nearby(h,q,r)&&covers(h,q))light(q,h.by,max(power,24))
  }
}
function hazardsTick(w,dt,ctx){
  const pool=pooled(w)
  for(let i=w.hazards.length-1;i>=0;i--){
    const h=w.hazards[i]
    countdown(h,'t',dt)
    if(h.arc){
      const j=w.shots.findIndex(s=>s.id===h.id)
      if(j>=0){
        const s=w.shots[j], u=1-h.t/h.delay
        s.x=s.x0+(h.x-s.x0)*u
        s.z=s.z0+(h.z-s.z0)*u
        s.y=(1-u)*s.y0+(h.arc>7?0:h.arc*4*u*(1-u))
        if(!h.t||h.cancelled)pool.shots.push(w.shots.splice(j,1)[0])
      }
    }
    if(!h.t||h.cancelled){
      if(!h.cancelled)impact(w,h,ctx)
      pool.hazards.push(w.hazards.splice(i,1)[0])
    }
  }
}
// A pair can weave finishers for a resonance hit. Never let the same hero
// prime and discharge a mark, or carry one through a boss reset.
const resonance=new WeakMap()
function duet(w,p,m,ctx){
  const mark=resonance.get(m)
  if(mark&&ctx.time<mark.ready)return false
  if(mark&&mark.by!==p&&ctx.time-mark.time<=2.4&&w.players.includes(mark.by)&&vulnerable(mark.by)&&nearby(m,mark.by,12)){
    resonance.set(m,{ready:ctx.time+5})
    for(const q of [p,mark.by])q.charge=min(100,q.charge+8)
    emit(ctx,m,'skill',{who:p.id,r:2.8,element:'storm',duet:true})
    return true
  }
  resonance.set(m,{by:p,time:ctx.time,ready:0})
  return false
}
function basic(w,p,ctx,auto=false){
  const range=basicRange(p)
  let target=select(w,p,range,!auto)
  // Ordinary swings still prefer immediate threats. When no swing connects,
  // reach a sentry, preserving the exact lock (including out-of-range locks).
  if(!target){
    let best=towerRange
    for(const m of w.enemies){
      if(m.kind!=='archer'||m.hp<=0||m.zone!==p.zone||p.target&&m.id!==p.target||!clear(p,m))continue
      const d=dist(p,m)
      if(d<=best){target=m;best=d}
    }
  }
  if(!target&&auto)return
  if(p.target&&!target)return 'Move closer or tap the target again to release it.'
  const skyhook=target?.kind==='archer'
  const point=target&&contact(p,target)
  if(point)p.yaw=angle(p,point)
  p.combo=target?p.combo%3+1:0
  p.comboWindow=abilities(p.job)===rogue?6:1.45
  p.cd.attack=(p.combo===3?.59:.38)+(skyhook?.15:0)
  p.attack=.3
  p.alert=4
  const event={who:p.id,yaw:p.yaw,combo:p.combo}
  if(target&&(skyhook||range>=4)){
    // Immediate basic attacks use the verified contact point as the tracer
    // endpoint. A shot at a battlement must visibly climb to the archer.
    event.bolt=p.job==='Ranger'?'bolt':'star'
    if(skyhook)event.skyhook=true
    event.tx=point.x
    event.tz=point.z
    event.ty=(target.y||0)+(target.boss?1.61:target.skin==='Frog'||target.skin==='Spider'?.42:1)
  }
  emit(ctx,p,'attack',event)
  if(!target)return
  const linked=target.boss&&p.combo===3&&duet(w,p,target,ctx)
  const power=boosted(p,basicPower(p)*[0,1,1.22,1.67][p.combo]*(skyhook?.82:1))+(linked?24:0)
  if(target.fuse!==undefined){light(target,p.id,power); return}
  if(skyhook&&p.combo===3)emit(ctx,target,'skill',{who:p.id,element:'storm',r:1.45,y:target.y})
  const discharge=target.status.shock&&(target.status.chill||target.status.burn)
  if(discharge)delete target.status.shock
  wound(w,target,p,power+(discharge?18:0),ctx,p,p.combo===3||discharge?2:1,discharge?'Discharge':'')
  // Third strikes cleave a 150 degree arc. No silent secondary targets for
  // ranged attacks, which preserve the old single-target selection rules.
  if(p.combo===3&&range<4&&!skyhook){
    for(const other of targets(w,p,2.65))if(other!==target&&cos(angle(p,other)-p.yaw)>.26)wound(w,other,p,power*.52,ctx,p,2)
  }
  if(p.job==='Ranger')heal(ctx,p,p.combo===3?4:2)
  p.charge=min(100,p.charge+12)
}
// Element sources stay host-only. Reapplication refreshes duration without
// resetting the next pulse. Fire burns, bleed primes a breaker, and chilled
// or burning targets conduct shock on the next weapon strike.
const burns=new WeakMap()
function afflict(m,p,element){
  if(m.hp<=0)return
  if(element==='fire'){
    m.status.burn=3.1
    burns.set(m,{by:p.id,next:burns.get(m)?.next??1})
  }else if(element==='void'||element==='leaf')m.status.bleed=5
  else if(element==='frost')m.status.chill=5
  else if(element==='storm'||element==='sun')m.status.shock=5
}
function tickStatus(w,m,dt,ctx){
  if(m.status.burn){
    const burn=burns.get(m)
    if(burn&&(burn.next-=dt)<=0){
      burn.next+=1
      const p=w.players.find(q=>q.id===burn.by&&q.zone===m.zone)
      if(p)wound(w,m,p,4,ctx,p,0,'Burn')
    }
  }
  for(const key of Object.keys(m.status))if((m.status[key]-=dt)<=0)delete m.status[key]
  if(!m.status.burn)burns.delete(m)
}
function breaker(w,p,ctx){
  if(p.stamina<rules.heavy)return 'Breaker needs '+rules.heavy+' stamina.'
  const target=select(w,p,max(3.1,basicRange(p)),true)
  if(!target)return 'Close the distance for a breaker.'
  // Cancel second/third swing recovery into a precision breaker.
  const crit=p.combo>=2&&p.comboWindow>0
  const bleed=target.status?.bleed>0
  const power=boosted(p,basicPower(p)*(crit?2.8:2.05)+(bleed?16:0))
  spend(p,rules.heavy)
  p.yaw=angle(p,target)
  p.combo=p.comboWindow=0
  p.cd.heavy=2.4
  p.cd.attack=.64
  p.attack=.44
  p.alert=4
  emit(ctx,p,'attack',{who:p.id,yaw:p.yaw,combo:3,heavy:true})
  emit(ctx,target,'skill',{who:p.id,r:1.65,y:target.y||0,element:'storm'})
  if(target.fuse!==undefined){light(target,p.id,power);return}
  if(bleed)delete target.status.bleed
  const casting=target.state==='windup'
  wound(w,target,p,power,ctx,p,3,bleed?'Bleed':crit?'Critical':'')
  if(casting&&target.state==='windup')interrupt(w,target,.92,p)
  p.charge=min(100,p.charge+16)
}
function cast(w,p,action,ctx){
  const ability=spellbook(p.job)[spellActions.indexOf(action)]
  if(action==='ultimate'&&p.charge<100)return 'Land attacks or parry to build 100 charge.'
  const {range,radius,damage,element}=ability
  const fieldCast=Object.hasOwn(field,action)
  if(fieldCast&&p.stamina<ability.cost)return ability.name+' needs '+ability.cost+' stamina.'
  // Field magic is safe to use near powder trails. Existing class attacks,
  // flasks and deliberate swings can still light the explosive scenery.
  const target=damage?select(w,p,range,!fieldCast):null
  if(!target&&(ability.single||ability.splash))return 'Move into range of your target.'
  if(ability.repel&&!w.enemies.some(m=>nearby(p,m,radius)))return 'No enemies within '+radius+' m.'
  if(target)p.yaw=angle(p,target)
  const center=ability.splash||ability.single?target:p
  let landed=0,helped=false
  if(ability.heal||ability.shield){
    for(const q of w.players){
      if(!nearby(p,q,radius)||!battle(q))continue
      if(ability.shield>q.shield){q.shield=ability.shield;q.ward=p.id;helped=true}
      if(ability.heal&&heal(ctx,q,ability.heal)>0){aidCredit(w,p,q);helped=true}
    }
    if(fieldCast&&!helped)return ability.heal?'Everyone nearby is at full health.':'A stronger ward is active.'
  }
  if(damage){
    for(const m of w.enemies){
      if(ability.single?m!==target:!nearby(center,m,radius))continue
      const extra=ability.finisher?p.combo*12+(m.hp<m.maxHp*.35?24:0):0
      wound(w,m,p,boosted(p,damage+extra),ctx,p,action==='ultimate'?3:2)
      afflict(m,p,element)
      if(ability.interrupt)interrupt(w,m,ability.interrupt,p)
      if(ability.repel&&m.hp>0&&!m.boss&&!m.elite&&!m.structure&&!m.y)push(m,p,ability.repel)
      if(ability.taunt){m.target=p.id;m.taunt=ability.taunt}
      landed++
    }
    if(!fieldCast)for(const q of w.props)if(ability.single?q===target:nearby(center,q,radius))light(q,p.id,damage)
  }
  if(fieldCast){
    spend(p,ability.cost)
    for(const key of fieldActions)p.cd[key]=max(p.cd[key],fieldRecovery)
  }else p.charge=action==='ultimate'?0:min(100,p.charge+(landed?16:0)+(landed>1&&p.job==='Mage'?10:0))
  if(ability.finisher)p.combo=0
  if(ability.build&&landed){p.combo=min(3,p.combo+ability.build);p.comboWindow=6}
  p.attack=.35
  p.alert=4
  p.cd[action]=ability.cooldown
  p.cd.attack=max(.25,p.cd.attack)
  emit(ctx,center,'skill',{who:p.id,y:center.y||0,r:ability.single?1.35:radius,element})
}
export function combatAct(w,p,action,ctx,targetId){
  if(p.zone==='arena'||p.duel)return // Only the matched pair's private simulation accepts duel input.
  if(action==='unblock'){p.block=false;p.parry=0;return}
  if(p.hp<=0)return
  if(action==='potion'){
    if(p.cd.potion>0)return 'Let the potion settle.'
    if(!(p.inv.potion>0))return 'Craft healing tonics at the workshop.'
    if(!heal(ctx,p,round(itemRules.potion.strength*outfitBonus(p,'tonic'))))return 'Already at full health.'
    p.inv.potion--
    p.cd.potion=2
    return
  }
  if(p.mode!=='fight')return 'Draw your weapon to fight.'
  if(!battle(p))return 'Sanctuary · Follow the road north to fight.'
  if(p.roll>0)return
  if(action==='lock')return lock(w,p,targetId)
  if(action==='cycle'||action==='reverse')return cycle(w,p,action==='cycle'?1:-1)
  if(p.cd[action]>0){
    // A single early tap near the end of recovery survives the next host
    // tick. Never bank a series, or transfer a tap to a different lock.
    if(action==='attack'&&!p.block&&p.cd.attack<=.14)
      buffered.set(p,{until:w.time+.18,zone:p.zone,target:p.target})
    return
  }
  if(spellActions.includes(action)||['attack','roll','block','heavy','bomb'].includes(action))buffered.delete(p)
  if(action==='block'){
    if(!p.stamina)return 'Recover stamina to guard.'
    if(!p.block&&!p.parryCD){p.parry=rules.parry;p.parryCD=.67}
    p.block=true
    p.attack=0
    return
  }
  if(action==='roll'){
    if(p.stamina<rules.dodge)return 'Dodge needs '+rules.dodge+' stamina.'
    spend(p,rules.dodge)
    dodges.delete(p)
    p.rollYaw=hypot(p.dx||0,p.dz||0)>.05?atan2(p.dx||0,p.dz||0):p.yaw
    p.yaw=p.rollYaw
    p.block=false
    p.attack=0
    p.roll=.4
    p.invuln=rules.iframes
    p.cd.roll=1.12
    emit(ctx,p,'roll',{who:p.id,yaw:p.rollYaw})
    return
  }
  if(p.block)return
  if(action==='heavy')return breaker(w,p,ctx)
  if(action==='attack')return basic(w,p,ctx)
  if(action==='bomb'){
    if(!(p.inv.bomb>0))return 'Craft fire flasks at the workshop.'
    if(w.hazards.length>=96)return 'Wait for the volley to clear.'
    const q=select(w,p,9,true)
    if(p.target&&!q)return 'Locked target is out of range.'
    if(q)p.yaw=angle(p,q)
    const x=q?.x??p.x+sin(p.yaw)*5,z=q?.z??p.z+cos(p.yaw)*5
    if(!clear(p,{zone:p.zone,x,z,depth:p.depth}))return 'A wall blocks your throw.'
    p.inv.bomb--
    p.cd.bomb=2.2
    p.attack=.35
    p.cd.attack=max(.2,p.cd.attack)
    warn(w,p,'bomb',x,z,elements.bomb.radius,.67,boosted(p,elements.bomb.power*2),2.2)
    return
  }
  if(spellActions.includes(action))return cast(w,p,action,ctx)
}

function plan(w,m,target,ctx){
  const def=types[m.kind], p=m.phase
  const t=max(.62,def.windup*(p===3?.79:1)*(m.affixes.includes('swift')?.88:1)*(m.status.chill?1.18:1))
  const n=round((frontier[m.kind]??templates[m.kind]).damage*(1+.13*(p-1))*(m.elite?1.35:1)*(1+.09*(m.tier-1)))
  const k=m.sequence++
  m.yaw=angle(m,target)
  m.state='windup'
  m.timer=t
  m.windup=t
  m.tell=m.elite?'Warden’s seal · interrupt or dodge':''
  const ring=(kind,q,r,arc=0,delay=t,power=n)=>warn(w,m,kind,q.x,q.z,r,delay,power,arc)
  const lane=(kind,halfWidth,halfLength,delay=t)=>warn(w,m,kind,target.x,target.z,halfLength,delay,n,0,
    {shape:'lane',yaw:m.yaw,halfWidth,halfLength})
  const fan=(kind,q,count,spread,r,arc)=>{
    for(let i=0;i<count;i++){
      const offset=(i-(count-1)/2)*spread
      ring(kind,{x:q.x+cos(m.yaw)*offset,z:q.z-sin(m.yaw)*offset},r,arc,t+.08*i,n)
    }
  }
  if(m.elite&&bellStrike(m,target,k,{ring,lane,fan,t})){
    emit(ctx,m,'danger',{kind:m.kind,r:def.range})
    return
  }
  if(Object.hasOwn(guardians,m.kind))guardianCast(w,m,target,k,t,n,warn)
  else switch(m.kind){
    case 'brawler': ring('slam',target,1.52); break
    case 'archer': ring('arrow',target,1.25,1.6); break
    case 'sapper': ring('powder',target,2.28,2.6); break
    case 'wolf': ring('dive',target,1.52); break
    case 'wisp': ring('frost',target,1.92,1.5); break
    case 'ray':
      if(k%2)ring('dive',target,1.75)
      else ring('tide',target,1.82,1.5)
      break
    case 'briar':
      if(k%2===0){
        // The first bower teaches one narrow shot. Later volleys fan out
        // across the entire path, leaving a clear retreat toward the pier.
        m.tell='Petal fan · step back'
        fan('petal',target,2*p-1,2.6,1.52,2.45)
      }else{
        m.tell='Bloom · move out'
        ring('bloom',m,3.42)
        if(p>1)for(let i=0;i<p+1;i++){
          const a=m.yaw+Math.PI*(2*i+1)/(p+1)
          ring('petal',{x:m.x+sin(a)*4.8,z:m.z+cos(a)*4.8},1.32,1.45,t+.48)
        }
      }
      break
    case 'admiral':
      if(k%3===0){
        m.tell='Broadside · leave the line'
        fan('cannon',target,p===1?3:5,2.6,1.74,10.4)
      }else if(k%3===1){
        m.tell='Iron bell · back away'
        ring('slam',m,3.72)
        if(p===3)ring('cannon',target,2,9.6,t+.55)
      }else{
        m.tell='Raking fire · sidestep'
        for(let i=0;i<=p;i++){
          const d=2.45*i
          ring('cannon',{x:target.x+sin(m.yaw)*d,z:target.z+cos(m.yaw)*d},1.81,9.8,t+i*.27)
        }
      }
      break
    case 'oracle':
      if(k%2===0){
        // Spread marks onto different adventurers. Each mark stays where
        // that player stood at cast time, including if they disconnect.
        m.tell='Vortex · spread out'
        const peers=w.players.filter(q=>q!==target&&vulnerable(q)&&nearby(m,q,10))
          .sort((a,b)=>dist(target,b)-dist(target,a))
        for(const q of [target,...peers.slice(0,p-1)])ring('vortex',q,2.48,2.2)
        if(p===3)ring('tide',m,3.34,0,t+.59)
      }else{
        // A central splash, then a broken outer ring. Melee can roll back
        // in after the first wave, or use the gaps between the outer marks.
        m.tell='Tidal pulse · out then in'
        ring('tide',m,3.94)
        const count=2+p*2
        for(let i=0;i<count;i++){
          const a=m.yaw+Math.PI*(2*i+1)/count
          ring('tide',{x:m.x+sin(a)*5.2,z:m.z+cos(a)*5.2},1.64,0,t+.68)
        }
      }
      break
    case 'colossus':
      m.tell=k%2===0?'Vault slam · flank the marshal':'Barrage · leave the line'
      if(k%2===0)warn(w,m,'slam',m.x,m.z,5.4,t,n,0,{shape:'cone',yaw:m.yaw,halfAngle:1+p*.12})
      else fan('artillery',target,2*p-1,2.7,1.9,12)
      break
    case 'wyvern':
      m.tell=k%2===0?'Dive · sidestep':'Volley · step back'
      if(k%2===0){
        ring('dive',target,2+p*.28)
        if(p>=2)lane('volley',1.4,5,t+.47)
      }
      else fan('volley',target,p===1?1:3,2.45,1.64,1.65)
      break
    case 'breaker':
      m.tell=p>1?'Rupture · find a gap':'Quake · move out'
      ring('quake',m,4.8)
      if(p>1){
        for(let i=0;i<p*2;i++){
          const a=m.yaw+i*Math.PI/p
          ring('fissure',{x:m.x+sin(a)*5.25,z:m.z+cos(a)*5.25},1.78,0,t+.42)
        }
      }
      break
    case 'yule':
      m.tell=k%2===0?'Rime · sidestep':'Hail · leave the line'
      if(k%2===0)lane('frost',1.64,5.5)
      else fan('hail',target,3,2.2,1.48,9.8)
      if(p===3)ring('frost',m,3.25,0,t+.66,n+elements.frost.power)
      break
  }
  if(m.affixes.includes('volatile'))ring('volatile',target,2.2,0,t+.76,round(n*.8))
  if(m.elite)ring('fissure',m,2.9,0,t+.32)
  if(m.boss||m.elite)emit(ctx,m,'danger',{kind:m.kind,r:def.range})
}
function seek(w,m,to,speed,dt){
  const d=dist(m,to)
  if(d<.1||!speed)return
  const s=min(speed*dt,d)
  m.yaw=angle(m,to)
  const x=m.x+sin(m.yaw)*s,z=m.z+cos(m.yaw)*s
  if(!blockedByProp(w,m.zone,x,z))moveMob(w,m,x,z)
  else {
    const side=m.x>0?1:-1
    moveMob(w,m,m.x+side*cos(m.yaw)*s,m.z-side*sin(m.yaw)*s)
  }
}
const mend=new WeakMap()
// A patrol pinned at its leash used to walk home even while taking arrows.
// A recent attacker outside ordinary reach can draw a return shot. The
// mark is fixed, interruptible and never follows a dodge.
// This does not advance a guardian's scripted sequence or extend its leash.
const pursuit=new WeakMap()
function answerFire(w,m,target,dt,ctx){
  if(m.villager||!target||!(ctx.time-m.hits[target.id]<4)){
    pursuit.delete(m)
    return false
  }
  let state=pursuit.get(m)
  if(state?.id!==target.id){
    state={id:target.id,wait:1.45}
    pursuit.set(m,state)
  }
  state.wait-=dt
  if(state.wait>0||m.rest>0||w.hazards.length>=96)return false
  const delay=m.status.chill?1.45:1.15
  const power=round((frontier[m.kind]??templates[m.kind]).damage*.75)
  const r=m.boss||m.elite?1.95:1.45
  warn(w,m,'arrow',target.x,target.z,r,delay,power,2)
  m.state='windup'
  m.windup=m.timer=delay
  m.tell='Return fire · sidestep'
  state.wait=5
  emit(ctx,m,'danger',{kind:m.kind,r})
  return true
}
function resetMob(m){
  pursuit.delete(m)
  resonance.delete(m)
  m.poise=0
  encountersInFlight.delete(m)
  burns.delete(m)
  mend.delete(m)
  Object.assign(m,{party:0,status:{},hp:baseHP(m),maxHp:baseHP(m),x:m.homeX,z:m.homeZ,yaw:0,phase:1,state:'idle',timer:.5,death:0,
    hit:0,target:null,taunt:0,rest:.5,stagger:0,sequence:0,hits:{},vx:0,vz:0})
}
function actor(w,m,dt,ctx){
  countdown(m,'timer',dt)
  if(m.hp>0)tickStatus(w,m,dt,ctx)
  if(m.structure){countdown(m,'hit',dt);return}
  if(m.hp<=0){
    m.death+=dt
    if(!m.villager&&!m.timer&&!isDepth(m.zone)&&!w.players.some(p=>p.zone===m.zone&&hypot(m.homeX-p.x,m.homeZ-p.z)<4))resetMob(m)
    return
  }
  if(m.hp<m.maxHp&&m.affixes.includes('regenerating')&&!m.status.burn&&!m.status.bleed&&
    ctx.time-max(...Object.values(m.hits))>=4){
    const credit=(mend.get(m)||0)+dt*m.maxHp*.013
    m.hp=min(m.maxHp,m.hp+Math.floor(credit))
    mend.set(m,credit%1)
  }
  countdown(m,'taunt',dt)
  countdown(m,'rest',dt)
  countdown(m,'hit',dt)
  countdown(m,'poise',dt)
  if(hypot(m.vx,m.vz)>.04){
    moveMob(w,m,m.x+m.vx*dt,m.z+m.vz*dt)
    m.vx*=Math.exp(-10*dt);m.vz*=Math.exp(-10*dt)
  }
  const def=types[m.kind]
  if(m.state==='windup'){
    if(m.timer)return
    m.state='strike'
    m.timer=.28
    m.rest=def.rest*(m.phase===3?.64:1)
    return
  }
  if(m.timer&&['strike','stagger','transition','enrage'].includes(m.state))return
  let target,best=Infinity
  for(const p of w.players){
    if(p.zone!==m.zone||!vulnerable(p))continue
    const d=dist(m,p)
    if(d>def.aggro+(m.hits[p.id]!=null?4:0)||!clear(m,p))continue
    if(hypot(p.x-m.homeX,p.z-m.homeZ)>14&&(m.villager||!(ctx.time-m.hits[p.id]<4)))continue
    if(m.taunt>0&&p.id===m.target){target=p; break}
    if(d<best){target=p;best=d}
  }
  if(!target){
    pursuit.delete(m)
    if(m.hp===m.maxHp&&m.party){m.party=0;m.hp=m.maxHp=baseHP(m);encountersInFlight.delete(m)}
    m.target=null
    if(!m.villager&&m.hp<m.maxHp&&ctx.time-max(-Infinity,...Object.values(m.hits))>30)resetMob(m)
    const a=ctx.time*.54+m.seed
    const dest={x:m.homeX+sin(a)*1.6,z:m.homeZ+cos(a)*.93}
    const still=m.boss||!def.speed||sin(a*.61)>.81
    if(still){dest.x=m.homeX;dest.z=m.homeZ}
    m.state=still&&dist(m,dest)<.25?'idle':'patrol'
    if(m.state==='patrol')seek(w,m,dest,1.15,dt)
    return
  }
  engage(w,m)
  m.target=target.id
  m.yaw=angle(m,target)
  const d=dist(m,target)
  if(answerFire(w,m,d>def.range?target:null,dt,ctx))return
  if(d<=def.range&&!m.rest){plan(w,m,target,ctx);return}
  const speed=def.speed*(m.phase===3?1.44:1)*(m.affixes.includes('swift')?1.22:1)*(m.status.chill?.64:1)
  if(hypot(target.x-m.homeX,target.z-m.homeZ)>14&&hypot(m.x-m.homeX,m.z-m.homeZ)>=13.8){
    m.state='idle'
    return
  }
  if(d>def.range*.76&&speed){
    m.state='chase'
    seek(w,m,target,speed,dt)
  }else{
    m.state=m.rest?'recovery':'idle'
    // Later phases sidestep between casts instead of locking in place.
    if(m.boss&&m.phase>1&&m.rest){
      const step=(m.sequence%2?-1:1)*speed*dt*(m.phase===3?.84:.53)
      moveMob(w,m,m.x+cos(m.yaw)*step,m.z-sin(m.yaw)*step)
    }
  }
}
function weather(w,dt,ctx){
  for(const zone of Object.keys(w.storms)){
    const group=w.players.filter(p=>p.zone===zone&&vulnerable(p))
    if(!group.length)continue
    countdown(w.storms,zone,dt)
    if(w.storms[zone])continue
    const target=group[Math.floor(ctx.time/5)%group.length]
    const kind=zone==='ember'?'artillery':zone==='caldera'?'fissure':'hail'
    const r=kind==='fissure'?2.65:2.2
    const sky={zone,x:target.x-3,z:target.z-5}
    warn(w,sky,kind,target.x,target.z,r,1.54,elements.wave.power*2,kind==='fissure'?0:14)
    emit(ctx,target,'danger',{kind,r})
    w.storms[zone]=kind==='fissure'?5.8:7.45
  }
}
export function tickCombat(w,dt,ctx){
  if(!Number.isFinite(dt)||dt<=0)return
  dt=min(dt,.05)
  for(const p of w.players){
    if(p.hp<=0||p.zone==='arena'||p.duel){engagements.delete(p);continue}
    if(!p.cd)initFighter(p)
    for(const k of timers)countdown(p,k,dt)
    for(const k in p.cd)countdown(p.cd,k,dt)
    if(!p.staminaDelay&&!p.block)p.stamina=min(rules.cap,p.stamina+dt*rules.regen*(p.museumRank>=1?1.05:1))
    if(!p.comboWindow)p.combo=0
    if(!battle(p)||p.mode!=='fight'){
      p.block=false
      p.target=null
      p.roll=p.attack=p.parry=0
    }
    // A hunt selected at a safe landing starts when the traveler crosses
    // into danger. It never moves the traveler or enables auto-strike.
    // Releasing a lock manually pauses tracking until Tab or a new hunt.
    if(p.activity!=='hunt'||p.mode!=='fight')huntPaused.delete(p)
    else if(!p.target&&!p.roll&&!huntPaused.has(p)&&p.zone!=='harbor'&&battle(p))cycle(w,p,1,12)
    trackLock(w,p)
    if(p.roll>0)ctx.move(p,sin(p.rollYaw)*dt*10.5,cos(p.rollYaw)*dt*10.5)
    if(hypot(p.vx,p.vz)>.04){
      ctx.move(p,p.vx*dt,p.vz*dt)
      p.vx*=Math.exp(-9*dt);p.vz*=Math.exp(-9*dt)
    }
    const queued=buffered.get(p)
    if(queued&&(w.time>queued.until||p.zone!==queued.zone||p.target!==queued.target||
        p.mode!=='fight'||!battle(p)||p.block||p.roll))buffered.delete(p)
    if(!p.block&&!p.roll&&!p.cd.attack&&p.mode==='fight'&&battle(p)){
      if(buffered.delete(p))basic(w,p,ctx)
      else if(p.auto)basic(w,p,ctx,true)
    }
    assist(w,p,ctx)
  }
  // Pristine patrols on empty outer islands remain asleep. Damaged
  // enemies and ongoing strikes still expire even when everyone leaves.
  const occupied=new Set(w.players.map(p=>p.zone))
  for(const m of w.enemies){
    if(!occupied.has(m.zone)&&m.state==='idle'&&m.hp===m.maxHp&&!m.party&&(Object.hasOwn(islandPatrols,m.zone)||Object.hasOwn(bellPatrols,m.zone)))continue
    actor(w,m,dt,ctx)
  }
  weather(w,dt,ctx)
  hazardsTick(w,dt,ctx)
  propsTick(w,dt,ctx)
}
