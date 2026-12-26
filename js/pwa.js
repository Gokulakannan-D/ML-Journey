/* Install and offline: registers the service worker on a real website (https, or localhost while developing),
   and keeps the skill books on this device. */
(function () {
  if (!('serviceWorker' in navigator)) return;
  const local = location.hostname === 'localhost' || location.hostname === '127.0.0.1';
  if (location.protocol !== 'https:' && !local) return;
  window.addEventListener('load', function () {
    navigator.serviceWorker.register('sw.js').catch(function () { /* offline use is a bonus: the page works without it */ });
    setTimeout(keepBooks, 5000);                          // after the page has settled
  });

  /* A skill book is for revision anywhere, so its words and its PDF are kept on this device: the book then opens and
     downloads with no connection. Each file is fetched once, and again only when the book is made again.
     A phone that is saving data waits: there a book is kept when it is first opened. */
  const STORE = 'ml-journey-v1', KEPT = 'mlj:bookkept';   // STORE is the CACHE of sw.js
  function keepBooks() {
    const list = window.J && window.J.bookList, net = navigator.connection;
    if (!list || !('caches' in window) || navigator.onLine === false) return;
    if (net && (net.saveData || /2g/.test(net.effectiveType || ''))) return;
    let kept = {};
    try { kept = JSON.parse(localStorage.getItem(KEPT) || '{}'); } catch (e) { kept = {}; }
    if (!kept || typeof kept !== 'object') kept = {};
    caches.open(STORE).then(function (store) {
      Object.keys(list).forEach(function (id) {
        const b = list[id], stamp = b.made + '/' + b.kb, files = ['books/' + id + '.js', b.file].filter(Boolean);
        Promise.all(files.map(function (f) { return kept[id] === stamp ? store.match(f) : undefined; })).then(function (hits) {
          if (hits.every(Boolean)) return;                 // already on this device
          return Promise.all(files.map(function (f) {
            return fetch(f, { cache: 'no-cache' }).then(function (r) { if (r.status !== 200) throw new Error(f); return store.put(f, r); });
          })).then(function () {
            kept[id] = stamp;
            try { localStorage.setItem(KEPT, JSON.stringify(kept)); } catch (e) { /* the files are kept all the same */ }
          });
        }).catch(function () { /* the next visit tries again */ });
      });
    }).catch(function () { /* no storage here: the books still work online */ });
  }
})();
