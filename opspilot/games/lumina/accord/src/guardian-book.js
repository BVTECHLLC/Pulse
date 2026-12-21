import {shoreBook,guarantee} from '../../vale/shoreBook.js'

// A first victory is enough for a trophy. Crests reward repeat hunts with
// local supplies. Their effect is economic, keeping combat power bounded.
const profile=(name,port,level,xp,trophy,shape,color,rare,chance,bonus,power,lore,tactic)=>
 ({name,port,level,xp,trophy,shape,color,rare,chance,bonus,power,lore,tactic})
export const guardianBook={
 briar:profile('Briar Matriarch','orchid',1,85,'First Blossom','crown','#f08eb9','Beekeeper’s ribbon',22,{honey:3},'3 honey',
  'A beekeeper nailed a lifeboat to the oldest pear tree. The roots sailed it home in spring, with a new queen asleep under the oars.',
  'Step back from the petal fan. Move close after the blossoms burst.'),
 colossus:profile('Vaultheart','ember',3,115,'Iron Marshal’s helm','crown','#ffb66e','Foundry stamp',20,{ore:5},'5 gold ore',
  'The last crew locked the furnace with their tools inside. At dawn the tools walked out in a suit of brass, still punching a shift card.',
  'Ignite the kegs beside the Marshal. Leave the blast radius before they go off.'),
 fallslord:profile('Nalu','falls',4,130,'Rainwing’s crest','wing','#71eac1','Raincatcher',19,{pearl:1},'1 moon pearl',
  'Nalu learned to carry rain beneath her wings when the bamboo withered. The valley still floods each time she lands.',
  'Sidestep the dive, then cross the first wave to avoid the rest.'),
 yule:profile('Briarhart','frost',5,125,'Solstice antlers','horn','#d4f8ff','Silver sleigh bell',18,{snowdropSeed:2},'2 snowdrop seeds',
  'The king wandered out in the longest night to bring lost rangers home. His antlers still hold the lamps they left behind.',
  'Run across the hail line. Save your roll for the late frost ring.'),
 admiral:profile('The Brass Admiral','gale',6,145,'Last watch anchor','anchor','#eac375','Powder warrant',17,{bomb:4},'4 fire flasks',
  'The Admiral traded tomorrow for one more tide to evacuate the city. His watch has been counting down the same fifteen minutes ever since.',
  'Cross the broadside lanes and strike during the reload.'),
 rimelord:profile('Skadi','rime',7,155,'Aurora tusk','fang','#87cdff','Blue iceheart',16,{potion:3},'3 healing tonics',
  'Skadi carved the first ice road with a single tusk. Every winter a second trail appears alongside it, made of unbroken glass.',
  'Dodge sideways through the ice lanes. Circle behind the tusk sweep.'),
 wyvern:profile('Cinderwing','caldera',8,135,'Prismatic pinion','wing','#ff996a','Ember plume',15,{orchidSeed:2},'2 orchid seeds',
  'Flint remembers a blue egg in the furnace and a glass roof that melted like snow. Every shard still reflects a different sky.',
  'Stay clear of the dive mark. Fight the wing before drawing the Titan.'),
 breaker:profile('Riftbreaker','caldera',9,165,'Faultline spire','horn','#d6a0ff','Seismic core',14,{starfruitSeed:2},'2 starfruit seeds',
  'Miners struck a seam that sang the warning chord back to them. It took three bells for anyone to realize the mountain was waking.',
  'Cut through a gap between fissures. A breaker during windup can interrupt a slam.'),
 oracle:profile('The Sunken Oracle','lagoon',10,175,'Choir shell','anchor','#7ee3ec','Pearlsong',13,{essence:6},'6 wild essence',
  'The Oracle keeps a ledger of ships that never returned. On still nights the drowned choir sings the names in reverse, calling sailors back to port.',
  'Leave the vortex and hold guard against the pulse that follows.'),
 cinderlord:profile('Varka','cinder',11,185,'Magma claw','fang','#ff8f79','Kiln banner',12,{shard:1},'1 crown shard',
  'Varka buries each piece of molten glass in the black sand. Beneath the beach lies a mosaic of the coast before the volcano rose.',
  'Slip behind the pincers. Watch for a delayed eruption on the second crack.'),
 solarlord:profile('Aurex','solar',13,205,'Regent’s sun','crown','#ffdb77','Regent’s seal',11,{crystal:35},'35 crystals',
  'The last regent paid Aurex a coin a day to watch over the court. After the palace sank, the cobra began minting its own.',
  'Stand between the spokes of the sun wheel. Close in after the first coil flashes.'),
 orbitlord:profile('Vesper','orbit',15,225,'Midnight armillary','star','#c6a7ff','Celestial bearing',10,{raidDust:5},'5 raid dust',
  'The astronomers built Vesper to steer a falling star away from the port. It obeyed. Each winter it must steer the star away again.',
  'Follow the rotating lanes, then roll diagonally through the eclipse.'),
 ...shoreBook
}

export {guarantee}
// Only the personal clear advances this clock. Saving and reopening a chest
// retains the same crest result even if two chests are opened out of order.
export const crestChance=(kind,tier=1)=>guardianBook[kind].chance+2*(tier-1)
export const bountyXP=(kind,tier=1)=>Math.round(guardianBook[kind].xp*(1+.18*(tier-1)))
export const bonusCrystals=(kind,tier=1)=>Math.round(guardianBook[kind].xp*.05*(tier-1))
export function bounty(p,kind,tier,roll=Math.random){
 const spec=guardianBook[kind],key='crest_'+kind
 const xp=bountyXP(kind,tier)+(p.inv.deepEye?5:0)
 const crystals=bonusCrystals(kind,tier)
 const ordinal=p.bosses[kind]
 const spoils={xp,crystals}
 p.xp+=xp
 if(ordinal===1)spoils.trophy=spec.trophy
 if(p.inv[key])spoils.extra=true
 else if(ordinal>=guarantee(spec.chance)||roll()*100<crestChance(kind,tier)){
  p.inv[key]=1
  spoils.crest=spec.rare
 }
 return spoils
}
export function claimBonus(p,c){
 const note=[]
 if(c.spoils?.crystals){
  p.inv.crystal+=c.spoils.crystals
  note.push('Tier bonus +'+c.spoils.crystals+' crystals')
 }
 if(c.spoils?.extra){
  const spec=guardianBook[c.kind]
  for(const [k,v] of Object.entries(spec.bonus))p.inv[k]=(p.inv[k]||0)+v
  note.push(spec.rare+' +'+spec.power)
 }
 return note.length?' · '+note.join(' · '):''
}
// Preserve the shared 100 + 40 per level curve. Reward patrols according to
// risk and depth. Short easy loops never match the deeper, armored patrols.
const xpByKind={wolf:16,wisp:19,brawler:20,archer:21,sapper:20,ray:24}
export function patrolXP(kind,tier=1,elite=false){
 return Math.round((xpByKind[kind]||22)*(1+.15*(tier-1))*(elite?1.75:1))
}
