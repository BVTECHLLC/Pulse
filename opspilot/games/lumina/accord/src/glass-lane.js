// Both sides of each station have a surviving witness. The one to the west
// records what was shipped. The one to the east records who paid for it.
const testimony={
 settlement:['Laundry line','A shirt has been let out at the shoulders six times. Inside the collar, in ink that survived the sea, someone wrote 47 Glass Lane.','Lodge bench','A carpenter has cut the legs to four different lengths. In the lower streets every floor leans toward the drain.'],
 gale:['Pay bell','Four brass teeth are missing from the dial. The workers still have to pull the chain through the gap.','Red float','A pilot has scratched a boatful of names under the red paint. The Admiralty counted this run as empty. Finch is last on the list.'],
 wicklight:['Kiln invoice','Six hours billed, one delivered. The other five went down a pipe marked FLOOD RELIEF. The arrow points away from Honeybell.','Cold oven','A little bronze pan spins on the exhaust. Three villages still send their flatbread here at low tide.'],
 glassfin:['Diver’s glove','The fingers are quilted with lead. Clear ice gives back the last sound you made against it.','Split lens','Two beams through a single crack. One falls on the channel, the other on a flight of steps below the water.'],
 bellspire:['Intake grille','A comb, three buttons and a tooth from a child’s wooden saw. The pumps draw from somewhere people live.','Watch slate','Sen has entered a lamp failure every midnight. Opposite each entry an unfamiliar hand has written, “Thank you.”'],
 orchid:['Pollen trap','Moths gathered in a perfect line over the drowned road. Lark traced the line onto sailcloth before sunrise.','Bell flower','At eleven the flowers close. At eleven they close again. A bee sleeps through the second shift.'],
 ember:['Powder warrant','The last blast had two fuses. The Guild paid for one. The second bears the small blue stamp of a lamp inspector.','Three nails','Three white nails mark a safe doorway. These have been pulled out and driven into a raft.'],
 caldera:['Listening stool','Sit here, the Wardens say, with both feet off the ground. The first knock you hear belongs to the quarry. The second is an answer.','Blue tile','Its underside bears the maker’s thumbprint twice. A second firing would have cracked the glaze.'],
 frost:['Return trail','Two sets of tracks cross the snow, one walking backward. The Rangers count smoke on the way out and cold chimneys on the way home.','Parcel sled','A medicine crate stands on each runner. The runners are marked Port and Starboard in a pilot’s careful hand.'],
 lagoon:['Drowned choir','A moon ray mouths a counting rhyme. On forty-seven it stops to listen.','Salt organ','One pipe smells of laundry soap. Its lowest note makes the iron gates in Honeybell shake.'],
 rime:['Ice register','At the first thaw the ledger floated to the surface, dry inside. Every space for a tenant had been waxed shut.','Ranger’s mitten','A pilot embroidered a blue cross on the thumb. Hold it against the horizon to measure the reach of the hospital light.'],
 cinder:['Glass mould','The same mould fits a lens and a dinner plate. On the day of the flood the foundry stopped taking orders for plates.','Foundry token','One basket of cooling slag bought a family an hour beside the kilns. Half the tokens have been sawn in two.'],
 falls:['Bamboo scale','Each knot marks a winter flood. For the last six years the knots have grown closer together.','Cradle hook','The hook fits a windowsill. The basket beneath it holds a dozen little life belts woven from river reeds.'],
 solar:['Court roll','A clerk struck out every house without a deed. The fine for failing to light the stairs was left intact.','Gold weight','A single warm coin holds the scale level against a bowl of seawater. The balance tips when the beacon turns.'],
 orbit:['Transit chart','The stars crossed the meridian on time. The only clock that lost an hour was the one the ferrymen used.','Night spool','The watch sent six flashes to the harbor. Five came back from below the waterline.']
}
export const stations=Object.entries(testimony).flatMap(([zone,pair],i)=>[-1,1].map((side,j)=>({
 zone,side,id:zone+(j?'-east':'-west'),name:pair[j*2],text:pair[j*2+1],x:31*side,z:7-((i+2*j)%4)*6,
 shape:(i+j)%3,action:'witness',range:2.6
})))
export const readMark=(p,q)=>!!p.catalog?.['station:'+q.id]
export const stationCount=p=>stations.filter(q=>readMark(p,q)).length
export const stationPoints=p=>stations.filter(q=>q.zone===p.zone).map(q=>({...q,name:(q.side<0?'West · ':'East · ')+q.name+(readMark(p,q)?' ✓':'')}))
export function witness(w,p,q,ctx){
 if(readMark(p,q))return q.text
 p.catalog['station:'+q.id]=true
 const total=stationCount(p)
 p.inv.crystal+=3
 if(total===stations.length)p.inv.prismglass=(p.inv.prismglass||0)+5
 w.rewardCheckpoint=true
 ctx.emit({type:'quest',zone:p.zone,who:p.id,x:q.x,z:q.z})
 return total===stations.length?'All 30 testimonies · +5 prism glass':'Copied to Glass Lane · '+total+'/'+stations.length+' · +3 crystals'
}
export const evidence=[
 ['case:finch','Pilot’s Hook','The point turns inward, blunted with a little silver cap. Below the grip a row of small teeth has been filed into the steel. Each tooth fits the catch on a different bedroom window.'],
 ['bell:plate','Brass Doorplate 47','The back bears the seal of the water office. They knew the number well enough to send a bill.'],
 ['bell:chit','Laundry Chit 47','One good shirt, two cuffs turned, starch paid. A smaller hand has added, “Please leave it upstairs.”']
]
const source={
 mira:['A shirt for Number 47','I let that collar out every winter. Find the laundry line west of Willowstead, then take the west stair at Bellspire. I want to see what they printed over our address.',
  [['Check the west laundry line in Willowstead','station:settlement-west'],['Print the erased register at Bellspire','bell:print']],
  'I thought I’d put my name back first. But look. There’s a whole page of lodgers. Pass me that pen.'],
 finch:['An empty boat','They paid me to tow an empty boat from Galehaven. Thirty hands helped me pull it in. Find my red float on the east headland. Take a Blackwake patrol’s record to prove the run.',
  [['Read the red float east of Galehaven','station:gale-east'],['Defeat any Blackwake patrol','corsair']],
  'Keep my hook. I went through every window on that street. The captain called it burglary till I brought his mother aboard.'],
 pearl:['Five hours short','My light works underwater. Theirs ought to. Follow the invoice west of Wicklight and the split lens east of Glassfin, then set the beam at Lantern Crown.',
  [['Read the west kiln invoice on Wicklight','station:wicklight-west'],['Inspect the east lens on Glassfin','station:glassfin-east'],['Choose a beam at Lantern Crown','bell:route']],
  'You know who’s in the dark now. Good. The rest of us can take turns carrying a lamp.']
}
export const caseIds=Object.keys(source)
export function caseFile(p,id){
 if(!Object.hasOwn(source,id))return
 const [title,story,steps,end]=source[id],c=p.catalog||{}
 const done=!!c['case:'+id],started=!!c['lead:'+id]
 const missing=steps.find(([,key])=>key==='corsair'?!Object.keys(c).some(k=>k.startsWith('corsair:')&&c[k]):!c[key])
 const ready=started&&!done&&!missing
 const closing=id==='pearl'&&c['bell:finale']?'One lamp for the crossing and one for the doorstep. Tonight we have both.':end
 return {title,story,started,done,ready,next:!started?'Ask about Glass Lane':done?'Filed':missing?.[0]||'Return with the evidence',key:missing?.[1],
  answer:done?closing:!started?story:ready?'You found it. Let me see.':story+' '+missing[0]+'.'}
}
const lines={
 pipkin:'Pay the roots, they say. Six bags of spent shards went under this bed. I know because the peas keep tapping six times against the glass.',
 clove:'I serve supper twice at eleven. On the second sitting I leave the salt off. The rowers get enough on the way here.',
 flint:'The Doorplate Office wanted me to melt down forty-seven. I sent back a lump of slag. One good thing about horns. Nobody asks twice.',
 lark:'A lamp for every crossing. Our mistake was letting the lamp office decide what counted as a crossing.',
 rosie:'Don’t whistle over dry steps. My gran did it once and all the stairwells sang back.',
 ivo:'Four jumps of a quarter hour on the quay clock. My wings recorded one uninterrupted night. Somebody owes me four tea breaks.'
}
export function testimonyLine(p,id){
 if(id==='pearl'&&p.catalog?.['case:pearl']&&p.catalog?.['bell:finale'])return p.catalog['bell:paired']==='homes'?
 'I held a lantern up to the kitchen window. A whole line of boats followed me home.':
 'The pilot came in for my mother. Stayed to mend her steps, too.'
 if(id==='pearl'&&p.catalog?.['case:pearl'])return p.catalog['bell:route']==='homes'?
 'I can see the bottom step again. I’m taking my light out to the hospital boats tonight.':
 'The hospital boats can see the bar. I’ve hung my own light over the flooded steps so the night shift can wade home.'
 return caseFile(p,id)?.answer||lines[id]
}
export function recordTestimony(p,id){
 const file=caseFile(p,id)
 if(!file||file.done)return
 p.catalog??={}
 if(!file.started)p.catalog['lead:'+id]=true
 else if(file.ready){
  p.catalog['case:'+id]=true
  p.inv.crystal+=24
  p.xp+=30
 }
}
