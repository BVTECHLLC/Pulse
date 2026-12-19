import {test} from 'node:test'
import assert from 'node:assert/strict'
import {combatAct, initCombat, initFighter, tickCombat, blockedByProp, abilities} from '../src/combat.js'

function setup(zone='ember',x=0,z=10){
  const w={players:[],time:0}
  initCombat(w)
  const effects=[], progress=[]
  const ctx={emit:e=>effects.push(e),progress:(p,type,key)=>{progress.push([p.id,type,key])},
    get time(){return w.time}, move:(q,dx,dz)=>{q.x+=dx;q.z+=dz}}
  const join=()=>{
    const p={id:w.players.length+1,zone,x,z,yaw:Math.PI,hp:100,maxHp:100,inv:{bomb:2,potion:1},job:'Knight',mode:'fight',level:1}
    initFighter(p)
    w.players.push(p)
    return p
  }
  const p=join()
  function act(action,q=p){return combatAct(w,q,action,ctx)}
  function run(n){for(let i=0;i<n;i++){w.time+=1/30;tickCombat(w,1/30,ctx)}}
  return {w,p,ctx,effects,progress,join,act,run}
}

test('Sanctuary and farm stance suppress offensive actions in the authoritative simulation',()=>{
  const {w,p,act,run,effects}=setup('ember',0,15.1)
  assert.match(act('attack'),/Sanctuary/)
  for(const op of ['roll','bomb','block','skill'])act(op)
  p.auto=true;run(360)
  assert.equal(p.inv.bomb,2)
  assert.equal(p.hp,100)
  assert.equal(effects.length,0)
  p.z=9;p.mode='farm'
  act('attack');run(120)
  assert.equal(w.enemies[0].hp,w.enemies[0].maxHp)
  assert.ok(p.hp<100,'farm stance alone grants no immunity')
})

test('A distant explicit target never redirects an automatic swing',()=>{
  const {w,p,act,run}=setup()
  p.auto=true
  act('cycle')
  const first=p.target
  act('cycle')
  assert.notEqual(first,p.target)
  act('reverse')
  assert.equal(first,p.target)
  p.target=w.enemies[3].id
  run(24)
  assert.equal(w.enemies[0].hp,w.enemies[0].maxHp)
  assert.equal(p.attack,0)
  p.target=null
  run(18)
  assert.ok(w.enemies.some(m=>m.hp<m.maxHp))
})

test('A timed parry interrupts an actual windup, a held shield only reduces damage',()=>{
  const {w,p,act,run,effects}=setup('ember',-1,9)
  w.enemies=[w.enemies[0]]
  run(31)
  assert.equal(w.enemies[0].state,'windup')
  const ticks=Math.ceil(w.hazards[0].t*30)
  run(Math.max(0,ticks-3))
  act('block')
  run(5)
  assert.equal(p.hp,p.maxHp)
  assert.equal(p.charge,25)
  assert.equal(w.enemies[0].state,'stagger')
  assert.ok(effects.some(e=>e.type==='parry'))
  run(84)
  assert.ok(p.hp<100&&p.hp>=96)
  act('unblock')
  assert.equal(p.block,false)
})

test('Roll i-frames, directional travel and cooldown are independent of attack spam',()=>{
  const {w,p,run,act}=setup()
  p.dx=1
  w.hazards.push({id:'test',zone:p.zone,x:0,z:10,t:.15,delay:.15,r:8,power:15,kind:'artillery'})
  act('roll')
  act('attack')
  assert.equal(p.attack,0)
  run(13)
  assert.equal(p.hp,p.maxHp)
  assert.ok(p.x>3.5)
  act('roll')
  assert.equal(p.roll,0)
})

test('A bomb ignites an entire powder trail and collapses the adjacent wall',()=>{
  const {w,p,act,run,effects,progress}=setup('ember',-2.5,14.5)
  w.enemies=[]
  assert.equal(blockedByProp(w,p.zone,-4,2),true)
  act('bomb')
  act('bomb')
  assert.equal(p.inv.bomb,1)
  assert.equal(w.shots.length,1)
  run(12)
  assert.ok(w.shots[0].y>1.8)
  run(50)
  assert.equal(w.shots.length,0)
  assert.ok(effects.filter(e=>e.type==='explosion').length>=5)
  assert.equal(blockedByProp(w,p.zone,-4,2),false)
  assert.equal(progress.filter(a=>a[1]==='explode'&&a[2]==='wall').length,1)
  assert.equal(p.hp,100)
})

test('Contributors share boss loot once, gear bonuses and both phase thresholds apply',()=>{
  const {w,p,act,run,effects,join,progress}=setup('ember',0,-13)
  const ally=join()
  const boss=w.enemies.find(m=>m.kind==='colossus')
  w.enemies=[boss]
  p.gear=3;p.buff=10
  act('attack')
  assert.equal(boss.hp,boss.maxHp-35)
  act('attack',ally)
  for(let i=0;i<24&&boss.hp;i++){
    run(18)
    act('attack')
    if(boss.hp>0)act('attack',ally)
  }
  assert.equal(boss.hp,0)
  assert.deepEqual(effects.filter(e=>e.type==='phase').map(e=>e.phase),[2,3])
  assert.deepEqual(progress.filter(a=>a[1]==='kill'),[[1,'kill','colossus'],[2,'kill','colossus']])
})

test('Each class has three distinct active abilities, no free ultimate or potion spending',()=>{
  for(const job of ['Knight','Barbarian','Mage','Ranger','Rogue','Rogue_Hooded']){
    const {p,act}=setup()
    p.job=job
    assert.equal(new Set(abilities(job).map(s=>s.name)).size,3)
    assert.match(act('ultimate'),/100/)
    assert.equal(p.cd.ultimate,0)
    act('potion')
    assert.equal(p.inv.potion,1)
    p.hp=10
    act('potion')
    assert.equal(p.inv.potion,0)
    assert.equal(p.hp,50)
    p.charge=100
    act('ultimate')
    assert.equal(p.charge,0)
    assert.ok(p.cd.ultimate>0)
  }
})

test('Every encounter can run concurrently and serialize after a 16-player simulated battle',()=>{
  const {w,join,run}=setup()
  while(w.players.length<16)join()
  for(const [i,p] of w.players.entries()){
    Object.assign(p,{zone:['ember','caldera','frost'][i%3],x:(i%5)-2,z:10-(i%4)*8,auto:true,hp:999,maxHp:999})
  }
  run(30*50)
  assert.ok(w.hazards.length<97&&w.shots.length<=w.hazards.length)
  JSON.stringify(w,(_,v)=>{if(typeof v==='number')assert.ok(Number.isFinite(v));return v})
})

test('Party scaling locks at first contact and a late arrival cannot refill a wounded boss',()=>{
  const {w,p,act,join}=setup('caldera',0,-13)
  const m=w.enemies.find(q=>q.kind==='breaker')
  w.enemies=[m]
  const base=m.maxHp
  const peer=join()
  act('attack')
  assert.equal(m.party,2)
  assert.equal(m.maxHp,Math.round(base*1.64))
  const hp=m.hp
  const late=join()
  act('attack',late)
  assert.equal(m.party,2)
  assert.equal(m.hp,hp-16)
  assert.equal(p.charge,12)
  assert.equal(peer.charge,0)
})

test('A committed warning stays at the marked position and dodging it prevents damage',()=>{
  const {w,p,act,run}=setup('ember',-1,9)
  w.enemies=[w.enemies[0]]
  run(20)
  const mark=w.hazards[0]
  assert.ok(mark)
  const initial=[mark.x,mark.z]
  p.dx=1;p.dz=0
  act('roll')
  run(13)
  assert.deepEqual([mark.x,mark.z],initial)
  assert.ok(Math.hypot(p.x-mark.x,p.z-mark.z)>mark.r)
  run(14)
  assert.equal(w.hazards.length,0)
  assert.equal(p.hp,100)
})

test('Cinderwing dives, Vaultheart bombards, Riftbreaker ruptures the arena and Briarhart calls hail',()=>{
  for(const [kind,attack] of [['wyvern','dive'],['colossus','artillery'],['breaker','fissure'],['yule','hail']]){
    const {w,p,run}=setup()
    const m=w.enemies.find(q=>q.kind===kind)
    w.enemies=[m]
    Object.assign(p,{x:m.x,z:m.z+2,zone:m.zone})
    Object.assign(m,{phase:3,sequence:kind==='wyvern'?0:1})
    run(18)
    assert.equal(m.state,'windup')
    assert.ok(w.hazards.some(h=>h.mob===m.id&&h.kind===attack))
  }
})

test('Ranged attacks aim up at sentries and locked flasks never spend inventory outside range',()=>{
  const {w,p,act,effects}=setup('ember',-9,9)
  const m=w.enemies.find(m=>m.kind==='archer')
  w.enemies=[m]
  p.job='Ranger'
  act('cycle')
  act('attack')
  const hit=effects.find(e=>e.type==='attack')
  assert.equal(hit.bolt,'bolt')
  assert.equal(hit.ty,4)
  p.z=14
  assert.match(act('bomb'),/range/)
  assert.equal(p.inv.bomb,2)
})
