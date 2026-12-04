(() => {
  'use strict';

  const card = document.getElementById('walk-booking');
  const game = document.getElementById('lcd-game');
  const opener = document.getElementById('walk-booking-stats');
  const dismiss = document.getElementById('walk-booking-close');
  const actions = document.getElementById('walk-booking-actions');
  const signup = document.getElementById('walk-booking-new');
  const portal = document.getElementById('walk-booking-returning');
  const loginUrl = portal.href;
  const title = document.getElementById('walk-booking-title');
  const invitation = title.textContent;
  const area = document.getElementById('walk-booking-area');
  const destination = document.getElementById('walk-booking-destination');
  const address = document.getElementById('walk-booking-address');
  const copy = document.getElementById('walk-booking-copy');
  const copyLabel = copy.firstElementChild;
  const shown = new Set();
  let current = null;
  let openedFromStats = false;
  let returnToRewards;

  function close() {
    card.hidden = true;
    game.inert = false;
    destination.hidden = true;
    area.hidden = false;
    title.textContent = invitation;
    card.classList.remove('showing-destination');
    address.removeAttribute('href');
    opener.setAttribute('aria-expanded', 'false');
    openedFromStats = false;
    returnToRewards = null;
  }

  function setPet(pet, linked) {
    // The same pup keeps its key when the player links a guest save to an account.
    const key = pet ? 'pawsinstride.pocket-pup.walk-invite.v1.' + (['black-lab','chocolate-lab'].includes(pet.breed) ? 'labrador' : pet.breed) + '.' + pet.bornAt : null;
    if (current !== key) close();
    current = key;
    const primary = linked ? portal : signup;
    if (actions.firstElementChild !== primary) actions.insertBefore(primary, actions.firstElementChild);
    portal.href = linked ? portal.dataset.dashboard : loginUrl;
    portal.textContent = linked ? 'My Portal' : 'Log In';
  }

  function open(fromStats) {
    if (!current) return;
    openedFromStats = fromStats;
    card.hidden = false;
    opener.setAttribute('aria-expanded', 'true');
    if (fromStats || game.contains(document.activeElement) || document.activeElement.id === 'walk-btn') {
      card.focus({preventScroll:true});
    }
    game.inert = true;
  }

  function afterWalk(pet, linked) {
    setPet(pet, linked);
    if (!current || shown.has(current)) return;
    shown.add(current);
    try {
      if (window.localStorage.getItem(current) === '1') return;
      window.localStorage.setItem(current, '1');
    } catch { /* The session Set also works when device storage is unavailable. */ }
    open(false);
  }

  function userClose() {
    const focusTarget = openedFromStats ? opener : document.getElementById('walk-btn');
    const previous = returnToRewards;
    close();
    if (previous) return previous();
    focusTarget.focus({preventScroll:true});
  }

  function follow(event) {
    if (event.defaultPrevented || event.button > 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const link = event.currentTarget;
    const href = link.href;
    // Leave a usable address on the LCD if the host keeps the player here.
    title.textContent = link.textContent;
    address.href = href;
    address.textContent = href;
    copyLabel.textContent = 'Copy Link';
    area.hidden = true;
    destination.hidden = false;
    card.classList.add('showing-destination');
    if (typeof window.openai?.openExternal === 'function') {
      try {
        const opening = window.openai.openExternal({href});
        event.preventDefault();
        Promise.resolve(opening).catch(() => {
          if (!destination.hidden && address.href === href) address.focus({preventScroll:true});
        });
      } catch { /* The original link still navigates on this tap. */ }
    }
  }

  for (const link of [signup,portal]) {
    if (window.self !== window.top) link.target = '_top';
    link.addEventListener('click',follow);
  }

  copy.addEventListener('click', async () => {
    const href = address.href;
    try {
      await navigator.clipboard.writeText(href);
      if (!destination.hidden && address.href === href) copyLabel.textContent = 'Copied!';
    } catch {
      if (destination.hidden || address.href !== href) return;
      const selection = window.getSelection();
      if (selection) {
        const range = document.createRange();
        range.selectNodeContents(address);
        selection.removeAllRanges();
        selection.addRange(range);
      }
      copyLabel.textContent = 'Use Copy on the address';
    }
  });

  opener.addEventListener('click', () => {
    if (card.hidden) open(true);
    else userClose();
  });
  dismiss.addEventListener('click', userClose);
  document.addEventListener('keydown', event => {
    if (card.hidden || event.key !== 'Escape' || event.defaultPrevented) return;
    if (event.target !== document.body && !event.target.closest('.dog-toy')) return;
    if (!document.getElementById('sound-panel').hidden) return;
    event.preventDefault();
    userClose();
  });

  window.PocketBooking = Object.freeze({afterWalk, setPet, close, fromRewards(previous) {
    returnToRewards = previous;
    open(true);
  }});
})();
