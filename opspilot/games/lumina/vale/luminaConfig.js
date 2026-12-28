// Realm of Lumina • authoritative definitions shared with the renderer.
// Display colors are sRGB. Positions are (east, south), times in milliseconds.
import {worldMaps as islands} from './archipelago.js'
export const TITLE='Realm of Lumina'
export const HEROES=[
 {name:'Sunwarden',symbol:'sun',detail:'An early riser with a flower tucked into a golden sunhat.'},
 {name:'Moonweaver',symbol:'moon',detail:'A pilgrim who reads paths in the stars.'},
 {name:'Wildheart',symbol:'leaf',detail:'A fox-eared wanderer from the greenwood.'},
 {name:'Starling',symbol:'gem',detail:'A stargazer who wears the night sky in their hair.'}
]
export const ZONES={
 ...islands,
 field:{name:'Dawnwell Vale',required:0,bounds:[-12,-95,83,70],color:'#5ee6ff'},
 mine:{name:'Gilded Deep',required:1,bounds:[-18,-56,18,16],color:'#62ffbd'},
 caldera:{name:'Ember Crucible',required:2,bounds:[-18,-56,18,16],color:'#ff6744'},
 astral:{name:'Skyglass Vault',required:3,bounds:[-18,-56,18,16],color:'#b785ff'},
 heart:{name:'Prime Cavern',required:4,bounds:[-18,-56,18,16],color:'#70fff5'},
 arena:{name:'Halo Court',required:0,bounds:[-19,-19,19,19],color:'#ffd880'},
 coast:{name:'Tideglass Reach',required:0,bounds:[-12,-95,83,70],color:'#62dbf7'}
}
export const types={
 stag:{name:'Briarhart',hp:105,range:4.5,power:30,xp:45,gold:15,boss:true,lumen:8},
 golem:{name:'Vaultheart',hp:210,range:5.5,power:33,xp:95,gold:52,boss:true,lumen:15},
 drake:{name:'Cinderwing',hp:280,range:6,power:39,xp:140,gold:76,boss:true,lumen:24},
 seraph:{name:'Veyra, the Last Star',hp:365,range:6.4,power:41,xp:260,gold:120,boss:true,lumen:40},
 bud:{name:'Bramblebud',hp:42,range:2.9,power:12,xp:16,gold:5,speed:1.65,lumen:3},
 wisp:{name:'Gloam wisp',hp:70,range:3.8,power:18,xp:24,gold:8,speed:2.1,lumen:4},
 bat:{name:'Orewing',hp:56,range:3.1,power:16,xp:21,gold:9,speed:2.55,lumen:4},
 imp:{name:'Cinderkin',hp:85,range:3.3,power:21,xp:33,gold:11,speed:2.65,lumen:5},
 ray:{name:'Glassfin',hp:96,range:3.5,power:24,xp:38,gold:13,speed:2.9,lumen:6}
}
export const GUARDIANS=[
 ['stag','Verdant','#54ffad','field',0,-8],
 ['golem','Cobalt','#47baff','mine',0,-34],
 ['drake','Crimson','#ff4d69','caldera',0,-34],
 ['seraph','Astral','#c094ff','astral',0,-34]
].map(([id,key,color,zone,x,y],i)=>({tier:i+1,id,name:types[id].name,key:key+' Keystone',zone,x,y,color,amount:types[id].lumen,respawn:i===0?18000:30000,rare:6,shard:1,scale:i===0?1:0}))
export const CAMPS=[
 {id:'thicket',name:'Thornwake Thicket',zone:'field',x:28,y:27,members:['bud3','bud7','bud8']},
 {id:'shoal',name:'Glassfin Shoal',zone:'coast',x:40,y:-26,members:['ray5','ray6','imp5']}
]
export const spawns=[
 ...GUARDIANS.map(({id,x,y,zone})=>[id,x,y,zone]),
 ['bat12',7,-47,'mine'],['imp12',7,-47,'caldera'],['ray12',7,-47,'astral'],
 ['bud12',52,43],['wisp13',57,39],['ray14',55,40,'coast'],['imp14',52,44,'coast'],
 ['bud1',0,31],['bud2',12,38],['bud3',28,27],['bud4',7,-20],
 ['wisp1',30,2],['wisp2',48,-15],['wisp3',4,-40],['wisp4',51,23],
 // Small packs within one Starfall radius. Stable IDs keep old kill receipts intact.
 ['bud7',26,28],['bud8',29,29],
 ['ray6',38,-25,'coast'],['imp5',42,-25,'coast'],
 ['bat1',2,-6,'mine'],['bat2',-2,-19,'mine'],
 ['imp1',3,-5,'caldera'],['imp2',-2,-18,'caldera'],
 ['ray1',-3,-5,'astral'],['ray2',2,-18,'astral'],
 ['ray3',0,-12,'coast'],['ray4',3,-38,'coast'],['wisp5',0,-63,'coast'],
 ['bud5',18,7,'coast'],['wisp6',43,7,'coast'],['bud6',21,30,'coast'],
 ['ray5',40,-26,'coast'],['imp3',1,28,'coast'],['imp4',50,36,'coast']
]
export const GATES=[
 ['enter','field',15,2,'mine',0,8,'Enter the mine'],
 ['exit','mine',0,8,'field',15,2,'Return to Dawnwell'],
 ['ember','field',0,-63,'caldera',0,8,'Enter the Crucible'],
 ['emberExit','caldera',0,8,'field',0,-63,'Return to Starfall Rise'],
 ['sky','caldera',0,-40,'astral',0,8,'Ascend to Skyglass Vault'],
 ['skyExit','astral',0,8,'caldera',0,-40,'Return to the Crucible'],
 ['last','astral',0,-40,'heart',0,8,'Enter the Prime Cavern'],
 ['lastExit','heart',0,8,'astral',0,-40,'Return to Skyglass Vault'],
 ['duels','field',0,20,'arena',0,10,'Visit the duel court'],
 ['leaveCourt','arena',0,10,'field',0,20,'Return to Dawnwell'],
 ['ferry','field',54,2,'coast',0,14,'Sail to Mirrorhaven'],
 ['home','coast',0,14,'field',54,2,'Sail to Aurora Quay']
].map(([id,zone,x,y,to,tx,ty,verb])=>({id,zone,x,y,to,tx,ty,verb,range:2.45,name:ZONES[to].name,required:ZONES[to].required}))
export const NODES=Object.entries({
 field:[[-3,3],[6,-10],[3,-22],[18,2],[42,2],[3,27],[32,23],[5,-47],[-2,-58],[76,-26],[27,65],[11,-88]],
 mine:[[-3,1],[4,-24],[-16,-21]],caldera:[[-5,-11],[4,-23],[16,-3]],astral:[[-5,-11],[4,-23],[-16,-13]],
 coast:[[4,5],[12,7],[0,-29],[29,-14],[44,-1],[5,33],[39,30],[2,-58],[76,21],[24,64],[16,-88]]
}).flatMap(([zone,coords])=>coords.map(([x,y],i)=>({id:'vein_'+zone+'_'+i,zone,x,y,name:'Crystal cluster',verb:'Harvest crystals',range:2.15,amount:5+ZONES[zone].required*3,cooldown:30000})))
export const POWERS=[
 {id:'flare',damage:60,reach:7,duelDamage:34,name:'Solar Flare',color:'#ffbe45',cooldown:7500,required:0,detail:'Burn nearby foes in a golden nova.'},
 {id:'shield',duration:3000,name:'Prism Shield',color:'#43eaff',cooldown:11000,required:1,detail:'Wrap yourself in protective light.'},
 {id:'dash',distance:5,name:'Astral Dash',color:'#c483ff',cooldown:5000,required:2,detail:'Dash in your movement direction.'}
]
export const MISSIONS=[
 {id:'scout',zone:'field',x:3,y:-16,name:'Finn • Pathfinder',item:'essence',qty:3,reward:40,title:'Ghost lights',detail:'The bridge lamps have gone out. Bring Finn three Wild Essences.'},
 {id:'sage',zone:'field',x:49,y:2,name:'Auri • Lensmaker',item:'ore',qty:4,reward:52,title:'A window for the tide',detail:'Bring Auri four Gold Ore to mend the lighthouse lens.'},
 {id:'tide',zone:'coast',x:-3,y:7,name:'Neris • Navigator',item:'fish',qty:3,reward:54,title:'The homeward fleet',detail:'Three River Fish will feed the lost sailors of Mirrorhaven.'}
].map(m=>({...m,range:2.6,verb:'Speak to '+m.name.split(' ')[0]}))
export const PRIME={id:'prime',reward:250,xp:300,name:'Prime Lumina Crystal',zone:'heart',x:0,y:-29,range:3,verb:'Claim the Prime Lumina Crystal',color:'#ffd85c'}
export function arenaSafe(x,y){return Math.hypot(x,y)>=9}
export function sanctuary(p){
 if(Object.hasOwn(islands,p.zone))return true
 if(p.zone==='arena')return !p.pvp||arenaSafe(p.x,p.y)
 if(p.zone==='field')return (p.x<=18&&p.y>=0&&p.y<=21)||Math.hypot(p.x-49,p.y-2)<=8
 return p.zone==='heart'||(p.zone==='coast'&&Math.hypot(p.x,p.y-7)<=13)
}
export function passGate(x,y,zone,keys=0){
 return !GATES.some(g=>g.zone===zone&&keys<g.required&&Math.hypot(x-g.x,y-g.y)<.95)
}
export function questGoal(p){
 const g=GUARDIANS[p.keys||0]
 if(!g)return {...PRIME,detail:p.prime?'The Heart of Lumina shines again.':'Claim the Prime Lumina Crystal'}
 const relic=p.drops?.find(d=>d.tier===g.tier)
 if(relic)return {...relic,name:g.key,detail:'Walk into the beam to collect the '+g.key}
 return {...g,detail:'Defeat '+g.name+' and take the '+g.key}
}
export function nextGate(from,to){
 if(from===to)return null
 const seen=new Set([from]),queue=[[from,null]]
 for(const [zone,first] of queue)for(const gate of GATES){
   if(gate.zone!==zone||seen.has(gate.to))continue
   if(gate.to===to)return first||gate
   seen.add(gate.to);queue.push([gate.to,first||gate])
 }
 return null
}
