// Offline support: the whole calculator is cached on the first visit.
// Online, every file comes from the server, so an update shows at once; the cache is
// used only without a connection, or for a file the server has not sent within SLOW ms
// (below). On such a slow connection the files of one load can then be a mix of the copy
// kept and a newer one, till the next load. CACHE is named by the version of manifest.json and
// a sum of every other file here, set by scripts/sync-web.sh: any change of them is a new
// sw.js, so this is installed again, keeps the new files, and the old copy goes.
const CACHE = 'calculator-2.5.75-78394d6f';
const FILES = [
    './', 'index.html', 'manifest.webmanifest',
    'css/style.css', 'css/options.css', 'css/site.css',
    'js/app.js', 'js/lang.js', 'js/engine.js', 'js/formulas.js', 'js/maths.js', 'js/graph.js', 'js/chem-panel.js', 'js/phys-panel.js', 'js/bio-panel.js', 'js/solve-panel.js', 'js/numbers-panel.js', 'js/notes.js', 'js/routes.js', 'js/main.js', 'js/options.js', 'js/tips.js', 'js/units.js', 'js/icons.js', 'js/chem.js', 'js/physics.js', 'js/biology.js',
    'js/page/reader.js', 'js/page/statistics.js', 'js/page/converter.js', 'js/page/numbers.js', 'js/page/solve.js', 'js/page/graph.js', 'js/page/formulas.js',
    'js/page/chemistry.js', 'js/page/physics.js', 'js/page/biology.js',
    'fonts/Play-Regular.woff2', 'fonts/Play-Bold.woff2',
    'imgs/icon.png', 'imgs/icon128.png', 'imgs/icon-192.png', 'imgs/icon-512.png',
    'imgs/icon-maskable-512.png', 'imgs/apple-touch-icon.png', 'imgs/og-image.png'
];
// and what the language in use needs, as the page registers this with it (app.js), sw.js?lang=ar: the English of
// each name and its words (lang.js), and for one in Arabic letters their font; in English, none of them. A
// language of a country, pt-BR, with the words of pt where there are any
const LANG = new URL(location.href).searchParams.get('lang') || 'en';
const LANG_FILES = LANG === 'en' ? [] : ['js/lang/en.js', 'js/lang/' + LANG + '.js']
    .concat(/^(ar|fa|ur)\b/.test(LANG) ? ['fonts/NotoKufiArabic-Regular.woff2', 'fonts/NotoKufiArabic-Bold.woff2'] : []);
const LANG_BASE = LANG.includes('-') ? ['js/lang/' + LANG.split('-')[0] + '.js'] : [];

// 'reload' skips the browser's own cache, so the copies kept are the new ones
self.addEventListener('install', (event) => {
    event.waitUntil(
        caches.open(CACHE)
            .then((cache) => cache.addAll(FILES.concat(LANG_FILES).map((file) => new Request(file, { cache: 'reload' })))
                .then(() => Promise.all(LANG_BASE.map((file) => cache.add(new Request(file, { cache: 'reload' })).catch(() => { })))))
            .then(() => self.skipWaiting())
    );
});

self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys()
            .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
            .then(() => self.clients.claim())
    );
});

// the network first ('no-cache' asks the server whether the file changed), keeping a copy
// for offline; the cached copy when the network fails, or has not answered in SLOW ms, as on a
// poor connection, the copy still kept from the network as it comes
const SLOW = 3000;

// The page of an address not kept, as physics/motion/ opened offline the first time (scripts/pages.js): the calculator's
// own, its files by the address of its folder, as the base of a page in another folder is; it opens on that address.
// Only of a tool's address, and only offline: examples.html or admin.html not kept yet is not the calculator
/* global CalcRoutes */
importScripts('js/routes.js');
const toolAddress = (url) => {
    const scope = new URL(self.registration.scope).pathname;
    const path = new URL(url).pathname;
    return path.startsWith(scope) && CalcRoutes.TOOLS.some((tool) => path.slice(scope.length).split('/')[0] === tool.path);
};
const offlinePage = () => caches.match('index.html')
    .then((page) => page && page.text())
    .then((html) => html && new Response(html.replace('<base href="./">', '<base href="' + self.registration.scope + '">'), {
        headers: { 'Content-Type': 'text/html; charset=utf-8' }
    }));

self.addEventListener('fetch', (event) => {
    const request = event.request;

    if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return;
    const network = fetch(request, { cache: 'no-cache' })
        .then((response) => {
            if (response.ok) {
                const copy = response.clone();
                return caches.open(CACHE).then((cache) => cache.put(request, copy)).catch(() => { }).then(() => response);
            }
            return response;
        });
    const cached = () => caches.match(request, { ignoreSearch: true });

    event.waitUntil(network.catch(() => { }));
    event.respondWith(new Promise((answer) => {
        const late = setTimeout(() => cached().then((copy) => copy && answer(copy)), SLOW);

        network
            .then((response) => {
                clearTimeout(late);
                answer(response);
            })
            .catch(() => {
                clearTimeout(late);
                cached()
                    .then((copy) => copy || (request.mode === 'navigate' && toolAddress(request.url) ? offlinePage() : undefined))
                    .then((copy) => answer(copy || Response.error()));
            });
    }));
});
