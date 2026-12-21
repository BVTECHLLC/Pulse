import test from 'node:test'
import assert from 'node:assert/strict'
import {CameraGesture,stickVector,capture} from '../src/pointer.js'
import {Profile,detect} from '../src/device.js'

const finger=(pointerId,clientX,type='pointerup')=>({pointerType:'touch',pointerId,clientX,clientY:100,type})
test('A pinch zooms smoothly, releases in either order and never attacks',()=>{
 for(const first of [1,2]){
  const gesture=new CameraGesture()
  const view={zoom:1,rotate(){assert.fail('pinch should not orbit')}}
  assert.ok(gesture.down(finger(1,100),1))
  assert.ok(gesture.down(finger(2,200),1))
  assert.equal(gesture.down(finger(3,400),1),false)
  gesture.move(finger(2,225),view)
  assert.equal(view.zoom,.8)
  gesture.move(finger(2,270),view)
  assert.equal(view.zoom,.65)
  assert.equal(gesture.end(finger(first,first===1?100:270)),false)
  assert.equal(gesture.end(finger(3-first,first===2?100:270)),false)
  assert.equal(gesture.active,false)
 }
})
test('Normal taps tolerate jitter, while cancellation, orbit and focus loss do not cast',()=>{
 const g=new CameraGesture()
 let yaw=0
 const view={rotate(x){yaw+=x}}
 g.down(finger(1,20),1)
 g.move(finger(1,24),view)
 assert.equal(yaw,0)
 assert.ok(g.end(finger(1,25)))
 g.down(finger(1,20),1)
 g.move(finger(1,34),view)
 assert.equal(yaw,14)
 assert.equal(g.end(finger(1,34)),false)
 for(const type of ['pointercancel','lostpointercapture']){
  g.down(finger(1,20),1)
  assert.equal(g.end(finger(1,20,type)),false)
  assert.equal(g.end(finger(1,20)),false)
 }
 g.down(finger(1,20),1)
 g.clear()
 assert.equal(g.end(finger(1,20)),false)
 assert.doesNotThrow(()=>capture({setPointerCapture(){throw Error('unsupported')}},3))
})
test('The pad has a dead zone, gradual movement and a unit-length sprint on the rim',()=>{
 const rect={left:10,top:20,width:100,height:100}
 assert.deepEqual(stickVector(rect,62,72),[0,0])
 assert.deepEqual(stickVector({...rect,width:0},90,70),[0,0])
 assert.ok(stickVector(rect,60,50)[1]<-.4&&stickVector(rect,60,50)[1]>-.6)
 assert.deepEqual(stickVector(rect,60,-300),[0,-1])
 assert.ok(Math.abs(Math.hypot(...stickVector(rect,300,310))-1)<1e-10)
})
test('Touch and car displays stay within GPU budgets across rotations and retain manual selection',()=>{
 const hints={ua:'Mozilla/5.0',anyCoarse:true,touches:5,short:768,cores:8,gpu:'test'}
 assert.equal(detect(hints),'Tablet')
 assert.equal(detect({...hints,ua:'QtCarBrowser'}),'Tesla')
 assert.equal(detect({...hints,vehicle:true}),'Tesla')
 assert.equal(detect({...hints,ua:'MacIntel Safari'}),'Tablet')
 Object.assign(globalThis,{document:{hidden:false,body:{dataset:{},classList:{toggle(){}}}},innerWidth:3840,innerHeight:2160,devicePixelRatio:2})
 try{
  const profile=Object.create(Profile.prototype)
  profile.hints={...hints}
  profile.detected='Tablet'
  for(const [name,limit] of Object.entries({Tesla:1160000,Tablet:2200000,Android:1500000,iPhone:1350000})){
   profile.select(name)
   assert.ok(profile.ratio**2*innerWidth*innerHeight<=limit+1)
  }
  profile.hints.gpu='ANGLE (SwiftShader)'
  profile.select('Tesla')
  assert.ok(profile.ratio**2*innerWidth*innerHeight<=165001)
  profile.hints.gpu='test'
  profile.select('Tesla')
  innerWidth=780;innerHeight=390
  profile.resize()
  assert.equal(profile.name,'Tesla')
  assert.ok(profile.max<=1&&profile.cap<=.55)
  profile.select('Auto')
  assert.equal(profile.name,'Android')
  innerWidth=768;innerHeight=1024
  profile.resize()
  assert.equal(profile.name,'Tablet')
 }finally{
  for(const k of ['document','innerWidth','innerHeight','devicePixelRatio'])delete globalThis[k]
 }
})

test('Graphics preferences keep car and software budgets and respond to slow frames',()=>{
 const previous=new Map()
 for(const [key,value] of Object.entries({innerWidth:1600,innerHeight:900,devicePixelRatio:1,document:{hidden:false,body:{dataset:{},classList:{toggle(){}}}}})){
  previous.set(key,globalThis[key]);globalThis[key]=value
 }
 try{
  const p=Object.create(Profile.prototype)
  p.hints={cores:8,memory:12,gpu:'fast'};p.detected='PC'
  p.select('Auto');const native=p.ratio
  p.setGraphics('detail');assert.ok(p.ratio>native&&p.ratio<=1.5)
  for(let i=0;i<300;i++)p.frame(.05)
  assert.ok(p.ratio<native)
  p.setGraphics('eco');assert.ok(p.q<.5&&p.ratio<native)
  p.select('Tesla');p.setGraphics('detail');assert.ok(p.ratio<=1&&p.cap<=.55)
  p.hints.gpu='SwiftShader';p.select('PC')
  assert.ok(p.ratio**2*innerWidth*innerHeight<165001)
  p.setGraphics('unknown');assert.equal(p.graphics,'auto')
 }finally{
  for(const [key,value] of previous)if(value===undefined)delete globalThis[key];else globalThis[key]=value
 }
})
