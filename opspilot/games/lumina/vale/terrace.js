// The garden uses the same live 3D beds and the same authoritative farm as
// the village. Only one request is in flight, even when a finger taps a row.
import {beds} from './archipelago.js'
import {farmCrops,farmAct,farmWeather} from './hearth.js'
import {bedState,bedAt} from './fieldwork.js'
import {produceIcon} from './produce.js'
import {weatherArtwork} from './weather.js'

const ui=id=>document.getElementById(id)
const night=n=>n+' night'+(n===1?'':'s')
const caption=(id,value)=>{const node=ui(id);if(node.textContent!==value)node.textContent=value}
const choices=Object.entries(farmCrops)
const plotName=i=>'Plot '+(i+1)

export function createTerrace({camera,send,go,sound}){
 let open=false, farm=null, chosen='', selected=-1, sky='', recent='', busy=false
 let timer, timeout, noteTimer, lastAction=-Infinity, pending=[]
 const tray=ui('seedTray'), layer=ui('gardening'), strip=ui('seedsInBag')
 for(const b of document.querySelectorAll('[data-art]'))b.insertAdjacentHTML('afterbegin',produceIcon(b.dataset.art))
 const markers=beds.map((b,i)=>{
   const btn=document.createElement('button')
   btn.className='plotMarker'
   btn.innerHTML='<span></span>'
   btn.onclick=()=>tend(i)
   ui('bedButtons').append(btn)
   return btn
 })
 const packets=choices.map(([id,c])=>{
   const btn=document.createElement('button')
   btn.className='packet'
   btn.innerHTML=produceIcon(id)+'<b></b><span>'+id[0].toUpperCase()+id.slice(1)+'</span><small>'+night(c.days)+'</small>'
   btn.title=c.name+' · '+night(c.days)
   btn.onclick=()=>{
     chosen=chosen===id?'':id
     recent=''
     if(chosen&&selected!==-1&&bedState(farm.plots[selected])==='empty')tend(selected)
     else{sound('choose');draw()}
   }
   strip.append(btn)
   return btn
 })
 const restock=document.createElement('span')
 restock.textContent='Out of seeds? Pipkin has a free turnip seed.'
 strip.append(restock)
 strip.addEventListener('wheel',e=>{
   if(strip.scrollWidth<=strip.clientWidth||Math.abs(e.deltaX)>=Math.abs(e.deltaY))return
   e.preventDefault();strip.scrollLeft+=e.deltaY
 },{passive:false})
 function framing(){
   if(open)camera().garden(true,ui('exitGarden').getBoundingClientRect().bottom+9,innerHeight-tray.getBoundingClientRect().top+8)
 }
 window.addEventListener('resize',framing)
 if(typeof ResizeObserver!=='undefined')new ResizeObserver(framing).observe(tray)
 function summary(){
   const counts={ripe:0,dry:0,empty:0,growing:0}
   for(const p of farm.plots)counts[bedState(p)]++
   ui('pickGarden').disabled=!counts.ripe
   ui('waterGarden').disabled=!counts.dry
   ui('growGarden').disabled=busy||pending.length>0
   const planted=beds.length-counts.empty
   const p=farm.plots[selected],c=p&&farmCrops[p.crop]
   const word=chosen?farmCrops[chosen].name:''
   let title=word||'Choose a seed',tip='Then tap empty soil to plant & water.'
   if(!planted&&!chosen)tip='Tap a seed, then any empty plot.'
   if(word){tip='Tap empty plots to plant & water.';title=word+' · Plant'}
   if(counts.ripe){title=counts.ripe+' ready to pick';tip='Tap golden plants or pick them all.'}
   else if(counts.dry){title=counts.dry+' need water';tip='Water dry plots to grow overnight.'}
   else if(planted&&!word){title=planted+' of 12 growing';tip='Next day grows all watered plants.'}
   if(!counts.empty&&!counts.ripe&&!counts.dry){title='All plots watered';tip='Next day grows your crops.'}
   if(p&&!c){title=plotName(selected)+' · Pick a seed';tip='Plant & water with one tap.'}
   if(c){title=c.name+' · '+night(c.days-p.age);tip=p.water?'Watered. Advance a day to grow.':'Water this plot to grow overnight.'}
   if(recent)title=recent
   caption('gardenTitle',title)
   caption('gardenTip',tip)
 }
 function explain(message){
   clearTimeout(noteTimer)
   recent=message
   summary()
   noteTimer=setTimeout(()=>{recent='';if(open)summary()},2000)
 }
 function draw(){
   if(!open)return
   const previews=structuredClone(farm)
   for(const task of pending)farmAct(previews,...task)
   if(chosen&&!previews.bag[farmCrops[chosen].seed])chosen=''
   let count=0
   choices.forEach(([id,c],i)=>{
     const b=packets[i],qty=previews.bag[c.seed]||0
     b.hidden=!qty
     if(!qty)return
     count++
     b.querySelector('b').textContent=qty
     b.setAttribute('aria-pressed',String(id===chosen))
     b.setAttribute('aria-label',c.name+' · '+qty+(qty===1?' seed · ':' seeds · ')+night(c.days))
     b.classList.toggle('peak',c.season===Math.floor((farm.day-1)/7)%4)
   })
   restock.hidden=count!==0
   markers.forEach((b,i)=>{
     const p=farm.plots[i],c=farmCrops[p.crop],state=bedState(p)
     const saving=pending.some(t=>t[0]===beds[i].id)
     const action=saving?'Saving':state==='empty'?chosen?'Plant '+farmCrops[chosen].name:'Choose seed':
       state==='growing'?c.name+' · '+night(c.days-p.age)+' left':(state==='ripe'?'Pick ':'Water ')+c.name
     b.dataset.state=saving?'pending':state
     b.firstElementChild.textContent=saving?'…':({empty:'+',ripe:'✦',dry:'↓',growing:'✓'})[state]
     b.classList.toggle('selected',selected===i)
     b.title=plotName(i)+' · '+action
     b.setAttribute('aria-label',b.title)
     b.setAttribute('aria-pressed',String(selected===i))
   })
   summary()
 }
 function clear(){
   clearTimeout(timer);clearTimeout(timeout);clearTimeout(noteTimer)
   pending=[];busy=false;recent=''
 }
 function close(){
   if(!open)return
   open=false;clear()
   layer.hidden=true
   document.body.classList.remove('tending')
   camera().garden(false)
 }
 function dispatch(){
   if(!open||busy||!pending.length)return
   const delay=155-(performance.now()-lastAction)
   if(delay>0){clearTimeout(timer);timer=setTimeout(dispatch,delay);return}
   busy=true
   lastAction=performance.now()
   timeout=setTimeout(()=>{
     clear();draw();explain('Check your garden and try again.')
   },4200)
   send(...pending[0])
 }
 function enqueue(point,action,item=''){
   const projected=structuredClone(farm)
   for(const task of pending)farmAct(projected,...task)
   if(!farmAct(projected,point,action,item).ok)return
   selected=-1;recent=''
   pending.push([point,action,item])
   draw()
   dispatch()
 }
 function tend(i){
   if(!open||i<0||!beds[i]||pending.some(t=>t[0]===beds[i].id||t[1]==='rest'))return
   const p=farm.plots[i],state=bedState(p),id=beds[i].id
   if(state==='ripe')return enqueue(id,'harvest',p.crop)
   if(state==='dry')return enqueue(id,'water',p.crop)
   if(!p.crop&&chosen)return enqueue(id,'plant',chosen)
   recent='';selected=selected===i?-1:i
   draw()
 }
 function begin(bed){
   if(!farm)return
   clear();chosen='';selected=-1
   open=true;layer.hidden=false
   document.body.classList.add('tending')
   draw();framing()
   strip.scrollLeft=0
   if(bed)tend(beds.findIndex(b=>b.id===bed.id))
 }
 function refresh(f){
   const before=farm
   farm=f
   const weather=farmWeather(f)
   if(sky!==weather){sky=weather;ui('skyIcon').innerHTML=weatherArtwork[weather]||''}
   if(!open)return
   if(busy){
     clearTimeout(timeout)
     const [,action,item]=pending.shift()
     busy=false
     for(let i=0;i<beds.length;i++){
       const a=before.plots[i],b=farm.plots[i]
       if(a.crop!==b.crop||a.water!==b.water&&b.water)camera().gardenEffect(beds[i],!b.crop?'harvest':!a.crop?'plant':'water')
     }
     sound(({plant:'seed',harvest:'pick',collectAll:'pick',water:'water',waterAll:'water',rest:'day'})[action])
     if(action==='rest'){chosen='';explain('Good morning · Day '+f.day)}
     if(action==='harvest')explain('+'+((f.bag[item]||0)-(before.bag[item]||0))+' '+farmCrops[item].name)
     if(action==='collectAll')explain('Picked '+before.plots.filter(p=>bedState(p)==='ripe').length+' plots')
     if(action==='waterAll')explain('Garden watered')
     if((action==='collectAll'||action==='harvest')&&f.coins>before.coins)
       explain('Album · +'+(f.coins-before.coins)+' crystals')
   }
   draw();dispatch()
 }
 function locate(){
   markers.forEach((b,i)=>{
     const q=beds[i],pt=camera().project(q.x,.12,q.y)
     b.hidden=!pt
     if(pt){
       const pos='translate('+Math.round(pt[0])+'px,'+Math.round(pt[1])+'px) translate(-50%,-50%)'
       if(b.style.transform!==pos)b.style.transform=pos
     }
   })
 }
 function touch(x,y){
   const i=bedAt(camera().groundPick(x,y))
   if(i!==-1)tend(i)
   else{selected=-1;chosen='';recent='';draw()}
 }
 function inform(msg){
   if(msg.kind==='harvest')return
   if(busy){clear();draw()}
   explain(msg.msg)
 }
 ui('waterGarden').onclick=()=>enqueue('well','waterAll')
 ui('pickGarden').onclick=()=>enqueue('well','collectAll')
 ui('growGarden').onclick=()=>enqueue('mira','rest',String(farm.day))
 ui('exitGarden').onclick=close
 ui('moreSeeds').onclick=()=>{close();go('pipkin')}
 return {active:()=>open,begin,close,refresh,locate,touch,inform}
}
