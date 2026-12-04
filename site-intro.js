// ========================================
// HOMEPAGE INTRO
// ========================================
// THE BEST / DOG WALKER / IN FRISCO slam down one word at a time in
// big 3-D block letters. Then a leash is walked in along the top of the
// screen with the logo swinging from it; the logo smashes through the
// words and knocks every letter flying, with a burst of paw prints at
// each hit. It sways to a stop, then the leash reels the logo back up
// into its spot in the header while the orange curtain drops away
// underneath. About 3.8 seconds.
//
// - Plays once per visitor (remembered on their device).
// - Tap, click or press any key to skip it.
// - Never plays for people whose phone or computer asks to reduce motion.
// - Load it inside <head> WITHOUT defer, so the orange screen shows
//   before the page does:  <script src="/site-intro.js"></script>
// - data-always="1" on that tag plays it on every visit (test page only).
// - The block letters are Anton (fonts/, SIL Open Font License).

(function () {

    var script = document.currentScript;
    var always = !!(script && script.getAttribute("data-always") === "1");
    var SEEN_KEY = "pis-intro-seen-v1";

    try {
        if (!always && localStorage.getItem(SEEN_KEY)) return;
    } catch (e) {
        // Storage blocked: we couldn't remember it, so don't risk replaying it.
        if (!always) return;
    }

    if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (navigator.webdriver) return;

    var root = document.documentElement;
    var LOGO = "/images/intro-logo-800.webp";
    var LOGO_FALLBACK = "/pawsnstridelogo1.png";
    var FONT = "/fonts/anton-latin-400.woff2";
    var HEADER_LOGO = ".site-header-v2-logo";

    // Timing, in seconds from the start.
    var WORD_START = 0.3, WORD_GAP = 0.14, WORD_FALL = 0.42, WORD_HIT = 0.55;
    var SWING_AT = 1.45;      // the leash starts coming in
    var PULL_AFTER = 1.45;    // ...and pulls the curtain up this long after that
    var WORDS = [["THE", "BEST"], ["DOG", "WALKER"], ["IN", "FRISCO"]];

    // The leash: held just above the top edge, walked in from the left to
    // the middle, with the logo swinging on the end of it.
    var HOLD_Y = -12, WALK_SECS = 0.85, START_DEG = 55, SWING_PERIOD = 0.95, DAMPING = 3.6, SIM_SECS = 2.6;

    var canSwing = !!(window.Element && Element.prototype.animate);

    // The 3-D block: a navy outline, then a navy side that steps down and
    // to the right behind each letter, then a soft shadow on the orange.
    function blockShadow() {
        var o = 0.03, d = o * 0.72, steps = 10, parts = [];
        var outline = "#13213f";
        [[o, 0], [-o, 0], [0, o], [0, -o], [d, d], [-d, d], [d, -d], [-d, -d]].forEach(function (p) {
            parts.push(p[0] + "em " + p[1] + "em 0 " + outline);
        });
        function em(v) { return (+v.toFixed(4)) + "em"; }
        for (var k = 1; k <= steps; k++) {
            var t = k / steps;
            var r = Math.round(31 + (12 - 31) * t), g = Math.round(58 + (24 - 58) * t), b = Math.round(110 + (48 - 110) * t);
            var c = " 0 rgb(" + r + "," + g + "," + b + ")";
            var x = k * 0.007, y = k * 0.0122;
            parts.push(em(x + o) + " " + em(y) + c, em(x - o) + " " + em(y) + c, em(x) + " " + em(y + o) + c,
                em(x + d) + " " + em(y + d) + c, em(x - d) + " " + em(y + d) + c);
        }
        parts.push(".11em .22em .16em rgba(110,45,0,.38)");
        return parts.join(",");
    }

    var css = [
        "html.pis-intro-on::before{content:'';position:fixed;top:0;right:0;bottom:0;left:0;z-index:2147483646;background:#f3aa4c}",
        "html.pis-intro-ready::before{display:none}",
        "html.pis-intro-on,html.pis-intro-on body{overflow:hidden}",
        // keep the scrollbar's space while scrolling is off, so nothing shifts sideways when the intro ends
        "html.pis-intro-on{scrollbar-gutter:stable}",
        "#pis-intro{position:fixed;top:0;right:0;bottom:0;left:0;z-index:2147483647;cursor:pointer;-webkit-tap-highlight-color:transparent;background:radial-gradient(circle at 50% 46%,#f9c071 0%,#f3aa4c 48%,#ec9230 100%)}",
        // the curtain's scalloped hem along its top, seen as it drops away
        "#pis-intro::after{content:'';position:absolute;left:0;right:0;bottom:100%;height:20px;background:radial-gradient(circle at 16px 20px,#f6b35c 15px,transparent 16px) 0 0/32px 20px repeat-x}",
        "#pis-intro .pis-stage{position:absolute;top:0;right:0;bottom:0;left:0;overflow:hidden}",
        "#pis-intro .pis-stage.pis-hit{animation:pisShake var(--shake,.22s) linear}",
        "#pis-intro .pis-words{position:absolute;z-index:2;left:0;right:0;top:var(--ty);font-family:Anton,Impact,'Arial Black',sans-serif;font-weight:400;line-height:1;letter-spacing:.012em}",
        "#pis-intro .pis-line{display:block;width:-webkit-max-content;width:max-content;margin:0 auto .14em;white-space:nowrap;font-size:var(--ls,100px)}",
        "#pis-intro .pis-word{position:relative;display:inline-block;margin:0 .1em;transform-origin:50% 90%;animation:pisFall " + WORD_FALL + "s var(--wd) both}",
        "#pis-intro .pis-sizer{visibility:hidden}",
        // each letter is its own 3-D block, so it can fly off on its own
        // each letter is a picture of a 3-D block, drawn once, so it can fly off on its own cheaply
        "#pis-intro .pis-ch{position:absolute;display:block}",
        // (fallback if pictures can't be drawn: the same look with styled text)
        "#pis-intro .pis-chx{position:absolute;top:0;color:#13213f;text-shadow:" + blockShadow() + ";transform-origin:50% 55%}",
        // the letter faces, painted over the block with a light top-to-bottom shine
        "#pis-intro .pis-chx::after{content:attr(data-t);position:absolute;left:0;top:0;text-shadow:none;color:transparent;-webkit-text-fill-color:transparent;background:linear-gradient(180deg,#ffffff 0%,#ffffff 46%,#ffe2b3 100%);-webkit-background-clip:text;background-clip:text}",
        "#pis-intro .pis-blue .pis-chx::after{background:linear-gradient(180deg,#a5e4ff 0%,#56c2f4 48%,#1f96d6 100%);-webkit-background-clip:text;background-clip:text}",
        "#pis-intro .pis-paw{position:absolute;z-index:3;left:0;top:0;color:#fff8ee;opacity:0;pointer-events:none}",
        // the leash and logo hang from the hand-hold point; the whole thing moves and swings from there
        "#pis-intro .pis-arm{position:absolute;z-index:4;width:0;height:0;transform-origin:0 0}",
        "#pis-intro .pis-leash{position:absolute;overflow:visible;will-change:transform}",
        "#pis-intro .pis-arm img{position:absolute;display:block;height:auto;filter:drop-shadow(0 14px 18px rgba(120,60,0,.28));will-change:transform}",
        ".pis-flywrap{position:fixed;left:0;top:0;width:0;height:0;z-index:2147483647;pointer-events:none}",
        ".pis-fly{position:absolute;display:block;height:auto;margin:0;max-width:none;pointer-events:none;transform-origin:50% 50%}",
        ".pis-rope{position:fixed;top:0;left:0;z-index:2147483647;pointer-events:none;overflow:visible}",
        "#pis-intro.pis-out{animation:pisDropAway var(--pull,.7s) cubic-bezier(.5,0,.8,.3) forwards}",
        "@keyframes pisFall{" +
            "0%{opacity:0;transform:perspective(700px) translate3d(0,-85vh,260px) rotateX(-38deg);animation-timing-function:cubic-bezier(.6,0,1,.6)}" +
            "8%{opacity:1}" +
            (WORD_HIT * 100) + "%{opacity:1;transform:perspective(700px) translate3d(0,0,0) rotateX(0) scale(1.16,.78);animation-timing-function:ease-out}" +
            "75%{opacity:1;transform:perspective(700px) translate3d(0,-.07em,0) scale(.96,1.06)}" +
            "100%{opacity:1;transform:none}}",
        "@keyframes pisShake{0%,100%{transform:none}25%{transform:translate(calc(var(--amp) * -1),var(--amp))}50%{transform:translate(var(--amp),calc(var(--amp) * -.6))}75%{transform:translate(calc(var(--amp) * -.5),calc(var(--amp) * .4))}}",
        "@keyframes pisDropAway{0%{transform:none}14%{transform:translateY(-10px)}100%{transform:translateY(118%)}}"
    ].join("\n");

    var style = document.createElement("style");
    style.textContent = css;
    (document.head || root).appendChild(style);
    root.classList.add("pis-intro-on");

    // Start loading the block font right away; the words wait for it (briefly).
    var fontReady = false;
    try {
        if (window.FontFace && document.fonts) {
            var face = new FontFace("Anton", "url(" + FONT + ") format('woff2')");
            document.fonts.add(face);
            face.load().then(function () { fontReady = true; }, function () { fontReady = true; });
        } else {
            fontReady = true;
        }
    } catch (e) {
        fontReady = true;
    }

    var overlay = null;
    var stage = null;
    var fly = null;
    var rope = null;
    var hiddenLogo = null;
    var handOff = null;
    var pulled = false;
    var done = false;
    var timers = [];

    // Take away the free-flying logo and leash, and show the header's own logo again.
    function dropFly() {
        if (fly && fly.parentNode) fly.parentNode.removeChild(fly);
        if (rope && rope.parentNode) rope.parentNode.removeChild(rope);
        fly = rope = null;
        if (hiddenLogo) { hiddenLogo.style.visibility = ""; hiddenLogo = null; }
    }

    function finish() {
        if (done) return;
        done = true;
        timers.forEach(clearTimeout);
        if (overlay && overlay.parentNode) overlay.parentNode.removeChild(overlay);
        root.classList.remove("pis-intro-on", "pis-intro-ready");
        try { localStorage.setItem(SEEN_KEY, String(Date.now())); } catch (e) {}
    }

    function pull(fast) {
        if (pulled || !overlay) return;
        pulled = true;
        if (fast) overlay.style.setProperty("--pull", ".45s");
        overlay.classList.add("pis-out");
        if (handOff) { try { handOff(fast); } catch (e) { dropFly(); } }
        timers.push(setTimeout(finish, fast ? 480 : 730));
    }

    function shake(amp, secs) {
        if (!stage) return;
        stage.classList.remove("pis-hit");
        void stage.offsetWidth;
        stage.style.setProperty("--amp", amp + "px");
        stage.style.setProperty("--shake", secs + "s");
        stage.classList.add("pis-hit");
    }

    function pawSvg() {
        return '<svg viewBox="0 0 24 24" width="100%" height="100%" aria-hidden="true"><g fill="currentColor">' +
            '<ellipse cx="12" cy="16" rx="5" ry="4.2"/><ellipse cx="5.5" cy="10" rx="2" ry="2.6"/>' +
            '<ellipse cx="9.5" cy="6.2" rx="2" ry="2.7"/><ellipse cx="14.5" cy="6.2" rx="2" ry="2.7"/>' +
            '<ellipse cx="18.5" cy="10" rx="2" ry="2.6"/></g></svg>';
    }

    // The swing, worked out like a real pendulum whose top is being walked
    // in from the left: where the hand is (x) and the leash's angle (degrees;
    // more than 0 = the logo is behind, to the left), every 1/120 second.
    function simulate(w, L) {
        var cx = w / 2, s0 = -40, dist = cx - s0;
        var g = Math.pow(2 * Math.PI / SWING_PERIOD, 2) * L;
        var th = START_DEG * Math.PI / 180, om = 0, dt = 0.0005;
        var xs = [], angs = [], per = 1 / 120, next = 0;
        function hand(t) { var u = Math.min(1, t / WALK_SECS); return s0 + dist * (1 - Math.cos(Math.PI * u)) / 2; }
        function handAcc(t) { return t >= WALK_SECS ? 0 : dist * Math.pow(Math.PI / WALK_SECS, 2) / 2 * Math.cos(Math.PI * t / WALK_SECS); }
        for (var t = 0; t <= SIM_SECS + per; t += dt) {
            if (t >= next - 1e-9) { xs.push(hand(t)); angs.push(th * 180 / Math.PI); next += per; }
            var acc = (handAcc(t) * Math.cos(th) - g * Math.sin(th)) / L - DAMPING * om;
            om += acc * dt;
            th += om * dt;
        }
        return {
            at: function (t) {
                var f = Math.max(0, Math.min(xs.length - 1.001, t / per)), i = Math.floor(f), k = f - i;
                return { x: xs[i] + (xs[i + 1] - xs[i]) * k, deg: angs[i] + (angs[i + 1] - angs[i]) * k };
            }
        };
    }

    function build() {
        try {
            var w = window.innerWidth, h = window.innerHeight;
            var cx = w / 2, mid = h * 0.47;
            overlay = document.createElement("div");
            overlay.id = "pis-intro";
            overlay.setAttribute("role", "presentation");
            stage = document.createElement("div");
            stage.className = "pis-stage";
            overlay.appendChild(stage);

            // The words. Each line is sized so all three end up the same width.
            var words = document.createElement("div");
            words.className = "pis-words";
            var lines = [], all = [];
            WORDS.forEach(function (line, li) {
                var row = document.createElement("span");
                row.className = "pis-line";
                line.forEach(function (text) {
                    var word = document.createElement("span");
                    word.className = "pis-word" + (li === 2 ? " pis-blue" : "");
                    var sizer = document.createElement("span");
                    sizer.className = "pis-sizer";
                    sizer.textContent = text;
                    word.appendChild(sizer);
                    row.appendChild(word);
                    all.push({ el: word, text: text, sizer: sizer, line: row });
                });
                words.appendChild(row);
                lines.push(row);
            });
            stage.appendChild(words);

            // The logo on its leash.
            var logoW = Math.min(w * 0.76, h * 0.58, 540), logoH = logoW * 1.015;
            var L = mid - HOLD_Y;
            var imgTop = L - logoH / 2, clipY = imgTop + logoH * 0.05;
            var arm = document.createElement("div");
            arm.className = "pis-arm";
            arm.style.left = cx + "px";
            arm.style.top = HOLD_Y + "px";
            var NS = "http://www.w3.org/2000/svg";
            var leash = document.createElementNS(NS, "svg");
            leash.setAttribute("class", "pis-leash");
            leash.setAttribute("aria-hidden", "true");
            leash.setAttribute("width", "120");
            leash.setAttribute("height", String(Math.ceil(clipY + 60)));
            leash.setAttribute("viewBox", "-60 -20 120 " + Math.ceil(clipY + 60));
            leash.style.left = "-60px";
            leash.style.top = "-20px";
            var strapTop = 44, strapEnd = clipY - 30;
            function strapPath(bend) {
                return "M0 " + strapTop + " Q" + (bend * 2).toFixed(1) + " " + ((strapTop + strapEnd) / 2).toFixed(1) + " 0 " + strapEnd.toFixed(1);
            }
            var loop = "M-3 40 C-17 30 -17 -2 0 -4 C17 -2 17 30 3 40";
            leash.innerHTML =
                // the strap: navy edges, orange webbing, a line of stitching down the middle
                '<g fill="none" stroke-linecap="round">' +
                '<path class="pis-strap" d="' + strapPath(0) + '" stroke="#1e2a3a" stroke-width="8"/>' +
                '<path class="pis-strap" d="' + strapPath(0) + '" stroke="#ef8f24" stroke-width="5"/>' +
                '<path class="pis-strap" d="' + strapPath(0) + '" stroke="#ffe7c7" stroke-width="1.1" stroke-dasharray="3 3"/>' +
                // the handle loop at the top, held just above the screen
                '<path d="' + loop + '" stroke="#1e2a3a" stroke-width="8"/>' +
                '<path d="' + loop + '" stroke="#ef8f24" stroke-width="5"/>' +
                '<path d="' + loop + '" stroke="#ffe7c7" stroke-width="1.1" stroke-dasharray="3 3"/></g>' +
                // where the loop is sewn shut
                '<rect x="-6" y="37" width="12" height="10" rx="2" fill="#1e2a3a"/>' +
                '<path d="M-3.5 39.5 L3.5 44.5 M3.5 39.5 L-3.5 44.5" stroke="#ffe7c7" stroke-width="1.1"/>' +
                // the strap's end sewn round the clip's swivel ring
                '<rect x="-6" y="' + (strapEnd - 4).toFixed(1) + '" width="12" height="9" rx="2" fill="#1e2a3a"/>' +
                // the clip: swivel ring, barrel, and the hook through the top of the logo
                '<circle cx="0" cy="' + (clipY - 21).toFixed(1) + '" r="4.2" fill="none" stroke="#7d8a96" stroke-width="2.2"/>' +
                '<rect x="-4.6" y="' + (clipY - 17).toFixed(1) + '" width="9.2" height="14" rx="3.6" fill="#d3dae1" stroke="#7d8a96" stroke-width="1.4"/>' +
                '<path d="M-3 ' + (clipY - 4).toFixed(1) + ' C-9 ' + (clipY + 5).toFixed(1) + ' 6 ' + (clipY + 11).toFixed(1) + ' 5 ' + (clipY + 1).toFixed(1) + '" fill="none" stroke="#7d8a96" stroke-width="2.6" stroke-linecap="round"/>';
            arm.appendChild(leash);
            var straps = leash.querySelectorAll(".pis-strap");
            var img = new Image();
            img.alt = "Paws in Stride";
            img.onerror = function () { img.onerror = null; img.src = LOGO_FALLBACK; };
            img.src = LOGO;
            img.style.width = logoW + "px";
            img.style.left = (-logoW / 2) + "px";
            img.style.top = imgTop + "px";
            arm.insertBefore(img, leash);
            arm.style.transform = "translate(" + (-40 - cx) + "px,0) rotate(" + START_DEG + "deg)";
            stage.appendChild(arm);

            overlay.addEventListener("pointerdown", function () { pull(true); });
            window.addEventListener("keydown", function () { pull(true); }, { once: true });

            document.body.appendChild(overlay);
            root.classList.add("pis-intro-ready");

            // Measure each line at 100px, then size it to fill the same width.
            var targetW = Math.min(w * (w < 700 ? 0.86 : 0.7), 900);
            var sizes = lines.map(function (row) { return 100 * targetW / (row.offsetWidth || 1); });
            var gapEm = 0.14;
            var blockH = sizes.reduce(function (sum, s, i) { return sum + s * (1 + (i < 2 ? gapEm : 0)); }, 0);
            var fit = Math.min(1, (h * (w < 700 ? 0.6 : 0.72)) / blockH);
            lines.forEach(function (row, i) { row.style.setProperty("--ls", (sizes[i] * fit).toFixed(1) + "px"); });
            blockH *= fit;
            var top = mid - blockH / 2;
            words.style.setProperty("--ty", top + "px");

            // Split each word into letters, each placed exactly where the font puts it,
            // and draw each one once as a picture of a 3-D block.
            var dpr = Math.min(window.devicePixelRatio || 1, 2.5);
            var faceWhite = [[0, "#ffffff"], [0.46, "#ffffff"], [1, "#ffe2b3"]];
            var faceBlue = [[0, "#a5e4ff"], [0.48, "#56c2f4"], [1, "#1f96d6"]];
            function drawLetter(chr, fs, rw, base, blue) {
                var mL = fs * 0.08, mT = fs * 0.08, mR = fs * 0.34, mB = fs * 0.44;
                var cw = rw + mL + mR, chh = fs + mT + mB;
                var cv = document.createElement("canvas");
                cv.width = Math.ceil(cw * dpr);
                cv.height = Math.ceil(chh * dpr);
                var ctx = cv.getContext && cv.getContext("2d");
                if (!ctx) return null;
                cv.style.width = cw.toFixed(2) + "px";
                cv.style.height = chh.toFixed(2) + "px";
                ctx.scale(dpr, dpr);
                ctx.font = "400 " + fs + "px Anton, Impact, 'Arial Black', sans-serif";
                ctx.textBaseline = "alphabetic";
                ctx.lineJoin = "round";
                var x0 = mL, y0 = mT + base, o = 0.03 * fs, steps = 10;
                ctx.lineWidth = o * 2;
                // soft shadow on the orange, under the deepest part of the block
                ctx.save();
                ctx.shadowColor = "rgba(110,45,0,.38)";
                ctx.shadowBlur = 0.16 * fs * dpr;
                ctx.shadowOffsetX = (0.11 - 0.07) * fs * dpr;
                ctx.shadowOffsetY = (0.22 - 0.122) * fs * dpr;
                ctx.fillStyle = ctx.strokeStyle = "rgb(12,24,48)";
                ctx.strokeText(chr, x0 + 0.07 * fs, y0 + 0.122 * fs);
                ctx.fillText(chr, x0 + 0.07 * fs, y0 + 0.122 * fs);
                ctx.restore();
                // the navy side of the block, stepping down and to the right
                for (var k = steps; k >= 1; k--) {
                    var t = k / steps;
                    var col = "rgb(" + Math.round(31 - 19 * t) + "," + Math.round(58 - 34 * t) + "," + Math.round(110 - 62 * t) + ")";
                    ctx.fillStyle = ctx.strokeStyle = col;
                    ctx.strokeText(chr, x0 + k * 0.007 * fs, y0 + k * 0.0122 * fs);
                    ctx.fillText(chr, x0 + k * 0.007 * fs, y0 + k * 0.0122 * fs);
                }
                // navy outline, then the shiny face
                ctx.strokeStyle = "#13213f";
                ctx.strokeText(chr, x0, y0);
                var g = ctx.createLinearGradient(0, mT, 0, mT + fs);
                (blue ? faceBlue : faceWhite).forEach(function (st) { g.addColorStop(st[0], st[1]); });
                ctx.fillStyle = g;
                ctx.fillText(chr, x0, y0);
                return { el: cv, mL: mL, mT: mT };
            }
            var letters = [];
            all.forEach(function (wd, wi) {
                var fs = parseFloat(wd.line.style.getPropertyValue("--ls")) || 100;
                var box = wd.el.getBoundingClientRect();
                var node = wd.sizer.firstChild, range = document.createRange();
                var wLeft = wd.el.offsetLeft, wTop = top + wd.el.offsetTop;
                var probe = document.createElement("canvas").getContext("2d"), ascent = fs * 0.9235;
                if (probe) {
                    probe.font = "400 " + fs + "px Anton, Impact, 'Arial Black', sans-serif";
                    var m = probe.measureText(wd.text);
                    if (m && m.fontBoundingBoxAscent) ascent = m.fontBoundingBoxAscent;
                }
                for (var i = 0; i < wd.text.length; i++) {
                    range.setStart(node, i);
                    range.setEnd(node, i + 1);
                    var r = range.getBoundingClientRect();
                    var chr = wd.text.charAt(i), x = r.left - box.left, rw = r.width;
                    var pic = drawLetter(chr, fs, rw, (r.top - box.top) + ascent, wd.el.className.indexOf("pis-blue") >= 0);
                    var ch;
                    if (pic) {
                        ch = pic.el;
                        ch.className = "pis-ch";
                        ch.style.left = (x - pic.mL).toFixed(2) + "px";
                        ch.style.top = (-pic.mT).toFixed(2) + "px";
                        ch.style.transformOrigin = (pic.mL + rw / 2).toFixed(1) + "px " + (pic.mT + fs * 0.55).toFixed(1) + "px";
                    } else {
                        ch = document.createElement("span");
                        ch.className = "pis-chx";
                        ch.setAttribute("data-t", chr);
                        ch.textContent = chr;
                        ch.style.left = x.toFixed(2) + "px";
                    }
                    wd.el.appendChild(ch);
                    letters.push({
                        el: ch, word: wi,
                        l: wLeft + x, r: wLeft + x + rw,
                        t: wTop + fs * 0.06, b: wTop + fs * 1.02, hitAt: -1
                    });
                }
            });

            // Each word falls in turn, and the screen jolts as it lands.
            all.forEach(function (wd, n) {
                var start = WORD_START + n * WORD_GAP;
                var hit = start + WORD_FALL * WORD_HIT;
                wd.el.style.setProperty("--wd", start.toFixed(2) + "s");
                var last = n === all.length - 1;
                timers.push(setTimeout(function () { shake(last ? 11 : 5, last ? 0.34 : 0.18); }, hit * 1000));
            });

            if (!canSwing) {
                // Very old browsers: show the words, then lift the curtain.
                arm.style.display = "none";
                timers.push(setTimeout(function () { pull(false); }, (SWING_AT + 0.4) * 1000));
                return;
            }

            // The walk-in and swing.
            var swing = simulate(w, L);
            var frames = [], step = 1 / 60;
            for (var t = 0; t <= SIM_SECS + 1e-9; t += step) {
                var p = swing.at(t);
                frames.push({ transform: "translate(" + (p.x - cx).toFixed(1) + "px,0) rotate(" + p.deg.toFixed(3) + "deg)", offset: Math.min(1, t / SIM_SECS) });
            }
            frames[frames.length - 1].offset = 1;
            var armAnim = arm.animate(frames, { duration: SIM_SECS * 1000, delay: SWING_AT * 1000, fill: "both", easing: "linear" });

            function logoAt(t) {
                var p = swing.at(t), a = p.deg * Math.PI / 180;
                return { x: p.x - L * Math.sin(a), y: HOLD_Y + L * Math.cos(a), deg: p.deg };
            }

            // The strap bows a little behind the swing and pulls straight when it slows.
            var maxBend = (strapEnd - strapTop) * 0.06;
            (function bendStrap() {
                if (done || !overlay) return;
                var t = (armAnim.currentTime || 0) / 1000 - SWING_AT;
                var bend = 0;
                if (t > 0) {
                    var rate = (swing.at(t + 0.01).deg - swing.at(Math.max(0, t - 0.01)).deg) / 0.02;
                    bend = Math.max(-maxBend, Math.min(maxBend, rate * maxBend / 260));
                }
                var d = strapPath(bend);
                for (var i = 0; i < straps.length; i++) straps[i].setAttribute("d", d);
                requestAnimationFrame(bendStrap);
            })();

            // Find when the logo first touches each letter.
            var R = logoW * 0.49;
            for (var tt = 0; tt <= 1.0; tt += 0.002) {
                var c = logoAt(tt);
                letters.forEach(function (lt) {
                    if (lt.hitAt >= 0) return;
                    var nx = Math.max(lt.l, Math.min(c.x, lt.r)), ny = Math.max(lt.t, Math.min(c.y, lt.b));
                    if ((c.x - nx) * (c.x - nx) + (c.y - ny) * (c.y - ny) <= R * R) lt.hitAt = tt;
                });
            }

            // Knock each letter flying from the moment it's hit.
            var firstHit = 99, wordHit = all.map(function () { return 99; });
            letters.forEach(function (lt, i) {
                // a letter the logo somehow missed gets knocked as the logo goes by
                if (lt.hitAt < 0) lt.hitAt = 0.4;
                firstHit = Math.min(firstHit, lt.hitAt);
                wordHit[lt.word] = Math.min(wordHit[lt.word], lt.hitAt);
                var c = logoAt(lt.hitAt), c2 = logoAt(lt.hitAt + 0.01);
                var vx = (c2.x - c.x) / 0.01, vy = (c2.y - c.y) / 0.01;
                var vl = Math.sqrt(vx * vx + vy * vy) || 1;
                var wx = (lt.l + lt.r) / 2, wy = (lt.t + lt.b) / 2;
                var nx = wx - c.x, ny = wy - c.y, nl = Math.sqrt(nx * nx + ny * ny) || 1;
                var dx = 0.55 * vx / vl + 0.45 * nx / nl, dy = 0.55 * vy / vl + 0.45 * ny / nl;
                var dl = Math.sqrt(dx * dx + dy * dy) || 1;
                var vary = 0.85 + 0.3 * (((i * 37) % 11) / 10);
                var speed = Math.max(vl * 1.1, w * 1.4, 800) * vary;
                var ux = dx / dl * speed, uy = dy / dl * speed - h * 0.3;
                lt.ux = ux; lt.uy = uy;
                var spin = (ux >= 0 ? 1 : -1) * (380 + 120 * ((i * 7) % 6));
                var g = h * 3.4;
                var kf = [], secs = 0, half = (lt.b - lt.t) / 2 + 60;
                for (var k = 0; k <= 90; k++) {
                    var s = k / 60, px = ux * s, py = uy * s + g * s * s / 2;
                    kf.push({ transform: "translate(" + px.toFixed(1) + "px," + py.toFixed(1) + "px) rotate(" + (spin * s).toFixed(1) + "deg)" });
                    secs = s;
                    if (wx + px - half > w || wx + px + half < 0 || wy + py - half > h) break;
                }
                lt.el.animate(kf, { duration: Math.max(secs, 1 / 60) * 1000, delay: (SWING_AT + lt.hitAt) * 1000, fill: "forwards", easing: "linear" });
            });

            // Hit words tumble in front of the ones still standing.
            all.map(function (wd, i) { return i; }).sort(function (a, b) { return wordHit[a] - wordHit[b]; }).forEach(function (wi, order) {
                timers.push(setTimeout(function () { all[wi].el.style.zIndex = String(10 + order); }, (SWING_AT + wordHit[wi]) * 1000));
            });
            timers.push(setTimeout(function () { shake(9, 0.3); }, (SWING_AT + firstHit) * 1000));

            // A spray of paw prints flies off with the letters.
            var pawSize = Math.max(30, Math.min(52, w * 0.085));
            letters.forEach(function (lt, i) {
                var size = pawSize * (0.8 + (i % 3) * 0.12);
                var turn = ((i % 4) - 1.5) * 0.32;
                var cs = Math.cos(turn), sn = Math.sin(turn), f = 0.62 + (i % 4) * 0.1;
                var vx = (lt.ux * cs - lt.uy * sn) * f, vy = (lt.ux * sn + lt.uy * cs) * f;
                var x0 = (lt.l + lt.r) / 2 - size / 2, y0 = (lt.t + lt.b) / 2 - size / 2;
                var spin = (vx >= 0 ? 1 : -1) * 240, g = h * 2.6, kf = [];
                for (var k = 0; k <= 33; k++) {
                    var s = k / 60;
                    kf.push({
                        opacity: k === 0 ? 0 : (k < 22 ? 1 : 1 - (k - 22) / 11),
                        transform: "translate(" + (x0 + vx * s).toFixed(1) + "px," + (y0 + vy * s + g * s * s / 2).toFixed(1) + "px) rotate(" + (spin * s + i * 40).toFixed(0) + "deg) scale(" + Math.min(1, 0.4 + k / 8).toFixed(2) + ")"
                    });
                }
                var paw = document.createElement("span");
                paw.className = "pis-paw";
                paw.style.width = paw.style.height = size.toFixed(1) + "px";
                paw.innerHTML = pawSvg();
                stage.appendChild(paw);
                paw.animate(kf, { duration: 550, delay: (SWING_AT + lt.hitAt + 0.02) * 1000, fill: "both", easing: "linear" });
            });

            // At the end the leash reels the logo back up into its spot in the
            // header, then unclips and is pulled away up off the screen. The
            // logo and leash leave the curtain for this, so the curtain can drop.
            handOff = function (fast) {
                var r = null, target = document.querySelector(HEADER_LOGO);
                if (target) {
                    r = target.getBoundingClientRect();
                    if (r.width < 8 || r.bottom < 0 || r.top > h || r.right < 0 || r.left > w) r = null;
                }
                var t0 = Math.max(0, (armAnim.currentTime || 0) / 1000 - SWING_AT);
                var c = logoAt(t0), hand0 = swing.at(t0).x;
                var k, gx, gy;
                if (r) {
                    k = r.width / logoW; gx = r.left + r.width / 2; gy = r.top + r.height / 2;
                    // keep the header's own logo hidden until this one is sitting on top of it
                    hiddenLogo = target;
                    target.style.visibility = "hidden";
                } else {
                    // no header logo to go to: reel it up off the top instead
                    k = 0.35; gx = cx; gy = -logoH * 0.6;
                }
                arm.style.visibility = "hidden";

                var reel = fast ? 0.5 : 0.8, wait = 0.1, letGo = 0.3, total = reel + wait + letGo;
                function smooth(u) { return u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2; }
                function yank(u) { var a = 1.25; return 1 + (a + 1) * Math.pow(u - 1, 3) + a * Math.pow(u - 1, 2); }
                // where the middle of the logo is, its turn and its size, a fraction u of the way through the reel
                function logoPos(u) {
                    u = Math.max(0, Math.min(1, u));
                    // it shrinks quickly as it's yanked, so it never gets cut off at the top
                    var e = yank(Math.pow(u, 1.3)), sz = 1 - Math.pow(1 - u, 2.5);
                    var mx = c.x + (gx - c.x) * 0.4, my = c.y - (c.y - gy) * 0.45;
                    return {
                        x: (1 - e) * (1 - e) * c.x + 2 * (1 - e) * e * mx + e * e * gx,
                        y: (1 - e) * (1 - e) * c.y + 2 * (1 - e) * e * my + e * e * gy,
                        deg: c.deg * (1 - u) * (1 - u) - 14 * Math.sin(Math.PI * u) * (1 - u),
                        s: 1 + (k - 1) * sz
                    };
                }
                // where the hand holding the leash is: it heads over to the header logo, then lifts away
                function handAt(sec) {
                    // the hand leads, so the leash is always pulling the logo toward its spot
                    if (sec <= reel + wait) return { x: hand0 + (gx - hand0) * (1 - Math.pow(1 - Math.min(1, sec / (reel * 0.45)), 3)), y: HOLD_Y };
                    var q = Math.min(1, (sec - reel - wait) / letGo);
                    return { x: gx, y: HOLD_Y - h * 0.5 * q * q };
                }

                var flyImg = new Image();
                flyImg.alt = "";
                flyImg.className = "pis-fly";
                flyImg.src = img.currentSrc || img.src;
                flyImg.style.width = logoW + "px";
                flyImg.style.left = (c.x - logoW / 2) + "px";
                flyImg.style.top = (c.y - logoH / 2) + "px";
                fly = document.createElement("div");
                fly.className = "pis-flywrap";
                fly.appendChild(flyImg);

                // the leash, drawn fresh each frame from the hand to the clip
                rope = document.createElementNS(NS, "svg");
                rope.setAttribute("class", "pis-rope");
                rope.setAttribute("aria-hidden", "true");
                rope.setAttribute("width", String(w));
                rope.setAttribute("height", String(h));
                rope.setAttribute("viewBox", "0 0 " + w + " " + h);
                rope.innerHTML =
                    '<g fill="none" stroke-linecap="round">' +
                    '<path class="pis-s1" stroke="#1e2a3a"/><path class="pis-s2" stroke="#ef8f24"/><path class="pis-s3" stroke="#ffe7c7"/></g>' +
                    '<g class="pis-handle"><g fill="none" stroke-linecap="round">' +
                    '<path d="' + loop + '" stroke="#1e2a3a" stroke-width="8"/><path d="' + loop + '" stroke="#ef8f24" stroke-width="5"/>' +
                    '<path d="' + loop + '" stroke="#ffe7c7" stroke-width="1.1" stroke-dasharray="3 3"/></g>' +
                    '<rect x="-6" y="37" width="12" height="10" rx="2" fill="#1e2a3a"/>' +
                    '<path d="M-3.5 39.5 L3.5 44.5 M3.5 39.5 L-3.5 44.5" stroke="#ffe7c7" stroke-width="1.1"/></g>' +
                    '<g class="pis-hook"><rect x="-6" y="-34" width="12" height="9" rx="2" fill="#1e2a3a"/>' +
                    '<circle cx="0" cy="-21" r="4.2" fill="none" stroke="#7d8a96" stroke-width="2.2"/>' +
                    '<rect x="-4.6" y="-17" width="9.2" height="14" rx="3.6" fill="#d3dae1" stroke="#7d8a96" stroke-width="1.4"/>' +
                    '<path d="M-3 -4 C-9 5 6 11 5 1" fill="none" stroke="#7d8a96" stroke-width="2.6" stroke-linecap="round"/></g>';
                document.body.appendChild(rope);
                document.body.appendChild(fly);
                var s1 = rope.querySelector(".pis-s1"), s2 = rope.querySelector(".pis-s2"), s3 = rope.querySelector(".pis-s3");
                var handle = rope.querySelector(".pis-handle"), hook = rope.querySelector(".pis-hook");

                var frames = [], step = 1 / 60;
                for (var sec = 0; sec <= total + 1e-9; sec += step) {
                    var p = logoPos(sec / reel);
                    frames.push({ transform: "translate(" + (p.x - c.x).toFixed(1) + "px," + (p.y - c.y).toFixed(1) + "px) rotate(" + p.deg.toFixed(2) + "deg) scale(" + p.s.toFixed(4) + ")", offset: Math.min(1, sec / total) });
                }
                frames[frames.length - 1].offset = 1;
                var flight = flyImg.animate(frames, { duration: total * 1000, easing: "linear", fill: "forwards" });
                flight.onfinish = dropFly;
                setTimeout(dropFly, (total + 1.5) * 1000);

                // if the page moves under it (a late image, the scrollbar coming back), follow the header logo
                var tx0 = gx, ty0 = gy;
                function drift() {
                    if (!r || !target) return { x: 0, y: 0 };
                    var nr = target.getBoundingClientRect();
                    if (nr.width < 8) return { x: 0, y: 0 };
                    return { x: nr.left + nr.width / 2 - tx0, y: nr.top + nr.height / 2 - ty0 };
                }

                (function drawRope() {
                    if (!rope) return;
                    var sec = (flight.currentTime || 0) / 1000;
                    var p = logoPos(sec / reel), hd = handAt(sec);
                    var dv = drift(), along = Math.min(1, Math.max(0, sec / reel));
                    along = along * along * (3 - 2 * along);
                    var ox = dv.x * along, oy = dv.y * along;
                    fly.style.transform = (ox || oy) ? "translate(" + ox.toFixed(1) + "px," + oy.toFixed(1) + "px)" : "";
                    p = { x: p.x + ox, y: p.y + oy, deg: p.deg, s: p.s };
                    hd = { x: hd.x + ox, y: hd.y };
                    var d = logoH * 0.45 * p.s, a = p.deg * Math.PI / 180;
                    var clipX = p.x + d * Math.sin(a), clipY = p.y - d * Math.cos(a);
                    // after it lands, the clip lets go and the end of the leash follows the hand up
                    var q = Math.max(0, Math.min(1, (sec - reel - wait) / letGo));
                    var ang = Math.atan2(hd.x - clipX, clipY - hd.y);
                    var topX = hd.x - 44 * Math.sin(ang), topY = hd.y + 44 * Math.cos(ang);
                    var endX = clipX + (topX - clipX) * q * q, endY = clipY + (topY - clipY) * q * q;
                    var f = 0.55 + 0.45 * Math.max(0, Math.min(1, (p.s - k) / (1 - k || 1)));
                    var hw = 30 * f;
                    var sx = endX + hw * Math.sin(ang), sy = endY - hw * Math.cos(ang);
                    var dd = "M" + topX.toFixed(1) + " " + topY.toFixed(1) + " L" + sx.toFixed(1) + " " + sy.toFixed(1);
                    s1.setAttribute("d", dd); s1.setAttribute("stroke-width", (8 * f).toFixed(2));
                    s2.setAttribute("d", dd); s2.setAttribute("stroke-width", (5 * f).toFixed(2));
                    s3.setAttribute("d", dd); s3.setAttribute("stroke-width", (1.1 * f).toFixed(2)); s3.setAttribute("stroke-dasharray", (3 * f).toFixed(2) + " " + (3 * f).toFixed(2));
                    var deg = (ang * 180 / Math.PI).toFixed(2);
                    handle.setAttribute("transform", "translate(" + hd.x.toFixed(1) + " " + hd.y.toFixed(1) + ") rotate(" + deg + ")");
                    hook.setAttribute("transform", "translate(" + endX.toFixed(1) + " " + endY.toFixed(1) + ") rotate(" + deg + ") scale(" + f.toFixed(3) + ")");
                    // once it's sitting on the header logo, show the real one underneath
                    if (sec >= reel && hiddenLogo) { hiddenLogo.style.visibility = ""; hiddenLogo = null; }
                    requestAnimationFrame(drawRope);
                })();
            };

            var pullAt = SWING_AT + PULL_AFTER;
            overlay.setAttribute("data-pull", pullAt.toFixed(3));
            timers.push(setTimeout(function () { pull(false); }, pullAt * 1000));
            if (always) window.__pisIntro = { pull: pull };
        } catch (e) {
            finish();
            dropFly();
        }
    }

    // Wait for the page and (up to 0.7 seconds) for the font, then go.
    function whenReady() {
        var waited = 0;
        (function check() {
            if (fontReady || waited >= 700) build();
            else { waited += 50; setTimeout(check, 50); }
        })();
    }

    // Whatever happens, never leave the page covered.
    setTimeout(function () { finish(); dropFly(); }, 7000);

    if (document.body) whenReady();
    else document.addEventListener("DOMContentLoaded", whenReady, { once: true });

})();
