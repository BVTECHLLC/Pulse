import {displayRelease} from './release.js'
import {createInteriors} from './interiors.js'
import {obstructed,risky,patrol} from './frontier.js'
import {trailUI} from './trail.js'
import {pace,channel,sites} from './tides.js'
import {createTerrace} from './terrace.js'
import {inGarden,bedAt} from './fieldwork.js'
import {worldMaps as islands,buildings,ports,beds} from './archipelago.js'
import {farmGoal,farmSeason,farmWeather,farmActions} from './hearth.js'
import {createAlmanac} from './almanac.js'
import {cycleTarget,autoTarget,nearbyFoes,targetOrder,readAutoStrike,saveAutoStrike} from './targeting.js'
import {kinNames,kinButtons,kinOf} from './kin.js'
import {bindings,wayfinder,views,disciplines,menuPad} from './wayfinder.js'
import {shoreSpells,CLASSES,basicReach} from './classes.js'
import {creator,dress,combatUI} from './interface.js'
import {route,motionChange} from './navigation.js'
import {GATES,GUARDIANS,HEROES,NODES,POWERS,ZONES,arenaSafe,nextGate,passGate,questGoal} from './luminaConfig.js'
import {walkable,heightAt,huts,groves} from './atlas.js'
import {points,nearest} from './points.js'
import {createJournal} from './journal.js'
const offline=typeof startLocal==='function'
import {createRenderer} from './renderer.js'
import {cue,setSound,setAmbience,audibleWorld} from './sound.js'

const el=id=>document.getElementById(id)
const show=(id,on)=>el(id).hidden=!on
const text=(id,s)=>{if(el(id).textContent!==s)el(id).textContent=s}
const screen=el('view')
displayRelease(document,!offline,'./accord/health')
/* @network */
import {createPortico,refreshPortico,createMailGate} from './portico.js'
const base=new URL('./',location.href)
const wsURL=new URL('ws',base)
if(!offline)wsURL.protocol=location.protocol==='https:'?'wss:':'ws:'

/* @end */
let renderer, socket, world, joining=false, epoch=0, retry=0, received=0, register=true, voice=true, palette=0
const controller={buttons:[],x:0,y:0}
const active=new Set(), stick={x:0,y:0,id:null}, tags=new Map()
let noticeTimer, moving=false, orbiting=null, lastCast=0, lost=false
const avatar={build:1,cut:2,mark:1,adorn:2,iris:1,kit:0,race:0,face:0,pattern:0,cat:false,job:0,hero:0,skin:1,hair:0,palette:1,yaw:0}
const selectClass=creator(avatar,i=>cue('choose',i))
const updateClass=combatUI()
const selection=()=>({build:avatar.build,cut:avatar.cut,mark:avatar.mark,adorn:avatar.adorn,iris:avatar.iris,kit:avatar.kit,race:avatar.race,face:avatar.face,pattern:avatar.pattern,cat:+(avatar.race===1),job:avatar.job,hero:avatar.hero,skin:avatar.skin,hair:avatar.hair,palette:avatar.palette})
// One-tap looks coordinate the eyes, styling and cloth while preserving
// the chosen kin, body, complexion, combat class and equipment.
const looksByCrest=[
 {hair:0,palette:0,iris:3,face:2,mark:1,pattern:1,cut:0,adorn:1},
 {hair:1,palette:1,iris:4,face:3,mark:2,pattern:3,cut:1,adorn:0},
 {hair:4,palette:2,iris:1,face:1,mark:3,pattern:5,cut:2,adorn:1},
 {hair:2,palette:3,iris:2,face:0,mark:0,pattern:4,cut:4,adorn:4}
]
function choices(id,values){
 const group=el(id)
 values.forEach((v,i)=>{
   const b=document.createElement('button');b.type='button'
   if(id==='heroes'){
     const svg=document.createElementNS('http://www.w3.org/2000/svg','svg')
     const use=document.createElementNS(svg.namespaceURI,'use');use.setAttribute('href','#'+v.symbol);svg.append(use)
     b.append(svg,document.createTextNode(v.name));b.title="Apply the "+v.name+" look"
   }else{
     b.setAttribute('aria-label',id+' '+(i+1));b.style.backgroundColor=v
   }
   b.onclick=()=>{
     if(id==='heroes')Object.assign(avatar,looksByCrest[i],{hero:i,yaw:0})
     else avatar[id]=i
     origin.value='';syncDetails();cue('open')
   }
   group.append(b)
 })
}
el('classTab').click()
choices('heroes',HEROES)
const skinColors=['#ffd6b1','#e79d76','#ad6549','#6f3c32']
const hairColors=['#ffc754','#492b41','#dfeaff','#da4169','#2dc1ae']
const muzzleColors=['#fff3dc','#ffd499','#dc956d','#a76b51']
const furColors=['#df793c','#403447','#afa59f','#db7586','#298487']
choices('skin',skinColors)
choices('hair',hairColors)
choices('palette',['#bf2540','#2756bb','#157d6d','#813caf','#e56a20'])
const origins=[
 ['Silva • Kitten scout',2,2,2,2,3,'A silver kitten carries the last seeds of the midnight orchard.',1],
 ['Maren • reef healer',1,3,2,4,2,'Raised on the pearl boats, Maren keeps a crew alive through a storm.'],
 ['Ash • ember duelist',2,2,3,3,0,'An escaped foundry runner who hunts one target at a time.'],
 ['Orrin • ice guardian',0,1,0,2,1,'The last keeper of the northern pass holds the line for friends.'],
 ['Vela • star mage',3,0,2,0,3,'An astronomer who calls falling stars onto groups of foes.'],
 ['Sorrel • orchard guard',2,1,1,1,4,'Sorrel once held the cider gate against an entire pack of wisps.'],
 ['Nox • dusk hunter',1,2,0,4,3,'A moonlit scout who finishes wounded enemies before dawn.'],
 ['Pip • Vesperi courier',1,2,0,0,2,'A long-eared courier who crosses the mudflats on the last tide.',2],
 ['Rowan • Hartkin sentinel',2,1,1,1,3,'Rowan knows the name of every pine along the winter road.',3],
 ['Saffron • Kitten healer',0,3,0,0,2,'Saffron grows a cure for seasickness in a window box.',1],
 ['Ink • Kitten guardian',1,1,0,1,1,'Ink has never lost a ship on the night watch.',1],
 ['Lyra • Kitten mage',3,0,0,3,3,'Lyra charts the storm season from a rooftop in Starwatch.',1]
]
const origin=document.createElement('select')
origin.id='origin';origin.setAttribute('aria-label','Traveler presets')
origin.add(new Option('Try a named preset',''))
for(const [i,[name]] of origins.entries())origin.add(new Option(name,String(i)))
origin.onchange=()=>{
 if(!origin.value)return
 const preset=Number(origin.value)
 const [,h,j,s,c,d,story,race=0]=origins[preset]
 Object.assign(avatar,{hero:h,skin:s,hair:c,palette:d,race,yaw:0})
 presetLook(preset);selectClass(lockedClass??j);text('blurb',story);origin.blur()
}
el('looks').insertBefore(origin,el('heroes'))
let lockedClass=null
const detailChoices={
 race:['Kin',...kinNames],
 build:['Frame','Classic','Feminine','Broad','Petite'],
 cut:['Hair style','Shag','Cascade','Twin braids','High pony','Twin buns','Crop'],
 pattern:['Coat pattern','Classic','Tabby','Calico','Mask','Snow spots','Blaze'],
 face:['Expression','Soft','Keen','Bright','Dreamy'],
 iris:['Eyes','Midnight','Jade','Violet','Amber','Glacier','Rose','Cocoa'],
 mark:['Markings','Stars','Freckles','Moon','Blush','Spectacles','Beard'],
 adorn:['Headwear','Heritage','None','Holly','Winter cap','Halo','Antlers'],
 kit:['Showpiece','Class gear','Sword','Axe','Staff','Dagger','Bow']
}
const earStyles=['Ear shape','Classic','Folded','Tufted','Rounded','Long','Single fold']
const kinLore=[
 'Harbor folk. Pick your hairstyle and expression in Details.',
 'Moonlit scouts. Choose a coat pattern and ear shape in Details.',
 'Harefolk couriers. Shape their long ears and coat in Details.',
 'Deerfolk wardens. Choose markings beneath their antlers in Details.'
]
const tints={
 skin:['Skin tone','Ivory','Honey','Amber','Cocoa'],
 hair:['Hair','Gold','Chestnut','Silver','Rose','Lagoon'],
 palette:['Outfit','Crimson','Cobalt','Jade','Amethyst','Marigold']
}
const fur=['Fur','Marmalade','Tuxedo','Silver','Rose','Lagoon']
for(const [k,[title,...values]] of Object.entries(detailChoices)){
 const label=document.createElement('label'),sel=document.createElement('select')
 label.textContent=title;sel.id='detail-'+k
 values.forEach((v,i)=>sel.add(new Option(v,String(i))))
 sel.onchange=()=>{
   avatar[k]=Number(sel.value)
   origin.value='';syncDetails()
   cue(k==='race'&&avatar.cat?'cat':'wardrobe')
 }
 label.append(sel);el('details').append(label)
}
for(const [i,id] of kinButtons.entries()){
 el(id).onclick=()=>{
   avatar.race=i;origin.value='';syncDetails()
   cue(avatar.cat?'cat':'wardrobe')
 }
}
function syncDetails(){
 avatar.cat=avatar.race===1
 const animal=avatar.race!==0,cut=el('detail-cut'),styles=animal?earStyles:detailChoices.cut
 cut.parentElement.firstChild.nodeValue=styles[0]
 for(const [i,option] of [...cut.options].entries())option.textContent=styles[i+1]
 el('detail-pattern').parentElement.hidden=!animal
 for(const k of Object.keys(detailChoices))el('detail-'+k).value=String(avatar[k]||0)
 text('kinTip',kinLore[avatar.race]+' Every class is available.')
 text('blurb',origin.value?origins[+origin.value][6]:'Pick a look above or mix your own colors below.')
 for(const [i,b] of [...el('heroes').children].entries())b.setAttribute('aria-pressed',String(i===avatar.hero))
 for(const [key,colors] of Object.entries(tints)){
   const names=animal&&key==='hair'?fur:colors
   const group=el(key),label=animal&&key==='skin'?'Muzzle':names[0]
   group.previousElementSibling.textContent=label
   for(const [i,b] of [...group.children].entries()){
     b.setAttribute('aria-pressed',String(i===avatar[key]))
     b.title=label+' · '+names[i+1]
     b.setAttribute('aria-label',b.title)
     if(key==='hair')b.style.backgroundColor=(animal?furColors:hairColors)[i]
     if(key==='skin')b.style.backgroundColor=(animal?muzzleColors:skinColors)[i]
   }
 }
 dress(avatar)
}
function presetLook(i){
 const [build,cut,iris,mark,adorn,kit,face=0,pattern=0]=[
  [1,2,2,2,2,5,2,1],[1,1,1,3,2,3],[2,5,3,1,1,4,1],
  [2,0,4,5,5,2,1],[1,4,5,0,4,3,3],[0,3,6,4,3,1],[3,3,4,2,1,5],
  [3,5,1,3,1,4,2,5],[2,2,3,0,1,1,1,4],
  [0,3,1,1,1,5,2,2],[2,0,3,2,0,1,1,5],[1,4,4,3,4,3,3,4]
 ][i]
 Object.assign(avatar,{build,cut,iris,mark,adorn,kit,face,pattern});syncDetails()
 cue(avatar.cat?'cat':'wardrobe')
}
for(const id of ['classTab','styleTab']){
 const activate=el(id).onclick
 el(id).onclick=()=>{show('details',false);el('detailTab').setAttribute('aria-pressed','false');activate();syncDetails()}
}
el('detailTab').onclick=()=>{
 for(const id of ['classTab','styleTab'])el(id).setAttribute('aria-pressed','false')
 el('detailTab').setAttribute('aria-pressed','true')
 show('professions',false);show('looks',false);show('details',true);syncDetails();cue('open')
}
el('poseHero').onclick=()=>{
 const cycle=['','wave','walk','attack']
 avatar.pose=cycle[(cycle.indexOf(avatar.pose||'')+1)%cycle.length]
 text('poseHero',avatar.pose||'Pose');cue('open')
}
el('zoomHero').onclick=()=>{avatar.close=!avatar.close;text('zoomHero',avatar.close?'Full view':'Portrait')}
el('rollHero').onclick=()=>{
 const roll=n=>Math.floor(Math.random()*n)
 Object.assign(avatar,{hero:roll(HEROES.length),skin:roll(4),hair:roll(5),palette:roll(5),yaw:0})
 origin.value=''
 for(const [k,opts] of Object.entries(detailChoices))avatar[k]=roll(opts.length-1)
 selectClass(lockedClass??roll(4));syncDetails();cue('dice')
}
syncDetails()

// Optional rehearsal on the character stage. Remember the order of the
// bells to reveal the Aurora Keeper costume. Never locks the play button.
const stage=document.createElement('div')
stage.id='chimes'
el('details').append(stage)
const song=document.createElement('button')
song.type='button';song.textContent='Play the bells • earn an outfit'
stage.append(song)
const keys=[],phrases=['Mist','Flame','Fir','Sun']
let melody=[],cursor=0,playingNotes=false,performanceID=0
function glow(b,i){
 b.classList.add('ringing')
 cue('choose',i)
 setTimeout(()=>b.classList.remove('ringing'),330)
}
function rehearse(){
 if(playingNotes)return
 playingNotes=true
 const serial=++performanceID
 cursor=0;melody=Array.from({length:4},()=>Math.floor(Math.random()*keys.length))
 song.textContent='Watch the four notes…'
 for(const key of keys){key.hidden=false;key.disabled=true}
 melody.forEach((n,i)=>setTimeout(()=>{
   if(serial===performanceID)glow(keys[n],n)
 },500+i*630))
 setTimeout(()=>{
   if(serial!==performanceID)return
   for(const key of keys)key.disabled=false
   song.textContent='Your turn • 0 / 4'
   playingNotes=false
 },3030)
}
song.onclick=rehearse
for(const [i,label] of phrases.entries()){
 const b=document.createElement('button')
 b.type='button';b.hidden=true;b.textContent=label;keys.push(b);stage.append(b)
 b.onclick=()=>{
   if(playingNotes)return
   glow(b,i)
   if(i!==melody[cursor]){
     song.textContent='Try again • play a new tune'
     for(const key of keys)key.disabled=true
     return
   }
   cursor++
   song.textContent='Your turn • '+cursor+' / 4'
   if(cursor===4){
     song.textContent='Aurora Keeper equipped • play again'
     for(const key of keys)key.hidden=true
     origin.value=''
     Object.assign(avatar,{palette:3,hair:2,cut:1,adorn:4,iris:4,mark:2,kit:3,pose:'wave'})
     text('poseHero','Wave');syncDetails();cue('confirm')
   }
 }
}

const trail=trailUI(send,approach,offline)
const indoors=createInteriors({resetKeys,cue,send,notice,resolve:k=>shoreKeys?.resolve(k)||k})
el('leftTurn').onclick=()=>avatar.yaw-=Math.PI*.33
el('rightTurn').onclick=()=>avatar.yaw+=Math.PI*.33
if(offline){
 text('modeLabel','Solo adventure');show('soloControls',true)
 el('play').onclick=()=>{
   if(world||!renderer)return
   const name=el('alias').value.trim()
   if(!/^[a-zA-Z0-9_]{3,16}$/.test(name)){text('message','Use 3–16 letters, digits or underscores.');return}
   cue('start')
   localRealm=startLocal(msg=>msg.type==='snapshot'?accept(msg):eventFromRealm(msg),{name,...selection()})
 }
 el('alias').onkeydown=e=>{if(e.key==='Enter')el('play').click()}
}
let status='landing', portal=false
function page(mode){
 status=mode
 const live=mode==='playing'
 document.body.className=mode
 if(!offline){
   show('gate',mode==='auth');show('welcome',mode==='landing');show('roster',mode==='roster')
 }
 show('landing',!live)
 show('appearance',mode==='landing'||mode==='edit')
 if(!offline)show('editor',mode==='edit')
 show('rollHero',mode==='landing'||mode==='edit')
 if(live){
   avatar.pose=''
   text('poseHero','Pose')
   performanceID++;playingNotes=false
   song.textContent='Play the bells • earn an outfit'
   for(const key of keys)key.hidden=true
 }
 if(!offline)text('modeLabel',mode==='roster'?'Your character':portal?'Lumina online':'Online realm')
 if(!live){el('intro').scrollTop=0;el('appearance').scrollTop=0}
 show('hud',live)
 if(!live)journal.close()
}
function notice(msg,kind='info'){
 clearTimeout(noticeTimer);text('notice',msg);el('notice').className=kind
 noticeTimer=setTimeout(()=>text('notice',''),kind==='hit'?420:kind==='quest'?5800:2550)
 if(['loot','quest','mine','fish','wave','hurt','hit'].includes(kind))cue(kind)
}
/* @network */
let selected,crew=[]
const approachURL=new URL(location.href)
const inbound=approachURL.searchParams.get('shore')==='nine'
let landingPort=''
function crossing(on){
 document.documentElement.classList.toggle('crossing',on)
 if(on)text('loadingText','Under sail · '+(islands[landingPort]?.name||'Nine Shores'))
 show('load',on)
}
function showSlots(p,characters){
 crew=characters
 selected=crew.find(c=>c.id===p.id)||p
 lockedClass=null;el('classTab').disabled=false
 for(const key of Object.keys(selection()))avatar[key]=selected[key]??0
 avatar.race=kinOf(selected);syncDetails()
 el('slots').replaceChildren()
 for(const traveler of crew){
   const b=document.createElement('button')
   const race=kinOf(traveler),job=CLASSES[traveler.job]
   const seal=el(kinButtons[race]).firstElementChild.cloneNode(true)
   seal.style.color=job.color;seal.setAttribute('aria-hidden','true')
   b.type='button';b.title=kinNames[race]+' · '+job.name
   const label=document.createElement('span')
   label.textContent=traveler.name+' · Lv '+traveler.level
   b.append(seal,label)
   b.setAttribute('aria-pressed',String(traveler.id===selected.id))
   b.onclick=()=>{if(!joining&&traveler.id!==selected.id)slotRequest({roster:'select',id:traveler.id})}
   el('slots').append(b)
 }
 text('modeLabel',crew.length+' / 6 travelers')
 el('addSlot').disabled=crew.length>=6
}
async function slotRequest(body){
 if(joining)return
 locking(true);el('saveSlot').disabled=true;el('cancelSlot').disabled=true
 try{
   const result=await api('portal',body)
   chooseSaved(result.player,result.characters);cue('confirm')
 }catch(e){locking(false);text('message',e.message)}
 finally{el('saveSlot').disabled=false;el('cancelSlot').disabled=false}
}
function editSlot(create){
 if(joining||!selected)return
 lockedClass=create?null:selected.job
 el('classTab').disabled=!create
 page('edit');show('slotLine',create);text('message','')
 el('slotName').value='';text('saveSlot',create?'Create traveler':'Save appearance')
 origin.value='';avatar.yaw=0
 for(const key of Object.keys(selection()))avatar[key]=selected[key]??0
 avatar.race=kinOf(selected)
 selectClass(selected.job);el('styleTab').click()
 if(create){el('rollHero').click();el('classTab').click()}
}
el('addSlot').onclick=()=>editSlot(true)
el('tuneSlot').onclick=()=>editSlot(false)
el('cancelSlot').onclick=()=>chooseSaved(selected,crew)
el('saveSlot').onclick=()=>slotRequest(lockedClass===null?{roster:'create',username:el('slotName').value.trim(),...selection()}:{roster:'style',id:selected.id,...selection()})

function chooseSaved(p,characters){
 if(!p){locking(false);page('landing');return}
 for(const k of ['palette','skin','hair','hero','job'])avatar[k]=p[k]??0
 if(characters?.length)showSlots(p,characters)
 avatar.yaw=0;dress(avatar);locking(false);page('roster')
 if(characters?.length)text('modeLabel',characters.length+' / 6 travelers')
 text('message','');text('resumeName',p.name)
 text('rosterRole','Level '+p.level+'  ·  '+CLASSES[avatar.job].name+'  ·  '+kinNames[avatar.race])
 text('lastZone',p.coast==='nine'?(p.region||ZONES[p.zone]?.name||'Nine Shores'):'Lumina Harbor')
 text('savedHp',p.hp+' / '+p.maxHp)
 text('savedKeys',p.prime?'Complete':p.keys+' / 4 keystones')
}
let mailPending=false
function auth(signup){
 if(portal&&!signup)return
 if(portal){
   el('password').disabled=signup
   el('password').required=!signup
   el('password').closest('label').hidden=signup
   el('username').autocomplete=signup?'off':'username'
   el('username').value=''
 }
 register=signup;page('auth');show('signup',signup)
 text('authTitle',signup?'Save your hero':'Welcome back')
 text('authLook',signup?kinNames[avatar.race]+'  ·  '+CLASSES[avatar.job].name:'Sign in to choose your saved hero.')
 el('age').required=signup
 el('password').autocomplete=signup?'new-password':'current-password'
 el('password').value=''
 text('enter',signup?'Create traveler':'Sign in')
 text('swap',mailPending?'Use another account':signup?'I already have a character':'Create a new character')
 if(portal)show('swap',mailPending)
 text('message','');el('username').focus()
}
function emailSession(result,confirmed=false){
 if(result.needsCharacter){
   mailPending=true
   text('beginLabel','Finish creating your traveler')
   show('signin',false)
   if(confirmed)el('age').checked=true
   auth(true)
   text('modeLabel','Email verified')
   return
 }
 chooseSaved(result.player,result.characters)
}
function clearEmailSession(){
 if(!mailPending)return
 mailPending=false
 text('beginLabel','Sign in to Lumina')
 show('signin',false)
}
async function changeAccount(){
 if(joining)return
 locking(true)
 try{
   await api('logout',{})
   clearEmailSession()
   page('landing');text('message','')
   await requireAdult()
   el('begin').focus()
 }catch{text('message','Could not sign out. Reconnect and try again.')}
 finally{locking(false)}
}
const openMail=createMailGate(page,result=>emailSession(result,true),()=>enterPortal())
const openPortico=createPortico(page,()=>enterPortal(true))
function accessError(error,rechecked=false){
 locking(false)
 if(!portal||!error.portalChallenge){text('message',error.message);return}
 if(rechecked){
   text('message','Lumina could not confirm your BVTech session. Check that cookies are allowed and try again.')
   return
 }
 openPortico()
}
async function enterPortal(rechecked=false){
 if(joining)return
 locking(true)
 try{
   const result=await api('portal',{age18:el('age').checked})
   if(result.needsCharacter){locking(false);return result.email?emailSession(result):auth(true)}
   chooseSaved(result.player,result.characters)
 }catch(e){accessError(e,rechecked)}
}
function usePortal(){
 portal=true
 el('begin').querySelector('span').textContent='Sign in to Lumina'
 for(const id of ['swap','signin'])show(id,false)
 text('signout','Sign out of Lumina')
 el('username').autocomplete='off'
 el('password').required=false
 el('password').disabled=true
 el('password').closest('label').hidden=true
 el('password').value=''
}
el('begin').onclick=()=>{
 if(joining)return
 if(!portal)return auth(true)
 if(mailPending)return auth(true)
 return openMail()
}
el('signin').onclick=()=>auth(false)
el('swap').onclick=()=>mailPending?changeAccount():register?auth(false):page('landing')
el('back').onclick=()=>{page('landing');el('password').value='';text('message','')}
el('resume').onclick=()=>{if(!joining)join()}
el('signout').onclick=()=>logout()


/* @end */
// Preference and audio readiness are separate: the context can stay locked until
// the first gesture, especially in an embedded game or a parked car browser.
/* @network */
try{voice=localStorage.getItem('lumina.accord.mute')!=='true'}catch{}
/* @end */
function paintSound(){
 for(const id of ['sound','gateSound']){
   const button=el(id)
   button.setAttribute('aria-pressed',String(voice))
   button.title=voice?'Mute sound':'Turn sound on'
   button.querySelector('use').setAttribute('href',voice?'#voice':'#mute')
   button.querySelector('span').textContent=voice?'Sound on':'Sound off'
 }
}
el('gateSound').onclick=el('sound').onclick=()=>{
 voice=setSound(!voice)
 /* @network */
 try{localStorage.setItem('lumina.accord.mute',String(!voice))}catch{}
 /* @end */
 paintSound()
 if(voice)cue('open')
}
paintSound()
function unlockSound(e){
 if(!voice||document.hidden||e?.target.closest?.('#sound,#gateSound'))return
 setSound(true)
}
for(const name of ['pointerdown','keydown','touchend'])document.addEventListener(name,unlockSound,{capture:true,passive:true})
if(navigator.userActivation?.isActive||navigator.getAutoplayPolicy?.('audiocontext')==='allowed')unlockSound()
if(!document.fullscreenEnabled)show('full',false)
el('full').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}catch{show('full',false)}}
/* @network */
async function api(route,data){
 const res=await fetch(new URL('api/'+route,base),{
   cache:'no-store',credentials:'same-origin',mode:'same-origin',redirect:'error',
   ...(data?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)}:{})
 })
 const result=await res.json()
 if(!res.ok){
   const error=Error(result.error||'The realm did not respond.')
   error.status=res.status
   error.portalChallenge=route==='portal'&&res.status===401&&result.portal===true
   throw error
 }
 return result
}
function locking(on){
 joining=on
 for(const k of ['enter','swap','begin','signin','resume','back','signout'])el(k).disabled=on
}
el('gate').onsubmit=async ev=>{
 ev.preventDefault()
 if(joining)return
 locking(true)
 text('message','Opening the gate…')
 try{
   const input={username:el('username').value.trim(),age18:el('age').checked}
   if(!portal)input.password=el('password').value
   if(register&&mailPending)input.email=true
   if(register)Object.assign(input,selection())
   const result=await api(portal?'portal':register?'register':'login',input)
   el('password').value=''
   if(register){clearEmailSession();chooseSaved(result.player,result.characters)}
   else chooseSaved(result.player,result.characters)
 }catch(e){
   if(mailPending&&e.status===401){
     locking(false);clearEmailSession();openMail()
     text('message','Your verification expired. Request a fresh code.')
   }else accessError(e)
 }
}
function leave(msg=''){
 landingPort=''
 crossing(false)
 lockedClass=null;el('classTab').disabled=false
 origin.value=''
 Object.assign(avatar,{build:0,cut:0,iris:0,adorn:0,mark:0,kit:0,race:0,face:0,pattern:0,cat:false,hero:0,skin:1,hair:0,palette:1,yaw:0});syncDetails()
 epoch++;locking(false)
 const previous=socket;socket=null;previous?.close()
 started=false;farmMark='';world=null;focus=null;pin=null;farmPin=null;retry=0;terrace.close();almanac.close();cancelVoyage();page('landing')
 selectClass(0)
 resetKeys();text('message',msg);show('connection',false)
 text('notice','');tags.clear();el('tags').replaceChildren()
 requireAdult()
}

/* @end */
async function logout(){
 if(offline){
   if(confirm('Restart this solo adventure? Progress in this tab will be lost.'))location.reload()
   return
 }
/* @network */
 try{await api('logout',{});leave(portal?'Signed out of Lumina. Your BVTech account may still be signed in.':'Signed out.')}
 catch{journal.close();notice('Sign-out failed. Reconnect and try again.')}
/* @end */

}
/* @network */
function join(coast=selected?.coast){
 if(coast!=='nine')return sailToHarbor()
 const serial=++epoch
 locking(true)
 socket?.close();retry=0;connect(serial)
}
// Finish the old socket before the harbor leases the same traveler. Only the
// authenticated session picks the traveler. No balances or IDs go in the URL.
async function sailToHarbor(mode){
 if(offline||voyage||joining)return
 if(world?.spar?.state==='fight')return notice('Finish your duel before boarding.')
 const ship=socket,atSea=!!world,serial=epoch,launch=!!world?.self?.skiff
 journal.close();almanac.close();terrace.close()
 if(atSea){
   if(ship?.readyState!==1)return notice('Wait for your connection to return.')
   const p=world.self
   if(risky(p)||p.pvp&&!p.safe)return notice('Return to safety before boarding.')
   resetKeys()
 }
 locking(true)
 try{
   const {player}=await api('me')
   if(socket!==ship||!!world!==atSea){
     if(serial===epoch&&world)notice('Connection restored. Tap the ferry again.')
     return
   }
   if(!player||player.id!==(world?.self.id??selected?.id))return leave('Your traveler changed. Sign in again.')
   if(!atSea){
     text('message','Arriving at Lumina Harbor…')
     location.replace(new URL('./accord/',base))
     return
   }
   if(ship.readyState!==1)return notice('Wait for your connection to return.')
   resetKeys();cue('boat')
   text('sailTo',mode==='helm'?'Open water':'Lumina Harbor');show('crossing',true)
   document.body.classList.add('sailing')
   const duration=matchMedia('(prefers-reduced-motion: reduce)').matches?0:650
   voyage={start:performance.now(),duration:duration||1}
   ++epoch;socket=null
   const closed=new Promise(done=>ship.addEventListener('close',done,{once:true}))
   ship.close(1000)
   const wait=ms=>new Promise(done=>setTimeout(done,ms))
   await Promise.all([wait(duration),Promise.race([closed,wait(1800)])])
   try{
     if(launch&&mode!=='helm')sessionStorage.setItem('lumina.cannonPass',String(Date.now()+45000))
     else sessionStorage.removeItem('lumina.cannonPass')
   }catch{}
   location.replace(new URL('./accord/?shore=harbor'+(mode==='helm'?'&helm=free':''),base))
 }catch{
   if(atSea&&socket===null)return leave('The ferry lost its connection. Reconnect to continue.')
   const reason='Unable to reach Lumina Harbor. Try again shortly.'
   if(atSea)notice(reason)
   else text('message',reason)
 }finally{if(serial===epoch)locking(false)}
}
el('toHarbor').onclick=sailToHarbor
function connect(serial,refreshed=false){
 if(serial!==epoch)return
 const ws=socket=new WebSocket(wsURL)
 let welcomed=false
 const timeout=setTimeout(()=>{if(ws===socket&&!welcomed)ws.close()},10000)
 ws.onmessage=event=>{
   if(ws!==socket)return
   const msg=JSON.parse(event.data)
   if(msg.type==='replaced')return leave('Your character entered on another screen.')
   if(msg.type==='welcome'){
     if(msg.player?.id!==(world?.self.id??selected?.id))return leave('Your signed-in traveler changed. Sign in again.')
     refreshed=false;welcomed=true;clearTimeout(timeout)
     show('connection',false);retry=0;received=performance.now()
     text('message','')
     if(!world){renderer.reset();cue('start')}
   }
   if(msg.type==='snapshot'){
     if(!welcomed)return
     accept(msg)
   }
   if(msg.type!=='snapshot')eventFromRealm(msg)
 }
 ws.onclose=async e=>{
   clearTimeout(timeout)
   if(ws!==socket||serial!==epoch)return
   resetKeys()
   if(e.code===4010){show('connection',true);setTimeout(()=>connect(serial),280);return}
   if(e.code===4001)return leave('Your character entered on another screen.')
   if(e.code===4003)return leave('Session ended. Sign in to continue.')
   if(e.code===1008)return leave('Input limit reached. Sign in to continue.')
   if(!welcomed||retry>1){
     try{
       let who=await api('me')
       if(serial!==epoch)return
       if(!who.player&&who.portal===true&&portal&&world&&!refreshed){
         refreshed=true
         const renewed=await refreshPortico()
         if(serial!==epoch)return
         if(renewed)who=await api('me')
         if(serial!==epoch)return
       }
       if(!who.player)return leave('Sign in to continue.')
       if(world&&who.player.id!==world.self.id)return leave('Your signed-in traveler changed. Sign in again.')
     }catch{}
   }
   if(serial!==epoch)return
   retry++
   if(!world&&retry>3)return leave('The realm is busy or offline. Sign in again shortly.')
   if(!world)text('message','Waiting for the island ferry…')
   else show('connection',true)
   setTimeout(()=>connect(serial,refreshed),Math.min(8000,450*2**Math.min(retry,5))+Math.random()*200)
 }
}


/* @end */
let queued=null,actionTime=-Infinity,lockedId=null,journey=null,mouseRun=false,holdStrike=false
let nextStop=0,lastMouse=0
let cycleIds=[]
function enemiesInRange(){return nearbyFoes(world)}
function tabSelect(reverse){
 const list=targetOrder(enemiesInRange(),cycleIds,lockedId)
 lockedId=cycleTarget(list,lockedId,reverse)
 if(!list.length)notice('No enemies nearby.')
 updateHUD()
}
let focus=null, pin=null, localRealm, seq=0, aim={dx:0,dy:0,sprint:false}, lastFrame=0, sentAt=0, lastDir='', qualityIndex=0
const passage=offline?null:{
  board:sailToHarbor,
  freeSail:()=>sailToHarbor('helm'),
  log(){
    const h=world?.self.harbor
    if(!h)return 'Crystal market, skiff docks and Sunspire Arena'
    return [h.quests+' quests',h.bosses+' bosses',Number.isInteger(h.town)?h.town+' buildings':''].filter(Boolean).join(' · ')
  }
}
const journal=createJournal({send,closeKeys:resetKeys,offline,passage,islandMap:()=>openPanel('map'),waypoint:p=>{pin=p;updateHUD()},logout})
const farming=()=>!!world&&Object.hasOwn(islands,world.self.zone)
let farmPin=null, voyage=null, autoStrike=readAutoStrike(), started=false, farmMark=''
function autoLabel(){
 el('autoStrike').setAttribute('aria-pressed',String(autoStrike))
 text('autoStrike','Auto-attack '+(autoStrike?'on':'off')+' · T')
}
function toggleAuto(){
 autoStrike=!autoStrike;autoLabel()
 saveAutoStrike(autoStrike)
 notice(autoStrike?'Auto-attack on · Monsters in reach':'Auto-attack off · Hold F to attack')
}
autoLabel()
el('autoStrike').onclick=toggleAuto
el('cycleFoe').onclick=()=>tabSelect(false)
el('recall').onclick=()=>{resetKeys();send({type:'farm',action:'home'})}

function cancelVoyage(){
 clearTimeout(voyage?.timer);voyage=null;show('crossing',false)
 document.body.classList.remove('sailing')
}
function farmSend(id,action,item=''){
 if(!world||voyage)return
 const msg={type:'farm',action,point:id,item}
 if(action==='sail'&&Object.hasOwn(islands,item)&&farming()&&world.self.zone!==item){
   resetKeys();terrace.close();almanac.close();cue('boat')
   text('sailTo',islands[item].name);show('crossing',true)
   document.body.classList.add('sailing')
   const duration=matchMedia('(prefers-reduced-motion: reduce)').matches?100:1920
   voyage={start:performance.now(),duration,timer:setTimeout(()=>{
     cancelVoyage();send(msg)
   },duration)}
 }else{
   if(action==='expedition'||action==='retreat')almanac.close()
   if(almanac.active()&&['discover','rest','collectAll','waterAll'].includes(action))
     cue(({discover:'discover',rest:'day',collectAll:'pick',waterAll:'water'})[action])
   send(msg)
 }
}
function onward(id){
 const spot=point(id),zone=world.self.zone
 return spot?.zone===zone?spot:ports.find(port=>port.zone===zone)
}
function go(id){
 if(!farming())return
 almanac.close();terrace.close()
 farmPin=id;updateHUD()
 approach(onward(id))
}
const terrace=createTerrace({camera:()=>renderer,send:farmSend,go,sound:cue})
const almanac=createAlmanac({
 onOpen:()=>{terrace.close();resetKeys();requestAnimationFrame(frameShop)},
 onClose:()=>renderer?.frameDock(0,0),
 offline,logout,passage,legacy:name=>journal.open(name),send:farmSend,toast:notice,go,
 track:id=>{farmPin=id;updateHUD()}
})
const shop=document.querySelector('aside.am')
function frameShop(){
 if(!shop||shop.hidden||!renderer)return
 const box=shop.getBoundingClientRect()
 const bottom=box.width>innerWidth*.55
 renderer.frameDock(bottom?0:(innerWidth-box.left)/innerWidth,bottom?-Math.min(.55,(innerHeight-box.top-42)/innerHeight):0)
}
if(typeof ResizeObserver!=='undefined')new ResizeObserver(frameShop).observe(shop)
addEventListener('resize',frameShop)
el('nearby').onclick=()=>perform('interact')
el('gardenShortcut').onclick=()=>{
 if(!farming())return
 if(world.self.zone!=='harbor'){go('bed6');return}
 if(inGarden(world.self)){resetKeys();terrace.begin();return}
 const goal=beds.reduce((a,b)=>near(a.x,a.y)<near(b.x,b.y)?a:b)
 approach({...goal,overview:true})
}
el('ferryShortcut').onclick=()=>go('dock_'+world.self.zone)
el('seedShortcut').onclick=()=>go('pipkin')
el('walkTo').onclick=()=>{if(farming()&&target)approach(target)}
el('dockWalk').onclick=()=>go('dock_'+world.self.zone)
el('wildWalk').onclick=()=>go('expedition')
function visit(q){
 resetKeys();cue('open')
 if(q.kind==='retreat'&&!world.self.farm){farmSend(q.id,'home');return}
 if(q.id===farmPin){farmPin=null;updateHUD()}
 if(q.kind==='garden'){terrace.begin(q.overview?null:q);return}
 if(q.kind==='gather'){
   const choices=farmActions(world.self.farm,q.id)
   const direct=choices.filter(c=>['gather','cast','discover'].includes(c.action)&&!c.disabled)
   if(direct.length===1){
     const c=direct[0]
     farmSend(q.id,c.action,c.item)
     cue(c.action==='discover'?'discover':c.action==='cast'?'water':'pick')
     if(c.action!=='discover')return
   }else if(choices.length===1&&choices[0].disabled&&['gather','cast'].includes(choices[0].action)){
     notice(choices[0].detail);return
   }
 }
 almanac.open(q,farmPin)
}
function accept(msg){
 if(msg.town&&!msg.town.items){
   if(world?.zone!==msg.zone||world?.town?.revision!==msg.town.revision)return
   msg.town.items=world.town.items
 }
 const p=msg.self
 if(!started){
   started=true
   // Keep the first expedition position for returning accounts.
   // Solo returns its transport after the first synchronous snapshot.
   if(!offline&&landingPort){
     const item=landingPort;landingPort=''
     queueMicrotask(()=>{if(world?.self.id===p.id)send({type:'farm',action:'land',item})})
   }else if((offline||!inbound)&&!p.farm&&!p.pvp)queueMicrotask(()=>{if(world?.self.id===p.id)send({type:'farm',action:'home'})})
 }
 if(p.castFx?.slot>=0&&world?.self.castFx?.at!==p.castFx.at&&msg.serverTime-p.castFx.at<450)cue('class',p.job,p.castFx.slot)
 if(world&&p.charge===100&&p.ultimateAt<=msg.serverTime&&(world.self.charge<100||world.self.ultimateAt>world.serverTime))cue('ready',p.job)
 if(world&&world.self.job!==p.job)cue('choose',p.job)
 if(world&&((!world.bell&&msg.bell)||(world.self.quest<3&&p.quest===3)))cue('bell')
 if(world&&!world.self.companion&&p.companion){
   cue('bell')
   notice('A lantern moth has joined you!','quest')
 }
 const change=motionChange(world?.self,p,focus)
 if(change==='warp'){
   if(world&&pin&&pin.zone!==p.zone&&pin.to===p.zone)pin=null
   if(world&&world.self.zone!==p.zone){
     terrace.close();almanac.close();journal.close();cancelVoyage()
     if(!islands[p.zone]||!islands[world.self.zone])farmPin=null
   }
   lockedId=null;journey=null
   focus={x:p.x,y:p.y,ex:0,ey:0}
   // Keep the camera and held movement on a server-approved dash.
   if(!world||p.zone!==world.self.zone||!p.dashAt||p.dashAt===world.self.dashAt){
     renderer.reset()
     if(world)resetKeys()
   }
 }else if(change==='catchup'){
   focus={x:p.x,y:p.y,ex:0,ey:0}
 }else{
   // Reconcile the local presentation to acknowledged authoritative movement.
   // A short lead compensates for the snapshot interval, never sent to the server.
   const lead=p.state==='walk'&&p.ack&&p.ack<=seq?(p.sprint?8.5:5)*.044:0
   focus.ex=p.x+aim.dx*lead-focus.x
   focus.ey=p.y+aim.dy*lead-focus.y
 }
 if(msg.town?.items)patrol(msg.town.items,msg.serverTime)
 audibleWorld(world,msg)
 if(msg.spar?.state==='fight'&&world?.spar?.state!=='fight'){
   resetKeys();lockedId=null;almanac.close();journal.close();terrace.close()
 }
 received=performance.now();world=msg;trail(msg)
 if(status!=='playing'){
   if(!offline){
     locking(false);crossing(false)
     show('toHarbor',true)
   }
   page('playing')
 }
 if(p.state==='walk')cue('step')
 if(p.farm){
   if(terrace.active()&&!inGarden(p))terrace.close()
   const mark=p.zone+JSON.stringify(p.farm)
   if(mark!==farmMark){farmMark=mark;almanac.refresh(p.farm,p.zone);terrace.refresh(p.farm);setAmbience(p.zone,farmWeather(p.farm))}
 }
 journal.update(msg);updateHUD()
}
function eventFromRealm(msg){
 if(msg.type==='open'){journal.open(msg.page);cue('open')}
 if(msg.type==='toast'){
   if(terrace.active()&&['harvest','info'].includes(msg.kind)){
     terrace.inform(msg)
   }else if(almanac.active()){
     almanac.inform(msg.msg)
     if(msg.kind==='harvest')cue('loot')
   }else if(msg.kind==='hit')cue('hit')
   else notice(msg.msg,msg.kind)
   if(['mine','fish','loot'].includes(msg.kind))renderer.reward(msg.kind,performance.now()/1000)
 }
 if(msg.type==='toast'||msg.type==='market')journal.message(msg)
}
function send(data){
 if(!world)return
 if(offline){localRealm.send(data);return}
/* @network */
 if(socket?.readyState===1&&performance.now()-received<3000)socket.send(JSON.stringify(data))
/* @end */

}
function perform(action,chosen=lockedId){
 if(journal.active||almanac.active()||terrace.active()||voyage||!world||compass.active)return
 if(world.spar?.state==='fight'){
   const op={attack:'strike',spell:'burst',heal:'ward'}[action]
   if(op)sparAction(op)
   return
 }
 if(action==='interact'){
   const q=nearest(world.self)
   if(q?.kind){visit(q);return}
   if(farming()){
     if(target)approach(target)
     return
   }
 }
 if(farming()&&!['jump','wave'].includes(action))return
 if(action==='interact'||action==='attack')journey=null
 const left=100-(performance.now()-actionTime)
 if(action==='attack'&&(left>0||queued))return
 if(left>0){
   clearTimeout(queued)
   queued=setTimeout(()=>{queued=null;perform(action,chosen)},left+3)
   return
 }
 if(action==='attack'){
   if(lastCast&&performance.now()-lastCast<509)return
   lastCast=performance.now();cue('attack')
 }
 if(action==='spell')cue('attack')
 actionTime=performance.now()
 const msg={type:'action',action}
 const idx=['skillA','skillB','ultimate'].indexOf(action)
 const targeted=action==='rime'||action==='attack'||action==='spell'||(action==='power'&&world.self.power==='flare')||CLASSES[world.self.job].skills[idx]?.offensive
 if(targeted&&chosen!==null)msg.target=chosen
 // Skills share the realm’s basic-attack cooldown. Avoid sending a rejected follow-up.
 if(idx>=0||Object.hasOwn(shoreSpells,action)||action==='spell'||action==='power'&&world.self.power==='flare')lastCast=actionTime
 send(msg)
}
function resetKeys(){
 clearTimeout(queued);queued=null
 controller.x=controller.y=0;active.clear();stick.id=null;stick.x=stick.y=0;el('stick').firstElementChild.style.transform='none'
 orbiting=null;holdStrike=false;mouseRun=false;journey=null
 if(!world)lockedId=null
 show('tooltip',false)
 if(moving)send({type:'input',dx:0,dy:0,seq:++seq})
 moving=false;lastDir='';aim={dx:0,dy:0,sprint:false}
}
function steer(force=false){
 if(indoors.active()||compass.active)return
 if(!world||journal.active||terrace.active()||almanac.active()||voyage||document.hidden)return
 const key=(a,b)=>+(active.has(a)||active.has(b))
 const x=key('KeyD','ArrowRight')-key('KeyA','ArrowLeft')+stick.x+controller.x
 const y=key('KeyS','ArrowDown')-key('KeyW','ArrowUp')+stick.y+controller.y-(mouseRun?1:0)
 const f=Math.max(1,Math.hypot(x,y)),cs=Math.cos(renderer.yaw),sn=Math.sin(renderer.yaw)
 let sprint=!!key('ShiftLeft','ShiftRight')||Math.hypot(stick.x,stick.y)>.94||Math.hypot(controller.x,controller.y)>.94||mouseRun
 let dx=(x*cs+y*sn)/f,dy=(y*cs-x*sn)/f
 if(x||y)journey=null
 if(journey){
   const p=world.self,j=journey
   if(j.goal.kind&&near(j.goal.x,j.goal.y)<=j.goal.range-.12){
     visit(j.goal);return
   }
   if(j.goal.id&&nearest(p)?.id===j.goal.id&&near(j.goal.x,j.goal.y)<=j.goal.range-.18){
     journey=null;perform('interact')
   }else{
     while(j.steps.length&&near(j.steps[0].x,j.steps[0].y)<.39)j.steps.shift()
     const next=j.steps[0]
     if(next){
       const remaining=near(next.x,next.y)
       if(j.last!==next||remaining<j.best-.14){
         j.last=next;j.best=remaining;nextStop=performance.now()+6000
       }
     }
     if(!next||performance.now()>nextStop){
       if(j.goal.kind&&near(j.goal.x,j.goal.y)<=j.goal.range){visit(j.goal);return}
       if(j.goal.id&&nearest(p)?.id===j.goal.id)perform('interact')
       else if(j.steps.length)notice('Path blocked. Choose a closer spot.')
       journey=null
     }else{
       const to=j.steps[0],dist=near(to.x,to.y)
       // Decelerate for the final metre to handle a delayed steering interval.
       sprint=dist>3;const n=Math.max(dist,1.5)
       dx=(to.x-p.x)/n;dy=(to.y-p.y)/n
     }
   }
 }
 aim={dx,dy,sprint}
 const now=performance.now(),dir=[dx,dy,sprint].join('|')
 if((moving||dx||dy)&&(now-sentAt>=48||force&&dir!==lastDir||(!dx&&!dy&&moving))){
   sentAt=now;lastDir=dir;send({type:'input',...aim,seq:++seq})
 }
 moving=!!(dx||dy)
 if(world.spar?.state==='fight'){
   if(active.has('KeyF')||holdStrike)perform('attack')
   return
 }
 if(world.town&&active.has('KeyF')){if(now-lastCast>205){trail.strike();lastCast=now}}
 else if((active.has('KeyF')||holdStrike)&&!world.self.safe&&!world.town)perform('attack')
 else if(armed()&&autoStrike&&!journey&&!farming()&&!world.self.safe&&world.self.zone!=='arena'&&
    !lost&&document.hasFocus()&&!document.activeElement?.closest('input,textarea,select,[contenteditable],dialog')&&
    now-received<1000&&now-actionTime>140&&now-lastCast>525){
   const id=autoTarget(world.self,enemiesInRange(),lockedId,CLASSES[world.self.job].range)
   if(id!==null)perform('attack',id)
 }
}
// Compiling a large zone or waking a suspended tab can delay both messages and
// timers. Let queued data arrive before deciding that a connection went stale.
let stale=null
setInterval(()=>{
 const now=performance.now()
 if(!offline&&world&&socket?.readyState===1&&now-received>6000){
   if(stale?.stamp!==received||stale.ship!==socket)stale={stamp:received,ship:socket,since:now}
   else if(now-stale.since>900)socket.close()
 }else stale=null
 steer()
},50)
function predict(ms){
 const dt=Math.min(.095,Math.max(0,(ms-lastFrame)/1000)),p=world.self
 const motion=pace(p,aim.sprint)*(ms-received>350?0:dt)
 const k=1-Math.exp(-dt*11)
 let x=focus.x+aim.dx*motion+focus.ex*k,y=focus.y+aim.dy*motion+focus.ey*k
 if(p.skiff?channel(x,focus.y):walkable(x,focus.y,p.zone)&&!obstructed(world.town?.items,x,focus.y)&&passGate(x,focus.y,p.zone,p.keys))focus.x=x
 if(p.skiff?channel(focus.x,y):walkable(focus.x,y,p.zone)&&!obstructed(world.town?.items,focus.x,y)&&passGate(focus.x,y,p.zone,p.keys))focus.y=y
 focus.ex*=1-k;focus.ey*=1-k
 const foe=lockedId!==null&&!p.safe&&enemiesInRange().find(e=>e.id===lockedId)
 const self={...p,x:focus.x,y:focus.y,heading:foe?Math.atan2(foe.x-focus.x,foe.y-focus.y):moving?Math.atan2(aim.dx,aim.dy):null,state:moving&&p.state==='idle'?'walk':p.state}
 return {...world,sailing:voyage?Math.min(1,.01+(ms-voyage.start)/voyage.duration):0,self,players:world.players.map(q=>q.id===p.id?self:q),serverTime:world.serverTime+Math.max(0,Math.min(ms-received,300))}
}
const pages={KeyL:'class',KeyJ:'quest',KeyH:'help',KeyM:'map',KeyI:'pack',KeyC:'craft',KeyB:'market',KeyK:'skills'}
const casts={KeyV:'pvp',KeyE:'interact',KeyZ:'wave',Space:'jump'}
const shoreList=['spell','heal','power','skillA','skillB','ultimate','rime','gale','mend']
const shoreDefaults={KeyQ:'Fight / explore',KeyE:'Use',KeyI:'Inventory',KeyC:'Craft',KeyN:'Spell page',KeyO:'Cycle view',KeyY:'Modes & view',
 KeyW:'Forward',KeyS:'Back',KeyA:'Left',KeyD:'Right',ShiftLeft:'Sprint',Space:'Jump',KeyF:'Attack',KeyZ:'Wave',Tab:'Next target',
 KeyR:'Face north',KeyG:'Quality',KeyT:'Auto-strike',KeyL:'Class',KeyJ:'Journal',KeyH:'Help',KeyM:'Map',KeyB:'Market',KeyK:'Skills',KeyV:'Duel options',KeyU:'Enter building',
 Digit1:'Burst',Digit2:'Tonic',Digit3:'Power',Digit4:'Skill A',Digit5:'Skill B',Digit6:'Ultimate',Digit7:'Rimepin',Digit8:'Crosswind',Digit9:'Tide Mend'}
let stored='',write
/* @network */
try{stored=localStorage.getItem('lumina.shore.keys');write=v=>localStorage.setItem('lumina.shore.keys',v)}catch{}
/* @end */
const shoreKeys=bindings(shoreDefaults,shoreList,stored,v=>{try{write?.(v)}catch{}})
let shoreMode='explore',currentShore='',extraPage=false,deckStamp=''
const armed=()=>shoreMode==='fight'||shoreMode==='hunt'
function shoreSelect(mode){
 const p=world.self
 if(world.spar||p.zone==='arena')return notice('Finish the duel or leave the arena to change modes.')
 if(journal.active)journal.close()
 almanac.close();terrace.close();resetKeys()
 if(farming()&&!world.town&&(mode==='fight'||mode==='hunt')){
  go('expedition');return notice('Take the wilds route from Honeybell Harbor to fight.')
 }
 shoreMode=mode;lockedId=null
 if(mode==='hunt'){
  if(world.town)trail.cycle()
  else if(enemiesInRange().length)tabSelect(false)
  else notice('No prey nearby. Move closer and press '+shoreKeys.label('Tab')+'.')
 }else if(mode==='gather'){
  if(farming())el('gardenShortcut').click()
  else {
   const node=points.filter(q=>q.zone===p.zone&&(/^(ore|fish)/.test(q.id)||NODES.includes(q))&&!(p.nodes?.[q.id]>world.serverTime)).sort((a,b)=>near(a.x,a.y)-near(b.x,b.y))[0]
   if(node){pin=node;approach(node)}
   else notice('Look for ore or fish in Dawnwell.')
  }
 }else notice(mode==='explore'?'Exploring · Auto-strike paused':'Fight · Target with '+shoreKeys.label('Tab'))
 updateHUD()
}
function shoreDeck(){
 const p=world.self
 const combat=p.zone==='arena'||!!world.spar
 const order=combat?shoreList:shoreKeys.slots
 const start=extraPage&&!combat?3:0
 const stamp=[start,combat,order.join(','),farming(),shoreMode].join('|')
 if(stamp!==deckStamp){
  deckStamp=stamp
  text('wayButton',disciplines[shoreMode]+' ▾')
  el('guide').querySelector('span').textContent=farming()?'Guide':combat?'Modes':start?'Spells 2/2':'Spells 1/2'
  el('guide').querySelector('kbd').textContent=shoreKeys.label(farming()?'KeyH':combat?'KeyY':'KeyN')
  for(const [i,id] of order.entries()){
   const button=el(id)
   button.hidden=farming()||i<start||i>=start+6
   button.style.order=String(i+1)
   button.querySelector('kbd').textContent=shoreKeys.label('Digit'+(i+1))
  }
  for(const [id,key] of Object.entries({interact:'KeyE',attack:'KeyF',wave:'KeyZ',jumpBtn:'Space',pack:'KeyI',fieldBook:'KeyJ',fieldSkills:'KeyK'}))
   el(id).querySelector('kbd').textContent=shoreKeys.label(key)
  text('mapKey',shoreKeys.label('KeyM'))
 }
 if(!farming())for(const [k,d] of Object.entries(shoreSpells)){
  const left=Math.ceil(((p[k+'At']||0)-world.serverTime)/1000)
  el(k).querySelector('span').textContent=left>0?left+'s':d.name
  el(k).classList.toggle('cool',left>0)
 }
}
const compass=wayfinder(shoreKeys,{
 mode:()=>shoreMode,modes:()=>({explore:'Pause auto-strike',gather:farming()?'Garden beds':'Track resources',fight:farming()&&!world.town?'Route to the wilds':'Ready your weapon',hunt:'Find a target'}),
 camera:()=>renderer.cameraMode,setCamera:k=>notice('Camera · '+views[renderer.setCamera(k)]),
 spells:()=>{
  const p=world.self,[skillA,skillB,ultimate]=CLASSES[p.job].skills
  return {spell:{name:'Burst',detail:'Hit nearby enemies.'},heal:{name:'Tonic',detail:'Drink a healing tonic.'},power:POWERS.find(q=>q.id===p.power)||POWERS[0],skillA,skillB,ultimate,...shoreSpells}
 },
 select:shoreSelect,stop:resetKeys,changed(){deckStamp='';shoreDeck()},open:k=>openPanel(k==='bag'?'pack':k)
})
el('wayButton').onclick=()=>{if(world){almanac.close();terrace.close();compass.open()}}
el('guide').onclick=()=>{
 if(farming())return openPanel('help')
 if(world.spar||world.self.zone==='arena')return compass.open()
 extraPage=!extraPage;shoreDeck()
}
const moveKeys=['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','KeyF','ShiftLeft','ShiftRight']
function openPanel(name){
 if(voyage)return
 terrace.close();cue('open')
 if(farming()&&['quest','map','skills','pack','help','album'].includes(name)){
   journal.close();resetKeys();almanac.journal(name)
 }else journal.open(name)
}
for(const b of document.querySelectorAll('[data-panel]'))b.onclick=()=>openPanel(b.dataset.panel)
for(const b of document.querySelectorAll('[data-action]'))b.onclick=()=>perform(b.dataset.action)
el('quality').onclick=()=>{
 const mode=['auto','ultra','eco'][qualityIndex=(qualityIndex+1)%3]
 renderer.setQuality(mode);text('quality',mode[0].toUpperCase()+mode.slice(1))
}
window.addEventListener('blur',resetKeys)
window.addEventListener('pagehide',resetKeys)
window.addEventListener('orientationchange',resetKeys)

if(/Tesla|QtCarBrowser|automotive/i.test(navigator.userAgent))document.body.dataset.parkedBrowser='true'
document.addEventListener('visibilitychange',resetKeys)
addEventListener('keydown',e=>{
 if(e.defaultPrevented||e.isComposing||e.ctrlKey||e.altKey||e.metaKey)return
 if(e.code==='F3'&&world){e.preventDefault();if(!e.repeat)show('perf',el('perf').hidden);return}
 if(e.code==='Escape'&&!world&&!joining&&status==='auth'){el('back').click();return}
 if(!world&&offline&&e.code==='Enter'&&e.target===document.body){el('play').click();return}
 if(!world)return
 if(voyage||e.target.closest?.('input,textarea,select,[contenteditable],[role="textbox"]'))return
 const code=e.code==='Escape'?'Escape':shoreKeys.resolve(e.code)
 if((code==='KeyQ'||code==='KeyY')&&!e.repeat&&!journal.active){
  e.preventDefault()
  if(code==='KeyQ')shoreSelect(armed()?'explore':'fight')
  else{almanac.close();terrace.close();compass.open()}
  return
 }
 if(code==='Space'&&e.target.closest?.('button')&&(terrace.active()||almanac.active()))return
 if(almanac.active()||terrace.active()){
   if(code==='Escape'){e.preventDefault();almanac.close();terrace.close();return}
   if(moveKeys.includes(code)||pages[code]){almanac.close();terrace.close()}
   else return
 }
 if(code==='KeyV'&&world.self.zone!=='arena'&&!el('spar').hidden){
   e.preventDefault()
   if(!e.repeat&&!world.spar)el('spar-pick')?.click()
   return
 }
 if(world.town&&code==='Tab'){e.preventDefault();trail.cycle();return}
 if(pages[code]&&!e.repeat){e.preventDefault();openPanel(pages[code]);return}
 if(journal.active){
   if(code==='Escape'){e.preventDefault();journal.close()}
   return
 }
 if(code==='KeyO'&&!e.repeat){notice('Camera · '+views[renderer.cycleCamera()]);return}
 if(code==='KeyN'&&!e.repeat){el('guide').click();return}
 if(/^Digit[1-9]$/.test(code)){
  e.preventDefault()
  if(e.repeat||farming())return
  const i=Number(code.at(-1))-1
  if(world.spar||world.self.zone==='arena'){if(i<6)perform(shoreList[i]);return}
  if(i<3)extraPage=false
  if(i>=6)extraPage=true
  if(!armed())shoreMode='fight'
  shoreDeck();perform(shoreKeys.slots[i]);return
 }
 if(code==='KeyT'&&!farming()&&world.self.zone!=='arena'){if(!e.repeat)toggleAuto();return}
 if(code==='Tab'&&!farming()&&!el('cycleFoe').disabled){
   e.preventDefault()
   if(!e.repeat)tabSelect(e.shiftKey)
   return
 }
 if(code==='Escape'&&(lockedId!==null||journey||holdStrike)){lockedId=null;journey=null;holdStrike=false;steer(true);updateHUD();return}
 if(moveKeys.includes(code)||casts[code])e.preventDefault()
 if(e.repeat)return
 if(moveKeys.includes(code)){active.add(code);steer(true)}
 if(casts[code])perform(casts[code])
 if(code==='KeyR')renderer.setCamera('follow')
 if(code==='KeyG')el('quality').click()
 if(code==='Escape')openPanel('help')
})
addEventListener('keyup',e=>{if(active.delete(shoreKeys.resolve(e.code)))steer(true)})
// Hit testing selects an entity ID. Only the realm decides who can be hit,
// how far a cast reaches, and whether a nearby interaction is valid.
const isPerson=q=>q.kind==='friend'||['shop','craft','orra','bounty','scout','sage','tide'].includes(q.id)
function pointerHit(x,y,interactions){
 const zone=world.self.zone
 let best=null,score=Infinity
 const entities=interactions?points.filter(q=>q.zone===zone&&near(q.x,q.y)<24):enemiesInRange()
 for(const q of entities){
   const h=heightAt(q.x,q.y,zone)
   const size=interactions?(isPerson(q)?2.48:q.to?3.25:1.32):q.boss?3.9:q.kind?1.38:2.35
   const a=renderer.project(q.x,h,q.y),b=renderer.project(q.x,h+size,q.y)
   if(!a||!b||Math.abs(b[1]-a[1])<6)continue
   const w=Math.min(122,Math.max(18,Math.abs(b[1]-a[1])*(q.boss?.5:.38)))
   const dx=Math.abs((a[0]+b[0])/2-x)/w
   const dy=Math.abs((a[1]+b[1])/2-y)/(10+Math.abs(b[1]-a[1])/2)
   const tag=interactions&&tags.get(q.id)?.getBoundingClientRect()
   if(tag&&x>=tag.left&&x<=tag.right&&y>=tag.top&&y<=tag.bottom)return q
   const d=dx*dx+dy*dy*.65
   if(d<score&&d<1.18){score=d;best=q}
 }
 return best
}
function approach(goal){
 if(!goal)return
 if(goal.kind==='garden'&&inGarden(world.self)){visit(goal);return}
 const steps=route(world.self,goal)
 if(!steps){notice('No clear path from here.');return}
 journey={goal,steps}
 nextStop=performance.now()+Math.max(5200,1800+near(goal.x,goal.y)*600)
 lastDir='';steer(true)
}
function pointClick(e){
 const x=e.clientX,y=e.clientY
 if(terrace.active()){terrace.touch(x,y);return}
 const bed=world.self.zone==='harbor'?beds[bedAt(renderer.groundPick(x,y))]:null
 const point=bed||pointerHit(x,y,true)
 journey=null
 if(e.button===2&&point){approach(point);return}
 const foe=pointerHit(x,y,false)
 if(foe){
   lockedId=foe.id;updateHUD()
   if(!world.self.safe&&near(foe.x,foe.y)<=basicReach(CLASSES[world.self.job].range,foe))perform('attack')
   return
 }
 if(point){approach(point);return}
 if(e.button===2||farming()){
   const ground=renderer.groundPick(x,y)
   if(ground)approach(ground)
   else notice('Pick a walkable spot on the ground.')
 }else if(lockedId!==null){lockedId=null;updateHUD()}
 else if(!world.self.safe)perform('attack')
}
screen.oncontextmenu=e=>e.preventDefault()
function chord(e){
 if(world&&!journal.active&&!terrace.active()&&(e.buttons&3)===3&&orbiting){
   holdStrike=false;mouseRun=true;orbiting.span=100
   steer(true)
 }else if(mouseRun&&(e.buttons&3)!==3){mouseRun=false;steer(true)}
}
screen.onmousedown=chord
screen.onmouseup=chord
// A thumb on the movement pad does not own the camera. A second world
// contact zooms without ever generating an attack on release.
function holdPointer(node,id){try{node.setPointerCapture(id)}catch{}}
screen.onpointerdown=e=>{
 if(journal.active||voyage)return
 if(orbiting){
  if(world&&e.pointerType==='touch'&&!orbiting.second&&!terrace.active()){
   orbiting.span=100
   orbiting.second={id:e.pointerId,x:e.clientX,y:e.clientY}
   holdPointer(screen,e.pointerId)
  }
  return
 }
 orbiting={id:e.pointerId,x:e.clientX,y:e.clientY,span:0,button:e.button}
 holdPointer(screen,e.pointerId)
 const press=orbiting
 if(world&&!farming()&&e.button===0&&e.pointerType==='mouse'){
   setTimeout(()=>{
     if(press!==orbiting||journal.active||press.span>=6||!world)return
     const q=pointerHit(press.x,press.y,false)
     if(!q&&pointerHit(press.x,press.y,true))return
     if(q)lockedId=q.id
     if(!q&&lockedId===null&&world.self.safe)return
     press.held=true;holdStrike=true;journey=null;steer(true)
   },190)
 }
}
screen.onpointermove=e=>{
 const second=orbiting?.second
 if(second){
   const finger=e.pointerId===second.id?second:e.pointerId===orbiting.id?orbiting:null
   if(!finger)return
   const span=()=>Math.hypot(orbiting.x-second.x,orbiting.y-second.y)
   const previous=span()
   finger.x=e.clientX;finger.y=e.clientY
   renderer.zoom((previous-span())*.025)
   return
 }
 if(orbiting?.id!==e.pointerId){
   if(world&&!terrace.active()&&e.pointerType==='mouse'&&performance.now()-lastMouse>60){
     lastMouse=performance.now()
     screen.style.cursor=pointerHit(e.clientX,e.clientY,false)?'crosshair':pointerHit(e.clientX,e.clientY,true)?'pointer':'grab'
   }
   return
 }
 chord(e)
 const dx=e.clientX-orbiting.x,dy=e.clientY-orbiting.y
 orbiting.span+=Math.hypot(dx,dy)
 if(!world)avatar.yaw+=dx*.014
 else if(!terrace.active()&&orbiting.span>=6){if(almanac.active())almanac.close();renderer.orbit(dx,dy);screen.style.cursor='grabbing'}
 orbiting.x=e.clientX;orbiting.y=e.clientY
}
function releaseMouse(){
 const ran=mouseRun
 orbiting=null;holdStrike=false;mouseRun=false;screen.style.cursor='grab'
 if(ran)steer(true)
}
screen.onpointerup=e=>{
 if(orbiting?.second?.id===e.pointerId){orbiting.second=null;return}
 if(orbiting?.id!==e.pointerId)return
 const click=world&&orbiting?.id===e.pointerId&&orbiting.span<6&&!orbiting.held
 releaseMouse()
 if(click){if(almanac.active())almanac.close();pointClick(e)}
}
screen.onlostpointercapture=screen.onpointercancel=e=>{
 if(orbiting?.id===e.pointerId||orbiting?.second?.id===e.pointerId)releaseMouse()
}
screen.addEventListener('wheel',e=>{if(world&&!terrace.active()){e.preventDefault();renderer.zoom(.65*Math.sign(e.deltaY))}},{passive:false})
const pad=el('stick')
pad.onpointerdown=e=>{
 if(stick.id!=null||!world||voyage)return
 almanac.close();stick.id=e.pointerId;holdPointer(pad,e.pointerId);moveStick(e)
}
pad.onpointermove=e=>{if(stick.id===e.pointerId)moveStick(e)}
function releasePad(e){
 if(stick.id!==e.pointerId)return
 stick.id=null;stick.x=stick.y=0;pad.firstElementChild.style.transform='none';steer(true)
}
for(const event of ['pointerup','pointercancel','lostpointercapture'])window.addEventListener(event,releasePad,true)
function moveStick(e){
 const rect=pad.getBoundingClientRect(),x=(e.clientX-rect.left)/rect.width-.5,y=(e.clientY-rect.top)/rect.height-.5
 const n=Math.hypot(x,y),m=n<.04?Infinity:Math.max(.3,n)
 stick.x=x/m;stick.y=y/m
 pad.firstElementChild.style.transform='translate('+stick.x*34+'px,'+stick.y*34+'px)'
}
const near=(x,z)=>Math.hypot(world.self.x-x,world.self.y-z)
const point=id=>points.find(q=>q.id===id)
let target=null
const bar=(id,ratio)=>{el(id).style.width=Math.max(0,Math.min(100,ratio*100))+'%'}
let sparKey='',sparPicker=false,sparLast=0
const sparAction=(op,id,token=world?.spar?.token)=>{
 if(!world||offline)return
 if(op==='strike'||op==='burst'){
  if(performance.now()-sparLast<180)return
  sparLast=performance.now()
  cue('attack')
 }
 send({type:'spar',op,id,token})
}
function sparHUD(){
 const {spar:m,players,self:p}=world,box=el('spar')
 const available=!offline&&p.zone!=='arena'&&!p.skiff&&!p.ride&&!risky(p)&&!indoors.active()
 const peers=available&&!m?players.filter(q=>q.id!==p.id&&!q.skiff&&!q.ride&&!risky(q)&&near(q.x,q.y)<=14):[]
 el('hud').classList.toggle('sparring',m?.state==='fight')
 box.hidden=!m&&!peers.length
 if(box.hidden){sparKey='';sparPicker=false;return}
 if(m)sparPicker=false
 const key=m?m.token+'-'+m.state:sparPicker?'pick'+peers.map(q=>q.id).join(','):'invite'
 if(sparKey!==key){
  sparKey=key;box.replaceChildren()
  box.classList.toggle('compact',key==='invite')
  const label=(id,name)=>{
   const b=document.createElement('strong')
   b.id=id;b.textContent=name;box.append(b)
  }
  const btn=(txt,op,id)=>{
   const b=document.createElement('button')
   b.type='button';b.textContent=txt;b.id='spar-'+op+(id??'')
   b.onclick=()=>{
    if(op==='pick'){sparPicker=!sparPicker;sparHUD();return}
    sparAction(op,id,m?.token)
   }
   box.append(b)
  }
  if(!m){
   btn(sparPicker?'Close':'Duel · V','pick')
   if(sparPicker)for(const q of peers)btn('Ask '+q.name,'invite',q.id)
  }else if(m.state==='offer'){
   label('sparName',m.name+' asks · Want to duel?')
   btn('Yes','yes');btn('No','no')
  }else if(m.state==='waiting'){
   label('sparName','Asked '+m.name+' to duel')
   btn('Cancel','cancel')
  }else{
   label('sparName','')
   label('sparHealth','')
   btn('F · Strike','strike');btn('1 · Burst','burst');btn('2 · Guard','ward');btn('Leave','cancel')
  }
 }
 if(m?.state==='fight'){
  const other=players.find(q=>q.id===m.id)
  const d=other?Math.round(near(other.x,other.y)):0
  text('sparName',m.name+' · '+d+' m · '+(m.wait?'Ready in '+m.wait:m.seconds+'s'))
  text('sparHealth','You '+m.hp+(m.shield?' ◆':'')+'  /  Rival '+m.other+(m.guard?' ◆':''))
  text('spar-burst',m.burst?'Burst '+m.burst+'s':'1 · Burst')
  text('spar-ward',m.ward?'Guard '+m.ward+'s':'2 · Guard')
  el('spar-burst').disabled=!!m.wait||!!m.burst
  el('spar-ward').disabled=!!m.wait||!!m.ward
  el('spar-strike').disabled=!!m.wait
 }
}
function updateHUD(){
 if(currentShore!==world.self.zone){
  currentShore=world.self.zone;extraPage=false;shoreMode=farming()?'explore':'fight'
  if(compass.active)compass.close()
 }
 shoreDeck()
 sparHUD()
 const p=world.self
 const ferry=el('toHarbor'),caption=p.skiff?'Cannon battle':'Lumina Harbor'
 if(ferry.querySelector('span').textContent!==caption){
  ferry.querySelector('span').textContent=caption
  ferry.title=p.skiff?'Sail to open water for cannon battles':'Sail to Lumina Harbor'
  ferry.setAttribute('aria-label',ferry.title)
 }
 updateClass(world,renderer.project,heightAt)
 text('name',p.name);text('level',p.level);text('life',p.hp+' / '+p.maxHp)
 bar('hp',p.hp/p.maxHp);bar('xp',p.xp/p.xpNeeded)
 text('gold',p.gold);text('area',p.region)
 const inCourt=p.zone==='arena',duel=inCourt&&p.pvp
 if(!farming())text('safety',inCourt?(p.safe?'Safe court':'Duel active'):p.safe?'Sanctuary':['field','coast'].includes(p.zone)?'Wilderness':'Dungeon')
 el('safety').classList.toggle('wild',!p.safe)
 text('online',offline?'Solo · session only':world.players.length+' in zone')
 const cozy=farming()
 document.body.classList.toggle('island',cozy)
 for(const id of ['cozyStats','farmTravel','fieldBook','fieldSkills','islandBar'])show(id,cozy)
 show('targetTools',!cozy&&!inCourt)
 if(cozy&&p.farm){
   const f=p.farm,job=farmGoal(f)
   text('farmer',islands[p.zone].name)
   text('calendar',farmSeason(f)+' crops · Day '+f.day)
   text('shells',f.coins+' crystals')
   text('safety',risky(p)?'Raid zone':'Peaceful island')
   const destination=point(farmPin||job.id)||point('mira')
   target=onward(destination.id)
   const sailing=destination.zone!==p.zone
   text('taskTitle',farmPin?'Pinned · '+destination.name:job.title)
   text('objective',sailing?'Ferry to '+islands[destination.zone].name:farmPin?destination.verb:job.detail)
   text('walkTo',journey?.goal===target?'Walking…':sailing?'Ferry to '+islands[destination.zone].name:target.kind==='garden'?'Tend garden':near(target.x,target.y)<=target.range?target.verb:'Go to '+target.name)
   if(world.town){
     text('taskTitle',risky(p)?'Raid district':p.zone==='willow'?'Protected homestead':'Protected pier')
     text('objective',risky(p)?'Cross the blue line south to retreat.':p.zone==='willow'?'Open Build to place a home or grow crops.':'Beyond the line • PvP and looting')
     text('calendar',world.town.until?'Blackout • rebuilding':p.zone==='willow'?'Homestead':'City lights')
     text('shells',Math.round(p.x)+' E · '+Math.round(-p.y)+' N')
   }
   text('dockWalk','Ferry')
   show('wildWalk',p.zone==='harbor')
   show('dockWalk',target.kind!=='ferry')
 }else{
 const goal=questGoal(p)
 if(pin?.mainStory)pin=p.prime?null:{...goal,mainStory:true}
 else if(pin&&pin.zone===p.zone&&near(pin.x,pin.y)<1.35)pin=null
 let dest=pin||goal
 if(p.prime&&!pin)dest=p.zone==='field'?point('bounty'):point('orra')
 if(!pin&&p.keys===0&&p.quest===0&&p.zone==='field'&&p.y>3&&!goal.at)dest=point('orra')
 const turningIn=!pin&&p.quest===2&&p.zone==='field'&&near(-.95,9)<7&&p.keys>0
 if(turningIn)dest=point('orra')
 target=dest.zone&&dest.zone!==p.zone?nextGate(p.zone,dest.zone):dest
 if(!target)target=dest
 const dist=near(target.x,target.y)
 const qname=target.verb||target.name
 text('taskTitle',pin&&!pin.mainStory?'Wayfinder':p.prime?'Heart restored':'The Heart of Lumina')
 let tip=target.id==='orra'?'Speak to Orra':target.at?'Collect '+target.name:target.tier?'Defeat '+target.name:qname
 if(turningIn)tip='Return the scale to Orra'
 text('objective',tip+'  ·  '+Math.ceil(dist)+' m')
 }
 const dist=near(target.x,target.y)
 for(let i=0;i<4;i++){
   const node=el('sealrow').children[i],col=GUARDIANS[i].color
   if(node.dataset.done!==String(i<p.keys)){
     node.dataset.done=String(i<p.keys);node.style.backgroundColor=i<p.keys?col:''
     node.style.borderColor=col;node.title=GUARDIANS[i].key
   }
 }
 show('duel',inCourt&&!offline&&arenaSafe(p.x,p.y))
 text('duel',duel?'V · Leave duel mode':'V · Opt in to PvP')
 const closest=nearest(p)
 show('nearby',cozy&&!!closest&&!journey&&closest.id!==target.id)
 if(cozy&&closest)text('nearby',closest.kind==='garden'?'Tend garden':closest.verb)
 const available=enemiesInRange()
 const threat=available.filter(e=>e.windupAt&&near(e.x,e.y)<=e.range).sort((a,b)=>a.windupAt-b.windupAt)[0]
 const locked=lockedId===null?null:available.find(e=>e.id===lockedId)
 if(!locked&&lockedId!==null){lockedId=null;holdStrike=false}
 el('cycleFoe').disabled=!available.length
 cycleIds=locked?targetOrder(available,cycleIds,lockedId).map(q=>q.id):[]
 if(locked)text('lockLabel','Locked · '+(cycleIds.indexOf(lockedId)+1)+' / '+cycleIds.length)
 const automatic=armed()&&autoStrike&&!inCourt&&!journey?autoTarget(p,available,lockedId,CLASSES[p.job].range):null
 const enemy=locked||(!p.safe&&(available.find(q=>q.id===automatic)||threat||available.find(e=>near(e.x,e.y)<(e.boss||inCourt?12:8))))
 show('lockLabel',!!locked)
 show('boss',!!enemy);show('place',!enemy)
 show('bearing',!enemy&&!inCourt&&dist>3.5)
 text('direction',target.name+' · '+Math.ceil(dist)+' m')
 text('arrow','↑')
 el('arrow').style.transform='rotate('+(Math.atan2(target.x-p.x,p.y-target.y)+renderer.yaw)+'rad)'
 let hint=''
 if(enemy){
   const d=near(enemy.x,enemy.y),risk=!p.safe&&threat
   text('foe',enemy.name)
   bar('bhp',enemy.hp/enemy.maxHp)
   const range=basicReach(CLASSES[p.job].range,enemy)
   const label=risk?'Dodge · '+Math.max(0,(threat.windupAt-world.serverTime)/1000).toFixed(1)+' s':p.safe?'In sanctuary':d>7?'Move closer':d>range?'Burst in range':automatic!==null?'Auto-attack':'Hold F to cast'
   text('warning',label+'  ·  '+enemy.hp+' HP  ·  '+Math.ceil(d)+' m')
   el('telegraph').style.width=risk?Math.min(100,Math.max(0,100*(1-(threat.windupAt-world.serverTime)/1500)))+'%':'0%'
   el('boss').classList.toggle('danger',!!risk)
 }
 const touch=matchMedia('(pointer:coarse)').matches
 if(closest){
   const ready=closest.id==='fish'?p.fishAt:closest.id.startsWith('ore')?p.mineAt:p.nodes?.[closest.id]||0
   const seconds=Math.ceil((ready-world.serverTime)/1000)
   hint=(touch?'Action   ·   ':'E   ·   ')+closest.verb+(seconds>0?' in '+seconds+'s':'')
   if(closest.required>p.keys)hint='Sealed by Ancient Light — Requires '+GUARDIANS[closest.required-1].key
 }else if(cozy)hint=journey?'Following the trail · Move to stop':touch?'Tap to walk · Tap a neighbor to talk':'Click to walk   ·   E to follow your goal   ·   M for map'
 else if(inCourt)hint=offline?'PvP is available in the online realm':!duel?'Opt in with V at the outer rim':p.safe?'Enter the inner circle to duel':'Dueling · Return to the rim for safety'
 else if(!pin&&p.quest===0&&p.safe&&p.zone==='field'&&dist<8&&target.id==='orra'){
   hint=touch?'Walk to Orra · Tap Action':'Right-click Orra   ·   or walk with WASD and press E'
 }else if(!enemy&&target.at&&dist<10)hint='Step into the beam to claim your Keystone'
 else if(!enemy&&target.tier&&dist<=4&&!pin)hint='Waiting for the guardian…'
 else if(p.quest===1&&p.safe&&p.zone==='field'&&p.keys===0)hint='Follow the gold diamond north'
 text('hint',hint)
 el('interact').classList.toggle('hot',!!closest)
 el('attack').classList.toggle('hot',!!enemy&&!p.safe&&near(enemy.x,enemy.y)<=basicReach(CLASSES[p.job].range,enemy))
 const pow=POWERS.find(q=>q.id===p.power)||POWERS[0]
 el('powerIcon').setAttribute('href',p.power==='dash'?'#moon':p.power==='shield'?'#gem':'#sun')
 el('powerIcon').parentElement.style.color=pow.color
 el('power').title=pow.name+' · J to equip'
 for(const [key,until,label] of [['spell',p.spellAt,'Burst'],['heal',p.healAt,'Tonic ×'+p.potion],['power',p.powerAt,pow.name.split(' ')[1]]]){
   const left=Math.ceil((until-world.serverTime)/1000)
   text(key+'Label',left>0?left+'s':label)
   el(key).classList.toggle('cool',left>0)
 }
 drawRadar(p)
}
const radar=el('radar').getContext('2d')
function drawRadar(p){
 const c=radar,field=p.zone==='field'
 c.save();c.setTransform(7.8,0,0,7.8,160,160)
 const dot=(x,y,r,col)=>{c.fillStyle=col;c.beginPath();c.arc(x,y,r,0,2*Math.PI);c.fill()}
 // A beveled roof and a small door distinguish houses from map pins.
 const roof=(x,y,r)=>{
   if(Math.abs(x-p.x)>21+r||Math.abs(y-p.y)>21+r)return
   c.save();c.translate(x,y);c.scale(r*.82,r*.82)
   c.fillStyle='#082734';c.fillRect(-1,-.7,2,1.6)
   c.fillStyle='#eed3a0';c.fillRect(-.78,-.6,1.56,1.22)
   c.fillStyle='#694333';c.fillRect(-.18,.19,.36,.48)
   c.strokeStyle='#492e2d';c.fillStyle='#c97048';c.lineWidth=.17
   c.beginPath();c.moveTo(-1.16,.03);c.lineTo(-.8,-1);c.lineTo(.82,-1);c.lineTo(1.16,.03);c.closePath()
   c.fill();c.stroke();c.fillStyle='#ffd38d';c.fillRect(-.79,-.93,1.58,.14)
   c.restore()
 }
 c.fillStyle=field?'#344f43':'#2f2946';c.fillRect(-22,-22,44,44)
 c.save();c.translate(-p.x,-p.y)
 if(farming()){
   const [left,top,right]=islands[p.zone].bounds
   c.fillStyle='#175877';c.fillRect(-150,-150,300,300)
   c.fillStyle='#47b7ba';c.fillRect(left-1,top-1,right-left+2,23-top)
   c.fillStyle='#e0c77e';c.fillRect(left-.44,top-.44,right-left+.88,21.88-top)
   c.fillStyle=p.zone==='frost'?'#64859c':p.zone==='sun'?'#9d7a46':p.zone==='mist'?'#415465':p.zone==='bloom'?'#618659':'#356e60'
   c.fillRect(left,top,right-left,21-top)
   c.fillStyle='#b0996a';c.fillRect(-1.6,top,3.2,29-top);c.fillRect(left,.2,right-left,1.6)
   for(const [x,y,r,kind] of buildings[p.zone]){
     if(kind==='fountain'){dot(x,y,r,'#ecd091');dot(x,y,r*.75,'#48cfdb')}
     else roof(x,y,r)
   }
   if(world.town){
     if(p.zone!=='willow'){c.fillStyle='#71f9ff';c.fillRect(left,11.8,right-left,.4)}
     for(const q of world.town.items)if(q.hp)dot(q.x,q.y,q.city?1.05:.68,q.wild?'#ffdc94':q.tree?'#97d997':q.owner===p.id?'#47f9ec':q.npc?'#ff7854':'#d0ace9')
   }
   for(const q of sites(p.zone))if(!world.spent?.includes(q.id))dot(q.x,q.y,.79,({Cedar:'#adff95',Hart:'#ffc387',Obsidian:'#deaeff',Shoal:'#68ffff'})[q.type])
   if(target&&!p.skiff){
     c.strokeStyle='#ffe695';c.lineWidth=.3;c.setLineDash([.65,.55])
     c.beginPath();c.moveTo(p.x,p.y)
     for(const s of journey?.steps||[])c.lineTo(s.x,s.y)
     c.lineTo(journey?.goal.x??target.x,journey?.goal.y??target.y);c.stroke();c.setLineDash([])
   }
 }else if(field){
   c.fillStyle='#446b55';c.fillRect(-11,0,29,21)
   c.fillStyle='#205467';c.fillRect(-42,-100,31,180);c.fillRect(-11,-34,30,10)
   c.fillStyle='#ae9661';c.fillRect(-1,-76,2,128);c.fillRect(-11,1,64,2)
   c.fillRect(-6,13,12,2)
   for(const [x,y] of groves)if(near(x,y)<22)dot(x,y,.91,'#213f39')
   for(const [x,y] of huts)roof(x,y,2.48)
 }else if(p.zone==='arena'){dot(0,0,13,'#182e48');dot(0,0,9,'#723951')}
 else if(p.zone==='coast'){c.fillStyle='#2b6172';c.fillRect(-11,-78,78,130);dot(0,7,13,'#328776')}
 else{c.fillStyle='#564869';c.fillRect(-12,-42,24,54)}
 for(const o of points)if(o.zone===p.zone){
   if(o.kind==='garden'){dot(o.x,o.y,.67,'#d59859');continue}
   if(o.kind==='ferry'){dot(o.x,o.y,1.6,'#6ceafa');continue}
   if(o.kind==='expedition'){dot(o.x,o.y,1.5,'#ffc393');continue}
   dot(o.x,o.y,1.15,'#16252b');dot(o.x,o.y,.75,o.to?'#b894ff':o.id==='fish'||o.id.startsWith('vein')?'#74dbff':'#ffeda0')
 }
 for(const e of world.enemies)if(e.alive){
   dot(e.x,e.y,e.boss?1.63:1.08,'#382428');dot(e.x,e.y,e.boss?1.19:.73,'#ff8364')
 }
 for(const q of world.players)if(q.id!==p.id)dot(q.x,q.y,1,'#58ffe0')
 if(lockedId!==null){
   const q=(p.zone==='arena'?world.players:world.enemies).find(o=>o.id===lockedId)
   if(q){
     // The gold ring stays on the rim when the target is beyond radar range.
     const k=Math.min(1,17.6/Math.max(.01,near(q.x,q.y)))
     c.beginPath();c.arc(p.x+(q.x-p.x)*k,p.y+(q.y-p.y)*k,1.88,0,Math.PI*2)
     c.lineWidth=.72;c.strokeStyle='#382428';c.stroke()
     c.lineWidth=.39;c.strokeStyle='#ffe684';c.stroke()
   }
 }
 c.restore()
 const edge=c.createRadialGradient(0,0,8,0,0,20.5)
 edge.addColorStop(0,'#96f5c40c');edge.addColorStop(.72,'#06203a26');edge.addColorStop(1,'#031024bb')
 dot(0,0,20.6,edge)
 c.save();c.strokeStyle='#ffdf9dcd'
 for(let i=0;i<64;i++){
   c.lineWidth=i%4?.19:.31
   c.beginPath();c.moveTo(0,20.45);c.lineTo(0,i%4?19.71:18.99);c.stroke();c.rotate(Math.PI/32)
 }
 c.restore()
 dot(0,-16.8,2.37,'#0a2536')
 c.fillStyle='#ffdfa1';c.font='bold 3.2px serif';c.textAlign='center';c.fillText('N',0,-15.68)
 if(target&&near(target.x,target.y)>1){
   const x=target.x-p.x,y=target.y-p.y,k=Math.min(1,14.1/Math.hypot(x,y))
   c.save();c.translate(x*k,y*k);c.rotate(Math.PI/4)
   c.fillStyle='#1f292b';c.fillRect(-1.64,-1.64,3.28,3.28)
   c.fillStyle='#ffce54';c.fillRect(-1.24,-1.24,2.48,2.48);c.restore()
 }
 c.rotate(-renderer.yaw)
 c.fillStyle='#fff7d8';c.strokeStyle='#071428';c.lineWidth=.52
 c.beginPath();c.moveTo(0,-2.89);c.lineTo(1.82,1.87);c.lineTo(0,.93);c.lineTo(-1.82,1.87);c.closePath();c.fill();c.stroke()
 c.fillStyle='#f3b65a';c.beginPath();c.moveTo(0,-2.1);c.lineTo(1.38,1.35);c.lineTo(0,.67);c.closePath();c.fill()
 c.restore()
}
function drawLabels(){
 const shown=new Set()
 function tag(key,x,h,z,label,highlight=false){
   const xy=renderer.project(x,h,z)
   if(!xy||xy[0]<0||xy[0]>innerWidth||xy[1]<15||xy[1]>innerHeight)return
   shown.add(key)
   let item=tags.get(key)
   if(!item){item=document.createElement('span');tags.set(key,item);el('tags').append(item)}
   if(item.textContent!==label)item.textContent=label
   item.classList.toggle('target',highlight)
   item.style.left=xy[0]+'px';item.style.top=xy[1]+'px'
 }
 const p=world.self

 for(const q of renderer.couriers||[])if(near(q.x,q.y)<3.2)tag(q.id,q.x,2.33,q.y,q.message,true)
 for(const q of sites(p.zone))if(!(q.type==='Bell'&&p.tasks?.tides?.bells?.includes(p.zone))&&near(q.x,q.y)<9&&!world.spent?.includes(q.id))tag('trail'+q.id,q.x,q.type==='Cedar'?4.4:2.6,q.y,q.type+(near(q.x,q.y)<3?' · Trail':''),true)
 for(const q of world.town?.items||[])if(near(q.x,q.y)<7&&(q.hp||q.carcass)&&!q.tree)
   tag('lot'+q.id,q.x,q.city&&!q.npc?3.6:2.25,q.y,q.carcass?'Skin · '+q.kind:(q.ownerName?q.ownerName+' · ':'')+(q.crop||q.kind)+(q.hp<q.max?' · '+q.hp:''))
 for(const q of world.players)if(q.voice)tag('voice'+q.id,q.x,heightAt(q.x,q.y,q.zone)+3.6,q.y,q.voice,true)
 for(const q of points){
   if(q.zone!==p.zone||near(q.x,q.y)>(q.id==='orra'?12:q.to?10:q.id.startsWith('vein')?4:8))continue
   if(q.to&&q.required>p.keys&&near(q.x,q.y)<5){
     tag(q.id,q.x,heightAt(q.x,q.y,q.zone)+3.46,q.y,'Sealed by Ancient Light — Requires '+GUARDIANS[q.required-1].key,true);continue
   }
   const tracked=target&&q.x===target.x&&q.y===target.y
   if(q.kind==='garden'&&!tracked&&q!==nearest(p))continue
   if(q.kind==='ferry'&&near(q.x,q.y)<=q.range)continue
   tag(q.id,q.x,heightAt(q.x,q.y,q.zone)+(q.kind==='garden'?.95:q.kind==='friend'?2:q.to?3.42:['orra','craft','shop','bounty','tide','scout','sage'].includes(q.id)?2.69:1.87),q.y,(tracked?'◆  ':'')+q.name,tracked)
 }
 for(const d of p.drops)if(d.zone===p.zone&&d.tier&&near(d.x,d.y)<20)tag('key'+d.id,d.x,heightAt(d.x,d.y,d.zone)+2.23,d.y,'◆  '+GUARDIANS[d.tier-1].key,true)
 for(const q of world.players)if(q.id!==p.id&&near(q.x,q.y)<25)tag(q.id,q.x,heightAt(q.x,q.y,q.zone)+2.47,q.y,(q.pvp?'⚔  ':'')+q.name)
 for(const [id,item] of tags)if(!shown.has(id)){item.remove();tags.delete(id)}
}
let perfStart=0,perfCount=0
function pollController(ms){
 let pad
 try{pad=navigator.getGamepads?.()?.[0]}catch{}
 if(!pad){controller.x=controller.y=0;controller.buttons=[];return}
 const pressed=pad.buttons.map(v=>v.pressed),i=pressed.findIndex((v,i)=>v&&!controller.buttons[i])
 controller.buttons=pressed
 const root=compass.active?el('wayfinder'):journal.active?document.querySelector('dialog[open]'):almanac.active()?shop:null
 if(root){
  if(i>=0)menuPad(root,i,()=>{if(compass.active)compass.close();else if(journal.active)journal.close();else almanac.close()})
  return
 }
 if(terrace.active()||indoors.active()||voyage){
  if(i===1){if(terrace.active())terrace.close();else if(indoors.active())document.querySelector('#interiorExit')?.click()}
  return
 }
 const axis=i=>Math.abs(pad.axes[i]||0)>.18?pad.axes[i]:0
 controller.x=axis(0);controller.y=axis(1)
 const dt=Math.min(.06,Math.max(0,(ms-lastFrame)/1000))
 if(axis(2)||axis(3))renderer.orbit(380*dt*axis(2),280*dt*axis(3))
 if(i<0)return
 if(i===0)perform(!farming()&&armed()&&!world.self.safe?'attack':'interact')
 else if(i===1)perform('jump')
 else if(i===2)shoreSelect(armed()?'explore':'fight')
 else if(i===5){if(world.town)trail.cycle();else if(!farming())tabSelect(false)}
 else if([3,4,7].includes(i)&&!farming()){
  const offset=world.spar||world.self.zone==='arena'?0:extraPage?6:0
  const keys=world.spar||world.self.zone==='arena'?shoreList:shoreKeys.slots
  perform(keys[offset+[3,4,7].indexOf(i)])
 }else if(i===8)openPanel('map')
 else if(i===9)compass.open()
 else if(i===11)perform('interact')
 else if(i===12)el('guide').click()
 else if(i===13)openPanel('craft')
 else if(i===14)openPanel('pack')
 else if(i===15)notice('Camera · '+views[renderer.cycleCamera()])
}
function frame(ms){
 if(lost)return
 if(world&&!document.hidden)pollController(ms)
 if(!document.hidden && !compass.active && !el('adultGate').open && !document.documentElement.classList.contains('crossing') && !indoors.frame(world,ms)){
   renderer.render(world?predict(ms):null,ms/1000,avatar,target,lockedId,journey?.goal)
   if(world){
     if(terrace.active())terrace.locate()
     else drawLabels()
     if(!el('perf').hidden){
       perfCount++
       if(ms-perfStart>900){
         text('perf',Math.round(perfCount*1000/(ms-perfStart))+' FPS  ·  '+screen.width+' × '+screen.height+'  ·  '+world.self.x.toFixed(1)+', '+world.self.y.toFixed(1))
         perfCount=0;perfStart=ms
       }
     }else{perfCount=0;perfStart=ms}
   }
 }
 lastFrame=ms
 requestAnimationFrame(frame)
}
screen.addEventListener('webglcontextlost',e=>{
 e.preventDefault();lost=true;resetKeys();text('loadingText','Graphics interrupted. Restoring the scene…');show('load',true)
})
screen.addEventListener('webglcontextrestored',()=>{
 try{
   renderer=createRenderer(screen)
   lost=false;show('load',false);qualityIndex=0;text('quality','Auto')
   requestAnimationFrame(frame)
 }catch{ text('loadingText','Graphics recovery failed. Reload to restart the scene.') }
})
// The modal remains blocking until a player explicitly confirms the age rule.
// It never records a birth date and is skipped for already confirmed sessions.
function requireAdult(){
 const gate=el('adultGate')
 if(!offline)el('age').checked=false
 if(!gate.open)gate.showModal()
 gate.oncancel=e=>e.preventDefault()
 el('declineAdult').onclick=()=>{
   if(offline){lost=true;gate.close();document.body.textContent='Lumina closed. You may close this tab.';return}
   location.replace('/arcade/')
 }
 return new Promise(resolve=>{
   el('acceptAdult').onclick=()=>{
     if(!offline)el('age').checked=true
     gate.close();resolve()
   }
 })
}
async function boot(){
 try{
   renderer=createRenderer(screen)
   if(offline||!inbound)renderer.render(null,0,avatar)
 }catch(err){
   console.error('Scene setup failed',err.message)
   text('loadingText','Unable to open the 3D scene. Enable WebGL 2 and hardware acceleration, then reload.')
   return
 }
 show('load',false);show('tools',true)
 page('landing');if(!offline)locking(true)
 requestAnimationFrame(frame)
 if(offline)await requireAdult()
/* @network */
 if(offline)return
 if(inbound){
   history.replaceState(history.state,'',base)
   const port=approachURL.searchParams.get('port')
   if(['harbor','shoal','bloom','mist','sun','frost','willow'].includes(port))landingPort=port
   crossing(true)
 }
 try{
   let current=await api('me')
   if(!current.player){
     await requireAdult()
     if(current.needsAge){
       try{await api('portal',{confirmSession:true,age18:true})}
       catch(error){if(error.status!==401)throw error}
       current=await api('me')
     }
   }
   if(current.portal){
     usePortal()
   }
   locking(false)
   if(inbound&&current.player&&status==='landing'&&!epoch){
     chooseSaved(current.player,current.characters)
     join('nine')
     return
   }
   landingPort=''
   crossing(false)
   if(current.portal&&current.email&&current.needsCharacter&&!epoch)return emailSession(current)
   if(current.player&&status==='landing'&&!epoch)chooseSaved(current.player,current.characters)
 }catch{landingPort='';crossing(false);text('message','Realm unavailable. Check the connection and reload.')}
/* @end */

}
boot()
