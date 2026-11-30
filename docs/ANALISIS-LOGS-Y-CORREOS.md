# Análisis · Logs y correos (fase 2)

> Modo 1 (Arquitecto). Sólo análisis: no hay código ni dependencias nuevas en este documento.
> **Estado (30-nov-2026):** F2-1, F2-2, F2-4, F2-5 y F2-7 implementadas en develop (F2-7 con correo al pedir, al estar listo y si se cancela). Ver `ARCHITECTURE.md` §7.
> Fecha: 30-nov-2026. Precios verificados ese día en las páginas oficiales (fuentes al final).
> Abre lo que el §3.2 del plan dejó fuera ("sin Sentry ni Resend"): este documento propone
> **qué** reabrir y **en qué orden**. Cada fase se pasa a `docs/phases/` cuando Elias la apruebe.

## 0. Respuesta corta

- **Logs y errores: Google alcanza.** App Hosting ya manda todo `console.*` a Cloud Logging y
  agrupa errores en Error Reporting, gratis a la escala de la beta. Lo que falta es nuestro: dar
  formato a los errores para que Error Reporting los agrupe bien, tener `error.tsx`, y mandar los
  errores del navegador al servidor por una ruta propia (Crashlytics no existe para web). Cero
  dependencias. Sentry queda como plan B, no como punto de partida.
- **Correos: Google no alcanza.** Firebase sólo manda los correos de Auth (verificar correo,
  restablecer contraseña, cambio de correo, enlace de acceso). No hay servicio de envío general
  en Google Cloud ni en Firebase: la extensión _Trigger Email_ es una Cloud Function que igual
  pide un SMTP de terceros. Para invitaciones, tickets, cotizaciones y avisos de cobro hace falta
  un proveedor. **Resend** es el indicado y se puede usar **sin su SDK** (una llamada `fetch` a
  su API REST), así que no agrega dependencias.
- **Costo para 2 a 5 bodegas: $0 al mes.** Resend Free (3,000 correos/mes, 100/día) y la capa
  gratuita de Cloud Logging cubren la beta con holgura. El primer gasto real sería Resend Pro
  (20 USD/mes) cuando se pasen 100 correos en un día o se necesiten más de 3 dominios.

Decisiones (§6): **D-F2.1** Resend como proveedor (cerrada: sí), **D-F2.2** dominio de
envío, **D-F2.3** qué correos entran primero, **D-F2.4** Sentry sí o no.

---

## 1. Lo que hay hoy en el repo

### 1.1 Logging

- `src/shared/lib/logger.ts` (heredado de Runa Forge, **sin Sentry**). API rica:
  `firestoreError`, `authError`, `storageError`, `actionError`, `serverError`, `fetchError`,
  `ignored`, `captureException`. Se usa en ~84 lugares.
- En producción todo sale por `reportToConsole`: **una línea de texto** por `console.error`
  (`[RunaStock:Scope] contexto: Error: mensaje {"path":…}`). `serverError` además imprime el error
  crudo con su stack. El logger ya está pensado para esto: "conectar un proveedor el día que exista
  sea cambiar este cuerpo y nada más".
- Ya cuida la privacidad: en producción nunca sale el `payload` de negocio, sólo la ruta y el
  contexto. Esa regla se conserva en todo lo que sigue.
- **Huecos:**
  1. No existe ningún `error.tsx` ni `global-error.tsx` (el comentario de `captureException` los
     menciona, pero no están). Un error de render muestra la pantalla genérica de Next y no deja
     rastro útil.
  2. No hay `instrumentation.ts`: un error no atrapado en un Server Component, una ruta `/api` o
     una server action sólo queda como lo imprima Next.
  3. Los errores del navegador (la mayoría de los `actionError` y `firestoreError`) se quedan en
     la consola del teléfono del usuario. **Hoy nadie los ve.**
  4. Las líneas son texto plano: Error Reporting sólo agrupa lo que trae stack reconocible, así que
     los errores sin stack (o con el stack partido en varias líneas) no aparecen agrupados.

### 1.2 Correo

- Sólo Firebase Auth: `sendEmailVerification` al registrarse con correo y `sendPasswordResetEmail`
  (`src/features/auth/api/auth.ts`). Plantillas por defecto, remitente `noreply@runa-stock.firebaseapp.com`.
- Invitaciones (`InviteMemberDialog`, D-2.5): **no se manda correo**. Se crea el `invite` y la
  persona tiene que saber que debe entrar con ese correo. Alguien tiene que avisarle por fuera.
- Ventas y cotizaciones (D-8.5): nota y PDF por **WhatsApp** (`wa.me`) o descarga.
- Tickets de tienda: el cliente deja nombre y **teléfono** (no hay campo de correo); sigue su pedido
  en la página de seguimiento. La bodega se entera por **push** (FCM, ya integrado).
- Avisos de cobro: no existen; Elias cobra por fuera.

---

## 2. Logs y errores

### 2.1 Lo que Google ya da (sin hacer nada)

App Hosting corre en Cloud Run. Según la documentación de App Hosting:

- `console.log`/`info` llegan a Cloud Logging como INFO; `console.warn`/`error` como ERROR.
- Consola de Firebase → App Hosting → backend: pestaña **Overview** (peticiones y tasa de error,
  7 días), **Logs** (build de Cloud Build y runtime de Cloud Run/CDN) y **Usage**.
- **Error Reporting** consolida los errores de la instancia de Cloud Run y puede **avisar por
  correo** cuando aparece un error nuevo (se activa en la consola de Google Cloud).

### 2.2 Precios (Google Cloud Observability)

| Pieza                       | Gratis                                      | Después                                                           |
| --------------------------- | ------------------------------------------- | ----------------------------------------------------------------- |
| Cloud Logging (ingesta)     | 50 GiB por proyecto al mes                  | 0.50 USD/GiB (incluye 30 días)                                    |
| Retención `_Default`        | 30 días sin costo                           | 0.01 USD/GiB/mes más allá de 30 días                              |
| Error Reporting             | Sin costo (sólo cuentan sus logs)           | —                                                                 |
| Alertas de Cloud Monitoring | **Sin cobro hasta no antes del 1-sep-2027** | 0.35 USD/mes por métrica referida + 0.50 USD por millón de puntos |
| Uptime checks               | 1 millón de ejecuciones por proyecto        | 0.30 USD por 1,000                                                |
| Cloud Trace                 | 2.5 millones de spans por cuenta            | 0.20 USD por millón                                               |

Escala de la beta: 5 bodegas con uso diario producen del orden de cientos de MB de logs al mes
(cada petición de Cloud Run deja ~1 KB). Lejos de los 50 GiB. **Costo esperado: $0.**

### 2.3 Errores del navegador (el hueco real)

- **Crashlytics no tiene SDK web.** Performance Monitoring sí tiene versión web y ya viene en el
  paquete `firebase` (no es dependencia nueva), pero mide tiempos de carga y red, no errores.
- **Error Reporting no recibe errores del navegador de forma directa** sin exponer una API key y
  sin una librería aparte. Descartado.
- **Solución de cero dependencias: un túnel propio.**
  1. `reportToConsole` en el cliente junta los errores y los manda con `navigator.sendBeacon` a
     `POST /api/client-errors` (en lote, con tope por sesión).
  2. Un listener de `window` (`error` y `unhandledrejection`) y los `error.tsx` mandan por el mismo
     camino lo que nadie atrapó.
  3. La ruta valida con Zod, recorta a ~8 KB, limita por IP en memoria, **no acepta payloads de
     negocio** (sólo scope, contexto, mensaje, stack, ruta de la página, `APP_VERSION`, uid si
     viene un ID token válido) y lo escribe como un log estructurado de Error Reporting.
  4. La CSP no cambia: `connect-src 'self'` ya lo cubre.
- **Límite honesto:** los stacks del navegador llegan minificados. Se compensa con lo que el
  logger ya tiene: el `context` de cada llamada ("Guardar producto", "Recibir orden") dice qué
  falló sin necesidad de stack. Publicar source maps (`productionBrowserSourceMaps`) los dejaría
  públicos; no se recomienda en la beta.

### 2.4 Formato que Error Reporting agrupa

Una línea JSON a stdout por error (Cloud Run la convierte en `jsonPayload`):

```json
{
  "severity": "ERROR",
  "message": "[RunaStock:Server] Recibir orden: FirebaseError: …\n    at …(stack)",
  "@type": "type.googleapis.com/google.devtools.clouderrorreporting.v1beta1.ReportedErrorEvent",
  "serviceContext": { "service": "runa-stock-server", "version": "1.0.4" },
  "context": {
    "httpRequest": { "method": "POST", "url": "/api/inventory/receive" },
    "user": "<uid>"
  },
  "logging.googleapis.com/labels": { "scope": "Server", "workspaceId": "<wid>" }
}
```

- `@type` hace que se agrupe aunque no haya stack; `serviceContext.version` permite ver "esto
  empezó con la 1.0.5". `runa-stock-web` para lo que viene del navegador.
- `workspaceId` como etiqueta permite filtrar "errores de la bodega de Charly" en el Explorador
  de logs. El uid es un identificador interno, no un dato del cliente final.
- Pendiente de comprobar al implementar: que un stack de Node dentro de `message` se detecte (la
  doc no lista JavaScript explícitamente; con `@type` se agrupa igual).

### 2.5 Errores de servidor no atrapados

Next (15+) ofrece `onRequestError` en `instrumentation.ts`: un solo gancho para errores de Server
Components, rutas y server actions, con método, ruta y tipo de render. Se conecta al mismo
formato del §2.4. Antes de escribirlo se lee la guía de `node_modules/next/dist/docs/` (regla del
`AGENTS.md`), porque Next 16.4 puede haber cambiado la firma.

### 2.6 Alertas (todo gratis hoy)

1. **Error Reporting → notificaciones** a tu correo (y a la app Google Cloud del teléfono) cuando
   aparece un error nuevo o reaparece uno resuelto. Es el 80 % del valor de Sentry.
2. **Alerta basada en logs**: más de N líneas `severity>=ERROR` en 10 minutos → correo.
3. **Uptime check** a `/login` cada 5 minutos desde varias regiones → correo si se cae.
4. **Presupuesto de facturación** (Billing → Budgets) con aviso al 50 % y 100 % de un tope bajo.
   No es observabilidad, pero es lo que evita una sorpresa si algo se dispara.

### 2.7 Comparación con Sentry

|                       | Google (recomendado)                                                            | Sentry                                                                                                                                                                                                                         |
| --------------------- | ------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Costo beta            | $0                                                                              | Developer $0 (1 usuario, 5k errores/mes, 30 días). Team 26 USD/mes anual o 29 mensual (50k errores, 90 días)                                                                                                                   |
| Dependencia           | Ninguna                                                                         | `@sentry/nextjs` (pesada: envuelve el build, `instrumentation`, cliente). Requiere OK de Elias                                                                                                                                 |
| Errores del navegador | Por túnel propio, stack minificado                                              | Nativo, con source maps privados (los sube al build)                                                                                                                                                                           |
| Contexto              | Contexto del logger + etiquetas                                                 | Breadcrumbs, release, navegador, session replay (50 en Free)                                                                                                                                                                   |
| Datos de clientes     | Se quedan en Google, que ya es el proveedor declarado en el aviso de privacidad | Salen a un tercero. El aviso dice hoy "no se comparten con nadie más" (`legal-content.ts`): habría que cambiarlo y declarar a Sentry. Breadcrumbs y replay pueden capturar nombres y teléfonos si no se configuran con cuidado |
| CSP                   | Sin cambio                                                                      | `connect-src` a su ingesta o un túnel                                                                                                                                                                                          |
| Esfuerzo              | ~1.5 días                                                                       | ~1 día (ya se conoce de Runa Forge) + ajuste del aviso                                                                                                                                                                         |

**Recomendación:** Google primero. Revisar en 4 a 6 semanas: si los errores del navegador son
recurrentes y el stack minificado no deja entenderlos, entrar a Sentry Developer (gratis) con
`sendDefaultPii: false`, sin replay, y con el aviso de privacidad actualizado. El logger ya tiene
un solo punto de salida, así que cambiar de destino es barato.

---

## 3. Correos

### 3.1 Lo que da Firebase / Google

**Firebase Auth** (gratis, en el plan Blaze que App Hosting ya exige):

| Correo                     | Límite diario (Blaze)        |
| -------------------------- | ---------------------------- |
| Verificación de correo     | 100,000                      |
| Cambio de correo           | 10,000                       |
| Restablecer contraseña     | 10,000                       |
| Enlace de inicio de sesión | 25,000 (en Spark son sólo 5) |

- Se puede poner **dominio propio en el remitente y en los enlaces** (Authentication → Templates →
  "Customize domain", registros TXT y CNAME, hasta 24 h). Se cambian nombre del remitente, asunto y
  "responder a"; el cuerpo es limitado.
- No sirve para nada que no sea Auth: no hay plantillas propias, ni adjuntos, ni marca por bodega.
  La documentación no muestra una opción de SMTP propio para Auth en un proyecto normal (sólo la
  menciona para multi-tenant); no se cuenta con ella.

**Trigger Email (extensión `firestore-send-email`)**: escribes un documento en `mail` y una Cloud
Function lo manda por **SMTP que tú traes** (SendGrid, Mailgun, Mailchimp o tu servidor). Soporta
plantillas Handlebars y adjuntos. Problemas para Runa Stock: (1) instala Cloud Functions, que el
proyecto evita a propósito; (2) igual necesitas un proveedor; (3) agrega una colección más que
asegurar en reglas. Sólo tendría sentido si no hubiera rutas `/api`, y sí las hay.

**Gmail / Google Workspace**: mandar desde una cuenta de Gmail con contraseña de aplicación tiene
límite de ~500 al día, mala entregabilidad para correo automatizado y no permite remitentes por
bodega. El relay SMTP de Workspace exige pagar Workspace y sólo manda desde dominios propios de
Workspace. Descartado.

**Conclusión:** Google no tiene un "Resend". El correo transaccional necesita proveedor externo.

### 3.2 Resend

| Plan  | Precio           | Correos                  | Límite diario | Dominios             |
| ----- | ---------------- | ------------------------ | ------------- | -------------------- |
| Free  | $0               | 3,000/mes                | **100/día**   | 3                    |
| Pro   | 20 USD/mes       | 50,000 (35 USD: 100,000) | Sin límite    | 10 (+100 por 20 USD) |
| Scale | desde 90 USD/mes | 100,000+                 | Sin límite    | 1,000                |

- Sin plan anual. Sobrecargo en Pro de 0.90 USD por 1,000, sólo si se activa.
- Retención de registros de envío: 30 días. Webhooks (rebotes, quejas): 1 en Free, 5 en Pro.
- Región de envío configurable.
- **Sin dependencia nueva:** la API es `POST https://api.resend.com/emails` con
  `Authorization: Bearer`. Se llama con `fetch` desde una ruta `/api` o `server.ts`; el SDK `resend`
  y `react-email` no hacen falta. Soporta adjuntos (cotización en PDF) y cabecera de idempotencia.
- La llave va en **Secret Manager** como secreto `RESEND_API_KEY`, cargado por Elias en la consola
  de App Hosting (no en `apphosting.yaml`; documentada en `.env.example`). Sigue siendo infraestructura de Google.
- Privacidad: Resend recibe el correo y el contenido del mensaje. Hay que declararlo en el aviso
  de privacidad como encargado (igual que Sentry, §2.7).

### 3.3 Dominios

- La plataforma vive hoy en `stock.runaforge.app` (`PLATFORM_HOSTNAMES` en
  `src/entities/domain/lib/rewrite.ts`) y el contacto legal es `support@runaforge.app`. **Pendiente de
  Elias (D-F2.2):** si existe o se compra un dominio propio para Runa Stock, o si se envía desde
  `runaforge.app`.
- Sea cual sea, se recomienda un **subdominio sólo de envío** (por ejemplo `correo.runaforge.app`)
  para no arriesgar la reputación del dominio raíz, que también usa Runa Forge. Remitente:
  `"Bodega Norte vía Runa Stock" <avisos@correo.…>`, con `Reply-To` al correo de la bodega. Así
  cada bodega "firma" sus correos sin tocar su DNS.
- El dominio raíz elegido se configura también en Firebase Auth (§3.1) para que verificación y
  restablecimiento no salgan de `firebaseapp.com`. Ojo: un solo registro SPF por nombre de dominio,
  combinando Google y Resend (y lo que ya use Runa Forge en `runaforge.app`).
- **Dominios de clientes** (`ventas@cdr.com.mx`): posible, pero cada bodega tiene que agregar
  registros DKIM/SPF en su DNS y cada uno cuenta como dominio de Resend (Free: 3 en total). No en
  la beta; se ofrece sólo a quien ya tenga dominio propio en App Hosting (Fase 14) y lo pida.

### 3.4 Casos de uso, en orden de valor

| #   | Correo                                        | Para quién             | Hoy                              | Qué se necesita                                                                                                                                |
| --- | --------------------------------------------- | ---------------------- | -------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Invitación al equipo                          | Empleado invitado      | Nadie le avisa                   | Enviar al crear el `invite` en `/api/workspace/members`                                                                                        |
| 2   | Bodega aprobada / suspendida                  | Dueño                  | Nada                             | Enviar en `/api/admin/workspaces/[wid]/status`                                                                                                 |
| 3   | Cotización con PDF adjunto                    | Cliente de la bodega   | WhatsApp o descarga              | Botón "Enviar por correo"; PDF generado en el navegador y subido a la ruta, o renderizado en servidor con `@react-pdf/renderer` (ya instalado) |
| 4   | Nota de venta                                 | Cliente                | WhatsApp                         | Igual que 3, opcional                                                                                                                          |
| 5   | Ticket de tienda: recibido / listo            | Cliente final          | Página de seguimiento + WhatsApp | Campo de correo **opcional** en el ticket (cambio de esquema y reglas)                                                                         |
| 6   | Aviso de cobro / cambio de precio con 30 días | Dueño (lo manda Elias) | Por fuera                        | Datos de renovación por bodega en super admin; primero botón manual, luego programado                                                          |

WhatsApp se queda como canal principal en México; el correo es el respaldo formal (comprobante,
PDF, avisos legales como el de 30 días). Push sigue siendo el aviso interno de la bodega.

**Volumen estimado** por bodega al mes: ~5 invitaciones/avisos, ~60 tickets × 2 correos, ~50
cotizaciones o notas = ~175. Con 5 bodegas ≈ 900 al mes y ~40 en un día fuerte. **Cabe en Free.**
El tope de 100 al día es el primero que se rompería (una bodega mandando muchas cotizaciones).

### 3.5 Diseño propuesto (sin código todavía)

- `src/shared/api/email/server.ts`: `sendEmail({ to, subject, html, text, replyTo, attachments,
idempotencyKey })` con `fetch` a Resend. Sin la llave (local, emuladores, e2e) **no envía**:
  registra en el logger y devuelve "omitido". Nunca rompe la operación que lo llamó ("avisa y no
  bloquea": si el correo falla, la invitación igual se crea y la UI lo dice).
- Plantillas como funciones TS que devuelven `html` + `text`, con nombre, logo y color de la
  bodega (Fase 13). Sin `react-email`.
- Colección `emailLog` (Admin SDK, `allow write: if false`; lectura para super admin y admins de
  la bodega): destinatario, plantilla, estado, id de Resend, fecha. Sirve de auditoría y para no
  mandar dos veces. Prueba de reglas en `tests/firestore-rules`.
- Tope por bodega al día (p. ej. 50) en la ruta, para que una bodega no se coma el cupo de todas.
- Programados (caso 6): **Cloud Scheduler** (3 trabajos gratis por cuenta de facturación) llama a
  `POST /api/cron/…` con token OIDC de una cuenta de servicio. Sin Cloud Functions.

---

## 4. Plan por fases

Numeradas como F2-x para no chocar con `PHASE-2` del plan v1.

| Fase                                       | Contenido                                                                                                                                                                                      | Deps nuevas                  | Pasos de Elias                                                                        | Esfuerzo      |
| ------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------- | ------------------------------------------------------------------------------------- | ------------- |
| **F2-1 · Errores de servidor**             | Formato JSON del §2.4 en `reportToConsole`/`serverError`, `instrumentation.ts` con `onRequestError`, pruebas del formato                                                                       | 0                            | Activar notificaciones de Error Reporting, alerta por logs, uptime check, presupuesto | ½ día         |
| **F2-2 · Errores del navegador**           | `global-error.tsx` + `error.tsx` por grupo de rutas (con tokens, botón "Reintentar"), listener `error`/`unhandledrejection`, `/api/client-errors` con límites, prueba en `tests/server-routes` | 0                            | Ninguno                                                                               | 1 día         |
| **F2-3 · Correos de Auth**                 | Plantillas en español, nombre "Runa Stock", dominio de D-F2.2 en remitente y enlaces                                                                                                           | 0                            | Todo en consola + DNS                                                                 | ½ día (Elias) |
| **F2-4 · Base de correo**                  | `sendEmail` por `fetch`, `RESEND_API_KEY`/`EMAIL_FROM` en Secret Manager + `.env.example`, `emailLog` + reglas + prueba, tope por bodega, plantilla base con marca                             | 0 (proveedor nuevo: D-F2.1)  | Cuenta Resend, subdominio de envío de D-F2.2 (DNS), secreto                           | 1 día         |
| **F2-5 · Correos de equipo y super admin** | Casos 1 y 2                                                                                                                                                                                    | 0                            | —                                                                                     | ½ día         |
| **F2-6 · Cotización y nota por correo**    | Casos 3 y 4 con PDF adjunto                                                                                                                                                                    | 0                            | —                                                                                     | 1 día         |
| **F2-7 · Tickets por correo**              | Caso 5: correo opcional en el ticket, recibido/listo                                                                                                                                           | 0                            | Desplegar reglas                                                                      | 1 día         |
| **F2-8 · Avisos de cobro**                 | Caso 6: renovación por bodega en super admin, botón manual, luego Cloud Scheduler                                                                                                              | 0                            | Crear el job de Scheduler                                                             | 1–2 días      |
| F2-9 · Sentry (condicional)                | Sólo si se cumple el criterio del §2.7                                                                                                                                                         | `@sentry/nextjs` (OK aparte) | Cuenta, DSN, aviso de privacidad                                                      | 1 día         |

Orden sugerido: F2-1 → F2-2 → F2-3 (en paralelo, es de consola) → F2-4 → F2-5 → F2-6 → F2-7 →
F2-8. F2-1 y F2-2 no esperan ninguna decisión: son cero deps y cero proveedores.

Cambio legal acompañante (con F2-4 y, si llega, F2-9): actualizar el aviso de privacidad para
declarar a Resend (y a Sentry) como encargados, y quitar "no se comparten con nadie más".

## 5. Costo estimado

| Concepto                        | Beta (2 a 5 bodegas)                  | Al crecer                                      |
| ------------------------------- | ------------------------------------- | ---------------------------------------------- |
| Cloud Logging + Error Reporting | $0 (< 1 GiB de 50 gratis)             | $0 hasta ~50 GiB/mes                           |
| Alertas, uptime, Scheduler      | $0 (alertas sin cobro hasta sep-2027) | Centavos                                       |
| Correos de Firebase Auth        | $0                                    | $0                                             |
| Resend                          | $0 (Free)                             | 20 USD/mes (Pro) al pasar 100/día o 3 dominios |
| Sentry (si se activa)           | $0 (Developer)                        | 26–29 USD/mes (Team)                           |
| **Total**                       | **$0/mes**                            | **~20 USD/mes** con Resend Pro                 |

## 6. Decisiones abiertas

- **D-F2.1 · Proveedor de correo. CERRADA (Elias, 30-nov-2026): Resend por API REST, sin SDK.**
  Por qué: Google no tiene servicio de envío y Trigger Email obliga a Cloud Functions más un SMTP de
  terceros. Incluye actualizar el aviso de privacidad para declarar a Resend como encargado.
- **D-F2.2 · Dominio de envío. CERRADA (Elias, 30-nov-2026):** `stock@runaforge.app`, en la misma
  cuenta de Resend de Runa Forge (dominio ya verificado) con una API key propia. Nombre visible
  "{Bodega} vía Runa Stock" y `Reply-To` de la bodega. La app queda en `stock.runaforge.app`.
- **D-F2.3 · Primeros correos. CERRADA:** invitación y bodega aprobada (F2-5). Sin tope por bodega
  (no hay planes); queda el tope opcional `EMAIL_DAILY_LIMIT_PER_WORKSPACE` por si una bodega manda
  demasiados, porque el plan Free se comparte con Runa Forge.
- **D-F2.4 · Sentry.** Recomendado: no por ahora; reevaluar a las 4–6 semanas con lo que muestre
  Error Reporting.

## Fuentes (consultadas el 30-nov-2026)

- Google Cloud Observability pricing: https://cloud.google.com/products/observability/pricing
- App Hosting, logs y métricas: https://firebase.google.com/docs/app-hosting/logging
- Formato de errores para Error Reporting: https://docs.cloud.google.com/error-reporting/docs/formatting-error-messages
- Límites de Firebase Auth: https://firebase.google.com/docs/auth/limits
- Dominio propio en correos de Auth: https://firebase.google.com/docs/auth/email-custom-domain
- Extensión Trigger Email: https://firebase.google.com/docs/extensions/official/firestore-send-email
- Precios de Resend: https://resend.com/pricing y https://resend.com/docs/knowledge-base/what-is-resend-pricing
- Precios de Sentry: https://sentry.io/pricing
