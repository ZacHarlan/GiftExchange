// Offline support: keeps a copy of the app's own files so the page (and the Christmas
// countdown) opens with no connection once it has been visited, and can be added to a phone's
// home screen.
//
// Privacy: this file never sends anything anywhere. It only answers the page's own requests
// for its own files (same origin, GET), passing each one to the network exactly as the browser
// made it and keeping a copy of the reply. Requests to anywhere else are left alone.
// The network is always tried first, so a kept copy is used only when there is no connection
// and a new version of the site is never hidden by an old one.
const CACHE = 'gift-exchange-v1';
// This release of the app's files: a hash of them all, written by scripts/release.js (npm run
// stamp) and kept current by a test. Every release therefore changes this file, which is how an
// open page learns that a new version is out (UpdateWatch in script.js shows a banner).
const RELEASE = 'f6bf27a895ef';
const SHELL = [
    './', 'style.css', 'script.js', 'bad-santa.js', 'countdown.js', 'hanukkah.js',
    'manifest.webmanifest', 'countdown.webmanifest',
    'assets/hero.webp', 'assets/gift.webp', 'assets/countdown-strip.webp',
    'assets/countdown-land.webp', 'assets/countdown-near.webp',
    'assets/icon-192.png', 'assets/icon-countdown-192.png',
];

self.addEventListener('install', event => {
    // One missing file must not stop the rest from being kept.
    event.waitUntil(
        caches.open(CACHE)
            .then(cache => Promise.all(SHELL.map(url => cache.add(url).catch(() => { }))))
            .then(() => self.skipWaiting())
    );
});

self.addEventListener('activate', event => {
    event.waitUntil(
        caches.keys()
            .then(names => Promise.all(names.filter(name => name !== CACHE).map(name => caches.delete(name))))
            .then(() => self.clients.claim())
    );
});

self.addEventListener('fetch', event => {
    const request = event.request;
    if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
    event.respondWith(
        fetch(request)
            .then(reply => {
                // Whole, successful replies are kept (not the pieces a music player asks for).
                if (reply.status === 200) {
                    const copy = reply.clone();
                    caches.open(CACHE).then(cache => cache.put(request, copy)).catch(() => { });
                }
                return reply;
            })
            .catch(() => caches.match(request, { ignoreSearch: true }).then(kept => kept || Response.error()))
    );
});
