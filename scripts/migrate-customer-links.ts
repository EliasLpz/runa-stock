/**
 * Séptima tanda: un cliente puede comprar en varias ubicaciones. Antes la ficha del Directorio
 * traía una sola (`customerLocationId`) y sus datos de cliente; ahora cada ubicación tiene su
 * vínculo `customerLinks/{loc}__{personId}` y la ficha guarda la lista (`customerLocationIds`).
 *
 * Por cada ficha cliente crea el vínculo que falte con los datos y el descuento que tenía, le pone
 * la lista y, a toda ficha con teléfono, su `phoneKey` (con la que el alta de un punto reconoce a
 * la misma persona). Un vínculo que ya existe no se toca, así que correrlo dos veces no duplica.
 * Correr después de `migrate:people` si la bodega viene de antes de Ajustes 3.
 *
 *   npm run migrate:customer-links            # simulacro
 *   npm run migrate:customer-links -- --write # escribe
 */
import { getAdminFirestore } from "@/shared/api/firebase-admin";
import { phoneKey } from "@/shared/lib/phone";

type Data = Record<string, unknown>;

const text = (value: unknown) => (typeof value === "string" && value.trim() ? value : null);

function locationsOf(data: Data): string[] {
  if (Array.isArray(data.customerLocationIds)) {
    return data.customerLocationIds.filter((id): id is string => typeof id === "string");
  }
  const legacy = text(data.customerLocationId);
  return legacy ? [legacy] : [];
}

async function main() {
  const write = process.argv.includes("--write");
  const db = getAdminFirestore();
  if (!db) throw new Error("Sin NEXT_PUBLIC_FIREBASE_PROJECT_ID no hay bodegas que migrar.");
  const workspaces = await db.collection("workspaces").listDocuments();
  let links = 0;
  let people = 0;
  for (const workspace of workspaces) {
    const docs = (await workspace.collection("people").get()).docs;
    const existing = new Set(
      (await workspace.collection("customerLinks").listDocuments()).map((ref) => ref.id),
    );
    for (const document of docs) {
      const data = document.data();
      const locations = data.customer === true ? locationsOf(data) : [];
      const patch: Data = {};
      const key = phoneKey(text(data.phone));
      if (key && data.phoneKey !== key) patch.phoneKey = key;
      if (data.customer === true && !Array.isArray(data.customerLocationIds)) {
        patch.customerLocationIds = locations;
      }
      for (const locationId of locations) {
        const id = `${locationId}__${document.id}`;
        if (existing.has(id)) continue;
        existing.add(id);
        links += 1;
        if (write) {
          await workspace
            .collection("customerLinks")
            .doc(id)
            .set({
              personId: document.id,
              locationId,
              name: text(data.name) ?? "Sin nombre",
              phone: text(data.phone),
              email: text(data.email),
              address: text(data.address),
              location: data.location ?? null,
              notes: text(data.notes),
              discountPct: typeof data.discountPct === "number" ? data.discountPct : null,
              discountReason: text(data.discountReason),
              createdAt: typeof data.createdAt === "number" ? data.createdAt : Date.now(),
              createdBy: text(data.createdBy),
              updatedAt: null,
              archivedAt: typeof data.archivedAt === "number" ? data.archivedAt : null,
            });
        }
      }
      if (Object.keys(patch).length > 0) {
        people += 1;
        if (write) await document.ref.update(patch);
      }
    }
  }
  console.log(
    `${write ? "Creados" : "Se crearían"} ${links} vínculos de cliente; ${people} fichas ${write ? "actualizadas" : "por actualizar"}.`,
  );
  if (!write && links + people > 0) console.log("Vuelve a correrlo con --write para escribirlos.");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
