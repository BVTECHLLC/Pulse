// All fixed shelves, joinery and small curios compile as one painted mesh.
// Only the chosen award and the fish in an upgraded pool need transforms.
import {workspace} from './compiler.js'
import {lantern} from './honeybell/village.js'
import {guardianBook} from '../guardian-book.js'
import {banners} from '../willow.js'

const wood='#633444',oak='#b26949',gold='#ffd071',bronze='#b97b3d',
 ink='#24334c',mint='#6bf5ce',ivory='#fff5cf',lamp=[1.5,1.1,.58],aqua=[.26,1.12,1.28]
const sides=[-1,1],{sin,cos,PI}=Math
function shell(f,x,y,z,size=1){
 for(let i=-3;i<=3;i++){
  const a=i*.35
  f.rod([x,y,z],[x+size*.44*sin(a),y+size*.5*cos(a),z-.1*size],size*.012,i%2?'#e0939f':ivory,size*.082,5)
 }
}
function award(f,kind,x,y,z,gilded){
 const {shape,color:c}=guardianBook[kind],g=f.at(x,z)
 const trim=gilded?lamp:gold
 g.spire(0,y,0,.34,.08,gilded?gold:bronze,.29,8)
 g.spire(0,y+.07,0,.29,.09,ink,.27,8)
 g.jewel(0,y+.11,.283,.045,.07,gilded?lamp:c)
 g.spire(0,y+.15,0,.28,.03,trim,.28,8)
 if(kind==='oracle')shell(g,0,y+.18,.04,1.04)
 else if(kind==='stag'){
  g.spire(0,y+.22,0,.28,.4,c,.145,9)
  g.spire(0,y+.22,0,.29,.067,trim,.29,9)
  g.ring(0,y+.663,0,.088,.036,trim)
  g.jewel(0,y+.226,0,.08,.14,bronze)
 }else if(kind==='golem'||kind==='breaker'){
  for(let j=-1;j<=1;j++){
   const top=j===0?.7:kind==='breaker'?.45:.57
   g.rod([j*.117,y+.19,0],[j*.187,y+top,0],.092,c,.117,5)
   g.spire(j*.187,y+top,0,.12,.105,trim,0,5)
  }
 }else if(kind==='solarlord'||kind==='orbitlord'||kind==='seraph'){
  const count=kind==='solarlord'?10:6
  g.ring(0,y+.51,0,.271,.038,trim,18)
  g.jewel(0,y+.51,0,.146,.438,c)
  for(let j=0;j<count;j++){
   const a=j*PI*2/count
   g.rod([.171*sin(a),y+.51+.171*cos(a),0],[.352*sin(a),y+.51+.352*cos(a),0],.061,kind==='seraph'?ivory:c,.008)
  }
  if(kind==='orbitlord')g.rotate(PI/2).ring(0,y+.51,0,.31,.026,trim)
 }else if(shape==='crown'){
  g.spire(0,y+.21,0,.264,.226,c,.306,8)
  g.spire(0,y+.22,0,.268,.065,trim,.29,8)
  for(let i=0;i<7;i++){
   const a=2*PI*i/7,pt=[.35*sin(a),y+.64+.08*cos(a),.35*cos(a)]
   g.rod([.249*sin(a),y+.345,.249*cos(a)],pt,.11,kind==='colossus'?ivory:c,.019)
   g.jewel(...pt,.05,.139,trim)
  }
 }else if(shape==='anchor'){
  g.ring(0,y+.69,0,.098,.044,c)
  g.rod([0,y+.23,0],[0,y+.64,0],.055,trim)
  g.rod([-.194,y+.51,0],[.194,y+.51,0],.04,c)
  for(const s of sides){
   g.chain([[0,y+.253,0],[.21*s,y+.32,0],[.29*s,y+.445,0]],.044,trim)
   g.tri([s*.302,y+.513,0],[s*.15,y+.4,0],[s*.35,y+.38,0],c)
  }
 }else if(shape==='wing'){
  g.jewel(0,y+.412,0,.122,.468,trim)
  for(const s of sides)for(let j=0;j<4;j++){
   const h=y+.22+j*.075
   if(kind==='drake')g.tri([s*.04,h,0],[s*.39,h+.37,0],[s*.11,h+.22,.08],c)
   else g.rod([.044*s,h,0],[s*(.27+j*.045),h+.177+j*.04,-.08],.089,j%2||kind==='wyvern'?c:ivory,.01)
  }
 }else{
  for(const s of sides){
   const a=[s*.12,y+.2,0],b=[s*.273,y+.429,0],d=[s*(shape==='fang'?.088:.329),y+.79,0]
   g.rod(a,b,.108,c,.087,6);g.rod(b,d,.087,c,.009,6)
   if(shape==='horn')g.rod(b,[.131*s,y+.625,0],.064,ivory,.008)
   if(kind==='cinderlord')g.rod(b,[.367*s,y+.523,0],.093,trim,.012)
  }
 }
}
function pennant(f,x,y,z,theme){
 f.box(x,y,z,.82,1.87,.042,theme.color)
 f.tri([x-.41,y,z],[x+.41,y,z],[x,y-.37,z],theme.color)
 f.box(x,y+1.81,z,1.135,.09,.09,gold)
 f.ring(x,y+.98,z+.032,.293,.047,theme.edge,4)
 f.jewel(x,y+.98,z+.063,.109,.371,lamp)
}
function bowl(f,x,z){
 f.spire(x,.09,z,.588,.489,ink,.76,10)
 f.spire(x,.509,z,.769,.106,gold,.771,10)
 f.spire(x,.607,z,.737,.021,'#43b8ce',0,10)
}
export function buildLodge(h){
 const w=workspace('Trophy lodge'),f=w.f.at(0,-18),theme=banners[h.banner]||banners.lagoon
 for(let i=0;i<20;i++)f.box(0,.029,-3.64+i*.32,10.71,.025,.309,i%3?'#ae7254':'#ae654c')
 f.box(0,.06,-3.58,10.72,4.41,.35,theme.color)
 for(const y of [.1,2.95,4.28])f.box(0,y,-3.422,10.95,.213,.22,wood)
 f.box(0,.055,.66,4.89,.015,3.45,theme.color)
 for(const s of sides){
  f.box(2.23*s,.072,.66,.086,.012,3.29,theme.edge)
  f.box(0,.072,.66+1.45*s,4.55,.012,.091,theme.edge)
  for(let i=0;i<4;i++)f.box(s*5.19,.04,-3.3+i*1.873,.314,3.15,.314,wood)
  f.box(s*5.19,3.2,-.544,.373,.19,6.369,gold)
  f.box(s*5.19,.02,-.544,.23,1.09,6.394,oak)
  f.box(s*5.19,1.09,-.544,.28,.109,6.394,wood)
  f.box(s*5.19,3.36,-.544,1.25,.127,6.54,theme.color)
  for(let i=0;i<4;i++){
   const x=s*(1.72+.94*i),z=-3.04
   f.box(x,.199,z,.907,2.49,.546,ink)
   for(const y of [.42,1.65,2.84])f.box(x,y,z+.24,.946,.12,.722,oak)
   f.box(x+.47,.31,z+.485,.061,2.59,.114,gold)
   for(let j=0;j<2;j++){
    const kind=Object.keys(guardianBook)[(s<0?0:8)+i+j*4]
    if(h.trophies.includes(kind))award(f,kind,x,.54+1.23*j,z+.309,h.gilded.includes(kind))
    else f.ring(x,1.02+1.23*j,z+.278,.148,.025,'#61617a',4)
   }
  }
  pennant(f,5.19*s,1.27,2.567,theme)
  lantern(f,s*4.299,2.179,1.919,1.38)
  f.rod([s*4.299,2.3,1.919],[s*5.212,3.29,1.919],.044,gold)
  if(h.work.includes('pond')){
   bowl(f,4*s,1.91)
   const koi=w.part('Pearl koi',s*4,-16.09,g=>{
    g.jewel(0,.02,0,.132,.437,'#ff8757',8)
    g.tri([0,-.13,0],[-.14,-.311,0],[.145,-.311,0],gold)
    g.jewel(.061,.108,.066,.041,.076,ink)
   })
   w.anim.push(t=>{
    const n=(t*.436+(s<0?.5:0))%1
    koi.position.y=.328+3.618*n*(1-n)
    koi.position.x=s*(3.69+n*.611)
    koi.rotation.z=-s*PI*n
   })
  }else{
   f.spire(s*4,.07,1.91,.492,.427,oak,.574)
   for(let i=-1;i<=1;i++)f.jewel(s*4+i*.258,.693,1.91,.234,.67,i?mint:'#72b75f')
  }
 }
 f.box(0,.02,-2.5,2.29,1.391,.979,ink)
 f.box(0,.17,-1.975,1.617,.99,.096,'#5a2034')
 for(let j=-2;j<=2;j++){
  f.jewel(j*.279,.59,-1.892,.214,.838-.097*Math.abs(j),[1.36,.352,.091])
  f.jewel(j*.271,.47,-1.766,.134,.414,lamp)
 }
 f.box(0,1.37,-2.5,2.611,.177,1.228,oak)
 for(const [i,id] of ['pine','grove','quarry','nets'].entries()){
  if(!h.finds.includes(id))continue
  const g=f.at((i<2?-1:1)*(.819+.322*(i%2)),-2.04)
  const c=[mint,'#ff6d66','#cf99ff',gold][i]
  g.jewel(0,1.788,0,.136,.329,c)
  g.jewel(0,1.95,.018,.086,.131,gold)
  for(const s of sides)g.rod([0,1.79,0],[s*.161,1.96,0],.068,ivory,.009)
 }
 if(h.work.includes('mirror')){
  f.ring(0,2.43,-3.06,1.163,.089,gold,32)
  for(let i=0;i<16;i++){
   const t=i*PI/8
   f.rod([.887*sin(t),2.43+.887*cos(t),-3.06],[1.38*sin(t),2.43+1.38*cos(t),-3.06],.122,i%2?gold:lamp,.007)
  }
 }
 if(h.choice){
  const medal=w.part(guardianBook[h.choice].trophy,0,-20.427,g=>award(g,h.choice,0,0,0,h.gilded.includes(h.choice)),1.664)
  w.anim.push(t=>{medal.rotation.y=.477*sin(t*.846);medal.position.y=1.697+.064*sin(t*2)})
 }
 // A pitched canopy over the display cases leaves the central aisle open.
 f.quad([-5.6,4.691,-3.89],[5.6,4.691,-3.89],[5.6,4.14,-2.15],[-5.6,4.14,-2.15],theme.color)
 f.box(0,4.052,-2.15,11.399,.161,.167,gold)
 if(h.work.includes('canopy')){
  for(let i=-6;i<=6;i++){
   const x=i*.81,y=3.273+.027*i*i
   f.tri([x-.415,y,-1.998],[x+.418,y,-1.998],[x,y-.43,-1.97],i%2?theme.edge:theme.color)
   f.rod([x,y,-1.998],[x,4.12,-2.099],.023,gold)
   f.jewel(x,y-.468,-1.964,.079,.221,lamp)
  }
 }
 return w.finalize()
}

export function glassworks(f){
 f.spire(0,.16,-.343,1.412,1.244,'#843844',1.428,10)
 f.spire(0,1.40,-.343,1.438,.891,bronze,.596,10)
 f.spire(0,2.27,-.343,.596,1.36,wood,.42,8)
 for(const [y,r] of [[.25,1.44],[1.29,1.48],[3.51,.473]])f.spire(0,y,-.343,r,.168,gold,r,10)
 f.ring(0,.892,1.075,.639,.693,ink)
 f.ring(0,.892,1.084,.538,.547,[1.5,.47,.19])
 for(const s of sides){
  const x=s*1.116
  f.box(x,.131,1.34,1.079,.713,.666,wood)
  for(let j=-1;j<=1;j++){
   const a=x+j*.318,h=.81+Math.abs(j)*.229
   f.spire(a,.84,1.34,.138,h*.45,j?mint:aqua,.136,8)
   f.spire(a,.84+h*.45,1.34,.138,.162,aqua,.074,8)
   f.spire(a,1+h*.45,1.34,.074,.177,j?gold:mint,.072)
  }
 }
 f.rod([-.276,.942,1.146],[1.434,1.973,1.377],.049,ink)
 f.jewel(-.209,1.023,1.212,.315,.674,lamp)
}
export function loom(f){
 f.box(0,.161,-.183,3.461,.416,2.181,wood)
 for(const s of sides){
  f.box(s*1.434,.388,-.62,.196,2.781,.21,oak)
  f.rod([s*1.434,.541,.968],[s*1.434,1.98,-.64],.095,bronze)
  for(let j=0;j<3;j++){
   const x=s*(.59+j*.426)
   f.spire(x,.131,1.41,.253,.779,[ivory,'#9b69be',mint][j],.249,8)
   f.spire(x,.907,1.41,.287,.123,gold,.28)
  }
 }
 for(const y of [.811,1.994,2.976])f.rod([-1.682,y,-.583],[1.682,y,-.583],.099,gold)
 for(let j=-11;j<=11;j++){
  const x=j*.109
  f.rod([x,.764,.333],[x,3,-.56],.025,ivory)
  const c=Math.abs(j)%3===0?gold:Math.abs(j)<6?'#b25c82':'#315c82'
  f.box(x,.571,.218,.111,1.044+.442*cos(j*.519),.086,c)
 }
}
export function oyster(f){
 for(let i=-1;i<=1;i++){
  const x=i*1.032,z=i===0?-1.054:.57,y=i===0?1.25:.688
  f.spire(x,.147,z,.743,y,ink,.859,10)
  f.spire(x,y+.079,z,.882,.176,gold,.878,10)
  f.spire(x,y+.263,z,.863,.021,'#4aaebc',0,10)
  shell(f,x,y+.293,z-.223,1.842)
  f.jewel(x,y+.555,z+.153,.268,.55,aqua,10)
 }
 for(const s of sides){
  f.box(1.524*s,.199,-1.099,.161,2.436,.161,wood)
  lantern(f,1.524*s,2.564,-1.099,1.398)
 }
}
export function conservatory(f){
 f.box(0,.139,0,3.427,.489,3.15,oak)
 for(let i=-2;i<=2;i++){
  const x=i*.82
  f.chain([[x,.571,-1.522],[x,2.321,-1.522],[x,3.225,0],[x,2.321,1.522],[x,.571,1.522]],.054,gold)
  for(let j=-1;j<=1;j++){
   const z=j*.862,y=1.093+.31*cos(i+j)
   f.rod([x,.529,z],[x,y,z],.033,'#57a765')
   for(let k=0;k<5;k++)f.jewel(x+.139*sin(k*PI*.4),y,z+.139*cos(k*PI*.4),.117,.347,'#c79df5')
   f.jewel(x,y+.115,z,.102,.227,lamp)
  }
 }
 for(const s of sides){
  f.box(0,2.251,s*1.526,3.491,.144,.106,bronze)
  f.quad([-1.72,2.309,s*1.542],[1.72,2.309,s*1.542],[1.72,3.228,0],[-1.72,3.228,0],s<0?'#4c9289':'#80d6c3')
 }
 f.box(0,3.222,0,3.633,.127,.099,gold)
 f.jewel(0,3.54,0,.17,.49,mint)
}
