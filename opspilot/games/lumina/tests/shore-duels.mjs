// Deterministic real SQLite sessions and simulated controller sockets.
import test from 'node:test'
import assert from 'node:assert/strict'
import {expedition} from './expedition-fixture.mjs'

const spar=(p,op,token=p.snap().spar?.token,id)=>p.send({type:'spar',op,token,id,damage:50000})
const invite=(p,q)=>spar(p,'invite',undefined,q.id)
test('Nine Shores requires the named recipient, current invitation and active consent',t=>{
 const {hero,tick}=expedition(t),a=hero('Moss'),b=hero('Cedar'),c=hero('Aspen')
 invite(a,b);tick(2)
 const {token}=b.snap().spar
 assert.equal(b.snap().spar.state,'offer')
 assert.equal(a.snap().spar.state,'waiting')
 assert.equal(c.snap().spar,undefined)
 spar(a,'yes');spar(c,'yes',token);spar(b,'yes',token+1)
 tick(2);assert.equal(a.snap().spar.state,'waiting')
 spar(b,'no');tick(2)
 assert.equal(a.snap().spar,undefined)
 tick(120);invite(a,b);tick(2)
 spar(b,'yes',token);tick(2)
 assert.equal(b.snap().spar.state,'offer')
 tick(401);spar(b,'yes');tick(2)
 assert.equal(a.snap().spar,undefined)
 invite(a,b);tick(2);spar(b,'yes');tick(2)
 assert.equal(a.snap().spar.state,'fight')
 b.leave();tick(2)
 assert.equal(a.snap().spar,undefined)
 b.connect();tick(2)
 assert.equal(b.snap().spar,undefined)
})

test('Nine Shores training uses guarded resolve, cooldowns and no inventory or HP damage',t=>{
 const {hero,tick}=expedition(t),a=hero('Moon'),b=hero('River'),c=hero('Dawn')
 const original=b.data()
 invite(a,b);tick(2);spar(b,'yes');tick(2)
 spar(a,'strike');tick(2)
 assert.equal(b.snap().spar.hp,100)
 tick(50)
 spar(b,'ward');spar(a,'strike');tick(2)
 assert.ok(a.snap().spar.guard)
 assert.equal(b.snap().spar.hp,100)
 tick(20);spar(a,'burst');spar(a,'burst');tick(2)
 assert.equal(b.snap().spar.hp,75)
 tick(19);spar(a,'burst');tick(2)
 assert.equal(b.snap().spar.hp,75)
 spar(c,'strike',b.snap().spar.token);tick(2)
 assert.equal(b.snap().spar.hp,75)
 for(let i=0;i<6;i++){spar(a,'strike');tick(12)}
 assert.equal(b.snap().spar,undefined)
 assert.match(a.toast(),/win/i)
 assert.match(b.toast(),/defeat/i)
 for(const k of ['hp','gold','charge','inventory','xp','pvp'])assert.deepEqual(b.data()[k],original[k])
 assert.equal(c.data().hp,c.data().maxHp)
})

test('Moving away evades the short strike and withdrawing ends sparring',t=>{
 const {hero,tick,march}=expedition(t),a=hero('Violet'),b=hero('Rose')
 invite(a,b);tick(2);spar(b,'yes');tick(54)
 march([a],0,7)
 spar(a,'strike');tick(11)
 assert.equal(b.snap().spar.hp,100)
 spar(a,'cancel');tick(2)
 assert.equal(b.snap().spar,undefined)
})
