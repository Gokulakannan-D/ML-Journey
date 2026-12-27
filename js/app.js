/* Wiring: start-up, drawing everything from one model, navigation, theme, search, voice. */
(function () {
  const J = window.J, U = J.u, D = J.data;
  const ui = J.ui = { sel: null, deck: 'git', card: 0, mode: 'flip', planView: 'chart', drafts: {} };
  J.caps = { sample: null, dictation: null };
  const app = J.app = {};
  let model = null, queued = false, previewCap = null;

  /* ---------- one model, drawn everywhere ---------- */
  function stateNow() {
    const st = J.store.state;
    if (!previewCap) return st;
    const caps = Object.assign({}, st.caps);
    caps[previewCap.id] = Object.assign({}, caps[previewCap.id] || {}, { days: previewCap.days });
    return Object.assign({}, st, { caps: caps });
  }
  /* each part is drawn on its own: if one fails, the rest of the page still shows */
  function part(name, fn) {
    try { fn(); } catch (e) { console.error('[' + name + ']', e); }
  }
  function render() {
    queued = false;
    model = J.compute(stateNow());
    part('sync', syncBadge);
    part('today', () => J.today.render(model));
    part('deck', () => J.deck.render(model));
    part('panel', () => J.panel.update(model));
    part('path', () => J.path.update(model, ui.sel));
    part('plan', () => J.plan.render(model));
    part('curve', () => J.curve.render(model));
    part('rhythm', () => J.rhythm.render(model));
    part('cards', () => J.cards.update(model));
    part('more', () => J.more.render(model));
    part('shelf', () => J.shelf.render(model));
  }
  function schedule() { if (!queued) { queued = true; setTimeout(render, 0); } }

  app.model = () => model;
  app.render = render;
  app.preview = function (p) { previewCap = p; schedule(); };
  /* remember what you were looking at, in case the page is updated while it is open */
  app.touch = function () {
    try {
      const hot = J.host && J.host.hot;
      if (hot && hot.snapshot) hot.snapshot(() => JSON.parse(JSON.stringify(ui)));
    } catch (e) { /* not available: fine */ }
  };

  app.openSkill = function (id, fromEl) {
    if (!model || !model.byId[id]) return;
    ui.sel = id;
    app.touch();
    render();
    if (window.matchMedia('(max-width: 979px)').matches) J.panel.open(fromEl || J.path.node(id));
    else J.path.reveal(id);
  };
  app.openDeck = function (id) {
    ui.deck = id; ui.card = 0;
    app.touch();
    J.panel.close();
    render();
    U.$('#cards').scrollIntoView({ behavior: U.reduced() ? 'auto' : 'smooth' });
  };
  app.skillDone = function (skill, m) {
    J.fx.sound('win');
    J.fx.party();
    const next = m.current;
    J.fx.toast(skill.short + ' is complete. ' + (next ? 'Next stop: ' + next.short + '.' : 'That was the last one.'), 'win');
  };

  /* ---------- header: saved / loading / view only ---------- */
  function syncBadge() {
    const m = J.store.meta, el = U.$('#sync'), note = U.$('#notice');
    let text = 'Saved', cls = 'ok', msg = '';
    if (m.mode === 'local') { text = m.fileAt ? 'As of ' + U.fmt(U.iso(new Date(m.fileAt)), 'short') : 'On this device'; cls = 'local'; }
    else if (m.mode === 'remote') {
      const own = J.store.canWrite();
      if (!own) { text = 'View only'; cls = 'view'; }
      else if (m.offline && m.pending > 0) { text = 'Saved here'; cls = 'busy'; msg = 'No internet. Your changes are kept on this device and are sent when you are back online.'; }
      else if (m.pending > 0) { text = 'Saving'; cls = 'busy'; }
      else if (m.error) { text = 'Not connected'; cls = 'bad'; msg = 'The shared copy cannot be reached right now. You are seeing the last copy this device saw.'; }
      else { text = 'Synced'; cls = 'ok'; }
      if (!own && m.error) { text = 'Offline copy'; cls = 'bad'; }
    }
    else if (m.error) { text = 'Not connected'; cls = 'bad'; msg = 'Saved progress cannot be reached right now. You can look around, but changes will not save.'; }
    else if (!m.ready) { text = m.slow ? 'Still loading' : 'Loading'; cls = 'busy'; if (m.slow) msg = 'Your saved progress is taking a while to load. What you see may be out of date.'; }
    else if (m.owner === false || m.refused) { text = 'View only'; cls = 'view'; msg = 'You are looking at this page. Only its owner can change it.'; }
    else if (m.pending > 0) { text = 'Saving'; cls = 'busy'; }
    if (el.dataset.text !== text) { el.dataset.text = text; el.textContent = text; el.title = text; el.className = 'sync ' + cls; }
    if (note.textContent !== msg) note.textContent = msg;
    note.hidden = !msg;
    document.body.classList.toggle('is-loading', m.mode === 'cloud' && !m.ready && !m.stale && !m.error);
    document.body.classList.toggle('read-only', !J.store.canWrite());
    /* a viewer of the shared copy sees the dashboard only: no check-in, log, tick or plan buttons */
    document.documentElement.classList.toggle('vo-view', (m.mode === 'remote' || (m.mode === 'cloud' && m.ready)) && !J.store.canWrite());
  }
  app.loading = () => document.body.classList.contains('is-loading');

  /* ---------- navigation: highlight the section on screen ---------- */
  function initNav() {
    const links = U.$$('[data-nav]'), pill = U.$('.nav-pill');
    function movePill() {
      const a = U.$('#nav a[aria-current]');
      if (!a) { pill.style.opacity = '0'; return; }
      pill.style.opacity = '1';
      pill.style.width = a.offsetWidth + 'px';
      pill.style.transform = 'translateX(' + a.offsetLeft + 'px)';
    }
    function setActive(id) {
      links.forEach(a => { if (a.dataset.nav === id) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current'); });
      movePill();
    }
    if ('IntersectionObserver' in window) {
      const io = new IntersectionObserver(function (entries) { entries.forEach(e => { if (e.isIntersecting) setActive(e.target.id); }); }, { rootMargin: '-38% 0px -56% 0px' });
      U.$$('main > section').forEach(s => io.observe(s));
    }
    setActive('today');
    window.addEventListener('resize', movePill);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(movePill);
  }

  /* ---------- theme, with a circle that opens from the button ---------- */
  function themeIcon() {
    const dark = document.documentElement.dataset.theme === 'dark', b = U.$('#btn-theme');
    b.textContent = '';
    b.append(U.icon(dark ? 'sun' : 'moon'));
    b.setAttribute('aria-label', dark ? 'Switch to light theme' : 'Switch to dark theme');
  }
  function setTheme(next, origin) {
    const apply = function () {
      document.documentElement.dataset.theme = next;
      try { localStorage.setItem('mlj:theme:v2', next); } catch (e) { /* fine */ }
      themeIcon();
      afterLook();
    };
    if (!document.startViewTransition || U.reduced() || !origin) { apply(); return; }
    const r = origin.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
    const end = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
    const vt = document.startViewTransition(apply);
    vt.ready.then(function () {
      document.documentElement.animate(
        { clipPath: ['circle(0px at ' + x + 'px ' + y + 'px)', 'circle(' + end + 'px at ' + x + 'px ' + y + 'px)'] },
        { duration: 560, easing: 'cubic-bezier(.2,.7,.2,1)', pseudoElement: '::view-transition-new(root)' });
    }).catch(function () { /* no transition: the theme still changed */ });
  }
  /* the 3D land reads its colours from the page, so it is told when they change */
  function afterLook() {
    if (J.path) J.path.refreshTheme();
    const meta = U.$('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', getComputedStyle(document.documentElement).getPropertyValue('--bg').trim() || '#07080a');
    if (J.deck && J.deck.syncSettings) J.deck.syncSettings();       // the look changes a moment after the press (inside a transition): the switches in Settings follow it
  }
  app.setTheme = function (next, origin) { if (next === 'light' || next === 'dark') setTheme(next, origin); };
  /* the accent colour: volt (the default), ion, pink or violet */
  app.setAccent = function (name) {
    const d = document.documentElement, ok = name === 'ion' || name === 'pink' || name === 'violet';
    const apply = function () {
      if (ok) d.setAttribute('data-accent', name); else d.removeAttribute('data-accent');
      try { if (ok) localStorage.setItem('mlj:accent', name); else localStorage.removeItem('mlj:accent'); } catch (e) { /* fine */ }
      afterLook();
    };
    if (!document.startViewTransition || U.reduced()) { apply(); return; }
    document.startViewTransition(apply).ready.then(function () {
      document.documentElement.animate({ opacity: [0, 1] }, { duration: 420, easing: 'ease', pseudoElement: '::view-transition-new(root)' });
    }).catch(function () {});
  };
  app.setSound = function (on) {
    J.fx.setSound(!!on);
    try { localStorage.setItem('mlj:sound', J.fx.soundOn() ? '1' : '0'); } catch (e) { /* fine */ }
    soundIcon();
    J.fx.sound('good');
  };
  function soundIcon() {
    const on = J.fx.soundOn(), b = U.$('#btn-sound');
    b.textContent = '';
    b.append(U.icon(on ? 'soundOn' : 'soundOff'));
    b.setAttribute('aria-pressed', String(on));
    b.setAttribute('aria-label', on ? 'Sound effects are on' : 'Sound effects are off');
  }
  function initTools() {
    themeIcon();
    U.$('#btn-theme').addEventListener('click', function (e) { setTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark', e.currentTarget); });
    let on = false;
    try { on = localStorage.getItem('mlj:sound') === '1'; } catch (e) { /* fine */ }
    J.fx.setSound(on);
    soundIcon();
    U.$('#btn-sound').addEventListener('click', function () {
      app.setSound(!J.fx.soundOn());
      J.fx.toast(J.fx.soundOn() ? 'Sound is on.' : 'Sound is off.');
    });
  }

  /* ---------- search: every skill, topic and action ---------- */
  const palette = (function () {
    let dlg, input, list, items = [], shown = [], active = 0;
    function all() {
      const out = [
        { kind: 'Go to', text: 'Today', run: () => go('today') }, { kind: 'Go to', text: 'The path', run: () => go('map') },
        { kind: 'Go to', text: 'The plan', run: () => go('plan') }, { kind: 'Go to', text: 'Rhythm and study log', run: () => go('rhythm') },
        { kind: 'Go to', text: 'Cards', run: () => go('cards') }, { kind: 'Go to', text: 'Badges, books, later skills, rules', run: () => go('more') },
        { kind: 'Do', text: 'Check in now', run: () => J.checkin.press() },
        { kind: 'Do', text: 'Log a study day', run: () => J.log.open(U.today()) },
        { kind: 'Do', text: 'Switch light and dark theme', run: () => U.$('#btn-theme').click() },
        { kind: 'Do', text: 'Turn sound on or off', run: () => U.$('#btn-sound').click() },
        { kind: 'Do', text: 'Start or stop the study session timer', run: () => J.deck.toggleTimer() },
        { kind: 'Do', text: 'Open settings: look, AI, your data', run: () => J.deck.openSettings() },
        { kind: 'Go to', text: 'Training curve', run: () => go('curve') }
      ];
      (J.aiui && typeof J.aiui.commands === 'function' ? J.aiui.commands() : []).forEach(c => { if (c && typeof c.text === 'string' && typeof c.run === 'function') out.push({ kind: 'AI', text: c.text, run: c.run }); });
      D.skills.forEach(function (s) {
        out.push({ kind: 'Step ' + U.pad2(s.n), text: s.name, run: () => app.openSkill(s.id) });
        s.topics.forEach(function (name, i) {
          const id = s.id + '-' + (i + 1);
          out.push({ kind: s.short, text: name, run: function () { app.openSkill(s.id); setTimeout(() => J.panel.flash(id), 380); } });
        });
      });
      D.decks.forEach(d => out.push({ kind: 'Cards', text: d.name + ' deck', run: () => app.openDeck(d.id) }));
      Object.keys(J.bookList || {}).forEach(function (id) { const b = J.bookList[id]; out.push({ kind: 'Book', text: b.title + ': ' + b.kicker.toLowerCase(), run: () => J.shelf.open(id) }); });
      return out;
    }
    function go(id) { U.$('#' + id).scrollIntoView({ block: id === 'curve' ? 'center' : 'start', behavior: U.reduced() ? 'auto' : 'smooth' }); }
    function filter() {
      const words = input.value.toLowerCase().split(/\s+/).filter(Boolean);
      shown = items.filter(it => { const hay = (it.kind + ' ' + it.text).toLowerCase(); return words.every(w => hay.includes(w)); });
      if (words.length) shown.sort((a, b) => Number(b.text.toLowerCase().startsWith(words[0])) - Number(a.text.toLowerCase().startsWith(words[0])));
      shown = shown.slice(0, 9);
      active = 0;
      draw();
    }
    function draw() {
      list.textContent = '';
      if (!shown.length) { list.append(U.h('li', { class: 'pal-empty', text: 'Nothing matches. Try a shorter word.' })); return; }
      shown.forEach(function (it, i) {
        list.append(U.h('li', { role: 'option', id: 'pal-' + i, class: 'pal-item', 'aria-selected': String(i === active), data: { i: i } }, U.h('span', { class: 'pal-kind', text: it.kind }), U.h('span', { class: 'pal-text', text: it.text })));
      });
      input.setAttribute('aria-activedescendant', 'pal-' + active);
      const el = U.$('#pal-' + active);
      if (el) el.scrollIntoView({ block: 'nearest' });
    }
    function run(i) {
      const it = shown[i];
      if (!it) return;
      dlg.close();
      setTimeout(it.run, 30);
    }
    function open() {
      if (dlg.open) return;
      items = all();
      input.value = '';
      filter();
      dlg.showModal();
      input.focus();
    }
    function init() {
      dlg = U.$('#dlg-palette'); input = U.$('#pal-q'); list = U.$('#pal-list');
      items = all();
      input.addEventListener('input', filter);
      input.addEventListener('keydown', function (e) {
        if (e.key === 'ArrowDown') { e.preventDefault(); active = Math.min(shown.length - 1, active + 1); draw(); }
        else if (e.key === 'ArrowUp') { e.preventDefault(); active = Math.max(0, active - 1); draw(); }
        else if (e.key === 'Enter') { e.preventDefault(); run(active); }
      });
      list.addEventListener('click', function (e) { const li = e.target.closest('.pal-item'); if (li) run(Number(li.dataset.i)); });
      dlg.addEventListener('click', function (e) { if (e.target === dlg) dlg.close(); });
      U.$('#btn-search').addEventListener('click', open);
      document.addEventListener('keydown', function (e) {
        if (document.documentElement.getAttribute('data-boot') === 'run') return;      // the loading screen is up: no window may open over it
        const typing = e.target.closest && e.target.closest('input, textarea, select, [contenteditable]');
        if ((e.ctrlKey || e.metaKey) && (e.key === 'k' || e.key === 'K')) { e.preventDefault(); open(); return; }
        if (typing || e.ctrlKey || e.metaKey || e.altKey || document.querySelector('dialog[open]')) return;
        /* single keys, only when nothing is being typed and no window is open */
        const k = e.key.toLowerCase();
        if (e.key === '/') { e.preventDefault(); open(); }
        else if (k === 'l') { e.preventDefault(); J.log.open(U.today()); }
        else if (k === 'c') { e.preventDefault(); J.checkin.press(); }
        else if (k === 's') { e.preventDefault(); J.deck.toggleTimer(); }
        else if (k === 'd') { e.preventDefault(); U.$('#btn-theme').click(); }
      });
    }
    return { init: init, open: open };
  })();

  /* ---------- voice: the host's dictation types into the chosen field ---------- */
  J.mic = (function () {
    let d = null, field = null, button = null, interim = null;
    function off() { document.body.classList.remove('has-mic'); d = null; J.cards.capsChanged(); }
    function init(ns) {
      d = ns;
      document.body.classList.add('has-mic');
      J.cards.capsChanged();
      d.onPartial(function (e) { if (interim) interim.textContent = e && e.text ? e.text : ''; });
      d.onFinal(function (e) {
        if (!field || !e || !e.text) return;
        field.value += field.value ? e.text : e.text.replace(/^\s+/, '');
        field.dispatchEvent(new Event('input', { bubbles: true }));
      });
      d.onState(function (e) {
        const live = e.state === 'starting' || e.state === 'listening';
        U.$$('.mic').forEach(b => b.setAttribute('aria-pressed', String(live && b === button)));
        if (e.state === 'idle') {
          if (interim) interim.textContent = '';
          if (e.reason === 'not_granted' || e.reason === 'unavailable') off();
        }
      });
    }
    /* must run straight from the click: nothing is awaited before start() */
    function toggle(btn, target, interimEl) {
      if (!d) return;
      if (d.active()) { d.stop().catch(function () {}); return; }
      field = target; button = btn; interim = interimEl;
      d.start().catch(function (err) {
        const code = err && err.code;
        if (code === 'not_granted' || code === 'unavailable') off();
        else if (code !== 'stopped' && code !== 'dismissed') J.fx.toast('The microphone did not start. Please type instead.', 'bad');
      });
    }
    return { init: init, toggle: toggle };
  })();

  function lightUp() {
    if (J.ai && typeof J.ai.on === 'function') J.ai.on(function () { J.cards.capsChanged(); });      // the cards show "Check my answer" once an AI helper is ready
    if (!J.host || !J.host.present) return;
    J.host.use('dictation').then(function (ns) { if (ns) { J.caps.dictation = ns; J.mic.init(ns); } });
  }

  /* ---------- start ----------
     The page starts in four steps. Behind the loading screen the browser may draw between them, so the loading screen
     keeps moving. After step 1 the page is whole and working, only without its 3D land. The two heavy steps (the land
     behind the top of the page, then the model view of the path) follow, one at a time. */
  function start(saved) {
    try { performance.mark('mlj:start'); } catch (e) { /* fine */ }
    if (saved && typeof saved === 'object') {
      ['sel', 'deck', 'mode', 'planView'].forEach(k => { if (typeof saved[k] === 'string') ui[k] = saved[k]; });
      if (Number.isFinite(saved.card)) ui.card = saved.card;
      if (saved.drafts && typeof saved.drafts === 'object') ui.drafts = saved.drafts;
    }
    const steps = [
      function () {
        part('icons', () => U.fillIcons(document));
        part('fx', () => J.fx.init());
        part('tools', initTools);
        part('nav', initNav);
        part('search', () => palette.init());
        part('today', () => J.today.init());
        part('panel', () => J.panel.init());
        part('log', () => J.log.init());
        part('cards', () => J.cards.init());
        part('deck', () => J.deck.init());
        part('curve', () => J.curve.init());
        part('path', () => J.path.init(function (id, el) {
          ui.sel = id;
          app.touch();
          render();
          J.fx.sound('soft');
          J.panel.open(el);
        }));
        J.store.on(schedule);
        J.store.init();
        render();
        app.touch();
        part('caps', lightUp);
        /* opened from an app shortcut (press and hold the app icon on a phone): ?do=log or ?do=session */
        part('shortcut', function () {
          const want = new URLSearchParams(location.search).get('do');
          if (!want) return;
          try { history.replaceState(null, '', location.pathname + location.hash); } catch (e) { /* fine */ }
          const go = want === 'log' ? function () { J.log.open(U.today()); }
            : want === 'session' ? function () { if (J.deck.timerOn()) J.deck.openFocus(); else J.deck.toggleTimer(); } : null;
          if (!go) return;
          /* once the loading screen has gone: a dialog opened before that would sit on top of it */
          if (document.documentElement.getAttribute('data-boot') === 'run') document.addEventListener('mlj:shown', function () { setTimeout(go, 350); }, { once: true });
          else setTimeout(go, 500);
        });
        part('ai', () => { if (J.aiui && typeof J.aiui.init === 'function') J.aiui.init(); });
        /* a new day, or coming back to the tab: redraw so dates stay true */
        setInterval(function () { if (model && model.today !== U.today()) render(); }, 60000);
        document.addEventListener('visibilitychange', function () { if (!document.hidden) render(); });
      },
      function () { part('land', () => J.path.mountHero()); },
      function () { part('stage', () => J.path.open()); },
      function () {
        /* the page has drawn itself: the loading screen may go (js/motion.js decides when) */
        app.started = true;
        try { performance.mark('mlj:started'); document.dispatchEvent(new Event('mlj:started')); } catch (e) { /* fine */ }
      }
    ];
    const run = function (fn) { try { fn(); } catch (e) { console.error(e); } };
    if (!(J.boot && J.boot.state() === 'run') || document.hidden) { steps.forEach(run); return; }      // nobody is watching a loading screen: all in one go
    let i = 0;
    (function next() { run(steps[i++]); if (i < steps.length) setTimeout(next, 0); })();
  }

  const hot = J.host && J.host.hot;
  const begin = function () { if (hot && hot.ready) hot.ready(start); else start((hot && hot.data) || {}); };
  /* Starting up keeps the browser busy for a moment (the 3D land is built here). So the loading screen is put on the
     screen first: the page starts once the browser says its first picture is out, or a moment later at the latest.
     From then on the loading screen moves by itself. */
  if (J.boot && J.boot.state() === 'run' && !document.hidden) {
    let begun = false, out = false, sees = false;
    const go = function () { if (!begun) { begun = true; begin(); } };
    try { out = performance.getEntriesByType('paint').length > 0; sees = PerformanceObserver.supportedEntryTypes.indexOf('paint') >= 0; } catch (e) { /* no paint timing in this browser */ }
    if (out) go();
    else {
      if (sees) { try { new PerformanceObserver(function (list, po) { po.disconnect(); go(); }).observe({ type: 'paint', buffered: true }); } catch (e) { sees = false; } }
      if (!sees && typeof requestAnimationFrame === 'function') requestAnimationFrame(function () { requestAnimationFrame(function () { setTimeout(go, 0); }); });
      setTimeout(go, 450);                                  // a page that is not being drawn never reports a picture
    }
  } else begin();
})();
