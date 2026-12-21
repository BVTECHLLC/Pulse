import test from 'node:test'
import assert from 'node:assert/strict'
import {Group} from 'three'
import {createWorld,join,persist,snapshot,leave} from '../src/sim.js'
import {guardianBook} from '../src/guardian-book.js'
import {settlementPoints,settlementAct,settlementOptions,tickSettlement,estateAudience} from '../src/settlement.js'
import {SettlementLayer} from '../src/models/settlement.js'
import {projects,keepsakes,banners} from '../src/willow.js'
import {intent} from '../backend/protocol.mjs'
import {crewAct} from '../src/crew.js'

function setup(){
 const w=createWorld()
 const [owner,guest,stranger]=[1,2,3].map(id=>{
  const p=join(w,id)
  Object.assign(p,{zone:'settlement',x:0,z:13})
  return p
 })
 const view=p=>snapshot(w,p.id)
 const act=(p,id,item)=>{
  const q=settlementPoints(view(p)).find(point=>point.id===id)
  assert.ok(q)
  const msg=intent({type:'act',action:'settle',id,item})
  assert.ok(msg)
  p.x=q.x;p.z=q.z
  return settlementAct(w,p,msg)
 }
 return {w,owner,guest,stranger,view,act}
}
test('Own islands isolate players, social actions and effects until a shared visit. Closing gates ejects visitors',()=>{
 const {w,owner,guest,stranger,view,act}=setup()
 owner.bosses.briar=3
 owner.inv.crest_briar=1
 owner.inv.crystal=1357
 assert.deepEqual(view(guest).players,[])
 assert.equal(estateAudience(w,guest,{zone:'settlement',who:owner.id}),false)
 assert.match(crewAct(w,guest,{item:'invite',id:owner.id}),/Meet/)
 act(guest,'board','visit:1')
 assert.deepEqual(view(guest).players.map(x=>x.id),[owner.id])
 assert.deepEqual(view(owner).players.map(x=>x.id),[guest.id])
 assert.deepEqual(view(stranger).players,[])
 assert.equal(estateAudience(w,guest,{zone:'settlement',who:owner.id}),true)
 assert.deepEqual(view(guest).estate.lodge.trophies,['briar'])
 assert.deepEqual(view(guest).estate.lodge.gilded,['briar'])
 assert.equal(view(guest).estate.inv,undefined)
 assert.equal(view(guest).estate.bosses,undefined)
 assert.ok(!JSON.stringify(view(guest).estate).includes('1357'))
 const before=persist(owner)
 for(const spoof of ['work:pond','honor:briar','dye:heather','wear:lagoon'])act(guest,'lodge',spoof)
 const after=persist(owner)
 assert.deepEqual({...before,savedAt:0},{...after,savedAt:0})
 act(owner,'board','close')
 assert.equal(view(guest).estate.owner,guest.id)
 assert.ok(!view(guest).estate.visitors.some(q=>q.id===owner.id))
 act(guest,'board','visit:1')
 assert.equal(view(guest).estate.owner,guest.id)
 assert.equal(join(createWorld(),1,persist(owner)).settlement.closed,true)
 act(owner,'board','open')
 act(guest,'board','visit:1')
 assert.equal(view(guest).estate.owner,owner.id)
 assert.deepEqual(join(createWorld(),2,persist(guest)).settlement.lots,guest.settlement.lots)
 leave(w,owner.id)
 assert.equal(view(guest).estate.owner,guest.id)
})
test('All four artisan chains, four keepsakes, permanent home upgrades and dyes use real stock and survive reload',()=>{
 const {w,owner:p,act,view}=setup()
 act(p,'lodge','work:pond')
 assert.equal(p.settlement.work.pond,undefined)
 for(let i=0;i<3;i++){
  for(const id of Object.keys(keepsakes)){
   act(p,id,'gather')
   act(p,id,'gather')
   assert.equal(p.settlement.finds[id],i+1)
  }
  tickSettlement(p,16)
 }
 assert.deepEqual(view(p).estate.lodge.finds,Object.keys(keepsakes))
 for(const [i,type] of ['glassworks','loom','oyster','planter'].entries())assert.match(act(p,'plot'+i,'build:'+type),/built/)
 act(p,'plot3','plant:cloudBloom')
 tickSettlement(p,360)
 for(let i=0;i<3;i++)act(p,'plot'+i,'collect')
 act(p,'plot3','pick')
 assert.equal(p.inv.prismglass,3)
 assert.equal(p.inv.seaSilk,3)
 assert.equal(p.inv.tidePearl,3)
 assert.equal(p.inv.cloudBloom,1)
 assert.match(act(p,'plot4','build:conservatory'),/built/)
 tickSettlement(p,360)
 act(p,'plot4','collect')
 assert.equal(p.inv.cloudBloom,4)
 Object.assign(p.inv,{prismglass:20,seaSilk:20,tidePearl:20,timber:30,fish:30,Fireplum:2,Sunmelon:2})
 for(const {id} of projects){
  act(p,'lodge','work:'+id)
  assert.equal(p.settlement.work[id],true)
  const inv={...p.inv}
  act(p,'lodge','work:'+id)
  assert.deepEqual(p.inv,inv)
 }
 for(const id of Object.keys(banners).slice(1)){
  act(p,'lodge','dye:'+id)
  assert.equal(p.settlement.banner,id)
 }
 const before={...p.inv}
 act(p,'lodge','wear:lagoon')
 act(p,'lodge','wear:heather')
 assert.deepEqual(p.inv,before)
 assert.equal(p.settlement.banner,'heather')
 const old=persist(p),fresh=join(createWorld(),p.id,old)
 assert.deepEqual(fresh.settlement,p.settlement)
 assert.deepEqual(fresh.inv,p.inv)
 assert.equal(w.rewardCheckpoint,true)
})
test('A complete trophy lodge uses distinct, finite 3D objects, with a featured award from either coast and low mesh count',()=>{
 const {owner:p,view,act}=setup()
 const root=new Group(),layer=new SettlementLayer(root)
 act(p,'lodge','honor:seraph')
 assert.equal(view(p).estate.lodge.choice,'')
 for(const kind of Object.keys(guardianBook)){
  p.bosses[kind]=1
  p.inv['crest_'+kind]=1
 }
 p.settlement.work={pond:true,mirror:true,canopy:true}
 p.settlement.finds={pine:3,quarry:3,grove:3,nets:3}
 const previews=settlementOptions(view(p),{id:'lodge'}).filter(a=>a.item.startsWith('honor:'))
 assert.equal(previews.length,16)
 const shapes=new Set()
 for(const [kind,spec] of Object.entries(guardianBook)){
  act(p,'lodge','honor:'+kind)
  assert.equal(view(p).estate.lodge.choice,kind)
  layer.update(view(p),.016)
  const award=root.getObjectByName(spec.trophy)
  assert.ok(award?.isMesh)
  shapes.add(JSON.stringify(award.geometry.attributes.color.array))
  let batches=0
  root.traverse(o=>{
   if(!o.isMesh)return
   batches++
   assert.ok(o.geometry.attributes.position.array.every(Number.isFinite))
   assert.ok(o.geometry.boundingSphere.radius>0)
  })
  assert.ok(batches<=5,batches+' batches')
 }
 assert.equal(shapes.size,16)
 const old=root.children[0]
 layer.update(view(p),.3)
 assert.equal(old,root.children[0])
 layer.dispose()
 assert.equal(root.children.length,0)
 const fresh=join(createWorld(),1,persist(p))
 assert.equal(fresh.settlement.featured,p.settlement.featured)
})
test('Legacy owners saved underneath new lodge shelving resume on the same island with all eight plots and wallet intact',()=>{
 const {owner:p,act}=setup()
 act(p,'plot5','build:planter')
 act(p,'plot5','plant:Fireplum')
 const prior=persist(p)
 prior.x=5
 prior.z=-18
 for(const k of ['work','colors','finds','closed','banner'])delete prior.settlement[k]
 const fresh=join(createWorld(),1,prior)
 assert.equal(fresh.zone,'settlement')
 assert.deepEqual([fresh.x,fresh.z],[0,-16])
 assert.deepEqual(fresh.inv,prior.inv)
 assert.deepEqual(fresh.settlement.lots,prior.settlement.lots)
 assert.equal(fresh.settlement.banner,'lagoon')
})
