# Fase 23 · Tu catálogo en Facebook, Instagram, WhatsApp y Google

> Estado: hecha en `develop` (3-dic-2026); falta conectarlo con Charly · Depende de: Fases 12 (tienda) y 14 (dominio propio) · Rama:
> `develop` · Análisis: `/mnt/project-files/hoja-de-ruta/HOJA-DE-RUTA-IDEAS.md` §4 · Sale en la 1.9.0
> (Fases 20 a 25 juntas)

## Por qué

Hoy, para que un producto salga en Facebook, Instagram, el catálogo de WhatsApp o Google, hay que
capturarlo otra vez en cada lado y cambiar el precio a mano en todos. Meta y Google saben leer un
**archivo de catálogo** desde una dirección cada cierto tiempo. Si Runa publica ese archivo con lo
que la tienda ya enseña, un cambio de precio o algo que se acaba en Runa se ve solo en todos lados.

## Decisiones de la fase

- **D-23.1 · Sólo con dominio propio (D-R8).** Meta y Google piden verificar que la tienda es de
  quien sube el catálogo, y eso se hace por dominio. El archivo sólo se sirve en el dominio propio
  de la bodega; en el dominio de la plataforma da 404 con la explicación. Charly ya puede usarlo;
  Héctor, cuando tenga el suyo.
- **D-23.2 · Un archivo por tienda, el mismo para todos.** `https://{dominio}/catalogo.xml` (tienda
  principal) y `https://{dominio}/p/{punto}/catalogo.xml` (tienda de un punto). Formato RSS 2.0
  con los campos `g:` de Google: lo aceptan tanto Commerce Manager de Meta (feed programado) como
  Merchant Center de Google, así que no hay dos formatos que mantener.
- **D-23.3 · Qué sale.** Lo mismo que la tienda abierta (D-12.6, con la vitrina al día antes de
  leer): un renglón por producto y calidad con existencia y **precio**. Lo que dice "Pregunta" (sin
  precio) y lo que no tiene foto no sale, porque Meta y Google lo rechazan; la tarjeta dice cuántos
  quedan fuera y por qué. Tienda cerrada = archivo sin productos (se quitan de las plataformas).
  Tiendas apagadas por bandera = 404.
- **D-23.4 · Campos.** `g:id` = `{producto}-{calidad}`; título con la calidad si no es "buen
  estado"; descripción armada con nombre, marca, modelo, categoría y calidad (las notas internas
  del producto nunca salen); `g:link` = la tienda abierta en ese producto; `g:image_link` = la
  primera foto; `g:availability` = `in stock`; `g:price` en MXN con IVA incluido y, si el público
  es mayor, `g:price` = público y `g:sale_price` = el de la tienda (lo mismo que se enseña tachado);
  `g:brand` = la marca o, sin marca, el nombre del negocio; `g:gtin` = el primer código de barras
  que sea GTIN válido (8, 12, 13 o 14 dígitos con dígito verificador, sin los de uso interno 02x y
  2xx); `g:mpn` = el modelo; sin GTIN ni marca propia, `g:identifier_exists` = `no`;
  `g:product_type` = la categoría.
- **D-23.5 · Calidad.** "Buen estado" sale como `new`; con detalle, para reparar, merma y para
  piezas salen como `used`. Si una bodega vende usado en buen estado, se cambia después (no hay
  dato hoy para distinguirlo).
- **D-23.6 · El enlace abre el producto.** Google pide que la página enseñe el producto con su
  precio. La tienda acepta `?producto={producto}__{calidad}`: abre la ficha (foto, calidad, precio y
  "Agregar"). La misma ficha sale al tocar la foto en la tienda.
- **D-23.7 · Caché.** El archivo se arma al pedirlo y se guarda 15 minutos en caché pública (Meta
  lo lee cada hora o cada día). No es dato privado: es lo mismo que la tienda pública.
- **D-23.8 · Dónde se ve.** Ajustes → Tienda, tarjeta "Tu catálogo en otras plataformas": la
  dirección para copiar, "Revisar qué sale" (`POST /api/storefront/feed`, admin y ventas de la
  ubicación, como la tienda) y los pasos para Meta (Commerce Manager → feed programado), WhatsApp
  Business (Herramientas → Catálogo → conectar un catálogo de Meta) y Google (Merchant Center →
  fuente de datos por URL). Sin dominio propio, el aviso de que hace falta.

## Notas de implementación

- Modelo puro: `entities/storefront/model/feed.ts` (`isValidGtin`, `feedItem`, `feedSummary`,
  `catalogFeedXml`, `productUrl`/`parseProductParam`).
- Servidor: `loadFeedProducts` y `storefrontFeedSummary` en `entities/storefront/server.ts`;
  `app/[slug]/_store/catalog-feed.ts` arma la respuesta (revisa que el host sea el dominio de esa
  bodega con `resolveDomainTarget`).
- Ruteo: `rewriteForDomain` deja pasar `/catalogo.xml` y `/p/{punto}/catalogo.xml` a la bodega
  (los demás archivos siguen sin reescribirse).
- Tienda: `StorefrontView` abre la ficha con `?producto=` y la quita de la URL al cerrar.
- Sin reglas nuevas: el archivo sale de `publicListings` y `products` con el Admin SDK.

## Fuera de alcance

- API de catálogo con llaves para programadores: cuando alguien la pida (la de Forge se copia).
- Pago dentro de Facebook o Instagram: no existe en México; el botón lleva a la tienda de Runa.
- Variantes, tallas o colores: Runa no los tiene.

## Tareas atómicas

### 23.1 · Archivo

- [x] Modelo puro del feed (`entities/storefront/model/feed.ts`): GTIN, calidad, precio, XML, con
      pruebas.
- [x] Rutas `[slug]/catalogo.xml` y `[slug]/p/[branchSlug]/catalogo.xml` (sólo en el dominio
      propio), reescritura en el dominio y pruebas.

### 23.2 · Tienda y ajustes

- [x] `?producto=` abre la ficha del producto en la tienda.
- [x] Tarjeta "Tu catálogo en otras plataformas" en Ajustes → Tienda.

### 23.3 · Cierre

- [x] Guía, `ARCHITECTURE.md`, `docs/PRUEBAS-MANUALES.md`, `docs/NOVEDADES.md`.
- [ ] Conectar el catálogo de Charly en Meta y Google (Elias con Charly).
- [ ] Release (Elias).
