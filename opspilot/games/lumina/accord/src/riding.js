// Reuses the original Tides catch book and travel pacing. Movement, casting,
// catches and landing checks all run through the same host as town and combat.
import {fish,tideAt,landFish,castTarget,shoalAt,tackle} from './angling.js'
import {outports} from './outer-isles.js'
import {dock} from './map.js'
import {ports,hotspots,isOpenSea,lanterns,whirlpools,surveyReef} from './sea.js'
import {tuning} from './voyage.js'
import {townAct,progress} from './town.js'

export const catchList=fish.slice(0,6).map(f=>f.name)
export const mounts={stag:'Forest stag',wolf:'Timber wolf',elk:'Moon elk'}
const speeds={stag:11,wolf:11,elk:14}
const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
const habitat=Object.fromEntries(hotspots.map(h=>[h.id,fish.findIndex(f=>f.id===h.id)]))
const places=[...ports.map(q=>({...q,action:'land',name:'Dock · '+q.name})),
  ...hotspots.map(q=>({...q,action:'fish',name:q.name+' · ×2'}))]
export function seaPoints(){return places}
export function initRide(p){
 p.startled=p.spinGrace=p.surge=0
 p.boost=tuning.sailing.duration
 p.boosting=false
 p.fishBook=catchList.filter(f=>Array.isArray(p.fishBook)&&p.fishBook.includes(f))
 p.moonElk=!!p.moonElk||p.fishBook.length===catchList.length
 if(p.zone==='sea'){p.mode='farm';p.mount='';if(!isOpenSea(p.x,p.z)){p.x=0;p.z=18}}
 if(!ports.some(q=>q.id===p.zone)||p.mode!=='farm'||!Object.hasOwn(mounts,p.mount))p.mount=''
 if(p.mount==='elk'&&!p.moonElk)p.mount='stag'
 return p
}
const event=(p,ctx,type)=>ctx.emit({type,zone:p.zone,x:p.x,z:p.z,who:p.id})
function cast(p,msg,ctx,stop){
 const active=p.fishing&&ctx.time<=p.fishing.end
 if(!active){
  if(msg.item==='reel')return 'That fish got away. Cast again.'
  const aimed=Object.hasOwn(msg,'x')||Object.hasOwn(msg,'z')
  const target=castTarget(p,aimed?msg:null)
  if(!target)return 'Aim into clear water away from the shore.'
  stop(p)
  const response=townAct(p,{action:'fish',id:'pond',item:'cast'},ctx)
  if(!p.fishing)return response
  const {x,z}=target
  const spot=shoalAt(target),tide=tideAt(aimed?target:p)
  Object.assign(p.fishing,{tide,aimed,reach:tackle(p).range,fromX:p.x,fromZ:p.z,x,z,spot:spot?.id||''})
  event(p,ctx,'fish')
  return tide!==undefined?'Rare waters · Reel on gold for a chance at the '+fish[tide].name:response+(spot?' · '+spot.name:'')
 }
 const line=p.fishing
 if(Math.hypot(p.x-line.fromX,p.z-line.fromZ)>2){p.fishing=null;return 'Line slipped. Hold still for the bite.'}
 if(ctx.time<line.bite||msg.item==='cast')return 'Hold the line · '+Math.max(0,Math.ceil(line.bite-ctx.time))+'s'
 const rich=shoalAt(line)
 const kind=rich?habitat[rich.id]:0,species=catchList[kind]
 const before=p.inv.fish||0, pearls=p.inv.pearl||0
 const message=townAct(p,{action:'fish',id:'pond',item:'reel'},ctx)
 if(p.fishing||!(p.inv.fish>before))return message
 if(rich||p.sonar>0){
  const bonus=p.inv.fish-before
  p.inv.fish+=bonus
  progress(p,'fish','fish',bonus)
  if(rich)p.inv.pearl=(p.inv.pearl||0)+1
 }
 const rare=(p.skills.fishing%(rich?6:30)===0)
 if(rare)p.inv.shard=(p.inv.shard||0)+1
 const result=landFish(p,line,ctx,kind)
 const fresh=kind<6&&result.kind===kind&&!p.fishBook.includes(species)
 if(fresh)p.fishBook.push(species)
 const unlock=!p.moonElk&&p.fishBook.length===catchList.length
 if(unlock)p.moonElk=true
 event(p,ctx,unlock?'quest':'fish')
 const change=(p.inv.pearl||0)-pearls
 const rod=tackle(p)
 const upgrade=rod.range>line.reach?' · '+rod.name+' unlocked · '+rod.range+' m casts':''
 return result.notice+' · +'+(p.inv.fish-before)+' fish'+(change?' · +'+change+' pearl':'')+(rare?' · +1 shard':'')+
  (unlock?' · Moon elk unlocked!':fresh?' · Catch book '+p.fishBook.length+'/6':'')+upgrade
}
export function rideAct(p,msg,ctx,{stop,go,toast}){
 const {action,item}=msg, atSea=p.zone==='sea'
 function tell(text){toast(text);return true}
 if(atSea){
  if(action==='emote'||action==='pet'||action==='auto')return false
  if(action==='land'){
   if(p.fishing)return tell('Reel in before docking.')
   const destination=ports.find(s=>s.id===(msg.id||item))
   if(!destination||dist(p,destination)>destination.range)return tell('Sail closer to the landing.')
   p.mount=''
   p.surge=p.startled=p.spinGrace=0
   p.boosting=false
   currents.delete(p)
   go(destination.id,0,18.5)
   p.mode=destination.id==='harbor'||destination.id==='settlement'||outports[destination.id]?'farm':'fight'
   progress(p,'sail',destination.id);event(p,ctx,'travel')
   return tell('Docked at '+destination.name)
  }
  if(action==='fish')return tell(cast(p,msg,ctx,stop))
  return tell('Dock your skiff to do that.')
 }
 if(action==='land')return true
 if(action==='boat'){
  const port=ports.find(q=>q.id===p.zone)
  if(!port||dist(p,dock)>3.5)return tell('Meet your skiff at the ferry dock.')
  p.mount='';p.mode='farm'
  const dir=port.id==='harbor'?-1:1
  go('sea',port.x,port.z+dir*4)
  p.yaw=dir<0?Math.PI:0
  event(p,ctx,'horn')
  return tell('Full sail · Hold Shift or push the stick to its rim to boost.')
 }
 if(action==='mount'){
  if(!ports.some(q=>q.id===p.zone))return tell('Call your mount outdoors.')
  if(p.mode!=='farm')return tell('Switch to Farm to ride.')
  if(item!==''&&!Object.hasOwn(mounts,item))return true
  if(item==='elk'&&!p.moonElk)return tell('Discover all six fish to unlock the Moon elk.')
  const pick=item==='stag'&&p.moonElk?'elk':item
  stop(p)
  p.mount=pick===p.mount?'':pick
  event(p,ctx,'ui')
  return tell(p.mount?mounts[p.mount]+' · '+speeds[p.mount]+' m/s':'Dismounted')
 }
 if(p.mount&&['mode','ferry','enter','fish','job'].includes(action))p.mount=''
 return false
}
// No impulses are serialized. Ejection is swept by the authoritative move()
// function and uses an integrated ease-out, independent of frame rate.
const currents=new WeakMap()
function sail(p,dt,ctx){
 surveyReef(p,ctx)
 const cfg=tuning.spinner
 let state=currents.get(p)
 if(!state){state={impulse:null,inside:null,lantern:null};currents.set(p,state)}
 p.startled=Math.max(0,p.startled-dt)
 p.spinGrace=Math.max(0,p.spinGrace-dt)
 p.surge=Math.max(0,p.surge-dt)
 if(state.impulse){
  const h=state.impulse,t=Math.min(1,h.t+dt/.32)
  const reach=h.distance*((1-h.t)**2-(1-t)**2)
  ctx.move(p,h.x*reach,h.z*reach)
  h.t=t
  if(t>=1)state.impulse=null
 }
 const eddy=whirlpools.find(a=>(a.x-p.x)**2+(a.z-p.z)**2<a.radius**2)
 if(!eddy)state.inside=null
 else if(p.spinGrace<=0&&p.startled<=0&&state.inside!==eddy){
  const d=dist(p,eddy),yaw=Number.isFinite(p.yaw)?p.yaw:0
  const x=d>.001?(p.x-eddy.x)/d:-Math.sin(yaw),z=d>.001?(p.z-eddy.z)/d:-Math.cos(yaw)
  if(d>eddy.core){
   const tug=dt*(.45+2.7*(eddy.radius-d)/(eddy.radius-eddy.core))
   ctx.move(p,-x*tug,-z*tug)
  }else{
   const loss=Math.ceil(cfg.damage*p.maxHp)
   p.hp=Math.max(cfg.floor,p.hp-loss)
   p.startled=cfg.wobble;p.spinGrace=cfg.grace
   state.inside=eddy
   state.impulse={t:0,distance:eddy.radius+.72-d,x,z}
   p.catalog??={}
   p.catalog['trap:spinner']=true
   event(p,ctx,'startle')
   ctx.emit({type:'notice',to:p.id,msg:'Startled! · '+eddy.name+' · Steer clear of the amber ring.'})
  }
 }
 const beacon=lanterns.find(q=>dist(p,q)<=q.range)
 if(beacon&&state.lantern!==beacon){
  p.surge=6
  p.catalog??={}
  const key='relic:'+beacon.id,first=!p.catalog[key]
  if(first){
   p.catalog[key]=true
   p.catalog['creature:'+beacon.creature]=true
   p.inv.shard=(p.inv.shard||0)+2
   event(p,ctx,'quest')
  }
  ctx.emit({type:'notice',to:p.id,msg:beacon.name+' · 6 s tailwind'+(first?' · +2 shards · '+beacon.creature+' discovered':'')})
 }
 state.lantern=beacon
}
// Host-owned charge, in seconds. A redlined helm must ease off before
// re-engaging. Regain charge at normal speed or at rest. No duel movement,
// aim assist or steering path can spend or regenerate this reserve mid-match.
function throttle(p,dt){
 const cfg=tuning.sailing
 const full=p.moving&&p.sprint&&!p.startled&&!p.fishing&&!p.walkDistance
 let burning=0
 if(full&&p.boost>1e-6){
  burning=Math.min(p.boost,dt)
  p.boost=Math.max(0,p.boost-burning)
 }else if(!full)p.boost=Math.min(cfg.duration,p.boost+dt*cfg.duration/cfg.recharge)
 p.boosting=burning>0
 // Partial final tick spends only the actual remaining fraction.
 const burst=dt>0?cfg.boost*burning/dt:0
 return (cfg.cruise+burst+(p.surge>0?cfg.tailwind:0))*(p.comfort>=2?1.1:1)
}
export function rideStep(p,dt,ctx){
 dt=Number.isFinite(dt)?Math.min(.05,Math.max(0,dt)):0
 const sailing=p.zone==='sea'
 if(!sailing&&!p.mount)return false
 if(!sailing&&(p.mode!=='farm'||!Object.hasOwn(speeds,p.mount))){p.mount='';return false}
 if(sailing)sail(p,dt,ctx)
 const speed=sailing?throttle(p,dt):speeds[p.mount]
 if(p.moving&&Number.isFinite(p.dx+p.dz)){
  const step=Math.min(speed*dt,p.walkDistance>0?p.walkDistance:Infinity)
  const wobble=sailing&&p.startled>0?.19*Math.sin(16*p.startled)*p.startled/tuning.spinner.wobble:0
  const c=Math.cos(wobble),s=Math.sin(wobble)
  ctx.move(p,(p.dx*c+p.dz*s)*step,(p.dz*c-p.dx*s)*step)
  p.yaw=Math.atan2(p.dx,p.dz)+wobble
 }
 if(sailing&&p.fishing&&Math.hypot(p.x-p.fishing.fromX,p.z-p.fishing.fromZ)>2){
  p.fishing=null;ctx.emit({type:'notice',to:p.id,msg:'Line slipped. Hold still until the bite.'})
 }
 return true
}
