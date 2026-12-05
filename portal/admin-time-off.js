/* Paws in Stride: Time Off (owner only). Load AFTER admin.js and time-off.js.
   - More → Business Tools → Time Off: every day or time off, each with an on/off switch.
   - Add / Edit Time Off: All Day, Time Slots (the booking windows, pick as many as you like) or a
     Custom From / To, Certain Dates or Every Week (until a date or
     until you turn it off), what shows Full (walks and drop-ins, Meet & Greets, sitting,
     boarding), the clients who can still book, and a note only you see. A heads-up says how
     many visits are already booked in that time: they stay on the schedule.
   - Schedule: days off are striped with OFF, the day's list starts with its time off, and
     "+ Time Off" on the day heading adds time off for that day.
   Saved in the time_off table (8-paws-time-off.sql); clients see those times as Full. */
(function () {
    'use strict';
    const T = window.PisTimeOff;
    if (!T || typeof supabaseClient === 'undefined') return;

    const TABLE = 'time_off';
    const ALL = ['walks', 'meet_greet', 'sitting', 'boarding'];
    const NAMES = { walks: 'Walks & Drop-Ins', meet_greet: 'Meet & Greets', sitting: 'Pet Sitting', boarding: 'Boarding' };
    const DAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const DAY_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    // the windows clients book in (portal.js TIME_WINDOWS), in minutes after midnight
    const SLOTS = [[420, 600], [600, 720], [720, 840], [840, 960], [960, 1080], [1080, 1200], [1200, 1320]];
    const slotText = ([a, b]) => T.span(a, b).replace(/:00/g, '');
    // the slots a From / To covers exactly (7:00 AM - 2:00 PM → the first three), else null
    function slotsOf(from, to) {
        const i = SLOTS.findIndex(x => x[0] === from), j = SLOTS.findIndex(x => x[1] === to);
        return i >= 0 && j >= i ? SLOTS.map((x, k) => k).filter(k => k >= i && k <= j) : null;
    }

    let rules = [];
    let state = 'idle';            // idle | loading | ready | missing | error
    let draft = null;              // the sheet's answers
    let busy = false;
    const layers = [];             // open layers, top last: { el, close }
    let swallowPop = 0;

    // the owner account only (admin.js sets PIS_STAFF_ROLE once it knows who signed in)
    const isOwner = () => typeof currentUser !== 'undefined' && Boolean(currentUser?.id) && Boolean(window.PIS_STAFF_ROLE) && window.PIS_STAFF_ROLE !== 'employee';
    const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
    const today = () => T.todayChicago();
    const parse = s => { const [y, m, d] = String(s).split('-').map(Number); return new Date(y, m - 1, d, 12); };
    const fmt = (s, o = { weekday: 'short', month: 'short', day: 'numeric' }) => parse(s).toLocaleDateString('en-US', o);
    const hm = mins => `${String(Math.floor(mins / 60)).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`;
    const isMissing = e => ['PGRST205', '42P01'].includes(String(e?.code || '')) ||
        (/time_off/.test(String(e?.message || '')) && /does not exist|could not find|schema cache/i.test(String(e?.message || '')));
    const svg = (inner, size = 20, width = 2) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;
    const ICON = {
        off: '<rect x="3.5" y="5" width="17" height="15" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4M9.5 13.5l5 5M14.5 13.5l-5 5"/>',
        cal: '<rect x="3.5" y="5" width="17" height="15" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
        clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
        back: '<path d="M15 5l-7 7 7 7"/>',
        x: '<path d="M6 6l12 12M18 6L6 18"/>',
        plus: '<path d="M12 5v14M5 12h14"/>',
        person: '<circle cx="12" cy="8" r="4"/><path d="M4.5 20c1.4-3.6 4.2-5.5 7.5-5.5s6.1 1.9 7.5 5.5"/>',
        check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
        chev: '<path d="M9 6l6 6-6 6"/>',
        info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5M12 8h.01"/>',
        search: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4 4"/>'
    };

    // ---------- people ----------
    function clients() {
        const gone = window.PisDeletedClients || new Set();
        return (typeof allProfiles !== 'undefined' ? allProfiles : [])
            .filter(p => !['admin', 'employee', 'former_employee'].includes(String(p.role || '').trim().toLowerCase()) && !gone.has(p.id) && String(p.full_name || '').trim())
            .sort((a, b) => String(a.full_name).localeCompare(String(b.full_name)));
    }
    const nameOf = id => (typeof allProfiles !== 'undefined' ? allProfiles : []).find(p => p.id === id)?.full_name || 'A client';

    // ---------- words for one time off ----------
    function andList(words) {
        return words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`;
    }
    function servicesText(list) {
        const set = new Set(list || []);
        if (ALL.every(s => set.has(s))) return 'All services';
        const words = [];
        if (set.has('walks')) words.push('Walks', 'Drop-Ins');
        if (set.has('meet_greet')) words.push('Meet & Greets');
        if (set.has('sitting')) words.push('Pet Sitting');
        if (set.has('boarding')) words.push('Boarding');
        return andList(words);
    }
    function daysText(days) {
        const d = [...new Set((days || []).map(Number))].sort();
        if (d.length === 7) return 'Every Day';
        if (d.join() === '1,2,3,4,5') return 'Weekdays';
        if (d.join() === '0,6') return 'Weekends';
        if (d.length === 1) return `Every ${DAY_LONG[d[0]]}`;
        return `Every ${andList(d.map(i => DAY_SHORT[i]))}`;
    }
    const timeText = r => r.all_day ? 'All Day' : T.span(T.minutes(r.start_time), T.minutes(r.end_time));
    function titleText(r) {
        if (r.repeat_weekly) return daysText(r.weekdays);
        return r.start_date === r.end_date ? fmt(r.start_date) : `${fmt(r.start_date)} – ${fmt(r.end_date)}`;
    }
    function endsText(r) {
        if (!r.repeat_weekly) return '';
        if (r.start_date > today()) return r.end_date ? `${fmt(r.start_date)} to ${fmt(r.end_date)}` : `Starts ${fmt(r.start_date)}, until you turn it off`;
        return r.end_date ? `Until ${fmt(r.end_date)}` : 'Until you turn it off';
    }
    function allowedText(ids) {
        const names = (ids || []).map(nameOf);
        if (!names.length) return '';
        if (names.length === 1) return `${names[0]} can still book`;
        if (names.length === 2) return `${names[0]} and ${names[1]} can still book`;
        return `${names[0]} and ${names.length - 1} others can still book`;
    }
    const ended = r => r.end_date && r.end_date < today();

    // ---------- load / save ----------
    async function load() {
        state = 'loading';
        try {
            const { data, error } = await supabaseClient.from(TABLE).select('*').order('start_date', { ascending: true });
            if (error) throw error;
            rules = (data || []).map(clean);
            state = 'ready';
        } catch (error) {
            state = isMissing(error) ? 'missing' : 'error';
            if (state === 'error') console.error('Time off:', error);
        }
        updateCard();
        drawPage();
        paintSchedule(true);
    }
    function clean(r) {
        return {
            id: r.id, repeat_weekly: Boolean(r.repeat_weekly), start_date: String(r.start_date || '').slice(0, 10),
            end_date: r.end_date ? String(r.end_date).slice(0, 10) : null, weekdays: (r.weekdays || [0, 1, 2, 3, 4, 5, 6]).map(Number),
            all_day: r.all_day !== false, start_time: r.start_time || null, end_time: r.end_time || null,
            services: Array.isArray(r.services) && r.services.length ? r.services : [...ALL], allowed_clients: Array.isArray(r.allowed_clients) ? r.allowed_clients : [],
            note: String(r.note || ''), active: r.active !== false
        };
    }
    const offline = () => navigator.onLine === false;
    const failText = error => isMissing(error) ? 'Time Off needs its one-time setup: run 8-paws-time-off.sql in Supabase first.' :
        offline() ? 'You’re offline. Connect and try again.' : `Couldn’t save: ${error?.message || 'please try again.'}`;

    // ---------- More → Business Tools ----------
    function cardStatus() {
        if (state === 'missing') return 'Needs a one-time setup in Supabase.';
        if (state === 'error') return 'Couldn’t load. Tap to try again.';
        if (state !== 'ready') return 'Loading…';
        const on = rules.filter(r => r.active && !ended(r));
        if (!on.length) return 'Off · days or times clients see as Full.';
        return `On · ${on.length} ${on.length === 1 ? 'time off' : 'times off'} clients see as Full.`;
    }
    function updateCard() {
        const status = document.getElementById('admin-time-off-status');
        if (status) status.textContent = cardStatus();
    }
    function mountCard() {
        if (!isOwner() || document.getElementById('admin-open-time-off')) return Boolean(document.getElementById('admin-open-time-off'));
        const grid = document.querySelector('#admin-screen-more .admin-more-tool-grid');
        if (!grid) return false;
        const card = document.createElement('button');
        card.type = 'button';
        card.id = 'admin-open-time-off';
        card.className = 'admin-more-tool-card';
        card.innerHTML = `
            <span class="admin-more-tool-icon">${svg(ICON.off, 20, 2)}</span>
            <span class="admin-more-tool-copy">
                <strong>Time Off</strong>
                <span id="admin-time-off-status">${esc(cardStatus())}</span>
            </span>
            <span class="admin-more-tool-arrow">›</span>`;
        card.addEventListener('click', () => { void openPage(); });
        const after = document.getElementById('admin-open-services-pricing');
        if (after && after.parentElement === grid) after.after(card);
        else grid.appendChild(card);
        if (state === 'idle') void load();
        return true;
    }

    // ---------- layers (page, sheet, lists): Back and Esc close the top one ----------
    function pushLayer(el, close) {
        layers.push({ el, close });
        try { history.pushState({ pto: layers.length }, ''); } catch (e) { /* ignore */ }
        document.body.classList.add('pto-open');
    }
    function popLayer(el, fromHistory) {
        const i = layers.findIndex(l => l.el === el);
        if (i < 0) return;
        layers.splice(i, 1);
        el.remove();
        if (!layers.length) document.body.classList.remove('pto-open');
        if (!fromHistory) { swallowPop++; try { history.back(); } catch (e) { swallowPop--; } }
    }
    window.addEventListener('popstate', e => {
        if (swallowPop) { swallowPop--; e.stopImmediatePropagation(); return; }
        const top = layers[layers.length - 1];
        if (!top) return;
        e.stopImmediatePropagation();
        if (busy) { try { history.pushState({ pto: layers.length }, ''); } catch (err) { /* ignore */ } return; }
        top.close(true);
    });
    window.addEventListener('keydown', e => {
        if (e.key !== 'Escape' || !layers.length || busy) return;
        if (document.getElementById('pis-confirm-sheet')) return;
        e.preventDefault(); e.stopPropagation();
        layers[layers.length - 1].close(false);
    }, true);

    // ---------- the Time Off page ----------
    async function openPage() {
        if (document.getElementById('pto-page')) return;
        const el = document.createElement('div');
        el.id = 'pto-page';
        el.className = 'pto-page';
        el.setAttribute('role', 'dialog');
        el.setAttribute('aria-modal', 'true');
        el.setAttribute('aria-labelledby', 'pto-title');
        el.innerHTML = `
            <div class="pto-screen">
                <header class="pto-head">
                    <button type="button" class="pto-iconbtn" data-pto-back aria-label="Back to More">${svg(ICON.back, 20, 2.4)}</button>
                    <div class="pto-headwords"><h2 id="pto-title">Time Off</h2><p>Clients see these as Full</p></div>
                </header>
                <div class="pto-body"></div>
            </div>`;
        document.body.appendChild(el);
        pushLayer(el, fromHistory => popLayer(el, fromHistory));
        el.addEventListener('click', onPageClick);
        el.addEventListener('change', onPageChange);
        drawPage();
        if (state !== 'ready' && state !== 'loading') await load();
    }
    function card(r) {
        const repeat = r.repeat_weekly;
        const lines = [
            `<span class="pto-time">${esc(timeText(r))}</span>`,
            `<span class="pto-line">${esc(servicesText(r.services))}</span>`,
            repeat ? `<span class="pto-line">${esc(endsText(r))}</span>` : '',
            r.allowed_clients.length ? `<span class="pto-line pto-who">${svg(ICON.person, 15, 2.2)}${esc(allowedText(r.allowed_clients))}</span>` : '',
            r.note ? `<span class="pto-note">${esc(r.note)}</span>` : ''
        ].join('');
        return `
            <div class="pto-card${r.active ? '' : ' is-off'}" data-pto-id="${esc(r.id)}">
                <button type="button" class="pto-cardbtn" data-pto-edit="${esc(r.id)}" aria-label="Edit ${esc(titleText(r))}, ${esc(timeText(r))}">
                    <span class="pto-cardicon${repeat ? '' : ' is-dates'}">${svg(repeat ? ICON.clock : ICON.cal, 22, 2)}</span>
                    <span class="pto-cardwords"><strong>${esc(titleText(r))}</strong>${lines}</span>
                </button>
                <label class="pto-switch" title="${r.active ? 'On' : 'Off'}">
                    <input type="checkbox" data-pto-toggle="${esc(r.id)}" ${r.active ? 'checked' : ''} aria-label="${esc(titleText(r))}, ${esc(timeText(r))}: ${r.active ? 'on' : 'off'}">
                    <span></span>
                </label>
            </div>`;
    }
    function drawPage(note) {
        const body = document.querySelector('#pto-page .pto-body');
        if (!body) return;
        const add = `<button type="button" class="pto-add" data-pto-add>${svg(ICON.plus, 20, 2.6)}<span>Add Time Off</span></button>`;
        if (state === 'missing') {
            body.innerHTML = `<div class="pto-empty"><strong>One Step First</strong><p>Time Off needs a one-time setup. In Supabase, open SQL Editor and run <b>8-paws-time-off.sql</b>, then come back here.</p></div>`;
            return;
        }
        if (state === 'error') {
            body.innerHTML = `<div class="pto-empty"><strong>Couldn’t Load Your Time Off</strong><p>${offline() ? 'You’re offline. Connect and try again.' : 'Check your connection and try again.'}</p><button type="button" class="pto-quiet" data-pto-retry>Try Again</button></div>`;
            return;
        }
        if (state !== 'ready') {
            body.innerHTML = `${add}<p class="pto-loading" role="status">Loading…</p>`;
            return;
        }
        const repeating = rules.filter(r => r.repeat_weekly && !ended(r)).sort((a, b) => (a.all_day ? -1 : T.minutes(a.start_time)) - (b.all_day ? -1 : T.minutes(b.start_time)));
        const coming = rules.filter(r => !r.repeat_weekly && !ended(r)).sort((a, b) => a.start_date.localeCompare(b.start_date));
        body.innerHTML = `
            ${add}
            ${repeating.length ? `<h3 class="pto-label">Repeating</h3>${repeating.map(card).join('')}` : ''}
            ${coming.length ? `<h3 class="pto-label">Coming Up</h3>${coming.map(card).join('')}` : ''}
            ${!repeating.length && !coming.length ? `<div class="pto-empty"><strong>No Time Off Yet</strong><p>Add a day or a time you’re not taking bookings. Clients will see it as Full, and you can turn it off any time.</p></div>` : ''}
            ${repeating.length || coming.length ? '<p class="pto-foot">Turn one off to open those times again. Visits already on your schedule stay booked.</p>' : ''}
            <p class="pto-msg" role="status"${note ? ' data-pis-tone="error"' : ''}>${esc(note || '')}</p>`;
        fit(body);
    }
    function onPageClick(e) {
        const t = e.target;
        if (t.closest('[data-pto-back]')) { if (!busy) popLayer(document.getElementById('pto-page')); return; }
        if (t.closest('[data-pto-retry]')) { void load(); return; }
        if (t.closest('[data-pto-add]')) { openSheet(null); return; }
        const edit = t.closest('[data-pto-edit]');
        if (edit) openSheet(rules.find(r => String(r.id) === edit.dataset.ptoEdit) || null);
    }
    async function onPageChange(e) {
        const input = e.target.closest('[data-pto-toggle]');
        if (!input || busy) return;
        const rule = rules.find(r => String(r.id) === input.dataset.ptoToggle);
        if (!rule) return;
        const on = input.checked;
        busy = true;
        input.disabled = true;
        try {
            const { data, error } = await supabaseClient.from(TABLE).update({ active: on }).eq('id', rule.id).select('*').maybeSingle();
            if (error) throw error;
            if (!data) throw new Error('Only the owner account can change time off.');
            Object.assign(rule, clean(data));
            busy = false;
            drawPage();
            updateCard();
            paintSchedule(true);
            toast(on ? 'On. Clients see this time as Full.' : 'Off. Clients can book these times again.');
        } catch (error) {
            console.error('Time off switch:', error);
            busy = false;
            input.checked = !on;
            input.disabled = false;
            drawPage(failText(error));
        }
    }

    // ---------- Add / Edit sheet ----------
    function blank(date) {
        const d = date || today();
        return { id: null, repeat_weekly: false, start_date: d, end_date: d, weekdays: [0, 1, 2, 3, 4, 5, 6], all_day: true,
            from: 8 * 60, to: 12 * 60, times: 'slots', slots: [], services: [...ALL], allowed_clients: [], note: '', active: true, endsOn: false };
    }
    function fromRule(r) {
        const from = r.all_day ? 8 * 60 : T.minutes(r.start_time), to = r.all_day ? 12 * 60 : (T.minutes(r.end_time) || 1440);
        const slots = r.all_day ? [] : slotsOf(from, to);
        return { id: r.id, repeat_weekly: r.repeat_weekly, start_date: r.start_date, end_date: r.end_date || (r.repeat_weekly ? '' : r.start_date),
            weekdays: [...r.weekdays], all_day: r.all_day, from, to, times: r.all_day || slots ? 'slots' : 'custom', slots: slots || [],
            services: [...r.services], allowed_clients: [...r.allowed_clients], note: r.note, active: r.active, endsOn: Boolean(r.repeat_weekly && r.end_date) };
    }
    function openSheet(rule, presetDate) {
        if (document.getElementById('pto-sheet')) return;
        if (state === 'missing') { (window.pisNotice || window.alert)('Time Off needs a one-time setup: run 8-paws-time-off.sql in Supabase → SQL Editor.'); return; }
        draft = rule ? fromRule(rule) : blank(presetDate);
        const el = document.createElement('div');
        el.id = 'pto-sheet';
        el.className = 'pto-shade';
        el.innerHTML = `
            <div class="pto-sheet" role="dialog" aria-modal="true" aria-labelledby="pto-sheet-title">
                <div class="pto-grab" aria-hidden="true"></div>
                <div class="pto-sheethead">
                    <span class="pto-sheeticon">${svg(ICON.off, 20, 2)}</span>
                    <h3 id="pto-sheet-title">${rule ? 'Edit Time Off' : 'Add Time Off'}</h3>
                    <button type="button" class="pto-iconbtn" data-pto-cancel aria-label="Close">${svg(ICON.x, 20, 2.6)}</button>
                </div>
                <div class="pto-sheetbody"></div>
                <div class="pto-sheetfoot">
                    <button type="button" class="pto-quiet" data-pto-cancel>Cancel</button>
                    <button type="button" class="pto-save" data-pto-save>Save Time Off</button>
                </div>
            </div>`;
        document.body.appendChild(el);
        const close = fromHistory => { draft = null; popLayer(el, fromHistory); };
        pushLayer(el, close);
        el.addEventListener('click', onSheetClick);
        el.addEventListener('input', onSheetInput);
        el.addEventListener('change', onSheetInput);
        drawSheet();
        const sheet = el.querySelector('.pto-sheet');
        sheet.tabIndex = -1;
        try { sheet.focus({ preventScroll: true }); } catch (e) { /* ignore */ }
    }
    function closeSheet() {
        const el = document.getElementById('pto-sheet');
        if (el && !busy) { draft = null; popLayer(el); }
    }
    const row = (label, value, attr) => `<button type="button" class="pto-row" ${attr}><span>${esc(label)}</span><b>${esc(value)}</b>${svg(ICON.chev, 18, 2.4)}</button>`;
    const dateRow = (label, field, value, min) => `<label class="pto-row pto-daterow"><span>${esc(label)}</span><b>${value ? esc(fmt(value)) : 'Pick a Date'}</b><input type="date" data-pto-field="${field}" value="${esc(value || '')}"${min ? ` min="${esc(min)}"` : ''} aria-label="${esc(label)}"></label>`;
    function drawSheet() {
        const body = document.querySelector('#pto-sheet .pto-sheetbody');
        if (!body || !draft) return;
        const d = draft;
        const scroll = body.scrollTop;
        const services = d.all_day ? ALL : ALL.filter(s => s !== 'boarding');
        body.innerHTML = `
            <div class="pto-group">
                <div class="pto-row pto-switchrow"><span>All Day</span>
                    <label class="pto-switch"><input type="checkbox" data-pto-field="all_day" ${d.all_day ? 'checked' : ''} aria-label="All day"><span></span></label></div>
                ${d.all_day ? '' : `
                    <div class="pto-row pto-endsrow pto-timesrow"><span>Times</span>
                        <div class="pto-mini" role="group" aria-label="Times">
                            <button type="button" data-pto-times="slots" aria-pressed="${d.times !== 'custom'}">Time Slots</button>
                            <button type="button" data-pto-times="custom" aria-pressed="${d.times === 'custom'}">Custom</button>
                        </div></div>
                    ${d.times === 'custom' ? row('From', T.clock(d.from), 'data-pto-pick="from"') + row('To', d.to >= 1440 ? '12:00 AM' : T.clock(d.to), 'data-pto-pick="to"') : `
                    <div class="pto-slotbox">
                        <div class="pto-slots" role="group" aria-label="Time slots">
                            ${SLOTS.map((x, k) => `<button type="button" data-pto-slot="${k}" aria-pressed="${d.slots.includes(k)}">${d.slots.includes(k) ? svg(ICON.check, 16, 2.8) : ''}<span>${esc(slotText(x))}</span></button>`).join('')}
                        </div>
                        <p class="pto-slothelp">Pick as many as you need. Each one shows as Full.</p>
                    </div>`}`}
            </div>
            <div class="pto-group">
                <div class="pto-seg" role="group" aria-label="Which days">
                    <button type="button" data-pto-kind="dates" aria-pressed="${!d.repeat_weekly}">Certain Dates</button>
                    <button type="button" data-pto-kind="weekly" aria-pressed="${d.repeat_weekly}">Every Week</button>
                </div>
                ${d.repeat_weekly ? `
                    <div class="pto-days" role="group" aria-label="Days of the week">
                        ${DAY_LONG.map((name, i) => `<button type="button" data-pto-day="${i}" aria-pressed="${d.weekdays.includes(i)}" aria-label="${name}">${name[0]}</button>`).join('')}
                    </div>
                    ${dateRow('Starts', 'start_date', d.start_date)}
                    <div class="pto-row pto-endsrow"><span>Ends</span>
                        <div class="pto-mini" role="group" aria-label="Ends">
                            <button type="button" data-pto-ends="off" aria-pressed="${!d.endsOn}">When I Turn It Off</button>
                            <button type="button" data-pto-ends="on" aria-pressed="${d.endsOn}">On a Date</button>
                        </div></div>
                    ${d.endsOn ? dateRow('Last Day', 'end_date', d.end_date, d.start_date) : ''}` : `
                    ${dateRow('Starts', 'start_date', d.start_date)}
                    ${dateRow('Ends', 'end_date', d.end_date, d.start_date)}`}
            </div>
            <h4 class="pto-label">Show as Full For</h4>
            <div class="pto-chips" role="group" aria-label="Show as Full for">
                ${services.map(s => `<button type="button" data-pto-service="${s}" aria-pressed="${d.services.includes(s)}">${d.services.includes(s) ? svg(ICON.check, 16, 2.8) : ''}${esc(NAMES[s])}</button>`).join('')}
            </div>
            ${d.all_day ? '' : '<p class="pto-help">Boarding is only blocked by an All Day time off.</p>'}
            <div class="pto-group">
                <button type="button" class="pto-row" data-pto-clients><span>Clients Who Can Still Book</span><b>${d.allowed_clients.length ? '' : 'Add'}</b>${svg(ICON.plus, 18, 2.4)}</button>
                ${d.allowed_clients.length ? `<div class="pto-people">${d.allowed_clients.map(id => `<button type="button" data-pto-unclient="${esc(id)}" aria-label="Remove ${esc(nameOf(id))}">${esc(nameOf(id))}${svg(ICON.x, 14, 2.8)}</button>`).join('')}</div>` : ''}
                <label class="pto-row pto-noterow"><span>Note</span><input type="text" maxlength="80" data-pto-field="note" value="${esc(d.note)}" placeholder="Only you see this" aria-label="Note, only you see it"></label>
            </div>
            <div class="pto-heads" data-pto-heads hidden></div>
            ${d.id ? '<button type="button" class="pto-delete" data-pto-delete>Delete This Time Off</button>' : ''}
            <p class="pto-msg" role="status"></p>`;
        body.scrollTop = scroll;
        headsUp();
    }
    // the times the sheet blocks: all day, one From / To, or each run of picked slots (4-6 + 6-8 = 4-8 PM)
    function ranges(d) {
        if (d.all_day) return [[0, 1440]];
        if (d.times === 'custom') return [[d.from, d.to]];
        const out = [];
        [...new Set(d.slots)].sort((a, b) => a - b).forEach(k => {
            const [a, b] = SLOTS[k];
            const last = out[out.length - 1];
            if (last && last[1] === a) last[1] = b; else out.push([a, b]);
        });
        return out;
    }
    // how many visits already sit in this time off (they stay booked)
    function asRule(d, range) {
        const [from, to] = range || ranges(d)[0] || [d.from, d.to];
        return { repeat_weekly: d.repeat_weekly, start_date: d.start_date, end_date: d.repeat_weekly ? (d.endsOn ? d.end_date : null) : d.end_date,
            weekdays: d.weekdays, all_day: d.all_day, start_time: hm(from), end_time: to >= 1440 ? '24:00' : hm(to),
            services: d.all_day ? d.services : d.services.filter(s => s !== 'boarding'), active: true };
    }
    function bookedInside(d) {
        if (!d.start_date) return 0;
        const all = ranges(d).map(r => asRule(d, r));
        if (!all.length) return 0;
        const rule = all[0];
        const from = today() > rule.start_date ? today() : rule.start_date;
        const until = rule.end_date || T.addDays(from, 180);
        const allowed = new Set(d.allowed_clients);
        const list = typeof allVisits !== 'undefined' ? allVisits : [];
        let n = 0;
        for (const v of list) {
            const date = String(v.visit_date || '');
            if (!date || date < from || date > until) continue;
            if (/cancel/i.test(String(v.status || '')) || allowed.has(v.client_id)) continue;
            const svc = T.serviceKey(`${v.service_type || ''} ${v.service_name || ''}`);
            if (!svc || !rule.services.includes(svc)) continue;
            const w = T.parseWindow(v.time_window);
            const start = w ? w.from : T.minutes(v.start_time) ?? T.clockMinutes(v.time_window);
            const end = w ? (w.to > w.from ? w.to : 1440) : start != null ? start + 30 : null;
            if (all.some(r => T.ruleHits(r, date, svc, start, end))) n++;
        }
        return n;
    }
    function headsUp() {
        const box = document.querySelector('#pto-sheet [data-pto-heads]');
        if (!box || !draft) return;
        const n = bookedInside(draft);
        box.hidden = !n;
        box.innerHTML = n ? `${svg(ICON.info, 20, 2.2)}<span><b>${n === 1 ? '1 visit is' : `${n} visits are`} already booked in this time.</b> ${n === 1 ? 'It stays' : 'They stay'} on your schedule.</span>` : '';
    }
    function onSheetInput(e) {
        if (!draft) return;
        const field = e.target.dataset?.ptoField;
        if (!field) return;
        if (field === 'all_day') { draft.all_day = e.target.checked; if (draft.all_day && !draft.services.includes('boarding') && draft.services.length === 3) draft.services.push('boarding'); drawSheet(); return; }
        if (field === 'note') { draft.note = e.target.value; return; }
        if (field === 'start_date' || field === 'end_date') {
            if (e.type !== 'change' && e.type !== 'input') return;
            const v = e.target.value;
            if (!v) return;
            draft[field] = v;
            if (field === 'start_date' && !draft.repeat_weekly && (!draft.end_date || draft.end_date < v)) draft.end_date = v;
            if (field === 'start_date' && draft.repeat_weekly && draft.endsOn && draft.end_date && draft.end_date < v) draft.end_date = v;
            const label = e.target.closest('.pto-daterow')?.querySelector('b');
            if (label) label.textContent = fmt(v);
            if (e.type === 'change') drawSheet(); else headsUp();
        }
    }
    async function onSheetClick(e) {
        const t = e.target;
        const shade = document.getElementById('pto-sheet');
        if (t === shade || t.closest('[data-pto-cancel]')) { closeSheet(); return; }
        if (busy || !draft) return;
        const kind = t.closest('[data-pto-kind]');
        if (kind) {
            const weekly = kind.dataset.ptoKind === 'weekly';
            if (weekly !== draft.repeat_weekly) {
                draft.repeat_weekly = weekly;
                if (weekly) { draft.endsOn = false; draft.end_date = ''; }
                else draft.end_date = draft.start_date;
                drawSheet();
            }
            return;
        }
        const day = t.closest('[data-pto-day]');
        if (day) {
            const i = Number(day.dataset.ptoDay);
            draft.weekdays = draft.weekdays.includes(i) ? draft.weekdays.filter(x => x !== i) : [...draft.weekdays, i].sort();
            drawSheet();
            return;
        }
        const ends = t.closest('[data-pto-ends]');
        if (ends) {
            draft.endsOn = ends.dataset.ptoEnds === 'on';
            if (draft.endsOn && !draft.end_date) draft.end_date = T.addDays(draft.start_date || today(), 27);
            drawSheet();
            return;
        }
        const service = t.closest('[data-pto-service]');
        if (service) {
            const s = service.dataset.ptoService;
            draft.services = draft.services.includes(s) ? draft.services.filter(x => x !== s) : [...draft.services, s];
            drawSheet();
            return;
        }
        const times = t.closest('[data-pto-times]');
        if (times) {
            const custom = times.dataset.ptoTimes === 'custom';
            if (custom && draft.times !== 'custom' && draft.slots.length) {
                const r = ranges({ ...draft, times: 'slots' });
                draft.from = r[0][0]; draft.to = r[r.length - 1][1];
            }
            if (!custom && draft.times === 'custom') draft.slots = slotsOf(draft.from, draft.to) || draft.slots;
            draft.times = custom ? 'custom' : 'slots';
            drawSheet();
            return;
        }
        const slot = t.closest('[data-pto-slot]');
        if (slot) {
            const k = Number(slot.dataset.ptoSlot);
            draft.slots = draft.slots.includes(k) ? draft.slots.filter(x => x !== k) : [...draft.slots, k].sort((a, b) => a - b);
            drawSheet();
            return;
        }
        const pick = t.closest('[data-pto-pick]');
        if (pick) { openTimes(pick.dataset.ptoPick); return; }
        if (t.closest('[data-pto-clients]')) { openClients(); return; }
        const un = t.closest('[data-pto-unclient]');
        if (un) { draft.allowed_clients = draft.allowed_clients.filter(id => id !== un.dataset.ptoUnclient); drawSheet(); return; }
        if (t.closest('[data-pto-delete]')) { await remove(); return; }
        if (t.closest('[data-pto-save]')) await save();
    }
    function problem(d) {
        const services = d.all_day ? d.services : d.services.filter(s => s !== 'boarding');
        if (!services.length) return { at: '.pto-chips', text: 'Pick at least one thing to show as Full.' };
        if (!d.all_day && d.times !== 'custom' && !d.slots.length) return { at: '.pto-slots', text: 'Pick at least one time slot.' };
        if (!d.all_day && d.times === 'custom' && d.to <= d.from) return { at: '[data-pto-pick="to"]', text: 'The end time needs to be after the start time.' };
        if (!d.start_date) return { at: '[data-pto-field="start_date"]', text: 'Pick the first day.' };
        if (d.repeat_weekly && !d.weekdays.length) return { at: '.pto-days', text: 'Pick at least one day of the week.' };
        const end = d.repeat_weekly ? (d.endsOn ? d.end_date : null) : d.end_date;
        if ((!d.repeat_weekly || d.endsOn) && !end) return { at: '[data-pto-field="end_date"]', text: 'Pick the last day.' };
        if (end && end < d.start_date) return { at: '[data-pto-field="end_date"]', text: 'The last day can’t be before the first day.' };
        if (end && (parse(end) - parse(d.start_date)) / 864e5 > 400) return { at: '[data-pto-field="end_date"]', text: 'Time off can cover up to 400 days at once.' };
        return null;
    }
    function showProblem(issue) {
        const sheet = document.querySelector('#pto-sheet .pto-sheetbody');
        const box = sheet?.querySelector(issue.at);
        const target = box?.closest('.pto-row, .pto-days, .pto-chips, .pto-slots') || box;
        if (target && window.PisFormErrors?.show) {
            const note = window.PisFormErrors.show(target.matches('input') ? target : target, issue.text);
            note?.scrollIntoView?.({ block: 'center' });
            return;
        }
        const msg = sheet?.querySelector('.pto-msg');
        if (msg) { msg.textContent = issue.text; msg.dataset.pisTone = 'error'; msg.scrollIntoView({ block: 'center' }); }
    }
    async function save() {
        const d = draft;
        const issue = problem(d);
        if (issue) { showProblem(issue); return; }
        const payloads = ranges(d).map(range => {
            const rule = asRule(d, range);
            return {
                repeat_weekly: rule.repeat_weekly, start_date: rule.start_date, end_date: rule.end_date,
                weekdays: rule.repeat_weekly ? [...new Set(d.weekdays)].sort() : [0, 1, 2, 3, 4, 5, 6],
                all_day: rule.all_day, start_time: rule.all_day ? null : rule.start_time, end_time: rule.all_day ? null : rule.end_time,
                services: ALL.filter(s => rule.services.includes(s)), allowed_clients: [...new Set(d.allowed_clients)],
                note: d.note.trim().slice(0, 80), active: true
            };
        });
        busy = true;
        const button = document.querySelector('#pto-sheet [data-pto-save]');
        if (button) { button.disabled = true; button.textContent = 'Saving…'; }
        const keep = row => { const saved = clean(row); const i = rules.findIndex(r => String(r.id) === String(saved.id)); if (i >= 0) rules[i] = saved; else rules.push(saved); };
        try {
            if (d.id) {
                const { data, error } = await supabaseClient.from(TABLE).update(payloads[0]).eq('id', d.id).select('*').maybeSingle();
                if (error) throw error;
                if (!data) throw new Error('Only the owner account can change time off.');
                keep(data);
                d.id = null;          // if the extra slots below fail, saving again adds them (not over this one)
                payloads.shift();
            }
            if (payloads.length) {
                const { data, error } = await supabaseClient.from(TABLE).insert(payloads).select('*');
                if (error) throw error;
                const rows = Array.isArray(data) ? data : data ? [data] : [];
                if (rows.length !== payloads.length) throw new Error('Only the owner account can change time off.');
                rows.forEach(keep);
            }
            state = 'ready';
            busy = false;
            closeSheet();
            drawPage();
            updateCard();
            paintSchedule(true);
            toast(ranges(d).length > 1 ? 'Saved. Clients see these times as Full.' : 'Saved. Clients see this time as Full.');
        } catch (error) {
            console.error('Time off save:', error);
            busy = false;
            if (button) { button.disabled = false; button.textContent = 'Save Time Off'; }
            const msg = document.querySelector('#pto-sheet .pto-msg');
            if (msg) { msg.textContent = failText(error); msg.dataset.pisTone = 'error'; msg.scrollIntoView({ block: 'center' }); }
        }
    }
    async function remove() {
        const d = draft;
        if (!d?.id) return;
        const ask = window.pisConfirm
            ? window.pisConfirm({ title: 'Delete This Time Off?', message: 'Clients will be able to book these times again. Visits already on your schedule stay booked.', confirmText: 'Delete', cancelText: 'Keep It' })
            : Promise.resolve(window.confirm('Delete this time off?'));
        const question = document.getElementById('pis-confirm-sheet');
        if (question) question.style.zIndex = '10090';      // over the sheet
        if (!(await ask)) return;
        busy = true;
        try {
            const { error } = await supabaseClient.from(TABLE).delete().eq('id', d.id);
            if (error) throw error;
            rules = rules.filter(r => String(r.id) !== String(d.id));
            busy = false;
            closeSheet();
            drawPage();
            updateCard();
            paintSchedule(true);
            toast('Deleted. Clients can book those times again.');
        } catch (error) {
            console.error('Time off delete:', error);
            busy = false;
            const msg = document.querySelector('#pto-sheet .pto-msg');
            if (msg) { msg.textContent = failText(error); msg.dataset.pisTone = 'error'; }
        }
    }

    // ---------- lists over the sheet: a time, or clients ----------
    function openList(title, html, onPick, searchable) {
        const el = document.createElement('div');
        el.className = 'pto-shade pto-listshade';
        el.innerHTML = `
            <div class="pto-sheet pto-listsheet" role="dialog" aria-modal="true" aria-label="${esc(title)}">
                <div class="pto-sheethead"><span class="pto-sheeticon">${svg(searchable ? ICON.person : ICON.clock, 20, 2)}</span><h3>${esc(title)}</h3>
                    <button type="button" class="pto-iconbtn" data-pto-listx aria-label="Close">${svg(ICON.x, 20, 2.6)}</button></div>
                ${searchable ? `<label class="pto-search">${svg(ICON.search, 18, 2.2)}<input type="search" placeholder="Search Clients" aria-label="Search clients" autocomplete="off"></label>` : ''}
                <div class="pto-list" role="listbox">${html}</div>
            </div>`;
        document.body.appendChild(el);
        const close = fromHistory => popLayer(el, fromHistory);
        pushLayer(el, close);
        el.addEventListener('click', e => {
            if (e.target === el || e.target.closest('[data-pto-listx]')) { close(false); return; }
            const item = e.target.closest('[data-pto-value]');
            if (!item || item.disabled) return;
            close(false);
            onPick(item.dataset.ptoValue);
        });
        const search = el.querySelector('input[type=search]');
        if (search) {
            search.addEventListener('input', () => {
                const q = search.value.trim().toLowerCase();
                el.querySelectorAll('[data-pto-value]').forEach(b => { b.hidden = Boolean(q) && !b.textContent.toLowerCase().includes(q); });
                const none = el.querySelector('.pto-listnone');
                if (none) none.hidden = [...el.querySelectorAll('[data-pto-value]')].some(b => !b.hidden);
            });
        }
        const sheet = el.querySelector('.pto-listsheet');
        sheet.tabIndex = -1;
        try { sheet.focus({ preventScroll: true }); } catch (e) { /* ignore */ }
        el.querySelector('.is-on')?.scrollIntoView({ block: 'center' });
    }
    function openTimes(which) {
        const d = draft;
        const list = [];
        for (let m = 5 * 60; m <= 24 * 60; m += 30) {
            if (which === 'from' && m >= 24 * 60) continue;
            if (which === 'to' && m <= 5 * 60) continue;
            list.push(m);
        }
        const current = which === 'from' ? d.from : d.to;
        const html = list.map(m => `<button type="button" role="option" data-pto-value="${m}" aria-selected="${m === current}"${m === current ? ' class="is-on"' : ''}${which === 'to' && m <= d.from ? ' disabled' : ''}>
            <span>${m >= 1440 ? '12:00 AM' : esc(T.clock(m))}</span>${m >= 1440 ? '<small>Midnight</small>' : ''}${svg(ICON.check, 20, 2.6)}</button>`).join('');
        openList(which === 'from' ? 'From' : 'To', html, value => {
            if (!draft) return;
            const m = Number(value);
            if (which === 'from') { draft.from = m; if (draft.to <= m) draft.to = Math.min(m + 60, 1440); }
            else draft.to = m;
            drawSheet();
        }, false);
    }
    function openClients() {
        const chosen = new Set(draft.allowed_clients);
        const people = clients();
        const html = people.length
            ? people.map(p => `<button type="button" role="option" data-pto-value="${esc(p.id)}" aria-selected="${chosen.has(p.id)}"${chosen.has(p.id) ? ' class="is-on" disabled' : ''}><span>${esc(p.full_name)}</span>${chosen.has(p.id) ? '<small>Added</small>' : ''}${svg(ICON.check, 20, 2.6)}</button>`).join('') + '<p class="pto-listnone" hidden>No client by that name.</p>'
            : '<p class="pto-listnone">No clients yet.</p>';
        openList('Clients Who Can Still Book', html, id => {
            if (!draft || draft.allowed_clients.includes(id)) return;
            draft.allowed_clients = [...draft.allowed_clients, id];
            drawSheet();
        }, true);
    }

    function toast(text) {
        document.querySelector('.pto-toast')?.remove();
        const el = document.createElement('div');
        el.className = 'pto-toast';
        el.setAttribute('role', 'status');
        el.textContent = text;
        document.body.appendChild(el);
        setTimeout(() => el.remove(), 3500);
    }

    // ========================================
    // SCHEDULE
    // ========================================
    const dayRules = date => rules.filter(r => T.ruleOn(r, date));
    function paintSchedule(force) {
        if (!isOwner() || state !== 'ready') return;
        const grid = document.getElementById('admin-calendar-grid');
        if (grid && typeof adminCalendarYear !== 'undefined') {
            const prefix = `${adminCalendarYear}-${String(adminCalendarMonth + 1).padStart(2, '0')}-`;
            grid.querySelectorAll('.admin-calendar-day').forEach(button => {
                const n = Number(button.querySelector('.upcoming-day-number')?.textContent);
                if (!n) return;
                const date = prefix + String(n).padStart(2, '0');
                const off = dayRules(date).some(r => r.all_day);
                const key = off ? date : '';
                if (!force && (button.dataset.ptoKey || '') === key) return;
                button.dataset.ptoKey = key;
                button.classList.toggle('pto-dayoff', off);
                button.querySelector('.pto-offtag')?.remove();
                if (off) {
                    const tag = document.createElement('span');
                    tag.className = 'pto-offtag';
                    tag.textContent = 'OFF';
                    tag.setAttribute('aria-hidden', 'true');
                    button.appendChild(tag);
                    const label = button.getAttribute('aria-label') || String(n);
                    if (!/time off/i.test(label)) button.setAttribute('aria-label', `${label}, time off`);
                }
            });
        }
        // the day's time off, first in its list
        const list = document.getElementById('admin-day-services');
        const date = typeof selectedAdminDate !== 'undefined' ? selectedAdminDate : '';
        if (!list) return;
        // "Add Time Off on Thu, Dec 24" at the end of the day's list
        let add = list.querySelector(':scope > .pto-dayadd');
        if (!date) add?.remove();
        else {
            if (!add) {
                add = document.createElement('button');
                add.type = 'button';
                add.className = 'pto-dayadd';
                add.addEventListener('click', () => openSheet(null, add.dataset.ptoDate || today()));
            }
            if (add.dataset.ptoDate !== date) {
                add.dataset.ptoDate = date;
                add.innerHTML = `${svg(ICON.plus, 18, 2.6)}<span>Add Time Off on ${esc(fmt(date))}</span>`;
            }
            if (list.lastElementChild !== add) list.append(add);
        }
        const want = date ? dayRules(date).filter(r => r.active).sort((a, b) => (a.all_day ? -1 : T.minutes(a.start_time)) - (b.all_day ? -1 : T.minutes(b.start_time))) : [];
        const key = `${date}|${want.map(r => `${r.id}:${r.start_time}:${r.end_time}:${r.all_day}:${r.services.join()}:${r.allowed_clients.length}`).join(',')}`;
        const box = list.querySelector(':scope > .pto-daybox');
        if (!force && box && box.dataset.ptoKey === key) return;
        box?.remove();
        if (!want.length) return;
        const el = document.createElement('div');
        el.className = 'pto-daybox';
        el.dataset.ptoKey = key;
        el.innerHTML = want.map(r => `
            <div class="pto-daycard">
                <div class="pto-daywords">
                    <strong>Time Off · ${esc(timeText(r))}</strong>
                    <span>${esc(r.repeat_weekly ? daysText(r.weekdays) : r.start_date === r.end_date ? 'This day' : titleText(r))} · Clients see Full</span>
                    ${r.services.length < ALL.length ? `<span>${esc(servicesText(r.services))}</span>` : ''}
                    ${r.allowed_clients.length ? `<span class="pto-who">${svg(ICON.person, 14, 2.2)}${esc(allowedText(r.allowed_clients))}</span>` : ''}
                </div>
                <button type="button" class="pto-dayedit" data-pto-dayedit="${esc(r.id)}">Edit</button>
            </div>`).join('');
        el.addEventListener('click', e => {
            const b = e.target.closest('[data-pto-dayedit]');
            if (b) openSheet(rules.find(r => String(r.id) === b.dataset.ptoDayedit) || null);
        });
        list.prepend(el);
        fit(el);
    }

    // a line that doesn't fit gets smaller first (down to 12px); only then does it wrap
    function fit(root) {
        root?.querySelectorAll('.pto-cardwords > *, .pto-daywords > *').forEach(el => {
            if (el.classList.contains('pto-note')) return;
            el.style.fontSize = '';
            el.style.whiteSpace = 'nowrap';
            const base = parseFloat(getComputedStyle(el).fontSize) || 14;
            let size = base;
            while (el.scrollWidth > el.clientWidth + 0.5 && size > 12) { size = Math.max(12, size - 0.5); el.style.fontSize = `${size}px`; }
            if (el.scrollWidth > el.clientWidth + 0.5) { el.style.fontSize = ''; el.style.whiteSpace = 'normal'; }
        });
    }

    // ---------- look ----------
    const css = `
    body.pto-open { overflow: hidden; }
    .pto-page { position: fixed; inset: 0; z-index: 10060; display: flex; justify-content: center; background: rgba(15, 35, 55, .45); }
    .pto-screen { width: 100%; max-width: 560px; height: 100%; display: flex; flex-direction: column; background: #f3f6fa; color: #13233a; font-family: inherit; }
    @media (min-width: 701px) { .pto-page { align-items: center; padding: 24px; } .pto-screen { height: auto; max-height: 92vh; border-radius: 22px; overflow: hidden; } }
    .pto-head { display: flex; align-items: center; gap: 12px; padding: calc(env(safe-area-inset-top, 0px) + 14px) 16px 14px; background: #fff; border-bottom: 1px solid #e4ebf3; }
    .pto-headwords { flex: 1 1 auto; min-width: 0; }
    .pto-head h2 { margin: 0; font-size: 22px; line-height: 27px; font-weight: 800; color: #13233a; }
    .pto-head p { margin: 1px 0 0; font-size: 13.5px; line-height: 18px; font-weight: 600; color: #5b6b80; }
    .pto-iconbtn { all: unset; flex: 0 0 44px; width: 44px; height: 44px; box-sizing: border-box; display: flex; align-items: center; justify-content: center; border: 1px solid #c9d9ea; border-radius: 14px; background: #fff; color: #1b6fb3; cursor: pointer; }
    .pto-iconbtn:focus-visible, .pto-add:focus-visible, .pto-cardbtn:focus-visible, .pto-row:focus-visible, .pto-seg button:focus-visible, .pto-days button:focus-visible, .pto-chips button:focus-visible, .pto-mini button:focus-visible { outline: 3px solid rgba(31, 116, 190, .4); outline-offset: 2px; }
    .pto-body > *, .pto-sheetbody > * { flex-shrink: 0 !important; }
    .pto-cardwords > *, .pto-daywords > * { min-width: 0; max-width: 100%; overflow: hidden; }
    .pto-body { flex: 1 1 auto; overflow-y: auto; -webkit-overflow-scrolling: touch; padding: 16px 16px calc(env(safe-area-inset-bottom, 0px) + 24px); display: flex; flex-direction: column; gap: 10px; }
    .pto-add { all: unset; box-sizing: border-box; display: flex; flex: 0 0 auto; align-items: center; justify-content: center; gap: 8px; height: 52px; min-height: 52px; border-radius: 14px; background: linear-gradient(135deg, #1f74be, #17609f); color: #fff; font-size: 17px; font-weight: 800; cursor: pointer; box-shadow: 0 6px 14px rgba(31, 116, 190, .25); }
    .pto-label { margin: 10px 4px 0; font-size: 11.5px; line-height: 16px; font-weight: 800; letter-spacing: .1em; text-transform: uppercase; color: #5b6b80; }
    .pto-card { display: flex; align-items: flex-start; gap: 10px; padding: 14px 14px 14px 12px; background: #fff; border: 1px solid #dce5ef; border-radius: 18px; box-shadow: 0 6px 18px rgba(19, 35, 58, .05); }
    .pto-card.is-off .pto-cardwords, .pto-card.is-off .pto-cardicon { opacity: .55; }
    .pto-cardbtn { all: unset; flex: 1 1 auto; min-width: 0; display: flex; align-items: flex-start; gap: 12px; cursor: pointer; border-radius: 12px; }
    .pto-cardicon { flex: 0 0 42px; width: 42px; height: 42px; border-radius: 13px; display: flex; align-items: center; justify-content: center; background: #e6f1fc; color: #1b6fb3; }
    .pto-cardicon.is-dates { background: #fff1df; color: #b85a0a; }
    .pto-cardwords { flex: 1 1 auto; min-width: 0; display: flex; flex-direction: column; gap: 3px; }
    .pto-cardwords strong { font-size: 16px; line-height: 21px; font-weight: 800; color: #13233a; }
    .pto-time { font-size: 15px; line-height: 20px; font-weight: 700; color: #13233a; }
    .pto-line { font-size: 13.5px; line-height: 18px; font-weight: 600; color: #5b6b80; }
    .pto-who { display: flex; align-items: center; gap: 6px; color: #17733a; }
    .pto-who svg { flex: 0 0 auto; }
    .pto-note { align-self: flex-start; margin-top: 4px; padding: 4px 8px; border-radius: 8px; background: #fff4df; color: #6b4e16; font-size: 12.5px; line-height: 16px; font-weight: 700; max-width: 100%; overflow-wrap: anywhere; }
    .pto-switch { position: relative; flex: 0 0 auto; display: inline-flex; cursor: pointer; }
    .pto-switch input { position: absolute; inset: 0; width: 100%; height: 100%; margin: 0; opacity: 0; cursor: pointer; }
    .pto-switch > span { width: 50px; height: 30px; border-radius: 999px; background: #cdd7e2; position: relative; transition: background-color .15s ease; }
    .pto-switch > span::after { content: ""; position: absolute; top: 3px; left: 3px; width: 24px; height: 24px; border-radius: 50%; background: #fff; box-shadow: 0 1px 3px rgba(19, 35, 58, .3); transition: transform .15s ease; }
    .pto-switch input:checked + span { background: linear-gradient(135deg, #1f74be, #17609f); }
    .pto-switch input:checked + span::after { transform: translateX(20px); }
    .pto-switch input:focus-visible + span { outline: 3px solid rgba(31, 116, 190, .4); outline-offset: 2px; }
    .pto-switch input:disabled + span { opacity: .6; }
    .pto-foot { margin: 4px 6px 0; font-size: 13px; line-height: 19px; font-weight: 600; color: #5b6b80; }
    .pto-empty { padding: 20px 16px; background: #fff; border: 1px solid #dce5ef; border-radius: 18px; text-align: center; }
    .pto-empty strong { display: block; font-size: 17px; font-weight: 800; color: #13233a; }
    .pto-empty p { margin: 6px 0 0; font-size: 14px; line-height: 20px; font-weight: 600; color: #5b6b80; }
    .pto-empty .pto-quiet { margin-top: 12px; }
    .pto-loading { margin: 12px 4px; font-size: 14px; font-weight: 700; color: #5b6b80; }
    .pto-msg { margin: 0; font-size: 14px; font-weight: 700; color: #8b2518; }
    .pto-msg:empty { display: none; }
    .pto-quiet { all: unset; box-sizing: border-box; display: inline-flex; align-items: center; justify-content: center; height: 50px; padding: 0 18px; border: 1px solid #c9d9ea; border-radius: 14px; background: #fff; color: #1b6fb3; font-size: 16px; font-weight: 800; cursor: pointer; }
    .pto-shade { position: fixed; inset: 0; z-index: 10062; display: flex; align-items: flex-end; justify-content: center; background: rgba(15, 35, 55, .45); }
    .pto-listshade { z-index: 10064; }
    .pto-sheet { width: 100%; max-width: 560px; max-height: calc(100% - env(safe-area-inset-top, 0px) - 24px); display: flex; flex-direction: column; background: #fff; color: #13233a; border-radius: 24px 24px 0 0; box-shadow: 0 -10px 30px rgba(19, 35, 58, .18); font-family: inherit; outline: none; }
    @media (min-width: 701px) { .pto-shade { align-items: center; padding: 24px; } .pto-sheet { border-radius: 22px; max-height: 92vh; } .pto-grab { display: none; } }
    .pto-grab { width: 40px; height: 5px; margin: 8px auto 0; border-radius: 3px; background: #d5dee8; flex: 0 0 auto; }
    .pto-sheethead { display: flex; align-items: center; gap: 10px; padding: 10px 16px 12px; border-bottom: 1px solid #e4ebf3; }
    .pto-sheeticon { flex: 0 0 38px; width: 38px; height: 38px; border-radius: 11px; display: flex; align-items: center; justify-content: center; background: #e6f1fc; color: #1b6fb3; }
    .pto-sheethead h3 { flex: 1 1 auto; min-width: 0; margin: 0; font-size: 19px; line-height: 24px; font-weight: 800; color: #13233a; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .pto-sheetbody { flex: 1 1 auto; overflow-y: auto; -webkit-overflow-scrolling: touch; padding: 14px 16px 16px; display: flex; flex-direction: column; gap: 12px; background: #f3f6fa; }
    .pto-sheetfoot { display: flex; gap: 8px; padding: 12px 16px calc(env(safe-area-inset-bottom, 0px) + 12px); border-top: 1px solid #e4ebf3; background: #fff; }
    .pto-sheetfoot .pto-quiet { flex: 1 1 0; }
    .pto-save { all: unset; box-sizing: border-box; flex: 1.9 1 0; display: flex; align-items: center; justify-content: center; height: 50px; border-radius: 14px; background: linear-gradient(135deg, #1f74be, #17609f); color: #fff; font-size: 16px; font-weight: 800; cursor: pointer; }
    .pto-save:disabled { opacity: .6; }
    .pto-group { background: #fff; border: 1px solid #dce5ef; border-radius: 16px; overflow: hidden; }
    .pto-group > * + * { border-top: 1px solid #e9eef4; }
    .pto-row { all: unset; box-sizing: border-box; position: relative; display: flex; align-items: center; gap: 10px; width: 100%; min-height: 54px; padding: 8px 14px; cursor: pointer; }
    .pto-row > span { flex: 1 1 auto; min-width: 0; font-size: 15.5px; font-weight: 700; color: #13233a; }
    .pto-row > b { flex: 0 0 auto; font-size: 15.5px; font-weight: 700; color: #1b6fb3; white-space: nowrap; }
    .pto-row > svg { flex: 0 0 auto; color: #8ea1b5; }
    .pto-switchrow { cursor: default; }
    .pto-daterow input { position: absolute; inset: 0; width: 100%; height: 100%; margin: 0; padding: 0; border: 0; opacity: 0; cursor: pointer; -webkit-appearance: none; appearance: none; }
    .pto-daterow input::-webkit-calendar-picker-indicator { position: absolute; inset: 0; width: 100%; height: 100%; margin: 0; padding: 0; opacity: 0; cursor: pointer; }
    .pto-endsrow { cursor: default; flex-wrap: wrap; }
    .pto-mini { display: flex; gap: 6px; flex: 0 0 auto; }
    .pto-mini button, .pto-seg button { all: unset; box-sizing: border-box; display: flex; align-items: center; justify-content: center; cursor: pointer; font-weight: 800; white-space: nowrap; }
    .pto-mini button { height: 36px; padding: 0 10px; border-radius: 10px; border: 1px solid #c9d9ea; background: #fff; color: #1b6fb3; font-size: 13.5px; }
    .pto-mini button[aria-pressed="true"] { border-color: transparent; background: #1f74be; color: #fff; }
    .pto-seg { display: grid; grid-template-columns: 1fr 1fr; gap: 4px; padding: 6px; background: #fff; }
    .pto-seg button { height: 42px; border-radius: 11px; background: #eef3f8; color: #3a5068; font-size: 15px; }
    .pto-seg button[aria-pressed="true"] { background: linear-gradient(135deg, #1f74be, #17609f); color: #fff; }
    .pto-days { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 6px; padding: 10px 12px; }
    .pto-days button { all: unset; box-sizing: border-box; height: 40px; border-radius: 12px; display: flex; align-items: center; justify-content: center; border: 1px solid #c9d9ea; background: #fff; color: #3a5068; font-size: 15px; font-weight: 800; cursor: pointer; }
    .pto-days button[aria-pressed="true"] { border-color: transparent; background: #1f74be; color: #fff; }
    .pto-chips { display: flex; flex-wrap: wrap; gap: 8px; }
    .pto-timesrow { cursor: default; }
    .pto-slotbox { padding: 10px 12px 12px; }
    .pto-slots { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
    .pto-slots button { all: unset; box-sizing: border-box; display: flex; align-items: center; justify-content: center; gap: 6px; min-height: 46px; padding: 0 8px; border-radius: 12px; border: 1px solid #c9d9ea; background: #fff; color: #3a5068; font-size: 15px; font-weight: 800; cursor: pointer; white-space: nowrap; }
    .pto-slots button[aria-pressed="true"] { border-color: transparent; background: #1f74be; color: #fff; }
    .pto-slots button:focus-visible { outline: 3px solid rgba(31, 116, 190, .4); outline-offset: 2px; }
    .pto-slothelp { margin: 10px 2px 0; font-size: 12.5px; line-height: 17px; font-weight: 600; color: #627184; }
    .pto-chips button { all: unset; box-sizing: border-box; display: inline-flex; align-items: center; gap: 6px; height: 40px; padding: 0 14px; border-radius: 12px; border: 1px solid #c9d9ea; background: #fff; color: #3a5068; font-size: 14.5px; font-weight: 800; cursor: pointer; white-space: nowrap; }
    .pto-chips button[aria-pressed="true"] { border-color: #1f74be; background: #e6f1fc; color: #155a96; }
    .pto-help { margin: -4px 4px 0; font-size: 12.5px; line-height: 17px; font-weight: 600; color: #627184; }
    .pto-people { display: flex; flex-wrap: wrap; gap: 6px; padding: 10px 12px; }
    .pto-people button { all: unset; box-sizing: border-box; display: inline-flex; align-items: center; gap: 6px; height: 34px; padding: 0 10px 0 12px; border-radius: 10px; background: #e1f3e7; color: #17733a; font-size: 14px; font-weight: 800; cursor: pointer; }
    .pto-noterow { cursor: text; }
    .pto-noterow > span { flex: 0 0 auto; }
    .pto-noterow input { flex: 1 1 auto; min-width: 0; height: 40px; margin: 0; padding: 0 2px; border: 0; outline: none; background: none; color: #13233a; font: inherit; font-size: 16px; font-weight: 600; text-align: right; }
    .pto-noterow input::placeholder { color: #9aa8b7; }
    .pto-heads { display: flex; gap: 10px; align-items: flex-start; padding: 12px 14px; border-radius: 14px; background: #fff4df; color: #6b4e16; font-size: 14px; line-height: 19px; font-weight: 600; }
    .pto-heads[hidden] { display: none; }
    .pto-heads svg { flex: 0 0 auto; margin-top: 0; color: #b8770e; }
    .pto-heads b { font-weight: 800; }
    .pto-delete { all: unset; box-sizing: border-box; align-self: center; height: 44px; padding: 0 16px; border-radius: 12px; color: #b3261e; font-size: 15px; font-weight: 800; cursor: pointer; }
    .pto-search { display: flex; align-items: center; gap: 8px; margin: 12px 16px 4px; padding: 0 12px; height: 46px; border: 1px solid #c9d9ea; border-radius: 12px; color: #8ea1b5; }
    .pto-search input { flex: 1 1 auto; min-width: 0; height: 100%; border: 0; outline: none; background: none; font: inherit; font-size: 16px; font-weight: 600; color: #13233a; }
    .pto-list { flex: 1 1 auto; overflow-y: auto; -webkit-overflow-scrolling: touch; padding: 6px 10px calc(env(safe-area-inset-bottom, 0px) + 14px); }
    .pto-list button { all: unset; box-sizing: border-box; display: flex; align-items: center; gap: 10px; width: 100%; min-height: 52px; padding: 0 12px; border-radius: 12px; cursor: pointer; }
    .pto-list button[hidden] { display: none; }
    .pto-list button > span { flex: 1 1 auto; min-width: 0; font-size: 16px; font-weight: 700; color: #13233a; }
    .pto-list button > small { font-size: 13px; font-weight: 700; color: #5b6b80; }
    .pto-list button > svg { flex: 0 0 auto; color: #1f74be; visibility: hidden; }
    .pto-list button.is-on { background: #e6f1fc; }
    .pto-list button.is-on > svg { visibility: visible; }
    .pto-list button:disabled:not(.is-on) > span { color: #a9b6c3; }
    .pto-list button:not(:disabled):hover { background: #f3f7fb; }
    .pto-listnone { margin: 16px; font-size: 15px; font-weight: 600; color: #5b6b80; text-align: center; }
    .pto-listnone[hidden] { display: none; }
    .pto-toast { position: fixed; left: 50%; bottom: calc(90px + env(safe-area-inset-bottom, 0px)); transform: translateX(-50%); z-index: 10080; width: max-content; max-width: calc(100vw - 32px); box-sizing: border-box; padding: 12px 18px; border-radius: 14px; background: #173a4d; color: #fff; font-family: inherit; font-size: 15px; font-weight: 700; line-height: 1.3; box-shadow: 0 6px 20px rgba(0, 0, 0, .25); text-align: center; }
    /* Schedule */
    #admin-calendar-grid .admin-calendar-day.pto-dayoff:not(.upcoming-calendar-selected),
    body.pis-polish #admin-calendar-grid .admin-calendar-day.pto-dayoff:not(.upcoming-calendar-selected) { background-image: repeating-linear-gradient(135deg, rgba(91, 107, 128, .16) 0 4px, transparent 4px 8px) !important; }
    #admin-calendar-grid .admin-calendar-day.pto-dayoff:not(.upcoming-calendar-booked):not(.upcoming-calendar-selected),
    body.pis-polish #admin-calendar-grid .admin-calendar-day.pto-dayoff:not(.upcoming-calendar-booked):not(.upcoming-calendar-selected) { background-color: #f1f4f8 !important; }
    #admin-calendar-grid .admin-calendar-day.pto-dayoff { position: relative; }
    #admin-calendar-grid .admin-calendar-day .pto-offtag { position: absolute; left: 50%; bottom: 3px; transform: translateX(-50%); font-size: 8.5px; line-height: 1; font-weight: 900; letter-spacing: .06em; color: #5b6b80; pointer-events: none; }
    /* phones (the compact calendar is a column: number, visit count, OFF) */
    @media (max-width: 700px) { body.pis-polish #admin-calendar-grid .admin-calendar-day .pto-offtag { position: static; transform: none; margin-top: 0; } }
    #admin-calendar-grid .admin-calendar-day.upcoming-calendar-selected .pto-offtag { color: #fff; }
    .pto-dayadd { all: unset; box-sizing: border-box; display: flex; align-items: center; justify-content: center; gap: 6px; width: 100%; min-height: 46px; margin: 10px 0 0; padding: 0 12px; border: 1.5px dashed #b9cde2; border-radius: 14px; background: #f7fafd; color: #1b6fb3; font-size: 15px; font-weight: 800; cursor: pointer; white-space: nowrap; }
    .pto-dayadd:focus-visible, .pto-dayedit:focus-visible { outline: 3px solid rgba(31, 116, 190, .4); outline-offset: 2px; }
    .pto-daybox { display: flex; flex-direction: column; gap: 8px; margin: 0 0 10px; }
    .pto-daycard { display: flex; align-items: center; gap: 10px; padding: 12px 12px 12px 16px; border: 1px dashed #b9c7d6; border-radius: 16px; background-color: #f6f8fb; background-image: repeating-linear-gradient(135deg, rgba(91, 107, 128, .08) 0 6px, transparent 6px 12px); }
    .pto-daywords { flex: 1 1 auto; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
    .pto-daywords strong { font-size: 15.5px; line-height: 20px; font-weight: 800; color: #13233a; }
    .pto-daywords span { font-size: 13px; line-height: 17px; font-weight: 600; color: #5b6b80; }
    .pto-dayedit { all: unset; box-sizing: border-box; flex: 0 0 auto; height: 38px; padding: 0 14px; border: 1px solid #c9d9ea; border-radius: 12px; background: #fff; color: #1b6fb3; font-size: 14.5px; font-weight: 800; cursor: pointer; }`;

    function init() {
        if (!document.getElementById('pto-css')) {
            const st = document.createElement('style');
            st.id = 'pto-css';
            st.textContent = css;
            document.head.appendChild(st);
        }
        // More and the Schedule are drawn by admin.js; follow them as they change
        let queued = false;
        const run = () => {
            queued = false;
            if (!isOwner()) {
                if (window.PIS_STAFF_ROLE === 'employee') document.querySelectorAll('#admin-open-time-off, .pto-dayadd, .pto-daybox').forEach(el => el.remove());
                return;
            }
            mountCard();
            if (state === 'idle') void load();
            paintSchedule(false);
        };
        const queue = () => { if (!queued) { queued = true; requestAnimationFrame(run); } };
        new MutationObserver(queue).observe(document.body, { childList: true, subtree: true });
        queue();
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
    else init();
})();
