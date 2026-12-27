import {bellRooms} from '../src/bellspire.js'
import {ateliers} from '../src/frontier-houses.js'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {zones,houses,entrance,plots,dock,terrainMap,settlementSites,settlementPlots} from '../src/map.js'
import {ports,islands} from '../src/sea.js'
import {scenery} from '../src/landmarks.js'
import {path} from '../src/navigation.js'
import {createWorld,join,snapshot,points,dist,valid} from '../src/sim.js'
import {npcList} from '../src/town.js'

test('Every destination, interior activity and exit has a path from its spawn',()=>{
  const w=createWorld(),p=join(w,1)
  assert.deepEqual(new Set(Object.keys(scenery)),new Set([...Object.keys(zones),...Object.keys(bellRooms),...Object.keys(ateliers),...houses.map(h=>h.id)]))
  for(const zone in scenery){
    const z=zone==='harbor'?5:zones[zone]||bellRooms[zone]?18:2.6
    Object.assign(p,{zone,x:0,z})
    assert.ok(valid(zone,0,z),zone+' spawn')
    const s=snapshot(w,1)
    for(const q of points(s)){
      const steps=path(p,q,s.props)
      const end=steps.at(-1)||p
      assert.ok(dist(q,end)<=q.range,zone+' '+q.id+' out of reach')
      for(const k of steps)assert.ok(valid(zone,k.x,k.z))
    }
  }
  for(const h of houses){
    const {x,z}=entrance(h)
    assert.ok(valid('harbor',x,z),h.name)
    assert.equal(valid('harbor',h.x,h.z),false)
  }
  for(const p of plots)assert.ok(valid('harbor',p.x,p.z),'plot '+p.id)
  for(const zone in zones){
    assert.ok(valid(zone,dock.x,dock.z))
    assert.equal(valid(zone,3.85,dock.z),false,'cannot walk on the sea')
  }
})

test('Skiffs can approach every landing and cannot cross islands or piers',()=>{
  for(const i of islands)assert.equal(valid('sea',i.x,i.z),false,i.name)
  for(const p of ports){
    const side=p.id==='harbor'?-1:1
    assert.ok(valid('sea',p.x,p.z+side*4),p.name)
    assert.ok(valid('sea',p.x,p.z),p.name)
    assert.equal(valid('sea',p.x,p.z-side*2),false,p.name)
  }
})

test('Sunspire has a clear fighting circle and Willowstead keeps lots and piers distinct',()=>{
  for(let j=0;j<360;j++){
    const a=j*Math.PI/180
    assert.ok(valid('arena',13*Math.cos(a),-2+13*Math.sin(a)))
  }
  for(const p of settlementPlots){
    assert.equal(valid('settlement',p.x,p.z),false)
    assert.ok(valid('settlement',p.x,p.z+2.65))
  }
  const q=settlementSites.find(q=>q.kind==='dock')
  assert.ok(valid('settlement',q.x,q.z+5))
  assert.equal(valid('settlement',q.x+2,q.z+5),false)
  assert.equal(valid('settlement',q.x,q.z+5.5),false)
})

test('Both watches walk clear routes throughout a full 960-second day',()=>{
  const people=new Set()
  for(let time=0;time<960;time+=.25){
    const hour=(9+time/40)%24
    for(const n of npcList({time,hour})){
      assert.ok(valid('harbor',n.x,n.z),n.name+' at '+time)
      people.add(n.id)
    }
  }
  assert.ok(people.size>=9)
})

test('Static scenery references packed glTF roots, embedded images and all landscape maps',()=>{
  const glb=readFileSync(new URL('../public/assets/models/pack.glb',import.meta.url))
  assert.equal(glb.readUInt32LE(0),0x46546c67)
  assert.equal(glb.readUInt32LE(8),glb.length)
  const data=JSON.parse(glb.subarray(20,20+glb.readUInt32LE(12)))
  const ids=new Set(data.scenes[data.scene||0].nodes.map(i=>data.nodes[i].extras?.assetId))
  for(const img of data.images)assert.ok(data.bufferViews[img.bufferView])
  const names=new Set()
  for(const file of ['village','coast','battlelands','interiors','commons','passage']){
    const source=readFileSync(new URL('../src/models/'+file+'.js',import.meta.url),'utf8')
    for(const [,key] of source.matchAll(/\bput\('([^']+)'/g)){
      assert.ok(ids.has(key),file+' missing '+key)
      names.add(key)
    }
  }
  assert.ok(names.size>=85)
  for(const zone in zones)for(const suffix of ['','-sky','-nor_gl','-Rough']){
    const img=readFileSync(new URL('../public/assets/terrain/'+terrainMap(zone)+suffix+'.jpg',import.meta.url))
    assert.equal(img.readUInt16BE(0),0xffd8)
    assert.equal(img.readUInt16BE(img.length-2),0xffd9)
  }
})
