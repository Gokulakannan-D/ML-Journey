/* Runs first, before the first picture.
   1. The saved look, so the page never flashes the wrong theme.
   2. The fonts: they come in beside the page and never hold up its first picture.
   3. The loading screen (the #boot block, styled in css/motion.css). It is up from the first picture until the
      page says it is ready: js/motion.js calls J.boot.leave(). It counts the page's files as they arrive, says so
      when a part does not load, and can never keep the page locked. */
(function () {
  var d = document.documentElement, t = null, a = null, m = null;
  try { t = localStorage.getItem('mlj:theme:v2'); a = localStorage.getItem('mlj:accent'); m = localStorage.getItem('mlj:motion'); }
  catch (e) { /* storage is off: the defaults apply */ }
  d.setAttribute('data-theme', t === 'light' ? 'light' : 'dark');
  if (a === 'ion' || a === 'pink' || a === 'violet') d.setAttribute('data-accent', a);
  d.setAttribute('data-motion', m === 'off' ? 'off' : 'on');
  d.setAttribute('data-boot', 'run');
  /* a device that could not keep up on a visit in the last week starts with plain glass (js/stage.js sets this) */
  try { if (Date.now() - Number(localStorage.getItem('mlj:lite') || 0) < 6048e5) d.classList.add('lite'); } catch (e) { /* fine */ }

  /* the fonts: asked for at once (the page head names them), added here so that nothing waits for them */
  var hint = document.getElementById('font-css'), sheet = null;
  if (hint && hint.href) {
    sheet = document.createElement('link');
    sheet.rel = 'stylesheet';
    sheet.href = hint.href;
    document.head.appendChild(sheet);
  }
  var fonts = new Promise(function (ok) {
    if (!sheet) { ok(); return; }
    sheet.addEventListener('load', function () { ok(); });
    sheet.addEventListener('error', function () { ok(); });
  });

  var J = window.J = window.J || {}, t0 = Date.now(), state = 'run', timers = [], watch = null, best = 0, late = false;
  var el = function (id) { return document.getElementById(id); };
  function say(text) { var n = el('boot-say'); if (n && n.textContent !== text) n.textContent = text; }
  function fill(k) { var n = el('boot-fill'); best = Math.max(best, k); if (n) n.style.transform = 'scaleX(' + best.toFixed(3) + ')'; }
  function later(fn, ms) { timers.push(setTimeout(fn, ms)); }
  function tell(name) { try { performance.mark(name); document.dispatchEvent(new Event(name)); } catch (e) { /* nothing is waiting for it */ } }

  /* how many of the page's own files have arrived */
  function count() {
    if (state !== 'run') return;
    var list = document.querySelectorAll('script[src], link[rel="stylesheet"]'), all = Math.max(list.length, 24), got = 0, i, url, n = el('boot-n');
    for (i = 0; i < list.length; i++) { url = list[i].src || list[i].href; if (url && performance.getEntriesByName(url).length) got++; }
    if (n) n.textContent = got + ' / ' + all;
    fill(0.05 + 0.8 * got / all);
    if (got >= all && !late) say('Starting up');
  }
  try { watch = new PerformanceObserver(count); watch.observe({ type: 'resource', buffered: true }); }
  catch (e) { watch = null; }

  /* a part of the page is missing, or it all takes very long: say so and offer a way on */
  function trouble(text) {
    if (state !== 'run') return;
    late = true;
    say(text);
    var help = el('boot-help'), again = el('boot-again'), open = el('boot-open');
    if (!help || !help.hidden) return;
    help.hidden = false;
    if (again) again.addEventListener('click', function () { location.reload(); });
    if (open) open.addEventListener('click', function () { leave(true); });
  }

  /* The page is ready. The mark finishes its run, the screen clears, and the page makes its entrance.
     plain: no farewell (animations are off, or nobody is looking at the page). */
  function leave(plain) {
    if (state !== 'run') return;
    state = 'leaving';
    timers.forEach(function (id) { clearTimeout(id); });
    if (watch) { try { watch.disconnect(); } catch (e) { /* fine */ } }
    var box = el('boot'), n = el('boot-n');
    var show = function () {
      var top = el('today');
      if (top) top.classList.remove('boot-wait');           // the top of the page starts its entrance (css/motion.css)
      d.classList.add('boot-leaving');
      tell('mlj:reveal');
    };
    var done = function () {
      state = 'done';
      d.setAttribute('data-boot', 'done');
      d.classList.remove('boot-leaving');
      if (box) box.remove();
      tell('mlj:shown');
    };
    if (plain === true || !box || document.hidden || d.getAttribute('data-motion') === 'off') { show(); done(); return; }
    say('Ready');
    if (n) n.textContent = '';
    fill(1);
    box.classList.add('out');
    setTimeout(show, 170);
    setTimeout(done, 900);
  }

  window.addEventListener('error', function (e) {
    var s = e.target;
    if (s && s.tagName === 'SCRIPT' && s.src) trouble('A part did not load');
  }, true);
  later(function () { if (!late) say('Still loading'); }, 9000);
  later(function () { trouble('This is taking long'); }, 25000);
  /* everything has arrived and still nothing let the screen go: go anyway */
  window.addEventListener('load', function () { later(function () { leave(); }, 7000); });

  J.boot = { t0: t0, fonts: fonts, say: say, leave: leave, state: function () { return state; } };
})();
