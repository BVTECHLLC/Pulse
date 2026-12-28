import {earshot} from './earshot.js'
import {itemArt} from './boutique.js'
import {designs} from './homestead.js'
import {atelier,sealGifts,districtsByPort,indoorPoints,nextTask,offers,phase,progressInTown,sealCount} from './frontier-houses.js'
import {itemName} from './town.js'
import {outer,frontierPoints,frontierHint,siteOptions,siteText,canHelp} from './frontier.js'
import {outports} from './outer-isles.js'
import {icon} from './icons.js'

// Names and dialogue come from the local island tables. No player-supplied
// text or arbitrary packet fields are interpolated into the journal.
const button=(key,sym,title,sub='')=>'<button class="row" data-go="'+key+'">'+icon(sym,23)+'<span>'+title+(sub?'<small>'+sub+'</small>':'')+'</span>'+icon('ChevronRight',17)+'</button>'
const meters=a=>'<div class="isle-lights" aria-label="Survey lights">'+a.marks.map((on,i)=>'<span class="'+(on?'lit':'')+'">'+icon(on?'Check':'MapPin',15)+['West','North','East'][i]+'</span>').join('')+'</div>'
const directions=['West','North','East']
const distances=(p,q)=>Math.round(Math.hypot(p.x-q.x,p.z-q.z))+' m'
const badge=(sym,txt)=>'<span class="isle-badge">'+icon(sym,16)+txt+'</span>'
function routes(p){
 let main=0,help=0
 const list=Object.values(outer).map(d=>{
  const a=p.frontier?.[d.id]
  if(a?.claimed)main++
  if(a?.helped)help++
  const progress=a?.claimed?d.badge:a?.open?'Cave charted':a?.solved?'Visit the keeper':a?.taken?a.step+' / 3 sites':d.quest
  return button('route-'+d.id,d.icon,d.name+' · '+d.town,progress+' · '+sealCount(p,d.id)+'/8 seals'+(a?.helped?' · Town friend':''))
 }).join('')
 return '<h3>Five island towns</h3><p>'+main+' / 5 guardian badges · '+help+' / 5 town friendships</p>'+list
}
function dialogue(ui,d,a,q){
 const p=ui.p
 const act=(item,name,sub,sym='Check',off=false)=>ui.option({action:'frontier',id:q.id,item},name,sub,sym,off)
 const npc=d.npcs.find(n=>n.id===q.id)
 const i=d.sites.findIndex(n=>n.id===q.id)
 const speech=(line)=>'<blockquote>'+line+'</blockquote>'
 if(!npc&&i<0)return ''
 let text=''
 if(npc){
  text='<h3>'+npc.name+' · '+npc.role+'</h3>'
  if(npc===d.npcs[0]){
   if(!a.taken)return text+speech(d.line)+act('begin','Accept · '+d.quest,'Find three marked sites and unravel the village secret.','ScrollText')
   return text+speech(a.claimed?d.thanks:a.open?d.reveal:a.solved?'All three signs are clear. Speak to '+d.npcs[2].name+' on the quay.':d.clue)
  }
  if(npc===d.npcs[1]){
   if(a.helped)return text+speech(d.sideEnd)+badge('Heart',d.town+' friend')
   const ready=canHelp(p,d)
   return text+speech(d.side)+'<p>'+d.proof+'</p>'+act('help',d.cost?'Hand over supplies':'Share your record','10 crystals · 3 shards · 35 XP','HandHeart',!ready)
  }
  if(!a.solved)return text+speech(a.taken?d.clue:'Start with '+d.npcs[0].name+' at the landing. I am guarding a passage that only opens when the old signs align.')
  if(!a.open)return text+speech(d.reveal)+act('reveal','Mark the hidden cave','12 crystals · 2 potions · 40 XP','MapPin')
  if(a.claimed)return text+speech(d.thanks)+badge('Medal',d.badge)
  if(p.bosses?.[d.boss]>0)return text+speech(d.thanks)+act('claim','Claim the '+d.badge+' badge','30 crystals · 5 raid dust · 90 XP','Trophy')
  return text+speech(d.reveal)+'<p>'+outports[d.id].tactic+'</p>'
 }
 const site=d.sites[i]
 text='<h3>'+site.name+' · '+directions[i]+'</h3>'
 if(a.solved)return text+speech('The three signs are aligned. Return to '+d.npcs[2].name+'.')
 const options=siteOptions(d,a,i)
 if(!options.length)return text+badge('Check','Site complete')
 return text+speech(siteText(d,i))+options.map(o=>act(o.item,o.label,'',d.icon)).join('')
}
function sealBook(p,port){
 const count=sealCount(p,port),gift=designs[sealGifts[port].slice(7)]
 const seals=districtsByPort[port].map(h=>{
  const collected=phase(p,h)===4
  return '<span role="img" aria-label="'+(collected?h.seal:'Missing seal at '+h.name)+'" title="'+(collected?h.seal:h.name)+'" style="--trade:'+h.hue+'" class="'+(collected?'collected':'')+'">'+icon(h.icon,18)+'</span>'
 }).join('')
 return '<div class="workshop-seals">'+seals+'</div><p>'+icon(gift.icon,15)+' '+(count===8?'Home gift earned · '+gift.name+' · Place at the harbor workshop.':'Collect all eight seals for a '+gift.name+' at home.')+'</p>'
}
function journal(ui,d,a){
 const p=ui.p,points=frontierPoints(ui.s)
 const q=points.find(n=>n.id===ui.subject?.id)
 const near=q&&Math.hypot(p.x-q.x,p.z-q.z)<=(q.npc&&ui.chatting?earshot:q.range+.12)
 const path=(point,sym,label,detail)=>button('isle-'+point.id,sym,label,detail+' · '+distances(p,point))
 const local=outports[d.id]
 let html='<div class="isle-banner">'+icon(d.icon,35)+'<div><small>'+d.name+' / '+d.town+'</small><strong>'+d.quest+'</strong></div></div>'
 if(near)html+=dialogue(ui,d,a,q)
 if(!a.open&&a.taken)html+=meters(a)
 html+='<h3>Next stop</h3><p>'+frontierHint(p)+'</p>'
 if(a.taken&&!a.solved){
  if(!near||q.id===d.npcs[1].id||(!q.npc&&(d.id==='falls'||d.id==='solar')))html+='<p>'+d.clue+'</p>'
  for(const [i,site] of d.sites.entries()){
   const on=a.marks[i]===1
   const tag=d.id==='solar'?(on?'Lit':'Dark'):on?'Done':directions[i]
   html+=path(site,on?'Check':'MapPin',site.name,tag)
  }
 }
 if(a.open){
  html+=button('descend','Mountain','Enter the hidden cave',d.guardian+' · '+distances(p,d.cave))
  html+='<p>'+local.tactic+'</p><p>'+local.title+' · '+local.power+'</p>'
 }
 const [guide,helper,keeper]=d.npcs
 const jobs=[
  [guide,'MessageCircle',a.taken?'Read the clue':'Start the quest'],
  [helper,'HandHeart',a.helped?'Town friend':canHelp(p,d)?'Ready to help':'Local request'],
  [keeper,'WandSparkles',a.claimed?'Badge earned':a.open?'Guardian badge':'Secret passage']
 ]
 if(a.solved&&!a.claimed)jobs.unshift(jobs.pop())
 html+='<h3>On the quay</h3>'+jobs.map(([n,sym,label])=>path(n,sym,n.name+' · '+n.role,label)).join('')
 const rooms=districtsByPort[d.id]
 html+='<h3>Workshops · '+progressInTown(p,d.id)+'/8 favors · '+sealCount(p,d.id)+'/8 seals</h3>'
 html+=sealBook(p,d.id)
 html+='<p>Tap to walk inside. Four doors face the quay. Beyond the glowing line, watch for monsters on the way to the towers.</p>'
 for(const h of rooms){
  const detail=phase(p,h)===4?h.seal:phase(p,h)?nextTask(p,h):h.keeper+' · '+h.role
  html+=path(h.door,h.icon,h.name,detail)
 }
 return html
}
const stockLinks=[
 ['elixir','Apothecary'],['arms','Weaponsmith'],['farm','Seed exchange'],['angler','Tackle house'],
 ['plate','Armorer'],['gems','Lapidary'],['cloth','Tailor'],['navy','Skiff works']
]
function workshop(ui,h){
 const p=ui.p,stage=phase(p,h),d=outer[h.port]
 const subject=indoorPoints(h).find(q=>q.action==='frontier'&&q.id===ui.subject?.id)
 const here=subject&&Math.hypot(subject.x-p.x,subject.z-p.z)<=(subject.npc&&ui.chatting?earshot:subject.range+.12)?subject:null
 const walk=(q,sym,txt,sub)=>button('isle-'+q.id,sym,txt,sub)
 const act=(item,txt,sub,sym,off=false,art='')=>ui.option({action:'frontier',id:here.id,item},txt,sub,sym,off,art)
 const owner=here?.npc
 let html='<div class="isle-banner">'+icon(h.icon,33)+'<div><small>'+d.town+' / '+h.role+'</small><strong>'+h.keeper+' · '+h.name+'</strong></div></div>'
 if(!stage){
  html+=owner?'<blockquote>'+h.line+'</blockquote>'+act('begin','Help with '+h.quest,
   (h.need?'Bring 1 '+itemName(h.need)+' · ':'')+(h.need?16:9)+' crystals · '+(h.index<4?12:20)+' XP · Local discount','ScrollText'):
    walk(h.resident,'MessageCircle','Meet '+h.keeper,'Shop and start a favor · '+h.quest)
 }else if(stage<3){
  const q=h.stations[h.order[stage-1]],label=nextTask(p,h),need=stage===1&&h.need
  html+='<h3>'+h.quest+' · '+stage+'/2</h3>'
  if(need){
   const shop=districtsByPort[h.port].find(room=>room.stock.includes(need))
   html+='<p>Uses 1 '+itemName(need)+' · '+(p.inv[need]||0)+' held. Sold at '+shop.name+'.</p>'
  }
  html+=here?.id===q.id?act('work-'+stage,label,q.name,h.icon,!!need&&!p.inv[need]):walk(q,'Navigation',label,'Walk to the '+q.name.toLowerCase())
 }else if(stage===3){
  html+=badge('Check',h.quest+' · Discount earned')+'<blockquote>'+h.hint+'</blockquote>'
  for(const q of Object.values(h.stations)){
   html+=here?.id===q.id?act('search','Search '+q.name,'Look for a hidden seal','Eye'):walk(q,'Footprints','Inspect '+q.name,'Walk over')
  }
 }else{
  html+=badge('Medal',h.seal+' · '+sealCount(p,h.port)+'/8 '+d.town+' seals')
  html+='<p>'+h.quest+' complete · Found 1 '+itemName(h.loot)+' and 5 crystals.</p>'+sealBook(p,h.port)
 }
 if(owner){
  html+='<h3>Local goods · '+(p.inv.crystal||0)+' crystals</h3>'
  if(stage>=3)html+='<p>Friend prices apply at this counter.</p>'
  for(const offer of offers(p,h)){
   const {key,cost,sym,item,use}=offer
   html+=act(item,'Buy '+itemName(key)+' · '+cost+' crystals',use+' · '+(p.inv[key]||0)+' held',sym,!(p.inv.crystal>=cost),itemArt(key))
  }
  const [type,label]=stockLinks[h.index]
  html+=button('boutique-'+type,'ShoppingBag',label,'Browse the full collection')
 }else if(stage)html+=walk(h.resident,'ShoppingBag','Trade with '+h.keeper,'Browse the local shelves')
 html+=button('dock','DoorOpen','Back to '+d.town,h.index>=4?'Watch for monsters outside.':'Return to the quay.')
 return '<section class="isle-book" style="--isle:'+outports[h.port].hue+'">'+html+'</section>'
}
export function frontierMenu(ui){
 const p=ui.p,d=Object.hasOwn(outer,p.zone)&&outer[p.zone],a=d&&p.frontier?.[d.id]
 if(p.duel||p.arena)return '<p>Finish your match to follow a quest.</p>'
 if(atelier(p.zone))return workshop(ui,atelier(p.zone))
 const story=a?journal(ui,d,a):'<p>Visit each landing, help the residents and discover the secret passage to a guardian. Complete local requests to earn ship upgrades.</p>'
 return '<section class="isle-book" style="--isle:'+(d?outports[d.id].hue:'#237a8e')+'">'+story+routes(p)+'</section>'
}
export function frontierGo(ui,k){
 if(ui.modal!=='frontier'||ui.p.duel||!k.startsWith('isle-'))return
 const h=atelier(ui.p.zone)
 const destinations=h?indoorPoints(h):[...frontierPoints(ui.s),...(districtsByPort[ui.p.zone]||[]).map(h=>h.door)]
 const q=destinations.find(n=>n.id===k.slice(5))
 if(q)ui.game.go(q,true)
}
