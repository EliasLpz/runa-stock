export type LegalSection = {
  title: string;
  body: string[];
};

/**
 * Texto legal de Runa Stock: fuente única de `/legal/terminos`, `/legal/privacidad` y del
 * `LegalAcceptanceGate`.
 *
 * **Borrador.** Todo lo marcado `[CONFIRMAR]` lo revisa Elias (y, si aplica, un abogado) antes del
 * primer release a `main`. No es asesoría legal.
 *
 * `LEGAL_TERMS_VERSION` se sube sólo cuando cambia una cláusula de fondo: hacerlo obliga a todas
 * las cuentas a volver a aceptar.
 */
export const LEGAL_LAST_UPDATED = "1 de diciembre de 2026";
export const LEGAL_TERMS_VERSION = "2026-12-01.1";

export const TERMS_SECTIONS: LegalSection[] = [
  {
    title: "1. Quién presta el servicio",
    body: [
      "Runa Stock es un sistema de inventario y ventas para bodegas y sus puntos de venta, operado por [CONFIRMAR: nombre o razón social del responsable, domicilio y correo de contacto].",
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
      "El uso de Runa Stock se acuerda y se paga fuera de la plataforma, en los términos que pactes con el responsable [CONFIRMAR: forma de pago y periodicidad].",
      "El responsable puede suspender una bodega o una cuenta por falta de pago, uso indebido o a petición de su dueño. Suspender no borra la información: al reactivarse, todo sigue donde estaba.",
    ],
  },
  {
    title: "4. Tu información",
    body: [
      "Los productos, compras, ventas, precios, clientes y movimientos que registres son tuyos. El responsable no los vende ni los usa para fines distintos a prestarte el servicio.",
      "Puedes pedir una copia o la baja de tu información escribiendo a [CONFIRMAR: correo de contacto].",
    ],
  },
  {
    title: "5. Disponibilidad y responsabilidad",
    body: [
      "Runa Stock requiere conexión a internet. Se procura que el servicio esté disponible siempre, pero puede haber interrupciones por mantenimiento o fallas de terceros (Google Firebase).",
      "Las cifras de inventario, deuda y utilidad dependen de lo que se capture. Revisa tus movimientos; el responsable no responde por decisiones tomadas con datos mal capturados [CONFIRMAR: límite de responsabilidad].",
    ],
  },
  {
    title: "6. Cambios a estos términos",
    body: [
      "Si cambia algo de fondo, se te pedirá aceptar la nueva versión al entrar. Sin aceptarla no se puede seguir usando el panel.",
    ],
  },
];

export const PRIVACY_SECTIONS: LegalSection[] = [
  {
    title: "1. Responsable",
    body: [
      "[CONFIRMAR: nombre del responsable, domicilio con municipio y estado, y correo para ejercer derechos ARCO.]",
    ],
  },
  {
    title: "2. Qué datos se tratan",
    body: [
      "De tu cuenta: correo, nombre visible y los datos de inicio de sesión que entrega Google o Firebase Authentication.",
      "De tu operación: lo que registres en tu bodega y tus puntos, incluidos datos de contacto de tus clientes si decides capturarlos.",
    ],
  },
  {
    title: "3. Para qué",
    body: [
      "Para darte acceso, operar tu inventario, ventas y cuenta corriente, y para avisos sobre el estado de tu bodega. No se usan para publicidad.",
    ],
  },
  {
    title: "4. Con quién se comparten",
    body: [
      "Con Google (Firebase) como proveedor de infraestructura, que almacena la información en sus servidores. No se comparten con nadie más salvo obligación legal.",
    ],
  },
  {
    title: "5. Tus derechos",
    body: [
      "Puedes acceder, rectificar, cancelar u oponerte al tratamiento de tus datos (derechos ARCO) escribiendo a [CONFIRMAR: correo]. Se responde en un plazo máximo de 20 días hábiles.",
    ],
  },
];
