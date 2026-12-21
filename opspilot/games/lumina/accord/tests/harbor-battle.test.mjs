import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {createWorld,join,leave,persist,snapshot,tick,command,points,isSafe} from '../src/sim.js'
import {advanceHarbor,harborDuration} from '../src/harbor-battle.js'
import {HarborBattleLayer} from '../src/models/harbor-battle.js'
import {houses,entrance} from '../src/map.js'

function session(){
 const w=createWorld(),a=join(w,1),b=join(w,2)
 a.auto=b.auto=false
 const step=(n=1)=>{for(let i=0;i<n;i++)tick(w,.1)}
 const act=(p,action,id)=>{command(w,p.id,{type:'act',action,id});step()}
 const view=p=>snapshot(w,p.id)
 return {w,a,b,act,step,view}
}

test('The nine actual villagers retaliate only against players in Fight stance',()=>{
 const {w,a,b,act,step,view}=session()
 const names=points(view(b)).filter(q=>q.action==='talk').map(q=>q.name)
 act(a,'mode')
 assert.ok(!isSafe(a)&&isSafe(b))
 const raid=view(a)
 assert.equal(raid.harborBattle.left,1200)
 assert.deepEqual(raid.enemies.filter(m=>m.villager).map(m=>m.name),names)
 assert.ok(!points(raid).some(q=>['enter','talk'].includes(q.action)))
 step(74)
 assert.ok(a.hp<a.maxHp)
 assert.equal(b.hp,b.maxHp)
 const spectator=view(b)
 assert.equal(spectator.enemies.length+spectator.hazards.length+spectator.shots.length,0)
 assert.equal(points(spectator).filter(q=>q.action==='talk').length,9)
 act(b,'bomb')
 assert.equal(b.inv.bomb,2)
 act(a,'mode')
 assert.equal(view(a).harborBattle,undefined)
 const hp=a.hp
 step(50)
 assert.ok(a.hp>=hp)
 assert.ok(w.harborBattle.left<1200)
})

test('Building damage is shared, persists after standing down and resets on a single 20-minute clock',()=>{
 const {w,a,b,act,step,view}=session()
 const h=houses.find(h=>h.id==='home')
 const bonds=structuredClone(a.bonds),furniture=structuredClone(a.furniture)
 Object.assign(a,entrance(h))
 act(a,'mode')
 const targets=view(a).enemies.filter(m=>m.structure)
 assert.equal(targets.length,houses.length)
 act(a,'lock','facade-home')
 act(a,'bomb')
 step(8)
 assert.ok(view(a).enemies.find(m=>m.structure===h.id).hp<targets[0].hp)
 for(let i=0;i<8&&!view(a).harborBattle.ruins;i++){
  act(a,'attack')
  step(5)
 }
 assert.equal(view(a).harborBattle.ruins,1)
 assert.ok(w.events.some(e=>e.type==='explosion'&&e.kind==='wall'))
 assert.deepEqual(a.bonds,bonds)
 assert.deepEqual(a.furniture,furniture)
 const saved=persist(a)
 assert.equal(saved.harborFight,undefined)
 const restored=join(createWorld(),3,saved)
 assert.ok(isSafe(restored))
 assert.equal(restored.inv.crystal,a.inv.crystal)
 const remaining=w.harborBattle.left
 act(b,'mode')
 act(a,'mode')
 assert.equal(view(b).harborBattle.ruins,1)
 assert.ok(w.harborBattle.left<remaining)
 advanceHarbor(w,w.harborBattle.left-.05)
 assert.ok(view(b).harborBattle)
 step()
 assert.ok(isSafe(b))
 assert.equal(b.mode,'farm')
 assert.equal(w.harborBattle,undefined)
 assert.ok(!w.enemies.some(e=>e.zone==='harbor'))
 assert.ok(!w.hazards.some(e=>e.zone==='harbor'))
 assert.ok(w.events.some(e=>e.to===b.id&&e.msg?.includes('forgives')))
 assert.ok(points(view(b)).some(q=>q.action==='enter'&&q.id===h.id))
 act(b,'mode')
 assert.ok(view(b).enemies.every(m=>m.hp===m.maxHp))
})

test('Harbor defenders stand down for the whole raid and never score as quest monsters',()=>{
 const {w,a,b,act,step,view}=session()
 a.job='Ranger'
 act(a,'mode')
 const npc=w.enemies.find(m=>m.villager==='pipkin')
 a.x=npc.x;a.z=npc.z+1
 act(a,'lock',npc.id)
 act(a,'skill')
 for(let i=0;i<5&&npc.hp;i++){act(a,'attack');step(5)}
 assert.equal(npc.hp,0)
 assert.equal(view(a).harborBattle.down,1)
 assert.ok(!a.counts['kill:*'])
 act(a,'mode')
 step(310)
 act(b,'mode')
 assert.equal(view(b).harborBattle.down,1)
 leave(w,a.id);leave(w,b.id)
 advanceHarbor(w,harborDuration)
 assert.equal(w.harborBattle,undefined)
})

test('Three.js collapses and restores the real facade at its authored scale with bounded rubble',()=>{
 const world=new T.Group()
 for(const h of houses){
  const o=new T.Object3D()
  o.name=h.id;o.scale.y=1.32
  world.add(o)
 }
 const layer=new HarborBattleLayer(world)
 const color=()=>({value:new T.Color()}),scalar=()=>({value:0})
 const sky={hemi:{intensity:1},sun:{intensity:1,color:new T.Color()},scene:{fog:{density:.02,color:new T.Color()}},
  vault:{u:{topTint:color(),horizonTint:color(),highSun:color(),day:scalar(),storm:scalar()}},
  dust:{material:{uniforms:{col:color(),speed:scalar(),radius:scalar()}},geometry:new T.BufferGeometry()}}
 const enemies=houses.map(h=>({structure:h.id,hp:0,maxHp:112,hitAt:0}))
 for(const time of [.15,.45,1,2])layer.update({harborBattle:{},enemies,time},.05,sky)
 assert.ok(sky.vault.u.storm.value>0)
 assert.ok(layer.parts.every(h=>!h.mesh.visible))
 for(const m of layer.group.children)assert.ok(m.count>0&&m.count<=m.instanceMatrix.count)
 for(const time of [3,5])layer.update({enemies:[],time},.05,sky)
 assert.ok(layer.parts.every(h=>h.mesh.visible&&h.mesh.scale.y===1.32))
 assert.ok(layer.group.children.every(m=>!m.count))
 layer.dispose()
 assert.equal(world.children.length,houses.length)
})
