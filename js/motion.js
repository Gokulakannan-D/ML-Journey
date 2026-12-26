/* Motion: the start-up screen, blocks that rise in as they scroll into view, lights that follow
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

  /* ---------- reveal on scroll ---------- */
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
        el.style.setProperty('--rv', String(Math.min(i, 4)));
        els.push(el);
      });
    });
    let heard = false;
    const io = new IntersectionObserver(function (entries) {
      heard = true;
      entries.forEach(function (e) {
        /* show it when it is on screen, or when it is already above the screen */
        if (e.isIntersecting || e.boundingClientRect.bottom < 0) {
          e.target.classList.add('in');
          io.unobserve(e.target);
        }
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.06 });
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

  /* ---------- the start-up screen: once a day, about a second, any key or click skips it ---------- */
  function boot() {
    const el = U.$('#boot'), d = document.documentElement;
    if (!el) return;
    if (d.getAttribute('data-boot') !== 'run') { el.remove(); return; }
    try { localStorage.setItem('mlj:boot', new Date().toDateString()); } catch (e) { /* fine: it will show again next time */ }
    let left = false;
    const leave = function () {
      if (left) return;
      left = true;
      window.removeEventListener('keydown', leave);
      d.classList.add('boot-leaving');                 // the hero starts its entrance as the curtain lifts
      el.classList.add('out');
      if (J.path) J.path.intro();
      setTimeout(function () { d.setAttribute('data-boot', 'done'); d.classList.remove('boot-leaving'); el.remove(); }, 760);
    };
    el.addEventListener('pointerdown', leave);
    window.addEventListener('keydown', leave);
    setTimeout(leave, 1300);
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
  motionSwitch();
  spotlight();
  cursorGlow();
  tilt();
  reveal();
  arrivals();
  tickGlow();
  panelSwap();
  planSwap();
})();
