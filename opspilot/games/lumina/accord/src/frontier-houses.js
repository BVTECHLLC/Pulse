import {inEarshot} from './earshot.js'
// Addresses are persistent. Always append new addresses, never re-order a street.
// Doors face the landing. The four houses beyond the tide line are occupied
// watchtowers (tree dwellings in Reedhaven), with their own stairs and shops.
import {frontierSolids} from './frontier-solids.js'

const trades=[
 // Profession, icon, two local workstations, stock, order of work, final search clue.
 ['Herbalist','FlaskConical','Herb rack','Copper still','potion','bramble','ab','Look beneath the copper coil.'],
 ['Smith','Hammer','Kiln','Anvil','ore','bomb','ab','Knock on the hollow base of the anvil.'],
 ['Grower','Sprout','Seed trays','Rain barrel','roseSeed','melonSeed','ba','Something rattles inside a seed tray.'],
 ['Innkeeper','Utensils','Oven','Pantry','fish','apple','ba','The oven has a loose brick.'],
 ['Clockmaker','Clock','Escapement','Chimes','fir','essence','ab','The fourth bell has a false clapper.'],
 ['Archivist','BookOpen','Folio stand','Chart drawer','pearl','wardDraught','ba','Run a claw under the drawer.'],
 ['Weaver','Shirt','Loom','Dye bath','honey','lilySeed','ba','There is a linen pouch in the shuttle.'],
 ['Light keeper','Sunrise','Beacon','Lens cradle','sonarFlare','scale','ba','A gold glint in the lens mount catches your eye.']
]
// Each master offers a distinct job. The order of the two workstations and
// the names of all raw materials used for deliveries are host-owned.
const streets={
 rime:[
  ['Blue Thaw','Vika','Frostbite','My sled team came back with ice between their toes.','Crush blue mint','Distill a paw balm'],
  ['Fang & Flint','Rune','Grip the ice','Our ice pilots skid on the first turn. Make a set of steel claws.','Heat the runners','Hammer four claws'],
  ['Snowdrop House','Anja','Glass roots','The first snowdrops split their pots last spring. Let’s grow them in ice.','Plant in the ice cups','Freeze a row of cups'],
  ['The Ninth Floe','Bjorn','A passenger short','An extra cub climbed off the ferry. I promised him a hot breakfast.','Bake the fish pie','Find the smallest pie dish','fish'],
  ['The White Minute','Siv','Watch change','Time stops when the fourth bell rings. Can we borrow a second?','Free the frozen gear','Wind the echo bell'],
  ['Tusk Archive','Iska','Footprints in blue','Each winter Skadi walks a new route. Mark the safest crossing.','Press the track print','Find the narrow pass'],
  ['Aurora Loom','Freya','Dawn scarves','The young pilots need a way to spot each other in a whiteout.','Weave a pilot scarf','Mix a luminous blue','essence'],
  ['Whalelight','Nils','A call below','Our lamp frightens the young whales. Filter its light through ice.','Send a soft pulse','Grind the frost lens']
 ],
 cinder:[
  ['Sootleaf','Tilla','Ash cough','Ash clouds are rolling down from the ridge. My miners need a clear breath.','Pick sweet sootleaf','Brew the miner’s tea'],
  ['Red Rivet','Brin','A cooler grip','My tongs melted right into the last casting. We need a longer pair.','Fire the ingot','Draw out the handles','ore'],
  ['Coal Garden','Neri','After the fire','The cinder lilies bloom only after a burn. Their ash must be cold.','Scatter lily bulbs','Douse the coals'],
  ['Copper Ladle','Pax','A mouth of fire','Varka once sneezed a spark into my hot sauce. Try my gentler recipe.','Roast the peppers','Peel a sweet apple','apple'],
  ['Second Spark','Dara','Shift whistle','One furnace cools when another wakes. Get them ticking together.','Link the wheels','Test the twin bells'],
  ['Basalt Press','Otto','Ink of stone','Someone cut a love letter into the lava. Make a print before the next flow.','Pull a charcoal print','Trace the fresh cracks'],
  ['Molten Thread','Roux','Fireproof','A fisher wants a net for the lava stream. Glass thread might hold.','Braid the glass net','Cool the new fibers'],
  ['Ash Lantern','Enna','Through the smoke','An ore barge is lost in the plume. Split the flame into two beams.','Light the twin fires','Fit a prism']
 ],
 falls:[
  ['Rainroot','Pia','Feather tonic','A rainwing with a bent feather is nesting under the eaves.','Strip a reed stem','Prepare a wing splint'],
  ['River Teeth','Jin','The snag','A flood left a log across the hatchery. Let’s make a saw.','Temper the blade','Cut river teeth'],
  ['Fern Ferry','Momo','Floating grove','We lose all our fruit trees in the floods. Start a floating orchard.','Tie down the saplings','Float a cedar raft','fir'],
  ['Tea & Timber','Bo','A rainy evening','My tea tastes like river water after a storm. Toast the leaves first.','Toast the tea','Unwrap the tea bricks'],
  ['Drip Clock','Sana','A measure of rain','Three drops mean rain. Four mean a flood. I lost count last night.','Set the water wheel','Ring the flood alarm'],
  ['Bamboo Ledger','Kei','Lost tributary','My mother ferried eggs upstream in a leaf. Help me record her path.','Bind the river atlas','Unroll the old sketch'],
  ['Kingfisher Silk','Yumi','Birdsong','The hatchlings sleep best under blue cloth. I owe the warden a dozen blankets.','Finish the canopy','Stir in berry juice','bramble'],
  ['Canopy Watch','Tao','Flight school','The chicks fly toward any light. Turn ours inland before their first leap.','Flash a green signal','Tilt the lens uphill']
 ],
 solar:[
  ['Saffron Sun','Samra','Cool sand','The dancers perform barefoot at noon. I can cool their steps with saffron.','Grind saffron','Blend a cooling oil'],
  ['Gilt Edge','Rafi','The broken scale','An old bronze scale from the palace weighs every pearl twice.','Melt the bent arm','Balance the weights'],
  ['Mosaic Seeds','Leila','A garden in stone','The vanished courtyard had a pattern of living gold. Let’s restore it.','Arrange sunflowers','Fill the channels'],
  ['Half Moon','Faris','Honey cakes','Dusk visitors ask for the cakes my grandmother served at dawn.','Glaze the cakes','Fold in the honey','honey'],
  ['Dial House','Yara','Noon shadow','A mirror sends the sundial backward. Reverse the clock instead.','Reverse the wheel','Sound the noon bell'],
  ['Sunken Stacks','Malik','The last regent','A water stain covers the regent’s name. Hold the page to the sun.','Copy the revealed name','Find the royal register'],
  ['The Golden Hem','Asha','Royal blue','Aurex sheds gilded scales. One will set the color in this sash.','Weave a court sash','Dissolve the scale','scale'],
  ['West Ray','Nour','Borrowed dawn','The court has no west window. Send the last light through the east gate.','Catch the sunset','Align the mirror']
 ],
 orbit:[
  ['Moonmilk','Elio','A cup of sleep','The night crew forgets to rest while Vesper is bright.','Clip moon petals','Steep a sleep draught'],
  ['Meteor Works','Lux','Weightless','My hammer floats when a comet passes. Give it a counterweight.','Soften the meteor','Shape a heavy ring'],
  ['Zero Garden','Iris','Three moons','The moon lilies open three times a night. Catch their dew at first light.','Sow the wet seeds','Bottle the first dew'],
  ['Little Comet','Puck','Tail of sugar','Travelers leave crumbs all over the sky bridge. Can we make sticky buns?','Fire the sugar glaze','Knead the dough'],
  ['Leap Second','Aster','Missing hour','The Star Engine skipped a tooth. A sliver of gold could replace it.','Fit a golden tooth','Chime the lost hour','ore'],
  ['Black Sky','Vega','The tiny star','A child gave me a chart no bigger than a thumbnail. I need a lens to read it.','Transcribe the tiny star','Polish a pearl lens','pearl'],
  ['Night Shuttle','Mirae','Dark between','A patch of black sky came loose. Stitch the constellations back into it.','Sew the star field','Prepare a midnight dye'],
  ['Last Orbit','Cosmo','Signal home','A ship vanished past the engine. Send a beam to guide its crew back.','Send three pulses','Focus on the far ring']
 ]
}
const wares={
 potion:[11,'HeartPulse','Restore health in battle'],bramble:[7,'Grape','Preserves and healing tonics'],
 ore:[11,'Pickaxe','Bindings and fire flasks'],bomb:[10,'Bomb','Explode powder stores'],
 roseSeed:[10,'Flower2','Grow roses for an arch'],melonSeed:[11,'Sprout','Plant a summer crop'],
 fish:[7,'Fish','Chowder and sonar flares'],apple:[11,'Leaf','Make a combat preserve'],
 fir:[16,'TreePine','Build a dock or make flasks'],essence:[12,'Sparkles','Shields and lunar bindings'],
 pearl:[45,'Moon','Upgrade your binding'],wardDraught:[35,'Shield','12 seconds of protection'],
 honey:[16,'Utensils','Winter tea and sonar flares'],lilySeed:[18,'Sprout','Grow moon lilies'],
 sonarFlare:[34,'Waves','90 seconds of improved fishing'],scale:[15,'Gem','Collect or sell at market']
}
const specialties={rime:'berrySeed',cinder:'pepperSeed',falls:'peaSeed',solar:'pumpkinSeed',orbit:'lilySeed'}
export const sealGifts={rime:'stored_brazier',cinder:'stored_banner',falls:'stored_sprinkler',solar:'stored_arch',orbit:'stored_dock'}
const souvenirs={rime:'Ivory',cinder:'Obsidian',falls:'Jade',solar:'Gilded',orbit:'Astral'}
const emblems=['phial','hammer','bud','ladle','gear','quill','spindle','lens']
const hues=['#53b797','#cb6459','#90b858','#cd8154','#61a6ca','#8367bc','#c95b8a','#dba24c']
const specials={berrySeed:13,pepperSeed:8,peaSeed:6,pumpkinSeed:13,lilySeed:18}

function address(port,index,entry,isle){
 const [name,keeper,quest,line,a,b,need]=entry
 const [role,icon,left,right,first,second,order,hint]=trades[index]
 const id='atelier-'+port+'-'+index,foot=frontierSolids[port][index]
 const door={id,name,action:'enter',x:foot.x,z:foot.z+foot.d/2+.92,range:1.78}
 // The owner and the two workstations are addressed by name including room.
 // Replaying a message outside that room can never act on the same fixture.
 const target=(slot,title,x,z,npc=false)=>({action:'frontier',id:id+'-'+slot,name:title,x,z,range:npc?2.48:1.88,npc,slot})
 const side=(index+isle)%2?1:-1,shift=(isle-2)*.4
 const resident=target('keeper',keeper,shift,-1.45,true)
 const stations={
  a:target('a',left,side*(3.62+shift*.4),-1.5+(index%4)*.74),
  b:target('b',right,-side*(3.62-shift*.4),1.31-(index%4)*.8)
 }
 // Aim walks into the clear central aisle, not behind the counter.
 // Workstations keep distinct physical centers for geometry and collisions.
 for(const q of Object.values(stations)){
  q.center=q.x
  q.x-=Math.sign(q.x)*.72
 }
 const stock=[first,second,specialties[port]===second?'roseSeed':specialties[port]]
 return {port,index,id,name,keeper,resident,stations,role,icon,quest,line,verbs:{a,b},order,need,stock,
  seal:souvenirs[port]+' '+emblems[index],hue:hues[index],door,foot,
  stash:[1,1,0,0,1,1,0,1][index]?'b':'a',hint,
  loot:['potion','ore','roseSeed','honey','essence','pearl','fir','sonarFlare'][index],
  scenery:[
   ['counter',shift,-1.72,2.24,.64],['keeper',shift,-2.48,.73,.8],
   ...Object.values(stations).map(q=>[q.name,q.center,q.z,1.6,1.5]),
   ['cabinet',3.62,-3.95,2.61,.72],['cabinet',-3.62,-3.95,2.61,.72]
  ]}
}
export const districtsByPort=Object.fromEntries(Object.entries(streets).map(([port,rows],isle)=>
 [port,rows.map((row,i)=>address(port,i,row,isle))]))
export const ateliers=Object.fromEntries(Object.values(districtsByPort).flat().map(h=>[h.id,h]))
export const atelier=id=>Object.hasOwn(ateliers,id)?ateliers[id]:null
export const indoorPoints=h=>[
 {x:0,z:4,action:'exit',name:'Leave '+h.name,range:1.8,id:'out'},
 h.resident,...Object.values(h.stations)
]
export const phase=(p,h)=>p.frontier?.[h.port]?.shops?.[h.index]||0
export const progressInTown=(p,port)=>districtsByPort[port].filter(h=>phase(p,h)>=3).length
export const sealCount=(p,port)=>districtsByPort[port].filter(h=>phase(p,h)===4).length
export function nextTask(p,h){
 const stage=phase(p,h)
 if(stage===0)return 'Meet '+h.keeper+' · '+h.role
 if(stage===1||stage===2)return h.verbs[h.order[stage-1]]
 return stage===3?'Search the workshop for a secret':'Seal collected · '+h.seal
}
export function offers(p,h){
 const complete=phase(p,h)>=3,receipt=p.frontier[h.port].receipt
 return h.stock.map((key,i)=>{
  const [price,sym,use]=wares[key]||[specials[key],'Sprout','Local seed for the home garden']
  const cost=complete?Math.ceil(price*.8):price
  return {key,cost,sym,use,item:'buy-'+i+'-'+receipt+'-'+cost}
 })
}
export function atelierAct(w,p,msg,ctx){
 const h=atelier(p.zone)
 if(!h||p.duel||p.arena||p.travel||!(p.hp>0))return
 const q=indoorPoints(h).find(q=>q.action==='frontier'&&q.id===msg.id)
 if(!q||!(Math.hypot(p.x-q.x,p.z-q.z)<=q.range+.12||inEarshot(p,q)))return 'Step closer first.'
 const stage=phase(p,h),slot=q.slot
 const advance=(type,text)=>{
  p.frontier[h.port].shops[h.index]=stage+1
  w.rewardCheckpoint=true
  ctx.emit?.({type,who:p.id,to:p.id,zone:p.zone,x:q.x,z:q.z})
  return text
 }
 if(q.npc){
  if(!stage&&msg.item==='begin')return advance('talk',h.quest+' · '+h.verbs[h.order[0]])
  const offer=offers(p,h).find(o=>o.item===msg.item)
  if(!offer)return
  const {key,cost}=offer
  if(!(p.inv.crystal>=cost)||(p.inv[key]||0)>=1e9)return 'Check your pack and crystals.'
  if(p.frontier[h.port].receipt===Number.MAX_SAFE_INTEGER)return
  p.frontier[h.port].receipt++
  p.inv.crystal-=cost
  p.inv[key]=(p.inv[key]||0)+1
  ctx.progress?.(p,'buy',key)
  w.rewardCheckpoint=true
  ctx.emit?.({type:'ui',to:p.id,who:p.id,zone:p.zone,x:q.x,z:q.z})
  return h.name+' · Purchase packed · −'+cost+' crystals'
 }
 if(stage===3&&msg.item==='search'){
  if(slot!==h.stash)return 'No luck here. '+h.hint
  const gift=sealCount(p,h.port)===7?sealGifts[h.port]:null
  if((p.inv[h.loot]||0)>=1e9||gift&&(p.inv[gift]||0)>=1e9||p.inv.crystal>1e9-5)return 'Make room in your pack first.'
  if(gift)p.inv[gift]=(p.inv[gift]||0)+1
  p.inv[h.loot]=(p.inv[h.loot]||0)+1
  p.inv.crystal+=5
  return advance('chest',h.seal+' · +5 crystals · '+(gift?'Home gift unlocked':'Secret found'))
 }
 if((stage!==1&&stage!==2)||slot!==h.order[stage-1]||msg.item!=='work-'+stage)return
 if(stage===1){
  if(h.need){
   if(!(p.inv[h.need]>=1))return 'Collect the missing ingredient first.'
   p.inv[h.need]--
  }
  return advance('gather',h.verbs[h.order[1]]+' · '+h.stations[h.order[1]].name)
 }
 if(p.inv.crystal>1e9-(h.need?16:9))return 'Make room in your wallet.'
 p.inv.crystal+=h.need?16:9
 p.xp+=h.index<4?12:20
 ctx.progress?.(p,'quest',h.id)
 return advance('quest',h.quest+' complete · Trade discount earned')
}
