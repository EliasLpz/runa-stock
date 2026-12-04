import { z } from "zod";
import type { Condition } from "./schema";

/**
 * Alertas de existencia baja (Fase 24, D-24.1 a D-24.3). Sin I/O: el mínimo de cada producto en una
 * ubicación y cuándo una operación lo cruzó.
 */

/** Lo que se puede vender sin arreglarlo antes (D-24.2; Nuevo desde la Fase 26). */
export const SELLABLE_CONDITIONS: readonly Condition[] = ["new", "good", "detail"];

/** Sin mínimo propio, un producto "se está acabando" con esto o menos (lo de antes de la 1.8). */
export const DEFAULT_LOW_STOCK_MIN = 3;
export const MAX_LOW_STOCK_MIN = 9_999;

/** `stockAlertSettings/{locationId}`: mínimos por producto. `0` = no avisar de ese producto. */
export const stockAlertSettingsSchema = z.object({
  minimums: z.record(z.string(), z.number().int().min(0).max(MAX_LOW_STOCK_MIN)).catch({}),
});
export type StockAlertSettings = z.infer<typeof stockAlertSettingsSchema>;

export function parseStockAlertSettings(data: unknown): StockAlertSettings {
  const parsed = stockAlertSettingsSchema.safeParse(data ?? {});
  return parsed.success ? parsed.data : { minimums: {} };
}

/** El mínimo de un producto: el propio o el de siempre. */
export function lowStockMinimum(
  settings: StockAlertSettings | null | undefined,
  productId: string,
): number {
  const own = settings?.minimums[productId];
  return typeof own === "number" ? own : DEFAULT_LOW_STOCK_MIN;
}

/** ¿Está en su mínimo o abajo? Con mínimo 0 nunca (no se avisa). */
export function isLow(qty: number, min: number): boolean {
  return min > 0 && qty <= min;
}

/** ¿La operación lo cruzó hacia abajo? Antes arriba del mínimo, ahora en él o abajo (D-24.3). */
export function crossedLow(before: number, after: number, min: number): boolean {
  return min > 0 && before > min && after <= min;
}

/** Cuánto pedir al surtir (D-24.7): lo que falta para llegar al doble del mínimo, al menos 1. */
export function restockQty(qty: number, min: number): number {
  return Math.max(1, min * 2 - Math.max(0, qty));
}

/** Preferencias de aviso de cada persona (`users/{uid}.alertPrefs`, D-24.6). */
export const alertPrefsSchema = z.object({
  lowStockPush: z.boolean().default(true),
  lowStockEmail: z.boolean().default(true),
});
export type AlertPrefs = z.infer<typeof alertPrefsSchema>;

export function parseAlertPrefs(data: unknown): AlertPrefs {
  const parsed = alertPrefsSchema.safeParse(data ?? {});
  return parsed.success ? parsed.data : { lowStockPush: true, lowStockEmail: true };
}
