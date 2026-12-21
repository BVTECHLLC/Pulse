// Only the host creates a hall or changes a gate. The collision mask, mesh and
// map all read the same stage. Personal shrines and trails never carry to a replay.
import {tuning} from './voyage.js'
import {caveOpen,outer} from './frontier.js'
import {isDepth,depthPlan,trapPosition} from './depth-plan.js'
import {spawnDepth,warn} from './combat.js'
export {depthPort,depthTier,depthPlan,isDepth,depthFree} from './depth-plan.js'

const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
const threshold=tuning.depth.gate
const point=(id,q,name,range=1.65)=>({action:'depth',id,x:q.x,z:q.z,name,range})
const cue=(ctx,p,type)=>ctx.emit({type,x:p.x,z:p.z,who:p.id,zone:p.zone})
const notify=(ctx,p,msg)=>ctx.emit({type:'notice',to:p.id,msg})
const escape={x:0,z:20}

export function depthPoints({self:p}){
 const plan=depthPlan(p.zone)
 if(!plan){
  const entrance=depthPlan('deep-'+p.zone+'-1')
  if(!entrance||outer[p.zone]&&!caveOpen(p,p.zone))return []
  return [point('entry',outer[p.zone]?.cave||threshold,'Descend · '+entrance.name,2.25)]
 }
 const {stage,lit}=p.depth
 const points=[point('return',escape,'Return to landing',1.75)]
 const rune=plan.runes[p.depth.runes||0]
 if(!stage)points.push(rune?point(rune.id,rune,rune.name,1.8):point('plate',plan.plate,'Press rune plate'))
 if(stage>=2&&!p.depth.drank)points.push(point('spring',plan.spring,'Drink from Tidewell',2.1))
 if(stage>=1&&!lit)points.push(point('shrine',plan.shrine,'Light wayshrine',2.1))
 if(stage===1)points.push(point('gate',plan.warden,'Challenge the warden',2.75))
 if(stage===2)points.push(point('crossing',plan.crossing,'Awaken the guardian',2.2))
 return points
}
export function depthHint(p){
 const plan=depthPlan(p.zone)
 if(!plan||!p.depth)return ''
 const {stage,lit}=p.depth
 const rune=plan.runes[p.depth.runes||0]
 if(!stage&&rune)return rune.name+' / '+plan.runes.length+' · '+(plan.port==='rime'?'Stand on the ice':plan.port==='cinder'?'Dodge the flare':plan.port==='solar'?'Hold in the light':'Follow the marked branch')
 if(!stage)return 'Find the '+(plan.a>0?'east':'west')+' rune plate · Step on it'
 if(stage===1)return lit?'Slay the warden beyond the shrine':'Cross the gate and light the central shrine'
 if(stage===2)return 'Cross the split span · awaken the guardian'
 if(stage===3)return 'Enter the sanctum · defeat the guardian'
 return p.reward?(p.reward.opened?'Choose the portal or altar':'Claim the chest · extract or ascend'):'Hall cleared · return to the landing'
}
export function depthRespawn(p){
 const plan=depthPlan(p.zone)
 if(!plan)return null
 return p.depth?.lit?{x:0,z:1.5}:{x:0,z:18}
}
function spawn(w,run,list,props){
 const n=w.enemies.length
 spawnDepth(w,run.zone,list,props,run.plan.tier)
 for(let i=n;i<w.enemies.length;i++)w.enemies[i].depth=run.gates
}
function advance(w,run,stage){
 run.gates.stage=stage
 for(const q of w.players)if(q.zone===run.zone&&q.depth)q.depth.stage=stage
}
function clean(w){
 for(const [zone] of w.halls){
  if(w.players.some(p=>p.zone===zone))continue
  w.halls.delete(zone)
  for(const field of ['enemies','props','shots','hazards'])w[field]=w[field].filter(q=>q.zone!==zone)
 }
}
export function enterDepth(w,p,port,tier,ctx,go){
 if(outer[port]&&!caveOpen(p,port))return 'Discover the hidden passage on this island first.'
 if(!tuning.depth.ports.includes(port)||!Number.isInteger(tier)||tier<1||tier>tuning.depth.tiers)return 'Unknown expedition.'
 w.halls??=new Map()
 clean(w)
 const base='deep-'+port+'-'+tier, plan=depthPlan(base)
 // A crew can join any active fight. A finished party keeps its room until
 // the last traveler leaves, so another player's replay cannot erase a chest.
 let run=[...w.halls.values()].find(a=>a.plan===plan&&a.gates.stage<4&&a.zone!==p.zone)
 if(!run){
  let zone=base,i=1
  while(w.halls.has(zone))zone=base+'-'+i++
  run={zone,plan,gates:{stage:0,runes:0},clocks:plan.traps.map((_,i)=>1.2+i*.62)}
  w.halls.set(zone,run)
  spawn(w,run,[],plan.props)
 }
 go(run.zone,0,18)
 p.mode='fight'
 p.depth={stage:run.gates.stage,runes:run.gates.runes,lit:false,drank:false,trail:[]}
 cue(ctx,p,'travel')
 clean(w)
 return plan.name+' · Tier '+tier+' · '+depthHint(p)
}
function touch(w,run,p,id,ctx){
 const {plan}=run
 const {a,b,ambusher,lieutenant,guardian}=plan
 const rune=plan.runes[run.gates.runes]
 if(rune&&id===rune.id&&!run.gates.stage){
  if((rune.hold||0)>(p.depth.hold||0))return 'Stay on the rune to charge it.'
  run.gates.runes++
  for(const hero of w.players)if(hero.zone===run.zone&&hero.depth){
   hero.depth.runes=run.gates.runes
   hero.depth.hold=0
  }
  // Different branch risks. Furnace vents erupt, waterfalls suppress traps,
  // stars refill stamina, and a solar lens calls down a line of fire.
  const origin={zone:p.zone,x:rune.x,z:rune.z,depth:run.gates}
  if(plan.port==='cinder')warn(w,origin,plan.burst,rune.x,rune.z,2.55,1.35,12+plan.tier*2)
  if(plan.port==='solar')warn(w,origin,plan.burst,rune.x,rune.z,3,1.5,12+plan.tier*2,0,
   {shape:'lane',yaw:Math.PI/2,halfWidth:1.24,halfLength:3})
  if(plan.port==='falls')run.floodUntil=w.time+8
  if(plan.port==='orbit')p.stamina=tuning.combat.cap
  cue(ctx,p,'door')
  return 'Seal '+run.gates.runes+' / '+plan.runes.length+' · '+depthHint(p)
 }
 if(id==='spring'&&run.gates.stage>=2&&!p.depth.drank){
  p.depth.drank=true
  p.hp=p.maxHp
  p.stamina=tuning.combat.cap
  cue(ctx,p,'heal')
  return 'Tidewell · Health and stamina restored'
 }
 if(id==='plate'&&!rune&&!run.gates.stage){
  p.catalog['trap:plate']=true
  advance(w,run,1)
  spawn(w,run,[[ambusher,a,7.6],[ambusher,a-1.4*Math.sign(a),1.5],
   [lieutenant,b,0,0,null,'Warden of '+plan.name,true]])
  cue(ctx,p,'door')
  return 'Rune gate open · Ambush ahead'
 }
 if(id==='shrine'&&!p.depth.lit){
  p.depth.lit=true
  p.hp=p.maxHp
  cue(ctx,p,'heal')
  return 'Wayshrine lit · Health restored · Respawn here'
 }
 if(id==='gate')return 'Defeat the warden to release the second seal.'
 if(id==='crossing'&&run.gates.stage===2){
  advance(w,run,3)
  const skin=['briar','admiral','oracle'].includes(guardian)?guardian:undefined
  spawn(w,run,[[guardian,plan.boss.x,plan.boss.z,0,skin]])
  cue(ctx,p,'door')
  return 'Sanctum open · Stand clear of charged runes'
 }
}
export function depthAct(w,p,msg,ctx,go){
 const q=depthPoints({self:p}).find(d=>d.id===msg.id)
 if(!q)return
 if(distance(p,q)>q.range+.12)return 'Move closer to the rune.'
 if(q.id==='entry'){
  const requested=msg.item??'1'
  if(typeof requested!=='string'||!(/^[1-9]$/).test(requested)||
     Number(requested)>Math.max(1,p.caveTiers?.[p.zone]||1))return 'Unlock this tier by defeating the previous guardian.'
  return enterDepth(w,p,p.zone,Number(requested),ctx,go)
 }
 if(q.id==='return'){
  const {port}=depthPlan(p.zone)
  const cave=outer[port]?.cave
  go(port,cave?.x??0,cave?.z??18.5)
  delete p.depth
  p.mode='fight'
  cue(ctx,p,'travel')
  clean(w)
  return 'Back on the landing.'
 }
 const run=w.halls?.get(p.zone)
 if(run)return touch(w,run,p,q.id,ctx)
}
export function tickDepths(w,dt,ctx){
 if(!w.halls?.size)return
 clean(w)
 for(const run of w.halls.values()){
  const {zone,plan,clocks,gates}=run
  const players=w.players.filter(p=>p.zone===zone&&p.hp>0&&p.depth&&!p.duel)
  if(!players.length)continue
  if(gates.stage===1&&w.enemies.some(m=>m.zone===zone&&m.elite&&m.hp<=0)){
   advance(w,run,2)
   for(const p of players)notify(ctx,p,'Warden defeated · Cross the split span')
  }
  if(gates.stage===3&&w.enemies.some(m=>m.zone===zone&&m.boss&&m.hp<=0)){
   advance(w,run,4)
   // Never let a delayed trap or a surviving ambusher kill a looting player.
   for(const field of ['shots','hazards'])w[field]=w[field].filter(h=>h.zone!==zone)
   for(const m of w.enemies)if(m.zone===zone&&!m.boss){m.hp=0;m.state='dead';m.death=1}
   for(const q of w.props)if(q.zone===zone)q.hp=0
  }
  for(const p of players){
   const trail=p.depth.trail
   if(!trail.length||distance(p,trail.at(-1))>=2){
    if(trail.length===36)trail.shift()
    trail.push({x:Math.round(p.x*4)/4,z:Math.round(p.z*4)/4})
   }
   const rune=plan.runes[gates.runes]
   if(!gates.stage&&rune){
    p.depth.hold=distance(p,rune)<=1.8?(p.depth.hold||0)+dt:0
    if(p.depth.hold>=(rune.hold||.01))notify(ctx,p,touch(w,run,p,rune.id,ctx))
    continue
   }
   const id=!gates.stage&&distance(p,plan.plate)<1.2?'plate':
    gates.stage&&!p.depth.lit&&distance(p,plan.shrine)<2?'shrine':
    gates.stage===2&&distance(p,plan.crossing)<2?'crossing':''
   if(id)notify(ctx,p,touch(w,run,p,id,ctx))
  }
  if(gates.stage===4||w.time<run.floodUntil)continue
  for(const [i,q] of plan.traps.entries()){
   const nearby=players.filter(p=>distance(p,q)<7.5)
   if(!nearby.length||((clocks[i]-=dt)>0))continue
   const {x,z}=trapPosition(q,w.time)
   const yaw=q.axis==='x'?0:Math.PI/2
   const shape=q.style===1?{shape:'lane',yaw,halfWidth:.85,halfLength:2.75}:
    q.style===2?{shape:'cone',yaw:Math.atan2(nearby[0].x-x,nearby[0].z-z),halfAngle:1}:undefined
   const radius=[1.64,2.75,3.15,2.15][q.style]
   warn(w,{x,z,zone},plan.burst,x,z,radius,q.style===3?1.65:1.25,9+plan.tier*2,0,shape)
   clocks[i]=4.6-.3*plan.tier+q.phase*.13
   for(const p of nearby)p.catalog['trap:rune']=true
  }
 }
}
