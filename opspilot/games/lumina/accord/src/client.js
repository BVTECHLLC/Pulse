import {edition,version} from '../../vale/release.js'
import {observatory} from './observatory.js'
import {stickVector,capture,CameraGesture} from './pointer.js'
import {castTarget} from './angling.js'
import {updateAim} from './challenges.js'
import {loadOffline,saveOffline} from './save.js'
import {isDepth} from './depth-plan.js'
import {View} from './view.js'
import {Profile,read,save} from './device.js'
import {createWorld,join,persist,snapshot,drain,tick,command,dist} from './sim.js'
import {points,outerPorts} from './passages.js'
import {audio} from './audio.js'
import {UI,$,toast} from './ui.js'

const {sin,cos,atan2,hypot,min,max}=Math
import {menuPad} from '../../vale/wayfinder.js'
import {spellActions} from './combat.js'
class Game{
 constructor(){
  this.offline=!!globalThis.__luminaAssets
  this.portal=!this.offline&&/\/arcade\/lumina\/accord(?:\/|$)/.test(location.pathname)
  this.cameraGesture=new CameraGesture();this.keys=new Set();this.stick=[0,0];this.pad=[];this.queue=[]
  this.profile=new Profile($('game'))
  this.ui=new UI(this)
  this.ui.crossing(edition)
  $('crossing').querySelector('small').textContent='Grand Voyage · v'+version
  if(!this.profile.gl)throw Error('WebGL 2 is unavailable. Enable graphics acceleration and reload.')
  this.view=new View($('game'),this.profile)
  this.events()
  this.stage=observatory(this)
 }
 async load(){
  if(this.offline){
   this.saved=loadOffline(read,save)
   if(this.saved?.recovered)toast('Save recovered from the previous checkpoint.')
   if(this.saved?.player){
    this.ui.role=this.saved.player.job;this.ui.name=this.saved.player.name
    this.ui.title()
   }
  }else{
   try{
    const response=await fetch('./api/me',{cache:'no-store'})
    if(!response.ok)throw Error('Could not load the hero roster.')
    const data=await response.json()
    this.portal=!!data.portal||this.portal
    if(this.portal){
     this.needsLogin=!data.signedIn||data.mode==='required'
     this.slots=data.slots
     this.slot=data.slot
     const hero=this.slots?.[this.slot-1]
     // The parent roster owns selection. Never guess another occupied slot.
     if(this.needsLogin||!hero?.binding){
      this.needsLogin=true;this.stage.reveal();this.ui.ready();return
     }
     this.ui.selectSlot(this.slot)
    }else if(data.mode==='required')throw Error('Sign in through the Portal first.')
    else if(data.hero){this.ui.name=data.hero.name;this.ui.role=data.hero.job;this.ui.title()}
   }catch(e){
    if(this.portal||e.message.includes('Portal'))throw e
   }
  }
  await this.view.load()
  if(this.portal)this.start({name:this.ui.name,job:this.ui.role})
  else{this.stage.reveal();this.ui.ready()}
 }
 start(opts){
  if(this.running||this.opening||this.departing)return
  if(!this.portal&&!$('isAdult').checked){
   $('status').textContent='Lumina is for players aged 18 and older.'
   $('isAdult').focus()
   return
  }
  this.opening=true
  const binding=this.slots?.[this.slot-1]?.binding
  this.opts=this.portal?{...opts,slot:this.slot,...(binding?{binding}:{})}:opts
  this.retries=0
  $('start').disabled=true;$('start').textContent='Opening the harbor…'
  if(!this.ui.muted&&(!this.portal||navigator.userActivation?.isActive))audio.unlock()
  audio.zone('harbor')
  if(this.offline){
   this.world=createWorld()
   this.world.time=this.saved?.time||0
   const saved=this.saved?.player
   if(saved&&saved.zone==='harbor')saved.job=opts.job
   if(saved)saved.name=opts.name
   join(this.world,1,saved,opts)
   this.state=snapshot(this.world,1)
   this.begin()
  }else this.connect()
 }
 // A Portal lease can end while the sign-in is still valid. Recheck ownership
 // of the exact selected hero before reconnecting. Display names are not IDs.
 async checkSlot(){
  const {slot,binding}=this.opts
  if(!binding)return false
  const controller=new AbortController()
  const timeout=setTimeout(()=>controller.abort(),7000)
  try{
   const r=await fetch('./api/me',{cache:'no-store',credentials:'same-origin',signal:controller.signal})
   if(r.status===401||r.status===403)return false
   if(!r.ok)throw Error('Roster unavailable')
   const data=await r.json()
   if(!data.portal||!data.signedIn||data.mode==='required'||data.slot!==slot||data.slots?.[slot-1]?.binding!==binding)return false
   this.slots=data.slots
   return true
  }finally{clearTimeout(timeout)}
 }
 async resumeSession(socket,code){
  const recheck=this.portal&&(code===4010||!!this.opts.binding)
  this.reset()
  while(this.retries<3&&this.socket===socket&&this.running){
   this.retries++
   if(code!==4010||this.retries>1){
    toast('Reconnecting…')
    await new Promise(resolve=>setTimeout(resolve,800*this.retries))
   }
   if(this.socket!==socket||!this.running)return
   if(recheck){
    try{
     if(!await this.checkSlot())return this.endSession(socket,4010)
    }catch{continue}
   }
   if(this.socket===socket&&this.running)this.connect()
   return
  }
  this.endSession(socket,code)
 }
 endSession(socket,code){
  if(socket!==this.socket)return
  this.opening=false
  if(this.portal&&[4001,4003,4004,4010].includes(code)){
   this.needsLogin=true;this.slots=[];this.ui.title()
  }
  this.running=false;cancelAnimationFrame(this.frameToken)
  this.stage??=observatory(this);this.stage.reveal()
  this.ui.controls.panel.close();this.state=null;this.queue.length=0;this.ui.close()
  $('hud').hidden=$('crossing').hidden=true
  $('title').hidden=false;$('labels').hidden=true;this.ui.ready()
  $('status').textContent=({
   4001:'This hero is open in another tab.',
   4003:'Sign in again through the Portal.',
   4004:'Travelers changed. Open your roster to continue.',
   4010:'Your session changed. Sign in again.',
   4011:'Could not load your traveler. Please try again shortly.',
   4016:'The world is full. Try again shortly.'
  })[code]||'Connection lost. Re-enter when your server is available.'
 }
 connect(){
  const url=new URL('ws',location.href);url.protocol=location.protocol==='https:'?'wss:':'ws:'
  let terminal=0
  const socket=this.socket=new WebSocket(url)
  const wait=setTimeout(()=>{if(this.socket===socket)socket.close()},15000)
  socket.onopen=()=>{if(this.socket===socket)this.send({type:'join',...this.opts,...(this.portal?{}:{age18:$('isAdult').checked})})}
  socket.onmessage=({data})=>{
   if(this.socket!==socket||terminal)return
   const packet=JSON.parse(data)
   if(packet.type==='expired'||packet.type==='replaced'){terminal=packet.type==='expired'?4010:4001;return}
   if(packet.type!=='state')return
   clearTimeout(wait)
   this.state=packet.state
   if(this.portal&&this.state.self.zone==='sea')this.state.landings=outerPorts
   if(!document.hidden&&!this.contextLost)this.queue.push(...packet.events)
   this.retries=0
   if(!this.running)this.begin()
  }
  socket.onclose=e=>{
   clearTimeout(wait)
   if(socket!==this.socket)return
   const code=terminal||e.code
   if(this.running&&![4001,4003,4004,4011,4016].includes(code)&&(code!==4010||this.portal)){
    this.resumeSession(socket,code)
   }else this.endSession(socket,code)
  }
 }
 begin(){
  this.stage?.stop();this.stage=null
  this.opening=false
  if(this.portal){
   const url=new URL(location.href)
   if(url.searchParams.get('shore')==='harbor'){
    const helm=url.searchParams.get('helm')==='free'
    url.searchParams.delete('helm')
    if(helm&&this.state.self.zone==='harbor')this.act('boat','dock')
    try{
     const launch=Number(sessionStorage.getItem('lumina.cannonPass'))>Date.now()
     sessionStorage.removeItem('lumina.cannonPass')
     if(!helm&&launch&&this.state.self.zone==='harbor'){
      this.openSeaMenuUntil=performance.now()+10000
      this.act('boat','dock')
     }
    }catch{}
    url.searchParams.delete('shore')
    history.replaceState(history.state,'',url)
   }
   this.ui.endCrossing()
  }
  this.running=true;this.last=performance.now();this.debt=0;this.lastSave=this.last;this.lastUI=0;this.lastMove=0
  this.ui.close();$('labels').hidden=false;$('title').hidden=true
  this.frameToken=requestAnimationFrame(t=>this.frame(t))
 }
 // Keep the same session and traveler through the crossing. Closing the socket
 // flushes the last updates, including actions queued immediately before sailing.
 async depart(landing){
  if(this.departing||!this.portal||!this.running)return
  const socket=this.socket
  if(socket?.readyState!==1)return toast('Wait for your connection to return.')
  this.departing=true
  this.ui.close()
  let sameTraveler
  try{sameTraveler=await this.checkSlot()}
  catch{
   this.departing=false
   return toast('Could not reach the ferry. Please try again.')
  }
  if(!sameTraveler){
   this.departing=false
   if(socket===this.socket){this.endSession(socket,4004);socket.close()}
   return
  }
  if(socket!==this.socket||socket.readyState!==1||!this.running){
   this.departing=false
   return
  }
  this.socket=null
  this.running=false;cancelAnimationFrame(this.frameToken)
  this.ui.crossing(landing?.port||'Nine Shores')
  audio.play('horn')
  const closed=new Promise(resolve=>socket.addEventListener('close',resolve,{once:true}))
  socket.close(1000)
  const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms))
  await Promise.all([wait(this.profile.reduceMotion?0:650),Promise.race([closed,wait(1800)])])
  location.replace('../?shore=nine'+(landing?'&port='+encodeURIComponent(landing.id):''))
 }
 checkpoint(){
  if(this.world&&this.state){
   const ok=saveOffline(read,save,{time:this.world.time,player:persist(this.state.self)})
   if(!ok&&!this.warned){this.warned=true;toast('Storage disabled. This session cannot be saved.')}
  }
 }
 send(msg){
  if(this.world)command(this.world,1,msg)
  else if(this.socket?.readyState===1)this.socket.send(JSON.stringify(msg))
 }
 act(action,id,item){
  this.send({type:'act',action,id,item})
  if(this.ui.modal){this.ui.lastClick=performance.now();this.ui.refreshSoon=true}
  this.lastUI=0
 }
 cancelAim(){
  this.aiming=false
  if(this.view?.angling){this.view.angling.aim=null;this.view.angling.aiming=false}
  document.body.classList.remove('aiming')
 }
 line(){
  const p=this.state.self
  if(p.fishing){
   if(p.fishing.bite>this.state.time)return toast('Wait until the float dips.')
   return this.act('fish','shoal','reel')
  }
  if(!this.aiming){
   this.reset()
   this.view.angling.aiming=true
   this.view.angling.aim=castTarget(p)
   this.aiming=true
   document.body.classList.add('aiming')
   return
  }
  const aim=this.view.angling.aim
  if(!aim)return toast('Choose clear water within reach of your line.')
  this.cancelAim()
  this.send({type:'act',action:'fish',id:'shoal',item:'cast',x:aim.x,z:aim.z})
 }
 go(q,activate){
  if(!q||!this.state||this.departing)return
  if(q.action==='challenge')return this.ui.open('challenges',q)
  if(q.action==='lock')return this.act('lock',q.id)
  this.ui.close()
  const p=this.state.self
  if(activate&&q.action&&dist(p,q)<(q.action==='plot'?.7:q.range)){this.ui.interact(q);return}
  this.goal={...q,activate,area:p.zone};this.dx=this.dz=0;this.lastMove=0
  this.send({type:'walk',x:q.x,z:q.z,range:q.action==='plot'?.63:q.range||.35})
  this.walkStarted=this.world?this.world.time*1000:performance.now()
  this.until=this.walkStarted+(p.zone==='sea'?75000:p.zone==='harbor'?77000:isDepth(p.zone)?39000:27000)
  this.hasMoved=true
 }
 reset(){
  this.cancelAim()
  this.cameraGesture.clear()
  this.stickID=this.guardID=null
  this.stick=[0,0];this.keys.clear();this.goal=null;this.holding=false
  this.guardRetry=0;this.pad=[]
  $('stick').firstElementChild.style.transform=''
  $('stick').classList.remove('sprinting')
  if(this.state){
   this.dx=this.dz=0;this.send({type:'move',dx:0,dz:0})
   if(this.guarding||this.state.self.block)this.act('unblock')
  }
  this.guarding=false
 }
 events(){
  const world=$('game'),stick=$('stick')
  // Mobile browser chrome and the software keyboard change independently.
  // Keep world projection and touch picking in the same layout viewport.
  let resized=false,previousWidth=innerWidth,previousHeight=innerHeight,previousRatio=devicePixelRatio
  const viewport=()=>{
   if(resized)return
   resized=true
   requestAnimationFrame(()=>{
    resized=false
    const v=window.visualViewport
    const keyboard=v&&document.activeElement?.matches('input,textarea')?Math.max(0,innerHeight-v.height-v.offsetTop):0
    document.body.style.setProperty('--keyboard',keyboard+'px')
    if(previousWidth===innerWidth&&previousHeight===innerHeight&&previousRatio===devicePixelRatio)return
    if(previousWidth!==innerWidth&&(this.cameraGesture.active||this.stickID!=null||this.guarding))this.reset()
    previousWidth=innerWidth;previousHeight=innerHeight;previousRatio=devicePixelRatio
    this.profile.resize()
    if(!this.running&&!this.contextLost&&!this.stage)this.view.resize()
   })
  }
  window.addEventListener('resize',viewport)
  window.visualViewport?.addEventListener('resize',viewport)
  window.visualViewport?.addEventListener('scroll',viewport)
  for(const event of ['focusin','focusout'])document.addEventListener(event,e=>{if(e.target.matches?.('input,textarea'))viewport()})
  const suspend=()=>{this.reset();this.checkpoint()}
  window.addEventListener('pagehide',suspend)
  window.addEventListener('pageshow',e=>{if(e.persisted&&this.portal)location.reload()})
  document.addEventListener('visibilitychange',()=>{
   if(document.hidden)suspend()
   else{this.last=performance.now();this.queue.length=0;viewport()}
  })
  window.addEventListener('blur',()=>this.reset())
  world.addEventListener('webglcontextlost',e=>{
   e.preventDefault();this.contextLost=true;suspend()
   toast('Graphics paused. Restoring the world…')
  })
  world.addEventListener('webglcontextrestored',()=>location.reload())
  const unlock=e=>{
   if(!this.ui.muted&&!document.hidden&&!e?.target.closest?.('[data-go="sound"]'))audio.unlock()
  }
  if(navigator.userActivation?.isActive||navigator.getAutoplayPolicy?.('audiocontext')==='allowed')unlock()
  // On iOS the release of a finger can be the first activation for Web Audio.
  for(const name of ['keydown','pointerdown','touchend'])window.addEventListener(name,unlock,{capture:true,passive:true})
  window.addEventListener('keydown',e=>{
   if(this.departing||this.opening||e.isComposing||this.contextLost)return
   if(e.code==='Escape'){
    if(this.aiming)return this.cancelAim()
    if(this.ui.modal)this.ui.close()
    else if(this.state)this.ui.open('settings')
    return
   }
   const code=this.ui.controls.bind.resolve(e.code)
   if(this.state&&!e.altKey&&!e.ctrlKey&&!e.metaKey&&!e.repeat&&!e.target.closest?.('input,select,textarea,[contenteditable]')&&this.ui.modal&&['KeyI','KeyC','KeyF','KeyQ'].includes(code)){
    e.preventDefault();this.ui.go(this.ui.controls.action(code,this.state.self));return
   }
   if(this.ui.modal&&(!this.ui.chatting||!/^((Key[WASD])|Arrow(Up|Down|Left|Right)|Shift(Left|Right))$/.test(code))||e.target.closest?.('input,select,textarea,[contenteditable]'))return
   if(!this.state){if(e.code==='Enter'&&!e.target.matches('button')&&!$('start').disabled)$('start').click();return}
   if(e.altKey||e.ctrlKey||e.metaKey)return
   if(code||e.code==='Space'||e.code==='Tab'||e.code.startsWith('Arrow'))e.preventDefault()
   if(e.repeat)return
   if(!code)return
   this.keys.add(e.code)
   const action=this.ui.controls.action(code,this.state.self)
   if(action)this.ui.go(action==='cycle'&&e.shiftKey?'reverse':action)
  })
  window.addEventListener('keyup',e=>this.keys.delete(e.code))
  document.addEventListener('contextmenu',e=>{if(e.target.closest?.('#game,#hud,#labels'))e.preventDefault()})
  const canPlay=()=>this.state&&!this.departing&&!this.contextLost&&(!this.ui.modal||this.ui.chatting)&&!this.state.self.travel&&this.state.self.hp>0
  const guard=(node,e)=>{
   if(this.guardID!=null||!canPlay())return
   this.guarding=true;this.guardID=e.pointerId;capture(node,e.pointerId);this.act('block')
  }
  // Capture on the stable bar. Charge or cooldown changes can replace its buttons.
  const bar=$('bar')
  const combatKeys=new Set(['attack','roll','heavy',...spellActions,'bomb','potion','cycle','nextPage'])
  let touchAction='',touchAt=0
  bar.addEventListener('pointerdown',e=>{
   const button=e.target.closest('[data-go]')
   if(!button||button.disabled)return
   const action=button.dataset.go
   if(action==='block')return guard(bar,e)
   // A moving thumb can suppress the browser's synthetic click for finger two.
   // Fire combat skills on contact. Mouse and keyboard retain normal clicks.
   if(e.pointerType!=='touch'||!combatKeys.has(action)||!canPlay())return
   touchAction=action;touchAt=performance.now()
   capture(bar,e.pointerId);e.preventDefault()
   this.ui.go(action)
  })
  bar.addEventListener('click',e=>{
   const action=e.target.closest('[data-go]')?.dataset.go
   if(e.detail&&action===touchAction&&performance.now()-touchAt<450&&e.pointerType!=='mouse')e.stopPropagation()
  })
  const release=e=>{
   if(e.pointerId===this.guardID){this.guardID=null;this.guarding=false;this.act('unblock')}
   if(e.pointerId===this.stickID){
    this.stickID=null;this.stick=[0,0];stick.firstElementChild.style.transform=''
    stick.classList.remove('sprinting')
   }
   if(this.cameraGesture.end(e)&&canPlay()){
     const me=this.state.self
     if(me.duel){
      const hit=this.view.pick(e.clientX,e.clientY)
      if(me.duel.naval&&hit)this.send({type:'act',action:'duel',item:'fire',x:hit.x,z:hit.z})
      else this.ui.go('attack')
      return
     }
     if(this.aiming){
      updateAim(this,e.clientX,e.clientY)
      return this.line()
     }
     const foe=me.mode==='fight'&&!me.arena&&this.view.foeAt(e.clientX,e.clientY,this.state)
     if(foe){
      if(me.target===foe.id)this.act('attack')
      else this.act('lock',foe.id)
      return
     }
     if(e.pointerType!=='touch'&&!this.profile.touch&&this.state.self.mode==='fight')this.act('attack')
     else{
      const hit=this.view.pick(e.clientX,e.clientY)
      if(hit){
       const target=points(this.state).filter(q=>dist(q,hit)<(q.action==='plot'?1.21:1.65)).sort((a,b)=>dist(a,hit)-dist(b,hit))[0]
       this.go(target||{x:hit.x,z:hit.z,range:.35},!!target)
      }
     }
   }
  }
  for(const name of ['pointerup','pointercancel','lostpointercapture'])window.addEventListener(name,release,true)
  world.addEventListener('pointerdown',e=>{
   if(!canPlay())return
   if(e.button===2){
    if(this.aiming)return this.cancelAim()
    if(this.state.self.duel)return this.ui.go('roll')
    if(this.state.self.mode==='fight')guard(world,e)
    else this.ui.interact()
    return
   }
   if(e.button===0&&this.cameraGesture.down(e,this.view.zoom))capture(world,e.pointerId)
  })
  world.addEventListener('pointermove',e=>{
   if(this.aiming&&!this.cameraGesture.active)updateAim(this,e.clientX,e.clientY)
   this.cameraGesture.move(e,this.view)
  })
  world.addEventListener('wheel',e=>{e.preventDefault();this.view.zoom+=e.deltaY*.001},{passive:false})
  const joystick=e=>{
   const r=stick.getBoundingClientRect()
   const [x,y]=this.stick=stickVector(r,e.clientX,e.clientY)
   stick.classList.toggle('sprinting',hypot(x,y)>.94)
   stick.firstElementChild.style.transform='translate('+x*r.width*.32+'px,'+y*r.height*.32+'px)'
  }
  stick.onpointerdown=e=>{
   if(this.stickID!=null||!canPlay())return
   this.stickID=e.pointerId;capture(stick,e.pointerId);joystick(e)
  }
  stick.onpointermove=e=>{if(e.pointerId===this.stickID)joystick(e)}
 }
 controls(dt,now){
  if(this.departing)return
  const p=this.state.self,keys=new Set()
  for(const key of this.keys)keys.add(this.ui.controls.bind.resolve(key))
  if(this.aiming&&(p.zone!=='sea'||p.travel||p.fishing||p.duel||p.hp<=0))this.cancelAim()
  let pad
  try{pad=navigator.getGamepads?.()?.[0]}catch{}
  const axis=i=>Math.abs(pad?.axes[i]||0)>.19?pad.axes[i]:0
  if(pad){
   const pressed=pad.buttons.map(b=>b.pressed)
   if(this.ui.controls.panel.active||this.ui.modal&&!this.ui.chatting){
    const way=this.ui.controls.panel.active
    const i=pressed.findIndex((on,i)=>on&&!this.pad[i])
    if(i>=0)menuPad($(way?'wayfinder':'panel'),i,()=>way?this.ui.controls.panel.close():this.ui.close())
    this.pad=pressed;return
   }
   const actions=[p.mode==='fight'?'attack':'interact','roll','mode',this.ui.controls.pageSpell(0),this.ui.controls.pageSpell(1),'cycle','block',this.ui.controls.pageSpell(2),'map','settings','heavy','interact','nextPage','craft','bag','camera']
   pressed.forEach((b,i)=>{
    if(i===6&&!this.ui.modal&&b!==!!this.pad[i])this.act(b?'block':'unblock')
    else if(b&&!this.pad[i]&&i<actions.length){
     if(this.ui.modal&&[1,9].includes(i))this.ui.close()
     else if(!this.ui.modal)this.ui.go(actions[i])
    }
   })
   this.pad=pressed
  }
  if(this.ui.controls.panel.active||(this.ui.modal&&!this.ui.chatting)||p.travel||p.hp<=0){this.goal=null;return}
  if(axis(2)||axis(3))this.view.rotate(axis(2)*dt*380,axis(3)*dt*280)
  const k=(a,b)=>Number(keys.has(a)||keys.has(b))
  const x=k('KeyD','ArrowRight')-k('KeyA','ArrowLeft')+this.stick[0]+axis(0)
  const z=k('KeyS','ArrowDown')-k('KeyW','ArrowUp')+this.stick[1]+axis(1)
  const yaw=this.view.angle
  let dx=x*cos(yaw)+z*sin(yaw),dz=z*cos(yaw)-x*sin(yaw)
  if(hypot(dx,dz)>.12){if(this.aiming)this.cancelAim();this.goal=null;this.hasMoved=true}
  if(this.goal&&!p.duel){
   const end=this.goal
   const travelClock=this.world?this.world.time*1000:now
   if(end.area!==p.zone||travelClock>this.until){this.goal=null;return}
   if(end.action==='talk'){
    const q=points(this.state).find(q=>q.id===end.id)
    if(q){end.x=q.x;end.z=q.z}
   }
   
   const atEnd=dist(p,end)<(end.action==='plot'?.61:max(.36,(end.range||0)*.86))
   if(atEnd||!p.moving&&travelClock-this.walkStarted>600){
    this.goal=null
    this.send({type:'move',dx:0,dz:0})
    if(end.activate&&end.action){
     if(dist(p,end)<=end.range+.12)this.ui.interact(end)
     else toast('Move a little closer.')
    }
    return
   }
   return
  }
  const sprint=keys.has('ShiftLeft')||keys.has('ShiftRight')||hypot(...this.stick)>.94||(p.zone==='sea'&&hypot(axis(0),axis(1))>.94)
  const changed=Math.abs((this.dx||0)-dx)+Math.abs((this.dz||0)-dz)>.008||this.sprint!==sprint
  if(changed||now-this.lastMove>180){
   this.dx=dx;this.dz=dz;this.sprint=sprint;this.lastMove=now
   this.send({type:'move',dx,dz,sprint,...(hypot(dx,dz)>.1?{yaw:atan2(dx,dz)}:{})})
  }
  if(this.guarding&&!p.block&&p.mode==='fight'&&now>(this.guardRetry||0)){this.act('block');this.guardRetry=now+210}
 }
 frame(now){
  if(!this.running||this.contextLost)return
  if(document.hidden){
   this.last=now;this.queue.length=0
   this.frameToken=requestAnimationFrame(t=>this.frame(t));return
  }
  const elapsed=max(0,(now-this.last)/1000),dt=min(.05,elapsed);this.last=now
  this.profile.frame(elapsed)
  this.controls(dt,now)
  if(this.world){
   const pause=this.ui.controls.panel.active||this.ui.modal==='settings'||this.ui.modal==='help'||this.ui.modal==='credits'
   if(!pause)this.debt+=min(elapsed,.15)*(this.view.freeze>0?.18:1)
   while(this.debt>=1/30){tick(this.world,1/30);this.debt-=1/30}
   this.state=snapshot(this.world,1);this.queue.push(...drain(this.world))
   if(this.world.rewardCheckpoint||now-this.lastSave>3500){this.checkpoint();this.world.rewardCheckpoint=false;this.lastSave=now}
  }
  // Keep live input, receipts and menu refreshes independent of scenery.
  // Limit background rendering while a safe player reads a panel on touch.
  const resting=this.ui.modal&&this.profile.touch&&this.state.self.mode==='farm'&&!this.state.self.duel&&!this.state.self.travel&&!this.state.self.moving
  if((!resting&&!this.ui.controls.panel.active)||this.profile.changed||this.view.id!==this.state.self.zone||now>=(this.nextBackdrop||0)){
   this.view.frame(this.state,dt,this.goal)
   this.nextBackdrop=now+(this.ui.controls.panel.active?700:this.profile.software?550:100)
  }
  for(const e of this.queue){
   if(e.type==='notice'){if(this.ui.modal!=='talk'||e.msg?.length<65)toast(e.msg)}
   else{this.view.event(e);if(e.type==='phase')toast(e.name+' · Phase '+e.phase)}
  }
  this.queue.length=0
  if(now-this.lastUI>85){
   this.ui.update(now);this.lastUI=now
   if(this.openSeaMenuUntil>now&&this.state.self.zone==='sea'){
    this.openSeaMenuUntil=0
    if(!this.ui.modal&&!this.state.self.duel)this.ui.open('challenges')
   }
  }
  this.frameToken=requestAnimationFrame(t=>this.frame(t))
 }
}
function failure(e){
 console.error(e)
 $('crossing').hidden=true
 $('title').hidden=false
 $('status').textContent=e.message||'Could not load the world.'
 $('start').textContent='Try again'
 $('start').disabled=false
 $('start').onclick=e=>{e.stopPropagation();location.reload()}
}
try{
 const game=new Game()
 if(typeof __DEV__!=='undefined'&&__DEV__)globalThis.qa=game
 game.load().catch(e=>{game.stage?.stop();failure(e)})
}catch(e){failure(e)}

