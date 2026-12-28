import {outports} from './outer-isles.js'
// The chart, world meshes, host and quest journal share these points.
// Fields are deliberately independent of ship cosmetics and dungeon runs.
const stories={
 rime:{
  town:'Bellglass',
  cave:{x:-16,z:-14},badge:'Bellkeeper',quest:'A song under the ice',
  cast:[['Edda','Bell ringer'],['Tove','Ice pilot'],['Orri','Glacier keeper']],
  sites:['Low bell','High bell','Echo bell'],
  line:'Last night the glacier answered our bells. This morning all three fell silent. Can you play our harbor call?',
  clue:'Ring the low bell in the west, let its echo answer from the east, then strike the high bell in the north.',
  reveal:'Hear the fourth note? Follow it northwest to the hollow in the glacier. I have marked the way.',
  thanks:'Every watch now opens with your three notes. Even Skadi knows the tune.',
  side:'I chart the ice shelf for the winter ferry. Bring me a reading from the Rimegate survey beacon.',
  proof:'Sail through the offshore survey mark at Rimegate.',can:p=>!!p.catalog?.['relic:rime'],
  sideEnd:'A clean passage through the ice. Take these for a rough crossing.'
 },
 cinder:{
  town:'Ash Quay',
  cave:{x:16,z:-15},badge:'Fire tender',quest:'The breathing mountain',
  cast:[['Soot','Furnace master'],['Mirra','Glassblower'],['Oren','Kiln keeper']],
  sites:['Intake valve','Quench valve','Exhaust valve'],
  line:'The mountain has a pulse. Three breaths in, one cool breath down, two hot breaths out. Our pipes burst when that rhythm changed.',
  clue:'Set the intake to three, the quench to one and the exhaust to two. The steam whistles at the right pressure.',
  reveal:'The steam has cleared. Look northeast for the black arch Varka left in the lava.',
  thanks:'The ovens are lit again. The first glass lantern in the window is yours.',
  side:'My apprentice has a new lens mold. Two pieces of ore will save us a voyage to Honeybell.',
  proof:'Deliver 2 ore. Gather it at the Lumen vein in Lumina Harbor.',cost:{ore:2},
  sideEnd:'Two lenses from a single pour. You have a glassblower’s eye for ore.'
 },
 falls:{
  town:'Reedhaven',
  cave:{x:-12,z:-15},badge:'Reed guardian',quest:'The last three nests',
  cast:[['Lumi','Nest warden'],['Kai','River guide'],['Koa','Falls keeper']],
  sites:['Fern nest','Sky nest','Pool nest'],
  line:'A wall of spray swept the hatchlings away. Listen for three small calls along the river.',
  clue:'Shelter the hatchlings at all three nests. Each needs a different shelter. Read the tracks before you choose.',
  reveal:'All three are warm. See where the birds fly through the northwest curtain of water? There is a trail behind it.',
  thanks:'The chicks are gliding from the palms now. Their first flight traced your route.',
  side:'The river folk have a story about an emerald fish. Show me a catch record from Fern Falls so I can settle a bet.',
  proof:'Log an Emerald arowana at Fern Falls. You keep the fish.',can:p=>p.angling?.best?.[13]>0,
  sideEnd:'Exactly the color of the canopy. I owe my sister dinner.'
 },
 solar:{
  town:'Daybreak',
  cave:{x:13,z:-13},badge:'Light bearer',quest:'Noon at midnight',
  cast:[['Idris','Mirror maker'],['Zia','Pearl diver'],['Sahir','Court keeper']],
  sites:['Dawn mirror','Noon mirror','Dusk mirror'],
  line:'The old court only appears in the light of three mirrors. Turn them until all three shine together.',
  clue:'Either outer mirror reverses its own light and the center beam. The noon mirror only changes itself. Watch the three lights.',
  reveal:'Follow the merged beam northeast. The sand has pulled away from a staircase beneath the court.',
  thanks:'We can read the old mosaic again. Its last panel was blank, so I added your paw print.',
  side:'There is a gap in my mother’s crown. I need three pearls to finish stringing it before the sunrise ceremony.',
  proof:'Deliver 3 pearls. Each successful shoal catch brings one.',cost:{pearl:3},
  sideEnd:'It catches every ray. The court can have its gold. I wanted this moment.'
 },
 orbit:{
  town:'Little Zenith',
  cave:{x:0,z:-18},badge:'Star navigator',quest:'A missing constellation',
  cast:[['Nova','Sky cartographer'],['Lyra','Lens grinder'],['Taro','Orrery keeper']],
  sites:['West telescope','Polar telescope','East telescope'],
  line:'A constellation vanished. Three telescopes still hold the old coordinates, but the labels have blown away.',
  clue:'The moon rises in the east. The sun belongs opposite it. A single star holds still in the north.',
  reveal:'That empty patch between the stars is a keyhole. Head due north to the observatory beneath the hill.',
  thanks:'Vesper’s orbit is steady. I named the smallest star after your ship.',
  side:'I want to polish a lens that sees the heart of a giant. Show me the records of three different guardians.',
  proof:'Defeat 3 different guardians anywhere in Lumina.',can:p=>Object.values(p.bosses||{}).filter(n=>n>0).length>=3,
  sideEnd:'I can see three new stars through this glass. Each has the color of a guardian.'
 }
}
const directions=['west','north','east']
const circuits={
 rime:[[-14,2],[6,-9],[14,1]],
 cinder:[[-10,6],[0,-18],[17,-3]],
 falls:[[-15,-2],[-6,-12],[11,6]],
 solar:[[-12,-6],[5,-17],[12,-6]],
 orbit:[[-17,4],[0,-6],[17,4]]
}
export const outer=Object.fromEntries(Object.entries(stories).map(([id,data])=>[id,{
 ...data,id,boss:outports[id].boss,name:outports[id].name,guardian:outports[id].guardian,icon:outports[id].icon,
 npcs:data.cast.map(([name,role],i)=>({id:id+'-'+['guide','helper','keeper'][i],name,role,x:[-3.33,3.33,-12][i],z:17.7})),
 sites:data.sites.map((name,i)=>({id:id+'-'+directions[i],name,key:directions[i],x:circuits[id][i][0],z:circuits[id][i][1]}))
}]))
export const caveOpen=(p,port)=>Object.hasOwn(outer,port)&&p.frontier?.[port]?.open===true
const empty=()=>({taken:false,solved:false,open:false,helped:false,claimed:false,marks:[0,0,0],step:0})
export function initFrontier(p){
 const saved=p.frontier
 p.frontier=Object.fromEntries(Object.keys(outer).map(port=>{
  const a=saved?.[port],q=empty()
  q.receipt=Number.isSafeInteger(a?.receipt)&&a.receipt>=0?a.receipt:0
  q.shops=Array.from({length:8},(_,i)=>{
   const stage=a?.shops?.[i]
   return Number.isInteger(stage)&&stage>=0&&stage<=4?stage:0
  })
  if(a){
   q.claimed=a.claimed===true
   q.helped=a.helped===true
   q.open=q.claimed||a.open===true
   q.solved=q.open||a.solved===true
   q.taken=q.solved||a.taken===true
   if(q.taken)q.marks=q.marks.map((_,i)=>q.solved||a.marks?.[i]===1?1:0)
   q.step=q.marks.reduce((sum,n)=>sum+n,0)
   if(q.step===3)q.solved=true
  }
  return [port,q]
 }))
 return p
}
export function frontierPoints(s){
 const p=s.self,d=outer[p.zone]
 if(!Object.hasOwn(outer,p.zone)||p.duel)return []
 const points=d.npcs.map(({id,name,x,z,role})=>({action:'frontier',id,name,x,z,role,npc:true,range:2.65}))
 if(p.frontier?.[p.zone]?.taken&&!caveOpen(p,p.zone))
  for(const q of d.sites)points.push({...q,action:'frontier',range:2.3})
 return points
}
export function frontierHint(p){
 if(!Object.hasOwn(outer,p.zone))return ''
 const d=outer[p.zone],a=p.frontier?.[d.id]||empty()
 if(!a.taken)return 'Speak to '+d.npcs[0].name+' on the quay'
 if(!a.solved)return d.quest+' · '+a.step+'/3'
 if(!a.open)return 'Ask '+d.npcs[2].name+' about the hidden cave'
 if(!p.bosses?.[d.boss])return 'Find the cave · Defeat '+d.guardian.split(' · ')[0]
 if(!a.claimed)return 'Return to '+d.npcs[2].name+' for your badge'
 return a.helped?d.badge+' · Both quests complete':'Help '+d.npcs[1].name+' on the quay'
}
export function canHelp(p,d){
 return d.cost?Object.entries(d.cost).every(([id,n])=>(p.inv?.[id]||0)>=n):d.can(p)
}
const order=[0,2,1]
const choices={
 rime:['Ring the bell'], cinder:['One breath','Two breaths','Three breaths'],
 falls:['Build a dry perch','Weave a warm cradle','Float a reed raft'],
 solar:['Turn the mirror'], orbit:['Moon','Sun','Star']
}
const tracks=[
 'Tiny claws cling to a branch above the spray. The chick needs to stay off the wet ground.',
 'This little one is shivering. Line its shelter with the softest fibers you can find.',
 'Webbed feet paddle under a leaf. This little swimmer wants to drift with the current.'
]
export function siteText(d,i){
 if(d.id==='falls')return tracks[i]
 if(d.id==='solar')return i===1?'The central hinge moves only this mirror.':'This silver hinge also turns the noon mirror.'
 return d.clue
}
// Include the observed light pattern in the intent. A repeated click on a
// mirror cannot undo the turn that the host has just accepted.
export function siteOptions(d,a,i){
 if(a.solved||!a.taken||(a.marks[i]&&d.id!=='solar'&&d.id!=='rime'))return []
 return choices[d.id].map((label,j)=>({label,item:'set-'+a.marks.join('')+'-'+j}))
}
function tune(d,a,i,item){
 const option=siteOptions(d,a,i).findIndex(q=>q.item===item)
 if(option<0)return 'Check the current pattern in your log.'
 const key=d.id
 if(key==='rime'&&order[a.step]!==i){
  a.marks=[0,0,0];a.step=0
  return 'The ice fell quiet. Begin again with the low bell in the west.'
 }
 if(key==='cinder'&&option!==[2,0,1][i])return 'The pipes are rattling. Check the furnace rhythm.'
 if(key==='falls'&&option!==[0,1,2][i])return 'The chick turns away. Look again at its tracks.'
 if(key==='orbit'&&option!==[1,2,0][i])return 'The instrument cannot hold that object in view.'
 if(key==='solar'){
  a.marks[i]^=1
  if(i!==1)a.marks[1]^=1
 }else a.marks[i]=1
 a.step=a.marks.reduce((sum,n)=>sum+n,0)
 a.solved=a.step===3
 if(a.solved)return d.quest+' · Seek '+d.npcs[2].name+' on the quay.'
 return d.sites[i].name+' · '+a.step+' / 3'
}
function award(w,p,d,ctx,kind){
 w.rewardCheckpoint=true
 const side=kind==='helped',first=kind==='open'
 const items=first?{crystal:12,potion:2}:side?{shard:3,crystal:10}:{raidDust:5,crystal:30}
 for(const [id,n] of Object.entries(items))p.inv[id]=(p.inv[id]||0)+n
 p.xp+=first?40:side?35:90
 ctx.progress?.(p,'quest',d.id+'-'+kind)
 ctx.emit?.({type:'quest',to:p.id,who:p.id,zone:p.zone,x:p.x,z:p.z})
}
import {inEarshot} from './earshot.js'
export function frontierAct(w,p,msg,ctx){
 if(p.duel||p.arena||p.travel||!(p.hp>0)||!Object.hasOwn(outer,p.zone))return
 const q=frontierPoints({self:p}).find(q=>q.id===msg.id)
 if(!q||!(Math.hypot(p.x-q.x,p.z-q.z)<=q.range+.12||inEarshot(p,q)))return 'Move closer to interact.'
 const d=outer[p.zone],a=p.frontier?.[p.zone]
 if(!a)return
 const item=msg.item
 if(q.id===d.npcs[0].id&&item==='begin'&&!a.taken){
  a.taken=true
  ctx.emit?.({type:'talk',to:p.id,who:p.id,zone:p.zone,x:q.x,z:q.z})
  return d.quest+' · Three sites marked on your chart.'
 }
 if(q.id===d.npcs[1].id&&item==='help'&&!a.helped){
  if(!canHelp(p,d))return d.proof
  for(const [id,n] of Object.entries(d.cost||{}))p.inv[id]-=n
  a.helped=true
  award(w,p,d,ctx,'helped')
  return d.town+' friend · +10 crystals · +3 shards · +35 XP'
 }
 if(q.id===d.npcs[2].id){
  if(item==='reveal'&&a.solved&&!a.open){
   a.open=true
   award(w,p,d,ctx,'open')
   return 'Hidden cave charted · +12 crystals · +2 potions · +40 XP'
  }
  if(item==='claim'&&a.open&&!a.claimed&&p.bosses?.[d.boss]>0){
   a.claimed=true
   award(w,p,d,ctx,'claimed')
   return d.badge+' · +30 crystals · +5 raid dust · +90 XP'
  }
 }
 const i=d.sites.findIndex(r=>r.id===q.id)
 if(i>=0&&a.taken&&!a.solved){
  const text=tune(d,a,i,item)
  ctx.emit?.({type:a.solved?'quest':'gather',to:p.id,who:p.id,zone:p.zone,x:q.x,z:q.z})
  return text
 }
 return frontierHint(p)
}
