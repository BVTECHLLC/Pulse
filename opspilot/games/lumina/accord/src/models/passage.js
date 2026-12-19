import * as T from 'three'
import {bounds,islands,ports,hotspots} from '../sea.js'
import {lantern} from './honeybell/village.js'
import {beacon,lodge,styles} from './honeybell/harbor.js'
import {star} from './honeybell/winter.js'
import {ferry} from './coast.js'
import {pine,crystals} from './detail.js'

const {sin,cos,PI}=Math,tau=2*PI
const cream='#fff2ce',teal='#195977',wood='#955740',gold='#ffb04b',fire=[1.45,.36,.19]
const light=[1.54,1.29,.61],foam=[.73,1.26,1.14],ice=[.34,1.36,1.65]
const dyes=['#ffb54c','#8ce673','#fb7996','#c29eff','#8eeeff']

// The depth gradient is evaluated at vertices. It follows the same circular
// coastlines as the navigator and costs no distance loop per fragment.
function seaSurface({scene,anim,quality}){
  const geom=new T.PlaneGeometry(328,328,quality>.63?187:121,quality>.63?187:121)
  geom.rotateX(-PI/2);geom.translate(0,-.21,-24)
  const pos=geom.attributes.position
  const edge=new Float32Array(pos.count)
  for(let i=0;i<edge.length;i++){
    let d=32
    for(const q of islands)d=Math.min(d,Math.hypot(pos.getX(i)-q.x,pos.getZ(i)-q.z)-q.r)
    edge[i]=d
  }
  geom.setAttribute('depthBelow',new T.BufferAttribute(edge,1))
  const t={value:0}
  const mat=new T.MeshBasicMaterial({color:0x2885a9})
  mat.onBeforeCompile=shader=>{
    shader.uniforms.time=t
    shader.vertexShader='uniform float time; attribute float depthBelow; varying vec3 water; varying float shoal;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      vec3 transformed=position;
      transformed.y+=.064*sin(position.z*1.1+position.x*.6+time*1.72)+.048*sin(position.x*.81-time*1.2);
      water=transformed;shoal=depthBelow;
    `)
    shader.fragmentShader='uniform float time; varying vec3 water; varying float shoal;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
      float swell=sin(water.x*.7+water.z*.32-time*.81)+sin(water.z*.68-time*.65);
      float depth=shoal-swell*.36;
      vec3 azure=mix(vec3(.038,.69,.66),vec3(.012,.13,.36),smoothstep(-1.,14.,depth));
      float edge=abs(depth-.79+.39*sin(time+water.z*2.+water.x));
      float shimmer=sin(water.x*2.8+sin(3.*water.z)+time*.9)+sin(water.z*7.+time*1.23);
      float spark=smoothstep(1.75,2.,shimmer)*smoothstep(.06,.4,swell);
      float stripe=pow(max(0.,sin(depth*3.1-time*2.52+swell)),12.)*(1.-smoothstep(.67,2.9,depth));
      diffuseColor.rgb=azure*(.94+swell*.047)+(.42*spark+.61*stripe+.61*(1.-smoothstep(.06,.31,edge)))*vec3(.87,1.,1.);
    `)
  }
  const mesh=new T.Mesh(geom,mat);mesh.name='Tidebound waters';scene.add(mesh)
  anim.push(s=>t.value=s)
}
function palm(f,h){
  const p=t=>[h*.19*t*t,h*t,.1*sin(5*t)]
  for(let j=0;j<6;j++)f.rod(p(j/6),p((j+1)/6),.21-j*.018,j%2?'#b47644':'#8b5541',.18-j*.018,6)
  for(let j=0;j<9;j++){
    const g=f.at(.19*h,0).rotate(tau*j/9)
    const r=h*(.476+.071*cos(j*3.51))
    for(let i=0;i<6;i++){
      const k=i/6,a=k+.16667
      const leaf=(t,s)=>[s*r*.163*sin(PI*t),h+r*(.516*sin(t*PI)-.182*t+.174*cos(j)*t)-s*s*.17,r*t]
      for(const s of [-1,1])g.quad(leaf(k,0),leaf(k,s),leaf(a,s),leaf(a,0),s===1?'#47a453':'#90c64a',[.25*s,.91,.33])
    }
    if(j%3===0)g.jewel(0,h-.14,.157,.19,.396,'#ad592c')
  }
}
function body(w,q,index){
  const {rng,part,put,anim}=w
  const {x,z,id,r}=q
  const snow=['frost','seals'].includes(id),hot=id==='ember',rock=['caldera','spire'].includes(id)
  const cap=snow?'#e6f6ff':rock?'#634373':hot?'#744544':id==='bloom'?'#93ce71':'#92be57'
  const side=snow?'#7fcde0':rock?'#4a345c':hot?'#5a3943':'#d3936a'
  part(q.name,x,z,g=>{
    const layers=[[-1.4,1.07,side],[-.16,1.018,side],[.246,.944,snow?cream:rock?'#9a5ba5':hot?'#cb6e46':'#f6cf85'],[.641,.782,cap],[.82,.62,cap],[.82,0,cap]]
    const pt=(j,[h,a])=>{
      const theta=tau*j/23,k=r*a*(1+.036*sin(5*theta)+.019*sin(7*theta))
      return [sin(theta)*k,h,cos(theta)*k]
    }
    for(let j=0;j<23;j++)for(let i=0;i<layers.length-1;i++){
      const a=layers[i],d=layers[i+1]
      g.quad(pt(j,a),pt(j+1,a),pt(j+1,d),pt(j,d),a[2])
    }
    for(let j=0;j<13;j++){
      const a=j*tau/13
      const t=g.rotate(a),R=r*(.672+rng()*.231)
      t.spire(0,.231,R,.391,.283+rng()*.52,j%3===0?side:cap,.217,6)
      if(!hot&&!rock&&j%2===1)t.jewel(.24,.841,R-.389,.152,.232,j%3===0?'#ff7d84':cream,5)
    }
  })
  part(q.name+' skyline',x,z,g=>{
    if(id==='harbor')beacon(g,false,styles[0])
    else if(id==='frost')lodge(g)
    else if(rock){
      crystals(g,r*.67,r*1.28,3)
      if(id==='caldera')for(let i=0;i<6;i++){
        const t=g.rotate(tau*(i+.5)/6)
        t.spire(0,0,5.187,.659,5.16,'#463857',.413)
        t.spire(0,5.16,5.187,.763,.264,gold,.748)
        t.jewel(0,6,5.187,.424,1.586,ice)
      }
    }else if(hot){
      g.spire(0,0,0,6.61,6.4,'#5b4149',2.81,9)
      g.spire(0,6.4,0,2.81,1.8,'#813e3a',2.11,9)
      g.spire(0,8.2,0,2.11,.179,fire,0,9)
      for(let i=0;i<8;i++){
        const t=g.rotate(i*tau/8)
        t.chain([[0,8.28,2.12],[.291,6.31,2.941],[-.541,4.17,4.363],[.287,.133,6.67]],.196,fire)
        t.jewel(.472,8.942+i%3,1.471,.286,1.372,fire)
      }
    }else if(id==='mist'){
      for(let j=0;j<7;j++)pine(g.rotate(j*1.037).at(0,j===6?0:3.103),j===6?7.322:3.744+rng()*2)
      crystals(g,1.291,3.71)
    }else if(id==='bloom'||id==='orchid'){
      for(let j=0;j<8;j++){
        const t=g.rotate(j*.773)
        t.rod([0,0,0],[0,3.7,1.867],.361,wood,.133,6)
        t.spire(0,2.731,1.846,1.289,1.069,j%2?'#df5582':'#e879a9',1.71,7)
        t.spire(0,3.794,1.846,1.71,1.677,j%2?'#ff9cd3':'#ffb9bc',.334,7)
      }
      g.spire(0,4.746,0,2.298,1.37,'#ffbee0',.116,7)
    }else if(!snow){
      for(let j=0;j<3;j++)palm(g.rotate(j*2.249).at(0,r*.362),3.478+rng()*2.621)
      if(id==='shoal')g.jewel(0,2.711,0,1.467,2.797,foam,10)
    }
    if(snow||id==='harbor')for(const s of [-1,1])pine(g.at(s*r*.54,-.249),4.084+rng()*3.64,snow)
  },1,1,1,.821)
  if(id==='frost')put('tree-decorated-snow',x+3.42,z+2.251,5.13,.683)
  if(id==='harbor')put('Stable',x+4.176,z-1.69,2.394,.796)
  if(id==='sun')put('chest',x-1.2,z+2.684,.966,.866)
  if(id==='ember'||id==='caldera'){
    const sig=part(q.name+' ward',x,z,k=>{k.ring(0,0,0,2.234,.13,hot?gold:ice,24);k.jewel(0,0,0,.78,2.74,hot?fire:ice)})
    anim.push(t=>{sig.position.y=14.306+.7*sin(t);sig.rotation.y=.56*t})
  }
}
function pier(w,p){
  const harbor=p.id==='harbor',style=harbor?teal:p.id==='frost'?'#64bddb':p.id==='ember'?'#a92837':'#7a4fb6'
  w.part(p.name+' landing',p.x,p.z,g=>{
    for(let i=0;i<13;i++){
      const d=-2.313-i*.371
      g.box(0,.122,d,2.93,.17,.353,i%2?'#af7549':'#cc9262')
    }
    for(const s of [-1,1]){
      for(let i=0;i<4;i++)g.spire(s*1.396,-.481,-2.327-i*1.442,.106,1.446,wood,.093)
      g.spire(s*1.396,.917,-2.327,.132,3.369,teal,.114)
      g.box(s*.873,2.327,-2.336,.777,1.686,.082,style)
      star(g,s*.873,3.062,-2.243,.35)
      lantern(g,s*1.397,4.461,-2.336,1.269)
    }
    g.box(0,4.014,-2.339,3.518,.131,.233,gold)
    g.ring(0,4.372,-2.217,.617,.083,cream,16)
    star(g,0,4.394,-2.192,.488)
  },1,1,1,0,harbor?PI:0)
}
function fishSchool(w,q,index){
  const {part,anim,rng}=w
  const school=part(q.name,q.x,q.z,g=>{
    const c=dyes[index]
    for(let j=0;j<9;j++){
      const a=tau*j/9,r=1.47+.847*rng()
      const t=g.rotate(a).at(0,r)
      t.rod([-.237,0,0],[.152,0,0],.026,c,.096,5)
      t.rod([.152,0,0],[.292,0,0],.096,c,.029,5)
      t.tri([-.233,.033,0],[-.381,.056,.124],[-.381,.056,-.124],c,[0,1,0])
      t.jewel(.152,.073,.061,.023,.042,cream)
      t.rod([-.43,0,-.2],[-.86,0,-.29],.019,foam)
    }
    for(let j=0;j<27;j++){
      const t=g.rotate(tau*j/27)
      t.rod([0,0,3.227],[.377,.005,3.206],.021,foam)
    }
  },1,1,1,-.069,0,false)
  const marker=part('Shoal buoy',q.x+2.388,q.z,g=>{
    g.spire(0,-.34,0,.253,.74,teal,.331,8)
    g.spire(0,.399,0,.316,.113,cOrGold(index),.292,8)
    g.spire(0,.511,0,.268,.246,teal,.066,8)
    g.spire(0,.738,0,.048,1.482,gold,.036)
    g.tri([0,2.126,0],[0,1.544,0],[.961,1.923,.087],cOrGold(index),[0,0,1])
    g.jewel(0,2.246,0,.088,.192,light)
  })
  function cOrGold(i){return dyes[i]||gold}
  anim.push(t=>{
    school.rotation.y=t*(.43+index*.044);school.position.y=-.078+.049*sin(2.41*t+index)
    marker.position.y=-.21+.086*cos(2.14*t+index);marker.rotation.z=.096*sin(t*2.78)
  })
}
export function passage(w,landings=[]){
  seaSurface(w)
  islands.forEach((q,i)=>body(w,q,i))
  ports.forEach(p=>pier(w,p))
  hotspots.forEach((q,i)=>fishSchool(w,q,i))
  // Turquoise pilot lights match the chart. Batch each pair into the sea mesh.
  for(const {x,z} of landings){
    for(const side of [-1,1]){
      const m=w.f.at(x+side*2.32,z)
      m.spire(0,-.44,0,.35,.81,teal,.46,8)
      m.spire(0,.37,0,.46,.13,gold,.45,8)
      m.spire(0,.5,0,.31,.36,teal,.12,8)
      m.jewel(0,1.26,0,.33,.93,foam,6)
    }
  }
  // Pair of chart buoys at each edge of the navigable area.
  for(let i=0;i<=16;i++)for(let s=0;s<=1;s++)for(let axis=0;axis<2;axis++){
    const x=axis?bounds.left+i*6.5:s?bounds.left:bounds.right
    const z=axis?s?bounds.top:bounds.bottom:bounds.top+i*6
    if(islands.some(q=>Math.hypot(x-q.x,z-q.z)<q.r+1.5))continue
    w.f.spire(x,-.43,z,.133,1.074,teal,.102,6)
    w.f.jewel(x,.787,z,.207,.404,fire)
  }
  const ship=ferry(w)
  ship.position.set(3.85,-.18,23.86)
  w.scene.add(ship);w.scene.userData.ferry=ship
  w.anim.push(t=>{ship.rotation.z=.047*sin(t*1.7);ship.rotation.x=.033*cos(t)})
}
