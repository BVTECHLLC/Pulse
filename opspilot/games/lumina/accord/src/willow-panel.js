import {icon} from './icons.js'
import {guardianBook} from './guardian-book.js'
import {heraldry} from './guardian-panel.js'
import {banners,willowIcon,projects,keepsakes} from './willow.js'
import {settlementPoints,settlementOptions} from './settlement.js'

const escapeHTML=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';')
const button=(go,glyph,label)=>'<button data-go="'+go+'">'+icon(glyph,18)+label+'</button>'
const tabs={honor:'Trophies',work:'Build',dye:'Colors',find:'Curios'}
function lodgeArt({banner,choice}){
 const c=banners[banner],light=guardianBook[choice]?.color||c.edge
 return `<svg viewBox="0 0 144 100" width="116" aria-hidden="true">
 <circle cx="72" cy="47" r="44" fill="${c.edge}" opacity=".14"/>
 <path d="M8 91h128m-118 4h34m9 0h46" fill="none" stroke="${c.edge}" stroke-width="2" stroke-linecap="round"/>
 <path d="M22 85V44l50-30 50 30v41" fill="#23334b" stroke="#ffc778" stroke-width="2"/>
 <path d="M16 49 72 8l56 41h-11L72 24 27 49Z" fill="${c.color}" stroke="${c.edge}" stroke-width="2"/>
 <path d="M27 46v32l10 7 10-7V46m50 0v32l10 7 10-7V46" fill="${c.color}" stroke="${c.edge}" stroke-width="2"/>
 <path d="M37 52l5 10-5 10-5-10zm70 0 5 10-5 10-5-10z" fill="#ffe2a4"/>
 <path d="M70 40h4l5 10 10-4-6 17H61l-6-17 10 4zM59 67h26v4H59z" fill="${light}"/>
 <path d="M55 85V75h34v10m-72 1h110" stroke="#ffc778" fill="none" stroke-width="3"/></svg>`
}
function preview(row){
 const [verb,id]=row.item.split(':'),skin=banners[id],spec=guardianBook[id]
 if(verb==='honor'&&spec)return heraldry(id)
 if((verb==='dye'||verb==='wear')&&skin)return '<i class="willow-badge" style="color:'+skin.edge+';background:'+skin.color+'">'+icon('Flag',23)+'</i>'
 return '<i class="willow-badge">'+icon(willowIcon(row),23)+'</i>'
}
export function willowPanel(ui,q){
 const s=ui.s,e=s.estate,h=e?.lodge,own=e?.owner===s.self.id
 let rows=settlementOptions(s,q),html='<div class="estate willow">'
 if(h&&(q.id==='board'||q.id==='lodge')){
  const total=Object.entries(guardianBook).filter(([id,v])=>!v.shores||ui.game.portal||h.trophies.includes(id)).length
  html+='<section class="willow-home">'+lodgeArt(h)+'<div><small>'+(own?'YOUR ISLAND':'VISITING')+'</small><b>'+escapeHTML(e.name)+'’s lodge</b>'+
   '<small>'+h.trophies.length+'/'+total+' trophies · '+h.finds.length+'/'+Object.keys(keepsakes).length+' curios</small></div></section>'
 }
 if(q.id==='board'){
  html+='<nav>'+button('willowgo-lodge','Trophy','Walk to lodge')+button('boutique-builder','Hammer','Builder')+button('boutique-farm','Sprout','Farm shop')+'</nav>'
  if(own){
   const next=e.lots.indexOf(null)
   if(next!==-1)html+='<nav>'+button('willowgo-plot'+next,'MapPin','Build on plot '+(next+1))+'</nav>'
   html+='<p>Gather timber, ore, fruit and fish around the island. Build a planter for crops or a kiln for prism glass. Every fifth harvest earns a Crown shard.</p>'
  }else html+='<p>Tour the lodge and gardens. Gathering here fills your own pack. Only the island owner can work these plots.</p>'
  html+='<h3>Island visits</h3><small>'+(ui.game.offline?'Join the shared world to meet other travelers.':'Visit someone online in your world. If their gates are open, you can meet here or explore while they are away.')+'</small>'
 }else if(q.id==='lodge'&&h){
  const names=own?tabs:{honor:tabs.honor,find:tabs.find}
  const tab=Object.hasOwn(names,ui.willowTab)?ui.willowTab:'honor'
  html+='<nav>'+Object.entries(names).map(([id,label])=>'<button data-go="willowtab-'+id+'" aria-pressed="'+(id===tab)+'" class="'+(id===tab?'selected':'')+'">'+label+'</button>').join('')+'</nav>'
  const kind={built:'work',wear:'dye'}
  rows=rows.filter(a=>{const id=a.item.split(':')[0];return (kind[id]||id)===tab})
  if(tab==='honor')html+='<p>'+(own?'Each first guardian win fills a shelf. A rare crest adds gold trim. Choose a trophy to feature it above the fire.':rows.length?'A rare crest gives a trophy its gold trim.':'There are no trophies in this lodge yet.')+'</p><nav>'+button('bestiary','BookOpen','Guardian guide')+'</nav>'
  if(tab==='work')html+='<h3>'+h.work.length+' / '+projects.length+' projects</h3><p>Use the kiln, loom and pearl nursery to make supplies. Grow Cloudbloom in a planter or greenhouse.</p>'
  if(tab==='dye')html+='<p>Weave each design once. Switching colors is free.</p>'
  if(tab==='find'&&!rows.length)html+='<p>No curios on this mantel yet.</p>'
 }else if(q.id?.startsWith('plot')&&own){
  html+='<nav>'+button('boutique-builder','Hammer','Builder')+button('boutique-farm','Sprout','Farm shop')+'</nav>'
  if(rows.some(a=>a.item.startsWith('build:')))html+='<p>Choose a workshop. Production stores up to three batches while you play. Upgrade a plot to increase its yield.</p>'
 }
 for(const a of rows)html+=ui.option(a,a.label,a.detail,willowIcon(a),a.disabled,preview(a))
 if(q.id!=='board')html+='<nav>'+button('settle','TentTree','Island board')+(q.id==='lodge'?'':button('willowgo-lodge','Trophy','Lodge'))+'</nav>'
 return html+'</div>'
}
export function willowGo(ui,k){
 const [key,id]=k.split('-')
 if(ui.p.zone!=='settlement')return
 if(key==='willowtab'&&Object.hasOwn(tabs,id)){
  ui.willowTab=id
  ui.renderMenu()
  return
 }
 const q=settlementPoints(ui.s).find(a=>a.id===id)
 if(q){ui.close();ui.game.go(q,true)}
}
