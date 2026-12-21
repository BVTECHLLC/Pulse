import {icon} from './icons.js'
import {crops,itemName} from './town.js'
import {tuning} from './voyage.js'
import {designs,supplies,districts,pads,exhibits,hasMaterials,stocked,furnitureAt,canPlace,covered,
 plotSeconds,plotStage,masteryTier,milestones,titles,museum} from './homestead.js'

const button=(k,text,on=false,off=false)=>'<button data-go="estate-'+k+'"'+(on?' class="selected"':'')+(off?' disabled':'')+'>'+text+'</button>'
const label=cost=>Object.entries(cost).map(([k,n])=>n+' × '+itemName(k)).join(' · ')
const option=(ui,item,text,detail,graphic,off=false)=>ui.option({action:'homestead',item},text,detail,graphic,off)
const tabs={design:'Build',farm:'Garden',supply:'Supplies',museum:'Museum'}
const sections={fish:'Fish',enemy:'Enemies',creature:'Sea life',relic:'Relics',trap:'Traps',loot:'Treasure'}
function plan(ui,p,data){
 const district=districts[data.district],kind=data.kind,pad=pads[data.pad],held=furnitureAt(p,pad)
 const plan=designs[held?.kind||kind],home=p.zone==='harbor'
 const selected=held?.kind||kind
 const price=stocked(p,selected)?'Reuse from storage':label(plan.cost)
 const off=!home||!held&&(!canPlace(p,pad,kind)||(!stocked(p,kind)&&!hasMaterials(p,plan.cost)))
 const status=held?'Rotate in place':canPlace(p,pad,kind)?price:kind==='sprinkler'?'Pick a pad within range of the crops.':'Choose the lower row at Quayside.'
 return '<p>Comfort '+p.comfort+'/2 · '+new Set(p.furniture.map(q=>q.kind)).size+' distinct designs. Two grant +5% growth. Four add +10% sailing speed.</p>'+
  '<div class="estate-options">'+Object.entries(designs).map(([k,v])=>button('choose-'+k,icon(v.icon,18)+v.name+(stocked(p,k)?' ×'+stocked(p,k):''),k===selected)).join('')+'</div>'+
  '<h3>'+plan.name+'</h3><p>'+plan.detail+'</p>'+
  '<nav>'+districts.map((d,i)=>button('district-'+i,d.name,i===data.district)).join('')+'</nav>'+
  '<div class="estate-pads">'+pads.map((q,i)=>{
   if(q.district!==district.name)return ''
   const built=furnitureAt(p,q)
   const sym=built?designs[built.kind].icon:canPlace(p,q,kind)?'MapPin':'X'
   return button('pad-'+i,icon(sym,18)+'<small>'+q.x+', '+q.z+'</small>',i===data.pad)
  }).join('')+'</div>'+
  '<div class="estate-place"><b>'+(held?'Placed · ':'')+plan.name+'</b><small>'+status+
  (selected==='sprinkler'?' · '+covered(pad).length+' beds':'')+'</small>'+
  '<label>Rotation <input id="estate-angle" type="range" min="0" max="359" step="1" value="'+(held?.angle??0)+'"></label>'+
  '<nav>'+button('install',icon(held?'RotateCw':'Hammer',17)+(held?'Rotate':'Place here'),true,off)+
  (held?button('pack','Store',false,!home):'')+button('visit','Walk there',false,!home)+'</nav></div>'+
  '<small>Each pad shows map coordinates. Select an occupied pad to rotate or store that piece.</small>'
}
function garden(p){
 const rows=p.plots.map((b,i)=>'<div class="task"><span>'+(i+1)+' · '+(b.crop?itemName(b.crop):'Fallow')+'</span><b>'+
  plotStage(b)+(!b.crop||b.ready?'':' · '+plotSeconds(p,b)+'s')+'</b></div>').join('')
 const sources={ore:'Lumen vein',fir:'Silver firs',wild:'Wild berries',orchard:'Apple grove'}
 const levels=Object.keys(p.mastery).filter(k=>p.mastery[k]>0&&(Object.hasOwn(crops,k)||Object.hasOwn(sources,k)))
 return '<p>'+p.plots.filter(q=>q.ready).length+' of 12 beds ready. The well waters all growing beds.</p>'+
 '<nav><button data-go="garden">'+icon('Sprout',18)+'Find a bed</button><button data-go="market">Seeds</button></nav>'+
 '<h3>Garden record</h3>'+rows+'<h3>Mastery</h3><p>Harvest '+tuning.farm.mastery+' of a crop to raise growth speed by 20%, or gather a node '+tuning.farm.mastery+' times for a 9s refill. Double those counts for one more item each time.</p>'+
 levels.map(k=>'<div class="task"><span>'+(sources[k]||itemName(k))+'</span><b>'+p.mastery[k]+' · Rank '+masteryTier(p,k)+'</b></div>').join('')
}
function supply(ui,p){
 let html='<p>Pack supplies in the harbor. Use them from this tab when you need them.</p>'
 for(const [id,s] of Object.entries(supplies)){
  const left=Math.ceil(p[s.timer]||0),atSea=id==='sonarFlare'
  html+='<h3>'+s.name+' · '+(p.inv[id]||0)+' held</h3><p>'+s.detail+'</p>'
  if(p.inv[id]||left)html+=button('use-'+id,icon(s.icon,18)+(left?'Active · '+left+'s':atSea&&p.zone!=='sea'?'Use at sea':'Use now'),
   true,!!left||!p.inv[id]||atSea&&p.zone!=='sea'||p.zone==='arena')
  html+=option(ui,'make:'+id,'Make '+s.name,label(s.cost),'Hammer',p.zone!=='harbor'||!hasMaterials(p,s.cost)||p.inv[id]>=99)
 }
 return html+'<nav><button data-go="craft">'+icon('Utensils',18)+'Cook a meal</button></nav>'
}
function catalog(ui,p,data){
 const keys=Object.keys(exhibits),found=keys.filter(k=>p.catalog[k]),shown=found.filter(k=>p.donated[k])
 const names=Object.entries(sections).map(([id,name])=>{
  const group=keys.filter(k=>exhibits[k].type===id)
  return button('section-'+id,name+' '+group.filter(k=>p.catalog[k]).length+'/'+group.length,id===data.section)
 }).join('')
 const entries=found.filter(k=>exhibits[k].type===data.section).sort((a,b)=>Number(!!p.donated[a])-Number(!!p.donated[b]))
 const next=milestones[p.museumRank]
 const lodge=p.zone==='settlement'?'willowgo-lodge':'willow'
 return '<nav><button data-go="'+lodge+'">'+icon('House',19)+'Willowstead · Trophy lodge</button></nav><h3>Trophy gallery · '+shown.length+' on display</h3><p>'+found.length+' of '+keys.length+' discovered. Exhibit a record without spending an item. Each category lights one place on the harbor rack.</p>'+
 '<p>'+(p.museumRank?'Stamina regen +5%. ':'')+(next?'Exhibit '+next+' records to earn '+titles[p.museumRank+1]+(p.museumRank?'':' and +5% stamina regen')+'.':'All three titles earned.')+'</p>'+
 (p.museumRank?'<nav>'+titles.slice(0,p.museumRank+1).map((t,i)=>button('title-'+i,t||'Hide title',t===p.museumTitle)).join('')+'</nav>':'')+
 '<div class="estate-options">'+names+'</div><h3>'+sections[data.section]+'</h3>'+
 (entries.length?entries.map(key=>option(ui,'exhibit:'+key,exhibits[key].title,p.donated[key]?'On display':p.zone==='harbor'?'Add to the gallery':'Exhibit in Lumina Harbor',p.donated[key]?'Check':'Trophy',!!p.donated[key]||p.zone!=='harbor')).join(''):'<p>Find your first entry while exploring.</p>')+
 (p.zone==='harbor'?button('gallery','Visit the trophy rack'):'')
}
export function homesteadMenu(ui){
 const p=ui.p
 const d=ui.estate??={tab:p.zone==='harbor'?'design':'supply',kind:'banner',district:0,pad:0,section:'fish'}
 if(ui.subject?.id==='museum'&&ui.estateSubject!==ui.subject){
  d.tab='museum'
  ui.estateSubject=ui.subject
 }else if(!ui.subject)ui.estateSubject=null
 const contents={design:()=>plan(ui,p,d),farm:()=>garden(p),supply:()=>supply(ui,p),museum:()=>catalog(ui,p,d)}
 return '<div class="estate"><nav>'+Object.entries(tabs).map(([k,name])=>button('tab-'+k,name,d.tab===k)).join('')+'</nav>'+
 (p.zone==='harbor'?'<nav><button data-go="craft">'+icon('Hammer',17)+'Forge & kitchen</button><button data-go="market">'+icon('ShoppingBag',17)+'Market</button></nav>':'<small>Construction, crafting and exhibits are available in Lumina Harbor.</small>')+contents[d.tab]()+'</div>'
}
export function homesteadGo(ui,k){
 const d=ui.estate,p=ui.p
 if(!d||ui.modal!=='homestead')return
 const [,cmd,v]=k.split('-')
 const pad=pads[d.pad],held=furnitureAt(p,pad)
 const act=(item,id)=>{ui.game.act('homestead',id,item);ui.refreshSoon=true}
 if(cmd==='tab'&&Object.hasOwn(tabs,v))d.tab=v
 else if(cmd==='choose'&&Object.hasOwn(designs,v)){
  d.kind=v
  if(!canPlace(p,pad,v)){
   const i=pads.findIndex(q=>canPlace(p,q,v))
   if(i>=0){d.pad=i;d.district=districts.findIndex(a=>a.name===pads[i].district)}
  }
 }else if(cmd==='district'&&districts[+v]){
  d.district=+v
  d.pad=pads.findIndex(a=>a.district===districts[+v].name)
 }else if(cmd==='pad'&&pads[+v])d.pad=+v
 else if(cmd==='section'&&Object.hasOwn(sections,v))d.section=v
 else if(cmd==='visit'||cmd==='gallery'){
  ui.close()
  return ui.game.go(cmd==='gallery'?museum:{...pad,range:1.5},false)
 }else if(cmd==='install'){
  const angle=document.getElementById('estate-angle')?.value
  return act((held?'turn:'+held.kind:'place:'+d.kind)+':'+angle,d.pad)
 }else if(cmd==='pack'&&held)return act('store:'+held.kind,d.pad)
 else if(cmd==='title')return act('title:'+v)
 else if(cmd==='use'){act('use:'+v);ui.close();return}
 ui.renderMenu()
}
