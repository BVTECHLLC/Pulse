// Gem cuts, dimensional seals and the preview dais. All art runs in 3D.
import {model,random,ring,C} from './geometry.js'
import {NODES,GATES,GUARDIANS,PRIME,ZONES} from './luminaConfig.js'
import {CLASSES} from './classes.js'
const {cos,sin,PI,hypot,min,max}=Math,T=PI*2
function gem(b,x,y,z,h,r,lean=0,n=6){
 const p=(i,a,w=1)=>[x+cos(i*T/n)*r*w+a*lean,y+a*h,z+sin(i*T/n)*r*w]
 const tip=p(0,1,0),foot=p(0,0,0)
 for(let i=0;i<n;i++){
   const d=i%2*.1,v=[.28+d,.65+d,.98],a=p(i,.24),c=p(i+1,.24),f=p(i,.75),g=p(i+1,.75)
   b.tri(foot,c,a,[.12,.24,.72])
   b.tri(a,c,f,[.18,.44+d,.87]);b.tri(f,c,g,v)
   b.tri(f,g,tip,[.86,.99,1])
 }
}
function cluster(b){
 gem(b,0,-.2,0,2.05,.37,.16)
 gem(b,-.14,-.18,.05,1.23,.24,-.46)
 gem(b,.22,-.15,.18,1.08,.25,.43)
 gem(b,-.14,-.08,.26,.68,.16,-.18)
 gem(b,.16,-.1,.38,.57,.16,.18)
}
function tilt(x,y,z,s,roll=0){
 const a=model(x,y,z,0,s),c=cos(roll)*s,d=sin(roll)*s
 a[0]=c;a[1]=d;a[5]=0;a[6]=-s;a[8]=-d;a[9]=c;a[10]=0
 return a
}
function dial(b){
 ring(b,0,0,0,1.34,.016,[1,.91,.64],96)
 ring(b,0,0,0,1.25,.008,[1,.87,.55],96)
 ring(b,0,0,0,1.19,.003,[1,.89,.65],96)
 for(let j=0;j<48;j++){
   const h=j*T/48,c=cos(h),s=sin(h),r=j%6?.012:.046
   const p=(u,k)=>[u*c-k*s,0,u*s+k*c]
   b.tri(p(1.28,-r),p(1.28,r),p(1.31+3*r,0),[1,.96,.76])
   if(j%6===0)b.tri(p(1.28,-r),p(1.28,r),p(1.02,0),[1,.75,.3])
 }
}
// Reusable spell meshes. Each spell animates transforms and tint only, even
// when a full party casts together. Vertex green doubles as stroke opacity.
const white=[1,1,1],mist=[.44,.45,.55]
function spellBook(mesh){
 const stars=mesh(b=>{
   for(let j=0;j<6;j++){
     const a=T*j/6, x=cos(a),z=sin(a)
     const p=(r,k,h=.01)=>[x*r-z*k,h,z*r+x*k]
     b.tri(p(.58,-.035),p(1,0),p(.58,.035),white)
     b.tri(p(.58,-.035),p(.47,0),p(.58,.035),mist)
     for(const k of [-1,1])b.quad(p(.29,0),p(.63,k*.301),p(.63,k*.316),p(.26,0),white)
   }
   ring(b,0,0,0,.69,.016,white,60)
   ring(b,0,0,0,.94,.008,mist,60)
 })
 const meteor=mesh(b=>{
   for(let i=0;i<9;i++){
     const a=i*2.399963,r=i===0?0:.29+.42*(i%4)/3
     const x=cos(a)*r,z=sin(a)*r,h=(i%3)*.41
     const foot=[x,h,z],tip=[x+.29,h+2.2,z-.08]
     for(let n=0;n<4;n++){
       const p=k=>[x+.021+.025*cos(k*PI/2),h+.17,z-.008+.025*sin(k*PI/2)]
       b.tri(foot,p(n),p(n+1),white)
       b.tri(tip,p(n),p(n+1),[.7,.7,1])
     }
   }
 })
 const guards=mesh(b=>{
   for(let i=0;i<8;i++){
     const a=i*T/8,x=cos(a),z=sin(a)
     const p=(w,h,r=1)=>[x*r-z*w,h,z*r+x*w]
     for(const k of [-1,1]){
       b.tri(p(0,.28,1.04),p(.26*k,.52),p(0,.74,1.04),mist)
       b.quad(p(0,0),p(k*.29,.26),p(k*.29,.38),p(0,.09),white)
       b.quad(p(k*.29,.26),p(k*.29,.92),p(k*.25,.89),p(k*.25,.26),white)
       b.quad(p(k*.29,.92),p(0,1.11),p(0,1.02),p(k*.29,.83),white)
       b.tri(p(0,.31,1.045),p(k*.065,.53,1.02),p(0,.89,1.045),white)
     }
   }
   ring(b,0,0,0,1,.025,white,48)
 })
 const slash=mesh(b=>{
   // Double-edged crescent, tapered at both ends.
   const at=(i,w)=>{
     const u=i/24
     return [(u-.5)*2,.38*sin(u*PI)+w*sin(u*PI),-.17*sin(2*PI*u)]
   }
   for(let i=0;i<24;i++){
     b.quad(at(i,.02),at(i+1,.02),at(i+1,-.05),at(i,-.05),white,[0,0,1])
     b.quad(at(i,-.05),at(i+1,-.05),at(i+1,-.2),at(i,-.2),mist,[0,0,1])
   }
 })
 const leaves=mesh(b=>{
   for(let i=0;i<12;i++){
     const a=i*T/12,x=cos(a),z=sin(a)
     const p=(r,w,h)=>[x*r-z*w,h,z*r+x*w]
     const lo=p(.25,0,0),hi=p(i%2?.81:1,0,i%2?.8:.42),mid=p(.69,0,.28)
     for(const k of [-1,1]){
       const edge=p(.63,k*.12,.11)
       b.tri(lo,mid,edge,mist)
       b.tri(mid,hi,edge,k<0?white:[.54,.68,.52])
       b.tri(lo,hi,p(.51,k*.017,.19),white)
     }
   }
 })
 const sparks=mesh(b=>{
   for(let i=0;i<15;i++){
     const a=i*2.399963,x=cos(a),z=sin(a)
     const p=(r,w,h=0)=>[x*r-w*z,r*(i%5-2)*.41+h,z*r+w*x]
     const r=.46+i%4*.13
     b.tri(p(r-.24,0),p(r,-.046),p(r+.14,.008),white)
     b.tri(p(r-.24,0),p(r,0,.046),p(r+.14,.008),mist)
   }
 })
 const helix=mesh(b=>{
   for(let j=0;j<3;j++){
     const p=(i,h)=>{
       const a=T*(j/3+i/32),u=i/32,r=.91-.55*u
       return [r*cos(a),u*1.8+sin(PI*u)*h,r*sin(a)]
     }
     for(let i=0;i<32;i++)b.quad(p(i,0),p(i+1,0),p(i+1,.064),p(i,.064),white,[0,1,0])
   }
 })
 return {stars,meteor,guards,slash,leaves,sparks,helix}
}
function scaled(x,h,z,angle,r,y){
 const a=model(x,h,z,angle,r)
 a[5]=y
 return a
}
export function stage(add){
 add(b=>{
   b.cone(0,-1,0,1.33,.78,'#252441',48,1.92)
   b.cone(0,-.22,0,1.92,.081,'#ba8647',48,1.92)
   b.cone(0,-.14,0,1.88,.14,'#273452',48,1.86)
   b.disc(0,0,0,1.86,'#22314d',48)
   for(const r of [1.13,1.18,1.67,1.72,1.85])ring(b,0,.01,0,r,.013,r>1.7?[.2,1.22,1.64]:[1.15,.78,.38],80)
   for(let j=0;j<24;j++){
     const k=j*T/24,x=cos(k)*1.48,z=sin(k)*1.48
     b.cone(x,.01,z,.083,.024,[.77,1.31,1.52],4,.006)
   }
   for(const side of [-1,1])for(let i=0;i<5;i++){
     const x=side*(3.5+i*3.6),z=-5.4-i*.35,h=6+cos(i)*1.8
     b.cone(x,-5,z,1,h+3,'#242742',8,.73)
     for(let k=0;k<4;k++)b.cone(x,h-2+k*.14,z,.94-k*.03,.13,k===1?[1.19,.82,.46]:'#363654',8,.94-k*.03)
     b.cone(x,h-1.43,z,.71,2.9,'#253053',8,.02)
     for(let k=0;k<3;k++)b.box(x+(k-1)*.29,-3,z+.76,.045,2.93+h*.43,.04,[.35,1.09,1.38])
   }
   const r=random(4612)
   for(let i=0;i<72;i++){
     const x=r()*88-44,z=-14-r()*33,v=r()**2*10+2
     b.cone(x,-13,z,1+r()*6,8+v,'#241f49',5,.01)
     if(i%4===0)b.cone(x,v*.2,z,.03,1.9,'#443670',6,1.2)
   }
 },0,0,0,'far')
}
export function createRadiance(mesh){
 const book=spellBook(mesh)
 const group=mesh(cluster)
 const relic=mesh(b=>gem(b,0,-.52,0,1.04,.365,0,7))
 const blade=mesh(b=>gem(b,0,0,0,1.1,.125))
 const halo=mesh(dial)
 const prism=mesh(b=>{
   for(let j=0;j<16;j++){
     const p=k=>[sin(k*T/16)*1.31,cos(k*T/16)*1.44,0]
     b.tri(p(j),p(j+1),[0,0,.23],[.24,.8,1])
   }
 })
 const gleam=mesh(b=>b.quad([-1,-1,0],[1,-1,0],[1,1,0],[-1,1,0],'#ffffff',[0,0,1]))
 const glow=mesh(b=>{
   for(let j=0;j<10;j++){
     const x=cos(T*j/10)*.095,z=sin(T*j/10)*.095
     b.tri([x,0,z],[cos(T*(j+1)/10)*.095,0,sin(T*(j+1)/10)*.095],[x,12,z],[.45,.96,1])
   }
 })
 const motes=mesh(b=>{
   const r=random(773)
   for(let i=0;i<36;i++)gem(b,(r()-.5)*2.8,r()*2.55,(r()-.5)*2.2,.024+r()*.055,.014,0,3)
 })
 const sphere=mesh(b=>b.sphere(0,0,0,1,'#ffffff',10,16))
 const wave=mesh(b=>ring(b,0,.04,0,1,.046,'#ffffff',56))
 const colors=new Map()
 function rgb(s){if(Array.isArray(s))return s;if(!colors.has(s))colors.set(s,C(s));return colors.get(s)}
 const unveiled=new Map(),hits=new Map(),trails=new Map()
 let oldZone='',previousKeys=-1
 const ice='#36eafd',gold='#ffc849',violet='#ad79ff'
 const decor=[
   [-2.45,7.4,1.39,ice],[2.47,10.4,1.06,violet],[-3.6,16.8,1.08,violet],[3.6,17.3,.94,ice],
   [-6.8,1.1,1.58,violet],[9,-2,2.05,ice],[12,5.4,1.13,violet],[-4,-11.3,2.23,ice],
   [4.6,-13,1.45,violet],[-2.1,-23,1.3,ice],[2.5,-35,1.6,violet],[-4,-47,2.4,ice],
   [11,-63,3.2,violet],[32,4,2.9,violet],[46,4.5,1.4,ice],[33,27,1.95,violet],[2,36,2.25,ice]
 ]
 function lightSources(zone,x,z,ground,now,p){
   const sources=[]
   for(const node of NODES)if(node.zone===zone&&!(p?.nodes?.[node.id]>now))sources.push([node.x,node.y,ice])
   if(zone==='field')for(const [x,z,,c] of decor)sources.push([x,z,c])
   if(zone==='heart')sources.push([PRIME.x,PRIME.y,gold])
   if(zone==='stage')sources.push([-1.85,0,ice],[1.85,0,violet])
   for(const g of GATES)if(g.zone===zone)sources.push([g.x,g.y,ZONES[g.to].color])
   let a,b,da=169,db=169
   for(const s of sources){
     const d=(x-s[0])**2+(z-s[1])**2
     if(d<da){b=a;db=da;a=s;da=d}else if(d<db){b=s;db=d}
   }
   return [a,b].map(s=>s?[[s[0],ground(s[0],s[1])+1,s[1]],rgb(s[2])]:[[0,-100,0],[0,0,0]])
 }
 function render({show,blend,tint,ground,t,now,me,players,zone,low,visible,cam,goal,right,up,look}){
   const haze=[],glass=[]
   const item=(m,a,col,mode=9)=>{tint(rgb(col));show(m,a,mode)}
   const bloom=(x,h,z,size,col)=>{
     const a=model(x,h,z)
     for(let i=0;i<3;i++){a[i]=right[i]*size;a[i+4]=up[i]*size}
     haze.push([gleam,a,col,11])
   }
   function light(m,a,col,intensity=1){
     if(intensity<=.01)return
     const c=rgb(col)
     glass.push([m,a,[c[0]*intensity,c[1]*intensity,c[2]*intensity],15])
   }
   function classCast(p,last,x,z,h){
     const job=p.job||0,col=CLASSES[job].color,full=!low||p.id===me.id
     // Only the local player can see readiness or combo information.
     if(p.id===me.id){
       const ready=me.charge===100&&now>=(me.ultimateAt||0)
       if(ready){
         const a=t*1.9,dx=.97*cos(a),dz=.97*sin(a),y=h+1.51+.14*sin(a*2)
         item(relic,model(x+dx,y,z+dz,t*2.9,.32),col)
         light(wave,tilt(x+dx,y,z+dz,.22+.02*sin(a*2),a),col,.87)
         bloom(x+dx,y,z+dz,.68,col)
       }
       if(job===2)for(let i=0;i<min(3,me.combo||0);i++){
         const a=t*2.5+i*T/3
         item(blade,model(x+.86*cos(a),h+.54+.07*sin(2*a),z+.86*sin(a),a,.245),'#ff3575')
       }
     }
     if(p.guardUntil>now){
       const fade=min(1,(p.guardUntil-now)/350)
       light(book.guards,scaled(x,h+.11,z,t*.71,1.06,.94),'#ffbf43',.76*fade)
     }
     if(p.mendUntil>now){
       const fade=min(1,(p.mendUntil-now)/430)
       light(book.helix,model(x,h+.13,z,t*3.2,1.22),'#49ffac',.78*fade)
     }
     // Capture a cast's start position once. Keep its last visual alive
     // through a following basic attack, without replaying it every snapshot.
     const fx=p.castFx
     if(fx&&fx.at!==last.seen){
       last.seen=fx.at
       if(fx.slot<0)last.hit=fx
       else last.skill={...fx,job,fromX:x,fromY:z}
     }
     const hit=last.hit
     if(hit&&now>=hit.at+90&&now<hit.at+480){
       const u=(now-hit.at-90)/390,g=ground(hit.x,hit.y)+1.28
       const ink=hit.slot===-3?gold:col
       light(book.sparks,model(hit.x,g,hit.y,t*.7,.76+u*1.71),ink,1.53*(1-u))
       if(full)bloom(hit.x,g,hit.y,1.08*(1-u),ink)
       if(hit.slot===-2)light(wave,model(hit.x,g-.51,hit.y,t,2*u),ink,1-u)
     }
     const skill=last.skill
     if(!skill||now<skill.at||now>=skill.at+1200||skill.job!==job)return
     const {slot,x:X,y:Z}=skill,ult=slot===2,mid=slot===1
     const u=(now-skill.at)/(ult?1200:910)
     if(u>=1)return
     const y=ground(X,Z),r=max(1,min(skill.radius||1,8))
     const fade=min(1,(1-u)*2.5),a=1-(1-u)**3
     const pulse=sin(u*PI),size=ult?1.28:1,accent=ult?1.08:.98
     if(full)bloom(X,y+.93,Z,pulse*size*1.94,col)
     // Send a brief pair of coloured filaments along a parabolic path.
     // Only the caster and target determine this path, never camera yaw.
     if(full&&u<.51&&hypot(X-skill.fromX,Z-skill.fromY)>1){
       const f=min(1,u*2.7)
       const src=ground(skill.fromX,skill.fromY)
       for(let j=0;j<4;j++){
         const k=max(0,f-.082*j),w=sin(k*PI),a=4*PI*k
         const bx=skill.fromX+k*(X-skill.fromX)+.22*w*sin(a)
         const bz=skill.fromY+k*(Z-skill.fromY)+.22*w*cos(a)
         const bh=src+(y-src)*k+1.24+1.01*w
         light(book.sparks,model(bx,bh,bz,t+j*.45,.39-j*.068),col,min(1,(.51-u)*6))
         if(j===0)bloom(bx,bh,bz,.78,col)
       }
     }
     if(job===0){
       light(book.stars,model(X,y+.17,Z,.57*u,r*(.56+a*.44)),col,fade*1.21)
       if(mid||ult){
         light(book.helix,scaled(X,y+.19,Z,-u*4.4,r*a,1.47*size),col,fade*.78)
         light(wave,model(X,y+.16,Z,0,r*a),ice,fade*.82)
       }
       if(!mid&&u<.74)light(book.meteor,scaled(X,y+5.4-10*u,Z,.25,min(4,r),size),'#ae6eff',min(1,(.74-u)*9)*1.34)
       if(ult&&full)light(book.meteor,scaled(X,y+9-11*u,Z,-.92,r*.46,1.6),ice,fade)
       if(u>.4)light(book.sparks,model(X,y+.66,Z,t*.34,size*(u-.35)*4),ice,fade)
     }else if(job===1){
       // Standing shields use a fixed height so the user can still see the
       // ground and enemy windups inside the court.
       light(wave,model(X,y+.15,Z,0,r*a),gold,fade)
       light(book.guards,scaled(X,y+.11,Z,-u*.24,(mid?.39:.53)*r*a,pulse*size*.93),'#ffb635',fade*accent)
       if(full&&!mid)light(book.sparks,model(X,y+.41,Z,t*.12,a*3*size),gold,fade)
       if(ult)light(book.guards,scaled(X,y+.34,Z,u*.53,2.05+u,1.6*pulse),gold,.68*fade)
     }else if(job===2){
       const dx=X-skill.fromX,dz=Z-skill.fromY
       const theta=Math.atan2(dx,dz),n=ult?6:mid?1:2
       // Lift the strike off the boss's centre so the mesh cannot swallow it.
       const offset=min(1.04,.32*hypot(dx,dz))
       const tx=X-sin(theta)*offset,tz=Z-cos(theta)*offset
       for(let i=0;i<n;i++){
         const f=(u-i*(ult?.099:.18))*(ult?2.2:1.32)
         if(f<0||f>=1)continue
         const roll=(i%2?-1:1)*(mid?.19:.62)+Math.floor(i/2)*(ult?.17:0)+f*.24
         const s=(mid?2.75:2.08)*(.68+.43*sin(PI*f))
         const m=model(tx,y+1.34+f*.91,tz,0,s)
         m[0]=m[5]=cos(roll)*s
         m[1]=sin(roll)*s
         m[4]=-m[1]
         // Rotate each arc into the vertical plane facing its caster.
         for(const j of [0,4,8]){
           const a=m[j],b=m[j+2]
           m[j]=a*cos(theta)+b*sin(theta)
           m[j+2]=b*cos(theta)-a*sin(theta)
         }
         light(book.slash,m,i%2?'#ff2588':'#ff5377',1.47*sin(PI*f))
         if(full){
           const edge=m.slice()
           edge[12]-=.016*sin(theta)
           edge[14]-=.016*cos(theta)
           edge[13]+=.041
           light(book.slash,edge,'#ffd3ce',.73*sin(PI*f))
         }
       }
       light(book.sparks,model(tx,y+1.58,tz,t*.26,size*2.33*a),'#ff3661',fade*1.2)
     }else{
       const cx=skill.fromX,cz=skill.fromY,base=ground(cx,cz)
       light(book.leaves,scaled(cx,base+.06,cz,-u*.48,r*(.17+.57*a),1.07*size*pulse),col,fade*accent)
       light(wave,model(cx,base+.12,cz,0,r*a),col,.91*fade)
       if(!mid)light(book.sparks,model(X,y+.98,Z,t*.75,size*1.8*a),'#d7ff73',fade)
       if(ult||mid)light(book.helix,scaled(cx,base+.12,cz,u*4,r*.5,1.3*size),col,.83*fade)
       if(ult)light(book.leaves,scaled(cx,base+.26,cz,.29+u*.58,3*size,2.15*pulse),'#e8ff8b',fade*.94)
     }
   }
   function gemGroup(x,z,s,c,base=ground(x,z)){
     if(!visible(x,z,2,low?24:48))return
     item(group,model(x,base,z,x*.72,s),c)
     if(low&&hypot(cam[0]-x,cam[2]-z)>14)return
     bloom(x,base+.93*s,z,1.38*s,c)
     item(motes,model(x,base+.1,z,t*.19,s),c,10)
   }
   if(zone!==oldZone){oldZone=zone;hits.clear();trails.clear()}
   if(zone==='stage'){
     unveiled.clear();previousKeys=-1
     const accent=CLASSES[look?.job||0].color
     for(const k of [-1,1]){
       gemGroup(k*1.87,-.81,1.1,k===1?accent:ice,-.51)
       gemGroup(k*3.3,-2.65,2.24,k===1?ice:accent,-1.73)
       item(motes,model(k*2,-.6,-2,t*.06,1.33),accent,10)
     }
     item(halo,tilt(0,1.48,-.86,1.105,t*.06),gold)
     item(halo,tilt(0,1.48,-.89,1.24,-t*.04),accent)
     light(book.stars,model(0,.02,0,t*.21,1.63),accent,.75)
     bloom(0,1.44,-1,2.32,accent)
   }else{
     if(zone==='field')for(const d of decor)gemGroup(...d)
     for(const m of NODES)if(m.zone===zone){
       if(!(me.nodes?.[m.id]>now))gemGroup(m.x,m.y,.66+(m.x%2)*.05,ice)
       else if(visible(m.x,m.y,1,22))item(group,model(m.x,ground(m.x,m.y),m.y,0,.16),'#526882')
     }
     if(zone==='heart'){
       const {x,y}=PRIME
       item(relic,model(x,2.13+.19*sin(t*2),y,t*.68,3.1),gold)
       item(halo,tilt(x,2.28,y,1.56,t*.19),ice);bloom(x,2.46,y,3.9,gold)
       item(motes,model(x,0,y,t*.09,2.6),gold,10)
     }
     for(const g of GATES)if(g.zone===zone){
       const locked=me.keys<g.required,h=ground(g.x,g.y),v=ZONES[g.to].color
       const col=locked?GUARDIANS[g.required-1].color:v
       const yaw=['enter','ferry'].includes(g.id)?-PI*.5:0
       const disk=model(g.x,h+1.48,g.y,yaw)
       const a=tilt(g.x,h+1.48,g.y,1.12,t*.17)
       if(yaw)for(let i of [0,4,8]){a[i+2]=a[i];a[i]=0}
       if(!visible(g.x,g.y,3,45))continue
       const ax=cam[0]-me.x,az=cam[2]-me.y
       const f=((g.x-me.x)*ax+(g.y-me.y)*az)/(ax*ax+az*az)
       if(f>.045&&f<1.48&&hypot(g.x-me.x-ax*f,g.y-me.y-az*f)<1.95)continue
       item(halo,a,col);item(wave,model(g.x,h+.045,g.y,0,1.48),col)
       for(const side of [-1,1]){
         item(group,model(g.x+1.46*side*cos(yaw),h,g.y-1.46*side*sin(yaw),side,1.09),col)
       }
       item(motes,model(g.x,h,g.y,t*.42,1.21),col,10)
       if(locked)glass.push([prism,disk,col,12])
       else if(!low)glass.push([prism,disk,col,13])
       bloom(g.x,h+1.35,g.y,1.97,col)
       // A key can drop in an entirely different zone. Show the reveal on approach.
       if(!locked&&g.required>ZONES[zone].required&&hypot(g.x-me.x,g.y-me.y)<7){
         if(!unveiled.has(g.id))unveiled.set(g.id,t)
         const u=(t-unveiled.get(g.id))/1.28
         if(u<1){
           const shade=GUARDIANS[g.required-1].color
           glass.push([prism,model(g.x,h+1.48,g.y,yaw,1-u),shade,12])
           burst(g.x,g.y,h+1,shade,u)
         }
       }
     }
     if(me.keys>previousKeys&&previousKeys>=0)hits.set('gain',{x:me.x,y:me.y,t,col:GUARDIANS[me.keys-1].color})
     previousKeys=me.keys
     const active=new Set()
     for(const d of me.drops||[]){
       if(d.zone!==zone)continue
       const key=!!d.tier,col=key?GUARDIANS[d.tier-1].color:ice
       const x=d.x,z=d.y,h=ground(x,z)+.79+.16*sin(t*2.48)
       active.add(d.id);hits.set(d.id,{x,y:z,t,col})
       if(!visible(x,z,1.6,39))continue
       item(relic,model(x,h,z,t*1.87,key?1.17:.51),col)
       bloom(x,h,z,key?1.46:.84,col)
       if(key){item(halo,tilt(x,h,z,.52,-t*.45),col);glass.push([glow,model(x,h,z,t),col,14])}
     }
     for(const [id,v] of hits)if(!active.has(id)){
       const u=(t-v.t)*1.92
       if(u>1){hits.delete(id);continue}
       const x=v.x+(me.x-v.x)*u,z=v.y+(me.y-v.y)*u
       item(relic,model(x,ground(x,z)+1+sin(PI*u)*.52,z,t*5,.63*(1-u)),v.col)
       burst(x,z,ground(x,z)+.85,v.col,u)
     }
     if(goal&&visible(goal.x,goal.y,2,52)&&hypot(me.x-goal.x,me.y-goal.y)>2){
       const h=ground(goal.x,goal.y)+(goal.tier?5.1:3.4)+.16*sin(t*2.75)
       item(relic,model(goal.x,h,goal.y,t*1.25,.51),gold)
       bloom(goal.x,h,goal.y,.66,gold)
     }
     for(const id of trails.keys())if(!players.some(p=>p.id===id))trails.delete(id)
     for(const p of players){
       const x=p.x,z=p.y,h=ground(x,z)
       const last=trails.get(p.id)||{x,z}
       if(p.dashAt&&p.dashAt!==last.at){
         last.sx=last.x;last.sz=last.z;last.ex=x;last.ez=z;last.at=p.dashAt
       }
       last.x=x;last.z=z;trails.set(p.id,last)
       if(!visible(x,z,3,30))continue
       classCast(p,last,x,z,h)
       if(p.shieldUntil>now)glass.push([sphere,model(x,h+1.13,z,t*.72,1.37),ice,12])
       if(p.flareAt&&now-p.flareAt<860){
         const u=max(.01,(now-p.flareAt)/860)
         item(wave,model(x,h+.08,z,t,7*u),gold)
         burst(x,z,h+.5,gold,u);bloom(x,h+1,z,3.1*(1-u),gold)
       }
       if(last.at&&now-last.at<640){
         const u=max(.01,(now-last.at)/640)
         burst(x,z,h+.58,violet,u)
         for(let i=0;i<9;i++){
           const f=(i+1)/10,X=last.sx+(last.ex-last.sx)*f,Z=last.sz+(last.ez-last.sz)*f
           item(relic,model(X,ground(X,Z)+.5+.32*sin(PI*f),Z,t*5,(1-u)*(.21+.4*f)),violet)
         }
       }
     }
   }
   function burst(x,z,h,col,u){
     const n=low?9:19
     for(let j=0;j<n;j++){
       const d=1.63*u,a=j*2.4+u
       item(blade,model(x+d*cos(a),h+sin(PI*u)*(.34+(j%5)*.31),z+d*sin(a),a,(1-u)*.51),col)
     }
   }
   blend(1)
   for(const args of glass)item(...args)
   blend(2)
   for(const args of haze)item(...args)
   blend(0)
 }
 return {render,lightSources}
}
