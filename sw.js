/*
 * Service worker – gör att StackOut kan installeras som app och att single player
 * fungerar utan internet.
 *
 * Strategi:
 * - Spelets egna filer hämtas från nätet i första hand (och sparas i cachen). Svarar
 *   nätet inte inom NETWORK_TIMEOUT_MS, eller är man offline, används cachen.
 *   Därför får man alltid den senaste versionen när man är uppkopplad.
 * - Anrop med frågesträng (t.ex. versionskontrollen version.json?check=...) sparas inte.
 * - PeerJS-biblioteket från unpkg sparas i cachen. Allt annat från andra servrar
 *   (PeerJS-servern för onlinespel) går orört till nätet.
 *
 * Läggs en ny fil till i spelet ska den också läggas till i PRECACHE nedan.
 * Versionsnumret står i version.json (se js/controllers/VersionController.js).
 */
const CACHE = 'stackout-cache-v1';
const NETWORK_TIMEOUT_MS = 4000;
const CDN_HOSTS = ['unpkg.com'];

const PRECACHE = [
    './',
    'index.html',
    'manifest.webmanifest',
    'version.json',
    'css/styles.css',
    'icons/icon.svg',
    'icons/icon-alert.svg',
    'icons/icon-192.png',
    'icons/icon-512.png',
    'icons/icon-maskable-512.png',
    'icons/apple-touch-icon.png',
    'icons/flag-se.svg',
    'icons/flag-gb.svg',
    'js/app.js',
    'js/models/config.js',
    'js/models/GameModel.js',
    'js/models/SessionModel.js',
    'js/models/StatsModel.js',
    'js/models/ChatModel.js',
    'js/models/PreferencesModel.js',
    'js/i18n/I18n.js',
    'locales/sv.locale.js',
    'locales/en.locale.js',
    'js/views/ViewUtils.js',
    'js/views/CardRenderer.js',
    'js/views/SoundView.js',
    'js/views/AnimationView.js',
    'js/views/DragView.js',
    'js/views/GameView.js',
    'js/views/SetupView.js',
    'js/views/StatsView.js',
    'js/views/ChatView.js',
    'js/views/AttentionView.js',
    'js/views/UpdateView.js',
    'js/views/EffectsView.js',
    'js/controllers/GameController.js',
    'js/controllers/SetupController.js',
    'js/controllers/NetworkController.js',
    'js/controllers/StatsController.js',
    'js/controllers/ChatController.js',
    'js/controllers/VersionController.js',
    'js/controllers/ConsoleController.js'
];

self.addEventListener('install', (event) => {
    event.waitUntil(
        caches.open(CACHE)
            // cache: 'reload' går förbi webbläsarens HTTP-cache, så att cachen får färska filer.
            .then(cache => cache.addAll(PRECACHE.map(url => new Request(url, { cache: 'reload' }))))
            .then(() => self.skipWaiting())
    );
});

self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys()
            .then(keys => Promise.all(keys.filter(key => key !== CACHE).map(key => caches.delete(key))))
            .then(() => self.clients.claim())
    );
});

self.addEventListener('fetch', (event) => {
    const req = event.request;
    if (req.method !== 'GET') return;
    const url = new URL(req.url);

    if (url.origin === self.location.origin) {
        event.respondWith(networkFirst(event, req, url));
    } else if (CDN_HOSTS.includes(url.hostname)) {
        event.respondWith(cacheFirst(req));
    }
});

async function networkFirst(event, req, url) {
    const cache = await caches.open(CACHE);
    const isPage = req.mode === 'navigate';
    // Sidan kan ha ?room=KOD i adressen; i cachen finns den som './'.
    const cacheKey = isPage ? './' : req;
    const cacheable = isPage || !url.search;

    const network = fetch(isPage ? req : new Request(req, { cache: 'no-cache' })).then(res => {
        if (res.ok && cacheable) {
            event.waitUntil(cache.put(cacheKey, res.clone()));
        }
        return res;
    });
    network.catch(() => {});

    const timeout = new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), NETWORK_TIMEOUT_MS));
    try {
        return await Promise.race([network, timeout]);
    } catch (e) {
        const cached = await cache.match(cacheKey, { ignoreSearch: isPage });
        if (cached) return cached;
        return network;
    }
}

async function cacheFirst(req) {
    const cache = await caches.open(CACHE);
    const cached = await cache.match(req);
    if (cached) return cached;
    const res = await fetch(req);
    if (res.ok || res.type === 'opaque') cache.put(req, res.clone());
    return res;
}
