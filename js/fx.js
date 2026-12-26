/* Feedback: confetti, small sounds, counting numbers, toasts. All of it steps aside
   when the viewer asks for reduced motion. Sound is off until switched on. */
(function () {
  const J = window.J, U = J.u;
  const fx = J.fx = {};
  let cv = null, ctx = null, parts = [], raf = 0, dpr = 1;
  let ac = null, soundOn = false;

  function fit() {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = Math.round(window.innerWidth * dpr);
    cv.height = Math.round(window.innerHeight * dpr);
  }
  function palette() {
    const cs = getComputedStyle(document.documentElement);
    return ['--accent', '--spark', '--depth-4', '--depth-7', '--text'].map(v => cs.getPropertyValue(v).trim() || '#f4622a');
  }
  function frame() {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
    parts = parts.filter(p => p.life < p.ttl);
    for (const p of parts) {
      p.life++; p.vy += p.g; p.vx *= 0.986; p.x += p.vx; p.y += p.vy; p.rot += p.vr;
      ctx.globalAlpha = 1 - Math.pow(p.life / p.ttl, 3);
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot);
      if (p.shape === 0) { ctx.fillStyle = p.c; ctx.fillRect(-p.r, -p.r * 0.45, p.r * 2, p.r * 0.9); }
      else if (p.shape === 1) { ctx.fillStyle = p.c; ctx.beginPath(); ctx.arc(0, 0, p.r * 0.6, 0, 6.283); ctx.fill(); }
      else { ctx.strokeStyle = p.c; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.ellipse(0, 0, p.r, p.r * 0.7, 0, 0, 6.283); ctx.stroke(); }   // a little contour ring
      ctx.restore();
    }
    ctx.globalAlpha = 1;
    if (parts.length) raf = requestAnimationFrame(frame);
    else { raf = 0; ctx.clearRect(0, 0, window.innerWidth, window.innerHeight); cv.hidden = true; }      // an empty full-screen layer costs a phone on every frame: it is only there while it has something to show
  }

  fx.init = function () {
    cv = U.$('#fx');
    ctx = cv && cv.getContext ? cv.getContext('2d') : null;
    window.addEventListener('resize', () => { if (raf) fit(); });
  };

  /* burst(x, y, count, {angle, spread, speed}) in viewport pixels */
  fx.burst = function (x, y, n, o) {
    if (!ctx || U.reduced()) return;
    o = o || {};
    const pal = palette();
    const angle = o.angle == null ? -Math.PI / 2 : o.angle, spread = o.spread == null ? Math.PI * 2 : o.spread, speed = o.speed || 6;
    for (let i = 0; i < n; i++) {
      const a = angle + (Math.random() - 0.5) * spread, sp = speed * (0.35 + Math.random() * 0.95);
      parts.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, g: o.gravity == null ? 0.2 : o.gravity, r: 3 + Math.random() * 4.5, rot: Math.random() * 6.28, vr: (Math.random() - 0.5) * 0.45, c: pal[i % pal.length], life: 0, ttl: 46 + Math.random() * 46, shape: i % 3 });
    }
    if (!raf) { cv.hidden = false; fit(); raf = requestAnimationFrame(frame); }
  };
  fx.burstAt = function (el, n, o) {
    if (!el || !el.getBoundingClientRect) return;
    const r = el.getBoundingClientRect();
    fx.burst(r.left + r.width / 2, r.top + r.height / 2, n, o);
  };
  /* the big one: both lower corners fire inward */
  fx.party = function () {
    const w = window.innerWidth, h = window.innerHeight;
    fx.burst(0, h, 90, { angle: -Math.PI / 3.2, spread: 0.9, speed: 19, gravity: 0.28 });
    fx.burst(w, h, 90, { angle: -Math.PI + Math.PI / 3.2, spread: 0.9, speed: 19, gravity: 0.28 });
    setTimeout(() => fx.burst(w / 2, h * 0.35, 60, { speed: 9 }), 260);
  };

  /* a small "+20" that rises from where the action happened */
  fx.rise = function (el, text) {
    if (!el || U.reduced()) return;
    const r = el.getBoundingClientRect();
    const tag = U.h('span', { class: 'rise', text: text, style: { left: Math.round(r.left + r.width / 2) + 'px', top: Math.round(r.top) + 'px' } });
    document.body.append(tag);
    setTimeout(() => tag.remove(), 1100);
  };

  /* count(el, value, {fmt, dur}) : numbers roll to their new value.
     While the loading screen is up nothing rolls (nobody would see it): the numbers wait and roll as the page appears (flush). */
  const waiting = new Map();
  const loading = () => { const d = document.documentElement; return d.getAttribute('data-boot') === 'run' && !d.classList.contains('boot-leaving'); };
  fx.count = function (el, to, o) {
    if (!el) return;
    o = o || {};
    const fmt = o.fmt || (v => String(Math.round(v)));
    if (loading() && !U.reduced()) {
      waiting.set(el, [to, o]);
      if (typeof el._to !== 'number') el.textContent = fmt(0);
      return;
    }
    const from = typeof el._to === 'number' ? el._to : 0;
    el._to = to;
    cancelAnimationFrame(el._raf);
    if (U.reduced() || document.hidden || from === to) { el.textContent = fmt(to); return; }
    const t0 = performance.now(), dur = o.dur || 900;
    el.textContent = fmt(from);
    const step = now => {
      const k = Math.max(0, Math.min(1, (now - t0) / dur));      // a frame can carry a time from before the count began: never below zero
      el.textContent = fmt(from + (to - from) * U.easeOut(k));
      if (k < 1) el._raf = requestAnimationFrame(step);
    };
    el._raf = requestAnimationFrame(step);
  };
  fx.flush = function () {
    const list = Array.from(waiting);
    waiting.clear();
    list.forEach(function (w) { fx.count(w[0], w[1][0], w[1][1]); });
  };

  fx.toast = function (msg, kind) {
    const host = U.$('#toasts');
    if (!host) return;
    const t = U.h('div', { class: 'toast' + (kind ? ' ' + kind : '') }, U.icon(kind === 'win' ? 'spark' : kind === 'bad' ? 'warn' : 'check', 18), U.h('span', { text: msg }));
    host.append(t);
    setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 320); }, kind === 'win' ? 4600 : 3200);
  };

  /* ---- sound: tiny synth notes, only after a click, only if switched on ---- */
  function note(freq, t0, dur, type, gain) {
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = type || 'triangle';
    o.frequency.setValueAtTime(freq, t0);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain || 0.06, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(ac.destination);
    o.start(t0); o.stop(t0 + dur + 0.03);
  }
  fx.sound = function (name) {
    if (!soundOn) return;
    try {
      ac = ac || new (window.AudioContext || window.webkitAudioContext)();
      if (ac.state === 'suspended') ac.resume();
      const t = ac.currentTime + 0.01;
      if (name === 'tick') { note(660, t, 0.09); note(990, t + 0.06, 0.14); }
      else if (name === 'untick') note(300, t, 0.1, 'triangle', 0.04);
      else if (name === 'win') [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => note(f, t + i * 0.09, 0.26, 'triangle', 0.07));
      else if (name === 'flip') note(430, t, 0.05, 'sine', 0.035);
      else if (name === 'good') { note(587.33, t, 0.1); note(880, t + 0.08, 0.16); }
      else if (name === 'soft') note(520, t, 0.07, 'sine', 0.035);
    } catch (e) { /* audio refused: stay quiet */ }
  };
  fx.setSound = function (on) { soundOn = !!on; };
  fx.soundOn = function () { return soundOn; };
})();
