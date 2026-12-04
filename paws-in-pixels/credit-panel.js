(() => {
  'use strict';

  const byId = id => document.getElementById('credit-' + id);
  const panel = byId('panel'), row = byId('row');
  const join = byId('join'), login = byId('login'), retry = byId('retry'), book = byId('book');
  const game = document.getElementById('lcd-game');
  const stats = document.getElementById('growth-card');
  const stamps = byId('stamps');
  const paw = document.querySelector('#walk-booking-stats svg');
  for (let i = 0; i < 7; i++) stamps.appendChild(paw.cloneNode(true));

  function close() {
    if (panel.hidden) return;
    panel.hidden = true;
    row.setAttribute('aria-expanded', 'false');
    game.inert = false;
  }

  function back() {
    close();
    (stats.hidden ? document.getElementById('growth-btn') : row).focus({preventScroll:true});
  }

  function open() {
    window.PocketBooking?.close();
    panel.hidden = false;
    panel.scrollTop = 0;
    row.setAttribute('aria-expanded', 'true');
    game.inert = true;
    panel.focus({preventScroll:true});
  }

  function set(state) {
    const {status, tier, amount, linked, reason, today} = state;
    const days = Math.max(0, Math.min(7, Number(state.days) || 0));
    const preview = state.preview || state.deviceOnly;
    const earned = state.tagUnlocked || days === 7;
    const complete = days === 7 || (earned && preview);
    const tally = complete ? 7 : days;
    let short = tally + '/7 days';
    let note = '';
    let guide = '';
    let action = '';
    let showRules = !preview && !complete;
    const problem = reason === 'bowls' ? 'Refill both bowls and walk again.' :
      reason === 'walk' ? 'Walk again online to count today.' : '';
    const directions = 'Finish ' + (state.deviceOnly ? 'a walk' : 'an online walk') +
      ' with food and water left on 7 different days (Central time).';

    if (status === 'loading') {
      short = 'Checking…';
      note = 'Checking your progress…';
    } else if (status === 'offline') {
      showRules = false;
      if (reason === 'auth') {
        short = 'Log in';
        note = 'Log in to check your rewards.';
        action = 'login';
      } else if (reason === 'walk') {
        short = 'Walk again';
        note = 'We couldn’t verify this walk. Walk again online.';
      } else {
        short = 'Offline';
        note = 'Reconnect to check your progress.';
        action = 'retry';
      }
    } else if (complete) {
      note = 'Collar tag unlocked!';
      if (preview) {
        short = 'Tag earned';
        guide = state.deviceOnly ? 'Saved on this device.' : '';
      } else if (status === 'credited' && (amount === 20 || amount === 5)) {
        short = '$' + amount + ' added';
        guide = '$' + amount + ' added to your Paws in Stride account.';
      } else if (status === 'already_claimed') {
        short = 'Tag earned';
        guide = tier === 'new' ? 'First credit already earned.' :
          'Monthly credit already earned. Unused days carry over.';
      } else if (status === 'ready' && !linked) {
        guide = 'Log in to check credit. New? Sign up, then log in here.';
        action = 'join';
      } else if (status === 'pending' || status === 'ready') {
        guide = 'Waiting for credit confirmation.';
        action = 'retry';
      }
    } else {
      note = problem || (today ? 'Today’s walk counted!' : earned ? 'Keep walking for credit' : 'Earn this collar tag');
      guide = directions;
      if (state.deviceOnly) guide += ' Saved on this device.';
      if (!preview && status === 'already_claimed') {
        byId('cap').textContent = tier === 'new' ? 'First credit already earned.' :
          'Monthly credit earned. Unused days carry over.';
      }
    }

    const capped = status === 'already_claimed';
    byId('cap').hidden = !capped;
    byId('limits').hidden = capped;
    byId('rules').hidden = !showRules;
    byId('short').textContent = short;
    byId('count').textContent = tally + '/7 days';
    for (const [i, icon] of Array.from(stamps.children).entries()) icon.classList.toggle('filled', i < tally);
    byId('status').textContent = note;
    byId('status').hidden = !note;
    byId('guide').hidden = !guide;
    byId('guide').textContent = guide;
    byId('actions').hidden = !action;
    join.hidden = action !== 'join';
    login.hidden = action !== 'join' && action !== 'login';
    retry.hidden = action !== 'retry';
    book.hidden = !complete;
    if (state.celebrate && panel.hidden && document.body.dataset.mode === 'care') open();
  }

  row.addEventListener('click', () => {
    open();
    window.PocketCredit?.refresh();
  });
  byId('close').addEventListener('click', back);
  book.addEventListener('click', () => {
    close();
    window.PocketBooking.fromRewards(() => {
      open();
      if (!book.hidden) book.focus({preventScroll:true});
    });
  });
  login.addEventListener('click', () => window.PocketCredit?.signIn());
  retry.addEventListener('click', () => window.PocketCredit?.retry());
  panel.addEventListener('keydown', event => {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      back();
    }
  });
  window.PocketCreditPanel = Object.freeze({set, close});
})();
