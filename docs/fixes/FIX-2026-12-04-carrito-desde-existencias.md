# FIX 2026-12-04 · Armar la venta rápida desde Existencias e Inventario

## Reporte

> Sería buenísimo que desde aquí puedas ir a ver el detalle del producto como los precios. Y que
> así como tienes asignación de sucursal, que desde aquí puedas añadir al carrito de venta rápida
> como para que sirva de ir sumando cuánto lleva, y tal vez ahí al agregar al carrito que te permita
> elegir qué precio quieres dar: si el público, preferente o mayoreo. — Charly (vía Elias), sobre
> Inventario → pestaña Existencias. Elias: "también en el menú propio de Existencias de cada punto".

## Análisis

- El carrito de la venta rápida vivía como estado local del cajón (`QuickSaleDialog`): sólo se
  llenaba escaneando o buscando ahí dentro. No había forma de mandarle algo desde otra pantalla.
- Inventario → Existencias enseñaba piezas, ubicación y calidad; el detalle del producto (tocar el
  nombre) no se notaba en el teléfono y no traía precios. Existencias de cada ubicación trae público
  y "Tu precio", pero no preferente ni mayoreo (que sólo existen en la principal, D-27.5).
- La Fase 27 sugiere el precio sola (preferente por cliente, mayoreo desde N, gana el más bajo) y
  respeta lo escrito a mano, pero no había forma de **escoger** uno de los tres.

## Corrección

- [x] `features/sales/model/quick-cart-store.ts`: el carrito (líneas + cliente + abierto) sale a un
      store de Zustand, por cuenta + bodega + ubicación (al cambiar cualquiera empieza de cero:
      ubicaciones independientes). Se guarda en `localStorage` 12 horas para que no se pierda si el
      teléfono recarga la app; no es cola offline (D-4): cobrar pide conexión y el servidor revisa.
- [x] `SellContext.priceOptions`: precios a escoger por producto y calidad. Todas las ubicaciones:
      "Tu precio" (Existencias) y Público. La principal, en Nuevo y Bueno: Preferente y Mayoreo
      (con su "desde N").
- [x] `CartLine.choice` + `choosePrice`/`lineChoice`/`addToCart`/`wholesaleShort` (puros, con
      pruebas): un precio escogido no se vuelve a sugerir; "Sugerido" regresa al automático;
      escribir otro precio lo vuelve "a mano". Mayoreo con menos piezas avisa y no bloquea.
- [x] `AddToCartDialog`: producto, calidad, cuántas quedan, "¿A qué precio?" (Sugerido + opciones),
      piezas o series, subtotal y ganancia por pieza (si quien vende ve el costo). Al agregar, aviso
      "Llevas N pza · $total" con "Ver carrito".
- [x] Botón **Al carrito** en Existencias (cada ubicación, también la principal) y en Inventario →
      Existencias, sólo en lo de la ubicación activa y fuera de reparación, sólo para quien vende ahí
      con Ventas abierto (`useCanQuickSell`, mismo criterio que el botón flotante).
- [x] Inventario: botón **Detalle** a la vista en cada renglón (reemplaza "Series"); el detalle trae
      **Precios** (público, preferente, mayoreo con su "desde N", costo promedio para el admin) y
      "Al carrito" en lo de la ubicación activa.
- [x] Carrito: selector **Precio** en cada renglón (Sugerido, Tu precio, Público, Preferente,
      Mayoreo), también para lo escaneado y en la venta normal. "Vaciar carrito" con confirmación.
- [x] Botón flotante: burbuja con las piezas que lleva (teléfono) y "Venta rápida · N · $total"
      (computadora).

Sin cambios de reglas, índices ni rutas: el servidor ya valida existencias y precios al cobrar.

## Segunda parte (1.9.6): varios a la vez

> ¿Es posible que así como seleccionamos varios para asignarlos también podamos seleccionar varios
> para agregarlos al carrito? Y ver si en forma de UX es posible hacerlo más bonito. — Elias

- [x] `addManyToCart` (puro, con prueba): una pieza de cada renglón marcado (la primera serie libre
      si va por unidad) con su precio sugerido; salta y nombra lo que ya no tiene piezas libres.
      `useBulkAddToCart` lee lo de vender sólo mientras hay algo marcado.
- [x] `shared/ui/selection-bar`: barra flotante abajo, a la mano del pulgar (como la galería del
      teléfono), con resorte al entrar y salir, encima del botón de venta rápida y de la barra
      inferior. En pantallas anchas, un solo renglón.
- [x] Inventario: la barra fija de arriba se cambia por un aviso ("marca las casillas para asignar
      o mandar varios al carrito") y la barra de abajo con **Al carrito N** y **Asignar N** (cada
      uno dice cuántos aplican y por qué no los demás).
- [x] Existencias: ya tenía casillas para quien pone precios (En línea en lote); su barra de arriba
      pasa a la misma barra de abajo con **Al carrito**, **En línea** y **Ocultar**. No hizo falta un
      modo "Seleccionar": las casillas ya estaban a la vista.
- [x] Inventario en la computadora: "Detalle" sólo en el teléfono (el nombre con su ícono ⓘ abre
      el detalle), para que quepan Al carrito, Reclasificar, Reparar y Baja.

## Tercera parte (1.9.7): la barra hasta abajo

> Se pone arriba del de venta rápida, se ve mal acomodado y roba espacio; mejor que aparezca
> debajo y el de venta rápida arriba. — Elias (captura en Android)

- [x] La barra de lo marcado baja a la altura del botón de venta rápida (arriba de la barra
      inferior en el teléfono, `bottom-6` en la computadora) y el botón sube encima de ella con
      resorte. `shared/lib/floating-lift`: la barra publica su alto (ResizeObserver, +12 px) y
      `QuickSaleButton` lo usa como `y`; al quitar lo marcado regresa a su lugar.
