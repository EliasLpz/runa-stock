import type { Listing } from "@/entities/storefront/model/schema";
import { MAX_TICKET_LINES, type TicketLine } from "@/entities/ticket/model/schema";

/**
 * Carrito de la tienda pública: lo que el cliente quiere pedir, sin pasar de lo que hay. No se
 * cobra en línea: se manda como ticket y la ubicación lo atiende (D-12.3).
 */
export type StoreCartLine = {
  productId: string;
  name: string;
  priceCents: number | null;
  qty: number;
  max: number;
};

export function addToCart(lines: StoreCartLine[], listing: Listing): StoreCartLine[] {
  const existing = lines.find((line) => line.productId === listing.productId);
  if (existing) return setQty(lines, listing.productId, existing.qty + 1);
  if (lines.length >= MAX_TICKET_LINES || listing.qty < 1) return lines;
  return [
    ...lines,
    {
      productId: listing.productId,
      name: listing.name,
      priceCents: listing.priceCents,
      qty: 1,
      max: listing.qty,
    },
  ];
}

/** Cambia la cantidad (entre 1 y lo que hay); 0 la quita. */
export function setQty(lines: StoreCartLine[], productId: string, qty: number): StoreCartLine[] {
  if (qty <= 0) return lines.filter((line) => line.productId !== productId);
  return lines.map((line) =>
    line.productId === productId ? { ...line, qty: Math.min(Math.floor(qty), line.max) } : line,
  );
}

/** Ajusta lo guardado a la vitrina de hoy: quita lo agotado y recorta a lo que hay. */
export function reconcileCart(lines: StoreCartLine[], listings: Listing[]): StoreCartLine[] {
  const byId = new Map(listings.map((listing) => [listing.productId, listing]));
  return lines.flatMap((line) => {
    const listing = byId.get(line.productId);
    if (!listing || listing.qty < 1) return [];
    return [
      {
        ...line,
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
  }));
}
