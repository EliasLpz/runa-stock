/**
 * Guía de uso de Runa Stock (Fase 16): una página por módulo, en el lenguaje de quien lo usa.
 * Fuente única de `/guia` y `/guia/{modulo}`. Si un módulo cambia de forma de trabajar, se
 * actualiza aquí en el mismo cambio.
 */
export type GuideStep = { title: string; body: string };

export type GuideModule = {
  slug: string;
  title: string;
  /** Quién lo usa, en una línea. */
  who: string;
  summary: string;
  steps: GuideStep[];
  tips: string[];
  /** Captura real de `public/assets/guide/{name}.png` (`npm run capture:guide`). */
  screenshot?: { name: string; alt: string };
  /**
   * Módulos de permisos (`APP_MODULES` de `entities/team`) que explica esta página. La guía pinta
   * con ellos la tabla de quién entra y quién edita, leída de la misma matriz que decide el menú:
   * si un permiso cambia, la guía cambia sola. Va como texto porque `shared` no importa entidades.
   */
  access?: string[];
  /** Página que, además de sus pasos, enseña la tabla completa de roles y accesos. */
  rolesTable?: boolean;
  /**
   * Bandera global que la gobierna (Fase 18, §9.5 del análisis de pagos). Con la bandera apagada o
   * en "Sólo piloto", la guía pública no la lista y su URL da 404; el piloto la lee dentro del
   * panel. Va como texto porque `shared` no importa entidades.
   */
  flag?: "enableOnlinePayments";
};

/** Banderas globales que deciden qué páginas de la guía y de la landing son públicas. */
export type PublicGuideFlags = { enableOnlinePayments: boolean };

export const ONLINE_PAYMENTS_GUIDE_SLUG = "cobro-en-linea";

export const GUIDE_MODULES: GuideModule[] = [
  {
    slug: "primeros-pasos",
    title: "Primeros pasos",
    who: "El dueño de la bodega",
    summary:
      "Crea tu cuenta, espera la aprobación de tu bodega y deja lista la base: tus puntos, tu gente y tu catálogo.",
    steps: [
      {
        title: "Crea tu cuenta",
        body: "Entra con Google o con correo y contraseña. Al entrar por primera vez se crea tu bodega, en revisión hasta que la aprueben.",
      },
      {
        title: "Elige dónde trabajas",
        body: "Arriba está la ubicación activa: la bodega principal o uno de tus puntos. Casi todo (inventario, ventas, tickets) trabaja sobre la ubicación que tengas elegida.",
      },
      {
        title: "Da de alta tus puntos y tu gente",
        body: "En Puntos registras cada lugar que revende, con su forma de pago por defecto. En Equipo invitas a cada persona por correo y le das un rol por ubicación: admin, ventas u operaciones. En «Roles y accesos» está la tabla de lo que ve y hace cada uno.",
      },
      {
        title: "Recorre el menú en orden",
        body: "El menú va por lo que haces. Inicio abre con «¿Qué quieres hacer?» (vender, meter mercancía, dar de alta un producto…). Vender junta Ventas, Cotizaciones y Pedidos en línea. Mercancía: Existencias (lo que hay en cada lugar, con su precio y si sale en línea), Productos (lo das de alta), Compras (lo compras), Envíos a puntos y Surtido de puntos (lo que piden). Dinero: Clientes, Cobranza y Reportes. Lo de una vez al mes vive en Configuración. Arriba, Buscar (o Ctrl + K) te lleva con tus palabras: «stock», «abono», «llegó».",
      },
      {
        title: "Carga el catálogo y lo que ya tienes",
        body: "Da de alta tus productos y, si ya tienes la mercancía, usa Meter mercancía (en Inicio, en Existencias o en la ficha del producto): escaneas o buscas el producto (si no existe, lo das de alta ahí mismo con su código ya puesto), pones cantidades o series y lo que te costó cada pieza. Lo que compres de aquí en adelante entra con una orden de compra.",
      },
      {
        title: "Activa los avisos",
        body: "Toca la campana de arriba y activa los avisos en cada dispositivo (teléfono y computadora). Te llegan aunque tengas la app cerrada: pedido nuevo de la tienda, solicitud de un punto y su respuesta, asignación en camino y cotización aprobada, sólo los que tu rol puede ver. En iPhone, primero agrega la app a tu pantalla de inicio.",
      },
    ],
    tips: [
      "Runa Stock necesita internet: sin conexión se pausa la venta y la recepción para no perder nada.",
      "El botón de ayuda (?) de cada pantalla abre aquí la página que la explica.",
      "Una persona puede estar en varios puntos, con un rol distinto en cada uno.",
      "En Directorio tienes a toda la gente con quien tratas, una ficha por persona: ahí das de alta a los encargados de tus puntos.",
    ],
    screenshot: { name: "inicio", alt: "Inicio de la bodega con sus indicadores" },
    access: ["dashboard", "branches", "team"],
  },
  {
    slug: "roles",
    title: "Roles y accesos",
    who: "El dueño y quien arma el equipo",
    summary:
      "Qué ve y qué puede hacer cada rol, en la bodega principal y en los puntos. La tabla sale de los mismos permisos que deciden el menú, así que siempre está al día.",
    steps: [
      {
        title: "Un rol por ubicación",
        body: "En Equipo le das a cada persona un rol en cada lugar donde trabaja: puede ser admin de un punto y ventas en otro. El dueño es admin en todas sus ubicaciones sin que nadie lo invite.",
      },
      {
        title: "Edita, ve o no entra",
        body: "«Edita» es que puede dar de alta, cambiar y registrar. «Ve» es que entra a consultar. Una raya es que esa pantalla ni siquiera sale en su menú. Lo que la tabla dice también lo cuida el servidor: esconder un botón no es lo único que lo impide.",
      },
      {
        title: "Los costos son del admin de la principal",
        body: "Lo que te costó cada pieza (el costo promedio) sólo lo ve el admin de la bodega principal. Ventas de la principal ve los precios preferente y de mayoreo pero no el costo. En un punto, su gente ve lo que el punto pagó a la bodega, nunca tu costo.",
      },
    ],
    tips: [
      "Si una persona dice que no le sale una pantalla, revisa en Equipo qué rol tiene en la ubicación que tiene elegida arriba.",
      "Cada página de esta guía trae su propia tablita con quién entra a esa pantalla.",
    ],
    rolesTable: true,
  },
  {
    slug: "catalogo",
    title: "Productos y proveedores",
    who: "Admin y operaciones de la principal",
    summary:
      "El diccionario de tus productos: cada uno una sola vez, con sus precios (público, preferente y mayoreo) y sus códigos de barras. Es lo primero: sin producto no hay compra, ni inventario, ni venta.",
    steps: [
      {
        title: "Da de alta el producto",
        body: 'Nombre, marca, categoría, fotos y precio público. Marca "por unidad" si cada pieza lleva su propio número de serie y quieres seguirla una por una; si las piezas son iguales, se maneja por cantidad.',
      },
      {
        title: "Ponle sus precios",
        body: "El público es el de siempre: lo ve todo el equipo y la tienda. El preferente es para los clientes que marques como preferentes en Clientes. El mayoreo se pone solo al vender desde las piezas que digas (por ejemplo, desde 3). Preferente y mayoreo sólo los ve la principal. Ninguno es lo que te costó: eso se pone al darle entrada.",
      },
      {
        title: "Liga sus códigos",
        body: "Escanea con la pistola (o con la cámara) los códigos de barras del producto. Un código sólo puede ser de un producto.",
      },
      {
        title: "Registra a tus proveedores",
        body: "Los de mercancía y los técnicos de reparación. Sirven para las compras y el ranking de rentabilidad.",
      },
    ],
    tips: [
      "Archivar oculta un producto sin borrar su historia; se puede reactivar.",
      "Una vez que un producto tiene existencias ya no cambia entre por unidad y por cantidad.",
      "Lo que se vende en línea y el precio por calidad no se deciden aquí sino en Existencias de cada lugar.",
    ],
    screenshot: { name: "catalogo", alt: "Productos con precios y códigos" },
    access: ["catalog", "suppliers"],
  },
  {
    slug: "compras",
    title: "Compras y recepción",
    who: "Admin de la principal (y operaciones para contar y clasificar)",
    summary:
      "Registra lo que compras, por pieza o en lote surtido. Al llegar se cuenta; lo que vas probando se clasifica y entra al inventario con su costo real.",
    steps: [
      {
        title: "Crea la orden",
        body: "Por pieza (producto, cantidad y costo) o un lote surtido con su total: mercancía variada que compras junta a un solo precio y que puede venir en caja, bolsa, tarima o emplayada. Anota lo que pagaste de verdad, aunque no cuadre con las líneas.",
      },
      {
        title: "Cuenta lo que llegó",
        body: 'En "Contar y revisar", escanea cada pieza o busca el producto (si no existe, dalo de alta ahí mismo). Lo contado queda por revisar: todavía no está en el inventario, así que un error se corrige con − y +.',
      },
      {
        title: "Clasifica a tu ritmo",
        body: 'Cuando pruebes, toca "Clasificar" y reparte entre nuevo, bueno (usado que funciona), con detalle, reparable, merma o para piezas (lo que va por unidad pide su serie). Si vendes mercancía nueva, en Ajustes → Marca elige que lo recibido entre como Nuevo. Eso entra al inventario y ya se vende; lo demás espera, aunque tardes semanas.',
      },
      {
        title: "Prorratea y cierra",
        body: "Con todo el lote clasificado, al prorratear su costo se reparte entre las piezas por su precio público; la merma queda en $0. La orden se cierra cuando no queda nada por revisar. Cerrar no mete nada al inventario (ya entró al clasificar): sólo le pone candado para que ya no se cuente ni se edite.",
      },
    ],
    tips: [
      "¿Clasificaste algo mal? Mientras la orden siga abierta, regrésalo a por revisar con la flecha de su etiqueta.",
      "Lo que está por revisar se ve arriba de Existencias (Todas las ubicaciones) para no olvidarlo.",
      "Arriba de cada orden abierta, «¿Cuándo entra al inventario?» te dice qué falta para cerrarla.",
      "Varias personas pueden contar la misma orden a la vez desde su teléfono: cada escaneo (o número escrito a mano) suma al mismo conteo sin pisar al otro, todos lo ven al momento y cada producto dice quién lo contó.",
      "¿Ya tenías la mercancía antes de empezar? No hace falta una orden: usa Meter mercancía.",
      "Las fotos de la nota o la factura se guardan en la orden.",
    ],
    screenshot: { name: "compra-lote", alt: "Orden de compra con un lote surtido recibido" },
    access: ["purchaseOrders"],
  },
  {
    slug: "inventario",
    title: "Existencias, merma y reparaciones",
    who: "Gente de la principal",
    summary:
      "Todo lo que hay en la bodega y en los puntos, en qué estado está y qué pasó con cada pieza.",
    steps: [
      {
        title: "Busca o escanea",
        body: "Ve existencias por producto, ubicación y condición, o escanea una serie para ver su historia completa.",
      },
      {
        title: "Reclasifica",
        body: "Si una pieza se dañó o se arregló, cámbiale la condición. Queda registrado quién y cuándo.",
      },
      {
        title: "Manda a reparar",
        body: "Elige al técnico; al regresar registras lo que cobró y la pieza vuelve con su nuevo costo.",
      },
      {
        title: "Da de baja",
        body: "Lo perdido o lo que ya no sirve sale con motivo. Nada se borra: queda en los movimientos.",
      },
    ],
    tips: [
      "Desde aquí seleccionas filas para asignarlas a un punto.",
      "Al regresar de reparación, lo que cobró el técnico se suma al costo de esa pieza.",
    ],
    screenshot: {
      name: "inventario",
      alt: "Existencias de todas las ubicaciones por producto y condición",
    },
    access: ["inventoryGlobal", "repairs"],
  },
  {
    slug: "asignaciones",
    title: "Envíos a puntos",
    who: "Admin y ventas de la principal",
    summary:
      "Manda mercancía a un punto con su precio a punto y su forma de pago: crédito, consignación o pago por adelantado.",
    steps: [
      {
        title: "Selecciona en el inventario",
        body: 'Marca las casillas de lo que va (la de arriba marca todo) y toca "Asignar a un punto". Elige el punto y la forma de pago. El descuento al punto se aplica a todas las líneas sobre el precio de la bodega; cada línea dice el precio original, el descuento y si todavía ganas contra lo que te costó.',
      },
      {
        title: "Envía o guarda borrador",
        body: "Al enviar, las piezas quedan en camino y, a crédito o por adelantado, nace el cargo en la cuenta del punto.",
      },
      {
        title: "El punto la recibe",
        body: "En Existencias, el punto revisa y recibe. Si algo no venía, lo rechaza y regresa a la bodega. Sólo el punto puede recibir o rechazar: la bodega no da por recibido lo que manda.",
      },
      {
        title: "El punto pone su precio",
        body: "En su Existencias, por calidad. Lo explica la página siguiente.",
      },
      {
        title: "Devoluciones",
        body: "El punto devuelve lo que no vendió, con motivo: regresa a la principal y revierte su cargo.",
      },
    ],
    tips: [
      "Avisa si un precio a punto queda por debajo del costo, pero te deja seguir.",
      "Cada asignación tiene su remisión en PDF para imprimir o mandar.",
    ],
    screenshot: { name: "asignaciones", alt: "Envíos a puntos con su forma de pago" },
    access: ["assignments"],
  },
  {
    slug: "existencias",
    title: "Existencias, precios y en línea",
    who: "Cada ubicación: la bodega principal y cada punto",
    summary:
      "Lo que hay en el lugar que tienes elegido, una fila por producto y calidad, con lo que costó, el precio al que se vende y si sale en la tienda en línea.",
    steps: [
      {
        title: "Una fila por calidad",
        body: "Lo nuevo, lo bueno (usado que funciona), lo que trae detalle, lo reparable y lo que es para piezas no se venden igual, así que cada uno es su propia fila con su etiqueta de color. En la tienda y en el catálogo de Meta y Google sólo lo nuevo sale como nuevo.",
      },
      {
        title: "Lo que costó",
        body: "En un punto es lo que le pagó a la bodega por esas piezas (el precio de la asignación). En la principal es el costo promedio de lo que compraste, y sólo lo ve su admin. En «Cómo se calcula» está el detalle.",
      },
      {
        title: "Pon tu precio",
        body: 'Escribe "Tu precio" y ves en vivo cuánto ganas por pieza y por todas; con "Aplicar" queda como el precio de la venta y de la tienda. Sin precio propio, lo bueno sale al público y lo demás al de lo bueno.',
      },
      {
        title: "Decide qué sale en línea",
        body: 'El interruptor "En línea" de cada fila (o varias con la selección) la publica en la tienda de ese lugar. Cada calidad sale como un artículo aparte, con su precio.',
      },
      {
        title: "Pon el mínimo de cada producto",
        body: "En la fila nueva (o en la de buen estado si no hay nueva), «Mín.» es con cuántas piezas quieres que te avise (sin mínimo son 3; 0 = no avisar). Cuenta lo nuevo, lo bueno y lo que trae detalle. Cuando una venta, una asignación, una merma o una reparación lo deja en su mínimo o abajo, llega un aviso al teléfono de admin y ventas de ese lugar, y al día siguiente a las 8 un correo con la lista al admin.",
      },
      {
        title: "Recibe lo que te mandan",
        body: "En un punto, la pestaña Envíos de Existencias muestra lo que viene en camino: revísalo y recíbelo, o recházalo si no llegó.",
      },
    ],
    tips: [
      "En Inicio, la tarjeta «Se está acabando» enseña lo que está en su mínimo, tiene los interruptores para apagar tus avisos y, en un punto, «Pedir surtido» arma la solicitud a la bodega con lo que falta para llegar al doble del mínimo.",
      "Apagar algo en la tienda de la bodega no lo quita de la tienda de sus puntos: cada lugar decide la suya.",
      "Ponerle precio a una calidad que tu tienda no ofrece por defecto y prenderla la publica igual.",
    ],
    screenshot: { name: "existencias", alt: "Existencias por producto y calidad con su precio" },
    access: ["locationInventory"],
  },
  {
    slug: "ventas",
    title: "Ventas",
    who: "Admin y ventas de cada ubicación",
    summary:
      "Venta directa: el cliente ya sabe qué quiere y cuánto cuesta, se cobra y se entrega en ese momento. Rápida con la pistola o el teléfono, o normal con cliente, cobro parcial y nota.",
    steps: [
      {
        title: "¿Venta o cotización?",
        body: "Venta si se cobra y se entrega ya, al precio de lista. Cotización si primero hay que acordar algo: un precio especial, un descuento, un anticipo, condiciones o una fecha. La cotización aprobada se vuelve venta con un toque, así que no se captura dos veces.",
      },
      {
        title: "Venta rápida",
        body: 'El botón Vender abre la venta rápida: escanea o busca, ajusta piezas y precio, y cobra. Con "Paga con" te dice el cambio. También puedes ir armándola desde Existencias con "Al carrito": ahí ves sus precios y escoges cuál darle (público, preferente o mayoreo); el botón va diciendo cuánto llevas.',
      },
      {
        title: "Venta normal",
        body: "En Ventas → Nueva eliges al cliente, puedes cobrar sólo una parte y dejar el resto por cobrar.",
      },
      {
        title: "Cobros y cancelaciones",
        body: "Desde el detalle de la venta registras abonos o la cancelas; el inventario regresa solo.",
      },
      {
        title: "Manda la nota",
        body: "El botón WhatsApp abre el chat del cliente con la nota escrita y un enlace donde la ve y baja el PDF (ver «Mensajes por WhatsApp»).",
      },
    ],
    tips: [
      "Vender por debajo del costo avisa y no bloquea.",
      "En la principal, el precio se pone solo: el público; a un cliente preferente, su precio preferente; y desde las piezas del mayoreo, el de mayoreo (gana el más bajo). Si escribes otro precio, se respeta.",
      "Cada pieza dice en vivo cuánto ganas: en un punto contra lo que te costó; en la principal, su admin la ve contra el costo promedio.",
      "En un punto, lo que vendes de consignación se le carga al punto en ese momento.",
      "Un pedido de la tienda en línea se vuelve venta desde su ticket con «Vender».",
    ],
    screenshot: { name: "venta-rapida", alt: "Venta rápida desde el teléfono" },
    access: ["sales", "customers"],
  },
  {
    slug: "cotizaciones",
    title: "Cotizaciones",
    who: "Admin y ventas de cada ubicación",
    summary:
      "Para cuando primero hay que ponerse de acuerdo: precio, descuento, anticipo, condiciones o vigencia. Productos y conceptos libres, en PDF o por WhatsApp, que se vuelven venta cuando el cliente acepta.",
    steps: [
      {
        title: "¿Cotización o venta?",
        body: "Si el cliente paga y se lleva la mercancía ahora al precio de lista, es una venta directa. Si va a pensarlo, pide descuento, deja anticipo o hay que fijar condiciones, cotiza: no mueve inventario hasta que se aprueba y se convierte en venta.",
      },
      {
        title: "Arma la cotización",
        body: "Productos del catálogo, conceptos libres (mano de obra, envío), descuento y vigencia.",
      },
      {
        title: "Mándala",
        body: "Emítela y toca WhatsApp: le llega con un enlace donde la ve y baja el PDF. También puedes descargar el PDF o copiar el enlace (ver «Mensajes por WhatsApp»).",
      },
      {
        title: "Apruébala y conviértela",
        body: "Con anticipos registrados; al convertirla en venta se descuentan las piezas. Si no alcanzan, avisa.",
      },
    ],
    tips: [
      "En Documentos PDF pones tus datos de contacto, el pie de página, la vigencia por defecto y tus condiciones guardadas; el logo y el color salen de Marca. Cada punto puede poner sus propios datos de contacto (ver «Documentos PDF y datos de contacto»).",
      'Las condiciones marcadas como "siempre" ya vienen escritas en cada cotización nueva; las demás las agregas con "Agregar guardada".',
      "Los precios ya traen IVA incluido; el PDF lo desglosa. El cálculo está en «Cómo se calcula».",
    ],
    screenshot: {
      name: "cotizaciones",
      alt: "Cotizaciones con su estado y lo que falta por cobrar",
    },
    access: ["quotations"],
  },
  {
    slug: "documentos-pdf",
    title: "Documentos PDF y datos de contacto",
    who: "Admin de la principal (la bodega) y admin de cada punto (su contacto)",
    summary:
      "Cómo salen tus cotizaciones, notas de venta y remisiones, y qué datos de contacto ven tus clientes: los de la bodega o los del punto que los atiende.",
    steps: [
      {
        title: "Los documentos de la bodega",
        body: "En la bodega principal, Ajustes → Documentos PDF: nombre del negocio, teléfono, correo, dirección, sitio, RFC, pie de página, vigencia de las cotizaciones, IVA y marca de agua, más tus condiciones guardadas. El logo y el color salen de Marca. Es lo que sale en todos los documentos, de la principal y de los puntos.",
      },
      {
        title: "Cada punto, sus datos de contacto",
        body: "En un punto, su admin abre Ajustes → Contacto en PDF y pone el nombre, teléfono, correo y dirección de ese punto. Lo que deje vacío se toma de la bodega. El logo, los colores, el RFC, el pie y las condiciones siguen siendo de la bodega.",
      },
      {
        title: "Dónde se usan",
        body: "En las notas de venta y cotizaciones de ese punto, en la página de seguimiento de los pedidos de su tienda y en los correos de esos pedidos: si el cliente contesta, la respuesta llega al correo del punto (o al de la bodega, si el punto no puso uno). Así cada punto atiende a sus clientes.",
      },
      {
        title: "Quién los cambia",
        body: "Los de la bodega, el admin de la principal. Los de un punto, sólo el admin de ese punto: el dueño los ve, pero no los cambia, porque es el punto quien atiende a sus clientes.",
      },
    ],
    tips: [
      "Las remisiones salen siempre con los datos de la bodega: es la bodega quien entrega al punto.",
      "Un documento que ya mandaste no cambia: los datos nuevos salen en lo que generes después.",
    ],
    access: ["settings"],
  },
  {
    slug: "mensajes",
    title: "Mensajes por WhatsApp",
    who: "El admin de cada ubicación",
    summary:
      "Un toque en Runa y otro en WhatsApp: la nota, la cotización, el enlace de pago y los datos de pago salen con el mensaje listo y, en la nota y la cotización, con un enlace donde tu cliente las ve y baja el PDF. Sin costo y sin conectar nada.",
    steps: [
      {
        title: "Manda desde el detalle",
        body: "El botón WhatsApp de la nota o de la cotización abre el chat de tu cliente con el mensaje ya escrito; tú sólo le das enviar. Si el cliente no tiene teléfono, WhatsApp te deja elegir el contacto. Funciona igual en el teléfono, en iPhone y en la computadora.",
      },
      {
        title: "El enlace ya trae el PDF",
        body: "El mensaje lleva un enlace a una página con tu marca donde el cliente ve la nota o la cotización y la descarga en PDF. No enseña costos, notas internas ni quién cobró. Una cotización en borrador no se manda.",
      },
      {
        title: "Cambia los textos",
        body: "En Ajustes → Mensajes escribes cómo dice cada mensaje: nota, cotización, enlace de pago, datos de pago, aviso del pedido de la tienda y el saludo al cliente. Las palabras entre llaves, como {nombre} o {total}, se llenan solas; tócalas para ponerlas donde está el cursor. A la derecha ves cómo le llega. Vacío es el texto de siempre.",
      },
      {
        title: "Sabe qué se mandó",
        body: "El detalle dice «Último envío por WhatsApp» con cuándo y quién. Quiere decir que se abrió WhatsApp con el mensaje, no que el cliente ya lo leyó.",
      },
    ],
    tips: [
      "Cada punto tiene sus propios textos y los cambia su admin, desde su acceso.",
      "Un renglón cuyas llaves vengan vacías no se manda: por ejemplo, «Por pagar» en una nota ya pagada.",
      "¿Mandaste el enlace a quien no era? En el detalle, «Revocar enlace» (sólo admin) hace que deje de abrir; el siguiente envío lleva uno nuevo.",
      "En la computadora, WhatsApp no deja adjuntar el PDF desde el navegador: descárgalo y arrástralo al chat, o manda el mensaje con el enlace, que ya lo trae.",
      "La tienda pregunta al cliente si quiere avisos de su pedido por WhatsApp. Hoy sólo se guarda su respuesta: es el permiso para cuando los avisos sean automáticos.",
    ],
    access: ["settings"],
  },
  {
    slug: "directorio",
    title: "Directorio",
    who: "Admin de la principal",
    summary:
      "Toda la gente y los negocios con quien tratas, una sola ficha cada uno: clientes, proveedores, técnicos, encargados de tus puntos y socios.",
    steps: [
      {
        title: "Da de alta una ficha",
        body: "Directorio → Nueva ficha. Pon el nombre y marca lo que es: Cliente, Proveedor, Encargado o Socio. Puede ser varias cosas a la vez; sin marcar nada queda como contacto.",
      },
      {
        title: "Lo que cambia según su papel",
        body: "Como cliente marcas dónde compra (puede ser en varios lugares); cada uno lo ve entre sus clientes con sus propios datos, descuento y notas, y el nombre es el de la ficha. Como proveedor eliges si le compras mercancía o es técnico de reparación, y con quién tratas si es un negocio.",
      },
      {
        title: "Búscala y edítala",
        body: "Busca por nombre, teléfono (con o sin espacios), correo, dirección o notas, y filtra por papel. Si fijas su ubicación en el mapa (opcional), su dirección abre la ruta en Google Maps. Un cambio en la ficha sale igual en Clientes, Proveedores y al elegir el encargado de un punto.",
      },
      {
        title: "Archiva, no borres",
        body: "Archivar quita la ficha de todas las listas; sus ventas, compras y reparaciones se conservan y la puedes recuperar con el interruptor Archivados.",
      },
      {
        title: "Promociones por correo",
        body: "En Clientes, la columna Promociones dice quién aceptó recibirlas. Se prende sola cuando el cliente marca «Quiero recibir promociones por correo» al pedir en tu tienda, o con «Aceptó» si te lo pidió en persona (sólo si de verdad te lo pidió). Quien se da de baja desde un correo sólo vuelve si lo pide desde la tienda.",
      },
      {
        title: "Escribe a tus clientes",
        body: "Clientes → Escribir a mis clientes (el admin de cada ubicación): asunto, mensaje y, si quieres, un producto con su foto y un botón que lo abre en tu tienda. Eliges si va a todos los que aceptaron o a los que no compran hace 30, 60 o 90 días; antes de mandar ves cómo queda y a cuántos va. Sale con tu marca y cada correo trae su enlace para darse de baja.",
      },
    ],
    tips: [
      "Clientes y Proveedores siguen ahí para el día a día: son las mismas fichas vistas por papel. Lo que das de alta en ellos aparece aquí solo.",
      "Si alguien ya está en el Directorio (como proveedor, socio o contacto), al dar de alta un cliente o un proveedor elígelo en «¿Ya está en el Directorio?»: se le suma el papel y no se duplica la ficha.",
      "Las campañas tienen un tope de correos al mes que pone Runa Stock: si no te aparecen o se acabó el tope, pídelo.",
      "En un punto, quien vende sólo ve y da de alta los clientes de su punto; el Directorio completo es del admin de la principal. Si un punto da de alta un teléfono que ya compra en otro lugar, se le suma esa misma ficha (con su nombre) y no se duplica.",
    ],
    screenshot: { name: "directorio", alt: "Directorio con fichas de varios papeles" },
    access: ["customers", "suppliers"],
  },
  {
    slug: "cuentas",
    title: "Cuenta corriente de los puntos",
    who: "Admin de la principal (el punto ve la suya)",
    summary: "Cuánto te debe cada punto, desde cuándo, y sus pagos.",
    steps: [
      {
        title: "Revisa quién te debe",
        body: "Cobranza muestra el saldo de cada punto y lo más viejo sin pagar. Por omisión sólo salen los que deben; cambia el filtro para ver los que no, busca por punto o encargado y ordena por saldo, por días sin pagar o por nombre. Cada fila trae sus acciones: Estado de cuenta y Registrar pago.",
      },
      {
        title: "Lee la antigüedad",
        body: "Las columnas 0–30, 31–60, 61–90 y +90 días agrupan lo que sigue sin pagar según cuántos días tiene cada cargo (la asignación a crédito o lo vendido a consignación), no según el mes del calendario. Los pagos saldan primero lo más viejo.",
      },
      {
        title: "Registra un pago",
        body: "Toca Registrar pago en la fila del punto (o dentro de su estado de cuenta) con el monto y el método. Si deja saldo a favor, avisa.",
      },
      {
        title: "Ajustes",
        body: "Para corregir algo, un ajuste con motivo. El libro no se edita: todo queda a la vista.",
      },
    ],
    tips: ["Exporta el estado de cuenta a CSV para mandarlo al punto."],
    screenshot: { name: "cuentas", alt: "Cuenta corriente de cada punto" },
    access: ["ledger", "payments"],
  },
  {
    slug: "reportes",
    title: "Reportes y rentabilidad",
    who: "Admin de la principal",
    summary:
      "Ventas, utilidad, deuda y, en Rentabilidad, cuánto te ha dejado cada compra, cada lote y cada producto.",
    steps: [
      {
        title: "Elige el periodo",
        body: "Hoy, semana, mes o un rango. Todo se puede exportar.",
      },
      {
        title: "Rentabilidad por compra",
        body: "Lo pagado, lo recuperado, lo que falta y la proyección si vendes lo que queda a precio preferente.",
      },
      {
        title: "Por producto y proveedor",
        body: "Margen real de lo vendido y sugerencias de subir precio (sólo avisan, no cambian nada). Proveedores ordenados del que más deja al que menos.",
      },
      {
        title: "Para tu contador",
        body: "Eliges el mes (y en la principal, la ubicación) y bajas dos archivos que abren en Excel: Ventas, una fila por venta con subtotal sin IVA, IVA, descuento, envío, total, lo cobrado por método y saldo (las canceladas marcadas); y Pagos, una fila por abono cobrado en el mes, con método, referencia y quién lo registró. Si eres admin de esa ubicación y ya pediste tu cuadre de Mercado Pago, los cobros en línea traen comisión, neto y fecha de depósito.",
      },
    ],
    tips: [
      "El IVA se desglosa con la tasa de Ajustes → Documentos PDF: los precios ya lo incluyen.",
    ],
    screenshot: { name: "rentabilidad", alt: "Rentabilidad por compra" },
    access: ["reports"],
  },
  {
    slug: "calculos",
    title: "Cómo se calcula: costo, ganancia e IVA",
    who: "Cualquiera que quiera entender un número",
    summary:
      "De dónde sale cada número que ves: lo que te costó una pieza, lo que ganas al venderla, el descuento, el IVA y lo que te debe un punto. Todo se guarda en centavos exactos, sin redondeos en el camino.",
    steps: [
      {
        title: "Costo de una compra por pieza",
        body: "Es lo que pusiste en la orden de compra por cada pieza. Ejemplo: 10 cables a $40 cuestan $40 cada uno.",
      },
      {
        title: "Costo de un lote surtido",
        body: "El total del lote se reparte entre las piezas en proporción a su precio público: la que se vende más cara carga más costo. La merma vale $0 y su costo lo absorben las que sí se venden. Ejemplo: un lote de $1,000 con una pieza de $300 al público y otra de $100 queda en $750 y $250. Si una pieza no tiene precio público, toma el promedio de las demás (y te avisa).",
      },
      {
        title: "Costo promedio de la bodega principal",
        body: "Cada compra que entra se promedia con lo que ya tenías, según cuántas piezas trae cada una. Ejemplo: tenías 10 a $40 ($400) y entran 10 a $60 ($600): el promedio queda en $1,000 / 20 = $50. Es el costo que ves en Existencias de la principal y en la venta rápida, y sólo lo ve su admin.",
      },
      {
        title: "El costo que se lleva cada venta",
        body: "Al vender, la pieza sale de la compra más vieja primero (o, si va por unidad, con el costo de esa serie), así que el costo de la venta es el real de esas piezas, no el promedio. Lo que cobró un técnico al reparar se suma al costo de esa pieza.",
      },
      {
        title: "Costo en un punto",
        body: "Para un punto, lo que le costó una pieza es lo que la bodega le cobró en la asignación (precio a punto, con su descuento si se lo diste). El punto nunca ve el costo de la bodega.",
      },
      {
        title: "Ganancia",
        body: "Precio de venta menos costo, por pieza y por todas. En un punto, su ganancia es precio de venta menos precio a punto. Para la bodega, lo que deja una venta en un punto es el precio a punto menos tu costo. En Reportes, la utilidad de la bodega es lo que le entró (en la principal, el precio de venta; en un punto, el precio a punto) menos el costo de lo vendido y menos las reparaciones del periodo.",
      },
      {
        title: "Descuento",
        body: "En la cotización se escribe en porcentaje y se calcula sobre el subtotal, redondeado una sola vez. Ejemplo: 10% sobre $1,250 son $125 y el total queda en $1,125. Cuando una venta lleva descuento, para medir la ganancia se reparte entre sus piezas en proporción a su precio.",
      },
      {
        title: "IVA incluido",
        body: "Los precios ya incluyen IVA; el PDF sólo lo desglosa. Base = total / 1.16 y el IVA es lo que falta para llegar al total, así base + IVA cuadra siempre. Ejemplo: de $1,160, la base es $1,000 y el IVA $160. La tasa se pone en Documentos PDF y cada cotización guarda la que tenía al hacerse.",
      },
      {
        title: "Lo que te debe un punto",
        body: "A crédito o por adelantado, el cargo nace al enviar la asignación. En consignación, nace cuando el punto vende la pieza. Una devolución quita su cargo y cada pago lo baja. El saldo es cargos menos pagos.",
      },
      {
        title: "Rentabilidad de una compra",
        body: "Lo recuperado (lo que han dejado sus piezas vendidas) menos lo que pagaste y menos sus reparaciones. Si es negativo, es lo que falta por recuperar. La proyección suma lo que queda a precio preferente.",
      },
    ],
    tips: [
      "Vender por debajo del costo o asignar por debajo de lo que te costó avisa y no bloquea.",
      "Una pieza recibida sin costo conocido no mueve el promedio: entra, pero no lo baja a cero.",
    ],
  },
  {
    slug: "solicitudes",
    title: "Surtido de puntos",
    who: "La gente de cada punto y la bodega",
    summary:
      "El punto pide mercancía viendo lo que hay en la bodega (sin precios) o pregunta algo; la bodega contesta o lo surte.",
    steps: [
      {
        title: "Pide desde el punto",
        body: "Pedir surtido → Pedir. Elige productos y cantidades de lo que hay en la principal, o manda una pregunta.",
      },
      {
        title: "La bodega contesta o surte",
        body: 'En la principal, Surtido de puntos muestra las pendientes. Contesta, di que no con un motivo, o toca "Surtir con asignación": abre la asignación ya llena.',
      },
    ],
    tips: ["Al enviar la asignación, la solicitud queda Surtida sola."],
    access: ["requests"],
  },
  {
    slug: "tienda",
    title: "Tienda en línea y tickets",
    who: "Admin y ventas de cada ubicación",
    summary:
      "Una tienda pública por ubicación donde tus clientes piden sin cuenta; los pedidos llegan como tickets.",
    steps: [
      {
        title: "Decide qué se vende en línea",
        body: 'Cada lugar lo decide en su Existencias, junto al precio y por calidad: el interruptor "En línea" de cada fila (o varias a la vez con la selección). Un mouse bueno y uno para piezas salen como dos artículos, cada uno con su precio. El catálogo es sólo el diccionario de productos. Apagar algo en tu tienda no lo quita de la de tus puntos.',
      },
      {
        title: "Abre tu tienda",
        body: "En Tienda en línea pones tu WhatsApp, un mensaje, qué condiciones ofreces (buenas, con detalle, para piezas…) y si publicas todo lo que hay (menos lo que apagues) o sólo lo que prendas. Cada punto puede tener la suya con su propio enlace (por ejemplo /tu-bodega/p/punto-centro). El admin de la principal elige ahí también si todas las tiendas se ven claras, oscuras o como las tenga el cliente.",
      },
      {
        title: "Tu catálogo en Facebook, Instagram, WhatsApp y Google",
        body: "Con dominio propio, en Ajustes → Tienda copias la dirección de tu catálogo (tudominio.com/catalogo.xml; la de un punto, tudominio.com/p/punto/catalogo.xml) y la pegas una vez en Commerce Manager de Meta (feed programado) y en Google Merchant Center. Tu catálogo de WhatsApp Business se conecta al de Meta. Sale lo mismo que en tu tienda, con precio y foto; cambias un precio o se acaba algo y en la siguiente lectura cambia allá. Al tocar un producto en Facebook o Google, tu cliente llega a tu tienda con ese producto abierto. «Revisar qué sale» te dice qué se queda fuera por no tener precio o foto.",
      },
      {
        title: "Atiende los tickets",
        body: "En Pedidos en línea arrastra cada pedido: nuevo, preparando, listo, entregado. El menú avisa cuántos nuevos esperan. El cliente ve cómo va en su página de seguimiento, puede bajar su PDF y mandarse el enlace por WhatsApp. Su teléfono en el ticket abre WhatsApp con el aviso de Ajustes → Mensajes.",
      },
      {
        title: "Vende o cotiza",
        body: 'Con el precio de la tienda, "Vender" abre la venta con lo pedido ya cargado. Si hay que acordar precio, descuento, anticipo o condiciones, "Generar cotización". Cada ticket va por un solo camino: el que tiene cotización se vende al aprobarla. Ningún ticket se entrega sin su venta: al pasarlo a Entregado se vende ahí mismo o se aprueba su cotización (y ahí tiene que alcanzar el inventario). El que ya tiene venta no se cancela: primero se cancela la venta.',
      },
    ],
    tips: [
      "La tienda sólo muestra cantidades disponibles, nunca costos.",
      "Tus clientes buscan, filtran por calidad (con los mismos colores del panel), ordenan por nombre, precio o disponibilidad, y tocan la foto para verla en grande con su precio y «Agregar al pedido». Se ven 10 artículos por página.",
      "Tu gente entra al panel desde la tienda con «Iniciar sesión», arriba a la derecha.",
      "Con dominio propio: si la tienda está cerrada, tu dominio abre directo en el inicio de sesión. Si le pones una ruta (por ejemplo /tienda), la tienda vive ahí y tu dominio sin ruta siempre abre el inicio de sesión.",
      "El precio de la tienda es el mismo que el de la venta: el de esa calidad en Existencias o, sin él, el público.",
      "Si la tienda de la bodega principal no se ha guardado, su enlace muestra la tienda cerrada.",
    ],
    screenshot: { name: "tienda", alt: "Tienda en línea de la bodega" },
    access: ["storefront", "tickets"],
  },
  {
    slug: "datos-de-pago",
    title: "Datos de pago",
    who: "Admin de cada ubicación (los edita) y ventas (los consulta)",
    summary:
      "Tu CLABE, tarjeta o link de pago para que tus clientes te paguen directo. Runa Stock no recibe ni verifica el dinero: tú confirmas el pago en tu banco.",
    steps: [
      {
        title: "Pon tus datos",
        body: "En Ajustes → Cobro llenas beneficiario, banco, CLABE y, si quieres, una tarjeta para depósito en tienda de conveniencia, un link de pago tuyo (sólo https://) e instrucciones. La CLABE se revisa con su dígito verificador al escribirla: aun así, compárala con tu estado de cuenta, porque un dígito mal manda el dinero a otra cuenta. Cada ubicación tiene los suyos: los de un punto los pone su admin; ni el dueño ni el admin de la principal los ven ni los cambian (el dueño sólo ve si el punto los publicó).",
      },
      {
        title: "Qué ve el cliente y cuándo",
        body: "Con «Mostrar al cliente» encendido, la página de seguimiento de su ticket muestra «Cómo pagar» sólo cuando ya lo pasaste a venta o a cotización enviada y tiene saldo. Ve el saldo (no el total estimado de la tienda), tus datos con botón para copiarlos y que use el folio del ticket (T-…) como concepto. Antes de que lo confirmes no ve nada: no se cobra lo que no has revisado. Al quedar el saldo en 0 ve «Pagado».",
      },
      {
        title: "Compártelos desde el ticket",
        body: "En Pedidos en línea, cada pedido con venta o cotización dice «Por cobrar» y cuánto, o «Pagado». Con saldo, «Compartir datos de pago» le manda por WhatsApp el monto, tus datos y el enlace de seguimiento, o lo copia para pegarlo donde quieras.",
      },
      {
        title: "Registra el pago cuando lo veas en tu banco",
        body: "Abre la venta o la cotización y usa «Registrar un pago». Pon la referencia (el folio de la terminal o la operación del banco): sale en el detalle, en el PDF y la encuentras en la búsqueda de ventas para cruzar tus depósitos. La referencia también sirve para cobros en mostrador con tarjeta o transferencia.",
      },
    ],
    tips: [
      "Revisa el depósito en tu banco antes de registrar el pago. Los comprobantes (capturas, PDF) se falsifican fácil: lo que cuenta es el dinero en tu cuenta.",
      "Runa Stock no recibe, no retiene y no verifica pagos, y no cobra comisión: el dinero va directo de tu cliente a tu cuenta.",
      "Aclaraciones, reembolsos y facturas son entre tú y tu cliente. Si devuelves dinero, hazlo por tu banco y deja nota en la venta; para deshacer una venta, cancélala.",
      "Apagar «Mostrar al cliente» guarda tus datos pero deja de mostrarlos.",
    ],
    access: ["storefront", "tickets"],
  },
  {
    slug: ONLINE_PAYMENTS_GUIDE_SLUG,
    title: "Cobro en línea con Mercado Pago",
    who: "Admin de cada ubicación (conecta su cuenta) y ventas (manda los enlaces)",
    summary:
      "Tus clientes pagan con tarjeta, saldo o en OXXO y el dinero llega directo a tu cuenta de Mercado Pago. Runa Stock no lo recibe, no lo retiene y no cobra comisión.",
    steps: [
      {
        title: "Quién es responsable de qué",
        body: "El dinero cae directo en la cuenta de Mercado Pago de cada ubicación. Runa Stock sólo da la conexión: no recibe el dinero, no lo retiene, no lo ve y no cobra comisión. Reembolsos, contracargos, garantías, facturas (CFDI) e impuestos son de quien vende, como en mostrador.",
      },
      {
        title: "Quién conecta y qué necesitas",
        body: "Sólo el admin de cada ubicación conecta, en Ajustes → Cobro, su propia cuenta de Mercado Pago (verificada). El dueño de la bodega no ve ni toca las cuentas de los puntos: sólo ve qué ubicaciones cobran en línea. Si quien conectó deja de ser admin ahí, la conexión se corta sola. Las cuentas nuevas pueden recibir el dinero a 7 días al principio: eso lo decide Mercado Pago.",
      },
      {
        title: "Comisiones",
        body: "Las cobra Mercado Pago a tu cuenta según el plazo que tengas configurado ahí (al instante, a 7, 14 o 30 días) y el medio de pago; los meses sin intereses llevan sobretasa. Runa Stock cobra 0 por venta. Puedes usar la misma cuenta de tu terminal.",
      },
      {
        title: "Depósitos y comisiones",
        body: "En Ajustes → Cobro → Depósitos y comisiones, el admin elige 7, 30 o 90 días y toca «Pedir a Mercado Pago». Mercado Pago arma su reporte de dinero liberado en unos minutos; luego «Revisar» enseña lo cobrado, la comisión, los impuestos retenidos y el neto que cayó a tu cuenta, venta por venta con su folio. Lo que cobraste fuera de Runa sale aparte como «otros movimientos». Pedir el mismo periodo otra vez no duplica nada.",
      },
      {
        title: "Al confirmar o al pedir",
        body: "En Ajustes → Cobro eliges cuándo se cobra. «Al confirmar» (lo de siempre): el cliente manda su pedido, tú revisas, lo pasas a venta o cotización y con «Cobrar en línea» generas el enlace; el cliente también lo ve en el seguimiento de su pedido. «Al pedir»: el botón de la tienda dice «Pagar» y lleva a Mercado Pago; al aprobarse el pago, la venta, el abono y el ticket se crean solos y la existencia se descuenta en ese momento. Úsalo sólo si tu inventario es confiable: si vendiste algo que ya no tenías, se registra con aviso y te toca surtirlo o reembolsar.",
      },
      {
        title: "Anticipos",
        body: "«Cobrar en línea» propone el saldo de la venta o cotización. Puedes cobrar menos (un anticipo) y el resto después, pero nunca más que el saldo. Cada pago aprobado aparece solo en la venta como abono «En línea».",
      },
      {
        title: "OXXO y efectivo",
        body: "Con «Al pedir» puedes aceptar OXXO y pagos en efectivo. El pedido queda «Esperando pago» hasta 3 días; en ese tiempo la existencia no se aparta. Si el cliente paga, el pedido se vende solo; si vence, se cancela solo y el cliente recibe el aviso.",
      },
      {
        title: "Envíos",
        body: "En Ajustes → Entrega decides si entregas a domicilio y cuánto cuesta: fijo, gratis desde cierto monto o «se cobra aparte» (lo arreglas con el cliente). El costo lo calcula Runa Stock con tu configuración, nunca el que mande el navegador del cliente. El envío va como línea «Envío» en la venta y sale aparte en Reportes. En el ticket anotas paquetería y guía, y el cliente lo ve «En camino». La entrega es responsabilidad de quien vende.",
      },
      {
        title: "Reembolsos",
        body: "El admin de la ubicación, en la venta o la cotización pagada con Mercado Pago (en línea o con terminal), toca «Reembolsar», elige el pago, el monto (todo lo que queda de ese pago o menos) y escribe el motivo. El dinero regresa a la tarjeta o cuenta del cliente, la venta muestra el abono negativo y el motivo queda anotado con quién y cuándo. No se puede deshacer y no cancela la venta: si la mercancía regresó o no se entregó, cancélala aparte para que vuelva la existencia. Lo que reembolses desde la app de Mercado Pago también se registra solo.",
      },
      {
        title: "Contracargos",
        body: "Un contracargo es cuando el cliente desconoce el cargo con su banco. Mercado Pago te avisa por correo y te pide evidencia (ticket, guía de envío, conversación) en el plazo que te indique; si lo pierdes, descuenta el monto de tu cuenta. Se responde desde tu cuenta de Mercado Pago; Runa Stock sólo lo marca en la venta.",
      },
      {
        title: "Cobrar en mostrador con terminal Point Smart",
        body: "Sólo funciona con Point Smart (1 y 2): Point Air, Mini y Plus no se conectan a sistemas. El admin, en Ajustes → Cobro → Terminal Point Smart, busca las terminales de su cuenta y elige «Usar esta»; antes, en la app de Mercado Pago, la terminal debe estar asignada a una sucursal y una caja. Runa la pasa a modo punto de venta (reiníciala). En la venta o la cotización, «Cobrar con terminal» manda el monto; el cliente paga en la terminal y el abono se registra solo como «Tarjeta». Si la terminal rechaza o el cobro vence (15 minutos), no se registra nada y puedes volver a cobrar. Para usar la terminal sola otra vez, cámbiala a modo normal desde su menú.",
      },
      {
        title: "Conexión vencida o desconectada",
        body: "La conexión dura 180 días y se renueva sola al usarse. Si Mercado Pago la rechaza (cambiaste la contraseña o retiraste el permiso), Ajustes → Cobro dice «Hay que reconectar» y la tienda regresa a tus datos de pago o al trato por WhatsApp hasta que reconectes. Desconectar no borra ventas ni pagos ya registrados; los enlaces que ya mandaste dejan de registrarse solos.",
      },
    ],
    tips: [
      "¿Runa Stock puede ver mi saldo? No. Recibe el aviso de cada pago para registrarlo en la venta y, sólo cuando tú lo pides, el reporte de dinero liberado para enseñarte comisiones y depósitos.",
      "¿Puedo usar la cuenta de mi terminal? Sí: es la misma cuenta de Mercado Pago.",
      "¿El cliente está enfrente y no tienes terminal? En «Enlace de pago», «Mostrar QR»: lo escanea con su cámara y paga desde su teléfono.",
      "Venta nueva con terminal: «Registrar y cobrar con terminal» registra la venta sin cobro y abre el cobro en la terminal.",
      "¿Quién le factura al cliente? Tú, como en cualquier venta.",
      "Si un pago no aparece en la venta, revisa en tu cuenta de Mercado Pago que esté aprobado: el registro llega solo en unos segundos.",
    ],
    access: ["storefront", "tickets"],
    flag: "enableOnlinePayments",
  },
  {
    slug: "marca",
    title: "Marca y dominio propio",
    who: "Admin de la principal",
    summary:
      "Tu nombre y enlace, tus colores, tu logo y cómo llamas a tus puntos; y, si quieres, tu tienda en tu propio dominio.",
    steps: [
      {
        title: "Nombre y enlace de tu bodega",
        body: "El dueño, en Marca, cambia una vez el nombre con el que su gente ve la bodega y el enlace de su panel y su tienda (por ejemplo /cdr). Los enlaces viejos siguen llegando. Si necesitas otro cambio, pídelo a soporte.",
      },
      {
        title: "Pon tus colores y logo",
        body: "En Marca eliges color principal, secundario y de acento, con vista previa en claro y oscuro. Avisa si un color se lee mal. Si la tienda en línea se ve clara u oscura se elige en Tienda en línea.",
      },
      {
        title: "Nombra a tus puntos",
        body: "Si les dices sucursales, tiendas o franquicias, el panel los llama así.",
      },
      {
        title: "Dominio propio",
        body: "Es un extra que se pide a soporte de Runa Stock. Con él, tu tienda y el acceso de tu equipo quedan en tu dirección con tu marca, y en Marca se habilita «App en tu dominio»: el ícono y el nombre de la app que se instala desde ahí, también el de la pestaña.",
      },
      {
        title: "Al compartir tu enlace",
        body: "En Marca escribes la descripción que sale al mandar tu enlace por WhatsApp, Facebook o Telegram, con una tarjeta de ejemplo. Funciona con o sin dominio propio. Si la dejas vacía, dice «Sitio oficial de» y el nombre de tu bodega.",
      },
      {
        title: "Descarga tus datos",
        body: "Al final de Marca, «Exportar toda la bodega» baja un archivo con todo: puntos, equipo, directorio, productos, existencias, compras, asignaciones, ventas, cotizaciones, pedidos, cuentas y movimientos. Los nombres van en español y el dinero en pesos.",
      },
    ],
    tips: [],
    screenshot: { name: "marca", alt: "Colores y logo de la bodega con vista previa" },
    access: ["settings"],
  },
];

export function guideModule(slug: string): GuideModule | null {
  return GUIDE_MODULES.find((entry) => entry.slug === slug) ?? null;
}

/** Las páginas que la guía pública lista con estas banderas globales (§9.5). */
export function publicGuideModules(flags: PublicGuideFlags): GuideModule[] {
  return GUIDE_MODULES.filter((entry) => !entry.flag || flags[entry.flag]);
}

/**
 * Qué página de la guía explica cada pantalla del panel (primer segmento después de
 * `/{bodega}/`). Lo usa el botón de ayuda del encabezado; una pantalla sin entrada no lo muestra.
 */
const GUIDE_BY_SCREEN: Record<string, string> = {
  inicio: "primeros-pasos",
  puntos: "primeros-pasos",
  equipo: "roles",
  catalogo: "catalogo",
  proveedores: "directorio",
  compras: "compras",
  inventario: "inventario",
  existencias: "existencias",
  reparaciones: "inventario",
  asignaciones: "asignaciones",
  ventas: "ventas",
  cotizaciones: "cotizaciones",
  documentos: "documentos-pdf",
  ajustes: "tienda",
  directorio: "directorio",
  clientes: "directorio",
  cuentas: "cuentas",
  reportes: "reportes",
  solicitudes: "solicitudes",
  tienda: "tienda",
  cobro: "datos-de-pago",
  tickets: "tienda",
  marca: "marca",
  mensajes: "mensajes",
};

/**
 * Con cobro en línea encendido para la bodega (también en piloto), Cobro y Entrega explican
 * Mercado Pago; si no, Cobro sigue en "Datos de pago" y Entrega no existe.
 */
const ONLINE_GUIDE_BY_SCREEN: Record<string, string> = {
  cobro: ONLINE_PAYMENTS_GUIDE_SLUG,
  entrega: ONLINE_PAYMENTS_GUIDE_SLUG,
};

export function guideForScreen(
  screen: string | undefined,
  flags: Partial<PublicGuideFlags> = {},
): GuideModule | null {
  const slug = screen
    ? ((flags.enableOnlinePayments ? ONLINE_GUIDE_BY_SCREEN[screen] : undefined) ??
      GUIDE_BY_SCREEN[screen])
    : undefined;
  return slug ? guideModule(slug) : null;
}
