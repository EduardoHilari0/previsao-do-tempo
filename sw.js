/* Service worker: guarda os arquivos do app para abrir rápido e funcionar sem internet.
   A previsão em si fica salva pelo app (localStorage), então aqui só cuidamos dos arquivos. */
const VERSAO = 'ceu-aberto-v2';
const ARQUIVOS = [
  './', 'index.html', 'css/style.css', 'js/icones.js', 'js/clima.js', 'js/ceu.js', 'js/app.js',
  'img/icone.svg', 'img/icone-180.png', 'img/icone-192.png', 'img/icone-512.png', 'manifest.webmanifest',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSAO).then((c) => c.addAll(ARQUIVOS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((chaves) => Promise.all(chaves.filter((k) => k !== VERSAO).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return; // APIs do tempo vão direto à rede
  // Rede primeiro (para pegar atualizações), cache se estiver sem internet.
  e.respondWith(
    fetch(e.request)
      .then((r) => { const copia = r.clone(); caches.open(VERSAO).then((c) => c.put(e.request, copia)); return r; })
      .catch(() => caches.match(e.request, { ignoreSearch: true }))
  );
});
