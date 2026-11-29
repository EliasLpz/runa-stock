/**
 * Prorrateo de una caja surtida (D-2, D-4.2), en centavos enteros y sin coma flotante.
 *
 * Cada grupo es una pieza serializada (`qty: 1`) o una capa de piezas iguales (mismo producto y
 * condición). El total se reparte en proporción a `weightCents × qty`, donde el peso es el precio
 * público. Reglas:
 *
 * - La merma (`scrap`) vale $0 y no pesa: su costo lo absorben las piezas vendibles.
 * - Una pieza sin precio público toma el promedio (ponderado por cantidad) de las que sí lo
 *   tienen, y se reporta en `missingPriceKeys` para avisar ("avisa y no bloquea").
 * - Si ninguna pieza vendible tiene precio, el total se reparte por partes iguales por pieza.
 * - Si todo es merma, el costo no se puede asignar a nadie: queda en `unallocatedCents` (la caja
 *   fue pérdida total) y todas las piezas quedan en $0.
 * - Los centavos que sobran del redondeo van al grupo de mayor valor por pieza, así la suma de los
 *   costos asignados es exactamente el total.
 *
 * El resultado es el costo TOTAL de cada grupo; dividirlo entre sus piezas es trabajo de quien
 * consume la capa (ver `takeFromLayer`), para que la suma siga cuadrando al vender de a poco.
 */
export type AllocationPiece = {
  key: string;
  qty: number;
  /** Precio público por pieza, en centavos. `null` = sin precio capturado. */
  weightCents: number | null;
  scrap: boolean;
};

export type AllocationResult = {
  costs: Record<string, number>;
  missingPriceKeys: string[];
  unallocatedCents: number;
};

export function allocateBundleCost(
  totalCents: number,
  pieces: AllocationPiece[],
): AllocationResult {
  const total = Math.max(0, Math.trunc(totalCents));
  const costs: Record<string, number> = {};
  for (const piece of pieces) costs[piece.key] = 0;

  const sellable = pieces.filter((piece) => !piece.scrap && piece.qty > 0);
  const missingPriceKeys = sellable
    .filter((piece) => piece.weightCents === null || piece.weightCents <= 0)
    .map((piece) => piece.key);
  if (sellable.length === 0 || total === 0) {
    return { costs, missingPriceKeys, unallocatedCents: sellable.length === 0 ? total : 0 };
  }

  const priced = sellable.filter((piece) => (piece.weightCents ?? 0) > 0);
  const pricedQty = priced.reduce((sum, piece) => sum + piece.qty, 0);
  const average =
    pricedQty > 0
      ? Math.round(
          priced.reduce((sum, piece) => sum + (piece.weightCents ?? 0) * piece.qty, 0) / pricedQty,
        )
      : 1;

  const weighted = sellable.map((piece) => {
    const unitWeight = (piece.weightCents ?? 0) > 0 ? (piece.weightCents as number) : average;
    return { key: piece.key, unitWeight, weight: unitWeight * piece.qty };
  });
  const totalWeight = weighted.reduce((sum, piece) => sum + piece.weight, 0);

  // BigInt: total × peso puede pasar de 2^53 con cajas grandes y precios altos.
  let assigned = 0;
  for (const piece of weighted) {
    const share = Number((BigInt(total) * BigInt(piece.weight)) / BigInt(totalWeight));
    costs[piece.key] = share;
    assigned += share;
  }

  const remainder = total - assigned;
  if (remainder > 0) {
    const richest = weighted.reduce((best, piece) =>
      piece.unitWeight > best.unitWeight ? piece : best,
    );
    costs[richest.key] += remainder;
  }

  return { costs, missingPriceKeys, unallocatedCents: 0 };
}

/**
 * Costo de sacar `qty` piezas de una capa con `remainingQty` piezas y `remainingCents` de costo:
 * reparte proporcional y la última pieza se lleva el residuo exacto, así la capa nunca deja
 * centavos colgando.
 */
export function takeFromLayer(remainingCents: number, remainingQty: number, qty: number): number {
  if (qty <= 0 || remainingQty <= 0) return 0;
  if (qty >= remainingQty) return remainingCents;
  return Math.round((remainingCents * qty) / remainingQty);
}
