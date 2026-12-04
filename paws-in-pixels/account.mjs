import { createClient } from './supabase.js?v=3ff3eea044';
import { portalUrl, publicKey } from './portal-config.mjs';

const game = window.PocketGame;
const byId = id => document.getElementById('account-' + id);
const panel = byId('tools'), openButton = byId('open'), status = byId('status');
const trigger = byId('trigger'), triggerLabel = byId('label'), menu = byId('menu');
const retryButton = byId('retry'), signoutButton = byId('signout'), dialog = byId('dialog');
const form = byId('login'), email = byId('email'), password = byId('password');
const submit = byId('submit'), error = byId('error'), choices = byId('conflict');
const primary = byId('use-cloud'), secondary = byId('use-device'), replace = byId('replace');
const renameForm = byId('rename'), nameInput = byId('new-name');

const prefix = 'pawsinstride.pocket-pup.sync.v1.';
const memory = new Map();
let durable = true;
let owner = null, linked = false, revision = 0, unsent = null, cloud = null;
let decision = null, postponed = false, notice = '', retry = false;
let sessionBusy = false, writeTask = null, journalKey = null, replacingAt = null;

function read(key) {
  if (durable) {
    try { return localStorage.getItem(key); }
    catch { durable = false; }
  }
  return memory.get(key) ?? null;
}

function store(key, value) {
  if (value === null) memory.delete(key);
  else memory.set(key, value);
  if (durable) {
    try {
      if (value === null) localStorage.removeItem(key);
      else localStorage.setItem(key, value);
    } catch { durable = false; }
  }
}

function savedPet(raw) {
  const valid = (raw?.version === 2 || raw?.version === 3) && window.PocketLife.restore(raw, raw.updated);
  if (!valid) throw new Error('Invalid pup save');
  return valid;
}

function readSave(raw) {
  if (raw === null) return null;
  if (!Number.isSafeInteger(raw?.revision) || raw.revision < 1) throw new Error('Invalid revision');
  return { pet: savedPet(raw.pet), revision: raw.revision };
}

function samePet(a, b) {
  return a === b || Boolean(a && b && Object.keys(a).every(key => a[key] === b[key]));
}

function key(type) { return prefix + owner + '.' + type; }
function fingerprint(pet) { return pet ? JSON.stringify([pet.breed, pet.bornAt, pet.updated]) : ''; }

function alreadyLinkedGuest(guest) {
  const known = read(key('guest'));
  if (known === fingerprint(guest)) return true;
  if (!known) return false;
  // Migration can move updated to the start of bowl tracking. The on-device
  // v2 snapshot keeps its former identity until the next actual care action.
  try {
    const original = JSON.parse(read('pawsinstride.pocket-pup.v1'));
    return original?.version === 2 && fingerprint(original) === known && samePet(savedPet(original), guest);
  } catch { return false; }
}

function readJournal(storageKey = journalKey) {
  if (!storageKey) return null;
  const text = read(storageKey);
  if (!text) return null;
  try {
    const record = JSON.parse(text);
    if (!Number.isSafeInteger(record.base) || record.base < 0 || typeof record.id !== 'string') return null;
    return { ...record, pet: savedPet(record.pet) };
  } catch { return null; }
}

function recoverJournal() {
  const baseKey = key('pending');
  const candidates = new Set();
  try {
    const fromTab = sessionStorage.getItem(key('branch'));
    if (fromTab === baseKey || fromTab?.startsWith(baseKey + '.')) candidates.add(fromTab);
  } catch {}
  candidates.add(baseKey);
  // Branches only exist when two tabs care for the same pup concurrently.
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const name = localStorage.key(i);
      if (name?.startsWith(baseKey + '.')) candidates.add(name);
    }
  } catch {}
  for (const name of memory.keys()) if (name.startsWith(baseKey + '.')) candidates.add(name);
  for (const candidate of candidates) {
    const found = readJournal(candidate);
    if (found) { journalKey = candidate; return found; }
  }
  return null;
}

function record(pet, base) {
  journalKey ??= key('pending');
  const existing = readJournal();
  if (existing && existing.id !== unsent?.id) journalKey = key('pending.') + crypto.randomUUID();
  unsent = { pet, base, id: crypto.randomUUID() };
  store(journalKey, JSON.stringify(unsent));
  try { sessionStorage.setItem(key('branch'), journalKey); } catch {}
}

function forgetJournal() {
  if (unsent && readJournal()?.id === unsent.id) store(journalKey, null);
  unsent = null;
  journalKey = null;
}

function pauseChoice(value) {
  postponed = value;
  try {
    if (value) sessionStorage.setItem(key('pause'), '1');
    else sessionStorage.removeItem(key('pause'));
  } catch { /* The current page still remembers this choice. */ }
}

function hasAccountOptions() {
  return Boolean(owner || retry || notice);
}

function setMenu(open) {
  menu.hidden = !open;
  if (hasAccountOptions()) trigger.setAttribute('aria-expanded', String(open));
  else trigger.removeAttribute('aria-expanded');
}

function render() {
  panel.hidden = false;
  const options = hasAccountOptions();
  const guestWithPup = !options && Boolean(game.getPet());
  triggerLabel.textContent = options ? (retry || decision || notice ? 'Check save' : 'My account') :
    guestWithPup ? 'Save My Pup' : 'Sign in';
  trigger.dataset.action = guestWithPup ? 'save' : 'account';
  trigger.setAttribute('aria-controls', options ? 'account-menu' : 'account-dialog');
  if (options) trigger.removeAttribute('aria-haspopup');
  else trigger.setAttribute('aria-haspopup', 'dialog');
  setMenu(options && !menu.hidden);
  openButton.hidden = Boolean(owner && linked && !decision);
  openButton.textContent = decision?.kind === 'name' ? 'Choose a pup name' : decision ? 'Choose which pup to play' :
    game.getPet() ? 'Save to my account' : 'Load my pup';
  openButton.disabled = sessionBusy && Boolean(owner);
  retryButton.hidden = !retry;
  retryButton.disabled = sessionBusy || Boolean(writeTask);
  signoutButton.hidden = !owner;
  signoutButton.disabled = sessionBusy;
  submit.disabled = sessionBusy;
  if (notice) status.textContent = notice;
  else if (decision?.kind === 'name') status.textContent = 'Choose a new name to save this pup to your account.';
  else if (decision) status.textContent = postponed ? 'Playing on this device. Account saving is paused.' : 'Choose which pup to play.';
  else if (owner && linked && unsent) status.textContent = 'Saving your pup…';
  else if (owner && linked && cloud) status.textContent = 'Saved to your account';
  else if (owner && linked) status.textContent = 'Signed in. Your pup will save when you adopt.';
  else if (owner) status.textContent = 'Signed in. This pup is on this device.';
  else status.textContent = game.getPet() && document.getElementById('save-warning').hidden ? 'Saved on this device' : '';
}

function showDialog(mode) {
  setMenu(false);
  const confirming = mode === 'replace';
  const choosing = Boolean(decision) && (mode === 'choice' || confirming);
  const renaming = choosing && decision.kind === 'name';
  replacingAt = confirming ? cloud?.revision ?? 0 : null;
  form.hidden = choosing;
  choices.hidden = !choosing || renaming;
  renameForm.hidden = !renaming;
  error.textContent = '';
  byId('dialog-title').textContent = renaming ? 'Choose a pup name' : confirming ? 'Replace account save?' :
    choosing ? 'Choose your pup' : 'Sign in to Paws in Pixels';
  if (choosing && !renaming) {
    const localName = unsent?.pet.name || game.getPet()?.name || 'your device pup';
    byId('conflict-note').textContent = decision.kind === 'guest'
      ? cloud.pet.name + ' is saved to your account. ' + localName + ' is on this device.'
      : 'Your account save changed on another device. Load the account save or keep playing here with your local progress.';
    replace.hidden = confirming || decision.kind !== 'concurrent';
    if (confirming) {
      byId('conflict-note').textContent = 'Save ' + localName + ' with the progress on this device? This replaces the progress currently saved to your account.';
    }
    primary.textContent = confirming ? 'Replace account save' : 'Load account pup';
    secondary.textContent = confirming ? 'Go back' : 'Keep playing on this device';
  }
  if (!dialog.open) dialog.showModal();
  if (choosing && !renaming) primary.focus();
}

function closeDialog() {
  if (dialog.open) dialog.close();
  password.value = '';
}

function unsetOwner(message = '') {
  if (linked) game.selectSlot(null);
  owner = null;
  linked = false;
  revision = 0;
  unsent = null;
  journalKey = null;
  replacingAt = null;
  cloud = null;
  decision = null;
  nameInput.value = '';
  postponed = false;
  retry = false;
  notice = message;
}

function ask(kind, show) {
  decision = { kind };
  retry = false;
  notice = '';
  if (show && !postponed) showDialog('choice');
  render();
}

function useCloud(transferGuest = false) {
  if (!linked) {
    if (transferGuest) window.PocketCredit?.linkAccount(owner);
    store(key('guest'), fingerprint(game.getPet()));
    game.selectSlot(owner);
  }
  linked = true;
  forgetJournal();
  revision = cloud?.revision ?? 0;
  const next = cloud?.pet ?? null;
  if (!samePet(game.getPet(), next)) game.usePet(next);
  decision = null;
  pauseChoice(false);
  notice = '';
  retry = false;
  closeDialog();
  render();
}

function connectGuest() {
  const guest = game.getPet();
  if (guest) window.PocketCredit?.linkAccount(owner);
  store(key('guest'), fingerprint(guest));
  game.selectSlot(owner);
  linked = true;
  revision = 0;
  game.usePet(guest);
  if (guest) record(guest, 0);
  notice = '';
  closeDialog();
  render();
  flush();
}

function acceptSession(data, explicit) {
  if (data?.signedIn === false) {
    const previouslySignedIn = Boolean(owner);
    unsetOwner(previouslySignedIn ? 'Sign in again to sync your pup.' : '');
    return;
  }
  if (data?.signedIn !== true || typeof data.accountId !== 'string' || !data.accountId) throw new Error('Invalid session');
  const remote = readSave(data.save);
  if (owner && owner !== data.accountId) unsetOwner();
  const sameOwner = owner === data.accountId;
  owner = data.accountId;
  cloud = remote;
  retry = false;
  notice = '';
  if (!sameOwner) {
    try { postponed = sessionStorage.getItem(key('pause')) === '1'; } catch {}
  }
  if (decision && sameOwner) {
    if (explicit) showDialog('choice');
    return;
  }
  if (!sameOwner || !linked) unsent ??= recoverJournal();
  if (unsent) {
    if (!linked && explicit) window.PocketCredit?.linkAccount(owner);
    if (!linked) game.selectSlot(owner);
    linked = true;
    if (!samePet(game.getPet(), unsent.pet)) game.usePet(unsent.pet);
    revision = unsent.base;
    if (samePet(cloud?.pet, unsent.pet)) {
      useCloud();
    } else if (revision !== (cloud?.revision ?? 0)) {
      ask('concurrent', true);
    } else {
      closeDialog();
    }
    return;
  }
  const guest = linked ? null : game.getPet();
  if (cloud) {
    if (guest && !samePet(guest, cloud.pet) && !alreadyLinkedGuest(guest)) {
      ask('guest', true);
    } else {
      useCloud(explicit);
    }
  } else if (!guest || explicit) {
    if (!linked) connectGuest();
    else closeDialog();
  }
}

// This separate auth store makes account linking an explicit choice. A portal
// or Leash Run login by itself must not overwrite the guest pup on this device.
const db = createClient(portalUrl, publicKey, {
  auth: {
    storageKey: 'pawsinstride.pocket-pup.auth.v1',
    persistSession: true, autoRefreshToken: true, detectSessionInUrl: false
  },
  global: { fetch: (url, options = {}) => fetch(url, {
    ...options, signal: options.signal || AbortSignal.timeout(15000)
  }) }
});

async function currentAccount() {
  const session = await db.auth.getSession();
  if (session.error) throw new Error('Sign-in unavailable');
  return session.data?.session?.user?.id || null;
}

async function api(path, { method = 'GET', payload, account } = {}) {
  if (path === 'session') {
    const id = await currentAccount();
    if (account && id !== account) return {status:412, data:{}};
    if (!id) return {status:200, data:{signedIn:false}};
    if (method === 'DELETE') {
      const logout = await db.auth.signOut({scope:'local'});
      if (logout.error) throw new Error('Sign-out unavailable');
      return {status:200, data:{signedIn:false}};
    }
    account = id;
  } else if (path !== 'credit' && path !== 'save') {
    throw new Error('Unknown game request');
  }

  // The Supabase function checks p_account_id against auth.uid() on every
  // account request. A null ID is for guest walk days only, including retries
  // just before the player links a guest history to their account.
  const response = await db.rpc('pocket_pup_web', {
    p_path:path, p_account_id:account || null, p_body:payload || {}
  });
  if (response.error) return {status:response.status || 503, data:{}};
  const {http, body} = response.data || {};
  if (!Number.isInteger(http) || !body || typeof body !== 'object') {
    throw new Error('No game server response');
  }
  if (path === 'session' && http === 200 &&
      (!body.signedIn || body.accountId !== account || await currentAccount() !== account)) {
    throw new Error('Account changed');
  }
  return {status:http, data:body};
}

function flush() {
  if (writeTask || sessionBusy || !owner || !linked || decision || retry || !unsent) return;
  writeTask = sendPending().finally(() => {
    writeTask = null;
    render();
    if (!retry && !decision && !sessionBusy && unsent) flush();
  });
  render();
}

async function sendPending() {
  while (unsent && !decision && !sessionBusy) {
    const sent = unsent;
    try {
      const result = await api('save', {
        method: 'PUT', account: owner, payload: { pet: sent.pet, revision: sent.base }
      });
      if (result.status === 401 || result.status === 412) {
        unsetOwner('Sign in again to sync your pup. Pending care is kept for that account.');
        return;
      }
      if (result.status === 422 && result.data?.code === 'pup_name') {
        if (unsent.pet.name !== sent.pet.name) continue;
        ask('name', true);
        return;
      }
      if (result.status !== 200 && result.status !== 409) throw new Error('Save unavailable');
      cloud = readSave(result.data.save);
      if (result.status === 409 && !samePet(cloud?.pet, sent.pet)) {
        ask('concurrent', true);
        return;
      }
      if (!cloud || !samePet(cloud.pet, sent.pet)) throw new Error('Invalid save response');
      revision = cloud.revision;
      if (unsent.id === sent.id) forgetJournal();
      else {
        unsent.base = revision;
        // A different tab may have a newer unsent update in this browser.
        if (readJournal()?.id === unsent.id) store(journalKey, JSON.stringify(unsent));
      }
      notice = '';
    } catch {
      retry = true;
      notice = durable ? 'Care is saved on this device. Account sync is waiting.' :
        'Account sync is waiting. Keep this page open to retry.';
      break;
    }
  }
}

// Session changes and writes share the same game login. Let an outstanding write
// finish before exchanging credentials, signing out, or reading a new revision.
async function withSession(action) {
  if (sessionBusy) return;
  sessionBusy = true;
  render();
  try {
    if (writeTask) await writeTask;
    await action();
  } catch {
    retry = true;
    notice = 'Couldn’t reach account saves. You can still play on this device.';
    if (dialog.open) error.textContent = 'Couldn’t connect. Try again in a moment.';
  } finally {
    sessionBusy = false;
    render();
    flush();
  }
}

function refresh() {
  return withSession(async () => {
    const result = await api('session');
    if (result.status !== 200) throw new Error('Session unavailable');
    acceptSession(result.data, false);
  });
}

async function signIn(event) {
  event.preventDefault();
  if (sessionBusy) return;
  error.textContent = '';
  await withSession(async () => {
    const request = db.auth.signInWithPassword({email:email.value.trim(), password:password.value});
    password.value = '';
    const auth = await request;
    if (auth.error) {
      if ([400, 401, 403, 422, 429].includes(auth.error.status)) {
        error.textContent = auth.error.status === 429 ? 'Too many attempts. Try again in a few minutes.' :
          'Check your Paws in Stride email and password and try again.';
        password.focus();
        return;
      }
      throw new Error('Sign-in unavailable');
    }
    if (!auth.data?.user?.id) throw new Error('Missing game account');
    const result = await api('session', {account:auth.data.user.id});
    if (result.status !== 200 || !result.data.signedIn) throw new Error('Session unavailable');
    form.reset();
    acceptSession(result.data, true);
  });
}

function openAccount() {
  setMenu(false);
  if (decision) { showDialog('choice'); return; }
  if (owner && !linked && !cloud) { connectGuest(); return; }
  showDialog('login');
}
window.PocketCredit?.configure(api, openAccount);
openButton.addEventListener('click', openAccount);
trigger.addEventListener('click', () => {
  if (hasAccountOptions()) setMenu(menu.hidden);
  else openAccount();
});
document.addEventListener('pointerdown', event => {
  if (!menu.hidden && !panel.contains(event.target)) setMenu(false);
});
document.addEventListener('focusin', event => {
  if (!menu.hidden && !panel.contains(event.target)) setMenu(false);
});
panel.addEventListener('keydown', event => {
  if (!menu.hidden && event.key === 'Escape') {
    event.preventDefault();
    event.stopPropagation();
    setMenu(false);
    trigger.focus();
  }
});
retryButton.addEventListener('click', refresh);
form.addEventListener('submit', signIn);
renameForm.addEventListener('submit', event => {
  event.preventDefault();
  if (decision?.kind !== 'name' || !linked || !unsent) return;
  const result = globalThis.PocketNames.check(nameInput.value);
  if (!result.name || result.error) {
    error.textContent = result.error === 'length' ? 'Use 16 characters or fewer.' : 'Choose a friendly name for your pup.';
    nameInput.focus();
    return;
  }
  // Care can continue on this device while the name prompt is closed. Rename
  // the latest pending snapshot and keep its cloud revision for conflict checks.
  const pet = { ...unsent.pet, name: result.name };
  game.usePet(pet);
  record(pet, unsent.base);
  decision = null;
  nameInput.value = '';
  pauseChoice(false);
  closeDialog();
  render();
  flush();
});
byId('close').addEventListener('click', closeDialog);
dialog.addEventListener('close', () => {
  password.value = '';
  if (!dialog.open) trigger.focus();
});
replace.addEventListener('click', () => {
  if (decision?.kind === 'concurrent' && linked && unsent) showDialog('replace');
});
primary.addEventListener('click', () => {
  if (replacingAt === null) { useCloud(true); return; }
  revision = replacingAt;
  record(unsent.pet, revision);
  decision = null;
  replacingAt = null;
  pauseChoice(false);
  retry = false;
  notice = '';
  closeDialog();
  flush();
});
secondary.addEventListener('click', () => {
  if (replacingAt !== null) { showDialog('choice'); return; }
  pauseChoice(true);
  closeDialog();
  render();
});
signoutButton.addEventListener('click', () => withSession(async () => {
  if (!owner) return;
  const result = await api('session', { method: 'DELETE', account: owner });
  if (result.status !== 200 && result.status !== 412 && result.status !== 401) {
    notice = 'Couldn’t sign out. Reconnect and select Sign out again.';
    return;
  }
  unsetOwner();
  setMenu(false);
  closeDialog();
  trigger.focus();
}));
window.addEventListener('pocket-pet-change', event => {
  if (owner && linked && event.detail?.pet) {
    record(savedPet(event.detail.pet), revision);
    flush();
  }
  render();
});
window.addEventListener('online', refresh);
window.addEventListener('pageshow', event => { if (event.persisted) refresh(); });
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && !dialog.open && (owner || retry)) refresh();
});
render();
refresh();
