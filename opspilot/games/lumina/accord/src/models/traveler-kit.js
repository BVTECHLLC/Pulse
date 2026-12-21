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

export function travelKit(body,look,{job,gear,outfit,attire}){
 const rank=T.MathUtils.clamp(gear|0,0,3),festive=outfit==='winter'
 const weapon=armaments[job]||[3,1,4,5][look.job]||1
 const colors={'Storm ruby':'#ff6675','Prism heart':'#ee90ff','Dawn opal':'#ffdb69'}
 const crest=wears({attire},'arms')
 const glow=crest?.trim||(Object.hasOwn(colors,look.gem)?colors[look.gem]:jewels[rank])
 const tool=detail('Draw · '+weapon+' · '+glow,b=>{
  carry(b,weapon,[0,0,0],0,false)
  b.sphere(-.065,.06,.044,crest?.065:.044,glow)
  if(crest)for(let n=0;n<crest.line;n++)b.cone(0,.075*n,0,.083,.026,crest.trim,7,.082)
 })
 const guard=detail('Guard · '+rank,b=>{
  const rim=(i,r,h)=>[Math.cos(i*Math.PI/6)*r,Math.sin(i*Math.PI/6)*r,h]
  for(let i=0;i<12;i++){
   b.tri([0,0,.15],rim(i,.335,.023),rim(i+1,.335,.023),i%2?'#154664':'#22718b')
   b.quad(rim(i,.335,.023),rim(i+1,.335,.023),rim(i+1,.36,0),rim(i,.36,0),metal[rank])
   const r=i%3===0?.307:.104
   b.tri([0,0,.16],rim(i,r,.16),rim(i+1,(i+1)%3===0?.307:.104,.16),metal[rank])
  }
  b.sphere(0,0,.176,.065,jewels[rank])
 })
 body.add(tool,guard)
 tool.visible=guard.visible=false
 let armor
 if(rank||festive){
  armor=detail('Regalia · '+rank+' · '+festive,b=>{
   if(festive){
    b.cone(0,1.157,0,.325,.117,'#bc2344',16,.285)
    for(let i=0;i<16;i++)b.sphere(.294*Math.cos(i*Math.PI/8),1.156,.294*Math.sin(i*Math.PI/8),.063,'#fff1d2',3,6)
    b.box(.125,.845,.247,.112,.32,.042,'#bc2344')
    b.box(.125,.861,.247,.115,.041,.044,'#ffebbf')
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
