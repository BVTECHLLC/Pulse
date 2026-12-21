// One shared, temporary raid per world. The peaceful version of town and
// everyone's personal plots and friendships are always available in Explore.
import {houses} from './map.js'
import {npcList} from './town.js'

export const harborDuration=20*60
export const raiding=p=>p.zone==='harbor'&&p.mode==='fight'&&!!p.harborFight&&!p.duel&&!p.travel
const watch={ivo:'wisp',lark:'wisp',clove:'sapper',pearl:'sapper',finch:'archer'}
const warn=(w,p,msg)=>w.events.push({type:'notice',to:p.id,msg})

export function enterHarborBattle(w,p,ctx,spawn){
 if(p.zone!=='harbor'||p.duel||p.travel)return
 if(p.mode!=='fight'){delete p.harborFight;return}
 if(!w.harborBattle){
  const villagers=npcList(ctx)
  const start=w.enemies.length
  spawn(w,'harbor',[
   ...villagers.map(n=>[watch[n.id]||'brawler',n.x,n.z,0,null,n.name]),
   ...houses.map(h=>['brawler',h.x,h.z,0,null,h.name])
  ])
  const guard=w.enemies.slice(start)
  for(const [i,m] of guard.entries()){
   if(i<villagers.length){
    const n=villagers[i]
    m.id=m.villager=n.id
    m.yaw=n.yaw
    m.rest=1.2
   }else{
    const h=houses[i-villagers.length]
    m.id='facade-'+h.id
    m.structure=h.id
    m.kind='building'
    m.hitAt=-10
    m.radius=Math.min(h.w,h.d)*.5
    m.hp=m.maxHp=h.id==='manor'||h.id==='forge'?160:112
   }
  }
  w.harborBattle={guard,left:harborDuration}
 }
 p.harborFight=true
 warn(w,p,'Harbor raid · Target villagers or buildings. Explore to stand down.')
}

export function harborView(w,p){
 if(!raiding(p)||!w.harborBattle)return {}
 const {guard,left}=w.harborBattle
 let ruins=0,down=0
 for(const m of guard)if(!m.hp){if(m.structure)ruins++;else down++}
 return {harborBattle:{left:Math.ceil(left),ruins,down}}
}

export function advanceHarbor(w,dt){
 const raid=w.harborBattle
 if(!raid||(raid.left-=dt)>1e-6)return
 delete w.harborBattle
 for(const list of ['enemies','shots','hazards'])w[list]=w[list].filter(m=>m.zone!=='harbor')
 for(const p of w.players){
  if(raiding(p)){
   Object.assign(p,{mode:'farm',target:null,order:[],attack:0,roll:0,block:false,vx:0,vz:0,alert:0})
   if(p.hp>0)p.hp=p.maxHp
   w.events.push({type:'quest',zone:'harbor',to:p.id,x:p.x,z:p.z,who:p.id})
   warn(w,p,'The bells ring. Lumina Harbor is rebuilt and everyone forgives you!')
  }
  delete p.harborFight
 }
}

// A collapsed building cannot attack or fly backwards. Never count residents
// as monster kills, mutate quest state, or apply damage to a bystander.
export function harborFallen(w,m,ctx){
 if(m.structure)ctx.emit({type:'explosion',kind:'wall',zone:'harbor',battle:true,x:m.x,z:m.z,r:5.4})
 for(const q of w.players){
  if(!raiding(q))continue
  if(q.target===m.id)q.target=null
  if(m.hits[q.id]==null||ctx.time-m.hits[q.id]>12)continue
  q.inv.crystal=Math.max(q.inv.crystal||0,Math.min(1e9,(q.inv.crystal||0)+(m.structure?4:2)))
  q.xp+=m.structure?10:5
  warn(w,q,m.name+(m.structure?' collapsed · +4 crystals':' stands down · +2 crystals'))
 }
 m.hits={}
}
