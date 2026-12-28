// Each traveler clears the northern passages independently. Routes, gun bearings and payouts all run on the host.
import {isOpenSea} from './sea.js'

// The old three IDs stay stable for sailors who banked their salvage.
// Hull clearances and shell physics stay identical for every captain.
export const patrols=[
 {id:'amber',name:'Amber Narrows',captain:'Nix',x:-47,z:-170,r:15,hp:85,pace:3.2,turn:1,spoils:12,dye:'sun',
  record:'No fare collected. All thirty hands needed on the tow.',
  hail:'Show me your hands. The lamp office counts fares.'},
 {id:'rush',name:'White Rush',captain:'Morrow',x:40,z:-170,r:16,hp:100,pace:4.2,turn:-1,spoils:16,dye:'ice',
  record:'Six hours signed out at Wicklight. Five barrels offloaded at the back stairs.',
  hail:'That kiln eats a wick a minute. What do you feed it?'},
 {id:'watch',name:'Last Watch',captain:'Vey',x:0,z:-228,r:23,hp:150,pace:4.8,turn:1,spoils:24,dye:'original',
  record:'Door 47 still lit at midnight. No street by that name on the chart.',
  hail:'Give me a name for the bell. Yours will do.'},
 {id:'weft',name:'Needle Strait',captain:'Hem',x:-148,z:-73,r:17,hp:95,pace:5.1,turn:-1,spoils:15,dye:'rose',tactic:'weave',
  record:'Thirty coats from the empty boat. Washed, dried and issued to the crew.',
  hail:'I sewed this flag from the coats they left on the pier.'},
 {id:'toll',name:'The Copper Toll',captain:'Penny',x:158,z:-45,r:17,hp:100,pace:3.6,turn:1,spoils:16,dye:'sun',tactic:'rake',
  record:'The clerk charged us for an empty boat. Then he sent for thirty bowls of soup.',
  hail:'Toll is a minute. Ask the castle where the rest went.'},
 {id:'spill',name:'Raincut Pass',captain:'Skirl',x:-116,z:82,r:15,hp:80,pace:4.9,turn:1,spoils:12,dye:'jade',tactic:'rush',
  record:'Finch left a red float at the east point of Galehaven. Follow it to the flooded row.',
  hail:'Rain is free. Who put a price on the tide?'},
 {id:'mint',name:'The Clipped Crown',captain:'Mica',x:104,z:87,r:18,hp:90,pace:3.9,turn:-1,spoils:14,dye:'iris',tactic:'rake',
  record:'Paid the pilots in small change. Shards make too much noise under the windows.',
  hail:'Even a drowned king pays his crew.'},
 {id:'lead',name:'Quicksilver Run',captain:'Tern',x:-131,z:-158,r:20,hp:120,pace:5.4,turn:1,spoils:20,dye:'ice',tactic:'weave',
  record:'A man inside the mirror held up forty-seven fingers, ten at a time.',
  hail:'That mirror sees through wood. Show me the cargo.'},
 {id:'spark',name:'The Cinder Line',captain:'Soot',x:154,z:-186,r:21,hp:125,pace:5,turn:-1,spoils:21,dye:'lagoon',tactic:'rush',
  record:'Five missing barrels. Every one bore the seal of the lamp office.',
  hail:'Five hours of oil. Find me one drop on this ship.'}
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
 // A victory clears its own station. Keep adjacent interceptions
 // available immediately when a hunter selects another captain.
 if(p.catalog?.['corsair:'+patrol.id])cooldowns.delete(p)
 else cooldowns.set(p,{until:time+14,inside:patrol})
}
export function salvage(w,p,patrol){
 const key='corsair:'+patrol.id
 p.catalog??={}
 if(p.catalog[key])return
 p.catalog[key]=true
 p.inv.crystal=(p.inv.crystal||0)+patrol.spoils
 p.inv.timber=(p.inv.timber||0)+3
 const hook=p.catalog['case:finch']===true
 const scrap=hook?4:2
 p.inv.scrap=(p.inv.scrap||0)+scrap
 w.rewardCheckpoint=true
 const count=patrols.filter(a=>p.catalog['corsair:'+a.id]).length
 return '+'+patrol.spoils+' crystals · +3 timber · +'+scrap+' scrap'+(hook?' (Pilot’s Hook)':'')+' · '+count+'/'+patrols.length+' patrols'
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
 // Experienced captains briefly brace while changing tacks. They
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
 // Weavers switch tacks quickly. Rakers retreat into long firing lanes.
 // Rushers close to scatter range but give a longer warning on their guns.
 const weave=patrol.tactic==='weave',rake=patrol.tactic==='rake',rush=patrol.tactic==='rush'
 const turn=patrol.turn*(m.tacked?-1:1)*(Math.floor(m.elapsed/(weave?1.7:4))%2?-1:1)
 const far=rake?20:rush?8:14,near=rake?14:rush?4.5:7
 const yaw=bearing+turn*(range>far?.28:range<near?2.58:PI/2)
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
 const burst=!u.cooldown&&!rake&&(rush?range<12:watch?m.salvo%2===1:m.salvo%3===2)
 const delay=watch?.8:rush?1.28:rake?.86:1.04
 u.warning={x:hero.x,z:hero.z,burst,left:delay,delay}
}
