// Challenges take place in the current scene. World HP, position, inventory
// and auto-attack settings never serve as match currency or match rewards.
import {sameEstate} from './estate.js'
import {isOpenSea} from './sea.js'
import {valid} from './navigation.js'
import {depthFree} from './depth-plan.js'
import {fleetStats} from './fleet.js'

const {sin,cos,hypot,atan2,min,max,PI}=Math
const worlds=new WeakMap(),origins=new WeakMap()
const distance=(a,b)=>hypot(b.x-a.x,b.z-a.z)
const facing=(a,b)=>atan2(b.x-a.x,b.z-a.z)
const opponent=(m,p)=>p===m.a?m.b:m.a
const alive=p=>p&&p.hp>0&&!p.travel&&p.zone!=='arena'
const available=p=>alive(p)&&!p.duel
const notice=(w,p,msg)=>w.events.push({type:'notice',to:p.id,msg})
function state(w){
 if(!worlds.has(w))worlds.set(w,{pending:new Map(),next:new WeakMap(),matches:new Set(),pair:new Map(),token:0,serial:0,board:[]})
 return worlds.get(w)
}
const total=n=>Number.isSafeInteger(n)&&n>0?n:0
function rank(w,{id,name,sea,land,sinks}){
 if(!sea&&!land&&!sinks)return
 const d=state(w)
 name=String(name||'Traveler').normalize('NFKC').replace(/[^\p{L}\p{N} _'’-]/gu,'').trim().slice(0,18)
 d.board=d.board.filter(r=>r.id!==id)
 d.board.push({id,name,sea:total(sea),land:total(land),sinks:total(sinks)})
 d.board.sort((a,b)=>b.sea-a.sea||b.land-a.land||b.sinks-a.sinks||a.id-b.id)
 d.board.length=min(10,d.board.length)
}
export function seedDuelBoard(w,rows){for(const row of rows)rank(w,row)}
export function initDuels(w,p){
 delete p.duel
 const s=p.duelStats
 p.duelStats={sea:total(s?.sea),land:total(s?.land),sinks:total(s?.sinks),losses:total(s?.losses)}
 rank(w,{id:p.id,name:p.name,...p.duelStats})
}
export function duelPersist(p,saved){
 const origin=origins.get(p)
 if(origin)Object.assign(saved,origin)
 delete saved.duel
}
function emit(m,p,type,extra={}){
 for(const to of m.humans)m.w.events.push({type,zone:m.zone,x:p.x,z:p.z,who:p.id,to:to.id,...extra})
}
function clear(d,i){
 if(!i)return
 d.pending.delete(i.a)
 d.pending.delete(i.b)
}
function current(w,i){
 return i&&i.expires>w.time&&sameEstate(w,i.a,i.b)&&[i.a,i.b].every(p=>w.players.includes(p)&&available(p)&&p.zone===i.zone)
}
export function duelView(w,p,players){
 const d=state(w),i=d.pending.get(p),m=d.pair.get(p)
 const result={duelBoard:d.board.map(({name,sea,land,sinks})=>({name,sea,land,sinks}))}
 if(current(w,i))result.challenge={token:i.token,incoming:p===i.b,opponent:opponent(i,p).name,
    naval:i.zone==='sea',mode:i.mode,expires:i.expires}
 // Only the two participants see cannons, damage, AI or challenge state.
 for(const q of players){
   const peer=w.players.find(r=>r.id===q.id)
   if(peer?.duel)q.busy=true
   if(m&&opponent(m,p)===peer){q.duel=peer.duel;q.hit=peer.hit}
 }
 if(m?.training)players.push(m.b)
 if(m?.naval)result.duelShots=m.shots.map(({id,who,x,y,z,vx,vz})=>({id,who,x,y,z,vx,vz}))
 return result
}

// Check coastline clearance along the whole launch lane, so the two hulls
// never spawn inside a pier or on opposite sides of an island.
function berth(p){
 for(const radius of [13,9,6,4.5])for(let i=0;i<32;i++){
   const yaw=p.yaw+i*PI/16
   for(let r=.5;r<=radius;r+=.5){
     const x=p.x+r*sin(yaw),z=p.z+r*cos(yaw)
     if(!isOpenSea(x,z))break
     if(r===radius)return {x,z}
   }
 }
}
function reset(m){
 for(const [i,p] of m.pair.entries()){
   m.stop(p)
   Object.assign(p,m.spawn[i],{hit:0})
   const u=p.duel
   Object.assign(u,{state:'countdown',roundResult:'',final:false,hp:u.maxHp,remaining:2.5,reload:0,cooldown:0,braceCD:0,guard:0})
 }
 for(const p of m.pair)p.duel.aim=p.yaw=facing(p,opponent(m,p))
 m.shots=[]
 m.think=1.1
 m.elapsed=0
 m.phase='countdown'
 m.remaining=2.5
 emit(m,m.a,'draw')
}
// Quick play uses identical fittings. In a series the harbor loans
// equipment to keep opponents within one tier. A loan never enters a save.
export function battleFittings(p,q,mode,training){
 if(training)return p.id===-1?{armor:0,cannon:0}:fleetStats(p)
 if(mode==='quick')return {armor:0,cannon:0}
 const own=fleetStats(p),other=fleetStats(q)
 return {armor:max(own.armor,other.armor-1),cannon:max(own.cannon,other.cannon-1)}
}
function begin(w,a,b,mode,stop){
 const naval=a.zone==='sea',training=!b,d=state(w)
 if(training){
   if(!naval)return 'Launch your boat to practice gunnery.'
   b={name:'Captain Mallow',id:-1,zone:'sea',x:a.x,z:a.z,job:'Knight',mode:'farm',level:1,hp:100,maxHp:100,yaw:0,fleet:{skin:'kitten',dye:'iris',armor:0,cannon:0}}
 }
 const second=naval&&(training||distance(a,b)<5||distance(a,b)>30)?berth(a):{x:b.x,z:b.z}
 if(!second)return 'Sail into clear water to line up both ships.'
 const m={w,a,b,stop,training,naval,pair:[a,b],humans:training?[a]:[a,b],zone:a.zone,
    spawn:[{x:a.x,z:a.z},second],shots:[],round:1,sinks:new Map([[a,0],[b,0]])}
 for(const p of m.pair){
   const q=opponent(m,p),fit=naval?battleFittings(p,q,mode,training):null
   const maxHp=naval?100+10*fit.armor:100
   origins.set(p,{x:p.x,z:p.z,mount:p.mount,mode:p.mode})
   p.mount=''
   p.duel={naval,mode,training,fit,opponent:q.name,rival:q.id,maxHp,wins:0,losses:0,
      goal:mode==='quick'?1:2,result:''}
   d.pair.set(p,m)
 }
 d.matches.add(m)
 reset(m)
}
function release(m){
 const d=state(m.w)
 if(!d.matches.delete(m))return
 for(const p of m.pair){
   d.pair.delete(p)
   m.stop(p)
   if(p.zone===m.zone&&!p.travel)Object.assign(p,origins.get(p))
   if(p.zone==='harbor'&&!p.harborFight)p.mode='farm'
   origins.delete(p)
   delete p.duel
   p.hit=0
 }
}
export function duelLeave(w,p){
 const d=worlds.get(w)
 if(!d||!p)return
 const i=d.pending.get(p)
 if(i){clear(d,i);notice(w,opponent(i,p),'Challenge cancelled.')}
 const m=d.pair.get(p)
 if(!m)return
 if(!m.training){
   const q=opponent(m,p)
   const result=!m.winner?'Draw':q===m.winner?'Victory':'Defeat'
   notice(w,q,m.scored?result+' · Match complete.':'Opponent disconnected · No result.')
 }
 release(m)
}
function respond(w,p,{id,item},stop){
 const d=state(w),i=d.pending.get(p)
 if(item==='cancel'&&i?.a===p&&i.token===id){clear(d,i);return 'Challenge cancelled.'}
 if(item==='yes'||item==='no'){
   if(i?.b!==p||i.token!==id||!current(w,i))return 'That invitation is no longer open.'
   clear(d,i)
   if(item==='no'){notice(w,i.a,p.name+' declined.');return 'Challenge declined.'}
   return begin(w,i.a,p,i.mode,stop)
 }
 if(i)return 'Finish the open invitation first.'
 if(!available(p))return
 if(item==='train')return begin(w,p,null,'series',stop)
 if(item!=='quick'&&item!=='series')return
 const q=w.players.find(r=>r.id===id)
 if(!available(q)||q===p||q.zone!==p.zone||!sameEstate(w,p,q)||d.pending.has(q))return 'Meet a free rival in your area.'
 if((d.next.get(p)||0)>w.time)return 'Give your rivals a moment before asking again.'
 const offer={a:p,b:q,token:++d.token,zone:p.zone,mode:item,expires:w.time+25}
 d.pending.set(p,offer)
 d.pending.set(q,offer)
 d.next.set(p,w.time+12)
 return 'Challenge sent · 25 seconds to accept.'
}
function damage(m,p,n){
 const u=p.duel
 if(u.guard>0){n=Math.ceil(n*.25);emit(m,p,'block',{yaw:p.yaw})}
 const amount=min(n,u.hp)
 u.hp-=amount
 p.hit=.18
 if(amount)emit(m,p,'hit',{amount,ally:true,heavy:amount>=22})
}
function shoot(m,p,burst,msg){
 const u=p.duel,q=opponent(m,p)
 // Aim is a bearing sampled once, never a homing target.
 const yaw=Number.isFinite(msg.x)&&Number.isFinite(msg.z)?facing(p,msg):facing(p,q)
 const tier=u.fit.cannon
 u.aim=yaw
 u.reload=1.2
 if(burst)u.cooldown=4
 for(const offset of burst?[-.17,0,.17]:[0]){
   m.shots.push({id:++state(m.w).serial,who:p.id,x:p.x,y:.8,z:p.z,age:0,
     vx:28*sin(yaw+offset),vz:28*cos(yaw+offset),power:burst?12+tier:25+tier*3})
 }
 emit(m,p,'broadside',{yaw,burst})
}
function clearPath(p,q,range){
 const n=Math.ceil(distance(p,q)*4)
 if(distance(p,q)>range)return false
 for(let i=1;i<n;i++){
   const x=p.x+(q.x-p.x)*i/n,z=p.z+(q.z-p.z)*i/n
   if(!valid(p.zone,x,z)||!depthFree(p,x,z))return false
 }
 return true
}
function slash(m,p,burst){
 const u=p.duel,q=opponent(m,p)
 const ranged=p.job==='Ranger'||p.job==='Mage',range=ranged?6.5:burst?4.1:3.3
 if(!clearPath(p,q,range))return 'Move closer with a clear line of attack.'
 u.aim=p.yaw=facing(p,q)
 u.reload=burst?1.05:ranged?.76:.65
 if(burst)u.cooldown=4
 p.attack=.42
 const fx={yaw:p.yaw,combo:burst?3:1}
 if(ranged)Object.assign(fx,{bolt:p.job==='Ranger'?'bolt':'star',tx:q.x,tz:q.z,ty:1.1})
 emit(m,p,'attack',fx)
 if(burst)emit(m,p,'skill',{element:'storm',r:range})
 m.shots.push({who:p.id,delay:burst?.32:.18,range:range+.35,power:burst?34:ranged?20:21})
}
export function duelAct(w,p,msg,stop){
 const m=state(w).pair.get(p)
 if(!m)return respond(w,p,msg,stop)
 const item=msg.action==='duel'?msg.item:msg.action
 if(item==='leave'){
   if(!m.training){
     const q=opponent(m,p)
     const result=!m.winner?'Draw':q===m.winner?'Victory':'Defeat'
     notice(w,q,m.scored?result+' · Match complete.':'Opponent withdrew · No result.')
   }
   release(m)
   return 'Back to your voyage.'
 }
 if(m.phase!=='fight')return
 const u=p.duel
 if(['guard','block','roll','support'].includes(item)){
   if(u.braceCD>0)return
   u.guard=.85;u.braceCD=3
   if(!m.naval)p.block=true
   emit(m,p,'block',{yaw:p.yaw})
   return
 }
 const burst=['burst','heavy','skill','ultimate'].includes(item)
 if(!burst&&!['fire','attack'].includes(item)||u.reload>0||burst&&u.cooldown>0)return
 return m.naval?shoot(m,p,burst,msg):slash(m,p,burst)
}
function flight(m,s,p,q,dt){
 if(!m.naval){
   s.delay-=dt
   if(s.delay>0)return true
   if(clearPath(p,q,s.range))damage(m,q,s.power)
   return false
 }
 // Sweep the shell in small increments against skiff, shoals and piers.
 const steps=Math.ceil(dt*28/.28)
 for(let i=0;i<steps;i++){
   s.age+=dt/steps
   s.x+=s.vx*dt/steps;s.z+=s.vz*dt/steps
   const t=min(1,s.age/1.5)
   s.y=.8*(1-t)+8*t*(1-t)
   const miss=t===1||!isOpenSea(s.x,s.z)
   if(!miss&&distance(s,q)>1.66)continue
   if(!miss)damage(m,q,s.power)
   emit(m,p,'splash',{x:s.x,z:s.z,impact:!miss})
   return false
 }
 return true
}
function guide(m,dt){
 const p=m.b,q=m.a,d=distance(p,q),angle=facing(p,q)
 const course=angle+(d>15?.28:d<6?2.36:PI/2)*Math.sign(cos(m.elapsed*.72))
 const x=p.x+dt*3.1*sin(course),z=p.z+dt*3.1*cos(course)
 p.moving=isOpenSea(x,z)
 if(p.moving){p.x=x;p.z=z;p.yaw=course}
 m.think-=dt
 if(m.think<=0&&d<35){
   const salvo=Math.floor(m.elapsed/2)
   m.think=2
   shoot(m,p,salvo%4===3,{x:q.x+1.8*sin(salvo*2.7),z:q.z+1.8*cos(salvo*2.7)})
 }
}
function phase(m,name,remaining){
 m.phase=name
 m.remaining=remaining
 for(const p of m.pair){
   p.duel.state=name
   p.duel.remaining=remaining
   m.stop(p)
 }
}
function roundEnd(m){
 const {a,b}=m
 const diff=a.duel.hp/a.duel.maxHp-b.duel.hp/b.duel.maxHp
 const winner=diff===0?null:diff>0?a:b
 if(winner){winner.duel.wins++;opponent(m,winner).duel.losses++}
 for(const p of m.pair)if(m.naval&&p.duel.hp===0){
   const q=opponent(m,p)
   m.sinks.set(q,m.sinks.get(q)+1)
   emit(m,p,'founder')
 }
 m.shots=[]
 // Commit wins on the decisive hit. A disconnect during the sinking
 // animation cannot roll back either record or create an extra credit.
 if(max(a.duel.wins,b.duel.wins)>=a.duel.goal||m.round>=a.duel.goal*2-1)score(m)
 phase(m,'respawn',2.3)
 for(const p of m.pair){
   p.duel.roundResult=!winner?'Draw':winner===p?'Victory':'Defeat'
   p.duel.final=!!m.scored
   if(m.training&&p===m.b)continue
   const msg=!winner?'Draw':winner===p?'Round won':'Round lost'
   notice(m.w,p,msg+' · '+p.duel.wins+' – '+p.duel.losses)
 }
}
function score(m){
 const {a,b}=m
 m.scored=true
 m.winner=a.duel.wins===b.duel.wins?null:a.duel.wins>b.duel.wins?a:b
 if(m.training||!m.winner)return
 for(const p of m.pair){
   const stats=p.duelStats
   if(m.winner===p)stats[m.naval?'sea':'land']++
   else stats.losses++
   stats.sinks+=m.sinks.get(p)
   rank(m.w,{id:p.id,name:p.name,...stats})
 }
 m.w.duelCheckpoint=true
}
function finish(m){
 phase(m,'result',4)
 for(const p of m.pair){
   p.duel.result=!m.winner?'Draw':m.winner===p?'Victory':'Defeat'
   p.duel.hp=p.duel.maxHp
 }
 if(m.winner)emit(m,m.winner,'quest')
}
function step(m,dt){
 const {a,b}=m
 if(!m.humans.every(p=>alive(p)&&p.zone===m.zone&&m.w.players.includes(p)))return release(m)
 m.remaining=max(0,m.remaining-dt)
 for(const p of m.pair)p.duel.remaining=m.remaining
 if(m.phase!=='fight'){
   if(m.remaining>1e-6)return
   if(m.phase==='result')return release(m)
   if(m.phase==='respawn'){
     if(m.scored)return finish(m)
     m.round++
     return reset(m)
   }
   phase(m,'fight',90)
 }
 m.elapsed+=dt
 for(const p of m.pair){
   const u=p.duel
   for(const k of ['reload','cooldown','guard','braceCD'])u[k]=max(0,u[k]-dt)
   p.attack=max(0,p.attack-dt)
   p.hit=max(0,p.hit-dt)
   if(!u.guard)p.block=false
 }
 if(m.training)guide(m,dt)
 // Resolve all simultaneous shots before deciding the winner.
 m.shots=m.shots.filter(s=>s.who===a.id?flight(m,s,a,b,dt):flight(m,s,b,a,dt))
 if(!a.duel.hp||!b.duel.hp||m.remaining<1e-6)roundEnd(m)
}
export function tickDuels(w,dt){
 const d=worlds.get(w)
 if(!d)return
 for(const i of d.pending.values())if(!current(w,i))clear(d,i)
 for(const m of d.matches)step(m,dt)
}
