import { authedFetch } from "@/shared/api/authed-fetch";
import { createWorkspaceSubcollectionApi } from "@/shared/api/firestore";
import {
  parseMessageSettings,
  type MessageSettings,
  type MessageSettingsInput,
} from "../model/schema";

const settingsApi = createWorkspaceSubcollectionApi<Record<string, unknown>>("messageSettings");

/** Los textos de una ubicación (D-20.4): los lee toda su gente; sin documento, `null`. */
export function subscribeMessageSettings(
  workspaceId: string,
  locationId: string,
  onChange: (settings: MessageSettings | null) => void,
  onError: (error: Error) => void,
): () => void {
  return settingsApi.subscribeDoc(
    workspaceId,
    locationId,
    (item) => onChange(parseMessageSettings(locationId, item)),
    onError,
  );
}

/** Los guarda el servidor (sólo el admin de esa ubicación). */
export async function saveMessageSettings(input: {
  workspaceId: string;
  locationId: string;
  messages: MessageSettingsInput;
}): Promise<void> {
  await authedFetch("/api/message-settings", { method: "POST", body: JSON.stringify(input) });
}
