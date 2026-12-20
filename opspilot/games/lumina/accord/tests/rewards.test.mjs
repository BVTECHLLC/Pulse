import test from 'node:test'
import assert from 'node:assert/strict'
import {Scene,Matrix4,Vector3} from 'three'
import {Effects} from '../src/effects.js'
import {rewardColors} from '../src/models/rewards.js'
import {rarities} from '../src/voyage.js'

test('A cone and lane display authoritative extents, facing and progress before impact',()=>{
  const fx=new Effects(new Scene()), yaw=1.41
  const base={x:5,z:3,zone:'deep-caldera-3',yaw,delay:2,t:.5,r:3}
  const s={self:base,hazards:[
    {...base,id:'a',shape:'cone',halfAngle:.76},
    {...base,id:'b',shape:'lane',halfWidth:1.2,halfLength:3},
    {...base,id:'c',cancelled:true},
  ]}
  fx.update(s,.05,.01)
  const g=fx.glyphs,trans=new Matrix4()
  assert.equal(g.mesh.count,2)
  assert.ok(Math.abs(g.params.getW(0)-.76)<1e-5)
  for(let i=0;i<2;i++){
    assert.equal(g.params.getX(i),10+i)
    assert.equal(g.params.getY(i),.75)
    g.mesh.getMatrixAt(i,trans)
    const pos=new Vector3(0,1,0).applyMatrix4(trans)
    assert.ok(Math.abs(pos.x-(5+3*Math.sin(yaw)))<1e-5)
    assert.ok(Math.abs(pos.z-(3+3*Math.cos(yaw)))<1e-5)
    const edge=new Vector3(1,0,0).applyMatrix4(trans)
    assert.ok(Math.abs(Math.hypot(edge.x-5,edge.z-3)-(i?1.2:3))<1e-5)
  }
  fx.dispose()
})

test('One coffer per traveler opens on server time, reuses geometry, and clears on exit',()=>{
  const scene=new Scene(),fx=new Effects(scene)
  const reward={zone:'deep-gale-1',x:0,z:-28,portal:{x:-3,z:-28},altar:{x:3,z:-28}}
  const s={self:{zone:reward.zone,x:1,z:-28,reward},time:10}
  fx.event({type:'victory',x:0,z:-28,boss:true})
  fx.update(s,1,.84)
  const {root,lid,portal,altar}=fx.rewards
  assert.equal(fx.clock,.05)
  assert.ok(root.visible&&portal.visible&&altar.visible)
  assert.ok(lid.rotation.x===0)
  assert.ok(fx.lightSprites.mesh.count>0)
  const objects=[]
  root.traverse(o=>{
    if(!o.isMesh)return
    objects.push(o)
    for(const a of Object.values(o.geometry.attributes))assert.ok(a.array.every(Number.isFinite))
  })
  assert.equal(objects.length,5)
  assert.ok(objects.reduce((n,o)=>n+o.geometry.attributes.position.count/3,0)<3200)
  for(const rarity of rarities){
    assert.ok(rewardColors[rarity])
    Object.assign(reward,{rarity,opened:true,openedAt:10})
    fx.event({type:'chest',rarity,x:0,z:-28})
    s.time=10.24;fx.update(s,.04,.78)
    assert.ok(lid.rotation.x<-.5&&lid.rotation.x>-1.96)
    s.time=11;fx.update(s,.04,.34)
    assert.equal(lid.rotation.x,-1.96)
    assert.equal(root,fx.rewards.root)
    for(const b of fx.batches){
      assert.ok(b.mesh.count<=b.capacity)
      assert.ok(b.mesh.instanceMatrix.array.every(Number.isFinite))
    }
  }
  s.self.zone='harbor';fx.update(s,.04,.78)
  assert.equal(root.visible,false)
  let geometryDisposals=0,materialDisposals=0
  for(const m of objects)m.geometry.addEventListener('dispose',()=>geometryDisposals++)
  objects[0].material.addEventListener('dispose',()=>materialDisposals++)
  fx.dispose()
  assert.equal(geometryDisposals,objects.length)
  assert.equal(materialDisposals,1)
  assert.equal(scene.children.length,0)
})
