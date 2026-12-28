import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createWorld,join,tick,command,persist,dist,snapshot} from '../src/sim.js'
import {tuning} from '../src/voyage.js'
import {bounds,islands,ports,seaPath,whirlpools,hotspots,lanterns,seaSurveys,isOpenSea} from '../src/sea.js'
import {outerPorts} from '../src/passages.js'
import {seaPoints} from '../src/riding.js'
import {patrols,salvage} from '../src/corsairs.js'
import {boostHint} from '../src/helm.js'
import {seaSelection} from '../src/cartography.js'
import {drift} from '../src/drift.js'
import {workspace} from '../src/models/compiler.js'
import {blackwake} from '../src/models/blackwake.js'
import {challenges,handleChallenge} from '../src/challenges.js'
import {intent} from '../backend/protocol.mjs'

test('The same host throttle works across tick rates, with no redline flicker or saved impulses',()=>{
 for(const rate of [20,30,60]){
  const w=createWorld(),p=join(w,7,{zone:'sea',x:-270,z:0})
  const run=(seconds,dx,sprint)=>{
   for(let i=0;i<seconds*rate;i++){
    if(i%5===0)command(w,p.id,intent({type:'move',dx,dz:0,sprint,boost:999}))
    tick(w,1/rate)
   }
  }
  run(1,1,false)
  assert.ok(Math.abs(p.x+255)<1e-6)
  run(1,1,true)
  assert.ok(p.boosting&&Math.abs(p.x+230)<1e-6)
  assert.match(boostHint(p),/75%/)
  const before=persist(p)
  assert.ok(!('boosting' in before)&&!('boost' in before))
  run(3,1,true)
  assert.ok(Math.abs(p.x+155)<1e-6)
  run(1,1,true)
  assert.equal(p.boosting,false)
  assert.match(boostHint(p),/Ease off/)
  assert.ok(Math.abs(p.x+140)<1e-6)
  run(4,0,false)
  assert.ok(Math.abs(p.boost-2)<1e-6)
  run(4,-1,false)
  assert.ok(Math.abs(p.boost-4)<1e-6)
  p.surge=3
  run(1,-1,true)
  assert.ok(Math.abs(p.x+229)<1e-6)
  assert.match(boostHint(p),/Tailwind/)
  run(3,-1,true)
  assert.ok(isOpenSea(p.x,p.z)&&p.x<bounds.left+1)
  const restored=join(createWorld(),91,persist(p))
  assert.equal(restored.boost,tuning.sailing.duration)
  assert.equal(restored.boosting,false)
  assert.equal(restored.zone,'sea')
 }
})

test('Charges cannot affect a match or cross a pier at top speed',()=>{
 const w=createWorld(),p=join(w,1,{zone:'sea',x:0,z:15})
 const pilot=(dx,dz,n)=>{
  command(w,1,intent({type:'move',dx,dz,sprint:true}))
  for(let j=0;j<n;j++)tick(w,1/30)
 }
 pilot(0,1,15)
 assert.ok(p.z>22&&p.z<23.4)
 assert.ok(isOpenSea(p.x,p.z))
 assert.ok(p.boosting)
 command(w,1,{type:'act',action:'duel',item:'train'})
 assert.ok(p.duel.naval)
 assert.equal(p.boosting,false)
 const reserve=p.boost
 for(let j=0;j<76;j++)tick(w,1/30)
 const start=p.x
 pilot(-1,0,9)
 assert.ok(Math.abs(p.x-start+3)<1e-6)
 assert.equal(p.boost,reserve)
})

test('Each interception has open sea around it, an independent helm target, a warning and a personal outcome',()=>{
 const w=createWorld(),p=join(w,9,{zone:'sea',x:0,z:18})
 const routes=[]
 const ui={p,s:snapshot(w,p.id),game:{go:(q,activate)=>routes.push([q,activate])}}
 const html=challenges(ui)
 assert.equal(patrols.length,9)
 assert.equal(new Set(patrols.map(q=>q.captain)).size,9)
 for(const lane of patrols){
  assert.ok(isOpenSea(lane.x,lane.z,lane.r))
  for(const q of [...ports,...outerPorts,...lanterns,...hotspots,...whirlpools,...drift,...seaSurveys])
   assert.ok(dist(q,lane)>lane.r+(q.radius||q.range||3),lane.name+' near '+(q.name||q.id))
  assert.ok(html.includes('data-go="intercept-'+lane.id+'"'))
  assert.ok(handleChallenge(ui,'intercept-'+lane.id))
  const [target,auto]=routes.at(-1)
  assert.ok(!auto&&target.intercept===lane.name)
  assert.deepEqual(seaPath(p,target).at(-1),{x:lane.x,z:lane.z})
  assert.ok(boostHint({...p,x:lane.x,z:lane.z+lane.r+9}).startsWith(lane.captain))
 }
 const [a,b]=patrols
 const initial=p.inv.scrap||0
 salvage(w,p,a)
 assert.equal(p.inv.scrap,initial+2)
 p.catalog['case:finch']=true
 assert.match(salvage(w,p,b),/Pilot’s Hook/)
 assert.equal(p.inv.scrap,initial+6)
 const next=join(createWorld(),10,persist(p))
 assert.equal(salvage(w,next,b),undefined)
 assert.equal(next.inv.scrap,initial+6)
 const ledger=challenges({...ui,p:next})
 assert.ok(ledger.includes(a.record)&&ledger.includes(b.record))
 assert.ok(!ledger.includes('data-go="intercept-'+a.id+'"'))
})

test('Wider chart preserves all touch targets, landmarks, crossing colors and navigation corridors',()=>{
 const width=bounds.right-bounds.left,height=bounds.bottom-bounds.top
 assert.ok(width*height>=4*252*284)
 const unit=Math.min(438/width,358/height)
 const targets=[...seaPoints(),...outerPorts,...seaSurveys]
 const distanceToCoast=(a,b)=>dist(a,b)-a.r-b.r
 for(const island of islands){
  for(const other of islands)if(other!==island)assert.ok(distanceToCoast(other,island)>20)
 }
 for(const size of [246,337,480,620]){
  const pick=q=>seaSelection(q,targets,{catalog:{}},size,unit)
  for(const q of [...targets,...lanterns])assert.equal(pick(q),q)
  for(const d of drift)assert.equal(pick(d).id,d.id)
  for(const a of patrols)assert.equal(pick(a).intercept,a.name)
  for(const port of ports){
   const i=islands.find(i=>i.id===port.id)
   assert.equal(pick(i).id,port.id)
   assert.equal(pick(i).action,'land')
  }
 }
})

test('Station signal geometry is pooled and each traveler sees only uncleared warnings',()=>{
 const w=workspace('sea')
 blackwake(w)
 const scene=w.finalize(),p={x:0,z:0,catalog:{}}
 const get=(q,part)=>scene.getObjectByName(q.name+' · '+part)
 for(const q of patrols){
  Object.assign(p,{x:q.x,z:q.z+q.r+9})
  scene.userData.update(6,.03,p)
  const mast=get(q,'pennant'),rim=get(q,'boundary')
  assert.ok(mast.visible&&rim.visible)
  assert.equal(mast.geometry,get(patrols[0],'pennant').geometry)
  assert.ok(mast.geometry.attributes.position.array.every(Number.isFinite))
  assert.equal(rim.scale.x,q.r)
  p.catalog['corsair:'+q.id]=true
  scene.userData.update(7,.03,p)
  assert.ok(!mast.visible&&!rim.visible)
 }
 for(const g of new Set(scene.children.map(m=>m.geometry)))g.dispose()
 for(const m of new Set(scene.children.map(m=>m.material)))m.dispose()
})
