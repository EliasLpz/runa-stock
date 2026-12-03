# Fase 20 · WhatsApp pulido

> Estado: hecha (3-dic-2026) · Depende de: Fases 7, 8, 12, 17 y 18 · Rama: `develop` ·
> Análisis: `/mnt/project-files/hoja-de-ruta/HOJA-DE-RUTA-IDEAS.md` §3.1 (manda) y el anexo
> `/mnt/project-files/whatsapp/ANALISIS-WHATSAPP.md` §11 · Sale en la 1.9.0 (Fases 20 a 25 juntas)

## Por qué

Mandar una nota, una cotización, un enlace de pago o los datos de pago por WhatsApp ya existe, pero
cuesta pasos: el PDF va aparte porque `wa.me` sólo lleva texto, los textos son fijos y nadie sabe
si ya se mandó. Elias (2-dic-2026): "la idea del sistema es hacerle la vida más fácil a los que lo
operan". Esta fase deja **un toque en Runa y un toque en WhatsApp** en cualquier dispositivo, sin
Meta y sin costo, y deja listo el hueco para conectar la API de Meta en 2027 sin tocar lo gratis.

## Decisiones de la fase

- **D-20.1 · Un enlace al documento en lugar del PDF.** Página pública `/{slug}/doc/{token}` para
  nota de venta y cotización (como `/{slug}/pedido/{ticketId}`): se arma en el servidor con el Admin
  SDK, enseña el documento con la marca de la bodega y tiene "Descargar PDF". Así el mensaje
  funciona igual en Android, iPhone y PC, y es la misma URL que usará el botón de las plantillas de
  Meta.
- **D-20.2 · El token.** Aleatorio de 32 bytes (`base64url`), nunca el id del documento. Vive en
  `sharedDocs/{token}` (`workspaceId`, `kind`, `docId`, `locationId`, `revokedAt`) y se copia en el
  documento (`shareToken`) para no pedirlo dos veces. Lo crea el servidor (`POST /api/shared-docs`,
  idempotente) para quien puede ver el documento en su ubicación. **Revocar** (admin de la ubicación)
  lo invalida y el siguiente envío crea otro. `sharedDocs` queda cerrado a cliente.
- **D-20.3 · Qué enseña la página.** Sólo lo presentable: marca, contacto, folio, fecha, cliente,
  líneas, descuento, total, IVA incluido, pagado y saldo (nota), vigencia y condiciones
  (cotización). Nada de costos, notas internas ni quién cobró. Una cotización en borrador no se
  comparte. Una bodega suspendida no enseña nada (404). `noindex`.
- **D-20.4 · Textos por ubicación.** Ajustes → **Mensajes**: un texto por tipo (nota, cotización,
  enlace de pago, datos de pago, aviso de pedido, saludo al cliente), con variables `{nombre}`,
  `{folio}`, `{total}`, `{saldo}`, `{enlace}`, `{detalle}`, `{bodega}` según el tipo. Vacío = el
  texto de hoy. Lo guarda el admin **de esa ubicación** por `POST /api/message-settings` (mismo
  criterio que Datos de pago, D-17.2: en un punto ni el dueño ni el admin de la principal);
  `messageSettings/{locationId}` se lee por la gente de la bodega y no se escribe desde el cliente.
- **D-20.5 · Un solo componente.** `WhatsAppShareButton` (y `whatsAppHref` + `logShare` dentro de
  los menús) reemplaza las copias de `wa.me/${number}?text=` en nota, cotización, enlace de pago,
  datos de pago, ticket y ficha del cliente. Sin teléfono, abre WhatsApp para elegir contacto. Las pantallas del cliente (tienda,
  seguimiento) y la de equipo siguen con su enlace simple (`whatsAppHref`): no llevan plantilla.
- **D-20.6 · Registro de envío.** Al tocar el botón se anota en el documento (`shareLog`, los últimos
  10: cuándo, quién, qué y `channel: "link"`) por `POST /api/share-log`. Dice "se abrió WhatsApp",
  no "se entregó". Si falla, no estorba el envío.
- **D-20.7 · PDF en cada dispositivo.** La vista previa del PDF sigue con "Compartir" donde el
  navegador puede mandar archivos. Donde no (casi siempre la computadora), avisa: "En computadora
  WhatsApp no deja adjuntar desde aquí: descarga el PDF y arrástralo al chat, o manda el mensaje con
  el enlace, que ya trae el PDF." Nada se bloquea.
- **D-20.8 · Teléfonos para WhatsApp.** `whatsAppNumber` vive en `shared/lib/whatsapp.ts`: 10
  dígitos = México (52); quita el "1" viejo de los celulares mexicanos (`521` + 10 dígitos → `52` +
  10), para que cada cliente tenga un solo formato, el que esperan `wa.me` y la API de Meta.
- **D-20.9 · Consentimiento listo para 2027.** Casilla "Quiero recibir avisos de mi pedido por
  WhatsApp" en la tienda (sin marcar por omisión) que se guarda en el ticket (`whatsappOptIn`). Hoy
  no dispara nada; es el permiso que pedirá Meta.

## Notas de implementación

- Entidades: `entities/messaging` (tipos, variables, textos, `renderMessage`, `messageSettings`) y
  `entities/shared-doc` (token, `shareLog`, vistas públicas `publicSale`/`publicQuotation`).
  Feature `features/whatsapp-share` (`WhatsAppShareButton`, `useShareLink`, `useMessageTemplate`,
  `ShareLinkStatus`, `MessageSettingsForm`). Widgets `shared-doc` (página pública) y `messages`.
- `renderMessage`: un renglón cuyas variables vienen todas vacías no se manda (así "Aquí la
  descargas: {enlace}" desaparece si el enlace aún no está). `{documento}` se agregó al saludo
  ("tu compra V-…") para no cambiar el sentido de `{folio}`.
- En una fila de tabla sin token, el botón abre la ventana en el mismo toque y la llena al tener el
  enlace (si el navegador no da ventana, navega en la misma pestaña).
- Borrar la bodega borra sus `sharedDocs`. `/{slug}/doc/…` cuenta como página pública de la
  bodega (marca en el `<head>` y vista previa al compartir).

## Fuera de alcance

- API de WhatsApp (Meta), avisos automáticos y bot: 2027, anexo de WhatsApp §4-§5.
- PDF con logo en la página pública: el logo se lee con sesión (igual que el PDF del pedido).
- Enlace público para tickets: ya existe el seguimiento.

## Tareas atómicas

### 20.1 · Base

- [x] `shared/lib/whatsapp.ts`: `whatsAppNumber` (con D-20.8) y `whatsAppHref(phone, text)`;
      `entities/sale` lo reexporta para no romper importaciones. Pruebas.
- [x] `entities/messaging`: tipos de mensaje, variables, textos por omisión, `renderMessage`,
      esquema de `messageSettings`, lectura en vivo y `server.ts` para guardar. Pruebas.
- [x] `POST /api/message-settings` + regla (`read` gente de la bodega, `write: false`) + pruebas de
      ruta y de reglas.

### 20.2 · Enlace al documento

- [x] `sharedDocs/{token}` cerrado en reglas + prueba.
- [x] `POST /api/shared-docs` (crear o devolver) y `POST /api/shared-docs/revoke` + pruebas de ruta
      (cross-tenant, borrador, revocado).
- [x] `shareToken` en venta y cotización (esquema, lectura).
- [x] Página `/{slug}/doc/{token}` con la vista del documento y "Descargar PDF" (react-pdf en el
      navegador con la marca que manda el servidor, sin logo).

### 20.3 · Mandar

- [x] `WhatsAppShareButton` + `useShareLink` (pide el token al abrir el detalle; en filas de tabla,
      al tocar).
- [x] `POST /api/share-log` + `shareLog` en venta, cotización y ticket + pruebas.
- [x] Nota de venta, cotización, enlace de pago (también sin teléfono), datos de pago, ticket y ficha
      del cliente usan el componente y los textos de la ubicación.
- [x] "Último envío por WhatsApp" en el detalle de la venta y la cotización; "Revocar enlace" con
      confirmación.
- [x] Aviso de computadora en la vista previa del PDF (D-20.7).

### 20.4 · Ajustes → Mensajes y consentimiento

- [x] Pestaña Mensajes (principal y puntos): un campo por tipo, variables a la mano, vista previa con
      datos de ejemplo y "Usar el texto de siempre".
- [x] Casilla de consentimiento en la tienda → `whatsappOptIn` en el ticket (regla de alta y ruta del
      pedido con cobro) + pruebas.

### 20.5 · Cierre

- [x] Guía (ventas, cotizaciones, tienda, nueva sección Mensajes), `docs/PRUEBAS-MANUALES.md`,
      `ARCHITECTURE.md` §5, `docs/NOVEDADES.md` (texto para WhatsApp de la 1.9.0).
- [x] `npm run build` · `npm run lint` · `npm run format:check` · `npm run test` · `npm run test:rules`.
- [x] Commit `feat(fase-20): …` y push a `develop`. Sin bump ni deploy.
- [ ] Queda del titular: `firebase deploy --only firestore` en el release (reglas nuevas).
