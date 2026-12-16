# Novedades

Texto para copiar y mandar por WhatsApp con cada versión (decisión de Elias, 3-dic-2026: no hay
"Novedades" dentro de la app). Va de la más nueva a la más vieja. Desde la 1.9 también se puede
mandar por correo desde Super admin → Novedades.

## Fase 28 · Menú más sencillo (sin versión todavía; rama `claude/project-thread-kraxrm`)

### Versión corta para WhatsApp

```
*Runa Stock* ✨ Ordenamos el menú por lo que haces: *Vender*, *Mercancía* y *Dinero*; lo de configurar queda guardado en *Configuración*. Inicio ahora abre con *¿Qué quieres hacer?*: vender, meter mercancía, dar de alta un producto o ver existencias a un toque. Arriba está *Buscar* (o Ctrl + K): escribe "stock", "abono" o "llegó" y te lleva. Dar de alta un producto ahora pide sólo nombre y precio (lo demás en *Más datos*), y si escaneas un código que no existe, lo das de alta ahí mismo con el código ya puesto.
```

## 1.9.6 · Armar la venta desde Existencias (junta 1.9.5 y 1.9.6)

### Versión corta para WhatsApp

```
*Runa Stock 1.9.6* ✨ Ya puedes *armar la venta rápida desde Existencias* (y desde Inventario): cada producto tiene el botón *Al carrito*, donde ves sus precios y escoges cuál darle (público, preferente o mayoreo). Y si *marcas varios* con sus casillas, abajo sale una barra para mandarlos todos al carrito de un jalón. El carrito va sumando cuánto llevas. En Inventario, *Detalle* te enseña los precios del producto.
```

## 1.9.4 · Deslizar para cobrar

### Versión corta para WhatsApp

```
*Runa Stock 1.9.4* ✨ En la venta rápida ahora *deslizas para cobrar*: así un toque por error en el teléfono ya no registra una venta.
```

## 1.9.2 · Escoger la calidad al vender

### Versión corta para WhatsApp

```
*Runa Stock 1.9.2* ✨ Al vender, si un producto tiene piezas de distintas calidades (por ejemplo Bueno y Merma), en su renglón escoges cuál se lleva. Por omisión sale la mejor que haya.
```

## 1.9.1 · Nuevo o usado, tres precios y costo al dar de alta

### Para Super admin → Novedades (correo y "Copiar para WhatsApp")

Título:

```
Runa Stock 1.9.1: nuevo o usado, tres precios y cargar más rápido
```

Puntos (uno por renglón):

```
Nueva calidad Nuevo, arriba de Bueno: al clasificar o dar entrada eliges si la pieza viene nueva (sin uso, en su empaque) o usada en buen estado. Cada una lleva su precio en Existencias y sale como artículo aparte en tu tienda.
¿Vendes mercancía nueva? En Ajustes → Marca elige que lo que recibes entre como Nuevo y ya no lo cambias pieza por pieza.
Tres precios por producto: público, preferente y mayoreo. El preferente se pone solo a los clientes que marques como preferentes; el mayoreo, desde las piezas que tú digas (desde 3, desde 5…). Si escribes otro precio, se respeta.
Al dar de alta un producto desde Entrada de inventario o desde una orden de compra, ahí mismo pones cuánto te costó y cuántas piezas son: cae a la entrada ya llenado.
Al recibir una orden de compra ves y confirmas el costo de cada línea, y lo corriges si cambió.
En tu tienda lo nuevo dice Nuevo, y en Facebook, Instagram y Google sólo lo nuevo sale como nuevo; lo demás sale como usado, como piden ellos.
```

### Versión corta para WhatsApp

```
*Runa Stock 1.9.1* ✨
• *Nuevo o usado*: al clasificar eliges Nuevo o Bueno (usado que funciona), cada uno con su precio. Si vendes nuevo, en Ajustes → Marca elige que todo entre como Nuevo.
• *Tres precios*: público, preferente (para los clientes que marques) y mayoreo desde las piezas que digas. Se ponen solos al vender y cotizar.
• *Cargar más rápido*: al dar de alta un producto desde la entrada o la orden de compra, pones ahí mismo lo que te costó y las piezas.
• Al recibir una orden de compra confirmas el costo de cada línea.
```

## 1.9.0 · WhatsApp, terminal, reembolsos, catálogo, avisos, contador y campañas

Las Fases 20 a 25 se planearon como 1.4 a 1.9, pero salen juntas en la 1.9.0 (decisión de Elias,
3-dic-2026). Por eso no hay 1.4 a 1.8.

### Para Super admin → Novedades (correo y "Copiar para WhatsApp")

Título:

```
Runa Stock 1.9: cobra con terminal, tu tienda en redes y más
```

Puntos (uno por renglón):

```
WhatsApp en dos toques: la nota y la cotización se mandan con un enlace donde tu cliente las ve con tu marca y baja el PDF, en Android, iPhone o computadora. En Ajustes → Mensajes cambias cómo dice cada mensaje (cada punto los suyos) y el detalle dice cuándo y quién lo mandó.
Cobra con tu terminal Point Smart de Mercado Pago: tocas Cobrar con terminal, el monto llega solo y el pago se registra solo en la venta. ¿Sin terminal? En el enlace de pago toca Mostrar QR: tu cliente lo escanea y paga desde su teléfono. Sólo Point Smart 1 y 2; Air, Mini y Plus no se conectan.
Reembolsa desde Runa lo cobrado con Mercado Pago (en línea o con terminal): en la venta tocas Reembolsar, eliges cuánto y el motivo, y el dinero regresa a tu cliente. La venta no se cancela sola: si te regresaron la mercancía, la cancelas aparte.
En Ajustes → Cobro → Depósitos y comisiones pides el reporte de 7, 30 o 90 días y ves cuánto cobraste, la comisión de Mercado Pago, los impuestos retenidos y lo que de verdad cayó a tu cuenta, venta por venta con su folio.
Inventario centralizado: lo que tienes en existencia, con su precio, sale en Facebook, Instagram, WhatsApp Business y Google; tus clientes lo tocan y llegan a tu tienda a pedirlo. Sólo actualizas Runa y allá se actualiza solo. Requiere dominio propio y lo conectamos juntos una vez.
Avisos de lo que se está acabando: en Existencias pones con cuántas piezas quieres el aviso (si no pones nada, con 3). Te llega al teléfono al momento y un correo cada mañana a las 8. En un punto, Inicio → Pedir surtido arma solita la solicitud a la bodega.
Reporte para tu contador: en Reportes → Para tu contador eliges el mes y bajas dos archivos para Excel: tus ventas con el IVA desglosado y tus pagos por fecha de cobro, con la comisión de Mercado Pago si cobras con él.
Manda promociones por correo a tus clientes desde Clientes → Escribir a mis clientes. Sólo les llega a quienes aceptaron recibirlas, y cada correo trae un enlace para darse de baja. Viene apagado: pídemelo y te activo los correos al mes de tu cuenta.
```

Enlace `https://stock.runaforge.app/guia`, texto `Ver la guía`.

### Versión larga para WhatsApp

```
*Runa Stock 1.9* 🚀

Ésta trae mucho. Lo más importante:

*💬 WhatsApp en dos toques*
• La nota y la cotización ya se mandan con un enlace donde tu cliente las ve con tu marca y las baja en PDF. Igual en Android, iPhone y computadora.
• En *Ajustes → Mensajes* escribes cómo dice cada mensaje (nota, cotización, enlace de pago, datos de pago, aviso del pedido y saludo). Cada punto tiene los suyos.
• El detalle dice cuándo y quién lo mandó. Si mandaste el enlace a quien no era, lo revocas.

*💳 Cobra con tu terminal Point Smart o con QR*
• Si tienes *Point Smart* de Mercado Pago: en la venta tocas *Cobrar con terminal* y el monto llega solo a la terminal. Tu cliente pasa su tarjeta y se registra solo en la venta.
• ¿Sin terminal? En el enlace de pago toca *Mostrar QR*: tu cliente lo escanea, paga desde su teléfono y se registra solo.
• Se configura en Ajustes → Cobro. Ojo: sólo Point Smart (1 y 2); Air, Mini y Plus no se pueden conectar a ningún sistema.

*↩️ Reembolsos y comisiones de Mercado Pago*
• En la venta pagada con Mercado Pago tocas *Reembolsar*, eliges cuánto y el motivo, y el dinero regresa a tu cliente.
• En *Ajustes → Cobro → Depósitos y comisiones* ves cuánto cobraste, cuánto se quedó Mercado Pago y lo que de verdad cayó a tu cuenta, venta por venta.

*🛍️ Inventario centralizado en Facebook, Instagram, WhatsApp y Google*
• Lo que tienes en existencia sale en tus redes y en Google con su precio. Tus clientes lo tocan y llegan a tu tienda a pedirlo. Sólo actualizas Runa; allá se actualiza solo. Cada punto con tienda sale con sus existencias y precios.
• Requiere dominio propio y lo conectamos juntos una vez.

*🔔 Te avisamos cuando algo se está acabando*
• En Existencias pones con cuántas piezas quieres el aviso (sin poner nada, con 3). Te llega al teléfono y cada mañana a las 8 un correo con lo que hay que resurtir.
• En un punto, *Inicio → Pedir surtido* arma solita la solicitud a la bodega.

*🧾 Reporte para tu contador*
• En *Reportes → Para tu contador* eliges el mes y bajas dos archivos para Excel: ventas con el IVA desglosado y pagos por fecha de cobro (con la comisión de Mercado Pago si cobras con él).

*📣 Promociones por correo*
• Manda promociones por correo a tus clientes desde *Clientes → Escribir a mis clientes*. Sólo les llega a quienes aceptaron recibirlas, y cada correo trae un enlace para darse de baja.
• Viene apagado: pídemelo y te activo los correos al mes de tu cuenta.

Al entrar te va a pedir aceptar otra vez los Términos y el Aviso de privacidad (se agregó lo de los correos de promociones).

Todo sin costo extra. Cualquier duda, me dices. 🙌
```
