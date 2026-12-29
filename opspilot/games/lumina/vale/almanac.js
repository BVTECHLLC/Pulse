import {releaseTitle} from './release.js'
// The almanac reflects authoritative farm snapshots. A visit sends only the
// chosen intent. Incoming state never supplies markup, URLs or event handlers.
import {worldMaps as islands,islandPoints,buildings,villagers,beds} from './archipelago.js'
import {treasureArt,seedPacket} from './treasures.js'
import {produceIcon} from './produce.js'
import {farmSeeds,farmSource,farmCollection,farmActions,farmTalk,farmItems,farmCrops,farmGoal,farmJournal,farmSeason,farmWeather,farmLevel,farmBonus} from './hearth.js'

const pages={
 quest:['Quests','Island journal','journal'],
 map:['Atlas','Island atlas','compass'],
 pack:['Bag','Harvest satchel','bag'],
 album:['Album','Field album','sig-sprout'],
 skills:['Skills','Skills & friends','sig-bloom'],
 help:['Guide','Field guide','book']
}
const routes={
 willow:['home','Protected building lots and farms'],
 brass:['sun','PvP • homes and carried scrap at risk beyond the pier'],
 dusk:['moon','PvP • homes and carried scrap at risk beyond the pier'],
 harbor:['home','Your garden, shops and the town pier'],
 bloom:['sig-sprout','Apple trees, wild honey and Rosie’s mill'],
 shoal:['shell','Tide pools, deep sea fishing and Pearl’s lighthouse'],
 mist:['moon','Moonstone, mushrooms and Ivo’s tower'],
 sun:['sun','Citrons, cacao and the Sunbird gate'],
 frost:['snow','Glacier ice, silver firs and the aurora']
}
const paths={
 snow:'M12 2v20M3 7l18 10m0-10L3 17M9 4l3 3 3-3M9 20l3-3 3 3M3 11l4-2-1-4m15 6-4-2 1-4M3 13l4 2-1 4m15-6-4 2 1 4',
 ship:'M12 2v13M10 5 3 14h7ZM14 3l7 11h-7ZM2 16h20l-4 4H6ZM2 22q2-2 5 0 2-2 5 0 2-2 5 0 3-2 5 0',
 home:'M2 11 12 3l10 8-3-2v12H5V9m4 12v-8h6v8M15 5V3h3v5',
 shell:'M4 16c-5-3-2-9 0-8 0-4 4-5 6-3 0-3 4-3 4 0 3-2 7 0 6 3 3 0 5 5 0 8l-5 4H9ZM5 9l5 9M10 5l1 12m3-12-1 12m6-8-5 9M9 20l-1 2h8l-1-2',
 pin:'M12 22q-8-9-8-13a8 8 0 0 1 16 0q0 4-8 13ZM12 6l1 2 2 1-2 1-1 2-1-2-2-1 2-1Z',
 compass:'M12 2a10 10 0 1 0 .1 0M17 7l-3 7-7 3 3-7ZM10 10l4 4M12 2v2m0 16v2M2 12h2m16 0h2',
 arrow:'M4 12h16m-6-6 6 6-6 6',
 heart:'M12 21Q-3 10 4 5q4-3 8 2 4-5 8-2 7 5-8 16Z',
 seed:'M12 22v-5C1 17 2 8 2 8s10 0 10 9c-1-12 10-14 10-14s1 12-10 14ZM7 21h10',
 grow:'M12 22V9m0 10C3 19 3 12 3 12s9 0 9 7 0-8 9-8q0 8-9 8ZM12 2l1.5 2.5L16 6l-2.5 1.5L12 10l-1.5-2.5L8 6l2.5-1.5Z',
 fruit:'M12 8C0 2 2 23 10 21h4c8 2 10-19-2-13ZM12 8q-1-5-4-6m4 5q0-5 7-5 0 5-7 5ZM7 11l-.5 3',
 fish:'M2 12q7-10 15-3l5-3-2 6 2 6-5-3Q9 22 2 12ZM7 11v.1M9 7l3-3 4 4M10 8q3 4 0 8',
 chef:'M3 12h18q-2 9-10 9-6 0-8-9Zm5 9h8m-9-12q-3-2 0-5m5 5q-3-2 0-6m5 6-1-3 1-2',
 shop:'M4 11v10h16V11M2 9l3-6h14l3 6q-2 5-5 1-3 4-5 0-3 4-5 0-3 4-5-1ZM10 3 7 10m7-7 3 7m-5-7v7M8 21v-6h4v6m3-6h2',
 check:'M3 12l6 6L21 6',
 rain:'M6 13a4 4 0 1 1 1-8q4-7 10 0 6-1 5 5 0 3-5 3Zm1 3-2 4m8-4-2 5m8-5-2 4',
 water:'M12 2Q5 9 5 15a7 7 0 0 0 14 0q0-6-7-13ZM9 15q0 2 2 3'
}
const itemIcons={Seed:'seed',Harvest:'fruit',Catch:'fish',Gathered:'grow',Kitchen:'chef',Artisan:'gem',Weapon:'sig-edge',Upgrade:'gem'}
const skillIcons={Gardening:'seed',Cooking:'chef',Foraging:'grow',Fishing:'fish',Crafting:'gem'}
const perks={
 Gardening:'At level 4, pick an extra crop from each bed.',
 Fishing:'Higher levels help you catch opal koi.',
 Foraging:'At level 3, gather an extra item per stop.',
 Cooking:'Each level adds 3 crystals to every dish you ship.',
 Crafting:'Each level adds 3 crystals to every artisan shipment.'
}
const pointsById=new Map(islandPoints.map(q=>[q.id,q]))
const el=(tag,css='',text)=>{
 const node=document.createElement(tag)
 if(css)node.className=css
 if(text!=null)node.textContent=text
 return node
}
function svg(tag,attrs){
 const node=document.createElementNS('http://www.w3.org/2000/svg',tag)
 for(const [key,value] of Object.entries(attrs))node.setAttribute(key,value)
 return node
}
function icon(name){
 const image=svg('svg',{viewBox:'0 0 24 24','aria-hidden':true})
 image.append(paths[name]?svg('path',{d:paths[name]}):svg('use',{href:'#'+name}))
 return image
}
function button(text,act,symbol,css=''){
 const b=el('button',css)
 b.type='button'
 if(symbol)b.append(icon(symbol))
 if(text)b.append(text)
 b.onclick=act
 return b
}
function medallion(symbol,css=''){
 const node=el('span','am-medal '+css)
 node.append(icon(symbol))
 return node
}
function copy(title,detail){
 const node=el('span','am-copy')
 if(title)node.append(el('b','',title))
 if(detail)node.append(el('span','am-note',detail))
 return node
}
function group(text){
 return el('h3','am-section',text)
}
function hearts(n){
 const row=el('span','am-hearts')
 row.setAttribute('role','img')
 row.setAttribute('aria-label',n+' of 5 hearts')
 for(let i=0;i<5;i++){
   const heart=icon('heart')
   if(i<n)heart.classList.add('am-full')
   row.append(heart)
 }
 return row
}
function plotNote(f,bed){
 const p=f.plots[beds.indexOf(bed)],crop=farmCrops[p.crop]
 if(!crop)return 'Ready for seeds'
 if(p.age>=crop.days)return crop.name+' · Ready to pick'
 return crop.name+' · '+p.age+'/'+crop.days+' days · '+(p.water?'Watered':'Needs water')
}

const locations={
 mira:['home','Farmhouse · Rest & hens'],pipkin:['seed','Seed counter'],clove:['chef','Café · Recipes'],
 flint:['gem','Forge · Tools & weapons'],lark:['journal','Mayor · Daily orders'],finch:['fish','Harbor tackle'],
 rosie:['sig-sprout','Orchard · Seeds & hives'],pearl:['shell','Lightkeeper · Reef hook'],ivo:['moon','Rare seeds'],
 basket:['bag','Sell your goods'],well:['water','Water the garden'],wild:['fruit','Bramble berries'],pond:['fish','Freshwater fish'],
 orchard:['fruit','Blush apples'],honey:['sig-sprout','Wild honey'],coral:['shell','Sea glass'],fishery:['fish','Deep sea catch'],
 crystal:['gem','Moonstone'],mushroom:['grow','Umbrella mushrooms'],expedition:['sig-edge','Optional combat'],
 citrus:['fruit','Citron orchard'],cacao:['grow','Cacao bowers'],ice:['snow','Glacier spring'],fir:['seed','Silver firs'],
 ferry:['ship','Sail to another island'],garden:['seed','Your garden'],retreat:['home','Back to the farm']
}
const place=q=>q.id.startsWith('relic_')?['star','Island relic']:locations[q.id]||locations[q.kind]||['pin',q.verb]
const actionIcons={
 discover:'star',festival:'bell',collectAll:'bag',plant:'seed',bundle:'seed',story:'journal',request:'talk',order:'bell',talk:'talk',gift:'heart',rest:'moon',buy:'shop',equip:'sig-edge',
 craft:'gem',sell:'crystal',cast:'fish',gather:'grow',waterAll:'water',till:'seed',sow:'seed',water:'water',harvest:'fruit'
}

// The chart uses the same metres as the 3D world. Numbered destinations also
// have keyboard-accessible entries, including individual beds at map scale.
function chart(zone,sites,walk){
 const [x,y,r,b]=islands[zone].bounds
 const map=svg('svg',{class:'am-chart',viewBox:[x-4,y-4,r-x+8,b-y+8].join(' '),'aria-hidden':'true'})
 const path=(d,color,width,fill='none')=>map.append(svg('path',{d,stroke:color,'stroke-width':width,fill}))
 const land='M'+x+' '+(y+4)+'q0-4 6-4H'+(r-6)+'q6 0 6 5V16q0 5-6 5H'+(x+5)+'q-5 0-5-5Z'
 path(land,'#91fff154',3.7)
 path(land,'#d0bb88',1.3,'#286258')
 const road=(a,c,u,v)=>path('M'+a+' '+c+'V'+v+'H'+u,'#bfdbac69',.75)
 road(0,21,0,y+3)
 for(const [a,c,w,type] of buildings[zone]){
   road(a,c,0,c+1)
   map.append(svg('rect',{x:a-w*.8,y:c-w*.7,width:w*1.6,height:w*1.4,rx:.5,fill:type==='fountain'?'#94e4ed':'#9d7058',stroke:'#f9dfab','stroke-width':.35}))
 }
 path('M0 22v7','#dbae77',3)
 path('M-17 25h6m-4 2h5m18 1h4m1-3h6','#afd4db',.45)
 if(zone==='harbor'){
   for(const q of beds)map.append(svg('rect',{x:q.x-.85,y:q.y-.85,width:1.7,height:1.7,fill:'#d7aa65'}))
 }
 sites.forEach((q,i)=>{
   const dot=svg('g',{transform:'translate('+q.x+' '+q.y+')'})
   dot.append(svg('circle',{r:2.55,fill:'#0b2230',stroke:'#ffe3a0','stroke-width':.4}))
   const digit=svg('text',{'font-size':3.1,fill:'#fff4d8',stroke:'none','text-anchor':'middle',y:1.08})
   digit.textContent=i+1
   dot.append(digit)
   const label=svg('title',{})
   label.textContent=q.name
   dot.append(label)
   dot.onclick=()=>walk(q)
   dot.setAttribute('class','am-stop')
   map.append(dot)
 })
 return map
}

// Only the game's fixed illustrations are parsed. Names, descriptions and
// inventory from the realm always use text nodes.
const artCache=new Map()
function picture(id,fallback){
 if(artCache.has(id))return artCache.get(id).cloneNode(true)
 const drawing=String(id).endsWith('Seed')?seedPacket(produceIcon(id)):treasureArt(id)||produceIcon(id)
 if(!drawing)return medallion(fallback)
 const paper=el('span','am-art')
 paper.setAttribute('aria-hidden','true')
 paper.innerHTML=drawing
 artCache.set(id,paper)
 return paper.cloneNode(true)
}
function meter(n,total){
 const bar=el('div','am-meter')
 for(let i=0;i<total;i++)bar.append(el('i',i<n?'am-done':i===n?'am-now':''))
 return bar
}

export function createAlmanac({send,track,go,toast,logout,legacy,offline,onOpen,onClose,passage}){
 let farm,zone='harbor',page='quest',visit=null,shownZone='harbor',destination='',messageTimer
 let snapshot='',sentAt=-Infinity,section='',albumPage='lore',seedFilter='all',shopFilter='all'
 // An ordinary region keeps the world live and tappable. Escape, movement
 // or another destination can dismiss this dock without a modal backdrop.
 const dock=el('aside','am'),head=el('div','am-head'),title=el('h2'),calendar=el('div','am-day')
 const purse=el('span','am-purse'),nav=el('nav','am-pages'),body=el('div','am-body'),message=el('div','am-message')
 const tabs=el('div','am-tabs'),speech=el('div','am-speech'),quote=el('div','am-quote'),shortcut=el('div','am-shortcut')
 const date=el('div'),dismiss=button('',close,'close','am-dismiss')
 title.id='farmTitle'
 title.tabIndex=-1
 dock.hidden=true
 dock.setAttribute('aria-labelledby',title.id)
 dismiss.setAttribute('aria-label','Close and return to the world')
 nav.setAttribute('aria-label','Journal sections')
 message.setAttribute('role','status')
 date.append(calendar,title)
 head.append(date,purse,dismiss)
 speech.append(message,quote,shortcut)
 dock.append(head,nav,tabs,speech,body)
 document.body.append(dock)
 for(const [id,[label,,symbol]] of Object.entries(pages)){
   const tab=button(label,()=>journal(id),symbol)
   tab.dataset.page=id
   nav.append(tab)
 }
 function close(){
   if(dock.hidden)return
   dock.hidden=true
   document.body.classList.remove('browsing')
   visit=null
   clearTimeout(messageTimer)
   message.textContent=''
   onClose?.()
 }
 function inform(msg){
   if(dock.hidden||!msg)return
   message.textContent=typeof msg==='string'?msg:msg.msg||''
   speech.hidden=false
   clearTimeout(messageTimer)
   messageTimer=setTimeout(()=>{
     message.textContent=''
     speech.hidden=!quote.textContent
   },5200)
 }
 dock.onkeydown=e=>{
   if(e.altKey||e.metaKey||e.ctrlKey)return
   if(e.code==='Escape'){e.preventDefault();e.stopPropagation();close();return}
   if(e.code==='ShiftLeft'||e.code==='ShiftRight'){e.stopPropagation();return}
   if(e.code==='Enter'||e.code==='Space'){
     e.stopPropagation()
     if(e.repeat)e.preventDefault()
   }
 }
 function refresh(next,where=zone){
   if(zone!==where)close()
   zone=where
   farm=next
   if(dock.hidden)return
   if(!farm)return close()
   if(snapshot!==JSON.stringify(farm))render(true)
 }
 function open(q,pinned){
   if(!farm||!q)return
   visit=q
   section=''
   shopFilter='all'
   destination=pointsById.get(pinned)?.zone
   render()
 }
 function journal(tab='quest'){
   if(!farm){toast?.('The farm is still loading.');return}
   visit=null
   page=Object.hasOwn(pages,tab)?tab:'quest'
   shownZone=islands[zone]?zone:'harbor'
   if(page==='album'){albumPage='lore';seedFilter='all'}
   render()
 }
 function choose(options,selected,change){
   if(options.length<2)return
   for(const [id,label] of options){
     const b=button(label,()=>{
       if(selected===id)return
       change(id)
       render()
       tabs.querySelector('[aria-pressed=true]')?.focus({preventScroll:true})
     })
     b.setAttribute('aria-pressed',String(selected===id))
     tabs.append(b)
   }
 }
 function render(keep=false){
   const oldFocus=document.activeElement,oldTop=body.scrollTop,oldKey=oldFocus?.dataset?.intent
   const wasInside=dock.contains(oldFocus)
   const expanded=keep?[...body.querySelectorAll('details[open]')].map(d=>d.dataset.key):[]
   if(dock.hidden){
     onOpen?.(visit)
     document.body.classList.add('browsing')
     dock.hidden=false
   }
   if(!keep){
     clearTimeout(messageTimer)
     message.textContent=''
   }
   snapshot=JSON.stringify(farm)
   dock.classList.toggle('am-visit',!!visit)
   calendar.replaceChildren(icon(['Rain','Snow'].includes(farmWeather(farm))?'rain':'sun'),
      farmSeason(farm)+' · Day '+farm.day+' · '+farmWeather(farm))
   title.textContent=visit?visit.name:pages[page][1]
   purse.replaceChildren(icon('crystal'),String(farm.coins))
   purse.setAttribute('aria-label',farm.coins+' crystals')
   purse.title=farm.coins+' crystals'
   nav.hidden=!!visit
   for(const tab of nav.children)tab.setAttribute('aria-pressed',String(tab.dataset.page===page))
   body.replaceChildren()
   tabs.replaceChildren()
   quote.textContent=''
   shortcut.replaceChildren()
   if(visit)renderVisit()
   else ({quest:quests,map:atlas,pack:bag,album,skills,help})[page]()
   speech.hidden=!(message.textContent||quote.textContent)
   if(keep){
     for(const d of body.querySelectorAll('details'))d.open=expanded.includes(d.dataset.key)
     body.scrollTop=oldTop
     if(!wasInside||dock.contains(oldFocus))return
     const match=[...body.querySelectorAll('button:not(:disabled)')].find(b=>oldKey&&b.dataset.intent===oldKey)
     // Never advance keyboard focus to a different purchase or to Rest
     // after an action disappears.
     const anchor=match||title
     anchor.focus({preventScroll:true})
   }else{
     body.scrollTop=0
     title.focus({preventScroll:true})
   }
 }
 function walk(q){close();go(q.id)}
 function routeButton(q,doWalk=true){
   const overseas=q.zone!==zone
   const label=doWalk?(overseas?'Ferry':'Walk'):'Pin'
   const b=button(doWalk?label:'',()=>{
     if(doWalk)walk(q)
     else {close();track(q.id)}
   },doWalk?(overseas?'ship':'arrow'):'pin',doWalk?'am-go':'am-pin am-mark')
   b.setAttribute('aria-label',(doWalk?(overseas?'Go to ferry':'Walk there'):'Pin')+' · '+q.name+' · '+islands[q.zone].name)
   b.title=doWalk?(overseas?'Go to the ferry for '+islands[q.zone].name:'Walk to '+q.name):'Pin '+q.name
   return b
 }
 function row(q,subtitle,title=q.name,symbol=place(q)[0]){
   const r=el('div','am-row')
   r.append(medallion(symbol),copy(title,subtitle),routeButton(q,false),routeButton(q))
   return r
 }
 function quests(){
   const goal=farmGoal(farm),all=farmJournal(farm),chapters=all.filter(q=>q.category==='Story')
   const hero=el('section','am-hero')
   const target=pointsById.get(goal.id),done=chapters.filter(q=>q.done).length
   const trackLabel=goal.category==='Festival'?'Harbor festival':goal.category==='Daily'?'Daily order':'Story'
   hero.append(el('div','am-label',trackLabel+' · '+done+' / '+chapters.length+' chapters'),
     el('strong','',goal.title),el('p','',goal.detail),meter(done,chapters.length))
   if(target&&!goal.done)hero.append(row(target,islands[target.zone].name))
   body.append(hero)
   const reset=button('Follow story',()=>{close();track(null)},'compass','am-pin')
   const tools=el('div','am-tools')
   tools.append(el('span','am-note','Pin a stop on your map or walk there now.'),reset)
   body.append(tools)
   for(const [cat,label] of [['Daily','Daily order'],['Festival','Harbor festival'],['Request','Neighbor requests']]){
     const tasks=all.filter(q=>q.category===cat&&!q.done&&!q.active)
     if(!tasks.length)continue
     body.append(group(label))
     for(const task of tasks){
       const q=pointsById.get(task.id)
       if(q)body.append(row(q,task.detail,task.title))
     }
   }
   const finished=all.filter(q=>q.done)
   if(finished.length){
     const history=el('details','am-history')
     history.dataset.key='history'
     history.append(el('summary','',finished.length+' completed'))
     for(const q of finished)history.append(copy(q.title,q.detail))
     body.append(history)
   }
 }
 function harborRoute(){
   if(!passage)return
   if(passage.freeSail){
     const helm=button('',passage.freeSail,null,'am-card am-ferry')
     helm.style.setProperty('--tone','#f5d99b')
     helm.setAttribute('aria-label','Free Sail')
     helm.append(medallion('ship'),copy('Free Sail','Take the helm on the open sea · No fare'),icon('arrow'))
     body.append(helm)
   }
   const sail=button('',passage.board,null,'am-card am-ferry')
   sail.style.setProperty('--tone','#7ce9dc')
   sail.setAttribute('aria-label','Sail to Lumina Harbor')
   sail.append(medallion('ship'),copy('Lumina Harbor',passage.log()),icon('arrow'))
   body.append(sail)
 }
 function atlas(){
   harborRoute()
   const choices=el('div','am-islands')
   for(const [id,island] of Object.entries(islands)){
     const b=button(island.name,()=>{
       shownZone=id
       render()
       body.querySelector('.am-islands [aria-pressed=true]').focus({preventScroll:true})
     },routes[id][0])
     b.style.setProperty('--tone',island.color)
     b.setAttribute('aria-pressed',String(id===shownZone))
     choices.append(b)
   }
   const sites=islandPoints.filter(q=>q.zone===shownZone&&q.kind!=='garden')
   const coast=el('div','am-coast'),here=shownZone===zone
   coast.append(chart(shownZone,sites,walk),copy(here?'You’re here':'Across the bay',
     here?'Tap a number to walk there, or choose a stop below.':'Pick a stop to pin it and walk to the ferry.'))
   body.append(choices,coast)
   sites.forEach((q,i)=>{
     const r=row(q,place(q)[1])
     r.firstChild.replaceWith(el('span','am-number',i+1))
     body.append(r)
   })
   if(shownZone==='harbor')garden()
 }
 function garden(){
   const list=el('div','am-plots')
   for(const q of beds){
     const b=button('',()=>walk(q),null,'am-card')
     const plant=farm.plots[beds.indexOf(q)]
     b.append(picture(plant.crop,'seed'),copy(q.name,plotNote(farm,q)))
     b.setAttribute('aria-label','Walk to '+q.name+' · '+plotNote(farm,q))
     list.append(b)
   }
   body.append(group('Your garden'),list)
 }
 function bag(){
   body.append(row(pointsById.get('basket'),'Ship your goods for crystals.'))
   for(const kind of Object.keys(itemIcons)){
     const items=Object.entries(farm.bag).filter(([id,count])=>count>0&&farmItems[id]?.kind===kind)
     if(!items.length)continue
     const list=el('div','am-grid')
     for(const [id,n] of items){
       const item=farmItems[id],card=el('div','am-card')
       card.append(picture(id,itemIcons[kind]),copy(item.name+(id===farm.weapon?' · Equipped':''),item.detail),el('b','am-qty','×'+n))
       list.append(card)
     }
     body.append(group(kind),list)
   }
   if(!Object.keys(farm.bag).length)body.append(row(pointsById.get('pipkin'),'Ask for a turnip seed to get started.'))
   if(farmBonus(farm))body.append(row(pointsById.get('flint'),'Switch weapons · Current bonus +'+farmBonus(farm)+' monster damage'))
   garden()
 }
 function album(){
   choose([['lore','Relics'],['seeds','Crops'],['recipes','Recipes']],albumPage,id=>{albumPage=id})
   if(albumPage==='seeds')return collection()
   if(albumPage==='recipes')return recipes()
   const relics=farmCollection(farm),n=relics.filter(r=>r.found).length
   const hero=el('section','am-hero')
   hero.append(el('div','am-label',n+' / '+relics.length+' relics found'),
     el('p','',n?'Each island holds a story and a rare seed. Pipkin sells the seeds you’ve found.':'Find your first relic to unlock a rare seed and help Lark with the festival.'),
     meter(n,relics.length))
   body.append(hero)
   for(const {id,title,detail,reward,found,crop} of relics){
     const q=pointsById.get(id)
     if(!q)continue
     const card=el('article','am-relic'),r=el('div','am-row')
     card.style.setProperty('--tone',islands[q.zone].color)
     r.append(found?picture(crop,'star'):medallion(routes[q.zone][0]),copy(found?title:q.name,islands[q.zone].name),routeButton(q))
     card.append(r)
     card.append(el('p',found?'am-storylet':'am-clue',detail))
     if(found)card.append(el('span','am-note',reward))
     body.append(card)
   }
 }
 function collection(){
   const crops=farmSeeds(farm),n=crops.filter(c=>c.harvested>0).length
   const filter=el('div','am-filter')
   for(const [id,label] of [['all','All '+crops.length],['unpicked','Unpicked '+(crops.length-n)]]){
     const b=button(label,()=>{seedFilter=id;render()})
     b.setAttribute('aria-pressed',String(id===seedFilter))
     filter.append(b)
   }
   const prize=el('section','am-hero')
   prize.append(el('div','am-label',n+' / '+crops.length+' varieties picked'),
     el('p','',n===crops.length?'Master grower · A rare seed arrives each dawn.':'Earn crystals every six varieties. Pick all '+crops.length+' to get a rare seed each dawn.'),
     meter(n,crops.length))
   body.append(prize,filter)
   for(const {id,harvested,source,unlocked} of crops){
     if(seedFilter==='unpicked'&&harvested)continue
     const q=pointsById.get(source),c=farmCrops[id],r=el('div','am-row')
     const info=copy(c.name,farmItems[c.seed].detail)
     info.append(el('span','am-note am-gold',unlocked?'Picked '+harvested+' · '+(q?.name||''):'Unlock at '+q?.name))
     r.append(picture(id,'seed'),info)
     if(q)r.append(routeButton(q))
     body.append(r)
   }
 }
 function recipes(){
   body.append(el('p','am-note','Open a recipe to find its ingredients. Walk to Clove to cook or Flint to craft.'))
   for(const [key,item] of Object.entries(farmItems)){
     if(!item.cost)continue
     const shop=pointsById.get(item.kind==='Kitchen'?'clove':'flint')
     const recipe=el('details','am-recipe'),summary=el('summary')
     recipe.dataset.key=key
     const missing=Object.entries(item.cost).filter(([id,n])=>(farm.bag[id]||0)<n)
     const info=copy(item.name,missing.length?missing.map(([id])=>farmItems[id].name).join(' · '):'Ready at '+shop.name)
     if(!missing.length)info.classList.add('am-ready')
     summary.append(picture(key,itemIcons[item.kind]),info,icon('arrow'))
     recipe.append(summary)
     for(const [id,n] of Object.entries(item.cost)){
       const have=farm.bag[id]||0,target=have<n?farmSource(farm,id):null
       const q=pointsById.get(target?.id)
       const r=el('div','am-row')
       r.append(picture(id,itemIcons[farmItems[id].kind]),copy(farmItems[id].name+' · '+have+' / '+n,target?.detail))
       if(q)r.append(routeButton(q))
       else if(have>=n)r.append(icon('check'))
       recipe.append(r)
     }
     recipe.append(row(shop,item.detail))
     body.append(recipe)
   }
 }
 function skills(){
   const grid=el('div','am-grid')
   for(const [name,xp] of Object.entries(farm.skills)){
     const level=farmLevel(xp),card=el('div','am-card')
     const info=copy(name+' · Level '+level,level>=6?'Mastered':xp%10+' / 10 XP to next level')
     const progress=el('progress')
     progress.max=10
     progress.value=level>=6?10:xp%10
     progress.setAttribute('aria-label',name+' experience')
     info.append(progress,el('span','am-note',perks[name]))
     card.append(medallion(skillIcons[name]),info)
     grid.append(card)
   }
   body.append(group('Field skills'),grid,group('Neighbors'),el('p','am-note','Chat each day and bring a favorite gift. At four hearts, friends offer lower shop prices.'))
   for(const q of villagers){
     const r=row(q,islands[q.zone].name)
     r.children[1].append(hearts(farm.bonds[q.id]))
     body.append(r)
   }
 }
 function help(){
   body.append(group(releaseTitle),copy('At the pier','Use Free Sail to launch a skiff. In Lumina Harbor, open Journey to visit the new districts.'),group('First morning'))
   for(const [id,title,info] of [
     ['mira','Meet Mira','Ask for the spare key. Rest here to start a new day.'],
     ['bed0','Plant your first turnip','Tap an empty bed, pick a seed and tap Next day. Tap the ripe turnip to pick it.'],
     ['well','Tend the garden','Water dry plots or pick ripe crops together. Rain and snow help too.'],
     ['pipkin','Keep a turnip for Pipkin','Buy seeds with crystals. If you run out of turnip seeds, Pipkin has a spare.'],
     ['basket','Ship the extras','The crate pays crystals for your catch, crops and cooking. Keep ingredients for requests.'],
     ['dock_'+zone,'Explore by boat','Pick a shore at the pier. Find a relic on each island and open the album to see your discoveries.'],
     ['expedition','Wilds & caves','Combat is optional. Use Home after five seconds out of combat, or take the harbor gate in Dawnwell. Leave the duel court first.']
   ]){
     const q=pointsById.get(id)
     if(q)body.append(row(q,info,title))
   }
   body.append(group('Controls'))
   for(const [key,info] of [
     ['WASD · Arrows','Walk. Hold Shift to sprint or use the touch stick.'],
     ['E · Tap','Interact nearby. Tap a person or plot to approach. Right-click the ground to walk.'],
     ['J · M','Quests and atlas. Pin a destination or walk to it.'],
     ['I · K · H','Bag, skills and guide.'],
     ['Tab · Shift + Tab','Cycle nearby enemies in combat. Press T or use the toggle to turn automatic attacks off or on.'],
     ['Esc','Close this panel.']
   ])body.append(copy(key,info))
   if(legacy||logout){
     const links=el('div','am-tools')
     if(legacy)for(const [id,label] of [['quest','Adventure journal'],['pack','Combat pack'],['class','Hero class']])
       links.append(button(label,()=>{close();legacy(id)},'book','am-pin'))
     if(logout)links.append(button(offline?'Restart solo':'Sign out',()=>{
       if(!offline)close()
       logout()
     },'close','am-pin'))
     body.append(group('Traveler options'),links)
   }
 }
 function travel(action,item=''){
   const id=visit.id
   close()
   send(id,action,item)
 }
 function voyage(){
   calendar.replaceChildren(icon('ship'),'From '+islands[visit.zone].name)
   title.textContent='Choose a shore'
   harborRoute()
   for(const [id,island] of Object.entries(islands)){
     if(id===visit.zone||island.raid)continue
     const b=button('',()=>travel('sail',id),null,'am-card am-ferry')
     b.style.setProperty('--tone',island.color)
     b.setAttribute('aria-label','Set sail for '+island.name)
     if(id===destination)b.classList.add('am-story')
     b.append(medallion(id===destination?'pin':routes[id][0]),copy(island.name,id===destination?'Your pinned destination':routes[id][1]),icon('arrow'))
     body.append(b)
   }
 }
 // Every purchase, sale or delivery sends exactly one option returned by the
 // realm. Repeated taps never increment inventory or change prices locally.
 function intent(q,choice,css='am-card am-choice'){
   const {action,item,disabled}=choice
   const b=button('',()=>{
     const now=performance.now()
     if(now-sentAt<(action==='rest'?400:115)||visit!==q)return
     sentAt=now
     send(q.id,action,item)
   },null,css)
   b.dataset.intent=action+'|'+item
   b.disabled=!!disabled
   return b
 }
 function seedRow(q,choice,bulk){
   const {item}=choice,card=el('div','am-market')
   const plant=farmItems[item]
   card.append(picture(item,'seed'),copy(plant.name.replace(/ seed$/,''),plant.detail+' · '+(farm.bag[item]||0)+' held'))
   for(const sale of [choice,bulk]){
     if(!sale)continue
     const b=intent(q,sale,'am-price')
     const n=sale===choice?1:5
     const amount=el('span','',sale.price||'Free')
     if(sale.price)amount.append(icon('crystal'))
     b.append(el('span','','Buy '+n),amount)
     b.setAttribute('aria-label','Buy '+n+' × '+plant.name+' for '+sale.price+' crystals')
     card.append(b)
   }
   return card
 }
 function marketFilter(){
   const choices=el('div','am-filter')
   for(const [id,label] of [['all','All seeds'],['season',farmSeason(farm)],['rare','Rare']]){
     const b=button(label,()=>{shopFilter=id;render()})
     b.setAttribute('aria-pressed',String(id===shopFilter))
     choices.append(b)
   }
   body.append(choices)
 }
 function albumLink(target,label,symbol){
   return button(label,()=>{
     visit=null
     page='album'
     albumPage=target
     seedFilter='all'
     render()
   },symbol,'am-pin am-more')
 }
 function renderVisit(){
   const q=visit
   if(q.kind==='ferry')return voyage()
   if(q.kind==='expedition'||q.kind==='retreat'){
     const out=q.kind==='expedition'
     body.append(el('p','am-storylet',out?'Hostile creatures patrol the wilds and caves. The entire island story is peaceful. To return, use Home outside combat or follow the harbor gate in Dawnwell.':'Take the path back to your farm in Honeybell Harbor.'),
       button(out?'Enter the wilds':'Return to Honeybell',()=>travel(q.kind),out?'sig-edge':'home','am-go'))
     return
   }
   const relic=q.id.startsWith('relic_')&&farmCollection(farm).find(r=>r.id===q.id)
   if(relic){
     calendar.replaceChildren(icon('star'),islands[q.zone].name)
     const note=el('article','am-letter')
     note.append(el('span','am-label','Nell’s notes'),el('p','am-storylet',relic.detail))
     if(relic.found){
       const prize=el('div','am-row')
       prize.append(picture(relic.crop,'seed'),copy(farmCrops[relic.crop].name,'Seeds unlocked · Restock at Pipkin’s'))
       note.append(prize)
     }
     body.append(note)
   }else quote.textContent=farmTalk(farm,q.id)||''
   const actions=farmActions(farm,q.id)
   let shown=actions
   if(q.kind==='friend'){
     calendar.replaceChildren(place(q)[1])
     title.append(hearts(farm.bonds[q.id]))
     const shops=['buy','bundle','equip'],requests=['request','order','festival']
     const lists={chat:[],shop:[],recipes:[],orders:[]}
     for(const option of actions){
       const a=option.action
       lists[shops.includes(a)?'shop':a==='craft'?'recipes':requests.includes(a)?'orders':'chat'].push(option)
     }
     const sets=[['chat','Chat'],['shop','Shop'],['recipes',q.id==='flint'?'Forge':'Cook'],['orders','Requests']].filter(([id])=>lists[id].length)
     if(!lists[section]?.length){
       const story=lists.chat.some(a=>a.action==='story'&&!a.disabled)
       section=story||q.id==='mira'?'chat':q.id==='lark'&&lists.orders.length?'orders':lists.shop.length?'shop':lists.recipes.length?'recipes':'chat'
     }
     choose(sets,section,id=>{section=id})
     shown=lists[section]
   }
   const market=q.id==='pipkin'&&section==='shop'
   if(market){
     const field=beds.find((_,i)=>!farm.plots[i].crop)||beds[0]
     const plant=button('Plant',()=>walk(field),'seed','am-go am-plant')
     quote.textContent='Buy five for four. Pick six varieties to earn crystals.'
     shortcut.append(plant)
     marketFilter()
     if(shopFilter!=='all'){
       const rare=new Set(farmCollection(farm).map(r=>r.crop))
       shown=shown.filter(a=>{
         const key=a.item.replace(/Seed$/,'')
         if(shopFilter==='rare')return rare.has(key)
         return farmCrops[key]?.season===Math.floor((farm.day-1)/7)%4
       })
       if(!shown.length)body.append(copy('No rare seeds yet','Find an island relic to unlock a new variety.'))
     }
   }
   const list=el('div','am-grid')
   for(const choice of shown){
     const {action,item,label,detail,disabled}=choice
     if(action==='bundle')continue
     if(action==='buy'&&farmItems[item]?.kind==='Seed'){
       list.append(seedRow(q,choice,shown.find(a=>a.action==='bundle'&&a.item===item)))
       continue
     }
     const b=intent(q,choice)
     const key=action==='sell'?item.split('_')[0]:item
     const medal=picture(key,itemIcons[farmItems[key]?.kind]||actionIcons[action]||'star')
     if(['story','discover','festival'].includes(action)&&!disabled)b.classList.add('am-story')
     b.append(medal,copy(label,detail))
     if(action==='buy'&&farm.bag[item])b.append(el('span','am-qty','×'+farm.bag[item]))
     if(!disabled)b.append(icon('arrow'))
     list.append(b)
   }
   body.append(list)
   if(relic||market&&shopFilter==='rare')body.append(albumLink('lore','See all relics','star'))
   if(q.id==='clove'||q.id==='flint')body.append(albumLink('recipes','Find ingredients','chef'))
   if(market)body.append(albumLink('seeds','See crop collection','sig-sprout'))
 }
 return {open,journal,close,active:()=>!dock.hidden,refresh,inform}
}
