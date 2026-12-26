/* The host: where this page runs.
   This is the plain-website build. There is no hosted home here, so progress stays in this
   browser, and Settings can copy it to another device. Every other file asks J.host. */
(function () {
  const J = window.J = window.J || {};
  J.host = {
    present: false,
    use: function () { return Promise.resolve(null); },
    hot: null,
    /* a skill book is a PDF file of this site: the browser downloads it */
    canSave: function () { return Promise.resolve(true); },
    warm: function () {},
    save: function (book) {
      const start = function (href) {
        const a = document.createElement('a');
        a.href = href; a.download = book.name; a.rel = 'noopener';
        document.body.append(a); a.click(); a.remove();
        return { status: 'started' };
      };
      try {
        /* with no connection the file comes from the copy that js/pwa.js keeps on this device */
        if (navigator.onLine === false && 'caches' in window) {
          return caches.match(book.file).then(function (hit) {
            if (!hit) throw { code: 'offline' };
            return hit.blob().then(function (blob) {
              const href = URL.createObjectURL(new Blob([blob], { type: 'application/pdf' }));
              setTimeout(function () { URL.revokeObjectURL(href); }, 60000);
              return start(href);
            });
          }, function () { throw { code: 'offline' }; });
        }
        return Promise.resolve(start(book.file));
      } catch (e) { return Promise.reject({ code: 'unavailable' }); }
    }
  };
})();
