/* The 3D valley on the page: the hero backdrop and the stage in the Path section.
   terrain.js draws the land. This file feeds it your progress, keeps the HTML labels on their
   points, and falls back to the flat map (map.js) when WebGL2 is missing or 3D is switched off. */
(function () {
  const J = window.J, U = J.u, D = J.data;
  const main = D.skills.filter(s => s.track !== 'side'), sides = D.skills.filter(s => s.track === 'side');
  const N = main.length;
  const tOf = i => (i + 1) / (N + 1);                     // where stop i sits along the path, 0 = start, 1 = goal
  const call = function (o, fn) { return o && typeof o[fn] === 'function' ? o[fn].apply(o, Array.prototype.slice.call(arguments, 2)) : undefined; };
  const wide = () => window.innerWidth > 979;

  /* the marker stays visibly between two stops: it leaves one as soon as it is done and
     reaches the next only when every topic there is ticked (same rule as the flat map) */
  function progressT(m) {
    const i = m.routeIndex;
    if (i >= N) return 1;
    const a = i === 0 ? 0 : tOf(i - 1), b = tOf(i);
    return a + (b - a) * (0.24 + 0.56 * m.routeFrac);
  }
  const statesOf = m => m.main.map(s => ({ state: s.state, pct: s.pct }));
  const besideRow = { math: 'sql', projects: 'mlops' };
  const sideSpec = sides.map(function (s, k) {
    const after = main.findIndex(x => x.id === besideRow[s.id]);
    return { after: after >= 0 ? after : 2 + k * 4, side: k % 2 ? 1 : -1 };
  });

  /* ---------- may we, and do we want to, draw in 3D ---------- */
  let glPref = true, viewPref = '3d', failed = false;
  try { glPref = localStorage.getItem('mlj:gl') !== 'off'; viewPref = localStorage.getItem('mlj:pathview') === 'flat' ? 'flat' : '3d'; } catch (e) { /* fine */ }
  const glCan = () => !failed && !!(J.terrain && typeof J.terrain.supported === 'function' && J.terrain.supported());
  const glOn = () => glCan() && glPref;
  /* A device that still cannot keep up after the land is drawn with fewer pixels gets plain glass: the blur behind the
     panels is the next most costly thing on the page. It is kept for a week (js/boot.js reads it), so the next visit starts smooth. */
  function strained(q) {
    if (q < 2) return;
    document.documentElement.classList.add('lite');
    try { localStorage.setItem('mlj:lite', String(Date.now())); } catch (e) { /* fine */ }
  }
  function make(canvas, mode) {
    try {
      const inst = J.terrain.create(canvas, { mode: mode, stops: N });
      if (!inst) return null;
      inst.onQuality = strained;
      call(inst, 'setSideStops', sideSpec);
      call(inst, 'setMotion', !U.reduced());
      return inst;
    } catch (e) { console.error(e); return null; }
  }

  /* ============================== the hero backdrop ============================== */
  const hero = (function () {
    let inst = null, el = null, canvas = null, youTag = null, goalTag = null, scrollP = 0, introK = 0;
    let keep = [], frames = 0, geo = null;                 // geo: the sizes place() needs, read with the keep-out boxes and not on every frame
    /* the places a label must never cover: the words, the task card, the flight data */
    function keepOut() {
      const base = el.getBoundingClientRect();
      keep = U.$$('.today-main > *, #telemetry', el).map(function (n) {
        const r = n.getBoundingClientRect();
        return r.width && r.height ? { l: r.left - base.left - 12, r: r.right - base.left + 12, t: r.top - base.top - 10, b: r.bottom - base.top + 10 } : null;
      }).filter(Boolean);
      [youTag, goalTag].forEach(function (t) { const b = t.firstElementChild && t.querySelector('.h-box'); t._w = b ? b.offsetWidth : 160; t._h = b ? b.offsetHeight : 27; });
      geo = { w: el.clientWidth, h: el.clientHeight, cx: canvas.offsetLeft, cy: canvas.offsetTop, ch: canvas.clientHeight };
      insets(base);
    }
    /* tell the land which part of its canvas is covered by words, so the marker and the goal stay in the clear part */
    let lastIn = '';
    function insets(base) {
      const c = canvas.getBoundingClientRect();
      if (!c.width || !c.height) return;
      let left = 0, bottom = 0;
      U.$$('.today-main > *', el).forEach(function (n) {
        const r = n.getBoundingClientRect();
        if (r.width && r.bottom > c.top + 20 && r.top < c.bottom - 20) left = Math.max(left, r.right - c.left + 22);
      });
      const tm = U.$('#telemetry', el), t = tm ? tm.getBoundingClientRect() : null;
      if (t && t.width && t.right > c.left + 20 && t.left < c.right - 20) bottom = Math.max(0, c.bottom - t.top + 14);
      left = left > c.width * 0.62 ? 0 : Math.round(Math.max(0, left));          // words across the whole canvas (phones): nothing to step around
      bottom = Math.round(Math.min(bottom, c.height * 0.45));
      const key = left + '/' + bottom;
      if (key === lastIn) return;
      lastIn = key;
      call(inst, 'setInsets', { left: left, bottom: bottom, top: 0, right: 0 });
    }
    function place(tag, p, taken) {
      const W = geo.w, x = p ? p.x + geo.cx : 0, y = p ? p.y + geo.cy : 0;
      const w = tag._w || 160, h = tag._h || 27;
      /* the label stands 38px above its point. Close to the page header it comes down its pin instead of going out: the land moves a little (a phone's tilt nods the camera) */
      const rise = Math.round(U.clamp(y - h - 71.5, 14, 38) * 2) / 2;
      const box = { l: x - w / 2, r: x + w / 2, t: y - rise - h, b: y + 4 };
      let ok = !!p && p.visible !== false && box.l > 8 && box.r < W - 8 && box.t > 70 && y < Math.min(geo.h, geo.cy + geo.ch) - 10;
      const hit = r => box.l < r.r && box.r > r.l && box.t < r.b && box.b > r.t;
      if (ok) ok = !keep.some(hit) && !(taken && hit(taken));
      tag.classList.toggle('on', ok);
      if (ok) {
        tag.style.transform = 'translate3d(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px,0)';
        if (tag._rise !== rise) { tag._rise = rise; tag.style.setProperty('--rise', rise + 'px'); }
      }
      return ok ? box : null;
    }
    function tags() {
      if (!inst) return;
      const now = performance.now();
      if (!geo || now - frames > 400) { frames = now; keepOut(); }             // by the clock, not by frame count: a slow device still gets a fresh layout
      const mine = place(youTag, call(inst, 'projectYou'));
      place(goalTag, call(inst, 'projectGoal') || call(inst, 'project', 1, 0), mine);          // the goal label gives way to yours
    }
    function crane() { call(inst, 'setScroll', U.clamp(Math.max(scrollP, introK), 0, 1)); }
    function onScroll() {
      if (!inst) return;
      scrollP = U.clamp(window.scrollY / Math.max(1, el.offsetHeight * 0.9), 0, 1);
      crane();
    }
    function mount() {
      el = U.$('#hero'); canvas = U.$('#hero-canvas'); youTag = U.$('#tag-you'); goalTag = U.$('#tag-goal');
      if (!el || !canvas) return;
      if (inst) return;
      inst = glOn() ? make(canvas, 'hero') : null;
      el.classList.toggle('no-gl', !inst);
      if (!inst) return;
      inst.onFrame = tags;
      lastIn = '';
      onScroll();
    }
    function unmount() {
      if (inst) { call(inst, 'destroy'); inst = null; }
      if (el) el.classList.add('no-gl');
    }
    function update(m) {
      if (!el) return;
      U.$('#tag-you-text').textContent = m.allDone ? 'at the goal' : m.current ? 'Step ' + U.pad2(m.current.n) + ' · ' + m.current.short : '';
      U.$('#tag-goal-text').textContent = D.goal + (m.allDone ? '' : ' · ' + U.plural(Math.max(0, m.daysLeft), 'day'));
      if (!inst) return;
      call(inst, 'setStates', statesOf(m));
      call(inst, 'setProgress', progressT(m));
    }
    /* the camera starts high and settles into the valley (as the loading screen clears) */
    function intro() {
      if (!inst || U.reduced()) return;
      const t0 = performance.now(), dur = 2400;
      (function step(now) {
        const k = Math.max(0, Math.min(1, (now - t0) / dur));
        introK = 1 - U.easeInOut(k);
        crane();
        if (k < 1) requestAnimationFrame(step);
      })(t0);
    }
    window.addEventListener('scroll', onScroll, { passive: true });
    return { mount: mount, unmount: unmount, update: update, intro: intro, get: () => inst };
  })();

  /* ============================== tilt: a phone's own turning moves the hero camera ==============================
     On a desk the pointer nudges the hero camera. A phone has no pointer, so the way it is held stands in for it.
     The land sits behind the glass: turn the phone and the land shifts the way a real view through a window would.
     Only the hero follows it, so the names on the stage stay where they are. */
  const tilt = (function () {
    const KEY = 'mlj:tilt', DOE = window.DeviceOrientationEvent, RAD = Math.PI / 180;
    const SIDE = 14, UPDOWN = 5;                            // degrees of turning for one full step of the camera: sideways, and up or down
    const api = typeof DOE === 'function';
    const canAsk = api && typeof DOE.requestPermission === 'function';    // the browser has a say. Chrome just answers yes; an iPhone asks the person, and only from a tap
    let touch = false, pref = null;
    try { touch = window.matchMedia('(pointer: coarse)').matches || (navigator.maxTouchPoints > 0 && /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent)); } catch (e) { /* fine */ }
    try { const v = localStorage.getItem(KEY); if (v === 'on' || v === 'off') pref = v; } catch (e) { /* fine */ }
    let listening = false, seen = false, blocked = false, based = false, since = 0, lastAt = 0, timer = 0;
    let perm = canAsk ? 'unknown' : 'granted';             // what the browser says: 'granted', 'denied', or 'ask' (it would have to ask the person)
    let tip0 = 0, roll0 = 0;                                // how the phone is held "at rest": turning is measured from here
    const told = function () { if (J.path && typeof J.path.onTilt === 'function') J.path.onTilt(); };
    const turn = d => ((d % 360) + 540) % 360 - 180;        // the difference between two angles, the short way round
    const sure = len => U.clamp((len - 0.04) / 0.08, 0, 1); // how well an angle is known: 0 when "up" lies along the edge it is measured around
    function angle() {                                      // how far the screen's picture is turned from the phone's own upright
      const o = window.screen && window.screen.orientation;
      const a = o && typeof o.angle === 'number' ? o.angle : typeof window.orientation === 'number' ? window.orientation : 0;
      return ((Math.round(a / 90) * 90) % 360 + 360) % 360;
    }
    function onTilt(e) {
      if (e.beta == null || e.gamma == null) return;        // a desk computer says "no numbers"
      if (!seen) { seen = true; told(); }
      const inst = hero.get(), now = performance.now();
      if (!inst || document.hidden || U.reduced()) { based = false; return; }
      /* which way is up, as the phone feels it: along its right edge (x), along its top edge (y), out of its face (z).
         Only gravity is used. The compass heading is left out on purpose: turning your whole body should not move the land,
         and on a phone without a gyroscope the heading jumps about */
      const b = e.beta * RAD, g = e.gamma * RAD, cB = Math.cos(b);
      const ux = -cB * Math.sin(g), uy = Math.sin(b), uz = cB * Math.cos(g);
      /* two angles, each exact for its own turn in any way of holding the phone, flat, upright or lying down:
         tip, about the short side (it grows as the top edge comes towards you), and roll, about the long side (it grows as the right edge goes away) */
      const tip = Math.atan2(uy, uz) / RAD, roll = Math.atan2(-ux, uz) / RAD;
      const wTip = sure(Math.hypot(uy, uz)), wRoll = sure(Math.hypot(ux, uz));       // held bolt upright the roll is only noise (on its side, the tip): it fades out
      const dt = Math.min(0.1, Math.max(0, (now - lastAt) / 1000)), gap = now - lastAt > 1200;
      lastAt = now;
      if (!based || gap) { tip0 = tip; roll0 = roll; based = true; call(inst, 'look', 0, 0); return; }
      const rx = turn(tip - tip0) * wTip, ry = turn(roll - roll0) * wRoll;
      const a = angle();                                     // the same two turns, as you see them when the screen is turned on its side
      const lr = a === 90 ? rx : a === 270 ? -rx : a === 180 ? -ry : ry;
      const fb = a === 90 ? -ry : a === 270 ? ry : a === 180 ? -rx : rx;
      const px = -lr / SIDE, py = -fb / UPDOWN;              // your eye moves the other way across the glass
      call(inst, 'look', px, py);
      /* the middle follows the hand slowly, so any way of holding the phone becomes "rest" after a few seconds;
         quickly once the camera is at its limit, and at once where an angle is not known */
      const k = 1 - Math.exp(-dt / (Math.abs(px) > 1.2 || Math.abs(py) > 2.4 ? 0.7 : 6));
      tip0 += turn(tip - tip0) * Math.max(k, 1 - wTip);
      roll0 += turn(roll - roll0) * Math.max(k, 1 - wRoll);
    }
    function listen() {
      if (!api) return;
      if (listening) window.removeEventListener('deviceorientation', onTilt);
      listening = true; based = false; since = performance.now();
      window.addEventListener('deviceorientation', onTilt, { passive: true });
      clearTimeout(timer);
      timer = setTimeout(function () { if (listening && !seen) told(); }, 3200);       // nothing came: the settings say so
    }
    function deaf() {
      if (!listening) return;
      listening = false; based = false;
      window.removeEventListener('deviceorientation', onTilt);
      clearTimeout(timer);
      call(hero.get(), 'look', 0, 0);
    }
    function save() { try { localStorage.setItem(KEY, pref); } catch (e) { /* fine */ } }
    /* may this page read the tilt? Gives a promise of 'granted', 'denied', or 'ask': the browser wants to ask the person and may only do that from a tap */
    function ask() {
      if (!canAsk) return Promise.resolve('granted');
      let p;
      try { p = DOE.requestPermission(); } catch (e) { return Promise.resolve('ask'); }
      return Promise.resolve(p).then(function (answer) { return answer === 'granted' ? 'granted' : 'denied'; }, function () { return 'ask'; });
    }
    /* the answer to a question asked from a tap. Gives: is tilt running now */
    function answered(answer) {
      perm = answer === 'ask' ? 'denied' : answer;            // asked from a tap and still no answer: that is a no
      if (perm === 'granted') { if (pref === 'on') listen(); return pref === 'on'; }      // listen afresh: some browsers only feed a listener added after the yes
      if (pref === 'on') { blocked = true; pref = 'off'; save(); deaf(); }               // a no: do not ask again on every visit
      return false;
    }
    /* the switch in the settings, so always from a tap. Gives a promise: is tilt running now */
    function set(on) {
      pref = on ? 'on' : 'off';
      blocked = false;
      save();
      if (!on) { deaf(); return Promise.resolve(false); }
      listen();
      return ask().then(answered);
    }
    function start() {
      if (!api || !touch || pref === 'off') return;           // a phone or a tablet: a laptop's lid is not a thing to steer with
      listen();                                               // most phones simply send the numbers
      ask().then(function (answer) {
        perm = answer;
        if (answer === 'granted' && pref !== 'off') listen();
        if (answer === 'ask' && pref === 'on') {              // an iPhone, switched on on an earlier visit: it asks again, at the first tap
          const first = function () {
            window.removeEventListener('click', first, true);
            if (pref === 'on') ask().then(answered).then(told);
          };
          window.addEventListener('click', first, true);
        }
        told();
      });
    }
    function state() {
      if (blocked) return 'blocked';
      if (pref === 'off') return 'off';
      const quiet = listening && !seen && performance.now() - since > 3000;
      if (pref === null && !seen && (perm !== 'granted' || quiet)) return 'off';       // never chosen and nothing arrives: it is simply off
      return quiet ? 'quiet' : 'on';
    }
    return { can: () => api && touch, state: state, set: set, start: start };
  })();

  /* ============================== the stage in the Path section ============================== */
  const stage = (function () {
    let inst = null, root = null, canvas = null, host = null, model = null, sel = null, onPick = null, frame = 0, focused = false;
    const byId = {}, order = [];
    let tagStart = null, tagGoal = null, tagYou = null;

    function chipEl(s, i, sat) {
      const b = U.h('button', { type: 'button', id: 'chip-' + s.id, class: 'chip3' + (sat ? ' sat' : ''), 'aria-pressed': 'false', data: { skill: s.id } },
        U.h('i', { class: 'c-stem', 'aria-hidden': 'true' }),
        U.h('span', { class: 'c-pill' }, U.h('span', { class: 'c-n', text: String(s.n) }), U.h('span', { class: 'c-name', text: s.short }), U.h('span', { class: 'c-meta' })),
        U.h('span', { class: 'c-tag' }, U.h('span', { class: 'ct-n', text: U.pad2(s.n) }), U.h('span', { class: 'ct-name', text: s.short }), U.h('span', { class: 'ct-meta' })));
      b._i = sat ? -1 : i; b._k = sat ? i : -1; b._tag = b.querySelector('.c-tag');
      b.addEventListener('click', function () { pick(s.id, b); });
      const over = function () { if (b._i >= 0) call(inst, 'hover', b._i); }, out = function () { call(inst, 'hover', null); };
      b.addEventListener('pointerenter', over); b.addEventListener('pointerleave', out);
      b.addEventListener('focus', over); b.addEventListener('blur', out);
      return b;
    }
    function tagEl(cls, title, sub) {
      return U.h('div', { class: 'tag3 ' + cls, 'aria-hidden': 'true' }, U.h('span', { class: 't-box' }, U.h('b', { text: title }), sub == null ? null : U.h('span', { text: sub })));
    }
    function build() {
      host.textContent = '';
      main.forEach(function (s, i) { byId[s.id] = chipEl(s, i, false); });
      sides.forEach(function (s, k) { byId[s.id] = chipEl(s, k, true); });
      order.length = 0;
      D.skills.forEach(function (s) { order.push(byId[s.id]); host.append(byId[s.id]); });      // tab order follows the step numbers
      tagStart = tagEl('is-start', 'Start', U.fmt(D.start, 'short') + ' ' + D.start.slice(0, 4));
      tagGoal = tagEl('is-goal', D.goal, '');
      tagYou = tagEl('is-you', 'You', null);
      host.append(tagStart, tagGoal, tagYou);
    }
    function put(el, p, W, H) {
      const ok = !!p && p.x > -30 && p.x < W + 30 && p.y > -10 && p.y < H + 60;
      el._p = ok ? p : null;
      el.style.display = ok ? '' : 'none';
      if (!ok) return;
      el.style.transform = 'translate3d(' + p.x.toFixed(1) + 'px,' + p.y.toFixed(1) + 'px,0)';
      el.style.zIndex = String(10 + Math.max(0, Math.round(p.y)));           // lower on screen is nearer the camera
      el.classList.toggle('is-hidden', p.visible === false);
    }
    const rank = b => (b.getAttribute('aria-pressed') === 'true' ? 6 : b.classList.contains('is-now') ? 5 : b.classList.contains('is-next') ? 4 : b.classList.contains('is-done') ? 3 : b.classList.contains('sat') ? 1 : 2);
    function tagBox(t, kind) {
      if (!t._p) return null;
      const b = t.querySelector('.t-box'), w = b.offsetWidth, h = b.offsetHeight, x = t._p.x, y = t._p.y;
      t._w = w; t._h = h;
      if (kind === 'goal') { const n = t._over || 0, top = y - 18 + (t._drop || 0); return t.classList.contains('flip') ? [x - 22 - w + n, top, x - 22 + n, top + h] : [x + 22, top, x + 22 + w, top + h]; }
      return kind === 'you' ? [x - 16 - w, y - 10, x - 16, y - 10 + h] : [x - 14 - w, y - 15, x - 14, y - 15 + h];
    }
    /* ---------- where each name goes ----------
       Where the path runs down the screen a name hangs beside its stop, as one pill with the number (E or W).
       Where the path runs sideways that pill would lie on the next stop, so there the name floats as its own
       small tag above or below (N, S and the four corners). Each stop takes the first free place in its own
       order of preference; where no place is free only the number shows. The stop you are on and the one
       you picked always show their name. */
    const DIR = { E: [1, 0], W: [-1, 0], NE: [0.71, -0.71], SE: [0.71, 0.71], NW: [-0.71, -0.71], SW: [-0.71, 0.71], N: [0, -1], S: [0, 1] };
    const KEYS = ['E', 'W', 'NE', 'SE', 'NW', 'SW', 'N', 'S'];
    function boxOf(b, k, g) {
      const x = b._p.x, y = b._p.y, h = g.half, w = b._w, t = b._tw;
      switch (k) {
        case 'E': return [x - h, y - h, x - h + w, y + h];
        case 'W': return [x + h - w, y - h, x + h, y + h];
        case 'NE': return [x + g.c, y - g.c - g.th, x + g.c + t, y - g.c];
        case 'SE': return [x + g.c, y + g.c, x + g.c + t, y + g.c + g.th];
        case 'NW': return [x - g.c - t, y - g.c - g.th, x - g.c, y - g.c];
        case 'SW': return [x - g.c - t, y + g.c, x - g.c, y + g.c + g.th];
        case 'N': return [x - t / 2, y - h - 3 - g.th, x + t / 2, y - h - 3];
        default: return [x - t / 2, y + h + 3, x + t / 2, y + h + 3 + g.th];
      }
    }
    /* the places a stop would like, best first: across the path, on the side the stop before it took;
       a side stop looks away from the stop it runs beside */
    function wishes(b, near) {
      let tx = 0, ty = 1, away = null;
      if (b._k >= 0) {
        const spec = sideSpec[b._k], a = spec && main[spec.after] ? byId[main[spec.after].id] : null;
        if (a && a._p) { const dx = b._p.x - a._p.x, dy = b._p.y - a._p.y, n = Math.hypot(dx, dy) || 1; away = [dx / n, dy / n]; }
        else away = [spec && spec.side < 0 ? -1 : 1, 0];
      } else {
        const a = b._i > 0 ? byId[main[b._i - 1].id] : null, c = b._i < N - 1 ? byId[main[b._i + 1].id] : null;
        const p0 = a && a._p ? a._p : b._p, p1 = c && c._p ? c._p : b._p, n = Math.hypot(p1.x - p0.x, p1.y - p0.y);
        if (n > 1) { tx = (p1.x - p0.x) / n; ty = (p1.y - p0.y) / n; }
      }
      const score = {};
      KEYS.forEach(function (k) {
        const d = DIR[k], across = tx * d[1] - ty * d[0];
        let s = away ? d[0] * away[0] + d[1] * away[1] : Math.abs(across);
        if (k === 'E' || k === 'W') s += 0.35;                                     // one pill with the number reads best: take it wherever it fits
        if (!away && near && across * (tx * near[1] - ty * near[0]) > 0) s += 0.1;
        score[k] = s;
      });
      return { score: score, order: KEYS.slice().sort((p, q) => score[q] - score[p]) };
    }
    function measure(b) {
      const cl = b.classList, had = cl.contains('show'), det = cl.contains('det');
      cl.add('show', 'det'); b._tw = b._tag.offsetWidth || 70;
      cl.remove('det'); b._w = b.querySelector('.c-pill').offsetWidth || 90;
      if (!had) cl.remove('show');
      if (det) cl.add('det');
      b._tk = '';
    }
    function seat(b, k, show, g) {
      const det = show && k !== 'E' && k !== 'W';
      b.classList.toggle('show', show);
      b.classList.toggle('det', det);
      b.classList.toggle('flip', k === 'W');
      b._c = show ? k : null;
      if (!det) return;
      const key = k + '/' + b._tw + '/' + g.half;
      if (b._tk === key) return;
      b._tk = key;
      const q = boxOf(b, k, g);
      b._tag.style.transform = 'translate(' + (q[0] - b._p.x).toFixed(1) + 'px,' + (q[1] - b._p.y).toFixed(1) + 'px)';
    }
    let still = 0, rested = false, restT = 0, tidy = false, born = 0;
    function declutter(W, H) {
      const live = order.filter(b => b._p).sort((a, b) => rank(b) - rank(a));
      /* while the land turns a name keeps its place as long as it can. Once the land has come to rest the names
         are laid out afresh, one time, so the picture you look at is the tidy one and not what the turn left behind */
      let moved = 0;
      live.forEach(function (b) { if (b._lx != null) moved = Math.max(moved, Math.abs(b._p.x - b._lx), Math.abs(b._p.y - b._ly)); b._lx = b._p.x; b._ly = b._p.y; });
      if (moved > 1.5) { still = 0; rested = false; } else if (moved < 0.4) still++;
      if (!born) born = performance.now();
      const first = !tidy, fresh = !rested && (still >= 5 || (first && performance.now() - born > 4000));
      if (fresh) { rested = true; tidy = true; }          // until the first tidy layout only your own stop is named: the land arrives, then the names
      clearTimeout(restT);
      if (!rested) restT = setTimeout(function () { frame = 0; layout(); }, 420);          // also when the land stops drawing new frames
      /* the pill is as tall as the step from one stop down to the next allows: 26, 24 or 22 px.
         A size changes only when the step has clearly crossed its limit, so it does not flip while the land turns.
         While the land is still arriving the steps are smaller than they will be, so the size is first taken at the first tidy layout */
      const seen = main.map(s => byId[s.id]._p), drops = [];
      for (let i = 1; i < seen.length; i++) {
        if (!seen[i] || !seen[i - 1]) continue;
        const dx = Math.abs(seen[i].x - seen[i - 1].x), dy = Math.abs(seen[i].y - seen[i - 1].y);
        if (dy >= dx) drops.push(dy);                              // only where the path runs down the screen
      }
      drops.sort((a, b) => a - b);
      const drop = drops.length ? drops[drops.length >> 1] : 99, small = W < 520, cuts = [28.5, 26.25];
      let lv = root._lv || 0;
      if (first) { lv = 0; if (fresh) while (lv < 2 && drop < cuts[lv]) lv++; }
      else { while (lv > 0 && drop >= cuts[lv - 1] + 0.75) lv--; while (lv < 2 && drop < cuts[lv] - 0.75) lv++; }
      if (small && lv < 1) lv = 1;
      root.classList.toggle('small', small);
      if (root._lv !== lv) { root._lv = lv; root.classList.toggle('tight', lv > 0); root.classList.toggle('xs', lv > 1); order.forEach(b => { b._w = 0; }); }
      const g = [{ half: 13, th: 22, c: 10 }, { half: 12, th: 20, c: 9 }, { half: 11, th: 20, c: 8 }][lv];
      /* room a name needs around it, sideways and up/down: to stay where it is, to take a new place, to move to a better one.
         The gap between the three is what keeps a name from flipping while the land sways */
      const KEEP = [2, 0], NEW = [6, 1.5], BACK = [10, 2.5];
      const hit = (q, p, m) => q[0] - m[0] < p[2] && q[2] + m[0] > p[0] && q[1] - m[1] < p[3] && q[3] + m[1] > p[1];
      const dots = live.map(b => [b._p.x - g.half, b._p.y - g.half, b._p.x + g.half, b._p.y + g.half, b]);
      const youBox = tagBox(tagYou, 'you'), placed = [tagBox(tagStart, 'start'), youBox, tagBox(tagGoal, 'goal')].filter(Boolean);
      if (tagYou._p) {                                                                                               // the marker itself; the stop it stands on keeps its own name
        const mine = live.find(b => b._i >= 0 && Math.abs(b._p.x - tagYou._p.x) < 14 && Math.abs(b._p.y - tagYou._p.y) < 14);
        placed.push([tagYou._p.x - 9, tagYou._p.y - 9, tagYou._p.x + 9, tagYou._p.y + 9, mine || null]);
        if (mine && youBox) youBox[2] -= 6;                    // "You" and that stop's name read as one line, side by side
      }
      if (tagGoal._p) {                                          // the very middle of the basin stays clear. The last stop sits right at its rim: its own name still fits beside it
        const gy = tagGoal._p.y, last = byId[main[N - 1].id]._p, near = last && Math.abs(last.x - tagGoal._p.x) < 40 && last.y < gy;
        placed.push([tagGoal._p.x - 10, near ? Math.min(gy + 6, Math.max(gy - 4, last.y + g.half + 1.6)) : gy - 4, tagGoal._p.x + 10, gy + 8]);
      }
      if (!root.classList.contains('used')) placed.push([W / 2 - 128, 8, W / 2 + 128, 46]);                         // the hint at the top
      else if (focused) placed.push([8, 8, 136, 52]);                                                               // the button that shows the whole path again
      const dirOf = {};
      const inFrame = q => q[0] > 4 && q[2] < W - 4 && q[1] > 4 && q[3] < H - 4;
      const freeFor = function (b, k, m) {
        const q = boxOf(b, k, g);
        return inFrame(q) && !placed.some(p => p[4] !== b && hit(q, p, m)) && !dots.some(d => d[4] !== b && hit(q, d, m));
      };
      live.forEach(function (b) {
        if (!b._w) measure(b);
        const r = rank(b), cur = fresh ? null : (b._c || null);
        const wish = wishes(b, b._i >= 0 ? (dirOf[b._i - 1] || dirOf[b._i + 1] || null) : null);
        let pick = null;
        if (cur && freeFor(b, cur, KEEP)) {
          pick = cur;                                           // a name stays where it is while the land turns…
          for (let i = 0; i < wish.order.length; i++) {         // …and moves to a clearly better place only once that place is clearly free
            const k = wish.order[i];
            if (wish.score[k] < wish.score[cur] + 0.2) break;
            if (freeFor(b, k, BACK)) { pick = k; break; }
          }
        } else {
          for (let i = 0; i < wish.order.length && !pick; i++) if (freeFor(b, wish.order[i], NEW)) pick = wish.order[i];
        }
        const show = (!!pick && tidy) || r >= 5;
        if (!pick) pick = boxOf(b, 'E', g)[2] > W - 4 ? 'W' : 'E';
        seat(b, pick, show, g);
        if (show) { placed.push(boxOf(b, pick, g).concat([b])); if (b._i >= 0) dirOf[b._i] = DIR[pick]; }
      });
      /* in the tidy layout at rest, a name that found no place asks the one name in its way to step aside */
      if (fresh) live.forEach(function (h) {
        if (h._c) return;
        const ks = wishes(h, null).order;
        for (let i = 0; i < ks.length; i++) {
          const k = ks[i], q = boxOf(h, k, g);
          if (!inFrame(q) || dots.some(d => d[4] !== h && hit(q, d, NEW))) continue;
          const block = placed.filter(p => hit(q, p, NEW));
          if (block.length !== 1 || !block[0][4] || rank(block[0][4]) >= 5) continue;
          const n = block[0][4], at = placed.indexOf(block[0]);
          placed.splice(at, 1, q.concat([h]));                              // try it: this name takes the place…
          const alt = wishes(n, null).order.find(k2 => k2 !== n._c && freeFor(n, k2, NEW));
          if (alt) { seat(n, alt, true, g); placed.push(boxOf(n, alt, g).concat([n])); seat(h, k, true, g); return; }
          placed.splice(at, 1, block[0]);                                   // …the other has nowhere else to go: leave things as they were
        }
      });
    }
    function layout() {
      if (!inst || !root) return;
      const W = root.clientWidth, H = root.clientHeight;
      /* the numbered dot sits on its stop, just clear of the ground, so it is still on the stop when you zoom in */
      main.forEach(function (s, i) { put(byId[s.id], call(inst, 'projectStop', i, 0.15), W, H); });
      sides.forEach(function (s, k) { put(byId[s.id], call(inst, 'projectSide', k, 0.15), W, H); });
      put(tagStart, call(inst, 'projectStart') || call(inst, 'project', 0, 0), W, H);
      put(tagGoal, call(inst, 'projectGoal') || call(inst, 'project', 1, 0), W, H);
      put(tagYou, call(inst, 'projectYou', 0.46), W, H);
      if (tagGoal._p) {
        const gw = tagGoal._w || 180, flip = tagGoal._p.x + 22 + gw > W - 6, over = flip ? Math.max(0, 6 - (tagGoal._p.x - 22 - gw)) : 0;
        tagGoal.classList.toggle('flip', flip);
        if (tagGoal._over !== over) { tagGoal._over = over; tagGoal.style.setProperty('--nudge', over.toFixed(0) + 'px'); }      // a narrow screen: slide it back inside the frame
        /* the last stops stand at the rim of the basin: the goal label slides down (or up) clear of a stop it would lie on.
           It moves in steps of 4 px and stays put while the stop is near, so it does not twitch as the land sways */
        const gh = tagGoal._h || 38, x0 = flip ? tagGoal._p.x - 22 - gw + over : tagGoal._p.x + 22, top = tagGoal._p.y - 18, cur = tagGoal._drop || 0, pad = 15, wide = cur ? 5 : 0;
        let down = -99, up = -99;
        main.forEach(function (s) {
          const p = byId[s.id]._p;
          if (!p || p.x + pad + wide <= x0 || p.x - pad - wide >= x0 + gw || p.y + pad + wide <= top || p.y - pad - wide >= top + gh) return;
          down = Math.max(down, p.y + pad - top); up = Math.max(up, top + gh - (p.y - pad));
        });
        let drop = 0;
        if (cur > 0 && down > cur - 9 && down <= cur) drop = cur;
        else if (cur < 0 && up > -cur - 9 && up <= -cur) drop = cur;
        else if (down > 0 && down <= 28 && top + gh + Math.ceil(down / 4) * 4 < H - 4) drop = Math.ceil(down / 4) * 4;
        else if (up > 0 && up <= 28 && top - Math.ceil(up / 4) * 4 > 4) drop = -Math.ceil(up / 4) * 4;
        if (cur !== drop) { tagGoal._drop = drop; tagGoal.style.setProperty('--drop', drop + 'px'); }
      }
      const now = performance.now();
      if (now - frame > 160) { frame = now; declutter(W, H); }
    }
    function focusStop(id) {
      if (!inst) return;
      const b = byId[id];
      if (!b) return;
      const i = b._i >= 0 ? b._i : (sideSpec[b._k] || { after: 0 }).after;
      call(inst, 'focus', i);
      focused = true;
      U.$('#stage-reset').hidden = false;
    }
    function pick(id, el) {
      root.classList.add('used');
      if (onPick) onPick(id, el);
      focusStop(id);
    }
    function mount(pickFn) {
      onPick = pickFn;
      root = U.$('#stage3d'); canvas = U.$('#stage-canvas'); host = U.$('#stage-chips');
      if (!root || !canvas || inst) return !!inst;
      inst = make(canvas, 'stage');
      if (!inst) { failed = true; return false; }
      build();
      call(inst, 'setInsets', { top: 64, right: 0, bottom: 0, left: 0 });      // headroom, so the first stops are not under the frame corner
      inst.onFrame = layout;
      inst.onPick = function (i) { const s = main[i]; if (s) pick(s.id, byId[s.id]); };
      canvas.addEventListener('pointerdown', function () { root.classList.add('used', 'is-drag'); });
      window.addEventListener('pointerup', function () { root.classList.remove('is-drag'); });
      U.$('#stage-reset').addEventListener('click', function () { call(inst, 'focus', null); focused = false; U.$('#stage-reset').hidden = true; });
      host.addEventListener('keydown', function (e) {
        const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key], i = order.indexOf(document.activeElement);
        if (!step || i < 0) return;
        e.preventDefault();
        order[U.clamp(i + step, 0, order.length - 1)].focus();
      });
      if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { order.forEach(b => { b._w = 0; }); });
      return true;
    }
    function update(m, selId) {
      model = m; sel = selId;
      if (!inst) return;
      call(inst, 'setStates', statesOf(m));
      call(inst, 'setProgress', progressT(m));
      m.skills.forEach(function (s) {
        const b = byId[s.id];
        if (!b) return;
        b.classList.remove('is-done', 'is-now', 'is-next', 'is-later', 'is-side');
        b.classList.add('is-' + s.state);
        const on = String(s.id === selId);
        if (b.getAttribute('aria-pressed') !== on) { b.setAttribute('aria-pressed', on); b._w = 0; }      // the picked stop also shows its count, so it is wider
        const meta = s.complete ? 'done' : s.done + '/' + s.total;
        const el = b.querySelector('.c-meta');
        if (el.textContent !== meta) { el.textContent = meta; b.querySelector('.ct-meta').textContent = meta; b._w = 0; }
        const word = { done: 'done', now: 'you are here', next: 'next', later: 'later', side: 'runs beside the main path' }[s.state];
        b.setAttribute('aria-label', 'Step ' + s.n + ', ' + s.name + ', ' + s.done + ' of ' + s.total + ' topics, ' + word);
      });
      tagGoal.querySelector('span span').textContent = m.allDone ? 'You are here.' : 'Target ' + U.fmt(D.target, 'short') + ' · ' + U.plural(Math.max(0, m.daysLeft), 'day') + ' left';
    }
    return { mount: mount, update: update, focusStop: focusStop, chip: id => byId[id] || null, get: () => inst, isFocused: () => focused };
  })();

  /* ============================== which view is on ============================== */
  const path = J.path = {};
  let pickFn = null, model = null, sel = null, mode = 'flat';

  /* show the view the page is in (nothing is built here) */
  function show() {
    U.$('#stage3d').hidden = mode !== '3d';
    U.$('#map-stage').hidden = mode === '3d';
    const seg = U.$('#path-view');
    seg.hidden = !glOn();
    U.$$('#path-view button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.path === mode)));
  }
  function apply() {
    const want = glOn() && viewPref === '3d' ? '3d' : 'flat';
    if (want === '3d' && !stage.get() && !stage.mount(pickFn)) { mode = 'flat'; } else mode = want;
    show();
    if (model) path.update(model, sel);
  }

  path.glCan = glCan;
  path.glOn = glOn;
  path.mode = () => mode;
  /* The path starts in three steps, so the page can start in steps too (js/app.js):
     init: everything light. The page is whole after it, only without its 3D land.
     mountHero: the land behind the top of the page.   open: the model view of the path. */
  path.init = function (pick) {
    pickFn = pick;
    J.map.init(pick);
    U.$('#path-view').addEventListener('click', function (e) {
      const b = e.target.closest('button[data-path]');
      if (!b || b.dataset.path === mode) return;
      viewPref = b.dataset.path === 'flat' ? 'flat' : '3d';
      try { localStorage.setItem('mlj:pathview', viewPref); } catch (err) { /* fine */ }
      apply();
      J.fx.sound('soft');
    });
    mode = glOn() && viewPref === '3d' ? '3d' : 'flat';       // the view the page will be in, so the flat map is not drawn first only to be swapped
    show();
  };
  path.mountHero = function () { hero.mount(); if (model) hero.update(model); };
  path.open = function () { apply(); };
  /* kept when the 3D views that are on have drawn their first picture (the loading screen waits for it, up to a limit) */
  path.ready = function () { return Promise.all([hero.get(), stage.get()].filter(Boolean).map(v => v.ready).filter(Boolean)); };
  path.update = function (m, selId) {
    model = m; sel = selId;
    hero.update(m);
    if (mode === '3d') stage.update(m, selId); else J.map.update(m, selId);
  };
  /* the element that stands for a skill in the view that is showing */
  path.node = id => (mode === '3d' ? stage.chip(id) : U.$('#node-' + id));
  /* bring a skill into view (search, the plan chart, the ticket) */
  path.reveal = function (id) {
    if (mode === '3d') {
      U.$('#stage3d').scrollIntoView({ block: 'center', behavior: U.reduced() ? 'auto' : 'smooth' });
      stage.focusStop(id);
    } else {
      const node = U.$('#node-' + id);
      if (node) node.scrollIntoView({ block: 'center', behavior: U.reduced() ? 'auto' : 'smooth' });
    }
  };
  /* a ring of light runs across the land: from a stop when its topic is ticked, from you otherwise */
  path.pulse = function (skillId) {
    call(hero.get(), 'pulse', 'you');
    const inst = stage.get();
    if (!inst || mode !== '3d') return;
    const i = skillId ? main.findIndex(s => s.id === skillId) : -1;
    call(inst, 'pulse', i >= 0 ? i : 'you');
  };
  path.setGL = function (on) {
    glPref = !!on;
    try { localStorage.setItem('mlj:gl', glPref ? 'on' : 'off'); } catch (e) { /* fine */ }
    if (glOn()) hero.mount(); else hero.unmount();
    apply();
    if (model) hero.update(model);
  };
  path.refreshTheme = function () { call(hero.get(), 'refreshTheme'); call(stage.get(), 'refreshTheme'); };
  path.setMotion = function (on) { call(hero.get(), 'setMotion', !!on); call(stage.get(), 'setMotion', !!on); };
  path.intro = function () { call(hero.get(), 'steady'); call(stage.get(), 'steady'); hero.intro(); };
  /* a phone's tilt moves the hero camera (see tilt, above). tiltState: 'on', 'off', 'quiet' (no tilt numbers arrive here) or 'blocked' (the person said no) */
  path.tiltCan = function () { return tilt.can() && !!hero.get(); };
  path.tiltState = function () { return tilt.state(); };
  path.setTilt = function (on) { return tilt.set(!!on); };
  path.onTilt = null;                                     // the settings set this, to hear when the answer above changes
  tilt.start();
})();
