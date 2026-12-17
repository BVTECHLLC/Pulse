import test from 'node:test'
import assert from 'node:assert/strict'
import {route,motionChange} from '../vale/navigation.js'
import {walkable,region} from '../vale/atlas.js'
import {passGate,ZONES,CAMPS} from '../vale/luminaConfig.js'
import {points} from '../vale/points.js'
import {expedition} from './expedition-fixture.mjs'

test('mouse travel reaches every point with legal segments, including the bridge and locked prompts',()=>{
 for(const zone of Object.keys(ZONES)){
   for(const keys of new Set([ZONES[zone].required,4])){
     const p={x:0,y:zone==='field'||zone==='coast'?14:zone==='arena'?10:8,zone,keys}
     for(const point of [...points,...CAMPS].filter(t=>t.zone===zone)){
       const path=route(p,point)
       assert.ok(path,point.id)
       let a=p
       for(const b of path){
         const n=Math.ceil(6*Math.hypot(a.x-b.x,a.y-b.y))
         for(let i=1;i<=n;i++){
           const x=a.x+(b.x-a.x)*i/n,y=a.y+(b.y-a.y)*i/n
           assert.ok(walkable(x,y,zone)&&passGate(x,y,zone,keys),point.id)
         }
         a=b
       }
       assert.ok(Math.hypot(point.x-a.x,point.y-a.y)<(point.range||.5),point.id)
     }
   }
 }
})
test('pointer does not plan through unknown space, solid walls or closed portals',()=>{
 const p={x:0,y:14,keys:0,zone:'field'}
 for(const t of [null,{x:0,y:Infinity},{x:100,y:0},{x:0,y:1,zone:'arena'},{x:6,y:10},{x:15,y:2}])assert.equal(route(p,t),null)
 assert.ok(route({...p,keys:1},{x:15,y:2}))
})
test('camps support multi-target spell rotations and award every defeated creature exactly once',t=>{
 const {hero,march,tick,restart}=expedition(t),p=hero('Evensong')
 const camp=CAMPS[0]
 for(const c of CAMPS)assert.equal(region(c.x,c.y,c.zone),c.name)
 for(const point of route(p.data(),camp))march([p],point.x,point.y)
 p.act('skillA',{target:'bud3'});tick(3)
 assert.equal(p.data().charge,26)
 p.act('skillB');tick(3)
 assert.equal(p.data().kills,3)
 assert.equal(p.data().inventory.essence,3)
 p.act('skillB');tick(3)
 restart([p])
 assert.equal(p.data().kills,3)
 assert.equal(p.data().charge,52)
})

test('lagging camera can catch up without dropping the active route, inputs or target',()=>{
 const spawn={zone:'harbor',x:-2,y:3}
 let previous=spawn,focus=spawn,corrections=0
 for(let i=1;i<=20;i++){
   const next={...spawn,x:spawn.x+.85*i}
   const change=motionChange(previous,next,focus)
   assert.notEqual(change,'warp')
   if(change==='catchup'){focus=next;corrections++}
   previous=next
 }
 assert.ok(corrections>0)
 assert.equal(motionChange(previous,{...previous,zone:'field'},focus),'warp')
 assert.equal(motionChange(previous,spawn,focus),'warp')
 assert.equal(motionChange(null,spawn,null),'warp')
})
