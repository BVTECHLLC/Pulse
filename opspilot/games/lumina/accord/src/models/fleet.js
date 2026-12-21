import * as T from 'three'
import {skinFor,dyes,fleetStats} from '../fleet.js'
const gold=0xffc15f,ink=0x142336,ivory=0xfff5dc
const {sin,cos,PI}=Math

// Keep each embroidered emblem on the moving spar. A model has a front and
// back relief so the helm and a passing player both see the same design.
function insignia(part,q){
 return part('Insignia · '+q.name,({oval,beam,gem,push})=>{
  const c=q.glow
  for(const side of [-1,1]){
   const z=side===1?.398:.14
   const pin=(x,y,d=0)=>[x,1.95+y,z+side*d+y*.16]
   const ball=(color,x,y,w,h=w,d=.1)=>oval(color,...pin(x,y,d),w,h,.056)
   const tri=(color,a,b,c,d=.1)=>push(color,...[a,b,c].map(([x,y])=>pin(x,y,d)))
   ball(ink,0,0,.445,.444,0)
   for(let i=0;i<14;i++){
    const a=PI*i/7,b=PI*(i+1)/7
    beam(gold,pin(.427*sin(a),.427*cos(a),.023),pin(.427*sin(b),.427*cos(b),.023),.019)
   }
   if(q.id==='kitten'){
    ball(c,0,-.038,.277,.228)
    for(const s of [-1,1]){
     tri(c,[s*.26,0],[s*.245,.277],[s*.038,.095])
     ball(ink,s*.112,-.008,.035,.052,.162)
     for(const y of [-.091,-.042])beam(ivory,pin(s*.15,y,.16),pin(s*.345,y*1.48,.16),.012)
    }
    tri(0xdc507d,[-.055,-.059],[.055,-.059],[0,-.124],.177)
   }else if(q.id==='yule'){
    for(let i=0;i<3;i++){
     const r=.29-i*.051,h=-.239+i*.139
     tri(c,[-r,h],[r,h],[0,h+.251],.069+i*.013)
     ball(0xf73851,i%2?.09:-.072,h+.047,.034)
    }
    gem(gold,...pin(0,.313,.13),.06,.089,.04)
   }else if(q.id==='bloom'){
    for(let i=0;i<6;i++)ball(c,sin(i*PI/3)*.191,cos(i*PI/3)*.191,.104)
    ball(gold,0,0,.107,.107,.166)
   }else if(q.id==='pearl'){
    ball(c,0,0,.22,.147)
    tri(c,[-.15,0],[-.295,.146],[-.295,-.146]);ball(ink,.12,.029,.032,.032,.158)
    ball(ivory,.214,.188,.049)
   }else if(q.id==='tempest'){
    tri(c,[.08,.335],[-.202,-.052],[.098,-.052])
    tri(gold,[-.097,.062],[.216,.062],[-.087,-.34],.112)
   }else if(q.id==='ember'){
    ball(c,0,-.086,.213,.205)
    tri(c,[-.19,-.056],[-.016,.34],[.147,-.062])
    tri(ivory,[-.102,-.179],[.087,.145],[.1,-.186],.162)
   }else{
    for(const s of [-1,0,1]){
     tri(gold,[-.17,-.136],[.17,-.136],[s*.294,.306-Math.abs(s)*.158])
     ball(c,s*.294,.306-Math.abs(s)*.158,.038)
    }
    beam(c,pin(-.157,-.201,.13),pin(.157,-.201,.13),.031)
   }
  }
 })
}
function prow(part,q){
 return part('Figurehead · '+q.name,({beam,oval,gem})=>{
  const c=q.glow
  if(q.id==='kitten'){
   oval(c,0,1.035,2.34,.296,.283,.256)
   for(const s of [-1,1]){
    gem(c,s*.211,1.234,2.34,.12,.212,.121)
    oval(ink,s*.12,1.08,2.564,.038,.063,.026)
    for(let j=0;j<3;j++)beam(ivory,[s*.14,1,2.57],[s*.43,.91+.088*j,2.5],.016)
   }
  }else if(q.id==='yule'){
   for(let j=0;j<3;j++)beam(0x109260,[0,.834+j*.198,2.343],[0,1.25+.198*j,2.343],.355-.071*j,.004)
   gem(gold,0,1.647,2.34,.12,.157,.12)
   for(let i=-5;i<=5;i++)oval([0xff425b,ivory,0x75ff93][(i+6)%3],i*.202,1.033+.06*i*i/25,1.21,.059,.077,.059)
  }else for(const s of [-1,1])for(let i=0;i<4;i++){
   const x=s*(.22+i*.126)
   beam(i%2?gold:c,[s*.086,.692,2.246],[x,1.643-i*.16,2.32-i*.167],.095,.01)
  }
 })
}
function guns(part,n){
 return part('Deck cannon '+n,({beam,box,gem})=>{
  box(0x743c2a,0,-.172,.16,.451,.164,.578)
  beam(ink,[0,0,-.2],[0,.087,.83],.214,.143)
  beam(0x080c1c,[0,.087,.785],[0,.091,.893],.116)
  for(const z of [-.075,.711])beam(gold,[0,z*.081+.016,z],[0,z*.081+.026,z+.108],.207)
  for(let i=0;i<n;i++)beam(0x73fff7,[0,.035+i*.012,.136+i*.149],[0,.037+i*.012,.19+i*.149],.206)
  for(const s of [-1,1])gem(gold,s*.227,-.08,.041,.055,.107,.106)
 })
}
function plates(part,n){
 return part('Hull plating '+n,({box,gem})=>{
  for(const s of [-1,1])for(let i=0;i<2*n;i++){
   const z=-.365+(i%2?1:-1)*(.161+.306*Math.floor(i/2)),x=s*(1.055-.093*Math.abs(z+.36))
   box(0x435976,x,.146,z,.072,.384,.285)
   box(gold,x,.338,z,.094,.04,.298)
   gem(0xacffff,x+s*.057,.152,z,.048,.088,.066)
  }
 })
}
// Copy color buffers only once per vessel. Repainting never changes a peer's boat.
export function rig(part,hull,boat,sail,pennant,compass){
 const originals=[boat,sail,pennant].map(mesh=>{
  const source=mesh.geometry.attributes.color
  mesh.geometry=mesh.geometry.clone()
  return {mesh,source}
 })
 let lastSkin,lastDye,lastCannon,lastArmor,crest,figure,armor,cannons=[],deployed=0,sinking=0,kick=0,bearing
 function paint(q,dye){
  const trim=dyes[dye]||q.trim
  const colors=new Map([[0x107575,trim],[0x115268,trim],[0xdc4050,trim],[0x6eecd9,q.glow],[0xfff0ce,q.sail]])
  const tmp=new T.Color()
  for(const {mesh,source} of originals){
   const dest=mesh.geometry.attributes.color
   for(let i=0;i<source.count;i++){
    tmp.fromBufferAttribute(source,i)
    const target=colors.get(tmp.getHex())
    if(target!==undefined)tmp.setHex(target)
    dest.setXYZ(i,tmp.r,tmp.g,tmp.b)
   }
   dest.needsUpdate=true
  }
 }
 return {
  dispose(){for(const {mesh} of originals)mesh.geometry.dispose()},
  fire(yaw){bearing=yaw;kick=.28},
  update(a,dt,yaw){
   const f=a.fleet||{},d=a.duel
   const {armor:n,cannon:m}=a.inv?fleetStats(a):{armor:f.armor||0,cannon:f.cannon||0}
   if(f.skin!==lastSkin||f.dye!==lastDye||lastCannon===undefined){
    const q=skinFor(f.skin)
    crest?.removeFromParent();figure?.removeFromParent()
    compass.visible=q.id==='star'
    if(!compass.visible){crest=insignia(part,q);sail.add(crest);figure=prow(part,q);hull.add(figure)}
    paint(q,f.dye);lastSkin=f.skin;lastDye=f.dye
   }
   if(n!==lastArmor){
    armor?.removeFromParent()
    if(n){armor=plates(part,n);hull.add(armor)}
    lastArmor=n
   }
   if(m!==lastCannon){
    for(const g of cannons)g.removeFromParent()
    cannons=[guns(part,m),guns(part,m)];hull.add(...cannons);lastCannon=m
   }
   deployed=T.MathUtils.clamp(deployed+(d?.naval?1:-1)*dt*2.7,0,1)
   sinking=T.MathUtils.clamp(sinking+(d?.naval&&d.hp===0?.69:-2.8)*dt,0,1)
   hull.position.y-=sinking*sinking*4.3
   hull.rotation.x+=sinking*.78
   hull.rotation.z-=sinking*.57+kick*.27
   if(d?.naval&&d.hp<d.maxHp*.34)hull.rotation.z-=.126
   for(let i=0;i<2;i++){
    const g=cannons[i],side=i?1:-1
    g.visible=deployed>.01
    g.scale.setScalar(.01+deployed*.99)
    const target=(kick>0?bearing:d?.aim)??yaw+side*PI/2
    g.rotation.y=target-yaw
    g.position.set(side*(.65+deployed*.483)-kick*sin(g.rotation.y),.138+.576*deployed,.009-kick*cos(g.rotation.y))
   }
   kick=Math.max(0,kick-dt)
  }
 }
}

// Use the existing finite effects pools so a scatter volley has a fixed GPU cost.
export function navalEvent(view,e,audio){
 const {fx}=view,{x,z}=e
 if(e.type==='broadside'){
  view.actors.get(e.who)?.userData.fire?.(e.yaw)
  for(const side of [-1,1]){
   const a=view.actors.get(e.who)?.rotation.y||0
   const u=x+sin(e.yaw)*.91+side*cos(a)*1.133,v=z+cos(e.yaw)*.91-side*sin(a)*1.133
   fx.spray(u,.82,v,'fireball',4,0xffaf3e,1.3,1.5,.51,.24,2)
   fx.spray(u,.85,v,'smoke',4,0x8c9cad,.94,1.9,.45,.76,.3)
  }
  if(!view.profile.reduceMotion&&e.who===view.state.self.id)view.shake=.123
  audio.play('explosion')
 }else if(e.type==='splash'||e.type==='founder'){
  const sank=e.type==='founder'
  fx.mark(x,.23,z,2,sank?4.5:2.1,0x9bf6ff,.74)
  fx.spray(x,.28,z,'shard',sank?24:12,0xa0eaff,2.5,sank?8:4,.135,.94,10)
  if(sank||e.impact){
   fx.spray(x,.47,z,'glow',5,0xff9228,1.8,2.9,1.15,.42,1.8)
   fx.spray(x,.4,z,'shard',sank?22:9,0x995438,3.2,6.2,.21,1.2,11)
   fx.spray(x,.64,z,'smoke',5,0x534661,1.55,2.57,.91,1.26,.41)
  }
  audio.play(sank?'explosion':'water')
 }else return false
 return true
}
export function navalShots(fx,s){
 for(const b of s.duelShots||[]){
  const tint=b.who===s.self.id?0x80fff4:0xff9c50
  fx.shards.put(b.x,b.y,b.z,.295,.294,.295,0xffedb5)
  for(let i=0;i<6;i++){
   const size=.94-i*.142
   fx.lightSprites.put(b.x-b.vx*.015*i,b.y,b.z-b.vz*.015*i,size,size,1,tint,0,0,0,0,0,.9-.116*i)
  }
 }
}
