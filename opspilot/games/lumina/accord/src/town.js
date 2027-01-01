import {caseFile,testimonyLine,recordTestimony} from './glass-lane.js'
import {initHomestead,designs,supplies,growGarden,masteryTier,plotSeconds,plotStage} from './homestead.js'
import {landFish} from './angling.js'
// Honeybell and the Accord use one inventory. All mutations run in the same
// simulation in solo play or on the host. Only the host supplies time and XP.
import {plots,npcHomes,houses,sites,dock,entrance,exit,zones} from './map.js'
import villagers from './data/lore/villagers.json' with {type:'json'}
import crops from './data/lore/crops.json' with {type:'json'}
import quests from './data/lore/quests.json' with {type:'json'}
import lore from './data/lore/accord.json' with {type:'json'}
import {itemRules} from './data/lore/templates.js'
export {produceIcon} from './data/lore/produce.js'
export {crops,quests,lore,villagers}

const own=(obj,id)=>typeof id==='string' && Object.hasOwn(obj,id)
const keys=Object.keys, entries=Object.entries
const {min,max,ceil,floor,cos,PI}=Math
const seasons=['Spring','Summer','Autumn','Winter']
const rare={
  sunflower:'colossus',orchid:'wyvern',starfruit:'breaker',snowdrop:'yule'
}
import {outports} from './outer-isles.js'
import {guardianRelics as expeditions,relicDrop} from './relics.js'
const champions={
  ...Object.fromEntries(Object.values(expeditions).map(d=>[d.boss,d.name])),
  colossus:'Vaultheart',wyvern:'Cinderwing',breaker:'Riftbreaker',yule:'Briarhart'
}
import {guardianBook} from './guardian-book.js'
export const wards={
  ...Object.fromEntries(Object.values(outports).map(d=>[d.boss,d.drops])),
  briar:{crystal:24,shard:1,honey:2,scale:3,potion:1},
  admiral:{crystal:36,shard:2,bomb:3,ore:3},
  oracle:{crystal:44,shard:3,pearl:2,essence:4},
  colossus:{crystal:32,shard:2,sunflowerSeed:2,ironSeal:1},
  wyvern:{crystal:38,shard:2,orchidSeed:2,feather:1},
  breaker:{crystal:42,shard:2,starfruitSeed:2,crownstone:1},
  yule:{crystal:30,shard:2,snowdropSeed:2,gift:2}
}
const drops={
  ray:{crystal:7,fish:2,essence:1},
  brawler:{ore:1,crystal:5},archer:{essence:1,crystal:6},
  sapper:{bomb:1,crystal:5},wolf:{scale:1,crystal:5},wisp:{essence:2,crystal:5},...wards
}
const forage={
  wild:{bramble:2,essence:1},fir:{fir:2},ore:{ore:2,crystal:3},orchard:{apple:2,honey:1}
}
export const items={}
for(const [id,name,sell] of [
  ...Object.values(expeditions).map(e=>[e.relic,e.title,0]),
  ...entries(guardianBook).map(([kind,s])=>['crest_'+kind,s.rare+' · crest',0]),
  ['raidDust','Raid dust',0],
  ...entries(supplies).map(([key,s])=>[key,s.name,0]),
  ...entries(designs).map(([key,s])=>['stored_'+key,s.name+' · stored',0]),
  ['deckMortar','Brass deck mortar',0],['broadside','Thunder broadside',0],
  ['tideCog','Tide cog',0],['starLens','Starfall lens',0],
  ['crystal','Lumen crystal',0],['fish','River fish',3],['ore','Gold ore',5],
  ['essence','Wild essence',4],['scale','Briar scale',8],['pearl','Moon pearl',22],
  ['shard','Crown shard',24],['potion','Healing tonic',0],['bomb','Fire flask',0],
  ['ironSeal','Marshal’s seal',0],['feather','Prism feather',0],['crownstone','Riftstone',0],
  ['gift','Snowbell parcel',0],['fir','Silver fir tip',11],['apple','Blush apple',7],
  ['honey','Wild honey',10],['bramble','Bramble berries',4]
])items[id]={id,name,sell}
for(const [id,c] of entries(crops)){
  c.seed=id+'Seed'
  c.duration=12*c.days
  items[id]={id,name:c.name,sell:c.sell}
  items[c.seed]={id:c.seed,name:c.name+' seed',sell:0}
}
const decor=['lantern','chimes','sprig','garland']
const meal='Eat immediately for +25% damage'
export const recipes=[
  {id:'potion',name:'Healing tonic',cost:{turnip:1,bramble:1},detail:'Restore '+itemRules.potion.strength+' HP on use.'},
  {id:'bomb',name:'Fire flask',cost:{fir:1,ore:1,turnip:1},detail:'Throw to ignite nearby powder stores.'},
  {id:'soup',name:'Lighthouse chowder',cost:{fish:1,turnip:1},buff:60,detail:meal+' for 60s.'},
  {id:'jam',name:'Blush preserve',cost:{apple:1,bramble:1},buff:35,detail:meal+' for 35s.'},
  {id:'skewer',name:'Dockside skewer',cost:{fish:1,tomato:1},buff:90,detail:meal+' for 90s.'},
  {id:'tea',name:'Winter tea',cost:{berry:1,honey:1},buff:120,detail:meal+' for 120s.'},
  {id:'copper',name:'Copper binding',cost:{carrot:1,ore:2,crystal:10},gear:1},
  {id:'lunar',name:'Moonseal binding',cost:{ore:3,pearl:1,carrot:1,crystal:2*itemRules.sword.basePrice},gear:2},
  {id:'crown',name:'Crownfire binding',cost:{ore:5,essence:3,shard:2,crystal:5*itemRules.sword.basePrice},gear:3},
  {id:'lantern',name:'Moth lantern',cost:{fir:1,bramble:1,crystal:3}},
  {id:'chimes',name:'Porch chimes',cost:{ore:2,pearl:1,crystal:5}},
  {id:'sprig',name:'Winter wreath',cost:{snowdrop:1,fir:1,gift:1}},
  {id:'garland',name:'Moonlight garland',cost:{sunflower:1,orchid:1,shard:1}},
  {id:'winter',name:'Winter regalia',cost:{gift:1,shard:1},detail:'Unlock a festive outfit.'},
  {id:'canal',name:'Fund irrigation',cost:{ironSeal:1,ore:2,shard:1,crystal:12},town:1,detail:'One extra crop per harvest.'},
  {id:'orchard',name:'Rebuild the orchard',cost:{crownstone:1,apple:2,shard:2,crystal:20},town:2,detail:'Gather an extra item at each site.'},
  {id:'pier',name:'Extend the pier',cost:{feather:1,fish:3,fir:2,shard:2,crystal:30},town:3,detail:'Double your catch.'}
]
for(const r of recipes){
  items[r.id]??={id:r.id,name:r.name,sell:0}
  r.detail??=r.gear?'Permanent +'+r.gear*itemRules.sword.bonus+' total weapon damage.':'Furnish Honeybell Cottage.'
}
// Compound recipes use the same resource ledger as base recipes. Keep the
// original quest recipe list stable so old progression never needs a migration.
const additions=[
  {id:'sunResin',name:'Sun resin',cost:{fir:1,essence:1},detail:'Seal a medicine roll or bind a bundle of fire flasks.'},
  {id:'tideCord',name:'Tide cord',cost:{timber:2,bramble:1},detail:'Lash a dock together or wrap provisions for Willowstead.'},
  {id:'mistGlass',name:'Mist glass',cost:{ore:1,essence:2},detail:'A hollow lens for making prism glass or a starfire brazier.'},
  {id:'fieldRoll',name:'Herbalist’s roll',cost:{sunResin:1,turnip:2,honey:1},result:'potion',yield:3,detail:'Pack three individual healing tonics.'},
  {id:'fireRack',name:'Ember rack',cost:{sunResin:1,ore:2,pepper:1},result:'bomb',yield:3,detail:'Fill three fire flasks for your next expedition.'},
  {id:'rations',name:'Orchard parcel',cost:{tideCord:1,apple:1,fish:1},result:'meals',yield:2,detail:'Take two trail meals to the Willowstead board.'},
  {id:'glasswork',name:'Prism casting',cost:{mistGlass:1,crystal:4},result:'prismglass',yield:2,detail:'Cast two panes for the lodge at Willowstead.'},
  {id:'landing',name:'Ropewalk landing',cost:{tideCord:1,fir:2,fish:1},result:'stored_dock',detail:'Place your fishing dock at the harbor workshop.'},
  {id:'starfire',name:'Bottled starlight',cost:{mistGlass:1,ore:1,bramble:1},result:'stored_brazier',detail:'Place a starfire brazier on a harbor workshop pad.'}
]
for(const r of additions)if(!r.result)items[r.id]={id:r.id,name:r.name,sell:0}
export const workshop=[...recipes,...additions]
export const repeatable=r=>!(r.gear||r.town||r.buff||decor.includes(r.id)||r.id==='winter')
export const craftSerial=p=>p.forgeSerial??0
export function orderFor(p,r,amount=1){
  const result=r.result||r.id,units=(r.yield||1)*amount
  const cost=Object.fromEntries(entries(r.cost).map(([k,n])=>[k,n*amount]))
  const owned=r.gear?r.gear<=p.gear:r.town?r.town<=p.town:!r.buff&&!repeatable(r)&&p.inv[result]>0
  const lock=owned?'Complete':r.gear>p.gear+1?'Fit the previous binding first':
    r.town>p.town+1?'Complete the previous project first':
    r.buff&&p.buff>=240?'Meal bonus is full':
    repeatable(r)&&(p.inv[result]||0)>1e9-units?'Pack full':''
  return {result,units,cost,owned,lock,ready:!lock&&enough(p,cost),token:'make:'+r.id+':'+amount+':'+craftSerial(p)}
}
function make(p,r,n){
  const {cost,lock,ready,result,units}=orderFor(p,r,n)
  if(!ready)return lock||'Gather '+label(cost)+'.'
  change(p,cost,-1)
  if(r.gear)p.gear=r.gear
  else if(r.town)p.town=r.town
  else if(r.buff)p.buff=min(240,p.buff+r.buff)
  else{
    change(p,{[result]:units})
    if(r.id==='winter')p.outfit='winter'
  }
  p.skills[r.buff?'cooking':'crafting']+=n
  p.xp+=4*n
  progress(p,'craft',r.id,n)
  p.forgeSerial=craftSerial(p)+1
  return r.buff?r.name+' · +25% damage for '+ceil(p.buff)+'s':
    repeatable(r)?'+'+units+' × '+itemName(result)+' · +'+4*n+' XP':r.name+' complete'
}
export const itemName=id=>own(items,id)?items[id].name:String(id??'')
const label=cost=>entries(cost).map(([id,n])=>n+' × '+itemName(id)).join(' · ')
const enough=(p,cost)=>entries(cost).every(([id,n])=>(p.inv[id]||0)>=n)
function change(p,bag,sign=1){
  for(const [id,n] of entries(bag))p.inv[id]=min(max(1e9,p.inv[id]||0),(p.inv[id]||0)+n*sign)
}
const emptyPlot=()=>({crop:'',age:0,duration:0,days:0,water:false,ready:false,color:'#6d422c'})
const fresh={turnipSeed:5,carrotSeed:3,tomatoSeed:1,radishSeed:2,lettuceSeed:2,cornSeed:1}
const villagersById=keys(villagers)
const emptyBonds=()=>Object.fromEntries(villagersById.map(id=>[id,0]))
export function initTown(p){
  p.inv??={crystal:20,potion:3,bomb:2}
  p.xp??=0
  p.bosses??={}
  // Older saves tracked enemy kills before a separate trophy list existed.
  // Read only verified boss names and never reissue a historical reward.
  for(const kind of keys(wards)){
    const n=p.counts?.['kill:'+kind]
    if(Number.isSafeInteger(n)&&n>(p.bosses[kind]||0))p.bosses[kind]=n
  }
  p.gear??=0
  if(!p.plots){
    p.plots=plots.map(emptyPlot)
    for(const [key,n] of entries(fresh))p.inv[key]??=n
  }
  p.bonds??=emptyBonds()
  p.seed??='turnip'
  p.town??=0
  p.buff??=0
  p.decor??=''
  p.outfit??=''
  p.lines??={}
  p.answers??={}
  p.claims??={}
  p.counts??={}
  // Imported equipment can never be re-bought. Count its original crafting
  // requirements so returning characters can still finish the guild errands.
  for(const r of recipes){
    if((r.gear&&r.gear<=p.gear)||(r.town&&r.town<=p.town)||(decor.includes(r.id)&&p.inv[r.id]))
      p.counts['craft:'+r.id]??=1
  }
  p.nodeTimers??={}
  p.fishing??=null
  p.skills??={gardening:0,foraging:0,fishing:0,cooking:0,crafting:0}
  initHomestead(p)
  return p
}

// Counters are monotonically increasing. Crafting, selling or giving away an
// item can never erase a previous discovery or earn the same reward twice.
export function progress(p,type,item,count=1,deferTreasure=false){
  if(!Number.isSafeInteger(count)||count<1)return ''
  const event=type+':'+item
  p.counts[event]=min(1e9,(p.counts[event]||0)+count)
  const total=type+':*'
  if(event!==total)p.counts[total]=min(1e9,(p.counts[total]||0)+count)
  if(type!=='kill'||!own(drops,item))return ''
  p.catalog['enemy:'+item]=true
  if(item==='ray')p.catalog['creature:ray']=true
  if(p.inv.roseheart&&p.hp>0)p.hp=min(p.maxHp,p.hp+4)
  if(p.inv.ivoryChime&&p.counts['kill:*']%8===0)change(p,{potion:1})
  if(p.inv.fuse&&p.counts['kill:*']%4===0)change(p,{bomb:1})
  if(own(wards,item)){
    p.bosses[item]=(p.bosses[item]||0)+1
    p.lastBoss=item
    if(deferTreasure)return ''
  }
  return grantTreasure(p,item,p.bosses[item])
}
// Only the host calls this after consuming a personal chest. The original
// victory number is retained even if several chests are opened out of order.
export function grantTreasure(p,item,ordinal){
  if(!own(drops,item))return ''
  const loot=drops[item]
  change(p,loot)
  const found=own(wards,item)?relicDrop(p,item,Math.random,ordinal):''
  return (found?found+' · ':'')+'+'+label(loot)
}
function rain(ctx){return /rain|snow|storm|sleet/i.test(ctx.weather||'')}
function season(ctx){return floor((ctx.time||0)/420)%4}
function water(p,bed){
  bed.water=true
  progress(p,'water',bed.crop)
}
export function tickTown(p,dt,ctx){
  if(p.buff>0)p.buff=max(0,p.buff-dt)
  for(const id of keys(p.nodeTimers)){
    if((p.nodeTimers[id]-=dt)<=0)delete p.nodeTimers[id]
  }
  if(p.fishing&&(ctx.time>p.fishing.end||p.fishing.end>ctx.time+10||(p.zone!=='harbor'&&p.zone!=='sea')||p.room||p.travel))p.fishing=null
  p.sonar=max(0,p.sonar-dt)
  p.charmTime=max(0,p.charmTime-dt)
  growGarden(p,dt,rain(ctx),water)
}

// Every route follows a short walk along a clear path near a workplace. The
// same clock drives both movement and dialogue, including the overnight shift.
const walks={
  mira:[1.5,0],pipkin:[0,2],clove:[-1.6,.5],flint:[1,.3],lark:[2,.5],
  finch:[1,1.4],rosie:[2,0],pearl:[0,2],ivo:[1.7,0]
}
export function npcList(ctx={}){
  const t=ctx.time||0, hour=ctx.hour??10
  return villagersById.map((id,i)=>{
    const {x,z}=npcHomes[id], [dx,dz]=walks[id], v=villagers[id]
    const watches=id==='pearl'||id==='ivo'
    const onDuty=watches?(hour<8||hour>=16):(hour>=6&&hour<21)
    // Each shift eases in at the hour. Roaming never snaps across the path
    // when a villager lifts a lantern or closes a stall for the night.
    const since=watches?(hour+8)%24:(hour+18)%24
    const end=watches?16:15
    const duty=max(0,min(1,since*4,(end-since)*4))
    const leg=6.2+(i%4)*.55
    const phase=(t+i*3.7)%(2*leg)
    const dir=phase<leg?1:-1
    const fraction=min(1,(phase%leg)/3.75)
    const offset=-.87*dir*duty*cos(fraction*PI)
    const moving=duty>.06&&fraction>.04&&fraction<.96
    return {id,name:v.name,role:v.role,hat:v.hat,color:v.color,faction:v.faction,
      x:x+dx*offset,z:z+dz*offset,yaw:moving?Math.atan2(dx*dir,dz*dir):0,
      moving,shift:onDuty?(watches?'Night watch':'Working'):'Off duty'}
  })
}
const factionOf=id=>lore.factions.find(f=>f.id===id)
const goalMet=(p,q)=>q.steps.every(step=>(p.counts[step.event]||0)>=step.goal)
export function journal(p){
  return quests.map(q=>{
    const done=!!p.claims[q.id], ready=!done&&goalMet(p,q)
    const steps=q.steps.map(({label,event,goal})=>({label,n:min(goal,p.counts[event]||0),goal}))
    const name=villagers[q.npc].name
    steps.push({label:'Speak with '+name,n:+done,goal:1})
    return {id:q.id,title:q.title,npc:q.npc,faction:factionOf(q.faction).name,
      story:q.story,steps,done,active:!done,ready,reward:label(q.reward),
      detail:done?q.finish:steps.find(s=>s.n<s.goal).label}
  })
}
const conversationKey=(p,ctx)=>[p.mode,p.lastBoss,ctx.weather,ctx.hour<6||ctx.hour>=19].join('/')
export function dialogue(p,id,ctx={},topic){
  // Keep a response visible long enough to read. Switching stance, weather or
  // returning with a trophy must immediately select the contextual greeting.
  if(!topic)topic=p.voice?.id===id&&p.voice.context===conversationKey(p,ctx)
    && p.voice.until>ctx.time && p.voice.until<=ctx.time+45?p.lines[id]:'greet' 
  if(!own(villagers,id))return ''
  const v=villagers[id], hour=ctx.hour??10
  if(topic==='glass')return testimonyLine(p,id)
  if(topic==='decision')return v.decision.question
  if(topic==='answer'&&own(p.answers,id))return v.decision.answers[p.answers[id]].reply
  if(topic==='story')return v.tales[min(3,p.bonds[id]||0)]
  if(topic==='advice')return v.tip
  if(topic==='guild')return factionOf(v.faction).detail
  if(topic==='accord')return lore.history[(p.counts['story:'+id]||0)%lore.history.length]
  if(topic==='boss'&&p.lastBoss)return lore.bosses[p.lastBoss]
  if(topic==='gift')return itemName(v.gift)+' for me? I’ll remember this.'
  if(topic.startsWith('quest:')){
    const q=quests.find(q=>q.id===topic.slice(6)&&q.npc===id)
    if(q)return p.claims[q.id]?q.finish:q.story
  }
  const context=p.mode==='fight'?v.fight:rain(ctx)?v.weather:hour<6||hour>=19?v.night:v.greeting
  return context+(p.lastBoss?' '+lore.bosses[p.lastBoss]:'')
}

// Build choices and their effects together. Only a matching, enabled response
// from the newly computed menu can mutate the world. Clients never supply cost.
function choices(p,{action,id},ctx={}){
  const rows=[]
  const offer=(item,label,detail,disabled,run)=>rows.push({action,id,item,label,detail,disabled:!!disabled,run})
  const gain=(skill,xp=2)=>{p.skills[skill]+=1;p.xp+=xp}
  const t=ctx.time||0
  if(action==='talk'&&own(villagers,id)){
    const v=villagers[id], bond=p.bonds[id]||0
    const open=quests.filter(q=>q.npc===id&&!p.claims[q.id])
    const reply=topic=>{
      p.lines[id]=topic
      p.voice={id,context:conversationKey(p,ctx),until:t+45}
      return dialogue(p,id,ctx,topic)
    }
    const file=caseFile(p,id)
    offer('glass',file?.ready?'File evidence · +24 crystals and 30 XP':file?.title||'What happened on Glass Lane?',file?.next||'Hear a witness',false,()=>{
      recordTestimony(p,id)
      return reply('glass')
    })
    for(const q of open.filter(q=>goalMet(p,q))){
      offer('quest:'+q.id,'Complete · '+q.title,label(q.reward),false,()=>{
        p.claims[q.id]=true
        p.bonds[id]=min(5,bond+1)
        p.xp+=15
        change(p,q.reward)
        progress(p,'quest',q.id)
        reply('quest:'+q.id)
        return q.title+' · +'+label(q.reward)
      })
    }
    // The response is part of the saved character. A reopened conversation
    // remembers the choice and cannot pay out the alternative gift.
    if(p.lines[id]==='decision'&&!own(p.answers,id)){
      for(const [index,answer] of v.decision.answers.entries()){
        offer('answer:'+index,answer.text,'Receive '+itemName(answer.gift),false,()=>{
          p.answers[id]=index
          p.bonds[id]=min(5,bond+1)
          change(p,{[answer.gift]:1})
          return reply('answer')
        })
      }
    }else if(own(p.answers,id)){
      const answer=v.decision.answers[p.answers[id]]
      offer('remember','Remember our plan?',answer.text,false,()=>reply('answer'))
    }else offer('decision','What’s on your mind?',v.decision.question,false,()=>reply('decision'))
    offer('greet','How are you?',v.role+' · '+bond+'/5 hearts',false,()=>{
      if(!p.counts['talk:'+id])p.bonds[id]=min(5,bond+1)
      progress(p,'talk',id)
      return reply('greet')
    })
    offer('advice','Any advice?',v.role+' tips',false,()=>reply('advice'))
    offer('story','Tell me about yourself','Friendship opens new stories',false,()=>reply('story'))
    offer('gift','Give '+itemName(v.gift),'You have '+(p.inv[v.gift]||0),!p.inv[v.gift],()=>{
      p.bonds[id]=min(5,bond+1)
      p.inv[v.gift]--
      progress(p,'gift',id)
      return reply('gift')
    })
    for(const q of open.filter(q=>!goalMet(p,q))){
      const step=q.steps.find(s=>(p.counts[s.event]||0)<s.goal)
      offer('quest:'+q.id,q.title,step.label,false,()=>reply('quest:'+q.id))
    }
    offer('guild','Who do you work with?',factionOf(v.faction).name,false,()=>reply('guild'))
    offer('accord','Tell me about the Accord','Hear the next chapter',false,()=>{
      if(p.lines[id]==='accord')progress(p,'story',id)
      return reply('accord')
    })
    if(p.lastBoss)offer('boss','Any news from the ferry?',champions[p.lastBoss],false,()=>reply('boss'))
  }
  if(action==='plot'||action==='seed'){
    const bed=Number.isInteger(id)&&id>=0&&id<p.plots.length?p.plots[id]:null
    if(action==='plot'&&!bed)return rows
    if(action==='seed'||!bed.crop){
      const sorted=keys(crops).sort((a,b)=>Number(b===p.seed)-Number(a===p.seed))
      for(const crop of sorted){
        const c=crops[crop], n=p.inv[c.seed]||0
        if(!n)continue
        offer(crop,(action==='seed'?'Select ':'Plant ')+c.name,n+' seeds · '+plotSeconds(p,{...c,crop,age:0})+'s · '+seasons[c.season]+' bonus',false,()=>{
          p.seed=crop
          if(action==='seed')return c.name+' selected'
          p.inv[c.seed]--
          Object.assign(bed,emptyPlot(),{crop,duration:c.duration,days:c.days,color:c.color})
          progress(p,'plant',crop)
          return c.name+' planted · Water for faster growth'
        })
      }
      if(!rows.length)offer('empty','Out of seeds','Get a free turnip seed at market',true)
    }else{
      const crop=bed.crop, c=crops[crop]
      if(bed.ready){
        const n=1+Number(p.town>=1)+Number(season(ctx)===c.season)+Number(p.skills.gardening>=30)+Number(masteryTier(p,crop)>=2)
        offer('harvest','Harvest '+c.name,'Pick '+n,false,()=>{
          change(p,{[crop]:n})
          gain('gardening',3)
          progress(p,'harvest',crop,n)
          p.mastery[crop]=max(p.mastery[crop]||0,p.counts['harvest:'+crop])
          Object.assign(bed,emptyPlot())
          return '+'+n+' '+c.name
        })
      }else{
        const seconds=plotSeconds(p,bed)
        offer('water',(bed.water?plotStage(bed)+' · ':'Water ')+c.name,seconds+'s to harvest'+(bed.water?'':' · Speed up growth'),bed.water,()=>{
          water(p,bed)
          return c.name+' watered'
        })
      }
    }
  }
  if(action==='gather'&&id==='well'){
    const dry=p.plots.filter(b=>b.crop&&!b.ready&&!b.water)
    offer('gather','Water all beds',dry.length?dry.length+' growing beds':'No dry crops',!dry.length,()=>{
      for(const b of dry)water(p,b)
      progress(p,'gather',id)
      return 'Watered '+dry.length+' beds'
    })
  }
  if(action==='gather'&&own(forage,id)){
    const loot={...forage[id]}, wait=ceil(p.nodeTimers[id]||0)
    if(p.town>=2)loot[keys(loot)[0]]++
    if(masteryTier(p,id)>=2)loot[keys(loot)[0]]++
    offer('gather','Gather '+itemName(keys(loot)[0]),wait?'Replenishes in '+wait+'s':label(loot),wait,()=>{
      change(p,loot)
      p.nodeTimers[id]=masteryTier(p,id)>=1?9:12
      gain('foraging')
      progress(p,'gather',id)
      p.mastery[id]=p.counts['gather:'+id]
      return '+'+label(loot)
    })
  }
  if(action==='fish'&&id==='pond'){
    if(!p.fishing||p.fishing.end<t){
      offer('cast','Cast line','Wait for the float to dip, then reel.',false,()=>{
        const bite=t+1.5+((p.skills.fishing*7)%13)/8
        p.fishing={start:t,bite,end:bite+4}
        return 'Line cast · Reel in '+ceil(bite-t)+'s'
      })
    }else{
      const wait=ceil(p.fishing.bite-t), left=ceil(p.fishing.end-t)
      offer('reel',wait>0?'Wait for a bite':'Reel now',wait>0?wait+'s to bite':left+'s left',wait>0,()=>{
        const loot={fish:p.town>=3?2:1},line=p.fishing
        gain('fishing',4)
        if(p.skills.fishing%4===0)loot.pearl=1
        change(p,loot)
        p.fishing=null
        progress(p,'fish','fish',loot.fish)
        return (p.zone==='harbor'?landFish(p,line,ctx,9).notice+' · ':'')+'+'+label(loot)
      })
    }
  }
  if(action==='craft'){
    for(const r of workshop){
      const {cost,owned,lock,ready}=orderFor(p,r)
      if(!owned)offer(r.id,r.name,(lock||r.detail)+' · '+label(cost),!ready,()=>make(p,r,1))
    }
  }
  if(action==='market'){
    for(const [key,n] of entries(p.inv)){
      if(n<=0||!items[key]?.sell)continue
      const value=items[key].sell
      offer('sell:'+key,'Sell '+itemName(key),'+'+value+' crystals · '+n+' held',false,()=>{
        p.inv[key]--
        change(p,{crystal:value})
        progress(p,'sell',key)
        return '+'+value+' Lumen crystals'
      })
    }
    for(const [key,c] of entries(crops)){
      const boss=rare[key], locked=boss&&!p.bosses[boss]
      const price=key==='turnip'&&!p.inv.turnipSeed?0:ceil(c.buy*(p.bonds.pipkin>=4 ? .9 : 1))
      offer('seed:'+key,c.name+' seed',locked?'Defeat '+champions[boss]:(price?price+' crystals':'Free refill')+' · '+plotSeconds(p,{...c,crop:key,age:0})+'s · '+(p.inv[c.seed]||0)+' held',locked||p.inv.crystal<price,()=>{
        change(p,{crystal:-price,[c.seed]:1})
        progress(p,'buy',key)
        p.seed=key
        return '+'+c.name+' seed'
      })
    }
    for(const [key,price] of [['potion',12],['bomb',itemRules.bomb.basePrice],['fish',8],['ore',12],['pearl',65],['essence',14]]){
      offer('buy:'+key,'Buy '+itemName(key),price+' crystals',p.inv.crystal<price,()=>{
        change(p,{crystal:-price,[key]:1})
        progress(p,'buy',key)
        return '+'+itemName(key)
      })
    }
  }
  if(action==='decorate'){
    for(const key of decor){
      const owned=!!p.inv[key], here=p.decor===key
      offer(key,itemName(key),here?'On display':owned?'Display at home':'Craft to unlock',!owned||here,()=>{
        p.decor=key
        progress(p,'decorate',key)
        return itemName(key)+' on display'
      })
    }
    if(p.decor)offer('remove','Store decoration','Return to the cottage chest',false,()=>{
      p.decor=''
      return 'Decoration stored'
    })
    if(p.inv.winter)offer('outfit',p.outfit?'Remove winter regalia':'Wear winter regalia','Frostpine keepsake',false,()=>{
      p.outfit=p.outfit?'':'winter'
      return p.outfit?'Winter regalia equipped':'Regalia stored'
    })
  }
  return rows
}

export function townOptions(p,msg,ctx){
  return choices(p,msg,ctx).map(({run,...row})=>row)
}
export function townAct(p,msg,ctx){
  // A batch is one transaction. Rebuild costs here, reject stale receipts and
  // never accept a quantity for permanent upgrades or immediate-use meals.
  if(msg.action==='craft'&&typeof msg.item==='string'&&msg.item.startsWith('make:')){
    const [,id,amount]=msg.item.split(':'),n=Number(amount)
    const r=workshop.find(q=>q.id===id)
    if(!r||!Number.isInteger(n)||n<1||n>(repeatable(r)?5:1))return 'Invalid workshop order.'
    if(msg.item!==orderFor(p,r,n).token)return 'Order changed. Check your pack.'
    return make(p,r,n)
  }
  const row=choices(p,msg,ctx).find(option=>option.item===msg.item)
  if(!row)return 'That action is no longer available.'
  if(row.disabled)return row.detail
  return row.run()
}

// Resolve the next useful waypoint against current holdings, crop growth and
// scene. The client can draw a marker without giving movement any authority.
const foeRoutes={
  brawler:'ember',archer:'ember',sapper:'ember',colossus:'ember',
  wyvern:'caldera',breaker:'caldera',wolf:'frost',wisp:'frost',yule:'frost'
}
const trophySources={shard:'colossus',ironSeal:'colossus',feather:'wyvern',crownstone:'breaker',gift:'yule'}
export function questTarget(p,qid,ctx={}){
  const q=qid?quests.find(q=>q.id===qid):quests.find(q=>!p.claims[q.id])
  if(!q||p.claims[q.id])return null
  const step=q.steps.find(s=>(p.counts[s.event]||0)<s.goal)
  const [task,key]=step?step.event.split(':'):['talk',q.npc]
  const zone=p.zone||'harbor'
  function point(coords,action,id,label,range,item){
    return {x:coords.x,z:coords.z,action,id,name:label,label,range,zone,item}
  }
  const leave=()=>point(exit,'exit','out','Leave house',1.95)
  function voyage(to){
    if(!own(zones,zone))return leave()
    if(zone===to)to=zone==='harbor'?'ember':'harbor'
    return point(dock,'ferry','dock','Sail to '+zones[to].name,3.3,to)
  }
  function enter(id,inside,item,label){
    if(zone===id&&inside)return point({x:0,z:-.8},inside,'inside',label,3,item)
    if(zone!=='harbor')return voyage('harbor')
    const h=houses.find(h=>h.id===id)
    return point(entrance(h),'enter',id,'Enter '+h.name,2.25)
  }
  function gather(id){
    if(zone!=='harbor')return voyage('harbor')
    const s=sites.find(s=>s.id===id)
    return point(s,id==='pond'?'fish':'gather',id,s.name,2.4)
  }
  function talk(id){
    if(zone!=='harbor')return voyage('harbor')
    const person=npcList(ctx).find(v=>v.id===id)
    return point(person,'talk',id,'Speak with '+person.name,2.9,task==='gift'?'gift':'quest:'+q.id)
  }
  function hunt(kind){
    const target=kind==='explode'?'ember':foeRoutes[kind]
    if(zone!==target)return voyage(target)
    const actors=(kind==='explode'?ctx.props:ctx.enemies)||[]
    const active=actors.filter(a=>a.hp>0&&(kind==='explode'||a.kind===kind)&&a.zone===zone)
    const dist=a=>Math.hypot(p.x-a.x,p.z-a.z)
    const nearest=active.sort((a,b)=>dist(a)-dist(b))[0]
    if(nearest)return point(nearest,'attack',nearest.id,nearest.name||'Break '+nearest.kind,2.5)
    return point({x:0,z:12},'search',kind,'Patrol the battle zone',2)
  }
  function garden(id,plant=false){
    const matches=b=>!!b.crop&&(id==='*'||b.crop===id)
    let i=plant?-1:p.plots.findIndex(b=>matches(b)&&b.ready)
    if(!plant&&i<0)i=p.plots.findIndex(matches)
    if(i<0)i=p.plots.findIndex(b=>!b.crop)
    if(i<0)i=p.plots.findIndex(b=>b.ready)
    if(i<0)i=0
    const bed=p.plots[i]
    if(bed.crop){
      if(zone!=='harbor')return voyage('harbor')
      const verb=bed.ready?'Harvest':bed.water?'Check':'Water'
      return point(plots[i],'plot',i,verb+' '+itemName(bed.crop),1.62)
    }
    const crop=id==='*'?'turnip':id
    if(!p.inv[crop+'Seed']){
      if(rare[crop]&&!p.bosses[rare[crop]])return hunt(rare[crop])
      if(crop!=='turnip'&&p.inv.crystal<crops[crop].buy)return gather('ore')
      return enter('market','market','seed:'+crop,'Buy '+itemName(crop)+' seed')
    }
    if(zone!=='harbor')return voyage('harbor')
    return point(plots[i],'plot',i,'Plant '+itemName(crop),1.62,crop)
  }
  function source(id){
    if(own(crops,id))return garden(id)
    if(own(trophySources,id))return hunt(trophySources[id])
    if(id==='fish'||id==='pearl')return gather('pond')
    const node=keys(forage).find(node=>forage[node][id])
    return node?gather(node):enter('market','market','buy:'+id,'Buy '+itemName(id))
  }
  function craft(id){
    const recipe=recipes.find(r=>r.id===id)
    if(recipe.gear>p.gear+1)return craft(recipes.find(r=>r.gear===p.gear+1).id)
    if(recipe.town>p.town+1)return craft(recipes.find(r=>r.town===p.town+1).id)
    const missing=keys(recipe.cost).find(k=>(p.inv[k]||0)<recipe.cost[k])
    if(missing)return source(missing)
    return enter('forge','craft',id,recipe.name)
  }
  switch(task){
    case 'plant':return garden(key,true)
    case 'harvest':return garden(key)
    case 'water':return p.plots.some(b=>b.crop&&!b.ready&&!b.water)?gather('well'):garden('turnip',true)
    case 'fish':return gather('pond')
    case 'gather':return gather(key)
    case 'gift':return p.inv[villagers[key].gift]?talk(key):source(villagers[key].gift)
    case 'enter':return enter(key)
    case 'craft':return craft(key)
    case 'sail':return voyage(key)
    case 'kill':return hunt(key)
    case 'explode':return hunt('explode')
    case 'sell':return keys(p.inv).some(id=>p.inv[id]&&items[id]?.sell)?enter('market','market',undefined,'Sell at market'):gather('wild')
    case 'decorate':return p.inv[key]?enter('home','decorate',key,'Display '+itemName(key)):craft(key)
    default:return talk(q.npc)
  }
}
