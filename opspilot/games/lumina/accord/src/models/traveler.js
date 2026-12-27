import * as T from 'three'
import {actor} from '../../../vale/actors.js'
import {builder} from '../../../vale/geometry.js'
import {travelerKey} from '../appearance.js'
import {stitch} from './raiment.js'
import {travelKit} from './traveler-kit.js'
export {travelerKey}
const buildSize=[[1,1,1],[.92,1.036,.965],[1.15,1.046,1.046],[.907,.889,.934]]
const linear=Float32Array.from({length:256},(_,i)=>T.ColorManagement.toWorkingColorSpace(new T.Color(i/255,0,0),T.SRGBColorSpace).r)
const color=x=>x>1?x:linear[Math.round(255*x)]
const tau=2*Math.PI

// Six samples span a full two-step gait. Keep positions in 1/8192 m units
// and unit normals as signed shorts. All poses share colors and topology.
function bake(look,pose,phase,geometry,saddle=false){
 const b=builder(),arms=[]
 const scale=buildSize[look.build]||buildSize[0]
 const point=v=>new T.Vector3(...v.map((q,i)=>q*scale[i]))
 b.saddle=saddle
 b.rigidHead=!!geometry
 b.limb=(side,start,prop,end,pivot,palm)=>{
  arms.push({start,prop,end,pivot:point(pivot),palm:point(palm)})
 }
 actor(b,look.palette,phase,pose,false,look.hero,look.skin,look.hair,look.job,true,look.weapon,look.gem,look.cat,look)
 stitch(b,look,scale,phase,pose==='walk',saddle)
 const data=b.data,count=data.length/9
 // A rigid, fully shaded head lives once in the GPU geometry. Stride
 // samples only retain the body before and after this range.
 const start=b.headStart,end=b.headEnd
 const bodyCount=count-(end-start)
 if(geometry&&(geometry.userData.bodyCount!==bodyCount||geometry.userData.headStart!==start))return null
 const samples=new Int16Array(bodyCount*6)
 samples.arms=arms
 samples.bob=b.bob*scale[1]
 const rgb=geometry?null:new Uint8Array(count*3)
 const position=geometry?null:new Float32Array(count*3)
 const normal=geometry?null:new Float32Array(count*3)
 for(let i=0,j=0,k=0;i<data.length;i+=9,k+=3){
  const norm=32767/(Math.hypot(data[i+3],data[i+4],data[i+5])||1)
  const rigid=i>=start*9&&i<end*9
  for(let a=0;a<3;a++){
   if(rigid){
    position[k+a]=data[i+a]
    normal[k+a]=data[i+a+3]*norm/32767
   }else{
    samples[j+a]=Math.round(data[i+a]*8192)
    samples[j+a+3]=Math.round(data[i+a+3]*norm)
   }
   if(rgb)rgb[k+a]=Math.min(255,Math.round(255*color(data[i+a+6])))
  }
  if(!rigid)j+=6
 }
 if(!geometry){
  geometry=new T.BufferGeometry()
  Object.assign(geometry.userData,{headStart:start,headEnd:end,bodyCount})
  const part=new Uint8Array(count)
  part.fill(1,start,end)
  for(const [from,to] of b.eyes)part.fill(2,from,to)
  part.fill(3,end,b.tailEnd)
  geometry.setAttribute('part',new T.BufferAttribute(part,1))
  geometry.setAttribute('color',new T.BufferAttribute(rgb,3,true))
  geometry.setAttribute('position',new T.BufferAttribute(position,3).setUsage(T.DynamicDrawUsage))
  geometry.setAttribute('normal',new T.BufferAttribute(normal,3).setUsage(T.DynamicDrawUsage))
  geometry.boundingSphere=new T.Sphere(new T.Vector3(0,1,0),2)
  // Move the farm prop to the end of the index, without changing vertex
  // positions or colors. Stowing the prop is a draw-range change only.
  const {prop,end:propEnd}=arms[0],index=new Uint16Array(count)
  for(let i=0;i<count;i++)index[i]=i<prop?i:i<prop+count-propEnd?i+propEnd-prop:i-count+propEnd
  geometry.setIndex(new T.BufferAttribute(index,1))
  return {geometry,samples}
 }
 return samples
}

function blend(geometry,a,b,t){
 const {position,normal}=geometry.attributes
 const u=1-t,start=geometry.userData.headStart*3,end=geometry.userData.headEnd*3
 for(let i=0,j=0;i<a.length;i+=6,j+=3){
  if(j===start)j=end
  for(let k=0;k<3;k++){
   position.array[j+k]=(u*a[i+k]+t*b[i+k])/8192
   normal.array[j+k]=(u*a[i+k+3]+t*b[i+k+3])/32767
  }
 }
 // Swinging a sword need not resubmit the eyes, hair or hood.
 for(const attr of [position,normal]){
  attr.clearUpdateRanges()
  attr.addUpdateRange(0,start)
  attr.addUpdateRange(end,attr.array.length-end)
 }
 position.needsUpdate=true;normal.needsUpdate=true
}

const pivot=new T.Vector3(),scratch=new T.Vector3(),turn=new T.Quaternion(),angle=new T.Euler()
function swing(mesh,a,b,t,pitch,yaw,grip){
 const {position,normal}=mesh.geometry.attributes
 pivot.lerpVectors(a.pivot,b.pivot,t)
 turn.setFromEuler(angle.set(pitch,yaw,0,'YXZ'))
 grip.position.lerpVectors(a.palm,b.palm,t).sub(pivot).applyQuaternion(turn).add(pivot)
 for(let i=a.start;i<a.prop;i++){
  scratch.fromBufferAttribute(position,i).sub(pivot).applyQuaternion(turn).add(pivot).toArray(position.array,i*3)
  scratch.fromBufferAttribute(normal,i).applyQuaternion(turn).toArray(normal.array,i*3)
 }
}
// Aboard, fit both hands to the real wheel once, after the roster's body
// scaling. Transform the rig from the shoulder so a broad Hartkin and a
// small kitten share the same helm without resampling their bodies at sea.
function helmPose(geometry,idle){
 const {position,normal}=geometry.attributes
 for(const arm of idle.arms){
  const rest=arm.palm.clone().sub(arm.pivot)
  const grip=new T.Vector3(Math.sign(arm.palm.x)*.249,.917-.092,.127+.26)
   .divideScalar(.836).sub(arm.pivot)
  const reach=T.MathUtils.clamp(grip.length()/rest.length(),.87,1.17)
  turn.setFromUnitVectors(rest.normalize(),grip.normalize())
  for(let i=arm.start;i<arm.prop;i++){
   scratch.fromBufferAttribute(position,i).sub(arm.pivot).applyQuaternion(turn)
    .multiplyScalar(reach).add(arm.pivot).toArray(position.array,i*3)
   scratch.fromBufferAttribute(normal,i).applyQuaternion(turn).toArray(normal.array,i*3)
  }
 }
}

export function createTraveler(look,options={}){
 if(options.attire)look={...look,attire:options.attire}
 const {remote,reduceMotion,mount,zone,showcase}=options
 const afloat=zone==='sea',seated=!!mount,aboard=afloat||seated
 const {geometry,samples:idle}=bake(look,'idle',0,null,seated)
 blend(geometry,idle,idle,0)
 if(afloat)helmPose(geometry,idle)
 const material=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide})
 // An occasional blink and the motion of the tail use the existing
 // body material. No extra mesh or per-frame vertex-buffer rewrite.
 const height=buildSize[look.build]?.[1]||1
 const motion=new T.Vector4(0,0,0,0)
 const landmarks=new T.Vector2((look.race||look.cat?1.611:1.581)*height,1.625*height)
 material.onBeforeCompile=shader=>{
  shader.uniforms.kinMotion={value:motion}
  shader.uniforms.landmarks={value:landmarks}
  shader.vertexShader='attribute float part; uniform vec4 kinMotion; uniform vec2 landmarks;\n'+shader.vertexShader
   .replace('#include <begin_vertex>',`#include <begin_vertex>
    if(part==3.0){
     float tip=smoothstep(.28,.74,position.x);
     transformed.y+=kinMotion.z*tip;
     transformed.x+=kinMotion.z*.44*tip;
    }else if(part>0.){
     if(part==2.)transformed.y=mix(position.y,landmarks.x+.15*position.x*position.x,kinMotion.y);
     transformed.x-=(position.y-landmarks.y)*kinMotion.w;
     transformed.y+=kinMotion.x+position.x*kinMotion.w;
    }`)
  shader.fragmentShader=shader.fragmentShader
   .replace('#include <normal_fragment_begin>','#include <normal_fragment_begin>\n normal *= faceDirection;')
   .replace('#include <opaque_fragment>',`
    float edge=pow(1.-clamp(abs(dot(normal,normalize(vViewPosition))),0.,1.),3.);
    // Cold sky on the silhouette, warm reflected light on downward facets.
    // Preserve dark pupils and eyebrows under the bright harbor sky.
    float wax=smoothstep(.024,.21,dot(diffuseColor.rgb,vec3(.28,.63,.09)));
    outgoingLight+=vec3(.09,.169,.244)*edge*(.78+.36*normal.y)*(.4+.6*wax);
    outgoingLight+=diffuseColor.rgb*vec3(.154,.091,.056)*max(0.,-normal.y);
    #include <opaque_fragment>`)
 }
 const group=new T.Group(),mesh=new T.Mesh(geometry,material)
 group.userData.traveler=true
 group.name=['Traveler','Moon cat','Vesperi','Hartkin'][look.race??(look.cat?1:0)]||'Traveler'
 mesh.castShadow=mesh.receiveShadow=true
 mesh.scale.setScalar(.836);group.add(mesh)
 const {tool,guard,armor,weapon}=travelKit(mesh,look,options)
 const {prop,end}=idle.arms[0],count=geometry.index.count
 if(armor)armor.scale.set(...(buildSize[look.build]||buildSize[0]))
 const poses=[],order=aboard?[]:remote?[0,3,6,7]:[0,3,1,4,2,5,6,7]
 let disposed=false,scheduled,elapsed=0,stride=0,gesture=0
 let lastA=idle,lastB=idle,lastT=0,lastDraw=0,lastBrace=0,lastSwing=0
 let stance=false,draw=0,label='idle',age=0,swingTime=0,roll=0,brace=0,recoil=0
 const warm=()=>{
  if(disposed||!order.length)return
  const index=order.shift()
  const phase=index<6?tau*index/6:index===6?-Math.PI/2:Math.PI/2
  poses[index]=bake(look,index<6?'walk':'wave',phase,geometry)||idle
  if(order.length)schedule()
 }
 function schedule(){
  scheduled=globalThis.requestIdleCallback?
   requestIdleCallback(warm,{timeout:remote?700:150}):setTimeout(warm,remote?100:35)
 }
 if(order.length)schedule()
 const u=group.userData
 u.fight=value=>{stance=!!value&&!aboard}
 u.play=(action,once)=>{
  if(once){
   if(action==='cast')swingTime=.36
   else gesture=.43
   return
  }
  if(label===action)return
  label=action;age=0
  if(action==='attack')swingTime=.36
  if(action==='roll')roll=.4
  if(action==='hit')recoil=.2
 }
 u.update=(dt,distance=0,wave=false)=>{
  elapsed+=dt;age+=dt
  if(!reduceMotion){
   const close=Math.abs(elapsed%4.51-3.731)
   motion.y=.963*(1-T.MathUtils.smoothstep(close,.025,.119))
   motion.z=.079*Math.sin(2.16*elapsed)
   motion.w=(showcase ? .037 : .015)*Math.sin(1.46*elapsed)
  }
  gesture=Math.max(0,gesture-dt)
  swingTime=Math.max(0,swingTime-dt);roll=Math.max(0,roll-dt);recoil=Math.max(0,recoil-dt)
  const down=label==='death',walking=label==='run'||label==='walk'
  draw=T.MathUtils.clamp(draw+(stance&&!down?1:-1)*dt*7,0,1)
  brace=T.MathUtils.clamp(brace+(label==='block'?1:-1)*dt*9,0,1)
  const rollPhase=roll&&!down?1-roll/.4:0,arc=reduceMotion?0:rollPhase*tau
  const fallen=down?Math.min(1,age*3.5):0,hit=Math.sin(Math.PI*recoil/.2)
  const strike=Math.sin(Math.PI*swingTime/.36)**2
  const bend=draw*(.064+.15*strike+.11*brace)
  mesh.rotation.set(arc+bend+.29*Math.sin(gesture/.43*Math.PI)-.216*hit-fallen*1.48,draw*(.116-.52*strike),roll&&reduceMotion?.14:0)
  mesh.position.y=.92*(1-Math.cos(arc))+.1*Math.sin(arc*.5)+.37*fallen-(seated?.382:0)
  mesh.scale.y=.836+(walking?0:.006*Math.sin(elapsed*2.5))-.046*brace
  tool.visible=draw>0
  guard.visible=draw>0&&(weapon===1||weapon===2||brace>0)
  geometry.setDrawRange(0,aboard||draw>0?count-end+prop:count)
  if(afloat)return
  let a=idle,b=idle,t=0
  if(walking){
   stride=(stride+Math.min(.65,distance)*.44*6)%6
   const n=Math.floor(stride)
   if(poses[5]){a=poses[n];b=poses[(n+1)%6];t=stride-n}
   else if(poses[3]){a=poses[0];b=poses[3];t=.5-.5*Math.cos(stride*tau/6)}
  }else if(wave&&poses[7]){
   a=poses[6];b=poses[7];t=.5+.5*Math.sin(elapsed*10)
  }
  // Body motion above can continue while a still fighter keeps the exact
  // same arm pose. Avoid resubmitting both vertex buffers every frame.
  if(a===lastA&&b===lastB&&t===lastT&&draw===lastDraw&&brace===lastBrace&&swingTime===lastSwing)return
  lastA=a;lastB=b;lastT=t;lastDraw=draw;lastBrace=brace;lastSwing=swingTime
  motion.x=T.MathUtils.lerp(a.bob,b.bob,t)
  blend(geometry,a,b,t)
  if(draw>0){
   const ranged=weapon===5||weapon===3
   const windup=Math.sin(tau*swingTime/.36)
   swing(mesh,a.arms[0],b.arms[0],t,-draw*(.49+.56*strike+.23*brace),draw*(.12+.63*strike),tool)
   tool.rotation.set((ranged?.15:.28)+strike*(ranged?.21:1.01)-.57*(1-draw),ranged?-.2:.94*windup,.16*strike)
   tool.scale.setScalar(draw)
   if(guard.visible){
    swing(mesh,a.arms[1],b.arms[1],t,-draw*(.56+.72*brace),-brace*.69,guard)
    guard.position.z+=.12
    guard.rotation.y=.51*(1-brace)
    guard.scale.setScalar(draw*(weapon===1||weapon===2?1+.24*brace:brace))
   }
  }
 }
 function dispose(){
  if(disposed)return
  disposed=true
  if(globalThis.cancelIdleCallback)cancelIdleCallback(scheduled)
  else clearTimeout(scheduled)
  group.removeFromParent()
  geometry.dispose();material.dispose();poses.length=0
 }
 u.dispose=dispose
 return {key:travelerKey(look),group,dispose}
}
