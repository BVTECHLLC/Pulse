import {test} from 'node:test'
import assert from 'node:assert/strict'
import {arenaAct,arenaLeave,arenaPeer,arenaSafe,arenaPersist,tickArena} from '../src/arena.js'
import {initFighter,initCombat,tickCombat} from '../src/combat.js'
function setup(total=2){
  const w={time:0,players:[],events:[]}
  initCombat(w)
  for(let i=0;i<total;i++){
    const p={id:i+1,name:'Adventurer '+i,job:'Knight',x:i,z:5,zone:'harbor',inv:{bomb:5,potion:3,crystal:123},
      companion:'Fox',mount:'stag',gear:3,level:12,hp:144,maxHp:206,auto:true,buff:45,mode:'farm',yaw:0}
    initFighter(p)
    w.players.push(p)
  }
  const ctx={get time(){return w.time},move:(p,x,z)=>{p.x+=x;p.z+=z},emit:e=>w.events.push(e),
    progress(){throw Error('A duel may not advance expedition goals')}}
  const act=(p,action,item)=>arenaAct(w,p,{type:'act',action,item},ctx)
  const run=n=>{
    for(let i=0;i<n;i++){
      w.time+=1/30
      tickCombat(w,1/30,ctx)
      tickArena(w,1/30,ctx)
    }
  }
  const [a,b]=w.players
  function start(){
    act(a,'arena','queue');act(b,'arena','queue')
    run(91);a.z=-1;b.z=-3
  }
  return {w,a,b,act,run,start}
}

test('Consent is explicit, paired once, and never extends to another player or another match',()=>{
  const {w,a,b,act,run}=setup(4)
  const [,,c,d]=w.players
  act(a,'arena','queue')
  assert.equal(a.arena.state,'queued')
  assert.equal(arenaSafe(a),true)
  assert.equal(b.zone,'harbor')
  act(a,'arena','queue')
  assert.equal(a.arena.state,'queued')
  for(const p of [b,c,d])act(p,'arena','queue')
  assert.equal(a.arena.state,'countdown')
  assert.equal(arenaPeer(w,a)[0].id,b.id)
  assert.equal(arenaPeer(w,d)[0].id,c.id)
  assert.equal(arenaPeer(w,c)[0].inv,undefined)
  act(a,'attack')
  assert.equal(a.attack,0)
  run(91)
  w.events.length=0
  a.z=-1;b.z=-3
  act(a,'attack',d.id)
  run(9)
  assert.ok(b.hp<b.maxHp)
  assert.equal(d.hp,d.maxHp)
  assert.ok(w.events.length>0&&w.events.every(e=>e.to===a.id||e.to===b.id))
})

test('Duel windup, parry, block, dodge, cooldowns and class powers are host controlled',()=>{
  const {a,b,act,run,start}=setup()
  start()
  for(let i=0;i<12;i++)act(a,'attack')
  assert.equal(b.hp,b.maxHp)
  run(5);act(b,'block');run(4)
  assert.equal(b.hp,b.maxHp)
  assert.equal(b.charge,25)
  assert.ok(a.stun>0)
  run(18)
  act(a,'attack');run(9)
  assert.ok(b.hp<b.maxHp&&b.hp>=b.maxHp-5)
  act(b,'unblock');run(11)
  const hp=b.hp
  act(a,'attack');run(3);act(b,'roll');run(10)
  assert.equal(b.hp,hp)
  assert.ok(b.cd.roll>0)
  a.z=-1;b.z=-3
  run(16)
  act(a,'skill');run(12)
  assert.ok(b.hp<hp)
  assert.ok(a.cd.skill>0)
  assert.match(act(a,'ultimate'),/100/)
})

test('Leaving the ring during a windup immediately protects the rim, restores HP and preserves gear',()=>{
  const {w,a,b,act,run,start}=setup()
  start()
  assert.equal(arenaSafe(a),false)
  const inventory={...a.inv}
  act(a,'potion');act(a,'bomb');act(a,'attack')
  b.x=14
  assert.equal(arenaSafe(b),true)
  run(10)
  assert.equal(a.arena.state,'result')
  assert.equal(a.hp,206)
  assert.equal(b.hp,206)
  assert.equal(arenaPeer(w,a).length,0)
  act(a,'arena','leave')
  assert.equal(a.zone,'harbor')
  assert.equal(a.arena,undefined)
  assert.equal(a.auto,true)
  assert.equal(a.companion,'Fox')
  assert.equal(a.mount,'stag')
  assert.equal(a.gear,3)
  assert.deepEqual(a.inv,inventory)
})

test('Arena saves return home. Disconnects and queue expiry revoke consent',()=>{
  const {w,a,b,act,run,start}=setup()
  start()
  const save=arenaPersist(a,{...a})
  assert.equal(save.zone,'harbor')
  assert.equal(save.hp,save.maxHp)
  assert.equal(save.arena,undefined)
  assert.equal(save.mode,'farm')
  arenaLeave(w,a)
  assert.equal(b.arena.state,'result')
  assert.match(b.arena.result,/disconnected/)
  assert.equal(b.hp,b.maxHp)
  act(b,'arena','queue')
  assert.equal(b.arena.state,'queued')
  b.arena.remaining=.05
  run(3)
  assert.equal(b.zone,'harbor')
  assert.equal(b.arena,undefined)
})

test('A solo player faces a moving, attacking practice opponent with no progression losses',()=>{
  const {w,a,act,run}=setup(1)
  act(a,'arena','train')
  assert.equal(w.players.length,1)
  assert.equal(a.arena.training,true)
  assert.equal(arenaPeer(w,a)[0].id,-1)
  run(180)
  assert.ok(a.hp<a.maxHp)
  assert.ok(arenaPeer(w,a)[0].z>-5)
  run(2200)
  assert.equal(a.arena.state,'result')
  assert.equal(a.hp,206)
  assert.equal(a.inv.crystal,123)
  act(a,'arena','train')
  assert.equal(a.arena.state,'countdown')
  act(a,'arena','leave')
  assert.equal(a.zone,'harbor')
  assert.equal(arenaPeer(w,a).length,0)
})

test('A knockout grants the correct result, restores both fighters and prevents post-match hits',()=>{
  const {a,b,act,run,start}=setup()
  start()
  for(let i=0;i<20&&b.arena.state==='fight';i++){
    b.z=-3
    act(a,'attack')
    run(18)
  }
  assert.equal(a.arena.result,'Victory')
  assert.equal(b.arena.result,'Defeat')
  assert.equal(a.hp,206)
  assert.equal(b.hp,206)
  act(a,'attack')
  run(10)
  assert.equal(b.hp,206)
})

test('The harbor queue rejects expeditions and never binds a player in another simulation',()=>{
  const one=setup(1), two=setup(1)
  one.a.zone='frost'
  one.act(one.a,'arena','queue')
  assert.equal(one.a.arena,undefined)
  one.a.zone='harbor'
  one.act(one.a,'arena','queue')
  two.act(two.a,'arena','queue')
  assert.equal(one.a.arena.state,'queued')
  assert.equal(two.a.arena.state,'queued')
  two.act(two.a,'arena','train')
  assert.equal(two.a.arena.training,true)
  assert.equal(arenaPeer(one.w,one.a).length,0)
})

test('All classes ignore gear, food and levels in PvP. A timer draw restores the original profiles',()=>{
  for(const job of ['Knight','Mage','Ranger','Rogue','Rogue_Hooded','Barbarian']){
    const {a,b,act,run,start}=setup()
    a.job=b.job=job
    b.level=1;b.gear=0;b.buff=0;b.maxHp=100
    start()
    assert.equal(a.maxHp,b.maxHp)
    act(a,'skill')
    act(b,'skill')
    run(12)
    assert.equal(a.hp,b.hp)
    assert.ok(a.hp<a.maxHp)
    assert.ok(b.cd.skill>0)
    run(2700)
    assert.equal(a.arena.result,'Draw')
    assert.equal(a.hp,206)
    assert.equal(b.hp,100)
  }
})

import {createWorld,join,leave,snapshot,command,tick,persist,drain} from '../src/sim.js'
import {intent,inView} from '../backend/protocol.mjs'

test('Shared host: two players, a third waiting, attempted forged damage, guarded hit and a disconnect',()=>{
  const w=createWorld()
  const players=[1,2,3].map(i=>join(w,i,null,{name:'Duelist'+i,job:'Knight'}))
  const [a,b,c]=players
  const act=(p,action,item)=>command(w,p.id,intent({type:'act',action,item}))
  const move=(p,dz=0)=>command(w,p.id,intent({type:'move',dx:0,dz}))
  const run=n=>{for(let i=0;i<n;i++)tick(w,1/30)}
  act(a,'arena','queue')
  assert.equal(snapshot(w,a.id).players.length,0)
  act(b,'arena','queue');act(c,'arena','queue')
  assert.deepEqual(snapshot(w,a.id).players.map(p=>p.id),[b.id])
  assert.deepEqual(snapshot(w,b.id).players.map(p=>p.id),[a.id])
  assert.deepEqual(snapshot(w,c.id).players,[])
  assert.equal(c.arena.state,'queued')
  assert.equal(persist(a).zone,'harbor')
  assert.equal(persist(a).arena,undefined)
  run(91)
  assert.equal(a.arena.state,'fight')
  const protectedInventory=structuredClone(a.inv)
  for(const illegal of ['mode','craft','boat','mount','potion','bomb','job','emote','ferry','market']){
    act(a,illegal,'Knight')
  }
  assert.deepEqual(a.inv,protectedInventory)
  assert.equal(a.zone,'arena')
  assert.equal(a.mode,'fight')
  move(a,-1);move(b,1);run(11);move(a);move(b)
  assert.ok(distanceInGame(a,b)<2.83)
  command(w,a.id,intent({type:'act',action:'attack',id:3,damage:100000,hp:0}))
  run(5);act(b,'block');run(5)
  assert.equal(b.charge,25)
  assert.equal(b.hp,b.maxHp)
  act(b,'unblock');run(20)
  act(a,'attack');run(12)
  assert.ok(b.hp<b.maxHp&&b.hp>b.maxHp-19)
  assert.equal(c.hp,c.maxHp)
  const fx=drain(w)
  assert.ok(fx.some(e=>e.type==='parry'&&inView(e,a)))
  assert.ok(fx.some(e=>e.type==='hit'&&inView(e,b)))
  assert.equal(fx.some(e=>e.type==='hit'&&inView(e,c)),false)
  leave(w,a.id)
  assert.equal(b.arena.state,'result')
  assert.equal(b.hp,b.maxHp)
  act(b,'arena','queue')
  assert.deepEqual(snapshot(w,b.id).players.map(p=>p.id),[c.id])
  act(b,'arena','leave')
  assert.equal(b.zone,'harbor')
  assert.equal(c.arena.state,'result')
  function distanceInGame(a,b){return Math.hypot(a.x-b.x,a.z-b.z)}
})

test('The integrated solo training bout reaches a real result and rematches on the same hero',()=>{
  const w=createWorld()
  const p=join(w,1,null,{name:'Solo'})
  const act=(action,item)=>command(w,1,{type:'act',action,item})
  const run=n=>{for(let i=0;i<n;i++)tick(w,1/30)}
  act('arena','train')
  run(93)
  assert.equal(snapshot(w,1).players[0].zone,'arena')
  assert.equal(snapshot(w,1).players[0].name,'Orra · Sparring guide')
  act('auto')
  run(1200)
  assert.equal(p.arena.state,'result')
  assert.ok(['Victory','Defeat','Draw'].includes(p.arena.result))
  act('arena','train')
  assert.equal(p.arena.state,'countdown')
  act('arena','leave')
  assert.equal(p.zone,'harbor')
  assert.equal(p.hp,p.maxHp)
})
