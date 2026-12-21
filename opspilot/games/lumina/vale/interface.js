import {kinNames,kinButtons} from './kin.js'
import {CLASSES} from './classes.js'
import {HEROES,POWERS} from './luminaConfig.js'
const badges=['arc','bulwark','edge','bloom']
const icons=[['shower','storm','nova'],['call','wall','fort'],['twin','cut','shade'],['thorn','sprout','tide']]
const roleNames=['Storm magic','Heavy armor','Fast combos','Healing']
const guidance=[
 'Fight groups from a distance. Cast Starfall when enemies bunch together.',
 'New to combat? Start here. Draw enemies in, then use Sunwall to block damage.',
 'Focus on one foe. Use Twin Cut to build a combo, then spend it with Sever.',
 'Play with friends or alone. Attack to recover health, then cast Bloom to heal nearby allies.'
]
const id=s=>document.getElementById(s)
const text=(key,s)=>{if(id(key).textContent!==s)id(key).textContent=s}
function node(tag,label){
 const n=document.createElement(tag)
 if(label)n.textContent=label
 return n
}
function symbol(s){
 const ns='http://www.w3.org/2000/svg'
 const svg=document.createElementNS(ns,'svg'),use=document.createElementNS(ns,'use')
 use.setAttribute('href','#sig-'+s);svg.append(use);return svg
}
function paint(theme){document.documentElement.style.setProperty('--accent',theme.color)}
export function dress(avatar){
 const cls=CLASSES[avatar.job]
 paint(cls)
 kinButtons.forEach((button,i)=>id(button).setAttribute('aria-pressed',String(avatar.race===i)))
 text('chosen',avatar.race?kinNames[avatar.race]:HEROES[avatar.hero].name);text('chosenRole',cls.name+'   ·   '+cls.hp+' HP')
}
export function creator(avatar,onSelect){
 const jobs=id('jobs'),sig=id('signature'),info=id('skillInfo')
 const switchTab=classTab=>{
   id('classTab').setAttribute('aria-pressed',String(classTab))
   id('styleTab').setAttribute('aria-pressed',String(!classTab))
   id('looks').hidden=classTab;id('professions').hidden=!classTab
 }
 id('classTab').onclick=()=>switchTab(true)
 id('styleTab').onclick=()=>switchTab(false)
 function select(i){
   avatar.job=i;dress(avatar)
   const job=CLASSES[i]
   for(const [k,b] of [...jobs.children].entries())b.setAttribute('aria-pressed',String(k===i))
   sig.replaceChildren()
   text('classGuide',guidance[i])
   info.textContent=job.passive
   for(const [slot,power] of job.skills.entries()){
     const b=node('button')
     b.type='button'
     b.append(symbol(icons[i][slot]),node('span',power.name))
     const reveal=()=>{
       info.textContent=power.detail+'  ·  '+power.cooldown/1000+'s'
       for(const n of sig.children)n.classList.toggle('selected',n===b)
     }
     b.onclick=b.onfocus=b.onmouseenter=reveal
     sig.append(b)
   }
 }
 sig.onmouseleave=()=>{
   if(sig.contains(document.activeElement))return
   info.textContent=CLASSES[avatar.job].passive
   for(const n of sig.children)n.classList.remove('selected')
 }
 CLASSES.forEach((job,i)=>{
   const b=node('button'),icon=node('div'),copy=node('div')
   b.type='button';b.style.setProperty('--tone',job.color)
   icon.append(symbol(badges[i]));copy.append(node('strong',job.name),node('span',roleNames[i]))
   b.append(icon,copy)
   b.onclick=()=>{select(i);onSelect(i)}
   jobs.append(b)
 })
 select(avatar.job)
 return select
}

const actions=['skillA','skillB','ultimate']
const shortName=[['Starfall','Storm','Skybreak'],['Taunt','Sunwall','Citadel'],['Twin Cut','Sever','Echo'],['Spark','Bloom','Tide']]
export function combatUI(){
 const party=new Map()
 let current=-1,latest=null
 const root=document.getElementById('hud')
 // Display only confirmed, nearby health changes. Multiple simultaneous hits
 // on one actor appear as one total for that snapshot interval.
 function fly(q,delta,own,project,ground){
   const screen=project(q.x,ground(q.x,q.y,q.zone)+(q.boss?2.8:2.12),q.y)
   if(!screen||screen[0]<0||screen[0]>innerWidth||screen[1]<0||screen[1]>innerHeight)return
   const label=node('span',(delta>0?'+':'−')+Math.abs(delta))
   label.className='impact '+(delta>0?'restore':own?'received':'dealt')
   const side=(Number.isInteger(q.id)?q.id:q.id.charCodeAt(q.id.length-1))%2===0?1:-1
   label.style.left=screen[0]+(own?51:side*27)+'px';label.style.top=Math.max(137,screen[1])+'px'
   root.append(label)
   setTimeout(()=>label.remove(),810)
 }
 function impacts(before,next,project,ground){
   if(!before||before.self.zone!==next.self.zone||before.self.id!==next.self.id||next.serverTime-before.serverTime>450||document.hidden)return
   const p=next.self
   for(const [list,prev,foe] of [[next.enemies,before.enemies,true],[next.players,before.players,false]]){
     for(const q of list){
       if(Math.hypot(q.x-p.x,q.y-p.y)>12)continue
       const old=prev.find(o=>o.id===q.id)
       if(!old||q.hp===old.hp||q.level!==old.level||Math.hypot(q.x-old.x,q.y-old.y)>3)continue
       if(q.hp>old.hp&&(foe||!(q.mendUntil>next.serverTime)))continue
       fly(q,q.hp-old.hp,p.id===q.id,project,ground)
     }
   }
 }
 const tip=id('tooltip')
 for(const b of id('hotbar').querySelectorAll('button[data-action]')){
   function inspect(){
     if(!latest)return
     const p=latest.self,cls=CLASSES[p.job],slot=actions.indexOf(b.id)
     const a=cls.skills[slot]||({
       attack:{name:'Basic cast',detail:'T toggles auto-attack against monsters. Tab and Shift + Tab cycle targets. Hold F for manual attacks.',range:cls.range,cooldown:500},
       spell:{name:'Burst',detail:'Hit all nearby enemies.',range:7,cooldown:5000},
       heal:{name:'Healing tonic',detail:'Recover up to 60 HP. Visit Pip or Sella for more.',cooldown:2000},
       power:POWERS.find(q=>q.id===p.power),
       interact:{name:'Interact',detail:'Talk, gather, enter a gate or trade at a nearby stall.'},
       jump:{name:'Jump',detail:'Leap into the air. Move out of warning rings to dodge.'},
       wave:{name:'Wave',detail:'Greet the players around you.'}
     })[b.id]
     if(!a)return
     text('tipTitle',a.name)
     text('tipDetail',a.detail)
     text('tipRange',[slot===2?'100 charge':'',a.range||a.reach?(a.range||a.reach)+' m':'',a.cooldown?a.cooldown/1000+'s cooldown':''].filter(Boolean).join('   ·   '))
     tip.hidden=false
     const r=b.getBoundingClientRect()
     tip.style.left=Math.max(145,Math.min(innerWidth-145,r.left+r.width*.5))+'px'
     tip.style.bottom=innerHeight-r.top+14+'px'
   }
   b.onpointerenter=e=>{if(e.pointerType==='mouse')inspect()}
   b.onfocus=()=>{if(b.matches(':focus-visible'))inspect()}
   b.onpointerleave=b.onblur=b.onpointerdown=()=>{tip.hidden=true}
 }
 function group(list,self){
   const seen=new Set()
   for(const q of list){
     if(q.id===self.id||self.zone==='arena'||Math.hypot(self.x-q.x,self.y-q.y)>18||seen.size>=4)continue
     seen.add(q.id)
     if(!party.has(q.id)){
       const row=node('div'),name=node('span',q.name),bar=node('i'),health=node('b')
       row.append(symbol(badges[q.job]),name,health,bar)
       id('party').append(row);party.set(q.id,{row,bar,health})
     }
     const {row,health,bar}=party.get(q.id)
     if(row.children[1].textContent!==q.name)row.children[1].textContent=q.name
     row.style.color=CLASSES[q.job].color
     row.firstChild.firstChild.setAttribute('href','#sig-'+badges[q.job])
     const amount=Math.ceil(q.hp/q.maxHp*100)
     health.textContent=amount+'%';bar.style.width=amount+'%'
   }
   for(const [k,v] of party)if(!seen.has(k)){v.row.remove();party.delete(k)}
 }
 return (snapshot,project,ground)=>{
   if(latest!==snapshot)impacts(latest,snapshot,project,ground)
   latest=snapshot
   const p=snapshot.self,now=snapshot.serverTime,c=CLASSES[p.job]
   if(current!==p.job){
     current=p.job;tip.hidden=true
     text('jobName',c.name)
     id('badgeIcon').setAttribute('href','#sig-'+badges[p.job])
     for(let i=0;i<3;i++){
       id('glyph'+i).setAttribute('href','#sig-'+icons[p.job][i])
       id(actions[i]).setAttribute('aria-label',c.skills[i].name)
     }
   }
   paint(c)
   const left=until=>Math.max(0,Math.ceil((until-now)/1000))
   const buffs=[]
   if(p.guardUntil>now)buffs.push('Guard '+left(p.guardUntil)+'s')
   else if(p.shieldUntil>now)buffs.push('Shield '+left(p.shieldUntil)+'s')
   else if(p.mendUntil>now)buffs.push('Bloom '+left(p.mendUntil)+'s')
   else if(p.job===2)buffs.push('Combo '+(p.combo||0)+'/3')
   buffs.push(p.charge+'%')
   text('stance',buffs.join(' · '))
   id('charge').style.width=p.charge+'%'
   for(const [i,k] of actions.entries()){
     const remaining=left(p[k+'At'])
     text(k+'Label',remaining?remaining+'s':shortName[p.job][i])
     id(k).classList.toggle('cool',!!remaining)
     id(k).classList.toggle('unready',i===2&&p.charge<100)
     id(k).classList.toggle('charged',i===2&&p.charge===100&&!remaining)
   }
   group(snapshot.players,p)
 }
}
