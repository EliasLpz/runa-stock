import "server-only";
import type { DocumentData, Firestore } from "firebase-admin/firestore";
import { notifyLowStock } from "@/entities/push/server";
import { renderEmail, type EmailBrand } from "@/shared/api/email/layout";
import { logger } from "@/shared/lib/logger";
import {
  crossedLow,
  lowStockMinimum,
  parseAlertPrefs,
  parseStockAlertSettings,
  SELLABLE_CONDITIONS,
} from "../model/low-stock";
import { isStockLocation, stockDocId } from "../model/schema";
import { num, text } from "./refs";
import type { SellableChange, StockBook } from "./stock";

/**
 * El correo de la mañana de una ubicación (D-24.5). Lo usan el cron y la prueba de Super admin, para
 * que la prueba sea idéntica al de verdad.
 */
export function lowStockDigestEmail(input: {
  brand: EmailBrand;
  where: string;
  rows: Array<{ productName: string; qty: number; min: number }>;
  url: string;
}) {
  const count = input.rows.length;
  return {
    subject: `Se está acabando en ${input.where}`,
    ...renderEmail({
      brand: input.brand,
      preheader: `${count} producto${count === 1 ? "" : "s"} en su mínimo en ${input.where}`,
      title: `Se está acabando en ${input.where}`,
      paragraphs: [
        count === 1
          ? "Este producto llegó a su mínimo y no se ha resurtido:"
          : `Estos ${count} productos llegaron a su mínimo y no se han resurtido:`,
      ],
      rows: input.rows.map((row) => ({
        label: row.productName,
        value: row.qty <= 0 ? `Agotado (mín. ${row.min})` : `Quedan ${row.qty} (mín. ${row.min})`,
      })),
      cta: { label: "Ver existencias", url: input.url },
      footnote:
        "Te llegó porque eres admin de esta ubicación. El mínimo de cada producto se cambia en Existencias y este correo se apaga en Inicio → Se está acabando.",
    }),
  };
}

/** `lowStockAlerts/{wid}__{loc}__{producto}`: lo que cruzó y espera el correo del día (D-24.5). */
export function lowStockAlertId(workspaceId: string, locationId: string, productId: string) {
  return `${workspaceId}__${locationId}__${productId}`;
}

/**
 * Después de una operación que movió existencias (Fase 24, D-24.3): por cada producto y ubicación
 * cuyo vendible bajó, lee lo que quedó y, si cruzó su mínimo, deja la alerta para el correo y avisa
 * por push. Nunca lanza: un aviso no tumba una venta.
 */
export async function checkLowStock(
  db: Firestore,
  workspaceId: string,
  changes: SellableChange[],
  now = Date.now(),
): Promise<number> {
  const down = changes.filter((change) => change.delta < 0 && isStockLocation(change.locationId));
  if (down.length === 0) return 0;
  try {
    const root = db.collection("workspaces").doc(workspaceId);
    const locations = [...new Set(down.map((change) => change.locationId))];
    const settings = new Map(
      await Promise.all(
        locations.map(
          async (locationId) =>
            [
              locationId,
              parseStockAlertSettings(
                (await root.collection("stockAlertSettings").doc(locationId).get()).data(),
              ),
            ] as const,
        ),
      ),
    );
    let crossed = 0;
    for (const change of down) {
      const min = lowStockMinimum(settings.get(change.locationId), change.productId);
      if (min <= 0) continue;
      const rows = await Promise.all(
        SELLABLE_CONDITIONS.map((condition) =>
          root
            .collection("stock")
            .doc(stockDocId(change.productId, condition, change.locationId))
            .get(),
        ),
      );
      const after = rows.reduce((sum, row) => sum + num(row.data()?.qty), 0);
      const before = after - change.delta;
      if (!crossedLow(before, after, min)) continue;
      crossed += 1;
      const product = (await root.collection("products").doc(change.productId).get()).data();
      const productName = text(product?.name) ?? "Producto";
      await db
        .collection("lowStockAlerts")
        .doc(lowStockAlertId(workspaceId, change.locationId, change.productId))
        .set({
          workspaceId,
          locationId: change.locationId,
          productId: change.productId,
          productName,
          qty: after,
          min,
          at: now,
          emailedAt: null,
        });
      await notifyLowStock(db, workspaceId, {
        locationId: change.locationId,
        productId: change.productId,
        productName,
        qty: after,
        at: now,
      });
    }
    return crossed;
  } catch (error) {
    logger.ignored("inventory.checkLowStock", error, "un aviso de existencia baja no tumba nada");
    return 0;
  }
}

/**
 * Corre una operación de inventario y, al terminar, revisa los mínimos (D-24.3). La operación
 * llama `track(stock)` junto a cada `stock.flush`: si la transacción se reintenta, cuenta la
 * última vuelta.
 */
export async function withLowStockCheck<T>(
  db: Firestore,
  workspaceId: string,
  run: (track: (stock: StockBook) => void) => Promise<T>,
): Promise<T> {
  let changes: SellableChange[] = [];
  const result = await run((stock) => {
    changes = stock.sellableChanges();
  });
  await checkLowStock(db, workspaceId, changes);
  return result;
}

type AlertRow = { id: string; data: DocumentData };

/**
 * Correo diario de lo que se está acabando (Fase 24, D-24.5). Junta las alertas sin correo por
 * bodega y ubicación, quita las que ya se resurtieron y manda una lista al admin de esa ubicación
 * (en la principal, también al dueño). Lo llama `/api/cron/low-stock` desde Cloud Scheduler.
 */
export async function sendLowStockDigests(
  db: Firestore,
  deps: {
    send: (input: {
      workspaceId: string;
      locationId: string;
      to: string;
      uid: string;
      where: string;
      slug: string;
      rows: Array<{ productName: string; qty: number; min: number }>;
    }) => Promise<boolean>;
    now?: number;
  },
): Promise<{ groups: number; emails: number; resolved: number }> {
  const now = deps.now ?? Date.now();
  const pending = await db
    .collection("lowStockAlerts")
    .where("emailedAt", "==", null)
    .limit(1000)
    .get();
  const groups = new Map<string, AlertRow[]>();
  for (const doc of pending.docs) {
    const data = doc.data();
    const key = `${String(data.workspaceId)}|${String(data.locationId)}`;
    groups.set(key, [...(groups.get(key) ?? []), { id: doc.id, data }]);
  }
  let emails = 0;
  let resolved = 0;
  for (const [key, alerts] of groups) {
    const [workspaceId = "", locationId = ""] = key.split("|");
    try {
      const root = db.collection("workspaces").doc(workspaceId);
      const [workspace, settingsDoc, branch] = await Promise.all([
        root.get(),
        root.collection("stockAlertSettings").doc(locationId).get(),
        locationId === "main" ? null : root.collection("branches").doc(locationId).get(),
      ]);
      const ws = workspace.data();
      const settings = parseStockAlertSettings(settingsDoc.data());
      // Lo que sigue bajo (o en) su mínimo ahora mismo; lo resurtido ya no se manda.
      const rows: Array<{ productName: string; qty: number; min: number }> = [];
      for (const alert of alerts) {
        const productId = String(alert.data.productId);
        const min = lowStockMinimum(settings, productId);
        const stock = await Promise.all(
          SELLABLE_CONDITIONS.map((condition) =>
            root
              .collection("stock")
              .doc(stockDocId(productId, condition, locationId))
              .get(),
          ),
        );
        const qty = stock.reduce((sum, row) => sum + num(row.data()?.qty), 0);
        if (min > 0 && qty <= min) {
          rows.push({ productName: String(alert.data.productName ?? "Producto"), qty, min });
        } else resolved += 1;
      }
      if (ws?.status === "active" && rows.length > 0) {
        const members = await root.collection("members").get();
        const uids = new Set<string>();
        if (locationId === "main") uids.add(String(ws.ownerId ?? workspaceId));
        for (const member of members.docs) {
          const data = member.data();
          const access = (data.access ?? {}) as Record<string, unknown>;
          const suspended = Array.isArray(data.suspendedLocations) ? data.suspendedLocations : [];
          if (
            data.status === "active" &&
            data.workspaceStatus !== "suspended" &&
            access[locationId] === "admin" &&
            !suspended.includes(locationId)
          ) {
            uids.add(member.id);
          }
        }
        const where =
          locationId === "main"
            ? "la bodega principal"
            : (text(branch?.data()?.name) ?? "tu punto");
        rows.sort((a, b) => a.qty - b.qty || a.productName.localeCompare(b.productName, "es"));
        for (const uid of uids) {
          const user = (await db.collection("users").doc(uid).get()).data();
          const email = text(user?.email);
          if (!email || parseAlertPrefs(user?.alertPrefs).lowStockEmail === false) continue;
          if (
            await deps.send({
              workspaceId,
              locationId,
              to: email,
              uid,
              where,
              slug: String(ws.username ?? workspaceId),
              rows,
            })
          ) {
            emails += 1;
          }
        }
      }
      const batch = db.batch();
      for (const alert of alerts) {
        batch.update(db.collection("lowStockAlerts").doc(alert.id), { emailedAt: now });
      }
      await batch.commit();
    } catch (error) {
      logger.serverError("inventory.sendLowStockDigests", error, { workspaceId, locationId });
    }
  }
  return { groups: groups.size, emails, resolved };
}
