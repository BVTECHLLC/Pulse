import test from 'node:test'
import assert from 'node:assert/strict'
import {catchList,initRide,rideAct,rideStep,seaPoints} from '../src/riding.js'
import {hotspots,ports,isOpenSea} from '../src/sea.js'
import {initTown,tickTown} from '../src/town.js'
import {valid,path} from '../src/navigation.js'

function setup(){
 const p=initRide(initTown({id:1,mode:'farm',x:0,z:22,zone:'harbor',yaw:Math.PI}))
 const log=[]
 const ctx={time:0,emit:e=>log.push(e),move(p,dx,dz){
  if(valid(p.zone,p.x+dx,p.z))p.x+=dx
  if(valid(p.zone,p.x,p.z+dz))p.z+=dz
 }}
 const stop=p=>Object.assign(p,{moving:false,fishing:null,dx:0,dz:0})
 const helpers={stop,go(zone,x,z){stop(p);Object.assign(p,{zone,x,z})},toast:msg=>log.push(msg)}
 const act=(action,item,id)=>rideAct(p,{action,item,id},ctx,helpers)
 const run=(seconds,dx=0,dz=0)=>{
  p.moving=!!(dx||dz);p.dx=dx;p.dz=dz
  for(let i=0;i<Math.round(seconds*30);i++){
   ctx.time+=1/30;tickTown(p,1/30,ctx);rideStep(p,1/30,ctx)
  }
 }
 return {p,ctx,log,act,run}
}

test('Tides mounts, lock checks, saved book and stance',()=>{
 const {p,act,run}=setup()
 act('mount','elk');assert.equal(p.mount,'')
 act('mount','stag');assert.equal(p.mount,'stag')
 run(.5,0,-1);assert.ok(Math.abs(p.z-16.5)<.01)
 act('mount','wolf');assert.equal(p.mount,'wolf')
 act('mode');assert.equal(p.mount,'')
 p.mode='fight';act('mount','stag');assert.equal(p.mount,'')
 p.mount='elk';p.mode='farm';p.fishBook=['Bellfin','Bellfin','Invalid']
 initRide(p);assert.equal(p.mount,'stag');assert.deepEqual(p.fishBook,['Bellfin'])
})

test('Only board at the dock and land at a reachable port',()=>{
 const {p,act,run}=setup()
 p.z=5;act('boat');assert.equal(p.zone,'harbor')
 p.z=22;act('boat');assert.equal(p.zone,'sea')
 assert.equal(isOpenSea(p.x,p.z),true)
 act('land','','ember');assert.equal(p.zone,'sea')
 act('mount','stag');assert.equal(p.mount,'')
 run(1,0,-1);assert.ok(Math.abs(p.z-3)<.01)
 assert.equal(seaPoints(p).length,ports.length+hotspots.length)
 for(const q of [...ports,...hotspots]){
  assert.ok(isOpenSea(q.x,q.z))
  const route=path(p,q)
  if(Math.hypot(p.x-q.x,p.z-q.z)<=q.range)continue
  assert.ok(route.length,q.name)
  assert.ok(Math.hypot(route.at(-1).x-q.x,route.at(-1).z-q.z)<q.range)
 }
 for(const port of ports){
  p.x=port.x;p.z=port.z
  act('land','',port.id);assert.equal(p.zone,port.id)
  assert.ok(valid(p.zone,p.x,p.z));assert.ok(p.z>15)
  p.z=22;act('boat');assert.equal(p.zone,'sea');assert.ok(isOpenSea(p.x,p.z))
 }
})

test('Cast, steer away, reel timed catches and restore all six entries',()=>{
 const {p,act,run}=setup()
 act('boat');act('fish','cast')
 assert.ok(p.fishing)
 act('fish','reel');assert.ok(!p.inv.fish)
 run(.5,0,-1);assert.equal(p.fishing,null)
 act('fish','reel');assert.ok(!p.inv.fish)
 for(const site of [null,...hotspots]){
  if(site){p.x=site.x;p.z=site.z}
  act('fish','cast')
  assert.ok(isOpenSea(p.fishing.x,p.fishing.z))
  run(3.5);act('fish','reel')
  assert.equal(p.fishing,null)
 }
 const reels=1+hotspots.length
 assert.equal(p.inv.fish,1+2*hotspots.length)
 assert.equal(p.inv.shard,Math.floor(reels/6))
 assert.equal(p.inv.pearl,hotspots.length+Math.floor(reels/4))
 assert.equal(p.counts['fish:fish'],1+2*hotspots.length)
 assert.equal(p.skills.fishing,reels);assert.deepEqual([...p.fishBook].sort(),[...catchList].sort())
 assert.ok(p.moonElk)
 p.x=0;p.z=22;act('land','','harbor');act('mount','stag')
 assert.equal(p.mount,'elk')
})

test('Shared simulation carries remote mounts, steers all chart points and persists catches',async()=>{
 const {createWorld,join,command,tick,snapshot,persist}=await import('../src/sim.js')
 const w=createWorld(),p=join(w,'pilgrim',null,{job:'Knight'}),other=join(w,'friend',null,{job:'Ranger'})
 const act=(action,id,item)=>command(w,p.id,{type:'act',action,item,id})
 const run=n=>{for(let i=0;i<n;i++)tick(w,1/20)}
 p.x=0;p.z=22
 act('mount',null,'stag')
 assert.equal(snapshot(w,other.id).players[0].mount,'stag')
 run(3);act('boat')
 assert.equal(p.zone,'sea');assert.equal(p.mount,'')
 run(3);act('fish','shoal','cast');run(70);act('fish','shoal','reel')
 assert.deepEqual(p.fishBook,['Bellfin'])
 function steer(goal){
  run(4)
  command(w,p.id,{type:'walk',...goal})
  for(let i=0;i<900;i++){
   run(1)
   if(p.duel?.ambush){
    act('duel',null,'leave')
    run(6)
    command(w,p.id,{type:'walk',...goal})
    continue
   }
   if(!p.moving&&i>3)break
  }
  assert.ok(Math.hypot(p.x-goal.x,p.z-goal.z)<goal.range,goal.name)
 }
 for(const site of hotspots){
  steer(site);act('fish','shoal','cast');run(70);act('fish','shoal','reel')
 }
 assert.equal(p.moonElk,true)
 for(const port of ports)steer(port)
 act('land','frost')
 assert.equal(p.zone,'frost');assert.equal(p.mode,'fight');assert.equal(p.mount,'')
 const restored=join(createWorld(),'saved',persist(p))
 assert.deepEqual(restored.fishBook,catchList)
 assert.ok(restored.moonElk)
})
