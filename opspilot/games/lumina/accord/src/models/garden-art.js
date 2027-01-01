// Tiny flowers are two-sided, folded petals. The darker back and the light
// lip give them a readable silhouette at the scale of a traveler's boots.
import * as T from 'three'
import {random} from './honeybell/geometry.js'
const {sin,cos,PI}=Math,tau=2*PI
const buds=['#e65379','#ff9984','#ffe3b9','#e2a8f9','#ffcf51','#ffefdf']
const jade=['#196454','#31815f','#66a756','#96c850','#b4d86b']
const pink=['#923e70','#d05d95','#ff88a7','#fba3ae','#ffddca']
const ochre=['#795139','#a36432','#eb8e3b','#fbb551','#ffdf82']

export function daisy(f,y,r,choice){
 const n=5,col=buds[choice%6]
 for(let j=0;j<n;j++){
  const a=tau*j/n,s=sin(a),c=cos(a)
  const edge=(k,t,h)=>[(s*t+c*k)*r,y+h*r,(c*t-s*k)*r]
  f.quad([0,y,0],edge(-.46,.68,.18),edge(0,1,.53),edge(.46,.68,.34),col,[.32*s,1,.32*c])
 }
 f.spire(0,y+.06*r,0,.39*r,.43*r,'#ffbd3d',0,5)
}

// Clusters have a flattened underside and irregular, leafy outer skirts.
// Keep larger patches of colour unbroken between sprays of sunlit leaves.
export function canopy(f,r,h,seed,paint='green',simple=false){
 f.foliage(()=>leaves(f,r,h,seed,paint,simple))
}
function leaves(f,r,h,seed,paint,simple){
 const palette=paint==='pink'?pink:paint==='gold'?ochre:jade
 const rng=random(559+seed*271)
 const n=simple?7:10,rows=[]
 for(let k=0;k<3;k++){
  const row=[]
  for(let i=0;i<n;i++){
   const a=(i+k*.22)*tau/n,radius=[.79,1,.67][k]*r*(.82+.31*rng())
   row.push([sin(a)*radius,h+r*([-.46,.04,.47][k]+rng()*.31),cos(a)*radius])
  }
  rows.push(row)
 }
 for(let j=0;j<n;j++){
  const m=(j+1)%n
  f.tri(rows[0][j],[0,h-.59*r,0],rows[0][m],palette[0],[0,.26,.34])
  for(let k=0;k<2;k++){
   const a=tau*(j+.5)/n
   const normal=[sin(a)*.72,.42+.48*k,cos(a)*.72]
   f.quad(rows[k][j],rows[k][m],rows[k+1][m],rows[k+1][j],palette[k+(rng()>.61?2:1)],normal)
  }
  f.tri(rows[2][j],rows[2][m],[0,h+.91*r,0],palette[j%3?3:4],[0,1,0])
 }
 for(let i=0;i<(simple?9:32);i++){
  const a=i*2.4,phi=rng(),radius=r*(.97+.14*rng()-.13*phi)
  const x=sin(a)*radius,z=cos(a)*radius,y=h+(.99*phi-.38)*r
  const leaf=f.at(x,z,a)
  for(const s of [-1,1]){
   const tint=palette[Math.min(4,Math.floor(phi*3)+1+(rng()>.5?1:0))]
   leaf.quad([0,y,-.36*r],[-.12*r,y+.06*r,-.15*r],[s*.16*r,y+r*(phi*.29-.14),.15*r],[.11*r,y+.1*r,-.12*r],tint,[s*.36,.63,.59])
  }
 }
}

// Clover, wind-bent blades and groups of bell flowers grow around paths and
// water troughs. Seed each patch separately from the gameplay generators.
export function clump(f,seed,span=1,height=.35,simple=false){
 const rng=random(seed*137+7261)
 for(let j=0;j<(simple?8:16);j++){
  const a=j*2.4,r=span*rng(),x=sin(a)*r,z=cos(a)*r
  const g=f.at(x,z,a),h=height*(.46+.64*rng())
  for(let k=-1;k<=1;k++){
   const length=h*(k===0?1:.78)
   g.tri([-.062,-.017,0],[.062,-.017,.08],[k*.123,length,.086],jade[k+2+Number(j%3===0)],[k*.4,.85,.19])
  }
  if(j%4===0){
   g.tri([-.018,0,0],[.018,0,.02],[0,h+.05,0],jade[0],[.15,.76,.26])
   daisy(g,h+.05,.089+.071*rng(),(seed+j)%6)
  }
 }
}

export function orchardTrees(w,x,z,paint,h,fruit=false){
 const {b,f}=w,g=f.at(x,z),rng=random(Math.round((x+47)*131+(z+43)*17))
 const bark='#614136'
 const joint=[.061*h,.31*h,.012*h],end=[-.026*h,.62*h,-.08*h]
 g.rod([0,-.09,0],joint,.076*h,bark,.053*h,7)
 g.rod(joint,end,.053*h,'#84554a',.038*h,6)
 for(let k=0;k<5;k++){
  const u=tau*k/5
  g.rod([0,.104*h,0],[.17*h*sin(u),.009,.17*h*cos(u)],.048*h,bark,.012*h,5)
 }
 for(let j=0;j<8;j++){
  const a=j*2.4+.16*rng(),m=j===7?0:(.26-.109*rng())*h
  const u=m*sin(a),v=m*cos(a),y=h*(.57+.046*j+.042*rng())
  const elbow=[u*.68+h*.047,y*.75,v*.74]
  g.rod(j===7?end:joint,elbow,.142,bark,.086,5)
  g.rod(elbow,[u,y,v],.09,'#8e5943',.029,4)
  const crown=g.at(u,v,a)
  canopy(crown,h*(.193+.084*rng()),y,j+x,paint,b.simple)
  if(fruit&&j<5)for(let i=0;i<4;i++){
   const p=x+u+.164*h*sin(a+i*.47),q=z+v+.164*h*cos(a+i*.47),Y=y-h*(.094+rng()*.048)
   b.sphere(p,Y,q,.137,j%2?'#f93745':'#ff9d2d',3,6)
   f.tri([p,Y+.139,q],[p+.051,Y+.236,q+.008],[p+.181,Y+.234,q+.113],jade[1],[.3,.9,.1])
  }
 }
 w.atlas?.pool(x,z,h*.72,h*.66,.75)
}

// A small flock of sunwings, like the one on the title screen. Local x is
// the hinge distance, z runs down the body. One draw for the whole garden.
export function sunwings(w,centers){
 if(w.quality<.52)return
 const pos=[],rgb=[],offset=[],tint=new T.Color()
 centers.forEach(([x,z],index)=>{
  const radius=.12+.041*sin(3.7*index)
  const tri=(color,...verts)=>{
   tint.set(color)
   for(const [u,v] of verts){
    pos.push(u*radius,0,v*radius)
    rgb.push(tint.r,tint.g,tint.b)
    offset.push(x,z,index*2.17)
   }
  }
  for(const k of [-1,1]){
   const border=index%3===1?'#0c4c77':'#ab4d22'
   const fill=index%3===1?'#85f8ec':'#ffd957'
   tri(border,[0,-.5],[k*1.62,-1.1],[k*1.33,.36])
   tri(fill,[0,-.42],[k*1.43,-.96],[k*1.13,.27])
   tri(fill,[0,-.47],[k*1.14,.17],[0,.39])
   tri(border,[0,.37],[k*1.29,.14],[k*.51,1.04])
   tri('#fff4d5',[0,.37],[k*1.07,.25],[k*.53,.83])
  }
 })
 const geo=new T.BufferGeometry(),clock={value:0}
 geo.setAttribute('position',new T.Float32BufferAttribute(pos,3))
 geo.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
 geo.setAttribute('seed',new T.Float32BufferAttribute(offset,3))
 const mat=new T.ShaderMaterial({
  uniforms:{clock},vertexColors:true,side:T.DoubleSide,
  vertexShader:`
   uniform float clock;
   attribute vec3 seed;
   varying vec3 gold;
   void main(){
    float t=clock*.76+seed.z;
    float a=sin(t*17.)*.91+.47;
    vec3 p=vec3(position.x*cos(a),abs(position.x)*sin(a),position.z);
    vec2 u=vec2(cos(t),sin(t));
    p.xz=mat2(u.x,u.y,-u.y,u.x)*p.xz + seed.xy+u*1.41;
    p.y+=1.15+.25*sin(3.41*t)+.48*cos(t*1.3);
    vec4 point=modelViewMatrix*vec4(p,1.);
    gold=color*(1.4+sin(a)*.48);
    gl_Position=projectionMatrix*point;
   }`,
  fragmentShader:`
   varying vec3 gold;
   void main(){
    gl_FragColor=vec4(gold,1.);
    #include <colorspace_fragment>
   }`
 })
 const g=new T.Mesh(geo,mat)
 g.frustumCulled=false;g.name='Sunwing butterflies';w.scene.add(g)
 w.anim.push((t,dt,p)=>{
  clock.value=t
  g.visible=!p||centers.some(([x,z])=>Math.abs(x-p.x)<24&&Math.abs(z-p.z)<24)
 })
}
