// Bake the roster's own Nine Shores workwear, body and face at its island scale.
// Only the local traveler needs these detailed poses. Pose buffers belong to
// the view so switching armor or entering a house doesn't rebuild the wardrobe.
import * as T from 'three'
import {actor} from '../../../vale/actors.js'
import {builder} from '../../../vale/geometry.js'

const fields=['job','palette','hero','hair','skin','cat','build','cut','iris','adorn','mark','kit','weapon','gem']
export const travelerKey=look=>fields.map(k=>look[k]).join('|')
const linear=Float32Array.from({length:256},(_,i)=>T.ColorManagement.toWorkingColorSpace(new T.Color(i/255,0,0),T.SRGBColorSpace).r)
const color=x=>x>1?x:linear[Math.round(255*x)]
const tau=2*Math.PI

// Six samples span a full two-step gait. Keep positions in 1/8192 m units
// and unit normals as signed shorts. All poses share colors and topology.
function bake(look,pose,phase,geometry){
 const b=builder()
 actor(b,look.palette,phase,pose,false,look.hero,look.skin,look.hair,look.job,true,look.weapon,look.gem,look.cat,look)
 const data=b.data,count=data.length/9
 if(geometry&&geometry.attributes.position.count!==count)return null
 const samples=new Int16Array(count*6)
 const rgb=geometry?null:new Uint8Array(count*3)
 for(let i=0,j=0,k=0;i<data.length;i+=9,j+=6,k+=3){
  const norm=32767/(Math.hypot(data[i+3],data[i+4],data[i+5])||1)
  for(let a=0;a<3;a++){
   samples[j+a]=Math.round(data[i+a]*8192)
   samples[j+a+3]=Math.round(data[i+a+3]*norm)
   if(rgb)rgb[k+a]=Math.min(255,Math.round(255*color(data[i+a+6])))
  }
 }
 if(!geometry){
  geometry=new T.BufferGeometry()
  geometry.setAttribute('color',new T.BufferAttribute(rgb,3,true))
  for(const name of ['position','normal'])geometry.setAttribute(name,new T.BufferAttribute(new Float32Array(count*3),3).setUsage(T.DynamicDrawUsage))
  geometry.boundingSphere=new T.Sphere(new T.Vector3(0,1,0),2)
  return {geometry,samples}
 }
 return samples
}

function blend(geometry,a,b,t){
 const {position,normal}=geometry.attributes
 const u=1-t
 for(let i=0,j=0;i<a.length;i+=6,j+=3){
  for(let k=0;k<3;k++){
   position.array[j+k]=(u*a[i+k]+t*b[i+k])/8192
   normal.array[j+k]=(u*a[i+k+3]+t*b[i+k+3])/32767
  }
 }
 position.needsUpdate=true;normal.needsUpdate=true
}

export function createTraveler(look){
 const {geometry,samples:idle}=bake(look,'idle',0)
 blend(geometry,idle,idle,0)
 const material=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide})
 // The supplied meshes have explicit normals, including on two-sided cloth.
 material.onBeforeCompile=shader=>{
  shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_begin>','#include <normal_fragment_begin>\n normal *= faceDirection;')
 }
 const group=new T.Group(),mesh=new T.Mesh(geometry,material)
 mesh.castShadow=mesh.receiveShadow=true
 mesh.scale.setScalar(.836);group.add(mesh)
 const poses=[],order=[0,3,1,4,2,5,6,7]
 let disposed=false,scheduled,elapsed=0,stride=0,walking=false,gesture=0,wasMoving=false
 const warm=()=>{
  if(disposed||!order.length)return
  const index=order.shift()
  const phase=index<6?tau*index/6:index===6?-Math.PI/2:Math.PI/2
  poses[index]=bake(look,index<6?'walk':'wave',phase,geometry)||idle
  if(order.length)schedule()
 }
 function schedule(){
  scheduled=globalThis.requestIdleCallback?
   requestIdleCallback(warm,{timeout:150}):setTimeout(warm,35)
 }
 schedule()
 group.userData.play=(action,once)=>{
  if(once){gesture=.43;return}
  walking=action==='run'||action==='walk'
 }
 group.userData.update=(dt,distance=0,wave=false)=>{
  elapsed+=dt
  gesture=Math.max(0,gesture-dt)
  mesh.rotation.x=.29*Math.sin(gesture/.43*Math.PI)
  mesh.scale.y=.836+(walking?0:.006*Math.sin(elapsed*2.5))
  if(walking){
   stride=(stride+Math.min(.65,distance)*.44*6)%6
   const n=Math.floor(stride)
   // The two opposing key frames are ready first on slow devices.
   if(!poses[5]){
    if(poses[3])blend(geometry,poses[0],poses[3],(1-Math.cos(stride*tau/6))*.5)
   }else blend(geometry,poses[n],poses[(n+1)%6],stride-n)
  }else if(wave&&poses[7])blend(geometry,poses[6],poses[7],.5+.5*Math.sin(elapsed*10))
  else if(wasMoving)blend(geometry,idle,idle,0)
  wasMoving=walking||wave
 }
 return {
  key:travelerKey(look),group,
  dispose(){
   if(disposed)return
   disposed=true
   if(globalThis.cancelIdleCallback)cancelIdleCallback(scheduled)
   else clearTimeout(scheduled)
   group.removeFromParent()
   geometry.dispose();material.dispose();poses.length=0
  }
 }
}
