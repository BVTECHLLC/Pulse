import test from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera,Scene} from 'three'
import {Sky} from '../src/sky.js'
import {Post} from '../src/post.js'

test('Moonlight, rain, seabirds and room light follow the active area without leaving sky layers behind',()=>{
 const scene=new Scene(),sky=new Sky(scene),cam=new PerspectiveCamera(54,1,.08,145)
 const at=(zone,hour,weather='Clear',q=1)=>{
  sky.set(zone)
  sky.update({self:{zone,x:6,z:2},hour,weather},31,q,cam)
 }
 at('harbor',12)
 assert.ok(sky.vault.flock.visible)
 assert.equal(sky.ambient.intensity,0)
 const clear=scene.fog.density
 at('harbor',23,'Squall')
 assert.ok(sky.ambient.intensity>0)
 assert.ok(scene.fog.density>clear)
 assert.equal(sky.dust.material.uniforms.streak.value,1)
 assert.equal(sky.vault.flock.visible,false)
 for(let i=0;i<3;i++){
  at('inn',10)
  assert.equal(sky.dust.visible,false)
  assert.equal(sky.vault.sky.visible,false)
  assert.equal(scene.children.filter(o=>o.name==='Starlit inlay').length,1)
  assert.equal(sky.vault.u.clockTime.value,31)
  at('settlement',10,'Clear',.16)
  assert.equal(scene.getObjectByName('Starlit inlay'),undefined)
  assert.equal(sky.vault.flock.visible,false)
  assert.equal(sky.dust.material.uniforms.streak.value,0)
  assert.equal(sky.sun.castShadow,false)
 }
 sky.vault.dispose()
})

test('The light pyramid follows device rotation, disables depth effects on touch and releases targets on downshift',()=>{
 const scene=new Scene(),cam=new PerspectiveCamera(54,1,.08,145),sky=new Sky(scene)
 const passes=[]
 let width=1280,height=720
 const renderer={
  getDrawingBufferSize(out){out.set(width,height)},
  setRenderTarget(target){this.target=target},
  render(stage){passes.push([stage,this.target])}
 }
 const post=new Post(renderer,scene,cam)
 cam.position.set(0,4,14)
 cam.lookAt(0,1,0);cam.updateMatrixWorld()
 sky.set('sea')
 sky.update({self:{zone:'sea',x:0,z:0},hour:16,weather:'Clear'},18,1,cam)
 post.resize()
 post.draw(true,sky,{q:1,touch:false})
 assert.equal(passes.length,3)
 assert.equal(passes[0][0],scene)
 assert.equal(passes[0][1],post.target)
 assert.equal(passes[1][1],post.glow)
 assert.equal(passes[2][1],null)
 assert.equal(post.u.detailed.value,true)
 assert.equal(post.u.waterline.value,-4.21)
 assert.ok(post.u.sunSpot.value.toArray().every(Number.isFinite))
 assert.equal(post.glow.width,320)
 width=391;height=845;post.resize()
 post.draw(true,sky,{q:.85,touch:true})
 assert.equal(post.target.width,391)
 assert.equal(post.glow.height,211)
 assert.equal(post.u.detailed.value,false)
 let disposed=0
 for(const obj of [post.target,post.glow,post.extract,post.compose,post.quad.geometry]){
  obj.addEventListener('dispose',()=>disposed++)
 }
 post.draw(false,sky,{q:.5,touch:true})
 assert.equal(passes.length,7)
 assert.equal(passes.at(-1)[0],scene)
 assert.equal(post.screen.children.length,0)
 assert.equal(disposed,5)
 post.dispose()
 assert.equal(disposed,5)
 sky.vault.dispose()
})
