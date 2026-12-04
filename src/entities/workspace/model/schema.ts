import { z } from "zod";
import {
  parseFeatureOverrides,
  parseFeaturePilots,
} from "@/entities/feature-flags/model/feature-flags";
import { workspaceThemeSchema } from "./theme";

/**
 * Estados de una bodega (D-1.3). `pending`: recién creada, espera aprobación del super admin
 * (D-9). `active`: operando. `suspended`: bloqueada por el super admin; cae con todo lo que cuelga
 * de ella (puntos, empleados dentro de esa bodega, tienda). Suspender no borra nada.
 *
 * Sólo el servidor (`POST /api/admin/workspaces/{wid}/status`) cambia el estado y sus sellos;
 * `firestore.rules` lo prohíbe a cualquier cliente.
 */
export const WORKSPACE_STATUSES = ["pending", "active", "suspended"] as const;
export type WorkspaceStatus = (typeof WORKSPACE_STATUSES)[number];

export const WORKSPACE_STATUS_LABELS: Record<WorkspaceStatus, string> = {
  pending: "En revisión",
  active: "Activa",
  suspended: "Suspendida",
};

export const workspaceSchema = z.object({
  workspaceId: z.string().min(1),
  ownerId: z.string().min(1),
  name: z.string().min(1).max(80),
  username: z.string().min(1),
  status: z.enum(WORKSPACE_STATUSES),
  settings: z.record(z.unknown()),
  /** Marca (Fase 13). La pone `POST /api/workspace/theme`; no existe hasta la primera vez. */
  theme: workspaceThemeSchema.optional(),
  /** Banderas propias (Fase 15, D-15.1). Sólo las escribe el super admin por
   * `/api/admin/workspaces/{wid}/features`; sin llave = hereda la global. */
  featureOverrides: z
    .unknown()
    .optional()
    .transform((value) => parseFeatureOverrides(value)),
  /** Banderas en las que la bodega es piloto (Fase 18, D-18.1). Sólo las escribe el super admin
   * por la misma ruta; el dueño no puede agregarse solo. */
  featurePilots: z
    .unknown()
    .optional()
    .transform((value) => parseFeaturePilots(value)),
  /**
   * Cambios de nombre y enlace ya usados (Ajustes 5). Sólo lo escribe el servidor; el super admin
   * puede renombrar sin gastarlo o reponerlo.
   */
  /** Correos de campaña al mes (Fase 25, D-25.5). Lo pone el super admin; 0 = apagadas. */
  campaignMonthlyLimit: z.number().int().min(0).default(0).catch(0),
  identityChangeCount: z.number().int().min(0).default(0),
  identityChangedAt: z.number().nullable().default(null),
  createdAt: z.number(),
  /** Último cambio del dueño (nombre, ajustes). Lo que cambia el servidor lleva su propio sello. */
  updatedAt: z.number().optional(),
  approvedAt: z.number().nullable(),
  approvedBy: z.string().nullable(),
  suspendedAt: z.number().nullable(),
  suspendedBy: z.string().nullable(),
  suspendedReason: z.string().nullable(),
});

export type Workspace = z.infer<typeof workspaceSchema>;

/** Acciones del super admin sobre una bodega y el estado al que llevan. */
export const WORKSPACE_STATUS_ACTIONS = ["approve", "suspend", "reactivate"] as const;
export type WorkspaceStatusAction = (typeof WORKSPACE_STATUS_ACTIONS)[number];

/**
 * Transición permitida por acción. Una acción fuera de lugar (aprobar una bodega ya activa,
 * reactivar una que nunca se suspendió) es un error del llamador, no un no-op silencioso: el
 * servidor responde 409 y la UI no ofrece el botón.
 */
export const WORKSPACE_TRANSITIONS: Record<
  WorkspaceStatusAction,
  { from: readonly WorkspaceStatus[]; to: WorkspaceStatus }
> = {
  approve: { from: ["pending"], to: "active" },
  suspend: { from: ["pending", "active"], to: "suspended" },
  reactivate: { from: ["suspended"], to: "active" },
};

export function nextWorkspaceStatus(
  current: WorkspaceStatus,
  action: WorkspaceStatusAction,
): WorkspaceStatus | null {
  const transition = WORKSPACE_TRANSITIONS[action];
  return transition.from.includes(current) ? transition.to : null;
}

/** Estado con el que nace una bodega según el flag global `requireWorkspaceApproval` (D-9). La
 * regla de `firestore.rules` hace la misma cuenta contra `appConfig/featureFlags`. */
export function initialWorkspaceStatus(requireWorkspaceApproval: boolean): WorkspaceStatus {
  return requireWorkspaceApproval ? "pending" : "active";
}

export function buildNewWorkspace(input: {
  uid: string;
  username: string;
  name: string;
  status: WorkspaceStatus;
  now?: number;
}): Omit<
  Workspace,
  | "featureOverrides"
  | "featurePilots"
  | "identityChangeCount"
  | "identityChangedAt"
  | "campaignMonthlyLimit"
> {
  return {
    workspaceId: input.uid,
    ownerId: input.uid,
    name: input.name,
    username: input.username,
    status: input.status,
    settings: {},
    createdAt: input.now ?? Date.now(),
    approvedAt: null,
    approvedBy: null,
    suspendedAt: null,
    suspendedBy: null,
    suspendedReason: null,
  };
}
