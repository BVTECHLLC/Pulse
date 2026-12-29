import {wheel} from './shipwright.js'
import {rig} from './fleet.js'
import * as T from 'three'
import {tuning} from '../voyage.js'
import {hero} from './assets.js'
import {sternWake,bowSpray} from './tidewater.js'

const {sin,cos,PI}=Math
const ink=0x193347,teal=0x107575,mint=0x6eecd9,gold=0xf8bb56,wood=0x824226,
 leather=0x5a2b23,linen=0xfff0ce,red=0xdc4050,sea=0x115268
const prototypes=new Map()
const cloth=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.57})
// Bake the handcrafted parts once. Every subsequent boat or saddle shares
// geometry, materials and GPU buffers with the first, including remote players.
function part(name,build){
 if(!prototypes.has(name)){
  const points=[],colors=[],normals=[]
  function push(c,...vs){
   const tint=new T.Color(c)
   // Chine panels and embroidery remain crisp while the timber rails
   // and nacre figurehead preserve their own smooth normals.
   for(let i=0;i<vs.length;i+=3){
    const a=new T.Vector3(...vs[i]),b=new T.Vector3(...vs[i+1]),c=new T.Vector3(...vs[i+2])
    const n=b.sub(a).cross(c.sub(a)).normalize()
    for(let j=0;j<3;j++){
     points.push(...vs[i+j]);normals.push(n.x,n.y,n.z);colors.push(tint.r,tint.g,tint.b)
    }
   }
  }
  function quad(c,a,b,d,e){push(c,a,b,d,a,d,e)}
  function solid(c,g,x,y,z){
   const geo=g.index?g.toNonIndexed():g
   geo.translate(x,y,z)
   const col=new T.Color(c)
   points.push(...geo.attributes.position.array)
   normals.push(...geo.attributes.normal.array)
   for(let i=0;i<geo.attributes.position.count;i++)colors.push(col.r,col.g,col.b)
   geo.dispose();if(geo!==g)g.dispose()
  }
  const beam=(c,from,to,r=.04,tip=r)=>{
   const a=new T.Vector3(...from),b=new T.Vector3(...to),m=a.clone().lerp(b,.5)
   const q=new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),b.clone().sub(a).normalize())
   solid(c,new T.CylinderGeometry(tip,r,a.distanceTo(b),7).applyQuaternion(q),m.x,m.y,m.z)
  }
  const gem=(c,x,y,z,w,h,d)=>solid(c,new T.OctahedronGeometry().scale(w,h,d),x,y,z)
  const box=(c,x,y,z,w,h,d)=>solid(c,new T.BoxGeometry(w,h,d),x,y,z)
  const oval=(c,x,y,z,w,h,d)=>solid(c,new T.SphereGeometry(1,10,5).scale(w,h,d),x,y,z)
  build({push,quad,beam,box,gem,oval})
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(points,3))
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  geo.setAttribute('normal',new T.Float32BufferAttribute(normals,3))
  prototypes.set(name,geo)
 }
 const model=new T.Mesh(prototypes.get(name),cloth)
 model.name=name;model.castShadow=model.receiveShadow=true
 return model
}

function skiff(actor,player,reduceMotion){
 const root=new T.Group(),hull=new T.Group()
 root.add(hull)
 const boat=part('Honeybell skiff',({beam,quad,gem,box,oval})=>{
  wheel({beam,gem})
  // Chined hull lofted through six waterline stations.
  const ribs=[[-1.82,.63,.22],[-1.38,.9,.13],[-.4,1.01,.08],[.67,.95,.12],[1.55,.58,.28],[2.18,.055,.61]]
  for(const side of [-1,1]){
   for(let i=1;i<ribs.length;i++){
    const [z,w,lip]=ribs[i-1],[end,next,rise]=ribs[i]
    let a=[side*w*.5,-.54,z],b=[side*next*.5,-.54,end]
    for(const [y,s,c] of [[-.23,.86,ink],[-.09,.95,teal],[-.033,.97,gold],[0,1,sea],[.103,1.014,wood],[.154,1.03,gold]]){
     const d=[side*w*s,y+lip,z],e=[side*next*s,y+rise,end]
     quad(c,a,b,e,d);a=d;b=e
    }
    quad(i%2?0xd58c50:0xbb7041,[0,.075,z],[side*w,.075,z],[side*next,.075,end],[0,.075,end])
    beam(leather,a,b,.042)
    beam(wood,[a[0],.07,z],a,.04)
    gem(gold,...a,.081,.122,.081)
   }
   // A gilded rail follows the hull, with inlaid turquoise navigation lights.
   for(const [z,w,lip] of ribs.slice(1,-1)){
    oval(ink,side*(w+.016),lip+.021,z,.058,.105,.116)
    gem(mint,side*(w+.064),lip+.026,z,.034,.084,.084)
    beam(gold,[side*w,lip+.14,z],[side*w,lip+.29,z],.032)
    gem(gold,side*w,lip+.317,z,.064,.071,.064)
   }
   for(let i=1;i<ribs.length-2;i++){
    const [z,w,h]=ribs[i],[zn,wn,hn]=ribs[i+1]
    beam(teal,[side*w,h+.28,z],[side*wn,hn+.28,zn],.023)
   }
   beam(gold,[side*.79,.2,-1.47],[side*.75,.22,.4],.025)
   box(wood,side*.56,.14,-1.32,.22,.14,.44)
   beam(ink,[side*.56,.16,-1.29],[side*1.62,-.33,-2.04],.047)
   beam(gold,[side*1.44,-.245,-1.92],[side*1.75,-.45,-2.18],.084,.14)
   beam(wood,[side*.55,.17,-1.45],[side*.55,.76,-1.45],.033)
   oval(0xffcc61,side*.55,.8,-1.45,.088,.135,.088)
   gem(ink,side*.55,.959,-1.45,.122,.09,.122)
  }
  box(ink,0,-.13,-1.82,1.27,.69,.064)
  box(gold,0,.23,-1.82,1.29,.11,.083)
  box(wood,0,.178,-1.35,1.65,.095,.35)
  box(wood,0,.175,.56,1.66,.12,.199)
  for(let j=-3;j<=3;j++)box(0xe6a76c,j*.195,.079,-.36,.182,.016,2.03)
  beam(wood,[0,.22,1.21],[0,3.44,1.21],.075,.042)
  beam(gold,[0,.19,1.65],[0,.96,2.26],.128,.065)
  // A winged figurehead, flying fish and carved stern sunburst.
  for(const k of [-1,1]){
   beam(gold,[0,.65,2.11],[k*.38,.88,1.92],.068,.053)
   for(let j=0;j<3;j++){
    const x=k*(.18+.12*j)
    beam(j===1?linen:mint,[x,.73+.063*j,2.02-j*.048],[x+k*.21,1.05+.126*j,1.76-j*.154],.091,.008)
    beam(gold,[k*.11,.06,-1.881],[k*(.29+.12*j),.065-.051*j,-1.89],.028,.016)
   }
  }
  gem(mint,0,1.05,2.26,.18,.31,.18)
  gem(gold,0,.14,-1.894,.19,.21,.052)
  gem(mint,0,.14,-1.944,.139,.166,.043)
  for(const d of [-1,1])beam(linen,[0,3.04,1.21],[d*.84,.238,.74],.013)
  gem(gold,0,3.46,1.21,.091,.16,.091)
 })
 const sail=part('Crest of the North Star',({quad,push,beam})=>{
  // A curved doubled panel with an applique compass rose on both faces.
  // The rig pivots about the mast, so the seam never slips off its spar.
  const sheet=(x,v,d=0)=>[x,1.13+2.11*v,.39*sin(v*PI)*(.93-.39*x*x)+d]
  const at=(u,v)=>sheet((u-.5)*2.34*(1-v*.88),v)
  for(let i=0;i<14;i++)for(let j=0;j<12;j++){
   const a=i/14,b=(i+1)/14,c=j/12,d=(j+1)/12
   const color=i===0||i===13?teal:j===0?gold:i===1||i===12?mint:linen
   quad(color,at(a,c),at(b,c),at(b,d),at(a,d))
  }
  beam(gold,[-1.18,1.11,0],[1.18,1.11,0],.034)
 })
 const compass=part('North star badge',({push,quad})=>{
  const sheet=(x,v,d=0)=>[x,1.13+2.11*v,.39*sin(v*PI)*(.93-.39*x*x)+d]
  for(const k of [-1,1]){
   const point=(i,r,d=0)=>sheet(r*sin(i*PI/8),.37+r*.474*cos(i*PI/8),k*(.044+d))
   const center=point(0,0)
   for(let i=0;i<16;i++){
    const radius=j=>j%2?.155:j%4?.31:.464
    push(i%2?ink:teal,center,point(i,radius(i)),point(i+1,radius(i+1)))
    quad(gold,point(i,.323,.015),point(i+1,.323,.015),point(i+1,.362,.015),point(i,.362,.015))
    push(i%2?gold:mint,point(0,0,.044),point(i,.127,.044),point(i+1,.127,.044))
   }
  }
 })
 sail.add(compass)
 sail.position.z=1.21
 const pennant=part('Swallowtail',({push,quad})=>{
  quad(red,[0,0,0],[.68,.084,-.087],[.68,-.277,-.087],[0,-.28,0])
  for(const i of [0,1])push(i?gold:red,[.68,.084-.361*i,-.087],[1.13,.131-.449*i,.041],[.68,-.092,-.087])
  push(linen,[0,0,.009],[.5,-.089,-.05],[0,-.28,.009])
 })
 pennant.position.set(0,3.42,1.21)
 const fitting=rig(part,hull,boat,sail,pennant,compass,reduceMotion)
 const wake=sternWake()
 const spray=bowSpray(wake)
 hull.add(boat,sail,pennant,actor);root.add(wake,spray)
 actor.position.set(0,.092,-.26)
 let t=0,speed=0,drive=false,prevX,prevZ
 root.userData={
  pov(hidden){actor.visible=sail.visible=!hidden},
  play(label,force){drive=label==='run'||label==='walk';actor.userData.play(drive?'idle':label,force)},
  fire:fitting.fire,fight(){},dispose(){fitting.dispose();actor.userData.dispose?.();wake.material.dispose();spray.material.dispose()},
  update(dt,worldTime,a=player){
   const step=Math.min(dt,.05)
   t+=step
   const phase=worldTime??t,x=root.position.x,z=root.position.z
   const rate=prevX===undefined||step<=.001?1:Math.hypot(x-prevX,z-prevZ)/((a.duel?10:tuning.sailing.cruise)*step)
   prevX=x;prevZ=z
   speed+=((drive?T.MathUtils.clamp(rate,.33,1.54):0)-speed)*(1-Math.exp(-6*step))
   hull.position.y=.063*sin(.83*x+.39*z-phase*1.42)+.045*sin(-.35*x+1.26*z-phase*1.92)+.061*sin(.43*x-.22*z+phase*.87)
   hull.rotation.z=.047*sin(t*1.65)+speed*.031*cos(t*4.75)
   hull.rotation.x=-speed*.042+.018*cos(t*2.4)
   sail.rotation.y=.13*sin(2.3*t)-.077
   pennant.rotation.y=.32*sin(4*t)+.18*sin(11*t)+speed*.55
   pennant.rotation.z=.065*cos(5*t)
   if(reduceMotion){
    hull.rotation.x=hull.rotation.z=0
    hull.position.y*=.33
    sail.rotation.y=-.077
    pennant.rotation.set(0,.33,0)
   }
   fitting.update(a,step,root.rotation.y,speed)
   const wash=reduceMotion?0:Math.max(0,speed-1)
   wake.scale.set(1+wash*.33,1,1+wash*.95)
   wake.position.z=-wash*1.65
   wake.userData.advance(phase,speed)
   spray.visible=speed>.1
   spray.position.y=hull.position.y
   actor.userData.update(dt)
  }
 }
 return root
}

const inverse=new T.Matrix4(),temp=new T.Vector3()
function saddle(actor,id){
 const root=new T.Group(),wolf=id==='wolf',moon=id==='elk'
 const kind=wolf?'Husky':'Deer'
 const animal=hero(kind,wolf?1.92:2.14)
 const seat=animal.getObjectByName(kind+'__Torso2')
 const skull=animal.getObjectByName(kind+'__Head')
 const gear=new T.Group(),saddleColor=wolf?0x9c3454:moon?0x46388a:teal
 const leatherwork=part(id+' tack',({box,oval,beam,gem})=>{
  oval(saddleColor,0,.189,0,.445,.132,.481)
  oval(leather,0,.243,0,.414,.126,.311)
  for(const s of [-1,1]){
   box(saddleColor,s*.331,.025,0,.117,.417,.552)
   box(gold,s*.337,-.159,0,.126,.052,.563)
   beam(leather,[s*.24,.29,.18],[s*.422,.025,.11],.041)
   box(wood,s*.431,.031,.11,.139,.05,.16)
   gem(moon?mint:gold,s*.408,-.014,-.115,.078,.127,.074)
   beam(leather,[s*.26,.49,.12],[s*.133,.44,.923],.018)
  }
  beam(gold,[-.32,.324,-.232],[.32,.324,-.232],.051)
 })
 const crest=part(id+' headgear',({beam,gem})=>{
  const color=moon?mint:0xf3cb8e
  for(const s of [-1,1]){
   if(!wolf){
    const a=[s*.082,.085,.019],b=[s*.255,.414,.029],c=[s*.445,.566,-.14]
    beam(color,a,b,.052,.034);beam(color,b,c,.035,.013)
    beam(color,[s*.19,.27,.026],[s*.175,.495,.16],.035,.008)
    beam(color,[s*.351,.49,-.06],[s*.38,.695,.019],.029,.008)
    if(moon)gem(0x9bccff,...c,.06,.116,.054)
   }
   beam(gold,[s*.15,.089,.083],[0,.048,.189],.028)
  }
  gem(moon?0x99eaff:gold,0,.039,.205,.066,.095,.064)
 })
 actor.scale.setScalar(.915)
 actor.position.set(0,.023,-.051)
 gear.add(leatherwork,actor);root.add(animal,gear,crest)
 const legs=['l','r'].map(s=>actor.getObjectByName('Knight__upperleg'+s)).filter(Boolean)
 const base=legs.map(b=>b.quaternion.clone())
 let moving=false
 function bolt(bone,target){
  temp.setFromMatrixPosition(bone.matrixWorld).applyMatrix4(inverse)
  target.position.copy(temp)
 }
 root.userData={
  pov(hidden){actor.visible=!hidden},
  play(label,force){
   moving=label==='run'||label==='walk'
   animal.userData.play(moving?'run':'idle')
   actor.userData.play(moving?'idle':label,force)
  },
  fight(){},
  update(dt){
   animal.userData.update(dt)
   animal.updateWorldMatrix(true,true);inverse.copy(root.matrixWorld).invert()
   bolt(seat,gear);bolt(skull,crest)
   legs.forEach((bone,i)=>bone.quaternion.copy(base[i]))
   actor.userData.update(dt)
   legs.forEach((bone,i)=>{base[i].copy(bone.quaternion);bone.rotateZ(i?-.59:.59)})
   actor.rotation.x=moving?.13:0
  },
  dispose(){actor.userData.dispose();animal.userData.dispose()}
 }
 root.userData.update(0)
 return root
}

export function rider(actor,p,reduceMotion=false){
 if(p.zone==='sea')return skiff(actor,p,reduceMotion)
 return ['stag','elk','wolf'].includes(p.mount)?saddle(actor,p.mount):actor
}
