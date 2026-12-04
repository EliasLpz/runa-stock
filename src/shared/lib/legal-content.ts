export type LegalSection = {
  title: string;
  body: string[];
};

/**
 * Texto legal de Runa Stock: fuente única de `/legal/terminos`, `/legal/privacidad` y del
 * `LegalAcceptanceGate`.
 *
 * Datos del responsable, pago, plazos y jurisdicción confirmados por Elias (29-nov-2026). Conviene
 * que un abogado lo revise; no es asesoría legal.
 *
 * `LEGAL_TERMS_VERSION` se sube sólo cuando cambia una cláusula de fondo: hacerlo obliga a todas
 * las cuentas a volver a aceptar.
 */
export const LEGAL_LAST_UPDATED = "3 de diciembre de 2026";
/** `.2`: la V1 (Fase 16) suma la tienda pública, los dominios propios, la baja y la jurisdicción.
 * `.3` (fase 2): registro de errores en Google Cloud, correos con Resend y el correo opcional de
 * quien pide en la tienda. `.4` (Fase 17): datos de pago que publica cada ubicación; Runa Stock no
 * recibe, no retiene ni verifica pagos. `.5` (Fase 18): cobro en línea con la cuenta de Mercado
 * Pago de cada ubicación; Runa Stock no es parte de la compraventa ni cobra comisión; envíos con
 * dirección de entrega y cobro al pedir (todo en la .5, que aún no salía a producción).
 * `2026-12-03.1` (Fase 25): campañas de correo de cada bodega a sus clientes, sólo con su permiso y
 * con baja en cada correo, y las novedades del servicio por correo. */
export const LEGAL_TERMS_VERSION = "2026-12-03.1";

export const TERMS_SECTIONS: LegalSection[] = [
  {
    title: "1. Quién presta el servicio",
    body: [
      "Runa Stock es un sistema de inventario y ventas para bodegas y sus puntos de venta, operado por José Elías López Durán, con domicilio en Mineral de la Reforma, Hidalgo, México. Contacto: support@runaforge.app.",
    ],
  },
  {
    title: "2. Cuentas y bodegas",
    body: [
      "Cada cuenta puede crear una bodega propia. Una bodega nueva queda en revisión hasta que el administrador de la plataforma la aprueba; mientras tanto no puede operar.",
      "Eres responsable de lo que hagan las personas a las que des acceso a tu bodega o a tus puntos, y de mantener segura tu contraseña.",
    ],
  },
  {
    title: "3. Pago y suspensión",
    body: [
      "El uso de Runa Stock se acuerda y se paga fuera de la plataforma. El precio se pacta con cada bodega, en pesos mexicanos, por periodo mensual o anual, y se paga por transferencia bancaria. El IVA se aplica como se indique en la cotización. Si necesitas factura (CFDI) la pides al pagar; si no, el pago se incluye en la factura global. Al renovar, el precio puede ajustarse; el cambio se avisa con al menos 30 días de anticipación al fin del periodo.",
      "El responsable puede suspender una bodega o una cuenta por falta de pago, uso indebido o a petición de su dueño. Suspender no borra la información: al reactivarse, todo sigue donde estaba.",
    ],
  },
  {
    title: "4. Tu información",
    body: [
      "Los productos, compras, ventas, precios, clientes y movimientos que registres son tuyos. El responsable no los vende ni los usa para fines distintos a prestarte el servicio.",
      "Puedes pedir una copia o la baja de tu información escribiendo a support@runaforge.app.",
      "La plataforma te manda correos del servicio, como invitaciones al equipo de una bodega o el aviso de que tu bodega fue aprobada. No manda publicidad.",
    ],
  },
  {
    title: "5. Disponibilidad y responsabilidad",
    body: [
      "Runa Stock requiere conexión a internet. Se procura que el servicio esté disponible siempre, pero puede haber interrupciones por mantenimiento o fallas de terceros (Google Firebase y Google Cloud, o Resend para los correos).",
      "Para detectar y corregir fallas, la plataforma registra los errores técnicos que ocurren al usarla (qué falló, en qué pantalla, con qué versión y desde qué navegador), sin el contenido de lo que capturas. El detalle está en el Aviso de privacidad.",
      "Las cifras de inventario, deuda y utilidad dependen de lo que se capture. Revisa tus movimientos; el responsable no responde por decisiones tomadas con datos mal capturados. En cualquier caso, su responsabilidad se limita al monto que la bodega le haya pagado en los 12 meses anteriores al hecho que la origine.",
    ],
  },
  {
    title: "6. Tienda en línea, tickets y dominio propio",
    body: [
      "Si abres una tienda en línea, tú decides qué publicas y a qué precio, y respondes ante tus clientes por lo que vendes y entregas. Un pedido de la tienda es un ticket para que tú lo atiendas.",
      "Si conectas un dominio propio, debe ser tuyo o tener permiso de su titular. El responsable puede desconectarlo si se usa para engañar o para algo ilícito.",
      "Cada ubicación (la bodega principal o un punto) puede publicar sus propios datos de pago (CLABE, tarjeta o un link de pago suyo) para que sus clientes le paguen directo. Los publica su administrador bajo su responsabilidad y deben ser de una cuenta a nombre del negocio o con permiso de su titular. Runa Stock no recibe, no retiene y no verifica esos pagos ni cobra comisión por ellos: el dinero va directo de tu cliente a la cuenta que publicaste. Confirmar que el pago llegó, las aclaraciones, los reembolsos y las facturas son entre la ubicación y su cliente.",
      "Donde esté disponible, cada ubicación puede conectar su propia cuenta de Mercado Pago para mandar enlaces de pago a sus clientes. Mercado Pago es un tercero con sus propios términos y comisiones, que se cobran a la cuenta de la ubicación. Runa Stock no es parte de la compraventa, no recibe ni retiene el dinero, no cobra comisión por estos pagos y no puede reembolsarlos: el pago va directo de tu cliente a tu cuenta de Mercado Pago. Runa Stock sólo registra en la venta lo que Mercado Pago le confirma. Si la ubicación cobra al pedir, la venta se hace sola cuando Mercado Pago aprueba el pago, aunque ya no alcance la existencia: la ubicación decide si consigue la mercancía o reembolsa. Los envíos, su costo y la entrega son responsabilidad de la ubicación que vende. Los reembolsos, los contracargos, las aclaraciones y las facturas (CFDI) son responsabilidad de la ubicación que cobró. Puedes desconectar tu cuenta cuando quieras; también se desconecta si dejas de ser admin de esa ubicación o se archiva.",
    ],
  },
  {
    title: "7. Uso aceptable",
    body: [
      "No se permite usar Runa Stock para mercancía ilícita, para suplantar a otro negocio, ni para intentar entrar a bodegas ajenas o saturar el servicio. Hacerlo es motivo de suspensión inmediata.",
      "Las campañas por correo, donde estén activas, sólo pueden ir a clientes que dieron su permiso para recibir promociones. Marcar ese permiso sin que el cliente lo haya dado, o mandar engaños o contenido ilícito, es motivo de apagar las campañas de la bodega o de suspenderla. Cada bodega tiene un tope de correos al mes que fija el responsable.",
    ],
  },
  {
    title: "8. Baja y conservación",
    body: [
      "Puedes pedir la baja de tu bodega en cualquier momento. Antes se te entrega una copia de tu información si la pides; después se borra en un plazo de 30 días, salvo lo que la ley obligue a conservar (por ejemplo, los registros fiscales, durante 5 años).",
    ],
  },
  {
    title: "9. Ley aplicable",
    body: [
      "Estos términos se rigen por las leyes de los Estados Unidos Mexicanos. Cualquier controversia se atiende ante los tribunales competentes de Pachuca de Soto, Hidalgo, salvo que la ley de protección al consumidor disponga otra cosa.",
    ],
  },
  {
    title: "10. Cambios a estos términos",
    body: [
      "Si cambia algo de fondo, se te pedirá aceptar la nueva versión al entrar. Sin aceptarla no se puede seguir usando el panel.",
    ],
  },
];

export const PRIVACY_SECTIONS: LegalSection[] = [
  {
    title: "1. Responsable",
    body: [
      "José Elías López Durán, con domicilio en Mineral de la Reforma, Hidalgo, México, es el responsable del tratamiento de tus datos personales. Para cualquier tema de privacidad, incluidos tus derechos ARCO, escribe a support@runaforge.app.",
    ],
  },
  {
    title: "2. Qué datos se tratan",
    body: [
      "De tu cuenta: correo, nombre visible y los datos de inicio de sesión que entrega Google o Firebase Authentication.",
      "De tu operación: lo que registres en tu bodega y tus puntos, incluidos datos de contacto de tus clientes si decides capturarlos.",
      "Datos técnicos cuando algo falla: el tipo de error, la pantalla o ruta donde ocurrió, la versión de la app, tu navegador, el identificador de tu cuenta y el de tu bodega. No incluyen lo que capturas (productos, clientes, precios ni montos). Como en cualquier servidor, los registros de acceso guardan además la dirección IP desde la que te conectas.",
      "De los correos que manda la plataforma: a quién se mandaron, cuándo y si se entregaron.",
      "Si una ubicación conecta su cuenta de Mercado Pago: el identificador y el correo de esa cuenta, y las credenciales que Mercado Pago entrega para cobrar a su nombre, guardadas cifradas y fuera del alcance de cualquier pantalla. De cada pago en línea: su identificador, monto, estado y fecha. Runa Stock nunca ve ni guarda los datos de la tarjeta: los captura Mercado Pago.",
    ],
  },
  {
    title: "3. Para qué",
    body: [
      "Para darte acceso, operar tu inventario, ventas y cuenta corriente, para avisos sobre el estado de tu bodega, para mandar los correos del servicio (como invitaciones al equipo y las novedades de cada versión) y para detectar y corregir fallas. No se usan para publicidad de terceros.",
    ],
  },
  {
    title: "4. Con quién se comparten",
    body: [
      "Con Google (Firebase y Google Cloud) como proveedor de infraestructura, que almacena la información en sus servidores y guarda los registros técnicos de errores (Cloud Logging y Error Reporting).",
      "Con Resend como proveedor de envío de correo: recibe la dirección de quien recibe el correo y el contenido del mensaje (por ejemplo, una invitación al equipo o el aviso de que tu bodega fue aprobada), sólo para entregarlo.",
      "Los dos actúan por cuenta del responsable y sólo para prestar el servicio.",
      "Con Mercado Pago, sólo si una ubicación conecta su cuenta: se le pide crear cada enlace de pago (monto, concepto y, si el cliente lo dejó, su correo) y se le consulta el estado de los pagos. Si la ubicación cobra al pedir, el pedido (productos, entrega y datos del cliente) se guarda mientras el cliente paga y sólo se vuelve ticket cuando Mercado Pago confirma o deja pendiente el pago. Mercado Pago trata esos datos como responsable por su cuenta, conforme a su propio aviso de privacidad.",
      "No se comparten con nadie más salvo obligación legal.",
    ],
  },
  {
    title: "5. Clientes de tu tienda",
    body: [
      "Cuando alguien pide en la tienda en línea de una bodega deja su nombre, su teléfono y, si quiere, su correo y una nota. Si la tienda hace envíos y lo pide a domicilio, también la dirección de entrega (quién recibe, su teléfono, calle, colonia, código postal, ciudad, estado y referencias), que sólo ve la ubicación que atiende el pedido. Esos datos son de la bodega que atiende el pedido, que es responsable de ellos; Runa Stock sólo los guarda por cuenta de esa bodega y no los usa para nada más.",
      "Si deja su correo, Runa Stock le manda por cuenta de la bodega el registro de su pedido y los avisos de que está listo o de que se canceló (a través de Resend).",
      'Sólo si marca "Quiero recibir promociones por correo" (o se lo pide en persona a la bodega), la bodega le puede mandar promociones por correo, con su marca y a través de Resend. Cada correo trae un enlace para darse de baja con un clic; también se da de baja si el correo rebota o lo marca como spam. Darse de baja no afecta los avisos de sus pedidos. La bodega es responsable de esas promociones; Runa Stock sólo las envía por su cuenta.',
    ],
  },
  {
    title: "6. Cookies y almacenamiento del navegador",
    body: [
      "Se guarda en tu navegador lo necesario para mantener tu sesión abierta y recordar la ubicación en la que trabajas. No se usan cookies de publicidad ni de rastreo.",
      "Para frenar el abuso, la plataforma puede usar Google reCAPTCHA (App Check), que recibe datos técnicos del navegador según la política de privacidad de Google.",
    ],
  },
  {
    title: "7. Dónde se guardan y por cuánto tiempo",
    body: [
      "La información se guarda en servidores de Google que pueden estar fuera de México. Se conserva mientras tu bodega esté activa o suspendida y se borra a los 30 días de darla de baja, salvo lo que la ley obligue a conservar (los registros fiscales se guardan 5 años, art. 30 del Código Fiscal de la Federación).",
      "Los registros técnicos de errores (en Google) y el registro de envíos de correo (en Resend, que también puede estar fuera de México) se conservan hasta 30 días y después se borran solos.",
    ],
  },
  {
    title: "8. Tus derechos",
    body: [
      "Puedes acceder, rectificar, cancelar u oponerte al tratamiento de tus datos (derechos ARCO), o revocar tu consentimiento, escribiendo a support@runaforge.app. Se responde en un plazo máximo de 20 días hábiles.",
    ],
  },
  {
    title: "9. Cambios a este aviso",
    body: [
      "Si este aviso cambia de fondo se te pedirá aceptarlo de nuevo al entrar, con la fecha de la última actualización arriba.",
    ],
  },
];
