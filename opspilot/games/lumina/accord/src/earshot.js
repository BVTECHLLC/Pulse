// Speakers can keep talking while either party moves. Only a conversation
// opened within the ordinary radius can earn the extra distance.
export const earshot=5.8
export const speaker=q=>q?.action==='talk'||!!q?.npc&&['frontier','district'].includes(q.action)
const listening=new WeakMap()
export function beginTalk(p,q){
 listening.delete(p)
 if(speaker(q)&&Math.hypot(p.x-q.x,p.z-q.z)<=q.range+.2)listening.set(p,{zone:p.zone,id:q.id,action:q.action})
}
export function inEarshot(p,q){
 const s=listening.get(p)
 return !!s&&!!q&&s.zone===p.zone&&s.id===q.id&&s.action===q.action&&Math.hypot(p.x-q.x,p.z-q.z)<=earshot
}
export function checkTalk(p,lookup){
 const s=listening.get(p)
 if(s&&(p.travel||p.hp<=0||p.duel||s.zone!==p.zone||!inEarshot(p,lookup(s))))listening.delete(p)
}
