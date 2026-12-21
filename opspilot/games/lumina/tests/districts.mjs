import {settlements} from '../realm/settlements.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import {expedition} from './expedition-fixture.mjs'
import {cycle,town,patrol,dist,obstructed} from '../vale/frontier.js'
function setup(t){
 const f=expedition(t),a=f.hero('Amber'),b=f.hero('Raven')
 const act=(p,op,key,more={})=>{p.send({type:'district',op,key,...more});f.tick(4)}
 for(const p of [a,b])p.send({type:'farm',action:'home'})
 f.tick(22)
 function enter(zone){
   for(const p of [a,b])act(p,'travel',zone,{consent:true})
   f.tick(20)
   assert.equal(a.data().zone,zone)
 }
 return {...f,a,b,act,enter}
}
test('protected homestead, cat, growth, ownership and harvest survive a restart',t=>{
 const {a,b,act,enter,march,restart,tick}=setup(t)
 act(a,'cat')
 assert.ok(b.snap().players.find(q=>q.id===a.id).cat)
 act(a,'travel','dusk')
 assert.equal(a.data().zone,'harbor')
 enter('willow')
 march([a,b],6,8)
 act(a,'build','Planter')
 const q=a.snap().town.items.find(o=>o.owner===a.id)
 assert.equal(q.kind,'Planter')
 act(b,'remove',q.id)
 act(a,'plant',q.id,{seed:'Fireplum'})
 act(a,'water',q.id)
 act(b,'equip','Rocket')
 act(b,'hit',q.id)
 act(b,'hit','p'+a.id)
 assert.equal(b.data().tasks.camp.ammo,8)
 assert.equal(a.data().hp,a.data().maxHp)
 restart([a,b])
 t.mock.timers.tick(36000);tick(2)
 act(b,'pick',q.id)
 act(a,'pick',q.id)
 act(a,'pick',q.id)
 assert.equal(a.data().tasks.camp.scrap,5)
 assert.equal(a.data().tasks.camp.ammo,11)
})
test('pier protection, PvP loot, city ruin and 15-minute restoration',t=>{
 const {a,b,act,enter,march,tick,restart}=setup(t)
 enter('brass')
 act(a,'equip','Rocket')
 act(a,'hit','p'+b.id)
 assert.equal(b.data().hp,b.data().maxHp)
 march([b],6,8)
 act(b,'build','Planter')
 const plot=b.snap().town.items.find(o=>o.owner===b.id)
 act(b,'plant',plot.id,{seed:'Fireplum'})
 t.mock.timers.tick(51000);tick(2)
 act(b,'pick',plot.id)
 march([a],0,9)
 act(a,'hit','p'+b.id);tick(46);act(a,'hit','p'+b.id)
 assert.equal(b.data().y,16)
 assert.equal(b.data().tasks.camp.scrap,1)
 assert.ok(a.data().tasks.camp.scrap>=2)
 assert.ok(!a.snap().town.items.some(q=>q.id===plot.id))
 act(a,'reload');tick(46)
 const inn=a.snap().town.items.find(q=>q.kind==='Inn')
 act(a,'hit',inn.id)
 const until=a.snap().town.until
 assert.equal(until,Date.now()+cycle-200)
 tick(46);act(a,'hit',inn.id)
 assert.equal(inn.hp,0)
 restart([a,b])
 assert.equal(a.snap().town.until,until)
 t.mock.timers.tick(until-Date.now()-200);tick(2)
 assert.equal(a.snap().town.items.find(q=>q.id===inn.id).hp,0)
 tick(2)
 assert.equal(a.snap().town.until,0)
 assert.equal(a.snap().town.items.find(q=>q.id===inn.id).hp,220)
})
test('a cabin occupies nine pieces, has a walkable exit and cannot be claimed by a rival',t=>{
 const {a,b,enter,act,march,restart}=setup(t)
 enter('willow')
 march([a],28,16);march([a],28,6)
 act(a,'cabin')
 const home=()=>a.snap().town.items.filter(q=>q.owner===a.id)
 assert.equal(home().length,9)
 assert.equal(a.data().tasks.camp.wood,1)
 march([a],28,12)
 march([b],28,16);march([b],28,9)
 act(b,'remove',home().find(q=>q.kind==='Gate').id)
 restart([a,b]);assert.equal(home().length,9)
})

test('snow fox moves, freezes at defeat, yields one shared hide claim and respawns',t=>{
 const {a,b,act,enter,tick,march,restart}=setup(t)
 enter('willow')
 const fox=p=>p.snap().town.items.find(q=>q.kind==='Snow fox'&&q.hx===12)
 const start={...fox(a)}
 tick(30)
 assert.ok(dist(start,fox(a))>.2)
 assert.deepEqual(fox(a),fox(b))
 for(let i=0;i<5&&fox(a).hp;i++){
   const {x,y}=fox(a)
   march([a,b],x,y)
   act(a,'hit',fox(a).id)
 }
 const fallen={...fox(b)}
 assert.equal(fallen.hp,0)
 assert.ok(fallen.carcass)
 tick(31)
 assert.equal(dist(fallen,fox(b)),0)
 march([a,b],fallen.x,fallen.y)
 act(b,'skin')
 act(a,'skin')
 assert.equal(b.data().tasks.tides.bag.Hide,2)
 assert.equal(a.data().tasks.tides.bag.Hide,undefined)
 restart([a,b])
 assert.equal(fox(a).hp,0)
 assert.equal(fox(a).carcass,false)
 t.mock.timers.tick(65000);tick(2)
 assert.equal(fox(a).hp,29)
 assert.equal(fox(b).carcass,undefined)
})

test('mobile district layouts reproduce full snapshots without drifting into buildings',()=>{
 for(const z of ['willow','brass','dusk']){
   const items=town(z)
   assert.equal(new Set(items.map(q=>q.id)).size,items.length)
   assert.ok(Math.max(...items.map(q=>q.id))<=100)
   assert.equal(new Set(items.filter(q=>q.wild).map(q=>q.kind)).size,8)
   items.push({id:101,x:20,y:6,kind:'Wall',hp:40,owner:12})
   const local=structuredClone(items)
   for(let i=0;i<120;i++){
     const now=1_800_000_000_000+i*177
     patrol(items,now)
     if(i%7===0){
       patrol(local,now)
       assert.deepEqual(local,items)
     }
     for(const q of items)if(q.wild||q.npc){
       assert.ok(Number.isFinite(q.yaw))
       assert.ok(q.x>=-58&&q.x<=58&&q.y>=-68&&q.y<=21)
       assert.equal(obstructed(items,q.x,q.y),false)
     }
   }
 }
})

test('winter migration preserves old city damage, vault balances, IDs and recoveries',()=>{
 const items=town('brass').slice(0,46)
 for(const q of items){delete q.hx;delete q.hy}
 const animal=items.find(q=>q.wild)
 animal.hp=0;animal.carcass=true;animal.back=32000
 items[0].hp=80
 const vault={id:101,x:-22,y:-38,kind:'Vault',owner:2,hp:100,max:125,stock:87}
 items.push(vault)
 const brass={items,serial:101,until:58000}
 const s=settlements({encounters:{districts:{brass}}},new Map())
 for(const stamp of [15000,15500,15800]){
   const m=s.scene('brass',stamp)
   assert.equal(m.items.length,99)
   assert.deepEqual(m.items.find(q=>q.id===101),vault)
   assert.equal(m.items[0].hp,80)
   assert.equal(m.until,58000)
   assert.equal(animal.back,32000)
   assert.equal(animal.carcass,true)
   assert.equal(brass.serial,101)
 }
})

test('winter routes connect islands, workshop district and expedition while retaining raid consent',t=>{
 const {a,b,act,tick,enter}=setup(t)
 enter('bloom')
 act(a,'travel','brass')
 assert.equal(a.data().zone,'bloom')
 enter('willow')
 enter('frost')
 enter('field')
 act(b,'travel','willow')
 assert.equal(b.data().zone,'field')
})
test('six winter bells grant one saddle, no remote or repeat rewards',async()=>{
 const {tideRealm}=await import('../realm/crew.mjs')
 const {sites,shores}=await import('../vale/tides.js')
 const {route}=await import('../vale/navigation.js')
 const realm=tideRealm(new Map(),{},()=>{},()=>{},()=>{})
 const p={tasks:{},keys:0}
 let now=1000
 for(const zone of shores){
   const bell=sites(zone).find(q=>q.type==='Bell')
   Object.assign(p,{zone,x:0,y:24})
   assert.ok(route(p,bell),zone)
   const ring=()=>realm.act(p,{op:'take',key:bell.id},now+=250)
   ring()
   assert.ok(!p.tasks.tides.bells?.includes(zone))
   Object.assign(p,{x:bell.x,y:bell.y})
   ring();ring()
 }
 assert.deepEqual(p.tasks.tides.bells,shores)
 assert.equal(p.tasks.tides.bag.Prism,9)
 assert.equal(p.tasks.tides['Moon elk'],true)
})

test('Willowstead workshops remember the moth collection, owner and cooldown across rebuilds',t=>{
 const {a,b,act,enter,march,restart,tick}=setup(t)
 enter('willow')
 march([a,b],6,8)
 for(const name of ['Apiary','Glasshouse','Kiln','Orrery']){
  act(a,'build',name)
  const part=a.snap().town.items.find(o=>o.kind===name)
  assert.ok(part,name)
  act(b,'work',part.id)
  assert.ok(!b.data().tasks.camp?.moths)
  act(a,'work',part.id)
  assert.ok(a.data().tasks.camp.moths[name])
  act(a,'remove',part.id)
 }
 const supplies=a.data().tasks.tides.bag
 assert.equal(supplies.Prism,3)
 assert.equal(supplies.Starbloom,2)
 restart([a,b]);tick(20)
 assert.equal(Object.keys(a.data().tasks.camp.moths).length,4)
 act(a,'build','Apiary')
 const q=a.snap().town.items.find(o=>o.kind==='Apiary')
 act(a,'work',q.id)
 assert.equal(a.data().tasks.camp.meals,1)
 t.mock.timers.tick(91000);tick(2);act(a,'work',q.id)
 assert.equal(a.data().tasks.camp.meals,3)
 assert.equal(a.data().tasks.tides.bag.Prism,3)
})
