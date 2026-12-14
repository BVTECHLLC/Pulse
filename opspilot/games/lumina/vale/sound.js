// The score and sound effects are performed locally in Web Audio. No audio
// downloads unless explicitly enabled after running ops/import_sounds.py.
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

function clip(id, t, level, pan = 0) {
  if (!clips.has(id)) return false;
  const source = ac.createBufferSource();
  source.buffer = clips.get(id);
  source.playbackRate.value = random(.94, 1.05);
  const length = source.buffer.duration / source.playbackRate.value;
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
  source.start(t);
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

function schedule() {
  if (!enabled || ac.state !== 'running') return;
  const now = ac.currentTime;
  // Schedule on the audio clock. After a tab stalls, skip missed time.
  if (now + .52 >= nextBar) {
    const t = Math.max(now, nextBar), [bass, fifth, notes, answer] = score[bar];
    tone(freq(bass), t, 6.2, .044, 1.5, -.36, freq(bass) * 1.002, strings);
    tone(freq(fifth), t + .22, 5.3, .029, 1.6, .36, freq(fifth) * .997, strings);
    const offsets = bar % 2 ? [.21, .83, 2.53, 2.97] : [0, .42, 1.65, 2.11];
    notes.forEach((note, i) => pluck(note, t + offsets[i], random(.023,.041), -.2 + i * .12));
    if (answer) tone(freq(answer), t + 1.32, 3.7, .023, .42, .29, freq(answer), flute);
    bar = (bar + 1) % score.length;
    nextBar = t + 3.76 + (bar % 8 === 0 ? random(13, 26) : 0);
  }
  if (now >= nextWater) {
    if (!clip('water', now, .14, -.32)) {
      breeze(580, 1270, now, 6.5, .043, 1.74, -.52);
      breeze(1400, 760, now + .6, 7.1, .025, 2.1, .25);
      for (let i = 0; i < 5; i++) {
        const f = random(320, 950);
        tone(f, now + random(0, 3), .14, .006, .012, random(-.6,.2), f * 1.72);
      }
    }
    nextWater = now + random(2.9, 4.1);
  }
  if (now >= nextBird) {
    const pan = random(-.8, .8), f = random(1420, 2070);
    if (!clip('bird', now, .1, pan)) {
      tone(f, now, .17, .009, .052, pan, f * 1.56);
      tone(f * 1.4, now + .21, .25, .008, .034, pan, f * .92);
      if (Math.random() < .6) tone(f, now + .57, .16, .006, .03, pan, f * 1.42);
    }
    nextBird = now + random(11, 32);
  }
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

const gaps = {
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
  if (!enabled || !Object.hasOwn(gaps, name)) return;
  const t = ac.currentTime;
  if (t - (last.get(name) ?? -Infinity) < gaps[name]) return;
  last.set(name, t);
  switch (name) {
    case 'class':
      spellSound(t,job,slot);
      break;
    case 'ready':
      if(motifs[job])motifs[job].slice(1).forEach((note,i)=>tone(freq(note),t+.09*i,.73,.046,.009,i*.14-.14));
      break;
    case 'choose':
      if(motifs[job]){
        tone(freq(motifs[job][0]),t,.46,.049,.012,-.18);
        tone(freq(motifs[job][1]),t+.075,.51,.042,.011,.18);
      }
      break;
    case 'start':
      [50,57,64,69,74].forEach((n,i) => pluck(n, t + i * .17, .068));
      break;
    case 'step': {
      rightFoot = !rightFoot;
      const pan = rightFoot ? .15 : -.15;
      if (!clip(rightFoot ? 'step1' : 'step2', t, .32, pan)) {
        breeze(random(790,1270), 260, t, .16, .067, .017, pan);
        tone(114, t, .15, .035, .01, pan, 61);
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
      if (!clip('splash', t, .65)) breeze(900, 3600, t, .47, .17, .049);
      [347,503,664].forEach((f,i) => tone(f, t + .1 * i, .22, .051, .017, 0, 2 * f));
      break;
    case 'mine':
      if (!clip('mine', t, .21)) breeze(3600, 410, t, .3, .23, .005);
      tone(1252, t, .77, .05);
      tone(1973, t, .38, .037);
      break;
    case 'bell':
      [1,2.01,2.71,4.13,5.36].forEach((r,i) => tone(293.66 * r, t, 5 / r, .1 / (1 + i), .013));
      break;
    case 'open':
      if (!clip('page', t, .31)) breeze(590, 1840, t, .36, .119, .057);
      pluck(69, t + .05, .042);
      break;
  }
}
