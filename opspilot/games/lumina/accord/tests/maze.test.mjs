import test from 'node:test'
import assert from 'node:assert/strict'
import {depthFree,depthPlan,depthWalkable,trapPosition} from '../src/depth-plan.js'
import {depthPoints,enterDepth} from '../src/depths.js'
import {initFrontier,outer} from '../src/frontier.js'
import {createWorld,join,command,tick} from '../src/sim.js'
import {tuning} from '../src/voyage.js'

// Flood the navigator's half-metre grid, including intact barrels and kegs.
// Each connected component must end at the first unopened rune gate.
function flood(zone,stage,occupied){
 const p={zone,depth:{stage}}
 const steps=[{x:0,z:18}],keys=new Set([18])
 for(const {x,z} of steps)for(const [u,v] of [[.5,0],[-.5,0],[0,.5],[0,-.5]]){
  const X=x+u,Z=z+v,id=256*X+Z
  if(keys.has(id)||!occupied.has(id)||!depthFree(p,X,Z))continue
  keys.add(id)
  steps.push({x:X,z:Z})
 }
 return q=>keys.has(256*q.x+q.z)
}
test('All cave tiers have unique floors and traversable branches with no gate bypasses',()=>{
 const layouts=new Set()
 for(const port of tuning.depth.ports)for(let tier=1;tier<=tuning.depth.tiers;tier++){
  const zone='deep-'+port+'-'+tier,plan=depthPlan(zone),occupied=new Set()
  assert.ok(Math.abs(plan.spring.x)>=29)
  let floor=''
  for(let x=-34;x<=34;x+=.5)for(let z=-38;z<=21;z+=.5){
   const walkable=depthWalkable(zone,x,z)
   floor+=walkable?'1':'0'
   if(walkable&&!plan.props.some(([,a,b])=>Math.abs(a-x)<.98&&Math.abs(b-z)<.95))occupied.add(x*256+z)
  }
  assert.ok(!layouts.has(floor),zone+' repeats another floor')
  layouts.add(floor)
  for(const trap of plan.traps)for(const t of [0,1,2,3]){
   const {x,z}=trapPosition(trap,t)
   assert.ok(depthWalkable(zone,x,z),zone+' floats a trap')
  }
  for(let stage=0;stage<=3;stage++){
   const reaches=flood(zone,stage,occupied)
   assert.ok([...plan.runes,plan.plate].every(reaches),zone+' a branch cannot be completed')
   assert.equal(reaches(plan.shrine),stage>=1,zone+' shrine')
   assert.equal(reaches(plan.warden),stage>=1,zone+' warden')
   assert.equal(reaches(plan.crossing),stage>=2,zone+' crossing')
   assert.equal(reaches(plan.spring),stage>=2,zone+' Tidewell')
   assert.equal(reaches(plan.boss),stage>=3,zone+' guardian')
  }
 }
})
const advance=(w,n=1)=>{for(let i=0;i<n;i++)tick(w,.1)}
const place=(p,r)=>Object.assign(p,{x:r.x,z:r.z})
const act=(w,p,id,item)=>command(w,p.id,{type:'act',action:'depth',id,item})
function unlock(p,port){
 initFrontier(p)
 p.frontier[port].open=true
 p.caveTiers={[port]:3}
 p.zone=port
 place(p,outer[port].cave)
}
test('Hidden mouths, tier selection and altar access are validated by the host',()=>{
 for(const port of Object.keys(outer)){
  const w=createWorld(),p=join(w,1)
  p.zone=port
  place(p,outer[port].cave)
  assert.deepEqual(depthPoints({self:p}),[])
  act(w,p,'entry')
  assert.equal(p.zone,port)
  assert.match(enterDepth(w,p,port,1),/Discover/)
  unlock(p,port)
  for(const item of ['0','-1','4','3e0','03',3]){
   advance(w)
   act(w,p,'entry',item)
   assert.equal(p.zone,port)
  }
  place(p,tuning.depth.gate)
  advance(w)
  act(w,p,'entry','3')
  assert.equal(p.zone,port)
  place(p,outer[port].cave)
  advance(w)
  act(w,p,'entry','3')
  assert.equal(p.zone,'deep-'+port+'-3')
  assert.equal(depthPlan(p.zone).guardian,port+'lord')
 }
})
test('Late arrivals inherit seals, thawing requires uninterrupted contact, Tidewell is personal',()=>{
 const w=createWorld(),a=join(w,1),b=join(w,2)
 for(const p of [a,b])unlock(p,'rime')
 act(w,a,'entry','3')
 const plan=depthPlan(a.zone)
 place(a,plan.plate)
 advance(w,5)
 act(w,a,'plate')
 assert.equal(a.depth.stage,0)
 place(a,plan.runes[0])
 advance(w,10)
 place(a,plan.plate)
 advance(w)
 place(a,plan.runes[0])
 advance(w,10)
 assert.equal(a.depth.runes,0)
 advance(w,8)
 act(w,b,'entry','3')
 assert.equal(b.zone,a.zone)
 assert.equal(b.depth.runes,1)
 for(const rune of plan.runes.slice(1)){
  place(b,rune)
  advance(w,18)
 }
 place(a,plan.plate)
 advance(w)
 assert.equal(b.depth.stage,1)
 const guard=w.enemies.find(m=>m.zone===a.zone&&m.elite)
 guard.hp=0
 advance(w)
 assert.equal(a.depth.stage,2)
 place(a,plan.spring)
 a.hp=10
 act(w,a,'spring')
 assert.equal(a.hp,a.maxHp)
 assert.ok(a.depth.drank&&!b.depth.drank)
 assert.ok(!depthPoints({self:a}).some(q=>q.id==='spring'))
 assert.ok(depthPoints({self:b}).some(q=>q.id==='spring'))
})

test('Vents and lenses announce their blast before damaging a player who stays on the seal',()=>{
 for(const port of ['cinder','solar']){
  const w=createWorld(),p=join(w,1)
  unlock(p,port)
  act(w,p,'entry','1')
  const plan=depthPlan(p.zone)
  place(p,plan.runes[0])
  p.invuln=0
  advance(w,10)
  assert.equal(p.depth.runes,1)
  assert.equal(p.hp,p.maxHp)
  assert.ok(w.hazards.some(h=>h.zone===p.zone&&h.kind===plan.burst&&h.t>0&&h.shape===(port==='cinder'?'circle':'lane')))
  advance(w,16)
  assert.ok(p.hp<p.maxHp)
 }
})
