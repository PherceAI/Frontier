// Solo guarda iconos y archivos con huella de Next. Nunca páginas ni datos:
// una lista de tareas vieja es peor que un aviso de «sin señal».
const CACHE = 'torre-v3';
const FIJOS = ['/icono-v2.svg', '/icono-192-v2.png', '/icono-512-v2.png'];

self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FIJOS)).catch(() => {}));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

const SIN_SENAL = `<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Sin señal</title><body style="font-family:system-ui;background:#fafafa;color:#171717;padding:5rem 1.5rem;max-width:26rem;margin:auto">
<h1 style="font-size:1.6rem;font-weight:400">Sin señal</h1><p>No podemos mostrarte tus tareas al día. Acércate a un lugar con internet.</p>
<button onclick="location.reload()" style="font:inherit;font-weight:600;padding:.8rem 1.2rem;border:0;border-radius:8px;background:#171717;color:#fff">Intentar otra vez</button>`;

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (e.request.mode === 'navigate') {
    e.respondWith(fetch(e.request).catch(() => new Response(SIN_SENAL, {headers: {'Content-Type': 'text/html; charset=utf-8'}})));
  } else if (self.location.hostname !== 'localhost' && url.pathname.startsWith('/_next/static/') || FIJOS.includes(url.pathname)) {
    e.respondWith(caches.match(e.request).then((hay) => hay || fetch(e.request).then((r) => {
      if (r.ok) { const copia = r.clone(); caches.open(CACHE).then((c) => c.put(e.request, copia)); }
      return r;
    })));
  }
});

// Avisos con la app cerrada. El mismo aviso nunca se muestra dos veces: comparte etiqueta y se reemplaza.
self.addEventListener('push', (e) => {
  const a = e.data.json();
  e.waitUntil(self.registration.showNotification(a.titulo, {
    body: a.texto, tag: a.id, icon: '/icono-192-v2.png', badge: '/icono-192-v2.png', data: {ruta: a.ruta}, requireInteraction: a.nivel === 3, vibrate: a.nivel === 3 ? [200, 80, 200, 80, 200] : [120],
  }));
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const ruta = new URL(e.notification.data.ruta, self.location.origin).href;
  e.waitUntil(self.clients.matchAll({type: 'window', includeUncontrolled: true}).then((ventanas) => {
    const abierta = ventanas[0];
    return abierta ? abierta.focus().then((v) => v.navigate(ruta)).catch(() => self.clients.openWindow(ruta)) : self.clients.openWindow(ruta);
  }));
});
