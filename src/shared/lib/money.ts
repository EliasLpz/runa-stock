/**
 * Redondeo a la unidad mínima de la moneda (FIX-1953).
 *
 * El motor de costeo encadena multiplicaciones en coma flotante —merma, margen de protección,
 * margen de ganancia, impuesto—, así que un precio que sobre el papel es $700.00 sale del cálculo
 * como `699.9999944`. Mientras ese número sólo se pintaba daba igual: `formatCurrency` lo enseñaba
 * como $700.00. Pero **se guarda**: `product.pricing` viaja al ítem de un pedido manual, a la línea
 * de una venta y al desglose congelado de una cotización, y ahí sí se ve — el precio unitario de un
 * ticket salía con siete decimales.
 *
 * Un precio con siete decimales no es un precio: ninguna moneda los tiene y nadie cobra
 * fracciones de centavo. El redondeo va **en el motor y no en la pantalla** porque el número que se
 * guarda es el que después alguien copia a mano a un ticket o a una venta.
 *
 * `toFixed` en vez de `Math.round(v * 100) / 100`: el segundo vuelve a pasar por coma flotante y
 * devuelve `1.005 → 1` en los casos justos, que son exactamente los que este arreglo persigue.
 */
export const CURRENCY_DECIMALS = 2;

export function roundCurrency(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Number(value.toFixed(CURRENCY_DECIMALS));
}
