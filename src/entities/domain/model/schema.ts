import { z } from "zod";

/**
 * Dominio propio de una bodega (Fase 14, D-14.1): `domains/{hostname}` → bodega. Sólo lo escribe
 * el super admin; el ruteo (`src/proxy.ts`) sólo hace caso a los `active`.
 */
export const DOMAIN_STATUSES = ["pending", "active", "disabled"] as const;
export type DomainStatus = (typeof DOMAIN_STATUSES)[number];

export const DOMAIN_STATUS_LABELS: Record<DomainStatus, string> = {
  pending: "Configurando",
  active: "Activo",
  disabled: "Apagado",
};

/** Las tres altas manuales por dominio (§6 del plan, `docs/RUNBOOK-PRODUCCION.md`). */
export const DOMAIN_CHECKLIST = ["appHosting", "authDomain", "recaptcha"] as const;
export type DomainChecklistKey = (typeof DOMAIN_CHECKLIST)[number];

export const DOMAIN_CHECKLIST_LABELS: Record<DomainChecklistKey, string> = {
  appHosting: "Dominio conectado en App Hosting (DNS y certificado)",
  authDomain: "Agregado a Auth → Dominios autorizados",
  recaptcha: "Agregado a la clave de reCAPTCHA de App Check",
};

/** `CDR.com:443` → `cdr.com`. Sólo letras, números, guiones y puntos; si no, `null`. */
export function normalizeHostname(value: string): string | null {
  const host = value
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/[/?#].*$/, "")
    .replace(/:\d+$/, "")
    .replace(/\.$/, "");
  return /^(?=.{3,253}$)[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/.test(
    host,
  )
    ? host
    : null;
}

export const domainSchema = z.object({
  hostname: z.string().min(3),
  workspaceId: z.string().min(1),
  status: z.enum(DOMAIN_STATUSES),
  checklist: z
    .object(
      Object.fromEntries(
        DOMAIN_CHECKLIST.map((key) => [key, z.boolean().default(false)]),
      ) as Record<DomainChecklistKey, z.ZodDefault<z.ZodBoolean>>,
    )
    .default({}),
  note: z.string().max(500).nullable().default(null),
  createdAt: z.number(),
  updatedAt: z.number(),
});
export type Domain = z.infer<typeof domainSchema>;

/** ¿Se puede encender? Con las tres altas hechas; antes el dominio daría error de login. */
export function checklistComplete(domain: Pick<Domain, "checklist">): boolean {
  return DOMAIN_CHECKLIST.every((key) => domain.checklist[key]);
}
