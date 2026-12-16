# Pruebas manuales pendientes (Elias)

Lo que no se puede probar desde la nube: sesión real, consola de Firebase, cámara y teléfonos.
Se acumula fase por fase y se corre completo al terminar las fases, para sacar de ahí lo que hay
que pulir. Antes de empezar: `git pull origin develop`, `npm install`,
`firebase deploy --only firestore:rules,storage,firestore:indexes` y, con App Check en enforce,
el debug token en `.env.local` para `npm run dev`.

## Configuración (una sola vez)

- [ ] Variables cargadas en la consola de App Hosting (lista en `docs/RUNBOOK-PRODUCCION.md` §1).
- [ ] `INITIAL_ADMIN_EMAIL` en `.env.local` y en App Hosting.
- [ ] Auth: proveedores Google y correo/contraseña activos.
- [ ] Textos legales revisados (datos confirmados el 29-nov; idealmente, que los lea un abogado).
- [ ] Al desplegar `storage.rules`, aceptar el permiso IAM de reglas cruzadas con Firestore.

## Fase 1 · Identidad y super admin

- [ ] Registro con correo (verificación) y con Google.
- [ ] Bodega nueva nace pendiente; el super admin la aprueba desde `/admin` y luego la suspende y
      reactiva. Una bodega suspendida no entra al panel.

## Fase 2 · Puntos y equipo

- [ ] Crear un punto, invitar a alguien con rol por ubicación, aceptar la invitación con correo
      verificado desde otra cuenta.
- [ ] Una persona en dos puntos cambia de ubicación activa y sólo ve lo de cada una.
- [ ] Suspender a un miembro en un punto le quita el acceso sólo ahí.

## Fase 3 · Catálogo

- [ ] Alta de producto con fotos (se comprimen), varios códigos y la pistola en el campo de código.
- [ ] Código repetido en otro producto: lo rechaza.
- [ ] Ventas de la principal ve precio directo y no el costo; un vendedor de punto no ve ni
      proveedores ni precio directo.
- [ ] Duplicar producto (sin fotos ni códigos) y archivar.
- [ ] Barra inferior en el teléfono con "Más" cuando hay más de cinco módulos.

## Fase 4 · Órdenes de compra y recepción

- [ ] Orden mixta (laptop suelta + caja surtida) con fotos de la factura; aviso si lo pagado no
      cuadra.
- [ ] Recibir con pistola; código desconocido → alta rápida con el código precargado.
- [ ] **Cámara en un iPhone y en un Android reales** (permiso, lectura, negar el permiso).
- [ ] **Cámara en Chrome de Android** (FIX 2026-12-02): abre la trasera principal, enfoca de cerca
      y lee un EAN; con el permiso negado explica dónde darlo.
- [ ] En el alta de producto (Catálogo), el botón "Cámara" junto a "Agregar" lee el código y lo
      agrega a la lista.
- [ ] iPhone con la app instalada (1.2.10): la barra de arriba queda bajo la hora y la batería, no
      debajo; abajo nada lo tapa la barra de inicio (panel, Super admin, login, tienda, legales).
- [ ] "Cámara" en Entrada de inventario (leer otra vez suma una pieza; un código desconocido queda
      en la búsqueda para darlo de alta), al clasificar series y al recibir una asignación.
- [ ] El botón "Escanear" (ícono de cámara) está pegado a cada campo de escaneo o búsqueda, también en
      Contar y revisar de una orden de compra; abierto dice "Cerrar".
- [ ] "Cámara" en la búsqueda de Catálogo y de Existencias (deja el código en la búsqueda) y al
      armar una cotización (agrega el producto; un código desconocido avisa).
- [ ] Producto serializado pide serie; serie repetida se rechaza.
- [ ] Prorratear la caja: la merma queda en $0 y el resumen cuadra con el total.
- [ ] Operaciones recibe sin ver costos; sin conexión se deshabilita la recepción.
- [ ] Cambiar `serializado` en un producto que ya tiene stock: no lo deja.

## Fase 5 · Inventario global, reparaciones y merma

- [ ] `/inventario` con piezas en varias condiciones: filtros por ubicación, condición, proveedor y
      categoría; ficha lateral del producto con historial.
- [ ] Escanear un código abre el producto; escanear una serie abre su ficha (pistola y cámara).
- [ ] Reclasificar 2 de 5 cables a "Con detalle"; reclasificar una laptop por su serie.
- [ ] Mandar una laptop al técnico (proveedor tipo reparación) con 1 día esperado y ver al día
      siguiente el aviso de vencida; recibirla de vuelta con costo como admin; operaciones la
      recibe sin campo de costo.
- [ ] Mandar a reparar piezas de una caja sin prorratear: debe pedir prorratear primero.
- [ ] Dar de baja con motivo (pide confirmación con el botón rojo) y marcar una reparación como
      perdida: la pieza sale del inventario y queda en su historial.
- [ ] Ventas de la principal ve el inventario sin costos ni reparaciones; un punto no lo ve.

## Fase 6 · Asignaciones a puntos

- [ ] Ponerle a un punto "margen sobre precio directo" (p. ej. 20 %) y forma de pago por omisión.
- [ ] En `/inventario`, seleccionar 2–3 filas de la principal → "Asignar a punto": el precio sale
      sugerido; "aplicar a todos" lo cambia; en un serializado se eligen las series.
- [ ] Guardar como borrador, abrirlo en `/asignaciones`, editarlo y enviarlo; otro borrador
      cancelarlo (no mueve piezas).
- [ ] Poner un precio a punto por debajo del costo: avisa y deja seguir.
- [ ] Al enviar, el inventario global muestra las piezas "En camino a un punto"; la segunda
      asignación al mismo punto sugiere el último precio usado.
- [ ] Entrar como operaciones del punto: `/existencias` muestra "Por recibir"; escanear palomea;
      recibir mete las piezas a su existencia. Otro punto no ve esa asignación.
- [ ] Rechazar una pieza que viene en camino y luego recibir el resto; devolver después una pieza
      ya recibida: regresan a la principal con su condición.
- [ ] Descargar la remisión PDF (folio, líneas, precios, forma de pago y firmas).
- [ ] Ventas de la principal asigna pero no ve costos; operaciones de la principal no asigna.

## Fase 7 · Ventas

- [ ] En la principal, botón "Vender": escanear un código suma piezas; escanear una serie la
      agrega; "Escanear" (cámara) funciona; "Paga con" da el cambio; cobrar descuenta el inventario.
- [ ] Bajar un precio por debajo del directo: avisa en pantalla y deja cobrar; bajo costo, el
      aviso llega al cobrar.
- [ ] Venta normal con cliente, dos líneas y pago parcial: queda "Debe $…"; abonar el resto desde
      el detalle.
- [ ] En un punto con piezas en consignación de dos asignaciones: vender más de las que trae la
      primera; en el detalle de cada asignación aparecen las "vendidas".
- [ ] Ventas del punto no ve ventas de otro punto ni de la principal; operaciones no ve "Vender".
- [ ] Cancelar una venta como admin (pide motivo): las piezas regresan y queda "Cancelada"; como
      ventas no aparece el botón.
- [ ] Descargar la nota PDF y mandarla por WhatsApp al teléfono del cliente.
- [ ] Sin conexión: el botón de cobrar se deshabilita.

## Fase 8 · Cotizaciones

- [ ] Nueva cotización con cliente, dos productos (uno por serie), un concepto libre y descuento
      con motivo: guardar borrador, editarlo y emitirlo.
- [ ] Emitida ya no se edita; descargar el PDF (agrupado por condición) y mandarla por WhatsApp.
- [ ] Registrar un anticipo y aprobar: pide las series; si no alcanzan las piezas por cantidad,
      avisa y deja aprobar; se abre la venta con el anticipo y el inventario queda en negativo.
- [ ] Abonar el resto desde la cotización y desde la venta: ambas muestran lo mismo; "Por cobrar"
      de la lista baja.
- [ ] Cancelar esa venta: la cotización vuelve a "Emitida". Rechazarla y descongelarla como admin;
      como ventas no aparece "Descongelar".
- [ ] En un punto: sólo ve sus cotizaciones; operaciones no ve "Cotizaciones".

## Fase 9 · Cuenta corriente y reportes

- [ ] Asignar a crédito a un punto: en "Cuentas" aparece debiendo el precio a punto; devolver
      piezas baja el saldo.
- [ ] Asignar en consignación: no carga hasta que el punto vende; cancelar esa venta lo revierte.
- [ ] Registrar un pago parcial (con método) y un ajuste a favor (pide motivo): el saldo y la
      antigüedad se mueven; el estado de cuenta muestra el saldo corrido y exporta a CSV.
- [ ] Como admin del punto: ve sólo su cuenta, sin botones de pago ni ajuste; ventas del punto no
      ve "Cuentas".
- [ ] Reportes: ganancia del punto, de la bodega (con costo sólo para el admin), inventario por
      ubicación, merma por proveedor y ventas por vendedor; cambiar el periodo y bajar cada CSV.

## Fase 12 · Tienda y tickets

- [ ] Como admin de la principal, en "Tienda en línea": abrirla, poner WhatsApp y mensaje, cambiar
      el precio de vitrina de un producto y guardar. Abrir `/{bodega}` en una ventana privada: se
      ve lo que hay (sin costos), con el público tachado si es mayor.
- [ ] Vender una pieza en el panel y recargar la tienda: la existencia baja sola.
- [ ] Modo "sólo lo que yo elija": desmarcar un producto y confirmar que desaparece.
- [ ] Desde la ventana privada: agregar al pedido, mandarlo con nombre y teléfono; abre el
      seguimiento. Cerrar la tienda y confirmar que ya no deja pedir.
- [ ] En "Tickets": arrastrar el ticket a "Preparando" y "Listo" (en el teléfono, con "Mover a");
      entregarlo con "Entregar y registrar venta", cargar sus productos y cobrar. El ticket muestra
      "Ver venta" y la venta dice "Ticket".
- [ ] Otro ticket → "A cotización": abre la cotización con sus líneas; al guardarla queda ligada.
- [ ] Tienda de un punto con su dirección (`/{bodega}/p/{dirección}`); su gente sólo ve sus
      tickets y la principal ve todos. Operaciones ve el tablero pero no mueve.

## Fase 13 · Marca por bodega

- [ ] Como dueño, en "Marca": elegir un principal, secundario y acento; la vista previa en claro y
      oscuro cambia al momento. Con un amarillo claro de principal aparecen los avisos y aun así
      deja guardar.
- [ ] Guardar: el panel entero (botones, enlaces, foco, gráficas de Reportes, diálogos) toma los
      colores, en claro y en oscuro. Quitar los colores regresa al verde de Runa Stock.
- [ ] Subir un logo y elegir "Siempre oscuro": `/{bodega}` y el seguimiento de un pedido salen en
      oscuro con el logo y los colores; la tienda de un punto también.
- [ ] Poner "Sucursal / Sucursales": la navegación dice "Sucursales".
- [ ] Como admin de un punto o como ventas no aparece "Marca"; como admin de la principal (no
      dueño) sí, y guarda.

## Fase 14 · Dominios propios

- [ ] En `/admin` → Dominios: dar de alta un dominio de prueba para una bodega; "Encender" sigue
      apagado hasta marcar las tres casillas. Apagarlo pide confirmación.
- [ ] Con un dominio real conectado (runbook §6): `/` muestra la tienda, `/p/{punto}` la del punto y
      `/login` el login con logo y colores de la bodega.
- [ ] En ese login: una cuenta de la bodega entra a su inicio; una cuenta ajena sale con "Esta
      cuenta no pertenece a …" y no se le crea bodega propia.
- [ ] Ya dentro, navegar por el panel en el dominio propio (ventas, catálogo, salir y volver a
      entrar) sin errores de login de Google (dominio autorizado) ni de App Check.
- [ ] En `runastock.app/login` cualquiera sigue entrando como siempre.

## Fase 10 · Rentabilidad

- [ ] Recibir una caja surtida con una pieza de merma y una orden de piezas sueltas. En Reportes →
      Rentabilidad: la orden sale "Abierta", con lo pagado, nada recuperado y la proyección a
      precio directo; la caja se despliega aparte y su % merma cuadra.
- [ ] Vender en la principal (con descuento) y asignar + vender en un punto: lo recuperado sube por
      el precio cobrado (principal) y por el precio a punto (punto), no por lo que cobró el punto.
- [ ] Registrar una reparación con costo: la orden muestra "reparaciones" y el resultado baja.
- [ ] El detalle de la orden de compra muestra la tarjeta de rentabilidad (sólo el admin).
- [ ] Un producto con precio directo menor al costo promedio sale con "sube el precio"; nada cambia
      solo. Proveedores ordenados del que más deja al que menos.
- [ ] Como ventas u operaciones no aparece la pestaña.

## Fase 11 · Solicitudes de punto

- [ ] Como gente de un punto: Solicitudes → Pedir. La lista muestra lo que hay en la principal sólo
      con cantidades (sin precios ni costos). Pedir 2 productos y mandarlo; queda "Pendiente".
- [ ] Mandar una pregunta ("¿Llegan fundas?"); sin texto no deja.
- [ ] En la principal, "Solicitudes" muestra el número de pendientes (en el teléfono, un punto en el
      ícono o en "Más").
- [ ] Contestar la pregunta: el punto ve la respuesta y el estado "Contestada".
- [ ] "Surtir con asignación" en el pedido: abre la asignación con el punto y las cantidades ya
      puestas y el precio sugerido. Guardar como borrador no la cierra; al enviarla, la solicitud
      queda "Surtida" con "Ver asignación" (en el punto abre la que viene en camino).
- [ ] "No se surte" con un motivo: queda cerrada y ya no ofrece acciones.
- [ ] Como operaciones de la principal se ve la bandeja pero sin botones; otro punto no ve las
      solicitudes ajenas.

## Fase 15 · Módulos por bodega

- [ ] En `/admin` → Bodegas → "Módulos" de una bodega: apagar "Ventas". En esa bodega desaparece
      Ventas de la navegación y el botón de venta rápida; otra bodega sigue igual.
- [ ] Con Ventas apagada en la bodega, intentar vender (pestaña vieja abierta): el servidor lo
      rechaza.
- [ ] Apagar "Tiendas públicas" a la bodega: `/{bodega}` da 404; regresarla a "Como la global" la
      vuelve a mostrar.
- [ ] Apagar una bandera global y encenderla sólo para una bodega: esa bodega la ve y las demás no.

## Fase 16 · Cierre V1

- [ ] Poner `SEED_PASSWORD` en `.env.local` y correr `npm run seed:demo -- --yes`: entrar como
      `seed-demo@example.com` y recorrer la Bodega Demo (dos puntos, lote surtido con merma,
      ventas, deuda del Punto Centro). Correrlo otra vez la rehace sin duplicar.
- [ ] `npm run test:e2e:emulators` en tu máquina: los tres specs en verde.
- [ ] `npm run seed:e2e -- --yes && npm run test:e2e` contra el proyecto real (con App Check en monitor, y
      con el token de depuración cuando esté en enforce).
- [ ] La landing (`/`) y la guía (`/guia`): textos, enlaces y que se vea bien en el teléfono.
- [ ] Al entrar con una cuenta existente pide aceptar los términos nuevos una sola vez. Revisar en
      `/legal/terminos` y `/legal/privacidad` los datos del responsable, el pago y los plazos.
- [ ] App Check según el runbook §4: una semana en monitor y luego enforce.

## Ajustes 1 · PWA, textos y landing (29-nov-2026)

PWA e íconos (sólo con build de producción o desplegado: en `npm run dev` el worker no se registra):

- [ ] En Chrome de escritorio aparece el ícono de "Instalar Runa Stock" en la barra de direcciones;
      instalarla abre en ventana propia con el ícono de las runas R y S y entra directo al panel si
      ya hay sesión.
- [ ] En Android (Chrome): menú → "Instalar app". El ícono en la pantalla de inicio se ve completo
      (sin puntas recortadas) y la barra superior es oscura.
- [ ] En iPhone (Safari): Compartir → "Agregar a inicio". Ícono correcto y abre sin barra de Safari.
- [ ] Pestaña del navegador con el favicon nuevo (runas en teal sobre negro), en claro y en oscuro.
- [ ] Con la app instalada, quitar internet y abrirla: sale "Sin conexión" con "Reintentar", nunca
      una pantalla a medias.
- [ ] Tras desplegar una versión nueva, la app instalada la toma al cerrarla y abrirla de nuevo.

Responsive (se revisaron 22 pantallas a 390 px y a 820 px sin desborde horizontal; falta el
teléfono real):

- [ ] Recorrer en el teléfono inicio, inventario, compras, recibir, venta rápida, venta normal,
      cuentas y reportes: nada se sale de lado y la barra inferior no tapa botones.
- [ ] En Ventas → Nueva y Cotizaciones → Nueva ya no aparece el botón flotante "Vender" (tapaba
      "Registrar").

Textos:

- [ ] Compras: el botón dice "Lote surtido", y el formulario, la recepción, el prorrateo
      ("Prorratear lote"), Reportes → Rentabilidad y la guía hablan de "lote surtido", no de caja.
- [ ] Catálogo → Nuevo producto: los ejemplos ya no hablan de laptops, IMEI, cables ni mouse.
- [ ] Revisar con ojo de un giro distinto (p. ej. juguetes) que ningún texto de ayuda suene a
      electrónica. Lo que encuentres me lo pasas en la lista.

Escáner (con la pistola):

- [ ] Inventario, Recibir y Venta rápida en la computadora: al abrir la pantalla el campo ya tiene
      el foco; escanear varias veces seguidas sin tocar nada.
- [ ] Dar clic en otra cosa (una casilla de la tabla, un botón, la condición en Recibir) y escanear
      sin volver a dar clic al campo: el código llega igual.
- [ ] Mientras escribes en otro campo (búsqueda, costo, nota) la pistola no te roba lo que
      escribes.
- [ ] Catálogo → producto → códigos: con el foco en el switch o en un botón del formulario,
      escanear agrega el código.
- [ ] En el teléfono con la cámara: leer varios códigos seguidos sin que se abra el teclado.
- [ ] En el teléfono con pistola Bluetooth: escanear sin tocar el campo.

Landing, guía y capturas:

- [ ] `/` con la estructura de Runa Forge: versión arriba (`v0.1 · …`), título grande, "Entrar a
      mi bodega", capturas (clic → se ven en grande), funciones, cómo funciona y pie.
- [ ] `/guia`: selector de pasos numerado a la izquierda (en el teléfono, tira deslizable arriba);
      saltar del paso 1 al 10 directo. Cada paso con su captura ampliable.
- [ ] `npm run capture:guide:emulators` en tu máquina (JDK 21+) regenera las capturas sin tocar
      el proyecto real.

Dominio propio:

- [ ] En la tienda (`/{slug}` y `dominio.com/`) aparece "Entrar" arriba a la derecha y lleva al
      login con la marca de la bodega; con una cuenta de la bodega entra a su panel.

## Ajustes 2 · Correcciones de tus pruebas (29-nov-2026)

Errores:

- [ ] Dentro de tu bodega abre la Guía desde el menú y regresa con "atrás" del navegador (y con el
      gesto de atrás en el teléfono): vuelves al panel sin la pantalla de error de
      `useCurrentWorkspaceSlug`. Repetirlo dos o tres veces seguidas.
- [ ] Super admin: "Super admin" en el menú abre la consola con el menú lateral, como cualquier
      otro módulo. Entrar a `/admin` directo te manda a `/{tu-bodega}/admin`.
- [ ] Con una cuenta que no es super admin, `/{slug}/admin` dice "Sólo super admin".

Venta rápida y menú:

- [ ] Teléfono: el botón flotante es un círculo con carrito y rayo; abre el cajón desde abajo y se
      cierra deslizándolo.
- [ ] Computadora: el botón dice "Venta rápida" y abre un diálogo centrado (Esc o la X lo cierran).
- [ ] Menú lateral por secciones (Operación, Mercancía, Dinero, Personas, Ajustes, Ayuda,
      Plataforma). Con un rol que no ve módulos de una sección, la sección desaparece con su título.
- [ ] "Compras" ahora se llama "Órdenes de compra" en el menú y en el título de la pantalla.

Inicio y catálogo:

- [ ] Inicio como dueño en la principal: ventas de hoy y del mes, ganancia neta del mes, lo que te
      deben los puntos, lo que se está acabando (3 piezas o menos), cotizaciones pendientes,
      órdenes por recibir y tickets/solicitudes por atender. Cada tarjeta lleva a su pantalla.
- [ ] Inicio desde un punto (cambia de ubicación arriba): sólo lo de ese punto y su saldo con la
      bodega. Con rol de ventas no aparece la ganancia.
- [ ] Catálogo: en cada fila, lápiz (edita sin salir de la tabla, conserva las fotos), duplicar
      (pregunta y dice el nombre de la copia: "X (copia)", "X (copia 2)") y archivar (pregunta).

Tienda y ayuda:

- [ ] Tienda en línea: arriba aparecen los enlaces de la tienda (el de la plataforma y, si tienes
      dominio propio activo, el de tu dominio) con botón de copiar y de abrir. En un punto, los
      dos llevan a `/p/{dirección-del-punto}`.
- [ ] Botón "?" en el encabezado de cada módulo: abre la explicación de esa pantalla con su
      captura (en el teléfono como cajón) y un botón para abrirla en la guía.
- [ ] **Requiere desplegar `firestore.rules`**: la bodega ya puede leer sus dominios activos.

Clientes y proveedores:

- [ ] Cliente: dirección y descuento acordado (porcentaje entero + motivo). En la tabla se ve el
      descuento; al elegir ese cliente en una venta o cotización aparece el recordatorio debajo
      (no se aplica solo).
- [ ] Proveedor: persona de contacto, teléfono, correo y dirección. La dirección abre el mapa.
- [ ] **Requiere desplegar `firestore.rules`** (campos nuevos de clientes y proveedores).

Reportes:

- [ ] Reportes y estado de cuenta de un punto: además de los atajos, "Un mes…" (eliges el mes),
      "Un año…" (eliges el año) y "Entre fechas…" (desde y hasta, los dos días cuentan).
- [ ] Con un año o un rango de más de un mes aparece la pestaña "Mes a mes" (y se abre sola): como
      dueño, ingresos, costo, reparaciones y ganancia por mes; como ventas o admin de punto,
      cuántas ventas y cuánto se cobró. El año en curso llega hasta hoy. CSV incluido.

Tienda en línea desde el catálogo:

- [ ] Catálogo: columna "En línea" con interruptor por producto y filtro "Se venden en línea /
      Ocultos en línea". Marca varias filas (o todas con la casilla del encabezado) y usa "Vender
      en línea" u "Ocultar en línea".
- [ ] Un producto oculto en el catálogo deja de salir en la tienda de la principal **y** en la de
      cada punto al recargarlas, aunque tenga existencias.
- [ ] Tienda en línea: lo oculto en el catálogo aparece al final, apagado, con "Oculto en el
      catálogo". "Marcar todos" / "Desmarcar todos" aplica a todo lo que coincide con la búsqueda.
- [ ] Duplicar un producto: la copia nace oculta de la tienda en línea (lo dice la confirmación).
- [ ] Productos de antes siguen saliendo igual (sin el campo cuentan como "se vende en línea").
- [ ] **Requiere desplegar `firestore.rules`** (campo nuevo del producto).

Entrada de inventario directa:

- [ ] Inventario (como admin de la principal): botón "Entrada de inventario". Busca productos por
      nombre o código (Enter agrega el primero), pon cantidad o series (una por renglón), estado y
      costo por pieza (vacío = "no lo sé", cuenta como $0 y lo avisa). "Dar entrada" los deja en
      la bodega principal, listos para vender con Venta rápida o asignar.
- [ ] Desde la ficha de un producto: "Dar entrada" abre lo mismo con ese producto ya puesto y su
      costo promedio propuesto.
- [ ] En Órdenes de compra queda una orden cerrada con proveedor "Entrada de inventario" (folio y
      costo, para que reportes y rentabilidad la cuenten igual).
- [ ] Una serie que ya existe rechaza la entrada completa sin dejar nada a medias.

Documentos PDF:

- [ ] Ajustes → "Documentos PDF" (sólo admin de la principal): nombre en los documentos (vacío =
      el de la bodega), datos de contacto, pie de página, vigencia por defecto y "Poner el logo"
      (el logo y el color salen de Marca).
- [ ] Descarga la cotización, la nota de venta y la remisión: las tres salen con logo, nombre,
      contacto, la raya y el título en el color de la marca, y el pie en todas las páginas.
- [ ] Condiciones guardadas: crea, edita y archiva. Las marcadas "Ponerla siempre" ya vienen
      escritas en cada cotización nueva; las demás se agregan con "Agregar guardada" (sin
      repetirse). Una cotización nueva propone la vigencia configurada.
- [ ] Un borrador o una cotización ya emitida no cambia sus condiciones ni su vigencia al editar
      la configuración.
- [ ] Un vendedor ve las condiciones al cotizar pero no entra a "Documentos PDF".
- [ ] **Requiere desplegar `firestore.rules`** (`pdfSettings` y `pdfConditions`).

Directorio y contactos:

- [ ] Personas → "Directorio" (sólo admin de la principal): clientes de todos los puntos,
      proveedores y contactos en una sola lista, con buscador (nombre, teléfono con o sin espacios,
      correo, dirección, notas) y filtro Todos / Clientes / Proveedores / Contactos.
- [ ] "Nuevo contacto": nombre, si es encargado, socio u otro, teléfono, correo, dirección y
      notas. Se edita y se archiva desde el Directorio; clientes y proveedores se siguen editando
      en su pantalla (el botón de la fila te lleva).
- [ ] Puntos → Nuevo o Editar: "Encargado del directorio" llena nombre y teléfono del encargado
      con un contacto (encargados primero). Se puede seguir escribiendo a mano.
- [ ] Un vendedor o el admin de un punto no ven el Directorio.
- [ ] **Requiere desplegar `firestore.rules`** (`contacts`).

## Ajustes 3 · Tercera tanda (29-nov-2026)

- [ ] Invitado nuevo que se da de alta con correo y contraseña: no se le crea bodega propia; ve
      "Verifica tu correo para entrar" (reenviar enlace / "Ya lo verifiqué") y al verificar entra
      a la bodega que lo invitó. Con Google entra directo.
- [ ] Una cuenta que ya tenía bodega propia en revisión y acepta una invitación aterriza en la
      bodega que la invitó.
- [ ] Tienda en línea: "Enlaces de tu tienda" con el enlace completo, copiar y abrir, aun antes de
      guardar la tienda por primera vez.
- [ ] Botón sol/luna junto al "?": Claro, Oscuro o Como el dispositivo (se recuerda en este
      dispositivo).
- [ ] Menú "Ajustes" único con pestañas Tienda en línea / Marca / Documentos PDF (en un punto sólo
      Tienda).
- [ ] Documentos PDF: nombre del negocio (vacío = sólo logo), RFC, teléfono, correo, sitio y
      dirección en campos separados; marca de agua opcional con su texto; "Guardar y ver ejemplo"
      abre una cotización de muestra con lo guardado.
- [ ] Condiciones guardadas con grupo (tiempos de entrega, pago, envíos, cambios y devoluciones,
      garantías y políticas, otras), agrupadas en la lista y en "Agregar guardada" de la
      cotización (con "Todas" por grupo).
- [ ] Directorio con una sola ficha por persona: "Nueva ficha" con varios papeles a la vez (Cliente,
      Proveedor, Encargado, Socio; sin marcar nada queda como contacto). La ficha sale con todas sus
      insignias, se filtra por papel, se busca por teléfono con o sin espacios y pagina de 25 en 25.
- [ ] Un cliente que además es encargado aparece en Clientes de su ubicación y en el selector de
      encargado de un punto nuevo; editarlo en un lado se ve en el otro.
- [ ] Clientes y Proveedores siguen igual para el día a día (alta, edición, archivar); lo que se da
      de alta ahí aparece en el Directorio. Archivar una ficha con otros papeles avisa que la quita
      de todo.
- [ ] Quien vende en un punto sólo ve y da de alta los clientes de su punto; operaciones de la
      principal ve y edita proveedores pero no los datos de cliente.
- [ ] Venta, cotización, orden de compra y mandar a reparar siguen encontrando a su cliente,
      proveedor o técnico.
- [ ] Guía: página nueva "Directorio" (el "?" de Directorio, Clientes y Proveedores lleva ahí) y la
      captura de Venta rápida en escritorio.
- [ ] Selectores con búsqueda: cliente (venta rápida, venta, cotización), proveedor (producto,
      orden de compra), técnico (mandar a reparar), producto (línea de la orden y "Pieza sin
      código" al recibir) y punto (asignación). Teclado: flechas, Enter y Escape.
- [ ] Alta en el momento desde el selector: "Nuevo cliente", "Nuevo proveedor", "Nuevo técnico",
      "Nuevo producto" y "Nuevo encargado" abren el formulario con lo que escribiste, y al guardar
      queda elegido sin cerrar lo que estabas haciendo.
- [ ] Punto: el encargado sólo se elige del Directorio (o se da de alta ahí mismo); su teléfono
      llena el del punto si estaba vacío. Un punto viejo con encargado escrito a mano lo avisa.
- [ ] Con 8 o más ubicaciones, el selector de ubicación del encabezado y los filtros de punto,
      proveedor, categoría y vendedor se vuelven buscables.
- [x] ~~`npm run migrate:people`~~: se quitó antes de la v1 (la base arranca de cero).
- [ ] **Requiere desplegar `firestore.rules`** (campos nuevos de `pdfSettings` y `pdfConditions`, y
      la colección `people` del Directorio).
- [ ] Puntos con muchos (20 o más): buscador por nombre, encargado o teléfono, paginación de 12 en
      12 y "Archivados" aparte.
- [ ] Equipo → Invitar con muchos puntos: buscar ubicación, "Sólo con acceso", "A todos los
      puntos" con un rol y "Quitar todo". El selector de ubicación del topbar se busca a partir de
      8 ubicaciones.

### Ajustes 4

- [ ] Asignación enviada: desde la bodega principal no aparecen Recibir, Rechazar ni Devolver
      (sale "En camino. La recibe o rechaza…"); con la sesión del punto sí. La API responde 403 a
      un admin o ventas de la principal.
- [ ] Remisión, cotización y nota en PDF con logo de Marca: salen con el logo y sin error de CORS
      en la consola (el logo ya no se lee de Storage desde el navegador sino por
      `/api/workspace/logo`, y el WebP se convierte a PNG). No hace falta `gsutil cors set`.
- [ ] Tienda de la bodega principal (`/{tu-bodega}`): si nunca se guardó, sale "cerrada" con el
      nombre de la bodega en vez de 404; al guardarla abierta, sale con sus productos.
- [ ] Tienda de un punto: el campo ahora es "Nombre en el enlace", con `/{tu-bodega}/p/` delante y
      la aclaración de que no es la dirección física. Los espacios se vuelven guiones.
- [ ] Un usuario con rol de ventas (en la principal o en un punto) ve Ajustes → Tienda en línea y
      la guarda; no ve Marca ni Documentos PDF. Operaciones no ve Ajustes.
- [ ] Órdenes de compra, "Contar y revisar": en un lote surtido se cuentan productos de todo tipo
      (escaneando, buscando o dando de alta uno nuevo), también los de por unidad. Lo contado sale
      "por revisar", NO aparece en el inventario y se corrige con − y +.
- [ ] "Clasificar": por cantidad se reparte entre condiciones; por unidad pide cada serie. Lo
      clasificado aparece en el inventario y se puede vender aunque la orden siga abierta.
- [ ] La flecha de una etiqueta ("2 Bueno ↺") regresa piezas a por revisar si siguen en la
      principal sin vender; si ya se vendieron o asignaron, lo avisa.
- [ ] No se puede prorratear un lote ni cerrar la orden con piezas por revisar. El Inventario
      muestra arriba cuántas hay por revisar y en qué orden.
- [ ] La tabla de órdenes trae "Contar y revisar", editar y cerrar sin entrar al detalle, y una
      columna "Por revisar".
- [ ] Solicitud del punto ("Pedir a la bodega"): la lista sale al escribir en el buscador, con
      cualquier condición asignable (no lo que está en reparación); cada renglón dice cuántas hay y
      cuántas pides. Se escribe la cantidad a mano; pedir más de lo que hay avisa y deja enviar.
- [ ] Asignaciones: la tabla dice el estatus con su aclaración (sin enviar / falta que el punto la
      reciba) y un borrador se envía desde la tabla, con confirmación, sin entrar al detalle.
- [ ] Entrada de inventario: al buscar algo que no está en el catálogo sale "Dar de alta … en el
      catálogo"; al guardarlo entra a la lista. El costo dice "¿Cuánto te costó cada una?", trae el
      promedio de hoy y explica por qué no sale del catálogo.
- [ ] Inventario: sin nada marcado, la barra de arriba explica que se marcan casillas para asignar;
      al marcar dice cuántas piezas van y cuántas no se pueden asignar (otro punto o reparación).
- [ ] Puntos → editar: "Descuento al punto (%)". Al asignar a ese punto sale prellenado; "Aplicar a
      todos" pone cada línea en precio de la bodega menos el descuento, y cada línea dice el precio
      original, el descuento, el precio a punto y cuánto ganas contra el costo (en rojo si pierdes).
      Si no hay último precio para ese punto, la sugerencia ya trae el descuento.

### Ajustes 3 · mapa y avisos push

- [ ] Directorio, Clientes o Proveedores → editar: "Ubicación en el mapa (opcional)". "Usar la
      dirección" busca lo escrito; al elegir un resultado sale el mapa con el alfiler y "Cómo
      llegar". Al guardar, la dirección de la lista lleva un alfiler y abre la ruta en Google Maps.
- [ ] Poner `NEXT_PUBLIC_FIREBASE_VAPID_KEY` (Firebase → Configuración del proyecto → Cloud
      Messaging → Certificados push web → Generar par de claves) en `.env.local` y en la consola
      de App Hosting (BUILD + RUNTIME). Sin ella la campana no aparece.
- [ ] Al entrar sale una vez "Entérate al momento"; "Ahora no" no vuelve a salir. La campana activa
      o desactiva los avisos en ese dispositivo.
- [ ] Con los avisos activos en dos cuentas: un pedido de la tienda avisa a admin y ventas de esa
      ubicación; una solicitud de un punto avisa a la principal; responderla avisa a quien la hizo;
      enviar una asignación avisa a admin y operaciones del punto; aprobar una cotización avisa al
      admin. Quien hizo la acción no recibe su propio aviso. Con la app al frente sale como toast con
      "Ver"; cerrada, como notificación del sistema y al tocarla abre la pantalla.
- [ ] Desplegar `firestore.rules` (ubicación de las fichas y `pushLog`).

### Ajustes 3 · sexta tanda

- [ ] Correr `npm install` después de bajar los cambios (sube `@react-pdf/renderer` a 4.9.2). Ver
      el ejemplo de cotización, la nota de venta y la remisión: ya se generan.
- [ ] `npm run seed:presentacion` dice a qué proyecto escribiría y no hace nada; con
      `npm run seed:presentacion -- --yes` siembra "Bodega Muestra" (`/seed-presentacion`, unos 140
      productos, dos meses de historia). Entrar con las tres cuentas (contraseña de
      `SEED_PASSWORD`): `seed-presentacion@example.com` (dueño),
      `seed-presentacion-punto@example.com` (encargada de Punto Plaza) y
      `seed-presentacion-ayudante@example.com` (operaciones en la principal). Correrlo otra vez
      deja lo mismo y no toca ninguna otra bodega.
- [ ] Existencias del punto: una fila por producto **y condición**, con etiqueta de color. "Con
      detalle" y "Para piezas" tienen su propio "Tu precio" y su propio "Te costó". La venta rápida
      del punto sugiere el de esa condición; sin el suyo, el de la buena.
- [ ] Las etiquetas de color de la condición salen igual en Inventario, la ficha del producto, la
      venta, la cotización, la asignación y la solicitud, en claro y en oscuro.
- [ ] Clientes → Nuevo cliente (como dueño): "¿Ya está en el Directorio?" lista a quien todavía no
      es cliente; al elegir a alguien se llenan sus datos y "Hacerlo cliente" le suma el papel sin
      duplicarlo. Lo mismo en Proveedores. Un vendedor de un punto no ve ese selector.
- [ ] Cuentas: cada punto trae "Estado de cuenta" y "Registrar pago" en su fila.
- [ ] En un monitor grande las pantallas usan todo el ancho (sin franjas vacías a los lados).
- [ ] Desplegar `firestore.rules` (precio del punto por condición).

### Ajustes 3 · séptima tanda

- [x] ~~`npm run migrate:customer-links`~~: se quitó antes de la v1 (la base arranca de cero).
- [ ] Desplegar `firestore.rules` (vínculos de cliente; un punto ya no lee el Directorio).
- [ ] Super admin → Bodegas y Cuentas: el buscador encuentra por nombre, usuario o correo (en
      Bodegas también por el correo del dueño) y respeta el filtro de estado.
- [ ] Inventario abre en "Bodega principal"; "Todas" sigue a un clic.
- [ ] Todas las tablas y listas largas paginan de 10 en 10 ("1–10 de 130"), en computadora y en
      teléfono, y regresan a la primera página al buscar o filtrar.
- [ ] Desde un punto, Nuevo cliente con el teléfono de alguien que ya compra en otro lugar (aunque
      se escriba con espacios o guiones): sale "Ese teléfono ya era de…", queda con el nombre de la
      ficha y el Directorio no se duplica. En el Directorio sale "Cliente · Bodega principal, Punto
      Plaza".
- [ ] Editar un cliente en un punto: el nombre no se puede tocar; teléfono, correo, descuento y
      notas son de ese punto y no cambian en el otro. El dueño sí corrige el nombre y cambia en
      todos los lugares.
- [ ] Directorio → ficha → Cliente: "Compra en" con varias ubicaciones; quitar una lo deja de
      enseñar ahí (sus ventas se conservan) y volver a ponerla lo recupera con lo que tenía.
- [ ] Un punto no puede vender ni cotizar a un cliente que no es suyo.
- [ ] Tienda en línea ya no tiene lista de productos. En un punto, Existencias trae "En línea" por
      producto; en la principal, Catálogo (por fila y en lote). Apagar un producto en Catálogo ya no
      lo quita de las tiendas de los puntos. Lo que estaba apagado en el catálogo sigue oculto en la
      tienda de la principal hasta que lo prendas.

### Ajustes 3 · octava tanda

- [ ] Menú: "Contactos" (Directorio, Clientes, Proveedores) y "Organización" (Puntos, Equipo).
- [ ] Equipo → Invitar con muchos puntos: el diálogo no hace scroll; sólo la lista de ubicaciones, y
      el botón "Invitar" queda a la vista sin espacio de sobra debajo. Igual al editar el acceso.
- [ ] Equipo: buscador (nombre, correo, punto o rol) y páginas de 10 en miembros e invitaciones.
- [ ] Documentos PDF → "IVA incluido en tus precios (%)" (16 de inicio, 0 = no se desglosa).
- [ ] Cotización nueva: productos con el mismo autocompletado que clientes; descuento en %; con un
      cliente que tiene descuento sale "10% acordado con este cliente" y "Aplicar descuento" llena
      porcentaje y motivo. El resumen de la derecha da subtotal, descuento, total, IVA incluido,
      costo y ganancia (sólo quien ve costos).
- [ ] Un borrador de antes, con descuento en pesos, se abre con el porcentaje equivalente.
- [ ] Detalle de cotización y de venta: tarjeta del cliente con "Contactar por WhatsApp",
      liquidación (total, pagado, saldo, tabla de pagos) y "Registrar un pago" con "Liquidar $X".
      En una emitida se llama "Registrar anticipo".
- [ ] PDF de cotización, nota y remisión: abre la vista previa; desde ahí Compartir (teléfono),
      Abrir o Descargar. La cotización y la nota dicen "Incluye IVA (16%)".
- [ ] Ventas y Cotizaciones: columna de acciones (Ver/Cobrar, PDF, WhatsApp) sin entrar al detalle.
- [ ] Venta: el buscador de productos es el autocompletado, con piezas disponibles y precio.
- [ ] Inventario: Reclasificar, Reparar y Baja como botones en la fila (ya no en los tres puntos).
- [ ] Desplegar `firestore.rules` (tasa de IVA en Documentos PDF).

### Ajustes 3 · novena tanda

- [ ] Guardar y emitir una cotización, volver a Cotizaciones → Nueva cotización: sale en blanco (ya
      no con la anterior). Lo mismo con Ventas → Venta normal después de cobrar una.
- [ ] Pedir algo en la tienda: la pantalla del pedido dice "¡Recibimos tu pedido!" y trae "PDF del
      pedido", "Mandar el enlace" (WhatsApp, a quien elijas) y "Copiar enlace". El PDF lista lo
      pedido, el total estimado, el aviso de que es antes de cualquier cambio de precio y que la
      tienda se comunica, y el enlace de seguimiento (se puede tocar).
- [ ] "Escribir a la tienda por WhatsApp" y el WhatsApp desde la tarjeta del ticket llevan el
      enlace del pedido en el mensaje.
- [ ] Tickets: un ticket abierto sin venta ni cotización trae "Vender" y "Generar cotización" con
      la explicación de cuándo cotizar. Con cotización o venta, sólo "Ver cotización"/"Ver venta".
- [ ] Menú: Existencias en Mercancía; en un punto ya no sale Catálogo; Tickets dice cuántos nuevos
      esperan (en la principal, los de todos los lugares).
- [ ] La principal estrena **Existencias**: una fila por producto y calidad con piezas, costo
      (sólo admin), público, su precio (sin él, el directo del catálogo) y «En línea». Con la
      selección se prende o apaga en lote.
- [ ] El Catálogo ya no tiene «En línea» ni selección: es el diccionario.
- [ ] Tienda: un mouse bueno y uno para piezas salen como dos artículos, cada uno con su precio y
      su etiqueta de calidad; en el carrito y el ticket se ve cuál se pidió. Vender el ticket carga
      esa calidad.
- [ ] Prender en Existencias una calidad que la tienda no ofrece por defecto la publica igual.
- [ ] Al abrir por primera vez una tienda que ya existía, la vitrina se rehace sola por calidad.
- [ ] El menú lateral ya no tiene "Guía"; el ícono de ayuda (?) de arriba lleva a la guía de la
      pantalla, con "Ver toda la guía", y en una pantalla sin página propia abre el índice.

### Tanda final antes de la v1 (30-nov-2026)

- [ ] En el teléfono y en la computadora, baja hasta el final de Ventas, Catálogo y Existencias: el
      botón flotante de venta rápida ya no tapa la última fila ni los botones de paginación.
- [ ] Menú: Inicio va solo arriba, sin título. Mercancía en orden Catálogo → Órdenes de compra →
      Inventario → Asignaciones → Existencias → Solicitudes.
- [ ] Ventas, Cotizaciones, Nueva venta y Nueva cotización traen la nota de qué es cada una.
- [ ] `/guia/roles`: la tabla de roles de la principal y de los puntos. Cada página de la guía (y el
      botón de ayuda de cada pantalla) trae su tablita "Quién entra".
- [ ] `/guia/calculos`: costo de compra y de lote, costo promedio, ganancia, descuento, IVA
      incluido y cuenta de los puntos, con ejemplos. `/guia/existencias` nueva.
- [ ] Super admin → Bodegas → Módulos: sólo "Como la global" y "Apagado". Apaga Ventas en la global
      con una bodega que antes la tenía "Encendido": la bodega queda sin Ventas (D-15.4).
- [ ] `npm run capture:guide:emulators` ahora siembra y captura la bodega de presentación.

### Últimos ajustes antes de la v1 (30-nov-2026)

- [ ] Tienda: tocar la foto la abre en grande; cada artículo trae su calidad con el color del
      panel (bueno en verde, con detalle en ámbar, para piezas en violeta…).
- [ ] Tienda: filtro de calidad (sólo si hay más de una), orden por nombre, precio (de menor a mayor
      y al revés) y disponibles; 10 por página y al cambiar de página sube al principio de la lista.
- [ ] Tienda: el botón de arriba dice "Iniciar sesión" y lleva al login de la bodega.
- [ ] Marca → "Tus datos" → Exportar toda la bodega: baja `runa-stock-{enlace}-{fecha}.json` en
      español, con nombres en vez de ids y el dinero en pesos. Ventas o un admin de punto no lo ven.
- [ ] Super admin → Bodegas → "Exportar" en una bodega suspendida también funciona.
- [ ] `npm run seed:borrar -- presentacion` sin `--yes` sólo dice qué borraría; con `--yes` borra
      la bodega, sus archivos y sus tres cuentas. Después `npm run seed:presentacion -- --yes` la
      vuelve a crear igual.

## Ajustes 5

- [ ] Existencias del punto: una fila por producto con sus condiciones, "Te costó", "Público" y
      "Tu precio". Al escribir sale en vivo cuánto ganas (o pierdes) por pieza y por todas;
      "Aplicar" lo guarda. Vacío y "Aplicar" regresa al público.
- [ ] Venta rápida en el punto: sugiere tu precio; cada línea dice "Ganas $X · te costó $Y" y abajo
      la ganancia de la venta. En la principal, el admin la ve contra el costo promedio (ventas no).
- [ ] Al cambiar de ubicación, la venta rápida empieza vacía.
- [ ] Tienda en línea: ya no pide precios; enseña el de la ubicación (el del punto o el directo) y
      eso mismo sale en la tienda pública. Se eligen las condiciones que ofrece (por ejemplo "Para
      piezas") y el público ve "Hay 5 (3 para piezas)".
- [ ] Tienda de un punto que nunca se guardó: al poner el nombre en el enlace y guardar, el enlace de
      arriba se actualiza sin recargar.
- [ ] Desplegar `firestore.rules` y `firestore.indexes.json` (precios del punto e índice nuevo).
- [ ] El encabezado muestra el nombre de la bodega en mayúsculas (no el nombre de quien la creó)
      para todos los que entran.
- [ ] Marca (sólo el dueño): "Cambiar nombre y enlace" revisa en vivo si el enlace está libre; al
      usar el cambio, el panel se abre en el nuevo enlace, el viejo sigue llegando y redirige, y la
      tarjeta dice que ya se usó. Un empleado ve el nombre nuevo en su selector de bodegas.
- [ ] Super admin → Bodegas → "Nombre": renombra sin gastar el cambio del dueño, o "Devolver cambio"
      para que el dueño lo vuelva a usar.

## Hotfix 1.0.1 · acceso desde una tienda ajena

- [ ] Con sesión abierta de otra bodega (super admin incluido), abrir la tienda de otra bodega →
      "Acceso del equipo": se queda en el login de esa bodega, con su marca, "Tienes la sesión
      abierta con …", "Entrar con otra cuenta" (vuelve al formulario sin sesión) e "Ir a mi bodega".
- [ ] Sin sesión, entrar como super admin desde el login de una tienda ajena: "Esta cuenta no
      pertenece a …" y se queda en ese login. Al entrar por `/login`, sigue entrando a la suya.
- [ ] Abrir otra bodega desde Administración: se ve la franja "Estás revisando … como super admin"
      con "Volver a mi bodega"; al salir y volver a entrar no regresa a esa bodega.
- [ ] Un usuario normal que entra por el login de una tienda donde no trabaja: se le cierra la
      sesión con "Esta cuenta no pertenece a …".
- [ ] Un miembro (por ejemplo la encargada del punto) entra por el login de su tienda y aterriza
      en su bodega.

## Cotización y tickets · un solo camino (30-nov-2026)

- [ ] Nueva cotización con más piezas de las que hay (o en una calidad sin existencias): arriba del
      resumen sale "Con lo que hay en … no alcanza", con lo que falta; deja emitirla. Al aprobar
      vuelve a salir el aviso de siempre.
- [ ] Ticket sin nada ligado → arrastrar a Entregado: pide "Vender y entregar"; al registrar la venta
      el ticket queda entregado con "Ver venta".
- [ ] Ticket con cotización emitida → Entregado: abre "¿Aprobar … y entregar T-…?". Si no alcanza o
      ya venció, no deja; si alcanza, aprueba, descuenta una sola vez y el ticket queda entregado.
- [ ] Ticket con cotización en borrador o rechazada → Entregado: explica qué falta y lleva a la
      cotización.
- [ ] Ticket con cotización: "Vender" ya no aparece y la venta normal con `?ticket=` no lo liga.
- [ ] Aprobar la cotización desde su detalle: el ticket muestra "Ver venta" y ya no ofrece venderlo.
- [ ] Cancelar un ticket con venta: no deja (primero la venta). Con cotización pendiente: se cancela
      y la cotización queda rechazada.
- [ ] Cancelar la venta de un ticket entregado: el ticket vuelve a "Listo para entregar", sin venta.
- [ ] Desplegar `firestore.rules` (entregar exige venta, cancelar no la admite).

## Super admin · eliminar cuentas y bodegas (30-nov-2026)

- [ ] Super admin → Cuentas → "Eliminar" en una cuenta que sólo trabaja en bodegas ajenas: el modal
      dice a qué bodegas pierde el acceso y el botón "Descargar y eliminar" sigue apagado hasta
      escribir su correo exacto (da igual mayúsculas). Al confirmar baja
      `runa-stock-cuenta-{usuario}-{fecha}.json` (en español, sin ids) y luego la borra: desaparece
      de Cuentas, del equipo de cada bodega y de Authentication (consola de Firebase).
- [ ] Sus ventas, cotizaciones y movimientos siguen en esa bodega con su nombre (Ventas, filtro por
      vendedor y el reporte por vendedor).
- [ ] Una cuenta con bodega propia (por ejemplo una de prueba que se registró sola y quedó "En
      revisión"): en Cuentas, "Eliminar" abre el modal de su bodega, que se confirma con su correo y
      lista qué cuentas se van con ella. Baja `runa-stock-{enlace}-{fecha}.json` y borra todo.
- [ ] Super admin → Bodegas → "Eliminar": se confirma con el enlace. "Cuentas que se eliminan" =
      dueño y gente que sólo trabajaba ahí; "Siguen en otra bodega" sólo la pierden (revisar que
      siguen entrando a la otra). Fotos y logo se borran de Storage; el enlace y el dominio quedan
      libres.
- [ ] Tu propia cuenta y la de otro super admin no tienen "Eliminar"; tu bodega tampoco.
- [ ] Cortar la red justo después de pulsar: si la descarga falla no se borra nada. Si el borrado
      falla a medias, la bodega sigue en la lista y volver a eliminarla termina el trabajo.

## Ajustes 10 · seed, cuentas y órdenes de compra (30-nov-2026)

- [ ] `npm run seed:presentacion -- --yes` deja siete puntos (Plaza, Mercado, Centro, Norte, Sur,
      Tianguis del Domingo y Universidad) y una cuarta cuenta,
      `seed-presentacion-varios@example.com` (Lalo): admin en Punto Centro, ventas en Punto Mercado y
      operaciones en Punto Norte. En Equipo sale con sus tres ubicaciones y su rol en cada una; al
      entrar con ella, el selector de ubicación muestra los tres puntos y el menú cambia según el
      rol de cada uno.
- [ ] Equipo → Invitar: con los siete puntos salen el buscador de ubicaciones, "Sólo con acceso" y
      "A todos los puntos"; la lista tiene su propio scroll y el botón Invitar sigue a la vista.
- [ ] Compras: hay dos órdenes de "Steren Mayoreo" con "Caja surtida Steren", productos todos
      distintos. La #1 está cerrada y prorrateada (con una pieza de merma y una para piezas). La #2
      está recibiéndose: tiene piezas por revisar (no están en el inventario), unas ya clasificadas
      (sí están y se venden) y sin prorratear.
- [ ] Reportes → Merma: salen filas por proveedor (también Steren Mayoreo) con lo que llegó como
      merma y las bajas: tazas rotas, vasos estrellados, lámparas mojadas por la gotera, un cable
      perdido en Punto Plaza y una bocina desarmada. En Inventario, "Lámpara LED de escritorio
      blanco" y "Foco LED 9 W luz cálida" tienen piezas en Merma.
- [ ] Quién me debe: por omisión sólo salen los puntos que deben (Plaza, Mercado, Norte y Centro).
      El filtro cambia a "Los que no deben" (Sur, Tianguis y Universidad) o "Todos". El buscador
      encuentra por nombre del punto o del encargado. "Ordenar" por mayor saldo, más días sin pagar
      (Norte arriba, con saldo en 31–60 días) o nombre. Las columnas dicen "0–30 días", etc., y
      "¿Cómo leo los días?" explica que es antigüedad del cargo, no mes del calendario. El CSV baja
      lo que se ve.
- [ ] Tienda en línea (admin de la principal): arriba sale "Claro u oscuro"; al cambiarlo se guarda
      solo y la tienda pública (de la bodega y de un punto) cambia. En Marca ya no está ese campo y
      guardar la marca no lo regresa a como estaba. Ventas de la principal o la gente de un punto no
      ven ese selector.
- [ ] Orden de compra abierta: arriba de las líneas sale "¿Cuándo entra al inventario?" (contar no
      mete, clasificar sí, prorratear reparte el costo, cerrar sólo pone candado) y lo que falta
      para cerrarla. Cuando no falta nada dice que ya se puede cerrar. En una cerrada no sale. El
      diálogo de "Cerrar orden" dice que cerrar no mete nada al inventario.
- [ ] Conteo entre varios: abrir "Contar y revisar" de la misma orden en dos teléfonos (dueño y
      Toño). Escanear en los dos: el número sube en ambos al momento. Mientras uno escribe un número a
      mano, el otro escanea: al guardar, se suma la diferencia que escribió y no se pierde lo que el
      otro contó. Debajo de cada producto sale "Contaron: Toño 3 · Dueño 2" (y "quitó" si alguien
      corrigió para abajo). Clasificar no borra esa línea. En la caja surtida Steren #2 del seed ya
      sale.

## Fase 2 · errores a Error Reporting y correos (30-nov-2026)

- [ ] Ya desplegado: `/admin` → Pruebas → "Probar registro de errores". En 1 o 2 minutos, Google
      Cloud → Error Reporting muestra dos grupos con la misma marca `prueba-…`: uno en
      `runa-stock-server` y otro en `runa-stock-web`, con la versión del release.
- [ ] En Error Reporting, activar notificaciones (campana → correo) y ver que llegue el aviso de un
      error nuevo.
- [ ] Una pantalla que truena muestra "Algo salió mal" con un código y botón "Reintentar" (en vez de
      la pantalla genérica), y el error aparece en Error Reporting.
- [ ] Con el secreto `RESEND_API_KEY` cargado en la consola de App Hosting: "Mandarme un correo de prueba" llega a tu correo desde
      "Runa Stock" <stock@runaforge.app>. Sin el secreto dice que falta la llave.
- [ ] Invitar a alguien: el aviso dice "le mandamos un correo"; le llega "Te invitaron a {bodega}"
      desde "{bodega} vía Runa Stock", y si contesta, la respuesta te llega a ti.
- [ ] Aprobar una bodega nueva desde `/admin`: al dueño le llega "{bodega} ya está activa" con el
      enlace a su bodega.
- [ ] `/admin` → Pruebas → "Probar Firestore": dice "Respondió en N ms".
- [ ] Términos versión `2026-12-01.3`: al entrar, cualquier cuenta vuelve a ver la pantalla de
      aceptar; los términos (§4 y §5) y el aviso (§2, §3, §4 y §7) mencionan el registro de errores
      en Google Cloud y a Resend.
- [ ] Sin `EMAIL_DAILY_LIMIT_PER_WORKSPACE` no hay tope; con `"2"`, la tercera invitación del día
      dice que no se pudo mandar el correo.
- [ ] `/admin` → Pruebas → correo: el selector manda cada plantilla (básico, invitación, bodega
      aprobada, pedido recibido, listo y cancelado) sólo a tu correo, con asunto `[Prueba] …` y la
      marca de tu bodega: su nombre, el título de su tienda en el remitente, su enlace y, al
      contestar, su correo de contacto (Ajustes → PDF).
- [ ] Con las reglas desplegadas, pedir en la tienda con "Correo (opcional)": llega "Recibimos tu
      pedido …" desde "{tienda} vía Runa Stock", con lo pedido, el total aproximado y "Ver mi
      pedido". Contestarlo llega al correo público de la bodega (Ajustes → PDF).
- [ ] Mover ese ticket a "Listo": llega "Tu pedido … está listo". Cancelarlo (otro ticket): llega
      "Tu pedido … se canceló". "Preparando" y "Entregado" no mandan nada, y repetir el movimiento
      no manda otro.
- [ ] Pedir sin correo: no llega nada y el ticket se crea igual. Un correo mal escrito no deja
      enviar el pedido.
- [ ] En el tablero de tickets, la tarjeta muestra el correo (enlace `mailto:`) y "Guardar
      cliente" abre Clientes con nombre, teléfono y correo ya llenos.
- [ ] Aviso de privacidad §5 menciona el correo opcional de quien pide y los avisos del pedido.

## 1.1.6 · Datos de contacto por punto (30-nov-2026)

- [ ] Desplegar reglas (`firebase deploy --only firestore:rules`).
- [ ] Como admin de un punto, Ajustes → "Contacto en PDF": los campos vacíos muestran "De la
      bodega: …". Guardar teléfono y correo del punto.
- [ ] Como dueño, en ese punto, la pestaña se ve pero los campos no se editan ("los llena el admin
      de este punto").
- [ ] Nota de venta y cotización de ese punto: el encabezado trae el teléfono y correo del punto;
      lo que quedó vacío sale de la bodega. En la principal no cambia nada. Las remisiones siguen
      con los datos de la bodega.
- [ ] Pedido en la tienda del punto con correo: el seguimiento y su PDF muestran el contacto del
      punto, y al contestar el correo del pedido la respuesta llega al correo del punto.
- [ ] Guía → "Documentos PDF y datos de contacto" explica bodega vs. punto; el botón de ayuda de
      Documentos PDF abre esa página.

## Raíz del dominio propio y ruta de la tienda (1-dic-2026)

Los cambios en el dominio tardan hasta un minuto en verse (caché del ruteo).

Para probarlo en local sin dar de alta un dominio: `NEXT_PUBLIC_DEV_DOMAINS="demo.localhost=seed-presentacion"`
en `.env.local`, `npm run dev` y abrir `http://demo.localhost:3000` (sólo en desarrollo).

- [ ] Tienda principal cerrada: `https://{dominio}/` abre el inicio de sesión con la marca de la
      bodega (la URL se queda en la raíz). `/login`, `/p/{punto}` y `/pedido/…` siguen igual.
- [ ] Abrirla y guardar: `https://{dominio}/` vuelve a ser la tienda, con "Iniciar sesión" arriba.
- [ ] Tienda en línea (principal): bajo el interruptor, el texto explica qué ve el dominio cerrada y
      abierta. El campo "Ruta en tu dominio" sólo aparece si la bodega tiene dominio activo.
- [ ] Poner `tienda` y guardar: `https://{dominio}/tienda` es la tienda y `https://{dominio}/` el
      inicio de sesión, abierta o cerrada. Enlaces de tu tienda muestra los dos enlaces del dominio.
- [ ] Con ruta: la tienda (principal y de los puntos) ya no enseña "Iniciar sesión"; sin ruta sí.
- [ ] El inicio de sesión de la bodega dice "Acceso del personal · Sólo para el equipo de {bodega}.
      Si vienes a comprar, no necesitas cuenta."
- [ ] `login`, `p` o `pedido` como ruta: no deja guardar ("Esa ruta ya la usa el sistema").
- [ ] Con la ruta ya guardada, cambiarla o borrarla y guardar pide confirmación ("Los enlaces que
      ya compartiste con /tienda dejarán de llevar a la tienda"). Cancelar no guarda nada; guardar
      sin tocar la ruta no pregunta.
- [ ] Borrar la ruta y guardar: todo vuelve a como estaba (tienda en la raíz si está abierta).
- [ ] En la plataforma (`stock.runaforge.app/{enlace}`) nada cambia: la tienda cerrada muestra su
      aviso.

## 1.1.10 · Vista previa al compartir el dominio con la marca de la bodega (1-dic-2026)

Los metadatos se guardan hasta un minuto por instancia. WhatsApp guarda la vista previa de cada
URL: lo que ya se compartió no cambia; para ver la nueva, compartir con un parámetro
(`https://{dominio}/?v=2`). Facebook: https://developers.facebook.com/tools/debug/ ("Volver a
extraer").

- [ ] Compartir `https://{dominio}/` por WhatsApp: título = nombre de la bodega, sin "Runa Stock".
      Texto: "Consulta los productos de {bodega} y haz tu pedido en línea." (tienda abierta) o
      "Sitio de {bodega}: acceso para su equipo de trabajo." (cerrada).
- [ ] Con logo en Marca, la vista previa lleva el logo (si WhatsApp no pinta el WebP, queda sin
      imagen pero con título y texto; la 1.2.0 trae un PNG).
- [ ] La pestaña del navegador en la raíz y en `/login` del dominio dice sólo el nombre de la
      bodega; en el panel, "Inicio · {bodega}", "Ventas · {bodega}", etc.
- [ ] iOS, "Agregar a inicio" desde el dominio propone el nombre de la bodega.
- [ ] `stock.runaforge.app/login` y la landing siguen diciendo Runa Stock.

## 1.2.0 · App de la bodega en su dominio y "Powered by Runa Stock" (1-dic-2026)

Los cambios tardan hasta un minuto (caché del ruteo por dominio). Una app ya instalada en iOS no
cambia: hay que quitarla y volver a agregarla. Android y Chrome la actualizan solos en un día o
pidiendo confirmación.

- [ ] Marca → "App en tu dominio": subir una imagen cuadrada. Se ven dos vistas (cuadrada y
      redonda) antes de guardar. Con menos de 512 px avisa que se verá borrosa y deja seguir.
- [ ] Imagen con fondo de color: el redondo continúa ese color en las orillas. Transparente: blanco.
- [ ] Guardar. En `https://{dominio}/`: el ícono de la pestaña es el de la bodega;
      `https://{dominio}/manifest.webmanifest` trae su nombre, sus colores y `/api/brand/…`.
- [ ] Instalar desde el dominio en Android (Chrome → Instalar app): ícono y nombre de la bodega.
      En iPhone (Compartir → Agregar a inicio): ícono y nombre de la bodega.
- [ ] La app instalada abre el login de la bodega; mientras carga, abajo dice "Powered by Runa
      Stock". El enlace abre `stock.runaforge.app`.
- [ ] "Nombre de la app" con más de 12 letras: avisa que el teléfono lo corta.
- [ ] Quitar el ícono y guardar (sin nombre): el dominio vuelve a los íconos y manifiesto de Runa
      Stock.
- [ ] Sólo nombre, sin ícono: la app instalada usa ese nombre con el ícono de Runa Stock.
- [ ] Tienda (principal y de punto) y seguimiento de pedido: "Powered by Runa Stock" al pie.
- [ ] Vista previa por WhatsApp con ícono subido: sale el ícono (PNG) en vez del logo.
- [ ] `stock.runaforge.app`: favicon, manifiesto e ícono de la app siguen siendo de Runa Stock.
- [ ] Notificación push en la app de la bodega: el ícono es el suyo.

## 1.2.1 · Vista previa de WhatsApp en el dominio propio (1-dic-2026)

En App Hosting la página llegaba con los metadatos dentro del `<body>` y WhatsApp sólo enseñaba el
dominio. Ahora `src/proxy.ts` le responde a los lectores de vista previa un HTML corto con todo en
el `<head>`.

- [ ] `curl.exe -s -A "WhatsApp/2.23.20.0 A" https://{dominio}/` devuelve un HTML corto que empieza
      con `<title>{bodega}</title>` y los `og:*`.
- [ ] Compartir `https://{dominio}/?v=3` por WhatsApp: título y texto de la bodega (con imagen si
      tiene logo o ícono de la app).
- [ ] `stock.runaforge.app/{enlace}` compartido también sale con la bodega; `stock.runaforge.app`
      sigue con Runa Stock.
- [ ] Abrir el dominio en el navegador: la página es la de siempre.

## 1.2.2 · Título de la bodega en el `<head>` sin depender del agente (1-dic-2026)

La 1.2.1 no bastó: en App Hosting el agente "WhatsApp/… W" queda en el log del balanceador pero no
le llega a la app. Ahora `src/proxy.ts` marca las páginas públicas de la bodega y Next las sirve con
los metadatos en el `<head>` para cualquier agente. La respuesta trae `x-runa-agent` con el agente
que vio la app (diagnóstico).

- [ ] `curl.exe -s -D h.txt -o p.html https://{dominio}/`: en `p.html`, `<title>{bodega}</title>`
      aparece antes de `</head>`. En `h.txt`, `x-runa-agent` dice qué agente llegó.
- [ ] Compartir `https://{dominio}/?v=5` por WhatsApp Web y desde el teléfono: título y texto de la
      bodega.
- [ ] El panel (`/{enlace}/inicio`) y la landing cargan igual que antes.

## 1.2.3 · Descripción al compartir el enlace (1-dic-2026)

La descripción de la vista previa ya no cambia según la tienda esté abierta o cerrada: por omisión
es "Sitio oficial de {bodega}." y en Marca → "Al compartir tu enlace" la bodega escribe la suya
(160 letras como máximo), con una tarjeta de ejemplo como la de WhatsApp.

- [ ] En Marca, el campo vacío enseña el texto general de ejemplo y la tarjeta lo usa.
- [ ] Escribir una descripción: la tarjeta cambia al momento; el contador llega a 160 y no pasa.
- [ ] Guardar y, un minuto después, `curl.exe -s https://{dominio}/ -A WhatsApp` trae la nueva en
      `og:description`. Compartir `https://{dominio}/?v=6` por WhatsApp y verla.
- [ ] Borrar la descripción y guardar: vuelve a "Sitio oficial de {bodega}.".
- [ ] Con dominio propio, la tarjeta enseña el dominio; sin él, `stock.runaforge.app/{enlace}`.

## Logo sin transparencia en correos y vista previa (1-dic-2026)

Un logo PNG con fondo transparente y trazos negros llegaba al correo de pedido como un rectángulo
negro: el logo se guarda en WebP con transparencia, Outlook no sabe WebP y varios clientes de
correo (y WhatsApp/Facebook en la vista previa) rellenan lo transparente de negro. Ahora, al
guardar Marca, se genera además un **logo plano** (PNG sin transparencia: sobre blanco, u oscuro
con margen si el logo es claro) que es el que va en los correos y en la vista previa del enlace. La
tienda, el login y los PDF siguen con el logo original.

- [ ] Marca → subir un logo PNG transparente con trazos negros y guardar. En Storage, en
      `workspaces/{wid}/branding/`, aparece un segundo PNG (el plano) y `theme.logoFlatUrl` en la
      bodega.
- [ ] Hacer un pedido en la tienda con correo: el logo llega con fondo blanco, no negro (Gmail y
      Outlook).
- [ ] Bodega con logo guardado antes de este cambio: abrir Marca y pulsar Guardar sin tocar nada;
      se genera el plano y el siguiente correo ya lleva el logo (antes de guardar sale el nombre).
- [ ] Logo blanco sobre transparente: en el correo va sobre una placa oscura y se lee.
- [ ] Quitar el logo y guardar: se borran el original y el plano; el correo lleva el nombre.
- [ ] Con ícono de la app, la vista previa en WhatsApp usa el ícono con fondo (el redondo de
      Android), no el transparente. Sin ícono, el logo plano.

## 1.2.5 · Extras del dominio propio a la vista (1-dic-2026)

"App en tu dominio" sólo aplica con dominio propio (en la plataforma la app es la de Runa Stock):
sin dominio, la sección queda deshabilitada con el aviso del extra. "Al compartir tu enlace" sigue
habilitada (funciona también con `stock.runaforge.app/{enlace}`) y avisa del extra.

- [ ] Bodega sin dominio: en Marca, "App en tu dominio" con el aviso, "Subir ícono" y el nombre
      deshabilitados; "Al compartir tu enlace" editable con la nota del dominio.
- [ ] Bodega con dominio activo (CDR): las dos secciones como antes, sin avisos.
- [ ] Tienda en línea en la principal sin dominio: la nota del extra bajo "Tienda abierta/cerrada".
- [ ] Landing: la tarjeta "Tu marca, en tu dominio". Guía → Marca: "Dominio propio" y "Al
      compartir tu enlace".

## 1.2.6 · Extras del dominio bloqueados sin dominio y recuadros (1-dic-2026)

En Marca, "Tu dominio propio" junta la app instalable y "Al compartir tu enlace". En Tienda en
línea, la ruta en el dominio pasa al recuadro de tienda abierta/cerrada. Sin dominio propio activo
todo se ve deshabilitado con el aviso del extra, y el servidor tampoco lo guarda
(`workspaceHasDomain`).

- [ ] Bodega sin dominio: en Marca, ícono, nombre de la app y descripción deshabilitados, un solo
      aviso arriba. Guardar colores sigue funcionando.
- [ ] Sin dominio, habilitar a mano la descripción en el navegador (DevTools) y guardar: no cambia
      (`theme.shareDescription` en Firestore se queda igual). Lo mismo con la ruta de la tienda.
- [ ] Sin dominio, en Tienda en línea (principal): la ruta se ve deshabilitada bajo el interruptor.
- [ ] CDR (con dominio): todo editable como antes; la ruta junto al interruptor con su explicación.
- [ ] En local, con `NEXT_PUBLIC_DEV_DOMAINS` la bodega de prueba cuenta como con dominio.

## Fase 17 · Datos de pago y referencia en pagos (1-dic-2026)

Cada ubicación publica sus datos de pago (CLABE, tarjeta, link propio) en Ajustes → Cobro y el
cliente los ve en el seguimiento cuando su ticket ya es venta o cotización con saldo. Los pagos
llevan referencia opcional. Runa Stock no recibe ni verifica dinero.

- [ ] Desplegar reglas (`firebase deploy --only firestore:rules`): `paymentDetails`,
      `paymentStatus` y la bandera nueva en `appConfig/featureFlags`.
- [ ] Al entrar, todas las cuentas vuelven a aceptar términos (versión `2026-12-01.4`) y la
      cláusula nueva está en Términos § 6.
- [ ] `/admin` → banderas: aparece "Datos de pago", encendida. Apagarla en una bodega quita la
      pestaña Cobro y "Cómo pagar" del seguimiento; la referencia en pagos sigue.
- [ ] Admin de un punto, Ajustes → Cobro: escribir una CLABE con un dígito cambiado avisa "el
      dígito verificador no cuadra" y no guarda; con la correcta dice "CLABE válida". Un link
      `http://` no pasa. Encender "Mostrar al cliente" sin beneficiario o sin ningún medio no pasa.
- [ ] Como dueño, en ese punto: Cobro sólo dice "Datos de pago: Sí/No", sin CLABE. Como admin de
      la principal en el punto, igual (no puede editarlos).
- [ ] Ventas del punto: ve los datos con botón copiar, sin poder editarlos.
- [ ] En la principal, el dueño o su admin los editan.
- [ ] Ticket nuevo de la tienda: el seguimiento no muestra "Cómo pagar". Venderlo con anticipo:
      el seguimiento muestra el saldo (no el total estimado), los datos, "copiar CLABE" y "usa el
      folio T-… como concepto". Con cotización en borrador no sale; al emitirla, sí.
- [ ] Registrar el resto del pago: el seguimiento cambia a "Pagado". Cancelar el ticket o la venta:
      ya no sale nada.
- [ ] Tablero de Tickets: el ticket con venta dice "Por cobrar $X" o "Pagado". Con saldo y datos
      publicados, "Compartir datos de pago" → WhatsApp abre el chat del cliente con monto, datos,
      concepto y enlace; "Copiar mensaje" lo copia.
- [ ] Referencia: en venta rápida, venta normal (con cobro), abono y pago de cotización, el campo
      "Referencia (opcional)" sale con tarjeta, transferencia u otro, no con efectivo. Se ve en el
      detalle ("Ref. …"), en el PDF de la nota y de la cotización, y Ventas la encuentra en el
      buscador. Al aprobar una cotización, la referencia de su anticipo pasa a la venta.
- [ ] Exportar la bodega: los pagos traen la columna `referencia`.
- [ ] Guía → "Datos de pago" explica qué ve el cliente, revisar el depósito antes de registrar y que
      Runa Stock no verifica nada; el botón de ayuda de Cobro abre esa página.
- [ ] Con la bodega de presentación, sin tocar tu usuario: `npm run seed:presentacion -- --yes` la
      borra y la vuelve a crear con todo esto:
  - Datos de pago: la principal y Plaza los muestran (Plaza con tarjeta); Mercado los tiene
    guardados pero apagados; Norte y los demás puntos no tienen.
  - Pedro Salas (principal): venta con anticipo → "Cómo pagar" con el saldo.
  - Rosa Villa (principal): cotización emitida con anticipo → "Cómo pagar" con el saldo.
  - Lucía Ortega (Plaza): venta sin pago → "Cómo pagar" con CLABE y tarjeta.
  - Jorge Ríos (Plaza): venta pagada con tarjeta (ref. MP-730415) → "Pagado".
  - Elena Cruz (Mercado): venta con saldo y datos apagados → sin "Cómo pagar".
  - Carla Méndez (principal): ticket nuevo sin venta → sin "Cómo pagar".
  - Ventas con tarjeta o transferencia traen referencia (MP-…, SPEI …): búscalas en Ventas.

## Tickets por ubicación: la principal no ve los de los puntos (1-dic-2026)

Cada ubicación, la principal incluida, es independiente: sólo ve, mueve, cancela y vende sus
propios tickets. Antes el tablero de la principal juntaba los de todas las tiendas.

- [ ] Desplegar reglas (`firebase deploy --only firestore:rules`).
- [ ] En la principal (dueño o admin), Tickets sólo muestra los pedidos de la tienda de la bodega;
      el contador del menú y el inicio cuentan sólo esos. T-T6PRES (Mercado) ya no aparece.
- [ ] Cambiando a Punto Mercado (como dueño), ahí sí aparece T-T6PRES y se puede mover.
- [ ] Un admin de la principal sin acceso a Mercado no lo ve en ningún lado.

## Fase 18 · Cobro en línea con Mercado Pago, piloto (1-dic-2026)

Cada ubicación conecta su propia cuenta de Mercado Pago y manda enlaces de pago por el saldo de una
venta o cotización. El dinero cae directo en su cuenta; Runa Stock sólo asienta lo que Mercado Pago
confirma (abono "En línea" con el id del pago como referencia). La bandera nace **apagada**.

Antes del piloto (lo del titular, ver runbook § 7.2):

- [ ] Aplicación en Mercado Pago, variables en App Hosting (`MP_CLIENT_ID`, `MP_CLIENT_SECRET`,
      `MP_WEBHOOK_SECRET`, `PAYMENTS_TOKEN_KEY`) y release.
- [ ] Desplegar reglas (`firebase deploy --only firestore:rules`): `paymentAccounts`,
      `paymentEvents`, `paymentSecrets`, `oauthStates`, `paymentIntents` y las banderas nuevas.
- [ ] Al entrar, todas las cuentas vuelven a aceptar términos (versión `2026-12-01.5`): Términos § 6
      y Privacidad § 2 y § 4 mencionan Mercado Pago.

Piloto (§ 9.7 del análisis):

- [ ] `/admin` → banderas: "Cobro en línea" en **Sólo piloto**; agregar tu bodega y
      `seed-presentacion`. Otra bodega no ve nada (ni en Ajustes → Cobro ni en ventas).
- [ ] En `/admin` → bodegas → banderas de una bodega piloto, ponerle "Apagado" gana sobre el
      piloto.
- [ ] Admin de la principal → Ajustes → Cobro → "Conectar Mercado Pago": te manda a Mercado Pago,
      autorizas con tu cuenta (o un usuario de prueba) y vuelves con "Cuenta conectada". La tarjeta
      dice con qué cuenta. Cancelar en Mercado Pago regresa con un aviso, sin conectar.
- [ ] Como dueño en un punto: Cobro sólo dice "Cobra en línea: Sí/No"; no puede conectar ni ver la
      cuenta del punto. Ubicaciones muestra la insignia "Cobra en línea" donde aplica.
- [ ] Venta con saldo en la principal → "Cobrar en línea": el monto propone el saldo; más que el
      saldo o menos de $10 no deja. "Generar enlace" → copiar o mandar por WhatsApp. El botón
      cambia a "Enlace de pago $X" con vencimiento a 48 h; pedirlo otra vez por el mismo monto
      regresa el mismo enlace.
- [ ] Pagar el enlace (usuario de prueba o un cobro real chico): al volver, el seguimiento dice
      "Recibimos tu pago" y en segundos "Pagado". La venta tiene el abono "En línea" con la
      referencia del pago y llega el aviso push "Pago en línea". El dinero aparece en tu cuenta de
      Mercado Pago, no en la de Runa Stock.
- [ ] Pago rechazado: el seguimiento dice "El pago no pasó" y la venta no cambia.
- [ ] Cotización emitida con anticipo en línea: el abono queda en la cotización y pasa a la venta al
      aprobarla. Aprobada, "Cobrar en línea" cobra sobre su venta.
- [ ] Ticket de la tienda con venta o cotización: el tablero muestra "Cobrar en línea" o "Enlace de
      pago" debajo de "Por cobrar"; el seguimiento del cliente muestra "Pagar $X en línea" arriba
      de los datos de pago.
- [ ] Cancelar la venta (o rechazar o descongelar la cotización) con un enlace abierto: el enlace
      desaparece. Si el cliente paga de todos modos, la venta muestra el aviso "Llegó un pago en
      línea a algo que ya estaba cancelado".
- [ ] Reembolsar desde tu cuenta de Mercado Pago: la venta muestra un abono negativo "En línea" y
      el aviso de reembolso; la venta no se cancela sola.
- [ ] Desconectar la cuenta (confirmación): ya no sale "Cobrar en línea"; un pago que llegue
      después de un enlace viejo se sigue registrando.
- [ ] Quitarle el rol de admin a quien conectó un punto, o archivar el punto: la cuenta se
      desconecta sola.
- [ ] Sin problemas: pasar la bandera a "Encendido".
- [ ] Con la bodega de presentación: `npm run seed:presentacion -- --yes` la deja en el piloto (sólo
      falta la bandera global en "Sólo piloto") con Punto Plaza conectado al simulador
      ("Pago de prueba", `punto.plaza@example.com`). Entra como Mónica (Plaza):
  - Sofía Luna (T-T7PRES): tablero con "Enlace de pago"; su seguimiento muestra "Pagar $X en
    línea". En local (`npm run dev`) el enlace abre la caja simulada: "Pagar" lo asienta y regresa
    con "Recibimos tu pago" → "Pagado".
  - Mario Gil (T-T8PRES): venta pagada en línea, abono "Pago de prueba" con referencia
    `SIM-1000001`; el seguimiento dice "Pagado".
  - Venta de mostrador con `SIM-1000002`: abono y abono negativo (reembolso de la mitad) y el aviso
    de reembolso.
  - Venta de mostrador con `SIM-1000003`: efectivo más el pago completo en línea y el aviso de
    "pagaron de más".
  - La principal no está conectada: ahí se prueba conectar tu Mercado Pago (o el simulador en
    local).

## Fase 18.4 a 18.6 · Envíos, cobro al pedir y guía (2-dic-2026)

Todo va con la bandera de cobro en línea (en piloto, sólo las bodegas piloto). Se prueba con el
simulador en local o con usuarios de prueba de Mercado Pago (runbook § 7.2).

- [ ] Ajustes → **Entrega** (admin o ventas de la ubicación): recoger y envío con costo fijo,
      gratis desde un monto o "se cobra aparte"; no deja guardar sin ninguna forma ni sin costo.
- [ ] Tienda con envío: el carrito pide recoger o envío y la dirección; muestra productos, envío
      y total. Si alguien cambia el precio en el navegador, el ticket sale con el de la vitrina.
- [ ] Tablero: el pedido con envío muestra costo, dirección y "Paquetería y guía"; al guardar la
      guía, el seguimiento del cliente la muestra y, en "Listo", dice "En camino".
- [ ] Registrar la venta de un ticket con envío: la línea "Envío" viene llena con su costo; en
      Reportes el envío sale aparte y no suma a la utilidad por producto.
- [ ] Ajustes → Cobro → **¿Cuándo se cobra?** (sólo admin): "Al pedir" cambia el botón de la tienda
      a "Pagar $X" y lleva a Mercado Pago (o a la caja simulada).
- [ ] Pagado al pedir: al volver, "Confirmando tu pago" y luego el pedido pagado; en el tablero
      nace con su venta ("Tienda en línea"), el abono "En línea" y el aviso push; llega el correo
      al cliente si dejó.
- [ ] Con "Aceptar OXXO y efectivo": pagar en OXXO deja el ticket "Esperando pago (OXXO)" (no se
      puede ligar a mano a una venta); pagado, se vende solo; vencido, se cancela solo con aviso.
- [ ] Sin existencia al aprobarse: la venta se hace igual con el aviso en la venta y el ticket.
- [ ] Guía: con la bandera en piloto, `/guia` no lista "Cobro en línea con Mercado Pago" y
      `/guia/cobro-en-linea` da 404; en el panel, "Cómo funciona" (Cobro) y la ayuda de Cobro y
      Entrega sí la muestran. En **Encendido**, aparece en la guía y en la landing (sección y
      renglón) en un minuto.
- [ ] Exportar la bodega: sale "cobroEnLinea" por ubicación (sin tokens) y la entrega de pedidos y
      tiendas.
- [ ] `npm run seed:presentacion -- --yes`, como Mónica (Plaza): Valeria Cruz (envío pagado al
      pedir, "Listo" con guía Estafeta), Jorge Peña ("Esperando pago (OXXO)") y el seguimiento de
      Ana Soto ("Confirmando tu pago"; sin ticket todavía). Ajustes → Entrega y Cobro de Plaza ya
      configurados.
- [ ] Una cuenta conectada al simulador (Plaza de `seed-presentacion`) muestra "Esta conexión es del
      simulador de pruebas" y el botón "Conectar Mercado Pago": al conectar, conserva "¿Cuándo se
      cobra?" y OXXO.

## Fase 19 · Módulos por cuenta (2-dic-2026)

- [ ] Super admin → Cuentas → **Módulos** de la cuenta de `seed-presentacion`: apagar Cotizaciones
      con un motivo. Con esa cuenta, Cotizaciones desaparece del menú (lateral, hamburguesa y barra
      inferior) y de Inicio; abrir `/…/cotizaciones` a mano enseña "Cotizaciones está en
      mantenimiento para tu cuenta" con el motivo. Otra cuenta de la misma bodega sigue igual.
- [ ] Con Ventas apagado a la cuenta, desaparece el botón de venta rápida y "Registrar venta"
      responde que está en mantenimiento; Reportes sigue mostrando las ventas.
- [ ] Tickets apagado a la cuenta: no le llega el aviso push de pedido nuevo.
- [ ] En tu cuenta de super admin, **Apagar todo** y guardar: al entrar vas directo a Super admin
      y el menú sólo muestra Super admin. "Abrir todo" lo regresa.
- [ ] Apagar Inicio a una cuenta: al iniciar sesión entra al primer módulo de su menú.
- [ ] La tabla de Cuentas marca "N apagados" en quien tiene módulos apagados.
- [ ] Bandera de bodega apagada (p. ej. Ventas en Super admin → Bodegas → Módulos): abrir
      `/…/ventas` a mano ya no enseña la pantalla, dice "Ventas está apagado" (antes abría).

## 1.2.12 · Aviso para instalar la app (2-dic-2026)

Para que vuelva a salir en un equipo donde ya lo descartaste: borra la llave
`runa-stock:pwa-install` del almacenamiento local (o usa una ventana de incógnito en Android).

- [ ] Android, Chrome, sin la app instalada: entra al panel; a los ~7 s sale "Instala Runa Stock"
      arriba de la barra inferior y del botón de venta rápida. **Instalar** abre el diálogo de
      Chrome y la app queda en la pantalla de inicio. Al abrirla desde ahí ya no sale el aviso.
- [ ] **Ahora no**: no vuelve al recargar ni al día siguiente (vuelve en 14 días).
- [ ] iPhone, Safari: sale con los pasos (Compartir → Agregar a inicio). Seguirlos instala la app;
      **Ya la tengo** lo quita para siempre en Safari. Dentro de la app instalada no sale.
- [ ] Dominio de una bodega con app propia (p. ej. stock.cdr-store.mx): el aviso dice el nombre de
      su app y trae su ícono.
- [ ] Computadora con Chrome: sale en la esquina inferior derecha, arriba de "Venta rápida".
- [ ] La tienda en línea no enseña el aviso.

## Fase 20 · WhatsApp pulido (3-dic-2026)

Antes del release: `firebase deploy --only firestore` (reglas nuevas de `messageSettings`,
`sharedDocs` y `whatsappOptIn`).

- [ ] Detalle de una venta con cliente y teléfono, en Android: **WhatsApp** abre el chat del
      cliente con la nota escrita y el renglón "Aquí la ves y la descargas: …". El enlace abre una
      página con la marca de la bodega, folio, fecha, artículos, total, IVA, pagos y "Por pagar" o
      "Pagada", sin costos, sin notas y sin quién vendió. **Descargar PDF** baja la nota (sin logo
      ni "Atendió").
- [ ] Lo mismo en iPhone (Safari y la app instalada) y en la computadora (WhatsApp Web o de
      escritorio). Un número guardado como `521 55…` abre el chat correcto.
- [ ] Venta sin teléfono: WhatsApp pide elegir el contacto y el mensaje va igual.
- [ ] Fila de la tabla de Ventas y de Cotizaciones (botón chico): el primer toque en una venta que
      nunca se mandó abre WhatsApp (puede tardar un segundo) con el enlace; el navegador no lo
      bloquea.
- [ ] Cotización en borrador: no hay botón WhatsApp. Emitida: el mensaje trae la vigencia y el
      enlace; la página dice "Vigente hasta…" y las condiciones. Vencida, la página lo avisa.
- [ ] Bajo el encabezado del detalle sale "Último envío por WhatsApp: nota, 3 dic 2026 15:10 ·
      Nombre" después de mandarla. **Copiar enlace** lo copia.
- [ ] Como admin: **Revocar enlace** pide confirmar; después el enlace viejo da "no existe" y el
      siguiente envío lleva uno nuevo. Ventas no ve "Revocar enlace".
- [ ] El enlace de una bodega abierto con el `/enlace` de otra bodega da "no existe". Con la bodega
      suspendida, tampoco abre.
- [ ] En el dominio propio (stock.cdr-store.mx) el enlace sale con ese dominio y abre.
- [ ] **Ajustes → Mensajes** (admin de la principal): seis textos, variables que se insertan donde
      está el cursor, vista previa con datos de ejemplo, "Usar el texto de siempre" y Guardar.
      Cambiar el de la nota y mandarla: llega el texto nuevo.
- [ ] En un punto, su admin cambia sus mensajes; el dueño ve el aviso de que sólo los cambia el
      admin del punto. Ventas no ve la pestaña.
- [ ] Un texto propio con `{precio}` (no existe) se ve tal cual en la vista previa.
- [ ] Enlace de pago (Mercado Pago) sin teléfono del cliente: "Mandar por WhatsApp" ya aparece y
      deja elegir el contacto; con teléfono abre su chat. Usa el texto de "Enlace de pago".
- [ ] Ticket: tocar el teléfono del cliente abre WhatsApp con el aviso de Mensajes y el enlace de
      seguimiento. "Compartir datos de pago" usa el texto de "Datos de pago" con el nombre.
- [ ] Ficha del cliente en una venta o cotización: **Contactar por WhatsApp** usa el "Saludo al
      cliente" ("…por tu compra V-0012").
- [ ] Vista previa del PDF en la computadora: sin botón Compartir y con el aviso "Desde aquí no se
      puede adjuntar el PDF directo a WhatsApp…". En el teléfono, Compartir sigue y no hay aviso.
- [ ] Tienda en línea: la casilla "Quiero recibir avisos de mi pedido por WhatsApp" viene sin
      marcar. Marcada, el ticket guarda `whatsappOptIn: true` (con y sin cobro al pedir); sin
      marcar, el ticket no lo trae.

## Fase 21 · Cobro en mostrador con Point Smart (3-dic-2026)

Antes del release: `firebase deploy --only firestore` (regla nueva de `paymentTerminals`). Con la
Point Smart 2 de Charly y la bandera de cobro en línea encendida para su bodega. El webhook de la
aplicación de Mercado Pago ya escucha el tema "Order": no hay que tocarlo.

- [ ] En la app de Mercado Pago, la terminal está asignada a una sucursal y una caja.
- [ ] **Ajustes → Cobro → Terminal Point Smart** (admin de la ubicación): "Buscar terminales" la
      enseña como "Point Smart · …1234" con su modo. "Activar y usar" la pasa a modo punto de
      venta; al reiniciarla, la terminal queda esperando cobros. Ventas y el dueño (en un punto)
      no ven esta parte.
- [ ] Sin sucursal y caja, el mensaje lo dice ("Hazlo en la app de Mercado Pago…").
- [ ] Venta con saldo: **Cobrar con terminal** propone el saldo; "Mandar a la terminal" y el
      monto aparece en la terminal. Pagar con tarjeta: en segundos el diálogo dice "Pagado en la
      terminal" y la venta tiene el abono como **Tarjeta**, "Mercado Pago Point", con la orden de
      referencia. Llega el aviso push.
- [ ] Anticipo: cobrar menos que el saldo; queda el resto por cobrar.
- [ ] Cancelar desde Runa mientras la terminal espera: la terminal deja de pedir el pago y el
      diálogo dice "Cobro cancelado". No se registra nada.
- [ ] Cancelar desde la terminal: Runa lo dice solo (o con "Revisar ahora").
- [ ] Tarjeta rechazada: "La terminal rechazó el pago" y "Volver a cobrar" funciona.
- [ ] No pagar en 15 minutos: "El cobro venció en la terminal".
- [ ] Mandar un cobro mientras la terminal tiene otro (desde otra venta): el mensaje dice que
      termines o canceles el que está en la terminal.
- [ ] ¿La terminal deja cambiar el monto en modo punto de venta? Anotar qué pasa (no está
      documentado).
- [ ] Venta normal nueva: **Registrar y cobrar con terminal** registra la venta sin cobro y abre
      el cobro en la terminal en su detalle.
- [ ] Cotización emitida y aprobada: "Cobrar con terminal" aparece; aprobada, el abono va a su
      venta.
- [ ] Pagar en la terminal con QR o saldo de Mercado Pago (si la terminal lo ofrece): el abono
      queda como "En línea".
- [ ] **Quitar terminal** pide confirmar; después ya no aparece "Cobrar con terminal". Desconectar
      Mercado Pago también la quita.
- [ ] Volver la terminal a modo normal desde su menú y cobrar con ella sola.
- [ ] Mercado Pago pide un pago real con terminal para su revisión de calidad: queda hecho con
      las pruebas de arriba.
- [ ] **QR de cobro:** en "Enlace de pago" → **Mostrar QR** (y en "Cobrar en línea" al generar
      el enlace) sale el QR con el monto y el vencimiento, negro sobre blanco también en modo
      oscuro. Escanearlo con la cámara de otro teléfono abre el pago de Mercado Pago; al pagar, el
      abono "En línea" aparece solo en la venta.

## Fase 22 · Reembolsar desde Runa y cuadrar con Mercado Pago (3-dic-2026)

Antes del release: `firebase deploy --only firestore` (reglas e índice nuevos de
`paymentSettlements`). Con la cuenta de Charly y la bandera de cobro en línea encendida.

- [ ] Venta pagada en línea: **Reembolsar** (sólo el admin de esa ubicación lo ve; ventas y el
      dueño en un punto no). Elegir el pago, devolver una parte con motivo: Mercado Pago lo
      devuelve, aparece el abono negativo con el mismo método, el aviso "Se reembolsó…" y la nota
      "Reembolsos en Mercado Pago" con el motivo y quién.
- [ ] Devolver el resto del mismo pago: el monto propuesto es lo que queda; después el botón ya
      no aparece para ese pago.
- [ ] Reembolso de un cobro con terminal (Tarjeta, "Mercado Pago Point"), parcial y total.
- [ ] Tocar dos veces "Reembolsar" rápido: sólo se devuelve una vez.
- [ ] Sin motivo o con más de lo que queda: no deja.
- [ ] La venta no se cancela sola; cancelarla aparte si regresó la mercancía.
- [ ] Revisar en la app de Mercado Pago que el reembolso aparece igual.
- [ ] **Ajustes → Cobro → Depósitos y comisiones**: elegir 30 días, "Pedir a Mercado Pago";
      unos minutos después "Revisar" enseña cobrado, comisión, impuestos retenidos y neto
      depositado, y la lista por folio (el folio abre la venta).
- [ ] Los totales cuadran contra la app de Mercado Pago (dinero liberado del mismo periodo).
- [ ] Ventas hechas fuera de Runa salen como "otros movimientos", no en la lista.
- [ ] Pedir el mismo periodo otra vez y revisar: no se duplica nada.
- [ ] Anotar qué trae `EXTERNAL_REFERENCE` en los renglones de órdenes (no está documentado): si
      viene vacío, igual deben casar por la orden.
- [ ] Si la cuenta ya tenía configurado el reporte de liberaciones, sigue con sus columnas (Runa
      sólo agrega las que le faltan).

## Fase 23 · Catálogo en Facebook, Instagram, WhatsApp y Google (3-dic-2026)

Sin reglas nuevas. Con la bodega de Charly (dominio `stock.cdr-store.mx`).

- [ ] **Ajustes → Tienda → Tu catálogo en otras plataformas** enseña
      `https://stock.cdr-store.mx/catalogo.xml`. Una bodega sin dominio ve el aviso de que hace
      falta.
- [ ] "Revisar qué sale" dice cuántos productos salen y cuántos se quedan fuera por no tener
      precio o foto.
- [ ] Abrir la dirección en el navegador: un XML con los productos de la tienda (nombre, precio con
      IVA, foto, marca, calidad). El tachado de la tienda sale como precio normal + precio de
      oferta.
- [ ] La misma ruta en la plataforma (`/{enlace}/catalogo.xml`) da 404 con el aviso del dominio.
- [ ] Un punto con tienda: `https://stock.cdr-store.mx/p/{punto}/catalogo.xml` trae los de ese
      punto con su precio.
- [ ] Abrir un `g:link` del archivo: la tienda abre con la ficha del producto (foto, calidad,
      precio y "Agregar al pedido"). Al cerrarla, recargar ya no la abre.
- [ ] Cerrar la tienda: el archivo sale sin productos.
- [ ] Meta Commerce Manager: crear catálogo con feed programado y esa dirección; la primera carga
      no marca errores (anotar advertencias). Conectar el catálogo en WhatsApp Business.
- [ ] Google Merchant Center: verificar el dominio y agregar la fuente por URL; anotar si pide
      algo más (categoría de Google, envíos, devoluciones).
- [ ] Cambiar un precio en Runa y volver a pedir el archivo a los 15 minutos: trae el nuevo.

## Fase 24 · Alertas de existencia baja y reporte para tu contador (3-dic-2026)

Reglas nuevas (`firebase deploy --only firestore`). Antes: secreto `CRON_SECRET` y el trabajo de
Cloud Scheduler (runbook §7.3).

- [ ] **Existencias**: en la fila de buen estado sale «Mín. 3». Cambiarlo a 5 como admin o ventas
      de esa ubicación; un ayudante sin precio no ve el botón. «0» lo deja «Sin aviso».
- [ ] **Inicio → Se está acabando** usa los mínimos (renglón «N piezas · mín. M»). En la
      principal, el mínimo de la principal.
- [ ] Vender hasta quedar en el mínimo: llega el push «Se está acabando» a admin y ventas de esa
      ubicación (y al dueño). Vender otra pieza: no vuelve a avisar. Recibir, bajar otra vez: avisa.
- [ ] También avisa al asignar a un punto, devolver de un punto, dar de baja (merma), reclasificar y
      mandar a reparar.
- [ ] Apagar «Al momento (push)» en la tarjeta de Inicio: ya no llega el push. Apagar «Correo cada
      mañana» (sólo admin): no llega el correo.
- [ ] Correo de la mañana: correr el trabajo en Cloud Scheduler («Forzar ejecución»). Llega un
      correo por ubicación al admin (en la principal, también al dueño) con la lista. Lo que se
      resurtió antes no sale. Volver a correrlo: no repite.
- [ ] `curl -X POST https://stock.runaforge.app/api/cron/low-stock` sin el encabezado: 401.
- [ ] **Pedir surtido** (en un punto con solicitudes): abre la solicitud con lo que está en su
      mínimo, pidiendo hasta el doble. Se puede ajustar antes de mandarla.
- [ ] **Reportes → Para tu contador**: elegir el mes. «Bajar ventas» abre en Excel con acentos
      bien, una fila por venta (canceladas marcadas), IVA desglosado con la tasa de Documentos PDF
      (con tasa 0, en cero).
- [ ] «Bajar pagos»: un abono de este mes a una venta del mes pasado sale; un reembolso de Mercado
      Pago sale en negativo; un anticipo de una cotización sin venta sale como «Anticipo de
      cotización».
- [ ] Como admin de la ubicación con el cuadre de Mercado Pago pedido: los cobros en línea traen
      comisión, impuestos, neto y fecha de depósito. Como ventas, esas columnas salen vacías.
- [ ] En la principal, el admin elige «Todas las ubicaciones» o un punto; el nombre del archivo
      lleva el mes y la ubicación.

## Fase 25 · Campañas de correo y novedades (3-dic-2026)

Reglas e índice nuevos (`firebase deploy --only firestore`). Antes: subdominio en Resend,
`CAMPAIGN_FROM_ADDRESS` y el webhook con `RESEND_WEBHOOK_SECRET` (runbook §7.4). Al entrar, todos
vuelven a aceptar Términos y Aviso de privacidad (versión nueva).

- [ ] **Super admin → Novedades**: escribir título y puntos; la vista previa se actualiza. «Copiar
      para WhatsApp» deja `*título*` y viñetas en el portapapeles.
- [ ] «A quién» dice cuántos correos van (dueños de bodegas activas; dueños y admins). «Enviar por
      correo» pide confirmar; llega con la marca de Runa Stock y queda en «Enviadas» con `N/N`.
- [ ] «Mandarme una prueba» llega sólo a tu correo con «[Prueba]» en el asunto y no aparece en
      «Enviadas».
- [ ] **Super admin → Pruebas**: plantillas «Se está acabando (correo de la mañana)» y «Campaña a
      clientes (desde el subdominio)» llegan a tu correo; la de campaña sale de
      `promos@correo.runaforge.app` (sin `CAMPAIGN_FROM_ADDRESS`, dice que falta). «Aviso push «Se
      está acabando»» llega a tus dispositivos con los avisos activados.
- [ ] Al mandar, el aviso trae «Copiar para WhatsApp» (aunque el formulario ya se vació), y cada
      renglón de «Enviadas» tiene su botón para copiarla otra vez.
- [ ] **Super admin → Bodegas**: el megáfono dice «Off». Ponerle 50 a la bodega de prueba.
- [ ] **Tienda**: escribir correo y aparece «Quiero recibir promociones por correo» (sin marcar).
      Pedir con la casilla marcada: el cliente sale en Clientes de esa ubicación con «Acepta».
- [ ] **Clientes**: «Aceptó» pide confirmar que el cliente lo pidió; sin correo no aparece. «Quitar»
      lo apaga.
- [ ] **Escribir a mis clientes** (admin de la ubicación; ventas no lo ve): dice a cuántos va y
      cuánto queda del tope. Elegir un producto con foto: la vista previa enseña la foto y el botón.
      «No compran hace 30 días» cuenta menos si alguien compró.
- [ ] Mandar: llega desde el subdominio con el nombre de la bodega; responder llega al correo de
      Documentos PDF. Gmail enseña «Cancelar suscripción» junto al remitente.
- [ ] «Ya no quiero recibir estos correos» abre la página con «Darme de baja»; al tocarlo, en
      Clientes sale «Se dio de baja» y «Aceptó» ya no aparece.
- [ ] Tope: con 1 correo de tope y 2 clientes, «Mandar» queda apagado y el mensaje lo explica.
- [ ] Con la bodega en 0, «Escribir a mis clientes» dice que las campañas no están activas.
- [ ] Un correo inexistente en una campaña: al rebotar (webhook), ese cliente sale «Su correo
      rebotó».

## Ajustes 1.9.x · Costo al recibir (3-dic-2026)

- [ ] **Nueva orden de compra**: cada caja de la línea tiene su título («Producto», «Piezas», «¿Cuánto
      te costó cada una?»; en lote surtido, «Nombre del lote» y «¿Cuánto pagaste por todo el lote?»).
- [ ] **Contar y revisar** (admin de la principal): bajo el producto sale «Costo c/u» con
      «Cambiar» (o «Poner costo» si la orden no lo trae). Corregirlo y clasificar: el costo
      promedio usa el nuevo. Lo ya clasificado conserva el anterior (el aviso lo dice). Operaciones
      no ve el costo.
- [ ] Alta de producto: bajo «Precio público» dice que lo que te costó se pone al darle entrada.

## Fase 26 · Nuevo o usado (4-dic-2026)

Reglas nuevas (`firebase deploy --only firestore:rules`: precio de Nuevo en Existencias).

- [ ] **Ajustes → Marca**: la tarjeta «Lo que recibes entra como» dice Bueno. Cambiarla a Nuevo
      (aviso verde). Con ventas o con admin de un punto no se puede (el panel no la enseña).
- [ ] **Compras → recibir → Clasificar** (por cantidad): sale «Nuevo · Sin uso, en su empaque»
      arriba de Bueno y el botón dice «Todo nuevo». Por unidad, la primera pieza ya viene en Nuevo.
- [ ] **Entrada directa** (Inventario): lo que agregas viene en Nuevo. Regresar el ajuste a Bueno y
      ver que lo nuevo que se agrega viene en Bueno.
- [ ] **Existencias**: la fila Nuevo sale con su etiqueta azul, antes de la buena. «Tu precio» en
      Nuevo se guarda aparte del de lo bueno. El «Mín.» sale en la fila nueva.
- [ ] **Reparación**: al regresar una pieza, Nuevo sale apagado. **Reclasificar** sí deja Nuevo.
- [ ] **Vender**: escanear un producto con nuevo y bueno agrega primero el nuevo; el carrito dice
      la calidad.
- [ ] **Cotización**: lo que agregas viene en la calidad de la bodega; el PDF dice «Nuevo, sin uso.»
- [ ] **Tienda**: el artículo nuevo dice «Nuevo», con el público tachado si es mayor; el filtro de
      calidad tiene Nuevo. En «Qué calidades ofrece» no aparece Nuevo (siempre se ofrece). Apagar el
      Nuevo de un producto en Existencias lo quita de la tienda.
- [ ] **Catálogo para Meta y Google** (`/catalogo.xml` en el dominio propio): lo nuevo dice
      `<g:condition>new</g:condition>`; lo bueno, `used`.
- [ ] **Punto → Inicio → Pedir surtido**: la solicitud sale en la calidad de la bodega.
- [ ] `seed:presentacion`: el lote surtido de accesorios trae audífonos y fundas nuevas.

## Fase 27 · Tres precios y costo al dar de alta (4-dic-2026)

Reglas nuevas (`firebase deploy --only firestore:rules`: mayoreo en `productPricing` y cliente
preferente).

- [ ] Inventario → Entrada de inventario → buscar algo que no existe → "Nuevo producto": al final
      aparece "Si ya lo tienes en la mano (opcional)" con "¿Cuánto te costó cada una?" y "Piezas".
      Al crear, el producto cae a la entrada con ese costo y esas piezas. Si va por unidad, sólo
      pide el costo (las piezas salen de las series). Vacío también funciona.
- [ ] Orden de compra → línea → "Nuevo producto" con costo y piezas: la línea queda llenada. Desde
      Catálogo → Nuevo producto esas cajas no aparecen.
- [ ] **Catálogo → Nuevo/Editar producto** (admin de la principal): Precio público, Precio
      preferente, Precio mayoreo y "Mayoreo desde (piezas)". Mayoreo sin piezas (o piezas sin
      precio) no deja guardar; desde 1 tampoco. La tabla tiene columnas Preferente y Mayoreo.
- [ ] **Catálogo → ficha** con ventas de la principal: botón "Preferente y mayoreo" guarda los tres.
- [ ] **Clientes → editar** en la principal: "Cliente preferente". En un punto no aparece.
- [ ] **Venta rápida** en la principal: agregar un producto sale al público. Subir piezas hasta el
      mayoreo: el precio baja solo y dice "Precio de mayoreo"; bajar piezas regresa al público.
      Elegir un cliente preferente: sale su precio y dice "Precio preferente". Escribir un precio a
      mano y cambiar piezas: ya no se mueve.
- [ ] **Venta normal** y **Cotización**: lo mismo con el cliente y las piezas.
- [ ] **Tienda** de la principal: el precio es el público (o el de Existencias), ya no el preferente.
- [ ] **Asignar a un punto**: el precio propuesto sigue siendo el preferente (o el público).
- [ ] **Punto**: su venta no cambia (su precio de Existencias o el público).

## 1.9.2 · Escoger la calidad al vender (4-dic-2026)

- [ ] Un producto por cantidad con 2 buenos y 1 merma: escanear su código agrega Bueno; el renglón
      trae un selector "Bueno · 2 / Merma · 1". Cambiarlo a Merma deja 1 pieza de Merma con su
      precio. Un precio escrito a mano se queda al cambiar.
- [ ] Un producto con una sola calidad sigue mostrando sólo su etiqueta.
- [ ] Por unidad: cambiar la calidad deja escoger las series de esa calidad.

## 1.9.3 · Actividad y uso por bodega en Super admin (4-dic-2026)

- [ ] Super admin → Bodegas: la columna "Actividad y uso" dice la última actividad ("Hoy", "Hace 12
      días", "Sin actividad"; en rojo desde 90 días), productos, ventas, movimientos, lo que ocupan
      sus fotos y los correos del mes.
- [ ] "Sin actividad: +30 / +60 / +90 días" deja sólo las bodegas quietas desde entonces (o, si
      nunca tuvieron nada, desde su alta). "Actualizar uso" lo vuelve a calcular.

## 1.9.4 · Deslizar para cobrar en la venta rápida (4-dic-2026)

- [ ] Venta rápida en el teléfono: en lugar del botón "Cobrar" hay un riel "Desliza para cobrar
      $X". Tocarlo no cobra; soltarlo a medias regresa; deslizarlo hasta el final cobra. Mover el
      dedo de lado no arrastra el cajón.
- [ ] Sin productos dice "Agrega lo que se lleva" y no se mueve; sin conexión tampoco.

## 1.9.5 · Armar la venta rápida desde Existencias (4-dic-2026)

- [ ] Existencias (principal y un punto): cada renglón trae **Al carrito** (no en reparación). Abre
      "¿A qué precio?" con Sugerido, Tu precio y Público; en la principal y en Nuevo/Bueno también
      Preferente y Mayoreo ("desde N"). En un punto no aparecen preferente ni mayoreo.
- [ ] Escoger Preferente, 2 piezas, Agregar: aviso "Llevas 2 pza · $…" con "Ver carrito"; el botón
      flotante enseña la burbuja con 2. En el carrito, el renglón dice "Precio: Preferente".
- [ ] Mayoreo con menos piezas de las que pide: deja agregarlo y avisa "El mayoreo es desde N".
- [ ] No deja agregar más de lo que hay (contando lo que ya está en el carrito).
- [ ] Por unidad: el diálogo pide escoger las series; no repite las que ya están en el carrito.
- [ ] Inventario → Existencias: "Detalle" abre el producto con **Precios** (público, preferente,
      mayoreo, costo promedio sólo el admin). "Al carrito" sólo sale en lo de la ubicación activa.
- [ ] En el carrito, el selector **Precio** cambia entre Sugerido/Público/Preferente/Mayoreo;
      escribir otro precio lo deja "Escrito a mano"; "Sugerido" vuelve a seguir cliente y piezas.
- [ ] Recargar la app con cosas en el carrito: siguen ahí. Cambiar de ubicación: carrito vacío (el
      de la otra regresa al volver). "Vaciar carrito" pide confirmación.
- [ ] Ayudante (sin vender) o Ventas apagado para la cuenta: no sale "Al carrito".

## 1.9.6 · Varios al carrito a la vez (4-dic-2026)

- [ ] Inventario: marcar 3 renglones abre abajo la barra "3 marcados · N pza" con **Al carrito 3**
      y **Asignar N**. Al carrito: aviso "3 al carrito. Llevas … · $…", la barra se va y el botón
      flotante suma. Cada uno entra con 1 pieza y su precio sugerido.
- [ ] Marcar algo de otra ubicación o en reparación: la barra dice cuántos no van al carrito (o no
      se asignan) y por qué.
- [ ] Existencias (principal y punto): marcar varios abre la misma barra con **Al carrito**, **En
      línea** y **Ocultar**. La X quita lo marcado.
- [ ] Volver a mandar algo que ya está completo en el carrito: avisa que no quedan piezas libres.
- [ ] En el teléfono la barra no tapa el botón de venta rápida ni la barra de abajo; en la
      computadora va en un renglón. En Inventario de computadora caben Al carrito, Reclasificar,
      Reparar y Baja; el ícono ⓘ junto al nombre abre el detalle.

## 1.9.7 · La barra de lo marcado hasta abajo (4-dic-2026)

- [ ] Teléfono: al marcar, la barra queda justo arriba de la barra inferior y el botón de venta
      rápida sube encima de ella, sin taparse; al quitar lo marcado, el botón regresa a su lugar.
- [ ] Computadora: la barra va al pie de la tabla y "Venta rápida" queda arriba de ella, a la
      derecha.

## Fase 28 · Navegación por tareas y alta rápida (16-dic-2026, rama `claude/project-thread-kraxrm`)

- [ ] Dueño en computadora: menú con Inicio, Vender, Mercancía, Dinero y "Configuración" plegada.
      Abrirla, recargar: sigue abierta. Entrar a Equipo: se abre sola y no se deja cerrar.
- [ ] Inicio: "¿Qué quieres hacer?" con Vender, Meter mercancía, Recibir compra, Nuevo producto,
      Ver existencias y Mandar a un punto. Vender abre la venta rápida; Meter mercancía abre la
      entrada en Existencias; Nuevo producto abre el alta en Productos.
- [ ] Buscar (lupa o Ctrl + K): "stock" → Existencias; "abono" → Cobranza; "llegó" → Meter
      mercancía / Recibir compra. Flechas + Enter funcionan; Esc cierra.
- [ ] Existencias en la principal: pestañas "Todas las ubicaciones" y "Precios y tienda". `/inventario`
      abre la primera. Un punto ve sus Existencias como antes.
- [ ] Meter mercancía: escanear un código que no existe y Enter → abre "Nuevo producto" con el
      código puesto y el cursor en Nombre; al crear cae a la lista con costo y piezas.
- [ ] Nuevo producto: sólo Nombre, Precio y Código a la vista; "Más datos" abre fotos, marca,
      categoría, otros precios, proveedor, serie y notas. Un error en mayoreo abre "Más datos".
- [ ] Teléfono (dueño): pestañas Inicio, Ventas, Existencias, Compras, Más; "Más" no repite
      pestañas. Vendedor de punto: Inicio, Ventas, Existencias, Cotizar, Más.
- [ ] Topbar: Buscar, Ayuda (?), Campana, Ubicación y la cuenta (Apariencia, Guía, Cerrar sesión).
- [ ] iPhone instalado: topbar y barra de abajo respetan el área segura; nada tapa el botón de
      venta rápida.
- [ ] Super admin → Cuentas → Módulos: apagar Productos a una cuenta lo quita del menú, de Inicio y
      del buscador.
