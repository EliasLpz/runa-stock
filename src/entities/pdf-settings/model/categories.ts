/**
 * Grupos de las condiciones del PDF (mismo patrón que Runa Forge, FIX-1132). El orden del arreglo
 * es el orden en que se leen: cuándo llega, cómo se paga, cómo se entrega y la letra pequeña.
 * `other` va al final: una condición sin grupo (las de antes) cae ahí sin migrar nada.
 */
export const PDF_CONDITION_CATEGORIES = [
  "delivery",
  "payment",
  "shipping",
  "changes",
  "policies",
  "other",
] as const;

export type PdfConditionCategory = (typeof PDF_CONDITION_CATEGORIES)[number];

export const PDF_CONDITION_CATEGORY_LABELS: Record<PdfConditionCategory, string> = {
  delivery: "Tiempos de entrega",
  payment: "Condiciones y métodos de pago",
  shipping: "Modos de entrega y envíos",
  changes: "Cambios y devoluciones",
  policies: "Vigencia, garantías y políticas",
  other: "Otras",
};

/** Una línea por grupo para que elegir el grupo no sea adivinar. */
export const PDF_CONDITION_CATEGORY_HINTS: Record<PdfConditionCategory, string> = {
  delivery: "Cuánto tarda: de existencia, sobre pedido, por volumen.",
  payment: "Anticipos, formas de pago, comprobantes, crédito.",
  shipping: "Entrega local, paquetería, recolección en tienda.",
  changes: "Qué pasa si el cliente quiere cambiar o devolver.",
  policies: "Vigencia, garantía y lo que no cubre.",
  other: "Lo que no encaja en los anteriores.",
};

/** Agrupa en el orden de los grupos; deja fuera los vacíos. */
export function groupByCategory<T extends { category: PdfConditionCategory }>(
  items: T[],
): Array<{ category: PdfConditionCategory; items: T[] }> {
  return PDF_CONDITION_CATEGORIES.map((category) => ({
    category,
    items: items.filter((item) => item.category === category),
  })).filter((group) => group.items.length > 0);
}
