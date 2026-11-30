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
};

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
        body: "En Puntos registras cada lugar que revende, con su forma de pago por defecto. En Equipo invitas a cada persona por correo y le das un rol por ubicación: admin, ventas u operaciones.",
      },
      {
        title: "Carga el catálogo y lo que ya tienes",
        body: "Da de alta tus productos y, si ya tienes la mercancía, usa Entrada de inventario (en Inventario o en la ficha del producto): buscas el producto (o lo das de alta ahí mismo si no está en el catálogo), pones cantidades o series y lo que te costó cada pieza. Lo que compres de aquí en adelante entra con una orden de compra.",
      },
      {
        title: "Activa los avisos",
        body: "Toca la campana de arriba y activa los avisos en cada dispositivo (teléfono y computadora). Te llegan aunque tengas la app cerrada: pedido nuevo de la tienda, solicitud de un punto y su respuesta, asignación en camino y cotización aprobada, sólo los que tu rol puede ver. En iPhone, primero agrega la app a tu pantalla de inicio.",
      },
    ],
    tips: [
      "Runa Stock necesita internet: sin conexión se pausa la venta y la recepción para no perder nada.",
      "Una persona puede estar en varios puntos, con un rol distinto en cada uno.",
      "En Directorio tienes a toda la gente con quien tratas, una ficha por persona: ahí das de alta a los encargados de tus puntos.",
    ],
    screenshot: { name: "inicio", alt: "Inicio de la bodega con sus indicadores" },
  },
  {
    slug: "catalogo",
    title: "Catálogo y proveedores",
    who: "Admin y operaciones de la principal",
    summary:
      "Cada producto una sola vez, con su precio público, su precio directo y sus códigos de barras.",
    steps: [
      {
        title: "Da de alta el producto",
        body: 'Nombre, marca, categoría, fotos y precio público. Marca "por unidad" si cada pieza lleva su propio número de serie y quieres seguirla una por una; si las piezas son iguales, se maneja por cantidad.',
      },
      {
        title: "Ponle su precio directo",
        body: "Es lo que cobras en la bodega principal. El precio a cada punto se decide al asignar.",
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
    ],
    screenshot: { name: "catalogo", alt: "Catálogo de productos con precios y códigos" },
  },
  {
    slug: "compras",
    title: "Órdenes de compra y recepción",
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
        body: 'Cuando pruebes, toca "Clasificar" y reparte entre bueno, con detalle, reparable, merma o para piezas (lo que va por unidad pide su serie). Eso entra al inventario y ya se vende; lo demás espera, aunque tardes semanas.',
      },
      {
        title: "Prorratea y cierra",
        body: "Con todo el lote clasificado, al prorratear su costo se reparte entre las piezas por su precio público; la merma queda en $0. La orden se cierra cuando no queda nada por revisar.",
      },
    ],
    tips: [
      "¿Clasificaste algo mal? Mientras la orden siga abierta, regrésalo a por revisar con la flecha de su etiqueta.",
      "Lo que está por revisar se ve arriba del Inventario para no olvidarlo.",
      "¿Ya tenías la mercancía antes de empezar? No hace falta una orden: usa Entrada de inventario.",
      "Las fotos de la nota o la factura se guardan en la orden.",
    ],
    screenshot: { name: "compra-lote", alt: "Orden de compra con un lote surtido recibido" },
  },
  {
    slug: "inventario",
    title: "Inventario, merma y reparaciones",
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
    tips: ["Desde aquí seleccionas filas para asignarlas a un punto."],
    screenshot: { name: "inventario", alt: "Inventario por producto, ubicación y condición" },
  },
  {
    slug: "asignaciones",
    title: "Asignaciones a puntos",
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
        body: 'En Existencias hay una fila por producto y condición, con su etiqueta de color: lo bueno, lo que trae detalle y lo que es para piezas no se venden igual. Cada fila dice cuánto le costó, el público y "Tu precio"; al escribirlo ve en vivo cuánto gana por pieza y por todas, y con "Aplicar" queda como precio de su venta. Sin precio propio, lo bueno sale al público y lo demás al de lo bueno. En su tienda cada calidad sale con su precio. La bodega principal tiene su propia Existencias igual.',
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
    screenshot: { name: "asignaciones", alt: "Asignaciones a puntos con su forma de pago" },
  },
  {
    slug: "ventas",
    title: "Ventas",
    who: "Admin y ventas de cada ubicación",
    summary:
      "Venta rápida con la pistola o el teléfono, o venta normal con cliente, cobro parcial y nota.",
    steps: [
      {
        title: "Venta rápida",
        body: 'El botón Vender abre la venta rápida: escanea o busca, ajusta piezas y precio, y cobra. Con "Paga con" te dice el cambio.',
      },
      {
        title: "Venta normal",
        body: "En Ventas → Nueva eliges al cliente, puedes cobrar sólo una parte y dejar el resto por cobrar.",
      },
      {
        title: "Cobros y cancelaciones",
        body: "Desde el detalle de la venta registras abonos o la cancelas; el inventario regresa solo.",
      },
    ],
    tips: [
      "Vender por debajo del costo avisa y no bloquea.",
      "Cada pieza dice en vivo cuánto ganas: en un punto contra lo que te costó; en la principal, su admin la ve contra el costo promedio.",
      "En un punto, lo que vendes de consignación se le carga al punto en ese momento.",
    ],
    screenshot: { name: "venta-rapida", alt: "Venta rápida desde el teléfono" },
  },
  {
    slug: "cotizaciones",
    title: "Cotizaciones",
    who: "Admin y ventas de cada ubicación",
    summary:
      "Presupuestos con productos y conceptos libres, en PDF o por WhatsApp, que se vuelven venta cuando el cliente acepta.",
    steps: [
      {
        title: "Arma la cotización",
        body: "Productos del catálogo, conceptos libres (mano de obra, envío), descuento y vigencia.",
      },
      {
        title: "Mándala",
        body: "Descarga el PDF o compártela por WhatsApp.",
      },
      {
        title: "Apruébala y conviértela",
        body: "Con anticipos registrados; al convertirla en venta se descuentan las piezas. Si no alcanzan, avisa.",
      },
    ],
    tips: [
      "En Documentos PDF pones tus datos de contacto, el pie de página, la vigencia por defecto y tus condiciones guardadas; el logo y el color salen de Marca. Aplica a cotizaciones, notas de venta y remisiones.",
      'Las condiciones marcadas como "siempre" ya vienen escritas en cada cotización nueva; las demás las agregas con "Agregar guardada".',
    ],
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
    ],
    tips: [
      "Clientes y Proveedores siguen ahí para el día a día: son las mismas fichas vistas por papel. Lo que das de alta en ellos aparece aquí solo.",
      "Si alguien ya está en el Directorio (como proveedor, socio o contacto), al dar de alta un cliente o un proveedor elígelo en «¿Ya está en el Directorio?»: se le suma el papel y no se duplica la ficha.",
      "En un punto, quien vende sólo ve y da de alta los clientes de su punto; el Directorio completo es del admin de la principal. Si un punto da de alta un teléfono que ya compra en otro lugar, se le suma esa misma ficha (con su nombre) y no se duplica.",
    ],
    screenshot: { name: "directorio", alt: "Directorio con fichas de varios papeles" },
  },
  {
    slug: "cuentas",
    title: "Cuenta corriente de los puntos",
    who: "Admin de la principal (el punto ve la suya)",
    summary: "Cuánto te debe cada punto, desde cuándo, y sus pagos.",
    steps: [
      {
        title: "Revisa quién te debe",
        body: "Cuentas muestra el saldo de cada punto y lo más viejo sin pagar. Cada fila trae sus acciones: Estado de cuenta y Registrar pago.",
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
        body: "Lo pagado, lo recuperado, lo que falta y la proyección si vendes lo que queda a precio directo.",
      },
      {
        title: "Por producto y proveedor",
        body: "Margen real de lo vendido y sugerencias de subir precio (sólo avisan, no cambian nada). Proveedores ordenados del que más deja al que menos.",
      },
    ],
    tips: [],
    screenshot: { name: "rentabilidad", alt: "Rentabilidad por compra" },
  },
  {
    slug: "solicitudes",
    title: "Solicitudes de los puntos",
    who: "La gente de cada punto y la bodega",
    summary:
      "El punto pide mercancía viendo lo que hay en la bodega (sin precios) o pregunta algo; la bodega contesta o lo surte.",
    steps: [
      {
        title: "Pide desde el punto",
        body: "Solicitudes → Pedir. Elige productos y cantidades de lo que hay en la principal, o manda una pregunta.",
      },
      {
        title: "La bodega contesta o surte",
        body: 'En la principal, Solicitudes muestra las pendientes. Contesta, di que no con un motivo, o toca "Surtir con asignación": abre la asignación ya llena.',
      },
    ],
    tips: ["Al enviar la asignación, la solicitud queda Surtida sola."],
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
        body: "En Tienda en línea pones tu WhatsApp, un mensaje, qué condiciones ofreces (buenas, con detalle, para piezas…) y si publicas todo lo que hay (menos lo que apagues) o sólo lo que prendas. Cada punto puede tener la suya con su propio enlace (por ejemplo /tu-bodega/p/punto-centro).",
      },
      {
        title: "Atiende los tickets",
        body: "En Tickets arrastra cada pedido: nuevo, preparando, listo, entregado. El menú avisa cuántos nuevos esperan. El cliente ve cómo va en su página de seguimiento, puede bajar su PDF y mandarse el enlace por WhatsApp.",
      },
      {
        title: "Vende o cotiza",
        body: 'Con el precio de la tienda, "Vender" abre la venta con lo pedido ya cargado. Si hay que acordar precio, descuento, anticipo o condiciones, "Generar cotización". Al entregarlo, "Entregar y registrar venta" hace lo mismo.',
      },
    ],
    tips: [
      "La tienda sólo muestra cantidades disponibles, nunca costos.",
      "El precio de la tienda es el mismo que el de la venta: el de esa calidad en Existencias; en la principal, sin él, el directo del catálogo.",
      "Si la tienda de la bodega principal no se ha guardado, su enlace muestra la tienda cerrada.",
    ],
    screenshot: { name: "tienda", alt: "Tienda en línea de la bodega" },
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
        body: "En Marca eliges color principal, secundario y de acento, con vista previa en claro y oscuro. Avisa si un color se lee mal.",
      },
      {
        title: "Nombra a tus puntos",
        body: "Si les dices sucursales, tiendas o franquicias, el panel los llama así.",
      },
      {
        title: "Dominio propio",
        body: "Pídelo al administrador de la plataforma: tu tienda y tu login quedan en tu dominio con tu marca.",
      },
    ],
    tips: [],
    screenshot: { name: "marca", alt: "Colores y logo de la bodega con vista previa" },
  },
];

export function guideModule(slug: string): GuideModule | null {
  return GUIDE_MODULES.find((entry) => entry.slug === slug) ?? null;
}

/**
 * Qué página de la guía explica cada pantalla del panel (primer segmento después de
 * `/{bodega}/`). Lo usa el botón de ayuda del encabezado; una pantalla sin entrada no lo muestra.
 */
const GUIDE_BY_SCREEN: Record<string, string> = {
  inicio: "primeros-pasos",
  puntos: "primeros-pasos",
  equipo: "primeros-pasos",
  catalogo: "catalogo",
  proveedores: "directorio",
  compras: "compras",
  inventario: "inventario",
  existencias: "inventario",
  reparaciones: "inventario",
  asignaciones: "asignaciones",
  ventas: "ventas",
  cotizaciones: "cotizaciones",
  documentos: "cotizaciones",
  ajustes: "tienda",
  directorio: "directorio",
  clientes: "directorio",
  cuentas: "cuentas",
  reportes: "reportes",
  solicitudes: "solicitudes",
  tienda: "tienda",
  tickets: "tienda",
  marca: "marca",
};

export function guideForScreen(screen: string | undefined): GuideModule | null {
  const slug = screen ? GUIDE_BY_SCREEN[screen] : undefined;
  return slug ? guideModule(slug) : null;
}
