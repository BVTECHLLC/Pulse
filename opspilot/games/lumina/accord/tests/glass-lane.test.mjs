import test from 'node:test'
import assert from 'node:assert/strict'
import {createWorld,join,snapshot,command,tick,persist,points,dist,valid} from '../src/sim.js'
import {path} from '../src/navigation.js'
import {stations,caseFile,stationCount} from '../src/glass-lane.js'
import {earshot} from '../src/earshot.js'
import {intent} from '../backend/protocol.mjs'
import {salvage,patrols} from '../src/corsairs.js'
import {channel,pace} from '../../vale/tides.js'
import {islands,islandWalk} from '../../vale/archipelago.js'
import {headlands} from '../src/models/headlands.js'
import {workspace} from '../src/models/compiler.js'

function start(saved){
 const w=createWorld(),p=join(w,1,saved)
 const send=(action,id,item)=>{command(w,p.id,intent({type:'act',action,id,item}));tick(w,.08)}
 const find=(id,action)=>points(snapshot(w,p.id)).find(q=>q.id===id&&q.action===action)
 const walkTo=(zone,id,action='witness')=>{
  Object.assign(p,{zone,x:0,z:18})
  const q=find(id,action)
  const steps=path(p,q,snapshot(w,p.id).props)
  assert.ok(steps.every(k=>valid(zone,k.x,k.z)))
  const last=steps.at(-1)
  assert.ok(last&&dist(last,q)<q.range,id)
  Object.assign(p,last)
  return q
 }
 return {w,p,send,find,walkTo}
}

test('All 30 tide stations can be reached and copied once by their visitor',()=>{
 const {w,p,send,walkTo}=start(),other=join(w,2)
 const initial=p.inv.crystal,glass=p.inv.prismglass||0
 assert.equal(stations.length,30)
 for(const q of stations){
  Object.assign(p,{zone:q.zone,x:0,z:18,invuln:999})
  send('witness',q.id)
  assert.ok(!p.catalog['station:'+q.id])
  walkTo(q.zone,q.id)
  send('witness',q.id)
  send('witness',q.id)
  assert.ok(p.catalog['station:'+q.id])
 }
 assert.equal(p.inv.crystal,initial+90)
 assert.equal(p.inv.prismglass,glass+5)
 assert.equal(stationCount(other),0)
 assert.equal(stationCount(start(persist(p)).p),30)
 for(const zone of new Set(stations.map(q=>q.zone))){
  const m=workspace(zone)
  headlands(m)
  const scene=m.finalize()
  scene.userData.update(5,.03,p)
  scene.traverse(obj=>{
   if(obj.geometry)assert.ok(obj.geometry.attributes.position.array.every(Number.isFinite))
  })
 }
})

test('A nearby conversation stays open while stepping away, expires on exit and never transfers to a different speaker',()=>{
 const {p,send,find,w}=start()
 const q=find('mira','talk')
 p.x=q.x;p.z=q.z+4
 send('listen','mira','talk')
 send('talk','mira','glass')
 assert.equal(p.catalog['lead:mira'],undefined)
 p.z=q.z+1
 send('listen','mira','talk')
 p.z=q.z+4
 send('talk','mira','glass')
 assert.equal(p.catalog['lead:mira'],true)
 const waiting=p.lines.mira
 p.z=q.z+earshot+1
 tick(w,.05)
 p.z=q.z+4
 send('talk','mira','greet')
 assert.equal(p.lines.mira,waiting)
 send('talk','finch','glass')
 assert.equal(p.catalog['lead:finch'],undefined)
})
test('The lost addresses accept evidence in any order and pay once after a conversation',()=>{
 const {w,p,send,walkTo}=start()
 for(const id of ['mira','finch','pearl']){
  walkTo('harbor',id,'talk')
  send('talk',id,'glass')
  assert.equal(caseFile(p,id).started,true)
  assert.equal(caseFile(p,id).ready,false)
 }
 for(const [zone,id] of [['gale','gale-east'],['settlement','settlement-west'],['wicklight','wicklight-west'],['glassfin','glassfin-east']]){
  walkTo(zone,id)
  send('witness',id)
 }
 salvage(w,p,patrols[0])
 p.catalog['bell:print']=true
 p.catalog['bell:route']='pilots'
 for(const id of ['mira','finch','pearl']){
  assert.equal(caseFile(p,id).ready,true)
  walkTo('harbor',id,'talk')
  const before=p.inv.crystal
  send('talk',id,'glass')
  send('talk',id,'glass')
  assert.equal(p.inv.crystal,before+24)
  assert.equal(caseFile(start(persist(p)).p,id).done,true)
 }
 const scrap=p.inv.scrap
 salvage(w,p,patrols[1])
 assert.equal(p.inv.scrap,scrap+4)
})
test('The six Nine Shores islands have wider skiff channels and reachable new shorelines',()=>{
 for(const [zone,map] of Object.entries(islands)){
  assert.ok(islandWalk(map.bounds[0]+1,map.bounds[1]+1,zone))
  assert.ok(channel(-35,66)&&channel(35,66))
  assert.ok(!channel(37,66)&&!channel(0,69))
 }
 assert.equal(pace({skiff:true},false),15)
 assert.equal(pace({skiff:true},true),25)
})
