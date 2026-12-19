import * as T from 'three'
import {prop} from './assets.js'
import {plots} from '../map.js'
const materials=new Map()
const shapes={crystal:new T.OctahedronGeometry(1),sphere:new T.IcosahedronGeometry(1),
 cylinder:new T.CylinderGeometry(1,1,1,10),box:new T.BoxGeometry(),ring:new T.TorusGeometry(.45,.035,5,14)}
function part(g,shape,color,x,y,z,w,h=w,d=w,lit=false){
 const key=color+':'+lit
 if(!materials.has(key))materials.set(key,lit?new T.MeshBasicMaterial({color}):new T.MeshLambertMaterial({color}))
 const a=new T.Mesh(shapes[shape],materials.get(key))
 a.position.set(x,y,z);a.scale.set(w,h,d);a.castShadow=!lit;a.receiveShadow=!lit;g.add(a);return a
}
// Collapse painted primitives into one shared buffer per silhouette.
// Textured GLB children retain the source atlas and remain independent.
const paint=new T.MeshLambertMaterial({vertexColors:true})
const batches=new Map()
function bake(group,id){
 const pieces=group.children.filter(m=>m.isMesh&&m.material.isMeshLambertMaterial)
 if(!batches.has(id)){
  const xyz=[],rgb=[],n=[]
  for(const mesh of pieces){
   mesh.updateMatrix()
   const src=mesh.geometry.index?mesh.geometry.toNonIndexed():mesh.geometry.clone()
   src.applyMatrix4(mesh.matrix)
   const count=src.attributes.position.count
   xyz.push(...src.attributes.position.array);n.push(...src.attributes.normal.array)
   for(let i=0;i<count;i++)rgb.push(...mesh.material.color.toArray())
   src.dispose()
  }
  const merged=new T.BufferGeometry()
  merged.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
  merged.setAttribute('normal',new T.Float32BufferAttribute(n,3))
  merged.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
  batches.set(id,merged)
 }
 for(const p of pieces)group.remove(p)
 const m=new T.Mesh(batches.get(id),paint);m.castShadow=m.receiveShadow=true;group.add(m)
}
function explosive(kind){
 const g=new T.Group()
 if(kind==='barrel'||kind==='keg'){
  g.add(prop(kind==='barrel'?'barrel_large':'keg_decorated',kind==='barrel'?1.18:1.42))
  for(const y of [.31,.85])part(g,'cylinder','#da4239',0,y,0,.575,.13,.575)
  part(g,'box','#452236',0,1.25,0,.12,.53,.12).rotation.z=-.26
 }else if(kind==='wall'){
  for(let i=0;i<4;i++)for(let j=0;j<3;j++){
   const o=part(g,'box',j%2?'#88656a':'#ada095',j*.92-.92,.2+.41*i,0,.89,.38,.86)
   o.rotation.y=Math.sin(j*i)*.15
  }
  g.add(prop('wall_broken',2.15,2.9))
 }else{
  const frost=kind==='ice'
  for(let i=-1;i<=1;i++){
   const a=part(g,'crystal',frost?'#8de3fe':'#be60dc',i*.32,.93,0,.43,i===0?1.39:.88,.46)
   a.rotation.z=-i*.43
   const b=part(g,'crystal',frost?'#edffff':'#ffbee4',i*.32,.94,.21,.18,i===0?1.1:.67,.18,true)
   b.rotation.z=a.rotation.z
  }
  part(g,'cylinder','#4a3753',0,.21,0,.71,.44,.71)
 }
 bake(g,kind)
 const fuse=part(g,'crystal','#ffb339',0,kind==='ice'||kind==='pylon'?2.65:1.78,0,.135,.21,.135,true)
 const y=fuse.position.y
 g.userData.update=(q,t)=>{
  fuse.position.y=y+Math.sin(t*3+q.x)*.054
  fuse.rotation.y=t*2;fuse.scale.setScalar(q.fuse>0?.23+.15*Math.abs(Math.sin(t*33)):.115)
 }
 return g
}
function plant(bed){
 const g=new T.Group()
 const c=bed.color||'#ebca75',flower=/rose|orchid|sunflower|snowdrop|lavender|lily/.test(bed.crop)
 for(let i=0;i<4;i++){
  const x=(i%2-.5)*.73,z=(Math.floor(i/2)-.5)*.72
  part(g,'cylinder','#528b42',x,.47,z,.037,.74,.037)
  for(const s of [-1,1])part(g,'crystal',s<0?'#78b943':'#409359',x+s*.13,.49,z,.117,.284,.11).rotation.z=-s*.82
  if(flower){
   for(let j=0;j<5;j++)part(g,'sphere',c,x+.136*Math.cos(j*1.257),.86+.145*Math.sin(j*1.257),z,.116,.123,.08)
   part(g,'sphere','#ffe093',x,.85,z+.05,.096)
  }else if(bed.crop==='carrot') {
   const a=prop('Carrot',.57);a.position.set(x,.23,z);g.add(a)
  }else if(/corn|wheat|rice/.test(bed.crop)){
   for(let j=-1;j<2;j++)part(g,'crystal',c,x+j*.078,.84,z,.09,.36,.096).rotation.z=-j*.28
  }else if(/tomato|berry|pea|grape|bean/.test(bed.crop)){
   for(let j=0;j<5;j++)part(g,'sphere',c,x+.14*Math.sin(j*1.25),.65-j*.061,z+.14*Math.cos(j*1.25),.113)
  }else if(/pumpkin|melon/.test(bed.crop)){
   for(let j=0;j<6;j++)part(g,'sphere',c,x+.125*Math.sin(j*1.05),.32,z+.125*Math.cos(j*1.05),.18,.202,.18)
  }else if(/lettuce|cabbage|leek/.test(bed.crop)){
   for(let j=0;j<7;j++)part(g,'crystal',c,x+.12*Math.sin(j*.898),.43,z+.12*Math.cos(j*.898),.167,.257,.147).rotation.z=-Math.sin(j*.898)*.71
  }else part(g,'sphere',c,x,.36,z,.235,.205,.235)
 }
 bake(g,'plant-'+bed.crop)
 return g
}
export class Field {
 constructor(parent){this.parent=parent;this.objects=new Map()}
 update(s,t){
  for(const q of s.props){
   if(!this.objects.has(q.id)){
    const g=explosive(q.kind);g.position.set(q.x,0,q.z);this.objects.set(q.id,g);this.parent.add(g)
   }
   const g=this.objects.get(q.id);g.visible=q.hp>0;if(g.visible)g.userData.update(q,t)
  }
  if(s.self.zone!=='harbor')return
  for(const loc of plots){
   const bed=s.self.plots[loc.id],old=this.objects.get(loc.id)
   if(old?.name!==bed.crop){
    if(old){this.parent.remove(old);this.objects.delete(loc.id)}
    if(!bed.crop)continue
    const g=plant(bed);g.name=bed.crop;g.position.set(loc.x,.13,loc.z);this.objects.set(loc.id,g);this.parent.add(g)
   }
   const g=this.objects.get(loc.id)
   if(g)g.scale.setScalar(.3+.72*bed.age/bed.duration)
  }
 }
}
