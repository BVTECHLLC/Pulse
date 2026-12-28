import {tuning} from './voyage.js'
import {patrols} from './corsairs.js'

export function boostHint(p){
 if(p.duel||p.fishing)return ''
 const percentage=Math.max(0,Math.round(p.boost/tuning.sailing.duration*100))
 const danger=patrols.find(q=>!p.catalog?.['corsair:'+q.id]&&Math.hypot(p.x-q.x,p.z-q.z)<q.r+27)
 if(danger)return danger.captain+' · '+Math.max(0,Math.ceil(Math.hypot(p.x-danger.x,p.z-danger.z)-danger.r))+' m to ambush'
 if(p.boosting)return 'Boost '+percentage+'%'+(p.surge>0?' · Tailwind':'')
 if(p.sprint&&p.moving&&percentage===0)return 'Ease off to recharge'
 if(percentage<100)return 'Boost charging · '+percentage+'%'
 if(p.moving&&!p.surge&&!p.sonar)return 'Boost ready · Shift or stick rim'
 return ''
}

// The same helm is the first action on the ferry and the journey page.
const skiff=`<svg class="helm-art" viewBox="0 0 96 80" aria-hidden="true">
  <circle cx="40" cy="36" r="32" fill="#79e2dc" opacity=".22"/>
  <circle cx="40" cy="36" r="28" stroke="#c9ffe9" stroke-dasharray="1 4" fill="none"/>
  <circle cx="57" cy="24" r="15" fill="#ffd697"/>
  <path d="M1 58L22 36 26 45 41 32 60 53 80 44 94 58Z" fill="#1c6273"/>
  <path d="M4 57Q14 52 23 56T45 55T68 54T92 56L81 65H11Z" fill="#50c9cd"/>
  <path d="M43 5V56" stroke="#382a39" stroke-width="3"/>
  <path d="M44 6L62 9 44 13Z" fill="#fb7477"/>
  <path d="M41 14Q33 25 12 50L41 47Z" fill="#ffefcd"/>
  <path d="M41 14Q27 40 29 48L41 47Z" fill="#e3b275"/>
  <path d="M45 13Q56 22 72 51L45 47Z" fill="#92eeeb"/>
  <path d="M46 18Q63 45 60 50L46 47Z" fill="#319eae"/>
  <path d="M8 54L80 51 66 64H23Z" fill="#172b47" stroke="#ffd488" stroke-width="2"/>
  <path d="M19 57L69 55 65 58 24 59Z" fill="#fa9767"/>
  <path d="M4 64Q18 61 25 65T47 64T68 63T90 62M30 71L58 70" fill="none" stroke="#affbf2" stroke-linecap="round" stroke-width="2.5"/>
  <path d="M67 13L72 15 77 11M72 23L77 24 82 20" stroke="#fff0c8" stroke-width="1.6" fill="none"/>
</svg>`
export function freeSail(tile,atDock){
 return tile('boat','Sailboat','Free Sail',atDock?'Take the helm to explore or fish.':'Walk to the pier and launch your skiff.',false,skiff)
}

export const chartLabels={harbor:'Harbor',settlement:'Willow',rime:'Rime',ember:'Ember',frost:'Frost',
 caldera:'Caldera',orchid:'Orchid',gale:'Gale',cinder:'Cinder',falls:'Jade',orbit:'Stars',lagoon:'Lagoon',solar:'Court'}

export const harborReturn=tile=>tile('route-harbor','Anchor','Return to Lumina Harbor','Take the free ferry directly to the capital.')
