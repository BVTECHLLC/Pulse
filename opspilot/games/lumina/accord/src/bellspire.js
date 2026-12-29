// Starfall's northern approaches and the Last Hour rescue. All awards,
// discoveries and chime order are personal, even on a shared castle floor.
export const bellPorts={
 glassfin:{name:'Glassfin Cay',route:'P',rating:2,x:-92,z:-177,r:10,sub:'The mirror quarry',sailOnly:true,
   description:'Break the reef curse and recover the western lens from Mirrorwing.'},
 wicklight:{name:'Wicklight Isle',route:'Q',rating:2,x:92,z:-177,r:10,sub:'The lantern foundry',sailOnly:true,
   description:'Gather cedar and drive the Blackwake Lamplighter from the kiln.'},
 bellspire:{name:'Bellspire Castle',route:'R',rating:3,x:0,z:-268,r:16,sub:'The Starfall gate',sailOnly:true,
   description:'Enter the castle and free Princess Iona before the last hour of the year slips away.'}
}
export const bellRooms={gearhall:'Hall of Hours',belfry:'Midnight Belfry',
 registry:'Drowned Registry',tideworks:'Tide Engine',lanterncrown:'Lantern Crown',hourcourt:'Court of Hours'}
export const bellColors={glassfin:'#338695',wicklight:'#985669',bellspire:'#455d98',gearhall:'#405577',belfry:'#504581',
 registry:'#216275',tideworks:'#723948',lanterncrown:'#665e95',hourcourt:'#386778'}
export const bellPatrols={
 glassfin:[['wolf',-3,7,0,'Frog','Ice hopper'],['wisp',3,2,0,'Wasp','Shard fly'],['ray',0,-10,0,'mirrorwing','Mirrorwing',true]],
 wicklight:[['brawler',-3,6,0,'Skeleton_Warrior','Blackwake looter'],['wolf',4,1,0,'Spider','Kiln crawler'],['sapper',1,-10,0,'lamplighter','Blackwake Lamplighter',true]],
 bellspire:[['brawler',-3,7,0,'Skeleton_Warrior','Blackwake boarding guard'],['sapper',5,0,0,null,'Blackwake grenadier'],['wolf',-3,-6,0,null,'Courtyard hound']],
 gearhall:[['brawler',-2,8,0,'Skeleton_Warrior','Broken automaton'],['wisp',4,-3,0,'Skeleton_Mage','Timekeeper’s shadow'],['wolf',-5,-10,0,null,'Clockwork hound']],
 registry:[['wolf',-10,5,0,'Frog','Sump hopper'],['wisp',13,1,0,'Wasp','Paste wasp'],['ray',1,-7,0,'ray','Vellum skate']],
 tideworks:[['brawler',-6,5,0,'Skeleton_Warrior','Stoker'],['wolf',8,0,0,'Spider','Boiler mite'],['wisp',0,-9,0,'caisson','Caisson · Keeper of the Sluice',true]],
 hourcourt:[['wisp',0,-5,0,'collector','The Collector',true]],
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
  ['weststair',-17,10,4.4,3.4],['eastgate',17,10,4.4,3.4],
  ...pair('shelf',9,4,11,1.8),...pair('shelf',16,-7,14,1.8),
  ...pair('pillar',7,10,1.7,1.7),...pair('pillar',6,-12,1.7,1.7),
  ['dial',-17,1,2.8,2.8],['dial',17,1,2.8,2.8],['dial',0,-10,2.8,2.8],['stairs',0,-20,6,4]
 ],
 registry:[
  ...pair('canal',6,6,5,12),...pair('canal',11,-8,8,6),
  ['laundry',-17,1,5,2],['plates',17,-3,5,1.7],['press',0,-16,5,3],
  ['lift',14,-20,5,3],...pair('files',17,8,9,1.6),...pair('files',7,-14,1.6,5)
 ],
 tideworks:[
  ...pair('pump',11,9,5,5),...pair('pump',8,-5,4,5),...pair('pump',19,-11,4,7),
  ['valve',-15,0,3,2],['valve',0,5,3,2],['valve',15,0,3,2],
  ['meter',0,-19,8,5],['lift',13,-19,5,4]
 ],
 lanterncrown:[
  ...pair('buttress',14,10,3,3),...pair('buttress',19,-6,3,3),...pair('buttress',10,-16,3,3),
  ['eastgate',17,5,4.4,3.4],...pair('relay',12,-4,4,4),['prism',0,-7,6,6],['lift',0,-20,5,3]
 ],
 hourcourt:[
  ...pair('dial',12,-5,3.6,3.6),...pair('hourglass',15,8,3.6,3.6),
  ...pair('hourglass',10,-16,3.6,3.6),...pair('screen',20,0,2,13),
  ['throne',0,-18,8,6]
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
  poi('weststair','West stair · Drowned Registry',-17,12.9),poi('eastgate','East gate · Lantern Crown',17,12.9),
  poi('noon','Noon · North bell',0,-7.8),poi('stairs','Ascend the belfry',0,-16.5)],
 registry:[poi('return','Climb to the hall',0,18),poi('chit','Laundry Chit 47',-17,3),
  poi('plate','Brass Doorplate 47',17,-1),poi('print','Copy the missing page',0,-13),
  poi('engine','Enter the Tide Engine',14,-17)],
 tideworks:[poi('return','Return to the registry',0,18),poi('west','West · 2',-15,2),
  poi('middle','Middle · 3',0,7),poi('east','East · 4',15,2),
  poi('balance','Fit the spindle',0,-15),poi('crown','Cage lift · Lantern Crown',13,-15.5)],
 lanterncrown:[poi('return','Descend to the engine',0,18),poi('homes','Drain homes · Short beam',-12,-.9),
  poi('pilots','Guide boats · Flood homes',12,-.9),poi('brief','Read Iona’s diagram',0,-2.5),
  poi('eastgate','East gate · Court of Hours',17,7.9),poi('shortcut','Service lift · Courtyard',0,-17)],
 hourcourt:[poi('return','Return to Lantern Crown',0,18),
  poi('housedial','West dial · Homes',-12,-2),poi('boatdial','East dial · Boats',12,-2),
  poi('throne','Return the hour with Iona',0,-13.4)],
 belfry:[poi('return','Descend to the hall',0,18),poi('iona','Free Princess Iona',0,-14.5,true)]
}
const bells=['dawn','noon','dusk']
const costumes={sable:['hood',0x3996a6],ash:['cap',0xaf3e44],warden:['sailor',0x254784],iona:['clockmaker',0x317872]}
const seals={collector:['seal','Collector’s seal · Turn the twin dials with Iona'],caisson:['spindle','Sluice spindle · Fit at six marks'],mirrorwing:['glass','West lens · Glassfin'],lamplighter:['flame','East lens · Wicklight'],minutehand:['key','Blackwake key · Free Iona']}
const flags=p=>p.catalog||{}
const has=(p,k)=>!!flags(p)['bell:'+k]
const mark=(p,k)=>{p.catalog??={};p.catalog['bell:'+k]=true}
export const bellStage=p=>bells.filter(k=>has(p,k)).length
export const bellLenses=p=>Number(has(p,'glass'))+Number(has(p,'flame'))
export const rescued=p=>has(p,'rescue')
export const bellExit=p=>story[p.zone]?.find(q=>q.id==='return')?.name||'Return to the courtyard'
const valves={west:2,middle:3,east:4}
export const pressure=p=>Object.entries(valves).reduce((n,[id,value])=>n+(has(p,id)?value:0),0)
export const routing=p=>flags(p)['bell:route']
export const courtOpen=p=>rescued(p)&&has(p,'print')&&has(p,'balance')&&['homes','pilots'].includes(routing(p))
export const restored=p=>has(p,'finale')
export const paired=p=>restored(p)||!!(courtOpen(p)&&has(p,'seal')&&flags(p)['bell:paired']===routing(p))
const dials={housedial:'homes',boatdial:'pilots'}
export function bellPoints(p){
 const list=story[p.zone]
 if(!list)return []
 return list.map(q=>{
  if(q.id==='iona'&&rescued(p))return poi('note','Read the clockmaker’s note',q.x,q.z)
  if(q.id==='eastgate'&&!courtOpen(p))return {...q,name:q.name+' · Locked'}
  if(Object.hasOwn(dials,q.id)){
   const label=paired(p)?' ✓':!has(p,'seal')?' · Sealed':routing(p)===dials[q.id]?' · Turn':' · Iona'
   return {...q,name:q.name+label}
  }
  if(restored(p)&&(q.id==='homes'||q.id==='pilots'))return {...q,name:(q.id==='homes'?'Wash crews':'Pilots')+' · First watch'+(q.id===routing(p)?' ✓':'')}
  if(q.id==='throne'&&restored(p))return {...q,name:'Read the restored register'}
  if(p.zone==='tideworks'&&Object.hasOwn(valves,q.id))
   return {...q,name:q.name+(has(p,q.id)?' · Open':' · Shut')}
  if(q.id==='balance'&&has(p,'balance'))return {...q,name:'Pressure steady · 6'}
  if(q.id==='balance')return {...q,name:'Fit spindle · '+pressure(p)+' / 6'}
  if((bells.includes(q.id)||['plate','chit','print'].includes(q.id))&&has(p,q.id)||q.id===routing(p))return {...q,name:q.name+' ✓'}
  if(q.id==='vein'||q.id==='wood'){
   const n=Math.ceil(p.nodeTimers?.[q.id]||0)
   if(n>0)return {...q,name:q.name+' · '+n+'s'}
  }
  return q
 })
}
export function bellCast(p){
 // A resting companion answers the summons at the far dial. A traveling
 // Iona instead works the same mechanism from her place beside the player.
 if(p.zone==='hourcourt'&&courtOpen(p)&&has(p,'seal')&&!restored(p)&&flags(p)['iona:stance']==='rest'){
  const x=routing(p)==='homes'?12:-12
  return [{id:'iona',name:'Princess Iona',hat:costumes.iona[0],color:costumes.iona[1],x,z:-2,
   zone:p.zone,yaw:-Math.sign(x)*1.4,hp:1}]
 }
 const q=story[p.zone]?.find(q=>q.npc)
 if(!q||q.id==='iona'&&rescued(p))return []
 const [hat,color]=costumes[q.id]
 return [{...q,hat,color,yaw:-Math.sign(q.x)*.76,z:q.id==='iona'?-17:q.z,zone:p.zone,hp:1}]
}
export function bellHint(p){
 switch(p.zone){
  case 'glassfin':return has(p,'glass')?'West lens found · Ore in the west':'Hunt Mirrorwing in the north'
  case 'wicklight':return has(p,'flame')?'East lens found · Cedar in the east':'Defeat the Lamplighter in the north'
  case 'bellspire':
   if(restored(p))return 'Bellspire restored · Sen is at the quay'
   if(courtOpen(p))return 'North to the hall · East gate to the crown'
   return rescued(p)?'North to the hall · West stair to the registry':'Visit Sen, then cross the courtyard'
  case 'registry':
   if(has(p,'print'))return 'Take the northeast lift to the Tide Engine'
   if(!has(p,'chit'))return 'West rack · Look for a laundry chit'
   return has(p,'plate')?'Ink the press in the north':'East wall · Find Doorplate 47'
  case 'tideworks':
   if(has(p,'balance'))return 'Ride the northeast cage to the crown'
   if(!has(p,'spindle'))return 'Defeat Caisson for the spindle · North'
   return pressure(p)===6?'Fit the spindle in the north':'Open valves totaling 6 · Now '+pressure(p)
  case 'lanterncrown':
   if(!rescued(p))return 'Lift north to courtyard · Free Iona first'
   if(restored(p))return 'Bellspire restored · Lift north to the quay'
   return courtOpen(p)?'Take the east gate to the Court of Hours':'Choose a relay · Homes west or boats east'
  case 'hourcourt':
   if(restored(p))return 'The hour is yours · South to Lantern Crown'
   if(!courtOpen(p))return 'Return south · Set a beam at Lantern Crown'
   if(!has(p,'seal'))return 'Face the Collector under the great clock'
   if(paired(p))return 'Return the hour at the northern throne'
   return routing(p)==='homes'?'Turn the west dial · Iona takes the east':'Turn the east dial · Iona takes the west'
  case 'gearhall':
   if(restored(p))return 'Bellspire restored · Courtyard south'
   if(courtOpen(p))return 'East gate · Shortcut to Lantern Crown'
   if(rescued(p))return 'Take the west stair to the registry'
   return ['Ring Dawn in the east','Ring Noon in the north','Ring Dusk in the west','Climb the northern stairs'][bellStage(p)]
  case 'belfry':
   if(rescued(p))return restored(p)?'Bellspire restored · South to the hall':
    courtOpen(p)?'Return south · East gate in the hall':'Return south · West stair in the hall'
   return has(p,'key')?'Unlock Iona’s ward in the north':'Defeat Captain Minutehand'
 }
 return ''
}
export function bellVictory(w,p,m){
 if(!m.elite||!bellPatrols[m.zone]||!Object.hasOwn(seals,m.skin))return
 if(m.skin==='collector'&&(m.zone!=='hourcourt'||!courtOpen(p)))return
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
 function step(zone,z,msg,back=false,x=0){
  go(zone,x,z)
  p.mode='fight'
  if(back)p.yaw=0
  p.invuln=Math.max(p.invuln||0,1.5)
  event('door')
  return msg
 }
 if(id==='return'){
  if(p.zone==='registry')return step('gearhall',14,'Hall of Hours · Bells north, courtyard south.',true,-17)
  if(p.zone==='tideworks')return step('registry',-15,'Drowned Registry · South to the hall.',true,14)
  if(p.zone==='hourcourt')return step('lanterncrown',9,'Lantern Crown · Take the north lift to the courtyard.',true,17)
  if(p.zone==='lanterncrown')return step('tideworks',-14,'Tide Engine · South to the registry.',true,13)
  if(p.zone==='belfry')return step('gearhall',-15,'Hall of Hours · South to the courtyard.',true)
  return step('bellspire',-12,'Starfall gate · South to the ferry.',true)
 }
 if(id==='gate')return step('gearhall',18,rescued(p)?bellHint({...p,zone:'gearhall'}):'Dawn, Noon, Dusk to open the belfry. West stair to the drowned registry.')
 if(id==='eastgate'){
  if(!courtOpen(p))return 'Set a beam at Lantern Crown to open both east gates. '+bellHint(p)
  if(p.zone==='gearhall')return step('lanterncrown',18,'Follow the east wall to the Court of Hours.')
  return step('hourcourt',18,has(p,'seal')?bellHint({...p,zone:'hourcourt'}):'Iona: The Collector put a price on our last hour. Take his seal and we can wind both clocks.')
 }
 if(Object.hasOwn(dials,id)){
  if(!courtOpen(p)||!has(p,'seal')||paired(p))return bellHint(p)
  if(dials[id]!==routing(p))return 'Iona: I have this one. '+bellHint(p)
  p.catalog['bell:paired']=routing(p)
  if(flags(p)['iona:stance']!=='rest')ctx.emit({
   type:'iona',kind:'link',to:p.id,who:p.id,zone:p.zone,x:-q.x,y:1.61,z:-4.84
  })
  w.rewardCheckpoint=true;event('quest')
  return 'Iona: On three. One, two… There! The throne is open. Bring him his bill.'
 }
 if(id==='throne'){
  if(restored(p))return 'Glass Lane, Number 47 · Occupied. A child has drawn a little brass crown over the seven.'
  if(!courtOpen(p)||!paired(p))return bellHint(p)
  mark(p,'finale');pay(p,{crystal:64,prismglass:4});p.hp=p.maxHp
  w.rewardCheckpoint=true;event('victory')
  return (routing(p)==='homes'?'The steps dry first. Neighbors carry lamps out to the ships.':
   'The boats land first. Their crews row back for Glass Lane.')+' Iona: We got our hour back! +64 crystals · +4 prism glass'
 }
 if(id==='weststair')return step('registry',18,'Find two copies of the same address. The press will do the rest.')
 if(id==='chit'||id==='plate'){
  if(!has(p,id)){mark(p,id);w.rewardCheckpoint=true;event('quest')}
  return id==='chit'?'Laundry Chit 47 · “One good shirt, two cuffs turned, starch paid. Please leave it upstairs.”':
    'Brass Doorplate 47 · Glass Lane, Honeybell. Someone filed the street name off the front.'
 }
 if(id==='print'){
  if(!has(p,'chit')||!has(p,'plate'))return bellHint(p)
  if(!has(p,'print')){mark(p,'print');w.rewardCheckpoint=true;event('quest')}
  return 'Carbon copy · “Glass Lane. Occupied.” A second hand struck that out. “Empty. Safe to flood.”'
 }
 if(id==='engine'){
  if(!has(p,'print'))return bellHint(p)
  return step('tideworks',18,'The beacon runs on a captured hour of tide. Set six marks of pressure to shift its weight.')
 }
 if(Object.hasOwn(valves,id)){
  if(has(p,'balance'))return 'The spindle is seated. All three valves are locked.'
  p.catalog['bell:'+id]=!has(p,id)
  w.rewardCheckpoint=true;event('harvest')
  const n=pressure(p)
  return 'Pressure '+n+' / 6 · '+(n>6?'Too high. Shut a valve.':n<6?'Open another valve.':bellHint(p))
 }
 if(id==='balance'){
  if(has(p,'balance'))return bellHint(p)
  if(!has(p,'spindle')||pressure(p)!==6)return bellHint(p)
  mark(p,'balance');w.rewardCheckpoint=true;event('quest')
  return 'The cage lift starts to climb. A child’s stocking slips out of the intake.'
 }
 if(id==='crown'){
  if(!has(p,'balance'))return bellHint(p)
  return step('lanterncrown',18,bellHint({...p,zone:'lanterncrown'}))
 }
 if(id==='brief')return restored(p)?'Two dials, one hour. The first bell sets the watch. The second brings the others home.':
  'Iona’s diagram · West drains Glass Lane. East guides hospital boats. Set one to open the east gate.'
 if(id==='homes'||id==='pilots'){
  if(!rescued(p)||!has(p,'balance')||!has(p,'print'))return 'Iona’s ward holds the relay shut. Free her in the belfry.'
  const first=!has(p,'paid')
  p.catalog['bell:route']=id
  if(first){mark(p,'paid');pay(p,{crystal:36,prismglass:2})}
  w.rewardCheckpoint=true;event(first?'victory':'quest')
  if(restored(p))return id==='homes'?'The wash crews take first watch. The pilots light the outer buoys.':
   'The hospital boats take first watch. The wash crews tend the stairs.'
  return (id==='homes'?'First steps appear on Glass Lane. A boat turns back.':'A hospital boat signals safe passage. Glass Lane goes under.')+
    (first?' +36 crystals · +2 prism glass':'')+' East gate open.'
 }
 if(id==='shortcut')return step('bellspire',-12,'Courtyard · The gate is behind you.',true)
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
  if(!rescued(p))return 'Sen: Princess Iona made that clock. She locked herself inside it to save the last hour. Follow the sun in the hall.'
  if(bellLenses(p)===2&&!has(p,'lenses')){
   mark(p,'lenses');pay(p,{prismglass:3,crystal:28});w.rewardCheckpoint=true
   event('quest')
   return 'Beacon restored · +3 prism glass · +28 crystals'
  }
  if(restored(p))return (flags(p)['bell:paired']==='homes'?
   'Sen: Mum lit the first boat home with her kitchen lamp. She wants the oil back.':
   'Sen: A hospital pilot brought Mum home. She sent him back with soup.')+(has(p,'lenses')?'':' Bring me both lenses.')
  if(routing(p)){
   const response=routing(p)==='homes'?'Sen: Mum sent me her front step in a sketch. I’d forgotten it had a crack.':'Sen: The hospital boat got through. Mum’s sleeping up here tonight.'
   return response+(has(p,'lenses')?'':' Bring both lenses.')
  }
  if(has(p,'lenses'))return 'Sen: Both lenses are back. I still can’t find Mum’s street in the registry. Try the west stair.'
  return 'Sen: Bring me both lenses to relight the beacon. Hunt '+(!has(p,'glass')?'Mirrorwing on Glassfin Cay.':'the Lamplighter on Wicklight.')
 }
 if(bells.includes(id)){
  const stage=bellStage(p)
  if(stage===3)return 'The hour is set. Climb the north stairs.'
  if(id!==bells[stage])return 'The bell waits. '+bellHint(p)+'.'
  mark(p,id);w.rewardCheckpoint=true;event('quest')
  return stage===2?'The belfry is open. Climb the northern stairs.':bellHint(p)+'.'
 }
 if(id==='note')return 'Iona’s note · I saw a curtain move in an “empty” house. That’s when I stopped the clock. Look for Number 47.'
 if(id==='iona'){
  if(rescued(p))return bellHint(p)
  if(!has(p,'key'))return 'Iona: Minutehand carries the key. Take it from him!'
  mark(p,'rescue');pay(p,{crystal:50,shard:4,potion:2});p.hp=p.maxHp
  w.rewardCheckpoint=true
  event('victory')
  return 'Princess Iona joins your party! +50 crystals · +4 shards · +2 tonics. Take the west stair in the hall.'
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
  case 'collector':{
   // At half life each sweep is followed by a delayed toll at the
   // original target. Both markers are visible before either lands.
   const late=m.hp<=m.maxHp/2
   if(k%3===0){m.tell='Minute sweep · cross the line';lane('frost',1.21,6.25)}
   else if(k%3===1){m.tell='Ledger · step back';fan('tide',target,3,2.77,1.51,1.9)}
   else{m.tell='Eleven o’clock · circle out';ring('slam',target,2.47,0,t+.08)}
   if(late){m.tell+=' · Keep moving';ring('frost',target,2.19,1.6,t+.64)}
   return true
  }
  case 'caisson':
   if(k%3===0){m.tell='Pressure jets · step back';fan('tide',target,3,2.58,1.48,1.65)}
   else if(k%3===1){m.tell='Spindle · cross the line';lane('frost',1.27,6.23)}
   else{m.tell='Piston · leave the shadow';ring('slam',target,2.54,0,t+.21)}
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
export const bellLife=skin=>skin==='collector'?2.6:skin==='caisson'?1.69:skin==='minutehand'?1.96:skin==='lamplighter'?1.61:skin==='mirrorwing'?1.13:1
