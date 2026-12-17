// Local intent only. The realm remains responsible for reach, PvP and damage.
export function cycleTarget(nearby,current,reverse=false){
 if(!nearby.length)return null
 const i=nearby.findIndex(q=>q.id===current)
 const n=nearby.length
 return nearby[i<0?(reverse?n-1:0):(i+(reverse?-1:1)+n)%n].id
}
export function autoTarget(player,nearby,lock,range){
 if(player.safe||player.zone==='arena'||player.hp<=0)return null
 const q=nearby.find(m=>m.alive && m.hp>0 && (lock===null||lock===m.id))
 if(!q||Math.hypot(q.x-player.x,q.y-player.y)>range)return null
 return q.id
}
