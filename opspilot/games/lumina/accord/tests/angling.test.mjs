import test from 'node:test'
import assert from 'node:assert/strict'
import {Scene} from 'three'
import {catchModel,Angling} from '../src/models/angling.js'
import {fish,rareFish,ground,gauge,landFish,tideAt} from '../src/angling.js'
import {join,createWorld,persist,command,tick,drain} from '../src/sim.js'
import {inView} from '../backend/protocol.mjs'
import {catchList} from '../src/riding.js'
import {isOpenSea} from '../src/sea.js'

test('Three gold passes, host timing, co-op sight, private records and no duplicate payouts',()=>{
 const w=createWorld(),p=join(w,1),friend=join(w,2),away=join(w,3)
 Object.assign(p,{zone:'sea',x:0,z:14})
 Object.assign(friend,{zone:'sea',x:2,z:14})
 const act=item=>command(w,p.id,{type:'act',action:'fish',item,id:'shoal',cm:9999,tide:7,perfect:true})
 const wait=t=>{while(w.time<t)tick(w,1/30)}
 act('cast')
 const line=p.fishing
 for(const elapsed of [-.1,.01,1.35,2.7,4.2])assert.ok(!gauge(line,line.bite+elapsed).perfect)
 for(const elapsed of [.675,2.025,3.375])assert.ok(gauge(line,line.bite+elapsed).perfect)
 wait(.2);act('reel');assert.equal(p.inv.fish,undefined)
 wait(line.bite+.5);act('reel')
 const [e]=drain(w).filter(e=>e.type==='landed')
 assert.ok(e&&e.perfect&&e.best&&e.cm<=fish[0].max&&e.kind===0)
 assert.ok(inView(e,friend)&&!inView(e,away))
 assert.equal(p.inv.crystal,22);assert.equal(friend.inv.crystal,20)
 assert.equal(friend.angling,undefined)
 wait(w.time+.2);act('reel')
 assert.equal(p.inv.fish,1);assert.equal(p.inv.crystal,22)
 const saved=persist(p)
 assert.equal(saved.fishing,undefined)
 assert.equal(join(createWorld(),1,saved).angling.best[0],e.cm)
})

test('All rare grounds are reachable and guarantee the fourth perfect reel without expanding the legacy log',()=>{
 assert.equal(catchList.length,6)
 const p={zone:'sea',inv:{}}
 for(const i of rareFish){
  const {x,z}=ground(i)
  assert.ok(isOpenSea(x,z));Object.assign(p,{x,z})
  assert.equal(tideAt(p),i)
  const line={bite:1,end:5,tide:i},ctx={time:1.68}
  for(let n=0;n<3;n++)landFish(p,line,ctx,0,()=>.99)
  assert.equal(p.angling.best[i],undefined)
  assert.equal(p.angling.attempts[i],3)
  landFish(p,line,ctx,0,()=>.99)
  assert.ok(p.angling.best[i]>=fish[i].min)
  assert.equal(p.angling.attempts[i],0)
 }
 assert.equal(p.inv.crystal,60)
})

test('Pier releases a trout. Reusable meshes and spray retire on scene changes',()=>{
 const w=createWorld(),p=join(w,1)
 p.x=-6;p.z=19
 const act=item=>command(w,p.id,{type:'act',action:'fish',id:'pond',item})
 act('cast')
 for(let i=0;i<62;i++)tick(w,1/30)
 act('reel')
 const e=drain(w).find(e=>e.type==='landed')
 assert.equal(e.kind,9)
 const scene=new Scene(),layer=new Angling(scene)
 for(const i of fish.keys()){
  const model=catchModel(i)
  assert.equal(model.geometry,catchModel(i).geometry)
  assert.ok(model.geometry.attributes.position.array.every(Number.isFinite))
  layer.land({...e,kind:i},{self:p},{q:.45})
 }
 const view={profile:{},angle:0,tilt:.6,tag(){},project(){}}
 for(let n=0;n<70;n++)layer.update(view,{self:p,time:n/30},1/30)
 assert.equal(scene.children.length,1)
 layer.land(e,{self:p},{reduceMotion:true})
 layer.update(view,{self:p,time:0},1/30)
 layer.clear()
 assert.equal(scene.children.length,1)
})
