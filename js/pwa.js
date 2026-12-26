/* Install and offline: registers the service worker on a real website (https, or localhost while developing). */
(function () {
  if (!('serviceWorker' in navigator)) return;
  const local = location.hostname === 'localhost' || location.hostname === '127.0.0.1';
  if (location.protocol !== 'https:' && !local) return;
  window.addEventListener('load', function () {
    navigator.serviceWorker.register('sw.js').catch(function () { /* offline use is a bonus: the page works without it */ });
  });
})();
