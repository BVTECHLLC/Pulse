import test from 'node:test'
import assert from 'node:assert/strict'
import {command,createWorld,join,persist,points,snapshot,valid,dist,isSafe} from '../src/sim.js'
import {path} from '../src/navigation.js'
import {frontierMenu,frontierGo} from '../src/frontier-panel.js'
import {caveOpen,frontierHint,frontierPoints,initFrontier,outer,siteOptions} from '../src/frontier.js'
import {outports} from '../src/outer-isles.js'
import {intent} from '../backend/protocol.mjs'
import {record} from '../src/fleet.js'

const answers={
 rime:[[0,0],[2,0],[1,0]],cinder:[[0,2],[1,0],[2,1]],falls:[[2,2],[1,1],[0,0]],
 solar:[[2,0],[0,0],[1,0]],orbit:[[1,2],[2,0],[0,1]]
}
function setup(id,saved){
 const w=createWorld(),p=join(w,1,saved)
 Object.assign(p,{zone:id,x:0,z:18.5})
 const state=p.frontier[id],d=outer[id]
 const act=(q,item,travel=true)=>{
  if(travel)Object.assign(p,{x:q.x,z:q.z})
  w.time+=.2
  command(w,1,intent({type:'act',action:'frontier',id:q.id,item,solved:true,open:true}))
 }
 const solve=(i,choice)=>{
  const item=siteOptions(d,state,i)[choice].item
  act(d.sites[i],item)
  return item
 }
 return {w,p,d,state,act,solve}
}

test('Five distinct towns, fifteen safe residents, all sites and cave mouths reachable from their own landing',()=>{
 assert.equal(Object.keys(outer).length,5)
 assert.equal(new Set(Object.values(outer).flatMap(d=>d.npcs.map(n=>n.name))).size,15)
 for(const id of Object.keys(outer)){
  const {w,p,d}=setup(id)
  assert.equal(outports[id].boss,d.boss)
  assert.equal(outports[id].name,d.name)
  assert.equal(outports[id].guardian,d.guardian)
  for(const q of [...d.npcs,...d.sites,d.cave]){
   if(d.npcs.includes(q))assert.ok(isSafe({...p,...q}),q.name)
   assert.ok(valid(id,q.x,q.z),id+' '+q.name)
   const course=path(p,{...q,range:1},w.props.filter(v=>v.zone===id))
   assert.ok(course.length&&dist(course.at(-1),q)<1,id+' '+q.name)
  }
 }
})

test('Each personal three-site puzzle opens its own cave exactly once. Boss reward requires proof and survives rejoining',()=>{
 for(const [id,list] of Object.entries(answers)){
  const {w,p,d,state,act,solve}=setup(id),[guide,,keeper]=d.npcs
  const stranger=join(w,2)
  const entrance=()=>points(snapshot(w,1)).find(q=>q.action==='depth'&&q.id==='entry')
  assert.equal(entrance(),undefined)
  act(guide,'begin',false);assert.equal(state.taken,false)
  act(keeper,'reveal');assert.equal(caveOpen(p,id),false)
  act(guide,'begin')
  assert.equal(frontierPoints({self:p}).length,6)
  for(const [i,choice] of list)solve(i,choice)
  assert.equal(state.step,3)
  assert.equal(entrance(),undefined)
  assert.equal(w.rewardCheckpoint,undefined)
  act(keeper,'reveal');assert.equal(w.rewardCheckpoint,true);delete w.rewardCheckpoint
  act(keeper,'reveal');assert.equal(w.rewardCheckpoint,undefined)
  assert.equal(caveOpen(p,id),true)
  assert.equal(caveOpen(stranger,id),false)
  assert.equal(record(p).quests,1)
  assert.equal(p.inv.crystal,32)
  assert.equal(dist(d.cave,entrance()),0)
  assert.equal(frontierPoints({self:p}).length,3)
  act(keeper,'claim');assert.equal(state.claimed,false)
  p.bosses[d.boss]=1
  assert.equal(w.rewardCheckpoint,undefined)
  act(keeper,'claim');assert.equal(w.rewardCheckpoint,true);delete w.rewardCheckpoint
  act(keeper,'claim');assert.equal(w.rewardCheckpoint,undefined)
  assert.equal(state.claimed,true)
  assert.equal(p.inv.raidDust,5)
  const restored=setup(id,persist(p))
  restored.act(keeper,'claim')
  assert.equal(restored.p.inv.raidDust,5)
  assert.deepEqual(restored.state,state)
  assert.equal(caveOpen(restored.p,id),true)
  assert.ok(frontierHint(restored.p).includes(d.npcs[1].name))
 }
})

test('A wrong bell clears the melody, mirrors change linked lights, and stale and cross-zone packets do nothing',()=>{
 const ice=setup('rime')
 ice.act(ice.d.npcs[0],'begin');ice.solve(0,0);ice.solve(1,0)
 assert.equal(ice.state.step,0)
 ice.act(outer.orbit.npcs[0],'begin')
 assert.equal(ice.p.frontier.orbit.taken,false)
 const sun=setup('solar')
 sun.act(sun.d.npcs[0],'begin')
 const first=sun.solve(0,0)
 assert.deepEqual(sun.state.marks,[1,1,0])
 sun.act(sun.d.sites[0],first)
 assert.deepEqual(sun.state.marks,[1,1,0])
 const next=setup('solar',persist(sun.p))
 next.solve(2,0);next.solve(1,0)
 assert.ok(next.state.solved)
 for(const id of ['falls','cinder','orbit']){
  const {act,d,state,solve}=setup(id)
  act(d.npcs[0],'begin');solve(0,id==='falls'?1:0)
  assert.equal(state.step,0)
 }
})

test('Optional town contracts check proof and spend only the specified resources, once',()=>{
 for(const id of Object.keys(outer)){
  const {w,p,d,act,state}=setup(id)
  const helper=d.npcs[1]
  act(helper,'help');assert.equal(state.helped,false)
  p.catalog['relic:rime']=true;p.angling={best:{13:82},attempts:{}}
  p.inv.ore=2;p.inv.pearl=3;p.bosses={wyvern:1,yule:1,oracle:1}
  assert.equal(w.rewardCheckpoint,undefined)
  act(helper,'help');assert.equal(w.rewardCheckpoint,true);delete w.rewardCheckpoint
  act(helper,'help');assert.equal(w.rewardCheckpoint,undefined)
  assert.equal(state.helped,true)
  assert.equal(p.inv.ore,id==='cinder'?0:2)
  assert.equal(p.inv.pearl,id==='solar'?0:3)
  assert.equal(p.inv.shard,3)
  assert.equal(record(p).quests,1)
  assert.equal(p.inv.crystal,30)
  assert.equal(w.events.filter(e=>e.type==='quest').length,1)
 }
})

test('Journal route buttons, local dialogue and choices use the same IDs as the host',()=>{
 const {p,w,d,act}=setup('falls')
 let sent,walk
 const ui={modal:'frontier',p,s:snapshot(w,1),game:{go:(target,activate)=>{walk={target,activate}}},option:(a,label)=>{sent=a;return label}}
 assert.match(frontierMenu(ui),/route-rime/)
 frontierGo(ui,'isle-falls-guide')
 assert.equal(walk.activate,true)
 ui.subject=walk.target
 p.x=walk.target.x;p.z=walk.target.z
 assert.match(frontierMenu(ui),/Accept/)
 assert.deepEqual(sent,{action:'frontier',id:d.npcs[0].id,item:'begin'})
 act(d.npcs[0],sent.item)
 assert.match(frontierMenu(ui),/isle-falls-north/)
 frontierGo(ui,'isle-falls-north')
 ui.subject=walk.target
 p.x=walk.target.x;p.z=walk.target.z
 assert.match(frontierMenu(ui),/warm cradle/)
 assert.equal(sent.id,d.sites[1].id)
 assert.ok(!caveOpen({frontier:{falls:{open:'true'}}},'falls'))
 assert.equal(initFrontier({frontier:{falls:{marks:[99,1,2]}}}).frontier.falls.step,0)
})
