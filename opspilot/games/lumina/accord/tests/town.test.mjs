import {test} from 'node:test'
import assert from 'node:assert/strict'
import {initTown,tickTown,townAct,townOptions,journal,quests,dialogue,progress,crops,
  produceIcon,npcList,lore,items,recipes,questTarget} from '../src/town.js'
import {valid,createWorld,join,command,tick,persist,points} from '../src/sim.js'

function setup(){
  const p=initTown({zone:'harbor',mode:'farm'})
  const ctx={time:0,weather:'Clear',hour:9}
  function wait(t){ctx.time+=t;tickTown(p,t,ctx)}
  function use(action,item,id){
    const opts=townOptions(p,{action,id},ctx)
    const opt=opts.find(o=>o.item===item)
    assert.ok(opt&&!opt.disabled,[action,item,id,opt?.detail].join(' '))
    assert.equal(typeof opt.run,'undefined')
    return townAct(p,{action,id,item},ctx)
  }
  function reject(action,item,id){
    const before=structuredClone(p)
    townAct(p,{action,item,id,cost:-99999,qty:1000000},ctx)
    assert.deepEqual(p,before)
  }
  function plant(id,bed=0){
    if(!p.inv[id+'Seed'])use('market','seed:'+id)
    use('plot',id,bed)
  }
  return {p,ctx,wait,use,reject,plant}
}

test('24 Honeybell crops keep their art. Weather accelerates growth, forging and gathering validate costs and cooldowns',()=>{
  const {p,ctx,wait,use,reject,plant}=setup()
  assert.equal(Object.keys(crops).length,24)
  for(const id of Object.keys(crops)){
    assert.match(produceIcon(id),/^<svg/)
    assert.match(produceIcon(id+'Seed'),/^<svg/)
  }
  reject('plot','turnip',12)
  reject('plot','carrot',-1)
  reject('plot','__proto__',0)
  reject('talk','quest:moon','clove')
  use('talk','quest:moon','mira')
  assert.equal(p.claims.moon,undefined)
  assert.equal(p.inv.crystal,20)
  reject('craft','lunar')
  reject('market','seed:snowdrop')
  reject('market','sell:crystal')
  plant('turnip')
  reject('plot','turnip',0)
  reject('plot','harvest',0)
  ctx.weather='Snow'
  wait(7)
  assert.equal(p.plots[0].ready,true)
  use('plot','harvest',0)
  reject('plot','harvest',0)
  use('gather','gather','wild')
  reject('gather','gather','wild')
  use('craft','potion')
  assert.equal(p.inv.potion,4)
  assert.equal(journal(p)[0].ready,true)
  use('talk','quest:moon','mira')
  reject('talk','quest:moon','mira')
  assert.equal(journal(p)[0].done,true)
  assert.equal(p.inv.crystal,28)
})

test('Fishing checks bite timing, expiry, casts on travel and a repeatable zero-funds safety net',()=>{
  const {p,wait,use,reject}=setup()
  p.inv.crystal=0
  p.inv.turnipSeed=0
  use('market','seed:turnip')
  assert.equal(p.inv.turnipSeed,1)
  reject('market','seed:turnip')
  reject('fish','reel','pond')
  use('fish','cast','pond')
  reject('fish','reel','pond')
  wait(2)
  use('fish','reel','pond')
  reject('fish','reel','pond')
  use('fish','cast','pond')
  wait(9)
  reject('fish','reel','pond')
  use('fish','cast','pond')
  p.zone='frost'
  wait(.02)
  assert.equal(p.fishing,null)
  assert.equal(p.inv.fish,1)
})

test('Villagers walk clear paths across a day and react to conversation, weather, posture and a first trophy',()=>{
  const {p,ctx,use}=setup()
  for(let t=0;t<960;t+=.3){
    const npcs=npcList({time:t,hour:(9+t/40)%24})
    assert.equal(npcs.length,9)
    for(const npc of npcs)assert.ok(valid('harbor',npc.x,npc.z),npc.id)
  }
  const read=()=>dialogue(p,'mira',ctx)
  const replies=[read()]
  use('talk','story','mira')
  replies.push(read())
  ctx.weather='Rain'
  replies.push(read())
  p.mode='fight'
  replies.push(read())
  progress(p,'kill','wyvern')
  replies.push(read())
  p.mode='farm';ctx.weather='Clear';ctx.hour=22
  replies.push(read())
  assert.equal(new Set(replies).size,replies.length)
  assert.equal(p.bosses.wyvern,1)
})

test('Every quest can be earned from a fresh inventory using legitimate actions and combat, travel and room events',()=>{
  const {p,ctx,wait,use,reject,plant}=setup()
  assert.equal(lore.factions.length,4)
  assert.equal(quests.length,30)
  assert.equal(new Set(quests.map(q=>q.id)).size,quests.length)
  assert.equal(new Set(quests.map(q=>q.faction)).size,4)
  for(const q of quests){
    assert.ok(q.steps.length>=2)
    for(const id of Object.keys(q.reward))assert.ok(items[id])
  }

  // Feed in the events the combat and ferry systems produce. No money,
  // ingredients, ready flags or quest counters are assigned by the test.
  for(const id of ['forge','inn','market','manor','library','chalet','home'])progress(p,'enter',id)
  for(const id of ['ember','caldera','frost','harbor'])progress(p,'sail',id)
  for(const id of ['barrel','barrel','keg'])progress(p,'explode',id)
  for(const id of ['brawler','archer','sapper','wolf','wisp','colossus','wyvern','breaker','yule'])progress(p,'kill',id)
  const claim=()=>{
    for(const q of journal(p).filter(q=>q.ready)){
      use('talk','quest:'+q.id,q.npc)
      reject('talk','quest:'+q.id,q.npc)
    }
  }
  for(let i=0;i<9;i++){
    for(const id of ['ore','fir','wild','orchard'])use('gather','gather',id)
    use('fish','cast','pond');wait(4);use('fish','reel','pond')
    wait(9)
  }
  claim()
  use('market','sell:apple')
  const plan=['turnip','turnip','turnip','turnip','turnip','carrot','carrot','pea','tomato','sunflower','lily','orchid','starfruit','snowdrop','berry','turnip']
  for(const id of plan){
    plant(id)
    use('gather','gather','well')
    wait(28)
    use('plot','harvest',0)
  }
  for(const id of ['pipkin','ivo','lark'])use('talk','gift',id)
  claim()
  use('craft','potion')
  for(const r of recipes){
    use('craft',r.id)
    if(['lantern','chimes','sprig','garland'].includes(r.id))use('decorate',r.id,'inside')
    claim()
  }
  assert.equal(p.town,3)
  assert.equal(p.gear,3)
  assert.equal(p.buff,240)
  assert.equal(p.outfit,'winter')
  assert.deepEqual(journal(p).filter(q=>!q.done).map(q=>[q.id,q.detail]),[])
  assert.ok(Object.values(p.inv).every(n=>Number.isSafeInteger(n)&&n>=0))
  const restored=initTown(JSON.parse(JSON.stringify(p)))
  assert.deepEqual(journal(restored),journal(p))
  assert.deepEqual(restored.inv,p.inv)
  wait(241)
  assert.equal(p.buff,0)
})

test('The shared simulator validates proximity and persists completed crops and progress',()=>{
  const w=createWorld(),p=join(w,'farmer')
  const act=(action,id,item)=>{
    command(w,p.id,{type:'act',action,id,item})
    tick(w,.1)
  }
  act('plot',0,'turnip')
  assert.equal(p.inv.turnipSeed,5)
  p.x=-11.5;p.z=-4
  act('plot',0,'turnip')
  act('plot',0,'water')
  act('mode')
  for(let i=0;i<76;i++)tick(w,.1)
  act('mode')
  act('plot',0,'harvest')
  assert.equal(p.inv.turnip,2)
  const p2=join(createWorld(),'farmer',persist(p))
  assert.equal(p2.inv.turnipSeed,4)
  assert.equal(journal(p2)[0].ready,true)
})

test('All nine conversations branch, remember one answer and grant one gift',()=>{
  for(const who of npcList({})){
    const {p,ctx,use,reject}=setup()
    reject('talk','answer:0',who.id)
    use('talk','decision',who.id)
    assert.equal(townOptions(p,{action:'talk',id:who.id},ctx).filter(x=>x.item.startsWith('answer:')).length,2)
    const spoken=use('talk','answer:1',who.id)
    assert.equal(p.answers[who.id],1)
    assert.equal(p.bonds[who.id],1)
    reject('talk','answer:0',who.id)
    reject('talk','answer:1',who.id)
    use('talk','greet',who.id)
    assert.equal(use('talk','remember',who.id),spoken)
    assert.ok(Object.keys(p.inv).every(k=>Object.hasOwn(items,k)))
  }
})

test('Quest navigation routes to each step, a missing ingredient, the ferry and back to turn in',()=>{
  const {p,ctx,use,plant,wait}=setup()
  assert.equal(questTarget(p,'moon').item,'turnip')
  plant('turnip',7)
  assert.equal(questTarget(p,'moon').id,7)
  wait(13)
  assert.equal(questTarget(p,'moon').label,'Harvest Pearl turnip')
  use('plot','harvest',7)
  assert.equal(questTarget(p,'moon').id,'mira')
  use('talk','quest:moon','mira')
  assert.equal(questTarget(p,'moon'),null)
  assert.equal(questTarget(p,'crew').id,'wild')
  use('gather','gather','wild')
  assert.equal(questTarget(p,'crew').id,'forge')
  use('craft','potion')
  assert.equal(questTarget(p,'crew').item,'ember')
  for(const zone of ['harbor','ember','caldera','frost','home','market','forge']){
    for(const q of quests){
      const pp=initTown({zone})
      for(const step of q.steps){
        const spot=questTarget(pp,q.id,ctx)
        assert.equal(spot.zone,zone)
        assert.ok(Number.isFinite(spot.x+spot.z),q.id+' '+step.event)
        pp.counts[step.event]=step.goal
      }
      assert.ok(questTarget(pp,q.id,ctx))
    }
  }
})

// Replay only the suggested action at each stop. Travel, room entry and
// successful combat are represented by the same events the simulation emits.
test('All 30 journal entries are completable in order following only their suggested waypoints',()=>{
  const p=initTown({zone:'harbor',mode:'farm',x:0,z:0}), w=createWorld()
  const ctx={time:0,weather:'Clear',hour:9,self:p,enemies:w.enemies,props:w.props}
  function wait(t){ctx.time+=t;tickTown(p,t,ctx)}

  for(const q of quests){
    const log=[]
    let attempts=0
    for(let target=questTarget(p,q.id,ctx);target;target=questTarget(p,q.id,ctx)){
      const {zone,action,id,item,label}=target
      p.x=target.x;p.z=target.z
      log.push([zone,action,id,item,label])
      assert.ok(++attempts<=80,q.id+' blocked at '+JSON.stringify(log.slice(-3)))

      if(action==='attack'){
        const enemy=w.enemies.find(m=>m.id===id)
        if(enemy)progress(p,'kill',enemy.kind)
        else progress(p,'explode',w.props.find(a=>a.id===id).kind)
        continue
      }
      const spot=points(ctx).find(a=>a.id===id&&a.action===action)
      assert.ok(spot, JSON.stringify(target))
      if(action==='enter'){p.zone=id;progress(p,'enter',id);continue}
      if(action==='exit'){p.zone='harbor';continue}
      if(action==='ferry'){p.zone=item;progress(p,'sail',item);continue}
      const rows=townOptions(p,{action,id},ctx)
      const row=rows.find(r=>!r.disabled&&(item===undefined||r.item===item))
      if(!row){
        wait(action==='fish'?1:4)
        continue
      }
      townAct(p,row,ctx)
      wait(.15)
    }
  }
  assert.ok(journal(p).every(row=>row.done))
})
