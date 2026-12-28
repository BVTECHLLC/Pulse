import {icon} from './icons.js'
import {audio} from './audio.js'
import {escapeRange,patrols} from './corsairs.js'
import {castTarget,shoalAt,tackle} from './angling.js'

const el=id=>document.getElementById(id)
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';')
const range=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
const set=(node,html)=>{if(node.last!==html){node.innerHTML=html;node.last=html}}
const btn=(go,glyph,name,tip='',off=false)=>`<button data-go="${go}" ${off?'disabled':''}>${icon(glyph,19)}<span>${name}${tip?'<small>'+tip+'</small>':''}</span></button>`
const format=mode=>mode==='series'?'Best of three':'Quick duel'
const peer=(s,id)=>s.players.find(q=>String(q.id)===String(id))
export function challenges(ui){
 const {p,s}=ui,a=p.duel,c=s.challenge,sea=p.zone==='sea'
 const rows=s.players.filter(q=>!q.travel&&q.hp>0&&!q.busy&&!q.duel).sort((a,b)=>range(p,a)-range(p,b))
 const selected=ui.subject&&rows.find(q=>q.id===ui.subject.id)
 if(selected)rows.unshift(...rows.splice(rows.indexOf(selected),1))
 const stats=p.duelStats||{}
 let html=`<div class="rivals"><div class="pennant">${icon(sea?'Sailboat':'Swords',38)}<div><small>${sea?'CANNON BATTLES':'PLAYER DUELS'}</small><strong>${sea?'Battle at sea':'Challenge a traveler'}</strong></div></div>`
 if(a?.ambush){
  html+='<h3>Blackwake · '+esc(a.ambush)+'</h3><p>'+esc(a.opponent)+' is guarding this crossing. Move out of the marked line or brace just before a shell connects. Sink the ship for salvage, or open a '+escapeRange+' m gap to escape. Your pack and health stay safe.</p>'
  if(a.state!=='result')html+=btn('yield','Flag','Break away','Leave the fight and resume sailing')
 }else if(a){
  html+=`<p>${format(a.mode)} against ${esc(a.opponent)} · ${a.wins} – ${a.losses}</p>`
  if(a.state!=='result')html+=btn('yield','Flag','Concede match','End the match and return to exploring')
 }else if(c){
  html+=`<p>${esc(c.opponent)} · ${format(c.mode)}</p>`+answer(c)
 }else if(!p.arena){
  html+='<p>Both players must agree. Your pack and adventure health stay safe.</p>'
  if(rows.length)html+=rows.map(q=>`<section class="rival"><b>${esc(q.name)}</b><small>${Math.ceil(range(p,q))} m away</small><div>${btn('ask-series-'+q.id,'Trophy','Best of three')}${btn('ask-quick-'+q.id,'Zap','Quick duel')}</div></section>`).join('')
  else html+=`<p class="quiet">${ui.game.offline?'Solo voyage. Practice here, or play online to invite a friend.':sea?'No other skiffs available. Ask a friend to launch from a dock.':'No free challengers here yet. Meet a friend in the same area.'}</p>`
  if(sea){
   const secured=patrols.filter(q=>p.catalog?.['corsair:'+q.id]).length
   html+='<h3>Blackwake patrols · '+secured+'/'+patrols.length+'</h3><p>Choose a captain to intercept at sea. Watch for other red flags along the route. Sink a ship to clear its station permanently.</p>'
   for(const q of [...patrols].sort((a,b)=>range(p,a)-range(p,b))){
    const cleared=p.catalog?.['corsair:'+q.id]
    const price=q.spoils+' crystals · '+(p.catalog?.['case:finch']?'4 scrap with Pilot’s Hook':'2 scrap')
    html+=cleared?'<details><summary>'+icon('Check',17)+q.captain+' · '+q.name+'</summary><article>Log recovered<br>“'+esc(q.record)+'”</article></details>':
     btn('intercept-'+q.id,'Flag',q.captain+' · '+q.name,Math.round(range(p,q))+' m · '+price)
   }
  }
  if(sea)html+=btn('spar','Crosshair','Cannon practice','Best of three against the training skiff · Unranked')+btn('shipyard','Anchor','Shipyard','Choose your hull, paint and weapons')
  else if(p.zone==='harbor')html+=btn('boat','Sailboat','Launch skiff','Practice cannon fire or battle a friend')+btn('arena','Swords','Sunspire Arena','Practice with Orra or join the arena queue')
 }else html+=btn('arena','Trophy','Return to Sunspire','Complete your arena match first')
 html+=sea?'<p>Quick duels use equal ships. In a series, loaner fittings keep cannon and armor within one tier. Practice uses your full kit. Tap the water to lead a moving boat. Fire leads your rival’s current course. Scatter at close range or brace just before impact. Steer with the stick or WASD.</p>':'<p>Close the gap, strike and time your guard. Use a heavy attack to punish a missed block. Move with the stick or WASD.</p>'
 html+=`<h3>${icon('Trophy')} Leaderboard</h3><div class="scorelist"><div><span>Traveler</span><span>Sea</span><span>Land</span><span>Sinks</span></div>`
 for(const [i,r] of (s.duelBoard||[]).entries())html+=`<div><span>${i+1}. ${esc(r.name)}</span><span>${r.sea}</span><span>${r.land}</span><span>${r.sinks}</span></div>`
 html+=`<div class="personal"><span>You</span><span>${stats.sea||0}</span><span>${stats.land||0}</span><span>${stats.sinks||0}</span></div></div><small>Sea and land count match wins. Practice is unranked.</small></div>`
 return html
}

function answer(c){
 const id=esc(c.token)
 return c.incoming?`<div class="decision">${btn('accept-'+id,'Check','Yes')}${btn('decline-'+id,'X','No')}</div>`:btn('cancel-'+id,'X','Cancel')
}

export function handleChallenge(ui,k){
 const {p,s,game:g}=ui,c=s.challenge
 if(k.startsWith('intercept-')){
  const lane=patrols.find(q=>q.id===k.slice(10))
  if(lane&&p.zone==='sea'&&!p.duel&&!p.catalog?.['corsair:'+lane.id]){
   g.go({x:lane.x,z:lane.z,range:1,intercept:lane.name},false)
  }
  return true
 }
 if(k.startsWith('ask-')){
  const [,mode,id]=k.split('-'),q=peer(s,id)
  if(q&&!c&&!p.duel){ui.close();g.act('duel',q.id,mode)}
  return true
 }
 const reply=/^(accept|decline|cancel)-(.+)$/.exec(k)
 if(reply){
  // Bind the click to the offer the player saw, even on a delayed socket.
  if(c&&String(c.token)===reply[2]){
   if(ui.modal)ui.close()
   g.act('duel',c.token,({accept:'yes',decline:'no',cancel:'cancel'})[reply[1]])
  }
  return true
 }
 if(k==='spar'){ui.close();g.act('duel',undefined,'train');return true}
 if(!p.duel)return false
 if(k==='yield'){ui.close();g.act('duel',undefined,'leave');return true}
 const item=({attack:'fire',interact:'fire',heavy:'burst',skill:'burst',roll:'guard',support:'guard'})[k]
 if(item){if(p.duel.state==='fight')g.act('duel',undefined,item);return true}
 return !['settings','help','credits','challenges','sound','full','close'].includes(k)
}

export function prompt(ui){
 const {s,p,game:g}=ui,c=s.challenge,d=p.duel
 const card=el('challenge'),score=el('match'),phase=el('phase')
 const stamp=JSON.stringify([c?.token,d?.state,...s.players.map(q=>[q.id,!!q.busy,!!q.travel,q.hp>0])])
 if(stamp!==ui.rivalsStamp){
  if(ui.modal==='challenges')ui.refreshSoon=true
  ui.rivalsStamp=stamp
 }
 if(d&&!ui.inMatch){
  // Starting a match clears controls and the server walk. Keep just the
  // chosen chart destination so players needn't plot the same voyage twice.
  ui.voyageGoal=d.ambush&&g.goal?.area==='sea'&&g.goal.intercept!==d.ambush?{...g.goal}:null
  ui.close()
  if(d.ambush)audio.play('horn')
 }
 if(!d&&ui.inMatch){
  const course=ui.voyageGoal
  ui.voyageGoal=null
  if(ui.modal==='challenges')ui.close()
  else g.reset()
  ui.nextJournal=0
  if(course&&!ui.modal&&p.zone==='sea'&&p.hp>0&&!p.travel)g.go(course,course.activate)
 }
 ui.inMatch=!!d
 document.body.classList.toggle('in-match',!!d)
 card.hidden=!c||!!d||!!ui.modal
 if(c&&!d){
  if(ui.offer!==c.token&&c.incoming){audio.play('ui');g.profile.buzz(30)}
  ui.offer=c.token
  set(card,`<section><b>${esc(c.opponent)} ${c.incoming?'· Want to battle?':'· Waiting for reply'}</b><small>${c.naval?'Cannons':'On foot'} · ${format(c.mode)} · <time></time></small></section>${answer(c)}`)
  card.querySelector('time').textContent=Math.max(0,Math.ceil(c.expires-s.time))+'s'
 }
 score.hidden=phase.hidden=!d
 if(!d)return
 const foe=peer(s,d.rival),them=foe?.duel
 const side=(name,h)=>`<div><span>${esc(name)} <b>${Math.ceil(h?.hp||0)}</b></span><i style="--hp:${100*(h?.hp||0)/(h?.maxHp||1)}%"></i></div>`
 const seconds=Math.ceil(Math.max(0,d.remaining))
 const distance=foe?Math.ceil(range(p,foe))+' m':''
 if(d.ambush){
  const warning=them?.warning
  const label=warning?(warning.burst?'Scatter!':'Dodge!'):d.guard>0?'Braced':'Raid'
  set(score,side('You',d)+'<strong>'+label+'<small>'+seconds+'s · '+distance+'</small></strong>'+side(d.opponent,them))
  phase.hidden=d.state==='fight'
  if(!phase.hidden){
   const title=d.state!=='result'?'Blackwake ambush':d.result==='Victory'?'Passage clear':d.result==='Draw'?'Fog rolls in':'Crew rescued'
   const tip=d.state!=='result'?esc(patrols.find(q=>q.name===d.ambush)?.hail||'Fire or steer clear')+' · '+seconds+'s':d.loot||'Your pack is safe · Returning to sea'
   set(phase,'<small>'+esc(d.ambush)+'</small><b>'+title+'</b><span>'+esc(tip)+'</span>')
  }
  if(d.state!==ui.roundState&&d.result==='Victory')audio.play('victory')
  ui.roundState=d.state
  return
 }
 set(score,side('You',d)+`<strong>${d.wins} – ${d.losses}<small>${seconds}s · ${distance}</small></strong>`+side(d.opponent,them))
 phase.hidden=d.state==='fight'
 const result=d.result==='Victory'?'You win!':d.result==='Defeat'?'Defeat':d.result
 const title=d.state==='result'?result:d.state==='respawn'?(d.roundResult==='Victory'?'Round won':d.roundResult==='Draw'?'Draw':'Round lost'):'Get ready'
 const hint=d.state==='result'?d.wins+' – '+d.losses:d.state==='countdown'?(d.naval?'Aim on water or press Fire':'Close in and strike'):d.final?d.wins+' – '+d.losses:'Respawning'
 if(!phase.hidden)set(phase,`<small>${d.training?'PRACTICE':format(d.mode)}</small><b>${esc(title)}</b><span>${hint}${d.state==='result'||d.final?'':' · '+seconds+'s'}</span>`)
 if(d.state!==ui.roundState&&d.state==='result')audio.play(d.result==='Victory'?'victory':'horn')
 ui.roundState=d.state
}
export function battleRow(d){
 return [
  ['attack',d.naval?'Crosshair':'Swords',d.naval?'Fire':'Strike','Space'],
  ['heavy',d.naval?'Bomb':'Axe',d.naval?'Scatter':'Heavy','X'],
  ['roll','Shield',d.guard>0?'Braced':d.naval?'Brace':'Guard','Q'],
  ...(d.ambush&&d.state!=='result'?[['yield','Flag','Flee','']]:[])
 ]
}
export function reloadTime(d,key){
 if(!d||key==='yield')return 0
 return key==='attack'?d.reload:key==='heavy'?Math.max(d.cooldown,d.reload):d.braceCD
}
export function castPrompt(g){
 const p=g.state.self,aim=g.view.angling.aim
 const info=el('cast-guide')
 info.hidden=!g.aiming
 if(g.aiming){
  const spot=aim&&shoalAt(aim)
  set(info,`<div><b>${aim?esc(spot?.name||'Open water')+' · '+range(p,aim).toFixed(1)+' m':'Aim at clear water'}</b><small>${esc(tackle(p).name)} · Tap water or press L</small></div>${btn('cancelAim','X','Cancel')}`)
 }
}
export function updateAim(g,x,y){
 if(!g.aiming)return
 const point=g.view.pick(x,y)
 g.view.angling.aim=point&&castTarget(g.state.self,point)
}

