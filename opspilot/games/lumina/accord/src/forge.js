// The workshop is a projection of the same ledger as townAct. Selecting a
// design, inspecting its parts or changing quantity never spends anything.
import {workshop,orderFor,craftSerial,repeatable,itemName,crops} from './town.js'
import {supplies,hasMaterials} from './homestead.js'
import {itemArt} from './boutique.js'
import {points} from './passages.js'
import {icon} from './icons.js'
import {enamel} from './enamel.js'

const groups={field:'Field',kitchen:'Kitchen',forge:'Forge',home:'Home'}
const plans=[...workshop,...Object.entries(supplies).map(([id,q])=>({...q,id,supply:true}))]
const find=id=>plans.find(r=>r.id===id)
const group=r=>r.buff||r.id==='rations'?'kitchen':
 r.gear||['sunResin','tideCord','mistGlass','glasswork'].includes(r.id)?'forge':
 r.supply||['potion','bomb','fieldRoll','fireRack'].includes(r.id)?'field':'home'
const many=r=>!r.supply&&repeatable(r)
export const forgeStamp=p=>JSON.stringify([craftSerial(p),p.inv,p.town,p.gear,p.zone,p.buff>=240,!!p.harborFight,!!p.duel,!!p.arena,p.hp>0,!!p.travel])
function preview(p,r,n=1){
 const order=orderFor(p,r,n)
 let lock=order.lock
 if(r.supply){
  if(p.zone!=='harbor')lock='Make at Lumina Harbor'
  if(p.inv[r.id]>=99)lock='Supply case full'
 }
 if(p.duel||p.arena)lock='Leave your match to craft'
 if(p.travel||p.hp<=0)lock='Wait until you can move'
 return {...order,lock,ready:!lock&&hasMaterials(p,order.cost)}
}
const nodes={crystal:'ore',ore:'ore',fir:'fir',honey:'orchard',apple:'orchard',bramble:'wild',essence:'wild',fish:'pond',pearl:'pond'}
const directions={wild:'Wild berries',ore:'Lumen vein',fir:'Silver firs',orchard:'Apple grove',pond:'Fisher’s pier'}
const hunts={gift:'Briarhart',ironSeal:'Vaultheart',feather:'Cinderwing',crownstone:'Riftbreaker',shard:'Defeat a guardian',raidDust:'Guardian chest'}
function source(p,id){
 const recipe=find(id)
 if(recipe)return ['forge-part-'+id,'Make '+recipe.name.toLowerCase()]
 if(hunts[id])return ['bestiary',hunts[id]]
 if(id==='timber')return ['boutique-builder','Builders’ yard']
 if(p.harborFight)return ['mode','Return to Explore']
 if(p.zone!=='harbor')return ['route-harbor','Lumina Harbor']
 if(Object.hasOwn(crops,id)){
  if(p.inv[id+'Seed']||p.plots.some(b=>b.crop===id))return ['forge-grow-'+id,'Garden beds']
  return ['market','Seed market']
 }
 const site=nodes[id]
 return site?['forge-walk-'+site,directions[site]]:['market','Crystal Market']
}
function part(p,id,n){
 const have=p.inv[id]||0,missing=have<n,[key,label]=source(p,id)
 const count='<b>'+have+' / '+n+'</b>'
 const body=itemArt(id)+'<span>'+itemName(id)+'<small>'+(missing?label:'In your pack')+'</small></span>'+count
 return missing?'<button class="forge-short" data-go="'+key+'">'+body+icon('ChevronRight',16)+'</button>':
  '<div>'+body+icon('Check',16)+'</div>'
}
const resultIcon=r=>itemArt(r.id)
function detail(ui,r){
 const p=ui.p,n=many(r)?ui.forgeCount||1:1
 const {cost,lock,ready,result,units,token}=preview(p,r,n)
 const sourcePlan=find(ui.forgeParent)
 const back=sourcePlan?'<button class="forge-return" data-go="forge-plan-'+sourcePlan.id+'">'+icon('ChevronLeft',17)+sourcePlan.name+'</button>':''
 const qty=many(r)?'<div class="forge-count"><button data-go="forge-less" aria-label="One fewer batch" '+(n===1?'disabled':'')+'>−</button>'+
  '<strong aria-label="Batches">'+n+'</strong><button data-go="forge-more" aria-label="One more batch" '+(n===5?'disabled':'')+'>+</button></div>':''
 const order=r.supply?'forge-pack-'+r.id:'forge-buy-'+token
 const label=lock||(r.buff?'Cook & eat':r.gear?'Bind weapon':r.town?'Fund project':many(r)?'Craft × '+units:'Craft')
 const action='<button class="forge-make" data-go="'+order+'" '+(ready?'':'disabled')+'>'+icon(ready?'Hammer':'Lock',18)+label+'</button>'
 const output=many(r)||r.supply?((r.result?units+' × '+itemName(result):'Makes '+units)+' · '+(p.inv[result]||0)+' held'):r.buff?'Eat now · 240s maximum':r.gear?'Weapon · Tier '+r.gear:r.town?'Harbor · Stage '+r.town:'Permanent unlock'
 const info=r.supply?'<button class="forge-return" data-go="forge-use">'+icon('FlaskConical',16)+'Use supplies</button>':''
 return '<section class="forge-work">'+back+'<div class="forge-preview">'+resultIcon(r)+'<span><small>'+output+'</small><strong>'+r.name+'</strong></span></div>'+
  '<p>'+r.detail+'</p><div class="forge-sub"><b>Materials</b><span>Held / needed</span></div>'+
  '<div class="forge-needs">'+Object.entries(cost).map(([id,k])=>part(p,id,k)).join('')+'</div>'+
  '<div class="forge-submit">'+qty+action+'</div><small class="forge-status" role="status">'+(lock||(!ready?'Select a missing ingredient to find it.':
  r.supply?'Stored in your supply case.':'+'+4*n+' XP · '+(r.buff?'Cooking':'Crafting')))+'</small>'+info+'</section>'
}
function row(p,r,active){
 const {ready,owned,lock}=preview(p,r)
 const status=owned?'Complete':lock?'Locked':ready?'Ready':'Gather'
 return '<button data-go="forge-plan-'+r.id+'" aria-pressed="'+(r===active)+'">'+resultIcon(r)+
  '<span>'+r.name+'<small class="'+(ready?'forge-ready':'')+'">'+status+'</small></span></button>'
}
export function forgePage(ui){
 const p=ui.p
 ui.forgeStamp=forgeStamp(p)
 const r=find(ui.forgePlan)||find(ui.subject?.item)||plans.find(q=>preview(p,q).ready)||plans[0]
 ui.forgePlan=r.id
 const active=group(r),visible=plans.filter(q=>group(q)===active)
 const tabs=Object.entries(groups).map(([key,label])=>{
  const ready=plans.some(q=>group(q)===key&&preview(p,q).ready)
  return '<button data-go="forge-tab-'+key+'" aria-pressed="'+(active===key)+'">'+label+
   (ready?'<i aria-label="Ready to craft"></i>':'')+'</button>'
 }).join('')
 return '<div class="forge-page"><div class="forge-top"><b>'+enamel('Gem',20)+(p.inv.crystal||0)+'</b>'+
  '<button data-go="bag">'+icon('Backpack',17)+'Pack</button><button data-go="homestead">'+icon('House',17)+'Workshop pads</button></div>'+
  '<nav aria-label="Recipe groups">'+tabs+'</nav><div class="forge-split">'+detail(ui,r)+
  '<section class="forge-plans"><div class="forge-sub"><b>Recipes</b><span>'+visible.filter(q=>preview(p,q).ready).length+' ready</span></div>'+
  '<div class="forge-grid">'+visible.map(q=>row(p,q,r)).join('')+'</div></section></div></div>'
}
export function forgeGo(ui,k){
 if(ui.modal!=='craft'||!k.startsWith('forge-'))return false
 const [,cmd,key]=k.split('-'),p=ui.p,r=find(ui.forgePlan)
 let reset=false
 if(cmd==='tab'||cmd==='plan'||cmd==='part'){
  const rows=plans.filter(q=>group(q)===key)
  const next=cmd==='tab'?(rows.find(q=>preview(p,q).ready)||rows[0]):find(key)
  if(!next)return true
  ui.forgeParent=cmd==='part'?r?.id:null
  ui.forgePlan=next.id
  ui.forgeCount=1
  reset=true
 }else if(cmd==='walk'||cmd==='grow'){
  const sites=points(ui.s)
  const beds=sites.filter(s=>s.action==='plot')
  const q=cmd==='walk'?sites.find(s=>s.id===key&&['fish','gather'].includes(s.action)):
   beds.find(s=>p.plots[s.id]?.crop===key)||beds.find(s=>!p.plots[s.id]?.crop)||beds[0]
  if(q)ui.game.go(q,true)
  else ui.go('map')
  return true
 }else if(cmd==='use'){
  ui.estate={kind:'banner',district:0,pad:0,section:'fish',...ui.estate,tab:'supply'}
  ui.open('homestead')
  return true
 }else if(r){
  const n=ui.forgeCount||1
  if(cmd==='more'||cmd==='less')ui.forgeCount=Math.min(5,Math.max(1,n+(cmd==='more'?1:-1)))
  else if(cmd==='pack'||cmd==='buy'){
   const {ready,token}=preview(p,r,n)
   if(ready&&cmd==='pack'&&r.supply&&r.id===key)ui.game.act('homestead',undefined,'make:'+key)
   if(ready&&cmd==='buy'&&!r.supply&&token===key)ui.game.act('craft',undefined,token)
   ui.refreshSoon=true
   return true
  }
 }
 ui.renderMenu()
 if(typeof document!=='undefined'){
  const main=document.querySelector('#panel main')
  if(reset)main.scrollTop=0
  main.querySelector(reset?'.forge-work .forge-short,.forge-work .forge-make:not(:disabled)':'[data-go="'+k+'"]')?.focus({preventScroll:true})
 }
 return true
}
