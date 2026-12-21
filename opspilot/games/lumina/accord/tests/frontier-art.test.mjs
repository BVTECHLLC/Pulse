import {test} from 'node:test'
import assert from 'node:assert/strict'
import {outer} from '../src/frontier.js'
import {frontierSolids} from '../src/frontier-solids.js'
import {path,valid} from '../src/navigation.js'
import {workspace} from '../src/models/compiler.js'
import {frontierScene} from '../src/models/frontiers.js'

test('Outer island architecture leaves a clear lane and a route from the ferry to every quest point',()=>{
 for(const [zone,d] of Object.entries(outer)){
  for(const {x,z} of frontierSolids[zone])assert.equal(valid(zone,x,z),false)
  for(let z=-22;z<15;z++)for(let x=-7.7;x<=7.7;x+=.5)assert.ok(valid(zone,x,z))
  for(const q of [...d.npcs,...d.sites,d.cave]){
   const steps=path({zone,x:0,z:22},q)
   const last=steps.at(-1)
   assert.ok(last&&Math.hypot(last.x-q.x,last.z-q.z)<.6,zone+' '+q.name)
  }
 }
})

test('Outer island residents animate, marks follow quest progress and the cave stays hidden until opened',()=>{
 for(const [zone,d] of Object.entries(outer))for(const quality of [.45,1]){
  const w=workspace(zone)
  w.quality=quality
  w.b.simple=quality<.64
  assert.ok(frontierScene(w))
  const root=w.finalize(),part=name=>root.getObjectByName(name)
  const progress={taken:false,open:false,marks:[1,0,1]}
  const p={zone,x:0,z:18,frontier:{[zone]:progress}}
  const update=()=>root.userData.update(8,.04,p,null,quality)
  update()
  for(const {name} of d.npcs){
   const resident=part(name)
   assert.ok(resident.visible)
   assert.ok(part(name+' · face').position.y>1)
   assert.ok(part(name+' · paw').rotation.z!==0)
  }
  for(const {name} of d.sites)assert.equal(part(name).visible,false)
  const gate=part(d.name+' · secret entrance'),iris=part(d.name+' · descent')
  assert.equal(gate.visible,false)
  assert.equal(iris.visible,false)
  progress.taken=true
  update()
  d.sites.forEach(({name},i)=>{
   assert.ok(part(name).visible)
   assert.equal(part(name+' · attuned').visible,!!progress.marks[i])
  })
  assert.equal(gate.visible,false)
  progress.open=true
  update()
  assert.ok(gate.visible&&iris.visible)
  for(const {name} of d.sites)assert.equal(part(name).visible,false)
  root.updateMatrixWorld(true)
  let meshes=0,triangles=0
  root.traverse(m=>{
   if(!m.isMesh)return
   assert.ok(m.matrixWorld.elements.every(Number.isFinite))
   assert.ok(m.geometry.attributes.position.array.every(Number.isFinite))
   meshes++
   triangles+=(m.geometry.index||m.geometry.attributes.position).count/3
   m.geometry.dispose()
   m.material.dispose()
  })
  assert.ok(meshes<=60)
  assert.ok(triangles<(w.b.simple?28000:40000),zone+' '+triangles)
 }
})
