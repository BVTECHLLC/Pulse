// Bind physical keys to logical controls. Spell order is separate, so moving
// a spell also moves it on the touch bar without disturbing a custom key.
const arrows={ArrowLeft:'KeyA',ArrowRight:'KeyD',ArrowUp:'KeyW',ArrowDown:'KeyS',ShiftRight:'ShiftLeft'}
const valid=k=>typeof k==='string'&&/^(Key[A-Z]|Digit[0-9]|Space|Backquote|Tab|BracketLeft|BracketRight|Minus|Equal|Comma|Period|Slash|Semicolon|Quote|ShiftLeft|Backslash)$/.test(k)
const normalize=k=>arrows[k]||k.replace(/^Numpad(\d)$/,'Digit$1')
const pretty=k=>k.replace(/^(Key|Digit)/,'').replace('ShiftLeft','Shift').replace('Backquote','~').replace('BracketLeft','[').replace('BracketRight',']')
export const views={level:'Horizon',first:'First person',above:'Overhead',free:'Free orbit',follow:'Follow'}
export const disciplines={explore:'Explore',gather:'Gather',fight:'Fight',hunt:'Hunt'}
export function bindings(defaults,spells,stored='',write=()=>{}){
 const codes=Object.keys(defaults)
 let slots=[...spells],keys=Object.fromEntries(codes.map(k=>[k,k]))
 try{
  const data=JSON.parse(stored)
  if(codes.every(k=>valid(data.keys[k]))&&new Set(codes.map(k=>data.keys[k])).size===codes.length)
   keys=Object.fromEntries(codes.map(k=>[k,data.keys[k]]))
  if(Array.isArray(data.slots)&&data.slots.length===spells.length&&spells.every(k=>data.slots.includes(k)))slots=data.slots
 }catch{}
 const persist=()=>write(JSON.stringify({keys,slots}))
 return {
  codes,defaults,
  get slots(){return slots},
  label:code=>pretty(keys[code]||code),
  resolve(code){
   if(code in arrows&&code.startsWith('Arrow'))return arrows[code]
   const key=normalize(code)
   return codes.find(k=>keys[k]===key)||''
  },
  assign(code,physical){
   const key=normalize(physical)
   if(!codes.includes(code)||!valid(key)||physical.startsWith('Arrow'))return false
   const other=codes.find(k=>keys[k]===key)
   if(other)keys[other]=keys[code]
   keys[code]=key;persist();return true
  },
  swap(index,name){
   const prev=slots.indexOf(name)
   if(prev<0||!Number.isInteger(index)||index<0||index>=slots.length)return
   slots[prev]=slots[index];slots[index]=name;persist()
  },
  reset(){slots=[...spells];keys=Object.fromEntries(codes.map(k=>[k,k]));persist()}
 }
}
const runes={
 explore:'M16 2 20 12 30 16 20 20 16 30 12 20 2 16 12 12Z M16 10 18 16 16 22 14 16Z',
 gather:'M4 28 21 12M8 23Q2 7 28 4Q26 29 8 23ZM13 18 13 13M17 16 22 16',
 fight:'M4 4 10 6 24 21 21 24 6 10Z M18 26 26 18M23 23 28 28 M19 11 24 5 28 4 27 9 22 14M11 19 8 22M6 18 14 26M9 23 4 28',
 hunt:'M16 1V9 M16 23V31 M1 16H9 M23 16H31 M16 4A12 12 0 1 0 16.01 4 M16 12 20 16 16 20 12 16Z'
}
const mark=k=>'<svg width="30" height="30" aria-hidden="true" viewBox="0 0 32 32"><path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" d="'+runes[k]+'"/></svg>'
const esc=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
export function wayfinder(b,config){
 const panel=document.createElement('dialog')
 panel.id='wayfinder';panel.setAttribute('aria-label','Wayfinder controls')
 document.body.append(panel)
 let page='play',listen='',message=''
 function close(){listen='';panel.close()}
 function render(next=page){
  const scroll=page===next?panel.querySelector('section')?.scrollTop||0:0
  page=next
  const spells=config.spells()
  const label=code=>/^Digit[1-9]$/.test(code)?spells[b.slots[Number(code.at(-1))-1]].name:b.defaults[code]
  const modes=config.modes(),active=config.mode()
  let body=''
  if(page==='play'){
   body='<div class="wf-modes">'+Object.entries(disciplines).map(([k,name])=>
    '<button data-mode="'+k+'" aria-pressed="'+(active===k)+'">'+mark(k)+'<span>'+name+'<small>'+esc(modes[k])+'</small></span></button>').join('')+'</div>'+
    '<div class="wf-actions"><button data-open="bag">Inventory <kbd>'+b.label('KeyI')+'</kbd></button><button data-open="craft">Craft <kbd>'+b.label('KeyC')+'</kbd></button><button data-open="map">Map <kbd>'+b.label('KeyM')+'</kbd></button></div>'+
    '<h3>Camera</h3><div class="wf-cameras">'+Object.entries(views).map(([k,name])=>'<button data-view="'+k+'" aria-pressed="'+(config.camera()===k)+'">'+name+'</button>').join('')+
    '</div><p>Drag to look. Pinch or scroll to zoom. Follow restores the traveling camera.</p>'
  }else if(page==='spells'){
   body='<p>Choose a spell to swap it with another slot. Number keys and the numeric keypad share the same layout.</p>'+
    b.slots.map((k,i)=>'<label class="wf-spell"><kbd>'+b.label('Digit'+(i+1))+'</kbd><span><select aria-label="Spell slot '+(i+1)+'" data-slot="'+i+'">'+
     Object.entries(spells).map(([a,s])=>'<option value="'+a+'" '+(a===k?'selected':'')+'>'+esc(s.name)+'</option>').join('')+'</select><small>'+esc(spells[k].detail)+'</small></span></label>').join('')
  }else{
   body='<p>Choose a control, then press a key. Occupied keys swap places. Esc cancels. Arrow keys always move.</p><div class="wf-keys">'+
    b.codes.map(k=>'<button data-bind="'+k+'" aria-pressed="'+(listen===k)+'"><span>'+esc(label(k))+'</span><kbd>'+(listen===k?'Press key':b.label(k))+'</kbd></button>').join('')+'</div>'+
    '<button class="wf-reset" data-reset>Restore default keys and spells</button>'
  }
  panel.innerHTML='<header><div><small>Realm of Lumina</small><h2>Wayfinder</h2></div><button data-close aria-label="Close controls">×</button></header>'+
   '<nav>'+Object.entries({play:'Modes & view',spells:'Spells',keys:'Keys'}).map(([k,v])=>'<button data-page="'+k+'" aria-pressed="'+(page===k)+'">'+v+'</button>').join('')+'</nav>'+
   '<output aria-live="polite">'+esc(message)+'</output><section>'+body+'</section>'
  panel.querySelector('section').scrollTop=scroll
 }
 function open(next='play'){
  if(panel.open)return close()
  config.stop();listen='';message='';render(next);panel.showModal()
 }
 panel.addEventListener('close',()=>{listen=''})
 panel.onclick=e=>{
  const button=e.target.closest('button')
  if(!button){
   const r=panel.getBoundingClientRect()
   if(e.target===panel&&(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom))close()
   return
  }
  const d=button.dataset
  listen='';message=''
  if(d.bind){listen=d.bind;message='Press a key or Esc to cancel.';render();return}
  if('reset' in d){b.reset();config.changed();message='Defaults restored.';render();return}
  if(d.page)return render(d.page)
  close()
  if(d.mode)config.select(d.mode)
  if(d.view)config.setCamera(d.view)
  if(d.open)config.open(d.open)
 }
 panel.onchange=e=>{
  if(e.target.dataset.slot==null)return
  b.swap(Number(e.target.dataset.slot),e.target.value)
  config.changed();render()
  panel.querySelector('[data-slot="'+e.target.dataset.slot+'"]')?.focus({preventScroll:true})
 }
 window.addEventListener('keydown',e=>{
  if(!panel.open)return
  e.stopImmediatePropagation()
  if(!listen){if(e.code==='Escape'){e.preventDefault();close()}return}
  e.preventDefault()
  if(e.repeat||e.isComposing||e.metaKey||e.ctrlKey||e.altKey)return
  if(e.code==='Escape')message=''
  else if(b.assign(listen,e.code)){message='Assigned '+b.label(listen)+'.';config.changed()}
  else {message='Use a letter, number, punctuation key, Space, Shift or Tab.';render();return}
  const prev=listen;listen='';render();panel.querySelector('[data-bind="'+prev+'"]')?.focus({preventScroll:true})
 },true)
 return {open,close,get active(){return panel.open}}
}

// D-pad walks the visible controls in reading order. Left/right change an
// equipped spell, up/down continue to work after the list has been repainted.
export function menuPad(root,index,back){
 if(index===1||index===9){back();return}
 const items=[...root.querySelectorAll('button:not(:disabled),select:not(:disabled),summary')].filter(el=>el.getClientRects().length)
 if(!items.length)return
 const el=document.activeElement,i=items.indexOf(el)
 if(el?.tagName==='SELECT'&&i>=0&&(index===14||index===15)){
  el.selectedIndex=(el.selectedIndex+(index===14?-1:1)+el.options.length)%el.options.length
  el.dispatchEvent(new Event('change',{bubbles:true}));return
 }
 if(index===0&&i>=0){if(el.tagName!=='SELECT')el.click();return}
 if(index!==0&&(index<12||index>15))return
 const step=index===12||index===14?-1:1
 const next=items[i<0?0:(i+items.length+step)%items.length]
 next.focus({preventScroll:true});next.scrollIntoView({block:'nearest'})
}
