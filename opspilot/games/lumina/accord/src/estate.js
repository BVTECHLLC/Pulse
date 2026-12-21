// Visits are session-local. Save only the character's own plans, never the
// address or state of another player's island.
const visiting=new WeakMap()
export const leaveEstate=p=>visiting.delete(p)
export function estateOf(w,p){
 const host=visiting.get(p)
 if(host&&w.players.includes(host)&&!host.settlement?.closed)return host
 if(host)visiting.delete(p)
 return p
}
export function changeEstate(w,p,host){
 if(!w.players.includes(host)||host!==p&&host.settlement?.closed)return false
 if(host===p)leaveEstate(p)
 else visiting.set(p,host)
 return true
}
export function closeEstate(w,p){
 for(const q of w.players)if(visiting.get(q)===p){
  leaveEstate(q)
  w.events?.push({type:'notice',to:q.id,msg:'The gates closed. You are back on your own island.'})
 }
}
export function sameEstate(w,p,q){
 return p.zone!=='settlement'||q.zone==='settlement'&&estateOf(w,p)===estateOf(w,q)
}
export function estateAudience(w,p,e){
 if(e.zone!=='settlement'||e.to||!e.who)return true
 const actor=w.players.find(q=>q.id===e.who)
 return !!actor&&sameEstate(w,p,actor)
}
