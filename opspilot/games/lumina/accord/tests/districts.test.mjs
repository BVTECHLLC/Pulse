import test from 'node:test'
import assert from 'node:assert/strict'
import {join,persist,createWorld,tick,command,dist,points} from '../src/sim.js'
import {capital,districts,districtFlags,districtPoints,traders,orders,seals,districtAct,priceFor} from '../src/districts.js'
import {valid,path} from '../src/navigation.js'
import {workspace} from '../src/models/compiler.js'
import {capitalScene} from '../src/models/districts.js'
import {intent} from '../backend/protocol.mjs'
import {districtMenu,districtGo} from '../src/district-panel.js'
import {shops} from '../src/merchandise.js'
import {items} from '../src/town.js'

test('Continuous capital exceeds 10× the original mainland area after obstacles, preserving the waterfront',()=>{
 let walkable=0
 for(let z=capital.north;z<capital.south;z++)
  for(let x=-capital.east;x<capital.east;x++)
   if(valid('harbor',x+.5,z+.5))walkable++
 assert.ok(walkable>17*46*42,walkable)
 assert.ok(valid('harbor',-111,-20)&&valid('harbor',0,-95.5) && !valid('harbor',-136,-20)&&!valid('harbor',0,-116))
 assert.ok(!valid('harbor',71,20.1)&&!valid('harbor',0,25))
 assert.ok(!valid('settlement',43,0)&&!valid('gale',0,-24))
 assert.equal(districts.length,14)
 assert.equal(new Set(traders.map(m=>m.name)).size,84)
 assert.equal(new Set(districtPoints.map(q=>q.id)).size,districtPoints.length)
 for(const m of traders){
  assert.ok(m.pay>0&&items[m.need]&&items[m.stock])
  if(m.boutique)assert.ok(shops[m.boutique.split('-')[0]])
  assert.ok(!valid('harbor',m.stall.x,m.stall.z))
 }
 const p=join(createWorld(),1)
 for(const q of districtPoints){
  const goal=intent({type:'walk',x:q.x,z:q.z,range:q.range})
  assert.ok(goal&&valid('harbor',q.x,q.z),q.id)
  const route=path(p,goal)
  assert.ok(route.length&&route.every(r=>valid('harbor',r.x,r.z)),q.id)
  assert.ok(dist(route.at(-1),q)<q.range,q.id)
 }
})
test('Real walking commands can reach an outlying market and return to the ferry without a timeout',()=>{
 const w=createWorld(),p=join(w,1)
 for(const q of [districts.at(-1).beacon,{x:0,z:22}]){
  command(w,1,intent({type:'walk',x:q.x,z:q.z,range:1}))
  for(let i=0;i<760;i++){
   tick(w,.1)
   if(!p.moving)break
  }
  assert.ok(dist(p,q)<1.3)
 }
})
test('Server enforces locality, one-time trade and riddle rewards, coach unlocks and private parcel recovery',()=>{
 const w=createWorld(),p=join(w,1),other=join(w,2)
 const send=(id,item)=>{w.time+=.1;command(w,1,intent({type:'act',action:'district',id,item}))}
 p.unrelated={kept:'original'}
 for(const d of districts){
  const was={x:p.x,z:p.z}
  send(d.id,'coach')
  assert.equal(dist(was,p),0)
  send(d.id,'answer0')
  assert.equal(districtFlags(p,d),0)
  Object.assign(p,{x:d.beacon.x,z:d.beacon.z})
  send(d.id,'answer0')
  assert.equal(districtFlags(p,d),0)
  for(const m of d.merchants){
   const before=p.inv.crystal
   p.inv[m.need]=m.amount+2
   send(m.id,'order')
   assert.equal(p.inv.crystal,before)
   Object.assign(p,{x:m.x,z:m.z})
   send(m.id,'order')
   send(m.id,'order')
   assert.equal(p.inv[m.need],2)
   assert.equal(p.inv.crystal,before+m.pay)
  }
  assert.equal(orders(p,d),6)
  Object.assign(p,{x:d.beacon.x,z:d.beacon.z})
  const before=p.inv.crystal
  send(d.id,'answer2')
  assert.equal(p.inv.crystal,before)
  send(d.id,'answer0')
  send(d.id,'answer0')
  assert.equal(p.inv.crystal,before+20)
  assert.ok(!points({self:p}).some(q=>q.id===d.cache.id))
  Object.assign(p,{x:d.cache.x,z:d.cache.z})
  assert.ok(points({self:p}).some(q=>q.id===d.cache.id))
  const n=p.inv[d.prize]||0
  send(d.cache.id,'unearth')
  send(d.cache.id,'unearth')
  assert.equal(p.inv[d.prize],n+1)
  assert.equal(p.inv.crystal,before+30)
  assert.ok(!points({self:p}).some(q=>q.id===d.cache.id))
  send('honeybell','coach')
  assert.equal(dist(p,{x:0,z:5}),0)
  send(d.id,'coach')
  assert.equal(dist(p,d.beacon),0)
 }
 const replay=join(createWorld(),1,persist(p))
 assert.equal(seals(replay),14)
 assert.equal(seals(other),0)
 assert.deepEqual(replay.unrelated,p.unrelated)
 assert.equal(dist(replay,p),0)
 assert.deepEqual(replay.inv,p.inv)
 assert.ok(districts.every(d=>districtFlags(replay,d)===255))
})
test('Local purchases reject duplicate commands, insufficient funds and fighting',()=>{
 const p=join(createWorld(),1),d=districts[0],m=d.merchants.at(-1)
 Object.assign(p,{x:m.x,z:m.z})
 const spend=()=>districtAct(p,{id:m.id,item:'buy-0'})
 p.inv.crystal=0
 spend()
 assert.equal(p.wardSerial,undefined)
 p.inv.crystal=100
 p.mode='fight';spend()
 assert.equal(p.inv.crystal,100)
 p.mode='farm'
 const n=p.inv[m.stock]||0
 spend();spend()
 assert.equal(p.inv.crystal,100-priceFor(p,d,m))
 assert.equal(p.inv[m.stock],n+1)
})
test('All 3D plazas, discoveries and merchant screens use valid geometry and actionable destinations',()=>{
 const scene=workspace('harbor')
 capitalScene(scene)
 const root=scene.finalize(),p=join(createWorld(),1)
 const actions=[]
 const tile=(...args)=>args.join('|')
 const ui={p,option:({id,item},...args)=>[id,item,...args].join('|'),game:{go:q=>actions.push(q)}}
 const menu=districtMenu(ui,tile)
 root.userData.update(0,0,p)
 root.traverse(o=>{
  if(o.isMesh)assert.ok(Number.isFinite(o.geometry.boundingSphere.radius))
 })
 for(const d of districts){
  assert.ok(menu.includes(d.name))
  const seal=root.getObjectByName(d.name+' · seal'),cache=root.getObjectByName(d.name+' · cache')
  assert.equal(seal.visible,false)
  assert.equal(cache.visible,false)
  for(const m of d.merchants){
   Object.assign(p,{x:m.x,z:m.z})
   ui.subject={id:m.id}
   const page=districtMenu(ui,tile)
   assert.ok(page.includes(m.name)&&page.includes(m.boutique?'boutique-'+m.boutique:'buy-0'),m.name)
   districtGo(ui,'ward-walk-'+m.id)
   assert.equal(actions.at(-1).id,m.id)
  }
  p.wardBook={[d.id]:67}
  root.userData.update(1,0,p)
  assert.ok(seal.visible&&cache.visible)
 }
 root.traverse(o=>{o.geometry?.dispose();o.material?.dispose()})
})
