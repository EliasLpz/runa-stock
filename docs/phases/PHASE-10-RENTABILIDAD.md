# Fase 10 · Rentabilidad por compra, caja y producto

> Estado: abierta · Depende de: Fase 9 · Plan: §4.3

## Por qué

"¿De verdad estoy ganando o tengo que subir precios?"

## Decisiones de la fase

- **D-10.1** Ingreso atribuido de una pieza = lo que Charly recibió (precio a punto en asignaciones,
  precio de venta en ventas directas, venta de merma).
- **D-10.2** Tres niveles: orden de compra, caja surtida, producto. Estado abierto mientras quede
  stock; proyección con `directPrice` de lo restante.
- **D-10.3** Reparaciones restan; merma con valor 0 no resta dos veces (ya va en el prorrateo).

## Tareas atómicas

- [ ] `shared/lib/profitability.ts` puro + pruebas.
- [ ] Vista de orden de compra: pagado, recuperado, por recuperar, proyección, % merma.
- [ ] Vista de producto: margen real vs `avgCost`, sugerencia "sube precio" (avisa, no cambia nada).
- [ ] Ranking de proveedores por rentabilidad y merma.
- [ ] build · lint · format · test · commit `feat(fase-10): …`.
