// All details use the roster's +Z-forward coordinate system. Keep accessory
// meshes independent of the animated workwear so a stance never swaps bodies.
import * as T from 'three'
import {builder} from '../../../vale/geometry.js'
import {wears} from '../merchandise.js'
import {carry} from '../../../vale/wardrobe.js'

const armaments={Knight:1,Mage:3,Ranger:5,Barbarian:2,Rogue:4,Rogue_Hooded:6}
const metal=['#6cced9','#ca8050','#b4e4ff','#ffbe50']
const jewels=['#57f0e1','#fc6166','#50c8ff','#d39fff']
const models=new Map()
const material=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.43,metalness:.19})
function detail(key,build){
 if(!models.has(key)){
  const b=builder(),g=new T.BufferGeometry()
  build(b)
  const n=b.data.length/9,color=new T.Color()
  const positions=new Float32Array(n*3),colors=new Float32Array(n*3)
  for(let i=0,j=0;i<b.data.length;i+=9,j+=3){
   positions[j]=b.data[i];positions[j+1]=b.data[i+1];positions[j+2]=b.data[i+2]
   color.setRGB(b.data[i+6],b.data[i+7],b.data[i+8],T.SRGBColorSpace).toArray(colors,j)
  }
  g.setAttribute('position',new T.BufferAttribute(positions,3))
  g.setAttribute('color',new T.BufferAttribute(colors,3))
  g.computeVertexNormals()
  models.set(key,g)
 }
 const mesh=new T.Mesh(models.get(key),material)
 mesh.name=key;mesh.castShadow=true
 return mesh
}

// A blue-steel fuller down both faces of the blade, twisted brass
// quillons, a leather-wrapped grip and an inset in the player's colors.
function sabre(b,glow){
 const point=(h,w=0,d=0)=>[-.398*h+.917*w,.917*h+.398*w,d+.075*h]
 const metal='#c48c45',sun='#ffe1a1',edge='#effdff',ink='#16263e'
 const strip=(x,y,r,s,base)=>{
  for(let i=0;i<10;i++){
   const p=(h,r,j)=>point(h,r*Math.cos(Math.PI*j/5),r*Math.sin(Math.PI*j/5))
   b.quad(p(x,r,i),p(y,s,i),p(y,s,i+1),p(x,r,i+1),base)
  }
 }
 strip(-.169,.153,.034,.036,'#784027')
 for(let j=0;j<5;j++)strip(.052*j-.139,.052*j-.126,.037,.037,metal)
 strip(-.199,-.148,.025,.046,metal)
 b.sphere(...point(-.187),.05,sun,4,8)
 b.sphere(...point(-.187,0,.026),.038,glow,4,8)
 for(const k of [-1,1]){
  const p=(h,w,d)=>point(h,w*k,d)
  const shape=[[.087,0],[.132,.123],[.108,.211],[.152,.193],[.204,.126],[.211,.05]]
  for(const side of [-1,1]){
   const hub=p(.15,.069,.047*side)
   for(let i=0;i<shape.length;i++){
    const a=shape[i],c=shape[(i+1)%shape.length]
    b.tri(p(...a,0),p(...c,0),hub,i%2?metal:sun)
   }
   b.tri(p(.203,0,.034*side),p(.204,.054,0),p(.963,0,0),k===side?'#7dabc2':'#c7f6ff')
   b.tri(p(.203,.054,0),p(.205,.071,0),p(.963,0,0),edge)
   b.tri(p(.195,0,.04*side),p(.206,.024,.024*side),p(.693,0,.014*side),ink)
   b.tri(p(.198,0,.044*side),p(.213,.009,.038*side),p(.636,0,.02*side),glow)
  }
 }
 b.sphere(...point(.154),.072,metal,5,12)
 b.sphere(...point(.154,0,.044),.052,glow,5,12)
 b.sphere(...point(.166,-.009,.084),.014,sun,4,6)
}

// Compass rose mounted on a domed navy buckler.
function mariner(b,rank){
 const rim=(i,r,h)=>[Math.cos(i*Math.PI/16)*r,Math.sin(i*Math.PI/16)*r,h]
 const sky=metal[rank],bronze='#945534',gold='#ecb760',ivory='#fff0b2'
 const bands=[[.262,-.05],[.282,-.018,bronze],[.28,.02,gold],[.263,.044,ivory],[.238,.042,bronze],
  [.224,.061,gold],[.174,.084,'#15516a'],[.162,.09,sky],[.149,.093,'#153953'],[0,.118,'#172944']]
 for(let i=0;i<32;i++){
  for(let j=1;j<bands.length;j++){
   const [r,h,c]=bands[j],[s,v]=bands[j-1]
   if(r)b.quad(rim(i,s,v),rim(i+1,s,v),rim(i+1,r,h),rim(i,r,h),c)
   else b.tri(rim(i,s,v),rim(i+1,s,v),[0,0,h],c)
  }
  b.tri([0,0,-.048],rim(i,.262,-.05),rim(i+1,.262,-.05),'#182137')
  if(i%4===2)b.sphere(...rim(i,.249,.047),.014,ivory,4,6)
  if(i%4===0){
   const tip=rim(i,i%8===0?.236:.155,i%8===0?.067:.113)
   for(const k of [-1,1])b.tri([0,0,.16],rim(i+2*k,.078,.121),tip,k>0?gold:ivory)
  }
 }
 b.sphere(0,0,.143,.06,bronze,5,10)
 b.sphere(0,0,.162,.049,jewels[rank],5,10)
 b.sphere(-.012,.019,.201,.011,ivory,4,6)
}

// The staff's two tapered arcs enclose a suspended, double-terminated
// crystal. Its highlight changes from silver to aquamarine as it turns.
function oracle(b,glow){
 const p=(x,y,z=0)=>[x-.098*y,y,z]
 const top=.819
 const brass='#db9c55',light='#fff1ba',blue='#1f3c59'
 const shaft=(y1,y2,r,R,c)=>{
  const ring=(y,width,i)=>p(width*Math.cos(i*Math.PI/5),y,width*Math.sin(i*Math.PI/5))
  for(let j=0;j<10;j++)b.quad(ring(y1,r,j),ring(y2,R,j),ring(y2,R,j+1),ring(y1,r,j+1),c)
 }
 shaft(-.814,.566,.021,.035,blue)
 shaft(-.837,-.686,.005,.037,brass)
 shaft(-.721,-.699,.038,.038,light)
 shaft(.47,.62,.032,.073,brass)
 shaft(.513,.538,.06,.06,light)
 shaft(.55,.624,.064,.072,blue)
 shaft(.618,.633,.078,.095,light)
 b.sphere(...p(0,.614,.064),.04,glow,5,9)
 for(const k of [-1,1]){
  const arc=(j,w,d=0)=>{
   const a=j*.26-.02,r=.191+w*(.086-.0068*j)
   return p(k*r*Math.sin(a),top-r*Math.cos(a),d)
  }
  // Two bands of beaten metal meet along a raised, polished spine.
  for(let i=0;i<11;i++){
   for(const d of [-1,1]){
    const ridge=j=>arc(j,.57,d*(.037-.003*j))
    b.quad(arc(i,0),arc(i+1,0),ridge(i+1),ridge(i),light)
    b.quad(arc(i,1),arc(i+1,1),ridge(i+1),ridge(i),brass)
   }
   if(i===5||i===8)b.sphere(...arc(i,.54,.024),.022,glow,4,7)
  }
  b.sphere(...arc(11,.5),.021,light,4,7)
  const pendant=arc(6,1)
  for(let j=1;j<=4;j++)b.sphere(pendant[0]+.026*k,pendant[1]-.038*j,0,j===4?.029:.009,j===4?glow:brass,4,6)
 }
 const crown=p(0,top+.166),bottom=p(0,top-.163)
 const point=j=>p(.098*Math.cos(j*Math.PI/4),top,.098*Math.sin(j*Math.PI/4))
 for(let j=0;j<8;j++){
  b.tri(point(j),point(j+1),crown,j%4===1?'#d2faff':glow)
  b.tri(point(j),point(j+1),bottom,j%2?glow:'#397ab4')
 }
 b.sphere(...p(-.031,top+.042,.063),.015,'#eaffff',4,6)
}

function bow(b,glow){
 const p=(a,z=0,q=0)=>[-Math.sin(2.08*Math.abs(a))*.129+.231*a*a+q,.805*a,z]
 const brass='#edb665',wood='#6f3b2d',enamel='#186362'
 for(const k of [-1,1]){
  const point=(i,j)=>{
   const a=i/13
   const r=.056-.039*a+.019*Math.sin(a*9)
   return p(a*k,r*Math.sin(j*Math.PI/4),r*Math.cos(j*Math.PI/4))
  }
  for(let i=0;i<13;i++)for(let j=0;j<8;j++){
   b.quad(point(i,j),point(i+1,j),point(i+1,j+1),point(i,j+1),i%4===2?brass:i<5?wood:enamel)
  }
  b.sphere(...p(k),.039,brass,4,8)
  b.sphere(...p(k*.335,.067),.042,brass,4,8)
  b.sphere(...p(k*.335,.094),.029,glow,4,8)
  const root=p(.338*k),wing=p(.611*k,0,-.164)
  b.tri(root,p(.481*k),wing,brass)
  b.tri(root,p(.496*k,.036,-.084),wing,'#f7e5a9')
 }
 b.quad(p(-1),p(1),p(1,0,.008),p(-1,0,.008),'#ffeac8')
}

export function travelKit(body,look,{job,gear,outfit,attire,zone}){
 const rank=T.MathUtils.clamp(gear|0,0,3),festive=outfit==='winter'
 const weapon=armaments[job]||[3,1,4,5][look.job]||1
 const colors={'Storm ruby':'#ff6675','Prism heart':'#ee90ff','Dawn opal':'#ffdb69'}
 const crest=wears({attire},'arms')
 const glow=crest?.trim||(Object.hasOwn(colors,look.gem)?colors[look.gem]:jewels[rank])
 const tool=detail('Draw · '+weapon+' · '+glow,b=>{
  if(weapon===1)sabre(b,glow)
  else if(weapon===3)oracle(b,glow)
  else if(weapon===5)bow(b,glow)
  else if(weapon===4||weapon===6){
   const start=b.data.length
   sabre(b,glow)
   for(let i=start;i<b.data.length;i+=9){
    if(weapon===4){b.data[i]*=.83;b.data[i+1]*=.59}
    else{b.data[i]*=1.18;b.data[i+1]*=1.17}
   }
  }else{
   carry(b,weapon,[0,0,0],0,false)
   b.sphere(-.065,.06,.044,crest?.065:.044,glow)
  }
  if(crest)for(let n=0;n<crest.line;n++)b.cone(0,.075*n,0,.083,.026,crest.trim,7,.082)
 })
 const guard=detail('Guard · '+rank,b=>mariner(b,rank))
 body.add(tool,guard)
 tool.visible=guard.visible=false
 let armor
 const sea=zone==='sea'
 if(rank||festive||sea){
  armor=detail('Regalia · '+rank+' · '+festive+' · '+sea,b=>{
   if(festive){
    b.cone(0,1.157,0,.325,.117,'#1e5287',16,.285)
    for(let i=0;i<16;i++)b.sphere(.294*Math.cos(i*Math.PI/8),1.156,.294*Math.sin(i*Math.PI/8),.063,'#fff1d2',3,6)
    b.box(.125,.845,.247,.112,.32,.042,'#1e5287')
    b.box(.125,.861,.247,.115,.041,.044,'#ffebbf')
    b.box(.125,.797,.247,.115,.028,.044,'#69e6e9')
    for(let i=0;i<6;i++){
     const x=.126*Math.sin(i*Math.PI/3),y=.126*Math.cos(i*Math.PI/3)
     b.tri([-.091,1.124,.288],[-.091+x,1.124+y,.344],[-.091-y*.32,1.124+x*.32,.309],'#ffcf76')
    }
    b.sphere(-.091,1.124,.341,.048,'#7bf2ff',4,8)
   }
   if(sea){
    // A navy capelet and brass pin. Keep the long tails off the avatar's tail.
    const cut=(s,u,v)=>[s*(.019+u*.239+v*.101),1.23-.416*v+.11*u*v,
     -.279-.166*v-.036*Math.sin(u*6)-.023*Math.sin(v*7)]
    for(const side of [-1,1]){
     for(let i=0;i<6;i++)for(let j=0;j<6;j++){
      const pt=(a,d)=>cut(side,a/6,d/6)
      b.quad(pt(i,j),pt(i+1,j),pt(i+1,j+1),pt(i,j+1),
       i===5||j===5?'#edba68':j===4?'#59d7df':i===0?'#295585':'#153763')
     }
     b.sphere(.272*side,1.207,.096,.066,'#ffc771',4,7)
     b.sphere(.282*side,1.217,.139,.046,'#83f7ff',3,6)
    }
    b.sphere(0,1.136,-.37,.066,'#f7c462',4,8)
    b.sphere(0,1.136,-.412,.046,'#84eaff',4,7)
   }
   if(rank){
    for(const k of [-1,1]){
     b.cone(.279*k,1.082,0,.15,.12,'#1c355a',10,.127)
     b.cone(.279*k,1.152,0,.156,.077,metal[rank],10,.111)
     for(let i=0;i<rank;i++)b.cone((.30+.046*i)*k,1.2-i*.028,0,.04,.105,metal[rank],5,.004)
     b.sphere(.286*k,1.162,.143,.036,jewels[rank],3,7)
    }
    b.cone(0,.87,0,.234,.057,metal[rank],14,.236)
    b.sphere(0,.9,.24,.048,jewels[rank])
   }
  })
  body.add(armor)
 }
 return {tool,guard,armor,weapon}
}
