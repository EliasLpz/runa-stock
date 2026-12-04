import "server-only";
import type { Transaction } from "firebase-admin/firestore";
import { SELLABLE_CONDITIONS } from "../model/low-stock";
import { stockDocId, type Condition } from "../model/schema";
import { num, readMany, type Data, type InventoryRefs } from "./refs";

export type StockKey = { productId: string; condition: Condition; locationId: string };

export type SellableChange = { productId: string; locationId: string; delta: number };

/**
 * Existencias agregadas (`stock/{producto}__{condición}__{ubicación}`) dentro de una transacción:
 * se leen todas al principio, se acumulan los cambios en memoria y se escriben al final.
 */
export class StockBook {
  private readonly deltas = new Map<string, StockKey & { delta: number }>();

  private constructor(private readonly current: Map<string, Data | null>) {}

  static async load(
    transaction: Transaction,
    r: InventoryRefs,
    keys: StockKey[],
  ): Promise<StockBook> {
    const ids = keys.map((key) => stockDocId(key.productId, key.condition, key.locationId));
    return new StockBook(await readMany(transaction, ids, r.stock));
  }

  qty(key: StockKey): number {
    const id = stockDocId(key.productId, key.condition, key.locationId);
    return num(this.current.get(id)?.qty) + (this.deltas.get(id)?.delta ?? 0);
  }

  add(key: StockKey, delta: number): void {
    if (delta === 0) return;
    const id = stockDocId(key.productId, key.condition, key.locationId);
    if (!this.current.has(id)) throw new Error(`StockBook: ${id} no se leyó antes`);
    const entry = this.deltas.get(id) ?? { ...key, delta: 0 };
    entry.delta += delta;
    this.deltas.set(id, entry);
  }

  move(from: StockKey, to: StockKey, qty: number): void {
    this.add(from, -qty);
    this.add(to, qty);
  }

  /**
   * Cuánto cambió lo vendible (buen estado + con detalle) de cada producto y ubicación en esta
   * operación (Fase 24, D-24.3). Después de la transacción, `checkLowStock` ve si cruzó su mínimo.
   */
  sellableChanges(): SellableChange[] {
    const changes = new Map<string, SellableChange>();
    for (const entry of this.deltas.values()) {
      if (entry.delta === 0 || !SELLABLE_CONDITIONS.includes(entry.condition)) continue;
      const id = `${entry.productId}__${entry.locationId}`;
      const change = changes.get(id) ?? {
        productId: entry.productId,
        locationId: entry.locationId,
        delta: 0,
      };
      change.delta += entry.delta;
      changes.set(id, change);
    }
    return [...changes.values()].filter((change) => change.delta !== 0);
  }

  flush(transaction: Transaction, r: InventoryRefs, now: number): void {
    for (const [id, entry] of this.deltas) {
      if (entry.delta === 0) continue;
      transaction.set(r.stock(id), {
        productId: entry.productId,
        condition: entry.condition,
        locationId: entry.locationId,
        qty: num(this.current.get(id)?.qty) + entry.delta,
        updatedAt: now,
      });
    }
  }
}
