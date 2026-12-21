import {scenery} from '../landmarks.js'
import {frame,lantern,pot} from './honeybell/village.js'
import {wreath,present,garland,star,evergreen} from './honeybell/winter.js'
import {clock} from './honeybell/harbor.js'
import {crystals,rosette} from './detail.js'

const {sin,cos,PI}=Math
const oak='#844637',gold='#f3b955',iron='#312538',honey='#c4743d',paper='#ffebc7'
const light=[1.8,1.27,.52],warm=[1.66,.41,.091],ice=[.36,1.49,1.54]
const styles={
 home:['#508271','#b74945','#bf794c',4.54],
 manor:['#615273','#762354','#8d7583',5.622],
 chalet:['#286264','#ba303e','#ad6042',4.89],
 library:['#313965','#455084','#4a5172',5.422],
 inn:['#a14939','#423355','#ac5e36',4.52],
 forge:['#6a4a56','#b4572a','#695767',4.41],
 market:['#764581','#1a6f79','#a07767',4.691]
}
function windowPane(f,x,z,night=false){
  // Snow and evergreen silhouettes behind arched mullions, adapted from
  // Winterwake. These are part of the same scene as the room and hero.
  const g=f.at(x,z)
  g.box(0,1.214,0,1.732,2.28,.118,oak)
  g.box(0,1.344,.069,1.476,2.016,.073,night?'#394673':'#89d5e3')
  for(let j=0;j<5;j++)g.spire((j-2)*.296,1.391,.126,.183,.768+.29*cos(j*5+x),night?'#1a2954':'#327685',0,5)
  for(let j=0;j<11;j++)g.jewel(.663*sin(j*2.8+x),2.75+.487*cos(j*4+x),.153,.026,.056,[1.28,1.52,1.7],4)
  for(const side of [-1,1])g.box(side*.742,1.343,.108,.073,2.176,.136,honey)
  g.box(0,1.348,.176,.068,2.172,.071,oak)
  g.box(0,2.354,.178,1.468,.067,.068,oak)
  g.box(0,1.28,.124,1.51,.141,.183,'#deedff')
  g.box(0,1.121,.142,1.866,.159,.46,honey)
  g.box(0,3.48,.122,1.791,.142,.278,gold)
  g.halo(0,2.73,.256,1.7,night?[.12,.33,.92]:[.53,.68,.76])
  // Gathered drapes. Fold centres flare at the sill, then pinch at a
  // braided gold cord. The silk picks up the fire colour at each ridge.
  for(const s of [-1,1]){
    const cloth=(i,y,r)=>[s*(.81-r*i/8),y,.241+.039*cos(PI*i)]
    for(let i=0;i<8;i++){
      const c=night?i%2?'#af3348':'#822744':i%2?'#4c8394':'#275b75'
      const pleat=(a,b,r,R)=>g.quad(cloth(i,a,r),cloth(i+1,a,r),cloth(i+1,b,R),cloth(i,b,R),c)
      pleat(1.39,2.06,.394,.158)
      pleat(2.06,2.91,.158,.344)
      pleat(2.91,3.485,.344,.619)
      g.tri(cloth(i,1.39,.394),cloth(i+1,1.39,.394),cloth(i+.5,1.33,.394),gold)
    }
    g.rod([s*.84,2.06,.285],[s*.63,2.019,.291],.041,gold)
    g.rod([s*.63,2.019,.291],[s*.596,1.884,.303],.014,honey)
    g.jewel(s*.596,1.837,.306,.046,.148,gold)
  }
}
function inlay(f,id,r){
  // Trade insignia are woven into the floor, readable from a steep camera.
  let height=.055
  const point=(x,z)=>[x*r,height,z*r]
  function stitch(a,b,d,c){
    f.quad(point(a[0]-d,a[1]),point(b[0]-d,b[1]),point(b[0]+d,b[1]),point(a[0]+d,a[1]),c,[0,1,0])
  }
  function gem(x,z,size,length,c){
    height+=.001
    f.quad(point(x-size,z),point(x,z-length),point(x+size,z),point(x,z+length),c,[0,1,0])
  }
  if(id==='home')rosette(f,r,[paper,honey,gold],0,.052)
  else if(id==='library'){
    // The orrery repeats the planets stitched into its star chart.
    for(let j=0;j<3;j++){
      const radius=.388+j*.346
      for(let k=0;k<36;k++){
        const p=(i,r)=>point(r*sin(i*PI/18),r*cos(i*PI/18))
        f.quad(p(k,radius),p(k,radius+.029),p(k+1,radius+.029),p(k+1,radius),j%2?gold:paper,[0,1,0])
      }
      gem(radius*sin(j*1.781),radius*cos(j*1.781),.098,.144,ice)
    }
    gem(0,0,.121,.227,gold)
  }else if(id==='chalet'){
    for(let j=0;j<6;j++){
      const g=f.rotate(j*PI/3)
      for(const s of [-1,1]){
        g.quad([0,.055,.06],[s*.054,.055,.06],[s*.054,.055,1.751],[0,.055,1.751],paper,[0,1,0])
        g.quad([0,.055,.736],[s*.396,.055,1.126],[s*.396,.055,1.263],[0,.055,.866],paper,[0,1,0])
      }
      g.jewel(0,.058,1.892,.111,.017,gold,4)
    }
  }else if(id==='inn'){
    // Three sheaves of barley and a cream pennant border.
    for(const side of [-1,1]){
      for(let i=-4;i<=4;i++)gem(side*.918,i*.36,.077,.126,paper)
      for(let k=0;k<6;k++)gem(.181*side,.816-k*.28,.112,.116,gold)
    }
    stitch([0,-.843],[0,1.037],.026,paper)
    gem(0,-.885,.09,.224,gold)
  }else if(id==='market'){
    for(let i=-1;i<=1;i++){
      gem(.624*i,0,.303,.72-.193*Math.abs(i),gold)
      gem(.624*i,0,.229,.571-.193*Math.abs(i),i?'#7d439d':'#32b5a4')
    }
  }else if(id==='forge'){
    for(const s of [-1,1]){
      stitch([s*.611,-.723],[-s*.631,.786],.092,iron)
      stitch([s*.321,-1.031],[s*.981,-.411],.237,gold)
      gem(s*.631,.798,.194,.144,gold)
    }
  }else{
    for(const s of [-1,1]){
      gem(s*.352,-.072,.232,.448,paper)
      gem(s*.352,-.072,.152,.314,gold)
      gem(s*.961,.067,.104,.143,gold)
    }
    gem(0,0,.307,.944,gold)
    gem(0,0,.212,.741,'#974463')
  }
}
function shell(w){
  const {b,f,id,rng,put}=w,[wall,rug,floor,h]=styles[id]
  const flags=id==='manor'||id==='library'||id==='forge', width=flags?1.317:2.76,depth=flags?.963:.467,n=Math.ceil(9.116/depth)
  f.box(0,-.68,0,11.88,.571,9.433,iron)
  for(let j=0;j<n;j++){
    const z=4.419-9.079*(j+.5)/n,offset=(j%3)*width*.325
    for(let k=-1;k<Math.ceil(11.75/width);k++){
      const left=Math.max(-5.799,k*width-5.799+offset),right=Math.min(5.799,(k+1)*width-5.799+offset)
      if(right-left<.05)continue
      f.box((left+right)/2,-.125,z,right-left-.016,.136,9.074/n-.016,rng()>.817?(flags?'#857182':honey):floor)
    }
  }
  const tower=id==='library'||id==='manor'
  f.box(0,0,-4.746,11.813,h,.29,wall)
  for(const y of [.164,.83,h-.324,h+.011])f.box(0,y,-4.548,11.88,.161,.274,y<.74?honey:oak)
  for(let j=-3;j<=3;j++){
    const x=j*1.891
    f.box(x,0,-4.412,.161,h+.224,.247,tower?iron:oak)
    f.box(x,h-.619,-4.382,.312,.159,.391,gold)
    f.rod([x,h-.688,-4.332],[x+(j<3?.671:-.671),h-.063,-4.332],.084,honey)
    if(j%2)lantern(f,x,2.71,-4.121,1.312)
  }
  for(const s of [-1,1]){
    const g=f.at(s*5.589,0,-s*PI/2)
    g.box(0,0,0,9.11,1.061,.286,wall)
    g.box(0,1.062,0,9.4,.149,.383,honey)
    for(let k=0;k<5;k++){
      const height=(s===1?4-k:k)*.55+1.43
      const x=(k-2)*2.16
      g.box(x,.019,0,.245,height,.292,oak)
      g.box(x,height,0,.338,.12,.356,gold)
      if(k===2)lantern(g,x,height+.324,0,1.174)
    }
    f.box(s*3.36,0,4.369,4.971,.174,.288,oak)
    if(tower){
      const t=f.at(s*5.188,-3.952,-s*.753)
      t.box(0,0,0,1.8,h,.228,wall)
      t.spire(0,.03,.154,.24,h+.212,iron,.17)
      t.spire(0,h+.244,.154,.31,.126,gold,.26)
    }
    if(id==='chalet'||id==='inn'||id==='home')garland(f.at(s*2.744,-4.118),2.76,h-.161,.272,.417,15)
  }
  if(id==='home'||id==='chalet'){
    windowPane(f,-2.86,-4.361,true)
    windowPane(f,2.861,-4.361,true)
  }else if(id==='library'){
    const g=f.at(0,-4.183)
    g.halo(0,3.13,.048,2.61,[.31,.18,.92])
    g.ring(0,3.13,0,1.822,1.933,'#182243',36)
    for(let j=0;j<42;j++)g.jewel(sin(j*3.456)*(j%17)*.09,3.13+cos(j*3.456)*(j%17)*.09,.021,.036,.082,ice,5)
    for(let j=0;j<12;j++)star(g,1.531*sin(j*PI/6),3.13+1.531*cos(j*PI/6),.044,.144)
    g.ring(0,3.13,.01,1.826,.074,gold,36)
  }else if(id==='manor'){
    for(const x of [-1.844,1.844])put('Banner_1',x,-4.11,2.924,1.626)
    clock(f,4.327,-4.064,.896)
  }else if(id==='forge'){
    for(let i=0;i<4;i++)f.box(i*.391-1.142,.74,-4.174,.184,3.138,.16,iron)
  }else{
    for(const s of [-1,1])windowPane(f,s*.839+1.812,-4.329)
  }
  if(id==='market'){
    for(let j=-5;j<=5;j++){
      const x=j*.97
      f.box(x,h-.776,-4.16,.971,.79,1.507,j%2?'#d07cac':'#78489c')
      f.tri([x-.485,h-.773,-3.395],[x,h-1.069,-3.395],[x+.485,h-.773,-3.395],j%2?'#d07cac':'#78489c',[0,0,1])
    }
  }
  const r=id==='forge'?1.121:id==='inn'?1.38:1.839
  if(tower){
    b.disc(0,.026,0,2.74,iron,36)
    b.disc(0,.031,0,2.658,rug,36)
  }else for(const [i,col] of [iron,gold,rug,honey,rug].entries()){
    const a=[0,.092,.201,.536,.581][i]
    f.box(0,.018+i*.0045,.188,2*r+.721-a,.0041,5.47-a,col)
  }
  if(!tower)for(const s of [-1,1]){
    for(let j=-11;j<=11;j++){
      const x=(r+.274)*j/11,z=.188+s*2.693
      f.quad([x-.051,.026,z],[x+.051,.026,z],[x+.042,.026,z+s*.19],[x-.042,.026,z+s*.19],j%3?paper:gold,[0,1,0])
    }
  }
  inlay(f,id,r)
  for(let j=-2;j<=2;j++)f.box(.286*j,.033,4.062,.283,.032,.574,honey)
  for(const s of [-1,1]){
    f.rod([s*.304,.083,3.982],[0,.084,4.22],.042,light)
    f.jewel(s*.939,.342,4.309,.177,.516,light)
  }
}
function hearth(w,x,z,forge=false){
  const {f,part,put,anim,id}=w
  const g=f.at(x,z)
  const mantle=forge?iron:honey,coat=styles[id][1]
  g.box(0,0,-.225,2.633,4.544,.932,forge?'#534354':'#a87159')
  g.box(0,0,.203,1.943,1.929,.431,iron)
  g.box(0,.016,.413,2.836,.162,1.21,'#583d42')
  for(const s of [-1,1])for(let j=0;j<6;j++)g.box(s*1.064,j*.291,.403,.492,.277,.792,j%2?'#9b685b':'#ca9168')
  for(let j=-2;j<=2;j++){
    g.box(j*.523,1.762,.448,.502,.328,.806,'#cd8b63')
    g.rod([j*.239,.232,.39],[j*.266,.288,.931],.166,oak)
  }
  g.box(0,2.087,.438,2.997,.23,1.041,mantle)
  g.halo(0,.83,.929,1.71,[1,.32,.071])
  const flames=part('Yule fire',x,z+.676,k=>{
    for(let j=-4;j<=4;j++){
      const a=j*.165,h=.96+sin(j*2.541)*.32-.025*j*j
      const flame=(x,y,z)=>[a+x,h*y,z]
      const bend=.173*sin(j*3.826+1)
      k.rod(flame(0,0,0),flame(bend,.43,.046),.212,warm,.146,6)
      k.rod(flame(bend,.43,.046),flame(-bend,1,.056),.146,warm,.003,6)
      k.rod(flame(0,0,.166),flame(bend,.57,.207),.153,light,.012,5)
      if(j%2)k.jewel(a-bend,h+.073,.06,.023,.114,warm,4)
    }
  },1,1,1,.363)
  anim.push(t=>{flames.scale.y=.92+.126*sin(t*6)+.08*cos(t*11);flames.rotation.z=.083*cos(t*3.8)})
  if(forge){
    g.spire(0,2.34,.212,.675,1.017,iron,.412)
    g.spire(0,3.354,.212,.434,1.147,iron,.436)
    g.ring(0,2.891,1.076,.347,.114,warm,7)
    put('Chain_Coil',x+.84,z+.99,.137,.191,0,.603)
    return
  }
  wreath(g,0,3.339,.324,.762)
  for(let j=-1;j<=1;j++){
    const u=j*.742
    g.box(u,1.637,.898,.266,.442,.117,coat)
    g.box(u,2.034,.913,.323,.133,.142,paper)
    g.box(u+.096,1.547,.898,.451,.188,.127,coat)
  }
  put('CandleStick_Triple',x-.931,z+.579,.731,2.317)
  put('teddybear',x+.963,z+.566,.601,2.317)
}
function shelf(w,x,z,books=true){
  const {f,put}=w
  for(const s of [-1,1]){
    put(s<0?'Bookcase_2':'bookshelf',x+.642*s,z,2.794,0,0,1.298)
    for(let j=0;j<4;j++)for(let k=0;k<6;k++){
      const u=x+.642*s+.16*(k-2.5)
      const y=.163+j*.632
      const h=.316+.134*cos(j+k*s)
      const c=['#ac4045','#465692','#365752','#874c79','#9b5c41','#5b3e65'][(j+k)%6]
      if(!books&&j%2){
        if(k%2)put('Bottle_1',u,z+.278,.368+.073*sin(k),y)
      }else{
        f.box(u,y,z+.19,.139,h,.182,c)
        f.box(u,y+h-.091,z+.291,.138,.022,.026,gold)
      }
    }
  }
  put('Book_Stack_1',x+.447,z,.46,2.794)
}
function decor(w){
  const {part,extras}=w
  for(const key of ['lantern','chimes','sprig','garland']){
    const mesh=part(key,0,-3.448,g=>{
      if(key==='garland'){
        for(const s of [-1,1])garland(g.at(s*1.753,0),1.753,4.11,.083,.62,16)
        star(g,0,4,.091,.347)
      }else if(key==='lantern'){
        for(const s of [-1,1]){
          g.rod([1.719*s,4.33,0],[1.719*s,3.491,0],.029,iron)
          lantern(g,s*1.719,3.017,0,2.375)
          g.ring(1.719*s,3.017,.022,.641,.041,gold,20)
        }
      }else if(key==='chimes'){
        for(let j=-3;j<=3;j++){
          g.rod([.288*j,4.361,0],[.288*j,3.951,0],.022,honey)
          g.spire(.288*j,3.949,0,.063,-1.052+.289*cos(j*1.64),gold,.064,6)
          g.jewel(.288*j,2.773+.289*cos(j*1.64),0,.088,.288,ice)
        }
      }else{
        for(const s of [-1,1])for(let j=0;j<7;j++){
          const x=s*(.177+j*.391), y=2.416+.28*sin(j*.51)
          g.jewel(x,y,.564,.322,.461,j%2?'#3eaf68':'#15705a')
          g.jewel(x+.061,y+.082,.831,.116,.221,j%2?'#ee2245':light)
        }
      }
    })
    mesh.visible=false
    extras.push({mesh,visible:p=>p.decor===key})
  }
}
function furnishing(w,[kind,x,z,W]){
  const {put,f,rng,part,anim,id}=w
  const g=f.at(x,z)
  if(kind==='fire'||kind==='furnace')hearth(w,x,z,kind==='furnace')
  if(kind==='library'||kind==='shelf')shelf(w,x,z,kind==='library')
  if(kind==='bed'){
    put('Bed_Twin2',x,z,.874,.019,0,2.066)
    put('teddybear',x-.411,z-.501,.44,.631)
    put('Nightstand_Shelf',x+1.401,z-.561,1.419)
    put('tableLamp',x+1.447,z-.553,.564,1.427)
  }
  if(kind==='sofa'){
    put('couchBig',x,z,1.119,.021,x<0?PI/2:-PI/2,2.343)
    put('plant',x,z+1.653,1.442)
    put('lampRoundFloor',x,z-1.591,1.966)
  }
  if(kind==='tea'){
    put('tableSmall',x,z,.782,.022,.25,1.504)
    put('cup',x,z,.247,.804)
    put('bookStack',x+.511,z-.15,.266,.804)
    put('Chair_1',x-.129,z-.996,1.219)
    put('Stool',x-.728,z+.672,.756)
  }
  if(kind==='bunk')put('bedBunk',x,z,2.428,.019,0,1.57)
  if(kind==='christmas'){
    evergreen(g,4.474)
    for(let i=0;i<4;i++)present(g,-.693+i*.479,1.199+.2*cos(i*3.51),.527,i%2?'#e6404e':'#258881',gold)
    put('nutcracker',x+1.322,z+.762,1.612)
    put('lights-colored',x,z-1.55,1.014,3.564)
  }
  if(kind==='bear'){
    put('teddybear',x,z,1.555,.042,.877)
    put('present-a-cube',x+.83,z+.255,.763)
    put('present-b-rectangle',x+.686,z-.871,.511,0,.462)
  }
  if(kind==='throne'){
    for(const s of [-1,1]){
      g.box(s*.71,.193,0,.211,1.241,1.135,oak)
      g.box(s*.71,1.433,0,.257,.123,1.201,gold)
      g.spire(s*.74,0,-.418,.111,2.683,oak,.091)
      g.jewel(s*.74,2.861,-.418,.139,.547,light)
    }
    g.box(0,.037,0,2.979,.184,2.12,oak)
    g.box(0,.227,0,1.627,.552,1.033,iron)
    g.box(0,.782,0,1.404,.232,1.081,'#bd274d')
    g.box(0,.341,-.47,1.418,2.366,.263,'#8c1539')
    g.ring(0,2.38,-.269,.491,.047,gold,8)
    star(g,0,2.38,-.227,.456)
  }
  if(kind==='desk'||kind==='map'){
    const a=kind==='map'?PI/2:0,h=.921
    put('Table_Large',x,z,h,.023,a,2.767)
    put('CandleStick_Triple',x+.326,z+.192,.711,h+.034)
    put('bookStack',x-.228,z-.18,.371,h+.034)
    put('spellbook_open',x+.065,z,.621,h+.041,-.14)
    put('chair',x-.911,z-1.128,1.227)
    if(kind==='map'){
      put('globe',x,z+.886,.836,h+.031)
      put('BookStand',x-1.219,z,1.73)
    }else put('Coin_Pile',x-.776,z,.179,h+.029)
  }
  if(kind==='chess'){
    put('table',x,z,.921,.03,.53,1.681)
    put('chessboard',x,z,.052,.964,.53,.962)
    for(let k=-2;k<=2;k++){
      for(const s of [-1,1])g.spire(k*.137,1.02,s*.217-.077*k,.044,.202,s>0?paper:iron,.037,6)
    }
    put('couchSmall',x+1.287,z,1.091,.038,-PI/2)
  }
  if(kind==='supper'){
    put('Table_Large',x,z,.814,.024,0,2.338)
    for(const s of [-1,1]){
      put('Bench',x,z+.993*s,.546,.018,0,2.2)
      put('plate',x+.534*s,z,.038,.842,0,.336)
      put('Mug',x+.863*s,z-.115*s,.241,.842,.81)
    }
    put(x<0?'CandleStick_Triple':'pot',x,z,x<0?.62:.321,.842)
  }
  if(kind==='bottles'){
    put('Cabinet',x-1.498,z,2.24,.021,0,2.696)
    for(let j=0;j<2;j++)put('Barrel',x+.338+j*1.119,z+.144,1.473,.019)
    put('Chandelier',x+.38,z+1.105,1.225,3.341)
  }
  if(kind==='bar'){
    g.box(0,.019,0,W,1.035,.967,oak)
    g.box(0,1.059,0,W+.15,.151,1.126,honey)
    g.box(0,.128,.485,W,.091,.084,gold)
    for(let j=0;j<6;j++)g.box((j-2.5)*(W-.17)/5,.143,.502,.061,.906,.081,gold)
    if(id==='market'){
      crystals(frame(w.b,x,z,0,1.211),.63,1.524,3)
      for(const s of [-1,1])put('Coin_Pile',x+s*.981,z,.197,1.219)
    }else{
      for(let j=-2;j<=2;j++)put(j%2?'Mug':'Bottle_1',x+j*.74,z+.157*cos(j),j%2?.281:.531,1.211)
      put('barrel_apples',x-2.227,z+.968,1.323)
    }
  }
  if(kind==='tools'){
    put('Workbench_Drawers',x-1.079,z,1.163)
    put('Workbench',x+1.006,z,.859)
    put('Anvil',x+.978,z,.465,.882)
    put('Dummy',x+1.92,z+1.635,1.981)
  }
  if(kind==='anvil'){
    put('Anvil_Log',x,z,1.297,.014,.474)
    put('Whetstone',x-1.301,z-.124,1.313)
  }
  if(kind==='arms'){
    put('WeaponStand',x,z,1.864,.03,-PI/2)
    for(let i=-1;i<=1;i++)put(i===0?'Pickaxe_Bronze':'Axe_Bronze',x-.35,z+i*.56,1.218,.417,-PI/2)
  }
  if(kind==='ores'){
    put('Crate_Metal',x,z+.06,.871)
    put('Bucket_Wooden_1',x+.221,z+.824,.536)
    crystals(frame(w.b,x,z,0,.83),.417,1.018)
  }
  if(kind==='atlas'){
    g.spire(0,0,0,1.34,.348,iron,.916,12)
    g.spire(0,.349,0,.997,.191,gold,.487,12)
    g.spire(0,.561,0,.477,.459,oak,.211,12)
    const orb=part('Orrery',x,z,k=>{
      for(let j=0;j<3;j++){
        const t=k.rotate(j*1.047)
        t.ring(0,2.204,0,1.267+j*.127,.064,j%2?ice:gold,32)
        t.jewel(0,3.57,0,.147,.612,light)
      }
      k.jewel(0,2.221,0,.718,1.967,ice)
      for(let j=0;j<8;j++)k.rotate(j*PI/4).jewel(0,2.261,1.284,.131,.371,light)
    })
    anim.push(t=>orb.rotation.y=t*.427)
  }
  if(kind==='wares'){
    put('Stall_Empty',x,z,3.387,0,0,3.128)
    // Small counter scales and jars behind the baskets.
    for(let i=-2;i<=2;i++){
      put('Vase_2',x+.51*i,z+.224,.341+.083*cos(i*5),1.021)
      g.jewel(i*.511,1.467,.224,.078,.196,i%2?light:ice)
    }
    put('basket_tomatoes',x+.861,z+1.081,.54)
    put('Barrel_Apples',x-.771,z+.99,1.124)
    put('FarmCrate_Carrot',x+.163,z+.991,.432)
  }
  if(kind==='crystals'){
    crystals(g,1.327,3.643,0)
    put('Chest_Wood',x-.625,z+1.116,.65)
    put('Coin_Pile',x+.381,z+1.096,.24)
  }
  if(kind==='potions'){
    put('Shelf_Arch',x-.511,z,2.476,.023,PI/2)
    for(let j=-1;j<=1;j++){
      put('Potion_1',x-.223,z+.438*j,.319,.494)
      put('Bottle_1',x-.207,z+.479*j,.403,1.138)
    }
    put('Cauldron',x+.36,z+.382,.916)
    g.spire(.36,.76,.382,.422,.211,ice,.042)
  }
}
export function interior(w){
  const {id,f,rng,put}=w
  shell(w)
  for(const entry of scenery[id])furnishing(w,entry)
  if(id==='home')decor(w)
  for(const s of [-1,1]){
    if(id==='forge')put('torch_lit',s*5.091,3.891,1.784)
    else{
      pot(f,s*5.187,3.97,.041,rng)
      put('vine_hanging',s*5.261,-4.033,1.99,2.62)
    }
  }
}
