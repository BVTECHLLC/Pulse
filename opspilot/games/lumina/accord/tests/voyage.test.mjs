import {initFrontier,outer} from '../src/frontier.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {createWorld,join,command,tick,persist,snapshot,points,leave} from '../src/sim.js'
import {loadOffline,migrateSave,saveOffline} from '../src/save.js'
import {weights,rollPrize,victory} from '../src/rewards.js'
import {depthPlan} from '../src/depths.js'
import {rarities,tuning} from '../src/voyage.js'
import {intent} from '../backend/protocol.mjs'

const stats={time:28,hits:4,damage:840,dps:30,dodges:5,interrupts:1}
const wait=(w,n=4)=>{for(let i=0;i<n;i++)tick(w,1/30)}
const press=(w,p,id,action='reward')=>command(w,p.id,intent({type:'act',action,id}))
const move=(p,q)=>Object.assign(p,{x:q.x,z:q.z})

test('Legacy migrations preserve unknown data and inventory and refuse invalid or future records',()=>{
 const raw={inv:{gift:9},job:'Ranger',level:2,extension:{value:'other coast'},counts:{'kill:briar':3}}
 const migrated=migrateSave(raw)
 assert.equal(migrated.saveVersion,2)
 assert.equal(raw.catalog,undefined)
 assert.equal(migrated.catalog['enemy:briar'],true)
 assert.equal(migrated.pityCounter,0)
 assert.deepEqual(migrated,migrateSave(JSON.stringify(migrated)))
 assert.deepEqual(migrated.extension,raw.extension)
 for(const bad of ['{','null',[],{inv:{gift:-1}},{saveVersion:3},{parcels:[{}]},{plots:[{}]}])
  assert.throws(()=>migrateSave(bad))
})
test('Two generations of offline saves recover damaged JSON, retain original bytes and reject write failures',()=>{
 const legacy=JSON.stringify({time:30,player:{job:'Mage',inv:{crystal:44}}})
 const map=new Map([['save',legacy]])
 const read=(k,d)=>map.get(k)??d,save=(k,v)=>{map.set(k,v);return true}
 const doc=loadOffline(read,save)
 assert.equal(map.get('save.legacy'),legacy)
 assert.ok(saveOffline(read,save,doc))
 assert.equal(saveOffline(read,()=>false,doc),false)
 map.set('save',JSON.stringify({time:1,player:{saveVersion:3}}))
 assert.throws(()=>loadOffline(read,save),/Newer save/)
 assert.equal(JSON.parse(map.get('save')).player.saveVersion,3)
 map.set('save','!{broken')
 assert.equal(loadOffline(read,save).player.inv.crystal,44)
 assert.equal(map.get('save.damaged'),'!{broken')
 assert.deepEqual(JSON.parse(map.get('save')).player,doc.player)
})
test('Every rarity band and pity boundary is attainable and normalized at all five tiers',()=>{
 assert.deepEqual(weights(1,0),[45,30,16,7.5,1.5])
 assert.equal(weights(1,9)[4],1.5)
 assert.equal(weights(1,10)[4],3)
 for(let t=1;t<=5;t++)for(let i=0;i<100;i++){
  const row=weights(t,i)
  assert.ok(row.every(n=>n>=0))
  assert.equal(row.reduce((a,b)=>a+b),100)
  assert.ok(row[4]<=weights(t,i+1)[4])
 }
 const p=join(createWorld(),1),c={kind:'briar',tier:1,stats}
 for(const [i,v] of [.1,.5,.82,.95,.996].entries()){
  assert.equal(rollPrize(p,c,()=>v).rarity,rarities[i])
 }
 assert.equal(p.pityCounter,0)
 p.pityCounter=80
 assert.equal(rollPrize(p,c,()=>0).rarity,'Mythic')
 assert.equal(p.pityCounter,0)
 assert.equal(rollPrize(p,{...c,stats:{...stats,hits:0}},()=>0).cards.length,2)
 assert.equal(p.pityCounter,1)
})
test('Contributor loot is personal, distance checked and recoverable exactly once at the harbor',()=>{
 const w=createWorld(),p=join(w,1),a=join(w,2),m=w.enemies.find(q=>q.kind==='briar')
 for(const q of [p,a]){Object.assign(q,{zone:m.zone,mode:'fight',x:m.x,z:m.z+2,auto:false});press(w,q,undefined,'attack')}
 wait(w,16)
 m.hp=1
 press(w,p,undefined,'attack')
 assert.ok(p.reward&&a.reward)
 assert.equal(p.inv.crystal,20)
 assert.equal(a.parcels.length,1)
 p.z=15
 wait(w);press(w,p,'chest')
 assert.ok(!p.reward.opened)
 move(p,p.reward)
 wait(w);press(w,p,'chest')
 assert.equal(p.bosses.briar,1)
 assert.equal(p.parcels.length,0)
 const balance=p.inv.crystal
 wait(w);press(w,p,'chest')
 assert.equal(p.inv.crystal,balance)
 const prior=persist(a)
 leave(w,a.id)
 const b=join(w,2,prior)
 assert.equal(b.zone,'harbor')
 assert.equal(b.reward.kind,'briar')
 move(b,b.reward)
 press(w,b,'chest')
 assert.equal(b.parcels.length,0)
 assert.equal(b.bosses.briar,1)
 assert.ok(b.raidLog.cards.length)
 assert.ok(persist(b).raidLog.dps>=0)
})
test('Extraction disarms on movement and cleans up a hall. Max-tier replay cannot reuse its previous chest',()=>{
 for(const port of tuning.depth.ports){
  const w=createWorld(),p=join(w,1)
  initFrontier(p)
  if(outer[port])p.frontier[port].open=true
  Object.assign(p,{zone:port},outer[port]?.cave||tuning.depth.gate)
  press(w,p,'entry','depth')
  for(let i=1;i<=6;i++){
   wait(w,10)
   const plan=depthPlan(p.zone)
   assert.equal(plan.tier,Math.min(i,5))
   const old=p.zone
   w.halls.get(old).gates.stage=p.depth.stage=4
   move(p,plan.boss)
   victory(w,p,{...plan.boss,zone:old,kind:plan.guardian},stats)
   assert.equal(points(snapshot(w,1)).filter(q=>q.action==='reward').length,3)
   move(p,p.reward.altar);press(w,p,'altar')
   wait(w,5);press(w,p,'altar')
   assert.equal(p.zone,old)
   move(p,p.reward.portal)
   wait(w)
   assert.equal(p.confirm,null)
   const id=i===6?'portal':'altar'
   if(id==='altar')move(p,p.reward.altar)
   press(w,p,id);wait(w,23);press(w,p,id);wait(w)
   assert.notEqual(p.zone,old)
   assert.ok(!w.halls.has(old))
   assert.ok(w.props.every(a=>a.zone!==old))
  }
  assert.equal(w.halls.size,0)
  assert.equal(p.zone,'harbor')
  assert.equal(p.parcels.length,6)
  move(p,p.reward)
  for(let i=0;i<6;i++){wait(w,10);press(w,p,'chest')}
  assert.equal(p.parcels.length,0)
 }
})
test('Malformed movement, non-finite frames and long suspension cannot poison the simulation clock',()=>{
 const w=createWorld(),p=join(w,1)
 for(const n of [NaN,Infinity,-Infinity,-2]){
  tick(w,n)
  command(w,p.id,{type:'move',dx:n,dz:0})
 }
 assert.equal(w.time,0)
 tick(w,1e6)
 assert.equal(w.time,.1)
 assert.ok(Number.isFinite(p.x+p.z+p.yaw+p.hp))
})
