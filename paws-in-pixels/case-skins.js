(() => {
  'use strict';
  // The case is a device preference, independent of the adopted dog's save.
  const key = 'pawsinstride.pocket-pup.console-skin.v1';
  const skins = ['classic', 'domino', 'poodle', 'aussie', 'corgi', 'dachshund',
    'cane-corso', 'german-shepherd', 'labrador', 'black-lab', 'chocolate-lab', 'pearl-poodle', 'goldendoodle', 'rottweiler'];
  let matchId = null, showMatch;
  window.PocketCase = Object.freeze({
    setBreed(breed) {
      const id = breed === 'poodle' ? 'pearl-poodle' : skins.includes(breed) ? breed : null;
      if (matchId === id) return;
      matchId = id;
      showMatch?.();
    }
  });
  const root = document.documentElement;
  const valid = value => skins.includes(value) ? value : 'classic';
  function applySkin(value) {
    const skin = valid(value);
    if (skin === root.dataset.skin) return;
    root.dataset.skin = skin;
    // WebKit can keep a color filter on the old ear layer even after
    // switching to a shadow-only filter. Give each skin fresh ear layers
    // without remounting the game, the picker, or its focused control.
    for (const ear of document.querySelectorAll('.dog-toy > .dog-ear')) {
      ear.replaceWith(ear.cloneNode(false));
    }
  }
  let saved;
  try { saved = localStorage.getItem(key); } catch {}
  root.dataset.skin = valid(saved);
  const seasonKey = 'pawsinstride.pocket-pup.seasonal-decor.v1';
  let decor = true;
  try { decor = localStorage.getItem(seasonKey) !== 'off'; } catch {}
  window.PocketSeason = Object.freeze({
    active: () => decor && new Date().getMonth() === 11
  });

  document.addEventListener('DOMContentLoaded', () => {
    const toggle = document.getElementById('skin-toggle');
    const panel = document.getElementById('skin-panel');
    const pages = document.getElementById('lcd-pages');
    const done = document.getElementById('skin-done');
    const seasonal = document.getElementById('skin-seasonal');
    const choices = Array.from(panel.querySelectorAll('input[name="console-skin"]'));
    const perPage = 4;
    const pageCount = Math.ceil(choices.length / perPage);
    const pageNumber = document.getElementById('skin-page');
    const match = document.getElementById('skin-match');
    const selected = () => choices.find(choice => choice.checked);
    const pageOf = choice => Math.floor(choices.indexOf(choice) / perPage);
    let page = 0;
    function turn(next) {
      page = (next + pageCount) % pageCount;
      for (const choice of choices) choice.parentElement.hidden = pageOf(choice) !== page;
      panel.classList.toggle('solo-skin', choices.length - page * perPage === 1);
      panel.classList.toggle('paired-skins', choices.length - page * perPage === 2);
      pageNumber.textContent = (page + 1) + '/' + pageCount;
      // Preserve native radio selection across pages, but keep the current
      // page keyboard-reachable even when the selected radio is on another.
      const tabStop = pageOf(selected()) === page ? selected() : choices[page * perPage];
      for (const choice of choices) choice.tabIndex = choice === tabStop ? 0 : -1;
    }
    for (const [id, direction] of [['skin-prev', -1], ['skin-next', 1]]) {
      document.getElementById(id).addEventListener('click', () => {
        turn(page + direction);
        window.PocketSound?.play('browse');
      });
    }
    const matchingSkin = () => choices.find(choice => choice.value === matchId);
    showMatch = () => {
      const target = matchingSkin();
      match.hidden = !target;
      if (target) {
        match.title = 'Match My Pup · ' + target.parentElement.textContent.trim();
        match.setAttribute('aria-label',match.title);
      }
    };
    match.addEventListener('click', () => {
      const target = matchingSkin();
      if (!target) return;
      turn(pageOf(target));
      target.click();
      target.focus({preventScroll:true});
    });
    const refresh = () => {
      for (const choice of choices) choice.checked = choice.value === root.dataset.skin;
      seasonal.checked = decor;
      showMatch();
      turn(pageOf(selected()));
    };

    function show(open) {
      panel.hidden = !open;
      toggle.setAttribute('aria-expanded', String(open));
      pages.inert = open;
      if (open) {
        turn(pageOf(selected()));
        selected().focus({preventScroll:true});
      }
    }
    function back() {
      show(false);
      toggle.focus({preventScroll:true});
    }
    function closeOutside(event) {
      if (!panel.hidden && !panel.contains(event.target) && !toggle.contains(event.target)) show(false);
    }
    for (const choice of choices) {
      choice.addEventListener('change', () => {
        if (!choice.checked) return;
        applySkin(choice.value);
        turn(pageOf(choice));
        try { localStorage.setItem(key, choice.value); } catch {}
        window.PocketSound?.play('browse');
      });
    }
    seasonal.addEventListener('change', () => {
      decor = seasonal.checked;
      try { localStorage.setItem(seasonKey, decor ? 'on' : 'off'); } catch {}
      window.PocketSound?.play('browse');
    });
    window.addEventListener('storage', event => {
      if (event.key !== key && event.key !== seasonKey && event.key !== null) return;
      if (event.key !== seasonKey) applySkin(event.newValue);
      if (event.key !== key) decor = event.newValue !== 'off';
      refresh();
    });
    toggle.addEventListener('click', () => show(panel.hidden));
    done.addEventListener('click', back);
    document.getElementById('coat-edit').addEventListener('click', () => {
      show(false);
      window.PocketGame.editCoat();
    });
    panel.addEventListener('keydown', event => {
      const dir = {ArrowLeft:-1, ArrowRight:1, ArrowUp:-2, ArrowDown:2}[event.key];
      if (dir && choices.includes(event.target)) {
        event.preventDefault();
        const target = choices[(choices.indexOf(event.target) + dir + choices.length) % choices.length];
        turn(pageOf(target));
        target.click();
        target.focus({preventScroll:true});
      }
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        back();
      }
    });
    document.addEventListener('pointerdown', closeOutside);
    document.addEventListener('focusin', closeOutside);
    refresh();
    toggle.hidden = false;
  });
})();
