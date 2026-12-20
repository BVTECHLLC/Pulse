import {workspace} from './compiler.js'
import {plots} from '../map.js'
import {exhibits,museum} from '../homestead.js'
import {tuning} from '../voyage.js'

const {sin,cos,PI}=Math
const brass='#efb951',oak='#b96f46',bark='#684251',jade='#268e83',blue='#4355a8',stone='#486077'
const light=[1.64,1.13,.42],aqua=[.29,1.4,1.53],rose='#f47792',cream='#ffefc9'
function base(f){
 for(const [i,c] of [stone,brass,stone].entries())f.spire(0,.04+i*.09,0,.51-i*.045,.1,c,.48-i*.045,8)
 f.spire(0,.33,0,.4,.04,brass,0,8)
}
function pennant(f){
 f.spire(0,0,0,.26,.32,stone,.14,8)
 f.spire(0,.31,0,.072,2.33,oak,.055)
 f.jewel(0,2.71,0,.106,.32,light)
 f.rod([-.19,2.43,0],[.85,2.43,0],.04,brass)
 for(let i=0;i<6;i++){
  const at=(n,y)=>[.07+n*.12,y,.082*sin(n*1.3)]
  const end=n=>1.27+.093*Math.abs(n-3)
  f.quad(at(i,2.43),at(i+1,2.43),at(i+1,end(i+1)),at(i,end(i)),i===0||i===5?brass:blue)
 }
 f.jewel(.422,1.958,.064,.166,.528,light,4)
}
function arch(f){
 for(const s of [-1,1]){
  const x=.76*s
  f.spire(x,0,0,.21,.37,stone,.16)
  f.spire(x,.36,0,.106,1.61,oak,.096)
  for(let j=0;j<15;j++){
   const a=j*1.2
   f.jewel(x+sin(a)*.122,.44+j*.102,cos(a)*.12,.094,.177,j%2?jade:'#9ebf69')
  }
 }
 const point=t=>[cos(t)*.76,1.96+sin(t)*.67,0]
 for(let i=0;i<14;i++){
  const a=PI*i/14,pos=point(a)
  f.rod(pos,point(a+PI/14),.112,jade,.11,6)
  f.jewel(pos[0],pos[1],.11,.123,.22,i%3?rose:cream)
 }
 f.ring(0,2.36,0,.16,.16,brass,12)
 f.jewel(0,2.34,0,.081,.193,light)
}
function boardwalk(f){
 for(let j=-4;j<=4;j++)f.box(0,.028,j*.207,1.91,.087,.195,j%2?oak:'#d89258')
 for(const x of [-.81,.81]){
  for(const z of [-.81,.81]){
   f.spire(x,.1,z,.089,.58,bark,.085)
   for(const y of [.54,.59,.68])f.spire(x,y,z,.097,.037,brass,.097)
   f.jewel(x,.749,z,.081,.127,light)
  }
  for(let i=-4;i<4;i++){
   const pt=i=>[x,.405+i*i*.011,.2*i]
   f.rod(pt(i),pt(i+1),.023,cream)
  }
 }
}
function guardian(f){
 base(f)
 f.spire(0,.34,0,.266,.45,brass,.183)
 f.jewel(0,1.01,0,.34,.72,brass)
 f.jewel(0,1.39,0,.21,.332,cream)
 f.jewel(0,1.015,.254,.151,.326,aqua)
 for(const s of [-1,1]){
  f.rod([s*.123,1.48,0],[s*.211,1.782,0],.059,brass,.008)
  for(let i=0;i<5;i++){
   f.rod([s*.147,1.05-i*.074,-.014],[s*(.81-i*.049),1.698-i*.176,-.264],.109,i%2?brass:cream,.01)
  }
 }
}
function gallery(f,types){
 f.box(0,.047,0,2.84,.26,.65,stone)
 f.box(0,.31,0,2.79,.087,.631,brass)
 f.box(0,.397,0,2.711,.226,.51,bark)
 f.box(0,.626,0,2.967,.107,.714,oak)
 f.box(0,.734,-.225,2.634,1.012,.061,'#224465')
 f.box(0,1.731,0,2.953,.118,.718,brass)
 f.box(0,1.85,0,3.038,.087,.766,jade)
 for(const s of [-1,1]){
  f.spire(1.368*s,.38,0,.089,1.61,bark,.089)
  f.jewel(1.368*s,2.073,0,.126,.268,light)
 }
 for(let i=0;i<6;i++){
  const x=(i-2.5)*.427,t=tuning.catalog[i]
  f.spire(x,.738,0,.184,.101,types.has(t)?brass:stone,.157)
  if(!types.has(t)){
   f.ring(x,1.21,-.17,.119,.119,'#62728a',9)
   continue
  }
  const accent=[aqua,light,[1.3,.39,.51],aqua,light,[1.08,.55,1.4]][i]
  if(t==='fish'||t==='creature'){
   f.jewel(x,1.16,0,.136,.409,accent)
   for(const s of [-1,1])f.tri([x,1.362,0],[x+s*.14,1.542,0],[x,1.495,.069],brass)
  }else{
   f.ring(x,1.238,-.067,.193,.263,brass,10)
   f.jewel(x,1.235,0,.132,.405,accent,4+i)
  }
 }
}
function render(p,donated,ready){
 const w=workspace('Museum & gardens'), {f}=w
 gallery(f.at(museum.x,11.9),donated)
 for(const {kind,x,z,angle} of p.furniture){
  const g=f.at(x,z,angle*PI/180)
  if(kind==='banner')pennant(g)
  if(kind==='dock')boardwalk(g)
  if(kind==='trophy')guardian(g)
  if(kind==='arch')arch(g)
  if(kind==='brazier'){
   base(g)
   g.spire(0,.31,0,.226,.59,jade,.183,8)
   g.spire(0,.9,0,.244,.23,brass,.47,8)
   g.spire(0,1.13,0,.48,.093,bark,.427,8)
   const flame=w.part('Starfire',x,z,h=>{
    h.jewel(0,.198,0,.279,.759,aqua)
    for(let i=0;i<5;i++)h.jewel(.192*sin(i*1.257),.181,.192*cos(i*1.257),.105,.502,light)
   },1,1,1,1.221,0,false)
   w.anim.push(t=>{flame.scale.y=.93+.119*sin(t*7+x)+.086*cos(t*11+z);flame.rotation.y=t*1.13})
  }
  if(kind==='sprinkler'){
   base(g)
   g.spire(0,.3,0,.108,.68,jade,.101)
   const head=w.part('Rainwheel',x,z,h=>{
    h.jewel(0,.064,0,.18,.31,aqua)
    for(let i=0;i<3;i++){
     const a=h.rotate(i*2*PI/3)
     a.rod([0,.02,0],[.409,.088,0],.057,brass)
     for(let j=1;j<=10;j++)a.jewel(.42+j*.064,.093+j*.083-j*j*.017,.02*j,.031,.064,aqua)
    }
   },1,1,1,.97,0,false)
   w.anim.push(t=>{head.rotation.y=t*2.42+x})
  }
 }
 if(ready.length){
  const glints=w.part('Harvest stars',0,0,h=>{
   for(const id of ready){
    const pad=plots[id]
    for(let a=0;a<3;a++)h.jewel(pad.x+.54*sin(a*2.09),1.05+.24*sin(id+a),pad.z+.55*cos(a*2.09),.056,.193,light)
   }
  },1,1,1,0,0,false)
  w.anim.push(t=>{glints.position.y=.095*sin(t*2.37)})
 }
 return w.finalize()
}
export class HomesteadLayer{
 constructor(parent){this.parent=parent}
 update(s,dt){
  const p=s.self
  const types=new Set(Object.keys(p.donated||{}).map(key=>exhibits[key]?.type))
  const ready=plots.filter(q=>p.plots[q.id].ready).map(q=>q.id)
  const key=JSON.stringify([p.furniture,[...types],ready])
  if(this.key!==key){
   this.dispose()
   this.group=render(p,types,ready)
   this.key=key
   this.parent.add(this.group)
  }
  this.group.userData.update(s.time,dt,p)
 }
 dispose(){
  if(!this.group)return
  const mats=new Set()
  this.group.removeFromParent()
  this.group.traverse(o=>{if(o.isMesh){o.geometry.dispose();mats.add(o.material)}})
  for(const m of mats)m.dispose()
  this.group=null;this.key=null
 }
}
