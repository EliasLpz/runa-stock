/**
 * Ajustes 3: copia `customers`, `suppliers` y `contacts` de cada bodega a `people` (una ficha por
 * persona), **con el mismo id**, para que ventas, cotizaciones, compras, productos y reparaciones
 * (`repair:{id}`) sigan apuntando a la misma ficha. No borra las colecciones viejas: ya nadie las
 * lee y se pueden borrar a mano desde la consola cuando se compruebe.
 *
 * Sin `--write` sólo cuenta lo que haría. Una ficha que ya existe en `people` no se toca, así que
 * correrlo dos veces no duplica nada.
 *
 *   npm run migrate:people            # simulacro
 *   npm run migrate:people -- --write # escribe
 */
import { getAdminFirestore } from "@/shared/api/firebase-admin";

type Data = Record<string, unknown>;

const NO_ROLES = {
  customer: false,
  customerLocationId: null,
  discountPct: null,
  discountReason: null,
  supplier: false,
  supplierType: null,
  contactPerson: null,
  manager: false,
  partner: false,
};

const text = (value: unknown) => (typeof value === "string" && value.trim() ? value : null);

function common(data: Data) {
  return {
    name: text(data.name) ?? "Sin nombre",
    phone: text(data.phone),
    email: text(data.email),
    address: text(data.address),
    notes: text(data.notes),
    createdAt: typeof data.createdAt === "number" ? data.createdAt : Date.now(),
    createdBy: text(data.createdBy),
    updatedAt: typeof data.updatedAt === "number" ? data.updatedAt : null,
    archivedAt: typeof data.archivedAt === "number" ? data.archivedAt : null,
  };
}

const FROM: Record<string, (data: Data) => Data> = {
  customers: (data) => ({
    ...NO_ROLES,
    ...common(data),
    customer: true,
    customerLocationId: text(data.locationId) ?? "main",
    discountPct: typeof data.discountPct === "number" ? data.discountPct : null,
    discountReason: text(data.discountReason),
  }),
  suppliers: (data) => ({
    ...NO_ROLES,
    ...common(data),
    supplier: true,
    supplierType: data.type === "repair" ? "repair" : "vendor",
    contactPerson: text(data.contact),
  }),
  contacts: (data) => ({
    ...NO_ROLES,
    ...common(data),
    manager: data.role === "manager",
    partner: data.role === "partner",
  }),
};

async function main() {
  const write = process.argv.includes("--write");
  const db = getAdminFirestore();
  if (!db) throw new Error("Sin NEXT_PUBLIC_FIREBASE_PROJECT_ID no hay bodegas que migrar.");
  const workspaces = await db.collection("workspaces").listDocuments();
  let copied = 0;
  let skipped = 0;
  for (const workspace of workspaces) {
    const existing = new Set(
      (await workspace.collection("people").listDocuments()).map((ref) => ref.id),
    );
    for (const [collection, convert] of Object.entries(FROM)) {
      const docs = (await workspace.collection(collection).get()).docs;
      for (const document of docs) {
        if (existing.has(document.id)) {
          skipped += 1;
          continue;
        }
        existing.add(document.id);
        copied += 1;
        if (write) {
          await workspace.collection("people").doc(document.id).set(convert(document.data()));
        }
      }
      if (docs.length > 0) console.log(`${workspace.id}/${collection}: ${docs.length}`);
    }
  }
  console.log(
    `${write ? "Copiadas" : "Se copiarían"} ${copied} fichas; ${skipped} ya existían en people.`,
  );
  if (!write && copied > 0) console.log("Vuelve a correrlo con --write para escribirlas.");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
