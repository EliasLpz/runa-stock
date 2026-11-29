import { z } from "zod";
import { LOCATION_ROLES } from "@/entities/location";

/**
 * `workspaces/{wid}/members/{uid}`: una persona con acceso a una bodega ajena. El dueño no tiene
 * documento (es admin en todas sus ubicaciones). Lo escribe sólo el servidor.
 *
 * - `access`: ubicación → rol (lo leen las reglas con una sola lectura).
 * - `locationIds`: las mismas llaves en lista, para consultas y el selector.
 * - `workspaceStatus` y `suspendedLocations`: copias que el servidor mantiene al suspender la
 *   bodega (D-1.4) o un punto (D-2.6), para que las reglas no sumen lecturas.
 */
export const memberSchema = z.object({
  uid: z.string().min(1),
  email: z.string().nullable(),
  displayName: z.string().nullable(),
  status: z.literal("active"),
  access: z.record(z.enum(LOCATION_ROLES)),
  locationIds: z.array(z.string()),
  workspaceStatus: z.enum(["pending", "active", "suspended"]),
  suspendedLocations: z.array(z.string()),
  invitedBy: z.string().nullable(),
  joinedAt: z.number(),
  updatedAt: z.number().nullable().optional(),
});
export type Member = z.infer<typeof memberSchema>;

/** Vigencia de una invitación (D-2.5): un enlace filtrado semanas después no da acceso. */
export const INVITE_EXPIRY_DAYS = 7;
export const INVITE_EXPIRY_MS = INVITE_EXPIRY_DAYS * 24 * 60 * 60 * 1000;

/**
 * `invites/{wid}__{email}` (colección raíz): invitación pendiente. Es raíz y no subcolección
 * porque al aceptar se busca por correo entre todas las bodegas, y así basta el índice
 * automático de un campo (una consulta `collectionGroup` exigiría un índice desplegado aparte).
 */
export const inviteSchema = z.object({
  id: z.string().min(1),
  workspaceId: z.string().min(1),
  email: z.string().email(),
  access: z.record(z.enum(LOCATION_ROLES)),
  locationIds: z.array(z.string()),
  invitedBy: z.string(),
  invitedAt: z.number(),
  expiresAt: z.number(),
});
export type Invite = z.infer<typeof inviteSchema>;

export function inviteDocId(workspaceId: string, email: string): string {
  return `${workspaceId}__${email.trim().toLowerCase()}`;
}

export function isInviteExpired(invite: Pick<Invite, "expiresAt">, now = Date.now()): boolean {
  return now > invite.expiresAt;
}

/** Datos para invitar: correo y al menos una ubicación con su rol. */
export const inviteInputSchema = z.object({
  email: z.string().trim().toLowerCase().email("Correo inválido"),
  access: z
    .record(z.enum(LOCATION_ROLES))
    .refine((access) => Object.keys(access).length > 0, "Elige al menos una ubicación"),
});
export type InviteInput = z.infer<typeof inviteInputSchema>;
