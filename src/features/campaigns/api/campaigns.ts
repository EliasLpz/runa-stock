import type { AnnouncementInput, CampaignContent } from "@/entities/campaign";
import { authedFetch } from "@/shared/api/authed-fetch";

function post<T>(path: string, body: Record<string, unknown>) {
  return authedFetch<T>(path, { method: "POST", body: JSON.stringify(body) });
}

export type CampaignPreview = { recipients: number; limit: number; remaining: number };
export type CampaignResult = CampaignPreview & { id: string; sent: number; failed: number };

/** Prende o apaga las promociones de un cliente (cuando él lo pidió). */
export function setCustomerMarketing(input: {
  workspaceId: string;
  linkId: string;
  optIn: boolean;
}) {
  return post<{ linkId: string; optIn: boolean }>("/api/customers/marketing", input);
}

/** A cuántos iría la campaña y cuánto queda del tope del mes. */
export function previewCampaign(input: {
  workspaceId: string;
  locationId: string;
  content: CampaignContent;
}) {
  return post<CampaignPreview>("/api/campaigns", { ...input, dryRun: true });
}

export function sendCampaign(input: {
  workspaceId: string;
  locationId: string;
  content: CampaignContent;
}) {
  return post<CampaignResult>("/api/campaigns", { ...input, dryRun: false });
}

/** Super admin: a cuántos llegaría una novedad por audiencia. */
export function countAnnouncementRecipients() {
  return authedFetch<{ owners: number; admins: number }>("/api/admin/announcements");
}

export function sendAnnouncement(input: AnnouncementInput) {
  return post<{ id: string; recipients: number; sent: number; failed: number }>(
    "/api/admin/announcements",
    input,
  );
}

/** Super admin: la novedad sólo a su propio correo, para revisarla antes de mandarla. */
export function sendAnnouncementTest(input: AnnouncementInput) {
  return post<{ to: string; id: string }>("/api/admin/announcements", { ...input, test: true });
}

/** Super admin: tope mensual de correos de campaña de una bodega (0 = apagadas). */
export function setCampaignLimit(workspaceId: string, limit: number) {
  return post<{ limit: number }>(
    `/api/admin/workspaces/${encodeURIComponent(workspaceId)}/campaign-limit`,
    { limit },
  );
}
