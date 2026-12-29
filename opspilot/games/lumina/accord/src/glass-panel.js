import {caseIds,caseFile,stations,evidence,readMark,stationCount} from './glass-lane.js'
import {villagers} from './town.js'
import {zones} from './map.js'
import {bellRooms} from './bellspire.js'

const closed=(title,body)=>'<details><summary><span>'+title+'</span></summary><article>'+body+'</article></details>'
export function glassLink(p,tile){
 const done=caseIds.filter(id=>caseFile(p,id).done).length
 return tile('glass','BookMarked','Glass Lane · The Borrowed Hour',done+' / 3 cases · '+stationCount(p)+' / 30 testimonies')
}
function guidance(p,id,f,tile){
 if(f.done)return ''
 if(!f.started||f.ready)return p.zone==='harbor'?tile('lead-'+id,'MessageCircle','Walk to '+villagers[id].name):tile('route-harbor','Anchor','Return to Honeybell')
 if(f.key==='corsair')return p.zone==='sea'?tile('map','Map','Find a red patrol flag'):tile('boat','Sailboat','Set out from the pier')
 const note=stations.find(q=>'station:'+q.id===f.key)
 const target=note?.zone||'bellspire'
 if(note&&target===p.zone)return tile('station-'+note.id,'MapPin','Walk to '+note.name)
 if(bellRooms[p.zone]||p.zone==='bellspire')return tile('map','Castle','View local stairs and exits')
 if(p.zone!=='sea'&&zones[target]?.sailOnly)return tile('boat','Sailboat','Free Sail to the north','Open the chart at sea, then select '+zones[target].name)
 return tile('route-'+target,'Ship','Travel to '+zones[target].name)
}
export function glassPanel(p,tile){
 let h='<section class="casebook"><small>HONEYBELL  /  LOST ADDRESSES</small><h3>Who lived at Number 47?</h3><p>The harbor rolls call it a pump house. Somebody kept sending it clean shirts.</p></section>'
 for(const id of caseIds){
  const f=caseFile(p,id)
  h+='<h3>'+f.title+'</h3><p><b>'+villagers[id].name+' · </b>'+f.next+'</p>'
  if(f.started)h+='<blockquote>'+f.answer+'</blockquote>'
  if(!f.done)h+='<p>24 crystals · 30 XP'+(id==='finch'?' · Pilot’s Hook':'')+'</p>'
  h+=guidance(p,id,f,tile)
 }
 h+='<h3>Objects in evidence</h3>'
 for(const [key,title,line] of evidence)h+=p.catalog?.[key]?closed(title,'<p>'+line+'</p>'+(key==='case:finch'?'<p>Two extra scrap from each remaining Blackwake patrol.</p>':'')):'<p>Sealed · '+(key==='case:finch'?'Finch’s case':'Drowned Registry')+'</p>'
 h+='<h3>Headland archive · '+stationCount(p)+' / '+stations.length+'</h3><p>Each station pays three crystals. Copy all thirty for five prism glass. Find them on the east and west edges of each island map.</p>'
 for(const q of stations.filter(q=>q.side<0)){
  const pair=stations.filter(a=>a.zone===q.zone)
  h+=closed(zones[q.zone].name+' · '+pair.filter(a=>readMark(p,a)).length+'/2',pair.map(a=>{
   const side=a.side<0?'West':'East'
   return '<p><b>'+side+' · '+a.name+'</b></p>'+(readMark(p,a)?'<blockquote>'+a.text+'</blockquote>':a.zone===p.zone?tile('station-'+a.id,'MapPin','Walk to station'):'<p>Unrecorded</p>')
  }).join(''))
 }
 h+='<h3>The insurance hearing</h3>'
 h+=closed('The official finding','<p>Blackwake stole the last hour. The clockmaker stopped the year to prevent a second flood. The Office of Lamps certifies no registered home was lost.</p>')
 if(p.catalog?.['bell:print'])h+=closed('The missing page','<p>The Office struck Glass Lane off the housing roll before the storm. Every quarter hour the crystal repeats one ebb. Each turn of the beacon sends the sea back down the same street. The station marked FLOOD RELIEF belongs to the shipping channel.</p>')
 if(p.catalog?.['bell:finale'])h+=closed('The thirteenth hour',
  '<p>Glass Lane, Number 47. Occupied. Princess Iona signs the register with her trade, clockmaker. Underneath, someone adds a bill for thirteen hours at the ordinary rate.</p>'+
  (p.catalog['bell:paired']==='homes'?'<p>The wash crews went first. When the steps dried, they carried lamps down to guide the hospital boats in.</p>':
   '<p>The pilots went first. As soon as they landed the patients, they rowed back for the families on Glass Lane.</p>')+
  '<p>Both clocks run now. At Lantern Crown you can choose who takes first watch.</p>')
 else if(p.catalog?.['bell:route'])h+=closed('The current beam',p.catalog['bell:route']==='homes'?'<p>Water drains from the lower stairs. Hospital boats must wait for a pilot. You can set a different beam at Lantern Crown.</p>':'<p>The hospital channel shines to the bar. Water fills Glass Lane again. You can set a different beam at Lantern Crown.</p>')
 h+=closed('The three claimants','<p><b>Office of Lamps.</b> The counters wear indigo and a brass keyhole. They guarantee a safe passage to anyone who can pay the light due. The ledgers count buildings by deed.</p><p><b>Backstep Mutual.</b> The wash crews and orchard families wear white ribbon at the wrist. They count homes by kitchens. Their rescue boats still use Office lamps.</p><p><b>Blackwake.</b> Pilots cut loose by the Office stitch red floats to their dark coats. Some run food past the toll. Minutehand wants exclusive rights to the route.</p>')
 h+=closed('The world’s first door','<p>The sea made a door in itself and the first people stepped through. The youngest left a boot in the gap so their mother could follow. Every rising tide is the sea trying the latch. That is why a pilot leaves a boot on the sill at supper.</p><p>“Pay the roots” means to put something back. “Don’t whistle over dry steps” means a disaster is only one turn of the pump away.</p>')
 return h
}
