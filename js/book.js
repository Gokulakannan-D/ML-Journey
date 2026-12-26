/* The skill book. One set of words (books/<id>.js), drawn two ways:
     J.book.flow(host, book)    one readable column, for any screen
     J.book.paged(host, book)   real A5 pages: the master of the PDF
   Every word goes in as text. Text in `backticks` becomes code. */
(function () {
  const J = window.J = window.J || {};
  const NS = 'http://www.w3.org/2000/svg';
  const MARK = { core: 'Core', use: 'Use', know: 'Know' };
  const MARK_HELP = { core: 'Asked in interviews. Know it well.', use: 'Used in real work. Know how to do it.', know: 'Enough to know the name.' };
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const pad2 = n => String(n).padStart(2, '0');
  const niceDate = iso => { const p = String(iso).split('-').map(Number); return p.length === 3 ? p[2] + ' ' + MON[p[1] - 1] + ' ' + p[0] : String(iso); };

  function rich(node, text) {
    String(text).split('`').forEach(function (part, i) {
      if (!part) return;
      if (i % 2) { const c = document.createElement('code'); c.textContent = part; node.append(c); }
      else node.append(part);
    });
    return node;
  }
  function h(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) rich(e, text); return e; }
  function svg(tag, attrs) { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); return e; }
  function keep(e) { e.dataset.keep = '1'; return e; }          // stays on the same page as the block after it

  /* ---- marks of the tools a book is about ---- */
  const LOGO = {
    git: { name: 'Git', box: '0 0 24 24', d: 'M23.546 10.93L13.067.452c-.604-.603-1.582-.603-2.188 0L8.708 2.627l2.76 2.76c.645-.215 1.379-.07 1.889.441.516.515.658 1.258.438 1.9l2.658 2.66c.645-.223 1.387-.078 1.9.435.721.72.721 1.884 0 2.604-.719.719-1.881.719-2.6 0-.539-.541-.674-1.337-.404-1.996L12.86 8.955v6.525c.176.086.342.203.488.348.713.721.713 1.883 0 2.6-.719.721-1.889.721-2.609 0-.719-.719-.719-1.879 0-2.598.182-.18.387-.316.605-.406V8.835c-.217-.091-.424-.222-.6-.401-.545-.545-.676-1.342-.396-2.009L7.636 3.7.45 10.881c-.6.605-.6 1.584 0 2.189l10.48 10.477c.604.604 1.582.604 2.186 0l10.43-10.43c.605-.603.605-1.582 0-2.187' },
    github: { name: 'GitHub', box: '0 0 16 16', d: 'M8 0c4.42 0 8 3.58 8 8a8.013 8.013 0 0 1-5.45 7.59c-.4.08-.55-.17-.55-.38 0-.27.01-1.13.01-2.2 0-.75-.25-1.23-.54-1.48 1.78-.2 3.65-.88 3.65-3.95 0-.88-.31-1.59-.82-2.15.08-.2.36-1.02-.08-2.12 0 0-.67-.22-2.2.82-.64-.18-1.32-.27-2-.27-.68 0-1.36.09-2 .27-1.53-1.03-2.2-.82-2.2-.82-.44 1.1-.16 1.92-.08 2.12-.51.56-.82 1.28-.82 2.15 0 3.06 1.86 3.75 3.64 3.95-.23.2-.44.55-.51 1.07-.46.21-1.61.55-2.33-.66-.15-.24-.6-.83-1.23-.82-.67.01-.27.38.01.53.34.19.73.9.82 1.13.16.45.68 1.31 2.69.94 0 .67.01 1.3.01 1.49 0 .21-.15.45-.55.38A7.995 7.995 0 0 1 0 8c0-4.42 3.58-8 8-8Z' }
  };
  function logo(name) {
    const L = LOGO[name];
    if (!L) return null;
    const s = svg('svg', { viewBox: L.box, class: 'bk-logo', role: 'img', 'aria-label': L.name });
    s.append(svg('path', { d: L.d, fill: 'currentColor' }));
    return s;
  }

  /* ---- the land on the cover: ridge lines of a valley, front lines hide the ones behind ---- */
  function terrain(rows) {
    const W = 420, H = 300;
    const s = svg('svg', { viewBox: '0 0 ' + W + ' ' + H, class: 'bk-terrain', 'aria-hidden': 'true', preserveAspectRatio: 'none' });
    for (let r = 0; r < rows; r++) {
      const t = r / (rows - 1), y0 = H * (0.2 + 0.8 * t);
      let d = '';
      for (let i = 0; i <= 84; i++) {
        const u = i / 84, x = u * W;
        const c = u - 0.5 - 0.11 * Math.sin(t * 4.6 + 0.6);                       // the valley floor wanders
        const wall = Math.pow(Math.min(1, Math.abs(c) * 2.25), 1.6);               // 0 on the floor, 1 on the ridges
        const n = Math.sin(u * 17 + r * 1.31) * 0.5 + Math.sin(u * 43 + r * 2.9) * 0.22 + Math.sin(u * 7.3 - r * 0.7) * 0.6;
        const y = y0 - (wall * (30 + 44 * (1 - t)) + n * 3.4 * (0.25 + wall)) * (0.4 + 0.6 * t);
        d += (i ? 'L' : 'M') + x.toFixed(1) + ' ' + y.toFixed(1);
      }
      /* the closing sides run outside the picture, so only the ridge line shows */
      s.append(svg('path', { d: 'M-9 ' + (H + 9) + 'L-9 ' + d.slice(d.indexOf(' ') + 1, d.indexOf('L')) + 'L' + d.slice(1) + 'L' + (W + 9) + ' ' + d.slice(d.lastIndexOf(' ') + 1) + 'L' + (W + 9) + ' ' + (H + 9) + 'Z', 'stroke-width': (0.45 + t * 0.75).toFixed(2), 'stroke-opacity': (0.14 + 0.62 * t * t).toFixed(2) }));
    }
    return s;
  }

  function stats(book) {
    let topics = 0, tables = 0, questions = 0;
    book.chapters.forEach(function (ch) {
      (ch.topics || []).forEach(t => { if (Array.isArray(t)) topics++; });
      tables += (ch.compare || []).length;
      questions += (ch.ask || []).length;
      (ch.blocks || []).forEach(b => { if (b.qa) questions++; if (b.table) tables++; if (b.steps) topics++; if (b.fix) topics++; });
    });
    return { chapters: book.chapters.length, topics: topics, tables: tables, questions: questions };
  }

  /* ============================== the blocks ============================== */
  function cover(book, st) {
    const c = h('div', 'bk-cover');
    const top = h('div', 'bk-cover-top');
    top.append(h('span', null, 'ML Engineer Journey'), h('span', null, 'Skill ' + pad2(book.no) + ' / 14'));
    const marks = h('div', 'bk-cover-marks');
    (book.marks || []).forEach(function (m, i) { const l = logo(m); if (!l) return; if (i) marks.append(h('i', null, '+')); marks.append(l); });
    const title = h('h1', 'bk-cover-title');
    const words = book.title.split(' + ');
    words.forEach((w, i) => title.append(h('span', null, w + (i < words.length - 1 ? ' + ' : ''))));
    const list = h('ol', 'bk-cover-list');
    book.chapters.forEach(function (ch) { const li = h('li'); li.append(h('b', null, pad2(ch.no)), h('span', null, ch.title)); list.append(li); });
    const body = h('div', 'bk-cover-body');
    body.append(marks, title, h('p', 'bk-cover-kick', book.kicker), h('p', 'bk-cover-line', book.line));
    c.append(top, body, terrain(24), list, h('p', 'bk-cover-foot', 'Finished ' + niceDate(book.finished) + ' · ' + st.chapters + ' chapters · ' + st.topics + ' topics · ' + st.tables + ' tables · ' + st.questions + ' interview answers'));
    return c;
  }

  function markDot(k) { const m = h('span', 'bk-mark ' + k); m.append(h('i'), MARK[k] || ''); return m; }

  const CMD = /^(git|ssh|ssh-keygen|pip|python|dvc|pre-commit|nbstripout|cd|venv\\)\b/;
  function code(text, file) {
    const pre = h('pre', 'bk-code' + (file ? ' file' : ''));
    String(text).split('\n').forEach(function (line) {
      const ln = h('span', 'bk-ln' + (!file && CMD.test(line) ? ' cmd' : '') + (file && /^\s*#/.test(line) ? ' rem' : ''));
      ln.textContent = line || ' ';
      pre.append(ln);
    });
    return pre;
  }
  function fileBox(f) {
    const box = h('div', 'bk-file');
    box.append(h('span', 'bk-file-name', f.title), code(f.code, true));
    return box;
  }

  function topic(no, t) {
    const b = h('div', 'bk-topic');
    const head = h('div', 'bk-t-head');
    head.append(h('span', 'bk-t-no', no), h('b', 'bk-t-name', t[0]), markDot(t[1]));
    b.append(head, h('p', 'bk-t-say', t[2]));
    if (t[3]) b.append(code(t[3]));
    if (t[4]) b.append(fileBox(t[4]));
    return b;
  }

  function label(text, cls) { return h('p', 'bk-label' + (cls ? ' ' + cls : ''), text); }

  function table(tb, kind) {
    const w = h('div', 'bk-table');
    const cap = h('p', 'bk-table-cap');
    cap.append(h('span', 'bk-chip', kind || 'Compare'), h('b', null, tb.title));
    const t = h('table'), thead = h('thead'), tr = h('tr'), tbody = h('tbody');
    tb.head.forEach(c => tr.append(h('th', null, c)));
    thead.append(tr);
    tb.rows.forEach(function (r) { const row = h('tr'); r.forEach((c, i) => row.append(h(i === 0 ? 'th' : 'td', null, c))); tbody.append(row); });
    t.append(thead, tbody);
    if (tb.head.length > 3) t.classList.add('tight');
    w.append(cap, t);
    return w;
  }

  function errors(list) {
    const w = h('div', 'bk-err');
    w.append(label('If you see this'));
    const dl = h('dl');
    list.forEach(function (e) { dl.append(h('dt', null, e[0]), h('dd', null, e[1])); });
    w.append(dl);
    return w;
  }

  function practice(list) {
    const w = h('div', 'bk-practice');
    w.append(label('Practice · without looking above'));
    const ol = h('ol');
    list.forEach(x => ol.append(h('li', null, x)));
    w.append(ol);
    return w;
  }

  function ask(q) {
    const w = h('div', 'bk-ask');
    const qq = h('p', 'q'); qq.append(h('b', null, 'Q'), rich(document.createElement('span'), q[0]));
    w.append(qq, h('p', 'a', q[1]));
    return w;
  }

  function step(n, s) {
    const w = h('div', 'bk-step');
    w.append(h('b', 'bk-step-no', pad2(n)));
    const body = h('div');
    body.append(h('p', null, s[0]));
    if (s[1]) body.append(code(s[1]));
    w.append(body);
    return w;
  }

  function fix(f) {
    const w = h('div', 'bk-fix');
    w.append(h('h4', null, f.title));
    [['Broke', f.broke], ['Fix', f.fix], ['Learn', f.learn]].forEach(function (r) {
      const row = h('p', 'bk-fix-row ' + r[0].toLowerCase());
      row.append(h('b', null, r[0]), rich(document.createElement('span'), r[1]));
      w.append(row);
    });
    return w;
  }

  function qa(n, q) {
    const w = h('div', 'bk-qa');
    w.append(h('b', 'bk-qa-no', pad2(n)));
    const body = h('div');
    body.append(h('h4', null, q.q));
    q.a.forEach(l => body.append(h('p', /^\d\./.test(l) ? 'n' : null, l)));
    const one = h('p', 'one'); one.append(h('b', null, 'One line'), rich(document.createElement('span'), q.one));
    body.append(one);
    w.append(body);
    return w;
  }

  function chapterHead(no, kicker, title, gist) {
    const head = h('div', 'bk-ch');
    head.append(h('b', 'bk-ch-no', no));
    const t = h('div');
    t.append(h('p', 'bk-ch-k', kicker), h('h2', null, title));
    if (gist) t.append(h('p', 'bk-ch-gist', gist));
    head.append(t);
    return keep(head);
  }

  function chapterBlocks(ch) {
    const out = [];
    const head = chapterHead(pad2(ch.no), 'Chapter ' + ch.no, ch.title, ch.gist);
    head.id = 'bk-ch-' + ch.no;
    out.push(head);
    let n = 0, q = 0;
    (ch.topics || []).forEach(function (t) {
      if (!Array.isArray(t)) { out.push(keep(h('p', 'bk-part', t.part))); return; }
      n++; out.push(topic(ch.no + '.' + n, t));
    });
    (ch.compare || []).forEach(tb => out.push(table(tb)));
    if (ch.errors && ch.errors.length) out.push(errors(ch.errors));
    if (ch.practice && ch.practice.length) out.push(practice(ch.practice));
    if (ch.ask && ch.ask.length) { out.push(keep(label('Asked in interviews', 'solo'))); ch.ask.forEach(x => out.push(ask(x))); }
    (ch.blocks || []).forEach(function (b) {
      if (b.h) out.push(keep(h('h3', 'bk-h', b.h)));
      else if (b.p) out.push(h('p', 'bk-p', b.p));
      else if (b.list) { const ul = h('ul', 'bk-list'); b.list.forEach(x => ul.append(h('li', null, x))); out.push(ul); }
      else if (b.steps) b.steps.forEach((s, i) => out.push(step(i + 1, s)));
      else if (b.fix) out.push(fix(b.fix));
      else if (b.table) out.push(table(b.table, 'Table'));
      else if (b.qa) { q++; out.push(qa(q, b.qa)); }
    });
    return out;
  }

  function front(book) {
    const out = [];
    out.push(chapterHead('→', 'Start here', 'How to use this book', 'Made for revision. Read a chapter in a few minutes.'));
    const ul = h('ul', 'bk-list'); (book.use || []).forEach(x => ul.append(h('li', null, x))); out.push(ul);
    out.push(keep(label('The three marks', 'solo')));
    const marks = h('div', 'bk-marks');
    ['core', 'use', 'know'].forEach(function (k) { const row = h('p'); row.append(markDot(k), h('span', null, MARK_HELP[k])); marks.append(row); });
    out.push(marks);
    out.push(keep(label('Every chapter has the same parts', 'solo')));
    const parts = h('ol', 'bk-parts');
    [['Topics', 'the meaning in one line, then the command'], ['Compare', 'small tables for things that look alike'], ['If you see this', 'the error, and what to do'], ['Practice', 'tasks to do without notes'], ['Asked in interviews', 'the question and a clean answer']].forEach(function (p) { const li = h('li'); li.append(h('b', null, p[0]), h('span', null, p[1])); parts.append(li); });
    out.push(parts);
    if (book.note) out.push(h('p', 'bk-note', book.note));
    return out;
  }

  function toc(book, onGo) {
    const refs = {};
    const box = h('div', 'bk-contents');
    const out = { push: x => box.append(x) };
    box.dataset.brk = '1';
    box.append(chapterHead('≡', 'Index', 'Contents', null));
    function row(key, no, title, sub) {
      const a = h('a', 'bk-toc');
      a.href = '#bk-ch-' + key;
      a.append(h('b', 'bk-toc-no', no));
      const mid = h('span', 'bk-toc-mid'); mid.append(h('b', null, title)); if (sub) mid.append(h('span', null, sub));
      const pg = h('span', 'bk-toc-pg');
      refs[key] = pg;
      a.append(mid, pg);
      if (onGo) a.addEventListener('click', function (e) { e.preventDefault(); onGo(key); });
      out.push(a);
    }
    book.chapters.forEach(function (ch) {
      const names = (ch.topics || []).filter(Array.isArray).map(t => t[0]);
      const sub = names.length ? names.join(' · ') : (ch.blocks || []).filter(b => b.h).map(b => b.h.replace(/^Part \d\. /, '')).join(' · ');
      row(String(ch.no), pad2(ch.no), ch.title, sub);
    });
    row('cheat', '++', 'Cheat sheet', 'Every command in one place');
    return { blocks: [box], refs: refs };
  }

  function cheatBlocks(book) {
    const out = [];
    const head = chapterHead('++', 'One place', 'Cheat sheet', 'Every command of the book, one per line.');
    head.id = 'bk-ch-cheat';
    out.push(head);
    /* two columns, read down the left one and then down the right one */
    const groups = book.cheat || [];
    const total = groups.reduce((a, g) => a + g[1].length + 2, 0);
    const row = h('div', 'bk-cheat'), left = h('div', 'bk-cheat-col'), right = h('div', 'bk-cheat-col');
    let used = 0;
    groups.forEach(function (g) {
      const card = h('div', 'bk-cheat-card');
      card.append(h('b', null, g[0]), code(g[1].join('\n')));
      (used < total / 2 ? left : right).append(card);
      used += g[1].length + 2;
    });
    if (book.stuck && book.stuck.length) {
      const card = h('div', 'bk-cheat-card stuck');
      card.append(h('b', null, 'Stuck in a screen'));
      book.stuck.forEach(function (e) { const p = h('p'); p.append(h('span', null, e[0]), h('span', null, e[1])); card.append(p); });
      right.append(card);
    }
    row.append(left, right);
    out.push(row);
    if (book.credits) out.push(h('p', 'bk-credits', book.credits));
    return out;
  }

  /* ============================== one column, any screen ============================== */
  function flow(host, book) {
    host.textContent = '';
    host.classList.remove('paged'); host.classList.add('bk', 'flow');
    const st = stats(book);
    function sec(cls, blocks, id) { const s = h('section', 'bk-sec ' + cls); if (id) s.id = id; blocks.forEach(b => s.append(b)); host.append(s); return s; }
    function go(key) {
      const t = host.querySelector('#bk-sec-' + key);
      if (t) t.scrollIntoView({ block: 'start', behavior: document.documentElement.getAttribute('data-motion') === 'off' ? 'auto' : 'smooth' });
    }
    sec('cover', [cover(book, st)]);
    sec('front', front(book));
    const t = toc(book, go);
    sec('contents', t.blocks, 'bk-sec-toc');
    book.chapters.forEach(function (ch) {
      const blocks = chapterBlocks(ch);
      const s = sec('chapter', blocks, 'bk-sec-' + ch.no);
      const n = (ch.topics || []).filter(Array.isArray).length;
      t.refs[String(ch.no)].textContent = n ? n + ' topics' : '3 parts';
      s.dataset.title = pad2(ch.no) + ' · ' + ch.title;
    });
    sec('chapter cheat', cheatBlocks(book), 'bk-sec-cheat').dataset.title = 'Cheat sheet';
    t.refs.cheat.textContent = (book.cheat || []).length + ' groups';
    return { go: go, stats: st };
  }

  /* ============================== real pages ============================== */
  function paged(host, book) {
    host.textContent = '';
    host.classList.remove('flow'); host.classList.add('bk', 'paged');
    const st = stats(book), sheets = [], pageOf = {};
    function sheet(kind, right) {
      const s = h('section', 'sheet' + (kind ? ' ' + kind : ''));
      const body = h('div', 'sheet-body');
      if (kind === 'cover') s.append(body);
      else {
        const top = h('header', 'sheet-top');
        top.append(h('span', null, book.title + ' · ' + book.kicker), h('span', null, right || ''));
        s.append(top, body, h('footer', 'sheet-foot'));
      }
      s._body = body;
      host.append(s); sheets.push(s);
      return s;
    }
    const fits = s => s._body.scrollHeight <= s._body.clientHeight + 1;
    function pour(blocks, right) {
      let s = sheet('', right);
      const first = s;
      blocks.forEach(function (b) {
        if (b.dataset.brk && s._body.children.length) { if (b.dataset.right) right = b.dataset.right; s = sheet('', right); }
        s._body.append(b);
        if (fits(s)) return;
        if (s._body.children.length === 1) { s.dataset.over = '1'; return; }        // taller than one page
        const move = [b];
        b.remove();
        while (s._body.children.length > 1 && s._body.lastElementChild.dataset.keep) { const k = s._body.lastElementChild; k.remove(); move.unshift(k); }
        s = sheet('', right);
        move.forEach(m => s._body.append(m));
        if (!fits(s)) s.dataset.over = '1';
      });
      return first;
    }
    sheet('cover')._body.append(cover(book, st));
    const t = toc(book, null);
    t.blocks[0].dataset.right = 'Contents';
    pour(front(book).concat(t.blocks), 'How to use');
    book.chapters.forEach(function (ch) {
      const first = pour(chapterBlocks(ch), pad2(ch.no) + ' · ' + ch.title);
      pageOf[String(ch.no)] = sheets.indexOf(first) + 1;
    });
    pageOf.cheat = sheets.indexOf(pour(cheatBlocks(book), 'Cheat sheet')) + 1;
    sheets.forEach(function (s, i) { const f = s.querySelector('.sheet-foot'); if (f) f.textContent = String(i + 1); delete s._body; });
    Object.keys(t.refs).forEach(k => { t.refs[k].textContent = pageOf[k] ? String(pageOf[k]) : ''; });
    return { pages: sheets.length, over: host.querySelectorAll('.sheet[data-over]').length, stats: st, pageOf: pageOf };
  }

  J.book = { flow: flow, paged: paged, stats: stats, logo: logo, terrain: terrain, niceDate: niceDate };
})();
