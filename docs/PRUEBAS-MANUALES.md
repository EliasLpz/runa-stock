# Pruebas manuales pendientes (Elias)

Lo que no se puede probar desde la nube: sesión real, consola de Firebase, cámara y teléfonos.
Se acumula fase por fase y se corre completo al terminar las fases, para sacar de ahí lo que hay
que pulir. Antes de empezar: `git pull origin develop`, `npm install`,
`firebase deploy --only firestore:rules,storage,firestore:indexes` y, con App Check en enforce,
el debug token en `.env.local` para `npm run dev`.

## Configuración (una sola vez)

- [ ] `apphosting.yaml` con los valores de la consola (API_KEY, STORAGE_BUCKET, APP_ID, APP_URL).
- [ ] `INITIAL_ADMIN_EMAIL` en `.env.local` y en App Hosting.
- [ ] Auth: proveedores Google y correo/contraseña activos.
- [ ] Textos legales marcados `[CONFIRMAR]` revisados.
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
