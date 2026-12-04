import type { LocationRole } from "@/entities/location";

/**
 * A quién le llega un aviso push (Ajustes 3). Cada evento dice en qué ubicaciones y con qué rol se
 * entera la gente; el dueño es admin en todas. Quien hizo la acción no se avisa a sí mismo.
 */
export type PushTarget = { locationId: string; roles: LocationRole[] };

export type PushMember = {
  uid: string;
  status?: unknown;
  access?: unknown;
  workspaceStatus?: unknown;
  suspendedLocations?: unknown;
};

export const PUSH_EVENTS = [
  "ticket",
  "request",
  "request-answered",
  "transfer-sent",
  "quotation-approved",
  "online-payment",
  "low-stock",
] as const;
export type PushEvent = (typeof PUSH_EVENTS)[number];

/** Lo que se le avisa a cada quien, para la guía y para la tarjeta de notificaciones. */
export const PUSH_EVENT_LABELS: Record<PushEvent, string> = {
  ticket: "Pedido nuevo en la tienda en línea (a admin y ventas de esa ubicación)",
  request: "Solicitud nueva de un punto (a admin y ventas de la bodega principal)",
  "request-answered": "Respuesta a una solicitud (a quien la hizo y al admin del punto)",
  "transfer-sent": "Asignación en camino a un punto (a admin y operaciones del punto)",
  "quotation-approved": "Cotización aprobada (al admin de la principal y al de esa ubicación)",
  "online-payment": "Pago en línea recibido o reembolsado (a admin y ventas de esa ubicación)",
  "low-stock":
    "Algo llegó a su mínimo en existencias (a admin y ventas de esa ubicación; se apaga en Inicio)",
};

export function pickRecipients(input: {
  ownerUid: string;
  members: PushMember[];
  targets: PushTarget[];
  /** Además de los roles: por ejemplo, quien hizo la solicitud. */
  extraUids?: string[];
  actorUid?: string | null;
}): string[] {
  const uids = new Set<string>();
  // El dueño es admin en todas sus ubicaciones.
  if (input.targets.some((target) => target.roles.includes("admin"))) uids.add(input.ownerUid);
  for (const member of input.members) {
    if (member.status !== "active" || member.workspaceStatus === "suspended") continue;
    const access =
      member.access && typeof member.access === "object"
        ? (member.access as Record<string, unknown>)
        : {};
    const suspended = Array.isArray(member.suspendedLocations) ? member.suspendedLocations : [];
    const reached = input.targets.some(
      (target) =>
        !suspended.includes(target.locationId) &&
        target.roles.includes(access[target.locationId] as LocationRole),
    );
    if (reached) uids.add(member.uid);
  }
  for (const uid of input.extraUids ?? []) uids.add(uid);
  if (input.actorUid) uids.delete(input.actorUid);
  return [...uids];
}

/** Cuántos dispositivos guarda una persona: un teléfono y una computadora sobran; el resto envejece. */
export const MAX_PUSH_TOKENS = 10;

/** Agrega un token al final (el más reciente) sin repetirlo y recorta los más viejos. */
export function addPushToken(current: unknown, token: string): string[] {
  const tokens = Array.isArray(current)
    ? current.filter((value): value is string => typeof value === "string" && value !== token)
    : [];
  return [...tokens, token].slice(-MAX_PUSH_TOKENS);
}
