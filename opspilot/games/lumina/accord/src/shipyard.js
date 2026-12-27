import {shipPreview} from './models/ship-preview.js'
import {hulls,hullFor,available,dyes,equipment,fleetStats,liveries,record,skinFor} from './fleet.js'
import {icon} from './icons.js'

const hex=n=>'#'+n.toString(16).padStart(6,'0')
const emblem=(q,size)=>q.id==='kitten'?
 `<svg aria-hidden="true" viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">
 <path d="M3 12V3l6 4h6l6-4v10a9 8 0 0 1-18 0zM8 12v1m8-1v1m-5 3h2l-1 1zM6 15l-5-1m17 1 5-1"/></svg>`:icon(q.symbol,size)
function ship(q,trim){
 const ink=q.sail===0xfff0ce||q.sail===0xd2fbff||q.sail===0xffd7c7?'#362744':hex(q.glow)
 return `<svg viewBox="0 0 136 100" width="126" aria-hidden="true">
 <circle cx="65" cy="49" r="45" fill="#dcffff" opacity=".09"/>
 <path d="M12 87h105m-89 5h28m5 0h31" stroke="#89efe9" stroke-width="2" stroke-linecap="round"/>
 <path d="M62 78V6m-44 65h101" stroke="#f8c575" stroke-width="3"/>
 <path d="M63 7l30 2-11 5 8 5-27-4zm-9 15Q30 37 22 65l32-4z" fill="${hex(trim)}"/>
 <path d="M60 18Q95 29 107 65L60 62Z" fill="${hex(q.sail)}" stroke="#ffe2a6" stroke-width="1.5"/>
 <g transform="translate(65 40)" color="${ink}">${emblem(q,20)}</g>
 <path d="M14 66q50 14 108-2l-19 20H26Z" fill="${hex(trim)}" stroke="#ffdc99" stroke-width="2"/>
 <path d="M28 76l4 4m10-2 4 3m38 0 5-4m9 3 6-5" stroke="${hex(q.glow)}" stroke-width="3"/></svg>`
}
const labels=['one quest or a guardian','4 quests or 2 different guardians','8 quests or 3 different guardians']
const tab=(id,item,text,on,disabled,extra='')=>`<button data-go="fit-${id}-${item}" aria-pressed="${on}" ${disabled?'disabled':''} ${extra}>${text}</button>`
export function shipyard(ui){
 const p=ui.p,f=p.fleet||{skin:'star',dye:'original'},earned=record(p),tier=equipment(earned),fitted=fleetStats(p)
 const hull=hullFor(f.hull)
 shipPreview(ui.game?.view?.renderer,{...f,...fitted})
 const q=skinFor(f.skin),locked=!!(p.duel||p.arena)
 const count=liveries.filter(s=>available(s,earned)).length
 const gear=(id,name,perks,next)=>`<div class="rig">
 <b>${icon(id==='armor'?'Shield':'Bomb',17)} ${name}</b><small>${perks}</small>
 <div>${['auto','0','1','2','3'].map((t,i)=>tab(id,t,i?t:'Auto',(f[id]?.toString()||'auto')===t,locked||i>tier[id]+1)).join('')}</div>
 <small>${tier[id]===3?'All tiers earned':'Tier '+(tier[id]+1)+' · '+next+' or '+[1,3,6][tier[id]]+' sea win'+(tier[id]?'s':'')}</small></div>`
 return `<div class="yard">
 <div class="keel">
  <div class="ship-model"><canvas width="376" height="312" data-model="" aria-hidden="true"></canvas>${ship(q,dyes[f.dye]||q.trim)}</div>
  <div><small>${hull.kind.toUpperCase()} · ${q.name}</small><strong>${hull.name}</strong><span>${100+10*fitted.armor} hull · ${25+3*fitted.cannon} damage</span><small>${hull.detail}</small></div>
 </div>
 <h3>Hull</h3><div class="boats hulls">${hulls.map(h=>tab('hull',h.id,icon(h.symbol,21)+'<span>'+h.name+'<small>'+h.kind+'</small></span>',h===hull,locked)).join('')}</div>
 <small>All four hulls share speed, reach and fittings.</small>
 ${locked?'<p>Finish the battle to refit your boat.</p>':''}
 ${!locked&&p.zone==='harbor'?'<button data-go="boat">'+icon('Sailboat',18)+' Launch '+hull.name+'</button>':''}
 <button class="row" data-go="boutique-navy">${icon('ShoppingBag',20)}<span>Skiff works<small>Buy cannon and armor tiers with crystals</small></span>${icon('ChevronRight',16)}</button>
 <small>Full fittings in practice. Best of three loans gear to keep tiers within one. Quick duels use equal boats.</small>
 <h3>Paint · ${f.dye}</h3><div class="paint">${Object.entries(dyes).map(([id,c])=>tab('dye',id,'<i style="background:'+hex(c||q.trim)+'">'+(id==='original'?'↺':'')+'</i>',id===f.dye,locked,'aria-label="'+id+'" title="'+id+'"')).join('')}</div>
 <h3>Liveries · ${count} / ${liveries.length}</h3><div class="boats">${liveries.map(s=>{
  const owned=available(s,earned)
  const label=owned?s.key?'Earned':s.id==='yule'?'Free · Winter':'Free':earned[s.key]+' / '+s.goal+' '+s.label
  return tab('skin',s.id,emblem(s,21)+'<span>'+s.name+'<small>'+(q===s?'Equipped':label)+'</small></span>',q===s,!owned||locked,'style="--accent:'+hex(s.glow)+'"')
 }).join('')}</div>
 <h3>Fittings</h3>
 <small>Auto fits your best tier as you earn it. All hulls share upgrades.</small>
 ${gear('cannon','Cannons',25+fitted.cannon*3+' shot · 3 × '+(12+fitted.cannon)+' scatter',labels[tier.cannon])}
 ${gear('armor','Armor plates',100+10*fitted.armor+' hull strength',[3,10,24][tier.armor]+' catches')}
 <small>${earned.quests} quests · ${earned.bosses} guardians · ${earned.catches} catches · ${earned.wins} sea wins</small>
 </div>`
}
