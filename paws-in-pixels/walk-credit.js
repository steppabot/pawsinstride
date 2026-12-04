(() => {
  'use strict';
  const prefix = 'pawsinstride.pocket-pup.credit.v1.';
  const memory = new Map();
  const day = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit'
  });
  let active, accountDialog, api, current;
  let operations = Promise.resolve();

  // Keep each completed ticket under its own key so concurrent tabs cannot
  // overwrite a completion. The worker deduplicates retries across devices.
  function read(key) {
    if (memory.has(key)) return memory.get(key);
    try { return JSON.parse(localStorage.getItem(prefix + key)); }
    catch { return null; }
  }
  function write(key, value) {
    try {
      if (value === null) localStorage.removeItem(prefix + key);
      else localStorage.setItem(prefix + key, JSON.stringify(value));
      memory.delete(key);
    } catch { memory.set(key, value); }
  }
  function keys(group) {
    const found = new Set(memory.keys());
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const name = localStorage.key(i);
        if (name?.startsWith(prefix + group)) found.add(name.slice(prefix.length));
      }
    } catch {}
    return Array.from(found).filter(key => key.startsWith(group) && read(key));
  }

  function guestToken() {
    let token = read('guest');
    if (!token) {
      const bytes = crypto.getRandomValues(new Uint8Array(32));
      token = Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
      write('guest', token);
    }
    return token;
  }
  // The tag is permanent and cosmetic. Its local flag is never sent as
  // evidence for a portal credit, even after the account service goes live.
  const tagKey = account => 'tag.' + (account || 'guest');
  function update(slot, patch) {
    if (slot !== active) return;
    current = { ...current, celebrate:false, ...patch };
    window.PocketTag?.set(slot?.name || '', !!slot && current.tagUnlocked);
    window.PocketCreditPanel.set(current);
  }
  function report(slot, result, milestone) {
    if (slot !== active) return;
    if (!['live','practice'].includes(result.mode) ||
        !Number.isInteger(result.days) || result.days < 0 || result.days > 7 ||
        !['progress','ready','credited','already_claimed','pending'].includes(result.status)) {
      throw new Error('Invalid credit status');
    }
    const preview = result.mode === 'practice';
    const tier = result.tier === 'new' ? 'new' : result.tier === 'current' ? 'existing' : null;
    const awarded = result.status === 'credited';
    if (awarded && (preview || !slot.account || !result.claimId || !tier ||
        result.amount !== (tier === 'new' ? 20 : 5))) throw new Error('Unconfirmed credit');
    const tagUnlocked = current.tagUnlocked || result.tagUnlocked === true || result.days === 7;
    if (tagUnlocked && !current.tagUnlocked) write(tagKey(slot.account), true);
    const receipt = 'receipt.' + slot.account;
    const celebrate = awarded ? read(receipt) !== result.claimId
      : milestone && result.days === 7 && current.days < 7;
    if (awarded && celebrate) write(receipt, result.claimId);
    const status = slot.account && !preview && result.status === 'ready' ? 'pending' : result.status;
    slot.countedDate = result.today || (preview && result.days === 7) ? day.format(Date.now()) : null;
    if (result.today || result.days === 7) slot.issue = '';
    update(slot, {status, preview, tagUnlocked, days: result.days, today: !!result.today,
      reason: slot.issue || '', tier, amount: awarded ? result.amount : null, celebrate});
  }

  // Practice in an app without an account service never contributes days to
  // a live award. Only the server can confirm online dates or credit.
  function practice(slot, completed = false) {
    const date = day.format(Date.now());
    const dates = new Set(read('practice') || []);
    if (completed && dates.size < 7) {
      dates.add(date);
      write('practice', Array.from(dates));
    }
    report(slot, {mode:'practice', days: dates.size, today: dates.has(date),
      status: dates.size === 7 ? 'ready' : 'progress'}, completed);
  }

  async function request(account, payload) {
    const result = await api('credit', {method:'POST', payload, account});
    if (result.status !== 200) throw Object.assign(new Error('Credit unavailable'), {status:result.status});
    return result.data;
  }
  function fail(slot, error) {
    if (error.status === 425) {
      setTimeout(refresh, 11000);
      return;
    }
    if (error.status === 409 && slot.token && slot.token === read('guest')) write('guest', null);
    const reason = [401,412].includes(error.status) ? 'auth' : slot.issue || '';
    update(slot, {status:'offline', reason});
  }
  function enqueue(slot, action) {
    operations = operations.then(action).catch(error => fail(slot, error));
    return operations;
  }

  async function deliver(slot, account, token) {
    let latest;
    for (const key of keys('finish.' + (account || token) + '.')) {
      const payload = read(key);
      if (!payload) continue;
      try {
        latest = await request(account, payload);
      } catch (error) {
        if (![409,410,422].includes(error.status)) throw error;
        slot.issue = 'walk'; // Expired or ineligible. A fresh walk can qualify.
      }
      write(key, null);
    }
    return latest;
  }

  async function sync(slot) {
    if (slot !== active) return;
    let result;
    if (slot.account) {
      for (const key of keys('link.' + slot.account + '.')) {
        const token = read(key);
        if (!token) continue;
        await deliver(slot, null, token);
        try {
          result = await request(slot.account, {op:'link', guestToken:token});
        } catch (error) {
          if (error.status !== 409) throw error;
        }
        write(key, null);
      }
    } else slot.token = guestToken();
    const finished = await deliver(slot, slot.account, slot.token);
    result = finished || result;
    if (result) report(slot, result, true);
    else report(slot, await request(slot.account, {op:'status', guestToken:slot.token}), false);
  }

  function refresh() {
    const slot = active;
    if (!slot || api === undefined) return;
    if (!api) return practice(slot);
    if (!slot.refresh) {
      slot.refresh = enqueue(slot, () => sync(slot)).finally(() => { slot.refresh = null; });
    }
    return slot.refresh;
  }

  function setPet(pet, account) {
    if (pet && active?.account === account && active.breed === pet.breed && active.bornAt === pet.bornAt) {
      if (active.name !== pet.name) {
        active.name = pet.name;
        update(active, {});
      }
      return;
    }
    window.PocketCreditPanel.close();
    active = pet ? {account, name:pet.name, breed:pet.breed, bornAt:pet.bornAt} : null;
    current = {days:0, linked:!!account, deviceOnly:api === null, preview:true,
      tagUnlocked:read(tagKey(account)) === true, status:'loading', today:false, tier:null, amount:null};
    update(active, {});
    refresh();
  }

  function start(pet) {
    const slot = active;
    if (!slot || !api || pet.food <= 0 || pet.water <= 0) return null;
    const token = slot.account ? undefined : guestToken();
    const reply = request(slot.account, {op:'start', guestToken:token, pet})
      .catch(error => ({error}));
    return {slot, token, reply};
  }
  function finish(walk, pet) {
    const slot = active;
    if (!slot) return;
    if (pet.food <= 0 || pet.water <= 0) {
      slot.issue = 'bowls';
      update(slot, {reason:slot.issue});
      return;
    }
    if (api === null) return practice(slot, true);
    if (!walk || slot !== walk.slot) return;
    // Persist with the walk's original identity before retrying. A sign-in
    // during the request must finish guest care before transferring the days.
    const recorded = walk.reply.then(({ticket, error}) => {
      if (!ticket) return error || new Error('Missing walk ticket');
      write('finish.' + (slot.account || walk.token) + '.' + ticket,
        {op:'finish', guestToken:walk.token, ticket, pet});
    });
    return enqueue(slot, async () => {
      const error = await recorded;
      if (error) { slot.issue = 'walk'; throw error; }
      await sync(slot);
    });
  }

  window.PocketCredit = Object.freeze({
    setPet, start, finish, refresh, retry:refresh,
    needsDay: () => !!active && active.countedDate !== day.format(Date.now()),
    configure(service, openAccount) {
      api = service;
      accountDialog = openAccount;
      if (active) update(active, {deviceOnly:!service});
      refresh();
    },
    signIn() { accountDialog?.(); },
    linkAccount(account) {
      // Only called by an explicit sign-in or selection of the account pup.
      // Rotate now so a later sign-out cannot transfer these days twice.
      const token = read('guest');
      if (!account || !token || !active || active.account) return;
      if (read(tagKey(null))) {
        write(tagKey(account), true);
        write(tagKey(null), null);
      }
      write('link.' + account + '.' + token, token);
      write('guest', null);
    }
  });
  window.addEventListener('online', refresh);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
})();
