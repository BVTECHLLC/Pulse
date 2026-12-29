import {treasureArt,seedPacket} from '../../vale/treasures.js'
import {offer,shopSafe,shopSerial,shops,stock,gearSlots,wears} from './merchandise.js'
import {guardianBook} from './guardian-book.js'
import {heraldry} from './guardian-panel.js'
import {icon} from './icons.js'
import {enamel} from './enamel.js'
import {items,itemName,crops,produceIcon,recipes} from './town.js'
import {supplies,designs} from './homestead.js'
import {guardianRelics} from './relics.js'
import {fleetStats} from './fleet.js'

const esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';')
const list=Object.values(stock)
const relics=Object.fromEntries(Object.values(guardianRelics).map(r=>[r.relic,r]))
const ingredients=new Set(['sunResin','tideCord','mistGlass','timber','scrap','Fireplum','Moonpea','Sunmelon','cloudBloom','prismglass','seaSilk','tidePearl','apple','honey','bramble','fir','fish','ore','pearl','essence','scale','chimes','garland','lantern','sprig'])
const farmItem=id=>ingredients.has(id)||id.startsWith('stored_')||Object.hasOwn(crops,id.replace(/Seed$/,''))
const glyphs={
 potion:'FlaskConical',bomb:'Bomb',meals:'Utensils',crystal:'Gem',prismglass:'Sparkles',timber:'TreePine',scrap:'Hammer',ore:'Pickaxe',
 fish:'FishSymbol',fir:'TreePine',pearl:'Moon',essence:'Leaf',scale:'Shield',shard:'Gem',apple:'Sprout',honey:'Sun',bramble:'Grape',
 Fireplum:'Flame',Moonpea:'Moon',Sunmelon:'Sun',cloudBloom:'Flower2',seaSilk:'Waves',tidePearl:'Moon',raidDust:'Sparkles',
 ironSeal:'Medal',feather:'Feather',crownstone:'Castle',gift:'Snowflake',deckMortar:'Bomb',broadside:'Ship',tideCog:'Settings',starLens:'Eye',
 winter:'Shirt',lantern:'Flame',chimes:'Music',garland:'Flower2',sprig:'TreePine'
}
const notes={
 sunResin:'Seal an herbalist’s roll or an ember rack.',tideCord:'Wrap an orchard parcel or build a dock.',mistGlass:'Cast prism glass or make a starfire brazier.',
 potion:'Use in a fight to recover HP.',bomb:'Throw at foes or powder stores.',meals:'Share supper at the Willowstead board.',
 timber:'Build cabins and workshops at Willowstead.',scrap:'Build, load a vault or pack fire flasks.',
 cloudBloom:'A crop from Willowstead’s gardens.',seaSilk:'Willowstead weaving material.',tidePearl:'A gem gathered at Willowstead.',
 prismglass:'Willowstead construction glass.',raidDust:'Craft an attunement kit or guardian effigy.',
 deckMortar:'Double damage to Galehaven buildings.',broadside:'A wider, stronger shot in Galehaven.',
 tideCog:'Trade two with Mara for a broadside upgrade.',starLens:'Salvage from the Pilot House.',
 ironSeal:'Fund irrigation for extra harvests.',feather:'Extend the pier for extra fish.',
 crownstone:'Rebuild the orchard for more gathered goods.',gift:'Craft winter regalia at the workshop.',
 winter:'Wear or store at Honeybell Cottage.'
}
const colors={cloth:'#87e9cb',plate:'#a7d9fc',arms:'#ffa6b6',farm:'#b6ee78',navy:'#9abfff',builder:'#f4c88f',angler:'#77e7f4',elixir:'#ffa7d5',gems:'#d1adff',colors:'#ffdd8d'}
const slotLabel={cloth:'Mantle',plate:'Armor',arms:'Weapon',gems:'Pendant',colors:'Sash',angler:'Pin'}
const hints={
 cloth:'Gardeners wear these capes to speed every bed, even while away.',
 plate:'One cuirass at a time. Armor protects against monsters and leaves duel stats unchanged.',
 arms:'One crest works with every class weapon. The damage bonus applies against monsters.',
 farm:'Four seeds per packet. Plant at the harbor. Visit Crystal Market for singles, rare seeds and free turnip refills.',
 navy:'Earn the same fittings for free through quests, fishing or victories. Shared by all your hulls.',
 builder:'Deliver lumber to Willowstead. Place finished pieces at the harbor workshop.',
 angler:'Activate sonar at sea from the workshop. Pins reward perfect reels.',
 elixir:'Pack field supplies or craft them at the workshop.',
 gems:'Wear one pendant to strengthen your healing tonics.',
 colors:'Equip a ceremonial sash over any mantle or armor.'
}
const faces={
 cloth:'<path d="M18 10 26 8 32 12 38 8 46 10 56 55 32 51 8 55Z" fill="var(--fabric)"/><path d="m18 10-10 45 10-2 8-33 6-8m14-2 10 45-10-2-8-33-6-8" fill="var(--ink)" opacity=".66"/><path d="m16 14 16 9 16-9-4-5-12 6-12-6Z" fill="var(--ink)"/><path d="m32 17 5 6-5 6-5-6Z" fill="#fff4c4"/>',
 plate:'<path d="M8 16 20 8Q32 26 44 8L56 16 46 38 48 49 32 56 16 49 18 38Z" fill="var(--fabric)"/><path d="M5 19 19 7 25 17 9 29ZM59 19 45 7 39 17 55 29ZM16 32 31 40 48 32 45 39 32 47 19 39Z" fill="var(--ink)"/><path d="M32 17 37 26 32 37 27 26Z" fill="#fff4c4"/>',
 arms:'<path d="m24 34 22-24 11-3-2 11-24 23Z" fill="var(--ink)"/><path d="M57 7 28 38 24 34 46 10Z" fill="#fff6d3"/><path d="m16 29 4-4 20 20-4 4-8-6-13 13-6-6 13-14Z" fill="var(--fabric)"/><path d="m12 44 8 9-7 6-8-8Zm10-9 7-5 6 6-7 6Z" fill="var(--ink)"/>',
 gems:'<path d="M6 25 17 9 47 9 58 25 32 55Z" fill="var(--fabric)"/><path d="M17 9 22 25 6 25ZM47 9 42 25 58 25ZM22 25 32 55 42 25 32 9Z" fill="var(--ink)"/><path d="M17 9 32 9 22 25ZM32 9 47 9 42 25Z" fill="#fff9dd" opacity=".8"/>',
 colors:'<path d="M13 7 51 7 51 55 32 45 13 55Z" fill="var(--fabric)"/><path d="M11 7H53V14H11ZM13 43 32 34 51 43 51 49 32 40 13 49Z" fill="var(--ink)"/><path d="M32 16 35 23 42 26 35 29 32 35 29 29 22 26 29 23Z" fill="#fff6d3"/>'
}
function medal(glyph,ink,art='',base='#224263'){
 return '<i class="medal-art" style="--ink:'+ink+';--fabric:'+base+'">'+(art||enamel(glyph,31))+'</i>'
}
function illustration(q){
 if(q.goods&&Object.keys(q.goods).length===1)return itemArt(Object.keys(q.goods)[0])
 const art=faces[q.shop]?'<svg viewBox="0 0 64 64" width="42" height="42" aria-hidden="true">'+faces[q.shop]+'</svg>':''
 if(q.rig){
  const trim=['','#ffc98c','#c5efff','#d6a9ff'][q.line]
  const emblem=q.rig==='armor'?enamel('Shield',34):treasureArt('deckMortar')
  return medal(q.icon,trim,emblem+'<small class="forge-rank">'+['','I','II','III'][q.line]+'</small>')
 }
 if(q.slot==='angler')return medal(q.icon,q.trim,treasureArt('fish')+'<small class="forge-rank">'+['','I','II','III'][q.power]+'</small>')
 return medal(q.icon,q.trim||colors[q.shop],art,q.base)
}
const itemGlyph=id=>glyphs[id]||designs[id.slice(7)]?.icon||supplies[id]?.icon||(relics[id]?'Medal':/trophy|badge/i.test(id)?'Trophy':/seed/i.test(id)?'Sprout':'Package')
const crest=id=>id.startsWith('crest_')&&Object.hasOwn(guardianBook,id.slice(6))?id.slice(6):null
export function itemArt(id){
 if(crest(id))return heraldry(crest(id))
 const crop=id.replace(/Seed$/,'')
 if(Object.hasOwn(crops,crop))return id===crop?produceIcon(crop):seedPacket(produceIcon(crop))
 const glyph=itemGlyph(id)
 const painting=treasureArt(id)
 return medal(glyph,Object.hasOwn(relics,id)?'#efb5ff':farmItem(id)?'#afe7af':'#f8d58a',painting)
}
function itemInfo(id){
 if(crest(id)){
  const mark=guardianBook[crest(id)]
  return 'Earn '+mark.power+' on every future victory over '+mark.name+'.'
 }
 if(id.endsWith('Seed')&&Object.hasOwn(crops,id.slice(0,-4)))return 'Plant at the harbor · '+crops[id.slice(0,-4)].days+' day crop'
 if(id.startsWith('stored_'))return 'Place at a harbor workshop pad for free.'
 const recipe=recipes.find(r=>Object.hasOwn(r.cost,id))
 const purpose=relics[id]?.power||supplies[id]?.detail||notes[id]||(recipe?'Used for '+recipe.name+'.':recipes.find(r=>r.id===id)?.detail)
 const sale=items[id]?.sell
 return [purpose,sale?'Sell for '+sale+' each':''].filter(Boolean).join(' · ')
}
function choice(action,text,active=false,glyph=''){
 return '<button data-go="'+action+'" aria-pressed="'+active+'">'+(glyph?icon(glyph,16):'')+text+'</button>'
}
const wallet=p=>'<b class="trader-balance">'+enamel('Gem',22)+(p.inv.crystal||0)+' crystals</b>'
const packTabs=(p,tab)=>'<div class="trader-top">'+wallet(p)+choice('craft','Craft',false,'Hammer')+choice('boutique','Shops',false,'ShoppingBag')+'</div>'+
 '<div class="trader-tabs">'+choice('pack-adventure','Adventure',tab==='adventure','Swords')+choice('pack-farm','Farm & build',tab==='farm','Wheat')+choice('pack-wardrobe','Gear',tab==='wardrobe','Shirt')+'</div>'
export function packPage(p,tab){
 const top=packTabs(p,tab)
 if(tab==='wardrobe'){
  const owned=list.filter(q=>q.slot&&p.outfitter?.owned?.[q.id])
  let html=top+'<p>Owned · '+owned.length+' / '+list.filter(q=>q.slot).length+' pieces. Change equipment in town.</p>'
  for(const slot of gearSlots){
   const worn=wears(p,slot),choices=owned.filter(q=>q.slot===slot)
   html+='<h3 class="trader-category">'+slotLabel[slot]+'<button data-go="boutique-'+slot+'">Browse '+icon('ChevronRight',14)+'</button></h3>'
   if(!choices.length)html+='<small>Standard equipment</small>'
   else html+=choices.sort((a,b)=>(b===worn)-(a===worn)).map(q=>card(p,q)).join('')
  }
  return html
 }
 const farm=tab==='farm', entries=Object.entries(p.inv).filter(([id,n])=>n>0&&id!=='crystal'&&farmItem(id)===farm)
 const links=farm?[['boutique-farm','Seeds','Wheat'],['boutique-builder','Materials','Hammer'],['homestead','Place','House']]:
  [['boutique-arms','Weapons','Swords'],['boutique-plate','Armor','Shield'],['shipyard','Skiff','Sailboat']]
 let html=top+'<div class="trader-links">'+links.map(([key,label,glyph])=>choice(key,label,false,glyph)).join('')+'</div>'
 if(!entries.length)return html+'<p>Empty for now. Try '+(farm?'gathering at Willowstead':'an expedition from the ferry')+'.</p>'
 const groups=farm?[['Seeds',id=>id.endsWith('Seed')],['Crops & provisions',id=>Object.hasOwn(crops,id)||['fish','apple','honey','bramble','Fireplum','Moonpea','Sunmelon','cloudBloom'].includes(id)],['Building & crafting',()=>true]]:
  [['Field supplies',id=>['potion','bomb','meals'].includes(id)||Object.hasOwn(supplies,id)],['Relics & spoils',()=>true]]
 for(const [title,match] of groups){
  const rows=entries.filter(([id])=>match(id))
  if(!rows.length)continue
  html+='<h3>'+title+'</h3><div class="trader-inv">'+rows.map(([id,n])=>{
   entries.splice(entries.findIndex(row=>row[0]===id),1)
   const info=itemInfo(id)
   return '<div>'+itemArt(id)+'<span>'+esc(itemName(id))+(info?'<small>'+esc(info)+'</small>':'')+'</span><b>× '+n+'</b></div>'
  }).join('')+'</div>'
 }
 return html
}
export const shopHeading=key=>shops[key.split('-')[1]]?.[0]||'Harbor exchange'
function card(p,q,confirm=false){
 const {action,lock,owned,equipped}=offer(p,q)
 const worn=q.slot&&wears(p,q.slot)
 const label=equipped?'Wearing':owned?'Owned':enamel('Gem',16)+' '+q.price
 const cta=lock||(action==='buy'?(confirm?'Confirm':'Buy'):equipped?'Store':'Equip')
 const verb=lock?'':action==='buy'&&!confirm?'order-'+q.id:'merch-'+q.id+'-'+action+':'+shopSerial(p)
 return '<div class="trader-card'+(equipped?' wearing':'')+(confirm?' review':'')+'">'+illustration(q)+
  '<span>'+(q.slot?'<small class="trader-tier">'+q.series+' · '+slotLabel[q.slot]+'</small>':'')+'<b>'+q.name+'</b><small>'+q.detail+'</small></span>'+
  '<div><b>'+label+'</b><button data-go="'+verb+'" '+(lock?'disabled':'')+'>'+cta+'</button></div>'+
  (confirm?'<section>'+(worn?'Replaces '+worn.name+' · stored in Gear.<br>':'')+
  (q.slot?'Equips on purchase. ':'')+'Balance after purchase · '+(p.inv.crystal-q.price)+
  ' <button data-go="order-cancel">Cancel</button></section>':'')+'</div>'
}
export function shopPage(ui,key){
 const p=ui.p,[,id,suffix]=key.split('-'),shop=shops[id],line=Number(suffix)||1
 let html='<div class="trader-top">'+wallet(p)+choice(shop?'boutique':'bag',shop?'All shops':'Pack',false,shop?'ShoppingBag':'Backpack')+'</div>'
 if(!shopSafe(p))html+='<p>Browse here. Return to town to buy or equip gear.</p>'
 if(!shop){
  html+='<div class="trader-directory">'+Object.entries(shops).map(([shop,[name,glyph]])=>
   '<button data-go="boutique-'+shop+'">'+medal(glyph,colors[shop])+'<span>'+name+'<small>'+list.filter(q=>q.shop===shop).length+' goods</small></span></button>'
  ).join('')+'</div>'
  return html+'<div class="trader-links">'+choice('market','Sell & restock',false,'Gem')+choice('pack-wardrobe','My gear',false,'Shirt')+'</div>'
 }
 html+='<div class="trader-tabs">'+shop.slice(2).map((name,i)=>choice('boutique-'+id+'-'+(i+1),name,i+1===line)).join('')+'</div>'
 html+='<p>'+hints[id]+'</p>'
 if(id==='navy'){
  const fit=fleetStats(p)
  html+='<div class="trader-top"><small>'+ (100+10*fit.armor)+' hull · '+(25+fit.cannon*3)+' damage</small>'+choice('shipyard','Refit',false,'Sailboat')+'</div>'
 }
 if(id==='farm')html+='<div class="trader-links">'+choice('seed','Seed pouch',false,'Sprout')+choice('market','Crystal Market',false,'ShoppingBag')+'</div>'
 if(id==='builder')html+='<div class="trader-links">'+choice('homestead','Workshop',false,'Hammer')+choice('pack-farm','Materials',false,'TreePine')+'</div>'
 if(id==='angler')html+='<div class="trader-links">'+choice('fishBook','Fishing log',false,'FishSymbol')+choice('homestead','Use sonar',false,'Waves')+'</div>'
 if(gearSlots.includes(id)){
  const worn=wears(p,id)
  html+='<div class="trader-top"><small>Equipped · '+(worn?worn.name:'Standard')+'</small>'+choice('pack-wardrobe','My gear',false,'Shirt')+'</div>'
 }
 return html+list.filter(q=>q.shop===id&&q.line===line).map(q=>card(p,q,ui.order===q.id&&offer(p,q).action==='buy')).join('')
}
export function shopGo(ui,key){
 if(key==='boutique'||key.startsWith('boutique-')){
  ui.order=null
  if(key!==ui.modal)ui.open(key)
  return true
 }
 if(key.startsWith('pack-')){
  ui.packTab=key.slice(5)
  if(ui.modal!=='bag')ui.open('bag')
  else {ui.renderMenu();document.querySelector('#panel main').scrollTop=0}
  return true
 }
 if(key.startsWith('order-')&&ui.modal.startsWith('boutique')){
  ui.order=key.slice(6)
  ui.renderMenu()
  return true
 }
 if(key.startsWith('merch-')&&(ui.modal==='bag'||ui.modal.startsWith('boutique'))){
  const [,id,intent]=key.split('-')
  ui.order=null
  ui.game.act('merch',id,intent)
  return true
 }
 return false
}
