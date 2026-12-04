import { z } from "zod";

/** Roles de PLATAFORMA (no de bodega). `admin` = super admin (Elias). Los roles dentro de una
 * bodega o un punto viven en `members/{uid}.access` (Fase 2). */
export const USER_ROLES = ["admin"] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const USER_STATUSES = ["active", "suspended"] as const;
export type UserStatus = (typeof USER_STATUSES)[number];

export const USER_STATUS_LABELS: Record<UserStatus, string> = {
  active: "Activa",
  suspended: "Suspendida",
};

/**
 * Caché de conveniencia de las bodegas AJENAS a las que esta cuenta pertenece. La escribe sólo el
 * servidor (al aceptar una invitación, al cambiar o quitar el acceso). La fuente de verdad del
 * acceso es `workspaces/{wid}/members/{uid}`; esto alimenta el selector de bodega y el aterrizaje
 * al iniciar sesión sin leer cada bodega.
 */
export const membershipSchema = z.object({
  workspaceId: z.string().min(1),
  workspaceName: z.string(),
  workspaceUsername: z.string(),
  status: z.literal("active"),
});
export type Membership = z.infer<typeof membershipSchema>;

export const userProfileSchema = z.object({
  uid: z.string().min(1),
  email: z.string().email().nullable(),
  username: z.string().min(1),
  displayName: z.string().nullable(),
  roles: z.array(z.enum(USER_ROLES)),
  status: z.enum(USER_STATUSES),
  /** Epoch ms de aceptación de Términos y Aviso de Privacidad. `null` bloquea el acceso
   * (`LegalAcceptanceGate`). */
  legalAcceptedAt: z.number().nullable(),
  /** Versión aceptada (`LEGAL_TERMS_VERSION`). Distinta de la vigente vuelve a pedir aceptación. */
  legalAcceptedVersion: z.string().nullable(),
  memberships: z.array(membershipSchema),
  createdAt: z.number(),
  suspendedAt: z.number().nullable(),
  suspendedReason: z.string().nullable(),
  /** Fase 19 (D-19.1): módulos que el super admin le apagó a esta cuenta, en todas sus bodegas.
   * Sólo lo escribe `/api/admin/users/{uid}/modules`; las reglas no dejan que el dueño lo toque.
   * Opcional para que el alta (`buildDefaultUserProfile`) no lo escriba. Se lee con
   * `parseBlockedModules` (entities/module-access). */
  blockedModules: z.array(z.string()).optional(),
  /** Motivo que ve la cuenta en la pantalla del módulo apagado (D-19.2). */
  blockedModulesNote: z.string().nullable().optional(),
  blockedModulesUpdatedAt: z.number().nullable().optional(),
  /** Fase 24 (D-24.6): avisos de existencia baja que quiere; se lee con `parseAlertPrefs`. Sólo lo
   * escribe `/api/account/alert-prefs`. */
  alertPrefs: z.unknown().optional(),
});

export type UserProfile = z.infer<typeof userProfileSchema>;

/**
 * Perfil con el que nace una cuenta. **Sin roles y `active`**: `firestore.rules` rechaza un alta
 * que traiga `roles` o un `status` distinto. El rol de super admin sólo lo pone el servidor
 * (`POST /api/account/bootstrap`) cuando el correo verificado coincide con `INITIAL_ADMIN_EMAIL`.
 */
export function buildDefaultUserProfile(input: {
  uid: string;
  email: string | null;
  username: string;
  displayName: string | null;
  now?: number;
}): UserProfile {
  return {
    uid: input.uid,
    email: input.email,
    username: input.username,
    displayName: input.displayName,
    roles: [],
    status: "active",
    legalAcceptedAt: null,
    legalAcceptedVersion: null,
    memberships: [],
    createdAt: input.now ?? Date.now(),
    suspendedAt: null,
    suspendedReason: null,
  };
}

export function isPlatformAdmin(profile: Pick<UserProfile, "roles"> | null | undefined): boolean {
  return profile?.roles.includes("admin") ?? false;
}
