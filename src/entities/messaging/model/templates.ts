/**
 * Textos de WhatsApp por ubicación (Fase 20, D-20.4). Cada tipo de mensaje tiene su texto por
 * omisión (el de siempre) y sus variables. La ubicación puede cambiar el texto en Ajustes →
 * Mensajes; lo vacío usa el de siempre.
 *
 * Las variables van entre llaves y en español (`{nombre}`, `{folio}`…) porque las escribe quien
 * vende, no un programador. Una variable que no existe se deja tal cual: así se nota el error en la
 * vista previa en vez de desaparecer en silencio.
 */
export const MESSAGE_KINDS = [
  "sale",
  "quotation",
  "paymentLink",
  "paymentDetails",
  "ticket",
  "contact",
] as const;
export type MessageKind = (typeof MESSAGE_KINDS)[number];

export const MESSAGE_KIND_LABELS: Record<MessageKind, string> = {
  sale: "Nota de venta",
  quotation: "Cotización",
  paymentLink: "Enlace de pago",
  paymentDetails: "Datos de pago",
  ticket: "Aviso de pedido de la tienda",
  contact: "Saludo al cliente",
};

export const MESSAGE_KIND_HINTS: Record<MessageKind, string> = {
  sale: "Botón WhatsApp de la nota de venta.",
  quotation: "Botón WhatsApp de la cotización emitida.",
  paymentLink: "Al mandar el enlace de pago de Mercado Pago.",
  paymentDetails: "«Compartir datos de pago» desde el ticket.",
  ticket: "Al escribirle al cliente desde un ticket de la tienda.",
  contact: "Botón «Contactar por WhatsApp» de la ficha del cliente en una venta o cotización.",
};

export type MessageVariable = { key: string; label: string; sample: string };

const v = (key: string, label: string, sample: string): MessageVariable => ({ key, label, sample });

const NAME = v("nombre", "Nombre del cliente", "Lupita");
const FOLIO = v("folio", "Folio o código", "V-0042");
const BUSINESS = v("bodega", "Tu negocio", "Celulares Charly");
const LINK = v("enlace", "Enlace para ver y descargar", "https://stock.runaforge.app/cdr/doc/aB3…");

export const MESSAGE_VARIABLES: Record<MessageKind, MessageVariable[]> = {
  sale: [
    NAME,
    FOLIO,
    v("detalle", "Artículos, uno por renglón", "1 × Funda iPhone 15 · $250.00"),
    v("total", "Total", "$250.00"),
    v("pagos", "Pagado y por pagar (sólo si falta)", ""),
    v("saldo", "Lo que falta por pagar", "$0.00"),
    LINK,
    BUSINESS,
  ],
  quotation: [
    NAME,
    { ...FOLIO, sample: "C-0017" },
    v("detalle", "Artículos, uno por renglón", "2 × Cargador USB-C · $360.00"),
    v("total", "Total", "$360.00"),
    v("vigencia", "Vigente hasta (si tiene)", "Vigente hasta el 18 de diciembre de 2026"),
    LINK,
    BUSINESS,
  ],
  paymentLink: [
    NAME,
    FOLIO,
    v("monto", "Monto a pagar", "$180.00"),
    { ...LINK, label: "Enlace de pago", sample: "https://mpago.la/1AbCdE" },
    BUSINESS,
  ],
  paymentDetails: [
    NAME,
    { ...FOLIO, sample: "T-8F2K" },
    v("monto", "Monto a pagar", "$180.00"),
    v("datos", "Tus datos de pago (CLABE, banco…)", "CLABE: 0020 1007 7777 7777 71"),
    {
      ...LINK,
      label: "Seguimiento del pedido",
      sample: "https://stock.runaforge.app/cdr/pedido/…",
    },
    BUSINESS,
  ],
  ticket: [
    NAME,
    { ...FOLIO, sample: "T-8F2K" },
    {
      ...LINK,
      label: "Seguimiento del pedido",
      sample: "https://stock.runaforge.app/cdr/pedido/…",
    },
    BUSINESS,
  ],
  contact: [
    NAME,
    FOLIO,
    v("documento", "«tu compra V-…» o «tu cotización C-…»", "tu compra V-0042"),
    BUSINESS,
  ],
};

/** El texto de siempre (antes de la Fase 20), ahora con el enlace al documento. */
export const DEFAULT_MESSAGES: Record<MessageKind, string> = {
  sale: [
    "Nota {folio} · {bodega}",
    "{detalle}",
    "Total {total}",
    "{pagos}",
    "Aquí la ves y la descargas: {enlace}",
    "¡Gracias por tu compra!",
  ].join("\n"),
  quotation: [
    "Cotización {folio} · {bodega}",
    "{detalle}",
    "Total {total}",
    "{vigencia}",
    "Aquí la ves y la descargas: {enlace}",
  ].join("\n"),
  paymentLink:
    "Hola {nombre}, te comparto el enlace para pagar {monto} de tu {folio} en {bodega}: {enlace}",
  paymentDetails: [
    "Hola {nombre}, te comparto cómo pagar tu pedido {folio} de {bodega}.",
    "Monto: {monto}",
    "",
    "{datos}",
    "",
    "Sigue tu pedido aquí: {enlace}",
  ].join("\n"),
  ticket: "Hola {nombre}, sobre tu pedido {folio}. Aquí ves en qué va: {enlace}",
  contact: "Hola {nombre}, te escribo de {bodega} por {documento}.",
};

/** Largo máximo de un texto propio (lo valida también el servidor). */
export const MAX_MESSAGE_LENGTH = 1000;

export type MessageValues = Partial<Record<string, string | null | undefined>>;

const VARIABLE = /\{([a-záéíóúñ]+)\}/gi;

/**
 * Arma el mensaje. Reglas para que un dato que falta no deje basura:
 *
 * - Una variable sin valor se vuelve vacía; una que no existe se deja tal cual (`{precio}`).
 * - Un renglón cuyas variables vinieron todas vacías se quita entero (p. ej. `{pagos}` en una nota
 *   pagada, o "Aquí la descargas: {enlace}" cuando todavía no hay enlace).
 * - Espacios dobles y el espacio antes de una coma o punto se limpian ("Hola , sobre" → "Hola, sobre").
 * - Más de un renglón en blanco seguido queda en uno, y no hay renglones en blanco al principio ni
 *   al final.
 */
export function renderMessage(template: string, values: MessageValues): string {
  const lines = template.replace(/\r\n/g, "\n").split("\n");
  const out: string[] = [];
  for (const line of lines) {
    let variables = 0;
    let filled = 0;
    const rendered = line.replace(VARIABLE, (match, name: string) => {
      const key = name.toLowerCase();
      if (!(key in values)) return match;
      variables += 1;
      const value = values[key] ?? "";
      if (value.trim() !== "") filled += 1;
      return value;
    });
    const clean = rendered
      .replace(/[ \t]{2,}/g, " ")
      .replace(/ +([,.;:!?])/g, "$1")
      .replace(/[ \t]+$/g, "")
      .replace(/^[ \t]+(?=\S)/, (spaces) => (line.startsWith(spaces) ? spaces : ""));
    if (variables > 0 && filled === 0) continue;
    if (clean.trim() === "" && (out.length === 0 || out[out.length - 1] === "")) continue;
    out.push(clean.trim() === "" ? "" : clean);
  }
  while (out.length > 0 && out[out.length - 1] === "") out.pop();
  return out.join("\n");
}

/** Los valores de ejemplo de un tipo, para la vista previa de Ajustes → Mensajes. */
export function sampleValues(kind: MessageKind): MessageValues {
  return Object.fromEntries(MESSAGE_VARIABLES[kind].map((item) => [item.key, item.sample]));
}
