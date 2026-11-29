# Fase 3 · Catálogo: proveedores, productos, clientes

> Estado: abierta · Depende de: Fase 2 · Plan: §4.2, §4.4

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

- [ ] `suppliers/{id}`: name, type (`vendor | repair`), contact, notes, archivedAt.
- [ ] `products/{id}`: name, brand, model, category, barcodes[], supplierId, images[],
      publicPriceCents, serialized, notes, archivedAt.
- [ ] `productPricing/{id}`: directPriceCents, avgCostCents (este último solo servidor).
- [ ] `customers/{id}` (de Runa, sin campos fiscales): name, phone, email?, notes, locationId de alta.
- [ ] Reglas: `products`/`suppliers` lectura a miembros activos; escritura admin/ops de `main`.
      `productPricing` lectura/escritura admin/ventas de `main`; `avgCostCents` protegido.
      `customers` por ubicación.
- [ ] `storage.rules`: `workspaces/{wid}/products/{pid}/*`.
- [ ] `test:rules`: un vendedor de punto lee `products` y no lee `productPricing`.

### 2. Servidor

- [ ] `POST /api/catalog/barcodes` (asignar/liberar código con unicidad transaccional).
- [ ] `GET /api/catalog/lookup?code=` → producto por código (lo usará el escáner).

### 3. Entidades y features

- [ ] `entities/{supplier,product,product-pricing,customer}`.
- [ ] `features/products`: alta/edición, ficha de solo lectura (patrón Fase 74/77), duplicar
      (sin heredar códigos), archivar.
- [ ] `features/suppliers`, `features/customers`.
- [ ] `shared/lib/image-compress.ts` (canvas, sin dependencias).

### 4. UI

- [ ] Tablas con búsqueda y filtros (categoría, proveedor, serializado).
- [ ] Formulario de producto con galería de imágenes y campo de código (acepta pistola).
- [ ] Ficha de producto de solo lectura con precios según rol.

### 5. Cierre

- [ ] build · lint · format · test · test:rules.
- [ ] Commit `feat(fase-3): catálogo de proveedores, productos y clientes`.
