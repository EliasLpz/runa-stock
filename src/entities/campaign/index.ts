export {
  CAMPAIGN_HISTORY_LIMIT,
  subscribeAnnouncements,
  subscribeCampaigns,
  subscribeCampaignUsage,
} from "./api/campaigns";
export { useAnnouncements, useCampaigns, useCampaignUsage } from "./lib/useCampaigns";
export {
  ANNOUNCEMENT_AUDIENCE_LABELS,
  ANNOUNCEMENT_AUDIENCES,
  ANNOUNCEMENT_MAX_POINTS,
  announcementEmailContent,
  announcementInputSchema,
  announcementWhatsAppText,
} from "./model/announcement";
export type { Announcement, AnnouncementAudience, AnnouncementInput } from "./model/announcement";
export {
  CAMPAIGN_BODY_MAX,
  CAMPAIGN_INACTIVE_DAYS,
  CAMPAIGN_INACTIVE_LABELS,
  CAMPAIGN_LIMIT_MAX,
  CAMPAIGN_SUBJECT_MAX,
  campaignContentSchema,
  campaignMonth,
  campaignParagraphs,
  parseCampaignLimit,
} from "./model/campaign";
export type { Campaign, CampaignContent, CampaignInactiveDays } from "./model/campaign";
