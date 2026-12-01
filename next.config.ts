import type { NextConfig } from "next";

/**
 * CSP para una app Firebase Web SDK (Auth + Firestore + Storage + App Check/reCAPTCHA), copiada
 * de Runa Forge **sin** `*.sentry.io`, sin teselas de mapa y con el `authDomain` de este proyecto
 * (`runa-stock.firebaseapp.com`) en `frame-src`.
 *
 * - `'unsafe-inline'` en script/style es una concesión pragmática: el App Router inyecta
 *   estilos/estado inline.
 * - `'unsafe-eval'` SOLO fuera de producción: React DevTools y Fast Refresh evalúan código.
 * - `'wasm-unsafe-eval'`, `connect-src data:`, `frame-src blob:` y `worker-src blob:` quedan
 *   desde ya para `@react-pdf/renderer` (remisión de la Fase 6, cotización de la Fase 8): su motor
 *   de layout (`yoga-layout`) instancia WebAssembly desde un `data:` URI, la vista previa es un
 *   `<iframe>` sobre un `blob:` y las imágenes se decodifican en un Worker `blob:` (FIX-1318 de
 *   Runa Forge). Sin ellas la generación del PDF aborta en producción sin fallback.
 * - Un dominio propio de bodega (Fase 14) que use su propio `authDomain` se agrega aquí.
 * - reCAPTCHA Enterprise (App Check, 1.0.4): además del script de `www.google.com`/`www.gstatic.com`
 *   y su iframe, hace `fetch` a `https://www.google.com/recaptcha/enterprise/clr` (1.1.4: lo bloqueaba
 *   `connect-src`). El canje del token va a `content-firebaseappcheck.googleapis.com` y la API de
 *   Enterprise a `recaptchaenterprise.googleapis.com`, ambos dentro de `*.googleapis.com`. Ruta de
 *   Google: https://cloud.google.com/recaptcha/docs/content-security-policy
 */
const IS_PRODUCTION = process.env.NODE_ENV === "production";

/** Emuladores locales (Fase 16, `npm run test:e2e:emulators`): sólo fuera de producción. */
const EMULATOR_ORIGINS =
  !IS_PRODUCTION && process.env.NEXT_PUBLIC_USE_FIREBASE_EMULATORS === "true"
    ? " http://127.0.0.1:9099 http://127.0.0.1:8080 http://127.0.0.1:9199"
    : "";

const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'${IS_PRODUCTION ? "" : " 'unsafe-eval'"} https://apis.google.com https://www.gstatic.com https://www.google.com`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https://firebasestorage.googleapis.com https://*.googleusercontent.com https://tile.openstreetmap.org",
  "font-src 'self' data:",
  `connect-src 'self' data: https://*.googleapis.com https://firebasestorage.googleapis.com https://identitytoolkit.googleapis.com https://securetoken.googleapis.com wss://*.firebaseio.com https://www.google.com/recaptcha/ https://recaptcha.google.com/recaptcha/${EMULATOR_ORIGINS}`,
  "frame-src 'self' blob: https://accounts.google.com https://www.google.com https://recaptcha.google.com https://runa-stock.firebaseapp.com https://*.firebaseapp.com",
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

const nextConfig: NextConfig = {
  experimental: {
    agentFeedback: true,
  },
  cacheComponents: true,
  // Lectores que sólo leen el `<head>`: la lista de Next (`html-bots.ts`) más la marca que
  // `src/proxy.ts` pone en las páginas de una bodega (1.2.2, `HEAD_METADATA_MARKER`). En App
  // Hosting el agente real (p. ej. "WhatsApp/… W") no llega a la app y los metadatos de la bodega
  // se iban en streaming dentro del `<body>`: WhatsApp enseñaba sólo el dominio.
  htmlLimitedBots:
    /RunaStockHeadMetadata|[\w-]+-Google|Google-[\w-]+|Chrome-Lighthouse|Slurp|DuckDuckBot|baiduspider|yandex|sogou|bitlybot|tumblr|vkShare|quora link preview|redditbot|ia_archiver|Bingbot|BingPreview|applebot|facebookexternalhit|facebookcatalog|Twitterbot|LinkedInBot|Slackbot|Discordbot|WhatsApp|SkypeUriPreview|Yeti|googleweblight|TelegramBot|Viber|Pinterest/i,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [
      {
        // El navegador revisa el worker en cada visita; sin esto un `sw.js` viejo podía quedarse
        // en la caché HTTP y la app instalada no recibía la versión nueva.
        source: "/sw.js",
        headers: [
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Content-Type", value: "application/javascript; charset=utf-8" },
        ],
      },
      {
        source: "/(.*)",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
          // "same-origin-allow-popups" evita que Chrome desconecte el `window.opener` del popup de
          // `signInWithPopup` (Google Auth), lo que rompe el retorno de credenciales.
          { key: "Cross-Origin-Opener-Policy", value: "same-origin-allow-popups" },
          { key: "Content-Security-Policy", value: CONTENT_SECURITY_POLICY },
        ],
      },
    ];
  },
};

export default nextConfig;
