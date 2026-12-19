import {audio,times} from './sfx.js';
// Original score and synthesized effects with Kenney CC0 accents and a winter foley bank.
// One decode after consent, with no network work, duplicate buffers or autoplay.
let bank, indoors = false, riding = false, afloat = false, pier = false, siege = false;
async function loadWinter() {
  const data = Uint8Array.from(atob(audio), ch => ch.charCodeAt(0));
  bank = await ac.decodeAudioData(data.buffer);
}

// Additional local audio is optional after running ops/import_sounds.py.
let ac, mix, volume, noise, strings, flute, timer, sleepTimer, enabled = false;
let nextWater, nextBird, nextBar, bar = 0, rightFoot = false;
const playing = new Set(), last = new Map(), clips = new Map();
const random = (lo, hi) => lo + Math.random() * (hi - lo);
const freq = midi => 440 * 2 ** ((midi - 69) / 12);

async function loadClips() {
  if (new URLSearchParams(location.search).get('packs') !== '1') return;
  const files = ['water','step1','step2','swing','coin','page','bird','splash','mine','impact','hurt'];
  async function get(file) {
    const response = await fetch(new URL('./sfx/' + file, import.meta.url), {
      credentials:'omit', mode:'same-origin', redirect:'error'
    });
    if (!response.ok) throw Error('Missing local sound');
    return response;
  }
  const manifest = await (await get('manifest.json')).json();
  if (manifest.version !== 1 || !Array.isArray(manifest.clips)) return;
  // Only request known filenames. Missing or undecodable clips keep their synth versions.
  await Promise.allSettled(files.filter(id => manifest.clips.includes(id)).map(async id => {
    const bytes = await (await get(id + '.wav')).arrayBuffer();
    if (bytes.byteLength <= 800000) clips.set(id, await ac.decodeAudioData(bytes));
  }));
}

function buildGraph() {
  ac = new (window.AudioContext || window.webkitAudioContext)();
  mix = ac.createGain();
  volume = ac.createGain();
  volume.gain.value = 0;
  const master = ac.createDynamicsCompressor();
  master.threshold.value = -13;
  master.ratio.value = 5;
  mix.connect(master).connect(volume).connect(ac.destination);

  // A short stereo reflection tail with a slight delay before the first echoes.
  const room = ac.createConvolver(), wet = ac.createGain();
  const impulse = ac.createBuffer(2, Math.floor(ac.sampleRate * 1.7), ac.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const data = impulse.getChannelData(ch);
    for (let i = Math.floor(ac.sampleRate * .022); i < data.length; i++) {
      data[i] = random(-1, 1) * (1 - i / data.length) ** 3;
    }
  }
  room.buffer = impulse;
  wet.gain.value = .26;
  mix.connect(room).connect(wet).connect(master);
  noise = ac.createBuffer(1, ac.sampleRate * 3, ac.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = random(-1, 1);
  const wave = harmonics => ac.createPeriodicWave(new Float32Array(harmonics.length), new Float32Array(harmonics));
  strings = wave([0, 1, .34, .19, .09, .06, .025, .012]);
  flute = wave([0, 1, .17, .054, .013]);
  loadFoley();
  loadWinter().catch(() => {}); // Keep the synthesis layer on codec-limited devices.
  document.addEventListener('visibilitychange', () => {
    if (!enabled) return;
    if (document.hidden) ac.suspend().catch(() => {});
    else ac.resume().catch(() => {});
  });
  // iOS can interrupt a running context after a call or the screen locking.
  const wake = () => {
    if (enabled && !document.hidden && ac.state !== 'running') ac.resume().catch(() => {});
  };
  document.addEventListener('pointerdown', wake, {passive:true});
  document.addEventListener('keydown', wake);
  loadClips().catch(() => {}); // The original score works on its own.
}

function play(source, t, length, level, rise, pan, filter = null) {
  const env = ac.createGain();
  env.gain.setValueAtTime(0, t);
  env.gain.linearRampToValueAtTime(level, t + rise);
  env.gain.exponentialRampToValueAtTime(.00005, t + length);
  const stereo = ac.createStereoPanner();
  stereo.pan.value = pan;
  (filter ? source.connect(filter) : source).connect(env).connect(stereo).connect(mix);
  playing.add(source);
  source.onended = () => playing.delete(source);
  source.start(t);
  source.stop(t + length + .02);
}

function tone(hz, t, length, level, rise = .006, pan = 0, end = hz, wave = null) {
  const osc = ac.createOscillator();
  if (wave) osc.setPeriodicWave(wave);
  osc.frequency.setValueAtTime(hz, t);
  if (end !== hz) osc.frequency.exponentialRampToValueAtTime(end, t + length * .73);
  if (wave === flute) {
    // A little breath vibrato after the note settles.
    for (let i = .17; i < length; i += .05) osc.detune.setValueAtTime(Math.sin(i * 31) * 5, t + i);
  }
  play(osc, t, length, level, rise, pan);
}

function breeze(hz, end, t, length, level, rise, pan = 0) {
  const source = ac.createBufferSource(), filter = ac.createBiquadFilter();
  source.buffer = noise;
  source.loop = true;
  source.playbackRate.value = random(.92, 1.08);
  filter.type = 'bandpass';
  filter.Q.value = 1.15;
  filter.frequency.setValueAtTime(hz, t);
  filter.frequency.exponentialRampToValueAtTime(end, t + length);
  play(source, t, length, level, rise, pan, filter);
}

function clip(id, t, level, pan = 0, pitch = 1) {
  // An explicit local pack takes priority over the winter sprite.
  const sample = clips.get(id);
  if (!sample && !(bank && Object.hasOwn(times, id))) return false;
  const source = ac.createBufferSource();
  source.buffer = sample || bank;
  const [offset, duration] = sample ? [0, sample.duration] : times[id];
  source.playbackRate.value = pitch * random(.94, 1.05);
  const length = duration / source.playbackRate.value;
  // Preserve the recorded dynamics with a static gain and smooth the ends.
  const gain = ac.createGain();
  gain.gain.setValueAtTime(0, t);
  gain.gain.linearRampToValueAtTime(level, t + .003);
  gain.gain.setValueAtTime(level, t + length * .8);
  gain.gain.linearRampToValueAtTime(0, t + length);
  const stereo = ac.createStereoPanner();
  stereo.pan.value = pan;
  source.connect(gain).connect(stereo).connect(mix);
  playing.add(source);
  source.onended = () => playing.delete(source);
  source.start(t, offset, duration);
  return true;
}

function pluck(note, t, amplitude, pan = 0) {
  const f = freq(note);
  tone(f, t, 2.3, amplitude, .009, pan);
  tone(f * 2.002, t, 1.02, amplitude * .42, .004, pan);
  tone(f * 3.01, t, .47, amplitude * .19, .003, pan);
}

// "After the tide" in D. Each phrase has a pair of bowed notes, displaced
// harp notes and an optional answering flute. The two halves breathe apart.
const score = [
  [50,57, [62,69,76,74], 78], [47,54, [59,66,69], 76],
  [43,50, [55,62,71,69]],     [45,52, [57,64,71], 73],
  [47,54, [59,66,69,74], 76], [43,50, [55,62,66], 71],
  [45,52, [57,64,71,69]],     [50,57, [62,69,74]],
  [43,50, [59,62,69], 71],    [50,57, [62,69,78], 74],
  [40,47, [55,64,71,76]],     [45,52, [57,64,73]],
  [47,54, [59,66,74], 78],    [43,50, [55,62,71,69], 76],
  [45,52, [57,64,69,73]],     [38,45, [50,57,62,74], 69]
];

// Eight-bar postcards for the island crossings. Roots, fifths, arpeggios
// and optional lead notes share the scale of the harbor theme. Each new
// location can enter on the previous bar's tail without a hard cut.
const blossom = [
  [43,50,[59,62,66,69],74], [50,57,[62,66,69],78],
  [40,47,[59,64,67,71],76], [45,52,[61,64,69]],
  [43,50,[62,67,71,74],83], [47,54,[62,66,71],81],
  [45,52,[61,64,69,71],76], [50,57,[62,69,74],74]
];
const wake = [
  [50,57,[66,69,74,76],81], [45,52,[64,69,73],76],
  [47,54,[66,71,74,78],78], [43,50,[62,67,71]],
  [38,45,[57,62,66,69],74], [40,47,[59,64,67,71],76],
  [43,50,[62,67,71],79],    [45,52,[64,69,73,76],81]
];
const lantern = [
  [47,54,[59,62,71],78],    [43,50,[55,62,69],74],
  [50,57,[62,66,69,76]],    [45,52,[57,64,73],76],
  [40,47,[55,59,64,71],79], [47,54,[54,62,66],78],
  [43,50,[59,62,67,69],74], [38,45,[57,62,69]]
];
// "Lights on the Sill" – a little waltz for snow bells, harp and low strings.
// The cabins share Willowstead's tune on a soft wooden music box.
const snowbells = [
  [38,45,[66,69,74,78],81], [47,54,[66,74,78,76],74],
  [43,50,[67,71,74,78],83], [45,52,[64,69,73,76],81],
  [42,49,[66,69,73,78],76], [43,50,[67,71,74,79],78],
  [45,52,[64,69,76,73],81], [38,45,[62,69,74,78],74]
];
const hearthScene = {song:snowbells, span:3.4, voice:'mallet'};
// Names map to music, bar duration, voice and environmental details.
const scenes = {
  harbor: {song:score,    span:3.76, voice:'harp',   coast:true},
  bloom:  {song:blossom,  span:3.14, voice:'flute',  birds:true},
  shoal:  {song:wake,     span:3.48, voice:'glass',  coast:true},
  mist:   {song:lantern,  span:4.32, voice:'harp',   trees:true},
  sun:    {song:wake,     span:2.96, voice:'mallet', coast:true, birds:true},
  frost:  {song:lantern,  span:4.65, voice:'glass',  trees:true},
  willow: {song:snowbells,span:2.89, voice:'glass', trees:true, birds:true},
  brass:  {song:wake,     span:3.25, voice:'mallet', trees:true},
  dusk:   {song:lantern,  span:4.05, voice:'bow', trees:true},
  wilds:  {song:lantern,  span:4.42, voice:'bow',    trees:true}
};
let scene = scenes.harbor, sky = 'sunny', verse = 0, nextRain = 0, picks = 0;
export function setAmbience(zone, weather) {
  const key = String(zone).toLowerCase();
  const destination = Object.hasOwn(scenes,key) ? scenes[key] : scenes.wilds;
  sky = String(weather || 'sunny').toLowerCase();
  if (destination === scene) return;
  scene = destination;
  bar = verse = 0;
  if (enabled) {
    const now = ac.currentTime;
    nextBar = Math.max(now + 1.35, Math.min(now + 3.4, nextBar));
    nextBird = now + random(3, 8);
    nextWater = now + .62;
  }
}

function mallet(note, t, level, pan, glass = false) {
  const f = freq(note);
  // A wooden tine has a brief, percussive overtone. Glass rings longer.
  tone(f, t, glass ? 3.3 : .82, level, .006, pan);
  tone(f * (glass ? 2.72 : 3.98), t, glass ? 1.18 : .15, level * .21, .003, pan);
  if (glass) tone(f * 1.004, t + .008, 2.1, level * .33, .032, -pan);
}

function phrase(t) {
  const {song, voice, span} = indoors ? hearthScene : siege ? scenes.wilds : scene;
  const [bass, fifth, notes, answer] = song[bar % song.length];
  const duration = span * (sky === 'rain' || sky === 'mist' ? 1.08 : 1);
  const brief = voice === 'mallet', glass = voice === 'glass', quiet = voice === 'bow';
  const a = freq(bass), b = freq(fifth);
  tone(a, t, duration * 1.59, brief ? .031 : .042, brief ? .55 : 1.3, -.31, a * 1.002, strings);
  tone(b, t + .19, duration * 1.32, .024, 1.38, .31, b * .997, strings);
  const offsets = song === snowbells ? [0,1/3,2/3,5/6] :
    brief ? [0,.1875,.375,.6875] : bar % 2 ? [.055,.22,.67,.79] : [0,.11,.44,.56];
  if (song === snowbells && !indoors && bar % 4 === 0) clip('jingle', t, .085, .23);
  // A lighter second pass with space for the lead.
  if (!quiet || bar % 2 === 0) notes.forEach((note,i) => {
    if (verse % 2 && i === 1) return;
    const when = t + duration * offsets[i], pan = (i - 1.5) * .19;
    const level = random(.025,.039) * (quiet ? .64 : 1);
    if (brief || glass) mallet(note, when, level, pan, glass);
    else pluck(note, when, level, pan);
  });
  if (answer && !quiet) {
    const start = t + .34 * duration;
    if (brief || glass) mallet(answer, start, .034, -.24, glass);
    else tone(freq(answer), start, duration, voice === 'flute' ? .031 : .021, .36, .29, freq(answer), flute);
    if (verse % 2 && !brief) pluck(notes.at(-1), t + duration * .875, .019, -.26);
  }
  bar = (bar + 1) % song.length;
  // At the last chord, leave several seconds of the island on its own.
  if (bar % 8 === 0) verse++;
  nextBar = t + duration + (bar % 8 === 0 ? random(7, 16) : 0);
}

function droplets(t, count, spread, level) {
  for (let i = 0; i < count; i++) {
    const when = t + random(0, spread), hz = random(370, 1120), pan = random(-.71, .71);
    tone(hz, when, random(.055, .129), random(.5, 1) * level, .004, pan, hz * 1.86);
  }
}

function environment(t) {
  if (indoors) return;
  const snow = sky === 'snow' || scene === scenes.frost;
  if (t >= nextWater) {
    if (scene.coast) {
      if (!clip('water', t, .14, -.32)) {
        breeze(490, 1220, t, 6.5, .052, 1.74, -.52);
        breeze(1540, 760, t + .62, 7.1, .028, 2.1, .32);
        droplets(t, 4, 2.7, .005);
      }
    } else {
      const wind = scene.trees ? 460 : 1060;
      breeze(wind, wind * 1.65, t, 7.8, .049, 2.1, -.64);
      breeze(1600, wind, t + .72, 7.3, .026, 2.51, .57);
    }
    if (scene === scenes.sun || scene === scenes.bloom) {
      for (let i = 0; i < 4; i++) breeze(4520, 3200, t + 1.5 + i * .17, .19, .008, .036, .45);
    }
    nextWater = t + random(3.05, 4.3);
  }
  if (t >= nextRain && sky === 'rain' && !snow && scene !== scenes.wilds) {
    breeze(2150, 3000, t, 5.2, .046, .93, -.61);
    breeze(3600, 2820, t + .18, 4.83, .034, 1.09, .61);
    droplets(t, 5, 1.7, .006);
    nextRain = t + 1.8;
  }
  if (t >= nextBird) {
    const pan = random(-.8, .8), f = random(1420, 2070);
    if (siege) {
      clip('crow', t, .066, pan, .9);
    } else if (snow) {
      clip('gust', t, .066, -pan);
      mallet(81, t, .013, pan, true);
      mallet(86, t + random(.2, .8), .01, -pan, true);
    } else if (scene.trees || sky === 'mist') {
      clip('gust', t, .078, -pan);
      clip(scene.birds ? 'bird' : 'crow', t + 1.48, .067, pan);
      tone(396, t, .76, .013, .12, pan, 361, flute);
      tone(369, t + .82, .56, .01, .11, pan, 312, flute);
    } else if (sky !== 'rain' && !clip('bird', t, .1, pan)) {
      tone(f, t, .17, .009, .052, pan, f * 1.56);
      tone(f * 1.4, t + .21, .25, .008, .034, pan, f * .92);
      if (scene.birds) tone(f, t + .57, .16, .006, .03, pan, f * 1.42);
    }
    if (!siege && Math.random() < .55) clip('bells', t + 2.3, .062, -pan, .94);
    nextBird = t + (scene.birds ? random(9, 22) : random(14, 32));
  }
}

function schedule() {
  if (!enabled || ac.state !== 'running' || document.hidden) return;
  const now = ac.currentTime;
  // Schedule on the audio clock. After a tab stalls, skip missed time.
  if (now + .52 >= nextBar) phrase(Math.max(now, nextBar));
  environment(now);
}

// Call from a user gesture. Browsers without Web Audio can still play.
export function setSound(on) {
  if (!on) {
    if (!ac || !enabled) return false;
    enabled = false;
    clearInterval(timer);
    last.clear();
    volume.gain.setTargetAtTime(0, ac.currentTime, .006);
    for (const source of playing) source.stop(ac.currentTime + .04);
    sleepTimer = setTimeout(() => ac.suspend().catch(() => {}), 60);
    return false;
  }
  try {
    if (!ac) buildGraph();
    clearTimeout(sleepTimer);
    if (ac.state !== 'running') ac.resume().catch(() => {});
    if (!enabled) {
      enabled = true;
      volume.gain.setTargetAtTime(.74, ac.currentTime, .009);
      nextWater = ac.currentTime;
      nextBird = nextWater + random(3, 7);
      nextBar = nextWater + 1.1;
      timer = setInterval(schedule, 250);
    }
    return true;
  } catch { return false; }
}

// [minimum interval, volume, recorded sound] for small one-shot interactions.
const accents = {
  drip:[.3,.21], cat:[1.2,.35], wardrobe:[.13,.17], dice:[.34,.21], confirm:[.56,.2,'bells'],
  enter:[.3,.35], exit:[.3,.22], fire:[.6,.28], tea:[.44,.21], read:[.22,.38,'page'],
  chest:[.43,.24], eat:[.38,.23], equip:[.21,.25], build:[.16,.26], gem:[.35,.18],
  chop:[.25,.31], shatter:[.42,.19], sail:[.66,.27,'tide'], ride:[.55,.25,'jingle']
};
const gaps = {
  ...Object.fromEntries(Object.entries(accents).map(([id,[gap]])=>[id,gap])),
  seed:.08, water:.12, till:.12, pick:.08, boat:1.1, discover:.72, day:.55,
  start:2, step:.24, attack:.15, hit:.11, quest:.8, loot:.35, hurt:.3,
  wave:.8, fish:.45, mine:.28, bell:1.1, open:.22, class:.095, choose:.11, ready:3
};

// Short motifs in the score's D major palette. These are called once on
// acknowledgement of a local skill, so failed casts and spectators stay quiet.
const motifs=[[69,76,81,86],[50,57,62,69],[59,66,71,74],[66,74,78,81]];
function spellSound(t,job,slot) {
  const notes=motifs[job],ult=slot===2;
  if (!notes||!(slot===0||slot===1||ult)) return;
  switch(job){
    case 0: {
      // Glassy falling stars or a reversed swell for the interrupt.
      const rising=slot===1;
      breeze(rising?430:3600,rising?3250:380,t,.52,.12,.06);
      for(let i=0;i<(ult?7:4);i++){
        const start=t+.063*i, f=freq(notes[rising?i%4:3-i%4]);
        tone(f,start,.58,.047,.008,i%2?.39:-.39,f*.987);
        tone(f*2.01,start,.26,.017,.004,i%2?-.18:.18);
      }
      tone(155,t+.23,.49,.055,.035,0,61,strings);
      break;
    }
    case 1: {
      // A low floor drum followed by the ringing edge of a shield.
      const f=freq(notes[slot===0?0:1]);
      for(let i=0;i<(ult?3:1);i++){
        const beat=t+i*.177;
        tone(f*1.7,beat,.51,.12,.006,0,53);
        breeze(1870,250,beat,.28,.12,.011);
        for(const k of [2,3.01,4.07,7.12])tone(k*f,beat+.025,.91,.064/k,.007,(k-4)*.08);
      }
      if(slot!==0)tone(freq(62),t+.1,1.05,.048,.09,.08,freq(62),strings);
      break;
    }
    case 2: {
      // Alternating slices, then a clipped low downbeat on the finisher.
      const n=ult?5:slot===1?1:2;
      for(let i=0;i<n;i++){
        const beat=t+i*(ult?.088:.139),pan=i%2?-.44:.44;
        breeze(3540,218,beat,.16,.21,.024,pan);
        tone(freq(notes[3-i%3]),beat,.146,.055,.016,pan,freq(54));
      }
      if(slot!==0)tone(189,t+.09*n,.41,.083,.009,0,47,strings);
      break;
    }
    case 3: {
      // Harp and breath tones brighten as a healing blossom opens.
      breeze(680,2640,t,.64,.058,.129);
      const count=ult?4:slot===1?3:2;
      for(let i=0;i<count;i++){
        const f=freq(notes[i]),beat=t+i*.1,pan=(i-1)*.16;
        tone(f*.97,beat,1.06,.042,.04,pan,f,flute);
        tone(f*2,beat+.021,.57,.027,.007,pan);
      }
      if(ult)pluck(86,t+.5,.036);
      break;
    }
  }
}

export function cue(name,job=0,slot=0) {
  if (name === 'enter' || name === 'exit') indoors = name === 'enter';
  if (!enabled || document.hidden || !Object.hasOwn(gaps, name)) return;
  const t = ac.currentTime;
  if (t - (last.get(name) ?? -Infinity) < gaps[name]) return;
  if (name === 'pick' && t - (last.get(name) ?? -Infinity) > 1.75) picks = 0;
  last.set(name, t);
  if (Object.hasOwn(accents, name)) {
    const [,level, id = name] = accents[name];
    if (!clip(id, t, level)) pluck(69, t, .04);
    if (name === 'confirm') [74,81,86].forEach((n,i)=>mallet(n,t+i*.11,.034,0,true));
    if (name === 'chop') clip('leaf', t+.1, .16, .08, .87);
    return;
  }
  switch (name) {
    case 'seed':
      clip('leaf', t, .14);
      clip('grass', t, .18, -.1, .78);
      clip('drop', t + .063, .17, .09, 1.12);
      mallet(74, t + .093, .048, .07);
      droplets(t + .088, 3, .14, .015);
      break;
    case 'till':
      clip('dig', t, .31);
      clip('wood', t, .23, -.1, .75);
      clip('grass', t + .05, .31, .13, .81);
      tone(113, t, .19, .057, .01, 0, 60);
      break;
    case 'water':
      clip('drop', t, .17, -.22);
      clip('splash', t + .09, .22, .1, .79);
      breeze(940, 2700, t, .64, .083, .081, -.12);
      droplets(t + .034, 8, .44, .029);
      break;
    case 'pick': {
      // Consecutive harvests climb through the chord, then settle at home.
      const note = [66,69,71,74,78,81][picks++ % 6];
      clip('pluck', t, .18, 0);
      clip('grass', t + .013, .13, -.16, 1.33);
      mallet(note, t + .038, .058, -.17);
      mallet(note + 12, t + .101, .029, .17);
      break;
    }
    case 'boat':
      clip('tide', t, .35);
      clip('wood', t, .20, -.22, .72);
      clip('wood', t + .26, .13, .22, .86);
      breeze(690, 1860, t + .1, 2.9, .091, .62, .53);
      droplets(t + .14, 6, .67, .019);
      mallet(69, t + .11, .058, -.34, true);
      mallet(74, t + .6, .038, .29, true);
      break;
    case 'discover':
      breeze(600, 2490, t, 1.7, .062, .48);
      [62,69,76,78,86].forEach((n,i) => mallet(n,t + i * .135,.048,(i-2) * .22,true));
      tone(freq(74), t + .5, 2.8, .03, .33, -.21, freq(74), flute);
      break;
    case 'day':
      [50,57,66,69,74].forEach((n,i) => pluck(n,t + .125 * i,.049,(i-2) * .13));
      tone(freq(78), t + .54, 2.3, .033, .23, .18, freq(78), flute);
      nextBird = t + 1.38;
      picks = 0;
      break;
    case 'class':
      spellSound(t,job,slot);
      break;
    case 'ready':
      if(motifs[job])motifs[job].slice(1).forEach((note,i)=>tone(freq(note),t+.09*i,.73,.046,.009,i*.14-.14));
      break;
    case 'choose':
      clip('choose', t, .085);
      if(motifs[job]){
        tone(freq(motifs[job][0]),t,.46,.049,.012,-.18);
        tone(freq(motifs[job][1]),t+.075,.51,.042,.011,.18);
      }
      break;
    case 'start':
      clip('bells', t, .19);
      [50,57,64,69,74].forEach((n,i) => pluck(n, t + i * .17, .068));
      break;
    case 'step': {
      rightFoot = !rightFoot;
      const pan = rightFoot ? .15 : -.15;
      if (afloat && !indoors) { cue('sail'); break; }
      const step = indoors || pier ? 'plank' : riding ? 'hoof' : 'step';
      if (!clip(step + (rightFoot ? '1' : '2'), t, .145, pan)) {
        const snow = scene === scenes.frost || sky === 'snow';
        clip(snow ? 'snow' : 'grass', t, snow ? .077 : .14, pan, rightFoot ? 1.03 : .94);
        tone(114, t, .15, .022, .01, pan, 61);
      }
      break;
    }
    case 'attack':
      if (!clip('swing', t, .18)) breeze(3900, 220, t, .31, .26, .07);
      tone(475, t + .026, .24, .034, .044, -.2, 107);
      break;
    case 'hit':
      if (!clip('impact', t, .25)) breeze(990, 340, t, .19, .27, .005);
      tone(158, t, .34, .13, .005, 0, 49);
      break;
    case 'quest':
      clip('jingle', t, .17);
      [62,69,71,78].forEach((n,i) => pluck(n, t + i * .17, .078));
      tone(freq(74), t + .55, 2.2, .046, .2, .28, freq(74), flute);
      break;
    case 'loot':
      clip('coin', t, .19);
      pluck(81, t, .056);
      pluck(86, t + .1, .05);
      break;
    case 'hurt':
      if (!clip('hurt', t, .25)) breeze(530, 96, t, .51, .18, .019);
      tone(181, t, .55, .12, .016, 0, 64, strings);
      break;
    case 'wave':
      tone(587, t, .46, .055, .066, .1, 737, flute);
      tone(880, t + .23, .56, .044, .072, -.1, 740, flute);
      break;
    case 'fish':
      if (!clip('splash', t, .28)) breeze(900, 3600, t, .47, .17, .049);
      [347,503,664].forEach((f,i) => tone(f, t + .1 * i, .22, .051, .017, 0, 2 * f));
      break;
    case 'mine':
      if (!clip('mine', t, .21)) breeze(3600, 410, t, .3, .23, .005);
      tone(1252, t, .77, .05);
      tone(1973, t, .38, .037);
      break;
    case 'bell':
      clip('bells', t, .23);
      [1,2.01,2.71,4.13,5.36].forEach((r,i) => tone(293.66 * r, t, 5 / r, .1 / (1 + i), .013));
      break;
    case 'open':
      if (!clip('page', t, .31)) breeze(590, 1840, t, .36, .119, .057);
      pluck(69, t + .05, .042);
      break;
  }
}

// Kenney CC0 foley • Impact Sounds & Interface Sounds. See LICENSE-ASSETS.md.
// Mono, 16 kHz, G.711 µ-law. Bundling these tiny transients avoids external
// requests, codec support differences and asynchronous playback on first tap.
const foley = {
  grass: '2MmurKqln5uVkI6Ni4iFh4eFg4OGio2RkpOYn6ivvM9WQzo5Ny8tLSwwOTY9SNu+qpuapKunrLa+vLvGycra53xsUUE9PTw5PURKVlZd9bemoJ2dnp+gn6CioqSkra2st8Tz+lHew1tNScrFWjw3MEG9uLW5wM/V8/tMOj4/MyQgHyAhJCwqKiwuMTc+QERLT1JVXm92/83Mu66tr8Tg9NfExMi3qaSt01BJxKmmqa+5ztj2UF3+TEg+PDc4Qz45V83eSj8/QEFEQ0xISMyurrK8wuDoe1BKRU9MTk1GW+C8rqmoqq2vs77HaN27wNXLvry8wOk9MCwsLzY8Pjw7NzIwPNDd/uhn/mBdWlN41riuuvtNRD8/Q3nOvr74TlXdPzc0O0xIPzk8Pj48P0JD17nf6M7Bu7LETUJ+alPFurS1tbi4uLm8wLy/WlVEUl9Nw7u6uLq+xMbGx8XHyc7Tzs/Qz83K7Xvj22FLPDtZ611OTN1XQE43Q+BeQztbzc3wSW9bODczNzpGz8C3wcbralzCubq5ybzJbeLLfV7NvLi5vLu7vcHGwsLCx8vNzvdjWU1gbUQ1MzEwNDQ2Ojg6PT48Qk1CQEBDQ0JDQEREQkNCRERe/WJwUFL891zg3mTsXFVuVNO/vbu8vr/AyN1dT2rNyMPFxsXIzc3PysjS195nV0tEQ0VEREZEXVZGTmlWVElFSEtLTlxtdmJdWmnbd1xRVVRRVFBPV1dPT1JTUk5LTk5STVZwZWRq297729Pr8vH54tzrduji09h9+mpkfWnw2c/MzcvIwsTM2djW3d7e5ez0bHtg187VxcTEw7y7vLy7u7u8wsbIy83T1NLNzdjf3ex3Zk1LSURFQ0ZOVllPT1NWVk9TWF1fZF5bWVpgWl1tbml1e2xiXl/9d11v8l1PTE9TT1FPVFpZU1ZYV1dbZGRjXllbXvjral5eWl5vaFxc7W19z83b3ulgWV9Za9LZ39/m5m9VVFdSVFVrZlhYW11dY1xZXF1gYmJeaeDg0ttqdGZnXl1bW11dZF5bYWlvcG1tamZua+vM0tnobvl67HNkXVxeYWNv6m5ibmnm8fZzXmBeXl9nZmVgZ2V16vD0e3J+fHv49Xfg0ODP2OLo4dTpbvd5ZGJgY2BfYGpybHB1bG1ramxxcm547tba4+vl+GxnaXd77s7S6f3h6Xdu9ed7cWxwcep16t7q3/jtfubR2dnc7v9oXWbZ0dXe825saWBeXl1dXGFnXmdrZGVjYWFqamVgX2BoefDt5d/p3dntcGhkYWNi9m/64e5uZGFgZGRfXV5fX15hduLYz8vZ6tvd+m5ubWVacN7k6tjS0tvue3RtZmdmbGrj09/tdf55af/p+2NcXl9ndfvm+mlfYWJkXXLW4fhybWnu9t3X4trm3Ort3ubW3ebd3NvZ29fY+XPy597c3d/j6evjc1VOXVVQW1JPU2dw39rX1tne3+tiXnP36eTk3eN6Zl9YVFJSUlBRVFNXWllc+W5mbmFeXvTp4Gz629bZ19/a3OXb3trb4uLk6XNlW1tpeeng3NrZ2t7i6+3r6evw7e3s7fTv8ndqXVVTU1FQUVFSU1/xcl5aV11fX2loeebk62dk7eTr8G9eXPtvX15aWlhbXl1j59jh2tnn6Xro3e1nXWf24tvb4N3mcvLm39/xY1tdXltWVVdcXllZW1xfXF9k+trV1dTV1972aF1s7vBsV1RXWVldX+nc3d7/82b17OjuZF9i8Pzr2tz9+WlZWlp07ebf493l8W9hX11dXl1cWltcafT53u5val5q49fX4ntqc2R26mZlcXDq5HxiW2Fo/eTd33NeXGBgYWRbbd/b5ube3dztfGprdnJwbF9bW2NgZfXt39vc3eTl4N3f4+Df5ezs6OTr7Ozr9Pp7al5WVFhebmVaWnft6O5jW252YF5cWV9lfOPc2t3g8XVlYV1aWlpmaXbp3trb3N/f+GFeXml97vT1bltcWWj4c+zp6m1ufmxlXFxfW1teX3J5aGNiY2NnZ2JhZGJjaWpkZWhqamlrZ2dpaGp+/3J0cHR4/ObvcG91eHJtam5tZ2ptbHpwbG5sb3BsbHH19P9ubW9udXJta3Nyc3J27OL67N7o6+7+4dnX19nZ2tzc3eDh4eDh5OPn6enn5vny6uru6+51aGBbWltaWlpcXV5dYWBvfXTrcmViYWBjZmlrfvN6dW5vbG3l3ut+9XZqaGFuaWZlaXBxbe7f5ub07nn373t5fWlhX2BjZWZmZWd0dGz38G/+fW90dXBvaWtqam1sbW1tb3D37vT69H1xb2xtbmtsbW1tdPJ9dW9ucHJzbW5wcG5tcHR4cnBubnBwcXFydHVzeXp0dnJ1c291dXt5eHh1eXVycHN3dXV4d3R3dnJxdXZ1c3NzdHZ9d3J0/vXw5N3e5OXd2tra3N7e4e/88erk4ebn5+jo5+rr6+7t8XtqZGRgXV1dXl1eXl9fYWJjZGdxbWpraHDt8XVraGhqa2xubG14cmprbXn9cW5sa21ub2xscG9vb3P9/XR5+nRzdHFwcnRwcXBvb3F3c25vcHN1dXN4eXZ4d3h7dXBxdHl5d3l6dnbz8/z+e3VwdPl9c3NxcHBxcXBucHd1cnX49ffv6PF2+/B0cW9ufXx7cv3yenFuffXs4d7d3eDh4eDg5ufm6PB9bmx8bmpmampiY2NlZ2l3cGtqaWlpamtqbGttfHV5fX1xampqbW5sbnBubW5tcHFvdu7r4t/o7efl4+Hl/G5sfu55ZmRmZGz0fHBwbWhvdnP46+13bGdpa2ppa2trbPjp+Hl2cHB87e33dWxtaXvq5+bp6uvr8nxxa2hoaWdpcW538uvq7PDq7Xx+bGpoZWRlZ2hrbG1tbGxxbHjr7+3y8ezr6+zu7/P79fH09/tyaGdx+vd4bm9td/92b2hmb3Jwc339efp7efn3fnVtaWpsa2lobXhxbWxrbG1ubm9udHhzcG5wcXB3enf+dnR6cW9xeHd2d3h2dHJycHt+ffX3/Pr5/Hp1dH79dXR3eXd8/X1+eHR1dHFxb3Z5fHh1e3x5e3lycG92eHNxdn54evv9enN4d3FycHBwcnb9+3x3cnJzcnF2//r49/f29/79/3ZxcHh9fXZxb29vcHR0dnZ1c3J0dXd0c3R2dnZ1dXd2dXZ3dXR4end6fX38/P39/n15dXd4eHVzcnJzc3N0dXV1dnV1dnZ2dHV0eHx7eHl5e3l3d3h3dnh4dnZ2dnZ3eXt6e3l4eXl4eXd5eHh4eXl2d3h4eXh3d3h4eHh5enl4eHd3enl5eXl5eXZ1dnh4dnd4eXl3eHd4eHd4eHh4eHh5d3d4d3h4eHh4d3l5eXp7eXh4eHl4eHh4eHp5enl3eHd2d3h5eXh3d3d3dnZ3d3Z3eHl4d3d2d3d4dnV2eHl5eXl5eHl5eXl5eHd2dXh4d3d3d3h5eXh4eHl4d3d3eHh4eXl4d3d3eHh4eXh5eHd4eHh4eHh4eHl5eHh4eHd4eHh4eHh4d3h4eHh4eHh4eHh4eHh4eXh4d3d4eHh4eHh4eHh3eHh4eHh4eHh4eHh4d3d4eHh4d3d3eHh4eHh4eHh4eHh3eHh4eHh4eHh4eHh4eHl5eHl4eHh4eHh4eHh4eHh4eHh4eHd4eHh4d3d3d3d3d3d4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4d3d4eHh4eHh4eA==',
  snow: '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V11maXD76ODu7uTPyM/b7PB+dWhhW1RVVVBRUFBUWVZh9mhlYF1YV1NUUlNZVlRTUU9RU1NRTk70va+oo5+dnJycnqCkqa61vcrea1BHQD49Pj09PT49QFzLurOxs7a9xs7cfV1TTEdDQT9ARENDQD49Pj9AQUFBP0BASk5ayL67vL7Cyc3V4HpdUk1KS0hHRUZLS0pKTU1MTExNS0pKTk1OXnvg5/5xamFgWllXVnJsbv/z1dnbz8jBwsPI0dfnfWVYVVJSVFBMSUlJSUhHSUlGQ0REREVEQ0NFR0VHSUhHSWv0aWxrbGVg3NDQ0c7U0crPzMW9vL7CytDU3eDocWhfV09NW9vUztrk3/HUyc3Py83T3HpnX11YUU9NTEtLSkpMTU1MUHBwaWpdWVNQUE5MS0xQVFFRVFBm3uPh4+by/nhmY2dfY11f9XtsaWps2tfMwsrLxsbFycvTzMjNzM3CytTc6OXZ6+bndmheWlBZXltZZ1/+4nBlWVhc7trl++Xe5t3l+P19ZXne3djU29fZ2tzj5eHGurawrqypqKampaSkpKWmpqamp6ioqampqquttL3I2WhORT86NzQxMC8vLi8vLy82PDk4NzY1NTU2Njc3OTk6Ojo8PUNFTE1LSUZGTk5KS0tLUE1LSUdHR0dGTVNRUU1MS0tMTExNTUtKS0xLTExNTE1PTk1PTk9QT1FQUlNUV1hXWFdYWFlbWllcX15fX2Ffcejv9fx6fefn7PL6e3RraWVjYHHo9f11bm9rZ2ZiX19hX19gYGJjYmRlZmRnaGxtbm7x5u/2fXh179rS09ba3eLj2t7l5unq7/t5bmpoZWFgXlxdW1taW1plb25waWhna21qZmFfYWFfX2FjY2VoZnPZzcrIycrN0NXW0tvj7vl3amZkYWBgXlxcXFxdXVxbW1tucmxs5cvCvbm3tLW4ub2/xMnM0tzqe2deWltcWVVRT05NTUxRVlVUU1NTUVFSUVJTU1VbYW5wbmhjY23fzsfBvbu5ubi4uLe3t7e4uLm5ury+wMXK0NrmfGRbWldWVE9NS0tLTUxLTE1NUFJQT05OT09OT09PT1BRUlNTU1NVWllZWllcXV1dXFtaWlxdXl5eXmBiY2NiY2VlZWdnZ2ZiYmRmamtqaWhpaWprbGxtb25vcXBwcG1samptbnBxcXNycXR6+ff6+vr6/H54cm9xc3N0c3FwdnZ4+/bv6+nn5eXk5OTj4+Tk5ent8PD0+f16dHNxcXRwbW5wbm1sa2tqa2pqamlpaGhoaGpra2trbXR7/Pbx7uzr6+vt8PT5/3l0dnVxbm1sa21vbW5ubW1sbGtra2tra2tra2tsbGxtbW1ubm5ubm9vcHJzc3JzcnJydHV0dXR0dHRzcnJycnJycXJzdHZ0dXR0dXR0dHNzc3V0dHNzc3NzdHR0dHR2eXp6enl5enl4eHl4d3d2dnZ2d3d2dnZ3dnV1dnV1dXV0dXV1dXR0dXV2dnZ3d3d3d3d4eXl6enl4eHd4eHh5eXh4eHd3d3Z2d3d3dnZ2dnV1dXV2dnZ2dXV1dXV1dXV1dXV3d3d3dnd3d3d4eXh5eXh4eHh4eHh4eHh4eHh5eXl5eXl5enl5eXl5enl5eXl5eHl5eXl5enp6enp6enp6e3t7e3t7enp6enp6eXp6eXl5eXl4eHl5eXl5eXl5eXl5eXl5eXl5eXh4eHh4eHh4eHh4eHh4eXh4eHh4eHh4eHh4eHd3d3d3d3d3d3d3eHh4eHh3d3d4eHh4eHh4eHh4eHh4eHh4eXh4eHh4eHh5eXk=',
  wood: 'ca2cmpeTkI6Ni4qJiIeHhoWEg4eNlqGqt8xUOiwjHhoXFxcYGBgZGBYTEA4MCwoJCAcGBQYHCQwPFiAuPu68raWfnJiWk5GSlZmeqLpYMSUeGhcVEhEQEBESExUXGhwfIygsLzU6PkJITE9VXW7m0se9t7Guq6qoqKipq62yusfsSzswKyYiHx4dHBwdHR8hJSovOkrwx7qzrquqqaioqaqrra6vsbS2uLq8vsHGzNbqZFFHPzo1MC4sKignJiUlJSYoKSwvNDtEV+XLv7mzr66srKurq6ytra6vsLGytLW3uLq9wMbO3m1SRj04My8sKignJiYmJygpKy4yOT9Nb9TFvLeyr66tra2urrCztrm9wMXKz9Xa3+To6+7w9ft7cGlhXFZRTUpHRUJAPz8/P0FDRklNU1tnfevg29jX19jb3+fzd2lhXVpZWVteZXLw4NfPysbCv728u7u7u7y9v8LGy9Ld8mdYT0pFQj8+PTw8PDw8PT4+QEFERkhKTU9UWV9qfure18/Lx8O/vbu5t7a0s7Kys7S1t7q9wsrX+lhKQDs2Mi8uLSwsLS4vMjY7QUxf487Evbm2tLOzs7W3ur7Dy9bqaFhPS0lISUtOVF1t7dzUzsvJycrM0NnobVlOR0I+PDs7Oz0/RUxa/NfKwby5trSzs7W3ur7G0u9ZSkA7NzQyMTEyNDc6P0dSbN7Oxb+8urm4ubq7vcDGy9Lb6P1uaGZnbHjz597a19XU1trg721bUElDPzw6ODc2Njc5Oz5ETFr92czDvru4trW0tbW3ubu+wcfM093remlgXVtaWVlaWlpZWFZUUE5LSUdEQkA/Pz8/QUNGSk9YZvPd0svHwr++vby8vL2+v8LFyMzQ1t3m8XttZ2FeXFpZV1ZUUlBPTk1MS0tKSkpLTE1PU1hdZnTy5d3X08/NzMvLy8vMzM3P0NPV2Nrc3t/i5Ofp7O/1/XduaGFdWVVST05NTEtMTE1PUVZbY3D15dzW0c7My8rKysvMzdDU2d7m8HttZV9cWllYWFhYWVpbXV5fYmRmaWtucnj+9u7q5N/c2dbT0c/Ozs7Oz9DS1trf6PdwZF1XU09NTEtLS0xNTlBTV1tgaHL77ufh3tza2NfW1dTT0tLR0M/Pz8/Pz8/Q0tXY3OHr/G1gWlRPTEpIRkVERUVGSEtNUVhfbvXk29XPzcvKycjJycrLzc/S1tre4+rw+nx1cW9ubm5ubm9vbm1samhmY2BeXFtaWVhYWFhZW11gZWx2+u3m4NzZ19XT0tHR0tPU1tja3eDl6/D6e3Nua2lnZmZmZmdnaGprbG1tbm5ubm5ubW1tbW1ubnBzd3v99/Ht6ufj4d/e3dzc3N3e3+Hl6e3y+3pybWpnZWRjY2RlZ2ptcnn99vDs6ufm5eTk5ebo6uzv8/j9fHh0cnBwb3BwcnR2eHt9fv79/Pz9/v9+fXx7e3x9//z59fDt6+jl4uDf3t3d3d7f4eTn6/D6enBrZ2NgXl1dXF1dXmBjZ2tweP317uvo5uTj4+Pj5OXm6Orr7e7w8vP09fX09PPy8fDw8PDw8fP19/n8fnt5dnRycG9vb29wcXN0dnh6fH7+/fz7+/r6+vr6+vr5+Pf29PLw7u3s6uno5+fn5+fn6Onr7O7x9fj8fnp3dXNxcG9vb29vcHBxcXJyc3NzdHR0dXZ3eHp9/vv38+/t6ujm5OLh4N/f3+Dh4+Xn6u3x9/56dG9ta2loaGdoaGlrbW5xdXl9/fr39fPy8fDw8PHx8vLz8/T09PPz8vHx8O/v7u7u7u7v7/Dx8vT2+Pr8/n58e3p5eHh3d3d4eHl6e3x9fv/9/Pv6+fj29fX08/Ly8fHx8fLy8/P09fb3+Pn6+/v8/Pz8/Pz7+/r6+fj49/f29vb39/f4+Pn6+vv7+/v7+/v6+vn49/f29fX19fX29/j5+vz9fn17enl4eHh4eXp8fv77+fb08fDu7ezs6+vr6+zs7e7u8PHz9ff5+/z+fn18e3p5eXh3d3Z2dXV1dHV1dXZ3eHp8fv37+PXy7+7s6+rp6Ofn5+fn6Ojq6+zu8PP3+/58eXZzcW9vbm5ubm5vb3BydHZ4en3//fv59/Xz8vDw7+7u7e3s7Ozs6+vr7Ozs7e3u7/Hz9fj7/n16d3VycW9vbm5ubm9wcnV4e378+fbz8O7t7Ozr6+vr7Ozt7u/w8vT2+Pr7/f5+fn19fX19fX19fn5+///+/v79/fz7+/r5+Pf29fPy8fHw8PDw8PDx8vP19vj6+/3/fn18e3t6ent7fH1+//38+/r6+fj39/b29vX19PTz8/Ly8fHw8PDw8PDx8vP09vj6/P59e3l4dnV0dHR0dXd4enx+/fr49vTy8fDv7+/v7/Dw8fLz9PX29vf39/f39vb29fX19vb3+Pn6/P3/fXx6eXh3d3d4eHp7ff/9+/n29fPx8PDv7+/v8PDx8vP09fb3+Pn5+fn5+fn5+Pj4+Pn5+vr7/P3+/359fX19fX1+/v38+/n49vX08/Lx8fHy8vP09fb4+fr7/P39/v7+/f38+/r6+fj39/b29vb39/f4+Pn5+vr6+vr6+vn5+Pj49/f39/f39/j5+vv7/P3+/35+fn7//v38+/r59/b19PPy8vLy8vLz8/T19vf4+fr7+/v8/Pz8/Pz7+/v7+/v7+/v8/Pz8/f39/f38/Pv7+vn49/b19PPz8vLy8vPz9PX29/j5+/z8/f7+/////v79/fz7+vn5+Pf39/b29vb39/f4+Pj5+fn5+fr6+vr5+fn5+fn5+fn5+fr6+vr6+/v7+/v7+vr6+fn5+Pj39/b29vb29vb29vf39/j4+fn5+vr7+/v7/Pz8/Pz8/Pz8/Pz7+/v7+vr6+fn4+Pj39/b29vX19fX19fX29vb39/j4+fn6+vr7+/v7/Pz8/Pz8+/v7+/v7+/v6+vr6+vr6+fn5+fn4+Pj49/f39/b29vb29vb29vf39/j4+Pn5+vr6+/v8/Pz8/Pz8/Pz8/Pv7+/r6+vn5+fj4+Pf39/f39/f39/f3+Pj4+Pj4+Pn5+fn5+fn6+vr6+vr6+/v7+/v7+/v7+vr6+vn5+fj4+Pf39/f29vb39/f3+Pj4+fn6+vr7+/v7+/v7+/v7+vr6+vn5+fn5+Pj4+Pj4+Pj4+Pj4+A==',
  drop: 'yJ6NhoOEiZa8IhQQFSexlYuHiZCmMBcQEh7Ym46LjZnEIRQSGjujko6Qnk8dExUjvpqQkZ3gHxUXJbuakpanOBsVHEailpakSyAZHTqomZurRiIcI/mknKG+Lx8gMreena43Hx8wuZ+esTEeH0OonqlWKSMtyaWivC8kLPGsqLVHKic+sKOuPCQpZa2ouTomLM2prewwLD6/rbZKLTHarrBQKy/SrK5hLCxNsqm7MSY5t6q5PCo1wqu5NytKs7BqLzLXrrZDLj7DudNAOn23vj4tRLau0S8u57C+QDVbuL1AMEu5t2Q4QsvDUDtkuL4/MEi6tXs1Pcu/Ujz7t8E8L024u1I/8MdSN1K4vEI1frnYOD7AuFE1VrzNPT7Ju1s4VrrJOjrLvFg/2r1eNkXDxFhP0s9IO13G1GXW1D836bveQey9XDVKxthYyr1ILkK+wPjSyz0uULi95ftNNT6/tnlCb21AWb7QP1zEWDr5vfNI4u4/Vr/eQefCSDfgvupf3ks+3spQXsPfQ1dpReu51TxP30lYv89Jbn49Tr7LVHlcPl3H5nDOTjzl01XWyEtD32xRy9VGX91O7cxLS9RxXMz8RGP6VdjKU1brRVbE817XTkTj9fTHXkR6Y1HO1lPoZUVx3/TPc0Nz8FHY4VXedk54WlbK3Ut7X1faaVvXYljuU23XYXF2Ue/1VujpXOtaUeFs7thYWFtW0+Bl8FNWemzf6Fz7WVXkcfzrWXVzV+11Y+pgfnRX9mZ041n9bF3kWXLkWvltX/Nfe3hg7l9zd13qX2zxXPZuYvVf+2xh7V34a2HpWvx8XfBieW1k81/4YXX3V+FfZ+5c82dscmxzYfFhbvpb6F9s/WL6X/1ta21q+V95anZtYO9kcWX+b1/1ZX5f/G5lfGT0XfdpbHBp/F3uZW1tb3Fkfmd9X/Vlb3Jl/GH4YP1qbW1ucWh3ZfFc9W1leG5qbHlmdWtyaHdm/2NyeGZsfWdrfWR6Z3Zrbmt8ZW91bWT8bGV5bmpvbmt7Y3N0bGX4ZW9zaW16Zm52a2l6aW9ubWt4Z29xbWl0bWxsdGlxbGx0a2t2bGtvc2lucW1peGpubmxvb2pvb2xrcm1qcm1sb21rc2xqdW1qcW9pc21qdmtqdG5pcG5sb2tucWpsdWpscmxsb29rb21tbmxvbmpzbWpxbWxvbW1ubG5tbG5ubW1xam9va29ubW5tbm5sbm5tbm1ubW1ubW9tbW5tbW1ubm1ubm1tbm1tbW5tbm5tbW5ubW1ubW1tbm5tbm1ubW5tbW1tbm1ubW5tbm1ubW1tbW1ubW5tbm1tbW1ubW5tbm1ubW5tbm1ubW5tbm1tbW1ubW5tbm1tbW1tbW1ubW5tbm1tbW1tbW5tbm1ubW1tbW1tbW1tbW1tbW1tbW1tbW1tbW1tbW5tbm1ubW5tbW1tbW1tbW5tbm1ubW5tbm1ubW5tbm1tbW1tbW1tbm1ubW5tbm1tbW5tbm1ubW5tbm1ubW5tbm1ubW5tbW1tbW1tbm1ubW1tbW1tbW1tbW1tbW1tbW1tbW1tbW1tbW1tbW1tbW1tbW1tbW1tbW1tbW1tbW1tbW1tbW1tbW1tbW1tbW1tbW5tbW1tbW1tbW1tbW1tbW1tbW1tbW1tbW1tbW1tbm1tbW1tbW1tbW1tbW1tbW1tbW1tbW1tbW1tbW1tbW1tbW1tbW1tbW1tbW1tbW1tbW1tbW1tbW1tbW1tbW1tbW1tbW1tbW1tbW1tbW1tbW1tbW1tbW1tbW1tbW1tbW1tbW1tbW1tbW1tbW1ubW1ubW1tbW1tbW1tbW1tbW1tbW1tbW1tbW1tbW1tbW1tbW1tbW1tbW1tbW1tbW1tbW5tbW1ubW1ubW5tbm5ubm5ubW5tbW5ubm1ubm5ubm5ubW5ubm5ubm5tbm5ubm1ubm5ubW5ubm1tbm5ubm5ubm5ubm5ubm5ubm5ubm5ubm5ubm5ubm5ubm5ubm5ubm5ubm5ubm5ubm5ubm5ubm5ubm5ubm5ubm5ubm5ubm5ubm5ubm5ubm5ubm5ubm5ubm5ubm5ubm5ubm5ubm5ubm5ubm5ubm5ubm5ubm5ubm5ubm5ubm5ubm5ubm5ubm5ubm5ubm5ubm5ubm5ubm5ubm5ubm5ubm5ubm5ubm5ubm5ubm5ubm5ubm5ubm5ubm5ubm5ubm5ubm5ubm5ubm5ubm5ubm5ubm5ubm5ubm5ubm5ubm5ubm5ubm5ubm5ubm5ubm5ubm5ubm5ubm5ubm5ubm5ubm5ubm5ubm5ubm5ubm5ubm5ubm5ubm5ubm5ubm5u',
  pluck: 'GCaWpp2w/kefMkPDGzcuZbElxpi1mrg6FSOXno+MopoxKsUPFBmmqauqLjO4wia1JSMtL9BOMJusp6Y4Hharnp2Mm562HdAaExlHoL6pWzw9tyfLSSA6L1lJKK2rsKZJMhjfnaaUmaeiKzk2ERkiqLCtx0pIvTUt2iMzNz3ZMlSkwavZOyAsoKOemKutRy7XHBsewau6tzs56M4vwC8sMS9aPDWprK+vPiYfw6WgmKCtwSlQJxseNaq9sndlX8IwPEIpPUNoYDLTs8Cw5jsjTKaqnp+vsDg/SBwfKbu5tb9STNNHNGgtNUNM1UBEtsS2vkssMq+rpZ+uu0Yu+ysjLOW1ys1GVdDPP3Q6MDg+bk1Avbe+vU0xK8erqp+ot8Y1SjMiKju3v8VaQn3CS1VSMTk7SmlC17C9udg6Kjq3rqWksrpGO0cnKTXFu8HVS07X/T9kODZAR+xYW7rCws9FMTe+r6uosr71PGMzKjBYvsrTXlH0zEhZSzRBRWL2Ssy/xsljPjPls66qrsHbPUdHLjNDy87SdE5r0PBcZTw9QEltUOC9wsN7RjREvratrLnHVkVRMTE5+MbS0l5x0+VMW0I9R05zUE7GxcDIXj043L+5r7TB20xcPTI3UcfNzHVq8OpMVlA/Sk5eXUrhyM3I5Ew9ZcG7tbbAz1ZVTDc6RtvS1XBcaeFpU2dGSVFYYE5hzMvH0FlASs+/u7a+zWtMUjw5QufLz9xeXWp4VmZWS09PXVdZ0cjJzmhHQ/DGvri8yN5OUUU6PljOztX9Y3D8W1tcTFFUX2FV6M3OzexQRlrMw729yNZeVVE+PUvf0NbkZ2n1aVpiUU9VXGhca9PP0NxdSk/ZyMG+xtF4VVlHPkZs1NfdeWj+fF1hWk9VW2dkYd/S1NhzUE35zMbAxM/mW1pPQkZa3Nfd9Wdy9WVgYVRVW2RrYfTX2NjsWk5f1MrFxc3daVpZSUZR79nd6m1t93JgZlpWW2BtZnDd2dngZ1NX5M7Kx8zZ+15eUEhNad7e5Xtt/PxmZmBYW19ra2jp29zefVpWd9XNyszX6mVgWkxNXOje5fZvefhuZmdcXF9pbmj83t3e7mJYY97Rzc3V4nBhX1JOV/zf5O93dP15aWthXGBmbmty5d7f525cXe/X0c7T3vhlYllPVWvl4+z+c3t+bWxpX2FmbG5u8ODh5f1hXXLe1tHS3OxtZV5UVGHv5On1dnZ+cmxtZWJnbHBufefj5e9rX2jp2tXU2ud6aGRaVV166Ojve3V+eW1uamRnbHFwdO7m5ut3Y2P63tnW2uP2bWhfWFts7unu/XZ7/3NvbWdna3Bycfnp5+n6aWNx59zZ2uDudGtmXFtl+ert+Hh4/3pycGtoam5ycXzt6OnxcGVq8ODc29/qfm1qYFxhd+3t9H14fHxzcW5pa250dnnz6+vvemppfuff3d7n9nJsZ15gbvTt8Pt6e312cnFsbG5zdnf77uzu+m5pc+7k39/m8Hpva2Ngaf7u7/d8en56dHRvbW5ydXZ88+3u9Hdsbvjp4+Hl7f1zbmhjZ3fz8PX+en19d3Vybm9ydnZ5+e/u8n5vbXzt5uTl7Ph3cWxmZ2/68vT7e3x+enZ1cG9ydnh5/vPv8vt1bnbz6ubm6/N8dG9qZ2199fX5fnt9fHl3dHBydnl6ffjx8vh6cHL77eno6vD9d3JtaWx3+PX4/nx9fXp4dnJzdXh6fPv08vb/dHF88uzp6+/5enRva2xz/Pb4/H19fnx5eHVzdXh6e/739Pb8eHN4+O7s6+72fndzbmxwfPj3+359fn16eXd1dnl6e3379vb6fHV2/fLt7O71/Xl1cW5vePv4+v59fX58enl3dnh6e3v++ff4/nl2fPfw7u7z+3x4dHBwdv75+v19fH18e3p4d3h6e3x++vf4/Ht3evvz7+/y+X56d3NwdHz7+vz/fX19fHt6eHl6fHx9/Pn5/H14eP/28fDy9/17eHZyc3n9+vz+fn5+fXx7eXl6e3x9/vv6+/57eX369fLy9vt9end0c3j++vv+fX19fXx8fHp6e3x8fvz6+v19env9+PX09vr+fHp3dnh8/fz9/35+fn59fHt6e3t8ff37+vt+e3p++fX0',
};
function loadFoley() {
  for (const [id, encoded] of Object.entries(foley)) {
    const bytes = atob(encoded), buffer = ac.createBuffer(1, bytes.length, 16000);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bytes.length; i++) {
      const u = bytes.charCodeAt(i) ^ 255;
      const magnitude = (((u & 15) * 8 + 132) << ((u >> 4) & 7)) - 132;
      data[i] = (u & 128 ? -magnitude : magnitude) / 32768;
    }
    clips.set(id, buffer);
  }
}

// Retain scalar counters because the local simulator reuses the game objects.
// This keeps the sound of a blocked attack or failed build out of other clients.
let counters, nextWild = 0, nextGuest = 0, nextEmote = 0;

// One close footfall per beat keeps a crowded plaza from drowning out the music.
function neighbors(p, previous, next) {
  if (indoors) return;
  let nearest, range = 8;
  for (const q of next.players || []) {
    if (q.id === p.id) continue;
    const d = Math.hypot(q.x-p.x,q.y-p.y);
    if (d >= 8) continue;
    if (q.voice && next.serverTime >= nextEmote && !previous.players?.find(o=>o.id === q.id)?.voice) {
      clip(q.cat ? 'cat' : 'jingle', ac.currentTime,.17*(1-d/8),(q.x-p.x)/10);
      nextEmote = next.serverTime+760;
      return;
    }
    if (d < range && q.state === 'walk' && !q.skiff) {nearest = q; range = d;}
  }
  if (!nearest || next.serverTime < nextGuest) return;
  const kind = nearest.ride ? 'hoof' : nearest.y > 21 && p.farm ? 'plank' : 'step';
  clip(kind + (rightFoot ? '2' : '1'), ac.currentTime, .074*(1-range/8), (nearest.x-p.x)/10, .91);
  nextGuest = next.serverTime+(nearest.sprint ? 260 : 370);
}
function combatSound(p, effect, now) {
  const {x,y,u,v,kind,at} = effect;
  const explosive = ['Rocket','Bomb','Dynamite'].includes(kind);
  const pan = x => Math.max(-.73, Math.min(.73, (x-p.x)/12));
  const gain = (x,y) => Math.max(0, 1 - Math.hypot(x-p.x,y-p.y)/(explosive ? 32 : 13));
  const near = gain(x,y), far = gain(u,v);
  if (!near && !far) return;
  const t = ac.currentTime;
  if (explosive) {
    // Match districtArt's flash at 49% of a 950 ms flight, allowing for transit.
    if (near && now-at < 320) clip('launch', t, .22*near, pan(x), kind === 'Rocket' ? .82 : 1.2);
    if (!far) return;
    const impact = t + Math.max(0, .466 - (now-at)/1000);
    clip('boom', impact, .25*far, pan(u), kind === 'Rocket' ? .73 : .96);
    breeze(1840, 160, impact, .85, .17*far, .012, pan(u));
    tone(138, impact, .93, .20*far, .008, pan(u), 35);
  } else {
    if (near) clip('swing', t, .20*near, pan(x), kind === 'Knife' ? 1.32 : .91);
    if (far) clip(kind === 'Knife' ? 'impact' : 'clash', t+.095, .19*far, pan(u));
  }
}

export function audibleWorld(previous, next) {
  const p = next.self, town = next.town, now = next.serverTime;
  const a = p.tasks?.camp, tides = p.tasks?.tides, bag = tides?.bag;
  const changed = p.zone !== previous?.self?.zone || p.id !== previous?.self?.id;
  if (changed) {
    indoors = false;
    nextGuest = nextEmote = 0;
    nextWild = now + 4200;
    setAmbience(p.zone, 'snow');
  }
  riding = !!p.ride;
  afloat = !!p.skiff;
  pier = !!p.farm && p.y > 21 && !afloat;
  siege = !!town?.until;
  const old = counters;
  counters = {
    wood:a?.wood ?? 18, meals:a?.meals || 0, cedar:bag?.Cedar || 0,
    prism:bag?.Prism || 0, plot:!!tides?.plot, revision:town?.revision, siege,
    effects:(town?.fx || []).map(e=>[e.at,e.x,e.y,e.u,e.v,e.kind].join('|'))
  };
  // Track construction, damage and planters only on actual layout revisions.
  if (town && (changed || !old || town.revision !== old.revision)) {
    counters.layout = new Map();
    for (const q of town.items) {
      if (q.owner || q.city && !q.npc && q.hp) counters.layout.set(q.id, {
        x:q.x, y:q.y, owner:q.owner, crop:q.crop, water:q.water, stock:q.stock
      });
    }
  } else if (town) counters.layout = old.layout;
  if (!enabled || document.hidden || !old || changed) return;
  const before = previous.self;
  neighbors(p, previous, next);
  if (p.bite && !before.bite) cue('drip');
  if (p.ride && !before.ride) cue('ride');
  if (p.skiff !== before.skiff) cue('boat');
  if (p.weapon !== before.weapon) cue('equip');
  if (counters.prism > old.prism || p.gem && p.gem !== before.gem) cue('gem');
  if (p.cat && !before.cat) cue('cat');
  if (p.voice && !before.voice) cue(p.cat ? 'cat' : 'wave');
  if (counters.plot !== old.plot) cue(counters.plot ? 'seed' : 'pick');
  if (counters.cedar > old.cedar) cue('chop');
  if (!town) return;
  if (p.hp < before.hp) cue('hurt');
  if (counters.meals !== old.meals) cue(counters.meals > old.meals ? 'fire' : 'eat');
  else if (counters.wood < old.wood) cue('build');
  if (old.layout && old.layout !== counters.layout) {
    const close = q => Math.hypot(q.x-p.x,q.y-p.y) < 10;
    for (const [id,q] of old.layout) if (!counters.layout.has(id) && close(q)) cue('shatter');
    for (const [id,q] of counters.layout) {
      const was = old.layout.get(id);
      if (!was && q.owner && close(q)) cue('build');
      if (!was || q.owner !== p.id) continue;
      if (q.crop !== was.crop) cue(q.crop ? 'seed' : 'pick');
      else if (q.water && !was.water) cue('water');
      if (q.stock !== was.stock) cue('chest');
    }
  }
  if (siege !== old.siege) {
    if (siege) {
      // The two rising horns warn everyone in the district when the raid begins.
      for (const i of [0,1]) tone(190, ac.currentTime+i*.68, .65, .08, .18, -.11, 372, strings);
    } else cue('bell');
  }
  if (indoors) return;
  // Snapshot FX persist for almost a second. Trigger only on their leading edge.
  let played = 0;
  for (const [i,key] of counters.effects.entries()) {
    const e = town.fx[i];
    if (old.effects.includes(key) || now - e.at > 600) continue;
    combatSound(p, e, now);
    if (++played >= 5) break;
  }
  if (now >= nextWild && !siege) {
    nextWild = now + random(7600,12500);
    const animal = town.items.find(q=>q.wild && q.hp && Math.hypot(q.x-p.x,q.y-p.y) < 9);
    if (animal) clip(animal.kind === 'Reindeer' ? 'jingle' : 'leaf', ac.currentTime,
      .115, (animal.x-p.x)/12, animal.kind === 'Hare' ? 1.2 : .82);
  }
}
