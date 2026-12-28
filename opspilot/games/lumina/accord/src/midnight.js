import * as T from 'three'
import {bellPorts} from './bellspire.js'
import {drift} from './drift.js'
import {flag,barrel} from './cargo-mesh.js'

// Across all five caches this uses one geometry and one material. Color is
// baked at import instead of issuing a draw call for every wooden stave.
function cargo(){
 const vertices=[],colors=[]
 function paint([positions,groups],offset,scale,palette){
  for(const [j,ids] of groups.entries()){
   const {r,g,b}=new T.Color(palette[j])
   for(const i of ids){
    vertices.push(positions[3*i+2]*scale,positions[3*i+1]*scale+offset,-positions[3*i]*scale)
    colors.push(r,g,b)
   }
  }
 }
 paint(barrel,-.42,.001,[0x375776,0xffcd68,0x375776,0x183854,0xd49045,0x965730,0xd9923b,0xa85828,0xd8a662])
 paint(flag,.75,.00185,[0xffda76,0xe4ad42,0xffdc6f,0x59fcdc,0x22bbce,0xffd055,0x602f38,0xfee5ad,0xa65f35])
 const geom=new T.BufferGeometry()
 geom.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
 geom.setAttribute('color',new T.Float32BufferAttribute(colors,3))
 geom.computeVertexNormals()
 return new T.Mesh(geom,new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,metalness:.14,roughness:.57}))
}

// The sky show is a single point cloud, with two staggered shells governed by
// the world clock. No audio, camera shake, or strobe. Pause while fighting.
function sparklers(n){
 const geo=new T.BufferGeometry()
 const coords=new T.BufferAttribute(new Float32Array(3*n*2),3).setUsage(T.DynamicDrawUsage)
 const color=new T.BufferAttribute(new Float32Array(3*n*2),3).setUsage(T.DynamicDrawUsage)
 geo.setAttribute('position',coords);geo.setAttribute('color',color)
 const material=new T.PointsMaterial({vertexColors:true,transparent:true,blending:T.AdditiveBlending,
  depthWrite:false,size:.164,toneMapped:false})
 const points=new T.Points(geo,material)
 points.frustumCulled=false
 const rays=Array.from({length:n},(_,i)=>{
  const u=2*(i+.5)/n-1,r=Math.sqrt(1-u*u),theta=2.399963*i
  return [r*Math.cos(theta),u,r*Math.sin(theta)]
 })
 const hues=[0xffce60,0x63f4ff,0xcf91ff,0x5cffe0].map(c=>new T.Color(c))
 function draw(t,x,z){
  let used=0
  for(let i=0;i<2;i++){
   const age=(t+i*1.07)%8
   if(age>2.5)continue
   const k=Math.floor((t+i*1.07)/8),hue=hues[(k+i)%4]
   const a=x+(i?1:-1)*(6+4*Math.sin(k)),b=z+3*Math.cos(k)
   if(age<.54){
    for(let j=0;j<8;j++){
     const lift=Math.max(0,age-.012*j)/.54
     coords.setXYZ(used,a,2+lift*11,b)
     color.setXYZ(used++,1-j*.12,.76-j*.091,.3-j*.036)
    }
    continue
   }
   const life=age-.54,span=(1-Math.exp(-1.8*life))*5.1
   for(let j=0;j<n;j++){
    const [u,v,w]=rays[j],r=span*(.91+.09*Math.cos(j*3))
    const f=Math.max(0,1-life/(1.4+.56*(j%4)/3))*(1.15+.27*Math.sin(j+life*8))
    coords.setXYZ(used,a+u*r,13+v*r-2.35*life*life,b+w*r)
    color.setXYZ(used++,hue.r*f,hue.g*f,hue.b*f)
   }
  }
  if(used)coords.needsUpdate=color.needsUpdate=true
  geo.setDrawRange(0,used)
 }
 return {points,draw}
}
export class Midnight{
 constructor(root,id,profile){
  this.show=!profile.reduceMotion
  if(id==='sea'){
   this.chest=cargo()
   this.crates=drift.map(q=>{
    const model=this.chest.clone()
    model.name='Lost cargo · '+q.id
    model.position.set(q.x,0,q.z)
    root.add(model)
    return model
   })
  }
  if(this.show&&['harbor','settlement','bellspire','sea','belfry'].includes(id)){
   this.fireworks=sparklers(profile.q>.63?96:48)
   root.add(this.fireworks.points)
  }
 }
 update(s){
  const p=s.self,t=s.time
  if(this.crates)this.crates.forEach((model,i)=>{
   const q=drift[i]
   model.visible=!p.catalog?.['drift:'+q.id]&&Math.hypot(q.x-p.x,q.z-p.z)<44
   if(model.visible&&this.show){
    model.position.y=.09*Math.sin(t*1.66+i)
    model.rotation.set(.095*Math.sin(t+i),.44+.22*Math.sin(.48*t),.12*Math.cos(t*1.74+i))
   }
  })
  if(!this.fireworks)return
  const atSea=p.zone==='sea',tower=p.zone==='belfry'
  const holiday=p.zone==='bellspire'||atSea||tower||s.hour>18||s.hour<6
  const active=!p.duel&&!p.travel&&!s.harborBattle&&holiday&&(!tower||p.catalog?.['bell:rescue'])&&(!atSea||Math.hypot(p.x-bellPorts.bellspire.x,p.z-bellPorts.bellspire.z)<42)
  this.fireworks.points.visible=!!active
  if(active)this.fireworks.draw(t,atSea?bellPorts.bellspire.x:0,atSea?bellPorts.bellspire.z-8:tower?-19:-13)
 }
 dispose(){
  for(const obj of [this.fireworks?.points,this.chest])if(obj){obj.material.dispose();obj.geometry.dispose()}
  for(const obj of this.crates||[])obj.removeFromParent()
  this.fireworks?.points.removeFromParent()
 }
}
