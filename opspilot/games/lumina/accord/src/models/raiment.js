import {wears,gearSlots} from '../merchandise.js'

// Stitch the outfit into each original pose. The mantle follows the stride,
// the pauldrons follow the shoulders and the hands still grip the class prop.
// Every stitched vertex rides in the existing body draw call.
export function stitch(b,p,scale,phase,walking,seated){
 if(!p.attire)return
 const first=b.data.length
 const {sin,cos}=Math,t=phase,y=walking?.045*(1+cos(2*t)):.013*sin(t)
 const coat=wears(p,'cloth'),plate=wears(p,'plate'),sash=wears(p,'colors')
 if(coat){
  const hem=(u,v,layer=0)=>{
   const length=seated?.39:.70+.06*coat.line
   const drape=.042*Math.cos(u*12)+.054*sin(phase-3*v+u)
   return [u*(.25+v*.19)+.034*sin(t)*v,1.247+y-v*length+.11*v*u*u,
    -.26-.19*Math.sin(v*2.5)-v*(walking?.32:.18)+drape*v-layer]
  }
  for(let j=0;j<10;j++){
   const a=-1+j*.2,d=a+.2
   for(const [v,w] of [[0,.22],[.22,.48],[.48,.73],[.73,.90],[.90,.95],[.95,1]]){
    b.quad(hem(a,v),hem(d,v),hem(d,w),hem(a,w),v===.90||j===0||j===9?coat.trim:coat.base)
   }
  }
  for(let k=0;k<coat.line;k++){
   const level=.35+.14*k
   b.quad(hem(-.21,level,.065),hem(0,level-.087,.065),hem(.21,level,.065),hem(0,level+.087,.065),coat.trim)
  }
  b.cone(0,y+1.155,0,.31,.10,coat.base,14,.277)
  b.cone(0,y+1.235,0,.295,.032,coat.trim,14,.262)
 }
 if(plate){
  for(const side of [-1,1]){
   const x=.31*side
   b.cone(x,1.045+y,0,.199,.125,plate.base,10,.181)
   b.cone(x,1.17+y,0,.193,.047,plate.trim,10,.187)
   b.cone(x,1.217+y,0,.187,.087,plate.base,10,.079)
   for(let i=0;i<plate.line;i++)b.cone((.324+.064*i)*side,1.218+y,-.026,.048,.152-i*.017,plate.trim,5,.002)
  }
  b.cone(0,.942+y,0,.223,.209,plate.base,12,.276)
  b.cone(0,.931+y,0,.226,.036,plate.trim,12,.238)
  b.tri([-.19,y+1.15,.203],[0,y+.963,.26],[.19,y+1.15,.203],plate.trim)
 }
 if(sash){
  b.cone(0,.816+y,0,.269,.085,sash.base,16,.254)
  b.cone(0,.883+y,0,.262,.026,sash.trim,16,.259)
  for(const side of [-1,1]){
   const point=(v,k)=>[.215+v*(.10+.064*side)+k*.043,y+.89-v*(.33+side*.071),.189+v*(.045*sin(phase)+.069)]
   for(let i=0;i<4;i++)b.quad(point(i/4,1),point(i/4,-1),point((i+1)/4,-1),point((i+1)/4,1),i===2?sash.trim:sash.base)
  }
 }
 for(const [slot,x,h,z,r] of [['gems',0,1.084,.30,.077],['angler',.261,1.141,.209,.056],['arms',-.288,1.128,.202,.065]]){
  const item=wears(p,slot)
  if(!item)continue
  b.sphere(x,y+h,z,r,item.base,3,7)
  b.sphere(x,y+h,z+r*.58,r*.72,item.trim,3,7)
 }
 for(let i=first;i<b.data.length;i+=9)for(let k=0;k<3;k++)b.data[i+k]*=scale[k]
}

// The solo GLB rig shares the same pieces, attached in chest-bone space.
// A cache entry is bounded to one SKU rather than a complete combination.
export function soloOutfit(actor,p,mount){
 if(!p.attire)return
 for(const slot of gearSlots){
  const q=wears(p,slot)
  if(!q)continue
  const {base,trim}=q
  mount(actor,'chest','atelier-'+q.id,({box,ring,pill,gem})=>{
   if(slot==='cloth'){
    ring(base,0,.074,0,.512,.474,.20)
    for(const sign of [-1,1]){
     box(base,.185*sign,-.37,-.47,.39,1.08,.045,.23,0,.14*sign)
     box(trim,.273*sign,-.86,-.592,.388,.067,.061,.23,0,.14*sign)
    }
    gem(trim,0,-.29,-.545,.132,.189,.048)
   }else if(slot==='plate'){
    for(const side of [-1,1]){
     pill(base,side*.427,.10,0,.258,.241,.302)
     pill(trim,side*.431,.152,0,.26,.139,.298)
     for(let i=0;i<q.line;i++)gem(trim,side*(.44+.076*i),.31-i*.026,0,.064,.18,.056,0,0,-side*.4)
    }
    ring(base,0,-.043,0,.419,.398,.268)
    ring(trim,0,-.134,0,.424,.429,.054)
   }else if(slot==='colors'){
    ring(base,0,-.216,0,.44,.45,.147)
    ring(trim,0,-.242,0,.447,.457,.029)
    box(base,.31,-.441,.334,.132,.57,.063,.12,0,.19)
   }else{
    const x=slot==='arms'?-.417:slot==='angler'?.417:0,z=x?.308:.475
    gem(base,x,.05,z,.137,.164,.078)
    gem(trim,x,.05,z+.067,.089,.116,.053)
   }
  })
 }
}
