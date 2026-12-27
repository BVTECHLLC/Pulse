// Local intent only. The realm remains responsible for reach, PvP and damage.
import {basicReach} from './classes.js'
import {islands} from './archipelago.js'
import {arenaSafe,GUARDIANS} from './luminaConfig.js'

export function readAutoStrike(){
 try{return localStorage.getItem('lumina.autoStrike')!=='off'}catch{return true}
}
export function saveAutoStrike(enabled){
 // Browsers that block storage can still change the setting for this session.
 try{localStorage.setItem('lumina.autoStrike',enabled?'on':'off')}catch{}
}

const distance=(p,q)=>Math.hypot(q.x-p.x,q.y-p.y)
const eligible=(p,q)=>q.hp>0&&q.zone===p.zone&&q.alive&&
 !GUARDIANS.some(g=>g.id===q.id&&g.tier>(p.keys??0)+1)
export function nearbyFoes({self:p,players,enemies},radius=28){
 if(p.hp<=0||Object.hasOwn(islands,p.zone))return []
 const rivals=p.zone==='arena'
 const candidates=rivals?players:enemies
 return candidates.filter(q=>distance(p,q)<radius&&(rivals?
    p.pvp&&!p.safe&&q.id!==p.id&&q.zone===p.zone&&q.hp>0&&q.pvp&&!arenaSafe(q.x,q.y):
    eligible(p,q))).sort((a,b)=>distance(p,a)-distance(p,b))
}

// Keep the order of a live cycle stable while enemies move around the player.
// Start nearest-first, drop vanished IDs and append newly arrived enemies.
export function targetOrder(nearby,previous,current){
 if(current===null)return nearby
 const remaining=new Map(nearby.map(q=>[q.id,q])),ordered=[]
 for(const id of previous){
   if(!remaining.has(id))continue
   ordered.push(remaining.get(id))
   remaining.delete(id)
 }
 return ordered.concat([...remaining.values()])
}
export function cycleTarget(nearby,current,reverse=false){
 if(!nearby.length)return null
 const i=nearby.findIndex(q=>q.id===current)
 const n=nearby.length
 return nearby[i<0?(reverse?n-1:0):(i+(reverse?-1:1)+n)%n].id
}
export function autoTarget(player,nearby,lock,range){
 if(player.safe||player.pvp||player.zone==='arena'||Object.hasOwn(islands,player.zone)||player.hp<=0)return null
 // A distant lock must not accidentally pull a different monster.
 const q=nearby.find(m=>m.alive&&m.hp>0&&(lock===null||lock===m.id))
 if(!q||distance(player,q)>basicReach(range,q))return null
 return q.id
}
