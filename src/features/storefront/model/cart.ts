import type { Listing, StorefrontCondition } from "@/entities/storefront/model/schema";
import { MAX_TICKET_LINES, type TicketLine } from "@/entities/ticket/model/schema";

/**
 * Carrito de la tienda pública: lo que el cliente quiere pedir, sin pasar de lo que hay. No se
 * cobra en línea: se manda como ticket y la ubicación lo atiende (D-12.3). Cada línea es un
 * artículo de la vitrina, o sea un producto en una calidad (Ajustes 9): `key` las distingue.
 */
export type StoreCartLine = {
  key: string;
  productId: string;
  condition: StorefrontCondition;
  name: string;
  priceCents: number | null;
  qty: number;
  max: number;
};

/** La llave de un artículo: producto y calidad. */
export function cartKey(listing: Pick<Listing, "productId" | "condition">): string {
  return `${listing.productId}__${listing.condition}`;
}

export function addToCart(lines: StoreCartLine[], listing: Listing): StoreCartLine[] {
  const key = cartKey(listing);
  const existing = lines.find((line) => line.key === key);
  if (existing) return setQty(lines, key, existing.qty + 1);
  if (lines.length >= MAX_TICKET_LINES || listing.qty < 1) return lines;
  return [
    ...lines,
    {
      key,
      productId: listing.productId,
      condition: listing.condition,
      name: listing.name,
      priceCents: listing.priceCents,
      qty: 1,
      max: listing.qty,
    },
  ];
}

/** Cambia la cantidad (entre 1 y lo que hay); 0 la quita. */
export function setQty(lines: StoreCartLine[], key: string, qty: number): StoreCartLine[] {
  if (qty <= 0) return lines.filter((line) => line.key !== key);
  return lines.map((line) =>
    line.key === key ? { ...line, qty: Math.min(Math.floor(qty), line.max) } : line,
  );
}

/**
 * Ajusta lo guardado a la vitrina de hoy: quita lo agotado y recorta a lo que hay. Un carrito
 * guardado antes de Ajustes 9 (sin `key`) se lee como la calidad buena.
 */
export function reconcileCart(lines: StoreCartLine[], listings: Listing[]): StoreCartLine[] {
  const byKey = new Map(listings.map((listing) => [cartKey(listing), listing]));
  return lines.flatMap((line) => {
    const key = line.key ?? `${line.productId}__good`;
    const listing = byKey.get(key);
    if (!listing || listing.qty < 1) return [];
    return [
      {
        ...line,
        key,
        condition: listing.condition,
        name: listing.name,
        priceCents: listing.priceCents,
        max: listing.qty,
        qty: Math.min(line.qty, listing.qty),
      },
    ];
  });
}

export function cartCount(lines: StoreCartLine[]): number {
  return lines.reduce((sum, line) => sum + line.qty, 0);
}

export function cartTotal(lines: StoreCartLine[]): number {
  return lines.reduce((sum, line) => sum + line.qty * (line.priceCents ?? 0), 0);
}

export function toTicketLines(lines: StoreCartLine[]): TicketLine[] {
  return lines.map((line) => ({
    productId: line.productId,
    name: line.name,
    qty: line.qty,
    priceCents: line.priceCents,
    condition: line.condition,
  }));
}
