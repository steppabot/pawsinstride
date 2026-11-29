// ========================================
// SHAKE EASTER EGG (iPhone and Android app only)
// ========================================
// Shake the phone and one of three little surprises plays, picked at random:
//   - Wet Dog Shake-Off: water drops splash all over the screen and drip away
//   - Paw Print Parade: a trail of paw prints walks across the screen
//   - Treat Shower: dog bones rain down, bounce, rest a moment and fade
// Nothing happens while you're typing in a box, so the iPhone's shake to
// undo typing still works there (the iPhone app shows its Undo popup only
// then). It never blocks a tap and clears itself.
// Three quick jolts within a second count as a shake. On the iPhone the
// phone's motion sensor is switched on at the first tap (the app allows it
// without asking). In a web browser nothing changes.
// ========================================

(() => {
    const cap = window.Capacitor;
    if (!cap?.isNativePlatform?.() || window.PisShakeEgg) {
        return;
    }

    const NS = "http://www.w3.org/2000/svg";
    const reduceMotion = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const rand = (a, b) => a + Math.random() * (b - a);
    let playing = false;
    let quietUntil = 0;
    let last = "";

    const style = document.createElement("style");
    style.id = "pis-shake-egg-style";
    style.textContent = `
        .pis-egg {
            position: fixed; inset: 0; width: 100vw; height: 100vh; max-width: none; max-height: none;
            margin: 0; padding: 0; border: 0; background: transparent; overflow: hidden;
            pointer-events: none; z-index: 2147483000; contain: strict;
        }
        .pis-egg::backdrop { background: transparent; }
        .pis-egg-item { position: absolute; left: 0; top: 0; will-change: transform, opacity; opacity: 0; }
        .pis-egg-item svg { display: block; width: 100%; height: 100%; overflow: visible; }
    `;
    (document.head || document.documentElement).appendChild(style);

    const DEFS = `
        <defs>
            <radialGradient id="pis-egg-water" cx="38%" cy="62%" r="70%">
                <stop offset="0" stop-color="#ffffff" stop-opacity=".9"/>
                <stop offset=".45" stop-color="#9fd6fa" stop-opacity=".82"/>
                <stop offset="1" stop-color="#2890df" stop-opacity=".78"/>
            </radialGradient>
        </defs>`;
    const DROP = `<svg viewBox="0 0 40 52"><path d="M20 2C20 2 4 21 4 33a16 16 0 0 0 32 0C36 21 20 2 20 2Z" fill="url(#pis-egg-water)" stroke="#1f7bc2" stroke-opacity=".55" stroke-width="1.8"/><ellipse cx="13.5" cy="33" rx="3" ry="6.5" transform="rotate(18 13.5 33)" fill="#fff" fill-opacity=".85"/></svg>`;
    const SPRAY = `<svg viewBox="0 0 10 10"><circle cx="5" cy="5" r="4.5" fill="url(#pis-egg-water)" stroke="#2890df" stroke-opacity=".3"/></svg>`;
    const PAW = `<svg viewBox="0 0 100 100"><g fill="#f5ab40" stroke="#fff" stroke-width="5" paint-order="stroke"><path d="M50 50C34 50 21 64 21 77c0 10 9 15 18 13 5-1 7-3 11-3s6 2 11 3c9 2 18-3 18-13 0-13-13-27-29-27Z"/><ellipse cx="22" cy="42" rx="9" ry="12" transform="rotate(-22 22 42)"/><ellipse cx="39" cy="24" rx="9.5" ry="12.5" transform="rotate(-7 39 24)"/><ellipse cx="61" cy="24" rx="9.5" ry="12.5" transform="rotate(7 61 24)"/><ellipse cx="78" cy="42" rx="9" ry="12" transform="rotate(22 78 42)"/></g></svg>`;
    const BONE_SHAPE = `<rect x="16" y="13" width="68" height="18" rx="4"/><circle cx="16" cy="13" r="11"/><circle cx="16" cy="31" r="11"/><circle cx="84" cy="13" r="11"/><circle cx="84" cy="31" r="11"/>`;
    const BONE = `<svg viewBox="-2 -2 104 50"><g fill="#d39a52" transform="translate(1.5 2.5)">${BONE_SHAPE}</g><g fill="#f6d39a">${BONE_SHAPE}</g><rect x="22" y="15.5" width="50" height="4" rx="2" fill="#fff" fill-opacity=".55"/></svg>`;

    // Each play is drawn on its own layer above everything (above open windows too where
    // the phone supports it), and the layer is removed when its animations finish.
    function layer() {
        const el = document.createElement("div");
        el.className = "pis-egg";
        el.setAttribute("aria-hidden", "true");
        const defs = document.createElementNS(NS, "svg");
        defs.setAttribute("width", "0");
        defs.setAttribute("height", "0");
        defs.style.position = "absolute";
        defs.innerHTML = DEFS;
        el.appendChild(defs);
        const top = typeof el.showPopover === "function";
        if (top) el.setAttribute("popover", "manual");
        document.body.appendChild(el);
        if (top) {
            try { el.showPopover(); } catch { /* still shows as a normal layer */ }
        }
        return el;
    }

    function item(root, svg, size, ratio = 1) {
        const el = document.createElement("div");
        el.className = "pis-egg-item";
        el.style.width = `${size}px`;
        el.style.height = `${size * ratio}px`;
        el.style.marginLeft = `${-size / 2}px`;
        el.style.marginTop = `${-size * ratio / 2}px`;
        el.innerHTML = svg;
        root.appendChild(el);
        return el;
    }

    const at = (x, y, rot = 0, scale = 1) => `translate(${x}px, ${y}px) rotate(${rot}deg) scale(${scale})`;

    // with Reduce Motion on, the same picture fades in and out where it lands, without moving
    function still(el, frames, timing) {
        const end = frames[Math.min(frames.length - 1, Math.max(1, Math.floor(frames.length / 2)))];
        return el.animate([
            { transform: end.transform, opacity: 0 },
            { transform: end.transform, opacity: 1, offset: 0.25 },
            { transform: end.transform, opacity: 1, offset: 0.7 },
            { transform: end.transform, opacity: 0 }
        ], { ...timing, duration: Math.max(1200, timing.duration), easing: "ease" });
    }

    function run(el, frames, timing, quiet) {
        return quiet ? still(el, frames, timing) : el.animate(frames, { fill: "both", ...timing });
    }

    // ---- Wet Dog Shake-Off: drops fly out from the middle, land all over the screen and drip down
    // Landing spots are spread evenly: the screen is split into a grid and most cells get one drop,
    // placed anywhere inside its cell, so no part of the screen gets a clump or stays dry.
    function wetDog(root, w, h, quiet) {
        const anims = [];
        const cx = w / 2, cy = h * 0.45;
        const cols = 5, rows = Math.max(7, Math.round(h / (w / cols) * 0.85));
        const cells = [];
        for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) cells.push([c, r]);
        cells.sort(() => Math.random() - 0.5);
        const used = cells.slice(0, Math.round(cells.length * 0.72));
        for (const [c, r] of used) {
            const x = (c + rand(0.12, 0.88)) * (w / cols), y = (r + rand(0.12, 0.88)) * (h / rows);
            const size = rand(20, 42);
            const fly = Math.atan2(y - cy, x - cx) * 180 / Math.PI - 90;   // the point trails behind
            const drip = rand(40, 150) * (size / 42);
            const el = item(root, DROP, size, 1.3);
            anims.push(run(el, [
                { transform: at(cx, cy, fly, 0.3), opacity: 0 },
                { transform: at(cx + (x - cx) * 0.2, cy + (y - cy) * 0.2, fly, 0.8), opacity: 1, offset: 0.04 },
                { transform: at(x, y, fly, 1), opacity: 1, offset: 0.16 },
                { transform: at(x, y, 0, 1.12), opacity: 1, offset: 0.21 },
                { transform: at(x, y + drip * 0.35, 0, 1), opacity: 1, offset: 0.5 },
                { transform: at(x, y + drip, 0, 0.92), opacity: 0 }
            ], { duration: 2300, delay: rand(0, 110), easing: "cubic-bezier(.2,.7,.3,1)" }, quiet));
        }
        for (let i = 0; i < 24; i++) {
            const x = rand(0.03, 0.97) * w, y = rand(0.03, 0.97) * h;
            const el = item(root, SPRAY, rand(6, 12));
            anims.push(run(el, [
                { transform: at(cx, cy, 0, 0.5), opacity: 0 },
                { transform: at(cx + (x - cx) * 0.3, cy + (y - cy) * 0.3), opacity: 1, offset: 0.1 },
                { transform: at(x, y), opacity: 0.9, offset: 0.55 },
                { transform: at(x, y + rand(4, 16)), opacity: 0 }
            ], { duration: 950, delay: rand(0, 120), easing: "cubic-bezier(.2,.7,.3,1)" }, quiet));
        }
        return anims;
    }

    // ---- Paw Print Parade: a dog walks across the screen, one print at a time
    function pawParade(root, w, h, quiet) {
        const anims = [];
        const ltr = Math.random() < 0.5;
        const p0 = { x: ltr ? -0.08 * w : 1.08 * w, y: h * rand(0.78, 0.9) };
        const p2 = { x: ltr ? 1.08 * w : -0.08 * w, y: h * rand(0.12, 0.24) };
        const p1 = { x: w * (ltr ? rand(0.55, 0.75) : rand(0.25, 0.45)), y: h * rand(0.5, 0.62) };
        const point = t => ({
            x: (1 - t) ** 2 * p0.x + 2 * (1 - t) * t * p1.x + t * t * p2.x,
            y: (1 - t) ** 2 * p0.y + 2 * (1 - t) * t * p1.y + t * t * p2.y
        });
        const steps = 12;
        const size = Math.min(62, w * 0.15);
        for (let i = 0; i < steps; i++) {
            const t = (i + 0.5) / steps;
            const a = point(Math.max(0, t - 0.01)), b = point(Math.min(1, t + 0.01)), p = point(t);
            const dir = Math.atan2(b.y - a.y, b.x - a.x);
            const side = (i % 2 ? 1 : -1) * size * 0.4;
            const x = p.x + Math.cos(dir + Math.PI / 2) * side, y = p.y + Math.sin(dir + Math.PI / 2) * side;
            const rot = dir * 180 / Math.PI + 90;      // toes point the way it walks
            const el = item(root, PAW, size);
            anims.push(run(el, [
                { transform: at(x, y, rot, 0.4), opacity: 0 },
                { transform: at(x, y, rot, 1.08), opacity: 0.95, offset: 0.12 },
                { transform: at(x, y, rot, 1), opacity: 0.95, offset: 0.2 },
                { transform: at(x, y, rot, 1), opacity: 0.9, offset: 0.6 },
                { transform: at(x, y, rot, 0.96), opacity: 0 }
            ], { duration: 1300, delay: i * 120, easing: "ease-out" }, quiet));
        }
        return anims;
    }

    // ---- Treat Shower: bones fall from the top, bounce at the bottom, rest a moment and fade
    function treatShower(root, w, h, quiet) {
        const anims = [];
        const count = 14;
        const floor = h - 50;
        for (let i = 0; i < count; i++) {
            const size = rand(50, 76);
            const x = w * ((i + rand(0.15, 0.85)) / count);
            const start = rand(-140, -50);
            const spin = rand(-260, 260);
            const r0 = rand(-40, 40);
            const land = floor - rand(0, 70);
            const hop = rand(40, 90);
            const drift = rand(-24, 24);
            const el = item(root, BONE, size, 0.48);
            // ms: falls (0-900), bounces (to 1340), a little hop (to 1580), rests (to 2700), fades (to 3300)
            const T = 3300, o = ms => ms / T;
            anims.push(run(el, [
                { transform: at(x, start, r0), opacity: 1, easing: "cubic-bezier(.45,0,.9,.6)" },
                { transform: at(x + drift * 0.6, land, r0 + spin * 0.75), opacity: 1, offset: o(900), easing: "cubic-bezier(.2,.6,.4,1)" },
                { transform: at(x + drift, land - hop, r0 + spin * 0.9), opacity: 1, offset: o(1120), easing: "cubic-bezier(.6,0,.9,.6)" },
                { transform: at(x + drift * 1.2, land, r0 + spin), opacity: 1, offset: o(1340), easing: "ease-out" },
                { transform: at(x + drift * 1.25, land - hop * 0.18, r0 + spin), opacity: 1, offset: o(1460), easing: "ease-in" },
                { transform: at(x + drift * 1.3, land, r0 + spin), opacity: 1, offset: o(1580) },
                { transform: at(x + drift * 1.3, land, r0 + spin), opacity: 1, offset: o(2700), easing: "ease-in" },
                { transform: at(x + drift * 1.3, land, r0 + spin), opacity: 0 }
            ], { duration: T, delay: rand(0, 650) }, quiet));
        }
        return anims;
    }

    const EGGS = { wetDog, pawParade, treatShower };

    function typing() {
        const el = document.activeElement;
        if (!el || el === document.body) return false;
        if (el.isContentEditable) return true;
        if (el.tagName === "TEXTAREA" || el.tagName === "SELECT") return true;
        return el.tagName === "INPUT" && !/^(button|checkbox|radio|range|color|file|image|reset|submit|hidden)$/i.test(el.type || "");
    }

    function play(kind) {
        const names = Object.keys(EGGS);
        if (!EGGS[kind]) {
            const choices = names.filter(name => name !== last);
            kind = choices[Math.floor(Math.random() * choices.length)];
        }
        last = kind;
        playing = true;
        const root = layer();
        const w = window.innerWidth, h = window.innerHeight;
        let anims = [];
        try {
            anims = EGGS[kind](root, w, h, reduceMotion());
        } catch (error) {
            console.warn("Shake Easter egg:", error?.message || error);
        }
        try { window.PisHaptics?.light?.(); } catch { /* no buzz */ }
        let done = false;
        const finish = () => {
            if (done) return;
            done = true;
            try { if (root.matches(":popover-open")) root.hidePopover(); } catch { /* just remove it */ }
            root.remove();
            playing = false;
            quietUntil = Date.now() + 700;
        };
        Promise.all(anims.map(a => a.finished)).then(finish, finish);
        setTimeout(finish, 6000);
        return kind;
    }

    function shook() {
        if (playing || Date.now() < quietUntil || document.visibilityState === "hidden" || typing()) {
            return null;
        }
        return play();
    }

    const G = 9.81, PEAK = 1.8;
    let above = false;
    let peaks = [];
    function motion(event) {
        const a = event.accelerationIncludingGravity;
        if (!a || a.x == null) return;
        const g = Math.hypot(a.x, a.y || 0, a.z || 0) / G;
        const now = event.timeStamp || performance.now();
        if (g > PEAK && !above) {
            peaks = peaks.filter(t => now - t < 1000);
            peaks.push(now);
            if (peaks.length >= 3) {
                peaks = [];
                shook();
            }
        }
        above = g > PEAK;
    }

    // The phone hands motion to the page once the page asks for it. Android says yes straight
    // away; the iPhone only takes the question during a tap, and the app says yes by itself,
    // so nobody ever sees a question.
    let listening = false;
    const listen = () => {
        if (!listening) {
            listening = true;
            window.addEventListener("devicemotion", motion);
        }
    };
    const ask = window.DeviceMotionEvent?.requestPermission;
    if (typeof ask === "function") {
        const onTap = () => {
            if (listening) return;
            Promise.resolve(ask.call(window.DeviceMotionEvent)).then(state => {
                if (state === "granted") {
                    listen();
                    document.removeEventListener("click", onTap, true);
                    document.removeEventListener("touchend", onTap, true);
                }
            }, () => { /* the iPhone wants a tap: try again on the next one */ });
        };
        document.addEventListener("click", onTap, true);
        document.addEventListener("touchend", onTap, true);
        onTap();
    } else {
        listen();
    }

    window.PisShakeEgg = { play, shook, eggs: Object.keys(EGGS), listening: () => listening };
})();
