// Service worker de Runa Stock (patrón de Runa Forge, sin modo offline).
//
// Runa Stock requiere conexión (D-4): no se guardan páginas ni datos para usarlos sin internet,
// porque una venta o una recepción "a medias" es peor que un aviso claro. Este worker existe para
// que la app sea instalable y cargue rápido:
// - Estáticos con hash de Next e íconos: Stale-While-Revalidate (cambian de nombre en cada build).
// - Navegación: siempre a la red; si no hay red, una página mínima de "Sin conexión".
// - `/api/*`, Firebase y cualquier otro origen: ni se tocan.

const CACHE_VERSION = "v1";
const CACHE_NAME = `runa-stock-${CACHE_VERSION}`;

const OFFLINE_HTML = `<!doctype html><html lang="es"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>Sin conexión · Runa Stock</title>
<style>body{margin:0;min-height:100svh;display:grid;place-items:center;background:#09090b;color:#fafafa;
font-family:system-ui,sans-serif;text-align:center;padding:24px}p{color:#a1a1aa;max-width:28rem}
button{margin-top:16px;padding:10px 18px;border-radius:8px;border:0;background:#14b8a6;color:#042f2e;
font-weight:600;font-size:15px}</style></head><body><main><h1>Sin conexión</h1>
<p>Runa Stock necesita internet para no perder ninguna venta ni recepción. Revisa tu conexión y vuelve a intentar.</p>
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
  if (url.pathname.startsWith("/api/")) return;

  if (request.mode === "navigate") {
    event.respondWith(networkOnly(request));
    return;
  }
  if (isStaticAsset(url)) event.respondWith(staleWhileRevalidate(request));
});
