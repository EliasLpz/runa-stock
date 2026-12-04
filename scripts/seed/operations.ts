import type { Firestore } from "firebase-admin/firestore";
import { recordBranchPayment } from "@/entities/ledger/server";
import { purchaseOrderInputSchema } from "@/entities/purchase-order/model/schema";
import { createPurchaseOrder, receiveIntoOrder } from "@/entities/purchase-order/server";
import { saleInputSchema } from "@/entities/sale/model/schema";
import { createSale } from "@/entities/sale/server";
import { storefrontInputSchema } from "@/entities/storefront/model/schema";
import { saveStorefront } from "@/entities/storefront/server";
import { customerLinkId } from "@/entities/customer/model/schema";
import { phoneKey } from "@/shared/lib/phone";
import { transferInputSchema } from "@/entities/transfer/model/schema";
import { receiveTransfer, saveTransfer } from "@/entities/transfer/server";

/** Ficha del Directorio sin papeles (Ajustes 3); cada alta enciende el suyo. */
const NO_ROLES = {
  customer: false,
  customerLocationIds: [] as string[],
  supplier: false,
  supplierType: null,
  contactPerson: null,
  manager: false,
  partner: false,
};

/**
 * Lo que mueve inventario y dinero se siembra con **las mismas funciones de servidor** que usan las
 * rutas `/api/*` (capas de costo, series, cargos, saldos): así lo sembrado es exactamente lo que
 * dejaría la app, y no una copia a mano que se desfasa.
 */
export type SeedContext = {
  db: Firestore;
  workspaceId: string;
  actorUid: string;
  actorName: string;
};

/** Condiciones con que se recibe, asigna o vende en la siembra (no lo que está en reparación). */
export type SeedCondition = "new" | "good" | "detail" | "repairable" | "scrap" | "parts";

export type SeedProduct = {
  id: string;
  name: string;
  brand: string | null;
  category: string | null;
  serialized: boolean;
  publicPriceCents: number | null;
  directPriceCents: number | null;
  model?: string | null;
  notes?: string | null;
};

export async function writeCatalog(
  ctx: SeedContext,
  products: SeedProduct[],
  suppliers: Array<{
    id: string;
    name: string;
    contact?: string;
    phone?: string;
    address?: string;
    type?: "vendor" | "repair";
  }>,
) {
  const root = ctx.db.collection("workspaces").doc(ctx.workspaceId);
  const now = Date.now();
  for (const supplier of suppliers) {
    await root
      .collection("people")
      .doc(supplier.id)
      .set({
        ...NO_ROLES,
        name: supplier.name,
        supplier: true,
        supplierType: supplier.type ?? "vendor",
        contactPerson: supplier.contact ?? null,
        phone: supplier.phone ?? null,
        email: null,
        address: supplier.address ?? null,
        notes: null,
        createdAt: now,
        createdBy: ctx.actorUid,
        updatedAt: null,
        archivedAt: null,
      });
  }
  for (const product of products) {
    await root
      .collection("products")
      .doc(product.id)
      .set({
        name: product.name,
        brand: product.brand,
        model: product.model ?? null,
        category: product.category,
        barcodes: [],
        supplierId: null,
        images: [],
        publicPriceCents: product.publicPriceCents,
        serialized: product.serialized,
        notes: product.notes ?? null,
        createdAt: now,
        createdBy: ctx.actorUid,
        updatedAt: null,
        archivedAt: null,
      });
    if (product.directPriceCents !== null) {
      await root.collection("productPricing").doc(product.id).set({
        directPriceCents: product.directPriceCents,
        updatedAt: now,
        updatedBy: ctx.actorUid,
      });
    }
  }
}

export async function purchase(
  ctx: SeedContext,
  order: {
    supplierId: string | null;
    daysAgo: number;
    totalPaidCents: number;
    notes?: string;
    lines: Array<
      | { kind: "item"; productId: string; qty: number; unitCostCents: number }
      | { kind: "bundle"; label: string; bundleTotalCents: number }
    >;
  },
) {
  const parsed = purchaseOrderInputSchema.parse({
    supplierId: order.supplierId,
    purchasedAt: Date.now() - order.daysAgo * 86_400_000,
    totalPaidCents: order.totalPaidCents,
    notes: order.notes ?? "",
    lines: order.lines,
  });
  const { orderId } = await createPurchaseOrder(ctx.db, {
    workspaceId: ctx.workspaceId,
    order: parsed,
    actorUid: ctx.actorUid,
  });
  const saved = await ctx.db
    .collection("workspaces")
    .doc(ctx.workspaceId)
    .collection("purchaseOrders")
    .doc(orderId)
    .get();
  const lineIds = (saved.data()?.lines as Array<{ lineId: string }>).map((line) => line.lineId);
  return { orderId, lineIds };
}

/** Recibe piezas por cantidad, o una pieza con serie. Devuelve la unidad creada (serializados). */
export async function receive(
  ctx: SeedContext,
  input: {
    orderId: string;
    lineId: string;
    productId?: string;
    condition?: SeedCondition;
    qty?: number;
    serial?: string;
  },
): Promise<string | null> {
  const result = await receiveIntoOrder(ctx.db, {
    workspaceId: ctx.workspaceId,
    orderId: input.orderId,
    lineId: input.lineId,
    productId: input.productId ?? null,
    condition: input.condition ?? "good",
    qty: input.serial ? 1 : (input.qty ?? 1),
    serial: input.serial ?? null,
    actorUid: ctx.actorUid,
    actorName: ctx.actorName,
  });
  return result.unitId;
}

/** Asigna a un punto, la envía y, si se pide, el punto la recibe. */
export async function assign(
  ctx: SeedContext,
  input: {
    branchId: string;
    paymentMode: "credit" | "consignment" | "prepaid";
    lines: Array<{
      productId: string;
      qty: number;
      branchPriceCents: number;
      unitIds?: string[];
      condition?: SeedCondition;
    }>;
    receiveAtBranch: boolean;
  },
) {
  if (input.lines.length === 0) throw new Error(`Asignación vacía a ${input.branchId}`);
  const transfer = transferInputSchema.parse({
    toLocationId: input.branchId,
    paymentMode: input.paymentMode,
    lines: input.lines.map((line) => ({ condition: "good", ...line })),
  });
  const { transferId } = await saveTransfer(ctx.db, {
    workspaceId: ctx.workspaceId,
    transferId: null,
    transfer,
    send: true,
    actorUid: ctx.actorUid,
    actorName: ctx.actorName,
  });
  if (input.receiveAtBranch) {
    await receiveTransfer(ctx.db, {
      workspaceId: ctx.workspaceId,
      transferId,
      actorUid: ctx.actorUid,
      actorName: ctx.actorName,
    });
  }
  return transferId;
}

export async function sell(
  ctx: SeedContext,
  input: {
    locationId: string;
    lines: Array<{
      productId: string;
      qty: number;
      unitPriceCents: number;
      unitIds?: string[];
      condition?: SeedCondition;
    }>;
    paidCents?: number;
    method?: "cash" | "card" | "transfer";
    /** Fase 17: folio de la terminal o del banco. */
    reference?: string | null;
    customerId?: string | null;
    /** Venta de un ticket de la tienda: queda ligada (sin entregarlo). */
    ticketId?: string;
  },
) {
  const total = input.lines.reduce((sum, line) => sum + line.qty * line.unitPriceCents, 0);
  const sale = saleInputSchema.parse({
    locationId: input.locationId,
    origin: "normal",
    lines: input.lines.map((line) => ({ condition: "good", unitIds: [], ...line })),
    paidCents: input.paidCents ?? total,
    method: input.method ?? "cash",
    reference: input.reference ?? null,
    ...(input.customerId ? { customerId: input.customerId } : {}),
    ...(input.ticketId ? { ticketId: input.ticketId } : {}),
  });
  return createSale(ctx.db, {
    workspaceId: ctx.workspaceId,
    sale,
    actorUid: ctx.actorUid,
    actorName: ctx.actorName,
  });
}

export async function pay(ctx: SeedContext, branchId: string, amountCents: number) {
  return recordBranchPayment(ctx.db, {
    workspaceId: ctx.workspaceId,
    branchId,
    amountCents,
    method: "cash",
    note: "Abono de la siembra",
    actorUid: ctx.actorUid,
    actorName: ctx.actorName,
  });
}

export async function openStore(
  ctx: SeedContext,
  input: {
    locationId: string;
    title: string;
    branchSlug?: string | null;
    whatsapp?: string | null;
  },
) {
  const storefront = storefrontInputSchema.parse({
    locationId: input.locationId,
    title: input.title,
    branchSlug: input.branchSlug ?? null,
    isOpen: true,
    whatsapp: input.whatsapp ?? null,
    message: "Pedidos de prueba: nada de esto es real.",
    publishMode: "all",
  });
  return saveStorefront(ctx.db, {
    workspaceId: ctx.workspaceId,
    customDomain: false,
    storefront,
    actorUid: ctx.actorUid,
    actorName: ctx.actorName,
  });
}

/**
 * Clientes (séptima tanda): la ficha del Directorio y un vínculo por cada ubicación donde compra
 * (`locationId` y, si compra en más, `alsoAt`), cada uno con los mismos datos de arranque.
 */
export async function writeCustomers(
  ctx: SeedContext,
  customers: Array<{
    id: string;
    name: string;
    phone: string | null;
    locationId: string;
    alsoAt?: string[];
    address?: string;
    email?: string;
    notes?: string;
    discountPct?: number;
    discountReason?: string;
  }>,
) {
  const root = ctx.db.collection("workspaces").doc(ctx.workspaceId);
  const now = Date.now();
  for (const customer of customers) {
    const locationIds = [customer.locationId, ...(customer.alsoAt ?? [])];
    await root
      .collection("people")
      .doc(customer.id)
      .set({
        ...NO_ROLES,
        name: customer.name,
        phone: customer.phone,
        phoneKey: phoneKey(customer.phone),
        email: customer.email ?? null,
        address: customer.address ?? null,
        notes: customer.notes ?? null,
        customer: true,
        customerLocationIds: locationIds,
        createdAt: now,
        createdBy: ctx.actorUid,
        updatedAt: null,
        archivedAt: null,
      });
    for (const locationId of locationIds) {
      await root
        .collection("customerLinks")
        .doc(customerLinkId(locationId, customer.id))
        .set({
          personId: customer.id,
          locationId,
          name: customer.name,
          phone: customer.phone,
          email: customer.email ?? null,
          address: customer.address ?? null,
          location: null,
          notes: customer.notes ?? null,
          discountPct: customer.discountPct ?? null,
          discountReason: customer.discountReason ?? null,
          createdAt: now,
          createdBy: ctx.actorUid,
          updatedAt: null,
          archivedAt: null,
        });
    }
  }
}

/**
 * Fichas del Directorio con papeles que no salen de Clientes ni Proveedores (encargados, socios),
 * o con varios a la vez (Ajustes 3).
 */
export async function writePeople(
  ctx: SeedContext,
  people: Array<{
    id: string;
    name: string;
    phone: string | null;
    manager?: boolean;
    partner?: boolean;
    /** Además es cliente de estas ubicaciones. */
    customerAt?: string[];
    notes?: string;
  }>,
) {
  const root = ctx.db.collection("workspaces").doc(ctx.workspaceId);
  const now = Date.now();
  for (const person of people) {
    await root
      .collection("people")
      .doc(person.id)
      .set({
        ...NO_ROLES,
        name: person.name,
        phone: person.phone,
        email: null,
        address: null,
        notes: person.notes ?? null,
        phoneKey: phoneKey(person.phone),
        customer: (person.customerAt ?? []).length > 0,
        customerLocationIds: person.customerAt ?? [],
        manager: person.manager ?? false,
        partner: person.partner ?? false,
        createdAt: now,
        createdBy: ctx.actorUid,
        updatedAt: null,
        archivedAt: null,
      });
    for (const locationId of person.customerAt ?? []) {
      await root.collection("customerLinks").doc(customerLinkId(locationId, person.id)).set({
        personId: person.id,
        locationId,
        name: person.name,
        phone: person.phone,
        email: null,
        address: null,
        location: null,
        notes: null,
        discountPct: null,
        discountReason: null,
        createdAt: now,
        createdBy: ctx.actorUid,
        updatedAt: null,
        archivedAt: null,
      });
    }
  }
}

/**
 * Pedidos de la tienda (Fase 12) para que el tablero de tickets y las capturas de la guía no salgan
 * vacíos. Los tickets nacen del cliente anónimo (no hay función de servidor que los cree), así que
 * aquí se escribe la misma forma que `createTicket` con `createdAt` en milisegundos.
 */
export async function writeTickets(
  ctx: SeedContext,
  tickets: Array<{
    id: string;
    locationId: string;
    status: "new" | "in_progress" | "ready" | "delivered";
    customerName: string;
    customerPhone: string;
    note?: string | null;
    hoursAgo: number;
    lines: Array<{ productId: string; name: string; qty: number; priceCents: number | null }>;
  }>,
) {
  const root = ctx.db.collection("workspaces").doc(ctx.workspaceId);
  const now = Date.now();
  for (const ticket of tickets) {
    const createdAt = now - ticket.hoursAgo * 3_600_000;
    await root
      .collection("tickets")
      .doc(ticket.id)
      .set({
        storefrontId: `${ctx.workspaceId}__${ticket.locationId}`,
        locationId: ticket.locationId,
        status: ticket.status,
        customerName: ticket.customerName,
        customerPhone: ticket.customerPhone,
        note: ticket.note ?? null,
        lines: ticket.lines,
        totalCents: ticket.lines.reduce((sum, line) => sum + line.qty * (line.priceCents ?? 0), 0),
        createdAt,
        updatedAt: ticket.status === "new" ? null : createdAt + 1_800_000,
        updatedByName: ticket.status === "new" ? null : ctx.actorName,
      });
  }
}
