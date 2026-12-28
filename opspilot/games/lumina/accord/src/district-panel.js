import {earshot} from './earshot.js'
import {roof} from './cartography.js'
import {districts,districtAt,districtFlags,districtPoints,orders,seals,cacheVisible,priceFor} from './districts.js'
import {icon} from './icons.js'
import {itemName,crops} from './town.js'
import {itemArt} from './boutique.js'
const distance=(p,d)=>Math.hypot(p.x-d.x,p.z-d.z)
export const neighborhood=p=>p.zone==='harbor'&&districts.find(d=>Math.abs(d.x-p.x)<=27&&Math.abs(d.z-p.z)<=23)
const held=(p,m)=>p.inv[m.need]||0
const has=(p,m)=>held(p,m)>=m.amount
const deliverable=(p,d)=>d.merchants.filter(m=>!(districtFlags(p,d)&m.bit)&&has(p,m)).length
const route=(p,q)=>Math.ceil(distance(p,q))+' m'
const banner=(d,title,detail)=>'<div class="ward-crest" style="--tint:'+d.dye+';--edge:'+d.silk+'">'+icon(d.icon,35)+'<div><small>'+detail+'</small><strong>'+title+'</strong></div></div>'
const home={id:'honeybell',name:'Honeybell',icon:'Anchor',dye:'#2c6374',silk:'#ffe192',x:0,z:0}
const back=tile=>tile('ward-list','Map','All 14 districts','Shops, orders and beacon passage')
export function wardLink(p,tile){
 return tile('ward-list','Castle','Harbor districts','84 traders · '+seals(p)+' / 14 beacons lit')
}
function guide(ui,tile){
 const p=ui.p
 const current=neighborhood(p)||home
 const pins=[...districts,home].sort((a,b)=>a.z-b.z||a.x-b.x)
 let html='<div class="ward-atlas" aria-label="Harbor districts, north at top">'+pins.map((d,i)=>{
  const done=d===home||!!(districtFlags(p,d)&64)
  const dest=d===home?'coach-honeybell':d.id
  return '<button style="--tint:'+d.dye+';--edge:'+d.silk+'" data-go="ward-'+dest+'" aria-label="'+(d===home?'Return to ':'Explore ')+d.name+'" title="'+d.name+'" class="'+(d===current?'here ':'')+(done?'lit':'')+'">'+icon(d.icon,23)+'<small>'+(d===home?'Home':i+1)+'</small></button>'
 }).join('')+'</div>'
 const completed=districts.reduce((n,d)=>n+orders(p,d),0)
 html+='<p>'+completed+' / 84 orders · '+seals(p)+' / 14 beacons lit</p><p>Complete any two orders in a district, then solve its beacon riddle for free passage and a buried parcel.</p>'
 if(current!==home)html+=tile('ward-coach-honeybell','Anchor','Return to Honeybell','Free passage to the village square')
 const list=districts.slice().sort((a,b)=>deliverable(p,b)-deliverable(p,a)||distance(p,a)-distance(p,b))
 for(const d of list){
  const ready=deliverable(p,d),flags=districtFlags(p,d)
  const state=flags&64?cacheVisible(p,d)?'Parcel hidden':d.seal:orders(p,d)>=2?'Riddle ready':orders(p,d)+' / 2 orders'
  html+=tile('ward-'+d.id,d.icon,(pins.indexOf(d)+1)+' · '+d.name+' · '+route(p,d),
    (ready?ready+' ready to deliver · ':'')+state+' · '+d.merchants.filter(m=>m.boutique).map(m=>m.shop).join(', '))
 }
 return html
}
const source={
 ore:'Mine the Lumen vein east of Crystal Market.',fish:'Cast at the fishing pier or take a skiff to a shoal.',
 pearl:'Try the fishing pier or buy one at Crystal Market.',apple:'Shake the apple grove west of the market.',
 bramble:'Pick wild berries on the west side of town.',honey:'Gather honey at the apple grove.',
 fir:'Gather silver fir tips by the old mill.',essence:'Search the wild berries or trade at Crystal Market.',
 scale:'Hunt a wolf in Frostpine Outpost.'
}
function trader(ui,tile,d,m,act){
 const p=ui.p,flags=districtFlags(p,d),finished=!!(flags&m.bit)
 const price=priceFor(p,d,m)
 let html=banner({...d,icon:m.symbol},m.name+' · '+m.shop,d.name+' / '+p.inv.crystal+' crystals')
 if(m.boutique)html+=tile('boutique-'+m.boutique,m.symbol,'Browse '+m.shop.toLowerCase(),'Compare prices and equipment')
 else html+=act('buy-'+(p.wardSerial||0),'Buy '+itemName(m.stock)+' · '+price+' crystals',m.detail+' · '+(p.inv[m.stock]||0)+' held',m.symbol,(p.inv.crystal||0)<price,itemArt(m.stock))
 if(finished)html+='<blockquote>Order filled. Your name is on our contributors’ plaque.</blockquote>'
 else{
  const request=m.amount+' × '+itemName(m.need)
  html+='<h3>Local order</h3><p>'+request+' · '+held(p,m)+' held</p>'
  html+=act('order','Deliver to '+m.name,'+'+m.pay+' crystals · +8 XP','HandHeart',!has(p,m),itemArt(m.need))
  if(!has(p,m)){
   html+='<p>'+(source[m.need]||'Grow this crop in the Honeybell garden.')+'</p>'
   if(crops[m.need])html+=tile('boutique-farm','Sprout','Buy seeds','Look for '+itemName(m.need))
   else if(['pearl','essence','ore','fish'].includes(m.need))html+=tile('market','ShoppingBag','Trade at Crystal Market')
  }
 }
 return html+tile('ward-'+d.id,d.icon,d.title,orders(p,d)+' / 6 orders filled · View this district')
}
function story(ui,tile,d,q){
 const p=ui.p,flags=districtFlags(p,d),lit=!!(flags&64)
 const near=q&&distance(p,q)<=(q.npc&&ui.chatting?earshot:q.range+.12)
 const act=(item,title,detail,sym,off=false,graphic='')=>ui.option({action:'district',id:q.id,item},title,detail,sym,off,graphic)
 const m=d.merchants.find(v=>v.id===q?.id)
 if(near&&m)return trader(ui,tile,d,m,act)
 if(near&&q.id===d.cache.id&&cacheVisible(p,d)){
  return banner(d,'Three glowing stones',d.name)+act('unearth','Unearth the parcel',itemName(d.prize)+' · +10 crystals','Gem',false,itemArt(d.prize))
 }
 let html=banner(d,d.title,d.name+' / '+orders(p,d)+' of 6 orders')
 html+='<blockquote>'+(lit?d.ending:d.story)+'</blockquote>'
 if(lit){
  html+='<p>'+icon('Medal',17)+' '+d.seal+' · Passage unlocked</p><p>'+(cacheVisible(p,d)?d.clue:'Parcel recovered · '+itemName(d.prize))+'</p>'
  if(distance(p,d.beacon)>5)html+=tile('ward-coach-'+d.id,'Zap','Travel to '+d.name,'Free beacon passage')
 }else if(orders(p,d)<2)html+='<p>Help any two traders below, then solve the riddle in the square.</p>'
 else if(near&&q.id===d.id){
  html+='<h3>Restore the beacon</h3><p>'+d.riddle+'</p>'
  for(let i=0;i<3;i++){
   const j=(i+districts.indexOf(d)+1)%3
   html+=act('answer'+j,d.choices[j],'',d.icon)
  }
 }else html+=tile('ward-walk-'+d.id,d.icon,'Solve the beacon riddle',route(p,d)+' · +20 crystals · +24 XP')
 if(!near&&!lit&&orders(p,d)<2)html+=tile('ward-walk-'+d.id,'Footprints','Walk to '+d.name,route(p,d)+' · Visit the plaza')
 html+='<h3>Shops and orders</h3>'
 for(const a of d.merchants.slice().sort((a,b)=>Number(has(p,b))-Number(has(p,a)))){
  const supplied=!!(flags&a.bit)
  const task=supplied?'Order filled':(has(p,a)?'Ready · ':'Bring ')+a.amount+' × '+itemName(a.need)
  html+=tile('ward-walk-'+a.id,a.symbol,a.name+' · '+(a.boutique?a.shop:itemName(a.stock)),task+' · '+route(p,a))
 }
 return html
}
export function districtMenu(ui,tile){
 if(ui.p.zone!=='harbor')return tile('dock','Anchor','Return to the harbor')
 if(ui.p.mode!=='farm')return tile('mode','Sprout','Switch to Explore','The markets reopen in peacetime.')
 const d=districtAt(ui.subject?.id),q=districtPoints.find(a=>a.id===ui.subject?.id)
 return '<div class="ward-book">'+(d?story(ui,tile,d,q)+back(tile):guide(ui,tile))+'</div>'
}
export function districtGo(ui,k){
 const id=k.slice(5)
 if(id.startsWith('coach-')){
  ui.close()
  return ui.game.act('district',id.slice(6),'coach')
 }
 if(id.startsWith('walk-')){
  const q=districtPoints.find(a=>a.id===id.slice(5))
  if(q)return ui.game.go(q,true)
 }
 ui.open('district',{id})
}
export function drawDistrictMap(p,rect,dot,caption,large,c){
 for(const d of districts){
  if(Math.abs(d.x-p.x)>75||Math.abs(d.z-p.z)>65)continue
  rect(d.x,d.z,54,46,'#426158')
  rect(d.x,d.z,54,3.4,'#dfbc8d88')
  rect(d.x,d.z,3.4,46,'#dfbc8d88')
  dot(d,6,d.silk);dot(d,5.6,d.dye)
  dot(d,1.72,(districtFlags(p,d)&64)?'#70fff3':'#ffd77e')
  for(const m of d.merchants){
   roof(c,{x:m.stall.x,z:m.stall.z,w:5.6,d:3.4},d.dye)
   dot(m,.78,districtFlags(p,d)&m.bit?'#a4cbc8':has(p,m)?'#a3ffb3':'#ffcf80')
   if(large)caption(m.name,m.stall.x,m.stall.z+.52,'#fff',1.64)
  }
  if(large)caption(d.name,d.x,d.z+.62,'#fff3c4',2)
 }
}
