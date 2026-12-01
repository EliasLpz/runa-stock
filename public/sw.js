// Service worker de Runa Stock (patrón de Runa Forge, sin modo offline).
//
// Runa Stock requiere conexión (D-4): no se guardan páginas ni datos para usarlos sin internet,
// porque una venta o una recepción "a medias" es peor que un aviso claro. Este worker existe para
// que la app sea instalable y cargue rápido:
// - Estáticos con hash de Next e íconos: Stale-While-Revalidate (cambian de nombre en cada build).
// - Navegación: siempre a la red; si no hay red, una página mínima de "Sin conexión".
// - `/api/*`, Firebase y cualquier otro origen: ni se tocan.
// - En `localhost` no se guarda nada: el worker se registra al activar las notificaciones y, en
//   desarrollo, una caché de estáticos serviría código viejo después de cada cambio.
// - Notificaciones push (Ajustes 3, patrón de Runa Forge): ver los listeners del final.
// - Sin la marca escrita (1.2.0): en el dominio propio de una bodega la app es la suya; el aviso sin
//   conexión es genérico y el ícono de las notificaciones es `/icon.png`, que ahí es el de ella.

const CACHE_VERSION = "v3";
const CACHE_NAME = `runa-stock-${CACHE_VERSION}`;

const OFFLINE_HTML = `<!doctype html><html lang="es"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>Sin conexión</title>
<style>body{margin:0;min-height:100svh;display:grid;place-items:center;background:#09090b;color:#fafafa;
font-family:system-ui,sans-serif;text-align:center;padding:24px}p{color:#a1a1aa;max-width:28rem}
button{margin-top:16px;padding:10px 18px;border-radius:8px;border:0;background:#14b8a6;color:#042f2e;
font-weight:600;font-size:15px}</style></head><body><main><h1>Sin conexión</h1>
<p>Se necesita internet para no perder ninguna venta ni recepción. Revisa tu conexión y vuelve a intentar.</p>
<button onclick="location.reload()">Reintentar</button></main></body></html>`;

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(["/icons/icon-192.png", "/icons/icon-512.png"]))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))),
      )
      .then(() => self.clients.claim()),
  );
});

function isStaticAsset(url) {
  return url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icons/");
}

async function staleWhileRevalidate(request) {
  const cache = await caches.open(CACHE_NAME);
  const cached = await cache.match(request);
  const network = fetch(request)
    .then((response) => {
      if (response.ok) cache.put(request, response.clone());
      return response;
    })
    .catch(() => cached);
  return cached ?? network;
}

async function networkOnly(request) {
  try {
    return await fetch(request);
  } catch {
    return new Response(OFFLINE_HTML, {
      status: 503,
      headers: { "Content-Type": "text/html; charset=utf-8" },
    });
  }
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;
  if (self.location.hostname === "localhost" || self.location.hostname === "127.0.0.1") return;
  if (url.pathname.startsWith("/api/")) return;

  if (request.mode === "navigate") {
    event.respondWith(networkOnly(request));
    return;
  }
  if (isStaticAsset(url)) event.respondWith(staleWhileRevalidate(request));
});

// Notificaciones push vía FCM. El servidor manda el aviso SIEMPRE en `data` (nunca en
// `notification`), así el navegador no muestra nada por su cuenta y aquí se decide: si alguna
// pestaña del panel tiene el foco, esa pestaña ya enseña el aviso como toast y una notificación
// nativa lo duplicaría; sólo se muestra cuando la app está cerrada, minimizada o en segundo plano.
self.addEventListener("push", (event) => {
  if (!event.data) return;
  let payload;
  try {
    payload = event.data.json();
  } catch {
    return;
  }
  const data = payload.data ?? payload;
  // En el dominio propio de una bodega, `/icon.png` es su ícono (`src/proxy.ts`, 1.2.0).
  const title = data.title || "Aviso";
  const body = data.body || "";
  const url = data.url || "/";
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clientList) => {
      if (clientList.some((client) => client.focused)) return undefined;
      return self.registration.showNotification(title, {
        body,
        icon: "/icon.png",
        // Android usa el badge como máscara de alfa: monocromo y con fondo transparente.
        badge: "/icons/badge-96.png",
        tag: data.tag || undefined,
        data: { url },
      });
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = event.notification.data?.url || "/";
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clientList) => {
      const existing = clientList.find((client) => new URL(client.url).pathname === url);
      if (existing) return existing.focus();
      return self.clients.openWindow(url);
    }),
  );
});
