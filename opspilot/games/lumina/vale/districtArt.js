import {model} from './geometry.js'
import {tile,dist} from './frontier.js'
const gold='#ffcc76',ink='#243348',flame=[1.8,.48,.13],glow=[1.2,1.35,.79],wood='#955537',pine='#23685e'
const {sin,cos,PI}=Math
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
   return
 }
 if(k==='Ruin'||k==='Smoke'){
   for(let i=0;i<8;i++)cone(sin(3*i)*1.3,0,cos(3*i)*1.3,.77,.61+i%3*.54,i%2?ink:'#716373',5,.42)
   for(let i=-1;i<=1;i++)cone(i*.7,.17,.4,.37,1.36,flame,5)
 }else if(k==='Pine'||k==='Stump'){
   cone(0,0,0,.31,k==='Pine'?2:.32,wood,7,.22)
   if(k==='Pine')for(let j=0;j<3;j++)cone(0,1+j*.81,0,1.4-j*.24,2.18,[pine,'#409467','#98c966'][j],8)
 }else if(k==='Foundation'||k==='Roof'){
   const y=k==='Roof'?2.32:0
   for(let i=-2;i<=2;i++)box(i*.39,y,0,.38,.12,2,i%2?wood:'#bc8152')
   if(y)cone(0,y+.1,0,1.46,.88,pine,8,.12)
 }else if(k==='Wall'||k==='Gate'){
   for(const s of [-1,1])box(s*.88,0,0,.23,2.5,.31,ink)
   for(let j=k==='Wall'?0:6;j<8;j++)box(0,j*.29,0,1.8,.28,.22,j%2?wood:'#c18755')
   box(0,2.31,0,2,.13,.41,gold)
 }else if(k==='Ramp'){
   for(let i=0;i<8;i++)box(0,0,i*.25-.875,1.98,.23*(i+1),.25,i%2?wood:'#c18755')
 }else if(k==='Vault'){
   box(0,0,0,1.43,.84,.96,wood);box(0,.84,0,1.48,.18,1,ink)
   for(const s of [-1,1])box(s*.51,0,0,.13,1.05,1.06,gold)
   box(0,.58,.51,.28,.33,.11,gold)
 }else if(k==='Planter'){
   box(0,0,0,1.68,.33,1.68,wood);box(0,.33,0,1.5,.08,1.5,'#573435')
 }else if(['Fireplum','Moonpea','Sunmelon'].includes(k)){
   for(const i of [-1,1])for(const j of [-1,1]){
     cone(.36*i,.4,.36*j,.23,.53,pine,6,.063)
     cone(.36*i,.8,.36*j,.12,.32,k==='Fireplum'?'#ff503a':k==='Moonpea'?'#af93ff':gold,8,.28)
   }
 }else if(k==='Boar'||k==='Hare'){
   const hare=k==='Hare',c=hare?'#fff1d7':'#743f38'
   box(0,.32,0,.73,.68,1.17,c);box(0,.64,.57,.63,.58,.56,c)
   box(0,.72,.9,.36,.24,.15,'#e88d84')
   for(const s of [-1,1]){
     box(s*.17,1.18,.52,.14,hare?.63:.18,.15,c)
     box(s*.19,.98,.86,.097,.14,.07,ink)
     if(!hare)cone(s*.26,.65,.93,.09,.36,gold,6)
     for(const j of [-1,1])box(s*.23,0,j*.39,.16,.38,.21,ink)
   }
 }else if(k==='Hide')cone(0,0,0,.61,.3,wood,7,.21)
 else if(k==='Line')box(0,.04,12,72,.05,.18,[.3,1.35,1.4])
 else if(k==='Bomb'){cone(0,0,0,.18,.35,ink,10,.44);cone(0,.35,0,.44,.39,ink,10,.14);cone(0,.74,0,.07,.32,gold,6);cone(0,1,0,.13,.3,flame,5)}
 else if(k==='Dynamite'){for(let i=-1;i<=1;i++)cone(i*.21,0,0,.14,.84,'#fa363c',7,.14);box(0,.32,0,.75,.19,.36,ink);cone(0,.81,0,.06,.27,flame,6)}
 else if(k==='Rocket'){box(0,0,0,.31,.31,1.24,'#f7ecca');box(0,.02,.68,.27,.27,.33,'#ff4931');box(0,.02,-.86,.21,.22,.71,flame)}
 else if(k==='Flash')cone(0,0,0,.67,1.7,flame,7,.14)
 else if(k==='Haze')cone(0,0,0,.98,1.32,'#514252',7,.71)
 else if(k==='Marker')for(const s of [-1,1]){box(s*.96,.07,0,.05,.04,2,glow);box(0,.07,s*.96,2,.04,.05,glow)}
}
export function districtPainter(mesh,figure){
 const cache=new Map()
 return function paint(scene,me,now,t,low,moving,poses){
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
     if(q.npc||kind==='Hart'&&q.hp){
       if(q.hp)poses.push({m:figure(q.npc?'bounty':'stag','idle',t*.26%1,{},true),a:model(x,0,y,sin(x+t*.45),q.npc?.91:.59),shadow:.56})
       continue
     }
     if(!q.hp&&q.wild&&!q.carcass)continue
     const key=q.tree&&!q.hp?'Stump':q.carcass?'Hide':q.city?!q.hp?'Ruin':scene.until?'Burning':kind:kind
     put(key,x,0,y,q.turn?PI/2:0,kind==='Hare'?.6:1)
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
