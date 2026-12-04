import "server-only";
import type { Firestore } from "firebase-admin/firestore";
import type { WorkspaceActor } from "@/entities/member/server";
import { canEditMessages } from "./model/access";
import { messageSettingsToDoc, type MessageSettingsInput } from "./model/schema";

/** Punto de entrada **sólo de servidor** de los textos de WhatsApp (FIX-2018): Admin SDK. */
export { messageSettingsInputSchema } from "./model/schema";

/** Mismo criterio que los datos de pago: rol propio en la ubicación, el dueño no manda en un punto. */
export function canActorEditMessages(actor: WorkspaceActor, locationId: string): boolean {
  const suspended = actor.suspendedLocations.includes(locationId);
  const role = actor.isOwner ? "admin" : suspended ? null : (actor.access[locationId] ?? null);
  return canEditMessages({ locationId, isOwner: actor.isOwner, role });
}

export async function saveMessageSettings(
  db: Firestore,
  input: {
    workspaceId: string;
    locationId: string;
    messages: MessageSettingsInput;
    actorName: string | null;
  },
): Promise<void> {
  await db
    .collection("workspaces")
    .doc(input.workspaceId)
    .collection("messageSettings")
    .doc(input.locationId)
    .set({
      ...messageSettingsToDoc(input.messages),
      updatedAt: Date.now(),
      updatedByName: input.actorName ? input.actorName.slice(0, 80) : null,
    });
}
