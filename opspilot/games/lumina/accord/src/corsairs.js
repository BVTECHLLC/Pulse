// Each traveler clears the northern passages independently. Routes, gun bearings and payouts all run on the host.
import {isOpenSea} from './sea.js'

export const patrols=[
 {id:'amber',name:'Amber Narrows',captain:'Nix',x:-15,z:-97,r:11,hp:85,pace:3.2,turn:1,spoils:12},
 {id:'rush',name:'White Rush',captain:'Morrow',x:15,z:-97,r:11,hp:100,pace:4.2,turn:-1,spoils:16},
 {id:'watch',name:'Last Watch',captain:'Vey',x:0,z:-123,r:16,hp:150,pace:4.8,turn:1,spoils:24}
]
const {sin,cos,atan2,hypot,sqrt,min,max,PI}=Math
const distance=(a,b)=>hypot(a.x-b.x,a.z-b.z)
const cooldowns=new WeakMap()

export function crossing(p,time){
 if(p.zone!=='sea'||p.duel||p.fishing||p.travel||p.hp<=0||!p.moving)return
 let record=cooldowns.get(p)
 if(!record){record={until:0,inside:null};cooldowns.set(p,record)}
 if(record.inside&&distance(p,record.inside)>record.inside.r+4)record.inside=null
 if(time<record.until||record.inside)return
 return patrols.find(a=>distance(p,a)<=a.r&&!p.catalog?.['corsair:'+a.id])
}
export function breakContact(p,patrol,time){
 // A retreat gives enough distance to cross both passes without a second
 // forced combat. Never loop an idle, newly connected or fishing player.
 cooldowns.set(p,{until:time+14,inside:patrol})
}
export function salvage(w,p,patrol){
 const key='corsair:'+patrol.id
 p.catalog??={}
 if(p.catalog[key])return
 p.catalog[key]=true
 p.inv.crystal=(p.inv.crystal||0)+patrol.spoils
 p.inv.timber=(p.inv.timber||0)+3
 p.inv.scrap=(p.inv.scrap||0)+2
 w.rewardCheckpoint=true
 const count=patrols.filter(a=>p.catalog['corsair:'+a.id]).length
 return '+'+patrol.spoils+' crystals · +3 timber · +2 scrap · '+count+'/3 patrols'
}

export const cannonSpeed=28, shellLife=1.5
// Intersect the entire relative path with the ship's rounded footprint, not
// just the end point. The full 2.2 m beam and 4.3 m keel get a small allowance
// for the shell radius. Paint or a cosmetic hull never changes these bounds.
export function hullContact(s,q,prev,dt){
 const c=cos(q.yaw),d=sin(q.yaw)
 const x=s.x-prev.x,z=s.z-prev.z
 const dx=s.vx*dt-(q.x-prev.x),dz=s.vz*dt-(q.z-prev.z)
 const u=(x*c-z*d)/1.34,v=(x*d+z*c)/2.34
 const h=(dx*c-dz*d)/1.34,k=(dx*d+dz*c)/2.34
 const a=h*h+k*k,b=u*h+v*k,e=u*u+v*v-1
 if(e<=0)return 0
 if(b>=0||a===0)return Infinity
 const det=b*b-a*e
 if(det<0)return Infinity
 const t=(-b-sqrt(det))/a
 return t<=1?t:Infinity
}
// Fire-button assistance leads a steady course. A tap still sets a manual
// bearing, and every shell can be dodged after it leaves the gun.
export function gunBearing(p,q,aim,velocity){
 if(Number.isFinite(aim?.x)&&Number.isFinite(aim?.z)&&distance(aim,p)>.18)
  return atan2(aim.x-p.x,aim.z-p.z)
 const x=q.x-p.x,z=q.z-p.z
 const vx=velocity?.vx||0,vz=velocity?.vz||0
 const a=cannonSpeed**2-vx*vx-vz*vz,b=x*vx+z*vz
 const t=a>0?min(shellLife,(b+sqrt(b*b+a*(x*x+z*z)))/a)*.8:0
 return atan2(x+vx*t,z+vz*t)
}
export const scatter=[-.17,0,.17]
export const broadside=[0]
export const escapeRange=30

// Remove inward travel near another keel. Keep the tangential component
// so holding a turn slides along a rival instead of locking both helms.
export function separateKeels(m){
 if(distance(m.a,m.b)>=2.8)return
 for(const p of m.pair){
  const q=p===m.a?m.b:m.a,from=m.track.get(p),other=m.track.get(q)
  const length=distance(from,other)
  if(length<.001)continue
  const nx=(from.x-other.x)/length,nz=(from.z-other.z)/length
  const inward=(p.x-from.x)*nx+(p.z-from.z)*nz
  if(inward>=0)continue
  const x=p.x-inward*nx,z=p.z-inward*nz
  if(isOpenSea(x,z)){p.x=x;p.z=z}
  else {p.x=from.x;p.z=from.z}
 }
}

export function raidHelm(m,dt,shoot){
 const {a:hero,b:raider,patrol}=m,u=raider.duel
 const range=distance(hero,raider),bearing=atan2(hero.x-raider.x,hero.z-raider.z)
 const watch=patrol.id==='watch'
 // The two senior captains briefly brace while changing tacks. They
 // never start a guard mid-volley or read a player's pending inputs.
 if(!u.warning&&patrol.id!=='amber'&&u.hp<=u.maxHp*.6&&!m.tacked){
  m.tacked=true
  u.guard=watch?1.25:.8
  m.think=max(m.think,u.guard)
 }
 const aim=u.warning
 if(aim){
  // A fixed line gives enough time for a counter-shot, sidestep or brace.
  raider.moving=false
  aim.left=max(0,aim.left-dt)
  if(!aim.left){
   shoot(m,raider,aim.burst,aim)
   delete u.warning
   m.salvo++
   m.think=watch?1:1.38
  }
  return
 }
 const turn=patrol.turn*(m.tacked?-1:1)*(Math.floor(m.elapsed/4)%2?-1:1)
 const yaw=bearing+turn*(range>14?.28:range<7?2.58:PI/2)
 raider.moving=false
 for(const off of [0,.75,-.75,1.57,-1.57,PI]){
  const a=yaw+off,x=raider.x+sin(a)*patrol.pace*dt,z=raider.z+cos(a)*patrol.pace*dt
  if(!isOpenSea(x,z,.15))continue
  Object.assign(raider,{x,z,yaw:a,moving:true})
  break
 }
 u.aim=atan2(hero.x-raider.x,hero.z-raider.z)
 m.think-=dt
 if(m.think>0||u.reload>0)return
 const burst=!u.cooldown&&(watch?m.salvo%2===1:m.salvo%3===2)
 const delay=watch?.8:1.04
 u.warning={x:hero.x,z:hero.z,burst,left:delay,delay}
}
