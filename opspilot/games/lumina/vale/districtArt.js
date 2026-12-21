import {model} from './geometry.js'
import {meadowWorks,tile,dist} from './frontier.js'
const gold='#ffcc76',ink='#243348',flame=[1.8,.48,.13],glow=[1.2,1.35,.79],wood='#955537',pine='#23685e'
const {sin,cos,PI}=Math
const snow='#ebfaff',ice='#acddf2',berry='#ce2c4d',balls=[glow,'#df375f',[.53,1.7,1.36],gold]
function wreath(b,y,z){
 for(let i=0;i<12;i++){
   const a=i*PI/6
   b.sphere(.216*sin(a),y+.216*cos(a),z,.087,i%2?pine:'#31906e',3,5)
   if(i%3===1)b.sphere(.22*sin(a),y+.22*cos(a),z+.076,.041,gold,3,5)
 }
 for(const s of [-1,1])b.box(s*.068,y+.15,z+.095,.115,.113,.083,berry)
 b.sphere(0,y+.201,z+.161,.057,gold,3,5)
}
function part(b,k){
 const box=(...a)=>b.box(...a),cone=(...a)=>b.cone(...a)
 if(['Inn','Hall','Spire','Burning','Tower'].includes(k)){
   const ash=k==='Burning',n=k==='Tower'?1:k==='Spire'?4:k==='Inn'?2:3,w=k==='Tower'?1.75:3.6
   const roof=ash?'#532a37':k==='Inn'?'#b74856':k==='Spire'?'#534697':'#117677'
   for(let j=0;j<n;j++){
     const y=j*1.85
     box(0,y,0,w,1.82,w,ash?'#453f50':j%2?'#f4cc99':'#ffe4b1')
     for(const s of [-1,1]){
       for(const a of [-1,1]){
         box(s*w*.48,y,a*w*.48,.18,1.85,.18,ink)
         box(s*w*.24,y+.55,a*w*.504,.49,.7,.07,ash?flame:glow)
         box(a*w*.504,y+.55,s*w*.24,.07,.7,.49,ash?flame:glow)
         box(s*w*.24,y+.48,a*w*.51,.64,.09,.16,roof)
       }
       box(0,y+1.43,s*w*.51,w,.1,.12,wood)
     }
     box(0,y+1.75,0,w+.27,.12,w+.27,roof)
   }
   box(0,0,w*.51,.8,1.34,.13,wood)
   cone(0,n*1.85,0,w*.78,1.82,roof,8,.36)
   cone(0,n*1.85+1.81,0,.35,1.16,ash?flame:gold,8)
   if(!ash){
     const h=n*1.85
     cone(0,h+.39,0,w*.64+.12,1.5,snow,8,.38)
     b.disc(0,h+1.89,0,.38,snow,8)
     wreath(b,.89,w*.51+.114)
     for(let j=-4;j<=4;j++){
       const x=w*j*.105,y=h-.34+.147*cos(j*1.57)
       box(x,y,w*.54,.023,h-y,.023,pine)
       b.sphere(x,y,w*.54,.078,balls[(j+4)%4],3,5)
     }
   }
   return
 }
 if(k==='Ruin'||k==='Smoke'){
   for(let i=0;i<8;i++)cone(sin(3*i)*1.3,0,cos(3*i)*1.3,.77,.61+i%3*.54,i%2?ink:'#716373',5,.42)
   for(let i=-1;i<=1;i++)cone(i*.7,.17,.4,.37,1.36,flame,5)
 }else if(k==='Pine'||k==='Stump'){
   cone(0,0,0,.31,k==='Pine'?2:.32,wood,7,.22)
   if(k==='Pine')for(let j=0;j<3;j++){
     const r=1.4-j*.24,h=1+j*.81
     cone(0,h,0,r,2.18,[pine,'#257868','#409467'][j],8)
     cone(0,h+.29,0,r*.904,1.98,j===2?snow:ice,8)
     for(let n=0;n<5;n++){
       const a=n*PI*.4+j
       b.sphere(sin(a)*r*.91,h+.154,cos(a)*r*.91,.089,balls[(j+n)%4],3,5)
     }
   }
 }else if(k==='Foundation'||k==='Roof'){
   const y=k==='Roof'?2.32:0
   for(let i=-2;i<=2;i++)box(i*.39,y,0,.38,.12,2,i%2?wood:'#bc8152')
   if(y){cone(0,y+.1,0,1.46,.88,pine,8,.12);cone(0,y+.21,0,1.34,.88,snow,8)}
 }else if(k==='Wall'||k==='Gate'){
   for(const s of [-1,1])box(s*.88,0,0,.23,2.5,.31,ink)
   for(let j=k==='Wall'?0:6;j<8;j++)box(0,j*.29,0,1.8,.28,.22,j%2?wood:'#c18755')
   box(0,2.31,0,2,.13,.41,gold)
   box(0,2.44,0,2,.067,.44,snow)
   if(k==='Gate')wreath(b,2.036,.176)
 }else if(k==='Ramp'){
   for(let i=0;i<8;i++)box(0,0,i*.25-.875,1.98,.23*(i+1),.25,i%2?wood:'#c18755')
 }else if(k==='Vault'){
   box(0,0,0,1.43,.84,.96,wood);box(0,.84,0,1.48,.18,1,ink)
   for(const s of [-1,1])box(s*.51,0,0,.13,1.05,1.06,gold)
   box(0,.58,.51,.28,.33,.11,gold)
 }else if(k==='Apiary'){
   for(const s of [-1,1])box(.47*s,0,0,.14,.42,.92,wood)
   for(let j=0;j<4;j++)box(0,.38+j*.27,0,1.34,.24,1.15,j%2?gold:'#dd8843')
   box(0,.54,.58,.64,.11,.05,ink)
   cone(0,1.45,0,1.03,.66,pine,8,.1)
   for(let j=0;j<7;j++)b.sphere(.68*sin(j*4),1.45+.57*sin(j),.71*cos(j*4),.055,glow,3,5)
 }else if(k==='Glasshouse'){
   box(0,0,0,1.8,.24,1.66,wood)
   for(const x of [-.8,0,.8])for(const z of [-.74,.74])box(x,.23,z,.075,1.19,.075,'#427d84')
   for(const x of [-.5,0,.5])for(const z of [-.41,.41]){
     const h=.47+.21*sin(8*x+z)
     cone(x,.24,z,.06,h,pine,5,.04);b.sphere(x,.27+h,z,.21,x?berry:gold,4,6)
   }
   box(0,1.31,0,1.83,.14,1.67,'#427d84')
   cone(0,1.43,0,1.19,.7,ice,4,.24)
   b.sphere(0,2.19,0,.13,gold,5,7)
 }else if(k==='Kiln'){
   for(let j=0;j<4;j++)cone(0,.37*j,0,.87-.09*j,.39,j%2?'#784554':'#a96157',9,.78-.09*j)
   cone(0,1.46,0,.3,.71,ink,7,.34);cone(0,2.14,0,.42,.15,gold,7,.42)
   box(0,.12,.73,.78,.64,.14,ink)
   for(let j=-1;j<=1;j++)cone(.19*j,.13,.88,.14,j?.38:.56,j?flame:glow,6)
 }else if(k==='Orrery'){
   cone(0,0,0,.74,.29,ink,8,.55);cone(0,.25,0,.42,.74,gold,8,.18)
   b.sphere(0,1.63,0,.34,[.3,1.4,1.7],7,10)
   for(let j=0;j<28;j++){
     const a=j*PI/14
     b.sphere(.8*cos(a),1.63+.81*sin(a),.12*cos(a),.055,gold,3,5)
     b.sphere(.63*cos(a),1.63-.34*cos(a),.77*sin(a),j%7?.047:.12,j%7?ice:glow,3,5)
   }
 }else if(k==='Planter'){
   box(0,0,0,1.68,.33,1.68,wood);box(0,.33,0,1.5,.08,1.5,'#573435')
 }else if(['Fireplum','Moonpea','Sunmelon'].includes(k)){
   for(const i of [-1,1])for(const j of [-1,1]){
     cone(.36*i,.4,.36*j,.23,.53,pine,6,.063)
     cone(.36*i,.8,.36*j,.12,.32,k==='Fireplum'?'#ff503a':k==='Moonpea'?'#af93ff':gold,8,.28)
   }
 }else if(k.startsWith('Moth')){
   const color=meadowWorks[k.slice(4)].hue
   for(const s of [-1,1]){
     b.sphere(.145*s,.12,0,.139,color,4,6)
     b.sphere(.105*s,.03,-.12,.088,glow,4,6)
   }
   box(0,.046,0,.069,.08,.35,ink)
 }else if(k==='Hide')cone(0,0,0,.61,.3,wood,7,.21)
 else if(k==='Line')box(0,.04,12,116,.05,.18,[.3,1.35,1.4])
 else if(k==='Bomb'){cone(0,0,0,.18,.35,ink,10,.44);cone(0,.35,0,.44,.39,ink,10,.14);cone(0,.74,0,.07,.32,gold,6);cone(0,1,0,.13,.3,flame,5)}
 else if(k==='Dynamite'){for(let i=-1;i<=1;i++)cone(i*.21,0,0,.14,.84,'#fa363c',7,.14);box(0,.32,0,.75,.19,.36,ink);cone(0,.81,0,.06,.27,flame,6)}
 else if(k==='Rocket'){box(0,0,0,.31,.31,1.24,'#f7ecca');box(0,.02,.68,.27,.27,.33,'#ff4931');box(0,.02,-.86,.21,.22,.71,flame)}
 else if(k==='Flash')cone(0,0,0,.67,1.7,flame,7,.14)
 else if(k==='Haze')cone(0,0,0,.98,1.32,'#514252',7,.71)
 else if(k==='Marker')for(const s of [-1,1]){box(s*.96,.07,0,.05,.04,2,glow);box(0,.07,s*.96,2,.04,.05,glow)}
}
// One compact mesh per gait phase, shared between herds. The paired diagonal
// legs take turns supporting the body. Hares bound with both rear feet together.
function winterBeast(b,k,phase){
 const hare=k==='Hare',pig=k==='Boar',bear=k==='Polar bear',ox=k==='Musk ox'
 const deer=k==='Reindeer',fox=k==='Snow fox',wolf=k==='Wolf'
 const fur=hare?'#ffecd2':pig?'#864839':bear?'#f2f7ff':ox?'#513644':deer?'#a65937':fox?'#d5eff4':'#728199'
 const light=hare?'#fffaf7':pig?'#a85f45':bear?'#cfebf8':ox?'#b07d5f':deer?'#fff4da':fox?'#fffbf0':'#c6e1ee'
 const dark=ox?'#311f2b':pig?'#522f35':deer?'#5b3033':bear?'#95b6d2':fox?'#7194b9':wolf?'#314264':'#dd9da0'
 const stretch=(x,y,z,w,h,d,c)=>{
   const start=b.data.length
   b.sphere(0,0,0,1,c,4,7)
   for(let i=start;i<b.data.length;i+=9){
     b.data[i]=x+w*b.data[i];b.data[i+1]=y+h*b.data[i+1];b.data[i+2]=z+d*b.data[i+2]
     const X=b.data[i+3]/w,Y=b.data[i+4]/h,Z=b.data[i+5]/d,r=Math.hypot(X,Y,Z)
     b.data[i+3]=X/r;b.data[i+4]=Y/r;b.data[i+5]=Z/r
   }
 }
 // Horizontal joints and tapered tips, independent of the direction of travel.
 const limb=(a,d,w,h,c)=>{
   const dx=d[0]-a[0],dy=d[1]-a[1],dz=d[2]-a[2],len=Math.hypot(dx,dy,dz)||1,r=Math.hypot(dy,dz)
   const u=r?[0,dz/r,-dy/r]:[0,1,0],v=[(dy*u[2]-dz*u[1])/len,-dx*u[2]/len,dx*u[1]/len]
   const pt=(p,f,i)=>p.map((x,j)=>x+f*(u[j]*cos(i*PI/3)+v[j]*sin(i*PI/3)))
   for(let i=0;i<6;i++){
     const l=pt(a,w,i),m=pt(a,w,i+1),n=pt(d,h,i+1),o=pt(d,h,i)
     b.quad(l,m,n,o,c);b.tri(o,n,d,c)
   }
 }
 const body=deer?.89:hare?.51:ox?.69:.6
 const width=ox?.53:bear?.46:pig?.42:hare?.32:.31
 const reach=hare?.31:bear||ox?.54:.47
 const h=body+.033*cos(2*phase),head=h+(deer?.59:ox?.06:hare?.38:.28),z=reach+(deer?.27:ox||bear?.4:.24)
 stretch(0,h,0,width,width*1.04,reach+.38,fur)
 stretch(0,h+.017,-reach*.78,width*.91,width,reach*.87,fur)
 if(ox||pig||wolf)stretch(0,h+width*.46,reach*.41,width*.98,width*.85,reach*1.23,dark)
 if(ox)for(let i=-2;i<=2;i++)for(const s of [-1,1])
   limb([s*.35,h,i*.225],[s*.42,.15,i*.225],.18,.037,i%2?dark:fur)
 for(const s of [-1,1])for(const f of [-1,1]){
   const x=s*width*.61,swing=sin(phase)*f*(hare?1:s),lift=Math.max(0,cos(phase)*f*(hare?1:s))
   const base=f*reach*.84,heel=base+.17*swing
   const foot=[x,.082+.14*lift,heel]
   const hip=[x,h,base],knee=[x,h*.55+.046*lift,base-f*.076+.106*swing]
   const w=deer?.091:width*.34
   limb(hip,knee,w*1.31,w,fur)
   limb(knee,foot,w,w*.73,deer||wolf?dark:fur)
   stretch(x,foot[1],heel+.038,w*1.12,.08,w*1.37,pig||deer||ox||wolf?ink:light)
 }
 limb([0,h,reach*.61],[0,head,z],width*.86,deer?.18:width*.63,light)
 stretch(0,head,z,ox?.41:.313,.304,.322,fur)
 const nose=z+(hare?.266:fox||wolf?.484:.399)
 stretch(0,head-.071,(nose+z)*.5,ox||bear?.239:.177,.151,nose-z-.066,light)
 stretch(0,head-.044,nose,pig?.19:.086,pig?.122:.065,.078,pig||hare?'#f99394':deer?[1.7,.09,.045]:ink)
 if(hare)stretch(0,h,-.65,.162,.154,.139,light)
 if(fox||wolf){
   const sw=.18*sin(phase)
   limb([0,h+.13,-.55],[sw,h-.08,-1.08],.089,fox?.186:.121,fur)
   limb([sw,h-.08,-1.08],[sw*1.52,h+.043,-1.49],fox?.186:.121,.025,fox?light:dark)
 }
 if(deer){
   stretch(0,head-.28,z-.13,.247,.075,.229,'#bd2043')
   stretch(0,head-.32,z+.117,.082,.093,.085,gold)
 }
 for(const s of [-1,1]){
   const x=s*(ox?.226:.162)
   stretch(x,head+.057,z+.251,.042,.054,.039,ink)
   stretch(x,head+.073,z+.283,.015,.016,.014,glow)
   if(pig){
     stretch(s*.08,head-.037,nose+.067,.026,.044,.019,dark)
     limb([s*.205,head-.135,nose-.122],[s*.26,head+.077,nose+.06],.064,.009,light)
   }
   if(bear)stretch(s*.21,head+.24,z-.038,.106,.121,.085,fur)
   else if(hare){
     stretch(s*.128,head+.421,z-.045,.108,.36,.09,fur)
     stretch(s*.128,head+.441,z+.007,.064,.29,.052,dark)
   }else{
     limb([s*.176,head+.167,z],[s*(deer?.411:.26),head+(deer?.285:.48),z-.076],.135,.013,fur)
     if(wolf||fox)b.tri([s*.148,head+.251,z+.069],[s*.256,head+.243,z+.064],[s*.25,head+.434,z-.047],dark,[0,0,1])
   }
   if(ox){
     const horn=[s*.428,head-.022,z+.08]
     limb([s*.065,head+.255,z+.08],horn,.112,.079,'#f6d69d')
     limb(horn,[s*.579,head+.19,z+.241],.079,.007,'#fff4d2')
   }
   if(deer){
     const elbow=[s*.26,head+.54,z-.188],tip=[s*.468,head+.738,z-.312]
     limb([s*.122,head+.162,z-.118],elbow,.051,.04,'#ffe5ae')
     limb(elbow,tip,.041,.012,'#ffe5ae')
     limb(elbow,[s*.212,head+.77,z-.086],.04,.009,'#ffe5ae')
   }
 }
}
export function districtPainter(mesh,figure){
 const cache=new Map(),tracks=new Map()
 let zone
 function walk(q,t,low,poses){
   let v=tracks.get(q.id)
   if(!v||t-v.t>.37||dist(v,q)>2){
     v={x:q.x,y:q.y,angle:q.yaw||0,t,step:q.id*.43}
     tracks.set(q.id,v)
   }
   const blend=1-Math.exp(-17*Math.max(0,t-v.t)),dx=(q.x-v.x)*blend,dy=(q.y-v.y)*blend
   const turn=(q.yaw||0)-v.angle
   v.x+=dx;v.y+=dy;v.t=t;v.angle+=Math.atan2(sin(turn),cos(turn))*blend
   v.step+=Math.hypot(dx,dy)*(q.kind==='Hare'?1.24:q.npc?.67:.83)
   const phase=v.step%1
   if(q.npc||q.kind==='Hart'){
     const role=q.kind==='Warden'?2:4
     const m=q.npc?figure(role,'walk',phase,{hero:role===2?0:1,hair:role,skin:1,job:role===2?0:1,weapon:'Dawn saber'},true,true):figure('stag','walk',phase,{},true)
     poses.push({m,a:model(v.x,.028+.022*Math.abs(sin(phase*PI*2)),v.y,v.angle,q.npc?.86:.59),shadow:.56})
     return
   }
   const frame=low?2*Math.floor(phase*4):Math.floor(phase*8),key=q.kind+frame
   if(!cache.has(key))cache.set(key,mesh(b=>winterBeast(b,q.kind,frame*PI/4)))
   const scale=({Hare:.48,'Snow fox':.68,'Polar bear':1.28,'Musk ox':1.18,Boar:.88})[q.kind]||1
   const jump=q.kind==='Hare'?.16*Math.max(0,sin(phase*2*PI)):0
   poses.push({m:cache.get(key),a:model(v.x,.033+jump,v.y,v.angle,scale),shadow:.61*scale})
 }
 return function paint(scene,me,now,t,low,moving,poses){
   if(zone!==me.zone){zone=me.zone;tracks.clear()}
   const put=(kind,x,y,z,a=0,s=1)=>{
     if(!cache.has(kind))cache.set(kind,mesh(b=>part(b,kind)))
     moving.push({m:cache.get(kind),a:model(x,y,z,a,s)})
   }
   if(me.y<11&&document.body.classList.contains('placing')){
     const mark=tile(me)
     put('Marker',mark.x,0,mark.y)
   }
   if(me.zone!=='willow')put('Line',0,0,0)
   for(const q of scene.items){
     if(dist(me,q)>(low?21:34))continue
     const {x,y,kind}=q
     if(kind==='Roof'&&dist(me,q)<3)continue
     if(q.npc||q.wild){
       if(q.hp)walk(q,t,low,poses)
       if(!q.carcass)continue
     }
     const key=q.tree&&!q.hp?'Stump':q.carcass?'Hide':q.city?!q.hp?'Ruin':scene.until?'Burning':kind:kind
     put(key,x,0,y,q.turn?PI/2:0,kind==='Hare'?.6:1)
     if(meadowWorks[kind]&&q.owner===me.id&&!low){
       const path=t*.97+q.id
       if(me.tasks.camp?.moths?.[kind])put('Moth'+kind,x+.77*cos(path),2.4+.18*sin(3*path),y+.6*sin(path),-path,.81+.17*cos(t*8))
     }
     if(q.crop)put(q.crop,x,now>=q.at?0:.15,y,0,now>=q.at?1:.56)
     if(scene.until&&q.city&&!low)for(let i=0;i<3;i++){
       const h=(t*1.5+i*1.35)%4
       put('Haze',x+.28*h,(!q.hp?1:5)+h,y+sin(t+i)*.41,t,.48+h*.23)
     }
   }
   for(const e of scene.fx){
     const f=Math.max(0,(now-e.at)/950),shot=['Rocket','Bomb','Dynamite'].includes(e.kind)
     if(f>.99)continue
     if(shot&&f<.49){
       const u=f/.49
       put(e.kind,e.x+(e.u-e.x)*u,1+(e.kind==='Rocket'?0:3*sin(PI*u)),e.y+(e.v-e.y)*u,Math.atan2(e.u-e.x,e.v-e.y))
     }else{
       const v=shot?(f-.49)*2:f
       for(let i=0;i<7;i++)put('Flash',e.u+cos(i*2.69)*v*(e.r||1),.43+sin(v*PI),e.v+sin(i*2.69)*v*(e.r||1),i,(1-v)*(shot?1.6:.51))
     }
   }
 }
}

// Seasonal messengers travel the footpaths. They pause at each stop to greet
// passers-by. Their position is derived from the realm clock on every client.
const postRoutes={
 harbor:[
   [-5,2,-5,-6,'Ivy','Trail → Worlds to build a cabin','Water a planter for a faster crop'],
   [3,1,19,1,'Tavi','Snow foxes roam the south shore','Polar bears sometimes carry Prisms'],
   [1,14,14,14,'Eira','Fish from a skiff past the pier','The moon elk needs two antlers'],
   [-23,-6,-10,-7,'Rue','The first snow fell from a bell','Find the old bell west of here']
 ],
 bloom:[[-12,1,-12,8,'Rose','Bring Rosie honey and an apple','The old mill still sings at dusk']],
 shoal:[[0,15,1,5,'Kai','Watch for Pearl skate','The tide brings winter letters']],
 mist:[[-4,1,-3,-10,'Moss','Catch a Lantern eel at sea','A midnight dial waits north']],
 sun:[[0,14,0,-9,'Sorrel','Solar marlin swim offshore','Climb north for the sunbird gate']],
 frost:[[0,14,2,-12,'Noel','The aurora harp lies north','Try the glacier spring to the east']]
}
export function postWalk(zone,now,t,figure,visible,poses,nearby,me){
 let i=0
 for(const [x,y,u,v,name,tip,lore] of postRoutes[zone]||[]){
   i++
   const length=Math.hypot(u-x,v-y)
   const span=length+3,clock=now*.001*1.28+i*7.4,pass=clock%(2*span)
   const reverse=pass>=span,at=pass%span,stop=at>=length
   const pct=Math.min(1,at/length),f=reverse?1-pct:pct
   const X=x+(u-x)*f,Y=y+(v-y)*f
   if(!visible(X,Y,1.75,24))continue
   const distance=Math.hypot(X-me.x,Y-me.y)
   const turn=Math.atan2(u-x,v-y)+(reverse?PI:0)
   const angle=stop&&distance<5?Math.atan2(me.x-X,me.y-Y):turn+(stop?PI*(at-length)/3:0)
   const step=stop?t*1.18%1:at*.64%1
   const look={hero:i%2,skin:i%4,hair:(i+1)%5,job:i%3,cat:i===3}
   const m=figure(i,stop?'wave':'walk',step,look,true,true)
   poses.push({m,a:model(X,.044,Y,angle,.79),shadow:.53})
   if(distance<3.2)nearby.push({x:X,y:Y,id:'post'+name,message:name+' · '+(Math.floor(clock/(2*span))%2?tip:lore)})
 }
}
