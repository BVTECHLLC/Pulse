// The realm imports this file directly. Harbor bundles it into the guide so
// its drop chances and the authoritative Nine Shores rolls cannot diverge.
const shore=(name,region,level,xp,gold,trophy,shape,color,rare,chance,resource,power,lore,tactic)=>({
 name,region,level,xp,gold,trophy,shape,color,rare,chance,lore,tactic,shores:true,resource,power
})
export const shoreBook={
 stag:shore('Briarhart of Dawnwell','Dawnwell Vale',1,45,15,'Verdant bell','horn','#7de79d','Bell keeper’s clasp',24,'potion','1 healing tonic',
  'Orra tied a brass bell to a young stag after the thaw. Its echo now opens a gate beneath the hills.',
  'Watch for the ground circle, retreat and come back for the Verdant Keystone.'),
 golem:shore('Vaultheart of the Deep','Gilded Deep',4,95,52,'Cobalt keystone','crown','#6ccaff','Deep vein brooch',21,'ore','1 gold ore',
  'The miners wound a cobalt spring to keep the floodgates shut. Vaultheart stands at the wheel, listening for a knock from below.',
  'Break the cast with Stillstorm or step outside the warning ring.'),
 drake:shore('Cinderwing of the Crucible','Ember Crucible',7,140,76,'Crimson sail','wing','#ff9384','Crucible pin',9,'pearl','1 moon pearl',
  'The drake nests in a crock of charcoal. Where its tail touches the kiln, the potters find a line of red glass.',
  'Use the edge of your range. Move as soon as the circle lights up.'),
 seraph:shore('Veyra, the Last Star','Skyglass Vault',12,260,120,'Astral crown','star','#cbadff','Last light',8,'shard','1 crown shard',
  'Veyra lent the harbor its first guiding star. The last fragment waits in a lantern at the far end of the vault.',
  'Save your interrupt for a cast you cannot escape. Take the Astral Keystone home.')
}
export const guarantee=chance=>Math.ceil(150/chance)
export function shoreVictory(p,kind,roll){
 const spec=shoreBook[kind],hunts=p.tasks.hunts??={}
 const rec=hunts[kind]??={wins:priorWins(p,kind),crest:false}
 rec.wins++
 const message=rec.wins===1?[spec.trophy+' trophy']:[]
 if(rec.crest){p[spec.resource]=(p[spec.resource]||0)+1;message.push('+'+spec.power)}
 else if(rec.wins>=guarantee(spec.chance)||roll<spec.chance){
  rec.crest=true
  message.push(spec.rare+' · crest found')
 }
 return message
}
// Project the oldest reliable evidence (claimed keystones or recorded
// victories) too. This never pays old gold or experience a second time.
function priorWins(row,kind){
 const tier=Object.keys(shoreBook).indexOf(kind)+1
 return Math.max(Number(row.keys>=tier),row[kind]||0)
}
export function projectHunts(p,row){
 for(const kind of Object.keys(shoreBook)){
  const rec=row.tasks?.hunts?.[kind]
  const wins=Math.max(priorWins(row,kind),rec?.wins||0)
  if(wins){
   p.bosses??={}
   p.bosses[kind]=Math.max(p.bosses[kind]||0,wins)
  }
  if(rec?.crest)p.inv['crest_'+kind]=1
 }
}
