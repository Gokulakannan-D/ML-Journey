/* Motion: the loading screen's exit, blocks that rise in as they scroll into view, lights that follow
   the pointer, a heading that glows when you jump to it, a ticked topic that glows, and the skill
   panel and plan views sliding in when they change. Nothing here changes your progress.
   With Animations switched off (Settings), only the still lights stay. */
(function () {
  const J = window.J, U = J.u;
  if (J.motion) return;
  J.motion = true;

  /* restart a one-shot animation class on an element */
  function replay(el, cls) {
    if (!el) return;
    el.classList.remove(cls);
    void el.offsetWidth;
    el.classList.add(cls);
  }

  /* ---------- reveal on scroll ----------
     A block starts to come in a little before it reaches the screen. In a fast scroll it is simply there:
     nothing fades in late, so scrolling never shows empty space. */
  function reveal() {
    if (U.reduced() || !('IntersectionObserver' in window)) return;
    const groups = [
      'main > section:not(#today) .sec-head',
      '#map .legend, #map .map-col',
      '.forecast, #curve, #gantt, #g-legend',
      '.heat-box, .rhythm-side > *, .log',
      '.deck-side, .card-stage',
      '.more-block'
    ];
    const els = [];
    groups.forEach(function (sel) {
      U.$$(sel).forEach(function (el, i) {
        el.classList.add('rv');
        el.style.setProperty('--rv', String(Math.min(i, 3)));
        els.push(el);
      });
    });
    /* how fast the page is moving, in pixels a millisecond */
    let lastY = window.scrollY, lastT = performance.now(), speed = 0;
    window.addEventListener('scroll', function () {
      const now = performance.now(), y = window.scrollY, dt = now - lastT;
      if (dt > 0) speed = dt > 200 ? 0 : 0.5 * speed + 0.5 * Math.abs(y - lastY) / dt;
      lastY = y; lastT = now;
    }, { passive: true });
    let heard = false;
    const io = new IntersectionObserver(function (entries) {
      heard = true;
      const fast = speed > 1.5 && performance.now() - lastT < 180;
      entries.forEach(function (e) {
        /* show it when it comes near the screen, or when it is already above the screen */
        const above = e.boundingClientRect.bottom < 0;
        if (!e.isIntersecting && !above) return;
        if (fast || above) e.target.classList.add('rv-now');
        e.target.classList.add('in');
        io.unobserve(e.target);
      });
    }, { rootMargin: '0px 0px 12% 0px', threshold: 0 });
    els.forEach(el => io.observe(el));
    /* safety: if the observer never answers, show everything */
    setTimeout(function () { if (!heard) els.forEach(el => el.classList.add('in')); }, 1500);
  }

  /* ---------- jump to a section: its heading glows once you arrive ---------- */
  function arrivals() {
    document.addEventListener('click', function (e) {
      const a = e.target.closest && e.target.closest('a[href^="#"]');
      if (!a) return;
      const sec = document.getElementById(a.getAttribute('href').slice(1));
      if (!sec || sec.tagName !== 'SECTION') return;
      const h = sec.querySelector('h1, h2');
      if (!h) return;
      let done = false;
      const fire = function () { if (done) return; done = true; window.removeEventListener('scrollend', fire); replay(h, 'arrive'); };
      if ('onscrollend' in window) window.addEventListener('scrollend', fire);
      setTimeout(fire, U.reduced() ? 50 : 1100);
    });
  }

  /* ---------- a ticked topic and its map node glow ---------- */
  function tickGlow() {
    const panel = U.$('#panel');
    if (!panel) return;
    panel.addEventListener('change', function (e) {
      const t = e.target;
      if (!t.matches || !t.matches('.topic input') || !t.checked) return;
      replay(t.closest('li'), 'tick-glow');
      const id = t.dataset.topic || '', skill = id.slice(0, id.lastIndexOf('-'));
      replay(document.getElementById('node-' + skill), 'node-glow');
      replay(document.getElementById('chip-' + skill), 'node-glow');
      if (J.path) J.path.pulse(skill);
    });
  }

  /* ---------- the panel's content slides in when a new skill is shown ---------- */
  function panelSwap() {
    const body = U.$('#panel-body');
    if (!body || !('MutationObserver' in window)) return;
    new MutationObserver(function () { if (body.firstChild) replay(body, 'p-swap'); }).observe(body, { childList: true });
  }

  /* ---------- plan: the view that appears fades in ---------- */
  function planSwap() {
    if (!('MutationObserver' in window)) return;
    const mo = new MutationObserver(function (records) {
      records.forEach(function (r) {
        /* only when it was hidden and is now shown */
        if (r.oldValue !== null && !r.target.hidden) replay(r.target, 'view-in');
      });
    });
    ['#gantt', '#plan-table', '#g-legend', '#curve'].forEach(function (sel) {
      const el = U.$(sel);
      if (el) mo.observe(el, { attributes: true, attributeFilter: ['hidden'], attributeOldValue: true });
    });
  }

  /* ---------- the Animations switch in More ---------- */
  function motionSwitch() {
    const seg = U.$('#motion-seg');
    if (!seg) return;
    function show() {
      const on = !U.reduced();
      U.$$('#motion-seg button').forEach(b => b.setAttribute('aria-pressed', String((b.dataset.setMotion === 'on') === on)));
    }
    seg.addEventListener('click', function (e) {
      const b = e.target.closest('button[data-set-motion]');
      if (!b) return;
      const v = b.dataset.setMotion === 'off' ? 'off' : 'on';
      if (v === (U.reduced() ? 'off' : 'on')) return;
      document.documentElement.setAttribute('data-motion', v);
      try { localStorage.setItem('mlj:motion', v); } catch (err) { /* fine: it just will not be remembered */ }
      if (v === 'off') U.$$('.rv').forEach(el => el.classList.add('in'));
      if (J.path) J.path.setMotion(v === 'on');
      show();
      if (J.fx && J.fx.toast) J.fx.toast(v === 'on' ? 'Animations on.' : 'Animations off.');
    });
    show();
  }

  /* ---------- the loading screen goes when the page is ready to be used ----------
     Ready means: the page has drawn itself, your progress is in, the fonts are in, and the browser has caught its
     breath, so the entrance that follows runs smoothly. Every wait has a limit: nothing can keep the screen up. */
  function boot() {
    const B = J.boot, d = document.documentElement, el = U.$('#boot');
    const entrance = function () { if (J.path) J.path.intro(); if (J.fx && J.fx.flush) J.fx.flush(); };
    if (!B || d.getAttribute('data-boot') !== 'run') {          // no loading screen on this visit: the page shows as it is
      const top = U.$('#today');
      if (el) el.remove();
      if (top) top.classList.remove('boot-wait');
      d.setAttribute('data-boot', 'done');
      entrance();
      return;
    }
    document.addEventListener('mlj:reveal', entrance, { once: true });
    const cap = (p, ms) => Promise.race([Promise.resolve(p).catch(function () {}), new Promise(r => setTimeout(r, ms))]);
    /* three frames in a row that came on time */
    const calm = () => new Promise(function (done) {
      let last = 0, good = 0;
      const step = function (now) {
        if (document.hidden) { done(); return; }
        good = last && now - last < 30 ? good + 1 : 0;
        last = now;
        if (good >= 3) done(); else requestAnimationFrame(step);
      };
      if (document.hidden) done(); else requestAnimationFrame(step);
    });
    const started = J.app && J.app.started ? Promise.resolve() : new Promise(r => document.addEventListener('mlj:started', r, { once: true }));
    started.then(function () {
      const fonts = cap(Promise.resolve(B.fonts).then(function () {
        if (!document.fonts || !document.fonts.load) return null;
        return Promise.all(['Archivo', 'JetBrains Mono', 'Doto'].map(f => document.fonts.load('16px "' + f + '"')));
      }), 1400);
      const data = cap(J.store && J.store.settled, 2500);
      const least = new Promise(r => setTimeout(r, Math.max(0, 700 - (Date.now() - B.t0))));      // long enough for the mark to land
      const land = cap(J.path && J.path.ready ? J.path.ready() : null, 3500);                     // the 3D land has drawn its first picture
      return Promise.all([fonts, data, least, land]);
    }).then(function () { return cap(calm(), 1500); }).then(function () { B.leave(); }, function () { B.leave(); });
  }

  /* ---------- a light that follows the pointer inside a card ---------- */
  function spotlight() {
    if (!window.matchMedia('(hover: hover)').matches) return;
    document.addEventListener('pointermove', function (e) {
      const el = e.target.closest && e.target.closest('.spot');
      if (!el) return;
      const r = el.getBoundingClientRect();
      el.style.setProperty('--mx', Math.round(e.clientX - r.left) + 'px');
      el.style.setProperty('--my', Math.round(e.clientY - r.top) + 'px');
    }, { passive: true });
  }

  /* ---------- a soft light under the pointer on the page background ---------- */
  function cursorGlow() {
    const g = U.$('#cursor-glow');
    if (!g || !window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    let x = 0, y = 0, tx = 0, ty = 0, raf = 0, seen = false;
    const step = function () {
      x += (tx - x) * 0.14; y += (ty - y) * 0.14;
      g.style.transform = 'translate3d(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px,0)';
      raf = Math.abs(tx - x) + Math.abs(ty - y) > 0.5 ? requestAnimationFrame(step) : 0;
    };
    window.addEventListener('pointermove', function (e) {
      if (U.reduced() || e.pointerType === 'touch') return;
      tx = e.clientX; ty = e.clientY;
      if (!seen) { seen = true; x = tx; y = ty; }
      g.classList.add('on');
      if (!raf) raf = requestAnimationFrame(step);
    }, { passive: true });
    document.documentElement.addEventListener('mouseleave', function () { g.classList.remove('on'); });
  }

  /* ---------- tilt: an element with data-tilt leans a few degrees toward the pointer ---------- */
  function tilt() {
    if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    U.$$('[data-tilt]').forEach(function (el) {
      const max = Number(el.dataset.tilt) || 4, area = el.closest('[data-tilt-area]') || el;
      el.classList.add('tilt');
      area.addEventListener('pointermove', function (e) {
        const typing = document.activeElement && el.contains(document.activeElement) && /^(TEXTAREA|INPUT|SELECT)$/.test(document.activeElement.tagName);
        if (U.reduced() || typing) { el.style.removeProperty('--rx'); el.style.removeProperty('--ry'); return; }
        const r = el.getBoundingClientRect();
        const dx = U.clamp((e.clientX - r.left) / r.width - 0.5, -0.5, 0.5), dy = U.clamp((e.clientY - r.top) / r.height - 0.5, -0.5, 0.5);
        el.classList.add('is-tilting');
        el.style.setProperty('--ry', (dx * 2 * max).toFixed(2) + 'deg');
        el.style.setProperty('--rx', (-dy * 2 * max).toFixed(2) + 'deg');
      }, { passive: true });
      area.addEventListener('pointerleave', function () { el.classList.remove('is-tilting'); el.style.removeProperty('--rx'); el.style.removeProperty('--ry'); });
    });
  }

  boot();
  /* the rest works on what the page has built, so it waits until the page has started (js/app.js) */
  const init = function () { motionSwitch(); spotlight(); cursorGlow(); tilt(); reveal(); arrivals(); tickGlow(); panelSwap(); planSwap(); };
  if (J.app && J.app.started) init(); else document.addEventListener('mlj:started', init, { once: true });
})();
