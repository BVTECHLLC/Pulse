import {districtUI} from './districtUI.js'
import {dist} from './frontier.js'
import {shores,sites,closest,distance,recipes,goods,emotes,catchList,lore} from './tides.js'
import {worldMaps as islands} from './archipelago.js'
export function trailUI(send,approach,offline){
 const root=document.createElement('aside'),toggle=document.createElement('button'),panel=document.createElement('div')
 const quick=document.createElement('button')
 root.id='trail';root.append(toggle,quick,panel);document.getElementById('hud').append(root)
 const district=districtUI(root,panel,send)
 panel.hidden=true
 let tab='Explore',last='',world,recipient,give,want
 const fire=(op,key,extra={})=>send({type:'tides',op,key,...extra})
 function draw(){
   if(!world||panel.hidden)return
   const {self:p,players,spent,offers=[],serverTime:now}=world
   const a=p.tasks?.tides||{bag:{'Star seed':2,'Sun seed':1},book:[]},b=a.bag,plot=a.plot
   const peers=players.filter(q=>p.id!==q.id&&distance(p,q)<6)
   const near=closest(p,spent),isle=islands[p.zone],dock=Math.hypot(p.x,p.y-25)<=3
   const ready=plot&&plot.at<=now,atPlot=plot&&p.zone===plot.zone&&distance(p,plot)<3
   const bite=p.bite&&now<p.bite+3200?(now>=p.bite?'Reel in!':'Wait for bite…'):'Cast line'
   const nearby=world.town?.items.filter(q=>q.owner===p.id&&dist(p,q)<3.4)
   const signature=JSON.stringify([tab,p.cat,p.tasks.camp,nearby,world.town&&p.y<12,tab==='Build'&&Math.floor(now/1000),p.id,p.zone,a,spent,offers,peers.map(q=>q.id),players.length,p.ride,p.skiff,dock,near?.id,bite,ready,atPlot])
   if(signature===last)return
   last=signature
   const scroll=panel.scrollTop
   panel.replaceChildren()
   function add(tag,label,host=panel){
     const node=document.createElement(tag);node.textContent=label;host.append(node);return node
   }
   const note=s=>add('p',s)
   function button(label,fn,host){
     const btn=add('button',label,host);btn.onclick=()=>{btn.blur();fn()};return btn
   }
   const bar=add('nav','')
   for(const name of (world.town?['Build','Hunt','Worlds','Crew']:['Explore','Forge','Worlds','Crew','Log']))button(name,()=>{tab=name;panel.scrollTop=0;draw()},bar).setAttribute('aria-pressed',String(name===tab))
   function go(q){panel.hidden=true;approach({x:q.x,y:q.y})}
   if(['Build','Hunt','Worlds'].includes(tab))district.draw(world,add,button,note,tab)
   else if(tab==='Explore'){
     if(!isle)note('Hunt for Obsidian here. Return to the islands to craft, ride or trade.')
     else if(p.skiff){
       add('strong',catchList[shores.indexOf(p.zone)]+' waters')
       note('Steer with movement controls. Stop over silver ripples for double catches. Reel within 3 seconds.')
       button(bite,()=>fire('fish')).disabled=bite.startsWith('Wait')
       button('Return to pier',()=>fire('boat'))
       note('Find shoals 14 west or 15 east of the pier, out to sea.')
     }else{
       button(p.ride?'Dismount':'Ride '+(a['Moon elk']?'moon elk':'stag'),()=>fire('ride'))
       button(dock?'Launch skiff':'Walk to pier',()=>dock?fire('boat'):go({x:0,y:25}))
       const bell=sites(p.zone).find(q=>q.type==='Bell')
       if(bell&&!a.bells?.includes(p.zone)){
         button(near===bell?'Ring the bell':'Find winter bell • '+(a.bells?.length||0)+'/6',()=>near===bell?fire('take',bell.id):go(bell)).className='bright'
         note('Ring all six to unlock the Moon elk. Travel between islands in Worlds.')
       }
       if(near&&near.type!=='Bell')button(({Cedar:'Chop cedar',Hart:'Hunt hart',Obsidian:'Mine Obsidian'})[near.type],()=>fire('take',near.id)).className='bright'
       add('strong','Find a resource')
       for(const type of ['Cedar','Hart','Obsidian']){
         const q=sites(p.zone).filter(q=>q.type===type&&!spent?.includes(q.id)).sort((u,v)=>distance(p,u)-distance(p,v))[0]
         if(q)button(type,()=>go(q))
       }
       note('Follow a trail, then reopen Trail to gather. Dismount to hunt. Sites recover in 45 seconds.')
       if(!plot){
         for(const k of ['Star seed','Sun seed'])if(b[k])button('Plant '+k+' ×'+b[k],()=>fire('grow',k))
       }else{
         note(plot.crop+' • '+islands[plot.zone].name+(ready?' • ripe':' • growing for 45s'))
         if(atPlot&&ready)button('Harvest',()=>fire('grow'))
         else if(plot.zone===p.zone&&!atPlot)button('Walk to plant',()=>go(plot))
       }
     }
   }else if(tab==='Forge'){
     note('Island forge • one weapon and one gem. Bonuses apply to monsters.')
     for(const [k,[cost,desc]] of Object.entries(recipes)){
       const owned=a[k],on=a.weapon===k||a.gem===k||owned&&k==='Moon elk'
       const btn=button((on?'✓ ':owned?'Equip ':'Make ')+k,()=>fire('forge',k))
       btn.disabled=!!on||!isle||!owned&&Object.entries(cost).some(([item,n])=>!(b[item]>=n))
       note(desc+(owned?'':' · '+Object.entries(cost).map(([item,n])=>item+' '+(b[item]||0)+'/'+n).join(' · ')))
     }
   }else if(tab==='Crew'){
     add('strong',players.length+' here • 16 per world')
     if(!offline)button('Switch traveler',()=>location.reload())
     for(const key of emotes)button(key,()=>fire('say',key))
     for(const o of offers)button(o.name+' • give '+o.want+' for '+o.give+'?',()=>fire('accept',o.id))
     if(!peers.length)note('Stand within 6 m of a friend on the same island to trade.')
     else{
       function pick(label,entries,current,set){
         const row=add('label',label),select=add('select','',row)
         for(const [id,name] of entries){const o=add('option',name,select);o.selected=id===current}
         select.onchange=()=>set(entries[select.selectedIndex][0])
         if(entries.length)select.onchange()
       }
       pick('With',peers.map(q=>[q.id,q.name]),recipient,v=>recipient=v)
       pick('Give',goods.filter(k=>b[k]).map(k=>[k,k]),give,v=>give=v)
       pick('Get',goods.map(k=>[k,k]),want,v=>want=v)
       button('Offer 1 for 1 • 30s',()=>fire('offer',give,{to:recipient,want}))
       button('Withdraw',()=>fire('cancel'))
     }
   }else{
     add('strong','The drowned bell • '+a.book.length+'/6')
     for(const [i,k] of catchList.entries()){
       add('b',islands[shores[i]].name+' · '+k)
       note(a.book.includes(k)?lore[i]:'Catch from a skiff to hear this note.')
     }
   }
   add('strong','Trail pack')
   note(goods.filter(k=>b[k]).map(k=>k+' ×'+b[k]).join(' · ')||'Empty')
   panel.scrollTop=scroll
 }
 toggle.onclick=()=>{panel.hidden=!panel.hidden;last='';toggle.blur();draw()}
 root.addEventListener('pointerdown',e=>e.stopPropagation())
 const update=w=>{
   if(world?.self.zone!==w.self.zone){tab=w.town?'Build':'Explore';panel.hidden=true}
   world=w
   district.update(w)
   document.body.classList.toggle('placing',!!w.town&&!panel.hidden&&tab==='Build')
   const p=w.self,q=closest(p,w.spent),dock=islands[p.zone]&&Math.hypot(p.x,p.y-25)<=3
   const reel=p.bite&&w.serverTime<p.bite+3200
   const label=p.skiff?(reel?(w.serverTime>=p.bite?'Reel in!':'Waiting…'):'Cast line'):
     dock?'Launch skiff':q?.type==='Hart'&&p.ride?'Dismount':({Bell:p.tasks.tides?.bells?.includes(p.zone)?null:'Ring bell',Hart:'Hunt',Cedar:'Chop',Obsidian:'Mine'})[q?.type]
   quick.hidden=!!w.town||!panel.hidden||!label
   quick.disabled=label==='Waiting…'
   if(label&&quick.textContent!==label)quick.textContent=label
   quick.onclick=()=>{quick.blur();fire(p.skiff?'fish':dock?'boat':label==='Dismount'?'ride':'take',q?.id)}
   const title=(panel.hidden?'✧ Trail':'× Close')+(w.offers?.length?' • '+w.offers.length:'')
   if(toggle.textContent!==title)toggle.textContent=title
   draw()
 }
 return Object.assign(update,{cycle:district.cycle,strike:district.strike})
}
