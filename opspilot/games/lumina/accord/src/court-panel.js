import {bellRooms,bellPoints,bellHint,bellLenses,bellStage,rescued,pressure,routing,paired,courtOpen,restored} from './bellspire.js'
import {ionaStance,ionaKit} from './iona.js'
import {icon} from './icons.js'

// The journal reads the same personal seals as the doors. No marker grants a
// seal, selects a beam or starts combat. Every move still uses normal walking.
const has=(p,id)=>!!p.catalog?.['bell:'+id]
const orders={strike:['Swords','Strike'],guard:['Shield','Guard'],rest:['Moon','Rest']}
export function chapters(p){
 const free=rescued(p),stage=bellStage(p),printed=has(p,'print'),balanced=has(p,'balance')
 return [
  [free||stage===3,'Hall of Hours',free||stage===3?'The three bells sound together.':'Ring the bells from sunrise to sunset. '+stage+' of 3 heard.'],
  [free,'Midnight Belfry',free?'Princess Iona joined your party.':has(p,'key')?'Use Minutehand’s key at the northern ward.':'Take the key from Captain Minutehand.'],
  [printed,'Drowned Registry',printed?'The copy says Number 47 was occupied.':'Take the west stair. Match a shirt to a house and print the page.'],
  [balanced,'Tide Engine',balanced?'The cage lift is running.':has(p,'spindle')?'Balance the valves at six. Current pressure '+pressure(p)+'.':'Defeat Caisson and recover the spindle.'],
  [courtOpen(p),'Lantern Crown',restored(p)?'Both lights shine over the harbor.':courtOpen(p)?(routing(p)==='homes'?'The west beam drains Glass Lane.':'The east beam guides the hospital boats.'):'Decide who gets the first light. You can change the beam at either relay.'],
  [restored(p),'Court of Hours',restored(p)?'The thirteenth hour belongs to the harbor.':paired(p)?'Bring the hour to the throne.':has(p,'seal')?'Turn the dial for your beam. Iona takes the other.':'Take the east gate and defeat the Collector.']
 ]
}
export function nextStep(p){
 if(restored(p))return 'The thirteenth hour is yours'
 const next=chapters(p).find(([done])=>!done)
 return next?.[1]||'Bellspire Castle'
}
export function courtLink(p,tile){
 const order=orders[ionaStance(p)][1]
 return tile('court','Castle',rescued(p)?'Princess Iona · '+order:'Bellspire Castle',rescued(p)?
  (restored(p)?'Crowned · Companion orders':'Companion orders · '+nextStep(p)):'Rescue the princess · '+nextStep(p))
}
export function courtMarker(p){
 const at=p.zone
 const id=(()=>{
  if(at==='bellspire')return restored(p)?'warden':'gate'
  if(at==='gearhall')return restored(p)?'return':courtOpen(p)?'eastgate':rescued(p)?'weststair':['dawn','noon','dusk','stairs'][bellStage(p)]
  if(at==='belfry')return rescued(p)?'return':has(p,'key')?'iona':null
  if(at==='registry')return has(p,'print')?'engine':!has(p,'chit')?'chit':!has(p,'plate')?'plate':'print'
  if(at==='tideworks')return has(p,'balance')?'crown':has(p,'spindle')&&pressure(p)===6?'balance':null
  if(at==='lanterncrown')return !rescued(p)||restored(p)?'shortcut':courtOpen(p)?'eastgate':'brief'
  if(at==='hourcourt')return restored(p)||!courtOpen(p)?'return':!has(p,'seal')?null:paired(p)?'throne':routing(p)==='homes'?'housedial':'boatdial'
 })()
 return id&&bellPoints(p).find(q=>q.id===id)
}
function insignia(count){
 const ticks=Array.from({length:12},(_,i)=>'<path transform="rotate('+i*30+')" d="M0 -40V-34" stroke="'+(i<count*2?'#ffdc92':'#578796')+'"/>').join('')
 return '<svg class="hour-face" aria-hidden="true" viewBox="-48 -48 96 96"><circle r="45" fill="#11283d" stroke="#dbbc78"/><circle r="30" fill="#1d4657" stroke="#488c93"/><g stroke-width="3" stroke-linecap="round">'+ticks+
  '</g><path fill="#ffdc92" d="M-20 -9L-8 -3L0 -16L8 -3L20 -9L15 9H-15ZM-15 12H15V15H-15Z"/><path fill="#116b76" d="M0 -6L4 1L0 6L-4 1Z"/><circle r="3.4" cy="-18" fill="#8affe5"/></svg>'
}
export function courtPanel(p,tile){
 const route=chapters(p),count=route.filter(q=>q[0]).length,free=rescued(p),done=restored(p)
 const top=free?'Princess Iona':'The royal clockmaker',stance=ionaStance(p),kit=ionaKit(p)
 const lead=done?'Crowned companion':free?'Battle companion':'Midnight Belfry'
 const intro=done?(p.catalog?.['bell:paired']==='homes'?'“We hung a lamp on every dry step. From the sea it looked like a second sky.”':'“The first boat came back for us. Then the second. By dawn we had a street full of oars.”'):
   !free?'Iona stopped the clock when she saw a light in a house marked empty. The tide froze with her.':
   stance==='rest'?'“I’ll keep the kettle on. Call when you’re ready.”':
   p.zone==='hourcourt'?'“He kept the last hour in a clock with two keys. Good thing there are two of us.”':
   has(p,'print')?'“The crown on that order is my father’s. The handwriting isn’t.”':
   '“I know the hour I stole. I can show you the street it saved.”'
 let html='<section class="hour-lead">'+insignia(count)+'<div><small>'+lead+'</small><h3>'+top+'</h3></div><p>'+intro+'</p></section>'
 if(free){
  html+='<div class="hour-orders" role="group" aria-label="Companion stance">'+Object.entries(orders).map(([key,[glyph,label]])=>
    '<button data-go="order-'+key+'" aria-pressed="'+(key===stance)+'" '+(p.duel||p.arena?'disabled':'')+'>'+icon(glyph,17)+label+'</button>').join('')+'</div>'
  const note=p.duel||p.arena?'Orders are locked during matches.':stance==='rest'?'Choose Strike for damage or Guard for earlier healing. Iona stays in your party while resting.':
    stance==='guard'?'Guard favors earlier, stronger healing.':'Strike favors stronger attacks.'
  html+='<p class="hour-note">'+note+'</p>'
  if(stance!=='rest')html+='<div class="hour-moves"><div>'+icon('Sun',18)+'<span><b>Sunbolt</b> · '+kit.damage+' damage every '+kit.boltCD+'s to a foe you hit</span><strong id="bolt-time"></strong></div>'+
   '<div>'+icon('HeartPulse',18)+'<span><b>Second Wind</b> · +'+kit.heal+' HP at '+Math.round(kit.threshold*100)+'% health or lower, every '+kit.healCD+'s</span><strong id="heal-time"></strong></div>'+
   '<div>'+icon('Sailboat',18)+'<span><b>Broadside</b> · +'+kit.naval+' damage on a pirate hit every 3s</span></div></div>'+
   '<p class="hour-note">Iona fights monsters and pirates. She sits out player battles.</p>'
 }
 const mark=courtMarker(p)
 html+='<div class="hour-title"><h3>Bellspire Castle</h3><b>'+count+' / 6</b></div>'
 if(mark)html+=tile('court-walk','Footprints',mark.name,bellHint(p))
 if(p.zone==='lanterncrown'&&free&&!done){
  html+=tile('court-homes','House','West · Drain Glass Lane','Walk to the homes relay. The pilot light will go dark.')+
   tile('court-pilots','Sailboat','East · Guide the hospital boats','Walk to the pilots relay. The street will flood.')
 }
 if(!mark){
  if(bellRooms[p.zone])html+=tile('map','Map','Open the floor map',bellHint(p))
  else if(p.zone==='sea')html+=tile('route-bellspire','Sailboat','Chart a course to Bellspire','Sail north past Frostpine.')
  else if(p.arena)html+=tile('arena','Shield','Arena options','Leave the arena to travel.')
  else if(p.zone==='harbor'||p.zone==='settlement'||p.zone==='glassfin'||p.zone==='wicklight')html+=tile('boat','Sailboat','Free Sail','At sea, choose Bellspire on the chart.')
  else html+=tile('map','Map','Find your way to the dock','Take Free Sail, then choose Bellspire on the chart.')
 }
 const next=nextStep(p)
 html+='<ol class="hour-steps">'+route.map(([cleared,room,task],i)=>
  '<li class="'+(cleared?'done':room===next?'next':'')+'"><i>'+(cleared?icon('Check',15):i+1)+'</i><span><b>'+room+'</b><small>'+task+'</small></span></li>').join('')+'</ol>'
 html+='<p class="hour-note">'+(done?'Crowned · Sunbolt gains 4 damage, Second Wind restores an extra 5% of maximum health and Broadside gains 4 damage.':'Return the hour at the throne to strengthen all three abilities permanently.')+'</p>'
 if(done&&has(p,'lenses'))html+=tile('shipyard','Clock','Iona’s Watch · Earned','Visit the shipyard to fit the royal clock sail.')
 else html+=tile('map','Gem',has(p,'lenses')?'Sen’s beacon restored':'Optional · Beacon lenses · '+bellLenses(p)+' / 2',has(p,'lenses')?'Finish the Court of Hours for Iona’s Watch.':'Hunt Mirrorwing on Glassfin and the Lamplighter on Wicklight. Bring both lenses to Sen. Restore the throne and beacon to earn Iona’s Watch.')
 html+=tile('journal','BookOpen','Quest journal')
 return html
}
export function updateOrderTimers(p,find){
 for(const [id,k] of [['bolt-time','ionaBolt'],['heal-time','ionaHeal']]){
  const label=find(id)
  if(!label)continue
  const left=Math.ceil(p.cd?.[k]||0)
  const text=left>0?left+'s':'Ready'
  if(label.textContent!==text)label.textContent=text
 }
}
