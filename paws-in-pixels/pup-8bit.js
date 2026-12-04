(() => {
  'use strict';

  // A mono handheld patch made from pulse duty cycles, stepped triangle and a clocked noise register.
  const sampleRate = 32768;
  const cache = new WeakMap();
  // Entries hold channel, onset, length, initial/final clock frequency, level and optional attack.
  const scores = {
    browse: [['pulse25', 0, .038, 590, 590, .065], ['triangle', .025, .048, 784, 754, .075]],
    open: [['pulse25', 0, .055, 392, 392, .08], ['triangle', .047, .1, 587, 587, .12]],
    close: [['triangle', 0, .058, 587, 587, .11], ['pulse25', .05, .07, 392, 330, .065]],
    neutral: [['triangle', 0, .09, 218, 196, .11], ['pulse12', .066, .046, 165, 156, .046]],
    adopt: [
      ['triangle', 0, .18, 196, 196, .13], ['pulse25', 0, .09, 392, 392, .088],
      ['pulse25', .098, .055, 494, 494, .08], ['pulse50', .16, .12, 587, 587, .085],
      ['triangle', .16, .16, 247, 247, .1], ['noise', .287, .029, 2600, 900, .045],
      ['pulse25', .31, .23, 784, 784, .093], ['triangle', .31, .28, 392, 392, .13],
      ['pulse12', .42, .14, 988, 988, .04]
    ],
    // Two bites with differently spaced little fractures and a low jaw movement.
    feed: [
      ['triangle', 0, .065, 198, 94, .16], ['noise', .006, .04, 9400, 2300, .19],
      ['noise', .048, .032, 5100, 1400, .12], ['pulse12', .085, .023, 385, 155, .063],
      ['triangle', .19, .073, 175, 82, .15], ['noise', .191, .048, 8250, 2600, .18],
      ['noise', .247, .028, 4800, 1600, .115], ['noise', .298, .035, 3150, 680, .079]
    ],
    water: [
      ['noise', 0, .08, 1950, 650, .075, .028], ['triangle', .026, .092, 340, 610, .145],
      ['noise', .15, .08, 2300, 780, .076, .023], ['triangle', .174, .083, 390, 705, .14],
      ['noise', .31, .075, 1680, 590, .075, .019], ['triangle', .335, .11, 305, 520, .13]
    ],
    // A rubber squeak bending up and back down, followed by a soft bounce.
    play: [
      ['pulse12', 0, .086, 485, 1160, .1, .012], ['pulse25', .083, .13, 1160, 535, .095],
      ['triangle', .255, .083, 193, 80, .17], ['noise', .256, .023, 4200, 1200, .1],
      ['triangle', .405, .059, 172, 98, .09], ['pulse12', .421, .064, 675, 493, .053]
    ],
    clean: [
      ['noise', 0, .16, 650, 4350, .123, .058], ['triangle', .107, .054, 221, 146, .055],
      ['noise', .191, .168, 5100, 680, .125, .036], ['pulse25', .378, .058, 692, 880, .065]
    ],
    bath: [
      ['noise', 0, .19, 1800, 6100, .139, .045], ['triangle', .083, .074, 427, 765, .091],
      ['triangle', .168, .083, 607, 903, .085], ['noise', .24, .19, 4600, 940, .115, .04],
      ['triangle', .281, .094, 363, 650, .097], ['pulse12', .445, .05, 770, 1040, .055]
    ]
  };

  function mix(buffer, [channel, at, length, from, to, level, attack = .003]) {
    const offset = Math.round(at * sampleRate);
    const count = Math.round(length * sampleRate);
    let phase = 0, register = 0x5ad3, last = 0, step = 0, velocity = 0;
    for (let i = 0; i < count; i++) {
      const t = i / sampleRate;
      // The pitch register updates at a handheld-style control rate.
      if (i >= step) {
        velocity = from * (to / from) ** (t / length) / sampleRate;
        step += sampleRate / 120;
      }
      phase += velocity;
      if (phase >= 1) {
        phase -= 1;
        const feedback = (register ^ (register >> 1)) & 1;
        register = (register >> 1) | (feedback << 14);
      }
      let wave;
      if (channel === 'noise') wave = (register & 1) * 2 - 1;
      else if (channel === 'triangle') wave = Math.round((1 - 4 * Math.abs(phase - .5)) * 15) / 15;
      else {
        const duty = channel === 'pulse12' ? .125 : channel === 'pulse25' ? .25 : .5;
        wave = ((phase < duty ? 1 : 0) - duty) * 1.65;
      }
      // Simulate a small speaker, then round the envelope through sixteen volume steps.
      last += (wave - last) * .47;
      const decay = Math.exp(-2.55 * Math.max(0, t - attack) / length);
      const envelope = Math.min(1, t / attack, (count - 1 - i) / 100) * Math.round(decay * 15) / 15;
      buffer[offset + i] += last * level * envelope;
    }
  }

  function render(cue, ctx, start, output) {
    const score = scores[cue];
    if (!score) return [];
    if (!cache.has(ctx)) cache.set(ctx, new Map());
    const patches = cache.get(ctx);
    if (!patches.has(cue)) {
      const duration = Math.max(...score.map(note => note[1] + note[2]));
      const patch = ctx.createBuffer(1, Math.ceil(duration * sampleRate) + 2, sampleRate);
      const samples = patch.getChannelData(0);
      for (const note of score) mix(samples, note);
      patches.set(cue, patch);
    }
    const source = ctx.createBufferSource();
    source.buffer = patches.get(cue);
    source.connect(output);
    source.addEventListener('ended', () => source.disconnect(), {once:true});
    source.start(start);
    source.stop(start + source.buffer.duration);
    return [source];
  }
  window.Pup8 = Object.freeze({render});
})();
