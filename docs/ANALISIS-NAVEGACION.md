# Análisis · Menús, navegación y texto de ayuda

> 16-dic-2026 · Modo 1 (Arquitecto) · Origen: feedback de Charly ("muchas opciones, mucho texto, no
> sé a dónde ir para cada cosa") · Propuesta ejecutable: `docs/phases/PHASE-28-NAVEGACION-POR-TAREAS.md`
> · Medido sobre `develop` en `ddcd1ec` (1.9.7).

## 1. Resumen

El problema no es que falten ayudas: es que el menú está ordenado por **módulos del sistema** (cómo
lo construimos, fase por fase) y no por **tareas del día** (cómo piensa quien vende o recibe). El
dueño de una bodega ve **18 entradas en 6 secciones**, más 6 pestañas en Ajustes y 8 en Reportes.
Para "ver lo que tengo" hay tres pantallas distintas (Catálogo, Inventario y Existencias), para
"recibir mercancía" hay dos puertas en dos secciones (Órdenes de compra y "Entrada de inventario"
dentro de Inventario) y para "contactos" hay tres (Directorio, Clientes y Proveedores). En el
teléfono las cuatro pestañas de abajo salen del orden de la lista, no de lo que más se usa: el
vendedor de un punto tiene **Existencias escondida en "Más"**.

Además hay unos **240 textos de ayuda de 40 caracteres o más** (~23,000 caracteres, ~3,500
palabras) pintados siempre en pantalla. Nueve pantallas abren con un párrafo de más de 110
caracteres bajo el título; el más largo, 334.

**Recomendación:** una Fase 28 corta, sin dependencias nuevas, sin cambios de reglas ni de datos,
que (1) reagrupe el menú por tareas con etiquetas cortas y deje lo de configuración plegado,
(2) convierta Inicio en "¿Qué quieres hacer?" con accesos directos por rol, (3) escoja las pestañas
del teléfono por tarea y rol, (4) agregue un buscador "Ir a…" con sinónimos, (5) recorte los
subtítulos a una línea y mande la explicación al botón de ayuda, y (6) junte Inventario y
Existencias en una sola entrada en la principal.

**Para hoy mismo, sin código:** preguntarle a Charly qué módulos no usa (p. ej. Cotizaciones,
Solicitudes, Cuentas) y apagarlos desde Super admin (banderas por bodega, Fase 15, o módulos por
cuenta, Fase 19). Cada módulo apagado desaparece del menú, de Inicio y de las rutas.

## 2. Mapa actual del menú

Fuente: `src/widgets/app-layout/nav-items.ts` (orden y secciones), `useNavItems.ts` (filtro) y la
matriz `MODULE_PERMISSIONS` de `src/entities/team`. Con todas las banderas en su valor por omisión
(todo encendido salvo Mercado Pago).

| Sección      | Entrada                                                            | Módulo                    | Principal: admin / ventas / operaciones | Punto: admin / ventas / operaciones |
| ------------ | ------------------------------------------------------------------ | ------------------------- | --------------------------------------- | ----------------------------------- |
| (sin título) | Inicio                                                             | dashboard                 | ✓ / ✓ / ✓                               | ✓ / ✓ / ✓                           |
| Ventas       | Ventas                                                             | sales                     | ✓ / ✓ / ·                               | ✓ / ✓ / ·                           |
|              | Cotizaciones                                                       | quotations                | ✓ / ✓ / ·                               | ✓ / ✓ / ·                           |
|              | Tickets                                                            | tickets                   | ✓ / ✓ / ✓                               | ✓ / ✓ / ✓                           |
| Mercancía    | Catálogo                                                           | catalog (sólo principal)  | ✓ / ✓ / ✓                               | · / · / ·                           |
|              | Órdenes de compra                                                  | purchaseOrders            | ✓ / · / ✓                               | · / · / ·                           |
|              | Inventario                                                         | inventoryGlobal           | ✓ / ✓ / ✓                               | · / · / ·                           |
|              | Asignaciones                                                       | assignments               | ✓ / ✓ / ✓                               | · / · / ·                           |
|              | Existencias                                                        | locationInventory         | ✓ / ✓ / ✓                               | ✓ / ✓ / ✓                           |
|              | Solicitudes                                                        | requests                  | ✓ / ✓ / ✓                               | ✓ / ✓ / ✓                           |
| Dinero       | Cuentas                                                            | ledger                    | ✓ / ✓ / ·                               | ✓ / · / ·                           |
|              | Reportes                                                           | reports                   | ✓ / ✓ / ·                               | ✓ / · / ·                           |
| Contactos    | Directorio                                                         | branches (sólo principal) | ✓ / · / ·                               | · / · / ·                           |
|              | Clientes                                                           | customers                 | ✓ / ✓ / ·                               | ✓ / ✓ / ·                           |
|              | Proveedores                                                        | suppliers                 | ✓ / ✓ / ✓                               | · / · / ·                           |
| Organización | Puntos                                                             | branches                  | ✓ / · / ·                               | · / · / ·                           |
|              | Equipo                                                             | team                      | ✓ / · / ·                               | ✓ / · / ·                           |
| Ajustes      | Ajustes (6 pestañas: Tienda, Cobro, Entrega, Marca, PDF, Mensajes) | settings / storefront     | ✓ / ✓ (sólo Tienda) / ·                 | ✓ / ✓ (sólo Tienda) / ·             |
| Plataforma   | Super admin                                                        | (sólo Elias)              |                                         |                                     |

**Entradas por rol hoy:**

| Rol                     | Entradas | Secciones con título | Pestañas del teléfono (las 4 primeras de la lista) |
| ----------------------- | -------: | -------------------: | -------------------------------------------------- |
| Dueño / admin principal |       18 |                    6 | Inicio · Ventas · Cotizaciones · Tickets · Más     |
| Ventas en la principal  |       14 |                    5 | Inicio · Ventas · Cotizaciones · Tickets · Más     |
| Operaciones principal   |        9 |                    3 | Inicio · Tickets · Catálogo · Órdenes · Más        |
| Admin de punto          |       11 |                    6 | Inicio · Ventas · Cotizaciones · Tickets · Más     |
| Ventas en un punto      |        8 |                    4 | Inicio · Ventas · Cotizaciones · Tickets · Más     |
| Operaciones en un punto |        4 |                    2 | Inicio · Tickets · Existencias · Solicitudes       |

Niveles: la lista es plana (1 nivel con rótulos), pero debajo hay un segundo nivel de pestañas que
no se ve desde el menú: Ajustes (hasta 6), Reportes (hasta 8), Inventario (2), Existencias (2) y
una ruta sin entrada (`/reparaciones`, se llega desde Inventario).

**Pantalla de inicio del dueño, en computadora:** 18 entradas + 6 rótulos de sección + 5 controles
del topbar (ayuda, campana, tema, ubicación, bodega) + el botón de venta rápida ≈ **30 cosas que se
pueden tocar** antes de leer la página. En el teléfono son 11 a la vista, pero "Más" abre una hoja
con las 18 otra vez (repite las cuatro pestañas).

## 3. Hallazgos

### 3.1 Rutas que hacen casi lo mismo

| Tarea que piensa Charly | Pantallas que hoy la resuelven                                                                        | Problema                                                                                                                                                                        |
| ----------------------- | ----------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| "¿Qué tengo?"           | Catálogo · Inventario · Existencias (en la principal, las tres)                                       | Tres nombres para lo mismo a sus ojos. Inventario = todas las ubicaciones, piezas y estado; Existencias = la principal por calidad, precio y tienda; Catálogo = el diccionario. |
| "Me llegó mercancía"    | Órdenes de compra → Recibir · Inventario → "Entrada de inventario" · Catálogo → ficha → entrada       | Dos puertas en dos secciones; la de sin orden vive en "Inventario", no en "Compras".                                                                                            |
| "Mandar a un punto"     | Asignaciones → "Asignar desde el inventario" → Inventario · Existencias/Inventario → marcar → Asignar | Asignaciones manda a otra pantalla para empezar.                                                                                                                                |
| "¿Con quién trato?"     | Directorio · Clientes · Proveedores                                                                   | Directorio ya es la suma de los otros dos (`entities/person`).                                                                                                                  |
| "Mis puntos"            | Puntos · Directorio (encargados) · Cuentas                                                            | Puntos y Directorio dependen del mismo módulo (`branches`).                                                                                                                     |
| "Configurar"            | Ajustes (6 pestañas) · Puntos · Equipo · Marca dentro de Ajustes                                      | Lo que se toca una vez al mes está al mismo nivel que vender.                                                                                                                   |

### 3.2 Etiquetas que no dicen la tarea

- **Tickets**: para Charly no es obvio que son los pedidos de su tienda en línea.
- **Solicitudes**: son los pedidos de surtido de los puntos; Inicio ya los llama "Pedir surtido".
- **Asignaciones**: es "mandar mercancía a un punto".
- **Cuentas**: es "quién me debe" (así se titula la pantalla) o, en un punto, "mi saldo".
- **Órdenes de compra**: largo; "Compras" basta.
- **Catálogo**: en la vida real es "Productos".

### 3.3 Exceso de texto

Medido con un script sobre `src/` (sin landing, legales ni guía pública): párrafos y descripciones
en `text-muted-foreground` o `*Description` de 40 caracteres o más.

- **~240 textos, ~23,000 caracteres.** Los módulos con más: pagos en línea (1,700), tienda
  (1,580), inventario (1,480), reportes (1,320), marca (1,150), compras (1,130).
- **Subtítulos bajo el título de la pantalla** (lo primero que se lee):

  | Pantalla                   | Caracteres |
  | -------------------------- | ---------: |
  | Recibir (Contar y revisar) |        334 |
  | Contacto del punto en PDF  |        333 |
  | Cobro                      |        253 |
  | Documentos PDF             |        233 |
  | Mensajes                   |        198 |
  | Directorio                 |        155 |
  | Catálogo                   |        127 |
  | Órdenes de compra          |        123 |
  | Marca                      |        116 |

- **Formularios más cargados:** `StorefrontSettingsForm`, `FulfillmentForm`, `ProductFormDialog`
  (8 textos), `InventoryEntryDialog`, `PaymentDetailsForm`, `DebtorsPanel`, `CatalogFeedCard`,
  `SettlementsCard`.
- El botón de ayuda de cada pantalla (`ModuleHelpButton`, con pasos y captura) ya existe, pero es un
  ícono "?" sin texto en el topbar: casi nadie lo descubre, así que todo se terminó escribiendo en la
  pantalla.

### 3.4 Teléfono

- Las 4 pestañas son las 4 primeras de `NAV_ITEMS`, no las más usadas por el rol.
- "Más" repite las pestañas y enseña las 18 entradas con sus 6 rótulos.
- El topbar del teléfono lleva 5 íconos (ayuda, campana, tema, ubicación, salir) más el logo y la
  bodega; "tema" y "salir" se usan casi nunca.
- El botón flotante de venta rápida está bien resuelto (1 toque, sube sobre la barra de lo
  marcado). No se toca ni se le pone nada encima.

### 3.5 Inicio

Inicio es un tablero (ventas de hoy y del mes, ganancia, lo que se acaba, por recibir, lo que te
deben, por atender). Responde "¿cómo voy?", pero no "¿qué hago ahora?": no tiene ni un botón de
acción salvo "Pedir surtido" en un punto.

## 4. Lo que cuestan hoy las tareas frecuentes

Toques desde cualquier pantalla hasta el lugar donde se empieza a capturar. Dueño en la principal.
"Tel." = teléfono, "PC" = computadora.

| Tarea                               | Hoy (Tel. / PC) | Camino de hoy                                               |    Con la Fase 28 (Tel. / PC)     |
| ----------------------------------- | :-------------: | ----------------------------------------------------------- | :-------------------------------: |
| Venta rápida                        |      1 / 1      | Botón flotante                                              |        1 / 1 (sin cambio)         |
| Venta normal                        |      2 / 2      | Ventas → "Venta normal"                                     |      2 / 2 · 1 desde Inicio       |
| Cotizar                             |      2 / 2      | Cotizaciones → "Nueva cotización"                           |      2 / 2 · 1 desde Inicio       |
| Recibir una orden de compra         |      3 / 2      | Más → Órdenes de compra → Recibir                           |      2 / 2 (pestaña Compras)      |
| Entrada sin orden                   |      3 / 2      | Más → Inventario → "Entrada de inventario"                  |      2 / 2 · 1 desde Inicio       |
| Ver existencias (dueño)             |      2 / 1      | Más → Existencias o Inventario (¿cuál?)                     |      1 / 1, una sola entrada      |
| Ver existencias (vendedor de punto) |      2 / 1      | Más → Existencias                                           |          1 / 1 (pestaña)          |
| Registrar pago de un punto          |      3 / 2      | Más → Cuentas → "Registrar pago"                            |      2 / 2 · 1 desde Inicio       |
| Mandar mercancía a un punto         |     4+ / 3+     | Más → Asignaciones → "Asignar desde el inventario" → marcar |   2 / 2 (Existencias → marcar)    |
| Dar de alta un producto             |      3 / 2      | Más → Catálogo → "Nuevo producto"                           | 3 / 2 · 1 desde Inicio o buscador |
| Atender pedido de la tienda         |      1 / 1      | Tickets (con número)                                        |              1–2 / 1              |
| Pedir surtido (punto, sin alerta)   |      3 / 2      | Más → Solicitudes → "Nueva solicitud"                       |      2 / 2 · 1 desde Inicio       |

El buscador "Ir a…" deja cualquiera de estas en 2 toques (lupa → escribir "recibir").

## 5. Propuesta

### 5.1 Menú por tareas (dueño / admin de la principal)

Hoy 18 entradas en 6 secciones → **12 a la vista en 3 secciones + Configuración plegada (5)**.

```
Inicio
VENDER
  Ventas                (historial + "Venta normal")
  Cotizaciones
  Pedidos en línea      (antes Tickets)
MERCANCÍA
  Existencias           (Inventario + Existencias en una entrada, §5.6)
  Productos             (antes Catálogo)
  Compras               (antes Órdenes de compra; "Entrada sin orden" también aquí)
  Envíos a puntos       (antes Asignaciones)
  Surtido de puntos     (antes Solicitudes)
DINERO
  Clientes
  Cobranza              (antes Cuentas; en un punto: "Mi saldo")
  Reportes
▸ CONFIGURACIÓN         (plegada; recuerda si la abriste)
  Puntos · Equipo · Directorio · Proveedores · Ajustes
```

Por rol, con la misma decisión de hoy (`useModuleAccess`: bandera → bodega → cuenta → rol):

| Rol                     | Hoy | Propuesta (a la vista + plegadas) |
| ----------------------- | --: | --------------------------------- |
| Dueño / admin principal |  18 | 12 + 5                            |
| Ventas en la principal  |  14 | 11 + 2 (Proveedores, Ajustes)     |
| Operaciones principal   |   9 | 7 + 1 (Proveedores)               |
| Admin de punto          |  11 | 9 + 2 (Equipo, Ajustes)           |
| Ventas en un punto      |   8 | 7 + 1 (Ajustes)                   |
| Operaciones en un punto |   4 | 4                                 |

Las rutas no cambian (`/tickets`, `/asignaciones`, `/cuentas` siguen igual): sólo etiqueta,
sección, ícono y orden. Los enlaces guardados, las notificaciones y la guía siguen sirviendo.

### 5.2 Inicio: "¿Qué quieres hacer?"

Arriba del tablero, una fila de botones grandes (2 columnas en el teléfono, 4 en la PC), sólo los
que el rol puede hacer en la ubicación activa:

- **Vender** (abre la venta rápida, la misma que el botón flotante) · **Cotizar** ·
  **Recibir mercancía** (elige orden pendiente o "sin orden") · **Ver existencias** ·
  **Mandar a un punto** · **Registrar pago** · **Nuevo producto** · **Pedir surtido** (punto).
- Máximo 6 por rol; el orden lo fija una tabla por rol, no el usuario (sin configurar nada).
- Van dentro de la página, nunca flotando: el botón de venta rápida sigue solo abajo a la derecha.
- El tablero de hoy queda debajo, sin cambios.

### 5.3 Teléfono: pestañas por tarea

Las 4 pestañas salen de una lista de prioridad, tomando las primeras que el rol vea:
`inicio → ventas → existencias → compras → cotizaciones → tickets → solicitudes`.

| Rol                     | Pestañas                                           |
| ----------------------- | -------------------------------------------------- |
| Dueño / admin principal | Inicio · Ventas · Existencias · Compras · Más      |
| Ventas y admin de punto | Inicio · Ventas · Existencias · Cotizaciones · Más |
| Operaciones principal   | Inicio · Existencias · Compras · Pedidos · Más     |
| Operaciones en un punto | Inicio · Existencias · Pedidos · Surtido           |

"Más" enseña sólo lo que no está en las pestañas, con las mismas secciones y Configuración plegada
al final. El punto rojo de pendientes sigue subiendo a "Más" si el pendiente está adentro. Todo
respeta `env(safe-area-inset-*)` como hoy.

### 5.4 Buscador "Ir a…"

Lupa en el topbar (teléfono y PC) y atajo **Ctrl/⌘ + K**. Abre el diálogo responsivo que ya existe
(cajón en el teléfono). Lista **acciones** ("Vender", "Nueva cotización", "Recibir mercancía",
"Entrada sin orden", "Nuevo producto", "Mandar a un punto", "Registrar pago", "Pedir surtido") y
**pantallas**, filtradas por `useModuleAccess`, con sinónimos para que Charly encuentre con sus
palabras: stock/inventario/almacén → Existencias; ticket/pedido/tienda → Pedidos en línea;
abono/pago/deuda/me deben → Cobranza; compra/proveedor/llegó → Compras; artículo/código → Productos.

- Sin dependencias: `Dialog` + `Input` + `matchesSearch` (ya ignora acentos).
- Las acciones abren la pantalla con su diálogo ya abierto vía `?accion=…` (cada panel lee el
  parámetro una vez y lo quita). Con `cacheComponents`, quien lea `useSearchParams` va en
  `<Suspense>`.
- Fuera de esta fase: buscar productos, clientes o folios desde aquí (fase aparte si gusta).

### 5.5 Menos texto a la vista

- **Regla:** bajo el título, una sola línea de hasta ~90 caracteres que diga para qué es la
  pantalla. Lo demás va a la ayuda de la pantalla (`ModuleHelpButton` + `guide-content.ts`, que ya
  tiene pasos y captura por módulo).
- **"¿Cómo funciona?"**: enlace de texto junto al título (no sólo el ícono del topbar) que abre esa
  misma ayuda.
- **En formularios:** descripciones de más de ~80 caracteres pasan a un ícono "i" junto a la
  etiqueta (`HelpHint`, sobre el `Popover` que ya existe; se abre con toque, no con hover, para que
  sirva en el teléfono).
- **Estados vacíos** conservan su texto: desaparecen en cuanto hay datos y son la mejor ayuda del
  primer día.
- **Avisos** ("avisa y no bloquea": bajo costo, stock negativo) no se tocan.
- Alcance: las 9 pantallas de §3.3 y los 8 formularios más cargados. Opcional: un
  `scripts/check-help-length.mjs` en `npm run lint` que falle con subtítulos de más de 120.
- La página pública de seguimiento de pedido (`TicketTracking`) es para el cliente final: no entra.

### 5.6 Una sola "Existencias" en la principal

En la principal, una entrada **Existencias** con dos pestañas: **Todas las ubicaciones** (lo que
hoy es Inventario: piezas, estado, entrada, reparaciones, asignar) y **Precios y tienda** (lo que
hoy es Existencias de la principal: calidad, precio, en línea). En un punto no cambia nada.
`/inventario` sigue funcionando y abre la primera pestaña. Es la pieza más grande de la fase porque
cada panel trae su encabezado y sus filtros; se hace pasando el encabezado a una prop, sin mover
lógica.

### 5.7 Topbar más limpio

Teléfono y PC: **Buscar · Campana · Ubicación · Cuenta**. "Cuenta" es un menú (`DropdownMenu`, ya
existe) con nombre y rol, Tema, Guía de uso y Cerrar sesión. La ayuda de la pantalla se va junto al
título (§5.5). La ubicación activa queda siempre visible: es la respuesta a "¿dónde estoy?".

### 5.8 Íconos y etiquetas

Una palabra o dos por entrada, ícono de `lucide-react` (ya instalado) que no se repita en el menú:
Ventas `Receipt`, Cotizaciones `FileText`, Pedidos en línea `ShoppingBag`, Existencias
`PackageOpen`, Productos `Package`, Compras `ClipboardList`, Envíos a puntos `Send`, Surtido de
puntos `Inbox`, Clientes `Contact`, Cobranza `Wallet`, Reportes `ChartColumn`, Configuración
`Settings`. Rótulos de sección en mayúsculas pequeñas como hoy, pero sólo 3.

## 6. Recomendación priorizada

| #   | Pieza                                                  | Impacto | Esfuerzo |    Entra en la 28    |
| --- | ------------------------------------------------------ | :-----: | :------: | :------------------: |
| 0   | Apagar desde Super admin lo que Charly no usa          |  Medio  | Ninguno  |   Hoy, sin código    |
| 1   | Menú por tareas + Configuración plegada (§5.1, §5.8)   |  Alto   |    S     |          Sí          |
| 2   | Inicio "¿Qué quieres hacer?" (§5.2)                    |  Alto   |    M     |          Sí          |
| 3   | Pestañas del teléfono por rol (§5.3)                   |  Alto   |    S     |          Sí          |
| 4   | Buscador "Ir a…" con sinónimos (§5.4)                  |  Alto   |    M     |          Sí          |
| 5   | Una sola Existencias en la principal (§5.6)            |  Alto   |   M–L    | Sí (decisión D-28.5) |
| 6   | Menos texto: subtítulos y formularios (§5.5)           |  Medio  |    M     |          Sí          |
| 7   | Topbar con menú de cuenta (§5.7)                       |  Medio  |    S     |          Sí          |
| 8   | Buscar productos/clientes/folios en "Ir a…"            |  Medio  |    L     |   No, fase aparte    |
| 9   | "Primeros pasos" guiados en Inicio para bodegas nuevas |  Medio  |    M     | No, después de enero |

S ≈ medio día, M ≈ un día, L ≈ dos o más. Toda la fase: sin dependencias nuevas, sin reglas, sin
índices, sin variables de entorno, sin migración. Sale con un patch o minor de 1.9.x cuando Elias
lo decida.

## 7. Lo que no se propone (y por qué)

- **"Modo sencillo/avanzado" por usuario:** duplica cada pantalla y obliga a explicar dos modos.
  Los roles y los módulos (Fase 19) ya recortan; la Configuración plegada hace el resto.
- **Menú personalizable (arrastrar, fijar):** más opciones es justo la queja.
- **Recorrido guiado con globos:** necesitaría una librería o mucho código; la ayuda por pantalla y
  los estados vacíos ya cubren el primer día.
- **Renombrar rutas:** rompe enlaces de correos, push y la guía. Sólo cambian etiquetas.
