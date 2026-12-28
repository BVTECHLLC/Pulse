// The same elapsed world clock drives the animals on every client. They
// dive below hulls and have no collision volume or combat target.
const {PI,sin,cos}=Math
const night='#153052',cream='#e5faf3',tide='#2e84a4',seafoam=[.41,1.51,1.37]

function orca(g){
 const sections=[[-2.07,.13,.08],[-1.38,.26,.26],[-.37,.54,.6],[.52,.65,.64],[1.1,.58,.58],[1.68,.38,.32],[1.91,.16,.14],[1.96,0,0]]
 const p=([z,w,h],a)=>[w*sin(a),h*cos(a),z]
 for(let j=1;j<sections.length;j++){
  const u=sections[j-1],v=sections[j]
  for(let k=0;k<14;k++){
   const a=k*PI/7,b=(k+1)*PI/7
   const white=k>=5&&k<=8||j===5&&(k===3||k===10)
   g.quad(p(u,a),p(u,b),p(v,b),p(v,a),white?cream:night)
  }
 }
 g.rod([0,.48,.12],[0,1.29,-.21],.21,night,.087,6)
 g.tri([0,.39,.52],[0,1.64,-.31],[0,.37,-.54],night)
 for(const s of [-1,1]){
  g.jewel(.51*s,.08,1.33,.06,.079,'#091b33')
  g.tri([.48*s,.02,.91],[1.06*s,-.49,.07],[.47*s,-.16,.23],night)
  g.tri([.45*s,-.18,.25],[1.06*s,-.49,.07],[.89*s,-.54,-.29],night)
 }
}
function manta(g){
 g.rod([0,0,-1.21],[0,.02,.49],.076,night,.48,9)
 g.rod([0,.02,.49],[0,.04,.96],.48,tide,.19,9)
 g.rod([0,0,-1.21],[0,-.21,-3],.062,night,.017,5)
 for(const s of [-1,1]){
  g.rod([s*.34,.11,.64],[s*.46,.25,1.21],.13,tide,.032,6)
  g.jewel(s*.34,.24,.63,.056,.12,seafoam)
 }
}
function rig(w,whale){
 const body=w.part(whale?'Orca':'Moon manta',0,0,whale?orca:manta,1,1,1,0,0,false)
 for(const s of [-1,1]){
  const fin=w.part(whale?'Fluke':'Wing',0,0,g=>{
   if(whale){
    g.tri([0,0,.15],[s*.86,0,-.43],[s*.32,.12,-.31],night)
    g.tri([0,0,.15],[s*.32,.12,-.31],[0,.06,-.19],night)
   }else{
    const p=(u,f)=>[s*u*2.21,.24*sin(PI*u),.69-u*.68-1.65*f*(1-u)-f*f*.21]
    for(let j=0;j<7;j++){
     const a=j/7,b=(j+1)/7
     g.quad(p(a,0),p(b,0),p(b,.8),p(a,.8),j<2?tide:night,[0,1,0])
     g.quad(p(a,.8),p(b,.8),p(b,1),p(a,1),tide,[0,1,0])
     g.jewel(s*(.18+j*.29),.04+.24*sin(PI*(a+.07)),.47-.68*a,.061,.107,seafoam)
    }
   }
  },1,1,1,0,0,false)
  if(whale)fin.position.z=-2
  body.add(fin)
 }
 return body
}

export function migrations(w){
 const models=new Map()
 // Elliptical tracks pass between the hazard zones and approach channels.
 const tracks=[
  [true,-16,17,9,4],[false,15,11,5,3.7],
  [true,154,-80,12,8],[false,-45,-74,11,6],[false,-84,11,13,5],
  [true,48,77,12,6],[true,-209,-72,14,7],[false,41,156,12,5],
  [false,-157,127,12,7],[true,207,111,12,8],[false,100,-150,10,6],
  [true,-101,-223,11,8],[true,18,-260,12,6],[false,-25,-185,9,5],
  [true,-13,89,11,7],[false,32,-114,11,5],[true,110,13,13,7]
 ]
 for(const [whale,x,z,rx,rz] of tracks){
  let model=models.get(whale)
  if(model){model=model.clone();w.scene.add(model)}
  else{model=rig(w,whale);models.set(whale,model)}
  model.rotation.order='YXZ'
  const speed=whale?.53:.43
  const spray=w.part('Breach',x,z,g=>{
   for(let j=0;j<18;j++){
    const b=g.rotate(j*2.4)
    b.tri([-.065,0,.7],[.065,0,.7],[0,.34+.24*sin(j*3.41),1.16],j%3?cream:seafoam)
    b.jewel(0,.49+.22*sin(j*3.41),1.31,.044,.145,cream)
   }
  },1,1,1,0,0,false)
  w.anim.push((t,dt,p)=>{
   spray.visible=false
   if(p&&(p.x-x)**2+(p.z-z)**2>49*49){model.visible=false;return}
   const a=t*speed+x,phase=(a*2+z),u=x+rx*cos(a),v=z+rz*sin(a)
   const clearance=p?Math.hypot(p.x-u,p.z-v):10
   const submerge=Math.max(0,5.2-clearance)
   const height=whale?.29*sin(phase)+2.58*Math.max(0,sin(phase))**3-.59:.62*sin(phase)+.32
   const pitch=whale?-.92*cos(phase)*Math.max(.24,sin(phase)):-.23*cos(phase)
   model.visible=height-submerge> -2
   if(!model.visible)return
   model.position.set(u,height-submerge,v)
   model.rotation.set(pitch,Math.atan2(-rx*sin(a),rz*cos(a)),.16*sin(a),'YXZ')
   for(let j=0;j<2;j++){
    const fin=model.children[j]
    if(whale)fin.rotation.x=.46*sin(t*4+x)
    else fin.rotation.z=(j?1:-1)*(.22+.51*sin(t*2.6+x))
   }
   if(whale&&submerge===0&&sin(phase)>.09&&sin(phase)<.69){
    const f=(sin(phase)-.09)/.6
    const spread=cos(phase)<0?1-f:f
    spray.visible=true
    spray.position.set(u,-.16,v)
    spray.scale.set(.75+spread,1.64*sin(PI*f),.75+spread)
   }
  })
 }
}
