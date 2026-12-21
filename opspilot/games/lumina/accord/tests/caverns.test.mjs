import {test} from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera,Scene} from 'three'
import {Sky} from '../src/sky.js'
import {depthPlan,trapPosition} from '../src/depth-plan.js'
import {tuning} from '../src/voyage.js'
import {buildWorld} from '../src/models/world.js'
import {depthMap} from '../src/models/depths.js'
import {deepPalette,outerStone,caveLight} from '../src/models/caverns.js'

test('Each expedition has lighting, a legible chart at every tier, and a clean transition to daylight',()=>{
 const scene=new Scene(),sky=new Sky(scene),camera=new PerspectiveCamera()
 for(const port of tuning.depth.ports){
  assert.ok(caveLight[port])
  sky.set(port,true)
  const signatures=new Set()
  for(let tier=1;tier<=tuning.depth.tiers;tier++){
   const zone='deep-'+port+'-'+tier,plan=depthPlan(zone)
   const state={time:21,hour:15,weather:'Squall',self:{zone,x:0,z:18,depth:{stage:0,runes:0,trail:[]}}}
   sky.update(state,21,.42,camera)
   assert.ok(sky.ambient.intensity>0)
   assert.equal(sky.vault.u.storm.value,0)
   assert.equal(scene.fog.color.getHex(),caveLight[port][0])
   const labels=[]
   const ctx={save(){},restore(){},fillRect(){},beginPath(){},arc(){},fill(){},strokeText(){},fillText(name){labels.push(name)}}
   depthMap(ctx,state,true)
   assert.ok(labels.includes(plan.runes[0]?.name||'Rune'))
   assert.ok(labels.includes('Tidewell'))
   if(outerStone[port])signatures.add(deepPalette(plan,outerStone[port])[1])
  }
  if(outerStone[port])assert.equal(signatures.size,tuning.depth.tiers)
  sky.set(port)
  assert.equal(sky.ambient.intensity,0)
 }
 sky.vault.dispose()
})

test('Seal progress, trap motion and personal Tidewell status track the authoritative floor state',()=>{
 const zone='deep-rime-3',world=buildWorld(zone,.42),plan=depthPlan(zone)
 const [first]=plan.runes
 const hero={x:first.x,z:first.z,depth:{stage:0,runes:0,hold:0}}
 const token=world.getObjectByName(first.name)
 assert.ok(world.getObjectByName('Light wells · rime · 3'))
 const advance=()=>world.userData.update(9,.04,hero)
 advance()
 const waiting=token.geometry.drawRange.count
 hero.depth.hold=first.hold*.71
 advance()
 assert.ok(token.geometry.drawRange.count>waiting)
 assert.ok(token.geometry.drawRange.count<=token.geometry.attributes.position.count)
 assert.equal(world.getObjectByName('Tidewell').visible,true)
 hero.depth.runes=1;hero.depth.drank=true
 advance()
 assert.equal(token.visible,false)
 assert.equal(world.getObjectByName('Tidewell').visible,false)
 for(const [i,q] of plan.traps.entries()){
  const dial=world.getObjectByName('Pulse stone '+(i+1))
  assert.deepEqual({x:dial.position.x,z:dial.position.z},trapPosition(q,9))
 }
 world.userData.dispose()
})
