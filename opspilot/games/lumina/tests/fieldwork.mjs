import {test} from 'node:test'
import assert from 'node:assert/strict'
import {expedition} from './expedition-fixture.mjs'
import {beds,islandPoints} from '../vale/archipelago.js'
import {bedAt,bedState,inGarden,gardenReach} from '../vale/fieldwork.js'
import {createFarm,farmCrops} from '../vale/hearth.js'
import {produceIcon} from '../vale/produce.js'
import {weatherArtwork} from '../vale/weather.js'

test('plot hit boxes work across each row and stop at the garden fence',()=>{
 for(const [i,b] of beds.entries()){
   for(const dx of [-.99,0,.99])for(const dy of [-.99,0,.99])
     assert.equal(bedAt({x:b.x+dx,y:b.y+dy}),i)
 }
 assert.equal(bedAt(null),-1)
 assert.equal(bedAt({x:beds[0].x-1.1,y:beds[0].y}),-1)
 assert.equal(bedAt({x:NaN,y:2}),-1)
 assert.equal(inGarden({...beds[3],zone:'shoal'}),false)
 for(const q of islandPoints)for(const a of ['buy','gift','sail','story','request','discover','cast','sell'])
   assert.equal(gardenReach(beds[0],q,a),false)
})
test('each seed packet and every visible forecast uses offline, inert artwork',()=>{
 const icons=new Set()
 for(const [id,crop] of Object.entries(farmCrops)){
   const art=produceIcon(id)
   assert.match(art,/^<svg\b/)
   assert.equal(art,produceIcon(crop.seed))
   assert.ok(!icons.has(art),id)
   icons.add(art)
 }
 for(const sky of ['Sunny','Snow','Rain','Mist'])assert.match(weatherArtwork[sky],/^<svg\b/)
 for(const art of [...icons,...Object.values(weatherArtwork)])assert.doesNotMatch(art,/<(?:script|foreignObject|image)\b|\son\w+=|href=["'](?!#)/i)
})
test('all twelve beds from one position, server-checked batch tending, no duplicates, saved after restart',t=>{
 const {hero,tick,march,restart}=expedition(t),p=hero('Figleaf')
 const act=(point,action,item='')=>{p.send({type:'farm',point,action,item});tick(4)}
 act('','home');tick(22)
 const farm=()=>p.data().farm
 const empty=createFarm()
 for(const args of [['bed0','plant','turnip'],['mira','rest','1'],['well','collectAll']])act(...args)
 assert.deepEqual(farm(),empty)
 march([p],beds[11].x,beds[11].y)
 assert.ok(inGarden(p.data()))
 act('mira','story','0')
 act('pipkin','buy','carrotSeed')
 act('bed0','plant','flower')
 assert.deepEqual(farm(),empty)
 const seeds=['turnip','turnip','turnip','turnip','turnip','carrot','carrot','carrot','radish','radish','lettuce','corn']
 for(const [i,key] of seeds.entries()){
   act(beds[i].id,'plant',key)
   assert.equal(bedState(farm().plots[i]),'growing')
   assert.equal(farm().plots[i].crop,key)
 }
 const planted=structuredClone(farm())
 act('bed0','plant','tomato')
 assert.deepEqual(farm(),planted)
 act('mira','rest','1')
 act('mira','rest','1')
 assert.equal(farm().day,2)
 assert.equal(farm().plots.filter(p=>bedState(p)==='ripe').length,8)
 assert.equal(farm().plots.filter(p=>bedState(p)==='dry').length,4)
 act('well','waterAll')
 act('well','collectAll')
 assert.equal(farm().plots.filter(p=>bedState(p)==='empty').length,8)
 assert.equal(farm().plots.filter(p=>bedState(p)==='growing').length,4)
 const saved=structuredClone(farm())
 act('well','collectAll')
 assert.deepEqual(farm(),saved)
 restart([p])
 assert.deepEqual(farm(),saved)
})
