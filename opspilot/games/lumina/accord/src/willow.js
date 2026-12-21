// The guest receives public display IDs only. Kills, inventory, upgrade
// budgets, display eligibility and ownership stay on the authoritative sim.
import {guardianBook} from './guardian-book.js'
export const banners={
 lagoon:{name:'Saltwater jade',color:'#218688',edge:'#7deaec',cost:{}},
 heather:{name:'Cloud lavender',color:'#694394',edge:'#dbadff',cost:{cloudBloom:2,seaSilk:1}},
 sunrise:{name:'Kingfisher red',color:'#aa3553',edge:'#ffc070',cost:{Fireplum:2,prismglass:2}},
 deep:{name:'Midnight tide',color:'#284a92',edge:'#a9e9ff',cost:{seaSilk:3,tidePearl:2}},
 dawn:{name:'Lantern gold',color:'#c96926',edge:'#ffefaa',cost:{Sunmelon:2,prismglass:2,seaSilk:2,tidePearl:2}}
}
export const projects=[
 {id:'mirror',name:'Star mirror',icon:'Gem',cost:{ore:2,prismglass:2},detail:'Raise a brass star dial above the hearth.'},
 {id:'canopy',name:'Moon silk canopy',icon:'Moon',cost:{seaSilk:3,cloudBloom:2,bramble:3},detail:'String a silk valance and hanging lights between the rafters.'},
 {id:'pond',name:'Tidal pools',icon:'Fish',cost:{tidePearl:3,fish:4,timber:10},detail:'Build two pearl pools with leaping goldfish beside the lodge.'}
]
export const keepsakes={
 pine:{name:'Pine wren',icon:'Feather',clue:'Take wood from the timber grove three times.'},
 quarry:{name:'Amethyst moth',icon:'Gem',clue:'Salvage the quarry three times.'},
 grove:{name:'Cider finch',icon:'Grape',clue:'Pick fruit at the orchard three times.'},
 nets:{name:'Copper sailfish',icon:'Fish',clue:'Haul the nets three times.'}
}
export function initLodge(p){
 const a=p.settlement
 a.work??={}
 a.colors??={}
 a.finds??={}
 if(!Object.hasOwn(banners,a.banner)||!a.colors[a.banner])a.banner='lagoon'
 a.colors.lagoon=true
 a.closed=a.closed===true
}
export function lodgeView(owner){
 const a=owner.settlement
 const trophies=Object.keys(guardianBook).filter(kind=>owner.bosses?.[kind]>0)
 const gilded=trophies.filter(kind=>owner.inv['crest_'+kind]>0)
 const choice=trophies.includes(a.featured)?a.featured:trophies[0]||''
 return {banner:a.banner,work:projects.filter(k=>a.work[k.id]).map(k=>k.id),
  finds:Object.keys(keepsakes).filter(k=>a.finds[k]>=3),trophies,gilded,choice}
}
export function hallOptions(p,e,option,buy){
 const a=p.settlement,o=e.owner===p.id,h=e.lodge
 if(!h)return
 if(o){
  for(const v of projects){
   if(a.work[v.id])option('built:'+v.id,v.name+' · Installed',v.detail,true)
   else buy('work:'+v.id,'Build '+v.name,v.detail,v.cost,()=>{
    a.work[v.id]=true
    return v.name+' installed.'
   })
  }
  for(const [id,v] of Object.entries(banners)){
   const equip=()=>{a.colors[id]=true;a.banner=id;return v.name+' raised.'}
   if(a.colors[id])option('wear:'+id,v.name,id===a.banner?'Flying now':'Change your house colors',a.banner===id,equip)
   else buy('dye:'+id,'Weave '+v.name,'Permanent lodge colors',v.cost,equip)
  }
 }
 for(const [id,v] of Object.entries(keepsakes)){
  const found=h.finds.includes(id)
  if(!found&&!o)continue
  option('find:'+id,v.name,found?'On the mantel':(a.finds[id]||0)+'/3 · '+v.clue,true)
 }
 for(const kind of h.trophies){
  const spec=guardianBook[kind],featured=h.choice===kind
  option('honor:'+kind,(h.gilded.includes(kind)?'Gilded · ':'')+spec.trophy,
   (featured?'On the high plinth':o?'Feature above your hearth':spec.name)+' · '+spec.lore,
   !o||featured,()=>{a.featured=kind;return spec.trophy+' takes the high plinth.'})
 }
}
export function willowIcon(row){
 const [op,id]=row.item.split(':')
 const byId={pine:'Axe',quarry:'Pickaxe',grove:'Grape',nets:'Fish',cabin:'House',mill:'Wind',planter:'Sprout',vault:'Lock',
  tower:'Castle',foundry:'Flame',apiary:'Flower2',kitchen:'Utensils',glassworks:'Gem',loom:'Shirt',oyster:'Waves',conservatory:'Leaf'}
 const byOp={visit:'UsersRound',open:'DoorOpen',close:'Lock',honor:'Trophy',wear:'Flag',dye:'Flag',brew:'FlaskConical',
  plant:'Sprout',pick:'Wheat',water:'CloudRain',upgrade:'ArrowUp',rest:'Heart',meal:'Utensils',cook:'Utensils',reload:'Bomb',confirm:'X'}
 return byOp[op]||byId[id||row.id]||keepsakes[id]?.icon||projects.find(q=>q.id===id)?.icon||'Package'
}
