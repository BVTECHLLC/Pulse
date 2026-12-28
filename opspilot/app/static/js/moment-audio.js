// Local interface feedback. Sound never determines whether an action succeeded.
(() => {
  'use strict';
  if (window.SiteSound) return;
  const Audio = window.AudioContext || window.webkitAudioContext;
  const key = 'site.feedback.v1';
  const spanish = document.documentElement.lang.toLowerCase().startsWith('es');
  const controls = new Set();
  let enabled = true, context, output, idle, active = false, generation = 0;
  let last = -Infinity, previous;
  try { enabled = localStorage.getItem(key) !== 'off'; } catch {}

  // Offset, resonant frequency, decay and relative gain. The longer glass
  // overtones are reserved for milestones. Smaller actions have a dry attack.
  const cues = {
    detail:   [[0, 540, .095, .36]],
    progress: [[0, 466, .13, .44], [.064, 700, .15, .35]],
    saved:    [[0, 587, .16, .48], [.072, 783, .22, .32]],
    sent:     [[0, 415, .24, .48], [.09, 622, .3, .45]],
    ready:    [[0, 523, .21, .44], [.082, 784, .36, .42]],
    complete: [[0, 392, .33, .55], [.085, 587, .36, .47], [.17, 784, .53, .42]],
    signed:   [[0, 285, .095, .55], [.025, 554, .26, .52], [.113, 830, .43, .49],
               [.205, 1108, .61, .32], [.205, 554, .53, .25]],
    award:    [[0, 392, .32, .48], [.078, 494, .36, .45], [.156, 659, .45, .43], [.255, 988, .65, .39]],
    bloom:    [[0, 440, .36, .49], [.101, 660, .39, .39], [.171, 880, .49, .28]]
  };
  function release() {
    clearTimeout(idle);
    generation++;
    const old = context;
    context = output = null;
    active = false;
    last = -Infinity;
    try { old?.close()?.catch(() => {}); } catch {}
  }
  function arm(event) {
    if (!event.isTrusted || !enabled || document.hidden || !Audio) return;
    if (event.type === 'keydown' && !['Enter',' '].includes(event.key)) return;
    if (!event.target.closest?.('button, input, select, summary, label, [role="button"], [data-sound-action], a[download]')) return;
    prime();
  }
  function prime() {
    try {
      if (!context || context.state === 'closed') {
        context = new Audio();
        output = context.createGain();
        output.gain.value = .085;
        output.connect(context.destination);
      }
      active = true;
      clearTimeout(idle);
      idle = setTimeout(release, 90000);
      if (context.state !== 'running') context.resume()?.catch(() => {});
    } catch { release(); }
  }
  function strike(hz, start, duration, level) {
    const source = context.createOscillator(), env = context.createGain();
    source.frequency.value = hz;
    env.gain.setValueAtTime(0, start);
    env.gain.linearRampToValueAtTime(level, start + .009);
    env.gain.exponentialRampToValueAtTime(.0001, start + duration);
    env.gain.linearRampToValueAtTime(0, start + duration + .01);
    source.connect(env);
    env.connect(output);
    source.onended = () => { source.disconnect(); env.disconnect(); };
    source.start(start);
    source.stop(start + duration + .012);
  }
  function play(name) {
    if (!active || !enabled || document.hidden || !Object.prototype.hasOwnProperty.call(cues, name)) return;
    const when = performance.now(), ticket = generation;
    const milestone = ['complete','signed','award'].includes(name);
    if (when-last < (previous===name ? 780 : milestone ? 90 : 380)) return;
    last = when;
    previous = name;
    const render = () => {
      if (!active || generation !== ticket || document.hidden || last !== when ||
          performance.now()-when > 320 || context.state !== 'running') return;
      const base = context.currentTime + .006;
      for (const [offset, hz, decay, level] of cues[name]) {
        strike(hz, base + offset, decay, level);
        strike(hz * 2.006, base + offset, decay * .56, level * .13);
      }
    };
    try {
      if (context.state === 'running') render();
      else context.resume().then(render).catch(() => {});
    } catch { /* The visual result stands on its own. */ }
  }
  function sync() {
    const label = spanish ? 'Sonidos' : 'Sound';
    for (const button of controls) {
      if (!button.isConnected) { controls.delete(button); continue; }
      button.setAttribute('aria-pressed', String(enabled));
      button.setAttribute('aria-label', label);
      button.title = spanish ? (enabled ? 'Silenciar sonidos' : 'Activar sonidos') :
        (enabled ? 'Mute sound effects' : 'Enable sound effects');
      button.querySelector('span').textContent = label;
      button.querySelector('path:last-child').setAttribute('d', enabled ?
        'M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13' : 'M16 9l6 6m0-6-6 6');
    }
  }
  function mount(container) {
    if (!container || !Audio || container.querySelector('.site-sound')) return;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'site-sound';
    button.style.cssText = 'display:inline-flex;align-items:center;justify-content:center;flex:none;gap:7px;min-width:40px;min-height:40px;width:auto;height:auto;padding:0 9px;background:transparent;color:inherit;border:1px solid transparent;border-radius:12px;cursor:pointer;font:600 13px/1.25 system-ui,sans-serif;letter-spacing:normal;text-transform:none;white-space:nowrap;box-shadow:none';
    button.innerHTML = '<svg width="18" height="18" style="flex:none;width:18px;height:18px;margin:0;fill:none;stroke:currentColor" viewBox="0 0 24 24" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 9h4l5-4v14l-5-4H3Z"/><path/></svg><span></span>';
    if (container.hasAttribute('data-sound-compact')) button.querySelector('span').style.display = 'none';
    button.addEventListener('focus', () => { button.style.outline = '2px solid currentColor'; button.style.outlineOffset = '-3px'; });
    button.addEventListener('blur', () => { button.style.outline = ''; });
    button.addEventListener('click', event => {
      if (!event.isTrusted) return;
      enabled = !enabled;
      try { localStorage.setItem(key, enabled ? 'on' : 'off'); } catch {}
      sync();
      if (enabled) { prime(); play('saved'); } else release();
    });
    container.appendChild(button);
    controls.add(button);
    sync();
    return button;
  }
  window.SiteSound = Object.freeze({play, mount});
  if (!Audio) return;
  for (const type of ['pointerup','keydown','click']) document.addEventListener(type, arm, {capture:true, passive:true});
  window.addEventListener('storage', event => {
    if (event.key !== key && event.key !== null) return;
    enabled = event.newValue !== 'off';
    if (!enabled) release();
    sync();
  });
  window.addEventListener('pagehide', release);
  document.addEventListener('visibilitychange', () => { if (document.hidden) release(); });
  const init = () => document.querySelectorAll('[data-site-sound]').forEach(mount);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, {once:true});
  else init();
})();
