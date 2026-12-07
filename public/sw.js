// Solo guarda iconos y archivos con huella de Next. Nunca páginas ni datos:
// una lista de tareas vieja es peor que un aviso de «sin señal».
const CACHE = 'torre-v1';
const FIJOS = ['/icono.svg', '/icono-192.png', '/icono-512.png'];

self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FIJOS)).catch(() => {}));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

const SIN_SENAL = `<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Sin señal</title><body style="font-family:system-ui;background:#edf1f5;color:#10233b;padding:5rem 1.5rem;max-width:26rem;margin:auto">
<h1 style="font-size:1.4rem">Sin señal</h1><p>No podemos mostrarte tus tareas al día. Acércate a un lugar con internet.</p>
<button onclick="location.reload()" style="font:inherit;font-weight:700;padding:.8rem 1.2rem;border:0;border-radius:6px;background:#10233b;color:#fff">Intentar otra vez</button>`;

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (e.request.mode === 'navigate') {
    e.respondWith(fetch(e.request).catch(() => new Response(SIN_SENAL, {headers: {'Content-Type': 'text/html; charset=utf-8'}})));
  } else if (url.pathname.startsWith('/_next/static/') || FIJOS.includes(url.pathname)) {
    e.respondWith(caches.match(e.request).then((hay) => hay || fetch(e.request).then((r) => {
      if (r.ok) { const copia = r.clone(); caches.open(CACHE).then((c) => c.put(e.request, copia)); }
      return r;
    })));
  }
});
