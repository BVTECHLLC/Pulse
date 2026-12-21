import {publicLook} from './appearance.js'
// Sunspire Arena. The host owns both consent and identities. Only the two matched
// controllers receive events, and no arena action touches a wallet or inventory.
import {abilities,initFighter} from './combat.js'

const {sin,cos,atan2,hypot,max,min,round}=Math
const worlds=new WeakMap(), saved=new WeakMap()
const ring=p=>Number.isFinite(p.x+p.z)&&hypot(p.x,p.z+2)<=13
const distance=(a,b)=>hypot(b.x-a.x,b.z-a.z)
const facing=(a,b)=>atan2(b.x-a.x,b.z-a.z)
const inside=p=>p.zone==='arena'&&ring(p)&&!p.travel
const reach=p=>p.job==='Ranger'?6.7:p.job==='Mage'?5.6:p.job==='Rogue_Hooded'?4.1:2.83
const slots=['skill','support','ultimate']
// A short-lived PvP ward and reduced healing keep the duel clock
// meaningful. Higher melee damage pays for closing the gap.
const powers={Knight:[17,0,30],Mage:[24,18,40],Barbarian:[22,17,35],Ranger:[18,0,29],Rogue:[22,18,43],Rogue_Hooded:[21,17,37]}
const weapon={Knight:[11,13,17],Mage:[11,14,18],Barbarian:[12,15,19],Ranger:[10,13,17],Rogue:[12,15,19],Rogue_Hooded:[11,14,18]}
const cost=(p,n)=>{p.stamina=max(0,p.stamina-n);p.staminaDelay=.55}
const protectedFields=['maxHp','auto','charge','companion','mount','buff','x','z','mode','yaw','zone']
function data(w){
  if(!worlds.has(w))worlds.set(w,{waiting:[],matches:new Set(),pair:new Map()})
  return worlds.get(w)
}
function remember(p){
  saved.set(p,Object.fromEntries(protectedFields.map(k=>[k,p[k]])))
}
function lobby(p){
  initFighter(p)
  Object.assign(p,{zone:'arena',x:0,z:18,yaw:Math.PI,dx:0,dz:0,sprint:false,moving:false,travel:null,
    fishing:null,dead:0,mode:'fight',auto:false,companion:'',mount:'',hp:p.maxHp,stun:0})
}
function restore(p){
  const original=saved.get(p)
  if(!original)return
  initFighter(p)
  Object.assign(p,original,{hp:original.maxHp,dx:0,dz:0,sprint:false,moving:false,travel:null,fishing:null,dead:0})
  delete p.arena
  delete p.stun
  saved.delete(p)
}
// Checkpoints and disconnect saves always resolve to the pre-match hero.
// The match itself is intentionally ephemeral, including a training partner.
export function arenaPersist(p,out){
  const original=saved.get(p)
  if(original){
    Object.assign(out,original,{hp:original.maxHp})
    delete out.charge
    delete out.yaw
  }else if(out.zone==='arena'){
    Object.assign(out,{zone:'harbor',x:0,z:5,mode:'farm',hp:out.maxHp})
  }
  delete out.arena
  delete out.stun
  return out
}
export const arenaSafe=p=>p.arena?.state!=='fight'||!inside(p)
const other=(m,p)=>m.a===p?m.b:m.a
function members(m,fn){
  fn(m.a)
  if(!m.training)fn(m.b)
}
function event(m,at,type,extra={}){
  members(m,p=>m.world.events.push({zone:'arena',to:p.id,x:at.x,z:at.z,who:at.id,type,...extra}))
}
function say(w,p,msg){w.events.push({type:'notice',to:p.id,msg})}
export function arenaPeer(w,p){
  const m=data(w).pair.get(p)
  if(!m)return []
  const {id,name,job,x,z,yaw,hp,maxHp,mode,level,moving,roll,attack,block,shield,hit,gear,attire,outfit,look}=other(m,p)
  return [{id,name,job,x,z,yaw,hp,maxHp,mode,level,moving,roll,attack,block,shield,hit,gear,attire,outfit,look:publicLook(look),zone:'arena'}]
}
function finish(m,winner,reason){
  const d=data(m.world)
  if(!d.matches.delete(m))return
  members(m,p=>{
    d.pair.delete(p)
    const base=saved.get(p)
    if(base)p.maxHp=base.maxHp
    const result=winner?(winner===p?'Victory':'Defeat'):reason||'Draw'
    lobby(p)
    p.arena={...p.arena,state:'result',remaining:0,result}
    say(m.world,p,result+' · Health restored. Your pack is safe.')
  })
}
function removeQueue(w,p){
  const list=data(w).waiting, i=list.indexOf(p)
  if(i!==-1)list.splice(i,1)
}
export function arenaLeave(w,p,reason='Opponent disconnected'){
  if(!p)return
  removeQueue(w,p)
  const m=data(w).pair.get(p)
  if(m)finish(m,null,reason)
  restore(p)
}
function start(w,a,b){
  const training=!b
  b ||= {name:'Orra · Sparring guide',id:-1,job:'Knight',gear:0,level:1,outfit:'',maxHp:140}
  const m={world:w,a,b,training,remaining:3,state:'countdown',pending:new Map(),buffer:new Map(),think:.5,turn:0}
  const d=data(w)
  d.matches.add(m)
  members(m,p=>d.pair.set(p,m))
  for(const p of [a,b]){
    const rival=other(m,p)
    // Use fixed class profiles, independent of levels, food and equipment.
    p.maxHp=p.job==='Knight'?212:204
    lobby(p)
    p.z=p===a?1:-5
    p.yaw=p===a?Math.PI:0
    p.target=rival.id
    p.arena={state:'countdown',training,opponent:rival.name,remaining:3,result:''}
  }
  event(m,a,'draw')
}
function enroll(w,p,item){
  if(item==='leave'){
    if(p.zone!=='arena')return
    arenaLeave(w,p,'Opponent withdrew')
    return 'Returned to Lumina Harbor.'
  }
  if(item!=='train'&&item!=='queue')return
  if(p.zone==='arena'){
    if(!['queued','result'].includes(p.arena?.state))return 'Leave the current bout first.'
    if(p.arena.state==='queued'&&item==='queue')return 'Already looking for a challenger.'
    removeQueue(w,p)
  }else{
    if(p.zone!=='harbor'||p.travel||p.hp<=0)return 'Join Sunspire Arena from Lumina Harbor.'
    remember(p)
  }
  lobby(p)
  if(item==='train'){start(w,p);return}
  const waiting=data(w).waiting
  while(waiting.length){
    const q=waiting.shift()
    if(q!==p&&q.id!==p.id&&q.zone==='arena'&&q.arena?.state==='queued'&&w.players.includes(q)){
      start(w,q,p)
      return
    }
  }
  waiting.push(p)
  p.arena={state:'queued',training:false,opponent:'',result:'',remaining:120}
  return 'Waiting for another player who has opted in.'
}
const charge=(p,n)=>{p.charge=min(100,p.charge+n)}
function heal(m,p,power){
  const amount=min(power,p.maxHp-p.hp)
  if(amount>0){p.hp+=amount;event(m,p,'heal',{amount})}
}
function strike(m,p,action){
  const q=other(m,p)
  if(!inside(q)||!inside(p)||m.state!=='fight'||p.hp<=0||q.hp<=0)return
  if(action==='unblock'){p.block=false;p.parry=0;return}
  if(action==='cycle'||action==='reverse'){p.target=q.id;return}
  if(action==='auto'){p.auto=!p.auto;return 'Auto-strike '+(p.auto?'on':'off')}
  if(action==='bomb'||action==='potion')return 'Duels use class abilities only. No consumables.'
  if(p.stun>0||p.roll>0||p.cd[action]>0)return
  if(action==='block'){
    if(!p.block&&p.stamina<12)return 'Recover stamina to guard.'
    if(!p.block&&!p.parryCD){p.parry=.205;p.parryCD=.74}
    m.pending.delete(p)
    m.buffer.delete(p)
    p.attack=0
    p.block=true
    return
  }
  if(action==='roll'){
    if(p.stamina<28)return 'Recover stamina to dodge.'
    cost(p,28)
    p.rollYaw=hypot(p.dx||0,p.dz||0)>.01?atan2(p.dx||0,p.dz||0):facing(q,p)
    p.roll=.4;p.invuln=.34;p.cd.roll=1.16;p.attack=0;p.block=false;p.parry=0
    m.pending.delete(p)
    m.buffer.delete(p)
    event(m,p,'roll',{yaw:p.rollYaw})
    return
  }
  const slot=slots.indexOf(action)
  if(action!=='attack'&&slot<0)return
  if(p.block)return
  const spell=abilities(p.job)[slot]
  const range=spell?.range??reach(p)
  if(spell?.damage!==0&&distance(p,q)>range)return 'Opponent out of range.'
  if(action==='ultimate'&&p.charge<100)return 'Build 100 charge first.'
  // Buffer one deliberate spell during a basic swing. Auto-strike must
  // never steal a ready frame from a touch or keyboard skill.
  if(p.cd.attack>0||m.pending.has(p)){
    if(spell)m.buffer.set(p,action)
    return
  }
  p.yaw=facing(p,q)
  p.attack=.37
  p.cd.attack=spell?.62:.54
  if(spell){
    p.cd[action]=spell.cooldown
    if(action==='ultimate')p.charge=0
    event(m,p,'skill',{element:spell.element,r:spell.radius})
    if(spell.shield)p.shield=max(p.shield,spell.shield*.5)
    if(spell.heal)heal(m,p,Math.ceil(spell.heal*.4))
    if(!spell.damage)return
  }else{
    const e={yaw:p.yaw,combo:p.combo%3+1}
    if(reach(p)>4)Object.assign(e,{bolt:p.job==='Ranger'?'bolt':'star',tx:q.x,tz:q.z,ty:1.1})
    event(m,p,'attack',e)
  }
  // Contact follows a visible windup. Recheck the ring, opponent and range
  // at impact so a dodge, parry or withdrawal can defeat an incoming blow.
  m.pending.set(p,{slot,range,t:spell?.31:.235,spell})
}
function resolve(m,p,s,renew){
  const q=other(m,p)
  if(!inside(p)||!inside(q)||q.invuln>0||distance(p,q)>s.range+.18)return
  if(q.block&&q.parry>0){
    q.parry=0
    charge(q,25)
    q.stamina=min(100,q.stamina+18)
    p.stun=.55;p.combo=0;p.attack=0;p.block=false
    event(m,q,'parry',{yaw:q.yaw})
    return
  }
  const spell=s.spell
  const combo=p.combo%3+1
  let damage=spell?powers[p.job][s.slot]:weapon[p.job][combo-1]
  if(spell?.finisher)damage+=4*p.combo+(q.hp/q.maxHp<.35?7:0)
  if(!spell){p.combo=combo;p.comboWindow=1.9}
  if(spell?.finisher)p.combo=0
  if(spell?.build){p.combo=min(3,p.combo+spell.build);p.comboWindow=4}
  if(s.slot!==2)charge(p,spell?16:12)
  if(!spell&&p.job==='Ranger')renew.push(p)
  if(q.block)event(m,q,'block',{yaw:q.yaw})
  const amount=min(q.hp,max(1,round(damage*(q.block?.32:1)*(q.shield>0?.65:1))))
  if(q.block){cost(q,16);if(!q.stamina)q.block=false}
  q.hp-=amount
  q.hit=.17
  if(!q.block&&(!spell&&combo===3||s.slot===2)){
    const dir=facing(p,q)
    q.vx=sin(dir)*6;q.vz=cos(dir)*6
  }
  if(spell?.interrupt&&!q.block)q.stun=.26
  event(m,q,'hit',{amount,ally:true,heavy:amount>=18})
}
export function arenaAct(w,p,msg,ctx){
  if(!p||!w.players.includes(p)||p.travel||p.hp<=0)return
  if(msg.action==='arena')return enroll(w,p,msg.item)
  if(p.zone!=='arena')return
  const m=data(w).pair.get(p)
  if(!m||m.state!=='fight')return
  if(msg.action==='block'&&!p.block)p.input=w.time
  return strike(m,p,msg.action)
}
function guide(m,dt){
  const p=m.b,q=m.a,d=distance(p,q)
  p.yaw=facing(p,q)
  p.moving=!p.stun&&!p.block&&!p.roll&&d>2.1
  if(p.moving){
    const v=dt*3.15
    p.x+=sin(p.yaw)*v
    p.z+=cos(p.yaw)*v
  }
  m.think-=dt
  if(m.think>0)return
  p.block=false
  m.think=.7
  if(d>3.5)return
  m.turn++
  if(m.turn%6===0){strike(m,p,'block');m.think=.44}
  else if(m.turn%5===0)strike(m,p,'roll')
  else strike(m,p,m.turn%4===0?'skill':'attack')
}
function advance(m,dt,ctx){
  const {a,b}=m
  if(!inside(a)||!inside(b)){finish(m,null,'Left the ring');return}
  m.remaining=max(0,m.remaining-dt)
  if(m.state==='countdown'&&m.remaining<1e-6){
    m.state='fight';m.remaining=90
    event(m,a,'quest')
  }
  for(const p of [a,b]){
    p.arena.remaining=m.remaining
    p.arena.state=m.state
    if(m.state==='countdown'){
      p.x=0;p.z=p===a?1:-5;p.dx=p.dz=0;p.moving=false
      continue
    }
    for(const k of ['stun','parry','parryCD','comboWindow','shield','attack','invuln','hit','roll'])p[k]=max(0,p[k]-dt)
    for(const k in p.cd)p.cd[k]=max(0,p.cd[k]-dt)
    if(!p.comboWindow)p.combo=0
    if(p.stun>0)p.block=false
    p.staminaDelay=max(0,p.staminaDelay-dt)
    if(p.block){
      cost(p,dt*8)
      if(!p.stamina)p.block=false
    }else if(!p.staminaDelay)p.stamina=min(100,p.stamina+20*dt)
    if(!p.roll)p.yaw=facing(p,other(m,p))
    const speed=p.roll?10.4:0
    if(speed||hypot(p.vx,p.vz)>.02){
      ctx.move(p,dt*(speed*sin(p.rollYaw)+p.vx),dt*(speed*cos(p.rollYaw)+p.vz))
      p.vx*=Math.exp(-dt*10);p.vz*=Math.exp(-dt*10)
    }
    if(m.buffer.has(p)&&!p.cd.attack&&!p.stun){
      const action=m.buffer.get(p)
      m.buffer.delete(p)
      strike(m,p,action)
    }
    if(p.auto&&distance(p,other(m,p))<=reach(p))strike(m,p,'attack')
  }
  if(m.state!=='fight')return
  if(m.training)guide(m,dt)
  if(!inside(a)||!inside(b)){finish(m,null,'Left the ring');return}
  // Gather same-frame impacts before resolving them. An interrupt landing
  // alongside another strike cannot win solely because its player joined first.
  const ready=[]
  for(const [p,s] of m.pending){
    s.t-=dt
    if(s.t>1e-6)continue
    m.pending.delete(p)
    if(!p.stun)ready.push([p,s])
  }
  const renew=[]
  for(const [p,s] of ready)resolve(m,p,s,renew)
  // Regeneration follows both impacts, so simultaneous ranger shots cannot
  // give the second processed player a free heal or revive a knockout.
  for(const p of renew)if(p.hp>0)heal(m,p,1)
  if(!a.hp||!b.hp||m.remaining<1e-6){
    const difference=a.hp/a.maxHp-b.hp/b.maxHp
    finish(m,difference===0?null:difference>0?a:b)
  }
}
export function tickArena(w,dt,ctx){
  const d=worlds.get(w)
  if(!d)return
  for(const p of [...d.waiting]){
    if(!w.players.includes(p)||p.zone!=='arena'){arenaLeave(w,p);continue}
    if((p.arena.remaining-=dt)<=0){
      arenaLeave(w,p)
      say(w,p,'No challenger yet. Try training or join the queue again.')
    }
  }
  for(const m of d.matches){
    if(!w.players.includes(m.a)||!m.training&&!w.players.includes(m.b)){
      arenaLeave(w,!w.players.includes(m.a)?m.a:m.b);continue
    }
    advance(m,dt,ctx)
  }
}
