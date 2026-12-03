/* ========================================
   PAWS IN STRIDE: THE VISIT CARD OUTSIDE THE APP (owner and team, app only)
   ========================================
   Each visit you're checked in to gets a card outside the app, in its service's color:
   - iPhone: the Dynamic Island (logo + visit time; walking = walk time + miles) and a
     Lock Screen card (pets, visit time, time left of the booked length, one next-step button)
   - Android: the pinned card at the top of the notifications and the chip in the status bar
   Walks, drop-ins, pet sits and Meet & Greets. Boarding isn't on it.

   This file decides what the cards say; the phone draws them (the PawsVisitCard part of the
   app, added by the Mac and PC installers). A card's button opens the app on that visit with
   the step's question up ("Start this walk?"), so nothing happens from the lock screen by itself.

   Load after admin.js and admin-visit-focus.js (app's admin.html only does anything; on the
   website this file stops at the first line).
   ======================================== */
(() => {
    'use strict';

    const cap = window.Capacitor;
    const platform = cap?.getPlatform?.();
    if (!['ios', 'android'].includes(platform) || window.PisVisitCard) return;

    const PLUGIN = 'PawsVisitCard';
    const SCHEME = 'pawsinstride-visit';
    const HERE_KEY = 'pis-visit-card-here';        // visits checked in on this phone
    const TITLES = { walk: 'Dog Walk', drop: 'Drop-In', sit: 'Pet Sitting', meet: 'Meet & Greet' };

    const lower = value => String(value ?? '').trim().toLowerCase();
    const visits = () => (typeof allVisits !== 'undefined' && Array.isArray(allVisits) ? allVisits : []);
    const me = () => (typeof currentUser !== 'undefined' ? currentUser?.id || null : null);
    const role = () => lower(typeof currentProfile !== 'undefined' ? currentProfile?.role : '');
    const isStaff = () => ['admin', 'employee'].includes(role());
    const isEmployee = () => window.PIS_STAFF_ROLE === 'employee' || role() === 'employee';
    const findVisit = id => visits().find(v => Number(v.id) === Number(id)) || null;
    const isDone = v => Boolean(v?.completed_at) || lower(v?.status) === 'completed';
    const isCancelled = v => lower(v?.status) === 'cancelled';
    const ms = iso => { const t = Date.parse(iso || ''); return Number.isFinite(t) ? t : 0; };

    // ---------- talking to the phone ----------
    // The normal Capacitor way when the phone announced the plugin at start; otherwise straight
    // to the bridge (a plugin added after the page loaded). No answer in 4 s = not there: wait a minute.
    let proxy = null;
    let resting = 0;
    function native(method, options = {}) {
        if (Date.now() < resting) return Promise.reject(new Error('Visit card unavailable'));
        let call;
        try {
            if (cap.isPluginAvailable?.(PLUGIN)) {
                proxy = proxy || cap.Plugins?.[PLUGIN] || cap.registerPlugin(PLUGIN);
                call = proxy[method](options);
            } else if (typeof cap.nativePromise === 'function') {
                call = cap.nativePromise(PLUGIN, method, options);
            } else {
                return Promise.reject(new Error('Visit card unavailable'));
            }
        } catch (error) {
            resting = Date.now() + 60000;
            return Promise.reject(error);
        }
        let timer;
        const wait = new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('Visit card timeout')), 4000); });
        return Promise.race([call, wait])
            .catch(error => {
                if (/timeout|not implemented|unimplemented|not found/i.test(String(error?.message || error?.code || ''))) {
                    resting = Date.now() + 60000;
                }
                throw error;
            })
            .finally(() => clearTimeout(timer));
    }

    // ---------- which visits ----------
    function kindOf(visit) {
        try { if (typeof isAdminBoardingService === 'function' && isAdminBoardingService(visit)) return null; } catch { /* ignore */ }
        const text = lower(`${visit?.service_type || ''} ${visit?.service_name || ''}`);
        if (/board/.test(text)) return null;
        if (/meet\s*(&|and)?\s*greet/.test(text)) return 'meet';
        if (/drop/.test(text)) return 'drop';
        if (/pet[\s_-]*sit/.test(text)) return 'sit';
        if (/walk/.test(text)) return 'walk';
        return null;
    }

    function startedHere() {
        try { return new Set((JSON.parse(localStorage.getItem(HERE_KEY) || '[]') || []).map(Number)); } catch { return new Set(); }
    }
    function rememberHere(visitId) {
        const list = startedHere();
        list.add(Number(visitId));
        // only visits still going are kept
        const going = [...list].filter(id => { const v = findVisit(id); return !v || (v.checked_in_at && !isDone(v) && !isCancelled(v)) || id === Number(visitId); });
        try { localStorage.setItem(HERE_KEY, JSON.stringify(going.slice(-20))); } catch { /* ignore */ }
    }

    // Yours: not given to anyone (the owner's), given to you, or checked in on this phone.
    function isMine(visit, here) {
        const id = me();
        if (!id) return false;
        if (here.has(Number(visit.id))) return true;
        if (visit.assigned_to) return visit.assigned_to === id;
        return !isEmployee();
    }

    function minutesOfWindow(text) {
        const parts = String(text || '').toUpperCase().split(/\s*[-–]\s*/);
        if (parts.length !== 2) return 0;
        const read = part => {
            const m = part.match(/(\d{1,2})(?::(\d{2}))?\s*(AM|PM)?/);
            if (!m) return null;
            let h = Number(m[1]) % 12;
            if (m[3] === 'PM') h += 12;
            return h * 60 + Number(m[2] || 0);
        };
        const a = read(parts[0]), b = read(parts[1]);
        return a === null || b === null || b <= a ? 0 : b - a;
    }

    function bookedMinutes(visit, kind) {
        if (kind === 'meet') return 15;
        const text = lower([visit.service_name, visit.service_type, visit.service_option, visit.service_duration]
            .filter(value => value !== null && value !== undefined && value !== '').join(' ')).replace(/_/g, ' ');
        let m = text.match(/(\d+(?:\.\d+)?)\s*(?:hours?|hrs?|h)\b/);
        if (m) return Math.round(parseFloat(m[1]) * 60);
        m = text.match(/(\d+)\s*(?:minutes?|mins?|m)\b/);
        if (m) return Number(m[1]);
        m = text.match(/\b(15|20|30|45|60|90|120)\b/);
        if (m) return Number(m[1]);
        if (kind === 'sit') return minutesOfWindow(visit.time_window) || 240;
        return 30;
    }

    function petsOf(visit) {
        try { return typeof getAdminPetsForVisit === 'function' ? getAdminPetsForVisit(visit).filter(Boolean) : []; } catch { return []; }
    }
    function petNames(pets) {
        const names = pets.map(p => String(p?.name || '').trim()).filter(Boolean);
        if (names.length < 2) return names[0] || '';
        return `${names.slice(0, -1).join(', ')} & ${names[names.length - 1]}`;
    }

    function walkOf(visit) {
        if (typeof getVisitWalk !== 'function') return null;
        try { return getVisitWalk(visit.id); } catch { return null; }
    }
    function walkFinishing(walk) {
        try { return typeof loadPendingWalkFinish === 'function' && Boolean(loadPendingWalkFinish(walk.id)); } catch { return false; }
    }
    function walkMeters(walk) {
        const tracker = typeof activeWalkGpsTracker !== 'undefined' ? activeWalkGpsTracker : null;
        const live = tracker && Number(tracker.walkId) === Number(walk.id) ? Number(tracker.distanceMeters) : NaN;
        const saved = Number(walk.distance_meters);
        return Math.max(Number.isFinite(live) ? live : 0, Number.isFinite(saved) ? saved : 0);
    }

    const link = (visitId, step) => `${SCHEME}://visit/${Number(visitId)}${step ? `/${step}` : ''}`;

    // Pet photos for the iPhone card (the phone shrinks them to fit Apple's size limit).
    const photoCache = new Map();          // photo_path -> signed link
    const photoAsked = new Set();
    function photoFor(pet) {
        const path = pet?.photo_path;
        if (!path) return null;
        if (photoCache.has(path)) return { key: path, url: photoCache.get(path) };
        if (!photoAsked.has(path) && typeof getAdminPetDisplayUrl === 'function') {
            photoAsked.add(path);
            Promise.resolve(getAdminPetDisplayUrl(pet)).then(url => {
                if (url && !/default-pet-avatar/.test(url)) { photoCache.set(path, url); schedule(); }
            }).catch(() => photoAsked.delete(path));
        }
        return null;
    }

    function cardFor(visit) {
        const kind = kindOf(visit);
        if (!kind) return null;
        const checkedInAt = ms(visit.checked_in_at);
        if (!checkedInAt) return null;
        const pets = petsOf(visit);
        const shown = pets.length > 3 ? pets.slice(0, 2) : pets.slice(0, 3);
        const card = {
            visitId: Number(visit.id),
            kind,
            title: TITLES[kind],
            pets: petNames(pets),
            petCount: pets.length,
            morePets: Math.max(0, pets.length - shown.length),
            photos: platform === 'ios' ? shown.map(pet => photoFor(pet) || { key: '', url: '' }) : [],
            checkedInAt,
            bookedMinutes: bookedMinutes(visit, kind),
            walking: false,
            walkDone: false,
            walkId: 0,
            walkStartedAt: 0,
            walkMeters: 0,
            openUrl: link(visit.id),
            buttons: []
        };
        if (kind === 'walk') {
            const walk = walkOf(visit);
            const live = walk && walk.status === 'in_progress' && !walkFinishing(walk);
            const done = walk && !live && (walk.status === 'completed' || walkFinishing(walk) || Boolean(walk.ended_at));
            if (walk) {
                card.walkId = Number(walk.id) || 0;
                card.walkStartedAt = ms(walk.started_at);
                card.walkMeters = Math.round(walkMeters(walk));
            }
            card.walking = Boolean(live);
            card.walkDone = Boolean(done);
            if (live) {
                card.title = 'Walking';
                card.buttons = [{ label: 'End Walk', url: link(visit.id, 'end-walk') }];
            } else if (done) {
                card.buttons = [{ label: 'Finish Visit', url: link(visit.id, 'finish') }];
            } else {
                card.buttons = [{ label: 'Start Walk', url: link(visit.id, 'start-walk') }];
            }
        } else if (kind === 'drop') {
            card.buttons = [{ label: 'Finish Visit', url: link(visit.id, 'finish') }];
        } else if (kind === 'sit') {
            card.buttons = [{ label: 'Send Sit Update', url: link(visit.id, 'sit-update') },
                { label: 'Finish Sit', url: link(visit.id, 'finish') }];
        } else {
            card.buttons = [{ label: 'Finish Meet & Greet', url: link(visit.id, 'finish') }];
        }
        return card;
    }

    function wantedCards() {
        if (!me() || !isStaff()) return [];
        const here = startedHere();
        return visits()
            .filter(v => v.checked_in_at && !isDone(v) && !isCancelled(v) && isMine(v, here))
            .map(cardFor)
            .filter(Boolean)
            .sort((a, b) => b.checkedInAt - a.checkedInAt)
            .slice(0, 3);
    }

    // ---------- keeping the phone's cards matching ----------
    // Until the server has answered once since the app opened, cards are only added or
    // changed, never taken away (a saved copy from earlier could be missing a visit).
    let confirmed = false;
    let lastSent = '';
    let sending = false;
    let again = false;
    let timer = null;

    // Miles go to the phone every ~0.01 mi (16 m), not every step.
    const sentMeters = new Map();
    function signature(cards) {
        return JSON.stringify(cards.map(card => {
            const before = sentMeters.get(card.visitId);
            const meters = before !== undefined && Math.abs(card.walkMeters - before) < 16 ? before : card.walkMeters;
            return { ...card, photos: card.photos.map(p => p.key ? `${p.key}|${p.url ? 1 : 0}` : ''), walkMeters: meters };
        }));
    }

    async function sync(force = false) {
        if (sending) { again = true; return; }
        let cards;
        try { cards = wantedCards(); } catch (error) { console.warn('Visit card:', error); return; }
        const endOthers = confirmed;
        const shape = signature(cards);
        const sig = `${endOthers ? 1 : 0}|${me() || ''}|${shape}`;
        if (!force && sig === lastSent) return;
        sending = true;
        try {
            // the cards go twice: as a list (Android) and as text (iPhone reads that, it's the surest)
            const answer = await native('sync', { cards, cardsJson: JSON.stringify(cards), endOthers, userId: me() || '' });
            lastSent = sig;
            JSON.parse(shape).forEach(card => sentMeters.set(card.visitId, card.walkMeters));
            report(cards, answer);
        } catch (error) {
            if (!/unavailable|timeout/i.test(String(error?.message || ''))) console.warn('Visit card:', error);
            if (cards.length && !document.hidden) tell('The visit card couldn\u2019t reach the phone part of the app. Send Claude a screenshot of this.');
        } finally {
            sending = false;
            if (again) { again = false; schedule(); }
        }
    }

    // If a card should be showing and the phone says why it isn't, say so once (send Claude a screenshot).
    const told = new Set();
    function tell(text, type = 'error') {
        if (told.has(text)) return;
        told.add(text);
        try { window.pisNotice?.(text, type, { duration: 8000 }); } catch { /* ignore */ }
    }
    function report(cards, answer) {
        window.PisVisitCard && (window.PisVisitCard.last = answer);
        if (platform !== 'ios' || !cards.length || !answer || typeof answer !== 'object' || !('count' in answer)) return;
        if (answer.read === false || Number(answer.count) === 0) {
            tell('The visit card couldn\u2019t be read by the phone part of the app. Send Claude a screenshot of this.');
            return;
        }
        if (answer.enabled === false) {
            tell('The visit card is off: turn on Live Activities in Settings > Paws in Stride.', 'info');
            return;
        }
        (Array.isArray(answer.results) ? answer.results : []).forEach(line => {
            const text = String(line);
            if (/error|needs iOS/i.test(text)) tell(`The visit card didn\u2019t start (${text}). Send Claude a screenshot of this.`);
        });
    }

    function schedule(delay = 60) {
        clearTimeout(timer);
        timer = setTimeout(() => { void sync(); }, delay);
    }

    // After these, the card changes right away (plus the 2-second check for everything else,
    // like a visit changed on another phone or the server's answer).
    function wrap(name, after, before) {
        const original = window[name];
        if (typeof original !== 'function' || original.pisVisitCard) return;
        const wrapped = async function (...args) {
            try { before?.(...args); } catch { /* ignore */ }
            try {
                return await original.apply(this, args);
            } finally {
                try { after?.(...args); } catch { /* ignore */ }
                schedule(30);
            }
        };
        wrapped.pisVisitCard = true;
        window[name] = wrapped;
    }
    wrap('checkInVisit', visitId => { const v = findVisit(visitId); if (v?.checked_in_at) rememberHere(visitId); });
    // iPhone: the walk's first GPS can reach the phone before this file does, so it's told first
    // which visit the walk is for (its miles then go on that visit's card, not on a separate walk card).
    wrap('startVisitWalk', null, visitId => { void native('expectWalk', { visitId: Number(visitId) }).catch(() => {}); });
    ['undoVisitCheckIn', 'finishVisitWalk', 'finishVisit', 'reopenVisit', 'refreshAdminFocusDays'].forEach(name => wrap(name));

    const loader = window.loadAdminDashboard;
    if (typeof loader === 'function' && !loader.pisVisitCard) {
        const wrappedLoader = async function (...args) {
            try {
                return await loader.apply(this, args);
            } finally {
                if (me() && navigator.onLine !== false && visits().length) confirmed = true;
                schedule(30);
            }
        };
        wrappedLoader.pisVisitCard = true;
        window.loadAdminDashboard = wrappedLoader;
    }

    // Logged out: no cards on this phone.
    try {
        if (typeof supabaseClient !== 'undefined') supabaseClient?.auth?.onAuthStateChange?.(event => {
            if (event === 'SIGNED_OUT') {
                lastSent = '';
                void native('sync', { cards: [], endOthers: true, userId: '' }).catch(() => {});
            }
        });
    } catch { /* ignore */ }

    // ---------- the card's buttons ----------
    const STEP_BUTTON = {
        'start-walk': id => `button[data-visit-action="start-walk"][data-visit-id="${id}"]`,
        'end-walk': id => `button[data-visit-action="finish-walk"][data-visit-id="${id}"]`,
        finish: id => `button[data-visit-action="finish"][data-visit-id="${id}"]`,
        'sit-update': id => `button.pis-sit-update-button[data-sit-update-visit="${id}"]`
    };

    function readLink(url) {
        const m = new RegExp(`^${SCHEME}://visit/(\\d+)(?:/([a-z-]+))?`, 'i').exec(String(url || ''));
        return m ? { id: Number(m[1]), step: lower(m[2] || 'open') } : null;
    }

    const wait = msLong => new Promise(resolve => setTimeout(resolve, msLong));
    async function waitFor(test, longest) {
        const until = Date.now() + longest;
        while (Date.now() < until) {
            try { if (test()) return true; } catch { /* keep waiting */ }
            await wait(150);
        }
        return false;
    }

    let opening = null;
    async function openFromCard(url) {
        const target = readLink(url);
        if (!target) return;
        opening = target;
        // the app may still be starting: wait for the schedule to know the visit
        const ready = await waitFor(() => me() && typeof window.pisOpenVisit === 'function' &&
            document.getElementById('admin-content')?.style.display !== 'none' && findVisit(target.id), 20000);
        if (opening !== target) return;           // a newer tap took over
        if (!ready) { (window.pisNotice || console.warn)('Couldn’t find that visit. Pull down to refresh the schedule.'); return; }

        // a question left open from before closes first
        const question = document.getElementById('admin-visit-action-confirm');
        if (question?.open) question.close('cancelled');

        const visit = findVisit(target.id);
        const day = String(visit.visit_date || '').slice(0, 10);
        try {
            if (day && typeof parseLocalDate === 'function') {
                const shown = parseLocalDate(day);
                selectedAdminDate = day;
                adminCalendarYear = shown.getFullYear();
                adminCalendarMonth = shown.getMonth();
            }
            if (typeof showAdminAppScreen === 'function') showAdminAppScreen('schedule');
        } catch (error) { console.warn('Visit card: schedule', error); }

        let open = false;
        await waitFor(() => (open = Boolean(window.pisOpenVisit(target.id))), 2500);
        if (!open || target.step === 'open' || !STEP_BUTTON[target.step]) return;

        const selector = STEP_BUTTON[target.step](target.id);
        let button = null;
        await waitFor(() => {
            button = document.querySelector(`.vfm:not([hidden]) ${selector}`) || document.querySelector(selector);
            return button && !button.disabled && button.isConnected;
        }, 3000);
        if (opening === target && button && !button.disabled) button.click();
    }

    let taking = false;
    async function takeLink() {
        if (taking) return;
        taking = true;
        try {
            const answer = await native('takeLink');
            if (answer?.url) void openFromCard(answer.url);
        } catch { /* no card part on this phone yet */ } finally { taking = false; }
    }

    // ---------- start ----------
    setInterval(() => { void sync(); if (!document.hidden) void takeLink(); }, 2000);
    document.addEventListener('visibilitychange', () => {
        if (document.hidden) return;
        void takeLink();
        setTimeout(() => void takeLink(), 700);
        schedule(30);
    });
    setTimeout(() => { void takeLink(); schedule(30); }, 300);

    window.PisVisitCard = { sync: () => sync(true), cards: wantedCards, open: openFromCard, readLink };
})();
