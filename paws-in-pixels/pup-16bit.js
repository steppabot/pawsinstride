(() => {
  'use strict';
  // A small, mono PCM kit: mix original one-shot instruments into a sample,
  // as a cartridge sampler would, then let the device resample it for playback.
  const rate = 22050;
  const tau = 2 * Math.PI;
  const cache = new WeakMap();
  const lengths = {browse:.10, open:.17, close:.13, neutral:.17, adopt:.92,
    play:.72, clean:.76, bath:.87};

  function makeSample(ctx, cue) {
    const buffer = ctx.createBuffer(1, Math.ceil(lengths[cue] * rate), rate);
    const samples = buffer.getChannelData(0);
    let seed = 9173;
    function noise() {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 2147483648 - 1;
    }
    function layer(at, length, generate) {
      const begin = Math.round(at * rate);
      const count = Math.min(Math.ceil(length * rate), samples.length - begin);
      for (let i = 0; i < count; i++) {
        const t = i / rate;
        // Short edge fades even on impulses keep a clipped sample end from popping.
        samples[begin+i] += generate(t, t / length) * Math.min(1, i / 9, (count-1-i) / 28);
      }
    }
    function pitched(at, duration, low, high, level, overtone = .12) {
      let phase = 0;
      layer(at, duration, (t, u) => {
        phase += tau * (low + (high-low) * u) / rate;
        return level * Math.exp(-4*u) * (Math.sin(phase) + overtone*Math.sin(2*phase));
      });
    }
    function friction(at, duration, corner, level, swell = .05) {
      // Difference of two low-pass bands, with a moving corner and a soft attack.
      let slow = 0, fast = 0;
      layer(at, duration, (t, u) => {
        const n = noise();
        const variation = corner * (1.15 - .63*u);
        fast += Math.min(.92, variation * 5/rate) * (n-fast);
        slow += Math.min(.5, variation * .9/rate) * (n-slow);
        return level * (fast-slow) * Math.min(1, u/swell) * Math.exp(-3.6*u);
      });
    }
    function squeak(at, duration, low, peak, level) {
      let phase = 0;
      layer(at, duration, (t, u) => {
        const bend = Math.sin(Math.PI*u);
        phase += tau * (low + (peak-low)*bend + 14*Math.sin(t*113)) / rate;
        return level * Math.pow(bend,.8) * (Math.sin(phase) + .32*Math.sin(3*phase + .45*Math.sin(phase*1.49)));
      });
    }
    function tag(at, hz, level) {
      pitched(at,.23,hz,hz*.998,level);
      pitched(at,.15,hz*2.71,hz*2.70,level*.28);
      friction(at,.018,5200,level*.6);
    }
    switch (cue) {
      case 'play':
        pitched(0,.087,185,74,.135);
        squeak(.027,.15,620,1145,.095);
        squeak(.176,.135,772,934,.079);
        pitched(.389,.11,162,68,.14);
        friction(.39,.07,1800,.20);
        pitched(.565,.075,142,85,.085);
        break;
      case 'bath':
        friction(0,.28,3700,.32,.11);
        friction(.035,.35,920,.45,.17);
        friction(.387,.31,2700,.31,.20);
        for (const [at,hz] of [[.056,390],[.172,725],[.246,540],[.505,420],[.683,645],[.775,880]]) {
          pitched(at,.089,hz,hz*1.89,.075);
        }
        break;
      case 'clean':
        for (const [at, duration, corner] of [[0,.285,2260],[.319,.26,3490]]) {
          friction(at,duration,corner,.46,.28);
          friction(at+.04,duration*.82,650,.28,.30);
        }
        pitched(.638,.085,760,1110,.085);
        break;
      case 'adopt':
        tag(0,1620,.088); tag(.053,2150,.055); tag(.115,1460,.065);
        for (const [at,hz] of [[.18,392],[.299,494],[.43,587],[.576,784]]) {
          pitched(at,.29,hz,hz,.12,.29);
          pitched(at+.01,.16,hz*1.998,hz*1.998,.04);
        }
        break;
      case 'neutral':
        pitched(0,.135,197,146,.093,.22); break;
      case 'open': case 'close': case 'browse':
        friction(0,.029,2900,.20);
        pitched(0,.048,311,162,.095);
        if (cue !== 'browse') pitched(.037,.085,cue === 'open' ? 590 : 470,cue === 'open' ? 785 : 345,.068);
        break;
    }
    // Quantize once after mixing. The short 22 kHz samples keep the rounded
    // bandwidth and percussive character of a sample-based console.
    for (let i=0; i<samples.length; i++) samples[i] = Math.round(Math.max(-1,Math.min(1,samples[i]))*32767)/32767;
    return buffer;
  }
  // CC0 field recordings, trimmed and downmixed for this game:
  // Feed: "Small dog eating crackers", mewpudding101, freesound.org/s/265637/
  // Water: "Dog Drinking Water 1_1", Joao_Janz, freesound.org/s/483696/
  // The short ruff is the single bark from Leash Run, pitched up and softened.
  const recordings = {feed:'pup-cracker.wav', water:'pup-bowl.wav', bark:'pup-ruff.wav'};
  const pending = new Map();
  function prepare(cue, ctx) {
    if (!recordings[cue]) return;
    if (!cache.has(ctx)) cache.set(ctx, new Map());
    const bank = cache.get(ctx);
    if (bank.has(cue)) return;
    if (!pending.has(cue)) {
      pending.set(cue, fetch(recordings[cue]).then(response => {
        if (!response.ok) throw new Error('Could not load pup sound');
        return response.arrayBuffer();
      }).then(bytes => ctx.decodeAudioData(bytes)).then(buffer => bank.set(cue, buffer))
        .finally(() => pending.delete(cue)));
    }
    return pending.get(cue);
  }
  function render(cue, ctx, start, output) {
    if (!Object.hasOwn(lengths,cue) && !recordings[cue]) return [];
    let bank = cache.get(ctx);
    if (!bank) { bank = new Map(); cache.set(ctx, bank); }
    if (!bank.has(cue)) {
      if (recordings[cue]) return [];
      bank.set(cue, makeSample(ctx,cue));
    }
    const source = ctx.createBufferSource();
    source.buffer = bank.get(cue);
    source.connect(output);
    source.addEventListener('ended', () => source.disconnect(), {once:true});
    source.start(start);
    source.stop(start + source.buffer.duration);
    return [source];
  }
  window.Pup16 = Object.freeze({render,prepare});
})();
