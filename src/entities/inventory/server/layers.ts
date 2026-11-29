import "server-only";
import type { Transaction } from "firebase-admin/firestore";
import { MAIN_LOCATION_ID } from "@/entities/location";
import { takeFromLayer } from "@/shared/lib/allocate-cost";
import type { Condition } from "../model/schema";
import { num, readMany, text, type Data, type InventoryRefs } from "./refs";

/**
 * Capas de costo de piezas por cantidad (D-4.8, D-5.5). Una capa es un pedazo de una línea de
 * compra en una condición y ubicación: `qtyReceived` piezas entraron, `qtyRemaining` siguen y
 * `costRemainingCents` es lo que cuestan. Mover piezas (reclasificar, reparar) parte la capa: lo
 * que se mueve se lleva su costo (con `takeFromLayer`) y la suma de `qtyReceived` por línea no
 * cambia, así el prorrateo de la caja sigue cuadrando. Dar de baja consume la capa como una venta.
 * `extraCostCents` es lo que se le sumó por reparaciones: no es costo de la caja y el prorrateo lo
 * descuenta de lo congelado.
 */

export function layerLocation(data: Data): string {
  return text(data.locationId) ?? MAIN_LOCATION_ID;
}

export function layerRepairId(data: Data): string | null {
  return text(data.repairId);
}

/** Id de capa. La de la principal sin reparación conserva el formato de la Fase 4. */
export function layerDocId(parts: {
  purchaseOrderId: string;
  lineId: string;
  productId: string;
  condition: Condition;
  locationId: string;
  repairId: string | null;
}): string {
  let id = `${parts.purchaseOrderId}__${parts.lineId}__${parts.productId}__${parts.condition}`;
  if (parts.locationId !== MAIN_LOCATION_ID) id += `__${parts.locationId}`;
  if (parts.repairId) id += `__r${parts.repairId}`;
  return id;
}

/** Consultas fuera de la transacción: cada documento se relee dentro (patrón de `closeBundle`). */
export async function queryLayerIds(
  r: InventoryRefs,
  field: "productId" | "repairId",
  value: string,
): Promise<string[]> {
  const snapshot = await r.layers().where(field, "==", value).get();
  return snapshot.docs.map((document) => document.id);
}

export type Portion = { layerId: string; qty: number; costCents: number };

export type LayerTarget = {
  condition: Condition;
  locationId: string;
  /** `undefined` conserva la reparación de la capa de origen. */
  repairId?: string | null;
  frozen?: boolean;
};

/** Reparte `totalCents` entre cantidades, sin perder centavos. */
export function splitByQty(totalCents: number, quantities: number[]): number[] {
  let remainingCents = totalCents;
  let remainingQty = quantities.reduce((sum, qty) => sum + qty, 0);
  return quantities.map((qty) => {
    const share = takeFromLayer(remainingCents, remainingQty, qty);
    remainingCents -= share;
    remainingQty -= qty;
    return share;
  });
}

export class LayerBook {
  private readonly touched = new Set<string>();

  private constructor(private readonly docs: Map<string, Data | null>) {}

  static async load(transaction: Transaction, r: InventoryRefs, ids: string[]): Promise<LayerBook> {
    return new LayerBook(await readMany(transaction, ids, r.layer));
  }

  /** Lee capas que aún no se conocen (sólo en la fase de lectura de la transacción). */
  async ensure(transaction: Transaction, r: InventoryRefs, ids: string[]): Promise<void> {
    const missing = ids.filter((id) => !this.docs.has(id));
    for (const [id, data] of await readMany(transaction, missing, r.layer)) this.docs.set(id, data);
  }

  /** Capas con piezas en esa condición y ubicación, de la más vieja a la más nueva. */
  candidates(filter: {
    productId: string;
    condition: Condition;
    locationId: string;
    repairId?: string | null;
  }): Array<{ id: string; data: Data }> {
    const result: Array<{ id: string; data: Data }> = [];
    for (const [id, data] of this.docs) {
      if (!data) continue;
      if (data.productId !== filter.productId || data.condition !== filter.condition) continue;
      if (layerLocation(data) !== filter.locationId || num(data.qtyRemaining) <= 0) continue;
      if (filter.repairId !== undefined && layerRepairId(data) !== filter.repairId) continue;
      result.push({ id, data });
    }
    return result.sort(
      (a, b) =>
        num(a.data.createdAt ?? a.data.updatedAt) - num(b.data.createdAt ?? b.data.updatedAt) ||
        a.id.localeCompare(b.id),
    );
  }

  /** Toma `qty` piezas FIFO. `covered < qty` si las capas no alcanzan (datos viejos). */
  take(candidates: Array<{ id: string; data: Data }>, qty: number) {
    const portions: Portion[] = [];
    let left = qty;
    for (const layer of candidates) {
      if (left <= 0) break;
      const remainingQty = num(layer.data.qtyRemaining);
      const take = Math.min(left, remainingQty);
      portions.push({
        layerId: layer.id,
        qty: take,
        costCents: takeFromLayer(num(layer.data.costRemainingCents), remainingQty, take),
      });
      left -= take;
    }
    return { portions, covered: qty - Math.max(0, left) };
  }

  isPending(layerId: string): boolean {
    return this.docs.get(layerId)?.pending === true;
  }

  destinationId(layerId: string, target: LayerTarget): string {
    const source = this.require(layerId);
    return layerDocId({
      purchaseOrderId: String(source.purchaseOrderId),
      lineId: String(source.lineId),
      productId: String(source.productId),
      condition: target.condition,
      locationId: target.locationId,
      repairId: target.repairId === undefined ? layerRepairId(source) : target.repairId,
    });
  }

  /** Mueve las porciones a la capa destino; `extraCents[i]` se suma al costo (reparación). */
  move(portions: Portion[], target: LayerTarget, now: number, extraCents: number[] = []): void {
    portions.forEach((portion, index) => {
      const source = this.require(portion.layerId);
      const destId = this.destinationId(portion.layerId, target);
      if (destId === portion.layerId) throw new Error("LayerBook: origen y destino iguales");
      if (!this.docs.has(destId)) throw new Error(`LayerBook: ${destId} no se leyó antes`);
      const movedCosted = Math.min(portion.qty, num(source.costedQty));
      // Lo agregado por reparaciones viaja en proporción a las piezas (no es costo de la caja).
      const sourceExtra = num(source.extraCostCents);
      const movedExtra =
        portion.qty >= num(source.qtyReceived)
          ? sourceExtra
          : Math.round((sourceExtra * portion.qty) / Math.max(1, num(source.qtyReceived)));
      this.patch(portion.layerId, {
        extraCostCents: sourceExtra - movedExtra,
        qtyReceived: num(source.qtyReceived) - portion.qty,
        qtyRemaining: num(source.qtyRemaining) - portion.qty,
        totalCostCents: num(source.totalCostCents) - portion.costCents,
        costRemainingCents: num(source.costRemainingCents) - portion.costCents,
        costedQty: num(source.costedQty) - movedCosted,
        updatedAt: now,
      });
      const dest = this.docs.get(destId) ?? {
        productId: source.productId,
        purchaseOrderId: source.purchaseOrderId,
        lineId: source.lineId,
        condition: target.condition,
        locationId: target.locationId,
        repairId: target.repairId === undefined ? layerRepairId(source) : target.repairId,
        frozen: false,
        pending: source.pending === true,
        qtyReceived: 0,
        qtyRemaining: 0,
        totalCostCents: 0,
        costRemainingCents: 0,
        costedQty: 0,
        extraCostCents: 0,
        createdAt: num(source.createdAt ?? source.updatedAt) || now,
      };
      const extra = extraCents[index] ?? 0;
      const added = portion.costCents + extra;
      this.docs.set(destId, dest);
      this.patch(destId, {
        frozen: target.frozen ?? (dest.frozen === true || source.frozen === true),
        qtyReceived: num(dest.qtyReceived) + portion.qty,
        qtyRemaining: num(dest.qtyRemaining) + portion.qty,
        totalCostCents: num(dest.totalCostCents) + added,
        costRemainingCents: num(dest.costRemainingCents) + added,
        costedQty: num(dest.costedQty) + movedCosted,
        extraCostCents: num(dest.extraCostCents) + movedExtra + extra,
        updatedAt: now,
      });
    });
  }

  /** Saca piezas sin destino (baja): igual que una venta, el costo sale con ellas. */
  consume(portions: Portion[], now: number): void {
    for (const portion of portions) {
      const source = this.require(portion.layerId);
      this.patch(portion.layerId, {
        qtyRemaining: num(source.qtyRemaining) - portion.qty,
        costRemainingCents: num(source.costRemainingCents) - portion.costCents,
        updatedAt: now,
      });
    }
  }

  /** Devuelve a sus capas lo que salió con `consume` (cancelar una venta). */
  restore(portions: Portion[], now: number): void {
    for (const portion of portions) {
      const source = this.require(portion.layerId);
      this.patch(portion.layerId, {
        qtyRemaining: num(source.qtyRemaining) + portion.qty,
        costRemainingCents: num(source.costRemainingCents) + portion.costCents,
        updatedAt: now,
      });
    }
  }

  /** Suma (o resta) centavos a capas con piezas, repartidos por las piezas que les quedan. */
  addCost(layerIds: string[], cents: number, now: number): number {
    const live = layerIds.filter((id) => num(this.docs.get(id)?.qtyRemaining) > 0);
    const shares = splitByQty(
      cents,
      live.map((id) => num(this.docs.get(id)?.qtyRemaining)),
    );
    let applied = 0;
    live.forEach((id, index) => {
      const data = this.require(id);
      const share = Math.max(-num(data.costRemainingCents), shares[index]);
      applied += share;
      this.patch(id, {
        totalCostCents: num(data.totalCostCents) + share,
        costRemainingCents: num(data.costRemainingCents) + share,
        extraCostCents: Math.max(0, num(data.extraCostCents) + share),
        updatedAt: now,
      });
    });
    return applied;
  }

  all(): Array<{ id: string; data: Data }> {
    return [...this.docs].flatMap(([id, data]) => (data ? [{ id, data }] : []));
  }

  flush(transaction: Transaction, r: InventoryRefs): void {
    for (const id of this.touched) {
      const data = this.docs.get(id);
      if (data) transaction.set(r.layer(id), data);
    }
  }

  private require(id: string): Data {
    const data = this.docs.get(id);
    if (!data) throw new Error(`LayerBook: la capa ${id} no existe`);
    return data;
  }

  private patch(id: string, fields: Data): void {
    this.docs.set(id, { ...this.require(id), ...fields });
    this.touched.add(id);
  }
}
