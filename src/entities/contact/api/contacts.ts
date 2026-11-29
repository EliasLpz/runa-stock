import { createWorkspaceSubcollectionApi } from "@/shared/api/firestore";
import { toNullableText } from "@/shared/lib/text";
import { contactSchema, type Contact, type ContactInput } from "../model/schema";

const api = createWorkspaceSubcollectionApi<Record<string, unknown>>("contacts");

export function parseContact(id: string, data: Record<string, unknown>): Contact | null {
  const parsed = contactSchema.safeParse({ ...data, id });
  return parsed.success ? parsed.data : null;
}

/** Contactos de la bodega (los lee y edita el admin de la bodega principal). */
export function subscribeContacts(
  workspaceId: string,
  onChange: (contacts: Contact[]) => void,
  onError: (error: Error) => void,
): () => void {
  return api.subscribe(
    workspaceId,
    (items) =>
      onChange(
        items
          .map(({ id, ...data }) => parseContact(id, data))
          .filter((contact): contact is Contact => contact !== null)
          .sort((a, b) => a.name.localeCompare(b.name, "es")),
      ),
    onError,
  );
}

function toDoc(input: ContactInput) {
  return {
    name: input.name.trim(),
    role: input.role,
    phone: toNullableText(input.phone),
    email: toNullableText(input.email)?.toLowerCase() ?? null,
    address: toNullableText(input.address),
    notes: toNullableText(input.notes),
  };
}

export function createContact(workspaceId: string, input: ContactInput): Promise<string> {
  return api.create(workspaceId, { ...toDoc(input), archivedAt: null });
}

export function updateContact(
  workspaceId: string,
  contactId: string,
  input: ContactInput,
): Promise<void> {
  return api.update(workspaceId, contactId, { ...toDoc(input), updatedAt: Date.now() });
}

export function setContactArchived(
  workspaceId: string,
  contactId: string,
  archived: boolean,
): Promise<void> {
  return api.update(workspaceId, contactId, {
    archivedAt: archived ? Date.now() : null,
    updatedAt: Date.now(),
  });
}
