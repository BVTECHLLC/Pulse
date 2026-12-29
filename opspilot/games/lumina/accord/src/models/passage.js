import {bellPorts,bellColors} from '../bellspire.js'
import {bellHorizon} from './bellspire.js'
import {outports} from '../outer-isles.js'
import {blackwake} from './blackwake.js'
import {migrations} from './pelagic.js'
import {outerIsles} from './archipelago.js'
import {spinners} from './spinners.js'
import {seaSurface} from './tidewater.js'
import {bounds,islands,ports,hotspots} from '../sea.js'
import {lantern} from './honeybell/village.js'
import {beacon,lodge,styles} from './honeybell/harbor.js'
import {star} from './honeybell/winter.js'
import {ferry} from './coast.js'
import {canopy} from './garden-art.js'
import {pine,crystals} from './detail.js'

const {sin,cos,PI}=Math,tau=2*PI
const cream='#fff2ce',teal='#195977',wood='#955740',gold='#ffb04b',fire=[1.45,.36,.19]
const light=[1.54,1.29,.61],foam=[.73,1.26,1.14],ice=[.34,1.36,1.65]
const dyes=['#ffb54c','#8ce673','#fb7996','#c29eff','#8eeeff','#ffdda9','#79aaff','#ff745e','#56fbb5','#ffe294','#b692fa','#72ffee','#f97383','#fff0af']

// Identifiable port silhouettes are the same navigation landmarks that
// travelers find on foot. Each static skyline compiles into one mesh.
function brassTower(g,h,r,flag){
  g.spire(0,0,0,r,h,'#ebcca6',r*.85,8)
  g.spire(0,h,0,r*1.14,.22,gold,r*1.14,8)
  g.spire(0,h+.22,0,r*1.14,r*1.85,'#176979',r*.18,8)
  g.jewel(0,h+.22+r*1.85,0,.22,.54,gold)
  for(let i=0;i<8;i++){
    const m=g.rotate(i*PI/4)
    for(let j=1;j<h-1;j+=1.45){
      m.box(0,j,r*(.964-.15*j/h),r*.37,.87,.13,teal)
      m.box(0,j+.15,r*(.964-.15*j/h)+.068,r*.19,.57,.014,light)
    }
  }
  if(flag){
    const y=h+.41+r*1.85
    g.rod([0,y,0],[0,y+1.34,0],.04,gold)
    g.tri([0,y+1.34,0],[0,y+.61,0],[1.93,y+1.13,-.22],'#db294b')
  }
}
function roseBower(g,x,z,h,r,col){
  g.chain([[x*.45,0,z*.45],[x*.64,h*.54,z*.56],[x,h,z]],.16,'#278469')
  const flower=g.at(x,z)
  for(let i=0;i<8;i++){
    const p=flower.rotate(i*PI/4)
    const a=[0,h,.13],b=[r*.32,h+.15,r*.57],c=[0,h+r*(.55+.26*sin(i)),r],d=[-r*.32,h+.15,r*.57]
    p.tri(a,b,c,col);p.tri(a,c,d,i%2?'#cf337b':'#ff991c')
    p.jewel(0,h+.35,r*.25,.11,.54,light)
  }
  flower.jewel(0,h+.07,0,r*.33,r*.36,light)
}
function haven(g,id){
  if(id==='gale'){
    brassTower(g.at(0,-.34),6.81,1.43,true)
    for(let i=0;i<7;i++){
      const t=g.rotate((i+.5)*tau/7)
      brassTower(t.at(0,2.62),2.11+(i%3)*.76,.73,i%2===1)
    }
  }else if(id==='orchid'){
    for(let j=0;j<5;j++){
      const t=g.rotate(j*tau/5)
      roseBower(t,0,1.94,1.87+.59*j,1.14,j%2?'#ff5db8':'#ffb4cb')
      for(const k of [-1,1]){
        const a=t.at(.38*k,1.65,.51*k)
        a.tri([0,0,0],[k*.61,1.36,.29],[0,2.56,1.27],'#69c857')
        a.tri([0,0,0],[0,2.56,1.27],[-k*.53,1.36,.29],'#22865e')
      }
    }
    roseBower(g,0,0,5.42,2.07,'#ff94d8')
  }else if(id==='lagoon'){
    for(const s of [-1,1]){
      const p=g.at(2.16*s,0)
      p.spire(0,0,0,.76,4.47,'#497c97',.47)
      p.spire(0,4.47,0,.75,.35,gold,.75)
      p.jewel(0,5.5,0,.48,1.54,ice)
      for(let i=0;i<5;i++){
        const t=p.rotate(i*2.4).at(0,1.1)
        const coral=i%2?'#fc638c':'#a16ed4'
        t.chain([[0,0,0],[0,1.52,.13],[.22,2.84,.32]],.18,coral)
        t.chain([[0,1.43,.13],[-.51,1.92,.22],[-.57,2.57,.32]],.13,coral)
        t.jewel(-.57,2.61,.32,.12,.3,foam)
      }
    }
    g.ring(0,3.13,0,2.32,.26,'#555d94',32)
    g.ring(0,3.13,.05,2.21,.063,foam,32)
  }
}
function portMagic({part,anim},{id,x,z}){
  if(id==='gale'){
    const cog=part('The great escapement',x,z+1.11,g=>{
      g.ring(0,0,0,1.26,.29,gold,24)
      g.ring(0,0,.07,.91,.09,light,24)
      g.ring(0,0,.03,.44,.44,teal,16)
      g.jewel(0,0,.11,.26,.61,fire)
      for(let j=0;j<12;j++){
        const a=j*PI/6,xy=(r,d)=>[r*sin(a+d),r*cos(a+d),.035]
        g.quad(xy(1.19,-.149),xy(1.55,-.098),xy(1.55,.098),xy(1.19,.149),gold,[0,0,1])
        if(!(j%2))g.rod(xy(.25,0),xy(1.14,0),.071,gold)
      }
    },1,1,1,5.91)
    anim.push(t=>cog.rotation.z=.23*t)
  }else if(id==='lagoon'){
    const pearl=part('Oracle of the Gate',x,z,g=>{
      g.jewel(0,0,0,.77,2.56,ice,9)
      for(let i=0;i<9;i++)g.rotate(i*tau/9).jewel(0,.41*sin(i*2),1.18,.15,.41,foam)
    })
    anim.push(t=>{pearl.rotation.y=t;pearl.position.y=3.85+.26*sin(t*2)})
  }else if(id==='orchid'){
    const seeds=part('Lantern seeds',x,z,g=>{
      for(let i=0;i<32;i++)g.rotate(i*2.41).jewel(0,1.43+5.1*i/32,3+.51*sin(2*i),.069,.19,light)
    },1,1,1,0,0,false)
    anim.push(t=>{seeds.rotation.y=.44*t;seeds.position.y=.15*cos(2*t)})
  }
}

function seaLife({part,anim,quality}){
  // A few shoals of silver dolphins trace fixed runs between the ports.
  // The shape, tail stock and dorsal fin are one silhouette, animated on a
  // ballistic arc. No hitbox or movement interaction on a navigable route.
  const schools=[[0,4],[-58,-22],[64,-19],[12,-64],[-160,88],[175,64],[135,-116],[-36,-145]]
  for(const [x,z] of schools){
    const pod=part('Silverback dolphins',x,z,g=>{
      for(let j=0;j<(quality>.62?3:2);j++){
        const f=g.at(j*1.35,cos(j*2)*.91)
        const blue='#236199',pale='#89dbed'
        f.rod([0,0,-.73],[0,0,.19],.089,blue,.28,8)
        f.rod([0,0,.19],[0,.02,.67],.28,blue,.14,8)
        f.rod([0,.02,.67],[0,.011,.744],.14,blue,.005,8)
        f.rod([0,0,-.73],[0,.02,-.83],.089,blue,.012,5)
        f.rod([0,-.04,.63],[0,-.022,.98],.093,pale,.049)
        f.rod([0,-.124,-.41],[0,-.061,.566],.092,pale,.164,6)
        f.rod([0,.054,.02],[0,.52,-.21],.13,blue,.002,5)
        f.tri([0,.18,.21],[0,.52,-.21],[0,.12,-.28],blue)
        for(const k of [-1,1]){
          f.jewel(k*.188,.037,.463,.043,.087,'#0c213c')
          f.tri([0,0,-.68],[.39*k,.071,-.99],[.08*k,0,-.86],blue)
          f.tri([.17*k,-.04,.11],[.55*k,-.28,-.42],[.15*k,-.04,-.21],pale)
        }
      }
    },1,1,1,0,0,false)
    anim.push((t,dt,p)=>{
      const a=t*.39+x*.73+PI*.55,phase=(t*.48+Math.abs(z)*.23)%1
      pod.visible=phase<.8&&(!p||Math.hypot(x-p.x,z-p.z)<38)
      if(!pod.visible)return
      pod.position.set(x+7*cos(a),2.17*sin(phase*PI/.8)-.96,z+5*sin(a))
      if(p&&Math.hypot(p.x-pod.position.x,p.z-pod.position.z)<2.7)pod.visible=false
      pod.rotation.order='YXZ'
      pod.rotation.y=Math.atan2(-7*sin(a),5*cos(a))
      pod.rotation.x=-.77*cos(phase*PI/.8)
    })
  }
  for(const [x,z] of [[2,7],[-26,-33],[30,-26]]){
    const flock=part('Windriders',x,z,g=>{
      for(let i=0;i<7;i++){
        const f=g.at(7*sin(i)*i/7,i*1.36)
        const y=1.57*sin(4*i)
        for(const k of [-1,1]){
          f.tri([0,y,.24],[k*.48,y+.17,0],[0,y,-.18],cream)
          f.tri([k*.39,y+.13,.045],[k*.97,y+.04,-.23],[k*.24,y+.09,-.1],cream)
          f.tri([k*.76,y+.066,-.13],[k*1.03,y+.02,-.26],[k*.65,y+.079,-.183],teal)
        }
        f.rod([0,y,-.16],[0,y,.23],.08,cream,.047)
      }
    },1,1,1,0,0,false)
    anim.push(t=>{
      const a=t*.21+z
      flock.position.set(x+13*cos(a),6.6+.41*sin(2*t),z+13*sin(a))
      flock.rotation.y=-a;flock.rotation.z=.17+.16*sin(a*3)
    })
  }
}
function palm(f,h){
  const p=t=>[h*.19*t*t,h*t,.1*sin(5*t)]
  for(let j=0;j<6;j++)f.rod(p(j/6),p((j+1)/6),.21-j*.018,j%2?'#b47644':'#8b5541',.18-j*.018,6)
  f.foliage(()=>fronds(f,h))
}
function fronds(f,h){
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
  const snow=!!bellPorts[id]||['frost','seals','aurora','rime'].includes(id),hot=id==='ember'||id==='cinder',rock=['caldera','spire','orbit'].includes(id)
  const cap=id==='gale'?'#7f7882':id==='lagoon'||id==='scribe'?'#588eb5':id==='orchid'?'#2b956c':snow?'#e6f6ff':rock?'#634373':hot?'#744544':id==='bloom'?'#93ce71':'#92be57'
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
    // Break the circular collision shore with low tide pools, outcrops,
    // layered undergrowth and banks of flowers facing the shipping lanes.
    const green=!hot&&!rock&&!snow&&id!=='gale'&&id!=='lagoon'
    const bud=id==='bloom'||id==='orchid'?'#ff6da4':'#ffd346'
    for(let j=0;j<17;j++){
      const t=g.rotate(j*tau/17+.075*sin(j))
      const R=r*(.601+rng()*.14),h=.28+rng()*.82
      if(j%3!==2){
        const crag=snow?'#a6dbec':hot||rock?side:j%2?'#8b7875':'#a58772'
        const size=(.36+rng()*.51)*r/7
        t.spire(0,-.28,r*.923,size,h+.23,crag,size*.74,5)
        t.spire(0,h-.05,r*.923,size*.74,.27,snow?cream:crag,.013,5)
        t.spire(.51,-.2,r*.95,size*.61,h*.48,side,.019,5)
      }
      if(green){
        const b=t.at(0,R)
        b.spire(0,.514,0,.62,h*.71,'#268359',.79,5)
        b.spire(0,.514+h*.71,0,.79,.51,j%2?'#6ac657':'#98d346',.091,5)
        for(let i=-1;i<=1;i++){
          const d=b.rotate(i*.47)
          d.tri([-.17,.38,.71],[.17,.38,.71],[i*.23,1.03+.32*sin(j+i),1.1],'#238257')
          if(!i||j%3===0)d.jewel(0,1.03+.32*h,.52,.181,.39,i===0?bud:cream,4)
        }
      }else if(j%2)t.jewel(0,.971,R,.51,h*2.1,snow?ice:hot?fire:rock?'#b23be0':side,5)
    }
    if(id==='bloom'||id==='shoal'||id==='sun'){
      // A tucked-away fisher's hut stands opposite the arrival channel.
      const hut=g.rotate(id==='shoal'?-.64:.64).at(0,r*.47)
      hut.box(0,.74,0,1.79,1.52,1.6,cream)
      hut.box(0,.78,.816,.56,1.21,.08,teal)
      for(const k of [-1,1]){
        hut.box(k*.59,1.42,.827,.31,.37,.067,light)
        hut.box(k*.79,.771,.857,.131,1.55,.14,wood)
      }
      hut.spire(0,2.08,0,1.71,1.39,id==='bloom'?'#a43754':'#157f82',.12,7)
      hut.jewel(0,3.49,0,.133,.48,gold)
      hut.rod([.81,2.2,.96],[2.11,1.72,1.16],.022,wood)
      lantern(hut,1.77,1.66,1.1,.91)
      hut.rod([2.11,.64,1.16],[2.11,1.84,1.16],.056,wood)
    }
  })
  if(bellPorts[id])return bellHorizon(w,q)
  if(r>10)return // The outer island skylines are built as a separate group.
  part(q.name+' skyline',x,z,g=>{
    if(id==='kestrel'){
      for(let j=0;j<7;j++){
        const t=g.rotate(j*tau/7).at(0,j?3.4:0),h=j?2.3+3.4*rng():7.1
        t.spire(0,0,0,1.82,h,'#5e7464',1.24)
        t.spire(0,h,0,1.34,.39,'#9ecc54',1.23)
        t.spire(0,h+.39,0,1.22,.42,'#79ab4b')
        t.spire(0,h+.71,0,.55,.26,'#95573a',.66)
        for(let k=0;k<3;k++)t.rotate(k*2.1).jewel(0,h+1,.26,.13,.39,'#fff8da')
        t.rod([0,h+1.26,0],[.47,h+1.33,0],.18,cream,.081,6)
        t.jewel(.49,h+1.48,0,.16,.41,cream)
        t.tri([.6,h+1.56,0],[.6,h+1.47,0],[.82,h+1.49,0],gold)
      }
    }else if(id==='scribe'){
      for(let j=0;j<3;j++){
        const t=g.rotate(j*tau/3)
        haven(t.at(0,2.91),'lagoon')
        t.ring(0,6.2,2.88,1.54,.12,ice,21)
      }
      g.jewel(0,5.61,0,2.16,9.78,'#257288',8)
      for(let i=0;i<8;i++){
        const t=g.rotate(i*tau/8)
        t.chain([[0,2.17,.74],[0,5.61,2.21],[0,9.85,.31]],.088,ice)
        t.jewel(0,5.61,2.23,.21,1.17,light)
      }
      g.ring(0,9.68,0,1.21,.127,light,20)
    }else if(id==='aurora'){
      for(let i=0;i<9;i++){
        const t=g.rotate(i*tau/9).at(0,i?3.9:0)
        const h=i?3+2.7*rng():8.2
        t.spire(0,0,0,1.58,h,'#529abe',1.17,8)
        for(let j=0;j<6;j++)t.rotate(j*tau/6).jewel(0,h*.69,1.19,.21,h*.37,ice)
        t.spire(0,h,0,1.37,.33,cream,1.42,8)
        t.spire(0,h+.33,0,1.42,2.77,'#9878d4',0,8)
        t.jewel(0,h+3.12,0,.29,.8,light)
      }
    }else if(id==='gale'||id==='lagoon'||id==='orchid')haven(g,id)
    else if(id==='settlement'){
      // A weeping willow with lanterns marks the two paths to Willowstead.
      g.spire(0,0,0,1.2,4.6,wood,.52,9)
      for(let j=0;j<15;j++){
        const t=g.rotate(tau*j/15),r=2.7+.66*sin(4*j),h=5.2+.74*cos(2*j)
        t.rod([0,3,0],[0,h,r],.22,wood,.073)
        if(j%2||w.b.simple)t.jewel(0,h,r*.78,1.57,2.56,j%2?'#16635b':'#3a9569',8)
        else canopy(t.at(0,r*.78),1.49,h,j+42,'green',true)
        for(const s of [-1,1]){
         const end=1.01+.93*(1+sin(j*2.1+s)),color=s>0?'#a4d373':'#53b880'
         t.chain([[0,h,r],[s*.43,h+.21,r+.78],[s*.66,h-.8,r+1.33],[s*.71,end,r+1.17]],.097,color)
         if(j%3===0&&s<0)lantern(t,s*.71,end-.22,r+1.17,.84)
        }
      }
      canopy(g,2.65,5.78,71,'green',w.b.simple)
    }
    else if(id==='harbor')beacon(g,false,styles[0])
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
    }else if(id==='bloom'){
      for(let j=0;j<8;j++){
        const t=g.rotate(j*.773)
        const high=3.91+.69*cos(j*2.44)
        t.rod([0,0,0],[0,high,1.867],.361,wood,.133,6)
        canopy(t.at(0,1.846),1.84,high,j,'pink',w.b.simple)
        if(j%2===0){
          t.rod([0,high,2.67],[0,high-1.29,2.67],.013,wood)
          lantern(t,0,high-1.45,2.67,1.27)
        }
      }
      canopy(g,2.14,5.28,17,'pink',w.b.simple)
    }else if(!snow){
      for(let j=0;j<3;j++)palm(g.rotate(j*2.249).at(0,r*.362),3.478+rng()*2.621)
      if(id==='shoal')g.jewel(0,2.711,0,1.467,2.797,foam,10)
    }
    if(snow||id==='harbor')for(const s of [-1,1])pine(g.at(s*r*.54,-.249),4.084+rng()*3.64,snow)
  },1,1,1,.821)
  portMagic(w,q)
  if(id==='frost')put('tree-decorated-snow',x+3.42,z+2.251,5.13,.683)
  if(id==='harbor')put('Stable',x+4.176,z-1.69,2.394,.796)
  if(id==='sun')put('chest',x-1.2,z+2.684,.966,.866)
  if(id==='ember'||id==='caldera'){
    const sig=part(q.name+' ward',x,z,k=>{k.ring(0,0,0,2.234,.13,hot?gold:ice,24);k.jewel(0,0,0,.78,2.74,hot?fire:ice)})
    anim.push(t=>{sig.position.y=14.306+.7*sin(t);sig.rotation.y=.56*t})
  }
}
function pier(w,p){
  const harbor=p.id==='harbor',style=bellColors[p.id]||(p.id==='settlement'?'#137760':outports[p.id]?.hue||(p.id==='orchid'?'#ce2c74':p.id==='lagoon'?'#1fa4af':p.id==='gale'?'#b84739':harbor?teal:p.id==='frost'?'#64bddb':p.id==='ember'?'#a92837':'#7a4fb6'))
  w.part(p.name+' landing',p.x,p.z,g=>{
    for(let i=0;i<13;i++){
      const d=-2.313-i*.371
      g.box(0,.122,d,2.93,.17,.353,i%2?'#af7549':'#cc9262')
    }
    for(const s of [-1,1]){
      for(let i=0;i<4;i++)g.spire(s*1.396,-.481,-2.327-i*1.442,.106,1.446,wood,.093)
    }
  },1,1,1,0,harbor?PI:0)
  const sign=w.part(p.name+' · pennants',p.x,p.z,g=>{
    for(const s of [-1,1]){
      g.spire(s*1.396,.917,-2.327,.132,3.369,teal,.114)
      g.box(s*.873,2.327,-2.336,.777,1.686,.082,style)
      star(g,s*.873,3.062,-2.243,.35)
      lantern(g,s*1.397,4.461,-2.336,1.269)
    }
    g.box(0,4.014,-2.339,3.518,.131,.233,gold)
    g.ring(0,4.372,-2.217,.617,.083,cream,16)
    star(g,0,4.394,-2.192,.488)
  },1,1,1,0,harbor?PI:0)
  // Lower the pennants behind the camera-facing boat. At launch a fixed
  // overhead arch would frame the mast and obscure the first aiming reticle.
  const z=p.z+(harbor?2.33:-2.33)
  w.anim.push((time,dt,boat,cam)=>{
    if(!boat||!cam?.position)return
    const x=p.x-boat.x,y=z-boat.z
    const u=cam.position.x-boat.x,v=cam.position.z-boat.z
    const d=Math.sqrt(u*u+v*v)||1
    const ahead=(x*u+y*v)/d,offset=Math.abs(x*v-y*u)/d
    const clearance=Math.min(1,Math.max(0,(offset-2)*.47,(ahead-d+2)*.5,(1.3-ahead)*.8))
    sign.visible=clearance>0
    sign.position.y=(clearance-1)*5.55
  })
}
function fishSchool(w,q,index){
  const {part,anim,rng}=w
  const school=part(q.name,q.x,q.z,g=>{
    const c=cOrGold(index)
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
  anim.push((t,dt,p)=>{
    school.visible=marker.visible=!p||Math.hypot(q.x-p.x,q.z-p.z)<48
    if(!school.visible)return
    school.rotation.y=t*(.43+index*.044);school.position.y=-.078+.049*sin(2.41*t+index)
    marker.position.y=-.21+.086*cos(2.14*t+index);marker.rotation.z=.096*sin(t*2.78)
  })
}
export function passage(w,landings=[]){
  seaSurface(w)
  seaLife(w)
  migrations(w)
  blackwake(w)
  outerIsles(w)
  spinners(w)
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
  for(let i=0;i<24;i++)for(let s=0;s<=1;s++)for(let axis=0;axis<2;axis++){
    const f=(i+(axis?s:1-s))/24
    const x=axis?bounds.left+f*(bounds.right-bounds.left):s?bounds.left:bounds.right
    const z=axis?s?bounds.top:bounds.bottom:bounds.top+f*(bounds.bottom-bounds.top)
    if(islands.some(q=>Math.hypot(x-q.x,z-q.z)<q.r+1.5))continue
    w.f.spire(x,-.43,z,.133,1.074,teal,.102,6)
    w.f.jewel(x,.787,z,.207,.404,fire)
  }
  const ship=ferry(w)
  ship.position.set(3.85,-.18,23.86)
  w.scene.add(ship);w.scene.userData.ferry=ship
  w.anim.push(t=>{ship.rotation.z=.047*sin(t*1.7);ship.rotation.x=.033*cos(t)})
}
