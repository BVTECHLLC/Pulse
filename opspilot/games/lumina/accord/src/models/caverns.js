import * as T from 'three'
import {random} from './honeybell/geometry.js'

const {sin,cos,PI}=Math,tau=2*PI
const gold='#ffc760',ivory='#f3f6e9',bronze='#ad6945',jade='#199580'
export const caveLight={
 orchid:[0x231e41,0xffaadc],ember:[0x421d35,0xffc777],caldera:[0x291845,0xe2adff],
 frost:[0x183465,0xbadfff],gale:[0x292342,0xffdfad],lagoon:[0x082c46,0x7dfffa],
 rime:[0x16374e,0x95fff9],cinder:[0x4b1529,0xffab5d],falls:[0x113332,0xadffd6],
 solar:[0x19313f,0xffdc8a],orbit:[0x1a133a,0xc6bbff]
}
export const outerStone={
 rime:['#11385b','#397e9a','#85cbd7',[.36,1.63,1.55]],
 cinder:['#341d31','#77383e','#ae5342',[1.67,.36,.083]],
 falls:['#123e40','#387060','#81b17f',[.42,1.55,.72]],
 solar:['#163555','#287486','#d0b67a',[1.54,.84,.26]],
 orbit:['#232045','#534287','#817cd7',[.74,.57,1.69]]
}
// Tier sigils appear above each landing and in the engraving around the sanctum.
// Their topology, silhouette, palette and animation follow the same hall seed.
export function deepPalette(p,palette){
 const [base,rim,stone,light]=palette
 const tint=[0xffffff,0x83e1f1,0x9589d5,0xe57278,0xffbe54][p.tier-1]
 const glaze=hex=>'#'+new T.Color(hex).lerp(new T.Color(tint),p.tier===1?0:.16).getHexString()
 return [base,glaze(rim),glaze(stone),light]
}
// A continuous asymmetric cavern shell leaves headroom even for a tilted
// victory camera. Rifts in the rock carry the reflected light of the chasm.
export function vault(w,plan,base,rim,stone,light){
 const {b,f}=w,{tier,port}=plan
 const seed=Array.from(port).reduce((v,c)=>v*31+c.charCodeAt(0),tier*101)
 const rng=random(seed),n=b.simple?32:48
 const path=[]
 for(let i=0;i<n;i++){
  const a=i*tau/n,r=1+rng()*.13
  const point=(d,y,shift=0)=>[sin(a+shift)*34*r*d,y,-8+cos(a+shift)*44*r*d]
  const y=9+rng()*4
  path.push([point(1,-8),point(.97,.6+rng()*4),point(1.04,y),point(1.034,y+.23),
   point(.88,17+rng()*4),point(.49,23+rng()*3,.04),point(.146,28,.02)])
 }
 for(let i=0;i<n;i++){
  const a=path[i],d=path[(i+1)%n]
  for(let j=0;j<6;j++){
   const color=j===2&&i%5<tier?light:j===1&&i%4===0?rim:base
   b.quad(a[j],a[j+1],d[j+1],d[j],color)
  }
  // Ice and rock pendants hang from the rim, outside the camera sweep.
  const [x,y,z]=a[4],size=2.1+rng()*6.5
  f.spire(x,y-size,z,0,size,port==='rime'?stone:rim,1.4+rng(),5)
  if(i%4===0)f.jewel(x,y-size+.48,z,.27,2.46,light,4)
  if(i%2===0)f.spire(x,-9,z,3.12,10+rng()*9,base,.61,5)
 }
 for(let i=0;i<tier+3;i++){
  const a=i*tau/(tier+3),g=f.at(0,-29,a)
  g.tri([-.43,.086,6.73],[.43,.086,6.73],[0,.086,5.39],light,[0,1,0])
  g.tri([-.24,.09,6.56],[.24,.09,6.56],[0,.09,5.72],base,[0,1,0])
 }
 for(const side of [-1,1])for(let i=0;i<tier;i++){
  const x=side*(2.71+i*.49),h=3.43+.45*i
  f.rod([x,2.59,20.65],[x,h,20.65],.079,gold)
  f.jewel(x,h,20.65,.192,.69,light)
  f.box(x,2.59,20.65,.51,.1,.23,bronze)
 }
 // Luminous veils combine many shafts in a single draw, avoid alpha sorting,
 // and keep reveal markers readable on the near face.
 const pos=[],uv=[]
 for(let i=0;i<(b.simple?8:14);i++){
  const x=(i%2?1:-1)*(8+18*rng()),z=18-rng()*53
  const width=1.65+rng()*2.7
  const a=[x-width,-5,z],b=[x+width,-5,z],c=[x+8+width*.27,21,z-1],d=[x+8-width*.27,21,z-1]
  pos.push(...a,...b,...c,...c,...d,...a)
  uv.push(0,0,1,0,1,1,1,1,0,1,0,0)
 }
 const geo=new T.BufferGeometry()
 geo.setAttribute('position',new T.Float32BufferAttribute(pos,3))
 geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
 const uniforms={time:{value:0},glow:{value:new T.Color(caveLight[port][1])}}
 const mat=new T.ShaderMaterial({
  uniforms,transparent:true,blending:T.AdditiveBlending,side:T.DoubleSide,depthWrite:false,
  vertexShader:`varying vec2 v; varying float rangeFade;
   void main(){
    vec4 view=modelViewMatrix*vec4(position,1.);
    v=uv;rangeFade=smoothstep(3.,12.,-view.z)*(1.-smoothstep(20.,49.,-view.z));
    gl_Position=projectionMatrix*view;
   }`,
  fragmentShader:`varying vec2 v; varying float rangeFade; uniform float time; uniform vec3 glow;
   void main(){
    float line=v.x+.028*sin(time*.67+v.y*3.);
    float rim=1.-smoothstep(.18,.49,abs(line-.5));
    float mist=.65+.18*cos(39.*line+time*.4)+.17*sin(73.*line-time*.7);
    float a=rangeFade*rim*mist*smoothstep(0.,.68,v.y)*(1.-smoothstep(.85,1.,v.y));
    gl_FragColor=vec4(glow,a*.21);
   }`
 })
 mat.forceSinglePass=true
 const shafts=new T.Mesh(geo,mat)
 shafts.name='Light wells · '+port+' · '+tier
 w.scene.add(shafts)
 w.anim.push(t=>{uniforms.time.value=t})
}

export function landmark(g,plan,h,rim,stone,light){
 const {tier,port}=plan
 const crown=h+1.5
 if(port==='rime'){
  for(let j=-2;j<=2;j++){
   const x=j*.67,k=h+5.1-Math.abs(j)*1.17
   g.rod([x*.56,h,0],[x,k,0],.57,j%2?stone:'#51a9c3',.21,5)
   g.jewel(x,k,0,.31,1.48,j===0?light:ivory)
  }
  for(let j=0;j<tier;j++)g.ring(0,h+.83+j*.48,.7,.67-.071*j,.087,light,4)
 }else if(port==='cinder'){
  for(let i=0;i<6;i++){
   const t=g.rotate(i*PI/3),y=h+1.38+.8*sin(i*4.13)
   t.spire(0,h-1,1.19,.68,y-h+1,'#432442',.61,6)
   t.spire(0,y,1.19,.61,.25,stone,.29,6)
   t.spire(0,y+.25,1.19,.36,.58,light,0,5)
   t.chain([[0,y,1.49],[.29,h+.31,1.89],[-.04,h-1,1.93],[.12,-5,2.1]],.137,light,3)
  }
  g.jewel(0,h+2,0,.79,2.37,[1.7,.68,.13])
 }else if(port==='falls'){
  for(let i=0;i<5;i++){
   const t=g.rotate(i*tau/5),y=h+3.45+1.32*cos(i*2.29)
   t.rod([0,h,.66],[0,y,1.47],.14,jade,.086,5)
   for(let j=1;j<=3;j++){
    const v=j/3,z=.66+.81*v,u=h+v*(y-h)
    t.spire(0,u,z,.157,.08,'#98cb6a',.126,5)
    for(const s of [-1,1])t.tri([0,u,z],[s*.44,u+.5,z+.22],[s*1.15,u+.17,z+.55],j%2?jade:'#b0ca42')
   }
  }
  for(const s of [-1,1]){
   g.quad([s*.16,h+.32,1.75],[s*.72,h+.32,1.75],[s*.79,-7,2.32],[s*.1,-7,2.32],'#299bb3')
   g.rod([s*.6,h+.36,1.77],[s*.72,-7,2.38],.064,[.33,1.24,1.67],.141)
  }
 }else if(port==='solar'){
  g.jewel(0,crown,0,1.21,3.2,gold,10)
  g.ring(0,crown,.6,1.65,.24,light,18)
  for(const s of [-1,1])for(let i=0;i<5;i++){
   const y=crown+.42*i
   g.rod([s*.78,crown-.53,0],[s*(1.84+.24*i),y,.34],.27,i%2?gold:ivory,.052,4)
  }
 }else if(port==='orbit'){
  for(let j=0;j<3;j++)g.rotate(j*PI/3).ring(0,crown,0,1.63,.091,j%2?light:gold,18)
  g.jewel(0,crown,0,.7,1.39,light,9)
  for(let j=0;j<tier;j++)g.rotate(j*tau/tier).jewel(0,crown+.66*cos(j),1.81,.23,.55,gold,5)
 }
}

export function keystone(g,port,light){
 if(port==='rime'){
  for(const s of [-1,1])for(let i=0;i<3;i++){
   const x=s*(.14+.45*i),h=1.79-i*.44
   g.jewel(x,0,0,.24,h*2,i%2?ivory:light)
  }
 }else if(port==='cinder'){
  for(let j=-1;j<=1;j++){
   const x=j*1.09
   g.chain([[x*.48,-1.59,0],[x,-.42,0],[x*.5,.86,0],[x*.48+.44,1.66-.63*Math.abs(x),0]],.23,j?light:[1.57,.81,.3])
  }
 }else if(port==='falls'){
  for(let i=0;i<6;i++){
   const a=i*tau/6
   g.ring(sin(a),cos(a),0,.76,.34,light)
  }
  g.jewel(0,0,0,.65,1.36,gold)
 }else if(port==='solar'){
  g.ring(0,0,0,.96,.93,light,24)
  for(let i=0;i<10;i++){
   const a=tau*i/10,p=(d,r)=>[r*sin(a+d),r*cos(a+d),0]
   g.tri(p(-.23,1.16),p(.23,1.16),p(0,2),gold)
  }
 }else{
  g.ring(0,0,0,1.82,.12,light,32)
  for(let j=0;j<3;j++){
   const a=tau*j/3
   g.jewel(sin(a)*1.81,cos(a)*1.81,0,.29,.75,gold)
  }
  g.jewel(0,0,0,.82,2.37,light)
 }
}
// All cave stone shares the compiler's painted material and the same sightline
// cutout. Add moving reflected light in that pass, without a second floor.
export function reflectedLight(w,mat,plan){
 const prior=mat.onBeforeCompile
 const tint=new T.Color(caveLight[plan.port][1])
 const time={value:0},warm=plan.port==='ember'||plan.port==='cinder'
 const watery=['rime','falls','solar','lagoon','frost'].includes(plan.port)
 const rich=!w.b.simple
 mat.customProgramCacheKey=()=>rich?'cavern-lit':'cavern-fast'
 mat.onBeforeCompile=shader=>{
  prior(shader)
  shader.uniforms.poolTint={value:tint}
  shader.uniforms.flowTime=time
  shader.fragmentShader=`uniform vec3 poolTint;uniform float flowTime;
  `+shader.fragmentShader.replace('#include <opaque_fragment>',`
   vec2 pos=pointWS.xz+pointWS.y*vec2(.32,-.75);
   float tide=sin(pos.x*1.42+pos.y+flowTime)+cos(pos.y*1.47-pos.x*.62-flowTime*.6);
   float band=smoothstep(.65,1.86,tide);
   float wall=smoothstep(.15,3.1,abs(pointWS.y));
   float reflection=.034*band+wall*.032;
   ${rich?`
    float sparkle=abs(sin(pos.x*2.9-tide)+cos(pos.y*2.61+tide*.79));
    reflection+=.096*(1.-smoothstep(.012,.178,sparkle))*smoothstep(.23,1.36,tide);
    vec2 edge=abs(fract(pos)-.5);
    float bevel=1.-smoothstep(.01,.081,.48-max(edge.x,edge.y));
    float floorMask=1.-smoothstep(.014,.034,abs(pointWS.y-.024));
    float fleck=fract(53.*fract(dot(floor(pos*32.),vec2(.06711,.00583))));
    outgoingLight*=1.+.084*(fleck-.5)-floorMask*bevel*.43;
    reflection+=floorMask*bevel*step(.43,edge.x)*.055;
   `:''}
   outgoingLight+=poolTint*reflection*(1.-lampGlow);
   #include <opaque_fragment>`)
 }
 w.anim.push(t=>{time.value=t*(warm?.85:watery?.62:.29)+plan.tier*1.41})
}

// A recognizable local sculpture behind each branch token. The ring and
// floating count remain visible from both directions at a junction.
export function seal(g,plan,stone,light){
 switch(plan.port){
  case 'rime':
   for(const s of [-1,1]){
    g.jewel(s*.45,-.016,0,.151,.6,ivory,5)
    g.rod([0,0,0],[s*.51,.46,0],.046,light)
    g.rod([0,0,0],[s*.51,-.46,0],.046,light)
   }
   break
  case 'cinder':
   for(const s of [-1,1])g.chain([[s*.45,-.32,0],[s*.57,.02,0],[s*.32,.42,0],[s*.22,.73,0]],.099,bronze)
   g.jewel(0,.081,0,.238,.749,[1.6,.93,.41])
   break
  case 'falls':
   for(const s of [-1,1]){
    g.rod([s*.19,-.29,0],[s*.54,.31,0],.17,jade,.013,5)
    g.rod([s*.17,-.22,0],[s*.59,-.07,0],.107,light,.01,5)
   }
   break
  case 'solar':
   for(let i=0;i<8;i++){
    const a=i*tau/8,r=(t,d)=>[sin(a+d)*t,cos(a+d)*t,0]
    g.tri(r(.31,-.22),r(.31,.22),r(.66,0),gold)
   }
   g.ring(0,0,0,.34,.18,ivory,14)
   break
  case 'orbit':
   g.rotate(1.55).ring(0,0,0,.61,.043,light,14)
   g.rotate(.78).ring(0,0,0,.53,.058,gold,14)
   g.jewel(.56,0,0,.13,.29,ivory)
   break
  default:
   for(let j=0;j<4;j++)g.rotate(j*PI/2).jewel(0,0,.48,.097,.31,stone,4)
 }
}
