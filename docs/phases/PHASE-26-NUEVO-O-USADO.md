# Fase 26 · Nuevo o usado

> Estado: hecha en `develop` (4-dic-2026) · Depende de: Fases 4 (recepción), 5 (inventario), 12
> (tienda) y 23 (catálogo para Meta y Google) · Rama: `develop` · Análisis:
> `/mnt/project-files/nuevo-usado/ANALISIS-NUEVO-USADO.md` · Sale en la siguiente versión después
> de la 1.9.0

## Por qué

La "calidad" (Bueno, Con detalle, Reparable, Merma, Para piezas) nació para los lotes surtidos y
nunca dijo si algo es nuevo o usado. Una bodega que vende mercancía nueva no tenía cómo decirlo, y
el catálogo de la 1.7 (D-23.5) mandaba "Bueno" a Google y Meta como `new`: un usado en buen estado
salía como nuevo, que Google trata como dato engañoso. Charly todavía no carga inventario: es el
momento de ajustarlo.

## Decisiones de la fase

- **D-26.1 · Nuevo es una calidad más (opción B del análisis, elegida por Elias el 4-dic-2026).**
  `new` va arriba de `good`: Nuevo → Bueno → Con detalle → Reparable → Merma → Para piezas. "Bueno"
  se lee como usado que funciona ("Usado, listo para vender"). Se descartó un campo en el producto:
  el código de barras es de un solo producto (D-3.3) y quien tiene la misma pieza nueva y usada
  necesitaría dos. No hay migración: los ids de stock y los precios de antes siguen igual.
- **D-26.2 · Precio.** Nuevo lleva su propio precio en Existencias
  (`locationPrices/{loc}__{prod}__new`, `firestore.rules` lo acepta). Sin él, la cadena de siempre:
  el de lo bueno → el directo (principal) → el público. Quien sólo vende nuevo pone el público en el
  catálogo y listo. El precio público tachado de la tienda sale también en lo nuevo.
- **D-26.3 · Con qué entra lo recibido.** Ajuste de la bodega `settings.receiveCondition`
  (`good` por omisión, o `new`) en Ajustes → Marca, tarjeta "Lo que recibes entra como". Lo
  guarda `POST /api/workspace/receive-condition` (dueño o admin de la principal, como la marca).
  Sólo es el valor que se propone al clasificar, en la entrada directa, al cotizar y al pedir
  surtido desde Inicio; cada pieza se cambia ahí mismo.
- **D-26.4 · Tienda.** Nuevo siempre se ofrece (no aparece en "Qué calidades ofrece"): se apaga por
  producto en Existencias como cualquier artículo. En la tarjeta dice "Nuevo"; lo bueno sigue
  diciendo "Buen estado". Se cambió lo del análisis ("la calidad de la casa no se etiqueta") por
  esto, que no depende del ajuste y no lee nada de más al pintar la tienda.
  `LISTINGS_VERSION` 3: cada vitrina se rehace sola la primera vez que se abre.
- **D-26.5 · Reparación.** Lo que vuelve de reparación no puede volver como Nuevo
  (`REPAIR_RETURN_CONDITIONS`). Reclasificar a Nuevo sí se puede: corrige un error al clasificar.
- **D-26.6 · Catálogo para Meta y Google (corrige D-23.5).** Sólo Nuevo sale como `new`; Bueno y lo
  demás, `used`. El título de lo nuevo lleva "· Nuevo".
- **D-26.7 · Lo vendible.** Nuevo cuenta como vendible en las alertas de existencia baja (1.8) y en
  Inicio. El mínimo se edita en el renglón nuevo del producto si lo hay; si no, en el bueno.
- **D-26.8 · Sin Reacondicionado por ahora.** Google lo acepta (`refurbished`); se agrega igual
  cuando alguien lo pida.

## Fuera de alcance

- Reacondicionado (D-26.8).
- Reclasificar en lote lo que ya se cargó como Bueno: no hay datos que migrar.

## Tareas atómicas

### 1. Datos, reglas y servidor

- [x] `CONDITIONS`, `RECEIVE_CONDITIONS`, etiqueta y pista de Nuevo; pista de Bueno "Usado, listo
      para vender"; `REPAIR_RETURN_CONDITIONS` en la ruta de regreso de reparación.
- [x] Listas copiadas: tienda (`STOREFRONT_CONDITIONS`), ticket, pedido de pago, solicitudes de
      punto, vendibles de las alertas.
- [x] `firestore.rules`: `locationPrices` acepta `new` (+ prueba en `tests/firestore-rules`).
- [x] `POST /api/workspace/receive-condition` (+ `tests/server-routes/receive-condition.test.ts`).
- [x] Vitrina: Nuevo siempre ofrecido, público tachado, `LISTINGS_VERSION` 3.
- [x] Feed: `feedCondition` sólo `new` → `new`.
- [x] Enlace de las campañas sin calidad (abre el primer artículo del producto).

### 2. Entidades y features (FSD)

- [x] `receiveDefaultFrom` y `useReceiveDefault` en `entities/inventory`.
- [x] Clasificar ("Todo nuevo" o "Todo bueno" según la bodega), entrada directa, cotización y
      "Pedir surtido" proponen la calidad de la bodega.
- [x] `ReceiveDefaultCard` en Ajustes → Marca.

### 3. UI

- [x] Color de Nuevo (azul, de estado) en `ConditionBadge`; nota del PDF de cotización.
- [x] Botones de condición en 3 columnas (son 6).
- [x] Guía: clasificar, Existencias y mínimo.

### 4. Pruebas

- [x] Unitarias: escalera y ajuste (`inventory/model/schema.test.ts`), tienda
      (`storefront/model/schema.test.ts`), feed (`feed.test.ts`).
- [x] `tests/server-routes/receive-condition.test.ts`; vitrina y feed con la versión 3.
- [x] `npm run test:rules` (precio de Nuevo).

### 5. Cierre

- [x] `seed:presentacion`: piezas nuevas en el lote surtido de accesorios.
- [x] `ARCHITECTURE.md`, `CLAUDE.md`, `docs/PRUEBAS-MANUALES.md` y `docs/NOVEDADES.md`.
- [x] Commit semántico en `develop`. Sin bump, sin deploy.
- [ ] Queda abierto y es del titular: `firebase deploy --only firestore:rules` al liberar (precio
      de Nuevo) y las pruebas manuales.
