import test from 'node:test'
import assert from 'node:assert/strict'
import {Scene,Group,Vector3} from 'three'
import {View} from '../src/view.js'
import {Effects} from '../src/effects.js'
import {rider} from '../src/models/riding.js'
import {followIona} from '../src/models/iona.js'
import {valid} from '../src/navigation.js'

function stage(zone,reduceMotion=false){
 const scene=new Scene(),p={id:'captain',zone,x:0,z:2,yaw:Math.PI,mode:'fight',catalog:{}}
 const state={self:p,enemies:[],props:[],time:1}
 const view=Object.assign(Object.create(View.prototype),{
  id:zone,state,actors:new Map(),scene,fx:new Effects(scene),profile:{reduceMotion},shadow(){}
 })
 const frame=(main=null,ship=null)=>followIona(view,main,ship,1/30)
 return {state,p,view,frame}
}

test('The rescued princess joins beside a pet, clears shelves and earns a single clock halo',()=>{
 const {p,state,view,frame}=stage('gearhall')
 const pet=view.actor('pet','Fox',()=>new Group())
 assert.equal(frame(),undefined)
 p.catalog['bell:rescue']=true
 const g=frame()
 assert.ok(g.position.x>1)
 assert.equal(view.actors.get('pet'),pet)
 assert.equal(g.getObjectByName('Iona · Twelve hours'),undefined)
 for(let i=0;i<=72;i++){
  p.x=i/6
  assert.equal(frame(),g)
  assert.ok(valid(p.zone,g.position.x,g.position.z))
 }
 p.z=3
 for(let i=0;i<20;i++)assert.ok(frame().position.z<3.1)
 p.catalog['bell:finale']=true
 frame()
 const halo=g.getObjectByName('Iona · Twelve hours')
 assert.ok(halo)
 const yaw=halo.rotation.z
 state.time+=1
 frame()
 assert.notEqual(halo.rotation.z,yaw)
 let draws=0,triangles=0
 g.updateMatrixWorld(true)
 g.traverse(m=>{
  if(!m.isMesh)return
  draws++
  triangles+=(m.geometry.index??m.geometry.attributes.position).count/3
  assert.ok(m.matrixWorld.elements.every(Number.isFinite))
  for(const attr of Object.values(m.geometry.attributes))assert.ok(attr.array.every(Number.isFinite))
 })
 assert.ok(draws<=10&&triangles<9800)
 p.duel={rival:2}
 assert.equal(frame(),undefined)
 delete p.duel
 p.catalog['iona:stance']='rest'
 assert.equal(frame(),undefined)
 g.userData.dispose()
 view.fx.dispose()
})

test('Iona raises the clock scepter only for her captain, respecting reduced motion',()=>{
 for(const reduced of [true,false]){
  const {p,state,view,frame}=stage('belfry',reduced)
  p.catalog={'bell:rescue':true,'bell:finale':true,'iona:stance':'guard'}
  const g=frame(),u=g.userData,fx=view.fx
  const before=u.staff.parent.rotation.x
  const bolt={type:'iona',zone:p.zone,kind:'bolt',x:4,y:3,z:1,who:p.id}
  view.event({...bolt,who:'bystander'})
  view.event({...bolt,zone:'registry'})
  assert.equal(u.cast,0)
  view.event(bolt)
  for(let i=0;i<6;i++)frame()
  assert.ok(u.staff.parent.rotation.x<before-.3)
  assert.equal(fx.tracers.data.filter(q=>q.life).length,reduced?0:1)
  if(!reduced){
   const q=fx.tracers.data[0]
   assert.ok(Math.abs(q.y+q.dy-3.91)<1e-5)
  }else assert.equal(u.dial.rotation.z,0)
  view.event({...bolt,kind:'heal',x:p.x,z:p.z,y:0})
  fx.update(state,.03,.4)
  assert.equal(fx.glyphs.mesh.visible,!reduced)
  for(let i=0;i<30;i++)frame()
  assert.equal(u.cast,0)
  g.userData.dispose()
  fx.dispose()
 }
})

test('Ferries and pitching refitted skiffs carry Iona without assisting in player duels',()=>{
 const {p,view,frame}=stage('sea')
 p.catalog['bell:rescue']=true
 const hero=new Group()
 hero.userData={play(){},update(){}}
 const skiff=rider(hero,p)
 skiff.position.set(-13,0,-8)
 skiff.rotation.y=1.3
 p.duel={naval:true}
 assert.equal(frame(skiff),undefined)
 p.duel={naval:true,ambush:'Last Watch',hp:100,maxHp:100}
 for(const hull of ['swift','turtle','catamaran','frigate']){
  p.fleet={hull}
  skiff.userData.update(.04,1,p)
  const g=frame(skiff)
  const pos=skiff.children[0].worldToLocal(g.position.clone())
  assert.ok(pos.distanceTo(new Vector3(.34,hull==='turtle'?.645:.102,-1.043))<1e-5)
 }
 delete p.duel
 p.zone='harbor'
 p.travel={t:1}
 const ferry=new Group()
 ferry.position.set(1,0,25)
 const passenger=frame(null,ferry)
 assert.ok(passenger.position.distanceTo(ferry.position)<2)
 passenger.userData.dispose()
 skiff.userData.dispose()
 view.fx.dispose()
})
