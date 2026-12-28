import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {detect,Profile} from '../src/device.js'
import {join,createWorld,tick,command,snapshot,points,dist,valid,persist} from '../src/sim.js'
import {houses,zones,entrance} from '../src/map.js'
import {intent} from '../backend/protocol.mjs'
const step=(w,n=4)=>{while(n-->0)tick(w,1/30)}
function setup(){
 const w=createWorld(),p=join(w,1)
 return {w,p,act:(action,id,item)=>{command(w,1,{type:'act',action,id,item});step(w)}}
}
test('Profile selection distinguishes tablet, phone, desktop and automotive hints',()=>{
 for(const [ua,short,touches,name] of [
  ['Mozilla/5.0 iPhone',393,5,'iPhone'],['Macintosh Safari',768,5,'Tablet'],
  ['Android Mobile Chrome',390,5,'Android'],['Android Chrome',768,5,'Tablet'],
  ['Tesla/2026 Chrome',900,10,'Tesla'],['Win64 Chrome',900,0,'PC'],['MacIntel Safari',1024,0,'PC']
 ])assert.equal(detect({ua,short,touches,coarse:!!touches}),name)
})
test('Frame watchdog drops quality on sustained load and recovers with headroom',()=>{
 globalThis.document={hidden:false,body:{dataset:{},classList:{toggle(){}}}}
 try{
  const d=Object.create(Profile.prototype)
  d.hints={gpu:'fast',cores:12,memory:16}
  d.select('PC')
  for(let i=0;i<300;i++)d.frame(1/20)
  assert.ok(d.q<.55)
  const low=d.q
  for(let i=0;i<1850;i++)d.frame(1/60)
  assert.ok(d.q>low&&d.q<=1)
  d.select('Tesla');assert.ok(d.max<=1&&d.touch&&d.cap<.56)
 }finally{delete globalThis.document}
})
test('Every ferry route shares one pack, protects the landing and locks commands in transit',()=>{
 const {w,p,act}=setup()
 const inv=p.inv
 for(const [i,to] of ['ember','caldera','frost','harbor'].entries()){
  p.x=0;p.z=21
  const zone=p.zone
  act('ferry','dock','invalid')
  assert.ok(!p.travel)
  act('ferry','dock',to);assert.equal(p.travel.to,to)
  act('mode');act('bomb');assert.equal(p.zone,zone);assert.equal(p.inv.bomb,2)
  step(w,107);assert.equal(p.zone,to);assert.equal(p.inv,inv)
  assert.equal(p.mode,to==='harbor'?'farm':'fight')
  act('bomb');assert.equal(p.inv.bomb,2)
  assert.equal(p.counts['sail:'+to],1)
 }
})
test('All seven houses validate entry, maintain inventory and release the player at the correct door',()=>{
 const {w,p,act}=setup()
 for(const h of houses){
  p.x=0;p.z=6
  act('enter',h.id);assert.equal(p.zone,'harbor')
  const door=entrance(h)
  Object.assign(p,door)
  act('enter',h.id);assert.equal(p.zone,h.id)
  step(w,15);act('mode');act('attack')
  assert.equal(p.attack,0)
  assert.ok(valid(p.zone,p.x,p.z))
  act('exit','out');assert.equal(p.zone,'harbor');assert.ok(dist(p,door)<1)
  step(w,15)
 }
 assert.equal(p.inv.crystal,20)
})
test('Server click-to-walk checks collision every step and keyboard commands cancel travel',()=>{
 const {w,p}=setup()
 for(const q of points(snapshot(w,1)).filter(q=>q.action!=='talk')){
  p.x=0;p.z=5
  command(w,1,intent({type:'walk',x:q.x,z:q.z,range:q.action==='plot'?.63:q.range}))
  for(let i=0;i<300;i++){
   const prev={x:p.x,z:p.z};step(w,1)
   assert.ok(valid(p.zone,p.x,p.z));assert.ok(dist(p,prev)<.18)
  }
  assert.ok(dist(q,p)<=q.range,q.name)
 }
 p.x=0;p.z=5
 command(w,1,intent({type:'walk',x:0,z:22,range:1}));step(w)
 command(w,1,{type:'move',dx:0,dz:0})
 const z=p.z
 step(w,80);assert.equal(p.z,z)
 assert.ok(!intent({type:'walk',x:1e5,z:1,range:3}))
})
test('An unsafe reconnect returns to town without losing a trophy or erasing crops',()=>{
 const {w,p}=setup();p.zone='ember';p.z=4;p.inv.gift=1
 const q=join(createWorld(),1,persist(p))
 assert.equal(q.zone,'harbor');assert.equal(q.inv.gift,1);assert.equal(q.plots.length,12)
})
test('The complete model pack is byte-identical to its inventory, with no loose glTF references',()=>{
 const data=p=>readFileSync(new URL('../'+p,import.meta.url))
 const index=JSON.parse(data('docs/model-index.json'))
 const pack=data('public/assets/models/pack.glb')
 assert.equal(createHash('sha256').update(pack).digest('hex'),index.sha256)
 const doc=JSON.parse(pack.subarray(20,20+pack.readUInt32LE(12)).toString())
 assert.ok([...doc.images,...doc.buffers].every(i=>!i.uri))
 assert.equal(doc.animations.length,index.animationCount)
 assert.equal(Object.keys(index.models).length,190)
})

test('Both launcher titles and badges reflect the running chapter even with older HTML',async()=>{
 const {displayRelease,releaseTitle,version}=await import('../../vale/release.js')
 for(const [file,canvas,game] of [['../../vale/index.html','view','Realm of Lumina'],['../src/index.html','game','Lumina · Grand Voyage']]){
  const title=game+' · '+releaseTitle+' | BVTech Arcade'
  const html=readFileSync(new URL(file,import.meta.url),'utf8')
  assert.ok(html.includes('<title>'+title+'</title>'))
  assert.ok(html.includes('<canvas id="'+canvas+'"'))
  const badge={textContent:'old'}
  const page={title:'Previous voyage',getElementById:id=>id===canvas?{}:null,querySelectorAll:()=>[badge]}
  displayRelease(page,false)
  assert.equal(page.title,title)
  assert.equal(badge.textContent,'v'+version)
 }
})
