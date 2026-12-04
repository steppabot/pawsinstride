(() => {
  'use strict';
  const art = window.PocketPixels;
  const breeds = art.breeds;
  const life = window.PocketLife;
  const personalities = {
    corgi: { name: 'Waffles', game: 'Chasing the ball!' },
    labrador: { name: 'Sunny', game: 'Playing fetch!' },
    'black-lab': { name: 'Cooper', game: 'Bringing the ball back!' },
    'chocolate-lab': { name: 'Mocha', game: 'Pouncing on the ball!' },
    goldendoodle: { name: 'Teddy', game: 'Bounding after the ball!' },
    rottweiler: { name: 'Bruno', game: 'Tackling the ball!' },
    dachshund: { name: 'Pickle', game: 'Squeaking the ball!' },
    'cane-corso': { name: 'Atlas', game: 'Catching the ball!' },
    poodle: { name: 'Gigi', game: 'Bouncing after the ball!' },
    'german-shepherd': { name: 'Ranger', game: 'Tracking down the ball!' }
  };
  const guestKey = 'pawsinstride.pocket-pup.v1';
  let key = guestKey;
  const sessionPets = new Map();
  const needs = ['food', 'water', 'joy', 'hygiene'];
  const actions = ['feed', 'water', 'play', 'clean', 'bath'];
  const stageNames = { puppy: 'Puppy', junior: 'Junior', adult: 'Adult' };
  const animations = {feed:'eat', water:'drink', play:'play', clean:'clean', bath:'bath'};
  const byId = id => document.getElementById(id);
  const screen = byId('pet-screen'), title = byId('pet-title'), detail = byId('pet-detail');
  const nameField = byId('pet-name'), warning = byId('save-warning');
  const nameCount = byId('name-count'), names = globalThis.PocketNames;
  let nameIssue = '';
  const buttons = ['left-btn','mid-btn','right-btn'].map(byId);
  const bars = Object.fromEntries(needs.map(need => [need, byId(need)]));
  const cleanButton = byId('clean-btn'), bathButton = byId('bath-btn'), growthButton = byId('growth-btn');
  const growthCard = byId('growth-card');
  const trailControls = byId('trail-controls'), trailAction = byId('trail-action');
  let missingPup = '', missingNeed = '', trailStep = 0, bowlWarning = '';
  const growthFields = ['age', 'stage', 'weight', 'gain'].map(field => byId('growth-' + field));
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let choice = 0, pet = null, memoryOnly = false;
  let animation = 'idle', animationStart = performance.now();
  const actionDuration = 2300;
  const sceneDurations = {walk:12000, bath:5500, 'bath-wait':10000};
  const durationOf = action => sceneDurations[action] || actionDuration;
  const messBadge = byId('home-mess'), messLabel = byId('home-mess-count');
  let cleaningMess = 0;
  let walkingPet = null;
  let bathRequest = null, bathLight = 'day';
  const roomLight = () => document.documentElement?.dataset.light || 'day';
  const hardware = [...buttons, cleanButton, bathButton, growthButton, byId('walk-btn')];
  let feedback = '', feedbackTimer = 0;
  let showGrowth = false, stage = 'puppy', mess = 0, displaySecond = -1;
  let timer = 0, previousPaint = '', latestStats = '';
  const coats = byId('lab-coats'), coatEdit = byId('coat-edit'), coatDone = byId('coat-done');
  const coatNames = {labrador:'Yellow Lab','black-lab':'Black Lab','chocolate-lab':'Chocolate Lab'};
  const isLab = id => Object.hasOwn(coatNames,id);
  let adoptionCoat = 'labrador', editingCoat = false;
  const chosenBreed = () => breeds[choice].id === 'labrador' ? adoptionCoat : breeds[choice].id;
  const breedName = id => coatNames[id] || breeds.find(breed => breed.id === id).name;

  function renderCoats() {
    const id = pet?.breed || chosenBreed();
    const lab = isLab(id);
    const busy = Boolean(missingPup) || animation !== 'idle';
    if(!pet || !lab || busy) editingCoat = false;
    coatEdit.hidden = !pet || !lab;
    coatEdit.disabled = busy;
    coatDone.hidden = !editingCoat;
    coats.hidden = !(editingCoat || (!pet && lab && !nameIssue));
    detail.hidden = !coats.hidden;
    if(!coats.hidden) for(const button of coats.children) {
      button.setAttribute('aria-pressed', String(id === button.dataset.coat));
    }
  }
  function editCoat() {
    if(!pet || !isLab(pet.breed) || missingPup || animation !== 'idle') return;
    window.PocketCreditPanel?.close();
    window.PocketBooking?.close();
    clearFeedback();
    setGrowth(false);
    editingCoat = true;
    renderCoats();
    paint();
    coats.querySelector('[aria-pressed="true"]').focus({preventScroll:true});
  }
  function closeCoats() {
    if(!editingCoat) return;
    editingCoat = false;
    renderCoats();
    renderCaption();
  }
  coatDone.addEventListener('click', () => {
    closeCoats();
    byId('skin-toggle').focus({preventScroll:true});
  });
  byId('skin-toggle').addEventListener('click',closeCoats);
  for(const button of coats.children) button.addEventListener('click', () => {
    const id = button.dataset.coat;
    if(coats.hidden || missingPup || animation !== 'idle') return;
    if(pet) {
      const base = readPet();
      if(!base || base.bornAt !== pet.bornAt || base.breed !== pet.breed) { enterSlot(base); return; }
      if(!editingCoat || pet.breed === id) return;
      // Coat changes are cosmetic. Preserve every timestamp and care meter.
      save({...base,breed:id});
    } else {
      if(adoptionCoat === id) return;
      adoptionCoat = id;
    }
    renderView();
    window.PocketSound?.play('browse');
  });
  function updateNameField(submitting = false) {
    const checked = names.check(nameField.value);
    const length = names.length(nameField.value);
    nameCount.textContent = length + '/' + names.maxLength;
    const showIssue = submitting || Boolean(nameIssue) || checked.error === 'length';
    nameIssue = showIssue ? checked.error : '';
    if(nameIssue) nameField.setAttribute('aria-invalid', 'true');
    else nameField.removeAttribute('aria-invalid');
    detail.toggleAttribute('data-name-error', Boolean(nameIssue));
    renderCoats();
    renderCaption();
    return checked;
  }
  function showStorageWarning() {
    memoryOnly = true;
    if(warning) {
      warning.hidden = false;
      warning.textContent = 'This browser couldn’t keep a device copy of your pup.';
    }
  }
  function readSlot() {
    if(memoryOnly) return sessionPets.get(key) || null;
    let raw;
    try { raw = window.localStorage.getItem(key); }
    catch { showStorageWarning(); return sessionPets.get(key) || null; }
    if(!raw) { sessionPets.delete(key); return null; }
    let saved;
    try { saved = JSON.parse(raw); } catch { return null; }
    const restored = life.restore(saved, saved?.version === 1 ? Date.now() : saved?.updated);
    if(restored) sessionPets.set(key, restored);
    // Keep a v2 guest's original snapshot until care changes it. Its timestamp
    // identifies the guest copy that was previously linked to a portal account.
    if(restored && (saved.version === 1 || (saved.version === 2 && key !== guestKey))) storePet(restored);
    return restored;
  }
  function readPet() {
    // Account updates arrive with their verified server revision. Another tab's
    // device cache can represent a different, still-pending care action.
    return key === guestKey ? readSlot() : pet;
  }
  function storePet(next) {
    pet = next;
    if(next) sessionPets.set(key, next);
    else sessionPets.delete(key);
    if(memoryOnly) return;
    try {
      if(next) window.localStorage.setItem(key, JSON.stringify(next));
      else window.localStorage.removeItem(key);
    } catch { showStorageWarning(); }
  }
  function save(next) {
    storePet(next);
    window.dispatchEvent(new CustomEvent('pocket-pet-change', {detail: {pet: {...next}}}));
  }
  function sameWalkingPet(next) {
    return walkingPet && next && walkingPet.slot === key && walkingPet.bornAt === next.bornAt &&
      walkingPet.breed === next.breed;
  }
  function enterSlot(next) {
    const continueWalk = sameWalkingPet(next);
    editingCoat = false;
    pet = next;
    if(!continueWalk) clearFeedback();
    renderView();
    return pet ? {...pet} : null;
  }
  window.PocketGame = Object.freeze({
    editCoat,
    getPet() { return pet ? {...pet} : null; },
    selectSlot(accountId) {
      if(accountId !== null && (typeof accountId !== 'string' || !accountId)) throw new TypeError('Invalid account');
      const slot = accountId === null ? guestKey : guestKey + '.account.' + accountId;
      if(slot !== key) window.PocketBooking?.close();
      key = slot;
      return enterSlot(readSlot());
    },
    usePet(next) {
      const restored = next === null ? null : life.restore(next, next.updated);
      if(next !== null && !restored) throw new TypeError('Invalid pup');
      storePet(restored);
      return enterSlot(restored);
    }
  });
  function setControls(labels, shortcuts) {
    buttons.forEach((button, i) => {
      button.querySelector('.button-label').textContent = labels[i];
      button.setAttribute('aria-label', labels[i]);
      button.setAttribute('aria-keyshortcuts', shortcuts[i]);
      button.title = labels[i] + ' (' + shortcuts[i] + ')';
    });
  }
  function formatAge(ageMs) {
    const minutes = Math.floor(ageMs / 60000);
    if(minutes < 1) return 'Just adopted';
    if(minutes < 60) return minutes + (minutes === 1 ? ' minute' : ' minutes');
    const hours = Math.floor(minutes / 60);
    if(hours < 24) return hours + (hours === 1 ? ' hour' : ' hours');
    const days = Math.floor(hours / 24);
    return days + (days === 1 ? ' day' : ' days');
  }
  function trailText() {
    if(trailStep === 0) return pet.name + ' ran away. The ' + missingNeed + ' bowl stayed empty.';
    if(trailStep === 1) return 'Fresh pawprints lead toward the park.';
    return 'There’s ' + pet.name + ' by the park bench!';
  }
  function resetTrail(current, status) {
    // Same pet on the same search can receive a newer save from another tab.
    const identity = status?.missing
      ? JSON.stringify([key, current.breed, current.bornAt, current[status.need + 'EmptySince']])
      : '';
    if(identity === missingPup) return;
    missingPup = identity;
    renderCoats();
    trailStep = 0;
    previousPaint = '';
    clearFeedback();
    setGrowth(false);
    if(missingPup) {
      window.PocketCreditPanel?.close();
      window.PocketBooking?.close();
      document.body.dataset.missing = 'true';
      trailAction.textContent = 'Search the block';
    } else delete document.body.dataset.missing;
    const hadControlFocus = hardware.includes(document.activeElement);
    for(const control of hardware) control.disabled = Boolean(missingPup);
    trailControls.hidden = !missingPup;
    byId('care').hidden = !current || Boolean(missingPup);
    if(missingPup && hadControlFocus) trailAction.focus({preventScroll:true});
  }
  function followTrail() {
    const base = readPet();
    if(!base) { enterSlot(null); return; }
    const now = Date.now(), oldTrail = missingPup;
    pet = base;
    renderNeeds(true);
    if(!missingPup || missingPup !== oldTrail) return;
    if(trailStep < 2) {
      trailStep++;
      trailAction.textContent = trailStep === 1 ? 'Follow pawprints' : 'Bring ' + pet.name + ' home';
      window.PocketSound?.play(trailStep === 1 ? 'browse' : 'open');
      previousPaint = '';
      renderNeeds(true);
      paint();
      return;
    }
    const reunion = life.act(base, 'reunite', now);
    if(reunion.result !== 'ok') return;
    save(reunion.pet);
    renderView();
    window.PocketSound?.play('adopt');
    showFeedback(pet.name + ' is home! Time for a snack and a drink.');
    buttons[0].focus({preventScroll:true});
  }
  trailAction.addEventListener('click', followTrail);
  function renderNeeds(force = false) {
    if(!pet) return;
    const now = Date.now(), second = Math.floor(now / 1000);
    if(!force && displaySecond === second) return;
    displaySecond = second;
    const current = life.advance(pet, now), growth = life.stats(current, now);
    const status = life.neglect(current, now);
    missingNeed = status.need || '';
    resetTrail(current, status);
    bowlWarning = '';
    if(status.need && !status.missing) {
      const minutes = Math.ceil(status.remainingMs / 60000);
      const left = minutes >= 60 ? Math.floor(minutes / 60) + 'h' + (minutes % 60 ? ' ' + minutes % 60 + 'm' : '') : minutes + 'm';
      const bowl = status.need === 'food' ? 'Food' : 'Water';
      bowlWarning = bowl + ' empty! Refill within ' + left + ' to keep your pup home.';
    }
    stage = growth.stage;
    mess = current.mess;
    const stageName = stageNames[stage], age = formatAge(growth.ageMs);
    const values = needs.map(need => {
      const rounded = Math.round(current[need]);
      return (need === 'food' || need === 'water') && current[need] > 0 ? Math.max(1, rounded) : rounded;
    });
    const signature = [pet.name, pet.breed, stage, mess, age, growth.weightLb, growth.gainedLb, animation,
      missingPup, trailStep, bowlWarning, current.food === 0, current.water === 0, ...values].join('/');
    if(signature === latestStats) return;
    latestStats = signature;
    needs.forEach((need, i) => {
      bars[need].value = values[i];
      bars[need].setAttribute('aria-valuetext', values[i] + ' out of 100');
    });
    for(const need of ['food','water']) bars[need].closest('label').toggleAttribute('data-empty',current[need] === 0);
    detail.toggleAttribute('data-empty',Boolean(bowlWarning));
    const breed = breedName(pet.breed);
    renderCaption();
    const who = pet.name + ', ' + breed + ', ' + stageName.toLowerCase();
    const where = {walk:'on a neighborhood walk', bath:'taking a bath in the bathroom'}[animation];
    screen.setAttribute('aria-label', missingPup ? [ 'An empty room with pawprints leading outside.',
      'Pawprints on the neighborhood sidewalk.', who + ' waiting by the park bench.' ][trailStep] :
      who + (where ? ', ' + where : '') + (mess ? ', with poop on the living room floor.' : '.'));
    const weight = growth.weightLb.toFixed(1) + ' lb', gain = '+' + growth.gainedLb.toFixed(1) + ' lb';
    [age, stageName, weight, gain].forEach((value,i) => {growthFields[i].textContent = value;});
  }
  function renderCaption() {
    let text = feedback;
    if(!pet && nameIssue) text = nameIssue === 'length'
      ? 'Choose a name with up to ' + names.maxLength + ' characters.'
      : 'Try a different name without rude words.';
    else if(missingPup) text = trailText();
    else if(animation === 'walk') {
      const t = (performance.now() - animationStart) / 1000;
      if(t < .85) text = 'Getting the leash…';
      else if(t < 5) text = 'Walking to the park…';
      else if(t < 6.5) text = 'Stopping for a sniff…';
      else if(t < 11.45) text = 'Trotting home…';
      else text = 'Paws back home!';
    } else if(animation === 'bath') {
      const t = (performance.now()-animationStart)/1000;
      if(t < 1) text = 'Stepping into the tub…';
      else if(t < 3.2) text = 'Lathering up…';
      else if(t < 4.55) text = 'Rinsing those paws…';
      else text = 'Shaking dry!';
    }
    if(!text) {
      if(!pet) text = 'Choose a breed · ' + (choice + 1) + '/' + breeds.length;
      else if(bowlWarning) text = bowlWarning;
      else if(showGrowth) text = 'Junior 2d · Adult 7d';
      else text = stageNames[stage] + ' · ' + breedName(pet.breed);
    }
    if(detail.textContent !== text) detail.textContent = text;
  }
  function clearFeedback() {
    clearTimeout(feedbackTimer);
    walkingPet = null;
    bathRequest = null;
    cleaningMess = 0;
    feedback = '';
    if(animation !== 'idle') {
      hardware.forEach(button => button.removeAttribute('aria-disabled'));
      animation = 'idle';
      renderCoats();
      animationStart = performance.now();
      previousPaint = '';
    }
  }
  function finishFeedback() {
    if(animation === 'bath-wait') {
      clearFeedback();
      feedback = 'Bath is still loading. Tap Bath to try again.';
      feedbackTimer = setTimeout(() => { clearFeedback(); renderCaption(); }, actionDuration);
      renderNeeds(true);
    } else if(animation === 'walk') {
      // Another tab or the account sync may have changed the pup during the walk.
      const base = readPet();
      if(!sameWalkingPet(base)) { enterSlot(base); return; }
      const credit = walkingPet.credit;
      clearFeedback();
      const now = Date.now();
      const before = life.advance(base, now);
      const outcome = life.act(before, 'walk', now, true);
      if(outcome.result === 'missing') { pet = base; renderNeeds(true); return; }
      const next = outcome.pet;
      if(outcome.result !== 'ok') { pet = base; respond(next, outcome.result); return; }
      const gained = Math.round(next.joy) - Math.round(before.joy);
      save(next);
      animationStart = performance.now();
      feedback = gained ? 'Home again! Joy +' + gained : next.name + ' enjoyed the stroll.';
      feedbackTimer = setTimeout(() => { clearFeedback(); renderCaption(); }, actionDuration);
      renderNeeds(true);
      window.PocketBooking?.afterWalk(next,key !== guestKey);
      window.PocketCredit?.finish(credit, next);
    } else {
      clearFeedback();
      renderNeeds(true);
    }
    renderCaption();
  }
  function expireFeedback() {
    if(feedback && performance.now() - animationStart >= durationOf(animation)) finishFeedback();
  }
  function showFeedback(text, kind = 'idle') {
    clearTimeout(feedbackTimer);
    animation = kind;
    renderCoats();
    animationStart = performance.now();
    feedback = text;
    if(kind !== 'idle') hardware.forEach(button => button.setAttribute('aria-disabled', 'true'));
    renderNeeds(true);
    renderCaption();
    previousPaint = '';
    startDisplay();
    feedbackTimer = setTimeout(() => { finishFeedback(); paint(); }, durationOf(kind));
  }
  function setGrowth(open) {
    showGrowth = open;
    growthCard.hidden = !open;
    screen.hidden = open;
    growthButton.setAttribute('aria-expanded', String(open));
    if(!open) previousPaint = '';
  }
  function toggleGrowth() {
    if(!pet) return;
    clearFeedback();
    setGrowth(!showGrowth);
    if(showGrowth) window.PocketCredit?.refresh();
    window.PocketSound?.play(showGrowth ? 'open' : 'close');
    renderNeeds(true);
    renderCaption();
    paint();
  }
  function renderView() {
    window.PocketCase?.setBreed(pet?.breed || chosenBreed());
    window.PocketCredit?.setPet(pet, key === guestKey ? null : key.slice((guestKey + '.account.').length));
    window.PocketBooking?.setPet(pet,key !== guestKey);
    document.body.dataset.mode = pet ? 'care' : 'adoption';
    byId('adoption').hidden = Boolean(pet);
    byId('care').hidden = !pet || Boolean(missingPup);
    previousPaint = latestStats = '';
    displaySecond = -1;
    setGrowth(false);
    if(pet) {
      nameIssue = '';
      detail.removeAttribute('data-name-error');
      nameField.removeAttribute('aria-invalid');
      title.textContent = pet.name;
      setControls(['Feed','Water','Play'], ['1','2','3']);
      renderNeeds();
    } else {
      resetTrail(null, null);
      bowlWarning = '';
      detail.removeAttribute('data-empty');
      const breed = breeds[choice];
      stage = 'puppy'; mess = 0;
      title.textContent = isLab(breed.id) ? 'Labrador · ' + (choice+1) + '/' + breeds.length : breed.name;
      screen.setAttribute('aria-label', 'A ' + breedName(chosenBreed()) + ' puppy.');
      updateNameField();
      if(nameField) nameField.placeholder = personalities[chosenBreed()].name;
      setControls(['Back','Adopt','Next'], ['ArrowLeft','Enter','ArrowRight']);
    }
    renderCoats();
    paint();
    if(pet) window.PocketBathScene.prepare(roomLight(),pet.breed);
  }
  function selectBreed(step) {
    window.PocketSound?.play('browse');
    choice = (choice + step + breeds.length) % breeds.length;
    renderView();
  }
  function adopt() {
    // Another tab may have adopted a pup while this tab was on the picker.
    const existing = readPet();
    if(existing) {
      pet = existing;
      renderView();
      return;
    }
    const id = chosenBreed();
    const checked = updateNameField(true);
    if(checked.error) { nameField.focus({preventScroll:true}); return; }
    const name = checked.name || personalities[id].name;
    window.PocketSound?.play('adopt');
    save(life.create(id, name, Date.now()));
    renderView();
    showFeedback(name + ' is home!');
    buttons[0].focus({preventScroll:true});
  }
  function respond(p, state) {
    const line = {full:' isn’t hungry.', hydrated:' isn’t thirsty.', fresh:' is still clean.',
      rest:' wants to rest.', outside:' wants a walk.', hungry:' needs food first.',
      thirsty:' needs water first.'};
    showFeedback(state === 'already-clean' ? 'No poop to scoop!' : p.name + line[state]);
  }
  function meterTip(need) {
    closeCoats();
    if(!pet || missingPup || animation !== 'idle') return;
    const p = life.advance(readPet() || pet, Date.now());
    function when(action) {
      const min = Math.ceil(life.wait(p,action)/60000);
      return !min ? 'now' : min < 60 ? min+'m' :
        Math.floor(min/60)+'h'+(min%60 ? min%60+'m' : '');
    }
    if(need === 'joy') {
      const daily = window.PocketCredit?.needsDay();
      const play = life.mood(p,'play'), walk = life.mood(p,'walk',daily);
      if(play==='hungry'||play==='thirsty') return respond(p,play);
      const stroll = daily && life.wait(p,'walk') > 0;
      const outside = walk === 'hungry' ? 'Feed to walk' : walk === 'thirsty' ? 'Water to walk' :
        stroll ? 'Stroll now' : 'Walk 100% '+when('walk');
      return showFeedback('Play 80% '+when('play')+' · '+outside);
    }
    const action = {food:'feed',water:'water',hygiene:'bath'}[need];
    const verb = {food:'Feed',water:'Refill',hygiene:'Bath'}[need];
    const time = when(action);
    showFeedback(Math.floor(p[need])+'% · '+verb+(time==='now'?' now':' in '+time));
  }
  function care(index) {
    const base = readPet() || pet;
    const now = Date.now(), command = actions[index];
    cleaningMess = command === 'clean' ? life.advance(base,now).mess : 0;
    const outcome = life.act(base, command, now);
    if(outcome.result === 'missing') { pet = base; renderNeeds(true); paint(); return; }
    const next = outcome.pet, name = next.name;
    setGrowth(false);
    if(outcome.result === 'ok') save(next);
    else pet = base;
    title.textContent = name;
    renderNeeds(true);
    if(command !== 'bath') window.PocketSound?.play(outcome.result === 'ok' ? command : 'neutral');
    if(outcome.result !== 'ok') {
      respond(next, outcome.result);
      return;
    }
    const notes = {
      feed: 'Crunching a snack…', water: 'Lapping up water…', play: personalities[next.breed].game,
      clean: 'Scooping the poop…', bath: 'Scrubbing those paws…'
    };
    showFeedback(notes[command], animations[command]);
  }
  function requestBath() {
    if(life.mood(life.advance(pet,Date.now()),'bath') !== 'ok') return care(4);
    bathLight = roomLight();
    const scene = window.PocketBathScene.prepare(bathLight,pet.breed);
    window.PocketSound?.play('bath');
    if(scene.ready) { care(4); return; }
    setGrowth(false);
    // Keep the last living-room frame until every layer of frame zero is ready.
    const request = {breed:pet.breed, bornAt:pet.bornAt};
    bathRequest = request;
    showFeedback('Getting the bath ready…','bath-wait');
    scene.loaded.then(() => {
      if(bathRequest !== request) return;
      bathRequest = null;
      const current = readPet();
      if(current?.breed !== request.breed || current.bornAt !== request.bornAt) {
        enterSlot(current);
        return;
      }
      care(4);
    });
  }
  function press(index) {
    closeCoats();
    expireFeedback();
    if(pet) {
      const base = readPet();
      if(!base || base.breed !== pet.breed || base.bornAt !== pet.bornAt) { enterSlot(base); return; }
      pet = base;
      renderNeeds(true);
      if(missingPup) return;
    }
    if(animation !== 'idle') return;
    window.PocketCreditPanel?.close();
    window.PocketBooking?.close();
    if(!pet) {
      if(index === 1) adopt(); else selectBreed(index === 0 ? -1 : 1);
    } else if(index === 4) requestBath();
    else if(index === 5) toggleGrowth();
    else if(index === 6) {
      setGrowth(false);
      const current = life.advance(pet, Date.now());
      const state = life.mood(current,'walk',window.PocketCredit?.needsDay());
      if(state !== 'ok') return respond(current,state);
      const credit = window.PocketCredit?.start(current);
      walkingPet = {slot:key, breed:pet.breed, bornAt:pet.bornAt, credit};
      window.PocketSound?.play('open');
      showFeedback('Getting the leash…','walk');
    } else care(index);
  }
  function frameDuration() {
    return animation==='eat'||animation==='drink'||animation==='walk'||animation==='bath' ? 50 : 125;
  }
  function paint() {
    expireFeedback();
    if(document.hidden || showGrowth || animation === 'bath-wait') return;
    const now = performance.now();
    const holidayName = window.PocketSeason?.active() ? (pet?.name || '') : null;
    if(missingPup) {
      const light = roomLight(), frame = !motion.matches && trailStep === 2 ? Math.floor(now / 125) : 0;
      const signature = [missingPup, trailStep, stage, mess, light, frame, holidayName !== null, holidayName].join('/');
      if(signature !== previousPaint) {
        messBadge.hidden = trailStep === 0 || mess === 0;
        if(!messBadge.hidden) {
          messLabel.textContent = String(mess);
          messBadge.setAttribute('aria-label', mess + (mess === 1 ? ' pile at home' : ' piles at home'));
          messBadge.title = messBadge.getAttribute('aria-label');
        }
        window.PocketTrailScene.draw(screen,{breed:pet.breed, stage, mess, light, holidayName, step:trailStep,
          time:frame / 8, reducedMotion:motion.matches});
        previousPaint = signature;
      }
      return;
    }
    const id = pet?.breed || chosenBreed();
    const step = frameDuration();
    const stillTime = animation==='idle' ? 0 : animation==='drink' ? 200 : 500;
    const elapsed = motion.matches && animation !== 'walk' && animation !== 'bath' ? stillTime : Math.max(0,now-animationStart);
    const frame = Math.floor(elapsed/step);
    const light = animation === 'bath' ? bathLight : roomLight();
    const signature = [id, stage, mess, animation, frame, light, holidayName !== null, holidayName].join('/');
    if(previousPaint !== signature) {
      const time = frame*step/1000;
      const away = animation === 'bath' || (animation === 'walk' && time >= .85 && time < 11.45);
      const showBadge = away && mess > 0;
      if(messBadge.hidden === showBadge) messBadge.hidden = !showBadge;
      if(showBadge && messLabel.textContent !== String(mess)) {
        messLabel.textContent = String(mess);
        const label = mess === 1 ? 'One pile to clean up at home' : mess + ' piles to clean up at home';
        messBadge.setAttribute('aria-label',label);
        messBadge.title = label;
      }
      const state = {breed:id, stage, mess:animation === 'clean' ? cleaningMess : mess, action:animation, time, light, holidayName};
      if(animation === 'walk') {
        renderCaption();
        window.PocketWalkScene.draw(screen, {...state, reducedMotion:motion.matches});
      } else if(animation === 'bath') {
        renderCaption();
        window.PocketBathScene.draw(screen, {...state, reducedMotion:motion.matches});
      } else art.draw(screen, state);
      previousPaint = signature;
    }
  }
  let nextBowlCheck = 0;
  function checkBowls() {
    if(!pet || !window.PocketSound || performance.now() < nextBowlCheck) return;
    nextBowlCheck = performance.now() + 1000;
    const idle = !editingCoat && !feedback && animation === 'idle' && !showGrowth && !missingPup &&
      !byId('account-dialog')?.open && ['sound-panel', 'skin-panel', 'credit-panel',
        'walk-booking', 'account-menu'].every(id => byId(id)?.hidden !== false);
    const hint = window.PocketSound.checkBowls(life.advance(pet, Date.now()), idle);
    // An empty bowl already has a more important, persistent warning.
    if(!hint || bowlWarning) return;
    feedback = hint;
    animationStart = performance.now();
    renderCaption();
    feedbackTimer = setTimeout(() => { clearFeedback(); renderCaption(); }, actionDuration);
  }
  function startDisplay() {
    clearTimeout(timer);
    if(document.hidden) return;
    function tick() {
      renderNeeds();
      checkBowls();
      paint();
      timer = setTimeout(tick,motion.matches ? 1000 : frameDuration());
    }
    tick();
  }
  nameField.addEventListener('input', event => { if(!event.isComposing) updateNameField(); });
  nameField.addEventListener('compositionend', () => updateNameField());
  for(const need of needs) {
    const tip = document.createElement('button');
    tip.type = 'button';
    tip.className = 'need-tip';
    tip.title = 'Check ' + need + ' timing';
    tip.setAttribute('aria-label',tip.title);
    tip.addEventListener('click', () => meterTip(need));
    bars[need].parentElement.append(tip);
  }
  hardware.forEach((button,index) => button.addEventListener('click', () => {
    if(pet || index < buttons.length) press(index);
  }));
  document.addEventListener('keydown', event => {
    if(document.documentElement.hasAttribute('data-starting')) return;
    if(event.defaultPrevented || !byId('sound-panel').hidden || !byId('skin-panel').hidden) return;
    if(event.target?.closest?.('#walk-booking, #walk-booking-stats, #credit-row, #credit-panel')) return;
    if(byId('account-dialog')?.open || byId('account-tools')?.contains?.(event.target)) return;
    if(event.repeat || event.altKey || event.ctrlKey || event.metaKey || event.isComposing) return;
    if(event.target === nameField) {
      if(event.key === 'Enter' && !pet) { event.preventDefault(); adopt(); }
      return;
    }
    if(event.target?.matches?.('input, textarea, select, [contenteditable="true"]')) return;
    if(event.key === 'Enter' && event.target?.closest?.('button, a')) return;
    if(event.key === 'Escape' && showGrowth) {
      event.preventDefault(); toggleGrowth(); growthButton.focus({preventScroll:true}); return;
    }
    if(event.key === 'Escape' && editingCoat) { event.preventDefault(); coatDone.click(); return; }
    if(event.target?.closest?.('#lab-coats') && ['ArrowLeft','ArrowRight'].includes(event.key)) {
      event.preventDefault();
      const all = Array.from(coats.children);
      const next = all[(all.indexOf(event.target) + (event.key === 'ArrowRight' ? 1 : 2)) % all.length];
      next.focus({preventScroll:true});
      next.click();
      return;
    }
    const shortcut = pet && event.key.toLowerCase() === 'w' ? '7' : event.key;
    const index = (pet ? ['1','2','3','4','5','6','7'] : ['ArrowLeft','Enter','ArrowRight']).indexOf(shortcut);
    if(index >= 0) { event.preventDefault(); press(index); }
  });
  function syncPet() {
    const stored = readPet();
    if(stored === pet) return;
    if(stored?.breed !== pet?.breed || stored?.name !== pet?.name || stored?.bornAt !== pet?.bornAt) {
      enterSlot(stored);
    } else { pet = stored; renderNeeds(true); paint(); }
  }
  window.addEventListener('storage', event => {
    if((event.key === key || event.key === null) && !memoryOnly) syncPet();
  });
  document.addEventListener('visibilitychange', () => {
    if(!document.hidden) syncPet();
    startDisplay();
  });
  window.addEventListener('pageshow', () => { syncPet(); startDisplay(); });
  window.addEventListener('pagehide', () => clearTimeout(timer));
  window.addEventListener('pocket-light-change', paint);
  window.addEventListener('pocket-art-ready', () => { previousPaint = ''; paint(); });
  motion.addEventListener?.('change', startDisplay);
  pet = readPet();
  renderView();
  startDisplay();
  window.beginPupIntro?.(
    () => window.PocketDogArt.standingImage(pet?.breed || chosenBreed()),
    () => { previousPaint = ''; paint(); }
  );
})();
