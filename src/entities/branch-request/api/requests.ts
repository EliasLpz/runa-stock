import {
  addDoc,
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
  where,
  type DocumentData,
} from "firebase/firestore";
import { firestore } from "@/shared/api/firebase";
import { branchRequestSchema, type BranchRequest, type BranchRequestInput } from "../model/schema";

export const REQUESTS_PAGE_SIZE = 200;

function requestsRef(workspaceId: string) {
  return collection(firestore, "workspaces", workspaceId, "branchRequests");
}

function millis(value: unknown): number | null {
  if (typeof value === "number") return value;
  if (value && typeof value === "object" && "toMillis" in value) {
    return (value as { toMillis: () => number }).toMillis();
  }
  return null;
}

export function parseBranchRequest(
  id: string,
  data: DocumentData | undefined,
): BranchRequest | null {
  if (!data) return null;
  const parsed = branchRequestSchema.safeParse({
    ...data,
    id,
    // Recién creada, `serverTimestamp` llega pendiente: cuenta como ahora.
    createdAt: millis(data.createdAt) ?? Date.now(),
    updatedAt: millis(data.updatedAt),
    answeredAt: millis(data.answeredAt),
  });
  return parsed.success ? parsed.data : null;
}

/** Solicitudes de un punto, o de todos (`branchId` null: la principal). Más nuevas primero. */
export function subscribeBranchRequests(
  workspaceId: string,
  branchId: string | null,
  onChange: (requests: BranchRequest[]) => void,
  onError: (error: Error) => void,
): () => void {
  const base = requestsRef(workspaceId);
  return onSnapshot(
    branchId
      ? query(
          base,
          where("branchId", "==", branchId),
          orderBy("createdAt", "desc"),
          limit(REQUESTS_PAGE_SIZE),
        )
      : query(base, orderBy("createdAt", "desc"), limit(REQUESTS_PAGE_SIZE)),
    (snapshot) =>
      onChange(
        snapshot.docs
          .map((document) => parseBranchRequest(document.id, document.data()))
          .filter((request): request is BranchRequest => request !== null),
      ),
    onError,
  );
}

export function subscribeBranchRequest(
  workspaceId: string,
  requestId: string,
  onChange: (request: BranchRequest | null) => void,
  onError: (error: Error) => void,
): () => void {
  return onSnapshot(
    doc(requestsRef(workspaceId), requestId),
    (snapshot) => onChange(parseBranchRequest(snapshot.id, snapshot.data())),
    onError,
  );
}

/** El punto pide (las reglas validan que sea su punto y la forma). */
export async function createBranchRequest(
  workspaceId: string,
  input: BranchRequestInput & {
    branchId: string;
    branchName: string;
    createdBy: string;
    createdByName: string | null;
  },
): Promise<string> {
  const ref = await addDoc(requestsRef(workspaceId), {
    branchId: input.branchId,
    branchName: input.branchName,
    type: input.type,
    lines: input.type === "restock" ? input.lines : [],
    text: input.text,
    status: "open",
    answer: null,
    answeredByName: null,
    answeredAt: null,
    transferId: null,
    createdBy: input.createdBy,
    createdByName: input.createdByName,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  return ref.id;
}

/** La principal contesta o dice que no se surte. */
export function answerBranchRequest(
  workspaceId: string,
  requestId: string,
  input: { status: "answered" | "declined"; answer: string; byName: string | null },
): Promise<void> {
  return updateDoc(doc(requestsRef(workspaceId), requestId), {
    status: input.status,
    answer: input.answer,
    answeredByName: input.byName,
    answeredAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
}
