// Starfall's northern approaches and the Last Hour rescue. All awards,
// discoveries and chime order are personal, even on a shared castle floor.
export const bellPorts={
 glassfin:{name:'Glassfin Cay',route:'P',rating:2,x:-42,z:-99,r:10,sub:'The mirror quarry',sailOnly:true,
   description:'Break the reef curse and recover the western lens from Mirrorwing.'},
 wicklight:{name:'Wicklight Isle',route:'Q',rating:2,x:42,z:-99,r:10,sub:'The lantern foundry',sailOnly:true,
   description:'Gather cedar and drive the Blackwake Lamplighter from the kiln.'},
 bellspire:{name:'Bellspire Castle',route:'R',rating:3,x:0,z:-144,r:16,sub:'The Starfall gate',sailOnly:true,
   description:'Enter the castle and free Iona before the last hour of the year slips away.'}
}
export const bellRooms={gearhall:'Hall of Hours',belfry:'Midnight Belfry'}
export const bellColors={glassfin:'#338695',wicklight:'#985669',bellspire:'#455d98',gearhall:'#405577',belfry:'#504581'}
export const bellPatrols={
 glassfin:[['wolf',-3,7,0,'Frog','Ice hopper'],['wisp',3,2,0,'Wasp','Shard fly'],['ray',0,-10,0,'mirrorwing','Mirrorwing',true]],
 wicklight:[['brawler',-3,6,0,'Skeleton_Warrior','Blackwake looter'],['wolf',4,1,0,'Spider','Kiln crawler'],['sapper',1,-10,0,'lamplighter','Blackwake Lamplighter',true]],
 bellspire:[['brawler',-3,7,0,'Skeleton_Warrior','Blackwake boarding guard'],['sapper',5,0,0,null,'Blackwake grenadier'],['wolf',-3,-6,0,null,'Courtyard hound']],
 gearhall:[['brawler',-2,8,0,'Skeleton_Warrior','Broken automaton'],['wisp',4,-3,0,'Skeleton_Mage','Timekeeper’s shadow'],['wolf',-5,-10,0,null,'Clockwork hound']],
 belfry:[['wisp',2,7,0,null,'Stray minute'],['brawler',0,-6,0,'minutehand','Captain Minutehand',true]]
}
const pair=(kind,x,z,w,d)=>[-x,x].map(u=>[kind,u,z,w,d])
export const bellScenery={
 glassfin:[
  ...pair('ice',16,9,4,3.8),...pair('ice',13,-5,3.8,3.8),...pair('pine',20,-14,2,2),
  ['vein',-12,2,2.8,2.8],['ice',19,0,3,3],['spire',6,-19,4,4],['spire',-7,-18,6,6],['shrine',0,-18,3,2]
 ],
 wicklight:[
  ...pair('pine',17,11,2,2),...pair('kiln',13,-6,5.5,5.5),...pair('pine',20,-14,2,2),
  ['wood',12,2,3.2,2],['pine',-14,2,2,2],...pair('watch',8,-18,4,4),['shrine',0,-18,3,2]
 ],
 bellspire:[
  ...pair('tower',16,8,5,5),...pair('tower',16,-6,5,5),...pair('hedge',10,0,2,9),
  ...pair('pine',20,1,2,2),...pair('pine',9,11,2,2),['wall',0,-19,48,7],...pair('tower',6,-15,4,4)
 ],
 gearhall:[
  ...pair('shelf',9,4,11,1.8),...pair('shelf',16,-7,14,1.8),
  ...pair('pillar',7,10,1.7,1.7),...pair('pillar',6,-12,1.7,1.7),
  ['dial',-17,1,2.8,2.8],['dial',17,1,2.8,2.8],['dial',0,-10,2.8,2.8],['stairs',0,-20,6,4]
 ],
 belfry:[
  ...pair('pillar',10,9,2,2),...pair('pillar',12,0,2,2),...pair('pillar',10,-10,2,2),
  ...pair('gear',17,-5,5,5),...pair('gear',17,7,5,5),['ward',0,-17,3.2,3.2]
 ]
}
// Segment versus a closed rectangle, also for axis-aligned shots. Reuse the
// walkable footprints so a bookcase blocks a bolt from either direction.
export function bellSight(a,b){
 const fixtures=bellScenery[a.zone]
 if(!fixtures)return true
 for(const [,x,z,w,d] of fixtures){
  if(Math.min(a.x,b.x)>x+w/2||Math.max(a.x,b.x)<x-w/2||
     Math.min(a.z,b.z)>z+d/2||Math.max(a.z,b.z)<z-d/2)continue
  const dx=b.x-a.x,dz=b.z-a.z
  if(!dx||!dz)return false
  const t0=(x-w/2-a.x)/dx,t1=(x+w/2-a.x)/dx
  const u0=(z-d/2-a.z)/dz,u1=(z+d/2-a.z)/dz
  if(Math.max(0,Math.min(t0,t1),Math.min(u0,u1))<=Math.min(1,Math.max(t0,t1),Math.max(u0,u1)))return false
 }
 return true
}
const poi=(id,name,x,z,npc=false)=>({id,name,x,z,action:'bell',range:2.3,npc})
const story={
 glassfin:[poi('sable','Sable · Diver',-4,17,true),poi('vein','Cut mirror ore',-12,4.2),poi('mirror','Read the ice log',0,-16)],
 wicklight:[poi('ash','Ash · Wick maker',4,17,true),poi('wood','Salvage cedar',12,4),poi('fire','Read the kiln ledger',0,-16)],
 bellspire:[poi('warden','Sen · Gatekeeper',-4,17,true),poi('gate','Enter the Hall of Hours',0,-14)],
 gearhall:[poi('return','Return to the courtyard',0,18),poi('dusk','Dusk · West bell',-17,3.2),poi('dawn','Dawn · East bell',17,3.2),
  poi('noon','Noon · North bell',0,-7.8),poi('stairs','Ascend the belfry',0,-16.5)],
 belfry:[poi('return','Descend to the hall',0,18),poi('iona','Free Iona',0,-14.5,true)]
}
const bells=['dawn','noon','dusk']
const costumes={sable:['hood',0x3996a6],ash:['cap',0xaf3e44],warden:['sailor',0x254784],iona:['clockmaker',0x317872]}
const seals={mirrorwing:['glass','West lens · Glassfin'],lamplighter:['flame','East lens · Wicklight'],minutehand:['key','Blackwake key · Free Iona']}
const flags=p=>p.catalog||{}
const has=(p,k)=>!!flags(p)['bell:'+k]
const mark=(p,k)=>{p.catalog??={};p.catalog['bell:'+k]=true}
export const bellStage=p=>bells.filter(k=>has(p,k)).length
export const bellLenses=p=>Number(has(p,'glass'))+Number(has(p,'flame'))
export const rescued=p=>has(p,'rescue')
export function bellPoints(p){
 const list=story[p.zone]
 if(!list)return []
 return list.map(q=>{
  if(q.id==='iona'&&rescued(p))return {...q,name:'Iona · Clockmaker'}
  if(bells.includes(q.id)&&has(p,q.id))return {...q,name:q.name+' ✓'}
  if(q.id==='vein'||q.id==='wood'){
   const n=Math.ceil(p.nodeTimers?.[q.id]||0)
   if(n>0)return {...q,name:q.name+' · '+n+'s'}
  }
  return q
 })
}
export function bellCast(p){
 const q=story[p.zone]?.find(q=>q.npc)
 if(!q)return []
 const [hat,color]=costumes[q.id]
 return [{...q,hat,color,yaw:-Math.sign(q.x)*.76,z:q.id==='iona'?-17:q.z,zone:p.zone,hp:1}]
}
export function bellHint(p){
 switch(p.zone){
  case 'glassfin':return has(p,'glass')?'West lens found · Ore in the west':'Hunt Mirrorwing in the north'
  case 'wicklight':return has(p,'flame')?'East lens found · Cedar in the east':'Defeat the Lamplighter in the north'
  case 'bellspire':return rescued(p)?'Iona is safe · Visit the gatekeeper':'Visit Sen, then cross the courtyard'
  case 'gearhall':return ['Ring Dawn in the east','Ring Noon in the north','Ring Dusk in the west','Climb the northern stairs'][bellStage(p)]
  case 'belfry':return rescued(p)?'Midnight restored · Iona is safe':has(p,'key')?'Unlock Iona’s ward in the north':'Defeat Captain Minutehand'
 }
 return ''
}
export function bellVictory(w,p,m){
 if(!m.elite||!bellPatrols[m.zone]||!Object.hasOwn(seals,m.skin))return
 const [key,label]=seals[m.skin]
 if(has(p,key))return
 mark(p,key)
 p.inv.crystal+=12
 w.rewardCheckpoint=true
 w.events.push({type:'notice',to:p.id,msg:label+' · +12 crystals'})
}
const dialogue={
 sable:'Sable: Iona split her lens in two. Mirrorwing swallowed our half. Find it north of the quarry.',
 ash:'Ash: The Lamplighter feeds our lens to his furnace each night. Stop him before the tide turns.',
 mirror:'Ice log · The tide froze at eleven. Every reflection still shows a different time.',
 fire:'Kiln ledger · Six hours of oil sold. One hour delivered. The Blackwake took the other five.'
}
function pay(p,loot){
 for(const [k,v] of Object.entries(loot))p.inv[k]=(p.inv[k]||0)+v
}
// q is selected by the host from current-zone points after its distance
// and action checks. The client cannot supply a destination or reward.
export function bellAct(w,p,q,ctx,go){
 const id=q.id
 const event=type=>ctx.emit({type,x:p.x,z:p.z,zone:p.zone,who:p.id})
 function step(zone,z,msg,back=false){
  go(zone,0,z)
  p.mode='fight'
  if(back)p.yaw=0
  p.invuln=Math.max(p.invuln||0,1.5)
  event('door')
  return msg
 }
 if(id==='return'){
  if(p.zone==='belfry')return step('gearhall',-15,'Hall of Hours · South to the courtyard.',true)
  return step('bellspire',-12,'Starfall gate · South to the ferry.',true)
 }
 if(id==='gate')return step('gearhall',18,'The bells follow the sun. Dawn, Noon, Dusk.')
 if(id==='stairs'){
  if(bellStage(p)<3)return bellHint(p)
  return step('belfry',18,bellHint({zone:'belfry',catalog:p.catalog}))
 }
 if(id==='wood'||id==='vein'){
  if(p.nodeTimers[id]>0)return 'Ready in '+Math.ceil(p.nodeTimers[id])+'s.'
  p.nodeTimers[id]=45
  pay(p,id==='wood'?{timber:4,scrap:2}:{ore:3,pearl:1})
  event('harvest')
  return id==='wood'?'+4 timber · +2 scrap':'+3 ore · +1 pearl'
 }
 if(id==='warden'){
  if(!rescued(p))return 'Sen: Blackwake stole the last hour. Iona locked herself inside the clock to save it. Follow the sun in the hall.'
  if(has(p,'lenses'))return 'Sen: The two lenses are whole. Every boat can see our beacon again.'
  if(bellLenses(p)===2){
   mark(p,'lenses');pay(p,{prismglass:3,crystal:28});w.rewardCheckpoint=true
   event('quest')
   return 'Beacon restored · +3 prism glass · +28 crystals'
  }
  return 'Sen: Bring me both lenses to relight the beacon. Hunt '+(!has(p,'glass')?'Mirrorwing on Glassfin Cay.':'the Lamplighter on Wicklight.')
 }
 if(bells.includes(id)){
  const stage=bellStage(p)
  if(stage===3)return 'The hour is set. Climb the north stairs.'
  if(id!==bells[stage])return 'The bell waits. '+bellHint(p)+'.'
  mark(p,id);w.rewardCheckpoint=true;event('quest')
  return stage===2?'The belfry is open. Climb the northern stairs.':bellHint(p)+'.'
 }
 if(id==='iona'){
  if(rescued(p))return 'Iona: The year turned! Tell Sen at the gate. My beacon can still be mended.'
  if(!has(p,'key'))return 'Iona: Minutehand carries the key. Take it from him!'
  mark(p,'rescue');pay(p,{crystal:50,shard:4,potion:2});p.hp=p.maxHp
  w.rewardCheckpoint=true
  event('victory')
  return 'Iona is free! +50 crystals · +4 shards · +2 tonics. Report to Sen.'
 }
 event('talk')
 return dialogue[id]
}

// The courtiers share weapon rules with reef rays and powder guards. Their
// telegraphs alternate on a fixed sequence, never rerolling during a cast.
export function bellStrike(m,target,k,{ring,lane,fan,t}){
 switch(m.skin){
  case 'mirrorwing':
   if(k%2){
    m.tell='Refraction · step sideways'
    lane('frost',1.38,5.2)
   }else{
    m.tell='Cold wake · roll outward'
    ring('tide',target,1.88,1.5)
   }
   return true
  case 'lamplighter':
   if(k%2){
    m.tell='Furnace · leave the circle'
    ring('powder',target,2.46,2.61)
   }else{
    m.tell='Spark fan · step back'
    fan('powder',target,3,2.74,1.42,2.6)
   }
   return true
  case 'minutehand':
   if(k%2){
    m.tell='Hour hand · cross the line'
    lane('frost',1.19,5.82,t+.15)
   }else{
    m.tell='Pendulum · leave the dial'
    ring('slam',m,2.81,0,t+.13)
   }
   return true
 }
 return false
}
export const bellLife=skin=>skin==='minutehand'?1.96:skin==='lamplighter'?1.61:skin==='mirrorwing'?1.13:1
