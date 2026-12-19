import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createWorld,command,join,leave,tick,persist,snapshot} from '../src/sim.js'
import {progress,dialogue} from '../src/town.js'
import {expeditions,relicDrop} from '../src/relics.js'
import {intent} from '../backend/protocol.mjs'

function pair(){
 const world=createWorld(),a=join(world,1),b=join(world,2),c=join(world,3)
 function send(p,q,item){
  command(world,p.id,intent({type:'act',action:'crew',id:q.id,item}))
  tick(world,.1)
 }
 const view=p=>snapshot(world,p.id)
 return {world,a,b,c,send,view}
}
test('Crew status is private, requires consent, and drops neither partner into a stale crew on reconnect',()=>{
 const {world,a,b,c,send,view}=pair()
 send(a,b,'invite')
 assert.equal(view(b).invite.id,a.id)
 assert.ok(!view(c).invite)
 send(b,c,'accept')
 assert.ok(!view(a).mate)
 send(b,a,'accept')
 assert.equal(view(a).mate.id,b.id)
 assert.equal(view(b).mate.id,a.id)
 assert.ok(!view(c).mate)
 assert.equal(persist(a).mate,undefined)
 b.hp=55
 send(c,b,'aid')
 assert.equal(c.inv.potion,3)
 send(a,b,'aid')
 assert.equal(a.inv.potion,2)
 assert.ok(b.hp>=90)
 send(a,b,'aid')
 assert.equal(a.inv.potion,2)
 b.zone='orchid';b.z=18
 assert.equal(view(a).mate.zone,'orchid')
 assert.ok(!view(a).players.find(q=>q.id===b.id))
 leave(world,b.id)
 assert.ok(!view(a).mate)
 join(world,2)
 assert.ok(!view(a).mate)
})
test('Expired, out of zone and already paired invitations are refused',()=>{
 const {a,b,c,world,send,view}=pair()
 send(a,b,'invite')
 world.time+=41
 send(b,a,'accept')
 assert.ok(!view(b).mate)
 b.zone='orchid'
 send(a,b,'invite')
 assert.ok(!view(b).invite)
 b.zone='harbor'
 send(a,b,'invite');send(b,a,'accept');send(c,b,'invite')
 assert.ok(!view(b).invite)
 assert.equal(view(b).mate.id,a.id)
})
test('Personal guardian relics persist once, grant passive perks and never lock out late arrivals',()=>{
 const {world,a,b}=pair()
 for(const d of Object.values(expeditions)){
  b.bosses[d.boss]=1
  assert.equal(relicDrop(b,d.boss,()=>.6),'')
  assert.ok(relicDrop(b,d.boss,()=>.01))
  for(let i=0;i<7;i++)progress(a,'kill',d.boss)
  assert.equal(a.inv[d.relic],1)
  assert.equal(a.bosses[d.boss],7)
  assert.ok(!dialogue(a,'mira',{},'boss').includes('undefined'))
  assert.equal(b.inv[d.relic],1)
 }
 const old=persist(a)
 leave(world,a.id)
 const q=join(world,1,old)
 q.hp=25;q.counts['kill:*']=23
 const prev=q.inv.bomb
 progress(q,'kill','ray')
 assert.equal(q.hp,29)
 assert.equal(q.inv.bomb,prev+1)
 assert.equal(q.inv.deepEye,1)
 assert.equal(q.inv.fish,2)
})
test('New ports take the same traveler across safe landing zones and back home',()=>{
 const {world,a}=pair()
 for(const id of [...Object.keys(expeditions),'harbor']){
  a.z=22
  command(world,a.id,{type:'act',action:'ferry',id:'dock',item:id})
  for(let i=0;i<121;i++)tick(world,1/30)
  const snap=snapshot(world,a.id)
  assert.equal(a.zone,id);assert.equal(a.hp,a.maxHp)
  if(id!=='harbor')assert.ok(snap.enemies.find(m=>m.kind===expeditions[id].boss))
  assert.equal(!!snap.siege,id==='gale')
 }
})
