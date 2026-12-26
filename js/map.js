/* The centrepiece: a contour map with the path running down the valley to the goal.
   The ground is a real height field, cut into contour bands with marching squares,
   so it is drawn fresh for whatever width the page has. */
(function () {
  const J = window.J, U = J.u, D = J.data;
  const map = J.map = {};
  const LEVELS = [1.08, 0.94, 0.80, 0.67, 0.54, 0.42, 0.30, 0.19, 0.09];   // band edges, far -> near the goal
  const CELL = 6, PAD = 18;

  let geo = null, model = null, selected = null, onPick = null;
  let routeDone = null, you = null;
  let drawn = 0, anim = 0, revealed = false, resizeTimer = 0;
  let obst = null, tagSize = null;          // label and node boxes the YOU tag must not cover

  /* ---------- where everything sits, for a map W pixels wide ---------- */
  function layout(W) {
    const main = D.skills.filter(s => s.track !== 'side');
    const n = main.length, top = 172, gap = 102, cx = W / 2;
    const ampMax = Math.min(152, W * 0.27), ampMin = Math.max(58, W * 0.16);
    const pts = main.map((s, i) => {
      const t = i / (n - 1), side = i % 2 ? 1 : -1;
      return { id: s.id, n: s.n, i: i, side: side, x: Math.round(cx + side * (ampMax + (ampMin - ampMax) * t)), y: top + i * gap };
    });
    const start = { x: Math.round(cx + ampMax * 0.22), y: 64 };
    const goal = { x: cx, y: top + (n - 1) * gap + 156 };
    /* side skills sit on the empty half of a row, opposite that row's node */
    const rowOf = { math: 'sql', projects: 'mlops' };
    const sats = D.skills.filter(s => s.track === 'side').map((s, k) => {
      const row = pts.find(p => p.id === rowOf[s.id]) || pts[2 + k * 4];
      return { id: s.id, n: s.n, i: row.i, sat: true, side: -row.side, x: Math.round(cx - row.side * Math.min(ampMax * 0.95, W / 2 - 44)), y: row.y };
    });
    return { W: W, H: goal.y + 168, cx: cx, pts: pts, sats: sats, start: start, goal: goal };
  }

  /* ---------- the ground: 0 at the goal, about 1 at the top ---------- */
  function fieldFn(g) {
    const W = g.W, H = g.H, gx = g.goal.x, gy = g.goal.y, span = gy - 6;
    const bumps = [
      { x: W * 0.15, y: 86, sx: 46, sy: 42, h: -0.30 },            // a small hollow near the start: a local minimum
      { x: W * 0.96, y: H * 0.17, sx: 84, sy: 150, h: 0.17 },
      { x: W * 0.02, y: H * 0.42, sx: 78, sy: 170, h: 0.19 },
      { x: W * 0.99, y: H * 0.62, sx: 74, sy: 150, h: 0.16 },
      { x: W * 0.05, y: H * 0.80, sx: 64, sy: 110, h: 0.13 }
    ];
    return function (x, y) {
      const up = gy - y;
      const ny = up >= 0 ? up / span : -up / 200;
      const widen = 0.95 + 0.42 * Math.min(1.1, Math.max(0, ny));
      const dx = (x - gx) / (W * 0.5) / widen;
      let f = Math.sqrt(dx * dx * 0.85 + ny * ny);
      f += 0.03 * Math.sin(x * 0.019 + 1.1) * Math.cos(y * 0.0085 + 0.4) + 0.022 * Math.sin(y * 0.021 + x * 0.006);
      for (let i = 0; i < bumps.length; i++) {
        const b = bumps[i], ex = (x - b.x) / b.sx, ey = (y - b.y) / b.sy;
        f += b.h * Math.exp(-(ex * ex + ey * ey));
      }
      return f;
    };
  }
  function sampleField(g) {
    const f = fieldFn(g);
    const nx = Math.ceil((g.W + PAD * 2) / CELL) + 1, ny = Math.ceil((g.H + PAD * 2) / CELL) + 1;
    const v = new Float32Array(nx * ny);
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) v[j * nx + i] = f(i * CELL - PAD, j * CELL - PAD);
    return { v: v, nx: nx, ny: ny };
  }

  /* ---------- marching squares: closed rings around every region where the field <= level ---------- */
  function isoRings(F, level) {
    const v = F.v, nx = F.nx, ny = F.ny, S = nx + 2;
    const val = (i, j) => (i < 0 || j < 0 || i >= nx || j >= ny ? 1e9 : v[j * nx + i]);     // outside the grid counts as high ground
    const hKey = (i, j) => ((j + 1) * S + (i + 1)) * 2;          // edge (i,j)-(i+1,j)
    const vKey = (i, j) => ((j + 1) * S + (i + 1)) * 2 + 1;      // edge (i,j)-(i,j+1)
    const frac = (p, q) => U.clamp((level - p) / (q - p), 0, 1); // where the level is crossed, going from p to q
    const links = new Map(), pos = new Map();
    const link = (a, b) => {
      if (!links.has(a)) links.set(a, []);
      if (!links.has(b)) links.set(b, []);
      links.get(a).push(b); links.get(b).push(a);
    };
    for (let j = -1; j < ny; j++) {
      for (let i = -1; i < nx; i++) {
        const a = val(i, j), b = val(i + 1, j), c = val(i + 1, j + 1), d = val(i, j + 1);
        const A = a <= level, B = b <= level, C = c <= level, Dn = d <= level;
        const code = (A ? 8 : 0) | (B ? 4 : 0) | (C ? 2 : 0) | (Dn ? 1 : 0);
        if (code === 0 || code === 15) continue;
        const T = hKey(i, j), Bt = hKey(i, j + 1), L = vKey(i, j), R = vKey(i + 1, j);
        if (A !== B && !pos.has(T)) pos.set(T, [i + frac(a, b), j]);
        if (Dn !== C && !pos.has(Bt)) pos.set(Bt, [i + frac(d, c), j + 1]);
        if (A !== Dn && !pos.has(L)) pos.set(L, [i, j + frac(a, d)]);
        if (B !== C && !pos.has(R)) pos.set(R, [i + 1, j + frac(b, c)]);
        switch (code) {
          case 1: case 14: link(L, Bt); break;
          case 2: case 13: link(Bt, R); break;
          case 4: case 11: link(T, R); break;
          case 8: case 7: link(T, L); break;
          case 3: case 12: link(L, R); break;
          case 6: case 9: link(T, Bt); break;
          default: {                                              // 5 and 10: a saddle, decided by the middle
            const midIn = (a + b + c + d) / 4 <= level;
            if ((code === 10) === midIn) { link(T, R); link(L, Bt); } else { link(T, L); link(Bt, R); }
          }
        }
      }
    }
    const rings = [], seen = new Set();
    links.forEach(function (_, first) {
      if (seen.has(first)) return;
      const ring = [];
      let prev = -1, k = first;
      while (k !== undefined && !seen.has(k)) {
        seen.add(k);
        ring.push(pos.get(k));
        const nb = links.get(k), next = nb[0] !== prev ? nb[0] : nb[1];
        prev = k; k = next;
      }
      if (ring.length > 3) rings.push(ring);
    });
    return rings;
  }
  function pathOf(rings) {
    let d = '';
    rings.forEach(function (ring) {
      /* one round of corner cutting takes the grid steps out of the line */
      const out = [];
      for (let i = 0; i < ring.length; i++) {
        const p = ring[i], q = ring[(i + 1) % ring.length];
        out.push([p[0] * 0.75 + q[0] * 0.25, p[1] * 0.75 + q[1] * 0.25], [p[0] * 0.25 + q[0] * 0.75, p[1] * 0.25 + q[1] * 0.75]);
      }
      d += 'M' + out.map(p => (p[0] * CELL - PAD).toFixed(1) + ' ' + (p[1] * CELL - PAD).toFixed(1)).join('L') + 'Z';
    });
    return d;
  }

  /* ---------- the path: one smooth line through start, every main node, and the goal ---------- */
  function route(g) {
    const P = [g.start].concat(g.pts, [g.goal]), k = 0.25, r = v => Math.round(v * 10) / 10;
    const segs = [];
    for (let i = 0; i < P.length - 1; i++) {
      const p0 = P[i - 1] || P[i], p1 = P[i], p2 = P[i + 1], p3 = P[i + 2] || P[i + 1];
      segs.push('C' + r(p1.x + (p2.x - p0.x) * k) + ' ' + r(p1.y + (p2.y - p0.y) * k) + ' ' + r(p2.x - (p3.x - p1.x) * k) + ' ' + r(p2.y - (p3.y - p1.y) * k) + ' ' + p2.x + ' ' + p2.y);
    }
    const head = 'M' + P[0].x + ' ' + P[0].y;
    return { head: head, segs: segs, d: head + segs.join('') };
  }

  function nodeEl(p) {
    const s = D.skills.find(x => x.id === p.id);
    const btn = U.h('button', { type: 'button', id: 'node-' + p.id, class: 'node ' + (p.sat ? 'sat' : p.side < 0 ? 'lab-r' : 'lab-l'), 'aria-pressed': 'false', data: { skill: p.id }, style: { left: p.x + 'px', top: p.y + 'px', '--i': p.i } },
      U.h('span', { class: 'disc' },
        U.s('svg', { class: 'ring', viewBox: '0 0 64 64', 'aria-hidden': 'true' },
          U.s('circle', { class: 'ring-bg', cx: 32, cy: 32, r: 29 }),
          U.s('circle', { class: 'ring-fg', cx: 32, cy: 32, r: 29, pathLength: 100, 'stroke-dasharray': '0 100' })),
        U.h('span', { class: 'num', text: String(s.n) }),
        U.h('span', { class: 'done-mark' }, U.icon('check', 26))),
      U.h('span', { class: 'lab' }, U.h('b', { class: 'lab-name', text: s.short }), U.h('span', { class: 'lab-meta' })));
    btn.addEventListener('click', function () { if (onPick) onPick(p.id, btn); });
    return btn;
  }

  /* build (or rebuild for a new width). Returns true when it drew. */
  function build() {
    const stage = U.$('#map-stage'), svg = U.$('#map-svg'), host = U.$('#map-nodes');
    if (!stage || !svg || !host) return false;
    const W = Math.round(U.clamp(stage.parentElement.clientWidth, 300, 600));
    if (geo && geo.W === W) return false;
    const g = geo = layout(W);
    obst = null;
    stage.style.width = W + 'px';
    stage.style.height = g.H + 'px';
    svg.setAttribute('viewBox', '0 0 ' + W + ' ' + g.H);
    svg.setAttribute('width', W);
    svg.setAttribute('height', g.H);
    svg.textContent = '';
    host.textContent = '';

    const F = sampleField(g);
    svg.append(U.s('defs', null, U.s('clipPath', { id: 'map-clip' }, U.s('rect', { x: 0, y: 0, width: W, height: g.H, rx: 28, ry: 28 }))));
    const bands = U.s('g', { class: 'bands', 'clip-path': 'url(#map-clip)' });
    bands.append(U.s('rect', { class: 'band b0', x: 0, y: 0, width: W, height: g.H }));
    LEVELS.forEach(function (lv, i) { bands.append(U.s('path', { class: 'band b' + (i + 1), d: pathOf(isoRings(F, lv)), 'fill-rule': 'evenodd', style: { '--i': i } })); });
    const fine = U.s('g', { class: 'fine', 'clip-path': 'url(#map-clip)' });
    for (let i = 0; i < LEVELS.length - 1; i++) fine.append(U.s('path', { d: pathOf(isoRings(F, (LEVELS[i] + LEVELS[i + 1]) / 2)) }));
    svg.append(bands, fine);

    const r = route(g);
    routeDone = U.s('path', { class: 'route-done', d: r.d });
    svg.append(U.s('path', { class: 'route-bed', d: r.d }), U.s('path', { class: 'route-todo', d: r.d }), routeDone);
    /* how far along the line each node is */
    const probe = U.s('path', { d: r.head });
    svg.append(probe);
    g.Ls = [];
    let acc = r.head;
    r.segs.forEach(function (seg) { acc += seg; probe.setAttribute('d', acc); g.Ls.push(probe.getTotalLength()); });
    probe.remove();
    g.total = g.Ls[g.Ls.length - 1];

    svg.append(
      U.s('g', { class: 'goal', transform: 'translate(' + g.goal.x + ' ' + g.goal.y + ')' },
        U.s('circle', { class: 'goal-wave', r: 26 }), U.s('circle', { class: 'goal-r3', r: 46 }), U.s('circle', { class: 'goal-r2', r: 29 }), U.s('circle', { class: 'goal-core', r: 13 })),
      U.s('circle', { class: 'start-dot', cx: g.start.x, cy: g.start.y, r: 6 }));

    host.append(U.h('div', { class: 'map-start', style: { left: g.start.x + 'px', top: g.start.y + 'px' } }, U.h('b', { text: 'Start' }), U.h('span', { text: U.fmt(D.start, 'full') })));
    host.append(U.h('div', { class: 'map-hollow', style: { left: Math.round(W * 0.15) + 'px', top: '86px' }, tabindex: '0', data: { tip: 'A local minimum: it looks like the bottom, but it is not the goal. Watching without practising lives here.' } }, 'local minimum'));
    g.pts.concat(g.sats).sort((a, b) => a.n - b.n).forEach(p => host.append(nodeEl(p)));
    /* the marker sits above the labels, so it is never hidden */
    you = U.h('div', { class: 'you', 'aria-hidden': 'true' }, U.h('i', { class: 'you-pulse' }), U.h('i', { class: 'you-dot' }), U.h('b', { class: 'you-tag', text: 'YOU' }));
    host.append(you);
    host.append(U.h('div', { class: 'map-goal', style: { left: g.goal.x + 'px', top: (g.goal.y + 62) + 'px' } }, U.h('b', { text: D.goal }), U.h('span', { id: 'goal-sub' })));
    return true;
  }

  function place(len) {
    if (!geo || !routeDone) return;
    drawn = len;
    routeDone.setAttribute('stroke-dasharray', len.toFixed(1) + ' ' + (geo.total + 20).toFixed(1));
    const p = routeDone.getPointAtLength(len);
    you.style.transform = 'translate(' + p.x.toFixed(1) + 'px,' + p.y.toFixed(1) + 'px)';
    placeTag(p, routeDone.getPointAtLength(Math.min(geo.total, len + 14)));
  }
  function boxes() {
    const host = U.$('#map-nodes'), base = host.getBoundingClientRect();
    return U.$$('.lab, .disc, .map-start, .map-goal', host).map(function (el) {
      const r = el.getBoundingClientRect();
      return [r.left - base.left - 3, r.top - base.top - 3, r.right - base.left + 3, r.bottom - base.top + 3];
    });
  }
  /* the YOU tag takes the first free spot: beside the line first, never on a label or a node */
  function placeTag(p, ahead) {
    const tag = you.lastChild, stage = U.$('#map-stage');
    if (!tagSize || !tagSize[0]) tagSize = [tag.offsetWidth, tag.offsetHeight];
    const w = tagSize[0] || 38, h = tagSize[1] || 17, sx = ahead.x >= p.x ? -1 : 1;
    const dx = 13 + w / 2, dy = 11 + h / 2;
    const spots = [[sx * dx, dy], [-sx * dx, -dy], [0, dy + 5], [0, -dy - 5], [sx * dx, -dy], [-sx * dx, dy]];
    let pick = spots[0];
    if (!stage.classList.contains('play')) {
      if (!obst) obst = boxes();
      const free = spots.find(function (s) {
        const x0 = p.x + s[0] - w / 2, y0 = p.y + s[1] - h / 2, x1 = x0 + w, y1 = y0 + h;
        if (x0 < 4 || y0 < 4 || x1 > geo.W - 4 || y1 > geo.H - 4) return false;
        return !obst.some(o => x0 < o[2] && x1 > o[0] && y0 < o[3] && y1 > o[1]);
      });
      if (free) pick = free;
    }
    tag.style.transform = 'translate(' + (pick[0] - w / 2).toFixed(1) + 'px,' + (pick[1] - h / 2).toFixed(1) + 'px)';
  }
  function animateTo(to) {
    cancelAnimationFrame(anim);
    const from = drawn, dist = Math.abs(to - from);
    if (U.reduced() || document.hidden || dist < 0.5) { place(to); return; }
    const dur = U.clamp(dist * 2.4, 520, 2000), t0 = performance.now();
    const step = function (now) {
      const k = Math.max(0, Math.min(1, (now - t0) / dur));
      place(from + (to - from) * U.easeInOut(k));
      if (k < 1) anim = requestAnimationFrame(step);
    };
    anim = requestAnimationFrame(step);
  }
  /* the marker stays visibly between two nodes: it leaves one as soon as it is done and
     reaches the next only when every topic there is ticked */
  function targetLen(m) {
    const g = geo, i = m.routeIndex;
    if (i >= g.pts.length) return g.total;
    const a = i === 0 ? 0 : g.Ls[i - 1], b = g.Ls[i];
    return a + (b - a) * (0.24 + 0.56 * m.routeFrac);
  }

  map.update = function (m, sel) {
    model = m; selected = sel;
    const rebuilt = build();
    if (!geo) return;
    m.skills.forEach(function (s) {
      const el = U.$('#node-' + s.id);
      if (!el) return;
      el.classList.remove('is-done', 'is-now', 'is-next', 'is-later', 'is-side');
      el.classList.add('is-' + s.state);
      el.setAttribute('aria-pressed', String(s.id === sel));
      const fg = U.$('.ring-fg', el);
      fg.setAttribute('stroke-dasharray', (s.pct * 100).toFixed(1) + ' 100');
      fg.style.opacity = s.pct > 0 ? '1' : '0';
      U.$('.lab-meta', el).textContent = s.complete ? 'done' : s.done + '/' + s.total + (s.track === 'side' ? '' : ' · ' + U.span(s.row.cap));
      const stateWord = { done: 'done', now: 'you are here', next: 'next', later: 'later', side: 'runs beside the main path' }[s.state];
      el.setAttribute('aria-label', 'Step ' + s.n + ', ' + s.name + ', ' + s.done + ' of ' + s.total + ' topics, ' + stateWord);
    });
    const sub = U.$('#goal-sub');
    if (sub) sub.textContent = m.allDone ? 'You are here.' : 'Target ' + U.fmt(D.target, 'short') + ' ' + D.target.slice(0, 4) + ' · ' + U.plural(Math.max(0, m.daysLeft), 'day') + ' left';
    obst = null;                              // label text may have changed width
    const to = targetLen(m);
    if (rebuilt || !revealed) place(to); else animateTo(to);
  };

  map.init = function (pick) {
    onPick = pick;
    const stage = U.$('#map-stage'), host = U.$('#map-nodes');
    if (!stage) return;
    /* draw the line in the first time the map comes into view */
    if ('IntersectionObserver' in window) {
      const io = new IntersectionObserver(function (entries) {
        if (!entries.some(e => e.isIntersecting) || revealed) return;
        revealed = true;
        io.disconnect();
        if (!geo || !model || U.reduced()) return;
        stage.classList.add('play');
        setTimeout(function () { stage.classList.remove('play'); obst = null; place(drawn); }, 2600);
        const to = targetLen(model);
        place(0);
        setTimeout(() => animateTo(to), 350);
      }, { rootMargin: '0px 0px 12% 0px' });
      io.observe(stage);
    } else revealed = true;
    if ('ResizeObserver' in window) {
      new ResizeObserver(function () {
        clearTimeout(resizeTimer);
        resizeTimer = setTimeout(function () { if (model) map.update(model, selected); }, 160);
      }).observe(stage.parentElement);
    }
    /* arrow keys walk the path */
    host.addEventListener('keydown', function (e) {
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
      const nodes = U.$$('.node', host), i = nodes.indexOf(document.activeElement);
      if (i < 0) return;
      e.preventDefault();
      const next = nodes[U.clamp(i + (e.key === 'ArrowDown' ? 1 : -1), 0, nodes.length - 1)];
      if (next) next.focus();
    });
    U.tips(host, '.map-hollow', el => el.dataset.tip);
    /* the real fonts change label sizes: measure again once they are in */
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { obst = null; tagSize = null; if (geo && routeDone) place(drawn); });
  };
})();
