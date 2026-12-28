import {test} from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera} from 'three'
import {intent} from '../backend/protocol.mjs'
import {tuning} from '../src/voyage.js'
import {command,createWorld,dist,drain,join,persist,tick} from '../src/sim.js'
import {bounds,isOpenSea,islands,ports,hotspots,seaPath,whirlpools,lanterns} from '../src/sea.js'
import {outerPorts} from '../src/passages.js'
import {landFish} from '../src/angling.js'
import {workspace} from '../src/models/compiler.js'
import {spinners} from '../src/models/spinners.js'

const docks=[...ports,...outerPorts,...hotspots,...lanterns]
const sail=(w,n)=>{for(let j=0;j<n;j++)tick(w,1/30)}
function skiff(){
 const w=createWorld(),p=join(w,1,null,{job:'Mage'})
 Object.assign(p,{zone:'sea',x:0,z:18})
 return {w,p}
}

test('Expanded sea separates shorelines, patrol paths, hazard clusters and every boarding point',()=>{
 assert.ok((bounds.right-bounds.left)*(bounds.bottom-bounds.top)>2.5*104*96)
 for(const a of islands){
  for(const b of islands)if(a!==b)assert.ok(dist(a,b)>=a.r+b.r+6,a.name+' to '+b.name)
  for(const b of whirlpools)assert.ok(dist(a,b)>=a.r+b.radius+1.9,b.name)
  for(const b of lanterns)assert.ok(dist(a,b)>=a.r+b.patrol+3,b.name)
 }
 for(const a of whirlpools){
  for(const b of whirlpools)if(a!==b)assert.ok(dist(a,b)>=a.radius+b.radius+5)
  for(const b of docks)assert.ok(dist(a,b)>a.radius+(b.patrol||b.range),a.name+' to '+b.id)
 }
 for(const q of docks){
  const path=seaPath({x:0,z:18},q)
  assert.ok(dist(path.at(-1),q)<q.range)
  for(const v of path){
   assert.ok(isOpenSea(v.x,v.z))
   for(const a of whirlpools)assert.ok(dist(a,v)>=a.radius)
  }
 }
})

test('A charted skiff can visit all three lanterns, collect once and cross the outer waters',()=>{
 const {w,p}=skiff()
 const visits=[...lanterns,...lanterns,{x:212,z:-146},{x:-207,z:78},...outerPorts]
 for(const q of visits){
  const msg=intent({type:'walk',x:q.x,z:q.z,range:1})
  assert.ok(msg)
  command(w,1,msg)
  for(let j=0;j<1300;j++){
   tick(w,1/30)
   if(p.duel?.ambush){
    command(w,1,intent({type:'act',action:'duel',item:'leave'}))
    sail(w,6)
    command(w,1,msg)
    continue
   }
   if(!p.moving&&j>5)break
  }
  assert.ok(dist(p,q)<.5,'Missed chart point '+JSON.stringify({q,x:p.x,z:p.z}))
  if(q.creature){
   assert.equal(p.catalog['creature:'+q.creature],true)
   assert.ok(p.surge>0)
  }
 }
 assert.equal(p.inv.shard,6)
 assert.ok(!drain(w).some(e=>e.type==='startle'))
 const saved=persist(p)
 assert.ok(!('surge' in saved))
 const resume=join(createWorld(),2,saved)
 for(const q of lanterns)assert.ok(resume.catalog['relic:'+q.id])
 assert.equal(intent({type:'walk',x:0,z:bounds.top-1,range:1}),undefined)
})

test('The center of every spinner ejects a 1 HP skiff, including exact center, without NaN or a control lock',()=>{
 for(const a of whirlpools){
  const {w,p}=skiff()
  Object.assign(p,{x:a.x,z:a.z,hp:1})
  tick(w,1/30)
  assert.equal(p.hp,1)
  assert.equal(p.startled,tuning.spinner.wobble)
  assert.equal(p.spinGrace,tuning.spinner.grace)
  assert.ok(p.catalog['trap:spinner'])
  assert.ok(!('startled' in persist(p)))
  sail(w,10)
  assert.ok(dist(p,a)>a.radius,a.name)
  assert.equal(p.hp,1)
  assert.ok(isOpenSea(p.x,p.z))
  sail(w,32)
  assert.equal(p.startled,0)
  assert.equal(p.spinGrace,0)
  assert.equal(drain(w).filter(e=>e.type==='startle').length,1)
  const before=p.x
  command(w,1,{type:'move',dx:1,dz:0});sail(w,3)
  assert.ok(p.x>before)
  assert.ok(Number.isFinite(p.x+p.z+p.yaw))
 }
})

test('Inward drift precedes the burst, deliberate overlap cannot chain the hit, and sonar changes a real reel',()=>{
 const {w,p}=skiff(),a=whirlpools[0]
 Object.assign(p,{x:a.x+3,z:a.z})
 tick(w,1/30)
 assert.ok(dist(p,a)<3&&p.hp===100)
 for(let i=0;i<30&&!p.startled;i++)tick(w,1/30)
 assert.equal(p.hp,92)
 for(let j=0;j<25;j++){
  const q=whirlpools[j%2]
  p.x=q.x;p.z=q.z
  tick(w,1/30)
 }
 assert.equal(p.hp,92)
 assert.equal(drain(w).filter(e=>e.type==='startle').length,1)
 const reef=ports.find(d=>d.id==='orchid')
 Object.assign(p,{x:reef.x,z:reef.z,sonar:10})
 const result=landFish(p,{tide:6,bite:1,end:5},{time:1.68},0,()=>.41)
 assert.equal(result.kind,6)
})

test('Spinner foam shares its GPU resources and the alert and spray have a bounded lifetime',()=>{
 const w=workspace('sea'),cam=new PerspectiveCamera()
 spinners(w)
 const model=w.finalize()
 const rings=model.children.filter(m=>m.name.endsWith(' · eddy'))
 assert.equal(rings.length,whirlpools.length)
 assert.ok(rings.every(m=>m.geometry===rings[0].geometry&&m.material===rings[0].material))
 const p={x:0,z:-5,startled:1.23}
 model.userData.update(30,.05,p,cam)
 assert.ok(model.getObjectByName('Startled!').visible)
 assert.ok(model.getObjectByName('Breaking crest').visible)
 model.updateMatrixWorld(true)
 model.traverse(m=>{
  assert.ok(m.matrixWorld.elements.every(Number.isFinite))
  if(m.isMesh)assert.ok(m.geometry.attributes.position.array.every(Number.isFinite))
 })
 p.startled=0
 model.userData.update(32,.05,p,cam)
 assert.ok(!model.getObjectByName('Startled!').visible)
 assert.ok(!model.getObjectByName('Breaking crest').visible)
 for(const g of new Set(model.children.map(m=>m.geometry)))g.dispose()
 for(const m of new Set(model.children.map(m=>m.material)))m.dispose()
})
