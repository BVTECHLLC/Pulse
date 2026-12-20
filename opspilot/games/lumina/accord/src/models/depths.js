import * as T from 'three'
import {depthPlan,depthWalkable} from '../depth-plan.js'
import {tuning} from '../voyage.js'
import {crystals,pine,rosette} from './detail.js'
const {PI,sin,cos}=Math,tau=PI*2
const bronze='#b57446',gold='#efbc67',metal='#463954',aqua=[.4,1.2,1.46],warning=[1.68,.32,.25]
const palettes={
 orchid:['#24484e','#4d8174','#8cbea1',[1.6,.46,.81]],
 ember:['#472a36','#925450','#c48a5f',[1.72,.58,.24]],
 caldera:['#30204c','#624990','#997cd1',[1.28,.47,1.79]],
 frost:['#283b64','#6689b2','#bdddea',[.42,1.23,1.62]],
 gale:['#342e44','#75645d','#c29866',[1.71,1.23,.34]],
 lagoon:['#142644','#225872','#4e939a',[.26,1.66,1.34]]
}

function arch(f,rim,light,width,lintel=true){
 for(const s of [-1,1]){
  const g=f.at(width*s,0)
  g.spire(0,-1,0,.48,3.8,metal,.33,8)
  g.spire(0,.04,0,.51,.52,rim,.42,8)
  for(const y of [.5,2.47,2.88])g.spire(0,y,0,.45,.135,gold,.43,8)
  const reach=width*(lintel?.51:.2)
  g.rod([0,2.93,0],[-s*reach,3.66,0],.26,rim,.14)
  g.rod([0,2.88,.22],[-s*reach,3.63,.22],.042,light)
  g.jewel(0,3.38,0,.27,1.25,light)
 }
 if(!lintel)return
 f.box(0,3.5,0,width+.4,.3,.46,bronze)
 f.box(0,3.55,.24,width+.4,.1,.06,gold)
 f.ring(0,3.7,.31,.59,.09,gold,16)
 f.jewel(0,3.73,.32,.31,1.27,light)
}
export function mouth(w){
 const {id,f,part,anim}=w
 if(!Object.hasOwn(palettes,id))return
 const [base,rim,stone,light]=palettes[id],{x,z}=tuning.depth.gate
 const h=f.at(x,z)
 rosette(h,1.57,[base,stone,gold],0,.072)
 arch(h,rim,light,1.35)
 const dial=part('Descent · '+id,x,z,g=>{
  g.ring(0,0,0,1.14,.06,gold,36)
  for(let j=0;j<8;j++){
   const a=j*tau/8
   g.ring(sin(a)*.88,cos(a)*.88,0,.136,.06,light,6)
  }
  g.ring(0,0,0,.63,.025,light,24)
 })
 anim.push(t=>{dial.position.y=1.62+.06*sin(1.8*t);dial.rotation.z=t*.39})
 for(const s of [-1,1])h.rod([s*.35,1.7,.14],[0,1.34,.14],.083,light)
}
// One animated surface far beneath the bridge. The central seam and the
// reflected light move at different speeds to keep depth visible during turns.
function abyss(w,base,rim,light){
 const uniforms={haze:{value:new T.Color(base)},t:{value:0},low:{value:new T.Color(base)},high:{value:new T.Color(rim)},spark:{value:new T.Color(...light)}}
 const mat=new T.ShaderMaterial({uniforms,
  vertexShader:`varying vec2 v;void main(){
   v=position.xy;
   gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
  }`,
  fragmentShader:`uniform float t;uniform vec3 low,high,spark,haze;varying vec2 v;
  void main(){
   vec2 uv=v*.39;
   float wave=sin(uv.x+sin(uv.y*1.53+t*.7)+t*.35)+cos(uv.y*1.19+sin(uv.x*1.12-t*.3));
   float seam=pow(max(0.,1.-abs(wave)*2.),5.);
   vec3 col=mix(low*.51,high*.74,.5+.21*wave)+.28*seam*spark;
   float range=length(cameraPosition.xz-vec2(v.x,-8.-v.y));
   gl_FragColor=vec4(mix(col,haze,smoothstep(20.,56.,range)),1.);
   #include <tonemapping_fragment>
   #include <colorspace_fragment>
  }`})
 mat.onBeforeRender=(_renderer,scene)=>{if(scene.fog)uniforms.haze.value.copy(scene.fog.color)}
 const surface=new T.Mesh(new T.PlaneGeometry(200,200),mat)
 surface.position.set(0,-8,-8)
 surface.rotation.x=-PI/2
 surface.name='Rift current'
 w.scene.add(surface)
 w.anim.push(t=>{uniforms.t.value=t})
}
// The same occupied grid supplies the exposed retaining edges, pavers and
// broken span. Faces below the parapet are a single strip at each perimeter.
function streets(w,plan,base,rim,stone,light){
 const {b,f,rng,id}=w
 const up=[0,1,0]
 for(let i=-24;i<24;i++)for(let j=-38;j<21;j++){
  const x=i+.5,z=j+.5
  if(!depthWalkable(id,x,z))continue
  const at=(u,v,y)=>[x+u,y,z+v]
  const slab=rng()>.88?stone:rim
  b.quad(at(-.5,-.5,0),at(-.5,.5,0),at(.5,.5,0),at(.5,-.5,0),base,up)
  b.quad(at(-.48,-.48,.023),at(-.48,.48,.023),at(.48,.48,.023),at(.48,-.48,.023),slab,up)
  for(const [dx,dz] of [[0,1],[0,-1],[1,0],[-1,0]]){
   if(depthWalkable(id,x+dx,z+dz))continue
   const edge=f.at(x+.5*dx,z+.5*dz,Math.atan2(dx,dz))
   const broken=Math.abs(x-plan.breach.x)<3&&Math.abs(z-plan.breach.z)<2
   edge.quad([-.5,.024,0],[-.5,-3.91,0],[.5,-3.91,0],[.5,.024,0],base)
   if(broken){
    edge.jewel(0,-.78,.06,.45,1.63+rng(),slab)
    if(rng()>.33)edge.jewel(0,-1.92,.29,.2,1.45,warning)
    continue
   }
   edge.box(0,.013,-.071,1,.124,.18,base)
   edge.box(0,.143,-.071,.95,.039,.11,light)
   if((i+j)%4===0&&!(j===20&&Math.abs(x)<1.2)){
    edge.spire(0,-.3,0,.31,.79,base,.23,5)
    edge.spire(0,.49,0,.238,.12,gold,.23,5)
    edge.jewel(0,.83,0,.163,.58,light)
   }
  }
 }
 for(const q of plan.rooms){
  const r=q.r*.79
  f.spire(q.x,-8.4,q.z,r*.63,4.48,base,r*.95,7)
  f.spire(q.x,-4.2,q.z,r,1.1,stone,r*1.24,7)
  f.spire(q.x,-4.2,q.z,r,.17,light,r*1.04,7)
 }
 // These walls sit in the holes between switchbacks, out of the walk mask.
 for(const [x,z] of [[plan.a*.52,5.55],[plan.b*.49,-6]]){
  const g=f.at(x,z), span=Math.abs(x)*.46
  g.box(0,-5,0,span*2,9,1.25,base)
  for(const s of [-1,1]){
   for(let k=0;k<4;k++)g.box(0,k+.3,s*.68,span*2,.18,.2,rim)
   g.spire(s*span,-6,0,1.17,10.3,base,.73,6)
   g.jewel(s*span,4.74,0,.64,2.3,light)
  }
  g.box(0,4,0,span*2+.18,.3,1.62,stone)
  for(const s of [0,PI]){
   const front=g.rotate(s)
   front.box(0,.77,.81,2.17,3.31,.09,base)
   front.ring(0,2.54,.924,.81,.115,gold,12)
   front.jewel(0,2.54,.93,.34,1.08,light)
   for(const j of [-1,1]){
    front.box(j,.77,.88,.079,3.3,.11,bronze)
    front.box(j*1.94,1.16,.78,.22,1.97,.14,light)
   }
  }
 }
 for(let k=0;k<12;k++){
  const marker=f.at(0,-29,tau*k/12)
  marker.quad([-.07,.049,6.97],[0,.049,6.49],[.07,.049,6.97],[0,.049,7.29],light,up)
 }
 for(const [i,p] of plan.rooms.entries()){
  if(!i)continue
  const prev=plan.rooms[i-1],dx=p.x-prev.x,dz=p.z-prev.z,d=Math.hypot(dx,dz)
  const g=f.at(prev.x,prev.z,Math.atan2(dx,dz))
  for(let u=3;u<d-2;u+=2.65)for(const s of [-1,1]){
   const v=i===7?1.96*s:0
   g.quad([v+s*.46,.047,u],[v,.047,u+.36],[v,.047,u+.52],[v+s*.46,.047,u+.16],[1.53,1.02,.43],up)
  }
 }
}
// Each shore has a different skyline motif. All geometry is baked into the
// same cullable world cells as the walkways, with a separate moving crown.
function monument(g,port,h,rim,stone,light){
 g.spire(0,-8,0,2.3,8+h,metal,1.34,7)
 for(const y of [-1,h*.45,h*.87]){
  g.spire(0,y,0,1.76,.25,rim,1.77,7)
  g.spire(0,y+.25,0,1.75,.067,gold,1.74,7)
 }
 for(let j=0;j<6;j++){
  const post=g.rotate(j*tau/6)
  post.rod([0,-.44,1.83],[0,h-.5,1.34],.194,bronze,.12)
  post.jewel(0,h*.69,1.63,.21,1.23,light)
 }
 g.spire(0,h-.2,0,1.6,.39,rim,1.68,7)
 g.spire(0,h+.19,0,1.69,.11,gold,1.64,7)
 switch(port){
  case 'frost':
   g.spire(0,h+.3,0,1.67,1.5,stone,.54,8)
   g.spire(0,h+1.8,0,.56,4.1,light,.05,6)
   for(const s of [-1,1])pine(g.at(s*1.5,1.2),h+2.3,true)
   break
  case 'caldera':
   crystals(g,2.76,h+4.5,3)
   break
  case 'orchid':
   for(let j=0;j<8;j++){
    const petal=g.rotate(j*tau/8)
    petal.rod([0,h,0],[0,h+1,1.38],.32,'#3f8572',.64,6)
    petal.rod([0,h+1,1.38],[0,h+3.65,2.62],.68,j%2?'#cc477a':'#e887a6',.01,6)
    petal.jewel(0,h+2,1.93,.18,.93,light)
   }
   g.jewel(0,h+2.8,0,1.14,4.6,gold)
   break
  case 'lagoon':
   for(let j=0;j<6;j++){
    const coral=g.rotate(j*tau/6)
    coral.rod([0,h,0],[0,h+1.2,1.58],.42,'#ec6f7d',.31,6)
    coral.rod([0,h+1.2,1.58],[0,h+3.1,1.68],.31,'#fb947c',.1,6)
    coral.rod([0,h+1.5,1.62],[0,h+2.61,2.62],.24,'#fb947c',.06,6)
   }
   g.jewel(0,h+2.5,0,.78,1.65,light,10)
   break
  case 'gale':
   for(const s of [-1,1])g.rod([s,h,0],[s*1.8,h+2.4,0],.31,bronze)
   g.ring(0,h+2.5,0,2.1,.36,gold,24)
   for(let j=0;j<12;j++){
    const a=j*tau/12
    g.rod([0,h+2.5,0],[2.4*sin(a),h+2.5+2.4*cos(a),0],.14,bronze)
   }
   g.ring(0,h+2.5,.2,.54,.44,light)
   break
  case 'ember':
   for(let j=0;j<6;j++){
    const s=g.rotate(j*tau/6)
    s.box(0,h+.21,1.37,.76,.89,.47,stone)
    s.box(0,h-1.71,1.21,.17,1.09,.2,light)
   }
   g.jewel(0,h+1.85,0,.83,4.2,light)
   break
 }
}
function sigils(w,plan,base,rim,stone,light){
 const {part,anim,f}=w
 const pl=plan.plate
 rosette(f.at(pl.x,pl.z),1.35,[gold,rim,light])
 const rune=part('Pressure rune',pl.x,pl.z,g=>{
  g.spire(0,0,0,.59,.14,bronze,.53,8)
  g.spire(0,.14,0,.52,.02,gold,0,8)
  g.jewel(0,.76,0,.25,.71,light)
 })
 anim.push((t,dt,p)=>{rune.rotation.y=t;rune.visible=!p?.depth?.stage})
 for(const [i,q] of plan.gates.entries()){
  arch(f.at(q.x,q.z),rim,light,2.91,false)
  const bars=part('Rune gate '+(i+1),q.x,q.z,g=>{
   g.box(0,3.36,0,5.4,.18,.38,bronze)
   for(let j=-4;j<=4;j++)g.box(.59*j,0,0,.082,3.44,.098,warning)
   g.ring(0,1.61,.13,1.04,.132,gold,20)
   g.ring(0,1.61,.15,.81,.052,light,8)
   g.jewel(0,1.61,.21,.29,1.12,warning)
  })
  anim.push((t,dt,p)=>{
   const closed=i>=(p?.depth?.stage||0)
   bars.scale.y=Math.max(.001,Math.min(1,bars.scale.y+(closed?1:-1)*dt*3))
   bars.visible=bars.scale.y>.002
  })
 }
 for(const [i,q] of plan.traps.entries()){
  const dial=part('Pulse stone '+(i+1),q.x,q.z,g=>{
   rosette(g,1.1,[base,stone,warning],0,.054)
  })
  anim.push((t,dt,p)=>{
   dial.visible=p?.depth?.stage!==4
   dial.rotation.y=t*1.75
   dial.position.x=q.x+(i===2?sin(t*1.75):0)
   dial.position.z=q.z+(i===2||i===3?0:sin(t*1.75))
  })
 }
 rosette(f,2,[rim,stone,gold])
 const hearth=f.at(0,-1.31)
 hearth.spire(0,0,0,.62,.73,base,.29,8)
 hearth.spire(0,.73,0,.36,.37,bronze,.76,8)
 hearth.spire(0,1.1,0,.76,.1,gold,.79,8)
 const flame=part('Wayshrine',0,-1.31,g=>{
  g.jewel(0,0,0,.36,1.53,aqua)
  for(let i=0;i<6;i++)g.rotate(i*tau/6).jewel(0,-.21,.43,.1,.79,gold)
 })
 anim.push((t,dt,p)=>{
  flame.visible=!!p?.depth?.lit
  flame.position.y=1.81+.09*sin(4*t)
  flame.rotation.y=t*2.81
 })
 rosette(f.at(plan.b,0),3.9,[stone,base,gold])
 rosette(f.at(0,-12),1.84,[base,rim,light])
 rosette(f,7.93,[base,stone,gold],-29,.044)
}
export function hall(w){
 const plan=depthPlan(w.id)
 const [base,rim,stone,light]=palettes[plan.port]
 const {f,part,anim,rng,b}=w
 abyss(w,base,rim,light)
 streets(w,plan,base,rim,stone,light)
 sigils(w,plan,base,rim,stone,light)
 arch(f.at(0,20.67),rim,aqua,2.57,false)
 for(const s of [-1,1]){
  for(const [x,z,h] of [[11,-33,6],[11,-24,3],[6.4,-40,7],[24,4,4],[24,-13,5]]){
   monument(f.at(s*x,z),plan.port,h,rim,stone,light)
  }
  for(let i=0;i<(b.simple?14:31);i++){
   const x=s*(23+rng()*9),z=22-rng()*64,y=rng()*12
   f.spire(x,-9,z,2+rng()*3,9+y,base,.46,5)
   f.jewel(x,y,z,.61,3.6,i%4?rim:light)
  }
 }
 // The great ring lies beyond the far wall so no camera rotation can put
 // its machinery between the hero and a guardian in the arena.
 const dial=part('Guardian astrolabe',0,-39.8,g=>{
  g.ring(0,0,0,5.9,.42,bronze,48)
  g.ring(0,0,.1,5.64,.076,light,48)
  g.ring(0,0,0,3.73,.16,gold,36)
  for(let i=0;i<16;i++){
   const a=i*tau/16,rad=(r,z=0)=>[r*sin(a),r*cos(a),z]
   g.rod(rad(3.66),rad(i%2?5.94:6.34),.12,gold)
   g.ring(...rad(4.56,.16),.29,.19,i%2?gold:light,8)
  }
  g.ring(0,0,0,2.51,.064,light,32)
 })
 dial.position.y=5.18
 dial.scale.setScalar(.83)
 const core=part('Keystone',0,-39.2,g=>{
  const port=plan.port
  if(port==='orchid'){
   for(let j=0;j<8;j++){
    const a=tau*j/8
    g.ring(1.09*sin(a),1.09*cos(a),0,.78,.42,light,12)
   }
   g.ring(0,0,.01,.68,.68,gold)
  }else if(port==='gale'){
   g.ring(0,0,0,1.86,.34,gold,24)
   g.rod([0,0,0],[.72,.59,0],.098,light)
   g.rod([0,0,0],[-1.29,.71,0],.098,light)
   g.ring(0,0,.14,.41,.33,light)
  }else if(port==='frost'){
   for(let i=0;i<6;i++){
    const a=i*tau/6,r=(x,y)=>[sin(a)*x+cos(a)*y,cos(a)*x-sin(a)*y,0]
    g.rod(r(0,0),r(2.1,0),.105,light)
    for(const j of [-1,1])g.rod(r(.97,0),r(1.61,j*.57),.083,light)
   }
  }else if(port==='lagoon'){
   for(let j=0;j<3;j++){
    const a=tau*j/3
    g.ring(sin(a),cos(a),0,1.14,.16,light,24)
   }
  }else if(port==='ember'){
   for(const s of [-1,1]){
    g.rod([s*1.41,1.42,0],[-s*1.22,-1.22,0],.28,light,.103,5)
    g.rod([s*-1.39,-.23,0],[s*-.23,-1.39,0],.113,gold)
   }
  }else{
   g.jewel(0,0,0,.96,4.41,light,6)
   for(const s of [-1,1])g.jewel(s*1.34,0,0,.34,2.21,gold,5)
  }
 })
 anim.push(t=>{dial.rotation.z=t*.144;core.position.y=5.18+.16*sin(t);core.rotation.z=plan.port==='gale'||plan.port==='ember'?0:-t*.35})
}

export function depthMap(c,s,large=false){
 const p=s.self,plan=depthPlan(p.zone),stage=p.depth.stage
 const [base,rim]=palettes[plan.port]
 const area=(q,color)=>{c.fillStyle=color;c.fillRect(q.x-q.w/2,q.z-q.d/2,q.w,q.d)}
 const dot=(q,r,color)=>{c.fillStyle=color;c.beginPath();c.arc(q.x,q.z,r,0,tau);c.fill()}
 const label=(q,name,color)=>{
  if(!large)return
  c.textAlign='center';c.font='bold 2.12px sans-serif';c.lineWidth=.66;c.strokeStyle='#111d31';c.fillStyle=color
  c.strokeText(name,q.x,q.z-1.91);c.fillText(name,q.x,q.z-1.91)
 }
 c.save()
 for(const q of plan.areas)area(q,rim)
 area(plan.breach,'#16334b')
 for(const q of plan.rooms)dot(q,.78,base)
 if(stage!==4)for(const q of plan.traps)dot(q,.62,'#ff7755')
 for(const [i,q] of plan.gates.entries()){
  c.fillStyle=stage>i?'#97ebad':'#ff735d'
  c.fillRect(q.x-3,q.z-.34,6,.68)
 }
 for(const q of p.depth.trail)dot(q,.32,'#fff8bd')
 for(const [q,name,color] of [
  [plan.rooms[0],'Landing','#c5ecff'],[plan.plate,'Rune',stage?'#84ffbf':'#ffe499'],
  [plan.shrine,'Shrine',p.depth.lit?'#84ffbf':'#f6bf6b'],[plan.warden,'Warden',stage>=2?'#84ffbf':'#ff9470'],
  [plan.crossing,'Span','#adf9ee'],[plan.boss,'Sanctum','#fff7af']
 ]){
  dot(q,1.05,base);dot(q,.71,color)
  label(q,name,color)
 }
 const portal=p.reward?.zone===p.zone&&p.reward.portal
 if(portal){
  dot(portal,1.72,'#2b345f');dot(portal,1.35,'#61ffec');dot(portal,.77,'#23405b')
  label(portal,'Extract','#8bffdb')
 }
 c.restore()
}
