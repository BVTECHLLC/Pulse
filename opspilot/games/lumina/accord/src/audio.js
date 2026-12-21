import { assetURL } from './asset-url.js';
import { depthPlan } from './depth-plan.js';

// @audio-generated
const RATE = 24000;
const cues = {
  ambient_wind: [3920, 198876],
  water_babbling_loop: [204796, 88729],
  water_drop_medium: [295525, 15223],
  water_splashing: [312748, 25006],
  fire_lighting: [339754, 15604],
  ice_in_water: [357358, 10622],
  jingle_bells_2: [369980, 18948],
  shovel_dig: [390928, 13741],
  coins_gather_small: [406669, 9470],
  sword_unsheath: [418139, 15022],
  sword_clash: [435161, 5249],
  sword_light: [442410, 8638],
  sword_slice: [453048, 14266],
  weapon_unequip: [469314, 12342],
  shot_muffled: [483656, 13199],
  glass_ping_small: [498855, 9469],
  whoosh_1: [510324, 7623],
  bird_tweet: [519947, 10016],
  leaves_chop: [531963, 13654],
  leaves_rustle_quick: [547617, 21099],
  impact_heavy_dull: [570716, 6675],
  stone_rumble: [579391, 16550],
  bricks_drop: [597941, 10595],
  splash_quick: [610536, 7826],
  wood_creak_1: [620362, 52967],
  door_clunk: [675329, 7983],
  human_gulp: [685312, 16492],
  land_in_dirt: [703804, 10367],
  chest_open: [716171, 17846],
  cloth3: [736017, 11226],
  knifeSlice: [749243, 8843],
  knifeSlice2: [760086, 10742],
  metalClick: [772828, 9139],
  bookFlip2: [783967, 9951],
  doorOpen_1: [795918, 21662],
  handleCoins2: [819580, 7701],
  chop: [829281, 5430],
  impactGlass_heavy_001: [836711, 5491],
  impactGlass_light_002: [844202, 3714],
  impactMetal_heavy_003: [849916, 4896],
  impactMetal_medium_000: [856812, 4248],
  impactPlate_heavy_002: [863060, 9979],
  impactPunch_heavy_000: [875039, 9800],
  impactMining_003: [886839, 13762],
  impactBell_heavy_004: [902601, 3246],
  footstep_snow_000: [907847, 4902],
  footstep_snow_002: [914749, 5056],
  footstep_snow_004: [921805, 4876],
  footstep_wood_000: [928681, 2399],
  footstep_wood_002: [933080, 2287],
  footstep_wood_004: [937367, 2351],
  footstep_grass_000: [941718, 2746],
  footstep_grass_002: [946464, 4070],
  footstep_grass_004: [952534, 3115],
  footstep_concrete_000: [957649, 2473],
  footstep_concrete_002: [962122, 2601],
  footstep_concrete_004: [966723, 2675],
  embers: [971398, 136320],
  harborSong: [1109718, 606720],
  warSong: [1718438, 437760],
  iceSong: [2158198, 357120],
};
// @audio-end

// A score and two or three free-running loops at different tempos per location.
// All one-shot voices share this one speaker context and a bounded effects bus.
const scenes = {
  rime: [['ambient_wind',.19,1.38],['iceSong',.20,.93]],
  cinder: [['embers',.24,1.13],['warSong',.20,.88],['ambient_wind',.08,.72]],
  falls: [['water_babbling_loop',.26,1.25],['harborSong',.17,1.06],['ambient_wind',.05,1.12]],
  solar: [['water_babbling_loop',.15,.66],['warSong',.14,.92],['iceSong',.06,.84]],
  orbit: [['ambient_wind',.14,.46],['iceSong',.18,.70]],
  sea: [['water_babbling_loop',.25,.69],['ambient_wind',.15,1.1],['harborSong',.18,.94]],
  settlement: [['ambient_wind',.11,.82],['harborSong',.17,.91],['iceSong',.04,.94]],
  arena: [['warSong',.22,1.10],['embers',.1,.8]],
  orchid: [['ambient_wind',.11,.79],['water_babbling_loop',.14,1.22],['harborSong',.16,1.12]],
  gale: [['ambient_wind',.13,1.34],['embers',.12,1.05],['warSong',.18,1.04]],
  lagoon: [['water_babbling_loop',.21,.51],['iceSong',.14,.81],['ambient_wind',.09,.45]],
  harbor:   [['water_babbling_loop', .135, .83], ['ambient_wind', .07, .91], ['harborSong', .19, 1]],
  interior: [['embers', .15, .96], ['harborSong', .18, .89], ['iceSong', .048, .89]],
  frost:    [['ambient_wind', .20, 1.17], ['iceSong', .15, 1], ['warSong', .08, 1]],
  ember:    [['embers', .23, 1.21], ['ambient_wind', .10, .63], ['warSong', .16, 1]],
  caldera:  [['ambient_wind', .17, .54], ['embers', .20, .7], ['warSong', .19, .79]],
};
const terrain = { rime:'snow',cinder:'concrete',falls:'grass',solar:'concrete',orbit:'snow',orchid:'grass',gale:'concrete',lagoon:'concrete', settlement:'grass',arena:'concrete',sea:'wood',harbor:'grass', interior:'wood', frost:'snow', ember:'concrete', caldera:'concrete' };
const spacing = { step:.17, attack:.065, hit:.065, block:.12, parry:.14, explosion:.09,
  shatter:.09, danger:.4, horn:1.2, boss:1.5, travel:.75, death:.5,
  victory:1.4, chest:.4, startle:.9, breaker:.28 };
const last = new Map();
let ctx, parentGain, limiter, bank, noise, delay = 0, muted = false, resuming, deep = false;
let location = 'harbor', loops = [], voices = 0, stride = 0, swing = 0, combo = -1;
const pitch = (amount=.09) => 1 + (Math.random()*2-1)*amount;
const volume = () => muted || document.hidden ? 0 : .63;

function setVolume() {
  if (ctx) parentGain.gain.setTargetAtTime(volume(), ctx.currentTime, .016);
}

// Decode once at the file's native rate (~10 MB of mono PCM). WebAudio will
// resample only the currently audible voices. No browser streaming dependency.
async function loadBank() {
  const url = assetURL('sounds/sfx.mp3');
  let bytes;
  if (url.startsWith('data:')) {
    // The portable file also works with network connections disabled by CSP.
    const raw = atob(url.slice(url.indexOf(',') + 1));
    const view = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) view[i] = raw.charCodeAt(i);
    bytes = view.buffer;
  } else {
    const response = await fetch(url);
    if (!response.ok) throw new Error('Audio bank HTTP ' + response.status);
    bytes = await response.arrayBuffer();
  }
  let decoder = ctx;
  try {
    decoder = new OfflineAudioContext(1, 1, RATE);
  } catch { /* A single native-rate decoder is also suitable on older Safari. */ }
  bank = await new Promise((resolve, reject) => decoder.decodeAudioData(bytes, resolve, reject));
  const samples = bank.getChannelData(0);
  let peak = 0;
  for (let i = 1; i < bank.sampleRate * .13; i++)
    if (Math.abs(samples[i]) > Math.abs(samples[peak])) peak = i;
  delay = peak / bank.sampleRate - .04;
  blendScene();
}

function unlock() {
  const Audio = globalThis.AudioContext || globalThis.webkitAudioContext;
  if (!Audio) return;
  if (!ctx) {
    try { ctx = new Audio({latencyHint:'interactive'}); }
    catch { return; }
    parentGain = ctx.createGain();
    parentGain.gain.value = volume();
    limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -11;
    limiter.ratio.value = 8;
    limiter.knee.value = 6;
    limiter.attack.value = .003;
    limiter.release.value = .18;
    limiter.connect(parentGain).connect(ctx.destination);
    noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const wave = noise.getChannelData(0);
    for (let i = 0; i < wave.length; i++) wave[i] = Math.random()*2 - 1;
    document.addEventListener('visibilitychange', setVolume);
    // Starting a silent source inside the gesture also unlocks older iOS versions.
    const silent = ctx.createBufferSource();
    silent.buffer = ctx.createBuffer(1, 1, ctx.sampleRate);
    silent.connect(parentGain);
    silent.onended = () => silent.disconnect();
    silent.start();
    loadBank().catch(error => console.warn('Sample bank unavailable. Using synthesis.', error));
  }
  if (ctx.state !== 'running' && !resuming) {
    resuming = ctx.resume().catch(() => {}).finally(() => { resuming = undefined; });
  }
  return resuming;
}

function blendScene() {
  if (!bank) return;
  const now = ctx.currentTime;
  for (const {source, bus} of loops) {
    bus.gain.setTargetAtTime(0, now, .17);
    source.stop(now + .95);
  }
  loops = scenes[location].map(([key, level, rate]) => {
    const source = ctx.createBufferSource(), bus = ctx.createGain();
    const [start, length] = cues[key];
    source.buffer = bank;
    source.loopStart = start / RATE + delay;
    source.loopEnd = source.loopStart + length / RATE;
    source.loop = true;
    source.playbackRate.value = rate*(deep?.87:1);
    bus.gain.value = 0;
    bus.gain.setTargetAtTime(level, now, .35);
    source.connect(bus).connect(limiter);
    source.onended = () => { source.disconnect(); bus.disconnect(); };
    source.start(now, source.loopStart);
    return {source, bus};
  });
}

function route(source, endNode = source) {
  const bus = ctx.createGain();
  endNode.connect(bus).connect(limiter);
  voices++;
  source.onended = () => {
    voices--;
    source.disconnect();
    if (source !== endNode) endNode.disconnect();
    bus.disconnect();
  };
  return bus.gain;
}

function sample(name, level, rate=pitch(), after=0) {
  if (!bank || voices >= 24) return;
  const source = ctx.createBufferSource();
  const [start, length] = cues[name];
  source.buffer = bank;
  source.playbackRate.value = rate;
  route(source).value = level;
  source.start(ctx.currentTime + after, start / RATE + delay, length / RATE);
}

// Sine partials carry impact weight on headphones. A second overtone and the
// recorded transients keep attacks intelligible on small speakers.
function tone(from, to, duration, level, after=0, attack=.004, hold=0, shape='sine') {
  if (voices >= 24) return;
  const source = ctx.createOscillator(), gain = route(source);
  const t = ctx.currentTime + after;
  source.type = shape;
  source.frequency.setValueAtTime(from, t);
  source.frequency.exponentialRampToValueAtTime(to, t + duration*.65);
  gain.setValueAtTime(0, t);
  gain.linearRampToValueAtTime(level, t + attack);
  if (hold) gain.linearRampToValueAtTime(level*.8, t + attack + hold);
  gain.exponentialRampToValueAtTime(.0001, t + duration);
  source.start(t);
  source.stop(t + duration);
}

function burst(high, low, duration, level, after=0) {
  if (voices >= 24) return;
  const t = ctx.currentTime + after;
  const source = ctx.createBufferSource(), filter = ctx.createBiquadFilter();
  source.buffer = noise;
  source.connect(filter);
  const gain = route(source, filter);
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(high, t);
  filter.frequency.exponentialRampToValueAtTime(low, t + duration*.76);
  gain.setValueAtTime(0, t);
  gain.linearRampToValueAtTime(level, t + .006);
  gain.exponentialRampToValueAtTime(.0001, t + duration);
  source.start(t, Math.random()*.52, duration);
}

function chime(notes, interval=.09, level=.085) {
  notes.forEach((hz,i) => tone(hz, hz, .78, level, i*interval, .008));
}

function play(name) {
  // Leave headroom for the resolution of a crowded encounter. The final
  // blow can arrive in the same packet as a dozen other damage events.
  const priority=name==='victory'||name==='chest';
  if (!ctx || muted || document.hidden || voices >= (priority?24:15)) return;
  const t = ctx.currentTime;
  if (t - (last.get(name) ?? -10) < (spacing[name] ?? .05)) return;
  last.set(name, t);
  switch (name) {
    case 'step':
      stride = (stride + (Math.random() < .5 ? 1 : 2)) % 3;
      sample('footstep_' + terrain[location] + '_00' + (stride * 2), .21, pitch(.12));
      if (location === 'harbor' && Math.random() < .015) sample('bird_tweet', .068, pitch(), .22);
      if (location === 'frost' && Math.random() < .035) sample('jingle_bells_2', .058);
      break;
    case 'attack': {
      const index = t - swing < .78 ? (combo + 1) % 3 : 0;
      combo = index;
      swing = t;
      const rate = [1.06, 1.21, .84][index] * pitch(.06);
      sample(['knifeSlice', 'knifeSlice2', 'sword_slice'][index], .52, rate);
      burst(6200, 360, .29/rate, .18);
      if (index === 2) sample('whoosh_1', .23, .85);
      break;
    }
    case 'breaker':
      sample('sword_slice', .39, pitch(.08)*.71);
      sample('impactMetal_heavy_003', .47, pitch(.11)*.75, .045);
      tone(248, 52, .41, .26, .032, .012, .017, 'triangle');
      burst(4270, 270, .38, .18);
      break;
    case 'hit':
      sample(Math.random() < .5 ? 'impactPunch_heavy_000' : 'impact_heavy_dull', .49);
      sample('sword_light', .24, pitch(.18), .014);
      tone(161, 47, .2, .31);
      break;
    case 'block': sample('impactPlate_heavy_002', .58); tone(150, 60, .16, .18); break;
    case 'parry':
      sample('sword_clash', .48);
      sample('impactMetal_medium_000', .39, 1.15, .018);
      chime([1175, 1760], .025, .10);
      break;
    case 'roll':
      sample('cloth3', .40);
      sample('land_in_dirt', .36, pitch(), .22);
      burst(1800, 230, .43, .23);
      break;
    case 'skill':
      sample('glass_ping_small', .32);
      tone(122, 750, .54, .18, 0, .08);
      chime([587, 880, 1175], .067, .11);
      burst(4600, 500, .68, .23, .15);
      break;
    case 'explosion': {
      const rate = pitch(.17);
      tone(175*rate, 32, .89, .59);
      tone(298*rate, 63, .59, .24);
      burst(8400, 140, 1.36, .59);
      sample('shot_muffled', .58, rate*.82);
      sample(location === 'frost' ? 'impactGlass_heavy_001' : 'bricks_drop', .39, rate*.77, .09);
      sample('stone_rumble', .26, rate*.69, .16);
      break;
    }
    case 'shatter':
      sample('impactGlass_heavy_001', .49, pitch(.2));
      sample('impactGlass_light_002', .35, pitch(.2), .085);
      sample('ice_in_water', .28, 1.1, .13);
      chime([1568, 1175, 2093], .043, .073);
      break;
    case 'horn':
      // Brass-like fundamental, fifth and two near-unison harmonics.
      for (const [f, level] of [[110,.19],[164.81,.13],[219.7,.08],[221,.06]])
        tone(f*.944, f, 1.55, level, 0, .14, .68, 'triangle');
      burst(950, 180, 1.31, .17);
      break;
    case 'travel': sample('wood_creak_1', .22); sample('water_splashing', .48, .74, .18); break;
    case 'startle':
      sample('splash_quick', .56, pitch(.09)*.84);
      sample('water_splashing', .32, 1.16, .11);
      tone(255, 710, .17, .15, 0, .012, .017, 'triangle');
      tone(645, 194, .28, .11, .112);
      break;
    case 'plant': sample('shovel_dig', .39); sample('leaves_rustle_quick', .25, 1.1, .14); break;
    case 'water': sample('water_splashing', .43); sample('water_drop_medium', .29, pitch(), .19); break;
    case 'harvest': sample('leaves_chop', .41); sample('coins_gather_small', .26, 1.2, .14); chime([660,880]); break;
    case 'fish': sample('splash_quick', .48); sample('water_drop_medium', .34, 1.1, .17); chime([440,587],.17); break;
    case 'quest': sample('bookFlip2', .33); chime([587,740,880,1175], .11, .12); break;
    case 'ui': sample('metalClick', .13, 1.35); tone(789,960,.082,.061); break;
    case 'door': sample('doorOpen_1', .41); sample('door_clunk', .26, pitch(), .34); break;
    case 'death': sample('impact_heavy_dull', .48); chime([294,233,196,147], .24, .16); break;
    case 'victory':
      // D major over a sustained open fifth, synchronized to the shock wave.
      tone(171, 73.42, 1.64, .23, 0, .09, .41, 'triangle');
      chime([293.66,440,587.33,739.99,880], .125, .13);
      tone(218, 220, 1.68, .103, .24, .089, .43, 'triangle');
      tone(582, 587.33, 1.43, .082, .5, .022, .21);
      sample('impactBell_heavy_004', .39, .68);
      sample('stone_rumble', .19, .78, .016);
      break;
    case 'chest':
      chime([739.99,880,1174.66,1479.98], .093, .113);
      sample('chest_open', .43, .89);
      sample('handleCoins2', .44, pitch(.09), .23);
      sample('glass_ping_small', .31, 1.09, .4);
      break;
    case 'heal': sample('human_gulp', .28); chime([494,587,740], .11); break;
    case 'craft': sample('impactMining_003', .44); sample('impactMetal_heavy_003', .37, 1.1, .24); break;
    case 'danger': sample('impactBell_heavy_004', .47, .79); tone(220,196,.33,.14); break;
    case 'boss':
      sample('stone_rumble', .39, .63);
      sample('fire_lighting', .29, .80, .11);
      tone(102, 49, 1.52, .26, 0, .22, .3, 'triangle');
      tone(121.3, 58, 1.36, .17, .09, .27, .3, 'triangle');
      break;
    case 'draw': sample('sword_unsheath', .44); break;
    case 'sheathe': sample('weapon_unequip', .39); break;
    case 'talk': chime([494,587],.068,.06); break;
    case 'loot': sample('chest_open', .33); sample('handleCoins2', .39, 1.03, .19); break;
    case 'chop': sample('chop', .42); break;
  }
}

export const audio = {
  unlock, play,
  mute(value) { muted = !!value; setVolume(); },
  zone(id) {
    const match=depthPlan(id);
    const key=match?.port||id;
    const next = Object.hasOwn(scenes,key) ? key : 'harbor';
    if (next !== location||deep!==!!match) { location = next; deep=!!match; blendScene(); }
  },
};
