/* Paws in Stride: the owner cancels a client's visit. Load AFTER admin.js.
   - The open visit (the visit popup) gets a Cancel Visit button when the visit hasn't
     started yet. Owner account only; team members never see it.
   - The sheet shows what the client paid and what goes back to their account credit:
       Full Credit    everything they paid for it
       50% Late Rule  your cancellation policy, exactly as if they cancelled it themselves
                      right now (50% with less than 24 hours' notice). With more notice the
                      policy gives full credit too, so there's just the one choice.
     A visit that isn't paid yet is just cancelled: nothing to credit.
   - "Also cancel the other N upcoming visits in this booking".
   - An optional reason; the client sees it in the notification about the cancellation.
   Uses admin_preview_visit_cancellation and admin_cancel_visit (11-paws-owner-cancel.sql). */
(function () {
    'use strict';
    if (typeof supabaseClient === 'undefined') return;

    const isOwner = () => typeof currentUser !== 'undefined' && Boolean(currentUser?.id) &&
        Boolean(window.PIS_STAFF_ROLE) && window.PIS_STAFF_ROLE !== 'employee' && !window.pisTeam?.isEmployee?.();
    const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
    const money = n => Number(n || 0).toLocaleString('en-US', { style: 'currency', currency: 'USD' });
    const visits = () => (typeof allVisits !== 'undefined' && Array.isArray(allVisits) ? allVisits : []);
    const findVisit = id => visits().find(v => Number(v.id) === Number(id));
    const profiles = () => (typeof allProfiles !== 'undefined' && Array.isArray(allProfiles) ? allProfiles : []);
    const clientOf = v => profiles().find(p => p.id === v?.client_id);
    const firstName = v => String(clientOf(v)?.full_name || '').trim().split(/\s+/)[0] || 'the client';
    const todayChicago = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
    const dateWords = s => { const [y, m, d] = String(s || '').slice(0, 10).split('-').map(Number); return y ? new Date(y, m - 1, d, 12).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }) : ''; };
    const serviceWords = v => {
        if (typeof pisShortServiceName === 'function') { try { const s = pisShortServiceName(v); if (s) return s; } catch (e) { /* ignore */ } }
        return String(v?.service_name || v?.service_type || 'Visit').replace(/\s*-\s*\d+\s*min.*$/i, '').trim() || 'Visit';
    };
    const petsOf = v => {
        const ids = (typeof allVisitPets !== 'undefined' ? allVisitPets : []).filter(x => Number(x.visit_id) === Number(v.id)).map(x => x.pet_id);
        const pets = (typeof allPets !== 'undefined' ? allPets : []).filter(p => ids.includes(p.id) || (!ids.length && v.pet_id && p.id === v.pet_id));
        return pets.map(p => p.name).filter(Boolean);
    };
    const svg = (inner, size = 20, width = 2) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;
    const ICON = {
        cancel: '<rect x="3.5" y="5" width="17" height="15" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4M9.5 13.5l5 5M14.5 13.5l-5 5"/>',
        x: '<path d="M6 6l12 12M18 6L6 18"/>',
        check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
        info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5M12 8h.01"/>'
    };

    // a visit the owner can still cancel: not started, not done, not cancelled, not a boarding pick-up line
    function cancellable(v) {
        if (!v) return false;
        const status = String(v.status || '').trim().toLowerCase();
        if (['cancelled', 'completed', 'checked_in', 'in_progress'].includes(status)) return false;
        if (v.checked_in_at || v.completed_at || v.cancelled_at || v.boarding_pickup_display_only) return false;
        return true;
    }
    // the same booking: same client and booking group (or checkout), from today on, still cancellable
    function sameBooking(v) {
        const key = v.booking_group_id || v.checkout_id;
        if (!key) return [];
        const today = todayChicago();
        return visits().filter(x => x !== v && Number(x.id) !== Number(v.id) && x.client_id === v.client_id &&
            (x.booking_group_id || x.checkout_id) === key && String(x.visit_date || '') >= today && cancellable(x))
            .sort((a, b) => String(a.visit_date).localeCompare(String(b.visit_date)) || Number(a.id) - Number(b.id));
    }

    // ---------- the button on the open visit ----------
    function decorate() {
        if (!isOwner()) return;
        document.querySelectorAll('.pis-summary').forEach(summary => {
            const card = summary.parentElement?.querySelector(':scope > .admin-service-card[data-schedule-visit-id]');
            const visit = card ? findVisit(card.dataset.scheduleVisitId) : null;
            const has = summary.querySelector(':scope > .pcv-open');
            const want = visit && cancellable(visit) && !(card && /pickup/i.test(card.querySelector('h5')?.textContent || '') && visit.boarding_pickup_display_only);
            if (!want) { has?.remove(); return; }
            if (has && has.dataset.pcvId === String(visit.id)) {
                if (summary.lastElementChild !== has) summary.append(has);
                return;
            }
            has?.remove();
            const button = document.createElement('button');
            button.type = 'button';
            button.className = 'pcv-open';
            button.dataset.pcvId = String(visit.id);
            button.innerHTML = `${svg(ICON.cancel, 19, 2.2)}<span>Cancel Visit</span>`;
            button.addEventListener('click', () => openSheet(Number(button.dataset.pcvId)));
            summary.append(button);
        });
    }
    let queued = false;
    const queue = () => { if (queued) return; queued = true; requestAnimationFrame(() => { queued = false; decorate(); }); };
    new MutationObserver(muts => {
        for (const m of muts) {
            for (const n of m.addedNodes) {
                if (n.nodeType === 1 && (n.matches?.('.pis-summary, .vfm, .admin-service-card, .pis-assign, select') || n.querySelector?.('.pis-summary'))) { queue(); return; }
            }
        }
    }).observe(document.documentElement, { childList: true, subtree: true });

    // ---------- the sheet ----------
    let sheet = null;          // { el, visit, others, previews, choice, alsoOthers, reason, busy }
    let swallowPop = 0;

    async function openSheet(id) {
        if (sheet || !isOwner()) return;
        const visit = findVisit(id);
        if (!cancellable(visit)) return;
        const el = document.createElement('div');
        el.className = 'pcv-shade';
        el.innerHTML = `
            <div class="pcv-sheet" role="dialog" aria-modal="true" aria-labelledby="pcv-title">
                <div class="pcv-grab" aria-hidden="true"></div>
                <div class="pcv-head">
                    <span class="pcv-headicon">${svg(ICON.cancel, 20, 2)}</span>
                    <h3 id="pcv-title">Cancel Visit</h3>
                    <button type="button" class="pcv-close" aria-label="Close" data-pcv-close>${svg(ICON.x, 20, 2.6)}</button>
                </div>
                <div class="pcv-body"></div>
                <div class="pcv-foot">
                    <button type="button" class="pcv-keep" data-pcv-close>Keep Visit</button>
                    <button type="button" class="pcv-go" data-pcv-go disabled>Cancel Visit</button>
                </div>
            </div>`;
        document.body.appendChild(el);
        document.body.classList.add('pcv-on');
        sheet = { el, visit, others: sameBooking(visit), previews: {}, failed: {}, choice: null, alsoOthers: false, reason: '', busy: false, loading: true };
        try { history.pushState({ pcv: 1 }, ''); sheet.pushed = true; } catch (e) { /* ignore */ }
        el.addEventListener('click', onClick);
        el.addEventListener('input', e => { if (sheet && e.target.matches('[data-pcv-reason]')) sheet.reason = e.target.value; });
        el.addEventListener('change', e => { if (sheet && e.target.matches('[data-pcv-others]')) { sheet.alsoOthers = e.target.checked; void loadPreviews(); } });
        draw();
        const box = el.querySelector('.pcv-sheet');
        box.tabIndex = -1;
        try { box.focus({ preventScroll: true }); } catch (e) { /* ignore */ }
        await loadPreviews();
    }

    function closeSheet(fromHistory) {
        if (!sheet || sheet.busy) return;
        const s = sheet;
        sheet = null;
        s.el.remove();
        document.body.classList.remove('pcv-on');
        if (s.pushed && !fromHistory) { swallowPop++; try { history.back(); } catch (e) { swallowPop--; } }
    }
    window.addEventListener('popstate', e => {
        if (swallowPop) { swallowPop--; e.stopImmediatePropagation(); return; }
        if (!sheet) return;
        e.stopImmediatePropagation();
        if (sheet.busy) { try { history.pushState({ pcv: 1 }, ''); } catch (err) { /* ignore */ } return; }
        closeSheet(true);
    }, true);
    window.addEventListener('keydown', e => {
        if (e.key !== 'Escape' || !sheet || sheet.busy) return;
        e.preventDefault(); e.stopPropagation();
        closeSheet(false);
    }, true);

    const chosen = () => sheet ? [sheet.visit, ...(sheet.alsoOthers ? sheet.others : [])] : [];

    async function loadPreviews() {
        if (!sheet) return;
        const s = sheet;
        const need = chosen().filter(v => !s.previews[v.id] && !s.failed[v.id]);
        if (need.length) {
            s.loading = true;
            draw();
            for (const v of need) {
                try {
                    const { data, error } = await supabaseClient.rpc('admin_preview_visit_cancellation', { p_visit_id: Number(v.id) });
                    if (error) throw error;
                    const p = Array.isArray(data) ? data[0] : data;
                    if (!p || typeof p !== 'object') throw new Error('No answer came back.');
                    s.previews[v.id] = p;
                } catch (error) {
                    console.error('Owner cancel preview:', error);
                    s.failed[v.id] = errorText(error);
                }
                if (sheet !== s) return;
            }
        }
        s.loading = false;
        if (sheet === s) draw();
    }

    function errorText(error) {
        const code = String(error?.code || '');
        const text = String(error?.message || '');
        if (code === 'PGRST202' || /admin_(preview_visit_cancellation|cancel_visit)/.test(text) && /could not find|does not exist|schema cache/i.test(text))
            return 'Cancelling needs a one-time setup: run 11-paws-owner-cancel.sql in Supabase first.';
        if (navigator.onLine === false) return 'You’re offline. Connect and try again.';
        return text.replace(/^ERROR:\s*/i, '') || 'Something went wrong. Try again.';
    }

    // totals for what's picked
    function totals() {
        const list = chosen();
        let full = 0, policy = 0, paid = 0, policyOk = true, late = 0, early = 0;
        for (const v of list) {
            const p = sheet.previews[v.id];
            if (!p) continue;
            if (!p.paid) continue;
            paid++;
            full += Number(p.full_credit || 0);
            if (p.policy_available) {
                policy += Number(p.policy_credit || 0);
                if (Number(p.credit_percent) === 50) late++; else early++;
            } else policyOk = false;
        }
        return { list, full: Math.round(full * 100) / 100, policy: Math.round(policy * 100) / 100, paid, policyOk, late, early };
    }

    function draw() {
        if (!sheet) return;
        const s = sheet, v = s.visit;
        const body = s.el.querySelector('.pcv-body');
        const go = s.el.querySelector('[data-pcv-go]');
        const scroll = body.scrollTop;
        const who = clientOf(v)?.full_name || 'Client';
        const pets = petsOf(v);
        const n = s.others.length;
        const errors = chosen().map(x => s.failed[x.id]).filter(Boolean);
        const t = totals();
        const ready = !s.loading && !errors.length && t.list.every(x => s.previews[x.id]);
        const name = firstName(v);
        const many = t.list.length > 1;

        // choices: full credit always; the policy only when it gives less
        let choices = '';
        if (ready && t.paid) {
            const showPolicy = t.policyOk && t.policy < t.full - 0.004;
            if (!showPolicy) s.choice = 'full';
            else if (!s.choice) s.choice = null;
            const lateWords = t.late && !t.early ? 'Under 24 hours’ notice'
                : t.late ? `On the ${t.late === 1 ? 'one' : t.late} within 24 hours`
                : 'Your cancellation policy';
            choices = `
                <h4 class="pcv-label">Credit Back to ${esc(name)}</h4>
                <div class="pcv-choices" role="radiogroup" aria-label="Credit back">
                    <button type="button" role="radio" class="pcv-choice" data-pcv-choice="full" aria-checked="${s.choice === 'full'}">
                        <span class="pcv-dot">${svg(ICON.check, 14, 3)}</span>
                        <span class="pcv-cwords"><strong>Full Credit</strong><small>Everything ${many ? 'they paid for these' : 'they paid'}</small></span>
                        <b>${esc(money(t.full))}</b>
                    </button>
                    ${showPolicy ? `
                    <button type="button" role="radio" class="pcv-choice" data-pcv-choice="policy" aria-checked="${s.choice === 'policy'}">
                        <span class="pcv-dot">${svg(ICON.check, 14, 3)}</span>
                        <span class="pcv-cwords"><strong>${t.late ? '50% Late Rule' : 'Cancellation Policy'}</strong><small>${esc(lateWords)}</small></span>
                        <b>${esc(money(t.policy))}</b>
                    </button>` : ''}
                </div>
                ${!showPolicy && t.policyOk ? `<p class="pcv-help">${svg(ICON.info, 17, 2.2)}<span>${many ? 'They’re' : 'It’s'} more than 24 hours away, so the 50% rule doesn’t apply: ${esc(name)} gets full credit.</span></p>` : ''}
                ${!t.policyOk ? `<p class="pcv-help">${svg(ICON.info, 17, 2.2)}<span>Your cancellation policy can’t price ${many ? 'one of these' : 'this one'} (for example, a day that already passed), so it’s full credit.</span></p>` : ''}
                ${t.paid < t.list.length ? `<p class="pcv-help">${svg(ICON.info, 17, 2.2)}<span>${t.list.length - t.paid === 1 ? 'One isn’t' : `${t.list.length - t.paid} aren’t`} paid yet, so there’s nothing to credit for ${t.list.length - t.paid === 1 ? 'it' : 'them'}.</span></p>` : ''}`;
        } else if (ready) {
            s.choice = 'policy';
            const meet = t.list.every(x => s.previews[x.id]?.kind === 'meet_greet');
            choices = `<p class="pcv-help pcv-plain">${svg(ICON.info, 17, 2.2)}<span>${meet ? 'Meet & Greets are free, so there’s nothing to credit.' : `Not paid yet, so there’s nothing to credit.`}</span></p>`;
        }

        body.innerHTML = `
            <div class="pcv-visit">
                <strong>${esc(who)}</strong>
                <span>${esc(serviceWords(v))} · ${esc(dateWords(v.visit_date))}</span>
                ${v.time_window ? `<span>${esc(v.time_window)}</span>` : ''}
                ${pets.length ? `<span>${esc(pets.join(', '))}</span>` : ''}
                ${Number(v.price) > 0 ? `<span class="pcv-paid">${String(v.payment_status || '').toLowerCase() === 'paid' ? 'Paid' : 'Not paid yet'} · ${esc(money(v.price))}</span>` : ''}
            </div>
            ${n ? `
                <label class="pcv-others">
                    <input type="checkbox" data-pcv-others ${s.alsoOthers ? 'checked' : ''}>
                    <span class="pcv-otext"><span class="pcv-oline">Also cancel the other ${n === 1 ? 'visit' : `${n} visits`} in this booking</span>
                        <small>${esc(s.others.slice(0, 4).map(x => dateWords(x.visit_date)).join(', '))}${n > 4 ? ` and ${n - 4} more` : ''}</small></span>
                </label>` : ''}
            ${s.loading ? '<p class="pcv-loading" role="status">Checking what goes back to their account…</p>' : ''}
            ${errors.length ? `<p class="pcv-error" role="alert">${esc(errors[0])}</p><button type="button" class="pcv-retry" data-pcv-retry>Try Again</button>` : ''}
            ${choices}
            <label class="pcv-reason">
                <span>Reason <small>Optional · ${esc(name)} sees this</small></span>
                <input type="text" maxlength="160" data-pcv-reason value="${esc(s.reason)}" placeholder="Weather, a sick pet, a schedule change" aria-label="Reason, the client sees it">
            </label>
            <p class="pcv-msg" role="status"></p>`;
        body.scrollTop = scroll;
        fit(body);
        go.textContent = many ? `Cancel ${t.list.length} Visits` : 'Cancel Visit';
        go.disabled = !ready || !s.choice || s.busy;
    }

    async function onClick(e) {
        if (!sheet) return;
        const t = e.target;
        if (t === sheet.el || t.closest('[data-pcv-close]')) { closeSheet(false); return; }
        if (sheet.busy) return;
        if (t.closest('[data-pcv-retry]')) { sheet.failed = {}; void loadPreviews(); return; }
        const c = t.closest('[data-pcv-choice]');
        if (c) { sheet.choice = c.dataset.pcvChoice; draw(); return; }
        if (t.closest('[data-pcv-go]')) await confirm();
    }

    async function confirm() {
        const s = sheet;
        if (!s || s.busy || !s.choice) return;
        const list = chosen();
        const go = s.el.querySelector('[data-pcv-go]');
        const msg = s.el.querySelector('.pcv-msg');
        s.busy = true;
        go.disabled = true;
        go.textContent = 'Cancelling…';
        s.el.querySelectorAll('button, input').forEach(b => { if (!b.matches('[data-pcv-go]')) b.disabled = true; });
        let credit = 0, done = 0, problem = '';
        for (const v of list) {
            try {
                const { data, error } = await supabaseClient.rpc('admin_cancel_visit', {
                    p_visit_id: Number(v.id), p_credit: s.choice, p_reason: (s.reason || '').trim() || null
                });
                if (error) throw error;
                const r = (Array.isArray(data) ? data[0] : data) || {};
                credit += Number(r.credit || 0);
                done++;
                Object.assign(v, {
                    status: 'cancelled', cancelled_at: new Date().toISOString(), refund_status: 'not_required',
                    cancellation_reason: r.cancellation_reason || 'Cancelled by Paws in Stride'
                });
            } catch (error) {
                console.error('Owner cancel:', error);
                problem = errorText(error);
                break;
            }
        }
        s.busy = false;
        const name = firstName(s.visit);
        const creditWords = credit > 0 ? ` ${money(credit)} went to ${name}’s account credit.` : '';
        try { if (typeof renderAdminCalendar === 'function') renderAdminCalendar(false); } catch (e) { /* ignore */ }
        try { if (typeof renderAdminDayServices === 'function') renderAdminDayServices(); } catch (e) { /* ignore */ }
        if (problem) {
            if (done) {
                closeSheet(false);
                toast(`${done} cancelled.${creditWords} The rest weren’t: ${problem}`, true);
            } else {
                s.el.querySelectorAll('button, input').forEach(b => { b.disabled = false; });
                draw();
                const m = s.el.querySelector('.pcv-msg');
                if (m) { m.textContent = problem; m.dataset.pisTone = 'error'; m.scrollIntoView?.({ block: 'center' }); }
            }
        } else {
            closeSheet(false);
            toast((done > 1 ? `${done} visits cancelled.` : 'Visit cancelled.') + creditWords + ` ${name} got a notification.`);
        }
        try { if (typeof refreshAdminBusinessData === 'function') void refreshAdminBusinessData(); } catch (e) { /* ignore */ }
        queue();
        return msg;
    }

    // a line that doesn't fit gets smaller first (down to 12px); only then does it wrap
    function fit(root) {
        root.querySelectorAll('.pcv-visit > *, .pcv-cwords > *, .pcv-oline, .pcv-otext small').forEach(el => {
            el.style.fontSize = '';
            el.style.whiteSpace = 'nowrap';
            const base = parseFloat(getComputedStyle(el).fontSize) || 14;
            let size = base;
            while (el.scrollWidth > el.clientWidth + 0.5 && size > 12) { size = Math.max(12, size - 0.5); el.style.fontSize = `${size}px`; }
            if (el.scrollWidth > el.clientWidth + 0.5) { el.style.fontSize = ''; el.style.whiteSpace = 'normal'; }
        });
    }

    function toast(text, warn) {
        document.querySelector('.pcv-toast')?.remove();
        const el = document.createElement('div');
        el.className = 'pcv-toast' + (warn ? ' is-warn' : '');
        el.setAttribute('role', 'status');
        el.textContent = text;
        document.body.appendChild(el);
        setTimeout(() => el.remove(), 5000);
    }

    // ---------- look ----------
    const css = `
    body.pcv-on { overflow: hidden; }
    .pis-summary > .pcv-open { all: unset; box-sizing: border-box; display: flex; align-items: center; justify-content: center; gap: 8px; width: 100%; min-height: 48px; margin-top: 14px; padding: 10px 16px; border: 1.5px solid #f1c4c4; border-radius: 14px; background: #fff7f7; color: #c23b3b; font-size: 16px; font-weight: 800; cursor: pointer; -webkit-tap-highlight-color: transparent; }
    .pis-summary > .pcv-open:active { background: #fdeaea; }
    .pis-summary > .pcv-open:focus-visible { outline: 3px solid rgba(194, 59, 59, .35); outline-offset: 2px; }
    .pcv-shade { position: fixed; inset: 0; z-index: 100020; display: flex; align-items: flex-end; justify-content: center; background: rgba(15, 35, 55, .48); }
    @media (min-width: 701px) { .pcv-shade { align-items: center; padding: 24px; } }
    .pcv-sheet { width: 100%; max-width: 520px; max-height: 92vh; display: flex; flex-direction: column; background: #f3f6fa; color: #13233a; border-radius: 22px 22px 0 0; overflow: hidden; outline: none; font-family: inherit; }
    @media (min-width: 701px) { .pcv-sheet { border-radius: 22px; } }
    .pcv-grab { width: 40px; height: 5px; border-radius: 3px; background: #cfd9e5; margin: 8px auto 0; flex: 0 0 auto; }
    .pcv-head { display: flex; align-items: center; gap: 12px; padding: 10px 16px 12px; background: #fff; border-bottom: 1px solid #e4ebf3; flex: 0 0 auto; }
    .pcv-headicon { flex: 0 0 40px; height: 40px; display: flex; align-items: center; justify-content: center; border-radius: 12px; background: #fdeaea; color: #c23b3b; }
    .pcv-head h3 { flex: 1 1 auto; margin: 0; font-size: 20px; line-height: 25px; font-weight: 800; color: #13233a; }
    .pcv-close { all: unset; flex: 0 0 44px; width: 44px; height: 44px; box-sizing: border-box; display: flex; align-items: center; justify-content: center; border: 1px solid #c9d9ea; border-radius: 14px; background: #fff; color: #1b6fb3; cursor: pointer; }
    .pcv-body { flex: 1 1 auto; overflow-y: auto; -webkit-overflow-scrolling: touch; padding: 14px 16px 8px; display: flex; flex-direction: column; gap: 12px; }
    .pcv-body > * { flex-shrink: 0 !important; }
    .pcv-visit { display: flex; flex-direction: column; gap: 3px; padding: 14px 16px; background: #fff; border: 1px solid #e1e9f2; border-radius: 16px; }
    .pcv-visit strong { font-size: 18px; line-height: 23px; font-weight: 800; }
    .pcv-visit > * { min-width: 0; max-width: 100%; overflow: hidden; }
    .pcv-visit span { font-size: 14.5px; line-height: 20px; font-weight: 600; color: #4f6178; }
    .pcv-visit .pcv-paid { color: #1d6b3f; }
    .pcv-label { margin: 4px 2px 0; font-size: 12.5px; letter-spacing: .08em; text-transform: uppercase; font-weight: 800; color: #5b6b80; }
    .pcv-choices { display: flex; flex-direction: column; gap: 8px; }
    .pcv-choice { all: unset; box-sizing: border-box; display: flex; align-items: center; gap: 12px; padding: 13px 14px; background: #fff; border: 1.5px solid #dbe5f0; border-radius: 16px; cursor: pointer; }
    .pcv-choice[aria-checked="true"] { border-color: #1f74be; background: #f2f8fe; box-shadow: 0 0 0 3px rgba(31, 116, 190, .12); }
    .pcv-choice:focus-visible { outline: 3px solid rgba(31, 116, 190, .4); outline-offset: 2px; }
    .pcv-dot { flex: 0 0 24px; height: 24px; box-sizing: border-box; display: flex; align-items: center; justify-content: center; border: 2px solid #b8c8da; border-radius: 50%; color: transparent; }
    .pcv-choice[aria-checked="true"] .pcv-dot { border-color: #1f74be; background: #1f74be; color: #fff; }
    .pcv-cwords { flex: 1 1 auto; min-width: 0; display: flex; flex-direction: column; }
    .pcv-cwords > * { min-width: 0; max-width: 100%; overflow: hidden; }
    .pcv-cwords strong { font-size: 16.5px; line-height: 21px; font-weight: 800; color: #13233a; }
    .pcv-cwords small { font-size: 13.5px; line-height: 18px; font-weight: 600; color: #5b6b80; }
    .pcv-choice b { flex: 0 0 auto; font-size: 18px; font-weight: 800; color: #13233a; }
    .pcv-help { display: flex; gap: 8px; margin: 0; padding: 10px 12px; border-radius: 12px; background: #eaf3fc; color: #24486e; font-size: 14px; line-height: 19px; font-weight: 600; }
    .pcv-help svg { flex: 0 0 auto; margin-top: 1px; }
    .pcv-others { display: flex; align-items: flex-start; gap: 10px; padding: 12px 14px; background: #fff; border: 1px solid #e1e9f2; border-radius: 16px; font-size: 15px; line-height: 20px; font-weight: 700; color: #13233a; cursor: pointer; }
    .pcv-others input { flex: 0 0 22px; width: 22px; height: 22px; margin: 0; accent-color: #1f74be; }
    .pcv-otext { flex: 1 1 auto; min-width: 0; display: flex; flex-direction: column; }
    .pcv-oline, .pcv-otext small { min-width: 0; max-width: 100%; overflow: hidden; }
    .pcv-others small { display: block; font-size: 13px; line-height: 18px; font-weight: 600; color: #5b6b80; margin-top: 2px; }
    .pcv-reason { display: flex; flex-direction: column; gap: 6px; font-size: 15px; font-weight: 800; color: #13233a; }
    .pcv-reason small { font-size: 13px; font-weight: 600; color: #5b6b80; margin-left: 4px; }
    .pcv-reason input { box-sizing: border-box; width: 100%; min-height: 48px; padding: 10px 14px; border: 1px solid #cfdbe8; border-radius: 14px; background: #fff; font: inherit; font-size: 16px; font-weight: 600; color: #13233a; }
    .pcv-loading { margin: 0; font-size: 14.5px; font-weight: 600; color: #5b6b80; }
    .pcv-error, .pcv-msg[data-pis-tone="error"] { margin: 0; padding: 10px 12px; border-radius: 12px; background: #fdeaea; color: #a12c2c; font-size: 14px; line-height: 19px; font-weight: 700; }
    .pcv-msg:empty { display: none; }
    .pcv-retry { all: unset; align-self: flex-start; padding: 10px 16px; border: 1px solid #c9d9ea; border-radius: 12px; background: #fff; color: #1b6fb3; font-weight: 800; cursor: pointer; }
    .pcv-foot { display: flex; gap: 10px; padding: 12px 16px calc(env(safe-area-inset-bottom, 0px) + 14px); background: #fff; border-top: 1px solid #e4ebf3; flex: 0 0 auto; }
    .pcv-keep, .pcv-go { all: unset; box-sizing: border-box; flex: 1 1 0; min-height: 52px; display: flex; align-items: center; justify-content: center; padding: 0 12px; border-radius: 14px; font-size: 16.5px; font-weight: 800; text-align: center; cursor: pointer; white-space: nowrap; }
    .pcv-keep { border: 1.5px solid #c9d9ea; background: #fff; color: #1b6fb3; }
    .pcv-go { flex-grow: 1.3; background: #c23b3b; color: #fff; }
    .pcv-go:disabled { background: #e3b3b3; cursor: default; }
    .pcv-toast { position: fixed; left: 50%; bottom: calc(env(safe-area-inset-bottom, 0px) + 24px); transform: translateX(-50%); z-index: 100030; width: min(92vw, 460px); box-sizing: border-box; padding: 13px 16px; border-radius: 14px; background: #13233a; color: #fff; font-size: 15px; line-height: 20px; font-weight: 700; box-shadow: 0 10px 28px rgba(0, 0, 0, .25); }
    .pcv-toast.is-warn { background: #8a2a2a; }`;
    const style = document.createElement('style');
    style.id = 'pcv-style';
    style.textContent = css;
    document.head.appendChild(style);

    window.PisOwnerCancel = { open: openSheet, cancellable };
    queue();
})();
