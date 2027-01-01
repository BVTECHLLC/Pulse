import {bindings,wayfinder,views,disciplines} from '../../vale/wayfinder.js'
import {spellActions,spellbook} from './combat.js'
import {read,save} from './device.js'
import {points} from './passages.js'
import {dist,indoors} from './sim.js'
import {patrols} from './corsairs.js'

export const shortcuts={KeyE:'interact',KeyF:'wayfinder',KeyQ:'mode',KeyZ:'roll',KeyX:'heavy',KeyU:'homestead',KeyI:'bag',KeyM:'map',KeyC:'craft',KeyJ:'journal',KeyB:'bomb',KeyT:'auto',KeyH:'potion',Space:'attack',Tab:'cycle',KeyG:'emote',KeyR:'mounts',KeyV:'voyages',KeyP:'arena',KeyL:'line',KeyK:'challenges',KeyY:'shipyard',KeyO:'camera',KeyN:'nextPage',KeyD:'right',KeyA:'left',KeyW:'forward',KeyS:'back',ShiftLeft:'sprint'}
// Movement is sampled continuously. It must never consume the host's
// single-action cooldown when the player starts strafing before a cast.
export const isMotion=code=>['KeyD','KeyA','KeyW','KeyS','ShiftLeft'].includes(code)
const names={interact:'Use',mode:'Fight / explore',wayfinder:'Modes & view',roll:'Dodge / brace',heavy:'Breaker',homestead:'Homestead',bag:'Inventory',auto:'Auto-strike',cycle:'Next target',camera:'Cycle view',nextPage:'Spell page',emote:'Crew',line:'Fishing line',attack:'Strike'}
const defaults=Object.fromEntries(Object.entries(shortcuts).map(([k,v])=>[k,names[v]||v[0].toUpperCase()+v.slice(1)]))
spellActions.forEach((k,i)=>defaults['Digit'+(i+1)]=k)
const symbols=['Zap','Sparkles','Sunrise','Snowflake','Flame','Zap','Wind','Shield','HeartPulse']
export function modeName(p){
 if(p.duel||p.arena)return 'fight'
 if(p.zone==='sea')return 'sail'
 if(p.mode==='fight')return p.activity==='hunt'?'hunt':'fight'
 return p.activity==='gather'?'gather':'explore'
}
export function fieldControls(ui,toast){
 const g=ui.game
 const bind=bindings(defaults,spellActions,read('controls.v1'),v=>save('controls.v1',v))
 let page=0
 const cycle=()=>toast('Camera · '+views[g.view.cycleCamera()])
 function select(id){
  const p=ui.p
  if(ui.modal)ui.close()
  if(!p||p.travel||p.hp<=0)return toast('Wait for a safe landing.')
  if(p.duel)return ui.open('challenges')
  if(p.arena)return ui.open('arena')
  if(p.zone==='sea'){
   if(id==='gather')return ui.go('line')
   if(id==='hunt'){
    const next=patrols.filter(q=>!p.catalog?.['corsair:'+q.id]).sort((a,b)=>dist(a,p)-dist(b,p))[0]
    if(next){ui.go('intercept-'+next.id);return toast('Intercept · '+next.captain)}
    return toast('All nine crossings are clear.')
   }
   return ui.open(id==='explore'?'map':'challenges')
  }
  if((indoors(p.zone)||p.zone==='settlement')&&(id==='fight'||id==='hunt')){
   toast('Peaceful ground. Choose a battle island from Journey.')
   return ui.open('voyages')
  }
  if(id==='hunt'&&p.zone==='harbor'){if(p.mode==='fight')g.act('mode','explore');return ui.open('raids')}
  if(g.aiming)g.cancelAim()
  g.goal=null;g.lastMove=0;g.guarding=false;g.guardID=null
  g.act('mode',id)
 }
 const panel=wayfinder(bind,{
  mode:()=>modeName(ui.p),
  modes:()=>ui.p.zone==='sea'?{explore:'Sea chart',gather:'Cast a line',fight:'Cannon battles',hunt:'Track corsairs'}:
    {explore:'Talk, ride and sail',gather:'Find materials',fight:ui.p.zone==='harbor'?'Enter the city raid':'Draw your weapon',hunt:ui.p.zone==='harbor'?'Guardian routes':'Lock a nearby foe'},
  spells:()=>Object.fromEntries(spellbook(ui.p.job).map((s,i)=>[spellActions[i],s])),
  camera:()=>g.view.cameraMode,setCamera:k=>toast('Camera · '+views[g.view.setCamera(k)]),
  changed(){page=0;ui.barKey='';ui.soundButtons()},
  stop(){g.reset()},select,open:k=>ui.go(k)
 })
 function hotkey(action,fallback=''){
  if(action==='ride')action='mounts'
  const index=bind.slots.indexOf(action)
  const key=index<0?Object.keys(shortcuts).find(k=>shortcuts[k]===action):'Digit'+(index+1)
  return key?bind.label(key):fallback
 }
 function dispatch(k){
  const p=ui.p
  if(k==='wayfinder'){if(ui.modal)ui.close();panel.open()}
  else if(k==='camera')cycle()
  else if(k==='nextPage'){
   if(p.arena||p.duel)return true
   if(p.mode==='fight'){page=(page+1)%4;ui.barKey=''}
   else panel.open('spells')
  }else if(k==='mode')select(p.mode==='fight'?'explore':'fight')
  else if(k==='forage'){
   const q=points(ui.s).filter(q=>q.action==='gather'&&q.id!=='well'&&!p.nodeTimers?.[q.id]||q.action==='plot'&&p.plots[q.id]?.ready||q.action==='survey'&&!p.sigils?.[q.id]||q.action==='reward')
    .sort((a,b)=>dist(a,p)-dist(b,p))[0]
   if(q)g.go(q,true)
   else toast('No ripe crops or fresh deposits nearby. Try the harbor garden.')
  }else return false
  return true
 }
 function rowFor(p,row){
  const mode=modeName(p)
  if(p.arena||p.duel||p.zone==='sea')return row
  if(mode==='gather'&&!indoors(p.zone)){
   const town=p.zone==='harbor'
   return [['forage','Pickaxe',town?'Forage':'Search'],town?['garden','Sprout','Garden']:['bag','Backpack','Pack'],['craft','Hammer','Craft'],
    ['map','Map','Map'],town?['pier','Fish','Fish']:row.find(q=>q[0]==='dock'||q[0]==='dungeonExit')||['dock','Ship','Ferry'],['voyages','Compass','Journey']]
  }
  if(p.mode==='fight'&&p.zone!=='settlement'&&!indoors(p.zone)){
   const book=spellbook(p.job)
   row.splice(3,3,...bind.slots.slice(page*3,page*3+3).map(k=>{
    const i=spellActions.indexOf(k)
    return [k,symbols[i],k==='ultimate'?Math.floor(p.charge)+'%':book[i].name]
   }))
   // A fourth page holds the utility actions without shrinking touch targets.
   if(page===3)row.splice(3,0,['bomb','Bomb','Flask ×'+p.inv.bomb],['auto','RotateCw',p.auto?'Auto on':'Auto off'],['bestiary','BowArrow','Bestiary'])
   row[6]=['nextPage','BookOpen',page===3?'Gear 4/4':'Spells '+(page+1)+'/4']
  }
  return row
 }
 return {bind,hotkey,dispatch,rowFor,panel,select,
  name:p=>disciplines[modeName(p)]||'Sail',
  action(code,p){
   if(isMotion(code))return
   if(/^Digit[1-9]$/.test(code)){
    const i=Number(code.at(-1))-1
    if(p.arena||p.duel)return spellActions.slice(0,3)[i]
    if(p.mode==='fight')page=Math.floor(i/3)
    return bind.slots[i]
   }
   return shortcuts[code]
  },
  pageSpell:i=>ui.p.arena||ui.p.duel?spellActions[i]:page===3?['bomb','auto','bestiary'][i]:bind.slots[page*3+i]
 }
}
