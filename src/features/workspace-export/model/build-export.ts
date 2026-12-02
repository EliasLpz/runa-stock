import { PAYMENT_MODE_LABELS, BRANCH_STATUS_LABELS } from "@/entities/branch/model/schema";
import { REQUEST_STATUS_LABELS } from "@/entities/branch-request/model/schema";
import { REPAIR_STATUS_LABELS } from "@/entities/inventory/model/repair";
import {
  CONDITION_LABELS,
  MOVEMENT_TYPE_LABELS,
  REPAIR_LOCATION_PREFIX,
  SOLD_LOCATION_ID,
  TRANSIT_LOCATION_PREFIX,
  WRITTEN_OFF_LOCATION_ID,
} from "@/entities/inventory/model/schema";
import { LEDGER_ENTRY_LABELS } from "@/entities/ledger/model/schema";
import { LOCATION_ROLE_LABELS, MAIN_LOCATION_ID } from "@/entities/location/model/location";
import { PDF_CONDITION_CATEGORY_LABELS } from "@/entities/pdf-settings/model/categories";
import { PERSON_ROLE_LABELS, SUPPLIER_TYPE_LABELS } from "@/entities/person/model/schema";
import {
  LINE_KIND_LABELS,
  PURCHASE_ORDER_STATUS_LABELS,
} from "@/entities/purchase-order/model/schema";
import { COLLECT_AT_LABELS, PAYMENT_ACCOUNT_STATUS_LABELS } from "@/entities/payment/model/account";
import { PAYMENT_PROVIDER_LABELS } from "@/entities/payment/model/provider";
import { QUOTATION_STATUS_LABELS } from "@/entities/quotation/model/schema";
import {
  PAYMENT_METHOD_LABELS,
  SALE_ORIGIN_LABELS,
  SALE_STATUS_LABELS,
} from "@/entities/sale/model/schema";
import {
  FULFILLMENT_METHOD_LABELS,
  SHIPPING_COST_MODE_LABELS,
} from "@/entities/storefront/model/fulfillment";
import { PUBLISH_MODE_LABELS } from "@/entities/storefront/model/schema";
import { TICKET_STATUS_LABELS } from "@/entities/ticket/model/schema";
import { TRANSFER_STATUS_LABELS } from "@/entities/transfer/model/schema";

/**
 * Exportación de una bodega completa (Ajustes 9, pedido de Elias): lo que se le entrega a un
 * cliente que pide su información o que se va.
 *
 * **Se arma por lista blanca, no copiando documentos.** Cada sección elige a mano qué datos van y
 * con qué nombre en español; lo que no está aquí no sale. Así el archivo es legible para quien lo
 * recibe y no describe cómo está guardado por dentro: sin ids internos, sin uids, sin rutas de
 * colecciones y sin campos técnicos (cachés, marcas de versión, índices). Las referencias se
 * resuelven a nombres (el producto, el punto, el cliente) y el dinero va en pesos.
 *
 * Esconder la forma no es lo que protege los datos: eso lo hacen `firestore.rules` y el servidor.
 * Esto es para que el archivo sirva a su dueño y no sea un plano del sistema.
 */

export type Doc = { id: string; data: Record<string, unknown> };

/** Los documentos crudos de la bodega, por colección (los lee `server.ts`). */
export type RawWorkspace = {
  workspace: Record<string, unknown>;
  /** Perfil del dueño (`users/{wid}`): no tiene documento en `members`. */
  owner: Record<string, unknown>;
  branches: Doc[];
  members: Doc[];
  people: Doc[];
  customerLinks: Doc[];
  products: Doc[];
  productPricing: Doc[];
  productCosts: Doc[];
  locationPrices: Doc[];
  stock: Doc[];
  units: Doc[];
  purchaseOrders: Doc[];
  transfers: Doc[];
  sales: Doc[];
  quotations: Doc[];
  tickets: Doc[];
  branchRequests: Doc[];
  branchLedger: Doc[];
  branchBalances: Doc[];
  repairs: Doc[];
  stockMovements: Doc[];
  pdfSettings: Doc[];
  pdfConditions: Doc[];
  /** Cuenta de cobro en línea de cada ubicación (Fase 18). Los tokens viven en `paymentSecrets`,
   * que nunca se exporta. */
  paymentAccounts: Doc[];
  storefronts: Doc[];
};

export const EXPORT_FORMAT = "Runa Stock · exportación de bodega · 1";

type Data = Record<string, unknown>;

// ------------------------------------------------------------------------------ valores

function text(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value : null;
}

function int(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function bool(value: unknown): boolean {
  return value === true;
}

function list(value: unknown): Data[] {
  return Array.isArray(value)
    ? value.filter((item): item is Data => Boolean(item) && typeof item === "object")
    : [];
}

function strings(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string")
    : [];
}

/** Centavos → pesos (D-7 guarda centavos; quien abre el archivo piensa en pesos). */
function pesos(value: unknown): number | null {
  const cents = int(value);
  return cents === null ? null : Math.round(cents) / 100;
}

/** Milisegundos o `Timestamp` de Firestore → "2026-11-30 10:00", hora del centro de México. */
const DATE_FORMAT = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "America/Mexico_City",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

export function exportDate(value: unknown): string | null {
  let millis: number | null = int(value);
  if (millis === null && value && typeof value === "object") {
    const stamp = value as { toMillis?: () => number; _seconds?: unknown; seconds?: unknown };
    if (typeof stamp.toMillis === "function") millis = stamp.toMillis();
    else millis = (int(stamp._seconds) ?? int(stamp.seconds) ?? NaN) * 1000;
  }
  if (millis === null || !Number.isFinite(millis)) return null;
  return DATE_FORMAT.format(new Date(millis));
}

function label<K extends string>(labels: Record<K, string>, value: unknown): string | null {
  return typeof value === "string" ? (labels[value as K] ?? value) : null;
}

/** Quita lo vacío (nulos, textos, listas y grupos vacíos) para que el archivo se lea sin ruido;
 * deja ceros y `false`. */
function compact<T extends Data>(record: T): T {
  return Object.fromEntries(
    Object.entries(record).filter(
      ([, value]) =>
        value !== null &&
        value !== undefined &&
        value !== "" &&
        !(Array.isArray(value) && value.length === 0) &&
        !(typeof value === "object" && !Array.isArray(value) && Object.keys(value).length === 0),
    ),
  ) as T;
}

// ------------------------------------------------------------------------------ nombres

type Names = {
  location: (id: unknown) => string | null;
  product: (id: unknown) => string | null;
  person: (id: unknown) => string | null;
  /** Origen o destino de un movimiento: un lugar, un proveedor, en camino, vendido… */
  place: (value: unknown) => string | null;
};

function buildNames(raw: RawWorkspace): Names {
  const locations = new Map<string, string>([[MAIN_LOCATION_ID, "Bodega principal"]]);
  for (const branch of raw.branches) locations.set(branch.id, text(branch.data.name) ?? "Punto");
  const products = new Map(raw.products.map((doc) => [doc.id, text(doc.data.name) ?? "Producto"]));
  const people = new Map(raw.people.map((doc) => [doc.id, text(doc.data.name) ?? "Contacto"]));

  const location = (id: unknown) =>
    typeof id === "string" ? (locations.get(id) ?? "Ubicación borrada") : null;
  const person = (id: unknown) =>
    typeof id === "string" ? (people.get(id) ?? "Contacto borrado") : null;
  return {
    location,
    product: (id) => (typeof id === "string" ? (products.get(id) ?? "Producto borrado") : null),
    person,
    place: (value) => {
      if (typeof value !== "string") return null;
      if (locations.has(value)) return locations.get(value) ?? null;
      if (value.startsWith(TRANSIT_LOCATION_PREFIX)) return "En camino";
      if (value.startsWith(REPAIR_LOCATION_PREFIX)) {
        return `Reparación (${person(value.slice(REPAIR_LOCATION_PREFIX.length))})`;
      }
      if (value.startsWith("supplier:")) return `Proveedor (${person(value.slice(9))})`;
      if (value === "purchase") return "Compra";
      if (value === SOLD_LOCATION_ID) return "Vendido";
      if (value === WRITTEN_OFF_LOCATION_ID) return "Dado de baja";
      return "Otro";
    },
  };
}

function quality(value: unknown): string | null {
  return label(CONDITION_LABELS, value);
}

function payments(value: unknown) {
  return list(value).map((payment) =>
    compact({
      fecha: exportDate(payment.at),
      monto: pesos(payment.amountCents),
      metodo: label(PAYMENT_METHOD_LABELS, payment.method),
      registro: text(payment.byName),
      referencia: text(payment.reference),
    }),
  );
}

/** Entrega de un pedido (Fase 18.4): recoger o envío, con dirección y costo. */
function delivery(value: unknown) {
  if (!value || typeof value !== "object") return null;
  const data = value as Data;
  const address = (data.address ?? null) as Data | null;
  return compact({
    forma: label(FULFILLMENT_METHOD_LABELS, data.method),
    envio: pesos(data.feeCents),
    direccion: address
      ? [
          text(address.street),
          text(address.neighborhood),
          text(address.postalCode) && `C.P. ${String(address.postalCode)}`,
          text(address.city),
          text(address.state),
        ]
          .filter(Boolean)
          .join(", ")
      : null,
    recibe: address ? text(address.recipient) : null,
    telefonoDeQuienRecibe: address ? text(address.phone) : null,
    referencias: address ? text(address.references) : null,
  });
}

/** Cómo entrega una tienda (Fase 18.4). */
function deliverySetup(value: unknown) {
  if (!value || typeof value !== "object") return null;
  const data = value as Data;
  const pickup = (data.pickup ?? {}) as Data;
  const shipping = (data.delivery ?? {}) as Data;
  return compact({
    recogerEnTienda: bool(pickup.enabled),
    envio: bool(shipping.enabled),
    costoDelEnvio: shipping.enabled ? label(SHIPPING_COST_MODE_LABELS, shipping.costMode) : null,
    envioCuesta: shipping.enabled ? pesos(shipping.feeCents) : null,
    gratisDesde: shipping.enabled ? pesos(shipping.freeOverCents) : null,
    cobertura: text(shipping.coverageNote),
  });
}

// ------------------------------------------------------------------------------ secciones

export function buildWorkspaceExport(raw: RawWorkspace, now: number) {
  const names = buildNames(raw);
  const ws = raw.workspace;
  const theme = (ws.theme ?? {}) as Data;
  const labels = ((ws.settings as Data | undefined)?.labels ?? {}) as Data;
  const directPrice = new Map(
    raw.productPricing.map((doc) => [doc.id, pesos(doc.data.directPriceCents)]),
  );
  const avgCost = new Map(raw.productCosts.map((doc) => [doc.id, pesos(doc.data.avgCostCents)]));

  return {
    formato: EXPORT_FORMAT,
    exportado: exportDate(now),
    nota: "Importes en pesos mexicanos. Fechas en hora del centro de México.",

    bodega: compact({
      nombre: text(ws.name),
      enlace: text(ws.username),
      alta: exportDate(ws.createdAt),
      comoLlamasATusPuntos: text(labels.branchPlural),
      colores: compact({
        principal: text(theme.primary),
        secundario: text(theme.secondary),
        acento: text(theme.accent),
      }),
    }),

    puntos: raw.branches.map((doc) =>
      compact({
        nombre: text(doc.data.name),
        encargado: text(doc.data.contactName) ?? names.person(doc.data.managerId),
        telefono: text(doc.data.phone),
        estado: label(BRANCH_STATUS_LABELS, doc.data.status),
        formaDePagoPorDefecto: label(PAYMENT_MODE_LABELS, doc.data.defaultPaymentMode),
        margenPorDefectoPct: int(doc.data.defaultMarkupPct),
        alta: exportDate(doc.data.createdAt),
        archivado: exportDate(doc.data.archivedAt),
      }),
    ),

    dueno: compact({ nombre: text(raw.owner.displayName), correo: text(raw.owner.email) }),

    equipo: raw.members.map((doc) =>
      compact({
        nombre: text(doc.data.displayName),
        correo: text(doc.data.email),
        estado: doc.data.status === "active" ? "Activo" : "Suspendido",
        accesos: Object.entries((doc.data.access ?? {}) as Data).map(([location, role]) => ({
          lugar: names.location(location),
          rol: label(LOCATION_ROLE_LABELS, role),
        })),
        seUnio: exportDate(doc.data.joinedAt),
      }),
    ),

    directorio: raw.people.map((doc) =>
      compact({
        nombre: text(doc.data.name),
        papeles: (["customer", "supplier", "manager", "partner"] as const)
          .filter((role) => bool(doc.data[role]))
          .map((role) => PERSON_ROLE_LABELS[role]),
        tipoDeProveedor: label(SUPPLIER_TYPE_LABELS, doc.data.supplierType),
        personaDeContacto: text(doc.data.contactPerson),
        telefono: text(doc.data.phone),
        correo: text(doc.data.email),
        direccion: text(doc.data.address),
        notas: text(doc.data.notes),
        compraEn: strings(doc.data.customerLocationIds).map((id) => names.location(id)),
        alta: exportDate(doc.data.createdAt),
        archivado: exportDate(doc.data.archivedAt),
      }),
    ),

    clientesPorLugar: raw.customerLinks.map((doc) =>
      compact({
        lugar: names.location(doc.data.locationId),
        nombre: text(doc.data.name),
        telefono: text(doc.data.phone),
        correo: text(doc.data.email),
        direccion: text(doc.data.address),
        notas: text(doc.data.notes),
        descuentoPct: int(doc.data.discountPct),
        motivoDelDescuento: text(doc.data.discountReason),
        archivado: exportDate(doc.data.archivedAt),
      }),
    ),

    productos: raw.products.map((doc) =>
      compact({
        nombre: text(doc.data.name),
        marca: text(doc.data.brand),
        modelo: text(doc.data.model),
        categoria: text(doc.data.category),
        proveedor: names.person(doc.data.supplierId),
        rastreo: bool(doc.data.serialized) ? "Por unidad (con serie)" : "Por cantidad",
        codigosDeBarras: strings(doc.data.barcodes),
        precioPublico: pesos(doc.data.publicPriceCents),
        precioDirecto: directPrice.get(doc.id) ?? null,
        costoPromedio: avgCost.get(doc.id) ?? null,
        fotos: strings(doc.data.images).length,
        notas: text(doc.data.notes),
        alta: exportDate(doc.data.createdAt),
        archivado: exportDate(doc.data.archivedAt),
      }),
    ),

    existencias: raw.stock
      .filter((doc) => (int(doc.data.qty) ?? 0) !== 0)
      .map((doc) => ({
        producto: names.product(doc.data.productId),
        lugar: names.place(doc.data.locationId),
        calidad: quality(doc.data.condition),
        piezas: int(doc.data.qty),
      })),

    piezasConSerie: raw.units.map((doc) =>
      compact({
        serie: text(doc.data.serial),
        producto: names.product(doc.data.productId),
        lugar: names.place(doc.data.locationId),
        calidad: quality(doc.data.condition),
        estado: label(
          {
            in_stock: "En existencia",
            assigned: "Asignada",
            sold: "Vendida",
            written_off: "Dada de baja",
          },
          doc.data.status,
        ),
        recibida: exportDate(doc.data.receivedAt),
        vendida: exportDate(doc.data.soldAt),
      }),
    ),

    preciosPorLugar: raw.locationPrices.map((doc) =>
      compact({
        lugar: names.location(doc.data.locationId),
        producto: names.product(doc.data.productId),
        calidad: quality(doc.data.condition) ?? "Todas",
        precio: pesos(doc.data.priceCents),
        cambio: exportDate(doc.data.updatedAt),
        porQuien: text(doc.data.updatedByName),
      }),
    ),

    ordenesDeCompra: raw.purchaseOrders.map((doc) =>
      compact({
        folio: text(doc.data.folio),
        proveedor: names.person(doc.data.supplierId),
        fechaDeCompra: exportDate(doc.data.purchasedAt),
        estado: label(PURCHASE_ORDER_STATUS_LABELS, doc.data.status),
        totalPagado: pesos(doc.data.totalPaidCents),
        notas: text(doc.data.notes),
        lineas: list(doc.data.lines).map((line) =>
          compact({
            tipo: label(LINE_KIND_LABELS, line.kind),
            descripcion: text(line.label) ?? names.product(line.productId),
            producto: names.product(line.productId),
            piezas: int(line.qty),
            costoPorPieza: pesos(line.unitCostCents),
            totalDelLote: pesos(line.bundleTotalCents),
            recibidas: int(line.receivedQty),
            clasificado: list(line.classified).map((entry) => ({
              producto: names.product(entry.productId),
              calidad: quality(entry.condition),
              piezas: int(entry.qty),
            })),
          }),
        ),
        cerrada: exportDate(doc.data.closedAt),
      }),
    ),

    asignaciones: raw.transfers.map((doc) =>
      compact({
        folio: text(doc.data.folio),
        punto: names.location(doc.data.toLocationId) ?? text(doc.data.toLocationName),
        formaDePago: label(PAYMENT_MODE_LABELS, doc.data.paymentMode),
        estado: label(TRANSFER_STATUS_LABELS, doc.data.status),
        total: pesos(doc.data.totalCents),
        notas: text(doc.data.notes),
        creada: exportDate(doc.data.createdAt),
        enviada: exportDate(doc.data.sentAt),
        recibida: exportDate(doc.data.receivedAt),
        porQuien: text(doc.data.createdByName),
        lineas: list(doc.data.lines).map((line) =>
          compact({
            producto: text(line.productName) ?? names.product(line.productId),
            calidad: quality(line.condition),
            piezas: int(line.qty),
            series: strings(line.serials),
            precioAPunto: pesos(line.branchPriceCents),
            devueltas: int(line.returnedQty),
            vendidas: int(line.soldQty),
          }),
        ),
      }),
    ),

    ventas: raw.sales.map((doc) =>
      compact({
        folio: text(doc.data.folio),
        lugar: names.location(doc.data.locationId) ?? text(doc.data.locationName),
        fecha: exportDate(doc.data.createdAt),
        origen: label(SALE_ORIGIN_LABELS, doc.data.origin),
        estado: label(SALE_STATUS_LABELS, doc.data.status),
        cliente: text(doc.data.customerName),
        telefono: text(doc.data.customerPhone),
        vendio: text(doc.data.soldByName),
        lineas: [
          ...list(doc.data.lines).map((line) =>
            compact({
              producto: text(line.productName) ?? names.product(line.productId),
              calidad: quality(line.condition),
              piezas: int(line.qty),
              series: strings(line.serials),
              precio: pesos(line.unitPriceCents),
            }),
          ),
          ...list(doc.data.extraLines).map((line) =>
            compact({
              concepto: text(line.description),
              piezas: int(line.qty),
              precio: pesos(line.unitPriceCents),
            }),
          ),
        ],
        descuento: pesos(doc.data.discountCents),
        motivoDelDescuento: text(doc.data.discountReason),
        total: pesos(doc.data.totalCents),
        cobrado: pesos(doc.data.paidCents),
        pagos: payments(doc.data.payments),
        notas: text(doc.data.notes),
        cancelada: exportDate(doc.data.cancelledAt),
        motivoDeCancelacion: text(doc.data.cancelReason),
      }),
    ),

    cotizaciones: raw.quotations.map((doc) =>
      compact({
        folio: text(doc.data.folio),
        lugar: names.location(doc.data.locationId) ?? text(doc.data.locationName),
        estado: label(QUOTATION_STATUS_LABELS, doc.data.status),
        cliente: text(doc.data.customerName),
        telefono: text(doc.data.customerPhone),
        creada: exportDate(doc.data.createdAt),
        emitida: exportDate(doc.data.issuedAt),
        vigenteHasta: exportDate(doc.data.validUntil),
        aprobada: exportDate(doc.data.approvedAt),
        rechazada: exportDate(doc.data.rejectedAt),
        motivoDelRechazo: text(doc.data.rejectReason),
        lineas: list(doc.data.lines).map((line) =>
          compact({
            descripcion: text(line.description) ?? names.product(line.productId),
            calidad: line.kind === "product" ? quality(line.condition) : null,
            piezas: int(line.qty),
            precio: pesos(line.unitPriceCents),
          }),
        ),
        subtotal: pesos(doc.data.subtotalCents),
        descuentoPct: int(doc.data.discountPct),
        descuento: pesos(doc.data.discountCents),
        motivoDelDescuento: text(doc.data.discountReason),
        ivaIncluidoPct: int(doc.data.taxPct),
        total: pesos(doc.data.totalCents),
        cobrado: pesos(doc.data.paidCents),
        pagos: payments(doc.data.payments),
        condiciones: text(doc.data.terms),
        notas: text(doc.data.notes),
        venta: text(doc.data.saleFolio),
      }),
    ),

    pedidosDeLaTienda: raw.tickets.map((doc) =>
      compact({
        lugar: names.location(doc.data.locationId),
        fecha: exportDate(doc.data.createdAt),
        estado: label(TICKET_STATUS_LABELS, doc.data.status),
        cliente: text(doc.data.customerName),
        telefono: text(doc.data.customerPhone),
        nota: text(doc.data.note),
        lineas: list(doc.data.lines).map((line) =>
          compact({
            producto: text(line.name) ?? names.product(line.productId),
            calidad: quality(line.condition),
            piezas: int(line.qty),
            precio: pesos(line.priceCents),
          }),
        ),
        total: pesos(doc.data.totalCents),
        entrega: delivery(doc.data.fulfillment),
        paqueteriaYGuia: text(doc.data.shippingTracking),
      }),
    ),

    solicitudesDeLosPuntos: raw.branchRequests.map((doc) =>
      compact({
        punto: names.location(doc.data.branchId) ?? text(doc.data.branchName),
        tipo: doc.data.type === "ask" ? "Pregunta" : "Pedido de mercancía",
        estado: label(REQUEST_STATUS_LABELS, doc.data.status),
        fecha: exportDate(doc.data.createdAt),
        pidio: text(doc.data.createdByName),
        texto: text(doc.data.text),
        lineas: list(doc.data.lines).map((line) =>
          compact({
            producto: text(line.productName) ?? names.product(line.productId),
            calidad: quality(line.condition),
            piezas: int(line.qty),
          }),
        ),
        respuesta: text(doc.data.answer),
        respondio: text(doc.data.answeredByName),
        fechaDeRespuesta: exportDate(doc.data.answeredAt),
      }),
    ),

    cuentaCorriente: {
      saldos: raw.branchBalances.map((doc) => ({
        punto: names.location(doc.id),
        cargos: pesos(doc.data.chargesCents),
        pagos: pesos(doc.data.paymentsCents),
        saldo: pesos(doc.data.balanceCents),
      })),
      movimientos: raw.branchLedger.map((doc) =>
        compact({
          punto: names.location(doc.data.branchId),
          fecha: exportDate(doc.data.at),
          tipo: label(LEDGER_ENTRY_LABELS, doc.data.type),
          monto: pesos(doc.data.amountCents),
          metodo: label(PAYMENT_METHOD_LABELS, doc.data.method),
          nota: text(doc.data.note),
          porQuien: text(doc.data.actorName),
        }),
      ),
    },

    reparaciones: raw.repairs.map((doc) =>
      compact({
        folio: text(doc.data.folio),
        producto: text(doc.data.productName) ?? names.product(doc.data.productId),
        serie: text(doc.data.serial),
        piezas: int(doc.data.qty),
        tecnico: text(doc.data.supplierName) ?? names.person(doc.data.supplierId),
        calidadAlMandar: quality(doc.data.fromCondition),
        estado: label(REPAIR_STATUS_LABELS, doc.data.status),
        calidadAlRegresar: quality(doc.data.resultCondition),
        costo: pesos(doc.data.costCents),
        enviada: exportDate(doc.data.sentAt),
        fechaCompromiso: exportDate(doc.data.dueAt),
        regreso: exportDate(doc.data.returnedAt),
        notas: text(doc.data.notes),
        notasAlRegresar: text(doc.data.returnNotes),
      }),
    ),

    movimientosDeInventario: raw.stockMovements.map((doc) =>
      compact({
        fecha: exportDate(doc.data.at),
        tipo: label(MOVEMENT_TYPE_LABELS, doc.data.type),
        producto: names.product(doc.data.productId),
        piezas: int(doc.data.qty),
        de: names.place(doc.data.from),
        a: names.place(doc.data.to),
        calidadAnterior: quality(doc.data.fromCondition),
        calidad: quality(doc.data.condition),
        motivo: text(doc.data.reason),
        porQuien: text(doc.data.actorName),
      }),
    ),

    documentosPdf: raw.pdfSettings.map((doc) =>
      compact({
        lugar: names.location(doc.id),
        negocio: text(doc.data.businessName),
        telefono: text(doc.data.phone),
        correo: text(doc.data.email),
        direccion: text(doc.data.address),
        sitioWeb: text(doc.data.website),
        rfc: text(doc.data.taxId),
        pieDePagina: text(doc.data.footer),
        vigenciaDias: int(doc.data.validDays),
        ivaIncluidoPct: int(doc.data.taxPct),
      }),
    ),

    condicionesPdf: raw.pdfConditions.map((doc) =>
      compact({
        titulo: text(doc.data.title),
        texto: text(doc.data.body),
        grupo: label(PDF_CONDITION_CATEGORY_LABELS, doc.data.category),
        siempre: bool(doc.data.defaultOn),
        archivada: exportDate(doc.data.archivedAt),
      }),
    ),

    tiendasEnLinea: raw.storefronts.map((doc) =>
      compact({
        lugar: names.location(doc.data.locationId),
        titulo: text(doc.data.title),
        abierta: bool(doc.data.isOpen),
        whatsapp: text(doc.data.whatsapp),
        mensaje: text(doc.data.message),
        publica: label(PUBLISH_MODE_LABELS, doc.data.publishMode),
        calidades: strings(doc.data.conditions).map((condition) => quality(condition)),
        entrega: deliverySetup(doc.data.fulfillment),
      }),
    ),

    // Qué ubicaciones cobran en línea y con qué cuenta; los abonos van en cada venta como
    // "En línea". Nunca tokens ni secretos.
    cobroEnLinea: raw.paymentAccounts.map((doc) =>
      compact({
        lugar: names.location(doc.id),
        proveedor: label(PAYMENT_PROVIDER_LABELS, doc.data.provider),
        cuenta: text(doc.data.externalLabel),
        estado: label(PAYMENT_ACCOUNT_STATUS_LABELS, doc.data.status),
        cuandoSeCobra: label(COLLECT_AT_LABELS, doc.data.collectAt),
        aceptaOxxo: bool(doc.data.acceptDelayed),
        conectadaPor: text(doc.data.connectedByName),
        conectada: exportDate(doc.data.connectedAt),
        desconectada: exportDate(doc.data.disconnectedAt),
      }),
    ),
  };
}

export type WorkspaceExport = ReturnType<typeof buildWorkspaceExport>;
