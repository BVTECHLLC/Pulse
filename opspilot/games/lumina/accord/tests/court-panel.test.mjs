import {test} from 'node:test'
import assert from 'node:assert/strict'
import {chapters,courtMarker,courtPanel,updateOrderTimers} from '../src/court-panel.js'
const tile=id=>'<button data-go="'+id+'"></button>'

test('The journal guides a fresh traveler to each unlocked floor without taking over the beacon choice',()=>{
 const p={catalog:{},zone:'harbor',maxHp:140,level:1}
 const marker=(zone,id)=>{p.zone=zone;assert.equal(courtMarker(p)?.id,id)}
 const flag=(...keys)=>{for(const k of keys)p.catalog['bell:'+k]=true}
 assert.match(courtPanel(p,tile),/data-go="boat"/)
 assert.doesNotMatch(courtPanel(p,tile),/order-strike/)
 marker('bellspire','gate')
 for(const name of ['dawn','noon','dusk']){marker('gearhall',name);flag(name)}
 marker('gearhall','stairs');marker('belfry',undefined)
 flag('key');marker('belfry','iona');flag('rescue')
 marker('belfry','return');marker('gearhall','weststair')
 for(const name of ['chit','plate','print']){marker('registry',name);flag(name)}
 marker('registry','engine')
 flag('spindle','east','west');marker('tideworks','balance');flag('balance')
 marker('tideworks','crown');marker('lanterncrown','brief')
 for(const side of ['homes','pilots']){
  p.catalog['bell:route']=side
  marker('gearhall','eastgate');marker('lanterncrown','eastgate')
  flag('seal');marker('hourcourt',side==='homes'?'housedial':'boatdial')
  p.catalog['bell:paired']=side;marker('hourcourt','throne')
 }
 flag('finale');marker('hourcourt','return')
 assert.ok(chapters(p).every(([cleared])=>cleared))
 assert.match(courtPanel(p,tile),/Crowned companion/)
})
test('The companion panel reflects host orders and cooldowns without duplicate spell controls',()=>{
 const p={catalog:{'bell:rescue':true},zone:'harbor',maxHp:100,level:1,cd:{ionaBolt:.8,ionaHeal:0}}
 const timers={'bolt-time':{},'heal-time':{}}
 updateOrderTimers(p,id=>timers[id])
 assert.deepEqual(Object.values(timers).map(q=>q.textContent),['1s','Ready'])
 assert.match(courtPanel(p,tile),/order-strike" aria-pressed="true"/)
 p.catalog['iona:stance']='guard'
 assert.match(courtPanel(p,tile),/25 HP at 55%/)
 p.duel={}
 assert.equal(courtPanel(p,tile).match(/\bdisabled\b/g).length,3)
 p.catalog['iona:stance']='rest'
 assert.doesNotMatch(courtPanel(p,tile),/id="bolt-time"/)
})
