# Fase 28 · Navegación por tareas y menos texto

> Estado: **hecha en la rama `claude/project-thread-kraxrm`** (VoBo de Elias 16-dic-2026, "Fase 28
> completa"; sin merge a develop hasta que la pruebe) · Depende de: Fase 19 (módulos por cuenta) · Rama:
> `claude/project-thread-kraxrm` · Análisis: `docs/ANALISIS-NAVEGACION.md` · Pedido de Charly (16-dic-2026) · Meta: antes
> de liberar en enero

## Por qué

Charly dice que hay muchas opciones y mucho texto, y que aunque haya ayuda en los campos no sabe a
dónde ir para cada cosa. El menú está ordenado por módulos (cómo se construyó) y no por tareas: el
dueño ve 18 entradas en 6 secciones, hay tres pantallas para "qué tengo" y dos puertas para
"recibir", el teléfono esconde Existencias en "Más" y hay ~240 textos de ayuda siempre a la vista.
Esta fase ordena lo que ya existe; no agrega funciones de negocio.

## Decisiones de la fase

- **D-28.1 · Menú en 3 secciones + Configuración plegada.** Vender (Ventas, Cotizaciones, Pedidos
  en línea), Mercancía (Existencias, Productos, Compras, Envíos a puntos, Surtido de puntos), Dinero
  (Clientes, Cobranza, Reportes) y Configuración (Puntos, Equipo, Directorio, Proveedores, Ajustes)
  plegada por omisión, con su estado en `localStorage`. Por qué: lo diario arriba; lo que se toca
  una vez al mes, a un toque pero fuera de la vista.
- **D-28.2 · Sólo cambian etiquetas, no rutas.** Tickets → **Pedidos en línea** (corto: Pedidos),
  Solicitudes → **Surtido de puntos** (corto: Surtido), Asignaciones → **Envíos a puntos** (corto:
  Envíos), Cuentas → **Cobranza** en la principal y **Mi saldo** en un punto, Órdenes de compra →
  **Compras**, Catálogo → **Productos**. Los títulos de cada pantalla y la guía siguen la etiqueta
  nueva. Por qué: decir la tarea con las palabras de Charly sin romper enlaces de correos, push ni
  la guía. Elias puede vetar cualquier renombre de esta lista.
- **D-28.3 · Pestañas del teléfono por prioridad de tarea.** Las 4 primeras visibles de
  `inicio → ventas → existencias → compras → cotizaciones → tickets → solicitudes`; "Más" sólo con
  lo restante. Por qué: el punto vende desde el teléfono y necesita Existencias a un toque.
- **D-28.4 · Inicio abre con "¿Qué quieres hacer?".** Hasta 6 accesos por rol, tabla fija (sin
  configurar), dentro de la página. El tablero de hoy queda debajo. Por qué: Inicio contesta "cómo
  voy" pero no "qué hago".
- **D-28.5 · Inventario y Existencias, una entrada en la principal.** "Existencias" con pestañas
  **Todas las ubicaciones** (hoy Inventario) y **Precios y tienda** (hoy Existencias de la
  principal). `/inventario` sigue vivo y abre la primera. En un punto, sin cambio. Por qué: es la
  confusión más grande; se resuelve sin mover lógica, pasando el encabezado a una prop.
- **D-28.6 · Buscador "Ir a…" sin dependencias.** Lupa en el topbar y Ctrl/⌘ + K; acciones y
  pantallas filtradas por `useModuleAccess`, con sinónimos. `Dialog` responsivo + `Input` +
  `matchesSearch`. No se instala `cmdk` (D-10). Las acciones abren su diálogo con `?accion=…`.
- **D-28.7 · Una línea bajo cada título.** Máximo ~90 caracteres; lo demás va a la ayuda de la
  pantalla (`guide-content.ts`), abierta desde un enlace "¿Cómo funciona?" junto al título.
  Descripciones de formulario de más de ~80 caracteres pasan a `HelpHint` (Popover que se abre con
  toque). Estados vacíos y avisos de "avisa y no bloquea" no se recortan.
- **D-28.8 · Topbar: Buscar · Campana · Ubicación · Cuenta.** Tema, Guía y Cerrar sesión pasan a un
  menú de cuenta (`DropdownMenu`). La ubicación activa siempre visible.
- **D-28.9 · Nada flotante nuevo.** El botón de venta rápida es el único elemento flotante; los
  accesos de Inicio y el buscador viven en la página o en el topbar. Toda barra nueva respeta
  `env(safe-area-inset-top/bottom)`.
- **D-28.10 · El permiso no cambia.** Menú, Inicio, buscador y pestañas usan la misma decisión que
  hoy (`useModuleAccess` y `ModuleGuard`). Ocultar del menú nunca sustituye a la regla ni a la
  ruta `/api`.

## Fuera de alcance

- Buscar productos, clientes o folios desde "Ir a…" (fase aparte, si se pide).
- "Primeros pasos" guiados en Inicio para bodegas nuevas (después de enero).
- Modo sencillo/avanzado, menú personalizable o recorrido con globos (ver análisis §7).
- Cambiar rutas, reglas, índices o datos.
- La página pública de seguimiento de pedido (es para el cliente final).

## Tareas atómicas

### 0. Sin código (Elias, hoy)

- [ ] Preguntar a Charly qué no usa y apagarlo desde Super admin (bandera por bodega o módulo por
      cuenta).

### 1. Menú y etiquetas (S)

- [x] `nav-items.ts`: `NAV_GROUPS` = inicio, vender, mercancia, dinero, configuracion (+ plataforma);
      etiquetas, cortas (`short`) e íconos de D-28.2 y análisis §5.8; Proveedores y Directorio a
      Configuración; sin íconos repetidos.
- [x] `useNavItems`: etiqueta "Cobranza"/"Mi saldo" según la ubicación (como hoy "Puntos").
- [x] `NavList`: sección Configuración plegable (botón con `aria-expanded`, resorte de
      framer-motion), estado en `localStorage` (`runa-stock:nav-config-open`); se abre sola si la
      pantalla activa está adentro.
- [ ] Títulos de pantalla y `guide-content.ts` con las etiquetas nuevas.

### 2. Teléfono (S)

- [x] `MOBILE_TAB_PRIORITY` en `nav-items.ts`; `BottomNav` toma las 4 primeras visibles y usa la
      etiqueta corta.
- [x] Hoja "Más" sin las pestañas, con secciones y Configuración plegada al final.
- [ ] Verificar en iPhone (PWA, `black-translucent`): barra inferior y hoja con área segura; el
      botón de venta rápida no se mueve.

### 3. Inicio "¿Qué quieres hacer?" (M)

- [x] `inicio/_model/quick-actions.ts`: tabla acción → módulo, permiso de escritura y destino, por
      tipo de ubicación y rol; máximo 6. Con pruebas por rol.
- [x] Fila de botones (2 columnas en el teléfono, 4 en la PC) arriba del tablero; "Vender" abre la
      venta rápida (`useQuickCart().setOpen`).
- [ ] "Recibir mercancía": diálogo corto con órdenes por recibir (`ordersToReceive`) y "Sin orden"
      (abre la Entrada de inventario).

### 4. Una sola Existencias en la principal (M–L)

- [x] `InventoryPanel` y `LocationInventoryPanel` aceptan `header={false}` (o `title`) sin mover
      lógica.
- [x] `/existencias` en la principal: pestañas "Todas las ubicaciones" y "Precios y tienda";
      `/inventario` abre la primera. En un punto, igual que hoy.
- [x] Menú: en la principal sale una sola entrada "Existencias" (abierta si `inventoryGlobal` o
      `locationInventory`); `matchPaths` incluye `/inventario` y `/reparaciones`.
- [x] "Entrada sin orden" también en el encabezado de Compras.

### 5. Buscador "Ir a…" (M)

- [x] `widgets/app-layout/CommandSearch.tsx`: lupa en el topbar + Ctrl/⌘ + K; lista de acciones y
      pantallas con `keywords`; filtra con `useNavState` y la tabla de acciones de Inicio.
- [x] `?accion=` en Ventas (venta normal), Cotizaciones (nueva), Compras (nueva orden, entrada sin
      orden), Productos (nuevo), Cobranza (registrar pago), Surtido (nueva). Cada panel lo lee una
      vez y limpia la URL; dentro de `<Suspense>` por `cacheComponents`.
- [x] Teclado completo (flechas, Enter, Esc) y lector de pantalla (`role="listbox"`).

### 6. Menos texto (M)

- [x] `shared/ui/help-hint.tsx` (Popover con ícono, abre con toque).
- [ ] Enlace "¿Cómo funciona?" junto al título que abre la ayuda de `ModuleHelpButton` (exportar el
      diálogo para reusarlo).
- [x] Subtítulos a una línea: Recibir, Contacto en PDF, Cobro, Documentos PDF, Mensajes,
      Directorio, Productos, Compras, Marca. Lo recortado pasa a `guide-content.ts` si no estaba.
- [ ] Formularios: `StorefrontSettingsForm`, `FulfillmentForm`, `ProductFormDialog`,
      `InventoryEntryDialog`, `PaymentDetailsForm`, `DebtorsPanel`, `CatalogFeedCard`,
      `SettlementsCard`: descripciones largas a `HelpHint`.
- [ ] Opcional: `scripts/check-help-length.mjs` en `npm run lint` (subtítulo > 120 falla).

### 7. Topbar (S)

- [x] `AccountMenu` (nombre, rol, Tema, Guía de uso, Cerrar sesión); quitar `ThemeToggle`,
      `LogoutButton` y el "?" sueltos del topbar.

### 8. UI y pruebas

- [x] Tokens de `DESIGN_SYSTEM.md`; cero literales `zinc-*`/`slate-*`; animaciones con spring.
- [x] Unitarias: prioridad de pestañas por rol, accesos de Inicio por rol, búsqueda con sinónimos y
      acentos, Configuración abierta si la ruta activa está adentro.
- [x] e2e: actualizar selectores que usen las etiquetas viejas del menú.
- [ ] Capturas de la guía (`npm run capture:guide:emulators`) con el menú nuevo.

### 9. Cierre

- [x] `npm run build` · `npm run lint` (techo 0) · `npm run format:check` · `npm run test` · e2e.
- [ ] `ARCHITECTURE.md`, `CLAUDE.md` (§7) y `docs/PRUEBAS-MANUALES.md` (recorrido por rol en
      teléfono y PC).
- [ ] `docs/NOVEDADES.md`: texto corto para WhatsApp ("el menú ahora va por tareas…").
- [x] Commit `feat(fase-28): …` en `develop`. Sin reglas, índices, variables ni bump.
- [ ] Queda del titular: probar con Charly antes del release de enero.

## Bitácora (16-dic-2026)

Hecho en `claude/project-thread-kraxrm` (sale de `develop`; Elias pidió probarlo antes de mezclar):

- Menú, etiquetas, Configuración plegada (`nav-config-store`), pestañas del teléfono
  (`splitMobileTabs`), Inicio con `HomeQuickActions` (tabla en `widgets/app-layout/quick-actions.ts`
  con pruebas por rol), buscador `CommandSearch`, `AccountMenu`, `MainStockTabs` y `useUrlAction`
  (`?accion=entrada|nuevo|nueva`, derivado de la URL, sin efectos).
- "Recibir mercancía" quedó como dos accesos: **Meter mercancía** (entrada sin orden, abre el diálogo)
  y **Recibir compra** (lleva a Compras; las órdenes por recibir ya salen en Inicio).
- La ayuda de la pantalla sigue también en el topbar ("?"); `ScreenHelp` (widgets/guide) es el
  mismo diálogo y ya está junto al título de Compras. Lo largo de los subtítulos pasó a `HelpHint`.
- Alta rápida (pedido de Elias, 16-dic): el alta de producto enseña sólo Nombre, Precio y Código
  (y Te costó / Piezas desde una entrada); lo demás en "Más datos", que se abre solo si hay error
  ahí. En "Meter mercancía", Enter con un código que no existe abre el alta con ese código puesto
  (`newProductFromQuery`); el código escaneado exacto va primero en la búsqueda.
- `MODULE_LABELS` y los grupos de Super admin → Módulos con los nombres nuevos.
- Validado en la nube: lint (0 warnings), 906 pruebas, build y capturas contra emuladores
  (`/mnt/project-files/navegacion/capturas/`).

Pendiente: descripciones largas de `StorefrontSettingsForm`, `FulfillmentForm`,
`PaymentDetailsForm`, `DebtorsPanel`, `CatalogFeedCard` y `SettlementsCard`; textos de la guía y sus
capturas con los nombres nuevos; `check-help-length` opcional.
