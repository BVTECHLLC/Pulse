import test from 'node:test'
import assert from 'node:assert/strict'
import {createWorld,join,persist,command,snapshot,tick} from '../src/sim.js'
import {items,quests} from '../src/town.js'
import {offer,shopSerial,shops,stock,gearSlots,outfitBonus} from '../src/merchandise.js'
import {packPage,shopGo,shopPage} from '../src/boutique.js'
import {fleetAct,fleetStats} from '../src/fleet.js'
import {createTraveler} from '../src/models/traveler.js'
import {intent} from '../backend/protocol.mjs'
import {growGarden} from '../src/homestead.js'
import {landFish} from '../src/angling.js'

const apply=(w,p,id,verb='buy',serial=shopSerial(p))=>{
 const action=intent({type:'act',action:'merch',id,item:verb+':'+serial,price:-10})
 assert.equal(action.price,undefined)
 command(w,p.id,action)
 tick(w,.1)
}
test('Thirty shop shelves have actual stock, literal icons, honest resale prices and server purchases',()=>{
 const w=createWorld(),p=join(w,2)
 for(const shop in shops)for(let i=1;i<=3;i++){
  const html=shopPage({p},'boutique-'+shop+'-'+i)
  assert.ok(html.includes('trader-card'),shop+' '+i)
  assert.ok(html.includes('<svg'))
  assert.doesNotMatch(html,/undefined|NaN/)
 }
 for(const item of Object.values(stock)){
  const q=join(createWorld(),3)
  q.level=9
  q.inv.crystal=10000
  if(item.shop!=='navy'){
   Object.assign(q.skills,{gardening:30,crafting:15,fishing:50})
   for(const quest of quests)q.claims[quest.id]=true
  }else if(item.line>1){
   q.outfitter={owned:{[item.rig+(item.line-1)]:true}}
  }
  assert.equal(offer(q,item).action,'buy',item.id)
  const before=structuredClone(q.inv)
  const world=createWorld()
  world.players.push(q)
  apply(world,q,item.id)
  assert.equal(q.inv.crystal,10000-item.price,item.name)
  assert.equal(world.rewardCheckpoint,true)
  if(item.goods){
   let resale=0
   for(const [id,n] of Object.entries(item.goods)){
    assert.equal(q.inv[id],(before[id]||0)+n,item.name)
    assert.ok(items[id],id)
    resale+=n*items[id].sell
   }
   assert.ok(resale<item.price,item.name+' has a resale loop')
  }else{
   assert.equal(q.outfitter.owned[item.id],true)
   if(item.slot)assert.equal(q.attire[item.slot],item.id)
  }
 }
})
test('Shop receipts prevent duplicate taps, replays after reconnect, forged equipment and negative totals',()=>{
 const w=createWorld(),p=join(w,1)
 for(const sku of ['plate3a','armor2','cloth3a','missing','plate1a'])apply(w,p,sku)
 assert.equal(p.inv.crystal,20)
 p.inv.crystal=500
 apply(w,p,'boards')
 assert.equal(p.inv.timber,24)
 apply(w,p,'boards','buy',0)
 apply(w,p,'cloth1a','wear')
 apply(w,p,'boards','remove')
 assert.equal(p.inv.crystal,488)
 const next=createWorld(),restored=join(next,1,persist(p))
 apply(next,restored,'boards','buy',0)
 assert.equal(restored.inv.timber,24)
 restored.zone='sea'
 apply(next,restored,'boards')
 assert.equal(restored.inv.crystal,488)
 restored.zone='settlement'
 apply(next,restored,'boards')
 assert.equal(restored.inv.crystal,476)
 restored.inv.timber=1e9
 apply(next,restored,'boards')
 assert.equal(restored.inv.crystal,476)
})
test('Free tiers and paid tiers coexist and an already earned fitting never costs crystals',()=>{
 const w=createWorld(),p=join(w,1)
 p.inv.crystal=1000
 p.skills.fishing=3
 apply(w,p,'armor1')
 assert.equal(p.inv.crystal,1000)
 fleetAct(p,{id:'armor',item:'0'})
 apply(w,p,'armor2')
 apply(w,p,'cannon1')
 assert.deepEqual(fleetStats(p),{armor:2,cannon:1})
 assert.equal(p.inv.crystal,815)
 const next=join(createWorld(),1,persist(p))
 assert.deepEqual(fleetStats(next),fleetStats(p))
 next.duelStats.sea=6
 assert.deepEqual(fleetStats(next),{armor:3,cannon:3})
})
test('Old inventory, permanent winter regalia, private stock and equipped peer visuals survive together',()=>{
 const w=createWorld(),p=join(w,1,{inv:{crystal:1000,winter:1,futureItem:7,bomb:3,carrotSeed:6},outfit:'winter'})
 join(w,2)
 apply(w,p,'cloth1a')
 apply(w,p,'cloth1b')
 const paid=p.inv.crystal
 apply(w,p,'cloth1b','remove')
 apply(w,p,'cloth1a','wear')
 assert.equal(p.inv.crystal,paid)
 assert.deepEqual(snapshot(w,2).players[0].attire,{cloth:'cloth1a'})
 assert.equal(snapshot(w,2).players[0].outfitter,undefined)
 const restored=join(createWorld(),1,persist(p))
 assert.equal(restored.outfit,'winter')
 assert.equal(restored.inv.futureItem,7)
 assert.deepEqual(restored.attire,{cloth:'cloth1a'})
 const adventure=packPage(restored,'adventure'),farm=packPage(restored,'farm')
 assert.match(adventure,/Fire flask/)
 assert.doesNotMatch(adventure,/Sun carrot seed/)
 assert.match(farm,/Sun carrot seed/)
 assert.doesNotMatch(farm,/Fire flask/)
 assert.match(packPage(restored,'wardrobe'),/Cherry blossom/)
})
test('Power is capped by one item per slot. Duels suppress gear stats. Tunics, pins and gems have real effects',()=>{
 const w=createWorld(),p=join(w,1)
 Object.assign(p.skills,{fishing:30,crafting:18,gardening:48})
 p.level=7;p.inv.crystal=10000
 for(const id of ['arms1a','arms3b','plate3b','cloth3a','gems3b','pin2'])apply(w,p,id)
 assert.equal(outfitBonus(p,'damage'),1.06)
 assert.equal(outfitBonus(p,'defense'),.94)
 assert.equal(outfitBonus(p,'tonic'),1.3)
 for(const state of [{arena:{}},{duel:{}}])for(const stat of ['damage','defense','tonic'])assert.equal(outfitBonus({...p,...state},stat),1)
 const wallet=p.inv.crystal
 landFish(p,{bite:0,end:4},{time:.675},0,()=>.5)
 assert.equal(p.inv.crystal,wallet+5)
 const bed=p.plots[0]
 Object.assign(bed,{crop:'turnip',water:true,age:0,duration:12})
 growGarden(p,1,false,()=>{})
 assert.ok(Math.abs(bed.age-1.8*1.12)<1e-6)
 p.hp=2
 command(w,p.id,{type:'act',action:'potion'})
 assert.equal(p.hp,54)
})
test('All six pieces bake into original animated bodies with valid vertices and drawn weapons',()=>{
 const attire=Object.fromEntries(gearSlots.map(s=>[s,s==='angler'?'pin2':s+'3b']))
 for(const build of [0,1,2,3]){
  const look={build,job:1,palette:2,hero:3,skin:0,hair:1,cat:build%2!==0}
  const before=createTraveler(look,{job:'Knight'}),after=createTraveler(look,{job:'Knight',attire})
  const plain=before.group.children[0],dressed=after.group.children[0]
  assert.ok(dressed.geometry.index.count>plain.geometry.index.count)
  after.group.userData.fight(true)
  after.group.userData.update(.25)
  assert.ok(dressed.children[0].visible)
  assert.ok(dressed.geometry.index.count<65536)
  for(const attr of Object.values(dressed.geometry.attributes))assert.ok(attr.array.every(Number.isFinite))
  before.dispose();after.dispose()
 }
})
test('Tapping a merchant opens that shelf. Orders require confirmation and show the spend before charging',()=>{
 const w=createWorld(),p=join(w,1)
 p.inv.crystal=200
 const ui={p,modal:'district',open(k){this.modal=k},renderMenu(){},game:{act(action,id,item){command(w,p.id,{type:'act',action,id,item})}}}
 shopGo(ui,'boutique-cloth-1')
 assert.equal(ui.modal,'boutique-cloth-1')
 const page=()=>shopPage(ui,ui.modal)
 assert.match(page(),/order-cloth1a/)
 shopGo(ui,'order-cloth1a')
 assert.match(page(),/Balance after purchase · 172/)
 assert.equal(p.inv.crystal,200)
 shopGo(ui,'order-cancel')
 assert.doesNotMatch(page(),/Confirm/)
 shopGo(ui,'order-cloth1a')
 shopGo(ui,page().match(/data-go="(merch-cloth1a-[^"]+)"/)[1])
 assert.equal(p.inv.crystal,172)
 assert.match(page(),/Wearing/)
})
