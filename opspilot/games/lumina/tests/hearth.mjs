import {test} from 'node:test'
import assert from 'node:assert/strict'
import {islandPoints,beds,villagers} from '../vale/archipelago.js'
import {createFarm,farmActions,farmAct,farmBonus,farmGoal,farmJournal,farmItems,farmSeason,farmWeather} from '../vale/hearth.js'

const points=new Set(islandPoints.map(q=>q.id))

// Drive the same menu a player gets. The command fixtures never grant money,
// materials, weapons, extra days or friendship by editing the save.
function player(){
  const f=createFarm()
  function step(id,action,item){
    const option=farmActions(f,id).find(x=>!x.disabled&&x.action===action&&(item===undefined||x.item===item))
    assert.ok(option,'Missing '+[id,action,item].join(' ')+' on day '+f.day)
    const result=farmAct(f,id,action,option.item)
    assert.ok(result.ok,result.msg)
    for(const q of [farmGoal(f),...farmJournal(f)])assert.ok(points.has(q.id),'Unknown destination for '+q.title)
    assert.ok(Number.isSafeInteger(f.coins)&&f.coins>=0)
    for(const [key,n] of Object.entries(f.bag))assert.ok(Object.hasOwn(farmItems,key)&&Number.isInteger(n)&&n>0)
  }
  function story(id){
    assert.equal(farmGoal(f).id,id)
    const chapter=f.chapter
    step(id,'story')
    assert.equal(f.chapter,chapter+1)
    deny(id,'story',String(chapter))
  }
  function deny(...input){
    const before=structuredClone(f)
    assert.equal(farmAct(f,...input).ok,false)
    assert.deepEqual(f,before)
  }
  return {f,step,story,deny,rest:()=>step('mira','rest')}
}

test('a fresh farm can finish every story chapter and neighbor request without combat',()=>{
  const {f,step,story,deny,rest}=player()
  story('mira')
  assert.equal(farmGoal(f).id,'bed0')
  step('bed0','till')
  step('bed0','sow','turnip')
  step('bed0','water')
  assert.equal(farmGoal(f).id,'mira')
  rest()
  assert.equal(farmGoal(f).id,'bed0')
  step('bed0','harvest')
  story('pipkin')
  assert.equal(farmGoal(f).id,'pond')
  step('pond','cast')
  story('finch')
  for(const id of ['orchard','honey'])step(id,'gather')
  story('rosie')
  step('coral','gather')
  story('pearl')
  for(const id of ['crystal','mushroom'])step(id,'gather')
  story('ivo')
  step('bed0','sow','carrot')
  for(let i=0;i<2;i++){step('well','waterAll');rest()}
  step('bed0','harvest')
  story('flint')
  step('wild','gather')
  step('orchard','gather')
  step('clove','craft','jam')
  story('clove')
  deny('lark','story','8')
  step('mira','talk')
  rest()
  step('mira','talk')
  story('lark')
  story('mira')
  assert.equal(f.chapter,10)
  assert.equal(farmBonus(f),4)

  step('mira','buy','hen')
  rest();rest()
  step('mira','request')
  deny('mira','request','mira')
  step('flint','buy','sprinkler')
  const crops=['pumpkin','pea','pea','melon','rose','rose','rose','lily','berry','melon','turnip','carrot']
  for(const [i,key] of crops.entries()){
    const seed=key+'Seed'
    if(!f.bag[seed])step(key==='rose'?'rosie':['lily','berry'].includes(key)?'ivo':'pipkin','buy',seed)
    if(i)step(beds[i].id,'till')
    step(beds[i].id,'sow',key)
  }
  for(let i=0;i<4;i++){
    for(const id of ['wild','crystal','coral','honey','mushroom'])step(id,'gather')
    rest()
  }
  for(const bed of beds)step(bed.id,'harvest')
  step('pipkin','request')
  step('pond','cast')
  step('clove','craft','soup')
  step('clove','request')
  step('flint','request')
  step('lark','request')
  step('bed0','sow','tomato')
  step('pipkin','buy','pumpkinSeed')
  step('bed1','sow','pumpkin')
  rest();rest();rest()
  step('bed0','harvest')
  step('bed1','harvest')
  step('fishery','cast')
  step('clove','craft','skewer')
  step('finch','request')
  step('clove','craft','tea')
  step('clove','craft','pickle')
  step('rosie','request')
  step('clove','craft','pie')
  step('pearl','request')
  step('ivo','request')
  assert.equal(Object.keys(f.requests).length,villagers.length)
  assert.ok(farmJournal(f).filter(q=>q.category!=='Daily').every(q=>q.done))
  step('flint','craft','sickle')
  assert.equal(farmBonus(f),3)
  for(const [shop,key,bonus] of [['finch','oar',1],['pearl','hook',2]]){
    step(shop,'buy',key)
    assert.equal(farmBonus(f),bonus)
    deny(shop,'buy',key)
  }
  step('flint','equip','beam')
  assert.equal(farmBonus(f),4)
})

test('dry crops wait, rain helps, and daily orders and site limits reset at dawn',()=>{
  const {f,step,deny,rest}=player()
  step('bed0','till')
  step('bed0','sow','turnip')
  step('wild','gather')
  deny('wild','gather','bramble')
  for(let i=0;i<3;i++)step('pond','cast')
  deny('pond','cast','')
  rest()
  assert.equal(f.plots[0].age,0)
  step('pond','cast')
  step('lark','order','dace')
  deny('lark','order','dace')
  step('wild','gather')
  rest();rest()
  assert.equal(farmWeather(f),'Rain')
  assert.equal(f.plots[0].water,true)
  rest()
  step('bed0','harvest')
  const seasons=new Set(), orders=new Set()
  for(let i=0;i<28;i++){
    seasons.add(farmSeason(f))
    orders.add(farmActions(f,'lark').find(a=>a.action==='order').item)
    rest()
  }
  assert.equal(seasons.size,4)
  assert.equal(orders.size,12)
})

test('malformed, stale, unavailable and overflowing actions leave the entire farm unchanged',()=>{
  const {f,step,deny}=player()
  for(const key of ['__proto__','constructor','toString',null,{},[],7,'x'.repeat(33)]){
    deny(key,'story','0')
    deny('mira',key,'0')
    deny('mira','story',key)
  }
  deny('bed0','sow','turnip')
  deny('flint','equip','beam')
  deny('finch','buy','oar')
  deny('pipkin','buy','hook')
  deny('clove','craft','jam')
  step('mira','rest')
  deny('mira','rest','1')
  step('wild','gather')
  deny('basket','sell','bramble_100')
  f.coins=999999999
  deny('basket','sell','bramble_1')
})

