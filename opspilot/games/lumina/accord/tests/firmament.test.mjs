import test from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera,Scene} from 'three'
import {Sky} from '../src/sky.js'
import {zones} from '../src/map.js'
import {tuning} from '../src/voyage.js'
import {seaSurface} from '../src/models/tidewater.js'
import {bounds} from '../src/sea.js'

test('Each surface and deep biome has a finite, bounded skyline that is retired on crossing',()=>{
 const scene=new Scene(),sky=new Sky(scene),camera=new PerspectiveCamera()
 let retired=0
 for(const [zone,deep] of [...Object.keys(zones).map(id=>[id,false]),...tuning.depth.ports.map(id=>[id,true])]){
  const last=retired,prior=sky.vault.land
  sky.set(zone,deep)
  assert.equal(retired,last+Number(!!prior))
  const rim=sky.vault.land
  assert.ok(rim.isMesh&&rim.name.endsWith(zone))
  assert.ok(scene.children.filter(x=>x.isMesh).length===2)
  assert.ok(rim.geometry.attributes.position.count/3<8000)
  for(const a of Object.values(rim.geometry.attributes))assert.ok(a.array.every(Number.isFinite))
  rim.geometry.addEventListener('dispose',()=>retired++)
  for(const hour of [0,6,9,12,18,23]){
   const self={x:0,z:0,zone:deep?'deep-'+zone+'-1':zone}
   const weather=hour%2?'Squall':'Clear'
   sky.update({self,hour,weather},hour*40,.4,camera)
   const u=sky.vault.u
   for(const {value} of Object.values(u)){
    if(typeof value==='number')assert.ok(Number.isFinite(value))
    if(value.isColor||value.isVector3)assert.ok(value.toArray().every(Number.isFinite))
   }
   assert.ok(Math.abs(u.sunDir.value.length()-1)<.000001)
   assert.equal(u.submerged.value,Number(zone==='lagoon'))
   if(hour===0)assert.equal(u.day.value,0)
   if(hour===12)assert.ok(u.day.value>=.6)
  }
 }
 sky.set('inn')
 assert.equal(sky.vault.sky.visible,false)
 assert.equal(retired,Object.keys(zones).length+tuning.depth.ports.length)
 sky.vault.dispose()
 assert.equal(scene.userData.skyLight,undefined)
})

test('Waves cover the expanded chart and match the sky through dusk, squalls and camera pitch',()=>{
 const scene=new Scene(),anim=[],sky=new Sky(scene),cam=new PerspectiveCamera()
 sky.set('sea')
 seaSurface({scene,anim,quality:.35})
 const sea=scene.getObjectByName('Tidebound waters')
 sea.geometry.computeBoundingBox()
 const {min,max}=sea.geometry.boundingBox
 assert.ok(min.x<bounds.left-130&&max.x>bounds.right+130)
 assert.ok(min.z<bounds.top-130&&max.z>bounds.bottom+130)
 const shader={vertexShader:'#include <begin_vertex>',fragmentShader:'#include <color_fragment>',uniforms:{}}
 sea.material.onBeforeCompile(shader)
 const state={self:{x:0,z:0,zone:'sea'},hour:17.8,weather:'Squall'}
 anim[0](352)
 sky.update(state,352,.8,cam)
 const update=()=>sea.material.onBeforeRender(null,scene)
 update()
 assert.equal(shader.uniforms.sunDir.value,sky.vault.u.sunDir.value)
 assert.ok(shader.uniforms.storm.value>.5)
 assert.ok(sky.vault.u.rays.value>.25)
 cam.rotation.x=-1.15
 sky.update({...state,weather:'Clear'},353,.8,cam)
 update()
 assert.equal(sky.vault.u.rays.value,0)
 assert.equal(shader.uniforms.storm.value,0)
 sky.vault.dispose()
 sea.geometry.dispose()
 sea.material.dispose()
})
