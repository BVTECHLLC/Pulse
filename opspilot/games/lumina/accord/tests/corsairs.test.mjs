import test from 'node:test'
import assert from 'node:assert/strict'
import {createWorld,join,leave,command,tick,snapshot,persist,dist,drain} from '../src/sim.js'
import {patrols,hullContact,gunBearing} from '../src/corsairs.js'
import {ports,isOpenSea,islands} from '../src/sea.js'
import {intent,inView} from '../backend/protocol.mjs'

function start(lane){
 const w=createWorld(),p=join(w,1),peer=join(w,2)
 Object.assign(p,{zone:'sea',x:lane.x,z:lane.z+lane.r+.2})
 Object.assign(peer,{zone:'sea',x:p.x+1,z:p.z})
 const step=(n=1)=>{for(let i=0;i<n;i++)tick(w,1/30)}
 const act=item=>command(w,p.id,intent({type:'act',action:'duel',item}))
 const sail=(dx=0,dz=-1)=>command(w,p.id,intent({type:'move',dx,dz}))
 const view=()=>snapshot(w,p.id)
 const ship=()=>view().players.find(q=>q.id===-2)
 step(2)
 assert.ok(!p.duel,'no boarding an idle boat')
 sail();step()
 assert.equal(p.duel.ambush,lane.name)
 assert.equal(ship().fleet.hull,'raider')
 assert.ok(!snapshot(w,peer.id).players.find(q=>q.id===-2))
 assert.equal(p.duel.state,'countdown')
 step(76)
 return {w,p,peer,step,act,sail,view,ship}
}

test('A new traveler can clear every Blackwake station and bank salvage exactly once',()=>{
 for(const lane of patrols){
  const {w,p,peer,step,act,sail,view,ship}=start(lane)
  const stats={...p.duelStats},before={...p.inv}
  for(let n=0;n<450&&p.duel.state==='fight';n++){
   if(!p.duel.reload)act('fire')
   step()
   assert.ok(isOpenSea(ship().x,ship().z))
  }
  assert.equal(p.duel.result,'Victory',lane.name)
  assert.equal(p.inv.crystal,before.crystal+lane.spoils)
  assert.equal(p.inv.timber,before.timber+3)
  assert.equal(p.inv.scrap,before.scrap+2)
  assert.equal(p.catalog['corsair:'+lane.id],true)
  assert.equal(w.rewardCheckpoint,true)
  assert.equal(p.hp,p.maxHp)
  assert.equal(peer.hp,peer.maxHp)
  assert.deepEqual(p.duelStats,stats)
  assert.deepEqual(view().duelBoard,[])
  const events=drain(w)
  assert.equal(events.filter(e=>e.type==='founder').length,1)
  assert.ok(!events.some(e=>e.type==='broadside'&&inView(e,peer)))
  const saved=persist(p)
  assert.equal(saved.duel,undefined)
  leave(w,p.id)
  const restored=join(w,1,saved)
  sail();step(10)
  assert.equal(restored.duel,undefined)
  assert.deepEqual(restored.inv,saved.inv)
 }
})
test('Warning stays fixed while a dodge clears the firing line, and withdrawal grants passage',()=>{
 const {w,p,step,act,ship,sail,view}=start(patrols[0])
 step(20)
 const locked={...ship().duel.warning}
 assert.ok(locked.left>0)
 sail(1,0);step(12)
 assert.equal(ship().duel.warning.x,locked.x)
 assert.equal(ship().duel.warning.z,locked.z)
 assert.ok(dist(locked,p)>3)
 step(46)
 assert.equal(p.duel.hp,p.duel.maxHp)
 assert.ok(drain(w).some(e=>e.type==='broadside'&&e.who===-2))
 const x=p.x
 act('leave')
 assert.equal(p.duel,undefined)
 assert.equal(p.x,x,'escaping should preserve steering')
 sail();step(10)
 assert.ok(!p.duel&&!view().duelShots)
 assert.equal(p.inv.crystal,20)
 assert.equal(p.catalog['corsair:amber'],undefined)
})
test('A shipwreck is survivable and never spends gear or gives a PvP loss',()=>{
 const {p,step,sail}=start(patrols[2])
 const wallet={...p.inv}
 step(30*20)
 assert.equal(p.duel,undefined)
 assert.deepEqual(p.inv,wallet)
 assert.equal(p.duelStats.losses,0)
 assert.equal(p.hp,p.maxHp)
 sail();step(10)
 assert.ok(!p.duel)
})
test('A plotted passage to Bellspire is recoverable through a real encounter',()=>{
 const w=createWorld(),p=join(w,1)
 Object.assign(p,{zone:'sea',x:0,z:18})
 const port=ports.find(q=>q.id==='bellspire')
 const plot=()=>command(w,1,intent({type:'walk',x:port.x,z:port.z,range:2}))
 plot()
 let fought=false,resumed=false
 for(let i=0;i<1200&&dist(p,port)>2;i++){
  tick(w,1/30)
  if(p.duel){
   fought=true
   if(!p.duel.reload)command(w,1,{type:'act',action:'attack'})
  }else if(fought&&!resumed){plot();resumed=true}
 }
 assert.ok(fought&&resumed&&p.catalog['corsair:watch'])
 assert.ok(dist(p,port)<port.range)
 command(w,1,{type:'act',action:'land',id:'bellspire'})
 assert.equal(p.zone,'bellspire')
})
test('The hull sweep detects side crossings and bow grazes while a close miss stays a miss',()=>{
 const ship={x:0,z:0,yaw:0}
 const shot={x:-4,z:2.15,vx:28,vz:0}
 assert.ok(hullContact(shot,ship,ship,.3)<1)
 assert.equal(hullContact(shot,{...ship,yaw:Math.PI/2},ship,.3),Infinity)
 assert.equal(hullContact({...shot,z:2.5},ship,ship,.3),Infinity)
 assert.ok(hullContact({x:0,z:0,vx:0,vz:1},{...ship,x:3},{x:-3,z:0},.1)<1)
 const q={x:0,z:14},v={vx:6,vz:0}
 assert.ok(gunBearing(ship,q,null,v)>0)
 assert.equal(gunBearing(ship,q,q,v),0)
})
test('Two skiffs approaching head on cannot pass through each other',()=>{
 const w=createWorld(),p=join(w,1),q=join(w,2)
 Object.assign(p,{zone:'sea',x:0,z:18})
 Object.assign(q,{zone:'sea',x:0,z:10})
 command(w,1,{type:'act',action:'duel',item:'quick',id:2})
 command(w,2,{type:'act',action:'duel',item:'yes',id:snapshot(w,2).challenge.token})
 for(let i=0;i<80;i++)tick(w,1/30)
 for(let i=0;i<30;i++){
  command(w,1,{type:'move',dx:0,dz:-1})
  command(w,2,{type:'move',dx:0,dz:1})
  tick(w,1/30)
  assert.ok(p.z-q.z>=2.79)
 }
})
test('The ambush HUD restores a charted destination once after an encounter',async()=>{
 const {prompt,handleChallenge,battleRow}=await import('../src/challenges.js')
 const nodes={match:{},phase:{},challenge:{}}
 const old=globalThis.document
 globalThis.document={getElementById:id=>nodes[id],body:{classList:{toggle(){}}}}
 try{
  const {w,p,view}=start(patrols[0])
  const route={...ports.find(q=>q.id==='bellspire'),area:'sea',action:'land',activate:true}
  const calls=[]
  const game={goal:route,reset(){this.goal=null},go(...args){calls.push(args)},
   act(action,id,item){command(w,p.id,{type:'act',action,id,item})}}
  const ui={p,game,get s(){return view()},close(){game.reset()}}
  prompt(ui)
  assert.ok(nodes.match.innerHTML.includes(p.duel.opponent))
  assert.equal(game.goal,null)
  assert.ok(battleRow(p.duel).some(([action])=>action==='yield'))
  handleChallenge(ui,'yield')
  prompt(ui)
  prompt(ui)
  assert.deepEqual(calls,[[route,true]])
 }finally{globalThis.document=old}
})
test('A captured warning cannot damage a ship through an island',()=>{
 const w=createWorld(),p=join(w,1),q=join(w,2)
 const {x,z,r}=islands.find(q=>q.id==='bloom')
 Object.assign(p,{zone:'sea',x:x-r-2,z})
 Object.assign(q,{zone:'sea',x:x+r+2,z})
 command(w,1,{type:'act',action:'duel',item:'quick',id:2})
 command(w,2,{type:'act',action:'duel',item:'yes',id:snapshot(w,2).challenge.token})
 for(let i=0;i<80;i++)tick(w,1/30)
 command(w,1,{type:'act',action:'attack'})
 for(let i=0;i<25;i++)tick(w,1/30)
 assert.equal(q.duel.hp,q.duel.maxHp)
 assert.equal(snapshot(w,1).duelShots.length,0)
 assert.ok(drain(w).some(e=>e.type==='splash'&&!e.impact))
})
test('A latched early strike fires once and another lock cancels a buffered command',()=>{
 const w=createWorld(),p=join(w,1)
 Object.assign(p,{zone:'ember',x:0,z:9,auto:false,mode:'fight'})
 const [a,b]=w.enemies.filter(e=>e.zone==='ember')
 const act=(action,id)=>command(w,p.id,{type:'act',action,id})
 const run=n=>{for(let i=0;i<n;i++)tick(w,1/30)}
 act('lock',a.id);run(3)
 act('attack');run(9)
 act('attack');run(2);act('attack');run(6)
 assert.equal(drain(w).filter(e=>e.type==='attack').length,2)
 run(1)
 act('attack');run(2);act('lock',b.id);run(6)
 assert.equal(p.target,b.id)
 assert.equal(drain(w).filter(e=>e.type==='attack').length,0)
})
test('Visibility and floor geometry both block ranged attacks across shelves in the Hall of Hours',()=>{
 const w=createWorld(),p=join(w,1)
 Object.assign(p,{zone:'gearhall',job:'Ranger',x:6,z:6,mode:'fight'})
 const m=w.enemies.find(q=>q.zone==='gearhall')
 Object.assign(m,{x:6,z:2,homeX:6,homeZ:2})
 w.enemies=[m]
 command(w,1,{type:'act',action:'lock',id:m.id})
 assert.equal(p.target,null)
 for(let i=0;i<60;i++)tick(w,1/30)
 assert.equal(m.hp,m.maxHp)
 assert.equal(p.hp,p.maxHp)
 p.z=1
 for(let i=0;i<8;i++)tick(w,1/30)
 assert.ok(m.hp<m.maxHp)
})
