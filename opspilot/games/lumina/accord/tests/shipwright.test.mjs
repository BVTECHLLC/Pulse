import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Group,Box3} from 'three'
import {dock} from '../src/map.js'
import {intent} from '../backend/protocol.mjs'
import {createWorld,join,command,tick,persist,snapshot} from '../src/sim.js'
import {hulls,fleetAct,fleetStats} from '../src/fleet.js'
import {rider} from '../src/models/riding.js'
import {createTraveler} from '../src/models/traveler.js'
import {shipyard} from '../src/shipyard.js'

test('Hull selection survives a crossing and relog without leaking private unlocks or changing damage',()=>{
 const w=createWorld(),p=join(w,1,{fleet:{hull:'raider'}}),q=join(w,2)
 assert.equal(p.fleet.hull,undefined)
 const choose=item=>{
  command(w,p.id,intent({type:'act',action:'fleet',id:'hull',item}))
  tick(w,.15)
 }
 p.skills.fishing=13
 const fit=fleetStats(p)
 for(const h of hulls){
  choose(h.id)
  assert.equal(p.fleet.hull||'swift',h.id)
  assert.ok(shipyard({p}).includes('data-go="fit-hull-'+h.id+'" aria-pressed="true"'))
  assert.deepEqual(fleetStats(p),fit)
 }
 choose('turtle')
 choose('raider')
 assert.equal(p.fleet.hull,'turtle')
 for(const player of [p,q]){
  Object.assign(player,dock)
  command(w,player.id,intent({type:'act',action:'boat',id:'dock'}))
  assert.equal(player.zone,'sea')
 }
 const other=snapshot(w,q.id).players.find(a=>a.id===1)
 assert.deepEqual(other.fleet,{skin:'star',dye:'original',hull:'turtle',...fit})
 const restored=join(createWorld(),3,persist(p))
 assert.deepEqual(restored.fleet,p.fleet)
 restored.duel={naval:true}
 fleetAct(restored,{id:'hull',item:'frigate'})
 assert.equal(restored.fleet.hull,'turtle')
})

test('Ships swap their geometry, remain bounded through cannon recoil and release old buffers',()=>{
 const actor=new Group()
 actor.userData.update=()=>{}
 const boat=rider(actor,{zone:'sea'})
 const seen=new Set()
 let released=0
 for(const [i,kind] of ['swift','turtle','catamaran','frigate','raider'].entries()){
  const p={id:kind==='raider'?-2:1,fleet:{hull:kind,skin:'star',dye:'iris',armor:3,cannon:3},
   duel:{naval:true,fit:{armor:1,cannon:2},aim:.91,maxHp:100,hp:80}}
  for(let n=0;n<9;n++)boat.userData.update(.05,1,p)
  boat.userData.fire(.63)
  boat.userData.update(.04,1,p)
  const keel=boat.getObjectByName(i?'Keel · '+kind:'Honeybell skiff')
  keel.geometry.addEventListener('dispose',()=>released++)
  seen.add(keel.geometry.attributes.position.count)
  assert.equal(released,i)
  assert.ok(boat.getObjectByName('Deck cannon 2').visible)
  assert.ok(boat.getObjectByName('Hull plating 1'))
  if(kind==='raider')assert.ok(boat.getObjectByName('Insignia · Blackwake'))
  const bounds=new Box3().setFromObject(boat.children[0],true)
  assert.ok(bounds.max.y<4.7&&bounds.min.y> -1.9)
  assert.ok(bounds.max.x<2.6&&bounds.min.x> -2.6)
  let draws=0,triangles=0
  boat.traverseVisible(o=>{
   if(!o.isMesh)return
   draws++
   triangles+=o.geometry.attributes.position.count/3
   for(const a of Object.values(o.geometry.attributes))assert.ok(a.array.every(Number.isFinite))
  })
  assert.ok(draws<=9&&triangles<10500,kind)
 }
 assert.equal(seen.size,5)
 boat.userData.dispose()
 assert.equal(released,5)
})

test('Every roster build stows gear and holds the helm without rebaking idle poses',()=>{
 for(let build=0;build<4;build++){
  const look={job:1,hero:2,palette:1,skin:2,hair:1,build,race:build,kit:3}
  const token=createTraveler(look,{zone:'sea',outfit:'winter'})
  const mesh=token.group.children[0]
  const boat=rider(token.group,{zone:'sea',fleet:{hull:'turtle'}})
  const position=mesh.geometry.attributes.position,version=position.version
  for(let i=0;i<6;i++)boat.userData.update(.03,i*.03)
  assert.ok(mesh.geometry.drawRange.count<mesh.geometry.index.count)
  assert.ok(position.array.every(Number.isFinite))
  assert.equal(position.version,version)
  boat.userData.dispose()
 }
})

test('Tideback strokes move on the open water and stay still under reduced motion',()=>{
 for(const reduced of [false,true]){
  const actor=new Group()
  actor.userData={update(){},play(){}}
  const boat=rider(actor,{zone:'sea',fleet:{hull:'turtle'}},reduced)
  boat.userData.play('run')
  boat.userData.update(.05,.1)
  const fin=boat.getObjectByName('Tideback flippers')
  const start=fin.rotation.z
  boat.position.z=.6
  boat.userData.update(.05,.15)
  assert.equal(fin.rotation.z===start,reduced)
  boat.userData.dispose()
 }
})
