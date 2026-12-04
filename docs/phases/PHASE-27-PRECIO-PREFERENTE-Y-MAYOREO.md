# Fase 27 · Tres precios: público, preferente y mayoreo

> Estado: hecha en `develop` (4-dic-2026) · Depende de: Fases 3 (catálogo), 7 (ventas), 8
> (cotizaciones) y 12 (tienda) · Rama: `develop` · Sale en la 1.9.1 · Pedido de Charly (3-dic-2026)

## Por qué

Charly confundía "precio de venta directa" con lo que le costó, y pidió manejarlo como **precio
público, precio preferente y precio mayoreo**, con el mayoreo desde un número de piezas que cambia
por producto ("unas desde 3, otras desde 5"). Elias eligió en la tarjeta: tres precios, el
preferente por cliente.

## Decisiones de la fase

- **D-27.1 · Tres precios en el catálogo.** Público (el de siempre, lo ve todo el equipo y la
  tienda). **Preferente** = el antiguo "precio de venta directa": el campo sigue siendo
  `productPricing.directPriceCents` (sin migración) y sigue siendo la base al asignar a un punto.
  **Mayoreo** = `wholesalePriceCents` + `wholesaleMinQty` (desde 2 piezas) en el mismo documento
  privado: los dos o ninguno (`isValidWholesale` en `firestore.rules`). Preferente y mayoreo sólo
  los leen y escriben admin y ventas de la principal, como antes.
- **D-27.2 · Cliente preferente.** `customerLinks.preferred` (sí/no) en la ficha del cliente de la
  principal (Clientes → editar, "Cliente preferente"). Lo edita quien ya edita el descuento.
- **D-27.3 · Precio sugerido en la principal (Nuevo y Bueno).** El de siempre: Existencias de esa
  calidad → el de lo bueno → **público** → preferente (sólo si no hay público). Ya no cae al
  directo antes que al público. Si el cliente es preferente, su precio; si las piezas llegan al
  mayoreo, ese. Si aplican varios, el más bajo; nunca sube el precio. Las demás calidades se quedan
  con su precio de Existencias.
- **D-27.4 · Se vuelve a sugerir solo, pero no pisa lo escrito.** Cada línea guarda el último
  precio que puso el sistema (`autoPrice`). Cambiar piezas, calidad o cliente vuelve a sugerir el
  precio sólo si sigue igual a ese; escrito a mano se respeta. Junto al precio dice "Precio de
  mayoreo" o "Precio preferente". Igual en venta rápida, venta y cotización.
- **D-27.5 · Puntos sin cambio.** Un punto no lee los precios privados de la principal: vende con
  su precio de Existencias o el público. Mayoreo por punto, si se pide, sería otra fase.
- **D-27.6 · La tienda vende al público.** En la principal la vitrina ya no toma el directo: toma
  Existencias → público → preferente (sólo sin público). `LISTINGS_VERSION` 4 para que cada vitrina
  se rehaga con el precio nuevo.
- **D-27.7 · Aviso "por debajo".** La referencia de la principal es el más bajo de preferente y
  mayoreo (cliente y servidor). Avisa y no bloquea.
- **D-27.8 · Costo y piezas al dar de alta (pedido de Charly, mismo día).** El alta de producto
  abierta desde la Entrada de inventario o desde una línea de orden de compra trae al final
  "¿Cuánto te costó cada una?" y "Piezas", opcionales; lo creado cae a su renglón ya llenado. No se
  guardan en el producto. Desde Catálogo no aparecen.

## Fuera de alcance

- Mayoreo o preferente en los puntos (D-27.5).
- Varios escalones de mayoreo (3, 10, 50 piezas): uno por producto, hasta que alguien lo pida.

## Tareas atómicas

- [x] `productPricingSchema` con mayoreo, `PriceTiers`, `tieredPrice`, `tiersFloor`,
      `setPriceTiers` (reemplaza `setDirectPrice`) + pruebas.
- [x] `firestore.rules`: `productPricing` con mayoreo, `customerLinks.preferred` (+ pruebas en
      `tests/firestore-rules/catalog.test.ts` y `people.test.ts`).
- [x] Formulario del producto, tabla y ficha del catálogo, `PriceTiersDialog` (ventas).
- [x] Cliente preferente en `CustomerFormDialog` y en `POST /api/customers`.
- [x] `useSellData`, `repriceLines` (+ pruebas en `cart.test.ts`), `repriceEditorLines`.
- [x] Vitrina al público, `LISTINGS_VERSION` 4; referencia de la venta en el servidor.
- [x] Costo y piezas opcionales al dar de alta desde la entrada o la orden de compra.
- [x] `ARCHITECTURE.md`, `CLAUDE.md`, guía, `docs/PRUEBAS-MANUALES.md`, `docs/NOVEDADES.md`.
- [ ] Del titular: `firebase deploy --only firestore:rules` al liberar y las pruebas manuales.
