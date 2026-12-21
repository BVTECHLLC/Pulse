import test from 'node:test'
import assert from 'node:assert/strict'
import {createWorld,join,command,tick,persist,points,snapshot,dist} from '../src/sim.js'
import {ports,isOpenSea} from '../src/sea.js'
import {intent} from '../backend/protocol.mjs'
import {dock,zones} from '../src/map.js'

test('Every scheduled ferry has a skiff, with safe water on departure',()=>{
 for(const id of Object.keys(zones).filter(z=>!['arena','sea'].includes(z))){
  const w=createWorld(),p=join(w,9)
  const port=ports.find(q=>q.id===id)
  assert.ok(port,id)
  Object.assign(p,{zone:id,...dock})
  command(w,p.id,intent({type:'act',action:'boat',id:'dock'}))
  assert.equal(p.zone,'sea',id)
  assert.equal(dist(port,p),4,id)
  assert.ok(isOpenSea(p.x,p.z),id)
 }
})

test('Existing Willowstead save can walk to the ferry, free sail, return, and keep the same island and wallet',()=>{
 let w=createWorld(),p=join(w,32,{zone:'settlement',x:0,z:5,inv:{crystal:180,scrap:5,timber:24},saveVersion:2})
 const act=(action,id,item)=>command(w,p.id,intent({type:'act',action,id,item}))
 const step=n=>{for(let i=0;i<n;i++)tick(w,1/30)}
 function go(id){
  const q=points(snapshot(w,p.id)).find(q=>q.id===id)
  assert.ok(q,id)
  command(w,p.id,intent({type:'walk',x:q.x,z:q.z,range:q.range}))
  step(600)
  assert.ok(dist(p,q)<q.range,id)
 }
 act('boat','dock')
 assert.equal(p.zone,'settlement','no arbitrary launch far from the pier')
 step(5);go('plot7');act('settle','plot7','build:cabin');step(5)
 assert.equal(p.settlement.lots[7].kind,'cabin')
 go('dock');act('boat','dock')
 assert.equal(p.zone,'sea')
 go('harbor');act('land','harbor')
 assert.equal(p.zone,'harbor')
 step(15);go('dock');act('boat','dock');go('settlement')
 act('land','settlement')
 assert.deepEqual([p.zone,p.mode],['settlement','farm'])
 const saved=persist(p)
 w=createWorld();p=join(w,32,saved)
 assert.equal(p.zone,'settlement')
 assert.equal(p.settlement.lots[7].kind,'cabin')
 assert.equal(p.inv.crystal,180)
})
