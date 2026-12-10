/* Service worker: rende l'app installabile e apribile anche offline (i dati restano quelli salvati). */
const CACHE = 'finanze-v86';
// I file con ?v=N devono avere lo stesso numero usato in index.html (aggiornarli insieme a ogni rilascio)
const SHELL = ['./', 'index.html', 'styles.css?v=40', 'demo.js?v=2', 'app.js?v=84', 'archivio.js?v=3', 'archivio-web.js?v=2', 'ds/ds.css?v=2', 'ds/app.css?v=37', 'ds/moto.css?v=2', 'ds/palette.css?v=1', 'ds/icone.js?v=2', 'vendor/chart.umd.min.js', 'vendor/xlsx.mini.min.js', 'vendor/fonts/inter.woff2', 'vendor/fonts/fraunces.woff2', 'manifest.webmanifest',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/maskable-512.png',
  'icons/favicon.svg', 'icons/favicon-32.png', 'icons/apple-touch-icon.png', 'icons/icona.svg'];
const ATTESA_RETE = 4000;
const CONDIVISI = 'finanze-condivisi'; // file ricevuti con "Condividi → Finanze" (letti da app.js) // con rete lenta, dopo 4 secondi si usa la copia salvata

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE && k !== CONDIVISI).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

async function copiaSalvata(req) {
  return (await caches.match(req)) || (await caches.match(req, { ignoreSearch: true })) ||
    (req.mode === 'navigate' ? caches.match('index.html') : undefined);
}

// Prima la rete (così gli aggiornamenti arrivano subito); se sei offline o la rete non risponde
// entro qualche secondo, la copia salvata.
self.addEventListener('fetch', e => {
  const req = e.request;
  // "Condividi → Finanze" (08/12/2026): Android invia il file qui; lo salvo e apro l'app sull'Importa
  if (req.method === 'POST' && new URL(req.url).pathname.endsWith('/share-target')) {
    e.respondWith((async () => {
      try {
        const fd = await req.formData();
        const file = fd.get('file');
        // 10/12/2026 (sicurezza): solo file di dimensione ragionevole (un estratto conto pesa pochi MB)
        if (file && file.size && file.size <= 100 * 1024 * 1024) {
          await (await caches.open(CONDIVISI)).put('condiviso', new Response(file, {
            headers: { 'Content-Type': file.type || 'application/octet-stream', 'X-Nome': encodeURIComponent(file.name || 'estratto-conto.xlsx') } }));
        }
      } catch (err) { /* nessun file leggibile: si apre comunque l'app */ }
      return Response.redirect(new URL('./?condiviso=1', self.registration.scope).href, 303);
    })());
    return;
  }
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith((async () => {
    // no-cache: chiede sempre al server se il file è cambiato (niente copie vecchie dalla cache del browser)
    const rete = fetch(req, { cache: 'no-cache' }).then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
      return res;
    });
    const salvata = await copiaSalvata(req);
    if (!salvata) return rete.catch(() => Response.error());
    const lenta = new Promise(r => setTimeout(() => r(null), ATTESA_RETE));
    const res = await Promise.race([rete.catch(() => null), lenta]);
    return res || salvata;
  })());
});
