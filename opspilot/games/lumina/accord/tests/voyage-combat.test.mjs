import test from 'node:test'
import assert from 'node:assert/strict'
import {initCombat,initFighter,tickCombat,combatAct,covers,spawnDepth,warn} from '../src/combat.js'
import {tuning} from '../src/voyage.js'

function raid(kind='colossus',tier=1){
 const zone='deep-ember-'+tier
 const events=[],results=[],world={players:[],time:0}
 initCombat(world)
 world.enemies=[]
 world.props=[]
 spawnDepth(world,zone,[[kind,0,-29]],[],tier)
 const m=world.enemies[0]
 m.depth={stage:3}
 const p={id:1,job:'Knight',x:0,z:-27,zone,yaw:Math.PI,depth:m.depth,hp:240,maxHp:240,inv:{bomb:1},mode:'fight'}
 initFighter(p)
 world.players.push(p)
 const ctx={emit:e=>events.push(e),get time(){return world.time},
  boss:(player,boss,stats)=>results.push({id:player.id,name:boss.kind,...stats}),
  progress:()=>assert.fail('Guardian rewards must be handled by the physical chest'),
  move:(p,dx,dz)=>{p.x+=dx;p.z+=dz}}
 const act=a=>combatAct(world,p,a,ctx)
 function run(n){
  for(let i=0;i<n;i++){
   world.time+=1/30
   tickCombat(world,1/30,ctx)
  }
 }
 return {w:world,p,m,events,run,act,results}
}

test('Stamina is spent once per action, delayed regeneration is exact and exhausted inputs do nothing',()=>{
 const {p,run,act}=raid()
 p.stamina=28
 act('roll');act('roll')
 assert.equal(p.stamina,0)
 assert.equal(p.invuln,.32)
 run(16)
 assert.equal(p.stamina,0)
 run(1)
 assert.ok(p.stamina>0&&p.stamina<1)
 assert.match(act('heavy'),/stamina/)
 assert.equal(p.cd.heavy,0)
 run(18)
 assert.match(act('roll'),/stamina/)
 assert.equal(p.roll,0)
})

test('Parrying an actual cone restores stamina and cancels the remaining casts',()=>{
 const {p,m,w,run,act,events}=raid('colossus',4)
 p.stamina=30
 run(16)
 const cone=w.hazards.find(h=>h.shape==='cone')
 assert.ok(cone&&w.hazards.find(h=>h.kind==='volatile'))
 run(Math.ceil(cone.t*30)-4)
 const before=p.stamina
 act('block')
 run(6)
 assert.equal(m.state,'stagger')
 assert.ok(p.stamina>=before+20)
 assert.equal(p.hp,p.maxHp)
 assert.equal(w.hazards.length,0)
 assert.ok(events.some(e=>e.type==='parry'&&!e.dodge))
})

test('Second light can be cancelled into a critical breaker during a cast. Boss stats remain private and accurate',()=>{
 const {p,m,w,run,act,results,events}=raid()
 act('attack')
 run(14)
 assert.equal(m.state,'windup')
 act('attack')
 act('heavy')
 assert.equal(p.stamina,76)
 assert.equal(p.combo,0)
 assert.ok(events.some(e=>e.tag==='Critical'))
 assert.equal(m.state,'stagger')
 run(1)
 assert.equal(w.hazards.length,0)
 const power=m.maxHp-m.hp
 m.hp=1
 run(20)
 act('attack')
 run(10)
 assert.equal(results.length,1)
 assert.equal(results[0].damage,power+1)
 assert.equal(results[0].interrupts,1)
 assert.equal(results[0].hits,0)
 assert.ok(Number.isFinite(results[0].dps)&&results[0].dps>0)
 assert.equal(m.hp,0)
 run(30*55)
 assert.equal(m.hp,0)
})

test('Cone and lane include the warned direction, exclude the flanks and do not leak into pooled circles',()=>{
 const {w,p,m,run}=raid('yule')
 p.x=2;p.z=m.z
 run(15)
 const lane=w.hazards.find(h=>h.shape==='lane')
 assert.ok(lane)
 assert.ok(covers(lane,{x:p.x+5,z:p.z}))
 assert.ok(!covers(lane,{x:p.x,z:p.z+2}))
 const cone={shape:'cone',x:3,z:4,r:3,yaw:Math.PI/2,halfAngle:1}
 assert.ok(covers(cone,{x:5,z:4}))
 assert.ok(!covers(cone,{x:1,z:4}))
 assert.ok(!covers(cone,{x:7,z:4}))
 p.z+=2
 run(40)
 assert.equal(p.hp,p.maxHp)
 warn(w,p,'tide',p.x,p.z,1,1,12)
 const h=w.hazards.at(-1)
 assert.equal(h.shape,'circle')
 assert.equal(h.halfLength,0)
 assert.equal(h.halfAngle,0)
})

test('Cumulative tiers add behaviours. Armor falls to a heavy, regeneration stops while bleeding',()=>{
 const {p,m,run,act,events}=raid('oracle',5)
 assert.deepEqual(m.affixes,tuning.combat.affixes)
 act('attack')
 assert.equal(m.maxHp-m.hp,11)
 assert.ok(events.some(e=>e.tag==='Resist'))
 act('heavy')
 assert.ok(m.status.breach>0)
 run(28)
 act('attack')
 assert.equal(events.filter(e=>e.tag==='Resist').length,1)
 p.z=-11
 run(119)
 const hp=m.hp
 m.status.bleed=1.2
 run(30)
 assert.equal(m.hp,hp)
 run(20)
 assert.ok(m.hp>hp)
})

test('Chill conducts a shock, a bleeder primes a breaker and burning pulses have a bounded duration',()=>{
 const mage=raid('oracle')
 mage.p.job='Mage'
 mage.act('support')
 mage.act('skill')
 assert.ok(mage.m.status.chill&&mage.m.status.shock)
 mage.run(10)
 mage.act('attack')
 assert.ok(mage.events.some(e=>e.tag==='Discharge'))
 assert.ok(!mage.m.status.shock)
 const ranger=raid()
 ranger.p.job='Ranger'
 ranger.act('skill')
 ranger.act('heavy')
 assert.ok(ranger.events.some(e=>e.tag==='Bleed'))
 const barbarian=raid()
 barbarian.p.job='Barbarian'
 barbarian.act('skill')
 barbarian.run(110)
 assert.equal(barbarian.events.filter(e=>e.tag==='Burn').length,3)
 assert.ok(!barbarian.m.status.burn)
})

test('A closed rune gate blocks spells, auto attacks, bombs and proximity aggro in both directions',()=>{
 const {w,p,m,run,act,events}=raid()
 Object.assign(p,{x:0,z:-15,job:'Mage',auto:true})
 Object.assign(m,{z:-20,homeZ:-20})
 p.depth.stage=2
 act('cycle')
 assert.equal(p.target,null)
 assert.match(act('bomb'),/wall/)
 assert.equal(p.inv.bomb,1)
 assert.match(act('skill'),/range/)
 run(65)
 assert.equal(events.length,0)
 assert.equal(w.hazards.length,0)
 p.depth.stage=3
 run(32)
 assert.ok(m.hp<m.maxHp)
 assert.ok(w.hazards.length)
})

test('A braced deep boss finishes its warning through a second interrupt',()=>{
 const {m,w,p,run,act}=raid('oracle',5)
 p.job='Mage'
 run(15)
 act('heavy')
 assert.ok(m.poise>0)
 run(31)
 assert.equal(m.state,'windup')
 act('support')
 assert.equal(m.state,'windup')
 assert.ok(w.hazards.some(h=>h.mob===m.id&&!h.cancelled))
})

test('An abandoned chain reaction cannot complete a raid with no eligible traveler',()=>{
 const {m,w,p,run,act,results}=raid()
 act('attack')
 m.hp=1
 act('bomb')
 p.zone='harbor'
 run(25)
 assert.equal(m.hp,1)
 assert.equal(results.length,0)
 p.zone=m.zone
 act('attack')
 assert.equal(results.length,1)
})
