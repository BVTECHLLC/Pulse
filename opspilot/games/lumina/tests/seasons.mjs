import {test} from 'node:test'
import assert from 'node:assert/strict'
import {beds,islandPoints,islands} from '../vale/archipelago.js'
import {
  createFarm,farmAct,farmActions,farmCollection,farmCrops,farmItems,farmJournal,
  farmSeeds,farmSource,farmWeather
} from '../vale/hearth.js'
import {route} from '../vale/navigation.js'
import {expedition} from './expedition-fixture.mjs'

const point=id=>islandPoints.find(q=>q.id===id)
function gardener(f=createFarm()){
  function act(id,action,item){
    const option=farmActions(f,id).find(q=>q.action===action&&!q.disabled&&(item===undefined||item===q.item))
    assert.ok(option,'Missing '+[id,action,item].join(' ')+' on day '+f.day)
    const result=farmAct(f,id,action,option.item)
    assert.ok(result.ok,result.msg)
    return result.msg
  }
  function deny(...args){
    const before=structuredClone(f)
    assert.equal(farmAct(f,...args).ok,false)
    assert.deepEqual(f,before)
  }
  function earn(){
    for(let i=0;i<3;i++)act('fishery','cast')
    for(const [key,n] of Object.entries(f.bag)){
      if(farmItems[key].kind==='Catch')act('basket','sell',key+'_'+n)
    }
  }
  return {f,act,deny,earn,rest:()=>act('mira','rest')}
}

test('quick planting, selective harvest and one-trip collection use the same inventory and yields',()=>{
  const {f,act,deny,rest}=gardener()
  deny('bed0','plant','carrotSeed')
  deny('bed0','plant','starfruit')
  deny('bed0','plant','constructor')
  act('bed0','plant','carrot')
  assert.deepEqual(f.plots[0],{crop:'carrot',tilled:true,age:0,water:true})
  assert.equal(f.bag.carrotSeed,2)
  deny('bed0','plant','carrot')
  act('bed1','till')
  act('bed1','plant','radish')
  act('bed2','plant','turnip')
  act('bed3','plant','lettuce')
  deny('well','collectAll')
  rest()
  const single=structuredClone(f)
  const manual=gardener(single)
  for(const id of ['bed1','bed2','bed3'])manual.act(id,'harvest')
  act('well','collectAll')
  assert.deepEqual(f,single)
  assert.equal(f.harvests.turnip,2)
  assert.equal(f.plots[0].crop,'carrot')
  deny('well','collectAll')
  act('well','waterAll')
  rest()
  act('well','collectAll')
  assert.equal(f.harvests.carrot,2)
  act('basket','sell','carrot_2')
  assert.equal(farmSeeds(f).find(q=>q.id==='carrot').harvested,2)
})

test('old saves gain a permanent collection without losing progress and failed updates have no side effects',()=>{
  const {f,act,deny,rest}=gardener()
  act('bed0','plant','turnip')
  rest()
  act('well','collectAll')
  delete f.harvests
  delete f.relics
  delete f.festival
  deny('relic_sun','discover','sunflower')
  deny('relic_missing','discover','starfruit')
  deny('pipkin','buy','starfruitSeed')
  deny('pipkin','bundle','starfruitSeed')
  assert.ok(!Object.hasOwn(f,'harvests'))
  assert.equal(farmSeeds(f).find(q=>q.id==='turnip').harvested,2)
  act('basket','sell','turnip_2')
  assert.equal(f.harvests.turnip,2)
  assert.equal(f.festival,0)
  assert.deepEqual(f.relics,{})
  f.bag.starfruitSeed=999999
  deny('relic_sun','discover','starfruit')
  delete f.bag.starfruitSeed
  f.bag.lettuce=1000000
  act('bed0','plant','radish')
  act('bed1','plant','lettuce')
  rest()
  deny('well','collectAll')
  assert.equal(f.plots[0].crop,'radish')
  assert.ok(!f.bag.radish)
  assert.equal(farmSource(f,'__proto__'),null)
})

test('all 24 crops have real sources, repeatable stock, growth and harvest records',()=>{
  const {f,act,deny,earn,rest}=gardener()
  const pages=farmCollection(f)
  assert.equal(pages.length,6)
  assert.deepEqual(new Set(pages.map(q=>point(q.id).zone)),new Set(Object.keys(islands)))
  assert.equal(farmSeeds(f).filter(q=>!q.unlocked).length,6)
  for(const q of pages.reverse()){
    assert.equal(q.found,false)
    assert.equal(farmSource(f,q.crop).id,q.id)
    assert.equal(farmSeeds(f).find(k=>k.id===q.crop).source,q.id)
    const {seed}=farmCrops[q.crop]
    deny('pipkin','buy',seed)
    act(q.id,'discover',q.crop)
    assert.equal(f.bag[seed],3)
    deny(q.id,'discover',q.crop)
    const page=farmCollection(f).find(x=>x.id===q.id)
    assert.ok(page.found&&page.detail!==q.detail)
  }
  for(let i=0;i<5;i++){earn();rest()}
  const seeds=farmSeeds(f)
  assert.equal(seeds.length,24)
  for(let i=0;i<seeds.length;i+=beds.length){
    const group=seeds.slice(i,i+beds.length)
    for(const [j,{id,source,unlocked}] of group.entries()){
      assert.ok(unlocked&&point(source))
      const seed=farmCrops[id].seed
      act(source,'buy',seed)
      act(beds[j].id,'plant',id)
    }
    for(let night=0;night<4;night++){
      if(farmActions(f,'well').some(q=>q.action==='waterAll'&&!q.disabled))act('well','waterAll')
      rest()
    }
    const balance=f.coins
    act('well','collectAll')
    assert.equal(f.coins-balance,i===0?12+24:36+48)
  }
  assert.ok(farmSeeds(f).every(q=>q.harvested>0))
  const rarePackets=()=>pages.reduce((n,q)=>n+(f.bag[farmCrops[q.crop].seed]||0),0)
  const before=rarePackets()
  rest()
  assert.equal(rarePackets(),before+1)
})

test('opening the festival preserves today’s order and rotates through all 25 deliveries thereafter',()=>{
  const {f,act,rest}=gardener()
  const order=()=>farmActions(f,'lark').find(q=>q.action==='order').item
  const first=order()
  act('relic_sun','discover')
  assert.equal(order(),first)
  const seen=new Set()
  for(let day=0;day<26;day++){
    rest()
    seen.add(order())
    assert.ok(point(farmSource(f,order()).id))
  }
  assert.equal(seen.size,25)
})

test('free replacement seed never makes five-packs free, and stale shop commands cannot overdraw',()=>{
  const {f,act,deny}=gardener()
  for(let n=0;n<5;n++)act('bed'+n,'plant','turnip')
  const stock=farmActions(f,'pipkin').filter(q=>q.item==='turnipSeed')
  assert.equal(stock.find(q=>q.action==='buy').price,0)
  assert.equal(stock.find(q=>q.action==='bundle').price,12)
  act('pipkin','bundle','turnipSeed')
  assert.equal(f.bag.turnipSeed,5)
  assert.equal(f.coins,13)
  deny('pipkin','bundle','cornSeed')
  deny('mira','bundle','hen')
})

// Follow journal hints instead of injecting quest flags or granting any items.
// Start on the last island so the festival cannot depend on discovery order.
test('journal guides a new player through all six festival chapters, recipes and permanent perks',()=>{
  const {f,act,deny,rest,earn}=gardener()
  act('relic_frost','discover')
  for(let day=0;day<6;day++){earn();rest()}
  const goals=()=>farmJournal(f).filter(q=>q.category==='Festival')
  const events=[]
  for(let n=0;n<300;n++){
    const goal=goals().find(q=>!q.done)
    if(!goal)break
    const {id,detail}=goal
    const q=point(id)
    assert.ok(q,detail)
    if(id==='lark'){
      const item=String(f.festival)
      act(id,'festival',item)
      events.push(goal.title)
      deny(id,'festival',item)
    }else if(id==='mira'&&detail.includes('Get Dottie'))act(id,'buy','hen')
    else if(id==='mira')rest()
    else if(q.kind==='garden'){
      const p=f.plots[beds.findIndex(b=>b.id===id)]
      if(!p.crop){
        const crop=Object.keys(farmCrops).find(k=>detail.includes(farmCrops[k].name))
        assert.ok(crop,detail)
        act(id,'plant',crop)
      }else act(id,p.age>=farmCrops[p.crop].days?'harvest':'water')
    }else if(id.startsWith('relic_'))act(id,'discover')
    else if(q.kind==='gather')act(id,'gather')
    else if(q.kind==='friend'){
      const action=detail.startsWith('Get ')?'buy':'craft'
      const choice=farmActions(f,id).find(c=>c.action===action&&!c.disabled&&detail.includes(farmItems[c.item].name))
      assert.ok(choice,detail)
      act(id,action,choice.item)
    }else assert.fail(detail)
  }
  assert.equal(events.length,6)
  assert.ok(goals().every(q=>q.done))
  assert.ok(farmCollection(f).every(q=>q.found))
  const count=()=>Object.entries(f.bag).reduce((n,[id,k])=>n+(farmItems[id].kind==='Seed'?k:0),0)
  const before=count()
  rest()
  assert.equal(count(),before+1)
  for(let i=0;i<4;i++)act('pond','cast')
  deny('pond','cast')
  const old=f.bag.cacao||0
  act('cacao','gather')
  assert.equal(f.bag.cacao-old,3)
  while(!['Rain','Snow'].includes(farmWeather(f)))rest()
  act('bed0','plant','starfruit')
  rest()
  assert.equal(f.plots[0].age,2)
})

test('the online realm saves discoveries once, verifies proximity and restores unlocked stock after restart',t=>{
  const {hero,tick,march,restart}=expedition(t)
  const p=hero('Skipper')
  function send(action,point,item){
    p.send({type:'farm',action,point,item})
    tick(4)
  }
  send('home')
  tick(24)
  send('discover','relic_harbor','sunflower')
  assert.deepEqual(p.data().farm.relics,{})
  for(const step of route(p.data(),point('relic_harbor')))march([p],step.x,step.y)
  send('discover','relic_harbor','sunflower')
  send('discover','relic_harbor','sunflower')
  assert.equal(p.data().farm.bag.sunflowerSeed,3)
  const before=p.data().farm
  restart([p])
  assert.deepEqual(p.data().farm,before)
  assert.ok(farmActions(p.data().farm,'pipkin').some(q=>q.action==='buy'&&q.item==='sunflowerSeed'))
})
