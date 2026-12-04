"use client";

import { useSubscription } from "@/shared/hooks/useSubscription";
import {
  subscribeAnnouncements,
  subscribeCampaigns,
  subscribeCampaignUsage,
} from "../api/campaigns";
import type { Announcement } from "../model/announcement";
import type { Campaign } from "../model/campaign";

const NO_CAMPAIGNS: Campaign[] = [];
const NO_ANNOUNCEMENTS: Announcement[] = [];

export function useCampaigns(workspaceId: string | null, locationId: string | null) {
  const { data, isLoading } = useSubscription(
    workspaceId && locationId ? `workspaces/${workspaceId}/campaigns?loc=${locationId}` : null,
    (onChange, onError) =>
      subscribeCampaigns(workspaceId ?? "", locationId ?? "", onChange, onError),
    NO_CAMPAIGNS,
    "useCampaigns",
  );
  return { campaigns: data, isLoading };
}

export function useCampaignUsage(workspaceId: string | null, month: string) {
  const { data } = useSubscription(
    workspaceId ? `workspaces/${workspaceId}/campaignUsage/${month}` : null,
    (onChange, onError) => subscribeCampaignUsage(workspaceId ?? "", month, onChange, onError),
    0,
    "useCampaignUsage",
  );
  return data;
}

export function useAnnouncements(enabled: boolean) {
  const { data, isLoading } = useSubscription(
    enabled ? "platformAnnouncements" : null,
    subscribeAnnouncements,
    NO_ANNOUNCEMENTS,
    "useAnnouncements",
  );
  return { announcements: data, isLoading };
}
