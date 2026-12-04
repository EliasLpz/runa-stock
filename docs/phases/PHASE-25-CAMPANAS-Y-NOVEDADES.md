# Fase 25 · Escríbele a tus clientes por correo y novedades desde Super admin

> Estado: hecha en `develop` (3-dic-2026); falta el subdominio, el webhook y las variables (Elias) · Depende de: Fases 2 (correo con Resend), 12 (tienda), 15
> (Super admin) · Rama: `develop` · Análisis: `/mnt/project-files/hoja-de-ruta/HOJA-DE-RUTA-IDEAS.md`
> §2 y §5.3 · Decisión D-R3 (campañas con tope y remitente aparte) · Sale en la 1.9.0 (Fases 20 a 25 juntas)

## Por qué

Elias manda las novedades de cada versión copiando y pegando en WhatsApp, uno por uno; por correo
no tiene cómo. Y las bodegas no tienen cómo avisarle a sus clientes de una promoción sin sacar los
correos a mano. Mandar correos de promoción tiene reglas (consentimiento, baja con un clic, aviso
de privacidad) y un riesgo: si una bodega manda spam se quema el dominio que también manda los
avisos de pedido de todas.

## Decisiones de la fase

### Novedades de Runa Stock (Super admin)

- **D-25.1 · Super admin → Novedades.** Formulario con título, puntos (1 a 8), enlace opcional y a
  quién va: dueños de bodegas activas, o dueños y admins. Vista previa del correo con la marca de
  Runa Stock, "Copiar para WhatsApp" (mismo contenido con `*negritas*` y viñetas) y "Enviar por
  correo" con confirmación que dice a cuántos va. Son avisos del servicio a quien lo usa: no piden
  consentimiento de promociones.
- **D-25.2 · Envío y bitácora.** `POST /api/admin/announcements` (sólo super admin) junta los
  correos (sin bodegas pendientes, suspendidas ni cuentas bloqueadas, sin repetidos) y los manda
  por Resend en tandas de 100 (`/emails/batch`), desde el remitente de siempre. Queda
  `platformAnnouncements/{id}` con el contenido, a cuántos llegó y a quién no; lo lee sólo el
  super admin. Un aviso a medias no se vuelve a mandar solo.

### Campañas de cada bodega a sus clientes

- **D-25.3 · Consentimiento.** Cada cliente (`customerLinks`) lleva `marketing`: si aceptó, a qué
  correo, cuándo, de dónde (tienda o equipo) y si se dio de baja. Lo escribe sólo el servidor; las
  reglas no dejan tocarlo desde el cliente.
  - En la tienda: casilla "Quiero recibir promociones por correo" (sin marcar), sólo con correo
    escrito. Al pedir, el servidor da de alta o liga al cliente en esa ubicación (por teléfono, como
    `POST /api/customers`) y guarda el consentimiento. Nunca tumba el pedido.
  - En Clientes: columna "Promociones"; admin y ventas de la ubicación la prenden sólo si el cliente
    se lo pidió (lo confirman) y tiene correo, por `POST /api/customers/marketing`. Quien se dio de
    baja sólo vuelve si lo pide él desde la tienda.
- **D-25.4 · "Escribir a mis clientes".** En Clientes, el admin de la ubicación (en la principal,
  para los clientes de la principal) arma la campaña: asunto, texto, un producto opcional (su foto y
  un botón que abre ese producto en la tienda) o un botón a la tienda. A quién: todos los que
  aceptaron, o los que no compran desde hace 30, 60 o 90 días. Vista previa, conteo y confirmación.
  Sale con la marca de la bodega. `POST /api/campaigns` (con `dryRun` para el conteo).
- **D-25.5 · Tope por bodega (D-R3).** `workspaces/{wid}.campaignMonthlyLimit` (correos al mes), lo
  pone el super admin en Bodegas. Sin tope o en 0, las campañas de esa bodega están apagadas (la
  tarjeta lo dice). Se cuenta en `campaignUsage/{AAAA-MM}`; una campaña que no cabe en lo que queda
  del mes no se manda (no se manda a medias).
- **D-25.6 · Remitente aparte (D-R3).** `CAMPAIGN_FROM_ADDRESS` (un subdominio verificado en Resend,
  p. ej. `promos@correo.runaforge.app`), con el nombre de la bodega y respuesta al correo de sus
  documentos PDF. Sin la variable, las campañas responden "falta configurar el remitente" y no se
  manda nada. Las novedades de Elias y los avisos de pedido siguen saliendo del remitente de
  siempre.
- **D-25.7 · Baja con un clic.** Cada cliente tiene su ficha de baja `marketingUnsubscribes/{token}`
  (sólo servidor). Cada correo lleva al pie "Ya no quiero recibir estos correos" →
  `/baja/{token}` (página con botón "Darme de baja") y los encabezados `List-Unsubscribe` y
  `List-Unsubscribe-Post` (Gmail y Yahoo los exigen) que apuntan a `POST /api/unsubscribe/{token}`.
- **D-25.8 · Rebotes y quejas.** `POST /api/webhooks/resend` (firma de Resend con
  `RESEND_WEBHOOK_SECRET`): `email.bounced` y `email.complained` apagan las promociones de ese
  cliente (`campaignDeliveries/{id}` dice de quién era cada correo). Sin la variable responde 503.
- **D-25.9 · Historial.** `workspaces/{wid}/campaigns/{id}` (asunto, a quién, cuántos, quién y
  cuándo) lo lee el admin de esa ubicación; lo escribe sólo el servidor.
- **D-25.10 · Aviso de privacidad.** Agrega el uso para promociones por correo con consentimiento y
  la baja; sube `LEGAL_TERMS_VERSION`.

## Notas de implementación

- Modelos puros: `entities/customer/model/marketing.ts` (permiso, `teamCanOptIn`),
  `entities/campaign/model/announcement.ts` (texto de WhatsApp, destinatarios) y
  `entities/campaign/model/campaign.ts` (contenido, audiencia, mes, tope).
- Servidor: `entities/campaign/server.ts` (`sendAnnouncement`, `sendCampaign`,
  `unsubscribeByToken`, `handleResendEvent`); `setTeamMarketingConsent` y
  `recordStoreMarketingConsent` en `entities/customer/server.ts`; `sendEmailBatch` en
  `shared/api/email/server.ts` y `verifyResendSignature` (Svix, sin dependencia) en
  `shared/api/email/webhook.ts`. `renderEmail` suma viñetas, imagen y pie de baja.
- UI: `features/campaigns` (`CampaignDialog`, `CustomerMarketingToggle`, `CampaignLimitEditor`,
  `UnsubscribeButton`), `widgets/admin/AdminAnnouncementsPanel`, página `/baja/{token}` (`baja` queda
  reservado como enlace de bodega).
- El tope se aparta en una transacción antes de mandar y se devuelve lo que no salió.

## Fuera de alcance

- Editor visual, varias imágenes, programar envíos y estadísticas de aperturas o clics.
- Campañas por WhatsApp (espera a Meta, W2/W3).
- Subir imágenes propias para la campaña: se usa la foto de un producto.
- Doble confirmación del correo al aceptar en la tienda: quien pide puede escribir un correo ajeno;
  ese correo se da de baja con un clic. Si pasa seguido, se agrega.

## Tareas atómicas

### 25.1 · Novedades

- [x] `renderEmail` con viñetas, imagen y pie de baja; `sendEmailBatch` (tandas de 100).
- [x] Modelo puro (texto de WhatsApp, destinatarios) con pruebas; `POST /api/admin/announcements`
      con prueba; regla y prueba de `platformAnnouncements`.
- [x] Super admin → Novedades.

### 25.2 · Campañas

- [x] Modelo de consentimiento y campaña con pruebas; reglas (`marketing` cerrado, `campaigns`) y
      prueba.
- [x] Consentimiento en la tienda y en Clientes; `POST /api/customers/marketing`.
- [x] `POST /api/campaigns`, baja (`/baja/{token}` y `POST /api/unsubscribe/{token}`), webhook de
      Resend, tope en Super admin; pruebas.
- [x] "Escribir a mis clientes" en Clientes.
- [x] Aviso de privacidad y `LEGAL_TERMS_VERSION`; borrar lo nuevo al eliminar una bodega.

### 25.3 · Cierre

- [x] Guía, `ARCHITECTURE.md` §5, `.env.example` y runbook (`CAMPAIGN_FROM_ADDRESS`,
      `RESEND_WEBHOOK_SECRET`), `docs/PRUEBAS-MANUALES.md`, `docs/NOVEDADES.md`.
- [ ] Subdominio en Resend, webhook y variables (Elias).
- [ ] Release y `firebase deploy --only firestore` (Elias).
