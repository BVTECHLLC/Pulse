import test from 'node:test'
import assert from 'node:assert/strict'
import {nearbyFoes,cycleTarget,targetOrder,autoTarget,readAutoStrike,saveAutoStrike} from '../vale/targeting.js'
import {islands} from '../vale/archipelago.js'
import {CLASSES} from '../vale/classes.js'
import {CAMPS} from '../vale/luminaConfig.js'
import {route} from '../vale/navigation.js'
import {expedition} from './expedition-fixture.mjs'

const self={id:1,x:0,y:0,hp:100,zone:'mine',keys:0,safe:false}
const mob=(id,x,extra={})=>({id,x,y:0,zone:'mine',alive:true,hp:40,...extra})
const ids=list=>list.map(q=>q.id)

test('auto-attack starts enabled, persists both choices and tolerates blocked storage',t=>{
 const initial=Object.getOwnPropertyDescriptor(globalThis,'localStorage')
 t.after(()=>{
   if(initial)Object.defineProperty(globalThis,'localStorage',initial)
   else delete globalThis.localStorage
 })
 const data=new Map()
 Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
   getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)
 }})
 assert.equal(readAutoStrike(),true)
 saveAutoStrike(false)
 assert.deepEqual([...data],[['lumina.autoStrike','off']])
 assert.equal(readAutoStrike(),false)
 saveAutoStrike(true)
 assert.equal(readAutoStrike(),true)
 Object.defineProperty(globalThis,'localStorage',{configurable:true,get(){throw Error('Storage unavailable')}})
 assert.doesNotThrow(()=>saveAutoStrike(false))
 assert.equal(readAutoStrike(),true)
})

test('a moving pack retains its cycle order until unlocked and new arrivals join the cycle',()=>{
 const a=mob('a',1),b=mob('b',2),c=mob('c',3),d=mob('d',.1)
 const enemies=[c,b,a,mob('dead',.3,{hp:0}),mob('gone',.1,{alive:false}),mob('golem',.2),
   mob('away',31),mob('wrong-zone',1,{zone:'coast'})]
 const start=nearbyFoes({self,enemies})
 assert.deepEqual(ids(start),['a','b','c'])
 const next=cycleTarget(start,null)
 assert.equal(next,'a')
 const moving=nearbyFoes({self,enemies:[{...a,x:4},b,c,d]})
 const order=targetOrder(moving,ids(start),next)
 assert.deepEqual(ids(order),['a','b','c','d'])
 assert.equal(cycleTarget(order,next),'b')
 assert.equal(cycleTarget(order,next,true),'d')
 const afterDeath=targetOrder([d,c,b],ids(order),'b')
 assert.deepEqual(ids(afterDeath),['b','c','d'])
 assert.equal(cycleTarget(afterDeath,'d'),'b')
 assert.equal(cycleTarget(targetOrder(moving,ids(order),null),null),'d')
})

test('islands and duel zones never auto-attack, and Tab only offers eligible duel opponents',()=>{
 for(const zone of Object.keys(islands)){
   const p={...self,zone},enemies=[mob('a',1,{zone})]
   assert.deepEqual(nearbyFoes({self:p,enemies}),[])
   assert.equal(autoTarget(p,enemies,null,4.5),null)
 }
 const p={...self,zone:'arena',pvp:true}
 const players=[p,{...p,id:2},{...p,id:3,pvp:false},{...p,id:4,x:10},{...p,id:5,zone:'field'}]
 assert.deepEqual(ids(nearbyFoes({self:p,players})),[2])
 assert.deepEqual(nearbyFoes({self:{...p,safe:true},players}),[])
 assert.equal(autoTarget(p,[mob('fake',1,{zone:'arena'})],null,4.5),null)
})

test('a cycled target receives actual basic attacks at the realm cooldown, then the nearest survivor takes over',t=>{
 const {hero,tick,march}=expedition(t)
 const p=hero('Oriel')
 for(const step of route(p.data(),CAMPS[0]))march([p],step.x,step.y)
 const frame=p.snap(),pack=nearbyFoes(frame),range=CLASSES[frame.self.job].range
 const first=cycleTarget(pack,null),second=cycleTarget(pack,first)
 assert.notEqual(first,second)
 const target=autoTarget(frame.self,pack,second,range)
 assert.equal(target,second)
 const hp=id=>p.snap().enemies.find(q=>q.id===id).hp
 const start=hp(second)
 p.act('attack',{target});tick(2)
 const hit=hp(second)
 assert.ok(hit<start)
 assert.equal(hp(first),pack[0].hp)
 p.act('attack',{target});tick(8)
 assert.equal(hp(second),hit)
 p.act('attack',{target});tick(10)
 assert.ok(hp(second)<hit)
 p.act('attack',{target});tick(2)
 assert.equal(hp(second),0)
 const survivors=nearbyFoes(p.snap())
 assert.ok(!ids(survivors).includes(second))
 assert.equal(autoTarget(p.snap().self,survivors,null,range),survivors[0].id)
})

test('Large guardian edges are hittable. Standard units and out-of-reach targets stay excluded',()=>{
 const guardian=mob('drake',5.25,{kind:'drake',boss:true})
 assert.equal(autoTarget({...self,keys:3},[guardian],'drake',4.5),'drake')
 assert.equal(autoTarget(self,[{...guardian,x:5.36}],null,4.5),null)
 assert.equal(autoTarget(self,[mob('bat',4.51,{kind:'bat'})],null,4.5),null)
})
