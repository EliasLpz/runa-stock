# Fase 3 · Catálogo: proveedores, productos, clientes

> Estado: cerrada (29-nov-2026) · Depende de: Fase 2 · Plan: §4.2, §4.4

## Por qué

Antes de recibir mercancía hay que poder nombrarla: qué es, de quién viene, cuánto vale en el
mercado y en cuánto se vende directo.

## Decisiones de la fase

- **D-3.1** Precio público en `products` (visible a todos). Precio de venta directa y costo promedio
  en `productPricing/{productId}` (solo `main` con rol admin/ventas). Las reglas no ocultan campos.
- **D-3.2** `products.serialized` (D-1): define si la pieza se rastrea por unidad (serie/IMEI).
- **D-3.3** `barcodes[]`: un producto puede tener varios códigos (EAN de caja, UPC del producto).
  Unicidad por bodega con índice `barcodeIndex/{wid}__{code}` escrito por servidor.
- **D-3.4** Dinero en centavos enteros en `productPricing` (D-7); `publicPrice` también en centavos.
- **D-3.5** Imágenes: hasta 6 por producto, comprimidas en cliente (canvas, máx. 1600 px, WebP/JPEG),
  `storage.rules` con tamaño ≤ 2 MB e `image/*`.
- **D-3.6** Archivar, no borrar (productos y proveedores).

## Tareas atómicas

### 1. Datos y reglas

- [x] `suppliers/{id}`: name, type (`vendor | repair`), contact, notes, archivedAt.
- [x] `products/{id}`: name, brand, model, category, barcodes[], supplierId, images[],
      publicPriceCents, serialized, notes, archivedAt.
- [x] `productPricing/{id}`: directPriceCents, avgCostCents (este último solo servidor).
- [x] `customers/{id}` (de Runa, sin campos fiscales): name, phone, email?, notes, locationId de alta.
- [x] Reglas: `products`/`suppliers` lectura a miembros activos; escritura admin/ops de `main`.
      `productPricing` lectura/escritura admin/ventas de `main`; `avgCostCents` protegido.
      `customers` por ubicación.
- [x] `storage.rules`: `workspaces/{wid}/products/{pid}/*`.
- [x] `test:rules`: un vendedor de punto lee `products` y no lee `productPricing`.

### 2. Servidor

- [x] `POST /api/catalog/barcodes` (asignar/liberar código con unicidad transaccional).
- [x] `GET /api/catalog/lookup?code=` → producto por código (lo usará el escáner).

### 3. Entidades y features

- [x] `entities/{supplier,product,product-pricing,customer}`.
- [x] `features/products`: alta/edición, ficha de solo lectura (patrón Fase 74/77), duplicar
      (sin heredar códigos), archivar.
- [x] `features/suppliers`, `features/customers`.
- [x] `shared/lib/image-compress.ts` (canvas, sin dependencias).

### 4. UI

- [x] Tablas con búsqueda y filtros (categoría, proveedor, serializado).
- [x] Formulario de producto con galería de imágenes y campo de código (acepta pistola).
- [x] Ficha de producto de solo lectura con precios según rol.

### 5. Cierre

- [x] build · lint · format · test · test:rules.
- [x] Commit `feat(fase-3): catálogo de proveedores, productos y clientes`.

## Notas de ejecución (29-nov-2026)

Decisiones menores tomadas al implementar (reversibles; avisar si alguna no va):

- **D-3.7 · Costo aparte del precio directo.** `avgCostCents` no vive en `productPricing` sino en
  `productCosts/{productId}` (lectura sólo admin de la principal, escritura sólo servidor). Motivo:
  la fase abre `productPricing` a ventas de la principal y la matriz §9.2 dice "ventas ve el
  inventario sin costos"; como las reglas no ocultan campos, el costo necesita su propio documento.
- **D-3.8 · Índice dentro de la bodega.** El índice de códigos es
  `workspaces/{wid}/barcodeIndex/{code}` en vez de `barcodeIndex/{wid}__{code}` en la raíz: mismo
  aislamiento por tenant que el resto de sus datos y queda cerrado por la regla general de
  subcolecciones. Un índice huérfano (el producto ya no trae el código) se reclama al asignar.
- **D-3.9 · Proveedores sólo para la principal.** `suppliers` lo lee quien trabaja en la bodega
  principal (cualquier rol), no los puntos: un punto no necesita saber a quién se le compra.
- **D-3.10 · Duplicar no copia fotos.** Viven en `products/{idOriginal}/` y se borran al quitarlas
  del original; el duplicado nace sin fotos y sin códigos.
- Módulos nuevos en la matriz: `catalog` (principal W/R/W, punto R/R/R), `suppliers` (principal
  W/R/W) y `customers` (sigue a ventas en cada ubicación). Helpers `canSeeDirectPrice` y
  `canSeeCost`.
- Rutas: `/{slug}/catalogo`, `/{slug}/catalogo/{productId}` (ficha), `/{slug}/proveedores`,
  `/{slug}/clientes`. En móvil, con más de cinco módulos la barra inferior agrupa el resto en "Más".
- `POST /api/catalog/barcodes` (`assign | release`, admin u operaciones de la principal, bodega
  activa) y `GET /api/catalog/lookup?workspaceId=&code=` (cualquier ubicación con rol; el precio
  directo sólo viaja a admin/ventas de la principal, el costo nunca). Pruebas en
  `tests/server-routes/catalog.test.ts`.
- El cambio de `serialized` sigue permitido; la Fase 4 debe bloquearlo cuando el producto ya tenga
  stock o unidades (lo sabe el servidor, no las reglas).
- Validado en la nube: build, lint (0 warnings), format, test (109) y test:rules (60, Firestore y
  Storage). La UI no se probó con una sesión real (sin emulador de Auth configurado).
