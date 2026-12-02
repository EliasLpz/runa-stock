import type { Auth } from "firebase-admin/auth";
import type { Firestore } from "firebase-admin/firestore";
import {
  FAKE_COLLECTOR_ID,
  getPaymentProvider,
  saveConnection,
  savePaymentSettings,
} from "@/entities/payment/server";
import { fulfillmentInputSchema, saveFulfillment } from "@/entities/storefront/server";
import { writeWorkspace, type SeedWorkspace } from "./accounts";
import {
  assign,
  openStore,
  pay,
  purchase,
  receive,
  sell,
  writeCatalog,
  writeCustomers,
  writePeople,
  writeTickets,
  type SeedContext,
  type SeedProduct,
} from "./operations";

/**
 * Perfiles de siembra. Todo es ficticio (correos `@example.com`, bodegas `seed-*`): nada de
 * Charly ni de Héctor. Las cuentas usan la contraseña de `SEED_PASSWORD`.
 */
export type SeedOptions = { db: Firestore; auth: Auth; password: string; legalVersion: string };

const peso = (pesos: number) => Math.round(pesos * 100);

const account = (uid: string, displayName: string) => ({
  uid,
  email: `${uid}@example.com`,
  displayName,
});

// ------------------------------------------------------------------------------ demo

const DEMO_PRODUCTS: SeedProduct[] = [
  {
    id: "cable-usbc",
    name: "Cable USB-C 1 m",
    brand: "Steren",
    category: "Cables",
    serialized: false,
    publicPriceCents: peso(120),
    directPriceCents: peso(90),
  },
  {
    id: "cargador-20w",
    name: "Cargador 20 W",
    brand: "Steren",
    category: "Cargadores",
    serialized: false,
    publicPriceCents: peso(350),
    directPriceCents: peso(280),
  },
  {
    id: "funda-a15",
    name: "Funda Galaxy A15",
    brand: null,
    category: "Fundas",
    serialized: false,
    publicPriceCents: peso(150),
    directPriceCents: peso(99),
  },
  {
    id: "mica-cristal",
    name: "Mica de cristal",
    brand: null,
    category: "Micas",
    serialized: false,
    publicPriceCents: peso(80),
    directPriceCents: peso(50),
  },
  {
    id: "audifonos-bt",
    name: "Audífonos inalámbricos",
    brand: "Steren",
    category: "Audio",
    serialized: false,
    publicPriceCents: peso(450),
    directPriceCents: peso(320),
  },
  {
    id: "laptop-hp15",
    name: "Laptop HP 15",
    brand: "HP",
    category: "Cómputo",
    serialized: true,
    publicPriceCents: peso(12500),
    directPriceCents: peso(11000),
  },
  {
    id: "galaxy-a15",
    name: "Galaxy A15 128 GB",
    brand: "Samsung",
    category: "Celulares",
    serialized: true,
    publicPriceCents: peso(4200),
    directPriceCents: peso(3800),
  },
];

export const DEMO: SeedWorkspace = {
  id: "seed-demo",
  name: "Bodega Demo",
  owner: account("seed-demo", "Dueña Demo"),
  branches: [
    {
      id: "centro",
      name: "Punto Centro",
      contactName: "Ana Martínez",
      defaultPaymentMode: "credit",
      defaultMarkupPct: 20,
    },
    {
      id: "norte",
      name: "Punto Norte",
      contactName: "Luis Herrera",
      defaultPaymentMode: "consignment",
      defaultMarkupPct: 15,
    },
  ],
  members: [
    { ...account("seed-demo-centro", "Ana (Centro)"), access: { centro: "admin" } },
    { ...account("seed-demo-norte", "Luis (Norte)"), access: { norte: "admin" } },
    { ...account("seed-demo-ventas", "Vendedor Demo"), access: { main: "ventas" } },
  ],
};

/** Bodega con dos puntos, un lote surtido con merma, ventas en los tres lugares y deuda. */
export async function seedDemo(options: SeedOptions) {
  await writeWorkspace(options.db, options.auth, DEMO, { profile: "demo", ...options });
  const ctx: SeedContext = {
    db: options.db,
    workspaceId: DEMO.id,
    actorUid: DEMO.owner.uid,
    actorName: DEMO.owner.displayName,
  };
  await writeCatalog(ctx, DEMO_PRODUCTS, [
    {
      id: "mayorista",
      name: "Mayorista Centro",
      contact: "Mostrador de mayoreo",
      phone: "5500000010",
      address: "Av. Central 120, Centro",
    },
    { id: "lotes", name: "Saldos y Lotes", phone: "5500000011" },
  ]);
  await writeCustomers(ctx, [
    {
      id: "cliente-maria",
      name: "María López",
      phone: "5500000001",
      locationId: "main",
      address: "Calle Robles 15, Jardines",
      discountPct: 10,
      discountReason: "Cliente frecuente",
    },
    { id: "cliente-jorge", name: "Jorge Ruiz", phone: "5500000002", locationId: "centro" },
  ]);
  await writePeople(ctx, [
    {
      id: "encargada-ana",
      name: "Ana Martínez",
      phone: "5500000020",
      manager: true,
      notes: "Encargada de Punto Centro",
    },
    {
      id: "encargado-luis",
      name: "Luis Herrera",
      phone: "5500000021",
      manager: true,
      customerAt: ["main"],
      notes: "Encargado de Punto Norte; también nos compra",
    },
  ]);

  // Orden por pieza: cables, cargadores, laptops y celulares con serie.
  const pieces = await purchase(ctx, {
    supplierId: "mayorista",
    daysAgo: 20,
    totalPaidCents: peso(30 * 40 + 20 * 150 + 2 * 8500 + 3 * 3000),
    lines: [
      { kind: "item", productId: "cable-usbc", qty: 30, unitCostCents: peso(40) },
      { kind: "item", productId: "cargador-20w", qty: 20, unitCostCents: peso(150) },
      { kind: "item", productId: "laptop-hp15", qty: 2, unitCostCents: peso(8500) },
      { kind: "item", productId: "galaxy-a15", qty: 3, unitCostCents: peso(3000) },
    ],
  });
  await receive(ctx, { orderId: pieces.orderId, lineId: pieces.lineIds[0], qty: 30 });
  await receive(ctx, { orderId: pieces.orderId, lineId: pieces.lineIds[1], qty: 20 });
  const laptops: string[] = [];
  for (const serial of ["5CD-DEMO-01", "5CD-DEMO-02"]) {
    laptops.push(
      (await receive(ctx, { orderId: pieces.orderId, lineId: pieces.lineIds[2], serial }))!,
    );
  }
  const phones: string[] = [];
  for (const serial of ["IMEI-DEMO-001", "IMEI-DEMO-002", "IMEI-DEMO-003"]) {
    phones.push(
      (await receive(ctx, { orderId: pieces.orderId, lineId: pieces.lineIds[3], serial }))!,
    );
  }

  // Lote surtido: el costo se prorratea por precio público; la merma queda en $0.
  const box = await purchase(ctx, {
    supplierId: "lotes",
    daysAgo: 12,
    totalPaidCents: peso(6000),
    notes: "Lote surtido de accesorios",
    lines: [{ kind: "bundle", label: "Lote surtido de accesorios", bundleTotalCents: peso(6000) }],
  });
  const boxLine = box.lineIds[0];
  await receive(ctx, { orderId: box.orderId, lineId: boxLine, productId: "funda-a15", qty: 20 });
  await receive(ctx, { orderId: box.orderId, lineId: boxLine, productId: "mica-cristal", qty: 30 });
  await receive(ctx, { orderId: box.orderId, lineId: boxLine, productId: "audifonos-bt", qty: 8 });
  await receive(ctx, {
    orderId: box.orderId,
    lineId: boxLine,
    productId: "audifonos-bt",
    qty: 2,
    condition: "scrap",
  });

  // Centro a crédito (nace el cargo); Norte a consignación (paga lo que venda).
  await assign(ctx, {
    branchId: "centro",
    paymentMode: "credit",
    receiveAtBranch: true,
    lines: [
      { productId: "cable-usbc", qty: 10, branchPriceCents: peso(70) },
      { productId: "funda-a15", qty: 8, branchPriceCents: peso(80) },
      { productId: "galaxy-a15", qty: 1, branchPriceCents: peso(3500), unitIds: [phones[0]] },
    ],
  });
  await assign(ctx, {
    branchId: "norte",
    paymentMode: "consignment",
    receiveAtBranch: true,
    lines: [
      { productId: "mica-cristal", qty: 10, branchPriceCents: peso(40) },
      { productId: "audifonos-bt", qty: 3, branchPriceCents: peso(280) },
    ],
  });

  await sell(ctx, {
    locationId: "main",
    lines: [
      { productId: "cable-usbc", qty: 3, unitPriceCents: peso(120) },
      { productId: "laptop-hp15", qty: 1, unitPriceCents: peso(12000), unitIds: [laptops[0]] },
    ],
    method: "card",
  });
  await sell(ctx, {
    locationId: "centro",
    lines: [
      { productId: "funda-a15", qty: 3, unitPriceCents: peso(150) },
      { productId: "cable-usbc", qty: 4, unitPriceCents: peso(120) },
    ],
  });
  await sell(ctx, {
    locationId: "norte",
    lines: [{ productId: "mica-cristal", qty: 2, unitPriceCents: peso(80) }],
  });
  await pay(ctx, "centro", peso(500));

  await openStore(ctx, { locationId: "main", title: "Bodega Demo", whatsapp: "5500000000" });
  await openStore(ctx, { locationId: "centro", title: "Punto Centro", branchSlug: "centro" });
  await writeTickets(ctx, [
    {
      id: "k7q2m9demo",
      locationId: "main",
      status: "new",
      customerName: "Carla Méndez",
      customerPhone: "5500000011",
      note: "Paso por ellos el sábado",
      hoursAgo: 2,
      lines: [
        {
          productId: "audifonos-bt",
          name: "Audífonos inalámbricos",
          qty: 1,
          priceCents: peso(450),
        },
        { productId: "cable-usbc", name: "Cable USB-C 1 m", qty: 2, priceCents: peso(120) },
      ],
    },
    {
      id: "p3x8d1demo",
      locationId: "main",
      status: "in_progress",
      customerName: "Pedro Salas",
      customerPhone: "5500000012",
      hoursAgo: 20,
      lines: [{ productId: "cargador-20w", name: "Cargador 20 W", qty: 3, priceCents: peso(350) }],
    },
    {
      id: "w5n4c6demo",
      locationId: "main",
      status: "ready",
      customerName: "Lucía Ortega",
      customerPhone: "5500000013",
      hoursAgo: 30,
      lines: [{ productId: "funda-a15", name: "Funda Galaxy A15", qty: 1, priceCents: peso(150) }],
    },
  ]);
  return { workspace: DEMO };
}

// ------------------------------------------------------------------------------ e2e

/** Cuentas y datos que esperan los specs de `e2e/` (no cambiar sin cambiar los specs). */
export const E2E = {
  workspace: {
    id: "seed-e2e",
    name: "Bodega E2E",
    owner: account("seed-e2e", "Dueño E2E"),
    branches: [
      {
        id: "punto-e2e",
        name: "Punto E2E",
        contactName: null,
        defaultPaymentMode: "credit",
        defaultMarkupPct: null,
      },
    ],
    members: [{ ...account("seed-e2e-punto", "Vendedora E2E"), access: { "punto-e2e": "admin" } }],
  } satisfies SeedWorkspace,
  products: [
    {
      id: "cable-e2e",
      name: "Cable E2E",
      brand: null,
      category: "Cables",
      serialized: false,
      publicPriceCents: peso(120),
      directPriceCents: peso(100),
    },
    {
      id: "funda-e2e",
      name: "Funda E2E",
      brand: null,
      category: "Fundas",
      serialized: false,
      publicPriceCents: peso(150),
      directPriceCents: peso(120),
    },
  ] satisfies SeedProduct[],
  customer: "Cliente Frecuente E2E",
};

/** La tienda del punto con cobro al pedir (Fase 18). */
export const E2E_ONLINE = { storeTitle: "Tienda Punto E2E" };

/**
 * Lo mínimo para los specs: una orden de compra **sin recibir** (el spec la recibe), fundas ya en
 * la principal y la tienda de la principal abierta (para el ticket).
 */
export async function seedE2e(options: SeedOptions) {
  await writeWorkspace(options.db, options.auth, E2E.workspace, { profile: "e2e", ...options });
  const ctx: SeedContext = {
    db: options.db,
    workspaceId: E2E.workspace.id,
    actorUid: E2E.workspace.owner.uid,
    actorName: E2E.workspace.owner.displayName,
  };
  await writeCatalog(ctx, E2E.products, []);
  await writeCustomers(ctx, [
    { id: "cliente-e2e", name: E2E.customer, phone: "5512345678", locationId: "main" },
  ]);
  await purchase(ctx, {
    supplierId: null,
    daysAgo: 1,
    totalPaidCents: peso(500),
    notes: "Orden de prueba e2e",
    lines: [{ kind: "item", productId: "cable-e2e", qty: 10, unitCostCents: peso(50) }],
  });
  const stock = await purchase(ctx, {
    supplierId: null,
    daysAgo: 2,
    totalPaidCents: peso(600),
    lines: [{ kind: "item", productId: "funda-e2e", qty: 10, unitCostCents: peso(60) }],
  });
  await receive(ctx, { orderId: stock.orderId, lineId: stock.lineIds[0], qty: 10 });
  await openStore(ctx, { locationId: "main", title: "Tienda E2E" });
  await seedE2eOnlineStore(ctx);
  return { workspace: E2E.workspace };
}

/**
 * Fase 18 (`e2e/cobro-al-pedir.spec.ts`): la tienda del punto cobra al pedir con el simulador y
 * hace envíos. Las fundas le llegan pagadas por adelantado (su cuenta corriente queda en cero, como
 * la espera `flujo-punto.spec.ts`). La principal sigue sin cobro en línea (`ticket-venta.spec.ts`).
 *
 * La bandera global la pone Elias en `/admin`; sólo contra los emuladores la siembra la deja en
 * "Sólo piloto". Sin ella, el spec se salta solo.
 */
async function seedE2eOnlineStore(ctx: SeedContext) {
  const { db, workspaceId } = ctx;
  const branchId = E2E.workspace.branches[0].id;
  await assign(ctx, {
    branchId,
    paymentMode: "prepaid",
    lines: [{ productId: "funda-e2e", qty: 3, branchPriceCents: peso(100) }],
    receiveAtBranch: true,
  });
  await db
    .collection("workspaces")
    .doc(workspaceId)
    .collection("locationPrices")
    .doc(`${branchId}__funda-e2e`)
    .set({
      locationId: branchId,
      productId: "funda-e2e",
      priceCents: peso(150),
      updatedAt: Date.now(),
      updatedBy: ctx.actorUid,
      updatedByName: ctx.actorName,
    });
  await openStore(ctx, {
    locationId: branchId,
    title: E2E_ONLINE.storeTitle,
    branchSlug: branchId,
  });
  await db
    .collection("workspaces")
    .doc(workspaceId)
    .update({
      featurePilots: ["enableOnlinePayments"],
    });
  if (process.env.FIRESTORE_EMULATOR_HOST) {
    await db
      .collection("appConfig")
      .doc("featureFlags")
      .set({ pilotEnableOnlinePayments: true }, { merge: true });
  }
  await saveFulfillment(db, {
    workspaceId,
    fulfillment: fulfillmentInputSchema.parse({
      locationId: branchId,
      pickup: { enabled: true, note: null },
      delivery: {
        enabled: true,
        coverageNote: null,
        costMode: "fixed",
        feeCents: peso(99),
        freeOverCents: null,
        note: null,
      },
    }),
    actorUid: ctx.actorUid,
    actorName: ctx.actorName,
  });
  if (!getPaymentProvider("fake")) return;
  await saveConnection(db, {
    provider: "fake",
    workspaceId,
    locationId: branchId,
    tokens: {
      accessToken: "fake-access-e2e",
      refreshToken: "fake-refresh-e2e",
      expiresAt: Date.now() + 180 * 24 * 60 * 60 * 1000,
      externalUserId: FAKE_COLLECTOR_ID,
      externalLabel: "punto.e2e@example.com",
      liveMode: false,
    },
    connectedBy: E2E.workspace.members[0].uid,
    connectedByName: E2E.workspace.members[0].displayName,
  });
  await savePaymentSettings(db, {
    workspaceId,
    locationId: branchId,
    collectAt: "on_order",
    acceptDelayed: true,
    actorName: E2E.workspace.members[0].displayName,
  });
}
