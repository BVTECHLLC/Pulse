import test from 'node:test'
import assert from 'node:assert/strict'
import {createWorld,join,command,tick,persist,snapshot} from '../src/sim.js'
import {items,workshop,orderFor,townAct,craftSerial} from '../src/town.js'
import {intent} from '../backend/protocol.mjs'
import {forgePage,forgeGo,forgeStamp} from '../src/forge.js'
import {itemArt} from '../src/boutique.js'
import {supplies} from '../src/homestead.js'
import {farmItems} from '../../vale/hearth.js'
import {ITEMS,RECIPES} from '../../vale/catalog.js'
import {produceIcon} from '../../vale/produce.js'
import {treasureArt,seedPacket} from '../../vale/treasures.js'
const recipe=id=>workshop.find(r=>r.id===id)
function bench(saved){
 const w=createWorld(),p=join(w,1,saved)
 const send=(action,id,item)=>{
  command(w,p.id,intent({type:'act',action,id,item,price:0,yield:99}))
  tick(w,.1)
 }
 const ui={p,game:{act:send,go:q=>ui.dest=q},s:snapshot(w,p.id),modal:'craft',renderMenu(){ui.html=forgePage(ui)}}
 ui.renderMenu()
 return {p,w,ui,apply:item=>send('craft',undefined,item),token:(id,n)=>orderFor(p,recipe(id),n).token}
}
test('Built-in items each draw a distinct graphic across the two regions and their gardens',()=>{
 const check=art=>{
  assert.equal(art.length,new Set(art).size)
  for(const image of art){
   assert.ok(image.includes('<svg'))
   assert.doesNotMatch(image,/undefined|NaN|<script|onerror/)
  }
 }
 check(Object.keys(items).map(itemArt))
 check([...new Set([...Object.keys(ITEMS),...RECIPES.map(r=>r.id)])].map(treasureArt))
 check(Object.keys(farmItems).map(id=>id.endsWith('Seed')?seedPacket(produceIcon(id)):treasureArt(id)||produceIcon(id)))
 assert.doesNotMatch(itemArt('<img src=x onerror=oops>'),/onerror/)
})
test('The two-step herbalist recipe spends exactly the shown materials, grants XP, saves and ignores duplicate receipts',()=>{
 const {p,w,apply,token}=bench()
 const peer=join(w,2)
 Object.assign(p.inv,{fir:6,essence:6,turnip:6,honey:3})
 apply(token('sunResin',3))
 assert.equal(p.inv.sunResin,3)
 assert.equal(p.inv.fir,3)
 assert.equal(p.inv.essence,3)
 const receipt=token('fieldRoll',2)
 apply(receipt)
 assert.equal(p.inv.sunResin,1)
 assert.equal(p.inv.potion,9)
 assert.equal(p.inv.honey,1)
 assert.equal(p.inv.turnip,2)
 assert.equal(p.xp,20)
 assert.equal(p.skills.crafting,5)
 assert.equal(p.counts['craft:fieldRoll'],2)
 assert.equal(peer.inv.potion,3)
 assert.equal(snapshot(w,2).players[0].forgeSerial,undefined)
 const restored=bench(persist(p))
 assert.equal(craftSerial(restored.p),2)
 restored.apply(receipt)
 assert.deepEqual(restored.p.inv,p.inv)
 const old=restored.token('sunResin',1)
 restored.apply(old)
 restored.apply(old)
 assert.equal(restored.p.inv.sunResin,2)
 assert.equal(restored.p.inv.fir,2)
})
test('The host rejects out-of-range batches, stale or unaffordable orders, duplicates, overflow and tier skips',()=>{
 const {p,apply,token}=bench()
 Object.assign(p.inv,{crystal:1000,ore:5,pearl:1,carrot:1,fish:1,turnip:5,bramble:4,potion:1e9-1})
 const before=structuredClone(p.inv)
 for(const bad of [token('potion',2),token('potion',0),token('potion',-1),token('potion',6),token('potion',1.2),
   token('potion',Infinity),token('copper',2),token('lunar',1),token('soup',2),'make:potion:1:01','make:potion:1:0:1',
   'make:constructor:1:0','make:__proto__:1:0',token('mistGlass',1),'make:wardDraught:1:0'])apply(bad)
 assert.deepEqual(p.inv,before)
 assert.equal(craftSerial(p),0)
 assert.equal(p.xp,0)
 apply(token('copper'))
 assert.equal(p.gear,1)
 const paid=structuredClone(p.inv)
 apply(token('copper'))
 assert.deepEqual(p.inv,paid)
 assert.equal(craftSerial(p),1)
})
test('Every new field, kitchen and home product is usable, capped and reloadable',()=>{
 const {p,apply,token}=bench()
 const extra=workshop.slice(-9)
 for(const r of extra){
  Object.assign(p.inv,r.cost)
  const result=r.result||r.id,qty=p.inv[result]||0
  apply(token(r.id))
  assert.equal(p.inv[result],qty+(r.yield||1),r.id)
  for(const k of Object.keys(r.cost))assert.equal(p.inv[k],0)
  assert.ok(items[result],result)
 }
 assert.deepEqual(bench(persist(p)).p.inv,p.inv)
})
test('The workshop selects all plans, routes materials and updates the server via both craft and supply actions',()=>{
 const {ui,p}=bench(),visit=k=>assert.equal(forgeGo(ui,'forge-'+k),true)
 const stamp=forgeStamp(p)
 for(const r of [...workshop,...Object.keys(supplies).map(id=>({id}))]){
  visit('plan-'+r.id)
  assert.equal(ui.forgePlan,r.id)
  assert.match(ui.html,/Held \/ needed/)
  assert.doesNotMatch(ui.html,/undefined|NaN/)
 }
 assert.equal(stamp,forgeStamp(p))
 visit('plan-fieldRoll')
 visit('part-sunResin')
 assert.match(ui.html,/Herbalist’s roll/)
 visit('walk-fir')
 assert.equal(ui.dest.id,'fir')
 visit('plan-potion')
 visit('grow-turnip')
 assert.equal(ui.dest.action,'plot')
 Object.assign(p.inv,{turnip:8,bramble:5,essence:1})
 for(let n=0;n<8;n++)visit('more')
 assert.equal(ui.forgeCount,5)
 const order=ui.html.match(/data-go="forge-(buy-[^"]+)"/)[1]
 visit(order)
 visit(order)
 assert.equal(p.inv.potion,8)
 assert.notEqual(ui.forgeStamp,forgeStamp(p))
 visit('plan-wardDraught')
 visit('pack-wardDraught')
 assert.equal(p.inv.wardDraught,1)
 p.zone='sea'
 Object.assign(p.inv,{turnip:8,essence:5})
 visit('pack-wardDraught')
 assert.equal(p.inv.wardDraught,1)
})
