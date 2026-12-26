/* The training curve: topics left to learn, falling over time like a loss curve.
   One solid line for what is done, the same line dashed for the forecast,
   and a dotted straight line from the start to the target date. */
(function () {
  const J = window.J, U = J.u, D = J.data;
  const curve = J.curve = {};
  let data = null, played = false, geo = null, timer = 0;

  /* ---------- the numbers (days are counted from the start date) ---------- */
  function build(m) {
    const idx = iso => U.diff(iso, D.start);
    const total = m.total, today = Math.max(0, idx(m.today)), target = Math.max(1, idx(D.target));
    const drops = {}, events = {};
    let early = 0;
    m.skills.forEach(function (s) {
      let last = -1;
      s.topics.forEach(function (t) {
        if (!t.done) return;
        const d = t.at ? U.clamp(idx(t.at), 0, today) : 0;
        if (d <= 0) early++; else drops[d] = (drops[d] || 0) + 1;
        if (d > last) last = d;
      });
      if (s.complete && last >= 0) (events[last] = events[last] || []).push({ name: s.short, done: true });
    });
    /* done so far: a step down on every day a topic was ticked */
    const actual = [[0, total - early]];
    let left = total - early;
    Object.keys(drops).map(Number).sort((a, b) => a - b).forEach(function (d) { left -= drops[d]; actual.push([d, left]); });

    /* forecast: every open skill loses its topics evenly across its planned days */
    const finish = Math.max(today, idx(m.finish));
    const open = m.skills.filter(s => !s.complete).map(function (s) {
      const a = Math.max(today, idx(s.row.start)), b = Math.max(a, idx(s.row.end));
      if (s.track !== 'side') (events[b] = events[b] || []).push({ name: s.short, done: false });
      return { rem: s.total - s.done, a: a, b: b };
    });
    const forecast = [];
    if (!m.allDone) {
      for (let d = today; d <= finish; d++) {
        let v = left;
        open.forEach(function (o) { v -= o.rem * U.clamp((d - o.a) / Math.max(1, o.b - o.a), 0, 1); });
        forecast.push([d, Math.max(0, v)]);
      }
      forecast[forecast.length - 1][1] = 0;
    }
    const span = Math.max(target, finish) + 6;
    const valueAt = function (d) {
      if (d <= today || !forecast.length) {
        let v = actual[0][1];
        for (let i = 1; i < actual.length && actual[i][0] <= d; i++) v = actual[i][1];
        return v;
      }
      return d >= finish ? 0 : forecast[d - today][1];
    };
    const planAt = d => total * (1 - U.clamp(d / target, 0, 1));
    return { total: total, today: today, target: target, finish: finish, span: span, left: left, actual: actual, forecast: forecast, events: events, valueAt: valueAt, planAt: planAt, allDone: m.allDone };
  }

  /* ---------- drawing ---------- */
  const r1 = v => Math.round(v * 10) / 10;
  function draw() {
    const host = U.$('#curve-plot'), svg = U.$('#curve-svg');
    if (!host || !svg || !data) return;
    const W = host.clientWidth, H = host.clientHeight;
    if (W < 60 || H < 60) return;                                   // hidden (table view)
    const d = data, narrow = W < 520;
    const mL = 34, mR = narrow ? 14 : 20, mT = 24, mB = 26;
    const X = v => mL + v / d.span * (W - mL - mR), Y = v => mT + (1 - v / d.total) * (H - mT - mB);
    geo = { W: W, H: H, mL: mL, mR: mR, mT: mT, mB: mB, X: X, Y: Y };
    svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
    svg.textContent = '';
    const txt = (x, y, s, cls, anchor) => U.s('text', { x: r1(x), y: r1(y), class: cls, 'text-anchor': anchor || 'start', text: s });
    const line = (x1, y1, x2, y2, cls) => U.s('line', { x1: r1(x1), y1: r1(y1), x2: r1(x2), y2: r1(y2), class: cls });

    svg.append(U.s('defs', null, U.s('linearGradient', { id: 'cv-fill', x1: 0, y1: 0, x2: 0, y2: 1 },
      U.s('stop', { offset: '0', style: { stopColor: 'var(--mark)', stopOpacity: '.3' } }), U.s('stop', { offset: '1', style: { stopColor: 'var(--mark)', stopOpacity: '0' } }))));

    /* grid: topics left on the side, months along the bottom */
    const step = d.total > 60 ? 20 : d.total > 24 ? 10 : 5, grid = U.s('g', { 'aria-hidden': 'true' });
    for (let v = 0; v <= d.total; v += step) grid.append(line(mL, Y(v), W - mR, Y(v), 'cv-grid'), txt(mL - 8, Y(v) + 3.5, String(v), 'cv-axis', 'end'));
    const first = U.date(D.start);
    first.setDate(1);
    first.setMonth(first.getMonth() + 1);
    for (let k = 0; k < 40; k++) {
      const iso = U.iso(first), day = U.diff(iso, D.start);
      if (day > d.span) break;
      const x = X(day);
      if (x < W - mR - 24 && (!narrow || k % 2 === 0)) grid.append(txt(x + 4, H - 8, U.MON[first.getMonth()] + (first.getMonth() === 0 ? ' ' + String(first.getFullYear()).slice(2) : ''), 'cv-axis'));
      grid.append(line(x, H - mB, x, H - mB + 5, 'cv-grid'));
      first.setMonth(first.getMonth() + 1);
    }
    svg.append(grid);

    /* the straight line to the target */
    svg.append(U.s('path', { class: 'cv-plan', d: 'M' + r1(X(0)) + ' ' + r1(Y(d.total)) + 'L' + r1(X(d.target)) + ' ' + r1(Y(0)) }));

    /* done so far */
    let dA = 'M' + r1(X(0)) + ' ' + r1(Y(d.actual[0][1]));
    for (let i = 1; i < d.actual.length; i++) dA += 'H' + r1(X(d.actual[i][0])) + 'V' + r1(Y(d.actual[i][1]));
    dA += 'H' + r1(X(d.today));
    svg.append(U.s('path', { class: 'cv-area', fill: 'url(#cv-fill)', d: dA + 'V' + r1(Y(0)) + 'H' + r1(X(0)) + 'Z' }));

    /* forecast: the same line, dashed, with a small ring where each skill should end */
    if (d.forecast.length > 1) {
      svg.append(U.s('path', { class: 'cv-forecast', d: 'M' + d.forecast.map(p => r1(X(p[0])) + ' ' + r1(Y(p[1]))).join('L') }));
      Object.keys(d.events).map(Number).forEach(function (day) {
        if (day <= d.today || day >= d.finish || d.events[day].every(e => e.done)) return;
        svg.append(U.s('circle', { class: 'cv-dot hollow small', cx: r1(X(day)), cy: r1(Y(d.valueAt(day))), r: 3.2 }));
      });
    }
    const actual = U.s('path', { class: 'cv-actual', d: dA });
    svg.append(actual);

    /* today and the target date */
    const xt = X(d.today), xg = X(d.target), far = Math.abs(xg - xt) > 118;
    svg.append(line(xt, mT - 4, xt, H - mB, 'cv-rule'), line(xg, mT - 4, xg, H - mB, 'cv-rule target'));
    if (far) svg.append(txt(U.clamp(xt, mL + 18, W - mR - 18), mT - 10, 'Today', 'cv-label quiet', 'middle'));
    svg.append(txt(Math.min(xg, W - mR), mT - 10, 'Target ' + U.fmt(D.target, 'short'), 'cv-label quiet', xg > W - 140 ? 'end' : 'middle'));

    /* where you are now, and where the forecast lands */
    svg.append(U.s('circle', { class: 'cv-dot', cx: r1(xt), cy: r1(Y(d.left)), r: 5 }));
    const flip = xt > W - mR - 96;
    svg.append(txt(xt + (flip ? -11 : 11), Y(d.left) - 10, d.allDone ? 'All done' : d.left + ' left', 'cv-label', flip ? 'end' : 'start'));
    if (!d.allDone) {
      const xf = X(d.finish), label = 'Finish ' + U.fmt(U.addDays(D.start, d.finish), 'short'), wide = label.length * 6.9 + 10;
      const right = xf > W - mR - wide - 6;
      svg.append(U.s('circle', { class: 'cv-dot hollow', cx: r1(xf), cy: r1(Y(0)), r: 4.5 }));
      if (right) {
        /* no room on the right: the label sits to the left, lifted clear of both lines */
        const d0 = Math.max(0, d.finish - wide / ((W - mL - mR) / d.span));
        const top = Math.min(Y(d.valueAt(Math.floor(d0))), Y(d.planAt(d0)));
        svg.append(txt(xf - 9, Math.max(mT + 12, top - 9), label, 'cv-label', 'end'));
      } else svg.append(txt(xf + 9, Y(0) - 9, label, 'cv-label', 'start'));
    }

    /* hover layer */
    svg.append(U.s('line', { id: 'cv-cross', class: 'cv-cross', x1: 0, y1: mT - 4, x2: 0, y2: H - mB, visibility: 'hidden' }),
      U.s('circle', { id: 'cv-at', class: 'cv-dot', r: 4, visibility: 'hidden' }));

    const fig = U.$('#curve');
    if (fig.classList.contains('play')) { try { fig.style.setProperty('--len', String(Math.ceil(actual.getTotalLength()) + 2)); } catch (e) { /* fine */ } }
    svg.setAttribute('aria-label', d.allDone ? 'Training curve. Every topic is done.'
      : 'Training curve. ' + d.left + ' of ' + d.total + ' topics are left today. The forecast reaches zero on ' + U.fmt(U.addDays(D.start, d.finish), 'full') + '. The target is ' + U.fmt(D.target, 'full') + '.');
  }

  /* crosshair and tooltip: works for a mouse and for a finger */
  function hover(e) {
    const host = U.$('#curve-plot'), tip = U.$('#curve-tip'), cross = U.$('#cv-cross'), at = U.$('#cv-at');
    if (!geo || !data || !cross) return;
    const box = host.getBoundingClientRect(), g = geo, d = data;
    const px = e.clientX - box.left;
    const day = Math.round(U.clamp((px - g.mL) / (g.W - g.mL - g.mR), 0, 1) * d.span);
    const x = g.X(day), v = d.valueAt(day), past = day <= d.today;
    cross.setAttribute('x1', x); cross.setAttribute('x2', x); cross.setAttribute('visibility', 'visible');
    at.setAttribute('cx', x); at.setAttribute('cy', g.Y(v)); at.setAttribute('visibility', 'visible');
    at.setAttribute('class', 'cv-dot' + (past ? '' : ' hollow'));
    const row = (k, val) => U.h('p', null, U.h('span', { text: k }), U.h('span', { text: val }));
    tip.textContent = '';
    tip.append(U.h('b', { text: U.fmt(U.addDays(D.start, day), 'med') }),
      row(past ? 'Topics left' : 'Forecast', String(Math.round(v))),
      row('Straight line', String(Math.round(d.planAt(day)))));
    (d.events[day] || []).forEach(function (ev) { if (ev.done === past) tip.append(row(past ? 'Finished' : 'Should end', ev.name)); });
    tip.hidden = false;
    const tw = tip.offsetWidth;
    tip.style.transform = 'translate(' + Math.round(x + 14 + tw > g.W ? x - 14 - tw : x + 14) + 'px,' + Math.round(g.mT) + 'px)';
  }
  function leave() {
    const tip = U.$('#curve-tip'), cross = U.$('#cv-cross'), at = U.$('#cv-at');
    if (tip) tip.hidden = true;
    if (cross) cross.setAttribute('visibility', 'hidden');
    if (at) at.setAttribute('visibility', 'hidden');
  }

  /* the same numbers as a table: one row per month end */
  function table() {
    const tb = U.$('#curve-tbody'), d = data;
    if (!tb) return;
    tb.textContent = '';
    const cur = U.date(D.start);
    cur.setDate(1);
    for (let k = 0; k < 40; k++) {
      cur.setMonth(cur.getMonth() + 1);
      const end = new Date(cur.getTime());
      end.setDate(0);                                               // last day of the month before
      const iso = U.iso(end), day = U.diff(iso, D.start);
      if (day > d.span) break;
      const past = day <= d.today;
      tb.append(U.h('tr', null,
        U.h('th', { scope: 'row', text: U.fmt(iso, 'full') }),
        U.h('td', { class: 'num', text: String(Math.round(d.valueAt(day))) }),
        U.h('td', { class: 'num', text: String(Math.round(d.planAt(day))) }),
        U.h('td', { text: past ? 'Done so far' : 'Forecast' })));
    }
  }

  curve.render = function (m) {
    data = build(m);
    draw();
    table();
  };
  curve.redraw = draw;
  curve.init = function () {
    const host = U.$('#curve-plot'), fig = U.$('#curve');
    if (!host) return;
    host.addEventListener('pointermove', hover);
    host.addEventListener('pointerdown', hover);
    host.addEventListener('pointerleave', leave);
    host.addEventListener('pointercancel', leave);
    if ('ResizeObserver' in window) new ResizeObserver(function () { clearTimeout(timer); timer = setTimeout(draw, 80); }).observe(host);
    /* the line draws itself in the first time the chart is seen */
    if ('IntersectionObserver' in window && !U.reduced()) {
      const io = new IntersectionObserver(function (entries) {
        if (played || !entries.some(e => e.isIntersecting)) return;
        played = true;
        io.disconnect();
        fig.classList.add('play');
        draw();
        setTimeout(function () { fig.classList.remove('play'); }, 2600);
      }, { threshold: 0.35 });
      io.observe(host);
    }
  };
})();
