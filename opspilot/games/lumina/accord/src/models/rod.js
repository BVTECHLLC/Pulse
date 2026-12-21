import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {shoalAt,tackle,tideAt} from '../angling.js'
const {sin,cos,PI}=Math
const v=(...a)=>new T.Vector3(...a)
const brass=0xffc965,ink=0x162a4b,mint=0x59ffe6,coral=0xff5539,ivory=0xfff7cd
const enamel=new T.MeshStandardMaterial({vertexColors:true,roughness:.34,metalness:.23})
// Bake the fittings together. Only the crank, float and line need to move
// independently of the rod itself.
function castPart(name,make){
 const parts=[]
 function add(geo,color){
  const rgb=new T.Color(color),n=geo.attributes.position.count
  const colors=new T.Float32BufferAttribute(new Float32Array(n*3),3)
  for(let i=0;i<n;i++)colors.setXYZ(i,rgb.r,rgb.g,rgb.b)
  geo.setAttribute('color',colors)
  parts.push(geo)
 }
 make(add)
 const mesh=new T.Mesh(mergeGeometries(parts),enamel)
 for(const g of parts)g.dispose()
 mesh.name=name
 return mesh
}
const tip=v(0,-.21,2.49)
const rodTemplate=castPart('Braided fishing rod',add=>{
 const cane=new T.QuadraticBezierCurve3(v(0,0,.25),v(0,.08,1.5),tip)
 add(new T.TubeGeometry(cane,16,.036,7,false),mint)
 add(new T.CylinderGeometry(.062,.079,.98,10).rotateX(PI/2),ink)
 for(const z of [-.44,-.36,-.16,.33,.47])add(new T.CylinderGeometry(.084,.084,.051,10).rotateX(PI/2).translate(0,0,z),brass)
 for(let j=2;j<=6;j++){
  const a=cane.getPoint(j/6)
  add(new T.TorusGeometry(.069,.016,5,10).translate(0,a.y-.044,a.z),brass)
 }
 add(new T.CylinderGeometry(.178,.178,.225,14).rotateZ(PI/2).translate(0,-.19,.082),mint)
 for(const x of [-.132,.132]){
  add(new T.CylinderGeometry(.221,.221,.055,14).rotateZ(PI/2).translate(x,-.19,.082),brass)
  add(new T.CylinderGeometry(.164,.164,.07,14).rotateZ(PI/2).translate(x,-.19,.082),ink)
 }
})
const crankTemplate=castPart('Spinning reel',add=>{
 add(new T.BoxGeometry(.055,.25,.064).translate(.19,.09,0),brass)
 add(new T.CylinderGeometry(.058,.05,.155,8).rotateZ(PI/2).translate(.27,.21,0),ivory)
})
const floatTemplate=castPart('Bite float',add=>{
 add(new T.SphereGeometry(.158,10,8).scale(1,1.23,1),coral)
 add(new T.CylinderGeometry(.165,.165,.095,12),ivory)
 add(new T.CylinderGeometry(.034,.03,.23,8).translate(0,.24,0),ink)
 add(new T.SphereGeometry(.078,8,6).translate(0,.365,0),brass)
})
const cord=new T.LineBasicMaterial({color:0xfff7c4,transparent:true,opacity:.95})
const guide=new T.LineDashedMaterial({color:0x90ffe9,dashSize:.19,gapSize:.108,transparent:true,opacity:.97})
const steps=32
const swell=(x,z,t)=>.063*sin(.83*x+.39*z-t*1.42)+.045*sin(-.35*x+1.26*z-t*1.92)+.061*sin(.43*x-.22*z+t*.87)
const lerp=T.MathUtils.lerp
const clamp=n=>Math.max(0,Math.min(1,n))
export function makeRig(group){
 const rod=rodTemplate.clone(),crank=crankTemplate.clone(),float=floatTemplate.clone()
 crank.position.set(0,-.19,.082)
 rod.add(crank)
 const geo=new T.BufferGeometry()
 const pos=new T.BufferAttribute(new Float32Array((steps+1)*3),3).setUsage(T.DynamicDrawUsage)
 const dist=new T.BufferAttribute(new Float32Array(steps+1),1).setUsage(T.DynamicDrawUsage)
 geo.setAttribute('position',pos);geo.setAttribute('lineDistance',dist)
 const line=new T.Line(geo,cord)
 line.frustumCulled=false
 line.name='Casting arc'
 group.add(rod,float,line)
 const start=v(),target=v()
 let last=-1,age=0
 return (view,s,dt,aim,landed,ring)=>{
  const p=s.self,f=p.fishing
  const preview=!f&&p.zone==='sea'&&aim
  const reeling=!f&&!preview&&landed
  const q=f||preview||reeling?.e
  group.visible=!!q&&!p.duel
  if(!group.visible){last=-1;return}
  const sea=p.zone==='sea',still=view.profile.reduceMotion,t=s.time
  const x=q.x??-6,z=q.z??25.36
  if(last!==f?.start){last=f?.start;age=0}
  age+=dt
  // Interpolate between snapshots but never play the cast before the host.
  const elapsed=f?Math.max(age,t-f.start):0
  const phase=f&&!still?clamp(elapsed/.58):1
  const bite=f&&t>=f.bite
  const actor=view.actors?.get(p.id)
  const ax=actor?.position.x??p.x,az=actor?.position.z??p.z
  const yaw=actor?.rotation.y??p.yaw??0
  const side=Math.sin(Math.atan2(x-ax,z-az)-yaw)<0?-1:1
  const base=sea?1.05+swell(ax,az,t):.98
  rod.position.set(ax+.36*side*cos(yaw)-(sea?.29:0)*sin(yaw),base,az-.36*side*sin(yaw)-(sea?.29:0)*cos(yaw))
  const bearing=Math.atan2(x-rod.position.x,z-rod.position.z)
  const flex=still?0:bite?.12*sin(age*15):.034*sin(age*3)
  const pitch=(reeling?.95:preview?.68:.49)+flex+.75*(1-phase)**3
  rod.rotation.set(-pitch,bearing,0,'YXZ')
  crank.rotation.x=still?0:reeling?landed.age*29:bite?age*5:phase*11
  rod.updateMatrix()
  start.copy(tip).applyMatrix4(rod.matrix)
  const bob=still?0:bite?.11*sin(age*16):.035*sin(age*4)
  const surface=sea?swell(x,z,t):0
  target.set(x,surface+(bite?-.208:-.078)+bob,z)
  if(reeling)target.copy(landed.mesh.position)
  else if(phase<1){
   target.lerpVectors(start,target,phase)
   target.y+=4*phase*(1-phase)*1.86
  }
  float.visible=!!f
  float.position.copy(target)
  float.rotation.z=still?0:.14*sin(age*5)
  line.material=preview?guide:cord
  const bow=preview?1.86:reeling||bite?-.044:-.32
  let distance=0
  for(let i=0;i<=steps;i++){
   const k=i/steps
   const u=lerp(start.x,target.x,k),y=lerp(start.y,target.y,k)+4*k*(1-k)*bow,w=lerp(start.z,target.z,k)
   pos.setXYZ(i,u,y,w)
   if(i)distance+=Math.hypot(u-pos.getX(i-1),y-pos.getY(i-1),w-pos.getZ(i-1))
   dist.setX(i,distance)
  }
  pos.needsUpdate=dist.needsUpdate=true
  ring.visible=!reeling
  ring.position.set(x,Math.max(.012,surface+.026),z)
  ring.scale.setScalar(preview?.64:still?.54:.51+(bite?.42*Math.abs(sin(age*8)):.11*sin(age*4)))
  if(preview){
   const near=shoalAt(q),rare=tideAt(q)
   const at=view.project?.(x,.68,z)
   const range=Math.hypot(x-p.x,z-p.z)
   const sub=near?near.name+' ×2':rare!==undefined?'Rare waters':'Tap water to cast'
   if(at)view.tag(at,range.toFixed(1)+' / '+tackle(p).range+' m',near||rare!==undefined?'angler gold':'angler',sub)
  }
 }
}
