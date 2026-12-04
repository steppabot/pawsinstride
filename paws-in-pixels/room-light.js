(() => {
  'use strict';
  const root = document.documentElement;
  const theme = document.querySelector('meta[name="theme-color"]');
  const colors = { dawn: '#a78a97', day: '#ac8058', dusk: '#ad7463', night: '#233049' };
  let timer = 0;

  function update(smooth = false) {
    clearTimeout(timer);
    if (document.hidden) return;
    const now = new Date();
    const minute = now.getHours() * 60 + now.getMinutes();
    let light = 'night';
    if (minute >= 330 && minute < 450) light = 'dawn';
    if (minute >= 450 && minute < 1050) light = 'day';
    if (minute >= 1050 && minute < 1140) light = 'dusk';

    const previous = root.dataset.light;
    if (previous !== light) {
      if (smooth && previous && document.body && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        // Fade only the outgoing scenery. The LCD and its controls continue to respond.
        const outgoing = document.createElement('div');
        outgoing.className = 'room-afterglow';
        outgoing.dataset.light = previous;
        outgoing.setAttribute('aria-hidden', 'true');
        document.body.prepend(outgoing);
        outgoing.addEventListener('animationend', () => outgoing.remove(), { once: true });
        outgoing.addEventListener('animationcancel', () => outgoing.remove(), { once: true });
      }
      root.dataset.light = light;
      theme.content = colors[light];
      window.dispatchEvent(new Event('pocket-light-change'));
    }
    // Re-read local time so a clock or timezone change is picked up during play.
    timer = setTimeout(() => update(true), 60000 - now.getSeconds() * 1000 - now.getMilliseconds());
  }

  document.addEventListener('visibilitychange', () => update());
  window.addEventListener('pageshow', () => update());
  window.addEventListener('focus', () => update());
  window.addEventListener('pagehide', () => clearTimeout(timer));
  update();
})();
