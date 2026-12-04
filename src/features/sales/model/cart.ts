import {
  CONDITIONS,
  type Condition,
  type StockEntry,
  type Unit,
} from "@/entities/inventory/model/schema";
import type { PriceTier } from "@/entities/product-pricing";
import type { SaleLineInput } from "@/entities/sale";
import { centsToInput, parsePesosInput } from "@/shared/lib/money";

/**
 * Carrito de una venta (rápida o normal). Una línea por producto + condición; los serializados
 * llevan sus series. El precio se captura en pesos y viaja en centavos.
 */
export type CartLine = {
  key: string;
  productId: string;
  productName: string;
  condition: Condition;
  serialized: boolean;
  unitIds: string[];
  qty: string;
  price: string;
  /**
   * Referencia (D-7.2): en la principal, el más bajo de preferente y mayoreo (Fase 27); en un
   * punto, el precio a punto.
   */
  refPriceCents: number | null;
  /**
   * El último precio que puso el sistema (Fase 27). Mientras `price` siga igual, cambiar el cliente
   * o las piezas lo vuelve a sugerir (preferente, mayoreo); si quien vende lo escribió a mano, se
   * respeta.
   */
  autoPrice?: string;
  /** Qué precio sugirió el sistema: el de siempre, el preferente o el de mayoreo. */
  tier?: PriceTier;
  /**
   * Lo que le cuesta la pieza a quien vende (Ajustes 5): en un punto, lo que pagó a la bodega; en
   * la principal, el costo promedio (sólo lo ve su admin). `null` si no se sabe o no se puede ver.
   */
  costCents?: number | null;
  /**
   * El precio que escogió quien vende (4-dic-2026, pedido de Charly): público, preferente,
   * mayoreo o el suyo de Existencias. Escogido, no se vuelve a sugerir; escribir otro lo borra.
   */
  choice?: PriceChoice;
};

/** Precios que se pueden escoger a mano para una línea (4-dic-2026, pedido de Charly). */
export type PriceChoice = "location" | "public" | "preferred" | "wholesale";

export type PriceOption = {
  choice: PriceChoice;
  label: string;
  cents: number;
  /** Mayoreo: desde cuántas piezas va (con menos se puede dar igual: avisa y no bloquea). */
  minQty?: number | null;
};

export const PRICE_CHOICE_LABELS: Record<PriceChoice, string> = {
  location: "Tu precio",
  public: "Público",
  preferred: "Preferente",
  wholesale: "Mayoreo",
};

export type SellableProduct = {
  id: string;
  name: string;
  serialized: boolean;
  barcodes: string[];
  publicPriceCents: number | null;
};

/** Lo que hay para vender en la ubicación activa y cómo se sugiere el precio. */
export type SellContext = {
  productsById: Record<string, SellableProduct | undefined>;
  stock: StockEntry[];
  units: Unit[];
  /**
   * Precio sugerido para esa condición (en un punto cada condición tiene el suyo). En la principal,
   * con las piezas y si el cliente es preferente, aplica preferente y mayoreo (Fase 27).
   */
  price: (
    productId: string,
    condition?: Condition,
    options?: { qty?: number; preferred?: boolean },
  ) => {
    suggestedCents: number | null;
    refCents: number | null;
    costCents?: number | null;
    tier?: PriceTier;
    /** Desde cuántas piezas va el mayoreo de ese producto (para decirlo junto al precio). */
    wholesaleMinQty?: number | null;
  };
  /**
   * Precios a escoger para esa calidad: el suyo de Existencias y el público; en la principal,
   * además preferente y mayoreo (sólo Nuevo y Bueno, D-27.5: en los puntos no hay).
   */
  priceOptions?: (productId: string, condition: Condition) => PriceOption[];
};

const SELLABLE = CONDITIONS.filter((condition) => condition !== "in_repair");

export function lineKey(productId: string, condition: Condition) {
  return `${productId}|${condition}`;
}

export function cartLineQty(line: CartLine, available: number): number | null {
  if (line.serialized) return line.unitIds.length > 0 ? line.unitIds.length : null;
  if (!/^\d+$/.test(line.qty.trim())) return null;
  const qty = Number(line.qty.trim());
  return qty >= 1 && qty <= available ? qty : null;
}

export function cartLinePrice(line: CartLine): number | null {
  const cents = parsePesosInput(line.price);
  return cents === null || Number.isNaN(cents) ? null : cents;
}

/** Piezas por cantidad de un producto en una condición, en la ubicación. */
export function availableQty(context: SellContext, productId: string, condition: Condition) {
  return (
    context.stock.find((row) => row.productId === productId && row.condition === condition)?.qty ??
    0
  );
}

/** Series disponibles de un producto en una condición (las que siguen en inventario aquí). */
export function availableUnits(context: SellContext, productId: string, condition: Condition) {
  return context.units.filter(
    (unit) =>
      unit.productId === productId && unit.condition === condition && unit.status === "in_stock",
  );
}

export function lineAvailable(context: SellContext, line: CartLine): number {
  return line.serialized
    ? availableUnits(context, line.productId, line.condition).length
    : availableQty(context, line.productId, line.condition);
}

export function cartTotalCents(lines: CartLine[], context: SellContext): number {
  return lines.reduce(
    (sum, line) =>
      sum + (cartLineQty(line, lineAvailable(context, line)) ?? 0) * (cartLinePrice(line) ?? 0),
    0,
  );
}

/** Ganancia de una línea: (precio − costo) × piezas. `null` si falta el costo o el precio. */
export function cartLineProfit(line: CartLine, qty: number | null): number | null {
  const price = cartLinePrice(line);
  if (line.costCents == null || price === null || qty === null) return null;
  return (price - line.costCents) * qty;
}

/**
 * Ganancia de la venta en vivo (Ajustes 5), para ver si conviene dejar el precio. `cents` suma las
 * líneas cuyo costo se sabe; `complete` dice si fueron todas. `null` si no se sabe de ninguna.
 */
export function cartProfit(
  lines: CartLine[],
  context: SellContext,
): { cents: number; complete: boolean } | null {
  let cents = 0;
  let known = 0;
  for (const line of lines) {
    const profit = cartLineProfit(line, cartLineQty(line, lineAvailable(context, line)));
    if (profit === null) continue;
    cents += profit;
    known += 1;
  }
  return known === 0 ? null : { cents, complete: known === lines.length };
}

/** Líneas listas para `/api/sales`, o `null` si alguna está incompleta. */
export function cartToLines(lines: CartLine[], context: SellContext): SaleLineInput[] | null {
  const result: SaleLineInput[] = [];
  for (const line of lines) {
    const qty = cartLineQty(line, lineAvailable(context, line));
    const price = cartLinePrice(line);
    if (qty === null || price === null) return null;
    result.push({
      productId: line.productId,
      condition: line.condition as SaleLineInput["condition"],
      qty,
      unitIds: line.serialized ? line.unitIds : [],
      unitPriceCents: price,
    });
  }
  return result.length > 0 ? result : null;
}

function newLine(context: SellContext, product: SellableProduct, condition: Condition): CartLine {
  const { suggestedCents, refCents, costCents = null, tier } = context.price(product.id, condition);
  const price = centsToInput(suggestedCents);
  return {
    key: lineKey(product.id, condition),
    productId: product.id,
    productName: product.name,
    condition,
    serialized: product.serialized,
    unitIds: [],
    qty: product.serialized ? "" : "1",
    price,
    autoPrice: price,
    tier,
    refPriceCents: refCents,
    costCents,
  };
}

/** Piezas de la línea para escoger el precio (lo escrito, aunque aún no cuadre con la existencia). */
function pricingQty(line: CartLine): number {
  if (line.serialized) return line.unitIds.length;
  const qty = Number(line.qty.trim());
  return Number.isInteger(qty) && qty > 0 ? qty : 1;
}

/**
 * Vuelve a sugerir el precio de las líneas que nadie tocó (Fase 27): al cambiar las piezas
 * (mayoreo) o el cliente (preferente). Una línea con precio escrito a mano se queda como está.
 * Regresa el mismo arreglo si nada cambió.
 */
export function repriceLines(
  lines: CartLine[],
  context: SellContext,
  preferred: boolean,
): CartLine[] {
  let changed = false;
  const next = lines.map((line) => {
    if (line.autoPrice === undefined || line.price !== line.autoPrice) return line;
    const { suggestedCents, tier } = context.price(line.productId, line.condition, {
      qty: pricingQty(line),
      preferred,
    });
    const price = centsToInput(suggestedCents);
    if (price === line.price && tier === line.tier) return line;
    changed = true;
    return { ...line, price, autoPrice: price, tier };
  });
  return changed ? next : lines;
}

/**
 * Calidades de un producto que hay para vender aquí (de la mejor a la peor), para escoger en el
 * renglón del carrito. Siempre incluye `current` aunque ya no quede.
 */
export function sellableConditions(
  context: SellContext,
  productId: string,
  current?: Condition,
): Condition[] {
  const serialized = context.productsById[productId]?.serialized ?? false;
  return SELLABLE.filter(
    (condition) =>
      condition === current ||
      (serialized
        ? availableUnits(context, productId, condition).length > 0
        : availableQty(context, productId, condition) > 0),
  );
}

/**
 * Cambia la calidad de un renglón (4-dic-2026, pedido de Charly: el código de barras agrega la mejor que haya y quien
 * vende escoge otra, p. ej. la merma). Por cantidad conserva las piezas (hasta lo que haya de la
 * nueva) y, si ya había un renglón de esa calidad, se suman. Por unidad, las series son de cada
 * calidad: el renglón nuevo empieza sin series para escogerlas. El precio sigue a la calidad si
 * nadie lo tocó; escrito a mano, se respeta.
 */
export function changeLineCondition(
  lines: CartLine[],
  context: SellContext,
  key: string,
  condition: Condition,
): CartLine[] {
  const line = lines.find((candidate) => candidate.key === key);
  const product = line ? context.productsById[line.productId] : undefined;
  if (!line || !product || line.condition === condition) return lines;
  const targetKey = lineKey(line.productId, condition);
  const rest = lines.filter((candidate) => candidate.key !== key);
  const existing = rest.find((candidate) => candidate.key === targetKey);
  if (existing) {
    if (product.serialized) return rest;
    const qty = (Number(existing.qty) || 0) + (Number(line.qty) || 0);
    return rest.map((candidate) =>
      candidate.key === targetKey ? { ...candidate, qty: String(qty) } : candidate,
    );
  }
  const fresh = newLine(context, product, condition);
  const available = availableQty(context, line.productId, condition);
  const qty = Math.max(1, Math.min(Number(line.qty) || 1, available));
  const manual = line.autoPrice === undefined || line.price !== line.autoPrice;
  const moved: CartLine = {
    ...fresh,
    qty: product.serialized ? "" : String(qty),
    ...(manual ? { price: line.price, autoPrice: undefined, tier: undefined } : {}),
  };
  // En su mismo lugar de la lista, para que no brinque.
  const index = lines.findIndex((candidate) => candidate.key === key);
  return [...rest.slice(0, index), moved, ...rest.slice(index)];
}

export type AddResult = { lines: CartLine[]; error: string | null };

/** Agrega una pieza de un producto: la primera condición con existencia (buena primero). */
export function addProduct(
  lines: CartLine[],
  context: SellContext,
  productId: string,
  /** Sólo esa calidad (lo que pidió el ticket, Ajustes 9); sin ella, la primera que haya. */
  only?: Condition,
): AddResult {
  const product = context.productsById[productId];
  if (!product) return { lines, error: "Ese producto no existe" };
  for (const condition of only ? [only] : SELLABLE) {
    const key = lineKey(productId, condition);
    const existing = lines.find((line) => line.key === key);
    if (product.serialized) {
      const free = availableUnits(context, productId, condition).find(
        (unit) => !existing?.unitIds.includes(unit.id),
      );
      if (free) return addUnit(lines, context, free.id);
      continue;
    }
    const available = availableQty(context, productId, condition);
    const inCart = existing ? Number(existing.qty) || 0 : 0;
    if (available <= inCart) continue;
    if (existing) {
      return {
        lines: lines.map((line) =>
          line.key === key ? { ...line, qty: String(inCart + 1) } : line,
        ),
        error: null,
      };
    }
    return { lines: [...lines, newLine(context, product, condition)], error: null };
  }
  return { lines, error: `No queda “${product.name}” aquí` };
}

/** Agrega una serie (escaneada o elegida). */
export function addUnit(lines: CartLine[], context: SellContext, unitId: string): AddResult {
  const unit = context.units.find((candidate) => candidate.id === unitId);
  if (!unit || unit.status !== "in_stock") return { lines, error: "Esa serie no está aquí" };
  const product = context.productsById[unit.productId];
  if (!product) return { lines, error: "Ese producto no existe" };
  const key = lineKey(unit.productId, unit.condition);
  const existing = lines.find((line) => line.key === key);
  if (existing?.unitIds.includes(unitId)) {
    return { lines, error: `La serie ${unit.serial} ya está en la venta` };
  }
  if (existing) {
    return {
      lines: lines.map((line) =>
        line.key === key ? { ...line, unitIds: [...line.unitIds, unitId] } : line,
      ),
      error: null,
    };
  }
  return {
    lines: [...lines, { ...newLine(context, product, unit.condition), unitIds: [unitId] }],
    error: null,
  };
}

/** Lo que leyó la pistola o la cámara: primero una serie, luego un código de producto. */
export function addScanned(lines: CartLine[], context: SellContext, code: string): AddResult {
  const unit = context.units.find((candidate) => candidate.serial === code);
  if (unit) return addUnit(lines, context, unit.id);
  const product = Object.values(context.productsById).find((candidate) =>
    candidate?.barcodes.includes(code),
  );
  if (product) return addProduct(lines, context, product.id);
  return { lines, error: `No encontré nada con “${code}” aquí` };
}

/** La línea va por debajo de su referencia (avisa, no bloquea). */
export function belowReference(line: CartLine): boolean {
  const price = cartLinePrice(line);
  return price !== null && line.refPriceCents !== null && price < line.refPriceCents;
}

/**
 * Escoge el precio de una línea (4-dic-2026): uno de `priceOptions` o `"auto"`, que regresa al
 * sugerido (cambia solo con el cliente y las piezas, Fase 27).
 */
export function choosePrice(
  lines: CartLine[],
  context: SellContext,
  key: string,
  choice: PriceChoice | "auto",
  preferred = false,
): CartLine[] {
  return lines.map((line) => {
    if (line.key !== key) return line;
    if (choice === "auto") {
      const { suggestedCents, tier } = context.price(line.productId, line.condition, {
        qty: pricingQty(line),
        preferred,
      });
      const price = centsToInput(suggestedCents);
      return { ...line, price, autoPrice: price, tier, choice: undefined };
    }
    const option = context
      .priceOptions?.(line.productId, line.condition)
      .find((candidate) => candidate.choice === choice);
    if (!option) return line;
    return {
      ...line,
      price: centsToInput(option.cents),
      autoPrice: undefined,
      tier: undefined,
      choice,
    };
  });
}

/** Qué precio trae la línea: el escogido, el sugerido o uno escrito a mano. */
export function lineChoice(line: CartLine): PriceChoice | "auto" | "manual" {
  if (line.choice) return line.choice;
  return line.autoPrice !== undefined && line.price === line.autoPrice ? "auto" : "manual";
}

/** Se escogió mayoreo con menos piezas de las que pide (avisa y no bloquea). */
export function wholesaleShort(line: CartLine, context: SellContext): number | null {
  if (line.choice !== "wholesale") return null;
  const minQty = context
    .priceOptions?.(line.productId, line.condition)
    .find((option) => option.choice === "wholesale")?.minQty;
  return minQty != null && pricingQty(line) < minQty ? minQty : null;
}

/**
 * Agrega desde Existencias (4-dic-2026, pedido de Charly): piezas o series de una calidad, con el
 * precio escogido (o el sugerido sin escoger). Si ya estaba, suma; el último precio escogido gana.
 */
export function addToCart(
  lines: CartLine[],
  context: SellContext,
  input: {
    productId: string;
    condition: Condition;
    qty?: number;
    unitIds?: string[];
    choice?: PriceChoice | "auto";
  },
): AddResult {
  const product = context.productsById[input.productId];
  if (!product) return { lines, error: "Ese producto no existe" };
  const key = lineKey(input.productId, input.condition);
  let next = lines;
  if (product.serialized) {
    const unitIds = input.unitIds ?? [];
    if (unitIds.length === 0) return { lines, error: "Escoge qué series se lleva" };
    for (const unitId of unitIds) {
      const result = addUnit(next, context, unitId);
      if (result.error) return { lines, error: result.error };
      next = result.lines;
    }
  } else {
    const qty = input.qty ?? 1;
    const available = availableQty(context, input.productId, input.condition);
    const existing = next.find((line) => line.key === key);
    const inCart = existing ? Number(existing.qty) || 0 : 0;
    if (!Number.isInteger(qty) || qty < 1) return { lines, error: "¿Cuántas piezas?" };
    if (inCart + qty > available) {
      return {
        lines,
        error:
          available - inCart > 0
            ? `Sólo quedan ${available - inCart} de “${product.name}” aquí`
            : `Ya están todas las de “${product.name}” en el carrito`,
      };
    }
    next = existing
      ? next.map((line) => (line.key === key ? { ...line, qty: String(inCart + qty) } : line))
      : [...next, { ...newLine(context, product, input.condition), qty: String(qty) }];
  }
  if (input.choice && input.choice !== "auto") {
    next = choosePrice(next, context, key, input.choice);
  }
  return { lines: next, error: null };
}

/** Piezas en el carrito (para el botón flotante: "ir sumando cuánto lleva"). */
export function cartPieces(lines: CartLine[]): number {
  return lines.reduce((sum, line) => sum + pricingQty(line), 0);
}

/** Total del carrito sin revisar existencias (para el botón flotante). */
export function cartDraftTotalCents(lines: CartLine[]): number {
  return lines.reduce((sum, line) => sum + pricingQty(line) * (cartLinePrice(line) ?? 0), 0);
}

/** Producto y calidad que se manda al carrito desde Existencias o Inventario. */
export type CartTarget = { productId: string; condition: Condition };

/**
 * Agregar varios a la vez (4-dic-2026, lo masivo que pidió Elias): una pieza de cada uno (la
 * primera serie libre si va por unidad), con su precio sugerido; en el carrito se ajustan piezas y
 * precio. Lo que ya no tiene piezas libres se salta y se cuenta.
 */
export function addManyToCart(
  lines: CartLine[],
  context: SellContext,
  targets: CartTarget[],
): { lines: CartLine[]; added: number; skipped: string[] } {
  let next = lines;
  let added = 0;
  const skipped: string[] = [];
  for (const target of targets) {
    const result = addProduct(next, context, target.productId, target.condition);
    if (result.error) {
      skipped.push(context.productsById[target.productId]?.name ?? "Producto");
      continue;
    }
    next = result.lines;
    added += 1;
  }
  return { lines: next, added, skipped };
}
