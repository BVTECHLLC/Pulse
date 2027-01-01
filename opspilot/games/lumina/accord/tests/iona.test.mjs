import test from 'node:test'
import assert from 'node:assert/strict'
import {command,createWorld,drain,isSafe,join,persist,snapshot,tick,valid} from '../src/sim.js'
import {bellCast,bellRooms} from '../src/bellspire.js'
import {ionaKit,ionaStance} from '../src/iona.js'
import {patrols} from '../src/corsairs.js'
import {intent,inView} from '../backend/protocol.mjs'

function crew(catalog={'bell:rescue':true}){
 const w=createWorld(),p=join(w,1,{auto:false,catalog,companion:'Husky'})
 const wait=(frames=1)=>{while(frames-->0)tick(w,1/30)}
 const act=(action,id,item)=>command(w,p.id,intent({type:'act',action,id,item}))
 const casts=()=>drain(w).filter(e=>e.type==='iona')
 const enter=(zone='belfry',x=0,z=-4)=>Object.assign(p,{zone,x,z,mode:'fight'})
 const foe=w.enemies.find(m=>m.skin==='minutehand')
 return {w,p,wait,act,casts,enter,foe}
}

test('Only the rescued traveler can call Iona. Legacy rescues, pet and orders survive rejoining',()=>{
 const {w,p,act,enter,wait}=crew({})
 enter('belfry',0,-14.5)
 const visitor=join(w,2)
 act('iona','guard')
 assert.equal(ionaStance(p),'rest')
 assert.equal(p.catalog['iona:stance'],undefined)
 assert.equal(bellCast(p).length,1)
 wait(3)
 p.catalog['bell:key']=true
 act('bell','iona')
 assert.equal(ionaStance(p),'strike')
 assert.equal(ionaStance(visitor),'rest')
 assert.equal(bellCast(p).length,0)
 assert.ok(w.rewardCheckpoint)
 for(const order of ['guard','rest','strike']){
  wait(3)
  w.rewardCheckpoint=false
  act('iona',order)
  assert.ok(w.rewardCheckpoint)
  assert.equal(ionaStance(p),order)
  const saved=persist(p)
  assert.ok(!saved.cd)
  const resumed=join(createWorld(),1,saved)
  assert.equal(ionaStance(resumed),order)
  assert.equal(resumed.companion,'Husky')
  assert.equal(resumed.zone,'belfry')
  assert.ok(isSafe(resumed))
 }
 wait(3)
 act('iona','grant','guard')
 assert.equal(ionaStance(p),'strike')
 assert.equal(ionaStance(crew().p),'strike')
})

test('Sunbolt requires a recent hit by its owner and cannot keep itself active',()=>{
 const {w,p,act,enter,wait,foe,casts}=crew()
 enter()
 p.invuln=10
 const peer=join(w,2,{catalog:{'bell:rescue':true},auto:false})
 Object.assign(peer,{zone:p.zone,x:p.x,z:p.z,mode:'fight',invuln:10})
 act('lock',foe.id)
 wait(6)
 assert.deepEqual(casts(),[])
 act('attack')
 const before=foe.hp
 wait()
 assert.equal(before-foe.hp,12)
 const [bolt]=casts()
 assert.equal(bolt.kind,'bolt')
 assert.equal(bolt.amount,12)
 assert.ok(inView(bolt,p)&&!inView(bolt,peer))
 assert.equal(p.cd.ionaBolt,2)
 wait(3)
 act('iona','guard')
 wait(50)
 assert.deepEqual(casts(),[])
 wait(120)
 assert.deepEqual(casts().map(e=>e.amount),[7])
})

test('Guard heals sooner, spends a real cooldown and upgrades with the Court',()=>{
 const {p,wait,act,enter,casts}=crew()
 enter()
 p.hp=p.maxHp/2
 act('attack')
 wait(3)
 assert.equal(p.hp,70)
 assert.deepEqual(casts().map(e=>e.kind),['bolt'])
 act('iona','guard')
 wait()
 assert.equal(p.hp,105)
 assert.equal(p.cd.ionaHeal,12)
 assert.deepEqual(casts().map(e=>[e.kind,e.amount]),[['heal',35]])
 p.hp=25
 wait(3)
 act('iona','strike')
 wait(3)
 assert.equal(p.hp,25)
 assert.deepEqual(casts(),[])
 const before=ionaKit(p)
 p.catalog['bell:finale']=true
 const after=ionaKit(p)
 assert.equal(after.damage-before.damage,4)
 assert.equal(after.heal-before.heal,7)
 assert.equal(after.naval-before.naval,4)
})

test('Empty swings do not trigger Second Wind or refresh a cooldown through Rest',()=>{
 const {p,wait,act,enter,casts}=crew()
 enter('belfry',-10,11)
 p.hp=35
 act('attack')
 wait(15)
 assert.equal(p.hp,35)
 assert.deepEqual(casts(),[])
 enter()
 act('attack')
 wait()
 assert.equal(p.hp,63)
 assert.equal(p.cd.ionaHeal,18)
 wait(3)
 assert.deepEqual(casts().map(e=>e.kind),['heal','bolt'])
 act('iona','rest')
 wait(3)
 act('iona','strike')
 wait(3)
 assert.ok(p.cd.ionaHeal>17&&p.cd.ionaBolt>1)
 assert.deepEqual(casts(),[])
})

test('A Sunbolt final blow awards the correct personal seal and no duplicate loot',()=>{
 const {w,p,act,enter,wait,casts}=crew()
 enter('tideworks',0,-7)
 const bystander=join(w,2,{auto:false})
 Object.assign(bystander,{zone:p.zone,x:0,z:-6,mode:'fight'})
 const m=w.enemies.find(m=>m.skin==='caisson')
 m.hp=22
 const purse=p.inv.crystal
 act('attack')
 assert.equal(m.hp,6)
 wait()
 assert.equal(m.hp,0)
 assert.equal(p.catalog['bell:spindle'],true)
 assert.ok(!bystander.catalog['bell:spindle'])
 const award=purse+12+5 // spindle and the usual wisp drop
 assert.equal(p.inv.crystal,award)
 assert.equal(p.counts['kill:wisp'],1)
 assert.deepEqual(casts().map(e=>e.amount),[6])
 wait(70)
 assert.equal(p.inv.crystal,award)
 assert.equal(p.counts['kill:wisp'],1)
 assert.equal(persist(p).catalog['bell:spindle'],true)
})

test('A new lock, walls, distance, Rest and protected states all suppress a pending Sunbolt',()=>{
 for(const state of ['wall','far','lock','rest','dead','safe','farm','ferry','arena']){
  const {w,p,wait,act,enter,casts}=crew()
  enter('gearhall',9,6)
  const m=w.enemies.find(m=>m.zone===p.zone)
  Object.assign(m,{x:9,z:7})
  act('attack')
  assert.ok(m.hp<m.maxHp)
  if(state==='wall')m.z=2
  if(state==='far')m.x=-13
  if(state==='lock'){
   const other=w.enemies.find(q=>q.zone===p.zone&&q!==m)
   Object.assign(other,{x:8,z:7})
   p.target=other.id
  }
  if(state==='rest')p.catalog['iona:stance']='rest'
  if(state==='dead')p.hp=0
  if(state==='safe')p.z=15.1
  if(state==='farm')p.mode='farm'
  if(state==='ferry')p.travel={to:'harbor',t:0}
  if(state==='arena')p.zone='arena'
  wait()
  assert.deepEqual(casts(),[],state)
 }
})

test('Each castle floor has a valid protected landing on death and unsafe reconnect',()=>{
 for(const zone of ['bellspire',...Object.keys(bellRooms)]){
  const {p,enter,wait}=crew()
  enter(zone,0,11)
  const resumed=join(createWorld(),1,persist(p))
  p.hp=0
  wait(72)
  for(const q of [resumed,p]){
   assert.equal(q.zone,zone)
   assert.ok(q.hp>0&&isSafe(q)&&valid(zone,q.x,q.z),zone)
   assert.equal(ionaStance(q),'strike')
   assert.equal(q.companion,'Husky')
  }
 }
 const {p,enter,wait}=crew()
 enter('ember',0,10)
 p.hp=0
 wait(72)
 assert.equal(p.zone,'harbor')
})

test('Only a landed cannon salvo against a corsair earns a single private assist',()=>{
 const {w,p,wait,act,casts}=crew()
 const lane=patrols[0]
 Object.assign(p,{zone:'sea',x:lane.x,z:lane.z+lane.r+.2})
 command(w,p.id,{type:'move',dx:0,dz:-1})
 wait(77)
 assert.ok(p.duel.ambush)
 assert.deepEqual(casts(),[])
 act('duel',undefined,'burst')
 wait(27)
 assert.deepEqual(casts().map(e=>[e.kind,e.amount,e.to]),[['bolt',8,p.id]])
 assert.equal(p.hp,p.maxHp)
 for(const naval of [false,true]){
  const {w,p,wait,act,casts}=crew()
  const q=join(w,2,{catalog:{'bell:rescue':true}})
  p.zone=q.zone=naval?'sea':'harbor'
  p.z=naval?18:3
  q.z=p.z-(naval?6:2)
  act('duel',q.id,'quick')
  command(w,q.id,{type:'act',action:'duel',item:'yes',id:snapshot(w,q.id).challenge.token})
  wait(80)
  act('attack')
  wait(14)
  assert.ok(q.duel.hp<q.duel.maxHp)
  assert.deepEqual(casts(),[])
 }
})
