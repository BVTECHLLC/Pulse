import {createLookout} from './lookout.js'
import * as extras from './realms.js'
import {createRadiance} from './radiance.js'
import {ZONES,passGate} from './luminaConfig.js'
import {CLASSES} from './classes.js'
import {builder,C,translate,matLook,matPerspective,mul,normalize,cross,sub,model,random,ring} from './geometry.js'
import {beast} from './beasts.js'
import {points} from './points.js'
import {heightAt,walkable} from './atlas.js'
import {mineLandscape} from './land.js'
import {districtPainter,postWalk} from './districtArt.js'
import {sites} from './tides.js'
import {actor,stag,npc,islandResident,gardenBed,nestHen} from './actors.js'
import {worldMaps as islands,villagers,beds,trailheads} from './archipelago.js'
import {farmCrops,farmSeason,farmWeather} from './hearth.js'
import {winterBatches,snowTracks} from './winter.js'
import {harbor} from './harbor.js'
import {islandBatches,islandDetails,tideCutter,voyage} from './isles.js'
import {village} from './village.js'
import {landscape} from './land.js'
import * as src from './light.js'
import {createGallery} from './gallery.js'
const {cos,sin,max,min,atan2,hypot}=Math, PI=Math.PI
const scale=(a,k)=>a.map(v=>v*k)
const unit=translate(0,0,0)
const sun=normalize([.245,.293,-1]),morning=normalize([.49,.176,-1])
const releaseMesh=(gl,m)=>{gl.deleteBuffer(m.buffer);gl.deleteVertexArray(m.vao)}
const sunCam=mul(new Float32Array([1/34,0,0,0,0,1/34,0,0,0,0,-1/75,0,0,0,-1,1]),matLook(scale(normalize([.42,.65,-.68]),75),[0,0,0]))
const mirror=new Float32Array([1,0,0,0,0,-1,0,0,0,0,1,0,0,-.36,0,1])

// The tray occupies actual CSS pixels. Fit the projected corners of both
// the raised frames and the tallest plants into what remains. Keep the lens
// centred horizontally and translate the projection instead of tilting it.
const gardenX=(beds[0].x+beds.at(-1).x)/2,gardenZ=(beds[0].y+beds.at(-1).y)/2
const gardenTilt=1.116,gardenDistance=11.6
function gardenFrame(w,h,aspect,top,bottom){
 const high=top??min(70,h*.16),low=bottom??min(160,h*.33)
 const freeY=max(.15,1-(high+low+min(24,h*.033))/h)
 const freeX=1-min(.065,36/w),c=cos(gardenTilt),s=sin(gardenTilt)
 let left=0,above=0,below=0
 for(const [x,z,y] of [[3.93,2.93,0],[3.93,2.93,.23],[3.78,2.78,1.32]]){
   const near=gardenDistance-y*s-z*c,far=gardenDistance-y*s+z*c
   left=max(left,x/near)
   above=max(above,(y*c+z*s)/far)
   below=max(below,(z*s-y*c)/near)
 }
 const half=max(left/(aspect*freeX),(above+below)/(2*freeY))
 return {fov:2*Math.atan(half),shift:(high-low)/h+(above-below)/(2*half)}
}

export function createRenderer(canvas){
 const gl=canvas.getContext('webgl2',{alpha:true,antialias:false,powerPreference:'high-performance'})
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
 const lit=program(src.vert,src.fragment,'vp model light mat time eye sun shade movingShade lit detail cave focus island climate tintFx sourceA sourceB hueA hueB ambientTint')
 const depth=program(`#version 300 es
 layout(location=0) in vec3 pos; uniform mat4 vp; void main(){ gl_Position=vp*vec4(pos,1.); }`,
 `#version 300 es
 precision highp float;void main(){}`,'vp')
 const air=program(src.flatVert,src.sky,'time look right up sun cave island climate')
 const water=program(src.vert,src.water,'vp model mat time reflection sun eye size reflectMix island climate')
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
 const post=program(src.flatVert,src.finish,'picture distanceMap ambient island')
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
 const add=(make,x=0,z=0,radius=0,type='world',height=0)=>world.push({...mesh(make),x,z,radius,type,height})
 const zones=new Map(),fx=createRadiance(mesh)
 function populate(zone){
   if(world===zones.get(zone))return
   if(!zones.has(zone)){
     world=[]
     if(islands[zone]){
       islandBatches(add,zone)
       harbor(add,zone)
     }else if(zone==='field'){landscape(add);village(add)}
     else if(zone==='mine')mineLandscape(add)
     else extras.extraLandscape(zone,add)
     winterBatches(add,zone)
     zones.set(zone,world)
   }
   // Bound GPU memory during repeated sailings and expeditions. The large
   // field is retained separately once discovered.
   world=zones.get(zone)
   zones.delete(zone);zones.set(zone,world)
   if(zones.size>3){
     const obsolete=Array.from(zones.keys()).find(k=>k!=='field')
     for(const m of zones.get(obsolete))releaseMesh(gl,m)
     zones.delete(obsolete)
   }
 }
 const orchard=new Map(),cutters=new Map(),bursts=new Map()
 // Keep the traveler inside the uncovered area when a journal or store is docked.
 let dockX=0,dockY=0,lensX=0,lensY=0
 function frameDock(x,y){dockX=x;dockY=y}
 let tending=false,trayTop,trayBottom,gardenPhase=0
 function garden(on,top,bottom){
   tending=!!on
   if(tending){trayTop=top;trayBottom=bottom}
 }
 // A burst is short lived, and all active beds share one dynamic buffer.
 // The animation starts on the next drawn frame, even on slower displays.
 function gardenEffect(bed,action){
   const point=typeof bed==='number'?beds[bed]:beds.find(b=>b.id===(bed?.id??bed))
   if(point)bursts.set(point,{action,start:null})
 }
 function drawBursts(b,t){
   for(const [bed,fx] of bursts){
     if(fx.start===null)fx.start=t
     const progress=(t-fx.start)/.79
     if(progress>=1){bursts.delete(bed);continue}
     const picking=['harvest','pick','collectAll'].includes(fx.action)
     const planting=['plant','sow','till'].includes(fx.action)
     for(let j=0;j<12;j++){
       const a=j*2.4+.39*progress,f=max(0,progress*1.2-(j%5)*.05)
       if(f>=1)continue
       const arc=sin(f*PI),r=.26+.54*f+.087*sin(j)
       const x=bed.x+r*cos(a),z=bed.y+r*sin(a)
       const y=.18+(picking?.4+1.26*f:planting?.58*arc:1.26*(1-f*f))+.18*arc*sin(j)
       const size=(.056+.025*sin(5*j))*(1-f*f)
       const col=picking?[1.58,1.17,.27]:planting?[.68,1.24,.36]:[.39,1.24,1.71]
       const tip=[x,y+size*1.8,z-size],end=[x,y-size,z+size]
       for(const k of [-1,1]){
         const side=[x+k*size,y,z]
         b.tri(tip,side,end,k>0?col:[1.33,1.23,1.09],[0,1,0])
       }
     }
   }
 }
 const chicken=mesh(nestHen)
 const precipitation=[false,true].map(snow=>mesh(b=>{
   const r=random(201)
   for(let i=0;i<575;i++){
     const x=r()*28-14,y=r()*9,z=r()*28-14,w=snow?.026:.012
     b.tri([x-w,y,z],[x+w,y,z],[x+(snow?0:.027),y+(snow?.052:.261),z-.012],snow?'#fffefa':'#aedef6',[0,1,0])
   }
 }))
 const retreat=mesh(b=>{
   b.box(0,0,0,.124,1.6,.124,'#59384a')
   b.box(0,.83,0,1.04,.39,.19,'#c27954')
   b.box(0,.866,0,1.08,.321,.202,'#1e5055')
   for(const k of [-1,1]){
     const a=[-.25,1.086,.11*k],u=[.173,1.086,.11*k],tip=[.368,1.02,.11*k]
     b.quad(a,u,[.173,.951,.11*k],[-.25,.951,.11*k],'#ffdc8e',[0,.5,k])
     b.tri([.12,.896,.11*k],[.12,1.149,.11*k],tip,'#ffd887',[0,.5,k])
   }
   b.sphere(0,1.589,0,.125,[1.4,1.3,.7],5,8)
 })
 const wake=mesh(()=>{})
 const animate=(m,make)=>{
   const b=builder();make(b)
   m.size=b.data.length/9
   if(!m.size)return
   gl.bindBuffer(gl.ARRAY_BUFFER,m.buffer)
   gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(b.data),gl.STREAM_DRAW)
 }
 const footsteps=snowTracks(mesh,animate)
 const lake=mesh(b=>b.quad([-280,-.18,280],[280,-.18,280],[280,-.18,-280],[-280,-.18,-280],'#ffffff',[0,1,0]))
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
 const trailModels=new Map()
 function trailMesh(key){
   if(!trailModels.has(key))trailModels.set(key,mesh(b=>{
     if(key==='boat'){
       for(const k of [-1,1]){
         b.box(k*.69,-.22,0,.14,.65,3.1,'#19546b')
         b.box(k*.69,.43,0,.16,.08,3.1,'#ffcb73')
         b.box(0,-.24,k*1.49,1.4,.64,.14,'#24556c')
       }
       for(let j=-4;j<=4;j++)b.box(0,.13,j*.31,1.32,.14,.297,'#c78851')
       b.cone(0,.4,1.47,.092,.75,'#ffe9ad',6,.07)
       b.box(.19,.85,1.47,.38,.26,.04,'#f36553')
     }else if(key==='Cedar'||key==='stump'){
       b.cone(0,0,0,.32,key==='stump'?.36:2,'#84412c',8,.23)
       b.disc(0,.37,0,.25,'#ffca85',8)
       if(key==='Cedar')for(let j=0;j<3;j++)b.cone(0,1+j*.72,0,1.3-j*.22,1.75,['#125947','#1d8861','#73bb68'][j],9,.05)
     }else if(key==='Bell'){
       for(const k of [-1,1]){
         b.box(k*.74,0,0,.14,2.03,.15,'#943845')
         for(let i=0;i<5;i++)b.box(k*.74,i*.4,0,.146,.18,.156,'#fff5e9')
       }
       b.box(0,1.93,0,1.9,.24,.35,'#1d6550')
       b.box(0,2.17,0,1.99,.13,.39,'#eeffff')
       b.cone(0,.95,0,.57,.86,'#ffb23f',12,.24)
       b.cone(0,.89,0,.62,.2,'#ffe394',12,.52)
       b.sphere(0,.83,0,.16,[1.55,.95,.52],5,8)
       b.sphere(0,2.44,0,.19,[1.8,1.5,.6],5,8)
     }else if(key==='Shoal'){
       for(let i=0;i<8;i++)b.cone(cos(i*2.4)*1.3,.07,sin(i*2.4)*1.3,.13,.19,[.5,1.25,1.45])
     }else{
       b.cone(0,0,0,.52,.23,'#586456',8,.38)
       for(let i=-1;i<=1;i++)b.cone(.28*i,.64,.2*i,.25,1.14-.32*Math.abs(i),key==='Obsidian'?'#895bea':key==='Sunfruit'?'#ff9e22':'#f596dc')
     }
   }))
   return trailModels.get(key)
 }
 const couriers=[]
 const paintDistrict=districtPainter(mesh,figure)
 const actors=new Map()
 function figure(id,pose,phase,look={},far=false,rural=false){
   const count=far?(pose==='idle'?1:3):pose==='walk'?12:pose==='idle'?5:8
   const idx=Math.floor(phase*count)%count,key=[id,pose,idx,look.hero,look.hair,look.skin,look.job,look.weapon,look.gem,look.cat,look.race,look.face,look.pattern,look.build,look.cut,look.mark,look.iris,look.adorn,look.kit,count,rural].join('.')
   let m=actors.get(key)
   if(!m){
     const phi=idx*2*PI/count
     m=mesh(b=>{
       if(typeof id==='number')actor(b,id,phi,pose,false,look.hero,look.skin,look.hair,look.job,rural,look.weapon,look.gem,look.cat,look)
       else if(id==='iona'||id==='iona-crowned')actor(b,2,phi,pose,false,3,0,0,0,false,null,null,false,
         {clockmaker:id==='iona-crowned'?2:1,cut:2,iris:1,face:2,build:1})
       else if(rural)islandResident(b,id,phi)
       else if(id==='orra')actor(b,4,phi,pose,true)
       else if(['shop','craft','bounty','sage','scout','tide'].includes(id))npc(b,id==='craft'?'forge':id,phi)
       else if(id==='stag')stag(b,phi,pose==='windup')
       else beast(b,id,phi,pose==='windup')
     })
   }else actors.delete(key)
   m.used=frameCount;actors.set(key,m)
   if(actors.size>86){
     const [first,old]=actors.entries().next().value
     if(old.used!==frameCount){gl.deleteBuffer(old.buffer);gl.deleteVertexArray(old.vao);actors.delete(first)}
   }
   return m
 }
 const draw=m=>{gl.bindVertexArray(m.vao);gl.drawArrays(gl.TRIANGLES,0,m.size)}
 const mobileBudget=/iPhone|iPod|iPad|Android|Tesla|QtCarBrowser|automotive/i.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1)||navigator.deviceMemory<=4
 const sunSize=mobileBudget?1024:2048
 const sunlight=target(sunSize,sunSize,true), movingLight=target(1024,1024,true)
 const lakeview=target(480,272)
 let cache, cacheKey, still=0, previous
 const lens=createLookout()
 window.addEventListener('pagehide',lens.remember)
 let lockLift=0,follow=null
 let warm=0,warmed='',pickRay=null
 let view=unit,cam=[0,0,0],scene,last=0,frameCount=0
 const visual=new Map(),critters=new Map()
 let width=0,height=0,budget=1,slow=0,quality='auto',cachedZone='',cachedFrost=false,sx=0,sz=0,light
 const gallery=createGallery(gl,canvas,program,mesh,draw,figure,mobileBudget)
 function render(snapshot,t,look={},goal=null,lockedId=null,waypoint=null){
   const dt=min(.15,max(0,t-last));last=t
   if(!snapshot){
     pickRay=null;gallery(look,t,dt,quality);frameCount++
     return
   }
   const me=snapshot.self,zone=me.zone,cave=['mine','caldera','astral','heart'].includes(zone)
   const island=!!islands[zone],waterZone=island||zone==='field'||zone==='coast'
   const farm=me?.farm,weather=island&&farm?farmWeather(farm):'Sunny'
   const climate=[island&&farm?['Spring','Summer','Autumn','Winter'].indexOf(farmSeason(farm)):0,
     ['Sunny','Mist','Rain','Snow'].indexOf(weather),farm?.chapter>=10?1:0]
   // Frost keeps its snow year-round. Elsewhere let the farm clock
   // drive the terrain, tracks, precipitation and sky together.
   if(zone==='frost')climate[0]=3
   const frozen=climate[0]===3||weather==='Snow'
   if(snapshot?.town?.until)climate[2]=-1
   const keylight=island?morning:sun
   const sailing=island?min(1,max(0,snapshot?.sailing||0)):0
   const [bx,by,bz,bearing]=island?voyage(zone,t,sailing):[0,0,0,0]
   const deck=model(bx,by,bz,bearing)
   populate(zone)
   const switchZone=zone!==cachedZone
   if(switchZone){visual.clear();critters.clear();lockLift=0;follow=null}
   if(quality==='auto'&&frameCount>3&&dt){
     const floor=mobileBudget?.64:.72
     if(dt>.075&&slow>=4){budget=floor;slow=0}
     slow=dt>.029?min(20,slow+2):max(-160,slow-(dt<.019?1:0))
     if(slow>=20){budget=max(floor,budget-.14);slow=0}
     if(slow<=-160){budget=min(1,budget+.07);slow=0}
   }
   const high=quality==='ultra',low=quality==='eco'||budget<.78||mobileBudget&&!high
   const limit=high?3750000:quality==='eco'?530000:mobileBudget?780000:1900000
   const factor=min(high?2:1.25,globalThis.devicePixelRatio||1,Math.sqrt(limit/(canvas.clientWidth*canvas.clientHeight)))*budget
   width=max(2,Math.round(canvas.clientWidth*factor));height=max(2,Math.round(canvas.clientHeight*factor))
   if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height}
   const finish=high||(!low&&budget>.91)
   if(scene&&(!finish||scene.w!==width||scene.h!==height)){scene.release();scene=null}
   if(finish&&!scene)scene=target(width,height,false,true)
   const hero=me,aspect=width/height
   if(zone!=='harbor'||sailing){gardenPhase=0;tending=false;bursts.clear()}
   gardenPhase=min(1,max(0,gardenPhase+(tending?1:-1)*dt*3.2))
   const blendGarden=gardenPhase*gardenPhase*(3-2*gardenPhase),framed=blendGarden===1
   let shiftY=0
   const ground=(x,y)=>island?0:heightAt(x,y,zone)
   const hh=ground(hero.x,hero.y)
   const angle=lens.yaw
   let aim,fov=island?.855:.94,hideLocal=false
   if(sailing){
     const az=.79+.66*sailing+bearing*.5,r=max(11.2,8.74/aspect)
     cam=[bx+r*sin(az),3.55+1.68*sin(PI*sailing),bz+r*cos(az)]
     aim=[bx+.52*sin(bearing),1.54,bz+.52*cos(bearing)]
     follow=null
   }else{
     if(!follow||hypot(hero.x-follow.x,hero.y-follow.y)>3)follow={x:hero.x,y:hero.y}
     const alpha=1-Math.exp(-dt*14)
     follow.x+=alpha*(hero.x-follow.x);follow.y+=alpha*(hero.y-follow.y)
     if(hypot(hero.x-follow.x,hero.y-follow.y)<.002){follow.x=hero.x;follow.y=hero.y}
     const raised=!lens.manual&&lockedId!=null
     const lift=raised ? 1 : 0
     lockLift=lift+(lockLift-lift)*Math.exp(-dt*9)
     if(Math.abs(lift-lockLift)<.001)lockLift=lift
     let elevation=.58+.115*lockLift,range=10.4*(island?1+.25*max(0,1-aspect):1)+.96*lockLift,az=angle
     lens.follow(angle,elevation,10.4+.96*lockLift)
     aim=[follow.x,hh+1.14+.69*lockLift,follow.y]
     if(blendGarden){
       const frame=gardenFrame(max(1,canvas.clientWidth),max(1,canvas.clientHeight),aspect,trayTop,trayBottom)
       const mix=(from,to)=>from*(1-blendGarden)+to*blendGarden
       elevation=mix(elevation,gardenTilt);range=mix(range,gardenDistance)
       az=mix(atan2(sin(angle),cos(angle)),0)
       aim=[mix(aim[0],gardenX),mix(aim[1],0),mix(aim[2],gardenZ)]
       fov=mix(fov,frame.fov);shiftY=frame.shift*blendGarden
     }
     const h=range*cos(elevation)
     cam=[aim[0]+sin(az)*h,aim[1]+range*sin(elevation),aim[2]+cos(az)*h]
     cam[1]=max(cam[1],ground(cam[0],cam[2])+.65)
   }
   if(lens.manual&&!framed){
     // Tending is a temporary overhead inspection. Preserve the exact view
     // for when the tray closes, including on a controller or after a ferry.
     const boarding=sailing?mul(deck,model(0,.327,1.55,.38,.82)):null
     const jump=hero.jumpAt?sin(PI*min(1,max(0,((snapshot.serverTime||0)-hero.jumpAt)/700)))*1.21:0
     const height=1.42+(boarding?0:island&&hero.ride?.89:island&&hero.skiff?.26:jump)
     const pose=boarding?lens.frame(boarding[12],boarding[13],boarding[14],height,aspect,dt):
       lens.frame(follow.x,hh,follow.y,height,aspect,dt,ground)
     hideLocal=pose.hide&&blendGarden<.2
     // During the short garden transition, interpolate the orientation
     // explicitly so opposite directions cannot collapse the view basis.
     const blend=(from,to)=>from*(1-blendGarden)+to*blendGarden
     if(blendGarden){
       const tilt=blend(lens.pitch,gardenTilt),az=blend(angle,0)
       cam=pose.eye.map((v,i)=>blend(v,cam[i]))
       aim=[cam[0]-sin(az)*cos(tilt),cam[1]-sin(tilt),cam[2]-cos(az)*cos(tilt)]
     }else{cam=pose.eye;aim=pose.aim}
     fov=blend(pose.fov*PI/180,fov)
   }
   const forward=normalize(sub(aim,cam)),right=normalize(cross(forward,[0,1,0])),up=cross(right,forward)
   const half=Math.tan(fov/2)
   const proj=matPerspective(fov,aspect,.09,195)
   const adjust=(old,to)=>Math.abs(old-to)<.001?to:to+(old-to)*Math.exp(-dt*16)
   const docked=island&&!sailing&&!tending
   lensX=adjust(lensX,docked?dockX:0)
   lensY=adjust(lensY,docked?dockY:0)
   proj[8]=lensX
   proj[9]=shiftY+lensY
   view=mul(proj,matLook(cam,aim))
   pickRay=sailing?null:{forward,right,up,half,aspect,zone,keys:me.keys,pan:proj[8],shift:proj[9]}
   function visible(x,y,r,reach){
     const dx=x-cam[0],dz=y-cam[2],along=dx*forward[0]+dz*forward[2]
     return dx*dx+dz*dz<(reach+r)**2 && along> -r-3 &&
       Math.abs(dx*right[0]+dz*right[2]) < (max(0,along)+cam[1]*Math.abs(forward[1])+r)*half*aspect+r+2
   }
   const poses=[],seen=new Set(),enemies=snapshot?.enemies||[]
   let escort
   const now=snapshot?.serverTime||0
   for(const p of snapshot?.players||[]){
     const local=p.id===me.id
     // The tending camera inspects the soil. Keep players and companions
     // standing in the patch from covering any tappable plots.
     if(blendGarden>.74&&Math.abs(p.x-gardenX)<4.64&&Math.abs(p.y-gardenZ)<4.32)continue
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
     const aboard=local&&sailing
     const ride=island&&!aboard&&p.ride,skiff=island&&!aboard&&p.skiff
     const bob=skiff?.055*sin(t*2.7):0
     if(ride)poses.push({m:figure('stag','walk',phase,{},true),a:model(q.x,0,q.y,q.angle,ride==='Moon elk'?.67:.58),shadow:1})
     if(skiff)poses.push({m:trailMesh('boat'),a:model(q.x,bob,q.y,q.angle),shadow:0})
     const a=aboard?mul(deck,model(0,.327,1.55,.38,.82)):model(q.x,ground(q.x,q.y)+.057+jump+(ride?.89:skiff?.26+bob:0),q.y,q.angle+(p.voice==='Dance'?t*5:0),.836)
     poses.push({q,p,shadow:aboard?0:.66-jump*.14,lock:lockedId===p.id&&p.pvp&&!local ? .91 : 0,
       m:figure(p.palette,ride||skiff?'idle':p.state,phase,p,!local&&(low||hypot(p.x-hero.x,p.y-hero.y)>10||snapshot.players.length>5),island),a})
   }
   // The escort is cosmetic here. Only the realm chooses a target and
   // applies a hit. The caster keeps her own slot alongside the pet moth.
   if(me.iona&&visual.has(me.id)&&!framed&&blendGarden<.2&&zone!=='arena'){
     const q=visual.get(me.id),cast=me.iona.cast,side=cos(q.angle),front=sin(q.angle)
     let x=q.x,y=q.y
     const clear=(x,y)=>walkable(x,y,zone)&&passGate(x,y,zone,me.keys)
     const skiff=me.skiff&&!sailing
     if(!skiff&&!sailing)for(const [d,h] of [[1.28,-.73],[-1.28,-.73],[0,-1.4],[.74,.73],[-.74,.73]]){
       const dx=side*d+front*h,dy=-front*d+side*h
       if(!clear(q.x+dx,q.y+dy)||!clear(q.x+.5*dx,q.y+.5*dy))continue
       x+=dx;y+=dy;break
     }
     q.ax??=x;q.ay??=y
     const gap=hypot(x-q.ax,y-q.ay),ease=gap<3?1-Math.exp(-dt*10):1
     if(ease<1){
       const u=q.ax+ease*(x-q.ax),v=q.ay+ease*(y-q.ay)
       if(clear(u,v)){x=u;y=v}
     }
     q.ax=x;q.ay=y
     const aim=cast?.kind==='bolt'?atan2(cast.x-x,cast.y-y):q.angle
     const pose=sailing||skiff?'idle':cast?'attack':gap>.16?'walk':'idle'
     const phase=pose==='attack'?min(.99,max(0,(now-cast.at)/650)):t*(pose==='walk'?1.8:.28)%1
     const a=sailing?mul(deck,model(-.84,.327,.24,.21,.75)):
       skiff?model(q.x-front*1.02,.30+.055*sin(t*2.7),q.y-side*1.02,q.angle,.744):
       model(x,ground(x,y)+.057,y,aim,.794)
     poses.push({a,shadow:sailing||skiff?0:.55,m:figure(me.iona.crowned?'iona-crowned':'iona',pose,phase,{},low)})
     if(cast&&!sailing)escort={a,cast}
   }
   for(const id of visual.keys())if(!seen.has(id))visual.delete(id)
   const fixed=[],moving=[]
   couriers.length=0
   if(island&&me&&!framed&&!sailing&&!blendGarden)postWalk(zone,now,t,figure,visible,poses,couriers,me)
   if(snapshot?.town&&!sailing)paintDistrict(snapshot.town,me,now,t,low,moving,poses)
   if(island&&me&&!framed&&!sailing){
     for(const {type,x,y,id} of sites(zone)){
       if(hypot(x-me.x,y-me.y)>31)continue
       const gone=snapshot.spent?.includes(id)||type==='Bell'&&me.tasks?.tides?.bells?.includes(zone)
       if(gone&&type!=='Cedar')continue
       const m=type==='Hart'?figure('stag','idle',t*.25%1,{},true):trailMesh(gone?'stump':type)
       fixed.push({m,a:model(x,type==='Shoal'?-.13+.04*sin(t*3):0,y,type==='Hart'?sin(t*.6):t*(type==='Shoal'?.5:0),type==='Hart'?.61:1)})
     }
     const plot=me.tasks?.tides?.plot
     if(plot?.zone===zone)fixed.push({m:trailMesh(plot.crop),a:model(plot.x,0,plot.y,0,now>=plot.at?1:.43)})
   }
   if(island){
     if(!framed){
       if(!cutters.has(zone))cutters.set(zone,mesh(b=>tideCutter(b,zone)))
       moving.push({m:cutters.get(zone),a:deck})
     }
     if(!framed||bursts.size){
       animate(wake,b=>{
         if(!framed)islandDetails(b,zone,t,sailing,hero)
         if(bursts.size)drawBursts(b,t)
       })
       if(wake.size)moving.push({m:wake,a:unit})
     }
     if(!sailing)for(const {id,x,y,zone:place} of villagers){
       if(place!==zone||!visible(x,y,1.64,27))continue
       const yaw=hypot(hero.x-x,hero.y-y)<5?atan2(hero.x-x,hero.y-y):.105*sin(x+t*.45)
       poses.push({shadow:.63,m:figure(id,'idle',((t*.287+x)%1+1)%1,{},low||hypot(x-hero.x,y-hero.y)>10,true),a:model(x,.052,y,yaw,id==='pipkin'?.712:.803)})
     }
     if(zone==='harbor'&&farm&&!sailing){
       for(const [i,{x,y}] of beds.entries()){
         const state=farm.plots?.[i]
         if(!state||!visible(x,y,1.5,35))continue
         const signature=[state.tilled,state.water,state.crop,state.age].join('/')
         // Newly sown rows often have identical stages. Build each distinct
         // plant once and release its GPU buffer once the last copy is gone.
         let tile=orchard.get(signature)
         if(!tile){
           tile=mesh(b=>gardenBed(b,state,farmCrops[state.crop]))
           orchard.set(signature,tile)
         }
         tile.used=frameCount
         fixed.push({m:tile,a:translate(x,0,y),plot:true})
       }
       if(farm.bag?.hen)poses.push({m:chicken,a:model(-16.7+sin(t*.64),.036+.043*Math.abs(sin(t*5)),-2+1.52*cos(t*.64),atan2(.64*cos(.64*t),-.973*sin(.64*t))),shadow:.31})
     }
   }else if(zone==='field'){
     const {x,y}=trailheads.find(h=>h.id==='retreat')
     fixed.push({m:retreat,a:model(x,ground(x,y),y,-.61)})
   }
   for(const [signature,tile] of orchard)if(tile.used!==frameCount){
     releaseMesh(gl,tile);orchard.delete(signature)
   }
   for(const {id,x,y,zone:place} of points){
     if(zone!==place||!['orra','bounty','shop','craft','tide','scout','sage'].includes(id)||!visible(x,y,1.6,29))continue
     const yaw=id==='orra'?.33:x>0?-1.15:1.21
     poses.push({shadow:.8,m:figure(id,'idle',t*.32%1),a:model(x,ground(x,y)+.03,y,yaw,.867)})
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
   const dormant=frozen?'orchard':'winter'
   if(switchZone||cachedFrost!==frozen||hypot(hero.x-sx,hero.y-sz)>16){
     cachedFrost=frozen
     sx=hero.x;sz=hero.y;cachedZone=zone
     light=mul(sunCam,translate(-sx,-hh,-sz))
     bind(sunlight);gl.useProgram(depth.p);mat(depth.vp,light)
     for(const m of world)if(m.type!==dormant&&!['far','grass','pads','windmill'].includes(m.type)&&hypot(m.x-sx,m.z-sz)<55+m.radius)draw(m)
   }
   for(const m of world)if(m.type==='windmill'&&!blocked({type:'roof',radius:3,x:m.x,z:m.z-2.687})&&visible(m.x,m.z,m.radius,67)){
     const a=translate(m.x,m.height,m.z),r=-t*.43
     a[0]=cos(r);a[1]=sin(r);a[4]=-a[1];a[5]=a[0]
     moving.push({m,a})
   }
   if(!low){
     bind(movingLight);gl.useProgram(depth.p)
     for(const {m,a} of [...poses,...fixed,...moving]){mat(depth.vp,mul(light,a));draw(m)}
   }
   function blocked(m){
     if(!m.radius||sailing||framed||hideLocal||!['world','roof'].includes(m.type))return false
     const dx=cam[0]-hero.x,dz=cam[2]-hero.y
     const f=((m.x-hero.x)*dx+(m.z-hero.y)*dz)/max(.0001,dx*dx+dz*dz)
     return f>0&&f<1.35&&hypot(hero.x+min(1,f)*dx-m.x,hero.y+min(1,f)*dz-m.z)<m.radius+.38
   }
   const reflectWater=waterZone&&!framed&&(high||(sailing&&quality!=='eco'))&&
     (island?(sailing||hero.y>=5||Math.abs(hero.x)>islands[zone].bounds[2]-17||hero.y<islands[zone].bounds[1]+17):hero.x<5)
   const [[sourceA,hueA],[sourceB,hueB]]=fx.lightSources(zone,hero.x,hero.y,ground,now,me)
   // When standing still on a tight GPU budget, reuse both the colors and
   // depth of the terrain. Creatures, effects, water and the HUD still animate.
   const key=low&&!sailing?[zone,width,height,follow.x.toFixed(3),follow.y.toFixed(3),...cam,angle,lens.pitch,lockLift,lens.zoom,gardenPhase,proj[8],proj[9],fov,snapshot.bell,sourceA,sourceB,climate].join('/'):''
   still=key&&key===previous?still+1:0;previous=key
   const stationary=still>=2
   if(cache&&(!low||cache.w!==width||cache.h!==height)){cache.release();cache=null;cacheKey=''}
   if(stationary&&!cache)cache=target(width,height,false,true)
   const baking=stationary&&cacheKey!==key
   if(!stationary)cacheKey=''
   let visibleWorld
   if(!stationary||baking){
     visibleWorld=world.filter(m=>m.type==='far'||(m.type!==dormant&&m.type!=='windmill'&&!blocked(m)&&visible(m.x,m.z,m.radius||6,
       m.type==='grass'?(low?18:high?37:24):(low?39:high?77:50))))
     const depthKey=m=>m.type==='far'?1e6:(m.x-cam[0])**2+(m.z-cam[2])**2
     visibleWorld.sort((a,b)=>depthKey(a)-depthKey(b))
   }
   const imprints=footsteps(poses,t,ground,!frozen||cave||switchZone||sailing||framed)
   function pass(reflect){
     bind(reflect?lakeview:baking?cache:scene)
     // Fill only the uncovered sky pixels after opaque geometry.
     function backdrop(){
     gl.useProgram(air.p)
     const flip=v=>reflect?[v[0],-v[1],v[2]]:v
     const center=forward.map((v,i)=>v+proj[8]*right[i]*half*aspect+proj[9]*up[i]*half)
     val(air.look,flip(center));val(air.right,flip(scale(right,half*aspect)));val(air.up,flip(scale(up,half)))
     val(air.climate,climate);gl.uniform1f(air.island,+island);gl.uniform1f(air.cave,+cave);gl.uniform1f(air.time,t);val(air.sun,keylight);gl.bindVertexArray(null);gl.drawArrays(gl.TRIANGLES,0,3)
     }
     gl.enable(gl.DEPTH_TEST);gl.useProgram(lit.p)
     mat(lit.vp,reflect?mul(view,mirror):view);mat(lit.light,light)
     val(lit.eye,reflect?[cam[0],-cam[1]-.36,cam[2]]:cam);val(lit.sun,keylight);val(lit.focus,reflect||sailing||framed||hideLocal?[0,-100,0]:[hero.x,hh+1.01,hero.y]);gl.uniform1f(lit.time,t)
     val(lit.climate,climate);gl.uniform1f(lit.island,+island)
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
     for(const {m,a,plot} of fixed)show(m,a,plot?3:2)
     for(const {m,a} of moving)show(m,a,2)
     if(waterZone){
       show(flock,translate((t*.93%47)-33,11+sin(t*.4),-17),4)
       if(snapshot?.bell&&zone==='field')show(aura,translate(-5,14.6,-6))
     }
     if(reflect){backdrop();return}
     // Project each footfall onto the local tangent plane, including slopes.
     // These small alpha decals also work on Eco, where the moving shadow pass is off.
     gl.enable(gl.BLEND);gl.depthMask(false);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA)
     if(imprints.size)show(imprints,unit,19)
     for(const {a,shadow,lock} of poses){
       const x=a[12],z=a[14],height=ground(x,z)
       if(!shadow||!lock&&hypot(x-hero.x,z-hero.y)>24)continue
       const slopeX=ground(x+.5,z)-ground(x-.5,z),slopeZ=ground(x,z+.5)-ground(x,z-.5)
       const plane=(s,yaw,offset)=>{
         const m=model(x,height+offset,z,yaw,s)
         m[1]=m[0]*slopeX+m[2]*slopeZ
         m[9]=m[8]*slopeX+m[10]*slopeZ
         return m
       }
       show(contact,plane(shadow,0,island?.087:.029),16)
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
     if(!cave&&!framed&&(weather==='Rain'||weather==='Snow'||zone==='frost')){
       gl.enable(gl.BLEND);gl.depthMask(false)
       const snow=weather!=='Rain'
       show(precipitation[+snow],translate(Math.round(hero.x/10)*10,hh,Math.round(hero.y/10)*10),snow?18:17)
       gl.disable(gl.BLEND);gl.depthMask(true)
     }else if(cave)show(pollen,translate(Math.round(hero.x/16)*16,hh,Math.round(hero.y/16)*16),6)
     for(const e of enemies)if(e.alive&&e.windupAt){
       const k=min(1,max(.04,1-(e.windupAt-now)/1500)),h=ground(e.x,e.y)
       show(halo,model(e.x,h+.14,e.y,0,e.range/4.41),7)
       show(inner,model(e.x,h+.15,e.y,0,e.range*k),7)
     }
     if(escort){
       const {a,cast}=escort,heal=cast.kind==='heal',age=now-cast.at
       const tx=heal?me.x:cast.x,ty=heal?me.y:cast.y
       val(lit.tintFx,C(heal?'#64ffe8':'#ffd882'))
       for(let i=0;i<(low?2:5);i++){
         const f=(age-i*33)/467
         if(f<0||f>1)continue
         const x=a[12]+f*(tx-a[12]),z=a[14]+f*(ty-a[14])
         show(magic,model(x,ground(x,z)+1.21+.67*sin(f*PI),z,t,1.15-i*.19),9)
       }
       val(lit.tintFx,[1,1,1])
     }
     for(const {q,m,a,p} of poses){
       if(!hideLocal||p?.id!==me.id)show(m,a,p?.id===me?.id?5:8)
       if(!q||sailing)continue
       if(p.companion&&(!hideLocal||p.id!==me.id)){
         const orb=model(q.x+.93*cos(t*1.6),a[13]+1.34+.19*sin(t*3.2),q.y+.91*sin(t*1.6),-t*1.6)
         orb[0]*=.73+.26*sin(t*23);orb[2]*=.73+.26*sin(t*23)
         show(mothWings[p.companion-1],orb,5)
       }
       if(p.gear&&!island&&(!hideLocal||p.id!==me.id))show(glitter,model(q.x-.34*sin(q.angle),a[13]+1.18,q.y-.34*cos(q.angle),t,.84+p.gear*.23),7)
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
       gl.uniform1i(water.mat,0);val(water.sun,keylight);val(water.eye,cam);gl.uniform1f(water.island,+island);val(water.climate,climate)
       gl.uniform1f(water.time,t);gl.uniform2f(water.size,width,height);gl.uniform1f(water.reflectMix,+reflectWater)
       texture(0,lakeview.tex);gl.uniform1i(water.reflection,0);draw(lake)
     }
     if(!stationary)backdrop()
     gl.useProgram(lit.p)
     const blend=mode=>{
       if(mode){gl.enable(gl.BLEND);gl.depthMask(false);gl.blendFunc(gl.SRC_ALPHA,mode===1?gl.ONE_MINUS_SRC_ALPHA:gl.ONE)}
       else {gl.disable(gl.BLEND);gl.depthMask(true)}
     }
     if(!sailing&&!framed)fx.render({show,blend,tint:c=>val(lit.tintFx,c),ground,t,now,me,players:snapshot?.players||[],zone,low,visible,cam,goal,right,up})
   }
   if(reflectWater&&(switchZone||sailing||frameCount%3===0))pass(true)
   pass(false);frameCount++
   // Upload a single pose per idle frame. The preview can prime the same
   // appearance before entering the world, without delaying the first frame.
   const skin=me,signature=[skin.palette,skin.job,skin.skin,skin.hair,skin.hero,skin.build,skin.cut,skin.mark,skin.iris,skin.adorn,skin.kit,skin.cat,skin.race,skin.face,skin.pattern,island].join('.')
   if(warmed!==signature){warm=0;warmed=signature}
   if((me.state==='idle')&&warm<(island?17:25)&&frameCount%2===0){
     const pose=warm<5?'idle':warm<17?'walk':'attack'
     const phase=warm<5?warm/5:warm<17?(warm-5)/12:(warm-17)/8
     figure(skin.palette||0,pose,phase+.001,skin,false,island)
     warm++
   }
   if(scene){
     bind(null);gl.disable(gl.DEPTH_TEST)
     gl.useProgram(post.p);gl.bindVertexArray(null);texture(0,scene.tex)
     texture(3,scene.zbuf)
     gl.uniform1i(post.distanceMap,3);gl.uniform1f(post.ambient,high?1:0);gl.uniform1f(post.island,+island)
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
   const {forward,right,up,half,aspect,zone,keys,pan,shift}=pickRay
   const u=2*(clientX-rect.left)/rect.width-1,v=1-2*(clientY-rect.top)/rect.height
   if(Math.abs(u)>1||Math.abs(v)>1)return null
   const [dx,dy,dz]=normalize(forward.map((f,i)=>f+half*((u+pan)*aspect*right[i]+(v+shift)*up[i])))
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
 return {couriers,render,project,groundPick,frameDock,garden,gardenEffect,reward(kind,t){fxTime=t;fxKind=kind},setQuality(v){quality=v;budget=1;slow=0},
   get yaw(){return lens.yaw},
   get cameraMode(){return lens.mode},
   setCamera:lens.set,cycleCamera:lens.cycle,orbit:lens.rotate,
   zoom(by){lens.magnify(lens.zoom+by/12.55)},
   reset(){dockX=dockY=lensX=lensY=0;lockLift=0;follow=null;tending=false;gardenPhase=0;bursts.clear()}}
}
