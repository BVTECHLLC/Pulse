import {icon,crest} from './icons.js'
import {profiles,read,save} from './device.js'
import {townOptions,lore,villagers,crops,journal,dialogue,produceIcon,itemName,questTarget} from './town.js'
import {points,closest} from './passages.js'
import {jobs,labels,indoors,dist,isSafe,xpGoal,voyage} from './sim.js'
import {zones,houses,plots,dock,sites} from './map.js'
import {abilities} from './combat.js'
import {audio} from './audio.js'
import {scenery} from './landmarks.js'
import {settlementOptions,settlementSummary} from './settlement.js'
import {islands,ports,hotspots,bounds} from './sea.js'
import {catchList} from './riding.js'
import {assetURL} from './asset-url.js'
const portrait=job=>'<img class="portrait" alt="" src="'+assetURL('portraits/'+(jobs.includes(job)?job:'Knight')+'.webp')+'">'
import credits from './credits.txt'
export const $=id=>document.getElementById(id)
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';')
const button=(action,symbol,text='',cls='',extra='')=>`<button class="${cls}" data-go="${action}" ${extra}>${symbol?icon(symbol):''}${text}</button>`
const tile=(action,symbol,name,desc='',disabled=false,graphic='')=>`<button class="row" data-go="${action}" ${disabled?'disabled':''}>${graphic||icon(symbol,24)}<span>${esc(name)}${desc?'<small>'+esc(desc)+'</small>':''}</span>${disabled?'':icon('ChevronRight',16)}</button>`
const tools=(...args)=>args.map(([k,i,s])=>button(k,i,'','square','aria-label="'+s+'" title="'+s+'"')).join('')
const jobsIcon=['Shield','WandSparkles','BowArrow','Axe','Swords','Moon']
const zoneIcon={settlement:'TentTree',arena:'Trophy',sea:'Sailboat',harbor:'Anchor',ember:'Castle',caldera:'Mountain',frost:'Snowflake'}
const scheduled=()=>['harbor','ember','caldera','frost','settlement'].filter(id=>zones[id])
const nameOf=id=>id==='sea'?'Tidebound Passage':zones[id]?.name||houses.find(q=>q.id===id)?.name||''
const headings={voyages:'Adventures',settle:'Settlement',mounts:'Riding companions',arena:'Duel arena',fishBook:'Angler’s log',role:'Choose your hero',settings:'Settings',map:'World map',talk:'Conversation',bag:'Adventurer’s pack',craft:'Workshop',market:'Crystal market',decorate:'Cottage decorations',journal:'Quest journal',lore:'The Crystal Accord',ferry:'Harbor ferry',plot:'Garden plot',seed:'Seed pouch',emote:'Party signals',credits:'Credits',help:'How to play'}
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
 return tile('nine','Ship',(route?'N · ':'')+'Nine Shores',isSafe(p)?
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
const actionIcon={cross:'Ship',boat:'Sailboat',land:'Anchor',settle:'TentTree',arena:'Trophy',fish:'Fish',talk:'MessageCircle',ferry:'Ship',enter:'House',exit:'DoorOpen',plot:'Sprout',gather:'Leaf',rest:'Heart',craft:'Hammer',market:'ShoppingBag',decorate:'Sparkles',lore:'BookMarked'}
const sprite=item=>Object.hasOwn(crops,item)?produceIcon(item):''
function art(a){return sprite(String(a).split(':').pop().replace(/Seed$/,''))}
const same=(node,text)=>{if(node.last!==text){node.innerHTML=text;node.last=text}}
let delay
export function toast(msg){
 if(!msg)return
 clearTimeout(delay);$('toast').textContent=msg;$('toast').hidden=false
 delay=setTimeout(()=>$('toast').hidden=true,3000)
}
export class UI{
 constructor(game){
  this.game=game;this.role=read('role','Knight');this.name=read('name','Wayfarer')
  this.muted=read('mute')==='true';this.tracked=read('quest','moon')
  this.options=[];this.modal='';this.questCache=[]
  audio.mute(this.muted)
  $('crest').innerHTML=crest
  this.title();this.soundButtons()
  $('corner').innerHTML=tools(['journal','BookOpen','Quests (J)'],['bag','Backpack','Pack (I)'],['settings','Settings','Settings (Esc)'])
  document.body.addEventListener('click',e=>{
   const tag=e.target.closest('.tag')
   if(tag?.action){game.go(tag.action,true);return}
   const n=e.target.closest('[data-go]');if(n&&!n.disabled)this.go(n.dataset.go)
  })
  $('veil').onclick=()=>this.close()
  document.body.addEventListener('change',e=>{
   if(e.target.matches('.profile')){
    game.profile.select(e.target.value);this.title();if(this.modal)this.renderMenu()
   }
  })
 }
 soundButtons(){
  $('titleTools').innerHTML=tools(['help','Info','How to play'],['sound',this.muted?'VolumeX':'Volume2',this.muted?'Unmute':'Mute'],['full','Maximize2','Full screen'])
 }
 selector(){
  const d=this.game.profile
  return `<label>${icon('Monitor',18)}<span>Device profile</span><select class="profile" aria-label="Device Profile Override">${profiles.map(k=>`<option value="${k}" ${k===d.id?'selected':''}>${k==='Auto'?'Auto · '+d.detected:k}</option>`).join('')}</select></label>`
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
   document.querySelector('.edition').textContent='Lumina Harbor'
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
  same(panel,'<div>'+icon('Ship',42)+'<small>UNDER SAIL</small>'+esc(destination)+'<progress></progress></div>')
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
  if(this.game.portal&&this.game.needsLogin){
   this.title()
   $('start').innerHTML=icon('UserRound',20)+'Sign in to play'+icon('ArrowRight',21)
   $('status').textContent='Choose your traveler to enter the realm.'
   return
  }
  $('start').innerHTML=icon('Play',20)+'Enter Lumina'+icon('ArrowRight',21)
  $('status').textContent=this.game.offline?'Solo  ·  Saves on this device':'Shared world  ·  Up to 16 adventurers'
 }
 get s(){return this.game.state}
 get p(){return this.s?.self}
 close(){
  this.modal='';$('veil').hidden=$('panel').hidden=true
  document.body.classList.remove('panel-open')
  this.game.reset?.()
 }
 open(key,q=null){
  if(this.modal===key&&q===null){this.close();return}
  this.modal=key;this.subject=q;this.options=[]
  this.game.reset?.()
  document.body.classList.add('panel-open')
  $('veil').hidden=$('panel').hidden=false
  $('panel').querySelector('main').scrollTop=0
  this.renderMenu()
 }
 setSound(){
  this.muted=!this.muted;audio.mute(this.muted);save('mute',this.muted);this.soundButtons()
  if(this.modal==='settings')this.renderMenu()
 }
 go(k){
  const g=this.game,p=this.p
  if(!k||g.departing||g.opening)return
  if(!['attack','roll','skill','block','support','ultimate','bomb'].includes(k))audio.play('ui')
  if(k==='sound')return this.setSound()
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
  if(k==='nine'&&g.portal){
   if(p.travel||p.hp<=0)return
   if(p.arena)return this.open('arena')
   if(!isSafe(p)||p.zone==='sea'||indoors(p.zone))return this.go('dock')
   return g.depart()
  }
  if(k==='interact'){
   if(p.arena)return this.open('arena')
   if(p.zone==='sea'&&(p.fishing||!closest(this.s)))return this.go('line')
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
  if(k==='mode'&&(p.arena||p.zone==='sea'))return this.open(p.arena?'arena':'map')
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
   if(['seed','plot','emote','ferry','pet','boat','land','arena','mount'].includes(q.action))this.close()
   else this.refreshSoon=true
   return
  }
  if(k.startsWith('walk-')){
   const dest=this.destinations[Number(k.slice(5))]
   this.close();if(dest)g.go(dest,true);return
  }
  if(k==='home')return this.open('map')
  if(k==='willow')return this.go('dock')
  if(k==='dock'){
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
  if(k==='mode')this.close()
  g.act(k)
 }
 interact(q=closest(this.s)){
  if(!q){
   if(indoors(this.p.zone))return this.open('map')
   this.open('map');return
  }
  const a=q.action
  if(a==='cross'){
   const port=this.s.landings?.find(v=>v.id===q.id)
   if(!port||dist(this.p,port)>port.range+.12)return toast('Sail closer to the pilot lights.')
   if(this.p.fishing)return toast('Reel in before docking.')
   return this.game.depart(port)
  }
  if(a==='fish'&&this.p.zone==='sea'){
   if(this.p.fishing&&this.p.fishing.bite>this.s.time)return toast('Wait until the float dips.')
   this.game.act('fish','shoal',this.p.fishing?'reel':'cast');return
  }
  if(['enter','rest','exit','boat','land'].includes(a)){this.game.act(a,q.id);return}
  if(['gather','fish','plot'].includes(a)){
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
  if(key==='role'){
   if(!p)html=`<label class="name">Traveler name<input id="name" maxlength="18" autocomplete="off" value="${esc(this.name)}"></label>`
   else html='<p>Change your calling at Lumina Harbor. Your level, gear and pack stay with you.</p>'
   html+=jobs.map((j,i)=>tile('hero-'+i,jobsIcon[i],labels[i]+(j===(p?.job||this.role)?' ✓':''),j.replace('_',' ')+' · '+abilities(j)[0].detail,p&&p.zone!=='harbor',portrait(j))).join('')
  }else if(key==='settings'){
   html='<div class="select">'+this.selector()+'</div><p id="meter"></p>'+
    tile('sound',this.muted?'VolumeX':'Volume2',this.muted?'Turn sound on':'Mute audio')+
    tile('full','Maximize2','Full screen')+tile('role','Shirt','Change hero',p?.job?.replace('_',' '))+
    tile('help','Gamepad2','Controls and abilities')+tile('credits','Star','Credits')
   if(p)html+='<h3>Travel companion</h3><div class="flex">'+['Fox','Husky','Deer',''].map(v=>button('opt-'+(this.options.push({action:'pet',item:v})-1),p.companion===v?'Check':'',v||'None','mini')).join('')+'</div>'
   if(!g.portal&&p)html+=tile('leave','DoorOpen','Return to title',g.offline?'Save your journey on this device.':'Disconnect from the shared world.')
   if(g.portal)html+=tile('travelers','UsersRound','Change traveler','Go to your six traveler slots.')
  }else if(key==='help'){
   html='<h3>In the harbor</h3><p>Tap the map to walk to a house, garden, fishing pier or ferry. Tap a name to walk over and interact. Plant a turnip, water it, then take your harvest to Mira. Craft equipment and trade at the market.</p>'+
    '<h3>Adventures</h3><p>Tap Journey or press V. Ride a stag or wolf in Explore mode with R. Launch a boat at the dock, sail between ports and cast anywhere at sea with L. Find shoals for a bonus. Collect six species to unlock the Moon Elk.</p>'+
    '<p>Take the ferry to the settlement. Visit its board or walk to a plot to start building. From Lumina Harbor press P to practice a duel or challenge another player online.</p>'+
    '<h3>Beyond the safety line</h3><p>Switch stance at any time. Combat starts north of the glowing line, even while farming. Watch the warning rings. Roll clear or raise your guard just before impact to parry. Fire flasks ignite powder kegs.</p>'+
    '<h3>Movement</h3><p>WASD or arrows to walk, Shift to run. Drag to orbit, wheel to zoom. Tap ground to walk. On touch, use the left stick and drag the world to look around.</p>'+
    '<h3>Shortcuts</h3><p>F changes stance. E interacts. Tab cycles enemies. Space strikes. Right mouse guards or interacts. Q rolls. 1, 2 and 3 cast abilities. B throws a flask. H heals. T switches auto-strike. M opens the map, I the pack, J the journal and Esc the menu.</p>'+
    '<p>Controller · Left stick moves, right stick orbits. A interacts or strikes, B rolls, X changes stance, Y casts, left trigger guards and Start opens settings.</p>'
   if(g.portal)html+='<h3>Nine Shores</h3><p>Choose Nine Shores from Journey, the map or a ferry dock. Explore Honeybell Harbor, then take the wilds gate to Dawnwell. Your traveler carries the same pack, crystals and experience across the sea.</p>'
   if(p)html+='<h3>Your abilities</h3>'+abilities(p.job).map((a,i)=>'<p><b>'+(i+1)+' · '+a.name+'</b> '+a.detail+'</p>').join('')
  }else if(key==='credits'){
   html='<h3>Realm of Lumina</h3><p>BVTech Arcade · The Crystal Accord</p><p class="copy">'+esc(credits)+'</p>'
  }else if(key==='voyages'){
   const onFoot=ports.some(d=>d.id===p.zone)
   if(p.arena)html=tile('arena','Trophy','Duel options','Match status and return to harbor')
   else if(p.zone==='sea')html=tile('map','Sailboat','Nautical chart',g.portal?'Set a course for Nine Shores, a port or shoal':'Set a course for a port or shoal')+tile('line','Fish','Fish here','Stay still until you see the bite')
   else if(indoors(p.zone))html=tile('dock','DoorOpen','Leave house','Return to the harbor to begin an adventure.')
   else{
    if(onFoot)html+=tile('ride','Footprints',p.mount?'Dismount':'Ride a mount','Forest stag, timber wolf and Moon elk')+
      tile('boat','Sailboat','Launch your skiff',g.portal?'Sail to ten ports across Lumina and Nine Shores.':'Walk to the dock, then sail freely between four ports.')
    if(g.portal)html+=passage(p)
    html+=tile('dock','Ship','Ferry routes',g.portal?'Lumina Harbor, Nine Shores, Willowstead and three battle islands':'Harbor, three battle islands and Willowstead')
    if(p.zone==='settlement')html+=tile('settle','TentTree','Visit the village board','Trade supplies and visit other settlements')
    else html+=tile('willow','TentTree','Build at Willowstead','Choose the settlement on the ferry map.')
    html+=tile('arena','Trophy','Sunspire Arena',p.zone==='harbor'?'Train or challenge a player':'Enter from Lumina Harbor')
   }
   html+=tile('fishBook','FishSymbol','Angler’s log',(p.fishBook?.length||0)+' of 6 species')+tile('emote','MessageCircle','Party signals')
   if(p.zone==='harbor')html+=tile('seed','Leaf','Choose seeds')
  }else if(key==='mounts'){
   const can=ports.some(d=>d.id===p.zone)&&p.mode==='farm'
   intro='<p>'+(!can?'Ride outdoors in Explore mode on one of the four main shores.':'Choose a mount to ride. Entering a building, boarding a ship or drawing a weapon ends your ride.')+'</p>'
   if(p.mount)html+=this.option({action:'mount',item:''},'Dismount','Continue on foot','Footprints')
   if(p.mode==='fight'&&!p.arena)html+=tile('mode','Sprout','Switch to Explore')
   for(const [id,name,sym] of [[p.moonElk?'elk':'stag',p.moonElk?'Moon elk':'Forest stag','TreePine'],['wolf','Timber wolf','Dog']]){
    html+=this.option({action:'mount',item:id},name,p.mount===id?'Currently riding':id==='elk'?'14 m/s · Unlocked by fishing':'11 m/s',sym,!can||id===p.mount)
   }
   html+=tile('fishBook','FishSymbol','Angler’s log',p.moonElk?'Moon elk unlocked':'Catch all six species to unlock the Moon elk')
  }else if(key==='fishBook'){
   const places=['Open water','Honeykelp beds','Pearl shallows','Lantern trench','Coral shelf','Glacier run']
   intro='<p>'+esc(p.fishBook?.length||0)+' / 6 species · '+(p.moonElk?'Moon elk unlocked':'Complete the log to unlock the Moon elk')+'</p>'
   html+=catchList.map((f,i)=>'<div class="task">'+icon(p.fishBook?.includes(f)?'Check':'FishSymbol')+'<span>'+esc(f)+'</span><b>'+places[i]+'</b></div>').join('')
   html+=p.zone==='sea'?tile('map','Sailboat','Nautical chart','Choose a fishing ground'):tile('voyages','Compass','Adventures','Cast from a skiff to record a species')
  }else if(key==='arena'){
   const a=p.arena, active=a&&['countdown','fight'].includes(a.state)
   intro='<p>Fight a 90-second duel with equalized equipment. Stay inside the ring. Consumables are disabled, and your pack stays intact.</p>'
   if(!a&&p.zone!=='harbor')html=tile('dock','Anchor','Return to Lumina Harbor','Join the arena from the harbor.')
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
   for(const a of settlementOptions(s,q))html+=this.option(a,a.label,a.detail,a.item.startsWith('visit:')?'UsersRound':q.id.startsWith('plot')?'Hammer':'Package',a.disabled)
   html+=tile('map','Map','Village map','Find more plots and gathering sites')
  }else if(key==='ferry'){
   const north=g.portal?'<path d="M42 85Q54 26 104 30" stroke="#ffdc96" fill="none" stroke-dasharray="4 5"/>':''
   const pin=g.portal?'<span class="northern">'+icon('Ship',21)+'N</span>':''
   html=`<div class="routes"><svg aria-hidden="true" viewBox="0 0 320 146"><path d="M42 85Q108 -4 169 35T273 57M42 85Q128 137 210 110T273 57M42 85Q82 120 169 35M42 85Q73 138 106 118" stroke="#cfae6e" fill="none" stroke-dasharray="4 5"/><path d="M12 62l39-30 31 21-8 41-43 15zM150 17l20-15 33 21-28 29-30-9zM252 45l36-25 17 62-27 8-28-13zM81 117l16-15 31 8-8 21-33 4zM174 125l16-27 36-8 20 19-29 26z" fill="#508692" opacity=".48"/>${north}</svg>${pin}${scheduled().map((id,i)=>`<span style="left:${[15,54,87,65,33][i]}%;top:${[51,20,39,77,81][i]}%" class="${p.zone===id?'here':''}">${icon(zoneIcon[id],22)}${zones[id].route}</span>`).join('')}</div>`
   html+='<p>Moored at '+zones[p.zone].name+'. Choose your next stop.</p>'
   if(g.portal)html+=passage(p,true)
   for(const [id,z] of Object.entries(zones))if(id!==p.zone&&scheduled().includes(id))
    html+=this.option({action:'ferry',id:'dock',item:id},z.route+' · '+z.name,(z.rating?'Danger '+z.rating+'/4':'Sanctuary')+' · '+z.description,zoneIcon[id])
   if(ports.some(d=>d.id===p.zone))html+=this.option({action:'boat',id:'dock'},'Pilot your skiff','Free sailing · Fish from your own boat','Sailboat')
  }else if(key==='map'){
   heading=nameOf(p.zone)
   this.destinations=points(s)
   const add=q=>tile('walk-'+this.destinations.indexOf(q),actionIcon[q.action],q.name,Math.round(dist(q,p))+' m')
   if(!indoors(p.zone)){
    html='<canvas id="chart" width="480" height="400"></canvas>'
    if(p.zone==='sea'){
     html+='<p>Tap a port to sail there. '+(s.landings?'Turquoise pilot lights lead to Nine Shores. Gold marks local docks. ':'')+'Blue shoals double the catch.</p>'
     if(s.landings)html+='<h3>Nine Shores</h3>'+s.landings.map(add).join('')
     html+=tile('fishBook','FishSymbol','Angler’s log','Record all six catches')
    }
    else if(p.arena)html+=tile('arena','Trophy','Duel options')
    else {
     html+='<p>Select a destination to walk there.</p>'
     if(p.zone==='settlement')html+='<p>'+esc(settlementSummary(s))+'</p>'
     if(g.portal)html+=passage(p)
     html+=tile('voyages','Compass','Adventures','Mounts, sailing, duels and settlements')+tile('dock','Ship','Harbor ferry','Choose a port or board a skiff')
     if(p.zone==='harbor')html+=tile('garden','Sprout','Garden','Tend the twelve beds')
    }
   }
   for(const type of ['land','settle','enter','talk','gather','fish','exit','other']){
    const group=this.destinations.filter(q=>type==='other'?indoors(p.zone)&&q.action!=='exit':q.action===type)
    if(group.length)html+='<h3>'+({land:'Ports',settle:'Willowstead',enter:'Homes and shops',talk:'Neighbors',gather:'Gathering',fish:'Fishing',exit:'Door',other:'Here'}[type])+'</h3>'+group.map(add).join('')
   }
   if(s.enemies.some(a=>a.boss&&a.hp>0)){
    html+='<h3>Guardians</h3>'
    for(const m of s.enemies.filter(a=>a.boss&&a.hp>0)){
     this.destinations.push({...m,range:4});html+=tile('walk-'+(this.destinations.length-1),'Swords',m.name,Math.round(dist(m,p))+' m · Approach')
    }
   }
  }else if(key==='journal'){
   const quests=journal(p)
   html=(g.portal?shoresJournal(p)+'<h3>Lumina Harbor</h3>':'')+
    '<p>'+quests.filter(q=>q.done).length+' / '+quests.length+' completed · Select a quest to track it.</p>'+tile('lore','BookMarked','The Crystal Accord','History and the four factions')
   for(const a of quests.sort((a,b)=>(a.done-b.done)||(b.ready-a.ready)||((b.id===this.tracked)-(a.id===this.tracked)))){
    html+=`<details ${a.id===this.tracked?'open':''}><summary>${icon(a.done?'Check':a.ready?'Star':'ScrollText')}<span>${a.title}<small>${a.done?'Complete':a.detail}</small></span></summary><article><b>${a.faction} · ${villagers[a.npc].name}</b><p>${a.story}</p>${a.steps.map(r=>'<div class="task"><span>'+r.label+'</span><b>'+r.n+'/'+r.goal+'</b></div>').join('')}<p>Reward · ${a.reward}</p>${a.done?'':button('pin-'+a.id,'Navigation','Track quest','mini')}</article></details>`
   }
  }else if(key==='bag'){
   html=`<p>Level ${p.level} · ${p.xp} / ${xpGoal(p)} XP · Binding ${p.gear} / 3</p><div class="flex">${button('craft','Hammer','Craft','mini')}${button('market','ShoppingBag','Trade','mini')}${button('emote','Hand','Signal','mini')}</div>`+
    '<h3>Pack</h3><div class="grid">'+Object.entries(p.inv).filter(([,n])=>n>0).map(([id,n])=>`<div>${art(id)||icon(id==='crystal'?'Gem':id==='bomb'?'Bomb':id==='potion'?'FlaskConical':'Package')}<span>${esc(itemName(id))}</span><b>${n}</b></div>`).join('')+'</div>'+
    '<h3>Skills</h3>'+Object.entries(p.skills).map(([k,n])=>'<div class="task"><span>'+k+'</span><b>'+n+'</b></div>').join('')+tile('role','Shirt','Change class')
   html+=tile('voyages','Compass','Adventures','Ride, fish, duel and build')+tile('seed','Leaf','Seed pouch')
  }else if(key==='emote'){
   html=['Wave','Cheer','Hello!','Follow me','Thank you!','To the ferry!','Help!'].map(item=>this.option({action:'emote',item},item,'','Hand')).join('')
  }else if(key==='lore'){
   html=lore.history.map(t=>'<p>'+t+'</p>').join('')+lore.factions.map(f=>'<h3>'+f.name+'</h3><p>'+f.detail+'</p>').join('')
  }else{
   if(key==='talk'){
    const n=villagers[q.id];heading=n.name
    intro=`<small>${n.role} · ${p.bonds[q.id]||0} / 5 hearts</small><blockquote>${esc(dialogue(p,q.id,s))}</blockquote>`
   }else if(key==='craft'||key==='market')intro=`<p>${p.inv.crystal} Lumen crystals · ${key==='craft'?'Ingredients come from your garden, the pier and expeditions.':'Sell your harvest or stock up on supplies.'}</p>`
   const opts=townOptions(p,q,s)
   for(const a of opts)html+=this.option(a,a.label,a.detail,actionIcon[key]||'Sprout',a.disabled,art(a.item))
   if(key==='decorate')html+=tile('craft','Hammer','Craft decorations')
   if(key==='seed'||key==='plot')html+=tile('market','ShoppingBag','Find more seeds')
  }
  root.querySelector('header').innerHTML='<h2>'+esc(heading)+'</h2>'+button('close','X','','square','aria-label="Close"')
  main.innerHTML=intro+html
  const chart=$('chart')
  if(chart){
   this.radar(chart,true)
   chart.onclick=e=>{
    if(p.arena)return
    const r=e.target.getBoundingClientRect()
    const {unit,zMid}=this.chartFrame(true)
    const q={x:((e.clientX-r.left)*chart.width/r.width-chart.width*.5)/unit,z:((e.clientY-r.top)*chart.height/r.height-chart.height*.5)/unit+zMid}
    const home=p.zone==='harbor'&&houses.find(h=>Math.abs(q.x-h.x)<h.w*.5&&Math.abs(q.z-h.z)<h.d*.5)
    const near=this.destinations.filter(d=>dist(d,q)<(p.zone==='sea'?5:2.75)).sort((a,b)=>dist(a,q)-dist(b,q))[0]
    const target=home?this.destinations.find(a=>a.id===home.id):near
    this.game.go(target||q,!!target)
   }
  }
 }
 chartFrame(large){
  const p=this.p
  if(p.zone==='sea'){
   const zMid=(bounds.top+bounds.bottom)/2
   return large?{unit:Math.min(438/(bounds.right-bounds.left),358/(bounds.bottom-bounds.top)),zMid}
    :{unit:4.3,zMid:p.z}
  }
  return {unit:large?7.6:indoors(p.zone)?21:6.25,zMid:large||indoors(p.zone)?0:p.z*.5}
 }
 radar(canvas,large=false){
  const s=this.s,p=s.self,c=canvas.getContext('2d'),w=canvas.width,h=canvas.height
  const colors={harbor:'#446d60',ember:'#905446',caldera:'#513e6b',frost:'#7292a5',settlement:'#486e54',arena:'#3f3952'}
  const sea=p.zone==='sea'
  c.fillStyle='#16334b';c.fillRect(0,0,w,h)
  c.save();c.translate(w/2,h/2)
  const {unit,zMid}=this.chartFrame(large)
  c.scale(unit,unit)
  c.translate(large||indoors(p.zone)?0:sea?-p.x:-p.x*.5,-zMid)
  const rect=(x,z,b,d,color)=>{c.fillStyle=color;c.fillRect(x-b/2,z-d/2,b,d)}
  const dot=(q,r,color)=>{c.fillStyle=color;c.beginPath();c.arc(q.x,q.z,r,0,Math.PI*2);c.fill()}
  const caption=(name,x,z,color='#fff0c5',size=1.3)=>{
   c.fillStyle=color;c.font='bold '+size+'px sans-serif';c.textAlign='center'
   c.lineWidth=.7;c.strokeStyle='#0a1c33';c.strokeText(name,x,z);c.fillText(name,x,z)
  }
  if(sea){
   for(const i of islands){
    dot(i,i.r+.5,'#70c1be')
    dot(i,i.r,colors[i.id]||'#48745e')
   }
   for(const h of hotspots){
    dot(h,2.4,'#2e789a');dot(h,1.15,'#a1f2ff')
    if(large)caption(h.name,h.x,h.z+5,'#97e5ff',2.98)
   }
   for(const a of s.landings||[]){
    dot(a,2.5,'#144445');dot(a,1.8,'#72ffe2')
    if(large)caption(a.port.split(' ')[0],a.x,a.z+(a.id==='harbor'?-3.4:4.9),'#afffed',3)
   }
   for(const a of ports){
    dot(a,2.5,'#aa7848');dot(a,1.76,'#ffde8e')
    if(large)caption(a.name.split(' ')[0],a.x,a.z-3.28,'#ffe9ab',3.38)
   }
  }else if(!indoors(p.zone)){
   rect(0,-1,48,43,colors[p.zone]||'#593e45')
   if(p.arena){
    dot({x:0,z:-2},13.5,'#ffcf7d');dot({x:0,z:-2},13,'#624658')
   }else{
    rect(0,22,3.2,6,'#d0ad72')
    rect(0,2,2.7,36,'#ffe1ae55');rect(0,6,40,2,'#ffe1ae55')
    caption('⚓',0,23,'#ffda84',2)
   }
  }else{rect(0,0,12,10,'#9d7456');rect(0,4.5,2.8,.85,'#ffe3ab')}
  if(p.zone==='harbor'){
   for(const h of houses){
    rect(h.x,h.z,h.w,h.d,'#253041');rect(h.x,h.z-.35,h.w-.5,h.d-.5,'#dea269')
    if(large)caption(({home:'Home',chalet:'Chalet',inn:'Inn',forge:'Forge',market:'Market',manor:'Manor',library:'Library'})[h.id],h.x,h.z+.4)
   }
   for(const q of plots)rect(q.x,q.z,1.65,1.65,'#a9704b')
   for(const q of points(s).filter(q=>q.action==='talk'))dot(q,.53,'#9affda')
   for(const q of sites)dot(q,.63,'#96ccff')
  }else if(p.zone==='settlement'){
   for(const q of points(s).filter(q=>q.action==='settle')){
    if(q.id.startsWith('plot')){
     rect(q.x,q.z,5,3.9,'#9a7047')
     if(large)caption(q.name.replace('Build · ',''),q.x,q.z+.5)
    }else{
     dot(q,.93,q.id==='board'?'#ffe09c':'#a0fbe8')
     if(large)caption(q.name,q.x,q.z+2.35)
    }
   }
  }else if(!sea&&!p.arena){
   for(const [,x,z,b,d] of scenery[p.zone]||[])rect(x,z,b,d,'#17243a80')
   if(!indoors(p.zone))rect(0,15,46,.24,'#7cffee')
  }
  for(const m of s.enemies)if(m.hp)dot(m,m.boss?1.4:.78,m.boss?'#ffac4e':'#ff5359')
  for(const q of s.players)dot(q,.78,p.arena?'#ff8063':'#68d6ff')
  const q=this.trackedGoal
  if(q&&!indoors(p.zone)&&!p.arena&&!sea&&p.zone!=='settlement'){
   c.lineWidth=.35;c.strokeStyle='#ffe197';c.beginPath();c.arc(q.x,q.z,1.55,0,6.29);c.stroke()
  }
  c.translate(p.x,p.z);c.rotate(-p.yaw);if(indoors(p.zone))c.scale(.47,.47)
  if(sea)c.scale(1.7,1.7)
  c.fillStyle='#fffefa';c.strokeStyle='#153141';c.lineWidth=.22;c.beginPath()
  c.moveTo(0,1.68);c.lineTo(-1,-1.2);c.lineTo(0,-.75);c.lineTo(1,-1.2);c.closePath();c.fill();c.stroke()
  c.restore()
 }
 update(now){
  const s=this.s,p=s.self,g=this.game
  if(this.modal&&this.lastZone&&p.zone!==this.lastZone)this.close()
  if(this.modal==='settle'&&(!this.nextOffer||now>this.nextOffer)){
   this.nextOffer=now+900
   const opts=settlementOptions(s,this.subject)
   const stamp=JSON.stringify(opts)
   if(this.lastOffer!==stamp){this.lastOffer=stamp;this.refreshSoon=true}
  }
  if(this.modal==='arena'&&this.lastDuel!==p.arena?.state)this.refreshSoon=true
  if(p.arena?.state==='countdown'&&this.lastDuel!=='countdown'&&this.modal)this.close()
  this.lastDuel=p.arena?.state
  if(this.refreshSoon&&(g.offline||performance.now()-this.lastClick>160||!this.lastClick)){
   this.refreshSoon=false;this.renderMenu()
  }
  if(this.modal==='settings'&&$('meter'))$('meter').textContent=g.profile.name+' · '+g.profile.fps+' FPS · '+g.profile.ratio.toFixed(2)+'× resolution · '+(g.offline?'Solo':s.online+'/16 online')
  this.lastZone=p.zone
  const ferry=p.travel,dead=p.hp<=0
  $('crossing').hidden=!ferry&&!dead
  if(ferry||dead){
   $('hud').hidden=true
   same($('crossing'),dead?'<div>Returning to the harbor</div>':`<div>${icon('Ship',30)}<small>SAILING TO</small>${zones[ferry.to].name}<progress value="${ferry.t}" max="${voyage}"></progress></div>`);return
  }
  $('hud').hidden=false
  const fight=p.mode==='fight',safe=isSafe(p),role=jobs.indexOf(p.job)
  document.body.classList.toggle('fight',fight)
  same($('stats'),`<button data-go="role" class="medallion" aria-label="Change hero">${portrait(p.job)}<b>${p.level}</b></button><div class="meters"><strong>${esc(p.name)} <small>${labels[role]}</small></strong>
    <div class="life"><i style="width:${p.hp/p.maxHp*100}%"></i><b>${Math.ceil(p.hp)} / ${p.maxHp}</b></div>
    <div class="power"><i style="width:${fight?p.charge:p.xp/xpGoal(p)*100}%"></i></div>
    <button data-go="bag">${icon('Gem',14)} ${p.inv.crystal} ${p.buff>0?' · Buff '+Math.ceil(p.buff)+'s':''}${g.offline?'':icon('UsersRound',15)+' '+s.online}</button></div>`)
  const sky=p.zone==='frost'?'Snow':s.weather
  same($('place'),`<span>${nameOf(p.zone)}</span><small>${icon(safe?'ShieldCheck':'Swords',14)} ${safe?'Sanctuary':'Battle zone'} <em>◆</em> ${icon(({Snow:'Snowflake',Rain:'CloudRain',Mist:'CloudFog'})[sky]||(s.hour>18||s.hour<6?'Moon':'Sun'),14)} ${String(Math.floor(s.hour)).padStart(2,'0')}∶${String(Math.floor(s.hour%1*60)).padStart(2,'0')}</small>`)
  const duel=p.arena,sea=p.zone==='sea',estate=p.zone==='settlement'
  const reel=!p.fishing?'Cast line':s.time>=p.fishing.bite?'Reel now!':'Wait '+Math.ceil(p.fishing.bite-s.time)+'s'
  document.body.classList.toggle('duel',!!duel)
  document.body.classList.toggle('sailing',sea)
  const objective=$('objective')
  objective.dataset.go=duel?'arena':sea?'fishBook':estate?'map':'track'
  if(duel||sea||estate){
   this.nextJournal=0;this.trackedGoal=null
   if(sea)same(objective,'<b>'+icon('FishSymbol',17)+' Angler’s log · '+p.fishBook.length+'/6</b><small>'+(p.moonElk?'Moon elk unlocked':'Cast at blue shoals for double catches')+'</small>')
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
  const m=s.enemies.find(a=>a.hp>0&&a.boss&&dist(p,a)<11)
  $('boss').hidden=!m&&!duel;$('place').hidden=!!m||!!duel
  if(duel){
   const rival=s.players.find(a=>a.id===p.target)||s.players[0]
   const sec=Math.max(0,Math.ceil(duel.remaining))
   const status=duel.state==='result'?duel.result:duel.state==='queued'?'Finding a rival · '+sec+'s':
    duel.state==='countdown'?'Get ready · '+sec:duel.opponent+' · '+sec+'s'
   same($('boss'),'<b>'+esc(status)+'</b>'+(rival?'<div class="life"><i style="width:'+100*rival.hp/rival.maxHp+'%"></i></div>':''))
  }else if(m)same($('boss'),'<b>'+esc(m.name)+' · '+m.phase+'/3</b><div class="life"><i style="width:'+m.hp/m.maxHp*100+'%"></i></div>')
  const q=duel?null:closest(s),skills=abilities(p.job)
  let text=q?.name
  if(q?.action==='fish')text=sea&&!p.fishing?'Cast here · ×2':reel
  if(['land','cross'].includes(q?.action)&&p.fishing)text=reel
  if(q?.action==='talk')text='Talk to '+q.name
  $('interact').hidden=!q
  if(q)same($('interact'),icon(sea&&p.fishing?'Fish':actionIcon[q.action],19)+esc(text)+'<kbd>E</kbd>')
  const stance=$('stance')
  stance.dataset.go=duel?'returnArena':sea?'map':'mode'
  same(stance,icon(duel?'DoorOpen':sea?'Compass':fight?'Sprout':'Swords',23)+'<span>'+(duel?'Leave':sea?'Chart':fight?'Explore':'Fight')+'</span>'+(duel?'':'<kbd>F</kbd>'))
  let row=fight?[
   ['attack','Swords','Strike','Space'],['roll','Wind','Dodge','Q'],['block','Shield','Guard','RMB'],
   ['skill','Zap',skills[0].name,'1'],['support','Sparkles',skills[1].name,'2'],['ultimate','Sunrise',Math.floor(p.charge)+'%','3'],
   ['bomb','Bomb','Flask ×'+p.inv.bomb,'B'],['potion','FlaskConical','Heal ×'+p.inv.potion,'H'],
   ['cycle','Crosshair','Target','Tab'],['auto','RotateCw',p.auto?'Auto on':'Auto off','T']
  ]:[
   ['garden','Sprout','Garden',''],['seed','Leaf','Seeds',''],['craft','Hammer','Craft','C'],
   ['map','Map','Map','M'],['dock','Ship',indoors(p.zone)?'Exit':'Ferry',''],['voyages','Compass','Journey','V']
  ]
  if(!fight&&ports.some(d=>d.id===p.zone)){
   row[1]=['ride','Footprints',p.mount?'Dismount':'Ride','R']
   if(p.zone!=='harbor')row[0]=['boat','Sailboat','Sail','']
  }
  if(!fight&&estate)row=[
   ['settle','TentTree','Board',''],['bag','Backpack','Pack','I'],['craft','Hammer','Craft','C'],
   ['map','Map','Plots','M'],['dock','Ship','Ferry',''],['voyages','Compass','Journey','V']
  ]
  if(sea)row=[
   ['line','Fish',reel,'L'],['quickLand','Anchor','Dock',''],['fishBook','BookOpen','Log',''],
   ['map','Map','Ports','M'],['bag','Backpack','Pack','I'],['emote','MessageCircle','Signal','G']
  ]
  if(duel){
   row=row.filter(a=>a[0]!=='bomb'&&a[0]!=='potion')
   if(duel.state==='result')row=[['rematch','RotateCw','Play again',''],['arena','Trophy','Duels','P']]
   if(duel.state==='queued')row=[['arena','Trophy','Options','P']]
  }
  document.body.classList.toggle('duel-wait',!!duel&&row.length<3)
  const barKey=JSON.stringify(row)
  if(this.barKey!==barKey){
   $('bar').innerHTML=row.map(([k,i,n,h])=>`<button data-go="${k}" aria-label="${esc(n)}" title="${k==='ultimate'?skills[2].name:esc(n)}" class="slot ${k}">${icon(i,24)}<span>${esc(n)}</span>${h?'<kbd>'+h+'</kbd>':''}<b></b></button>`).join('')
   this.barKey=barKey
  }
  for(const el of $('bar').children){
   const cd=p.cd[el.dataset.go]||0
   el.querySelector('b').textContent=cd>.1?cd.toFixed(1):''
   el.classList.toggle('charging',cd>.1)
  }
  if(!this.tipUntil)this.tipUntil=now+8100
  const tip=!fight&&p.zone==='harbor'&&now<this.tipUntil&&!this.modal&&!g.hasMoved?(g.profile.touch?'Use the stick to move · Drag to look around':'WASD to move · Drag to look around · E to interact'):''
  $('tip').textContent=tip
  document.body.classList.toggle('inside',indoors(p.zone))
 }
}
