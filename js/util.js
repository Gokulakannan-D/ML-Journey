/* Small helpers: DOM building, dates, icons, tooltips. */
(function () {
  const J = window.J = window.J || {};
  const U = J.u = {};
  const SVG = 'http://www.w3.org/2000/svg';

  U.$ = (sel, root) => (root || document).querySelector(sel);
  U.$$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));

  function setAttrs(el, attrs) {
    if (!attrs) return;
    for (const k in attrs) {
      const v = attrs[k];
      if (v == null || v === false) continue;
      if (k === 'text') el.textContent = v;
      else if (k === 'style' && typeof v === 'object') { for (const p in v) { if (p.startsWith('--')) el.style.setProperty(p, v[p]); else el.style[p] = v[p]; } }
      else if (k === 'data') { for (const d in v) el.dataset[d] = v[d]; }
      else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
      else if (v === true) el.setAttribute(k, '');
      else el.setAttribute(k, v);
    }
  }
  function add(el, kid) {
    if (kid == null || kid === false) return;
    if (Array.isArray(kid)) kid.forEach(k => add(el, k));
    else el.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
  }
  /* h('div', {class:'x', text:'hi'}, child, child) : text always goes in as text, never as markup */
  U.h = function (tag, attrs) {
    const el = document.createElement(tag);
    setAttrs(el, attrs);
    for (let i = 2; i < arguments.length; i++) add(el, arguments[i]);
    return el;
  };
  U.s = function (tag, attrs) {
    const el = document.createElementNS(SVG, tag);
    setAttrs(el, attrs);
    for (let i = 2; i < arguments.length; i++) add(el, arguments[i]);
    return el;
  };

  U.clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  U.easeOut = t => 1 - Math.pow(1 - t, 3);
  U.easeInOut = t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  U.reduced = () => document.documentElement.getAttribute('data-motion') === 'off';
  U.plural = (n, word) => n + ' ' + word + (n === 1 ? '' : 's');
  U.pad2 = n => String(n).padStart(2, '0');

  /* ---- dates: always local calendar days written as YYYY-MM-DD ---- */
  U.isISO = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);
  U.iso = d => d.getFullYear() + '-' + U.pad2(d.getMonth() + 1) + '-' + U.pad2(d.getDate());
  U.date = iso => { const p = iso.split('-').map(Number); return new Date(p[0], p[1] - 1, p[2], 12); };
  U.today = () => U.iso(new Date());
  U.addDays = (iso, n) => { const d = U.date(iso); d.setDate(d.getDate() + n); return U.iso(d); };
  U.diff = (a, b) => Math.round((U.date(a) - U.date(b)) / 864e5);      // a minus b, in days
  U.maxISO = (a, b) => (a > b ? a : b);
  U.minISO = (a, b) => (a < b ? a : b);
  U.dow = iso => (U.date(iso).getDay() + 6) % 7;                       // Monday = 0
  U.monday = iso => U.addDays(iso, -U.dow(iso));
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const MONL = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const DAY = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const DAYL = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
  U.DAY = DAY; U.DAYL = DAYL; U.MON = MON;
  U.fmt = function (iso, kind) {
    if (!U.isISO(iso)) return '';
    const d = U.date(iso), dd = d.getDate(), m = d.getMonth(), y = d.getFullYear(), w = U.dow(iso);
    if (kind === 'short') return dd + ' ' + MON[m];                               // 27 Dec
    if (kind === 'med') return DAY[w] + ' ' + dd + ' ' + MON[m] + ' ' + y;        // Sun 27 Dec 2026
    if (kind === 'long') return DAYL[w] + ' ' + dd + ' ' + MONL[m];               // Sunday 27 December
    if (kind === 'full') return dd + ' ' + MONL[m] + ' ' + y;                     // 27 December 2026
    if (kind === 'dm') return DAY[w] + ' ' + dd + ' ' + MON[m];                   // Sun 27 Dec
    return iso;
  };
  J.fmtMins = function (n) { n = Math.max(0, Math.round(n)); const h = Math.floor(n / 60), m = n % 60; return h ? h + ' h' + (m ? ' ' + m + ' min' : '') : m + ' min'; };
  U.span = (days) => (days % 7 === 0 && days >= 7 ? (days / 7) + ' wk' : U.plural(days, 'day'));

  /* ---- icons: 24px line icons drawn from simple shapes ---- */
  const I = {
    check: [['path', { d: 'M5 12.5l4.5 4.5L19 7.5' }]],
    flame: [['path', { d: 'M12 2.8c.9 3.3 4.6 5 4.6 9.4a4.6 4.6 0 0 1-9.2 0c0-1.9.8-3.2 1.8-4.3.3 1.2.9 2 1.7 2.3-.3-2.6.2-5.1 1.1-7.4z' }]],
    flag: [['path', { d: 'M6 21V4M6 5h11l-2.2 3.5L17 12H6' }]],
    search: [['circle', { cx: 11, cy: 11, r: 6.5 }], ['path', { d: 'M16 16l4.5 4.5' }]],
    sun: [['circle', { cx: 12, cy: 12, r: 4 }], ['path', { d: 'M12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3l1.8 1.8M16.9 16.9l1.8 1.8M5.3 18.7l1.8-1.8M16.9 7.1l1.8-1.8' }]],
    moon: [['path', { d: 'M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z' }]],
    soundOn: [['path', { d: 'M4 9.5v5h3.5L12 18V6L7.5 9.5H4z' }], ['path', { d: 'M15.5 9a4.2 4.2 0 0 1 0 6M18.2 6.5a7.6 7.6 0 0 1 0 11' }]],
    soundOff: [['path', { d: 'M4 9.5v5h3.5L12 18V6L7.5 9.5H4z' }], ['path', { d: 'M16 9.5l5 5M21 9.5l-5 5' }]],
    mic: [['rect', { x: 9, y: 3, width: 6, height: 11, rx: 3 }], ['path', { d: 'M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3' }]],
    plus: [['path', { d: 'M12 5v14M5 12h14' }]],
    x: [['path', { d: 'M6 6l12 12M18 6L6 18' }]],
    edit: [['path', { d: 'M4 20h4L19 9l-4-4L4 16v4z' }]],
    trash: [['path', { d: 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13' }]],
    right: [['path', { d: 'M5 12h14M13 6l6 6-6 6' }]],
    left: [['path', { d: 'M19 12H5M11 6l-6 6 6 6' }]],
    route: [['path', { d: 'M7 20c0-5 10-3 10-8S7 9 7 4' }], ['circle', { cx: 7, cy: 20, r: 1.4 }], ['circle', { cx: 7, cy: 4, r: 1.4 }]],
    calendar: [['rect', { x: 4, y: 5, width: 16, height: 15, rx: 2.5 }], ['path', { d: 'M4 10h16M8 3v4M16 3v4' }]],
    cards: [['rect', { x: 3, y: 7, width: 14, height: 13, rx: 2.5 }], ['path', { d: 'M7 3.5h11.5A2.5 2.5 0 0 1 21 6v10.5' }]],
    plan: [['path', { d: 'M4 6h8M4 12h15M4 18h6' }]],
    today: [['path', { d: 'M3 18h18M7 18a5 5 0 0 1 10 0M12 5v3M5.2 9.2l2 2M18.8 9.2l-2 2' }]],
    more: [['rect', { x: 4, y: 4, width: 6.5, height: 6.5, rx: 1.5 }], ['rect', { x: 13.5, y: 4, width: 6.5, height: 6.5, rx: 1.5 }], ['rect', { x: 4, y: 13.5, width: 6.5, height: 6.5, rx: 1.5 }], ['rect', { x: 13.5, y: 13.5, width: 6.5, height: 6.5, rx: 1.5 }]],
    spark: [['path', { d: 'M12 3l2.2 5.8L20 11l-5.8 2.2L12 19l-2.2-5.8L4 11l5.8-2.2L12 3z' }]],
    lock: [['rect', { x: 5, y: 11, width: 14, height: 9, rx: 2.5 }], ['path', { d: 'M8 11V8a4 4 0 0 1 8 0v3' }]],
    info: [['circle', { cx: 12, cy: 12, r: 9 }], ['path', { d: 'M12 11v5.5M12 7.6v.2' }]],
    stop: [['rect', { x: 7, y: 7, width: 10, height: 10, rx: 2 }]],
    shuffle: [['path', { d: 'M3 7h3.5c5 0 5.5 10 10.5 10H21M3 17h3.5c1.5 0 2.6-.9 3.5-2.1M14 9.1c.9-1.2 2-2.1 3.5-2.1H21M18.5 4.5L21 7l-2.5 2.5M18.5 14.5L21 17l-2.5 2.5' }]],
    flip: [['path', { d: 'M4 11a8 8 0 0 1 14.5-3.5L20 9M20 4v5h-5M20 13a8 8 0 0 1-14.5 3.5L4 15M4 20v-5h5' }]],
    warn: [['path', { d: 'M12 4l9 16H3L12 4zM12 10v4.5M12 17.4v.2' }]],
    clock: [['circle', { cx: 12, cy: 12, r: 8.5 }], ['path', { d: 'M12 7.5V12l3 2' }]],
    target: [['circle', { cx: 12, cy: 12, r: 8.5 }], ['circle', { cx: 12, cy: 12, r: 4.5 }], ['circle', { cx: 12, cy: 12, r: 0.8 }]],
    table: [['rect', { x: 4, y: 5, width: 16, height: 14, rx: 2 }], ['path', { d: 'M4 10h16M4 14.5h16M10 5v14' }]],
    eye: [['path', { d: 'M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z' }], ['circle', { cx: 12, cy: 12, r: 2.6 }]],
    cloud: [['path', { d: 'M7 18.5a4.5 4.5 0 0 1-.6-8.96 6 6 0 0 1 11.5 1.5A3.8 3.8 0 0 1 17.5 18.5H7z' }]],
    gear: [['circle', { cx: 12, cy: 12, r: 3.2 }], ['path', { d: 'M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M5.5 18.5l1.7-1.7M16.8 7.2l1.7-1.7' }], ['circle', { cx: 12, cy: 12, r: 6.8 }]],
    cube: [['path', { d: 'M12 3l8 4.5v9L12 21l-8-4.5v-9L12 3z' }], ['path', { d: 'M4 7.5l8 4.5 8-4.5M12 12v9' }]],
    layers: [['path', { d: 'M12 4l9 5-9 5-9-5 9-5z' }], ['path', { d: 'M3 14l9 5 9-5' }]],
    play: [['path', { d: 'M8 5.5v13l10.5-6.5L8 5.5z' }]],
    copy: [['rect', { x: 8, y: 8, width: 12, height: 12, rx: 2.5 }], ['path', { d: 'M16 8V6.5A2.5 2.5 0 0 0 13.5 4h-7A2.5 2.5 0 0 0 4 6.5v7A2.5 2.5 0 0 0 6.5 16H8' }]],
    download: [['path', { d: 'M12 4v11M7.5 11l4.5 4.5 4.5-4.5M5 20h14' }]],
    upload: [['path', { d: 'M12 16V5M7.5 9L12 4.5 16.5 9M5 20h14' }]],
    bolt: [['path', { d: 'M13 2.5L5 13.5h6l-1 8 8-11h-6l1-8z' }]],
    chat: [['path', { d: 'M4.5 6.5A2.5 2.5 0 0 1 7 4h10a2.5 2.5 0 0 1 2.5 2.5v7A2.5 2.5 0 0 1 17 16h-5l-4.5 4v-4H7a2.5 2.5 0 0 1-2.5-2.5v-7z' }]],
    home: [['path', { d: 'M4 11l8-7 8 7M6.5 9.5V20h11V9.5' }]],
    book: [['path', { d: 'M5 18.5v-13a2 2 0 0 1 2-2h12v13H7a2 2 0 0 0 0 4h12M9 7.5h6' }]]
  };
  U.icon = function (name, size) {
    const sz = size || 20;
    const svg = U.s('svg', { class: 'i i-' + name, viewBox: '0 0 24 24', width: sz, height: sz, fill: 'none', stroke: 'currentColor', 'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' });
    (I[name] || I.info).forEach(p => svg.append(U.s(p[0], p[1])));
    return svg;
  };
  /* <span data-icon="search"></span> in the HTML becomes the drawn icon */
  U.fillIcons = function (root) {
    U.$$('[data-icon]', root).forEach(el => { if (!el.firstChild) el.append(U.icon(el.dataset.icon, Number(el.dataset.size) || 20)); });
  };

  /* ---- tooltip: one floating label, shown on hover and on keyboard focus ---- */
  const tip = { el: null, target: null };
  function tipEl() { return tip.el || (tip.el = U.$('#tip')); }
  U.showTip = function (target, text) {
    const el = tipEl();
    if (!el || !text) return;
    tip.target = target;
    el.textContent = text;
    el.hidden = false;
    const r = target.getBoundingClientRect(), w = el.offsetWidth, hgt = el.offsetHeight;
    let x = r.left + r.width / 2 - w / 2, y = r.top - hgt - 10;
    if (y < 8) y = r.bottom + 10;
    x = U.clamp(x, 8, window.innerWidth - w - 8);
    el.style.transform = 'translate(' + Math.round(x) + 'px,' + Math.round(y) + 'px)';
    el.classList.add('on');
  };
  U.hideTip = function () { const el = tipEl(); if (el) { el.classList.remove('on'); el.hidden = true; } tip.target = null; };
  /* delegate(container, '.cell', el => 'text') : works for mouse and keyboard */
  U.tips = function (root, selector, textOf) {
    const over = e => { const t = e.target.closest && e.target.closest(selector); if (t && root.contains(t)) U.showTip(t, textOf(t)); };
    const out = e => { const t = e.target.closest && e.target.closest(selector); if (t && tip.target === t) U.hideTip(); };
    root.addEventListener('pointerover', over);
    root.addEventListener('pointerout', out);
    root.addEventListener('focusin', over);
    root.addEventListener('focusout', out);
  };
  window.addEventListener('scroll', () => { if (tip.target) U.hideTip(); }, { passive: true });
  window.addEventListener('keydown', e => { if (e.key === 'Escape' && tip.target) U.hideTip(); });
})();
