import * as T from 'three'
import {villager} from './folk.js'
import {valid} from '../navigation.js'
import {depthFree} from '../depth-plan.js'
import {collidesDecor} from '../homestead.js'
import {blockedByProp} from '../combat.js'
import {ionaStance} from '../iona.js'

const {sin,cos,atan2,hypot,PI,exp}=Math
const key='iona:ally',gold=0xffd06b,ice=0x61ffec,castTime=.43
const point=new T.Vector3()

// The final court restores the missing hour. Twelve gilt markers and
// four sea-glass points revolve behind her shoulders in one shared mesh.
let dial
function aureole(){
 if(!dial){
  const pos=[],tints=[]
  const face=(c,...vertices)=>{
   const tint=new T.Color(c)
   for(const [a,r] of vertices){
    pos.push(sin(a)*r,cos(a)*r,0)
    tints.push(tint.r,tint.g,tint.b)
   }
  }
  for(let i=0;i<48;i++){
   const a=i*PI/24,b=(i+1)*PI/24
   face(gold,[a,.56],[a,.579],[b,.579],[a,.56],[b,.579],[b,.56])
   if(i%4===0){
    const left=[a-.084,.57],right=[a+.084,.57]
    face(gold,left,right,[a,.493])
    face(i%12?gold:ice,left,right,[a,i%12?.66:.761])
   }
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  geo.setAttribute('color',new T.Float32BufferAttribute(tints,3))
  dial=new T.Mesh(geo,new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide}))
  dial.name='Iona · Twelve hours'
  dial.position.set(0,.421,-.431)
 }
 return dial.clone()
}

function princess(reduceMotion){
 const model=villager({id:'iona',name:'Princess Iona',color:0x317872},24,reduceMotion)
 const u=model.userData
 u.staff=model.getObjectByName('iona · tool')
 u.cast=0
 return model
}

// Try the free shoulder first, then the other shoulder or single file.
// Short swept segments keep the model on this side of shelves and gates.
const offsets=[[-1.33,-.64],[1.33,-.64],[0,-1.47],[-1.14,.61],[1.14,.61],[0,1.24],[0,-.72]]
function formation(s,g,dt,pet){
 const p=s.self,v=g.position,a=sin(p.yaw),b=cos(p.yaw)
 const clear=(x,z)=>valid(p.zone,x,z)&&depthFree(p,x,z)&&!collidesDecor(p,x,z)&&!blockedByProp(s,p.zone,x,z)
 let x=p.x,z=p.z,fallback=false
 for(const [side,back] of offsets){
  const dx=b*side+a*back,dz=b*back-a*side
  if(!clear(p.x+dx,p.z+dz)||!clear(p.x+dx*.5,p.z+dz*.5))continue
  if(pet?.present&&hypot(pet.position.x-p.x-dx,pet.position.z-p.z-dz)<.84){
   if(!fallback){x=p.x+dx;z=p.z+dz;fallback=true}
   continue
  }
  x=p.x+dx;z=p.z+dz
  break
 }
 const dx=x-v.x,dz=z-v.z,gap=hypot(dx,dz)
 const k=1-exp(-dt*9)
 // On a reversal, skirt the player instead of walking through the helm.
 let nx=v.x+k*dx,nz=v.z+k*dz
 const near=hypot(nx-p.x,nz-p.z)
 if(near<.8&&gap>.8){
  const a=atan2(nx-p.x,nz-p.z)+dt*5
  nx=p.x+.83*sin(a);nz=p.z+.83*cos(a)
 }
 const snap=g.newborn||gap>4||!clear(nx,nz)
 v.set(snap?x:nx,.048,snap?z:nz)
 const u=g.userData,walking=!snap&&gap>.134
 const target=u.cast?u.aim:p.target&&s.enemies.find(m=>m.id===p.target&&m.hp>0)
 const yaw=target?atan2(target.x-v.x,target.z-v.z):walking?atan2(dx,dz):
  p.alert>0?p.yaw:atan2(p.x-v.x,p.z-v.z)
 const delta=yaw-g.rotation.y
 g.rotation.y+=atan2(sin(delta),cos(delta))*(snap?1:1-exp(-dt*15))
 return walking
}

// Iona is a local party member. The host resolves her attacks and healing,
// independent of camera position, graphics quality and frame rate.
export function followIona(view,main,ship,dt){
 const s=view.state,p=s.self,stance=ionaStance(p)
 if(stance==='rest'||p.zone==='arena'||(p.duel&&!p.duel.ambush)||p.travel&&!ship)return
 const reduced=view.profile.reduceMotion
 const g=view.actor(key,'ally',()=>princess(reduced)),u=g.userData
 let walk=false
 if(p.zone==='sea'){
  // All refits share the same pitching hull and helm. Copy its pose, so
  // the passenger stays in the actor pool when the player changes outfits.
  const hull=main.children[0],turtle=p.fleet?.hull==='turtle'
  hull.localToWorld(g.position.set(.34,turtle?.645:.102,-1.043))
  hull.getWorldQuaternion(g.quaternion)
  g.rotateY(.36)
 }else if(p.travel){
  g.position.copy(ship.position).add(point.set(.55,.64,1.51))
  g.rotation.set(0,-.32,0)
 }else{
  walk=formation(s,g,dt,view.actors.get('pet'))
  view.shadow(g.position.x,g.position.z,.44)
 }
 g.newborn=false
 u.play(walk?'run':'idle')
 u.update(dt)
 // Lift the scepter independently of the gait. The resident rig resets
 // both arm and tool pitch every frame, including when casting on deck.
 const lift=u.cast>0?sin(PI*u.cast/castTime):0
 u.staff.parent.rotation.x-=lift*(reduced?.42:1.04)+(stance==='guard'?.23:0)
 u.staff.rotation.x+=lift*(reduced?.24:.77)
 u.cast=Math.max(0,u.cast-dt)
 if(p.catalog?.['bell:finale']){
  if(!u.dial){
   u.dial=aureole()
   g.getObjectByName('iona · body').add(u.dial)
  }
  u.dial.rotation.z=reduced?0:-s.time*PI/30
 }
 return g
}

export function ionaCast(view,e){
 const g=view.actors.get(key),p=view.state.self
 if(!g||e.zone!==p.zone||e.who!==p.id||!Number.isFinite(e.x+e.z))return
 const u=g.userData,heal=e.kind==='heal'
 u.cast=castTime
 u.aim={x:e.x,z:e.z}
 if(view.profile.reduceMotion)return
 // Reuse the existing finite effect batches. Start each ray at the
 // moving clock face, including when the helm is heeling in rough seas.
 const {x,y,z}=u.staff.localToWorld(point.set(0,.8,0))
 const fx=view.fx,yaw=atan2(e.x-x,e.z-z)
 fx.mark(x,y,z,6,.59,heal?ice:gold,.4,yaw,0)
 if(heal)fx.spray(x,y,z,'cross',5,ice,1.3,1.1,.103,.56,.3)
 else fx.event({type:'attack',bolt:'star',yaw,x:x-.66*sin(yaw),y:y-1.38,z:z-.66*cos(yaw),
    tx:e.x,ty:(e.y||0)+.91,tz:e.z})
}
