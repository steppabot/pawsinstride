(() => {
  'use strict';

  // Reuse one short noise sample per audio context for fabric, kibble and water textures.
  const noiseBuffers = new WeakMap();
  function noiseFor(ctx) {
    if (noiseBuffers.has(ctx)) return noiseBuffers.get(ctx);
    const buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * .6), ctx.sampleRate);
    const samples = buffer.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
    noiseBuffers.set(ctx, buffer);
    return buffer;
  }

  // The studio set uses the same felt mallet and glass bell, with a different phrase per action.
  const phrases = {
    browse: [[0, 554, .15]],
    adopt: [[0, 440, .29], [.1, 554, .3], [.21, 659, .31], [.36, 831, .48], [.36, 415, .39]],
    feed: [[0, 370, .18], [.11, 440, .17], [.22, 554, .25]],
    water: [[0, 740, .25], [.12, 554, .27], [.28, 659, .32]],
    play: [[0, 440, .15], [.075, 659, .12], [.19, 554, .15], [.29, 880, .34]],
    clean: [[0, 554, .2], [.085, 740, .22], [.21, 831, .35]],
    bath: [[0, 659, .24], [.105, 831, .25], [.23, 740, .22], [.365, 1109, .37]],
    open: [[0, 494, .17], [.09, 622, .26]],
    close: [[0, 622, .17], [.075, 494, .23]],
    neutral: [[0, 415, .18]]
  };

  function render(style, cue, ctx, start, output) {
    const sources = [];

    function strike(source, at, duration, level, attack, filter) {
      const amp = ctx.createGain();
      const t = start + at;
      amp.gain.setValueAtTime(0, t);
      amp.gain.linearRampToValueAtTime(level, t + attack);
      amp.gain.exponentialRampToValueAtTime(.00005, t + duration);
      if (filter) source.connect(filter).connect(amp);
      else source.connect(amp);
      amp.connect(output);
      source.addEventListener('ended', () => {
        source.disconnect();
        if (filter) filter.disconnect();
        amp.disconnect();
      }, {once: true});
      sources.push(source);
      source.start(t);
      source.stop(t + duration + .006);
    }

    function tone(at, from, to, duration, level, wave = 'sine', attack = .005) {
      const osc = ctx.createOscillator();
      osc.type = wave;
      osc.frequency.setValueAtTime(from, start + at);
      if (to !== from) osc.frequency.exponentialRampToValueAtTime(to, start + at + duration);
      strike(osc, at, duration, level, attack);
    }

    function rustle(at, from, to, duration, level, attack = .004) {
      const noise = ctx.createBufferSource(), band = ctx.createBiquadFilter();
      noise.buffer = noiseFor(ctx);
      band.type = 'bandpass';
      band.Q.value = .8;
      band.frequency.setValueAtTime(from, start + at);
      band.frequency.exponentialRampToValueAtTime(to, start + at + duration);
      strike(noise, at, duration, level, attack, band);
    }

    function drop(at, pitch, level) {
      tone(at, pitch, pitch * 1.65, .095, level, 'sine');
      rustle(at + .004, 2100, 680, .105, level * .55);
    }

    if (style === 'studio') {
      for (const [at, pitch, length] of phrases[cue] || []) {
        tone(at, pitch, pitch, length, .105, 'sine', .008);
        tone(at, pitch * 2.01, pitch * 2, length * .61, .032);
        tone(at, pitch * 3.94, pitch * 3.93, length * .3, .014);
      }
      return sources;
    }

    switch (cue) {
      case 'feed':
        // Quick brittle little cracks with a low, soft bite underneath.
        for (const [at, hz] of [[0, 1950], [.036, 3100], [.15, 2450], [.176, 3650], [.31, 2050]]) {
          rustle(at, hz, 770, .076, .31);
          tone(at, 166, 83, .058, .055, 'triangle');
        }
        break;
      case 'water':
        for (const [at, pitch] of [[0, 375], [.15, 451], [.33, 344]]) {
          rustle(at, 1160, 530, .13, .21, .023);
          drop(at + .034, pitch, .085);
        }
        break;
      case 'play':
        // Compress and release a soft squeaky toy.
        tone(0, 520, 990, .105, .09, 'triangle', .025);
        tone(.095, 980, 580, .165, .095, 'triangle', .013);
        rustle(.014, 2500, 1300, .23, .085, .03);
        tone(.31, 765, 480, .09, .052, 'triangle');
        break;
      case 'bath':
        rustle(0, 850, 2350, .29, .22, .08);
        rustle(.21, 1950, 690, .31, .19, .07);
        drop(.09, 495, .073);
        drop(.24, 650, .068);
        drop(.415, 430, .077);
        break;
      case 'clean':
        rustle(0, 650, 3100, .21, .27, .07);
        rustle(.18, 2650, 700, .19, .24, .045);
        tone(.36, 520, 330, .05, .05, 'triangle');
        break;
      case 'adopt':
        // Collar tags meet, then settle into a soft double ring.
        for (const [at, pitch] of [[0, 1170], [.068, 1550], [.212, 1310], [.25, 1760]]) {
          tone(at, pitch, pitch * .994, .26, .069);
          tone(at, pitch * 2.37, pitch * 2.36, .11, .013);
        }
        break;
      case 'neutral':
        tone(0, 220, 152, .09, .072);
        break;
      case 'browse':
      case 'open':
      case 'close':
        tone(0, cue === 'close' ? 320 : 240, 140, .052, .088);
        rustle(0, 1850, 900, .04, .11);
        if (cue === 'open') tone(.052, 460, 500, .088, .045);
        break;
    }
    return sources;
  }

  window.PupVoices = Object.freeze({render});
})();
