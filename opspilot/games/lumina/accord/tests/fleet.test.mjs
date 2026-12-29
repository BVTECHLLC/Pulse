import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Group,Scene} from 'three'
import {createWorld,join,persist,command,tick,snapshot} from '../src/sim.js'
import {fleetStats,initFleet,fleetAct,available,liveries,record} from '../src/fleet.js'
import {rider} from '../src/models/riding.js'
import {navalEvent} from '../src/models/fleet.js'
import {Effects} from '../src/effects.js'
import {shipyard} from '../src/shipyard.js'

test('Old saves start with three boats. The server rejects fabricated upgrades and preserves fitted gear across relogs',()=>{
 const w=createWorld(),p=join(w,1,{fleet:{skin:'regal',dye:'toString',armor:8,cannon:3}})
 const q=join(w,2)
 assert.deepEqual(p.fleet,{skin:'star',dye:'original'})
 assert.deepEqual(liveries.filter(a=>available(a,record(p))).map(a=>a.id),['star','kitten','yule'])
 Object.assign(p,{x:0,z:18,zone:'sea'})
 Object.assign(q,{x:0,z:15,zone:'sea'})
 function fit(id,item){
  command(w,p.id,{type:'act',action:'fleet',id,item})
  tick(w,.1)
 }
 fit('skin','regal');fit('cannon','2');fit('dye','toString')
 assert.deepEqual(p.fleet,{skin:'star',dye:'original'})
 fit('skin','kitten');fit('dye','iris')
 assert.deepEqual(snapshot(w,q.id).players[0].fleet,{skin:'kitten',dye:'iris',armor:0,cannon:0})
 p.claims.moon=p.claims.dew=true
 p.bosses.admiral=p.bosses.oracle=1;p.skills.fishing=24
 assert.deepEqual(fleetStats(p),{cannon:2,armor:3})
 fit('cannon','1');fit('skin','bloom')
 const restore=join(createWorld(),3,persist(p))
 assert.deepEqual(restore.fleet,{skin:'bloom',dye:'iris',cannon:1})
 assert.equal(fleetStats(restore).armor,3)
 assert.ok(shipyard({p:restore}).includes('130 hull · 28 damage'))
 fit('cannon','auto')
 assert.equal(fleetStats(p).cannon,2)
 p.duelStats={sea:6}
 fit('skin','regal')
 assert.equal(p.fleet.skin,'regal')
 assert.equal(fleetStats(p).cannon,3)
})

test('Refits are unavailable in matches. Each skin has a reachable free source',()=>{
 const p={duel:{naval:true},catalog:{'bell:finale':true,'bell:lenses':true},claims:{moon:true,dew:true},skills:{fishing:12},bosses:{oracle:1,briar:1,admiral:1},duelStats:{sea:2}}
 initFleet(p)
 assert.ok(liveries.every(q=>available(q,record(p))))
 fleetAct(p,{id:'skin',item:'yule'})
 assert.equal(p.fleet.skin,'star')
})

test('Iona’s Watch needs both the throne and the beacon, in either order, on the same save',()=>{
 for(const [a,b] of [['finale','lenses'],['lenses','finale']]){
  const p=join(createWorld(),1,{catalog:{['bell:'+a]:true},fleet:{skin:'watch'}})
  assert.equal(p.fleet.skin,'star')
  assert.match(fleetAct(p,{id:'skin',item:'watch'}),/locked/)
  p.catalog['bell:'+b]=true
  assert.match(fleetAct(p,{id:'skin',item:'watch'}),/equipped/)
  assert.equal(join(createWorld(),1,persist(p)).fleet.skin,'watch')
 }
})

test('Skiffs repaint independently, deploy cannon rigs and sink before the next round',()=>{
 function make(){
  const actor=new Group()
  actor.userData={update(){},play(){},dispose(){}}
  const boat=rider(actor,{zone:'sea'})
  boat.userData.update(.04,1)
  return boat
 }
 const a=make(),b=make(),sail=o=>o.getObjectByName('Crest of the North Star').geometry.attributes.color.array
 const initial=sail(b).slice()
 const state={fleet:{skin:'kitten',dye:'jade',cannon:2,armor:3},duel:{hp:130,naval:true,aim:.3,maxHp:130}}
 for(const {id,name} of liveries){
  state.fleet.skin=id
  a.userData.update(.04,1,state)
  if(id!=='star')assert.ok(a.getObjectByName('Figurehead · '+name))
 }
 assert.notDeepEqual(sail(a),initial);assert.deepEqual(sail(b),initial)
 assert.ok(a.getObjectByName('Deck cannon 2').visible)
 assert.ok(a.getObjectByName('Hull plating 3'))
 state.duel.hp=0
 for(let i=0;i<40;i++)a.userData.update(.04,1+i*.04,state)
 assert.ok(a.children[0].position.y<-3)
 delete state.duel
 for(let i=0;i<15;i++)a.userData.update(.04,3+i*.04,state)
 assert.ok(a.children[0].position.y>-.2)
 assert.equal(a.getObjectByName('Deck cannon 2').visible,false)
 a.userData.dispose();b.userData.dispose()
})

test('Gunnery flashes, trails, wrecks and spray stay in the reusable effects pools',()=>{
 const fx=new Effects(new Scene()),state={self:{id:1,zone:'sea',x:0,z:18},players:[],duelShots:[{who:1,x:3,z:18,y:1.4,vx:28,vz:0}]}
 const view={fx,state,actors:new Map(),profile:{reduceMotion:true}}
 fx.update(state,.04,1)
 assert.ok(fx.shards.mesh.count>0)
 for(const type of ['broadside','splash','founder'])assert.ok(navalEvent(view,{type,x:1,z:18,yaw:1,who:1},{play(){}}))
 fx.update(state,.04,1)
 assert.ok(fx.batches.every(b=>b.mesh.instanceMatrix.array.every(Number.isFinite)))
 state.duelShots=[]
 for(let i=0;i<40;i++)fx.update(state,.05,1)
 assert.ok(fx.batches.every(b=>!b.mesh.visible))
 fx.dispose()
})
