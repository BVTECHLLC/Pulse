// Articulated raid creatures. All paint, plates, teeth and runes on a limb
// share one mesh. Poses move only the joints, never rebuild vertex arrays.
import * as T from 'three'
import {hero} from './assets.js'
import {sculptGuardians,poseGuardian} from './guardians.js'

const {sin,cos,abs,PI,min,max}=Math
const steel=0x4a5374,iron=0x28243c,brass=0xc07844,gold=0xffc45f,bone=0xffecd2,slate=0x191930
const red=0xb13547,ember=0xff6628,cyan=0x5ef9fe,glacier=0x8cd8ff,cream=0xfff3d3,purple=0x713eac
const side=[-1,1], up=new T.Vector3(0,1,0)
const shapes=new Map(),templates=new Map()
function unit(key,build){
  if(!shapes.has(key)){
    let g=build()
    if(g.index)g=g.toNonIndexed()
    // Use the smooth radial normals of a sphere for fur and rounded armor.
    // Cylinders retain their hard cap edges, and jewels keep sharp facets.
    shapes.set(key,{position:g.attributes.position,normal:key==='orb'?g.attributes.position:g.attributes.normal})
  }
  return shapes.get(key)
}
const cube=unit('box',()=>new T.BoxGeometry())
const ball=unit('orb',()=>new T.IcosahedronGeometry(1,0))
const cut=unit('gem',()=>new T.OctahedronGeometry())
const normalMatrix=new T.Matrix3(),edge=new T.Vector3()
const temp=new T.Vector3(), paint=new T.Color(), mat=new T.Matrix4(), quat=new T.Quaternion()
const XYZ=(a,b,c)=>new T.Vector3(a,b,c)
function add(j,g,c,x,y,z,w,h,d,q=null){
  paint.set(c)
  // Value boost for luminous facet highlights. Rest of the surface uses
  // physically lit through transformed normals in the same vertex-color draw call.
  if(c===ember||c===cyan||c===gold)paint.multiplyScalar(1.65)
  mat.compose(XYZ(x,y,z),q||new T.Quaternion(),XYZ(w,h,d))
  normalMatrix.getNormalMatrix(mat)
  for(let i=0;i<g.position.count;i++){
    temp.fromBufferAttribute(g.position,i).applyMatrix4(mat)
    j.p.push(temp.x,temp.y,temp.z)
    temp.fromBufferAttribute(g.normal,i).applyNormalMatrix(normalMatrix)
    j.n.push(temp.x,temp.y,temp.z)
    const shade=.935+.125*temp.y
    j.c.push(paint.r*shade,paint.g*shade,paint.b*(.5+.5*shade))
  }
}
function orb(j,c,x,y,z,w,h=w,d=w){add(j,ball,c,x,y,z,w,h,d)}
function gem(j,c,x,y,z,w,h=w,d=w){add(j,cut,c,x,y,z,w,h,d)}
function box(j,c,x,y,z,w,h,d,rz=0,rx=0){add(j,cube,c,x,y,z,w,h,d,quat.setFromEuler(new T.Euler(rx,0,rz)))}
function pipe(j,c,a,b,r,s=r,n=7){
  const v=XYZ(...b).sub(XYZ(...a)),l=v.length()
  if(l<.0001)return
  const ratio=s/r
  const shape=unit('tube'+n+'/'+ratio,()=>new T.CylinderGeometry(ratio,1,1,n))
  add(j,shape,c,(a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2,r,l,r,quat.setFromUnitVectors(up,v.normalize()))
}
function face(j,c,a,b,d){
  paint.set(c);j.p.push(...a,...b,...d)
  const n=temp.fromArray(b).sub(edge.fromArray(a))
  n.cross(edge.set(d[0]-a[0],d[1]-a[1],d[2]-a[2])).normalize()
  for(let i=0;i<3;i++){
    j.c.push(paint.r,paint.g,paint.b)
    j.n.push(n.x,n.y,n.z)
  }
}
function joint(parent,name,x=0,y=0,z=0){
  const node=new T.Group()
  node.name=name
  node.position.set(x,y,z)
  node.p=[];node.c=[];node.n=[]
  parent.add(node)
  return node
}
function finish(root){
  const parts=[]
  root.traverse(n=>{if(n.p?.length)parts.push(n)})
  for(const j of parts){
    const geom=new T.BufferGeometry()
    geom.setAttribute('position',new T.Float32BufferAttribute(j.p,3))
    geom.setAttribute('color',new T.Float32BufferAttribute(j.c,3))
    geom.setAttribute('normal',new T.Float32BufferAttribute(j.n,3))
    geom.computeBoundingSphere()
    const mesh=new T.Mesh(geom,null)
    mesh.castShadow=mesh.receiveShadow=true
    j.add(mesh)
    delete j.p;delete j.c;delete j.n
  }
}
function seal(j,x,y,z,r,glow){
  for(const [k,c,rad] of [[0,brass,1],[1,slate,.83],[2,gold,.68],[3,iron,.57]]){
    const d=z+k*.066*r
    pipe(j,c,[x,y,d],[x,y,d+.07*r],rad*r,rad*r,10)
  }
  gem(j,glow,x,y,z+.32*r,r*.45,r*.72,r*.39)
}
function colossus(root){
  // Vaultheart's sealed sun crest comes from the old Gilded Deep guardian.
  const body=joint(root,'body',0,2,0), head=joint(body,'head',0,.6,.19)
  pipe(body,iron,[0,-.87,0],[0,.6,0],.56,1.06,10)
  pipe(body,steel,[0,-.45,0],[0,.53,0],.72,1.13,10)
  pipe(body,brass,[0,-.66,0],[0,-.43,0],.7,.81,10)
  pipe(body,brass,[0,.48,0],[0,.57,0],1.14,1.15,10)
  seal(body,0,.05,.87,.55,ember)
  box(head,iron,0,.29,.14,1.05,.74,.82)
  pipe(head,steel,[0,.5,.13],[0,.94,.13],.73,.42,8)
  box(head,brass,0,.5,.51,1.22,.09,.29)
  gem(head,gold,0,.57,.7,.15,.3,.13)
  for(const k of side){
    box(head,ember,.22*k,.32,.55,.39,.085,.08,.16*k)
    pipe(head,gold,[k*.43,.62,.14],[k*.86,1.21,-.14],.19,0)
    pipe(body,brass,[k*.71,.33,-.57],[k*.84,1.53,-.64],.205,.28)
    pipe(body,slate,[k*.84,1.53,-.64],[k*.844,1.56,-.64],.2)
    const leg=joint(root,'leg'+k,k*.47,1.38,0)
    pipe(leg,iron,[0,-1.22,0],[0,0,0],.37,.29)
    pipe(leg,steel,[0,-1.14,0],[0,-.47,0],.43,.36)
    box(leg,slate,0,-1.18,.1,.84,.38,1.02)
    box(leg,brass,0,-1.12,.15,.86,.11,1)
    seal(leg,0,-.49,.29,.27,ember)
    const arm=joint(body,'arm'+k,1.21*k,.31,0)
    orb(arm,steel,0,0,0,.76,.72,.79)
    seal(arm,0,.04,.59,.4,ember)
    for(let n=-1;n<=1;n++)pipe(arm,n===0?gold:brass,[k*n*.26,.36,0],[k*(n*.42+.3),1.18-.18*abs(n),-.12],.18,0)
    pipe(arm,iron,[0,-.1,0],[k*.4,-.78,.12],.3,.34)
    const fist=joint(arm,'fist'+k,k*.4,-.78,.12)
    pipe(fist,brass,[0,0,0],[0,-.85,.27],.44,.57)
    pipe(fist,steel,[0,-.09,.03],[0,-.66,.21],.46,.55)
    for(let n=-1;n<=1;n++)box(fist,iron,n*.288,-1,.41,.26,.51,.49)
    seal(fist,0,-.46,.63,.25,gold)
  }
  return 4
}
function wyvern(root){
  const body=joint(root,'body',0,1.85,0), head=joint(body,'head',0,.16,.74)
  orb(body,0x344e8e,0,0,0,.72,.78,1.34)
  orb(body,glacier,0,-.21,.51,.57,.48,.91)
  pipe(head,0x4979ba,[0,0,0],[0,.5,.59],.46,.32)
  orb(head,purple,0,.52,.7,.52,.42,.62)
  box(head,0x33457c,0,.41,1,.64,.27,.58)
  box(head,0xa1d9f3,0,.23,1,.55,.09,.55)
  gem(head,cyan,0,.81,.81,.12,.29,.25)
  let prev=body
  for(let i=0;i<5;i++){
    const t=joint(prev,'tail'+i,0,-.064,i===0?-.76:-.52)
    pipe(t,i%2?purple:0x344e8e,[0,0,0],[0,-.064,-.52],.34-i*.059,.29-i*.057)
    gem(t,cyan,0,.27-i*.03,-.28,.13,.37-i*.04,.19)
    prev=t
  }
  gem(prev,glacier,0,-.04,-.71,.22,.22,.55)
  for(const k of side){
    gem(head,cyan,k*.318,.6,1,.13,.095,.14)
    pipe(head,0xab7cef,[k*.3,.69,.52],[k*.66,1.19,-.22],.165,0)
    pipe(head,bone,[k*.23,.39,1.22],[k*.25,.17,1.23],.066,0)
    const limb=joint(body,'leg'+k,k*.41,-.26,-.26)
    pipe(limb,0x384078,[0,0,0],[k*.26,-.56,-.22],.27,.16)
    pipe(limb,purple,[k*.26,-.56,-.22],[k*.17,-.87,.12],.16,.12)
    for(const i of side)pipe(limb,gold,[k*.17,-.87,.12],[k*.17+i*.11,-.94,.36],.072,0)
    const wing=joint(body,'wing'+k,k*.43,.16,0)
    pipe(wing,0x3f427b,[0,0,0],[k*1.32,.87,.12],.22,.16)
    face(wing,0x713eac,[0,0,0],[k*1.32,.87,.12],[k*.38,.04,-1.18])
    const tip=joint(wing,'tip'+k,k*1.32,.87,.12)
    const blades=[[k*2.46,.41,-.54],[k*2.14,-.06,-1.12],[k*1.44,-.61,-1.53],[k*.65,-1.16,-1.69],[k*-.45,-1.35,-1.34],[k*-.94,-.83,-1.29]]
    for(const [i,a] of blades.entries()){
      const b=blades[i+1]
      if(b){
        const mid=a.map((v,j)=>.295*(v+b[j]))
        mid[1]+=.13
        face(tip,i%2?0x9967df:0x7440bb,[0,0,0],mid,a)
        face(tip,i%2?0x554098:0x8455ba,[0,0,0],b,mid)
        face(tip,i%2?0x65c5ee:0x95b7ff,mid,b,a)
      }
      pipe(tip,i===0?glacier:0x504a89,[0,0,0],a,i===0?.135:.07,.017,5)
      gem(tip,cyan,...a,.074,.12,.09)
    }
    pipe(tip,cyan,[0,0,0],[k*.36,.61,0],.16,0)
    gem(tip,gold,0,0,0,.23)
  }
  return 3.82
}
function breaker(root){
  // A basalt caldera carried by a six-legged tunnelling crab.
  const body=joint(root,'body',0,1.17,0), head=joint(body,'head',0,-.06,.95)
  orb(body,0x45283f,0,.02,0,1.64,.93,1.33)
  pipe(body,ember,[0,.14,0],[0,.6,0],1.42,1.29,10)
  pipe(body,iron,[0,.26,0],[0,1.36,0],1.49,.84,10)
  pipe(body,brass,[0,1.25,0],[0,1.46,0],.88,.94,10)
  pipe(body,ember,[0,1.47,0],[0,1.49,0],.76,.76,10)
  for(let i=0;i<10;i++){
    const a=i*PI/5
    pipe(body,slate,[.67*sin(a),1.26,.67*cos(a)],[.93*sin(a),1.74+.15*sin(i*1.49),.93*cos(a)],.245,.114,5)
    gem(body,ember,1.23*sin(a),.81,1.23*cos(a),.13,.47,.13)
  }
  const heart=joint(body,'heart',0,1.88,0)
  gem(heart,ember,0,0,0,.47,.78,.47)
  gem(heart,gold,0,.43,0,.26,.41,.26)
  box(head,steel,0,0,.15,1.43,.67,.72)
  for(const k of side){
    gem(head,gold,k*.39,.09,.55,.23,.13,.19)
    pipe(head,bone,[k*.46,-.2,.45],[k*.27,-.54,.73],.19,.016)
    for(let i=-1;i<=1;i++){
      const leg=joint(body,'leg'+k+'_'+i,1.05*k,-.1,i*.7)
      const knee=[k*(.96-.08*abs(i)),.22,i*.33]
      pipe(leg,steel,[0,0,0],knee,.26,.31,5)
      pipe(leg,iron,knee,[k*(1.33-.21*abs(i)),-1.05,i*.55],.34,.038,5)
      orb(leg,brass,...knee,.33)
      gem(leg,ember,knee[0]+k*.16,.31,i*.33,.24)
    }
    const claw=joint(body,'arm'+k,1.13*k,.08,.75)
    pipe(claw,brass,[0,0,0],[k*.58,-.32,.94],.29,.33)
    orb(claw,0x592f48,k*.58,-.32,.94,.68,.56,.61)
    pipe(claw,iron,[k*.67,-.31,1.06],[k*.49,-.51,1.87],.44,.04)
    pipe(claw,ember,[k*.52,-.27,1.24],[k*.27,.1,1.87],.21,.043)
    gem(claw,gold,k*.58,-.06,1.22,.2)
  }
  return 3.94
}
function quadruped(root,kind){
  const elk=kind==='yule'
  const fur=elk?0xaf6243:0x6681ca, neck=elk?cream:0xabe3ff
  const scale=elk?1.6:.97
  const size=joint(root,'size')
  size.scale.setScalar(scale)
  const body=joint(size,'body',0,.91,0), head=joint(body,'head',0,.16,.57)
  orb(body,fur,0,0,0,.47,.46,.85)
  pipe(head,neck,[0,0,0],[0,elk?.59:.36,.19],.42,.33)
  const h=elk?.73:.42
  orb(head,fur,0,h,.31,.41,.42,.48)
  orb(head,neck,0,h-.16,.63,.28,.21,.32)
  orb(head,elk?red:slate,0,h-.08,.84,.14,.12,.13)
  const tail=joint(body,'tail0',0,.03,-.6)
  if(elk){
    orb(tail,cream,0,0,-.14,.17,.23,.21)
    pipe(head,red,[0,.17,.05],[0,.31,.12],.46,.45,10)
    gem(head,gold,0,.17,.54,.14,.2,.12)
    box(body,red,0,.32,-.22,.94,.24,.9)
    box(body,0x17745c,0,.65,-.22,.64,.55,.56)
    box(body,gold,0,.65,-.22,.12,.59,.58)
    box(body,gold,0,.65,-.22,.67,.58,.1)
  }else{
    pipe(tail,fur,[0,0,0],[0,.2,-.45],.18,.24)
    pipe(tail,neck,[0,.2,-.45],[0,.51,-.92],.24,0)
  }
  for(const k of side){
    for(const i of side){
      const leg=joint(size,'leg'+k+'_'+i,k*.25,.89,i*.47)
      const knee=[k*.045,-.46,-i*.068]
      pipe(leg,fur,[0,0,0],knee,.21,.113)
      pipe(leg,elk?0x744539:0x474f96,knee,[k*.056,-.8,.01],.113,.086)
      box(leg,elk?iron:neck,k*.056,-.793,.07,.211,.181,.27)
    }
    orb(head,slate,k*.236,h+.02,.637,.099,.132,.117)
    gem(head,k===1?cyan:gold,k*.236,h+.024,.701,.07,.103,.07)
    if(elk)pipe(head,cream,[k*.093,h+.153,.697],[k*.304,h+.197,.563],.043,.033)
    pipe(head,fur,[k*.216,h+.22,.23],[k*.41,h+.64,.16],.166,.01)
    if(elk){
      let a=[k*.16,h+.19,.19]
      for(const b of [[k*.5,h+.51,.06],[k*.89,h+.61,0],[k*1.06,h+.93,-.07]]){
        pipe(head,gold,a,b,.076,.054)
        pipe(head,bone,b,[b[0]-k*.083,b[1]+.33,b[2]+.05],.063,0)
        a=b
      }
      orb(head,red,k*.89,h+.47,0,.098)
      orb(head,0x40bf98,k*.51,h+.37,.06,.082)
    }else{
      for(let i=0;i<3;i++)gem(body,glacier,k*.33,.22+i*.045,.45-i*.2,.13,.33,.13)
      pipe(head,neck,[k*.23,h-.03,.31],[k*.58,h-.23,.04],.166,0)
    }
  }
  return elk?4.97:2.1
}
function soldier(root,kind){
  const sap=kind==='sapper', bow=kind==='archer'
  const cloth=sap?0xb34235:bow?0x294665:0x54253f
  const body=joint(root,'body',0,.96,0), head=joint(body,'head',0,.32,0)
  pipe(body,cloth,[0,-.46,0],[0,.29,0],.33,.41)
  pipe(body,brass,[0,-.28,0],[0,-.16,0],.37,.38)
  orb(head,slate,0,.15,0,.43,.43,.42)
  if(sap){
    pipe(body,brass,[0,-.44,-.44],[0,.41,-.44],.32)
    for(const a of [-.33,.31])pipe(body,iron,[0,a,-.44],[0,a+.09,-.44],.36)
    pipe(body,bone,[0,.42,-.44],[.2,.74,-.5],.038)
    gem(body,ember,.2,.74,-.5,.11,.18,.11)
  }
  pipe(head,bow?cloth:steel,[0,.22,0],[0,.57,0],.48,.23)
  if(bow)pipe(head,cloth,[0,.53,0],[0,.73,-.29],.25,0)
  else pipe(head,brass,[0,.19,0],[0,.28,0],.5)
  if(!sap&&!bow){
    box(head,red,0,.64,0,.12,.26,.53)
    seal(body,0,.08,.37,.183,ember)
  }
  for(const k of side){
    box(head,sap?gold:ember,k*.144,.088,.36,.164,.08,.076,.18*k)
    if(sap){
      pipe(head,brass,[k*.15,.08,.36],[k*.15,.08,.45],.12)
      pipe(head,slate,[k*.15,.08,.448],[k*.15,.08,.461],.092)
      gem(head,gold,k*.15,.08,.469,.066,.064,.045)
    }
    const leg=joint(root,'leg'+k,k*.18,.63,0)
    pipe(leg,steel,[0,0,0],[0,-.49,0],.156,.129)
    box(leg,iron,0,-.5,.07,.33,.24,.411)
    const arm=joint(body,'arm'+k,k*.42,.18,0)
    pipe(arm,iron,[0,0,0],[k*.11,-.44,.18],.145,.11)
    orb(arm,brass,0,.016,0,.239)
    orb(arm,bow?brass:steel,k*.11,-.44,.18,bow?.145:.23)
    if(!sap&&!bow){
      pipe(arm,brass,[k*.11,-.26,.05],[k*.11,-.59,.247],.254,.31)
      for(let i=-1;i<2;i++)gem(arm,gold,k*.11+i*.12,-.43,.43,.073,.092,.126)
    }
    if(bow&&k===1){
      for(const s of side){
        pipe(arm,gold,[.11,-.61,.23],[.11,-.36,.23+s*.59],.062,.034)
        pipe(arm,cream,[.11,-.36,.23+s*.59],[.11,-.26,.23],.012)
      }
      pipe(arm,bone,[.11,-.26,.23],[.11,-.98,.23],.023)
      pipe(arm,steel,[.11,-.89,.23],[.11,-1.1,.23],.067,0)
    }
    if(sap&&k===1){
      orb(arm,slate,.11,-.55,.28,.258)
      gem(arm,ember,.11,-.75,.44,.075,.091,.081)
    }
  }
  return 2.13
}
function wisp(root){
  const body=joint(root,'body',0,1.18,0), head=joint(body,'head')
  gem(body,purple,0,0,0,.41,.71,.41)
  orb(head,slate,0,.09,.21,.36,.26,.29)
  for(const k of side){
    gem(head,cyan,k*.125,.14,.47,.062,.123,.046)
    const wing=joint(body,'wing'+k,.28*k,.12,0)
    for(let i=0;i<3;i++)pipe(wing,[glacier,purple,cyan][i],[0,0,0],[k*(.57-i*.035),.68-i*.48,-.16],.154,0,5)
  }
  const halo=joint(body,'halo',0,-.07,0)
  for(let i=0;i<9;i++)gem(halo,cyan,sin(i*2*PI/9)*.62,0,cos(i*2*PI/9)*.62,.049,.097,.049)
  return 2.21
}

// The three new rulers have different windup silhouettes. The flower fans
// open, the admiral levels his cannons and the Oracle lifts its tidal crown.
const leaf=0x298566,lime=0x92da48,petal=0xe52879,rose=0xff8ac7,plum=0x5a1b54
const midnight=0x172850,sea=0x16656f,pearl=0xcefbff,indigo=0x5240af,aqua=0x16bdca
function briar(root){
  const body=joint(root,'body',0,1.24,0),head=joint(body,'head',0,.97,.23)
  orb(body,leaf,0,-.24,0,.94,.64,.76)
  pipe(body,leaf,[0,-.13,0],[0,.92,.09],.62,.39)
  for(let i=0;i<10;i++){
    const a=i*PI/5,t=i%2?1.37:1.19
    const A=[0,-.14,0],B=[t*sin(a),-.24,t*cos(a)]
    pipe(body,i%2?leaf:lime,A,B,.24,.009,5)
    gem(body,rose,B[0]*.75,-.16,B[2]*.75,.116,.224,.116)
  }
  // Bell-shaped calyx and snapping jaws.
  orb(head,plum,0,.24,.07,.77,.69,.69)
  orb(head,red,0,.03,.52,.56,.41,.36)
  const jaw=joint(head,'jaw',0,-.11,.35)
  orb(jaw,petal,0,-.16,.24,.64,.22,.47)
  orb(head,petal,0,.17,.58,.66,.16,.45)
  for(let i=-2;i<=2;i++){
    const z=.95-.042*i*i
    pipe(head,bone,[i*.19,.14,z],[i*.183,-.07,z+.03],.087,0,5)
    pipe(jaw,cream,[i*.18,-.14,z-.33],[i*.181,.013,z-.34],.067,0,5)
  }
  for(const k of side){
    orb(head,slate,k*.32,.49,.58,.23,.22,.14)
    gem(head,gold,k*.32,.49,.69,.087,.188,.066)
    for(const j of side){
      const rootlet=joint(body,'leg'+k+'_'+j,k*.53,-.08,.36*j)
      pipe(rootlet,leaf,[0,0,0],[k*.54,-.41,.41*j],.27,.21,6)
      pipe(rootlet,leaf,[k*.54,-.41,.41*j],[.68*k,-1.12,.63*j],.21,.027,6)
      gem(rootlet,lime,k*.54,-.36,j*.41,.24,.32,.24)
    }
    const wing=joint(head,'wing'+k,.12*k,.31,-.39)
    for(let i=0;i<5;i++){
      const a=.18+.59*i
      const pt=(r,t,z)=>[k*r*sin(a+t),r*cos(a+t),z]
      const tip=pt(1.65,0,.03),mid=pt(.97,0,.32)
      for(const j of side){
        const rim=pt(1.2,j*.33,.19)
        face(wing,j===1?petal:plum,[0,0,0],rim,mid)
        face(wing,j===1?rose:petal,mid,rim,tip)
      }
      pipe(wing,rose,pt(.46,0,.27),mid,.072,.013,5)
      gem(wing,gold,...tip,.073,.113,.073)
    }
    const arm=joint(body,'arm'+k,.39*k,.52,0)
    pipe(arm,leaf,[0,0,0],[.78*k,.34,.23],.18,.13)
    pipe(arm,leaf,[.78*k,.34,.23],[1.24*k,-.24,.85],.13,.113)
    gem(arm,petal,1.24*k,-.24,.85,.24,.46,.23)
    for(const j of side)pipe(arm,lime,[1.24*k,-.23,.85],[1.32*k,j*.23-.27,1.35],.12,.01)
  }
  return 4.21
}
function admiral(root){
  const body=joint(root,'body',0,1.81,0),head=joint(body,'head',0,.72,.05)
  pipe(body,midnight,[0,-.86,0],[0,-.22,0],1.02,.71,10)
  pipe(body,sea,[0,-.33,0],[0,.68,0],.69,1.01,10)
  pipe(body,red,[0,-.41,0],[0,-.18,0],.78,.73,10)
  seal(body,0,.18,.86,.36,cyan)
  pipe(head,steel,[0,0,0],[0,.85,0],.42,.61,10)
  box(head,slate,0,.41,.45,.94,.26,.23)
  box(head,ember,0,.42,.575,.76,.081,.038)
  pipe(head,gold,[0,.77,0],[0,.86,0],.8,1.16,10)
  pipe(head,midnight,[0,.86,0],[0,1.32,0],1.16,.53,10)
  seal(head,0,1,.98,.213,ember)
  for(const k of side){
    pipe(head,gold,[0,.77,1],[1.14*k,1.23,.39],.048,.039)
    pipe(head,midnight,[0,.92,.82],[1.14*k,1.23,.39],.23,.08)
    for(let i=0;i<3;i++){
      box(body,gold,k*.47,.37-.23*i,.68,.084,.084,.14)
      pipe(head,i===1?rose:red,[0,1.17,0],[k*(.57+i*.19),1.92-i*.171,-.29],.126,.006)
    }
    const leg=joint(root,'leg'+k,.44*k,1.16,0)
    pipe(leg,iron,[0,0,0],[0,-.76,0],.35,.29)
    pipe(leg,brass,[0,-.91,0],[0,-.51,0],.37,.41)
    box(leg,slate,0,-.94,.12,.76,.43,.91)
    box(leg,gold,0,-.94,.587,.71,.105,.049)
    const arm=joint(body,'arm'+k,1.07*k,.39,0)
    orb(arm,steel,0,.06,0,.56,.56,.56)
    pipe(arm,brass,[0,.12,0],[0,.34,0],.61,.51,10)
    for(let i=-2;i<=2;i++)pipe(arm,gold,[.22*i,.16,.5-.063*i*i],[.23*i,-.24,.51-.061*i*i],.048,.088,5)
    // Twin broadside pieces with heat glowing inside the recessed bores.
    const cannon=joint(arm,'cannon'+k,.2*k,-.64,.16)
    pipe(cannon,iron,[0,0,-.61],[0,0,1.56],.47,.34,10)
    for(const j of [-.45,.37,1.36])pipe(cannon,brass,[0,0,j],[0,0,j+.18],.49-j*.064,.51-j*.064,10)
    pipe(cannon,brass,[0,0,1.49],[0,0,1.63],.43,.45,10)
    pipe(cannon,slate,[0,0,1.63],[0,0,1.65],.34,.34,10)
    gem(cannon,ember,0,0,1.66,.22,.22,.064)
    seal(arm,k*.191,-.59,.28,.29,ember)
  }
  return 4.57
}
function ray(root){
  const body=joint(root,'body',0,1.01,0),head=joint(body,'head',0,0,.49)
  orb(body,indigo,0,0,0,.55,.26,.82)
  orb(head,midnight,0,.013,.12,.54,.25,.33)
  orb(head,pearl,0,-.084,.16,.41,.14,.31)
  for(const k of side){
    orb(head,cyan,k*.27,.08,.37,.071)
    pipe(head,aqua,[k*.31,0,.18],[k*.59,.22,.67],.144,0)
    const wing=joint(body,'wing'+k,.32*k,0,.06)
    const tip=joint(wing,'tip'+k,.79*k,.02,-.14)
    for(let i=0;i<5;i++){
      const z=.41-i*.216
      const a=[0,.11,z],b=[0,.11,z-.216],c=[k*.79,.02,z*.5-.14],d=[k*.79,.02,z*.5-.248]
      face(wing,i%2?indigo:sea,a,b,c);face(wing,i%2?sea:indigo,c,d,b)
      face(tip,i===0||i===4?cyan:aqua,[0,0,z*.5],[0,0,z*.5-.108],[k*.71,.11,-.47])
      gem(wing,cyan,k*.53,.07,z*.62-.097,.038,.045,.048)
    }
  }
  let tail=body
  for(let i=0;i<5;i++){
    tail=joint(tail,'tail'+i,0,0,i===0?-.56:-.34)
    pipe(tail,i===4?cyan:midnight,[0,0,0],[0,0,-.36],.086-i*.013,.071-i*.015,5)
  }
  return 1.96
}
function oracle(root){
  // A floating nautilus priestess with a crown of satellites, split veil
  // and eight phosphorescent tendrils.
  const body=joint(root,'body',0,1.79,0),head=joint(body,'head',0,.4,.03)
  pipe(body,sea,[0,-.27,0],[0,.48,0],.62,1.01,10)
  orb(head,midnight,0,.41,0,.97,.91,.83)
  orb(head,indigo,0,.7,-.11,1.22,.99,.92)
  orb(head,midnight,0,.52,.64,.74,.56,.39)
  seal(head,0,.56,1,.344,cyan)
  pipe(head,aqua,[0,1.08,-.07],[0,1.69,-.07],1.17,.34,10)
  pipe(head,gold,[0,1.08,-.07],[0,1.22,-.07],1.19,1.05,10)
  const halo=joint(head,'halo',0,1.82,-.07)
  for(let i=0;i<12;i++){
    const a=i*PI/6
    gem(halo,i%2?gold:cyan,.91*sin(a),0,.91*cos(a),.098,i%2?.22:.39,.098)
  }
  for(let i=0;i<8;i++){
    const a=i*PI/4,x=sin(a),z=cos(a)
    const curl=joint(body,'curl'+i,.53*x,-.09,.53*z)
    const bend=[x*.68,-.59,z*.68],tip=[x*.98,-1.35,z*.98]
    pipe(curl,indigo,[0,0,0],bend,.24,.17,6)
    pipe(curl,aqua,bend,tip,.17,.093,6)
    pipe(curl,pearl,tip,[x*.99+.243*z,-1.46,z*.99-.243*x],.094,0,6)
    gem(curl,cyan,...bend,.19,.21,.19)
  }
  for(const k of side){
    const wing=joint(body,'wing'+k,.82*k,.41,-.11)
    for(let i=0;i<4;i++){
      const tip=[k*(1.44-i*.156),1.23-i*.49,-.31]
      face(wing,i%2?indigo:sea,[0,.51,.06],[0,-.34,.06],tip)
      pipe(wing,i%2?cyan:pearl,[0,.21,0],tip,.101,.004,6)
    }
  }
  return 4.54
}

const generators={...sculptGuardians({joint,gem,orb,pipe,face,box,seal}),ray,briar,oracle,admiral,brawler:soldier,sapper:soldier,archer:soldier,wisp,wolf:quadruped,
  yule:quadruped,wyvern,colossus,breaker}
const skinHeights={Skeleton_Warrior:1.83,Skeleton_Mage:1.86,Wasp:.95,Spider:.56,Frog:.55,Snake:.96}

// Smooth motion between snapshots. Rapid dives still converge to their
// advertised impact points promptly. The simulation retains all hit tests.
function sync(root,m,dt){
  const teleport=!root.started||Math.hypot(root.position.x-m.x,root.position.z-m.z)>7
  const mix=teleport?1:1-Math.exp(-dt*(m.state==='strike'?25:19))
  root.started=true
  root.position.x+=(m.x-root.position.x)*mix
  root.position.y=m.y||0
  root.position.z+=(m.z-root.position.z)*mix
  const diff=m.yaw-root.rotation.y
  root.rotation.y+=Math.atan2(sin(diff),cos(diff))*mix
}
function borrowed(id){
  const root=new T.Group(), model=hero(id,skinHeights[id])
  root.add(model)
  model.userData.fight(true)
  let clock=0, prev=''
  const fly=id==='Wasp'
  root.userData.height=skinHeights[id]+(fly?.94:0)
  root.userData.update=(m,dt)=>{
    sync(root,m,dt)
    root.visible=m.hp>0||m.death<.65
    if(!root.visible)return
    clock+=dt
    if(fly)model.position.y=.86+.1*sin(clock*4)
    const label=m.hp<=0?'death':m.state==='strike'?'attack':m.state==='stagger'?'hit':m.state==='chase'?'run':m.state==='patrol'?'walk':'idle'
    if(label!==prev)model.userData.play(label,true)
    prev=label
    model.userData.update(dt)
    model.rotation.x=m.state==='windup'?-.19:0
    model.scale.setScalar(m.hp<=0?max(.01,1-m.death/.65):1)
  }
  root.userData.dispose=()=>model.userData.dispose()
  return root
}
// These fittings are baked into the base rig once per champion. Their
// silhouettes and weapons follow the same bones used by the combat pose.
function regalia(root,skin){
  const body=root.getObjectByName('body'),head=root.getObjectByName('head')
  if(skin==='collector'){
    // An Office of Lamps counting machine. The dial counts backwards as
    // the target winds up. Its two quills follow the wing joints.
    const wheel=joint(body,'collectorDial',0,.34,-.45)
    for(let j=0;j<12;j++){
      const point=(n,r)=>[r*sin(n*PI/6),r*cos(n*PI/6),0]
      pipe(wheel,j%3?brass:gold,point(j,1.09),point(j+1,1.09),.089)
      pipe(wheel,gold,point(j,.91),point(j,1.23),.054,.088)
      if(j%3===0)gem(wheel,ember,...point(j,1.34),.11,.11,.11)
    }
    orb(head,midnight,0,.19,.11,.53,.55,.4)
    for(const k of side){
      gem(head,gold,k*.17,.14,.54,.078,.18,.059)
      pipe(head,gold,[k*.43,.36,.07],[k*.64,.89,-.11],.149,.016)
      const wing=root.getObjectByName('wing'+k)
      pipe(wing,brass,[0,.23,0],[k*.79,-.86,.31],.095,.042)
      for(let j=0;j<5;j++){
        const x=k*(.16+j*.13),y=.18-j*.17
        face(wing,j%2?glacier:gold,[x,y,0],[x+k*.79,y+.24,-.16],[x+k*.11,y-.2,.14])
      }
    }
    seal(body,0,-.32,.42,.26,ember)
    for(let i=0;i<6;i++){
      const a=i*PI/3,x=sin(a)*.47,z=cos(a)*.47
      pipe(body,indigo,[x,-.22,z],[x*1.46,-.95,z*1.46],.17,.07)
      gem(body,gold,x*1.46,-.95,z*1.46,.081,.2,.081)
    }
    return 3.2
  }
  if(skin==='caisson'){
    // Caisson is a clockwork nautilus. The old glass float inside its
    // shell became a pressure gauge, the service hatch its armored beak.
    const gauge=joint(body,'pressureGauge',0,.35,-.29)
    orb(gauge,sea,0,0,0,.76,.72,.49)
    for(let i=0;i<19;i++){
      const a=i*.51,r=.16+.035*i
      const x=r*sin(a),y=r*cos(a)
      orb(gauge,i%2?brass:gold,x,y,.14,r*.27,r*.27,.33)
      if(i>10)pipe(gauge,gold,[x,y,0],[x*1.32,y*1.32,0],.086,.024)
    }
    orb(head,midnight,0,.12,.25,.48,.33,.29)
    for(const s of side){
      orb(head,gold,.17*s,.17,.51,.13,.14,.09)
      orb(head,midnight,.17*s,.17,.59,.046,.092,.029)
      const fin=root.getObjectByName('wing'+s)
      for(let i=0;i<3;i++){
        const v=.67-.46*i
        pipe(fin,sea,[0,0,.05],[s*.61,v,-.07],.16,.073)
        gem(fin,cyan,s*.61,v,-.07,.12,.17,.092)
      }
    }
    pipe(head,brass,[0,.04,.54],[0,-.22,.65],.143,.018,6)
    for(let i=0;i<5;i++){
      const a=(i-2)*.67
      const arm=joint(body,'siphon'+i,sin(a)*.41,-.24,.11+.19*cos(a))
      pipe(arm,sea,[0,0,0],[.12*sin(a),-.31,.14],.081,.063)
      pipe(arm,gold,[.12*sin(a),-.31,.14],[.34*sin(a),-.56,.29],.071,.046)
      gem(arm,cyan,.34*sin(a),-.56,.29,.074,.132,.074)
    }
    return 2.72
  }
  if(skin==='mirrorwing'){
    for(const k of side){
      const wing=root.getObjectByName('wing'+k)
      for(let i=0;i<4;i++){
        const x=k*(.1+i*.19),y=.14-.023*i
        gem(wing,i%2?cyan:gold,x,y,.21-.135*i,.095,.18,.28)
        face(wing,glacier,[x,y,-.12],[x+k*.16,y,-.24],[x+k*.47,y+.21,-.91])
      }
      pipe(head,gold,[.19*k,.13,.12],[k*.52,.39,.09],.088,.024)
      gem(head,cyan,k*.52,.43,.09,.087,.26,.087)
    }
    gem(body,pearl,0,.36,.09,.35,.84,.29)
    seal(body,0,.35,.29,.17,cyan)
    return 2.12
  }
  if(skin==='lamplighter'){
    pipe(head,midnight,[0,.38,0],[0,.48,0],.65,.67,10)
    pipe(head,brass,[0,.45,0],[0,.89,0],.48,.24,10)
    gem(head,ember,0,1.14,0,.19,.68,.19)
    const arm=root.getObjectByName('arm-1')
    pipe(arm,brass,[-.18,-.93,.28],[-.18,.61,.28],.06)
    pipe(arm,iron,[-.18,.59,.28],[-.18,.74,.28],.11,.29)
    gem(arm,gold,-.18,.95,.28,.163,.59,.163)
    gem(arm,ember,-.18,1.26,.28,.106,.4,.106)
    return 2.78
  }
  pipe(head,midnight,[0,.42,0],[0,.49,0],.77,.72,8)
  pipe(head,midnight,[0,.46,0],[0,.83,0],.58,.49,8)
  for(const k of side){
    face(head,midnight,[k*.8,.41,.23],[k*.12,.93,.15],[0,.43,.72])
    pipe(head,gold,[k*.81,.43,.23],[k*.12,.94,.15],.04)
    gem(body,gold,k*.43,.25,0,.34,.23,.4)
    face(body,red,[0,.22,-.37],[k*.47,.21,-.28],[k*.62,-.66,-.59])
  }
  seal(head,0,.58,.61,.24,cyan)
  const arm=root.getObjectByName('arm1')
  pipe(arm,brass,[.1,-.45,.06],[.48,-.33,.53],.055)
  pipe(arm,gold,[.38,-.33,.32],[.38,-.33,.83],.043)
  gem(arm,cyan,.69,.26,.59,.13,.91,.138)
  return 2.4
}
export function creature(kind,skin){
  if(Object.hasOwn(skinHeights,skin))return borrowed(skin)
  const champion=['mirrorwing','lamplighter','minutehand','caisson','collector'].includes(skin)
  const key=champion?skin:kind
  if(!templates.has(key)){
    const root=new T.Group()
    let height=generators[kind](root,kind)
    if(champion)height=regalia(root,skin)
    finish(root)
    templates.set(key,{root,height})
  }
  const model=templates.get(key)
  const root=model.root.clone(), joints={}
  const material=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.54,metalness:.095})
  material.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
     float edgeFade=max(0.,1.-abs(dot(normal,normalize(vViewPosition))));
     vec3 furGlint=max(diffuseColor.rgb-vec3(.91),vec3(0.));
     outgoingLight+=vec3(.07,.125,.17)*pow(edgeFade,3.)+.64*furGlint;
     #include <opaque_fragment>`)
  }
  root.traverse(node=>{if(node.isMesh)node.material=material;else joints[node.name]=node})
  const {body,head}=joints, restY=body.position.y
  root.name=kind
  let time=0,lift=0,swing=0
  root.userData.height=model.height
  root.userData.dispose=()=>material.dispose()
  root.userData.update=(m,dt)=>{
    root.visible=m.hp>0||m.death<.65
    if(!root.visible)return
    sync(root,m,dt)
    const fallen=m.hp<=0?min(1,m.death/.65):0
    root.scale.setScalar(max(.001,1-fallen*fallen))
    root.rotation.x=-fallen*1.15
    time+=dt*(m.phase===3?1.36:1)
    const t=time+(m.seed||0), h=m.hit>0?m.hit/.15:0
    const walk=m.state==='chase'?1:m.state==='patrol'?.57:0
    const charging=m.state==='windup'||m.state==='transition'||m.state==='enrage'
    lift+=((charging?1:0)-lift)*min(1,dt*8)
    swing+=((m.state==='strike'?1:0)-swing)*min(1,dt*14)
    const stride=sin(8*t)*walk
    const charge=.3+.34*sin(t*21)
    material.emissive.setRGB(h*.84+lift*charge+(m.phase===3?.16:0),h*.48+lift*.064,h*.32)
    body.position.y=restY+.042*sin(3.6*t)+abs(stride)*.093
    body.rotation.z=.045*stride
    body.rotation.x=(m.state==='stagger'?.32:0)-.124*lift+.24*swing-.15*h
    if(head){
      head.rotation.y=.09*sin(1.73*t)*(1-lift)
      head.rotation.x=-.19*lift+.28*swing+.049*sin(4*t)
    }
    if(kind==='wyvern'||kind==='wisp')body.position.y+=.15*sin(t*3)+.29*lift-.56*swing
    if(kind==='breaker'){
      body.position.y+=.33*lift-.38*swing
      joints.heart.rotation.y=t*1.87
      joints.heart.position.y=1.93+.09*sin(4*t)+.41*lift
    }
    if(kind==='briar'){
      joints.jaw.rotation.x=.11+.21*sin(t*3)+lift*.71
      head.rotation.x+=.28*swing
      body.position.y+=.26*lift-.24*swing
    }
    if(kind==='ray'||kind==='oracle'){
      body.position.y+=.147*sin(t*2.7)+.36*lift-.33*swing
      if(kind==='oracle'){
        joints.halo.rotation.y=t*1.2+.83*lift
        joints.halo.position.y=1.81+.093*sin(4*t)+.12*lift
        for(let i=0;i<8;i++){
          const curl=joints['curl'+i],a=i*PI/4
          curl.rotation.x=.14*sin(3*t+a)+.33*lift*cos(a)
          curl.rotation.z=.14*cos(3*t+a)-.33*lift*sin(a)
        }
      }
    }
    if(kind==='wisp'){
      if(skin==='collector')joints.collectorDial.rotation.z=-t*.47-1.04*lift+.37*swing
      if(skin==='caisson'){
        joints.pressureGauge.rotation.z=.11*sin(t*2.75)+.92*lift-.41*swing
        for(let i=0;i<5;i++){
          const arm=joints['siphon'+i]
          arm.rotation.x=.25*sin(t*3+i)-.83*lift+.21*swing
          arm.rotation.z=.19*cos(t*4-i)
        }
      }
      joints.halo.rotation.y=t*2.6
      joints.halo.rotation.z=.25*sin(2*t)
    }
    for(const k of side){
      const wing=joints['wing'+k], tip=joints['tip'+k]
      if(wing)wing.rotation.z=k*(.29*sin(5*t)+.36*lift-.44*swing)
      if(kind==='briar')wing.rotation.z=k*(-.14-.36*lift+.58*swing+.062*sin(2.1*t))
      if(tip)tip.rotation.z=k*(.39*sin(5*t-.77)+.23*lift)
      const arm=joints['arm'+k], fist=joints['fist'+k]
      if(arm){
        arm.rotation.x=-k*.34*stride-lift*1.98-.54*swing
        if(kind==='archer')arm.rotation.x=-1.13-lift*.46+.18*k
        if(kind==='admiral'){
          arm.rotation.x=.29-.44*lift+.19*swing
          joints['cannon'+k].position.z=.16-.43*swing
        }
        if(kind==='briar')arm.rotation.x=-.76*lift+.27*swing
        if(kind==='breaker')arm.rotation.x=-.82*lift+.36*swing
        arm.rotation.z=k*.24*lift
      }
      if(fist)fist.rotation.x=-.16-.41*lift-.3*swing
      const leg=joints['leg'+k]
      if(leg)leg.rotation.x=k*.46*stride
      for(let i=-1;i<2;i++){
        const hoof=joints['leg'+k+'_'+i]
        if(hoof)hoof.rotation.x=k*(i===0?-.28:.39*i)*stride
      }
    }
    poseGuardian(kind,joints,t,lift,swing)
    for(let i=0;i<5;i++){
      const bone=joints['tail'+i]
      if(bone)bone.rotation.y=Math.sin(3*t-i*.55)*(kind==='wolf'?.51:.17)
    }
  }
  return root
}
