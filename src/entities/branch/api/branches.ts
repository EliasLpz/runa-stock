import {
  addDoc,
  collection,
  doc,
  onSnapshot,
  updateDoc,
  type Unsubscribe,
} from "firebase/firestore";
import { firestore } from "@/shared/api/firebase";
import { branchSchema, type Branch, type BranchInput } from "../model/schema";

function branchesRef(workspaceId: string) {
  return collection(firestore, "workspaces", workspaceId, "branches");
}

export function parseBranch(id: string, data: Record<string, unknown> | undefined): Branch | null {
  if (!data) return null;
  const parsed = branchSchema.safeParse({ ...data, id });
  return parsed.success ? parsed.data : null;
}

function toNullable(value: string): string | null {
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

/** Todos los puntos (sólo quien trabaja en la bodega principal puede listarlos). */
export function subscribeBranches(
  workspaceId: string,
  onChange: (branches: Branch[]) => void,
  onError: (error: Error) => void,
): Unsubscribe {
  return onSnapshot(
    branchesRef(workspaceId),
    (snapshot) =>
      onChange(
        snapshot.docs
          .map((document) => parseBranch(document.id, document.data()))
          .filter((branch): branch is Branch => branch !== null)
          .sort((a, b) => a.name.localeCompare(b.name, "es")),
      ),
    onError,
  );
}

/** Un punto por id (lo puede leer quien tenga acceso a ese punto). */
export function subscribeBranch(
  workspaceId: string,
  branchId: string,
  onChange: (branch: Branch | null) => void,
  onError: (error: Error) => void,
): Unsubscribe {
  return onSnapshot(
    doc(branchesRef(workspaceId), branchId),
    (snapshot) => onChange(parseBranch(snapshot.id, snapshot.data())),
    onError,
  );
}

function pctOrNull(value: string): number | null {
  return value.trim() === "" ? null : Number(value.trim());
}

export async function createBranch(workspaceId: string, input: BranchInput): Promise<string> {
  const ref = await addDoc(branchesRef(workspaceId), {
    name: input.name.trim(),
    managerId: toNullable(input.managerId),
    contactName: toNullable(input.contactName),
    phone: toNullable(input.phone),
    status: "active",
    defaultPaymentMode: input.defaultPaymentMode,
    defaultMarkupPct: null,
    defaultDiscountPct: pctOrNull(input.defaultDiscountPct),
    createdAt: Date.now(),
    archivedAt: null,
  });
  return ref.id;
}

export async function updateBranch(
  workspaceId: string,
  branchId: string,
  input: BranchInput,
): Promise<void> {
  await updateDoc(doc(branchesRef(workspaceId), branchId), {
    name: input.name.trim(),
    managerId: toNullable(input.managerId),
    contactName: toNullable(input.contactName),
    phone: toNullable(input.phone),
    defaultPaymentMode: input.defaultPaymentMode,
    defaultMarkupPct: null,
    defaultDiscountPct: pctOrNull(input.defaultDiscountPct),
    updatedAt: Date.now(),
  });
}
