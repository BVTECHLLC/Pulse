import * as extras from './realms.js'
import {createRadiance,stage} from './radiance.js'
import {ZONES,passGate} from './luminaConfig.js'
import {CLASSES} from './classes.js'
import {builder,C,translate,matLook,matPerspective,mul,normalize,cross,sub,model,random,ring} from './geometry.js'
import {beast} from './beasts.js'
import {points} from './points.js'
import {heightAt,walkable} from './atlas.js'
import {mineLandscape} from './land.js'
import {actor,stag,npc} from './actors.js'
import {village} from './village.js'
import {landscape} from './land.js'
import * as src from './light.js'
const {cos,sin,max,min,atan2,hypot}=Math, PI=Math.PI
const scale=(a,k)=>a.map(v=>v*k)
const unit=translate(0,0,0)
const sun=normalize([.245,.293,-1])
const sunCam=mul(new Float32Array([1/34,0,0,0,0,1/34,0,0,0,0,-1/75,0,0,0,-1,1]),matLook(scale(normalize([.42,.65,-.68]),75),[0,0,0]))
const mirror=new Float32Array([1,0,0,0,0,-1,0,0,0,0,1,0,0,-.36,0,1])

export function createRenderer(canvas){
 const gl=canvas.getContext('webgl2',{alpha:false,antialias:false,powerPreference:'high-performance'})
 if(!gl)throw Error('This realm needs WebGL 2. Enable hardware acceleration and reload.')
 function program(v,f,keys){
   const p=gl.createProgram()
   for(const [type,text] of [[gl.VERTEX_SHADER,v],[gl.FRAGMENT_SHADER,f]]){
     const s=gl.createShader(type)
     gl.shaderSource(s,text);gl.compileShader(s)
     if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s))
     gl.attachShader(p,s);gl.deleteShader(s)
   }
   gl.linkProgram(p)
   if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p))
   const out={p}
   for(const name of keys.split(' '))out[name]=gl.getUniformLocation(p,name)
   return out
 }
 const lit=program(src.vert,src.fragment,'vp model light mat time eye sun shade movingShade lit detail cave focus stage tintFx sourceA sourceB hueA hueB ambientTint')
 const depth=program(`#version 300 es
 layout(location=0) in vec3 pos; uniform mat4 vp; void main(){ gl_Position=vp*vec4(pos,1.); }`,
 `#version 300 es
 precision highp float;void main(){}`,'vp')
 const air=program(src.flatVert,src.sky,'time look right up sun cave stage')
 const water=program(src.vert,src.water,'vp model mat time reflection sun eye size reflectMix')
 const reuse=program(src.flatVert,`#version 300 es
 precision highp float;
 uniform sampler2D picture;
 uniform highp sampler2D distanceMap;
 in vec2 uv;
 out vec4 color;
 void main(){
   color=texture(picture,uv);
   gl_FragDepth=min(.999999,texture(distanceMap,uv).r);
 }`,'picture distanceMap')
 const post=program(src.flatVert,src.finish,'picture distanceMap ambient')
 const mat=(where,m)=>gl.uniformMatrix4fv(where,false,m)
 const val=(where,v)=>gl.uniform3fv(where,v)
 const texture=(n,t)=>{gl.activeTexture(gl.TEXTURE0+n);gl.bindTexture(gl.TEXTURE_2D,t)}
 function target(w,h,shadow=false,cached=false){
   const fb=gl.createFramebuffer(), tex=gl.createTexture()
   gl.bindFramebuffer(gl.FRAMEBUFFER,fb)
   texture(0,tex)
   const k=gl.TEXTURE_2D
   for(const key of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(k,key,gl.LINEAR)
   for(const key of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(k,key,gl.CLAMP_TO_EDGE)
   let rb=null,zbuf=null
   if(shadow){
     gl.texImage2D(k,0,gl.DEPTH_COMPONENT24,w,h,0,gl.DEPTH_COMPONENT,gl.UNSIGNED_INT,null)
     gl.texParameteri(k,gl.TEXTURE_COMPARE_MODE,gl.COMPARE_REF_TO_TEXTURE)
     gl.texParameteri(k,gl.TEXTURE_COMPARE_FUNC,gl.LEQUAL)
     gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,k,tex,0)
     gl.drawBuffers([gl.NONE]);gl.readBuffer(gl.NONE)
   }else{
     gl.texImage2D(k,0,gl.RGBA8,w,h,0,gl.RGBA,gl.UNSIGNED_BYTE,null)
     gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,k,tex,0)
     if(cached){
       zbuf=gl.createTexture();texture(0,zbuf)
       for(const key of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(k,key,gl.NEAREST)
       for(const key of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(k,key,gl.CLAMP_TO_EDGE)
       gl.texImage2D(k,0,gl.DEPTH_COMPONENT24,w,h,0,gl.DEPTH_COMPONENT,gl.UNSIGNED_INT,null)
       gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,k,zbuf,0)
     }else{
       rb=gl.createRenderbuffer();gl.bindRenderbuffer(gl.RENDERBUFFER,rb)
       gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT24,w,h)
       gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,rb)
     }
   }
   if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('Unable to allocate a render target.')
   return {fb,tex,zbuf,w,h,release(){if(zbuf)gl.deleteTexture(zbuf);gl.deleteFramebuffer(fb);gl.deleteTexture(tex);if(rb)gl.deleteRenderbuffer(rb)}}
 }
 function bind(frame){
   gl.bindFramebuffer(gl.FRAMEBUFFER,frame?.fb??null)
   gl.viewport(0,0,frame?.w??canvas.width,frame?.h??canvas.height)
   gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT)
 }
 function mesh(build){
   const b=builder()
   build(b)
   const vao=gl.createVertexArray(),buffer=gl.createBuffer()
   gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,buffer)
   gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(b.data),gl.STATIC_DRAW)
   for(let i=0;i<3;i++){
     gl.enableVertexAttribArray(i)
     gl.vertexAttribPointer(i,3,gl.FLOAT,false,36,i*12)
   }
   gl.bindVertexArray(null)
   return {vao,size:b.data.length/9,buffer}
 }
 let world=[]
 const add=(make,x=0,z=0,radius=0,type='world')=>world.push({...mesh(make),x,z,radius,type})
 const zones=new Map(),fx=createRadiance(mesh)
 // Issue Dawnwell's procedural mesh uploads a few at a time during creation.
 // The live zone is swapped only when the entire map is ready to draw.
 const town=[],queue=[]
 let cursor=0
 function warmTown(deadline=Infinity){
   if(zones.has('field'))return
   if(!queue.length){
     const enqueue=(make,x=0,z=0,radius=0,type='world')=>queue.push({make,x,z,radius,type})
     landscape(enqueue);village(enqueue)
   }
   do{
     const {make,x,z,radius,type}=queue[cursor++]
     town.push({...mesh(make),x,z,radius,type})
   }while(cursor<queue.length&&performance.now()<deadline)
   if(cursor===queue.length){zones.set('field',town);queue.length=0}
 }
 function populate(zone){
   if(zone==='field')warmTown()
   if(!zones.has(zone)){
     world=[]
     if(zone==='stage')stage(add)
     else if(zone==='mine')mineLandscape(add)
     else extras.extraLandscape(zone,add)
     zones.set(zone,world)
   }
   world=zones.get(zone)
 }
 const lake=mesh(b=>b.quad([-110,-.18,80],[110,-.18,80],[110,-.18,-80],[-110,-.18,-80],'#ffffff',[0,1,0]))
 const pollen=mesh(b=>{
   const r=random(81)
   for(let i=0;i<260;i++){
     const x=r()*38-19,z=r()*38-19,y=.45+r()**2*4,w=.007+r()*.02
     b.tri([x-w,y,z],[x+w,y,z],[x,y+w*2,z],[1.7,1.32,.47],[0,1,0])
   }
 })
 const halo=mesh(b=>{ring(b,0,.024,0,4.41,.09,[1.6,.17,.06]);ring(b,0,.026,0,4.17,.012,[1.5,.35,.11])})
 const inner=mesh(b=>ring(b,0,.02,0,.98,.016,[1.7,.68,.12]))
 // The gold lock uses inward wedges, distinct from red incoming damage.
 const lockHalo=mesh(b=>{
   ring(b,0,0,0,.94,.035,[1.16,.77,.27])
   ring(b,0,0,0,1.05,.017,[1.39,.84,.32])
   for(let j=0;j<8;j++){
     const x=cos(j*PI/4),z=sin(j*PI/4),v=(r,k)=>[r*x-z*k,.01,r*z+x*k]
     b.tri(v(.86,0),v(1.14,-.088),v(1.14,.088),[1.52,.85,.33])
     b.tri(v(1.32,0),v(1.14,-.088),v(1.14,.088),[1.34,.98,.76])
   }
 })
 const destination=mesh(b=>{
   ring(b,0,0,0,.46,.048,[.22,1.3,1.54],36)
   ring(b,0,0,0,.62,.013,[.42,.98,1.23],36)
   for(const s of [1,-1])for(const t of [1,-1]){
     b.tri([s*.062,0,t*.062],[s*.29,0,0],[0,0,t*.29],[.82,1.18,1.41])
   }
 })
 const beacon=mesh(b=>{
   b.cone(0,-.164,0,.002,.164,[.19,.88,1.31],4,.112)
   b.cone(0,0,0,.112,.128,[.72,1.31,1.52],4,.002)
 })
 const contact=mesh(b=>b.quad([-1,0,-1],[-1,0,1],[1,0,1],[1,0,-1],'#fffdfb',[0,1,0]))
 const aura=mesh(b=>{
   b.cone(0,0,0,.052,27,[.51,1.7,1.24],8,.027)
   for(let i=0;i<4;i++)ring(b,0,.35+i*.43,0,1.45-i*.18,.04,[.66,1.5,1.1])
 })
 const magic=mesh(b=>{
   b.sphere(0,0,0,.17,[1.65,1.32,.48],5,8)
   b.cone(0,0,0,.085,.42,[1.4,.72,.27])
 })
 const mothWings=[0,1].map(n=>mesh(b=>{
   const hue=n?[.62,1.39,1.62]:[1.8,1.16,.27]
   for(const sign of [-1,1]){
     const a=[0,0,0], tip=[sign*.32,.04,-.18], bottom=[sign*.20,.01,.175]
     b.tri(a,tip,[sign*.29,.05,.045],hue)
     b.tri(a,[sign*.29,.05,.045],bottom,n?'#51b7e8':'#dd7721')
     b.tri(a,[sign*.17,.08,.22],bottom,hue)
     b.sphere(sign*.22,.055,-.03,.035,'#fff6e2',3,4)
   }
   b.sphere(0,0,0,.065,[1.5,1.35,.93],4,6)
 }))
 const glitter=mesh(b=>{
   b.cone(0,0,0,.044,.124,[1.55,1.34,.64],4)
   b.cone(0,-.12,0,.002,.12,[1.44,.78,.23],4,.044)
 })
 const fish=mesh(b=>{
   for(const k of [-1,1]){
     b.tri([-.29,0,0],[.08,.1,0],[.22,0,k*.04],[.59,1.46,1.35])
     b.tri([-.29,0,0],[.08,-.09,0],[.22,0,k*.04],'#3c8fbc')
   }
   b.tri([-.34,.12,0],[-.34,-.12,0],[-.18,0,0],'#49c7be')
 })
 const ripple=mesh(b=>ring(b,0,0,0,.95,.055,[.61,1.23,1.22]))
 let fxTime=-100,fxKind=''
 const flock=mesh(b=>{
   const r=random(28)
   for(let i=0;i<9;i++){
     const x=r()*8,y=r()*2.6,z=r()*4
     for(const k of [-1,1])b.tri([x,y,z],[x+.43*k,y+.13,z-.16],[x+.1*k,y+.018,z+.16],'#18253d',[0,1,0])
   }
 })
 // Poses are shared across players and reused across frames. Evict only
 // objects that aren't referenced by the current render pass.
 const actors=new Map()
 function figure(id,pose,phase,look={},far=false){
   const count=far?(pose==='idle'?1:3):pose==='walk'?12:pose==='idle'?5:8
   const idx=Math.floor(phase*count)%count,key=[id,pose,idx,look.hero,look.hair,look.skin,look.job,count].join('.')
   let m=actors.get(key)
   if(!m){
     const phi=idx*2*PI/count
     m=mesh(b=>{
       if(typeof id==='number')actor(b,id,phi,pose,false,look.hero,look.skin,look.hair,look.job)
       else if(id==='orra')actor(b,4,phi,pose,true)
       else if(['shop','craft','bounty','sage','scout','tide'].includes(id))npc(b,id==='craft'?'forge':id,phi)
       else if(id==='stag')stag(b,phi,pose==='windup')
       else beast(b,id,phi,pose==='windup')
     })
   }else actors.delete(key)
   m.used=frameCount;actors.set(key,m)
   if(actors.size>128){
     const [first,old]=actors.entries().next().value
     if(old.used!==frameCount){gl.deleteBuffer(old.buffer);gl.deleteVertexArray(old.vao);actors.delete(first)}
   }
   return m
 }
 const draw=m=>{gl.bindVertexArray(m.vao);gl.drawArrays(gl.TRIANGLES,0,m.size)}
 const sunlight=target(2048,2048,true), movingLight=target(1024,1024,true)
 const lakeview=target(480,272)
 let cache, cacheKey, still=0, previous
 let lockLift=0,manualPitch=false
 let warm=0,warmed='',pickRay=null
 let view=unit,cam=[0,0,0],angle=0,pitch=.24,distance=6.4,scene,last=0,frameCount=0
 const visual=new Map(),critters=new Map()
 let width=0,height=0,budget=1,slow=0,quality='auto',cachedZone='',sx=0,sz=0,light
 function render(snapshot,t,look={},goal=null,lockedId=null,waypoint=null){
   const dt=min(.15,max(0,t-last));last=t
   const splash=!snapshot,me=snapshot?.self,zone=splash?'stage':me.zone,cave=['mine','caldera','astral','heart'].includes(zone)
   const waterZone=zone==='field'||zone==='coast'
   populate(zone)
   const switchZone=zone!==cachedZone
   if(switchZone){visual.clear();critters.clear();lockLift=0}
   if(quality==='auto'&&frameCount>3&&dt){
     if(dt>.075&&slow>=4){budget=.6;slow=0}
     slow=dt>.029?min(20,slow+2):max(-160,slow-(dt<.019?1:0))
     if(slow>=20){budget=max(.60,budget-.14);slow=0}
     if(slow<=-160){budget=min(1,budget+.07);slow=0}
   }
   const high=quality==='ultra',low=quality==='eco'||budget<.78
   const limit=high?3750000:quality==='eco'?394000:1650000
   const factor=min(high?2:1.25,globalThis.devicePixelRatio||1,Math.sqrt(limit/(canvas.clientWidth*canvas.clientHeight)))*(splash?1:budget)
   width=max(2,Math.round(canvas.clientWidth*factor));height=max(2,Math.round(canvas.clientHeight*factor))
   if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height}
   const finish=high||(!low&&budget>.91)
   if(scene&&(!finish||scene.w!==width||scene.h!==height)){scene.release();scene=null}
   if(finish&&!scene)scene=target(width,height,false,true)
   const hero=me||{x:0,y:0},aspect=width/height
   const ground=(x,y)=>splash?0:heightAt(x,y,zone)
   const hh=ground(hero.x,hero.y)
   let aim,fov=splash?.82:.98
   if(splash){
     const compact=canvas.clientWidth<=760
     cam=[0,1.85,compact?9.3:Math.max(5.4,5.33/aspect)]
     aim=[0,1.23,0]
   }else{
     // Lift the view gently to show telegraphs when a target is chosen.
     // Once the player sets pitch by hand, preserve it until camera reset.
     const raised=!manualPitch&&lockedId!=null&&distance>4
     const lift=raised ? 1 : 0
     lockLift=lift+(lockLift-lift)*Math.exp(-dt*9)
     if(Math.abs(lift-lockLift)<.001)lockLift=lift
     const elevation=pitch+(manualPitch?0:.19*lockLift),range=distance+.96*lockLift
     const focusHeight=hh+1.43+.715*lockLift,h=range*cos(elevation)
     cam=[hero.x+sin(angle)*h,focusHeight-.01+range*sin(elevation),hero.y+cos(angle)*h]
     cam[1]=max(cam[1],ground(cam[0],cam[2])+.65)
     aim=[hero.x,focusHeight,hero.y]
   }
   const forward=normalize(sub(aim,cam)),right=normalize(cross(forward,[0,1,0])),up=cross(right,forward)
   const half=Math.tan(fov/2)
   const proj=matPerspective(fov,aspect,.09,195)
   if(splash){
     if(canvas.clientWidth<=760)proj[9]=-.44
     else {proj[8]=.4;proj[9]=-.04}
   }
   view=mul(proj,matLook(cam,aim))
   pickRay=splash?null:{forward,right,up,half,aspect,zone,keys:me.keys}
   function visible(x,y,r,reach){
     const dx=x-cam[0],dz=y-cam[2],along=dx*forward[0]+dz*forward[2]
     return dx*dx+dz*dz<(reach+r)**2 && along> -r-3 &&
       Math.abs(dx*right[0]+dz*right[2]) < (max(0,along)+cam[1]*Math.abs(forward[1])+r)*half*aspect+r+2
   }
   const poses=[],seen=new Set(),enemies=snapshot?.enemies||[]
   const now=snapshot?.serverTime||0
   for(const p of snapshot?.players||[]){
     const local=p.id===me.id
     if(!local&&!visible(p.x,p.y,2,36))continue
     seen.add(p.id)
     let q=visual.get(p.id)
     if(!q||hypot(p.x-q.x,p.y-q.y)>3){
       q={x:p.x,y:p.y,angle:PI,dest:PI,cast:0,step:0}
       visual.set(p.id,q)
     }
     const dx=p.x-q.x,dz=p.y-q.y,k=local?1:1-Math.exp(-dt*15)
     q.x+=dx*k;q.y+=dz*k
     if(local&&Number.isFinite(p.heading))q.dest=p.heading
     else if(!local&&hypot(dx,dz)>.004)q.dest=atan2(dx,dz)
     if(p.state==='attack'){
       if(q.state!=='attack'||q.effectAt!==p.castFx?.at)q.cast=t
       q.effectAt=p.castFx?.at
       q.target=p.targetPlayerId?snapshot.players.find(v=>v.id===p.targetPlayerId):enemies.find(e=>e.id===p.targetId)
       if(q.target)q.dest=atan2(q.target.x-q.x,q.target.y-q.y)
     }
     q.state=p.state;q.angle+=atan2(sin(q.dest-q.angle),cos(q.dest-q.angle))*min(1,dt*17)
     q.step+=hypot(dx*k,dz*k)*.44
     const phase=p.state==='walk'?q.step%1:p.state==='attack'?min(.99,(t-q.cast)*3):p.state==='wave'?t*1.65%1:t*.3%1
     const jump=p.jumpAt?sin(PI*min(1,max(0,(now-p.jumpAt)/700)))*1.21:0
     const a=model(q.x,ground(q.x,q.y)+.035+jump,q.y,q.angle,1.075)
     poses.push({q,p,shadow:.87-jump*.14,lock:lockedId===p.id&&p.pvp&&!local ? .91 : 0,m:figure(p.palette,p.state,phase,p,!local&&(low||hypot(p.x-hero.x,p.y-hero.y)>10||snapshot.players.length>5)),a})
   }
   for(const id of visual.keys())if(!seen.has(id))visual.delete(id)
   if(splash)poses.push({shadow:1.02,m:figure(look.palette||0,'idle',t*.31%1,look),a:model(0,.04,0,(look.yaw||0)+.12*sin(t*.58),1.09)})
   if(!splash)for(const {id,x,y,zone:place} of points){
     if(zone!==place||!['orra','bounty','shop','craft','tide','scout','sage'].includes(id)||!visible(x,y,1.6,29))continue
     const yaw=id==='orra'?.33:x>0?-1.15:1.21
     poses.push({shadow:.8,m:figure(id,'idle',t*.32%1),a:model(x,ground(x,y)+.03,y,yaw,1.055)})
   }
   for(const e of enemies){
     if(!e.alive||!visible(e.x,e.y,e.boss?5:2,e.boss?51:28))continue
     let q=critters.get(e.id)||{x:e.x,y:e.y,turn:.38}
     const k=1-Math.exp(-dt*16)
     q.x+=(e.x-q.x)*k;q.y+=(e.y-q.y)*k
     const range=hypot(hero.x-q.x,hero.y-q.y)
     const yaw=range<11?atan2(hero.x-q.x,hero.y-q.y):.42+sin(t*.56)*.17
     q.turn+=atan2(sin(yaw-q.turn),cos(yaw-q.turn))*min(1,dt*6)
     critters.set(e.id,q)
     const m=figure(e.kind,e.windupAt?'windup':'idle',t*(e.boss?.44:1.21)%1)
     poses.push({m,shadow:e.boss?1.98:.73,lock:e.id===lockedId?(e.boss?1.82:.96):0,a:model(q.x,ground(q.x,q.y)+.045,q.y,q.turn,e.boss?1.09:1.105)})
   }
   gl.enable(gl.DEPTH_TEST)
   if(switchZone||hypot(hero.x-sx,hero.y-sz)>16){
     sx=hero.x;sz=hero.y;cachedZone=zone
     light=mul(sunCam,translate(-sx,-hh,-sz))
     bind(sunlight);gl.useProgram(depth.p);mat(depth.vp,light)
     for(const m of world)if(!['far','grass','pads'].includes(m.type)&&hypot(m.x-sx,m.z-sz)<55+m.radius)draw(m)
   }
   if(!low&&!splash){
     bind(movingLight);gl.useProgram(depth.p)
     for(const {m,a} of poses){mat(depth.vp,mul(light,a));draw(m)}
   }
   function blocked(m){
     if(!m.radius||splash||!['world','roof'].includes(m.type))return false
     const dx=cam[0]-hero.x,dz=cam[2]-hero.y
     const f=((m.x-hero.x)*dx+(m.z-hero.y)*dz)/(dx*dx+dz*dz)
     return f>0&&f<1.35&&hypot(hero.x+min(1,f)*dx-m.x,hero.y+min(1,f)*dz-m.z)<m.radius+.38
   }
   const reflectWater=waterZone&&high&&hero.x<5
   const [[sourceA,hueA],[sourceB,hueB]]=fx.lightSources(zone,hero.x,hero.y,ground,now,me)
   // When standing still on a tight GPU budget, reuse both the colors and
   // depth of the terrain. Creatures, effects, water and the HUD still animate.
   const key=low&&!splash?[zone,width,height,hero.x.toFixed(3),hero.y.toFixed(3),angle,pitch,lockLift,distance,snapshot.bell,sourceA,sourceB].join('/'):''
   still=key&&key===previous?still+1:0;previous=key
   const stationary=still>=2
   if(cache&&(!low||cache.w!==width||cache.h!==height)){cache.release();cache=null;cacheKey=''}
   if(stationary&&!cache)cache=target(width,height,false,true)
   const baking=stationary&&cacheKey!==key
   if(!stationary)cacheKey=''
   let visibleWorld
   if(!stationary||baking){
     visibleWorld=world.filter(m=>m.type==='far'||(!blocked(m)&&visible(m.x,m.z,m.radius||6,
       m.type==='grass'?(low?11:high?32:16):(low?34:high?77:splash?62:43))))
     const depthKey=m=>m.type==='far'?1e6:(m.x-cam[0])**2+(m.z-cam[2])**2
     visibleWorld.sort((a,b)=>depthKey(a)-depthKey(b))
   }
   function pass(reflect){
     bind(reflect?lakeview:baking?cache:scene)
     // Fill only the uncovered sky pixels after opaque geometry.
     function backdrop(){
     gl.useProgram(air.p)
     const flip=v=>reflect?[v[0],-v[1],v[2]]:v
     val(air.look,flip(forward));val(air.right,flip(scale(right,half*aspect)));val(air.up,flip(scale(up,half)))
     gl.uniform1f(air.stage,+splash);gl.uniform1f(air.cave,+cave);gl.uniform1f(air.time,t);val(air.sun,sun);gl.bindVertexArray(null);gl.drawArrays(gl.TRIANGLES,0,3)
     }
     gl.enable(gl.DEPTH_TEST);gl.useProgram(lit.p)
     mat(lit.vp,reflect?mul(view,mirror):view);mat(lit.light,light)
     val(lit.eye,reflect?[cam[0],-cam[1]-.36,cam[2]]:cam);val(lit.sun,sun);val(lit.focus,splash||reflect?[0,-100,0]:[hero.x,hh+1.38,hero.y]);gl.uniform1f(lit.time,t)
     gl.uniform1f(lit.stage,+splash)
     val(lit.sourceA,sourceA);val(lit.sourceB,sourceB);val(lit.hueA,hueA);val(lit.hueB,hueB)
     val(lit.ambientTint,C(ZONES[zone]?.color||'#796fff'))
     gl.uniform1f(lit.lit,snapshot?.bell?1:0);gl.uniform1f(lit.detail,low?0:high?1:.5);gl.uniform1f(lit.cave,+cave)
     texture(1,sunlight.tex);gl.uniform1i(lit.shade,1)
     texture(2,movingLight.tex);gl.uniform1i(lit.movingShade,2)
     function show(mesh,m=unit,material=0){mat(lit.model,m);gl.uniform1i(lit.mat,material);draw(mesh)}
     if(!stationary||baking)for(const m of visibleWorld){
       if(reflect&&(m.type==='grass'||m.type==='pads'))continue
       show(m,unit,m.type==='grass'?1:0)
     }
     if(stationary){
       if(baking){backdrop();cacheKey=key;bind(scene)}
       gl.useProgram(reuse.p);gl.bindVertexArray(null)
       texture(0,cache.tex);texture(3,cache.zbuf)
       gl.uniform1i(reuse.picture,0);gl.uniform1i(reuse.distanceMap,3);gl.drawArrays(gl.TRIANGLES,0,3)
       gl.useProgram(lit.p)
     }
     if(waterZone){
       show(flock,translate((t*.93%47)-33,11+sin(t*.4),-17),4)
       if(snapshot?.bell&&zone==='field')show(aura,translate(-5,14.6,-6))
     }
     if(reflect){backdrop();return}
     // Project each footfall onto the local tangent plane, including slopes.
     // These small alpha decals also work on Eco, where the moving shadow pass is off.
     gl.enable(gl.BLEND);gl.depthMask(false);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA)
     for(const {a,shadow,lock} of poses){
       const x=a[12],z=a[14],height=ground(x,z)
       if(!lock&&hypot(x-hero.x,z-hero.y)>24)continue
       const slopeX=ground(x+.5,z)-ground(x-.5,z),slopeZ=ground(x,z+.5)-ground(x,z-.5)
       const plane=(s,yaw,offset)=>{
         const m=model(x,height+offset,z,yaw,s)
         m[1]=m[0]*slopeX+m[2]*slopeZ
         m[9]=m[8]*slopeX+m[10]*slopeZ
         return m
       }
       show(contact,plane(shadow,0,.029),16)
       if(lock)show(lockHalo,plane(lock*(1+.032*sin(t*4)),t*.32,.083),7)
     }
     gl.disable(gl.BLEND);gl.depthMask(true)
     if(waypoint&&me&&Number.isFinite(waypoint.x)&&Number.isFinite(waypoint.y)){
       const {x,y}=waypoint,h=ground(x,y)
       const mark=model(x,h+.061,y,0,.95+.11*sin(t*5.5))
       mark[1]=mark[0]*(ground(x+.5,y)-ground(x-.5,y))
       mark[9]=mark[10]*(ground(x,y+.5)-ground(x,y-.5))
       show(destination,mark,7)
       show(beacon,model(x,h+.4+.065*sin(t*5.5),y,t*2.65),7)
     }
     show(pollen,translate(Math.round(hero.x/16)*16,hh,Math.round(hero.y/16)*16),6)
     for(const e of enemies)if(e.alive&&e.windupAt){
       const k=min(1,max(.04,1-(e.windupAt-now)/1500)),h=ground(e.x,e.y)
       show(halo,model(e.x,h+.14,e.y,0,e.range/4.41),7)
       show(inner,model(e.x,h+.15,e.y,0,e.range*k),7)
     }
     for(const {q,m,a,p} of poses){
       show(m,a,p?.id===me?.id||splash?5:8)
       if(!q)continue
       if(p.companion){
         const orb=model(q.x+.93*cos(t*1.6),a[13]+1.61+.19*sin(t*3.2),q.y+.91*sin(t*1.6),-t*1.6)
         orb[0]*=.73+.26*sin(t*23);orb[2]*=.73+.26*sin(t*23)
         show(mothWings[p.companion-1],orb,5)
       }
       if(p.gear)show(glitter,model(q.x-.34*sin(q.angle),a[13]+1.18,q.y-.34*cos(q.angle),t,.84+p.gear*.23),7)
       if(q.state==='attack'&&q.target&&!(p.castFx?.slot>=0&&now-p.castFx.at<350)){
         for(let i=0;i<5;i++){
           const f=min(1,max(0,(t-q.cast)*3.55-i*.051))
           const x=q.x+(q.target.x-q.x)*f,z=q.y+(q.target.y-q.y)*f
           val(lit.tintFx,C(CLASSES[p.job]?.color||'#ffd670'))
           show(magic,model(x,ground(x,z)+1.21+.76*sin(f*PI),z,t,1-i*.19),9)
         }
       }
     }
     if(me&&me.spellAt>now+4250)show(ripple,model(hero.x,hh+.2,hero.y,t,7*(1-(me.spellAt-now-4250)/750)),7)
     const leap=t%4.2
     if(zone==='field'&&leap<1.4){
       const u=min(1,leap/.9)
       if(u<1)show(fish,model(-15.9+u*1.36,-.23+sin(u*PI)*.96,3.88,.05))
       if(leap>.87)show(ripple,model(-14.54,-.155,3.88,0,(leap-.87)*1.15))
     }
     if(me&&t-fxTime<1.25){
       const u=(t-fxTime)/1.25
       for(let i=0;i<20;i++){
         let phase=u*3.1+i*2.4,r=.5+.47*sin(u*3.14)+.15*cos(i)
         show(glitter,model(hero.x+r*cos(phase),hh+.24+u*2.61+.38*sin(i),hero.y+r*sin(phase),phase,(1-u)*1.3))
       }
       if(fxKind==='fish')show(fish,model(hero.x,hh+.48+2.1*sin(PI*u),hero.y,6*u,1.6))
     }
     if(waterZone){
       gl.useProgram(water.p);mat(water.vp,view);mat(water.model,unit)
       gl.uniform1i(water.mat,0);val(water.sun,sun);val(water.eye,cam)
       gl.uniform1f(water.time,t);gl.uniform2f(water.size,width,height);gl.uniform1f(water.reflectMix,+reflectWater)
       texture(0,lakeview.tex);gl.uniform1i(water.reflection,0);draw(lake)
     }
     if(!stationary)backdrop()
     gl.useProgram(lit.p)
     const blend=mode=>{
       if(mode){gl.enable(gl.BLEND);gl.depthMask(false);gl.blendFunc(gl.SRC_ALPHA,mode===1?gl.ONE_MINUS_SRC_ALPHA:gl.ONE)}
       else {gl.disable(gl.BLEND);gl.depthMask(true)}
     }
     fx.render({show,blend,look,tint:c=>val(lit.tintFx,c),ground,t,now,me,players:snapshot?.players||[],zone,low,visible,cam,goal,right,up})
   }
   if(reflectWater&&(switchZone||frameCount%(splash?7:3)===0))pass(true)
   pass(false);frameCount++
   if(splash&&frameCount>1)warmTown(performance.now()+3)
   // Upload a single pose per idle frame. The preview can prime the same
   // appearance before entering the world, without delaying the first frame.
   const skin=me||look,signature=[skin.palette,skin.job,skin.skin,skin.hair,skin.hero].join('.')
   if(warmed!==signature){warm=0;warmed=signature}
   if((splash||me.state==='idle')&&warm<25&&frameCount%2===0){
     const pose=warm<5?'idle':warm<17?'walk':'attack'
     const phase=warm<5?warm/5:warm<17?(warm-5)/12:(warm-17)/8
     figure(skin.palette||0,pose,phase+.001,skin)
     warm++
   }
   if(scene){
     bind(null);gl.disable(gl.DEPTH_TEST)
     gl.useProgram(post.p);gl.bindVertexArray(null);texture(0,scene.tex)
     texture(3,scene.zbuf)
     gl.uniform1i(post.distanceMap,3);gl.uniform1f(post.ambient,high?1:0)
     gl.uniform1i(post.picture,0);gl.drawArrays(gl.TRIANGLES,0,3)
   }
 }
 function project(x,y,z){
   const m=view,w=m[3]*x+m[7]*y+m[11]*z+m[15]
   if(w<.3)return null
   return [((m[0]*x+m[4]*y+m[8]*z+m[12])/w+1)*.5*canvas.clientWidth,
     (1-(m[1]*x+m[5]*y+m[9]*z+m[13])/w)*.5*canvas.clientHeight]
 }
 // Presentation-only raycast used by mouse steering. The browser sends
 // movement inputs, and the realm validates the actual swept path.
 function groundPick(clientX,clientY){
   if(!pickRay||!Number.isFinite(clientX)||!Number.isFinite(clientY))return null
   const rect=canvas.getBoundingClientRect()
   if(rect.width<=0||rect.height<=0)return null
   const {forward,right,up,half,aspect,zone,keys}=pickRay
   const u=2*(clientX-rect.left)/rect.width-1,v=1-2*(clientY-rect.top)/rect.height
   if(Math.abs(u)>1||Math.abs(v)>1)return null
   const [dx,dy,dz]=normalize(forward.map((f,i)=>f+half*(u*aspect*right[i]+v*up[i])))
   const above=d=>cam[1]+dy*d-heightAt(cam[0]+dx*d,cam[2]+dz*d,zone)>0
   for(let d=.25;d<=85;d+=.25){
     if(above(d))continue
     let lo=d-.25,hi=d
     for(let i=0;i<10;i++){
       const mid=(lo+hi)/2
       if(above(mid))lo=mid
       else hi=mid
     }
     const x=cam[0]+dx*hi,y=cam[2]+dz*hi
     return walkable(x,y,zone)&&passGate(x,y,zone,keys)?{x,y}:null
   }
   return null
 }
 return {render,project,groundPick,reward(kind,t){fxTime=t;fxKind=kind},setQuality(v){quality=v;budget=1;slow=0},
   get yaw(){return angle},
   orbit(dx,dy){
     angle-=dx*.006
     if(dy){
       pitch=min(1.23,max(.07,pitch+(manualPitch?0:.19*lockLift)+dy*.005))
       manualPitch=true
     }
   },
   zoom(by){distance=min(13,max(3.15,distance+by))},
   reset(){angle=0;pitch=.24;distance=6.4;manualPitch=false;lockLift=0}}
}
