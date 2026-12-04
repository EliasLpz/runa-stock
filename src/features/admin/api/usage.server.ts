import "server-only";
import type { Firestore } from "firebase-admin/firestore";
import type { getAdminStorageBucket } from "@/shared/api/firebase-admin";
import type { WorkspaceUsage } from "../model/usage";

type Bucket = NonNullable<ReturnType<typeof getAdminStorageBucket>>;

/** "AAAA-MM" del día en México (los ids de `emailUsage` son "AAAA-MM-DD" de México). */
function mexicoMonth(now: number): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Mexico_City",
    year: "numeric",
    month: "2-digit",
  }).format(new Date(now));
}

async function latest(
  db: Firestore,
  workspaceId: string,
  collection: string,
  field: string,
): Promise<number | null> {
  const snapshot = await db
    .collection("workspaces")
    .doc(workspaceId)
    .collection(collection)
    .orderBy(field, "desc")
    .limit(1)
    .get();
  const value = snapshot.docs[0]?.data()[field];
  return typeof value === "number" ? value : null;
}

async function count(db: Firestore, workspaceId: string, collection: string): Promise<number> {
  const snapshot = await db
    .collection("workspaces")
    .doc(workspaceId)
    .collection(collection)
    .count()
    .get();
  return snapshot.data().count;
}

/**
 * Actividad y uso de una bodega para Super admin (4-dic-2026, pedido de Elias). Firebase no cobra
 * por bodega, así que esto es un **estimado** de lo que pesa cada una: cuántos productos, ventas y
 * movimientos tiene, cuánto ocupan sus archivos y cuántos correos mandó en el mes. La última
 * actividad es lo más reciente entre un movimiento de inventario (recibir, asignar, vender…), una
 * venta y una cotización.
 */
export async function workspaceUsage(
  db: Firestore,
  bucket: Bucket | null,
  workspaceId: string,
  now: number,
): Promise<WorkspaceUsage> {
  const month = mexicoMonth(now);
  const [movementAt, saleAt, quotationAt, products, sales, movements, emails, storageBytes] =
    await Promise.all([
      latest(db, workspaceId, "stockMovements", "at"),
      latest(db, workspaceId, "sales", "createdAt"),
      latest(db, workspaceId, "quotations", "createdAt"),
      count(db, workspaceId, "products"),
      count(db, workspaceId, "sales"),
      count(db, workspaceId, "stockMovements"),
      db
        .collection("workspaces")
        .doc(workspaceId)
        .collection("emailUsage")
        .get()
        .then((snapshot) =>
          snapshot.docs
            .filter((document) => document.id.startsWith(month))
            .reduce((sum, document) => sum + Number(document.data().count ?? 0), 0),
        ),
      bucket
        ? bucket
            .getFiles({ prefix: `workspaces/${workspaceId}/` })
            .then(([files]) =>
              files.reduce((sum, file) => sum + Number(file.metadata?.size ?? 0), 0),
            )
        : Promise.resolve(null),
    ]);
  const times = [movementAt, saleAt, quotationAt].filter(
    (value): value is number => value !== null,
  );
  return {
    workspaceId,
    lastActivityAt: times.length > 0 ? Math.max(...times) : null,
    products,
    sales,
    movements,
    emailsThisMonth: emails,
    storageBytes,
  };
}
