import * as T from 'three'
import {houses} from '../map.js'

const {sin,cos,min,max,PI}=Math
const clamp=u=>max(0,min(1,u))
const dusk=new T.Color(0x73425c),night=new T.Color(0x201a39),sunset=new T.Color(0xff9a64)
const stone=[0x57465c,0x775c62,0x393345,0xa08378,0x832f32]

// Each facade is an independent mesh in the village compiler. Collapse the
// original mesh in-place and restore its precise authored scale on recovery.
// Three bounded batches cover the worst case of all seven ruins in view.
export class HarborBattleLayer {
 constructor(world,reduceMotion=false){
  this.world=world
  this.reduced=reduceMotion
  this.parts=houses.map(({id,x,z},i)=>{
   const mesh=world.getObjectByName(id)
   return {id,x,z,i,mesh,scale:mesh?.scale.clone(),fallen:false,rise:-10}
  })
  this.item=new T.Object3D()
  this.color=new T.Color()
  this.group=new T.Group()
  world.add(this.group)
  const batch=(geo,mat,limit)=>{
   const mesh=new T.InstancedMesh(geo,mat,limit*houses.length)
   mesh.frustumCulled=false
   mesh.count=0
   mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
   this.group.add(mesh)
   return mesh
  }
  this.stones=batch(new T.BoxGeometry(),new T.MeshLambertMaterial(),58)
  this.fire=batch(new T.OctahedronGeometry(1),new T.MeshBasicMaterial(),18)
  this.soot=batch(new T.DodecahedronGeometry(1),new T.MeshBasicMaterial({transparent:true,opacity:.39,depthWrite:false}),7)
  this.storm=0
  this.time=0
 }
 piece(mesh,x,y,z,w,h,d,a,b,c,color){
  const o=this.item,i=mesh.count++
  o.position.set(x,y,z)
  o.scale.set(w,h,d)
  o.rotation.set(a,b,c)
  o.updateMatrix()
  mesh.setMatrixAt(i,o.matrix)
  mesh.setColorAt(i,this.color.setHex(color))
 }
 rubble(part,hp,t,age){
  const {x,z,i}=part
  if(!hp){
   // Broken rafters and masonry fill the original collision footprint.
   const rise=clamp((age-.1)*2)
   for(let k=0;k<29&&rise>0;k++){
    const a=k*2.39996+i,r=Math.sqrt((k+.8)/29)
    const beam=k%6===0
    const h=rise*(.39+.19*(k%4)+.88*(1-r))
    this.piece(this.stones,x+cos(a)*r*2.7,.4*h,z+sin(a)*r*2.33,beam?.36:1.3,h,beam?2.9:1.36,
     .36*sin(k*.7),a,beam?.31:.63*cos(a),beam?0x38262a:stone[k%stone.length])
   }
   if(age<1.7)for(let k=0;k<27;k++){
    const u=age-.04*(k%5),a=k*2.4+i,r=1+u*(2+k%4)
    const h=2.55+k%3+u*(2.3+k%6)-11*u*u
    if(u<0||h<0)continue
    this.piece(this.stones,x+cos(a)*r,h,z+sin(a)*r,.43,.31,.69,a+u*6,u*8,k*7,stone[k%stone.length])
   }
  }
  if(hp>.55)return
  for(let k=0;k<(hp?3:7);k++){
   const a=k*2.4+i,r=hp?1.9:1.45
   const X=x+cos(a)*r,Z=z+sin(a)*r,Y=hp?3.7:1.07
   const f=.64+.19*sin(t*9+k*35)+.17*sin(t*13+k)
   const u=(t*.37+.618*k)%1,s=.72*sin(PI*u)
   this.piece(this.soot,X+u*u*1.9,Y+.67+u*5,Z+.52*u,s,s*1.31,s,a,u*2,u,0x403548)
   this.piece(this.fire,X,Y+f*.4,Z,.39,f*1.35,.48,.25,a,.14*sin(t*4+k),0xff662e)
   this.piece(this.fire,X+.22,Y+f*.32,Z+.18,.21,f*.84,.29,.12,a,.22,0xffcf6e)
  }
 }
 update(s,dt,sky){
  const battle=s.harborBattle
  const now=this.time=max(s.time,min(s.time+.09,this.time+dt))
  this.storm+=((battle?1:0)-this.storm)*(1-Math.exp(-dt*3.3))
  if(this.storm>.001){
   const amount=this.storm,u=sky.vault.u
   sky.hemi.intensity*=1-.33*amount
   sky.sun.intensity*=1-.42*amount
   sky.sun.color.lerp(sunset,amount*.84)
   sky.scene.fog.density*=1+.54*amount
   u.horizonTint.value.lerp(dusk,.84*amount)
   sky.scene.fog.color.copy(u.horizonTint.value)
   u.topTint.value.lerp(night,amount*.94)
   u.highSun.value.lerp(sunset,amount*.8)
   u.day.value*=1-.68*amount
   u.storm.value=max(u.storm.value,.93*amount)
   if(!this.reduced&&amount>.21){
    const f=sky.dust.material.uniforms
    f.col.value.setHex(0xff9660)
    f.speed.value=-1.38
    f.radius.value=3.45
    sky.dust.geometry.setDrawRange(0,350)
   }
  }
  for(const m of this.group.children)m.count=0
  for(const part of this.parts){
   const {mesh,scale,id,i}=part
   if(!mesh)continue
   const state=battle&&s.enemies.find(m=>m.structure===id)
   const fallen=!!state&&!state.hp
   if(part.fallen&&!fallen)part.rise=now
   part.fallen=fallen
   const age=this.reduced||!state?10:max(0,now-state.hitAt)
   const collapse=fallen?clamp(age*1.38):0
   const rise=this.reduced?1:clamp((now-part.rise)*1.35)
   mesh.visible=collapse<1
   mesh.scale.y=scale.y*max(.001,rise*(1-collapse*collapse))
   mesh.rotation.z=sin(age*31)*clamp(1-age*2.8)*.038+collapse*.27*(i%2?1:-1)
   mesh.rotation.x=-collapse*.2
   if(state&&state.hp<state.maxHp)this.rubble(part,state.hp/state.maxHp,this.reduced?0:now,age)
  }
  for(const m of this.group.children)if(m.count){
   m.instanceMatrix.needsUpdate=true
   m.instanceColor.needsUpdate=true
  }
 }
 dispose(){
  this.group.removeFromParent()
  for(const m of this.group.children){m.dispose();m.geometry.dispose();m.material.dispose()}
 }
}
