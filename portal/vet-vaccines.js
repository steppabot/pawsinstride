/* Paws in Stride: Vet & Vaccines (clients). Load on dashboard.html after client-polish.js.
   - Pets: a "Vet & Vaccines" row under Care Notes, with Due Soon / Expired / Up to Date. It opens the pet's vet (with Call),
     Rabies, DHPP and Bordetella with their dates, and any record photos. Update Vaccines: add a photo of the record (the
     easy way: Paws in Stride fills in the dates) or type the dates, and the family's vet.
   - Home: a reminder from 14 days before a vaccine is due, or once it has expired (X hides it for a week).
   - Booking boarding: a note when a pet's vaccines aren't up to date through pickup. It never stops the booking.
   Saved in client_vets, pet_vaccines, pet_vaccine_records and the private pet-records storage
   (9-paws-refer-and-vaccines.sql); until that has been run, none of this shows. */
(() => {
    'use strict';
    if (window.PisVaccines) return;
    const BUCKET = 'pet-records';
    const KINDS = [
        { key: 'rabies', long: 'Rabies', short: 'Rabies' },
        { key: 'dhpp', long: 'DHPP (Distemper)', short: 'DHPP' },
        { key: 'bordetella', long: 'Bordetella (Kennel Cough)', short: 'Bordetella' }
    ];
    const SOON = 30;        // days: "Due Soon" on the pet
    const HOME = 14;        // days: the reminder on Home
    const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
    const isMissing = e => ['PGRST202', 'PGRST205', '42883', '42P01'].includes(String(e?.code || '')) ||
        /could not find the table|does not exist|schema cache/i.test(String(e?.message || ''));
    const svg = (inner, size = 20, width = 2) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;
    const ICON = {
        shield: '<path d="M12 3.5l7 2.6v5.4c0 4.4-3 7.6-7 9-4-1.4-7-4.6-7-9V6.1z"/><path d="M12 8.5v6M9 11.5h6"/>',
        clinic: '<path d="M4 20V9l8-5 8 5v11z"/><path d="M12 10v6M9 13h6"/>',
        phone: '<path d="M5 4h3.5l1.8 4.5-2.3 1.4a11 11 0 0 0 6.1 6.1l1.4-2.3L20 15.5V19a1.5 1.5 0 0 1-1.6 1.5A16 16 0 0 1 3.5 5.6 1.5 1.5 0 0 1 5 4z"/>',
        camera: '<path d="M4 8.5A1.5 1.5 0 0 1 5.5 7h2.2l1.5-2h5.6l1.5 2h2.2A1.5 1.5 0 0 1 20 8.5v9a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 17.5z"/><circle cx="12" cy="13" r="3.3"/>',
        doc: '<path d="M7 3.5h7l4 4V20a.5.5 0 0 1-.5.5h-10A.5.5 0 0 1 7 20z"/><path d="M14 3.5V8h4M9.5 12h5M9.5 15.5h5"/>',
        info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 7.6v.4"/>',
        x: '<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>',
        chev: '<path d="M9 6l6 6-6 6"/>',
        check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>'
    };

    // ---------- dates (Texas) ----------
    const todayIso = () => {
        try { return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()); }
        catch (e) { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }
    };
    const dayNum = iso => { const [y, m, d] = String(iso).slice(0, 10).split('-').map(Number); return Date.UTC(y, m - 1, d) / 86400000; };
    const between = (a, b) => Math.round(dayNum(b) - dayNum(a));
    const addDays = (iso, n) => new Date((dayNum(iso) + n) * 86400000).toISOString().slice(0, 10);
    const pretty = (iso, year = 'auto') => {
        const d = new Date(`${String(iso).slice(0, 10)}T12:00:00`);
        const withYear = year === true || (year === 'auto' && String(iso).slice(0, 4) !== todayIso().slice(0, 4));
        return d.toLocaleDateString('en-US', withYear ? { month: 'short', day: 'numeric', year: 'numeric' } : { month: 'short', day: 'numeric' });
    };

    // ---------- data ----------
    let vet = null;                 // { vet_name, vet_phone }
    let shots = new Map();          // pet id -> pet_vaccines row
    let records = [];               // pet_vaccine_records rows
    let state = 'idle';             // idle | loading | ready | off
    let loadedAt = 0;
    const db = () => (typeof supabaseClient !== 'undefined' ? supabaseClient : null);
    const uid = () => (typeof currentUser !== 'undefined' && currentUser?.id) || null;
    const pets = () => (typeof currentPets !== 'undefined' && Array.isArray(currentPets) ? currentPets : []).filter(p => p && p.id != null);
    const petOf = id => pets().find(p => String(p.id) === String(id)) || null;
    const nameOf = id => String(petOf(id)?.name || 'Your Pet').trim() || 'Your Pet';
    const familyWords = () => {
        const names = pets().map(p => String(p.name || '').trim()).filter(Boolean);
        return names.length < 2 ? (names[0] || 'your pets') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
    };

    async function load(force = false) {
        if (!db() || !uid() || state === 'loading' || state === 'off') return;
        if (!force && state === 'ready' && Date.now() - loadedAt < 60000) return;
        const first = state !== 'ready';
        if (first) state = 'loading';
        try {
            const me = uid();
            const [a, b, c] = await Promise.all([
                db().from('client_vets').select('vet_name, vet_phone').eq('client_id', me).maybeSingle(),
                db().from('pet_vaccines').select('pet_id, rabies_until, dhpp_until, bordetella_until').eq('client_id', me),
                db().from('pet_vaccine_records').select('id, pet_id, storage_path, created_at, dates_added_at').eq('client_id', me).order('created_at', { ascending: false })
            ]);
            const error = a.error || b.error || c.error;
            if (error) throw error;
            vet = a.data || null;
            shots = new Map((b.data || []).map(row => [String(row.pet_id), row]));
            records = c.data || [];
            state = 'ready';
            loadedAt = Date.now();
        } catch (error) {
            if (isMissing(error)) state = 'off';
            else { state = first ? 'idle' : 'ready'; console.warn('Vet & Vaccines:', error?.message || error); }
        }
        drawAll();
    }

    // ---------- how a pet is doing ----------
    function statusOf(date, today = todayIso()) {
        if (!date) return 'none';
        const left = between(today, date);
        if (left < 0) return 'expired';
        if (left <= SOON) return 'soon';
        return 'ok';
    }
    function summary(petId) {
        const row = shots.get(String(petId));
        const each = KINDS.map(k => statusOf(row?.[`${k.key}_until`]));
        if (each.every(s => s === 'none')) return 'none';
        if (each.includes('expired')) return 'expired';
        if (each.includes('soon')) return 'soon';
        if (each.includes('none')) return 'some';
        return 'ok';
    }
    const CHIP = { expired: ['is-bad', 'Expired'], soon: ['is-soon', 'Due Soon'], ok: ['is-ok', 'Up to Date'] };
    function chip(kind) { const c = CHIP[kind]; return c ? `<span class="prv-chip ${c[0]}">${c[1]}</span>` : ''; }

    const CSS = `
    .prv-tile { background: #FDE8EA !important; color: #C93A4A !important; }
    .pis-cp-prow .prv-chip { margin-left: 4px; }
    .prv-chip { flex: none; border-radius: 9px; padding: 5px 8px; font: 800 12.5px/1.2 -apple-system, system-ui, sans-serif; white-space: nowrap; }
    .prv-chip.is-ok { background: #E3F5EA; color: #1E7A43; }
    .prv-chip.is-soon { background: #FFE9C2; color: #7A4F0C; }
    .prv-chip.is-bad { background: #FDE3E6; color: #B42335; }
    .prv-chip.is-none { background: #EEF2F6; color: #51677F; }
    .prv-shade { position: fixed; inset: 0; z-index: 5600; display: flex; align-items: flex-end; justify-content: center; background: rgba(13,30,48,.48); -webkit-tap-highlight-color: transparent; }
    .prv-sheet { box-sizing: border-box; width: 100%; max-width: 560px; max-height: calc(100% - env(safe-area-inset-top, 0px) - 30px); display: flex; flex-direction: column; background: #F4F8FB; border-radius: 26px 26px 0 0; box-shadow: 0 -10px 30px rgba(13,30,48,.24); color: #14304F; font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", Roboto, sans-serif; animation: prv-up .22s ease-out; outline: none; }
    @keyframes prv-up { from { transform: translateY(26px); opacity: .4; } to { transform: none; opacity: 1; } }
    @media (prefers-reduced-motion: reduce) { .prv-sheet { animation: none; } }
    @media (min-width: 1024px) { .prv-shade { align-items: center; padding: 24px; } .prv-sheet { border-radius: 24px; max-height: calc(100vh - 80px); } .prv-grab { display: none; } }
    .prv-grab { flex: none; width: 40px; height: 5px; margin: 8px auto 0; border-radius: 3px; background: #D5DFE9; }
    .prv-head { flex: none; display: flex; align-items: center; gap: 12px; padding: 12px 16px 10px; }
    .prv-head > i { flex: none; width: 44px; height: 44px; border-radius: 14px; display: grid; place-items: center; background: #FDE8EA; color: #C93A4A; }
    .prv-head > div { flex: 1 1 auto; min-width: 0; }
    .prv-head strong { display: block; font: 600 23px/1.15 "Fredoka", ui-rounded, system-ui, sans-serif; color: #14304F; white-space: nowrap; overflow: hidden; }
    .prv-head span { display: block; margin-top: 1px; font: 600 15px/1.25 -apple-system, system-ui, sans-serif; color: #51677F; white-space: nowrap; overflow: hidden; }
    .prv-x { all: unset; flex: none; box-sizing: border-box; width: 44px; height: 44px; display: grid; place-items: center; border-radius: 14px; background: #fff; border: 1px solid #DCE6EF; color: #14304F; cursor: pointer; }
    .prv-body { flex: 1 1 auto; min-height: 0; overflow-y: auto; overscroll-behavior: contain; -webkit-overflow-scrolling: touch; padding: 0 14px 16px; display: flex; flex-direction: column; gap: 12px; }
    .prv-foot { flex: none; padding: 10px 14px calc(12px + env(safe-area-inset-bottom, 0px)); background: #F4F8FB; }
    .prv-body > * { flex-shrink: 0; }
    .prv-box { background: #fff; border: 1px solid #E3EAF1; border-radius: 20px; overflow: hidden; }
    .prv-band { padding: 11px 16px; background: #FFF3E0; border-bottom: 1px solid #F6DFBE; font: 600 17px/1.2 "Fredoka", ui-rounded, system-ui, sans-serif; color: #14304F; }
    .prv-line { display: flex; align-items: center; gap: 12px; padding: 12px 16px; }
    .prv-line + .prv-line { border-top: 1px solid #EEF2F6; }
    .prv-line > i { flex: none; width: 42px; height: 42px; border-radius: 13px; display: grid; place-items: center; background: #FDE8EA; color: #C93A4A; }
    .prv-line > div { flex: 1 1 auto; min-width: 0; }
    .prv-line b { display: block; font-size: 16px; font-weight: 800; line-height: 1.3; white-space: nowrap; overflow: hidden; }
    .prv-line small { display: block; font-size: 14px; font-weight: 600; line-height: 1.35; color: #51677F; }
    .prv-line small.is-soon { color: #7A4F0C; } .prv-line small.is-bad { color: #B42335; }
    .prv-call { all: unset; flex: none; box-sizing: border-box; height: 44px; padding: 0 16px; display: flex; align-items: center; gap: 6px; border-radius: 13px; background: #E3F5EA; color: #1E6B3B; font-weight: 800; font-size: 15px; cursor: pointer; }
    .prv-quiet { all: unset; flex: none; box-sizing: border-box; height: 44px; padding: 0 14px; display: flex; align-items: center; justify-content: center; border: 1.5px solid #DCE6EF; border-radius: 13px; background: #fff; color: #14304F; font-weight: 800; font-size: 15px; cursor: pointer; }
    .prv-thumb { flex: none; width: 58px; height: 72px; border-radius: 10px; border: 1px solid #DCE6EF; background: #F7F9FB center / cover no-repeat; display: grid; place-items: center; color: #8DA0B3; }
    .prv-note { display: flex; gap: 10px; align-items: flex-start; padding: 12px 14px; border-radius: 16px; background: #EEF6FD; border: 1px solid #CFE3F6; color: #1D4F86; font-size: 14px; font-weight: 600; line-height: 1.4; }
    .prv-note svg { flex: none; margin-top: 1px; }
    .prv-go { all: unset; box-sizing: border-box; width: 100%; height: 52px; display: flex; align-items: center; justify-content: center; border-radius: 14px; background: linear-gradient(110deg, #F8A534, #F26B21); color: #fff; font: 600 18px/1 "Fredoka", ui-rounded, system-ui, sans-serif; cursor: pointer; box-shadow: 0 6px 14px rgba(242,107,33,.25); white-space: nowrap; }
    .prv-go:disabled { opacity: .6; }
    .prv-x:focus-visible, .prv-call:focus-visible, .prv-quiet:focus-visible, .prv-go:focus-visible, .prv-photo:focus-within, .prv-home-x:focus-visible { outline: 3px solid rgba(242,107,33,.45); outline-offset: 2px; }
    .prv-photo { position: relative; display: flex; align-items: center; gap: 14px; padding: 18px 16px; border: 2px dashed #F3B77A; border-radius: 20px; background: #FFF8F1; cursor: pointer; }
    .prv-photo input { position: absolute; inset: 0; width: 100%; height: 100%; opacity: 0; cursor: pointer; }
    .prv-photo > i { flex: none; width: 52px; height: 52px; border-radius: 16px; display: grid; place-items: center; background: linear-gradient(110deg, #F8A534, #F26B21); color: #fff; }
    .prv-photo b { display: block; font: 600 19px/1.2 "Fredoka", ui-rounded, system-ui, sans-serif; color: #14304F; }
    .prv-photo small { display: block; margin-top: 3px; font-size: 14px; font-weight: 500; line-height: 1.35; color: #3B5470; }
    .prv-photo.is-busy { opacity: .65; pointer-events: none; }
    .prv-done { margin: -4px 4px 0; font-size: 14px; font-weight: 700; color: #1E6B3B; }
    .prv-done:empty { display: none; }
    .prv-or { display: flex; align-items: center; gap: 10px; font-size: 13.5px; font-weight: 700; color: #51677F; white-space: nowrap; }
    .prv-or::before, .prv-or::after { content: ""; flex: 1; height: 1px; background: #DCE6EF; }
    .prv-field { display: flex; flex-direction: column; gap: 6px; }
    .prv-field label { font-size: 15px; font-weight: 700; color: #14304F; }
    .prv-field input { box-sizing: border-box; width: 100%; height: 50px; margin: 0; padding: 0 14px; border: 1.5px solid #DCE6EF; border-radius: 14px; background: #fff; color: #14304F; font: 600 16px/1.2 -apple-system, system-ui, sans-serif; -webkit-appearance: none; appearance: none; }
    .prv-field input[type="date"] { display: flex; align-items: center; }
    .prv-field input[type="date"]::-webkit-date-and-time-value { text-align: left; }
    .prv-vet { display: flex; flex-direction: column; gap: 12px; padding: 14px; background: #fff; border: 1px solid #E3EAF1; border-radius: 18px; }
    .prv-vet > b { font-size: 13.5px; font-weight: 700; color: #51677F; }
    .prv-msg { margin: 0; font-size: 14px; font-weight: 700; color: #8b2518; }
    .prv-msg:empty { display: none; }
    .prv-view { position: fixed; inset: 0; z-index: 5650; display: flex; align-items: center; justify-content: center; background: rgba(8,18,30,.92); }
    .prv-view img { max-width: 94vw; max-height: 86vh; border-radius: 10px; }
    .prv-view .prv-x { position: absolute; top: calc(12px + env(safe-area-inset-top, 0px)); right: 14px; }
    body.prv-open { overflow: hidden !important; }
    /* Home */
    .prv-home { margin: 0; padding: 14px 16px; border: 1.5px solid #F6D294; border-radius: 22px; background: #FFF8EC; box-shadow: 0 6px 16px rgba(138,90,16,.08); color: #14304F; display: flex; flex-direction: column; gap: 10px; font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", Roboto, sans-serif; }
    .prv-home.is-bad { border-color: #F2B8BF; background: #FFF4F5; }
    .prv-home-top { display: flex; gap: 12px; align-items: center; }
    .prv-home-top > i { flex: none; width: 44px; height: 44px; border-radius: 50%; display: grid; place-items: center; background: #FFE9C2; color: #7A4F0C; overflow: hidden; }
    .prv-home.is-bad .prv-home-top > i { background: #FDE3E6; color: #B42335; }
    .prv-home-top > i img { width: 100%; height: 100%; object-fit: cover; }
    .prv-home-top > div { flex: 1 1 auto; min-width: 0; }
    .prv-home-top b { display: block; font: 600 19px/1.2 "Fredoka", ui-rounded, system-ui, sans-serif; white-space: nowrap; overflow: hidden; }
    .prv-home-top small { display: block; font-size: 13.5px; font-weight: 700; color: #7A4F0C; }
    .prv-home.is-bad .prv-home-top small { color: #B42335; }
    .prv-home p { margin: 0; font-size: 14px; line-height: 1.4; color: #4A3A20; }
    .prv-home-x { all: unset; flex: none; box-sizing: border-box; width: 36px; height: 36px; margin: -6px -6px 0 0; display: grid; place-items: center; border-radius: 12px; color: #7A4F0C; cursor: pointer; align-self: flex-start; }
    .prv-home .prv-go { height: 48px; font-size: 17px; }
    /* booking boarding */
    .prv-board { display: flex; flex-direction: column; gap: 10px; margin: 0 0 12px; padding: 12px 14px; border: 1.5px solid #F6D294; border-radius: 16px; background: #FFF8EC; color: #4A3A20; font-size: 14px; line-height: 1.4; font-weight: 600; text-align: left; }
    .prv-board b { color: #14304F; font-weight: 800; }
    .prv-board .prv-quiet { align-self: flex-start; }`;
    function addCss() {
        if (document.getElementById('prv-css')) return;
        const st = document.createElement('style');
        st.id = 'prv-css';
        st.textContent = CSS;
        document.head.appendChild(st);
    }

    // ---------- the row on a pet ----------
    function rowHtml(petId, chev) {
        const kind = summary(petId);
        const waiting = records.some(r => String(r.pet_id) === String(petId) && !r.dates_added_at);
        const under = kind === 'none'
            ? (waiting ? 'Photo Sent, We’ll Add Dates' : vet?.vet_name ? 'Add Vaccine Dates' : 'Add Vet and Vaccine Dates')
            : vet?.vet_name ? esc(vet.vet_name) : 'Add Your Vet';
        return `<i class="prv-tile">${svg(ICON.shield, 21)}</i><span class="pis-cp-rowtext"><b>Vet &amp; Vaccines</b><small>${under}</small></span>${chip(kind)}${chev || svg(ICON.chev, 18, 2.4)}`;
    }
    function drawPetRows() {
        for (const card of document.querySelectorAll('.pet-profile-card')) {
            const rows = card.querySelector('.pis-cp-petrows');
            const petId = card.querySelector('.edit-pet-button')?.dataset.petId;
            let row = rows?.querySelector('[data-prv-pet]');
            if (state !== 'ready' || !rows || !petId) { row?.remove(); continue; }
            const key = JSON.stringify([petId, vet, shots.get(String(petId)) || null, todayIso(), records.filter(r => String(r.pet_id) === String(petId) && !r.dates_added_at).length]);
            if (!row) {
                row = document.createElement('button');
                row.type = 'button';
                row.className = 'pis-cp-prow prv-row';
                row.dataset.prvPet = petId;
                rows.appendChild(row);
            } else if (rows.lastElementChild !== row) rows.appendChild(row);
            if (row.dataset.key !== key) {
                // the same arrow as the rows above it
                const chev = [...rows.querySelectorAll('.pis-cp-prow:not(.prv-row) > svg:last-child')].pop()?.outerHTML || '';
                row.innerHTML = rowHtml(petId, chev); row.dataset.key = key; row.dataset.prvPet = petId;
            }
        }
    }

    // ---------- sheets ----------
    let layer = null;          // { el, kind, petId }
    let pushed = false;
    const signed = new Map();  // storage path -> { url, at }
    async function signedUrl(path) {
        const kept = signed.get(path);
        if (kept && Date.now() - kept.at < 50 * 60 * 1000) return kept.url;
        const { data, error } = await db().storage.from(BUCKET).createSignedUrl(path, 3600);
        if (error) throw error;
        signed.set(path, { url: data.signedUrl, at: Date.now() });
        return data.signedUrl;
    }
    function shell(title, under, body, foot = '') {
        return `<div class="prv-sheet" role="dialog" aria-modal="true" aria-labelledby="prv-title" tabindex="-1">
            <div class="prv-grab" aria-hidden="true"></div>
            <div class="prv-head"><i>${svg(ICON.shield, 22)}</i><div><strong id="prv-title">${esc(title)}</strong><span>${esc(under)}</span></div>
                <button type="button" class="prv-x" data-prv-close aria-label="Close">${svg(ICON.x, 18, 2.6)}</button></div>
            <div class="prv-body">${body}</div>${foot ? `<div class="prv-foot">${foot}</div>` : ''}</div>`;
    }
    function show(kind, petId, html) {
        const fresh = !layer;
        if (!layer) {
            const el = document.createElement('div');
            el.className = 'prv-shade';
            document.body.appendChild(el);
            el.addEventListener('click', onSheetClick);
            el.addEventListener('change', onSheetChange);
            layer = { el };
            document.body.classList.add('prv-open');
            try { history.pushState({ prv: 1 }, ''); pushed = true; } catch (e) { pushed = false; }
        }
        layer.kind = kind;
        layer.petId = String(petId);
        layer.el.innerHTML = html;
        layer.el.querySelector('.prv-sheet')?.focus({ preventScroll: true });
        fitHead();
        if (fresh) window.PisHaptics?.light?.();
    }
    function fitHead() {
        const head = layer?.el.querySelector('.prv-head strong');
        if (!head) return;
        head.style.fontSize = '';
        for (const size of [23, 21, 19, 17]) { head.style.fontSize = `${size}px`; if (head.scrollWidth <= head.clientWidth + 1) return; }
    }
    function close(fromHistory = false) {
        if (!layer) return;
        layer.el.remove();
        layer = null;
        document.body.classList.remove('prv-open');
        if (pushed && !fromHistory) { pushed = false; try { history.back(); } catch (e) { /* ignore */ } }
        pushed = false;
    }
    window.addEventListener('popstate', () => { if (document.querySelector('.prv-view')) { document.querySelector('.prv-view').remove(); return; } if (layer) close(true); });
    document.addEventListener('keydown', event => {
        if (event.key !== 'Escape') return;
        const view = document.querySelector('.prv-view');
        if (view) { event.preventDefault(); view.remove(); return; }
        if (layer) { event.preventDefault(); close(); }
    });

    function viewHtml(petId) {
        const name = nameOf(petId);
        const row = shots.get(String(petId)) || {};
        const today = todayIso();
        const vetBox = vet?.vet_name || vet?.vet_phone
            ? `<div class="prv-box"><div class="prv-line"><i>${svg(ICON.clinic, 21)}</i><div><b>${esc(vet.vet_name || 'Your Vet')}</b><small>${esc(vet.vet_phone || 'No phone number yet')}</small></div>` +
              (String(vet.vet_phone || '').replace(/\D/g, '').length >= 7 ? `<a class="prv-call" href="tel:${esc(String(vet.vet_phone).replace(/[^\d+]/g, ''))}">${svg(ICON.phone, 16, 2.4)}<span>Call</span></a>` : '') + '</div></div>'
            : `<div class="prv-box"><div class="prv-line"><i>${svg(ICON.clinic, 21)}</i><div><b>Your Vet</b><small>Not added yet</small></div><button type="button" class="prv-quiet" data-prv-edit>Add</button></div></div>`;
        const lines = KINDS.map(k => {
            const date = row[`${k.key}_until`];
            const s = statusOf(date, today);
            const under = s === 'none' ? '<small>Not added yet</small>'
                : s === 'expired' ? `<small class="is-bad">Expired ${esc(pretty(date))}</small>`
                : s === 'soon' ? `<small class="is-soon">Due ${esc(pretty(date))}</small>`
                : `<small>Good until ${esc(pretty(date, true))}</small>`;
            const c = s === 'none' ? '<span class="prv-chip is-none">Not Added</span>' : chip(s);
            return `<div class="prv-line"><div><b>${esc(k.long)}</b>${under}</div>${c}</div>`;
        }).join('');
        const mine = records.filter(r => String(r.pet_id) === String(petId));
        const recordBox = mine.length ? `<div class="prv-box"><div class="prv-band">Vaccine Records</div>${mine.map(r => {
            const pdf = /\.pdf$/i.test(r.storage_path);
            return `<div class="prv-line"><span class="prv-thumb" data-prv-thumb="${esc(r.storage_path)}">${pdf ? svg(ICON.doc, 24) : ''}</span>` +
                `<div><b>${pdf ? 'Record (PDF)' : 'Vaccine Record'}</b><small>Added ${esc(pretty(String(r.created_at).slice(0, 10)))}</small>${r.dates_added_at ? '' : '<small class="is-soon">We’ll fill in the dates</small>'}</div>` +
                `<button type="button" class="prv-quiet" data-prv-open="${esc(r.storage_path)}">View</button></div>`;
        }).join('')}</div>` : '';
        const body = `${vetBox}<div class="prv-box"><div class="prv-band">Vaccines</div>${lines}</div>${recordBox}
            <div class="prv-note">${svg(ICON.info, 20, 2.2)}<span>Boarding needs Rabies, DHPP and Bordetella up to date.</span></div>`;
        return shell('Vet & Vaccines', `For ${name}`, body, '<button type="button" class="prv-go" data-prv-edit>Update Vaccines</button>');
    }
    function editHtml(petId) {
        const name = nameOf(petId);
        const row = shots.get(String(petId)) || {};
        const dates = KINDS.map(k => `<div class="prv-field"><label for="prv-${k.key}">${esc(k.long)} Good Until</label>` +
            `<input id="prv-${k.key}" type="date" data-prv-date="${k.key}" value="${esc(row[`${k.key}_until`] || '')}" min="2000-01-01" max="2099-12-31"></div>`).join('');
        const body = `
            <label class="prv-photo"><i>${svg(ICON.camera, 26)}</i><span><b>Add a Photo of the Record</b><small>The easy way. We’ll fill in the dates for you.</small></span>
                <input type="file" accept="image/*,application/pdf" data-prv-file aria-label="Add a photo of ${esc(name)}'s vaccine record"></label>
            <p class="prv-done" aria-live="polite"></p>
            <div class="prv-or">Or Type the Dates</div>
            ${dates}
            <div class="prv-vet"><b>Vet for ${esc(familyWords())}</b>
                <div class="prv-field"><label for="prv-vetname">Vet Clinic</label><input id="prv-vetname" type="text" autocomplete="organization" maxlength="80" value="${esc(vet?.vet_name || '')}" placeholder="Clinic name"></div>
                <div class="prv-field"><label for="prv-vetphone">Vet Phone</label><input id="prv-vetphone" type="tel" autocomplete="tel" maxlength="30" value="${esc(vet?.vet_phone || '')}" placeholder="(972) 555-0100"></div></div>
            <p class="prv-msg" role="alert"></p>`;
        return shell('Update Vaccines', `For ${name}`, body, '<button type="button" class="prv-go" data-prv-save>Save</button>');
    }
    function openView(petId) {
        if (state !== 'ready' || !petOf(petId)) return;
        show('view', petId, viewHtml(petId));
        void paintThumbs();
    }
    function openEdit(petId) {
        if (state !== 'ready' || !petOf(petId)) return;
        show('edit', petId, editHtml(petId));
    }
    async function paintThumbs() {
        for (const el of layer?.el.querySelectorAll('[data-prv-thumb]') || []) {
            const path = el.dataset.prvThumb;
            if (/\.pdf$/i.test(path)) continue;
            try { const url = await signedUrl(path); if (el.isConnected) el.style.backgroundImage = `url("${url.replace(/"/g, '%22')}")`; } catch (e) { /* leave the plain tile */ }
        }
    }
    async function openRecord(path) {
        try {
            const url = await signedUrl(path);
            if (/\.pdf$/i.test(path)) { window.open(url, '_blank', 'noopener'); return; }
            const view = document.createElement('div');
            view.className = 'prv-view';
            view.setAttribute('role', 'dialog');
            view.setAttribute('aria-label', 'Vaccine record');
            view.innerHTML = `<img src="${esc(url)}" alt="Vaccine record"><button type="button" class="prv-x" aria-label="Close">${svg(ICON.x, 18, 2.6)}</button>`;
            view.addEventListener('click', () => view.remove());
            document.body.appendChild(view);
        } catch (e) { toast('That photo couldn’t open. Try again.'); }
    }
    function toast(text) {
        document.querySelector('.prv-toast')?.remove();
        const el = document.createElement('div');
        el.className = 'prf-toast prv-toast';
        el.setAttribute('role', 'status');
        el.textContent = text;
        el.style.cssText = 'position:fixed;left:50%;bottom:calc(96px + env(safe-area-inset-bottom,0px));transform:translateX(-50%);z-index:5700;max-width:calc(100vw - 32px);padding:12px 18px;border-radius:14px;background:#173a4d;color:#fff;font:700 15px/1.3 -apple-system,system-ui,sans-serif;text-align:center;box-shadow:0 6px 20px rgba(0,0,0,.25)';
        document.body.appendChild(el);
        setTimeout(() => el.remove(), 2800);
    }

    function onSheetClick(event) {
        if (event.target === layer?.el || event.target.closest('[data-prv-close]')) { close(); return; }
        const open = event.target.closest('[data-prv-open]');
        if (open) { void openRecord(open.dataset.prvOpen); return; }
        if (event.target.closest('[data-prv-edit]')) { openEdit(layer.petId); return; }
        if (event.target.closest('[data-prv-save]')) void save(event.target.closest('[data-prv-save]'));
    }
    function onSheetChange(event) {
        const input = event.target.closest('[data-prv-file]');
        if (input?.files?.[0]) void upload(input);
    }

    // a big phone photo is made smaller first (the record stays readable)
    async function shrink(file) {
        if (!/^image\/(jpeg|png|webp)$/i.test(file.type) || file.size < 2.5 * 1024 * 1024 || typeof createImageBitmap !== 'function') return file;
        try {
            const bitmap = await createImageBitmap(file);
            const scale = Math.min(1, 2400 / Math.max(bitmap.width, bitmap.height));
            const canvas = document.createElement('canvas');
            canvas.width = Math.round(bitmap.width * scale);
            canvas.height = Math.round(bitmap.height * scale);
            canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
            const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.85));
            return blob ? new File([blob], 'record.jpg', { type: 'image/jpeg' }) : file;
        } catch (e) { return file; }
    }
    async function upload(input) {
        const petId = layer?.petId;
        const box = input.closest('.prv-photo');
        const done = layer?.el.querySelector('.prv-done');
        const msg = layer?.el.querySelector('.prv-msg');
        if (!petId || !uid()) return;
        let file = input.files[0];
        if (msg) msg.textContent = '';
        if (file.size > 10 * 1024 * 1024 && !/^image\//.test(file.type)) { if (msg) msg.textContent = 'That file is too big. Try a photo instead.'; return; }
        box?.classList.add('is-busy');
        if (done) done.textContent = 'Adding the photo…';
        try {
            file = await shrink(file);
            if (file.size > 10 * 1024 * 1024) throw new Error('That photo is too big. Try taking it again a little farther away.');
            const ext = file.type === 'application/pdf' ? 'pdf' : file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : /heic|heif/i.test(file.type) ? 'heic' : 'jpg';
            const id = (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`);
            const path = `${uid()}/${petId}/${id}.${ext}`;
            const up = await db().storage.from(BUCKET).upload(path, file, { cacheControl: '3600', upsert: false, contentType: file.type || 'image/jpeg' });
            if (up.error) throw up.error;
            const { data: row, error } = await db().from('pet_vaccine_records').insert({ pet_id: Number(petId), client_id: uid(), storage_path: path }).select('id, pet_id, storage_path, created_at, dates_added_at').single();
            if (error) { try { await db().storage.from(BUCKET).remove([path]); } catch (e) { /* ignore */ } throw error; }
            records.unshift(row);
            if (done) done.textContent = `Photo added. We’ll fill in ${nameOf(petId)}’s dates for you.`;
            window.PisHaptics?.success?.();
            drawAll();
        } catch (error) {
            if (done) done.textContent = '';
            if (msg) msg.textContent = navigator.onLine === false ? 'You’re offline. Connect and try again.' : (error?.message && !/row-level|violates|jwt/i.test(error.message) ? error.message : 'The photo couldn’t be added. Try again.');
        } finally {
            box?.classList.remove('is-busy');
            input.value = '';
        }
    }
    async function save(button) {
        const petId = layer?.petId;
        const root = layer?.el;
        const msg = root?.querySelector('.prv-msg');
        if (!petId || !root) return;
        const row = shots.get(String(petId)) || {};
        const next = {};
        let changed = false;
        for (const k of KINDS) {
            const value = root.querySelector(`[data-prv-date="${k.key}"]`)?.value || null;
            if (value && !/^(20\d\d)-\d\d-\d\d$/.test(value)) { msg.textContent = `Check the ${k.short} date.`; return; }
            next[`${k.key}_until`] = value;
            if ((row[`${k.key}_until`] || null) !== value) changed = true;
        }
        const vetName = root.querySelector('#prv-vetname')?.value.trim() || '';
        const vetPhone = root.querySelector('#prv-vetphone')?.value.trim() || '';
        const vetChanged = vetName !== (vet?.vet_name || '') || vetPhone !== (vet?.vet_phone || '');
        if (!changed && !vetChanged) { openView(petId); return; }
        button.disabled = true;
        button.textContent = 'Saving…';
        msg.textContent = '';
        try {
            if (changed) {
                const { data, error } = await db().from('pet_vaccines').upsert({ pet_id: Number(petId), client_id: uid(), ...next }, { onConflict: 'pet_id' })
                    .select('pet_id, rabies_until, dhpp_until, bordetella_until').single();
                if (error) throw error;
                shots.set(String(petId), data);
            }
            if (vetChanged) {
                const { data, error } = await db().from('client_vets').upsert({ client_id: uid(), vet_name: vetName || null, vet_phone: vetPhone || null }, { onConflict: 'client_id' })
                    .select('vet_name, vet_phone').single();
                if (error) throw error;
                vet = data;
            }
            window.PisHaptics?.success?.();
            drawAll();
            openView(petId);
            toast('Saved');
        } catch (error) {
            msg.textContent = navigator.onLine === false ? 'You’re offline. Connect and try again.' : 'That didn’t save. Try again.';
            button.disabled = false;
            button.textContent = 'Save';
        }
    }

    // ---------- Home ----------
    const HIDE = 'pis-prv-hide';
    const hidden = () => { try { return JSON.parse(localStorage.getItem(HIDE) || '{}') || {}; } catch (e) { return {}; } };
    function homeItem() {
        const today = todayIso();
        const gone = hidden();
        const items = [];
        for (const pet of pets()) {
            const row = shots.get(String(pet.id));
            if (!row) continue;
            for (const k of KINDS) {
                const date = row[`${k.key}_until`];
                if (!date) continue;
                const left = between(today, date);
                if (left > HOME || left < -60) continue;
                const key = `${pet.id}|${k.key}|${date}`;
                if (gone[key] && gone[key] > Date.now()) continue;
                items.push({ pet, k, date, left, key });
            }
        }
        items.sort((a, b) => a.left - b.left);
        return items[0] || null;
    }
    function drawHome() {
        const pack = document.querySelector('.pis-cp-pack');
        const old = document.getElementById('prv-home');
        const item = state === 'ready' ? homeItem() : null;
        if (!item || !pack) { old?.remove(); return; }
        const late = item.left < 0;
        const key = JSON.stringify([item.key, item.left]);
        let card = old;
        if (!card) {
            card = document.createElement('div');
            card.id = 'prv-home';
            card.className = 'prv-home';
        }
        if (card.dataset.key !== key) {
            const face = pack.querySelector(`[data-cp-pet="${CSS_escape(item.pet.id)}"] img`)?.getAttribute('src') || '';
            card.classList.toggle('is-bad', late);
            card.innerHTML = `<div class="prv-home-top"><i>${face ? `<img src="${esc(face)}" alt="">` : svg(ICON.shield, 22)}</i>
                <div><b>${esc(item.pet.name)}’s ${esc(item.k.short)} ${late ? 'Expired' : `Is Due ${esc(pretty(item.date))}`}</b>
                <small>${late ? `Expired ${esc(pretty(item.date))}` : item.left === 0 ? 'Due today' : item.left === 1 ? 'Tomorrow' : `${item.left} days away`}</small></div>
                <button type="button" class="prv-home-x" data-prv-hide="${esc(item.key)}" aria-label="Hide this reminder for a week">${svg(ICON.x, 16, 2.6)}</button></div>
                <p>Add the new record after ${esc(item.pet.name)}’s vet visit so walks and boarding stay on track.</p>
                <button type="button" class="prv-go" data-prv-home="${esc(item.pet.id)}">Update Vaccines</button>`;
            card.dataset.key = key;
        }
        if (pack.nextElementSibling !== card) pack.after(card);
        const title = card.querySelector('.prv-home-top b');
        const fitKey = `${key}|${card.clientWidth}`;
        if (title && card.clientWidth && card.dataset.fit !== fitKey) {
            card.dataset.fit = fitKey;
            title.style.fontSize = ''; title.style.whiteSpace = '';
            let fits = false;
            for (const size of [19, 17.5, 16]) { title.style.fontSize = `${size}px`; if (title.scrollWidth <= title.clientWidth + 1) { fits = true; break; } }
            if (!fits) { title.style.fontSize = ''; title.style.whiteSpace = 'normal'; }
        }
    }
    const CSS_escape = value => (window.CSS?.escape ? window.CSS.escape(String(value)) : String(value).replace(/"/g, '\\"'));

    // ---------- booking boarding ----------
    function boardingNote() {
        const form = document.getElementById('booking-form');
        const submit = document.getElementById('booking-submit-button');
        const old = document.getElementById('prv-board');
        const service = document.getElementById('service-type')?.value || '';
        if (state !== 'ready' || !form || !submit || service !== 'Dog Boarding') { old?.remove(); return; }
        const ids = [document.getElementById('booking-pet')?.value, ...(typeof getSelectedAdditionalPetIds === 'function' ? getSelectedAdditionalPetIds() : [])]
            .map(v => String(v || '')).filter(v => v && v !== '0');
        // the stay's pick-up day (the boarding form's Pick-Up date; the calendar's last day + 1 if that's what was used)
        const picked = String(document.getElementById('boarding-pickup')?.value || '');
        const dates = (typeof selectedDates !== 'undefined' && Array.isArray(selectedDates) ? selectedDates : []).map(String).filter(d => /^\d{4}-\d{2}-\d{2}/.test(d)).sort();
        const pickup = /^\d{4}-\d{2}-\d{2}$/.test(picked) ? picked : dates.length ? addDays(dates[dates.length - 1], 1) : todayIso();
        const problems = [];
        for (const id of [...new Set(ids)]) {
            const pet = petOf(id);
            if (!pet) continue;
            const row = shots.get(String(id)) || {};
            const missing = KINDS.filter(k => !row[`${k.key}_until`]);
            if (missing.length === KINDS.length) { problems.push({ id, text: `We don’t have <b>${esc(pet.name)}’s</b> vaccine dates yet.` }); continue; }
            const out = KINDS.filter(k => row[`${k.key}_until`] && row[`${k.key}_until`] < pickup);
            if (out.length) {
                const k = out[0]; const date = row[`${k.key}_until`];
                problems.push({ id, text: date < todayIso() ? `<b>${esc(pet.name)}’s ${esc(k.short)}</b> expired ${esc(pretty(date))}.` : `<b>${esc(pet.name)}’s ${esc(k.short)}</b> runs out ${esc(pretty(date))}, before pickup.` });
            } else if (missing.length) {
                problems.push({ id, text: `We don’t have <b>${esc(pet.name)}’s ${esc(missing.map(k => k.short).join(' or '))}</b> date yet.` });
            }
        }
        if (!problems.length) { old?.remove(); return; }
        const key = JSON.stringify([problems, pickup]);
        let box = old;
        if (!box) { box = document.createElement('div'); box.id = 'prv-board'; box.className = 'prv-board'; box.setAttribute('role', 'note'); }
        if (box.dataset.key !== key) {
            box.innerHTML = `<span>${problems.map(p => p.text).join(' ')} Boarding needs Rabies, DHPP and Bordetella up to date through pickup. You can still book; just send the new record before drop-off.</span>` +
                `<button type="button" class="prv-quiet" data-prv-board="${esc(problems[0].id)}">Update Vaccines</button>`;
            box.dataset.key = key;
        }
        if (submit.previousElementSibling !== box) submit.before(box);
    }

    function drawAll() {
        drawPetRows();
        drawHome();
        boardingNote();
    }

    function start() {
        addCss();
        // taps: capture first, so the pet page's own row handling never sees ours
        document.addEventListener('click', event => {
            const row = event.target.closest?.('[data-prv-pet]');
            if (row) { event.preventDefault(); event.stopPropagation(); openView(row.dataset.prvPet); return; }
            const hide = event.target.closest?.('[data-prv-hide]');
            if (hide) {
                event.preventDefault(); event.stopPropagation();
                const all = hidden(); all[hide.dataset.prvHide] = Date.now() + 7 * 86400000;
                try { localStorage.setItem(HIDE, JSON.stringify(all)); } catch (e) { /* ignore */ }
                drawHome();
                return;
            }
            const home = event.target.closest?.('[data-prv-home]');
            if (home) { event.preventDefault(); event.stopPropagation(); openEdit(home.dataset.prvHome); return; }
            const board = event.target.closest?.('[data-prv-board]');
            if (board) { event.preventDefault(); event.stopPropagation(); openEdit(board.dataset.prvBoard); }
        }, true);
        const form = document.getElementById('booking-form');
        if (form) { const later = () => setTimeout(boardingNote, 0); form.addEventListener('change', later); form.addEventListener('input', later); form.addEventListener('click', later); }
        let queued = false;
        const run = () => { queued = false; if (state === 'idle' && uid() && pets().length) void load(); else drawAll(); };
        const queue = () => { if (!queued) { queued = true; requestAnimationFrame(run); } };
        new MutationObserver(queue).observe(document.body, { childList: true, subtree: true });
        // the pet page drawn again: the row goes back in the same moment (a frame later, the page would jump)
        const petInfo = document.getElementById('pet-info');
        if (petInfo) {
            const now = new MutationObserver(() => { if (state === 'ready') { drawPetRows(); now.takeRecords(); } });
            now.observe(petInfo, { childList: true, subtree: true });
        }
        document.addEventListener('visibilitychange', () => { if (!document.hidden) void load(); });
        queue();
    }

    window.PisVaccines = { load, openView, openEdit, close, statusOf, summary, get state() { return state; }, get data() { return { vet, shots, records }; } };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
    else start();
})();
