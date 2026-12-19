// A separate mesh per structural tier keeps the skyline cheap to render and
// lets the actual walls, cupolas and roofs shear apart on the final impact.
import * as T from 'three'
import {workspace} from './compiler.js'
import {lantern} from './honeybell/village.js'
import {flight,quarters} from '../siege.js'

const {PI,sin,cos,min,max}=Math
const stone='#64657a',cream='#ebcb99',gold='#efba4e',brass='#bd7537',slate='#1a4353',jade='#207374',aqua='#44b1a3',
      coal='#352d3e',wood='#87523f',silk='#c53444',glass=[1.25,.79,.29],spark=[.32,1.23,1.38]
const clamp=x=>min(1,max(0,x))
function clock(f,y,z,r){
  f.ring(0,y,z,r,r,slate,20)
  f.ring(0,y,z+.02,r,r*.13,gold,20)
  for(let i=0;i<12;i++){
    const a=i*PI/6
    f.rod([.68*r*sin(a),y+.68*r*cos(a),z+.04],[.82*r*sin(a),y+.82*r*cos(a),z+.04],.024,glass)
  }
  f.rod([0,y,z+.07],[-.39*r,y+.32*r,z+.07],.042,gold)
  f.rod([0,y,z+.07],[.27*r,y+.61*r,z+.07],.035,glass)
  f.jewel(0,y,z+.07,.093,.23,glass)
}
function wall(f,side){
  for(const j of [-1,1]){
    const x=1.61*j
    f.box(x,0,2.01,.44,2.86,.19,cream)
    for(let i=0;i<5;i++)f.box(x,.16+i*.54,2.1,.48,.37,.12,i%2?'#b59378':'#c49977')
  }
  f.box(0,.15,2.01,2.59,2.61,.09,slate)
  if(side===0){
    f.box(0,0,2.08,1.38,2,.12,wood)
    for(const d of [-1,1]){
      f.box(.7*d,0,2.13,.11,2.17,.12,gold)
      f.ring(.2*d,.88,2.16,.085,.036,gold)
      lantern(f,1.08*d,1.53,2.27,1.27)
      f.tri([d*1.43,2.79,2.32],[d*.67,2.79,2.32],[d*1.1,1.86,2.32],silk)
    }
    f.box(0,0,2.16,.045,1.95,.035,coal)
    for(let j=0;j<3;j++)f.box(0,.22+j*.7,2.14,1.27,.073,.065,brass)
    clock(f,2.32,2.2,.48)
  }else{
    for(const x of [-.75,0,.75]){
      f.facing(x,.9,2.08,.54,1.28,.04,glass)
      f.facing(x,.82,2.13,.065,1.41,.04,brass)
    }
    for(const y of [.8,1.5,2.22])f.box(0,y,2.12,2.4,.093,.12,brass)
  }
}
function hall(f){
  f.box(0,0,0,4,2.93,4,cream)
  for(let i=0;i<4;i++)wall(f.rotate(i*PI/2),i)
  f.box(0,2.82,0,4.46,.23,4.46,slate)
  f.box(0,3.05,0,4.54,.11,4.54,gold)
}
function crown(f,id){
  if(id==='forge'){
    for(let i=-1;i<=1;i++){
      const h=i?1.6:2.5,x=i*1.16
      f.spire(x,0,0,.53,h,wood,.39,10)
      for(const y of [.29,h-.29,h])f.spire(x,y,0,.48,.15,brass,.48,10)
      f.spire(x,h+.15,0,.43,.12,silk,0,10)
      f.jewel(x,h+.21,0,.23,.43,glass)
    }
  }else if(id==='tower'||id==='bell'){
    f.box(0,0,0,1.78,1.61,1.78,cream)
    for(let i=0;i<4;i++){
      const g=f.rotate(i*PI/2)
      if(id==='tower')clock(g,.82,.91,.678)
      else{
        g.ring(0,.83,.92,.66,.66,slate)
        g.ring(0,.83,.94,.65,.055,gold)
        g.spire(0,.62,.99,.33,.46,gold,.17)
        g.jewel(0,.52,.99,.089,.19,glass)
        for(const d of [-1,1])g.box(.73*d,.02,.92,.096,1.62,.14,brass)
      }
    }
    f.spire(0,1.58,0,1.46,.22,slate,1.6,8)
    f.spire(0,1.8,0,1.58,1.58,jade,.31,8)
    f.spire(0,3.35,0,.33,1.25,gold,0,8)
    f.jewel(0,4.6,0,.19,.49,glass)
  }else if(id==='observatory'){
    for(let i=0;i<5;i++){
      const r=1.42-i*i*.041
      f.spire(0,i*.28,0,r,.3,i%2?jade:aqua,r-.085*i,14)
    }
    f.jewel(0,1.22,0,.61,.72,gold)
    f.rod([0,1.03,0],[1.24,2.19,1.1],.21,brass,.36,10)
    f.rod([1.24,2.19,1.1],[1.41,2.36,1.25],.44,gold,.44,10)
    f.rod([1.41,2.36,1.25],[1.44,2.39,1.28],.35,spark,0,10)
  }else if(id==='mint'){
    f.spire(0,0,0,1.44,.85,slate,.9,8)
    f.spire(0,.84,0,.94,.14,gold,.94,8)
    f.jewel(0,1.56,0,.67,1.54,spark)
    for(const i of [0,1])f.rotate(i*PI/2).ring(0,1.6,0,.98,.093,gold,16)
  }else{
    f.box(0,.02,0,2.73,.51,1.87,stone)
    for(const x of [-.83,.83]){
      f.rod([x,.52,-.61],[x,1.33,1.57],.38,coal,.26,10)
      f.rod([x,1.31,1.48],[x,1.39,1.72],.32,gold,.32,10)
      f.rod([x,1.39,1.72],[x,1.41,1.76],.25,coal,0,10)
    }
    f.spire(0,0,0,.07,2.9,gold,.04)
    f.tri([0,2.83,0],[0,1.99,0],[1.34,2.62,-.21],silk)
  }
}
function roof(f){
  for(let j=0;j<4;j++){
    const half=2.38-j*.23,top=half-.28,y=j*.27
    for(let i=0;i<4;i++){
      const g=f.rotate(i*PI/2)
      g.quad([-half,y,half],[half,y,half],[top,y+.31,top],[-top,y+.31,top],j%2?jade:slate)
      g.rod([-half,y,half],[half,y,half],.04,j===0?gold:aqua)
      g.rod([half,y,half],[top,y+.31,top],.07,brass)
    }
  }
  f.box(0,1.08,0,2.93,.16,2.93,slate)
  f.box(0,1.24,0,2.84,.075,2.84,brass)
}
function rubble(f,rng){
  f.box(0,.26,0,4.43,.27,4.43,coal)
  for(let i=0;i<29;i++){
    const a=i*2.4,r=.31+1.65*rng()
    const g=f.at(r*cos(a),r*sin(a),a)
    g.box(0,.41,0,.55+rng()*.47,.33+rng()*(1.92-r*.76),.53,[stone,wood,coal,'#916964'][i%4])
    if(i%5===1)g.jewel(0,1.22,0,.27,.74,glass)
  }
  for(const d of [-1,1]){
    f.rod([d*1.41,.56,1.54],[d*2.16,2.32,-.43],.19,wood)
    f.rod([d*1.92,.55,-1.67],[d*1.24,1.65,.27],.25,slate)
    f.rod([d*1.92,.55,-1.67],[d*.17,2.03,-.78],.094,brass)
  }
}
function chest(f){
  f.box(0,0,0,1.16,.71,.77,wood)
  f.box(0,.41,0,1.22,.11,.82,gold)
  for(const d of [-.42,.42])f.box(d,0,0,.095,.75,.82,gold)
  f.jewel(0,.42,.45,.19,.39,spark)
  f.jewel(0,1.18,0,.21,.57,glass)
}
function cart(f){
  // Mara keeps both eyes on the gate through a set of shipwright’s goggles.
  const m=f.at(0,-.69),skin='#be7851'
  m.spire(0,.36,0,.37,.79,slate,.25,8)
  m.spire(0,1.01,0,.34,.16,silk,.27,8)
  m.spire(0,1.15,0,.21,.48,skin,.33,10)
  m.spire(0,1.57,0,.39,.17,jade,.37,10)
  m.spire(0,1.74,0,.37,.17,slate,.17,10)
  m.jewel(0,1.89,0,.19,.15,brass)
  m.box(0,1.57,.27,.62,.057,.28,gold)
  for(const d of [-1,1]){
    m.rod([d*.22,.98,0],[d*.57,1.02,.45],.127,jade,.092,7)
    m.jewel(d*.57,1.01,.47,.12,.23,wood)
    m.jewel(d*.24,1.34,-.12,.14,.68,coal)
    m.ring(d*.135,1.445,.296,.114,.114,slate)
    m.ring(d*.135,1.445,.30,.114,.026,gold)
    m.jewel(d*.135-.024,1.474,.31,.031,.067,spark)
  }
  for(const d of [-1,1]){
    f.ring(d*.88,.48,.18,.46,.095,gold)
    for(let i=0;i<8;i++)f.rod([d*.88,.48,.18],[d*.88+.41*sin(i*PI/4),.48+.41*cos(i*PI/4),.18],.033,wood)
    f.box(d*1.19,0,0,.095,2.37,.1,wood)
    lantern(f,d*1.19,1.69,.25,1.35)
  }
  f.box(0,.44,0,2.13,.47,.97,wood)
  f.box(0,.84,0,2.3,.13,1.08,gold)
  for(let i=-3;i<=3;i++){
    const x=i*.39,c=i%2?silk:cream
    f.quad([x-.2,2.49,-.8],[x+.2,2.49,-.8],[x+.2,2.15,.64],[x-.2,2.15,.64],c)
    f.tri([x-.2,2.15,.64],[x+.2,2.15,.64],[x,1.97,.71],c)
    f.jewel(x,1.1,0,.17,.3,i%3?coal:brass)
  }
}
function building(w,q){
  const angle=-Math.sign(q.x)*PI/2
  const part=(name,y,fn)=>w.part(q.name+' · '+name,q.x,q.z,fn,1,1,1,y,angle)
  const base=w.f.at(q.x,q.z,angle)
  base.box(0,.036,0,4.9,.26,4.9,stone)
  base.box(0,.29,0,4.56,.12,4.56,brass)
  const floors=[part('hall',.35,hall),part('roof',3.5,roof),part('finial',4.81,f=>crown(f,q.id))]
  const ruins=part('rubble',0,f=>rubble(f,w.rng))
  const treasure=w.part('Bonded chest',q.front,q.z,chest,1,1,1,.12,angle)
  const broken=part('breach',.42,f=>{
    for(let i=0;i<9;i++){
      const x=i*.09,y=i*.28
      f.rod([x,y,2.36],[x+.19,y+.21,2.36],.065,coal)
      f.rod([x+.19,y+.21,2.36],[x+.09,y+.28,2.36],.055,coal)
      if(i===4)f.rod([x,y,2.36],[-.76,.57,2.34],.062,coal)
    }
  })
  return {floors,ruins,treasure,broken,angle,restored:-20}
}

// Fixed pools cap the cost even if all six buildings come down together.
class Batch{
  constructor(scene,geometry,material,limit){
    const m=this.mesh=new T.InstancedMesh(geometry,material,limit)
    m.count=0
    m.frustumCulled=false
    m.instanceMatrix.setUsage(T.DynamicDrawUsage)
    scene.add(m)
    this.item=new T.Object3D()
    this.tint=new T.Color()
  }
  put(x,y,z,r,color,a=0,k=1){
    const m=this.mesh,i=m.count,v=this.item
    if(i>=m.instanceMatrix.count||r<.004)return
    v.position.set(x,y,z)
    v.scale.set(r,r*k,r)
    v.rotation.set(a*.83,a,a*1.21)
    v.updateMatrix()
    m.setMatrixAt(i,v.matrix)
    m.setColorAt(i,this.tint.set(color))
    m.count++
  }
  flush(){
    const m=this.mesh
    m.visible=m.count>0
    if(m.visible){
      m.instanceMatrix.needsUpdate=true
      m.instanceColor.needsUpdate=true
    }
  }
}
function debris(bricks,glow,smoke,q,t,hp){
  const {x,z,i}=q,fallen=!hp
  if(t<1.57){
    for(let k=0;k<(fallen?32:10);k++){
      const u=t-k%4*.046
      if(u<0)continue
      const a=k*2.399+i,r=fallen?1+u*(1+k%5)*.82:2.1+u*1.3
      // Stone fragments have mass. Scatter in ballistic arcs, then settle
      // into the static rubble mesh as the dust clears.
      const h=(fallen?2.5+k%4:1.5)+(3.2+k%5)*u-10.8*u*u
      if(h<.09)continue
      const size=(fallen?.24:.13)*(1+k%3*.38)*clamp(h*2)
      bricks.put(x+r*cos(a),h,z+r*sin(a),size,[stone,slate,cream,brass][k%4],u*(k%5+2),.69)
    }
  }
  if(!fallen&&hp>q.hp*.5)return
  for(let k=0;k<(fallen?8:3);k++){
    const u=(t*.33+k*.618)%1,a=k*2.11+i
    const r=fallen?1.54:1
    const X=x+cos(a)*r,Z=z+sin(a)*r,y=fallen?1.27:4.6
    smoke.put(X+u*.92+sin(t*2+k)*.13,y+u*4.55,Z+u*.44,.83*sin(PI*u),k%3?0x433941:0x7a6160,a+t*.32)
    glow.put(X,y+u*u*2.66,Z,.105*(1-u),k%2?0xffcd53:0xff5722,a,1.9)
  }
}
export class SiegeLayer{
  constructor(parent){
    const w=workspace('Galehaven')
    cart(w.f.at(4,17,-PI/2))
    this.parts=quarters.map(q=>building(w,q))
    this.scene=w.finalize()
    parent.add(this.scene)
    this.lowMotion=!!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    this.bricks=new Batch(this.scene,new T.BoxGeometry(1,.8,1.38),new T.MeshLambertMaterial(),192)
    this.glow=new Batch(this.scene,new T.IcosahedronGeometry(1),new T.MeshBasicMaterial(),192)
    this.smoke=new Batch(this.scene,new T.DodecahedronGeometry(1),new T.MeshBasicMaterial({transparent:true,depthWrite:false,opacity:.36}),48)
    this.batches=[this.bricks,this.glow,this.smoke]
    this.time=0
  }
  update(s,dt){
    const c=s.siege
    if(!c)return
    const now=this.time=min(s.time+.08,max(s.time,this.time+dt))
    const {bricks,glow,smoke}=this
    this.scene.userData.update(now,dt,s.self)
    for(const b of this.batches)b.mesh.count=0
    for(const q of quarters){
      const i=q.i,hp=c.hp[i],o=this.parts[i],fallen=!hp
      const age=max(0,now-c.struck[i]),t=this.lowMotion?max(age,2):age
      if(hp===q.hp&&o.previous!=null&&o.previous<q.hp)o.restored=now
      o.previous=hp
      const rise=this.lowMotion?1:clamp((now-o.restored)*1.3)
      const sway=sin(34*t)*clamp(1-t*2.3)*.048
      for(let j=0;j<o.floors.length;j++){
        const mesh=o.floors[j],shear=fallen?clamp((t-j*.1)/(.76+.18*j)):0
        mesh.visible=shear<1
        if(!mesh.visible)continue
        const collapse=1-shear*shear
        const y=[.35,3.5,4.81][j]
        mesh.scale.y=max(.001,collapse*rise)
        mesh.position.set(q.x+(sway+shear*.38)*j,y*collapse*rise,q.z+shear*(j===2?-1:.56))
        mesh.rotation.set(shear*.65*(j===2?1:-1),o.angle+shear*.23,sway+shear*(j===1?-.51:.35))
      }
      o.broken.visible=hp<q.hp&&!fallen
      o.ruins.visible=fallen&&t>.31
      o.ruins.scale.y=max(.01,clamp((t-.31)*1.37))
      o.treasure.visible=fallen&&!c.opened[i]&&age>1.21
      o.treasure.position.y=.15+sin(now*3)*.043
      if(!this.lowMotion)debris(bricks,glow,smoke,q,t,hp)
    }
    for(const shot of c.salvos){
      const q=quarters[shot.i],x=q.x-Math.sign(q.x)*2.25
      for(let k=0;k<8;k++){
        const u=clamp((now-shot.at)/flight-k*.039)
        if(k&&u<=0)break
        const h=1.18+u*.58+u*(1-u)*5.26
        glow.put(shot.x+(x-shot.x)*u,h,shot.z+(q.z-shot.z)*u,
          (.18+.023*shot.power)*(1-k*.105),k===0?0xfff2b6:k<4?0xffbd4c:0xf05028)
      }
    }
    for(const b of this.batches)b.flush()
  }
  dispose(){
    this.scene.removeFromParent()
    const materials=new Set()
    this.scene.traverse(m=>{
      if(!m.isMesh)return
      if(m.isInstancedMesh)m.dispose()
      m.geometry.dispose()
      materials.add(m.material)
    })
    for(const m of materials)m.dispose()
  }
}
