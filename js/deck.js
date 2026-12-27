/* The flight deck: the live numbers under the hero, the study-session timer, and Settings
   (look, AI helper, your data). */
(function () {
  const J = window.J, U = J.u, D = J.data;
  const deck = J.deck = {};
  const fail = err => J.fx.toast(J.saveError(err), 'bad');
  const inHost = !!(J.host && J.host.present);      // true inside the hosted page, false on a plain website
  const one = v => (Math.round(v * 10) / 10).toFixed(1);
  const hours = mins => one(mins / 60) + ' h';
  let lastModel = null;

  /* ============================== flight data ============================== */
  deck.render = function (m) {
    lastModel = m;
    J.fx.count(U.$('#tm-left'), Math.max(0, m.daysLeft));
    U.$('#tm-left-sub').textContent = 'to ' + U.fmt(D.target, 'short') + ' ' + D.target.slice(0, 4);

    J.fx.count(U.$('#tm-pct'), m.pct * 100);
    U.$('#tm-pct-sub').textContent = m.done + ' of ' + m.total + ' topics';
    U.$('#tm-meter i').style.width = (m.pct * 100).toFixed(1) + '%';
    U.$('#tm-meter').setAttribute('aria-label', Math.round(m.pct * 100) + ' percent of all topics done');

    J.fx.count(U.$('#tm-pace'), m.allDone ? 0 : m.perWeek, { fmt: one });
    U.$('#tm-pace-sub').textContent = m.allDone ? 'nothing left to do' : 'last 2 weeks: ' + one(m.paceNow) + ' a week';

    const b = m.buffer, etaSub = U.$('#tm-eta-sub');
    U.$('#tm-eta').textContent = m.allDone ? 'Done' : U.fmt(m.finish, 'short');
    etaSub.textContent = m.allDone ? 'every skill is finished'
      : m.forecast.label + ' · ' + (b > 0 ? U.plural(b, 'day') + ' early' : b === 0 ? 'right on the target' : U.plural(-b, 'day') + ' late');
    etaSub.className = 'tm-sub ' + m.forecast.level;

    J.fx.count(U.$('#tm-streak'), m.streak.current);
    U.$('#tm-streak-u').textContent = m.streak.current === 1 ? 'day' : 'days';
    U.$('#tm-streak-sub').textContent = 'best ' + m.streak.best + (m.logged ? ' · today logged' : m.streak.current ? ' · log today' : '');

    sessionSub(m);
  };

  /* ============================== the session timer ============================== */
  const KEY = 'mlj:session';
  let startAt = 0, tick = 0, lock = null;

  function readStart() {
    try {
      const v = JSON.parse(localStorage.getItem(KEY) || 'null'), t = v && Number(v.start), age = Date.now() - t;
      return Number.isFinite(t) && t > 0 && age >= 0 && age < 12 * 3600e3 ? t : 0;      // a timer left running overnight is dropped
    } catch (e) { return 0; }
  }
  function saveStart(t) {
    try { if (t) localStorage.setItem(KEY, JSON.stringify({ start: t })); else localStorage.removeItem(KEY); } catch (e) { /* fine: it just will not survive a reload */ }
  }
  function clock(ms) {
    const s = Math.max(0, Math.floor(ms / 1000)), h = Math.floor(s / 3600);
    return (h ? h + ':' : '') + U.pad2(Math.floor(s % 3600 / 60)) + ':' + U.pad2(s % 60);
  }
  /* the dot-matrix font draws a poor colon, so the two dots are drawn in CSS between the digit groups */
  function setClock(el, text) {
    if (!el || el.dataset.t === text) return;
    el.dataset.t = text;
    el.textContent = '';
    text.split(':').forEach(function (part, i) {
      if (i) el.append(U.h('i', { class: 'sep', 'aria-hidden': 'true' }));
      el.append(part);
    });
    el.setAttribute('aria-label', text);
  }
  /* ---------- alerts: a short buzz, and (only where you switched it on) a notice when you are on another screen ---------- */
  const ALERT_KEY = 'mlj:alerts';
  const canNotify = () => !inHost && typeof Notification === 'function' && window.isSecureContext !== false;
  function alertsOn() {
    try { return canNotify() && Notification.permission === 'granted' && localStorage.getItem(ALERT_KEY) === 'on'; } catch (e) { return false; }
  }
  function buzz(pattern) { try { if (navigator.vibrate) navigator.vibrate(pattern); } catch (e) { /* no motor here: fine */ } }
  function notice(title, body) {
    if (!alertsOn() || !document.hidden) return;                 // you are looking at the page: the screen already says it
    const opts = { body: body, tag: 'ml-journey-session', icon: 'icons/icon-192.png', badge: 'icons/icon-192.png' };
    const plain = function () { try { return new Notification(title, opts); } catch (e) { return null; } };
    try {
      const sw = navigator.serviceWorker;
      if (!sw || !sw.getRegistration) { plain(); return; }
      sw.getRegistration().then(function (reg) { if (reg && reg.showNotification) return reg.showNotification(title, opts); plain(); }).catch(plain);
    } catch (e) { plain(); }
  }
  function askNotify() {
    return new Promise(function (done) {
      try { const p = Notification.requestPermission(done); if (p && p.then) p.then(done, function () { done('denied'); }); } catch (e) { done('denied'); }
    });
  }
  /* keep the screen awake while a session runs (where the browser allows it) */
  function wake(on) {
    try {
      if (on && navigator.wakeLock && !lock) {
        navigator.wakeLock.request('screen').then(function (l) { lock = l; l.addEventListener('release', function () { lock = null; }); }, function () {});
      } else if (!on && lock) { lock.release().catch(function () {}); lock = null; }
    } catch (e) { /* not allowed here: fine */ }
  }
  function paintTimer() {
    const live = !!startAt, text = live ? clock(Date.now() - startAt) : '00:00', btn = U.$('#btn-session');
    setClock(U.$('#tm-session'), text);
    U.$('#rec-time').textContent = text;
    paintFocus(live ? Date.now() - startAt : 0, text);
    U.$('#tm-session-cell').classList.toggle('is-live', live);
    U.$('#rec-chip').hidden = !live;
    btn.textContent = live ? 'Stop' : 'Start';
    btn.setAttribute('aria-label', live ? 'Stop the study session' : 'Start a study session');
  }
  function sessionSub(m) {
    U.$('#tm-session-sub').textContent = startAt ? 'running'
      : m.minsToday ? 'today ' + J.fmtMins(m.minsToday) + (m.minsTotal > m.minsToday ? ' · all ' + hours(m.minsTotal) : '')
      : m.minsTotal ? 'all time ' + hours(m.minsTotal)
      : 'time your morning';
  }
  function run() {
    clearInterval(tick);
    tick = setInterval(paintTimer, 1000);
    wake(true);
    paintTimer();
    if (lastModel) sessionSub(lastModel);
  }
  function startTimer() {
    startAt = Date.now();
    saveStart(startAt);
    breakRung = 0;
    if (J.checkin) J.checkin.mark(true);                   // starting a session also checks you in (once a day)
    run();
    J.fx.sound('good');
    openFocus();
  }
  function stopTimer() {
    const began = startAt, mins = Math.round((Date.now() - began) / 60000);
    startAt = 0;
    saveStart(0);
    clearInterval(tick);
    wake(false);
    closeFocus();
    paintTimer();
    if (lastModel) sessionSub(lastModel);
    if (mins < 1) { J.fx.toast('Less than a minute, so nothing was saved.'); return; }
    const day = U.iso(new Date(began));                    // a session belongs to the day it started
    if (!J.store.canWrite()) { J.fx.toast('That was ' + J.fmtMins(mins) + '. View only, so it is not saved.'); return; }
    const prev = Math.round(Number((J.store.state.days[day] || {}).mins)) || 0;
    J.store.saveDay(day, { mins: Math.min(900, prev + mins) }).catch(fail);
    J.fx.sound('win');
    buzz(70);
    J.fx.toast('Session saved: ' + J.fmtMins(mins) + '.', 'win');
    if (J.path) J.path.pulse();
    if ((J.store.state.days[day] || {}).studied !== true && day === U.today()) setTimeout(function () { J.log.open(day); }, 600);
  }
  /* ---------- the focus screen: a big clock, the one task, nothing else ---------- */
  let focusDlg = null, breakRung = 0;
  function openFocus() {
    if (!focusDlg || focusDlg.open || !startAt) return;
    U.$('#fs-task').textContent = U.$('#ticket-task').textContent || 'Study';
    U.$('#fs-meta').textContent = U.$('#ticket-meta').textContent || '';
    paintTimer();
    try { focusDlg.showModal(); } catch (e) { /* another dialog is open: the timer still runs */ }
  }
  function closeFocus() { if (focusDlg && focusDlg.open) focusDlg.close(); }
  function paintFocus(ms, text) {
    if (!focusDlg) return;
    const sec = ms / 1000, mins = Math.floor(sec / 60), inHour = mins % 60;
    setClock(U.$('#fs-time'), text);
    U.$('#fs-arc').setAttribute('stroke-dasharray', (sec / 60 % 60).toFixed(2) + ' 60');
    U.$('#fs-hand').style.transform = 'rotate(' + (sec * 6).toFixed(1) + 'deg)';         // once round the ring every minute
    U.$('#fs-sub').textContent = !startAt ? '' : mins < 1 ? 'just started' : mins < 60 ? U.plural(mins, 'minute') + ' in' : Math.floor(mins / 60) + ' h ' + inHour + ' min in';
    /* a break reminder from minute 50 to 60 of every hour, with one soft sound when it appears */
    const due = !!startAt && inHour >= 50, mark = Math.floor(mins / 60) + 1;
    U.$('#fs-break').hidden = !due;
    if (due && breakRung !== mark) {
      breakRung = mark;
      J.fx.sound('soft');
      buzz([160, 90, 160]);
      notice('Fifty minutes done', 'Take a short break without a screen.');
    }
  }
  function buildFocus() {
    focusDlg = U.$('#dlg-focus');
    if (!focusDlg) return;
    const ticks = U.$('#fs-ticks');
    for (let i = 0; i < 60; i++) {
      const a = i / 60 * Math.PI * 2, big = i % 5 === 0, r1 = big ? 148 : 151, r2 = 156;
      ticks.append(U.s('line', { class: big ? 'big' : null, x1: (160 + Math.sin(a) * r1).toFixed(1), y1: (160 - Math.cos(a) * r1).toFixed(1), x2: (160 + Math.sin(a) * r2).toFixed(1), y2: (160 - Math.cos(a) * r2).toFixed(1) }));
    }
    D.focus.forEach(function (r) { U.$('#fs-rules').append(U.h('li', null, U.h('span', { class: 'led on', 'aria-hidden': 'true' }), r.name)); });
    U.$('#fs-hide').addEventListener('click', closeFocus);
    U.$('#fs-stop').addEventListener('click', function () { if (startAt) stopTimer(); else closeFocus(); });
  }
  deck.openFocus = openFocus;
  deck.toggleTimer = function () { if (startAt) stopTimer(); else startTimer(); };
  deck.timerOn = () => !!startAt;

  /* ============================== settings ============================== */
  let dlg = null, pending = null;
  function press(sel, attr, value) { U.$$(sel + ' button').forEach(b => b.setAttribute('aria-pressed', String(b.getAttribute(attr) === value))); }
  function paintSettings() {
    const d = document.documentElement;
    press('#theme-seg', 'data-set-theme', d.dataset.theme === 'light' ? 'light' : 'dark');
    press('#accent-row', 'data-accent-set', d.dataset.accent || 'volt');
    press('#sound-seg', 'data-set-sound', J.fx.soundOn() ? 'on' : 'off');
    U.$('#alerts-row').hidden = !canNotify();
    if (canNotify()) {
      press('#alerts-seg', 'data-set-alerts', alertsOn() ? 'on' : 'off');
      U.$('#alerts-note').textContent = Notification.permission === 'denied'
        ? 'Notices are blocked for this site. Allow them in the browser settings first.'
        : 'A notice when 50 minutes of a session are done and you are on another screen.';
    }
    const can = !!(J.path && J.path.glCan());
    U.$('#gl-row').hidden = !can;
    if (can) press('#gl-seg', 'data-set-gl', J.path.glOn() ? 'on' : 'off');
    const canTilt = !!(J.path && J.path.tiltCan());
    U.$('#tilt-row').hidden = !canTilt;
    if (canTilt) {
      const ts = J.path.tiltState();
      press('#tilt-seg', 'data-set-tilt', ts === 'off' || ts === 'blocked' ? 'off' : 'on');
      U.$('#tilt-note').textContent = ts === 'blocked' ? 'Motion access is blocked for this site. Allow it in the browser settings, then switch this on again.'
        : ts === 'quiet' ? 'No tilt data reaches the page here. It works in the installed app and in a normal browser tab.'
        : 'Tilt the phone and the land behind the words moves a little.';
    }
    paintSync();
    U.$('#data-where').textContent = J.store.meta.mode === 'remote'
      ? 'Your progress lives in one shared copy online, so the phone and the laptop show the same. You can still copy it out as a backup.'
      : J.store.meta.mode === 'local' && J.store.meta.fileAt
      ? 'This device follows the shared progress file from ' + U.fmt(U.iso(new Date(J.store.meta.fileAt)), 'short') + '. What you change here after that date stays on this device. Save a new file to share it.'
      : J.store.meta.mode === 'local'
      ? 'Your progress is saved in this browser only. Copy it out to keep a backup, or to move it to another device.'
      : 'Your progress is saved in your account and follows you to any device where you sign in. You can still copy it out as a backup.';
  }
  /* ---------- owner sign-in for the shared website copy (js/sync.js) ---------- */
  function paintSync() {
    const S = J.sync, on = !!(S && S.on && J.store.meta.mode === 'remote');
    U.$('#sy-group').hidden = !on;
    if (!on) return;
    const u = S.user();
    U.$('#sy-form').hidden = !!u;
    U.$('#sy-on').hidden = !u;
    if (u) {
      U.$('#sy-who').textContent = J.store.meta.refused ? 'Signed in, but this account may not change the shared copy.' : 'Signed in as the owner. Changes go to the shared copy.';
      U.$('#sy-up').hidden = !J.store.oldLocal() || J.store.meta.refused;
    } else U.$('#sy-up-confirm').hidden = true;
  }
  function initSync() {
    if (!J.sync || !J.sync.on) return;
    const form = U.$('#sy-form'), err = U.$('#sy-error'), btn = U.$('#sy-in');
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      const email = U.$('#sy-email').value, pass = U.$('#sy-pass');
      if (!email.trim() || !pass.value) { err.textContent = 'Type your email and password.'; err.hidden = false; return; }
      err.hidden = true;
      btn.disabled = true;
      btn.textContent = 'Signing in…';
      J.sync.signIn(email, pass.value).then(function () {
        pass.value = '';
        J.fx.toast('Signed in. Your changes now go to the shared copy.', 'win');
        J.fx.sound('good');
        J.store.refresh();
        paintSync();
      }, function (x) { err.textContent = (x && x.say) || 'Sign-in did not work.'; err.hidden = false; })
        .finally(function () { btn.disabled = false; btn.textContent = 'Sign in'; });
    });
    U.$('#sy-out').addEventListener('click', function () { J.sync.signOut(); J.fx.toast('Signed out. This device can only look now.'); paintSync(); });
    U.$('#sy-up').addEventListener('click', function () {
      const r = J.store.readBackup(J.store.oldLocal() || '');
      if (!r.ok) { J.fx.toast(r.why, 'bad'); return; }
      U.$('#sy-up-text').textContent = 'Send ' + U.plural(r.counts.ticks, 'ticked topic') + ', ' + U.plural(r.counts.days, 'day') + ', ' + U.plural(r.counts.cards, 'card') + ' and ' + U.plural(r.counts.caps, 'plan change') + ' from this device? The same items in the shared copy are replaced; the rest stays.';
      U.$('#sy-up-confirm').hidden = false;
    });
    U.$('#sy-up-no').addEventListener('click', function () { U.$('#sy-up-confirm').hidden = true; });
    U.$('#sy-up-yes').addEventListener('click', function () {
      const r = J.store.readBackup(J.store.oldLocal() || '');
      U.$('#sy-up-confirm').hidden = true;
      if (!r.ok) return;
      J.store.loadBackup(r.docs).then(function (res) {
        if (res.failed) J.fx.toast(res.failed + ' of ' + res.total + ' items were not sent.', 'bad');
        else { J.fx.toast('Sent ' + U.plural(res.total, 'item') + ' to the shared copy.', 'win'); try { localStorage.setItem('mlj:local:sent', new Date().toISOString()); } catch (e) { /* fine */ } }
      });
    });
    J.sync.onChange(paintSync);
    J.store.on(function (what) { if (what === 'meta' && dlg && dlg.open) paintSync(); });
  }
  function paintAI() {
    const host = U.$('#ai-settings');
    if (J.aiui && typeof J.aiui.settings === 'function') { try { J.aiui.settings(host); } catch (e) { console.error(e); } }
  }
  /* the theme and the accent change inside a page transition, a moment after the press: the page calls this when they have changed */
  deck.syncSettings = function () { if (dlg && dlg.open) paintSettings(); };
  deck.openSettings = function () {
    if (!dlg) return;
    paintSettings();
    paintAI();
    resetImport();
    if (!dlg.open) dlg.showModal();
  };

  /* ---- your data: copy out, bring in ---- */
  function resetImport() {
    pending = null;
    U.$('#data-import-box').hidden = true;
    U.$('#data-confirm').hidden = true;
    U.$('#data-error').hidden = true;
    U.$('#data-text').value = '';
  }
  function showBox(text) {
    const box = U.$('#data-text');
    U.$('#data-import-box').hidden = false;
    if (typeof text === 'string') box.value = text;
    box.focus();
    if (typeof text === 'string') box.select();
  }
  function copyData() {
    const text = JSON.stringify(J.store.exportAll());
    const ok = function () { J.fx.toast('Copied. Paste it somewhere safe, or into this page on another device.'); };
    const byHand = function () { showBox(text); J.fx.toast('Copy the text in the box.'); };
    try { navigator.clipboard.writeText(text).then(ok, byHand); } catch (e) { byHand(); }
  }
  function downloadData() {
    try {
      const url = URL.createObjectURL(new Blob([JSON.stringify(J.store.exportAll(), null, 2)], { type: 'application/json' }));
      const a = U.h('a', { href: url, download: 'progress.json' });      // the name the website looks for in its data folder
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
    } catch (e) { copyData(); }
  }
  function checkImport() {
    const err = U.$('#data-error'), confirmBox = U.$('#data-confirm');
    err.hidden = true;
    confirmBox.hidden = true;
    pending = null;
    if (!J.store.canWrite()) { err.textContent = 'View only: data cannot be loaded here.'; err.hidden = false; return; }
    const res = J.store.readBackup(U.$('#data-text').value);
    if (!res.ok) { err.textContent = res.why; err.hidden = false; return; }
    pending = res.docs;
    const c = res.counts;
    U.$('#data-confirm-text').textContent = 'Found ' + U.plural(c.ticks, 'ticked topic') + ', ' + U.plural(c.days, 'day') + ', ' + U.plural(c.cards, 'card') + ' and ' + U.plural(c.caps, 'plan change') + '. Load it? What is already here stays.';
    confirmBox.hidden = false;
  }
  function doImport() {
    if (!pending) return;
    const docs = pending;
    pending = null;
    U.$('#data-confirm').hidden = true;
    J.fx.toast('Loading ' + U.plural(docs.length, 'item') + '…');
    J.store.loadBackup(docs).then(function (r) {
      if (r.failed) J.fx.toast(r.failed + ' of ' + r.total + ' items did not save. Try again in a minute.', 'bad');
      else { J.fx.toast('Loaded. Your progress is here now.', 'win'); resetImport(); }
    });
  }

  /* a plain website can save a backup file (the hosted page cannot download, so it only copies) */
  function standalone() {
    if (!inHost) U.$('#data-download').hidden = false;
  }

  deck.init = function () {
    /* timer */
    startAt = readStart();
    U.$('#btn-session').addEventListener('click', deck.toggleTimer);
    buildFocus();
    U.$('#rec-chip').addEventListener('click', openFocus);
    if (startAt) run(); else paintTimer();
    document.addEventListener('visibilitychange', function () { if (!document.hidden && startAt) { wake(true); paintTimer(); } });

    /* settings */
    dlg = U.$('#dlg-settings');
    initSync();
    U.$('#btn-settings').addEventListener('click', deck.openSettings);
    U.$('#btn-settings-2').addEventListener('click', deck.openSettings);
    U.$('#set-close').addEventListener('click', function () { dlg.close(); });
    dlg.addEventListener('click', function (e) { if (e.target === dlg) dlg.close(); });
    U.$('#theme-seg').addEventListener('click', function (e) {
      const b = e.target.closest('button[data-set-theme]');
      if (!b || b.getAttribute('aria-pressed') === 'true') return;
      press('#theme-seg', 'data-set-theme', b.dataset.setTheme);      // the switch answers at once; the page follows with its transition
      J.app.setTheme(b.dataset.setTheme, b);
    });
    U.$('#accent-row').addEventListener('click', function (e) {
      const b = e.target.closest('button[data-accent-set]');
      if (!b) return;
      press('#accent-row', 'data-accent-set', b.dataset.accentSet);
      J.app.setAccent(b.dataset.accentSet);
      J.fx.sound('soft');
    });
    U.$('#gl-seg').addEventListener('click', function (e) {
      const b = e.target.closest('button[data-set-gl]');
      if (!b || !J.path) return;
      J.path.setGL(b.dataset.setGl === 'on');
      paintSettings();
    });
    U.$('#tilt-seg').addEventListener('click', function (e) {
      const b = e.target.closest('button[data-set-tilt]');
      if (!b || !J.path) return;
      J.path.setTilt(b.dataset.setTilt === 'on').then(function (running) { paintSettings(); if (running) J.fx.sound('soft'); });      // an iPhone asks the person here, so the answer comes later
    });
    if (J.path) J.path.onTilt = function () { if (dlg && dlg.open) paintSettings(); };
    U.$('#sound-seg').addEventListener('click', function (e) {
      const b = e.target.closest('button[data-set-sound]');
      if (!b) return;
      J.app.setSound(b.dataset.setSound === 'on');
      paintSettings();
    });
    U.$('#alerts-seg').addEventListener('click', function (e) {
      const b = e.target.closest('button[data-set-alerts]');
      if (!b || !canNotify()) return;
      const save = function (v) { try { localStorage.setItem(ALERT_KEY, v); } catch (err) { /* fine */ } paintSettings(); };
      if (b.dataset.setAlerts !== 'on') { save('off'); return; }
      askNotify().then(function (answer) { save(answer === 'granted' ? 'on' : 'off'); if (answer === 'granted') J.fx.sound('soft'); });
    });
    U.$('#data-copy').addEventListener('click', copyData);
    U.$('#data-download').addEventListener('click', downloadData);
    U.$('#data-import-open').addEventListener('click', function () { const box = U.$('#data-import-box'); if (box.hidden) showBox(); else resetImport(); });
    U.$('#data-import').addEventListener('click', checkImport);
    U.$('#data-import-yes').addEventListener('click', doImport);
    U.$('#data-import-no').addEventListener('click', function () { pending = null; U.$('#data-confirm').hidden = true; });
    U.$('#data-text').addEventListener('input', function () { pending = null; U.$('#data-confirm').hidden = true; U.$('#data-error').hidden = true; });
    standalone();
  };
})();
