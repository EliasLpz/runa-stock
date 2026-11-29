# Fase 8 · Cotizaciones grandes

> Estado: abierta · Depende de: Fase 7 · Plan: §4.6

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

- [ ] Esquema `quotations` + reglas (por ubicación; terminales congelados; condiciones congeladas).
- [ ] `POST /api/quotations/{id}/approve` (crea venta, descuenta stock, cargos).
- [ ] `features/quotations`: editor, emitir, PDF, pagos, aprobar/rechazar, descongelar.
- [ ] Condiciones del PDF por grupo (copiar `pdf-condition` de Runa sin CFDI).
- [ ] Tabla con columna de cobro y total "Por cobrar".
- [ ] Pruebas: no se edita una aprobada; aprobar sin stock avisa y crea venta.
- [ ] build · lint · format · test · test:rules · commit `feat(fase-8): …`.
