import { describe, expect, it } from "vitest";
import { formatBytes, idleDays, idleLabel, type WorkspaceUsage } from "./usage";

const DAY = 24 * 60 * 60 * 1000;
const NOW = 100 * DAY;
const usage = (lastActivityAt: number | null): WorkspaceUsage => ({
  workspaceId: "w",
  lastActivityAt,
  products: 0,
  sales: 0,
  movements: 0,
  emailsThisMonth: 0,
  storageBytes: 0,
});

describe("actividad de una bodega", () => {
  it("cuenta los días desde lo último, o desde el alta si nunca hubo nada", () => {
    expect(idleDays(usage(NOW - 45 * DAY), 0, NOW)).toBe(45);
    expect(idleDays(usage(null), NOW - 10 * DAY, NOW)).toBe(10);
  });

  it("lo dice en palabras", () => {
    expect(idleLabel(usage(NOW), NOW)).toBe("Hoy");
    expect(idleLabel(usage(NOW - DAY), NOW)).toBe("Ayer");
    expect(idleLabel(usage(NOW - 12 * DAY), NOW)).toBe("Hace 12 días");
    expect(idleLabel(usage(NOW - 95 * DAY), NOW)).toBe("Hace 3 meses");
    expect(idleLabel(usage(null), NOW)).toBe("Sin actividad");
  });

  it("bytes legibles", () => {
    expect(formatBytes(500)).toBe("500 B");
    expect(formatBytes(2048)).toBe("2 KB");
    expect(formatBytes(5 * 1024 * 1024 + 400 * 1024)).toBe("5.4 MB");
  });
});
