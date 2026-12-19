import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Box3,Vector3} from 'three'
import {creature} from '../src/models/creatures.js'
import {initCombat} from '../src/combat.js'

test('Nine procedural rigs have bounded draw counts, distinct silhouettes and finite geometry in every pose',()=>{
  const world={}
  initCombat(world)
  const types=new Map(world.enemies.filter(m=>!m.skin).map(m=>[m.kind,m]))
  const sizes=new Set()
  assert.equal(types.size,9)
  for(const [kind,m] of types){
    const model=creature(kind)
    let calls=0,triangles=0
    model.traverse(o=>{
      if(!o.isMesh)return
      calls++
      triangles+=o.geometry.attributes.position.count/3
      for(const attribute of Object.values(o.geometry.attributes))assert.equal(attribute.array.every(Number.isFinite),true)
    })
    assert.ok(calls<=14&&calls>=4)
    assert.ok(triangles<2400)
    for(const state of ['idle','patrol','chase','windup','transition','enrage','strike','stagger','dead']){
      const hp=state==='dead'?0:m.hp
      model.userData.update({...m,state,hp,death:.2},.05)
      const box=new Box3().setFromObject(model,true)
      assert.ok(Number.isFinite(box.max.length()+box.min.length()))
      if(state==='idle'){
        assert.ok(box.min.y>=m.y-.02&&box.min.y<m.y+1)
        const size=box.getSize(new Vector3())
        assert.ok(size.y>=1&&size.y<5)
        sizes.add([size.x,size.y,size.z].map(n=>n.toFixed(1)).join(','))
      }
    }
    model.userData.update({...m,hp:0,state:'dead',death:1},.05)
    assert.equal(model.visible,false)
    model.userData.dispose()
  }
  assert.equal(sizes.size,9)
})

test('Repeated fighters reuse geometry, with independent poses and impact flashes',()=>{
  const a=creature('brawler'),b=creature('brawler')
  const one=a.getObjectByProperty('isMesh',true),two=b.getObjectByProperty('isMesh',true)
  assert.equal(one.geometry,two.geometry)
  assert.notEqual(one.material,two.material)
  const m={hp:30,x:1,z:5,yaw:.2,phase:1,state:'windup'}
  a.userData.update({...m,hit:.14},.08)
  b.userData.update({...m,state:'idle'},.08)
  assert.notEqual(one.material.emissive.r,two.material.emissive.r)
  assert.notEqual(a.getObjectByName('arm1').rotation.x,b.getObjectByName('arm1').rotation.x)
  a.userData.dispose()
  b.userData.dispose()
})
