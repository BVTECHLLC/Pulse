import {initFrontier,outer} from '../src/frontier.js'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createWorld,join,persist,leave,tick,command,points,snapshot,dist} from '../src/sim.js'
import {depthPoints,depthPlan,depthFree,depthPort,depthTier,enterDepth} from '../src/depths.js'
import {depthLOS} from '../src/depth-plan.js'
import {valid,path} from '../src/navigation.js'
import {buildWorld} from '../src/models/world.js'
import {tuning} from '../src/voyage.js'

function animate(w,s){for(let i=0;i<Math.ceil(s*30);i++)tick(w,1/30)}
function act(w,p,id){command(w,p.id,{type:'act',action:'depth',id})}
function enter(w,p,zone){
 initFrontier(p)
 if(outer[zone])p.frontier[zone].open=true
 Object.assign(p,{zone},outer[zone]?.cave||tuning.depth.gate)
 act(w,p,'entry')
 assert.equal(depthPort(p.zone),zone)
 assert.equal(depthTier(p.zone),1)
 assert.ok(p.depth)
}
function route(w,p,target){
 const props=snapshot(w,p.id).props,steps=path(p,{...target,range:1},props)
 const last=steps.at(-1)||p
 assert.ok(dist(last,target)<1,p.zone+' to '+target.name)
 for(const a of steps)assert.ok(valid(p.zone,a.x,a.z)&&depthFree(p,a.x,a.z))
 return steps
}
test('All sanctums have blocked shortcuts, passable split bridges, rune gates and return routes',()=>{
 for(const port of tuning.depth.ports){
  const w=createWorld(),p=join(w,1)
  act(w,p,'entry')
  assert.equal(p.zone,'harbor')
  animate(w,.1)
  enter(w,p,port)
  const {zone}=p,plan=depthPlan(zone)
  assert.equal(plan.port,port)
  assert.equal(depthPlan(zone+'-1'),plan)
  assert.equal(depthPlan(zone+'-abc'),undefined)
  assert.equal(valid(zone,plan.breach.x,plan.breach.z),false)
  assert.equal(valid(zone,Infinity,2),false)
  assert.ok(!points(snapshot(w,1)).some(q=>q.action==='ferry'))
  const touches=()=>depthPoints({self:p}).map(a=>a.id)
  for(const rune of plan.runes){
   assert.deepEqual(touches(),['return',rune.id])
   route(w,p,rune)
   Object.assign(p,{x:rune.x,z:rune.z})
   animate(w,rune.hold+.1)
  }
  assert.deepEqual(touches(),['return','plate'])
  assert.equal(depthLOS(p,plan.boss),false)
  for(const q of plan.gates)assert.equal(depthFree(p,q.x,q.z),false)
  route(w,p,plan.plate)
  Object.assign(p,{x:plan.plate.x,z:plan.plate.z})
  animate(w,.1)
  assert.equal(p.depth.stage,1)
  assert.equal(p.catalog['trap:plate'],true)
  assert.equal(depthFree(p,plan.gates[0].x,plan.gates[0].z),true)
  route(w,p,plan.shrine)
  Object.assign(p,{x:0,z:.9})
  animate(w,.1)
  assert.equal(p.depth.lit,true)
  assert.equal(persist(p).depth,undefined)
  p.hp=0
  animate(w,2.5)
  assert.equal(p.zone,zone)
  assert.ok(p.hp>0&&dist(p,plan.shrine)<2)
  const warden=w.enemies.find(m=>m.zone===zone&&m.elite)
  assert.ok(warden)
  route(w,p,plan.warden)
  warden.hp=0;warden.state='dead';warden.timer=25
  animate(w,.1)
  assert.equal(p.depth.stage,2)
  route(w,p,plan.crossing)
  Object.assign(p,{x:0,z:-12})
  animate(w,.1)
  assert.equal(p.depth.stage,3)
  const boss=w.enemies.find(m=>m.zone===zone&&m.boss)
  assert.equal(boss.kind,plan.guardian)
  route(w,p,boss)
  Object.assign(p,{x:boss.x,z:boss.z})
  const exit=depthPoints({self:p}).find(q=>q.id==='return')
  assert.ok(route(w,p,exit).length>120)
  act(w,p,'return')
  assert.equal(p.zone,zone)
  animate(w,.4)
  Object.assign(p,{x:0,z:19})
  act(w,p,'return')
  assert.equal(p.zone,port)
  assert.equal(p.depth,undefined)
  for(const k of ['enemies','shots','hazards','props'])assert.equal(w[k].some(m=>m.zone===zone),false)
  assert.equal(w.halls.size,0)
 }
})
test('Co-op shares stage, keeps shrines personal and opens replay without clearing a looting party',()=>{
 const w=createWorld(),a=join(w,1),b=join(w,2)
 for(const p of [a,b])enter(w,p,'frost')
 const zone=a.zone,plan=depthPlan(zone)
 assert.equal(zone,b.zone)
 a.x=plan.a;a.z=11
 animate(w,.4)
 assert.equal(a.depth.stage,1);assert.equal(b.depth.stage,1)
 a.x=0;a.z=0
 animate(w,.4)
 assert.ok(a.depth.lit&&!b.depth.lit)
 const run=w.halls.get(zone)
 run.gates.stage=4
 const replay=(p,tier)=>enterDepth(w,p,'frost',tier,{emit:e=>w.events.push(e)},(zone,x,z)=>Object.assign(p,{zone,x,z}))
 replay(a,1)
 assert.notEqual(a.zone,b.zone)
 assert.equal(w.halls.size,2)
 assert.equal(a.depth.stage,0)
 assert.ok(w.enemies.some(m=>m.zone===zone))
 replay(a,5)
 const final=depthPlan(a.zone)
 for(const rune of final.runes){
  Object.assign(a,{x:rune.x,z:rune.z})
  animate(w,rune.hold+.1)
 }
 a.x=final.plate.x;a.z=final.plate.z
 animate(w,.4)
 assert.equal(w.enemies.find(m=>m.zone===a.zone).affixes.length,4)
 leave(w,1);leave(w,2)
 animate(w,.4)
 assert.equal(w.halls.size,0)
})
test('Depth meshes animate in both quality modes without non-finite transforms or runaway geometry',()=>{
 for(const port of tuning.depth.ports)for(const quality of [.5,1]){
  const scene=buildWorld('deep-'+port+'-5',quality)
  for(const stage of [0,1,2,3,4])scene.userData.update(stage*4,.05,{x:0,z:-1,depth:{stage,lit:stage>0}})
  scene.updateMatrixWorld(true)
  let count=0,tri=0
  scene.traverse(o=>{
   assert.ok(o.matrixWorld.elements.every(Number.isFinite))
   if(!o.isMesh)return
   count++
   const vertices=o.geometry.attributes.position
   assert.ok(vertices.array.every(Number.isFinite))
   tri+=(o.geometry.index?.count||vertices.count)/3
  })
  assert.ok(scene.getObjectByName('Guardian astrolabe'))
  assert.ok(count<32&&tri<28000&&tri>10000)
  scene.userData.dispose()
 }
})

test('Pointer destinations reach every objective and exit before and after opening the gates',()=>{
 for(const port of tuning.depth.ports){
  const w=createWorld(),p=join(w,1)
  // Isolate the exact network walk and interact sequence from knockback.
  p.invuln=120
  p.auto=false
  const target=id=>depthPoints({self:p}).find(q=>q.id===id)
  const walk=q=>{
   animate(w,.2)
   const {x,z,range}=q
   command(w,1,{type:'walk',x,z,range})
   for(let j=0;j<32*30&&dist(p,q)>range*.86;j++)tick(w,1/30)
   command(w,1,{type:'move',dx:0,dz:0})
   assert.ok(dist(p,q)<=range+.12,port+' · '+q.id)
   if(q.action)act(w,p,q.id)
  }
  enter(w,p,port)
  animate(w,.4)
  walk(target('return'))
  assert.equal(p.zone,port)
  animate(w,.4)
  walk(target('entry'))
  const plan=depthPlan(p.zone)
  for(const rune of plan.runes){
   walk(target(rune.id))
   animate(w,rune.hold+.1)
  }
  walk(target('plate'))
  assert.equal(p.depth.stage,1)
  walk(target('shrine'))
  assert.ok(p.depth.lit)
  walk(target('gate'))
  const warden=w.enemies.find(m=>m.zone===p.zone&&m.elite)
  Object.assign(warden,{hp:0,timer:26,state:'dead'})
  animate(w,.3)
  walk(target('crossing'))
  assert.equal(p.depth.stage,3)
  walk({...plan.boss,id:'guardian',range:2})
  assert.ok(p.catalog['trap:rune'],port)
  assert.ok(p.depth.trail.length>8&&p.depth.trail.length<=36)
  walk(target('return'))
  assert.equal(p.zone,port)
  assert.equal(w.halls.size,0)
 }
})
