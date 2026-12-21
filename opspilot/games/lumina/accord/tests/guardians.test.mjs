import test from 'node:test'
import assert from 'node:assert/strict'
import {Box3} from 'three'
import {guardians,islandPatrols} from '../src/guardians.js'
import {bossKinds,combatAct,initCombat,initFighter,spawnDepth,tickCombat} from '../src/combat.js'
import {creature} from '../src/models/creatures.js'
import {depthPlan} from '../src/depth-plan.js'
import {outports} from '../src/outer-isles.js'
import {valid} from '../src/navigation.js'

function room(zone,kind,tier=1){
 const w={time:0,events:[],players:[]}
 initCombat(w)
 if(zone.startsWith('deep-')){
  const plan=depthPlan(zone)
  assert.ok(plan)
  assert.equal(plan.guardian,kind)
  w.enemies=[]
  spawnDepth(w,zone,[[kind,plan.boss.x,plan.boss.z]],[],tier)
 }
 const m=w.enemies.find(q=>q.zone===zone&&q.kind===kind)
 assert.ok(m&&m.boss)
 w.enemies=[m]
 w.props=[]
 const p={zone,mode:'fight',id:1,job:'Knight',hp:500,maxHp:500,x:m.x,z:m.z+2,yaw:Math.PI,level:1,gear:0,inv:{bomb:2}}
 if(zone.startsWith('deep-'))p.depth=m.depth={stage:3}
 initFighter(p)
 w.players.push(p)
 const awards=[]
 const ctx={emit:e=>w.events.push(e),get time(){return w.time},move:()=>{},progress:()=>{},boss:(q,foe,stats)=>awards.push([q.id,foe.kind,stats])}
 const step=n=>{for(let i=0;i<n;i++){w.time+=1/30;tickCombat(w,1/30,ctx)}}
 return {m,p,w,awards,step,hit:()=>combatAct(w,p,'attack',ctx)}
}

test('Five dedicated island patrols guard accessible arenas and leave the quay safe',()=>{
 const w={players:[],time:0}
 initCombat(w)
 assert.equal(Object.keys(islandPatrols).length,5)
 for(const [zone,{boss,guardian}] of Object.entries(outports)){
  const pack=w.enemies.filter(q=>q.zone===zone)
  const m=pack.find(q=>q.boss)
  assert.ok(bossKinds.includes(boss))
  assert.deepEqual([m.kind,m.name,m.x,m.z],[boss,guardian,0,-11])
  assert.ok(m.maxHp>=1200)
  for(const q of [...pack,...w.props.filter(q=>q.zone===zone)])assert.ok(valid(zone,q.x,q.z)&&q.z<=15)
  const p={id:w.players.length+1,x:0,z:15.05,hp:130,maxHp:130,zone,mode:'fight',auto:true,inv:{}}
  initFighter(p);w.players.push(p)
 }
 for(let i=0;i<180;i++){
  w.time+=1/30
  tickCombat(w,1/30,{time:w.time,emit:()=>{},move:()=>{}})
 }
 assert.ok(w.players.every(p=>p.hp===130))
 assert.ok(w.enemies.every(m=>m.target==null))
 assert.equal(w.hazards.length,0)
})

test('Fifteen attacks announce a fixed footprint, each has a reaction window and a bounded hazard count',()=>{
 const names=new Set()
 for(const [zone,{boss}] of Object.entries(outports))for(let turn=0;turn<3;turn++){
  const {w,m,p,step}=room(zone,boss)
  Object.assign(m,{phase:3,sequence:turn})
  step(16)
  assert.equal(m.state,'windup')
  assert.ok(m.tell.length>8)
  names.add(m.tell)
  assert.ok(w.hazards.length>=2&&w.hazards.length<=7,m.tell)
  const warning=w.hazards[0]
  assert.ok(w.hazards.every(h=>h.t>.62&&h.mob===m.id&&Number.isFinite(h.x+h.z+h.r+h.power)))
  const anchor=[warning.x,warning.z,warning.yaw]
  p.x+=5
  step(6)
  assert.deepEqual([warning.x,warning.z,warning.yaw],anchor)
 }
 assert.equal(names.size,15)
})
test('Every new cave tier spawns its intended boss, scales affixes and grants a single completion',()=>{
 for(const [zone,{boss}] of Object.entries(outports))for(let tier=1;tier<=5;tier++){
  const {m,step,hit,awards}=room('deep-'+zone+'-'+tier,boss,tier)
  assert.equal(m.affixes.length,tier-1)
  step(15)
  assert.equal(m.state,'windup')
  hit()
  assert.ok(m.hp<m.maxHp)
  step(14);m.hp=1;hit();step(15)
  assert.equal(awards.length,1,boss)
  assert.equal(awards[0][1],boss)
  assert.ok(awards[0][2].damage>0)
 }
})

test('All five animated guardians share buffers and fit the encounter render budget',()=>{
 for(const kind of Object.keys(guardians)){
  const g=creature(kind),clone=creature(kind)
  assert.equal(g.getObjectByProperty('isMesh',true).geometry,clone.getObjectByProperty('isMesh',true).geometry)
  let calls=0,triangles=0
  g.traverse(o=>{
   if(!o.isMesh)return
   calls++
   triangles+=o.geometry.attributes.position.count/3
   for(const a of Object.values(o.geometry.attributes))assert.ok(a.array.every(Number.isFinite))
  })
  assert.ok(calls<=14&&triangles<2400,kind)
  for(const state of ['idle','patrol','chase','windup','strike','stagger','enrage','dead']){
   g.userData.update({state,x:0,z:0,yaw:1,hp:state==='dead'?0:100,phase:3,death:.19},.08)
   const bounds=new Box3().setFromObject(g,true)
   assert.ok(Number.isFinite(bounds.max.length()+bounds.min.length()))
   if(state!=='dead')assert.ok(bounds.min.y>-.65&&bounds.max.y<6.4)
  }
  g.userData.dispose();clone.userData.dispose()
 }
})
