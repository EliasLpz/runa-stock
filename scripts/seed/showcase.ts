import type { Auth } from "firebase-admin/auth";
import type { DocumentReference, Firestore } from "firebase-admin/firestore";
import {
  reclassifyPieces,
  returnFromRepair,
  sendToRepair,
  setRepairCost,
  writeOffPieces,
} from "@/entities/inventory/server";
import { changeBarcode } from "@/entities/product/server";
import {
  classifyPending,
  closeBundle,
  closePurchaseOrder,
  setPendingCount,
} from "@/entities/purchase-order/server";
import {
  addQuotationPayment,
  approveQuotation,
  issueQuotation,
  rejectQuotation,
  saveQuotation,
} from "@/entities/quotation/server";
import { quotationInputSchema } from "@/entities/quotation/model/schema";
import { externalReference, parseExternalReference } from "@/entities/payment/model/intent";
import {
  applyPayment,
  createCheckout,
  createOrderCheckout,
  FAKE_COLLECTOR_ID,
  getPaymentProvider,
  loadChargeTarget,
  prepareOrder,
  saveConnection,
  savePaymentSettings,
  type OrderRequest,
} from "@/entities/payment/server";
import { fulfillmentInputSchema, saveFulfillment } from "@/entities/storefront/server";
import { addSalePayment } from "@/entities/sale/server";
import { saveWorkspaceBrand } from "@/entities/workspace/server";
import { setServerClock } from "@/shared/lib/server-clock";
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
  type SeedCondition,
  type SeedContext,
  type SeedProduct,
} from "./operations";

/**
 * Perfil `presentacion` (sexta tanda de ajustes): la bodega con la que se enseña el sistema.
 * Cuatro cuentas con papeles distintos para entrar con cada una (una de ellas con rol distinto en
 * varios puntos), siete puntos (para ver la búsqueda al invitar), **muchos** productos (para ver
 * cómo se portan las tablas largas) y una historia de dos meses: compras por pieza y por lote,
 * dos lotes surtidos de Steren con productos todos distintos (uno cerrado y otro recibiéndose),
 * recepción con merma y piezas con detalle, bajas y reclasificaciones a merma, asignaciones a
 * crédito y a consignación, ventas repartidas en el mes, abonos, cotizaciones en todos sus
 * estados, una reparación, solicitudes de los puntos, pedidos de la tienda y la marca puesta. Sin
 * imágenes.
 *
 * Todo es ficticio: correos `@example.com`, bodega `seed-presentacion`. Es determinista (mismo
 * resultado cada vez) y se vuelve a sembrar igual que los otros perfiles.
 */
export type SeedOptions = { db: Firestore; auth: Auth; password: string; legalVersion: string };

const DAY = 86_400_000;
const HOUR = 3_600_000;
const peso = (pesos: number) => Math.round(pesos * 100);

const account = (uid: string, displayName: string) => ({
  uid,
  email: `${uid}@example.com`,
  displayName,
});

export const SHOWCASE: SeedWorkspace = {
  id: "seed-presentacion",
  name: "Bodega Muestra",
  owner: account("seed-presentacion", "Dueño Muestra"),
  branches: [
    {
      id: "plaza",
      name: "Punto Plaza",
      contactName: "Mónica Reyes",
      defaultPaymentMode: "credit",
      defaultMarkupPct: 20,
    },
    {
      id: "mercado",
      name: "Punto Mercado",
      contactName: "Raúl Ibarra",
      defaultPaymentMode: "consignment",
      defaultMarkupPct: 15,
    },
    // Ajustes 10: más puntos para enseñar que al invitar se busca y no hay que hacer scroll largo.
    {
      id: "centro",
      name: "Punto Centro",
      contactName: "Lalo Fuentes",
      defaultPaymentMode: "credit",
      defaultMarkupPct: 20,
    },
    {
      id: "norte",
      name: "Punto Norte",
      contactName: "Gaby Treviño",
      defaultPaymentMode: "credit",
      defaultMarkupPct: 18,
    },
    {
      id: "sur",
      name: "Punto Sur",
      contactName: "Beto Cruz",
      defaultPaymentMode: "consignment",
      defaultMarkupPct: 15,
    },
    {
      id: "tianguis",
      name: "Punto Tianguis del Domingo",
      contactName: "Doña Chela",
      defaultPaymentMode: "prepaid",
      defaultMarkupPct: 25,
    },
    {
      id: "universidad",
      name: "Punto Universidad",
      contactName: "Karla Soto",
      defaultPaymentMode: "credit",
      defaultMarkupPct: 20,
    },
  ],
  members: [
    {
      ...account("seed-presentacion-punto", "Mónica (Punto Plaza)"),
      access: { plaza: "admin" },
    },
    {
      ...account("seed-presentacion-ayudante", "Toño (ayudante de bodega)"),
      access: { main: "operaciones" },
    },
    // Ajustes 10: una persona en varios puntos con un rol distinto en cada uno.
    {
      ...account("seed-presentacion-varios", "Lalo (varios puntos)"),
      access: { centro: "admin", mercado: "ventas", norte: "operaciones" },
    },
  ],
};

// ------------------------------------------------------------------------------ catálogo

/** Generador pseudoaleatorio con semilla: el mismo catálogo y las mismas ventas cada vez. */
function random(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

type Family = {
  category: string;
  brand: string | null;
  names: string[];
  variants: string[];
  /** Precio público de referencia en pesos (cada variante lo mueve un poco). */
  price: number;
};

const FAMILIES: Family[] = [
  {
    category: "Cables",
    brand: "Steren",
    names: [
      "Cable USB-C",
      "Cable Lightning",
      "Cable micro USB",
      "Cable HDMI",
      "Cable auxiliar 3.5 mm",
    ],
    variants: ["1 m", "2 m", "3 m", "trenzado 1 m"],
    price: 120,
  },
  {
    category: "Cargadores",
    brand: "Steren",
    names: [
      "Cargador 20 W",
      "Cargador 35 W",
      "Cargador de auto doble",
      "Base de carga inalámbrica",
    ],
    variants: ["blanco", "negro"],
    price: 320,
  },
  {
    category: "Fundas",
    brand: null,
    names: [
      "Funda Galaxy A15",
      "Funda Galaxy A25",
      "Funda iPhone 13",
      "Funda iPhone 15",
      "Funda Redmi Note 13",
      "Funda Moto G54",
    ],
    variants: ["transparente", "negra", "rosa", "con tarjetero"],
    price: 150,
  },
  {
    category: "Micas",
    brand: null,
    names: ["Mica Galaxy A15", "Mica iPhone 13", "Mica iPhone 15", "Mica Redmi Note 13"],
    variants: ["cristal", "privacidad"],
    price: 90,
  },
  {
    category: "Audio",
    brand: "Steren",
    names: ["Audífonos inalámbricos", "Bocina portátil", "Audífonos de diadema"],
    variants: ["negro", "blanco", "azul"],
    price: 480,
  },
  {
    category: "Hogar",
    brand: null,
    names: [
      "Taza de cerámica 350 ml",
      "Juego de vasos (6 piezas)",
      "Organizador de cajón",
      "Lámpara LED de escritorio",
      "Extensión eléctrica 6 contactos",
    ],
    variants: ["blanco", "gris"],
    price: 210,
  },
  {
    category: "Herramientas",
    brand: "Truper",
    names: [
      "Desarmador de precisión",
      "Juego de llaves Allen",
      "Cinta métrica 5 m",
      "Pinzas de punta",
      "Multímetro digital",
    ],
    variants: ["básico", "profesional"],
    price: 260,
  },
  {
    category: "Papelería",
    brand: null,
    names: ["Cuaderno profesional 100 hojas", "Paquete de plumas (10)", "Marcatextos (4 colores)"],
    variants: ["raya", "cuadro"],
    price: 75,
  },
  {
    category: "Juguetes",
    brand: null,
    names: ["Carrito a control remoto", "Rompecabezas 500 piezas", "Juego de mesa familiar"],
    variants: ["chico", "grande"],
    price: 390,
  },
  {
    category: "Iluminación",
    brand: "Philips",
    names: ["Foco LED 9 W", "Foco LED 12 W", "Tira LED 5 m", "Lámpara solar de jardín"],
    variants: ["luz cálida", "luz fría"],
    price: 95,
  },
  {
    category: "Cuidado personal",
    brand: "Remington",
    names: ["Secadora de cabello", "Plancha de cabello", "Rasuradora eléctrica"],
    variants: ["sencilla", "con accesorios"],
    price: 650,
  },
  {
    category: "Cocina",
    brand: null,
    names: [
      "Licuadora 10 velocidades",
      "Sartén antiadherente 24 cm",
      "Juego de cuchillos (5)",
      "Recipientes de vidrio (3)",
    ],
    variants: ["rojo", "negro", "acero"],
    price: 420,
  },
  {
    category: "Mascotas",
    brand: null,
    names: ["Plato doble", "Correa retráctil", "Juguete mordedera"],
    variants: ["chico", "mediano", "grande"],
    price: 140,
  },
];

const SERIALIZED: SeedProduct[] = [
  {
    id: "laptop-hp15",
    name: "Laptop HP 15",
    brand: "HP",
    model: "15-fd0000la",
    category: "Cómputo",
    serialized: true,
    publicPriceCents: peso(12_500),
    directPriceCents: peso(11_200),
  },
  {
    id: "laptop-ideapad3",
    name: "Laptop Lenovo IdeaPad 3",
    brand: "Lenovo",
    model: "15ALC6",
    category: "Cómputo",
    serialized: true,
    publicPriceCents: peso(10_900),
    directPriceCents: peso(9_800),
  },
  {
    id: "tablet-tab-a9",
    name: "Tablet Galaxy Tab A9",
    brand: "Samsung",
    model: "SM-X110",
    category: "Cómputo",
    serialized: true,
    publicPriceCents: peso(3_900),
    directPriceCents: peso(3_400),
  },
  {
    id: "galaxy-a15",
    name: "Galaxy A15 128 GB",
    brand: "Samsung",
    model: "SM-A155M",
    category: "Celulares",
    serialized: true,
    publicPriceCents: peso(4_200),
    directPriceCents: peso(3_800),
  },
  {
    id: "redmi-note13",
    name: "Redmi Note 13 256 GB",
    brand: "Xiaomi",
    model: "23129RAA4G",
    category: "Celulares",
    serialized: true,
    publicPriceCents: peso(5_100),
    directPriceCents: peso(4_600),
  },
];

/** Uno a propósito con nombre muy largo (cerca del tope de 120), para ver que nada se desborda. */
const LONG_NAME: SeedProduct = {
  id: "kit-reparacion-64",
  name: "Kit de herramientas de precisión para celulares y laptops con 64 puntas magnéticas, pinzas antiestáticas y estuche",
  brand: "Truper",
  category: "Herramientas",
  serialized: false,
  publicPriceCents: peso(689),
  directPriceCents: peso(590),
};

/**
 * Lo que trae una caja surtida de Steren (Ajustes 10): como le llegan a Charly, productos **todos
 * distintos**, nunca varias piezas de un solo tipo. Sirven para los dos lotes surtidos de Steren.
 */
const STEREN_BOX: SeedProduct[] = (
  [
    ["multicontacto-6-usb", "Multicontacto 6 entradas con 2 USB", "Energía", 289],
    ["control-universal-4en1", "Control remoto universal 4 en 1", "Hogar", 249],
    ["hub-usb-4-puertos", "Hub USB 3.0 de 4 puertos", "Cómputo", 349],
    ["adaptador-hdmi-vga", "Adaptador HDMI a VGA", "Cómputo", 279],
    ["mouse-inalambrico-recargable", "Mouse inalámbrico recargable", "Cómputo", 319],
    ["teclado-inalambrico-compacto", "Teclado inalámbrico compacto", "Cómputo", 459],
    ["memoria-usb-64", "Memoria USB 64 GB", "Cómputo", 199],
    ["bocina-regadera", "Bocina para regadera", "Audio", 269],
    ["camara-wifi-interior", "Cámara Wi-Fi para interiores", "Seguridad", 699],
    ["lampara-mano-recargable", "Lámpara de mano recargable", "Iluminación", 229],
    ["reloj-despertador-digital", "Reloj despertador digital", "Hogar", 259],
    ["antena-tv-interior", "Antena de TV digital para interiores", "Hogar", 389],
    ["soporte-celular-auto", "Soporte de celular para auto", "Celulares", 179],
    ["pilas-aa-recargables-4", "Pilas AA recargables (4)", "Energía", 239],
    ["timbre-inalambrico", "Timbre inalámbrico", "Hogar", 299],
    ["audifonos-pc-microfono", "Audífonos con micrófono para PC", "Audio", 339],
  ] as const
).map(([id, name, category, pesos]) => ({
  id: `steren-${id}`,
  name,
  brand: "Steren",
  category,
  serialized: false,
  publicPriceCents: peso(pesos),
  directPriceCents: peso(Math.round((pesos * 0.85) / 5) * 5),
}));

function slug(text: string) {
  return text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function buildCatalog(): SeedProduct[] {
  const rand = random(2026);
  const products: SeedProduct[] = [];
  for (const family of FAMILIES) {
    for (const name of family.names) {
      family.variants.forEach((variant, index) => {
        const publicPesos = Math.round((family.price * (0.8 + rand() * 0.6) + index * 15) / 5) * 5;
        products.push({
          id: slug(`${name} ${variant}`).slice(0, 60),
          name: `${name} ${variant}`,
          brand: family.brand,
          category: family.category,
          serialized: false,
          publicPriceCents: peso(publicPesos),
          // La venta directa va entre 15 % y 30 % abajo del público.
          directPriceCents: peso(Math.round((publicPesos * (0.7 + rand() * 0.15)) / 5) * 5),
        });
      });
    }
  }
  return [...products, LONG_NAME, ...STEREN_BOX, ...SERIALIZED];
}

// ------------------------------------------------------------------------------ reloj

/** Hoy a medianoche menos `daysAgo` días, a la `hour` del día. */
function dayAt(daysAgo: number, hour: number) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return today.getTime() - daysAgo * DAY + hour * HOUR;
}

/** Corre `fn` con el reloj de servidor fijo en ese día y hora (ver `server-clock.ts`). */
async function on<T>(daysAgo: number, hour: number, fn: () => Promise<T>): Promise<T> {
  setServerClock(dayAt(daysAgo, hour));
  try {
    return await fn();
  } finally {
    setServerClock(null);
  }
}

// ------------------------------------------------------------------------------ existencias

/** Lo que hay en cada ubicación y condición, para no vender ni asignar lo que no existe. */
class Ledger {
  private qty = new Map<string, number>();
  private key(location: string, productId: string, condition: SeedCondition) {
    return `${location}|${productId}|${condition}`;
  }
  add(location: string, productId: string, condition: SeedCondition, qty: number) {
    const key = this.key(location, productId, condition);
    this.qty.set(key, (this.qty.get(key) ?? 0) + qty);
  }
  take(location: string, productId: string, condition: SeedCondition, wanted: number) {
    const key = this.key(location, productId, condition);
    const available = this.qty.get(key) ?? 0;
    const qty = Math.min(available, wanted);
    this.qty.set(key, available - qty);
    return qty;
  }
  get(location: string, productId: string, condition: SeedCondition) {
    return this.qty.get(this.key(location, productId, condition)) ?? 0;
  }
}

// ------------------------------------------------------------------------------ siembra

export async function seedShowcase(options: SeedOptions) {
  await writeWorkspace(options.db, options.auth, SHOWCASE, { profile: "presentacion", ...options });
  const { db } = options;
  const ctx: SeedContext = {
    db,
    workspaceId: SHOWCASE.id,
    actorUid: SHOWCASE.owner.uid,
    actorName: SHOWCASE.owner.displayName,
  };
  const branchCtx: SeedContext = {
    ...ctx,
    actorUid: "seed-presentacion-punto",
    actorName: "Mónica (Punto Plaza)",
  };
  const root = db.collection("workspaces").doc(SHOWCASE.id);
  const rand = random(77);
  const pick = <T>(items: T[]) => items[Math.floor(rand() * items.length)] as T;
  const catalog = buildCatalog();
  // Lo que se compra por pieza (y de donde salen asignaciones y ventas): lo de Steren llega sólo
  // en sus lotes surtidos.
  const steren = new Set(STEREN_BOX.map((product) => product.id));
  const quantityProducts = catalog.filter(
    (product) => !product.serialized && !steren.has(product.id),
  );
  const byId = new Map(catalog.map((product) => [product.id, product]));
  const stock = new Ledger();

  // --- marca, documentos y catálogo
  console.log("· marca, documentos y catálogo");
  await saveWorkspaceBrand(db, {
    workspaceId: SHOWCASE.id,
    customDomain: false,
    brand: {
      theme: {
        primary: "#b45309",
        secondary: "#0f766e",
        accent: "#1d4ed8",
        colorScheme: "system",
        logoUrl: null,
        logoFlatUrl: null,
        appName: null,
        shareDescription: null,
        appIcon: null,
      },
      labels: { branchSingular: null, branchPlural: null },
    },
    actorName: ctx.actorName,
  });
  // Fase 17: datos de pago en la principal y en dos puntos (CLABE de ejemplo con verificador
  // válido; no es una cuenta real).
  // La principal y Plaza los muestran; Mercado los tiene guardados pero apagados ("Sin publicar");
  // Norte y los demás puntos no tienen.
  for (const [locationId, holder, enabled, extra] of [
    ["main", "Bodega Muestra", true, { cardNumber: null, payLinkUrl: null }],
    ["plaza", "Punto Plaza", true, { cardNumber: "4152313800000005", payLinkUrl: null }],
    [
      "mercado",
      "Punto Mercado",
      false,
      { cardNumber: null, payLinkUrl: "https://example.com/pagar/punto-mercado" },
    ],
  ] as const) {
    const now = Date.now();
    await root
      .collection("paymentDetails")
      .doc(locationId)
      .set({
        enabled,
        holder,
        bank: "BBVA",
        clabe: "002010077777777771",
        ...extra,
        instructions: "Manda tu comprobante por WhatsApp. Datos de prueba: no deposites.",
        updatedAt: now,
        updatedByName: ctx.actorName,
      });
    await root.collection("paymentStatus").doc(locationId).set({ enabled, updatedAt: now });
  }
  await root.collection("pdfSettings").doc("main").set({
    businessName: "Bodega Muestra",
    phone: "55 0000 0100",
    email: "ventas@example.com",
    address: "Av. Siempre Viva 742, Centro",
    website: null,
    taxId: null,
    footer: "Gracias por su compra. Datos de prueba: nada de esto es real.",
    validDays: 15,
    showLogo: true,
    watermarkEnabled: false,
    watermarkText: null,
    updatedAt: Date.now(),
  });
  const conditions = [
    {
      id: "entrega",
      title: "Tiempo de entrega",
      body: "De 2 a 3 días hábiles a partir del anticipo.",
      category: "delivery",
      defaultOn: true,
    },
    {
      id: "anticipo",
      title: "Anticipo",
      body: "Se aparta con 50 % de anticipo; el resto al entregar.",
      category: "payment",
      defaultOn: true,
    },
    {
      id: "garantia",
      title: "Garantía",
      body: "30 días por defecto de fábrica. No cubre golpes ni humedad.",
      category: "returns",
      defaultOn: false,
    },
  ];
  for (const condition of conditions) {
    await root
      .collection("pdfConditions")
      .doc(condition.id)
      .set({ ...condition, createdAt: Date.now(), updatedAt: null, archivedAt: null });
  }
  await writeCatalog(ctx, catalog, [
    {
      id: "mayorista-centro",
      name: "Mayorista Centro",
      contact: "Mostrador de mayoreo",
      phone: "5500000010",
      address: "Av. Central 120, Centro",
    },
    { id: "importadora-norte", name: "Importadora del Norte", phone: "5500000011" },
    { id: "saldos-lotes", name: "Saldos y Lotes", phone: "5500000012" },
    { id: "distribuidora-hogar", name: "Distribuidora Hogar y Más", phone: "5500000013" },
    {
      id: "steren-mayoreo",
      name: "Steren Mayoreo",
      contact: "Ejecutivo de cuenta",
      phone: "5500000015",
      address: "Distribuidor de electrónica, Centro",
    },
    {
      id: "tecnico-paco",
      name: "Paco Servicio Técnico",
      contact: "Paco",
      phone: "5500000014",
      type: "repair",
    },
  ]);
  // Códigos de barras para probar la pistola en unos cuantos.
  for (const [index, product] of quantityProducts.slice(0, 24).entries()) {
    await changeBarcode(db, {
      workspaceId: SHOWCASE.id,
      productId: product.id,
      code: `750100${String(index + 1).padStart(6, "0")}`,
      action: "assign",
      actorUid: ctx.actorUid,
    });
  }

  // --- gente
  console.log("· gente");
  const firstNames = [
    "María",
    "Jorge",
    "Lucía",
    "Pedro",
    "Carla",
    "Iván",
    "Sofía",
    "Andrés",
    "Elena",
    "Diego",
    "Paola",
    "Ricardo",
    "Teresa",
    "Óscar",
    "Natalia",
    "Héctor",
    "Valeria",
    "Samuel",
    "Rosa",
    "Emilio",
  ];
  const lastNames = [
    "López",
    "Ruiz",
    "Ortega",
    "Salas",
    "Méndez",
    "Torres",
    "Navarro",
    "Castillo",
    "Vega",
    "Rojas",
  ];
  const customers: Array<{ id: string; name: string; locationId: string }> = [];
  for (let index = 0; index < 36; index += 1) {
    const name = `${firstNames[index % firstNames.length]} ${lastNames[(index * 3 + Math.floor(index / firstNames.length)) % lastNames.length]}`;
    const locationId = index < 20 ? "main" : index < 30 ? "plaza" : "mercado";
    customers.push({ id: `cliente-${String(index + 1).padStart(2, "0")}`, name, locationId });
  }
  await writeCustomers(
    ctx,
    customers.map((customer, index) => ({
      ...customer,
      // Algunos compran en dos lugares (séptima tanda): una sola ficha, un vínculo en cada uno.
      alsoAt: index === 2 ? ["plaza"] : index === 20 || index === 21 ? ["mercado"] : undefined,
      phone: `55100${String(index + 1).padStart(5, "0")}`,
      email: index % 3 === 0 ? `${slug(customer.name)}@example.com` : undefined,
      address:
        index % 4 === 0
          ? `Calle ${lastNames[index % lastNames.length]} ${10 + index}, Col. Centro`
          : undefined,
      discountPct: index % 9 === 0 ? 10 : undefined,
      discountReason: index % 9 === 0 ? "Cliente frecuente" : undefined,
      notes:
        index === 1 ? "Compra para revender en su tianguis; pide factura a fin de mes." : undefined,
    })),
  );
  await writePeople(ctx, [
    {
      id: "encargada-monica",
      name: "Mónica Reyes",
      phone: "5500000020",
      manager: true,
      notes: "Encargada de Punto Plaza",
    },
    {
      id: "encargado-raul",
      name: "Raúl Ibarra",
      phone: "5500000021",
      manager: true,
      customerAt: ["main"],
      notes: "Encargado de Punto Mercado; también nos compra",
    },
    {
      id: "socio-luis",
      name: "Luis Andrade",
      phone: "5500000022",
      partner: true,
      notes: "Socio capitalista",
    },
    {
      id: "contacto-ana",
      name: "Ana Prieto",
      phone: "5500000023",
      notes: "Contacto sin papel: para probar «¿Ya está en el Directorio?»",
    },
  ]);

  // --- compras por pieza (hace 60 a 40 días), recibidas casi todas
  console.log("· compras por pieza");
  const suppliers = ["mayorista-centro", "importadora-norte", "distribuidora-hogar"];
  const chunks: SeedProduct[][] = [];
  for (let index = 0; index < quantityProducts.length; index += 30) {
    chunks.push(quantityProducts.slice(index, index + 30));
  }
  // Cada producto queda con su proveedor (el reporte de merma agrupa por proveedor).
  const supplierBatch = db.batch();
  for (const [orderIndex, chunk] of chunks.entries()) {
    for (const product of chunk) {
      supplierBatch.update(root.collection("products").doc(product.id), {
        supplierId: suppliers[orderIndex % suppliers.length] ?? null,
      });
    }
  }
  for (const product of STEREN_BOX) {
    supplierBatch.update(root.collection("products").doc(product.id), {
      supplierId: "steren-mayoreo",
    });
  }
  await supplierBatch.commit();
  for (const [orderIndex, chunk] of chunks.entries()) {
    const daysAgo = 60 - orderIndex * 4;
    const lines = chunk.map((product) => {
      const qty = 6 + Math.floor(rand() * 40);
      const unitCostCents =
        Math.round(((product.publicPriceCents ?? 0) * (0.4 + rand() * 0.15)) / 100) * 100;
      return { kind: "item" as const, productId: product.id, qty, unitCostCents };
    });
    const total = lines.reduce((sum, line) => sum + line.qty * line.unitCostCents, 0);
    await on(daysAgo, 10, async () => {
      const order = await purchase(ctx, {
        supplierId: suppliers[orderIndex % suppliers.length] ?? null,
        daysAgo,
        totalPaidCents: total,
        notes: `Surtido general ${orderIndex + 1}`,
        lines,
      });
      // La última orden queda a medias: unas líneas sin recibir, para la estación de recepción.
      const last = orderIndex === chunks.length - 1;
      for (const [lineIndex, line] of lines.entries()) {
        if (last && lineIndex % 3 === 0) continue;
        const qty = last && lineIndex % 3 === 1 ? Math.ceil(line.qty / 2) : line.qty;
        // Una de cada siete líneas trae algo con detalle.
        const detail = lineIndex % 7 === 3 ? Math.min(3, qty - 1) : 0;
        await receive(ctx, {
          orderId: order.orderId,
          lineId: order.lineIds[lineIndex]!,
          qty: qty - detail,
        });
        stock.add("main", line.productId, "good", qty - detail);
        if (detail > 0) {
          await receive(ctx, {
            orderId: order.orderId,
            lineId: order.lineIds[lineIndex]!,
            qty: detail,
            condition: "detail",
          });
          stock.add("main", line.productId, "detail", detail);
        }
      }
      // Las completas se cierran, como lo haría la bodega; la última queda abierta.
      if (!last) await closePurchaseOrder(db, { workspaceId: SHOWCASE.id, orderId: order.orderId });
    });
  }

  // --- equipos con serie
  console.log("· equipos con serie");
  const units: Record<string, string[]> = {};
  await on(45, 12, async () => {
    const lines = SERIALIZED.map((product) => ({
      kind: "item" as const,
      productId: product.id,
      qty: 4,
      unitCostCents: Math.round(((product.publicPriceCents ?? 0) * 0.72) / 100) * 100,
    }));
    const order = await purchase(ctx, {
      supplierId: "importadora-norte",
      daysAgo: 45,
      totalPaidCents: lines.reduce((sum, line) => sum + line.qty * line.unitCostCents, 0),
      notes: "Equipos con serie",
      lines,
    });
    for (const [lineIndex, product] of SERIALIZED.entries()) {
      units[product.id] = [];
      for (let piece = 1; piece <= 4; piece += 1) {
        const unitId = await receive(ctx, {
          orderId: order.orderId,
          lineId: order.lineIds[lineIndex]!,
          serial: `${product.id.toUpperCase()}-${String(piece).padStart(3, "0")}`,
        });
        if (unitId) units[product.id]!.push(unitId);
      }
    }
    await closePurchaseOrder(db, { workspaceId: SHOWCASE.id, orderId: order.orderId });
  });

  // --- lote surtido con merma, detalle y para piezas
  console.log("· lote surtido con merma, detalle y para piezas");
  await on(38, 11, async () => {
    const box = await purchase(ctx, {
      supplierId: "saldos-lotes",
      daysAgo: 38,
      totalPaidCents: peso(9_500),
      notes: "Lote surtido de accesorios",
      lines: [
        { kind: "bundle", label: "Lote surtido de accesorios", bundleTotalCents: peso(9_500) },
      ],
    });
    const lineId = box.lineIds[0]!;
    const pieces: Array<[string, SeedCondition, number]> = [
      // Fase 26: lo que viene sellado en el lote entra como Nuevo.
      ["audifonos-inalambricos-negro", "new", 5],
      ["audifonos-inalambricos-negro", "good", 12],
      ["audifonos-inalambricos-negro", "detail", 4],
      ["audifonos-inalambricos-negro", "parts", 2],
      ["bocina-portatil-azul", "good", 6],
      ["bocina-portatil-azul", "repairable", 2],
      ["cable-usb-c-1-m", "good", 25],
      ["cable-usb-c-1-m", "detail", 6],
      ["cable-usb-c-1-m", "parts", 5],
      ["cable-usb-c-1-m", "scrap", 3],
      ["funda-galaxy-a15-transparente", "new", 10],
      ["funda-galaxy-a15-transparente", "good", 15],
    ];
    for (const [productId, condition, qty] of pieces) {
      await receive(ctx, { orderId: box.orderId, lineId, productId, qty, condition });
      stock.add("main", productId, condition, qty);
    }
    // Prorratea el lote (la merma queda en $0) y cierra la orden.
    await closeBundle(db, {
      workspaceId: SHOWCASE.id,
      orderId: box.orderId,
      lineId,
      actorUid: ctx.actorUid,
      actorName: ctx.actorName,
    });
    await closePurchaseOrder(db, { workspaceId: SHOWCASE.id, orderId: box.orderId });
  });
  // --- lotes surtidos de Steren (Ajustes 10): una caja con productos todos distintos, como le
  // llegan a Charly. Una ya cerrada (contada, clasificada, prorrateada) y otra recibiéndose.
  console.log("· lotes surtidos de Steren");
  await on(25, 10, async () => {
    const box = await purchase(ctx, {
      supplierId: "steren-mayoreo",
      daysAgo: 25,
      totalPaidCents: peso(3_200),
      notes: "Caja surtida de Steren: un poco de todo, ninguna pieza repetida de tipo.",
      lines: [{ kind: "bundle", label: "Caja surtida Steren #1", bundleTotalCents: peso(3_200) }],
    });
    const lineId = box.lineIds[0]!;
    const pieces: Array<[number, SeedCondition, number]> = [
      [0, "good", 2],
      [1, "good", 1],
      [1, "detail", 1],
      [2, "good", 2],
      [3, "good", 1],
      [4, "good", 2],
      [4, "scrap", 1],
      [5, "good", 1],
      [6, "good", 3],
      [7, "parts", 1],
      [8, "good", 1],
      [9, "good", 2],
    ];
    for (const [index, condition, qty] of pieces) {
      const productId = STEREN_BOX[index]!.id;
      await receive(ctx, { orderId: box.orderId, lineId, productId, qty, condition });
      stock.add("main", productId, condition, qty);
    }
    await closeBundle(db, {
      workspaceId: SHOWCASE.id,
      orderId: box.orderId,
      lineId,
      actorUid: ctx.actorUid,
      actorName: ctx.actorName,
    });
    await closePurchaseOrder(db, { workspaceId: SHOWCASE.id, orderId: box.orderId });
  });
  // La segunda caja llegó antier: Toño contó todo y va clasificando; sin prorratear ni cerrar.
  const helperCtx: SeedContext = {
    ...ctx,
    actorUid: "seed-presentacion-ayudante",
    actorName: "Toño (ayudante de bodega)",
  };
  await on(2, 11, async () => {
    const box = await purchase(ctx, {
      supplierId: "steren-mayoreo",
      daysAgo: 2,
      totalPaidCents: peso(2_900),
      notes: "Caja surtida de Steren: se está contando y probando.",
      lines: [{ kind: "bundle", label: "Caja surtida Steren #2", bundleTotalCents: peso(2_900) }],
    });
    const lineId = box.lineIds[0]!;
    // Contado entre dos, a la vez (Ajustes 10): queda "por revisar" (todavía no está en el
    // inventario) y cada producto dice quién lo contó.
    const counted: Array<[number, number, SeedContext]> = [
      [10, 2, helperCtx],
      [11, 1, ctx],
      [12, 2, helperCtx],
      [12, 1, ctx],
      [13, 2, helperCtx],
      [14, 1, ctx],
      [15, 2, helperCtx],
      [0, 1, ctx],
    ];
    for (const [index, delta, who] of counted) {
      await setPendingCount(db, {
        workspaceId: SHOWCASE.id,
        orderId: box.orderId,
        lineId,
        productId: STEREN_BOX[index]!.id,
        delta,
        actorUid: who.actorUid,
        actorName: who.actorName,
      });
    }
    // Ya probado y clasificado: entra al inventario aunque la orden siga abierta.
    setServerClock(dayAt(1, 16));
    const classified: Array<[number, Array<{ condition: SeedCondition; qty: number }>]> = [
      [
        12,
        [
          { condition: "good", qty: 2 },
          { condition: "detail", qty: 1 },
        ],
      ],
      [13, [{ condition: "good", qty: 2 }]],
      [
        15,
        [
          { condition: "good", qty: 1 },
          { condition: "scrap", qty: 1 },
        ],
      ],
    ];
    for (const [index, groups] of classified) {
      const productId = STEREN_BOX[index]!.id;
      await classifyPending(db, {
        workspaceId: SHOWCASE.id,
        orderId: box.orderId,
        lineId,
        productId,
        groups,
        units: [],
        actorUid: helperCtx.actorUid,
        actorName: helperCtx.actorName,
      });
      for (const group of groups) stock.add("main", productId, group.condition, group.qty);
    }
  });

  // Una orden sin recibir nada todavía.
  await on(1, 9, () =>
    purchase(ctx, {
      supplierId: "mayorista-centro",
      daysAgo: 1,
      totalPaidCents: peso(4_800),
      notes: "Llega el viernes",
      lines: [
        { kind: "item", productId: "cargador-20-w-blanco", qty: 20, unitCostCents: peso(140) },
        { kind: "item", productId: "cable-hdmi-2-m", qty: 20, unitCostCents: peso(100) },
      ],
    }),
  );

  // --- reparación: una laptop va con el técnico y regresa; un celular sigue allá
  console.log("· reparación");
  await on(30, 16, async () => {
    const laptop = units["laptop-hp15"]?.[3];
    if (!laptop) return;
    const { repairId } = await sendToRepair(db, {
      workspaceId: SHOWCASE.id,
      supplierId: "tecnico-paco",
      target: { kind: "unit", unitId: laptop },
      dueAt: dayAt(25, 12),
      notes: "No enciende; revisar la tarjeta de carga.",
      actorUid: ctx.actorUid,
      actorName: ctx.actorName,
    });
    setServerClock(dayAt(24, 13));
    await returnFromRepair(db, {
      workspaceId: SHOWCASE.id,
      repairId,
      outcome: "back",
      resultCondition: "detail",
      costCents: null,
      notes: "Se cambió el puerto de carga; queda un rayón en la tapa.",
      actorUid: ctx.actorUid,
      actorName: ctx.actorName,
    });
    await setRepairCost(db, { workspaceId: SHOWCASE.id, repairId, costCents: peso(650) });
  });
  await on(6, 12, async () => {
    const phone = units["redmi-note13"]?.[3];
    if (!phone) return;
    await sendToRepair(db, {
      workspaceId: SHOWCASE.id,
      supplierId: "tecnico-paco",
      target: { kind: "unit", unitId: phone },
      dueAt: dayAt(-3, 12),
      notes: "Pantalla con manchas.",
      actorUid: ctx.actorUid,
      actorName: ctx.actorName,
    });
  });

  // --- asignaciones a los puntos
  console.log("· asignaciones a los puntos");
  const branchPrice = (productId: string, factor: number) =>
    Math.round(((byId.get(productId)?.directPriceCents ?? 0) * factor) / 100) * 100;
  const assignLines = (
    branchId: string,
    productIds: string[],
    factor: number,
    condition: SeedCondition = "good",
  ) =>
    productIds.flatMap((productId) => {
      const qty = stock.take("main", productId, condition, 4 + Math.floor(rand() * 6));
      if (qty === 0) return [];
      stock.add(branchId, productId, condition, qty);
      return [{ productId, qty, branchPriceCents: branchPrice(productId, factor), condition }];
    });
  // La última orden se recibió a medias (sin las líneas múltiplo de tres): fuera de la lista.
  const plazaProducts = quantityProducts
    .filter((_, index) => index % 3 === 0 && index < 120)
    .map((p) => p.id);
  const mercadoProducts = quantityProducts.filter((_, index) => index % 4 === 1).map((p) => p.id);

  await on(34, 10, () =>
    assign(ctx, {
      branchId: "plaza",
      paymentMode: "credit",
      receiveAtBranch: true,
      lines: [
        ...assignLines("plaza", plazaProducts.slice(0, 40), 0.85),
        ...assignLines("plaza", ["cable-usb-c-1-m", "audifonos-inalambricos-negro"], 0.6, "detail"),
        ...assignLines("plaza", ["cable-usb-c-1-m"], 0.25, "parts"),
        {
          productId: "galaxy-a15",
          qty: 2,
          branchPriceCents: peso(3_650),
          unitIds: units["galaxy-a15"]!.slice(0, 2),
        },
      ],
    }),
  );
  await on(33, 11, () =>
    assign(ctx, {
      branchId: "mercado",
      paymentMode: "consignment",
      receiveAtBranch: true,
      lines: assignLines("mercado", mercadoProducts.slice(0, 35), 0.9),
    }),
  );
  await on(12, 10, () =>
    assign(ctx, {
      branchId: "plaza",
      paymentMode: "credit",
      receiveAtBranch: true,
      // Resurtido de lo que más se vende.
      lines: assignLines("plaza", plazaProducts.slice(0, 20), 0.85),
    }),
  );
  // Puntos nuevos (Ajustes 10): Norte debe desde hace casi dos meses (sale en 31–60 días de
  // "Quién me debe") y Centro, el de Lalo, tiene su primera asignación; los demás no deben nada.
  const otherProducts = quantityProducts
    .filter((_, index) => index < 90 && index % 3 !== 0 && index % 4 !== 1)
    .map((p) => p.id);
  await on(50, 10, () =>
    assign(ctx, {
      branchId: "norte",
      paymentMode: "credit",
      receiveAtBranch: true,
      lines: assignLines("norte", otherProducts.slice(0, 12), 0.85),
    }),
  );
  await on(3, 10, () =>
    assign(ctx, {
      branchId: "centro",
      paymentMode: "credit",
      receiveAtBranch: true,
      lines: assignLines("centro", otherProducts.slice(12, 22), 0.85),
    }),
  );
  // Una en camino: Plaza la tiene "por recibir".
  await on(0, 9, () =>
    assign(ctx, {
      branchId: "plaza",
      paymentMode: "credit",
      receiveAtBranch: false,
      lines: assignLines("plaza", plazaProducts.slice(5, 15), 0.85).map((line) => {
        // Sigue en la principal hasta que la reciban (la siembra sólo lleva la cuenta de lo vendible).
        stock.take("plaza", line.productId, line.condition, line.qty);
        return line;
      }),
    }),
  );

  // --- precios del punto Plaza (incluye precio por condición)
  console.log("· precios del punto Plaza");
  for (const productId of plazaProducts.slice(0, 25)) {
    const publicCents = byId.get(productId)?.publicPriceCents ?? 0;
    await root
      .collection("locationPrices")
      .doc(`plaza__${productId}`)
      .set({
        locationId: "plaza",
        productId,
        priceCents: Math.round((publicCents * 0.95) / 100) * 100,
        updatedAt: Date.now(),
        updatedBy: branchCtx.actorUid,
        updatedByName: branchCtx.actorName,
      });
  }
  for (const [productId, condition, pesos] of [
    ["cable-usb-c-1-m", "detail", 80],
    ["cable-usb-c-1-m", "parts", 25],
    ["audifonos-inalambricos-negro", "detail", 320],
  ] as const) {
    await root
      .collection("locationPrices")
      .doc(`plaza__${productId}__${condition}`)
      .set({
        locationId: "plaza",
        productId,
        condition,
        priceCents: peso(pesos),
        updatedAt: Date.now(),
        updatedBy: branchCtx.actorUid,
        updatedByName: branchCtx.actorName,
      });
  }

  // --- ventas repartidas en los últimos 30 días
  console.log("· ventas repartidas en los últimos 30 días");
  const methods = ["cash", "cash", "cash", "card", "transfer"] as const;
  const sellAt = async (locationId: string, daysAgo: number, hour: number) => {
    const pool =
      locationId === "main"
        ? quantityProducts.map((product) => product.id)
        : locationId === "plaza"
          ? plazaProducts
          : mercadoProducts;
    const lines: Array<{
      productId: string;
      qty: number;
      unitPriceCents: number;
      condition: SeedCondition;
    }> = [];
    const count = 1 + Math.floor(rand() * 4);
    for (let index = 0; index < count; index += 1) {
      const productId = pick(pool);
      if (lines.some((line) => line.productId === productId)) continue;
      const qty = stock.take(locationId, productId, "good", 1 + Math.floor(rand() * 3));
      if (qty === 0) continue;
      const product = byId.get(productId);
      const base =
        locationId === "main"
          ? (product?.directPriceCents ?? product?.publicPriceCents ?? 0)
          : (product?.publicPriceCents ?? 0);
      lines.push({ productId, qty, unitPriceCents: base, condition: "good" });
    }
    if (lines.length === 0) return;
    const local = customers.filter((customer) => customer.locationId === locationId);
    const total = lines.reduce((sum, line) => sum + line.qty * line.unitPriceCents, 0);
    // Una de cada ocho queda a crédito con abono parcial (cuenta por cobrar del cliente).
    const onCredit = local.length > 0 && rand() < 0.125;
    const method = pick([...methods]);
    // Fase 17: los cobros con tarjeta o transferencia llevan el folio de la terminal o del banco.
    const reference =
      method === "card"
        ? `MP-${String(100_000 + Math.floor(rand() * 900_000))}`
        : method === "transfer"
          ? `SPEI ${String(1_000_000 + Math.floor(rand() * 9_000_000))}`
          : null;
    await on(daysAgo, hour, () =>
      sell(locationId === "plaza" ? branchCtx : ctx, {
        locationId,
        lines,
        method,
        reference,
        customerId: onCredit || rand() < 0.4 ? (pick(local)?.id ?? null) : null,
        paidCents: onCredit ? Math.round(total / 2) : total,
      }),
    );
  };
  for (let daysAgo = 30; daysAgo >= 0; daysAgo -= 1) {
    const perDay = daysAgo % 7 === 0 ? 1 : 2 + Math.floor(rand() * 3);
    for (let index = 0; index < perDay; index += 1) {
      await sellAt("main", daysAgo, 10 + index * 2);
    }
    if (daysAgo <= 33) await sellAt("plaza", daysAgo, 12);
    if (daysAgo <= 32 && daysAgo % 2 === 0) await sellAt("mercado", daysAgo, 13);
  }
  // Ventas en el punto de piezas con detalle y para piezas, a su precio.
  for (const [productId, condition, pesos, daysAgo] of [
    ["cable-usb-c-1-m", "detail", 80, 9],
    ["cable-usb-c-1-m", "parts", 25, 7],
    ["audifonos-inalambricos-negro", "detail", 320, 4],
  ] as const) {
    const qty = stock.take("plaza", productId, condition, 2);
    if (qty === 0) continue;
    await on(daysAgo, 17, () =>
      sell(branchCtx, {
        locationId: "plaza",
        lines: [{ productId, qty, unitPriceCents: peso(pesos), condition }],
      }),
    );
  }
  // Equipos con serie vendidos en la principal.
  await on(20, 15, () =>
    sell(ctx, {
      locationId: "main",
      lines: [
        {
          productId: "laptop-hp15",
          qty: 1,
          unitPriceCents: peso(12_000),
          unitIds: [units["laptop-hp15"]![0]!],
        },
      ],
      method: "card",
      reference: "MP-482913",
      customerId: "cliente-02",
    }),
  );
  await on(8, 16, () =>
    sell(ctx, {
      locationId: "main",
      lines: [
        {
          productId: "galaxy-a15",
          qty: 1,
          unitPriceCents: peso(4_100),
          unitIds: [units["galaxy-a15"]![2]!],
        },
        {
          productId: "tablet-tab-a9",
          qty: 1,
          unitPriceCents: peso(3_800),
          unitIds: [units["tablet-tab-a9"]![0]!],
        },
      ],
      method: "transfer",
      reference: "SPEI 7712093",
      customerId: "cliente-05",
    }),
  );

  // --- abonos de los puntos
  console.log("· abonos de los puntos");
  await on(20, 18, () => pay(ctx, "plaza", peso(3_000)));
  await on(10, 18, () => pay(ctx, "plaza", peso(2_500)));
  await on(5, 18, () => pay(ctx, "mercado", peso(1_200)));
  await on(15, 18, () => pay(ctx, "norte", peso(800)));

  // --- merma (Ajustes 10): bajas con su motivo y piezas que se echaron a perder en la bodega.
  // Junto con lo que llegó como merma en los lotes, alimenta el reporte de Merma por proveedor.
  console.log("· merma");
  const writeOff = async (
    daysAgo: number,
    locationId: string,
    productId: string,
    condition: SeedCondition,
    wanted: number,
    reason: string,
  ) => {
    const qty = stock.take(locationId, productId, condition, wanted);
    if (qty === 0) return;
    await on(daysAgo, 17, () =>
      writeOffPieces(db, {
        workspaceId: SHOWCASE.id,
        target: { kind: "quantity", productId, condition, locationId, qty },
        reason,
        actorUid: locationId === "plaza" ? branchCtx.actorUid : ctx.actorUid,
        actorName: locationId === "plaza" ? branchCtx.actorName : ctx.actorName,
      }),
    );
  };
  const spoil = async (
    daysAgo: number,
    productId: string,
    wanted: number,
    reason: string,
  ): Promise<number> => {
    const qty = stock.take("main", productId, "good", wanted);
    if (qty === 0) return 0;
    await on(daysAgo, 12, () =>
      reclassifyPieces(db, {
        workspaceId: SHOWCASE.id,
        target: { kind: "quantity", productId, condition: "good", locationId: "main", qty },
        toCondition: "scrap",
        reason,
        actorUid: ctx.actorUid,
        actorName: ctx.actorName,
      }),
    );
    stock.add("main", productId, "scrap", qty);
    return qty;
  };
  await writeOff(
    18,
    "main",
    "taza-de-ceramica-350-ml-blanco",
    "good",
    2,
    "Se rompieron al acomodar el anaquel",
  );
  await writeOff(
    12,
    "main",
    "juego-de-vasos-6-piezas-gris",
    "good",
    1,
    "Llegó estrellado y el proveedor no lo cambió",
  );
  // Una gotera: unas lámparas pasan a merma y, días después, las que no sirven ni para piezas se dan de baja.
  const wet = await spoil(9, "lampara-led-de-escritorio-blanco", 3, "Se mojaron con la gotera");
  if (wet > 1) {
    await writeOff(
      7,
      "main",
      "lampara-led-de-escritorio-blanco",
      "scrap",
      wet - 1,
      "No sirven ni para piezas",
    );
  }
  await spoil(4, "foco-led-9-w-luz-calida", 4, "Se fundieron al probarlos");
  await writeOff(6, "plaza", "cable-usb-c-1-m", "parts", 1, "Se perdió en el punto");
  await writeOff(3, "main", "steren-bocina-regadera", "parts", 1, "Se desarmó para sacar piezas");

  // --- cotizaciones: borrador, emitida con anticipo, aprobada y rechazada
  console.log("· cotizaciones");
  const quote = async (
    daysAgo: number,
    customerId: string,
    productIds: string[],
    extra?: { description: string; pesos: number },
  ) =>
    on(daysAgo, 11, () =>
      saveQuotation(db, {
        workspaceId: SHOWCASE.id,
        quotationId: null,
        actorUid: ctx.actorUid,
        actorName: ctx.actorName,
        quotation: quotationInputSchema.parse({
          locationId: "main",
          customerId,
          lines: [
            ...productIds.map((productId) => ({
              kind: "product",
              productId,
              condition: "good",
              qty: 2 + Math.floor(rand() * 4),
              unitPriceCents: byId.get(productId)?.directPriceCents ?? 0,
            })),
            ...(extra
              ? [
                  {
                    kind: "free",
                    description: extra.description,
                    qty: 1,
                    unitPriceCents: peso(extra.pesos),
                  },
                ]
              : []),
          ],
          discountPct: 0,
          discountReason: null,
          validDays: 15,
          terms: conditions
            .filter((condition) => condition.defaultOn)
            .map((c) => `${c.title}: ${c.body}`)
            .join("\n"),
          notes: null,
        }),
      }),
    );
  const scope = (quotationId: string) => ({
    workspaceId: SHOWCASE.id,
    quotationId,
    actorUid: ctx.actorUid,
    actorName: ctx.actorName,
  });
  await quote(2, "cliente-03", ["taza-de-ceramica-350-ml-blanco", "juego-de-vasos-6-piezas-gris"]);
  const sent = await quote(
    9,
    "cliente-04",
    ["lampara-led-de-escritorio-blanco", "extension-electrica-6-contactos-gris"],
    {
      description: "Envío a domicilio",
      pesos: 150,
    },
  );
  await on(9, 12, () => issueQuotation(db, scope(sent.quotationId)));
  await on(8, 12, () =>
    addQuotationPayment(db, {
      ...scope(sent.quotationId),
      amountCents: peso(500),
      method: "transfer",
      reference: "SPEI 5530178",
    }),
  );
  const approved = await quote(15, "cliente-06", [
    "cuaderno-profesional-100-hojas-raya",
    "paquete-de-plumas-10-raya",
  ]);
  await on(15, 12, () => issueQuotation(db, scope(approved.quotationId)));
  await on(13, 12, () => approveQuotation(db, { ...scope(approved.quotationId), units: {} }));
  const rejected = await quote(20, "cliente-07", ["carrito-a-control-remoto-grande"]);
  await on(20, 12, () => issueQuotation(db, scope(rejected.quotationId)));
  await on(16, 12, () =>
    rejectQuotation(db, { ...scope(rejected.quotationId), reason: "Lo consiguió más barato" }),
  );

  // --- solicitudes de los puntos (las escribe el punto; no hay función de servidor)
  console.log("· solicitudes de los puntos");
  const requests = [
    {
      id: "solicitud-plaza-1",
      branchId: "plaza",
      branchName: "Punto Plaza",
      type: "restock",
      lines: [
        {
          productId: "cable-usb-c-1-m",
          productName: "Cable USB-C 1 m",
          condition: "good",
          qty: 15,
        },
        {
          productId: "mica-iphone-15-cristal",
          productName: "Mica iPhone 15 cristal",
          condition: "good",
          qty: 10,
        },
      ],
      text: "Se están acabando; el sábado hay mucha gente.",
      status: "open",
      daysAgo: 1,
    },
    {
      id: "solicitud-plaza-2",
      branchId: "plaza",
      branchName: "Punto Plaza",
      type: "ask",
      lines: [],
      text: "¿Nos llegan fundas para el Galaxy A35?",
      status: "answered",
      answer: "La próxima semana; te las asigno en cuanto lleguen.",
      daysAgo: 4,
    },
    {
      id: "solicitud-mercado-1",
      branchId: "mercado",
      branchName: "Punto Mercado",
      type: "restock",
      lines: [
        {
          productId: "bocina-portatil-azul",
          productName: "Bocina portátil azul",
          condition: "good",
          qty: 4,
        },
      ],
      text: null,
      status: "open",
      daysAgo: 0,
    },
  ];
  for (const request of requests) {
    const at = dayAt(request.daysAgo, 10);
    await root
      .collection("branchRequests")
      .doc(request.id)
      .set({
        branchId: request.branchId,
        branchName: request.branchName,
        type: request.type,
        lines: request.lines,
        text: request.text,
        status: request.status,
        answer: request.answer ?? null,
        answeredByName: request.answer ? ctx.actorName : null,
        answeredAt: request.answer ? new Date(at + 2 * HOUR) : null,
        transferId: null,
        createdBy: request.branchId === "plaza" ? branchCtx.actorUid : "seed-presentacion",
        createdByName: request.branchId === "plaza" ? branchCtx.actorName : "Raúl (Mercado)",
        createdAt: new Date(at),
        updatedAt: new Date(at + (request.answer ? 2 * HOUR : 0)),
      });
  }

  // --- tiendas y pedidos
  console.log("· tiendas y pedidos");
  // Fase 17: lo que se vende desde un ticket tiene que estar en existencia en esa ubicación.
  const inStock = (location: string, candidates: string[], qty: number) =>
    [...candidates, ...quantityProducts.map((p) => p.id)].find(
      (id) => stock.get(location, id, "good") >= qty && byId.get(id)?.publicPriceCents,
    ) ?? candidates[0]!;
  const mainItem = inStock("main", ["cargador-20-w-negro"], 3);
  const plazaItem = inStock("plaza", plazaProducts.slice(1), 1);
  const plazaPaidItem = inStock(
    "plaza",
    plazaProducts.filter((id) => id !== plazaItem),
    1,
  );
  const mercadoItem = inStock("mercado", mercadoProducts, 1);
  await openStore(ctx, { locationId: "main", title: "Bodega Muestra", whatsapp: "5500000100" });
  await openStore(ctx, { locationId: "plaza", title: "Punto Plaza", branchSlug: "plaza" });
  await openStore(ctx, { locationId: "mercado", title: "Punto Mercado", branchSlug: "mercado" });
  await writeTickets(ctx, [
    {
      id: "t1presenta",
      locationId: "main",
      status: "new",
      customerName: "Carla Méndez",
      customerPhone: "5500000031",
      note: "Paso por ellos el sábado",
      hoursAgo: 2,
      lines: [
        {
          productId: "audifonos-inalambricos-negro",
          name: "Audífonos inalámbricos negro",
          qty: 1,
          priceCents: byId.get("audifonos-inalambricos-negro")?.publicPriceCents ?? null,
        },
        {
          productId: "cable-usb-c-1-m",
          name: "Cable USB-C 1 m",
          qty: 2,
          priceCents: byId.get("cable-usb-c-1-m")?.publicPriceCents ?? null,
        },
      ],
    },
    {
      id: "t2presenta",
      locationId: "main",
      status: "in_progress",
      customerName: "Pedro Salas",
      customerPhone: "5500000032",
      hoursAgo: 20,
      lines: [
        {
          productId: mainItem,
          name: byId.get(mainItem)?.name ?? "Producto",
          qty: 3,
          priceCents: byId.get(mainItem)?.publicPriceCents ?? null,
        },
      ],
    },
    {
      id: "t3presenta",
      locationId: "plaza",
      status: "ready",
      customerName: "Lucía Ortega",
      customerPhone: "5500000033",
      hoursAgo: 30,
      lines: [
        {
          productId: plazaItem,
          name: byId.get(plazaItem)?.name ?? "Producto",
          qty: 1,
          priceCents: byId.get(plazaItem)?.publicPriceCents ?? null,
        },
      ],
    },
  ]);
  // --- Fase 17: un ticket por cada caso de "Cómo pagar"
  console.log("· datos de pago en tickets");
  const ticketLine = (productId: string, qty: number) => ({
    productId,
    name: byId.get(productId)?.name ?? "Producto",
    qty,
    priceCents: byId.get(productId)?.publicPriceCents ?? peso(250),
  });
  await writeTickets(ctx, [
    {
      id: "t4presenta",
      locationId: "main",
      status: "in_progress",
      customerName: "Rosa Villa",
      customerPhone: "5500000034",
      note: "¿Me hacen precio por las dos?",
      hoursAgo: 26,
      lines: [ticketLine("lampara-led-de-escritorio-blanco", 2)],
    },
    {
      id: "t5presenta",
      locationId: "plaza",
      status: "ready",
      customerName: "Jorge Ríos",
      customerPhone: "5500000035",
      hoursAgo: 8,
      lines: [ticketLine(plazaPaidItem, 1)],
    },
    {
      id: "t6presenta",
      locationId: "mercado",
      status: "in_progress",
      customerName: "Elena Cruz",
      customerPhone: "5500000036",
      hoursAgo: 5,
      lines: [ticketLine(mercadoItem, 1)],
    },
  ]);
  // Venta de un ticket con lo que haya en existencia (al precio de la tienda).
  const sellTicket = async (input: {
    ticketId: string;
    locationId: string;
    productId: string;
    qty: number;
    paidShare: number;
    method: "cash" | "card" | "transfer";
    reference: string | null;
  }) => {
    const qty = stock.take(input.locationId, input.productId, "good", input.qty);
    if (qty === 0) {
      console.log(`  (sin existencia para ${input.ticketId}: queda sin venta)`);
      return;
    }
    const price = byId.get(input.productId)?.publicPriceCents ?? peso(250);
    await sell(input.locationId === "plaza" ? branchCtx : ctx, {
      locationId: input.locationId,
      lines: [{ productId: input.productId, qty, unitPriceCents: price }],
      paidCents: Math.round(qty * price * input.paidShare),
      method: input.method,
      reference: input.reference,
      ticketId: input.ticketId,
    });
  };
  // Principal · venta con anticipo: "Cómo pagar" con el saldo (Pedro Salas).
  await sellTicket({
    ticketId: "t2presenta",
    locationId: "main",
    productId: mainItem,
    qty: 3,
    paidShare: 1 / 3,
    method: "transfer",
    reference: "SPEI 9902114",
  });
  // Principal · cotización emitida con anticipo: "Cómo pagar" con el saldo (Rosa Villa).
  const ticketQuote = await saveQuotation(db, {
    workspaceId: SHOWCASE.id,
    quotationId: null,
    actorUid: ctx.actorUid,
    actorName: ctx.actorName,
    quotation: quotationInputSchema.parse({
      locationId: "main",
      customerId: "cliente-03",
      lines: [
        {
          kind: "product",
          productId: "lampara-led-de-escritorio-blanco",
          condition: "good",
          qty: 2,
          unitPriceCents: byId.get("lampara-led-de-escritorio-blanco")?.directPriceCents ?? 0,
        },
      ],
      discountPct: 10,
      discountReason: "Precio por las dos",
      validDays: 15,
      terms: null,
      notes: null,
      ticketId: "t4presenta",
    }),
  });
  await issueQuotation(db, scope(ticketQuote.quotationId));
  const quoteTotal = Number(
    (await root.collection("quotations").doc(ticketQuote.quotationId).get()).data()?.totalCents ??
      0,
  );
  await addQuotationPayment(db, {
    ...scope(ticketQuote.quotationId),
    amountCents: Math.max(1, Math.round(quoteTotal * 0.3)),
    method: "transfer",
    reference: "SPEI 6610245",
  });
  // Plaza · venta sin pago: "Cómo pagar" con CLABE y tarjeta (Lucía Ortega).
  await sellTicket({
    ticketId: "t3presenta",
    locationId: "plaza",
    productId: plazaItem,
    qty: 1,
    paidShare: 0,
    method: "cash",
    reference: null,
  });
  // Plaza · venta pagada con tarjeta: el seguimiento dice "Pagado" (Jorge Ríos).
  await sellTicket({
    ticketId: "t5presenta",
    locationId: "plaza",
    productId: plazaPaidItem,
    qty: 1,
    paidShare: 1,
    method: "card",
    reference: "MP-730415",
  });
  // Mercado · venta con saldo pero datos apagados: el seguimiento no muestra cómo pagar.
  await sellTicket({
    ticketId: "t6presenta",
    locationId: "mercado",
    productId: mercadoItem,
    qty: 1,
    paidShare: 0,
    method: "cash",
    reference: null,
  });

  await seedOnlinePayments({ ctx, branchCtx, root, stock, byId, plazaProducts, ticketLine });

  return { workspace: SHOWCASE, products: catalog.length };
}

// ------------------------------------------------------------------------------ Fase 18

/** El enlace simulado sólo abre corriendo la app en local (`npm run dev`). */
const LOCAL_APP_URL = "http://localhost:3000";

/**
 * Fase 18 con el proveedor simulado (D-18.6), sin cuentas reales: la bodega queda en el piloto
 * (la bandera global la pone Elias en `/admin`), Punto Plaza conectado al simulador y un caso por
 * pantalla: enlace abierto, pagado en línea, reembolso parcial y pagado de más. Los pagos se
 * asientan con `applyPayment`, lo mismo que hace el webhook. La principal queda sin conectar
 * para probar ahí la conexión real con Mercado Pago.
 */
async function seedOnlinePayments(input: {
  ctx: SeedContext;
  branchCtx: SeedContext;
  root: DocumentReference;
  stock: Ledger;
  byId: Map<string, SeedProduct>;
  plazaProducts: string[];
  ticketLine: (
    productId: string,
    qty: number,
  ) => { productId: string; name: string; qty: number; priceCents: number };
}) {
  const { ctx, branchCtx, root, stock, byId } = input;
  const { db, workspaceId } = ctx;
  console.log("· cobro en línea (simulado)");
  await root.update({ featurePilots: ["enableOnlinePayments"] });
  const provider = getPaymentProvider("fake");
  if (!provider) {
    console.log("  (simulador no disponible con NODE_ENV=production: sin cobro en línea)");
    return;
  }
  await saveConnection(db, {
    provider: "fake",
    workspaceId,
    locationId: "plaza",
    tokens: {
      accessToken: "fake-access-plaza",
      refreshToken: "fake-refresh-plaza",
      expiresAt: Date.now() + 180 * DAY,
      externalUserId: FAKE_COLLECTOR_ID,
      externalLabel: "punto.plaza@example.com",
      liveMode: false,
    },
    connectedBy: branchCtx.actorUid,
    connectedByName: branchCtx.actorName,
  });

  // Lo que hay en Plaza para estas ventas (al precio de la tienda).
  const item = () => {
    const id =
      [...input.plazaProducts].find(
        (productId) =>
          stock.get("plaza", productId, "good") >= 1 && byId.get(productId)?.publicPriceCents,
      ) ?? null;
    if (id) stock.take("plaza", id, "good", 1);
    return id;
  };
  type SeedTicket = {
    id: string;
    customerName: string;
    customerPhone: string;
    status: "in_progress" | "ready";
    hoursAgo: number;
  };
  const saleFor = async (ticket: SeedTicket | null) => {
    const productId = item();
    if (!productId) {
      console.log("  (sin existencia en Plaza: un caso de cobro en línea se omite)");
      return null;
    }
    const ticketId = ticket?.id ?? null;
    if (ticket) {
      await writeTickets(ctx, [
        { ...ticket, locationId: "plaza", lines: [input.ticketLine(productId, 1)] },
      ]);
    }
    const { saleId } = await sell(branchCtx, {
      locationId: "plaza",
      lines: [{ productId, qty: 1, unitPriceCents: byId.get(productId)!.publicPriceCents! }],
      paidCents: 0,
      method: "cash",
      ...(ticketId ? { ticketId } : {}),
    });
    return saleId;
  };
  const link = async (saleId: string, ticketId: string | null) => {
    const target = await loadChargeTarget(db, workspaceId, { kind: "sale", id: saleId });
    if (!target) throw new Error(`La venta ${saleId} no existe`);
    return createCheckout(db, {
      workspaceId,
      target,
      amountCents: null,
      resolveProvider: getPaymentProvider,
      notificationUrl: (id, locationId) =>
        `${LOCAL_APP_URL}/api/payments/${id}/webhook?w=${workspaceId}&l=${locationId}`,
      backUrl: ticketId
        ? `${LOCAL_APP_URL}/${workspaceId}/pedido/${ticketId}`
        : `${LOCAL_APP_URL}/${workspaceId}`,
      title: `Venta ${target.folio} · ${SHOWCASE.name}`,
      actorName: branchCtx.actorName,
    });
  };
  // Lo que diría Mercado Pago al consultar el pago (ids legibles: es una siembra).
  const settle = (
    checkout: { intentId: string; amountCents: number },
    paymentId: string,
    extra: { amountCents?: number; refundedCents?: number } = {},
  ) =>
    applyPayment(db, {
      workspaceId,
      provider: "fake",
      payment: {
        externalPaymentId: paymentId,
        externalReference: externalReference(workspaceId, checkout.intentId),
        collectorId: FAKE_COLLECTOR_ID,
        amountCents: extra.amountCents ?? checkout.amountCents,
        refundedCents: extra.refundedCents ?? 0,
        status: "approved",
        method: "credit_card",
        approvedAt: Date.now(),
      },
    });

  // Sofía Luna · enlace abierto: "Enlace de pago" en el tablero y "Pagar $X en línea" en su
  // seguimiento (en local abre la caja simulada).
  const open = await saleFor({
    id: "t7presenta",
    customerName: "Sofía Luna",
    customerPhone: "5500000037",
    status: "in_progress",
    hoursAgo: 3,
  });
  if (open) await link(open, "t7presenta");

  // Mario Gil · pagado en línea: abono "En línea" con la referencia del pago y "Pagado".
  const paid = await saleFor({
    id: "t8presenta",
    customerName: "Mario Gil",
    customerPhone: "5500000038",
    status: "ready",
    hoursAgo: 6,
  });
  if (paid) await settle(await link(paid, "t8presenta"), "SIM-1000001");

  // Venta de mostrador · pagada en línea y reembolsada a la mitad: abono negativo y aviso.
  const refunded = await saleFor(null);
  if (refunded) {
    const checkout = await link(refunded, null);
    await settle(checkout, "SIM-1000002");
    await settle(checkout, "SIM-1000002", {
      refundedCents: Math.round(checkout.amountCents / 2),
    });
  }

  // Venta de mostrador · abonaron en efectivo y luego pagaron el enlace completo: aviso de
  // "pagaron de más" para reembolsar el excedente desde la cuenta.
  const overpaid = await saleFor(null);
  if (overpaid) {
    const checkout = await link(overpaid, null);
    await addSalePayment(db, {
      workspaceId,
      saleId: overpaid,
      amountCents: Math.round(checkout.amountCents / 2),
      method: "cash",
      reference: null,
      actorUid: branchCtx.actorUid,
      actorName: branchCtx.actorName,
    });
    await settle(checkout, "SIM-1000003");
  }

  await seedStoreOrders({ ctx, branchCtx, stock, settle });
}

/**
 * Fase 18.4 y 18.5 en Punto Plaza: entrega (recoger o envío, gratis desde $1,500) y cobro al pedir
 * con OXXO. Tres pedidos que entran por el mismo camino que la tienda (`prepareOrder` y
 * `createOrderCheckout`) y se asientan como lo haría el webhook:
 *
 * - Valeria Cruz · envío pagado al pedir: venta con su línea "Envío", abono en línea y "En camino"
 *   con la guía.
 * - Jorge Peña · OXXO pendiente: el ticket "Esperando pago (OXXO)" con su ficha.
 * - Ana Soto · recoger, el enlace abierto: su seguimiento dice "Confirmando tu pago".
 */
async function seedStoreOrders(input: {
  ctx: SeedContext;
  branchCtx: SeedContext;
  stock: Ledger;
  settle: (
    checkout: { intentId: string; amountCents: number },
    paymentId: string,
    extra?: { amountCents?: number },
  ) => Promise<unknown>;
}) {
  const { ctx, branchCtx, stock } = input;
  const { db, workspaceId } = ctx;
  await saveFulfillment(db, {
    workspaceId,
    fulfillment: fulfillmentInputSchema.parse({
      locationId: "plaza",
      pickup: { enabled: true, note: "Lunes a sábado de 10 a 7, en el local 14." },
      delivery: {
        enabled: true,
        coverageNote: "Zona metropolitana",
        costMode: "free_over",
        feeCents: 9_900,
        freeOverCents: 150_000,
        note: "Sale al día siguiente por paquetería.",
      },
    }),
    actorUid: branchCtx.actorUid,
    actorName: branchCtx.actorName,
  });
  await savePaymentSettings(db, {
    workspaceId,
    locationId: "plaza",
    collectAt: "on_order",
    acceptDelayed: true,
    actorName: branchCtx.actorName,
  });
  const provider = getPaymentProvider("fake")!;

  // Lo que la vitrina de Plaza ofrece con precio y existencia (lo mismo que ve el cliente).
  const listings = (
    await db
      .collection("publicListings")
      .where("workspaceId", "==", workspaceId)
      .where("locationId", "==", "plaza")
      .get()
  ).docs
    .map((doc) => doc.data())
    .filter(
      (row) =>
        row.published === true &&
        row.condition === "good" &&
        typeof row.priceCents === "number" &&
        row.priceCents >= 1_000 &&
        stock.get("plaza", String(row.productId), "good") >= 1,
    );
  const take = () => {
    const row = listings.shift();
    if (!row) return null;
    stock.take("plaza", String(row.productId), "good", 1);
    return { productId: String(row.productId), condition: "good" as const, qty: 1 };
  };

  const place = async (
    customer: { customerName: string; customerPhone: string },
    fulfillment: OrderRequest["fulfillment"],
  ) => {
    const line = take();
    if (!line) {
      console.log("  (sin vitrina en Plaza: un pedido de cobro al pedir se omite)");
      return null;
    }
    const request: OrderRequest = {
      workspaceId,
      locationId: "plaza",
      customer: {
        ...customer,
        customerEmail: null,
        note: null,
        whatsappOptIn: false,
        marketingOptIn: false,
      },
      lines: [line],
      fulfillment,
    };
    const prepared = await prepareOrder(db, request, { deliveryAllowed: true });
    const checkout = await createOrderCheckout(db, {
      request,
      prepared,
      provider,
      acceptDelayed: true,
      notificationUrl: (id, locationId) =>
        `${LOCAL_APP_URL}/api/payments/${id}/webhook?w=${workspaceId}&l=${locationId}`,
      backUrl: async (ticketId) => `${LOCAL_APP_URL}/${workspaceId}/pedido/${ticketId}`,
    });
    const ref = new URL(checkout.url).searchParams.get("ref") ?? "";
    return { ...checkout, intentId: parseExternalReference(ref)?.intentId ?? "" };
  };
  const status = (
    checkout: { intentId: string; amountCents: number },
    paymentId: string,
    value: "approved" | "pending",
  ) =>
    applyPayment(db, {
      workspaceId,
      provider: "fake",
      payment: {
        externalPaymentId: paymentId,
        externalReference: externalReference(workspaceId, checkout.intentId),
        collectorId: FAKE_COLLECTOR_ID,
        amountCents: checkout.amountCents,
        refundedCents: 0,
        status: value,
        method: value === "pending" ? "ticket" : "credit_card",
        approvedAt: value === "approved" ? Date.now() : null,
      },
    });

  const address = {
    recipient: "Valeria Cruz",
    phone: "5500000041",
    street: "Av. Reforma 222, int. 5",
    neighborhood: "Juárez",
    postalCode: "06600",
    city: "Cuauhtémoc",
    state: "Ciudad de México",
    references: "Edificio gris, timbre 5",
  };
  const shipped = await place(
    { customerName: "Valeria Cruz", customerPhone: "5500000041" },
    { method: "delivery", address },
  );
  if (shipped) {
    await status(shipped, "SIM-2000001", "approved");
    await db
      .collection("workspaces")
      .doc(workspaceId)
      .collection("tickets")
      .doc(shipped.ticketId)
      .update({
        status: "ready",
        shippingTracking: "Estafeta 8034 5521 9910",
        updatedAt: Date.now(),
        updatedByName: branchCtx.actorName,
      });
  }

  const oxxo = await place(
    { customerName: "Jorge Peña", customerPhone: "5500000042" },
    { method: "pickup" },
  );
  if (oxxo) await status(oxxo, "SIM-2000002", "pending");

  // Sin aviso todavía: el pedido aún no es ticket (el seguimiento dice "Confirmando tu pago").
  await place({ customerName: "Ana Soto", customerPhone: "5500000043" }, { method: "pickup" });
}
