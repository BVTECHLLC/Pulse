import * as T from 'three'
import {seaSurveys,islands} from '../sea.js'
import {pine} from './detail.js'

const {PI,sin,cos}=Math,tau=2*PI
const gold='#f7b548',indigo='#24395a',blue='#186d86',porcelain='#f3ead5'
const star=[1.45,1.14,.54],ice=[.36,1.29,1.56],violet=[.8,.43,1.6],ember=[1.57,.29,.086]
const radial=(a,r,h)=>[r*sin(a),h,r*cos(a)]
const near=(p,x,z,d)=>!p||(p.x-x)**2+(p.z-z)**2<d*d

// Cliff curtains bow out into the breakers. Flow is expressed in seconds
// squared so the thin streaks lengthen as the water accelerates downward.
function cascade(w,x,z,y,r,angle,width,lava){
 const geo=new T.PlaneGeometry(1,1,10,18),pos=geo.attributes.position
 for(let i=0;i<pos.count;i++){
  const u=pos.getX(i),v=.5-pos.getY(i)
  pos.setXYZ(i,u*width*(1+.32*v),y-(y+.3)*v*v,r*(.37+.655*v)+.085*cos(u*30))
 }
 const clock={value:0}
 const mat=new T.ShaderMaterial({
  uniforms:{clock,bright:{value:new T.Color(lava?0xffcd56:0xedffff)},base:{value:new T.Color(lava?0xeb3e19:0x22bddd)}},
  side:T.DoubleSide,
  vertexShader:`
   varying vec2 flow;
   void main(){
    flow=vec2(uv.x,1.-uv.y);
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
   }`,
  fragmentShader:`
   uniform float clock;
   uniform vec3 base,bright;
   varying vec2 flow;
   void main(){
    float d=flow.y-clock, x=flow.x;
    float f=sin(x*47.+d*15.)*.26+sin(x*82.+d*21.)*.24+sin(x*18.-d*37.)*.18;
    float stripe=smoothstep(.11,.48,f+.22*sin(d*16.+sin(x*31.)));
    float rim=smoothstep(.41,.50,abs(x-.5))+smoothstep(.86,.99,flow.y+f*.055);
    gl_FragColor=vec4(mix(base,bright,clamp(.17+stripe*.49+rim*.66,.0,1.)),1.);
    #include <colorspace_fragment>
   }`
 })
 const mesh=new T.Mesh(geo,mat)
 mesh.name=lava?'Lava chute':'Cascade'
 mesh.position.set(x,0,z);mesh.rotation.y=angle
 w.scene.add(mesh)
 const spray=w.part('Cascade spray',x+r*sin(angle),z+r*cos(angle),g=>{
  for(let j=0;j<24;j++){
   const a=j*2.4
   g.jewel(width*.57*sin(a),.16+.25*sin(a*2),.41*cos(a),.17,.4+.37*cos(a*3),lava?ember:j%2?ice:porcelain)
  }
 },1,1,1,0,angle,false)
 w.anim.push((t,dt,p)=>{
  mesh.visible=near(p,x,z,82);spray.visible=near(p,x,z,44)
  clock.value=t*(lava?.23:.75)
  spray.position.y=.12*sin(5*t);spray.scale.y=1.42+.48*sin(3*t)
 })
}

function crown(g,h,r){
 g.spire(0,h-.55,0,r,.48,blue,r*1.05,16)
 g.spire(0,h-.07,0,r*1.05,.16,gold,r*1.04,16)
 g.spire(0,h+.09,0,r*1.04,.09,porcelain,0,16)
}
function palace(g){
 g.spire(0,.06,0,9,2,indigo,7.8,12)
 crown(g,2,7.8)
 for(let j=0;j<12;j++){
  const side=g.rotate(j*PI/6),h=j%3?7:10
  const t=side.at(0,6.33)
  t.spire(0,1.96,0,.95,h,porcelain,.72,8)
  for(let i=0;i<3;i++)t.spire(0,2.38+i*2.19,0,.98,.19,gold,1.01,8)
  crown(t,h+2,1.05)
  t.spire(0,h+2.15,0,1.11,2.29,blue,.17,8)
  t.jewel(0,h+4.52,0,.32,1.43,star)
  side.rod([0,7.92,6.33],radial(PI/6,6.33,7.92),.37,gold)
 }
 g.spire(0,2,0,3.53,9,'#d89454',2.8,12)
 crown(g,11,3.56)
 g.spire(0,11.1,0,3.37,3.37,blue,2.45,12)
 g.spire(0,14.47,0,2.45,2.83,gold,.14,12)
}
function arc(g,r,c){
 for(let j=0;j<24;j++){
  const a=j*tau/24,d=a+tau/24
  g.rod([r*sin(a),r*cos(a),0],[r*sin(d),r*cos(d),0],.127,c)
  if(!(j%3))g.jewel(r*sin(a),r*cos(a),0,.237,.59,star)
 }
}
function cliff(g,q){
 const isIce=q.id==='rime',hot=q.id==='cinder',h=hot?14:isIce?17:12
 const shade=isIce?'#5dadd2':hot?'#442e4a':'#27675e'
 const face=isIce?'#a3e6ef':hot?'#774056':'#4c9180'
 const tip=isIce?'#ebfcff':hot?'#ff754f':'#93ce53'
 for(let i=0;i<13;i++){
  const k=g.rotate(i*tau/13),y=(.67+.24*cos(i*2.8)+.15*sin(i*4))*h
  const r=q.r*(.45+.094*cos(i*1.49))
  const t=k.at(0,r)
  t.spire(0,0,0,4,y,shade,2.4,6)
  t.spire(0,y,0,2.4,.94,face,2.19,6)
  t.spire(0,y+.94,0,2.19,isIce?2.3+.73*cos(i):.36,tip,0,6)
  if(hot||isIce)t.jewel(0,y*.56,2.99,.6,3.41,i%2?face:hot?ember:ice,5)
  else for(let j=0;j<3;j++){
   const b=t.rotate(j*2.11)
   b.rod([0,y,0],[0,y+3,1.1],.3,'#704844',.13)
   b.jewel(0,y+3,1.2,1.77,2.49,j===1?'#58bf6e':'#91ce4f')
   b.rod([0,y+1,2.11],[0,y*.61,3.13],.042,'#5ecc76')
  }
 }
 g.spire(0,0,0,q.r*.64,h,shade,q.r*.36,12)
 g.spire(0,h,0,q.r*.36,.41,hot?ember:ice,0,12)
}
function surveyBeacon(w,q){
 const mark=seaSurveys.find(m=>m.id===q.id)
 const ring=w.part(q.name+' · bearing',mark.x,mark.z,g=>{
  for(let j=0;j<24;j++){
   const a=tau*j/24,b=a+tau/30
   g.rod(radial(a,mark.range,.01),radial(b,mark.range,.01),.065,violet)
   if(j%6===0){
    const t=g.rotate(a)
    t.jewel(0,.56,mark.range,.21,1.27,violet)
    t.jewel(0,1.41,mark.range,.079,.3,star)
   }
  }
 },1,1,1,0,0,false)
 const jewel=w.part(q.name+' · discovery',mark.x,mark.z,g=>{
  g.jewel(0,0,0,.58,1.89,violet,8)
  arc(g,1.24,gold)
 },1,1,1,3,0,false)
 w.anim.push((t,dt,p)=>{
  ring.visible=near(p,mark.x,mark.z,55)
  jewel.visible=ring.visible&&!p?.catalog?.['relic:'+q.id]
  if(!ring.visible)return
  ring.rotation.y=t*.21
  jewel.rotation.y=t*.77;jewel.position.y=3.4+.32*cos(t*2.11)
 })
}
export function outerIsles(w){
 for(const mark of seaSurveys){
  const q=islands.find(i=>i.id===mark.id),{x,z,r,id}=q
  const angle=Math.atan2(mark.x-x,mark.z-z)
  const tower=id==='orbit'||id==='solar',hot=id==='cinder'
  w.part(q.name+' · heights',x,z,g=>{
   if(id==='solar')palace(g)
   else if(id==='orbit'){
    for(let i=0;i<7;i++){
     const b=g.rotate(i*tau/7).at(0,i?4.43:0)
     const h=i?3+.66*i:10
     b.spire(0,.42,0,2.45,h,indigo,1.46,8)
     crown(b,h+1,1.87)
     b.jewel(0,h+1.69,0,.48,1.7,violet)
     if(i)pine(g.rotate(i*tau/7).at(0,6.91),3.41,true)
    }
   }else cliff(g,q)
  })
  if(tower){
   const orrery=w.part(q.name+' · orrery',x,z,g=>{
    arc(g,3.27,gold);arc(g.rotate(PI/2),2.74,star)
    g.jewel(0,0,0,1.61,3.95,id==='solar'?star:violet,12)
    for(let j=0;j<15;j++)g.rotate(j*tau/15).jewel(0,.46*sin(j),4.13,.19,1.11,j%2?ice:star)
   },1,1,1,id==='solar'?21:16)
   w.anim.push(t=>{orrery.rotation.y=t*.43;orrery.rotation.z=.46*sin(t*.74)})
  }else{
   const y=hot?14.35:id==='rime'?17.35:12.35
   cascade(w,x,z,y,r,angle,3.31,hot)
   if(w.quality>.62)cascade(w,x,z,y,r,angle+2.45,2.74,hot)
  }
  surveyBeacon(w,q)
 }
 // Landmarks visible from the launch channel before charting the outer sea.
 const shoal=islands.find(q=>q.id==='shoal')
 w.part('Pearl crown',shoal.x,shoal.z,g=>{
  for(let i=0;i<9;i++){
   const t=g.rotate(i*tau/9),r=3+.76*cos(i)
   t.rod([0,.9,1.2],[0,2.15,r],.51,'#2a8b9d',.41,6)
   t.rod([0,2.15,r],[0,4.66,r+.75],.41,'#e7a174',.12,6)
   t.jewel(0,4.73,r+.77,.24,.72,ice)
  }
  g.ring(0,6.41,0,3.81,.22,gold,36)
  g.ring(0,6.41,0,3.51,.084,ice,36)
 })
 const pearl=w.part('Tide pearl',shoal.x,shoal.z,g=>{
  g.jewel(0,0,0,1.46,3.36,ice,10)
  for(let j=0;j<8;j++)g.rotate(j*PI/4).jewel(0,.47*sin(3*j),2.1,.16,.75,star)
 })
 w.anim.push(t=>{pearl.rotation.y=t*.62;pearl.position.y=6.71+.42*sin(t*1.75)})
}
