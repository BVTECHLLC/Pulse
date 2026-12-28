import test from 'node:test'
import assert from 'node:assert/strict'
import {Group} from 'three'
import {initSettlement,importSettlement,tickSettlement,buildings,settlementPoints,settlementAct,settlementOptions,settlementView} from '../src/settlement.js'
import {SettlementLayer} from '../src/models/settlement.js'
import {path,valid} from '../src/navigation.js'
function setup(){
 const add=id=>initSettlement({id,name:'Builder '+id,zone:'settlement',x:0,z:18.5,hp:50,maxHp:100,inv:{crystal:20}})
 const p=add(1),guest=add(2)
 const w={players:[p,guest]}
 function snap(who=p){return {self:who,time:0,...settlementView(w,who)}}
 function act(id,item,who=p){
   const s=snap(who)
   const q=settlementPoints(s).find(a=>a.id===id)
   assert.ok(q)
   const o=settlementOptions(s,q).find(o=>o.item===item&&!o.disabled)
   assert.ok(o,id+' '+item)
   who.x=q.x;who.z=q.z
   return settlementAct(w,who,o)
 }
 return {p,guest,w,snap,act}
}
test('Willowstead lots, board and resources are reachable from the landing',()=>{
 const {p,snap}=setup()
 const points=settlementPoints(snap())
 assert.equal(points.length,14)
 assert.ok(points.some(q=>q.id==='lodge'))
 assert.equal(new Set(points.map(q=>q.id)).size,14)
 for(const q of points){
   const route=path(p,q)
   const end=route.at(-1)||p
   assert.ok(valid(p.zone,end.x,end.z),q.id)
   assert.ok(Math.hypot(q.x-end.x,q.z-end.z)<=q.range,q.id)
 }
})
test('Remote commands, duplicate harvests, early reaping, forged prices and exhausted nodes cannot mint supplies',()=>{
 const {w,p,act}=setup()
 const run=(id,item)=>settlementAct(w,p,{action:'settle',id,item,price:-10,quantity:55})
 run('plot0','build:cabin')
 assert.equal(p.inv.timber,18)
 act('pine','gather')
 run('pine','gather')
 assert.equal(p.inv.timber,23)
 act('plot0','build:planter')
 assert.equal(p.inv.timber,20)
 run('plot0','build:cabin')
 for(let i=0;i<5;i++){
   act('plot0','plant:Fireplum')
   act('plot0','water')
   run('plot0','water')
   run('plot0','pick')
   assert.equal(p.inv.bomb||0,i)
   tickSettlement(p,35)
   act('plot0','pick')
   run('plot0','pick')
 }
 assert.equal(p.inv.scrap,25)
 assert.equal(p.inv.shard,1)
 assert.equal(p.inv.bomb,5)
 act('plot0','upgrade')
 assert.equal(p.settlement.lots[0].level,2)
 assert.equal(p.inv.crystal,15)
 assert.equal(p.inv.timber,16)
 act('plot0','reclaim')
 act('plot0','confirm')
 assert.equal(p.settlement.lots[0],null)
 assert.equal(p.inv.timber,19)
})
test('Production is capped, a returning character retains stock and only the owner may collect or build',()=>{
 const {w,p,guest,snap,act}=setup()
 act('quarry','gather')
 act('plot2','build:mill')
 act('plot2','upgrade')
 p.zone='harbor'
 tickSettlement(p,600)
 p.zone='settlement'
 const reloaded=initSettlement(JSON.parse(JSON.stringify(p)))
 assert.equal(reloaded.settlement.lots[2].batches,3)
 act('board','visit:1',guest)
 const s=snap(guest)
 assert.equal(s.estate.owner,p.id)
 assert.equal(s.estate.lots[2].batches,undefined)
 for(const [id,item] of [['plot2','collect'],['plot3','build:cabin']]){
   const pt=settlementPoints(s).find(q=>q.id===id)
   const before=structuredClone(p)
   guest.x=pt.x;guest.z=pt.z
   settlementAct(w,guest,{action:'settle',id,item})
   assert.deepEqual(p,before)
   assert.equal(guest.inv.timber,18)
 }
 const timber=p.inv.timber
 act('plot2','collect')
 assert.equal(p.inv.timber,timber+24)
 w.players=[guest]
 assert.equal(snap(guest).estate.owner,guest.id)
})
test('Vault deposits, camp meals and demolition supplies use shared balances',()=>{
 const {p,act}=setup()
 act('quarry','gather')
 act('plot0','build:vault')
 tickSettlement(p,50)
 assert.equal(p.settlement.lots[0].batches,0)
 act('quarry','gather')
 act('plot0','store')
 tickSettlement(p,50)
 act('plot0','collect')
 act('plot0','withdraw')
 assert.equal(p.inv.crystal,24)
 assert.equal(p.inv.scrap,5)
 act('board','reload')
 act('nets','gather')
 act('board','cook')
 act('board','meal')
 assert.equal(p.hp,92)
 assert.equal(p.inv.bomb,2)
 assert.equal(p.buff,90)
})
test('Legacy structures convert once, including a complete cabin, vault contents and surplus timber',()=>{
 const p={inv:{bomb:1}}
 const parts=['Planter','Vault','Gate','Roof',...Array(7).fill('Wall'),'Ramp','Foundation'].map(kind=>({kind,stock:kind==='Vault'?15:0}))
 Object.assign(parts[0],{crop:'Moonpea',water:true,at:Date.now()-5000})
 const camp={wood:8,ammo:10,meals:4,scrap:3,harvest:9}
 importSettlement(p,camp,parts)
 importSettlement(p,camp,parts)
 assert.deepEqual(p.inv,{bomb:6,timber:10,meals:4,scrap:18})
 assert.deepEqual(p.settlement.lots.filter(Boolean).map(b=>b.kind),['planter','vault','cabin'])
 assert.equal(p.settlement.lots[0].age,80)
 assert.equal(p.settlement.harvest,9)
})
test('All building silhouettes and three upgrade tiers compile to bounded batches, then dispose',()=>{
 const {p,snap}=setup(),root=new Group(),layer=new SettlementLayer(root)
 for(const level of [1,2,3])for(const first of [0,4]){
   p.settlement.lots=Object.keys(buildings).slice(first,first+8).map(kind=>({kind,level,crop:kind==='planter'?'Moonpea':'',age:40}))
   layer.update(snap(),.03)
   let batches=0
   assert.equal(root.children.length,9) // eight plots and the lodge
   root.traverse(node=>{
     if(!node.isMesh)return
     batches++
     assert.ok(node.geometry.boundingSphere?.radius>0)
     assert.ok(node.geometry.attributes.position.array.every(Number.isFinite))
   })
   assert.ok(batches<22)
 }
 layer.dispose()
 assert.equal(root.children.length,0)
})
test('Shared renderer and live commands reach Willowstead, build, visit, depart and reload with exactly one ferry',async()=>{
 const {createWorld,join,command,tick,persist,snapshot,points}=await import('../src/sim.js')
 const w=createWorld(), p=join(w,17), guest=join(w,2)
 const act=(p,action,id,item)=>command(w,p.id,{type:'act',action,id,item})
 const step=(n=4)=>{for(let j=0;j<n;j++)tick(w,1/30)}
 const walk=(p,id)=>{
   const q=points(snapshot(w,p.id)).find(v=>v.id===id)
   assert.ok(q,id)
   command(w,p.id,{type:'walk',x:q.x,z:q.z,range:q.range})
   step(300)
   assert.ok(Math.hypot(p.x-q.x,p.z-q.z)<=q.range,id+' '+p.x+' '+p.z)
 }
 for(const hero of [p,guest]){
   walk(hero,'dock')
   act(hero,'ferry','dock','settlement')
   step(130)
   assert.equal(hero.zone,'settlement')
   assert.equal(hero.mode,'farm')
   const rows=points(snapshot(w,hero.id))
   assert.equal(rows.filter(r=>r.action==='ferry').length,1)
   assert.equal(rows.filter(q=>q.action==='witness').length,2)
   assert.equal(new Set(rows.map(q=>q.id)).size,17)
 }
 walk(p,'plot7')
 act(p,'settle','plot7','build:cabin')
 step()
 assert.equal(p.settlement.lots[7]?.kind,'cabin')
 walk(guest,'board')
 act(guest,'settle','board','visit:17')
 step()
 const scene=snapshot(w,guest.id), root=new Group(),layer=new SettlementLayer(root)
 assert.equal(scene.estate.owner,p.id)
 layer.update(scene,.03)
 assert.equal(root.children.length,2) // cabin and the lodge
 layer.dispose()
 walk(p,'dock')
 act(p,'ferry','dock','harbor')
 step(150)
 assert.equal(p.zone,'harbor')
 const other=join(createWorld(),17,persist(p))
 assert.equal(other.settlement.lots[7]?.kind,'cabin')
})
