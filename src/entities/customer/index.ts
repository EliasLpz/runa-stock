export {
  customerLinksApi,
  registerCustomer,
  setCustomerArchived,
  subscribeCustomers,
  syncCustomerLinks,
  updateCustomer,
} from "./api/customers";
export type { RegisterCustomerResult } from "./api/customers";
export { useCustomers } from "./lib/useCustomers";
export {
  CUSTOMER_LINKS_COLLECTION,
  customerDiscountLabel,
  customerInputSchema,
  customerLinkId,
  customerLinkSchema,
  hasCustomerDiscount,
  parseCustomerLink,
} from "./model/schema";
export type { Customer, CustomerInput, CustomerLink } from "./model/schema";
