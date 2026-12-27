import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Group} from 'three'
import {createWorld,join,persist,command,tick} from '../src/sim.js'
import {drift} from '../src/drift.js'
import {seaPath,isOpenSea} from '../src/sea.js'
import {Midnight} from '../src/midnight.js'
import {audio} from '../src/audio.js'

test('Only moving over cargo earns it, once per traveler across saves',()=>{
 const w=createWorld(),p=join(w,2),guest=join(w,9)
 Object.assign(p,{zone:'sea',x:0,z:18})
 for(const q of drift){
  assert.ok(isOpenSea(q.x,q.z))
  assert.ok(seaPath(p,q).length)
  Object.assign(p,{x:q.x,z:q.z,dx:0,dz:0})
  tick(w,.05)
  assert.ok(!p.catalog['drift:'+q.id])
  command(w,p.id,{type:'move',dx:1,dz:0})
  tick(w,.1)
  assert.ok(p.catalog['drift:'+q.id])
  assert.ok(!guest.catalog['drift:'+q.id])
 }
 assert.equal(p.inv.crystal,50)
 const world=createWorld(),again=join(world,2,persist(p))
 const before={...again.inv}
 command(world,2,{type:'move',dx:1,dz:0})
 tick(world,.1)
 assert.deepEqual(again.inv,before)
 assert.ok(w.rewardCheckpoint)
})

test('Cargo and fireworks share a bounded number of resources and honor reduced motion',()=>{
 for(const reduceMotion of [false,true]){
  const root=new Group(),layer=new Midnight(root,'sea',{reduceMotion,q:.8})
  const p={zone:'sea',x:0,z:-135,catalog:{}}
  for(const time of [0,.66,1.2,4,8.1]){
   layer.update({self:p,time,hour:21})
   root.updateMatrixWorld()
   root.traverse(o=>{
    assert.ok(o.matrixWorld.elements.every(Number.isFinite))
    if(o.geometry)assert.ok(o.geometry.attributes.position.array.every(Number.isFinite))
   })
  }
  assert.equal(!!layer.fireworks,!reduceMotion)
  assert.ok(layer.crates.every(o=>o.geometry===layer.chest.geometry))
  p.catalog['drift:prison']=true
  layer.update({self:p,time:6,hour:22})
  assert.ok(!layer.crates[3].visible)
  layer.dispose()
  assert.equal(root.children.length,0)
 }
})

test('No duplicate score on repeat updates or simultaneous cannon triggers. Mute suppresses new effects',async t=>{
 const sources=[]
 const param=()=>({setTargetAtTime(){},cancelScheduledValues(){},setValueAtTime(){},linearRampToValueAtTime(){},exponentialRampToValueAtTime(){}})
 const node=()=>({connect:n=>n,disconnect(){},gain:param(),frequency:param(),playbackRate:param(),start(at,offset,seconds){this.startAt=at;this.offset=offset;this.seconds=seconds;sources.push(this)},stop(at){this.stopAt=at}})
 const buffer={getChannelData:()=>new Float32Array(5000),sampleRate:24000}
 class Context{
  constructor(){this.currentTime=1;this.state='running';this.sampleRate=24000}
  createBufferSource=node;createBuffer=()=>buffer;createGain=node;createDynamicsCompressor=()=>({connect:n=>n,threshold:{},ratio:{},knee:{},attack:{},release:{}})
  decodeAudioData(bytes,done){done(buffer)}
 }
 const mock={AudioContext:Context,document:{hidden:false,addEventListener(){}},__luminaAssets:{'sounds/sfx.mp3':'data:audio/mpeg;base64,AA==','sounds/midnight.mp3':'data:audio/mpeg;base64,AA=='}}
 Object.assign(globalThis,mock)
 t.after(()=>{for(const key in mock)delete globalThis[key]})
 audio.unlock()
 await new Promise(resolve=>setImmediate(resolve))
 for(const k of ['frost','solar','settlement','interior','sea','icewater','skirmish','bellspire','gearhall','belfry']){
  audio.zone(k)
  const loops=sources.filter(s=>s.loop&&!s.stopAt)
  assert.equal(loops.filter(s=>s.offset>45).length,k==='gearhall'?0:1,k)
  const count=sources.length
  audio.zone(k)
  assert.equal(sources.length,count)
 }
 audio.zone('skirmish')
 const n=sources.length
 audio.play('broadside')
 audio.play('broadside')
 audio.mute(true);audio.play('step')
 assert.equal(sources.length,n+1)
})
