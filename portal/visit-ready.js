// ========================================
// VISIT SCREEN: one loader, then the whole screen at once
// ========================================
// Opening a visit (a walk, drop-in, sit, boarding night...) the first time used to show its
// parts as each arrived: the walk numbers as dashes, "Loading visit report...", the visit
// details above where the report goes, an empty map, photos filling in. Now, if the screen
// isn't complete when it opens, its header shows with the walking paws ("Loading Report")
// and everything under it appears together once it's all there: the report, the numbers,
// the updates and walks, the map and the photos at the top. Never more than 5 seconds.
// Opened again (already loaded), it shows straight away with no paws.
(() => {
    if (window.PisVisitReady) return;
    const PAWS = '<span class="pis-paw-trail" aria-hidden="true"><svg class="pis-paw" viewBox="0 0 100 100"><path d="M50 50C34 50 21 64 21 77c0 10 9 15 18 13 5-1 7-3 11-3s6 2 11 3c9 2 18-3 18-13 0-13-13-27-29-27Z"/><ellipse cx="22" cy="42" rx="9" ry="12" transform="rotate(-22 22 42)"/><ellipse cx="39" cy="24" rx="9.5" ry="12.5" transform="rotate(-7 39 24)"/><ellipse cx="61" cy="24" rx="9.5" ry="12.5" transform="rotate(7 61 24)"/><ellipse cx="78" cy="42" rx="9" ry="12" transform="rotate(22 78 42)"/></svg><svg class="pis-paw" viewBox="0 0 100 100"><path d="M50 50C34 50 21 64 21 77c0 10 9 15 18 13 5-1 7-3 11-3s6 2 11 3c9 2 18-3 18-13 0-13-13-27-29-27Z"/><ellipse cx="22" cy="42" rx="9" ry="12" transform="rotate(-22 22 42)"/><ellipse cx="39" cy="24" rx="9.5" ry="12.5" transform="rotate(-7 39 24)"/><ellipse cx="61" cy="24" rx="9.5" ry="12.5" transform="rotate(7 61 24)"/><ellipse cx="78" cy="42" rx="9" ry="12" transform="rotate(22 78 42)"/></svg><svg class="pis-paw" viewBox="0 0 100 100"><path d="M50 50C34 50 21 64 21 77c0 10 9 15 18 13 5-1 7-3 11-3s6 2 11 3c9 2 18-3 18-13 0-13-13-27-29-27Z"/><ellipse cx="22" cy="42" rx="9" ry="12" transform="rotate(-22 22 42)"/><ellipse cx="39" cy="24" rx="9.5" ry="12.5" transform="rotate(-7 39 24)"/><ellipse cx="61" cy="24" rx="9.5" ry="12.5" transform="rotate(7 61 24)"/><ellipse cx="78" cy="42" rx="9" ry="12" transform="rotate(22 78 42)"/></svg><svg class="pis-paw" viewBox="0 0 100 100"><path d="M50 50C34 50 21 64 21 77c0 10 9 15 18 13 5-1 7-3 11-3s6 2 11 3c9 2 18-3 18-13 0-13-13-27-29-27Z"/><ellipse cx="22" cy="42" rx="9" ry="12" transform="rotate(-22 22 42)"/><ellipse cx="39" cy="24" rx="9.5" ry="12.5" transform="rotate(-7 39 24)"/><ellipse cx="61" cy="24" rx="9.5" ry="12.5" transform="rotate(7 61 24)"/><ellipse cx="78" cy="42" rx="9" ry="12" transform="rotate(22 78 42)"/></svg></span>';
    const MOST = 5000;
    const shown = el => Boolean(el && el.isConnected && el.getClientRects().length);

    function complete(overlay) {
        const body = overlay.querySelector('.csd-body');
        if (!body) return true;
        // a finished visit's report opens by itself under its card (live-hero.js): it must be in
        for (const card of body.querySelectorAll('.pis-live.is-done[data-pis-done-visit]')) {
            if (!card.querySelector('[data-client-visit-report-open]')) continue;
            const mount = document.getElementById(`client-visit-report-${card.dataset.pisDoneVisit}`);
            if (!mount || !mount.innerHTML.trim() || mount.querySelector('.client-visit-report-loading')) return false;
        }
        // nothing still saying "Loading..." (updates, walks, the map)
        for (const el of body.querySelectorAll('p, span, div, strong, small')) {
            if (el.firstElementChild || !shown(el)) continue;
            if (/^loading\b/i.test(el.textContent.trim())) return false;
        }
        // the numbers on the visit's card (updates sent, walks) are in
        if ([...body.querySelectorAll('.is-pending')].some(shown)) return false;
        // each walk map has drawn its picture (pis-map.js), or says why it can't
        for (const box of body.querySelectorAll('[data-pis-map-walk]')) {
            if (!shown(box) || box.dataset.pisDrawn === '1') continue;
            const note = box.querySelector('.pis-map-msg')?.textContent.trim() || '';
            if (!note || /^loading/i.test(note)) return false;
        }
        // the photos on screen have loaded
        const bottom = window.innerHeight + 80;
        for (const img of body.querySelectorAll('img')) {
            if (!img.getAttribute('src') || !shown(img)) continue;
            const box = img.getBoundingClientRect();
            if (box.bottom < 0 || box.top > bottom) continue;
            if (!img.complete) return false;
        }
        return true;
    }

    function finish(overlay, waited = false) {
        if (window.PisVisitReady) window.PisVisitReady.last = { waited, ms: Math.round(performance.now() - (overlay.__pisVisitWatch || performance.now())) };
        overlay.classList.remove('pis-vs-wait');
        overlay.querySelector('.pis-vs-loader')?.remove();
        overlay.__pisVisitWatch = null;
        if (waited) {
            overlay.classList.add('pis-vs-in');
            setTimeout(() => overlay.classList.remove('pis-vs-in'), 320);
        }
    }

    function watch(overlay) {
        if (overlay.__pisVisitWatch) return;
        const begun = performance.now();
        overlay.__pisVisitWatch = begun;
        // Hidden until the next frame is drawn: by then a screen that was already loaded has
        // put everything in (the report opens itself just before), and it shows with no paws.
        overlay.classList.add('pis-vs-wait');
        const sheet = overlay.querySelector('.csd-sheet') || overlay;
        if (!sheet.querySelector('.pis-vs-loader')) {
            const loader = document.createElement('div');
            loader.className = 'pis-paw-loader pis-vs-loader';
            loader.setAttribute('role', 'status');
            const finished = overlay.querySelector('.pis-live.is-done');
            loader.innerHTML = PAWS + `<span class="pis-paw-label">${finished ? 'Loading Report' : 'Loading Visit'}</span>`;
            // the paws take the service's color, from the screen's header (walk blue, sit pink...)
            try {
                const look = getComputedStyle(overlay.querySelector('.csd-header'));
                const color = (look.backgroundImage.match(/rgba?\([^)]*\)/) || [look.backgroundColor])[0];
                if (color && !/rgba\(0, 0, 0, 0\)|transparent/.test(color)) loader.style.setProperty('--pis-paw-color', color);
            } catch (error) { /* orange paws */ }
            sheet.appendChild(loader);
        }
        let looks = 0;
        const look = () => {
            if (overlay.__pisVisitWatch !== begun) return;
            looks += 1;
            if (overlay.hidden || !overlay.isConnected || complete(overlay) || performance.now() - begun > MOST) {
                // it fades in only if the paws were drawn (not when it was all there from the start)
                finish(overlay, looks > 1);
                return;
            }
            requestAnimationFrame(look);
        };
        requestAnimationFrame(look);
    }

    // a visit screen opening (portal.js unhides its .csd-overlay)
    new MutationObserver(list => {
        for (const change of list) {
            const overlay = change.target;
            if (!(overlay instanceof HTMLElement) || !overlay.classList.contains('csd-overlay')) continue;
            if (overlay.hidden) { if (overlay.__pisVisitWatch) finish(overlay); continue; }
            watch(overlay);
        }
    }).observe(document.documentElement, { subtree: true, attributes: true, attributeFilter: ['hidden'] });

    window.PisVisitReady = { complete, watch };
})();
