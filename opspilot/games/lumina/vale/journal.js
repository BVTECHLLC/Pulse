import {treasureArt} from './treasures.js'
import {releaseTitle} from './release.js'
// The journal is a read-only view of realm snapshots. Trades, deliveries and
// recipes send intent to the realm and wait for the server to change the bag.
import {islands} from './archipelago.js'
import {region,shore,huts,groves,walkable,quayHouses,coastTrees,mirrorHouses} from './atlas.js'
import {ZONES,CAMPS,GUARDIANS,POWERS,MISSIONS,NODES,HEROES,types,spawns,questGoal,nextGate} from './luminaConfig.js'
import {points} from './points.js'
import {CLASSES} from './classes.js'
import {ITEMS, BUY, SELL, RECIPES, bounty} from './catalog.js'

const pages = {
  quest:['Quests','The Heart of Lumina'], class:['Class','Class spellbook'],
  pack:['Pack','Traveler’s pack'], craft:['Craft','Workshop'], shop:['Shop','Village shop'],
  market:['Market','Player market'], bounty:['Bounty','Bounty board'], skills:['Skills','Field skills'],
  map:['Map','Wayfinder’s atlas'], help:['Guide','Field guide']
}
const drawings = {
  class:'M2 6q6-3 12 2 6-5 12-2v17q-6-3-12 1-6-4-12-1ZM14 8v16M5 13l3-5 3 5-3 5ZM17 12l6-2m-6 6 6-2m-6 6 6-2',
  starfall:'M3 18 18 3m-2 16L25 10M9 11l3 5 6 2-6 2-3 6-2-6-6-2 6-2Zm9-2 3-6 2 4 4 2-4 2-2 4Z',
  tempest:'M3 10q1-5 7-3 4-7 9-1 6-1 7 5 0 4-5 4h-3m-13 0q-3 0-2-5M13 10h5l-4 6h4L9 27l3-9H8Z',
  burst:'M14 2l1 5m10 1-4 3m-3 11 4 4M8 22l-4 4M3 8l4 3m7-5 2 6 7 2-7 3-2 7-2-7-7-3 7-2Z',
  beacon:'M13 2l9 5-8 5-5-4-4 2V5l4-2 4 2ZM5 10v16m7-10 4-1m-2 5 6-3m-4 8 10-5',
  citadel:'M2 6h3v3h3V6h3v6h6V6h3v3h3V6h3v6l-2 2v10H4V14l-2-2Zm9 18v-5a3 3 0 0 1 6 0v5M8 15v1m12-1v1',
  crescent:'M22 3Q10 7 11 15q1 5 7 6 6 0 8-3A12 12 0 1 1 22 3ZM19 8l1 3 4 1-4 1-1 4-1-4-3-1 3-1Z',
  sprout:'M14 26V11m0 10Q3 21 2 10q12 0 12 11Zm0 0q0-11 12-11-1 11-12 11ZM14 1l2 4 4 1-4 2-2 4-2-4-4-2 4-1Z',
  bloom:'M14 11q-8-4 0-10 8 6 0 10Zm0 6q8 4 0 10-8-6 0-10ZM11 14q-4 8-10 0 6-8 10 0Zm6 0q4-8 10 0-6 8-10 0Zm-3-3 3 3-3 3-3-3ZM4 4l4 4m12 12 4 4M4 24l4-4M20 8l4-4',
  tide:'M14 2v8m-4-4h8M2 22q7-1 9-7 5-8 14-2-6 0-6 5t7 4Q14 29 2 22Zm5-6-4-2m15 8q-4-2-2-5',
  quest:'M14 1l4 7-4 14-4-14ZM11 8h7M9 5L3 8l4 10 7 8 7-8 4-10-6-3M4 9l4 2m16-2-4 2M14 1v-1',
  flare:'M14 2l2 7 7-3-3 6 6 2-6 3 3 6-7-3-2 7-2-7-7 3 3-6-6-3 6-2-3-6 7 3ZM14 10l3 4-3 4-3-4Z',
  shield:'M14 2q4 4 10 4v6q0 8-10 14Q4 20 4 12V6q6 0 10-4ZM14 7l5 6-5 8-5-8ZM14 10v8',
  dash:'M3 7h10L9 11H3m-2 6h6l-3 4H2m7-6L21 2l-4 10h8L9 26l6-11Z',
  lock:'M5 12h18v13H5Zm3 0V8a6 6 0 0 1 12 0v4m-6 4v5',
  portal:'M7 24V12a7 7 0 0 1 14 0v12M4 21H1m26 0h-3M14 2V0M7 4 4 2m17 2 3-2M3 25h22M14 9l2 5-2 6-2-6Z',
  lumen:'M14 2l6 7-6 17-6-17ZM8 9h12M14 2v24M4 13l-2 3 6 7m16-10 2 3-6 7M21 3h5m-2 2V1',
  arena:'M5 3l4 2 11 12-3 3L5 9ZM23 3l-4 2-4 4 4 4 4-4ZM6 16l6 6M3 25l6-6M16 22l6-6m-3 3 6 6M8 18l4-4',
  pack:'M9 7V5a5 3 0 0 1 10 0v2M5 8q9-3 18 0l2 6-4 2v8q-7 2-14 0v-8l-4-2ZM6 15q8 4 16 0M12 16h4v4h-4ZM7 10l1 2m13-2-1 2M3 17v5h4m18-5v5h-4',
  craft:'M3 13h22q-1 6-8 6v3l4 3H7l4-3v-3c-5 0-7-1-8-6Zm3 3h9M6 5l5-3 6 5-5 4Zm9 5 5 3m-1-6 3-4m0 6 4-1',
  shop:'M3 10l3-7h16l3 7m-22 0a3 3 0 0 0 6 0q2 6 5 0 3 6 5 0a3 3 0 0 0 6 0M5 14v10h18V14M10 3l-1 7m5-7v7m4-7 1 7M4 18h20m-14 3h8',
  market:'M14 3v21M5 25h18M4 8l19-3M6 8l-4 9h8Zm16-2-4 9h8ZM2 17q4 7 8 0m8-2q4 7 8 0M12 4l2-3 2 3-2 3Z',
  bounty:'M7 4h15a3 3 0 0 1 0 6h-2m-14 10V7a3 3 0 0 0-6 0v3h6m16-6q-2 1-2 4v12M3 20h13a3 3 0 0 0 6 0h-2M3 20q-1 5 3 5h13q3 0 3-5M13 8l1 3 3 1-3 1-1 3-1-3-3-1 3-1Z',
  skills:'M14 3l2 9 9 2-9 2-2 9-2-9-9-2 9-2ZM4 11Q5 5 11 4m6 0q6 1 7 7m0 6q-1 6-7 7m-6 0q-6-1-7-7M7 7l2 2m10 0 2-2M7 21l2-2m10 0 2 2',
  map:'M3 7l7-4 8 4 7-4v18l-7 4-8-4-7 4ZM10 3v7m8-3v3m-8 11v-4m8 8v-5M6 16c4-10 6 6 14-5M19 9l3 3m0-3-3 3',
  help:'M14 8q-5-5-12-3v17q8-2 12 2 4-4 12-2V5q-7-2-12 3v16M5 10l6 1m-6 3 6 1m-6 3 3 .5M17 11l6-1m-6 5 6-1m-6 5 3-.5',
  gold:'M13 3a11 11 0 1 1-1 0ZM14 6l6 8-6 8-6-8ZM14 10v8M3 12l2 2m18 0 1 2',
  pin:'M14 26q-9-10-9-15a9 9 0 0 1 18 0q0 5-9 15ZM14 6l1.5 3.5L19 11l-3.5 1.5L14 16l-1.5-3.5L9 11l3.5-1.5Z',
  close:'M6 6l16 16M6 22 22 6',
  arrow:'M2 14h23m-7-7 7 7-7 7M4 10l5 4-5 4',
  fish:'M2 14Q10 4 21 12l5-4-1 6 1 6-5-4Q10 24 2 14Zm7-4q4 4 0 8m-3-4h.2M9 9l3-4 6 5m-6 9 4 3 1-4M13 14l5-1',
  ore:'M2 22l3-8 7-4 3 4 5-10 5 7-1 9-6 4-8-2ZM5 14l6 3 4-3 3 10M10 22l1-5m5-2 7 1 2-5M5 8l1-3 3-1-3-1',
  scale:'M14 25Q3 20 4 9L14 2l10 7q1 11-10 16Zm0-4Q8 18 8 11l6-5 6 5q0 7-6 10Zm0 0V6M9 14l5 3 5-3',
  pearl:'M4 19Q2 8 6 7q0-4 5-2 3-4 6 0 5-2 5 2 4 1 2 12M4 19q10 8 20 0l-6 6h-8ZM8 17a6 6 0 1 1 12 0q-6 5-12 0Zm3-3q1-2 3-2M7 11 4 9m16 2 3-2',
  brew:'M10 3h8v4h-8ZM11 7v4a8 8 0 1 0 6 0V7M7 16q4-3 7 0 4 4 7 0m-9 3 2 2m10-9v-4m-2 2h4',
  sword:'M4 24l2 1 5-7 12-11 1-5-5 1L8 15l-6 6Zm2-12 10 10m-9-7 5 6m-1-5L21 6',
  gem:'M3 10l6-6h10l6 6-11 15ZM3 10h22M9 4l1 6 4 15 4-15 1-6m-9 6 4-6 4 6',
  essence:'M14 2q0 6-5 10-5 6 0 11 5 5 10 0t2-11q-2 6-4 4 2-7-3-14ZM14 24q-6-4 0-9 7 6 0 9ZM4 4v5m-2-2h4m16-5v4m-2-2h4',
  shard:'M3 7l6 6 5-10 5 10 6-6-4 14H7ZM8 24h12M14 11l2 4-2 3-2-3Z',
  bell:'M4 20q5-6 4-10 6-12 12 0-1 4 4 10Zm7 3q3 5 6 0M14 5V2M6 17h16M14 8l2 4-2 3-2-3Z',
  moth:'M13 11Q-1-3 3 12l6 3q-8 6-3 10l7-7h2l7 7q5-4-3-10l6-3q4-15-10-1ZM14 9v11m0-10-3-7m3 7 3-7M7 10l3 2m11-2-3 2',
  mine:'M4 23l11-13m-8 15 11-13M3 6Q14 1 25 17l-2 4q-6-12-20-13Zm13-1 2-3 3 2-2 3M9 4l4 5',
  antlers:'M13 24l-5-6-1-6 7 2 7-2-1 6-5 6Zm-2-7 1 1m5-1-1 1M10 12C2 10 2 4 3 2m15 10c8-2 8-8 7-10M7 10V4m14 6V4M3 7l-2-1m24 1 2-1',
  plant:'M5 25Q9 17 22 6M7 21C5 5 16 8 24 3q0 19-17 18ZM12 15v-4m4 1h4',
  compass:'M14 3a11 11 0 1 1-.1 0M19 8l-3 8-8 4 4-8ZM12 12l4 4m-2-13v2m0 18v2M3 14h2m18 0h2',
  door:'M13 4H5v20h8m-3-10h15m-6-6 6 6-6 6',
  check:'M4 14l6 7L24 6'
}
function el(tag, css, copy) {
  const node=document.createElement(tag)
  if (css) node.className=css
  if (copy!=null) node.textContent=copy
  return node
}
function svg(tag, attrs) {
  const node=document.createElementNS('http://www.w3.org/2000/svg',tag)
  for(const [k,v] of Object.entries(attrs))node.setAttribute(k,String(v))
  return node
}
function icon(name) {
  const out=svg('svg',{viewBox:'0 0 28 28','aria-hidden':true})
  out.append(svg('path',{d:drawings[name]||drawings.gem}))
  return out
}
// A faceted crystal inside two gold orbits. Each quest segment uses the
// guardian color from the shared realm data, including on the printed map.
function crystal(color) {
  const orb=svg('svg',{viewBox:'0 0 124 124',class:'jr-prism','aria-hidden':'true',color})
  const add=(d,fill,stroke='none',opacity=1)=>orb.append(svg('path',{d,fill,stroke,opacity}))
  orb.append(svg('circle',{cx:62,cy:62,r:48,stroke:'currentColor',opacity:.32}),
    svg('circle',{cx:62,cy:62,r:43,stroke:'currentColor','stroke-dasharray':'2 7',opacity:.55}),
    svg('ellipse',{cx:62,cy:62,rx:59,ry:20,stroke:'#f8da8d',opacity:.55,transform:'rotate(-32 62 62)'}))
  add('M62 3l5 10-5 10-5-10ZM62 121l5-10-5-10-5 10Z','#ffe598')
  add('M62 18 84 44 78 82 62 103 46 82 40 44Z','currentColor','#e7f7ff')
  add('M62 18 54 47 40 44Z M54 47 70 47 62 103Z','#fff','none',.55)
  add('M62 18 70 47 84 44Z M40 44 46 82 62 103 54 47Z','#0d213f','none',.42)
  add('M78 82 84 44 70 47 62 103Z','#0d213f','none',.18)
  add('M62 18 54 47 62 103 70 47ZM40 44l14 3h16l14-3','none','#ecfeff',.78)
  add('M30 24l2 6 6 2-6 2-2 6-2-6-6-2 6-2ZM89 71l3 10 9 3-9 3-3 10-3-10-9-3 9-3ZM94 26l1 4 4 1-4 1-1 4-1-4-4-1 4-1Z','#fff')
  return orb
}
function crystals(n) {return format(n)+' crystal'+(n===1?'':'s')}
function symbolFor(t) {
  if(t.id==='prime')return 'quest'
  if(t.to)return t.to==='arena'?'arena':'portal'
  if(t.amount)return 'lumen'
  if(t.title)return 'bounty'
  return titles[t.id]||'pin'
}

function button(label, css, fn, glyph) {
  const b=el('button',css)
  b.type='button'
  if(glyph)b.append(icon(glyph))
  if(label)b.append(el('span','',label))
  else b.setAttribute('aria-label',glyph==='close'?'Close journal':glyph)
  b.onclick=fn
  return b
}
function write(n,v) { if(n.textContent!==String(v))n.textContent=v }
function label(k) {return ITEMS[k]||k}
function itemArt(k) {
  if(drawings[k])return k
  if(/potion|tea|brew|tonic|stew|soup|elixir/i.test(k))return 'brew'
  if(/wand|blade|staff|rod/i.test(k))return 'sword'
  if(/herb|leaf|reed|wood|root/i.test(k))return 'plant'
  return 'gem'
}
function seal(k) {
  const out=el('span','jr-seal jr-'+itemArt(k))
  const art=treasureArt(k)
  if(art)out.innerHTML=art
  else out.append(icon(itemArt(k)))
  return out
}
function legend(title) {
  const small=el('h3','jr-legend',title)
  return small
}
function note(text) {return el('p','jr-note',text)}
function meter(target) {
  const bar=el('div','jr-meter'), ink=el('i')
  bar.append(ink); target.append(bar)
  return (a,b)=>{const width=Math.max(0,Math.min(100,100*a/(b||1)))+'%';if(ink.style.width!==width)ink.style.width=width}
}

const findPoint=id=>points.find(pt=>pt.id===id)
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)
const here=(p,t)=>(p.zone||'field')===t.zone&&distance(p,t)<=t.range
const count=(p,k)=>p.inventory?.[k]||0
const spares=(p,k)=>Math.max(0,count(p,k)-(k==='potion'?3:k==='scale'&&p.quest<3?1:0))
const bits={fish:'Fish at the pier',ore:'Mine a gold seam',pearl:'Rare gathering find',scale:'Defeat Briarhart',
  essence:'Defeat wild foes',shard:'Defeat great guardians',potion:'Restores 60 health'}
const companions=['No companion','Lantern moth','Pearlwing']
const goals=['Speak to Orra','Defeat Briarhart','Bring a scale to Orra']
const titles={orra:'bell',fish:'fish',ore:'mine',enter:'door',exit:'door',ore1:'mine',ore2:'mine',shop:'shop',craft:'craft',bounty:'bounty'}
const keymap={quest:'J',class:'L',pack:'I',craft:'C',skills:'K',map:'M',help:'H',market:'B'}
const format=n=>Number(n||0).toLocaleString('en-US')
function status(node,text,flag) {
  write(node,text)
  node.classList.toggle('jr-good',flag)
}
function canUse(b,allowed) { if(b.disabled===!!allowed)b.disabled=!allowed }
function line(head,copy) {
  const out=el('div','jr-copy')
  out.append(el('strong','',head),note(copy))
  return out
}
function quantity(title,max,initial=1) {
  const wrap=el('label','jr-number',title)
  const input=el('input')
  input.type='number';input.inputMode='numeric';input.min='1';input.step='1'
  input.max=String(max);input.value=String(initial);input.required=true
  wrap.append(input)
  return {wrap,input,get value(){return input.validity.valid?input.valueAsNumber:0}}
}

export function createJournal({send,closeKeys,offline,waypoint,logout,islandMap,passage}) {
  const dialog=el('dialog','jr'), rail=el('nav','jr-rail'), tabs=new Map()
  dialog.setAttribute('aria-labelledby','jr-title')
  rail.setAttribute('aria-label','Journal sections')
  const crest=el('div','jr-brand')
  crest.append(crystal('#65e4ff'),el('span','','Realm of Lumina'))
  rail.append(crest)
  const book=el('div','jr-book'),head=el('div','jr-head')
  const heading=el('div'),title=el('h2'),who=el('div','jr-cap'),gold=el('span')
  const account=el('span'),heroType=el('span','jr-archetype'),level=el('span')
  who.append(account,heroType,level)
  title.id='jr-title'
  heading.append(who,title)
  const purse=el('div','jr-purse')
  purse.append(icon('lumen'),gold)
  const dismiss=button('','jr-dismiss',close,'close')
  dismiss.autofocus=true
  head.append(heading,purse,dismiss)
  const content=el('div','jr-content'),end=el('div','jr-foot')
  const sounder=el('div','jr-toast')
  sounder.setAttribute('role','status'); sounder.hidden=true
  end.append(el('span','',offline?'Solo exploration':'World live · Stay alert'),
    button('Return to world','jr-return',close,'arrow'))
  book.append(head,content,end,sounder)
  dialog.append(rail,book)
  document.body.append(dialog)
  let world, page, refresh, toastTimer, nextTrade=0, listings=null, redrawMarket, userId
  const builders={quest,class:spellbook,pack,craft,shop,market,bounty:board,skills,map:atlas,help}
  for(const [key,[name]] of Object.entries(pages)) {
    const btn=button(name,'jr-tab',()=>open(key),key)
    if(keymap[key])btn.append(el('kbd','',keymap[key]))
    rail.append(btn);tabs.set(key,btn)
  }
  const leave=button(offline?'Restart solo':'Sign out','jr-leave',()=>{close();logout()},'door')
  rail.append(leave)
  dialog.addEventListener('click',e=>{if(e.target===dialog)close()})
  dialog.addEventListener('close',()=>{sounder.hidden=true;clearTimeout(toastTimer)})
  // Keep number editing, native select controls and Space/Enter activation local.
  dialog.addEventListener('keydown',e=>{
    if(e.target.closest('input,select,textarea')||e.code==='Space'||e.key==='Enter')e.stopPropagation()
  })
  function close(){ if(dialog.open)dialog.close() }
  function open(key='quest') {
    if(!world?.self)return
    if(key==='map'&&islands[world.self.zone]&&islandMap){close();islandMap();return}
    if(!tabs.has(key))key='quest'
    closeKeys()
    sounder.hidden=true
    page=key;redrawMarket=null
    for(const [k,b] of tabs)b.setAttribute('aria-current',String(k===key))
    write(title,pages[key][1])
    content.replaceChildren()
    content.scrollTop=0
    content.dataset.page=page
    refresh=builders[page]()||null
    if(!dialog.open)dialog.showModal()
    update(world)
  }
  function update(snapshot) {
    world=snapshot
    if(!world?.self)return
    const p=world.self
    if(userId!==p.id){userId=p.id;listings=null}
    if(!dialog.open)return
    write(account,p.name)
    write(heroType,'  ·  '+(HEROES[p.hero]?.name||HEROES[0].name)+'  ·  '+(CLASSES[p.job]?.name||CLASSES[0].name))
    write(level,'  ·  Lv. '+p.level)
    write(gold,crystals(p.gold))
    refresh?.(p,world)
  }
  function say(text) {
    if(!dialog.open||!text)return
    write(sounder,text)
    sounder.hidden=false
    clearTimeout(toastTimer)
    toastTimer=setTimeout(()=>sounder.hidden=true,3200)
  }
  function message(msg) {
    if(msg?.type==='market'&&Array.isArray(msg.listings)) {
      listings=msg.listings
      if(dialog.open&&page==='market'){redrawMarket?.();update(world)}
    } else say(typeof msg==='string'?msg:msg?.msg)
  }
  function trade(op,args={}) {
    if(performance.now()<nextTrade)return
    nextTrade=performance.now()+380
    const nonce=crypto.randomUUID?.()||Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-')
    send({type:'economy',op,nonce,...args})
  }
  function guideTo(target){waypoint(target);close()}
  function spellbook(){
    // Keep inspection separate from the confirmed hero, cooldowns and class.
    // A snapshot updates the checkmark only after the realm commits the change.
    const sigils=['skills','shield','crescent','sprout']
    const glyphs=[['starfall','tempest','burst'],['beacon','shield','citadel'],['arena','sword','crescent'],['sprout','bloom','tide']]
    const tactics=[
      'Lead with Starfall on a tight pack. Save Stillstorm for the red attack ring.',
      'Open with Challenge. Raise Sunwall just before the ring fills to shelter your group.',
      'Open with Twin Cut and one basic hit. Use Sever at three points or below 35% foe health.',
      'Fight beside your friends. Use Briar Spark often and hold Bloom for a heavy hit.'
    ]
    const timers=['skillAAt','skillBAt','ultimateAt']
    let selected=world.self.job??0,pending=null
    const roles=el('div','jr-roles'),panel=el('section','jr-profile'),info=el('div','jr-identity')
    const pick=el('div','jr-choice'),labelHero=el('label','','Hero style'),select=el('select')
    HEROES.forEach((h,i)=>{
      const opt=el('option','',h.name)
      opt.value=String(i);select.append(opt)
    })
    select.value=String(world.self.hero??0)
    const apply=button('Apply changes','jr-main',()=>{
      const p=world.self,hero=Number(select.value),job=selected
      if(!p.canClass||pending||(p.hero===hero&&p.job===job))return
      pending={job,hero,until:performance.now()+2500}
      refreshPage(p,world)
      send({type:'action',action:'class',job,hero})
    },'check')
    labelHero.append(select);pick.append(labelHero,apply)
    panel.append(info,pick)
    const bar=el('div','jr-class-note'),hint=el('span'),home=button('Find town','jr-small',()=>{
      guideTo(world.self.zone==='coast'?findPoint('tide'):findPoint('orra'))
    },'pin')
    bar.append(hint,home)
    const charges=el('div','jr-charges'),chargeBar=el('div','jr-reserve')
    const dueling=world.self.zone==='arena'
    const state=el('span'),fill=meter(chargeBar)
    charges.append(legend(dueling?'Duel arts':'Combat arts'),state,chargeBar)
    const spells=el('div','jr-spells'),strategy=el('div','jr-approach')
    const buttons=CLASSES.map((c,i)=>{
      const b=button('','jr-role',()=>{
        selected=i
        preview()
        refreshPage(world.self,world)
      },sigils[i])
      b.title=c.detail
      b.style.setProperty('--accent',c.color)
      b.append(el('strong','',c.name),el('span','',c.role),icon('check'))
      roles.append(b)
      return b
    })
    content.append(roles,panel,bar,charges,spells,strategy)
    let statusFields=[]
    function preview(){
      const c=CLASSES[selected]
      for(const node of [panel,spells,strategy,charges])node.style.setProperty('--accent',c.color)
      buttons.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===selected)))
      const stats=el('div','jr-base')
      for(const [n,value] of [['Base HP',c.hp],['Base attack',c.attack],['Reach',c.range+' m']]){
        const stat=el('span','',n+' ')
        stat.append(el('b','',value))
        stats.append(stat)
      }
      const [passive,trait]=c.passive.split(' · ')
      const summary=el('p','jr-trait')
      summary.append(el('b','',passive+'  ·  '),document.createTextNode(trait||''))
      info.replaceChildren(el('strong','',c.detail),summary,stats)
      spells.replaceChildren()
      statusFields=c.skills.map((a,i)=>{
        const card=el('article','jr-art'),top=el('div','jr-rune'),ready=el('span')
        top.append(icon(glyphs[selected][i]),el('kbd','',String(i+4)),ready)
        const values=[a.range+' m',a.cooldown/1000+'s cooldown']
        if(a.damage)values.push(dueling?a.duel+' duel damage':a.damage+' base damage')
        card.append(top,el('strong','',a.name),note(a.detail),el('div','jr-values',values.join('  ·  ')))
        spells.append(card)
        return ready
      })
      const plan=note(tactics[selected])
      plan.prepend(el('b','','Tactic  ·  '))
      strategy.replaceChildren(plan,note('Build charge with attacks and healing. At 100, use 6 to unleash your ultimate.'))
      if(dueling)strategy.append(note('Duels use separate charge. Healing is halved, and guards and heals only protect you.'))
    }
    function refreshPage(p,s){
      const now=performance.now(),equipped=(p.job??0)===selected
      const altered=!equipped||(p.hero??0)!==Number(select.value)
      if(pending&&(now>=pending.until||(pending.job===p.job&&pending.hero===p.hero)))pending=null
      buttons.forEach((b,i)=>{
        const active=(p.job??0)===i
        b.classList.toggle('jr-equipped',active)
        const label=CLASSES[i].name+' · '+CLASSES[i].role+(active?' · Equipped':'')
        if(b.getAttribute('aria-label')!==label)b.setAttribute('aria-label',label)
      })
      const wait=Math.ceil(((p.classAt||0)-s.serverTime)/1000)
      const town=p.safe&&(!!islands[p.zone]||['field','coast'].includes(p.zone))
      home.hidden=!!town
      canUse(apply,!!p.canClass&&altered&&!pending)
      write(apply.lastChild,pending?'Applying…':altered?'Apply changes':'Equipped')
      write(hint,!town?'Change class or hero on the islands or in a safe town.':
        !p.canClass?(wait>0?'You can switch in '+wait+'s.':'Wait five seconds after combat or a change.'):
        !equipped?'Switching class clears charge and combo points. Cooldowns carry over.':
        altered?'Changing your hero style keeps your class and charge.':'Inspect any class or pick a hero style, then apply your changes.')
      const charge=p.charge||0
      write(state,equipped?(selected===2?'Combo '+(p.combo||0)+'/3   ·   ':'')+'Charge '+charge+'/100':'Preview')
      chargeBar.hidden=!equipped
      if(equipped)fill(charge,100)
      statusFields.forEach((n,i)=>{
        const remaining=Math.ceil(((p[timers[i]]||0)-s.serverTime)/1000)
        const ready=equipped&&remaining<=0&&(i!==2||charge>=100)
        write(n,!equipped?(i===2?'Ultimate':'Technique'):remaining>0?remaining+'s':ready?(i===2?'Ultimate ready':'Ready'):'Needs 100 charge')
        n.classList.toggle('jr-ready',ready)
      })
    }
    select.onchange=()=>refreshPage(world.self,world)
    preview()
    return refreshPage
  }
  // Navigation remains available when a remote page is opened from the rail.
  function locationBanner(id,atText) {
    const marker=findPoint(id)
    const row=el('div','jr-place'),detail=el('span'),nav=button('Show way','jr-small',()=>guideTo(marker),'pin')
    row.append(icon(titles[id]),detail,nav);content.append(row)
    return p=>{
      const ok=here(p,marker)
      write(detail,ok?atText:'Visit '+marker.name.split(' • ')[0]+' in Dawnwell.')
      nav.hidden=ok
      return ok
    }
  }
  function powerRack(){
    const rack=el('div','jr-powers')
    const checks=POWERS.map(a=>{
      const card=button('','jr-power jr-'+a.id,()=>send({type:'action',action:'equip',power:a.id}),a.id)
      card.setAttribute('aria-label','Equip '+a.name+' · '+a.detail+' '+a.cooldown/1000+'s cooldown')
      card.title=a.name+' · '+a.cooldown/1000+'s shared cooldown'
      const tag=el('span','jr-equip')
      card.append(el('strong','',a.name),note(a.detail),tag)
      rack.append(card)
      return (p,now)=>{
        const equipped=p.power===a.id,locked=(p.keys||0)<a.required
        const remaining=Math.ceil((p.powerAt-now)/1000)
        card.classList.toggle('jr-locked',locked)
        if(card.getAttribute('aria-pressed')!==String(equipped))card.setAttribute('aria-pressed',String(equipped))
        canUse(card,!equipped&&!locked)
        write(tag,locked?'Needs '+GUARDIANS[a.required-1].key:equipped?(remaining>0?'Ready in '+remaining+'s':'Equipped · Cast 3'):'Equip')
      }
    })
    content.append(legend('Aether crystals'),rack)
    return p=>checks.forEach(f=>f(p,world.serverTime))
  }

  function quest(){
    const lead=el('div','jr-lead'),slot=el('div','jr-orbit'),copy=el('div','jr-mandate')
    const over=el('div','jr-cap'),objective=el('strong'),desc=note('')
    const resume=button('Track quest','jr-main',()=>guideTo({...questGoal(world.self),mainStory:true}),'pin')
    copy.append(over,objective,desc)
    lead.append(slot,copy,resume)
    const path=el('div','jr-journey')
    const stages=GUARDIANS.map((g,i)=>{
      const row=button('','jr-stage',()=>{
        const relic=world.self.drops?.find(d=>d.tier===g.tier)
        guideTo(relic?{...relic,name:g.key}:g)
      })
      row.setAttribute('aria-label','Track '+g.name+' · '+g.key)
      row.title=g.key+' · '+ZONES[g.zone].name
      const badge=el('span','jr-medallion'),sub=el('span','jr-stageline')
      badge.append(crystal(g.color))
      row.append(badge,el('span','jr-keytitle',g.key.replace(' Keystone','')),sub)
      path.append(row)
      return p=>{
        const collected=(p.keys||0)>i,next=(p.keys||0)===i
        row.classList.toggle('jr-won',collected)
        row.classList.toggle('jr-next',next)
        canUse(row,next||collected)
        const found=p.drops?.some(d=>d.tier===g.tier)
        write(sub,collected?'✓ Held':found?'Collect relic':g.name)
      }
    })
    content.append(lead,legend('Guardian keystones'),path)
    const refreshPowers=powerRack()
    content.append(legend('Local quests'))
    const side=el('div','jr-row'),bellCopy=line('The drowned bell','')
    side.append(seal('bell'),bellCopy,button('Show way','jr-small',()=>guideTo(world.self.quest===1?GUARDIANS[0]:findPoint('orra')),'pin'))
    content.append(side)
    const checks=MISSIONS.map(t=>{
      const row=el('div','jr-row'),text=line(t.title,t.detail),task=el('p','jr-task')
      text.append(task)
      const locate=button('Show way','jr-small',()=>guideTo(t),'pin')
      row.append(seal(t.item),text,locate);content.append(row)
      return p=>{
        const state=p.tasks?.[t.id]||0
        const n=spares(p,t.item),done=state===2
        const labelHere=state===1?Math.min(n,t.qty)+' / '+t.qty+' '+label(t.item):'Meet '+t.name
        status(task,done?'✓ Delivered  ·  '+t.name:labelHere+'  ·  '+crystals(t.reward),done||state===1&&n>=t.qty)
        locate.hidden=done
      }
    })
    const daily=el('div','jr-row')
    daily.append(seal('bounty'),line('Reed’s request','A fresh delivery each day in Dawnwell.'),button('Bounties','jr-small',()=>open('bounty'),'bounty'))
    content.append(daily)
    let active=-1
    return p=>{
      const i=p.keys||0,target=questGoal(p)
      const color=GUARDIANS[i]?.color||'#facc15'
      if(i!==active){slot.replaceChildren(crystal(color));active=i}
      write(over,p.prime?'Prime Lumina Crystal  ·  Claimed':(i+1)+' / '+(GUARDIANS.length+1)+'   ·   '+(GUARDIANS[i]?.key||'The final cavern'))
      write(objective,p.prime?'The Heart shines again':ZONES[target.zone].name)
      write(desc,p.prime?'Visit the cities of Lumina for new work or help friends find their keystones.':target.detail)
      resume.hidden=!!p.prime
      stages.forEach(f=>f(p));checks.forEach(f=>f(p));refreshPowers(p)
      status(bellCopy.lastChild,goals[p.quest]||'✓ Dawnwell’s bell rings again.',p.quest===3)
      side.lastChild.hidden=p.quest===3
    }
  }

  function pack() {
    const hero=el('div','jr-hero'),rank=el('div','jr-rank'),health=el('span'),progress=el('span')
    const stat=el('div','jr-vitals')
    stat.append(health);const hp=meter(stat)
    stat.append(progress);const xp=meter(stat)
    const friend=el('div','jr-friend'),name=el('span')
    friend.append(icon('moth'),name)
    hero.append(rank,stat,friend)
    const grid=el('div','jr-grid')
    const boxes=Object.keys(ITEMS).map(k=>{
      const box=el('div','jr-item'),sum=el('b')
      box.append(seal(k),line(label(k),bits[k]),sum)
      grid.append(box)
      return p=>{
        const n=count(p,k)
        write(sum,format(n))
        sum.classList.toggle('jr-long',n>=10000)
        box.classList.toggle('jr-empty',!n)
      }
    })
    const bind=el('div','jr-item'),tier=el('b')
    bind.append(seal('sword'),line('Binding','Equipped tier'),tier);grid.append(bind)
    const tools=el('div','jr-actions')
    const drink=button('Drink tonic','jr-main',()=>send({type:'action',action:'heal'}),'brew')
    tools.append(drink,button('Craft','jr-small',()=>open('craft'),'craft'),button('Trade','jr-small',()=>open('shop'),'shop'))
    content.append(hero,legend('Inventory'),grid,tools)
    const goal=el('div','jr-place'),objective=el('span')
    goal.append(icon('quest'),objective,button('Quests','jr-small',()=>open('quest'),'quest'))
    content.append(goal)
    return (p,s)=>{
      write(rank,p.level)
      write(health,p.hp+' / '+p.maxHp+' health');hp(p.hp,p.maxHp)
      write(progress,p.xp+' / '+p.xpNeeded+' XP');xp(p.xp,p.xpNeeded)
      write(name,companions[p.companion]||companions[0])
      write(tier,p.gear||0)
      boxes.forEach(f=>f(p))
      canUse(drink,count(p,'potion')>0&&p.hp<p.maxHp&&p.hp>0&&!(p.healAt>s.serverTime))
      write(objective,(p.keys||0)+'/'+GUARDIANS.length+' keystones  ·  '+questGoal(p).detail)
    }
  }
  function craft() {
    const atForge=locationBanner('craft','Sella’s forge · Use materials from your pack.')
    content.append(legend('Recipes'))
    const checks=RECIPES.map(r=>{
      const row=el('div','jr-row'),text=line(r.name,r.detail),costs=el('div','jr-cost')
      const req=Object.entries(r.cost)
      if(r.gold)req.push(['gold',r.gold])
      const parts=req.map(([k,n])=>{
        const need=el('span'),part=el('span')
        part.style.cssText='display:inline-flex;align-items:center;gap:4px'
        const art=treasureArt(k)
        if(art){part.innerHTML=art;part.firstChild.style.cssText='width:20px;height:20px'}
        else part.append(icon('lumen'))
        part.append(need);costs.append(part)
        return p=>{
          const have=k==='gold'?p.gold:spares(p,k)
          status(need,(k==='gold'?'Crystals':label(k))+' '+have+'/'+n,have>=n)
          return have>=n
        }
      })
      text.append(costs)
      const make=button('Craft','jr-main',()=>trade('craft',{item:r.id}))
      row.append(seal(r.id),text,make)
      content.append(row)
      return (p,near)=>{
        const paid=parts.map(f=>f(p)).every(Boolean)
        const tier=p.gear||0
        const done=r.tier&&tier>=r.tier,locked=r.tier&&tier<r.tier-1
        write(make,done?(tier===r.tier?'Equipped':'Made'):locked?'Tier '+(r.tier-1)+' first':r.tier?'Bind':'Brew')
        canUse(make,!locked&&!done&&paid&&near)
      }
    })
    content.append(note('Bindings replace the previous tier. One scale is kept for Orra until her quest is complete.'))
    return p=>{const ok=atForge(p);checks.forEach(f=>f(p,ok))}
  }

  function shop() {
    const atShop=locationBanner('shop','Pip’s trading post · Prices are in crystals.')
    const qty=quantity('Quantity per trade',99),form=el('div','jr-actions')
    const marketLink=button('Player market','jr-small',()=>open('market'),'market')
    form.append(qty.wrap)
    if(!offline)form.append(marketLink)
    content.append(form)
    const checks=Object.keys(ITEMS).map(k=>{
      const row=el('div','jr-row jr-sale'),copy=line(label(k),''),actions=el('div','jr-sales')
      const buy=button('Buy','jr-main',()=>trade('buy',{item:k,qty:qty.value}))
      const sell=button('Sell','jr-small',()=>trade('sell',{item:k,qty:qty.value}))
      if(BUY[k])actions.append(buy)
      actions.append(sell);row.append(seal(k),copy,actions);content.append(row)
      return (p,at)=>{
        const n=qty.value
        write(copy.lastChild,format(count(p,k))+' in pack')
        if(BUY[k]){
          write(buy,'Buy · '+format(BUY[k]*n))
          canUse(buy,at&&n&&p.gold>=BUY[k]*n)
        }
        write(sell,'Sell · '+format(SELL[k]*n))
        canUse(sell,at&&n&&spares(p,k)>=n)
      }
    })
    qty.input.oninput=()=>update(world)
    content.append(note('Prices show the full trade. Your first three tonics and Orra’s quest scale stay in your pack.'))
    return p=>{const at=atShop(p);checks.forEach(f=>f(p,at))}
  }
  function market() {
    if(offline) {
      const panel=el('div','jr-bill')
      panel.append(seal('market'),el('h3','','The player market is online only'),
        note('Solo travelers can buy and sell goods at Pip’s shop. Join the shared realm to trade with other players.'),
        button('Village shop','jr-main',()=>open('shop'),'shop'))
      content.append(panel)
      return
    }
    const atShop=locationBanner('shop','Pip’s market · Trade with fellow travelers.')
    if(!here(world.self,findPoint('shop'))){
      content.append(note('Pip keeps the order book at the stall. Trade there to post goods or browse other travelers’ offers.'))
      return atShop
    }
    const form=el('form','jr-form'),choose=el('label','','Item'),select=el('select')
    for(const key of Object.keys(ITEMS)){
      const option=el('option','',label(key)); option.value=key;select.append(option)
    }
    choose.append(select)
    const qty=quantity('Quantity',99),price=quantity('Total crystals',99999,10)
    const post=button('Post lot','jr-main',null)
    post.type='submit'
    const details=note('')
    form.append(choose,qty.wrap,price.wrap,post)
    form.onsubmit=e=>{
      e.preventDefault()
      if(!post.disabled)trade('list',{item:select.value,qty:qty.value,price:price.value})
    }
    form.oninput=form.onchange=()=>update(world)
    const list=el('div'),state=note('Looking for offers…'),heading=el('div','jr-actions')
    const request=()=>send({type:'economy',op:'market'})
    heading.append(legend('Posted lots'),button('Refresh','jr-small',request))
    content.append(legend('Sell a lot'),form,details,heading,state,list)
    const rows=new Map()
    redrawMarket=()=>{
      const ids=new Set(listings.map(l=>l.id))
      for(const [id,entry] of rows)if(!ids.has(id)){entry.row.remove();rows.delete(id)}
      for(const lot of listings) {
        if(rows.has(lot.id))continue
        const mine=lot.owner===world.self.id
        const row=el('div','jr-row'),text=line(label(lot.item)+' × '+lot.qty,(mine?'Your lot':lot.seller)+' · '+crystals(lot.price)+' total')
        const action=button(mine?'Cancel':'Buy · '+format(lot.price),mine?'jr-small':'jr-main',()=>trade(mine?'cancel':'take',{id:lot.id}))
        row.append(seal(lot.item),text,action);list.append(row)
        rows.set(lot.id,{row,action,mine,price:lot.price})
      }
      state.hidden=rows.size!==0
      write(state,'No lots for sale. Post the first offer at Pip’s stall.')
    }
    if(listings)redrawMarket()
    request()
    return p=>{
      const ok=atShop(p)
      const spare=spares(p,select.value),own=listings?.filter(l=>l.owner===p.id).length||0
      canUse(post,ok&&qty.value&&price.value&&spare>=qty.value&&own<5)
      write(details,format(spare)+' available · '+own+'/5 posted. The whole lot sells for the total price. Cancel to recover unsold goods.')
      for(const entry of rows.values())canUse(entry.action,ok&&(entry.mine||entry.price<=p.gold))
    }
  }
  function board() {
    const atBoard=locationBanner('bounty','Reed’s contracts · One delivery each day.')
    const notice=el('div','jr-bill'),sealSlot=el('div'),title=el('h3'),sub=note(''),reward=el('span','jr-prize')
    const progress=el('div','jr-delivery'),fill=meter(progress)
    const submit=button('Deliver goods','jr-main',()=>trade('bounty'))
    const clock=note('')
    notice.append(sealSlot,el('div','jr-cap','Dawnwell ranger service'),title,reward,progress,sub,submit,clock)
    content.append(notice)
    let current=-1
    return (p,s)=>{
      const near=atBoard(p),now=s.serverTime||Date.now(),order=bounty(now)
      const done=p.contract>=order.day
      if(current!==order.day){
        current=order.day
        sealSlot.replaceChildren(seal(order.item))
        write(title,order.qty+' × '+label(order.item))
        write(reward,crystals(order.gold))
      }
      const held=spares(p,order.item)
      fill(done?order.qty:held,order.qty)
      write(sub,done?'Reed has received today’s delivery.':held+' available in your pack · '+bits[order.item])
      write(submit,done?'Delivered':'Deliver goods')
      canUse(submit,near&&!done&&held>=order.qty)
      const mins=Math.ceil((86400000-now%86400000)/60000)
      write(clock,'New contract in '+Math.floor(mins/60)+'h '+mins%60+'m')
    }
  }
  function skills() {
    const refreshPowers=powerRack()
    content.append(legend('Trade skills'))
    const fields=[
      ['fishing','Fishing','fish','catches','Fish at the western pier.'],
      ['mining','Mining','mine','gathers','Look for seams east of town and below the mine.'],
      ['crafting','Crafting','craft','recipes','Brew tonics and bind your gear at Sella’s forge.']
    ]
    const checks=fields.map(([k,name,glyph,unit,desc])=>{
      const box=el('div','jr-row'),text=line(name,desc),v=el('b')
      const fill=k!=='crafting'?meter(text):null
      box.append(seal(glyph),text,v);content.append(box)
      return p=>{
        const n=p[k]||0
        fill?.(n,5)
        write(v,n+' '+unit+(fill&&n>=5?' · ×2':''))
      }
    })
    content.append(note('After five gathers, a skill yields twice as much. Restore the bell and gather twice with each skill to attract a lantern moth.'))
    content.append(legend('Battle record'))
    const scores=el('div','jr-scores')
    for(const [k,name] of [['kills','Foes'],['drake','Cinderwing'],['golem','Vaultheart'],['gear','Bonus damage']]){
      const score=el('div'),n=el('strong');score.append(n,el('span','',name))
      scores.append(score);checks.push(p=>write(n,k==='gear'?'+'+4*(p.gear||0):format(p[k])))
    }
    content.append(scores,button('View recipes','jr-small',()=>open('craft'),'craft'))
    return p=>{refreshPowers(p);checks.forEach(f=>f(p))}
  }
  function help() {
    const cols=el('div','jr-columns'),keys=el('div'),advice=el('div')
    keys.append(legend('Controls'))
    for(const [key,name] of [
      ['WASD / arrows','Move'],['Shift / Space','Sprint / jump'],['Right-click','Move or use a nearby object'],
      ['Hold both buttons','Run forward'],['Drag / wheel','Orbit / zoom'],['R','Face north'],['Left-click a foe','Lock and attack'],
      ['Hold left / F','Repeat attack'],['Tab / Shift + Tab','Next / previous target'],['T','Toggle monster auto-attack'],['E / Q','Use / change stance'],['Z / O','Wave / cycle view'],['Y / N','Wayfinder / spell page'],
      ['1 / 2 / 3','Burst / tonic / Aether'],['4 / 5 / 6','Techniques / ultimate'],['7 / 8 / 9','Rimepin / Crosswind / Tide Mend'],['V','Duel consent'],
      ['J / L','Quests / class'],['I / C / K','Pack / craft / skills'],['M / B / H','Map / market / guide'],
      ['G / F3','Quality / frame rate'],['Esc','Cancel, close or open guide']
    ]){
      const pair=el('div','jr-pair')
      pair.append(el('span','',name),el('kbd','',key));keys.append(pair)
    }
    advice.append(legend(releaseTitle),line('Glass Lane','In Lumina Harbor, speak to Mira, Finch or Pearl. Open the Quest journal and choose Glass Lane to follow their leads.'),line('Princess Iona','At Lumina Harbor take Free Sail north past Frostpine to Bellspire. Ring the three bells in the Hall of Hours. Free Iona in the belfry and she will follow you here, strike your foes and heal you. Choose Strike, Guard or Rest in the harbor journal.'),line('Court of Hours','Take the west stair in the hall, restore the Tide Engine and set the beam. Go east from Lantern Crown. Bring back the last hour to strengthen Iona on both shores.'),legend('First steps'),line('The Heart of Lumina','Defeat Briarhart north of Dawnwell. Walk into the beam to collect the Verdant Keystone. Follow your compass through the remaining gates.'),
      line('Practice against packs','Find Thornwake Thicket southeast of Dawnwell or Glassfin Shoal on the coast. Use M to track either hunt.'),
      line('Read the fight','Step out before a red ring fills. Burst reaches foes within 7 m. Hover over abilities for details, then click or press their keys.'),
      line('Choose your role','Explore the Class tab with L. Switch in Dawnwell, Aurora Quay or Mirrorhaven five seconds after combat.'),
      line('Fight together','Stay within 9 m of a foe and contribute in the last 12 seconds for shared loot. Healing a recent combat wound or guarding an ally against a hit can also count.'),
      line('Prepare for the climb','Fish to the west and mine Gold Ore to the east. Ask Sella to brew tonics or bind your gear.'),
      line('Chase the light','Harvest crystal clusters with E. Walk close to fallen crystals to collect them. Use them at Pip’s stall or to buy seeds at the harbor.'),
      line('Halo Court',offline?'Join a shared realm to duel another traveler.':'Press V on the safe rim to opt in or out. Only willing rivals inside the central ring can hurt each other. Duels grant no loot.'),
      note(offline?'Solo progress lasts for this session. Closing or refreshing the page ends the run.':'Your character saves on the server. The world keeps moving while you read.'))
    cols.append(keys,advice);content.append(cols)
    advice.append(button('Open spellbook','jr-small',()=>open('class'),'class'))
    content.append(button(offline?'Restart solo':'Sign out','jr-small',()=>{close();logout()},'door'))
  }

  function atlas(zone=world.self.zone||'field'){
    const map=ZONES[zone],origin=world.self.zone||'field'
    const [west,north,east,south]=map.bounds
    const field=zone==='field',coast=zone==='coast',arena=zone==='arena'
    const scale=Math.min(367/(east-west),452/(south-north))
    const ox=200-(west+east)*.5*scale,oy=245-(north+south)*.5*scale
    const X=x=>ox+scale*x,Y=y=>oy+scale*y
    const layout=el('div','jr-atlas'),sheet=el('div','jr-sheet'),legendBox=el('div','jr-routes')
    const chart=svg('svg',{viewBox:'0 0 400 490',class:'jr-chart jr-zone-'+zone,'aria-label':'Map of '+map.name,color:map.color})
    const routeButtons=el('div','jr-stops'),tools=el('div','jr-atools')
    const path=(d,css)=>chart.append(svg('path',{d,class:css}))
    const pathOf=xy=>xy.map(([x,y],i)=>(i?'L':'M')+X(x).toFixed(1)+' '+Y(y).toFixed(1)).join('')
    const caption=(name,x,y,css='jr-cartouche')=>{
      const text=svg('text',{x,y,class:css})
      text.textContent=name;chart.append(text)
    }
    const circle=(x,y,r,css)=>chart.append(svg('circle',{cx:X(x),cy:Y(y),r:r*scale,class:css}))
    chart.append(svg('rect',{x:0,y:0,width:400,height:490,class:'jr-paper'}))
    for(let x=0;x<400;x+=25)path('M'+x+' 0v490','jr-gridline')
    for(let y=0;y<490;y+=25)path('M0 '+y+'h400','jr-gridline')
    if(arena){
      for(let k=0;k<8;k++){
        const a=k*.25*Math.PI
        path(pathOf([[0,0],[13*Math.cos(a),13*Math.sin(a)]]),'jr-layer')
      }
      circle(0,0,13,'jr-sanctuary')
      circle(0,0,9,'jr-duel')
      circle(0,0,8.5,'jr-ring')
      caption('Duel ring',200,198)
      caption('Sanctuary',200,91)
      caption('Halo Court',200,459)
    }else if(!field&&!coast){
      path('M0 0H400V490H0ZM101 23Q200 8 299 23L302 462Q200 477 98 462Z','jr-cave')
      for(let i=0;i<3;i++){
        const side=86-i*11
        path('M'+side+' 0q-42 40 0 96t0 109t0 105t0 91t0 101M'+(400-side)+' 0q42 40 0 96t0 109t0 105t0 91t0 101','jr-layer')
      }
      if(zone==='mine'){
        for(let y=-40;y<=10;y+=2)path(pathOf([[-.93,y],[.93,y]]),'jr-ridge')
        for(const x of [-.62,.62])path(pathOf([[x,-41],[x,10]]),'jr-divider')
        for(const y of [-11,-24,-37])for(const x of [-8,8])circle(x,y,.65,'jr-ridge')
      }else{
        const y=zone==='heart'?-29:-34
        for(const radius of [4.5,7.3,8])circle(0,y,radius,'jr-ring')
        path(pathOf([[0,y],[0,8]]),'jr-road')
        for(const x of [-9.5,9.5])for(let z=-21;z<9;z+=9){
          path(pathOf([[x,z],[x+1,z+2],[x,z+4],[x-1,z+2],[x,z]]),'jr-ridge')
        }
        if(zone==='astral')for(let i=0;i<14;i++)path('M'+(38+Math.abs(Math.sin(i*1.7))*315)+' '+(34+i*31)+'l2 5 5 2-5 2-2 5-2-5-5-2 5-2Z','jr-ridge')
      }
      caption(map.name,200,343)
    }else{
      const strip=Array.from({length:141},(_,i)=>[coast?-11.3-.21*(1+Math.sin((i-83)*.75)):shore(i-83),i-83])
      path(pathOf(strip)+'H-5V-8Z','jr-water')
      for(let k=1;k<4;k++)path(pathOf(strip.map(([x,y])=>[x-1.65*k,y])),'jr-ripple')
      for(const x of [11,27])for(let y=36;y<476;y+=59)path('M'+x+' '+(y+x)+'q5 5 10 0q5 5 10 0','jr-wave')
      for(const [x,y,h,k] of coast?coastTrees:groves){
        const size=.6+h*.1,kind=coast?Math.floor(k*2):k
        chart.append(svg('path',{class:'jr-tree jr-tree'+kind,transform:'translate('+X(x)+' '+Y(y)+')scale('+size+')',d:'M0-5L-3 0h1l-2 3h8L2 0h1ZM0 3v2'}))
      }
      if(field){
        path(pathOf([[-13,-33],[10,-32],[18,-30],[16,-28],[8,-26],[-12,-25]])+'Z','jr-water')
        for(const [x,y] of [[163,48],[192,49],[223,47],[246,57],[279,49],[212,115],[237,119],[315,395],[336,383],[358,391]]){
          path('M'+x+' '+y+'l13-22 5 9 3-4 10 17m-22-13 4 3 4-3m6 6 3 7m-16-5-2 4','jr-ridge')
        }
        const routes=[
          [[0,-70],[0,51]], [[-15,2],[66,2]],
          Array.from({length:50},(_,x)=>[x,31-9*Math.sin(x*.15)]),
          Array.from({length:50},(_,x)=>[x,-23+8*Math.sin(x*.15)]),
          Array.from({length:52},(_,j)=>[49+1.4*Math.sin((j-24)*.174),j-24])
        ]
        path(pathOf([[-11,0],[18,0],[18,21],[-11,21]])+'Z','jr-sanctuary')
        circle(49,2,8,'jr-sanctuary')
        for(const coords of routes)path(pathOf(coords),'jr-road')
        for(let y=-34;y<=-24;y+=1)path(pathOf([[-2,y],[2,y]]),'jr-ridge')
        for(let k=0;k<2;k++)circle(0,-63,9+k*1.5,'jr-ring')
        caption('Starfall Rise',223,90)
        caption('Aurora Quay',298,259)
        caption('Dawnwell',219,357)
        caption('Sunthread Downs',259,447)
      }else{
        circle(0,7,13,'jr-sanctuary')
        const routes=[
          [[0,north],[0,south]],
          ...[x=>7+.46*Math.sin(x*.3),x=>-23+5*Math.sin(x*.15),x=>33-7*Math.cos(x*.15)]
            .map(y=>Array.from({length:east-west+1},(_,i)=>[west+i,y(west+i)])),
          Array.from({length:south-north+1},(_,i)=>[46+3*Math.sin((north+i)*.22),north+i])
        ]
        for(const coords of routes)path(pathOf(coords),'jr-road')
        caption('Mirrorhaven',221,304)
        caption('Tideglass Reach',222,131)
      }
      for(const [x,y] of coast?mirrorHouses:[...huts,...quayHouses])
        chart.append(svg('path',{d:'M'+X(x)+' '+Y(y)+'l-6 5v7h12v-7Z',class:'jr-roof'}))
    }
    for(const inset of [6,10])chart.append(svg('rect',{x:inset,y:inset,width:400-2*inset,height:490-2*inset,class:'jr-divider'}))
    chart.append(svg('circle',{cx:354,cy:60,r:17,class:'jr-divider'}))
    path('M354 30l4 26 21 4-21 4-4 22-4-22-21-4 21-4ZM354 30v56M329 60h50','jr-rose')
    caption('N',354,27,'jr-north')
    const entries=new Map(),reserved=[]
    // Nudge dense map symbols and draw a leader back to the exact game point.
    function place(t,r){
      for(let i=0;i<200;i++){
        const a=i*2.4,d=5.5*Math.sqrt(i),x=Math.cos(a)*d,y=Math.sin(a)*d
        const u=X(t.x)+x,v=Y(t.y)+y
        if(u<12+r||u>388-r||v<12+r||v>478-r)continue
        if(reserved.some(k=>Math.hypot(u-k.u,v-k.v)<r+k.r+3))continue
        reserved.push({u,v,r})
        return [x,y]
      }
      return [0,0]
    }
    function marker(t,glyph,bad=false){
      const node=!!t.amount&&t.id.startsWith('vein_')
      const px=node?7.2:11.6,[dx,dy]=place(t,px)
      const tag=svg('g',{class:'jr-target'+(bad?' jr-foe':'')+(node?' jr-lumen':''),'aria-hidden':true})
      const label=svg('title',{})
      label.textContent=t.name
      const hairline=svg('path',{class:'jr-callout',d:'M0 0L'+(-dx)+' '+(-dy)})
      tag.append(label,hairline,svg('circle',{r:px}),svg('path',{d:drawings[glyph]||drawings.pin,transform:'scale('+(px*.051)+')translate(-14 -14)'}))
      chart.append(tag)
      const action=button(t.name,'jr-stop',()=>track(),glyph)
      action.onmouseenter=action.onfocus=()=>tag.classList.add('jr-lit')
      action.onmouseleave=action.onblur=()=>tag.classList.remove('jr-lit')
      const dist=el('small')
      action.append(dist)
      if(bad)action.classList.add('jr-foe')
      routeButtons.append(action)
      const entry={target:t,element:tag,dist,action,bad,dx,dy}
      entries.set(t.id,entry)
      function track(){
        const required=Math.max(map.required,t.required||0)
        if((world.self.keys||0)<required)return say('Sealed by Ancient Light — Requires '+GUARDIANS[required-1].key)
        guideTo(entry.target)
      }
      tag.onclick=e=>{e.stopPropagation();track()}
    }
    for(const c of CAMPS)if(c.zone===zone)marker(c,'sword')
    for(const t of points)if(t.zone===zone&&!t.id.startsWith('vein_'))marker(t,symbolFor(t))
    for(const t of NODES)if(t.zone===zone)marker(t,'lumen')
    const remote=zone!==origin
    const remoteEnemies=remote?spawns.filter(a=>(a[3]||'field')===zone).map(([id,x,y])=>{
      const def=types[id.replace(/\d+$/,'')]
      return {id,x,y,zone,name:def.name,boss:def.boss}
    }):[]
    const group=svg('g',{'pointer-events':'none'}),friends=new Map()
    const dot=svg('circle',{class:'jr-self',r:6,'pointer-events':'none'})
    chart.append(group)
    if(!remote)chart.append(dot)
    chart.onclick=e=>{
      if((world.self.keys||0)<map.required)return say('Requires '+GUARDIANS[map.required-1].key)
      const point=new DOMPoint(e.clientX,e.clientY).matrixTransform(chart.getScreenCTM().inverse())
      const x=(point.x-ox)/scale,y=(point.y-oy)/scale
      if(walkable(x,y,zone))guideTo({x,y,zone,name:region(x,y,zone)})
      else say('Pick a clear spot on the trail.')
    }
    const key=el('div','jr-key')
    for(const [k,n] of [['self','You'],['friend','Ally'],['pin','Place'],['foe','Foe'],['lumen','Crystals']]){
      if(k==='friend'&&offline||remote&&(k==='friend'||k==='self'))continue
      key.append(el('span','jr-key-'+k,n))
    }
    sheet.append(chart,key)
    const picker=el('select')
    picker.setAttribute('aria-label','Select region')
    for(const k of Object.keys(ZONES)){
      if(islands[k])continue
      const option=el('option')
      option.value=k;picker.append(option)
    }
    picker.value=zone
    picker.onchange=()=>{
      const selected=picker.value
      content.replaceChildren()
      content.scrollTop=0
      refresh=atlas(selected)
      update(world)
      content.querySelector('select')?.focus({preventScroll:true})
    }
    const gate=nextGate(origin,zone),arrival=nextGate(zone,origin),tip=note('')
    let knownKeys=-1
    tools.append(button('Clear route','jr-small',()=>guideTo(null),'close'))
    if(passage)legendBox.append(button('Sail to Lumina Harbor','jr-main jr-ship',passage.board,'tide'),note(passage.log()))
    legendBox.append(picker,tip,routeButtons,tools)
    layout.append(sheet,legendBox)
    content.append(layout)
    function move(n,x,y) {
      const pose='translate('+x.toFixed(1)+' '+y.toFixed(1)+')'
      if(n.getAttribute('transform')!==pose)n.setAttribute('transform',pose)
    }
    return (p,s)=>{
      if((p.zone||'field')!==origin){open('map');return}
      if(knownKeys!==(p.keys||0)){
        knownKeys=p.keys||0
        for(const option of picker.options){
          const def=ZONES[option.value]
          write(option,def.name+(option.value===origin?' · Here':knownKeys<def.required?' · Sealed':''))
        }
        write(tip,knownKeys<map.required?'Requires '+GUARDIANS[map.required-1].key+'.':remote?gate.verb+'. Distances from the entrance. Foes shown at spawn.':'Choose a marker or a clear spot to guide your compass.')
      }
      if(!remote)move(dot,X(p.x),Y(p.y))
      const visible=new Set()
      if(!remote)for(const ally of s.players||[])if(ally.id!==p.id){
        visible.add(ally.id)
        if(!friends.has(ally.id)){
          const marker=svg('circle',{class:'jr-ally',r:5}),title=svg('title',{})
          title.textContent=ally.name;marker.append(title);group.append(marker);friends.set(ally.id,marker)
        }
        move(friends.get(ally.id),X(ally.x),Y(ally.y))
      }
      for(const [id,n] of friends)if(!visible.has(id)){n.remove();friends.delete(id)}
      const seen=new Set()
      for(const m of remote?remoteEnemies:s.enemies||[]){
        if(m.zone&&m.zone!==zone)continue
        if(CAMPS.some(c=>c.members.includes(m.id)))continue
        const t={id:m.id,name:m.name,x:m.x,y:m.y,zone,alive:m.alive}
        if(!entries.has(t.id))marker(t,m.boss?'antlers':'sword',true)
        entries.get(t.id).target=t
        seen.add(t.id)
      }
      for(const [id,entry] of entries){
        if(entry.bad&&!seen.has(id)){
          entry.action.remove();entry.element.remove();entries.delete(id)
          continue
        }
        const t=entry.target
        move(entry.element,X(t.x)+entry.dx,Y(t.y)+entry.dy)
        const down=t.alive===false
        const remaining=Math.ceil(((p.nodes?.[id]||0)-s.serverTime)/1000)
        const locked=Math.max(map.required,t.required||0)>(p.keys||0)
        entry.element.classList.toggle('jr-dormant',down||remaining>0)
        entry.element.classList.toggle('jr-sealed',locked)
        const range=Math.round(distance(arrival||p,t))+' m'
        if(t.members){
          const remaining=(s.enemies||[]).filter(e=>t.members.includes(e.id)&&e.alive).length
          write(entry.dist,remote?'Hunt':remaining?remaining+' foes · '+range:'Cleared')
          continue
        }
        write(entry.dist,locked?'Sealed':down?'Down':remaining>0?remaining+'s':range)
      }
      if(!remote&&chart.lastChild!==dot)chart.append(group,dot)
    }
  }
  return {open,close,update,get active(){return dialog.open},message}
}
