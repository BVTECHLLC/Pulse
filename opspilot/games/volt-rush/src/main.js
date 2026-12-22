import {drawRace,drawGarage} from './game/canvas-race.js';
import * as THREE from 'three';
import {buildWorld} from './game/world.js';
import {createKartVisual,updateKartVisual,disposeKart} from './game/karts.js';
import {Sound} from './game/audio.js';
import {RaceFX} from './game/fx.js';
import {preloadHeroAssets,installHeroModel} from './game/hero-assets.js';
import {EffectComposer} from 'three/addons/postprocessing/EffectComposer.js';
import {RenderPass} from 'three/addons/postprocessing/RenderPass.js';
import {UnrealBloomPass} from 'three/addons/postprocessing/UnrealBloomPass.js';
import {TRACKS,createTrack} from './shared/tracks.js';
import {steeringFromControls} from './shared/input.js';
import {interpolateSnapshot} from './shared/network.js';
import {RACERS,KART_COLORS,ITEMS,TUNING_HINTS,sanitizeKit,createKart,stepKart,inputForAI,simulatePickups,stepGates,activateItem,hitKart,stepObstacles,resolveKartCollisions,rankings,LAPS,NET_PROTOCOL,normalizeAngle} from './shared/sim.js';
import './style.css';
import './tour.css';

const $=s=>document.querySelector(s);
const state={name:'Racer',avatar:6,color:0,kit:sanitizeKit(null),trackId:'bitopia',mode:'menu',phase:'menu',room:null,id:null,host:null,ws:null,players:[],targets:new Map(),visuals:new Map(),obstacles:[],
  track:createTrack('coast'),world:null,seconds:0,phaseStart:0,countdown:0,finishSeconds:0,lastCount:4,lastItem:null,aiOnly:false,quality:'high',cameraMode:0,
  keys:new Set(),mobile:{left:false,right:false,gas:false,brake:false,drift:false,steerAxis:0},itemQueued:false,localUser:null,soloClock:0,soloCountdown:0,
  controlScheme:'stick',steerSensitivity:1,
  onlineClock:0,lastSend:0,lastPacketAt:0,lastHud:0,lastMini:0,notice:'',effects:new Map(),fps:60,showBloom:false,graphicsSetting:'auto',resolutionCap:1.25};
try{const s=JSON.parse(localStorage.getItem('volt-rush-settings')||'{}');state.name=typeof s.name==='string'?s.name.slice(0,16):'Racer';state.avatar=Number.isInteger(s.avatar)&&RACERS[s.avatar]?s.avatar:6;state.color=Number.isInteger(s.color)&&KART_COLORS[s.color]?s.color:0;state.kit=sanitizeKit(s.kit);state.trackId=Object.hasOwn(TRACKS,s.trackId)?s.trackId:'bitopia';state.graphicsSetting=['auto','eco','ultra'].includes(s.graphics)?s.graphics:'auto';state.controlScheme=['stick','buttons'].includes(s.controlScheme)?s.controlScheme:'stick';state.steerSensitivity=Number.isFinite(s.sens)?Math.min(1.6,Math.max(.5,s.sens)):1;}catch{}
const persist=()=>{try{localStorage.setItem('volt-rush-settings',JSON.stringify({kit:state.kit,name:state.name,avatar:state.avatar,color:state.color,trackId:state.trackId,graphics:state.graphicsSetting,controlScheme:state.controlScheme,sens:state.steerSensitivity}));}catch{}};
let bestTimes={};try{bestTimes=JSON.parse(localStorage.getItem('volt-rush-v3-records')||'{}')||{};}catch{}
const sound=new Sound();
const obstacleMeshes=new Map();
const previewKarts=[];
let driftParticles;
const driftPool=Array.from({length:90},()=>({x:0,y:-100,z:0,vx:0,vy:0,vz:0,life:0}));
const root=$('#app');root.innerHTML=`
<canvas id="viewport" aria-label="VOLT RUSH 3D racing track"></canvas>
<div id="vignette"></div>
<header id="brand"><div class="logo-mark">V<span>↗</span></div><div><strong>VOLT<span>RUSH</span></strong><small>BY BVTECH ARCADE · <b class="verstamp">WORLD TOUR</b></small></div></header>
<div id="topActions"><button class="graphics-btn" id="graphics" aria-label="Cycle graphics quality" title="Graphics quality: Auto / Eco / Ultra">AUTO</button><button class="circle-btn" id="options" aria-label="Options" title="Options">⚙</button><button class="circle-btn" id="audio" aria-label="Toggle sound">♫</button><button class="circle-btn" id="camera" title="Change camera" aria-label="Change camera">◉</button></div>
<section id="menu" data-page="home">
 <div class="showcase">
  <div class="coverTitle"><small>BVTECH ARCADE  /  WORLD TOUR</small><h1>VOLT<span>RUSH</span></h1><p>12 drivers  ·  12 circuits  ·  8 racers</p></div>
  <div class="spinBar"><button id="spinLeft" aria-label="Rotate kart left">↶</button><strong id="previewName"></strong><button id="spinRight" aria-label="Rotate kart right">↷</button></div>
 </div>
 <div class="tour">
  <section id="homePage" class="panel">
   <div class="welcome"><span>Race weekend</span><button data-page="guide">How to drive</button></div>
   <h2>Take the wheel</h2>
   <label class="alias">Racer name <input id="playerName" maxlength="16" placeholder="Your name" aria-label="Racer name" autocomplete="off"></label>
   <div class="pick">
    <button id="selectDriver" data-page="drivers"><img id="photo" alt=""><small>Driver</small><b id="chosenDriver"></b></button>
    <button id="selectTrack" data-page="circuits"><img id="venue" alt=""><small>Circuit</small><b id="chosenTrack"></b></button>
   </div>
   <button data-page="garage" class="strip"><span>Garage <small id="kitName"></small></span><b>Customize →</b></button>
   <button class="btn primary" id="solo">Start race <span>Solo + 7 rivals</span></button>
   <button class="btn online" data-page="rooms" id="online">Race online <span>Find a room →</span></button>
   <div class="access"><a href="https://bvtech.org/arcade/" target="_top">← Arcade</a><button id="fullscreen">Full screen</button></div>
  </section>
  <section class="panel" id="driversPage" hidden><button class="back" data-page="home">← Done</button><h2>Choose a driver</h2><div id="avatars" class="avatar-grid"></div></section>
  <section class="panel" id="circuitsPage" hidden><button class="back" data-page="home">← Done</button><h2>Race calendar</h2><div id="tracks" class="track-grid"></div></section>
  <section class="panel" id="garagePage" hidden>
   <button class="back" data-page="home">← Done</button><h2>Garage</h2>
   <div class="tuneTabs"><button data-shop="design" aria-pressed="true">Kart design</button><button data-shop="gear" aria-pressed="false">Power-ups</button></div>
   <div id="design"><div class="labelrow">Paint</div><div id="colors" class="color-grid"></div><div id="parts"></div></div>
   <div id="gear" hidden><p>Choose a setup for each item. Every racer gets the same choices.</p><div id="tunes"></div></div>
   <button id="factory">Reset kart and power-ups</button>
  </section>
  <section class="panel" id="roomsPage" hidden>
   <button class="back" data-page="home">← Back</button><h2>Race online</h2>
   <button class="btn primary" id="quick">Quick match <span>Public</span></button>
   <div class="dual"><button class="btn secondary" id="host">Private room</button><button class="btn secondary" id="publicRoom">Host public</button></div>
   <div id="joinForm" class="join-row"><input id="joinCode" maxlength="5" placeholder="Room code" aria-label="Race room code" autocapitalize="characters" autocorrect="off"><button class="btn mini secondary" id="join">Join friend</button></div>
   <p>Quick match joins an open room or hosts one. Only share a nickname in public rooms.</p>
   <div class="welcome"><span>Open rooms</span><button id="refreshRooms">Refresh</button></div>
   <div id="roomList" aria-live="polite"></div>
  </section>
  <section class="panel" id="guidePage" hidden>
   <button class="back" data-page="home">← Back</button><h2>Driver school</h2>
   <p><b>Race three laps.</b> Hold GO or the up arrow. Drag the stick or steer with ← and →. Switch to buttons in Settings.</p>
   <p><b>Drift.</b> Hold Drift or the space bar in a bend. Release to launch a boost.</p>
   <p><b>Power-ups.</b> Drive through a floating pickup. Press Shift or tap the lightning button to fire. Tune each item separately in Garage.</p>
   <p><b>Camera.</b> Tap the camera button or press E. After you finish, switch between friends still racing. Solo play pauses when you leave the screen. Live races keep going.</p>
   <p>Use vehicle displays only when parked.</p>
  </section>
 </div>
</section>
<section id="lobby" class="modal-page hidden"><div class="glass dialog"><div class="eyebrow" id="roomKind">PRIVATE ROOM</div><h2>Race lobby</h2>
 <p>Invite friends with your room code. Each room supports up to eight human racers. Empty slots fill with AI when the host starts.</p>
 <div class="code-row"><div><small>YOUR ROOM CODE</small><div id="roomCode" class="room-code">—</div></div><button class="btn secondary" id="copy">COPY INVITE</button></div>
 <div class="labelrow">RACE LOBBY <span id="headcount">0 / 8 ONLINE</span></div><div id="roster" class="roster"></div>
 <div class="labelrow">CIRCUIT <span>HOST SELECTS</span></div><div id="lobbyTracks" class="lobby-tracks"></div>
 <button class="btn primary" id="raceGo">START RACE <span>3 LAPS</span></button><button class="text-button" id="backLobby">← LEAVE ROOM</button></div></section>
<section id="hud" class="hidden"><div class="hud-top"><div class="hud-pill race-meta"><small>POSITION</small><strong id="place">1<span>ST</span></strong></div><div class="hud-pill race-meta"><small>LAP</small><strong id="lap">1<span>/3</span></strong></div><div class="hud-pill timer"><small>RACE TIME</small><strong id="timer">00:00.0</strong></div><div class="hud-pill speed"><small>SPEED</small><strong id="speed">0 <span>KM/H</span></strong></div></div>
 <div id="status" class="race-status"></div><canvas id="minimap" width="230" height="190"></canvas>
 <div id="itemSlot" class="item-slot"><small>POWER-UP</small><strong id="itemText">—</strong><span>SHIFT / TAP</span></div>
 <div id="countdown" class="countdown hidden">3</div>
 <div class="touch-controls" id="touchControls" data-scheme="stick">
   <div class="steer-zone" id="steerZone">
     <div class="stick-base" id="stickBase"><div class="stick-knob" id="stickKnob"></div><span class="stick-hint">STEER</span></div>
     <div class="steer-buttons"><button class="touch" data-control="left" aria-label="Steer left">◀</button><button class="touch" data-control="right" aria-label="Steer right">▶</button></div>
   </div>
   <div class="actions"><button class="touch itemTouch" data-control="item" aria-label="Use item">⚡</button><button class="touch smallTouch" data-control="drift" aria-label="Drift">DRIFT</button><button class="touch smallTouch" data-control="brake" aria-label="Brake">BRAKE</button><button class="touch goTouch" data-control="gas" aria-label="Accelerate">GO</button></div>
 </div>
 <div class="key-hint">↑ W ACCELERATE · ← → STEER · SPACE DRIFT · SHIFT ITEM · E CAMERA</div>
 <div id="raceIntro" hidden><img alt=""><div><b></b><span></span></div></div>
 <section id="watch" hidden><button id="watchPrev" aria-label="Watch previous racer">‹</button><img id="watchPic" alt=""><div><small id="ownFinish"></small><b id="watchWho"></b></div><button id="watchNext" aria-label="Watch next racer">›</button></section>
 <button id="pauseGame">Pause</button>
 <section id="pit" hidden><div class="glass"><h2>Pit stop</h2><button class="btn primary" id="resumeGame">Resume</button><button class="btn secondary" id="pitExit">Leave race</button></div></section>
 <button class="hud-exit"  id="leaveGame">EXIT RACE</button>
</section>
<section id="results" class="modal-page hidden"><div class="glass dialog"><div class="eyebrow">CHECKERED FLAG</div><h2 id="finishTitle">RACE <em>COMPLETE.</em></h2><p id="finishText">The finish line is yours.</p><div id="podium"></div><div id="resultsBoard" class="results-board"></div>
 <button id="again" class="btn primary">RACE AGAIN</button><button id="returnMenu" class="text-button">← BACK TO MAIN MENU</button></div></section>
<section id="optionsPanel" class="modal-page hidden"><div class="glass dialog opt-dialog"><div class="eyebrow">SETTINGS</div><h2>OPTIONS</h2>
  <div class="opt-row"><label>Steering control</label><div class="seg" id="optScheme"><button data-scheme="stick">🕹 Joystick</button><button data-scheme="buttons">◀▶ Buttons</button></div></div>
  <div class="opt-row"><label>Steering sensitivity <b id="optSensVal">1.0×</b></label><input id="optSens" type="range" min="50" max="160" value="100" aria-label="Steering sensitivity"></div>
  <div class="opt-row"><label>Music</label><button class="seg-toggle on" id="optMusic">ON</button></div>
  <div class="opt-row"><label>Sound effects</label><button class="seg-toggle on" id="optSfx">ON</button></div>
  <div class="opt-row"><label>Graphics</label><button class="seg-toggle" id="optGfx">AUTO</button></div>
  <div class="opt-row"><label>Camera</label><button class="seg-toggle" id="optCam">CHASE</button></div>
  <button class="btn primary" id="optClose">DONE</button></div></section>
<div id="toast" class="toast hidden" role="status"></div>
<div id="rotateHint" aria-hidden="true">↻ Rotate your phone for the best racing view</div>
<footer id="footer"></footer>`;

const touchDevice=matchMedia('(any-pointer:coarse)').matches||navigator.maxTouchPoints>0;
const lowMemory=Number(navigator.deviceMemory||8)<=4;
const mobileProfile=touchDevice||lowMemory||/Tesla/i.test(navigator.userAgent);
const defaultPixelRatio=mobileProfile?1.25:1.7;
const chooseQuality=()=>state.graphicsSetting==='eco'?'low':state.graphicsSetting==='ultra'?'high':mobileProfile?'low':'high';
state.quality=chooseQuality();
state.resolutionCap=Math.min(devicePixelRatio||1,defaultPixelRatio);
let lite=false,renderer,scene,camera,composer=null,fx=null,lastFrame=performance.now();
try{
  if(new URLSearchParams(location.search).get('view')==='lite'||!window.WebGL2RenderingContext)throw Error('Lite');
  renderer=new THREE.WebGLRenderer({canvas:$('#viewport'),antialias:true,powerPreference:'high-performance',alpha:false});
  renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.45;
  renderer.setPixelRatio(state.resolutionCap);
  renderer.shadowMap.enabled=!mobileProfile&&state.quality==='high';renderer.shadowMap.type=THREE.PCFSoftShadowMap;
  scene=new THREE.Scene();
  camera=new THREE.PerspectiveCamera(68,window.innerWidth/window.innerHeight,.2,2000);
  renderer.setSize(window.innerWidth,window.innerHeight);
  // True bloom only on capable desktop layouts; lightweight emissive halos on phones.
  state.showBloom=state.quality==='high'&&!mobileProfile&&!matchMedia('(prefers-reduced-motion: reduce)').matches;
  if(state.showBloom){
    composer=new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene,camera));
    composer.addPass(new UnrealBloomPass(new THREE.Vector2(innerWidth,innerHeight),.32,.36,.84));
    composer.setSize(innerWidth,innerHeight);
  }
 }catch(err){
  // A canvas with a previous GL context cannot switch to 2D. Give the
  // lightweight renderer a fresh surface while preserving input and layout.
  const canvas=$('#viewport').cloneNode(false);$('#viewport').replaceWith(canvas);
  lite=true;state.showBloom=false;composer=null;
  scene=new THREE.Scene();camera=new THREE.PerspectiveCamera();
  canvas.setAttribute('aria-label','Volt Rush lightweight racing view');
  $('#graphics').hidden=true;
}
function fitLite(){
  const c=$('#viewport'),scale=Math.min(1.5,devicePixelRatio||1,1440/Math.max(innerWidth,innerHeight));
  c.width=Math.round(innerWidth*scale);c.height=Math.round(innerHeight*scale);
  c.style.width=innerWidth+'px';c.style.height=innerHeight+'px';
}
if(lite)fitLite();
const resize=()=>{if(lite)return fitLite();camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);renderer.setPixelRatio(Math.min(devicePixelRatio||1,renderer.getPixelRatio(),state.resolutionCap));composer?.setSize(innerWidth,innerHeight);};
window.addEventListener('resize',resize);
function toast(message){const el=$('#toast');el.textContent=message;el.classList.remove('hidden');clearTimeout(toast.timer);toast.timer=setTimeout(()=>el.classList.add('hidden'),3800);}
function show(which){document.documentElement.dataset.screen=which;for(const id of ['menu','lobby','hud','results'])$('#'+id).classList.toggle('hidden',id!==which);$('#footer').classList.toggle('hidden',which!=='menu');$('#brand').classList.toggle('compact',which==='hud');}
function selectTrack(trackId){if(!TRACKS[trackId])return;state.trackId=trackId;persist();if(state.mode==='menu')rebuildPreview();renderSelections();}
function renderSelections(){
  refreshCar();
  $('#avatars').innerHTML=[6,7,8,9,10,11,0,1,2,3,4,5].map(i=>[i,RACERS[i]]).map(([i,a])=>`<button class="avatar ${i===state.avatar?'selected':''}" data-avatar="${i}" aria-label="Choose ${a.name}" aria-pressed="${i===state.avatar}"><img class="avatar-portrait" src="${import.meta.env.BASE_URL}art/portraits/${a.id}.webp" alt="" loading="lazy" width="80" height="80"/><strong>${a.name}</strong><small>${a.tag}</small></button>`).join('');
  $('#colors').innerHTML=KART_COLORS.map((c,i)=>`<button class="swatch ${i===state.color?'selected':''}" data-color="${i}" style="--swatch:${c}" aria-label="Kart color ${i+1}" aria-pressed="${i===state.color}"></button>`).join('');
  const hx=(n)=>'#'+(n>>>0).toString(16).padStart(6,'0').slice(-6);
  $('#tracks').innerHTML=Object.entries(TRACKS).sort(([a],[b])=>Number(['bitopia','lumina','grove'].includes(b))-Number(['bitopia','lumina','grove'].includes(a))).map(([id,t])=>`<button class="track-card ${id===state.trackId?'selected':''}" data-track="${id}"><img class="track-art" src="${import.meta.env.BASE_URL}art/tracks/${id}.webp" alt="" loading="lazy" onerror="this.onerror=null;this.classList.add('art-fallback');this.removeAttribute('src');this.style.background='linear-gradient(135deg,${hx(t.sky)},${hx(t.surface)})'"/><strong>${t.name}</strong><span>${t.subtitle}</span><small>${Number.isFinite(bestTimes[id])?'🏆 PB '+formatTime(bestTimes[id]):'NEW CHALLENGE'}</small></button>`).join('');
  $('#lobbyTracks').innerHTML=Object.entries(TRACKS).sort(([a],[b])=>Number(['bitopia','lumina','grove'].includes(b))-Number(['bitopia','lumina','grove'].includes(a))).map(([id,t])=>`<button class="lobby-track ${id===state.trackId?'selected':''}" data-lobbytrack="${id}">${t.name}</button>`).join('');
}
const baseURL=import.meta.env.BASE_URL;
const artFor=i=>baseURL+'art/portraits/'+(RACERS[i]||RACERS[0]).id+'.webp';
const hardware={
  body:['Body','Classic','Rally','Comet','Buggy'],
  wheels:['Wheels','Stock','Turbo','Ice','Reactor'],
  trim:['Trim','Aqua','Tangerine','Mint','Gold','Violet','Rose'],
  turret:['Launcher','Pulse','Twin','Ion','Star'],
  trail:['Drift trail','Gold','Aurora','Candy','Arctic']
};
let page='home',roomFeed=null,turn=0,previewReady=false;
const idleMotion=!matchMedia('(prefers-reduced-motion: reduce)').matches;
function stopListing(){
  if(roomFeed){roomFeed.onclose=null;roomFeed.close();roomFeed=null;}
}
function listRooms(){
  stopListing();
  const list=$('#roomList');
  list.textContent='Looking for racers…';
  const feed=roomFeed=new WebSocket((location.protocol==='https:'?'wss:':'ws:')+'//'+location.host+'/kart/ws');
  const timeout=setTimeout(()=>{if(roomFeed===feed&&feed.readyState!==1)feed.close();},8500);
  feed.onopen=()=>{clearTimeout(timeout);feed.send(JSON.stringify({type:'list'}));};
  feed.onmessage=event=>{
    if(roomFeed!==feed)return;
    let msg;try{msg=JSON.parse(event.data);}catch{return;}
    if(msg.type!=='rooms'||!Array.isArray(msg.rooms))return;
    list.replaceChildren();
    if(!msg.rooms.length)list.textContent='No public rooms yet. Start one with Quick match.';
    for(const row of msg.rooms){
      if(!TRACKS[row.track]||!/^[A-Z2-9]{5}$/.test(row.room))continue;
      const button=document.createElement('button');
      button.className='listing';
      for(const label of [row.host,TRACKS[row.track].name,row.players+'/'+row.limit+'   →']){
        const part=document.createElement('span');part.textContent=label;button.append(part);
      }
      button.onclick=()=>enterRace('join',{room:row.room});list.append(button);
    }
  };
  feed.onclose=()=>{if(roomFeed===feed)list.textContent='Room list unavailable. Try Refresh, or race solo.';};
}
function enterRace(type,extra={}){
  readName();sound.initialize();stopListing();
  connectOnline({type,name:state.name,avatar:state.avatar,color:state.color,track:state.trackId,kit:state.kit,...extra});
}
function refreshCar(){
  $('#photo').src=artFor(state.avatar);
  $('#chosenDriver').textContent=$('#previewName').textContent=RACERS[state.avatar].name;
  $('#venue').src=baseURL+'art/tracks/'+state.trackId+'.webp';
  $('#chosenTrack').textContent=TRACKS[state.trackId].name;
  $('#kitName').textContent=hardware.body[state.kit.body+1]+' · '+hardware.turret[state.kit.turret+1];
}
function setPage(next){
  if(!$('#'+next+'Page'))return;
  if(page==='rooms'){
    stopListing();
    if(state.phase==='menu'&&state.mode==='online'&&!state.room){
      const pending=state.ws;state.ws=null;state.mode='menu';pending?.close();
    }
  }
  page=next;$('#menu').dataset.page=page;
  for(const sheet of document.querySelectorAll('.tour .panel'))sheet.hidden=sheet.id!==next+'Page';
  if(page==='rooms')listRooms();
  if(page==='drivers'||page==='garage')rebuildPreview();
  if(page==='garage')populateGarage();
  refreshCar();$('.tour').scrollTop=0;
  if($('#'+next+'Page .back'))$('#'+next+'Page .back').focus({preventScroll:true});
}
function populateGarage(){
  function choice(key,labels,value){
    const line=document.createElement('div');line.className='choice';
    const title=document.createElement('span');title.textContent=labels[0];line.append(title);
    const selector=document.createElement('select');selector.setAttribute('aria-label',labels[0]);
    labels.slice(1).forEach((label,i)=>selector.add(new Option(label,String(i))));
    selector.value=value;
    const detail=document.createElement('small');
    const index=ITEMS.indexOf(key);
    if(index>=0)detail.textContent=TUNING_HINTS[key][value];
    selector.onchange=()=>{
      if(index<0){state.kit[key]=+selector.value;rebuildPreview();}
      else {state.kit.prefs[index]=+selector.value;detail.textContent=TUNING_HINTS[key][+selector.value];}
      persist();refreshCar();
    };
    line.append(selector);if(index>=0)line.append(detail);
    return line;
  }
  $('#parts').replaceChildren(...Object.keys(hardware).map(key=>choice(key,hardware[key],state.kit[key])));
  $('#tunes').replaceChildren(...ITEMS.map((key,i)=>choice(key,[key[0].toUpperCase()+key.slice(1),'Classic','Focused','Wide'],state.kit.prefs[i])));
}
for(const btn of document.querySelectorAll('button[data-page]'))btn.onclick=()=>setPage(btn.dataset.page);
for(const btn of document.querySelectorAll('button[data-shop]'))btn.onclick=()=>{
  for(const b of document.querySelectorAll('button[data-shop]')){
    b.setAttribute('aria-pressed',b===btn);$('#'+b.dataset.shop).hidden=b!==btn;
  }
};
$('#spinLeft').onclick=()=>turn-=Math.PI/3;
$('#spinRight').onclick=()=>turn+=Math.PI/3;
$('#factory').onclick=()=>{state.kit=sanitizeKit(null);state.color=0;persist();renderSelections();populateGarage();rebuildPreview();};
$('#quick').onclick=()=>enterRace('quick');
$('#host').onclick=()=>enterRace('create',{public:false});
$('#publicRoom').onclick=()=>enterRace('create',{public:true});
$('#refreshRooms').onclick=listRooms;
$('#join').onclick=()=>{
  const room=$('#joinCode').value.toUpperCase().trim();
  if(!/^[A-Z2-9]{5}$/.test(room))return toast('Enter a five-character room code.');
  enterRace('join',{room});
};
$('#fullscreen').onclick=async()=>{
  try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();}
  catch{toast('For full screen, open Volt Rush from your Home Screen.');}
};
document.addEventListener('fullscreenchange',()=>$('#fullscreen').textContent=document.fullscreenElement?'Exit full screen':'Full screen');
$('#playerName').value=state.name;
$('#playerName').onchange=readName;
$('#avatars').onclick=e=>{
  const b=e.target.closest('[data-avatar]');if(!b)return;
  state.avatar=+b.dataset.avatar;persist();renderSelections();rebuildPreview();
  $('#avatars [data-avatar="'+state.avatar+'"]').focus({preventScroll:true});
};
$('#colors').onclick=e=>{
  const b=e.target.closest('[data-color]');if(!b)return;
  state.color=+b.dataset.color;persist();renderSelections();rebuildPreview();
  $('#colors [data-color="'+state.color+'"]').focus({preventScroll:true});
};
$('#tracks').onclick=e=>{
  const b=e.target.closest('[data-track]');if(!b)return;
  state.trackId=b.dataset.track;persist();renderSelections();setPage('home');
};
$('#lobbyTracks').onclick=e=>{const b=e.target.closest('[data-lobbytrack]');if(b&&state.host===state.id)state.ws?.send(JSON.stringify({type:'track',track:b.dataset.lobbytrack}));};
function readName(){state.name=($('#playerName').value||'Racer').replace(/[^\p{L}\p{N} _-]/gu,'').trim().slice(0,16)||'Racer';$('#playerName').value=state.name;persist();}
$('#solo').onclick=()=>{readName();sound.initialize();startSolo();};
$('#joinCode').onkeydown=e=>{if(e.key==='Enter')$('#join').click();};
$('#raceGo').onclick=()=>{if(state.host===state.id)state.ws?.send(JSON.stringify({type:'start'}));};
$('#copy').onclick=async()=>{const url=new URL(location.href);url.searchParams.set('room',state.room);try{await navigator.clipboard.writeText(url.toString());toast('Invite link copied!');}catch{toast('Room code: '+state.room);}};
$('#backLobby').onclick=()=>exitToMenu();$('#leaveGame').onclick=()=>exitToMenu();$('#returnMenu').onclick=()=>exitToMenu();
function refreshRematch(){
  const waiting=state.mode==='online'&&state.host!==state.id;
  $('#again').disabled=waiting;
  $('#again').textContent=state.mode==='solo'?'RESTART QUICK RACE':waiting?'Waiting for the host to rematch…':'REMATCH · RETURN TO LOBBY';
}
$('#again').onclick=()=>{
  if(state.mode==='solo')return startSolo();
  if(state.host!==state.id)return;
  if(state.ws?.readyState!==WebSocket.OPEN)return toast('Reconnecting to the room…');
  state.ws.send(JSON.stringify({type:'rematch'}));
};
$('#camera').onclick=()=>{state.cameraMode=(state.cameraMode+1)%3;toast(['Chase camera','Wide camera','Bumper camera'][state.cameraMode]);};
function refreshGraphicsLabel(){const b=$('#graphics');b.textContent=state.graphicsSetting.toUpperCase();b.title=`Graphics: ${state.graphicsSetting} · ${state.quality} mode`}
$('#graphics').onclick=()=>{
  const choices=['auto','eco','ultra'];state.graphicsSetting=choices[(choices.indexOf(state.graphicsSetting)+1)%choices.length];
  const oldQuality=state.quality;state.quality=chooseQuality();persist();refreshGraphicsLabel();
  state.resolutionCap=Math.min(devicePixelRatio||1,state.graphicsSetting==='eco'?1:state.graphicsSetting==='ultra'?(mobileProfile?1.5:2):defaultPixelRatio);
  renderer.setPixelRatio(state.resolutionCap);
  renderer.shadowMap.enabled=!mobileProfile&&state.quality==='high';
  state.showBloom=!!composer&&state.quality==='high'&&!mobileProfile;
  if(oldQuality!==state.quality&&state.mode==='menu'&&state.world){loadWorld(state.trackId);rebuildPreview();}else if(oldQuality!==state.quality)toast('Track texture quality updates next race.');
  toast('Graphics: '+state.graphicsSetting.toUpperCase()+' · '+state.quality+' details');
};refreshGraphicsLabel();

$('#audio').onclick=()=>{$('#audio').textContent=sound.mute()?'♫':'♪̸';if(sound.enabled){sound.initialize();if(state.phase==='racing'&&!state.paused)sound.startMusic();}try{localStorage.setItem('volt-muted',sound.enabled?'0':'1');}catch{}};
try{if(localStorage.getItem('volt-muted')==='1')$('#audio').click();}catch{}
const params=new URLSearchParams(location.search);if(params.has('room')){$('#joinCode').value=String(params.get('room')).slice(0,5).toUpperCase();$('#joinForm').classList.remove('hidden');}

function itemEffect(k,type,audio=true){
  if(!k||!type)return;
  if(audio)sound.play(type);
  fx?.burst(type,k.x,k.z,type==='oil'?.7:1.6,type==='boost'?55:38,type==='pulse'?1.4:1);
  if(type==='shield')fx?.ring('shield',k.x,k.z,2.2);
}
function hitEffect(k,audio=false){if(!k)return;fx?.burst('hit',k.x,k.z,1.3,40,1.1);if(audio)sound.play('hit');}
function recordEffects(players,phase){
  if(phase!=='racing'){state.effects.clear();return;}
  for(const k of players){
    const old=state.effects.get(k.id);
    if(old){
      if((k.itemSerial||0)>(old.itemSerial||0)){
        fx?.burst('boost',k.x,k.z,2.6,15,.4);if(k.id===state.id)sound.play('pickup');
      }
      if((k.useSerial||0)>(old.useSerial||0))itemEffect(k,k.usedItem,k.id===state.id);
      if((k.hitSerial||0)>(old.hitSerial||0))hitEffect(k,k.id===state.id);
    }
    state.effects.set(k.id,{itemSerial:k.itemSerial||0,useSerial:k.useSerial||0,hitSerial:k.hitSerial||0});
  }
}
function clearVisuals(){for(const p of previewKarts){scene.remove(p.mesh);disposeKart(p.mesh);}previewKarts.length=0;for(const m of obstacleMeshes.values()){scene.remove(m);m.geometry.dispose();m.material.dispose();}obstacleMeshes.clear();for(const v of state.visuals.values()){scene.remove(v);disposeKart(v);}state.visuals.clear();state.targets.clear();}
// Render the selected build with the race meshes. Keep the idle menu still.
function rebuildPreview(){
  if(state.mode!=='menu')return;
  if(!state.world||state.track.id!==state.trackId)loadWorld(state.trackId);
  clearVisuals();
  if(lite){turn=-.52;previewReady=true;return;}
  const kart=createKart('turntable',state.name,state.avatar,state.color,0,state.track,state.kit);
  const mesh=createKartVisual(kart,true);scene.add(mesh);
  previewKarts.push({kart,mesh});
  turn=-.52;previewReady=true;
}
function preview(dt,t){
  if(lite)return drawGarage($('#viewport'),state,turn,t);
  const current=previewKarts[0];if(!current)return;
  const area=$('.showcase').getBoundingClientRect();
  const {kart,mesh}=current;
  const rot=turn+(idleMotion?Math.sin(t*.5)*.34:0);
  kart.heading=Math.PI*.15+rot;
  updateKartVisual(mesh,kart,dt,t);
  const height=area.height-44, width=area.width;
  const fov=39;const dist=Math.max(10.8,12*height/width);
  camera.fov=fov;
  camera.setViewOffset(width,height,0,0,innerWidth,innerHeight);
  camera.position.set(kart.x+dist*.48,kart.y||4.4,kart.z+dist*.85);
  camera.lookAt(kart.x,2.33,kart.z);camera.updateProjectionMatrix();
  renderer.render(scene,camera);
  camera.clearViewOffset();camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();
}
function resetWatch(){
  state.watchId=null;state.watching=false;state.watchKey='';
  $('#watch').hidden=true;$('#hud').classList.remove('watching');
}
function watchChoices(){
  return rankings(state.players).filter(k=>k.id!==state.id&&!k.completed)
    .sort((a,b)=>Number(a.ai||a.disconnected||false)-Number(b.ai||b.disconnected||false));
}
function follow(step){
  const pool=watchChoices();
  const current=pool.findIndex(k=>k.id===state.watchId);
  if(!pool.length)return;
  state.watchId=pool[current<0?0:(current+pool.length+step)%pool.length].id;
  state.watchKey='';
}
function cameraId(){
  if(state.phase!=='racing'||!state.players.find(p=>p.id===state.id)?.completed)return state.id;
  const mine=state.players.find(p=>p.id===state.id);
  if(!state.watching){
    state.watching=true;$('#watch').hidden=false;$('#hud').classList.add('watching');
    state.keys.clear();state.itemQueued=false;
    for(const key in state.mobile)state.mobile[key]=false;
    $('#ownFinish').textContent='Finished '+ordinal(rankings(state.players).findIndex(k=>k.id===state.id)+1)+'  ·  '+formatTime(mine.finishTime||state.seconds);
    sound.play('finish');fx?.burst('finish',mine.x,mine.z,3,35,1.2);
  }
  if(!state.players.some(k=>k.id===state.watchId&&!k.completed))follow(0);
  const current=state.players.find(k=>k.id===state.watchId);
  if(!current)return state.id;
  const remaining=state.mode==='online'?state.remaining:45-(state.seconds-state.finishSeconds);
  const ticker=Math.max(0,Math.ceil(remaining||0));
  const key=current.id+':'+ticker+':'+!!current.disconnected;
  if(key!==state.watchKey){
    $('#watchWho').textContent='Watching '+current.name+(current.disconnected?' · Auto':'')+(ticker?' · '+ticker+'s':'');
    $('#watchPic').src=artFor(current.avatar);
    for(const el of document.querySelectorAll('#watch button'))el.disabled=watchChoices().length<2;
    state.watchKey=key;
  }
  return current.id;
}
$('#watchPrev').onclick=()=>follow(-1);
$('#watchNext').onclick=()=>follow(1);
function kickoff(){
  resetWatch();state.paused=false;$('#pit').hidden=true;
  state.keys.clear();state.itemQueued=false;
  for(const key in state.mobile)state.mobile[key]=false;
  $('#optionsPanel').classList.add('hidden');
  const k=state.players.find(k=>k.id===state.id);
  $('#raceIntro').hidden=false;
  $('#raceIntro img').src=artFor(k?.avatar);
  $('#raceIntro b').textContent=TRACKS[state.track.id].name;
  $('#raceIntro span').textContent=(RACERS[k?.avatar]?.name||'Racer')+'  ·  Three laps';
  $('#toast').classList.add('hidden');
  camera.fov=68;camera.clearViewOffset();
  if(k)camera.position.set(k.x-Math.sin(k.heading)*13,8,k.z-Math.cos(k.heading)*13);
}
function podium(standings){
  $('#podium').replaceChildren();
  for(const i of [1,0,2]){
    const k=standings[i];if(!k)continue;
    const slot=document.createElement('div'),image=new Image(),caption=document.createElement('b');
    image.alt=RACERS[k.avatar]?.name||'Racer';image.src=artFor(k.avatar);
    caption.textContent=(i+1)+' · '+k.name;
    slot.append(image,caption);$('#podium').append(slot);
  }
}
function pause(on){
  if(state.mode!=='solo'||!['racing','countdown'].includes(state.phase))return;
  state.paused=on;$('#pit').hidden=!on;
  state.keys.clear();state.itemQueued=false;
  for(const key in state.mobile)state.mobile[key]=false;
  if(on){sound.stopMusic();silenceEngine();}
  else{sound.initialize();sound.startMusic();}
}
function silenceEngine(){
  if(sound.gain&&sound.context)sound.gain.gain.setTargetAtTime(.0001,sound.context.currentTime,.06);
}
$('#pauseGame').onclick=()=>pause(true);$('#resumeGame').onclick=()=>pause(false);
$('#pitExit').onclick=()=>exitToMenu();
document.addEventListener('visibilitychange',()=>{
  if(document.hidden){
    pause(true);stopListing();sound.context?.suspend().catch(()=>{});
  }else{
    if(page==='rooms'&&state.mode==='menu')listRooms();
    if(state.mode==='online'||!state.paused)sound.context?.resume().catch(()=>{});
    if(state.mode==='online'&&state.ws?.readyState===1&&state.phase==='racing'&&performance.now()-state.lastPacketAt>5000)state.ws.close();
  }
});
function loadWorld(id){
  if(state.world)state.world.dispose();clearVisuals();
  state.track=createTrack(id);state.world=lite?{dispose(){},update(){}}:buildWorld(scene,state.track,state.quality);
}
function spawnVisuals(){
  if(lite)return;
  for(const p of previewKarts){scene.remove(p.mesh);disposeKart(p.mesh);}previewKarts.length=0;
  for(const k of state.players){if(!state.visuals.has(k.id)){const v=createKartVisual(k,k.id===state.id);state.visuals.set(k.id,v);scene.add(v);}}
  for(const [id,v]of state.visuals)if(!state.players.some(k=>k.id===id)){scene.remove(v);disposeKart(v);state.visuals.delete(id);}
}
function serverMessage(ws,data){
  if(data.type==='welcome'){
    state.id=data.id;
    if(data.protocol!==NET_PROTOCOL){exitToMenu();toast('Game updated. Refresh the page to race online.');return;}
    if(state._pendingRejoin){ws.send(JSON.stringify({type:'rejoin',room:state._pendingRejoin.room,token:state._pendingRejoin.token,protocol:NET_PROTOCOL}));state._pendingRejoin=null;}
  }
  else if(data.type==='joined'){state.room=data.room;state.id=data.id;if(data.token)state.reconnectToken=data.token;state.reconnectFails=0;toast('Room connected!');stopListing();}
  else if(data.type==='error'){toast(data.message);if(state.phase==='menu'){state.ws=null;ws.close();state.mode='menu';if(page==='rooms')listRooms();}if(/ended|finished|rejoin|expired|not found/i.test(data.message||'')&&state.room){state.reconnectToken=null;exitToMenu();}}
  else if(data.type==='state')receiveState(data);
  else if(data.type==='left')exitToMenu();
}
function wireSocket(ws){
  ws.onmessage=event=>{if(state.ws!==ws)return;let data;try{data=JSON.parse(event.data);}catch{return;}serverMessage(ws,data);};
  ws.onerror=()=>{};
  ws.onclose=event=>{
    if(state.ws!==ws)return;state.ws=null;
    if(event.code===4001){exitToMenu(false);toast('This race was reopened in another tab.');return;}
    if(state.mode==='online'&&state.reconnectToken&&state.room&&state.phase!=='menu'){
      setTimeout(reconnectOnline,Math.min(5000,400*Math.pow(1.7,state.reconnectFails||0)));
    }else if(state.mode==='online'){toast('Disconnected from the race server.');exitToMenu(false);}
  };
}
function reconnectOnline(){
  if(state.mode!=='online'||!state.reconnectToken||!state.room||state.ws)return;
  state.reconnectFails=(state.reconnectFails||0)+1;
  if(state.reconnectFails>9){toast('Could not reconnect — returning to menu.');state.reconnectToken=null;exitToMenu(false);return;}
  toast(state.reconnectFails>1?('Reconnecting to your race… ('+state.reconnectFails+')'):'Connection dropped — reconnecting…');
  const proto=location.protocol==='https:'?'wss:':'ws:';
  const ws=new WebSocket(proto+'//'+location.host+'/kart/ws');state.ws=ws;
  state._pendingRejoin={room:state.room,token:state.reconnectToken};
  ws.onopen=()=>{};   // rejoin is sent when 'welcome' arrives
  wireSocket(ws);
}
function connectOnline(msg){
  if(state.ws){try{state.ws.close();}catch(e){}state.ws=null;}
  state.mode='online';state.reconnectToken=null;state.reconnectFails=0;state._pendingRejoin=null;
  toast('Connecting to the race server…');
  const proto=location.protocol==='https:'?'wss:':'ws:';
  const ws=new WebSocket(proto+'//'+location.host+'/kart/ws');state.ws=ws;
  setTimeout(()=>{if(ws===state.ws&&!state.room){exitToMenu();toast('Could not reach the lobby. Try again or race solo.');}},9000);
  ws.onopen=()=>{if(ws===state.ws)ws.send(JSON.stringify({...msg,protocol:NET_PROTOCOL}));};
  wireSocket(ws);
}
function receiveState(data){
  if(state.mode!=='online')return;
  const nowp=performance.now();
  if(state.lastSnapAt){const gap=(nowp-state.lastSnapAt)/1000;if(gap>.01&&gap<.5)state.snapInterval=(state.snapInterval||gap)*.85+gap*.15;}
  state.lastSnapAt=nowp;state.lastPacketAt=nowp;
  state.gates=data.gates||state.gates||[];
  if(data.phase!=='lobby'&&(!state.world||data.track!==state.track.id))loadWorld(data.track);
  state.remaining=data.finishRemaining;
  const oldPhase=state.phase;
  state.phase=data.phase;state.host=data.host;state.room=data.room;state.seconds=data.seconds;state.countdown=data.countdown;state.obstacles=data.obstacles||[];state.finishSeconds=data.finishSeconds;
  state.players=data.players;
  recordEffects(data.players,data.phase);
  if(data.phase==='lobby'){
    resetWatch();show('lobby');$('#roomKind').textContent=data.public?'PUBLIC ROOM':'PRIVATE ROOM';$('#roomCode').textContent=state.room;$('#headcount').textContent=`${data.players.length} / 8 ONLINE`;
    $('#roster').innerHTML=data.players.map(k=>`<div class="roster-person"><span class="roster-dot" style="background:${KART_COLORS[k.color]}"></span><strong>${escapeText(k.name)}</strong><small>${k.id===state.host?'HOST':'READY'}</small></div>`).join('');
    state.trackId=data.track;renderSelections();
    $('#raceGo').classList.toggle('hidden',state.host!==state.id);
    [...$('#lobbyTracks').children].forEach(b=>{b.disabled=state.host!==state.id;});
  }else if(data.phase==='countdown'||data.phase==='racing'){
    if(oldPhase==='lobby'||oldPhase==='menu'||oldPhase==='finished'){
      clearVisuals();state.lastCount=4;show('hud');sound.startMusic();kickoff();
    }
    // Race snapshots contain only PUBLIC state, not internal physics accumulators.
    // A previous version stepped that partial object, producing NaN and freezing the camera.
    // Keep authoritative targets and interpolate visual positions only.
    for(const k of data.players){
      const previous=state.targets.get(k.id);
      if(previous)previous.target={...k};
      else state.targets.set(k.id,{current:{...k},target:{...k}});
    }
    for(const id of state.targets.keys())if(!data.players.some(k=>k.id===id))state.targets.delete(id);
    spawnVisuals();
    if(data.phase==='countdown'){const next=Math.max(0,Math.ceil(data.countdown-.5));$('#countdown').classList.remove('hidden');$('#countdown').textContent=next>0?next:'GO!';if(next!==state.lastCount){state.lastCount=next;sound.play(next>0?'tick':'go');}}
    else {$('#countdown').classList.add('hidden');if(oldPhase==='countdown'&&state.lastCount>0)sound.play('go');}
  }else if(data.phase==='finished'){if(oldPhase!=='finished')showResults(data.players);else refreshRematch();}
}
const escapeText=(s)=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function startSolo(){
  if(state.ws){state.ws.close();state.ws=null;}stopListing();state.mode='solo';state.id='local';state.host='local';state.phase='countdown';state.seconds=0;state.finishSeconds=0;state.soloClock=0;state.soloCountdown=3.5;state.lastCount=4;state.obstacles=[];state.gateTimers=[0,0,0,0,0];
  loadWorld(state.trackId);
  state.players=[];
  const own=createKart('local',state.name,state.avatar,state.color,0,state.track,state.kit);state.players.push(own);
  for(let i=0;i<7;i++){const avatar=(i+state.avatar+1)%RACERS.length;
    const ai=createKart('cpu'+i,RACERS[avatar].name+' AI',avatar,(i+1)%6,i+1,state.track);ai.ai=true;state.players.push(ai);
  }
  state.targets.clear();state.effects.clear();for(const k of state.players)state.targets.set(k.id,{current:k,target:k});
  spawnVisuals();show('hud');sound.startMusic();kickoff();
}
function exitToMenu(close=true){
  sound.stopMusic();
  silenceEngine();resetWatch();state.paused=false;state._pendingRejoin=null;state.reconnectToken=null;
  $('#pit').hidden=true;$('#optionsPanel').classList.add('hidden');
  if(state.ws){if(close&&state.ws.readyState===1)state.ws.send(JSON.stringify({type:'leave'}));state.ws.close();state.ws=null;}
  state.mode='menu';state.phase='menu';state.room=null;state.id=null;state.obstacles=[];state.players=[];state.effects.clear();
  state.keys.clear();Object.keys(state.mobile).forEach(k=>state.mobile[k]=false);state.itemQueued=false;
  clearVisuals();show('menu');setPage('home');
}
function showResults(players){
  if(state.phase!=='finished')state.phase='finished';
  const standings=rankings(players),me=standings.findIndex(k=>k.id===state.id),winner=standings[0];
  const own=standings[me],place=me+1,done=standings.filter(k=>k.completed);
  resetWatch();podium(done);silenceEngine();
  const racerName=k=>k.ai?k.name.replace(/ AI$/, ''):k.name;
  $('#finishTitle').innerHTML=!own?.completed?'TIME <em>UP</em>':me===0?'🏆 YOU <em>WON!</em>':`FINISHED <em>#${place}</em>`;
  $('#finishText').textContent=!own?.completed
    ? (done.length?`${racerName(winner)} won. You didn't reach the line in time.`:'Time expired before anyone crossed the finish line.')
    : me===0?`You took the checkered flag${done[1]?' ahead of '+racerName(done[1]):''}! 🎉`:`${racerName(winner)} wins. You placed ${ordinal(place)} of ${standings.length}.`;
  if(state.mode==='solo'&&own?.completed&&own.finishTime>0){
    const prev=bestTimes[state.track.id];if(!prev||own.finishTime<prev){
      bestTimes[state.track.id]=own.finishTime;try{localStorage.setItem('volt-rush-v3-records',JSON.stringify(bestTimes));}catch{}
      $('#finishText').textContent+=' 🏆 NEW PERSONAL BEST: '+formatTime(own.finishTime);
    }else $('#finishText').textContent+=' Personal best: '+formatTime(prev);
    renderSelections();
  }
  const medal=['🥇','🥈','🥉'];
  $('#resultsBoard').innerHTML=standings.map((k,i)=>`<div class="result-person ${k.id===state.id?'me':''} ${i===0&&k.completed?'win':''}"><b>${i<3&&k.completed?medal[i]:String(i+1).padStart(2,'0')}</b><span class="roster-dot" style="background:${KART_COLORS[k.color]}"></span><strong>${escapeText(racerName(k))}${k.ai?' <small class="ai-tag">AI</small>':''}</strong><small>${k.completed?formatTime(k.finishTime):'DNF'}</small></div>`).join('');
  refreshRematch();
  sound.stopMusic();sound.play('finish');for(const racer of players.slice(0,8))fx?.burst('finish',racer.x,racer.z,3.2,54,1.65);show('results');
}
function formatTime(t){const m=Math.floor(t/60),s=Math.floor(t%60),ds=Math.floor((t%1)*10);return String(m).padStart(2,'0')+':'+String(s).padStart(2,'0')+'.'+ds;}
function ordinal(n){const s=['th','st','nd','rd'],v=n%100;return n+(s[(v-20)%10]||s[v]||s[0]);}
function getInput(){
  const base=steeringFromControls(state.keys,state.mobile);
  const axis=state.mobile.steerAxis||0;
  const steer=Math.max(-1,Math.min(1,(Math.abs(axis)>.03?axis:base)*state.steerSensitivity));
  return {
    gas:state.mobile.gas||state.keys.has('ArrowUp')||state.keys.has('KeyW'),
    brake:state.mobile.brake||state.keys.has('ArrowDown')||state.keys.has('KeyS'),
    steer,
    drift:state.mobile.drift||state.keys.has('Space'),item:state.itemQueued
  };
}
const controlCodes=new Set(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','KeyW','KeyA','KeyS','KeyD','Space','ShiftLeft','ShiftRight']);
window.addEventListener('keydown',e=>{
  if(['INPUT','SELECT'].includes(document.activeElement?.tagName))return;
  if(e.code==='Escape'&&!$('#optionsPanel').classList.contains('hidden')){$('#optClose').click();return;}
  if(state.phase==='menu'){if(e.code==='Escape')setPage('home');return;}
  if(state.watching&&['ArrowLeft','ArrowRight'].includes(e.code)){e.preventDefault();if(!e.repeat)follow(e.code==='ArrowRight'?1:-1);return;}
  if(controlCodes.has(e.code))e.preventDefault();
  state.keys.add(e.code);
  if(['ShiftLeft','ShiftRight'].includes(e.code)&&!e.repeat)state.itemQueued=true;
  if(e.code==='KeyE'&&!e.repeat)$('#camera').click();
  if(e.code==='KeyM'&&!e.repeat)$('#audio').click();
  if((e.code==='Escape'||e.code==='KeyP')&&!e.repeat&&state.mode==='solo')pause(!state.paused);
});
window.addEventListener('keyup',e=>state.keys.delete(e.code));
window.addEventListener('blur',()=>{state.keys.clear();Object.keys(state.mobile).forEach(k=>state.mobile[k]=false);});
for(const b of document.querySelectorAll('.touch')){
  const key=b.dataset.control;
  const press=e=>{e.preventDefault();if(key==='item')state.itemQueued=true;else state.mobile[key]=true;b.classList.add('pressed');try{b.setPointerCapture(e.pointerId);}catch{}};
  const release=e=>{e.preventDefault();if(key!=='item')state.mobile[key]=false;b.classList.remove('pressed');};
  b.addEventListener('pointerdown',press);b.addEventListener('pointerup',release);b.addEventListener('pointercancel',release);b.addEventListener('lostpointercapture',release);
  b.addEventListener('contextmenu',e=>e.preventDefault());
}
// V5 analog steering thumbstick — drag sets state.mobile.steerAxis in [-1,1].
(function(){
  const base=$('#stickBase'),knob=$('#stickKnob');if(!base||!knob)return;
  let active=false,cx=0,radius=46;
  const setAxis=(dx)=>{const a=Math.max(-1,Math.min(1,dx/radius));state.mobile.steerAxis=a;knob.style.transform='translate(-50%,-50%) translateX('+(a*radius*.72)+'px)';base.classList.toggle('active',Math.abs(a)>.05);};
  const start=(e)=>{active=true;const r=base.getBoundingClientRect();cx=r.left+r.width/2;radius=r.width*.4;try{base.setPointerCapture(e.pointerId);}catch{}move(e);e.preventDefault();};
  const move=(e)=>{if(!active)return;const x=(e.touches?e.touches[0].clientX:e.clientX);setAxis(x-cx);if(e.cancelable)e.preventDefault();};
  const end=()=>{active=false;setAxis(0);};
  base.addEventListener('pointerdown',start);base.addEventListener('pointermove',move);base.addEventListener('pointerup',end);base.addEventListener('pointercancel',end);base.addEventListener('lostpointercapture',end);
})();
// V5 Options panel
function applyScheme(){$('#touchControls')?.setAttribute('data-scheme',state.controlScheme);const seg=$('#optScheme');if(seg)[...seg.children].forEach(b=>b.classList.toggle('on',b.dataset.scheme===state.controlScheme));}
$('#options').onclick=()=>{
  $('#optSens').value=Math.round(state.steerSensitivity*100);$('#optSensVal').textContent=state.steerSensitivity.toFixed(1)+'×';
  $('#optMusic').textContent=sound.musicOn?'ON':'OFF';$('#optMusic').classList.toggle('on',sound.musicOn);
  $('#optSfx').textContent=sound.enabled?'ON':'OFF';$('#optSfx').classList.toggle('on',sound.enabled);
  $('#optGfx').textContent=state.graphicsSetting.toUpperCase();$('#optCam').textContent=['CHASE','WIDE','BUMPER'][state.cameraMode];
  applyScheme();$('#optionsPanel').classList.remove('hidden');
};
$('#optClose').onclick=()=>$('#optionsPanel').classList.add('hidden');
$('#optScheme').onclick=e=>{const b=e.target.closest('[data-scheme]');if(!b)return;state.controlScheme=b.dataset.scheme;persist();applyScheme();};
$('#optSens').oninput=e=>{state.steerSensitivity=Math.min(1.6,Math.max(.5,(+e.target.value||100)/100));$('#optSensVal').textContent=state.steerSensitivity.toFixed(1)+'×';persist();};
$('#optMusic').onclick=()=>{if(sound.enabled)sound.initialize();const on=sound.toggleMusic();$('#optMusic').textContent=on?'ON':'OFF';$('#optMusic').classList.toggle('on',on);};
$('#optSfx').onclick=()=>{const on=sound.mute();if(on)sound.initialize();$('#optSfx').textContent=on?'ON':'OFF';$('#optSfx').classList.toggle('on',on);$('#audio').textContent=on?'♫':'♪̸';};
$('#optGfx').onclick=()=>{$('#graphics').click();$('#optGfx').textContent=state.graphicsSetting.toUpperCase();};
$('#optCam').onclick=()=>{$('#camera').click();$('#optCam').textContent=['CHASE','WIDE','BUMPER'][state.cameraMode];};
applyScheme();
// Mobile hardening: stop the iOS/Android long-press "save image / copy / open" callout
// and block page scroll/pinch-zoom while touching the track or the controls.
document.addEventListener('contextmenu',e=>{if(e.target.closest('canvas,.touch,.touch-controls,.hud'))e.preventDefault();},{passive:false});
['touchstart','touchmove'].forEach(ev=>document.addEventListener(ev,e=>{
  if(e.target.closest('canvas,.touch,.touch-controls'))try{e.preventDefault();}catch(_){}
},{passive:false}));
window.addEventListener('gesturestart',e=>e.preventDefault());
function stepSolo(dt){
  if(state.phase==='countdown'){
    state.soloCountdown-=dt;
    const count=Math.max(0,Math.ceil(state.soloCountdown-.5));
    $('#countdown').classList.remove('hidden');$('#countdown').textContent=count||'GO!';
    if(count!==state.lastCount){state.lastCount=count;sound.play(count>0?'tick':'go');}
    if(state.soloCountdown<=0){state.phase='racing';$('#countdown').classList.add('hidden');}
    return;
  }
  if(state.phase!=='racing')return;
  state.seconds+=dt;stepGates(state.gateTimers,dt);
  const input=getInput();
  for(const k of state.players){
    const control=k.ai?inputForAI(k,state.track,state.seconds,state.players):input;
    stepKart(k,control,dt,state.track);
    const oldItem=k.item;
    simulatePickups(k,state.track,state.seconds,Math.random,state.players,state.gateTimers);
    if(!oldItem&&k.item&&k.id===state.id){sound.play('pickup');fx?.burst('boost',k.x,k.z,2.7,12,.35);}
    if(control.item&&k.item){const used=activateItem(k,state.players,state.seconds,state.obstacles);itemEffect(k,used,k.id===state.id);}
    if(k.ai&&k.item&&Math.random()<dt*.2){const used=activateItem(k,state.players,state.seconds,state.obstacles);itemEffect(k,used,false);}
    if(k.completed&&!k.finishTime)k.finishTime=state.seconds;
  }
  resolveKartCollisions(state.players);
  if(input.item)state.itemQueued=false;
  state.obstacles=stepObstacles(state.obstacles,state.players,dt);
  if(!state.finishSeconds&&state.players.some(k=>k.completed&&!k.ai))state.finishSeconds=state.seconds;
  if((state.finishSeconds&&state.seconds-state.finishSeconds>45)||state.players.every(k=>k.completed)||state.seconds>450)showResults(state.players);
}
function stepOnline(dt,t){
  if(state.phase==='countdown'){
    state.countdown=Math.max(0,state.countdown-dt);
    const count=Math.max(0,Math.ceil(state.countdown-.5));
    $('#countdown').textContent=count||'GO!';
    if(count!==state.lastCount){state.lastCount=count;sound.play(count>0?'tick':'go');}
    return;
  }
  if(state.phase!=='racing')return;
  // Visual smoothing only: physics and pickups remain authoritative on Node.
  // Interval-based interpolation (uses the measured snapshot gap) replaces fixed
  // exponential smoothing, so karts glide instead of catching-up-then-waiting.
  const interval=Math.max(.03,Math.min(.2,state.snapInterval||.066));
  for(const [id,pair] of state.targets){
    const f=Math.min(1,dt/(id===state.id?interval*.55:interval));   // your own kart tracks tighter
    pair.current=interpolateSnapshot(pair.current,pair.target,f);
  }
  const input=getInput();
  if(!state.watching&&t-state.lastSend>.047){
    if(state.ws?.readyState===WebSocket.OPEN){
      state.ws.send(JSON.stringify({type:'input',...input}));
      // Item presses are one-shot; only clear once transmitted.
      if(input.item)state.itemQueued=false;
    }
    state.lastSend=t;
  }
}
function hud(time){
  if(time-state.lastHud<.09)return;state.lastHud=time;
  const focusId=state.watching?state.watchId:state.id;
  const me=(state.mode==='online'?state.targets.get(focusId)?.current:state.players.find(k=>k.id===focusId));
  if(!me)return;
  const place=rankings(state.players).findIndex(k=>k.id===focusId)+1;
  $('#place').innerHTML=place+`<span>${place===1?'ST':place===2?'ND':place===3?'RD':'TH'}</span>`;
  $('#lap').innerHTML=Math.min(LAPS,me.laps+1)+`<span>/${LAPS}</span>`;
  $('#timer').textContent=formatTime(state.seconds);$('#speed').innerHTML=Math.round(Math.abs(me.speed)*7)+` <span>KM/H</span>`;
  const item=me.item;$('#itemText').textContent= item?({boost:'⚡ TURBO',pulse:'✦ PULSE',shield:'⬡ SHIELD',oil:'◈ OIL',rocket:'🚀 ROCKET',shockwave:'✳ SHOCK',repair:'♥ REPAIR',overdrive:'★ OVERDRIVE',lightning:'🗲 LIGHTNING',warp:'🌀 WARP'}[item]):'EMPTY';
  $('#itemSlot').classList.toggle('charged',!!item);
  const stale=state.mode==='online'&&performance.now()-state.lastPacketAt>2600;
  $('#status').textContent=stale?'⚠ CONNECTION STALLED — CHECKING SERVER':me.drifting?'DRIFT CHARGING · '+Math.round(me.driftCharge*100)+'%':me.boostTimer>0?'⚡ TURBO BOOST':me.spinTimer>0?'HIT! RECOVERING':'';
  sound.update(me.speed);
}
function minimap(t){
  if(t-state.lastMini<.12)return;state.lastMini=t;
  const c=$('#minimap'),ctx=c.getContext('2d');if(!ctx)return;ctx.clearRect(0,0,230,190);
  const xs=state.track.samples.map(p=>p.x),zs=state.track.samples.map(p=>p.z);
  const minX=Math.min(...xs)-16,maxX=Math.max(...xs)+16,minZ=Math.min(...zs)-16,maxZ=Math.max(...zs)+16;
  const scale=Math.min(210/(maxX-minX),163/(maxZ-minZ));
  const project=(x,z)=>[115+(x-(minX+maxX)/2)*scale,96+(z-(minZ+maxZ)/2)*scale];
  ctx.lineCap='round';ctx.lineJoin='round';ctx.beginPath();state.track.samples.forEach((p,i)=>{const [x,y]=project(p.x,p.z);i?ctx.lineTo(x,y):ctx.moveTo(x,y);});ctx.strokeStyle='#1f3453';ctx.lineWidth=11;ctx.stroke();ctx.strokeStyle='#b4c6d6';ctx.lineWidth=5;ctx.stroke();
  for(const k of state.players){const p=state.mode==='online'?state.targets.get(k.id)?.current:k;if(!p)continue;
    const [x,y]=project(p.x,p.z);ctx.beginPath();ctx.arc(x,y,k.id===state.id?5:3.4,0,Math.PI*2);ctx.fillStyle=k.id===state.id?'#ffffff':KART_COLORS[k.color];ctx.fill();if(k.id===state.id){ctx.strokeStyle='#42f5e8';ctx.lineWidth=2;ctx.stroke();}}
}
const driftGeo=new THREE.BufferGeometry();
const driftData=new Float32Array(driftPool.length*3);driftGeo.setAttribute('position',new THREE.BufferAttribute(driftData,3));
driftParticles=new THREE.Points(driftGeo,new THREE.PointsMaterial({color:0xffd36b,size:.48,transparent:true,opacity:.95,depthWrite:false}));
driftParticles.frustumCulled=false;scene.add(driftParticles);if(!lite)fx=new RaceFX(scene,state.quality);
let renderedTime=0,frames=0,fpsTime=0;
function animate(){
  requestAnimationFrame(animate);const now=performance.now(),dt=Math.min((now-lastFrame)/1000,.05);lastFrame=now;renderedTime+=dt;
  if(document.hidden||state.paused)return;
  if(state.phase==='menu'){
    if(state.mode==='menu'&&(page==='drivers'||page==='garage')&&previewReady)preview(dt,renderedTime);
    return;
  }
  if(state.phase==='lobby')return;
  if(state.mode==='solo')stepSolo(dt);
  if(state.mode==='online')stepOnline(dt,renderedTime);
  if(lite){
    if(state.phase==='racing'||state.phase==='countdown'){
      const id=cameraId();
      const me=state.mode==='online'?state.targets.get(id)?.current:state.players.find(k=>k.id===id);
      $('#raceIntro').hidden=state.phase!=='countdown';
      $('#pauseGame').hidden=state.mode!=='solo'||state.watching;
      if(me){
        drawRace($('#viewport'),state,me,renderedTime);
        if(state.phase==='racing')hud(renderedTime);
        minimap(renderedTime);
      }
    }
    return;
  }
  state.world?.update(renderedTime,state.mode==='online'?state.gates:state.gateTimers);
  // Rolling 3-second GPU/load approximation. One-way emergency resolution reduction
  // during races; safe recovery only during menus, avoiding mobile oscillation.
  if(!document.hidden){fpsTime+=dt;frames++;}
  if(fpsTime>3){
    state.fps=frames/fpsTime;frames=0;fpsTime=0;
    const current=renderer.getPixelRatio();const floor=mobileProfile?.75:1.0;
    if(state.fps<48&&current>floor+.07){
      renderer.setPixelRatio(Math.max(floor,current-.13));composer?.setPixelRatio(renderer.getPixelRatio());
      if(state.showBloom&&state.fps<45)state.showBloom=false;
    }else if(state.fps>58&&state.mode==='menu'&&current<state.resolutionCap-.08){
      renderer.setPixelRatio(Math.min(state.resolutionCap,current+.08));composer?.setPixelRatio(renderer.getPixelRatio());
    }
  }
  fx?.update(dt);
  if(previewKarts.length){
    for(const p of previewKarts){const spot=state.track.sample((renderedTime*21+p.offset)%state.track.length);
      p.kart.x=spot.x;p.kart.z=spot.z;p.kart.heading=Math.atan2(spot.tx,spot.tz);p.kart.speed=21;
      updateKartVisual(p.mesh,p.kart,dt,renderedTime);
    }
  }
  if(state.obstacles.length){
    for(const o of state.obstacles){if(!obstacleMeshes.has(o.id)){
      const rocket=o.type==='rocket';
      const geo=rocket?new THREE.ConeGeometry(.7,2.5,9):new THREE.CylinderGeometry(2,2,.08,18);
      const mat=new THREE.MeshStandardMaterial({color:rocket?0xffcc54:0x141725,metalness:.65,roughness:.25,emissive:rocket?0xff561f:0x2c1a4b,emissiveIntensity:rocket?1.4:.38});
      const mesh=new THREE.Mesh(geo,mat);mesh.position.set(o.x,rocket?1.4:.1,o.z);scene.add(mesh);obstacleMeshes.set(o.id,mesh);
    }}
  }
  for(const o of state.obstacles){const m=obstacleMeshes.get(o.id);if(m&&o.type==='rocket'){m.position.set(o.x,1.4,o.z);m.rotation.set(Math.PI/2,o.heading,0);}}
  for(const [id,m] of obstacleMeshes){if(!state.obstacles.some(o=>o.id===id)){scene.remove(m);m.geometry.dispose();m.material.dispose();obstacleMeshes.delete(id);}}
  if(state.phase==='racing'||state.phase==='countdown'){
    for(const k of state.players){const v=state.visuals.get(k.id);const r=state.mode==='online'?state.targets.get(k.id)?.current:k;
      if(v&&r){updateKartVisual(v,r,dt,renderedTime);if(r.boostTimer>0||r.drifting)fx?.trail(r);}
    }
    const focusId=cameraId();
    const me=state.mode==='online'?state.targets.get(focusId)?.current:state.players.find(k=>k.id===focusId);
    $('#raceIntro').hidden=state.phase!=='countdown';
    $('#pauseGame').hidden=state.mode!=='solo'||state.watching;
    driftParticles.material.color.setHex([0xffd36b,0x49ffd7,0xff53ce,0x98ddff][me?.kit?.trail||0]);
    if(me){
      const hd=me.heading;const wide=state.cameraMode===1,bumper=state.cameraMode===2;
      const back=bumper?-1.1:wide?20:13,height=bumper?2.7:wide?12:8.7,look=bumper?17:8;
      const intro=state.phase==='countdown'&&idleMotion?Math.max(0,Math.min(1,((state.mode==='solo'?state.soloCountdown:state.countdown)-1.1)/2.4)):0;
      const spin=hd+3.4*intro*intro*(3-2*intro);
      const goal=new THREE.Vector3(me.x-Math.sin(spin)*(back+(10-back)*intro),height+(4-height)*intro,me.z-Math.cos(spin)*(back+(10-back)*intro));
      camera.position.lerp(goal,Math.min(1,dt*6));
      const focus=new THREE.Vector3(me.x+Math.sin(hd)*look,bumper?2.8:3.15,me.z+Math.cos(hd)*look);
      const target=focus.lerp(new THREE.Vector3(me.x,2.4,me.z),intro);camera.lookAt(target);
      camera.fov+=( (68+Math.max(0,me.speed-22)*.45)-camera.fov)*Math.min(1,dt*2.5);camera.updateProjectionMatrix();
      if(state.phase==='racing')hud(renderedTime);
      minimap(renderedTime);
      for(let i=0;i<driftPool.length;i++){
        const p=driftPool[i];p.life-=dt;
        if(p.life<=0&&me.drifting&&Math.random()<.19){p.life=.3+Math.random()*.65;p.x=me.x-Math.sin(me.heading)*1.8+(Math.random()-.5)*2.5;p.z=me.z-Math.cos(me.heading)*1.8+(Math.random()-.5)*2.5;p.y=.55;p.vx=(Math.random()-.5)*4;p.vz=(Math.random()-.5)*4;p.vy=2+Math.random()*3;}
        if(p.life>0){p.x+=p.vx*dt;p.z+=p.vz*dt;p.y+=p.vy*dt;p.vy-=dt*11;}
        driftData[i*3]=p.life>0?p.x:0;driftData[i*3+1]=p.life>0?p.y:-999;driftData[i*3+2]=p.life>0?p.z:0;
      }
      driftGeo.attributes.position.needsUpdate=true;
    }
  }else{
    const p=state.track.sample(state.track.length*.035),radius=38;
    const a=renderedTime*.085;const goal=new THREE.Vector3(p.x+Math.sin(a)*radius,17,p.z+Math.cos(a)*radius);
    camera.position.lerp(goal,Math.min(1,dt*1.4));camera.lookAt(p.x,1,p.z);camera.fov+=(63-camera.fov)*Math.min(1,dt*2);camera.updateProjectionMatrix();
  }
  if(state.showBloom&&composer)composer.render();else renderer.render(scene,camera);
}
renderSelections();show('menu');setPage(params.has('room')?'rooms':'home');animate();
// Load actual original GLB heroes in the background; fallback racers remain playable
// if a CDN/cache/offline failure prevents models from arriving.
if(!lite)preloadHeroAssets().then(({ready,failed})=>{
  for(const p of previewKarts)installHeroModel(p.mesh,p.kart);
  for(const k of state.players){const g=state.visuals.get(k.id);if(g)installHeroModel(g,k);}
  console.info(`[VOLT RUSH] ${ready}/6 original 3D racers loaded, ${failed} fallback(s)`);
}).catch(e=>console.warn('Original models could not load; keeping fallback racers.',e));
