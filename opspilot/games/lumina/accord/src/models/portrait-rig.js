// Harbor residents share a paint material. Build the cut of each coat, brow,
// hat and instrument in joint-local space once. Breathing, glances, gait,
// blinking, hand gestures and attacks never re-upload the vertex buffers.
import * as T from 'three'

const {sin,cos,PI,max,min}=Math
const gold=0xfebf53,ink=0x291d39,linen=0xffedcb,peach=0xf58980,sea=0x67f6e8
const jade=0x137275,wine=0xb43658,steel=0xa1c9ef,tar=0x253351,leaf=0x37965e
const sides=[-1,1]
const paint=new T.MeshStandardMaterial({vertexColors:true,roughness:.72,metalness:.05})
const sphere=new T.SphereGeometry(1,12,8),bead=new T.SphereGeometry(1,7,5)
const cube=new T.BoxGeometry(),stone=new T.OctahedronGeometry(),hoop=new T.TorusGeometry(1,.125,5,16)
const tapers=new Map()
const pipe=new T.CylinderGeometry(1,1,1,9),tip=new T.CylinderGeometry(0,1,1,9)
const up=new T.Vector3(0,1,0)

// Catch a cool reflection from the sea. The tiny lamp beads remain legible
// at night without extra light sources, transparent layers or post effects.
paint.onBeforeCompile=shader=>{
 shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
  float fresnel=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.);
  // Broad bounced light on fabric, narrow glints on gilt clasps and lenses.
  float metal=smoothstep(.56,.92,diffuseColor.r)*smoothstep(.19,.52,diffuseColor.g)*
    (1.-smoothstep(.12,.41,diffuseColor.b));
  vec3 across=reflect(-normalize(vViewPosition),normal);
  float shine=pow(max(.0,dot(across,vec3(-.497,.681,.537))),31.);
  outgoingLight+=vec3(.055,.112,.193)*fresnel;
  outgoingLight+=vec3(.63,.37,.087)*metal*(shine+.26*fresnel);
  outgoingLight+=diffuseColor.rgb*vec3(.093,.059,.038)*max(0.,-normal.y);
  float lamp=step(.89,diffuseColor.g)*step(.71,diffuseColor.b)*(1.-step(.6,diffuseColor.r));
  outgoingLight+=lamp*diffuseColor.rgb*.37;
  #include <opaque_fragment>`)
}

// Indexed geometry keeps the curves on the face smooth on the smallest devices.
function sculpt(draw){
 const pos=[],normal=[],color=[],index=[]
 const matrix=new T.Matrix4(),nm=new T.Matrix3(),v=new T.Vector3(),q=new T.Quaternion()
 const euler=new T.Euler(),center=new T.Vector3(),size=new T.Vector3(),rgb=new T.Color()
 function put(shape,c,x,y,z,w,h,d,rx=0,ry=0,rz=0){
  if(typeof rx==='number')q.setFromEuler(euler.set(rx,ry,rz,'ZXY'))
  else q.copy(rx)
  matrix.compose(center.set(x,y,z),q,size.set(w,h,d))
  nm.getNormalMatrix(matrix)
  const start=pos.length/3,{position:p,normal:n}=shape.attributes
  rgb.set(c)
  for(let i=0;i<p.count;i++){
   v.fromBufferAttribute(p,i).applyMatrix4(matrix)
   pos.push(v.x,v.y,v.z)
   v.fromBufferAttribute(n,i).applyNormalMatrix(nm)
   normal.push(v.x,v.y,v.z)
   color.push(rgb.r,rgb.g,rgb.b)
  }
  if(shape.index)for(const i of shape.index.array)index.push(start+i)
  else for(let i=0;i<p.count;i++)index.push(start+i)
 }
 const pill=(c,x,y,z,w,h,d,...r)=>put(w>.113?sphere:bead,c,x,y,z,w,h,d,...r)
 const box=(...args)=>put(cube,...args)
 const gem=(...args)=>put(stone,...args)
 const loop=(c,x,y,z,r,...a)=>put(hoop,c,x,y,z,r,r,r,...a)
 const ring=(c,x,y,z,top,base,h,...r)=>{
  if(top===base)put(pipe,c,x,y,z,top,h,base,...r)
  else {
   // All radii come from the fixed wardrobe below, never player input.
   const key=[top,base,h].join('/')
   if(!tapers.has(key))tapers.set(key,new T.CylinderGeometry(top,base,h,14))
   put(tapers.get(key),c,x,y,z,1,1,1,...r)
  }
 }
 const rod=(c,a,b,r,sharp=false)=>{
  const axis=new T.Vector3(b[0]-a[0],b[1]-a[1],b[2]-a[2])
  const len=axis.length()
  put(sharp?tip:pipe,c,(a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2,r,len,r,
   new T.Quaternion().setFromUnitVectors(up,axis.normalize()))
 }
 const blossom=(x,y,z,c)=>{
  for(let i=0;i<5;i++){
   const a=i*PI*.4
   pill(c,x+sin(a)*.07,y+cos(a)*.07,z,.065,.08,.045,0,0,-a)
  }
  pill(gold,x,y,z+.035,.055,.055,.06)
 }
 draw({pill,box,gem,ring,rod,loop,blossom})
 const g=new T.BufferGeometry()
 for(const [key,data] of [['position',pos],['normal',normal],['color',color]])
  g.setAttribute(key,new T.Float32BufferAttribute(data,3))
 g.setIndex(index)
 return g
}

const skins=[0xffbd8d,0x9d5439,0xe29564,0x783e36,0xffcfaa,0xc67851]
const hair=[0x3b2339,0x73354c,0x402646,0xe8964c,0x945140,0xb94f37,0xf9e4bc]
const eyes=[jade,0x408ed6,0xaa572a,0xa377bf,0x71773b,0x445583]
// Skin, hair, iris, cut, height, breadth and signature headpiece.
const cast={
 mira:[0xb76d48,0xf2dbc1,jade,2,.95,1.05,'bonnet'],
 clove:[0x743f32,0x352034,0xb4d572,1,.98,1.08,'chef'],
 lark:[0xd38557,0x673454,0x9b73cd,3,1.06,.91,'crown'],
 rosie:[0xffc8a8,0xaf462e,leaf,4,.9,.96,'flower'],
 finch:[0x964f37,0xe4dece,0x57b1ff,1,1.02,.97,'tricorn'],
 pipkin:[0xf5dfb2,0xb45740,0x7f492f,0,.83,.95,'straw'],
 flint:[0x5b9087,0x2f2635,gold,0,1.09,1.23,'cap'],
 ivo:[0x473158,0xddabfe,0xbef7ff,0,1.07,1.03,'luna'],
 pearl:[0x278298,0x50c2cf,0xddf172,0,1.01,1,'tide'],
 sable:[0x814637,0x3f2a46,sea,4,1,.93,'diver'],
 ash:[0xe99861,0x8a3020,0xe7994e,2,.93,1,'cap'],
 warden:[0xbd7348,0x403340,steel,1,1.07,1.04,'sentry'],
 iona:[0xffc79b,0x9d4b33,jade,3,.98,.93,'clockmaker']
}
const tints=[0x6c3f59,0x316282,0x49407a,0xad4147,0x276766,0x6a3946,0x9d5734]
function specs(n,i){
 const k=n.index??i
 const [skin,mane,eye,cut,height,width,hat]=cast[n.id]||[
  skins[(k*5+1)%6],hair[(k*3+1)%7],eyes[(k+Math.floor(k/6))%6],Math.floor(k/2)%5,
  .9+.035*(k%6),.91+.04*(k%5),n.hat
 ]
 const coat=n.color||jade
 return {...n,k,hat,skin,mane,eye,cut,height,width,coat,accent:tints[(k*5+3)%7]}
}
function face({pill,box,rod,ring,gem,loop},n){
 const {id,k,skin,mane,cut}=n
 const hare=id==='pipkin',moth=id==='ivo',fish=id==='pearl',orc=id==='flint'
 const beard=orc||id==='finch'||id==='warden'||(n.ward&&k%5===1)
 pill(skin,0,0,0,.398,.367,.359)
 pill(skin,0,-.109,.013,.354,.256,.339)
 for(const s of sides){
  if(hare){
   const a=-s*(s>0?.28:.12)
   pill(mane,.188*s,.417,-.081,.114,.43,.087,0,0,a)
   pill(peach,.188*s,.417,-.045,.078,.393,.066,0,0,a)
   pill(linen,.078*s,-.106,.322,.116,.093,.069)
   box(linen,.027*s,-.204,.344,.049,.09,.034)
   for(let j=-1;j<2;j++)rod(ink,[s*.122,-.116,.38],[s*.415,-.122+j*.07,.302],.006)
  }else if(moth){
   rod(mane,[s*.102,.29,.112],[s*.35,.66,.057],.021)
   for(let j=0;j<5;j++)gem(j%2?linen:mane,s*(.196+j*.046),.418+.063*j,.086,.036,.117,.035,0,0,-s*.9)
   pill(ink,s*.159,.028,.293,.142,.162,.057,0,s*.39)
  }else if(fish){
   for(let j=0;j<4;j++){
    gem(j%2?sea:0x3796ce,s*(.423+.047*sin(j)),.182-.116*j,0,.254,.101,.045,0,-s*.28,s*(.71-j*.39))
    pill(sea,s*(.212+.051*j),-.145+j*.03,.274-.043*j,.019,.014,.023)
   }
   rod(linen,[s*.072,-.154,.35],[s*.081,-.21,.363],.023,true)
  }else{
   pill(skin,s*.377,-.037,0,.09,.116,.074)
   pill(0xb76154,s*.405,-.033,.047,.045,.068,.025)
   if(orc){
    rod(skin,[s*.28,-.053,0],[s*.62,.11,-.129],.144,true)
    rod(linen,[s*.336,.181,.082],[s*.622,.354,.108],.125)
    rod(linen,[s*.613,.34,.108],[s*.676,.676,.12],.126,true)
    ring(gold,s*.618,.367,.11,.136,.135,.052,0,0,-s*.16)
    rod(linen,[s*.139,-.223,.358],[s*.173,-.07,.401],.053,true)
   }
   if(id==='finch'||id==='lark'||n.ward&&k%4===2)loop(gold,s*.409,-.147,.039,.061)
   if(beard){
    for(let j=0;j<3;j++)
     pill(mane,s*(.057+.102*j),-.278+.051*j,.219-.027*j,.123,.17-.015*j,.117,0,0,-s*.22)
    pill(mane,s*.091,-.122,.355,.132,.043,.044,0,0,-s*.18)
   }else{
    pill(peach,s*.232,-.097,.273,.065,.033,.014,0,s*.62)
    if(id==='rosie'||id==='ash'||n.ward&&k%3===1)for(let j=0;j<3;j++)
     gem(0x924737,s*(.191+.03*j),-.084+.016*(j%2),.318-.019*j,.013,.013,.012)
   }
   if(cut===2||cut===4){
    for(let j=0;j<4;j++)pill(mane,s*(.327+.037*sin(j)),.086-j*.139,-.079+j*.041,.112-.008*j,.139,.127)
    ring(gold,s*.344,-.301,.037,.104,.096,.052)
    gem(cut===4?leaf:wine,s*.344,-.388,.042,.093,.153,.081)
   }
  }
  if(!moth) pill(orc?ink:mane,s*.144,.14,.329,.089,.02,.021,0,s*.38,s*(orc?.29:.12))
 }
 if(!hare&&!fish&&!moth){
  pill(mane,0,.079,-.064,.402,.348,.365)
  for(let j=-2;j<=2;j++){
   const d=Math.abs(j)
   pill(mane,j*.135,.264-.026*d,.245-.041*d,.109,.089+.018*d,.081,0,.21*j,.45*(cut%2?1:-1))
  }
  if(cut===1)for(const s of sides)for(let j=0;j<3;j++)pill(mane,.334*s,.029+.077*j,-.104,.112,.102,.144)
  if(cut===3)for(const s of sides)pill(mane,s*.317,.216,-.233,.21,.199,.191)
 }
 if(fish){
  const stem=[[0,.276,0],[-.041,.504,.046],[0,.643,.212],[.05,.577,.415],[.045,.483,.488]]
  for(let j=1;j<stem.length;j++)rod(jade,stem[j-1],stem[j],.027)
  ring(gold,.045,.48,.488,.04,.055,.049)
  pill(sea,.045,.407,.489,.083,.089,.081)
  pill(0xffffff,.018,.432,.555,.024,.025,.027)
 }
 if(id==='finch'){
  rod(ink,[-.34,.207,.194],[.27,-.07,.295],.02)
  pill(ink,.144,.026,.354,.114,.109,.043,0,.21,.139)
  gem(gold,.144,.027,.402,.029,.055,.019)
 }
 if(id==='mira'||id==='lark'||(n.ward&&k%7===2)){
  for(const s of sides)loop(gold,s*.147,.011,.386,.112)
  box(gold,0,.014,.39,.092,.017,.016)
 }
 if(hare)gem(wine,0,-.078,.388,.055,.04,.031)
 else if(!moth)pill(orc?0x86ac8d:skin,0,-.076,.34,.04,.033,.038)
 if(!beard)for(const s of sides){
  const point=t=>[s*.07*t,-.157+.024*t*t,.353-.006*t*t]
  for(let j=0;j<3;j++)rod(ink,point(j/3),point((j+1)/3),.009)
 }
}
function expression({pill},n){
 const big=n.id==='ivo'||n.id==='pearl'
 const r=big?1.34:1
 for(const s of sides){
  if(s===1&&n.id==='finch')continue
  const x=s*.146
  pill(ink,x,0,.328,r*.083,r*.097,.046,0,s*.32)
  pill(n.eye,x,-.003,.347,r*.069,r*.081,.038,0,s*.32)
  pill(ink,x,.005,.364,r*.048,r*.063,.026)
  pill(0xfffcf3,x-.018,.038,.388,.022,.024,.011)
  pill(0xc5f3ff,x+.02,-.033,.39,.01,.01,.009)
 }
}
function uniform({pill,ring,rod,box,gem},n){
 const {id,coat,accent,k}=n
 const apron=['mira','clove','flint','ash'].includes(id)||['Hammer','Sprout'].includes(n.symbol)
 const trim=id==='flint'?0x8b4832:apron?linen:id==='warden'||id==='finch'?tar:accent
 const skirt=id==='pearl'||id==='clove'||n.cut===3||id==='mira'||id==='ivo'||id==='rosie'
 ring(coat,0,.011,0,.249,.195,.352)
 ring(coat,0,-.238,0,.196,skirt?.372:.284,skirt?.353:.229)
 ring(gold,0,skirt?-.402:-.344,0,skirt?.365:.284,skirt?.38:.295,.029)
 ring(tar,0,-.121,0,.231,.24,.083)
 box(gold,0,-.122,.238,.109,.083,.024)
 box(ink,0,-.122,.257,.062,.042,.016)
 if(apron){
  box(trim,0,-.133,.269,.303,.418,.043,.229)
  box(coat,0,-.194,.314,.159,.103,.028,.229)
 }else{
  for(let j=0;j<3;j++)gem(gold,0,.081-.069*j,.232,.026,.031,.023)
 }
 for(const s of sides){
  rod(trim,[s*.224,.155,.07],[s*.062,.019,.221],.052)
  if(id==='ivo')for(let j=0;j<4;j++)pill(linen,s*(.063+.066*j),.152,.207-.035*j,.083,.092,.092)
  if(k%3===1||id==='warden')box(trim,s*.157,-.098,-.221,.285,.56,.053,.25,0,s*.127)
 }
 ring(trim,0,.18,0,.288,.294,.112)
 ring(gold,0,.143,0,.294,.299,.02)
 gem(gold,0,.141,.304,.073,.093,.047)
 gem(n.eye,0,.141,.335,.042,.061,.037)
 if(id==='pipkin')pill(linen,0,-.235,-.283,.111,.126,.123)
 if(id==='warden'||id==='finch'||n.symbol==='Shield'){
  // Braided epaulettes on the captain and the guard, with a crossed sash.
  for(const s of sides){
   pill(gold,s*.314,.18,0,.151,.067,.156)
   for(let j=0;j<4;j++)rod(gold,[s*(.258+.046*j),.177,.136],[s*(.26+.052*j),.067,.141],.014)
   for(let j=0;j<3;j++)gem(gold,s*.141,.082-j*.078,.203,.024,.029,.023)
  }
  box(id==='finch'?wine:steel,0,-.052,.246,.084,.567,.053,0,0,.71)
  if(id==='finch')box(wine,.219,-.26,.173,.093,.346,.038,.163,0,.241)
 }else if(id==='mira'||id==='clove'){
  for(const s of sides)for(let j=0;j<3;j++)gem(id==='mira'?wine:ink,s*.083,.015-j*.062,.273+j*.016,.014,.018,.013)
  if(id==='mira')for(let j=-2;j<=2;j++)gem(wine,.047*j,-.29,.333,.018,.028,.012)
 }else if(id==='lark'||id==='rosie'||n.symbol==='Shirt'){
  for(let j=-3;j<=3;j++){
   const t=j*PI/5
   gem(j%2?linen:gold,.346*sin(t),-.337,.346*cos(t),.039,j%2?.052:.081,.023,0,t)
  }
 }else if(id==='sable'||id==='iona'){
  for(const s of sides){
   ring(id==='sable'?0x965435:tar,.151*s,-.057,-.227,.112,.112,.526)
   ring(gold,.151*s,.17,-.227,.085,.106,.096)
   box(id==='sable'?0x965435:tar,s*.166,.017,.19,.076,.318,.037,0,0,-s*.22)
  }
  if(id==='iona')for(let j=0;j<8;j++){
   const t=j*PI/4
   box(gold,.191*sin(t),-.051+.191*cos(t),-.337,.057,.091,.058,0,0,-t)
  }
 }else if(id==='pearl'){
  for(const s of sides)for(let j=0;j<3;j++)
   gem(j===1?sea:jade,s*(.276+.035*j),-.253-j*.036,-.147,.077,.193,.058,0,0,s*.753)
 }else if(id==='ash'){
  for(let j=-2;j<=2;j++){
   ring(ink,j*.071,-.188,.34,.031,.032,.103)
   gem(gold,j*.071,-.117,.34,.031,.047,.03)
  }
 }
}
function wing({pill,gem},s){
 for(const h of [1,-1]){
  const tilt=s*(h===1?.52:-.68),scale=h===1?1:.78
  pill(ink,s*.414*scale,h*.177,0,.555*scale,.252*scale,.046,0,0,tilt)
  pill(h===1?0x986acc:0x368ea6,s*.436*scale,h*.196,.014,.477*scale,.228*scale,.043,0,0,tilt)
  for(const f of [-1,1]){
   pill(linen,s*.606*scale,h*.283,f*.04,.111,.126,.028)
   pill(ink,s*.61*scale,h*.283,f*.062,.093,.091,.026)
   gem(gold,s*.61*scale,h*.283,f*.084,.036,.076,.021)
   for(let j=0;j<4;j++)gem(sea,s*(.239+j*.075)*scale,h*(.16+.044*j),f*.062,.024,.04,.014)
  }
 }
}

// One bounded cache gives repeat visits to a busy square a warm start.
// Evict only sets that no live actor uses, including during a zone change.
const wardrobe=new Map()
function acquire(n,hat,tool){
 const key=n.id
 if(wardrobe.has(key)){
  const hit=wardrobe.get(key)
  hit.refs++
  wardrobe.delete(key);wardrobe.set(key,hit)
  return hit
 }
 const parts={
  body:sculpt(g=>uniform(g,n)),face:sculpt(g=>face(g,n)),eyes:sculpt(g=>expression(g,n)),
  hat:sculpt(g=>hat(g,n)),tool:sculpt(g=>tool(g,n)),
  boot:sculpt(({pill,ring,box})=>{
   ring(tar,0,-.166,0,.099,.087,.343)
   ring(ink,0,-.288,0,.106,.111,.223)
   ring(gold,0,-.215,0,.119,.117,.034)
   pill(ink,0,-.372,.052,.122,.101,.182)
   box(n.coat,0,-.333,.176,.128,.041,.041)
  }),
  arm:sculpt(({pill,ring,rod})=>{
   pill(n.accent,0,-.036,0,.119,.125,.127)
   rod(n.coat,[0,-.039,0],[0,-.301,.117],.105)
   ring(gold,0,-.229,.083,.117,.115,.034,-.365)
   pill(n.skin,0,-.314,.147,.099,.108,.102)
  })
 }
 if(n.id==='ivo')for(const s of sides)parts['wing'+s]=sculpt(g=>wing(g,s))
 const entry={parts,refs:1}
 wardrobe.set(key,entry)
 return entry
}
function release(entry){
 entry.refs--
 for(const [k,item] of wardrobe){
  if(wardrobe.size<=20)break
  if(item.refs)continue
  for(const g of Object.values(item.parts))g.dispose()
  wardrobe.delete(k)
 }
}
export function resident(n,i,reduceMotion,hat,tool){
 const spec=specs(n,i),entry=acquire(spec,hat,tool)
 const root=new T.Group(),base=new T.Group()
 root.name=n.name||n.id
 root.add(base)
 base.scale.set(spec.width*spec.height,spec.height,spec.height)
 function part(parent,name,x,y,z,r=1){
  const geometry=entry.parts[name]
  if(!geometry.index.count)return null
  const mesh=new T.Mesh(geometry,paint)
  mesh.name=n.id+' · '+name
  mesh.castShadow=mesh.receiveShadow=true
  mesh.position.set(x,y,z);mesh.scale.setScalar(r)
  parent.add(mesh)
  return mesh
 }
 const body=part(base,'body',0,.805,0)
 const head=part(body,'face',0,.55,0)
 const eyes=part(head,'eyes',0,.017,0)
 part(head,'hat',0,-.154,0,.62)
 const arms=sides.map(s=>part(body,'arm',s*.312,.116,0))
 const boots=sides.map(s=>part(base,'boot',s*.137,.473,0))
 const prop=part(arms[0],'tool',-.018,-.314,.157,.63)
 const wings=n.id==='ivo'?sides.map(s=>part(body,'wing'+s,s*.132,.091,-.226)):[]
 const {k}=spec
 let incline=0,greeting=0
 let t=k*1.791,age=0,action='idle',distance=Infinity,bearing=0,turn=0,disposed=false
 const u=root.userData
 u.watch=(p,a)=>{
  if(!p||a.moving||a.state||a.hp<=0){distance=Infinity;return}
  const x=p.x-a.x,z=p.z-a.z
  const d=Math.hypot(x,z)
  if(!reduceMotion&&distance>5.6&&d<=5.6)greeting=.9
  distance=d
  // Meet a rider's gaze above a pedestrian's. Turn the head first, then
  // the shoulders, with one small acknowledgement on entering earshot.
  incline=max(-.32,min(.22,Math.atan2(1.37*spec.height-(p.mount?2.36:1.5),max(.5,d))))
  bearing=Math.atan2(x,z)-(a.yaw||0)
 }
 u.play=next=>{if(next!==action){age=0;action=next}}
 u.update=dt=>{
  t+=dt;age+=dt
  const walking=action==='walk'||action==='run'
  const stride=walking?sin(t*7.4):0
  const wave=!reduceMotion&&distance>1.5&&distance<6&&sin(t*1.071)>.32&&!walking
  const bob=reduceMotion?0:sin(t*(1.79+.1*(k%5)))
  const down=action==='death'?min(1,age*3.4):0
  const strike=action==='attack'?sin(PI*min(1,age/.29)):0
  const hit=action==='hit'?sin(PI*min(1,age/.25)):0
  const look=distance<5.6&&distance>.03&&action==='idle'
  greeting=max(0,greeting-dt)
  const blend=1-Math.exp(-min(.125,dt)*8)
  // Follow the short arc even if the player crosses behind the speaker.
  const delta=(look?bearing:0)-turn
  const glance=Math.atan2(sin(delta),cos(delta))
  turn+=glance*blend
  base.rotation.set(-1.52*down-.26*hit+.19*strike,turn-.48*strike,0)
  base.position.y=.34*down
  body.position.y=.805+.012*bob+.027*Math.abs(stride)
  const nod=look?.16*sin(greeting*PI/.9)**2:0
  const pitch=.036*bob+(look?incline:0)+nod
  head.rotation.x+=(pitch-head.rotation.x)*blend
  head.rotation.y=glance*.18+.051*bob
  head.rotation.z=.043*bob+(look?.036*sin(k):0)
  eyes.position.x+=((look?max(-.016,min(.016,glance*.054)):0)-eyes.position.x)*blend
  body.rotation.y=.13*glance+.063*stride
  eyes.scale.y=reduceMotion?1:max(.033,min(1,Math.abs(t%4.27-2.4)/.111))
  for(let j=0;j<2;j++){
   const s=sides[j]
   boots[j].rotation.x=s*.445*stride
   boots[j].position.y=.473-.024*stride*stride+max(0,-s*stride)*.056
   arms[j].rotation.x=-s*stride*.25-(j===0?strike:.06)
   const tilt=j===1&&wave?1.88+.276*sin(t*12):s*(.165+.055*bob)
   arms[j].rotation.z+=(tilt-arms[j].rotation.z)*blend
   if(wings.length)wings[j].rotation.y=s*(.422+.256*bob)
  }
  if(prop)prop.rotation.set(.154+.064*bob,0,(n.id==='finch'?.529:.314)+.072*bob)
 }
 u.dispose=()=>{if(!disposed){disposed=true;release(entry)}}
 u.update(0)
 return root
}
