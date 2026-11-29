// ========================================
// PAGE READY: every page draws once, finished
// ========================================
// A page's finished look comes from its stylesheets plus the scripts at the end of the
// page (client-polish.js, admin-polish.js, checkout-polish.js and the rest). Nothing is
// drawn until all of that has run, the page's fonts are in and the pictures at the top
// have loaded; meanwhile the screen is one plain color, the page's own (data-bg on this
// script's tag, or --pis-boot-bg set by the page). Never more than 8 seconds.
// Load it at the top of <head>, before anything else that draws.
(function () {
    var root = document.documentElement;
    var me = document.currentScript;
    if (!root.style.getPropertyValue('--pis-boot-bg')) {
        root.style.setProperty('--pis-boot-bg', (me && me.getAttribute('data-bg')) || '#EDF5F8');
    }
    var css = document.createElement('style');
    css.id = 'pis-boot-css';
    css.textContent =
        'html.pis-boot{background:var(--pis-boot-bg)!important}' +
        'html.pis-boot body::after{content:""!important;display:block!important;position:fixed!important;' +
        'top:0!important;right:0!important;bottom:0!important;left:0!important;width:auto!important;height:auto!important;' +
        'z-index:2147483647!important;background:var(--pis-boot-bg)!important;opacity:1!important;' +
        'transform:none!important;pointer-events:none!important;visibility:visible!important}';
    (document.head || root).appendChild(css);
    root.classList.add('pis-boot');

    var shown = false;
    function show() {
        if (shown) return;
        shown = true;
        root.classList.remove('pis-boot');
    }
    setTimeout(show, 8000);

    function ready() {
        // lay the page out now, so every font it uses starts loading before we wait for them
        void (document.body && document.body.offsetHeight);
        var waits = [];
        if (document.fonts && document.fonts.ready) waits.push(document.fonts.ready);
        var bottom = window.innerHeight;
        Array.prototype.forEach.call(document.images, function (img) {
            if (img.complete || !img.getAttribute('src') || img.loading === 'lazy') return;
            var box = img.getBoundingClientRect();
            if (!box.width || !box.height || box.bottom < 0 || box.top > bottom) return;
            waits.push(new Promise(function (done) {
                img.addEventListener('load', done, { once: true });
                img.addEventListener('error', done, { once: true });
            }));
        });
        Promise.race([
            Promise.all(waits),
            new Promise(function (done) { setTimeout(done, 1500); })
        ]).then(function () { requestAnimationFrame(show); });
    }
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', ready, { once: true });
    } else {
        ready();
    }
    window.PisPageReady = { show: show, done: function () { return shown; } };
})();
