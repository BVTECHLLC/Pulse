// The almanac reflects authoritative farm snapshots. A visit sends only the
// chosen intent. Incoming state never supplies markup, URLs or event handlers.
import {islands,islandPoints,buildings,villagers,beds} from './archipelago.js'
import {farmActions,farmTalk,farmItems,farmCrops,farmGoal,farmJournal,farmSeason,farmWeather,farmLevel,farmBonus} from './hearth.js'

const pages={
 quest:['Quests','The island journal','journal'],
 map:['Atlas','Island atlas','compass'],
 pack:['Bag','Harvest satchel','bag'],
 skills:['Skills','Skills & friends','sig-bloom'],
 help:['Guide','Field guide','book']
}
const routes={
 harbor:['home','Your garden, shops and the town pier'],
 bloom:['sig-sprout','Apple trees, wild honey and Rosie’s mill'],
 shoal:['shell','Tide pools, deep sea fishing and Pearl’s lighthouse'],
 mist:['moon','Moonstone, forest mushrooms and Ivo’s tower']
}
const paths={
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
 Cooking:'Each level adds 3 shells to every dish you ship.',
 Crafting:'Each level adds 3 shells to every artisan shipment.'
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
 if(!crop)return p.tilled?'Ready for seeds':'Needs tilling'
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
 ferry:['ship','Sail to another island'],garden:['seed','Your garden'],retreat:['home','Back to the farm']
}
const place=q=>locations[q.id]||locations[q.kind]||['pin',q.verb]
const actionIcons={
 story:'journal',request:'talk',order:'bell',talk:'talk',gift:'heart',rest:'moon',buy:'shop',equip:'sig-edge',
 craft:'gem',sell:'shell',cast:'fish',gather:'grow',waterAll:'water',till:'seed',sow:'seed',water:'water',harvest:'fruit'
}

// The chart uses the same metres as the 3D world. Numbered destinations also
// have keyboard-accessible entries, including individual beds at map scale.
function chart(zone,sites){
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
   map.append(dot)
 })
 return map
}

export function createAlmanac({send,track,go,toast,logout,legacy,offline}){
 let farm,zone='harbor',page='quest',visit=null,shownZone='harbor',destination='',messageTimer
 let snapshot='',sentAt=-Infinity
 const dialog=el('dialog','am'),head=el('div','am-head'),title=el('h2'),calendar=el('div','am-day')
 const purse=el('span','am-purse'),nav=el('nav','am-pages'),body=el('div','am-body'),message=el('div','am-message')
 const date=el('div'),dismiss=button('',close,'close','am-dismiss')
 title.id='farmTitle'
 title.tabIndex=-1
 dialog.setAttribute('aria-labelledby',title.id)
 dismiss.setAttribute('aria-label','Close and return to the world')
 nav.setAttribute('aria-label','Journal sections')
 message.setAttribute('role','status')
 date.append(calendar,title)
 head.append(date,purse,dismiss)
 dialog.append(head,nav,body,message)
 document.body.append(dialog)
 for(const [id,[label,,symbol]] of Object.entries(pages)){
   const tab=button(label,()=>journal(id),symbol)
   tab.dataset.page=id
   nav.append(tab)
 }
 function close(){
   if(dialog.open)dialog.close()
   visit=null
   clearTimeout(messageTimer)
   message.textContent=''
 }
 function inform(msg){
   if(!dialog.open||!msg)return
   message.textContent=typeof msg==='string'?msg:msg.msg||''
   clearTimeout(messageTimer)
   messageTimer=setTimeout(()=>message.textContent='',4700)
 }
 dialog.oncancel=e=>{e.preventDefault();close()}
 dialog.onclick=e=>{
   if(e.target!==dialog)return
   const rect=dialog.getBoundingClientRect()
   if(e.clientX<rect.left||e.clientY<rect.top||e.clientX>rect.right||e.clientY>rect.bottom)close()
 }
 dialog.onkeydown=e=>{
   if(e.altKey||e.metaKey||e.ctrlKey)return
   e.stopPropagation()
   if(e.code==='Escape'){e.preventDefault();close();return}
   const tab={KeyJ:'quest',KeyM:'map',KeyI:'pack',KeyK:'skills',KeyH:'help'}[e.code]
   if(tab&&!e.repeat)journal(tab)
   if(e.repeat&&(e.code==='Enter'||e.code==='Space'))e.preventDefault()
 }
 function refresh(next,where=zone){
   if(zone!==where&&dialog.open)close()
   zone=where
   farm=next
   if(!dialog.open)return
   if(!farm)return close()
   if(snapshot!==JSON.stringify(farm))render(true)
 }
 function open(q){
   if(!farm||!q)return
   visit=q
   destination=''
   render()
 }
 function journal(tab='quest'){
   if(!farm){toast?.('The farm is still loading.');return}
   visit=null
   page=Object.hasOwn(pages,tab)?tab:'quest'
   shownZone=islands[zone]?zone:'harbor'
   render()
 }
 function render(keep=false){
   const oldFocus=document.activeElement,oldTop=body.scrollTop,oldKey=oldFocus?.dataset?.intent
   snapshot=JSON.stringify(farm)
   dialog.classList.toggle('am-visit',!!visit)
   calendar.replaceChildren(icon(['Rain','Snow'].includes(farmWeather(farm))?'rain':'sun'),
      farmSeason(farm)+' · Day '+farm.day+' · '+farmWeather(farm))
   title.textContent=visit?visit.name:pages[page][1]
   purse.replaceChildren(icon('shell'),String(farm.coins))
   purse.setAttribute('aria-label',farm.coins+' shells')
   purse.title=farm.coins+' shells'
   nav.hidden=!!visit
   for(const tab of nav.children)tab.setAttribute('aria-pressed',String(tab.dataset.page===page))
   body.replaceChildren()
   if(visit)renderVisit()
   else ({quest:quests,map:atlas,pack:bag,skills,help})[page]()
   if(!dialog.open)dialog.showModal()
   if(keep){
     body.scrollTop=oldTop
     if(dialog.contains(oldFocus))return
     const match=[...body.querySelectorAll('button:not(:disabled)')].find(b=>oldKey&&b.dataset.intent===oldKey)
     if(match){match.focus({preventScroll:true});return}
     // A one-off purchase or delivery can remove its own control. Avoid
     // moving keyboard focus to a new purchase or to “Rest” underneath it.
     if(visit?.kind!=='garden'){title.focus({preventScroll:true});return}
   }else{
     body.scrollTop=0
     message.textContent=''
   }
   if(visit)(body.querySelector('button:not(:disabled)')||dismiss).focus({preventScroll:true})
   else title.focus({preventScroll:true})
 }
 function routeButton(q,walk=true){
   const overseas=q.zone!==zone
   const label=walk?(overseas?'Go to ferry':'Walk there'):'Pin'
   const b=button(label,()=>{
     close()
     if(walk)go(q.id)
     else track(q.id)
   },walk?(overseas?'ship':'arrow'):'pin',walk?'am-go':'am-pin')
   b.setAttribute('aria-label',label+' · '+q.name+' · '+islands[q.zone].name)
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
   const target=pointsById.get(goal.id)
   hero.append(el('div','am-label','Story · '+chapters.filter(q=>q.done).length+' / '+chapters.length+' chapters'),
     el('strong','',goal.title),el('p','',goal.detail))
   const meter=el('div','am-meter')
   for(const chapter of chapters)meter.append(el('i',chapter.done?'am-done':chapter.active?'am-now':''))
   hero.append(meter)
   if(target&&!goal.done)hero.append(row(target,islands[target.zone].name))
   body.append(hero)
   const reset=button('Follow story',()=>{close();track(null)},'compass','am-pin')
   const tools=el('div','am-tools')
   tools.append(el('span','am-note','Pin a stop on your minimap or walk there now.'),reset)
   body.append(tools)
   for(const [cat,label] of [['Daily','Daily order'],['Request','Neighbor requests']]){
     const tasks=all.filter(q=>q.category===cat&&!q.done)
     if(!tasks.length||tasks.some(q=>q.active))continue
     body.append(group(label))
     for(const task of tasks){
       const q=pointsById.get(task.id)
       if(!q)continue
       body.append(row(q,task.detail,task.title))
     }
   }
   const finished=all.filter(q=>q.done)
   if(finished.length){
     const history=el('details','am-history')
     history.append(el('summary','',finished.length+' completed'))
     for(const q of finished)history.append(copy(q.title,q.detail))
     body.append(history)
   }
 }


 function atlas(){
   const tabs=el('div','am-islands')
   for(const [id,island] of Object.entries(islands)){
     const b=button(island.name,()=>{
       shownZone=id
       render()
       body.querySelector('.am-islands [aria-pressed=true]').focus({preventScroll:true})
     },routes[id][0])
     b.style.setProperty('--tone',island.color)
     b.setAttribute('aria-pressed',String(id===shownZone))
     tabs.append(b)
   }
   const sites=islandPoints.filter(q=>q.zone===shownZone&&q.kind!=='garden')
   const itinerary=el('div','am-itinerary'),legend=el('div','am-legend'),coast=el('div','am-coast')
   const here=shownZone===zone
   coast.append(chart(shownZone,sites),el('div','am-label',here?'Current island':'Across the bay'),
     el('div','am-note',here?'North is up. Numbers match the stops.':'Walk to the ferry and sail to '+islands[shownZone].name+'.'))
   sites.forEach((q,i)=>{
     const r=row(q,place(q)[1])
     r.firstChild.replaceWith(el('span','am-number',i+1))
     legend.append(r)
   })
   itinerary.append(coast,legend)
   body.append(tabs,itinerary)
   if(shownZone==='harbor')garden()
 }
 function garden(){
   const list=el('div','am-grid')
   for(const q of beds){
     const b=button('',()=>{close();go(q.id)},'seed','am-card')
     b.append(copy(q.name,plotNote(farm,q)+(zone==='harbor'?'':' · Via ferry')),icon('arrow'))
     b.setAttribute('aria-label','Walk to '+q.name+' · '+plotNote(farm,q))
     list.append(b)
   }
   body.append(group('Garden · Select a plot to walk there'),list)
 }
 function bag(){
   body.append(row(pointsById.get('basket'),'Ship produce, fish and dishes for shells.'))
   for(const kind of Object.keys(itemIcons)){
     const items=Object.entries(farm.bag).filter(([id,count])=>count>0&&farmItems[id]?.kind===kind)
     if(!items.length)continue
     const list=el('div','am-grid')
     for(const [id,n] of items){
       const item=farmItems[id],card=el('div','am-card')
       const medal=medallion(itemIcons[kind])
       const crop=farmCrops[id]||Object.values(farmCrops).find(c=>c.seed===id)
       if(crop)medal.style.color=crop.color
       card.append(medal,copy(item.name+(id===farm.weapon?' · Equipped':''),item.detail),el('b','am-qty','×'+n))
       list.append(card)
     }
     body.append(group(kind),list)
   }
   if(!Object.keys(farm.bag).length)body.append(row(pointsById.get('pipkin'),'Ask for a turnip seed to get started.'))
   if(farmBonus(farm))body.append(row(pointsById.get('flint'),'Switch weapons · Current bonus +'+farmBonus(farm)+' monster damage'))
   garden()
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
   body.append(group('First morning'))
   for(const [id,title,info] of [
     ['mira','Meet Mira','Ask for the spare key. Rest here whenever you want to start a new day.'],
     ['bed0','Plant your first turnip','Till an empty bed, sow a pearl turnip and water it. Rest with Mira, then return to harvest.'],
     ['well','Water all plots','Water the garden at once from the old well. Rain and snow help too.'],
     ['pipkin','Keep a turnip for Pipkin','Neighbors trade shells for seeds. If you run out of turnip seeds, Pipkin has a spare.'],
     ['basket','Ship the extras','The crate pays shells for your catch, crops and cooking. Keep ingredients for requests.'],
     ['dock_'+zone,'Explore by boat','Use a pier to reach the other islands. The ferry runs both ways.'],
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
     ['Esc','Close this window.']
   ])body.append(copy(key,info))
   if(legacy||logout){
     const links=el('div','am-tools')
     if(legacy)for(const [id,label] of [['quest','Adventure journal'],['pack','Combat pack'],['class','Hero class']])
       links.append(button(label,()=>{close();legacy(id)},'book','am-pin'))
     if(logout)links.append(button(offline?'Restart solo':'Sign out',()=>{
       if(offline&&!confirm('Restart this solo game? Your current progress will be lost.'))return
       close();logout()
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
   if(!destination){
     body.append(el('p','am-quote','Where shall we take you? Pick a shore to plan your crossing.'))
     for(const [id,island] of Object.entries(islands)){
       if(id===visit.zone)continue
       const b=button('',()=>{destination=id;render()},null,'am-card am-ferry')
       b.style.setProperty('--tone',island.color)
       b.append(medallion(routes[id][0]),copy(island.name,routes[id][1]),icon('arrow'))
       body.append(b)
     }
   }else{
     body.append(el('p','am-quote','From '+islands[visit.zone].name+' to '+islands[destination].name+'. Take the ferry back at any time.'))
     body.append(button('Set sail for '+islands[destination].name,()=>travel('sail',destination),'ship','am-go'),
       button('Other destinations',()=>{destination='';render()},'compass','am-pin'))
   }
 }
 function renderVisit(){
   const q=visit
   if(q.kind==='ferry')return voyage()
   if(q.kind==='expedition'||q.kind==='retreat'){
     const out=q.kind==='expedition'
     body.append(el('p','am-quote',out?'Hostile creatures patrol the old wilds and caves. You can stay in Honeybell for the entire island story. To return, use Home out of combat or follow the harbor gate in Dawnwell.':'Take the path back to your peaceful farm in Honeybell Harbor.'),
       button(out?'Stay in Honeybell':'Stay here',close,'close','am-pin'),
       button(out?'Enter the wilds':'Return to Honeybell',()=>travel(q.kind),out?'sig-edge':'home','am-go'))
     return
   }
   const intro=el('div','am-intro'),speech=farmTalk(farm,q.id)
   const tag=el('div','am-label',q.kind==='garden'?plotNote(farm,q):place(q)[1])
   if(q.kind==='friend')tag.append(hearts(farm.bonds[q.id]))
   const label=el('div')
   label.append(tag)
   if(speech)label.append(el('p','am-quote',speech))
   intro.append(medallion(place(q)[0]),label)
   body.append(intro)
   const actions=farmActions(farm,q.id)
   const sets=[
     ['Conversation',new Set(['story','request','order','talk','gift','rest'])],
     ['Shop',new Set(['buy','equip'])],
     ['Recipes',new Set(['craft'])]
   ]
   const draw=(options,heading)=>{
     if(!options.length)return
     if(heading&&options.length!==actions.length)body.append(group(heading))
     const list=el('div',options.length>1?'am-grid':'am-stack')
     for(const {action,item,label,detail,disabled} of options){
       const b=button('',()=>{
         // The simulator may acknowledge synchronously. Send a single intent
         // per tap and leave inventory changes to its authoritative reply.
         if(performance.now()-sentAt<115)return
         sentAt=performance.now()
         send(q.id,action,item)
       },null,'am-card am-choice')
       b.dataset.intent=action+'|'+item
       b.disabled=!!disabled
       const medal=medallion(itemIcons[farmItems[item]?.kind]||actionIcons[action]||'star')
       const crop=farmCrops[item]||Object.values(farmCrops).find(c=>c.seed===item)
       if(crop)medal.style.color=crop.color
       if(action==='story'&&!disabled)b.classList.add('am-story')
       b.append(medal,copy(label,detail))
       if(action==='buy'&&farm.bag[item])b.append(el('span','am-qty','×'+farm.bag[item]))
       list.append(b)
     }
     body.append(list)
   }
   for(const [name,ids] of sets)draw(actions.filter(a=>ids.has(a.action)),name)
   draw(actions.filter(a=>!sets.some(([,ids])=>ids.has(a.action))))
   const goal=farmGoal(farm),next=pointsById.get(goal.id)
   if(!goal.done&&next&&goal.id!==q.id){
     body.append(group('Next in your story'),row(next,goal.detail,next.name))
   }
 }
 return {open,journal,close,active:()=>dialog.open,refresh,inform}
}
