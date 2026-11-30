# Fase 8 · Cotizaciones grandes

> Estado: cerrada (29-nov-2026) · Depende de: Fase 7 · Plan: §4.6

## Por qué

Para pedidos grandes (10 laptops para una oficina) hace falta un documento formal con vigencia,
que no cambie después de mandarlo y que al aprobarse se vuelva venta.

## Decisiones de la fase

- **D-8.1** Flujo de Runa sin costeo 3D: borrador → emitida (snapshot inmutable) → aprobada |
  rechazada. Estados terminales bloqueados en reglas (patrón FIX-2120); descongelar solo admin.
- **D-8.2** Líneas de catálogo o libres; descuento con motivo (`discountLineLabel` de Runa).
- **D-8.3** Al aprobar: avisa y no bloquea si el stock de la ubicación no alcanza (patrón Fase 75);
  crea la venta con `origin: 'quotation'` por `/api`.
- **D-8.4** Pagos parciales; "por cobrar" solo para aprobadas (FIX-2308).
- **D-8.5** Envío por enlace `wa.me` con el PDF descargable; sin correo.

## Tareas atómicas

- [x] Esquema `quotations` + reglas (por ubicación; terminales congelados; condiciones congeladas).
- [x] `POST /api/quotations/{id}/approve` (crea venta, descuenta stock, cargos).
- [x] `features/quotations`: editor, emitir, PDF, pagos, aprobar/rechazar, descongelar.
- [x] Condiciones del PDF por grupo (copiar `pdf-condition` de Runa sin CFDI).
- [x] Tabla con columna de cobro y total "Por cobrar".
- [x] Pruebas: no se edita una aprobada; aprobar sin stock avisa y crea venta.
- [x] build · lint · format · test · test:rules · commit `feat(fase-8): …`.

## Notas de ejecución (29-nov-2026)

Decisiones menores tomadas al implementar (reversibles; avisar si alguna no va):

- **D-8.6 · Todo por `/api`, también el borrador.** El plan (§4.9) dejaba el borrador por cliente;
  aquí `quotations` queda `write: false` y todo pasa por `/api/quotations/*` (crear, guardar,
  emitir, rechazar, descongelar, pagos y aprobar). El folio `C-0001` sale de un contador en
  transacción y lo congelado no depende de que una regla lo deje pasar. No hay `snapshot` aparte:
  emitida, el documento ya no cambia salvo pagos y estado.
- **D-8.7 · Flujo.** Borrador → emitida (corre la vigencia: emitida + días) → aprobada o
  rechazada. Descongelar (admin de la ubicación o de la principal) regresa emitida o rechazada a
  borrador; una aprobada no se descongela: se cancela su venta y la cotización vuelve a emitida con
  sus anticipos. Vencida es sólo un aviso: se puede aprobar.
- **D-8.8 · Al aprobar** se crea la venta `origin: quotation` en la misma transacción
  (`createSale` con la cotización): descuenta inventario, carga consignación y guarda el costo.
  Lo que va por cantidad avisa y deja el inventario en **negativo** si no alcanza (la utilidad
  queda provisional); los serializados piden elegir sus series (no se inventan). Las líneas libres
  y el descuento viajan a la venta (`extraLines`, `discountCents`), sin inventario ni costo.
- **D-8.9 · Pagos.** En una emitida son anticipos (pasan a la venta al aprobar); en una aprobada
  son abonos a su venta, y abonar desde la venta también se refleja en la cotización. "Por cobrar"
  sólo suma aprobadas.
- **D-8.10 · Cliente obligatorio** (de esa ubicación), como la venta normal. Se cotiza cualquier
  producto del catálogo, haya o no existencia, con su condición; una línea por producto y
  condición. Descuento con motivo obligatorio; no pasa del subtotal.
- **D-8.11 · PDF** agrupa por condición (bueno, con detalle, reparable, merma, para piezas) con una
  nota para el cliente por grupo y los conceptos libres al final; lleva vigencia, anticipos y las
  condiciones escritas. La nota interna no sale. WhatsApp manda el resumen por `wa.me` (el PDF se
  descarga y se adjunta a mano).
- `CustomerSelect` y `MethodSelect` bajaron a `entities/customer` y `entities/sale` para que
  ventas y cotizaciones los compartan.
- Rutas: `POST /api/quotations`, `/api/quotations/{id}` (guardar), `/issue`, `/reject`, `/reopen`,
  `/payments`, `/approve`. Pantallas: `/{slug}/cotizaciones`, `/nueva` y `/{id}`.
- Índice nuevo `quotations` (`locationId` + `createdAt`): requiere
  `firebase deploy --only firestore:rules,firestore:indexes`.
- Validado en la nube: build, lint (0 warnings), format, test (208) y test:rules (80). La UI no se
  probó con sesión real.
