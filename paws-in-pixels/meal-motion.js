/* Shared gestures keep every bite and lap timed to the contents of the dish. */
(() => {
  'use strict';

  function smooth(start, end, position) {
    const x = Math.max(0, Math.min(1, (position - start) / (end - start)));
    return x * x * (3 - 2 * x);
  }

  function pulse(position, start, peak, end) {
    return smooth(start, peak, position) * (1 - smooth(peak, end, position));
  }

  function sample(action, seconds) {
    const t = Number.isFinite(seconds) ? Math.max(0, seconds) : 0;
    if (action === 'drink') {
      const phase = (t % 0.35) / 0.35;
      const lap = smooth(0.03, 0.49, phase) * (1 - smooth(0.59, 0.88, phase));
      const sinceContact = t - 0.17;
      const wave = sinceContact < 0 ? -1 : (sinceContact % 0.35) / 0.31;
      return {lift: 0, jaw: 0, lap, ripple: wave > 1 ? -1 : wave, carry: 0, bites: 0};
    }

    const cycle = Math.floor(t / 1.15);
    const step = t % 1.15;
    // Start slightly raised, dip to take a piece, then chew twice with the head up.
    const lift = step < 0.20 ? 0.82 * (1 - smooth(0, 0.16, step)) :
      smooth(0.22, 0.45, step) * (1 - 0.18 * smooth(0.99, 1.15, step));
    const jaw = Math.max(pulse(step, 0, 0.095, 0.205) * 0.73,
      pulse(step, 0.39, 0.52, 0.67), pulse(step, 0.71, 0.84, 0.995) * 0.83);
    const carry = smooth(0.165, 0.205, step) * (1 - smooth(0.47, 0.64, step));
    return {lift, jaw, lap: 0, ripple: -1, carry, bites: cycle + (step >= 0.185 ? 1 : 0)};
  }

  window.PocketMealMotion = Object.freeze({sample});
})();
