import { doc, onSnapshot, type Unsubscribe } from "firebase/firestore";
import { firestore } from "@/shared/api/firebase";
import { memberSchema, type Member } from "../model/schema";

/** Mi membresía en una bodega ajena (`null` si no existe o no pasa el esquema). */
export function subscribeMyMembership(
  workspaceId: string,
  uid: string,
  onChange: (member: Member | null) => void,
  onError: (error: Error) => void,
): Unsubscribe {
  return onSnapshot(
    doc(firestore, "workspaces", workspaceId, "members", uid),
    (snapshot) => {
      const parsed = memberSchema.safeParse({ ...snapshot.data(), uid });
      onChange(snapshot.exists() && parsed.success ? parsed.data : null);
    },
    onError,
  );
}
