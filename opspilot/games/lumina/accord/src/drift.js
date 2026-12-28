// Each flag marks one cache of cargo washed overboard in the winter crossing.
// The host checks physical contact. No client command can mint these supplies.
export const drift=[
 {id:'buoy',x:-13,z:-137,story:'A watch stopped a minute before midnight.'},
 {id:'quarry',x:-70,z:-199,story:'A lens case bears the seal of Glassfin.'},
 {id:'kiln',x:75,z:-217,story:'Cedar smoke drifts from the foundry.'},
 {id:'prison',x:-23,z:-257,story:'Iona scratched three suns into the lid.'},
 {id:'pilot',x:25,z:-299,story:'A pilot’s log records a hidden route behind the keep.'}
]
export function collectDrift(w,p,ctx){
 if(p.zone!=='sea'||p.duel||p.fishing||!p.moving)return
 for(const q of drift){
  if(Math.abs(q.z-p.z)>2.5||Math.hypot(q.x-p.x,q.z-p.z)>2.5||p.catalog['drift:'+q.id])continue
  p.catalog['drift:'+q.id]=true
  const full=drift.every(d=>p.catalog['drift:'+d.id])
  p.inv.timber=(p.inv.timber||0)+2
  p.inv.scrap=(p.inv.scrap||0)+1
  if(full)p.inv.crystal+=30
  w.rewardCheckpoint=true
  ctx.emit({type:'loot',zone:'sea',who:p.id,x:q.x,z:q.z,to:p.id})
  ctx.emit({type:'notice',to:p.id,msg:q.story+' +2 timber · +1 scrap'+(full?' · All cargo found! +30 crystals':'')})
  return
 }
}
