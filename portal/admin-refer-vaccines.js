/* Paws in Stride: Refer a Friend and Vaccine Alerts (owner app). Load AFTER admin.js and admin-clients.js.
   - More -> Business Tools -> Refer a Friend: on or off, the credit each person gets ($30 = a free 15-minute walk),
     and every referral (who referred whom, waiting on the first visit or credit given). The credit is given by the
     database by itself after the friend's first paid visit.
   - More -> Business Tools -> Vaccine Alerts: pets with an expired vaccine (and any boarding booked), due in the next
     30 days, and record photos clients added that need their dates filled in. Tap a pet to see its photos and set
     its dates and vet.
   - A client's household page: each pet shows its vet and vaccine dates (your team sees them too; only you edit).
   Saved by 9-paws-refer-and-vaccines.sql; until that has been run, the cards say so. */
(function () {
    'use strict';
    if (window.PisAdminRefer || typeof supabaseClient === 'undefined') return;
    const BUCKET = 'pet-records';
    const KINDS = [
        { key: 'rabies', long: 'Rabies', short: 'Rabies' },
        { key: 'dhpp', long: 'DHPP (Distemper)', short: 'DHPP' },
        { key: 'bordetella', long: 'Bordetella (Kennel Cough)', short: 'Bordetella' }
    ];
    const SOON = 30;
    const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
    const isOwner = () => typeof currentUser !== 'undefined' && Boolean(currentUser?.id) && Boolean(window.PIS_STAFF_ROLE) && window.PIS_STAFF_ROLE !== 'employee';
    const isStaff = () => typeof currentUser !== 'undefined' && Boolean(currentUser?.id) && Boolean(window.PIS_STAFF_ROLE);
    const isMissing = e => ['PGRST202', 'PGRST205', '42883', '42P01'].includes(String(e?.code || '')) ||
        /could not find the (function|table)|does not exist|schema cache/i.test(String(e?.message || ''));
    const offline = () => navigator.onLine === false;
    const money = n => { const v = Number(n || 0); return `$${Number.isInteger(v) ? v : v.toFixed(2)}`; };
    const todayIso = () => {
        try { return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()); }
        catch (e) { return new Date().toISOString().slice(0, 10); }
    };
    const dayNum = iso => { const [y, m, d] = String(iso).slice(0, 10).split('-').map(Number); return Date.UTC(y, m - 1, d) / 86400000; };
    const between = (a, b) => Math.round(dayNum(b) - dayNum(a));
    const pretty = (iso, year = 'auto') => {
        if (!iso) return '';
        const d = new Date(`${String(iso).slice(0, 10)}T12:00:00`);
        const withYear = year === true || (year === 'auto' && String(iso).slice(0, 4) !== todayIso().slice(0, 4));
        return d.toLocaleDateString('en-US', withYear ? { month: 'short', day: 'numeric', year: 'numeric' } : { month: 'short', day: 'numeric' });
    };
    const svg = (inner, size = 20, width = 2) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;
    const ICON = {
        gift: '<rect x="3.5" y="9" width="17" height="11" rx="2"/><path d="M2.5 9h19M12 9v11M12 9c-1.5-3.5-6-4.5-6-1.5S10.5 9 12 9zM12 9c1.5-3.5 6-4.5 6-1.5S13.5 9 12 9z"/>',
        shield: '<path d="M12 3.5l7 2.6v5.4c0 4.4-3 7.6-7 9-4-1.4-7-4.6-7-9V6.1z"/><path d="M12 8.5v6M9 11.5h6"/>',
        back: '<path d="M15 5l-7 7 7 7"/>',
        x: '<path d="M6 6l12 12M18 6L6 18"/>',
        chev: '<path d="M9 6l6 6-6 6"/>',
        chat: '<path d="M5 5h14a1.5 1.5 0 0 1 1.5 1.5v9A1.5 1.5 0 0 1 19 17H10l-4.5 3.5V17H5a1.5 1.5 0 0 1-1.5-1.5v-9A1.5 1.5 0 0 1 5 5z"/>',
        phone: '<path d="M5 4h3.5l1.8 4.5-2.3 1.4a11 11 0 0 0 6.1 6.1l1.4-2.3L20 15.5V19a1.5 1.5 0 0 1-1.6 1.5A16 16 0 0 1 3.5 5.6 1.5 1.5 0 0 1 5 4z"/>',
        doc: '<path d="M7 3.5h7l4 4V20a.5.5 0 0 1-.5.5h-10A.5.5 0 0 1 7 20z"/><path d="M14 3.5V8h4M9.5 12h5M9.5 15.5h5"/>'
    };

    // ---------- people and pets ----------
    const profiles = () => (typeof allProfiles !== 'undefined' && Array.isArray(allProfiles) ? allProfiles : []);
    const petsAll = () => (typeof allPets !== 'undefined' && Array.isArray(allPets) ? allPets : []);
    const visitsAll = () => (typeof allVisits !== 'undefined' && Array.isArray(allVisits) ? allVisits : []);
    const gone = () => window.PisDeletedClients || new Set();
    const nameOf = id => profiles().find(p => p.id === id)?.full_name || 'A client';
    const firstOf = id => String(nameOf(id)).trim().split(/\s+/)[0] || 'them';
    const petOf = id => petsAll().find(p => String(p.id) === String(id)) || null;
    const clientPets = () => petsAll().filter(p => p.active !== false && !gone().has(p.client_id) &&
        !['admin', 'employee', 'former_employee'].includes(String(profiles().find(x => x.id === p.client_id)?.role || '').trim().toLowerCase()));

    // ---------- data ----------
    const R = { state: 'idle', active: false, amount: 30, list: [] };              // referrals
    const V = { state: 'idle', shots: new Map(), vets: new Map(), records: [] };    // vaccines
    let loadedAt = 0;
    async function loadReferrals() {
        if (!isOwner()) { R.state = 'off'; return; }
        if (R.state === 'idle') R.state = 'loading';
        try {
            const { data, error } = await supabaseClient.rpc('admin_list_referrals');
            if (error) throw error;
            R.active = Boolean(data?.active);
            R.amount = Number(data?.amount ?? 30);
            R.list = Array.isArray(data?.referrals) ? data.referrals : [];
            R.state = 'ready';
        } catch (error) {
            R.state = isMissing(error) ? 'missing' : (R.state === 'ready' ? 'ready' : 'error');
        }
    }
    async function loadVaccines() {
        if (!isStaff()) return;
        if (V.state === 'idle') V.state = 'loading';
        try {
            const [a, b, c] = await Promise.all([
                supabaseClient.from('pet_vaccines').select('pet_id, client_id, rabies_until, dhpp_until, bordetella_until, updated_at'),
                supabaseClient.from('client_vets').select('client_id, vet_name, vet_phone'),
                isOwner() ? supabaseClient.from('pet_vaccine_records').select('id, pet_id, client_id, storage_path, created_at, dates_added_at').order('created_at', { ascending: false })
                    : Promise.resolve({ data: [], error: null })
            ]);
            const error = a.error || b.error || c.error;
            if (error) throw error;
            V.shots = new Map((a.data || []).map(r => [String(r.pet_id), r]));
            V.vets = new Map((b.data || []).map(r => [r.client_id, r]));
            V.records = c.data || [];
            V.state = 'ready';
        } catch (error) {
            V.state = isMissing(error) ? 'missing' : (V.state === 'ready' ? 'ready' : 'error');
        }
    }
    async function loadAll(force = false) {
        if (!force && Date.now() - loadedAt < 90000 && R.state !== 'idle' && V.state !== 'idle') return;
        loadedAt = Date.now();
        await Promise.all([loadReferrals(), loadVaccines()]);
        updateCards();
        redraw();
        paintHouseholds();
    }

    // ---------- vaccine status ----------
    function statusOf(date, today = todayIso()) {
        if (!date) return 'none';
        const left = between(today, date);
        return left < 0 ? 'expired' : left <= SOON ? 'soon' : 'ok';
    }
    function alerts() {
        const today = todayIso();
        const expired = [], soon = [], photos = [];
        let none = 0;
        for (const pet of clientPets()) {
            const row = V.shots.get(String(pet.id));
            const waiting = V.records.filter(r => String(r.pet_id) === String(pet.id) && !r.dates_added_at);
            if (waiting.length) photos.push({ pet, waiting });
            if (!row || KINDS.every(k => !row[`${k.key}_until`])) { if (!waiting.length) none++; continue; }
            const late = KINDS.filter(k => statusOf(row[`${k.key}_until`], today) === 'expired').map(k => ({ k, date: row[`${k.key}_until`] }));
            const due = KINDS.filter(k => statusOf(row[`${k.key}_until`], today) === 'soon').map(k => ({ k, date: row[`${k.key}_until`] }));
            if (late.length) expired.push({ pet, late });
            due.forEach(d => soon.push({ pet, ...d }));
        }
        soon.sort((a, b) => a.date.localeCompare(b.date));
        return { expired, soon, photos, none };
    }
    function boardingFor(clientId) {
        const today = todayIso();
        return visitsAll().filter(v => v.client_id === clientId && String(v.visit_date || '') >= today &&
            /boarding/i.test(`${v.service_type || ''} ${v.service_name || ''}`) && !/cancel/i.test(String(v.status || '')))
            .map(v => v.visit_date).sort()[0] || null;
    }

    // ---------- More -> Business Tools ----------
    function referStatus() {
        if (R.state === 'missing') return 'Needs a one-time setup in Supabase.';
        if (R.state === 'error') return 'Couldn’t load. Tap to try again.';
        if (R.state !== 'ready') return 'Loading…';
        if (!R.active) return 'Off · codes don’t work right now.';
        const n = R.list.length;
        return `On · ${money(R.amount)} each · ${n} ${n === 1 ? 'referral' : 'referrals'}`;
    }
    function vaccineStatus() {
        if (V.state === 'missing') return 'Needs a one-time setup in Supabase.';
        if (V.state === 'error') return 'Couldn’t load. Tap to try again.';
        if (V.state !== 'ready') return 'Loading…';
        const a = alerts();
        const parts = [];
        if (a.expired.length) parts.push(`${a.expired.length} expired`);
        if (a.soon.length) parts.push(`${a.soon.length} due soon`);
        if (a.photos.length) parts.push(`${a.photos.length} ${a.photos.length === 1 ? 'photo' : 'photos'} to check`);
        return parts.length ? parts.join(' · ') : 'All caught up.';
    }
    function toolCard(id, icon, title, status, onOpen) {
        const card = document.createElement('button');
        card.type = 'button';
        card.id = id;
        card.className = 'admin-more-tool-card';
        card.innerHTML = `<span class="admin-more-tool-icon">${svg(icon, 20, 2)}</span>
            <span class="admin-more-tool-copy"><strong>${esc(title)}</strong><span data-arv-status>${esc(status)}</span></span>
            <span class="admin-more-tool-arrow">›</span>`;
        card.addEventListener('click', onOpen);
        return card;
    }
    function mountCards() {
        if (!isOwner()) return;
        const grid = document.querySelector('#admin-screen-more .admin-more-tool-grid');
        if (!grid) return;
        const after = document.getElementById('admin-open-time-off') || document.getElementById('admin-open-services-pricing');
        if (!document.getElementById('admin-open-refer')) {
            const card = toolCard('admin-open-refer', ICON.gift, 'Refer a Friend', referStatus(), () => openRefer());
            paintCard(card, referStatus(), referShort());
            if (after && after.parentElement === grid) after.after(card); else grid.appendChild(card);
        }
        if (!document.getElementById('admin-open-vaccines')) {
            const card = toolCard('admin-open-vaccines', ICON.shield, 'Vaccine Alerts', vaccineStatus(), () => openVaccines());
            paintCard(card, vaccineStatus(), vaccineShort());
            document.getElementById('admin-open-refer')?.after(card);
        }
    }
    // the short word on the right of the card (the app shows it in place of the longer line)
    function referShort() {
        if (R.state === 'missing') return ['Set Up', 'warn'];
        if (R.state !== 'ready') return ['', ''];
        return R.active ? ['On', 'good'] : ['Off', ''];
    }
    function vaccineShort() {
        if (V.state === 'missing') return ['Set Up', 'warn'];
        if (V.state !== 'ready') return ['', ''];
        const a = alerts();
        if (a.expired.length) return [`${a.expired.length} Expired`, 'warn'];
        if (a.soon.length) return [`${a.soon.length} Due Soon`, 'warn'];
        if (a.photos.length) return [`${a.photos.length} ${a.photos.length === 1 ? 'Photo' : 'Photos'}`, 'warn'];
        return ['All Set', 'good'];
    }
    function paintCard(card, long, [short, tone]) {
        if (!card) return;
        if (card.dataset.toolStatus !== short) card.dataset.toolStatus = short;
        if (card.dataset.toolTone !== tone) card.dataset.toolTone = tone;
        const line = card.querySelector('[data-arv-status]');
        if (line && line.textContent !== long) line.textContent = long;
    }
    function updateCards() {
        paintCard(document.getElementById('admin-open-refer'), referStatus(), referShort());
        paintCard(document.getElementById('admin-open-vaccines'), vaccineStatus(), vaccineShort());
    }

    // ---------- layers: Back and Esc close the top one ----------
    const layers = [];
    let swallowPop = 0;
    let busy = false;
    function pushLayer(el, close) {
        layers.push({ el, close });
        try { history.pushState({ arv: layers.length }, ''); } catch (e) { /* ignore */ }
        document.body.classList.add('arv-open');
    }
    function popLayer(el, fromHistory) {
        const i = layers.findIndex(l => l.el === el);
        if (i < 0) return;
        layers.splice(i, 1);
        el.remove();
        if (!layers.length) document.body.classList.remove('arv-open');
        if (!fromHistory) { swallowPop++; try { history.back(); } catch (e) { swallowPop--; } }
    }
    window.addEventListener('popstate', e => {
        if (swallowPop) { swallowPop--; e.stopImmediatePropagation(); return; }
        const top = layers[layers.length - 1];
        if (!top) return;
        e.stopImmediatePropagation();
        if (busy) { try { history.pushState({ arv: layers.length }, ''); } catch (err) { /* ignore */ } return; }
        top.close(true);
    });
    window.addEventListener('keydown', e => {
        if (e.key !== 'Escape' || !layers.length || busy) return;
        e.preventDefault(); e.stopPropagation();
        layers[layers.length - 1].close(false);
    }, true);
    function page(id, title, under, draw) {
        if (document.getElementById(id)) return null;
        const el = document.createElement('div');
        el.id = id;
        el.className = 'arv-page';
        el.setAttribute('role', 'dialog');
        el.setAttribute('aria-modal', 'true');
        el.setAttribute('aria-labelledby', `${id}-title`);
        el.innerHTML = `<div class="arv-screen"><header class="arv-head">
                <button type="button" class="arv-iconbtn" data-arv-back aria-label="Back to More">${svg(ICON.back, 20, 2.4)}</button>
                <div class="arv-headwords"><h2 id="${id}-title">${esc(title)}</h2><p>${esc(under)}</p></div></header>
            <div class="arv-body"></div></div>`;
        el.drawBody = draw;
        document.body.appendChild(el);
        pushLayer(el, fromHistory => popLayer(el, fromHistory));
        el.addEventListener('click', e => { if (e.target.closest('[data-arv-back]')) popLayer(el, false); });
        draw(el.querySelector('.arv-body'));
        return el;
    }
    function redraw() {
        for (const el of document.querySelectorAll('.arv-page')) { if (el.drawBody) el.drawBody(el.querySelector('.arv-body')); }
    }
    function toast(text) {
        document.querySelector('.arv-toast')?.remove();
        const el = document.createElement('div');
        el.className = 'arv-toast';
        el.setAttribute('role', 'status');
        el.textContent = text;
        document.body.appendChild(el);
        setTimeout(() => el.remove(), 2600);
    }
    const setupText = 'In Supabase, open SQL Editor and run <b>9-paws-refer-and-vaccines.sql</b>, then come back here.';

    // ================= REFER A FRIEND =================
    function openRefer() {
        const el = page('arv-refer', 'Refer a Friend', 'Clients see their code on Profile', drawRefer);
        if (!el) return;
        el.addEventListener('click', onReferClick);
        el.addEventListener('change', onReferChange);
        void loadAll(true);
    }
    function drawRefer(body) {
        if (R.state === 'missing') { body.innerHTML = `<div class="arv-empty"><strong>One Step First</strong><p>Refer a Friend needs a one-time setup. ${setupText}</p></div>`; return; }
        if (R.state === 'error') { body.innerHTML = `<div class="arv-empty"><strong>Couldn’t Load Referrals</strong><p>${offline() ? 'You’re offline. Connect and try again.' : 'Check your connection and try again.'}</p><button type="button" class="arv-quiet" data-arv-retry>Try Again</button></div>`; return; }
        if (R.state !== 'ready') { body.innerHTML = '<p class="arv-loading" role="status">Loading…</p>'; return; }
        const done = R.list.filter(r => r.credited_at);
        const given = done.reduce((sum, r) => sum + 2 * Number(r.amount || 0), 0);
        const day = iso => pretty(String(iso).slice(0, 10));
        const cards = R.list.map(r => {
            const next = r.next_visit ? ` · ${esc(r.next_visit.service || 'Visit')} ${esc(pretty(r.next_visit.date))}` : '';
            return `<div class="arv-card"><div class="arv-cardtop"><strong>${esc(r.friend_name)}</strong>` +
                `<span class="arv-chip ${r.credited_at ? 'is-ok' : 'is-wait'}">${r.credited_at ? 'Credit Given' : 'Waiting on First Visit'}</span></div>` +
                `<span class="arv-line">Referred by <b>${esc(r.referrer_name)}</b> · code ${esc(r.code)}</span>` +
                `<span class="arv-line">${r.credited_at ? `First paid visit ${esc(day(r.credited_at))} · ${esc(money(r.amount))} to each` : `Signed up ${esc(day(r.created_at))}${next}`}</span></div>`;
        }).join('');
        body.innerHTML = `
            <div class="arv-group">
                <div class="arv-row arv-switchrow"><i class="arv-tile is-orange">${svg(ICON.gift, 21)}</i>
                    <span><b>Refer a Friend</b><small>${R.active ? 'On for all clients' : 'Off: codes don’t work right now'}</small></span>
                    <label class="arv-switch"><input type="checkbox" data-arv-active ${R.active ? 'checked' : ''} aria-label="Refer a Friend is ${R.active ? 'on' : 'off'}"><span></span></label></div>
                <button type="button" class="arv-row" data-arv-amount><span><b>Credit for Each Person</b></span><em>${esc(money(R.amount))}</em>${svg(ICON.chev, 16, 2.4)}</button>
                <div class="arv-row"><span><b>Given After</b></span><em>First Paid Visit</em></div>
            </div>
            <div class="arv-stats"><div><b>${R.list.length}</b><span>Signed Up</span></div><div><b>${done.length}</b><span>${done.length === 1 ? 'New Client' : 'New Clients'}</span></div><div><b class="is-green">${esc(money(given))}</b><span>Credit Given</span></div></div>
            <p class="arv-label">Referrals</p>
            ${cards || '<div class="arv-empty"><strong>No Referrals Yet</strong><p>Clients share their code from Profile. When a friend signs up with it, they show here.</p></div>'}
            <p class="arv-foot">The credit is added to both accounts by itself after the friend’s first visit that is finished and paid. A Meet & Greet doesn’t count.</p>`;
    }
    async function setReferral(active, amount) {
        busy = true;
        try {
            const { data, error } = await supabaseClient.rpc('admin_set_referral_settings', { p_active: active, p_amount: amount });
            if (error) throw error;
            R.active = Boolean(data?.active);
            R.amount = Number(data?.amount ?? R.amount);
            toast(active === false ? 'Refer a Friend is off' : active === true ? 'Refer a Friend is on' : `Each person now gets ${money(R.amount)}`);
            return true;
        } catch (error) {
            toast(offline() ? 'You’re offline. Connect and try again.' : `Couldn’t save: ${error?.message || 'please try again.'}`);
            return false;
        } finally {
            busy = false;
            updateCards();
            redraw();
        }
    }
    function onReferChange(e) {
        const box = e.target.closest('[data-arv-active]');
        if (box) { box.disabled = true; void setReferral(box.checked, null); }
    }
    function onReferClick(e) {
        if (e.target.closest('[data-arv-retry]')) { R.state = 'idle'; redraw(); void loadAll(true); return; }
        if (e.target.closest('[data-arv-amount]')) openAmount();
    }
    function openAmount() {
        const shade = sheet('arv-amount', 'Credit for Each Person', ICON.gift, `
            <p class="arv-help">The client who shares their code and the friend who uses it each get this much account credit. A 15-minute walk is $30.</p>
            <div class="arv-field"><label for="arv-amount-input">Amount</label><div class="arv-money"><span>$</span><input id="arv-amount-input" type="number" inputmode="decimal" min="0" max="500" step="1" value="${esc(Number(R.amount))}"></div></div>
            <p class="arv-msg" role="alert"></p>`, 'Save');
        if (!shade) return;
        shade.querySelector('input')?.focus();
        shade.addEventListener('click', async e => {
            if (!e.target.closest('[data-arv-save]')) return;
            const value = Number(shade.querySelector('input').value);
            if (!Number.isFinite(value) || value < 0 || value > 500) { shade.querySelector('.arv-msg').textContent = 'Choose an amount from $0 to $500.'; return; }
            const button = e.target.closest('[data-arv-save]');
            button.disabled = true;
            if (await setReferral(null, value)) closeSheet(shade); else button.disabled = false;
        });
    }

    // ---------- a sheet ----------
    function sheet(id, title, icon, inner, saveText, under = '') {
        if (document.getElementById(id)) return null;
        const shade = document.createElement('div');
        shade.id = id;
        shade.className = 'arv-shade';
        shade.innerHTML = `<div class="arv-sheet" role="dialog" aria-modal="true" aria-labelledby="${id}-title" tabindex="-1"><div class="arv-grab" aria-hidden="true"></div>
            <div class="arv-sheethead"><span class="arv-sheeticon">${svg(icon, 20, 2)}</span><div class="arv-sheetwords"><h3 id="${id}-title">${esc(title)}</h3>${under ? `<p>${esc(under)}</p>` : ''}</div>
                <button type="button" class="arv-iconbtn" data-arv-close aria-label="Close">${svg(ICON.x, 18, 2.4)}</button></div>
            <div class="arv-sheetbody">${inner}</div>
            ${saveText ? `<div class="arv-sheetfoot"><button type="button" class="arv-quiet" data-arv-close>Cancel</button><button type="button" class="arv-save" data-arv-save>${esc(saveText)}</button></div>` : ''}</div>`;
        document.body.appendChild(shade);
        pushLayer(shade, fromHistory => popLayer(shade, fromHistory));
        shade.addEventListener('click', e => { if (e.target === shade || e.target.closest('[data-arv-close]')) closeSheet(shade); });
        shade.querySelector('.arv-sheet').focus({ preventScroll: true });
        return shade;
    }
    const closeSheet = shade => popLayer(shade, false);

    // ================= VACCINE ALERTS =================
    function openVaccines() {
        const el = page('arv-vaccines', 'Vaccine Alerts', 'Expired or due in the next 30 days', drawVaccines);
        if (!el) return;
        el.addEventListener('click', onVaccinesClick);
        void loadAll(true);
    }
    function petFace(pet) {
        const letter = esc(String(pet?.name || '?').trim().charAt(0).toUpperCase() || '?');
        return `<span class="arv-face" data-arv-face="${esc(pet?.id)}">${letter}</span>`;
    }
    function drawVaccines(body) {
        if (V.state === 'missing') { body.innerHTML = `<div class="arv-empty"><strong>One Step First</strong><p>Vaccine Alerts needs a one-time setup. ${setupText}</p></div>`; return; }
        if (V.state === 'error') { body.innerHTML = `<div class="arv-empty"><strong>Couldn’t Load Vaccines</strong><p>${offline() ? 'You’re offline. Connect and try again.' : 'Check your connection and try again.'}</p><button type="button" class="arv-quiet" data-arv-retry>Try Again</button></div>`; return; }
        if (V.state !== 'ready') { body.innerHTML = '<p class="arv-loading" role="status">Loading…</p>'; return; }
        const a = alerts();
        const expired = a.expired.map(({ pet, late }) => {
            const board = boardingFor(pet.client_id);
            return `<div class="arv-card is-bad"><button type="button" class="arv-cardbtn" data-arv-pet="${esc(pet.id)}">${petFace(pet)}
                <span class="arv-cardwords"><strong>${esc(pet.name)}</strong><span class="arv-line">${esc(nameOf(pet.client_id))}</span></span>
                ${board ? `<span class="arv-chip is-bad">Boarding ${esc(pretty(board))}</span>` : ''}</button>
                <span class="arv-line is-bad">${late.map(l => `${esc(l.k.short)} expired ${esc(pretty(l.date))}`).join(' · ')}</span>
                <button type="button" class="arv-blue" data-arv-message="${esc(pet.client_id)}">${svg(ICON.chat, 17, 2.2)}<span>Message ${esc(firstOf(pet.client_id))}</span></button></div>`;
        }).join('');
        const soon = a.soon.length ? `<div class="arv-group">${a.soon.map(s => `<button type="button" class="arv-row" data-arv-pet="${esc(s.pet.id)}">${petFace(s.pet)}
                <span><b>${esc(s.pet.name)} · ${esc(s.k.short)}</b><small>${esc(nameOf(s.pet.client_id))}</small></span><span class="arv-chip is-soon">${esc(pretty(s.date))}</span></button>`).join('')}</div>` : '';
        const photos = a.photos.map(({ pet, waiting }) => `<div class="arv-card"><div class="arv-cardtop">${petFace(pet)}<span class="arv-cardwords"><strong>${esc(pet.name)}</strong>` +
            `<span class="arv-line">${esc(nameOf(pet.client_id))} · ${waiting.length === 1 ? 'photo' : `${waiting.length} photos`} added ${esc(pretty(String(waiting[0].created_at).slice(0, 10)))}</span></span></div>` +
            `<button type="button" class="arv-blueq" data-arv-pet="${esc(pet.id)}">Look at Photo and Add Dates</button></div>`).join('');
        const nothing = !expired && !soon && !photos;
        body.innerHTML = `
            ${expired ? `<p class="arv-label is-bad">Expired</p>${expired}` : ''}
            ${soon ? `<p class="arv-label is-soon">Due Soon</p>${soon}` : ''}
            ${photos ? `<p class="arv-label is-blue">Needs Dates From a Photo</p>${photos}` : ''}
            ${nothing ? '<div class="arv-empty"><strong>All Caught Up</strong><p>No vaccines are expired or due in the next 30 days, and no photos are waiting.</p></div>' : ''}
            ${a.none ? `<p class="arv-foot">${a.none} ${a.none === 1 ? 'pet has' : 'pets have'} no vaccine dates yet. Clients add them in Pets › Vet & Vaccines, or you can on their household page.</p>` : ''}`;
        void paintFaces(body);
    }
    async function paintFaces(root) {
        if (typeof getAdminPetDisplayUrl !== 'function') return;
        for (const el of root.querySelectorAll('[data-arv-face]')) {
            const pet = petOf(el.dataset.arvFace);
            if (!pet?.photo_path) continue;
            try {
                const url = await getAdminPetDisplayUrl(pet);
                if (url && !/default-pet-avatar/.test(url) && el.isConnected) el.innerHTML = `<img src="${esc(url)}" alt="">`;
            } catch (e) { /* keep the letter */ }
        }
    }
    function onVaccinesClick(e) {
        if (e.target.closest('[data-arv-retry]')) { V.state = 'idle'; redraw(); void loadAll(true); return; }
        const msg = e.target.closest('[data-arv-message]');
        if (msg) { void message(msg.dataset.arvMessage); return; }
        const pet = e.target.closest('[data-arv-pet]');
        if (pet) openPet(pet.dataset.arvPet);
    }
    async function message(clientId) {
        while (layers.length) { const top = layers[layers.length - 1]; popLayer(top.el, false); }
        try {
            if (typeof window.openAdminMessaging === 'function') window.openAdminMessaging();
            if (window.PisMessages?.start) await window.PisMessages.start(clientId);
        } catch (error) { toast('Couldn’t open Messages. Try again.'); }
    }

    // ---------- one pet: photos, dates, vet ----------
    const signed = new Map();
    async function signedUrl(path) {
        const kept = signed.get(path);
        if (kept && Date.now() - kept.at < 50 * 60 * 1000) return kept.url;
        const { data, error } = await supabaseClient.storage.from(BUCKET).createSignedUrl(path, 3600);
        if (error) throw error;
        signed.set(path, { url: data.signedUrl, at: Date.now() });
        return data.signedUrl;
    }
    function openPet(petId) {
        const pet = petOf(petId);
        if (!pet || !isOwner()) return;
        const row = V.shots.get(String(pet.id)) || {};
        const vet = V.vets.get(pet.client_id) || {};
        const mine = V.records.filter(r => String(r.pet_id) === String(pet.id));
        const today = todayIso();
        const photoBox = mine.length ? `<div class="arv-photos">${mine.map(r => `<button type="button" class="arv-photo" data-arv-photo="${esc(r.storage_path)}" aria-label="Open the record photo added ${esc(pretty(String(r.created_at).slice(0, 10)))}">` +
            `${/\.pdf$/i.test(r.storage_path) ? svg(ICON.doc, 26) : ''}<small>${esc(pretty(String(r.created_at).slice(0, 10)))}${r.dates_added_at ? '' : ' · New'}</small></button>`).join('')}</div>` : '';
        const dates = KINDS.map(k => {
            const s = statusOf(row[`${k.key}_until`], today);
            return `<div class="arv-field"><label for="arv-${k.key}">${esc(k.long)} Good Until ${s === 'expired' ? '<em class="is-bad">Expired</em>' : s === 'soon' ? '<em class="is-soon">Due Soon</em>' : ''}</label>` +
                `<input id="arv-${k.key}" type="date" data-arv-date="${k.key}" value="${esc(row[`${k.key}_until`] || '')}" min="2000-01-01" max="2099-12-31"></div>`;
        }).join('');
        const phone = String(vet.vet_phone || '').replace(/[^\d+]/g, '');
        const shade = sheet('arv-pet', 'Vet & Vaccines', ICON.shield, `
            ${photoBox ? `<p class="arv-sublabel">Record Photos From ${esc(firstOf(pet.client_id))}</p>${photoBox}` : ''}
            ${dates}
            <div class="arv-field"><label for="arv-vetname">Vet Clinic</label><input id="arv-vetname" type="text" maxlength="80" value="${esc(vet.vet_name || '')}" placeholder="Clinic name"></div>
            <div class="arv-field"><label for="arv-vetphone">Vet Phone ${phone.length >= 7 ? `<a class="arv-call" href="tel:${esc(phone)}">${svg(ICON.phone, 14, 2.4)}Call</a>` : ''}</label><input id="arv-vetphone" type="tel" maxlength="30" value="${esc(vet.vet_phone || '')}" placeholder="(972) 555-0100"></div>
            <button type="button" class="arv-blue" data-arv-message="${esc(pet.client_id)}">${svg(ICON.chat, 17, 2.2)}<span>Message ${esc(firstOf(pet.client_id))}</span></button>
            <p class="arv-msg" role="alert"></p>`, 'Save', `For ${pet.name} · ${nameOf(pet.client_id)}`);
        if (!shade) return;
        void (async () => {
            for (const el of shade.querySelectorAll('[data-arv-photo]')) {
                if (/\.pdf$/i.test(el.dataset.arvPhoto)) continue;
                try { const url = await signedUrl(el.dataset.arvPhoto); if (el.isConnected) el.style.backgroundImage = `url("${url.replace(/"/g, '%22')}")`; } catch (e) { /* plain tile */ }
            }
        })();
        shade.addEventListener('click', async e => {
            const photo = e.target.closest('[data-arv-photo]');
            if (photo) { void viewPhoto(photo.dataset.arvPhoto); return; }
            const msg = e.target.closest('[data-arv-message]');
            if (msg) { void message(msg.dataset.arvMessage); return; }
            const save = e.target.closest('[data-arv-save]');
            if (save) await savePet(shade, pet, save);
        });
    }
    async function viewPhoto(path) {
        try {
            const url = await signedUrl(path);
            if (/\.pdf$/i.test(path)) { window.open(url, '_blank', 'noopener'); return; }
            const view = document.createElement('div');
            view.className = 'arv-view';
            view.setAttribute('role', 'dialog');
            view.setAttribute('aria-label', 'Vaccine record');
            view.innerHTML = `<img src="${esc(url)}" alt="Vaccine record"><button type="button" class="arv-iconbtn" aria-label="Close">${svg(ICON.x, 18, 2.4)}</button>`;
            document.body.appendChild(view);
            pushLayer(view, fromHistory => popLayer(view, fromHistory));
            view.addEventListener('click', () => popLayer(view, false));
        } catch (e) { toast('That photo couldn’t open. Try again.'); }
    }
    async function savePet(shade, pet, button) {
        const msg = shade.querySelector('.arv-msg');
        const row = V.shots.get(String(pet.id)) || {};
        const next = {};
        let changed = false;
        for (const k of KINDS) {
            const value = shade.querySelector(`[data-arv-date="${k.key}"]`)?.value || null;
            if (value && !/^20\d\d-\d\d-\d\d$/.test(value)) { msg.textContent = `Check the ${k.short} date.`; return; }
            next[`${k.key}_until`] = value;
            if ((row[`${k.key}_until`] || null) !== value) changed = true;
        }
        const waiting = V.records.some(r => String(r.pet_id) === String(pet.id) && !r.dates_added_at);
        const vet = V.vets.get(pet.client_id) || {};
        const vetName = shade.querySelector('#arv-vetname').value.trim();
        const vetPhone = shade.querySelector('#arv-vetphone').value.trim();
        const vetChanged = vetName !== (vet.vet_name || '') || vetPhone !== (vet.vet_phone || '');
        if (!changed && !vetChanged && !waiting) { closeSheet(shade); return; }
        button.disabled = true;
        busy = true;
        msg.textContent = '';
        try {
            if (changed || waiting) {
                const { data, error } = await supabaseClient.from('pet_vaccines').upsert({ pet_id: Number(pet.id), client_id: pet.client_id, ...next }, { onConflict: 'pet_id' })
                    .select('pet_id, client_id, rabies_until, dhpp_until, bordetella_until, updated_at').single();
                if (error) throw error;
                V.shots.set(String(pet.id), data);
                V.records.forEach(r => { if (String(r.pet_id) === String(pet.id) && !r.dates_added_at) r.dates_added_at = new Date().toISOString(); });
            }
            if (vetChanged) {
                const { data, error } = await supabaseClient.from('client_vets').upsert({ client_id: pet.client_id, vet_name: vetName || null, vet_phone: vetPhone || null }, { onConflict: 'client_id' })
                    .select('client_id, vet_name, vet_phone').single();
                if (error) throw error;
                V.vets.set(pet.client_id, data);
            }
            busy = false;
            closeSheet(shade);
            toast(`Saved ${pet.name}’s vaccines`);
            updateCards();
            redraw();
            paintHouseholds(true);
        } catch (error) {
            msg.textContent = offline() ? 'You’re offline. Connect and try again.' : `Couldn’t save: ${error?.message || 'please try again.'}`;
            button.disabled = false;
        } finally {
            busy = false;
        }
    }

    // ================= HOUSEHOLD PAGE =================
    function petBlock(pet) {
        if (V.state !== 'ready') return '';
        const row = V.shots.get(String(pet.id)) || {};
        const vet = V.vets.get(pet.client_id) || {};
        const today = todayIso();
        const editBtn = isOwner() ? `<button type="button" data-arv-pet="${esc(pet.id)}">Edit</button>` : '';
        const anyDate = KINDS.some(k => row[`${k.key}_until`]);
        if (!anyDate && !vet.vet_name && !vet.vet_phone) {      // nothing yet: one short line
            const photo = V.records.some(r => String(r.pet_id) === String(pet.id) && !r.dates_added_at);
            return `<div class="arv-hh is-empty" data-arv-hh="${esc(pet.id)}"><div class="arv-hhtop"><span>Vet &amp; Vaccines</span>${photo ? '<em class="is-photo">Photo to check</em>' : '<em>Nothing added yet</em>'}${editBtn}</div></div>`;
        }
        const parts = !anyDate ? '<span class="arv-hhshot is-none">Vaccine dates not added yet</span>' : KINDS.map(k => {
            const date = row[`${k.key}_until`];
            const s = statusOf(date, today);
            const text = s === 'none' ? `${k.short}: not added` : s === 'expired' ? `${k.short} expired ${pretty(date)}` : s === 'soon' ? `${k.short} due ${pretty(date)}` : `${k.short} ✓ ${pretty(date, true)}`;
            return `<span class="arv-hhshot is-${s}">${esc(text)}</span>`;
        }).join('');
        const phone = String(vet.vet_phone || '').replace(/[^\d+]/g, '');
        const vetLine = vet.vet_name || vet.vet_phone
            ? `<span class="arv-hhvet">${esc(vet.vet_name || 'Vet')}${vet.vet_phone ? ` · ${phone.length >= 7 ? `<a href="tel:${esc(phone)}">${esc(vet.vet_phone)}</a>` : esc(vet.vet_phone)}` : ''}</span>` : '<span class="arv-hhvet is-none">No vet added yet</span>';
        return `<div class="arv-hh" data-arv-hh="${esc(pet.id)}"><div class="arv-hhtop"><span>Vet &amp; Vaccines</span>${editBtn}</div>${vetLine}<div class="arv-hhshots">${parts}</div></div>`;
    }
    function paintHouseholds(force = false) {
        for (const card of document.querySelectorAll('[data-arv-hhpet]')) {
            const pet = petOf(card.dataset.arvHhpet);
            if (!pet) continue;
            const html = petBlock(pet);
            const old = card.querySelector('.arv-hh');
            const key = html;
            if (old && !force && old.dataset.key === key) continue;
            old?.remove();
            if (!html) continue;
            card.insertAdjacentHTML('beforeend', html);
            card.querySelector('.arv-hh').dataset.key = key;
        }
    }
    if (typeof window.buildAdminClientPetCard === 'function') {
        const original = window.buildAdminClientPetCard;
        window.buildAdminClientPetCard = async function (pet) {
            const html = await original.apply(this, arguments);
            try {
                if (!isStaff() || typeof html !== 'string') return html;
                return html.replace(/<article\b/, `<article data-arv-hhpet="${esc(pet?.id)}"`).replace(/<\/article>\s*$/, `${petBlock(pet)}</article>`);
            } catch (e) { return html; }
        };
    }
    document.addEventListener('click', e => {
        const edit = e.target.closest?.('.arv-hh [data-arv-pet]');
        if (edit) { e.preventDefault(); e.stopPropagation(); openPet(edit.dataset.arvPet); }
    }, true);

    const css = `
    body.arv-open { overflow: hidden; }
    .arv-page { position: fixed; inset: 0; z-index: 10060; display: flex; justify-content: center; background: rgba(15, 35, 55, .45); }
    .arv-screen { width: 100%; max-width: 560px; height: 100%; display: flex; flex-direction: column; background: #f3f6fa; color: #13233a; font-family: inherit; }
    @media (min-width: 701px) { .arv-page { align-items: center; padding: 24px; } .arv-screen { height: auto; max-height: 92vh; border-radius: 22px; overflow: hidden; } }
    .arv-head { display: flex; align-items: center; gap: 12px; padding: calc(env(safe-area-inset-top, 0px) + 14px) 16px 14px; background: #fff; border-bottom: 1px solid #e4ebf3; }
    .arv-headwords { flex: 1 1 auto; min-width: 0; }
    .arv-head h2 { margin: 0; font-size: 22px; line-height: 27px; font-weight: 800; color: #13233a; }
    .arv-head p { margin: 1px 0 0; font-size: 13.5px; line-height: 18px; font-weight: 600; color: #5b6b80; }
    .arv-iconbtn { all: unset; flex: 0 0 44px; width: 44px; height: 44px; box-sizing: border-box; display: flex; align-items: center; justify-content: center; border: 1px solid #c9d9ea; border-radius: 14px; background: #fff; color: #1b6fb3; cursor: pointer; }
    .arv-body { flex: 1 1 auto; overflow-y: auto; -webkit-overflow-scrolling: touch; padding: 16px 16px calc(env(safe-area-inset-bottom, 0px) + 24px); display: flex; flex-direction: column; gap: 10px; }
    .arv-body > * { flex-shrink: 0; }
    .arv-iconbtn:focus-visible, .arv-row:focus-visible, .arv-cardbtn:focus-visible, .arv-blue:focus-visible, .arv-blueq:focus-visible, .arv-quiet:focus-visible, .arv-save:focus-visible, .arv-photo:focus-visible, .arv-hh button:focus-visible { outline: 3px solid rgba(31, 116, 190, .4); outline-offset: 2px; }
    .arv-label { margin: 10px 4px 0; font-size: 11.5px; line-height: 16px; font-weight: 800; letter-spacing: .1em; text-transform: uppercase; color: #5b6b80; }
    .arv-label.is-bad { color: #b42335; } .arv-label.is-soon { color: #8a5a10; } .arv-label.is-blue { color: #1b6fb3; }
    .arv-group { background: #fff; border: 1px solid #dce5ef; border-radius: 18px; overflow: hidden; }
    .arv-group > * + * { border-top: 1px solid #e9eef4; }
    .arv-row { all: unset; box-sizing: border-box; display: flex; align-items: center; gap: 10px; width: 100%; min-height: 56px; padding: 10px 14px; cursor: pointer; }
    div.arv-row { cursor: default; }
    .arv-row > span:not(.arv-face):not(.arv-chip) { flex: 1 1 auto; min-width: 0; display: flex; flex-direction: column; }
    .arv-row b { font-size: 16px; font-weight: 700; color: #13233a; white-space: nowrap; overflow: hidden; }
    .arv-row small { font-size: 13.5px; font-weight: 500; color: #5b6b80; }
    .arv-row > em { flex: 0 0 auto; font-style: normal; font-size: 16px; font-weight: 700; color: #13233a; white-space: nowrap; }
    .arv-row > svg { flex: 0 0 auto; color: #8ea1b5; }
    .arv-tile { flex: 0 0 40px; width: 40px; height: 40px; border-radius: 12px; display: flex; align-items: center; justify-content: center; }
    .arv-tile.is-orange { background: #fff1df; color: #d7701a; }
    .arv-switch { position: relative; flex: 0 0 auto; display: inline-flex; cursor: pointer; }
    .arv-switch input { position: absolute; inset: 0; width: 100%; height: 100%; margin: 0; opacity: 0; cursor: pointer; }
    .arv-switch > span { width: 50px; height: 30px; border-radius: 999px; background: #cdd7e2; position: relative; transition: background-color .15s ease; }
    .arv-switch > span::after { content: ""; position: absolute; top: 3px; left: 3px; width: 24px; height: 24px; border-radius: 50%; background: #fff; box-shadow: 0 1px 3px rgba(19, 35, 58, .3); transition: transform .15s ease; }
    .arv-switch input:checked + span { background: linear-gradient(135deg, #1f74be, #17609f); }
    .arv-switch input:checked + span::after { transform: translateX(20px); }
    .arv-switch input:focus-visible + span { outline: 3px solid rgba(31, 116, 190, .4); outline-offset: 2px; }
    .arv-stats { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); background: #fff; border: 1px solid #dce5ef; border-radius: 18px; padding: 12px 0; }
    .arv-stats > div { display: flex; flex-direction: column; align-items: center; gap: 2px; min-width: 0; }
    .arv-stats > div + div { border-left: 1px solid #e9eef4; }
    .arv-stats b { font-size: 24px; font-weight: 900; color: #13233a; } .arv-stats b.is-green { color: #1e7a43; }
    .arv-stats span { font-size: 12.5px; font-weight: 600; color: #5b6b80; white-space: nowrap; }
    .arv-card { display: flex; flex-direction: column; gap: 6px; padding: 14px; background: #fff; border: 1px solid #dce5ef; border-radius: 18px; }
    .arv-card.is-bad { border-color: #f3c9cf; }
    .arv-cardtop, .arv-cardbtn { display: flex; align-items: center; gap: 10px; }
    .arv-cardbtn { all: unset; box-sizing: border-box; display: flex; align-items: center; gap: 10px; cursor: pointer; border-radius: 12px; }
    .arv-cardtop > strong { flex: 1 1 auto; min-width: 0; font-size: 17px; font-weight: 800; color: #13233a; }
    .arv-cardwords { flex: 1 1 auto; min-width: 0; display: flex; flex-direction: column; }
    .arv-cardwords strong { font-size: 17px; font-weight: 800; color: #13233a; }
    .arv-line { font-size: 14px; line-height: 19px; font-weight: 500; color: #5b6b80; }
    .arv-line b { color: #13233a; font-weight: 700; }
    .arv-line.is-bad { color: #b42335; font-weight: 600; }
    .arv-chip { flex: 0 0 auto; border-radius: 8px; padding: 5px 8px; font-size: 12.5px; font-weight: 800; white-space: nowrap; }
    .arv-chip.is-ok { background: #e3f5ea; color: #1e7a43; } .arv-chip.is-wait, .arv-chip.is-soon { background: #fff1d6; color: #7a4f0c; } .arv-chip.is-bad { background: #fde3e6; color: #b42335; }
    .arv-face { flex: 0 0 40px; width: 40px; height: 40px; border-radius: 50%; overflow: hidden; display: flex; align-items: center; justify-content: center; background: #e6f1fc; color: #1b6fb3; font-weight: 800; font-size: 16px; }
    .arv-face img { width: 100%; height: 100%; object-fit: cover; }
    .arv-blue { all: unset; box-sizing: border-box; margin-top: 4px; height: 46px; display: flex; align-items: center; justify-content: center; gap: 8px; border-radius: 13px; background: #236bc1; color: #fff; font-size: 15px; font-weight: 700; cursor: pointer; }
    .arv-blueq { all: unset; box-sizing: border-box; margin-top: 4px; height: 46px; display: flex; align-items: center; justify-content: center; border: 1.5px solid #c9e0f7; border-radius: 13px; background: #eef6fd; color: #1d4f86; font-size: 15px; font-weight: 700; cursor: pointer; }
    .arv-empty { padding: 20px 16px; background: #fff; border: 1px solid #dce5ef; border-radius: 18px; text-align: center; }
    .arv-empty strong { display: block; font-size: 17px; font-weight: 800; color: #13233a; }
    .arv-empty p { margin: 6px 0 0; font-size: 14px; line-height: 20px; font-weight: 600; color: #5b6b80; }
    .arv-empty .arv-quiet { margin-top: 12px; }
    .arv-loading { margin: 12px 4px; font-size: 14px; font-weight: 700; color: #5b6b80; }
    .arv-foot { margin: 4px 6px 0; font-size: 13px; line-height: 19px; font-weight: 600; color: #5b6b80; }
    .arv-quiet { all: unset; box-sizing: border-box; display: inline-flex; align-items: center; justify-content: center; height: 50px; padding: 0 18px; border: 1px solid #c9d9ea; border-radius: 14px; background: #fff; color: #1b6fb3; font-size: 16px; font-weight: 800; cursor: pointer; }
    .arv-shade { position: fixed; inset: 0; z-index: 10062; display: flex; align-items: flex-end; justify-content: center; background: rgba(15, 35, 55, .45); }
    .arv-sheet { width: 100%; max-width: 560px; max-height: calc(100% - env(safe-area-inset-top, 0px) - 24px); display: flex; flex-direction: column; background: #fff; color: #13233a; border-radius: 24px 24px 0 0; box-shadow: 0 -10px 30px rgba(19, 35, 58, .18); font-family: inherit; outline: none; }
    @media (min-width: 701px) { .arv-shade { align-items: center; padding: 24px; } .arv-sheet { border-radius: 22px; max-height: 92vh; } .arv-grab { display: none; } }
    .arv-grab { width: 40px; height: 5px; margin: 8px auto 0; border-radius: 3px; background: #d5dee8; flex: 0 0 auto; }
    .arv-sheethead { display: flex; align-items: center; gap: 10px; padding: 10px 16px 12px; border-bottom: 1px solid #e4ebf3; }
    .arv-sheeticon { flex: 0 0 38px; width: 38px; height: 38px; border-radius: 11px; display: flex; align-items: center; justify-content: center; background: #fde8ea; color: #c93a4a; }
    .arv-sheetwords { flex: 1 1 auto; min-width: 0; }
    .arv-sheetwords h3 { margin: 0; font-size: 19px; line-height: 24px; font-weight: 800; color: #13233a; white-space: nowrap; overflow: hidden; }
    .arv-sheetwords p { margin: 1px 0 0; font-size: 13.5px; font-weight: 600; color: #5b6b80; white-space: nowrap; overflow: hidden; }
    .arv-sheetbody { flex: 1 1 auto; overflow-y: auto; -webkit-overflow-scrolling: touch; padding: 14px 16px 16px; display: flex; flex-direction: column; gap: 12px; background: #f3f6fa; }
    .arv-sheetfoot { display: flex; gap: 8px; padding: 12px 16px calc(env(safe-area-inset-bottom, 0px) + 12px); border-top: 1px solid #e4ebf3; background: #fff; }
    .arv-sheetfoot .arv-quiet { flex: 1 1 0; }
    .arv-save { all: unset; box-sizing: border-box; flex: 1.9 1 0; display: flex; align-items: center; justify-content: center; height: 50px; border-radius: 14px; background: linear-gradient(135deg, #1f74be, #17609f); color: #fff; font-size: 16px; font-weight: 800; cursor: pointer; }
    .arv-save:disabled { opacity: .6; }
    .arv-help { margin: 0 2px; font-size: 14px; line-height: 20px; font-weight: 600; color: #5b6b80; }
    .arv-field { display: flex; flex-direction: column; gap: 6px; }
    .arv-field label { display: flex; align-items: center; gap: 8px; font-size: 14.5px; font-weight: 700; color: #13233a; }
    .arv-field label em { font-style: normal; font-size: 12px; font-weight: 800; border-radius: 7px; padding: 2px 6px; }
    .arv-field label em.is-bad { background: #fde3e6; color: #b42335; } .arv-field label em.is-soon { background: #fff1d6; color: #7a4f0c; }
    .arv-field input { box-sizing: border-box; width: 100%; height: 48px; margin: 0; padding: 0 12px; border: 1px solid #c9d9ea; border-radius: 12px; background: #fff; color: #13233a; font: inherit; font-size: 16px; font-weight: 600; -webkit-appearance: none; appearance: none; }
    .arv-money { display: flex; align-items: center; gap: 6px; height: 48px; padding: 0 12px; border: 1px solid #c9d9ea; border-radius: 12px; background: #fff; }
    .arv-money span { font-size: 18px; font-weight: 800; color: #5b6b80; }
    .arv-money input { border: 0; height: 100%; padding: 0; font-size: 18px; font-weight: 800; }
    .arv-call { margin-left: auto; display: inline-flex; align-items: center; gap: 4px; color: #1e6b3b; font-size: 13.5px; font-weight: 800; text-decoration: none; }
    .arv-sublabel { margin: 0 2px; font-size: 13px; font-weight: 800; color: #5b6b80; }
    .arv-photos { display: flex; gap: 10px; overflow-x: auto; padding-bottom: 2px; }
    .arv-photo { all: unset; box-sizing: border-box; position: relative; flex: 0 0 auto; width: 92px; height: 116px; border-radius: 12px; border: 1px solid #c9d9ea; background: #fff center / cover no-repeat; display: flex; align-items: center; justify-content: center; color: #8ea1b5; cursor: pointer; overflow: hidden; }
    .arv-photo small { position: absolute; left: 0; right: 0; bottom: 0; padding: 3px 6px; background: rgba(19, 35, 58, .72); color: #fff; font-size: 11.5px; font-weight: 700; text-align: center; white-space: nowrap; }
    .arv-msg { margin: 0; font-size: 14px; font-weight: 700; color: #8b2518; }
    .arv-msg:empty { display: none; }
    .arv-view { position: fixed; inset: 0; z-index: 10070; display: flex; align-items: center; justify-content: center; background: rgba(8, 18, 30, .92); }
    .arv-view img { max-width: 94vw; max-height: 86vh; border-radius: 10px; }
    .arv-view .arv-iconbtn { position: absolute; top: calc(12px + env(safe-area-inset-top, 0px)); right: 14px; }
    .arv-toast { position: fixed; left: 50%; bottom: calc(90px + env(safe-area-inset-bottom, 0px)); transform: translateX(-50%); z-index: 10080; width: max-content; max-width: calc(100vw - 32px); box-sizing: border-box; padding: 12px 18px; border-radius: 14px; background: #173a4d; color: #fff; font-family: inherit; font-size: 15px; font-weight: 700; line-height: 1.3; box-shadow: 0 6px 20px rgba(0, 0, 0, .25); text-align: center; }
    /* household page */
    .arv-hh { margin-top: 10px; padding: 10px 12px; border-radius: 12px; background: #f6f9fc; border: 1px solid #e4ebf3; display: flex; flex-direction: column; gap: 6px; }
    .arv-hhtop { display: flex; align-items: center; gap: 8px; }
    .arv-hh.is-empty { padding: 6px 8px 6px 12px; }
    .arv-hhtop > em { flex: 0 0 auto; font-style: normal; font-size: 14px; font-weight: 600; color: #8a98a8; white-space: nowrap; }
    .arv-hhtop > em.is-photo { color: #1b6fb3; font-weight: 700; }
    .arv-hhtop > span { flex: 1 1 auto; font-size: 12px; font-weight: 800; letter-spacing: .06em; text-transform: uppercase; color: #5b6b80; }
    .arv-hhtop > button { all: unset; box-sizing: border-box; height: 34px; padding: 0 12px; border: 1px solid #c9d9ea; border-radius: 10px; background: #fff; color: #1b6fb3; font-size: 14px; font-weight: 800; cursor: pointer; }
    .arv-hhvet { font-size: 14.5px; font-weight: 700; color: #13233a; }
    .arv-hhvet.is-none { color: #8a98a8; font-weight: 600; }
    .arv-hhvet a { color: #1b6fb3; text-decoration: none; }
    .arv-hhshots { display: flex; flex-wrap: wrap; gap: 6px; }
    .arv-hhshot { border-radius: 8px; padding: 4px 8px; font-size: 12.5px; font-weight: 700; background: #eef3f8; color: #3a5068; }
    .arv-hhshot.is-ok { background: #e3f5ea; color: #1e7a43; } .arv-hhshot.is-soon { background: #fff1d6; color: #7a4f0c; } .arv-hhshot.is-expired { background: #fde3e6; color: #b42335; } .arv-hhshot.is-none { color: #8a98a8; }`;

    function init() {
        if (!document.getElementById('arv-css')) {
            const st = document.createElement('style');
            st.id = 'arv-css';
            st.textContent = css;
            document.head.appendChild(st);
        }
        let queued = false;
        const run = () => {
            queued = false;
            if (!isStaff()) return;
            if (!isOwner()) { document.querySelectorAll('#admin-open-refer, #admin-open-vaccines').forEach(el => el.remove()); }
            else { mountCards(); updateCards(); }      // the counts follow the pets and visits as they load
            if (R.state === 'idle' || V.state === 'idle') void loadAll(true);
            paintHouseholds();
        };
        const queue = () => { if (!queued) { queued = true; requestAnimationFrame(run); } };
        new MutationObserver(queue).observe(document.body, { childList: true, subtree: true });
        document.addEventListener('visibilitychange', () => { if (!document.hidden && isStaff()) void loadAll(); });
        queue();
    }
    window.PisAdminRefer = { loadAll, openRefer, openVaccines, openPet, get R() { return R; }, get V() { return V; } };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
    else init();
})();
