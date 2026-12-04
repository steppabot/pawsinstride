(() => {
  'use strict';
  const button = document.getElementById('sound-toggle');
  const Audio = window.AudioContext || window.webkitAudioContext;
  if (!Audio) return;

  // Each note has a start time, length, starting pitch, and optional ending pitch.
  const cues = {
    browse: ['triangle', [[0, .065, 520, 580]]],
    adopt: ['triangle', [[0, .12, 523], [.13, .12, 659], [.26, .12, 784], [.4, .28, 1047]]],
    feed: ['triangle', [[0, .07, 265, 135], [.13, .075, 320, 160], [.27, .085, 290, 150]]],
    water: ['sine', [[0, .13, 510, 290], [.16, .12, 630, 370], [.32, .1, 560, 320]]],
    play: ['triangle', [[0, .09, 392, 660], [.13, .095, 495, 830], [.27, .15, 784, 990]]],
    clean: ['triangle', [[0, .1, 300, 530], [.12, .15, 660]]],
    bath: ['sine', [[0, .09, 410, 750], [.12, .08, 680, 1000], [.23, .11, 490, 875], [.37, .12, 745, 1120]]],
    open: ['triangle', [[0, .06, 494], [.08, .09, 659]]],
    close: ['triangle', [[0, .06, 659], [.08, .085, 494]]],
    neutral: ['sine', [[0, .09, 340, 290]]]
  };
  const key = 'pawsinstride.pocket-pup.sound';
  const styleKey = key + '.style';
  const panel = document.getElementById('sound-panel');
  const enabledInput = document.getElementById('sound-enabled');
  const styleInput = document.getElementById('sound-style');
  const previewButtons = panel.querySelectorAll('[data-cue]');
  const packs = {
    chip8: window.Pup8.render,
    pcm16: window.Pup16.render,
    cozy: (...args) => window.PupVoices.render('cozy', ...args),
    studio: (...args) => window.PupVoices.render('studio', ...args)
  };
  let previewCue = 'play';
  let enabled = true, context, revision = 0;
  const voices = new Set();
  try {
    enabled = localStorage.getItem(key) !== 'off';
    const saved = localStorage.getItem(styleKey);
    if (Array.from(styleInput.options).some(option => option.value === saved)) styleInput.value = saved;
  } catch {}
  function updateButton() {
    enabledInput.checked = enabled;
    button.dataset.muted = String(!enabled);
    for (const preview of previewButtons) preview.disabled = !enabled;
  }
  function silence() {
    revision++;
    for (const voice of voices) {
      // Disconnect before stopping so future notes cannot leak through a mute.
      voice.disconnect();
      voice.stop();
    }
    voices.clear();
  }
  function track(sources) {
    for (const source of sources) {
      voices.add(source);
      source.addEventListener('ended', () => voices.delete(source), {once:true});
    }
  }

  // Never start or resume an audio session from the game clock.
  function unlock(event) {
    if (!event.isTrusted || !enabled || document.hidden) return;
    try {
      context ||= new Audio();
      if (context.state !== 'running') context.resume().catch(() => {});
    } catch {}
  }
  document.addEventListener('click', unlock, true);
  document.addEventListener('keydown', unlock, true);

  const alerts = new Map();
  let retryBarkAt = 0;
  window.addEventListener('storage', event => {
    if (!event.key) alerts.clear();
    else alerts.delete(event.key);
  });

  // Remember each low bowl on this device. Food and water going low together
  // share one ruff. A small top-up near the threshold won't cause a repeat.
  function checkBowls(pet, idle) {
    const token = key + '.bowls.' + (['black-lab','chocolate-lab'].includes(pet.breed) ? 'labrador' : pet.breed) + '.' + pet.bornAt;
    if (!alerts.has(token)) {
      let saved;
      try { saved = JSON.parse(localStorage.getItem(token)); } catch {}
      alerts.set(token, {mask:Number(saved?.mask) & 3, at:Number(saved?.at) || 0});
    }
    const state = alerts.get(token);
    const save = () => {
      try { localStorage.setItem(token, JSON.stringify(state)); } catch {}
    };
    const reset = (pet.food > 30 ? 1 : 0) | (pet.water > 30 ? 2 : 0);
    if (state.mask & reset) { state.mask &= ~reset; save(); }
    const low = (pet.food <= 20 ? 1 : 0) | (pet.water <= 20 ? 2 : 0);
    const now = Date.now();
    if (!(low & ~state.mask) || !idle || document.hidden || voices.size ||
        !enabled || context?.state !== 'running' || now - state.at < 600000) return;
    try {
      // Prepare without playing, then check eligibility again on the next
      // idle tick. A slow download must never bark over a newly opened menu.
      const sources = window.Pup16.render('bark', context, context.currentTime, context.destination);
      if (!sources.length) {
        if (now >= retryBarkAt) {
          retryBarkAt = now + 60000;
          window.Pup16.prepare('bark', context)?.catch(() => {});
        }
        return;
      }
      track(sources);
    } catch { return; }
    state.mask |= low;
    state.at = now;
    save();
    return low === 3 ? 'Ruff! Food and water, please.' :
      low === 1 ? 'Ruff! I’m hungry.' : 'Ruff! I’m thirsty.';
  }

  async function play(cue) {
    if (!enabled || document.hidden) return;
    silence();
    const current = revision;
    try {
      context ||= new Audio();
      if (context.state !== 'running') await context.resume();
      if (styleInput.value === 'pcm16' || cue === 'bark') await window.Pup16.prepare(cue, context);
      if (current !== revision || !enabled || document.hidden || context.state !== 'running') return;
      const start = context.currentTime + .008;
      const render = cue === 'bark' ? packs.pcm16 : packs[styleInput.value];
      if (render) {
        track(render(cue, context, start, context.destination));
        return;
      }
      const [wave, notes] = cues[cue];
      for (const [offset, length, from, to] of notes) {
        const onset = start + offset, end = onset + length;
        const osc = context.createOscillator(), gain = context.createGain();
        osc.type = wave;
        osc.frequency.setValueAtTime(from, onset);
        if (to) osc.frequency.exponentialRampToValueAtTime(to, end);
        gain.gain.setValueAtTime(0, onset);
        gain.gain.linearRampToValueAtTime(.11, onset + .009);
        gain.gain.exponentialRampToValueAtTime(.0001, end);
        osc.connect(gain).connect(context.destination);
        voices.add(osc);
        osc.onended = () => { voices.delete(osc); osc.disconnect(); gain.disconnect(); };
        osc.start(onset);
        osc.stop(end + .005);
      }
    } catch { /* Care actions also work when device audio is unavailable. */ }
  }
  button.hidden = false;
  updateButton();
  function showPanel(open) {
    panel.hidden = !open;
    button.setAttribute('aria-expanded', String(open));
    if (open) styleInput.focus({preventScroll:true});
  }
  button.addEventListener('click', () => showPanel(panel.hidden));
  document.addEventListener('pointerdown', event => {
    if (!panel.hidden && !panel.contains(event.target) && !button.contains(event.target)) showPanel(false);
  });
  document.addEventListener('focusin', event => {
    if (!panel.hidden && !panel.contains(event.target) && event.target !== button) showPanel(false);
  });
  panel.addEventListener('keydown', event => {
    if (event.key === 'Escape') {
      event.stopPropagation();
      showPanel(false);
      button.focus({preventScroll:true});
    }
  });
  styleInput.addEventListener('change', () => {
    try { localStorage.setItem(styleKey, styleInput.value); } catch {}
    play(previewCue);
  });
  for (const preview of previewButtons) {
    preview.addEventListener('click', () => {
      previewCue = preview.dataset.cue;
      play(previewCue);
    });
  }
  enabledInput.addEventListener('change', () => {
    enabled = enabledInput.checked;
    updateButton();
    try { localStorage.setItem(key, enabled ? 'on' : 'off'); } catch {}
    if (enabled) play('open'); else silence();
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden) silence(); });
  window.PocketSound = { play, checkBowls };
})();
