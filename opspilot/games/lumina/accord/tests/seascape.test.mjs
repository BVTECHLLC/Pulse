import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Box3,Group,Scene} from 'three'
import {creature} from '../src/models/creatures.js'
import {rider} from '../src/models/riding.js'
import {seaSurface} from '../src/models/tidewater.js'
import {Effects} from '../src/effects.js'

test('The new guardian and ray rigs keep bounded mesh counts through a fight',()=>{
  for(const kind of ['briar','admiral','oracle','ray']){
    const g=creature(kind,kind)
    let triangles=0,draws=0
    g.traverse(o=>{
      if(!o.isMesh)return
      draws++
      triangles+=o.geometry.attributes.position.count/3
      for(const a of Object.values(o.geometry.attributes))assert.ok(a.array.every(Number.isFinite))
    })
    assert.ok(triangles<2400&&draws<=14,kind)
    for(const state of ['idle','chase','windup','strike','stagger','enrage']){
      g.userData.update({x:0,z:0,yaw:0,hp:100,phase:3,state},.09)
      const bounds=new Box3().setFromObject(g,true)
      assert.ok(Number.isFinite(bounds.min.length()+bounds.max.length()))
      assert.ok(bounds.max.y<5.2&&bounds.min.y>-.65)
    }
    g.userData.dispose()
  }
})

test('Two skiffs share the sea clock and have independent wake controls',()=>{
  const scene=new Group(),anim=[]
  seaSurface({scene,anim,quality:.4})
  anim[0](64)
  const geo=scene.children[0].geometry
  assert.ok(geo.attributes.coast.array.every(Number.isFinite))
  const boats=['run','idle'].map(action=>{
    const dummy=new Group()
    dummy.userData={play(){},update(){},dispose(){}}
    const g=rider(dummy,{zone:'sea'})
    g.userData.play(action)
    g.userData.update(.08,64)
    return g
  })
  const [moving,still]=boats.map(o=>o.getObjectByName('Foam ribbons'))
  assert.equal(moving.material.uniforms.tide.value,64)
  assert.equal(still.material.uniforms.tide.value,64)
  assert.equal(moving.visible,true)
  assert.equal(still.visible,false)
  assert.equal(moving.geometry,still.geometry)
  for(const o of boats)o.userData.dispose()
  geo.dispose()
  scene.children[0].material.dispose()
})

test('Boss motifs retain the danger warning and cooperative strikes recycle graphics',()=>{
  const fx=new Effects(new Scene())
  const hazards=['cannon','bloom','vortex'].map((kind,id)=>({id,kind,x:id,z:1,delay:1,t:.5,r:3}))
  const s={self:{id:'a',x:0,z:1},hazards}
  fx.event({type:'attack',x:0,z:1,bolt:'star',skyhook:true,tx:1,ty:4,tz:2})
  fx.event({type:'skill',x:0,z:1,r:2.6,duet:true,element:'storm'})
  fx.update(s,.04,1)
  const g=fx.glyphs
  assert.ok(g.mesh.count>=6)
  assert.deepEqual(Array.from({length:6},(_,i)=>g.params.getX(i)),[1,1,1,9,7,8])
  assert.ok(fx.lightSprites.mesh.count>0)
  for(const batch of fx.batches)assert.ok(batch.mesh.instanceMatrix.array.every(Number.isFinite))
  for(let i=0;i<30;i++)fx.update({self:s.self},.1,.3)
  assert.ok(fx.batches.every(b=>!b.mesh.visible))
  fx.dispose()
})
