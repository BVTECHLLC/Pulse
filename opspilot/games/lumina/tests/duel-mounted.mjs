import {test} from 'node:test'
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {randomBytes} from 'node:crypto'
import {fixture,issuer,event,until,signal} from './portal-fixture.mjs'
import {openStore} from '../realm/store.mjs'

test('Portal launch, two-party sea challenge and restart restore each record independently',{timeout:45000},async t=>{
 // Two local Portal identities and real sockets exercise the embedded host,
 // its SQLite checkpoint and its scoreboard before the winner reconnects.
 const f=await fixture(t)
 const users=['u411','u412']
 const legacy=openStore(f.data)
 try{
  for(const [i,sub] of users.entries())legacy.linkPortal(issuer,sub,['Aster','Birch'][i],randomBytes(64),randomBytes(24),0,Date.now(),{job:1})
 } finally{legacy.close()}
 const enter=async sub=>{
  const auth=await f.request('api/portal',sub,'',{age18:true})
  const ws=await f.accord(sub,auth.cookie,1)
  const {state:s}=await event(ws)
  return {ws,s}
 }
 const act=(ws,item,id)=>ws.send(JSON.stringify({type:'act',action:'duel',item,id}))
 await f.start()
 const [a,b]=await Promise.all(users.map(enter))
 for(const player of [a,b]){
  const {ws}=player
  ws.send(JSON.stringify({type:'walk',x:0,z:21,range:.4}))
  for(let i=0;i<160;i++){
    const {state:{self:p}}=await event(ws)
    if(Math.hypot(p.x,p.z-21)<2)break
  }
  ws.send(JSON.stringify({type:'act',action:'boat'}))
  await until(ws,m=>m.state.self.zone==='sea')
 }
 act(a.ws,'series',b.s.self.id)
 const invite=await until(b.ws,m=>m.state.challenge?.incoming)
 act(b.ws,'yes',invite.state.challenge.token)
 let rounds=0
 for(let i=0;i<510;i++){
   const {state,events}=await event(a.ws)
   const u=state.self.duel
   if(u?.state==='fight'&&u.reload===0)act(a.ws,'fire')
   if(events.some(e=>e.type==='founder'))rounds++
   if(u?.state==='respawn'&&u.wins===2){
    assert.equal(u.losses,0)
    assert.ok(u.final)
    assert.equal(state.self.duelStats.sea,1)
    assert.equal(rounds,2)
    break
   }
 }
 assert.equal(rounds,2)
 const done=once(b.ws,'close',{signal:signal()});b.ws.close();await done
 const after=await until(a.ws,m=>!m.state.self.duel)
 assert.equal(after.state.self.duelStats.sea,1)
 const stop=once(a.ws,'close',{signal:signal()});a.ws.close();await stop
 await f.stop()
 await f.start()
 const first=await enter(users[1])
 assert.equal(first.s.duelBoard[0].name,'Aster')
 assert.equal(first.s.self.duelStats.losses,1)
 const second=await enter(users[0])
 assert.equal(second.s.self.duelStats.sinks,2)
 assert.equal(second.s.self.duelStats.sea,1)
 for(const {s} of [first,second]){
  assert.equal(s.self.zone,'sea')
  assert.deepEqual([s.self.x,s.self.z],[0,18])
  assert.equal(s.self.duel,undefined)
  assert.deepEqual(s.duelBoard,[{name:'Aster',sea:1,land:0,sinks:2}])
 }
 first.ws.close();second.ws.close()
 await f.stop()
})
