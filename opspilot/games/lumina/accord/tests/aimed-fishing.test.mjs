import test from 'node:test'
import assert from 'node:assert/strict'
import {Scene} from 'three'
import {createWorld,join,command,persist,drain,tick} from '../src/sim.js'
import {intent} from '../backend/protocol.mjs'
import {castTarget,caughtSpecies,fish,ground,reefFish,trophyFish,tackle} from '../src/angling.js'
import {catchModel,Angling} from '../src/models/angling.js'
import {hotspots,isOpenSea,bounds} from '../src/sea.js'

function boat(){
 const w=createWorld(),p=join(w,1)
 Object.assign(p,{zone:'sea',x:0,z:18})
 const send=(item,msg={})=>command(w,1,intent({type:'act',action:'fish',id:'shoal',item,...msg}))
 const catchAt=q=>{
  send('cast',q)
  assert.ok(p.fishing)
  const when=p.fishing.bite+.65
  while(w.time<when)tick(w,1/30)
  send('reel')
  tick(w,.1)
  return drain(w).find(e=>e.type==='landed')
 }
 return {p,w,send,catchAt}
}

test('Host clamps throw, screens island collisions and ignores forged catch fields',()=>{
 const {p,w,send,catchAt}=boat()
 const msg={type:'act',action:'fish',item:'cast'}
 assert.equal(intent({...msg,x:12}),undefined)
 assert.equal(intent({...msg,x:Infinity,z:18}),undefined)
 assert.equal(intent({...msg,x:bounds.left-1,z:18}),undefined)
 assert.equal(castTarget(p,{x:0,z:18}),null)
 assert.equal(castTarget(p,{x:4,z:24}),null)
 send('cast',{x:4,z:24});assert.equal(p.fishing,null);tick(w,.1)
 const event=catchAt({x:95,z:18,kind:18,reach:99,perfect:true})
 assert.equal(event.x,8)
 assert.equal(event.z,18)
 assert.equal(event.kind,0)
 assert.equal(event.perfect,true)
 assert.equal(p.inv.fish,1)
 assert.equal(p.inv.crystal,22)
})

test('Landing in a shoal from outside doubles the catch. Boat location alone cannot claim it',()=>{
 const {p,catchAt}=boat()
 p.x=8
 const spot=ground(10)
 assert.ok(Math.abs(p.x-spot.x)>spot.range)
 assert.equal(catchAt(spot).kind,10)
 assert.equal(p.inv.fish,2);assert.equal(p.inv.pearl,1)
 p.x=14
 assert.equal(catchAt({x:20,z:18}).kind,0)
 assert.equal(p.inv.fish,3);assert.equal(p.inv.pearl,1)
 assert.equal(caughtSpecies(p),2)
 assert.deepEqual(p.fishBook,['Bellfin'])
 assert.equal(p.moonElk,false)
})

test('Original offshore species, free gear and three precision trophies persist',()=>{
 const {p,catchAt}=boat()
 assert.equal(fish.length,25)
 assert.equal(hotspots.length,14)
 assert.equal(tackle(p).range,8)
 function center(i,delta=0){
  const q=ground(i)
  p.x=q.x-4;p.z=q.z
  assert.ok(isOpenSea(p.x,p.z))
  return catchAt({x:q.x,z:q.z+delta}).kind
 }
 for(const i of reefFish){
  assert.equal(center(i),i)
  if(i===13)assert.equal(tackle(p).range,10)
 }
 assert.equal(center(16,2),11)
 assert.equal(center(18),15)
 assert.equal(center(16),16)
 assert.equal(center(17),17)
 assert.equal(center(18),15)
 assert.equal(tackle(p).range,10)
 assert.equal(center(18),15)
 assert.equal(tackle(p).range,12)
 assert.equal(center(18),18)
 const next=join(createWorld(),1,persist(p))
 assert.equal(tackle(next).range,12)
 assert.equal(caughtSpecies(next),9)
 assert.equal(next.moonElk,false)
 assert.equal(next.fishing,null)
 for(const i of [...reefFish,...trophyFish.slice(0,3)]){
  assert.ok(next.catalog['fish:'+i])
  assert.ok(next.angling.best[i]>=fish[i].min)
 }
})

test('Rod preview, cast trajectory, bite and retrieve animate through the same world point',()=>{
 const {p,w,send}=boat()
 const scene=new Scene(),layer=new Angling(scene),view={angle:0,tilt:.4,profile:{q:.6}}
 const frame=()=>{
  layer.update(view,{self:p,time:w.time},1/30)
  scene.updateMatrixWorld(true)
  scene.traverse(m=>assert.ok(m.matrixWorld.elements.every(Number.isFinite)))
 }
 layer.aim=castTarget(p,{x:6,z:18})
 frame()
 assert.equal(layer.group.visible,true)
 const arc=scene.getObjectByName('Casting arc')
 assert.ok(arc.material.isLineDashedMaterial)
 assert.equal(layer.ring.position.x,6)
 send('cast',layer.aim)
 layer.aim=null
 const float=scene.getObjectByName('Bite float')
 for(let i=0;i<8;i++){tick(w,1/30);frame()}
 assert.ok(float.position.x<6&&float.position.y>1)
 while(w.time<p.fishing.bite+.55){tick(w,1/30);frame()}
 assert.equal(float.position.x,6)
 assert.equal(float.position.z,18)
 assert.equal(arc.geometry.attributes.position.getX(32),6)
 send('reel')
 layer.land(drain(w).find(e=>e.type==='landed'),{self:p},view.profile)
 frame()
 assert.equal(float.visible,false)
 assert.ok(arc.geometry.attributes.position.array.every(Number.isFinite))
 for(let i=0;i<66;i++){tick(w,1/30);frame()}
 assert.equal(layer.group.visible,false)
 assert.equal(scene.children.length,1)
})

test('Northern habitats pair a resident with a precision trophy and preserve all six 3D catches',()=>{
 const {p,catchAt}=boat()
 p.skills.fishing=12
 for(const i of [19,20,21]){
  const q=ground(i)
  p.x=q.x+4;p.z=q.z
  assert.ok(isOpenSea(p.x,p.z))
  assert.equal(catchAt(q).kind,i)
  assert.equal(catchAt({...q,z:q.z+2}).kind,i)
  assert.equal(catchAt(q).kind,i+3)
 }
 const next=join(createWorld(),1,persist(p))
 assert.equal(caughtSpecies(next),6)
 for(let i=19;i<25;i++){
  assert.ok(next.catalog['fish:'+i])
  assert.ok(next.angling.best[i]>=fish[i].min)
  catchModel(i).traverse(m=>assert.ok(m.geometry.attributes.position.array.every(Number.isFinite)))
 }
})
