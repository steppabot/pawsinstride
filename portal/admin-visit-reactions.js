/* Paws in Stride: reactions and notes from clients (owner and team app). Load on admin.html after admin-refer-vaccines.js.
   - Home: at the bottom (after Financial Snapshot), "From Clients" with the newest reactions and notes from the
     last two weeks. New ones have a dot. It only shows when there is something.
   - A finished visit: its row in the schedule shows the reaction (and "New"), and its card in the visit popup
     has one line with the client's reaction and notes.
   - Tapping either opens the visit's reaction and notes, with Reply. Opening it marks it seen (for you only).
   - A new reaction or note that comes in while the app is open shows for a moment at the top.
   The owner sees every visit; a team member sees the visits they did. The data comes from the database
   (10-paws-visit-reactions.sql); until that has been run, none of this shows. */
(() => {
    'use strict';
    if (window.PisVisitReactAdmin) return;

    // what the client did: "Maya loved Bella and Scout's walk"
    const REACT = {
        love: { emoji: '❤️', label: 'Love', line: (c, thing) => `${c} loved ${thing}` },
        cute: { emoji: '😍', label: 'So Cute', line: (c, thing, pets) => `${c} said ${pets.length ? andList(pets) : 'it'} ${pets.length > 1 ? 'were' : 'was'} so cute` },
        funny: { emoji: '😂', label: 'Funny', line: (c, thing) => `${c} found ${thing} funny` },
        high_five: { emoji: '🙌🏻', label: 'High Five', line: (c, thing) => `${c} sent a high five for ${thing}` },
        thanks: { emoji: '🙏', label: 'Thanks', line: (c, thing) => `${c} said thanks for ${thing}` }
    };
    const ico = (key, size) => (typeof window.pisReactIcon === 'function' && REACT[key] ? window.pisReactIcon(key, size) : `<span aria-hidden="true">${REACT[key]?.emoji || '💬'}</span>`);
    const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
    const isMissing = e => ['PGRST202', 'PGRST205', '42883', '42P01'].includes(String(e?.code || '')) ||
        /could not find the function|does not exist|schema cache/i.test(String(e?.message || ''));
    const db = () => (typeof supabaseClient !== 'undefined' ? supabaseClient : null);
    const uid = () => (typeof currentUser !== 'undefined' && currentUser?.id) || null;
    const ms = v => { const t = Date.parse(v || ''); return Number.isFinite(t) ? t : 0; };
    const TZ = 'America/Chicago';
    const when = value => {
        const d = new Date(value);
        if (Number.isNaN(d.getTime())) return '';
        const day = x => x.toLocaleDateString('en-US', { timeZone: TZ });
        const time = d.toLocaleTimeString('en-US', { timeZone: TZ, hour: 'numeric', minute: '2-digit' });
        if (day(d) === day(new Date())) return time;
        if (day(d) === day(new Date(Date.now() - 86400000))) return `Yesterday, ${time}`;
        return `${d.toLocaleDateString('en-US', { timeZone: TZ, month: 'short', day: 'numeric' })}, ${time}`;
    };
    const shortWhen = value => {
        const d = new Date(value);
        if (Number.isNaN(d.getTime())) return '';
        const day = x => x.toLocaleDateString('en-US', { timeZone: TZ });
        if (day(d) === day(new Date())) return d.toLocaleTimeString('en-US', { timeZone: TZ, hour: 'numeric', minute: '2-digit' });
        if (day(d) === day(new Date(Date.now() - 86400000))) return 'Yesterday';
        return d.toLocaleDateString('en-US', { timeZone: TZ, month: 'short', day: 'numeric' });
    };
    const visitDay = date => {
        const d = new Date(`${date}T12:00:00`);
        return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
    };
    const kindOf = item => {
        const t = `${item?.service_type || ''} ${item?.service_name || ''}`.toLowerCase();
        if (/board/.test(t)) return 'board';
        if (/drop/.test(t)) return 'drop';
        if (/pet[\s_-]*sit/.test(t)) return 'sit';
        if (/walk/.test(t)) return 'walk';
        return 'visit';
    };
    const NOUN = { walk: 'walk', drop: 'visit', sit: 'sit', board: 'stay', visit: 'visit' };
    const SERVICE = { walk: 'Dog Walking', drop: 'Drop-In Visit', sit: 'Pet Sitting', board: 'Boarding', visit: 'Visit' };
    const andList = names => names.length <= 1 ? (names[0] || '') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
    const firstName = full => String(full || '').trim().split(/\s+/)[0] || 'Your client';
    const initials = full => String(full || '').trim().split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0].toUpperCase()).join('') || '?';
    const friendly = e => {
        const m = String(e?.message || '');
        if (!navigator.onLine) return "You're offline. Try again when you're back online.";
        if (/^(Write a note first|A note can be up to|Notes can be left once|This visit has a lot of notes|This visit could not be found|Sign in first)/.test(m)) return m;
        return "That didn't send. Please try again.";
    };

    // what the client did, in a few words
    function headline(item) {
        const client = firstName(item.client_name);
        const pets = Array.isArray(item.pets) ? item.pets.filter(Boolean) : [];
        const noun = NOUN[kindOf(item)];
        const thing = pets.length ? `${andList(pets)}'s ${noun}` : `the ${noun}`;
        const r = REACT[item.reaction];
        return r ? r.line(client, thing, pets) : `${client} left a note on ${thing}`;
    }
    const clientNotes = item => (item.notes || []).filter(n => n.from === 'client');
    const lastClientNote = item => clientNotes(item).slice(-1)[0] || null;

    // ================= DATA =================
    let items = [];             // pis_vr_inbox(): newest first
    let itemsUser = null;
    let status = 'idle';        // idle | ready | failed | off
    let loading = null;
    let loadedAt = 0;
    let firstDone = false;
    const seenHere = new Map(); // visit id -> when it was opened on this phone (before the database answers)
    const KEY = () => `pis-vra-inbox:${uid()}`;

    function userCheck() {
        const me = uid();
        if (me === itemsUser) return;
        itemsUser = me;
        items = [];
        status = 'idle';
        loadedAt = 0;
        firstDone = false;
        if (!me) return;
        try {
            const kept = JSON.parse(localStorage.getItem(KEY()) || 'null');
            if (Array.isArray(kept?.items)) { items = kept.items; status = 'ready'; }
        } catch (e) { /* start fresh */ }
    }
    function keep() {
        try { localStorage.setItem(KEY(), JSON.stringify({ at: Date.now(), items })); } catch (e) { /* still works */ }
    }
    const clientAt = item => ms(item.client_at);
    const isNew = item => {
        const at = clientAt(item);
        if (!at) return false;
        const seen = Math.max(ms(item.seen_at), seenHere.get(Number(item.visit_id)) || 0);
        return at > seen + 500;
    };
    const fromClients = () => items.filter(i => clientAt(i) && Date.now() - clientAt(i) < 14 * 86400000)
        .sort((a, b) => clientAt(b) - clientAt(a));
    const itemFor = id => items.find(i => Number(i.visit_id) === Number(id)) || null;

    async function load(force = false) {
        userCheck();
        if (!db() || !uid() || status === 'off') return;
        if (loading) return loading;
        if (!force && status === 'ready' && loadedAt && Date.now() - loadedAt < 45000) return;
        const me = uid();
        loading = (async () => {
            try {
                const { data, error } = await db().rpc('pis_vr_inbox', { p_days: 30 });
                if (error) throw error;
                if (uid() !== me) return;
                const before = new Map(items.map(i => [Number(i.visit_id), clientAt(i)]));
                items = Array.isArray(data) ? data : [];
                status = 'ready';
                loadedAt = Date.now();
                keep();
                // something new came in while the app was open: say so for a moment
                if (firstDone) {
                    const fresh = items.filter(i => isNew(i) && clientAt(i) > (before.get(Number(i.visit_id)) || 0) && Date.now() - clientAt(i) < 3600000);
                    if (fresh.length && !sheet) toast(fresh[0]);
                }
                firstDone = true;
            } catch (error) {
                if (isMissing(error) || error?.code === '42501') {
                    status = 'off';
                    items = [];
                    try { localStorage.removeItem(KEY()); } catch (e) { /* ignore */ }
                } else {
                    if (status !== 'ready') status = 'failed';
                    console.warn('Visit reactions:', error?.message || error);
                }
            } finally {
                loading = null;
                draw();
                if (sheet) paintSheet();
            }
        })();
        return loading;
    }

    async function markSeen(id) {
        seenHere.set(Number(id), Date.now());
        draw();
        try {
            const { data, error } = await db().rpc('pis_vr_seen', { p_visit_id: Number(id) });
            if (error) throw error;
            const item = itemFor(id);
            if (item && data) { item.seen_at = data; keep(); }
        } catch (error) { if (!isMissing(error)) console.warn('Visit reactions (seen):', error?.message || error); }
    }

    // ================= HOME CARD =================
    let showAll = false;
    function homeHtml(list) {
        const shown = showAll ? list : list.slice(0, 4);
        const rows = shown.map(item => {
            const r = REACT[item.reaction];
            const note = lastClientNote(item);
            const sub = note ? `“${note.body}”` : `${SERVICE[kindOf(item)]} · ${visitDay(item.visit_date)}`;
            return `<button type="button" class="pis-vra-row${isNew(item) ? ' is-new' : ''}" data-pis-vra-open="${Number(item.visit_id)}">
                <span class="pis-vra-emoji" aria-hidden="true">${r ? ico(item.reaction, 26) : '💬'}</span>
                <span class="pis-vra-words"><strong>${esc(headline(item))}</strong><small>${esc(sub)}</small></span>
                <span class="pis-vra-when">${esc(shortWhen(item.client_at))}${isNew(item) ? '<i class="pis-vra-dot" aria-label="New"></i>' : ''}</span>
            </button>`;
        }).join('');
        const more = list.length > 4 ? `<button type="button" class="pis-vra-more" data-pis-vra-more>${showAll ? 'Show Less' : `Show All ${list.length}`}</button>` : '';
        return `<div class="pis-vra-list">${rows}</div>${more}`;
    }
    // At the bottom of Home (after Financial Snapshot), with a section label like Today's Route.
    // Home is for the day's visits and route, so this stays out of the way and only shows when there is something.
    function drawHome() {
        const after = document.getElementById('admin-financial-snapshot');
        let card = document.getElementById('pis-vra-home');
        let label = document.getElementById('pis-vra-label');
        const list = status === 'ready' ? fromClients() : [];
        if (!after || !list.length) { card?.remove(); label?.remove(); return; }
        if (!label) {
            label = document.createElement('div');
            label.className = 'pis-sec-label pis-vra-label';
            label.id = 'pis-vra-label';
            label.innerHTML = '<span>From Clients</span><em></em>';
        }
        if (!card) {
            card = document.createElement('section');
            card.id = 'pis-vra-home';
            card.className = 'pis-vra-home';
            card.setAttribute('aria-label', 'From Clients');
        }
        if (after.nextElementSibling !== label) after.after(label);
        if (label.nextElementSibling !== card) label.after(card);
        const fresh = list.filter(isNew).length;
        const em = label.querySelector('em');
        const note = fresh ? `${fresh} New` : '';
        if (em && em.textContent !== note) em.textContent = note;
        const html = homeHtml(list);
        if (card.dataset.k !== html) { card.innerHTML = html; card.dataset.k = html; card.dataset.w = ''; }
        refit(card);
    }
    // fitted again whenever it shows at a new width (it is drawn while Home is hidden too)
    const sizes = typeof ResizeObserver === 'function' ? new ResizeObserver(list => list.forEach(e => refit(e.target))) : null;
    function refit(el) {
        if (sizes && !el.__pisVraSized) { el.__pisVraSized = true; sizes.observe(el); }
        const w = el.clientWidth;
        if (!w || el.dataset.w === String(w)) return;
        el.dataset.w = String(w);
        fitRows(el);
    }

    // ================= THE LINE ON A FINISHED VISIT'S CARD =================
    function stripHtml(item) {
        const r = REACT[item.reaction];
        const count = clientNotes(item).length;
        const replies = (item.notes || []).length - count;
        const bits = [count ? `${count} Note${count === 1 ? '' : 's'}` : '', replies ? `${replies} Repl${replies === 1 ? 'y' : 'ies'}` : ''].filter(Boolean).join(' · ');
        return `<span class="pis-vra-emoji" aria-hidden="true">${r ? ico(item.reaction, 26) : '💬'}</span>
            <span class="pis-vra-words"><strong>${esc(headline(item))}</strong><small>${esc(bits || 'Tap to reply')}</small></span>
            ${isNew(item) ? '<i class="pis-vra-dot" aria-label="New"></i>' : ''}
            <svg class="pis-vra-chev" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>`;
    }
    const stripEls = new Map();   // `${visit id}:popup|card` -> its line
    function drawStrips() {
        const want = new Set();
        if (status === 'ready') {
            // the visit popup: above the client's card. The full card: under its buttons.
            for (const card of document.querySelectorAll('.admin-service-card[data-schedule-visit-id]')) {
                const id = Number(card.dataset.scheduleVisitId);
                const item = id && itemFor(id);
                if (!item) continue;
                const body = card.closest('.vfm-body');
                const summary = body ? body.querySelector(':scope > .pis-summary') : null;
                const actions = card.querySelector('.admin-completed-visit-actions');
                if (!summary && !actions) continue;
                const key = `${id}:${summary ? 'popup' : 'card'}`;
                let strip = stripEls.get(key);
                if (!strip) {
                    strip = document.createElement('button');
                    strip.type = 'button';
                    strip.className = 'pis-vra-strip';
                    stripEls.set(key, strip);
                }
                if (summary ? summary.previousElementSibling !== strip : actions.nextElementSibling !== strip) {
                    if (summary) summary.before(strip); else actions.after(strip);
                }
                strip.dataset.pisVraOpen = String(id);
                const html = stripHtml(item);
                if (strip.dataset.k !== html) { strip.innerHTML = html; strip.dataset.k = html; strip.dataset.w = ''; }
                refit(strip);
                strip.classList.toggle('is-new', isNew(item));
                want.add(strip);
            }
        }
        for (const strip of document.querySelectorAll('.pis-vra-strip')) if (!want.has(strip)) strip.remove();
        // the schedule's one-line rows: the reaction next to "Completed"
        const badges = new Set();
        if (status === 'ready') {
            for (const row of document.querySelectorAll('[data-schedule-visit-id] .pis-row-meta')) {
                const id = Number(row.closest('[data-schedule-visit-id]').dataset.scheduleVisitId);
                const item = id && itemFor(id);
                let badge = row.querySelector('.pis-vra-badge');
                if (!item) { badge?.remove(); continue; }
                if (!badge) { badge = document.createElement('span'); row.appendChild(badge); }
                const r = REACT[item.reaction];
                const fresh = isNew(item);
                const html = `${r ? ico(item.reaction, 15) : '<span aria-hidden="true">💬</span>'}${fresh ? ' New' : ''}`;
                if (badge.dataset.k !== html) { badge.innerHTML = html; badge.dataset.k = html; }
                badge.className = `pis-badge pis-vra-badge${fresh ? ' is-new' : ''}`;
                badge.setAttribute('aria-label', fresh ? `New from ${firstName(item.client_name)}` : `From ${firstName(item.client_name)}`);
                badges.add(badge);
            }
        }
        for (const badge of document.querySelectorAll('.pis-vra-badge')) if (!badges.has(badge)) badge.remove();
    }

    // shrink first, wrap last
    function shrink(el, from, to) {
        if (!el || !el.clientWidth) return;
        el.style.fontSize = '';
        el.style.whiteSpace = '';
        let px = from;
        while (el.scrollWidth > el.clientWidth + 0.5 && px > to) { px -= 0.5; el.style.fontSize = `${px}px`; }
        if (el.scrollWidth > el.clientWidth + 0.5) el.style.whiteSpace = 'normal';
    }
    function fitRows(root) {
        root.querySelectorAll('.pis-vra-words strong').forEach(el => shrink(el, 15.5, 13));
    }

    let drawing = false;
    function draw() {
        if (drawing) return;
        drawing = true;
        try { userCheck(); drawHome(); drawStrips(); } finally { drawing = false; }
    }

    // ================= THE SHEET: reaction, notes, Reply =================
    let sheet = null;           // { id, shade }
    let swallowPop = 0;
    let sending = false;
    function bubble(n, item) {
        const mine = n.from === 'staff';
        const who = mine ? (n.mine ? 'You' : (n.name || 'Paws in Stride')) : firstName(item.client_name);
        const stamp = n.sending ? 'Sending…' : when(n.at);
        return `<div class="pis-vra-note ${mine ? 'is-us' : 'is-client'}${n.sending ? ' is-sending' : ''}"><div class="pis-vra-bubble">${esc(n.body)}</div>
            <span class="pis-vra-meta">${esc(who)}${stamp ? ` · ${esc(stamp)}` : ''}</span></div>`;
    }
    function sheetParts(item) {
        const r = REACT[item.reaction];
        const notes = item.notes || [];
        const client = firstName(item.client_name);
        const pets = (item.pets || []).filter(Boolean);
        const title = pets.length ? andList(pets) : (item.client_name || 'Client');
        const under = [SERVICE[kindOf(item)], visitDay(item.visit_date), item.walker].filter(Boolean).join(' · ');
        const clientCount = clientNotes(item).length;
        const sub = r ? (clientCount ? `and left ${clientCount === 1 ? 'a note' : `${clientCount} notes`} · ${shortWhen(item.client_at)}` : shortWhen(item.reaction_at || item.client_at))
            : shortWhen(item.client_at);
        return {
            head: `<div class="pis-vra-sheetwords"><h3 id="pis-vra-title">${esc(title)}</h3><p>${esc(under)}</p></div>`,
            banner: `<div class="pis-vra-banner" role="status"><span class="pis-vra-bannerjoy" aria-hidden="true">${r ? ico(item.reaction, 32) : '💬'}</span>
                <div><strong>${esc(headline(item))}</strong><small>${esc(sub)}</small></div></div>`,
            from: `<div class="pis-vra-fromhead"><span class="pis-vra-face" aria-hidden="true">${esc(initials(item.client_name))}</span>
                <div class="pis-vra-fromwords"><strong>From ${esc(item.client_name || client)}</strong><small>${esc(r && notes.length ? 'Reacted and left a note' : r ? 'Reacted' : 'Left a note')}</small></div>
                ${r ? `<span class="pis-vra-pill" title="${esc(r.label)}">${ico(item.reaction, 22)}${esc(r.label)}</span>` : ''}</div>`,
            thread: notes.length ? notes.map(n => bubble(n, item)).join('') : `<p class="pis-vra-none">No notes yet. Say thanks back if you like.</p>`
        };
    }
    function paintSheet() {
        if (!sheet) return;
        const item = itemFor(sheet.id) || sheet.item;
        if (!item) return;
        sheet.item = item;
        const parts = sheetParts(item);
        const s = sheet.shade;
        for (const [sel, html] of [['.pis-vra-sheethead-words', parts.head], ['.pis-vra-bannerslot', parts.banner], ['.pis-vra-fromslot', parts.from], ['.pis-vra-thread', parts.thread]]) {
            const el = s.querySelector(sel);
            if (el && el.dataset.k !== html) {
                const atEnd = sel === '.pis-vra-thread';
                el.innerHTML = html; el.dataset.k = html;
                if (atEnd) { const body = s.querySelector('.pis-vra-sheetbody'); if (body) body.scrollTop = body.scrollHeight; }
            }
        }
        const label = s.querySelector('.pis-vra-replylabel');
        const text = `Reply to ${firstName(item.client_name)}`;
        if (label && label.textContent !== text) label.textContent = text;
        const box = s.querySelector('.pis-vra-reply');
        if (box && box.placeholder !== text) box.placeholder = text;
        s.querySelectorAll('.pis-vra-sheetwords h3').forEach(el => shrink(el, 20, 16));
        s.querySelectorAll('.pis-vra-banner strong').forEach(el => shrink(el, 15.5, 13));
    }
    function open(id) {
        const item = itemFor(id);
        if (!item) return;
        if (sheet) close(false);
        document.querySelector('.pis-vra-toast')?.remove();     // the pop-up would sit over the sheet's top
        const shade = document.createElement('div');
        shade.className = 'pis-vra-shade';
        shade.innerHTML = `<div class="pis-vra-sheet" role="dialog" aria-modal="true" aria-labelledby="pis-vra-title" tabindex="-1">
                <div class="pis-vra-grab" aria-hidden="true"></div>
                <div class="pis-vra-sheethead"><div class="pis-vra-sheethead-words"></div>
                    <button type="button" class="pis-vra-x" data-pis-vra-close aria-label="Close"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/></svg></button></div>
                <div class="pis-vra-sheetbody">
                    <div class="pis-vra-bannerslot"></div>
                    <section class="pis-vra-from"><div class="pis-vra-fromslot"></div><div class="pis-vra-thread"></div></section>
                </div>
                <div class="pis-vra-sheetfoot">
                    <label class="pis-vra-replylabel" for="pis-vra-reply"></label>
                    <textarea id="pis-vra-reply" class="pis-vra-reply" rows="1" maxlength="1000" autocomplete="off"></textarea>
                    <button type="button" class="pis-vra-send" data-pis-vra-send>Send</button>
                    <p class="pis-vra-msg" role="status" aria-live="polite"></p>
                </div>
            </div>`;
        document.body.appendChild(shade);
        document.body.classList.add('pis-vra-open');
        sheet = { id: Number(id), shade, item };
        paintSheet();
        try { history.pushState({ pisVra: 1 }, ''); sheet.pushed = true; } catch (e) { /* ignore */ }
        shade.querySelector('.pis-vra-sheet').focus({ preventScroll: true });
        void markSeen(id);
        void load(true);
    }
    function close(fromHistory) {
        if (!sheet) return;
        const was = sheet;
        sheet = null;
        was.shade.remove();
        document.body.classList.remove('pis-vra-open');
        if (was.pushed && !fromHistory) { swallowPop++; try { history.back(); } catch (e) { swallowPop--; } }
        draw();
    }
    window.addEventListener('popstate', e => {
        if (swallowPop) { swallowPop--; e.stopImmediatePropagation(); return; }
        if (!sheet) return;
        e.stopImmediatePropagation();
        close(true);
    });
    window.addEventListener('keydown', e => {
        if (e.key === 'Escape' && sheet) { e.preventDefault(); e.stopPropagation(); close(false); }
    }, true);

    function say(text, ok = false) {
        const el = sheet?.shade.querySelector('.pis-vra-msg');
        if (!el) return;
        el.textContent = text || '';
        el.classList.toggle('is-ok', ok);
    }
    async function reply() {
        if (!sheet || sending) return;
        const s = sheet;
        const box = s.shade.querySelector('.pis-vra-reply');
        const text = box.value.trim();
        if (!text) { say('Write a reply first.'); box.focus(); return; }
        if (!navigator.onLine) { say("You're offline. Try again when you're back online."); return; }
        const item = itemFor(s.id) || s.item;
        const temp = { id: `sending-${Date.now()}`, from: 'staff', name: null, body: text, at: new Date().toISOString(), mine: true, sending: true };
        item.notes = [...(item.notes || []), temp];
        box.value = '';
        box.style.height = '';
        sending = true;
        s.shade.querySelector('[data-pis-vra-send]').disabled = true;
        say('');
        paintSheet();
        try {
            const { data, error } = await db().rpc('pis_vr_note', { p_visit_id: s.id, p_body: text });
            if (error) throw error;
            item.notes = item.notes.filter(n => n !== temp && n.id !== data?.id);
            if (data) item.notes.push({ id: data.id, from: 'staff', name: data.name, body: data.body, at: data.at, mine: true });
            item.seen_at = new Date().toISOString();
            keep();
            say(`Sent ✓ ${firstName(item.client_name)} gets a notification.`, true);
            setTimeout(() => { if (sheet === s) say(''); }, 3200);
        } catch (error) {
            item.notes = item.notes.filter(n => n !== temp);
            if (!box.value.trim()) box.value = text;
            say(friendly(error));
        } finally {
            sending = false;
            const btn = s.shade.querySelector('[data-pis-vra-send]');
            if (btn) btn.disabled = false;
            if (sheet === s) paintSheet();
            draw();
        }
    }

    // ================= A MOMENT AT THE TOP =================
    function toast(item) {
        document.querySelector('.pis-vra-toast')?.remove();
        const r = REACT[item.reaction];
        const el = document.createElement('button');
        el.type = 'button';
        el.className = 'pis-vra-toast';
        el.dataset.pisVraOpen = String(item.visit_id);
        el.innerHTML = `<span class="pis-vra-emoji" aria-hidden="true">${r ? ico(item.reaction, 26) : '💬'}</span><span class="pis-vra-words"><strong>${esc(headline(item))}</strong><small>Tap to see it</small></span>`;
        el.setAttribute('role', 'status');
        document.body.appendChild(el);
        shrink(el.querySelector('strong'), 15.5, 12.5);
        try { window.PisHaptics?.notify?.('success'); } catch (e) { /* a nice extra */ }
        setTimeout(() => el.classList.add('is-out'), 5200);
        setTimeout(() => el.remove(), 5600);
    }

    // ================= LIVE =================
    let live = null;
    let soon = null;
    function listen() {
        const me = uid();
        if (!me || !db()?.channel || status === 'off' || live?.user === me) return;
        const again = () => { clearTimeout(soon); soon = setTimeout(() => void load(true), 700); };
        try {
            if (live?.channel) db().removeChannel?.(live.channel);
            const channel = db().channel(`pis-vra-${me}`)
                .on('postgres_changes', { event: '*', schema: 'public', table: 'visit_notes' }, again)
                .on('postgres_changes', { event: '*', schema: 'public', table: 'visit_reactions' }, again)
                .subscribe();
            live = { user: me, channel };
        } catch (error) { live = { user: me, channel: null }; }
    }

    const CSS = `
    .pis-vra-home { box-sizing: border-box; margin: 0 0 16px; padding: 12px; border: 1px solid #DCE6EF; border-radius: 20px; background: #fff; box-shadow: 0 6px 18px rgba(20,48,79,.07); color: #14304F; }
    .pis-vra-label em { color: #B65A0B !important; font-weight: 800 !important; }
    .pis-vra-list { display: flex; flex-direction: column; gap: 8px; }
    .pis-vra-row, .pis-vra-strip, .pis-vra-toast { all: unset; box-sizing: border-box; width: 100%; display: flex; align-items: center; gap: 11px; padding: 10px 12px; border-radius: 14px; background: #F5F8FB; border: 1px solid #E8EEF4; cursor: pointer; -webkit-tap-highlight-color: transparent; color: #14304F; text-align: left; }
    .pis-vra-row.is-new, .pis-vra-strip.is-new { background: #FFF8EF; border-color: #F6DFC4; }
    .pis-vra-row:focus-visible, .pis-vra-strip:focus-visible, .pis-vra-more:focus-visible, .pis-vra-send:focus-visible, .pis-vra-x:focus-visible, .pis-vra-toast:focus-visible { outline: 3px solid rgba(35,107,193,.4); outline-offset: 2px; }
    .pis-vra-emoji { flex: none; width: 40px; height: 40px; border-radius: 12px; background: #fff; border: 1px solid #E3EAF1; display: flex; align-items: center; justify-content: center; font-size: 22px; line-height: 1; font-family: "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif; }
    .pis-vra-words { flex: 1 1 auto; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
    .pis-vra-words strong { font-size: 15.5px; line-height: 1.25; font-weight: 700; white-space: nowrap; }
    .pis-vra-words small { font-size: 13.5px; line-height: 1.3; font-weight: 500; color: #51677F; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
    .pis-vra-when { flex: none; display: flex; flex-direction: column; align-items: flex-end; gap: 6px; font-size: 12.5px; font-weight: 600; color: #51677F; white-space: nowrap; }
    .pis-vra-dot { display: block; width: 10px; height: 10px; border-radius: 50%; background: #F47B20; box-shadow: 0 0 0 3px rgba(244,123,32,.18); flex: none; }
    .pis-vra-more { all: unset; box-sizing: border-box; display: block; width: 100%; margin-top: 10px; padding: 11px; border-radius: 12px; text-align: center; font-size: 15px; font-weight: 700; color: #236BC1; background: #EEF5FD; cursor: pointer; }
    .pis-vra-strip { margin: 10px 0 0; background: #fff; border: 1.5px solid #DCE6EF; }
    .vfm-body .pis-vra-strip { margin: 0 0 12px; }
    .pis-vra-strip .pis-vra-emoji { background: #F5F8FB; }
    .pis-vra-chev { flex: none; color: #8BA0B5; }
    .pis-react-icon { display: block; }
    .pis-badge.pis-vra-badge .pis-react-icon { display: inline-block; vertical-align: -3px; }
    .pis-vra-bannerjoy .pis-react-icon { display: block; }
    .pis-badge.pis-vra-badge { display: inline-flex; align-items: center; gap: 4px; background: #F1F5F9; color: #14304F; white-space: nowrap; }
    .pis-badge.pis-vra-badge span { font-size: 13px; line-height: 1; font-family: "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif; }
    .pis-badge.pis-vra-badge.is-new { background: #FFF1DF; color: #B65A0B; }
    .pis-vra-shade { position: fixed; inset: 0; z-index: 100010; display: flex; align-items: flex-end; justify-content: center; background: rgba(15,35,55,.45); }
    body.pis-vra-open { overflow: hidden; }
    .pis-vra-sheet { box-sizing: border-box; width: 100%; max-width: 560px; height: min(92%, 760px); display: flex; flex-direction: column; background: #fff; color: #14304F; border-radius: 24px 24px 0 0; box-shadow: 0 -10px 30px rgba(19,35,58,.18); outline: none; overflow: hidden; animation: pis-vra-up .22s ease; }
    @keyframes pis-vra-up { from { transform: translateY(28px); opacity: .5; } to { transform: none; opacity: 1; } }
    .pis-vra-grab { width: 40px; height: 5px; margin: 8px auto 0; border-radius: 3px; background: #d5dee8; flex: none; }
    .pis-vra-sheethead { flex: none; display: flex; align-items: center; gap: 10px; padding: 8px 14px 12px 16px; border-bottom: 1px solid #E4EBF3; }
    .pis-vra-sheethead-words { flex: 1 1 auto; min-width: 0; }
    .pis-vra-sheetwords h3 { margin: 0; font-size: 20px; line-height: 1.2; font-weight: 900; white-space: nowrap; }
    .pis-vra-sheetwords p { margin: 2px 0 0; font-size: 13.5px; font-weight: 500; color: #51677F; white-space: nowrap; }
    .pis-vra-x { all: unset; box-sizing: border-box; flex: none; width: 44px; height: 44px; display: flex; align-items: center; justify-content: center; border: 1px solid #DCE6EF; border-radius: 14px; color: #14304F; cursor: pointer; }
    .pis-vra-sheetbody { flex: 1 1 auto; min-height: 0; overflow-y: auto; -webkit-overflow-scrolling: touch; padding: 14px; display: flex; flex-direction: column; gap: 12px; background: #F3F8FB; }
    .pis-vra-banner { display: flex; align-items: center; gap: 12px; padding: 12px 14px; border-radius: 16px; background: #14304F; color: #fff; box-shadow: 0 8px 20px rgba(20,48,79,.22); }
    .pis-vra-bannerjoy { flex: none; font-size: 26px; line-height: 1; font-family: "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif; }
    .pis-vra-banner > div { flex: 1 1 auto; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
    .pis-vra-banner strong { font-size: 15.5px; font-weight: 700; white-space: nowrap; }
    .pis-vra-banner small { font-size: 13.5px; opacity: .85; white-space: nowrap; }
    .pis-vra-from { background: #fff; border: 1px solid #DCE6EF; border-radius: 18px; overflow: hidden; }
    .pis-vra-fromhead { display: flex; align-items: center; gap: 11px; padding: 12px 14px; border-bottom: 1px solid #E8EEF4; }
    .pis-vra-face { flex: none; width: 40px; height: 40px; border-radius: 50%; background: #1863A3; color: #fff; font-size: 15px; font-weight: 700; display: flex; align-items: center; justify-content: center; }
    .pis-vra-fromwords { flex: 1 1 auto; min-width: 0; display: flex; flex-direction: column; gap: 1px; }
    .pis-vra-fromwords strong { font-size: 16.5px; font-weight: 700; white-space: nowrap; }
    .pis-vra-fromwords small { font-size: 13.5px; color: #51677F; white-space: nowrap; }
    .pis-vra-pill { flex: none; display: flex; align-items: center; gap: 6px; height: 36px; padding: 0 11px; border-radius: 12px; background: #EAF3FD; border: 1.5px solid #2F7FD6; color: #1F63B8; font-size: 14px; font-weight: 700; white-space: nowrap; }
    .pis-vra-pill span { font-size: 19px; line-height: 1; font-family: "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif; }
    .pis-vra-thread { padding: 14px; display: flex; flex-direction: column; gap: 10px; }
    .pis-vra-none { margin: 0; font-size: 14.5px; color: #51677F; text-align: center; }
    .pis-vra-note { max-width: 84%; display: flex; flex-direction: column; gap: 4px; }
    .pis-vra-note.is-client { align-self: flex-start; align-items: flex-start; }
    .pis-vra-note.is-us { align-self: flex-end; align-items: flex-end; }
    .pis-vra-bubble { padding: 10px 13px; font-size: 15.5px; line-height: 1.4; white-space: pre-wrap; overflow-wrap: anywhere; }
    .pis-vra-note.is-client .pis-vra-bubble { background: #F1F5F9; color: #14304F; border-radius: 16px 16px 16px 4px; }
    .pis-vra-note.is-us .pis-vra-bubble { background: #236BC1; color: #fff; border-radius: 16px 16px 4px 16px; }
    .pis-vra-note.is-sending .pis-vra-bubble { opacity: .7; }
    .pis-vra-meta { font-size: 12.5px; font-weight: 500; color: #51677F; white-space: nowrap; }
    .pis-vra-sheetfoot { flex: none; display: flex; flex-wrap: wrap; align-items: flex-end; gap: 8px; padding: 10px 14px calc(env(safe-area-inset-bottom, 0px) + 12px); border-top: 1px solid #E4EBF3; background: #fff; }
    .pis-vra-replylabel { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
    .pis-vra-reply { flex: 1 1 0; min-width: 0; box-sizing: border-box; min-height: 48px; max-height: 140px; resize: none; border: 1.5px solid #DCE6EF; border-radius: 14px; background: #F8FAFC; padding: 12px 13px; font: inherit; font-size: 16px; line-height: 1.35; color: #14304F; outline: none; }
    .pis-vra-reply:focus { border-color: #236BC1; background: #fff; }
    .pis-vra-send { all: unset; box-sizing: border-box; flex: none; height: 48px; padding: 0 18px; border-radius: 14px; background: #236BC1; color: #fff; font-size: 16px; font-weight: 700; display: flex; align-items: center; cursor: pointer; }
    .pis-vra-send[disabled] { opacity: .55; cursor: default; }
    .pis-vra-msg { flex: 1 0 100%; margin: 0; font-size: 14px; font-weight: 600; color: #B42318; }
    .pis-vra-msg:empty { display: none; }
    .pis-vra-msg.is-ok { color: #1E7A43; }
    .pis-vra-toast { position: fixed; z-index: 100020; left: 12px; right: 12px; top: calc(env(safe-area-inset-top, 0px) + 10px); width: auto; max-width: 520px; margin: 0 auto; background: #14304F; border: 0; color: #fff; box-shadow: 0 12px 28px rgba(20,48,79,.32); animation: pis-vra-drop .25s ease; transition: opacity .35s ease, transform .35s ease; }
    .pis-vra-toast .pis-vra-emoji { background: rgba(255,255,255,.12); border: 0; }
    .pis-vra-toast .pis-vra-words small { color: rgba(255,255,255,.8); }
    .pis-vra-toast.is-out { opacity: 0; transform: translateY(-12px); }
    @keyframes pis-vra-drop { from { transform: translateY(-16px); opacity: 0; } to { transform: none; opacity: 1; } }
    @media (min-width: 701px) { .pis-vra-shade { align-items: center; padding: 24px; } .pis-vra-sheet { border-radius: 22px; height: min(88vh, 760px); } .pis-vra-grab { display: none; } }
    @media (prefers-reduced-motion: reduce) { .pis-vra-sheet, .pis-vra-toast { animation: none; transition: none; } }`;

    function start() {
        if (!document.getElementById('pis-vra-css')) {
            const style = document.createElement('style');
            style.id = 'pis-vra-css';
            style.textContent = CSS;
            document.head.appendChild(style);
        }
        document.addEventListener('click', event => {
            const openEl = event.target.closest?.('[data-pis-vra-open]');
            if (openEl) {
                event.preventDefault(); event.stopPropagation();
                openEl.classList.contains('pis-vra-toast') && openEl.remove();
                open(Number(openEl.dataset.pisVraOpen));
                return;
            }
            if (event.target.closest?.('[data-pis-vra-more]')) { event.preventDefault(); showAll = !showAll; draw(); return; }
            if (event.target.closest?.('[data-pis-vra-close]')) { event.preventDefault(); close(false); return; }
            if (event.target.closest?.('[data-pis-vra-send]')) { event.preventDefault(); void reply(); return; }
            if (sheet && event.target === sheet.shade) close(false);
        }, true);
        document.addEventListener('input', event => {
            const box = event.target;
            if (!box?.classList?.contains('pis-vra-reply')) return;
            box.style.height = 'auto';
            box.style.height = `${Math.min(140, Math.max(48, box.scrollHeight + 3))}px`;
        }, true);
        let queued = false;
        const run = () => { queued = false; draw(); };
        new MutationObserver(list => {
            if (drawing || queued) return;
            if (list.every(m => m.target.closest?.('#pis-vra-home, #pis-vra-label, .pis-vra-strip, .pis-vra-shade, .pis-vra-toast, .pis-vra-badge'))) return;
            queued = true;
            requestAnimationFrame(run);
        }).observe(document.body, { childList: true, subtree: true });
        document.addEventListener('visibilitychange', () => { if (!document.hidden) void load(); });
        setInterval(() => { if (!document.hidden) void load(); }, 60000);
        window.addEventListener('resize', () => { const home = document.getElementById('pis-vra-home'); if (home) fitRows(home); });
        const wait = setInterval(() => {
            if (!uid()) return;
            clearInterval(wait);
            userCheck();
            draw();
            void load(true);
            listen();
        }, 200);
    }

    window.PisVisitReactAdmin = {
        load, open, close, draw,
        get status() { return status; },
        get items() { return items; }
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
    else start();
})();
