import assert from 'node:assert/strict'
import test from 'node:test'
import {createWorld,join,command,tick,persist,points,dist} from '../src/sim.js'
import {ports,isOpenSea,seaPath,seaSurveys} from '../src/sea.js'
import {outports} from '../src/outer-isles.js'
import {outer} from '../src/frontier.js'
import {shareCatalog} from '../src/homestead.js'
import {victory,rewardPoints} from '../src/rewards.js'
import {intent} from '../backend/protocol.mjs'
import {frontierSolids} from '../src/frontier-solids.js'

const stats={hits:1,time:61,dps:10,damage:610,interrupts:0,dodges:1}
function traveler(saved){
 const w=createWorld(),p=join(w,23,saved)
 const act=(action,id,item)=>{
  w.time+=.32
  command(w,p.id,intent({type:'act',action,id,item}))
 }
 return {w,p,act}
}
test('Outer ferries, skiffs and survey beacons coexist with the original travel routes',()=>{
 const routes=new Set(),towns=new Set()
 for(const [id,d] of Object.entries(outer)){
  const {w,p,act}=traveler()
  towns.add(JSON.stringify(frontierSolids[id]))
  routes.add(JSON.stringify(d.sites.map(q=>[q.x,q.z])))
  p.look={cat:true,kit:4}
  p.x=0;p.z=22
  act('ferry','dock',id)
  for(let i=0;i<160&&p.travel;i++)tick(w,1/30)
  assert.deepEqual([p.zone,p.mode,p.look.cat],[id,'farm',true])
  assert.equal(points({self:p}).filter(e=>e.npc).length,3)
  act('mode')
  assert.deepEqual(p.look,{cat:true,kit:4})
  const port=ports.find(q=>q.id===id)
  for(const dest of ports)if(port!==dest)assert.ok(dist(seaPath(port,dest).at(-1),dest)<dest.range)
  assert.ok(dist(seaSurveys.find(q=>q.id===id),port)>port.range+3.5)
  p.x=0;p.z=22
  act('boat','dock')
  assert.equal(p.zone,'sea')
  assert.ok(isOpenSea(p.x,p.z))
  act('land',id)
  assert.deepEqual([p.zone,p.mode,p.look.cat],[id,'farm',true])
  assert.ok(!points({self:p}).some(q=>q.action==='depth'))
  p.x=d.cave.x;p.z=d.cave.z
  act('depth','entry','1')
  assert.equal(p.zone,id)
 }
 assert.equal(routes.size,5)
 assert.equal(towns.size,5)
})

test('The five guardian treasures have unique prizes and passives, survive reconnect and cannot be claimed twice',()=>{
 const names=new Set()
 for(const [id,d] of Object.entries(outports)){
  for(const name of d.prizes)names.add(name)
  const {w,p,act}=traveler()
  const {x,z}=outer[id].cave
  Object.assign(p,{zone:id,x,z})
  Object.assign(p.frontier[id],{taken:true,solved:true,open:true})
  p.bosses[d.boss]=4
  act('depth','entry','5')
  assert.equal(p.zone,id)
  act('depth','entry','1')
  assert.equal(p.zone,'deep-'+id+'-1')
  victory(w,p,{kind:d.boss,zone:p.zone,x:0,z:-29},stats)
  assert.ok(w.rewardCheckpoint)
  const old=persist(p)
  assert.equal(old.caveTiers[id],2)
  assert.equal(old.parcels.length,1)
  const {p:q,act:receive}=traveler(old)
  const chest=rewardPoints(q).find(r=>r.id==='chest')
  assert.ok(chest)
  q.x=chest.x;q.z=chest.z
  receive('reward','chest')
  assert.equal(q.inv[d.relic],1)
  assert.ok(q.catalog['relic:'+d.relic])
  assert.equal(q.parcels.length,0)
  assert.ok(d.prizes.includes(q.raidLog.cards[0].item))
  assert.equal(q.inv.crystal,20+d.drops.crystal+(id==='solar'?10:0))
  const inventory={...q.inv}
  receive('reward','chest')
  assert.deepEqual(q.inv,inventory)
  assert.equal(traveler(persist(q)).p.inv[d.relic],1)
 }
 assert.equal(names.size,25)
})

test('An alternate hero can discover each beacon and earn their own chart rewards',()=>{
 const {p}=traveler()
 const other=Object.fromEntries(seaSurveys.map(q=>['relic:'+q.id,true]))
 shareCatalog(p,[{catalog:{...other,'relic:jadeWing':true}}])
 for(const key in other)assert.equal(p.catalog[key],undefined)
 assert.equal(p.catalog['relic:jadeWing'],true)
})
