/* book.html: one skill book as real A5 pages. Printing this page gives the PDF.
   Address: book.html?id=git */
(function () {
  const J = window.J = window.J || {};
  const host = document.getElementById('book');
  const id = (new URLSearchParams(location.search).get('id') || 'git').replace(/[^a-z0-9-]/g, '');
  function say(text) { host.textContent = ''; const p = document.createElement('p'); p.style.cssText = 'color:#fff;font:16px system-ui;padding:40px'; p.textContent = text; host.append(p); }
  function draw() {
    const book = J.books && J.books[id];
    if (!book) { say('This book is not here yet.'); return; }
    const out = J.book.paged(host, book);
    document.title = book.title + ': ' + book.kicker.toLowerCase();
    document.documentElement.dataset.pages = String(out.pages);
    document.documentElement.dataset.over = String(out.over);
  }
  const s = document.createElement('script');
  s.src = 'books/' + id + '.js';
  s.onload = function () {
    /* the page breaks are measured, so the real fonts must be in first */
    const wait = document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve();
    const fonts = ['800 20px Archivo', '400 12px Archivo', '500 12px "JetBrains Mono"', '900 20px Doto'];
    const load = document.fonts && document.fonts.load ? Promise.all(fonts.map(f => document.fonts.load(f).catch(() => null))) : Promise.resolve();
    let done = false;
    const go = function () { if (done) return; done = true; draw(); };
    Promise.all([wait, load]).then(go, go);
    setTimeout(go, 6000);
  };
  s.onerror = function () { say('This book is not here yet.'); };
  document.head.append(s);
})();
