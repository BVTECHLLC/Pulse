import {beginTalk,checkTalk,inEarshot} from './earshot.js'
import {stationPoints,witness} from './glass-lane.js'
import {bellRooms,bellPoints,bellAct} from './bellspire.js'
import {ionaAct} from './iona.js'
import {collectDrift} from './drift.js'
import {addDistrictPoints,districtAct,capital} from './districts.js'
import {atelier,atelierAct,indoorPoints,districtsByPort} from './frontier-houses.js'
import {sameEstate} from './estate.js'
import {initFrontier,frontierPoints,frontierAct} from './frontier.js'
import {outports,unlockedTier} from './outer-isles.js'
import {tuning} from './voyage.js'
import {merchandiseAct,fitAttire,shopSerial} from './merchandise.js'
import {initFleet,fleetAct,fleetView} from './fleet.js'
import {initDuels,duelPersist,duelView,duelLeave,duelAct,tickDuels} from './duels.js'
import {publicLook} from './appearance.js'
import {raiding,enterHarborBattle,advanceHarbor,harborView} from './harbor-battle.js'
import {spawnDepth} from './combat.js'
import {migrateSave} from './save.js'
import {seaLimit} from './sea.js'
import {homesteadAct,collidesDecor,catchUpGarden,museum} from './homestead.js'
import {depthFree,isDepth,depthAct,depthRespawn,depthPoints,tickDepths} from './depths.js'
import {victory,rewardPoints,rewardAct,tickRewards,recoverChests} from './rewards.js'
import {initRide,rideAct,rideStep,seaPoints} from './riding.js'
import {initSettlement,tickSettlement,settlementPoints,settlementAct,settlementView} from './settlement.js'
import {arenaAct,tickArena,arenaLeave,arenaPeer,arenaSafe,arenaPersist} from './arena.js'
import {zones, houses, plots, sites, dock, wharves, entrance, exit} from './map.js'
import {valid,solids,path} from './navigation.js'
import {crewAct,crewView,disband} from './crew.js'
import {initSiege,siegeView,siegePoints,siegeAct,tickSiege} from './siege.js'
import {surveyPoints,surveyAct} from './surveys.js'
import {bountyXP,patrolXP} from './guardian-book.js'
import {spellActions,bossKinds,siegeBlast,initFighter, initCombat, combatAct, tickCombat, blockedByProp} from './combat.js'
import {npcList, initTown, tickTown, townAct, progress} from './town.js'

export const jobs=['Knight','Mage','Ranger','Barbarian','Rogue','Rogue_Hooded']
export const labels=['Bastion','Arcanist','Lifebinder','Firebrand','Nightblade','Shade']
export const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
export const indoors=id=>!!atelier(id)||houses.some(h=>h.id===id)
export const isSafe=p=>raiding(p)?false:p.zone==='arena'?arenaSafe(p):['sea','harbor','settlement'].includes(p.zone)||indoors(p.zone)||p.z>15
// Only the floor already reached by this character is a checkpoint. Its
// south landing is inside the sanctuary stripe, next to the return stairs.
const castleLanding=zone=>(zone==='bellspire'||Object.hasOwn(bellRooms,zone))&&valid(zone,0,18)
export const xpGoal=p=>60+40*p.level
export const voyage=3.6
export {valid}
export function createWorld(){
 const w={players:[],time:0,events:[]}
 initCombat(w);initSiege(w)
 return w
}
const walks=new WeakMap()
const weather=['Clear','Snow','Clear','Mist','Rain','Clear']
export function clock(w){
 return {time:w.time,weather:weather[Math.floor(w.time/85)%weather.length],hour:(9+w.time/40)%24}
}
function emit(w,p,type,extra={}){
 w.events.push({type,x:p.x,z:p.z,zone:p.zone,who:p.id,...extra})
}
function notice(w,p,msg){if(msg)w.events.push({type:'notice',to:p.id,msg})}
function context(w){
 return {...clock(w),boss:(p,m,stats)=>victory(w,p,m,stats),move:(p,dx,dz)=>move(w,p,dx,dz),emit:e=>w.events.push(e),
  progress(p,type,item,n=1,tier=1,elite=false) {
   const message=progress(p,type,item,n)
   if(type==='kill') p.xp+=(bossKinds.includes(item)?bountyXP(item,tier):patrolXP(item,tier,elite))+(p.inv.deepEye?5:0)
   return message
  }}
}
export function join(w,id,saved,opts={}){
 const p={name:opts.name,job:opts.job,zone:'harbor',x:0,z:5,mode:'farm',level:1,xp:0,inv:{crystal:20,potion:3,bomb:2},
    gear:0,bosses:{},auto:true,companion:'Fox',...migrateSave(saved??{}),id,yaw:Math.PI,dx:0,dz:0,moving:false,sprint:false,travel:null,input:0,actionAt:0,fishing:null,dead:0}
 p.name=String(p.name||'Wayfarer').normalize('NFKC').replace(/[^\p{L}\p{N} _'’-]/gu,'').trim().slice(0,18)||'Wayfarer'
 if(!jobs.includes(p.job))p.job='Knight'
 delete p.harborFight
 if(p.zone==='harbor')p.mode='farm'
 // An older save can stand where the new lodge shelves are now.
 if(p.zone==='settlement'&&Math.abs(p.x)<=5.85&&p.z>=-22&&p.z< -15&&!valid(p.zone,p.x,p.z))Object.assign(p,{x:0,z:-16})
 if(p.zone==='arena'||!Object.hasOwn(solids,p.zone)||!valid(p.zone,p.x,p.z)||!isSafe(p)){
  if(castleLanding(p.zone))Object.assign(p,{x:0,z:18,mode:'fight'})
  else Object.assign(p,{zone:'harbor',x:0,z:5,mode:'farm'})
 }
 p.maxHp=(p.job==='Knight'?140:100)+(p.level-1)*6
 p.hp=Math.min(p.maxHp,p.hp>0?p.hp:p.maxHp)
 initDuels(w,p)
 initFighter(p);initTown(p);initRide(p);initSettlement(p)
 if(collidesDecor(p,p.x,p.z))Object.assign(p,{x:0,z:5})
 initFrontier(p)
 p.caveTiers=Object.fromEntries(tuning.depth.ports.map(port=>[port,unlockedTier(p,port)]))
 fitAttire(p)
 initFleet(p)
 recoverChests(p)
 notice(w,p,catchUpGarden(p,p.savedAt))
 if(p.reward)notice(w,p,'Unopened treasure · Collect at the harbor steps.')
 w.players.push(p)
 return p
}
export function leave(w,id){const p=w.players.find(a=>a.id===id);duelLeave(w,p);disband(w,p);arenaLeave(w,p);w.players=w.players.filter(p=>p.id!==id)}
export function persist(p){
 const saved={...p,savedAt:Date.now()}
 duelPersist(p,saved)
 delete saved.harborFight;delete saved.activity
 if(saved.zone==='harbor')saved.mode='farm'
 for(const key of ['id','depth','reward','confirm','stamina','staminaDelay','boost','boosting','surge','startled','spinGrace','walkDistance','travel','fishing','input','target','cd','order','dx','dz','vx','vz','block','attack','roll','moving','ward','actionAt','dead','hit','sprint','doorAt','shield','invuln','parry','parryCD','combo','charge','buffUntil','action','lastEmote','gesture','gestureUntil','lastChat','pathAt'])delete saved[key]
 return structuredClone(arenaPersist(p,saved))
}
export function drain(w){return w.events.splice(0)}
export function snapshot(w,id){
 const p=w.players.find(a=>a.id===id)
 if(!p)return null
 const here=a=>a.zone===p.zone
 const encounter=a=>here(a)&&(p.zone!=='harbor'||raiding(p))
 const players=p.zone==='arena'?arenaPeer(w,p):w.players.filter(q=>q!==p&&here(q)&&(sameEstate(w,p,q)||p.duel?.rival===q.id)).map(({id,look,hit,x,z,yaw,name,job,hp,maxHp,mode,moving,attack,roll,block,level,shield,gesture,gestureUntil,attire,outfit,gear,travel,mount,zone,museumTitle})=>({museumTitle,id,look:publicLook(look),hit,x,z,yaw,name,job,hp,maxHp,mode,moving,attack,roll,block,level,shield,gesture,gestureUntil,attire,outfit,gear,travel,mount,zone}))
 if(p.zone==='sea')for(const remote of players){
  const source=w.players.find(r=>r.id===remote.id)
  if(source)remote.fleet=fleetView(source)
 }
 return {...clock(w),...duelView(w,p,players),...settlementView(w,p),...siegeView(w,p),...harborView(w,p),...crewView(w,p),self:p,players,online:w.players.length,
   enemies:w.enemies.filter(encounter).map(({hits,sequence,taunt,stagger,seed,rest,...e})=>e),
   props:w.props.filter(here),hazards:w.hazards.filter(encounter),shots:w.shots.filter(encounter)}
}
export function points(s){
 const p=s.self
 if(p.zone==='sea')return seaPoints(p)
 if(p.zone==='arena')return []
 if(atelier(p.zone))return indoorPoints(atelier(p.zone))
 if(indoors(p.zone)){
  const [action,name]={home:['decorate','Decorate'],chalet:['rest','Warm by the fire'],manor:['rest','Rest'],library:['lore','Read the Accord'],inn:['rest','Have supper'],market:['market','Browse goods'],forge:['craft','Use forge']}[p.zone]
  return [{...exit,action:'exit',name:'Leave house',range:1.95,id:'out'},{x:0,z:-.8,action,name,id:'inside',range:3}]
 }
 const extras=[...rewardPoints(p),...depthPoints(s)]
 if(bellRooms[p.zone])return [...extras,...bellPoints(p)]
 if(isDepth(p.zone))return extras
 const list=[...extras,{...dock,action:'ferry',name:'Board ferry',range:3.3,id:'dock'}]
 list.push(...bellPoints(p),...stationPoints(p))
 if(p.zone==='gale')list.push(...siegePoints(s))
 list.push(...surveyPoints(s))
 if(outports[p.zone])list.push(...frontierPoints(s),...districtsByPort[p.zone].map(h=>h.door))
 if(p.zone==='settlement')list.push(...settlementPoints(s))
 if(p.zone==='harbor'&&!raiding(p))addDistrictPoints(list,p)
 if(p.zone==='harbor'&&!raiding(p))list.push(museum,...wharves,...houses.map(h=>({...entrance(h),name:h.name,action:'enter',range:2.25,id:h.id})),
   ...sites.map(q=>({...q,range:2.4,action:q.id==='pond'?'fish':'gather'})),
   ...plots.map(q=>({...q,range:1.62,action:'plot',name:p.plots[q.id].ready?'Harvest':p.plots[q.id].crop?(p.plots[q.id].water?'Check crop':'Water'):'Plant seed'})),
   ...npcList(s).map(n=>({...n,action:'talk',range:2.9})))
 return list
}
export function closest(s){
 return points(s).filter(q=>dist(q,s.self)<=q.range).sort((a,b)=>dist(a,s.self)-dist(b,s.self))[0]
}
function stop(p){walks.delete(p);Object.assign(p,{dx:0,dz:0,vx:0,vz:0,moving:false,block:false,target:null,roll:0,attack:0,combo:0,fishing:null})}
function relocate(w,p,zone,x,z){
 if(zone!==p.zone){delete p.activity;delete p.depth;p.reward=null;p.confirm=null}
 stop(p);Object.assign(p,{mount:'',x,z,zone,travel:null,yaw:Math.PI,doorAt:w.time+.28})
}
function move(w,p,dx,dz){
 if(!Number.isFinite(dx+dz)||Math.abs(dx)+Math.abs(dz)>100)return
 const can=(x,z)=>valid(p.zone,x,z)&&depthFree(p,x,z)&&!collidesDecor(p,x,z)&&!blockedByProp(w,p.zone,x,z)
 const n=Math.ceil(Math.hypot(dx,dz)/.25)
 for(let i=0;i<n;i++){
  if(can(p.x+dx/n,p.z))p.x+=dx/n
  if(can(p.x,p.z+dz/n))p.z+=dz/n
 }
}
export function command(w,id,msg){
 const p=w.players.find(a=>a.id===id)
 if(!p||!msg||p.travel||p.hp<=0)return
 if(p.duel&&p.duel.state!=='fight'&&msg.type!=='act')return
 if(p.zone==='arena'&&msg.type!=='act'&&(p.arena?.state!=='fight'||p.stun>0))return
 if(msg.type==='walk'){
  const limit=p.zone==='sea'?seaLimit:p.zone==='harbor'?capital.east:40
  if(!Number.isFinite(msg.x)||!Number.isFinite(msg.z)||Math.abs(msg.x)>limit||Math.abs(msg.z)>limit||w.time<(p.pathAt||0))return
  p.pathAt=w.time+.15
  const steps=path(p,{x:msg.x,z:msg.z,range:Math.min(2,Math.max(.3,Number(msg.range)||.3))},w.props.filter(q=>q.zone===p.zone))
  if(steps.length)walks.set(p,{steps,until:w.time+(p.zone==='sea'?75:p.zone==='harbor'?76:isDepth(p.zone)?38:26)})
  return
 }
 if(msg.type==='move'){
  walks.delete(p)
  if(!Number.isFinite(msg.dx)||!Number.isFinite(msg.dz))return
  const n=Math.max(1,Math.hypot(msg.dx,msg.dz))
  p.dx=msg.dx/n;p.dz=msg.dz/n;p.input=w.time;p.sprint=!!msg.sprint
  if(p.zone!=='sea'&&Number.isFinite(msg.yaw)&&!p.target&&!p.roll&&!p.attack)p.yaw=msg.yaw%(2*Math.PI)
  return
 }
 if(msg.type!=='act'||typeof msg.action!=='string')return
 const {action:a,id:key,item}=msg
 if(a==='listen'){
  const q=key&&!p.duel&&points({self:p,...clock(w)}).find(v=>v.id===key&&v.action===item)
  beginTalk(p,q)
  return
 }
 if(p.duel||a==='duel')return notice(w,p,duelAct(w,p,msg,stop))
 if(p.zone==='arena'||a==='arena'){
  if(a==='arena')walks.delete(p)
  return notice(w,p,arenaAct(w,p,msg,context(w)))
 }
 if(a==='unblock'){p.block=false;return}
 if(a==='block'){combatAct(w,p,a,context(w));return}
 // Explicit mode requests are idempotent, including on a delayed socket.
 // Keep the old toggle for 8.x clients. Do not cancel attack recovery.
 if(a==='mode'&&key!=null){
  if(!['explore','gather','fight','hunt'].includes(key)||p.zone==='sea')return
  const next=key==='fight'||key==='hunt'?'fight':'farm'
  if(next==='fight'&&(indoors(p.zone)||p.zone==='settlement'||key==='hunt'&&p.zone==='harbor'))return
  if(p.mode===next){
   p.activity=key
   if(key==='hunt'&&!p.target)notice(w,p,combatAct(w,p,'cycle',context(w)))
   return
  }
  // Switching mid-swing must still allow a retreat. Cooldowns carry over.
 }
 if(w.time<p.actionAt&&(a!=='mode'||key==null))return
 if(a!=='mode'||key==null)p.actionAt=w.time+.065
 const toast=msg=>notice(w,p,msg)
 const ctx=context(w)
 const go=(zone,x,z)=>relocate(w,p,zone,x,z)
 if(a==='iona')return toast(ionaAct(w,p,key))
 if(a==='frontier')return toast((atelier(p.zone)?atelierAct:frontierAct)(w,p,msg,ctx))
 if(a==='merch'){
  const before=shopSerial(p),result=merchandiseAct(p,msg,ctx)
  if(shopSerial(p)!==before)w.rewardCheckpoint=true
  return toast(result)
 }
 if(a==='district')return toast(districtAct(p,msg,go))
 if(a==='fleet')return toast(fleetAct(p,msg))
 if(a==='homestead')return toast(homesteadAct(p,msg,ctx))
 if(a==='depth'||a==='reward'){
  if(w.time<(p.doorAt||0))return
  return toast((a==='depth'?depthAct:rewardAct)(w,p,msg,ctx,go))
 }
 if(a==='crew')return toast(crewAct(w,p,msg))
 if(a==='siege')return toast(siegeAct(w,p,msg))
 if(rideAct(p,msg,ctx,{stop,go,toast}))return
 if(a==='settle')return toast(settlementAct(w,p,msg))
 if(a==='mode'){
  const {roll,attack}=p
  stop(p);p.mode=p.mode==='fight'?'farm':'fight'
  if(key){p.roll=roll;p.attack=attack}
  p.activity=key||(p.mode==='fight'?'fight':'explore')
  if(key==='hunt')toast(combatAct(w,p,'cycle',ctx))
  emit(w,p,p.mode==='fight'?'draw':'sheathe')
  if(p.zone==='harbor')return enterHarborBattle(w,p,ctx,spawnDepth)
  if(isSafe(p)&&p.mode==='fight')toast('Sanctuary · Weapons are peacebound here.')
  else if(!isSafe(p)&&p.mode==='farm')toast('Keep moving. Enemies can still strike.')
  return
 }
 if(a==='auto'){p.auto=!p.auto;toast('Auto-strike '+(p.auto?'on':'off'));return}
 if(a==='pet'&&['Fox','Husky','Deer',''].includes(item)){p.companion=item;return}
 if(raiding(p)&&['job','talk','enter','market','fish'].includes(a))return toast('Return to Explore to visit the village.')
 if(a==='job'&&jobs.includes(item)&&p.zone==='harbor'){
  if(p.job!==item){
   if(p.look)p.look.job=({Knight:1,Mage:0,Rogue:2,Barbarian:1,Ranger:3,Rogue_Hooded:2})[item]
   p.job=item;p.maxHp=(item==='Knight'?140:100)+6*(p.level-1);p.hp=p.maxHp
   stop(p);initFighter(p);emit(w,p,'quest');toast(labels[jobs.indexOf(item)]+' equipped.')
  }
  return
 }
 if(a==='emote'&&['Wave','Cheer','Hello!','Follow me','Thank you!','To the ferry!','Help!'].includes(item)){
  if(w.time<(p.gestureUntil||0)-1.2)return
  p.gesture=item;p.gestureUntil=w.time+2.6;emit(w,p,'ui');return
 }
 if(['lock','attack','heavy','roll','cycle','reverse',...spellActions,'bomb','potion'].includes(a)){
  toast(combatAct(w,p,a,ctx,msg.id));return
 }
 if(w.time<(p.doorAt||0))return
 if(['craft','market','seed'].includes(a)){
  if(a==='market'&&p.zone!=='market'&&p.zone!=='harbor')return toast('Trade at Lumina Harbor.')
  toast(townAct(p,msg,ctx));emit(w,p,a==='craft'?'craft':'ui');return
 }
 const q=points({self:p,...ctx}).find(v=>v.action===a&&(v.id===key||v.id==='inside'||a==='exit'||a==='ferry'))
 if(!q||(dist(p,q)>q.range+.2&&!(a==='talk'&&inEarshot(p,q))))return toast('Move closer to interact.')
 if(a==='witness')return toast(witness(w,p,q,ctx))
 if(a==='bell')return toast(bellAct(w,p,q,ctx,go))
 if(a==='survey')return toast(surveyAct(w,p,msg,ctx))
 if(a==='enter'){
  relocate(w,p,key,0,atelier(key)?1.9:2.6);progress(p,'enter',key);emit(w,p,'door');return
 }
 if(a==='exit'){
  const room=atelier(p.zone)
  if(room){
   relocate(w,p,room.port,room.door.x,room.door.z)
   p.yaw=0
   if(room.index>=4)p.invuln=Math.max(p.invuln||0,1.5)
   emit(w,p,'door')
   return
  }
  const door=entrance(houses.find(h=>h.id===p.zone))
  relocate(w,p,'harbor',door.x,door.z+.7);p.yaw=0;emit(w,p,'door');return
 }
 if(a==='rest'){p.hp=p.maxHp;emit(w,p,'heal',{amount:0});return toast('You rest by the hearth. Health restored.')}
 if(a==='ferry'){
  if(zones[item]?.sailOnly)return toast('Use Free Sail to reach the northern ports.')
  if(!Object.hasOwn(zones,item)||item===p.zone||item==='arena'||item==='sea')return
  stop(p);p.travel={to:item,t:0};p.x=0;p.z=22;emit(w,p,'horn');return
 }
 if(!['talk','plot','gather','fish','decorate'].includes(a))return
 const response=townAct(p,msg,ctx)
 if(a==='talk'&&item==='glass')w.rewardCheckpoint=true
 toast(response)
 emit(w,p,a==='plot'?(item==='water'||item==='harvest'?item:'plant'):a==='gather'?'harvest':a==='talk'?'talk':a==='fish'?'fish':'craft')
}
// The live hosts use fixed 30 Hz steps. Split larger synthetic test and
// replay intervals too, with a bounded catch-up budget after suspension.
export function tick(w,rawDt){
 if(!Number.isFinite(rawDt)||rawDt<=0)return
 let remaining=Math.min(.1,rawDt)
 while(remaining>1e-9){
  const dt=Math.min(remaining,.05)
  advance(w,dt)
  remaining-=dt
 }
}
function advance(w,dt){
 w.time+=dt
 advanceHarbor(w,dt)
 const ctx=context(w)
 for(const p of w.players){
  checkTalk(p,s=>points({self:p,...ctx}).find(a=>a.action===s.action&&a.id===s.id))
  tickTown(p,dt,ctx);tickSettlement(p,dt);tickRewards(w,p)
  if(p.zone==='arena'&&(p.arena?.state!=='fight'||p.stun>0)){walks.delete(p);p.dx=p.dz=0;p.moving=false;continue}
  if(p.hp<=0){
   if((p.dead+=dt)>2.3){
    const shrine=depthRespawn(p)
    if(shrine||castleLanding(p.zone)){
     relocate(w,p,p.zone,shrine?.x??0,shrine?.z??18);p.mode='fight';p.dead=0;p.hp=p.maxHp;initFighter(p);p.invuln=2
     notice(w,p,!shrine?'Back at the south landing. Your castle progress is safe.':
       p.depth.lit?'The wayshrine rekindled your flame.':'Back at the expedition entrance.')
     continue
    }
    relocate(w,p,'harbor',0,5);p.mode='farm';p.dead=0;p.hp=p.maxHp;initFighter(p)
    notice(w,p,'The ferry brought you home with your pack intact.')
   }
   continue
  }
  if(p.travel){
   if((p.travel.t+=dt)>=voyage){
    const {to}=p.travel
    relocate(w,p,to,0,18.5);p.mode=zones[to].rating&&!outports[to]?'fight':'farm'
    progress(p,'sail',to);emit(w,p,'travel')
    notice(w,p,to==='harbor'?'Welcome home.':to==='settlement'?'Welcome to Willowstead.':outports[to]?'Open Quests to meet the local guide. Switch to Fight beyond the line.':'Safe landing · Cross the glowing line to fight.')
   }
   continue
  }
  p.walkDistance=0
  const walk=walks.get(p)
  if(walk){
   while(walk.steps.length&&dist(walk.steps[0],p)<.23)walk.steps.shift()
   const a=walk.steps[0]
   if(!a||w.time>walk.until){
    walks.delete(p);p.dx=p.dz=0
   }else{
    const size=dist(a,p);p.walkDistance=size
    p.dx=(a.x-p.x)/size;p.dz=(a.z-p.z)/size;p.sprint=false;p.input=w.time
   }
  }
  if(w.time-p.input>.52){p.dx=p.dz=0;p.block=false}
  const active=Math.hypot(p.dx,p.dz)>.06&&!p.roll
  p.moving=!!active
  // Separate duel movement from mount speed, eddies, loot and safe-zone healing.
  if(p.duel){
   if(active&&p.duel.state==='fight'){
    const speed=p.duel.naval?10:p.block?3:p.sprint?7.6:5.2
    const step=Math.min(speed*dt,p.walkDistance||Infinity)
    move(w,p,p.dx*step,p.dz*step)
    if(!p.attack&&!p.block)p.yaw=Math.atan2(p.dx,p.dz)
   }
   continue
  }
  if(p.zone==='sea'&&active)collectDrift(w,p,ctx)
  if(!rideStep(p,dt,ctx)&&active){
   const step=dt*(p.sprint?7.6:5.2)*(p.block?.45:1)
   move(w,p,p.dx*step,p.dz*step)
   if(!p.attack&&!p.block&&!p.target)p.yaw=Math.atan2(p.dx,p.dz)
  }
  if(p.zone!=='arena'&&isSafe(p)&&!(p.zone==='sea'&&p.startled>0))p.hp=Math.min(p.maxHp,p.hp+dt*5)
  while(!p.arena&&p.xp>=xpGoal(p)){
   p.xp-=xpGoal(p);p.level++;p.maxHp+=6;p.hp=p.maxHp
   emit(w,p,'quest');notice(w,p,'Level '+p.level+' · +6 maximum health')
  }
 }
 tickCombat(w,dt,ctx)
 tickDepths(w,dt,ctx)
 tickSiege(w,dt,ctx,siegeBlast)
 tickArena(w,dt,ctx)
 tickDuels(w,dt,stop)
}

