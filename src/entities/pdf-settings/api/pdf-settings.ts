import { doc, getDoc, setDoc } from "firebase/firestore";
import { firestore } from "@/shared/api/firebase";
import { createWorkspaceSubcollectionApi } from "@/shared/api/firestore";
import { toNullableText } from "@/shared/lib/text";
import {
  parsePdfSettings,
  PDF_SETTINGS_DOC_ID,
  pdfConditionSchema,
  type PdfCondition,
  type PdfConditionInput,
  type PdfSettings,
  type PdfSettingsInput,
} from "../model/schema";

const settingsApi = createWorkspaceSubcollectionApi<Record<string, unknown>>("pdfSettings");
const conditionsApi = createWorkspaceSubcollectionApi<Record<string, unknown>>("pdfConditions");

export function subscribePdfSettings(
  workspaceId: string,
  onChange: (settings: PdfSettings) => void,
  onError: (error: Error) => void,
): () => void {
  return settingsApi.subscribeDoc(
    workspaceId,
    PDF_SETTINGS_DOC_ID,
    (item) => onChange(parsePdfSettings(item)),
    onError,
  );
}

/** Lectura única al generar un documento: no hace falta tenerla en vivo. */
export async function getPdfSettings(workspaceId: string): Promise<PdfSettings> {
  const snapshot = await getDoc(
    doc(firestore, "workspaces", workspaceId, "pdfSettings", PDF_SETTINGS_DOC_ID),
  );
  return parsePdfSettings(snapshot.data());
}

export async function savePdfSettings(workspaceId: string, input: PdfSettingsInput) {
  await setDoc(doc(firestore, "workspaces", workspaceId, "pdfSettings", PDF_SETTINGS_DOC_ID), {
    businessName: toNullableText(input.businessName),
    phone: toNullableText(input.phone),
    email: toNullableText(input.email)?.toLowerCase() ?? null,
    address: toNullableText(input.address),
    website: toNullableText(input.website),
    taxId: toNullableText(input.taxId)?.toUpperCase() ?? null,
    footer: toNullableText(input.footer),
    validDays: Number(input.validDays),
    showLogo: input.showLogo,
    taxPct: Number(input.taxPct),
    watermarkEnabled: input.watermarkEnabled,
    watermarkText: toNullableText(input.watermarkText),
    updatedAt: Date.now(),
  });
}

export function parsePdfCondition(id: string, data: Record<string, unknown>): PdfCondition | null {
  const parsed = pdfConditionSchema.safeParse({ ...data, id });
  return parsed.success ? parsed.data : null;
}

export function subscribePdfConditions(
  workspaceId: string,
  onChange: (conditions: PdfCondition[]) => void,
  onError: (error: Error) => void,
): () => void {
  return conditionsApi.subscribe(
    workspaceId,
    (items) =>
      onChange(
        items
          .map(({ id, ...data }) => parsePdfCondition(id, data))
          .filter((condition): condition is PdfCondition => condition !== null)
          .sort((a, b) => a.createdAt - b.createdAt),
      ),
    onError,
  );
}

function toDoc(input: PdfConditionInput) {
  return {
    title: input.title.trim(),
    body: input.body.trim(),
    category: input.category,
    defaultOn: input.defaultOn,
  };
}

export function createPdfCondition(workspaceId: string, input: PdfConditionInput) {
  return conditionsApi.create(workspaceId, { ...toDoc(input), archivedAt: null });
}

export function updatePdfCondition(workspaceId: string, id: string, input: PdfConditionInput) {
  return conditionsApi.update(workspaceId, id, { ...toDoc(input), updatedAt: Date.now() });
}

export function setPdfConditionArchived(workspaceId: string, id: string, archived: boolean) {
  return conditionsApi.update(workspaceId, id, {
    archivedAt: archived ? Date.now() : null,
    updatedAt: Date.now(),
  });
}
