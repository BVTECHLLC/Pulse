import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join as path} from 'node:path'
import {command,createWorld,drain,join,leave,persist,snapshot,tick} from '../src/sim.js'
import {settlementAct} from '../src/settlement.js'
import {seedDuelBoard} from '../src/duels.js'
import {openStore} from '../backend/store.mjs'
import {intent} from '../backend/protocol.mjs'

function setup(zone='sea'){
 const w=createWorld()
 const [a,b,c]=['Amity','Birch','Clover'].map((name,i)=>{
   const p=join(w,i+1,null,{name,job:'Knight'})
   Object.assign(p,{zone,x:0,z:zone==='sea'?18-6*i:3-i})
   return p
 })
 const step=sec=>{for(let i=0;i<Math.round(sec*30);i++)tick(w,1/30)}
 const view=p=>snapshot(w,p.id)
 const act=(p,item,id,aim={})=>command(w,p.id,intent({type:'act',action:'duel',item,id,...aim}))
 const go=(mode='series')=>{act(a,mode,b.id);act(b,'yes',view(b).challenge.token);step(2.6)}
 return {w,a,b,c,step,view,act,go}
}
test('Only the addressed player can accept a live challenge in the same scene',()=>{
 const {w,a,b,c,step,view,act}=setup()
 act(a,'quick',b.id)
 const {token,incoming}=view(b).challenge
 assert.ok(incoming)
 assert.equal(view(c).challenge,undefined)
 act(a,'yes',token);act(c,'yes',token);act(b,'yes',token+1)
 assert.ok(!a.duel&&!b.duel)
 act(b,'no',token);act(b,'yes',token)
 assert.ok(!a.duel&&!view(a).challenge)
 act(a,'series',b.id)
 assert.ok(!view(b).challenge)
 step(12.1)
 act(a,'series',b.id)
 const offer=view(b).challenge
 step(25.2);act(b,'yes',offer.token)
 assert.ok(!a.duel&&!view(a).challenge)
 act(a,'quick',b.id)
 b.zone='harbor'
 act(b,'yes',offer.token+1)
 assert.ok(!a.duel&&!view(a).challenge)
 leave(w,b.id)
 assert.ok(!view(a).challenge)
})
test('Sailing challenge has protected movement, aimed shells, dodges, guard and collision checks',()=>{
 const {w,a,b,c,step,view,act,go}=setup()
 go()
 assert.equal(a.duel.state,'fight')
 assert.ok(!view(c).players.some(q=>q.duel))
 act(a,'fire',null,{x:14,z:18})
 assert.equal(view(a).duelShots.length,1)
 act(a,'burst')
 assert.equal(view(a).duelShots.length,1)
 step(1.3)
 assert.equal(b.duel.hp,100)
 act(b,'guard');act(a,'fire')
 step(.4)
 assert.equal(b.duel.hp,93)
 step(1)
 act(a,'burst')
 assert.equal(view(a).duelShots.length,3)
 step(.6)
 assert.equal(b.duel.hp,57)
 command(w,b.id,{type:'move',dx:1,dz:0});step(.35)
 assert.ok(b.x>3)
 assert.equal(c.hp,c.maxHp)
 assert.equal(a.hp,a.maxHp)
 assert.equal(persist(b).x,0)
 assert.ok(!('duel' in persist(a)))
 leave(w,a.id)
 assert.ok(!b.duel)
 assert.equal(b.x,0)
 assert.equal(view(b).duelBoard.length,0)
})
test('A complete series sinks, respawns, returns both travelers and awards one winner',()=>{
 const {w,a,b,step,view,act,go}=setup()
 go()
 const win=()=>{for(let i=0;i<4;i++){act(a,'fire');step(i<3?1.3:.4)}}
 win()
 assert.equal(a.duel.wins,1)
 assert.equal(b.duel.hp,0)
 assert.equal(a.duel.roundResult,'Victory')
 assert.equal(b.duel.roundResult,'Defeat')
 assert.equal(a.duel.final,false)
 assert.equal(b.duel.state,'respawn')
 step(2.4)
 assert.equal(b.duel.state,'countdown')
 assert.equal(b.duel.hp,100)
 step(2.6);win();step(2.4)
 assert.equal(a.duel.result,'Victory')
 assert.equal(b.duel.result,'Defeat')
 assert.equal(b.duelStats.losses,1)
 assert.equal(drain(w).filter(e=>e.to===a.id&&e.type==='founder').length,2)
 assert.deepEqual(view(b).duelBoard,[{name:'Amity',sea:1,land:0,sinks:2}])
 step(4)
 assert.ok(!a.duel&&!b.duel)
 assert.equal(a.inv.crystal,20)
 const dir=mkdtempSync(path(tmpdir(),'lumina-board-'))
 try{
   const db=openStore(dir)
   try{db.importNew('a'.repeat(64),persist(a))}finally{db.close()}
   const reopened=openStore(dir),world=createWorld()
   try{seedDuelBoard(world,reopened.duelBoard())}finally{reopened.close()}
   join(world,7)
   assert.deepEqual(snapshot(world,7).duelBoard,view(a).duelBoard)
 }finally{rmSync(dir,{recursive:true,force:true})}
})
test('On-foot challenges work indoors, outdoors and on expedition, keeping bags and world HP separate',()=>{
 for(const zone of ['harbor','home','settlement','ember']){
   const {w,a,b,step,go}=setup(zone)
   if(zone==='settlement'){
    b.z=13
    settlementAct(w,b,{id:'board',item:'visit:'+a.id})
    b.x=0;b.z=2
   }
   const gear={...a.inv}
   go('quick')
   command(w,a.id,{type:'act',action:'arena',item:'queue'})
   command(w,a.id,{type:'act',action:'bomb'})
   assert.equal(a.zone,zone)
   for(let i=0;i<5;i++){
    command(w,a.id,{type:'act',action:'attack'})
    step(.75)
   }
   step(2.5)
   assert.equal(a.duel.result,'Victory',zone)
   assert.equal(a.duelStats.land,1)
   assert.deepEqual(a.inv,gear)
   assert.equal(a.hp,a.maxHp)
   assert.equal(b.hp,b.maxHp)
 }
})
test('Practice uses a private moving gunboat, never awards credit and never spends ammunition',()=>{
 const {a,c,step,view,act}=setup()
 act(a,'train')
 const ai=()=>view(a).players.find(p=>p.id===-1)
 assert.ok(ai()&&!view(c).players.some(p=>p.id===-1))
 const x=ai().x
 step(4.1)
 assert.notEqual(ai().x,x)
 assert.ok(a.duel.hp<100)
 step(42)
 assert.ok(!a.duel)
 assert.equal(view(a).duelBoard.length,0)
 assert.equal(a.duelStats.losses,0)
})
test('Aim accepts finite chart coordinates only and drops client-supplied power and score',()=>{
 for(const action of ['duel','fish']){
  const msg={type:'act',action,item:'fire',x:1,z:12}
  assert.deepEqual(intent({...msg,power:100,score:10}),msg)
  for(const x of [null,undefined,'3',Infinity,NaN,1e9])assert.equal(intent({...msg,x}),undefined)
 }
})
test('Disconnecting during the final sinking animation cannot undo or duplicate a win',()=>{
 const {w,a,b,act,step,go}=setup()
 go('quick')
 for(let i=0;i<4;i++){act(a,'fire');step(i<3?1.3:.4)}
 assert.equal(b.duel.state,'respawn')
 assert.equal(b.duelStats.losses,1)
 assert.ok(w.duelCheckpoint)
 assert.ok(a.duel.final)
 leave(w,b.id)
 assert.equal(a.duelStats.sea,1)
 assert.ok(!a.duel)
 step(6)
 assert.equal(persist(a).duelStats.sea,1)
})
test('Quick duels equalize fittings while series loaners protect new boats, and timeout awards no wins',()=>{
 const {w,a,b,go,step,act,view}=setup()
 a.skills.fishing=24
 a.bosses={admiral:1,briar:1,oracle:1}
 b.fleet={armor:3,cannon:3}
 go('quick')
 assert.equal(a.duel.maxHp,100)
 assert.equal(b.duel.maxHp,100)
 act(a,'fire');step(.4)
 assert.equal(b.duel.hp,75)
 act(a,'leave')
 assert.deepEqual(view(a).duelBoard,[])
 act(b,'series',a.id)
 act(a,'yes',view(a).challenge.token)
 step(2.6)
 assert.equal(a.duel.maxHp,130)
 assert.equal(b.duel.maxHp,120)
 assert.equal(b.duel.fit.cannon,2)
 act(a,'fire');step(.4)
 assert.equal(b.duel.hp,86)
 act(a,'leave');step(13)
 act(b,'quick',a.id)
 act(a,'yes',view(a).challenge.token)
 step(92.6)
 assert.equal(b.duel.roundResult,'Draw')
 assert.ok(b.duel.final)
 step(2.5)
 assert.equal(a.duel.result,'Draw')
 assert.equal(w.duelCheckpoint,undefined)
 assert.deepEqual(view(b).duelBoard,[])
})
