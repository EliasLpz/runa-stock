/** Actividad y uso estimado de una bodega (Super admin → Bodegas, 4-dic-2026). */
export type WorkspaceUsage = {
  workspaceId: string;
  /** Lo más reciente entre movimientos de inventario, ventas y cotizaciones; `null` si nada. */
  lastActivityAt: number | null;
  products: number;
  sales: number;
  movements: number;
  emailsThisMonth: number;
  /** Lo que ocupan sus fotos y archivos; `null` si el servidor no tiene Storage. */
  storageBytes: number | null;
};

export const INACTIVE_DAYS = [30, 60, 90] as const;
export type InactiveDays = (typeof INACTIVE_DAYS)[number];

const DAY_MS = 24 * 60 * 60 * 1000;

/** Días desde la última actividad (o desde el alta, si nunca hubo). */
export function idleDays(usage: WorkspaceUsage, createdAt: number, now: number): number {
  return Math.floor((now - (usage.lastActivityAt ?? createdAt)) / DAY_MS);
}

/** "Hoy", "Hace 3 días", "Hace 2 meses", "Sin actividad". */
export function idleLabel(usage: WorkspaceUsage, now: number): string {
  if (usage.lastActivityAt === null) return "Sin actividad";
  const days = Math.floor((now - usage.lastActivityAt) / DAY_MS);
  if (days <= 0) return "Hoy";
  if (days === 1) return "Ayer";
  if (days < 60) return `Hace ${days} días`;
  return `Hace ${Math.floor(days / 30)} meses`;
}

/** Bytes legibles: "820 KB", "12.4 MB". */
export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}
