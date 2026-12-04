# Liberar la 1.9.0 · Lista única de Elias

Las Fases 20 a 25 (planeadas como 1.4 a 1.9) salen juntas en la **1.9.0** (decisión de Elias,
3-dic-2026). Todo está en `develop` desde `fb83e41`; `main` sigue en la 1.3.0. Esta lista junta lo
que hay que configurar, en qué orden, y qué probar. El detalle de cada prueba está en
`docs/PRUEBAS-MANUALES.md` (Fases 20 a 25) y el de cada configuración en
`docs/RUNBOOK-PRODUCCION.md`.

## 1. Antes del release (no tocan código, se pueden hacer ya)

### 1.1 Variables nuevas en App Hosting

Tres nuevas, todas RUNTIME, en la consola de App Hosting (nunca en `apphosting.yaml`). Las de
Mercado Pago (`MP_CLIENT_ID`, `MP_CLIENT_SECRET`, `MP_WEBHOOK_SECRET`, `PAYMENTS_TOKEN_KEY`) ya
están desde la 1.3.0 y no cambian.

| Variable                | Tipo    | Valor                                                                                                       |
| ----------------------- | ------- | ----------------------------------------------------------------------------------------------------------- |
| `CRON_SECRET`           | secreto | `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"` (guárdalo: va también en 1.4) |
| `CAMPAIGN_FROM_ADDRESS` | texto   | `promos@correo.runaforge.app` (cuando Resend lo verifique)                                                  |
| `RESEND_WEBHOOK_SECRET` | secreto | el `whsec_…` del webhook de Resend (1.3)                                                                    |

Los dos secretos se crean en Secret Manager con el mismo nombre y luego, en PowerShell, uno por
línea:

```
firebase apphosting:secrets:grantaccess CRON_SECRET --backend runa-stock --project runa-stock
firebase apphosting:secrets:grantaccess RESEND_WEBHOOK_SECRET --backend runa-stock --project runa-stock
```

Sin ellas no se rompe nada: el correo de la mañana responde 503, las campañas dicen "falta
configurar el remitente" y el webhook de Resend responde 503.

### 1.2 Subdominio de campañas en Resend (runbook §7.4)

- [ ] Resend → Domains → **Add domain** `correo.runaforge.app`; poner sus registros DNS donde vive
      `runaforge.app`. Cuando diga _Verified_, cargar `CAMPAIGN_FROM_ADDRESS`.

### 1.3 Webhook de Resend (runbook §7.4)

- [ ] Resend → Webhooks → **Add endpoint** `https://stock.runaforge.app/api/webhooks/resend`, eventos
      `email.bounced` y `email.complained`. Su _Signing secret_ va en `RESEND_WEBHOOK_SECRET`.

### 1.4 Cloud Scheduler para el correo de la mañana (runbook §7.3)

- [ ] Google Cloud → Cloud Scheduler → Crear trabajo (proyecto `runa-stock`):
  - Nombre `runa-stock-existencia-baja`, frecuencia `0 8 * * *`, zona `America/Mexico_City`.
  - HTTP `POST` a `https://stock.runaforge.app/api/cron/low-stock`.
  - Encabezado `Authorization: Bearer <CRON_SECRET>`, cuerpo vacío.
- Se puede crear antes del release: hasta entonces la ruta no existe y el trabajo falla sin daño.

## 2. Probar en local

- [ ] `npm run build`, `npm run lint`, `npm run format:check`, `npm run test`,
      `npm run test:rules` y `npm run test:e2e:emulators`. (En la nube pasaron todos; en
      `test:rules` fallan sólo las 4 de Storage de productos que fallan siempre en ese entorno.)
- [ ] Recorrido con `npm run seed:presentacion` y el proveedor simulado de Mercado Pago (terminal
      `FAKE_POINT__0001`, reembolsos y reporte vacío) para lo que no necesita cuentas reales.

## 3. Release (cuando todo pase)

1. `npm version 1.9.0` en `develop` (de 1.3.0 a 1.9.0 directo; `minor` daría 1.4.0).
2. PR `develop` → `main`, merge (App Hosting despliega solo).
3. Tag: `git fetch && git tag -a v1.9.0 <sha del merge> -m "Runa Stock 1.9.0" && git push origin v1.9.0`.
4. `firebase deploy --only firestore --project runa-stock`: reglas e índices de las Fases 20
   (mensajes, documentos compartidos), 21 (terminal), 22 (cuadre), 24 (mínimos y alertas) y 25
   (campañas, permiso de promociones). Storage no cambió.
5. Al entrar, todos aceptan otra vez Términos y Aviso de privacidad (`LEGAL_TERMS_VERSION`
   `2026-12-03.1`). Es esperado.

## 4. Después del release, en producción

- [ ] **Cloud Scheduler**: "Forzar ejecución" una vez; responde `{ groups, emails, resolved }`.
- [ ] **Tope de campañas**: Super admin → Bodegas → megáfono. Todas nacen en 0 (apagadas). Resend
      gratis da 3,000 correos al mes y 100 al día para todo (avisos de pedido, novedades y
      campañas): empezar con poco, p. ej. 200 al mes por bodega.
- [ ] **Terminal de Charly** (Point Smart 2): en la app de Mercado Pago asignarla a una sucursal y
      una caja. Luego, como admin de esa ubicación, Ajustes → Cobro → Terminal Point Smart →
      "Buscar terminales" → "Activar y usar" y reiniciar la terminal. El webhook de Mercado Pago no
      se toca (ya escucha "Order").
- [ ] **Catálogo de Charly**: Meta Commerce Manager → catálogo con feed programado
      `https://stock.cdr-store.mx/catalogo.xml`, conectarlo en WhatsApp Business; Google Merchant
      Center → verificar el dominio y agregar la misma URL como fuente.
- [ ] **Avisar a los amigos**: el texto de `docs/NOVEDADES.md` (1.9.0). Se puede pegar en Super
      admin → Novedades para mandarlo también por correo.

## 5. Qué probar (resumen; el detalle en `docs/PRUEBAS-MANUALES.md`)

**Fase 20 · WhatsApp**

- [ ] Nota y cotización por WhatsApp en Android, iPhone y computadora: el enlace abre la página con
      la marca y baja el PDF.
- [ ] Ajustes → Mensajes: cambiar un texto y que llegue así; en un punto, su admin tiene los suyos.
- [ ] Registro de envío y "Revocar enlace". Enlace de pago sin teléfono del cliente.
- [ ] Tienda: casilla de avisos del pedido por WhatsApp.

**Fase 21 · Point Smart y QR** (con la terminal de Charly)

- [ ] Cobro aprobado (abono Tarjeta "Mercado Pago Point"), anticipo, cancelado desde Runa y desde
      la terminal, tarjeta rechazada, vencido a los 15 min, dos cobros a la vez.
- [ ] "Registrar y cobrar con terminal" en la venta nueva; cotización aprobada.
- [ ] Anotar si la terminal deja cambiar el monto.
- [ ] QR de cobro: escanearlo con otro teléfono y pagar; el abono "En línea" llega solo.

**Fase 22 · Reembolso y cuadre** (con la cuenta de Charly)

- [ ] Reembolso parcial y total, en línea y de terminal; doble toque no devuelve dos veces.
- [ ] Depósitos y comisiones de 30 días: cuadra contra la app de Mercado Pago. Anotar qué trae
      `EXTERNAL_REFERENCE`.

**Fase 23 · Catálogo**

- [ ] `https://stock.cdr-store.mx/catalogo.xml` trae los productos; "Revisar qué sale" cuenta bien.
- [ ] Un enlace del archivo abre la ficha del producto en la tienda. Meta y Google lo aceptan.

**Fase 24 · Existencia baja y contador**

- [ ] Mínimo por producto; vender hasta el mínimo manda push una sola vez; correo de la mañana.
- [ ] "Pedir surtido" en un punto.
- [ ] Reportes → Para tu contador: los dos archivos abren en Excel con acentos e IVA desglosado.

**Fase 25 · Campañas y novedades**

- [ ] Super admin → Novedades: vista previa, copiar para WhatsApp, mandar por correo.
- [ ] Tienda con la casilla de promociones; Clientes con "Aceptó"/"Quitar".
- [ ] Campaña con producto: llega del subdominio con la marca de la bodega, Gmail enseña "Cancelar
      suscripción", la baja con un clic funciona.
- [ ] Tope: con menos tope que clientes, no deja mandar. Un correo inexistente rebota y apaga a ese
      cliente.
