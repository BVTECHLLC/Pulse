import test from 'node:test'
import assert from 'node:assert/strict'
import {Scene} from 'three'
import {createWorld,join,command,snapshot,jobs} from '../src/sim.js'
import {createTraveler} from '../src/models/traveler.js'
import {travelerKey} from '../src/appearance.js'
import {View} from '../src/view.js'

const look={cat:true,job:1,palette:3,hero:2,hair:2,skin:1,build:2,cut:3,mark:1,iris:4,adorn:1,kit:0}
const makeView=()=>Object.assign(Object.create(View.prototype),{
 scene:new Scene(),actors:new Map(),profile:{reduceMotion:false},state:{time:1},shadow(){}
})

test('The same roster cat draws, parries, tumbles, falls, respawns and sheathes in every class',()=>{
 for(const job of jobs){
  const view=makeView()
  const player={id:3,x:1,z:2,yaw:0,hp:100,zone:'harbor',look,job,mode:'farm',outfit:'winter',gear:3}
  const step=patch=>view.person(Object.assign(player,patch),.05,true)
  const body=step({}),mesh=body.children[0],geometry=mesh.geometry,positions=geometry.attributes.position
  const before=positions.array.slice(),tool=mesh.children[0]
  assert.equal(body.name,'Moon cat')
  assert.equal(tool.visible,false)
  for(const state of [{mode:'fight'},{attack:.3},{attack:0,block:true},{block:false,roll:.4},{hp:0,roll:0},{hp:85},{mode:'farm'}]){
   for(let f=0;f<10;f++){
    assert.equal(step(state),body)
    assert.equal(body.children[0].geometry,geometry)
    assert.equal(geometry.attributes.position,positions)
    body.updateMatrixWorld(true)
    assert.ok(tool.matrixWorld.elements.every(Number.isFinite))
    if(state.attack>0&&f===2)assert.notDeepEqual(positions.array,before)
   }
   if(state.mode==='fight'){
    const version=positions.version
    step({})
    assert.equal(positions.version,version,'idle combat reuses existing GPU buffers')
   }
   assert.equal(tool.visible,player.mode==='fight'&&player.hp>0)
   assert.ok(positions.array.every(Number.isFinite))
  }
  assert.equal(geometry.drawRange.count,geometry.index.count)
  assert.deepEqual(positions.array,before)
  body.userData.dispose()
 }
})

test('Peers see the selected cat through a battle and at the helm without private save fields',()=>{
 const w=createWorld(),p=join(w,1,{look:{...look,privateData:'hidden'}}),friend=join(w,2)
 const view=makeView(),peer=()=>snapshot(w,friend.id).players[0]
 assert.deepEqual(peer().look,look)
 assert.equal(peer().inv,undefined)
 const start=view.person(peer(),.04)
 command(w,1,{type:'act',action:'mode'})
 assert.equal(peer().mode,'fight')
 assert.equal(view.person(peer(),.04),start)
 assert.equal(start.name,'Moon cat')
 p.zone=friend.zone='sea'
 p.mode='farm'
 const boat=view.person(peer(),.04)
 assert.ok(boat.getObjectByName('Moon cat'))
 assert.ok(start.parent===null)
 boat.userData.dispose()
})

test('Mounted cats use the exact roster appearance with a seated stance and stowed hand prop',()=>{
 const traveler=createTraveler(look,{mount:'elk'})
 const mesh=traveler.group.children[0]
 traveler.group.userData.update(.04)
 assert.equal(traveler.group.name,'Moon cat')
 assert.ok(mesh.geometry.drawRange.count<mesh.geometry.index.count)
 assert.ok(mesh.position.y<0)
 assert.ok(mesh.geometry.attributes.position.array.every(Number.isFinite))
 traveler.dispose()
})


test('Hares and deer show their chosen expression and fur to peers without leaking private data',()=>{
 const w=createWorld(),p=join(w,1),q=join(w,2)
 for(const race of [2,3]){
  const appearance={...look,cat:false,race,face:race,pattern:race+1}
  p.look={...appearance,account:'private'}
  const peer=snapshot(w,q.id).players.find(other=>other.id===p.id)
  assert.deepEqual(peer.look,appearance)
  for(const field of ['race','face','pattern'])
   assert.notEqual(travelerKey(appearance),travelerKey({...appearance,[field]:0}))
 }
})
