import {scenery} from '../landmarks.js'
import {windowLight} from './honeybell/village.js'
import {lodge} from './honeybell/harbor.js'
import {star,garland,evergreen,canopy} from './honeybell/winter.js'
import {ridge,cobble,crystals,pine,rosette} from './detail.js'
import {lamp} from './coast.js'
import {isleScene} from './isles.js'

const {sin,cos,PI,abs}=Math,tau=2*PI
const iron='#30263d',gold='#df9f52',wood='#683a40',slate='#454562',snow='#ecf9fc',ice='#84bcdf'
const hot=[1.65,.28,.04],fire=[1.46,.72,.23],glacier=[.51,1.44,1.66],voidlight=[1.52,.38,.91]

function fenceLine({id,f,put}){
  const frozen=id==='frost',red=id==='ember',sigil=frozen?glacier:red?fire:voidlight
  for(const s of [-1,1]){
    for(let j=0;j<5;j++){
      const x=(2.43+j*4.86)*s
      f.box(x,.019,15,4.77,.014,.227,iron)
      f.box(x,.049,15,4.54,.021,.088,sigil)
      if(j)continue
      lamp(f.at(x,15,s>0?PI:0),3.31)
      const g=f.at(x+s*.52,14.96)
      g.spire(0,-.077,0,.39,.68,slate,.244)
      g.jewel(0,1.34,0,.281,1.172,sigil)
      g.ring(0,1.355,0,.582,.051,gold)
      for(let k=-1;k<=1;k++){
        const h=.88-k*.267
        f.box(s*(4.3+k*.62),.02,17.461,.589,h,.58,wood)
        f.box(s*(4.3+k*.62),h,17.461,.597,.086,.589,iron)
      }
    }
  }
  if(frozen){
    canopy(f.at(0,19.35),2.35)
    put('candy-cane-red',8.12,18.535,1.96)
    put('snowman-hat',-3.67,18.553,1.74)
  }else if(red){
    put('siege-catapult',-6.5,18.21,2.844,0,-2.013)
    put('cart-high',6.138,18.501,2.114,0,-1.154)
  }else{
    for(const s of [-1,1]){
      const g=f.at(s*6.642,17.892)
      crystals(g,1.747,3.63,3)
    }
  }
}
function battlement(f,h,frozen=false){
  const wall=frozen?'#627da3':'#54485b',trim=frozen?ice:'#a96750'
  f.box(0,-.16,0,2.78,h+.06,2.78,wall)
  for(let j=0;j<4;j++){
    const g=f.rotate(j*PI*.5)
    g.box(1.251,0,1.352,.425,h,.31,trim)
    g.box(0,h-.52,1.367,2.87,.114,.132,iron)
    for(const s of [-1,1])g.box(s*.48,h-1.838,1.426,.152,.842,.158,frozen?glacier:fire)
    for(let k=-1;k<=1;k++)g.box(k*.91,h,1.327,.547,.397,.343,frozen?snow:trim)
  }
  f.box(0,h-.211,0,3,.211,3,frozen?snow:slate)
}
function breach(f,rng,n=6){
  for(let j=0;j<n;j++){
    const x=.938*(j-(n-1)*.5), count=1+Math.floor(rng()*6)
    for(let k=0;k<count;k++){
      f.box(x,.491*k,0,.919,.474,.627,['#63566b','#83615e','#905f56'][Math.floor(rng()*3)])
      if(k>1&&rng()>.62)f.box(x,.491*k,.322,.788,.064,.052,hot)
    }
    f.box(x,count*.491,0,.962,.114,.795,iron)
    if(count<5)f.rod([x,.23,-.27],[x-.282,.881,1.31],.113,wood)
  }
}
function moltenTower(f,rng){
  // Slag drips through the crenellations of a damaged furnace.
  f.spire(0,0,0,2.78,6.33,slate,2.413,9)
  f.spire(0,6.33,0,2.74,.27,gold,2.77,9)
  f.spire(0,6.6,0,2.76,.116,hot,.01,9)
  for(let i=0;i<9;i++){
    const g=f.rotate(tau*(i+.5)/9)
    g.rod([.83,.02,2.42],[.716,6.411,2.193],.294,iron,.178)
    g.box(0,6.601,2.373,1.141,.852,.494,slate)
    windowLight(g,0,3.479,2.401,.45,1.883,fire)
    g.box(0,1.181,2.59,.112,.692,.155,hot)
    if(i%2){
      const x=.48*rng()
      g.rod([x,6.691,2.647],[x-.26,5.41-rng(),2.674],.117,hot,.019)
    }
  }
}
function firepit(w,x,y,z,r){
  const {part,anim,rng}=w
  const embers=part('Braziers',x,z,g=>{
    g.spire(0,-.09,0,r,.22,hot,.781*r,9)
    for(let j=0;j<10;j++){
      const k=g.rotate(j*.629)
      k.rod([0,.097,r*.573],[.03,(.585+rng()*1.47)*r,r*.29],.243*r,j%2?fire:hot,.007)
    }
  },1,1,1,y)
  anim.push(t=>{embers.scale.y=.84+.11*sin(t*6.27+x)+.107*cos(t*11.8+z);embers.rotation.y=.49*sin(t*1.89)})
}
function citadel(w){
  const {f,b,part,rng,put}=w
  // Split stone carriageway with charred patches and twin brass cart tracks.
  for(let j=0;j<43;j++)for(let k=-6;k<=6;k++){
    const x=k*1.18+(j%2)*.49,z=14.443-j*.862
    if(rng()<.133)continue
    cobble(b,rng,x,z,1.147,.821,['#816771','#7c646b','#94756d','#70606a','#a08071'][Math.floor(rng()*5)],rng()*.038+.002)
  }
  for(const s of [-1,1]){
    for(let j=0;j<42;j++){
      const z=14.55-j*.865
      const x=s*1.968
      if(rng()>.16)f.box(x,.041,z,.098,.035,.864,'#ca9053')
      if(j%6===1)for(let k=0;k<4;k++)f.box(x+s*k*.269,.04,z,.128,.023,.227,iron)
    }
    // Golden battalion flags. Ragged tails lean away from the furnace wind.
    for(let j=0;j<4;j++){
      const x=s*(7.91+j%2*1.393),z=12.91-j*10.14,h=4.36+.671*rng()
      f.spire(x,0,z,.098,h,iron,.073)
      f.rod([x,h,z],[x+s*1.62,h,z],.07,gold)
      f.jewel(x,h+.187,z,.171,.481,fire)
      for(let k=0;k<7;k++){
        const u=x+s*(.197+k*.185)
        const v=h-(1.577+.568*rng())
        f.quad([u,h,z],[u+s*.186,h,z],[u+s*.186,v,z+.226],[u,v-.132,z+.183],k%6?'#b03142':gold,[0,0,1])
      }
      f.ring(x+s*.786,h-.762,z+.151,.412,.081,fire,4)
    }
  }
  rosette(f,6.49,[iron,gold,fire],-15,.092)
  w.flush(b,'Broken carriageway',false)
  for(const [id,x,z] of scenery.ember){
    const g=f.at(x,z)
    if(id==='archer')battlement(g,3)
    if(id==='tower')battlement(g,5.7+rng()*2.7)
    if(id==='keep'||id==='gatehouse'){
      part(id,x,z,k=>moltenTower(k,rng))
      firepit(w,x,6.636,z,1.71)
      if(id==='gatehouse')put('wall_broken',x+2.881,z+1.62,3.61)
      else put('siege-trebuchet-demolished',x-2.24,z+.19,.619,0,.423,3.09)
    }
    if(id==='breach'||id==='ruins'){
      breach(g,rng)
      breach(g.at(2.487,-.975,PI*.5),rng,4)
      firepit(w,x-1.451,.05,z+.673,.91)
      put('rubble_large',x,z+1.354,.932)
      put('siege-trebuchet-demolished',x-.83,z-1.631,.498,0,.292,3.26)
    }
    if(id==='mortar'){
      put('siege-catapult',x,z,3.344,0,-1.87)
      put('keg_decorated',x+2.152,z+1.25,.91)
    }
    if(id==='barricade'){
      breach(g,rng,8)
      for(let j=0;j<8;j++)g.rod([j*.84-3.13,.261,.313],[j*.84-3.35,1.46,.853],.142,wood,.017,5)
    }
  }
  // Broken skyline, an open portcullis and two outlying batteries.
  for(const s of [-1,1]){
    put('building_tower_catapult_blue',s*11.74,-24.684,11.413)
    for(let j=0;j<4;j++)breach(f.at(s*24.61,14-j*10,PI*.5),rng,11)
    battlement(f.at(s*4.612,-23.41),8.491)
    for(let j=0;j<4;j++)battlement(f.at(s*(8.5+4.06*j),-23.98),4.81+rng()*3.376)
  }
  f.box(0,6.349,-24,7.837,1.752,1.921,slate)
  for(let j=-5;j<=5;j++)f.spire(j*.619,6.419,-23.77,.221,-1.418+.625*rng(),iron)
  f.ring(0,7.321,-22.841,1.041,.181,fire,6)
  f.jewel(0,7.391,-22.68,.461,1.713,hot)
  for(let j=0;j<31;j++){
    const s=j%2?-1:1,x=s*(9.1+13*rng()),z=14.433-35*rng()
    for(let k=0;k<7;k++)b.sphere(x+.95*sin(k*2),.027,z+.883*cos(k*2),.122+.246*rng(),k%2?slate:'#926653',3,5)
  }
}
function fissure(f,rng,x,z,amount,w=1,step=[0,-1],color=hot){
  const a=rng()*6
  let last
  for(let j=0;j<=amount;j++){
    const r=j===amount||!j?.015:(.14+.61*rng())*w
    const shift=.55*sin(j*1.881+a)+rng()*.91
    const p=(k,h)=>[x+j*step[0]-(shift+r*k)*step[1],h,z+j*step[1]+(shift+r*k)*step[0]]
    if(last){
      for(const s of [-1,1])for(const [u,d,h,c] of [[1,.718,.014,iron],[.718,.226,.026,color],[.226,0,.027,fire]]){
        f.quad(last(s*u,h),p(s*u,h),p(s*d,h),last(s*d,h),c,[0,1,0])
      }
    }
    last=p
  }
}
function pillar(g,h,broken=false){
  g.spire(0,.011,0,1.498,.687,slate,1.29,8)
  g.spire(0,.699,0,1.313,.331,gold,1.054,8)
  g.spire(0,1.03,0,.961,h-1.029,iron,.768,8)
  for(let j=0;j<8;j++){
    const t=g.rotate(j*PI*.25)
    t.rod([0,1.031,.917],[0,h-.191,.755],.127,j%2?'#766084':'#68507b',.131,5)
    if(j%2===1)t.jewel(0,h*.586,.985,.141,h*.316,voidlight)
  }
  if(broken)g.spire(0,h,0,.776,.591,slate,.111,5)
  else{
    g.spire(0,h-.338,0,1.098,.207,gold,1.231,8)
    g.spire(0,h-.121,0,1.29,.483,slate,1.31,8)
    g.spire(0,h+.374,0,1.29,.227,voidlight,0,8)
    g.jewel(0,h+1.632,0,.552,2.08,voidlight)
  }
}
function ruins(w){
  const {b,f,rng,part,put,anim}=w
  for(const s of [-1,1]){
    fissure(f,rng,s*8.573,14.171,36,1.3)
    fissure(f,rng,s*20.72,14.571,36,2.38)
    for(let j=0;j<5;j++)fissure(f,rng,s*9,j*7-17,8,1.17,[-s,.36*sin(j)])
    for(let j=0;j<3;j++)fissure(f,rng,s*9,j*9-19,13,.67,[s,.441])
  }
  rosette(f,6.58,['#d47e42',fire,hot],-15,.041)
  rosette(f,4.13,['#714491','#995eb8',voidlight],1,.041)
  for(let j=0;j<13;j++){
    const g=f.at(0,-15).rotate(j*tau/13)
    g.ring(0,.31,6.52,.287,.079,hot,3)
  }
  for(const [id,x,z] of scenery.caldera){
    const g=f.at(x,z)
    if(id==='spire')pillar(g,7.26+rng()*4.161)
    if(id==='altar'){
      g.spire(0,0,0,3.42,.51,iron,3.37,8)
      g.spire(0,.517,0,3.38,.083,voidlight,.016,8)
      for(let j=0;j<5;j++)pillar(g.rotate(j*tau/5).at(0,2.412),2.396+4.49*rng(),true)
      crystals(g,1.78,5.496,1)
    }
    if(id==='crystals')crystals(g,2.46,5.91,3)
  }
  // Suspended fragments orbit independently of the camera.
  for(let j=0;j<15;j++){
    const x=(j%2?-1:1)*(8.71+rng()*12),z=-21.85+34.172*rng(),y=3.67+4.79*rng()
    const obj=part('Drifting ruin',x,z,g=>{
      const r=.32+rng()*.77
      g.spire(0,0,0,r,.66*r,slate,r*.71,5)
      g.spire(0,.66*r,0,r*.71,.131*r,voidlight,.02,5)
      g.spire(0,0,0,r,-1.91*r,iron,.091,5)
      g.jewel(.927*r,-1.172*r,.12,.198*r,.48*r,hot)
    })
    anim.push(t=>{
      obj.position.y=y+.64*cos(t*.78+j);obj.rotation.y=t*.19+j
      obj.rotation.z=.229*cos(.4*t+j)
    })
  }
  for(const s of [-1,1]){
    for(let j=0;j<6;j++){
      const x=s*(3.482+j*3.79),z=-23.61+rng()*.717
      if(j%2)put('column-damaged',x,z,7.134+rng()*4.253)
      else pillar(f.at(x,z),9.83-j*.61)
    }
  }
  for(let j=0;j<18;j++){
    const P=(a,r,z)=>[sin(a)*r,6.15+cos(a)*r,z]
    const a=tau*(j+.039)/18,c=tau*(j+.977)/18
    f.at(0,-24).quad(P(a,4.17,0),P(c,4.17,0),P(c,5.04,0),P(a,5.04,0),j%2?slate:'#866194',[0,0,1])
    if(j%2===0)f.at(0,-24).jewel(...P(a,4.61,.152),.237,.41,voidlight)
  }
  f.at(0,-24).ring(0,6.15,0,3.954,.118,hot,32)
  f.at(0,-24).jewel(0,6.15,0,1.581,6.97,voidlight,7)
}
function frostpine(w){
  const {rng,b,f,part,put}=w
  for(let j=0;j<41;j++){
    const z=14-j*.866
    const x=sin(j*.26)*1.184
    for(let k=-3;k<=3;k++){
      if(rng()>.751)continue
      cobble(b,rng,x+k*1.19,z,1.106,.719,['#cfecf0','#bae5f4','#cae0f1','#bcd4e8'][j%4],.031)
    }
  }
  for(const s of [-1,1])for(let j=0;j<7;j++){
    const x=(8.491+1.593*sin(j*1.731))*s,z=13.16-j*5
    for(let k=0;k<4;k++)b.sphere(x+s*k*.519,-.684,z+.25*cos(k),.87+rng()*.54,k%2?snow:'#b9dff3',4,7)
    pine(f.at(x+s*.51,z),2.61+3.071*rng(),true)
    if(j%2===0){
      const g=f.at(x-1.442*s,z)
      g.spire(0,0,0,.214,.412,slate,.194)
      g.spire(0,.412,0,.128,2.631,'#71414a',.081)
      g.jewel(0,3.187,0,.181,.444,fire)
      g.box(-s*.449,2.111,0,.757,1.781,.129,'#b61e47')
      star(g,-s*.436,2.188,.079,.312)
    }
  }
  for(const [id,x,z] of scenery.frost){
    const g=f.at(x,z)
    if(id==='lodge')part(id,x,z,k=>lodge(k),1.41,1.317,1.394)
    if(id==='christmas')evergreen(g,6.92)
    if(id==='fort'){
      battlement(g,6.32,true)
      g.spire(0,6.741,0,2.35,3.73,'#30749e',.181,8)
      g.spire(0,7.052,0,2.137,3.61,snow,.154,8)
      g.jewel(0,10.972,0,.294,.744,glacier)
      for(const s of [-1,1]){
        g.spire(s*2.09,0,1.64,.983,3.681,slate,.816)
        g.spire(s*2.09,3.68,1.64,1.057,2.194,snow,.028)
      }
      garland(g,2.41,3.55,2.514,.626,17)
    }
    if(id==='ice')crystals(g,1.864,3.559,2)
    if(id==='igloo'){
      for(let j=0;j<8;j++){
        g.spire(0,j*.374,0,2.568*cos(j*PI/16),.355,j%2?snow:'#cfedff',2.568*cos((j+1)*PI/16),12)
      }
      g.box(0,.031,2.141,1.854,1.626,1.618,snow)
      g.box(0,.024,2.958,1.227,1.233,.097,slate)
      g.jewel(0,1.21,3.017,.171,.424,glacier)
    }
    if(id==='sleigh')put('sled',x,z,1.058,0,PI*.5)
  }
  for(let j=0;j<12;j++){
    const x=(j%2?-1:1)*(12+rng()*10),z=14-j*3.31
    put(j%2?'tree-snow-a':'tree-snow-b',x,z,3.84+rng()*2.21)
  }
  // A vaulted nave of ice arches opens into the Winter King's ring.
  for(const z of [-5,-13,-21]){
    for(const s of [-1,1]){
      const g=f.at(s*6.713,z)
      g.spire(0,0,0,.512,4.197,'#7397bd',.446,8)
      g.spire(0,4.198,0,.748,.511,ice,.651,8)
      g.spire(0,4.716,0,.63,.116,snow,.039,8)
      g.jewel(0,2.37,.513,.194,1.56,glacier)
    }
    const p=(a,h)=>[6.719*cos(a),4.93+3.841*sin(a)+h,z]
    for(let j=0;j<16;j++){
      const a=j*PI/16,d=(j+1)*PI/16
      f.rod(p(a,0),p(d,0),.412,j%2?'#86b4d2':'#6599bd',.414,7)
      f.rod(p(a,.412),p(d,.412),.232,snow,.232,7)
      const [x,y,Z]=p(a+.0981,-.261)
      f.spire(x,y,Z,.154,-(.28+rng()*.85),ice,.009,6)
    }
    if(z===-21)star(f,0,8.097,z+.382,1.219)
    else garland(f.at(0,z),6.722,4.972,.12,.82,23)
  }
  rosette(f,5.413,['#4a7baf',snow,'#5cafdc'],-15,.068)
  for(const s of [-1,1])put('building_castle_blue',s*5.696,-24.469,12.57)
  for(let i=-2;i<=2;i++)put('nutcracker',i*1.571,-21.749,2.776,0,-i*.231)
  for(let i=0;i<11;i++)put(i%2?'present-a-cube':'present-b-rectangle',i-5,-20.608,.651+rng()*.297)
  put('tree-decorated-snow',0,-24,8.721)
}
export function battleground(w){
  if(isleScene(w))return
  ridge(w)
  w.flush(w.b,'Boundary cliffs',false)
  fenceLine(w)
  if(w.id==='ember')citadel(w)
  else if(w.id==='caldera')ruins(w)
  else frostpine(w)
}
