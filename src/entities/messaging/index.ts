export { saveMessageSettings, subscribeMessageSettings } from "./api/message-settings";
export { useMessageSettings } from "./lib/useMessageSettings";
export { canEditMessages } from "./model/access";
export {
  messageSettingsInputSchema,
  messageSettingsToDoc,
  parseMessageSettings,
} from "./model/schema";
export type { MessageSettings, MessageSettingsInput } from "./model/schema";
export {
  DEFAULT_MESSAGES,
  MAX_MESSAGE_LENGTH,
  MESSAGE_KIND_HINTS,
  MESSAGE_KIND_LABELS,
  MESSAGE_KINDS,
  MESSAGE_VARIABLES,
  renderMessage,
  sampleValues,
} from "./model/templates";
export type { MessageKind, MessageValues, MessageVariable } from "./model/templates";
