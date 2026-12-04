(() => {
  'use strict';
  const hour = 60 * 60 * 1000;
  const day = 24 * hour;
  const messInterval = 8 * hour;
  const afterMeal = hour / 4;
  const adultAge = 7 * day;
  // Existing saves begin counting empty-bowl time with this release.
  const neglectStart = Date.parse('2026-12-02T23:56:53Z');

  // Start and adult weights for these game characters, in pounds.
  const labWeight = [9,70];
  const weights = {
    'black-lab': labWeight, 'chocolate-lab': labWeight, goldendoodle: [7,52], rottweiler: [11,98],
    corgi: [4.5, 27], labrador: labWeight, dachshund: [2, 12],
    'cane-corso': [12, 105], poodle: [6, 48], 'german-shepherd': [9.5, 78]
  };
  const clamp = value => Math.max(0, Math.min(100, value));
  const validTime = value => Number.isSafeInteger(value) && value >= 0;
  const tenths = value => Math.round(value * 10) / 10;

  function create(breed, name, now) {
    const checked = globalThis.PocketNames.check(name);
    if (!checked.name || checked.error || !Object.hasOwn(weights, breed) || !validTime(now)) return null;
    return newPet(breed, checked.name, now);
  }

  function newPet(breed, name, now) {
    return { version: 3, breed, name, bornAt: now, updated: now, food: 68, water: 62,
      foodEmptySince: null, waterEmptySince: null,
      joy: 68, hygiene: 100, mess: 0, nextMessAt: now + messInterval };
  }

  function drainBowl(value, since, updated, now, hourlyRate) {
    if (since !== null) return { value: 0, since };
    // Keep the same millisecond of depletion whether the clock is sampled once
    // after a long absence or on every tick while playing.
    const emptyAt = updated + Math.round(value * hour / hourlyRate);
    if (now >= emptyAt) return { value: 0, since: emptyAt };
    return { value: (emptyAt - now) * hourlyRate / hour, since: null };
  }

  // Move to a wall-clock instant once. Replaying an instant or reading during a
  // clock rollback leaves the last recorded state intact.
  function advance(pet, now) {
    if (!validTime(now) || now <= pet.updated) return { ...pet };
    const hours = (now - pet.updated) / hour;
    const events = now < pet.nextMessAt ? 0 : 1 + Math.floor((now - pet.nextMessAt) / messInterval);
    const mess = Math.min(2, pet.mess + events);
    const food = drainBowl(pet.food, pet.foodEmptySince, pet.updated, now, 3);
    const water = drainBowl(pet.water, pet.waterEmptySince, pet.updated, now, 4);
    return { ...pet, updated: now, food: food.value, foodEmptySince: food.since,
      water: water.value, waterEmptySince: water.since, joy: clamp(pet.joy - hours * 2.5),
      hygiene: clamp(pet.hygiene - hours * 1.5 - (mess - pet.mess) * 12),
      mess, nextMessAt: pet.nextMessAt + events * messInterval };
  }

  function validBowlClock(value, since, pet) {
    return value > 0 ? since === null : validTime(since) && since >= pet.bornAt && since <= pet.updated;
  }

  // Accept a parsed save. Old saves had no adoption date. Keep their needs as
  // the old clock would show them, and begin their growth record on upgrade.
  function restore(raw, now) {
    if (!raw || !validTime(now) || !Object.hasOwn(weights, raw.breed) || typeof raw.name !== 'string' ||
        !validTime(raw.updated) || ![raw.food, raw.water, raw.joy].every(Number.isFinite)) return null;
    // Names chosen in earlier versions identify existing saves. Apply the new
    // vocabulary check when a name is chosen, while preserving saved spelling.
    const name = raw.name.trim().replace(/\s+/g, ' ');
    if (!name || raw.name.length > 4096 || globalThis.PocketNames.length(name) > globalThis.PocketNames.maxLength) return null;
    if (raw.version === 1) {
      const pet = newPet(raw.breed, name, now);
      const hours = Math.max(0, (now - raw.updated) / hour);
      pet.food = clamp(clamp(raw.food) - 3 * hours);
      pet.water = clamp(clamp(raw.water) - 4 * hours);
      pet.joy = clamp(clamp(raw.joy) - 2.5 * hours);
      if (pet.food === 0) pet.foodEmptySince = now;
      if (pet.water === 0) pet.waterEmptySince = now;
      return pet;
    }
    if ((raw.version !== 2 && raw.version !== 3) || !validTime(raw.bornAt) || raw.bornAt > raw.updated ||
        !Number.isFinite(raw.hygiene) || !Number.isInteger(raw.mess) || raw.mess < 0 || raw.mess > 2 ||
        !validTime(raw.nextMessAt) || raw.nextMessAt <= raw.updated ||
        raw.nextMessAt - raw.updated > messInterval) return null;
    if (raw.version === 3 && (!validBowlClock(raw.food, raw.foodEmptySince, raw) ||
        !validBowlClock(raw.water, raw.waterEmptySince, raw))) return null;
    let pet = { version: 3, breed: raw.breed, name, bornAt: raw.bornAt,
      updated: raw.updated, food: clamp(raw.food), water: clamp(raw.water), joy: clamp(raw.joy),
      hygiene: clamp(raw.hygiene), mess: raw.mess, nextMessAt: raw.nextMessAt,
      foodEmptySince: raw.foodEmptySince ?? null, waterEmptySince: raw.waterEmptySince ?? null };
    if (raw.version === 2) {
      pet.foodEmptySince = pet.food === 0 ? pet.updated : null;
      pet.waterEmptySince = pet.water === 0 ? pet.updated : null;
      if (pet.updated < neglectStart) {
        pet = advance(pet, neglectStart);
        if (pet.food === 0) pet.foodEmptySince = neglectStart;
        if (pet.water === 0) pet.waterEmptySince = neglectStart;
      }
    }
    return advance(pet, now);
  }

  function neglect(pet, now) {
    const current = validTime(now) && now > pet.updated ? advance(pet, now) : pet;
    const food = current.foodEmptySince;
    const water = current.waterEmptySince;
    if (food === null && water === null) return { missing: false, need: null, remainingMs: null };
    const need = water !== null && (food === null || water <= food) ? 'water' : 'food';
    const since = need === 'water' ? water : food;
    const remainingMs = Math.max(0, day - (current.updated - since));
    return { missing: remainingMs === 0, need, remainingMs };
  }

  // Read readiness from the saved meters so a reload, offline time, or
  // switching devices never restarts a separate set of timers.
  const rules = {
    feed:['food',70,3], water:['water',75,4], play:['joy',70,2.5],
    walk:['joy',90,2.5], bath:['hygiene',88,1.5]
  };
  function wait(pet, action) {
    const [meter, threshold, rate] = rules[action];
    const duration = Math.max(0, Math.round((pet[meter]-threshold)*hour/rate));
    // The next new mess costs 12 hygiene and can bring bath time forward.
    return action === 'bath' && pet.mess < 2 ?
      Math.min(duration,pet.nextMessAt-pet.updated) : duration;
  }
  function mood(pet, action, dailyWalk = false) {
    if (action === 'clean') return pet.mess ? 'ok' : 'already-clean';
    if (!Object.hasOwn(rules,action)) throw new RangeError('Unknown care action');
    if (action === 'play' || action === 'walk') {
      if (pet.food <= (action === 'play' ? 2 : 10)) return 'hungry';
      if (pet.water <= (action === 'play' ? 4 : 15)) return 'thirsty';
    }
    if (!wait(pet, action) || (action === 'walk' && dailyWalk)) return 'ok';
    if (action === 'play') return wait(pet,'walk') ? 'rest' : 'outside';
    return {feed:'full',water:'hydrated',walk:'rest',bath:'fresh'}[action];
  }

  function act(base, action, now, dailyWalk = false) {
    const pet = advance(base, now);
    const missing = neglect(pet).missing;
    if (action === 'reunite') {
      if (!missing) return { pet, result: 'already-home' };
      pet.food = Math.max(25, pet.food);
      pet.water = Math.max(25, pet.water);
      pet.foodEmptySince = pet.waterEmptySince = null;
      return { pet, result: 'ok' };
    }
    if (missing) return { pet, result: 'missing' };
    const result = mood(pet, action, dailyWalk);
    if (result !== 'ok') return {pet,result};
    switch (action) {
      case 'feed':
        pet.food = 100;
        pet.foodEmptySince = null;
        pet.nextMessAt = Math.min(pet.nextMessAt, pet.updated + afterMeal);
        break;
      case 'water':
        pet.water = 100;
        pet.waterEmptySince = null;
        break;
      case 'walk':
        // A daily reward walk or online retry still works during rest,
        // without farming Joy or repeatedly draining the bowls.
        if (wait(pet,'walk')) break;
        pet.joy = 100;
        pet.food -= 8;
        pet.water -= 12;
        pet.hygiene = clamp(pet.hygiene - 8);
        break;
      case 'play':
        pet.joy = 80;
        pet.food -= 2;
        pet.water -= 4;
        break;
      case 'clean':
        pet.mess = 0;
        break;
      case 'bath':
        pet.hygiene = 100;
        break;
      default: throw new RangeError('Unknown care action: ' + action);
    }
    return { pet, result };
  }

  function stats(pet, now) {
    const elapsed = (validTime(now) ? Math.max(pet.updated, now) : pet.updated) - pet.bornAt;
    const [startWeightLb, adultWeightLb] = weights[pet.breed];
    const progress = Math.min(1, elapsed / adultAge);
    // Ease toward adult weight; growth is independent of how often buttons are pressed.
    const gainedLb = tenths((adultWeightLb - startWeightLb) * progress * (2 - progress));
    const stage = elapsed < 2 * day ? 'puppy' : elapsed < adultAge ? 'junior' : 'adult';
    return { ageMs: elapsed, stage, startWeightLb, weightLb: tenths(startWeightLb + gainedLb), gainedLb };
  }

  window.PocketLife = Object.freeze({ create, restore, advance, mood, wait, act, stats, neglect });
})();
