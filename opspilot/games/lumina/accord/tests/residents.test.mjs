import test from 'node:test'
import assert from 'node:assert/strict'
import {villager} from '../src/models/folk.js'
import {traders} from '../src/districts.js'
import {npcList} from '../src/town.js'
import {bellCast} from '../src/bellspire.js'
import {outer} from '../src/frontier.js'
import {ateliers} from '../src/frontier-houses.js'
import {dockResident} from '../src/models/frontier-folk.js'
import {themes} from '../src/models/frontiers.js'
import {workspace} from '../src/models/compiler.js'

test('Every named harbor, market and castle character has a complete articulated model without a downloaded rig',()=>{
 const people=[...npcList(),...traders,...['glassfin','wicklight','bellspire','belfry'].flatMap(zone=>bellCast({zone}))]
 assert.equal(new Set(people.map(n=>n.id)).size,people.length)
 for(const [i,n] of people.entries()){
  const model=villager(n,i),u=model.userData
  let draws=0,triangles=0
  model.traverse(mesh=>{
   if(!mesh.isMesh)return
   draws++
   triangles+=mesh.geometry.index.count/3
   for(const attribute of Object.values(mesh.geometry.attributes))assert.ok(attribute.array.every(Number.isFinite),n.name)
  })
  assert.ok(draws<=11&&triangles<9800,n.name+' '+triangles)
  for(const part of ['body','face','eyes','hat','tool','arm','boot'])assert.ok(model.getObjectByName(n.id+' · '+part),n.name+' '+part)
  for(const action of ['walk','idle','attack','hit','death']){
   u.play(action)
   u.update(.125)
   model.updateMatrixWorld(true)
   model.traverse(m=>assert.ok(m.matrixWorld.elements.every(Number.isFinite)))
  }
  u.dispose();u.dispose()
 }
})

test('A close player draws the speaker’s gaze without relocating the interaction point or turning other instances',()=>{
 const n={...npcList().find(q=>q.id==='ivo'),x:0,z:0,yaw:0,moving:false}
 const first=villager(n),second=villager(n)
 assert.equal(first.getObjectByName('ivo · face').geometry,second.getObjectByName('ivo · face').geometry)
 const u=first.userData,body=first.children[0]
 function approach(x,z){
  u.watch({x,z},n)
  for(let j=0;j<15;j++)u.update(.065)
 }
 approach(.03,-2)
 const angle=body.rotation.y
 assert.ok(angle>3)
 approach(-.03,-2)
 assert.ok(Math.abs(body.rotation.y-angle)<.05)
 approach(0,14)
 assert.ok(Math.cos(body.rotation.y)>.99)
 assert.equal(first.position.length(),0)
 assert.equal(second.children[0].rotation.y,0)
 first.userData.dispose();second.userData.dispose()
})

test('All 15 guides and 40 workshop keepers carry a tool and track visitors with animated eyes',()=>{
 const gear=new Set()
 for(const t of Object.values(outer)){
  const workshops=Object.values(ateliers).filter(h=>h.port===t.id).map(h=>h.resident)
  assert.equal(workshops.length,8)
  for(const group of [t.npcs,workshops]){
   const w=workspace(t.id)
   group.forEach((n,i)=>dockResident(w,{id:t.id,...themes[t.id]},n,i))
   const scene=w.finalize()
   for(const n of group){
    const model=scene.getObjectByName(n.name)
    assert.ok(model.userData.instrument)
    gear.add(model.userData.instrument)
    const eyes=model.getObjectByName(n.name+' · gaze')
    scene.userData.update(2.74,.05,n)
    assert.ok(model.visible)
    assert.ok(eyes.scale.y>0)
    scene.userData.update(3,.05,{x:60,z:80})
    assert.equal(model.visible,false)
   }
   scene.traverse(m=>m.geometry?.dispose())
  }
 }
 assert.ok(gear.size>=20)
})
