import {capital,districts,districtFlags,cacheVisible} from '../districts.js'
const {sin,cos,PI,hypot}=Math
const oak='#885341',ink='#473345',cream='#ffe6c0',gold='#f7b85d',lamp=[1.48,1.1,.42]
const water=[.24,1.46,1.53]
const flatten=(f,x,z,w,h,color,y=.014)=>f.box(x,y-.014,z,w,.014,h,color)

// Compact stalls face the plaza on both sides. Their physical footprints and
// the location of the person standing in front come from the movement model.
function shop(f,d,m){
 const {dye,silk}=d
 const style=m.index%3
 flatten(f,0,.03,5.96,3.73,'#866852',.022)
 f.box(0,-.06,.02,5.58,.39,3.38,ink)
 f.box(0,.33,.02,5.57,.11,3.37,oak)
 for(const dir of [-1,1]){
  for(const z of [-1.42,1.46]){
   f.box(dir*2.56,.4,z,.18,2.72,.18,ink)
   f.box(dir*2.56,2.86,z,.26,.12,.26,gold)
  }
  f.jewel(dir*2.56,2.32,1.71,.2,.57,lamp)
  f.halo(dir*2.56,2.32,1.71,1.04)
  f.rod([dir*2.56,2.71,1.46],[dir*2.56,2.48,1.73],.068,gold)
  // Bell-shaped canvas trim and a woven diamond on each trading counter.
  const hem=f.at(dir*1.38,1.7)
  for(let k=-2;k<=2;k++){
   const u=k*.36
   hem.tri([u-.18,1.116,0],[u+.18,1.116,0],[u,.87,0],k%2?silk:gold)
  }
  hem.quad([-.29,.731,0],[0,.489,0],[.29,.731,0],[0,.971,0],gold)
  hem.quad([-.21,.731,.01],[0,.541,.01],[.21,.731,.01],[0,.916,.01],silk)
  f.box(dir*1.38,.44,1.3,1.8,.68,.77,dye)
  f.box(dir*1.38,1.12,1.3,1.91,.13,.93,cream)
  for(let j=-1;j<=1;j++){
   const x=dir*1.38+j*.48,c=[silk,gold,dye][j+1]
   if(m.symbol==='Shirt'||m.symbol==='Shield'||m.symbol==='Swords'){
    f.box(x,1.25,1.3,.33,.34+.16*(j+1),.36,c)
   }else if(m.symbol==='Sprout'||m.symbol==='ShoppingBag'){
    f.spire(x,1.25,1.3,.1,.27,oak,.19)
    f.jewel(x,1.68,1.3,.25,.46,j===0?'#68ad55':silk,5)
   }else{
    f.jewel(x,1.53,1.3,.25,.69,c)
   }
  }
 }
 f.box(0,.44,-1.49,5.19,1.8,.11,oak)
 f.box(0,.7,-1.406,4.53,1.36,.07,dye)
 for(let k=-2;k<=2;k++)f.jewel(k*.75,1.38,-1.24,.28,.81,k%2?silk:gold,4)
 if(style===0){
  for(const y of [3,3.45,3.9]){
   const r=3.48-(y-3)*1.65
   f.spire(0,y,0,r,.48,y===3.45?gold:dye,r-.78,8)
  }
  f.spire(0,4.35,0,1.24,.76,silk,0,8)
  f.jewel(0,5.13,0,.17,.44,lamp)
  f.spire(0,5.04,0,.06,1.09,gold,.021)
  f.quad([0,6.04,0],[.5,6.16,.19],[.5,5.72,.19],[0,5.61,0],silk)
  f.tri([.5,6.16,.19],[1.31,6.01,.04],[.5,5.72,.19],dye)
 }else{
  for(let i=0;i<9;i++){
   const x=(i-4.5)*.7,top=style===1?4.32:3.7,c=i%2?dye:silk
   for(const dir of [-1,1]){
    const v=dir*2.24
    const bend=(top+3.04)*.5-.22
    f.quad([x,top,0],[x+.7,top,0],[x+.7,bend,v*.54],[x,bend,v*.54],c)
    f.quad([x,bend,v*.54],[x+.7,bend,v*.54],[x+.7,3.04,v],[x,3.04,v],c)
    f.quad([x,3.04,v],[x+.7,3.04,v],[x+.62,2.84,v],[x+.08,2.84,v],c)
    f.tri([x+.08,2.84,v],[x+.62,2.84,v],[x+.35,i%2?2.54:2.69,v],i%2?gold:c)
   }
  }
  f.box(0,style===1?4.31:3.69,0,6.58,.13,.15,gold)
 }
}
function beacon(f,d,i){
 const {dye,silk}=d
 f.spire(0,.04,0,2,.48,ink,1.85,12)
 f.spire(0,.52,0,1.89,.16,gold,1.89,12)
 f.spire(0,.68,0,1.91,.13,dye,0,12)
 if(d.id==='brine'||d.id==='keel'){
  // A ship in bronze, its bright sails lit from within.
  f.spire(0,.78,0,1.06,1.54,dye,.73,8)
  f.spire(0,2.32,0,.61,.76,oak,1.84,8)
  f.spire(0,3.08,0,1.85,.13,gold,1.87,8)
  f.rod([0,3,0],[0,7.1,0],.097,ink)
  for(const s of [-1,1]){
   f.tri([s*.1,3.38,.09],[s*2.02,3.38,.02],[s*.1,6.88,0],s===1?silk:cream)
   f.tri([s*.13,3.58,.16],[s*1.63,3.58,.18],[s*.13,6.43,.15],dye)
  }
 }else if(d.id==='hour'||d.id==='zenith'||d.id==='glass'){
  // Brass astrolabe with tilted and intersecting meridians.
  f.spire(0,.8,0,1.37,1.45,dye,.76,8)
  for(let k=0;k<4;k++){
   const a=f.rotate(k*PI/4)
   a.ring(0,4.21,0,2.1,.089,k%2?silk:gold,24)
  }
  f.jewel(0,4.21,0,.86,2.7,water)
  f.halo(0,4.21,.71,2.46,[.11,.69,1])
  for(let j=0;j<12;j++){
   const a=j*PI/6
   f.jewel(2.1*sin(a),4.21+2.1*cos(a),0,.18,.42,lamp)
  }
 }else if(d.id==='saffron'||d.id==='kite'){
  f.spire(0,.78,0,1.54,4.42,cream,1.22,10)
  f.spire(0,5.2,0,1.68,1.98,dye,.17,10)
  for(const y of [1,3,5])f.spire(0,y,0,1.67-y*.064,.14,oak,1.68-y*.064,10)
  f.rod([0,4.22,1],[0,4.22,1.85],.25,ink)
 }else if(d.id==='moss'||d.id==='heath'||d.id==='oak'){
  // The memorial trees carry wishing lanterns on low branches.
  f.spire(0,.79,0,.69,4.68,oak,.42)
  for(let j=0;j<8;j++){
   const a=f.rotate(j*2.4),r=1.72-.12*j,h=3.38+j*.39
   a.rod([0,h*.68,0],[r,h,0],.23,oak)
   a.jewel(r,h+.38,0,1.35,2.53,j%2?silk:dye,7)
   a.rod([r,h,0],[r,h-1.23,0],.031,ink)
   a.jewel(r,h-1.39,0,.17,.51,lamp,4)
   a.halo(r,h-1.39,0,1.1)
  }
 }else{
  const height=4.8+(i%3)*.52
  f.spire(0,.79,0,1.52,height,cream,1.35,8)
  for(let j=0;j<8;j++){
   const a=f.rotate(j*PI/4)
   a.box(0,2.26,1.35,.45,1.55,.12,ink)
   a.box(0,2.44,1.424,.3,1.24,.05,lamp)
   a.box(0,height+.73,1.39,.68,.86,.46,dye)
  }
  f.spire(0,height+.79,0,1.46,.39,ink,1.42,8)
  f.spire(0,height+1.18,0,1.47,.06,silk,0,8)
  if(d.id==='kiln')for(let j=0;j<5;j++)f.jewel(.39*sin(j*1.26),height+1.79,.39*cos(j*1.26),.42,1.5+.41*sin(j),water)
  if(d.id==='snow')f.spire(0,height+1.2,0,1.76,2.15,'#cdefff',0,8)
 }
}
function grove(f,d,i){
 const palette=d.id==='snow'?['#a5d2d7','#ceeff3','#eaf8ff']:
  ['heath','ribbon','crown'].includes(d.id)?['#ac598e','#e2809e','#ffbeab']:
  ['saffron','kiln','oak'].includes(d.id)?['#b75e35','#db893d','#f5be51']:['#246755','#418454','#71ac5b']
 for(const s of [-1,1])for(const t of [-1,1]){
  const g=f.at(s*18,t*15,PI*.5*(s+t))
  for(const k of [-1,1]){
   const h=3.62+.75*cos(k*i+s*t)
   const u=k*1.94,v=1.47*Math.sin(k*i+s*t)
   g.spire(u,0,v,.25,h*.67,oak,.15)
   for(let j=0;j<3;j++)g.spire(u,h*(.31+.2*j),v,1.38-.24*j,h*.52,palette[j],0,7)
  }
  for(let j=0;j<4;j++)g.jewel(.94*sin(j*1.55),.31,.94*cos(j*1.55),.37,.72,palette[j%3],5)
 }
}
function square(f,b,d,i){
 // Keep roads continuous at block edges. Inlay six rays to point at traders.
 const north=d.z===-38&&!d.x
 flatten(f,0,0,44,3.38,'#bda076',.002)
 flatten(f,0,north?-2:0,3.37,north?34:38,'#caa778',.004)
 for(const s of [-1,1]){
  flatten(f,0,s*1.52,44,.13,'#fbdfa7',.007)
  flatten(f,s*1.52,north?-2:0,.13,north?34:38,'#fbdfa7',.008)
 }
 for(const m of d.merchants){
  const u=m.x-d.x,v=m.z-d.z,r=hypot(u,v)
  const spoke=f.rotate(Math.atan2(u,v))
  flatten(spoke,0,r/2,2.92,r,'#cead8a',.011)
  for(const side of [-1,1]){
   flatten(spoke,1.27*side,r/2,.056,r,'#ffdc9a',.016)
   for(let k=7;k<r;k+=1.5){
    const x=side*1.26
    spoke.quad([x-.13,.02,k],[x,.02,k-.25],[x+.13,.02,k],[x,.02,k+.25],d.dye,[0,1,0])
   }
  }
  shop(f.at(u,m.stall.z-d.z,m.yaw),d,m)
 }
 b.disc(0,.024,0,6.19,ink,24)
 b.disc(0,.027,0,6,d.silk,24)
 b.disc(0,.03,0,5.66,d.dye,24)
 for(let j=0;j<24;j++){
  const t=f.rotate(PI*j/12)
  t.tri([-.49,.036,3.7],[.49,.036,3.7],[0,.036,5.42],j%2?gold:d.silk,[0,1,0])
 }
 b.disc(0,.034,0,3.54,gold,24)
 b.disc(0,.039,0,3.36,'#cdb496',24)
 beacon(f,d,i);grove(f,d,i)
 for(let j=0;j<4;j++){
  const g=f.rotate(PI*.25+PI*.5*j)
  g.spire(0,.04,5.74,.143,3.97,ink,.082)
  g.jewel(0,4,5.74,.23,.66,lamp)
  g.halo(0,4,5.74,1.36)
  g.spire(0,4.21,5.74,.26,.22,gold,.024)
  g.tri([0,3.81,5.74],[1.39,3.37,5.74],[0,2.95,5.74],d.silk)
 }
}
function coastRim(w){
 const {part}=w
 for(let i=-2;i<3;i++)part('Whitecap cliffs',44*i,0,f=>{
  for(let j=0;j<11;j++){
   const x=-20+j*4,h=6+3.4*cos(j+2*i)
   f.spire(x,-2,capital.north-4,4.4,h,'#62848c',1.59,6)
   f.spire(x,h-2,capital.north-4,1.59,1.65,'#d8eeff',0,6)
   if(i)f.box(x,-1.36,20,4,1.32,.31,'#b98260')
  }
 })
 for(const s of [-1,1])part('Cliff gardens',s*capital.east,0,f=>{
  for(let j=0;j<29;j++){
   const z=18-4*j
   f.spire(s*3.3,-2,z,3.8,3.02,'#806d6d',2.47,7)
   f.spire(s*3.3,1,z,2.47,.18,'#87a85b',2.35,7)
   f.spire(s*3.3,1.17,z,2.35,1.2+sin(j),'#70a35b',0,7)
  }
 })
}
export function capitalScene(w){
 coastRim(w)
 for(const [i,d] of districts.entries()){
  const {x,z}=d
  const reach=w.quality<.3?42:w.quality<.6?57:76
  const block=w.part(d.name+' · market',x,z,(f,b)=>square(f,b,d,i))
  w.extras.push({mesh:block,visible:p=>Math.abs(p.x-x)<reach&&Math.abs(p.z-z)<reach})
  const light=w.part(d.name+' · seal',x,z,f=>{
   f.jewel(0,0,0,.52,1.94,water)
   f.ring(0,0,0,.92,.06,lamp)
  },1,1,1,9.3)
  w.extras.push({mesh:light,visible:p=>!!(districtFlags(p,d)&64)})
  w.anim.push(t=>{light.rotation.y=t;light.position.y=9.3+.22*sin(t*2+i)})
  if(d.id==='saffron'||d.id==='kite'){
   const wheel=w.part(d.name+' · sails',x,z+1.86,f=>{
    for(let k=0;k<4;k++){
     const a=k*PI/2
     const p=(u,v)=>[u*cos(a)-v*sin(a),u*sin(a)+v*cos(a),0]
     f.rod(p(.09,0),p(2.73,0),.086,oak)
     f.quad(p(.64,.03),p(.82,.52),p(2.73,.96),p(2.73,.03),d.silk)
    }
    f.jewel(0,0,0,.29,.59,gold)
   },1,1,1,4.22)
   w.anim.push(t=>{wheel.visible=block.visible;wheel.rotation.z=t*.52})
  }
  const cache=w.part(d.name+' · cache',d.cache.x,d.cache.z,f=>{
   for(let j=-1;j<=1;j++)f.jewel(j*.45,.48,.2*j*j,.22,1.05-.33*j*j,lamp,5)
  })
  w.extras.push({mesh:cache,visible:p=>cacheVisible(p,d)})
 }
}
