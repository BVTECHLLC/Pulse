import {sameEstate} from './estate.js'
// A pairing lives in the current world. Only the two consenting travelers
// see one another's location beyond the local visibility list.
import {aidCredit} from './combat.js'
const mates=new WeakMap(), invitations=new WeakMap(), nextOffer=new WeakMap()
const notify=(w,p,msg)=>w.events.push({type:'notice',to:p.id,msg})
const card=p=>({id:p.id,name:p.name,job:p.job})
function pending(w,p){
 const i=invitations.get(p)
 return i&&i.expires>w.time&&w.players.includes(i.from)&&!mates.has(i.from)&&!mates.has(p)?i.from:null
}
export function crewView(w,p){
 const q=mates.get(p),offer=pending(w,p)
 if(q)return {mate:{...card(q),zone:q.zone,hp:q.hp,maxHp:q.maxHp,heading:q.travel?.to}}
 return offer?{invite:card(offer)}:{}
}
export function disband(w,p){
 if(!p)return
 const q=mates.get(p)
 invitations.delete(p)
 for(const a of w.players)if(invitations.get(a)?.from===p)invitations.delete(a)
 if(q){mates.delete(p);mates.delete(q);notify(w,q,p.name+' left the crew.')}
}
export function crewAct(w,p,{id,item}){
 const mate=mates.get(p)
 if(item==='leave'){disband(w,p);return 'Crew disbanded.'}
 if(item==='decline'){invitations.delete(p);return 'Invitation dismissed.'}
 if(mate){
  if(item!=='aid'||mate.id!==id)return 'You already have a sailing partner.'
  if(mate.zone!==p.zone||!sameEstate(w,p,mate)||mate.travel||mate.hp<=0||Math.hypot(p.x-mate.x,p.z-mate.z)>7)return 'Move within 7 m of your partner.'
  if(!p.inv.potion||p.cd.potion>0||mate.hp>=mate.maxHp)return 'Check your tonics, cooldown and partner’s health.'
  const amount=Math.min(35,mate.maxHp-mate.hp)
  p.inv.potion--;p.cd.potion=8;mate.hp+=amount
  aidCredit(w,p,mate)
  w.events.push({type:'heal',zone:p.zone,x:mate.x,z:mate.z,who:mate.id,amount:Math.ceil(amount)})
  notify(w,mate,p.name+' shared a tonic.')
  return 'Tonic shared with '+mate.name
 }
 const q=w.players.find(a=>a.id===id&&a!==p)
 if(!q||q.zone!==p.zone||!sameEstate(w,p,q)||q.travel||q.hp<=0||mates.has(q))return 'Meet an available player on the same shore.'
 if(item==='accept'){
  if(pending(w,p)!==q)return 'That invitation expired.'
  invitations.delete(p);invitations.delete(q)
  mates.set(p,q);mates.set(q,p)
  notify(w,q,p.name+' joined your crew.')
  return 'You joined '+q.name+'’s crew.'
 }
 if(item!=='invite')return
 if((nextOffer.get(p)||0)>w.time||pending(w,q))return 'Give them a moment to answer.'
 invitations.set(q,{from:p,expires:w.time+40});nextOffer.set(p,w.time+12)
 notify(w,q,p.name+' invited you to a crew. Tap Crew or press G.')
 return 'Invitation sent · 40 seconds to accept'
}
