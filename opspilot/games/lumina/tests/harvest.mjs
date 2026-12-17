import {test} from 'node:test'
import assert from 'node:assert/strict'
import {expedition} from './expedition-fixture.mjs'
import {route} from '../vale/navigation.js'
import {islands,islandPoints,villagers,beds} from '../vale/archipelago.js'
import {farmGoal,createFarm,farmCrops,farmActions} from '../vale/hearth.js'
import {cycleTarget,autoTarget} from '../vale/targeting.js'
import {builder} from '../vale/geometry.js'
import {harbor} from '../vale/harbor.js'
import {islandBatches,islandDetails,tideCutter,voyage} from '../vale/isles.js'
import {islandResident,gardenBed,nestHen} from '../vale/actors.js'

function explore(t){
 const sim=expedition(t)
 const {hero,tick,march}=sim
 const p=hero('Bramble')
 function act(action,point,item=''){
   p.send({type:'farm',action,point,item})
   tick(3)
 }
 function walk(id){
   const goal=islandPoints.find(q=>q.id===id)
   assert.equal(goal.zone,p.data().zone)
   const path=route(p.data(),goal)
   assert.ok(path,'No path to '+id)
   for(const {x,y} of path)march([p],x,y)
   assert.ok(Math.hypot(goal.x-p.data().x,goal.y-p.data().y)<goal.range,id)
 }
 act('home')
 tick(21)
 return {...sim,p,act,walk}
}

test('an isolated garden survives a real SQLite restart and pays a story reward once',t=>{
 const {hero,p,act,walk,tick,restart}=explore(t)
 const visitor=hero('Neighbor')
 visitor.send({type:'farm',action:'home'});tick(3)
 assert.equal(p.data().zone,'harbor')
 assert.equal(p.data().safe,true)
 assert.equal(p.snap().enemies.length,0)
 assert.equal(visitor.snap().players.length,2)
 assert.ok(visitor.snap().players.every(q=>!q.farm&&!q.tasks))
 const first=structuredClone(p.data().farm)
 act('story','mira','0')
 act('sail','dock_harbor','shoal')
 act('till','bed0')
 assert.deepEqual(p.data().farm,first,'forged locations ignored')
 walk('mira')
 act('story','mira','0')
 act('story','mira','0')
 assert.equal(p.data().farm.coins,first.coins+10)
 assert.equal(p.data().farm.chapter,1)
 assert.equal(farmGoal(p.data().farm).id,'bed0')
 walk('bed0')
 act('till','bed0')
 act('sow','bed0','turnip')
 act('water','bed0','turnip')
 walk('mira')
 act('rest','mira','1')
 act('rest','mira','1')
 assert.equal(p.data().farm.day,2)
 assert.deepEqual(visitor.data().farm,first)
 const before=p.data()
 restart([p,visitor])
 assert.deepEqual(p.data().farm,before.farm)
 assert.deepEqual(p.data().tasks,before.tasks)
 assert.equal(p.data().zone,'harbor')
 walk('bed0')
 act('harvest','bed0','turnip')
 assert.ok(p.data().farm.bag.turnip>=1)
 assert.equal(farmGoal(p.data().farm).id,'pipkin')
})

test('only a valid dock and destination can move a farm between islands',t=>{
 const {p,tick,act,walk,restart}=explore(t)
 walk('dock_harbor')
 for(const bad of ['field','mine','__proto__','toString',null,['bloom']]){
   act('sail','dock_harbor',bad)
   assert.equal(p.data().zone,'harbor')
 }
 for(const zone of ['bloom','shoal','mist','sun','frost','harbor']){
   const source=p.data().zone
   act('sail','dock_'+source,zone)
   assert.equal(p.data().zone,zone)
   assert.equal(p.data().safe,true)
   assert.equal(p.snap().enemies.length,0)
   assert.deepEqual([p.data().x,p.data().y],[0,24])
   act('sail','dock_'+zone,source)
   assert.equal(p.data().zone,zone,'travel lock prevents instant reversal')
   restart([p]);tick(22)
   assert.equal(p.data().zone,zone)
   assert.deepEqual(p.data().farm,createFarm())
 }
 walk('expedition')
 act('expedition','expedition')
 assert.equal(p.data().zone,'field')
 assert.ok(p.snap().enemies.length)
 tick(24)
 act('home')
 assert.equal(p.data().zone,'harbor')
 assert.deepEqual(p.data().farm,createFarm())
})

test('all six shores can be explored on foot and their discoveries survive a restart',t=>{
 const {p,tick,walk,act,restart}=explore(t)
 const seeds=[]
 for(const zone of Object.keys(islands)){
   if(zone!==p.data().zone){
     const dock='dock_'+p.data().zone
     walk(dock)
     act('sail',dock,zone)
     tick(20)
   }
   assert.equal(p.data().zone,zone)
   assert.equal(p.data().safe,true)
   const id='relic_'+zone
   const choice=farmActions(p.data().farm,id).find(a=>a.action==='discover')
   assert.ok(choice,id)
   const seed=farmCrops[choice.item].seed
   act('discover',id,choice.item)
   assert.ok(!p.data().farm.relics[id],'Distant discovery denied')
   walk(id)
   act('discover',id,choice.item)
   assert.ok(p.data().farm.relics[id])
   const before=p.data().farm.bag[seed]
   assert.ok(before>0)
   act('discover',id,choice.item)
   assert.equal(p.data().farm.bag[seed],before,'No replay rewards')
   seeds.push(seed)
   const stops={sun:['cacao','citrus'],frost:['ice','fir']}[zone]||[]
   for(const stop of stops){
     walk(stop)
     act('gather',stop,stop)
     assert.ok(p.data().farm.bag[stop]>0,stop)
   }
 }
 const last=p.data()
 restart([p])
 assert.deepEqual(p.data().farm,last.farm)
 assert.deepEqual([p.data().zone,p.data().x,p.data().y],[last.zone,last.x,last.y])
 assert.equal(new Set(seeds).size,6)
 assert.equal(p.data().kills,0)
})

test('walk-to markers, ferries and menu options lead a new traveler through all ten chapters',t=>{
 const {p,tick,act,restart}=explore(t)
 const point=id=>islandPoints.find(q=>q.id===id)
 // Travel as the client does, updating direction from each 100 ms snapshot.
 function follow(goal){
   const steps=route(p.data(),goal)
   assert.ok(steps,'No path to '+goal.id)
   for(let n=0;n<180;n++){
     const {x,y}=p.data()
     const near=q=>Math.hypot(q.x-x,q.y-y)
     if(near(goal)<=goal.range-.12){
       p.steer(0,0,false)
       tick(2)
       return
     }
     while(steps.length&&near(steps[0])<.39)steps.shift()
     assert.ok(steps.length,'Stopped short of '+goal.id)
     const next=steps[0],dist=near(next),scale=Math.max(dist,1)
     p.steer((next.x-x)/scale,(next.y-y)/scale,dist>3)
     tick(2)
   }
   assert.fail('Stuck on route to '+goal.id)
 }
 function visit(id){
   const here=p.data().zone,goal=point(id)
   if(goal.zone!==here){
     const port=point('dock_'+here)
     follow(port)
     act('sail',port.id,goal.zone)
     tick(20)
     assert.equal(p.data().zone,goal.zone)
   }
   follow(goal)
 }
 function step(action,item){
   const farm=p.data().farm
   const {id,detail}=farmGoal(farm)
   visit(id)
   const choice=farmActions(farm,id).find(c=>!c.disabled&&c.action===action&&(item===undefined||c.item===item))
   assert.ok(choice,detail+' · '+action)
   act(action,id,choice.item)
   assert.notDeepEqual(p.data().farm,farm,detail)
 }
 step('story')
 step('till');step('sow','turnip');step('water');step('rest');step('harvest')
 step('story');step('cast');step('story')
 step('gather');step('gather');step('story')
 step('gather');step('story')
 step('gather');step('gather');step('story')
 step('sow','carrot');step('water');step('rest');step('water');step('rest');step('harvest')
 step('story');step('gather');step('gather');step('craft','jam');step('story')
 step('talk');step('rest');step('talk');step('story');step('story')
 // Turning off the pier toward the fishing spot used to stick at the waterline.
 visit('orchard')
 visit('pond')
 restart([p])
 assert.equal(p.data().farm.chapter,10)
 assert.equal(p.data().farm.weapon,'beam')
 assert.equal(p.data().kills,0)
})

test('level, equipment, keys, drops and the expedition position survive a visit home',t=>{
 const {hero,goUnderground,tick,restart,march}=expedition(t)
 const p=hero('Iris')
 goUnderground([p]);tick(130)
 const before=p.data()
 assert.equal(before.zone,'mine')
 assert.equal(before.keys,1)
 p.send({type:'farm',action:'home'})
 assert.equal(p.data().zone,'harbor')
 restart([p]);tick(25)
 const entry=islandPoints.find(s=>s.id==='expedition')
 for(const step of route(p.data(),entry))march([p],step.x,step.y)
 p.send({type:'farm',action:'expedition',point:'expedition'})
 for(const k of ['zone','x','y','keys','gear','xp','level','inventory','drops','tasks','gold','hero','job'])
   assert.deepEqual(p.data()[k],before[k],k)
})

test('tab targeting wraps both ways and monster auto-attack honors range, lock and safety',()=>{
 const a={id:'a',x:2,y:0,alive:true,hp:20},b={...a,id:'b',x:7},c={...a,id:'c',x:9}
 const foes=[a,b,c],p={x:0,y:0,zone:'mine',hp:50,safe:false}
 assert.equal(cycleTarget([],null),null)
 assert.equal(cycleTarget(foes,null),a.id)
 assert.equal(cycleTarget(foes,null,true),c.id)
 assert.equal(cycleTarget(foes,c.id),a.id)
 assert.equal(cycleTarget(foes,b.id,true),a.id)
 assert.equal(cycleTarget(foes,a.id,true),c.id)
 assert.equal(autoTarget(p,foes,null,4),a.id)
 assert.equal(autoTarget(p,foes,b.id,4),null)
 assert.equal(autoTarget(p,foes,b.id,8),b.id)
 for(const change of [{safe:true},{zone:'arena'},{hp:0}])
   assert.equal(autoTarget({...p,...change},foes,null,5),null)
 assert.equal(autoTarget(p,[{...a,hp:0},b],null,9),b.id)
 assert.equal(autoTarget(p,[{...a,alive:false}],null,5),null)
})

test('farms, villagers, landmarks, ferries and sailing animation produce finite triangles',()=>{
 const check=make=>{
   const b=builder();make(b)
   assert.equal(b.data.length%27,0)
   assert.ok(b.data.every(Number.isFinite))
 }
 for(const zone of Object.keys(islands)){
   harbor(check,zone)
   islandBatches(check,zone)
   check(b=>tideCutter(b,zone))
   for(const progress of [0,.5,1]){
     check(b=>islandDetails(b,zone,3,progress))
     assert.ok(Object.values(voyage(zone,3,progress)).every(Number.isFinite))
   }
   const site=islandPoints.find(p=>p.id==='relic_'+zone)
   check(b=>islandDetails(b,zone,4,0,{...site,farm:{relics:{[site.id]:1}}}))
 }
 for(const v of villagers)check(b=>islandResident(b,v.id,2))
 check(b=>nestHen(b))
 assert.equal(beds.length,createFarm().plots.length)
 for(const [crop,plant] of Object.entries(farmCrops))
   check(b=>gardenBed(b,{crop,tilled:true,age:plant.days,water:true},plant))
})
