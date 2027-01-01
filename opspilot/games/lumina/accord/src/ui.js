import {fieldControls} from './controls.js'
import {forgePage,forgeGo,forgeStamp} from './forge.js'
import {glassPanel,glassLink} from './glass-panel.js'
import {readMark} from './glass-lane.js'
import {earshot,speaker} from './earshot.js'
import {boostHint} from './helm.js'
import {courtLink,courtMarker,courtPanel,updateOrderTimers} from './court-panel.js'
import {bellExit,bellRooms,bellColors,bellHint,rescued} from './bellspire.js'
import {displayRelease,releaseTitle,changes,version} from '../../vale/release.js'
import {seaSelection,channel,atoll,shore,roof,orchard,rose,bearing,lettering,chart as atlasSize,chartPoint} from './cartography.js'
import {freeSail,chartLabels,harborReturn} from './helm.js'
import {neighborhood,wardLink,districtMenu,districtGo,drawDistrictMap} from './district-panel.js'
import {traders,orders,districtFlags,cacheVisible} from './districts.js'
import {atelier,districtsByPort,nextTask} from './frontier-houses.js'
import {outports,unlockedTier} from './outer-isles.js'
import {outer,caveOpen,frontierHint} from './frontier.js'
import {frontierMenu,frontierGo} from './frontier-panel.js'
import {rosterPortrait,paintRosterPortrait} from './models/roster-portrait.js'
import {packPage,shopGo,shopHeading,shopPage,itemArt} from './boutique.js'
import {shopSerial} from './merchandise.js'
import {shipyard} from './shipyard.js'
import {challenges,handleChallenge,prompt,battleRow,reloadTime,castPrompt} from './challenges.js'
import {isDepth,depthPlan,depthTier,depthHint} from './depths.js'
import {depthMap} from './models/depths.js'
import {homesteadGo,homesteadMenu} from './homestead-panel.js'
import {tuning} from './voyage.js'
import {weights} from './rewards.js'
import {fieldGuide,huntLink} from './guardian-panel.js'
import {icon,crest} from './icons.js'
import {enamel} from './enamel.js'
import {profiles,graphicsModes,read,save} from './device.js'
import {townOptions,lore,villagers,crops,journal,dialogue,produceIcon,itemName,questTarget} from './town.js'
import {points,closest} from './passages.js'
import {jobs,labels,indoors,dist,isSafe,xpGoal,voyage} from './sim.js'
import {zones,houses,plots,dock,sites,wharves} from './map.js'
import {abilities,towerRange} from './combat.js'
import {expeditions} from './relics.js'
import {surveys,surveyCount} from './surveys.js'
import {siegeOptions,siegeSummary} from './siege.js'
import {audio} from './audio.js'
import {scenery} from './landmarks.js'
import {willowGo,willowPanel} from './willow-panel.js'
import {settlementOptions,settlementSummary} from './settlement.js'
import {islands,ports,hotspots,bounds,whirlpools,lanterns,seaSurveys} from './sea.js'
import {catchList} from './riding.js'
import {drift} from './drift.js'
import {patrols} from './corsairs.js'
import {winterFish,longCast,fish,gauge,ground,rareFish,tideAt,reefFish,trophyFish,caughtSpecies,tackle} from './angling.js'
import {assetURL} from './asset-url.js'
const portrait=job=>'<img class="portrait" alt="" src="'+assetURL('portraits/'+(jobs.includes(job)?job:'Knight')+'.webp')+'">'
import credits from './credits.txt'
export const $=id=>document.getElementById(id)
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';')
const button=(action,symbol,text='',cls='',extra='')=>`<button class="${cls}" data-go="${action}" ${extra}>${symbol?(['Swords','BookOpen','Backpack'].includes(symbol)||action.startsWith('route-')?enamel(symbol,23):icon(symbol)):''}${text}</button>`
const tile=(action,symbol,name,desc='',disabled=false,graphic='')=>`<button class="row" data-go="${action}" ${disabled?'disabled':''}>${graphic||enamel(symbol,29)}<span>${esc(name)}${desc?'<small>'+esc(desc)+'</small>':''}</span>${disabled?'':icon('ChevronRight',16)}</button>`
const tools=(...args)=>args.map(([k,i,s])=>button(k,i,'','square','aria-label="'+s+'" title="'+s+'"')).join('')
const jobsIcon=['Shield','WandSparkles','BowArrow','Axe','Swords','Moon']
const zoneIcon={glassfin:'Gem',wicklight:'Flame',bellspire:'Castle',gearhall:'Castle',belfry:'Castle',registry:'Castle',tideworks:'Castle',lanterncrown:'Castle',hourcourt:'Castle',...Object.fromEntries(Object.entries(outports).map(([k,d])=>[k,d.icon])),orchid:'Flower2',gale:'Castle',lagoon:'Waves',settlement:'TentTree',arena:'Trophy',sea:'Sailboat',harbor:'Anchor',ember:'Castle',caldera:'Mountain',frost:'Snowflake'}
const scheduled=()=>['harbor','ember','caldera','frost','settlement','orchid','gale','lagoon',...Object.keys(outports)].filter(id=>zones[id])
const nameOf=id=>isDepth(id)?depthPlan(id).name+' · '+depthTier(id):id==='sea'?'Tidebound Passage':zones[id]?.name||bellRooms[id]||atelier(id)?.name||houses.find(q=>q.id===id)?.name||''
const insignia={court:'Clock',glass:'BookMarked',witness:'BookOpen',updates:'BookOpen',district:'Castle',bestiary:'Shield',frontier:'Sailboat',tiers:'Flame',shipyard:'Anchor',challenges:'Swords',homestead:'Trophy',raids:'Castle',atlas:'Compass',siege:'Bomb',voyages:'Compass',settle:'TentTree',mounts:'Footprints',arena:'Swords',fishBook:'Fish',map:'Map',talk:'BookOpen',bag:'Backpack',craft:'Hammer',market:'Gem',decorate:'Sparkles',journal:'BookOpen',lore:'BookOpen',ferry:'Ship',plot:'Sprout',seed:'Wheat',boutique:'ShoppingBag'}
const headings={court:'The Thirteenth Hour',glass:'Glass Lane',witness:'Tide station',updates:'What’s new',district:'Harbor districts',bestiary:'Guardian field guide',frontier:'The Outer Isles',tiers:'Cave tiers',shipyard:'Shipyard',challenges:'Duels & rankings',homestead:'Harbor workshop',raids:'Grand Voyage',atlas:'The Glasswake Isles',siege:'Galehaven',voyages:'Adventures',settle:'Settlement',mounts:'Riding companions',arena:'Duel arena',fishBook:'Angler’s log',role:'Choose your hero',settings:'Settings',map:'World map',talk:'Conversation',bag:'Adventurer’s pack',craft:'Workshop',market:'Crystal market',decorate:'Cottage decorations',journal:'Quest journal',lore:'The Crystal Accord',ferry:'Harbor ferry',plot:'Garden plot',seed:'Seed pouch',emote:'Crew & signals',credits:'Credits',help:'How to play'}
// The outer coast and the town share one traveler. Keep story progress in
// the journal even while that traveler is far from Dawnwell.
const outerCoast={
 harbor:'Honeybell Harbor',bloom:'Petal Isle',shoal:'Pearl Strand',mist:'Moonpine Isle',sun:'Sunspoke Cay',
 frost:'Snowbell Reach',willow:'Willowstead',brass:'Brassfall',dusk:'Violet Reach',field:'Dawnwell Vale',
 mine:'Gilded Deep',caldera:'Ember Crucible',astral:'Skyglass Vault',heart:'Prime Cavern',arena:'Halo Court',coast:'Tideglass Reach'
}
function passage(p,route=false){
 if(p.arena||p.zone==='sea'||indoors(p.zone))return ''
 const from=outerCoast[p.shores?.zone]||'Honeybell Harbor'
 return tile('nine','Ship',(route?'↗ · ':'')+'Nine Shores',isSafe(p)?
  from+' · Island farms, Dawnwell and the guardian gates':'Follow the path to the ferry dock')
}
function shoresJournal(p){
 const q=p.shores
 if(!q)return ''
 const next=['Seek Briarhart north of Dawnwell.','Enter Gilded Deep and track down Vaultheart.',
  'Find Cinderwing in Ember Crucible.','Follow Veyra into Skyglass Vault.','Claim the Prime Lumina Crystal in Prime Cavern.']
 const bell=['Speak to Orra in Dawnwell.','Defeat Briarhart.','Bring a scale to Orra.','Dawnwell’s bell rings again.']
 const objective=q.prime?'The Heart shines again.':next[q.keys]
 return '<h3>Nine Shores</h3><details><summary>'+icon(q.prime?'Check':'Gem')+
  '<span>The Heart of Lumina<small>'+esc(q.keys)+' / 4 keystones · '+esc(objective)+'</small></span></summary><article>'+
  '<div class="task"><span>Foes defeated on the shores</span><b>'+esc(q.kills)+'</b></div>'+
  '<p><b>Dawnwell’s bell</b> · '+esc(bell[q.quest])+'</p>'+passage(p)+'</article></details>'
}
const actionIcon={witness:'BookOpen',bell:'Castle',district:'MapPin',frontier:'MessageCircle',shipyard:'Sailboat',challenges:'Swords',depth:'Castle',homestead:'Trophy',reward:'Gem',siege:'Castle',survey:'Gem',cross:'Ship',boat:'Sailboat',land:'Anchor',settle:'TentTree',arena:'Trophy',fish:'Fish',talk:'MessageCircle',ferry:'Ship',enter:'House',exit:'DoorOpen',plot:'Sprout',gather:'Leaf',rest:'Heart',craft:'Hammer',market:'ShoppingBag',decorate:'Sparkles',lore:'BookMarked'}
const outerLink=p=>tile('frontier','Compass',outer[p.zone]?.town||'The Outer Isles',outer[p.zone]?frontierHint(p):'Five towns · Secret caves · '+Object.values(p.frontier||{}).filter(a=>a.claimed).length+'/5 guardian badges')
const atlasLink=p=>tile('atlas','Compass','The Glasswake Isles','3 guardians · '+surveyCount(p)+'/3 sigils · '+Object.values(expeditions).filter(d=>p.inv[d.relic]).length+'/3 rare relics')
const sprite=item=>Object.hasOwn(crops,item)?produceIcon(item):''
function art(a){
 const id=String(a).split(':').pop()
 if(/^(seed|plant):/.test(a)&&Object.hasOwn(crops,id))return itemArt(crops[id].seed)
 return /Seed$/.test(id)?itemArt(id):sprite(id)
}
const same=(node,text)=>{if(node.last!==text){node.innerHTML=text;node.last=text}}
function raidSummary(r){
 if(!r)return ''
 return '<div class="voylog"><b>Tier '+esc(r.tier)+' · '+esc(r.time)+'s · '+esc(r.dps)+' DPS</b><small>'+esc(r.damage)+' damage · '+esc(r.dodges)+' dodges · '+esc(r.interrupts)+' interrupts · '+esc(r.hits)+' hits taken</small>'+
  (r.spoils?'<small>+'+esc(r.spoils.xp)+' XP'+(r.spoils.trophy?' · Trophy earned · '+esc(r.spoils.trophy):'')+(r.spoils.crest?' · Rare crest · '+esc(r.spoils.crest):'')+'</small>':'')+
  (r.cards||[]).map(card=>'<div class="drop '+esc(card.rarity)+'">'+icon('Gem',17)+'<span>'+esc(card.item)+'</span>'+esc(card.rarity)+'</div>').join('')+
  (r.baseline?'<small>'+esc(r.baseline)+' · '+esc(r.dust)+' raid dust</small>':'')+'</div>'
}
let delay
export function toast(msg){
 if(!msg)return
 clearTimeout(delay);$('toast').textContent=msg;$('toast').hidden=false
 // Long discoveries and the two ending lines need enough reading time.
 delay=setTimeout(()=>$('toast').hidden=true,Math.min(8500,Math.max(3000,msg.length*54)))
}
export class UI{
 constructor(game){
  displayRelease(document,game.portal,'./health')
  this.game=game;this.role=read('role','Knight');this.name=read('name','Wayfarer')
  this.muted=read('mute')==='true';this.tracked=read('quest','moon')
  this.options=[];this.modal='';this.questCache=[]
  audio.mute(this.muted)
  this.reel=document.createElement('button')
  this.reel.id='reel';this.reel.dataset.go='interact';this.reel.hidden=true
  this.reel.innerHTML='<span></span><i><b></b></i>'
  $('hud').append(this.reel)
  $('crest').innerHTML=crest
  this.controls=fieldControls(this,toast)
  this.title();this.soundButtons()
  document.body.addEventListener('click',e=>{
   const tag=e.target.closest('.tag')
   if(tag?.action){game.go(tag.action,true);return}
   const n=e.target.closest('[data-go]');if(n&&!n.disabled)this.go(n.dataset.go)
  })
  $('veil').onclick=()=>this.close()
  document.body.addEventListener('change',e=>{
   if(e.target.matches('.graphicsMode')){
    game.profile.setGraphics(e.target.value)
    if(this.modal)this.renderMenu()
   }
   if(e.target.matches('.profile')){
    game.profile.select(e.target.value);this.title();if(this.modal)this.renderMenu()
   }
  })
 }
 soundButtons(){
  const speaker=['sound',this.muted?'VolumeX':'Volume2',this.muted?'Turn sound on':'Mute sound']
  $('titleTools').innerHTML=tools(speaker,['help','Info','How to play'],['full','Maximize2','Full screen'])
  $('titleTools').firstElementChild.insertAdjacentHTML('beforeend','<span>'+(this.muted?'Sound off':'Sound on')+'</span>')
  $('corner').innerHTML=tools(['camera','Eye','Cycle view · '+this.controls.hotkey('camera')],['journal','BookOpen','Quests · '+this.controls.hotkey('journal')],['bag','Backpack','Inventory · '+this.controls.hotkey('bag')],['settings','Settings','Settings (Esc)'],speaker)
 }
 selector(){
  const d=this.game.profile
  return `<label>${icon('Monitor',18)}<span>Device profile</span><select class="profile" aria-label="Device Profile Override">${profiles.map(k=>`<option value="${k}" ${k===d.id?'selected':''}>${k==='Auto'?'Auto · '+d.detected:k==='Tesla'?'Tesla · Parked':k}</option>`).join('')}</select></label>`
 }
 selectSlot(slot){
  const hero=this.game.slots?.[slot-1]
  this.game.slot=slot
  if(hero){
   this.name=hero.name
   this.role=jobs.includes(hero.job)?hero.job:'Knight'
  }
  this.title()
 }
 title(){
  const i=jobs.indexOf(this.role)
  $('device').innerHTML=this.selector()
  const g=this.game
  $('travelers').hidden=!g.portal||!!g.needsLogin
  document.querySelector('.studio').hidden=g.portal
  if(g.portal){
   document.querySelector('.edition').textContent=releaseTitle
   $('travelers').innerHTML=icon('ChevronLeft',17)+'Travelers'
   $('roles').hidden=true
   return
  }
  $('roles').innerHTML=icon(jobsIcon[i])+`<span>${esc(this.name)} <b>·</b> ${labels[i]}</span>`+icon('ChevronRight',17)
 }
 crossing(destination){
  $('title').hidden=$('hud').hidden=$('labels').hidden=true
  const panel=$('crossing')
  panel.classList.add('passage')
  same(panel,'<div><div class="voyager" aria-hidden="true"><i></i><i></i><i></i>'+icon('Ship',54)+'</div><small>UNDER SAIL · v'+version+'</small>'+esc(destination)+'<progress></progress></div>')
  panel.hidden=false
 }
 endCrossing(){
  $('crossing').hidden=true
  $('crossing').classList.remove('passage')
 }
 ready(){
  this.endCrossing()
  $('title').hidden=false
  $('start').disabled=false
  $('ageLine').hidden=this.game.portal
  if(this.game.portal&&this.game.needsLogin){
   this.title()
   $('start').innerHTML=icon('UserRound',20)+'Sign in to play'+icon('ArrowRight',21)
   $('status').textContent='18+ only · Choose your traveler to enter the realm.'
   return
  }
  $('start').innerHTML=icon('Play',20)+'Enter Lumina'+icon('ArrowRight',21)
  $('status').textContent=this.game.offline?'Solo  ·  Saves on this device':'Shared world  ·  Up to 16 adventurers'
 }
 get s(){return this.game.state}
 get p(){return this.s?.self}
 get chatting(){return !!this.modal&&speaker(this.subject)&&this.subject.action===this.modal}
 close(keepWalking=false){
  if(this.chatting)this.game.send({type:'act',action:'listen'})
  this.subject=null
  this.modal='';$('veil').hidden=$('panel').hidden=true
  document.body.classList.remove('panel-open')
  if(!keepWalking)this.game.reset?.()
 }
 open(key,q=null){
  if(this.modal===key&&q===null){this.close();return}
  if(this.chatting)this.game.send({type:'act',action:'listen'})
  this.modal=key;this.subject=q;this.options=[]
  if(this.chatting)this.game.send({type:'act',action:'listen',id:q.id,item:q.action})
  this.game.reset?.()
  document.body.classList.add('panel-open')
  $('veil').hidden=$('panel').hidden=false
  $('panel').querySelector('main').scrollTop=0
  this.renderMenu()
 }
 setSound(){
  this.muted=!this.muted;audio.mute(this.muted)
  if(!this.muted){audio.unlock();audio.play('ui')}
  save('mute',this.muted);this.soundButtons()
  if(this.modal==='settings')this.renderMenu()
 }
 go(k){
  const g=this.game,p=this.p
  if(k==='sound')return this.setSound()
  if(!k||g.departing||g.opening)return
  if(!['attack','roll','skill','block','support','ultimate','bomb','interact','line','boat','land','mode'].includes(k))audio.play('ui')
  if(k==='full'){
   if(document.fullscreenElement)document.exitFullscreen?.()
   else if(document.documentElement.requestFullscreen)document.documentElement.requestFullscreen().catch(()=>toast('Use your browser’s full-screen mode.'))
   else toast('Add Lumina to your Home Screen for full screen.')
   return
  }
  if(k==='travelers'&&g.portal){location.replace('../');return}
  if(k==='start'&&g.portal&&(g.needsLogin||!g.slots?.[g.slot-1]))return this.go('travelers')
  if(k==='start'){g.start({job:this.role,name:this.name});return}
  if(k==='close')return this.close()
  if(k==='leave'){g.checkpoint();location.reload();return}
  if(k.startsWith('hero-')){
   const job=jobs[Number(k.slice(5))]
   if(p){
    if(p.zone!=='harbor')return toast('Return to Lumina Harbor to change class.')
    g.act('job',undefined,job)
   }else this.name=($('name').value.trim()||'Wayfarer').slice(0,18)
   this.role=job;save('role',job);save('name',this.name);this.title();this.close();return
  }
  if(!p&&Object.hasOwn(headings,k))return this.open(k)
  if(!p)return
  if(k==='court-homes'||k==='court-pilots'){
   const relay=points(this.s).find(a=>a.action==='bell'&&a.id===k.slice(6))
   // Get in position first. The player still confirms at the actual relay.
   if(relay)return g.go(relay,false)
   return
  }
  if(k==='court-walk'){
   const marker=courtMarker(p)
   return marker?g.go(marker,true):this.open('map')
  }
  if(k.startsWith('order-')&&this.modal==='court'){
   const stance=k.slice(6)
   if(rescued(p)&&!p.duel&&!p.arena&&['strike','guard','rest'].includes(stance))g.act('iona',stance)
   return
  }
  if(k.startsWith('lead-')||k.startsWith('station-')){
   const action=k.startsWith('lead-')?'talk':'witness',id=k.slice(k.indexOf('-')+1)
   const q=points(this.s).find(a=>a.id===id&&a.action===action)
   if(q)return g.go(q,true)
   return toast('Return to Explore to speak with the neighbors.')
  }
  if(k==='cancelAim')return g.cancelAim()
  if(this.controls.dispatch(k))return
  if(handleChallenge(this,k))return
  if(forgeGo(this,k))return
  if(shopGo(this,k))return
  if(k.startsWith('ward-'))return districtGo(this,k)
  if(k.startsWith('isle-'))return frontierGo(this,k)
  if(k.startsWith('fit-')&&this.modal==='shipyard'){
   const [,id,item]=k.split('-')
   g.act('fleet',id,item)
   return
  }
  if(k.startsWith('estate-'))return homesteadGo(this,k)
  if(k==='auto'&&this.modal==='bag'){g.act('auto');return}
  if(k==='descend'){
   const q=points(this.s).find(a=>a.id==='entry'&&a.action==='depth')
   if(q)return g.go(q,true)
   return this.open('raids')
  }
  if(k==='dungeonExit'||k==='dock'&&isDepth(p.zone)){
   const q=points(this.s).find(a=>a.id==='return'&&a.action==='depth')
   if(q)return g.go(q,true)
   return
  }
  if(k==='nine'&&g.portal){
   if(p.travel||p.hp<=0)return
   if(p.arena)return this.open('arena')
   if(!isSafe(p)||p.zone==='sea'||indoors(p.zone))return this.go('dock')
   return g.depart()
  }
  if(k==='mate'){
   const q=this.s.players.find(a=>a.id===this.s.mate?.id)
   if(q&&!p.arena){this.close();return g.go({...q,range:2},false)}
   return this.go('dock')
  }
  if(k.startsWith('route-')){
   const to=k.slice(6)
   if(p.zone===to)return this.open('map')
   if(p.arena||indoors(p.zone))return this.go('dock')
   const atSea=p.zone==='sea'
   const dest=points(this.s).find(q=>atSea?q.action==='land'&&q.id===to:q.action==='ferry')
   if(!dest)return this.go('dock')
   this.close()
   return g.go(atSea?dest:{...dest,action:'sailTo',item:to},true)
  }
  if(k==='interact'){
   if(p.arena)return this.open('arena')
   if(p.zone==='sea'&&(g.aiming||p.fishing||!closest(this.s)))return this.go('line')
   return this.interact()
  }
  if(k==='line'){
   if(this.modal)this.close()
   if(p.zone!=='sea')return this.go('pier')
   return this.interact({action:'fish',id:'shoal'})
  }
  if(k==='pier'){
   if(p.zone!=='harbor')return this.go('dock')
   const q=points(this.s).find(a=>a.action==='fish')
   this.close();return g.go(q,true)
  }

  if(k.startsWith('willowgo-')||k.startsWith('willowtab-'))return willowGo(this,k)
  if(k==='settle'&&p.zone==='settlement'){
   const q=points(this.s).find(a=>a.action==='settle'&&a.id==='board')
   this.close();return g.go(q,true)
  }
  if(k==='boat'){
   if(p.zone==='sea')return this.open('map')
   const dock=points(this.s).find(a=>a.action==='ferry')
   if(!dock)return this.go('dock')
   this.close();return g.go({...dock,action:'boat'},true)
  }
  if(k==='mounts'&&p.mount)k='ride'
  if(k==='ride'&&p.mount){this.close();g.act('mount',undefined,'');return}
  if(k==='ride')return this.open('mounts')
  if(k==='returnArena'){this.close();g.act('arena',undefined,'leave');return}
  if(k==='rematch'){this.close();g.act('arena',undefined,p.arena?.training?'train':'queue');return}
  if(k==='quickLand'){
   const port=points(this.s).filter(a=>a.action==='land').sort((a,b)=>dist(a,p)-dist(b,p))[0]
   return port?g.go(port,true):this.open('map')
  }
  if(k==='track'){
   if(!this.trackedGoal)return this.open('journal')
   this.close();return g.go(this.trackedGoal,false)
  }
  if(k.startsWith('pin-')){
   this.tracked=k.slice(4);save('quest',this.tracked);this.close()
   if(p.zone==='sea')return this.open('map')
   if(p.arena)return this.open('arena')
   const dest=questTarget(p,this.tracked,this.s)
   if(dest)g.go(dest,false)
   else toast('Objective pinned to your journal.')
   return
  }
  if(k.startsWith('opt-')){
   const q=this.options[Number(k.slice(4))];if(!q)return
   g.act(q.action,q.id,q.item)
   if(['seed','plot','emote','ferry','pet','boat','land','arena','mount','siege','crew','depth'].includes(q.action))this.close()
   else this.refreshSoon=true
   return
  }
  if(k.startsWith('walk-')){
   const dest=this.destinations[Number(k.slice(5))]
   this.close();if(dest)g.go(dest,true);return
  }
  if(k==='home')return this.open('map')
  if(k==='willow')return this.go('route-settlement')
  if(k==='dock'){
   if(bellRooms[p.zone])return g.go(points(this.s).find(q=>q.action==='bell'&&q.id==='return'),true)
   if(p.zone==='sea')return this.open('map')
   if(p.arena)return this.open('arena')
   const q=points(this.s).find(q=>q.action===(indoors(p.zone)?'exit':'ferry'))
   this.close();return g.go(q,true)
  }
  if(k==='garden'){
   if(p.zone!=='harbor')return this.go('dock')
   const beds=points(this.s).filter(q=>q.action==='plot')
   const q=beds.find(b=>p.plots[b.id].ready)||beds.find(b=>!p.plots[b.id].crop)||beds[0]
   this.close();return g.go(q,true)
  }
  if(headings[k])return this.open(k)
  if(k==='block')return

  g.act(k)
 }
 interact(q=closest(this.s)){
  if(!q){
   if(indoors(this.p.zone))return this.open('map')
   this.open('map');return
  }
  const a=q.action
  if(a==='depth'&&q.id==='entry'&&unlockedTier(this.p,this.p.zone)>1)return this.open('tiers',q)
  if(a==='witness'){
   if(dist(this.p,q)>q.range+.12)return toast('Step closer to copy this record.')
   this.game.act(a,q.id)
   return this.open(a,q)
  }
  if(a==='bell'||a==='depth'||a==='reward')return this.game.act(a,q.id)
  if(a==='sailTo')return this.game.act('ferry','dock',q.item)
  if(a==='siege'&&q.id!=='cart')return this.game.act('siege',q.id,'breach')
  if(a==='survey')return this.game.act('survey',q.id)
  if(a==='cross'){
   const port=this.s.landings?.find(v=>v.id===q.id)
   if(!port||dist(this.p,port)>port.range+.12)return toast('Sail closer to the pilot lights.')
   if(this.p.fishing)return toast('Reel in before docking.')
   return this.game.depart(port)
  }
  if(a==='fish'&&this.p.zone==='sea'){
   if(this.p.fishing&&this.p.fishing.bite>this.s.time)return toast('Wait until the float dips.')
   return this.game.line()
  }
  if(['enter','rest','exit','boat','land'].includes(a)){this.game.act(a,q.id);return}
  if(['gather','fish','plot'].includes(a)){
   // When the traveler uses a resource by hand, show the matching tools.
   // An explicit Explore selection remains in charge until another action.
   if(this.p.zone==='harbor'&&this.p.mode==='farm'&&!this.p.activity&&!this.p.fishing)this.game.act('mode','gather')
   const next=townOptions(this.p,q,this.s)[0]
   if(!next)return
   if(a==='plot'&&!this.p.plots[q.id].crop)return this.open('plot',q)
   if(next.disabled){toast(next.detail);return}
   this.game.act(a,q.id,next.item);return
  }
  this.open(a,q)
 }
 option(a,name,detail='',sym='Star',off=false,graphic=''){
  return tile('opt-'+(this.options.push(a)-1),sym,name,detail,off,graphic)
 }
 renderMenu(){
  const key=this.modal,p=this.p,s=this.s,g=this.game,root=$('panel')
  if(!key)return
  const q=this.subject||{action:key},main=root.querySelector('main')
  let html='',heading=headings[key],intro=''
  this.options=[]
  if(key==='court')html=courtPanel(p,tile)
  else if(key==='glass')html=glassPanel(p,tile)
  else if(key==='witness'){
   heading=q.name
   html='<blockquote>'+esc(q.text)+'</blockquote>'+glassLink(p,tile)+tile('map','Map','View island map')
  }else if(key==='district'){
   html=districtMenu(this,tile)
  }else if(key==='boutique'||key.startsWith('boutique-')){
   heading=shopHeading(key)
   html=shopPage(this,key)
  }else if(key==='frontier'){
   if(atelier(p.zone))heading=atelier(p.zone).name
   html=frontierMenu(this)
  }else if(key==='tiers'){
   const level=unlockedTier(p,p.zone)
   html='<p>Choose a path beneath '+esc(zones[p.zone].name)+'. Each guardian you defeat unlocks the next tier here.</p>'
   for(let i=1;i<=5;i++){
    const plan=depthPlan('deep-'+p.zone+'-'+i)
    html+=this.option({action:'depth',id:'entry',item:String(i)},'Tier '+i+' · '+plan.name,
     i>level?'Clear Tier '+(i-1)+' first':plan.runes.length+' seals · '+plan.traps.length+' traps',i>level?'Lock':'Castle',i>level)
   }
  }else if(key==='shipyard'){
   html=shipyard(this)
  }else if(key==='homestead'){
   html=homesteadMenu(this)
  }else if(key==='challenges'){
   html=challenges(this)
  }else if(key==='bestiary'){
   html=fieldGuide(p,g.portal,tile)
  }else if(key==='raids'){
   const plan=depthPlan(p.zone)
   const odds=weights(depthTier(p.zone),p.pityCounter)
   html=huntLink(p,g.portal,tile)+'<p>Explore 55 paths across 11 islands. In the Outer Isles, follow local clues to uncover a cave. Elsewhere, look for the rune spire east of the landing.</p>'
   if(plan)html+=tile('map','Map',plan.name,depthHint(p))+tile('dungeonExit','DoorOpen','Leave the expedition','Retrace the path to your landing')
   else for(const port of tuning.depth.ports){
    const here=port===p.zone
    const hidden=outer[port]&&!caveOpen(p,port)
    html+=tile(here?hidden?'frontier':'descend':'route-'+port,zoneIcon[port],zones[port].name+' · '+depthPlan('deep-'+port+'-1').name,
     hidden?'Trace the clues in '+outer[port].town:'Tier '+unlockedTier(p,port)+' unlocked · '+(here?outer[port]?'Walk to the cave':'Walk to the spire':zones[port].sub))
   }
   html+='<h3>Guardian treasure</h3><p>Open your chest, then use the blue portal to return or the gold altar to climb to Tier V. Confirm with a second press. Unclaimed chests return to the harbor steps.</p>'+
    '<p>Next Mythic chance · '+odds[4].toFixed(1)+'% · '+p.pityCounter+' dry chests. Clear in '+tuning.loot.fast+'s or take no hits for a '+Math.round(100*tuning.loot.bonus)+'% chance of a second roll.</p>'+
    (p.raidLog?'<h3>Last guardian</h3>'+raidSummary(p.raidLog):'')+
    tile('homestead','Trophy','Trophy gallery','Display discoveries and attune raid dust')
  }else if(key==='role'){
   if(!p)html=`<label class="name">Traveler name<input id="name" maxlength="18" autocomplete="off" value="${esc(this.name)}"></label>`
   else html='<p>Change your calling at Lumina Harbor. Your level, gear and pack stay with you.</p>'
   if(g.portal)html+=tile('travelers','UsersRound','Edit appearance','Return to your roster to change kin, coat, hair or expression.')
   const playstyles={
    Knight:'Armored defender · A forgiving first choice. Protect friends with Sunwall.',
    Mage:'Storm caster · Stay back and hit groups. Stillstorm interrupts attacks.',
    Ranger:'Ranged healer · Recover health as you attack. Use Bloom near friends.',
    Barbarian:'Melee bruiser · Wield a heavy axe and stop attacks with War Cry.',
    Rogue:'Combo fighter · Use Twin Cut, then Sever to finish one foe.',
    Rogue_Hooded:'Hooded duelist · The same fast cuts as Nightblade with a different look.'
   }
   html+=jobs.map((j,i)=>tile('hero-'+i,jobsIcon[i],labels[i]+(j===(p?.job||this.role)?' ✓':''),playstyles[j]||abilities(j)[0].detail,p&&p.zone!=='harbor',portrait(j))).join('')
  }else if(key==='updates'){
   html='<h3>'+esc(releaseTitle)+'</h3>'+changes.map(([topic,body])=>'<h3>'+esc(topic)+'</h3><p>'+esc(body)+'</p>').join('')
   if(p?.zone==='settlement')html=freeSail(tile,false)+harborReturn(tile)+html
   if(p?.zone==='harbor')html=wardLink(p,tile)+html
  }else if(key==='settings'){
   html=(p?tile('wayfinder','Gamepad2','Modes, camera & controls','Arrange spells and rebind keys'):'')+tile('updates','BookOpen','What’s new',releaseTitle)+'<div class="select">'+this.selector()+'</div>'+
    '<div class="select"><label>'+icon('Sparkles',18)+'Graphics<select aria-label="Graphics" class="graphicsMode">'+
    Object.entries(graphicsModes).map(([value,label])=>'<option value="'+value+'" '+(g.profile.graphics===value?'selected':'')+'>'+label+'</option>').join('')+
    '</select></label></div><p id="meter"></p>'+
    tile('sound',this.muted?'VolumeX':'Volume2',this.muted?'Turn sound on':'Mute audio')+
    tile('full','Maximize2','Full screen')+tile('role','Shirt','Change hero',p?.job?.replace('_',' '))+
    tile('help','Gamepad2','Controls and abilities')+tile('credits','Star','Credits')
   if(p)html+='<h3>Travel companion</h3><div class="flex">'+['Fox','Husky','Deer',''].map(v=>button('opt-'+(this.options.push({action:'pet',item:v})-1),p.companion===v?'Check':'',v||'None','mini')).join('')+'</div>'
   if(!g.portal&&p)html+=tile('leave','DoorOpen','Return to title',g.offline?'Save your journey on this device.':'Disconnect from the shared world.')
   if(g.portal)html+=tile('travelers','UsersRound','Travelers & appearance','Choose or edit one of your six saved travelers.')
  }else if(key==='help'){
   html='<h3>The Thirteenth Hour</h3><p>Choose Free Sail at a dock. Hold Shift or push the stick to its rim while steering for up to four seconds of boost. Cruise for eight seconds to refill. Open the chart and head north past Frostpine. Red pennants mark Blackwake patrols. Tap the water to aim, or fire with Space to lead the ship. Brace before the volley lands. Sail away to escape. The first victory at each station earns salvage and clears that crossing for your character.</p>'+
    '<p>Follow the turquoise flags to recover five lost cargo barrels. Visit Glassfin and Wicklight for the two beacon lenses. Follow the sun in the Hall of Hours, beat Captain Minutehand and free Princess Iona. Open the journal to change her stance. Set the beacon, then take the east gate to the Court of Hours.</p>'+
    '<h3>The Outer Isles</h3><p>Open Journey → The Outer Isles. Sail or take a ferry to Rimegate, Cinder Maw, Jade Falls, Sunken Court or Starwatch. Talk to the guide on the quay. Tap the quest to follow clues, reveal a cave and earn the town’s guardian badge. Each of the 11 battle islands has five different mazes.</p>'+
    '<h3>Touch controls</h3><p>Use the left stick to move. Push it to the rim to sprint. Drag the world to look around. Pinch to zoom. Keep a finger on Guard to block. Tap a name to approach. In a Tesla, play only while parked.</p>'+
    '<h3>Cannon Tides</h3><p>Tap a traveler’s name or press K to challenge them. Pick a quick duel or best of three. Both players must agree. At sea, choose Cannon practice to try a training match. Aim with a tap, press Space to fire at your opponent, X to scatter or Q to brace. Press Y for the shipyard.</p>'+
    '<h3>In the harbor</h3><p>Tap the map to walk to a house, garden, fishing pier or ferry. Tap a name to walk over and interact. Plant a turnip, water it, then take your harvest to Mira. Craft equipment and trade at the market.</p>'+
    '<h3>Adventures</h3><p>Tap Journey or press V. Ride a stag or wolf in Explore mode with R. Launch a boat at the dock, sail between ports and press L or tap the fishing rod to aim. Tap the water to cast, then reel on gold. Land six coastal species for the Moon elk. Catch 4 and 12 fish to upgrade your line. Open the Angler’s log for rare fish and trophies.</p>'+
    '<p>Willowstead is your home island. Walk to a plot to build, visit friends at the board, or feature boss trophies at the north lodge. From Lumina Harbor press P to practice a duel or challenge another player online.</p>'+
    '<h3>Beyond the safety line</h3><p>Switch stance at any time. Combat starts north of the glowing line, even while farming. Watch the warning rings. Roll clear or raise your guard just before impact to parry. Fire flasks ignite powder kegs.</p>'+
    '<h3>Fight together</h3><p>Tap a foe or its name to lock on. Every class can strike a sentry from 12 m with Skyhook. Dodge just as a blow lands for bonus charge. Land two players’ third strikes within 2.4 seconds for a Duet against a guardian.</p>'+
    '<p>Open Crew with G and invite a friend on the same shore. Share a tonic within 7 m. Each fighter who helps gets their own reward. Crew links last until you disconnect or cross to Nine Shores.</p>'+
    '<h3>Movement</h3><p>WASD or arrows to walk, Shift to run. Drag to orbit, wheel to zoom. Tap ground to walk. On touch, use the left stick and drag the world to look around.</p>'+
    '<h3>Grand Voyage</h3><p>Open Journey and choose Grand Voyage. Visit a cave or rune spire. Return to its entrance to replay any unlocked tier. Use X to break casts, Z to evade or guard just before impact. Eat before the fight. Open the chest, then confirm the portal or altar twice.</p>'+
    '<h3>Harbor raid</h3><p>Choose Fight in town to challenge the villagers. Tap a name or press Tab to lock a target. Strike the buildings or throw flasks. Choose Explore to leave at any time. The harbor rebuilds and everyone forgives you 20 minutes after the first player draws a weapon. Your garden, friendships and home are safe.</p>'+
    '<h3>Shortcuts</h3><p>U opens the harbor workshop. Q switches between Fight and Explore. F opens modes, camera and keys. E interacts. Tab cycles enemies. Space strikes. Right mouse guards or interacts. Z rolls. Use 1–9 or the keypad to cast, N to change spell page and O to cycle views. C opens crafting. B throws a flask. H heals. T switches auto-strike. M opens the map, I the pack, J the journal and Esc the menu.</p>'+
    '<p>Controller · Left stick moves, right stick orbits. A interacts or strikes, B rolls, X changes stance, Y casts, left trigger guards and Start opens settings. D-pad up cycles spells, down crafts, left opens the pack and right changes view.</p>'
   if(g.portal)html+='<h3>Nine Shores</h3><p>Choose Nine Shores from Journey, the map or a ferry dock. Explore Honeybell Harbor, then take the wilds gate to Dawnwell. Your traveler carries the same pack, crystals and experience across the sea.</p>'
   if(p)html+='<h3>Your abilities</h3>'+abilities(p.job).map((a,i)=>'<p><b>'+(i+1)+' · '+a.name+'</b> '+a.detail+'</p>').join('')
  }else if(key==='credits'){
   html='<h3>Realm of Lumina</h3><p>BVTech Arcade · The Crystal Accord</p><p class="copy">'+esc(credits)+'</p>'
  }else if(key==='siege'){
   heading='Mara’s powder cart'
   intro='<p>'+esc(siegeSummary(s))+'</p><p>'+p.inv.crystal+' crystals · '+(p.inv.tideCog||0)+' tide cogs</p>'
   for(const a of siegeOptions(s))html+=this.option(a,a.label,a.detail,'Castle',a.disabled)
   html+='<p>Cross the glowing line in Fight mode. Tap a building label to approach and fire. Return to the rubble to loot it. Every raider gets a share. Galehaven rebuilds 15 minutes after the first hit.</p>'
   html+=tile('map','Map','Choose a target','Six vaults, from the mint to the clock tower')
  }else if(key==='atlas'){
   intro='<p>Find the three sigils engraved on the back of the Accord. Each guardian has a unique relic. Every win gives you a 1 in 5 chance. Your fifth victory guarantees it.</p>'
   const where=p.zone==='sea'?'Plot course':indoors(p.zone)?'Exit to town':p.arena?'Leave arena':'Take ferry'
   for(const [id,d] of Object.entries(expeditions)){
    const z=zones[id],q=Object.values(surveys).find(a=>a.zone===id),found=p.sigils?.[q.id],has=p.inv[d.relic]
    const clears=p.bosses[d.boss]||0
    html+='<section class="expedition '+id+'"><header>'+icon(zoneIcon[id],32)+'<div><small>DANGER '+z.rating+' / 4</small><strong>'+z.name+'</strong></div></header>'+
     '<b>'+esc(d.name)+'</b><p>'+esc(d.tactic)+'</p><small>'+esc(d.loot)+' · '+clears+' wins</small>'+
     '<div class="loot">'+icon(has?'Check':'Gem',18)+'<span>'+d.title+(has?' · Equipped':' · Rare')+'<small>'+d.power+'</small></span></div>'+
     (found?'<blockquote>'+esc(q.story)+'</blockquote>':'<small>Missing · '+q.name+'</small>')+
     button('route-'+id,p.zone===id?'Map':'Navigation',p.zone===id?'Local map':where,'mini')+'</section>'
   }
  }else if(key==='voyages'){
   const onFoot=ports.some(d=>d.id===p.zone)
   const onboard=p.zone==='sea'
   if(isDepth(p.zone))html=tile('map','Map',nameOf(p.zone),depthHint(p))+tile('dungeonExit','DoorOpen','Return to landing')
   else if(p.arena)html=tile('arena','Trophy','Duel options','Match status and return to harbor')
   else if(bellRooms[p.zone])html=tile('map','Castle',nameOf(p.zone),bellHint(p))+tile('dock','DoorOpen',bellExit(p))
   else if(onboard)html=tile('route-bellspire','Castle',rescued(p)?'Return to Bellspire':'Rescue Iona','Sail north past the Blackwake patrols.')+tile('map','Sailboat','Nautical chart',g.portal?'Set a course for Nine Shores, a port or shoal':'Set a course for a port or shoal')+tile('line','Fish','Fish here','Stay still and reel on gold for a bonus')
   else if(indoors(p.zone))html=tile('dock','DoorOpen','Leave building','Return to town to begin an adventure.')
   else{
    if(onFoot)html+=freeSail(tile,false)
    if(p.zone==='settlement')html+=harborReturn(tile)
    html+=tile('dock','Ship','Ferry routes','Choose a destination for a quick crossing.')
    if(p.zone==='harbor')html+=wardLink(p,tile)
    if(bellHint(p))html+='<h3>Bellspire Castle</h3><p>'+esc(bellHint(p))+'</p>'
    if(p.zone==='settlement')html+=tile('willowgo-lodge','Trophy','Trophy lodge','Show off your wins, collect curios and change house colors')+tile('settle','TentTree','Island board','Visit friends and trade supplies')
    else html+=tile('willow','TentTree','Build at Willowstead','Take the ferry to your home island.')
    if(g.portal)html+=passage(p)
    if(onFoot)html+=tile('ride','Footprints',p.mount?'Dismount':'Ride a mount','Forest stag, timber wolf and Moon elk')
   }
   if(!p.arena){
    html+=courtLink(p,tile)+'<h3>Expeditions</h3>'
    if(tuning.depth.ports.includes(p.zone)&&(!outer[p.zone]||caveOpen(p,p.zone)))html+=tile('descend','Flame','Descend here',outer[p.zone]?'Follow the path to the hidden cave':'Follow the path to the rune spire')
    if(!indoors(p.zone)&&!isDepth(p.zone))html+=outerLink(p)+atlasLink(p)
    html+=huntLink(p,g.portal,tile)+tile('raids','Castle','Grand Voyage','11 dungeons · 55 mazes · Guardian spoils')
    html+='<h3>Shops & crafts</h3>'+tile('boutique','ShoppingBag','Harbor exchange','Outfits, equipment, farm and building supplies')+
     tile('shipyard','Sailboat','Shipyard','Change hull, paint, cannons and armor')+
     tile('homestead','Trophy','Harbor workshop','Craft supplies · Place decor · Curate the gallery')
    if(p.zone==='harbor')html+=tile('seed','Leaf','Choose seeds')
    html+='<h3>Crew & competition</h3>'+tile('challenges','Swords','Duels & rankings',onboard?'Challenge a skiff or practice cannon fire':'Invite a traveler here · K')
    if(onFoot)html+=tile('arena','Trophy','Sunspire Arena',p.zone==='harbor'?'Train or challenge a player':'Enter from Lumina Harbor')
   }
   html+=tile('fishBook','FishSymbol','Angler’s log',caughtSpecies(p)+' of '+fish.length+' species')+tile('emote','MessageCircle','Crew & signals')
  }else if(key==='mounts'){
   const can=ports.some(d=>d.id===p.zone)&&p.mode==='farm'
   intro='<p>'+(!can?'Ride outdoors in Explore mode at any ferry port.':'Choose a mount to ride. Entering a building, boarding a ship or drawing a weapon ends your ride.')+'</p>'
   if(p.mount)html+=this.option({action:'mount',item:''},'Dismount','Continue on foot','Footprints')
   if(p.mode==='fight'&&!p.arena)html+=tile('mode','Sprout','Switch to Explore')
   for(const [id,name,sym] of [[p.moonElk?'elk':'stag',p.moonElk?'Moon elk':'Forest stag','TreePine'],['wolf','Timber wolf','Dog']]){
    html+=this.option({action:'mount',item:id},name,p.mount===id?'Currently riding':id==='elk'?'14 m/s · Unlocked by fishing':'11 m/s',sym,!can||id===p.mount)
   }
   html+=tile('fishBook','FishSymbol','Angler’s log',p.moonElk?'Moon elk unlocked':'Catch the six coastal species to unlock the Moon elk')
  }else if(key==='fishBook'){
   const sailing=p.zone==='sea',log=p.angling
   this.destinations=[]
   const record=i=>{
    const q=ground(i),best=log?.best?.[i]
    const caught=i<6?p.fishBook?.includes(fish[i].name):!!best
    const badge=caught?'Check':'FishSymbol'
    const name=fish[i].name+(best?' · '+best+' cm':'')
    const area=(q?.name||'Fisher’s pier')+(trophyFish.includes(i)?(longCast(i)?' · 12 m reel':' · 10 m reel or higher'):'')+(log?.attempts?.[i]?' · '+log.attempts[i]+'/4 perfect':'')
    if(sailing&&q){
     this.destinations.push({...q,action:'fish'})
     return tile('walk-'+(this.destinations.length-1),badge,name,area)
    }
    if(!sailing&&i===9&&p.zone==='harbor')return tile('pier',badge,name,area)
    return '<div class="task">'+icon(badge)+'<span>'+esc(name)+'</span><b>'+esc(area)+'</b></div>'
   }
   const rod=tackle(p),n=p.skills?.fishing||0
   intro='<p>'+caughtSpecies(p)+' / '+fish.length+' species · '+esc(rod.name)+' · '+rod.range+' m</p>'
   html+='<p>'+(sailing?'Select a fish to sail to its habitat. ':'Launch a skiff to follow a fish. ')+(n<4?(4-n)+' more catches for the 10 m Silver braid.':n<12?(12-n)+' more catches for the 12 m Starlight reel.':'Your line is fully upgraded.')+'</p>'
   html+='<h3>Coastal fish · '+p.fishBook.length+' / 6</h3><p>'+(p.moonElk?'Moon elk unlocked':'Find all six coastal species for the Moon elk.')+'</p>'+catchList.map((_,i)=>record(i)).join('')
   html+='<h3>Offshore shoals · '+reefFish.filter(i=>log?.best?.[i]).length+' / 6</h3><p>Land the float inside a shoal for double the catch and a pearl.</p>'+reefFish.map(record).join('')
   html+='<h3>Northern waters · '+winterFish.filter(i=>log?.best?.[i]).length+' / '+winterFish.length+'</h3><p>Look for the blue shoals beyond Frostpine. Each has a resident and a hidden trophy.</p>'+winterFish.map(record).join('')
   html+='<h3>Trophy fish · '+trophyFish.filter(i=>log?.best?.[i]).length+' / '+trophyFish.length+'</h3><p>Log the local offshore fish first. From at least 2.5 m away, aim within 1.5 m of the shoal’s center and reel on gold for a trophy and 12 crystals.</p>'+trophyFish.map(record).join('')
   html+='<h3>Rare waters · '+rareFish.filter(i=>log?.best?.[i]).length+' / 3</h3><p>A perfect reel within 6 m of these landings draws a rare fish one time in four. Your fourth perfect reel there guarantees one. Each rare catch earns 12 more crystals.</p>'
   html+=rareFish.map(record).join('')
   html+='<h3>Harbor record</h3>'+record(9)
   html+=sailing?tile('map','Sailboat','Nautical chart','Choose a fishing ground'):tile('voyages','Compass','Adventures','Cast from a skiff to record a species')
  }else if(key==='arena'){
   if(!p.arena)html+=tile('challenges','Swords','Challenge here','Duel a player without leaving this area')
   const a=p.arena, active=a&&['countdown','fight'].includes(a.state)
   intro='<p>Fight a 90-second duel with equalized equipment. Stay inside the ring. Guard and dodge spend stamina. Parry to recover it. Wards are shorter, healing is reduced and consumables stay in your pack.</p>'
   if(!a&&p.zone!=='harbor')html+=tile('dock','Anchor','Return to Lumina Harbor','Join the arena from the harbor.')
   else{
    if(a)html+='<h3>'+esc(a.result||a.opponent||'Waiting for a challenger')+'</h3>'
    if(!active){
     html+=this.option({action:'arena',item:'train'},'Practice duel','Meet Orra, the sparring guide.','Swords')
     if(!g.offline)html+=this.option({action:'arena',item:'queue'},'Player duel',a?.state==='queued'?'Looking for a player':'Match with another willing player.','UsersRound',a?.state==='queued')
    }
    if(a)html+=tile('returnArena','DoorOpen','Leave arena','Return to Lumina Harbor')
   }
  }else if(key==='settle'){
   heading=points(s).find(a=>a.action==='settle'&&a.id===q.id)?.name||q.name||'Willowstead'
   intro='<p>'+esc(settlementSummary(s))+'</p>'
   html=willowPanel(this,q)
   html+=tile('map','Map','Village map','Find more plots and gathering sites')
  }else if(key==='ferry'){
   const docks={rime:[43,39],ember:[132,39],frost:[224,39],caldera:[315,39],
    orchid:[35,119],settlement:[107,119],harbor:[180,119],gale:[253,119],cinder:[325,119],
    falls:[43,200],orbit:[132,200],lagoon:[224,200],solar:[315,200]}
   const routes=scheduled().filter(id=>id!==p.zone).map(id=>{
    const [sx,sy]=docks[p.zone]||[180,4],[x,y]=docks[id]
    return `<path d="M${sx} ${sy} Q${(sx+x)*.5+13} ${(sy+y)*.5-25} ${x} ${y}"/>`
   }).join('')
   const coast=scheduled().map(id=>{
    const [x,y]=docks[id]
    return `<path transform="translate(${x} ${y}) rotate(${Math.round(x/4)})" fill="${outports[id]?.hue||'#3e7979'}" stroke="#b7efe5" d="M-26 6l5-23 18-10 24 4 8 28-14 17-23 4z"/>`
   }).join('')
   html=freeSail(tile,true)+(p.zone==='settlement'?harborReturn(tile):'')+'<h3>Ferries from '+zones[p.zone].name+'</h3>'+'<div class="ferry-lines"><svg aria-hidden="true" preserveAspectRatio="none" viewBox="0 0 360 240"><g fill="none" stroke="#e6c881" stroke-opacity=".7" stroke-dasharray="3 5">'+routes+'</g>'+coast+'</svg>'+
    scheduled().map(id=>button('route-'+id,zoneIcon[id],chartLabels[id],id===p.zone?'here':'',`style="left:${docks[id][0]/3.6}%;top:${docks[id][1]/2.4}%" aria-label="${zones[id].name}" title="${zones[id].name}" ${id===p.zone?'disabled':''}`)).join('')+'</div>'
   html+='<p>Tap a port to board. Gold marks your current stop.</p>'
   html+='<p>Bellspire Castle lies north of Frostpine. Choose Free Sail, then select Bellspire on the sea map.</p>'
   html+=tile('shipyard','Sailboat','Shipyard','Choose a hull and refit your boat')
   if(g.portal)html+=passage(p,true)
   for(const [id,z] of Object.entries(zones))if(id!==p.zone&&scheduled().includes(id))
    html+=this.option({action:'ferry',id:'dock',item:id},z.route+' · '+z.name,(z.rating?'Danger '+z.rating+'/4':'Sanctuary')+' · '+z.description,zoneIcon[id])
   html+=outerLink(p)+atlasLink(p)
  }else if(key==='map'){
   heading=nameOf(p.zone)
   this.destinations=points(s)
   const add=q=>tile('walk-'+this.destinations.indexOf(q),actionIcon[q.action],q.name,Math.round(dist(q,p))+' m')
   if(!indoors(p.zone)){
    html=`<canvas id="chart" width="${atlasSize.width*atlasSize.ratio}" height="${atlasSize.height*atlasSize.ratio}"></canvas>`
    if(p.zone==='harbor')html+=wardLink(p,tile)
    if(!p.arena&&!isDepth(p.zone))html+=outerLink(p)
    if(p.zone==='sea'){
     const cleared=patrols.filter(a=>p.catalog?.['corsair:'+a.id]).length
     const cargo=drift.filter(a=>p.catalog?.['drift:'+a.id]).length
     html+='<h3>The Thirteenth Hour</h3>'+tile('route-bellspire','Castle',rescued(p)?'Return to Bellspire':'Rescue Iona at Bellspire','Corsairs defeated · '+cleared+'/'+patrols.length+'  ·  Cargo found · '+cargo+'/5')+
      '<p>Red flags mark active patrols. Sail over the turquoise diamonds for supplies. Take the outer channels to skirt an ambush.</p>'
     html+=atlasLink(p)
     html+='<p>Tap a port to sail there. '+(s.landings?'Turquoise pilot lights lead to Nine Shores. Gold marks local docks. ':'')+'Blue shoals double the catch. Gold rings boost your speed. Red eddies pull you in.</p>'
     const marked=seaSurveys.filter(q=>p.catalog?.['relic:'+q.id]).length
     html+='<details><summary>'+icon('Compass')+'<span>Outer waters · '+marked+' / 5<small>Chart the violet beacons for crystals</small></span></summary><article>'+
      seaSurveys.map(q=>{
       const found=p.catalog?.['relic:'+q.id]
       this.destinations.push(q)
       return tile('walk-'+(this.destinations.length-1),found?'Check':'Gem',q.name,
        (found?'Charted':'Approach by sea')+' · '+Math.round(dist(q,p))+' m')
      }).join('')+'</article></details>'
     if(s.landings)html+='<h3>Nine Shores</h3>'+s.landings.map(add).join('')
     html+=tile('fishBook','FishSymbol','Angler’s log',fish.length+' species · Coastal, offshore, rare and trophy catches')
    }
    else if(isDepth(p.zone))html+='<p>'+esc(depthHint(p))+'</p>'+tile('raids','Castle','Expedition log')
    else if(bellRooms[p.zone])html+=tile('dock','DoorOpen',bellExit(p))
    else if(p.arena)html+=tile('arena','Trophy','Duel options')
    else {
     html+='<p>Select a destination to walk there.</p>'
     if(p.zone==='settlement')html+='<p>'+esc(settlementSummary(s))+'</p>'
     if(g.portal)html+=passage(p)
     html+=tile('voyages','Compass','Adventures','Mounts, sailing, duels and settlements')+tile('dock','Ship','Harbor ferry','Choose a port or board a skiff')
     if(p.zone==='harbor'){
      const piers=this.destinations.filter(q=>q.action==='challenges'||q.action==='shipyard')
      if(piers.length)html+='<h3>Harbor piers</h3>'+piers.map(add).join('')
      html+=tile('garden','Sprout','Garden','Tend the twelve beds')
     }
    }
   }
   for(const type of ['bell','witness','reward','depth','frontier','homestead','siege','survey','land','settle','enter','talk','gather','fish','exit','other']){
    const group=this.destinations.filter(q=>type==='other'?indoors(p.zone)&&q.action!=='exit'&&q.action!=='frontier':q.action===type)
    if(group.length)html+='<h3>'+({bell:'Bellspire Castle',witness:'Headland testimonies',reward:'Treasure and passage',depth:'Expedition',frontier:'Neighbors & clues',homestead:'Museum',siege:'Galehaven raid',survey:'Chart fragments',land:'Ports',settle:'Willowstead',enter:'Homes and shops',talk:'Neighbors',gather:'Gathering',fish:'Fishing',exit:'Door',other:'Here'}[type])+'</h3>'+group.map(add).join('')
   }
   if(bellHint(p))for(const m of s.enemies.filter(a=>a.elite)){
    if(m.hp>0){
     this.destinations.push({...m,range:2})
     html+=tile('walk-'+(this.destinations.length-1),'Swords',m.name,'Approach the guardian')
    }else html+='<p>'+esc(m.name)+' defeated. Step away from the arena while the next guard arrives.</p>'
   }
   if(s.enemies.some(a=>a.boss&&a.hp>0)){
    html+='<h3>Guardians</h3>'
    for(const m of s.enemies.filter(a=>a.boss&&a.hp>0)){
     this.destinations.push({...m,range:4});html+=tile('walk-'+(this.destinations.length-1),'Swords',m.name,Math.round(dist(m,p))+' m · Approach')
    }
   }
  }else if(key==='journal'){
   const quests=journal(p)
   html=(!p.arena&&!indoors(p.zone)&&!isDepth(p.zone)?outerLink(p):'')+huntLink(p,g.portal,tile)+tile('raids','Castle','Grand Voyage','Dungeons and combat log')+atlasLink(p)+(g.portal?shoresJournal(p)+'<h3>Lumina Harbor</h3>':'')+
    '<p>'+quests.filter(q=>q.done).length+' / '+quests.length+' completed · Select a quest to track it.</p>'+tile('lore','BookMarked','The Crystal Accord','History and the four factions')
   if(p.zone==='harbor')html=wardLink(p,tile)+html
   html=courtLink(p,tile)+glassLink(p,tile)+html
   for(const a of quests.sort((a,b)=>(a.done-b.done)||(b.ready-a.ready)||((b.id===this.tracked)-(a.id===this.tracked)))){
    html+=`<details ${a.id===this.tracked?'open':''}><summary>${icon(a.done?'Check':a.ready?'Star':'ScrollText')}<span>${a.title}<small>${a.done?'Complete':a.detail}</small></span></summary><article><b>${a.faction} · ${villagers[a.npc].name}</b><p>${a.story}</p>${a.steps.map(r=>'<div class="task"><span>'+r.label+'</span><b>'+r.n+'/'+r.goal+'</b></div>').join('')}<p>Reward · ${a.reward}</p>${a.done?'':button('pin-'+a.id,'Navigation','Track quest','mini')}</article></details>`
   }
  }else if(key==='craft'){html=forgePage(this)
  }else if(key==='bag'){
   const tab=this.packTab||(p.zone==='settlement'?'farm':'adventure')
   heading=tab==='farm'?'Farm & workshop':tab==='wardrobe'?'My equipment':'Adventurer’s pack'
   html=packPage(p,tab)+tile('homestead','Trophy','Gallery & supplies','Use wards, sonar and attunements')+
    tile('raids','Castle','Grand Voyage','Spoils and battle record')+
    tile('auto','RotateCw','Auto-strike · '+(p.auto?'On':'Off'),'Toggle automatic light attacks · T')+
    `<p>Level ${p.level} · ${p.xp} / ${xpGoal(p)} XP · Binding ${p.gear} / 3</p><div class="flex">${button('craft','Hammer','Craft','mini')}${button('market','ShoppingBag','Trade','mini')}${button('emote','Hand','Signal','mini')}</div>`+
    '<h3>Skills</h3>'+Object.entries(p.skills).map(([k,n])=>'<div class="task"><span>'+k+'</span><b>'+n+'</b></div>').join('')+tile('role','Shirt','Change class')
   html+=tile('voyages','Compass','Adventures','Ride, fish, duel and build')+tile('seed','Leaf','Seed pouch')
  }else if(key==='emote'){
   if(!g.offline&&!p.arena){
    const buddy=s.mate,invite=s.invite
    if(buddy){
     const q=s.players.find(a=>a.id===buddy.id)
     const location=buddy.heading?'Sailing to '+nameOf(buddy.heading):nameOf(buddy.zone)
     const distance=q?Math.ceil(dist(p,q))+' m · ':''
     html=tile('mate','Navigation',buddy.name,distance+location+' · '+Math.ceil(buddy.hp)+' / '+buddy.maxHp+' HP')
     html+=this.option({action:'crew',item:'aid',id:buddy.id},'Share a tonic','Restore up to 35 HP within 7 m · '+p.inv.potion+' left','HeartPulse',!q||!p.inv.potion)
     html+=this.option({action:'crew',item:'leave'},'Leave crew','','DoorOpen')
    }else{
     if(invite){
      html+=this.option({action:'crew',item:'accept',id:invite.id},'Join '+invite.name,'Share location and health until you leave the crew or disconnect.','UsersRound')
      html+=this.option({action:'crew',item:'decline'},'Decline','','X')
     }
     html+='<p>Meet on the same shore and pair up to track each other and share tonics. Both players can fight and earn loot even without a crew.</p>'
     for(const a of s.players)if(!a.travel&&a.id!==invite?.id)html+=this.option({action:'crew',id:a.id,item:'invite'},'Invite '+a.name,'Level '+a.level+' · '+Math.ceil(dist(p,a))+' m','UsersRound')
     if(!s.players.length)html+=tile('dock','Ship','No other travelers here','Meet at Lumina Harbor or choose the same island.')
    }
    html+='<h3>Signals</h3>'
   }
   html+=['Wave','Cheer','Hello!','Follow me','Thank you!','To the ferry!','Help!'].map(item=>this.option({action:'emote',item},item,'','Hand')).join('')
  }else if(key==='lore'){
   html=glassLink(p,tile)+huntLink(p,g.portal,tile)+lore.history.map(t=>'<p>'+t+'</p>').join('')+lore.factions.map(f=>'<h3>'+f.name+'</h3><p>'+f.detail+'</p>').join('')
  }else{
   if(key==='talk'){
    const n=villagers[q.id];heading=n.name
    intro=`<small>${n.role} · ${p.bonds[q.id]||0} / 5 hearts</small><blockquote>${esc(dialogue(p,q.id,s))}</blockquote>`
   }else if(key==='craft'||key==='market')intro=`<p>${p.inv.crystal} Lumen crystals · ${key==='craft'?'Ingredients come from your garden, the pier and expeditions.':'Sell your harvest or stock up on supplies.'}</p>`
   if(key==='market')html+=tile('boutique','ShoppingBag','Harbor exchange','Clothing, armor, skiffs and building supplies')
   const opts=townOptions(p,q,s)
   for(const a of opts)html+=this.option(a,a.label,a.detail,actionIcon[key]||'Sprout',a.disabled,art(a.item)||(['market','craft','decorate'].includes(key)?itemArt(String(a.item).split(':').pop()):''))
   if(key==='decorate')html+=tile('craft','Hammer','Craft decorations')
   if(key==='seed'||key==='plot')html+=tile('market','ShoppingBag','Find more seeds')
  }
  const section=key.split('-')[0]
  root.dataset.section=section
  const emblem=insignia[section]
  root.querySelector('header').innerHTML=(emblem?'<i aria-hidden="true" class="page-seal">'+enamel(emblem,30)+'</i>':'')+'<h2>'+esc(heading)+'</h2>'+button('close','X','','square','aria-label="Close"')
  main.innerHTML=intro+(this.chatting?'<small class="earshot">Walk while talking · Stay within 6 m</small>':'')+html
  if(key==='court')updateOrderTimers(p,$)
  const chart=$('chart')
  if(chart){
   this.radar(chart,true)
   chart.onclick=e=>{
    if(p.arena)return
    const q=chartPoint(e,chart.getBoundingClientRect(),this.chartFrame(true))
    if(p.zone==='sea'){
     q.x=Math.max(bounds.left,Math.min(bounds.right,q.x))
     q.z=Math.max(bounds.top,Math.min(bounds.bottom,q.z))
     const pick=seaSelection(q,this.destinations,p,chart.getBoundingClientRect().width,this.chartFrame(true).unit)
     if(pick)return this.game.go(pick,!!pick.action)
    }
    const shop=districtsByPort[p.zone]?.find(({foot:h})=>Math.abs(q.x-h.x)<h.w*.5&&Math.abs(q.z-h.z)<h.d*.5)
    if(shop)return this.game.go(shop.door,true)
    if(p.zone==='harbor'&&p.mode==='farm'){
     const m=traders.find(({stall:h})=>Math.abs(q.x-h.x)<h.w*.5&&Math.abs(q.z-h.z)<h.d*.5)
     if(m)return districtGo(this,'ward-walk-'+m.id)
     const d=neighborhood({...q,zone:'harbor'})
     if(d&&dist(q,d)<3.5)return districtGo(this,'ward-walk-'+d.id)
    }
    const home=p.zone==='harbor'&&houses.find(h=>Math.abs(q.x-h.x)<h.w*.5&&Math.abs(q.z-h.z)<h.d*.5)
    const near=this.destinations.filter(d=>dist(d,q)<(p.zone==='sea'?5:2.75)).sort((a,b)=>dist(a,q)-dist(b,q))[0]
    const target=home?this.destinations.find(a=>a.id===home.id):near
    this.game.go(target||q,!!target)
   }
  }
 }
 chartFrame(large){
  const p=this.p
  if(p.zone==='harbor'){
   const d=neighborhood(p)
   return large?{unit:6,xMid:d?.x||0,zMid:d?d.z:7}:{unit:6.25,xMid:p.x,zMid:p.z}
  }
  if(isDepth(p.zone))return large?{unit:5.5,zMid:-8}:{unit:4.5,zMid:p.z}
  if(p.zone==='sea'){
   const zMid=(bounds.top+bounds.bottom)/2
   return large?{unit:Math.min(438/(bounds.right-bounds.left),358/(bounds.bottom-bounds.top)),zMid}
    :{unit:4.3,zMid:p.z}
  }
  if(large&&!indoors(p.zone)&&!bellRooms[p.zone])return {unit:5.8,xMid:0,zMid:1}
  return {unit:large?7.6:indoors(p.zone)?21:6.25,zMid:large||indoors(p.zone)?0:p.z*.5}
 }
 radar(canvas,large=false){
  const s=this.s,p=s.self,c=canvas.getContext('2d'),w=canvas.width,h=canvas.height
  const colors={...bellColors,...Object.fromEntries(Object.entries(outports).map(([id,d])=>[id,d.hue])),orchid:'#634165',gale:'#815942',lagoon:'#234e65',harbor:'#446d60',ember:'#905446',caldera:'#513e6b',frost:'#7292a5',settlement:'#486e54',arena:'#3f3952'}
  const sea=p.zone==='sea'
  const ratio=large?atlasSize.ratio:1
  c.save();c.scale(ratio,ratio)
  channel(c,w/ratio,h/ratio)
  c.translate(w/(2*ratio),h/(2*ratio))
  const {unit,zMid,xMid}=this.chartFrame(large)
  c.scale(unit,unit)
  c.translate(xMid!=null?-xMid:large||indoors(p.zone)?0:sea||isDepth(p.zone)?-p.x:-p.x*.5,-zMid)
  const rect=(x,z,b,d,color)=>{c.fillStyle=color;c.fillRect(x-b/2,z-d/2,b,d)}
  const dot=(q,r,color)=>{c.fillStyle=color;c.beginPath();c.arc(q.x,q.z,r,0,Math.PI*2);c.fill()}
  const labels=large&&lettering(c,unit,sea,p)
  const caption=labels?labels.caption:()=>{}
  if(isDepth(p.zone))depthMap(c,s,large)
  else if(sea){
   if(large){
    c.strokeStyle='#8ce5fb20';c.lineWidth=.32;c.beginPath()
    for(let x=Math.ceil(bounds.left/30)*30;x<=bounds.right;x+=30){c.moveTo(x,bounds.top);c.lineTo(x,bounds.bottom)}
    for(let z=Math.ceil(bounds.top/30)*30;z<=bounds.bottom;z+=30){c.moveTo(bounds.left,z);c.lineTo(bounds.right,z)}
    c.stroke();c.lineWidth=.66;c.strokeStyle='#8ce5fb65'
    c.strokeRect(bounds.left,bounds.top,bounds.right-bounds.left,bounds.bottom-bounds.top)
    for(const i of islands){dot(i,i.r+5,'#37b3c621');dot(i,i.r+2,'#46e6d72a')}
   }
   for(const a of patrols){
    if(p.catalog?.['corsair:'+a.id])continue
    dot(a,a.r,'#f4465644')
    c.save()
    c.strokeStyle='#ff9684';c.lineWidth=1/unit;c.setLineDash([3/unit,3/unit])
    c.beginPath();c.arc(a.x,a.z,a.r,0,2*Math.PI);c.stroke()
    c.translate(a.x,a.z);c.scale(1/unit,1/unit)
    rect(-3,0,1.5,12,'#fff6df')
    c.fillStyle='#ff565f';c.beginPath();c.moveTo(-2,-6);c.lineTo(7,-3);c.lineTo(-2,0);c.fill()
    c.restore()
   }
   for(const q of drift){
    if(p.catalog?.['drift:'+q.id])continue
    c.save();c.translate(q.x,q.z);c.rotate(Math.PI/4)
    rect(0,0,6/unit,6/unit,'#a9fff3');rect(0,0,3/unit,3/unit,'#138392');c.restore()
   }
   for(const a of whirlpools){dot(a,a.radius,'#ff695356');dot(a,a.core,'#ff7474')}
   for(const a of lanterns){
    dot(a,2,'#ffc35e')
    if(large)caption(a.name.split(' ')[0],a.x,a.z+6,'#ffda8a',3.7)
   }
   for(const i of islands){
    if(large||Math.hypot(i.x-p.x,i.z-p.z)<36+i.r*1.5)atoll(c,i,colors[i.id]||'#48745e')
   }
   for(const mark of seaSurveys){
    const i=islands.find(i=>i.id===mark.id),seen=p.catalog?.['relic:'+mark.id]
    if(large)caption(i.name,i.x,i.z+1.5,seen?'#c4ffdf':'#fff2cf',5)
    c.save();c.translate(mark.x,mark.z);c.rotate(Math.PI/4)
    rect(0,0,4.4,4.4,'#f4faff');rect(0,0,3.1,3.1,seen?'#3cce84':'#a054e7');c.restore()
   }
   for(const a of s.landings||[]){
    dot(a,2.5,'#144445');dot(a,1.8,'#72ffe2')
    if(large)caption(a.id==='willow'?'Meadows':a.port.split(' ')[0],a.x,a.z+(a.id==='harbor'?-3.4:4.9),'#afffed',3)
   }
   for(const a of ports){
    dot(a,2.5,'#aa7848');dot(a,1.76,'#ffde8e')
    if(large&&!outports[a.id])caption(a.id==='settlement'?'Home':a.name.split(' ')[0],a.x,a.z-3.28,'#ffe9ab',4.2)
   }
   for(const h of hotspots){
    dot(h,2.4,'#2e789a');dot(h,1.15,'#a1f2ff')
    if(large)caption(h.name.split(' ')[0],h.x,h.z+6,'#97e5ff',3.95)
   }
  }else if(!indoors(p.zone)){
   shore(c,0,-1,bellRooms[p.zone]?48:p.zone==='harbor'?54:76,43,colors[p.zone]||'#593e45')
   if(p.arena){
    dot({x:0,z:-2},13.5,'#ffcf7d');dot({x:0,z:-2},13,'#624658')
   }else{
    if(!bellRooms[p.zone])rect(0,22,3.2,6,'#d0ad72')
    rect(0,2,2.7,36,'#ffe1ae55');rect(0,6,40,2,'#ffe1ae55')
    if(!bellRooms[p.zone])caption('⚓',0,23,'#ffda84',2)
   }
  }else{rect(0,0,12,10,'#9d7456');rect(0,4.5,2.8,.85,'#ffe3ab')}
  if(p.zone==='harbor'){
   drawDistrictMap(p,rect,dot,caption,large,c)
   for(const [kind,x,z] of scenery.harbor)if(['oak','pine','apple','birch','evergreen','cherry','spruce','pink','wind-tree'].includes(kind))orchard(c,x,z)
   for(const q of wharves){
    rect(q.x,23,3.8,7,'#bb945f')
    rect(q.x,31.5,13,12,'#95704c')
    dot(q,1.32,'#132e45')
    dot(q,.88,q.action==='shipyard'?'#66ffe8':'#ffc484')
    if(large)caption(q.action==='shipyard'?'Shipyard':'Duel ring',q.x,35,'#fff0c5',1.7)
   }
   for(const h of houses){
    roof(c,h,({home:'#ba4e4a',chalet:'#4b9dc4',inn:'#e09a50',forge:'#985746',market:'#d87468',manor:'#ae89c5',library:'#489d9a'})[h.id])
    if(large)caption(({home:'Home',chalet:'Chalet',inn:'Inn',forge:'Forge',market:'Market',manor:'Manor',library:'Library'})[h.id],h.x,h.z+.4)
   }
   for(const q of plots)rect(q.x,q.z,1.65,1.65,'#a9704b')
   for(const q of points(s).filter(q=>q.action==='talk'))dot(q,.53,'#9affda')
   for(const q of sites)dot(q,.63,'#96ccff')
  }else if(p.zone==='settlement'){
   for(const q of points(s).filter(q=>q.action==='settle')){
    if(q.id==='lodge'){
     roof(c,{x:0,z:-18.6,w:10.6,d:6.4},'#bc7650')
     dot(q,.94,'#fff0ac')
     if(large)caption('Lodge',0,-16.1)
    }else if(q.id.startsWith('plot')){
     rect(q.x,q.z,5,3.9,'#71533e')
     for(let row=-2;row<=2;row++)rect(q.x+.87*row,q.z,.63,3.4,'#c6915d')
     if(large)caption(q.name.replace('Build · ',''),q.x,q.z+.5)
    }else{
     dot(q,.93,q.id==='board'?'#ffe09c':'#a0fbe8')
     if(large)caption(q.name,q.x,q.z+2.35)
    }
   }
  }else if(!sea&&!p.arena&&!isDepth(p.zone)){
   for(const [,x,z,b,d] of scenery[p.zone]||[])rect(x,z,b,d,'#17243a80')
   if(!indoors(p.zone))rect(0,15,46,.24,'#7cffee')
   for(const h of districtsByPort[p.zone]||[]){
    roof(c,h.foot,h.hue)
    dot(h.door,.86,'#18273a');dot(h.door,.57,h.hue)
    if(large)caption('◆',h.foot.x,h.foot.z+.5,'#fff9d3',1.5)
   }
   for(const q of points(s))if(q.action==='witness'){
    const color=readMark(p,q)?'#9bcec0':'#ffe28c'
    dot(q,1.21,'#17394a');dot(q,.87,color)
    if(large)caption(q.side<0?'West':'East',q.x,q.z-2.45,color,1.6)
   }
   const guide=courtMarker(p)
   for(const point of points(s))if(point.action==='frontier'||point.action==='bell'){
    const color=point.npc?'#96ffe8':'#ffe093'
    if(point.action==='bell'&&point.id===guide?.id){
     dot(point,1.62,'#fff1ab');dot(point,1.36,'#167a75')
    }
    dot(point,1.04,'#10233a');dot(point,.69,color)
    if(large)caption(point.name,point.x,point.z-1.68,color,1.25)
   }
   for(const point of points(s))if(point.action==='survey'||point.action==='siege'){
    const color=point.action==='survey'?'#94fbe2':point.id==='cart'?'#fff3b7':'#ffb475'
    dot(point,1.2,'#0b1626');dot(point,.83,color)
    if(large&&point.action==='survey')caption('Sigil',point.x,point.z-1.7,color,1.52)
    if(large&&point.id==='cart')caption('Mara',point.x+3,point.z+.4,color,1.52)
   }
  }
  for(const a of points(s)){
   if(!['depth','homestead','reward'].includes(a.action))continue
   const color=a.id==='portal'?'#59ffec':a.id==='chest'?'#ffe371':'#ffbb73'
   dot(a,1.05,'#1c1637');dot(a,.72,color)
   if(large&&!isDepth(p.zone)&&a.action!=='reward')caption(a.id==='entry'?outer[p.zone]?'Cave':'Spire':'Gallery',a.x,a.z-1.4,color,1.34)
  }
  for(const m of s.enemies)if(m.hp)dot(m,m.boss?1.4:.78,m.boss?'#ffac4e':'#ff5359')
  for(const q of s.players){
   const paired=q.id===s.mate?.id
   if(p.duel?.rival===q.id){dot(q,2.1,'#2a1329');dot(q,1.6,'#ff6b66');continue}
   if(paired)dot(q,1.72,'#07243b')
   dot(q,paired?1.22:.78,p.arena?'#ff8063':paired?'#63ffab':'#68d6ff')
   if(large&&paired)caption(q.name,q.x,q.z-2.3,'#a4ffda',sea?2.7:1.5)
  }
  const showGoal=!indoors(p.zone)&&!p.arena&&!sea&&p.zone!=='settlement'
  if(large&&!isDepth(p.zone))rose(c)
  if(labels)labels.paint()
  bearing(c,p,unit,large,showGoal&&this.trackedGoal)
  c.restore()
 }
 update(now){
  const s=this.s,p=s.self,g=this.game
  if(this.controls.panel.active&&(p.hp<=0||p.duel||p.travel||this.lastZone&&p.zone!==this.lastZone))this.controls.panel.close()
  if(this.modal&&this.lastZone&&p.zone!==this.lastZone)this.close()
  if(this.chatting){
   const q=points(s).find(a=>a.id===this.subject.id&&a.action===this.modal)
   if(!q||p.hp<=0||p.travel||p.duel||dist(q,p)>earshot)this.close(true)
  }
  if(this.modal==='court'){
   const stamp=[p.catalog?.['iona:stance'],p.level,p.maxHp,!!p.duel,!!p.arena,bellHint(p)].join('|')
   if(this.courtStamp!==stamp){this.courtStamp=stamp;this.refreshSoon=true}
   updateOrderTimers(p,$)
  }
  if(this.modal==='witness'&&this.subject&&this.copied!==readMark(p,this.subject)){
   this.copied=readMark(p,this.subject);this.refreshSoon=true
  }
  if(this.modal==='settle'&&(!this.nextOffer||now>this.nextOffer)){
   this.nextOffer=now+900
   const opts=settlementOptions(s,this.subject)
   const stamp=JSON.stringify(opts)
   if(this.lastOffer!==stamp){this.lastOffer=stamp;this.refreshSoon=true}
  }
  if(this.modal==='craft'&&this.forgeStamp!==forgeStamp(p))this.refreshSoon=true
  if(this.modal==='bag'||this.modal.startsWith('boutique')){
   const stamp=[shopSerial(p),p.inv.crystal,p.level,!!p.duel,!!p.arena,!!p.harborFight].join(',')
   if(this.packStamp!==stamp){this.packStamp=stamp;this.refreshSoon=true}
  }
  if(this.modal==='district'){
   const stamp=JSON.stringify([p.wardBook,p.wardSerial,p.inv.crystal])
   if(this.wardStamp!==stamp){this.wardStamp=stamp;this.refreshSoon=true}
  }
  if(this.modal==='shipyard'){
   const stamp=JSON.stringify([p.fleet,!!p.duel,p.duelStats?.sea,p.skills?.fishing])
   if(stamp!==this.yardStamp){this.yardStamp=stamp;this.refreshSoon=true}
  }
  if(this.modal==='emote'){
   const roster=[s.mate?.id,s.invite?.id,...s.players.map(a=>a.id)].join(',')
   if(roster!==this.crewStamp){this.crewStamp=roster;this.refreshSoon=true}
  }
  if(this.modal==='frontier'){
   const stamp=JSON.stringify([p.zone,p.frontier,p.bosses,p.inv.crystal])
   if(stamp!==this.isleStamp){this.isleStamp=stamp;this.refreshSoon=true}
  }
  if(this.modal==='arena'&&this.lastDuel!==p.arena?.state)this.refreshSoon=true
  if(p.arena?.state==='countdown'&&this.lastDuel!=='countdown'&&this.modal)this.close()
  this.lastDuel=p.arena?.state
  if(this.refreshSoon&&(g.offline||performance.now()-this.lastClick>160||!this.lastClick)){
   this.refreshSoon=false;this.renderMenu()
  }
  if(this.modal==='settings'&&$('meter')){
   const info=g.view.renderer.info
   $('meter').textContent=g.profile.name+' · '+g.profile.fps+' FPS · '+g.profile.ratio.toFixed(2)+'× resolution · '+(g.offline?'Solo':s.online+'/16 online')+
    ' · '+info.memory.geometries+' geometries · '+info.memory.textures+' textures'
  }
  this.lastZone=p.zone
  const ferry=p.travel,dead=p.hp<=0
  $('crossing').hidden=!ferry&&!dead
  if(ferry||dead){
   $('hud').hidden=true
   same($('crossing'),dead?'<div>'+(isDepth(p.zone)?p.depth.lit?'Returning to the wayshrine':'Returning to the landing':bellRooms[p.zone]||p.zone==='bellspire'?'Returning to the castle landing':'Returning to the harbor')+'</div>':`<div>${icon('Ship',30)}<small>SAILING TO · v${version}</small>${zones[ferry.to].name}<progress value="${ferry.t}" max="${voyage}"></progress></div>`);return
  }
  $('hud').hidden=false
  prompt(this);castPrompt(g)
  const fight=p.mode==='fight',safe=isSafe(p),role=jobs.indexOf(p.job)
  document.body.classList.toggle('fight',fight)
  same($('stats'),`<button data-go="role" class="medallion" aria-label="Change hero">${p.look?rosterPortrait:portrait(p.job)}<b>${p.level}</b></button><div class="meters"><strong>${esc(p.name)} <small>${labels[role]}</small></strong>
    <div class="life"><i style="width:${p.hp/p.maxHp*100}%"></i><b>${Math.ceil(p.hp)} / ${p.maxHp}</b></div>
    <div class="power"><i style="width:${fight?p.charge:p.xp/xpGoal(p)*100}%"></i></div>
    ${fight?'<div class="endurance" aria-label="Stamina"><i style="width:'+Math.ceil(p.stamina)+'%"></i></div>':''}
    <div class="stat-actions"><button data-go="bag">${enamel('Gem',16)} ${p.inv.crystal} ${p.buff>0?' · Buff '+Math.ceil(p.buff)+'s':''}</button>${g.offline||p.arena?'':button('emote','UsersRound',s.invite?'Join?':s.mate?Math.ceil(s.mate.hp*100/s.mate.maxHp)+'%':'Crew','crew'+(s.invite?' invitation':''),'title="Crew (G) · '+s.online+' online"')}</div></div>`)
  if(p.look)paintRosterPortrait(g.view,p,$('stats').querySelector('canvas.portrait'))
  const sky=p.zone==='frost'?'Snow':s.weather
  const climate=p.zone!=='sea'?'':sky==='Rain'?'Squall':sky==='Mist'?'Mist':s.hour<5||s.hour>19?'Glow tide':Math.abs((s.hour%12)-6)<1.8?'Golden hour':'Clear water'
  const ward=neighborhood(p)
  same($('place'),`<span>${ward?.name||nameOf(p.zone)}</span><small>${icon(safe?'ShieldCheck':'Swords',14)} ${climate||(safe?'Sanctuary':'Battle zone')} <em>◆</em> ${icon(({Snow:'Snowflake',Rain:'CloudRain',Mist:'CloudFog'})[sky]||(s.hour>18||s.hour<6?'Moon':'Sun'),14)} ${String(Math.floor(s.hour)).padStart(2,'0')}∶${String(Math.floor(s.hour%1*60)).padStart(2,'0')}</small>`)
  const duel=p.arena,sea=p.zone==='sea',estate=p.zone==='settlement'
  const reel=g.aiming?'Cast now':!p.fishing?'Aim line':s.time>=p.fishing.bite?'Reel now!':'Wait '+Math.ceil(p.fishing.bite-s.time)+'s'
  document.body.classList.toggle('duel',!!duel)
  document.body.classList.toggle('sailing',sea)
  const objective=$('objective')
  const expedition=expeditions[p.zone]
  objective.dataset.go=expedition?'map':duel?'arena':sea?'fishBook':estate?'map':'track'
  if(s.harborBattle){
   this.nextJournal=0;this.trackedGoal=null;objective.dataset.go='map'
   const raid=s.harborBattle,clock=Math.floor(raid.left/60)+':'+String(raid.left%60).padStart(2,'0')
   same(objective,'<b>'+icon('Castle',16)+' Harbor raid · '+clock+'</b><small>'+raid.down+'/9 defenders · '+raid.ruins+'/7 ruins</small>')
  }else if(bellHint(p)&&!p.duel){
   const castle=bellRooms[p.zone]||p.zone==='bellspire'
   this.nextJournal=0;this.trackedGoal=null;objective.dataset.go=castle?'court':'map'
   same(objective,'<b>'+icon('Castle',16)+(castle?' Bellspire Castle':' Beacon lenses')+'</b><small>'+esc(bellHint(p))+'</small>')
  }else if(p.reward?.portal||isDepth(p.zone)){
   this.nextJournal=0;this.trackedGoal=null;objective.dataset.go='map'
   same(objective,p.reward?.portal?'<b>'+icon('Trophy',16)+' Guardian defeated</b><small>'+esc(p.raidLog?.dps)+' DPS · '+esc(p.raidLog?.time)+'s · '+(p.reward.opened?outer[p.zone]&&!caveOpen(p,p.zone)?'Return or follow clues':'Extract or ascend':'Open your chest')+'</small>':
    '<b>'+icon('Castle',16)+' Tier '+depthTier(p.zone)+'</b><small>'+esc(depthHint(p))+'</small>')
  }else if(ward){
   this.nextJournal=0;this.trackedGoal=null;objective.dataset.go='ward-'+ward.id
   const completed=orders(p,ward)
   same(objective,'<b>'+icon(ward.icon,16)+' '+ward.title+'</b><small>'+(districtFlags(p,ward)&64?cacheVisible(p,ward)?ward.clue:ward.seal:completed>=2?'Solve the beacon riddle':completed+' / 2 orders · Tap for traders')+'</small>')
  }else if(atelier(p.zone)){
   const room=atelier(p.zone)
   this.nextJournal=0;this.trackedGoal=null;objective.dataset.go='frontier'
   same(objective,'<b>'+icon(room.icon,17)+' '+esc(room.name)+'</b><small>'+esc(nextTask(p,room))+'</small>')
  }else if(outer[p.zone]){
   this.nextJournal=0;this.trackedGoal=null;objective.dataset.go='frontier'
   same(objective,'<b>'+icon(zoneIcon[p.zone],17)+' '+esc(outer[p.zone].town)+'</b><small>'+esc(frontierHint(p))+'</small>')
  }else if(duel||sea||estate||expedition){
   if(expedition){
    const note=p.zone==='gale'?siegeSummary(s):'Map · Find the sigil and guardian'
    same(objective,'<b>'+icon(zoneIcon[p.zone],17)+' '+(p.zone==='gale'?'Galehaven raid':expedition.name)+'</b><small>'+esc(note)+'</small>')
   }
   this.nextJournal=0;this.trackedGoal=null
   if(sea){
    const rare=tideAt(p),hint=p.startled>0?'Startled · Steer away':boostHint(p)||(p.surge>0?'Tailwind · '+Math.ceil(p.surge)+'s':p.sonar>0?'Sonar · '+Math.ceil(p.sonar)+'s':rare!==undefined?'Rare waters · '+fish[rare].name:p.moonElk?'Moon elk unlocked · Hunt rare fish':'Cast at blue shoals for double catches')
    same(objective,'<b>'+icon('FishSymbol',17)+' Angler’s log · '+caughtSpecies(p)+'/'+fish.length+'</b><small>'+esc(hint)+'</small>')
   }
   if(estate)same(objective,'<b>'+icon('TentTree',17)+' Willowstead</b><small>'+esc(settlementSummary(s))+'</small>')
   if(duel)same(objective,'<b>'+icon('Trophy',17)+' '+(duel.training?'Practice duel':'Player duel')+'</b><small>Stay inside the ring</small>')
  }else if(!this.nextJournal||now>this.nextJournal||this.lastTrack!==this.tracked){
   this.lastTrack=this.tracked;this.nextJournal=now+500
   const qs=journal(p),quest=qs.find(q=>q.id===this.tracked&&!q.done)||qs.find(q=>q.ready)||qs.find(q=>!q.done)
   this.trackedGoal=quest&&questTarget(p,quest.id,s)
   same(objective,quest?'<b>'+icon('ScrollText',17)+' '+esc(quest.title)+'</b><small>'+esc(quest.detail)+' '+icon('Navigation',13)+'</small>':'Accord complete')
  }
  this.radar($('radar').firstElementChild)
  if(this.modal==='map'&&$('chart'))this.radar($('chart'),true)
  const m=!p.duel&&s.enemies.find(a=>a.hp>0&&(a.boss||a.elite&&bellHint(p))&&dist(p,a)<11)
  $('boss').hidden=!m&&!duel;$('place').hidden=!!m||!!duel
  if(duel){
   const rival=s.players.find(a=>a.id===p.target)||s.players[0]
   const sec=Math.max(0,Math.ceil(duel.remaining))
   const status=duel.state==='result'?duel.result:duel.state==='queued'?'Finding a rival · '+sec+'s':
    duel.state==='countdown'?'Get ready · '+sec:duel.opponent+' · '+sec+'s'
   same($('boss'),'<b>'+esc(status)+'</b>'+(rival?'<div class="life"><i style="width:'+100*rival.hp/rival.maxHp+'%"></i></div>':''))
  }else if(m){
   const title=m.boss?m.name+' · '+m.phase+'/3':m.name+' · '+Math.ceil(m.hp*100/m.maxHp)+'%'
   same($('boss'),'<b>'+esc(title)+'</b>'+(m.state==='windup'?'<small>'+esc(m.poise>0?'Braced · dodge':m.tell||'Casting')+' · '+m.timer.toFixed(1)+'s</small><div class="castline"><i style="width:'+Math.max(0,100-100*m.timer/m.windup)+'%"></i></div>':m.affixes?.length?'<small>'+esc(m.affixes.join(' · '))+'</small>':'')+'<div class="life"><i style="width:'+m.hp/m.maxHp*100+'%"></i></div>')
  }
  const loot=$('raidcard')
  if(p.reward?.opened&&s.time-p.reward.openedAt<4&&!p.confirm&&!p.moving){
   loot.hidden=false;same(loot,raidSummary(p.raidLog))
  }else loot.hidden=true
  const q=duel||p.duel||g.aiming?null:closest(s),skills=abilities(p.job)
  let text=q?.name
  if(estate&&q?.action==='ferry')text='Free Sail & ferry'
  if(q?.action==='fish')text=sea&&!p.fishing?'Cast here · ×2':reel
  if(['land','cross'].includes(q?.action)&&p.fishing)text=reel
  if(q?.action==='talk')text='Talk to '+q.name
  this.reel.hidden=!p.fishing||(!sea&&q?.action!=='fish')
  if(!this.reel.hidden){
   const line=p.fishing,waiting=s.time<line.bite,{position,perfect}=gauge(line,s.time)
   if(this.bite!==line.bite){this.bite=line.bite;this.nibble=false}
   if(!waiting&&!this.nibble){this.nibble=true;g.profile.buzz(30);audio.play('bite')}
   this.reel.classList.toggle('perfect',perfect)
   this.reel.classList.toggle('waiting',waiting)
   this.reel.firstChild.textContent=waiting?'Watch the float · '+Math.ceil(line.bite-s.time)+'s':(perfect?'Perfect! Reel now':'Reel · Aim for gold')+' · '+Math.max(0,Math.ceil(line.end-s.time))+'s'
   this.reel.lastChild.firstChild.style.left=(waiting?(s.time-line.start)/(line.bite-line.start):position)*100+'%'
  }
  $('interact').hidden=!q||!this.reel.hidden
  if(q)same($('interact'),icon(sea&&p.fishing?'Fish':actionIcon[q.action],19)+esc(text)+'<kbd>'+this.controls.hotkey('interact')+'</kbd>')
  const stance=$('stance')
  stance.dataset.go=p.duel?'challenges':duel?'returnArena':'wayfinder'
  same(stance,enamel(duel?'DoorOpen':sea?'Compass':fight?'Swords':p.activity==='gather'?'Pickaxe':'Compass',22)+'<span>'+(duel?'Leave':this.controls.name(p)+' ▾')+'</span>'+(duel?'':'<kbd>'+this.controls.hotkey('wayfinder')+'</kbd>'))
  stance.setAttribute('aria-label',p.duel?'Match':duel?'Leave arena':'Modes and camera · '+this.controls.name(p))
  if(p.duel)same(stance,icon('Flag',20)+'<span>Match</span>')
  const lock=s.enemies.find(m=>m.id===p.target&&m.hp)
  const skyhook=lock?.kind==='archer'&&dist(lock,p)<=towerRange
  let row=fight?[
   ['attack',skyhook?'Zap':'Swords',skyhook?'Skyhook':'Strike','Space'],['roll','Wind','Dodge','Z'],['block','Shield','Guard','RMB'],
   ['skill','Zap',skills[0].name,'1'],['support','Sparkles',skills[1].name,'2'],['ultimate','Sunrise',Math.floor(p.charge)+'%','3'],
   ['bomb','Bomb','Flask ×'+p.inv.bomb,'B'],['potion','FlaskConical','Heal ×'+p.inv.potion,'H'],
   ['cycle','Crosshair','Target','Tab'],['auto','RotateCw',p.auto?'Auto on':'Auto off','T']
  ]:[
   ['garden','Sprout','Garden',''],['seed','Leaf','Seeds',''],['craft','Hammer','Craft','C'],
   ['map','Map','Map','M'],['dock','Ship',indoors(p.zone)?'Exit':'Ferry',''],['voyages','Compass','Journey','V']
  ]
  if(fight&&!duel)row[9]=['heavy','Axe','Breaker','X']
  if(!fight&&ports.some(d=>d.id===p.zone)){
   row[1]=['ride','Footprints',p.mount?'Dismount':'Ride','R']
   if(p.zone!=='harbor')row[0]=['boat','Sailboat','Sail','']
  }
  if(atelier(p.zone))row=[['frontier','ShoppingBag','Shop',''],['bag','Backpack','Pack','I'],['dock','DoorOpen','Exit','']]
  if(!fight&&outer[p.zone])row[2]=['frontier','ScrollText','Quests','']
  if(!fight&&p.zone==='harbor')row[2]=['craft','Hammer','Craft','C']
  if(!fight&&isDepth(p.zone))row=[['map','Map','Map','M'],['raids','Castle','Journey','V'],['bag','Backpack','Pack','I'],['dungeonExit','DoorOpen','Exit','']]
  // Keep both exits visible even for a returning traveler with weapons
  // drawn. There are no hostiles to target in the Willowstead sanctuary.
  if(fight&&estate)row.splice(8,2,['boat','Sailboat','Free Sail',''],['dock','Ship','Ferry',''])
  if(!fight&&estate)row=[
   ['settle','TentTree','Board',''],['bag','Backpack','Pack','I'],
   ['boat','Sailboat','Free Sail',''],['map','Map','Plots','M'],['dock','Ship','Ferry',''],['voyages','Compass','Journey','V']
  ]
  if(sea)row=[
   ['line','Fish',reel,'L'],['quickLand','Anchor','Dock',''],['fishBook','BookOpen','Log',''],
   ['challenges','Swords','Battle','K'],['shipyard','Sailboat','Shipyard','Y'],['voyages','Compass','Journey','V']
  ]
  if(duel){
   row=row.filter(a=>a[0]!=='bomb'&&a[0]!=='potion')
   if(duel.state==='result')row=[['rematch','RotateCw','Play again',''],['arena','Trophy','Duels','P']]
   if(duel.state==='queued')row=[['arena','Trophy','Options','P']]
  }
  if(p.duel)row=battleRow(p.duel)
  document.body.classList.toggle('duel-wait',!!duel&&row.length<3)
  row=this.controls.rowFor(p,row).map(([k,i,n,h])=>[k,i,n,(p.arena&&['skill','support','ultimate'].includes(k))?this.controls.bind.label('Digit'+h):this.controls.hotkey(k,h)])
  const barKey=JSON.stringify(row)
  if(this.barKey!==barKey){
   $('bar').innerHTML=row.map(([k,i,n,h])=>`<button data-go="${k}" aria-label="${esc(n)}" title="${k==='ultimate'?skills[2].name:esc(n)}" class="slot ${k}">${enamel(i,32)}<span>${esc(n)}</span>${h?'<kbd>'+h+'</kbd>':''}<b></b></button>`).join('')
   this.barKey=barKey
  }
  for(const el of $('bar').children){
   const cd=p.duel?reloadTime(p.duel,el.dataset.go):p.cd[el.dataset.go]||0
   el.querySelector('b').textContent=cd>.1?cd.toFixed(1):''
   el.classList.toggle('charging',cd>.1)
  }
  if(!this.tipUntil)this.tipUntil=now+8100
  const tip=!fight&&p.zone==='harbor'&&now<this.tipUntil&&!this.modal&&!g.hasMoved?
   (this.tipUntil-now<4200?g.profile.touch?'Tap your mode to change tools or view':this.controls.hotkey('mode')+' · Fight    /    '+this.controls.hotkey('wayfinder')+' · Modes    /    '+this.controls.hotkey('craft')+' · Craft    /    '+this.controls.hotkey('camera')+' · View':g.profile.touch?'Use the stick to move · Drag to look around':['KeyW','KeyA','KeyS','KeyD'].map(k=>this.controls.bind.label(k)).join('')+' to move · Drag to look around · '+this.controls.hotkey('interact')+' to use'):''
  $('tip').textContent=tip||(!duel&&fight&&lock&&lock.kind==='archer'?(skyhook?'Skyhook ready · Strike':'Close to 12 m for Skyhook'):'')
  document.body.classList.toggle('inside',indoors(p.zone))
 }
}
