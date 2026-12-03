import { z } from "zod";
import type { PaymentMethod, PointChargeStatus } from "@/entities/sale/model/schema";
import type { NormalizedPayment } from "./provider";

/**
 * Terminal Point Smart por ubicación (Fase 21, D-21.2): `paymentTerminals/{locationId}`. La lee la
 * gente de la ubicación (para enseñar "Cobrar con terminal"); la escribe sólo el servidor.
 */
export const paymentTerminalSchema = z.object({
  locationId: z.string(),
  provider: z.string(),
  terminalId: z.string(),
  label: z.string().nullable().default(null),
  operatingMode: z.string().nullable().default(null),
  storeId: z.string().nullable().default(null),
  posId: z.string().nullable().default(null),
  linkedAt: z.number(),
  linkedByName: z.string().nullable().default(null),
});
export type PaymentTerminal = z.infer<typeof paymentTerminalSchema>;

export function parsePaymentTerminal(
  locationId: string,
  data: Record<string, unknown> | null | undefined,
): PaymentTerminal | null {
  if (!data) return null;
  const parsed = paymentTerminalSchema.safeParse({ ...data, locationId });
  return parsed.success ? parsed.data : null;
}

/** Lo que dura un cobro en la terminal (Mercado Pago vence la orden a los 15 minutos). */
export const POINT_CHARGE_TTL_MS = 15 * 60 * 1000;

/** Lo que se le dice a quien cobra (D-21.1). */
export const POINT_SMART_ONLY =
  "Sólo funciona con terminales Point Smart (1 y 2) de Mercado Pago. Point Air, Mini y Plus no se conectan a sistemas.";

/** Modo en que la terminal acepta cobros de Runa ("punto de venta"). */
export const TERMINAL_PDV_MODE = "PDV";

export const TERMINAL_MODE_LABELS: Record<string, string> = {
  PDV: "Punto de venta (conectada)",
  STANDALONE: "Normal (sola)",
  SELF_SERVICE: "Autoservicio",
  UNDEFINED: "Sin configurar",
};

export function terminalModeLabel(mode: string | null): string {
  return mode ? (TERMINAL_MODE_LABELS[mode] ?? mode) : "Sin configurar";
}

/**
 * Nombre corto de la terminal: Mercado Pago la llama `MODELO__SERIE` (`NEWLAND_N950__N950NCB8012`).
 * Se enseña "Point Smart · …8012" para reconocerla por los últimos dígitos de la etiqueta.
 */
export function terminalLabel(terminalId: string): string {
  const [model = "", serial = ""] = terminalId.split("__");
  const tail = serial ? serial.slice(-4) : terminalId.slice(-4);
  const smart = /N950|SMART|FAKE/i.test(model) ? "Point Smart" : "Terminal";
  return `${smart} · …${tail}`;
}

export const POINT_CHARGE_STATUS_LABELS: Record<PointChargeStatus, string> = {
  waiting: "Esperando en la terminal",
  check_terminal: "Revisa la terminal",
  approved: "Pagado en la terminal",
  rejected: "La terminal rechazó el pago",
  cancelled: "Cobro cancelado",
  expired: "El cobro venció en la terminal",
};

/**
 * Estado del cobro según lo que dice el proveedor de la orden. `null` = no cambia (pendiente sin
 * detalle).
 */
export function pointChargeStatusFor(
  payment: Pick<NormalizedPayment, "status" | "providerStatus">,
): PointChargeStatus {
  switch (payment.status) {
    case "approved":
    case "refunded":
    case "charged_back":
      return "approved";
    case "rejected":
      return "rejected";
    case "cancelled":
      return payment.providerStatus === "expired" ? "expired" : "cancelled";
    default:
      return payment.providerStatus === "action_required" ? "check_terminal" : "waiting";
  }
}

/**
 * Con qué método queda el abono de la terminal (D-21.6): tarjeta, salvo que en la terminal hayan
 * pagado con QR o saldo de Mercado Pago ("En línea").
 */
export function terminalPaymentMethod(method: string | null): PaymentMethod {
  if (!method) return "card";
  return /card|fake/i.test(method) ? "card" : "online";
}

export const POINT_PAYMENT_BY_NAME = "Mercado Pago Point";
