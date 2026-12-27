/* Where progress lives.
   In its hosted home the page's database keeps it (one small document per tick, day, card, cap),
   so it follows the owner to any device. Only the owner can change it.
   On a plain website it lives in this browser's storage (Settings can copy it to another device). */
(function () {
  const J = window.J;
  const COLLS = ['ticks', 'days', 'cards', 'caps'];
  const LOCAL_KEY = 'mlj:local:v1';      // plain website: the data itself
  const CACHE_KEY = 'mlj:cache:v1';      // hosted: last seen copy, only for a fast first paint
  const STAMP_KEY = 'mlj:stamps:v1';     // plain website: when each item was last changed in this browser
  const BASE_KEY = 'mlj:base:v1';        // plain website: the date of the progress file last merged in
  const REMOTE_KEY = 'mlj:remote:v1';    // shared website copy: last seen copy, for a fast first paint and for offline
  const OUTBOX_KEY = 'mlj:outbox:v1';    // shared website copy: changes made here and not sent yet (offline)

  const state = { ticks: {}, days: {}, cards: {}, caps: {} };
  /* mode: boot | cloud | local.  owner: null = not told yet. */
  const meta = { mode: 'boot', ready: false, slow: false, error: '', pending: 0, stale: false, owner: null, refused: false, seeded: false, fileAt: 0 };
  const listeners = [];
  const definitive = {};
  const chains = {};
  let db = null, timer = 0, cacheTimer = 0;
  /* settled: the first look for your progress is over (found, not there, or failed). The loading screen waits for it, so the page appears with your numbers */
  let settle = null;
  const settled = new Promise(function (ok) { settle = ok; });

  function emit(what) { listeners.slice().forEach(fn => { try { fn(what); } catch (e) { console.error(e); } }); }
  function readLS(key) { try { const raw = localStorage.getItem(key); return raw ? JSON.parse(raw) : null; } catch (e) { return null; } }
  function writeLS(key, val) { try { localStorage.setItem(key, JSON.stringify(val)); } catch (e) { /* storage may be off: fine */ } }
  function adopt(obj) {
    if (!obj || typeof obj !== 'object') return;
    COLLS.forEach(c => { if (obj[c] && typeof obj[c] === 'object' && !Array.isArray(obj[c])) state[c] = obj[c]; });
  }
  function without(obj, key) { const o = Object.assign({}, obj); delete o[key]; return o; }
  function saveCacheSoon() { clearTimeout(cacheTimer); cacheTimer = setTimeout(() => writeLS(CACHE_KEY, state), 800); }

  function canWrite() {
    if (meta.mode === 'local') return true;
    if (meta.mode === 'remote') return !!(J.sync && J.sync.signedIn()) && !meta.refused;
    return meta.mode === 'cloud' && meta.ready && !!db && !meta.error && meta.owner !== false && !meta.refused;
  }

  function fail(code) {
    meta.error = code || 'unavailable';
    meta.slow = false;
    clearTimeout(timer);
    settle();
    emit('meta');
  }

  function subscribe(name) {
    try {
      db.collection(name).onSnapshot(function (snap) {
        const next = {};
        snap.docs.forEach(function (doc) {
          if (!doc.exists) return;
          const body = doc.data();
          if (body && typeof body === 'object') next[doc.id] = JSON.parse(JSON.stringify(body));   // snapshots are frozen: keep a copy
        });
        state[name] = next;
        if (!snap.metadata || snap.metadata.fromCache === false) definitive[name] = true;
        if (COLLS.every(c => definitive[c])) {
          if (!meta.ready) { meta.ready = true; meta.slow = false; meta.stale = false; clearTimeout(timer); settle(); emit('meta'); }
          saveCacheSoon();
        }
        emit(name);
      }, function (err) { fail(err && err.code); });
    } catch (e) { fail('invalid_argument'); }
  }

  /* A plain website can ship one progress file next to the page (named in <meta name="mlj:seed">).
     That file is the shared truth between devices: a phone shows whatever was last published.
     What was changed in this browser AFTER the file was made stays as it is here; everything
     else follows the file. So the file can be refreshed any time without losing new local work. */
  let stamps = {}, fileCheckedAt = 0;
  function mergeFile(text) {
    let at = 0;
    try { at = Date.parse(JSON.parse(text).at) || 0; } catch (e) { return; }
    const r = J.store.readBackup(text);
    if (!r.ok) return;
    const kept = !!readLS(LOCAL_KEY), base = Number(readLS(BASE_KEY)) || 0;
    meta.fileAt = at;
    if (kept && at <= base) { emit('meta'); return; }          // this file is already in
    const next = { ticks: {}, days: {}, cards: {}, caps: {} };
    r.docs.forEach(function (d) { next[d[0]][d[1]] = d[2]; });
    Object.keys(stamps).forEach(function (key) {
      if (!(stamps[key] > at)) { delete stamps[key]; return; }
      const cut = key.indexOf('/'), coll = key.slice(0, cut), id = key.slice(cut + 1);
      if (!next[coll]) return;
      if (Object.prototype.hasOwnProperty.call(state[coll], id)) next[coll][id] = state[coll][id];
      else delete next[coll][id];
    });
    COLLS.forEach(function (c) { state[c] = next[c]; });
    writeLS(STAMP_KEY, stamps);
    writeLS(BASE_KEY, at);
    if (kept) writeLS(LOCAL_KEY, state);                       // a browser with nothing saved keeps following the file
    meta.seeded = true;
    emit('all');
  }
  function checkFile() {
    const tag = document.querySelector('meta[name="mlj:seed"]'), src = tag && tag.getAttribute('content');
    if (!src || !/^https?:$/.test(location.protocol) || !/^[\w./-]+\.json$/.test(src) || typeof fetch !== 'function') return Promise.resolve();
    if (Date.now() - fileCheckedAt < 5 * 60000) return Promise.resolve();
    fileCheckedAt = Date.now();
    return fetch(src, { cache: 'no-store' }).then(r => (r.ok ? r.text() : '')).then(function (text) { if (text) mergeFile(text); })
      .catch(function () { /* no file, or offline: what this browser has is shown */ });
  }

  /* ---------- shared website copy (js/sync.js): everyone reads it, only the signed-in owner writes ---------- */
  let outbox = [], pulling = null, flushing = false, retryTimer = 0;
  const waiters = new Map();          // outbox entry -> { ok, no } of the write() that made it
  function saveOutbox() { writeLS(OUTBOX_KEY, outbox.map(e => ({ coll: e.coll, id: e.id, data: e.data }))); meta.pending = outbox.length; }
  function applyOutbox(target) {
    outbox.forEach(function (e) {
      if (e.data == null) target[e.coll] = without(target[e.coll], e.id);
      else target[e.coll] = Object.assign({}, target[e.coll], { [e.id]: e.data });
    });
  }
  function pull() {
    if (pulling) return pulling;
    pulling = Promise.all(COLLS.map(c => J.sync.list(c))).then(function (lists) {
      const next = {};
      COLLS.forEach((c, i) => { next[c] = lists[i]; });
      applyOutbox(next);                                  // what is still waiting to be sent stays on screen
      COLLS.forEach(c => { state[c] = next[c]; });
      meta.ready = true; meta.stale = false; meta.error = ''; meta.offline = false;
      writeLS(REMOTE_KEY, next);
      settle();
      emit('all');
      emit('meta');
    }, function (err) {
      if (err && err.code === 'offline') meta.offline = true; else meta.error = (err && err.code) || 'unavailable';
      meta.ready = true;
      settle();
      emit('meta');
    }).finally(function () { pulling = null; });
    return pulling;
  }
  function later(ms) { clearTimeout(retryTimer); retryTimer = setTimeout(flush, ms); }
  function finish(e, err) {
    const w = waiters.get(e);
    waiters.delete(e);
    if (w) { if (err) w.no(err); else w.ok(); }
  }
  function flush() {
    if (flushing || !outbox.length || !J.sync.signedIn()) return;
    flushing = true;
    const e = outbox[0];
    const op = e.data == null ? J.sync.del(e.coll, e.id) : J.sync.put(e.coll, e.id, e.data);
    op.then(function () {
      outbox = outbox.filter(x => x !== e);
      saveOutbox();
      meta.offline = false;
      finish(e, null);
      flushing = false;
      emit('meta');
      if (outbox.length) flush(); else writeLS(REMOTE_KEY, state);
    }, function (err) {
      flushing = false;
      const code = err && err.code;
      if (code === 'failed' && err.status === 400) {        // the database will never take this one: drop it, send the rest
        outbox = outbox.filter(x => x !== e);
        saveOutbox();
        finish(e, err);
        emit('meta');
        flush();
        return;
      }
      if (code === 'offline' || code === 'busy' || code === 'failed') {
        meta.offline = code === 'offline';
        finish(e, null);                                   // kept here; it goes out when the connection is back
        emit('meta');
        later(code === 'offline' ? 15000 : 30000);
        return;
      }
      /* refused by the database: this device may not write. Drop what is waiting and show the real copy again */
      outbox.forEach(x => finish(x, { code: 'read_only' }));
      outbox = [];
      saveOutbox();
      meta.refused = code === 'denied';
      if (code !== 'denied') meta.error = code || 'failed';
      emit('meta');
      pull();
    });
  }
  function writeRemote(coll, id, data) {
    outbox = outbox.filter(x => !(x.coll === coll && x.id === id && x !== outbox[0] && (finish(x, null), true)));   // a newer change to the same item replaces a waiting one
    const e = { coll: coll, id: id, data: data };
    outbox.push(e);
    saveOutbox();
    emit('meta');
    const p = new Promise(function (ok, no) { waiters.set(e, { ok: ok, no: no }); });
    flush();
    return p;
  }
  function initRemote() {
    meta.mode = 'remote';
    const cached = readLS(REMOTE_KEY);
    const saved = readLS(OUTBOX_KEY);
    if (Array.isArray(saved)) outbox = saved.filter(e => e && COLLS.includes(e.coll) && typeof e.id === 'string');
    meta.pending = outbox.length;
    if (cached) { adopt(cached); applyOutbox(state); meta.stale = true; meta.ready = true; settle(); }
    emit('all');
    pull().then(flush);
    document.addEventListener('visibilitychange', function () { if (!document.hidden) { pull(); flush(); } });
    window.addEventListener('online', function () { flush(); pull(); });
    setInterval(function () { if (!document.hidden) pull(); }, 60000);
    J.sync.onChange(function () {
      meta.refused = false;
      if (!J.sync.signedIn() && outbox.length) { outbox.forEach(x => finish(x, null)); outbox = []; saveOutbox(); pull(); }   // signed out: only the shared copy is shown
      emit('meta'); emit('all'); flush();
    });
  }

  function init() {
    const host = J.host;
    if ((!host || !host.present) && J.sync && J.sync.on) { initRemote(); return; }
    if (!host || !host.present) {
      meta.mode = 'local';
      adopt(readLS(LOCAL_KEY));
      stamps = readLS(STAMP_KEY) || {};
      if (!stamps || typeof stamps !== 'object' || Array.isArray(stamps)) stamps = {};
      meta.ready = true;
      emit('all');
      checkFile().then(settle, settle);
      document.addEventListener('visibilitychange', function () { if (!document.hidden) checkFile(); });
      return;
    }
    meta.mode = 'cloud';
    const cached = readLS(CACHE_KEY);
    if (cached) { adopt(cached); meta.stale = true; settle(); }      // the last seen copy shows at once; the live one follows
    emit('all');
    /* loading is time-limited: after 10 s say so, but keep listening */
    timer = setTimeout(function () { if (!meta.ready && !meta.error) { meta.slow = true; emit('meta'); } }, 10000);
    host.use('db').then(function (d) {
      if (!d) { fail('no_db'); return; }
      db = d;
      COLLS.forEach(subscribe);
    });
    host.use('user').then(function (u) { return u ? u.isOwner() : null; }).then(function (own) {
      if (typeof own === 'boolean') { meta.owner = own; emit('meta'); }
    }, function () { /* not told: a refused write will decide */ });
  }

  function attempt(coll, id, data, retry) {
    const ref = db.collection(coll).doc(id);
    const op = data == null ? ref.delete() : ref.set(data);
    return op.catch(function (err) {
      if (retry && err && err.code === 'unavailable') {
        return new Promise(r => setTimeout(r, 500 + Math.random() * 900)).then(() => attempt(coll, id, data, false));
      }
      throw err;
    });
  }

  /* data = null removes the document. One write at a time per document. */
  function write(coll, id, data) {
    if (!canWrite()) return Promise.reject({ code: 'read_only' });
    const had = Object.prototype.hasOwnProperty.call(state[coll], id), prev = state[coll][id];
    state[coll] = data == null ? without(state[coll], id) : Object.assign({}, state[coll], { [id]: data });
    emit(coll);
    if (meta.mode === 'remote') return writeRemote(coll, id, data);
    if (meta.mode === 'local') {
      stamps[coll + '/' + id] = Date.now();
      writeLS(STAMP_KEY, stamps);
      writeLS(LOCAL_KEY, state);
      return Promise.resolve();
    }
    const key = coll + '/' + id;
    meta.pending++;
    emit('meta');
    const run = () => attempt(coll, id, data, true);
    const p = (chains[key] || Promise.resolve()).then(run, run);
    chains[key] = p.catch(() => {});
    return p.then(function () { meta.pending--; emit('meta'); }, function (err) {
      meta.pending--;
      const mine = data == null ? !Object.prototype.hasOwnProperty.call(state[coll], id) : state[coll][id] === data;
      if (mine) state[coll] = had ? Object.assign({}, state[coll], { [id]: prev }) : without(state[coll], id);
      if (err && err.code === 'invalid_argument') meta.refused = true;      // this viewer may not write
      emit(coll);
      emit('meta');
      throw err;
    });
  }

  J.store = {
    state, meta, init, canWrite, settled,
    on: function (fn) { listeners.push(fn); },

    setTick: function (id, done) { return write('ticks', id, done ? { done: true, at: J.u.today() } : null); },

    /* a day holds: the study log (studied, note, skill, at, and since Dec 2026 also chapter, topics, out),
       the check-in time (in, "HH:MM", can exist before the day is logged), the plan written the night before, and the focus checks */
    saveDay: function (date, patch) {
      const next = Object.assign({}, state.days[date] || {}, patch);
      Object.keys(next).forEach(k => { if (next[k] == null) delete next[k]; });          // null in a patch removes that field
      if (!next.studied) { delete next.studied; delete next.note; delete next.skill; delete next.at; delete next.out; delete next.chapter; delete next.topics; }
      if (!Array.isArray(next.topics) || !next.topics.length) delete next.topics;
      if (!next.plan) delete next.plan;
      if (!next.mins) delete next.mins;
      if (next.focus && !Object.keys(next.focus).some(k => next.focus[k] === true)) delete next.focus;
      return write('days', date, Object.keys(next).length ? next : null);
    },

    saveCard: function (id, data) { return write('cards', id, data); },

    /* everything, as one plain object: for a backup or for moving to another device */
    exportAll: function () { return { app: 'ml-journey', v: 2, at: new Date().toISOString(), data: JSON.parse(JSON.stringify(state)) }; },

    /* check a pasted backup. Returns { ok, docs: [[coll, id, body]], counts } or { ok: false, why }. Nothing is written here. */
    readBackup: function (text) {
      let obj = null;
      try { obj = JSON.parse(String(text || '').trim()); } catch (e) { return { ok: false, why: 'That is not the copied data. Copy it again and paste all of it.' }; }
      const src = obj && obj.app === 'ml-journey' && obj.data && typeof obj.data === 'object' ? obj.data : null;
      if (!src) return { ok: false, why: 'This does not look like data from this page.' };
      const U = J.u, iso = U.isISO, skillIds = J.data.skills.map(s => s.id), focusIds = J.data.focus.map(f => f.id);
      const str = (v, n) => (typeof v === 'string' ? v.slice(0, n) : '');
      const int = (v, lo, hi) => { const n = Math.round(Number(v)); return Number.isFinite(n) && n >= lo && n <= hi ? n : null; };
      const hm = v => typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v);
      const okId = id => typeof id === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(id);
      const each = (name, fn) => { const o = src[name]; if (!o || typeof o !== 'object' || Array.isArray(o)) return; Object.keys(o).slice(0, 2000).forEach(id => { const v = o[id]; if (v && typeof v === 'object') fn(id, v); }); };
      const docs = [], counts = { ticks: 0, days: 0, cards: 0, caps: 0 };
      each('ticks', function (id, v) { if (okId(id) && v.done === true) { docs.push(['ticks', id, { done: true, at: iso(v.at) ? v.at : U.today() }]); counts.ticks++; } });
      each('days', function (id, v) {
        if (!iso(id)) return;
        const d = {};
        if (v.studied === true) {
          d.studied = true; d.note = str(v.note, 600); if (skillIds.includes(v.skill)) d.skill = v.skill; if (str(v.at, 40)) d.at = str(v.at, 40);
          if (hm(v.out)) d.out = v.out;
          const ch = int(v.chapter, 1, 99); if (ch) d.chapter = ch;
          if (Array.isArray(v.topics)) { const t = v.topics.filter(x => typeof x === 'string' && x).slice(0, 24).map(x => x.slice(0, 120)); if (t.length) d.topics = t; }
        }
        if (hm(v.in)) d.in = v.in;
        if (str(v.plan, 160)) d.plan = str(v.plan, 160);
        const mins = int(v.mins, 1, 900); if (mins) d.mins = mins;
        if (v.focus && typeof v.focus === 'object') { const f = {}; focusIds.forEach(k => { if (v.focus[k] === true) f[k] = true; }); if (Object.keys(f).length) d.focus = f; }
        if (Object.keys(d).length) { docs.push(['days', id, d]); counts.days++; }
      });
      each('cards', function (id, v) { const box = int(v.box, 1, 5); if (okId(id) && box) { docs.push(['cards', id, { box: box, seen: int(v.seen, 0, 9999) || 0, last: iso(v.last) ? v.last : U.today(), due: iso(v.due) ? v.due : U.today() }]); counts.cards++; } });
      each('caps', function (id, v) { if (!skillIds.includes(id)) return; const c = {}; const dd = int(v.days, 1, 180); if (dd) c.days = dd; if (iso(v.start)) c.start = v.start; if (Object.keys(c).length) { docs.push(['caps', id, c]); counts.caps++; } });
      if (!docs.length) return { ok: false, why: 'There is nothing to load in this data.' };
      return { ok: true, docs: docs, counts: counts };
    },
    /* write a checked backup, one document after the other. What is already here and not in the backup stays. */
    loadBackup: function (docs) {
      let p = Promise.resolve(), failed = 0;
      docs.forEach(function (d) { p = p.then(() => write(d[0], d[1], d[2]).catch(function () { failed++; })); });
      return p.then(() => ({ failed: failed, total: docs.length }));
    },

    /* shared website copy: the progress this browser kept before sync was switched on (to send it up once) */
    oldLocal: function () {
      const o = readLS(LOCAL_KEY);
      if (!o || typeof o !== 'object') return null;
      const n = COLLS.reduce((a, c) => a + (o[c] && typeof o[c] === 'object' ? Object.keys(o[c]).length : 0), 0);
      return n ? JSON.stringify({ app: 'ml-journey', v: 2, at: new Date().toISOString(), data: o }) : null;
    },
    refresh: function () { return meta.mode === 'remote' ? pull() : Promise.resolve(); },

    saveCap: function (id, patch) {
      const next = Object.assign({}, state.caps[id] || {}, patch);
      Object.keys(next).forEach(k => { if (next[k] == null || next[k] === '') delete next[k]; });
      return write('caps', id, Object.keys(next).length ? next : null);
    }
  };
})();
