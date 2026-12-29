import test from 'node:test'
import assert from 'node:assert/strict'
import {bindings} from '../../vale/wayfinder.js'
import {modeName,shortcuts,isMotion} from '../src/controls.js'
import {spellActions} from '../src/combat.js'
import {createWorld,join,persist,command,tick} from '../src/sim.js'
import {intent} from '../backend/protocol.mjs'

const defaults={...shortcuts,...Object.fromEntries(spellActions.map((k,i)=>['Digit'+(i+1),k]))}
test('Keyboard and number pad agree on every spell even after remaps, swaps and reloads',()=>{
 let storage=''
 const keys=bindings(defaults,spellActions,storage,s=>storage=s)
 for(let i=1;i<=9;i++)assert.equal(keys.resolve('Numpad'+i),'Digit'+i)
 for(const [key,action] of Object.entries({KeyQ:'mode',KeyE:'interact',KeyI:'bag',KeyC:'craft',KeyW:'forward',KeyA:'left',KeyS:'back',KeyD:'right'}))assert.equal(shortcuts[keys.resolve(key)],action)
 for(const code of ['KeyA','KeyW','KeyS','KeyD','ArrowLeft','ArrowUp','ShiftRight'])assert.ok(isMotion(keys.resolve(code)))
 assert.ok(!isMotion(keys.resolve('KeyQ')))
 keys.assign('KeyQ','KeyI')
 keys.assign('KeyC','Numpad4')
 keys.swap(0,'mend')
 const restored=bindings(defaults,spellActions,storage)
 assert.equal(restored.resolve('KeyQ'),'KeyI')
 assert.equal(restored.resolve('KeyI'),'KeyQ')
 assert.equal(restored.resolve('Numpad4'),'KeyC')
 assert.equal(restored.resolve('KeyC'),'Digit4')
 assert.equal(restored.slots[0],'mend')
 assert.equal(restored.slots[8],'skill')
 assert.equal(new Set(restored.slots).size,9)
 restored.reset()
 assert.deepEqual(restored.slots,spellActions)
 assert.equal(restored.resolve('Digit4'),'Digit4')
})
test('Conflicting settings, reserved keys and unknown slots have safe defaults',()=>{
 const b=bindings(defaults,spellActions,JSON.stringify({slots:['attack'],keys:{KeyW:'Escape'}}))
 assert.equal(b.resolve('KeyW'),'KeyW')
 assert.equal(b.resolve('ArrowUp'),'KeyW')
 assert.equal(b.resolve('ShiftRight'),'ShiftLeft')
 for(const key of ['Escape','MetaLeft','ArrowUp','Enter','F5','ControlLeft'])assert.equal(b.assign('KeyC',key),false)
 b.swap(0,'unknown');b.swap(-1,'mend')
 assert.deepEqual(b.slots,spellActions)
})
test('Manual stances survive duplicate packets, preserve recovery and never opt in to PvP',()=>{
 const w=createWorld(),p=join(w,52,{auto:false})
 const select=id=>command(w,p.id,intent({type:'act',action:'mode',id}))
 assert.equal(modeName(p),'explore')
 select('gather');select('gather')
 assert.equal(modeName(p),'gather')
 select('hunt');select('unknown')
 assert.equal(modeName(p),'gather')
 assert.ok(!w.harborBattle)
 select('fight');select('fight')
 assert.ok(w.harborBattle)
 assert.equal(modeName(p),'fight')
 p.attack=.19;p.cd.attack=.45
 select('explore');select('explore')
 assert.equal(modeName(p),'explore')
 assert.equal(p.attack,.19);assert.equal(p.cd.attack,.45)
 assert.ok(!p.harborFight&&!p.duel&&!p.arena)
 assert.equal(persist(p).activity,undefined)
 p.zone='sea';select('fight');assert.equal(modeName(p),'sail')
 p.zone='settlement';select('fight');assert.equal(modeName(p),'explore')
 p.zone='ember';p.z=16;select('hunt');tick(w,.1);assert.equal(modeName(p),'hunt')
})
