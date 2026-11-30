import "server-only";
import type { Firestore } from "firebase-admin/firestore";
import { InventoryError, text, type Data } from "@/entities/inventory/server";
import { MAIN_LOCATION_ID } from "@/entities/location";
import { phoneKey } from "@/shared/lib/phone";
import { serverNow } from "@/shared/lib/server-clock";
import { toNullableText } from "@/shared/lib/text";
import { CUSTOMER_LINKS_COLLECTION, customerLinkId, type CustomerInput } from "./model/schema";

export type RegisterCustomerInput = {
  workspaceId: string;
  locationId: string;
  /** Ficha elegida del Directorio (sólo el admin de la principal; la ruta lo revisa). */
  personId: string | null;
  input: CustomerInput;
  actorUid: string;
};

export type RegisterCustomerResult = { customerId: string; linked: boolean; name: string };

function refs(db: Firestore, workspaceId: string) {
  const root = db.collection("workspaces").doc(workspaceId);
  return {
    people: root.collection("people"),
    person: (id: string) => root.collection("people").doc(id),
    branch: (id: string) => root.collection("branches").doc(id),
    link: (locationId: string, personId: string) =>
      root.collection(CUSTOMER_LINKS_COLLECTION).doc(customerLinkId(locationId, personId)),
  };
}

/** Datos del vínculo tal como se capturaron en esta ubicación (sin el nombre). */
function linkData(input: CustomerInput) {
  const pct = input.discountPct.trim();
  return {
    phone: toNullableText(input.phone),
    email: toNullableText(input.email)?.toLowerCase() ?? null,
    address: toNullableText(input.address),
    location: input.location ?? null,
    notes: toNullableText(input.notes),
    discountPct: pct === "" ? null : Number(pct),
    discountReason: pct === "" ? null : toNullableText(input.discountReason),
  };
}

/** Ficha viva del Directorio con ese teléfono, si la hay. Primero por la llave normalizada; las
 * fichas de antes de la séptima tanda no la tienen y se buscan por el texto exacto. */
async function findByPhone(db: Firestore, workspaceId: string, phone: string) {
  const r = refs(db, workspaceId);
  const key = phoneKey(phone);
  if (!key) return null;
  const alive = (docs: FirebaseFirestore.QueryDocumentSnapshot[]) =>
    docs.find((snapshot) => !snapshot.data().archivedAt) ?? null;
  const byKey = alive((await r.people.where("phoneKey", "==", key).limit(5).get()).docs);
  if (byKey) return byKey.id;
  const exact = alive((await r.people.where("phone", "==", phone.trim()).limit(5).get()).docs);
  return exact?.id ?? null;
}

/**
 * Alta de un cliente en una ubicación (séptima tanda). Si la persona ya está en el Directorio
 * (elegida por el admin o reconocida por su teléfono) no se duplica: se le suma esta ubicación con
 * el nombre de su ficha y los datos que se capturaron aquí. Si ya era cliente aquí, se regresa
 * tal cual (desarchivado si estaba archivado).
 */
export async function registerCustomer(
  db: Firestore,
  request: RegisterCustomerInput,
): Promise<RegisterCustomerResult> {
  const { workspaceId, locationId, input, actorUid } = request;
  const r = refs(db, workspaceId);
  const matchedId =
    request.personId ??
    (input.phone.trim() ? await findByPhone(db, workspaceId, input.phone) : null);

  return db.runTransaction(async (transaction) => {
    const now = serverNow();
    if (locationId !== MAIN_LOCATION_ID && !(await transaction.get(r.branch(locationId))).exists) {
      throw new InventoryError(404, "El punto no existe");
    }
    if (matchedId) {
      const personSnapshot = await transaction.get(r.person(matchedId));
      const person = personSnapshot.data() as Data | undefined;
      if (!personSnapshot.exists || !person || person.archivedAt) {
        throw new InventoryError(404, "Esa ficha del Directorio no existe o está archivada");
      }
      const name = text(person.name) ?? "Cliente";
      const linkRef = r.link(locationId, matchedId);
      const link = await transaction.get(linkRef);
      const ids = Array.isArray(person.customerLocationIds)
        ? (person.customerLocationIds as unknown[]).filter(
            (id): id is string => typeof id === "string",
          )
        : typeof person.customerLocationId === "string"
          ? [person.customerLocationId]
          : [];
      if (!ids.includes(locationId) || person.customer !== true) {
        transaction.update(r.person(matchedId), {
          customer: true,
          customerLocationIds: [...new Set([...ids, locationId])],
          updatedAt: now,
        });
      }
      if (link.exists) {
        if (link.data()?.archivedAt) {
          transaction.update(linkRef, { archivedAt: null, name, updatedAt: now });
        }
      } else {
        transaction.set(linkRef, {
          personId: matchedId,
          locationId,
          name,
          ...linkData(input),
          createdAt: now,
          createdBy: actorUid,
          archivedAt: null,
        });
      }
      return { customerId: matchedId, linked: request.personId === null, name };
    }

    const personRef = r.people.doc();
    const name = input.name.trim();
    const data = linkData(input);
    transaction.set(personRef, {
      name,
      phone: data.phone,
      phoneKey: phoneKey(data.phone),
      email: data.email,
      address: data.address,
      location: data.location,
      notes: null,
      customer: true,
      customerLocationIds: [locationId],
      supplier: false,
      supplierType: null,
      contactPerson: null,
      manager: false,
      partner: false,
      createdAt: now,
      createdBy: actorUid,
      archivedAt: null,
    });
    transaction.set(r.link(locationId, personRef.id), {
      personId: personRef.id,
      locationId,
      name,
      ...data,
      createdAt: now,
      createdBy: actorUid,
      archivedAt: null,
    });
    return { customerId: personRef.id, linked: false, name };
  });
}
