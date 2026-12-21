import * as T from 'three'
import {hero} from './models/assets.js'
import {createTraveler} from './models/traveler.js'
import {jobs} from './sim.js'
import {icon} from './icons.js'
import {constellation,dais} from './starfall.js'
import {audio} from './audio.js'

const cards=[
 ['The Kittens','Bastion','At dusk, the harbor guard lights the beacons. At dawn, tiny paw prints lead all the way back to the bakery.','Knight',
  {race:1,cat:true,hair:2,skin:0,build:0,cut:0,pattern:1,iris:1,face:1,adorn:0,mark:1,kit:0,hero:3,palette:1,job:1}],
 ['Humans','Nightblade','The last ferries travel without lamps. Their guides know every stone by the sound of the water.','Rogue',
  {race:0,hair:1,skin:2,build:1,cut:4,iris:1,face:2,adorn:1,mark:3,kit:1,hero:0,palette:0,job:2}],
 ['Vesperi','Arcanist','These long-eared messengers hear the tide turn miles away. Their silver bells carry spells from island to island.','Mage',
  {race:2,hair:2,skin:0,build:0,cut:0,pattern:2,iris:2,face:0,adorn:1,mark:1,kit:2,hero:2,palette:3,job:0}],
 ['Hartkin','Lifebinder','In the cliff gardens, Hartkin weave lantern flowers through their antlers. Each bloom marks a sailor brought home.','Ranger',
  {race:3,hair:0,skin:1,build:0,cut:3,pattern:3,iris:3,face:3,adorn:0,mark:1,kit:0,hero:3,palette:2,job:3}]
]

// Native-resolution painted scenery behind the single transparent WebGL surface.
// Only the physical foreground and motes need to be drawn every frame. The
// gallery is a preview with no player binding and no path into the saved roster.
export function observatory(game){
 const {profile,view}=game,{renderer}=view
 const body=document.body,get=id=>document.getElementById(id),title=get('title')
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(32,1,.05,34)
 const night=new T.Scene(),lens=new T.OrthographicCamera(-1,1,1,-1,.05,12)
 const drift=constellation(night,profile.touch)
 const ambient=new T.HemisphereLight(0xf4f8ff,0xb8c0ea,1.42)
 const key=new T.DirectionalLight(0xffdfad,2.05),rim=new T.DirectionalLight(0x83e9ff,3.55)
 key.position.set(-3,5,5);rim.position.set(1.8,2,-4);scene.add(ambient,key,rim)
 const tool=document.createElement('div')
 tool.id='turnStage'
 const action=(id,name,art)=>'<button type="button" title="'+name+'" aria-label="'+name+'" data-pose="'+id+'">'+icon(art,21)+'</button>'
 tool.innerHTML=action('left','Rotate left','ChevronLeft')+action('pose','Change pose','Swords')+action('right','Rotate right','ChevronRight')
 title.append(tool)
 const gallery=get('racePreview'),meet=get('meet')
 const line=get('raceNames')
 line.innerHTML=cards.map(([name],i)=>'<button type="button" data-sample="'+i+'">'+name.replace('The ','')+'</button>').join('')
 let playing=false,actor=null,chosen='',angle=-.22,aim=angle,drawn=true,token=0,last=-1e3,t=0,closed=false
 let hovered=null,down=null,stillShot='',active=0,stand,previewOpen=false
 const savedClear=renderer.getClearAlpha(),auto=renderer.autoClear
 const pointer={x:0,y:0}
 const events=new AbortController(),on=(node,name,fn)=>node.addEventListener(name,fn,{signal:events.signal})
 const select=i=>{
  active=i
  const [name,role,lore]=cards[i]
  get('heritage').textContent=name;get('specialty').textContent=role+'  ·  Preview'
  get('chronicle').textContent=lore
  for(const [n,btn] of [...line.children].entries())btn.setAttribute('aria-pressed',String(n===i))
  audio.play('ui');last=-1e3
 }
 const show=open=>{
  previewOpen=open
  body.classList.toggle('gallery',open)
  gallery.hidden=!open;meet.setAttribute('aria-expanded',String(open))
  if(open){
   select(active)
   line.children[active].focus({preventScroll:true})
  }else{
   meet.focus({preventScroll:true})
   audio.play('ui')
  }
  last=-1e3
 }
 on(meet,'click',()=>show(true))
 on(get('galleryBack'),'click',()=>show(false))
 on(line,'click',e=>{
  const target=e.target.closest('[data-sample]')
  if(target)select(+target.dataset.sample)
 })
 on(document,'keydown',e=>{
  if(!previewOpen||game.ui.modal||e.target.matches('select')||e.defaultPrevented)return
  if(e.key==='Escape')show(false)
  if(e.key==='ArrowRight'||e.key==='ArrowLeft'){
   select((active+(e.key==='ArrowLeft'?3:1))%4)
   line.children[active].focus()
  }
 })
 const preview=e=>{
  const row=e.target.closest('[data-go^="hero-"]')
  hovered=row?jobs[Number(row.dataset.go.slice(5))]:null
 }
 const sheet=get('panel')
 on(sheet,'focusin',preview);on(sheet,'pointerover',preview);on(sheet,'pointerleave',()=>{hovered=null})
 on(tool,'click',e=>{
  const pose=e.target.closest('[data-pose]')?.dataset.pose
  if(pose==='pose'){
   drawn=!drawn;actor?.userData.fight(drawn)
   if(profile.reduceMotion)actor?.userData.update(.35)
   audio.play(drawn?'draw':'sheathe')
  }else if(pose)aim+=pose==='left'?-.65:.65
 })
 on(title,'pointerdown',e=>{
  if(e.target!==title||!actor||tool.hidden)return
  down=[e.pointerId,e.clientX,aim]
  title.setPointerCapture?.(e.pointerId)
 })
 on(title,'pointermove',e=>{
  if(down?.[0]===e.pointerId)aim=angle=down[2]+.015*(e.clientX-down[1])
  if(!profile.reduceMotion){
   pointer.x=e.clientX/innerWidth-.5;pointer.y=e.clientY/innerHeight-.5
  }
 })
 on(title,'lostpointercapture',()=>{down=null})
 function display(){
  const role=previewOpen?active:game.ui.modal==='role'&&hovered||game.ui.role
  if(chosen===role&&actor)return
  if(actor){scene.remove(actor);actor.userData.dispose()}
  if(!stand)stand=dais(scene)
  chosen=role
  actor=previewOpen?createTraveler(cards[active][4],{
   job:cards[active][3],remote:true,showcase:true,reduceMotion:profile.reduceMotion
  }).group:hero(role,1.92)
  actor.userData.fight(drawn);actor.userData.update(.3)
  scene.add(actor);angle=aim=-.22
 }
 function frame(now){
  if(closed)return
  token=requestAnimationFrame(frame)
  if(document.hidden||game.contextLost||now-last<(profile.software?115:profile.touch?49:32))return
  const stage=playing&&(previewOpen||!game.portal)
  const stamp=[stage,playing,active,hovered,game.ui.role,game.ui.modal,aim,drawn,innerWidth,innerHeight].join('|')
  if(profile.reduceMotion&&!profile.changed&&stamp===stillShot)return
  const w=innerWidth,h=Math.max(1,innerHeight),a=w/h,portrait=h>=w
  const resized=profile.changed
  if(resized)view.resize()
  if(resized||stillShot!==stamp||stage===tool.hidden){
   tool.hidden=!stage
   body.classList.toggle('showcase',stage)
   const cap=profile.software?800000:profile.name==='Tesla'?1200000:2200000
   const ratio=Math.min(devicePixelRatio||1,1.75,Math.sqrt(cap/(w*h)))
   if(renderer.getPixelRatio()!==ratio)renderer.setPixelRatio(ratio)
   lens.left=-a;lens.right=a;lens.updateProjectionMatrix()
  }
  stillShot=stamp
  const step=profile.reduceMotion?0:Math.min((now-last)*.001,.08)
  last=now;t+=step
  renderer.setClearAlpha(0);renderer.autoClear=true
  drift(t,a,renderer.domElement.height,stage,portrait,pointer)
  renderer.render(night,lens)
  if(stage){
   display()
   const x=portrait?.5:.726
   const y=portrait?(h<665?.257:.296):.464
   const tall=previewOpen&&(active===2||active===3)
   const size=portrait?Math.min(h<665?.307:.383,.74*a):Math.min(.615,.54*a)
   camera.aspect=a
   camera.setViewOffset(w,h,w*(.5-x),h*(.5-y),w,h)
   camera.position.set(.1*Math.sin(t*.38),1.8+.038*Math.sin(.33*t),(tall?3.88:3.41)/size)
   camera.lookAt(0,tall?1.085:.95,0)
   angle+=(aim-angle)*(profile.reduceMotion?1:Math.min(1,step*10))
   actor.rotation.y=angle+.059*Math.sin(t*.83)
   if(step)actor.userData.update(step)
   stand.lights.forEach((m,i)=>m.material.opacity=.78+.11*Math.sin(t*5+i))
   renderer.autoClear=false;renderer.clearDepth();renderer.render(scene,camera);renderer.autoClear=true
  }
  body.classList.add('observatory')
 }
 function stop(){
  if(closed)return
  closed=true;cancelAnimationFrame(token);events.abort();tool.remove()
  renderer.setClearAlpha(savedClear);renderer.autoClear=auto
  body.classList.remove('observatory','gallery','showcase','arrival')
  gallery.hidden=true;meet.setAttribute('aria-expanded','false')
  if(actor){scene.remove(actor);actor.userData.dispose()}
  const materials=new Set(),geometries=new Set()
  for(const layer of [scene,night]){
   layer.traverse(obj=>{
    if(obj.geometry&&!obj.isSprite)geometries.add(obj.geometry)
    if(obj.material)materials.add(obj.material)
   })
   layer.clear()
  }
  for(const mat of materials){mat.map?.dispose();mat.dispose()}
  for(const g of geometries)g.dispose()
  view.resize()
 }
 body.classList.add('arrival')
 tool.hidden=true
 token=requestAnimationFrame(frame)
 return {reveal(){playing=true;last=-1e3},stop}
}
