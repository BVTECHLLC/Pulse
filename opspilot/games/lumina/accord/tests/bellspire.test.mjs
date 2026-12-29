import test from 'node:test'
import assert from 'node:assert/strict'
import {createWorld,command,join,persist,tick,points,snapshot,dist,valid} from '../src/sim.js'
import {bellRooms,bellPorts,bellStage,bellLenses,bellSight,rescued,bellCast,bellHint,bellStrike,restored,paired,courtOpen} from '../src/bellspire.js'
import {intent} from '../backend/protocol.mjs'
import {bellScene,bellHorizon} from '../src/models/bellspire.js'
import {creature} from '../src/models/creatures.js'
import {workspace} from '../src/models/compiler.js'
import {islands} from '../src/sea.js'
import {patrols} from '../src/corsairs.js'
import {Sky} from '../src/sky.js'
import {PerspectiveCamera,Scene} from 'three'

function crew(saved={}){
 const w=createWorld(),p=join(w,1,{job:'Ranger',...saved})
 function wait(steps){for(let i=0;i<steps;i++)tick(w,1/30)}
 function act(action,id,item){command(w,p.id,intent({type:'act',action,id,item}));wait(11)}
 function walk(q){
  assert.ok(q)
  command(w,p.id,intent({type:'walk',x:q.x,z:q.z,range:q.range}))
  for(let i=0;i<1200;i++){
   wait(1)
   if(i>5&&!p.moving)break
  }
  assert.ok(valid(p.zone,p.x,p.z))
  assert.ok(dist(p,q)<q.range,'Failed path to '+q.id+' in '+p.zone+' at '+p.x+', '+p.z)
 }
 function visit(id,action='bell'){
  const q=points(snapshot(w,p.id)).find(q=>q.action===action&&q.id===id)
  walk(q)
  act(action,id)
 }
 function champion(){
  const m=w.enemies.find(m=>m.zone===p.zone&&m.elite)
  assert.ok(m)
  for(let i=0;i<24&&m.hp>0;i++){
   if(p.hp<p.maxHp*.45)act('potion')
   if(dist(m,p)>5)walk({...m,range:2})
   assert.equal(p.zone,m.zone)
   act('skill')
   wait(9)
  }
  assert.equal(m.hp,0,m.skin)
 }
 return {w,p,act,visit,walk,wait,champion}
}

test('A crew with cleared sea lanes can sail north, solve the bells, rescue Iona, walk down and relaunch',()=>{
 const catalog=Object.fromEntries(patrols.map(a=>['corsair:'+a.id,true]))
 const {w,p,visit,act,walk,champion}=crew({catalog})
 walk({x:0,z:22,range:3})
 for(const port of [...Object.keys(bellPorts),...Object.keys(bellRooms)]){
  act('ferry','dock',port)
  assert.ok(!p.travel)
 }
 act('boat','dock')
 assert.equal(p.zone,'sea')
 visit('bellspire','land')
 assert.equal(p.zone,'bellspire')
 const bystander=join(w,2)
 act('bell','gate')
 assert.equal(p.zone,'bellspire')
 visit('warden')
 visit('gate')
 assert.equal(p.zone,'gearhall')
 act('ferry','dock','harbor')
 assert.ok(!p.travel)
 act('boat','dock')
 assert.equal(p.zone,'gearhall')
 visit('stairs')
 assert.equal(p.zone,'gearhall')
 visit('noon')
 assert.equal(bellStage(p),0)
 for(const id of ['dawn','noon','dusk'])visit(id)
 assert.equal(bellStage(p),3)
 assert.equal(bellStage(bystander),0)
 visit('stairs')
 assert.equal(p.zone,'belfry')
 act('bell','iona')
 assert.equal(rescued(p),false)
 champion()
 assert.equal(bellCast(p).length,1)
 visit('iona')
 assert.ok(rescued(p))
 assert.equal(bellCast(p).length,0)
 assert.ok(!points(snapshot(w,p.id)).some(q=>q.id==='iona'))
 assert.ok(!rescued(bystander))
 const before=p.inv.crystal
 act('bell','iona')
 assert.equal(p.inv.crystal,before)
 assert.ok(rescued(crew(persist(p)).p))
 visit('return')
 assert.equal(p.zone,'gearhall')
 visit('return')
 assert.equal(p.zone,'bellspire')
 walk({x:0,z:22,range:3})
 act('boat','dock')
 assert.equal(p.zone,'sea')
})
test('Resource cooldowns survive relog, personal elite drops and beacon rewards cannot be doubled',()=>{
 let saved={catalog:{'bell:rescue':true}}
 for(const [zone,id,key] of [['glassfin','vein','ore'],['wicklight','wood','timber']]){
  const {p,visit,act,champion}=crew({...saved,zone,x:0,z:18.5,mode:'fight'})
  const n=p.inv[key]||0
  act('bell',id)
  assert.equal(p.inv[key]||0,n)
  visit(id)
  assert.ok(p.inv[key]>n)
  const a=crew({...persist(p),zone,x:0,z:18})
  a.visit(id)
  assert.equal(a.p.inv[key],p.inv[key])
  champion()
  saved=persist(p)
 }
 const {p,visit,act}=crew({...saved,zone:'bellspire',x:0,z:18})
 assert.equal(bellLenses(p),2)
 const before=p.inv.crystal
 visit('warden')
 act('bell','warden')
 assert.equal(p.inv.crystal,before+28)
 assert.ok(p.inv.prismglass>=3)
})
test('Hall walls bound movement, ranged attacks and lock-on, including straight shots',()=>{
 const {w,p,act}=crew({zone:'gearhall',x:0,z:18})
 const guard=w.enemies.find(m=>m.zone==='gearhall')
 Object.assign(p,{x:9,z:6,mode:'fight',auto:false})
 Object.assign(guard,{x:9,z:2})
 assert.equal(bellSight(p,guard),false)
 assert.equal(bellSight(guard,p),false)
 assert.equal(bellSight(p,{x:10,z:2}),false)
 assert.equal(bellSight(p,{x:10,z:6}),true)
 act('lock',guard.id)
 assert.equal(p.target,null)
 assert.equal(valid(p.zone,9,4),false)
 assert.equal(valid(p.zone,0,21),false)
 assert.ok(valid(p.zone,0,18))
})
test('Castle lights, opening ward, coast silhouettes and champion rigs are bounded at phone and desktop detail',()=>{
 const {w,p}=crew(),cam=new PerspectiveCamera(),sky=new Sky(new Scene())
 function verify(scene){
  scene.updateMatrixWorld(true)
  let triangles=0
  scene.traverse(o=>{
   assert.ok(o.matrixWorld.elements.every(Number.isFinite))
   if(!o.isMesh)return
   triangles+=o.geometry.attributes.position.count/3
   for(const a of Object.values(o.geometry.attributes))assert.ok(a.array.every(Number.isFinite),o.name)
  })
  assert.ok(triangles>50&&triangles<51000,scene.name+' '+triangles)
 }
 for(const id of [...Object.keys(bellPorts),...Object.keys(bellRooms)]){
  sky.set(id)
  sky.update({self:{...p,zone:id},hour:22,weather:'Snow'},61,.7,cam)
  assert.ok(Number.isFinite(sky.scene.fog.density))
  for(const q of [.38,.95]){
   const ws=workspace(id)
   ws.quality=q;ws.b.simple=q<.64
   bellScene(ws)
   const root=ws.finalize()
   root.userData.update(28,.03,p,cam,q)
   if(id==='belfry'){
    const cage=root.getObjectByName('Frozen minute')
    assert.ok(cage.visible)
    const free={...p,catalog:{'bell:rescue':true}}
    const hand=root.getObjectByName('Last hour'),burst=root.getObjectByName('Midnight burst')
    assert.ok(hand.rotation.z>0&&!burst.visible)
    root.userData.update(31,.03,free,cam,q)
    assert.ok(!cage.visible)
    root.userData.update(32,.03,free,cam,q)
    assert.ok(burst.visible)
    assert.equal(hand.rotation.z,0)
    root.userData.update(35,.03,free,cam,q)
    assert.ok(!burst.visible)
   }
   verify(root)
  }
  if(bellPorts[id]){
   const ws=workspace('sea')
   bellHorizon(ws,islands.find(q=>q.id===id));verify(ws.finalize())
  }
  const m=w.enemies.find(m=>m.zone===id&&m.elite)
  if(m){
   const model=creature(m.kind,m.skin)
   model.userData.update({...m,state:'windup'},.05)
   verify(model)
   model.userData.dispose()
  }
 }
 sky.vault.dispose()
})

test('The west stair preserves evidence, locks pressure only at six and lets the same crew change course without farming the reward',()=>{
 const {w,p,visit,act,champion}=crew({zone:'gearhall',x:0,z:18,mode:'fight',catalog:{'bell:rescue':true}})
 const other=join(w,2)
 act('bell','weststair')
 assert.equal(p.zone,'gearhall')
 visit('weststair')
 assert.equal(p.zone,'registry')
 visit('engine')
 assert.equal(p.zone,'registry')
 visit('plate')
 visit('print')
 assert.ok(!p.catalog['bell:print'])
 visit('chit')
 visit('print')
 assert.ok(crew(persist(p)).p.catalog['bell:print'])
 visit('engine')
 assert.equal(p.zone,'tideworks')
 visit('middle')
 visit('west')
 visit('east')
 visit('balance')
 assert.ok(!p.catalog['bell:balance'])
 visit('crown')
 assert.equal(p.zone,'tideworks')
 champion()
 assert.equal(p.catalog['bell:spindle'],true)
 visit('balance')
 assert.ok(!p.catalog['bell:balance'])
 visit('middle')
 visit('balance')
 assert.equal(p.catalog['bell:balance'],true)
 visit('middle')
 assert.equal(p.catalog['bell:middle'],false)
 visit('crown')
 assert.equal(p.zone,'lanterncrown')
 const before=p.inv.crystal
 act('bell','homes')
 assert.ok(!p.catalog['bell:route'])
 visit('brief')
 visit('homes')
 assert.equal(p.catalog['bell:route'],'homes')
 visit('pilots')
 assert.equal(p.catalog['bell:route'],'pilots')
 assert.equal(p.inv.crystal,before+36)
 assert.ok(!other.catalog['bell:paid']&&!other.catalog['bell:print'])
 const again=crew({...persist(p),zone:'lanterncrown',x:0,z:18})
 assert.equal(again.p.catalog['bell:route'],'pilots')
 again.visit('homes')
 assert.equal(again.p.inv.crystal,before+36)
 again.visit('shortcut')
 assert.equal(again.p.zone,'bellspire')
 visit('return')
 assert.equal(p.zone,'tideworks')
 visit('return')
 assert.equal(p.zone,'registry')
 visit('return')
 assert.equal(p.zone,'gearhall')
 visit('return')
 assert.equal(p.zone,'bellspire')
})
test('The crown cannot bypass the rescue and the relay follows the local save on a shared deck',()=>{
 const {p,visit}=crew({zone:'lanterncrown',x:0,z:18,catalog:{'bell:print':true,'bell:balance':true}})
 visit('pilots')
 assert.ok(!p.catalog['bell:paid']&&!p.catalog['bell:route'])
 const ws=workspace('lanterncrown')
 bellScene(ws)
 const root=ws.finalize(),beam=root.getObjectByName('Pilot lamp')
 function show(route){
  p.catalog['bell:route']=route
  root.userData.update(4,.03,p,new PerspectiveCamera(),1)
 }
 show(null)
 assert.ok(!beam.visible)
 show('homes')
 assert.ok(beam.visible&&beam.scale.x<.4)
 assert.ok(root.getObjectByName('Relay · homes').visible)
 show('pilots')
 assert.equal(beam.scale.x,1)
 assert.ok(!root.getObjectByName('Relay · homes').visible)
})

const courtSave=route=>({zone:'gearhall',mode:'fight',x:0,z:18,catalog:{
 'bell:rescue':true,'bell:balance':true,'bell:print':true,'bell:route':route,'bell:paid':true
}})
test('The east gate requires a rescue, a copied record, a balanced engine and a real beam setting',()=>{
 for(const key of ['rescue','balance','print','route']){
  const saved=courtSave('pilots')
  delete saved.catalog['bell:'+key]
  const {p,visit}=crew(saved)
  visit('eastgate')
  assert.equal(p.zone,'gearhall')
  assert.equal(courtOpen(p),false)
 }
 const {p,visit}=crew({...courtSave('mist'),zone:'lanterncrown'})
 visit('eastgate')
 assert.equal(p.zone,'lanterncrown')
 visit('pilots')
 visit('eastgate')
 assert.equal(p.zone,'hourcourt')
 visit('boatdial')
 assert.ok(!paired(p),'the correct dial still needs the seal')
})

for(const route of ['homes','pilots'])test('Court of Hours · '+route+' first, Iona takes the other dial and both watches go home',()=>{
 const saved=courtSave(route),west=route==='homes'
 if(west)saved.catalog['iona:stance']='rest'
 const {p,w,visit,act,champion}=crew(saved)
 const witness=join(w,2,{...saved,zone:'hourcourt'})
 assert.ok(courtOpen(p))
 act('bell','eastgate')
 assert.equal(p.zone,'gearhall','no remote shortcuts')
 visit('eastgate')
 assert.equal(p.zone,'lanterncrown')
 visit('eastgate')
 assert.equal(p.zone,'hourcourt')
 assert.equal(valid(p.zone,p.x,p.z),true)
 const before=p.inv.crystal,glass=p.inv.prismglass||0
 champion()
 assert.equal(p.catalog['bell:seal'],true)
 assert.equal(p.inv.crystal,before+17) // 12 for the seal plus the usual five for a wisp
 assert.ok(!witness.catalog['bell:seal'])
 assert.equal(bellCast(p).length,west?1:0)
 if(west)assert.equal(bellCast(p)[0].x,12)
 visit('throne')
 assert.equal(restored(p),false)
 visit(west?'boatdial':'housedial')
 assert.equal(paired(p),false)
 assert.match(bellHint(p),west?/west dial/:/east dial/)
 visit(west?'housedial':'boatdial')
 assert.equal(paired(p),true)
 assert.equal(p.catalog['bell:paired'],route)
 const links=w.events.filter(e=>e.type==='iona'&&e.kind==='link')
 assert.equal(links.length,west?0:1)
 if(!west){
  assert.equal(links[0].to,p.id)
  assert.equal(links[0].x,-12)
 }
 act('bell','throne')
 assert.equal(restored(p),false,'the throne still requires a walk')
 visit('throne')
 assert.equal(restored(p),true)
 assert.equal(bellCast(p).length,0)
 assert.equal(p.inv.crystal,before+81)
 assert.equal(p.inv.prismglass,glass+4)
 assert.equal(restored(witness),false)
 act('bell','throne')
 assert.equal(p.inv.crystal,before+81)
 assert.ok(w.events.some(e=>e.to===p.id&&(west?/steps dry first/:/boats land first/).test(e.msg)))
 visit('return')
 assert.equal(p.zone,'lanterncrown')
 visit(west?'pilots':'homes')
 assert.equal(p.catalog['bell:paired'],route,'changing watch does not rewrite the first rescue')
 visit('shortcut')
 assert.equal(p.zone,'bellspire')
 visit('warden')
 assert.ok(w.events.some(e=>e.to===p.id&&(west?/Mum lit/:/pilot brought Mum/).test(e.msg)))
 const again=crew({...persist(p),zone:'hourcourt',x:0,z:18,auto:false})
 assert.ok(restored(again.p))
 if(west)assert.equal(again.p.catalog['iona:stance'],'rest')
 again.visit('throne')
 assert.equal(again.p.inv.crystal,p.inv.crystal)
 assert.equal(again.p.inv.prismglass,glass+4)
})

test('The Collector alternates three marked attacks, adding a delayed ring below half health',()=>{
 const self={x:2,z:0},m={skin:'collector',maxHp:100}
 for(const hp of [83,50]){
  for(const k of [0,1,2]){
   const warnings=[],wrap=type=>(...args)=>warnings.push({type,args})
   m.hp=hp
   assert.equal(bellStrike(m,self,k,{t:1,ring:wrap('ring'),lane:wrap('lane'),fan:wrap('fan')}),true)
   assert.equal(warnings[0].type,['lane','fan','ring'][k])
   assert.equal(warnings.length,hp===50?2:1)
   if(hp===50){
    assert.equal(warnings[1].type,'ring')
    assert.ok(warnings[1].args[4]>1.5)
   }
  }
 }
})

test('Linked court clocks, throne rays, lifted portcullis and permanent full beam follow each save',()=>{
 const p=courtSave('homes')
 p.catalog['bell:seal']=true
 const scene=id=>{
  const w=workspace(id)
  bellScene(w)
  return w.finalize()
 }
 const hall=scene('gearhall'),crown=scene('lanterncrown'),court=scene('hourcourt')
 const update=(root,player)=>root.userData.update(12,.03,player,new PerspectiveCamera())
 const visible=(root,name)=>root.getObjectByName(name).visible
 update(hall,{})
 assert.equal(visible(hall,'East portcullis'),true)
 update(hall,p)
 assert.equal(visible(hall,'East portcullis'),false)
 update(court,p)
 assert.equal(visible(court,'House clock · linked'),true)
 assert.equal(visible(court,'Pilot clock · linked'),false)
 assert.equal(visible(court,'The thirteenth hour'),false)
 p.catalog['bell:paired']='homes'
 update(court,p)
 assert.equal(visible(court,'Pilot clock · linked'),true)
 update(crown,p)
 assert.ok(crown.getObjectByName('Pilot lamp').scale.x<.4)
 p.catalog['bell:finale']=true
 update(court,p)
 update(crown,p)
 assert.equal(visible(court,'The thirteenth hour'),true)
 assert.equal(crown.getObjectByName('Pilot lamp').scale.x,1)
})

test('A level-one Knight sails, recruits, restores both clocks and relaunches with no intermediate save edits',()=>{
 const catalog=Object.fromEntries(patrols.map(a=>['corsair:'+a.id,true]))
 const {w,p,visit,act,walk,champion}=crew({catalog,job:'Knight'})
 walk({x:0,z:22,range:3})
 act('boat','dock')
 visit('bellspire','land')
 for(const id of ['warden','gate','dawn','noon','dusk','stairs'])visit(id)
 champion()
 for(const id of ['iona','return','weststair','chit','plate','print','engine','west','east'])visit(id)
 champion()
 for(const id of ['balance','crown','homes','eastgate'])visit(id)
 champion()
 assert.ok(w.events.some(e=>e.type==='iona'&&e.kind==='bolt'&&e.zone==='hourcourt'&&e.to===p.id))
 for(const id of ['housedial','throne','return','shortcut','warden'])visit(id)
 walk({x:0,z:22,range:3})
 act('boat','dock')
 assert.equal(p.zone,'sea')
 const reload=crew(persist(p)).p
 assert.ok(rescued(reload)&&restored(reload))
})
