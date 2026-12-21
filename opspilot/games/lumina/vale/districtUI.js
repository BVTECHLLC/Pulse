import {districts,islands} from './archipelago.js'
import {meadowWorks,dist,parts,crops,arms,targets,risky} from './frontier.js'
export function districtUI(root,panel,send){
 const dispatch=(op,key,more={})=>send({type:'district',op,key,...more})
 const hot=document.createElement('div')
 hot.id='fieldActions';root.parentElement.append(hot)
 const label=document.createElement('span')
 const btn=(title,fn)=>{
   const b=document.createElement('button');b.textContent=title;b.onclick=()=>{b.blur();fn()};hot.append(b);return b
 }
 hot.append(label)
 let aim,focus,context,latest
 const cycle=()=>{if(!latest?.town)return
   const list=targets(latest.self,latest.town,latest.players).filter(q=>dist(latest.self,q)<=23)
   focus=list[(list.findIndex(q=>q.id===aim?.id)+1)%list.length]?.id
   update(latest)
 }
 const strike=()=>{if(aim)dispatch('hit',aim.id)}
 const next=btn('Next',cycle),attack=btn('Strike',strike),use=btn('',()=>dispatch(context))
 hot.hidden=true
 function update(w){
   latest=w;hot.hidden=!w.town
   document.body.classList.toggle('district',!!w.town)
   if(!w.town){focus=null;return}
   const p=w.self,m=w.town,a=p.tasks.camp,gun=a?.gun||'Knife'
   const all=targets(p,m,w.players).filter(q=>dist(p,q)<=23)
   aim=all.find(q=>q.id===focus)||all[0]
   const inReach=aim&&dist(p,aim)<=arms[gun][0]
   const seconds=Math.ceil((m.until-w.serverTime)/1000)
   const clock=m.until?' • '+Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0'):''
   const mode=risky(p)?'RAID':p.zone==='willow'?'SAFE':'SAFE PIER'
   label.textContent=mode+clock+' • '+p.hp+' HP • '+(a?.ammo??8)+' ammo'
   hot.classList.toggle('danger',risky(p))
   if(aim)next.textContent='↻ '+aim.kind+' '+aim.hp+' HP · '+Math.ceil(dist(p,aim))+'m'
   next.hidden=!aim
   attack.textContent=gun
   attack.disabled=!inReach
   context=m.items.some(q=>q.carcass&&dist(p,q)<=3.4)?'skin':m.items.some(q=>q.tree&&q.hp&&dist(p,q)<=3.4)?'chop':null
   use.hidden=!context;use.textContent=context==='skin'?'Skin':'Chop'
 }
 function draw(w,add,button,note,tab){
   const p=w.self,m=w.town,a=p.tasks.camp||{gun:'Knife',wood:18,ammo:8,scrap:0,meals:0},b=p.tasks.tides?.bag||{}
   const travel=id=>{panel.hidden=true;dispatch('travel',id,{consent:!!districts[id]?.raid})}
   if(tab==='Worlds'){
     if(p.zone==='harbor'){
       button(p.cat?'Return to traveler':'Become The Kittens',()=>dispatch('cat'))
       note('One hero keeps all skills and gear. Visit the east trail for PvE or Halo Court for duels.')
     }
     if(!m&&!islands[p.zone]){
       button('Return to Honeybell',()=>send({type:'farm',action:'home'}))
       note('Leave combat before returning to the islands. Your expedition position is saved.')
       return
     }
     if(p.skiff){button('Dock skiff',()=>send({type:'tides',op:'boat'}));return}
     if(risky(p)){note('Travel south across the turquoise line to leave.');return}
     add('strong','Winter routes • protected arrivals')
     if(p.zone!=='harbor')button('Honeybell Harbor',()=>travel('harbor'))
     if(p.zone!=='willow')button('Willowstead • safe',()=>travel('willow'))
     note('Willowstead protects homes. Hunt on the outer meadows, build a farm and craft weapons.')
     add('strong','PvP • open raids')
     note('Crossing the blue line risks your home, vault and half your carried scrap on defeat. Attacking a city starts a 15-minute siege. Cities rebuild, player homes stay damaged.')
     for(const [id,place] of Object.entries(districts))if(place.raid&&p.zone!==id)button('Enter '+place.name+' • PvP',()=>travel(id))
     add('strong','Expedition • PvE')
     button('Dawnwell & the Wilds',()=>travel('field'))
     add('strong','Winterwake • six lost bells')
     for(const [id,isle] of Object.entries(islands))if(p.zone!==id&&id!=='harbor')button((p.tasks.tides?.bells?.includes(id)?'✓ ':'')+isle.name,()=>travel(id))
     return
   }
   add('strong',a.wood+' timber · '+a.scrap+' scrap · '+a.ammo+' ammo')
   if(tab==='Build'){
     note('Face a free tile on the meadow. Place one piece per tile, optionally on a foundation. Build at least four steps north of the blue line, off the central road.')
     button('Raise cabin • 17 timber',()=>dispatch('cabin')).disabled=a.wood<17
     note('Stand in a clearing 18–52 m east or west of the main road. The south gate stays open.')
     for(const [k,[price]] of Object.entries(parts)){
       if(meadowWorks[k])continue
       button(k+' · '+price,()=>dispatch('build',k)).disabled=a.wood<price
     }
     if(p.zone==='willow'){
       add('strong','Glass moths · '+Object.keys(a.moths||{}).length+' / 4')
       note('Use each workshop to find its moth. Find all four for 10 timber and 2 Prisms. Reclaim timber if you want to move.')
       for(const [kind,plan] of Object.entries(meadowWorks)){
         const made=a.moths?.[kind]
         const hint=add('p',(made?'◆ ':'◇ ')+plan.moth+' · '+plan.cost+' → '+plan.yield)
         if(made)hint.style.color=plan.hue
         button('Build '+kind+' · '+plan.timber+' timber',()=>dispatch('build',kind)).disabled=a.wood<plan.timber
       }
     }
     const owned=m.items.filter(q=>q.owner===p.id)
     add('strong',owned.length+'/28 pieces • '+(a.harvest||0)+' harvests')
     note('Add planters for crops. Water once for faster growth and +2 scrap. Every fifth harvest earns a Prism. Approach your pieces to manage them.')
     for(const q of owned.filter(q=>dist(q,p)<=3.4)){
       add('b',q.kind+' • '+q.hp+'/'+q.max)
       const act=(text,op,extra)=>button(text,()=>dispatch(op,q.id,extra))
       const plan=meadowWorks[q.kind]
       if(plan){
         const wait=Math.ceil(((a.craftAt?.[q.kind]||0)-w.serverTime)/1000)
         act(wait>0?'Ready in '+wait+'s':plan.cost+' → '+plan.yield,'work').disabled=wait>0
       }
       if(q.kind==='Planter'){
         if(!q.crop)for(const [seed,[sec]] of Object.entries(crops))act(seed+' '+sec+'s','plant',{seed})
         else if(w.serverTime>=q.at)act('Pick '+q.crop,'pick')
         else{note(q.crop+' • '+Math.ceil((q.at-w.serverTime)/1000)+'s');if(!q.water)act('Water','water')}
       }
       if(q.kind==='Vault'){act('Store scrap','bank');if(q.stock)act('Take '+q.stock,'bank',{withdraw:true})}
       if(q.hp<q.max)act('Repair · 1','repair')
       if(!q.crop&&!q.stock)act('Reclaim','remove')
     }
   }else{
     note('Next cycles targets. Tap your weapon or hold F to strike. Find wildlife east and west of town. Skin fallen animals up close.')
     for(const [k,[r,damage,,delay,cost]] of Object.entries(arms)){
       const owned=cost||k==='Knife'||p.tasks.tides?.[k]
       const btn=button((a.gun===k?'✓ ':'')+k+' · '+r+'m',()=>dispatch('equip',k))
       btn.disabled=!owned
       btn.title=damage+' power • '+delay/1000+'s • '+cost+' ammo'
     }
     note('Craft swords and the scythe at the island Forge. Bombs cost 1, dynamite 2 and rockets 3 ammo. Explosives work in raid territory only.')
     button('6 ammo · 3 scrap',()=>dispatch('reload')).disabled=a.scrap<3
     button('Cook meat · 1 timber',()=>dispatch('cook')).disabled=!b.Meat||!a.wood
     button('Eat • '+a.meals,()=>dispatch('eat')).disabled=!a.meals
     note((b.Meat||0)+' meat · '+(b.Hide||0)+' hide · '+(a.kills||0)+' rivals defeated')
   }
 }
 return {draw,update,cycle,strike}
}
