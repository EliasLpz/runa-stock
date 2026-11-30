export {
  LOCATION_ROLE_DESCRIPTIONS,
  LOCATION_ROLE_LABELS,
  LOCATION_ROLES,
  locationKind,
  MAIN_LOCATION_ID,
} from "./model/location";
export type { LocationAccess, LocationId, LocationKind, LocationRole } from "./model/location";
export { useActiveLocation, useActiveLocationStore } from "./model/active-location-store";
export type { LocationOption } from "./model/active-location-store";
