import test from 'node:test'
import assert from 'node:assert/strict'
import {initCombat,initFighter,tickCombat,combatAct,siegeBlast,towerRange} from '../src/combat.js'
import {initSiege} from '../src/siege.js'
import {intent} from '../backend/protocol.mjs'
import {createWorld,join,command,tick,snapshot,valid} from '../src/sim.js'

function encounter(kind){
  const w={players:[],events:[],time:0},loot=[]
  initCombat(w)
  initSiege(w)
  const m=w.enemies.find(q=>q.kind===kind)
  w.enemies=[m]
  w.props=[]
  const ctx={get time(){return w.time},emit:e=>w.events.push(e),
    progress:(p,type,id)=>{if(type==='kill')loot.push([p.id,id])},
    move:(p,dx,dz)=>{p.x+=dx;p.z+=dz}}
  function add(job='Knight'){
    const p={id:w.players.length+1,job,x:m.x,z:m.z+2,zone:m.zone,mode:'fight',inv:{bomb:1},
      yaw:Math.PI,level:1,hp:100,maxHp:100,gear:0}
    initFighter(p)
    w.players.push(p)
    return p
  }
  function act(p,a,id){return combatAct(w,p,a,ctx,id)}
  function run(n){for(let i=0;i<n;i++){w.time+=1/30;tickCombat(w,1/30,ctx)}}
  return {w,m,ctx,act,run,add,loot}
}

test('All six classes lock a tower through the input protocol and return fire above the parapet',()=>{
  for(const job of ['Knight','Barbarian','Rogue','Rogue_Hooded','Ranger','Mage']){
    const w=createWorld(),p=join(w,1,null,{job})
    const bow=w.enemies.find(m=>m.kind==='archer'&&m.y>0)
    Object.assign(p,{zone:bow.zone,mode:'fight',x:bow.x,z:bow.z+10.4,auto:true})
    command(w,p.id,intent({type:'act',action:'lock',id:bow.id}))
    assert.equal(snapshot(w,p.id).self.target,bow.id)
    for(let i=0;i<80&&bow.hp;i++)tick(w,1/30)
    const strike=w.events.find(e=>e.type==='attack'&&e.skyhook)
    assert.ok(strike,job)
    assert.deepEqual([strike.tx,strike.ty,strike.tz],[bow.x,bow.y+1,bow.z])
    assert.equal(bow.hp,0,job)
    assert.equal(p.inv.bomb,2)
  }
})

test('Skyhook only extends sentry reach and never fires across maps or outside the lock',()=>{
  const {w,m,act,add,run}=encounter('archer'),p=add()
  p.auto=true
  p.z=m.z
  p.x=m.x+towerRange+.05
  act(p,'lock','unknown')
  assert.equal(p.target,null)
  act(p,'lock',m.id)
  run(3)
  assert.equal(m.hp,m.maxHp)
  p.x-=2
  act(p,'lock',m.id)
  assert.equal(p.target,null)
  run(2)
  assert.ok(m.hp<m.maxHp)
  p.zone='harbor'
  p.target=m.id
  const hp=m.hp
  run(30)
  assert.equal(p.target,null)
  assert.equal(m.hp,hp)
  assert.equal(w.events.filter(e=>e.type==='attack').length,1)
})

test('Third hits from two separate adventurers trigger one Duet and reward both',()=>{
  const {w,m,act,add,run}=encounter('briar'),a=add(),b=add()
  for(let i=0;i<3;i++){
    act(a,'attack')
    act(b,'attack')
    if(i<2)run(12)
  }
  assert.equal(m.maxHp,Math.round(560*1.64))
  assert.equal(a.charge,44)
  assert.equal(b.charge,44)
  assert.equal(m.maxHp-m.hp,2*(16+20+27)+24)
  assert.equal(w.events.filter(e=>e.duet).length,1)
  const hp=m.hp
  add().gear=3
  run(10)
  assert.equal(m.hp,hp,'late guests do not refill the guardian')
})

test('Rolling through overlapping enemy hits builds charge exactly once',()=>{
  const {w,m,act,add,run}=encounter('oracle'),p=add()
  for(let i=0;i<4;i++)w.hazards.push({id:'test'+i,zone:p.zone,mob:m.id,x:p.x,z:p.z,r:8,t:.1,delay:.1,power:12,kind:'tide'})
  act(p,'roll')
  run(8)
  assert.equal(p.hp,100)
  assert.equal(p.charge,10)
  assert.equal(w.events.filter(e=>e.dodge).length,1)
})

test('Fresh island encounters have clear spawns and distinct, readable phase patterns',()=>{
  const world=createWorld()
  for(const q of [...world.enemies,...world.props])if(!q.y)assert.ok(valid(q.zone,q.x,q.z),q.id)
  for(const [kind,attacks] of [['briar',['petal','bloom']],['admiral',['cannon','slam','cannon']],['oracle',['vortex','tide']]]){
    for(const [sequence,spell] of attacks.entries()){
      const {w,m,add,run}=encounter(kind)
      add()
      Object.assign(m,{phase:3,sequence})
      run(18)
      assert.equal(m.state,'windup')
      assert.ok(m.tell)
      assert.ok(w.hazards.some(h=>h.kind===spell&&h.mob===m.id&&h.t>.6))
    }
  }
})

test('Boss contribution includes a healing partner and excludes passers-by',()=>{
  const {m,act,add,run,loot}=encounter('admiral')
  const tank=add(),healer=add('Ranger')
  add()
  tank.hp=50
  act(tank,'attack')
  act(healer,'support')
  assert.ok(tank.hp>50)
  run(12)
  m.hp=1
  act(tank,'attack')
  assert.deepEqual(loot,[[tank.id,m.kind],[healer.id,m.kind]])
})

test('A shell hits Galehaven guards without damaging nearby allies or other islands',()=>{
  const {w,m,add,ctx}=encounter('admiral')
  const p=add(),ally=add()
  siegeBlast(w,m.x,m.z,p,ctx,4)
  assert.equal(m.maxHp-m.hp,30)
  assert.equal(ally.hp,100)
  const hp=m.hp
  p.zone='orchid'
  siegeBlast(w,m.x,m.z,p,ctx,4)
  assert.equal(m.hp,hp)
})
