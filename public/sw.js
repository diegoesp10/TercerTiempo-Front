// Service worker de Tercer Tiempo: hace la web instalable como app, enseña una página propia cuando no hay conexión y
// recibe las notificaciones push de los avisos. No guarda datos de nadie: solo esa página y el escudo. Lo registra
// src/utils/serviceWorker.ts; la API, si está en otro sitio (desarrollo), viene en su dirección (?api=).
'use strict';

const OFFLINE_CACHE = 'tt-offline-v1';
const OFFLINE_URL = '/offline.html';
const OFFLINE_FILES = [OFFLINE_URL, '/icons/icon-192.png'];
const API = new URL(self.location.href).searchParams.get('api') || '';

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(OFFLINE_CACHE)
      .then((cache) => cache.addAll(OFFLINE_FILES.map((url) => new Request(url, { cache: 'reload' }))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      await Promise.all(names.filter((name) => name.startsWith('tt-') && name !== OFFLINE_CACHE).map((name) => caches.delete(name)));
      // Mientras arranca el service worker, el navegador ya va pidiendo la página: abrirla no tarda más por él.
      if (self.registration.navigationPreload) await self.registration.navigationPreload.enable();
      await self.clients.claim();
    })(),
  );
});

// Solo las páginas (no la API ni los vídeos): siempre de la red y, si no hay conexión, la página sin conexión.
self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET' || request.mode !== 'navigate') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith('/api/') || url.pathname.startsWith('/media/')) return;
  event.respondWith(
    (async () => {
      try {
        const preloaded = await event.preloadResponse;
        if (preloaded) return preloaded;
        return await fetch(request);
      } catch {
        const cache = await caches.open(OFFLINE_CACHE);
        return (await cache.match(OFFLINE_URL)) || Response.error();
      }
    })(),
  );
});

// Un aviso nuevo: título y texto como en la campanita (lo delicado ya viene genérico de la API) y, al tocarlo, su página.
self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { body: event.data ? event.data.text() : '' };
  }
  const tag = typeof data.tag === 'string' && data.tag ? data.tag : undefined;
  const options = {
    body: typeof data.body === 'string' ? data.body : '',
    icon: '/icons/icon-192.png',
    badge: '/icons/badge-96.png',
    lang: 'es',
    timestamp: Date.now(),
    data: { url: typeof data.url === 'string' ? data.url : '/', alertId: typeof data.alertId === 'string' ? data.alertId : null },
  };
  // El mismo aviso otra vez (una convocatoria cambiada) sustituye al anterior y vuelve a sonar.
  if (tag) {
    options.tag = tag;
    options.renotify = true;
  }
  event.waitUntil(self.registration.showNotification(typeof data.title === 'string' && data.title ? data.title : 'Tercer Tiempo', options));
});

// Solo rutas de la propia web: lo que no lo sea abre el inicio.
function pageOf(data) {
  const path = data && typeof data.url === 'string' && data.url.startsWith('/') && !data.url.startsWith('//') ? data.url : '/';
  const url = new URL(path, self.location.origin);
  if (data && data.alertId) url.searchParams.set('aviso', data.alertId);
  return url.pathname + url.search + url.hash;
}

// La app abierta abre la página sin recargarse (src/pwa.ts contesta); si no contesta, se navega.
function openIn(client, path) {
  return new Promise((resolve) => {
    const channel = new MessageChannel();
    const timer = setTimeout(() => resolve(false), 1500);
    channel.port1.onmessage = () => {
      clearTimeout(timer);
      resolve(true);
    };
    client.postMessage({ type: 'tt-open', path }, [channel.port2]);
  });
}

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const path = pageOf(event.notification.data);
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      const client = windows.find((w) => new URL(w.url).origin === self.location.origin);
      if (!client) {
        await self.clients.openWindow(path);
        return;
      }
      await client.focus();
      if (await openIn(client, path)) return;
      try {
        await client.navigate(path);
      } catch {
        await self.clients.openWindow(path);
      }
    })(),
  );
});

function fromBase64Url(value) {
  const base64 = value.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(value.length / 4) * 4, '=');
  return Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
}

// El navegador ha cambiado la suscripción por su cuenta: se manda la nueva a la API con la anterior y su secreto, que
// prueban que es la misma persona (sin sesión: puede pasar con la web cerrada).
self.addEventListener('pushsubscriptionchange', (event) => {
  const old = event.oldSubscription;
  if (!old) return;
  event.waitUntil(
    (async () => {
      let fresh = event.newSubscription;
      if (!fresh) {
        const response = await fetch(`${API}/api/push/config`);
        const config = response.ok ? await response.json() : null;
        if (!config || !config.available || !config.publicKey) return;
        fresh = await self.registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: fromBase64Url(config.publicKey) });
      }
      const before = old.toJSON();
      const after = fresh.toJSON();
      await fetch(`${API}/api/push/renew`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          oldEndpoint: old.endpoint,
          oldAuth: before.keys && before.keys.auth,
          endpoint: after.endpoint,
          p256dh: after.keys && after.keys.p256dh,
          auth: after.keys && after.keys.auth,
        }),
      });
    })(),
  );
});
