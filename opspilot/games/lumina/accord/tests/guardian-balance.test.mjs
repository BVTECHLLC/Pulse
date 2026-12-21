import test from 'node:test'
import assert from 'node:assert/strict'
import {arenaAct,tickArena} from '../src/arena.js'
import {battleFittings} from '../src/duels.js'
import {initCombat,spawnDepth,abilities,bossKinds,initFighter,tickCombat,combatAct} from '../src/combat.js'
import {guardianBook,bounty,bountyXP,bonusCrystals,crestChance,guarantee,patrolXP} from '../src/guardian-book.js'
import {fieldGuide} from '../src/guardian-panel.js'
import {lodgeView} from '../src/willow.js'
import {wards,items} from '../src/town.js'
import {createWorld,jobs,join,persist,command} from '../src/sim.js'
import {victory} from '../src/rewards.js'
import {tuning} from '../src/voyage.js'
import {depthPlan} from '../src/depth-plan.js'
import {shoreBook,shoreVictory,projectHunts} from '../../vale/shoreBook.js'
import {types} from '../../vale/luminaConfig.js'

test('Every guardian has a unique trophy and crest, with visible accurate odds and an upper bound on misses',()=>{
 const kinds=[...bossKinds,...Object.keys(shoreBook)]
 assert.deepEqual(Object.keys(guardianBook).sort(),kinds.sort())
 for(const field of ['trophy','rare','lore','chance'])assert.equal(new Set(kinds.map(k=>guardianBook[k][field])).size,16)
 const old=join(createWorld(),1,{counts:{'kill:briar':5},inv:{crystal:33},bosses:{yule:2}})
 assert.deepEqual(lodgeView(old).trophies.sort(),['briar','yule'])
 assert.equal(old.inv.crystal,33)
 assert.equal(old.xp,0)
 const html=fieldGuide(old,true,()=>''),solo=fieldGuide(old,false,()=>'')
 assert.doesNotMatch(html,/undefined|NaN/)
 for(const kind of kinds){
  const d=guardianBook[kind],n=guarantee(d.chance)
  assert.ok(html.includes(d.trophy)&&html.includes(d.rare)&&html.includes(d.chance+'%'))
  assert.equal(solo.includes(d.trophy),!d.shores)
  const key='crest_'+kind
  assert.ok(items[key].name.includes(d.rare))
  const p={xp:0,inv:{},bosses:{},tasks:{}}
  if(d.shores){
   assert.equal(types[kind].xp,d.xp)
   assert.equal(types[kind].gold,d.gold)
   for(let i=1;i<=n;i++){
    shoreVictory(p,kind,99)
    projectHunts(p,p)
    assert.equal(p.bosses[kind],i)
    assert.equal(!!p.inv[key],i===n)
   }
   shoreVictory(p,kind,99)
   assert.equal(p[d.resource],1)
  }else{
   assert.ok(wards[kind].crystal>0)
   for(let i=1;i<=n;i++){
    p.bosses[kind]=i
    const drop=bounty(p,kind,1,()=>.999)
    assert.equal(drop.trophy,i===1?d.trophy:undefined)
    assert.equal(!!p.inv[key],i===n)
   }
   assert.equal(p.xp,d.xp*n)
   assert.equal(bounty(p,kind,1).extra,true)
   for(let tier=1;tier<=5;tier++){
    let success=0
    for(let roll=0;roll<100;roll++){
     const hero={xp:0,inv:{},bosses:{[kind]:1}}
     bounty(hero,kind,tier,()=>(roll+.5)/100)
     if(hero.inv[key])success++
    }
    assert.equal(success,crestChance(kind,tier))
   }
  }
 }
})

test('A personal tier-V chest survives reconnect, pays its exact crystal and crest bonuses only once',()=>{
 const w=createWorld(),p=join(w,9),kind='orbitlord'
 p.inv.crest_orbitlord=1
 const stats={time:85,hits:7,damage:2400,dps:28,dodges:3,interrupts:1}
 const zone=p.zone='deep-orbit-5'
 victory(w,p,{kind,zone,x:0,z:-29},stats)
 assert.equal(p.xp,bountyXP(kind,5))
 assert.equal(p.inv.crystal,20)
 assert.equal(p.bosses[kind],1)
 const next=createWorld(),q=join(next,9,persist(p))
 assert.equal(q.zone,'harbor')
 assert.equal(q.reward.spoils.extra,true)
 assert.ok(lodgeView(q).gilded.includes(kind))
 q.x=q.reward.x;q.z=q.reward.z
 const claim=()=>command(next,q.id,{type:'act',action:'reward',id:'chest'})
 claim()
 assert.equal(q.inv.crystal,20+wards[kind].crystal+bonusCrystals(kind,5))
 assert.ok(q.inv.raidDust>=10)
 const after=structuredClone(q.inv)
 next.time+=5
 claim()
 assert.deepEqual(q.inv,after)
 assert.equal(q.parcels.length,0)
})

test('Every deeper expedition increases health, attack pressure, XP and crystals without shortening warnings below .62 seconds',()=>{
 for(const port of tuning.depth.ports){
  let prior=[0,0,0,-1]
  for(let tier=1;tier<=5;tier++){
   const w={time:0,players:[]},zone='deep-'+port+'-'+tier
   initCombat(w);w.enemies=[];w.props=[]
   const {guardian:kind,boss}=depthPlan(zone)
   spawnDepth(w,zone,[[kind,boss.x,boss.z]],[],tier)
   const m=w.enemies[0]
   const p={id:1,zone,x:m.x,z:m.z+2,hp:100,maxHp:100,mode:'fight',job:'Knight',inv:{}}
   initFighter(p);w.players.push(p)
   p.depth=m.depth={stage:3}
   for(let i=0;i<15;i++){
    w.time+=1/30
    tickCombat(w,1/30,{time:w.time,emit(){},move(){}})
   }
   const metrics=[m.maxHp,w.hazards[0].power,bountyXP(kind,tier),bonusCrystals(kind,tier)]
   metrics.forEach((v,i)=>assert.ok(v>prior[i],kind+' tier '+tier+' metric '+i))
   assert.ok(w.hazards.every(h=>h.delay>=.62))
   prior=metrics
  }
 }
 assert.ok(patrolXP('wolf')<patrolXP('ray'))
 assert.ok(patrolXP('wolf',5,true)>patrolXP('wolf',5))
})

test('Six distinct class kits equip weapon, armor and tonic bonuses only in field combat',()=>{
 assert.equal(new Set(jobs.flatMap(j=>abilities(j).map(a=>a.name))).size,18)
 const run=attire=>{
  const w={players:[],time:0}
  initCombat(w);w.enemies=w.enemies.filter(m=>m.kind==='briar');w.props=[]
  const m=w.enemies[0],p={id:1,zone:m.zone,x:m.x,z:m.z+2,hp:50,maxHp:140,mode:'fight',job:'Mage',inv:{potion:1},attire}
  w.players.push(p);initFighter(p)
  const ctx={get time(){return w.time},emit(){},move(){}}
  combatAct(w,p,'potion',ctx)
  const hp=p.hp
  combatAct(w,p,'attack',ctx)
  for(let i=0;i<62;i++){w.time+=1/30;tickCombat(w,1/30,ctx)}
  return [hp,m.maxHp-m.hp,hp-p.hp]
 }
 const [plain,light,hit]=run(null),[gem,edge,ward]=run({arms:'arms3a',plate:'plate3a',gems:'gems3a'})
 assert.equal(gem-plain,12)
 assert.ok(edge>light&&ward<hit)
})

test('No combination of purchased or earned ship fittings can breach quick parity or a one-tier series gap',()=>{
 for(let a=0;a<4;a++)for(let b=0;b<4;b++){
  const crew=[a,b].map(t=>({fleet:{armor:t,cannon:t},duelStats:{sea:6}}))
  for(const [p,q] of [crew,[...crew].reverse()]){
   assert.deepEqual(battleFittings(p,q,'quick'),{armor:0,cannon:0})
   const stats=battleFittings(p,q,'series'),other=battleFittings(q,p,'series')
   assert.equal(stats.armor,Math.max(p.fleet.armor,q.fleet.armor-1))
   assert.ok(Math.abs(stats.cannon-other.cannon)<=1)
   assert.deepEqual(battleFittings(p,q,'series',true),p.fleet)
  }
 }
})

// Contact benchmark only. Pin distance so the result measures ability
// timing, stock kits and join order, separately from aim and positioning.
function bout(first,second,spells,reverse=false){
 const players=[first,second].map((job,i)=>({job,id:i+1,name:job,hp:100,maxHp:100,zone:'harbor',auto:false,
  level:i?60:1,gear:i?3:0,buff:i?100:0,attire:i?{arms:'arms3a',plate:'plate3a'}:{}}))
 const w={time:0,players,events:[]},ctx={move(){}}
 const ask=(p,action,item)=>arenaAct(w,p,{action,item},ctx)
 const ordered=reverse?[...players].reverse():players
 for(const p of ordered)ask(p,'arena','queue')
 for(let i=0;i<1200;i++){
  w.time+=1/30
  tickArena(w,1/30,ctx)
  if(players[0].arena.state==='result')return [players[0].arena.result,i/30-3]
  if(players[0].arena.state!=='fight')continue
  players[0].z=-1
  players[1].z=-3
  for(const p of ordered){
   if(p.stun||p.cd.attack>0)continue
   const slot=p.charge===100&&!p.cd.ultimate?'ultimate':!p.cd.skill?'skill':!p.cd.support&&p.hp<p.maxHp*.8?'support':'attack'
   ask(p,spells?slot:'attack')
  }
 }
 assert.fail('Unresolved duel')
}
test('144 scripted bouts check all six classes, join order, mirrored kits and time to knockout',()=>{
 const scores=Object.fromEntries(jobs.map(id=>[id,0]))
 for(const spells of [false,true])for(const a of jobs)for(const b of jobs){
  const result=bout(a,b,spells)
  const [winner,seconds]=result
  assert.deepEqual(result,bout(a,b,spells,true),a+' vs '+b)
  if(a===b)assert.equal(winner,'Draw')
  assert.ok(seconds>=5&&seconds<=16)
  scores[a]+=winner==='Victory'?1:winner==='Draw'?.5:0
 }
 for(const [job,n] of Object.entries(scores))assert.ok(n>=3&&n<=9,job+' contact score '+n+' / 12')
})

test('A queued skill can take the next frame from auto-strike and a held guard exhausts stamina',()=>{
 const players=['Ranger','Ranger'].map((job,i)=>({job,id:i+1,hp:100,maxHp:100,zone:'harbor'}))
 const w={players,events:[],time:0},ctx={move(){}}
 const request=(p,action,item)=>arenaAct(w,p,{action,item},ctx)
 const step=n=>{for(let i=0;i<n;i++)tickArena(w,1/30,ctx)}
 const [a,b]=players
 for(const p of players)request(p,'arena','queue')
 step(92)
 request(a,'auto')
 step(2)
 request(a,'skill')
 step(18)
 assert.ok(a.cd.skill>0)
 request(a,'auto')
 step(24)
 request(b,'block')
 step(380)
 assert.ok(!b.block&&b.stamina<12)
})
