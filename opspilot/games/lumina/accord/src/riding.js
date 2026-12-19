// Reuses the original Tides catch book and travel pacing. Movement, casting,
// catches and landing checks all run through the same host as town and combat.
import {fish,tideAt,landFish} from './angling.js'
import {dock} from './map.js'
import {ports,hotspots,isOpenSea} from './sea.js'
import {townAct,progress} from './town.js'

export const catchList=fish.slice(0,6).map(f=>f.name)
export const mounts={stag:'Forest stag',wolf:'Timber wolf',elk:'Moon elk'}
const speeds={stag:11,wolf:11,elk:14}
const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
const habitat={pearl:2,kelp:1,reef:4,lantern:3,ice:5}
const places=[...ports.map(q=>({...q,action:'land',name:'Dock · '+q.name})),
  ...hotspots.map(q=>({...q,action:'fish',name:q.name+' · ×2'}))]
export function seaPoints(){return places}
export function initRide(p){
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
  stop(p)
  const response=townAct(p,{action:'fish',id:'pond',item:'cast'},ctx)
  if(!p.fishing)return response
  const spot=hotspots.find(s=>dist(p,s)<=s.range)
  let x=p.x,z=p.z
  for(const a of [1.12,-1.12,0,Math.PI]){
   const u=p.x+Math.sin(p.yaw+a)*3.35,v=p.z+Math.cos(p.yaw+a)*3.35
   if(isOpenSea(u,v)){x=u;z=v;break}
  }
  const tide=tideAt(p)
  Object.assign(p.fishing,{tide,fromX:p.x,fromZ:p.z,x,z,spot:spot?.id||''})
  event(p,ctx,'fish')
  return tide!==undefined?'Rare waters · Reel on gold for a chance at the '+fish[tide].name:response+(spot?' · '+spot.name:'')
 }
 const line=p.fishing
 if(Math.hypot(p.x-line.fromX,p.z-line.fromZ)>2){p.fishing=null;return 'Line slipped. Hold still for the bite.'}
 if(ctx.time<line.bite||msg.item==='cast')return 'Hold the line · '+Math.max(0,Math.ceil(line.bite-ctx.time))+'s'
 const rich=hotspots.find(s=>s.id===line.spot&&dist(p,s)<=s.range)
 const kind=rich?habitat[rich.id]:0,species=catchList[kind]
 const before=p.inv.fish||0, pearls=p.inv.pearl||0
 const message=townAct(p,{action:'fish',id:'pond',item:'reel'},ctx)
 if(p.fishing||!(p.inv.fish>before))return message
 if(rich){
  const bonus=p.inv.fish-before
  p.inv.fish+=bonus
  progress(p,'fish','fish',bonus)
  p.inv.pearl=(p.inv.pearl||0)+1
 }
 const rare=(p.skills.fishing%(rich?6:30)===0)
 if(rare)p.inv.shard=(p.inv.shard||0)+1
 const result=landFish(p,line,ctx,kind)
 const fresh=result.kind===kind&&!p.fishBook.includes(species)
 if(fresh)p.fishBook.push(species)
 const unlock=!p.moonElk&&p.fishBook.length===catchList.length
 if(unlock)p.moonElk=true
 event(p,ctx,unlock?'quest':'fish')
 const change=(p.inv.pearl||0)-pearls
 return result.notice+' · +'+(p.inv.fish-before)+' fish'+(change?' · +'+change+' pearl':'')+(rare?' · +1 shard':'')+
  (unlock?' · Moon elk unlocked!':fresh?' · Catch book '+p.fishBook.length+'/6':'')
}
export function rideAct(p,msg,ctx,{stop,go,toast}){
 const {action,item}=msg, atSea=p.zone==='sea'
 function tell(text){toast(text);return true}
 if(atSea){
  if(action==='emote'||action==='pet'||action==='auto')return false
  if(action==='land'){
   const destination=ports.find(s=>s.id===(msg.id||item))
   if(!destination||dist(p,destination)>destination.range)return tell('Sail closer to the landing.')
   p.mount=''
   go(destination.id,0,18.5)
   p.mode=destination.id==='harbor'?'farm':'fight'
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
  return tell('Skiff launched · Fish near shoals for double catches.')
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
export function rideStep(p,dt,ctx){
 const sailing=p.zone==='sea'
 if(!sailing&&!p.mount)return false
 if(!sailing&&(p.mode!=='farm'||!Object.hasOwn(speeds,p.mount))){p.mount='';return false}
 if(p.moving){
  const speed=sailing?10:speeds[p.mount]
  const step=Math.min(speed*dt,p.walkDistance>0?p.walkDistance:Infinity)
  ctx.move(p,p.dx*step,p.dz*step)
  p.yaw=Math.atan2(p.dx,p.dz)
 }
 if(sailing&&p.fishing&&Math.hypot(p.x-p.fishing.fromX,p.z-p.fishing.fromZ)>2){
  p.fishing=null;ctx.emit({type:'notice',to:p.id,msg:'Line slipped. Hold still until the bite.'})
 }
 return true
}
