import {test} from 'node:test'
import assert from 'node:assert/strict'
import {toHarbor,toShores} from '../backend/garden.mjs'
import {convert} from '../backend/convert.mjs'
import {townAct,tickTown,crops,items} from '../src/town.js'
import {catchList} from '../src/riding.js'
import {createFarm,farmAct,farmItems} from '../../vale/hearth.js'

const traveler=()=>({id:3,job:1,name:'Orchid',tasks:{},farm:createFarm()})
const act=(p,id,item)=>townAct(p,{action:'plot',id,item},{time:1})
const cross=(row,p)=>{toShores(row,p);toHarbor(row,p)}

test('Shared stocks cover all 24 crops and seed varieties. Sale and consumption stay spent',()=>{
  const row=traveler(), f=row.farm
  const common=Object.keys(farmItems).filter(k=>Object.hasOwn(items,k))
  assert.equal(Object.keys(crops).length,24)
  assert.equal(common.length,60)
  f.bag=Object.fromEntries(common.map(k=>[k,1]))
  const p=convert(row)
  for(const k of common)p.inv[k]=3
  toHarbor(row,p,true)
  for(const k of common)assert.equal(f.bag[k],3)
  for(const k of common)delete f.bag[k]
  toHarbor(row,p)
  for(const k of common)assert.equal(p.inv[k]||0,0)
  p.inv.chimes=1
  p.decor='chimes'
  toShores(row,p)
  assert.equal(farmAct(f,'basket','sell','chimes_1').ok,true)
  toHarbor(row,p)
  assert.equal(p.decor,'')
  p.inv.apple=1_000_027
  toShores(row,p)
  assert.equal(f.bag.apple,1_000_000)
  assert.equal(farmAct(f,'basket','sell','apple_1').ok,true)
  toHarbor(row,p)
  assert.equal(p.inv.apple,1_000_026)
  p.inv.apple=0
  cross(row,p)
  assert.equal(f.reserveStock,undefined)
  assert.equal(f.bag.apple,undefined)
})

test('Named species, recipes, Cedar, ammunition and quest records are never reissued as imports',()=>{
  const row=traveler()
  row.tasks.tides={bag:{Cedar:10,Prism:2,'Rose carp':4},book:['Rose carp'],bells:['harbor']}
  row.tasks.camp={wood:7,meals:3,scrap:10,harvest:5,ammo:9,gun:'Rocket',kills:22}
  Object.assign(row.farm.bag,{fir:2,koi:3,cap:5,glass:12,ice:1,stone:6})
  row.farm.chapter=7
  row.farm.requests.mira=1
  const p=convert(row)
  assert.equal(p.inv.fir,12)
  p.inv.fir+=3
  p.inv.scrap=22
  p.inv.meals=2
  p.settlement.harvest=9
  p.claims.forge=1
  toHarbor(row,p,true)
  assert.equal(p.inv.fir,5)
  assert.equal(p.inv.scrap,22)
  assert.equal(p.inv.meals,3)
  assert.equal(row.tasks.camp.harvest,9)
  p.inv.scrap=0
  p.inv.meals=1
  p.inv.timber=4
  p.inv.bomb=0
  toShores(row,p)
  assert.deepEqual(row.tasks.camp,{wood:4,meals:1,scrap:0,harvest:9,ammo:9,gun:'Rocket',kills:22})
  Object.assign(row.tasks.camp,{wood:0,meals:0,scrap:8,harvest:11})
  toHarbor(row,p)
  for(let i=0;i<25;i++)cross(row,p)
  assert.deepEqual(row.tasks.tides.bag,{Cedar:10,Prism:2,'Rose carp':4})
  assert.equal(row.farm.bag.koi,3)
  assert.equal(row.farm.bag.stone,6)
  assert.deepEqual([p.inv.timber,p.inv.meals,p.inv.scrap,p.inv.bomb,p.inv.fir],[0,0,8,0,5])
  assert.equal(p.settlement.harvest,11)
  assert.equal(row.farm.chapter,7)
  assert.equal(row.farm.requests.mira,1)
  assert.equal(p.claims.forge,1)
})

test('A player can plant on either coast, advance in partial nights and harvest once on the other',()=>{
  const row=traveler(),p=convert(row),f=row.farm
  act(p,0,'carrot')
  act(p,0,'water')
  tickTown(p,8.5,{})
  const age=p.plots[0].age
  for(let i=0;i<8;i++)cross(row,p)
  assert.equal(p.plots[0].age,age)
  assert.equal(f.plots[0].age,1)
  assert.equal(f.plots[0].tilled,true)
  assert.equal(farmAct(f,'mira','rest',String(f.day)).ok,true)
  assert.equal(farmAct(f,'bed0','harvest','carrot').ok,true)
  assert.equal(farmAct(f,'bed1','plant','turnip').ok,true)
  toHarbor(row,p)
  assert.equal(p.plots[0].crop,'')
  assert.equal(p.plots[1].crop,'turnip')
  assert.equal(p.counts['harvest:carrot'],f.harvests.carrot)
  tickTown(p,7,{})
  act(p,1,'harvest')
  cross(row,p)
  assert.equal(farmAct(f,'bed1','harvest','turnip').ok,false)
  assert.equal(f.harvests.turnip,p.inv.turnip)
  assert.equal(f.bag.turnipSeed,4)
  assert.equal(p.counts['harvest:*'],p.inv.carrot+p.inv.turnip)
})

test('Conflicting planted beds move into empty plots, then reserve until the next vacancy',()=>{
  const row=traveler(),p=convert(row),f=row.farm
  for(const [i,b] of f.plots.entries()) {
    p.inv.carrotSeed=2
    act(p,i,'carrot')
    Object.assign(b,{tilled:true,crop:'orchid',water:true,age:2})
  }
  tickTown(p,5,{})
  toHarbor(row,p,true)
  assert.equal(p.gardenReserve.length,12)
  assert.equal(p.plots[0].crop,'orchid')
  assert.equal(p.plots[0].age,24)
  tickTown(p,14,{})
  act(p,0,'harvest')
  cross(row,p)
  assert.equal(p.plots[0].crop,'carrot')
  assert.equal(p.plots[0].age,5)
  assert.equal(p.gardenReserve.length,11)
  for(let i=0;i<12;i++)cross(row,p)
  assert.equal(p.gardenReserve.length,11)
  assert.equal(f.plots[0].crop,'carrot')
  assert.equal(f.plots[1].crop,'orchid')
})

test('Catch book, Moon elk, hearts, skill XP and harvest history survive independent pre-merge progress',()=>{
  const row=traveler(),p=convert(row),f=row.farm
  row.tasks.tides={book:catchList.slice(3),bag:{},gem:'Storm ruby'}
  p.fishBook=catchList.slice(0,3)
  f.bonds.mira=3
  p.bonds.ivo=4
  f.skills.Gardening=43
  p.skills.fishing=73
  f.harvests={carrot:2,pea:5}
  p.counts={'harvest:*':7,'harvest:carrot':6,'harvest:rose':1}
  toHarbor(row,p,true)
  assert.equal(f.bonds.ivo,4)
  assert.equal(p.bonds.mira,3)
  assert.equal(p.skills.gardening,43)
  assert.equal(f.skills.Fishing,50)
  assert.deepEqual(p.fishBook,catchList)
  assert.equal(row.tasks.tides.book.length,6)
  assert.equal(row.tasks.tides.gem,'Storm ruby')
  assert.equal(row.tasks.tides['Moon elk'],true)
  assert.equal(p.moonElk,true)
  for(let i=0;i<30;i++)cross(row,p)
  assert.equal(p.skills.fishing,73)
  assert.equal(p.counts['harvest:*'],12)
  assert.deepEqual(f.harvests,{carrot:6,pea:5,rose:1})
})
