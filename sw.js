/* Service worker: makes the site installable and usable offline.

   Rule: the network wins. Every file is asked for again when you are online (a file that has not
   changed is not sent again), and the copy is kept. Offline (or when the network is slow) the last
   kept copy is used. So a new deploy shows up on the next load, with no version number to bump and
   no stale files.
   js/pwa.js puts the skill books into the same store (CACHE), so a book opens with no connection. */
const CACHE = 'ml-journey-v1';
const FONT_CACHE = 'ml-journey-fonts-v1';
const SHELL = ['./', 'index.html', 'manifest.webmanifest', 'icons/icon.svg'];
const SLOW_MS = 3500;

self.addEventListener('install', function (event) {
  event.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(SHELL); }).catch(function () {}).then(function () { return self.skipWaiting(); }));
});

self.addEventListener('activate', function (event) {
  event.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k.indexOf('ml-journey-') === 0 && k !== CACHE && k !== FONT_CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

function keep(cacheName, request, response) {
  if (response && (response.ok || response.type === 'opaque')) {
    const copy = response.clone();
    caches.open(cacheName).then(function (c) { return c.put(request, copy); }).catch(function () {});
  }
  return response;
}

/* Is a page being opened? A file that is being downloaded (the PDF of a skill book) also arrives as a navigation.
   It is not a page, so it must never be answered with the app's page. */
function isPage(request) {
  if (request.mode !== 'navigate') return false;
  const path = new URL(request.url).pathname;
  return !/\.[a-z0-9]+$/i.test(path) || /\.html?$/i.test(path);
}

/* Ask the server itself, every time. A plain fetch may be answered by the browser's own copy for some minutes
   after a deploy (GitHub Pages allows ten), and then a push does not show at once. */
function ask(request) {
  return fetch(request.url, { cache: 'no-cache', credentials: 'same-origin', redirect: request.redirect === 'manual' ? 'manual' : 'follow' });
}

/* fresh from the network; the kept copy if that fails or takes too long */
function networkFirst(request) {
  const page = isPage(request);
  return new Promise(function (resolve, reject) {
    let done = false;
    const fromCache = function () {
      return caches.match(request, { ignoreSearch: page }).then(function (hit) {
        return hit || (page ? caches.match('index.html') : undefined);
      });
    };
    const timer = setTimeout(function () {
      fromCache().then(function (hit) { if (hit && !done) { done = true; resolve(hit); } });
    }, SLOW_MS);
    ask(request).then(function (response) {
      clearTimeout(timer);
      keep(CACHE, request, response);
      if (!done) { done = true; resolve(response); }
    }, function () {
      clearTimeout(timer);
      fromCache().then(function (hit) { if (done) return; done = true; if (hit) resolve(hit); else reject(new TypeError('offline')); });
    });
  });
}

/* fonts change rarely: the kept copy first, refreshed in the background */
function cacheFirst(request) {
  return caches.match(request).then(function (hit) {
    const fresh = fetch(request).then(function (response) { return keep(FONT_CACHE, request, response); });
    if (hit) { fresh.catch(function () {}); return hit; }
    return fresh;
  });
}

/* a tap on the break notice brings the app to the front */
self.addEventListener('notificationclick', function (event) {
  event.notification.close();
  event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (list) {
    for (let i = 0; i < list.length; i++) { if ('focus' in list[i]) return list[i].focus(); }
    return self.clients.openWindow ? self.clients.openWindow('./') : undefined;
  }));
});

self.addEventListener('fetch', function (event) {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin === self.location.origin) event.respondWith(networkFirst(request));
  else if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') event.respondWith(cacheFirst(request));
  /* anything else (an AI service you set up in Settings) goes straight to the network, untouched */
});
