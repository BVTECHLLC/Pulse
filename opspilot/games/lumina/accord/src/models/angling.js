import * as T from 'three'
import {makeRig} from './rod.js'
import {fish,rareFish,trophyFish,shoalAt} from '../angling.js'
const {cos,sin,PI}=Math
const palette=[
 [0x1264ba,0x18e4c4,0xffb327],[0xad2858,0xff756e,0xffcd83],
 [0x3b46af,0x7dbfff,0xffeeee],[0x391872,0x8847cc,0x49ffe2],
 [0x0c4879,0x30d9ef,0xff902a],[0x177caa,0xa7edff,0x4e79d4],
 [0x9a2689,0xff99c3,0xff405e],[0x172877,0x3290c3,0xbb89ff],
 [0x9f393a,0xff9849,0xffec8c],[0x185859,0x4ec7ad,0xff7690],
 [0x493061,0xb677a2,0xffedbb],[0x13678c,0x72e8ee,0xefffff],
 [0x702439,0xff5d36,0xffd55d],[0x126560,0x36dc98,0xffca6c],
 [0x2b2149,0xffbe23,0xff872c],[0x34287a,0xbe80fa,0x6dfff0],
 [0x3740bc,0x5aefff,0xcaf8ff],[0x8f211a,0xf0ad22,0xfff7a7],[0x181638,0x5331c7,0xffbe33],
 [0x397bab,0xd6f5ff,0x42cedb],[0x971037,0xffcf69,0xfff1e8],[0x232878,0x8777ed,0xa0fff9],
 [0x082b54,0x1583ae,0xffea87],[0x4e0d69,0xff6f57,0xffd878],[0x131334,0x085f85,0x65fff3]
]
const scales=new T.MeshStandardMaterial({side:T.DoubleSide,vertexColors:true,roughness:.42,metalness:.12})
const templates=new Map()
// A loft of twelve-sided rings gives each fish a rounded belly, narrow
// peduncle and tapered snout. Fins, scales and eyes share the same draw.
export function catchModel(kind){
 if(templates.has(kind))return templates.get(kind).clone()
 const [back,side,fin]=palette[kind],belly=0xfff8d8
 const ray=[2,8,15,18,22].includes(kind),eel=[3,6,16,21,24].includes(kind),bill=[4,7,16,23].includes(kind)
 const h=ray?.186:eel?.19:bill?.295:kind===19?.55:kind===14?.59:kind===11?.32:.405,w=ray?.53:eel?.14:.28
 const points=[],colors=[]
 function triangle(c,...vs){
  const tint=new T.Color(c)
  for(const v of vs){points.push(...v);colors.push(tint.r,tint.g,tint.b)}
 }
 function ball(c,x,y,z,r,a=r,b=r){
  const shape=new T.SphereGeometry(1,8,5).scale(r,a,b).translate(x,y,z)
  const {position}=shape.attributes
  const tint=new T.Color(c)
  for(const j of shape.index.array){
   points.push(position.getX(j),position.getY(j),position.getZ(j));colors.push(tint.r,tint.g,tint.b)
  }
  shape.dispose()
 }
 function bake(){
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(points,3))
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  g.computeVertexNormals()
  points.length=colors.length=0
  return new T.Mesh(g,scales)
 }
 const ribs=[[-.86,.24],[-.64,eel?.68:.41],[-.39,.74],[-.12,.94],[.14,1],[.43,.9],[.64,.66],[.78,.36],[.865,.04]]
 const ring=([x,r],j)=>[x,h*r*cos(j*PI/6),w*r*sin(j*PI/6)]
 for(let i=1;i<ribs.length;i++)for(let j=0;j<12;j++){
  const k=Math.min(j,11-j),col=k<2?back:k===2&&i!==7&&i%2===0?fin:k<4?side:belly
  const a=ring(ribs[i-1],j),b=ring(ribs[i],j),c=ring(ribs[i],j+1),d=ring(ribs[i-1],j+1)
  triangle(col,a,b,c,a,c,d)
 }
 for(const s of [-1,1]){
  const z=w*.77*s
  ball(belly,.54,h*.26,z,.11)
  ball(0x10223d,.56,h*.25,z+.055*s,.079)
  ball(0xffffff,.584,h*.38,z+.114*s,.028)
  if(kind===10){
   for(const j of [0,1]){
    const point=[1.25+j*.16,-.2-j*.16,s*(.64-.17*j)]
    triangle(fin,[.78,.05,.1*s],[.8,-.03,.1*s],point)
   }
   triangle(back,[.27,.31,0],[.64,.24,0],[.47,.64,.12*s])
  }
  if(kind===12||kind===17){
   for(let i=0;i<7;i++){
    const a=i*.35
    triangle(i%2?side:fin,[.26,.04,.22*s],[.14,-.12,.21*s],[-.78*cos(a)-.25,.88*sin(a)-.43,s*.71])
   }
  }
  if(kind===14)ball(back,.05,.2,w*s,.13,.18,.041)
  if(kind===20||kind===19){
   for(const [x,y] of [[.25,.04],[-.11,.14],[-.42,-.045]])ball(kind===20?back:fin,x,y,s*w*(1-x*x),.105,.151,.033)
  }
  if(kind===21||kind===24){
   for(let j=0;j<7;j++){
    const x=.42-j*.164
    ball(fin,x,.036*Math.cos(j),s*w*(1-x*x),.035)
    if(kind===24&&j%2===0)triangle(fin,[x,.127,.047*s],[x-.33,.47,.33*s],[x-.17,.1,.092*s])
   }
  }
  if(kind===22)for(let j=0;j<10;j++)ball(j%3?fin:belly,-.22+.34*sin(j*4),.1,s*(.36+.087*j),.053,.03,.045)
  if(kind===18)for(let j=1;j<6;j++)ball(fin,-.14,.06,s*j*.201,.078,.052,.047)
  if(ray){
   const a=[.71,.01,s*.24],b=[-.75,.01,s*.16],tip=[-.29,.32,s*1.58],fold=[-.18,.02,s*.99]
   triangle(side,a,b,fold);triangle(fin,a,fold,tip);triangle(back,fold,b,tip)
   triangle(fin,[.54,.03,z],[1.08,.15,s*.61],[.72,.02,s*.17])
   for(let i=0;i<5;i++)ball(belly,.3-i*.155,.054,s*(.58+.15*sin(.88*i)),.043,.025,.05)
  }else{
   const tip=[-.38,-h*.8,s*(w+.36)]
   triangle(fin,[.21,0,w*s],[-.1,-h*.75,.5*w*s],tip)
   triangle(side,[.21,0,w*s],tip,[-.32,-h*.4,s*(w+.31)])
   for(let j=0;j<4;j++)ball(belly,.28-.175*j,h*.36,s*w*(.925-.02*j),.039,.036,.028)
  }
 }
 if(!ray){
  const crest=kind===23?1.05:kind===7||kind===17?.88:kind===12?.64:bill?.48:eel?.24:.28
  for(let j=0;j<7;j++){
   const [x,r]=ribs[j],[v,q]=ribs[j+1]
   const a=[x,h*r*.85,0],b=[v,h*q*.85,0]
   const tip=[x-.1,h*r+crest*(.22+.8*sin(j*.45)),0]
   const next=[v-.1,h*q+crest*(.22+.8*sin((j+1)*.45)),0]
   triangle(kind===23&&j%2?side:fin,a,b,tip,b,next,tip);triangle(j%2?side:back,a,b,next)
  }
 }
 if(bill)triangle(back,[.62,.09,0],[1.57,.145,0],[.71,-.054,0])
 if(kind===3)ball(fin,.73,.19,0,.091)
 const head=bake()
 if(ray||eel){
  const end=ray?-1.05:-1.31
  triangle(back,[0,.055,0],[0,-.055,0],[end,.14,0])
  if(eel)triangle(fin,[0,.055,0],[end,.14,0],[end+.3,.37,0])
 }else{
  for(const s of [-1,1]){
   const end=[-.61,s*(bill?.63:.48),0],notch=[-.36,0,0]
   triangle(fin,[.1,s*.107,0],end,notch)
   triangle(side,[.1,s*.107,0],notch,[.04,0,0])
   triangle(belly,[-.325,s*.227,0],end,[-.38,s*.28,0])
  }
 }
 const tail=bake();tail.position.x=-.82
 head.add(tail);head.name=fish[kind].name
 templates.set(kind,head)
 return head.clone()
}

const ripple=new T.RingGeometry(.91,1,36).rotateX(-PI/2)
const ringInk=new T.MeshBasicMaterial({color:0xd8ffff,transparent:true,opacity:.8,depthWrite:false})
const ringGold=new T.MeshBasicMaterial({color:0xffdc72,transparent:true,opacity:.95,depthWrite:false})
const drop=new T.OctahedronGeometry()
const sprayInk=new T.MeshBasicMaterial({color:0xbdfbff})
const m=new T.Matrix4()
export class Angling {
 constructor(scene){
  this.scene=scene
  this.entries=[]
  this.ring=new T.Mesh(ripple,ringInk)
  this.ring.visible=false
  this.group=new T.Group()
  this.group.visible=false
  this.group.add(this.ring)
  this.rig=makeRig(this.group)
  this.scene.add(this.group)
 }
 remove(i){
  const [v]=this.entries.splice(i,1)
  this.scene.remove(v.mesh,v.spray)
  v.spray.dispose()
 }
 clear(){
  while(this.entries.length)this.remove(0)
  this.aim=null;this.group.visible=false
 }
 land(e,s,profile){
  const owner=e.who===s.self.id?s.self:s.players.find(a=>a.id===e.who)
  if(!owner||!fish[e.kind])return
  const mesh=catchModel(e.kind)
  const n=profile.reduceMotion?0:profile.q<.55?8:18
  const spray=new T.InstancedMesh(drop,sprayInk,n)
  spray.frustumCulled=false;spray.visible=false
  const rare=rareFish.includes(e.kind)||trophyFish.includes(e.kind)
  const scale=(rare?1.55:1.05)+.38*e.cm/fish[e.kind].max
  if(this.entries.length>=20)this.remove(0)
  mesh.visible=false
  this.scene.add(mesh,spray)
  this.entries.push({mesh,spray,scale,e,age:0,x:owner.x,z:owner.z})
 }
 update(view,s,dt){
  let reeled=null
  const f=s.self.fishing
  this.ring.material=f?s.time>=f.bite?ringGold:ringInk:this.aim&&shoalAt(this.aim)?ringGold:ringInk
  const still=view.profile.reduceMotion
  for(let i=this.entries.length-1;i>=0;i--){
   const c=this.entries[i],{mesh,spray,e}=c
   c.age+=dt
   const u=c.age/2.1
   if(u<.43&&e.who===s.self.id)reeled=c
   if(u>=1){this.remove(i);continue}
   const a=4*u*(1-u),q=still?.5:u
   const turn=1.6*cos(PI*q)
   const arc=still?1:4*q*(1-q)
   const yaw=view.angle,tilt=view.tilt
   const aspect=view.camera?.aspect??1
   const mult=(still?1:Math.min(1,10*(1-u)))*T.MathUtils.clamp(aspect/.95,.63,1)*Math.min(1,view.zoom||1)
   const across=Math.min(1,2*q)
   mesh.visible=true;mesh.scale.setScalar(c.scale*mult)
   mesh.position.set(
    e.x+(c.x-e.x)*across+sin(yaw)*arc*1.86,
    -.23+q*1.45+arc*(aspect<.9?2.68:3.4),
    e.z+(c.z-e.z)*across+cos(yaw)*arc*1.86)
   mesh.rotation.set(-tilt,yaw,0,'YXZ')
   mesh.rotateZ(still?.12:turn*.58)
   mesh.rotateX([2,8,15,18,22].includes(e.kind)?1.08:.18)
   mesh.children[0].rotation.y=still?0:sin(u*34)*.74
   if(!still)mesh.rotateY(.28*sin(u*22))
   const phase=c.age/.86
   spray.visible=!still&&phase<1
   if(spray.visible){
    for(let j=0;j<spray.count;j++){
     const angle=j*2.4,r=phase*(1.55+sin(j)*.76)
     const size=(1-phase)*.106
     m.makeScale(size,1.95*size,size)
     m.setPosition(e.x+r*cos(angle),phase*(1-phase)*(5+2*cos(j*4)),e.z+r*sin(angle))
     spray.setMatrixAt(j,m)
    }
    spray.instanceMatrix.needsUpdate=true
   }
   if(aspect>1.1&&(still||a>.56)&&e.who===s.self.id){
    const at=view.project(mesh.position.x,mesh.position.y+1.02*c.scale*mult,mesh.position.z)
    if(at?.y>129)view.tag(at,mesh.name+' · '+e.cm+' cm',e.perfect?'angler gold':'angler',e.best?'Personal best':e.perfect?'Perfect reel':'')
   }
  }
  this.rig(view,s,dt,this.aim,reeled,this.ring)
 }
}
