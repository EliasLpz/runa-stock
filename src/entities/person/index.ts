export {
  basePersonDoc,
  createPerson,
  discountDoc,
  NO_ROLES,
  parsePerson,
  PEOPLE_COLLECTION,
  peopleApi,
  setPersonArchived,
  subscribePeople,
  updatePerson,
} from "./api/people";
export { useManagers, usePeople } from "./lib/usePeople";
export {
  discountPctInputSchema,
  PERSON_ROLE_LABELS,
  PERSON_ROLES,
  personBaseInputSchema,
  personInputSchema,
  personLocationSchema,
  personRoleLabel,
  personRoles,
  personSchema,
  SUPPLIER_TYPE_LABELS,
  SUPPLIER_TYPES,
  toPersonInput,
} from "./model/schema";
export type {
  Person,
  PersonBaseInput,
  PersonInput,
  PersonLocation,
  PersonRole,
  SupplierType,
} from "./model/schema";
export { DirectoryPersonPicker } from "./ui/DirectoryPersonPicker";
