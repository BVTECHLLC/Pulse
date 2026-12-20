import * as T from 'three'
import {whirlpools,lanterns} from '../sea.js'
import {tuning} from '../voyage.js'

const {PI,sin,cos}=Math,tau=2*PI
const pearl=[.8,1.5,1.65],honey=[1.7,1.2,.36],scarlet=[1.6,.32,.2]
const navy='#142141',bronze='#ad582a',jade='#198d89'
const ring=(r,y,a)=>[sin(a)*r,y,cos(a)*r]

// A shared shader gives each breaker a hollow, a moving spiral of foam,
// a bright impact ring, and a slower dashed boundary at the pull radius.
function tideInk(){
 const time={value:0}
 const material=new T.ShaderMaterial({
  transparent:true,depthWrite:false,uniforms:{time,core:{value:tuning.spinner.radius/tuning.spinner.pull}},
  vertexShader:`
   varying vec2 p;
   varying float depth;
   void main(){
    p=position.xz;
    vec4 v=modelViewMatrix*vec4(position,1.);
    depth=-v.z;
    gl_Position=projectionMatrix*v;
   }`,
  fragmentShader:`
   varying vec2 p;
   varying float depth;
   uniform float time,core;
   float rim(float a,float w){return 1.-smoothstep(w,w+max(.004,fwidth(a)),abs(a));}
   void main(){
    float r=length(p);
    float a=atan(p.y,p.x+.00001);
    float rip=sin(a*4.+r*12.+time*2.);
    float spiral=sin(a*4.+r*14.+time*4.+rip*.46);
    float streak=pow(.5+.5*spiral,4.)*(1.-smoothstep(.61,.95,r));
    float surge=.5+.5*sin(r*31.+time*6.+rip*.92);
    float curl=rim(r-core,.012);
    float edge=rim(r-.982,.01)*(.46+.54*smoothstep(-.1,.2,cos(a*28.+time*1.8)));
    float alpha=.76*(1.-smoothstep(.08,.84,r))+.68*streak+.15*surge*(1.-r);
    vec3 blue=mix(vec3(.006,.008,.065),vec3(.068,.32,.51),r+streak*.2);
    vec3 ice=mix(blue,vec3(.44,1.2,1.3),streak*(.51+.49*surge));
    vec3 tint=mix(ice,vec3(1.7,.12,.04),curl);
    tint=mix(tint,vec3(1.8,.67,.095),edge);
    alpha=clamp(alpha+curl+edge,0.,1.)*(1.-smoothstep(26.,45.,depth));
    if(alpha<.013)discard;
    gl_FragColor=vec4(tint,alpha);
    #include <colorspace_fragment>
   }`
 })
 return {time,material,geometry:new T.PlaneGeometry(2,2).rotateX(-PI/2)}
}

function eddy(w,q,index,ink){
 const mat=new T.Mesh(ink.geometry,ink.material)
 mat.name=q.name+' · eddy'
 mat.position.set(q.x,.032,q.z)
 mat.scale.setScalar(q.radius)
 w.scene.add(mat)
 const debris=w.part(q.name,q.x,q.z,g=>{
  for(let i=0;i<3;i++){
   const b=g.rotate(i*tau/3)
   const r=q.core+.25
   b.spire(0,-.28,r,.16,.38,navy,.29,7)
   b.spire(0,.1,r,.29,.16,scarlet,.29,7)
   b.spire(0,.26,r,.29,.22,bronze,.12,7)
   b.jewel(0,.58,r,.115,.34,honey)
   b.rod([-.59,.08,r+.89],[.56,.04,r+1.16],.081,bronze,.11,5)
   b.rod([-.21,.08,r+.96],[-.34,.31,r+1.13],.059,bronze)
   for(let j=0;j<9;j++){
    const a=j*.217,R=r-.27-.2*j,Y=.12+.18*sin(j*.51)
    b.rod(ring(R,Y,a),ring(R-.15,Y+.11,a+.185),.047,pearl,.019)
    b.jewel(...ring(R-.21,Y+.21,a+.14),.037,.13,pearl,4)
   }
  }
  for(let i=0;i<10;i++){
   const t=g.rotate(i*tau/10)
   t.tri([-.21,.056,q.radius-.4],[.21,.056,q.radius-.4],[0,.09,q.radius-.86],honey)
  }
 },1,1,1,0,0,false)
 w.anim.push((t,dt,p)=>{
  const near=!p||Math.hypot(p.x-q.x,p.z-q.z)<48
  mat.visible=debris.visible=near
  if(!near)return
  debris.rotation.y=index+t*1.15
  debris.position.y=.054+.09*sin(2.58*t+index)
 })
}

function flare(w){
 const sign=w.part('Startled!',0,0,g=>{
  for(const [r,d,col] of [[1,0,navy],[.82,.028,honey]]){
   g.quad([-.16*r,.67*r,d],[.16*r,.67*r,d],[.087*r,-.073*r,d],[-.087*r,-.073*r,d],col)
   g.quad([0,-.12*r,d],[.14*r,-.27,d],[0,-.41*r,d],[-.14*r,-.27,d],col)
  }
  for(const k of [-1,1])g.tri([k*.2,.15,0],[k*.54,.49,0],[k*.42,.13,0],scarlet)
 },1,1,1,0,0,false)
 const spray=w.part('Breaking crest',0,0,g=>{
  for(let j=0;j<36;j++){
   const a=j*2.4,r=.5+.35*sin(j*7.2)
   g.rod(ring(r,.02,a),ring(r+.21,.24+.22*cos(j),a+.06),.045,pearl,.005)
   g.jewel(...ring(r+.29,.3+.23*cos(j),a+.05),.024,.084,pearl,4)
  }
 },1,1,1,0,0,false)
 sign.visible=spray.visible=false
 w.anim.push((t,dt,p,cam)=>{
  sign.visible=p?.startled>0
  const progress=sign.visible?1-p.startled/tuning.spinner.wobble:1
  spray.visible=progress<.48
  if(!sign.visible)return
  sign.position.set(p.x,3.66+.31*sin(progress*PI),p.z)
  if(cam)sign.quaternion.copy(cam.quaternion)
  sign.scale.setScalar(1.22*Math.min(1,(1-progress)*5))
  if(spray.visible){
   const f=progress/.48
   spray.position.set(p.x,-.17+1.2*sin(f*PI),p.z)
   spray.scale.set(1+2*f,2.7*(1-f),1+2*f)
  }
 })
}

function seaFriend(g,id){
 if(id==='turtle'){
  g.spire(0,-.29,0,.5,.31,'#fff3b7',.93,10)
  for(let j=0;j<10;j++){
   const a=j*tau/10
   const cap=j%2?'#41be99':jade
   g.quad(ring(.93,0,a),ring(.93,0,a+tau/10),ring(.46,.39,a+tau/10),ring(.46,.39,a),cap)
   g.tri(ring(.46,.39,a),ring(.46,.39,a+tau/10),[0,.51,0],'#ffca61')
   g.rod(ring(.94,.03,a),ring(.94,.03,a+tau/10),.028,honey)
  }
  g.rod([0,0,.58],[0,.19,1.32],.17,jade,.26,7)
  g.jewel(0,.22,1.34,.29,.57,jade,8)
  for(const k of [-1,1]){
   g.jewel(k*.17,.29,1.48,.041,.106,navy)
   g.tri([k*.58,0,.73],[k*1.6,.17,.43],[k*.74,0,.08],jade)
   g.tri([k*.45,0,-.65],[k*1.08,-.03,-.89],[k*.47,0,-.08],jade)
  }
 }else if(id==='leviathan'){
  for(let j=0;j<15;j++){
   const a=j*.41,x=.36*sin(a),z=-2.69+j*.37,y=.47*sin(a*1.68)
   const r=.22+.27*j/14
   g.rod([x,y,z],[.36*sin(a+.41),.47*sin((a+.41)*1.68),z+.37],r,'#284883',r+.019,8)
   g.jewel(x,y+r,z,.14,.62,pearl)
   for(const k of [-1,1])g.jewel(x+k*r*.9,y+.09,z,.075,.14,honey)
  }
  for(const k of [-1,1]){
   g.rod([k*.22,.28,2.77],[k*.99,1.08,1.82],.112,honey,.002)
   g.jewel(k*.33,.15,2.92,.113,.15,pearl)
   g.tri([k*.09,.1,-2.11],[k*1.28,.7,-2.84],[0,.04,-2.69],jade)
  }
  g.rod([-.05,-.32,2.77],[0,-.29,3.49],.46,'#4369a3',.17,8)
 }else{
  g.rod([0,0,-1.26],[0,.19,.42],.092,'#1678a1',.34,9)
  g.rod([0,.19,.42],[0,.14,1.1],.34,'#1678a1',.066,9)
  g.rod([0,-.076,-.57],[0,-.06,.71],.073,'#c7fff8',.143,7)
  g.rod([0,.1,.79],[0,.1,1.39],.114,'#75cdde',.046)
  g.tri([0,.38,.28],[0,.87,-.48],[0,.21,-.46],navy)
  for(const k of [-1,1]){
   g.tri([0,.05,-1.08],[k*.68,.08,-1.57],[0,0,-1.39],jade)
   g.tri([k*.22,.11,.47],[k*.81,-.21,-.27],[k*.22,.17,-.06],navy)
   g.jewel(k*.212,.218,.691,.037,.073,navy)
  }
 }
}

function beacon(w,q){
 const crown=w.part(q.name,q.x,q.z,g=>{
  for(let j=0;j<48;j++){
   const a=j*tau/48
   g.rod(ring(q.range,.04,a),ring(q.range,.04,a+.103),.047,honey)
   if(j%8===0){
    const b=g.rotate(a)
    b.spire(0,-.29,q.range,.29,.58,navy,.19)
    b.jewel(0,.64,q.range,.22,.84,honey)
    b.jewel(0,1.39,q.range,.078,.21,pearl)
   }
  }
 },1,1,1,0,0,false)
 const pet=w.part(q.creature,q.x,q.z,g=>seaFriend(g,q.creature),1,1,1,0,0,false)
 w.anim.push((t,dt,p)=>{
  crown.visible=pet.visible=!p||Math.hypot(p.x-q.x,p.z-q.z)<49
  if(!pet.visible)return
  const leap=q.creature==='dolphin',a=t*(leap?.46:.25),r=q.patrol-1.57
  crown.rotation.y=t*.18;crown.position.y=.03+.065*cos(t*1.5)
  pet.position.set(q.x+cos(a)*r,leap?1.34*sin(a*4)+.38:.091+.156*sin(a*7),q.z+sin(a)*r)
  pet.rotation.order='YXZ';pet.rotation.y=-a
  pet.rotation.x=leap?-.69*cos(a*4):.088*cos(a*7)
  pet.rotation.z=.135*sin(a*3)
 })
}

export function spinners(w){
 const ink=tideInk()
 w.anim.push(t=>{ink.time.value=t})
 whirlpools.forEach((q,index)=>eddy(w,q,index,ink))
 lanterns.forEach(q=>beacon(w,q))
 flare(w)
}
