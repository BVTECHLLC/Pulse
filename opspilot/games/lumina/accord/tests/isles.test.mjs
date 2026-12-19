import test from 'node:test'
import assert from 'node:assert/strict'
import {createWorld,join,snapshot,command,persist,points,dist} from '../src/sim.js'
import {valid,path} from '../src/navigation.js'
import {ports} from '../src/sea.js'
import {surveys,surveyCount} from '../src/surveys.js'
import {workspace} from '../src/models/compiler.js'
import {isleScene} from '../src/models/isles.js'

test('Every Glasswake landing has a clear route to its sigil, guardian and return ferry',()=>{
  const w=createWorld(),p=join(w,1)
  for(const {zone} of Object.values(surveys)){
    const port=ports.find(d=>d.id===zone)
    assert.ok(port)
    Object.assign(p,{zone:'sea',x:port.x,z:port.z,actionAt:0})
    command(w,p.id,{type:'act',action:'land',id:zone})
    assert.equal(p.zone,zone)
    assert.ok(p.z>15)
    assert.equal(p.mode,'fight')
    const s=snapshot(w,p.id)
    const boss=s.enemies.find(q=>q.boss)
    assert.ok(boss)
    assert.ok(valid(zone,boss.x,boss.z))
    const routes=points(s).filter(q=>q.action==='survey'||q.action==='ferry')
    assert.equal(routes.length,2)
    for(const dest of [...routes,{...boss,range:2}]){
      const steps=path(p,dest,s.props)
      assert.ok(dist(steps.at(-1)||p,dest)<=dest.range,zone+' '+dest.name)
    }
  }
})

test('Sigils award individual credit exactly once, in any order, and survive a reconnect',()=>{
  const w=createWorld(),a=join(w,1),b=join(w,2)
  const trace=(p,id)=>{
    w.time+=.12
    command(w,p.id,{type:'act',action:'survey',id})
  }
  for(const p of [a,b]){
    const order=Object.values(surveys)
    if(p===a)order.reverse()
    for(const q of order){
      const count=surveyCount(p)
      Object.assign(p,{zone:q.zone,x:0,z:18})
      trace(p,q.id)
      assert.equal(surveyCount(p),count)
      Object.assign(p,{x:q.x,z:q.z+1.5})
      assert.ok(valid(q.zone,p.x,p.z))
      trace(p,'toString')
      assert.equal(surveyCount(p),count)
      trace(p,q.id)
      assert.equal(surveyCount(p),count+1)
      const shards=p.inv.shard
      trace(p,q.id)
      assert.equal(p.inv.shard,shards)
    }
    assert.equal(p.xp,45)
    assert.equal(p.inv.shard,8)
    if(p===a)assert.equal(surveyCount(b),0)
  }
  const restored=join(createWorld(),3,persist(a))
  assert.equal(surveyCount(restored),3)
  assert.equal(restored.inv.shard,8)
})

test('Scenery stays finite on both mobile and desktop, including discovered seals',()=>{
  for(const {zone,name} of Object.values(surveys))for(const simple of [true,false]){
    const w=workspace(zone)
    w.b.simple=simple
    assert.ok(isleScene(w))
    const model=w.finalize()
    const seal=model.getObjectByName(name)
    assert.ok(seal)
    const p={x:0,z:18}
    model.userData.update(4,.05,p)
    assert.equal(seal.scale.x,1)
    p.sigils={petal:true,brass:true,star:true}
    model.userData.update(8,.05,p)
    assert.ok(seal.scale.x<.6)
    model.updateMatrixWorld(true)
    let triangles=0
    model.traverse(o=>{
      assert.ok(o.matrixWorld.elements.every(Number.isFinite))
      if(!o.isMesh)return
      const pos=o.geometry.attributes.position
      assert.ok(pos.array.every(Number.isFinite))
      triangles+=pos.count/3
    })
    assert.ok(triangles>1000&&triangles<(simple?30000:54000),zone+' '+triangles)
  }
})
