import {Angling} from './models/angling.js'
import * as T from 'three'
import {createTraveler,travelerKey} from './models/traveler.js'
import {rider} from './models/riding.js'
import {SettlementLayer} from './models/settlement.js'
import {hero,loadAssets} from './models/assets.js'
import {villager,dress} from './models/folk.js'
import {creature} from './models/creatures.js'
import {buildWorld} from './models/world.js'
import {Field} from './models/field.js'
import {Effects} from './effects.js'
import {Sky} from './sky.js'
import {npcList} from './town.js'
import {points} from './passages.js'
import {indoors,dist,voyage} from './sim.js'
import {audio} from './audio.js'
import {Post} from './post.js'
const {sin,cos,PI,exp,atan2}=Math
const ease=(a,b,k)=>a+(b-a)*k
const wrap=a=>atan2(sin(a),cos(a))
const cameraPoint=new T.Vector3(), v=new T.Vector3(), matrix=new T.Matrix4()
const vec=(x,y,z)=>new T.Vector3(x,y,z)
const ray=new T.Raycaster(),floor=new T.Plane(vec(0,1,0),0)
const colors={sea:'#78eae9',arena:'#f8a577',settlement:'#ffdda0',harbor:'#ffe99b',ember:'#ff7666',caldera:'#c695fc',frost:'#75edff'}
import {SiegeLayer} from './models/siege.js'
export class View{
 constructor(canvas,profile){
  window.addEventListener('pagehide',e=>{if(!e.persisted)this.traveler?.dispose()})
  this.canvas=canvas;this.profile=profile;this.scene=new T.Scene()
  this.renderer=new T.WebGLRenderer({canvas,context:profile.gl,antialias:true,alpha:false})
  this.renderer.shadowMap.type=T.PCFSoftShadowMap
  this.camera=new T.PerspectiveCamera(44,1,.08,145)
  this.post=new Post(this.renderer,this.scene,this.camera)
  this.sky=new Sky(this.scene);this.fx=new Effects(this.scene)
  this.actors=new Map();this.angle=0;this.tilt=.622;this.zoom=1;this.freeze=0;this.shake=0
  this.labels=[];this.nums=[];this.hits=[];this.lastStep=0
  this.blobs=new T.InstancedMesh(new T.CircleGeometry(1,24).rotateX(-PI/2),new T.MeshBasicMaterial({color:0x190e27,opacity:.26,transparent:true,depthWrite:false}),64)
  this.blobs.frustumCulled=false;this.scene.add(this.blobs)
  this.marker=new T.Mesh(new T.RingGeometry(.38,.45,32).rotateX(-PI/2),new T.MeshBasicMaterial({color:0xffdf78,transparent:true,opacity:.9}))
  this.scene.add(this.marker)
  this.float=new T.Mesh(new T.SphereGeometry(.12,8,6),new T.MeshBasicMaterial({color:0xf74928}))
  this.line=new T.Line(new T.BufferGeometry().setFromPoints([vec(0,0,0),vec(0,0,0)]),new T.LineBasicMaterial({color:0xfff6d9}))
  this.scene.add(this.float,this.line)
  this.angling=new Angling(this.scene)
  this.resize()
 }
 load(){return loadAssets()}
 resize(){
  const p=this.profile,r=this.renderer
  r.setPixelRatio(p.ratio);r.setSize(innerWidth,innerHeight,false)
  this.camera.aspect=innerWidth/innerHeight;this.camera.updateProjectionMatrix()
  this.post.resize()
  r.shadowMap.enabled=p.q>.56
  p.changed=false
 }
 enter(id){
  if(this.world){
   this.lots?.dispose();this.lots=null;this.world.userData.dispose?.();this.scene.remove(this.world,this.fieldRoot)
   for(const g of this.actors.values()){g.userData.dispose?.();this.scene.remove(g)}
   this.actors.clear();this.fx.clear();this.angling.clear();this.hits.length=0
  }
  this.inside=indoors(id);this.id=id;this.sky.set(id)
  this.world=buildWorld(id,this.profile.q,this.state.landings)
  this.fieldRoot=new T.Group();this.field=new Field(this.fieldRoot);this.scene.add(this.world,this.fieldRoot)
  if(id==='gale')this.lots=new SiegeLayer(this.fieldRoot)
  if(id==='settlement')this.lots=new SettlementLayer(this.fieldRoot)
  audio.zone(this.inside?'interior':id)
  this.angle=0;this.tilt=id==='sea'?.45:.622;this.zoom=1;this.first=true;this.shake=0;this.freeze=0
  const ship=this.world.userData.ferry
  if(ship)this.moored=ship.position.clone()
 }
 actor(key,variant,make){
  let g=this.actors.get(key)
  if(g&&g.variant!==variant){this.scene.remove(g);g.userData.dispose?.();this.actors.delete(key);g=null}
  if(!g){g=make();this.actors.set(key,g);this.scene.add(g);g.variant=variant;g.newborn=true}
  g.present=true
  return g
 }
 shadow(x,z,r=.49,y=.061){
  this.blobs.setMatrixAt(this.blobs.count++,matrix.makeScale(r,1,r*.81).setPosition(x,y,z))
 }
 person(a,dt,local=false,npcIndex=-1){
  const npc=npcIndex>=0
  const localLook=local&&a.look&&a.mode==='farm'&&!a.mount&&!a.travel&&a.zone!=='sea'&&a.hp>0
  const variant=localLook?'roster:'+travelerKey(a.look):npc?'npc':[a.job,a.outfit,a.gear,a.mount,a.zone].join('|')
  const g=this.actor(a.id,variant,()=>{
    if(localLook){
     if(this.traveler?.key!==travelerKey(a.look)){
      this.traveler?.dispose()
      this.traveler=createTraveler(a.look)
     }
     return this.traveler.group
    }
    if(npc)return villager(a,npcIndex)
    const m=hero(a.job,1.86);dress(m,a);return a.mount||a.zone==='sea'?rider(m,a):m
  })
  const gap=Math.hypot(g.position.x-a.x,g.position.z-a.z)
  const k=g.newborn||gap>3?1:1-exp(-dt*(local?28:17))
  g.position.lerp(v.set(a.x,.048,a.z),k)
  g.rotation.y+=wrap(a.yaw-g.rotation.y)*(g.newborn?1:1-exp(-dt*18))
  g.newborn=false;g.visible=!a.travel
  const u=g.userData
  u.fight?.(a.mode==='fight')
  if(a.hp<=0)u.play('death')
  else if(a.roll>0)u.play('roll')
  else if(a.hit>0)u.play('hit')
  else if(a.attack>0)u.play('attack')
  else if(a.block)u.play('block')
  else if(a.moving)u.play(npc?'walk':'run')
  else u.play('idle')
  if(a.gestureUntil>this.state.time&&a.gesture==='Cheer')g.position.y+=.25*Math.abs(sin(this.state.time*8))
  if(localLook)u.update(dt,gap*k,a.gestureUntil>this.state.time&&a.gesture==='Wave')
  else if(a.zone==='sea')u.update(dt,this.state.time)
  else u.update(dt)
  if(g.visible&&a.zone!=='sea')this.shadow(g.position.x,g.position.z)
  return g
 }
 event(e){
  if(!Number.isFinite(e.x)||e.zone!==this.id)return
  const d=dist(e,this.state.self)
  if(d>30&&!e.boss)return
  if(e.type==='landed'){this.angling.land(e,this.state,this.profile);return}
  this.fx.event(e)
  if(d<17||e.boss)audio.play(({phase:'boss',block:'block'})[e.type]||e.type)
  const self=this.state.self.id===e.who, actor=this.actors.get(e.who)
  if(['skill','plant','water','harvest','fish','gather','talk','quest'].includes(e.type))
   actor?.userData.play?.(e.type==='skill'?'cast':e.type==='talk'?'interact':'pickup',true)
  if(['explosion','shatter','hit','heal','parry'].includes(e.type)){
   const blast=e.type==='explosion'||e.type==='shatter'
   if(e.amount||e.type==='parry')this.hits.push({...e,life:.95,off:Math.random()-.5})
   if(!this.profile.reduceMotion&&d<12&&e.type!=='heal'){
    this.freeze=Math.max(this.freeze,blast?.06:e.heavy?.048:.024)
    this.shake=Math.max(this.shake,(blast?.35:e.heavy?.19:.083)*(1-d/16))
   }
   if(blast||self)this.profile.buzz(blast?54:25)
  }
 }
 project(x,y,z){
  v.set(x,y,z).project(this.camera)
  if(v.z>1||v.z<0||Math.abs(v.x)>1.1||Math.abs(v.y)>1.1)return null
  return {x:(v.x*.5+.5)*innerWidth,y:(.5-v.y*.5)*innerHeight}
 }
 // Test the projected body as well as the nameplate. Ground-plane
 // picking alone misses a sentry standing three metres above the road.
 foeAt(x,y,s){
  let best=null,distance=Infinity
  for(const m of s.enemies){
   if(!m.hp||dist(s.self,m)>18)continue
   const height=this.actors.get(m.id)?.userData.height||2
   const a=this.project(m.x,(m.y||0)+height*.53,m.z),b=this.project(m.x,m.y||0,m.z)
   if(!a||!b)continue
   const r=T.MathUtils.clamp(Math.abs(a.y-b.y),20,m.boss?105:53)
   const d=Math.hypot((a.x-x)/(r*.84),(a.y-y)/(r*1.22))
   if(d<=1&&d<distance){best=m;distance=d}
  }
  return best
 }
 pick(x,y){
  ray.setFromCamera({x:x/innerWidth*2-1,y:1-y/innerHeight*2},this.camera)
  return ray.ray.intersectPlane(floor,new T.Vector3())
 }
 tag(point,txt,cls,sub='',ratio=null,action=null){
  if(!point||point.y<18||point.y>innerHeight-16)return
  let node=this.labels[this.used++]
  if(!node){
   node=document.createElement('div');document.querySelector('#labels').append(node)
   node.append(document.createElement('span'),document.createElement('small'),document.createElement('i'))
   this.labels.push(node)
  }
  node.hidden=false
  node.className='tag '+cls
  node.style.transform='translate3d('+Math.round(point.x)+'px,'+Math.round(point.y)+'px,0) translate(-50%,-100%)'
  const [a,b,c]=node.children
  if(a.textContent!==txt)a.textContent=txt
  if(b.textContent!==sub)b.textContent=sub
  c.hidden=ratio===null
  if(ratio!==null)c.style.setProperty('--life',Math.round(ratio*100)+'%')
  node.action=action;node.style.pointerEvents=action?'auto':'none'
 }
 annotate(s,dt){
  const p=s.self, mobile=innerWidth<700
  this.used=0
  this.angling.update(this,s,dt)
  const landed=this.angling.entries.some(c=>c.e.who===p.id)
  if(!p.travel){
   for(const q of points(s)){
    if(landed&&(p.zone==='sea'||q.action==='fish'))continue
    const d=dist(q,p)
    if(q.action==='plot'&&!p.plots[q.id].ready&&(!p.plots[q.id].crop||d>4.5))continue
    const person=q.action==='talk',door=q.action==='enter',bed=q.action==='plot'
    const main=q.action==='ferry', tagDist=main?25:q.action==='siege'||q.action==='survey'?12:q.action==='cross'?14:door?13:bed?6:person?9:6
    if(d>(mobile&&!main?tagDist*.73:tagDist))continue
    if(this.inside&&d<q.range)continue
    const y=person?2.06:door?2.5:bed?1:1.75
    const at=this.project(q.x,y,q.z)
    if(!at||at.y<78||mobile&&at.y<106||at.x>innerWidth-164&&at.y<202)continue
    const crop=bed?p.plots[q.id]:null
    const text=bed?(crop.ready?'Harvest':Math.ceil((crop.duration-crop.age)/(crop.water?1.8:1))+'s'):q.name
    this.tag(at,text,person?'friend':bed?'crop':'place','',null,q)
   }
   for(const a of [p,...s.players]){
    if(a.travel)continue
    const active=a.gestureUntil>s.time
    if(a.id!==p.id||active)this.tag(this.project(a.x,a.mount?3.25:a.zone==='sea'?2.75:2.3,a.z),active?a.gesture:a.name,active?'speech':p.zone==='arena'?'foe locked':s.mate?.id===a.id?'peer paired':'peer','',p.zone==='arena'||s.mate?.id===a.id?a.hp/a.maxHp:null)
   }
   for(const m of s.enemies){
    if(m.hp<=0||dist(m,p)>16)continue
    const lock=m.id===p.target
    if(mobile&&!lock&&!m.boss&&dist(m,p)>(m.kind==='archer'?12:7))continue
    const height=this.actors.get(m.id)?.userData.height||2
    const at=this.project(m.x,(m.y||0)+height+.23,m.z)
    if(!at||at.y<82&&Math.abs(at.x-innerWidth/2)<170||at.x>innerWidth-155&&at.y<205)continue
    this.tag(at,m.name.split(' · ')[0],
     'foe'+(lock?' locked':''),m.kind==='archer'?(dist(p,m)>12?'Close to 12 m':'Skyhook'):m.boss?'Phase '+m.phase:'',m.hp/m.maxHp,p.mode==='fight'?{action:'lock',id:m.id}:null)
   }
   for(const n of this.hits){
    n.life-=dt
    this.tag(this.project(n.x+n.off,(n.y||0)+2.15+(1-n.life)*1.65,n.z),
      n.type==='parry'?(n.dodge?'Dodge':'Parry'):(n.type==='heal'?'+':'−')+n.amount,'number '+(n.type==='heal'?'good':n.ally?'ouch':''))
   }
   this.hits=this.hits.filter(e=>e.life>0)
  }
  for(let i=this.used;i<this.labels.length;i++)this.labels[i].hidden=true
 }
 rotate(dx,dy){
  if(this.inside)return
  this.angle-=dx*.006;this.tilt=T.MathUtils.clamp(this.tilt+dy*.004,.26,1.22);this.freeUntil=performance.now()+2200
 }
 frame(s,dt,goal){
  this.state=s
  const p=s.self
  if(this.id!==p.zone)this.enter(p.zone)
  if(this.profile.changed)this.resize()
  this.freeze=Math.max(0,this.freeze-dt)
  const step=this.freeze?dt*.05:dt
  this.shake*=exp(-dt*11)
  for(const g of this.actors.values())g.present=false
  this.blobs.count=0
  const main=this.person(p,step,true)
  for(const a of s.players)this.person(a,step)
  if(p.zone==='harbor')npcList(s).forEach((n,i)=>{if(dist(n,p)<14+this.profile.q*15)this.person(n,step,false,i)})
  if(!p.mount&&p.zone!=='sea'&&p.companion&&!this.inside&&!p.travel){
   const pet=this.actor('pet',p.companion,()=>hero(p.companion,p.companion==='Deer'?1.35:.83))
   if(pet.newborn){pet.position.set(p.x-1,0,p.z+.6);pet.newborn=false}
   const d=dist(pet.position,p)
   if(d>1.55){
    pet.rotation.y=atan2(p.x-pet.position.x,p.z-pet.position.z)
    pet.position.lerp(main.position,Math.min(1,step*3.5*(1-1.3/d)))
   }
   pet.userData.play(d>1.55?'run':'idle');pet.userData.update(step);this.shadow(pet.position.x,pet.position.z,.38)
  }
  for(const m of s.enemies){
   if(!m.hp&&m.death>.65)continue
   if(!m.boss&&dist(m,p)>14+this.profile.q*13)continue
   const g=this.actor(m.id,m.kind,()=>creature(m.kind,m.skin))
   g.userData.update(m,step)
   if(m.hp&&m.y<1)this.shadow(m.x,m.z,m.boss?1.38:.56)
  }
  this.blobs.instanceMatrix.needsUpdate=true
  for(const [id,g] of this.actors)if(!g.present){g.userData.dispose?.();this.scene.remove(g);this.actors.delete(id)}
  this.field.update(s,s.time);this.lots?.update(s,step)
  this.marker.visible=!!goal
  if(goal){this.marker.position.set(goal.x,.095,goal.z);this.marker.scale.setScalar(1+sin(s.time*5)*.12)}
  this.float.visible=this.line.visible=!!p.fishing
  if(p.fishing){
   const top=p.fishing.bite<s.time?-.39+sin(s.time*15)*.12:-.14+sin(s.time*4)*.04
   const x=p.fishing.x??-6,z=p.fishing.z??25.36
   this.float.position.set(x,top,z)
   const a=this.line.geometry.attributes.position
   a.setXYZ(0,p.x,p.zone==='sea'?1.95:1.4,p.z);a.setXYZ(1,x,top,z);a.needsUpdate=true;this.line.frustumCulled=false
  }
  const target=(p.zone==='arena'?s.players:s.enemies).find(m=>m.id===p.target&&m.hp>0)
  const cam=this.camera,travel=p.travel
  const follow=this.first?1:1-exp(-dt*8),inside=this.inside,fight=p.mode==='fight'&&!inside
  if(target&&performance.now()>(this.freeUntil||0)){
   this.angle+=wrap(atan2(p.x-target.x,p.z-target.z)-this.angle)*(1-exp(-dt*3.8))
  }
  const u=main.position,look=vec(u.x,p.mount?1.45:.9,u.z)
  const narrow=cam.aspect<1
  const boss=fight&&s.enemies.find(a=>a.hp&&a.boss&&dist(p,a)<11)
  const radius=(p.zone==='sea'?17.8:p.mount?18:inside?12.6:fight?(boss?14.5:target?12.1:11.4):15.5)*(narrow?1.18:1)*this.zoom
  if(fight){look.y=target?.y>1?2.15:boss?1.66:1.08
   look.x+=cos(this.angle)*(narrow?.34:1.14)
   look.z-=sin(this.angle)*(narrow?.34:1.14)
  }
  const pitch=inside?.77:Math.max(.23,this.tilt-(fight?.078:0))
  const lead=inside?0:p.zone==='sea'?2.1:fight?2.3:1.15
  look.x-=sin(this.angle)*lead;look.z-=cos(this.angle)*lead
  if(inside){look.set(u.x*.44,.67,u.z*.44-.5)}
  const dest=vec(look.x+sin(this.angle)*radius*cos(pitch),look.y+radius*sin(pitch),look.z+cos(this.angle)*radius*cos(pitch))
  this.world.userData.update(s.time,step,p,cam,this.profile.q)
  const ship=this.world.userData.ferry
  if(ship&&!travel)ship.position.copy(this.moored)
  if(ship&&travel){
   const f=travel.t/voyage
   ship.position.z=this.moored.z+f*f*17;ship.position.x=this.moored.x+f*1.8
   main.visible=true;main.position.copy(ship.position).add(v.set(-.5,.64,1.51))
   look.copy(ship.position);look.y=1.4
   dest.copy(look).add(vec(-9+f*4,4+sin(f*PI)*1.7,6.5+f*2))
  }
  cam.position.lerp(dest,follow)
  cameraPoint.lerp(look,follow)
  cam.lookAt(cameraPoint.x+this.shake*(Math.random()-.5),cameraPoint.y+this.shake*(Math.random()-.5),cameraPoint.z)
  cam.updateMatrixWorld(true)
  this.first=false
  this.sky.update(s,s.time,this.profile.q);this.fx.update(s,step,this.profile.q)
  this.annotate(s,dt)
  if(p.zone!=='sea'&&p.moving&&s.time-this.lastStep>(p.mount?.22:.31)){audio.play('step');this.lastStep=s.time}
  this.post.draw(this.profile.q>.69&&!this.profile.reduceMotion,colors[p.zone])
 }
}
