import {guardianBook,guarantee,bountyXP,bonusCrystals,crestChance} from './guardian-book.js'
import {zones} from './map.js'
import {wards} from './town.js'
import {icon} from './icons.js'
import {depthPlan} from './depth-plan.js'
import {guardianRelics} from './relics.js'

const glyphs={
 crown:'M11 15 19 21 24 10 29 21 37 15 33 31 15 31Z M16 35H32',
 fang:'M15 12 Q23 24 11 36 Q36 33 34 15 L30 11Z M15 12 34 15',
 horn:'M9 11 Q10 25 21 24L24 34 27 24 39 11 M18 11 19 23 10 19 M30 11 29 23 38 19',
 wing:'M10 33 Q11 13 39 9L31 19 21 20 34 22 25 28 18 28 25 31 10 37Z',
 anchor:'M14 20H34 M24 16V37 M10 26 10 31 24 38 38 31 38 26 M28 12A4 4 0 1 1 20 12A4 4 0 1 1 28 12',
 star:'M24 8 28 20 40 24 28 28 24 40 20 28 8 24 20 20Z M13 13L15 15 M35 35L33 33 M13 35L15 33 M35 13L33 15'
}
export function heraldry(id,lit=true){
 const s=guardianBook[id]
 if(!s)return ''
 return '<svg class="hunt-seal" viewBox="0 0 48 50" width="48" height="50" aria-hidden="true" style="color:'+(lit?s.color:'#9aaec4')+'">'+
 '<path d="M24 1 45 9V27Q43 39 24 49Q5 39 3 27V9Z" fill="#071526" stroke="currentColor"/>'+
 '<path d="M24 4 42 11V26Q40 38 24 46Z" fill="currentColor" opacity=".19"/>'+
 '<path d="'+glyphs[s.shape]+'" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/></svg>'
}
const entries=portal=>Object.entries(guardianBook).filter(([,spec])=>!spec.shores||portal)
export function huntLink(p,portal,tile){
 const list=entries(portal)
 const wins=list.filter(([k])=>p.bosses?.[k]>0).length
 return tile('bestiary','Trophy','Guardian field guide',wins+' / '+list.length+' trophies · Tactics, lore and drop rates')
}
export function fieldGuide(p,portal,tile){
 const list=entries(portal)
 const plan=depthPlan(p.zone)
 const seals=list.filter(([k])=>p.inv['crest_'+k]).length
 const wins=list.filter(([k])=>p.bosses?.[k]>0).length
 const order=([k,d])=>plan?.guardian===k?-2:d.port===p.zone?-1:d.level
 const header='<div class="hunt-overview">'+icon('Trophy',32)+'<div><b>'+wins+' of '+list.length+' trophies</b><small>'+seals+' rare crests · Your level '+Number(p.level)+'</small></div></div>'
 const intro='<p>Each first win places a trophy at Willowstead. A rare crest gives extra supplies on every later victory over that guardian. Levels below are suggestions.</p>'
 const details=([kind,s])=>{
  const record=Number(p.bosses?.[kind])||0
  const owned=p.inv['crest_'+kind]
  const here=plan?.guardian===kind
  const tier=here?plan.tier:1
  const region=s.region||zones[s.port].name
  const amount=s.gold??wards[kind].crystal+bonusCrystals(kind,tier)
  const xp=s.shores?s.xp:bountyXP(kind,tier)+(p.inv.deepEye?5:0)
  const relic=guardianRelics[s.port]
  const source=s.shores?'Nine Shores':here?'Tier '+tier:'Field'
  const notes=kind==='wyvern'||s.shores?'':' · +2 points per tier'
  const rank=s.level+2*(tier-1)
  const winsLabel=record?record===1?'1 win':record+' wins':'Unbeaten'
  return '<details style="--ink:'+s.color+'" '+(here?'open':'')+'><summary>'+
   heraldry(kind,record>0)+'<span>'+s.name+'<small>'+region+' · Lv '+rank+' · '+winsLabel+'</small></span>'+
   icon(owned?'Gem':record?'Trophy':'ChevronRight',18)+'</summary><article>'+
   '<p>'+s.lore+'</p><div class="hunt-advice">'+icon('Shield',18)+'<span>'+s.tactic+'</span></div>'+
   '<p><b>'+source+'</b> · '+xp+' XP · '+amount+' crystals'+(s.shores?' + beam loot':' in the chest')+'</p>'+
   '<div class="hunt-award">'+icon('Trophy',18)+'<span>'+s.trophy+'<small>'+(record?'In your trophy lodge':'Guaranteed on first victory')+'</small></span></div>'+
   '<div class="hunt-award">'+icon('Gem',18)+'<span>'+s.rare+'<small>'+(owned?'Active':crestChance(kind,tier)+'%'+notes+' · Guaranteed by win '+guarantee(s.chance))+'<br>Next wins give +'+s.power+'</small></span></div>'+
   (relic?'<p>'+relic.title+' · '+(p.inv[relic.relic]?'Owned':'20% · Guaranteed on every fifth clear')+'<br>'+relic.power+'</p>':'')+
   (p.arena?'':s.shores?tile('nine','Ship','Nine Shores',region):plan?tile('map','Map','View expedition map'):s.port===p.zone?tile('map','Map','View local map'):tile('route-'+s.port,'Navigation','Travel to '+region))+
   '</article></details>'
 }
 return '<div class="hunt-book">'+header+intro+list.sort((a,b)=>order(a)-order(b)).map(details).join('')+
  tile('raids','Castle','Expedition log','View cave tiers and your last battle')+'</div>'
}
