// Two rings of genuinely solid scenery share one vertex-coloured draw. A
// distant range sets the profile; the nearer ring tells each island's story.
import * as T from 'three'
import {builder,random} from './honeybell/geometry.js'
import {frame} from './honeybell/village.js'

const {sin,cos,PI}=Math,tau=PI*2
const gold=[1.26,.83,.27],ice=[.22,1.25,1.37],lava=[1.56,.21,.038],rose=[1.14,.26,.59],violet=[.63,.29,1.36]
const blue='#27516c',pale='#ede5c6',reef='#201f4b',rock='#493952'
const hues={
  rime:['#285091','#a8feff'],cinder:['#60243e','#cd5641'],falls:['#286e70','#83c689'],
  orbit:['#373268','#9d73eb'],solar:['#135676','#e1ba7d'],
  sea:['#326886','#609fa8'],harbor:['#456887','#7ca8a4'],settlement:['#446174','#6fa281'],
  gale:['#405669','#a67456'],arena:['#944551','#da9863'],orchid:['#23685e','#67b499'],
  frost:['#31609d','#b5eeff'],caldera:['#3b275d','#963fc1'],ember:['#582443','#be5342'],lagoon:['#11385b','#316487']
}
function peak(g,h,w,color,cap,rng){
  const N=9,lean=(rng()-.5)*w
  const rim=[],crust=[]
  const summit=[lean,h,-w*.1]
  for(let i=0;i<N;i++){
    const a=i*tau/N,r=w*(.67+.4*rng()),t=.52+rng()*.38
    const x=r*sin(a),z=r*cos(a)
    rim.push([x,-3,z])
    crust.push([x*(1-t)+t*lean,h*t-3*(1-t),z*(1-t)-w*.1*t])
  }
  for(let i=0;i<N;i++){
    const j=(i+1)%N
    g.quad(rim[i],rim[j],crust[j],crust[i],color)
    g.tri(crust[i],crust[j],summit,cap)
  }
}
function watch(g,h,r,paint,top,beacon=false){
  g.spire(0,-2,0,r*1.17,h+2,paint,r*.77,8)
  g.spire(0,h-.72,0,r*.81,.72,top,r,8)
  g.spire(0,h,0,r*.72,1.35,beacon?gold:pale,r*.72,8)
  g.spire(0,h+1.35,0,r*1.1,r*1.97,top,0,8)
  g.jewel(0,h+1.35+r*1.97,0,.24,.79,gold)
  for(let i=0;i<5;i++)g.facing(0,h-2.6-1.97*i,r*(.86+.04*i),r*.21,.93,.16,gold)
}
function hangingGarden(g,h,r,zone){
  const blossom=zone==='orchid',canopy=blossom?'#d866a0':'#4c9f69'
  g.spire(0,h-r*1.4,0,0,r*1.4,blue,r)
  g.spire(0,h,0,r,1.04,'#86b470',r*.82)
  g.spire(0,h+1,0,r*.84,.75,'#a1c86b')
  for(let i=0;i<6;i++){
    const b=g.rotate(i*tau/6)
    b.jewel(0,h-r*.51,r*.58,r*.26,r*1.39,'#395571')
    b.rod([0,h+1,0],[0,h+r*.61,r*.34],.36,'#603446',.21)
    b.jewel(0,h+r*.61,r*.49,r*.47,r*.71,i%2?canopy:blossom?'#ffb0cd':'#72bc80')
  }
  g.jewel(0,h+r*.83,0,r*.75,r*.71,canopy)
  g.spire(r*.32,h+.09,r*.84,.46,-h+1.4,ice,.091)
  g.spire(r*.16,h+.09,r*.84,.13,-h+3.4,'#fcecff',.07)
  if(blossom)g.jewel(0,h+r*1.43,0,r*.14,r*.67,rose)
}
function crags(g,h,r,color,cap){
  g.spire(0,-3,0,r,h+3,color,r*.69,7)
  g.spire(0,h,0,r*.72,1.3,cap,r*.33,7)
  g.spire(0,h+1.3,0,r*.33,.71,cap)
  for(let j=0;j<4;j++){
    const b=g.rotate(j*1.59),k=h*(.37+.23*sin(j))
    b.spire(0,-2,r*.94,r*.43,k+3,color,r*.23,5)
    b.spire(0,k+1,r*.94,r*.25,1.54,cap)
  }
}
function monolith(g,h,y,c){
  g.jewel(0,y,0,h*.119,h,reef)
  g.jewel(0,y,0,h*.125,h*.49,'#574187')
  g.jewel(0,y,h*.121,h*.041,h*.3,c)
  g.ring(0,y,0,h*.26,.24,c,32)
  for(const sign of [-1,1]){
    g.jewel(h*.26*sign,y-.12*h,0,.39,h*.24,c)
    g.jewel(h*.2*sign,y+.23*h,0,.64,h*.16,reef)
  }
}
function caldera(g,h){
  g.spire(0,-2,0,24,h,rock,5,10)
  g.spire(0,h-2,0,5.2,2.1,'#973237',3.9,10)
  g.spire(0,h,0,4,1,lava)
  for(let i=0;i<6;i++){
    const a=g.rotate(i*1.13)
    a.chain([[0,h,4],[0,h-2,5.3],[1,h*.65,10.54],[-.41,h*.42,15.89],[2,-1,24]],.35,lava)
    a.jewel(0,h+i*.98,2.8,.24,1.6,lava)
  }
}
function gearworks(g,h){
  for(let i=-2;i<=2;i++){
    const t=g.at(i*3.7,-Math.abs(i)*1.61),k=h-Math.abs(i)*3.4+(i%2)*2
    watch(t,k,1.93,'#4e5870','#a05a3e',true)
    t.box(0,0,-2,3.94,k*.86,2.44,'#47506c')
    for(let j=0;j<4;j++)t.facing(i>0?-1:1,k*.82-2.1*j,.74,.58,1.4,.51,gold)
  }
  g.ring(0,h-3,3,5.62,.73,'#7e412c',30)
  g.ring(0,h-3,3,4.17,.35,gold,30)
  for(let i=0;i<12;i++){
    const p=(r,d=0)=>[r*sin(i*PI/6+d),h-3+r*cos(i*PI/6+d),3.04]
    g.quad(p(5,-.11),p(6.5,-.086),p(6.5,.086),p(5,.11),'#663b39')
    if(i%2===0)g.rod(p(.35),p(5),.18,'#b1703b')
  }
  g.jewel(0,h-3,3.05,.76,1.8,gold)
}
function cathedral(g,h){
  for(const sign of [-1,1]){
    for(let i=0;i<3;i++){
      const x=sign*(6+i*3.7),k=h-i*4
      g.spire(x,-2,-i,1.96,k+2,reef,.86)
      g.jewel(x,k,-i,1.19,6,ice)
      if(i>0)g.chain([[x,k-6,-i],[x-1.79*sign,k,-i],[x-3.7*sign,k-2,-i]],.64,'#337d93')
    }
    for(let i=0;i<6;i++){
      const x=sign*(3+i*1.96),k=h*(.22+.144*sin(i))
      g.chain([[x,0,4],[x-.87,k*.5,4],[x+1,k,4]],.43,'#ca5680')
      g.jewel(x+1,k,4,.42,.9,rose)
    }
  }
  g.ring(0,h-5,0,6.7,1.2,reef,20)
  g.ring(0,h-5,.06,5.56,.23,ice,32)
  g.jewel(0,h-5,0,1.06,3.81,ice)
}
// The broken surf on the horizon is the ridge of a sleeping leviathan.
function leviathan(g,r){
  let last
  for(let i=0;i<=16;i++){
    const f=i/16,t=PI*f
    const p=[(f-.5)*r*2.8,(.69*sin(t)-.27)*r,2*cos(t)]
    if(last)g.rod(last,p,1.98,blue,2,6)
    if(i%2&&p[1]>0){
      g.tri([p[0]-1,p[1],p[2]],[p[0]+2,p[1],p[2]],[p[0]+1.7,p[1]*1.57+1.7,p[2]],blue)
      g.jewel(p[0],p[1]+.6,p[2]+1.85,.31,.76,ice)
    }
    last=p
  }
}
export function horizon(zone,uniforms,deep){
  const b=builder(),rng=random(1601+zone.charCodeAt(0)+(deep?900:0))
  const [color,cap]=hues[zone]||hues.sea
  const polar=zone==='frost'||zone==='rime',open=zone==='sea',n=32
  const rim=(a,r)=>frame(b,-r*sin(a),-r*cos(a),a)
  // Layer behind the landmarks leaves gaps for sunrise and for shipping lanes.
  for(let i=0;i<n;i++){
    const angle=tau*(i+rng()*.55)/n
    const h=(open?3:6)+rng()*(polar?28:open?13:18)+3*sin(4*angle)
    peak(rim(angle,99+rng()*7),h,12+rng()*10,color,polar?'#efffff':cap,rng)
  }
  for(let i=0;i<12;i++){
    const a=tau*i/12+.113+rng()*.13
    const g=rim(a,64+rng()*9),h=7+rng()*9,r=3.3+rng()*3
    const big=i%3!==0
    if(!big){
      if(open||zone==='lagoon')leviathan(g,6+rng()*5)
      else if(zone==='caldera'||deep)monolith(g,13,h+2,zone==='ember'?lava:ice)
      else crags(g,h*.57,r,color,cap)
      continue
    }
    if(i===5||i===11){
      peak(g,h*.81,r*1.73,color,cap,rng)
      if(!open)crags(g.at(r*.97,0),h*.56,r*.54,color,cap)
    }else if(zone==='gale')gearworks(g,h+3)
    else if(zone==='ember'||zone==='cinder')caldera(g,h+3)
    else if(zone==='lagoon'||zone==='solar')cathedral(g,h+3)
    else if(zone==='caldera'||zone==='orbit'){
      peak(g,h*.75,r*1.7,rock,cap,rng)
      monolith(g,h+5,h+4,violet)
    }else if(zone==='orchid'||zone==='falls')hangingGarden(g,h,r,zone)
    else if(polar){
      peak(g,h*1.45,r*2.43,'#467ec0','#effdff',rng)
      for(let j=-2;j<=2;j++)g.jewel(j*2.2,h*.57,5,1.45,h*(1+.47*cos(j*2)),j%2?'#8fe5fe':'#65b2ff')
    }else if(zone==='arena'){
      for(let j=-2;j<=2;j++)watch(g.at(j*3,0),h-Math.abs(j)*2.6,1.44,'#a34e3f','#ffbb66')
      g.ring(0,h,1.65,5.4,.52,gold,22)
    }else if(i%2){
      crags(g,h*.66,r*1.2,color,cap)
      if(!open)watch(g,h+2,2.18,pale,'#155275',true)
      else if(i===1)monolith(g,8,h+2,ice)
      else crags(g.at(r,2.2),h*.42,r*.53,color,cap)
    }else if(open){
      for(const sign of [-1,1])crags(g.at(sign*5,0),h*.52,2.74,color,cap)
      g.ring(0,h*.31,0,6.9,1.96,color,16)
    }else hangingGarden(g,h,r,zone)
  }
  const count=b.data.length/9,positions=new Float32Array(count*3)
  const tint=new Float32Array(count*3),normal=new Int8Array(count*3)
  for(let i=0;i<count;i++)for(let j=0;j<3;j++){
    const n=i*9+j,v=b.data[n+6]
    positions[i*3+j]=b.data[n]
    normal[i*3+j]=Math.round(127*b.data[n+3])
    tint[i*3+j]=v<=1?v*v:v
  }
  const geom=new T.BufferGeometry()
  geom.setAttribute('position',new T.BufferAttribute(positions,3))
  geom.setAttribute('normal',new T.BufferAttribute(normal,3,true))
  geom.setAttribute('color',new T.BufferAttribute(tint,3))
  const mat=new T.ShaderMaterial({
    uniforms,side:T.DoubleSide,vertexColors:true,
    vertexShader:`
      uniform vec3 horizonTint,sunDir,highSun;
      uniform float day,storm;
      varying vec3 paint;
      void main(){
        vec3 world=(modelMatrix*vec4(position,1.)).xyz;
        float range=length(world-cameraPosition);
        float veil=clamp(.16+storm*.21+.53*smoothstep(44.,113.,range)
                        +.36*exp(-max(.0,world.y)*.24),.0,.97);
        float glow=step(1.001,max(color.r,max(color.g,color.b)));
        float light=.49+.28*max(.0,dot(sunDir,normal))+.17*normal.y;
        vec3 c=color*(.24+.76*day)*light*mix(vec3(1.),highSun,.38);
        paint=mix(mix(c,color*.86,glow),horizonTint,veil*(1.-.44*glow));
        gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
        // Reserve the final sliver of depth for the skyline so a real
        // navigable coast up to the fog line always draws in front of it.
        gl_Position.z=mix(.99991,.999994,clamp(range/145.,.0,1.))*gl_Position.w;
      }`,
    fragmentShader:`
      varying vec3 paint;
      void main(){
        gl_FragColor=vec4(paint,1.);
        #include <colorspace_fragment>
      }`
  })
  const mesh=new T.Mesh(geom,mat)
  mesh.name='Distant coast · '+zone
  return mesh
}
