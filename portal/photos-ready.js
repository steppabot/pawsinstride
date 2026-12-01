// ========================================
// UPDATES WITH PHOTOS: the walking paws, then everything at once
// ========================================
// Boarding and pet sitting updates opened on "Loading updates…" and then filled in while you
// watched: the words first, then each photo popping in, the sheet growing as they came. Now the
// paws walk, in the service's color, until the updates and the photos on the first screen are in;
// then it all shows together, and the photos further down start loading right away. Never more
// than 5 seconds. A photo keeps its link for 50 minutes (links last an hour) and stays the same
// picture when the updates are drawn again, so a refresh doesn't reload or flash it.
// Used by admin.js and admin-sit-updates.js (owner app), portal.js and portal-pet-sitting.js (client app).
(() => {
    if (window.PisPhotosReady) return;
    const PAW = '<svg class="pis-paw" viewBox="0 0 100 100"><path d="M50 50C34 50 21 64 21 77c0 10 9 15 18 13 5-1 7-3 11-3s6 2 11 3c9 2 18-3 18-13 0-13-13-27-29-27Z"/><ellipse cx="22" cy="42" rx="9" ry="12" transform="rotate(-22 22 42)"/><ellipse cx="39" cy="24" rx="9.5" ry="12.5" transform="rotate(-7 39 24)"/><ellipse cx="61" cy="24" rx="9.5" ry="12.5" transform="rotate(7 61 24)"/><ellipse cx="78" cy="42" rx="9" ry="12" transform="rotate(22 78 42)"/></svg>';
    const MOST = 5000;
    const sleep = ms => new Promise(done => setTimeout(done, ms));

    // the paws over a box whose content isn't shown yet (it's still laid out underneath)
    function begin(box, { label = 'Loading Updates', color = '', small = false } = {}) {
        if (!box) return null;
        finish(box.__pisPhotosJob);
        const paws = document.createElement('div');
        paws.className = 'pis-paw-loader pis-pr-loader';
        paws.setAttribute('role', 'status');
        if (color) paws.style.setProperty('--pis-paw-color', color);
        paws.innerHTML = `<span class="pis-paw-trail" aria-hidden="true">${PAW.repeat(4)}</span><span class="pis-paw-label"></span>`;
        paws.lastChild.textContent = label;
        const job = { box, paws, begun: performance.now(), done: false };
        box.__pisPhotosJob = job;
        box.classList.add('pis-pr-wait');
        box.classList.toggle('pis-pr-small', Boolean(small));
        box.appendChild(paws);
        return job;
    }

    // New content for a box: the paws keep walking (not restarted), and a photo already on the
    // page stays the very same picture (a new one would load and decode again, and flash).
    function fill(box, html) {
        if (!box) return;
        const job = box.__pisPhotosJob;
        const kept = [...box.querySelectorAll('img')].filter(img => !(img.complete && !img.naturalWidth));   // not the broken ones
        for (const child of [...box.childNodes]) if (!job || child !== job.paws) child.remove();
        const holder = document.createElement('div');
        holder.innerHTML = html;
        for (const img of holder.querySelectorAll('img')) {
            const i = kept.findIndex(old => old.getAttribute('src') === img.getAttribute('src') && old.className === img.className);
            if (i < 0) continue;
            const old = kept.splice(i, 1)[0];
            old.alt = img.alt;
            img.replaceWith(old);
        }
        const content = document.createDocumentFragment();
        while (holder.firstChild) content.appendChild(holder.firstChild);
        box.insertBefore(content, job && job.paws.parentNode === box ? job.paws : null);
    }

    // loaded and ready to paint (a photo that can't load ends it too)
    function loaded(img) {
        return new Promise(done => {
            let over = false;
            const end = () => { if (!over) { over = true; done(); } };
            const paint = () => (img.naturalWidth && img.decode ? img.decode().catch(() => {}) : Promise.resolve()).then(end);
            if (img.complete && img.naturalWidth) { paint(); return; }
            img.addEventListener('load', paint, { once: true });
            img.addEventListener('error', end, { once: true });
            // a photo that had already failed before we looked won't say so again: it shows as
            // "complete" with no size once its (re)start has had a moment
            setTimeout(() => { if (img.complete && !img.naturalWidth) end(); }, 60);
        });
    }

    // Everything is in the box: wait for the photos on the first screen, then show it all.
    async function ready(job, { most = MOST } = {}) {
        if (!job || job.done) return;
        const bottom = window.innerHeight + 120;
        const first = [...job.box.querySelectorAll('img')].filter(img => img.getAttribute('src')
            && img.getClientRects().length && img.getBoundingClientRect().top < bottom);
        for (const img of first) img.loading = 'eager';
        const left = Math.max(0, most - (performance.now() - job.begun));
        if (first.length && left) await Promise.race([Promise.all(first.map(loaded)), sleep(left)]);
        finish(job, true);
    }

    function finish(job, shown = false) {
        if (!job || job.done) return;
        job.done = true;
        job.paws.remove();
        const box = job.box;
        if (box.__pisPhotosJob === job) box.__pisPhotosJob = null;
        box.classList.remove('pis-pr-wait', 'pis-pr-small');
        if (shown && performance.now() - job.begun > 150) {        // it fades in only if the paws were seen
            box.classList.add('pis-pr-in');
            setTimeout(() => box.classList.remove('pis-pr-in'), 360);
        }
        // the photos further down start loading now, in order
        for (const img of box.querySelectorAll('img[loading="lazy"]')) img.loading = 'eager';
    }

    // a photo keeps its link for 50 minutes (links last an hour); a link that didn't work is asked for again
    const links = new Map();
    function signed(bucket, path) {
        if (!path) return Promise.resolve(null);
        const key = `${bucket}|${path}`;
        const kept = links.get(key);
        if (kept && Date.now() - kept.at < 50 * 60 * 1000) return kept.link;
        const forget = () => { if (links.get(key)?.link === link) links.delete(key); };
        const link = Promise.resolve().then(() => supabaseClient.storage.from(bucket).createSignedUrl(path, 3600))
            .then(result => { const url = result?.error ? null : result?.data?.signedUrl || null; if (!url) forget(); return url; },
                () => { forget(); return null; });
        links.set(key, { at: Date.now(), link });
        return link;
    }

    window.PisPhotosReady = { begin, fill, ready, finish, signed };
})();
