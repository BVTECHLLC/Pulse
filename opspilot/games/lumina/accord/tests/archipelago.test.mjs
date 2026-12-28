import test from 'node:test'
import assert from 'node:assert/strict'
import {bounds,seaSurveys,islands,hotspots,isOpenSea,whirlpools,seaPath} from '../src/sea.js'
import {createWorld,join,persist,command,tick,dist} from '../src/sim.js'
import {workspace} from '../src/models/compiler.js'
import {passage} from '../src/models/passage.js'
import {intent} from '../backend/protocol.mjs'

test('All five offshore beacons can be steered to from port and one another, and discoveries survive a reconnect',()=>{
 const start={x:0,z:18}, w=createWorld(),p=join(w,11)
 Object.assign(p,{...start,zone:'sea'})
 assert.equal(seaSurveys.length,5)
 assert.ok((bounds.right-bounds.left)*(bounds.bottom-bounds.top)>48000)
 assert.ok(intent({type:'walk',x:115,z:89,range:1}))
 assert.equal(intent({type:'walk',x:0,z:bounds.bottom+1,range:1}),undefined)
 assert.ok(!seaPath(start,{x:0,z:bounds.top-1}).length)
 for(const a of seaSurveys){
  assert.ok(isOpenSea(a.x,a.z,a.range))
  for(const q of [...hotspots,...whirlpools])assert.ok(dist(a,q)>a.range+(q.range||q.radius))
  for(const b of [...seaSurveys,start])if(a!==b)assert.ok(dist(seaPath(b,a).at(-1),a)<1)
 }
 const initial=p.inv.crystal
 const visit=(world,player,dest)=>{
  const plot=()=>command(world,player.id,intent({type:'walk',x:dest.x,z:dest.z,range:1}))
  plot()
  for(let i=0;i<1300;i++){
   tick(world,1/30)
   if(player.duel?.ambush){
    command(world,player.id,intent({type:'act',action:'duel',item:'leave'}))
    for(let j=0;j<6;j++)tick(world,1/30)
    plot()
    continue
   }
   if(!player.moving&&i>5)break
  }
  assert.ok(dist(player,dest)<.55,dest.name)
  assert.ok(player.catalog['relic:'+dest.id])
 }
 for(const q of seaSurveys)visit(w,p,q)
 assert.equal(p.inv.crystal,initial+40)
 const next=createWorld(),q=join(next,13,persist(p))
 for(const dest of seaSurveys)visit(next,q,dest)
 assert.equal(q.inv.crystal,initial+40)
})

test('Migrating animals reuse rigs, track the tide and remain finite through all five approaches',()=>{
 const w=workspace('sea')
 w.quality=1
 // Unrelated props use a texture atlas, skipped in the CPU scene test.
 w.put=()=>{}
 passage(w)
 const scene=w.finalize(),rays=scene.children.filter(o=>o.name==='Moon manta')
 assert.ok(rays.length>=2)
 assert.equal(rays[0].geometry,rays[1].geometry)
 const orca=scene.getObjectByName('Orca')
 assert.equal(orca.children.length,2)
 const geometries=new Set(),materials=new Set()
 for(const [i,p] of [{x:0,z:18},...seaSurveys].entries()){
  scene.userData.update(i*4.2,.033,p)
  scene.updateMatrixWorld(true)
  if(i===0)assert.ok(rays[0].visible&&orca.visible)
  if(i>0)assert.ok(scene.getObjectByName(p.name+' · discovery').visible)
  scene.traverse(o=>{
   assert.ok(o.matrixWorld.elements.every(Number.isFinite))
   if(!o.isMesh)return
   if(!geometries.has(o.geometry))assert.ok(o.geometry.attributes.position.array.every(Number.isFinite))
   geometries.add(o.geometry)
   materials.add(o.material)
  })
 }
 for(const g of geometries)g.dispose()
 for(const m of materials)m.dispose()
})
