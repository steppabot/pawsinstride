/* Paws in Stride: Refer a Friend (clients). Load on dashboard.html after client-polish.js, and on signup.html after signup.js.
   - Profile: a "Refer a Friend" card under Account Credit with the client's code and Share My Code. Tapping the card opens
     the Refer a Friend sheet: the code, Share and Copy, how it works, the text the friend gets, and the friends who used it.
   - Sign-up: under "New Client", a Referral Code box (optional). A link with ?ref=CODE fills it in. The code is checked as it
     is typed, and recorded right after the account is made.
   - Both get account credit after the friend's first paid visit. That happens in the database (9-paws-refer-and-vaccines.sql);
     until that has been run, none of this shows. */
(() => {
    'use strict';
    if (window.PisRefer) return;
    const SITE = 'https://pawsinstride.com';
    const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
    const money = n => { const v = Number(n || 0); return `$${Number.isInteger(v) ? v : v.toFixed(2)}`; };
    const clean = s => String(s || '').replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 12);
    const isMissing = e => ['PGRST202', 'PGRST205', '42883', '42P01'].includes(String(e?.code || '')) ||
        /could not find the function|does not exist|schema cache/i.test(String(e?.message || ''));
    const svg = (inner, size = 20, width = 2) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;
    const ICON = {
        gift: '<rect x="3.5" y="9" width="17" height="11" rx="2"/><path d="M2.5 9h19M12 9v11M12 9c-1.5-3.5-6-4.5-6-1.5S10.5 9 12 9zM12 9c1.5-3.5 6-4.5 6-1.5S13.5 9 12 9z"/>',
        share: '<path d="M12 15V4M7.5 8.5L12 4l4.5 4.5M5 13v5.5A1.5 1.5 0 0 0 6.5 20h11a1.5 1.5 0 0 0 1.5-1.5V13"/>',
        copy: '<rect x="8.5" y="8.5" width="11.5" height="11.5" rx="2.5"/><path d="M15.5 8.5V6A2 2 0 0 0 13.5 4H6a2 2 0 0 0-2 2v7.5a2 2 0 0 0 2 2h2.5"/>',
        x: '<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>',
        check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
        chev: '<path d="M9 6l6 6-6 6"/>'
    };
    function toast(text) {
        document.querySelector('.prf-toast')?.remove();
        const el = document.createElement('div');
        el.className = 'prf-toast';
        el.setAttribute('role', 'status');
        el.textContent = text;
        document.body.appendChild(el);
        setTimeout(() => el.remove(), 2600);
    }
    async function copyText(text) {
        try { await navigator.clipboard.writeText(text); return true; } catch (e) { /* older phones below */ }
        try {
            const box = document.createElement('textarea');
            box.value = text; box.setAttribute('readonly', ''); box.style.cssText = 'position:fixed;top:-100px;opacity:0';
            document.body.appendChild(box); box.select(); box.setSelectionRange(0, text.length);
            const done = document.execCommand('copy'); box.remove(); return done;
        } catch (e) { return false; }
    }

    const CSS = `
    .prf-card { order: 2; box-sizing: border-box; min-width: 0; margin: 0; border: 1px solid #DCE6EF; border-radius: 20px; background: #fff; box-shadow: 0 5px 14px rgba(20,48,79,.06); overflow: hidden; color: #14304F; cursor: pointer; text-align: left; }
    .prf-band { display: flex; align-items: center; gap: 9px; padding: 11px 16px; background: #FFF3E0; border-bottom: 1px solid #F6DFBE; color: #14304F; font: 600 17.5px/1.2 "Fredoka", ui-rounded, system-ui, sans-serif; }
    .prf-band svg { flex: none; color: #F47B20; }
    .prf-in { display: flex; flex-direction: column; gap: 10px; padding: 13px 16px 15px; }
    .prf-big { margin: 0; font: 600 23px/1.15 "Fredoka", ui-rounded, system-ui, sans-serif; color: #14304F; white-space: nowrap; }
    .prf-say { margin: 0; font: 500 15px/1.4 -apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", Roboto, sans-serif; color: #3B5470; }
    .prf-codeline { display: flex; gap: 10px; align-items: stretch; }
    .prf-code { flex: none; display: flex; flex-direction: column; justify-content: center; padding: 6px 12px; border: 1.5px dashed #F3B77A; border-radius: 14px; background: #FFF8F1; }
    .prf-code small { font: 700 12px/1.2 -apple-system, system-ui, sans-serif; color: #8A5A20; }
    .prf-code b { font: 600 20px/1.2 "Fredoka", ui-rounded, system-ui, sans-serif; letter-spacing: 1.5px; color: #14304F; white-space: nowrap; }
    .prf-share { all: unset; box-sizing: border-box; flex: 1 1 auto; min-width: 0; min-height: 50px; display: flex; align-items: center; justify-content: center; gap: 8px; padding: 0 12px; border-radius: 14px; background: linear-gradient(110deg, #F8A534, #F26B21); color: #fff; font: 600 17px/1 "Fredoka", ui-rounded, system-ui, sans-serif; cursor: pointer; white-space: nowrap; box-shadow: 0 6px 14px rgba(242,107,33,.22); }
    .prf-share:focus-visible, .prf-copy:focus-visible, .prf-x:focus-visible, .prf-card:focus-visible { outline: 3px solid rgba(242,107,33,.45); outline-offset: 2px; }
    .prf-shade { position: fixed; inset: 0; z-index: 5600; display: flex; align-items: flex-end; justify-content: center; background: rgba(13,30,48,.48); -webkit-tap-highlight-color: transparent; }
    .prf-sheet { box-sizing: border-box; width: 100%; max-width: 560px; max-height: calc(100% - env(safe-area-inset-top, 0px) - 30px); display: flex; flex-direction: column; background: #F4F8FB; border-radius: 26px 26px 0 0; box-shadow: 0 -10px 30px rgba(13,30,48,.24); color: #14304F; font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", Roboto, sans-serif; animation: prf-up .22s ease-out; outline: none; }
    @keyframes prf-up { from { transform: translateY(26px); opacity: .4; } to { transform: none; opacity: 1; } }
    @media (prefers-reduced-motion: reduce) { .prf-sheet { animation: none; } }
    @media (min-width: 1024px) { .prf-shade { align-items: center; padding: 24px; } .prf-sheet { border-radius: 24px; max-height: calc(100vh - 80px); } .prf-grab { display: none; } }
    .prf-grab { flex: none; width: 40px; height: 5px; margin: 8px auto 0; border-radius: 3px; background: #D5DFE9; }
    .prf-head { flex: none; display: flex; align-items: center; gap: 12px; padding: 12px 16px 10px 20px; }
    .prf-head h2 { flex: 1 1 auto; min-width: 0; margin: 0; font: 600 23px/1.2 "Fredoka", ui-rounded, system-ui, sans-serif; color: #14304F; white-space: nowrap; overflow: hidden; }
    .prf-x { all: unset; flex: none; box-sizing: border-box; width: 44px; height: 44px; display: grid; place-items: center; border-radius: 14px; background: #fff; border: 1px solid #DCE6EF; color: #14304F; cursor: pointer; }
    .prf-body { flex: 1 1 auto; min-height: 0; overflow-y: auto; overscroll-behavior: contain; -webkit-overflow-scrolling: touch; padding: 0 14px calc(18px + env(safe-area-inset-bottom, 0px)); display: flex; flex-direction: column; gap: 12px; }
    .prf-body > * { flex-shrink: 0; }
    .prf-box { background: #fff; border: 1px solid #E3EAF1; border-radius: 22px; overflow: hidden; box-shadow: 0 6px 16px rgba(20,48,79,.05); }
    .prf-hero { padding: 16px; display: flex; flex-direction: column; gap: 10px; text-align: center; }
    .prf-hero .prf-big { font-size: 27px; white-space: normal; }
    .prf-hero .prf-code { align-items: center; padding: 10px 0 8px; border-width: 2px; border-radius: 16px; margin-top: 4px; }
    .prf-hero .prf-code small { font-size: 13px; }
    .prf-hero .prf-code b { font-size: 34px; letter-spacing: 4px; line-height: 1.2; }
    .prf-hero .prf-share { min-height: 52px; font-size: 18px; }
    .prf-copy { all: unset; box-sizing: border-box; min-height: 46px; display: flex; align-items: center; justify-content: center; gap: 8px; border: 1.5px solid #DCE6EF; border-radius: 14px; background: #fff; color: #14304F; font: 700 16px/1 -apple-system, system-ui, sans-serif; cursor: pointer; }
    .prf-bandsm { padding: 11px 16px; background: #FFF3E0; border-bottom: 1px solid #F6DFBE; font: 600 17px/1.2 "Fredoka", ui-rounded, system-ui, sans-serif; }
    .prf-steps { list-style: none; margin: 0; padding: 4px 16px 8px; }
    .prf-steps li { display: flex; gap: 12px; align-items: center; padding: 9px 0; font-size: 15px; font-weight: 600; line-height: 1.35; }
    .prf-steps li + li { border-top: 1px solid #EEF2F6; }
    .prf-steps li > span { flex: none; width: 30px; height: 30px; border-radius: 50%; display: grid; place-items: center; background: #FDE3C6; color: #B5520F; font-weight: 800; font-size: 15px; }
    .prf-texthead { margin: 2px 4px -4px; font-size: 13px; font-weight: 700; color: #51677F; }
    .prf-bubble { align-self: flex-end; max-width: 88%; padding: 10px 14px; border-radius: 20px 20px 6px 20px; background: #2F80ED; color: #fff; font-size: 15px; line-height: 1.4; overflow-wrap: anywhere; }
    .prf-friend { display: flex; align-items: center; gap: 12px; padding: 12px 16px; }
    .prf-friend + .prf-friend { border-top: 1px solid #EEF2F6; }
    .prf-friend > i { flex: none; width: 40px; height: 40px; border-radius: 50%; display: grid; place-items: center; background: #E6F1FC; color: #1E5FA8; font-style: normal; font-weight: 800; font-size: 15px; }
    .prf-friend > div { flex: 1 1 auto; min-width: 0; }
    .prf-friend b { display: block; font-size: 16px; font-weight: 800; white-space: nowrap; overflow: hidden; }
    .prf-friend small { display: block; font-size: 13.5px; font-weight: 500; color: #51677F; }
    .prf-chip { flex: none; border-radius: 9px; padding: 6px 9px; font-size: 13px; font-weight: 800; white-space: nowrap; }
    .prf-chip.is-ok { background: #E3F5EA; color: #1E7A43; }
    .prf-chip.is-wait { background: #FFF1D6; color: #8A5A10; }
    .prf-by { margin: 0 4px; font-size: 14px; font-weight: 600; color: #1E6B3B; text-align: center; }
    .prf-toast { position: fixed; left: 50%; bottom: calc(96px + env(safe-area-inset-bottom, 0px)); transform: translateX(-50%); z-index: 5700; width: max-content; max-width: calc(100vw - 32px); box-sizing: border-box; padding: 12px 18px; border-radius: 14px; background: #173a4d; color: #fff; font: 700 15px/1.3 -apple-system, system-ui, sans-serif; text-align: center; box-shadow: 0 6px 20px rgba(0,0,0,.25); }
    body.prf-open { overflow: hidden !important; }
    /* sign-up */
    .prf-signup { margin: 14px 0 0; padding: 12px 14px; border: 1px solid #DCE6EF; border-radius: 18px; background: #FAFCFE; }
    .prf-signup[hidden] { display: none !important; }
    .prf-signup.is-ok { background: #F2FAF5; border-color: #CFE9D8; }
    .prf-signup label { display: block; margin: 0 0 8px; color: #14304F; font-weight: 800; font-size: 15px; }
    .prf-signup label span { font-size: 13px; font-weight: 600; color: #51677F; }
    .prf-signup .prf-wrap { position: relative; }
    .prf-signup input { box-sizing: border-box; width: 100%; height: 50px; margin: 0; padding: 0 48px 0 14px; border: 1.5px solid #DCE6EF; border-radius: 14px; background: #fff; color: #14304F; font: 800 18px/1 -apple-system, system-ui, sans-serif; letter-spacing: 2px; text-transform: uppercase; }
    .prf-signup input::placeholder { letter-spacing: 0; text-transform: none; font-weight: 500; font-size: 16px; color: #8DA0B3; }
    .prf-signup.is-ok input { border: 2px solid #2E9E5B; }
    .prf-signup.is-bad input { border-color: #D98A3A; }
    .prf-signup .prf-tick { position: absolute; right: 12px; top: 12px; width: 26px; height: 26px; border-radius: 50%; display: none; place-items: center; background: #2E9E5B; color: #fff; }
    .prf-signup.is-ok .prf-tick { display: grid; }
    .prf-signup p { margin: 8px 2px 0; font-size: 14px; font-weight: 600; line-height: 1.4; color: #51677F; }
    .prf-signup.is-ok p { color: #1E6B3B; }
    .prf-signup.is-bad p { color: #8A4A12; }
    .prf-signup p:empty { display: none; }`;
    function addCss() {
        if (document.getElementById('prf-css')) return;
        const st = document.createElement('style');
        st.id = 'prf-css';
        st.textContent = CSS;
        document.head.appendChild(st);
    }

    // ================= SIGN-UP =================
    function setUpSignup() {
        const radios = [...document.querySelectorAll('input[name="client_type"]')];
        const db = typeof signupSupabase !== 'undefined' ? signupSupabase : null;
        if (!radios.length || !db) return;
        addCss();
        const group = radios[0].closest('.signup-field-group') || radios[0].closest('.signup-client-type-options')?.parentElement;
        if (!group) return;
        const fromLink = clean(new URLSearchParams(location.search).get('ref'));
        let saved = '';
        try { saved = clean(sessionStorage.getItem('pis-ref-code')); } catch (e) { saved = ''; }
        const box = document.createElement('div');
        box.className = 'prf-signup';
        box.hidden = true;
        box.innerHTML = `<label for="prf-ref">Referral Code <span>Optional</span></label>
            <div class="prf-wrap"><input id="prf-ref" type="text" inputmode="text" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="14" placeholder="From a friend who uses us"><span class="prf-tick">${svg(ICON.check, 14, 3.4)}</span></div>
            <p aria-live="polite"></p>`;
        group.appendChild(box);
        const input = box.querySelector('input');
        const say = box.querySelector('p');
        let good = '';            // the code that checked out
        let off = false;          // the program is off, or the database isn't set up yet
        let timer = 0;
        let asked = '';
        input.value = fromLink || saved;
        const isNew = () => radios.some(r => r.checked && r.value === 'new_client');
        const show = () => { box.hidden = off || !isNew(); };
        async function check() {
            const code = clean(input.value);
            box.classList.remove('is-ok', 'is-bad');
            good = '';
            try { sessionStorage.removeItem('pis-ref-code'); } catch (e) { /* ignore */ }
            if (!code) { say.textContent = ''; return; }
            if (code.length < 4) { say.textContent = ''; return; }
            asked = code;
            say.textContent = 'Checking…';
            let data = null;
            try {
                const result = await db.rpc('check_referral_code', { p_code: code });
                if (result.error) throw result.error;
                data = result.data;
            } catch (error) {
                if (asked !== code) return;
                if (isMissing(error)) { off = true; show(); return; }
                say.textContent = 'We couldn’t check the code right now. You can still sign up.';
                good = code;       // record it anyway: the database checks it again
                try { sessionStorage.setItem('pis-ref-code', code); } catch (e) { /* ignore */ }
                return;
            }
            if (asked !== code) return;
            if (data?.valid) {
                good = data.code || code;
                box.classList.add('is-ok');
                say.textContent = `${data.first_name || 'A friend'} sent you. You’ll get ${money(data.amount)} off after your first visit.`;
                try { sessionStorage.setItem('pis-ref-code', good); } catch (e) { /* ignore */ }
            } else if (data?.reason === 'off') {
                off = true; show();
            } else {
                box.classList.add('is-bad');
                say.textContent = 'We couldn’t find that code. Check it with your friend, or leave it blank.';
            }
        }
        input.addEventListener('input', () => {
            const pos = input.selectionStart;
            const up = input.value.toUpperCase();
            if (up !== input.value) { input.value = up; try { input.setSelectionRange(pos, pos); } catch (e) { /* ignore */ } }
            clearTimeout(timer);
            timer = setTimeout(check, 450);
        });
        radios.forEach(r => r.addEventListener('change', show));
        if (fromLink && !radios.some(r => r.checked)) {
            const fresh = radios.find(r => r.value === 'new_client');
            if (fresh) { fresh.checked = true; fresh.dispatchEvent(new Event('change', { bubbles: true })); }
        }
        show();
        if (input.value) void check();

        // the account is made with the code on it, then the code is recorded
        const auth = db.auth;
        if (auth && typeof auth.signUp === 'function' && !auth.signUp.__prf) {
            const original = auth.signUp.bind(auth);
            const wrapped = async function (args = {}) {
                const code = isNew() && !off ? (good || '') : '';
                if (code) {
                    args = { ...args, options: { ...(args.options || {}), data: { ...((args.options || {}).data || {}), referral_code: code } } };
                }
                const result = await original(args);
                if (code && !result?.error && result?.data?.session) {
                    try { await db.rpc('claim_referral_code', { p_code: code }); } catch (e) { /* the dashboard tries again */ }
                }
                return result;
            };
            wrapped.__prf = true;
            auth.signUp = wrapped;
        }
    }

    // ================= DASHBOARD =================
    let data = null;            // get_my_referrals()
    let state = 'idle';         // idle | loading | ready | off
    let loadedAt = 0;
    const db = () => (typeof supabaseClient !== 'undefined' ? supabaseClient : null);
    const uid = () => (typeof currentUser !== 'undefined' && currentUser?.id) || null;
    const amount = () => money(data?.amount ?? 30);
    const petWords = () => {
        const names = (typeof currentPets !== 'undefined' && Array.isArray(currentPets) ? currentPets : []).map(p => String(p.name || '').trim()).filter(Boolean);
        return names.length ? names.length === 1 ? names[0] : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : 'my dog';
    };
    const link = () => `${SITE}/portal/signup.html?ref=${encodeURIComponent(data?.code || '')}`;
    const message = () => `I use Paws in Stride for ${petWords()} and love them! Sign up with my code ${data?.code} and we both get ${amount()} off: ${link()}`;

    async function claimLeftover() {
        // a code typed at sign-up that wasn't recorded then (no connection): record it now
        const user = typeof currentUser !== 'undefined' ? currentUser : null;
        const code = clean(user?.user_metadata?.referral_code);
        if (!code || !user?.id) return;
        const key = `pis-ref-claimed-${user.id}`;
        try { if (localStorage.getItem(key)) return; } catch (e) { /* ignore */ }
        try {
            const { data: out, error } = await db().rpc('claim_referral_code', { p_code: code });
            if (error) { if (isMissing(error)) return; throw error; }
            if (out) { try { localStorage.setItem(key, '1'); } catch (e) { /* ignore */ } }
        } catch (e) { /* next time */ }
    }

    async function load(force = false) {
        if (!db() || !uid() || state === 'loading') return;
        if (!force && state === 'ready' && Date.now() - loadedAt < 60000) return;
        state = state === 'ready' ? 'ready' : 'loading';
        try {
            await claimLeftover();
            const { data: out, error } = await db().rpc('get_my_referrals');
            if (error) throw error;
            data = out || null;
            state = data?.active && data?.code && !data?.team ? 'ready' : 'off';
            loadedAt = Date.now();
        } catch (error) {
            state = isMissing(error) ? 'off' : (data ? 'ready' : 'idle');
            if (!isMissing(error)) console.warn('Refer a Friend:', error?.message || error);
        }
        draw();
    }

    function cardHtml() {
        return `<div class="prf-band">${svg(ICON.gift, 19)}<span>Refer a Friend</span></div>
            <div class="prf-in">
                <p class="prf-big">Give ${amount()}, Get ${amount()}</p>
                <p class="prf-say">When a friend signs up with your code, you both get ${amount()} credit after their first visit.</p>
                <div class="prf-codeline"><div class="prf-code"><small>Your Code</small><b>${esc(data.code)}</b></div>
                    <button type="button" class="prf-share" data-prf-share>${svg(ICON.share, 18, 2.4)}<span>Share My Code</span></button></div>
            </div>`;
    }
    function draw() {
        const page = document.querySelector('.pis-cp-pf');
        const old = document.getElementById('prf-card');
        if (state !== 'ready' || !page) { old?.remove(); return; }
        const col = page.querySelector('.pis-cp-pf-col.is-left') || page;
        const anchor = col.querySelector('.pis-cp-pf-credit') || col.querySelector('.pis-cp-pf-me');
        const key = JSON.stringify([data.code, data.amount]);
        let card = old;
        if (!card) {
            card = document.createElement('div');
            card.id = 'prf-card';
            card.className = 'prf-card';
            card.setAttribute('role', 'button');
            card.tabIndex = 0;
            card.setAttribute('aria-label', 'Refer a Friend');
        }
        if (card.dataset.key !== key) { card.innerHTML = cardHtml(); card.dataset.key = key; }
        if (anchor) { if (anchor.nextElementSibling !== card) anchor.after(card); }
        else if (card.parentElement !== col) col.prepend(card);
        const w = `${key}|${card.clientWidth}`;
        if (card.clientWidth && card.dataset.fit !== w) { fit(card); card.dataset.fit = w; }
    }
    // shrink first, wrap last
    function fit(card) {
        const big = card.querySelector('.prf-big');
        const code = card.querySelector('.prf-code b');
        const share = card.querySelector('.prf-share');
        if (!big || !card.clientWidth) return;
        for (const [el, sizes] of [[big, [23, 21, 19]], [code, [20, 18, 16]], [share, [17, 16, 15]]]) {
            el.style.fontSize = '';
            for (const size of sizes) { el.style.fontSize = `${size}px`; if (el.scrollWidth <= el.clientWidth + 1) break; }
        }
    }

    async function share() {
        if (!data?.code) return;
        const text = message();
        try {
            const plugin = window.Capacitor?.Plugins?.Share;
            if (plugin?.share) { await plugin.share({ title: 'Paws in Stride', text, dialogTitle: 'Share Your Code' }); return; }
        } catch (e) { if (/cancel/i.test(String(e?.message || e))) return; }
        if (navigator.share) {
            try { await navigator.share({ title: 'Paws in Stride', text }); return; } catch (e) { if (e?.name === 'AbortError') return; }
        }
        toast(await copyText(text) ? 'Copied! Paste it in a text or email to your friend.' : `Your code is ${data.code}`);
    }

    // ---------- the sheet ----------
    let sheet = null;
    let pushed = false;
    function friendsHtml() {
        const list = Array.isArray(data?.friends) ? data.friends : [];
        if (!list.length) return '';
        const day = d => (d ? new Date(`${d}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : '');
        return `<div class="prf-box"><div class="prf-bandsm">Your Friends</div>${list.map(f => {
            const initials = String(f.name || '?').split(/\s+/).map(w => w[0] || '').join('').slice(0, 2).toUpperCase();
            return `<div class="prf-friend"><i aria-hidden="true">${esc(initials)}</i><div><b>${esc(f.name)}</b><small>${f.earned ? `First visit ${esc(day(f.credited_on))}` : `Signed up ${esc(day(f.signed_up))}`}</small></div>` +
                `<span class="prf-chip ${f.earned ? 'is-ok' : 'is-wait'}">${f.earned ? `${money(f.amount)} Earned` : 'After First Visit'}</span></div>`;
        }).join('')}</div>`;
    }
    function open() {
        if (sheet || state !== 'ready') return;
        sheet = document.createElement('div');
        sheet.className = 'prf-shade';
        sheet.innerHTML = `<div class="prf-sheet" role="dialog" aria-modal="true" aria-labelledby="prf-title" tabindex="-1">
            <div class="prf-grab" aria-hidden="true"></div>
            <div class="prf-head"><h2 id="prf-title">Refer a Friend</h2><button type="button" class="prf-x" data-prf-close aria-label="Close">${svg(ICON.x, 18, 2.6)}</button></div>
            <div class="prf-body">
                <div class="prf-box prf-hero">
                    <p class="prf-big">Give ${amount()}, Get ${amount()}</p>
                    <p class="prf-say">Your friend gets ${amount()} off. You get ${amount()} credit. Both are added after their first paid visit.</p>
                    <div class="prf-code"><small>Your Code</small><b>${esc(data.code)}</b></div>
                    <button type="button" class="prf-share" data-prf-share>${svg(ICON.share, 19, 2.4)}<span>Share My Code</span></button>
                    <button type="button" class="prf-copy" data-prf-copy>${svg(ICON.copy, 18, 2.2)}<span>Copy Code</span></button>
                </div>
                <div class="prf-box"><div class="prf-bandsm">How It Works</div><ol class="prf-steps">
                    <li><span>1</span>Share your code by text or email</li>
                    <li><span>2</span>Your friend enters it when they sign up</li>
                    <li><span>3</span>You both get ${amount()} after their first visit</li></ol></div>
                <p class="prf-texthead">The Text Your Friend Gets</p>
                <div class="prf-bubble">${esc(message())}</div>
                ${friendsHtml()}
                ${data.referred_by ? `<p class="prf-by">${esc(data.referred_by.name)} referred you.${data.referred_by.earned ? ` Your ${money(data.referred_by.amount)} welcome credit was added.` : ` Your ${money(data.referred_by.amount)} welcome credit comes after your first paid visit.`}</p>` : ''}
            </div></div>`;
        document.body.appendChild(sheet);
        document.body.classList.add('prf-open');
        // keep each step on one line: shrink a little first, wrap only if it still won't fit
        sheet.querySelectorAll('.prf-steps li').forEach(li => {
            li.style.whiteSpace = 'nowrap';
            for (const size of [15, 14, 13]) { li.style.fontSize = `${size}px`; if (li.scrollWidth <= li.clientWidth + 1) return; }
            li.style.whiteSpace = ''; li.style.fontSize = '';
        });
        sheet.addEventListener('click', event => {
            if (event.target === sheet || event.target.closest('[data-prf-close]')) { close(); return; }
            if (event.target.closest('[data-prf-share]')) { void share(); return; }
            if (event.target.closest('[data-prf-copy]')) { void copyText(data.code).then(done => toast(done ? `Copied ${data.code}` : `Your code is ${data.code}`)); }
        });
        try { history.pushState({ prf: 1 }, ''); pushed = true; } catch (e) { pushed = false; }
        sheet.querySelector('.prf-sheet').focus({ preventScroll: true });
        void load(true).then(() => { if (sheet && data) { const list = sheet.querySelector('.prf-body'); const html = friendsHtml(); const old = list.querySelector('.prf-friend')?.closest('.prf-box'); if (old) old.outerHTML = html || ''; else if (html) list.querySelector('.prf-bubble').insertAdjacentHTML('afterend', html); } });
    }
    function close(fromHistory = false) {
        if (!sheet) return;
        sheet.remove();
        sheet = null;
        document.body.classList.remove('prf-open');
        if (pushed && !fromHistory) { pushed = false; try { history.back(); } catch (e) { /* ignore */ } }
        pushed = false;
    }
    window.addEventListener('popstate', () => { if (sheet) close(true); });
    document.addEventListener('keydown', event => { if (event.key === 'Escape' && sheet) { event.preventDefault(); close(); } });

    function setUpDashboard() {
        addCss();
        document.addEventListener('click', event => {
            const card = event.target.closest?.('#prf-card');
            if (!card) return;
            event.preventDefault();
            if (event.target.closest('[data-prf-share]')) { void share(); return; }
            open();
        });
        document.addEventListener('keydown', event => {
            if ((event.key === 'Enter' || event.key === ' ') && event.target?.id === 'prf-card') { event.preventDefault(); open(); }
        });
        let queued = false;
        const run = () => { queued = false; if (state === 'idle' && uid()) void load(); else draw(); };
        const queue = () => { if (!queued) { queued = true; requestAnimationFrame(run); } };
        new MutationObserver(queue).observe(document.body, { childList: true, subtree: true });
        document.addEventListener('visibilitychange', () => { if (!document.hidden) void load(); });
        window.addEventListener('resize', () => { const card = document.getElementById('prf-card'); if (card) fit(card); });
        queue();
    }

    window.PisRefer = { load, open, close, get data() { return data; }, get state() { return state; } };
    const start = () => (document.querySelector('input[name="client_type"]') ? setUpSignup() : setUpDashboard());
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
    else start();
})();
