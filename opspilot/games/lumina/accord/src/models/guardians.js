// All sculpture stays in the shared articulated-mesh compiler. Gold, light
// and painted details are baked into each joint's vertex colors.
const {sin,cos,PI}=Math
const side=[-1,1],navy=0x162342,night=0x241632,cyan=0x5ef9fe,gold=0xffc45f,fire=0xff6628
const snow=0xecffff,ice=0x78bff8,azure=0x326ab8,teal=0x008989,jade=0x15bca0,coral=0xfa4964
const basalt=0x48364b,steel=0x676083,lava=0xd43723,bronze=0xae6932,ivory=0xffe7a0,violet=0x8748ff
export function sculptGuardians({joint,gem,orb,pipe,face,box,seal}){
 function skadi(root){
  const body=joint(root,'body',0,1.78,-.3),head=joint(body,'head',0,.35,1.1)
  orb(body,navy,0,.1,-.15,1.4,1.3,1.88)
  orb(body,azure,0,.44,-.25,1.41,1.15,1.68)
  orb(head,azure,0,.18,.12,1.07,1.1,.92)
  orb(head,navy,0,-.08,.38,.81,.69,.74)
  for(let i=0;i<4;i++){
   const z=.37-.63*i,y=1.33-i*.12
   gem(body,ice,0,y,z,.54,.83-i*.068,.48)
   gem(body,snow,0,y+.49,z,.19,.39,.18)
  }
  for(const k of side){
   for(const j of side){
    const leg=joint(root,'leg'+k+'_'+j,k*.71,1.44,.88*j-.23)
    pipe(leg,navy,[0,0,0],[0,-1.1,.03],.51,.42,8)
    pipe(leg,ice,[0,-.8,0],[0,-1.22,.03],.49,.54,8)
    pipe(leg,azure,[0,-1.18,.04],[0,-1.41,.04],.54,.49,8)
    for(let i=-1;i<=1;i++)gem(leg,snow,.245*i,-1.29,.51-.06*i*i,.14,.154,.12)
   }
   const ear=joint(head,'ear'+k,.65*k,.34,-.17)
   gem(ear,navy,.54*k,0,0,.73,.99,.24)
   gem(ear,ice,.52*k,.08,.14,.61,.81,.2)
   gem(ear,cyan,.49*k,.08,.3,.23,.46,.07)
   for(let i=0;i<4;i++)gem(body,i%2?ice:azure,1.05*k,.55,-1.33+.63*i,.47,.91,.52)
   gem(head,navy,.5*k,.33,.84,.31,.25,.17)
   gem(head,cyan,.51*k,.32,.962,.17,.123,.12)
   box(head,snow,.54*k,.54,.83,.68,.113,.17,k*.26)
   // Curled ivory tusks pass forward then arc upward outside the ears.
   const line=[[k*.47,-.16,.89],[k*.7,-.55,1.42],[k*1.24,-.47,1.68],[k*1.57,-.09,1.45],[k*1.66,.61,1.18]]
   for(let i=0;i<4;i++)pipe(head,i===0?gold:snow,line[i],line[i+1],.26-i*.051,i===3?.008:.21-i*.051,7)
   pipe(head,ice,[k*.31,.78,.16],[k*.93,1.47,-.38],.31,.04)
  }
  seal(head,0,.87,.81,.326,cyan)
  const trunk=joint(head,'trunk',0,-.07,.91)
  pipe(trunk,azure,[0,0,0],[0,-.77,.31],.42,.29,8)
  pipe(trunk,gold,[0,-.59,.24],[0,-.68,.28],.348,.32,8)
  const tip=joint(trunk,'snout',0,-.76,.31)
  pipe(tip,azure,[0,0,0],[0,-.56,.23],.29,.21,8)
  pipe(tip,ice,[0,-.56,.23],[0,-.58,.7],.21,.165,8)
  gem(tip,cyan,0,-.55,.73,.158,.16,.08)
  return 4.18
 }
 function varka(root){
  const body=joint(root,'body',0,1.07,0),head=joint(body,'head',0,.07,.92)
  orb(body,night,0,.08,-.21,1.21,.78,1.49)
  for(let i=0;i<4;i++){
   const z=-1.18+i*.51
   orb(body,i%2?basalt:steel,0,.32,z,1.12,.68,.51)
   gem(body,fire,0,.83,z,.24,.31,.22)
  }
  orb(head,basalt,0,.09,.21,.82,.6,.63)
  for(const k of side){
   for(let i=0;i<3;i++)gem(head,i===0?gold:fire,k*(.19+.163*i),.17+i*.11,.78-.096*i,.1,.087,.11)
   pipe(head,fire,[.33*k,-.21,.61],[.18*k,-.44,1.05],.144,0)
   for(let j=-1;j<=1;j++){
    const leg=joint(body,'leg'+k+'_'+j,k*.76,0,j*.56-.23)
    const knee=[k*.92,.43,j*.4],tip=[k*1.35,-1.02,j*.69]
    pipe(leg,basalt,[0,0,0],knee,.234,.191,6)
    orb(leg,lava,...knee,.284)
    pipe(leg,night,knee,tip,.248,.036,6)
    gem(leg,fire,k*1.03,.18,j*.43,.113,.33,.147)
   }
   const pincers=joint(body,'pincer'+k,k*.86,.07,.52)
   pipe(pincers,lava,[0,0,0],[k*.78,-.16,.68],.24,.35)
   orb(pincers,basalt,k*.73,-.11,.94,.59,.54,.83)
   gem(pincers,fire,k*.68,.18,1.24,.3,.27,.42)
   pipe(pincers,night,[k*.94,-.13,1.19],[k*1.08,-.12,1.91],.337,.17)
   pipe(pincers,fire,[k*1.07,-.12,1.88],[k*.72,-.17,2.26],.19,.01)
   const claw=joint(pincers,'jaw'+k,k*.54,-.15,1.24)
   pipe(claw,lava,[0,0,0],[k*-.21,-.13,.47],.26,.14)
   pipe(claw,gold,[k*-.21,-.13,.47],[k*.14,-.03,.82],.14,.004)
  }
  const tail=joint(body,'sting',0,.04,-1.12)
  const points=[[0,0,0],[0,.67,-.98],[0,1.65,-1.02],[0,2.43,-.47],[0,2.79,.41],[0,2.53,1.19]]
  for(let i=0;i<5;i++){
   pipe(tail,basalt,points[i],points[i+1],.34,.29,7)
   orb(tail,i%2?fire:lava,...points[i+1],.344)
  }
  gem(tail,night,0,2.58,1.27,.47,.54,.5)
  pipe(tail,fire,[0,2.49,1.31],[0,1.83,1.93],.237,.013)
  gem(tail,gold,0,2.7,1.61,.21,.24,.12)
  return 4.32
 }
 function nalu(root){
  const body=joint(root,'body',0,1.97,0),head=joint(body,'head',0,.88,.731)
  orb(body,snow,0,0,-.23,.79,.78,1.22)
  orb(body,teal,0,.36,-.48,.82,.55,1.19)
  pipe(body,navy,[0,.11,.33],[0,.79,.86],.44,.27,8)
  pipe(body,snow,[0,.78,.86],[0,1.14,.73],.29,.233,8)
  orb(head,snow,0,.47,.033,.44,.54,.48)
  gem(head,coral,0,.91,-.07,.35,.41,.41)
  pipe(head,gold,[0,.38,.31],[0,.22,1.76],.243,.006,5)
  pipe(head,bronze,[0,.245,.4],[0,.2,1.64],.15,.006,5)
  for(let i=-2;i<=2;i++){
   const tip=[i*.37,.41-i*i*.084,-2.72+i*i*.17]
   pipe(body,i%2?teal:jade,[0,.22,-.77],tip,.261,.01,5)
   gem(body,cyan,...tip,.082,.14,.23)
  }
  for(const k of side){
   gem(head,navy,k*.305,.57,.263,.15,.176,.22)
   gem(head,gold,k*.34,.59,.409,.079,.082,.111)
   pipe(head,jade,[k*.215,.68,-.11],[k*.55,1.13,-.97],.131,.005)
   const leg=joint(body,'leg'+k,k*.282,-.4,-.12)
   pipe(leg,navy,[0,0,0],[k*.036,-.71,-.44],.115,.092)
   pipe(leg,gold,[k*.036,-.71,-.44],[k*.045,-1.34,-.35],.079,.056)
   for(let i=-1;i<=1;i++)pipe(leg,bronze,[k*.045,-1.34,-.35],[i*.17,-1.39,.11-i*i*.07],.052,.01,5)
   const wing=joint(body,'wing'+k,k*.43,.19,-.01)
   pipe(wing,teal,[0,0,0],[k*1.43,.52,.04],.331,.18,7)
   const tip=joint(wing,'tip'+k,k*1.43,.52,.04)
   for(let i=0;i<7;i++){
    const start=[i*.201*k,i*.065,0],end=[k*(.36+i*.239),-.19+i*.06,-1.09-.24*sin(i*.51)]
    pipe(wing,i%2?snow:jade,start,end,.219,.009,5)
    const feather=[k*(1.82-i*.17),.48-i*.138,.17-i*.29]
    const middle=feather.map(x=>x*.62)
    pipe(tip,i%2?teal:jade,[0,0,0],middle,.214,.178,5)
    pipe(tip,i%2?cyan:snow,middle,feather,.178,.001,5)
    face(tip,navy,[0,.12,0],middle,[k*.34,-.25,-.36])
   }
  }
  return 4.31
 }
 function aurex(root){
  const coil=joint(root,'coil',0,.38,0)
  const point=i=>[(1.59-.04*i)*sin(i*.54),.038*i,(1.28-.036*i)*cos(i*.54)]
  for(let i=0;i<19;i++){
   pipe(coil,i%3===0?gold:bronze,point(i),point(i+1),.36,.37,7)
   const [x,y,z]=point(i)
   gem(coil,teal,x,y+.32,z,.146,.113,.139)
  }
  const body=joint(root,'body',0,1.06,0),head=joint(body,'head',0,1.85,.4)
  pipe(body,bronze,[0,-.31,0],[0,1.04,-.51],.48,.628,9)
  pipe(body,gold,[0,1,-.51],[0,1.94,.32],.62,.526,9)
  for(let i=0;i<6;i++)box(body,ivory,0,.08+i*.31,.38-.103*minIndex(i),.67,.246,.196,0,-.31)
  orb(head,bronze,0,.26,.077,.78,.61,.81)
  orb(head,gold,0,.12,.55,.651,.31,.68)
  gem(head,teal,0,.65,.66,.25,.467,.221)
  const jaw=joint(head,'jaw',0,-.06,.16)
  orb(jaw,bronze,0,-.084,.458,.55,.16,.573)
  for(const k of side){
   gem(head,navy,.47*k,.35,.698,.201,.225,.18)
   gem(head,cyan,.47*k,.351,.836,.091,.138,.086)
   pipe(head,ivory,[k*.346,.07,.981],[k*.294,-.47,1.06],.127,.008)
   const hood=joint(body,'hood'+k,.32*k,1.1,-.51)
   for(let i=0;i<9;i++){
    const point=(j,r=1)=>[k*r*(.51+1.09*sin(j*.36)),r*(1.63-.296*j),-.17*r]
    const a=point(i),b=point(i+1)
    face(hood,i%2?gold:bronze,[0,-.27,.03],a,b)
    face(hood,i%2?navy:teal,[0,-.27,.11],point(i,.81),point(i+1,.81))
    pipe(hood,gold,a,b,.057,.052,5)
    gem(hood,i%2?cyan:ivory,...a,.089,.135,.107)
   }
   seal(hood,k*.97,.44,.036,.37,cyan)
  }
  return 4.16
 }
 function vesper(root){
  const body=joint(root,'body',0,2.23,0),head=joint(body,'head')
  orb(head,navy,0,0,0,.92,.92,.91)
  orb(head,violet,0,0,.46,.86,.75,.53)
  orb(head,cyan,0,0,.81,.69,.564,.34)
  orb(head,navy,0,0,1,.394,.441,.21)
  gem(head,ivory,0,0,1.19,.08,.353,.062)
  gem(head,snow,.19,.22,1.176,.092)
  for(let i=0;i<3;i++){
   const rim=joint(body,'ring'+i)
   const r=1.18+.348*i
   const point=j=>[r*sin(j*PI/10),r*cos(j*PI/10),0]
   for(let j=0;j<20;j++){
    pipe(rim,i===1?violet:gold,point(j),point(j+1),i===2?.048:.067,undefined,5)
    if(j%5===0){
     orb(rim,i===2?navy:night,...point(j),.218)
     gem(rim,i===1?gold:cyan,...point(j),.176,.309,.286)
    }else if(i===2)gem(rim,violet,...point(j),.102)
   }
  }
  for(const k of side){
   const satellite=joint(body,'moon'+k,0,0,0)
   orb(satellite,navy,k*2.33,0,0,.37)
   gem(satellite,k>0?coral:cyan,k*2.33,0,0,.294,.66,.375)
  }
  return 4.9
 }
 return {rimelord:skadi,cinderlord:varka,fallslord:nalu,solarlord:aurex,orbitlord:vesper}
}
function minIndex(i){return i<4?i:6-i}

export function poseGuardian(kind,j,t,lift,swing){
 switch(kind){
  case 'rimelord':
   j.trunk.rotation.x=-.36+.25*sin(t*3)-.79*lift+.86*swing
   j.snout.rotation.x=-.27+.34*sin(3*t-.71)-.48*lift
   j.head.rotation.y+=.43*lift-.66*swing
   for(const k of side)j['ear'+k].rotation.y=k*(.21+.19*sin(t*4)+lift*.57)
   break
  case 'cinderlord':
   j.sting.rotation.x=.12*sin(3*t)-.28*lift+.46*swing
   j.sting.rotation.z=.14*sin(2.1*t)*(1-lift)
   for(const k of side){
    j['pincer'+k].rotation.y=k*(.15+.28*lift-.41*swing)
    j['jaw'+k].rotation.y=k*(.17*sin(t*4)-.55*lift+.26*swing)
   }
   break
  case 'fallslord':
   j.body.position.y+=.28+.19*sin(t*5)+lift*.42-.41*swing
   j.head.rotation.x+=.739*swing
   for(const k of side)j['leg'+k].rotation.x+=.63+.423*lift
   break
  case 'solarlord':
   j.body.rotation.y=.21*sin(t*3.1)
   j.body.rotation.x+=-.29*lift+.36*swing
   j.jaw.rotation.x=.17+.075*sin(t*4)+.68*lift
   for(const k of side)j['hood'+k].rotation.y=k*(.1+.07*sin(t*4)-.28*lift+.16*swing)
   break
  case 'orbitlord':
   j.body.position.y+=.13*sin(2.2*t)
   for(let i=0;i<3;i++){
    const rim=j['ring'+i]
    rim.rotation.set(.31*sin(t+i)+(i===1?.94:0),i===2?.71*cos(.86*t):.35*sin(.66*t+i),(i===1?-1:1)*(t*(.55+i*.18)+lift*.65))
   }
   for(const k of side){
    const moon=j['moon'+k]
    moon.rotation.y=t*1.14+.82*lift
    moon.rotation.z=k*.23*sin(t*1.68)
   }
   break
 }
}
