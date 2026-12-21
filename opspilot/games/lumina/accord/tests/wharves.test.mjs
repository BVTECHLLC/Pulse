import test from 'node:test'
import assert from 'node:assert/strict'
import {wharves,dock} from '../src/map.js'
import {valid,path} from '../src/navigation.js'
import {createWorld,join,points,snapshot,closest} from '../src/sim.js'

test('Both wharves can be reached from the ferry and each other via the shore',()=>{
 const w=createWorld(),p=join(w,1)
 assert.deepEqual(wharves.map(q=>q.action),['shipyard','challenges'])
 for(const q of wharves){
  assert.ok(points(snapshot(w,p.id)).includes(q))
  for(const start of [dock,wharves.find(o=>o!==q)]){
   const route=path({...p,x:start.x,z:start.z},{x:q.x,z:q.z})
   assert.deepEqual(route.at(-1),{x:q.x,z:q.z})
   assert.ok(route.every(r=>valid('harbor',r.x,r.z)))
   assert.ok(route.some(r=>r.z<=20))
  }
  Object.assign(p,{x:q.x,z:q.z})
  assert.equal(closest(snapshot(w,p.id)).id,q.id)
 }
})

test('Wharf planks have bounded edges and do not open water or change other islands',()=>{
 for(const q of wharves){
  for(let z=19;z<=37;z+=.5)assert.ok(valid('harbor',q.x,z))
  for(const s of [-1,1]){
   assert.ok(valid('harbor',q.x+s*6,37))
   assert.ok(!valid('harbor',q.x+s*6.6,31))
   assert.ok(!valid('harbor',q.x+s*2,23))
  }
  assert.ok(!valid('harbor',q.x,37.6))
  assert.ok(!valid('orchid',q.x,22))
  assert.ok(!valid('settlement',q.x,31))
 }
 assert.ok(valid('harbor',-6,23)&&valid('harbor',0,24.5))
 assert.ok(!valid('harbor',0,25)&&!valid('harbor',3.85,23.86))
})
