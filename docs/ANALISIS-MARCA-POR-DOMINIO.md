# Marca por dominio: vista previa al compartir, PWA y favicon

> **Estado (1-dic-2026):** la Parte A salió en la 1.1.10 y la Parte B, con "Powered by Runa Stock",
> en la 1.2.0. Decisiones de Elias: se configura en Marca, global para la bodega y sus puntos; sin
> ícono ni nombre la app se queda como Runa Stock; "Powered by Runa Stock" siempre visible y sin
> opción para apagarlo (tienda, login de la bodega, pantalla de carga y seguimiento de pedidos). El
> splash nativo de la PWA lo arma el sistema con el ícono, el nombre y `background_color` del
> manifiesto y no admite texto: el "Powered by" va en la pantalla de carga de la app y en el login.
> Lo implementado se resume en `ARCHITECTURE.md` (§ App de la bodega en su dominio).

Análisis sobre `develop` (1.1.9, 117e269). Sin código ni commits. Todo se configura en **Marca**, a nivel bodega, y aplica a todos sus puntos. En la plataforma (`stock.runaforge.app`) se queda Runa Stock.

## Estado actual

- No hay `openGraph` ni `twitter` en ningún lado. En `stock.cdr-store.mx` la raíz cae a `/{slug}/acceso` (o a la tienda) y el `<title>` sale como `Entrar · Runa Stock` con la descripción de Runa Stock (template de `src/app/layout.tsx`). Sin `og:image`, WhatsApp no pone imagen.
- `src/app/manifest.ts` es estático: nombre, colores e íconos de Runa Stock.
- Favicon e ícono de iOS por convención de archivos: `src/app/favicon.ico`, `icon.svg`, `apple-icon.png`. `appleWebApp.title` = "Runa Stock" en el layout raíz.
- `src/proxy.ts` excluye en su `matcher` `favicon.ico`, `icon.svg`, `manifest.webmanifest`, `icons/`, y `rewriteForDomain` no toca archivos (`FILE`).
- El logo de Marca se guarda en `workspaces/{wid}/branding/` y se comprime a **WebP** (`image-compress.ts`).
- `public/sw.js` precachea `/icons/icon-192.png` y lo usa como ícono de las notificaciones push.
- No existe `src/app/[slug]/layout.tsx`.

## Parte A · Vista previa al compartir (WhatsApp, Facebook, etc.). Chica. Conviene hacerla ya.

Es independiente de la PWA.

1. `src/app/[slug]/layout.tsx` nuevo con `generateMetadata` (y `generateViewport` para `themeColor`):
   - `title: { default: "{Bodega}", template: "%s · {Bodega}" }`, así deja de salir "· Runa Stock".
   - `description`: "Tienda en línea de {Bodega}" o un campo nuevo "Descripción corta" en Marca (la tienda no tiene descripción hoy).
   - `openGraph`: `siteName`, `title`, `description`, `url`, `images`, `locale: es_MX`, `type: website`.
   - `twitter: { card: "summary" }`, `applicationName` y `appleWebApp.title` = nombre de la bodega (esto también arregla el nombre en iOS al "Agregar a inicio").
   - `metadataBase` con el host de la petición o el dominio activo de la bodega, para que `og:url` y la imagen salgan absolutas.
2. Loader de servidor (Admin SDK, regla FIX-2018) que lee nombre y `theme` por `slug`, con `"use cache"` + `cacheLife` de minutos y `cacheTag` que se invalide al guardar Marca (`/api/workspace/theme`). Con `cacheComponents` encendido, sin caché la metadata vuelve dinámica la ruta.
3. `og:image`: el logo actual es WebP y WhatsApp no lo lee de forma fiable. Dos salidas:
   - Rápida: usar el logo tal cual y probar. Si WhatsApp no lo pinta, queda sin imagen pero con título y texto correctos.
   - Buena: un PNG. Sale gratis con la Parte B (el ícono cuadrado de 512 en PNG sirve de `og:image` para la tarjeta `summary`). Opcional: `opengraph-image.tsx` con `next/og` (viene con Next, no es dependencia nueva) que componga logo + nombre + colores en 1200×630; satori no lee WebP, así que también necesita la fuente en PNG.
4. Aplica también a `stock.runaforge.app/{slug}`, que es correcto: la tienda es de la bodega en cualquier dominio. Las rutas del panel heredan el template con el nombre de la bodega.

**Caché de WhatsApp:** guarda la vista previa por URL. Lo ya compartido no cambia. Para forzar una nueva, compartir con un parámetro (`stock.cdr-store.mx/?v=2`). El Sharing Debugger de Facebook refresca la caché de Meta, pero en WhatsApp no es garantía.

Archivos: `src/app/[slug]/layout.tsx` (nuevo), un loader en `entities/workspace/server.ts`, `revalidateTag` en la ruta de Marca y quizá el campo de descripción en `BrandingForm` + schema. Sin cambios en reglas. Sin dependencias.

## Parte B · PWA y favicon por bodega. Mediana.

### Piezas

1. **Marca (UI):** campo "Ícono de la app" (imagen cuadrada, recomendado ≥ 512 px) y "Nombre corto" (≤ 12 caracteres). Si no hay ícono, se puede generar con el logo centrado sobre el color primario. En el navegador, con `<canvas>` (se reusa `loadBitmap` de `shared/lib/image-compress.ts`), se generan **PNG**: 512, 192, maskable 512 (marca dentro de la zona segura del 80 % sobre el color de fondo), 180 (Apple) y 48 (favicon). Vista previa en círculo y en cuadrado redondeado.
2. **Storage:** subir los PNG a `workspaces/{wid}/branding/` con nombres planos. La regla actual ya lo permite (admin de la principal, PNG ≤ 2 MB), así que **`storage.rules` no cambia**. Si se quiere subcarpeta (`branding/icons/…`), hay que abrir la regla y su prueba en `tests/storage-rules`.
3. **Modelo:** `theme.appIcon = { icon192, icon512, maskable512, apple180, favicon48, version }` y `theme.appName`. `saveWorkspaceBrand` valida con `isOwnBrandingUrl` y borra los anteriores después de guardar (best-effort, igual que el logo). `firestore.rules` no cambia (`theme` sólo lo escribe la ruta).
4. **Servir en el mismo origen:** ruta `/api/brand/[wid]/[archivo]` que lee los bytes de Storage con Admin SDK y responde con `Content-Type` y `Cache-Control`. Mismo origen evita tocar la CSP, no expone el token de descarga en el manifest y es lo que mejor tragan iOS y el `favicon.ico`.
5. **Proxy:** en dominio propio, reescribir `/manifest.webmanifest`, `/favicon.ico`, `/apple-icon.png` y el ícono de `<link rel=icon>` a esa ruta. Hay que quitarlos del `matcher` (sólo se actúa en dominio propio; en la plataforma siguen siendo estáticos) y agregar la rama en `rewriteForDomain` con sus pruebas. `lookup` ya lee el doc de la bodega: se suman `appIcon`, nombre y colores al `DomainTarget` sin lecturas extra (caché de 60 s).
6. **Manifest dinámico:** handler JSON con `name` = nombre de la bodega, `short_name`, `theme_color` = primario, `background_color` según `colorScheme`, íconos con `?v={version}`, `start_url: /login`, `id: /`. Sin ícono configurado, cae al de Runa Stock.
7. **`icon.svg`:** Next lo emite como `<link rel="icon" type="image/svg+xml">` y Chrome lo prefiere sobre el `.ico`. En dominio propio no se puede responder un PNG ahí. Se cambia por `icon.png` (o se declaran los íconos en `metadata.icons` con rutas fijas) para que el mismo `<link>` sirva en ambos dominios.
8. **Service worker:** el ícono de las notificaciones push pasa a la ruta del ícono de la app (sirve por host), se quita el precache de `/icons/` o se deja sólo para la plataforma, el HTML de "Sin conexión" se vuelve genérico y se sube `CACHE_VERSION`.
9. **iOS:** el nombre en la pantalla de inicio sale de `apple-mobile-web-app-title` (lo arregla la Parte A) y el ícono del `apple-touch-icon` (paso 5).

### Riesgos

- **PWA ya instalada:** Android y Chrome de escritorio revisan el manifest periódicamente (≈ cada 24 h al abrir) y actualizan ícono y nombre; Chrome reciente pide confirmación al usuario cuando cambian. **iOS congela ícono y nombre** al agregar a inicio: hay que quitarla y volver a agregarla.
- **Favicon:** los navegadores lo cachean fuerte; puede tardar días o pedir limpiar caché. El `?v=` ayuda donde el `<link>` lo lleva.
- **CDN de App Hosting:** la misma ruta (`/favicon.ico`, `/manifest.webmanifest`) responde distinto por host. La llave de Cloud CDN incluye el host por omisión, pero hay que verificarlo; si no, una bodega podría ver el ícono de otra. Mitigación: `Cache-Control` corto (≈ 5 min) y `?v=` en los íconos.
- **CSP:** sin cambios si se sirve en el mismo origen. Apuntar directo a `firebasestorage.googleapis.com` desde el manifest es peor (token en la URL, comportamiento desigual entre navegadores).
- **Logo horizontal:** no queda bien como ícono cuadrado ni maskable; por eso el campo aparte.
- **Formato:** `apple-touch-icon` y `favicon` necesitan PNG/ICO; el logo actual es WebP. Por eso se generan PNG en el cliente.

### Tamaño

~12-15 archivos: UI de Marca, generador en canvas, schema + validación, ruta `/api/brand`, proxy + `rewrite.ts`, manifest dinámico, `sw.js`, cambio de `icon.svg`, y pruebas (`rewrite.test`, schema, ruta en `tests/server-routes`). Sin cambios en `firestore.rules`; `storage.rules` tampoco si se usan nombres planos.

## Dependencias

Ninguna. Canvas en el navegador para los PNG; `next/og` ya viene con Next si se quiere la imagen compuesta. **No** usar `sharp` en tiempo de ejecución: hoy sólo llega como dependencia transitiva de Next para el script de íconos, y usarlo en el servidor sería declararlo (pide autorización).

## Recomendación

1. Parte A ya (chica, arregla WhatsApp y el nombre en iOS).
2. Parte B después, que además le da a la Parte A un `og:image` en PNG.
