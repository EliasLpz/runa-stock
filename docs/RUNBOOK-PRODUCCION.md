# Runbook de producción · Runa Stock

> Lo ejecuta Elias. Cerrado para la V1 en la Fase 16.

## 1. Proyecto y backend

- Proyecto de Firebase: `runa-stock` (número 5360005604). Backend de App Hosting: `runa-stock`.
- Variables de entorno: **todas** se cargan en la consola de App Hosting (backend `runa-stock` →
  Configuración → Entorno). `apphosting.yaml` no lleva ninguna. Las `NEXT_PUBLIC_*` se inlinean al
  compilar: sin BUILD quedan vacías en el navegador sin ningún error.

| Variable                                   | Valor                                          | Disponible en   | Tipo    |
| ------------------------------------------ | ---------------------------------------------- | --------------- | ------- |
| `NEXT_PUBLIC_FIREBASE_API_KEY`             | de la consola (Configuración → Tus apps → Web) | BUILD + RUNTIME | texto   |
| `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN`         | `runa-stock.firebaseapp.com`                   | BUILD + RUNTIME | texto   |
| `NEXT_PUBLIC_FIREBASE_PROJECT_ID`          | `runa-stock`                                   | BUILD + RUNTIME | texto   |
| `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET`      | de la consola (Tus apps → Web)                 | BUILD + RUNTIME | texto   |
| `NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID` | `5360005604`                                   | BUILD + RUNTIME | texto   |
| `NEXT_PUBLIC_FIREBASE_APP_ID`              | de la consola (Tus apps → Web)                 | BUILD + RUNTIME | texto   |
| `NEXT_PUBLIC_FIREBASE_VAPID_KEY`           | Cloud Messaging → Certificados push web        | BUILD + RUNTIME | texto   |
| `NEXT_PUBLIC_ENABLE_APP_CHECK`             | `true`                                         | BUILD + RUNTIME | texto   |
| `NEXT_PUBLIC_RECAPTCHA_SITE_KEY`           | ID de la clave reCAPTCHA Enterprise            | BUILD + RUNTIME | texto   |
| `NEXT_PUBLIC_APP_URL`                      | `https://stock.runaforge.app`                  | BUILD + RUNTIME | texto   |
| `INITIAL_ADMIN_EMAIL`                      | tu correo de super admin                       | RUNTIME         | texto   |
| `RESEND_API_KEY`                           | llave de Resend                                | RUNTIME         | secreto |
| `EMAIL_FROM_ADDRESS` (opcional)            | sin ella, `stock@runaforge.app`                | RUNTIME         | texto   |
| `EMAIL_DAILY_LIMIT_PER_WORKSPACE` (opc.)   | sin ella, sin tope                             | RUNTIME         | texto   |
| `MP_CLIENT_ID`                             | Client ID de la aplicación de Mercado Pago     | RUNTIME         | texto   |
| `MP_CLIENT_SECRET`                         | Client Secret de esa aplicación                | RUNTIME         | secreto |
| `MP_WEBHOOK_SECRET`                        | clave secreta de Webhooks de la aplicación     | RUNTIME         | secreto |
| `PAYMENTS_TOKEN_KEY`                       | 32 bytes al azar en base64 (§7.2)              | RUNTIME         | secreto |
| `CRON_SECRET`                              | 32 bytes al azar en base64 (§7.3)              | RUNTIME         | secreto |
| `CAMPAIGN_FROM_ADDRESS`                    | `promos@correo.runaforge.app` (§7.4)           | RUNTIME         | texto   |
| `RESEND_WEBHOOK_SECRET`                    | `whsec_…` del webhook de Resend (§7.4)         | RUNTIME         | secreto |

No van en App Hosting: `FIREBASE_CLIENT_EMAIL`/`FIREBASE_PRIVATE_KEY` (allá el Admin SDK usa la
identidad del backend), `SEED_PASSWORD`, `NEXT_PUBLIC_USE_FIREBASE_EMULATORS`,
`NEXT_PUBLIC_APPCHECK_DEBUG_TOKEN`, `NEXT_PUBLIC_DEV_DOMAINS`, `GUIDE_DEMO_EMAIL`,
`GUIDE_DEMO_SLUG` ni `CHROMIUM_PATH` (son de local; `NEXT_PUBLIC_DEV_DOMAINS`, además, se ignora
en un build de producción). `NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID` es opcional y hoy no se usa.
`.env.example` sigue este mismo orden: producción (texto y luego secretos) y después lo local.

### 1.1 Dar de alta un secreto (p. ej. `RESEND_API_KEY`)

Un secreto no basta con escribirlo en la consola: el backend necesita permiso para leerlo. Pasos
(los mismos que en Runa Forge):

1. **Crearlo** en Google Cloud → Secret Manager (proyecto `runa-stock`) con el nombre de la
   variable (`RESEND_API_KEY`) y la llave como valor. O desde la terminal:
   `firebase apphosting:secrets:set RESEND_API_KEY --project runa-stock`.
2. **Referenciarlo** en la consola de App Hosting → backend → Configuración → Entorno: variable
   `RESEND_API_KEY`, tipo **secreto**, versión `latest`, disponible en RUNTIME (BUILD sólo si el
   build lo necesita; los secretos nunca van en `NEXT_PUBLIC_*`).
3. **Dar acceso al backend** (sin esto el rollout falla):

   ```
   firebase apphosting:backends:list --project runa-stock
   firebase apphosting:secrets:grantaccess RESEND_API_KEY --backend <backend> --project runa-stock
   ```

   El `<backend>` es el ID que muestra `backends:list` (hoy `runa-stock`). Le da a la cuenta de
   servicio del backend el rol `Secret Manager Secret Accessor` sobre ese secreto.

4. Nuevo rollout (merge a `main` o "Crear rollout" en la consola). Cambiar el valor del secreto
   (nueva versión) también pide un rollout para que lo tome.

**Síntoma conocido:** el rollout falla en el build con `Error resolving secret version` (o
`Permission denied on secret`). Casi siempre falta el paso 3; también pasa si el nombre en la
consola no coincide con el de Secret Manager o si el secreto no tiene ninguna versión habilitada.

## 2. Release

Ver `CLAUDE.md` § Flujo de ramas: validar en local → `npm version` en `develop` → PR a `main` →
tag → deploy desde `main`.

## 3. Reglas e índices

`firebase deploy --only firestore:rules,firestore:indexes,storage` cuando un release cambie
`firestore.rules`, `firestore.indexes.json` o `storage.rules`.

Sin scripts de migración: se quitaron antes de la v1 (30-nov-2026) porque la base se arranca de
cero. Si algún día hace falta mover datos viejos, se escribe uno nuevo para ese cambio.

## 4. App Check

App Check protege el acceso de **cliente** a Firestore y Storage (las rutas `/api` usan el Admin
SDK y no pasan por él). El orden no es negociable: **monitor una semana, después enforce**.

**Registrar (una vez)**

- [ ] Google Cloud (proyecto `runa-stock`) → Fraud Defense (reCAPTCHA) → crear una clave **Enterprise**
      tipo _Sitio web_, sin casilla ("I'm not a robot" apagado), con el dominio de App Hosting,
      `localhost` y cada dominio propio de bodega (§6). Si lo pide, habilitar la API de reCAPTCHA
      Enterprise.
- [ ] Firebase → App Check → Apps → la app web → **reCAPTCHA Enterprise** con el **ID de esa clave**
      (Enterprise no tiene secreto). App Check ya no acepta reCAPTCHA v3: una clave de
      google.com/recaptcha/admin o un registro v3 hacen que el cliente reciba 400 "App not
      registered".
- [ ] Firebase → App Check → Apps → Tokens de depuración: registrar uno para tu máquina y ponerlo en
      `.env.local` como `NEXT_PUBLIC_APPCHECK_DEBUG_TOKEN` (los e2e lo necesitan con enforce).

**Monitor (día 0)**

- [ ] App Hosting: `NEXT_PUBLIC_ENABLE_APP_CHECK=true` y `NEXT_PUBLIC_RECAPTCHA_SITE_KEY` (la clave de sitio), las dos con BUILD + RUNTIME. Desplegar.
- [ ] Abrir el panel, una tienda pública (`/{bodega}`) y un seguimiento de pedido: en la consola
      del navegador no debe salir el error "NEXT_PUBLIC_ENABLE_APP_CHECK=true sin
      NEXT_PUBLIC_RECAPTCHA_SITE_KEY".
- [ ] Firebase → App Check → APIs → Cloud Firestore y Cloud Storage: deben empezar a aparecer
      peticiones **verificadas**. Dejarlo en _monitor_ (no tocar "Aplicar").

**Una semana después**

- [ ] En la métrica de cada API, las **no verificadas** deben ser casi cero y explicables (bots,
      versiones viejas en caché). Si hay muchas, buscar de dónde antes de seguir: una lectura de
      cliente desde el servidor (FIX-2018) o un dominio propio que falte en la clave de reCAPTCHA.
- [ ] Probar con cuentas reales: venta rápida en un punto, recepción con escáner, la tienda pública
      sin sesión levantando un ticket, el seguimiento del pedido y un login en un dominio propio.

**Enforce**

- [ ] Firebase → App Check → APIs → Cloud Firestore → **Aplicar**. Esperar 15 minutos y repetir
      las pruebas de arriba.
- [ ] Lo mismo para Cloud Storage (fotos del catálogo, logo de la marca).
- [ ] Si algo se rompe: el mismo botón deja de aplicar al instante. No hace falta redeploy.

## 5. Super admin

1. En la consola de App Hosting, `INITIAL_ADMIN_EMAIL` con tu correo, sólo
   RUNTIME. En local va en `.env.local`.
2. Firebase Console → Authentication → Sign-in method: activar **Google** y **Correo/contraseña**.
   En Settings → Authorized domains, agregar el dominio de App Hosting.
3. Entrar con ese correo (Google, o correo/contraseña **ya verificado**). El primer login crea tu
   perfil y tu bodega, y `POST /api/account/bootstrap` te da el rol `admin` y aprueba tu bodega.
4. En `/admin` → Bodegas: las nuevas aparecen "En revisión". Aprobar, suspender (con motivo) o
   reactivar. Suspender no borra nada y corta el acceso en reglas y en `/api`.
5. `/admin` → Módulos: `requireWorkspaceApproval` apagado deja que las bodegas nuevas nazcan
   activas. Déjalo encendido mientras no se abra el alta al público.
6. `/admin` → Bodegas → "Módulos" de una bodega (Fase 15): fija un módulo encendido o apagado sólo
   para esa bodega; "Como la global" la regresa a la bandera de la plataforma.

## 6. Dominios propios

Una bodega puede servirse en su propio dominio (`cdr.com.mx`): `/` es su tienda, `/p/{punto}` la
de un punto y `/login` su login con marca, que sólo deja entrar a su gente. El ruteo lo hace
`src/proxy.ts` leyendo `domains/{hostname}` (caché de un minuto por instancia). No es frontera de
seguridad: las reglas siguen mandando. El panel sigue en `/{slug}/…` dentro del mismo dominio.

**Alta (en este orden):**

1. `/admin` → Dominios → "Dar de alta": dominio y bodega. Nace **Configurando** (el ruteo lo ignora).
2. **App Hosting**: consola → App Hosting → backend → Settings → "Add custom domain". Poner en el DNS
   del cliente los registros que pida el asistente (A, CNAME `_acme-challenge…`, TXT opcional) y
   quitar A/AAAA/CNAME que apunten a otro proveedor. La propagación puede tardar hasta 24 h y el
   certificado unas horas más. No borrar nunca el CNAME `_acme-challenge`: renueva el certificado.
   Si se queda en "Pending", revisar registros CAA (deben permitir `letsencrypt.org` y `pki.goog`).
   Si el cliente quiere `www`, darlo de alta también (el ruteo cae de `www.x` a `x` solo).
3. **Auth**: consola → Authentication → Settings → Authorized domains → agregar el dominio (sin
   esto Google y el correo fallan con `auth/unauthorized-domain`).
4. **App Check**: Google Cloud → reCAPTCHA → la clave de `NEXT_PUBLIC_RECAPTCHA_SITE_KEY` → agregar el
   dominio a su lista (sin esto, con enforce, toda lectura falla en ese dominio).
5. Marcar las tres casillas en `/admin` y "Encender". En un minuto el dominio sirve la bodega.

**Verificar:** abrir `https://dominio/` (tienda), `https://dominio/login` (login con marca), entrar
con una cuenta de la bodega (llega a `/{slug}/inicio`) y con una ajena (la saca con "Esta cuenta
no pertenece a …").

**Revertir:** "Apagar" en `/admin` (el dominio deja de rutear en un minuto; la bodega sigue en
`runastock.app/{slug}`). Para soltarlo del todo, quitarlo después en App Hosting, Auth y reCAPTCHA.

**[VERIFICAR, titular]** La documentación de App Hosting (nov-2026) no dice cuántos dominios admite
un backend ni si acepta comodines (`*.cdr.com`); sus ejemplos son sólo dominios y subdominios
concretos. Confirmarlo en la consola antes de prometer subdominios por punto.

## 7. Incidentes

- **Errores:** Google Cloud → Error Reporting. Servicios `runa-stock-server` (rutas, render) y
  `runa-stock-web` (navegador). Cada grupo dice `[RunaStock:Ámbito] contexto: mensaje` y la versión.
  Para filtrar por bodega: Logging → Explorador de registros →
  `labels.workspaceId="<wid>" severity>=ERROR`. Prueba: `/admin` → Pruebas → "Probar registro de
  errores" y buscar la marca `prueba-…`.
- **Logs:** Google Cloud → Logging, recurso del backend de App Hosting `runa-stock`. Los errores
  de rutas salen con su contexto (`POST /api/...`) desde `logger.serverError`.
- **Correos que no llegan:** `/admin` → Pruebas → "Mandarme un correo de prueba". Si falla, el
  mensaje dice si falta la llave o qué respondió Resend. Detalle de cada envío en el panel de Resend
  (30 días) y en `workspaces/{wid}/emailLog` (consola de Firestore).
- **Una bodega abusa o no pagó:** `/admin` → Bodegas → Suspender (con motivo). Corta reglas y
  `/api` al momento y no borra nada; Reactivar la deja como estaba.
- **Un módulo falla en una bodega:** `/admin` → Bodegas → Módulos → Apagado para esa bodega (las
  rutas responden 404). Para toda la plataforma, `/admin` → Módulos.
- **Revertir un release:** App Hosting → Rollouts → volver al rollout anterior. Si el release
  cambió reglas, `git checkout vX.Y.Z -- firestore.rules storage.rules` del tag anterior y
  `firebase deploy --only firestore:rules,storage`.
- **App Check bloquea algo legítimo:** quitar "Aplicar" en la API afectada (§4) y revisar.
- **Rollout falla con `Error resolving secret version`:** al backend le falta acceso a un secreto
  (o el nombre no coincide). Ver §1.1, paso 3.

## 7.1 Correo con Resend (fase 2)

1. Resend (misma cuenta de Runa Forge, dominio `runaforge.app` ya verificado) → API Keys → nueva,
   permiso **Sending access**, dominio `runaforge.app`.
2. Secreto `RESEND_API_KEY` siguiendo §1.1 (crear en Secret Manager, referenciar en la consola
   como secreto `latest` en runtime y `grantaccess` al backend). `EMAIL_FROM_ADDRESS` es opcional: sin
   ella sale de `stock@runaforge.app`. Nada de esto va en `apphosting.yaml`.
3. Local (opcional, para probar envíos reales): `RESEND_API_KEY` en `.env.local`. Vacía no manda
   nada.
4. Desplegar y probar con `/admin` → Pruebas → "Mandarme un correo de prueba".

El plan Free de Resend (100 al día, 3,000 al mes) es de toda la cuenta y se comparte con Runa
Forge. Sin tope por bodega; si una manda demasiados, definir `EMAIL_DAILY_LIMIT_PER_WORKSPACE`
(número, en la consola de App Hosting). La cuenta diaria de cada bodega está en
`workspaces/{wid}/emailUsage/{día}`.

## 7.2 Cobro en línea con Mercado Pago (Fase 18)

> **Estado (2-dic-2026): la Fase 18 ya está en producción, apagada (release 1.2.8).** Mercado Pago
> ya deja guardar la Configuración avanzada (ticket WCS-60772 resuelto). El webhook (paso 3) ya
> quedó creado. Falta lo de abajo desde la Redirect URL.

**Lista final (cuando Mercado Pago arregle WCS-60772).** Nada de esto cambia código:

- [x] **Release** (1.2.8, 2-dic-2026) de `develop` a `main` con toda la Fase 18 (18.1 a 18.6) y, en tu terminal,
      `firebase deploy --only firestore:rules --project runa-stock` (cuentas de cobro y guía del
      envío en tickets).
- [ ] **Redirect URL y PKCE** (paso 2): `https://stock.runaforge.app/api/payments/mercadopago/callback`
      exacta, PKCE activado y permiso `offline_access`.
- [ ] **Webhook** (paso 3): ya existe con el evento "Order (Mercado Pago)"; sólo confirma que la
      clave secreta es la que pusiste en `MP_WEBHOOK_SECRET`.
- [ ] **Variables** en App Hosting (pasos 4 a 6): `MP_CLIENT_ID` (texto), `MP_CLIENT_SECRET`,
      `MP_WEBHOOK_SECRET` y `PAYMENTS_TOKEN_KEY` (secretos, con `grantaccess` de §1.1). Rollout.
- [ ] **Piloto** (paso 8): `/admin` → "Cobro en línea (Mercado Pago)" en **Sólo piloto** y tu
      bodega en "Bodegas en piloto".
- [ ] **Bodega de prueba lista:** después del release, `npm run seed:presentacion -- --yes` deja
      Punto Plaza con Entrega (recoger y envío gratis desde $1,500), "Al pedir" con OXXO y en el
      piloto. Entra como Mónica (Plaza) → Ajustes → Cobro: dice "simulador de pruebas" y tiene el
      botón **Conectar Mercado Pago**; conéctalo con el **vendedor** de prueba (se conserva "Al
      pedir" y OXXO). Desde ahí Plaza cobra con Mercado Pago de prueba.
- [ ] **Prueba con usuarios de prueba** (paso 9), en Plaza de `seed-presentacion` o en una
      ubicación de tu bodega:
  1. Ajustes → Cobro → "Conectar Mercado Pago" con el **vendedor** de prueba: dice "Cuenta de
     prueba".
  2. Al confirmar: una venta con saldo → "Cobrar en línea" → paga con el **comprador** de prueba →
     el abono "En línea" aparece solo y el seguimiento dice "Pagado".
  3. Al pedir: Ajustes → Cobro → "Al pedir"; Ajustes → Entrega → envío con costo fijo. En la tienda,
     pide con envío y paga: el ticket nace pagado, con su venta, la línea "Envío" y la dirección.
     Anota la guía en el ticket y el seguimiento dice "En camino".
  4. Reembolsa la mitad desde la cuenta del vendedor de prueba: abono negativo y aviso; la venta
     no se cancela sola.
- [ ] Todo bien: **Encendido** en `/admin`. La guía (`/guia/cobro-en-linea`) y la sección de la
      landing aparecen solas en un minuto.

Cada ubicación conecta **su propia** cuenta de Mercado Pago (OAuth); el dinero va directo a esa
cuenta y Runa Stock no cobra comisión. Tú sólo registras **una** aplicación de plataforma. Todo esto
se hace una vez.

1. **Aplicación.** En [Mercado Pago Developers → Tus integraciones](https://www.mercadopago.com.mx/developers/panel/app)
   con tu cuenta: "Crear aplicación" → solución **Checkout Pro** → Tipo de API **API de Orders**
   (no la de Preferences: Mercado Pago la marca como "será descontinuada pronto"). Nombre:
   "Runa Stock". Si pregunta el modelo, **Marketplace / con OAuth** (cobrar a nombre de otros
   vendedores).
2. **OAuth.** En la aplicación → **"Editar aplicación"** → sección **"Configuración avanzada"**
   (ahí también está "API integrada": debe decir Orders):
   - URL de redirección: `https://stock.runaforge.app/api/payments/mercadopago/callback` (exacta,
     sin `/` al final; es la única URL que Mercado Pago acepta para volver).
   - Activa **PKCE**.
   - Permisos: lectura, escritura y **`offline_access`** (sin él no da refresh token y la conexión
     vence a los 180 días).
3. **Webhooks.** En la aplicación → "Webhooks" → modo productivo → URL
   `https://stock.runaforge.app/api/payments/mercadopago/webhook`, evento **Order (Mercado Pago)**
   (en "Otros eventos"; no "Pagos (legacy)" ni los demás: el webhook ignora cualquier otro aviso).
   Guarda y copia la **clave secreta** que muestra (va en `MP_WEBHOOK_SECRET`). El
   aviso sólo trae el id de la orden; Runa Stock busca de qué bodega y ubicación es y la consulta
   con el token de esa cuenta. Con "Simular notificación" del panel el webhook contesta 200 y no
   cambia nada (esa orden no es de nadie).
4. **Credenciales.** "Credenciales de producción" → copia **Client ID** (`MP_CLIENT_ID`, texto) y
   **Client Secret** (`MP_CLIENT_SECRET`, secreto).
5. **Llave para cifrar los tokens.** En tu terminal, una vez: `openssl rand -base64 32`. El
   resultado (44 caracteres) va en `PAYMENTS_TOKEN_KEY`, secreto. Guárdala en tu gestor: si se
   pierde, todas las ubicaciones tienen que volver a conectar su cuenta (no se pierde dinero ni
   pagos registrados).
6. **Variables en App Hosting** (nunca en `apphosting.yaml`): `MP_CLIENT_ID` como texto y los tres
   secretos (`MP_CLIENT_SECRET`, `MP_WEBHOOK_SECRET`, `PAYMENTS_TOKEN_KEY`) con §1.1 (Secret Manager,
   referencia `latest` en RUNTIME y `grantaccess` al backend). Rollout.
7. **Reglas.** `firebase deploy --only firestore:rules --project runa-stock` (cuentas de cobro y
   colecciones cerradas de la Fase 18).
8. **Piloto.** `/admin` → Módulos → "Cobro en línea (Mercado Pago)" en **Sólo piloto** y, en
   "Bodegas en piloto", agrega la tuya. `seed-presentacion` ya entra sola al sembrarla (§8). Apagado
   gana siempre: es el interruptor de incidentes. Cuando el piloto salga bien, **Encendido** (sin
   deploy). La bandera nace apagada: hasta este paso nadie ve nada.
9. **Sandbox (antes de cobrar en serio).** En "Cuentas de prueba" crea un **vendedor** y un
   **comprador** de prueba. Entra a Runa Stock con una ubicación de la bodega piloto, conecta la
   cuenta del vendedor de prueba (inicia sesión en Mercado Pago con ese usuario), cobra una venta y
   págala con el comprador de prueba y sus tarjetas de prueba. La cuenta conectada dice "Cuenta de
   prueba" y los cobros no son dinero real. La API de Orders pide **usuarios de prueba con las
   credenciales de producción** de la aplicación (no las "credenciales de prueba"): por eso el
   vendedor de prueba se conecta por OAuth como cualquier ubicación.

**Local:** sin `MP_CLIENT_ID`/`MP_CLIENT_SECRET`, "Conectar Mercado Pago" usa el proveedor
**simulado** (no sale a internet, sólo existe fuera de producción o con emuladores) y sin
`PAYMENTS_TOKEN_KEY` cifra con una llave fija de desarrollo. La caja simulada también tiene "Pagar
en OXXO (queda pendiente)" y, después, "Simular que pagó" o "Simular que venció". Para probar el Mercado Pago real en
local hace falta un túnel https (la URL de redirección tiene que ser la registrada).

**Si algo falla:** el mensaje dice de quién es el problema. "Mercado Pago no está configurado en el
servidor" = faltan `MP_CLIENT_ID`/`MP_CLIENT_SECRET`. "El servidor no tiene la llave…" = falta
`PAYMENTS_TOKEN_KEY` (o no tiene 32 bytes). Una cuenta en "Reconectar" = Mercado Pago ya no acepta
su token (cambió contraseña o retiró el permiso): la ubicación vuelve a conectar.

## 7.3 Tareas programadas con Cloud Scheduler (Fase 24)

El correo diario de "se está acabando" lo dispara Cloud Scheduler de Google (D-R2) llamando a la
app; no hay Cloud Functions.

1. `openssl rand -base64 32` → secreto `CRON_SECRET` con §1.1 (Secret Manager, `grantaccess`,
   referencia en la consola de App Hosting, RUNTIME). Rollout.
2. Google Cloud → Cloud Scheduler → Crear trabajo (proyecto `runa-stock`, región la del backend):
   - Nombre `runa-stock-existencia-baja`, frecuencia `0 8 * * *`, zona horaria
     `America/Mexico_City`.
   - Destino HTTP, `POST`, URL `https://stock.runaforge.app/api/cron/low-stock`.
   - Encabezado `Authorization: Bearer <CRON_SECRET>`; cuerpo vacío.
3. "Forzar ejecución" una vez: la respuesta trae `{ groups, emails, resolved }`. Sin alertas
   pendientes es `{ "groups": 0, … }`.

Si responde 503, falta `CRON_SECRET` en el backend; 401, la clave del trabajo no coincide.

## 7.4 Campañas de correo (Fase 25)

Las campañas de cada bodega a sus clientes salen de un subdominio aparte para que un mal uso no
queme el dominio de los avisos de pedido (D-R3).

1. Resend → Domains → **Add domain** `correo.runaforge.app` (o el que se elija) y poner sus
   registros DNS. Cuando diga _Verified_, variable `CAMPAIGN_FROM_ADDRESS` =
   `promos@correo.runaforge.app` (texto, runtime).
2. Resend → Webhooks → **Add endpoint** `https://stock.runaforge.app/api/webhooks/resend` con los
   eventos `email.bounced` y `email.complained`. Su _Signing secret_ (`whsec_…`) va como secreto
   `RESEND_WEBHOOK_SECRET` con §1.1.
3. Super admin → Bodegas → el botón del megáfono de cada bodega: tope de correos al mes (0 =
   apagadas). Resend gratis da 3,000 al mes (100 al día) para todas las bodegas y Runa Forge.

Sin `CAMPAIGN_FROM_ADDRESS` las campañas dicen "falta configurar el remitente" y no mandan nada. Las
novedades de Super admin salen del remitente de siempre (`EMAIL_FROM_ADDRESS`).

## 8. Datos de prueba y e2e

- `npm run seed:demo` siembra "Bodega Demo" (`/seed-demo`), `npm run seed:e2e` "Bodega E2E"
  (`/seed-e2e`) y `npm run seed:presentacion` "Bodega Muestra" (`/seed-presentacion`, para enseñar
  el sistema) en el proyecto de `.env.local`, con `SEED_PASSWORD` como contraseña de sus cuentas
  `@example.com`. Contra el proyecto real piden `-- --yes`; sin él sólo dicen qué harían. Volver a
  correrlo rehace sólo esa bodega; nunca toca una bodega real.
- Fase 18: `seed:presentacion` deja la bodega en el piloto de "Cobro en línea", Punto Plaza
  conectado al proveedor **simulado** y cuatro casos (enlace abierto de Sofía Luna, pagado en línea
  de Mario Gil, reembolso parcial y pagado de más con su aviso). El simulado sólo cobra corriendo la
  app en local; en producción esas ventas se ven igual, pero "Cobrar en línea" en Plaza dice que el
  proveedor no está disponible. La principal queda sin conectar para probar ahí tu Mercado Pago de
  prueba (§7.2 paso 9). Desde 18.4 y 18.5, Plaza también hace envíos y cobra al pedir (con OXXO):
  Valeria Cruz (envío pagado, "En camino" con guía), Jorge Peña (OXXO esperando pago) y Ana Soto
  (pago por confirmar).
- `seed:e2e` deja la tienda de "Punto E2E" con envío y cobro al pedir con el simulador (fundas
  pagadas por adelantado, su cuenta corriente en cero) para `e2e/cobro-al-pedir.spec.ts`. Contra
  los emuladores también pone la bandera global en "Sólo piloto"; contra el proyecto real no toca
  las banderas y, sin la bandera, ese spec se salta solo.
- `npm run seed:borrar -- presentacion --yes` (o `demo`, `e2e`) borra esa bodega por completo y no
  la vuelve a crear: datos, archivos en Storage y sus cuentas `@example.com` en Auth. A una persona
  real que se haya invitado a la bodega de prueba sólo le quita esa bodega de su lista.

## 9. Exportar la bodega de un cliente

En Marca → "Tus datos" (dueño o admin de la principal) o en Super admin → Bodegas → "Exportar"
(funciona aunque esté suspendida). Es un JSON en español armado por lista blanca: sin ids, uids,
rutas ni campos técnicos, con nombres en vez de referencias y el dinero en pesos. Las fotos van
como cantidad, no como enlace. Lo que protege los datos son las reglas y el servidor, no esconder
la forma del archivo.

- `npm run test:e2e` corre los specs contra el proyecto de `.env.local` (antes `seed:e2e`).
- `npm run test:e2e:emulators` hace todo contra los emuladores (Auth, Firestore, Storage), sin
  tocar el proyecto real ni necesitar `.env.local`. Requiere JDK 21+.
