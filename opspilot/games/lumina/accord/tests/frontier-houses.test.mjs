import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createWorld,join,persist,command,points,snapshot,dist,isSafe,indoors,tick} from '../src/sim.js'
import {path,valid} from '../src/navigation.js'
import {frontierSolids} from '../src/frontier-solids.js'
import {ateliers,sealGifts,districtsByPort,indoorPoints,phase,offers,sealCount} from '../src/frontier-houses.js'
import {frontierGo,frontierMenu} from '../src/frontier-panel.js'
import {buildWorld} from '../src/models/world.js'
import {intent} from '../backend/protocol.mjs'
import {record} from '../src/fleet.js'
import {items} from '../src/town.js'

const rooms=Object.values(ateliers)
function game(saved){
 const w=createWorld(),p=join(w,1,saved)
 const move=q=>{
  const course=path(p,{...q,range:Math.min(2,q.range)},snapshot(w,p.id).props)
  const end=course.at(-1)||p
  assert.ok(valid(p.zone,end.x,end.z)&&dist(end,q)<q.range,p.zone+' unreachable '+q.name)
  p.x=end.x;p.z=end.z
 }
 const act=(q,item)=>{
  w.time+=.4
  command(w,p.id,intent({type:'act',action:q.action,id:q.id,item,amount:9999}))
 }
 const enter=h=>{
  Object.assign(p,{zone:h.port,x:0,z:18.5})
  const target=points(snapshot(w,1)).find(q=>q.id===h.id)
  assert.ok(target&&target.action==='enter')
  move(target);act(target)
  assert.equal(p.zone,h.id);assert.ok(isSafe(p)&&indoors(p.zone))
 }
 return {w,p,act,move,enter}
}

test('All 40 footprints open distinct interiors, and every old address returns to the matching outdoor door',()=>{
 assert.equal(rooms.length,40)
 for(const field of ['id','name','keeper','quest','seal'])assert.equal(new Set(rooms.map(h=>h[field])).size,40,field)
 const {w,p,act,move,enter}=game()
 for(const [port,list] of Object.entries(districtsByPort)){
  assert.deepEqual(list.map(h=>h.foot),frontierSolids[port])
  for(const h of list){
   assert.ok(valid(port,h.door.x,h.door.z))
   enter(h)
   assert.equal(points(snapshot(w,1)).length,4)
   for(const q of indoorPoints(h).slice(1))move(q)
   const exit=indoorPoints(h)[0]
   move(exit);act(exit)
   assert.equal(p.zone,port)
   assert.equal(dist(p,h.door),0)
   assert.equal(p.counts['enter:'+h.id],1)
  }
 }
})

test('Every room has a reachable merchant with a server-priced transaction, replay-safe work, a personal cache and persistent discount',()=>{
 for(const h of rooms){
  const {w,p,act,move,enter}=game()
  p.inv.crystal=800
  enter(h)
  const other=join(w,2)
  Object.assign(other,{zone:p.zone,x:p.x,z:p.z})
  assert.equal(snapshot(w,1).players.length,1)
  const host=h.resident
  act(host,'begin')
  assert.equal(phase(p,h),0,'Remote interaction rejected')
  move(host)
  const menu=offers(p,h)
  for(let index=0;index<menu.length;index++){
   const {item,key,cost}=offers(p,h)[index]
   assert.ok(items[key],key)
   assert.ok(cost>0&&cost>items[key].sell)
   const n=p.inv[key]||0,balance=p.inv.crystal
   act(host,item);act(host,item)
   assert.equal(p.inv.crystal,balance-cost);assert.equal(p.inv[key],n+1)
  }
  act(host,'begin');act(host,'begin')
  assert.equal(phase(p,h),1)
  assert.equal(w.rewardCheckpoint,true)
  const task=h.stations[h.order[0]],next=h.stations[h.order[1]]
  move(next);act(next,'work-2');act(next,'search')
  assert.equal(phase(p,h),1)
  move(task)
  if(h.need){
   assert.ok(districtsByPort[h.port].some(q=>q.stock.includes(h.need)))
   p.inv[h.need]=0
   act(task,'work-1');assert.equal(phase(p,h),1)
   p.inv[h.need]=2
  }
  act(task,'work-1');act(task,'work-1')
  if(h.need)assert.equal(p.inv[h.need],1)
  assert.equal(phase(p,h),2)
  const before=p.inv.crystal
  move(next);act(next,'work-2');act(next,'work-2')
  assert.equal(phase(p,h),3)
  assert.equal(p.counts['quest:'+h.id],1)
  assert.equal(record(p).quests,1)
  assert.equal(p.inv.crystal,before+(h.need?16:9))
  const miss=h.stations[h.stash==='a'?'b':'a'],hit=h.stations[h.stash]
  move(miss);act(miss,'search');assert.equal(phase(p,h),3)
  const num=p.inv[h.loot]||0
  move(hit);act(hit,'search');act(hit,'search')
  assert.equal(phase(p,h),4)
  assert.equal(p.inv[h.loot],num+1);assert.equal(sealCount(p,h.port),1)
  assert.equal(phase(other,h),0)
  const reload=game(JSON.stringify(persist(p)))
  assert.equal(reload.p.zone,h.id)
  reload.act(hit,'search')
  assert.equal(phase(reload.p,h),4)
  assert.equal(reload.p.inv[h.loot],num+1)
  assert.deepEqual(reload.p.inv,p.inv)
  for(const [i,o] of offers(reload.p,h).entries()){
   assert.ok(o.cost<menu[i].cost&&o.cost>items[o.key].sell)
  }
 }
})

test('Every directory entry and workshop walkthrough uses actual host point IDs, and the guided route can be walked on touch',()=>{
 const {p,w,act}=game()
 let walk,opts=[]
 const ui={modal:'frontier',p,s:snapshot(w,1),option:(q,label)=>{opts.push(q);return label},game:{go:q=>walk=q}}
 // Match client.go(), including the arrival tolerance and the stop command.
 function go(target){
  walk=null
  const k='isle-'+target.id
  assert.ok(frontierMenu(ui).includes(k),k)
  frontierGo(ui,k)
  assert.equal(walk.id,target.id)
  w.time+=.35
  command(w,1,intent({type:'walk',x:walk.x,z:walk.z,range:walk.range}))
  for(let i=0;i<540&&dist(p,walk)>=walk.range*.86;i++)tick(w,1/30)
  command(w,1,{type:'move',dx:0,dz:0})
  assert.ok(dist(p,walk)<=walk.range,walk.name+' · '+p.zone+' · '+dist(p,walk))
  ui.subject=walk
 }
 function select(item){
  opts=[]
  frontierMenu(ui)
  const q=opts.find(o=>o.item===item)
  assert.ok(q,item+' in '+p.zone)
  act(q,q.item)
 }
 for(const h of rooms){
  Object.assign(p,{x:0,z:18.5,zone:h.port,hp:p.maxHp,invuln:120,mode:'farm'})
  ui.subject=null
  go(h.door);act(h.door)
  assert.equal(p.zone,h.id)
  ui.subject=null
  if(h.need)p.inv[h.need]=1
  go(h.resident);select('begin')
  go(h.stations[h.order[0]]);select('work-1')
  go(h.stations[h.order[1]]);select('work-2')
  if(ui.subject.slot!==h.stash)go(h.stations[h.stash])
  select('search')
  assert.ok(frontierMenu(ui).includes(h.seal))
 }
 assert.equal(record(p).quests,40)
 for(const gift of Object.values(sealGifts))assert.equal(p.inv[gift],1)
})

test('All shops draw animated keepers, detailed workstations and a hidden glint under both quality budgets',()=>{
 for(const h of rooms)for(const quality of [.45,1]){
  const scene=buildWorld(h.id,quality)
  const p={x:0,z:2.6,frontier:{[h.port]:{shops:[]}}}
  const update=()=>scene.userData.update(7,.05,p,null,quality)
  update()
  for(const q of indoorPoints(h).slice(1))assert.ok(scene.getObjectByName(q.name)?.visible,q.name)
  const glint=scene.getObjectByName(h.seal)
  assert.equal(glint.visible,false)
  p.frontier[h.port].shops[h.index]=3
  update();assert.equal(glint.visible,true)
  p.frontier[h.port].shops[h.index]=4
  update();assert.equal(glint.visible,false)
  scene.updateMatrixWorld(true)
  let parts=0,triangles=0
  scene.traverse(m=>{
   if(!m.isMesh)return
   assert.ok(m.matrixWorld.elements.every(Number.isFinite))
   assert.ok(m.geometry.attributes.position.array.every(Number.isFinite))
   parts++
   triangles+=m.geometry.attributes.position.count/3
  })
  assert.ok(parts<=14&&triangles<13500,h.name+' · '+parts+' · '+triangles)
  scene.userData.dispose()
 }
})
