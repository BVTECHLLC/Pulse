// The arrival scene shares the game's WebGL context. It has no dependency on
// network assets until the actual playable class is ready to take the stage.
import * as T from 'three'
import {hero} from './models/assets.js'
import {createTraveler} from './models/traveler.js'
import {jobs} from './sim.js'
import {icon} from './icons.js'

const {sin,cos,PI}=Math
const tau=2*PI
const skyShader=`
 varying vec2 pos;
 uniform float aspect,clock,altitude;
 void main(){
  vec2 p=vec2((pos.x-.5)*aspect,pos.y-altitude);
  float h=abs(p.y);
  float x=p.x-.22*aspect;
  float wave=sin(566.*h+sin(28.*x+clock)*2.+clock*2.)*.5+
             sin(275.*h+sin(44.*x-clock)*2.+5.*clock)*.25;
  if(p.y<0.) x+=wave*h*.9;
  float d=length(vec2(x,h-.137));
  vec3 sky=mix(vec3(.995,.612,.428),vec3(.296,.37,.66),smoothstep(-.03,.19,h));
  sky=mix(sky,vec3(.019,.06,.18),smoothstep(.10,.51,h));
  sky+=vec3(.26,.47,.67)*(.5+.5*sin(6.*x+sin(x*5.+clock*.08)*2.))*exp(-abs(h-.27-.07*sin(x*4.+clock*.11))*16.);
  sky+=vec3(.40,.25,.15)*exp(-d*8.);
  sky=mix(sky,vec3(1.,.973,.833),smoothstep(.055,.057,.115-d));
  if(p.y<0.){
   sky=mix(sky,vec3(.022,.16,.285),.31+.39*smoothstep(.01,.37,h));
   sky+=vec3(.155,.33,.39)*pow(max(wave+.23,0.),5.);
   sky+=vec3(.79,.63,.32)*exp(-abs(x)*18.)*max(0.,wave+.4);
  }
  gl_FragColor=vec4(sky,1.);
 }`

function buildSky(scene){
 const uniforms={clock:{value:0},aspect:{value:1},altitude:{value:.42}}
 const sky=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
  uniforms,depthWrite:false,depthTest:false,
  vertexShader:'varying vec2 pos;void main(){pos=uv;gl_Position=vec4(position.xy,0.,1.);}',
  fragmentShader:skyShader
 }))
 sky.frustumCulled=false;sky.renderOrder=-10;scene.add(sky)
 return uniforms
}
// A few instanced silhouettes provide depth without a second world build.
function skyline(scene){
 const rows=[],roofs=[],fires=[]
 const tower=(x,z,w,h)=>{
  rows.push([x,h*.5-1,z,w,h,w])
  roofs.push([x,h-1+w*.58,z,w*.84,w*1.2,w*.84])
  for(let k=0;k<3;k++)fires.push([x+w*(k-1)*.3,h-1-w*.4,z+w*.51,.06,.2,.06])
 }
 for(const side of [-1,1]){
  for(let j=0;j<11;j++){
   const x=side*(3.9+j*1.7),z=-11-3*cos(1.4*j)
   const h=1.5+.8*cos(1.7*j)+.4*sin(9*j)+.8*(j%4===1)
   tower(x,z,1.1,h)
   tower(x-.64,z+.76,.38,h*.84)
   if(j%4===1)tower(x+.96,z-.06,.59,h*1.35)
  }
 }
 const make=(geometry,color,data)=>{
  const mesh=new T.InstancedMesh(geometry,new T.MeshBasicMaterial({color}),data.length),m=new T.Matrix4()
  data.forEach(([x,y,z,w,h,d],i)=>mesh.setMatrixAt(i,m.makeScale(w,h,d).setPosition(x,y,z)))
  scene.add(mesh)
 }
 make(new T.BoxGeometry(),'#273765',rows)
 make(new T.ConeGeometry(1,1,6),'#152648',roofs)
 make(new T.BoxGeometry(),'#ffe8a9',fires)
}

function deck(scene){
 const gold=new T.MeshPhongMaterial({color:'#cf9246',specular:'#fff3bc',shininess:34})
 const brass=new T.MeshBasicMaterial({color:'#ffdf99'})
 const light=new T.MeshBasicMaterial({color:'#71faff'})
 const blue=new T.MeshPhongMaterial({color:'#203b5b',specular:'#6262ad',shininess:18})
 const set=(parent,geometry,material,y=0,z=0)=>{
  const part=new T.Mesh(geometry,material)
  part.position.set(0,y,z);parent.add(part);return part
 }
 const slab=(r,y,h,mat)=>set(scene,new T.CylinderGeometry(r,r+.02,h,48),mat,y)
 slab(1.46,-.29,.34,blue)
 slab(1.47,-.22,.045,brass)
 slab(1.44,-.105,.06,gold)
 slab(1.35,-.05,.095,blue)
 for(const r of [.67,.73,1.23,1.26,1.32]){
  const inlay=set(scene,new T.RingGeometry(r,r+.012,80),r===.67?light:brass,.003)
  inlay.rotation.x=-PI/2
 }
 const spokes=new T.InstancedMesh(new T.BoxGeometry(1,1,1),brass,64),m=new T.Matrix4()
 for(let j=0;j<64;j++){
  const a=j*tau/64,l=j%8===0?.35:j%4===0?.18:.073
  m.makeRotationY(a).scale(new T.Vector3(j%8===0?.05:.018,.008,l))
  spokes.setMatrixAt(j,m.setPosition((1.20-l*.5)*sin(a),.004,(1.20-l*.5)*cos(a)))
 }
 scene.add(spokes)
 const shade=set(scene,new T.CircleGeometry(.55,32),new T.MeshBasicMaterial({transparent:true,color:0x060b21,opacity:.52}),.011)
 shade.rotation.x=-PI/2;shade.scale.y=.61
 const arm=new T.Group();arm.position.set(0,1.11,-.49);scene.add(arm)
 const rim=(radius,width,material)=>set(arm,new T.TorusGeometry(radius,width,5,80),material)
 rim(1.248,.033,gold);rim(1.18,.009,brass);rim(1.152,.005,light)
 const stars=new T.InstancedMesh(new T.OctahedronGeometry(1),brass,32)
 for(let i=0;i<32;i++){
  const a=i*tau/32,large=i%4===0
  stars.setMatrixAt(i,m.makeRotationZ(a).scale(new T.Vector3(large?.05:.016,large?.14:.048,.046)).setPosition(-sin(a)*1.213,cos(a)*1.213,0))
 }
 arm.add(stars)
 const compass=new T.Group();compass.position.y=1.018;scene.add(compass)
 for(let i=0;i<3;i++){
  const ring=set(compass,new T.TorusGeometry(.784+i*.073,.015,5,58),i===0?light:gold)
  ring.rotation.set(.55,.54+i*.76,i*.94)
 }
 const stone=set(compass,new T.OctahedronGeometry(.448),new T.MeshPhongMaterial({color:'#18c5db',emissive:'#084064',specular:'#fffefa',shininess:9,flatShading:true}))
 stone.scale.y=1.59
 for(const sign of [-1,1]){
  const cap=set(compass,new T.ConeGeometry(.135,.29,4),gold,sign*.777)
  if(sign<0)cap.rotation.z=PI
 }
 return {arm,compass,stone}
}

function stars(scene,small){
 const pts=[],amount=small?220:560
 for(let i=0;i<amount;i++)pts.push(sin(i*117.7)*15,1+7*Math.abs(cos(i*4.95)),sin(i*11.789)*6-6.5)
 const mesh=new T.Points(new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute(pts,3)),
  new T.PointsMaterial({color:'#fff1d6',transparent:true,size:.024,depthWrite:false}))
 scene.add(mesh);return mesh
}

export function observatory(game){
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(38,1,.05,58)
 const {profile,view}=game,{renderer}=view
 const sky=buildSky(scene),{arm,compass,stone}=deck(scene),dust=stars(scene,profile.touch)
 skyline(scene)
 scene.add(new T.HemisphereLight(0xd9efff,0xe8b5e9,1.66))
 const key=new T.DirectionalLight(0xffefc5,2.22),edge=new T.DirectionalLight(0x62eaff,3.3)
 key.position.set(-3,6,5);edge.position.set(2,3,-4);scene.add(key,edge)
 const body=document.body,title=document.getElementById('title'),tool=document.createElement('div')
 tool.id='turnStage'
 const action=(id,name,art)=>'<button type="button" title="'+name+'" aria-label="'+name+'" data-pose="'+id+'">'+icon(art,21)+'</button>'
 tool.innerHTML=action('left','Rotate left','ChevronLeft')+action('pose','Change pose','Swords')+action('right','Rotate right','ChevronRight')
 title.append(tool)
 let playing=false,actor=null,chosen='',angle=-.24,aim=angle,drawn=true,token=0,last=-1e3,t=0,closed=false
 let hovered=null,down=null,stillShot=''
 const events=new AbortController(),on=(node,name,fn)=>node.addEventListener(name,fn,{signal:events.signal})
 const preview=e=>{
  const row=e.target.closest('[data-go^="hero-"]')
  hovered=row?jobs[Number(row.dataset.go.slice(5))]:null
 }
 const sheet=document.getElementById('panel')
 on(sheet,'focusin',preview);on(sheet,'pointerover',preview);on(sheet,'pointerleave',()=>{hovered=null})
 on(tool,'click',e=>{
  const pose=e.target.closest('[data-pose]')?.dataset.pose
  if(pose==='pose'){
   drawn=!drawn;actor?.userData.fight(drawn)
   if(profile.reduceMotion)actor?.userData.update(.35)
  }else if(pose)aim+=pose==='left'?-.65:.65
 })
 on(title,'pointerdown',e=>{
  if(e.target!==title||!actor)return
  down=[e.pointerId,e.clientX,aim]
  title.setPointerCapture?.(e.pointerId)
 })
 on(title,'pointermove',e=>{
  if(down?.[0]===e.pointerId)aim=angle=down[2]+.015*(e.clientX-down[1])
 })
 on(title,'lostpointercapture',()=>{down=null})
 function display(){
  const role=game.portal?'traveler':game.ui.modal==='role'&&hovered||game.ui.role
  if(chosen===role&&actor)return
  if(actor){scene.remove(actor);actor.userData.dispose()}
  chosen=role
  actor=game.portal?createTraveler({job:1,palette:2,hero:3,hair:1,skin:3,build:1,cut:3,iris:2,adorn:2,mark:2,kit:3,cat:true},{job:'Knight',remote:true,reduceMotion:profile.reduceMotion}).group:hero(role,1.92)
  actor.userData.fight(drawn);actor.userData.update(.3)
  scene.add(actor);angle=aim=-.24
 }
 function frame(now){
  if(closed)return
  token=requestAnimationFrame(frame)
  if(document.hidden||game.contextLost||now-last<(profile.software?115:profile.touch?49:32))return
  const stamp=[playing,hovered,game.ui.role,game.ui.modal,aim,drawn,innerWidth,innerHeight].join('|')
  if(profile.reduceMotion&&!profile.changed&&stamp===stillShot)return
  stillShot=stamp
  if(profile.changed)view.resize()
  const step=profile.reduceMotion?0:Math.min((now-last)*.001,.08)
  last=now;t+=step
  const w=innerWidth,h=Math.max(1,innerHeight),a=w/h,portrait=w<=800&&h>w
  const x=playing&&!portrait ? .724 : .5
  const y=playing ? (portrait ? (h<660 ? .255 : .302) : .472) : .408
  const size=playing ? (portrait ? Math.min(h<660 ? .29 : .375,.74*a) : Math.min(.60,.54*a)) : Math.min(.50,.85*a)
  sky.aspect.value=a;sky.clock.value=t;sky.altitude.value=1-y-.028
  camera.aspect=a
  camera.setViewOffset(w,h,w*(.5-x),h*(.5-y),w,h)
  const approach=profile.reduceMotion?0:.78*Math.exp(-t*1.2)
  camera.position.set(.18*sin(t*.38),1.51+.09*sin(.33*t),2.788/size+approach)
  camera.lookAt(0,1,0)
  arm.rotation.z=t*.061;dust.position.y=.22*sin(.34*t)
  compass.rotation.y=t*.7;compass.rotation.z=.13*sin(.68*t)
  stone.rotation.y=t*.52;stone.position.y=.052*sin(1.65*t)
  if(playing){
   display()
   angle+=(aim-angle)*(profile.reduceMotion?1:Math.min(1,step*10))
   actor.rotation.y=angle+.085*sin(t*.83)
   if(step)actor.userData.update(step)
  }
  renderer.render(scene,camera)
  body.classList.add('observatory')
 }
 function stop(){
  if(closed)return
  closed=true;cancelAnimationFrame(token);events.abort();tool.remove()
  body.classList.remove('observatory')
  if(actor){scene.remove(actor);actor.userData.dispose()}
  const materials=new Set()
  scene.traverse(obj=>{
   if(obj.isInstancedMesh)obj.dispose()
   obj.geometry?.dispose()
   if(obj.material)materials.add(obj.material)
  })
  for(const mat of materials)mat.dispose()
  scene.clear()
 }
 token=requestAnimationFrame(frame)
 return {reveal(){playing=true;compass.visible=false;last=-1e3},stop}
}
