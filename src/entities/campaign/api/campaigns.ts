import { collection, doc, limit, onSnapshot, orderBy, query, where } from "firebase/firestore";
import { firestore } from "@/shared/api/firebase";
import { announcementSchema, type Announcement } from "../model/announcement";
import { campaignSchema, type Campaign } from "../model/campaign";

export const CAMPAIGN_HISTORY_LIMIT = 20;

/** Últimas campañas de una ubicación (sólo su admin, Fase 25). */
export function subscribeCampaigns(
  workspaceId: string,
  locationId: string,
  onChange: (campaigns: Campaign[]) => void,
  onError: (error: Error) => void,
): () => void {
  return onSnapshot(
    query(
      collection(firestore, "workspaces", workspaceId, "campaigns"),
      where("locationId", "==", locationId),
      orderBy("createdAt", "desc"),
      limit(CAMPAIGN_HISTORY_LIMIT),
    ),
    (snapshot) =>
      onChange(
        snapshot.docs.flatMap((document) => {
          const parsed = campaignSchema.safeParse({ ...document.data(), id: document.id });
          return parsed.success ? [parsed.data] : [];
        }),
      ),
    onError,
  );
}

/** Cuántos correos de campaña lleva la bodega en el mes (`campaignUsage/{AAAA-MM}`). */
export function subscribeCampaignUsage(
  workspaceId: string,
  month: string,
  onChange: (count: number) => void,
  onError: (error: Error) => void,
): () => void {
  return onSnapshot(
    doc(firestore, "workspaces", workspaceId, "campaignUsage", month),
    (snapshot) => onChange(Number(snapshot.data()?.count ?? 0)),
    onError,
  );
}

/** Novedades enviadas (sólo el super admin). */
export function subscribeAnnouncements(
  onChange: (announcements: Announcement[]) => void,
  onError: (error: Error) => void,
): () => void {
  return onSnapshot(
    query(collection(firestore, "platformAnnouncements"), orderBy("createdAt", "desc"), limit(20)),
    (snapshot) =>
      onChange(
        snapshot.docs.flatMap((document) => {
          const parsed = announcementSchema.safeParse({ ...document.data(), id: document.id });
          return parsed.success ? [parsed.data] : [];
        }),
      ),
    onError,
  );
}
