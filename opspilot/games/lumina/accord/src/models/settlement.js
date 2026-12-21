import {buildLodge,glassworks,loom,oyster,conservatory} from './willow.js'
import {workspace} from './compiler.js'
import {styles,cottage,mill,sails,beacon,windowbox} from './honeybell/harbor.js'
import {lantern} from './honeybell/village.js'
import {settlementPlots} from '../map.js'

const brass='#f0bc57',wood='#763e38',oak='#ae6943',stone='#5a6174',jade='#299383',cream='#fff1ca',lit=[1.5,1.01,.44]
const yellow=[1.5,.75,.3]
function rack(f,level){
 for(const side of [-1,1]){
   f.box(1.89*side,.15,0,.15,.22,3.7,wood)
   f.box(0,.15,1.85*side,3.86,.23,.15,oak)
 }
 for(let j=0;j<level;j++)f.jewel((j-(level-1)*.5)*.31,.28,1.95,.108,.25,lit)
 if(level>=2)for(const x of [-1.83,1.83]){
   f.box(x,.2,1.78,.13,1.25,.13,wood)
   lantern(f,x,1.67,1.78,1.25)
 }
 if(level===3){
   for(const x of [-1.75,1.75]){
     f.spire(x,.08,-1.75,.07,4.5,brass,.04)
     f.jewel(x,4.6,-1.75,.13,.4,lit)
     f.tri([x,4.39,-1.75],[x,3.61,-1.75],[x-.85,4,-1.7],jade)
   }
 }
}
function garden(f,level){
  for(let j=-1;j<=1;j++){
    const z=j*.97
    f.box(0,.23,z,3.41,.25,.87,oak)
    f.box(0,.46,z,3.32,.055,.76,'#4a3236')
    for(let k=-2;k<=2;k++)f.jewel(k*.6,.5,z,.28,.12,'#634138')
  }
  for(const x of [-1.57,1.57])f.box(x,.37,-1.39,.1,2.2,.1,wood)
  for(let i=0;i<5;i++)f.box(0,1.35+i*.28,-1.39,3.33,.08,.11,i===4?brass:oak)
  for(const x of [-1.4,-.7,0,.7,1.4])f.box(x,1.2,-1.4,.05,1.32,.07,oak)
  if(level>=2)for(let i=-4;i<=4;i++)f.jewel(i*.33,2.49+Math.cos(i*2)*.06,-1.28,.145,.27,i%2?jade:'#a1df5c')
}
function forge(f){
  f.box(0,.25,0,3.41,.42,3.08,stone)
  for(let i=-1;i<=1;i++){
    const y=i===0?3.83:2.75,x=i*.96
    f.spire(x,.63,-.72,.54,y,'#78434a',.35,8)
    for(const h of [.97,y,y+.36])f.spire(x,h,-.72,.46,.16,brass,.46,8)
    f.spire(x,y+.57,-.72,.34,.08,yellow,.34,8)
  }
  f.box(0,.58,.22,2.55,1.58,1.86,'#737186')
  f.box(0,.58,1.16,1.84,1.09,.1,wood)
  f.box(0,.68,1.22,1.55,.82,.06,yellow)
  for(let i=-2;i<=2;i++)f.box(i*.29,.68,1.27,.065,.85,.09,stone)
  for(let j=0;j<3;j++)f.box(0,1.85+j*.23,.2,2.9-j*.48,.23,1.99-j*.16,j%2?oak:stone)
}
function vault(f){
 f.spire(0,.17,0,1.88,.3,stone,1.8,8)
 f.spire(0,.44,0,1.65,1.79,'#495375',1.65,8)
 for(const y of [.55,1.66,2.13])f.spire(0,y,0,1.75,.13,brass,1.75,8)
 f.spire(0,2.25,0,1.8,.71,'#25395c',.91,8)
 f.spire(0,2.95,0,.96,.19,brass,.94,8)
 f.jewel(0,3.59,0,.43,1.14,[.39,1.26,1.59])
 f.ring(0,1.38,1.71,.84,.89,brass)
 f.ring(0,1.38,1.74,.68,.72,stone)
 for(let i=0;i<8;i++){
  const t=i*Math.PI/4
  f.rod([0,1.38,1.79],[Math.sin(t)*.53,1.38+Math.cos(t)*.53,1.79],.043,brass)
 }
 f.jewel(0,1.38,1.8,.24,.54,lit)
}
function hives(f,rng){
 for(let i=-1;i<=1;i++){
   const g=f.at(i*1.1,i===0?-.7:.44,i*.2)
   for(const x of [-.28,.28])g.box(x,.15,0,.18,.48,.51,wood)
   for(let j=0;j<4;j++)g.box(0,.51+j*.29,0,.91,.275,.91,j%2?cream:brass)
   g.box(0,.72,.48,.31,.1,.18,wood)
   g.spire(0,1.65,0,.82,.52,jade,.18,4)
   g.jewel(0,2.2,0,.106,.3,brass)
 }
 for(let j=-1;j<=1;j++)windowbox(f,j*1.11,.34,1.41,1.04,rng)
}
function create(loc,b){
 const w=workspace('lot'+loc.id)
 const {part,rng}=w
 const add=(name,fn,size=1,h=0,z=0)=>part(name,loc.x,loc.z+z,fn,size,size,size,h)
 const level=b.level, c=styles[(loc.id+level)%4]
 add('Village plinth',f=>rack(f,level))
 if(b.kind==='cabin')add('Cedar cabin',f=>cottage(f,3.15,'home',c,rng),.695,.19)
 if(b.kind==='kitchen')add('Kitchen',f=>cottage(f,3.15,'cafe',styles[1],rng),.65,.2)
 if(b.kind==='tower')add('Watchtower',f=>beacon(f,true,c),.63+.036*level,.24)
 if(b.kind==='vault')add('Vault',vault)
 if(b.kind==='foundry')add('Foundry',forge)
 if(b.kind==='apiary')add('Apiary',f=>hives(f,rng))
 if(b.kind==='glassworks')add('Glassblowing kiln',glassworks)
 if(b.kind==='loom')add('Spindrift loom',loom)
 if(b.kind==='oyster')add('Pearl nursery',oyster)
 if(b.kind==='conservatory')add('Mist greenhouse',conservatory)
 if(b.kind==='mill'){
   const scale=.55+level*.035
   add('Windmill',f=>mill(f,c),scale,.22)
   const rotor=add('Sails',f=>sails(f,c),scale,.22+5.72*scale,2.78*scale)
   w.anim.push(t=>{rotor.rotation.z=-t*.52})
 }
 if(b.kind==='planter'){
   add('Seed beds',f=>garden(f,level))
   if(b.crop){
    const tint={Fireplum:'#ef5b40',Moonpea:'#9a86f9',Sunmelon:'#fbd557',cloudBloom:'#ca9ef4'}[b.crop]
    const plants=add('Fruit',f=>{
      for(let x=-2;x<=2;x++)for(let z=-1;z<=1;z++){
        const g=f.at(x*.6,z*.97,rng()*2)
        const h=.61+rng()*.25
        g.spire(0,0,0,.032,h,jade,.01)
        for(const d of [-1,1])g.jewel(.132*d,h*.58,0,.14,.24,d<0?'#58b068':'#83cc58')
        g.jewel(0,h,0,.211,.46,tint,8)
      }
    },1,.51)
    w.scene.userData.grow=age=>{
      plants.scale.y=.15+.85*Math.min(1,age/({Fireplum:50,Moonpea:80,Sunmelon:120,cloudBloom:95}[b.crop]||50))
    }
   }
 }
 return w.finalize()
}
function remove(root){
 root.removeFromParent()
 const materials=new Set()
 root.traverse(o=>{if(o.isMesh){o.geometry.dispose();materials.add(o.material)}})
 for(const m of materials)m.dispose()
}
export class SettlementLayer{
 constructor(parent,reduceMotion=false){this.parent=parent;this.reduceMotion=reduceMotion;this.objects=new Map()}
 update(s,dt){
   const p=s.self, lots=s.estate?.lots||p.settlement?.lots
   if(!lots)return
   const lodge=s.estate?.lodge
   if(lodge){
     const key=JSON.stringify(lodge)
     let group=this.objects.get('lodge')
     if(group?.name!==key){
       if(group)remove(group)
       group=buildLodge(lodge)
       group.name=key
       this.parent.add(group)
       this.objects.set('lodge',group)
     }
     group.userData.update(this.reduceMotion?1.2:s.time,dt,p)
   }
   for(const loc of settlementPlots){
     const b=lots[loc.id],key=b?[b.kind,b.level,b.crop].join('/'):''
     let group=this.objects.get(loc.id)
     if(group&&group.name!==key){
       remove(group);this.objects.delete(loc.id);group=null
     }
     if(!b)continue
     if(!group){
       group=create(loc,b);group.name=key;this.parent.add(group);this.objects.set(loc.id,group)
     }
     group.userData.update(this.reduceMotion?1.2:s.time,dt,p)
     group.userData.grow?.(b.age)
   }
 }
 dispose(){for(const node of this.objects.values())remove(node);this.objects.clear()}
}
