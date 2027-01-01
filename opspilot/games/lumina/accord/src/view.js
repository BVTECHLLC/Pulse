import {createLookout} from '../../vale/lookout.js'
import {traders} from './districts.js'
import {navalEvent} from './models/fleet.js'
import {HarborBattleLayer} from './models/harbor-battle.js'
import {isDepth,depthPort} from './depth-plan.js'
import {tuning} from './voyage.js'
import {whirlpools} from './sea.js'
import {HomesteadLayer} from './models/homestead.js'
import {plotSeconds} from './homestead.js'
import {Angling} from './models/angling.js'
import * as T from 'three'
import {outfitKey} from './merchandise.js'
import {createTraveler,travelerKey} from './models/traveler.js'
import {rider} from './models/riding.js'
import {SettlementLayer} from './models/settlement.js'
import {hero,loadAssets} from './models/assets.js'
import {villager,dress} from './models/folk.js'
import {followIona,ionaCast} from './models/iona.js'
import {creature} from './models/creatures.js'
import {buildWorld} from './models/world.js'
import {Field} from './models/field.js'
import {Effects} from './effects.js'
import {Sky} from './sky.js'
import {bellCast} from './bellspire.js'
import {Midnight} from './midnight.js'
import {npcList} from './town.js'
import {points} from './passages.js'
import {indoors,dist,voyage} from './sim.js'
import {audio} from './audio.js'
import {Post} from './post.js'
const {sin,cos,PI,exp,atan2}=Math
const ease=(a,b,k)=>a+(b-a)*k
const wrap=a=>atan2(sin(a),cos(a))
// Analytic critically damped response. Either endpoint may snap on travel.
function spring(value,goal,velocity,dt,snap){
 if(snap){velocity.setScalar(0);value.copy(goal);return}
 const rate=16,decay=exp(-rate*dt)
 for(const axis of ['x','y','z']){
  const d=value[axis]-goal[axis],j=velocity[axis]+d*rate
  value[axis]=goal[axis]+(d+j*dt)*decay
  velocity[axis]=(velocity[axis]-j*dt*rate)*decay
 }
}
const v=new T.Vector3(), matrix=new T.Matrix4()
const visibleArea=new T.Frustum(),personBound=new T.Sphere(new T.Vector3(),2.3)
const vec=(x,y,z)=>new T.Vector3(x,y,z)
const foot=new T.Vector3(),crown=new T.Vector3(),contactPoint=new T.Vector3()
const ray=new T.Raycaster(),floor=new T.Plane(vec(0,1,0),0)
import {SiegeLayer} from './models/siege.js'
export class View{
 constructor(canvas,profile){
  this.lens=createLookout()
  window.addEventListener('pagehide',e=>{
   this.lens.remember()
   if(!e.persisted)for(const g of this.actors.values())g.userData.dispose?.()
  })
  this.canvas=canvas;this.profile=profile;this.scene=new T.Scene()
  this.renderer=new T.WebGLRenderer({canvas,context:profile.gl,antialias:true,alpha:false})
  this.renderer.shadowMap.type=T.PCFSoftShadowMap
  this.camera=new T.PerspectiveCamera(44,1,.08,145)
  this.focus=new T.Vector3();this.focusSpeed=new T.Vector3();this.eyeSpeed=new T.Vector3()
  this.post=new Post(this.renderer,this.scene,this.camera)
  this.sky=new Sky(this.scene);this.fx=new Effects(this.scene)
  this.actors=new Map();this.angle=this.lens.yaw;this.freeze=0;this.shake=0
  this.labels=[];this.nums=[];this.hits=[];this.lastStep=0
  // Even without a shadow map each moving character touches the ground.
  const contact=new T.ShaderMaterial({
   transparent:true,depthWrite:false,
   vertexShader:`varying vec2 offset;
    void main(){
      offset=position.xz;
      gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
    }`,
   fragmentShader:`varying vec2 offset;
    void main(){
      float falloff=max(0.,1.-dot(offset,offset));
      gl_FragColor=vec4(.007,.008,.037,.57*falloff*falloff);
      #include <colorspace_fragment>
    }`
  })
  this.blobs=new T.InstancedMesh(new T.PlaneGeometry(2,2).rotateX(-PI/2),contact,96)
  this.blobs.frustumCulled=false;this.scene.add(this.blobs)
  this.marker=new T.Mesh(new T.RingGeometry(.38,.45,32).rotateX(-PI/2),new T.MeshBasicMaterial({color:0xffdf78,transparent:true,opacity:.9}))
  this.scene.add(this.marker)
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
   this.harbor?.dispose();this.harbor=null
   this.midnight?.dispose();this.lots?.dispose();this.lots=null;this.world.userData.dispose?.();this.scene.remove(this.world,this.fieldRoot)
   for(const g of this.actors.values()){g.userData.dispose?.();this.scene.remove(g)}
   this.actors.clear();this.fx.clear();this.angling.clear();this.hits.length=0
  }
  this.inside=indoors(id);this.id=id;this.deep=isDepth(id);this.biome=depthPort(id)
  this.sky.set(this.biome,this.deep)
  this.world=buildWorld(id,this.profile.q,this.state.landings)
  this.world.userData.reduceMotion=this.profile.reduceMotion
  this.fieldRoot=new T.Group();this.field=new Field(this.fieldRoot);this.scene.add(this.world,this.fieldRoot)
  if(id==='harbor')this.harbor=new HarborBattleLayer(this.world,this.profile.reduceMotion)
  if(id==='harbor')this.lots=new HomesteadLayer(this.fieldRoot)
  if(id==='gale')this.lots=new SiegeLayer(this.fieldRoot)
  if(id==='settlement')this.lots=new SettlementLayer(this.fieldRoot,this.profile.reduceMotion)
  this.midnight=new Midnight(this.fieldRoot,id,this.profile)
  if(id!=='sea')audio.zone(this.inside?'interior':id)
  this.first=true;this.shake=0;this.freeze=0
  this.orbit=0;this.intro=0;this.seenBoss=null;this.springPitch=0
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
  if(this.blobs.count<this.blobs.instanceMatrix.count)
   this.blobs.setMatrixAt(this.blobs.count++,matrix.makeScale(r*1.6,1,r*1.27).setPosition(x,y,z))
 }
 person(a,dt,local=false,npcIndex=-1){
  const npc=npcIndex>=0
  // Stance, death and emotes are animation changes on the same body.
  // A mount or skiff owns its passenger and releases it when dismounted.
  const roster=!npc&&a.look
  const riding=!!a.mount||a.zone==='sea'
  const variant=npc?'npc':[roster?'roster:'+travelerKey(a.look):'class',a.job,a.outfit,outfitKey(a),a.gear,a.mount,a.zone].join('|')
  const g=this.actor(a.id,variant,()=>{
    if(npc)return villager(a,npcIndex,this.profile.reduceMotion)
    const m=roster?createTraveler(a.look,{...a,remote:!local,reduceMotion:this.profile.reduceMotion}).group:dress(hero(a.job,1.86),a)
    return riding?rider(m,a,this.profile.reduceMotion):m
  })
  const gap=Math.hypot(g.position.x-a.x,g.position.z-a.z)
  const k=g.newborn||gap>3?1:1-exp(-dt*(local?28:17))
  g.position.lerp(v.set(a.x,.048,a.z),k)
  g.rotation.y+=wrap(a.yaw-g.rotation.y)*(g.newborn?1:1-exp(-dt*18))
  g.newborn=false;g.visible=!a.travel
  const u=g.userData
  u.fight?.(a.mode==='fight'||!!a.duel&&!a.duel.naval)
  if(a.hp<=0)u.play('death')
  else if(a.roll>0)u.play('roll')
  else if(a.hit>0)u.play('hit')
  else if(a.attack>0)u.play('attack')
  else if(a.block)u.play('block')
  else if(a.moving)u.play(npc?'walk':'run')
  else u.play('idle')
  if(a.gestureUntil>this.state.time&&a.gesture==='Cheer')g.position.y+=.25*Math.abs(sin(this.state.time*8))
  if(npc)u.watch?.(this.state.self,a)
  if(roster&&!riding)u.update(dt,gap*k,a.gestureUntil>this.state.time&&a.gesture==='Wave')
  else if(a.zone==='sea')u.update(dt,this.state.time,a)
  else u.update(dt)
  if(g.visible&&a.zone!=='sea')this.shadow(g.position.x,g.position.z)
  return g
 }
 event(e){
  if(e.battle&&!this.state?.harborBattle)return
  if(!Number.isFinite(e.x)||e.zone!==this.id)return
  if(e.type==='iona'){ionaCast(this,e);return}
  const d=dist(e,this.state.self)
  if(d>30&&!e.boss)return
  if(e.type==='landed'){this.angling.land(e,this.state,this.profile);return}
  if(e.zone==='sea'&&navalEvent(this,e,audio))return
  this.fx.event(e)
  if((d<17||e.boss)&&!(e.type==='death'&&e.boss))
   audio.play(e.type==='attack'&&e.heavy?'breaker':e.type==='phase'?'boss':e.type)
  if(!this.profile.reduceMotion){
   if(e.type==='victory'){this.freeze=.078;this.shake=.34;this.orbit=2.5;this.intro=0}
   if(e.type==='startle'&&e.who===this.state.self.id)this.shake=.42
  }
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
  let best=null,distance=Infinity,hit=null,nearest=Infinity
  ray.setFromCamera({x:x/innerWidth*2-1,y:1-y/innerHeight*2},this.camera)
  for(const m of s.enemies){
   if(!m.hp||dist(s.self,m)>18)continue
   const height=this.actors.get(m.id)?.userData.height||2
   const a=this.project(m.x,(m.y||0)+height*.53,m.z),b=this.project(m.x,m.y||0,m.z)
   // At eye height, a close enemy can fill the screen with both feet
   // cropped. Hit-test its upright capsule before adding distant tap slop.
   const width=Math.min(height*.25,m.boss?1.32:.52),base=m.y||0
   foot.set(m.x,base+width,m.z)
   crown.set(m.x,base+height-width,m.z)
   if(ray.ray.distanceSqToSegment(foot,crown,contactPoint)<width*width){
    const depth=contactPoint.distanceTo(this.camera.position)
    if(depth>.02&&depth<nearest){hit=m;nearest=depth}
    continue
   }
   if(!a||!b)continue
   const r=T.MathUtils.clamp(Math.abs(a.y-b.y),20,m.boss?105:53)
   const d=Math.hypot((a.x-x)/(r*.84),(a.y-y)/(r*1.22))
   if(d<=1&&d<distance){best=m;distance=d}
  }
  return hit||best
 }
 pick(x,y){
  ray.setFromCamera({x:x/innerWidth*2-1,y:1-y/innerHeight*2},this.camera)
  return ray.ray.intersectPlane(floor,new T.Vector3())
 }
 tag(point,txt,cls,sub='',ratio=null,action=null){
  if(!point||point.y<18||point.y>innerHeight-16)return
  if(action&&action.action!=='lock'){
   const pad=Math.min(108,txt.length*3.45+11)
   point.x=T.MathUtils.clamp(point.x,pad,innerWidth-pad)
  }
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
  // The extra speaker now occupies the outside of the HUD strip. Give
  // clickable world labels a text-width margin around its touch targets.
  const covered=at=>at.x>innerWidth-(this.profile.touch?210:345)&&at.y<(this.profile.touch?270:255)
  this.angling.update(this,s,dt)
  const landed=this.angling.entries.some(c=>c.e.who===p.id)
  if(!p.travel){
   if(!p.duel)for(const q of points(s)){
    if((landed||this.angling.aim||p.fishing)&&(p.zone==='sea'||q.action==='fish'))continue
    const d=dist(q,p)
    if(q.action==='bell'&&p.zone==='hourcourt'&&!p.catalog?.['bell:seal']&&q.id!=='return'&&d>q.range)continue
    if(q.action==='plot'&&!p.plots[q.id].ready&&(!p.plots[q.id].crop||d>4.5))continue
    const person=q.action==='talk'||q.npc,door=q.action==='enter',bed=q.action==='plot'
    const main=q.action==='ferry', tagDist=q.action==='witness'?18:q.action==='bell'?14:q.action==='reward'?21:q.action==='depth'?17:main?25:q.action==='frontier'?12:q.action==='siege'||q.action==='survey'?12:q.action==='cross'?14:door?13:bed?6:person?9:6
    if(d>(mobile&&!main?tagDist*.73:tagDist))continue
    if(this.inside&&d<q.range)continue
    if(q.id==='return'&&q.action==='depth'&&d<3)continue
    const y=q.action==='settle'&&q.id==='lodge'?4.8:q.id==='portal'?3.1:q.id==='altar'?2.6:person?2.52:door?2.5:bed?1:1.75
    // Anchor the ferry label on the planks, below the arriving traveler.
    const at=main&&d<6?this.project(q.x,.28,q.z+1.4):this.project(q.x,y,q.z)
    if(!at||at.y<78||mobile&&at.y<106||covered(at))continue
    if(q.action==='reward'&&q.id!=='chest'&&at.x<320&&at.y<204)at.y=213
    const crop=bed?p.plots[q.id]:null
    const text=bed?(crop.ready?'Harvest':plotSeconds(p,crop)+'s'):q.name
    this.tag(at,text,person?'friend':bed?'crop':'place','',null,q)
   }
   for(const a of [p,...s.players]){
    if(a.travel)continue
    const active=a.gestureUntil>s.time
    if(p.duel?.rival===a.id){
     this.tag(this.project(a.x,p.duel.naval?3.45:2.45,a.z),a.name,'foe locked',a.duel?.guard>0?'Guarded':'',a.duel?a.duel.hp/a.duel.maxHp:null)
     continue
    }
    if(p.duel)continue
    if(a.id!==p.id||active)this.tag(this.project(a.x,a.mount?3.25:a.zone==='sea'?2.75:2.3,a.z),active?a.gesture:a.name,active?'speech':p.zone==='arena'?'foe locked':s.mate?.id===a.id?'peer paired':'peer',a.museumTitle||'',p.zone==='arena'||s.mate?.id===a.id?a.hp/a.maxHp:null,!p.arena&&!a.busy&&a.id!==p.id&&a.hp>0?{action:'challenge',id:a.id}:null)
   }
   if(!p.duel)for(const m of s.enemies){
    if(m.hp<=0||dist(m,p)>16)continue
    const lock=m.id===p.target
    if(!lock&&p.mode==='farm'&&p.z>15&&dist(m,p)>8)continue
    if(mobile&&!lock&&!m.boss&&dist(m,p)>(m.kind==='archer'?12:7))continue
    const height=this.actors.get(m.id)?.userData.height||2
    const at=this.project(m.x,(m.y||0)+height+.23,m.z)
    if(!at||at.y<82&&Math.abs(at.x-innerWidth/2)<170||!lock&&covered(at))continue
    const casting=m.state==='windup'&&m.windup>0
    this.tag(at,m.name.split(' · ')[0],
     'foe'+(lock?' locked':'')+(casting?' casting':''),casting?(m.tell||'Windup')+' · '+m.timer.toFixed(1)+'s':m.kind==='archer'?(dist(p,m)>12?'Close to 12 m':'Skyhook'):m.boss?'Phase '+m.phase:m.elite?'Elite':'',casting?Math.max(0,1-m.timer/m.windup):m.hp/m.maxHp,p.mode==='fight'?{action:'lock',id:m.id}:null)
   }
   for(const n of this.hits){
    n.life-=dt
    const at=this.project(n.x+n.off,(n.y||0)+2.15+(1-n.life)*1.65,n.z)
    if(at&&n.tag==='Iona'){at.x+=at.x<innerWidth-122?72:-72;at.y+=20}
    this.tag(at,
      n.type==='parry'?(n.dodge?'Dodge':'Parry'):(n.tag?n.tag+' ':'')+(n.type==='heal'?'+':'−')+n.amount,'number '+(n.type==='heal'?'good':n.tag==='Iona'?'iona':n.ally?'ouch':''))
   }
   this.hits=this.hits.filter(e=>e.life>0)
  }
  for(let i=this.used;i<this.labels.length;i++)this.labels[i].hidden=true
 }
 get cameraMode(){return this.lens.mode}
 get zoom(){return this.lens.zoom}
 get zoomMin(){return this.lens.zoomMin}
 get zoomMax(){return this.lens.zoomMax}
 get tilt(){return this.lens.pitch}
 set zoom(value){this.lens.magnify(value);this.angle=this.lens.yaw}
 setCamera(mode){
  const next=this.lens.set(mode)
  this.angle=this.lens.yaw;this.first=true
  return next
 }
 cycleCamera(){
  const next=this.lens.cycle()
  this.angle=this.lens.yaw;this.first=true
  return next
 }
 rotate(dx,dy){
  this.lens.rotate(dx,dy)
  this.angle=this.lens.yaw
 }
 placeCamera(s,main,ship,dt){
  const p=s.self,cam=this.camera,travel=p.travel
  if(this.lens.manual){
   const {x,y,z}=main.position
   const height=p.mount?2.53:p.zone==='sea'?(p.fleet?.hull==='turtle'?2.13:1.74):1.55
   const pose=this.lens.frame(x,y,z,height,cam.aspect,this.first||this.profile.reduceMotion?0:dt)
   if(main.userData.pov)main.userData.pov(pose.hide)
   else if(pose.hide)main.visible=false
   // Ease the change from an automatic shoulder offset without giving the
   // old lock-on any control over rotation after the first drag or pinch.
   if(this.first||this.profile.reduceMotion)this.handoff=null
   else if(this.following){
    const shift=cam.position.clone().sub(v.fromArray(pose.eye))
    this.handoff=shift.lengthSq()<16?shift:null
   }
   this.following=false
   cam.position.fromArray(pose.eye)
   this.focus.fromArray(pose.aim)
   if(this.handoff){
    this.handoff.multiplyScalar(exp(-dt*17))
    cam.position.add(this.handoff)
    this.focus.add(this.handoff)
    if(this.handoff.lengthSq()<.00001)this.handoff=null
   }
   if(p.zone==='sea'&&pose.hide){
    // The navigator stands beside the mast, with a clear line over the bow.
    cam.position.x+=.36*cos(main.rotation.y)
    cam.position.z-=.36*sin(main.rotation.y)
    this.focus.x+=.36*cos(main.rotation.y)
    this.focus.z-=.36*sin(main.rotation.y)
   }
   if(cam.fov!==pose.fov){cam.fov=pose.fov;cam.updateProjectionMatrix()}
   cam.lookAt(this.focus)
   return
  }
  main.userData.pov?.(false)
  const rival=p.duel&&s.players.find(a=>a.id===p.duel.rival)
  const target=rival||(p.zone==='arena'?s.players:s.enemies).find(m=>m.id===p.target&&m.hp>0)
  const inside=this.inside,fight=p.mode==='fight'&&!inside
  if(target&&(!rival||dist(p,rival)>2)){
   this.angle+=wrap(atan2(p.x-target.x,p.z-target.z)-this.angle)*(1-exp(-dt*3.8))
  }
  const u=main.position,look=vec(u.x,p.mount?1.45:.9,u.z)
  const narrow=cam.aspect<1
  const boss=fight&&!p.duel&&s.enemies.find(a=>a.hp&&(a.boss||a.skin==='collector')&&dist(p,a)<11)
  if(boss&&boss.id!==this.seenBoss&&!this.profile.reduceMotion){
   this.seenBoss=boss.id;this.intro=1.2
  }
  const surf=p.zone==='sea'&&(p.startled>0||whirlpools.some(a=>dist(a,p)<a.radius+1.5))
  const preset=this.orbit?'VictoryOrbit':this.intro&&boss?'BossIntro':surf?'Surf':p.zone==='sea'?'Sail':this.deep?'Dungeon':''
  // Look over the near awning in the market squares. Keep manual orbit.
  const market=p.zone==='harbor'&&(Math.abs(p.x)>23||p.z< -22)
  const [fov,tilt,length]=tuning.camera[preset]||[inside?44:54,inside?.77:fight?.35:market?.74:narrow?.335:.273,p.mount?15.5:inside?12.6:fight?(boss?14.5:target?12.1:11.4):12.55]
  const snap=this.first||cam.position.distanceToSquared(main.position)>1600
  const smoothing=snap?1:1-exp(-dt*7)
  const punch=(p.zone==='sea'&&p.boosting&&!p.duel&&!this.profile.reduceMotion?6:0)+(this.orbit>2.1?11*(this.orbit-2.1)/.4:0)
  const next=ease(cam.fov,fov+punch,smoothing)
  if(Math.abs(next-cam.fov)>.002){cam.fov=next;cam.updateProjectionMatrix()}
  // Keep both ends of the fishing line visible above a pier or a skiff.
  const castView=p.zone==='sea'&&!p.duel&&(this.angling.aiming||p.fishing||this.angling.entries.some(c=>c.e.who===p.id))
  this.springPitch=ease(this.springPitch,castView?.86:target&&!this.intro&&!this.orbit?Math.max(.45,tilt):tilt,smoothing)
  const gap=rival&&!inside?Math.min(26,dist(p,rival)):0
  const radius=(length+gap*.42)*(narrow?1.16:1)
  if(this.orbit&&!p.moving)this.angle+=dt*.52*sin(this.orbit*PI/2.5)
  if(fight){look.y=target?.y>1?2.15:boss?1.66:1.08
   look.x+=cos(this.angle)*(narrow?.34:1.14)
   look.z-=sin(this.angle)*(narrow?.34:1.14)
  }
  const pitch=T.MathUtils.clamp(p.duel?.naval?.65:this.springPitch,.19,1.22)
  const lead=inside?0:castView?.9:p.zone==='sea'?2.1:fight?2.3:1.15
  look.x-=sin(this.angle)*lead;look.z-=cos(this.angle)*lead
  if(inside){look.set(u.x*.44,.67,u.z*.44-.5)}
  if(gap){
   look.x=ease(look.x,(p.x+rival.x)*.5,.7)
   look.z=ease(look.z,(p.z+rival.z)*.5,.7)
  }
  const dest=vec(look.x+sin(this.angle)*radius*cos(pitch),look.y+radius*sin(pitch),look.z+cos(this.angle)*radius*cos(pitch))
  if(ship&&travel){
   const f=travel.t/voyage
   look.copy(ship.position);look.y=1.4
   dest.copy(look).add(vec(-9+f*4,4+sin(f*PI)*1.7,6.5+f*2))
  }
  const cameraPoint=this.focus
  spring(cam.position,dest,this.eyeSpeed,dt,snap)
  spring(cameraPoint,look,this.focusSpeed,dt,snap)
  cam.lookAt(cameraPoint.x+this.shake*(Math.random()-.5),cameraPoint.y+this.shake*(Math.random()-.5),cameraPoint.z)
  if(surf&&p.startled>0&&!this.profile.reduceMotion)cam.rotateZ(.052*sin(p.startled*13)*p.startled/tuning.spinner.wobble)
  this.following=true
  cam.getWorldDirection(v)
  this.lens.follow(atan2(-v.x,-v.z),atan2(-v.y,Math.hypot(v.x,v.z)),radius/(narrow?1.16:1))
 }
 frame(s,dt,goal){
  this.state=s
  const p=s.self
  if(this.id!==p.zone)this.enter(p.zone)
  if(this.profile.changed)this.resize()
  this.freeze=Math.max(0,this.freeze-dt)
  this.orbit=Math.max(0,this.orbit-dt);this.intro=Math.max(0,this.intro-dt)
  const step=dt*(this.freeze?.05:this.orbit>1.6?ease(.24,1,(2.5-this.orbit)/.9):1)
  this.shake*=exp(-dt*11)
  for(const g of this.actors.values())g.present=false
  this.blobs.count=0
  const main=this.person(p,step,true)
  for(const a of s.players)this.person(a,step)
  const quality=this.profile.q
  const townsfolkRadius=s.harborBattle?Math.max(20,14+quality*15):11+quality*6+12*T.MathUtils.smoothstep(quality,.52,1)
  for(const n of bellCast(p))this.person(n,step,false,24)
  if(p.zone==='harbor')npcList(s).forEach((n,i)=>{
   if(s.harborBattle){
    const m=s.enemies.find(m=>m.villager===n.id)
    if(!m||(!m.hp&&m.death>.65))return
    Object.assign(n,m,{moving:m.state==='chase'||m.state==='patrol',attack:m.state==='strike'?.25:0})
   }
   if(dist(n,p)<townsfolkRadius+(this.actors.has(n.id)?1.45:0))this.person(n,step,false,i)
  })
  if(p.zone==='harbor'&&!s.harborBattle){
   // Animate the nearby square only. The trade position never moves.
   for(const m of traders){
    const radius=10+quality*7+(this.actors.has(m.id)?1.1:0)
    if(Math.abs(m.x-p.x)>radius||dist(m,p)>radius)continue
    const yaw=m.yaw+sin(s.time*.75+m.index)*.26
    this.person({...m,yaw},step,false,m.index+9)
   }
  }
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
   if(m.structure||m.villager||!m.hp&&m.death>.65)continue
   // A solitary champion should be visible from the castle landing even
   // on Eco. Normal patrols keep the quality-dependent distance cut.
   if(!m.boss&&!m.elite&&dist(m,p)>14+this.profile.q*13)continue
   const g=this.actor(m.id,m.kind,()=>creature(m.kind,m.skin))
   g.userData.update(m,step)
   if(m.hp&&m.y<1)this.shadow(m.x,m.z,m.boss?1.38:.56)
  }
  this.midnight.update(s);this.field.update(s,s.time);this.lots?.update(s,step)
  this.marker.visible=!!goal
  if(goal){this.marker.position.set(goal.x,.095,goal.z);this.marker.scale.setScalar(1+sin(s.time*5)*.12)}
  if(p.zone==='sea'){
   if(p.z< -160)this.north=true
   if(p.z> -152)this.north=false
   audio.zone(p.duel?'skirmish':this.north?'icewater':'sea')
  }
  const cam=this.camera,travel=p.travel
  const ship=this.world.userData.ferry
  if(ship&&!travel)ship.position.copy(this.moored)
  if(ship&&travel){
   const f=travel.t/voyage
   ship.position.z=this.moored.z+f*f*17;ship.position.x=this.moored.x+f*1.8
   main.visible=true;main.position.copy(ship.position).add(v.set(-.5,.64,1.51))
  }
  followIona(this,main,ship,step)
  this.blobs.instanceMatrix.needsUpdate=true
  for(const [id,g] of this.actors)if(!g.present){g.userData.dispose?.();this.scene.remove(g);this.actors.delete(id)}
  this.placeCamera(s,main,ship,dt)
  cam.userData.eyeLevel=this.lens.first
  this.world.userData.update(s.time,step,p,cam,this.profile.q)
  cam.updateMatrixWorld(true)
  if(p.zone==='harbor'){
   // A skinned villager has several animated meshes. Cull the entire rig
   // with one conservative bound, without changing proximity or labels.
   visibleArea.setFromProjectionMatrix(matrix.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse))
   for(const g of this.actors.values())if(g.variant==='npc'&&g.visible){
    personBound.center.copy(g.position)
    personBound.center.y+=1.
    g.visible=visibleArea.intersectsSphere(personBound)
   }
  }
  this.first=false
  this.sky.update(s,s.time,this.profile.q,cam);this.harbor?.update(s,dt,this.sky);this.fx.update(s,step,this.profile.q)
  this.annotate(s,dt)
  if(p.zone!=='sea'&&p.moving&&s.time-this.lastStep>(p.mount?.22:.31)){audio.play('step');this.lastStep=s.time}
  this.post.draw(this.profile.q>.69,this.sky,this.profile)
 }
}
