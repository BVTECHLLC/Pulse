import {patrols} from '../corsairs.js'

const {PI,cos,sin}=Math
const tar='#16203a',bone='#fdf2d3',brass='#c99158',red='#bf1d4a',fire=[1.63,.25,.15]
const tau=PI*2

// A salvaged yardarm anchored in a cask. Each station shares these meshes.
// The hooked pennant is visible well before the ship enters cannon range.
function mast(g){
 g.spire(0,-.61,0,.51,.95,tar,1.08,9)
 g.spire(0,.34,0,1.08,.28,brass,.91,9)
 g.spire(0,.62,0,.91,.31,tar,.44,9)
 g.spire(0,.88,0,.15,5.4,'#673943',.07,8)
 g.rod([-1.74,3.91,0],[1.74,3.91,0],.095,brass)
 for(const side of [-1,1]){
  g.rod([side*.89,.38,0],[0,3.82,0],.038,bone)
  g.rod([side*1.43,3.91,0],[0,5.01,0],.034,brass)
  g.rod([side*1.53,3.91,0],[side*1.53,3.11,0],.034,brass)
  g.jewel(side*1.53,3.08,0,.21,.73,fire)
  g.spire(side*1.53,3.34,0,.33,.24,tar)
 }
 // Overlaid crossed harpoons match the emblem on the boarding frigate.
 g.box(0,1.65,0,1.77,2.25,.07,tar)
 for(const side of [-1,1]){
  g.tri([side*.87,1.71,0],[0,1.71,0],[side*.87,1.1,0],red)
  g.rod([-.68*side,2.03,0],[.65*side,3.35,0],.083,bone)
  g.tri([.33*side,3.41,.08],[.73*side,3.51,.08],[.65*side,3.13,.08],fire)
 }
 const v=(a,k)=>[a*3.4,6.08-.45*a-k*(1.22-.34*a),.24*sin(a*8)]
 for(let i=0;i<8;i++){
  const a=i/8,b=(i+1)/8
  g.quad(v(a,0),v(b,0),v(b,1),v(a,1),i<2?tar:red)
 }
 for(const k of [0,1])g.tri(v(1,k),v(1,.5),[4.37,5.41-k*1.2,.42],red)
 g.jewel(0,6.25,0,.25,.83,fire)
}

function perimeter(g){
 // The perimeter is generated at radius 1 and scaled to the host trigger.
 for(let i=0;i<40;i++){
  const b=g.rotate(i*tau/40)
  const h=i%5===0?.45:.13
  b.tri([-.039,.045,1],[.039,.045,1],[0,h,.948],fire)
  if(i%5===0){
   b.jewel(0,.31,1,.016,.78,fire)
   b.spire(0,-.32,1,.023,.56,tar,.019,6)
  }
 }
}

export function blackwake(w){
 const post=w.part('Blackwake mast',0,0,mast,1,1,1,0,0,false)
 const rim=w.part('Blackwake perimeter',0,0,perimeter,1,1,1,0,0,false)
 patrols.forEach((q,i)=>{
  const mark=i?post.clone():post,ring=i?rim.clone():rim
  if(i)w.scene.add(mark,ring)
  mark.name=q.name+' · pennant'
  ring.name=q.name+' · boundary'
  mark.position.set(q.x,0,q.z)
  ring.position.set(q.x,0,q.z)
  ring.scale.set(q.r,1,q.r)
  w.anim.push((t,dt,p,cam)=>{
   const show=p&&!p.duel&&!p.catalog?.['corsair:'+q.id]&&(p.x-q.x)**2+(p.z-q.z)**2<(q.r+69)**2
   mark.visible=ring.visible=!!show
   if(!show)return
   mark.position.y=.11*sin(t*1.7+i)
   mark.rotation.z=.036*cos(t*1.3+i)
   const view=cam?.position||p
   mark.rotation.y=Math.atan2(view.x-q.x,view.z-q.z)
  })
 })
}
