// Three accessible landings on the old sailing chart. Movement footprints are
// shared with the navigator. The skyline, insects and fish never block a shot.
import {scenery} from '../landmarks.js'
import {surveys} from '../surveys.js'
import {cobble,rosette} from './detail.js'
import {lamp} from './coast.js'

const {sin,cos,PI}=Math,tau=2*PI
const ink='#242642',brass='#e3ac53',bronze='#996142',teal='#1d646a',shell='#ffe7b4'
const amber=[1.44,.78,.27],rose=[1.32,.48,.72],aqua=[.31,1.11,1.47]
const themes={
  orchid:{stone:'#344f56',rim:'#6aa764',light:rose,seal:surveys.petal},
  gale:{stone:'#3f4558',rim:brass,light:amber,seal:surveys.brass},
  lagoon:{stone:'#253557',rim:'#268b9a',light:aqua,seal:surveys.star}
}

function sigil({f,anim,part},theme){
  const {seal:{x,z,id,name},stone,rim,light}=theme
  const g=f.at(x,z)
  g.spire(0,-.06,0,.85,.35,stone,.79,8)
  g.spire(0,.29,0,.81,.1,brass,.74,8)
  g.spire(0,.39,0,.63,.62,rim,.47,8)
  g.spire(0,1.01,0,.74,.18,brass,.76,8)
  g.spire(0,1.19,0,.71,.04,light,0,8)
  const stoneSeal=part(name,x,z,a=>{
    a.jewel(0,0,0,.36,.97,light,5)
    for(let k=0;k<2;k++)a.rotate(k*PI/2).ring(0,0,0,.67,.046,brass,16)
    for(let j=0;j<8;j++)a.rotate(j*PI/4).jewel(0,0,.69,.052,.27,light)
  })
  anim.push((t,dt,p)=>{
    const found=p?.sigils?.[id]
    stoneSeal.position.y=(found?1.72:2.28)+.15*cos(t*2.2)
    stoneSeal.rotation.y=t*.91
    stoneSeal.scale.setScalar(found?.48:1)
  })
  rosette(g,2.3,[stone,rim,light])
}

function threshold(w,theme){
  const {f}=w
  const {stone,rim,light}=theme
  f.box(0,.015,15,75,.022,.26,stone)
  f.box(0,.038,15,75,.013,.108,light)
  for(const s of [-1,1]){
    const g=f.at(s*2.5,15)
    g.spire(0,-.04,0,.33,.54,stone,.29,8)
    g.spire(0,.5,0,.32,.12,rim,.23,8)
    g.jewel(0,1.1,0,.26,1.02,light)
    for(let j=0;j<9;j++)g.rotate(j*tau/9).jewel(0,.63,.29,.045,.32,brass)
    for(let j=0;j<3;j++){
      const z=17.9+j*.56
      f.quad([0,.032,z],[s*.49,.032,z+.26],[s*.49,.032,z+.39],[0,.032,z+.13],rim,[0,1,0])
    }
  }
  rosette(f,6.05,[stone,rim,light],-15,.062)
  for(let i=0;i<12;i++){
    const j=f.at(0,-15).rotate(i*tau/12)
    j.tri([-.25,.064,6.2],[.25,.064,6.2],[0,.064,i%3?6.6:7.03],i%3?rim:light,[0,1,0])
  }
}

// Layered, folded petals with a central vein. Keep the outside silhouette
// curved even when the inner petals are omitted at lower quality.
function leaf(g,y,r,rise,bend,colors,width=.38){
  const p=(t,s)=>[s*width*r*sin(PI*t),y+r*(t*rise+bend*sin(t*PI)-.1*Math.abs(s)*sin(PI*t)),t*r]
  for(const s of [-1,1])for(let j=0;j<4;j++){
    const a=j*.25,d=a+.25
    const c=colors[s===1?0:1]
    if(!j)g.tri(p(a,0),p(d,0),p(d,s),c)
    else if(j===3)g.tri(p(a,0),p(d,0),p(a,s),c)
    else g.quad(p(a,0),p(d,0),p(d,s),p(a,s),c)
  }
}
function bloom(g,h,small){
  const r=h*.47
  g.spire(0,-.32,0,r*.21,h+.32,'#2e5356',r*.13,7)
  const layers=small?2:3
  for(let ring=0;ring<layers;ring++)for(let j=0;j<7;j++){
    const k=g.rotate(tau*j/7+ring*1.32)
    const tip=ring===0?-.09:ring===1?.32:1.15
    leaf(k,h*(.84+.083*ring),r*(1.45-.42*ring),tip,.27,[
      ['#196965','#379057'],['#cb397c','#f46192'],['#ff8db6','#f43179']
    ][ring])
    k.jewel(0,h*1.094,r*.13,r*.064,h*.32,j%2?rose:amber)
  }
  g.jewel(0,h*1.17,0,r*.19,h*.37,'#ffda72')
  for(let j=0;j<5;j++){
    const k=g.rotate(j*1.265)
    k.rod([0,h*.42,0],[0,.03,r*.67],.21,'#357351',.073,5)
  }
}
function fig(g,h,small){
  const bark='#6c4246'
  g.rod([0,-.51,0],[.37,h*.63,.25],.92,bark,.6,7)
  for(let j=0;j<(small?4:7);j++){
    const k=g.rotate(2.399*j),v=h*(.74+.17*cos(j*4.8))
    k.rod([0,1.61,0],[0,.03,1.53],.42,bark,.15,5)
    k.rod([.13,h*.39,.18],[0,v,2.07],.5,bark,.24,5)
    k.spire(0,v-.95,2.07,1.45,1.09,j%2?'#155752':'#1c7063',2.13,7)
    k.spire(0,v+.14,2.07,2.13,1.47,j%2?'#55ab65':'#76af59',.21,7)
    for(let u=0;u<2;u++){
      const x=u*.83-.52,len=1.2+.77*(j%3)
      k.rod([x,v-.51,2.49],[x,v-len,2.58],.035,'#365444')
      k.jewel(x,v-len,2.58,.18,.69,u?amber:rose)
    }
  }
}
function moths(w){
  const {part,anim,b}=w
  // A moving trail to the western inscription. Each pair of wings folds
  // around its own hinge instead of scaling the entire animal.
  for(let j=0;j<(b.simple?3:7);j++){
    const r=.22+(j%3)*.08,x=-5-j*1.8,z=9-j*2.3
    const insect=part('Orchid moth',x,z,g=>{
      g.rod([0,0,-r*.6],[0,0,r*.59],r*.12,ink,r*.049)
      for(const s of [-1,1])g.rod([0,0,-r*.51],[r*.33*s,.14,-r*.82],.01,brass)
    })
    for(const s of [-1,1]){
      const wing=part('Moonlit wing',0,0,g=>{
        const a=[0,0,-r*.31],d=[s*1.23*r,0,-r],c=[s*r,0,.069],e=[s*r*.61,0,r*.81]
        g.tri(a,d,c,j%2?amber:rose,[0,1,0])
        g.tri(a,c,e,j%2?rose:'#973455',[0,1,0])
        g.tri(a,e,[0,0,r*.45],ink,[0,1,0])
      })
      insect.add(wing)
      anim.push(t=>wing.rotation.z=s*(.31+.71*sin(t*13.1+j)))
    }
    anim.push(t=>{
      const a=t*.73+1.94*j
      insect.position.set(x+1.62*cos(a),1.56+.58*sin(2.61*a),z+1.39*sin(a))
      insect.rotation.y=a
    })
  }
}
function understory(w){
  const {b,f,id}=w
  const wet=id==='lagoon'
  const leaves=wet?['#288378','#62c5b3']:['#1a7452','#7bb542']
  const petals=wet?['#f67471','#ffb067']:['#d02766','#ff90b5']
  for(const s of [-1,1])for(let j=0;j<10;j++){
    const x=s*(4.9+1.8*cos(j*4.1+s)+j*.31),z=17-j*4.1
    const g=f.at(x,z,j*2.41)
    const h=.41+.152*Math.cos(j*1.69)
    for(let i=0;i<5;i++){
      const k=g.rotate(1.26*i)
      leaf(k,.06,h*2.3,.12+.49*cos(i),.35,leaves)
      if(b.simple&&i%2)continue
      const c=k.at(0,.67)
      if(wet){
        c.spire(0,.015,0,.16,h,teal,.12,7)
        c.spire(0,h,0,.15,.13,i%2?aqua:rose,.085,7)
        c.spire(0,h+.13,0,.085,-.073,ink,0,7)
      }else{
        c.spire(0,.04,0,.038,h,'#286246',.03,4)
        for(let n=0;n<5;n++){
          const petal=c.rotate(1.26*n)
          petal.quad([0,h,0],[.12,h+.12,.17],[0,h+.14,.32],[-.12,h+.12,.17],petals[n%2],[0,1,0])
        }
        c.jewel(0,h+.12,0,.075,.21,amber)
      }
    }
  }
}
function margins(w,theme){
  const {f,id}=w
  for(let i=0;i<3;i++){
    const edge=i===0?f.at(0,-25.6):f.at(i===1?-40.4:40.4,-1.5,i===1?PI/2:-PI/2)
    if(id==='gale'){
      edge.box(0,-1,0,i?48:80,2,3.16,ink)
      edge.box(0,.91,0,i?48:80,.12,3.18,brass)
      for(let j=-7;j<=7;j++)edge.box(j*3.1,.11,1.62,2.69,.57,.16,teal)
      continue
    }
    const wild=id==='orchid'
    edge.box(0,-1,-2.04,i?50:80,.95,6.67,theme.stone)
    for(let j=-7;j<=7;j++){
      const h=1.57+1.1*cos(j*1.72+i),x=3.2*j
      const g=edge.at(x,-.62)
      g.spire(0,-1,0,2.62,h+1,theme.stone,1.6,7)
      g.spire(0,h,0,1.65,.47,theme.rim,.01,7)
      if(j%3!==0)continue
      if(wild)bloom(g.at(0,1.31),2.39+h*.72,true)
      else coral(g,3.69+h,true)
    }
  }
  if(id!=='gale')understory(w)
}
function orchard(w){
  const {f,b,rng}=w
  for(const [key,x,z] of scenery.orchid){
    const g=f.at(x,z,rng()*tau)
    if(key==='fig')fig(g,7.54+rng()*2.83,b.simple)
    if(key==='bloom')bloom(g,3.48+rng()*2.1,b.simple)
  }
  // The mother orchid marks the northern end of the path.
  bloom(f.at(0,-26),10.4,false)
  for(const s of [-1,1]){
    for(let i=0;i<9;i++){
      const x=i<6?s*(41+rng()):s*(8+i%3*6.5),z=i<6?17-i*7.21:-26
      fig(f.at(x,z,i),8.45+rng()*6.13,true)
    }
    for(let j=0;j<6;j++){
      const x=s*(9+rng()*11),z=18-j*6.57
      for(let i=0;i<5;i++)leaf(f.at(x,z,i*1.26),.04,.8+.7*rng(),.27,.36,['#558239','#80b958'])
    }
  }
  for(let j=0;j<28;j++){
    const z=14-j*.885,x=sin(j*.32)*1.5
    for(let i=-1;i<=1;i++)cobble(b,rng,x+1.32*i,z,1.27,.82,['#b59d7f','#ae8e71','#aaaf8d'][j%3],.02)
  }
  for(let j=0;j<(b.simple?148:312);j++){
    const x=rng()*45-22,z=19-rng()*40
    const g=f.at(x,z,j)
    const r=.075+.1*rng()
    g.tri([0,.028,-r],[r,.028,0],[0,.051,r],j%3?'#eb87a3':'#ffb4b5',[0,1,0])
    if(Math.abs(x)<5)continue
    for(let i=0;i<4;i++)g.rotate(i*1.59).tri([-.062,.01,0],[.049,.019,0],[0,.18+rng()*.34,.19],i%2?'#91c359':'#3d8847')
  }
  moths(w)
}

export function isleScene(w){
  const theme=themes[w.id]
  if(!theme)return false
  margins(w,theme)
  threshold(w,theme)
  sigil(w,theme)
  if(w.id==='orchid')orchard(w)
  else if(w.id==='gale')skyline(w)
  else depths(w)
  return true
}

function clockwheel(g,r,count){
  g.ring(0,0,0,r,r*.18,brass,32)
  g.ring(0,0,.03,r*.87,r*.04,amber,32)
  g.ring(0,0,0,r*.23,r*.23,bronze,16)
  g.jewel(0,0,.09,r*.14,r*.28,amber)
  for(let j=0;j<count;j++){
    const a=j*tau/count,d=a+tau/count*.57
    const p=(t,u)=>[r*sin(t)*u,r*cos(t)*u,0]
    g.quad(p(a,.99),p(d,.99),p(d,1.14),p(a,1.14),brass,[0,0,1])
    if(j%3===0)g.rod(p(a,.16),p(a,.9),r*.055,brass)
  }
}
function gable(g,h,bright){
  g.box(0,-.84,0,5.6,h+.84,3.4,bright?'#c8b49e':'#948f94')
  g.box(0,1,1.69,5.37,h-1.29,.31,ink)
  for(let j=0;j<5;j++){
    g.facing(j-2,1.14,1.9,.68,h-1.62,.14,j%3?amber:'#8f7584')
    for(let k=2.7;k<h-.64;k+=1.74)g.facing(j-2,k,2.06,.78,.32,.14,ink)
  }
  g.box(0,h-.42,0,5.92,.27,3.67,teal)
  g.box(0,h-.13,0,6,.13,3.71,brass)
  g.spire(0,h,0,4,3.7,teal,.4,8)
  g.spire(0,h+3.5,0,.61,2,brass,0,7)
  g.jewel(0,h+4.43,0,.36,.71,amber)
}
function skyline(w){
  const {f,anim,part,b,rng}=w
  for(const s of [-1,1]){
    const x=s*5.78
    f.box(x,-1,-24.37,3.6,12.25,3.55,teal)
    for(let j=0;j<4;j++){
      const y=1.34+2.67*j
      f.box(x,y,-24.37,3.94,.23,3.76,brass)
      f.facing(x,y+.48,-22.53,1.67,1.43,.19,amber)
      f.facing(x,y+.45,-22.27,.21,1.5,.06,teal)
    }
    f.spire(x,11.25,-24.37,2.74,5.6,'#21898d',.11,8)
    f.jewel(x,16.77,-24.37,.37,1.04,amber)
    for(let j=0;j<3;j++)gable(f.at(s*(10.53+j*5.74),-25.6),6.32+rng()*4.44,j%2)
    for(let j=0;j<8;j++)gable(f.at(s*41.29,17-j*5.63,-s*PI/2),5.4+rng()*5.4,j%3)
    for(let j=0;j<7;j++){
      const x=s*(5.23+j*5.1),z=-33-rng()*3
      f.spire(x,-1,z,4.81,11.76+rng()*8.43,'#45576e',2.41,8)
    }
  }
  f.box(0,7.54,-24.7,10.64,3.01,1.85,ink)
  f.box(0,10.32,-24.51,11.64,.36,2.07,brass)
  f.ring(0,8.52,-23.54,4.25,4.25,ink,32)
  const main=part('Admiralty drive',0,-23.16,g=>clockwheel(g,3.45,24),1,1,1,8.52)
  const gears=[-1,1].map(s=>part('Tide escapement',s*3.95,-23,g=>clockwheel(g,1.74,12),1,1,1,4.53))
  anim.push(t=>{
    main.rotation.z=-t*.17
    for(const wheel of gears)wheel.rotation.z=t*.34
  })
  // A tramway ends just short of the Admiral's compass. Broken paving and
  // sections of inlaid brass mark the six side streets to the compounds.
  for(let j=0;j<27;j++){
    const z=18.9-j*1.136
    for(let i=-3;i<=3;i++){
      const x=i*1.73+(j%2)*.71
      cobble(b,rng,x,z,1.69,1.08,['#987e70','#9f9381','#938f87','#877a76'][(j+i+4)%4],.022)
    }
    if(z<-8.78)continue
    for(const s of [-1,1]){
      f.box(s*1.32,.025,z,.19,.01,1.12,teal)
      f.box(s*1.32,.035,z,.066,.008,1.12,brass)
    }
  }
  for(const s of [-1,1]){
    for(let j=0;j<3;j++){
      const z=8-j*11
      for(let k=0;k<5;k++){
        if(j<2)f.box(s*(3.43+.65*k),.036,z,.49,.012,1.59,shell)
        f.box(s*(12.22+.65*k),.022,z,.46,.015,1.59,'#8a8a99')
      }
      lamp(f.at(s*19.2,z,s<0?0:PI),3.58)
    }
    for(let k=0;k<7;k++){
      const z=13.92-k*5.59,x=s*38.21
      f.spire(x,0,z,.124,5.41,ink,.087)
      f.jewel(x,5.52,z,.19,.47,amber)
      f.rod([x,5.11,z],[x,5.11,z-1.76],.063,brass)
      const g=f.at(x,z-.84,PI*.5)
      g.box(0,3.11,0,1.5,1.98,.066,'#ae2945')
      g.tri([-.75,3.14,0],[.75,3.14,0],[0,2.16,0],'#ae2945')
      for(const side of [-1,1])g.ring(0,3.95,side*.049,.48,.106,brass,6)
    }
  }
  // Seagulls banking in the sea breeze above each row of warehouses.
  for(let i=0;i<(b.simple?2:5);i++){
    const bird=part('Silver gull',0,0,g=>{
      g.rod([0,0,-.3],[0,0,.32],.056,'#e7ecff',.11,6)
      g.rod([0,0,.27],[0,0,.55],.096,brass,.003)
      for(const s of [-1,1]){
        g.tri([0,0,.27],[0,0,-.21],[s*.81,.24,0],'#faf6ef')
        g.tri([s*.59,.18,.05],[s*.36,.1,-.12],[s*.98,.16,-.31],ink)
      }
    })
    anim.push(t=>{
      const a=i*1.26+t*.27
      bird.position.set(18*cos(a),7.42+.91*sin(a*3),14*sin(a))
      bird.rotation.y=-a
      bird.rotation.z=.33+.14*cos(3*a)
    })
  }
}

function coral(g,h,small){
  // Each frond forks in its own inclined plane. Pale growth tips catch the
  // refracted light while the older wood remains dark red.
  g.spire(0,-.11,0,1.47,h*.32,'#504475',.64,7)
  for(let i=0;i<(small?3:5);i++){
    const k=g.rotate(i*1.256)
    const len=h*(.68+.19*cos(3.11*i))
    k.rod([0,.13,0],[0,len*.58,.97],.34,'#902b6b',.25,5)
    k.rod([0,len*.58,.97],[0,len,1.52],.25,'#e15279',.11,5)
    k.jewel(0,len,1.52,.14,.46,rose)
    for(const s of [-1,1]){
      k.rod([0,len*.71,1.14],[s*.68,len*.87,1.44],.129,'#e15279',.101)
      k.rod([s*.68,len*.87,1.44],[s*.72,len*1.19,1.51],.1,'#f59189',.06)
      k.jewel(s*.72,len*1.19,1.51,.08,.24,rose)
    }
  }
}
function bell(g,h){
  g.spire(0,-.32,0,1.7,.82,ink,1.63,8)
  for(const s of [-1,1]){
    g.spire(s*1.36,.48,0,.48,h,teal,.35,8)
    for(let i=0;i<4;i++)g.spire(s*1.36,.74+h*i*.29,0,.52,.14,brass,.52,8)
  }
  g.box(0,h+.33,0,3.81,.36,1.21,brass)
  g.spire(0,h+.69,0,1.98,1.52,teal,.077,8)
  g.jewel(0,h+2.31,0,.32,1, aqua)
  g.spire(0,h-.34,0,.13,.86,ink,.09)
  g.spire(0,h-1.88,0,1.11,.52,brass,.73,12)
  g.spire(0,h-1.36,0,.73,1.17,bronze,.41,12)
  g.spire(0,h-1.79,0,1.1,.11,aqua,1.03,12)
  g.jewel(0,h-1.99,0,.32,1.25,aqua)
}
function medusa(w,j){
  const x=(j%2?-1:1)*(7+1.36*j),z=15-j*4.54
  const hue=j%2?aqua:rose
  const jelly=w.part('Aurora jelly',x,z,g=>{
    g.spire(0,0,0,.93,.14,hue,.91,14)
    g.spire(0,.14,0,.91,.39,'#5274ba',.64,14)
    g.spire(0,.53,0,.64,.25,hue,0,14)
    for(let k=0;k<7;k++){
      const a=g.rotate(tau*k/7)
      const y=1.6+.33*cos(k*2.47)
      a.chain([[0,0,.71],[.19,-.63,.52],[0,-1,.37],[-.27,-y,.52]],.038,hue)
      a.jewel(-.27,-y,.52,.061,.19,hue)
    }
  })
  w.anim.push(t=>{
    const a=t*1.71+j
    jelly.position.set(x+1.07*sin(.31*a),4.93+.69*cos(a)+.35*sin(a*.36),z+1.27*cos(a*.29))
    jelly.rotation.y=.31*a
    const pulse=.84+.13*cos(a+.83)
    jelly.scale.set(pulse,1.62-.84*pulse,pulse)
  })
}
function depths(w){
  const {f,b,rng}=w
  for(const [key,x,z] of scenery.lagoon){
    const g=f.at(x,z,.38*cos(x+z))
    if(key==='fan')coral(g,4.66+rng()*2.29,b.simple)
    if(key==='bell')bell(g,5.03+rng()*1.37)
  }
  bell(f.at(0,-24.73),9.24)
  for(const s of [-1,1]){
    for(let i=0;i<10;i++){
      const x=i>=7?s*(5+(i-7)*6.1):s*41.66,z=i>=7?-25.83:17-i*6.24
      const g=f.at(x,z,i)
      g.spire(0,-1,0,2.62,1.67,ink,1.83,6)
      g.spire(0,.67,0,1.83,1.56,'#354e71',.51,6)
      if(i%3)coral(g,6.6+rng()*4,true)
      else bell(g,6.23+rng()*4.62)
      const h=8.51+7*rng()
      f.spire(x*1.54,-2,z*1.33,6.31,h,'#174665',1.41,7)
    }
    for(let j=0;j<22;j++){
      const z=14.2-j*1.54,x=s*(2.47+.94*sin(.45*j))
      if(z<-8)continue
      f.spire(x,.003,z,.27,.03,teal,0,7)
      f.jewel(x,.07,z,.15,.14,aqua)
      f.jewel(x+.21,.044,z-.23,.06,.12,rose)
    }
  }
  for(let i=0;i<(b.simple?68:145);i++){
    const x=(i%2?-1:1)*(7+rng()*15),z=19-rng()*40
    const g=f.at(x,z,i)
    for(let j=0;j<4;j++){
      const y=.3+rng()*.81
      const k=g.rotate(j*1.57)
      k.tri([-.14,.01,0],[0,.77*y,.24],[.14,.01,0],j%2?'#34958e':'#22677e')
      k.tri([.06,.24*y,.05],[0,y,.42],[0,.77*y,.24],j%2?'#43b7a1':'#4592ae')
    }
    if(i%4===0)g.jewel(0,.27,0,.23,.58,i%8?aqua:rose)
  }
  for(let j=0;j<(b.simple?4:8);j++)medusa(w,j)
}
