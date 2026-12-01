/* Paws in Stride reaction icons: original drawings in the app's colors (orange paws, navy, gold, walk blue). Load before
   visit-reactions.js (dashboard.html) and admin-visit-reactions.js (admin.html). window.pisReactIcon(key, size) gives the SVG. */
(() => {
    const O = '#F47B20', G = '#F8A534', N = '#14304F', R = '#F2545B', B = '#2F7FD6', TAN = '#F6C27E', EAR = '#D9893A', PINK = '#F58FAE', W = '#FFFFFF';
    // a paw print (4 toes and a pad), drawn at the given center and size
    const paw = (cx, cy, s, fill) => `<g fill="${fill}" transform="translate(${cx} ${cy}) scale(${s})">
        <ellipse cx="-5.5" cy="-3" rx="2" ry="2.6" transform="rotate(-22 -5.5 -3)"/><ellipse cx="-1.8" cy="-6" rx="2.1" ry="2.8" transform="rotate(-7 -1.8 -6)"/>
        <ellipse cx="2.2" cy="-6" rx="2.1" ry="2.8" transform="rotate(7 2.2 -6)"/><ellipse cx="5.9" cy="-3" rx="2" ry="2.6" transform="rotate(22 5.9 -3)"/>
        <path d="M0 -1.6c-3.6 0-6.6 3.4-6.6 6.2 0 2.3 2 3.4 4 3 1.1-.2 1.7-.7 2.6-.7s1.5.5 2.6.7c2 .4 4-.7 4-3 0-2.8-3-6.2-6.6-6.2z"/></g>`;
    // a dog face: long floppy ears hanging down, a light muzzle with a big nose, a brown patch over one eye
    const face = `<ellipse cx="32" cy="55" rx="17" ry="3.5" fill="${N}" opacity=".12"/><path d="M17 20c-6 1-10 9-9 20 .5 5 4 8 7.5 7.5 3-.5 4.5-4 4-9l-2.5-18.5z" fill="url(#pisr-ear)"/><path d="M47 20c6 1 10 9 9 20-.5 5-4 8-7.5 7.5-3-.5-4.5-4-4-9l2.5-18.5z" fill="url(#pisr-ear)"/>
        <path d="M32 12c-11 0-19 7-19 18 0 12 8 22 19 22s19-10 19-22c0-11-8-18-19-18z" fill="url(#pisr-face)"/>
        <path d="M33 13c5 0 9.5 2.5 12 6-2.5 2-5.5 5-7.5 10-1.5-6-5-10-9-12.5 1.5-2.5 3-3.5 4.5-3.5z" fill="${EAR}" opacity=".6"/>
        <ellipse cx="32" cy="42" rx="11" ry="8.5" fill="${W}" opacity=".75"/><path d="M32 33.5c3 0 5 1.7 5 3.6 0 2.4-2.6 4.4-5 4.4s-5-2-5-4.4c0-1.9 2-3.6 5-3.6z" fill="url(#pisr-nose)"/><ellipse cx="30" cy="35.5" rx="1.6" ry="1" fill="${W}" opacity=".55"/>`;
    const heart = (cx, cy, s, fill) => `<path transform="translate(${cx} ${cy}) scale(${s})" fill="${fill}" d="M0 7C-1.5 5-8 1-8-3.5 -8-6.5-5.8-8-3.8-8-2-8-.7-7 0-5.6.7-7 2-8 3.8-8 5.8-8 8-6.5 8-3.5 8 1 1.5 5 0 7z"/>`;

    // the gradients and highlights that give them depth (the same ids in every copy: one definition is enough)
    const DEFS = `<defs>
        <radialGradient id="pisr-face" cx="40%" cy="32%" r="70%"><stop offset="0" stop-color="#FBD9A3"/><stop offset=".65" stop-color="${TAN}"/><stop offset="1" stop-color="#E3A65A"/></radialGradient>
        <linearGradient id="pisr-ear" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#E39A4C"/><stop offset="1" stop-color="#B86E22"/></linearGradient>
        <radialGradient id="pisr-nose" cx="35%" cy="30%" r="75%"><stop offset="0" stop-color="#3A5578"/><stop offset="1" stop-color="#0E2238"/></radialGradient>
        <radialGradient id="pisr-heart" cx="35%" cy="28%" r="80%"><stop offset="0" stop-color="#FF8A8F"/><stop offset=".6" stop-color="${R}"/><stop offset="1" stop-color="#C9323D"/></radialGradient>
        <linearGradient id="pisr-shade" x1="0" y1="0" x2="0" y2="1"><stop offset=".55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".16"/></linearGradient>
        <radialGradient id="pisr-paw" cx="40%" cy="30%" r="80%"><stop offset="0" stop-color="#FFA24A"/><stop offset=".6" stop-color="${O}"/><stop offset="1" stop-color="#C85E0C"/></radialGradient>
    </defs>`;
    window.PIS_REACT_ICONS = {
        // Love: a big heart with a paw print in it
        love: `<ellipse cx="32" cy="57" rx="16" ry="3" fill="${N}" opacity=".12"/>
            <path d="M32 56C27 51 8 40 8 25c0-7 5-12 11.5-12 5 0 9.5 3 12.5 7.5C35 16 39.5 13 44.5 13 51 13 56 18 56 25c0 15-19 26-24 31z" fill="url(#pisr-heart)"/>
            <path d="M32 56C27 51 8 40 8 25c0-7 5-12 11.5-12 5 0 9.5 3 12.5 7.5C35 16 39.5 13 44.5 13 51 13 56 18 56 25c0 15-19 26-24 31z" fill="url(#pisr-shade)"/>
            <path d="M18 19c-3 0-6 2.5-6 6" stroke="${W}" stroke-width="3" stroke-linecap="round" fill="none" opacity=".7"/>
            ${paw(32, 35, 1.15, W)}<path d="M24 23c-2 1-4 3-4.5 5.5" stroke="${W}" stroke-width="2" stroke-linecap="round" fill="none" opacity=".45"/>`,
        // So Cute: a dog face with heart eyes
        cute: `${face}
            ${heart(22, 29, 0.7, R)}${heart(42, 29, 0.7, R)}
            <path d="M25 46c3 3.5 11 3.5 14 0" stroke="${N}" stroke-width="2.4" stroke-linecap="round" fill="none"/>
            <path d="M29 47.5c1 3 5 3 6 0z" fill="${PINK}"/><ellipse cx="29.5" cy="47.8" rx="1" ry="1.5" fill="#000" opacity=".18"/>`,
        // Funny: a dog face laughing, eyes shut, tongue out, two happy tears
        funny: `${face}
            <path d="M18 29c2-3 6-3 8 0M38 29c2-3 6-3 8 0" stroke="${N}" stroke-width="2.6" stroke-linecap="round" fill="none"/>
            <path d="M23 45c2 6.5 16 6.5 18 0z" fill="${N}"/>
            <path d="M27.5 48c2 3.5 7 3.5 9 0-2-1.5-7-1.5-9 0z" fill="${PINK}"/>
            <path d="M20 38c0-3 2.5-6 2.5-6S25 35 25 38a2.5 2.5 0 0 1-5 0zM39 38c0-3 2.5-6 2.5-6S44 35 44 38a2.5 2.5 0 0 1-5 0z" fill="${B}"/>`,
        // High Five: two paws up in the air, with little lines of motion
        high_five: `<g transform="rotate(-18 17 42)">${paw(17, 42, 1.75, 'url(#pisr-paw)')}</g><g transform="rotate(18 47 42)">${paw(47, 42, 1.75, 'url(#pisr-paw)')}</g>
            <path d="M6 20l3 3M14 10l1.5 4M58 20l-3 3M50 10l-1.5 4M32 10v5M32 20v3" stroke="${G}" stroke-width="3" stroke-linecap="round"/>`,
        // Thanks: a grateful dog face (happy closed eyes, blushing) with a little heart over its head
        thanks: `${face}
            <path d="M18 30c2-3.5 6-3.5 8 0M38 30c2-3.5 6-3.5 8 0" stroke="${N}" stroke-width="2.6" stroke-linecap="round" fill="none"/>
            <circle cx="18" cy="38" r="3" fill="${PINK}" opacity=".8"/><circle cx="46" cy="38" r="3" fill="${PINK}" opacity=".8"/>
            <path d="M25 46c3 3.5 11 3.5 14 0" stroke="${N}" stroke-width="2.4" stroke-linecap="round" fill="none"/>
            ${heart(50, 11, 0.8, R)}<path d="M12 8l2.5 2.5M14.5 8L12 10.5" stroke="${G}" stroke-width="2.4" stroke-linecap="round"/>`
    };
    // The gradients live once on the page (a gradient inside a hidden screen would paint nothing).
    function defs() {
        if (document.getElementById('pisr-defs') || !document.body) return;
        document.body.insertAdjacentHTML('beforeend', `<svg id="pisr-defs" width="0" height="0" style="position:absolute;width:0;height:0;overflow:hidden" aria-hidden="true" focusable="false">${DEFS}</svg>`);
    }
    window.pisReactIcon = (key, size = 28) => {
        defs();
        return `<svg class="pis-react-icon" viewBox="0 0 64 64" width="${size}" height="${size}" aria-hidden="true">${window.PIS_REACT_ICONS[key] || ''}</svg>`;
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', defs); else defs();
})();
