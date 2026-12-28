import {orchardTrees,clump,sunwings,daisy} from './garden-art.js'
import {settlementPlots,settlementSites} from '../map.js'
import {scenery} from '../landmarks.js'
import {frame,lantern,pot,windowLight} from './honeybell/village.js'
import {styles,cottage,festoon,mill,sails,orchardFence,shingle} from './honeybell/harbor.js'
import {star,garland} from './honeybell/winter.js'
import {cobble,ridge,rosette,pine,crystals} from './detail.js'
import {lamp} from './coast.js'

const {PI,sin,cos,abs}=Math,tau=PI*2
const gold='#f8bb50',brass='#c17932',iron='#373052',oak='#713b33',plank='#b86e49',cream='#ffe7b5',ivory='#fff5da'
const tide='#087477',green='#3f9152',teal='#3ba69d',tile='#782f49',red='#cc4354'
const light=[1.62,1.18,.44],dawn=[1.62,.41,.22],dusk=[.32,1.35,1.62]
function podium(g){
  for(let j=0;j<5;j++)g.box(0,.641*j,0,10.44-.7*j,.635,3.67-.418*j,j%2?iron:'#694260')
  for(const s of [-1,1]){
    const t=g.at(s*3.801,0)
    t.spire(0,1.87,0,.536,4.908,iron,.314,7)
    t.spire(0,6.78,0,.592,.243,brass,.691,7)
    t.jewel(0,8.29,0,.547,2.071,s<0?dawn:dusk,6)
    t.rod([0,6.629,0],[-s*2.144,6.629,0],.076,gold)
    t.box(-s*1.54,4.46,0,1.074,2.17,.093,s<0?red:tide)
    t.tri([-s*1.003,4.462,.016],[-s*2.079,4.462,.016],[-s*1.541,3.926,.016],s<0?red:tide,[0,0,1])
    star(t,-s*1.541,5.726,.094,.44)
  }
  // Engraved victory cup with curled handles.
  g.spire(0,3.208,0,.942,.33,gold,.322,10)
  g.spire(0,3.539,0,.312,.61,brass,.211,10)
  g.spire(0,4.147,0,.211,.813,gold,.937,10)
  g.spire(0,4.961,0,.937,.664,brass,.948,10)
  g.spire(0,5.628,0,.996,.121,gold,1.019,10)
  g.spire(0,5.749,0,1.019,.026,light,0,10)
  for(const s of [-1,1])g.ring(s*.89,5.17,.018,.498,.107,gold)
  star(g,0,5.196,.939,.341)
}
function grandstand(w,s){
  const {rng,part}=w
  part('Sunspire gallery',s*21,-3,g=>{
    for(let j=0;j<5;j++){
      g.box(0,0,1.558-j*.895,19.83,.671+j*.774,.927,j%2?'#a36254':'#73444b')
      g.box(0,.671+j*.774,1.556-j*.895,19.89,.089,.978,cream)
      // Tiny seated silhouettes share a single static section of the stand.
      for(let k=-9;k<=9;k++){
        if(rng()<.244)continue
        const t=g.at(k+.092*sin(k),1.612-j*.895),y=.749+j*.773
        t.spire(0,y,0,.241,.498,[red,tide,iron,gold,teal][Math.floor(rng()*5)],.17,6)
        t.jewel(0,y+.634,0,.244,.431,k%3?'#f5c490':'#aa6544',6)
        t.spire(0,y+.721,0,.231,.148,k%2?iron:oak,.126)
      }
    }
    for(let j=-2;j<=2;j++){
      g.spire(j*4.653,0,-2.21,.181,6.87,iron,.12,6)
      g.rod([j*4.653,6.87,-2.21],[j*4.653,5.494,2.047],.117,brass)
      g.jewel(j*4.653,6.941,-2.21,.254,.478,light)
    }
    for(let k=0;k<23;k++){
      const x=k*.869-9.996,c=k%2?cream:s<0?red:tide
      g.quad([x,6.887,-2.22],[x+.869,6.887,-2.22],[x+.869,5.5,2.06],[x,5.5,2.06],c,[0,.958,.292])
      g.tri([x,5.496,2.06],[x+.869,5.496,2.06],[x+.434,5.071,2.12],c,[0,0,1])
    }
  },1,1,1,0,-s*PI/2)
}
function ring(f,r1,r2,y,color,n=72){
  const p=(j,r)=>[sin(j*tau/n)*r,y,cos(j*tau/n)*r]
  for(let i=0;i<n;i++)f.quad(p(i,r1),p(i,r2),p(i+1,r2),p(i+1,r1),typeof color==='function'?color(i):color,[0,1,0])
}
export function court(w){
  const {f,b,rng,part,anim}=w
  ridge({...w,id:'harbor'})
  w.flush(b,'Cypress ridge',false)
  const floor=f.at(0,-2)
  b.disc(0,.001,-2,16.714,'#6b4151',84)
  for(let j=0;j<13;j++){
    const g=floor.rotate(.141*(j%2))
    ring(g,j,j+.985,.008,()=>['#b37861','#b77864','#c17f60','#b2715e','#c08368'][Math.floor(rng()*5)],(j+1)*6)
  }
  // The live boundary and the bright brass seam both use a 13 m radius.
  ring(floor,12.524,13.22,.019,iron)
  ring(floor,12.861,13.043,.023,light)
  ring(floor,13.208,13.627,.026,j=>j%3===0?gold:brass)
  ring(floor,13.639,15.761,.016,j=>j%2===0?'#895e5b':'#835354')
  ring(floor,8.819,8.919,.015,'#c99065')
  ring(floor,6.158,6.21,.017,cream)
  ring(floor,2.87,3.183,.019,iron)
  b.disc(0,.018,-2,2.879,'#7d4b53',32)
  rosette(floor,2.82,[gold,brass,cream],0,.024)
  for(let j=0;j<24;j++){
    const g=floor.rotate(tau*j/24),c=j<12?dusk:dawn
    g.quad([-.427,.03,12.279],[0,.03,11.132],[.427,.03,12.279],[0,.03,12.665],j%2?cream:c,[0,1,0])
    g.tri([-.236,.03,6.54],[.236,.03,6.54],[0,.03,7.21],gold,[0,1,0])
    g.box(0,.041,14.723,.081,.016,1.469,brass)
  }
  for(const s of [-1,1]){
    for(let j=0;j<10;j++)for(let k=0;k<4;k++){
      const x=s*(.417+k*.851),z=11.821+j*.821
      cobble(b,rng,x,z,.811,.791,k===3?iron:j%2?'#dda66b':'#c0895f',.051)
    }
  }
  w.flush(b,'Halo Court inlays',false)
  for(const [id,x,z] of scenery.arena){
    if(id==='dais')podium(f.at(x,z))
    if(id==='stand')grandstand(w,Math.sign(x))
    if(id!=='column')continue
    const g=f.at(x,z,Math.atan2(-x,-z-2))
    g.spire(0,.03,0,.913,.52,iron,.844,8)
    g.spire(0,.549,0,.794,.22,gold,.574,8)
    g.spire(0,.769,0,.574,3.875,cream,.462,8)
    g.spire(0,4.642,0,.546,.343,brass,.814,8)
    g.spire(0,4.982,0,.823,.204,iron,.896,8)
    for(let j=0;j<8;j++)g.rotate(j*PI*.25).rod([0,1,.544],[0,4.519,.437],.044,'#cc9e73')
    g.ring(0,2.64,.578,.374,.069,gold,6)
    g.jewel(0,2.64,.619,.19,.56,x<0?dawn:dusk)
    const rune=part('Arena fire',x,z,h=>{
      for(let i=0;i<6;i++)h.rotate(tau*i/6).rod([0,0,.41],[.107,1.014+.43*cos(i*5),.182],.233,x<0?dawn:dusk,.008,5)
    },1,1,1,5.183,0,false)
    anim.push(t=>{rune.scale.y=.927+.216*sin(t*5+x);rune.rotation.y=t*.677})
  }
  const sun=part('Cup halo',0,-20.08,g=>{
    g.ring(0,0,0,1.503,.112,gold,36)
    star(g,0,0,.03,1.19)
    for(let j=0;j<16;j++)g.jewel(1.886*sin(j*PI/8),1.886*cos(j*PI/8),0,.101,.301,light)
  },1,1,1,8.267,0,false)
  anim.push(t=>{sun.rotation.z=t*.203;sun.position.y=8.133+.217*sin(t*1.47)})
  for(const s of [-1,1])for(const x of [8,12,16,20]){
    const g=f.at(s*x,-21.193)
    pine(g,5.387+rng()*3)
    g.spire(0,.05,0,1.161,.429,iron,1.027)
  }
}
function lot(w,q){
  const {b,f,rng}=w,{x,z,id}=q,g=f.at(x,z)
  const c=[teal,red,gold,'#84429b'][id%4]
  g.box(0,-.05,0,4.851,.077,4.85,'#785140')
  for(let i=0;i<13;i++)g.box(0,.021,i*.365-2.193,4.767,.035,.349,i%3?'#be8d5a':'#c69b67')
  for(const s of [-1,1]){
    g.box(s*2.359,.057,0,.129,.034,4.84,oak)
    g.box(0,.057,s*2.358,4.84,.034,.127,oak)
    for(const k of [-1,1]){
      g.spire(s*2.419,0,k*2.421,.14,.61,oak,.139,6)
      g.spire(s*2.419,.61,k*2.421,.168,.139,gold,.036,6)
    }
    for(let j=0;j<9;j++)g.box((j-4)*.47,.066,s*2.17,.269,.031,.098,cream)
  }
  // Diagonal brass surveyor's marks remain visible on the edge of a filled lot.
  for(const s of [-1,1])g.rotate(s*PI/4).box(0,.058,0,.164,.022,2.83,cream)
  const sign=g.at(-2.934,2.177)
  sign.spire(0,0,0,.108,2.661,oak,.071)
  sign.jewel(0,2.684,0,.121,.366,light)
  sign.box(0,1.136,0,.868,.892,.083,c)
  sign.tri([-.434,1.141,.036],[.434,1.141,.036],[0,.77,.038],c,[0,0,1])
  for(let i=0;i<=id;i++)sign.jewel(((i%3)-1)*.229,1.787-.236*Math.floor(i/3),.073,.079,.154,ivory,4)
  for(let i=0;i<4;i++)pot(f,x+2.84,z-1.99+i*.686,.041,rng)
}
function orchard(w,x,z){
  orchardTrees(w,x,z,'green',5.27,true)
}
function board(w){
  const {f,rng,put}=w,g=f.at(0,11.8)
  for(const s of [-1,1]){
    g.box(s*1.124,0,0,.221,2.491,.232,oak)
    lantern(g,s*1.242,1.711,.313,1.172)
    pot(f,s*1.644,11.984,.041,rng)
  }
  g.box(0,.621,0,2.306,1.649,.154,plank)
  for(let i=-1;i<=1;i++){
    const x=i*.659
    g.box(x,1.117+.099*i,.096,.551,.876,.026,ivory)
    g.jewel(x,1.889+.099*i,.129,.057,.11,red)
    for(let j=0;j<4;j++)g.box(x-.013*j,1.69+.099*i-j*.103,.116,.406-j*.031,.029,.014,oak)
  }
  shingle(g,1.526,.521,2.197,.687,styles[0],rng)
  star(g,0,2.522,.527,.259)
}
export function willowstead(w){
  const {b,f,part,put,rng,anim}=w
  ridge({...w,id:'harbor'})
  w.flush(b,'Willowstead ridge',false)
  for(let i=-17;i<=17;i++)for(let j=-22;j<=24;j++){
    const x=i*.896,z=j*.822
    if(Math.abs(x)>2.401&&(![-14.041,-5.041,3.959,12.959].some(k=>Math.abs(z-k)<1.23)||Math.abs(x)>14.306))continue
    if(settlementPlots.some(q=>Math.abs(q.x-x)<2.69&&Math.abs(q.z-z)<2.69))continue
    cobble(b,rng,x,z,.873,.803,['#dcab78','#b9855d','#cd9461','#d19862'][Math.floor(4*rng())],.024)
  }
  w.flush(b,'Founders’ strand',false)
  board(w)
  sunwings(w,[[-5,17],[5,16],[-7,3],[6,-9],[-15,6],[16,-8]])
  for(const s of [-1,1]){
    orchardTrees(w,39.8*s,10.6,s<0?'pink':'gold',7.96)
    for(let j=0;j<18;j++){
      const x=s*(3.34+.24*sin(j)),z=18.78-j*1.94
      if(![-14,-5,4,13].some(q=>abs(q-z)<1.1))clump(f.at(x,z),j+s+4,.86,.34,b.simple)
    }
    for(let j=0;j<16;j++)clump(f.at(s*(3.07+j*1.17),19.1+.37*sin(j)),j+3,.75,.49,b.simple)
  }
  settlementPlots.forEach(q=>lot(w,q))
  for(const q of settlementSites){
    const {x,z,kind}=q,g=f.at(x,z)
    if(kind==='pine'){
      pine(g,6.177)
      for(const s of [-1,1]){
        put(s>0?'CommonTree_3':'Pine_1',x+2.218*s,z-1.872,4.272)
        for(let j=0;j<3;j++)g.rod([s*1.375,.178,j*.388],[s*2.441,.178,j*.388],.183,plank,.183,7)
      }
      put('Mushroom_Common',x-.38,z+.901,.443)
    }
    if(kind==='quarry'){
      for(let i=0;i<6;i++)put(['Rock_Medium_1','Rock_Medium_2','Rock_Medium_3'][i%3],x+.808*sin(i),z+.817*cos(i),.91+rng()*.771,0,i)
      crystals(g,1.466,3.434,3)
      put('cart-high',x+2.184,z+1.632,1.878,.019,-.662)
      put('Pickaxe_Bronze',x-.662,z+.886,1.844)
    }
    if(kind==='grove'){
      orchard(w,x,z)
      put('Barrel_Apples',x-1.463,z+1.569,1.136)
      put('FarmCrate_Apple',x+1.388,z+1.103,.529)
    }
    if(kind==='dock'){
      for(let i=0;i<14;i++)g.box(0,-.051,.053+i*.381,3.617,.181,.364,i%2?plank:oak)
      for(const s of [-1,1]){
        for(let i=0;i<4;i++)g.spire(s*1.866,-.867,i*1.671,.147,1.595,oak,.122,7)
        lantern(g,1.861*s,.961,.119,1.392)
      }
      put('canoe',x-3.136,z+4.918,.767,-.644,-.04)
      put('pulley-crate',x+2.31,z,2.794)
      if(!b.simple)put('Chain_Coil',x-.996,z+.063,.11,.073,0,1.017)
    }
  }
  part('Gristmill',19,-18,g=>mill(g,styles[3]))
  const rotor=part('Mill sails',19,-15.223,g=>sails(g,styles[3]),1,1,1,5.716)
  anim.push(t=>rotor.rotation.z=t*.576)
  part('Wood store',-19,-19,g=>cottage(g,3.07,'barn',styles[1],rng))
  // A line of kerbstones leads from each plot row out to its headland.
  for(const s of [-1,1])for(const z of [8.5,-.5,-9.5]){
    for(let j=0;j<15;j++){
      f.box(s*(14.5+j),.018,z,.91,.009,.29,j%4===0?brass:cream)
    }
  }
  // Keep the open front of the trophy lodge clear.
  for(let j=0;j<4;j++){
    const z=16.317-j*8.441
    if(j%2===0)festoon(f.at(0,z),7.994,j===2?red:teal)
    for(const s of [-1,1]){
      if(j%2===1)lamp(f.at(3.76*s,z,s>0?PI:0))
      const x=s*5.171
      const g=f.at(x,z)
      g.box(0,0,0,1.668,.417,.822,oak)
      for(let k=-3;k<=3;k++){
        g.jewel(k*.214,.634,.108,.246,.452,green)
        g.jewel(k*.214,.801,.117,.171,.219,[red,gold,ivory][abs(k)%3])
      }
    }
  }
  for(let j=0;j<8;j++){
    const s=j%2===1?1:-1
    const x=s*(40.11+rng()*.826),z=-5.911+Math.floor(j/2)*6.681
    pine(f.at(x,z),3.517+rng()*2.166)
    if(b.simple)clump(f.at(x-s*1.671,z+.413),j,.84,.68)
    else put('Bush_Common_Flowers',x-s*1.671,z+.413,1.069)
  }
  for(let j=0;j<530;j++){
    const x=(rng()-.5)*45,z=(rng()-.5)*39
    if(abs(x)<4||abs(x)<5.6&&z< -15||settlementPlots.some(q=>abs(x-q.x)<2.69&&abs(z-q.z)<2.69))continue
    const g=f.at(x,z,rng()*6)
    for(let s=-1;s<=1;s++)g.tri([-.081,.012,0],[.08,.034,.068],[s*.15,.253,.104],green,[.18,.94,.21])
    if(j%8===0)daisy(g,.269,.126,j)
  }
}
