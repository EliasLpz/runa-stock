import {
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  where,
  type DocumentData,
  type QueryDocumentSnapshot,
} from "firebase/firestore";
import { firestore } from "@/shared/api/firebase";
import { repairSchema, type Repair } from "../model/repair";
import {
  movementSchema,
  stockSchema,
  unitSchema,
  type StockEntry,
  type StockMovement,
  type Unit,
} from "../model/schema";

/** Lectura de inventario desde el cliente (las escrituras van por `/api/inventory/*`). */
function col(workspaceId: string, name: string) {
  return collection(firestore, "workspaces", workspaceId, name);
}

function parseAll<T>(
  docs: QueryDocumentSnapshot<DocumentData>[],
  parse: (id: string, data: DocumentData) => T | null,
): T[] {
  return docs.map((document) => parse(document.id, document.data())).filter((x) => x !== null);
}

export function parseStock(id: string, data: DocumentData | undefined): StockEntry | null {
  const parsed = stockSchema.safeParse({ ...data, id });
  return parsed.success ? parsed.data : null;
}

export function parseUnit(id: string, data: DocumentData | undefined): Unit | null {
  if (!data) return null;
  const parsed = unitSchema.safeParse({ ...data, id });
  return parsed.success ? parsed.data : null;
}

export function parseMovement(id: string, data: DocumentData | undefined): StockMovement | null {
  const parsed = movementSchema.safeParse({ ...data, id });
  return parsed.success ? parsed.data : null;
}

export function parseRepair(id: string, data: DocumentData | undefined): Repair | null {
  if (!data) return null;
  const parsed = repairSchema.safeParse({ ...data, id });
  return parsed.success ? parsed.data : null;
}

type OnError = (error: Error) => void;

/** Existencias: todas (gente de la principal) o las de una ubicación (un punto). */
export function subscribeStock(
  workspaceId: string,
  locationId: string | null,
  onChange: (stock: StockEntry[]) => void,
  onError: OnError,
): () => void {
  const ref = col(workspaceId, "stock");
  return onSnapshot(
    locationId ? query(ref, where("locationId", "==", locationId)) : ref,
    (snapshot) => onChange(parseAll(snapshot.docs, parseStock)),
    onError,
  );
}

/** Unidades serializadas que siguen en inventario (en bodega, punto o con un técnico). */
export function subscribeLiveUnits(
  workspaceId: string,
  onChange: (units: Unit[]) => void,
  onError: OnError,
): () => void {
  return onSnapshot(
    query(col(workspaceId, "units"), where("status", "in", ["in_stock", "assigned"])),
    (snapshot) => onChange(parseAll(snapshot.docs, parseUnit)),
    onError,
  );
}

/** Unidades en una ubicación (lo que un punto puede leer: su `locationId`). */
export function subscribeUnitsAt(
  workspaceId: string,
  locationId: string,
  onChange: (units: Unit[]) => void,
  onError: OnError,
): () => void {
  return onSnapshot(
    query(col(workspaceId, "units"), where("locationId", "==", locationId)),
    (snapshot) => onChange(parseAll(snapshot.docs, parseUnit)),
    onError,
  );
}

export function subscribeUnit(
  workspaceId: string,
  unitId: string,
  onChange: (unit: Unit | null) => void,
  onError: OnError,
): () => void {
  return onSnapshot(
    doc(col(workspaceId, "units"), unitId),
    (snapshot) => onChange(parseUnit(snapshot.id, snapshot.data())),
    onError,
  );
}

export type UnitCost = { costCents: number; repairCostsCents: number; pending: boolean };

/** Costo de una unidad (sólo admin de la principal). */
export function subscribeUnitCost(
  workspaceId: string,
  unitId: string,
  onChange: (cost: UnitCost | null) => void,
  onError: OnError,
): () => void {
  return onSnapshot(
    doc(col(workspaceId, "unitCosts"), unitId),
    (snapshot) => {
      const data = snapshot.data();
      onChange(
        data
          ? {
              costCents: Number(data.costCents ?? 0),
              repairCostsCents: Number(data.repairCostsCents ?? 0),
              pending: data.pending === true,
            }
          : null,
      );
    },
    onError,
  );
}

export const MOVEMENTS_PAGE = 50;

/** Últimos movimientos de un producto o de una unidad (índices en `firestore.indexes.json`). */
export function subscribeMovements(
  workspaceId: string,
  filter: { productId: string } | { unitId: string },
  onChange: (movements: StockMovement[]) => void,
  onError: OnError,
): () => void {
  const condition =
    "productId" in filter
      ? where("productId", "==", filter.productId)
      : where("unitIds", "array-contains", filter.unitId);
  return onSnapshot(
    query(
      col(workspaceId, "stockMovements"),
      condition,
      orderBy("at", "desc"),
      limit(MOVEMENTS_PAGE),
    ),
    (snapshot) => onChange(parseAll(snapshot.docs, parseMovement)),
    onError,
  );
}

/** Reparaciones: `full` (admin) con costo; si no, el espejo sin costo (operaciones). */
export function subscribeRepairs(
  workspaceId: string,
  full: boolean,
  onChange: (repairs: Repair[]) => void,
  onError: OnError,
): () => void {
  return onSnapshot(
    query(col(workspaceId, full ? "repairs" : "repairViews"), orderBy("sentAt", "desc")),
    (snapshot) => onChange(parseAll(snapshot.docs, parseRepair)),
    onError,
  );
}

/** Movimientos desde `sinceMs` (reportes de la principal: merma por proveedor). */
export function subscribeMovementsSince(
  workspaceId: string,
  sinceMs: number,
  onChange: (movements: StockMovement[]) => void,
  onError: OnError,
): () => void {
  return onSnapshot(
    query(col(workspaceId, "stockMovements"), where("at", ">=", sinceMs), orderBy("at", "desc")),
    (snapshot) => onChange(parseAll(snapshot.docs, parseMovement)),
    onError,
  );
}

export type MovementCost = {
  id: string;
  type: string;
  productId: string;
  costCents: number;
  at: number;
};

/** Costo de bajas y pérdidas desde `sinceMs` (sólo admin de la principal). */
export function subscribeMovementCostsSince(
  workspaceId: string,
  sinceMs: number,
  onChange: (costs: MovementCost[]) => void,
  onError: OnError,
): () => void {
  return onSnapshot(
    query(col(workspaceId, "movementCosts"), where("at", ">=", sinceMs)),
    (snapshot) =>
      onChange(
        snapshot.docs.map((document) => {
          const data = document.data();
          return {
            id: document.id,
            type: String(data.type ?? ""),
            productId: String(data.productId ?? ""),
            costCents: typeof data.costCents === "number" ? data.costCents : 0,
            at: typeof data.at === "number" ? data.at : 0,
          };
        }),
      ),
    onError,
  );
}
