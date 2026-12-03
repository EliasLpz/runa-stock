import type { Quotation } from "@/entities/quotation/model/schema";
import type { Sale } from "@/entities/sale/model/schema";

/**
 * Lo que la página pública puede enseñar (D-20.3): el documento como lo ve el cliente, sin quién
 * vendió o cobró, sin notas internas, sin el cliente del directorio ni el enlace de cobro. Mismo
 * tipo que el documento para reusar el PDF tal cual.
 */
export function publicSale(sale: Sale): Sale {
  return {
    ...sale,
    customerId: null,
    customerPhone: null,
    notes: null,
    soldBy: "",
    soldByName: null,
    payments: sale.payments.map((payment) => ({ ...payment, byName: null })),
    paymentAlert: null,
    onlineCheckout: null,
    pointCharge: null,
    refundLog: [],
    cancelledByName: null,
    cancelReason: null,
    shareToken: null,
    shareLog: [],
  };
}

export function publicQuotation(quotation: Quotation): Quotation {
  return {
    ...quotation,
    customerId: "",
    customerPhone: null,
    notes: null,
    payments: quotation.payments.map((payment) => ({ ...payment, byName: null })),
    paymentAlert: null,
    onlineCheckout: null,
    pointCharge: null,
    refundLog: [],
    ticketId: null,
    createdBy: "",
    createdByName: null,
    issuedByName: null,
    approvedByName: null,
    rejectedByName: null,
    rejectReason: null,
    shareToken: null,
    shareLog: [],
  };
}
