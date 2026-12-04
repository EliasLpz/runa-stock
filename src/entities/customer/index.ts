export {
  customerLinksApi,
  registerCustomer,
  setCustomerArchived,
  subscribeCustomerLink,
  subscribeCustomers,
  syncCustomerLinks,
  updateCustomer,
} from "./api/customers";
export type { RegisterCustomerResult } from "./api/customers";
export { useCustomerLink, useCustomers } from "./lib/useCustomers";
export { CustomerContactCard } from "./ui/CustomerContactCard";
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
export {
  MARKETING_OPT_OUT_LABELS,
  marketingEmail,
  marketingStatus,
  parseCustomerMarketing,
  teamCanOptIn,
} from "./model/marketing";
export type { CustomerMarketing, MarketingStatus } from "./model/marketing";
