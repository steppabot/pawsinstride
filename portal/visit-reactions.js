/* Paws in Stride: reactions and notes on a finished visit (clients). Load on dashboard.html after visit-ready.js.
   - Under a finished visit's report (walks, drop-ins), or under the Sit Complete / Boarding Complete card (a stay's
     nights share one): a card in the service's color with five reactions (Love, So Cute, Funny, High Five, Thanks),
     drawn in the app's style (react-icons.js). Tap one to send it, tap another to change it, tap it again to take it back.
     Under them, notes for the walker, and the walker's or owner's replies.
   - A reply shows in the client's notifications; tapping it opens that visit at the notes.
   The reactions and notes are kept in the database (10-paws-visit-reactions.sql). Until that has been run,
   none of this shows. What the client has sent is kept on the phone too, so it shows the moment a report
   opens (the visit screen's loader waits for it the first time). */
(() => {
    'use strict';
    if (window.PisVisitReact) return;

    const REACTIONS = [
        { key: 'love', emoji: '❤️', label: 'Love', said: 'You Loved This {W}' },
        { key: 'cute', emoji: '😍', label: 'So Cute', said: 'You Said So Cute' },
        { key: 'funny', emoji: '😂', label: 'Funny', said: 'You Found This {W} Funny' },
        { key: 'high_five', emoji: '🙌🏻', label: 'High Five', said: 'You Sent a High Five' },
        { key: 'thanks', emoji: '🙏', label: 'Thanks', said: 'You Said Thanks' }
    ];
    const byKey = Object.fromEntries(REACTIONS.map(r => [r.key, r]));
    // the app's own drawings (react-icons.js); the phone's emoji if that file isn't there
    const ico = (key, size) => (typeof window.pisReactIcon === 'function' ? window.pisReactIcon(key, size) : `<span class="pis-vr-e" aria-hidden="true">${byKey[key]?.emoji || ''}</span>`);
    const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
    const isMissing = e => ['PGRST202', 'PGRST205', '42883', '42P01'].includes(String(e?.code || '')) ||
        /could not find the function|does not exist|schema cache/i.test(String(e?.message || ''));
    const db = () => (typeof supabaseClient !== 'undefined' ? supabaseClient : null);
    const uid = () => (typeof currentUser !== 'undefined' && currentUser?.id) || null;
    const allVisits = () => (typeof currentVisits !== 'undefined' && Array.isArray(currentVisits) ? currentVisits : []);
    const findVisit = id => allVisits().find(v => Number(v.id) === Number(id)) || null;
    const words = v => `${v?.service_type || ''} ${v?.service_name || ''}`.toLowerCase();
    const isMeet = v => /meet[\s_-]*(&|and)?[\s_-]*greet/.test(words(v));
    const isDone = v => Boolean(v) && !/cancel/.test(String(v.status || '').toLowerCase()) &&
        (Boolean(v.completed_at) || String(v.status || '').toLowerCase() === 'completed');
    const kindOf = v => {
        const t = words(v);
        if (/board/.test(t)) return 'board';
        if (/drop/.test(t)) return 'drop';
        if (/pet[\s_-]*sit/.test(t)) return 'sit';
        if (/walk/.test(t)) return 'walk';
        return 'visit';
    };
    const NOUN = { walk: 'Walk', drop: 'Visit', sit: 'Sit', board: 'Stay', visit: 'Visit' };
    const stayOf = visit => {
        try {
            const stays = typeof clientBoardingData !== 'undefined' && Array.isArray(clientBoardingData?.stays) ? clientBoardingData.stays : [];
            return stays.find(s => s.booking_group_id && s.booking_group_id === visit.booking_group_id) || null;
        } catch (e) { return null; }
    };
    const DID = { walk: 'walked', drop: 'visited', sit: 'cared for', board: 'cared for', visit: 'visited' };
    const petNames = v => {
        try { return (typeof getPetsForVisit === 'function' ? getPetsForVisit(v) : []).map(p => String(p?.name || '').trim()).filter(Boolean); }
        catch (e) { return []; }
    };
    const andList = names => names.length <= 1 ? (names[0] || 'your pets') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
    const when = value => {
        const d = new Date(value);
        if (Number.isNaN(d.getTime())) return '';
        const tz = 'America/Chicago';
        const day = x => x.toLocaleDateString('en-US', { timeZone: tz });
        const time = d.toLocaleTimeString('en-US', { timeZone: tz, hour: 'numeric', minute: '2-digit' });
        return day(d) === day(new Date()) ? time : `${d.toLocaleDateString('en-US', { timeZone: tz, month: 'short', day: 'numeric' })}, ${time}`;
    };
    const friendly = e => {
        const m = String(e?.message || '');
        if (!navigator.onLine) return "You're offline. Try again when you're back online.";
        if (/^(Write a note first|A note can be up to|You can react once|Notes can be left once|Pick one of the reactions|This visit has a lot of notes|This visit could not be found|Sign in first)/.test(m)) return m;
        return "That didn't send. Please try again.";
    };
    const tick = () => { try { window.PisHaptics?.selection?.(); } catch (e) { /* a nice extra */ } };

    const PAW = '<svg viewBox="0 0 24 24" fill="currentColor"><ellipse cx="6.5" cy="9.5" rx="2" ry="2.6"/><ellipse cx="11" cy="6.5" rx="2" ry="2.6"/><ellipse cx="16" cy="7.5" rx="2" ry="2.6"/><ellipse cx="19" cy="12" rx="1.8" ry="2.3"/><path d="M12 11.5c3 0 5.5 3.6 5.5 5.7 0 1.6-1.5 2.3-3 2-1-.2-1.6-.6-2.5-.6s-1.5.4-2.5.6c-1.5.3-3-.4-3-2 0-2.1 2.5-5.7 5.5-5.7z"/></svg>';
    const SEND = '<svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4.5 12h14M13 6l6 6-6 6"/></svg>';

    const CSS = `
    .pis-vr-card { box-sizing: border-box; margin: 12px 0 0; border: 1px solid #E3EAF1; border-radius: 20px; background: #fff; box-shadow: 0 6px 16px rgba(20,48,79,.06); overflow: hidden; color: #14304F; text-align: left; }
    .pis-vr-card.is-pending .pis-vr-chips, .pis-vr-card.is-pending .pis-vr-thread { visibility: hidden; }
    .pis-vr-head { display: flex; align-items: center; gap: 11px; padding: 12px 16px; border-bottom: 1px solid #EEF2F6; }
    .pis-vr-face { flex: none; width: 40px; height: 40px; border-radius: 50%; display: flex; align-items: center; justify-content: center; background: #FFF1DF; color: #C2620F; font: 800 16px/1 -apple-system, system-ui, sans-serif; }
    .pis-vr-face svg { width: 21px; height: 21px; }
    .pis-vr-head-copy { flex: 1 1 auto; min-width: 0; }
    .pis-vr-title { margin: 0; font: 600 19px/1.15 "Fredoka", ui-rounded, system-ui, sans-serif; color: #14304F; white-space: nowrap; }
    .pis-vr-sub { margin: 2px 0 0; font: 500 14px/1.3 -apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", Roboto, sans-serif; color: #51677F; white-space: nowrap; }
    .pis-vr-in { display: flex; flex-direction: column; gap: 14px; padding: 16px 14px; }
    .pis-vr-chips { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 8px; }
    .pis-vr-chip { all: unset; box-sizing: border-box; position: relative; height: 58px; display: flex; align-items: center; justify-content: center; border: 1.5px solid #DCE6EF; border-radius: 16px; background: #fff; cursor: pointer; -webkit-tap-highlight-color: transparent; transition: transform .12s ease, background-color .15s ease, border-color .15s ease; }
    .pis-vr-chip .pis-vr-e { font-size: 28px; line-height: 1; font-family: "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif; transition: transform .15s ease; }
    .pis-vr-chip .pis-react-icon { display: block; transition: transform .15s ease; }
    .pis-vr-chip:active { transform: scale(.94); }
    .pis-vr-chip[aria-pressed="true"] { border: 2px solid var(--pk-ring, #2F7FD6); background: var(--pkb, #EAF3FD); box-shadow: 0 6px 14px rgba(20,48,79,.14); }
    .pis-vr-chip[aria-pressed="true"] :is(.pis-vr-e, .pis-react-icon) { transform: scale(1.14); }
    .pis-vr-chip .pis-vr-paw { position: absolute; color: #F47B20; pointer-events: none; }
    .pis-vr-chip .pis-vr-paw svg { display: block; width: 100%; height: 100%; }
    .pis-vr-chip .pis-vr-paw.is-a { top: -7px; right: -5px; width: 15px; height: 15px; transform: rotate(18deg); }
    .pis-vr-chip .pis-vr-paw.is-b { top: 3px; left: -6px; width: 11px; height: 11px; color: #F8A534; transform: rotate(-24deg); }
    .pis-vr-chip.is-pop :is(.pis-vr-e, .pis-react-icon) { animation: pis-vr-pop .32s ease; }
    @keyframes pis-vr-pop { 0% { transform: scale(1); } 45% { transform: scale(1.32); } 100% { transform: scale(1.14); } }
    .pis-vr-chip:focus-visible, .pis-vr-send:focus-visible { outline: 3px solid rgba(242,107,33,.45); outline-offset: 2px; }
    .pis-vr-thread { display: flex; flex-direction: column; gap: 10px; }
    .pis-vr-thread:empty { display: none; }
    .pis-vr-note { max-width: 82%; display: flex; flex-direction: column; gap: 4px; }
    .pis-vr-note.is-me { align-self: flex-end; align-items: flex-end; }
    .pis-vr-note.is-them { align-self: flex-start; align-items: flex-start; }
    .pis-vr-bubble { padding: 10px 13px; font: 400 15.5px/1.4 -apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", Roboto, sans-serif; white-space: pre-wrap; overflow-wrap: anywhere; }
    .pis-vr-note.is-me .pis-vr-bubble { background: var(--pkg, linear-gradient(135deg, #2F7FD6, #1F63B8)); color: #fff; border-radius: 16px 16px 4px 16px; }
    .pis-vr-note.is-them .pis-vr-bubble { background: #FFF4E8; color: #14304F; border: 1px solid #F6DFC4; border-radius: 16px 16px 16px 4px; }
    .pis-vr-note.is-sending .pis-vr-bubble { opacity: .7; }
    .pis-vr-meta { font: 600 12.5px/1.2 -apple-system, system-ui, sans-serif; color: #51677F; white-space: nowrap; }
    .pis-vr-compose { display: flex; flex-direction: column; gap: 8px; }
    .pis-vr-label { font: 700 15px/1.2 -apple-system, system-ui, sans-serif; color: #14304F; white-space: nowrap; }
    .pis-vr-box { box-sizing: border-box; width: 100%; min-height: 84px; max-height: 160px; resize: none; border: 1.5px solid #DCE6EF; border-radius: 14px; background: #F8FAFC; padding: 11px 13px; font: 400 16px/1.4 -apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", Roboto, sans-serif; color: #14304F; outline: none; }
    .pis-vr-box:focus { border-color: var(--pk-ring, #2F7FD6); background: #fff; }
    .pis-vr-box::placeholder { color: #7A8DA1; }
    .pis-vr-send { all: unset; box-sizing: border-box; min-height: 50px; display: flex; align-items: center; justify-content: center; gap: 8px; padding: 0 16px; border-radius: 14px; background: var(--pkg, linear-gradient(135deg, #2F7FD6, #1F63B8)); color: #fff; font: 700 16px/1 -apple-system, system-ui, sans-serif; cursor: pointer; white-space: nowrap; }
    .pis-vr-send[disabled] { opacity: .55; cursor: default; }
    .pis-vr-send svg { display: none; }
    .pis-vr-compose.is-compact { flex-direction: row; align-items: flex-end; }
    .pis-vr-compose.is-compact .pis-vr-label { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
    .pis-vr-compose.is-compact .pis-vr-box { flex: 1 1 auto; min-width: 0; min-height: 48px; height: 48px; padding: 12px 13px; }
    .pis-vr-compose.is-compact .pis-vr-send { flex: none; width: 48px; min-height: 48px; height: 48px; padding: 0; }
    .pis-vr-compose.is-compact .pis-vr-send span { display: none; }
    .pis-vr-compose.is-compact .pis-vr-send svg { display: block; }
    .pis-vr-msg { margin: -4px 0 0; font: 600 14px/1.35 -apple-system, system-ui, sans-serif; color: #B42318; }
    .pis-vr-msg:empty { display: none; }
    .pis-vr-msg.is-ok { color: #1E7A43; }
    .upcoming-service-card > .pis-vr-card { order: 2; margin: 0; }
    .pis-kind-walk { --pk-ring: #2F7FD6; } .pis-kind-drop { --pk-ring: #14B5D0; } .pis-kind-sit { --pk-ring: #D6467F; }
    .pis-kind-board { --pk-ring: #E07A1F; } .pis-kind-visit { --pk-ring: #2F7FD6; }
    @media (prefers-reduced-motion: reduce) { .pis-vr-chip, .pis-vr-chip :is(.pis-vr-e, .pis-react-icon) { transition: none; } .pis-vr-chip.is-pop :is(.pis-vr-e, .pis-react-icon) { animation: none; } }`;

    // ================= DATA =================
    // rows: visit id -> { reaction, walker, notes: [{ id, from, name, body, at, mine, sending }] }
    let rows = new Map();
    let rowsUser = null;
    let status = 'idle';        // idle (nothing yet) | ready | failed (no answer, nothing kept) | off (not set up)
    let loading = null;
    let loadedAt = 0;
    const busy = new Map();     // visit id -> sends in flight
    const said = new Map();     // visit id -> { text, ok }
    const KEY = () => `pis-vr-mine:${uid()}`;

    function clean(r) {
        return {
            visit_id: Number(r?.visit_id),
            reaction: byKey[r?.reaction] ? r.reaction : null,
            walker: r?.walker ? String(r.walker) : null,
            notes: (Array.isArray(r?.notes) ? r.notes : []).filter(n => n && n.body).map(n => ({
                id: n.id, from: n.from === 'staff' ? 'staff' : 'client', name: n.name || null,
                body: String(n.body), at: n.at, mine: Boolean(n.mine)
            }))
        };
    }
    function userCheck() {
        const me = uid();
        if (me === rowsUser) return;
        rowsUser = me;
        rows = new Map();
        status = 'idle';
        loadedAt = 0;
        if (!me) return;
        try {
            const kept = JSON.parse(localStorage.getItem(KEY()) || 'null');
            if (Array.isArray(kept?.rows)) {
                rows = new Map(kept.rows.map(clean).map(r => [r.visit_id, r]));
                status = 'ready';
            }
        } catch (e) { /* start fresh */ }
    }
    function keep() {
        try {
            const list = [...rows.values()].map(r => ({ ...r, notes: r.notes.filter(n => !n.sending) }));
            localStorage.setItem(KEY(), JSON.stringify({ at: Date.now(), rows: list }));
        } catch (e) { /* the phone is full: it still works, just not kept */ }
    }
    function rowFor(id) {
        let row = rows.get(id);
        if (!row) { row = { visit_id: id, reaction: null, walker: null, notes: [] }; rows.set(id, row); }
        return row;
    }

    async function load(force = false) {
        userCheck();
        if (!db() || !uid() || status === 'off') return;
        if (loading) return loading;
        if (!force && status === 'ready' && loadedAt && Date.now() - loadedAt < 30000) return;
        const me = uid();
        loading = (async () => {
            try {
                const { data, error } = await db().rpc('pis_vr_mine');
                if (error) throw error;
                if (uid() !== me) return;
                const next = new Map((Array.isArray(data) ? data : []).map(clean).map(r => [r.visit_id, r]));
                // a send still on its way keeps what this phone shows for that visit
                for (const id of busy.keys()) if (rows.has(id)) next.set(id, rows.get(id));
                rows = next;
                status = 'ready';
                loadedAt = Date.now();
                keep();
            } catch (error) {
                if (isMissing(error)) {
                    status = 'off';
                    rows = new Map();
                    try { localStorage.removeItem(KEY()); } catch (e) { /* ignore */ }
                } else {
                    if (status !== 'ready') status = 'failed';
                    console.warn('Visit reactions:', error?.message || error);
                }
            } finally {
                loading = null;
                place();
            }
        })();
        return loading;
    }

    // ================= THE CARD UNDER A REPORT =================
    const cards = new Map();    // visit id -> card element (kept, so a note being typed survives a redraw)
    let typing = null;          // { id, at, start, end } while a note box is in use

    function cardFor(id) {
        let card = cards.get(id);
        if (card) return card;
        card = document.createElement('section');
        card.className = 'pis-vr-card';
        card.dataset.pisVr = String(id);
        card.setAttribute('aria-label', 'Reactions and notes');
        card.innerHTML = `<div class="pis-vr-head"></div>
            <div class="pis-vr-in">
                <div class="pis-vr-chips" role="group" aria-label="Reactions"></div>
                <div class="pis-vr-thread"></div>
                <div class="pis-vr-compose">
                    <label class="pis-vr-label" for="pis-vr-box-${id}"></label>
                    <textarea class="pis-vr-box" id="pis-vr-box-${id}" rows="3" maxlength="1000" enterkeyhint="enter" autocomplete="off"></textarea>
                    <button type="button" class="pis-vr-send" data-pis-vr-send="${id}">${SEND}<span>Send Note</span></button>
                </div>
                <p class="pis-vr-msg" role="status" aria-live="polite"></p>
            </div>`;
        cards.set(id, card);
        return card;
    }

    function headHtml(visit, row) {
        const kind = kindOf(visit);
        const noun = NOUN[kind];
        const walker = row.walker;
        const picked = byKey[row.reaction];
        const title = picked ? picked.said.replace('{W}', noun) : `React to This ${noun}`;
        const sub = picked
            ? (walker ? `Sent to ${walker} and Paws in Stride` : 'Sent to Paws in Stride')
            : (walker ? `${walker} ${DID[kind]} ${andList(petNames(visit))}` : `Tell Paws in Stride how it went`);
        const face = walker ? esc(walker.slice(0, 1).toUpperCase()) : PAW;
        return `<span class="pis-vr-face" aria-hidden="true">${face}</span>
            <div class="pis-vr-head-copy"><h4 class="pis-vr-title">${esc(title)}</h4><p class="pis-vr-sub">${esc(sub)}</p></div>`;
    }
    function chipsHtml(row, popped) {
        return REACTIONS.map(r => {
            const on = row.reaction === r.key;
            return `<button type="button" class="pis-vr-chip${on && popped === r.key ? ' is-pop' : ''}" data-pis-vr-react="${r.key}" aria-pressed="${on}" aria-label="${r.label}" title="${r.label}">` +
                ico(r.key, 30) +
                (on ? `<span class="pis-vr-paw is-a" aria-hidden="true">${PAW}</span><span class="pis-vr-paw is-b" aria-hidden="true">${PAW}</span>` : '') +
                '</button>';
        }).join('');
    }
    function threadHtml(row) {
        return row.notes.map(n => {
            const me = n.from === 'client';
            const who = me ? 'You' : (n.name || 'Paws in Stride');
            const stamp = n.sending ? 'Sending…' : when(n.at);
            return `<div class="pis-vr-note ${me ? 'is-me' : 'is-them'}${n.sending ? ' is-sending' : ''}">` +
                `<div class="pis-vr-bubble">${esc(n.body)}</div><span class="pis-vr-meta">${esc(who)}${stamp ? ` · ${esc(stamp)}` : ''}</span></div>`;
        }).join('');
    }

    let popped = null;          // { id, key } the reaction just tapped (it pops once)
    function paintCard(card, visit) {
        const id = Number(visit.id);
        const row = rows.get(id) || { reaction: null, walker: null, notes: [] };
        const waiting = status === 'idle';
        card.classList.toggle('is-pending', waiting);
        const pop = popped?.id === id ? popped.key : null;
        const head = headHtml(visit, row);
        const headEl = card.querySelector('.pis-vr-head');
        if (headEl.dataset.k !== head) { headEl.innerHTML = head; headEl.dataset.k = head; card.dataset.fit = ''; }
        const chips = chipsHtml(row, pop);
        const chipsEl = card.querySelector('.pis-vr-chips');
        if (chipsEl.dataset.k !== chips) { chipsEl.innerHTML = chips; chipsEl.dataset.k = chips; }
        const thread = threadHtml(row);
        const threadEl = card.querySelector('.pis-vr-thread');
        if (threadEl.dataset.k !== thread) { threadEl.innerHTML = thread; threadEl.dataset.k = thread; }
        const compact = row.notes.length > 0;
        const compose = card.querySelector('.pis-vr-compose');
        compose.classList.toggle('is-compact', compact);
        const label = compact ? `Add a Note${row.walker ? ` for ${row.walker}` : ''}` : `Leave a Note${row.walker ? ` for ${row.walker}` : ''}`;
        const labelEl = compose.querySelector('.pis-vr-label');
        if (labelEl.textContent !== label) labelEl.textContent = label;
        const box = compose.querySelector('.pis-vr-box');
        const hint = compact ? 'Add a Note' : 'Say thanks or ask a question';
        if (box.placeholder !== hint) box.placeholder = hint;
        if (box.rows !== (compact ? 1 : 3)) box.rows = compact ? 1 : 3;
        size(box);
        const send = compose.querySelector('.pis-vr-send');
        send.setAttribute('aria-label', 'Send Note');
        send.disabled = (busy.get(id) || 0) > 0 && card.dataset.noteSending === '1';
        const msg = said.get(id);
        const msgEl = card.querySelector('.pis-vr-msg');
        if (msgEl.textContent !== (msg?.text || '')) msgEl.textContent = msg?.text || '';
        msgEl.classList.toggle('is-ok', Boolean(msg?.ok));
        fit(card);
    }

    // a note box grows with what's typed (up to a point)
    function size(box) {
        const compact = box.closest('.pis-vr-compose')?.classList.contains('is-compact');
        if (!box.value) { box.style.height = ''; return; }
        box.style.height = 'auto';
        const min = compact ? 48 : 84;
        box.style.height = `${Math.min(160, Math.max(min, box.scrollHeight + 3))}px`;
    }

    // shrink first, never wrap or cut off
    function shrink(el, from, to) {
        if (!el || !el.clientWidth) return;
        el.style.fontSize = '';
        let px = from;
        while (el.scrollWidth > el.clientWidth + 0.5 && px > to) { px -= 0.5; el.style.fontSize = `${px}px`; }
        if (el.scrollWidth > el.clientWidth + 0.5) el.style.whiteSpace = 'normal';
        else el.style.whiteSpace = '';
    }
    function fit(card) {
        const w = card.clientWidth;
        if (!w || card.dataset.fit === String(w)) return;
        card.dataset.fit = String(w);
        shrink(card.querySelector('.pis-vr-title'), 19, 15);
        shrink(card.querySelector('.pis-vr-sub'), 14, 12);
        shrink(card.querySelector('.pis-vr-compose:not(.is-compact) .pis-vr-label'), 15, 13);
    }

    // ================= PUT THEM IN PLACE =================
    let placing = false;
    function place() {
        if (placing) return;
        placing = true;
        try {
            userCheck();
            const on = status !== 'off' && Boolean(uid());
            // walks and drop-ins: under the visit report (one card per visit: the open screen wins)
            const best = new Map();
            const offer = (id, anchor, visit, open) => {
                const had = best.get(id);
                if (!had || (open && !had.open)) best.set(id, { anchor, open, visit });
            };
            if (on) {
                for (const mount of document.querySelectorAll('.client-visit-report-mount')) {
                    const id = Number(String(mount.id || '').replace(/\D+/g, ''));
                    if (!id || mount.hidden || mount.style.display === 'none' || !mount.querySelector('.client-visit-report')) continue;
                    const visit = findVisit(id);
                    if (!isDone(visit) || isMeet(visit) || ['sit', 'board'].includes(kindOf(visit))) continue;
                    offer(id, mount, visit, Boolean(mount.closest('.csd-overlay:not([hidden])')));
                }
                // pet sits and boarding have no report (their updates tell the story): under the Sit Complete /
                // Boarding Complete card. A stay's nights share one reaction, kept on the stay's first night.
                for (const done of document.querySelectorAll('.upcoming-service-card:is(.pis-kind-sit, .pis-kind-board) > .pis-live.is-done')) {
                    const overlay = done.closest('.csd-overlay');
                    let id = Number(done.dataset.pisDoneVisit || done.dataset.pisVisit || String(overlay?.dataset.csdKey || '').split(':')[0]);
                    let visit = findVisit(id);
                    if (!visit) continue;
                    if (kindOf(visit) === 'board') {
                        const stay = stayOf(visit);
                        if (!stay || String(stay.status || '').toLowerCase() !== 'completed') continue;
                        id = Number(stay.primary_visit_id) || id;
                        visit = findVisit(id) || visit;
                    }
                    if (!isDone(visit)) continue;
                    offer(id, done, visit, Boolean(overlay && !overlay.hidden));
                }
            }
            for (const [id, card] of cards) {
                if (!best.has(id) && card.isConnected) card.remove();
            }
            for (const [id, { anchor, visit }] of best) {
                const card = cardFor(id);
                if (anchor.nextElementSibling !== card) {
                    anchor.after(card);
                    refocus(card, id);
                }
                paintCard(card, visit);
            }
        } finally {
            placing = false;
        }
    }
    // a note being typed when its screen was redrawn keeps the keyboard up
    function refocus(card, id) {
        if (!typing || typing.id !== id || Date.now() - typing.at > 15000) return;
        const box = card.querySelector('.pis-vr-box');
        if (!box || document.activeElement === box) return;
        if (document.activeElement && document.activeElement !== document.body) return;
        try { box.focus({ preventScroll: true }); box.setSelectionRange(typing.start, typing.end); } catch (e) { /* fine */ }
    }

    // ================= SENDING =================
    function say(id, text, ok = false) {
        if (text) said.set(id, { text, ok }); else said.delete(id);
        place();
        clearTimeout(say[id]);
        if (text) say[id] = setTimeout(() => { if (said.get(id)?.text === text) { said.delete(id); place(); } }, ok ? 2600 : 6000);
    }
    const chains = new Map();
    function queue(id, job) {
        const next = (chains.get(id) || Promise.resolve()).then(job, job);
        chains.set(id, next);
        next.finally(() => { if (chains.get(id) === next) chains.delete(id); });
        return next;
    }

    function react(id, key) {
        const visit = findVisit(id);
        if (!isDone(visit) || status === 'off') return;
        if (!navigator.onLine) { say(id, "You're offline. Try again when you're back online."); return; }
        const row = rowFor(id);
        const next = row.reaction === key ? null : key;
        row.reaction = next;
        popped = next ? { id, key: next } : null;
        tick();
        busy.set(id, (busy.get(id) || 0) + 1);
        say(id, '');
        place();
        setTimeout(() => { if (popped?.id === id && popped.key === next) { popped = null; place(); } }, 400);
        void queue(id, async () => {
            try {
                const { data, error } = await db().rpc('pis_vr_react', { p_visit_id: id, p_reaction: next || '' });
                if (error) throw error;
                if (rowFor(id).reaction === next && data && 'reaction' in data) rowFor(id).reaction = byKey[data.reaction] ? data.reaction : null;
                keep();
            } catch (error) {
                if (isMissing(error)) { status = 'off'; place(); return; }
                say(id, friendly(error));
                busy.set(id, Math.max(0, (busy.get(id) || 1) - 1));
                if (!busy.get(id)) busy.delete(id);
                await load(true);
                return;
            }
            busy.set(id, Math.max(0, (busy.get(id) || 1) - 1));
            if (!busy.get(id)) busy.delete(id);
            place();
        });
    }

    function sendNote(id) {
        const card = cards.get(id);
        const box = card?.querySelector('.pis-vr-box');
        if (!box || status === 'off') return;
        const text = box.value.trim();
        if (!text) { say(id, 'Write a note first.'); box.focus(); return; }
        if (text.length > 1000) { say(id, 'A note can be up to 1,000 letters.'); return; }
        if (!navigator.onLine) { say(id, "You're offline. Try again when you're back online."); return; }
        const row = rowFor(id);
        const temp = { id: `sending-${Date.now()}`, from: 'client', name: null, body: text, at: new Date().toISOString(), mine: true, sending: true };
        row.notes.push(temp);
        box.value = '';
        size(box);
        typing = null;
        busy.set(id, (busy.get(id) || 0) + 1);
        card.dataset.noteSending = '1';
        say(id, '');
        place();
        void queue(id, async () => {
            try {
                const { data, error } = await db().rpc('pis_vr_note', { p_visit_id: id, p_body: text });
                if (error) throw error;
                const r = rowFor(id);
                const saved = clean({ visit_id: id, notes: [data] }).notes[0];
                r.notes = r.notes.filter(n => n !== temp && !(saved && n.id === saved.id));
                if (saved) r.notes.push(saved);
                r.notes.sort((a, b) => String(a.at).localeCompare(String(b.at)));
                keep();
                say(id, 'Sent ✓', true);
            } catch (error) {
                const r = rowFor(id);
                r.notes = r.notes.filter(n => n !== temp);
                if (isMissing(error)) { status = 'off'; place(); return; }
                // give the note back so nothing typed is lost
                if (!box.value.trim()) box.value = text;
                else if (!box.value.includes(text)) box.value = `${text}\n${box.value}`;
                size(box);
                say(id, friendly(error));
            } finally {
                busy.set(id, Math.max(0, (busy.get(id) || 1) - 1));
                if (!busy.get(id)) busy.delete(id);
                card.dataset.noteSending = '';
                place();
            }
        });
    }

    // ================= A REPLY IN NOTIFICATIONS =================
    function openAtNotes(visitId) {
        const visit = findVisit(visitId);
        if (!visit || typeof window.openClientVisitScreen !== 'function') return false;
        try { if (typeof closeClientNotificationCenter === 'function') closeClientNotificationCenter(); } catch (e) { /* fine */ }
        if (!window.openClientVisitScreen(visit)) return false;
        void load(true);
        const begun = Date.now();
        const go = () => {
            const overlay = document.querySelector('.csd-overlay:not([hidden])');
            const card = overlay?.querySelector(`.pis-vr-card[data-pis-vr="${Number(visitId)}"]`);
            if (card && !overlay.classList.contains('pis-vs-wait')) {
                card.scrollIntoView({ block: 'center', behavior: 'smooth' });
                return;
            }
            if (Date.now() - begun < 6000) setTimeout(go, 120);
        };
        setTimeout(go, 150);
        return true;
    }
    function hookNotifications() {
        if (typeof window.handleClientNotificationAction !== 'function' || window.handleClientNotificationAction.__pisVr) return;
        const original = window.handleClientNotificationAction;
        const wrapped = async function (notificationId) {
            try {
                const list = typeof currentClientNotifications !== 'undefined' && Array.isArray(currentClientNotifications) ? currentClientNotifications : [];
                const note = list.find(n => Number(n.id) === Number(notificationId));
                if (note && String(note.notification_type || '').toLowerCase() === 'visit_note_reply') {
                    const visitId = Number(note.metadata?.visit_id || note.entity_id);
                    if (visitId && openAtNotes(visitId)) return;   // (it was already marked read by the tap)
                }
            } catch (error) { console.warn('Visit reactions (notification):', error); }
            return original.apply(this, arguments);
        };
        wrapped.__pisVr = true;
        window.handleClientNotificationAction = wrapped;
    }

    // ================= LIVE: a reply shows up without a refresh =================
    let live = null;
    function listen() {
        const me = uid();
        if (!me || !db()?.channel || status === 'off' || live?.user === me) return;
        try {
            if (live?.channel) db().removeChannel?.(live.channel);
            const channel = db().channel(`pis-vr-${me}`)
                .on('postgres_changes', { event: '*', schema: 'public', table: 'visit_notes', filter: `client_id=eq.${me}` }, () => void load(true))
                .on('postgres_changes', { event: '*', schema: 'public', table: 'visit_reactions', filter: `client_id=eq.${me}` }, () => void load(true))
                .subscribe();
            live = { user: me, channel };
        } catch (error) { live = { user: me, channel: null }; }
    }

    // ================= START =================
    function start() {
        if (!document.getElementById('pis-vr-css')) {
            const style = document.createElement('style');
            style.id = 'pis-vr-css';
            style.textContent = CSS;
            document.head.appendChild(style);
        }
        document.addEventListener('click', event => {
            const chip = event.target.closest?.('[data-pis-vr-react]');
            if (chip) {
                const id = Number(chip.closest('[data-pis-vr]')?.dataset.pisVr);
                if (id) { event.preventDefault(); event.stopPropagation(); react(id, chip.dataset.pisVrReact); }
                return;
            }
            const send = event.target.closest?.('[data-pis-vr-send]');
            if (send) { event.preventDefault(); event.stopPropagation(); if (!send.disabled) sendNote(Number(send.dataset.pisVrSend)); }
        }, true);
        const track = event => {
            const box = event.target;
            if (!box?.classList?.contains('pis-vr-box')) return;
            const id = Number(box.closest('[data-pis-vr]')?.dataset.pisVr);
            if (event.type === 'input') size(box);
            typing = { id, at: Date.now(), start: box.selectionStart || 0, end: box.selectionEnd || 0 };
        };
        document.addEventListener('input', track, true);
        document.addEventListener('focusin', track, true);
        document.addEventListener('keyup', track, true);
        window.addEventListener('resize', () => { for (const card of cards.values()) { card.dataset.fit = ''; if (card.isConnected) fit(card); } });

        // put the cards in right away (a microtask, before the visit screen's loader looks again)
        let first = true;
        new MutationObserver(list => {
            if (placing) return;
            if (list.every(m => m.target.closest?.('.pis-vr-card'))) return;
            place();
            if (first && uid()) { first = false; void load(); listen(); hookNotifications(); }
        }).observe(document.body, { childList: true, subtree: true });
        // a visit screen opening: check for anything new (at most every 30 seconds)
        new MutationObserver(list => {
            if (list.some(m => m.target.classList?.contains('csd-overlay') && !m.target.hidden)) void load();
        }).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['hidden'] });
        document.addEventListener('visibilitychange', () => { if (!document.hidden) void load(); });
        const wait = setInterval(() => {
            if (!uid()) return;
            clearInterval(wait);
            userCheck();
            place();
            void load();
            listen();
            hookNotifications();
        }, 150);
        place();
    }

    window.PisVisitReact = {
        load, place, react, sendNote, openAtNotes,
        get status() { return status; },
        get rows() { return rows; }
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
    else start();
})();
