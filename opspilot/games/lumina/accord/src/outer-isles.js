// Landing coordinates face each island's open southern channel.
// Beacon rewards and mooring locations are deliberately independent.
export const outports={
 rime:{r:15,name:'Rimegate',route:'K',rating:3,x:-251,z:-94,icon:'Snowflake',hue:'#619dc4',
  description:'Follow the lanterns across the glacier and find the missing bell notes.',
  boss:'rimelord',guardian:'Skadi · Glacier Tusk',relic:'ivoryChime',title:'Ivory chime',
  power:'Gain a healing tonic every 8 enemy defeats.',tactic:'Step out of the ice lanes and dodge the tusk sweep.',
  drops:{crystal:42,shard:2,potion:3,ore:3},prizes:['Ice bead','Glacier horn','Carved ice key','Northern coronet','Voice of the Aurora']},
 cinder:{r:15,name:'Cinder Maw',route:'L',rating:4,x:249,z:-67,icon:'Flame',hue:'#ac5755',
  description:'Cross the black glass shore and stand against the volcano’s guardian.',
  boss:'cinderlord',guardian:'Varka · Magma Claw',relic:'magmaCore',title:'Magma core',
  power:'Open any guardian chest for two extra fire flasks.',tactic:'Sidestep fiery volleys and move behind the pincers.',
  drops:{crystal:49,shard:3,bomb:4,ore:5},prizes:['Ember tile','Scoria hook','Varka’s stinger','Obsidian mantle','Crown of the Caldera']},
 falls:{r:17,name:'Jade Falls',route:'M',rating:2,x:-178,z:143,icon:'Waves',hue:'#299783',
  description:'Search the riverside village and the bamboo groves beneath the falls.',
  boss:'fallslord',guardian:'Nalu · Rainwing',relic:'jadeWing',title:'Rainwing pin',
  power:'Receive one extra pearl on every perfect reel at sea.',tactic:'Keep clear of the dive line. Slip between feather strikes.',
  drops:{crystal:37,shard:2,pearl:3,honey:3},prizes:['River reed','Bamboo chime','Mist plumage','Cascade fan','Jade Wings of Rain']},
 solar:{r:17,name:'Sunken Court',route:'N',rating:4,x:183,z:151,icon:'Sun',hue:'#ad844a',
  description:'Trace the lost court through gilded ruins and face its royal guard.',
  boss:'solarlord',guardian:'Aurex · Gilded Cobra',relic:'solarCoin',title:'Sun sovereign',
  power:'Collect ten extra crystals from every guardian chest.',tactic:'Dodge the fangs and leave the sunburst circles.',
  drops:{crystal:60,shard:3,pearl:2,scale:4},prizes:['Sun token','Palace seal','Hood of gold','The regent’s mirror','Last Sun of Aurex']},
 orbit:{r:13,name:'Starwatch',route:'O',rating:4,x:0,z:164,icon:'Moon',hue:'#7863aa',
  description:'Visit the observatory and walk beneath the rings of the Star Engine.',
  boss:'orbitlord',guardian:'Vesper · Star Engine',relic:'orbitLens',title:'Vesper’s prism',
  power:'Gain two extra raid dust from every guardian chest.',tactic:'Follow the gaps between rotating beams. Keep moving when the comets fall.',
  drops:{crystal:54,shard:4,essence:6},prizes:['Night mote','Star chart','Orbital key','Moonlit armillary','Heart of the Firmament']}
}
export const outerRewards=Object.fromEntries(Object.entries(outports).map(([id,d])=>[id,{...d,name:d.guardian}]))
export const unlockedTier=(p,port)=>Math.min(5,Math.max(1,Number.isInteger(p.caveTiers?.[port])?p.caveTiers[port]:1))
