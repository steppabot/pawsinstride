/* Paws in Stride: the owner's time off, shown to clients as Full.
   Load AFTER portal.js (dashboard.html), signup.js (signup.html) or admin.js (admin.html).

   The owner marks days or times off in the owner app (More → Time Off). Clients are never told
   the owner is off: those days and times simply read "Full".
     - Booking (dashboard): calendar days that can't be booked show Full and can't be picked; a time
       window that is off on every day ahead shows Full in the time list; a visit that falls in time
       off (a saved booking, Repeat Last Week, a time changed after picking dates) is marked Full and
       Continue stops on it, the same way a window that is full of other bookings does.
     - Meet & Greet (sign-up): times and whole days show Full.
   The database checks the same thing again when the booking is saved (8-paws-time-off.sql), so this
   is about showing it, not about enforcing it. Without that setup the function is missing and
   nothing here changes anything.
   A window time off only partly covers is Full (7:00 - 9:30 AM off makes 7 - 10 AM Full). */
(function () {
    'use strict';
    if (window.PisTimeOff) return;

    const DAY = 864e5;
    const SERVICES = ['walks', 'meet_greet', 'sitting', 'boarding'];

    // ---------- dates and times ----------
    const pad = n => String(n).padStart(2, '0');
    const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    const parse = s => { const [y, m, d] = String(s).split('-').map(Number); return new Date(y, m - 1, d, 12); };
    const addDays = (s, n) => iso(new Date(parse(s).getTime() + n * DAY));
    function todayChicago() {
        try {
            const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit' })
                .formatToParts(new Date()).map(x => [x.type, x.value]));
            return `${p.year}-${p.month}-${p.day}`;
        } catch (error) { return iso(new Date()); }
    }
    // "07:30:00" → 450, "24:00:00" → 1440
    function minutes(t) {
        const m = /^(\d{1,2}):(\d{2})/.exec(String(t || ''));
        return m ? Number(m[1]) * 60 + Number(m[2]) : null;
    }
    // "7:00 AM" → 420
    function clockMinutes(text) {
        const m = /(\d{1,2})(?::(\d{2}))?\s*([AP])\.?M\.?/i.exec(String(text || ''));
        if (!m) return null;
        return (Number(m[1]) % 12 + (m[3].toUpperCase() === 'P' ? 12 : 0)) * 60 + Number(m[2] || 0);
    }
    // "7:00 AM - 10:00 AM" (any dash) → { from: 420, to: 600 }; to <= from means it runs past midnight
    function parseWindow(text) {
        const parts = String(text || '').split(/\s*[-–—]\s*/);
        if (parts.length !== 2) return null;
        const from = clockMinutes(parts[0]), to = clockMinutes(parts[1]);
        return from == null || to == null ? null : { from, to: to === 0 ? 1440 : to };
    }
    // 420 → "7:00 AM"; 1440 → "12:00 AM"
    function clock(mins) {
        const h = Math.floor(mins / 60) % 24, m = mins % 60;
        return `${h % 12 === 0 ? 12 : h % 12}:${pad(m)} ${h >= 12 ? 'PM' : 'AM'}`;
    }
    // 420, 570 → "7:00 – 9:30 AM"; 600, 840 → "10:00 AM – 2:00 PM"
    function span(from, to) {
        const a = clock(from), b = clock(to);
        return a.slice(-2) === b.slice(-2) && to < 1440 ? `${a.slice(0, -3)} – ${b}` : `${a} – ${b}`;
    }

    // A service as time off names it.
    function serviceKey(value) {
        const s = String(value || '').toLowerCase();
        if (/meet/.test(s)) return 'meet_greet';
        if (/board/.test(s)) return 'boarding';
        if (/walk|drop/.test(s)) return 'walks';          // before "sit": a "Drop-In Visit" has "sit" in it
        if (/sit/.test(s)) return 'sitting';
        return null;
    }

    // ---------- one saved time off (the owner app works with the table rows) ----------
    function ruleOn(rule, date) {
        if (!rule || rule.active === false || !date) return false;
        if (date < rule.start_date) return false;
        if (rule.end_date && date > rule.end_date) return false;
        if (rule.repeat_weekly && !(rule.weekdays || []).map(Number).includes(parse(date).getDay())) return false;
        return true;
    }
    function ruleHits(rule, date, service, from, to) {
        if (!ruleOn(rule, date) || !(rule.services || []).includes(service)) return false;
        if (rule.all_day) return true;
        if (from == null || to == null) return false;
        return from < minutes(rule.end_time) && to > minutes(rule.start_time);
    }

    // ---------- what this client can't book (from get_time_off_full) ----------
    let rows = [];            // { date, allDay, from, to, services: Set }
    let covered = [];         // [start, end] ranges asked for
    let loadedAt = 0;
    let missing = false;      // the database setup has not been run
    const pending = new Map();

    const isCovered = (start, end) => covered.some(([a, b]) => a <= start && b >= end);
    function hits(date, service, from, to) {
        for (const row of rows) {
            if (row.date !== date || !row.services.has(service)) continue;
            if (row.allDay) return true;
            if (from != null && to != null && from < row.to && to > row.from) return true;
        }
        return false;
    }
    function blocksWindow(date, service, text) {
        if (!date || !service) return false;
        const w = parseWindow(text);
        if (!w) return hits(date, service, null, null);
        if (w.to > w.from) return hits(date, service, w.from, w.to);
        return hits(date, service, w.from, 1440) || hits(addDays(date, 1), service, 0, w.to);
    }
    const dayOff = (date, service) => hits(date, service, null, null);
    function slotFull(date, time, length = 30) {
        const from = minutes(time);
        return from != null && hits(date, 'meet_greet', from, Math.min(from + length, 1440));
    }
    // a window that is off on every day for the next eight weeks (e.g. every morning) is Full in the list
    function windowFullAhead(service, text, days = 56) {
        if (!rows.length || !service) return false;
        const start = todayChicago();
        if (!isCovered(start, addDays(start, days - 1))) return false;
        for (let i = 0; i < days; i++) if (!blocksWindow(addDays(start, i), service, text)) return false;
        return true;
    }

    async function load(client, start, end, options = {}) {
        if (!client?.rpc || !start || !end) return false;
        if (!options.force && (missing || isCovered(start, end))) return true;
        const key = `${start}|${end}`;
        if (pending.has(key)) return pending.get(key);
        const job = (async () => {
            try {
                const { data, error } = await client.rpc('get_time_off_full', { p_start_date: start, p_end_date: end });
                if (error) throw error;
                rows = rows.filter(row => row.date < start || row.date > end).concat((data || []).map(row => ({
                    date: String(row.off_date).slice(0, 10),
                    allDay: Boolean(row.all_day),
                    from: minutes(row.start_time),
                    to: minutes(row.end_time),
                    services: new Set(Array.isArray(row.services) ? row.services : SERVICES)
                })));
                covered = covered.filter(([a, b]) => !(a >= start && b <= end)).concat([[start, end]]);
                loadedAt = Date.now();
                window.dispatchEvent(new CustomEvent('pis-time-off', { detail: { start, end } }));
                return true;
            } catch (error) {
                const text = `${error?.code || ''} ${error?.message || ''}`;
                // before 8-paws-time-off.sql is run: the function isn't there yet. Nothing is Full.
                if (/PGRST202|42883|get_time_off_full|does not exist|could not find/i.test(text)) missing = true;
                else console.warn('Time off could not load:', error);
                return false;
            } finally { pending.delete(key); }
        })();
        pending.set(key, job);
        return job;
    }

    const api = window.PisTimeOff = {
        serviceKey, parseWindow, clock, clockMinutes, minutes, span, addDays, todayChicago, ruleOn, ruleHits,
        load, blocksWindow, dayOff, slotFull, windowFullAhead,
        get rows() { return rows; }, get loadedAt() { return loadedAt; }, get missing() { return missing; }
    };

    // ---------- the look of Full (old and new look alike) ----------
    const style = document.createElement('style');
    style.id = 'pis-time-off-css';
    style.textContent = `
    .calendar-day.pis-to-full, .calendar-day.pis-to-full:hover { background: #EEF2F6 !important; border-color: #E2E8EF !important; color: #8E9BAA !important; box-shadow: none !important; cursor: not-allowed !important; opacity: 1 !important; }
    .calendar-day.pis-to-full .calendar-day-number { color: #8E9BAA !important; }
    .calendar-day.pis-to-full .calendar-holiday-star { display: none !important; }
    .pis-to-tag { display: block; margin-top: 1px; color: #6E7C8C; font-size: 9.5px; font-weight: 800; line-height: 1; letter-spacing: .02em; pointer-events: none; }
    .calendar-day.pis-to-full { flex-direction: column !important; }
    body.pis-au .signup-calendar-day.pis-to-full { display: flex !important; flex-direction: column !important; align-items: center !important; justify-content: center !important; gap: 2px !important; background: #EEF2F6 !important; color: #8E9BAA !important; font-weight: 600 !important; }
    body.pis-au .signup-meet-greet-time.pis-to-full { display: flex !important; flex-direction: column !important; align-items: center !important; justify-content: center !important; gap: 3px !important; text-decoration: none !important; }
    body.pis-au .signup-meet-greet-time.pis-to-full > span { text-decoration: line-through; }
    .signup-calendar-day.pis-to-full .pis-to-tag, .signup-meet-greet-time.pis-to-full .pis-to-tag { color: #7C8896; font-size: 10.5px; text-decoration: none; }
    .signup-meet-greet-time.pis-to-full, .signup-calendar-day.pis-to-full { cursor: not-allowed; }
    .selected-visit-unavailable.pis-to-word { white-space: nowrap; }`;
    (document.head || document.documentElement).appendChild(style);
    const tag = () => { const el = document.createElement('small'); el.className = 'pis-to-tag'; el.textContent = 'Full'; return el; };

    // ========================================
    // BOOKING (dashboard.html)
    // ========================================
    function setUpBooking() {
        if (typeof renderBookingCalendar !== 'function' || typeof supabaseClient === 'undefined') return;
        const g = window;
        const service = () => serviceKey(typeof serviceTypeSelect !== 'undefined' ? serviceTypeSelect?.value : '');
        const windows = () => { try { return getSelectedBookingTimeWindows() || []; } catch (error) { return []; } };
        const today = todayChicago();
        const reach = () => addDays(todayChicago(), 150);
        const fetchAhead = (force) => load(supabaseClient, todayChicago(), reach(), { force });

        // which picked visits fall in time off right now
        function blockedVisits() {
            const svc = service();
            if (!svc || svc === 'boarding' || typeof selectedVisits === 'undefined') return [];
            return selectedVisits.filter(v => blocksWindow(v.date, svc, v.timeWindow));
        }
        function boardingBlocked() {
            if (service() !== 'boarding' || typeof boardingDropoff === 'undefined') return '';
            const a = boardingDropoff?.value, b = boardingPickup?.value;
            if (!a || !b || b < a) return '';
            for (let d = a; d <= b; d = addDays(d, 1)) if (dayOff(d, 'boarding')) return d;
            return '';
        }

        // calendar: a day that can't be booked reads Full
        function markCalendar() {
            const grid = document.getElementById('booking-calendar-grid');
            const svc = service();
            if (!grid || !svc || typeof calendarYear === 'undefined') return;
            const list = windows();
            const days = grid.querySelectorAll('.calendar-day');
            days.forEach((button, i) => {
                const number = Number(button.querySelector('.calendar-day-number')?.textContent || i + 1);
                const date = `${calendarYear}-${pad(calendarMonth + 1)}-${pad(number)}`;
                const full = !button.disabled && !button.classList.contains('calendar-day-selected') &&
                    (dayOff(date, svc) || (svc !== 'boarding' && list.some(w => blocksWindow(date, svc, w))));
                if (!full) return;
                button.disabled = true;
                button.classList.add('pis-to-full');
                button.removeAttribute('title');
                button.setAttribute('aria-label', `${number}, Full`);
                button.appendChild(tag());
            });
            // a month past what has been read: read further, then draw again
            const last = `${calendarYear}-${pad(calendarMonth + 1)}-${pad(new Date(calendarYear, calendarMonth + 1, 0).getDate())}`;
            if (last > reach() && !missing && !isCovered(today, last)) {
                void load(supabaseClient, todayChicago(), last).then(ok => { if (ok) redraw(); });
            }
        }

        // time lists: a window off on every day ahead reads "(Full)" and can't be picked
        function markTimes() {
            const svc = service();
            document.querySelectorAll('#booking-time-windows select').forEach(select => {
                [...select.options].forEach(option => {
                    if (!option.value) return;
                    if (option.dataset.pisToText == null) option.dataset.pisToText = option.textContent;
                    const full = svc && svc !== 'boarding' && option.value !== select.value && windowFullAhead(svc, option.value);
                    const text = full ? `${option.dataset.pisToText.replace(/\s*\([^()]*\)\s*$/, '')} (Full)` : option.dataset.pisToText;
                    if (option.textContent !== text) option.textContent = text;
                    // only ever switch a Full one off: the app itself switches off a window already picked in another row
                    if (full) option.disabled = true;
                    else if (option.dataset.pisToOff) option.disabled = false;
                    if (full) option.dataset.pisToOff = '1'; else delete option.dataset.pisToOff;
                    if (!full) delete option.dataset.pisToText;
                });
            });
        }

        // picked visits that fall in time off are marked Full, the way a window full of bookings is
        const ours = new Set();
        function syncConflicts() {
            if (typeof selectedDateCapacityConflicts === 'undefined' || typeof getSelectedVisitCapacityKey !== 'function') return 0;
            ours.forEach(k => selectedDateCapacityConflicts.delete(k));
            ours.clear();
            for (const v of blockedVisits()) {
                const k = getSelectedVisitCapacityKey(v.date, v.timeWindow);
                if (!selectedDateCapacityConflicts.has(k)) { ours.add(k); selectedDateCapacityConflicts.add(k); }
            }
            return ours.size;
        }
        function words() {
            document.querySelectorAll('#booking-form .selected-visit-unavailable').forEach(el => {
                if (el.textContent.trim() !== 'Full') el.textContent = 'Full';
                el.classList.add('pis-to-word');
            });
            const help = document.getElementById('time-window-capacity-help');
            if (help && help.style.display !== 'none' && /unavailable/i.test(help.textContent)) {
                help.textContent = 'Some of the times you picked are full. Remove them, or choose another time.';
            }
        }

        const wrap = (name, after, before) => {
            const original = g[name];
            if (typeof original !== 'function') return;
            g[name] = function () {
                if (before) { try { before(); } catch (error) { console.warn('Time off:', error); } }
                const result = original.apply(this, arguments);
                const done = () => { try { after(); } catch (error) { console.warn('Time off:', error); } };
                if (result && typeof result.then === 'function') return result.then(value => { done(); return value; });
                done();
                return result;
            };
        };
        wrap('renderBookingCalendar', markCalendar);
        wrap('populateBookingTimeSelect', markTimes);
        wrap('populatePetSittingTimeBlocks', markTimes);
        wrap('syncBookingTimeWindowControls', markTimes);
        wrap('renderSelectedDates', () => {
            words();
            const help = document.getElementById('time-window-capacity-help');
            if (ours.size && help) {
                help.textContent = 'Some of the times you picked are full. Remove them, or choose another time.';
                help.style.display = 'block';
            } else if (help && !selectedDateCapacityConflicts.size && /full/i.test(help.textContent)) {
                help.textContent = '';
                help.style.display = 'none';
            }
        }, syncConflicts);
        wrap('showTimeWindowCapacityHelp', words);

        function redraw() {
            try { if (document.getElementById('booking-calendar-grid')?.childElementCount) renderBookingCalendar(); } catch (error) { /* booking not open */ }
            try { if (typeof syncBookingTimeWindowControls === 'function') syncBookingTimeWindowControls(); else markTimes(); } catch (error) { /* ignore */ }
            try { if (typeof selectedVisits !== 'undefined' && selectedVisits.length) renderSelectedDates(); } catch (error) { /* ignore */ }
        }
        window.addEventListener('pis-time-off', redraw);

        // the last word before checkout: Continue stops on a visit that is now Full
        document.addEventListener('submit', event => {
            if (event.target?.id !== 'booking-form') return;
            const message = document.getElementById('booking-message');
            const day = boardingBlocked();
            if (day) {
                event.preventDefault(); event.stopImmediatePropagation();
                const text = 'Those dates are full. Please choose other dates.';
                if (window.PisFormErrors?.show && boardingDropoff) { if (message) message.textContent = ''; window.PisFormErrors.show(boardingDropoff, text); }
                else if (message) message.textContent = text;
                return;
            }
            if (!blockedVisits().length) return;
            event.preventDefault(); event.stopImmediatePropagation();
            try { renderSelectedDates(); } catch (error) { /* ignore */ }
            if (message) message.textContent = 'One or more of your visits are full now. Remove them, or choose another time.';
            const box = document.getElementById('selected-dates') || document.getElementById('multi-date-booking');
            if (window.PisFormErrors?.fromPageMessage && box) window.PisFormErrors.fromPageMessage(box);
        }, true);

        // boarding dates: say so as soon as the dates are picked
        const boardingNote = () => {
            const day = boardingBlocked();
            if (day && window.PisFormErrors?.show && boardingDropoff) window.PisFormErrors.show(boardingDropoff, 'Those dates are full. Please choose other dates.');
        };
        if (typeof boardingDropoff !== 'undefined') {
            boardingDropoff?.addEventListener('change', boardingNote);
            boardingPickup?.addEventListener('change', boardingNote);
        }

        // read it now, and again whenever the booking form opens (if it has been a minute)
        void fetchAhead(false);
        document.addEventListener('click', event => {
            if (!event.target?.closest?.('#request-walk-button, [data-cp-book], .pis-cp-book, #repeat-last-week-button')) return;
            if (Date.now() - loadedAt > 60e3) void fetchAhead(true);
        }, true);
        document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - loadedAt > 5 * 60e3) void fetchAhead(true); });
    }

    // ========================================
    // MEET & GREET (signup.html)
    // ========================================
    function setUpMeetGreet() {
        if (typeof renderMeetGreetTimes !== 'function' || typeof signupSupabase === 'undefined') return;
        const g = window;
        const booked = (date, time) => typeof meetGreetBookedSlots !== 'undefined' && meetGreetBookedSlots?.has?.(`${date}|${time}`);
        const past = (date, time) => { try { return typeof isMeetGreetSlotPast === 'function' && isMeetGreetSlotPast(date, time); } catch (error) { return false; } };
        const slots = () => { try { return generateMeetGreetTimes(); } catch (error) { return []; } };

        function markTimes(date) {
            const box = document.getElementById('signup-meet-greet-times') || document;
            box.querySelectorAll('[data-meet-greet-time]').forEach(button => {
                const time = button.dataset.meetGreetTime;
                if (past(date, time)) return;
                const off = slotFull(date, time);
                if (!off && !booked(date, time)) return;
                if (off) button.disabled = true;
                if (!button.disabled || button.classList.contains('pis-to-full')) return;
                button.classList.add('pis-to-full');
                const label = button.textContent.trim();
                button.textContent = '';
                const span = document.createElement('span');
                span.textContent = label;
                button.append(span, tag());
                button.setAttribute('aria-label', `${label}, Full`);
            });
        }
        function markDays() {
            document.querySelectorAll('[data-meet-greet-date]').forEach(button => {
                const date = button.dataset.meetGreetDate;
                if (button.disabled || button.classList.contains('selected')) return;
                const list = slots();
                if (!list.length) return;
                const open = list.some(s => !past(date, s.databaseTime) && !booked(date, s.databaseTime) && !slotFull(date, s.databaseTime));
                const anyOff = list.some(s => slotFull(date, s.databaseTime));
                if (open || !anyOff) return;
                button.disabled = true;
                button.classList.add('pis-to-full');
                const number = button.textContent.trim();
                button.textContent = '';
                const span = document.createElement('span');
                span.textContent = number;
                button.append(span, tag());
                button.setAttribute('aria-label', `${number}, Full`);
            });
        }

        const originalLoad = g.loadMeetGreetBookedSlots;
        if (typeof originalLoad === 'function') {
            g.loadMeetGreetBookedSlots = async function (start, end) {
                const [result] = await Promise.all([originalLoad.apply(this, arguments), load(signupSupabase, start, end)]);
                return result;
            };
        }
        const originalTimes = g.renderMeetGreetTimes;
        g.renderMeetGreetTimes = function (date) {
            const result = originalTimes.apply(this, arguments);
            try { markTimes(date); } catch (error) { console.warn('Time off:', error); }
            return result;
        };
        const originalCalendar = g.renderMeetGreetCalendar;
        if (typeof originalCalendar === 'function') {
            g.renderMeetGreetCalendar = async function () {
                const result = await originalCalendar.apply(this, arguments);
                try { markDays(); } catch (error) { console.warn('Time off:', error); }
                return result;
            };
        }
    }

    try { setUpBooking(); } catch (error) { console.warn('Time off (booking):', error); }
    try { setUpMeetGreet(); } catch (error) { console.warn('Time off (Meet & Greet):', error); }
    void api;
})();
