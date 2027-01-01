import test from 'node:test'
import assert from 'node:assert/strict'
import {combatAct,initCombat,initFighter,spellActions,spellbook,tickCombat} from '../src/combat.js'
import {jobs,join,createWorld,persist,command,tick} from '../src/sim.js'
import {intent} from '../backend/protocol.mjs'

function field(kind='colossus'){
  const w={players:[],events:[],time:0}
  initCombat(w)
  const m=w.enemies.find(e=>e.kind===kind)
  w.enemies=[m]
  w.props=[]
  w.storms={}
  const add=()=>{
    const p={id:w.players.length+1,job:'Ranger',zone:m.zone,x:m.x,z:m.z+3,hp:100,maxHp:100,
      yaw:Math.PI,mode:'fight',level:1,inv:{bomb:1}}
    initFighter(p)
    w.players.push(p)
    return p
  }
  const p=add()
  const ctx={get time(){return w.time},emit:e=>w.events.push(e),progress(){},
    move(q,x,z){q.x+=x;q.z+=z}}
  const act=(action,id)=>combatAct(w,p,action,ctx,id)
  const step=n=>{while(n-->0){w.time+=1/30;tickCombat(w,1/30,ctx)}}
  return {w,m,p,add,act,step}
}

test('All nine slots route through the same host protocol on all six classes',()=>{
  assert.equal(new Set(spellActions).size,9)
  for(const job of jobs){
    assert.equal(new Set(spellbook(job).map(a=>a.name)).size,9)
    for(const [index,action] of spellActions.entries()){
      const w=createWorld(),p=join(w,42,{auto:false},{job})
      const m=w.enemies.find(e=>e.kind==='colossus')
      Object.assign(p,{x:m.x,z:m.z+3,zone:m.zone,mode:'fight',hp:50,charge:100})
      command(w,p.id,intent({type:'act',action,damage:1e6,cost:0}))
      assert.equal(p.cd[action],spellbook(job)[index].cooldown,job+' '+action)
      assert.equal(p.stamina,index>2?88:100)
      assert.ok(!persist(p).cd)
      if(action!=='rime')continue
      assert.equal(m.maxHp-m.hp,16)
      assert.equal(p.cd.echo,1.4)
      assert.equal(p.cd.skill,0)
      tick(w,.1)
      command(w,p.id,intent({type:'act',action:'echo'}))
      assert.equal(m.maxHp-m.hp,16)
    }
  }
})

test('Field spells chain chill, shock, discharge and timed burn without granting free charge',()=>{
  const {act,p,m,w,step}=field()
  act('rime')
  assert.equal(m.status.chill,5)
  step(43)
  act('echo')
  assert.equal(m.status.shock,5)
  assert.ok(m.status.chill>0)
  assert.equal(p.charge,0)
  step(10);act('attack')
  assert.ok(w.events.some(e=>e.tag==='Discharge'))
  step(33);act('flare')
  assert.equal(m.status.burn,3.1)
  step(96)
  assert.equal(w.events.filter(e=>e.tag==='Burn').length,3)
})

test('Support ignores duels, distant friends and sanctuary. A failed cast spends nothing',()=>{
  const {act,p,step,add}=field()
  const ally=add(),duelist=add(),safe=add(),far=add()
  duelist.duel={state:'fight'}
  safe.z=16
  far.x=10
  for(const q of [duelist,safe,far])q.hp=20
  assert.match(act('mend'),/full health/)
  assert.equal(p.stamina,100)
  assert.equal(p.cd.mend,0)
  p.hp=ally.hp=35
  act('mend')
  assert.deepEqual([p.hp,ally.hp,duelist.hp,safe.hp,far.hp],[55,55,20,20,20])
  step(43);act('ward')
  assert.deepEqual([p.shield,ally.shield,duelist.shield,safe.shield,far.shield],[2.5,2.5,0,0,0])
  assert.equal(ally.ward,p.id)
  p.duel={state:'fight'}
  step(45);act('rime')
  assert.equal(p.cd.rime,1.4)
})

test('Crosswind creates space, interrupts a patrol and cannot spend low stamina or shoot across a wall',()=>{
  const {act,p,m,w,step}=field('brawler')
  p.stamina=11
  assert.match(act('gale'),/12 stamina/)
  assert.equal(p.cd.gale,0)
  p.stamina=100
  m.state='windup'
  w.hazards.push({zone:m.zone,id:'mark',mob:m.id,x:p.x,z:p.z,t:.3,r:2,power:20})
  act('gale')
  assert.equal(m.state,'stagger')
  assert.equal(w.hazards[0].cancelled,true)
  assert.ok(m.vz< -12)
  step(12)
  assert.equal(p.hp,100)
  assert.ok(m.z<m.homeZ-1)
  Object.assign(p,{zone:'gearhall',x:9,z:6})
  Object.assign(m,{zone:'gearhall',x:9,z:2})
  step(32)
  assert.match(act('rime'),/range/)
  assert.equal(p.cd.rime,0)
})

test('Manual movement strafes around a live lock and can still roll away and cast while retreating',()=>{
  const w=createWorld(),p=join(w,27,{auto:false},{job:'Ranger'})
  const m=w.enemies.find(e=>e.kind==='colossus')
  Object.assign(p,{x:m.x,z:m.z+5,zone:m.zone,mode:'fight'})
  const act=action=>command(w,p.id,{type:'act',action,id:m.id})
  const move=(dx,dz)=>command(w,p.id,{type:'move',dx,dz,yaw:Math.atan2(dx,dz)})
  act('lock')
  move(1,0)
  tick(w,.1)
  assert.ok(p.x>.4&&p.target===m.id)
  assert.ok(Math.cos(p.yaw-Math.atan2(m.x-p.x,m.z-p.z))>.998)
  move(0,1);act('rime')
  assert.ok(m.status.chill)
  tick(w,.1);act('roll')
  assert.equal(p.rollYaw,0)
  const z=p.z
  for(let i=0;i<5;i++)tick(w,.1)
  assert.ok(p.z>z+3.9)
  assert.equal(p.target,m.id)
  assert.ok(Math.cos(p.yaw)<-.97)
})

test('A moment behind scenery keeps the same lock and cannot redirect automatic fire',()=>{
  const {w,p,m,step,act}=field('brawler')
  Object.assign(p,{zone:'gearhall',x:9,z:6,auto:true})
  Object.assign(m,{zone:'gearhall',x:9,z:7})
  const decoy={...m,id:'decoy',x:10,z:6,hits:{},status:{}}
  w.enemies.push(decoy)
  act('lock',m.id)
  m.z=2
  step(10)
  assert.equal(p.target,m.id)
  assert.equal(decoy.hp,decoy.maxHp)
  assert.equal(m.hp,m.maxHp)
  m.z=7
  step(1)
  assert.ok(m.hp<m.maxHp)
  assert.equal(decoy.hp,decoy.maxHp)
})

test('A hunt selected on the safe side of the line picks up a target and respects manual release',()=>{
  const w=createWorld(),p=join(w,44,{auto:false})
  const act=(action,id)=>command(w,p.id,{type:'act',action,id})
  Object.assign(p,{zone:'ember',z:16,mode:'farm'})
  act('mode','hunt')
  tick(w,.1)
  assert.equal(p.target,null)
  command(w,p.id,{type:'move',dx:0,dz:-1})
  for(let i=0;i<4;i++)tick(w,.1)
  assert.ok(p.target)
  assert.equal(p.auto,false)
  const id=p.target
  act('lock',id)
  tick(w,.1)
  assert.equal(p.target,null)
  act('cycle')
  assert.ok(p.target)
  const old=p.target
  Object.assign(w.enemies.find(q=>q.id===old),{hp:0,timer:26,state:'dead'})
  tick(w,.1)
  assert.ok(p.target&&p.target!==old)
  assert.equal(p.auto,false)
})

test('A ranged hit past the patrol leash can draw a fixed return shot. Leaving its mark dodges it',()=>{
  for(const dodge of [false,true]){
    const {p,m,w,act,step}=field('colossus')
    m.z=m.homeZ+11
    p.z=m.z+7
    act('attack')
    step(48)
    const mark=w.hazards.find(h=>h.mob===m.id)
    assert.equal(mark?.kind,'arrow')
    assert.equal(m.sequence,0)
    assert.ok(m.z<m.homeZ+14)
    if(dodge)p.x+=3
    step(36)
    assert.equal(p.hp===100,dodge)
  }
})
