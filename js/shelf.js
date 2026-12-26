/* The shelf of skill books in the More section, and the reader that opens over the page.
   A book exists only after its skill is finished: books/index.js lists the ones that are made.
   The words of a book (books/<id>.js) are loaded when the book is first opened. */
(function () {
  const J = window.J, U = J.u;
  const pad2 = n => String(n).padStart(2, '0');
  const POS = 'mlj:bookpos';
  let lastKey = '', dlg = null, parts = null, api = null, openId = null, opener = null, ticking = false, lastTop = 0;
  const flipped = {};
  const loading = {};

  const still = () => document.documentElement.getAttribute('data-motion') === 'off';
  const list = () => J.bookList || {};

  /* ---------- the PDF ---------- */
  function get(b, btn) {
    if (btn) btn.disabled = true;
    J.host.save(b).then(function (r) {
      J.fx.toast(r && r.status === 'started' ? 'The download has started: ' + b.name : 'Your book is saved: ' + b.name, 'win');
    }, function (e) {
      const code = e && e.code;
      J.fx.toast(code === 'declined' ? 'Not saved. Press Download again when you want it.'
        : code === 'rate_limited' ? 'One moment. Then press Download again.'
        : code === 'host_unavailable' ? 'This app can not save files. Open this page in a browser on a computer to get the PDF.'
        : code === 'offline' ? 'No connection, and this book is not on this device yet. Try again when you are online.'
        : 'The download is not possible here. You can still read the book here.', code === 'declined' ? null : 'bad');
    }).then(function () { if (btn) btn.disabled = false; });
  }

  /* ---------- the cards ---------- */
  function flip(card, on) {
    const id = card.dataset.id, front = card.querySelector('.bk-front'), back = card.querySelector('.bk-back');
    flipped[id] = on;
    card.classList.toggle('is-flipped', on);
    front.inert = on; back.inert = !on;
    front.setAttribute('aria-expanded', String(on));
    const to = on ? back.querySelector('button') : front;
    setTimeout(function () { try { to.focus({ preventScroll: true }); } catch (e) { /* fine */ } }, still() ? 0 : 380);
    if (on) { J.host.warm(list()[id]); J.fx.sound('soft'); }
  }

  function readyCard(s, b) {
    const card = U.h('div', { class: 'bk-card', 'data-id': b.id });
    const front = U.h('button', { class: 'bk-face bk-front', type: 'button', 'aria-expanded': 'false',
      'aria-label': b.title + ' book, ' + b.pages + ' pages. Turn the card to read it or download it.' });
    const marks = U.h('span', { class: 'bk-front-marks' });
    (b.marks || []).forEach(function (m, i) { const l = J.book.logo(m); if (!l) return; if (i) marks.append(U.h('i', { text: '+' })); marks.append(l); });
    front.append(
      J.book.terrain(13),
      U.h('span', { class: 'bk-front-top' }, U.h('span', { text: 'Skill ' + pad2(b.no) }), U.h('span', { text: 'Book' })),
      marks,
      U.h('b', { class: 'bk-front-title', text: b.title }),
      U.h('span', { class: 'bk-front-kick', text: b.kicker }),
      U.h('span', { class: 'bk-front-foot' }, U.h('span', { text: b.pages + ' pages · PDF' }), U.h('b', null, U.icon('flip', 14), 'Turn')));
    const getBtn = U.h('button', { class: 'btn small primary', type: 'button' }, U.icon('download', 16), 'Download PDF');
    const readBtn = U.h('button', { class: 'btn small', type: 'button' }, U.icon('book', 16), 'Read here');
    const backBtn = U.h('button', { class: 'btn small ghost', type: 'button' }, 'Turn back');
    const acts = U.h('div', { class: 'bk-back-acts' }, getBtn, readBtn, backBtn);
    const say = U.h('p', { class: 'bk-back-text' });
    const tell = can => { say.textContent = can ? 'You can download this PDF of your notes, or read it here.' : 'You can read your notes here. For the PDF, open the website copy.'; };
    tell(true);
    J.host.canSave().then(function (can) { if (!can) { getBtn.remove(); tell(false); } });
    const back = U.h('div', { class: 'bk-face bk-back' },
      U.h('p', { class: 'label', text: 'Your notes' }),
      U.h('b', { class: 'bk-back-title', text: b.title }),
      say,
      acts);
    back.inert = true;
    front.addEventListener('click', function () { flip(card, true); });
    backBtn.addEventListener('click', function () { flip(card, false); });
    getBtn.addEventListener('click', function () { get(b, getBtn); });
    readBtn.addEventListener('click', function () { open(b.id, readBtn); });
    card.addEventListener('keydown', function (e) { if (e.key === 'Escape' && card.classList.contains('is-flipped')) { e.stopPropagation(); flip(card, false); } });
    card.append(U.h('div', { class: 'bk-card-in' }, front, back));
    if (flipped[b.id]) { card.classList.add('is-flipped'); front.inert = true; back.inert = false; front.setAttribute('aria-expanded', 'true'); }
    return U.h('li', { class: 'bk-item ready' }, card);
  }

  function lockedCard(s, now) {
    const pct = s.total ? Math.round(s.done / s.total * 100) : 0;
    return U.h('li', { class: 'bk-item locked' + (now ? ' is-now' : '') },
      U.h('div', { class: 'bk-card' },
        U.h('div', { class: 'bk-lock' },
          U.h('span', { class: 'bk-lock-top' }, U.h('span', { text: 'Skill ' + pad2(s.n) }), U.icon('lock', 14)),
          U.h('b', { class: 'bk-lock-name', text: s.name }),
          U.h('p', { class: 'bk-lock-why', text: s.complete ? 'Finished. Its book is on the way.' : now ? 'You are learning this now. Finish it and its book appears here.' : 'Finish this skill to get its book.' }),
          U.h('span', { class: 'bk-lock-foot' },
            U.h('span', { text: s.done + ' of ' + s.total + ' topics' }),
            U.h('span', { class: 'meter thin', role: 'img', 'aria-label': s.done + ' of ' + s.total + ' topics done' }, U.h('i', { style: { width: pct + '%' } }))))));
  }

  function render(m) {
    const host = U.$('#shelf');
    if (!host || !m) return;
    const books = list();
    const key = JSON.stringify([Object.keys(books), m.skills.map(s => s.done), m.current ? m.current.id : '']);
    if (key === lastKey) return;                       // nothing changed: keep a turned card turned
    lastKey = key;
    host.textContent = '';
    let ready = 0;
    m.skills.forEach(function (s) {
      const b = books[s.id];
      if (b) { ready++; host.append(readyCard(s, b)); }
      else host.append(lockedCard(s, !!m.current && m.current.id === s.id));
    });
    const sub = U.$('#books-sub');
    if (sub) sub.textContent = (ready === 1 ? '1 book is ready. ' : ready + ' books are ready. ') + 'Each finished skill adds one. Press a book to turn it.';
    host.style.setProperty('--shelf-w', host.scrollWidth + 'px');
    nav(host);
  }

  /* two arrows move the shelf for a mouse; a finger or a trackpad just swipes */
  let ends = null;
  function nav(host) {
    const prev = U.$('#shelf-prev'), next = U.$('#shelf-next');
    if (!prev || !next) return;
    if (!ends) {
      ends = function () { const max = host.scrollWidth - host.clientWidth; prev.disabled = host.scrollLeft <= 2; next.disabled = host.scrollLeft >= max - 2; };
      const step = dir => host.scrollBy({ left: dir * Math.max(232, Math.round(host.clientWidth * 0.72)), behavior: still() ? 'auto' : 'smooth' });
      prev.addEventListener('click', function () { step(-1); });
      next.addEventListener('click', function () { step(1); });
      host.addEventListener('scroll', ends, { passive: true });
      window.addEventListener('resize', ends);
    }
    ends();
  }

  /* ---------- the reader ---------- */
  function words(id) {
    if (J.books && J.books[id]) return Promise.resolve(J.books[id]);
    if (!loading[id]) loading[id] = new Promise(function (ok, no) {
      const s = document.createElement('script');
      s.src = 'books/' + id + '.js';
      s.onload = function () { J.books && J.books[id] ? ok(J.books[id]) : no(new Error('empty')); };
      s.onerror = function () { delete loading[id]; no(new Error('load')); };
      document.head.append(s);
    });
    return loading[id];
  }

  function place(id, top) {
    try {
      const all = JSON.parse(localStorage.getItem(POS) || '{}');
      if (top === undefined) return Number(all[id]) || 0;
      all[id] = Math.round(top);
      localStorage.setItem(POS, JSON.stringify(all));
    } catch (e) { /* private mode: the book simply opens at the top */ }
    return 0;
  }

  function build() {
    const close = U.h('button', { class: 'tool', type: 'button', 'aria-label': 'Close the book' }, U.icon('x', 20));
    const title = U.h('b', { id: 'rd-title' }), sub = U.h('span');
    const jump = U.h('select', { class: 'rd-jump', 'aria-label': 'Go to a chapter' });
    const getBtn = U.h('button', { class: 'btn small primary rd-get', type: 'button' }, U.icon('download', 16), U.h('span', { class: 't', text: 'Download ' }), 'PDF');
    const meter = U.h('span', { class: 'rd-meter', 'aria-hidden': 'true' }, U.h('i'));
    const state = U.h('p', { class: 'rd-state', role: 'status' });
    const book = U.h('article', { id: 'rd-book' });
    const scroll = U.h('div', { class: 'rd-scroll', tabindex: '0' }, state, book);
    dlg = U.h('dialog', { class: 'reader', id: 'dlg-book', 'aria-labelledby': 'rd-title' },
      U.h('header', { class: 'rd-bar' }, close, U.h('div', { class: 'rd-name' }, title, sub), jump, getBtn, meter), scroll);
    document.body.append(dlg);
    parts = { title: title, sub: sub, jump: jump, getBtn: getBtn, meter: meter, state: state, book: book, scroll: scroll };
    close.addEventListener('click', function () { lastTop = scroll.scrollTop; dlg.close(); done(); });      // the place is read while the book is still on screen
    dlg.addEventListener('keydown', function (e) { e.stopPropagation(); });                 // the page's quick keys rest while a book is open
    getBtn.addEventListener('click', function () { const b = list()[openId]; if (b) get(b, getBtn); });
    jump.addEventListener('change', function () {
      if (jump.value === 'top') scroll.scrollTo({ top: 0, behavior: still() ? 'auto' : 'smooth' });
      else if (api) api.go(jump.value);
      scroll.focus({ preventScroll: true });
    });
    scroll.addEventListener('scroll', function () {
      if (dlg.open) lastTop = scroll.scrollTop;          // kept here: a closed book has no scroll place to ask for
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(function () {
        ticking = false;
        const max = scroll.scrollHeight - scroll.clientHeight;
        meter.style.setProperty('--read', max > 0 ? (scroll.scrollTop / max).toFixed(4) : '0');
        /* the chapter you are in shows in the box on top */
        let cur = 'top';
        const line = scroll.getBoundingClientRect().top + 120;
        book.querySelectorAll('.bk-sec[id]').forEach(function (s) { if (s.getBoundingClientRect().top <= line) cur = s.id.replace('bk-sec-', ''); });
        if (jump.value !== cur && document.activeElement !== jump) jump.value = cur;
      });
    }, { passive: true });
    dlg.addEventListener('cancel', function () { lastTop = scroll.scrollTop; setTimeout(function () { if (!dlg.open) done(); }, 0); });      // Esc, or the back key of a phone
    dlg.addEventListener('close', function () { if (!dlg.open) done(); });
  }

  /* after a book is closed, whichever way: keep the reading place, give the notices and the focus back */
  function done() {
    if (!openId) return;
    place(openId, lastTop);
    openId = null;
    notices(false);
    if (opener && opener.isConnected) { try { opener.focus({ preventScroll: true }); } catch (e) { /* fine */ } }
    opener = null;
  }

  /* the reader covers the whole page, so the small notices move into it while it is open */
  let noteHome = null;
  function notices(inside) {
    const t = U.$('#toasts');
    if (!t) return;
    if (inside) { if (!noteHome) noteHome = { parent: t.parentNode, next: t.nextSibling }; dlg.append(t); }
    else if (noteHome) { noteHome.parent.insertBefore(t, noteHome.next && noteHome.next.parentNode === noteHome.parent ? noteHome.next : null); noteHome = null; }
  }

  function open(id, from) {
    const b = list()[id];
    if (!b) return;
    if (!dlg) build();
    if (openId && !dlg.open) done();                     // a closing that has not been tidied yet
    opener = from || document.activeElement;
    openId = id;
    lastTop = place(id);
    parts.title.textContent = b.title;
    parts.sub.textContent = b.kicker + ' · ' + b.chapters + ' chapters · ' + b.pages + ' pages as PDF';
    parts.getBtn.hidden = true;
    J.host.canSave().then(function (can) { if (openId === id) parts.getBtn.hidden = !can; });
    parts.book.textContent = '';
    parts.jump.textContent = '';
    parts.jump.hidden = true;
    parts.state.hidden = false;
    parts.state.textContent = 'Opening the book…';
    parts.meter.style.setProperty('--read', '0');
    api = null;
    if (!dlg.open) dlg.showModal();
    notices(true);
    J.host.warm(b);
    words(id).then(function (book) {
      if (openId !== id) return;
      parts.state.hidden = true;
      api = J.book.flow(parts.book, book);
      const opt = (v, t) => parts.jump.append(U.h('option', { value: v, text: t }));
      opt('top', 'Cover');
      opt('toc', 'Contents');
      book.chapters.forEach(ch => opt(String(ch.no), pad2(ch.no) + ' · ' + ch.title));
      opt('cheat', 'Cheat sheet');
      parts.jump.hidden = false;
      parts.scroll.scrollTop = lastTop;
      parts.scroll.focus({ preventScroll: true });
    }, function () {
      if (openId !== id) return;
      parts.state.textContent = 'This book could not be opened. Check the connection and try again.';
    });
  }

  J.shelf = { render: render, open: open };
})();
