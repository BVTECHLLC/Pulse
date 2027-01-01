import test from 'node:test'
import assert from 'node:assert/strict'
import {Group,PerspectiveCamera,Vector3} from 'three'
import {createLookout} from '../../vale/lookout.js'
import {View} from '../src/view.js'
import {workspace} from '../src/models/compiler.js'
import {pine} from '../src/models/detail.js'
import {canopy} from '../src/models/garden-art.js'
import {villager} from '../src/models/folk.js'
import {npcList} from '../src/town.js'

const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,a+' vs '+b)
function camera(){
 return Object.assign(Object.create(View.prototype),{
  lens:createLookout(),profile:{reduceMotion:false},
  camera:new PerspectiveCamera(54,1,.08,145),focus:new Vector3(),
  eyeSpeed:new Vector3(),focusSpeed:new Vector3(),actors:new Map(),
  first:true,angle:0,shake:0,orbit:0,intro:0
 })
}
const direction=v=>v.camera.getWorldDirection(new Vector3())

test('Manual orbit stays put through a duel, cast, boss intro, victory and a ship crossing',()=>{
 const v=camera(),body=new Group(),self={id:7,x:0,z:0,zone:'harbor',mode:'fight',target:4}
 const state={self,players:[{x:4,z:0,id:3}],enemies:[{x:2,z:4,id:4,hp:8,boss:true}]}
 v.setCamera('level')
 v.placeCamera(state,body,null,.02)
 near(direction(v).y,0)
 v.rotate(88,-54);v.zoom=1.25
 assert.equal(v.cameraMode,'free')
 const original=[v.angle,v.tilt,v.zoom]
 for(const zone of ['harbor','belfry','sea','inn']){
  self.zone=zone;v.inside=zone==='inn'
  self.duel=zone==='sea'?{rival:3,naval:true}:null
  self.fishing=zone==='sea';self.startled=1
  v.orbit=2;v.shake=.28;v.intro=.92
  for(let i=0;i<150;i++){
   body.position.x+=.12
   v.placeCamera(state,body,null,1/30)
   near(direction(v).y,-Math.sin(v.tilt))
   assert.deepEqual([v.angle,v.tilt,v.zoom],original)
  }
 }
 v.lens.remember()
})

test('First person hides only the local rider, level and overhead are stable and Follow is recoverable',()=>{
 const v=camera(),body=new Group(),state={self:{x:8,z:3,zone:'sea'},players:[],enemies:[]}
 v.angling={entries:[]}
 const bodyFlags=[]
 body.userData.pov=flag=>bodyFlags.push(flag)
 for(const mode of ['free','level','first','above','follow']){
  assert.equal(v.cycleCamera(),mode)
  v.placeCamera(state,body,null,1/60)
  if(mode==='above')assert.ok(direction(v).y<-.99999)
  if(mode==='first')near(direction(v).y,0)
 }
 assert.deepEqual(bodyFlags,[false,false,true,false,false])
 v.lens.remember()
})

test('Pinch bounds, full vertical travel and yaw stay finite across phone, tablet and desktop aspects',()=>{
 const lens=createLookout()
 for(const mode of ['first','above','level','free']){
  lens.set(mode)
  for(const aspect of [.46,1,1.78,2.4])for(const sign of [1,-1]){
   lens.magnify(sign*1e4)
   assert.equal(lens.zoom,sign>0?lens.zoomMax:lens.zoomMin)
   lens.rotate(5500,sign*2200)
   lens.rotate(Infinity,0);lens.magnify(NaN)
   const {eye,aim,fov}=lens.frame(7,1.4,-8,1.5,aspect,.03,()=>1.4)
   assert.ok([...eye,...aim,fov].every(Number.isFinite))
   assert.ok(eye[1]>=1.85&&fov>=38&&fov<=92)
   assert.ok(Math.abs(eye[1]-aim[1])>.99999)
   assert.ok(Math.hypot(eye[0]-aim[0],eye[2]-aim[2])>0)
  }
 }
 lens.remember()
})

test('A gesture keeps its bearing across engines without storing player state or accepting invalid data',t=>{
 const initial=Object.getOwnPropertyDescriptor(globalThis,'localStorage')
 t.after(()=>{if(initial)Object.defineProperty(globalThis,'localStorage',initial);else delete globalThis.localStorage})
 let pref=''
 Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
  setItem(k,v){pref=v},getItem(){return pref}
 }})
 const a=createLookout()
 a.follow(.62,.74,12.55);a.rotate(-14,12);a.magnify(.42);a.remember()
 assert.deepEqual(Object.keys(JSON.parse(pref)).sort(),['mode','pitch','yaw','zoom'])
 const b=createLookout()
 b.follow(-1,0,2)
 near(b.yaw,a.yaw);near(b.pitch,a.pitch);near(b.zoom,a.zoom)
 assert.equal(b.mode,'free')
 for(pref of ['null','{"mode":"__proto__"}','{"mode":"above","yaw":null,"pitch":0,"zoom":0}','{']){
  assert.equal(createLookout().mode,'follow')
 }
})

test('Cropped feet do not prevent a first-person hit and a nearer enemy gets the tap',t=>{
 const v=camera(),body=new Group()
 const self={zone:'frost',x:0,z:0},foe=z=>({id:z,x:0,z,hp:1})
 const state={self,enemies:[foe(-4),foe(-1.1),foe(1)]}
 globalThis.innerWidth=800;globalThis.innerHeight=600
 t.after(()=>{delete globalThis.innerWidth;delete globalThis.innerHeight})
 v.setCamera('first');v.placeCamera(state,body,null,.02);v.camera.updateMatrixWorld()
 assert.equal(v.project(0,0,-1.1),null)
 assert.equal(v.foeAt(400,300,state)?.id,-1.1)
 assert.equal(v.pick(400,300),null)
 v.lens.remember()
})

test('After neighborhood batching only tree crowns catch wind and reduced motion freezes them',()=>{
 const w=workspace('harbor')
 for(let i=0;i<44;i++)pine(w.f.at((i%8)*3,Math.floor(i/8)*3),5,i%2)
 canopy(w.f,1,4,73,'pink')
 const root=w.finalize()
 let moving=0,fixed=0,shader
 root.traverse(m=>{
  if(!m.isMesh)return
  const {sway,position}=m.geometry.attributes
  assert.equal(sway.count,position.count)
  for(const v of sway.array)if(v)moving++;else fixed++
  shader={uniforms:{},vertexShader:'#include <project_vertex>',fragmentShader:''}
  m.material.onBeforeCompile(shader)
 })
 assert.ok(moving>0&&fixed>0)
 root.userData.update(5,.05,{x:0,z:0},null,1)
 assert.equal(shader.uniforms.breeze.value.y,1)
 root.userData.reduceMotion=true
 root.userData.update(6,.05,{x:0,z:0},null,1)
 assert.equal(shader.uniforms.breeze.value.y,0)
})

test('Residents glance up at mounted travelers without moving their feet',()=>{
 const n={...npcList()[0],x:0,z:0,yaw:0,moving:false}
 const actor=villager(n,0,true),head=actor.getObjectByName(n.id+' · face')
 const pose=mount=>{
  actor.userData.watch({x:0,z:2,mount},n)
  for(let i=0;i<40;i++)actor.userData.update(.05)
  return head.rotation.x
 }
 assert.ok(pose('elk')<pose(null))
 assert.equal(actor.position.length(),0)
 actor.userData.dispose()
})
