export {
  createCustomer,
  parseCustomer,
  setCustomerArchived,
  subscribeCustomers,
  updateCustomer,
} from "./api/customers";
export { useCustomers } from "./lib/useCustomers";
export {
  customerDiscountLabel,
  customerInputSchema,
  customerSchema,
  hasCustomerDiscount,
} from "./model/schema";
export type { Customer, CustomerInput } from "./model/schema";
export { CustomerSelect } from "./ui/CustomerSelect";
