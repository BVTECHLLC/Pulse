// The Outer Waters seen from the shore. Town facades and sentry towers are
// built from the very footprints tested by the steering and combat systems.
import * as T from 'three'
import {frontierSolids} from '../frontier-solids.js'
import {outer,caveOpen} from '../frontier.js'
import {dockResident} from './frontier-folk.js'
import {rosette,cobble} from './detail.js'
import {lantern,windowLight,pot} from './honeybell/village.js'
import {star,garland,wreath} from './honeybell/winter.js'

const {PI,sin,cos,abs}=Math,tau=2*PI
const ink='#20223b',linen='#fff2d0',gold='#edb44c',brass='#bd7045',bark='#653d39'
const pearl=[1.22,1.33,1.56],honey=[1.64,1.08,.39],red=[1.72,.23,.083]
export const themes={
 rime:{wall:'#a7cee4',roof:'#26799b',trim:'#d7edff',slate:'#355379',light:[.39,1.42,1.69],path:'#9ac9d9'},
 cinder:{wall:'#7e4655',roof:'#b53b4d',trim:'#df9050',slate:'#42304d',light:[1.73,.51,.19],path:'#8c5a58'},
 falls:{wall:'#f4d896',roof:'#197362',trim:'#a6d66d',slate:'#254e4b',light:[.31,1.56,.93],path:'#a3ae76'},
 solar:{wall:'#eec68c',roof:'#14869b',trim:'#f9d466',slate:'#36577f',light:[1.65,1.24,.38],path:'#e1a879'},
 orbit:{wall:'#6964a7',roof:'#47427e',trim:'#f6bd93',slate:'#262e60',light:[.79,.53,1.65],path:'#736faf'}
}
const up=[0,1,0],front=[0,0,1]
function dome(g,y,r,t){
 for(let j=0;j<6;j++){
  const a=j*PI/12,d=a+PI/12
  g.spire(0,y+r*sin(a),0,r*cos(a),r*(sin(d)-sin(a)),j===1?t.trim:t.roof,j===5?0:r*cos(d),12)
 }
 g.spire(0,y+r-.13,0,.17,.94,gold,.022)
 g.jewel(0,y+r+.34,0,.21,.41,t.light)
}
function conifer(g,h){
 g.spire(0,0,0,.32,h*.75,bark,.13)
 for(let j=0;j<3;j++){
  const a=h*(.21+.19*j),r=h*(.24-.048*j)
  g.spire(0,a,0,r,h*.46,'#28586a',0,7)
  g.spire(0,a+.071*h,0,r*.91,h*.406,'#c7efff',0,7)
 }
}
function bell(g,y,z,r,t){
 g.spire(0,y,z,r,r*.47,gold,r*.7,9)
 g.spire(0,y+r*.47,z,r*.7,r*.86,brass,r*.52,9)
 g.spire(0,y+r*1.33,z,r*.52,r*.38,gold,0,9)
 g.jewel(0,y-.11*r,z,r*.27,.7*r,t.light)
}
function eaves(g,h,r,d,t){
 // Two creases and upturned tips give the Jade district a folded profile.
 const raised=t.id==='falls'
 for(const s of [-1,1]){
  const ridge=t.id==='rime'?2.19:1.19
  const point=(k,u)=>[k*(r+.22),h+u*ridge+(raised?.51*k*k*(1-u):0),s*(1-u)*(d+.28)]
  for(let j=0;j<12;j++){
   const a=j/6-1,c=a+1/6
   g.quad(point(a,0),point(a,1),point(c,1),point(c,0),t.id==='rime'?t.trim:t.roof,[0,.73,s*.66])
   g.rod(point(a,0),point(c,0),.077,t.trim)
   if(!(j%2))g.rod(point(a,0),point(a,1),.052,t.id==='rime'?linen:t.slate)
  }
  g.tri(point(s,0),point(s,1),[s*(r+.22),h,-s*(d+.28)],t.roof)
 }
 g.rod([-r-.36,h+(t.id==='rime'?2.19:1.19),0],[r+.36,h+(t.id==='rime'?2.19:1.19),0],.12,t.trim)
}
function shop(w,t,q,index){
 const g=w.f.at(q.x,q.z),r=q.w*.5,d=q.d*.5,h=3.12+(index%2)*.72
 g.box(0,-.19,0,q.w,h+.19,q.d,t.wall)
 g.box(0,.01,0,q.w+.06,.27,q.d+.06,t.slate)
 g.box(0,h-.24,0,q.w+.27,.25,q.d+.28,t.slate)
 g.box(0,h,0,q.w+.38,.08,q.d+.33,t.trim)
 for(const s of [-1,1]){
  const face=g.rotate(s===1?0:PI)
  face.box(0,.19,d+.052,1.25,2.07,.13,t.slate)
  face.box(0,.23,d+.125,.994,1.97,.07,t.roof)
  face.ring(0,1.51,d+.18,.27,.055,gold,8)
  face.jewel(-.32,.94,d+.19,.058,.128,gold)
  for(const k of [-1,1]){
   face.box(k*(r-.108),.09,d,.21,h-.13,.21,t.slate)
   face.box(k*.72,.19,d+.05,.108,h-.25,.16,t.trim)
   windowLight(face,k*1.63,.99,d+.071,.45,1.28,t.id==='orbit'?t.light:honey)
   if(!w.b.simple)pot(face,k*2.24,d+.097,.2,w.rng)
   face.rod([k*.83,h-.62,d+.064],[k*1.48,h-.28,d+.064],.088,t.slate)
  }
  if(index%2===0)for(let i=0;i<11;i++){
   const a=(i-5.5)*.421,b=a+.421,col=i%2?t.roof:linen
   face.quad([a,2.71,d],[b,2.71,d],[b,2.35,d+.78],[a,2.35,d+.78],col,[0,.86,.51])
   face.tri([a,2.35,d+.78],[b,2.35,d+.78],[(a+b)/2,2.15,d+.78],col,front)
  }
 }
 if(t.id==='rime'||t.id==='falls'){
  eaves(g,h+.12,r,d,t)
  if(t.id==='rime'){
   garland(g,r,h-.17,d+.22,.27,17)
   wreath(g,0,1.54,d+.221,.38)
   g.box(-1.82,h,0,.68,2.84,.61,t.slate)
   g.box(-1.82,h+2.77,0,.83,.17,.73,linen)
  }else{
   g.box(0,h+.92,0,2.66,1.24,1.2,t.wall)
   eaves(g,h+2.15,1.56,.73,t)
   for(const x of [-1,0,1])windowLight(g,x,h+1.19,.63,.19,.71)
   for(const x of [-2.51,2.51])lantern(g,x,h+.14,d+.19,1.7)
  }
 }else if(t.id==='cinder'){
  // Copper vent caps, riveted stacks and the low glow of a glass kiln.
  for(let i=-1;i<=1;i++){
   const x=i*1.51,y=h+.66+(i+1)*.64
   g.spire(x,h,0,.71,y-h,t.slate,.53,8)
   g.spire(x,y,0,.69,.39,brass,.64,8)
   g.spire(x,y+.39,0,.65,.12,red,0,8)
   for(let k=0;k<4;k++)g.box(x+(k-1.5)*.241,y-.41,.507,.083,.315,.081,t.light)
  }
  g.ring(0,h-.22,d+.15,.58,.161,gold,8)
  g.jewel(0,h-.22,d+.21,.295,.76,t.light)
 }else{
  dome(g,h+.09,1.44,t)
  for(const x of [-2.14,2.14]){
   g.spire(x,h,0,.46,1.24,t.wall,.33,7)
   g.spire(x,h+1.24,0,.49,1.42,t.roof,.02,7)
   g.jewel(x,h+2.65,0,.11,.41,t.light)
  }
  if(t.id==='orbit')for(let j=0;j<5;j++)star(g,(j-2)*.78,h-.53+.19*sin(j*1.63),d+.22,.2)
 }
}
function tower(w,t,q){
 const g=w.f.at(q.x,q.z),h=q.z>0?5:8
 // A real south door in every sentry tower, including the hollow figs.
 const depth=t.id==='falls'?1.38:1.61
 g.box(0,.019,depth-.24,1.26,1.97,.55,t.slate)
 g.box(0,.068,depth+.054,.99,1.74,.082,t.roof)
 g.jewel(.31,.85,depth+.135,.081,.126,gold)
 g.jewel(0,1.41,depth+.143,.17,.472,t.light,4)
 g.box(0,.039,depth+.29,1.42,.12,.41,t.trim)
 if(t.id==='falls'){
  g.spire(0,0,0,1.39,3.9,bark,.56,7)
  for(let j=0;j<7;j++){
   const u=g.rotate(j*2.399),a=h+.98*sin(j*2.1)
   u.rod([0,2,0],[0,a,1.72],.39,bark,.21,6)
   u.jewel(0,a,1.71,1.68,2.3,t.roof,7)
   u.jewel(0,a+.71,1.71,1.27,1.71,t.trim)
   const L=2.38+.83*cos(3*j)
   u.chain([[0,a,2.42],[.24,a-.91,2.49],[0,a-L,2.57]],.043,t.roof)
   u.jewel(0,a-L,2.57,.16,.46,j%2?honey:t.light)
  }
  return
 }
 g.spire(0,.01,0,1.64,.57,t.slate,1.46,8)
 g.spire(0,.58,0,1.41,h-.58,t.wall,1.13,8)
 g.spire(0,h-.32,0,1.53,.41,t.slate,1.67,8)
 g.spire(0,h+.09,0,1.67,.116,t.trim,1.72,8)
 for(let j=0;j<8;j++){
  const u=g.rotate(PI*j/4)
  u.rod([0,.56,1.37],[0,h,1.15],.113,t.trim)
  u.jewel(0,h*.58,1.38,.16,1.54,t.light)
 }
 if(t.id==='orbit'||t.id==='solar')dome(g,h+.24,1.54,t)
 if(t.id==='rime'){
  for(const x of [-.81,.81])g.spire(x,h,0,.24,2.81,t.slate,.16,7)
  g.spire(0,h+2.81,0,1.61,2.6,t.trim,0,8)
  g.rod([0,h+1.33,0],[0,h+2.87,0],.063,gold)
  bell(g,h+.76,0,.67,t)
  for(let i=0;i<12;i++)g.rotate(i*PI/6).spire(0,h,1.62,.127,-.53-.28*sin(i*4.81),t.light)
 }
 if(t.id==='cinder'){
  g.spire(0,h+.2,0,1.711,.16,red,0,8)
  const fire=w.part('Kiln flame',q.x,q.z,m=>{
   for(let i=0;i<13;i++){
    const k=m.rotate(i*2.4)
    k.rod([0,0,.73],[0,1.14+sin(i*3.7)*.84,.34],.28,i%2?red:honey,.015,5)
   }
  },1,1,1,h+.26,0,false)
  w.anim.push(time=>{fire.rotation.y=time;fire.scale.y=1+.23*cos(6*time+q.x)})
 }
}
function paving(w,t){
 const {f,b,rng}=w
 // Path inlays stop below the skiff marker and combat telegraphs.
 for(let j=0;j<36;j++){
  const z=19.43-j*1.16
  for(let k=-2;k<=2;k++){
   const x=k*1.16+(j%2?.261:-.261)
   cobble(b,rng,x,z,1.13,1.12,j%4===1&&k%2?t.wall:t.path,.015)
  }
  if(j<4)for(let k=3;k<20;k++)for(const s of [-1,1])cobble(b,rng,s*k*1.18,z,1.16,1.09,t.path,.016)
  for(const s of [-1,1]){
   f.box(3.12*s,.026,z,.124,.014,1.12,t.slate)
   if(j%3===1)f.box(3.12*s,.041,z,.108,.011,.71,t.trim)
  }
 }
 f.box(0,.036,15,47,.015,.32,t.slate)
 f.box(0,.055,15,47,.011,.07,t.light)
 for(const x of [-4.6,4.6]){
  f.spire(x,0,15,.147,3.3,t.slate,.109)
  lantern(f,x,3.27,15,1.87)
  f.jewel(x,3.72,15,.127,.45,t.light)
 }
 rosette(f,6.66,[t.slate,t.trim,t.light],-11,.067)
 for(let j=0;j<(b.simple?64:178);j++){
  const x=(j%2?-1:1)*(4+rng()*18.5),z=13.6-rng()*34.8
  if(Math.hypot(x-t.cave.x,z-t.cave.z)<2.25||t.sites.some(q=>Math.hypot(x-q.x,z-q.z)<1.44))continue
  const m=f.at(x,z,j)
  if(t.id==='falls'){
   for(let k=0;k<4;k++)m.rotate(k*1.58).tri([-.14,.021,0],[.16,.021,0],[0,.24+.14*sin(k),.51],k%2?t.trim:t.roof)
   m.jewel(0,.19,0,.112,.184,j%3?'#eb7399':honey)
  }else if(t.id==='cinder'){
   m.tri([-.26,.027,-.52],[.45,.028,.66],[.12,.028,.09],j%4?t.slate:t.light,up)
  }else{
   m.spire(0,0,0,.17,.11+rng()*.173,j%7?t.trim:t.light,.024,5)
  }
 }
 w.flush(b,t.town+' · streets',false)
}

// One scrolling surface per cascade. The impact foam and the narrow streaks
// belong to the same draw, including on the reduced-detail renderer.
function cascade(w,x,z,height,width,hot){
 const phase={value:x*.27}
 const mat=new T.ShaderMaterial({
  uniforms:{phase,deep:{value:new T.Color(hot?0x8a2220:0x168b9f)},rim:{value:new T.Color(hot?0xffb448:0xd8ffff)}},
  side:T.DoubleSide,
  vertexShader:`varying vec2 flow;
   void main(){
    flow=uv;
    vec3 v=position;
    v.z+=1.6*sqrt(max(.0,1.-uv.y))+.11*sin(uv.x*37.);
    gl_Position=projectionMatrix*modelViewMatrix*vec4(v,1.);
   }`,
  fragmentShader:`uniform float phase; uniform vec3 deep,rim; varying vec2 flow;
   void main(){
    float x=flow.x, f=flow.y+phase;
    float striation=.28*sin(x*43.+sin(f*8.))+.17*cos(7.*f-x*116.)+.22*sin(24.*f+x*77.);
    float mist=1.-smoothstep(.0,.13,flow.y+striation*.067);
    float edge=smoothstep(.35,.5,abs(x-.5));
    gl_FragColor=vec4(mix(deep,rim,clamp(.42+striation+mist+edge,.0,1.)),1.);
    #include <colorspace_fragment>
   }`
 })
 const river=new T.Mesh(new T.PlaneGeometry(width,height,23,9),mat)
 river.position.set(x,height*.5-.17,z)
 river.name=hot?'Magma spillway':'Veil of water';w.scene.add(river)
 const spray=w.part('Foaming basin',x,z+1.71,f=>{
  for(let i=0;i<23;i++)f.jewel(width*.49*sin(i*2.4),.31+.26*cos(i),.68*cos(i*1.7),.41,.86+.34*cos(i*3.71),hot?red:i%3?pearl:'#55d4d1')
 },1,1,1,0,0,false)
 w.anim.push(time=>{
  phase.value=x*.27+time*(hot?.16:.59)
  spray.scale.y=.9+.18*cos(4.3*time+x);spray.position.x=x+.16*sin(2.1*time)
 })
}
function cliffside(w,t){
 const f=w.f,hot=t.id==='cinder'
 for(const s of [-1,1]){
  for(let j=0;j<4;j++){
   const x=(j*6.1+2.91)*s,h=(hot?13:10)+4.4*cos(j*2.4+s)
   f.spire(x,-2,-29,5.42,h+2,t.slate,4.1,7)
   f.spire(x,h,-29,4.14,1.19,hot?'#8b3a43':t.trim,3.86,7)
   f.spire(x,h+1.19,-29,3.86,.22,hot?red:t.roof,0,7)
   if(j===1||!j||j===3&&!w.b.simple)cascade(w,x,-25.27,h+1.37,j===0?5.22:3.19,hot)
   if(!hot)for(let k=0;k<4;k++){
    const g=f.at(x+2.36*sin(k*2.4),-29+.84*cos(k))
    g.rod([0,h+1,0],[.47,h+4.11,0],.44,bark,.21,6)
    g.jewel(.47,h+4.11,0,2.44,3.47,k%2?t.roof:t.trim,8)
   }
  }
 }
 if(hot){
  f.spire(0,-1,-46,21,27,'#463351',6.49,11)
  f.spire(0,26,-46,6.49,2.2,'#a9484f',5.43,11)
  f.spire(0,28.2,-46,5.43,.13,red,0,11)
  for(let i=0;i<7;i++){
   const g=f.at(0,-46).rotate(i*tau/7)
   g.chain([[0,28.4,5.54],[.31,26,6.71],[-.59,18.2,11.44],[1.01,10,16.1]],.38,red)
  }
  const sparks=w.part('Vents',0,-46,g=>{
   for(let i=0;i<23;i++)g.rotate(i*2.4).jewel(0,.37*i,4.56+.51*sin(i),.138,1.53+.74*cos(i),i%2?red:honey)
  },1,1,1,28,0,false)
  w.anim.push(time=>{sparks.rotation.y=time*.34;sparks.position.y=27+1.89*sin(2.11*time)})
 }else{
  // A high footbridge joins two terraces, entirely beyond the combat field.
  for(let j=-13;j<=13;j++){
   const y=9.8+.021*j*j
   f.box(j,y,-22.99,.98,.27,1.33,bark)
   f.spire(j,y,-22.36,.072,1.42,bark,.067)
   if(j<13)f.rod([j,y+1.23,-22.36],[j+1,11.03+.021*(j+1)**2,-22.36],.054,linen)
   if(!(j%3))lantern(f,j,y+1.67,-22.36,1.47)
  }
 }
}
function icegate(w,t){
 const {f,part,anim}=w
 for(const s of [-1,1]){
  for(let j=0;j<6;j++){
   const x=s*(5.91+j*3.08),h=12+6.82*cos(j*2.47)
   f.spire(x,-1,-26,2.58,h,t.roof,1.61,7)
   f.spire(x,h-1,-26,1.68,6.24,t.trim,0,7)
   f.jewel(x,h*.61,-24.04,.491,h*.52,t.light)
   if(j%2)conifer(f.at(x,-23.79),h*.63)
  }
 }
 const p=(j,r)=>[sin(j*PI/26)*r,4.61+cos(j*PI/26)*r,-24.66]
 for(let i=-13;i<13;i++){
  f.rod(p(i,6.21),p(i+1,6.21),.83,t.roof,.83,8)
  f.rod(p(i,7.06),p(i+1,7.06),.38,t.trim,.38,6)
  f.rod(p(i,5.61),p(i+1,5.61),.14,t.light)
  const [x,y,z]=p(i+.5,6.08)
  f.spire(x,y,z,.28,-1.41-.71*sin(i*1.4),t.trim,.031,6)
 }
 const chime=part('Great bell of Bellglass',0,-24.26,g=>{
  g.rod([0,-2.41,0],[0,0,0],.21,gold)
  bell(g,-5.59,0,2.12,t)
 },1,1,1,9.25)
 anim.push(time=>{chime.rotation.z=.29*sin(time*.92)})
}
function palace(w,t){
 const night=t.id==='orbit',f=w.f
 for(let i=-4;i<=4;i++){
  const x=i*5.42,z=-27-.51*abs(i),h=i?6+2.1*(abs(i)%3):14
  const g=f.at(x,z)
  g.spire(0,-1,0,3.15,h+1,t.slate,2.73,10)
  for(let k=0;k<10;k++){
   const y=g.rotate(k*tau/10)
   y.spire(0,0,2.74,.44,h,t.wall,.33,7)
   y.spire(0,h-.41,2.74,.54,.41,t.trim,.61,7)
   y.jewel(0,h*.57,2.71,.176,h*.32,t.light)
  }
  g.spire(0,h,0,3.41,.41,t.trim,3.33,12)
  dome(g,h+.41,3.34,t)
  if(!night){
   for(const s of [-1,1]){
    g.facing(s*1.41,h/2,3.1,.91,h/2,.08,t.roof)
    g.tri([s*1.41-.46,h/2,3.14],[s*1.41+.46,h/2,3.14],[s*1.41,h/2-.73,3.14],t.roof)
    g.ring(s*1.41,h*.72,3.17,.38,.1,gold,8)
   }
  }
 }
 const dial=w.part(night?'Celestial clock':'Zenith disc',0,-23.11,g=>{
  g.ring(0,0,0,4.36,.18,gold,44)
  g.ring(0,0,.11,3.93,.091,t.light,44)
  g.ring(0,0,.17,2.83,.09,linen,36)
  for(let i=0;i<24;i++){
   const a=i*tau/24,pt=(r,d=0)=>[sin(a+d)*r,cos(a+d)*r,.25]
   if(night){
    g.jewel(...pt(4.11),i%3?.13:.39,i%3?.26:.78,i%3?pearl:t.light)
    if(i%4===0)star(g,...pt(3.31),.41)
   }else g.tri(pt(4.04,-.081),pt(4.04,.081),pt(i%2?4.88:5.68),i%2?honey:gold,front)
  }
  g.jewel(0,0,.49,1.61,4.43,t.light,10)
 },1,1,1,9)
 w.anim.push(time=>{dial.rotation.z=.127*time})
 if(night)for(let i=0;i<(w.b.simple?5:11);i++){
  const stone=w.part('Orbiting rock',(i%2?1:-1)*(11+i),6-i*2.19,g=>{
   g.spire(0,0,0,1.33,-2.93,t.slate,.14,5)
   g.spire(0,0,0,1.33,.18,t.trim,1.27,5)
   g.jewel(0,.84,0,.44,1.96,t.light)
  },.66,.66,.66,7,0,false)
  w.anim.push(time=>{stone.position.y=7.22+1.58*cos(i+time*.633);stone.rotation.y=.39*time+i})
 }
}
function boundary(w,t){
 const {f,b,rng}=w
 const ice=t.id==='rime',jungle=t.id==='falls',city=t.id==='solar'||t.id==='orbit'
 for(const s of [-1,1]){
  for(let i=0;i<11;i++){
   const z=17-3.68*i,x=26.44*s,h=4.39+rng()*6.79
   const g=f.at(x,z)
   g.spire(0,-2,0,3.04,h+2,t.slate,2.17,7)
   g.spire(0,h,0,2.22,.51,t.wall,2.14,7)
   g.spire(0,h+.51,0,2.14,.42,t.roof,0,7)
   if(city)dome(g,h+.53,1.95,t)
   else if(ice)conifer(f.at(25*s,z+.51),h+3)
   else if(jungle){
    for(let j=0;j<5;j++){
     const k=g.rotate(j*1.25)
     k.jewel(0,h+.74,1.82,1.97,2.61,j%2?t.trim:t.roof)
     k.rod([0,h+.91,2.6],[0,h-3.11,2.8],.068,t.roof)
    }
   }else g.jewel(-s*2.34,h*.58,0,.53,h*.53,t.light)
   if(!b.simple&&i%2){
    const q=f.at(x*1.41,z)
    q.spire(0,-2,0,6.14,h+6.49,t.slate,3,7)
    q.spire(0,h+4.49,0,3,5.11,t.trim,0,7)
   }
  }
 }
 if(ice)icegate(w,t)
 else if(city)palace(w,t)
 else cliffside(w,t)
 w.flush(b,t.name+' · skyline',false)
}

function instrument(w,t,q,index){
 const {x,z}=q
 const body=w.part(q.name,x,z,g=>{
  if(t.id==='rime'){
   for(const s of [-1,1])g.spire(s*.52,0,0,.064,1.27,t.slate,.048)
   g.rod([-.56,1.27,0],[.56,1.27,0],.062,t.trim)
   g.rod([0,.71,0],[0,1.26,0],.044,gold)
   bell(g,.47,0,.381,t)
  }else if(t.id==='cinder'){
   g.spire(0,0,0,.29,.68,brass,.26,8)
   g.rod([0,.66,0],[0,.66,.38],.178,ink,.163,7)
   g.ring(0,.66,.42,.49,.074,t.roof,18)
   for(let j=0;j<6;j++)g.rod([0,.66,.43],[.46*sin(j*PI/3),.66+.46*cos(j*PI/3),.43],.051,t.trim)
   g.jewel(0,.66,.47,.11,.22,t.light)
  }else if(t.id==='falls'){
   for(let j=0;j<5;j++)g.spire(0,.07+j*.077,0,.326+.04*j,.081,j%2?brass:bark,.37+.04*j,10)
   g.jewel(0,.507,0,.261,.51,t.trim)
   g.jewel(0,.738,0,.224,.396,linen)
   for(const s of [-1,1])g.jewel(.093*s,.786,.142,.038,.094,ink)
   g.rod([0,.728,.169],[0,.71,.374],.061,gold,.007,5)
  }else if(t.id==='solar'){
   g.spire(0,0,0,.104,.74,t.slate,.082)
   g.ring(0,.86,0,.51,.51,t.roof,18)
   g.ring(0,.86,.01,.55,.096,t.trim,18)
   g.jewel(0,.86,.09,.201,.58,pearl)
  }else{
   for(let j=0;j<3;j++)g.rotate(j*tau/3).rod([0,0,.43],[0,.71,0],.044,t.trim)
   g.rod([0,.64,.4],[0,1.22,-.46],.099,brass,.18,8)
   g.rod([0,1.13,-.33],[0,1.24,-.49],.214,gold,.212,8)
   g.rod([0,1.24,-.49],[0,1.26,-.51],.169,t.light,.048,8)
  }
 },1,1,1,.084)
 const halo=w.part(q.name+' · attuned',x,z,g=>{
  for(let j=0;j<15;j++){
   const p=g.rotate(j*tau/15)
   p.rod([-.12,0,.88],[.12,0,.88],.043,t.light)
   if(j%3===0)p.jewel(0,.16,.86,.077,.21,t.light)
  }
 },1,1,1,.089,0,false)
 w.anim.push((time,dt,p)=>{
  const a=p?.frontier?.[t.id]
  body.visible=!!a?.taken&&!a.open&&!p.duel
  halo.visible=body.visible&&!!a.marks?.[index]
  if(!body.visible)return
  halo.rotation.y=time*1.82
  if(t.id==='orbit'||t.id==='solar')body.rotation.y=.61*sin(time*.7+index)+(halo.visible?PI*.48:0)
  if(t.id==='falls')body.rotation.z=.089*cos(2.01*time+index)
 })
}

function entrance(w,t){
 // The descent is hidden until the island keeper reveals it. Build both
 // halves once and inspect each traveler's own marks on the next frame.
 const {x,z}=t.cave
 const mouth=w.part(t.name+' · secret entrance',x,z,g=>{
  rosette(g,1.71,[t.slate,t.trim,t.light],0,.09)
  for(const s of [-1,1]){
   g.spire(s*1.48,-.06,-.83,.36,1.81,t.slate,.29,7)
   for(const y of [.36,1.39])g.spire(s*1.48,y,-.83,.341,.13,gold,.329,7)
   g.jewel(s*1.48,1.1,-.468,.177,.69,t.light,5)
  }
  const pt=(a,r,d=0)=>[r*sin(a),1.69+r*cos(a),-.83+d]
  for(let j=-8;j<8;j++){
   const a=j*PI/16,b=a+PI/16
   g.rod(pt(a,1.48),pt(b,1.48),.33,j%2?t.wall:t.slate,.33,6)
   g.rod(pt(a,1.26,.16),pt(b,1.26,.16),.064,t.light)
   if(!(j%3))g.jewel(...pt(a,1.56,.34),.107,.31,t.light)
  }
  g.jewel(0,3.45,-.83,.38,1.09,t.light)
 })
 const iris=w.part(t.name+' · descent',x,z-.84,g=>{
  for(let j=0;j<17;j++){
   const p=g,a=j*tau/17
   const pt=(r,y)=>[r*sin(a+y),r*cos(a+y),0]
   p.tri(pt(1.17,0),pt(1.17,tau/17),pt(.64,.71),t.roof,front)
   p.rod(pt(1.17,0),pt(.63,.71),.035,t.light)
   p.jewel(...pt(.64,.71),.073,.113,t.light)
  }
  g.ring(0,0,-.021,.74,.74,ink,21)
 },1,1,1,1.66,0,false)
 mouth.visible=iris.visible=false
 w.anim.push((time,dt,p)=>{
  mouth.visible=iris.visible=!!p&&caveOpen(p,t.id)
  iris.rotation.z=.84*time
 })
}
export function frontierScene(w){
 if(!Object.hasOwn(themes,w.id))return false
 const t={...outer[w.id],...themes[w.id]}
 boundary(w,t)
 paving(w,t)
 frontierSolids[w.id].forEach((q,i)=>q.z>15?shop(w,t,q,i):tower(w,t,q))
 w.flush(w.b,t.town+' · quay')
 t.npcs.forEach((q,i)=>dockResident(w,t,q,i))
 t.sites.forEach((q,i)=>instrument(w,t,q,i))
 entrance(w,t)
 return true
}
