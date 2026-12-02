import { z } from "zod";

/**
 * Datos de pago por ubicación (Fase 17, D-17.1): `workspaces/{wid}/paymentDetails/{locationId}`.
 * Cada ubicación publica los suyos (CLABE, tarjeta para depósito, link propio) y el cliente los ve
 * en el seguimiento de su ticket cuando el punto ya lo convirtió en venta o cotización con saldo.
 * Runa Stock no recibe, no retiene y no verifica nada (D-P5, D-17.10).
 *
 * Los escribe sólo el servidor (`/api/payment-details`): así la CLABE se valida con su dígito
 * verificador también del lado seguro y el estado "sí/no" para el dueño (D-17.3) queda en
 * `paymentStatus/{locationId}`, sin la CLABE.
 */

export const CLABE_LENGTH = 18;
const CLABE_WEIGHTS = [3, 7, 1] as const;

/** Quita espacios y guiones: la gente copia la CLABE como `002 010 0777…`. */
export function normalizeDigits(value: string): string {
  return value.replace(/[\s-]/g, "");
}

/**
 * CLABE de 18 dígitos con dígito verificador (Banxico): cada uno de los 17 primeros por 3, 7, 1
 * (en ciclo), módulo 10 de cada producto, suma; el verificador es `(10 - suma mod 10) mod 10`.
 * Un dígito mal y el dinero se va a otra cuenta (o rebota): se rechaza al guardar (D-17.5).
 */
export function isValidClabe(value: string): boolean {
  const clabe = normalizeDigits(value);
  if (!/^\d{18}$/.test(clabe)) return false;
  let sum = 0;
  for (let index = 0; index < CLABE_LENGTH - 1; index += 1) {
    sum += (Number(clabe[index]) * CLABE_WEIGHTS[index % 3]!) % 10;
  }
  return (10 - (sum % 10)) % 10 === Number(clabe[CLABE_LENGTH - 1]);
}

/** `002010077777777771` → `•••• 7771` (para mostrarla sin exponerla toda). */
export function maskDigits(value: string | null): string | null {
  if (!value) return null;
  const digits = normalizeDigits(value);
  return `•••• ${digits.slice(-4)}`;
}

/** `002010077777777771` → `002 010 07777777777 1` (banco, plaza, cuenta, verificador). */
export function formatClabe(value: string): string {
  const clabe = normalizeDigits(value);
  if (clabe.length !== CLABE_LENGTH) return clabe;
  return `${clabe.slice(0, 3)} ${clabe.slice(3, 6)} ${clabe.slice(6, 17)} ${clabe.slice(17)}`;
}

/** `4152313812345678` → `4152 3138 1234 5678`. */
export function formatCardNumber(value: string): string {
  return normalizeDigits(value).replace(/(\d{4})(?=\d)/g, "$1 ");
}

export const PAYMENT_HOLDER_MAX = 80;
export const PAYMENT_BANK_MAX = 60;
export const PAYMENT_LINK_MAX = 300;
export const PAYMENT_INSTRUCTIONS_MAX = 300;

const optionalText = (max: number, message: string) =>
  z
    .string()
    .trim()
    .max(max, message)
    .transform((value) => (value ? value : null));

/** Lo que captura el admin de la ubicación (formulario y cuerpo de `/api/payment-details`). */
export const paymentDetailsInputSchema = z
  .object({
    enabled: z.boolean(),
    holder: optionalText(PAYMENT_HOLDER_MAX, `Máximo ${PAYMENT_HOLDER_MAX} caracteres`),
    bank: optionalText(PAYMENT_BANK_MAX, `Máximo ${PAYMENT_BANK_MAX} caracteres`),
    clabe: z
      .string()
      .transform(normalizeDigits)
      .refine((value) => value === "" || /^\d{18}$/.test(value), "La CLABE lleva 18 dígitos")
      .refine(
        (value) => value === "" || isValidClabe(value),
        "Esa CLABE no es válida: revisa los dígitos (el último es de verificación)",
      )
      .transform((value) => (value ? value : null)),
    cardNumber: z
      .string()
      .transform(normalizeDigits)
      .refine((value) => value === "" || /^\d{15,19}$/.test(value), "La tarjeta lleva 16 dígitos")
      .transform((value) => (value ? value : null)),
    payLinkUrl: z
      .string()
      .trim()
      .max(PAYMENT_LINK_MAX, `Máximo ${PAYMENT_LINK_MAX} caracteres`)
      .refine(
        (value) => value === "" || /^https:\/\/[^\s]+\.[^\s]+$/i.test(value),
        "El link debe empezar con https://",
      )
      .transform((value) => (value ? value : null)),
    instructions: optionalText(
      PAYMENT_INSTRUCTIONS_MAX,
      `Máximo ${PAYMENT_INSTRUCTIONS_MAX} caracteres`,
    ),
  })
  .superRefine((value, context) => {
    if (!value.enabled) return;
    if (!value.holder) {
      context.addIssue({
        code: "custom",
        path: ["holder"],
        message: "Escribe a nombre de quién está la cuenta",
      });
    }
    if (!value.clabe && !value.cardNumber && !value.payLinkUrl) {
      context.addIssue({
        code: "custom",
        path: ["clabe"],
        message: "Pon al menos una CLABE, una tarjeta o un link de pago",
      });
    }
  });
export type PaymentDetailsFormInput = z.input<typeof paymentDetailsInputSchema>;
export type PaymentDetailsInput = z.output<typeof paymentDetailsInputSchema>;

export const paymentDetailsSchema = z.object({
  locationId: z.string(),
  enabled: z.boolean().default(false),
  holder: z.string().nullable().default(null),
  bank: z.string().nullable().default(null),
  clabe: z.string().nullable().default(null),
  cardNumber: z.string().nullable().default(null),
  payLinkUrl: z.string().nullable().default(null),
  instructions: z.string().nullable().default(null),
  updatedAt: z.number().nullable().default(null),
  updatedByName: z.string().nullable().default(null),
});
export type PaymentDetails = z.infer<typeof paymentDetailsSchema>;

export function parsePaymentDetails(
  locationId: string,
  data: Record<string, unknown> | undefined | null,
): PaymentDetails | null {
  if (!data) return null;
  const parsed = paymentDetailsSchema.safeParse({ ...data, locationId });
  return parsed.success ? parsed.data : null;
}

/** ¿Tiene algo que el cliente pueda usar para pagar? */
export function hasPaymentMethod(
  details: Pick<PaymentDetails, "clabe" | "cardNumber" | "payLinkUrl"> | null,
): boolean {
  return Boolean(details && (details.clabe || details.cardNumber || details.payLinkUrl));
}

/**
 * `paymentStatus/{locationId}`: lo único que ve el dueño de un punto ajeno (D-17.3). Desde la
 * Fase 18 también dice si la ubicación cobra en línea (D-P7), sin cuenta, correo ni montos.
 */
export const paymentStatusSchema = z.object({
  enabled: z.boolean().default(false),
  onlineEnabled: z.boolean().default(false),
  updatedAt: z.number().nullable().default(null),
});
export type PaymentStatus = z.infer<typeof paymentStatusSchema>;

export function parsePaymentStatus(data: Record<string, unknown> | undefined | null) {
  if (!data) return null;
  const parsed = paymentStatusSchema.safeParse(data);
  return parsed.success ? parsed.data : null;
}

// ------------------------------------------------------------------ seguimiento (D-17.4)

/** Lo que el seguimiento sabe de la venta o cotización ligada al ticket. */
/** Enlace de cobro en línea vigente de la venta o cotización (Fase 18), lo que ve el cliente. */
export type LinkedCheckout = {
  provider: string;
  url: string;
  amountCents: number;
  expiresAt: number;
};

export type LinkedCharge =
  | {
      kind: "sale";
      status: "completed" | "cancelled";
      totalCents: number;
      paidCents: number;
      checkout?: LinkedCheckout | null;
    }
  | {
      kind: "quotation";
      status: "draft" | "sent" | "approved" | "rejected";
      totalCents: number;
      paidCents: number;
      checkout?: LinkedCheckout | null;
    };

/**
 * "Pagar $X en línea" en el seguimiento (Fase 18): con la bandera, la bodega activa, el ticket
 * vivo, saldo por cobrar y un enlace que no ha vencido. Nunca por más del saldo.
 */
export function onlinePayVisibility(input: {
  flagEnabled: boolean;
  workspaceActive: boolean;
  ticketCancelled: boolean;
  charge: LinkedCharge | null;
  /** Por omisión, ahora (el seguimiento se arma en cada petición). */
  now?: number;
}): LinkedCheckout | null {
  const { flagEnabled, workspaceActive, ticketCancelled, charge } = input;
  const now = input.now ?? Date.now();
  if (!flagEnabled || !workspaceActive || ticketCancelled) return null;
  const balance = chargeBalanceCents(charge);
  const checkout = charge?.checkout ?? null;
  if (!balance || !checkout || checkout.expiresAt <= now) return null;
  if (checkout.amountCents > balance) return null;
  return checkout;
}

/**
 * Saldo que se le puede cobrar al cliente: el de la venta (completada) o el de la cotización ya
 * enviada o aprobada. Un borrador todavía no lo revisó el punto (D-P2) y una cancelada o rechazada
 * no se cobra. `null` = no hay nada que cobrar todavía.
 */
export function chargeBalanceCents(charge: LinkedCharge | null): number | null {
  if (!charge) return null;
  const open =
    charge.kind === "sale"
      ? charge.status === "completed"
      : charge.status === "sent" || charge.status === "approved";
  if (!open) return null;
  return Math.max(0, charge.totalCents - charge.paidCents);
}

/**
 * D-17.4: el cliente ve los datos de pago sólo con la bandera encendida (global y de la bodega),
 * la bodega activa, los datos encendidos con algún medio, el ticket vivo y una venta o cotización
 * ligada con saldo. Con saldo en 0 el seguimiento dice "Pagado" en su lugar.
 */
export type PaymentVisibility =
  | { show: "none" }
  | { show: "paid"; totalCents: number }
  | { show: "details"; balanceCents: number; details: PaymentDetails };

export function paymentVisibility(input: {
  flagEnabled: boolean;
  workspaceActive: boolean;
  ticketCancelled: boolean;
  details: PaymentDetails | null;
  charge: LinkedCharge | null;
}): PaymentVisibility {
  const { flagEnabled, workspaceActive, ticketCancelled, details, charge } = input;
  if (!flagEnabled || !workspaceActive || ticketCancelled) return { show: "none" };
  const balance = chargeBalanceCents(charge);
  if (balance === null || !charge) return { show: "none" };
  if (balance === 0) return { show: "paid", totalCents: charge.totalCents };
  if (!details?.enabled || !hasPaymentMethod(details)) return { show: "none" };
  return { show: "details", balanceCents: balance, details };
}
