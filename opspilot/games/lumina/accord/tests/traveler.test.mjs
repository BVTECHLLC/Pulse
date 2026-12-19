import test from 'node:test'
import assert from 'node:assert/strict'
import {createTraveler,travelerKey} from '../src/models/traveler.js'
import {actor} from '../../vale/actors.js'
import {builder} from '../../vale/geometry.js'

test('Harbor workwear matches the original human and moon cat meshes with bounded reusable poses',t=>{
 const work=new Set()
 const before=[globalThis.requestIdleCallback,globalThis.cancelIdleCallback]
 globalThis.requestIdleCallback=fn=>{work.add(fn);return fn}
 globalThis.cancelIdleCallback=fn=>work.delete(fn)
 t.after(()=>{[globalThis.requestIdleCallback,globalThis.cancelIdleCallback]=before})
 for(const cat of [false,true]){
  const look={job:1,palette:2,hero:3,hair:1,skin:3,build:1,cut:3,iris:2,adorn:2,mark:2,kit:3,cat}
  const b=builder()
  actor(b,2,0,'idle',false,3,3,1,1,true,undefined,undefined,cat,look)
  const traveler=createTraveler(look),mesh=traveler.group.children[0],u=traveler.group.userData
  const {position,color,normal}=mesh.geometry.attributes
  assert.equal(position.count,b.data.length/9)
  assert.equal(mesh.scale.x,.836)
  assert.notEqual(traveler.key,travelerKey({...look,cut:1}))
  assert.notEqual(traveler.key,travelerKey({...look,cat:!cat}))
  const start=position.array.slice()
  assert.ok(start.every((x,i)=>Math.abs(x-b.data[9*Math.floor(i/3)+i%3])<=1/8192))
  let count=0
  while(work.size){
   assert.equal(work.size,1)
   const [task]=work
   work.delete(task);task()
   assert.ok(++count<=8)
  }
  u.play('run')
  u.update(.03,.17)
  assert.notDeepEqual(position.array,start)
  assert.equal(mesh.geometry.attributes.position,position)
  assert.equal(mesh.geometry.attributes.color,color)
  assert.ok(normal.array.every(Number.isFinite))
  u.play('idle')
  u.update(.03,0,true)
  assert.notDeepEqual(position.array,start)
  u.update(.03)
  assert.deepEqual(position.array,start)
  let releases=0
  for(const resource of [mesh.geometry,mesh.material])resource.addEventListener('dispose',()=>releases++)
  traveler.dispose();traveler.dispose()
  assert.equal(releases,2)
  const early=createTraveler(look)
  assert.equal(work.size,1)
  early.dispose()
  assert.equal(work.size,0)
 }
})
