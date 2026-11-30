import { USER_STATUS_LABELS } from "@/entities/user/model/schema";
import { LOCATION_ROLE_LABELS, MAIN_LOCATION_ID } from "@/entities/location/model/location";
import { exportDate } from "./build-export";

/**
 * Exportación de una cuenta (30-nov-2026): lo que se descarga antes de eliminarla desde Super
 * admin. Igual que la de la bodega, se arma por lista blanca, en español y sin ids, uids ni rutas.
 * Sólo trae lo que es de la persona: su cuenta, dónde trabaja y con qué rol, y las invitaciones que
 * tenía pendientes. Lo que hizo dentro de cada bodega (ventas, movimientos) es de la bodega y se
 * queda allá con su nombre.
 */

export const ACCOUNT_EXPORT_FORMAT = "Runa Stock · exportación de cuenta · 1";

type Data = Record<string, unknown>;

/** Una bodega donde trabaja, con lo necesario para traducir sus lugares a nombres. */
export type RawAccountWorkspace = {
  workspace: Data;
  member: Data;
  branches: Array<{ id: string; data: Data }>;
};

export type RawAccount = {
  profile: Data;
  workspaces: RawAccountWorkspace[];
  invites: Array<{ invite: Data; branches: Array<{ id: string; data: Data }> }>;
};

function text(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value : null;
}

function locationName(branches: RawAccountWorkspace["branches"], id: string): string {
  if (id === MAIN_LOCATION_ID) return "Bodega principal";
  const branch = branches.find((entry) => entry.id === id);
  return text(branch?.data.name) ?? "Ubicación borrada";
}

function accesses(access: unknown, branches: RawAccountWorkspace["branches"]) {
  return Object.entries((access ?? {}) as Data).map(([location, role]) => ({
    lugar: locationName(branches, location),
    rol:
      typeof role === "string"
        ? (LOCATION_ROLE_LABELS[role as keyof typeof LOCATION_ROLE_LABELS] ?? role)
        : null,
  }));
}

export function buildAccountExport(raw: RawAccount, now: number) {
  const profile = raw.profile;
  const status = profile.status === "suspended" ? "suspended" : "active";
  return {
    formato: ACCOUNT_EXPORT_FORMAT,
    exportado: exportDate(now),
    nota: "Fechas en hora del centro de México. Lo que hizo en cada bodega se queda en esa bodega.",
    cuenta: {
      nombre: text(profile.displayName),
      correo: text(profile.email),
      usuario: text(profile.username),
      estado: USER_STATUS_LABELS[status],
      alta: exportDate(profile.createdAt),
      aceptoTerminos: exportDate(profile.legalAcceptedAt),
    },
    bodegas: raw.workspaces.map((entry) => ({
      bodega: text(entry.workspace.name),
      enlace: text(entry.workspace.username),
      estado: entry.member.status === "active" ? "Activo" : "Suspendido",
      accesos: accesses(entry.member.access, entry.branches),
      seUnio: exportDate(entry.member.joinedAt),
    })),
    invitacionesPendientes: raw.invites.map((entry) => ({
      bodega: text(entry.invite.workspaceName),
      accesos: accesses(entry.invite.access, entry.branches),
      vence: exportDate(entry.invite.expiresAt),
    })),
  };
}

export type AccountExport = ReturnType<typeof buildAccountExport>;
