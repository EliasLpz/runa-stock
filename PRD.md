# PRD · Runa Stock

> Versión inicial (Fase 0, 29-nov-2026). Fuente: `docs/PLAN-V1.md`.

## Problema

Una bodega compra mercancía por caja surtida o por pieza, la reparte entre varios puntos que
revenden (familiares, socios, sucursales) y pierde el hilo de qué hay en cada lugar, cuánto costó
cada pieza, cuánto le debe cada punto y cuánto deja cada compra.

## Usuarios

- **Dueño de bodega** (primer cliente: Charly; posible: Héctor). Compra, recibe, asigna, cobra.
- **Empleados de bodega**: ventas y operaciones (recibir, clasificar).
- **Puntos**: admin, ventas y operaciones de cada punto. Una persona puede estar en varios puntos
  con un rol en cada uno.
- **Super admin** (Elias): aprueba bodegas nuevas y suspende las no autorizadas.

## Objetivos de la V1

1. Órdenes de compra con líneas por pieza o por caja surtida; recepción con pistola o cámara;
   prorrateo de costo dentro de la caja; condición de cada pieza (buena, detalle, reparación,
   merma).
2. Inventario global por ubicación × condición, con libro inmutable de movimientos.
3. Asignaciones a puntos con precio al punto y modo de pago; devoluciones; remisión PDF.
4. Venta rápida y normal en bodega y en punto, con precios escalonados (público, mayoreo, punto,
   costo) y aviso al vender bajo costo.
5. Presupuesto → cotización inmutable con PDF y WhatsApp, pagos, aprobar → venta.
6. Cuenta corriente por punto, abonos, estados de cuenta, reportes de deuda y utilidad, CSV.
7. Tienda pública y tickets por ubicación; theming y dominio propio por bodega.

## No objetivos

Suscripciones o cobro en la app, facturación (CFDI), correo transaccional, modo offline,
integraciones externas, cualquier cosa de Runa Forge ligada a impresión 3D.

## Restricciones

- Sólo Firebase. Requiere conexión.
- Dinero en centavos enteros en ventas, cotizaciones y cuenta corriente.
- Un punto nunca ve el costo de compra ni el precio que se le da a otro punto.
- La seguridad vive en reglas y servidor, no en la UI.

## Éxito

Charly opera su bodega y sus puntos en Runa Stock sin hoja de cálculo paralela: sabe qué hay en
cada lugar, cuánto le debe cada punto y cuánto dejó cada compra.
