import test from 'node:test'
import assert from 'node:assert/strict'
import {Group} from 'three'
import {join,command,persist,tick,createWorld,points} from '../src/sim.js'
import {path,valid} from '../src/navigation.js'
import {townAct,tickTown,npcList} from '../src/town.js'
import {intent} from '../backend/protocol.mjs'
import {pads,covered,homesteadAct,catchUpGarden,collidesDecor,shareCatalog,
 exhibits,plotSeconds,plotStage} from '../src/homestead.js'
import {HomesteadLayer} from '../src/models/homestead.js'
import {homesteadMenu} from '../src/homestead-panel.js'

function setup(){
 const w=createWorld(),p=join(w,1),act=(item,id)=>{
  const msg=intent({type:'act',action:'homestead',id,item})
  if(msg)command(w,p.id,msg)
  tick(w,.1)
 }
 return {w,p,act}
}
test('Pads validate materials, collisions, orientation, range, storage and comfort',()=>{
 const {p,act}=setup()
 for(const bad of ['place:__proto__:1','place:banner:-1','place:banner:360','place:banner:1.1','place:banner:NaN','turn:banner:123','store:banner','place:dock:5'])act(bad,0)
 act('place:banner:166',99)
 act('place:banner:107',2)
 act('place:banner:108',2)
 assert.equal(p.furniture.length,1)
 assert.equal(p.inv.crystal,16)
 assert.ok(collidesDecor(p,pads[2].x,pads[2].z))
 act('turn:banner:359',2)
 assert.equal(p.furniture[0].angle,359)
 act('store:banner',2)
 act('store:banner',2)
 assert.equal(p.inv.stored_banner,1)
 act('place:banner:271',3)
 assert.equal(p.inv.stored_banner,0)
 assert.equal(p.inv.crystal,16)
 Object.assign(p.inv,{ore:5,fir:3,fish:2,bramble:1})
 act('place:sprinkler:31',0)
 assert.equal(p.comfort,1)
 act('place:brazier:32',1)
 act('place:dock:33',20)
 assert.equal(p.comfort,2)
 const copy=join(createWorld(),2,persist(p))
 assert.deepEqual(copy.furniture,p.furniture)
 copy.x=pads[5].x;copy.z=pads[5].z
 homesteadAct(copy,{item:'place:banner:45',id:5})
 assert.equal(copy.furniture.length,4)
})
test('Every bed has sprinkler access, and max construction leaves all destinations reachable',()=>{
 const {p}=setup()
 assert.equal(new Set(pads.flatMap(covered).map(q=>q.id)).size,12)
 for(const pad of pads){
  assert.ok(valid('harbor',pad.x,pad.z))
  p.furniture.push({...pad,kind:'brazier',angle:0})
 }
 for(let t=0;t<=40;t+=.5)for(const n of npcList({time:t}))assert.ok(!collidesDecor(p,n.x,n.z),n.id)
 for(const q of points({self:p,time:2,hour:9})){
  const end=path(p,q).at(-1)||p
  assert.ok(Math.hypot(q.x-end.x,q.z-end.z)<=q.range,q.name)
 }
})
test('Growth keeps partial-night units. Offline time caps at 12h and cannot claim a harvest twice',()=>{
 const {p}=setup()
 p.counts['harvest:*']=1
 const plant=(id,item)=>townAct(p,{action:'plot',item,id},{time:0})
 p.inv.orchidSeed=1
 plant(0,'orchid')
 plant(8,'turnip')
 assert.equal(plotSeconds(p,p.plots[0]),180)
 assert.equal(plotSeconds(p,p.plots[8]),30)
 p.inv.ore=2
 homesteadAct(p,{item:'place:sprinkler:70',id:0})
 tickTown(p,1,{})
 assert.equal(p.plots[8].water,true)
 assert.equal(p.plots[0].water,false)
 assert.equal(plotStage(p.plots[8]),'Growing')
 p.nodeTimers.ore=50000
 assert.equal(catchUpGarden(p,2000,1000),'')
 assert.match(catchUpGarden(p,1000,86401000),/2 crops/)
 assert.equal(p.nodeTimers.ore,6800)
 assert.equal(plotStage(p.plots[0]),'Ready')
 assert.equal(catchUpGarden(p,p.savedAt,86401000),'')
 p.mastery.orchid=10
 plant(0,'harvest')
 plant(0,'harvest')
 assert.equal(p.inv.orchid,2)
 assert.equal(plotStage(p.plots[0]),'Empty')
})
test('Exhibits share records across owned characters without issuing inventory or duplicate donations',()=>{
 const {p,act}=setup()
 const names=Object.keys(exhibits).slice(0,6)
 act('exhibit:'+names[0])
 assert.deepEqual(p.donated,{})
 for(const key of names){
  p.catalog[key]=true
  act('exhibit:'+key)
  act('exhibit:'+key)
 }
 assert.equal(Object.keys(p.donated).length,6)
 assert.equal(p.museumRank,1)
 assert.equal(p.museumTitle,'Tidewatcher')
 act('title:3')
 assert.equal(p.museumTitle,'Tidewatcher')
 const q=join(createWorld(),2)
 p.inv.raidDust=130
 shareCatalog(q,[persist(p)])
 assert.equal(q.inv.raidDust,undefined)
 assert.deepEqual(q.donated,p.donated)
 assert.equal(q.museumRank,1)
})
test('Crafted items cannot be used unowned, outside their context or while their effect remains',()=>{
 const {p,act}=setup()
 act('use:attunement')
 assert.equal(p.charmTime,0)
 Object.assign(p.inv,{raidDust:2,ore:2,carrot:2,fish:1,honey:1,turnip:1,essence:1})
 for(const key of ['attunement','attunement','sonarFlare','wardDraught'])act('make:'+key)
 act('use:attunement')
 act('use:attunement')
 assert.equal(p.inv.attunement,1)
 assert.ok(p.charmTime>179)
 act('use:wardDraught')
 assert.ok(p.shield>11&&p.ward===null)
 act('use:sonarFlare')
 assert.equal(p.sonar,0)
 Object.assign(p,{zone:'sea',x:0,z:16})
 act('use:sonarFlare')
 assert.ok(p.sonar>89)
 assert.equal(p.inv.sonarFlare,0)
})
test('All six models and museum render, remain stable and dispose. All workshop panels have content',()=>{
 const {p}=setup()
 const root=new Group(),layer=new HomesteadLayer(root)
 p.furniture=['sprinkler','trophy','banner','arch','brazier','dock'].map((kind,i)=>({...pads[i===5?20:i],kind,angle:20*i}))
 for(const key in exhibits)p.donated[key]=p.catalog[key]=true
 const s={self:p,time:42}
 layer.update(s,.016)
 const first=root.children[0]
 layer.update(s,.016)
 assert.equal(root.children[0],first)
 first.traverse(o=>{if(o.isMesh)assert.ok(o.geometry.attributes.position.array.every(Number.isFinite))})
 p.furniture.pop()
 layer.update(s,.016)
 assert.equal(root.children.length,1)
 assert.notEqual(root.children[0],first)
 layer.dispose()
 assert.equal(root.children.length,0)
 const ui={p,option:(_,name)=>name}
 assert.match(homesteadMenu(ui),/Place here|Rotate/)
 for(const tab of ['farm','supply','museum']){
  ui.estate.tab=tab
  assert.ok(homesteadMenu(ui).length>200)
 }
})
