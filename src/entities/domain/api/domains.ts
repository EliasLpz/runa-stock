import {
  collection,
  doc,
  onSnapshot,
  setDoc,
  updateDoc,
  type Unsubscribe,
} from "firebase/firestore";
import { firestore } from "@/shared/api/firebase";
import {
  domainSchema,
  type Domain,
  type DomainChecklistKey,
  type DomainStatus,
} from "../model/schema";

/** Todos los dominios. Sólo el super admin puede leerlos (`firestore.rules`). */
export function subscribeDomains(
  onChange: (domains: Domain[]) => void,
  onError: (error: Error) => void,
): Unsubscribe {
  return onSnapshot(
    collection(firestore, "domains"),
    (snapshot) =>
      onChange(
        snapshot.docs
          .map((document) => domainSchema.safeParse({ ...document.data(), hostname: document.id }))
          .flatMap((parsed) => (parsed.success ? [parsed.data] : []))
          .sort((a, b) => a.hostname.localeCompare(b.hostname)),
      ),
    onError,
  );
}

/** Alta: nace "Configurando" con las tres altas manuales por hacer. */
export async function createDomain(input: {
  hostname: string;
  workspaceId: string;
  note: string | null;
}): Promise<void> {
  const now = Date.now();
  await setDoc(doc(firestore, "domains", input.hostname), {
    hostname: input.hostname,
    workspaceId: input.workspaceId,
    status: "pending",
    checklist: { appHosting: false, authDomain: false, recaptcha: false },
    note: input.note,
    createdAt: now,
    updatedAt: now,
  });
}

export async function updateDomain(
  hostname: string,
  patch: { status?: DomainStatus; checklist?: Record<DomainChecklistKey, boolean> },
): Promise<void> {
  await updateDoc(doc(firestore, "domains", hostname), { ...patch, updatedAt: Date.now() });
}
